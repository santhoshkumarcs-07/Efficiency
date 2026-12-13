"""Reproducible synthetic-only replay. Never calls an AI provider or reads citizen data."""
from __future__ import annotations
import copy
import csv
import io
import json
import statistics
import time
from datetime import datetime, timezone
from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import Response
from pydantic import BaseModel, ConfigDict, Field
from typing import Literal
from .engine import content_hash, firewall, normalize_query, plan_request

router=APIRouter(prefix="/api/v2/replay",tags=["Synthetic compute replay"])
ARCHITECTURES=[
    ("A","Direct LLM"),("B","Conventional RAG"),("C","RAG + semantic cache"),
    ("D","Prune-powered RAG"),("E","JANASHARE without Prune"),("F","JANASHARE + Prune"),
]
ABLATIONS=["no_knowledge_dna","no_firewall","no_version_checks","no_zero_llm","no_commons","no_multilingual_normalization","no_prune","no_planner"]


class ReplayRequest(BaseModel):
    model_config=ConfigDict(extra="forbid")
    limit:int=Field(default=10,ge=1,le=1000)
    cold_cache:bool=True
    ablations:list[Literal["no_knowledge_dna","no_firewall","no_version_checks","no_zero_llm","no_commons","no_multilingual_normalization","no_prune","no_planner"]]=Field(default_factory=list,max_length=8)


def fixture():
    context={"domain":"public-welfare","scheme_id":"community-guide","jurisdiction":"India","organization_id":"replay-org","language":"en","source_versions":{"synthetic-source":"v1"},"at":"2026-12-12T00:00:00+00:00"}
    atoms=[]
    for category,content in [("description","Synthetic orientation, not a government programme."),("documents",["No identity records required."]),("steps",["Read the synthetic guide.","Ask a service coordinator."]),("benefit","A synthetic 30 minute orientation."),("rules",[{"field":"interest","operator":"eq","value":True}])]:
        atoms.append({"id":"replay-"+category,"domain":"public-welfare","scheme_id":"community-guide","category":category,"content":content,"content_hash":content_hash(content),"source_document_id":"synthetic-source","source_version":"v1","source":"https://example.org/janashare/replay-fixture","jurisdiction":"India","organization_id":"replay-contributor","sharing":"public-shareable","approved":True,"verification_status":"verified","last_verified":"2026-01-01T00:00:00+00:00","valid_until":"2027-01-01T00:00:00+00:00","status":"active","synthetic":True,"canonical":True})
    return atoms,context


def workload(limit=10):
    categories=["repeated","partial_overlap","cross_language","incompatible_context","source_change","missing_eligibility","budget_exhaustion","organization_isolation","provider_failure","private_context"]
    cases=[]
    for index in range(limit):
        category=categories[index%len(categories)]
        query="community guide documents"
        if category=="partial_overlap":query="community guide documents and application steps"
        if category=="cross_language":query=["சமூக ஆவணங்கள்","samuga aavanangal"][index//10%2]
        if category=="missing_eligibility":query="community guide eligibility"
        if category=="provider_failure":query="community guide amount"
        cases.append({"id":f"synthetic-{index+1:04d}","category":category,"question":query,"synthetic":True})
    return cases


def _case_input(case,ablation=None):
    atoms,context=fixture()
    context["language"]="ta" if case["category"]=="cross_language" and "சமூக" in case["question"] else "tanglish" if case["category"]=="cross_language" else "en"
    query=normalize_query(case["question"],context["language"])
    category=case["category"]
    must_abstain=category in {"partial_overlap","incompatible_context","source_change","missing_eligibility","budget_exhaustion","organization_isolation","provider_failure","private_context"}
    if category=="partial_overlap":atoms=[a for a in atoms if a["category"]!="steps"]
    if category=="incompatible_context":context["jurisdiction"]="Tamil Nadu"
    if category=="source_change":context["source_versions"]={"synthetic-source":"v2"}
    if category=="missing_eligibility":atoms=[a for a in atoms if a["category"]!="rules"]
    if category=="budget_exhaustion":
        atoms=[]
        context["source_evidence"]={"documents":True}
    if category=="organization_isolation":
        atoms=[{**a,"sharing":"organization-private"} for a in atoms]
    if category=="provider_failure":atoms=[]
    if category=="private_context":atoms=[{**a,"private":True} for a in atoms]
    if ablation=="no_knowledge_dna":atoms=[]
    if ablation=="no_version_checks":
        context["source_versions"]={"synthetic-source":"v1"}
    if ablation=="no_multilingual_normalization" and category=="cross_language":
        query={**query,"scheme_id":None,"components":["description"],"intent":"information"}
        context["scheme_id"]=None
    if ablation=="no_commons":atoms=[a for a in atoms if a["organization_id"]==context["organization_id"]]
    budget={"remaining_usd":0,"per_request_limit_usd":0,"request_count":0,"request_limit":1}
    return atoms,context,query,budget,must_abstain


def evaluate_cases(cases, *, cold_cache=True, ablation=None):
    records=[]
    # The cache holds only synthetic compatible decisions, never citizen answers.
    decision_cache={}
    for case in cases:
        atoms,context,query,budget,must_abstain=_case_input(case,ablation)
        key=content_hash({"query":query,"context":context,"atoms":[a["content_hash"]+str(a.get("private",False))+a["sharing"] for a in atoms],"ablation":ablation})
        if not cold_cache and key not in decision_cache:
            # Warmup is real local planning and is excluded from measured intervals.
            decision_cache[key]=plan_request(query,atoms,context,budget,providers={})
        start=time.perf_counter()
        cache_hit=key in decision_cache
        if cache_hit:plan=copy.deepcopy(decision_cache[key])
        else:
            plan=plan_request(query,atoms,context,budget,providers={})
            decision_cache[key]=copy.deepcopy(plan)
        allowed=bool(plan["reused_atom_ids"])
        if ablation=="no_firewall":
            # Deliberately unsafe offline counterfactual, NEVER used by live APIs.
            allowed=any(a["category"] in query["components"] for a in atoms)
        if ablation in {"no_planner","no_zero_llm"}:allowed=False
        elapsed=(time.perf_counter()-start)*1000
        correct=(not allowed) if must_abstain else allowed
        records.append({"case_id":case["id"],"category":case["category"],"latency_ms":elapsed,"selected_path":("OFFLINE_UNSAFE_REUSE" if ablation=="no_firewall" and allowed else "OFFLINE_ABLATION_ABSTENTION" if ablation in {"no_zero_llm","no_planner"} else plan["selected_path"]),"reused_atoms":len(plan["reused_atom_ids"]) if allowed else 0,"application_cache_hit":cache_hit,"abstained":not allowed,"expected_abstention":must_abstain,"safe_outcome_correct":correct,"provider_called":False,"synthetic":True})
    latencies=sorted(r["latency_ms"] for r in records)
    return {"case_count":len(records),"average_latency_ms":statistics.mean(latencies),"median_latency_ms":statistics.median(latencies),"p95_latency_ms":latencies[min(len(latencies)-1,int((len(latencies)-1)*0.95+0.999))],"safe_outcomes_correct":sum(r["safe_outcome_correct"] for r in records),"safe_outcomes_total":len(records),"zero_llm_responses":sum(not r["abstained"] for r in records),"abstentions":sum(r["abstained"] for r in records),"application_cache_hits":sum(r["application_cache_hit"] for r in records),"provider_calls":0,"actual_provider_cost_usd":None,"provider_tokens":None,"verified_savings_usd":None,"records":records}


def run_replay(request:ReplayRequest):
    cases=workload(request.limit)
    measured=evaluate_cases(cases,cold_cache=request.cold_cache)
    architectures=[]
    for key,name in ARCHITECTURES:
        if key in {"A","B","C","D"}:
            architectures.append({"id":key,"name":name,"status":"unavailable","reason":"Paid provider evaluation was not authorized or executed. Cache and RAG baselines require an equivalent live provider workload.","measured":None})
        else:
            architectures.append({"id":key,"name":name,"status":"measured_local_only","reason":"Synthetic local application path only; Prune was not called. E and F have identical enabled components in this run." if key=="F" else "Synthetic local application path. No provider was called.","measured":copy.deepcopy(measured)})
    ablations=[{"id":name,"synthetic_only":True,"live_safety_controls_changed":False,"applicable":name!="no_prune","note":"No observable gateway effect: Prune is already disabled in all measured local paths." if name=="no_prune" else "Isolated synthetic counterfactual; never changes live safety controls.","measured":evaluate_cases(cases,cold_cache=request.cold_cache,ablation=name)} for name in dict.fromkeys(request.ablations)]
    return {"id":"replay-"+content_hash(request.model_dump())[:12],"status":"completed","mode":"synthetic_local_replay","created_at":datetime.now(timezone.utc).isoformat(),"configuration":request.model_dump(),"architectures":architectures,"ablations":ablations,"workload":cases,"seed":0,"provider_comparison_available":False,"definitions":{"latency":"Measured Python planning, safety validation and local decision-cache work; not network/model latency.","correctness":"Expected safe reuse or abstention on synthetic fixtures; not answer quality or government eligibility accuracy.","cold_cache":"Starts a fresh in-memory decision cache. Warm mode runs a local prefill; it does not warm a Prune cache.","cache":"In-memory replay decision memoization, not a live semantic response cache.","E_vs_F":"Same local measurements copied to both rows because enabled application paths are identical; no gateway effect measured."}}


def csv_export(result):
    output=io.StringIO()
    fields=["architecture","status","case_id","category","latency_ms","selected_path","safe_outcome_correct","provider_called","ablation"]
    writer=csv.DictWriter(output,fieldnames=fields)
    writer.writeheader()
    for architecture in result["architectures"]:
        records=(architecture.get("measured") or {}).get("records") or [{}]
        for record in records:writer.writerow({"architecture":architecture["id"],"status":architecture["status"],**{key:record.get(key) for key in fields if key not in {"architecture","status"}}})
    for ablation in result.get("ablations",[]):
        for record in ablation["measured"]["records"]:
            writer.writerow({"architecture":"ablation","status":"synthetic_counterfactual","ablation":ablation["id"],**{key:record.get(key) for key in fields if key not in {"architecture","status","ablation"}}})
    return output.getvalue()


async def _guard(request:Request):
    # Import lazily to avoid service-router import cycles. Same workspace policy
    # as all v2 APIs; replay never reads the selected workspace or private data.
    from .platform import workspace
    return workspace(request)


@router.get("")
async def replay_configuration(request:Request):
    await _guard(request)
    return {"architectures":[{"id":i,"name":n} for i,n in ARCHITECTURES],"ablations":ABLATIONS,"maximum_cases":1000,"mode":"synthetic_local_only","paid_execution":False}


@router.post("")
async def replay(request:Request,body:ReplayRequest):
    await _guard(request)
    return run_replay(body)


@router.post("/export")
async def export_replay(request:Request,body:ReplayRequest,format:Literal["json","csv"]="json"):
    await _guard(request)
    result=run_replay(body)
    content=csv_export(result) if format=="csv" else json.dumps(result,ensure_ascii=False,indent=2)
    return Response(content=content,media_type="text/csv" if format=="csv" else "application/json",headers={"Content-Disposition":f'attachment; filename="janashare-replay.{format}"'})

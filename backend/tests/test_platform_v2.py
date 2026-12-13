"""Platform scope, invalidation and accounting tests using isolated databases."""
import base64
import hashlib
import hmac
import json
import time
import sqlite3
from concurrent.futures import ThreadPoolExecutor
import pytest
from fastapi import HTTPException
from starlette.requests import Request
from backend import platform as api
from backend import platform_store as store

ADMIN={"id":"org-community","name":"Community Service Centre","role":"admin","user_id":"local-demo-admin","mode":"local_demonstration"}
OTHER={**ADMIN,"id":"org-learning","name":"Learning Access Network"}

@pytest.fixture(autouse=True)
def isolated_platform(tmp_path,monkeypatch):
    monkeypatch.setattr(store,"DB_PATH",tmp_path/"platform.db")
    monkeypatch.setenv("JANASHARE_MODE","local")
    monkeypatch.setattr(api,"_REQUEST_WINDOWS",{})
    with store.database():
        pass

def request(headers=None,host="127.0.0.1"):
    return Request({"type":"http","method":"GET","path":"/api/v2/bootstrap","headers":[(key.lower().encode(),value.encode()) for key,value in (headers or {}).items()],"client":(host,1234),"server":("127.0.0.1",8000),"scheme":"http","query_string":b""})

def signed(secret,org="org-community",user="local-demo-admin",expires=None):
    encoded=base64.urlsafe_b64encode(json.dumps({"organization_id":org,"user_id":user,"exp":expires or time.time()+60}).encode()).decode().rstrip("=")
    return "Bearer "+encoded+"."+hmac.new(secret.encode(),encoded.encode(),hashlib.sha256).hexdigest()

def test_bootstrap_scope_and_public_fixture():
    first=api.bootstrap(ADMIN)
    second=api.bootstrap(OTHER)
    assert first["metrics"]["verified_atoms"]==5
    assert not any(a["scheme_id"]=="private-learning" for a in first["atoms"])
    assert any(a["scheme_id"]=="private-learning" for a in second["atoms"])
    assert all(a["organization_id"]=="org-learning" or a["sharing"]=="public-shareable" for a in second["atoms"])
    assert first["integrations"]["prune"]["connected"] is False
    assert first["budget"]["remaining_usd"]==10

def test_public_preview_excludes_private_and_unverified_workspace_information():
    with store.database() as connection:
        atom=store.own_atom(connection,"org-community","doc-orientation:benefit")
        atom.update(sharing="organization-private",content="PRIVATE_PUBLIC_PREVIEW_CANARY")
        store.save_atom(connection,atom)
    result=api.public_summary()
    assert result["mode"]=="synthetic_public_preview"
    assert result["public_atoms"]==4
    serialized=json.dumps(result)
    assert "PRIVATE_PUBLIC_PREVIEW_CANARY" not in serialized
    assert "private-learning" not in serialized and "nsp" not in serialized
    assert all("content" not in atom and "organization_id" not in atom for atom in result["atoms"])

def test_public_atom_does_not_expose_private_document_sibling():
    with store.database() as connection:
        row=connection.execute("SELECT payload FROM atoms WHERE id='doc-orientation:benefit'").fetchone()
        atom=json.loads(row[0]);atom["sharing"]="organization-private"
        atom["content"]="CONFIDENTIAL_SIBLING_FACT"
        store.save_atom(connection,atom)
        docrow=connection.execute("SELECT content FROM document_versions WHERE document_id='doc-orientation' AND version=1").fetchone()
        document=json.loads(docrow[0]);document["benefit"]="CONFIDENTIAL_SIBLING_FACT"
        connection.execute("UPDATE document_versions SET content=? WHERE document_id='doc-orientation' AND version=1",(json.dumps(document),))
    foreign=api.bootstrap(OTHER)
    assert "CONFIDENTIAL_SIBLING_FACT" not in json.dumps(foreign)
    orientation=next(d for d in foreign["documents"] if d["id"]=="doc-orientation")
    assert orientation["content_scope"]=="approved_public_components_only"
    assert "benefit" not in orientation["content"]

def test_verified_plan_execution_and_unverified_welfare_deferral():
    inspected=api.inspect(api.InspectRequest(question="community orientation documents"),ADMIN)
    assert inspected["selected_path"]=="DETERMINISTIC_RESPONSE"
    assert len(inspected["candidates"])==7
    executed=api.execute(api.InspectRequest(question="community orientation documents"),ADMIN)
    assert executed["result"]["completed"]
    assert executed["receipt"]["kind"]=="application_compute"
    assert executed["receipt"]["provider_savings_usd"] is None
    assert api.ledger(ADMIN)["summary"]["zero_llm_requests"]==1
    welfare=api.execute(api.InspectRequest(question="scholarship documents"),ADMIN)
    assert welfare["plan"]["selected_path"]=="HUMAN_VERIFICATION_REQUIRED"
    assert welfare["result"]["components"]==[]
    assert welfare["receipt"]["completed"] is False
    assert api.ledger(ADMIN)["summary"]["zero_llm_requests"]==1

def test_multilingual_fact_identity():
    english=api.execute(api.InspectRequest(question="community orientation documents",language="en"),ADMIN)
    tamil=api.execute(api.InspectRequest(question="சமூக ஆவணங்கள்",language="ta"),ADMIN)
    tanglish=api.execute(api.InspectRequest(question="samuga aavanangal",language="tanglish"),ADMIN)
    assert english["receipt"]["atom_ids"]==tamil["receipt"]["atom_ids"]==tanglish["receipt"]["atom_ids"]
    assert english["result"]["sources"]==tamil["result"]["sources"]
    assert tamil["result"]["components"][0]["rendering"]["rendering_status"]=="validated_rendering"
    assert "அடையாள" in tamil["result"]["components"][0]["rendering"]["content"][0]

def test_selective_invalidation_preserves_unchanged_components_and_repairs():
    doc=next(d for d in api.bootstrap(ADMIN)["documents"] if d["id"]=="doc-orientation")
    content={**doc["content"],"description":"A changed synthetic orientation description."}
    result=api.revise(doc["id"],api.Revision(content=content),ADMIN)
    assert result["changed"] and "doc-orientation:description" in result["affected_nodes"]
    assert "doc-orientation:documents" in result["preserved_atoms"]
    assert any("cached_reference" in node for node in result["affected_nodes"])
    assert api.inspect(api.InspectRequest(question="community orientation"),ADMIN)["selected_path"]=="HUMAN_VERIFICATION_REQUIRED"
    assert api.inspect(api.InspectRequest(question="community orientation documents"),ADMIN)["selected_path"]=="DETERMINISTIC_RESPONSE"
    tamil=api.execute(api.InspectRequest(question="சமூக ஆவணங்கள்",language="ta"),ADMIN)
    assert tamil["result"]["components"][0]["rendering"]["rendering_status"]=="validated_rendering"
    assert tamil["result"]["components"][0]["rendering"]["source_version"]=="2"
    repaired=api.verify("doc-orientation:description",api.Approval(approved=True),ADMIN)
    assert repaired["atom"]["source_version"]=="2"
    assert repaired["atom"]["content"]==content["description"]
    assert api.inspect(api.InspectRequest(question="community orientation"),ADMIN)["selected_path"]=="VERIFIED_KNOWLEDGE_ASSEMBLY"
    nochange=api.revise(doc["id"],api.Revision(content=content),ADMIN)
    assert nochange["changed"] is False

def test_cross_organization_mutation_is_denied():
    with pytest.raises(HTTPException) as exc:
        api.revise("doc-orientation",api.Revision(content={"description":"Changed"}),OTHER)
    assert exc.value.status_code==404
    with pytest.raises(HTTPException) as exc:
        api.verify("doc-orientation:description",api.Approval(),OTHER)
    assert exc.value.status_code==404
    with pytest.raises(HTTPException) as exc:
        api.update_budget(api.BudgetPolicy(monthly_cap_usd=2,per_request_limit_usd=.1),{**ADMIN,"role":"viewer"})
    assert exc.value.status_code==403

def test_sharing_revocation_is_immediate_and_private_reuse_stays_scoped():
    atom_id="doc-orientation:documents"
    api.sharing(atom_id,api.Sharing(sharing="organization-private"),ADMIN)
    own=api.inspect(api.InspectRequest(question="community orientation documents"),ADMIN)
    foreign=api.inspect(api.InspectRequest(question="community orientation documents"),OTHER)
    assert own["selected_path"]=="DETERMINISTIC_RESPONSE"
    assert foreign["selected_path"]=="HUMAN_VERIFICATION_REQUIRED"
    assert not any(a["id"]==atom_id for a in api.commons(OTHER)["atoms"])
    pending=api.contribute(api.Contribution(atom_id=atom_id),ADMIN)
    assert pending["status"]=="pending"
    assert not any(c["id"]==pending["id"] for c in api.commons(OTHER)["contributions"])
    api.approve_contribution(pending["id"],api.Approval(),ADMIN)
    assert any(a["id"]==atom_id for a in api.commons(OTHER)["atoms"])
    api.revoke_contribution(pending["id"],ADMIN)
    assert not any(a["id"]==atom_id for a in api.commons(OTHER)["atoms"])

def test_private_query_not_persisted_and_paid_call_disabled():
    secret="privateperson@example.org 9876543210"
    api.inspect(api.InspectRequest(question="community orientation "+secret),ADMIN)
    with store.database() as connection:
        rows=connection.execute("SELECT payload,request_hash FROM runs").fetchall()
        assert secret not in str([tuple(row) for row in rows])
        assert "privateperson" not in str([tuple(row) for row in rows])
    with pytest.raises(HTTPException) as exc:
        api.execute(api.InspectRequest(question="community orientation",paid_confirmation=True),ADMIN)
    assert exc.value.status_code==409

def test_document_ingestion_rejects_private_content_and_removed_fact_repair():
    with pytest.raises(HTTPException):
        api.revise("doc-orientation",api.Revision(content={"description":"Email private@example.org"}),ADMIN)
    doc=next(d for d in api.bootstrap(ADMIN)["documents"] if d["id"]=="doc-orientation")
    content={k:v for k,v in doc["content"].items() if k!="benefit"}
    api.revise("doc-orientation",api.Revision(content=content),ADMIN)
    with pytest.raises(HTTPException) as exc:
        api.verify("doc-orientation:benefit",api.Approval(),ADMIN)
    assert exc.value.status_code==409

def test_signed_workspace_credential_binding_and_local_loopback(monkeypatch):
    assert api.workspace(request())["id"]=="org-community"
    with pytest.raises(HTTPException) as exc:
        api.workspace(request(host="203.0.113.5"))
    assert exc.value.status_code==403
    monkeypatch.setenv("JANASHARE_MODE","production")
    monkeypatch.delenv("JANASHARE_AUTH_SECRET",raising=False)
    with pytest.raises(HTTPException) as exc:
        api.workspace(request())
    assert exc.value.status_code==503
    secret="test-auth-secret-at-least-32-characters"
    monkeypatch.setenv("JANASHARE_AUTH_SECRET",secret)
    assert api.workspace(request({"Authorization":signed(secret)}))["role"]=="admin"
    for headers in [
        {"Authorization":signed(secret,expires=time.time()-5)},
        {"Authorization":signed(secret),"X-Organization-ID":"org-learning"},
        {"Authorization":signed(secret,user="outsider")},
        {"Authorization":"Bearer not-json.invalid"},
        {"Authorization":signed(secret,expires=float('inf'))},
    ]:
        with pytest.raises(HTTPException) as exc:
            api.workspace(request(headers))
        assert exc.value.status_code in {401,403}

def test_rate_limit_is_enforced_after_authentication():
    for _ in range(120):
        api.workspace(request())
    with pytest.raises(HTTPException) as exc:
        api.workspace(request())
    assert exc.value.status_code==429

def test_concurrent_budget_reservations_cannot_overspend():
    api.update_budget(api.BudgetPolicy(monthly_cap_usd=.1,per_request_limit_usd=.05,request_limit=10),ADMIN)
    def reserve():
        try:
            return store.reserve_budget("org-community",.05)
        except store.BudgetExceeded:
            return None
    with ThreadPoolExecutor(max_workers=4) as executor:
        results=list(executor.map(lambda _:reserve(),range(4)))
    successes=[row for row in results if row]
    assert len(successes)==2
    with store.database() as connection:
        assert store.budget_for(connection,"org-community")["remaining_usd"]==0
    store.settle_budget("org-community",successes[0]["id"],.02)
    store.release_budget("org-community",successes[1]["id"])
    with store.database() as connection:
        budget=store.budget_for(connection,"org-community")
        assert budget["spent_usd"]==.02 and budget["reserved_usd"]==0
    with pytest.raises(store.BudgetExceeded):
        store.reserve_budget("org-community",None)
    with pytest.raises(store.BudgetExceeded):
        store.release_budget("org-learning",successes[0]["id"])

def test_eligibility_all_outcomes_and_welfare_human_review():
    assert api.eligibility(api.EligibilityRequest(scheme_id="community-guide",values={"orientation_interest":True}),ADMIN)["outcome"]=="Potentially eligible"
    assert api.eligibility(api.EligibilityRequest(scheme_id="community-guide",values={"orientation_interest":False}),ADMIN)["outcome"]=="Does not meet documented criteria"
    assert api.eligibility(api.EligibilityRequest(scheme_id="community-guide"),ADMIN)["outcome"]=="Insufficient information"
    assert api.eligibility(api.EligibilityRequest(scheme_id="nsp"),ADMIN)["outcome"]=="Human verification required"

def test_registered_organization_has_isolated_budget_and_no_private_atoms():
    organization=api.register_organization(api.OrganizationRegistration(name="New synthetic centre"),ADMIN)
    identity={**ADMIN,"id":organization["id"],"name":organization["name"]}
    bootstrap=api.bootstrap(identity)
    assert len(bootstrap["atoms"])==5
    assert bootstrap["budget"]["organization_id"]==organization["id"]
    assert bootstrap["metrics"]["plans"]==0

def test_document_ingestion_stays_unverified_until_review_then_can_contribute():
    ingested=api.ingest_document(api.DocumentIngestion(title="Synthetic public learning facts",source="https://example.org/public-fixture",scheme_id="new-learning",domain="education",jurisdiction="Tamil Nadu",synthetic=True,content={"description":"A synthetic learning guide."}),OTHER)
    atom_id=ingested["atom_ids"][0]
    assert ingested["verification_status"]=="unverified"
    with pytest.raises(HTTPException) as exc:
        api.contribute(api.Contribution(atom_id=atom_id),OTHER)
    assert exc.value.status_code==409
    api.verify(atom_id,api.Approval(),OTHER)
    assert not any(a["id"]==atom_id for a in api.knowledge(ADMIN))
    contribution=api.contribute(api.Contribution(atom_id=atom_id),OTHER)
    api.approve_contribution(contribution["id"],api.Approval(),OTHER)
    assert any(a["id"]==atom_id for a in api.knowledge(ADMIN))
    api.revise(ingested["document"]["id"],api.Revision(content={"description":"A synthetic learning guide.","documents":["No documents in this fixture."]}),OTHER)
    added=next(a for a in api.knowledge(OTHER) if a["id"].endswith(":documents") and a["scheme_id"]=="new-learning")
    assert added["jurisdiction"]=="Tamil Nadu" and added["domain"]=="education"

def resolve(coroutine):
    try:
        coroutine.send(None)
    except StopIteration as result:
        return result.value
    raise AssertionError("Unexpected network IO in a mocked paid evaluation")

def enable_mocked_provider(monkeypatch):
    monkeypatch.setenv("JANASHARE_ENABLE_PAID_EXECUTION","true")
    monkeypatch.setenv("OPENAI_API_KEY","synthetic-test-key")
    monkeypatch.setenv("JANASHARE_MODEL_PRICING_JSON",json.dumps({"gpt-4o-mini":{"input_usd_per_million":.1,"output_usd_per_million":.2}}))
    from backend import providers
    async def mock_complete(messages,**kwargs):
        assert "privateperson@example.org" not in json.dumps(messages)
        assert kwargs["private"] is True
        return {"response":"A synthetic public orientation for learning about services.","provider":"direct","actual_cost_usd":None,"cost_usd":None,"input_tokens":30,"output_tokens":15,"latency_ms":2,"model":"gpt-4o-mini","model_equivalent":True,"optimization_metadata":{}}
    monkeypatch.setattr(providers,"complete",mock_complete)

def test_paid_evaluation_is_explicit_source_grounded_and_stays_unverified(monkeypatch):
    body=api.GenerationRequest(question="community orientation privateperson@example.org",provider="direct",max_cost_usd=.01,confirm_paid=True)
    with pytest.raises(HTTPException) as exc:
        resolve(api.generate(body,OTHER))
    assert exc.value.status_code==409
    enable_mocked_provider(monkeypatch)
    result=resolve(api.generate(body,OTHER))
    assert result["mode"]=="explicit_paid_model_evaluation"
    assert result["planner_selected_path"]=="VERIFIED_KNOWLEDGE_ASSEMBLY"
    assert result["receipt"]["cost_usd"] is None
    assert result["receipt"]["provider_savings_usd"] is None
    assert result["receipt"]["reservation_status"]=="billing_reconciliation_required"
    generated=next(a for a in api.knowledge(OTHER) if a["id"]==result["result"]["generated_atom_id"])
    assert generated["verification_status"]=="unverified" and generated["sharing"]=="organization-private"
    assert generated["organization_id"]=="org-learning"
    assert not any(a["id"]==generated["id"] for a in api.knowledge(ADMIN))
    with store.database() as connection:
        assert store.budget_for(connection,"org-learning")["reserved_usd"]==.01
    assert api.ledger(OTHER)["summary"]["provider_requests"]==1

def test_cross_org_derived_knowledge_invalidates_without_leaking_foreign_ids(monkeypatch):
    enable_mocked_provider(monkeypatch)
    result=resolve(api.generate(api.GenerationRequest(question="community orientation",provider="direct",max_cost_usd=.01,confirm_paid=True),OTHER))
    generated_id=result["result"]["generated_atom_id"]
    reviewed=api.verify(generated_id,api.Approval(),OTHER)
    assert reviewed["atom"]["verification_status"]=="verified"
    document=next(d for d in api.bootstrap(ADMIN)["documents"] if d["id"]=="doc-orientation")
    revised=api.revise("doc-orientation",api.Revision(content={**document["content"],"description":"A changed synthetic public orientation."}),ADMIN)
    assert generated_id not in revised["affected_nodes"]
    assert generated_id not in json.dumps(api.bootstrap(ADMIN))
    generated=next(a for a in api.knowledge(OTHER) if a["id"]==generated_id)
    assert generated["status"]=="stale" and not generated["approved"]
    with pytest.raises(HTTPException) as exc:
        api.verify(generated_id,api.Approval(),OTHER)
    assert exc.value.status_code==409

def test_failed_paid_evaluation_keeps_reservation_and_never_falls_back(monkeypatch):
    enable_mocked_provider(monkeypatch)
    from backend import providers
    calls=[]
    async def failure(messages,**kwargs):
        calls.append(kwargs["provider"])
        raise providers.ProviderUnavailable("Synthetic failure")
    monkeypatch.setattr(providers,"complete",failure)
    with pytest.raises(HTTPException) as exc:
        resolve(api.generate(api.GenerationRequest(question="community orientation",provider="direct",max_cost_usd=.01,confirm_paid=True),ADMIN))
    assert exc.value.status_code==502 and calls==["direct"]
    with store.database() as connection:
        assert store.budget_for(connection,"org-community")["reserved_usd"]==.01
    assert api.events(ADMIN)[0]["kind"]=="provider_failed"

def test_database_rejects_cross_tenant_atom_document_and_contribution_links():
    with store.database() as connection:
        with pytest.raises(sqlite3.IntegrityError):
            connection.execute("UPDATE atoms SET organization_id='org-learning' WHERE id='doc-orientation:description'")
        with pytest.raises(sqlite3.IntegrityError):
            connection.execute("INSERT INTO contributions VALUES (?,?,?,?,?,?,?)",("bad-cross-tenant","org-learning","doc-orientation:description","pending",store.timestamp(),None,None))

def test_unchanged_custom_rendering_rebinds_but_changed_fact_does_not():
    ingested=api.ingest_document(api.DocumentIngestion(title="Custom synthetic guide",source="https://example.org/custom-fixture",scheme_id="custom-guide",domain="public-information",synthetic=True,content={"description":"Original description.","documents":["No records for this fictional guide."]}),OTHER)
    document_id=ingested["document"]["id"]
    atom_id=f"{document_id}:documents"
    api.verify(atom_id,api.Approval(),OTHER)
    with store.database() as connection:
        atom=store.own_atom(connection,"org-learning",atom_id)
        atom["renderings"]={"ta":{"verified":True,"source_version":"1","content":["இந்த கற்பனை வழிகாட்டலுக்கு ஆவணங்கள் இல்லை."]}}
        store.save_atom(connection,atom)
    api.revise(document_id,api.Revision(content={"description":"New description.","documents":["No records for this fictional guide."]}),OTHER)
    with store.database() as connection:
        atom=store.own_atom(connection,"org-learning",atom_id)
        assert atom["renderings"]["ta"]["source_version"]=="2"
        assert api.render_atom(atom,"ta")["rendering_status"]=="validated_rendering"
    api.revise(document_id,api.Revision(content={"description":"New description.","documents":["An edited fictional checklist."]}),OTHER)
    with store.database() as connection:
        atom=store.own_atom(connection,"org-learning",atom_id)
        assert atom["renderings"]["ta"]["source_version"]=="2"
        assert atom["status"]=="stale"
    api.verify(atom_id,api.Approval(),OTHER)
    with store.database() as connection:
        atom=store.own_atom(connection,"org-learning",atom_id)
        assert api.render_atom(atom,"ta")["rendering_status"]=="canonical_fallback"

def test_graph_artifacts_inherit_unverified_and_stale_knowledge_health():
    graph=api.graph(ADMIN)
    nodes={node["id"]:node for node in graph["nodes"]}
    unverified_artifacts=[node for node in nodes.values() if node["id"].startswith("doc-scholarship:") and node["type"] not in {"atom","document_version"}]
    assert unverified_artifacts
    assert all(node["status"]=="unverified" for node in unverified_artifacts)
    assert nodes["doc-orientation:description:response_template"]["status"]=="active"
    document=next(d for d in api.bootstrap(ADMIN)["documents"] if d["id"]=="doc-orientation")
    api.revise("doc-orientation",api.Revision(content={**document["content"],"description":"Changed synthetic description requiring review."}),ADMIN)
    changed={node["id"]:node for node in api.graph(ADMIN)["nodes"]}
    assert changed["doc-orientation:description:response_template"]["status"]=="stale"
    assert changed["doc-orientation:documents"]["status"]=="active"

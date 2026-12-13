"""Provider contract tests use mocked HTTP; no provider credentials or paid requests."""
import httpx
import pytest
from backend import providers


def resolve(coroutine):
    try:
        coroutine.send(None)
    except StopIteration as done:
        return done.value
    raise AssertionError("Unexpected real IO")


def payload(**overrides):
    return {"model": "gpt-4o-mini", "choices": [{"message": {"content": "Use the official source."}}], **overrides}


def test_unavailable_is_not_zero_and_no_fabricated_receipt():
    result = providers.normalize_response(payload(), {}, provider="prune", model="gpt-4o-mini", latency_ms=1.5)
    for name in ["input_tokens", "output_tokens", "cost_usd", "actual_cost_usd", "verified_savings_usd", "receipt_id", "cache_hit"]:
        assert result[name] is None
    assert result["receipt_verified"] is False
    assert result["cost_basis"] == "unavailable"


def test_metadata_is_provider_estimate_and_is_sanitized():
    result = providers.normalize_response(payload(usage={"prompt_tokens": 12,"completion_tokens": 5}, prune_metadata={"cost_with_prune_usd": 0.001,"cost_saved": 0.009,"receipt_request_sha256": "abc","receipt_signature":"signed","cache_hit":False,"raw_prompt":"secret"}), {"X-Prune-Provider":"openai"}, provider="prune", model="gpt-4o-mini", latency_ms=2)
    assert result["cost_usd"] == 0.001 and result["actual_cost_usd"] is None
    assert result["provider_estimated_savings_usd"] == 0.009 and result["verified_savings_usd"] is None
    assert not result["receipt_verified"] and result["receipt_verification_status"] == "not_verified"
    assert "raw_prompt" not in result["optimization_metadata"]
    assert result["input_tokens"] == 12 and result["cache_hit"] is False


def test_invalid_and_negative_provider_data_is_rejected_or_unavailable():
    for body in [[], {}, payload(choices=[]), payload(choices=[{"message":{"content":None}}]), payload(usage=[]), payload(prune_metadata=["invalid"])]:
        with pytest.raises(providers.ProviderUnavailable):
            providers.normalize_response(body, {}, provider="prune", model="gpt-4o-mini", latency_ms=1)
    result=providers.normalize_response(payload(usage={"prompt_tokens":-1,"completion_tokens":True},prune_metadata={"cost_with_prune_usd":float("nan")}),{},provider="prune",model="gpt-4o-mini",latency_ms=1)
    assert result["cost_usd"] is None and result["input_tokens"] is None and result["output_tokens"] is None


def test_direct_cannot_inherit_prune_receipt_or_cost():
    result=providers.normalize_response(payload(model="other",prune_metadata={"cost_with_prune_usd":0,"cost_saved":1}),{},provider="direct",model="gpt-4o-mini",latency_ms=1)
    assert result["optimization_metadata"] == {} and result["cost_usd"] is None
    assert result["model_equivalent"] is False


def test_private_cache_off_and_exact_scope_headers(monkeypatch):
    recorded=[]
    class Client:
        def __init__(self, **kwargs):
            assert kwargs["follow_redirects"] is False
        async def __aenter__(self):return self
        async def __aexit__(self, *args):return None
        async def post(self,url,**kwargs):
            recorded.append((url,kwargs))
            return httpx.Response(200,json=payload(),request=httpx.Request("POST",url))
    monkeypatch.setattr(providers.httpx,"AsyncClient",Client)
    monkeypatch.setenv("PRUNE_API_KEY","synthetic-key")
    resolve(providers.complete([{"role":"user","content":"Public facts"}],organization_id="org-a",run_id="run-1",max_cost_usd=0.01))
    url,request=recorded[0]
    assert url=="https://api.withprune.com/v1/chat/completions"
    assert request["headers"]["X-Prune-Cache"]=="off"
    assert request["headers"]["X-Prune-Customer-Id"]=="org-a"
    assert request["headers"]["X-Prune-Run-Budget-Usd"]=="0.01"
    assert request["json"]["max_tokens"]==512
    resolve(providers.complete([{"role":"user","content":"Public facts"}],private=False))
    assert recorded[-1][1]["headers"]["X-Prune-Cache"]=="exact"


def test_error_is_safe_no_fallback_and_missing_key_fails_closed(monkeypatch):
    monkeypatch.delenv("PRUNE_API_KEY",raising=False)
    with pytest.raises(providers.ProviderUnavailable) as missing:
        resolve(providers.complete([{"role":"user","content":"private"}]))
    assert missing.value.code=="not_configured"
    called=[]
    class Client:
        def __init__(self,**kwargs):pass
        async def __aenter__(self):return self
        async def __aexit__(self,*args):return None
        async def post(self,url,**kwargs):
            called.append(url)
            return httpx.Response(429,text="secret provider response",request=httpx.Request("POST",url))
    monkeypatch.setenv("PRUNE_API_KEY","secret-key")
    monkeypatch.setattr(providers.httpx,"AsyncClient",Client)
    with pytest.raises(providers.ProviderUnavailable) as failure:
        resolve(providers.complete([{"role":"user","content":"private"}]))
    assert failure.value.code=="rate_limited" and failure.value.retryable
    assert "secret" not in str(failure.value) and len(called)==1
    with pytest.raises(ValueError):
        resolve(providers.complete([{"role":"user","content":"ok"}],organization_id="a\r\nAuthorization:evil"))


def test_synthetic_replay_keeps_paid_architectures_unavailable():
    from backend.experiments import ReplayRequest,run_replay,csv_export
    result=run_replay(ReplayRequest(limit=20,cold_cache=True,ablations=["no_firewall","no_version_checks","no_multilingual_normalization"]))
    assert len(result["architectures"])==6
    assert all(row["status"]=="unavailable" and row["measured"] is None for row in result["architectures"][:4])
    local=result["architectures"][4]["measured"]
    assert local["safe_outcomes_correct"]==20
    assert local["actual_provider_cost_usd"] is None and local["provider_calls"]==0
    assert result["architectures"][5]["measured"]==local
    assert result["provider_comparison_available"] is False
    unsafe=next(row for row in result["ablations"] if row["id"]=="no_firewall")
    assert unsafe["measured"]["safe_outcomes_correct"]<20
    assert all(not row["live_safety_controls_changed"] for row in result["ablations"])
    assert csv_export(result).startswith("architecture,status,case_id")
    assert "A,unavailable" in csv_export(result)


def test_warm_cache_replay_is_actual_local_memoization_and_deterministic_workload():
    from backend.experiments import ReplayRequest,run_replay,workload
    cold=run_replay(ReplayRequest(limit=10,cold_cache=True))
    warm=run_replay(ReplayRequest(limit=10,cold_cache=False))
    assert warm["architectures"][4]["measured"]["application_cache_hits"]==10
    assert all(row["application_cache_hit"] for row in warm["architectures"][4]["measured"]["records"])
    assert cold["architectures"][4]["measured"]["records"][0]["application_cache_hit"] is False
    assert workload(10)==cold["workload"]==warm["workload"]
    assert all(case["synthetic"] for case in workload(10))


def test_signature_verification_does_not_establish_verified_financial_savings():
    receipt={"receipt_signature":"synthetic-signature","cost_saved":100}
    assert providers.verify_receipt_signature(receipt,verifier=lambda r:True)=={"receipt_verified":True,"receipt_verification_status":"signature_verified","verified_savings_usd":None}
    assert not providers.verify_receipt_signature(receipt,verifier=lambda r:False)["receipt_verified"]
    def reject(receipt):raise ValueError("private receipt detail")
    failed=providers.verify_receipt_signature(receipt,verifier=reject)
    assert failed["receipt_verification_status"]=="verification_failed" and "private" not in str(failed)
    assert providers.verify_receipt_signature({})["receipt_verification_status"]=="unsigned"


def test_replay_routes_apply_workspace_guard_without_reading_private_inputs(tmp_path,monkeypatch):
    from starlette.requests import Request
    from backend import platform_store
    from backend.experiments import ReplayRequest,replay,replay_configuration,export_replay
    from fastapi import HTTPException
    monkeypatch.setattr(platform_store,"DB_PATH",tmp_path/"replay-route.db")
    monkeypatch.setenv("JANASHARE_MODE","local")
    local=Request({"type":"http","method":"POST","path":"/api/v2/replay","headers":[],"client":("127.0.0.1",1234)})
    config=resolve(replay_configuration(local))
    assert config["paid_execution"] is False and len(config["architectures"])==6
    result=resolve(replay(local,ReplayRequest(limit=10)))
    assert result["mode"]=="synthetic_local_replay"
    exported=resolve(export_replay(local,ReplayRequest(limit=1),format="csv"))
    assert exported.media_type=="text/csv"
    foreign=Request({"type":"http","method":"POST","path":"/api/v2/replay","headers":[],"client":("203.0.113.1",1234)})
    with pytest.raises(HTTPException) as denied:resolve(replay(foreign,ReplayRequest(limit=10)))
    assert denied.value.status_code==403


def test_requested_removal_ablations_and_disabled_prune_are_explicit():
    from backend.experiments import ReplayRequest,run_replay
    controls=["no_knowledge_dna","no_firewall","no_version_checks","no_zero_llm","no_commons","no_multilingual_normalization","no_prune"]
    result=run_replay(ReplayRequest(limit=10,ablations=controls))
    assert len(result["ablations"])==7
    by_id={row["id"]:row for row in result["ablations"]}
    assert by_id["no_knowledge_dna"]["measured"]["zero_llm_responses"]==0
    assert by_id["no_zero_llm"]["measured"]["zero_llm_responses"]==0
    assert by_id["no_prune"]["applicable"] is False
    assert "already disabled" in by_id["no_prune"]["note"]
    assert all(row["measured"]["provider_calls"]==0 for row in result["ablations"])
    assert [row["name"] for row in result["architectures"][:4]]==["Direct LLM","Conventional RAG","RAG + semantic cache","Prune-powered RAG"]


def test_negative_provider_estimated_savings_are_preserved_not_hidden():
    result=providers.normalize_response(payload(prune_metadata={"cost_saved":-0.012,"cost_with_prune_usd":0.02}),{},provider="prune",model="gpt-4o-mini",latency_ms=1)
    assert result["provider_estimated_savings_usd"]==-0.012
    assert result["verified_savings_usd"] is None

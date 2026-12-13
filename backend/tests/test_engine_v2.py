"""Adversarial safety, planner feasibility and multilingual invariants."""
from datetime import datetime, timezone

import pytest

from backend.engine import (
    PATHS, content_hash, fingerprint, firewall, normalize_query, plan_request, render_atom,
)


@pytest.fixture
def context():
    return {
        "scheme_id": "community-guide", "domain": "education", "jurisdiction": "India",
        "organization_id": "org-a", "language": "en", "source_versions": {"source-a": "v1"},
        "at": datetime(2026, 12, 12, tzinfo=timezone.utc),
    }


@pytest.fixture
def atom():
    content = ["A synthetic reading record", "One completed orientation form"]
    return {
        "id": "atom-documents", "scheme_id": "community-guide", "domain": "education",
        "category": "documents", "content": content, "source_document_id": "source-a",
        "source_version": "v1", "source": "https://example.gov/source", "jurisdiction": "India",
        "verification_status": "verified", "last_verified": "2026-12-01T00:00:00Z",
        "valid_until": "2027-01-01T00:00:00Z", "content_hash": content_hash(content),
        "dependencies": ["source-a:v1"], "sharing": "public-shareable", "approved": True,
        "organization_id": "org-a", "status": "active", "canonical": True,
    }


def test_multilingual_equivalent_canonical_intent():
    inputs = [
        ("What documents are needed for the community learning programme?", "en"),
        ("சமூக கற்றல் திட்டத்திற்கு தேவையான ஆவணங்கள் என்ன?", "ta"),
        ("Samuga learning thittam enna documents thevai?", "tanglish"),
    ]
    results = [normalize_query(q, language) for q, language in inputs]
    assert all(r["scheme_id"] == "community-guide" for r in results)
    # Tamil 'enna' / 'என்ன' asks what, but does not add factual description
    # when a more specific component was identified.
    assert all("documents" in r["components"] for r in results)
    assert all(r["intent"] == "documents" for r in results)
    assert len({r["canonical_query"] for r in results}) == 1


@pytest.mark.parametrize("change,reason", [
    ({"scheme_id": "nsp"}, "scheme_id_mismatch"),
    ({"jurisdiction": "Tamil Nadu"}, "jurisdiction_mismatch"),
    ({"source_version": "v0"}, "source_version_mismatch"),
    ({"verification_status": "unverified"}, "knowledge_not_verified"),
    ({"approved": False}, "sharing_not_approved"),
    ({"status": "stale"}, "knowledge_stale_or_superseded"),
    ({"private": True}, "private_citizen_context"),
    ({"valid_until": "2026-12-11T00:00:00Z"}, "knowledge_expired_or_not_yet_valid"),
    ({"last_verified": "2026-12-14T00:00:00Z"}, "knowledge_expired_or_not_yet_valid"),
    ({"last_verified": None}, "validity_evidence_missing"),
    ({"sharing": "session-private"}, "classification_not_reusable"),
    ({"eligibility_constraints": {"income": 100000}}, "eligibility_context_mismatch"),
    ({"content": ["Tampered fact"]}, "content_hash_mismatch"),
])
def test_firewall_rejects_near_identical_unsafe_candidates(atom, context, change, reason):
    assert firewall(atom, context)["allowed"]
    result = firewall({**atom, **change}, context)
    assert not result["allowed"] and reason in result["reasons"]


def test_organization_private_reuse_is_owner_only(atom, context):
    private = {**atom, "sharing": "organization-private"}
    assert firewall(private, context)["allowed"]
    assert not firewall(private, {**context, "organization_id": "org-b"})["allowed"]
    assert firewall(atom, {**context, "organization_id": "org-b"})["allowed"]


def test_fingerprint_is_constraint_scope_and_version_sensitive(context):
    assert fingerprint(context) == fingerprint(dict(reversed(list(context.items()))))
    for update in ({"source_versions": {"source-a": "v2"}}, {"organization_id": "org-b"}, {"language": "ta"}, {"eligibility_constraints": {"age": 18}}):
        assert fingerprint(context) != fingerprint({**context, **update})


def test_verified_atom_uses_zero_llm_deterministic_plan(atom, context):
    result = plan_request("What documents for community learning?", [atom], context)
    assert result["selected_path"] == "DETERMINISTIC_RESPONSE"
    assert result["reused_atom_ids"] == [atom["id"]]
    assert result["selected_plan"]["estimated_cost_usd"] == 0
    assert result["provider_called"] is False
    assert tuple(c["path"] for c in result["candidates"]) == PATHS
    assert all(c["rejection_reasons"] for c in result["candidates"] if not c["feasible"])


def test_unverified_atoms_cannot_be_promoted_by_similarity(atom, context):
    result = plan_request("What documents for community learning?", [{**atom, "verification_status": "demonstration_only"}], context)
    assert result["selected_path"] == "HUMAN_VERIFICATION_REQUIRED"
    assert result["reused_atom_ids"] == []
    assert result["firewall_checks"][0]["reasons"] == ["knowledge_not_verified"]


def test_ambiguous_query_requests_clarification():
    result = plan_request("Tell me what support exists", [], {})
    assert result["selected_path"] == "CLARIFICATION_REQUIRED"
    assert result["selected_plan"]["feasible"]


def test_partial_reuse_requires_verified_missing_source_and_budget(atom, context):
    query = normalize_query("What documents and benefits for community learning?")
    providers = {"prune": {"configured": True, "enabled": True, "estimated_cost_usd": 0.01, "estimated_latency_ms": 200}}
    budget = {"remaining_usd": 1, "per_request_limit_usd": 0.1, "request_count": 0, "request_limit": 10}
    lacking_source = plan_request(query, [atom], context, budget, providers)
    assert lacking_source["selected_path"] == "HUMAN_VERIFICATION_REQUIRED"
    valid = {**context, "source_evidence": {"documents": True, "benefit": True}}
    result = plan_request(query, [atom], valid, budget, providers)
    assert result["selected_path"] == "PARTIAL_KNOWLEDGE_REUSE"
    assert result["selected_plan"]["missing_components"] == ["benefit"]
    exhausted = plan_request(query, [atom], valid, {**budget, "remaining_usd": 0}, providers)
    assert exhausted["selected_path"] == "HUMAN_VERIFICATION_REQUIRED"


def test_missing_cost_cannot_bypass_governance(context):
    context = {**context, "source_evidence": {"description": True}}
    provider = {"prune": {"configured": True, "enabled": True}}
    result = plan_request("Tell me about community learning", [], context, {"remaining_usd": 10}, provider)
    candidate = next(c for c in result["candidates"] if c["path"] == "PRUNE_LLM_GENERATION")
    assert not candidate["feasible"] and candidate["estimated_cost_usd"] is None


def test_privacy_is_redacted_in_trace_and_shared_cache_is_rejected(atom, context):
    query = normalize_query("Community learning documents for synthetic@example.org 9876543210")
    assert query["contains_private"]
    assert "example.org" not in query["canonical_query"] and "9876543210" not in query["canonical_query"]
    result = plan_request(query, [atom], {**context, "shared_semantic_cache": True})
    assert result["selected_path"] == "HUMAN_VERIFICATION_REQUIRED"


def test_canonical_cross_language_reuse_and_numeric_rendering_consistency(atom, context):
    for language in ("en", "ta", "tanglish"):
        assert firewall(atom, {**context, "language": language})["allowed"]
    atom["content"] = "2 orientation sessions, fee 0"
    atom["content_hash"] = content_hash(atom["content"])
    atom["renderings"] = {"ta": {"verified": True, "source_version": "v1", "content": "2 அறிமுக அமர்வுகள், கட்டணம் 0"}}
    result = render_atom(atom, "ta")
    assert result["rendering_status"] == "validated_rendering"
    assert result["source"] == atom["source"] and result["content_hash"] == atom["content_hash"]
    atom["renderings"]["ta"]["content"] = "3 அறிமுக அமர்வுகள், கட்டணம் 0"
    invalid = render_atom(atom, "ta")
    assert invalid["rendering_status"] == "canonical_fallback"
    assert invalid["content"] == atom["content"]


def test_language_specific_rendering_not_reused_across_languages(atom, context):
    atom.update(canonical=False, language="en")
    assert not firewall(atom, {**context, "language": "ta"})["allowed"]


def test_version_stale_or_unreviewed_language_rendering_is_rejected(atom, context):
    atom.update(canonical=False, language="en")
    atom["renderings"]={"ta":{"content":atom["content"],"verified":True,"source_version":"v0"}}
    assert not firewall(atom,{**context,"language":"ta"})["allowed"]
    assert render_atom(atom,"ta")["rendering_status"]=="canonical_fallback"
    atom["renderings"]["ta"].update(source_version="v1",verified=False)
    assert not firewall(atom,{**context,"language":"ta"})["allowed"]


@pytest.mark.parametrize("question",[
    "What documents and deadline for the community learning programme?",
    "சமூக கற்றல் ஆவணங்கள் மற்றும் கடைசி தேதி என்ன?",
    "Samuga learning aavanangal kadaisi thethi enna?",
])
def test_missing_deadline_prevents_complete_answer(atom,context,question):
    query=normalize_query(question)
    assert set(query["components"])=={"documents","deadline"}
    result=plan_request(query,[atom],context)
    assert result["selected_path"]=="HUMAN_VERIFICATION_REQUIRED"
    assert result["selected_plan"]["available_components"]==["documents"]
    assert result["selected_plan"]["missing_components"]==["deadline"]
    assert result["reused_atom_ids"]==[]


def test_verified_deadline_and_contact_are_supported(atom,context):
    deadline={**atom,"id":"a-deadline","category":"deadline","content":"2026-12-31"}
    deadline["content_hash"]=content_hash(deadline["content"])
    contact={**atom,"id":"a-contact","category":"contact","content":"Visit the synthetic orientation desk"}
    contact["content_hash"]=content_hash(contact["content"])
    assert plan_request("community learning closing date",[deadline],context)["selected_path"]=="DETERMINISTIC_RESPONSE"
    assert plan_request("community learning contact",[contact],context)["selected_path"]=="DETERMINISTIC_RESPONSE"


def test_caller_records_are_not_mutated(atom, context):
    before = content_hash([atom, {k: str(v) for k, v in context.items()}])
    plan_request("Community learning documents", [atom], context)
    assert before == content_hash([atom, {k: str(v) for k, v in context.items()}])

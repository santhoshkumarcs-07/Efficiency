"""Correctness-constrained, deterministic compute planning.

This module performs no network calls and never considers semantic relevance alone
sufficient evidence for reuse. All timing/cost figures on candidate plans are
explicit policy estimates, not measurements or savings claims.
"""
from __future__ import annotations

import hashlib
import json
import re
from datetime import datetime, timezone
from typing import Any

PATHS = (
    "DETERMINISTIC_RESPONSE", "VERIFIED_KNOWLEDGE_ASSEMBLY",
    "PARTIAL_KNOWLEDGE_REUSE", "PRUNE_LLM_GENERATION", "DIRECT_LLM_BASELINE",
    "CLARIFICATION_REQUIRED", "HUMAN_VERIFICATION_REQUIRED",
)
LANGUAGES = ("en", "ta", "tanglish")
COMPONENTS = ("description", "documents", "steps", "benefit", "rules", "deadline", "contact")

_SCHEMES = {
    "community-guide": ("community-guide", "community guide", "community learning", "orientation", "synthetic", "சமூக", "samuga", "samudaya"),
    "pm-kisan": ("pm-kisan", "pm kisan", "kisan", "farmer", "farming", "agriculture", "விவசாய", "vivasayi", "vivasayam"),
    "pudhumai-penn": ("pudhumai", "pudhumaipenn", "pudhumai penn", "புதுமை", "புதுமைப்பெண்"),
    "mudra": ("mudra", "business", "micro enterprise", "loan", "முத்ரா", "தொழில்", "thozhil", "kadan"),
    "ncs": ("ncs", "career", "employment", "jobs", "job", "வேலை", "velai", "velai vaippu"),
    "nsp": ("nsp", "scholarship", "scholarships", "education", "student", "கல்வி", "உதவித்தொகை", "மாணவர்", "kalvi", "maanavar", "padippu", "uthavithogai"),
}
_COMPONENT_TERMS = {
    "documents": ("document", "documents", "checklist", "certificate", "ஆவண", "சான்றிதழ்", "aavanam", "aavanangal", "enna documents"),
    "steps": ("apply", "application", "procedure", "steps", "register", "விண்ணப்ப", "எப்படி", "eppadi", "vinnapp", "seivathu"),
    "benefit": ("benefit", "benefits", "amount", "payment", "money", "எவ்வளவு", "தொகை", "evvalavu", "thogai"),
    "rules": ("eligible", "eligibility", "criteria", "income", "threshold", "age", "தகுதி", "வருமான", "வயது", "thaguthi", "varumanam", "vayathu"),
    "deadline": ("deadline", "deadlines", "closing date", "last date", "due date", "கடைசி நாள்", "கடைசி தேதி", "காலக்கெடு", "kadaisi naal", "kadaisi thethi", "kaalakkedu"),
    "contact": ("contact", "contacts", "helpline", "phone", "telephone", "தொடர்பு", "உதவி எண்", "thodarbu", "udhavi enn"),
    "description": ("what is", "about", "description", "என்ன", "பற்றி", "enna", "patri"),
}


def content_hash(content: Any) -> str:
    """A stable digest of canonical JSON, independent of dictionary ordering."""
    canonical = json.dumps(content, sort_keys=True, ensure_ascii=False, separators=(",", ":"))
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def _contains(text: str, token: str) -> bool:
    # Latin words need boundaries: 'age' must not match 'wage'. Tamil stems
    # deliberately allow suffixes; this is a documented finite lexicon.
    if token.isascii():
        return re.search(r"(?<![a-z0-9])" + re.escape(token) + r"(?![a-z0-9])", text) is not None
    return token in text


def normalize_query(question: str, language: str = "en") -> dict:
    if language == "ta-Latn":
        language = "tanglish"
    if language not in LANGUAGES:
        raise ValueError("Supported languages are en, ta and tanglish")
    if not isinstance(question, str) or not question.strip():
        raise ValueError("A non-empty question is required")
    text = " ".join(question.casefold().split())
    contains_private = bool(re.search(r"[\w.+-]+@[\w.-]+\.[a-z]{2,}|\b\d[\d -]{8,}\d\b", text))
    # No raw personal material survives in canonical query or planner traces.
    text = re.sub(r"[\w.+-]+@[\w.-]+\.[a-z]{2,}", "[private]", text)
    text = re.sub(r"\b\d[\d -]{8,}\d\b", "[private]", text)
    matched_schemes = [scheme_id for scheme_id, terms in _SCHEMES.items() if any(_contains(text, term) for term in terms)]
    # An explicitly named scheme takes precedence over general topic words.
    named = [s for s in matched_schemes if s in {"community-guide", "pm-kisan", "pudhumai-penn", "mudra"}]
    scheme_id = named[0] if len(named) == 1 else matched_schemes[0] if len(matched_schemes) == 1 else None
    components = [key for key, terms in _COMPONENT_TERMS.items() if any(_contains(text, term) for term in terms)]
    if len(components) > 1 and "description" in components:
        components.remove("description")
    if not components:
        components = ["description"]
    intent = "eligibility" if "rules" in components else "application" if "steps" in components else "documents" if "documents" in components else "benefits" if "benefit" in components else "deadline" if "deadline" in components else "contact" if "contact" in components else "information"
    return {
        "canonical_query": ":".join([scheme_id or "unspecified", intent, ",".join(sorted(components))]),
        "intent": intent, "scheme_id": scheme_id, "components": components,
        "language": language, "contains_private": contains_private,
        "normalization_method": "deterministic_multilingual_lexicon",
        "ambiguous_schemes": matched_schemes if scheme_id is None else [],
    }


def fingerprint(value: dict) -> str:
    """Fingerprint context, including scope and constraints, rather than prose."""
    fields = {key: value.get(key) for key in (
        "domain", "scheme_id", "jurisdiction", "source_version", "source_versions",
        "eligibility_constraints", "language", "sharing", "organization_id",
        "valid_until", "valid_from", "session_id",
    )}
    return content_hash(fields)


def _date(value: Any) -> datetime | None:
    if isinstance(value, datetime):
        return value if value.tzinfo else None
    if not isinstance(value, str):
        return None
    try:
        result = datetime.fromisoformat(value.replace("Z", "+00:00"))
        return result if result.tzinfo else None
    except ValueError:
        return None


def _validated_rendering(atom: dict, language: str) -> bool:
    rendering = (atom.get("renderings") or {}).get(language)
    if not isinstance(rendering, dict) or rendering.get("verified") is not True or rendering.get("source_version") != atom.get("source_version") or "content" not in rendering:
        return False
    # Changing a number/date in translated prose invalidates its reuse even if
    # an earlier review flag was accidentally retained.
    numbers = lambda value: sorted(re.findall(r"\d+(?:[.,]\d+)*", json.dumps(value, ensure_ascii=False)))
    return numbers(atom.get("content")) == numbers(rendering["content"])


def firewall(atom: dict, context: dict) -> dict:
    """Fail closed on provenance, identity, scope, validity and fact integrity."""
    reasons: list[str] = []
    if atom.get("verification_status") != "verified":
        reasons.append("knowledge_not_verified")
    if atom.get("approved") is not True:
        reasons.append("sharing_not_approved")
    if atom.get("status", "active") != "active" or atom.get("superseded"):
        reasons.append("knowledge_stale_or_superseded")
    if atom.get("private") or atom.get("contains_private"):
        reasons.append("private_citizen_context")
    for key in ("domain", "scheme_id", "jurisdiction"):
        if context.get(key) is None or atom.get(key) != context.get(key):
            reasons.append(f"{key}_mismatch")
    sharing = atom.get("sharing", atom.get("classification"))
    if sharing in {"organization-private", "organization_private", "org-private", "org_private"}:
        if not context.get("organization_id") or atom.get("organization_id") != context.get("organization_id"):
            reasons.append("organization_scope_mismatch")
    elif sharing not in {"public-shareable", "public_shareable"}:
        reasons.append("classification_not_reusable")
    source = atom.get("source", atom.get("source_url"))
    if not isinstance(source, str) or not source.startswith("https://") or not atom.get("source_document_id"):
        reasons.append("source_provenance_missing")
    versions = context.get("source_versions") or {}
    expected_version = versions.get(atom.get("source_document_id"))
    if not atom.get("source_version") or not expected_version or atom.get("source_version") != expected_version:
        reasons.append("source_version_mismatch")
    now = _date(context.get("at")) if context.get("at") else datetime.now(timezone.utc)
    verified = _date(atom.get("last_verified"))
    expiry = _date(atom.get("valid_until"))
    valid_from = _date(atom.get("valid_from")) if atom.get("valid_from") else verified
    if not now or not verified or not expiry or not valid_from:
        reasons.append("validity_evidence_missing")
    elif not (verified <= now and valid_from <= now < expiry):
        reasons.append("knowledge_expired_or_not_yet_valid")
    constraints = atom.get("eligibility_constraints") or {}
    if constraints != (context.get("eligibility_constraints") or {}):
        reasons.append("eligibility_context_mismatch")
    language = context.get("language", "en")
    if language not in LANGUAGES:
        reasons.append("unsupported_language")
    # Canonical factual atoms are language independent. A pre-rendered text atom
    # is reusable only in its own language unless a validated rendering exists.
    if atom.get("canonical", True) is False and atom.get("language") != language and not _validated_rendering(atom, language):
        reasons.append("language_rendering_mismatch")
    if not atom.get("content_hash") or atom["content_hash"] != content_hash(atom.get("content")):
        reasons.append("content_hash_mismatch")
    return {"allowed": not reasons, "reasons": reasons, "atom_id": atom.get("id"), "context_fingerprint": fingerprint(context)}


def _provider_policy(providers: dict, name: str) -> dict:
    policy = providers.get(name) or {}
    if not isinstance(policy, dict):
        return {"configured": False, "enabled": False}
    return policy


def _nonnegative(value: Any) -> float | None:
    try:
        result = float(value)
        return result if result >= 0 and result < float("inf") else None
    except (ValueError, TypeError):
        return None


def plan_request(query: str | dict, atoms: list[dict], context: dict | None = None,
                 budget: dict | None = None, providers: dict | None = None) -> dict:
    context, budget, providers = dict(context or {}), dict(budget or {}), dict(providers or {})
    decomposition = normalize_query(query, context.get("language", "en")) if isinstance(query, str) else dict(query)
    context.setdefault("language", decomposition.get("language", "en"))
    context.setdefault("domain", "public-welfare")
    context.setdefault("scheme_id", decomposition.get("scheme_id"))
    required = list(dict.fromkeys(c for c in decomposition.get("components", ["description"]) if c in COMPONENTS)) or ["description"]
    relevant = [a for a in atoms if a.get("scheme_id") == context.get("scheme_id") and a.get("category") in required]
    checks = [firewall(atom, context) for atom in relevant]
    allowed = [atom for atom, check in zip(relevant, checks) if check["allowed"]]
    # One compatible current atom per component is enough; deterministic ordering
    # avoids duplicate facts and makes the inspector independently reproducible.
    selected_atoms: dict[str, dict] = {}
    for atom in sorted(allowed, key=lambda a: str(a.get("id"))):
        selected_atoms.setdefault(atom["category"], atom)
    available = [component for component in required if component in selected_atoms]
    missing = [component for component in required if component not in selected_atoms]
    full = not missing
    privacy_ok = not decomposition.get("contains_private") or not context.get("shared_semantic_cache", False)
    # Provider generation is never permitted to fill unsupported facts. The
    # caller must separately establish complete verified source coverage.
    source_evidence = context.get("source_evidence") or {}
    source_coverage = all(source_evidence.get(c) is True for c in required)
    candidates = []

    def add(path: str, feasible: bool, reasons: list[str], cost: float | None = 0.0,
            latency: float | None = None, source_valid: bool | None = None, budget_ok: bool = True):
        candidates.append({
            "id": f"plan-{path.lower()}", "path": path,
            "required_components": required, "available_components": available,
            "missing_components": missing, "estimated_cost_usd": cost,
            "estimated_latency_ms": latency, "estimate_basis": "configured_policy; not measured",
            "source_valid": full if source_valid is None else source_valid,
            "privacy_compatible": privacy_ok, "quality_evidence": {
                "required_count": len(required), "verified_component_count": len(available),
                "source_coverage": len(available) / len(required),
                "fact_authority": "verified structured facts; no model confidence score",
            }, "budget_compatible": budget_ok, "feasible": bool(feasible),
            "rejection_reasons": [] if feasible else list(dict.fromkeys(reasons)),
        })

    known = bool(context.get("scheme_id"))
    deterministic = full and decomposition.get("intent") in {"eligibility", "documents", "application", "benefits", "deadline", "contact"}
    add("DETERMINISTIC_RESPONSE", known and deterministic and privacy_ok,
        ["verified_components_missing"] if not full else ["not_a_deterministic_intent"] if not deterministic else ["private_shared_cache_conflict"])
    add("VERIFIED_KNOWLEDGE_ASSEMBLY", known and full and privacy_ok,
        ["verified_components_missing"] if not full else ["private_shared_cache_conflict"])

    def provider_feasible(name: str) -> tuple[bool, list[str], float | None, float | None, bool]:
        policy = _provider_policy(providers, name)
        cost = _nonnegative(policy.get("estimated_cost_usd"))
        latency = _nonnegative(policy.get("estimated_latency_ms"))
        remaining = _nonnegative(budget.get("remaining_usd"))
        cap = _nonnegative(budget.get("per_request_limit_usd"))
        count, limit = _nonnegative(budget.get("request_count", 0)), _nonnegative(budget.get("request_limit"))
        budget_ok = bool(cost is not None and remaining is not None and cap is not None and cost <= remaining and cost <= cap and count is not None and limit is not None and count < limit)
        reasons = []
        if policy.get("configured") is not True: reasons.append("provider_not_configured")
        if policy.get("enabled") is not True: reasons.append("paid_execution_not_enabled")
        if not source_coverage: reasons.append("verified_source_coverage_missing")
        if not privacy_ok: reasons.append("private_shared_cache_conflict")
        if not budget_ok: reasons.append("budget_or_cost_evidence_missing_or_exhausted")
        if not known: reasons.append("scheme_not_identified")
        if decomposition.get("contains_private") and policy.get("private_cache_off") is not True:
            reasons.append("private_provider_cache_bypass_required")
        return not reasons, reasons, cost, latency, budget_ok

    prune_ok, prune_reasons, prune_cost, prune_latency, prune_budget = provider_feasible("prune")
    partial = bool(available and missing)
    add("PARTIAL_KNOWLEDGE_REUSE", partial and prune_ok,
        (["partial_coverage_not_applicable"] if not partial else []) + prune_reasons,
        prune_cost, prune_latency, source_coverage, prune_budget)
    add("PRUNE_LLM_GENERATION", prune_ok, prune_reasons, prune_cost, prune_latency, source_coverage, prune_budget)
    direct_ok, direct_reasons, direct_cost, direct_latency, direct_budget = provider_feasible("direct")
    if not context.get("baseline_requested"):
        direct_ok = False
        direct_reasons.append("baseline_requires_explicit_selection")
    add("DIRECT_LLM_BASELINE", direct_ok, direct_reasons, direct_cost, direct_latency, source_coverage, direct_budget)
    clarification = not known
    add("CLARIFICATION_REQUIRED", clarification, ["scheme_already_identified"], source_valid=False)
    needs_human = known and (bool(missing) or not privacy_ok)
    add("HUMAN_VERIFICATION_REQUIRED", needs_human, ["verified_response_available"], source_valid=False)
    # Safety paths are fallbacks, not zero-cost competitors to feasible answers.
    execution = [c for c in candidates[:5] if c["feasible"]]
    rank = {name: index for index, name in enumerate(PATHS)}
    selected = min(execution, key=lambda c: (c["estimated_cost_usd"] if c["estimated_cost_usd"] is not None else float("inf"), c["estimated_latency_ms"] if c["estimated_latency_ms"] is not None else float("inf"), rank[c["path"]])) if execution else candidates[5] if clarification else candidates[6]
    reuse_ids = [selected_atoms[c]["id"] for c in available] if selected["path"] in {"DETERMINISTIC_RESPONSE", "VERIFIED_KNOWLEDGE_ASSEMBLY", "PARTIAL_KNOWLEDGE_REUSE"} else []
    return {
        "selected_plan": selected, "selected_path": selected["path"], "candidates": candidates,
        "decomposition": decomposition, "reused_atom_ids": reuse_ids,
        "firewall_checks": checks, "context_fingerprint": fingerprint(context),
        "explanation": "Lowest estimated-cost feasible plan, after mandatory source, scope, privacy and budget checks." if execution else "No fact-producing plan satisfies mandatory constraints; request clarification or human verification.",
        "provider_called": False,
    }


_LABELS = {
    "en": {"description": "Programme information", "documents": "Documents to prepare", "steps": "Application steps", "benefit": "Benefit", "rules": "Eligibility criteria", "deadline": "Application deadline", "contact": "Contact reference", "source": "Source reference"},
    "ta": {"description": "திட்டத் தகவல்", "documents": "தேவையான ஆவணங்கள்", "steps": "விண்ணப்பிக்கும் படிகள்", "benefit": "பயன்", "rules": "தகுதி நிபந்தனைகள்", "deadline": "விண்ணப்பக் காலக்கெடு", "contact": "தொடர்புக் குறிப்பு", "source": "ஆதாரக் குறிப்பு"},
    "tanglish": {"description": "Thitta thagaval", "documents": "Thevaiyana aavanangal", "steps": "Vinnappikkum padigal", "benefit": "Payan", "rules": "Thaguthi nibandhanaigal", "deadline": "Vinnappa kaalakkedu", "contact": "Thodarbu kurippu", "source": "Aadhaara kurippu"},
}


def render_atom(atom: dict, language: str = "en") -> dict:
    """Render validated facts without translating or changing numeric evidence.

    Pre-approved language renderings can supply translated prose. Without them,
    facts remain in their canonical language with a transparent fallback marker.
    This finite renderer never claims arbitrary machine translation.
    """
    if language not in LANGUAGES:
        raise ValueError("Unsupported language")
    renderings = atom.get("renderings") or {}
    rendering = renderings.get(language)
    if _validated_rendering(atom, language):
        rendered_content = rendering.get("content", atom.get("content"))
        valid = True
    else:
        valid = False
    return {
        "atom_id": atom.get("id"), "language": language,
        "label": _LABELS[language].get(atom.get("category"), _LABELS[language]["description"]),
        "content": rendered_content if valid else atom.get("content"),
        "source": atom.get("source", atom.get("source_url")),
        "source_label": _LABELS[language]["source"], "source_version": atom.get("source_version"),
        "content_hash": atom.get("content_hash"),
        "rendering_status": "validated_rendering" if valid else "canonical_fallback",
        "facts_changed": False,
    }

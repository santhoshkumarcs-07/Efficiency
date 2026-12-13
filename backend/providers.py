"""Server-only, non-streaming provider adapters with explicit evidence semantics.

The gateway's dollar fields are list-price estimates, not independently measured
billing. This module does not invent fallback calls or verify signatures merely
because a signature is present. Callers enforce authorization and paid consent.
"""
from __future__ import annotations
import math
import os
import re
import time
from urllib.parse import urlsplit, urlunsplit
from typing import Any
import httpx


class ProviderUnavailable(RuntimeError):
    """Safe to show to operators: never contains response bodies or credentials."""
    def __init__(self, message: str, *, code: str = "provider_unavailable", retryable: bool = False):
        super().__init__(message)
        self.code = code
        self.retryable = retryable

def completion_url(provider: str) -> str:
    """Operator-configured OpenAI-compatible base URL; never accept URL credentials."""
    name="PRUNE_BASE_URL" if provider=="prune" else "OPENAI_BASE_URL"
    default="https://api.withprune.com/v1" if provider=="prune" else "https://api.openai.com/v1"
    value=os.getenv(name,default).strip()
    try:
        parsed=urlsplit(value)
        if parsed.scheme!="https" or not parsed.hostname or parsed.username or parsed.password or parsed.query or parsed.fragment:
            raise ValueError()
        path=parsed.path.rstrip("/")
        if not path:
            path="/v1"
        if not path.endswith("/chat/completions"):
            path+="/chat/completions"
        return urlunsplit((parsed.scheme,parsed.netloc,path,"",""))
    except (ValueError,TypeError):
        raise ProviderUnavailable(f"{name} must be a valid HTTPS API base URL without credentials or query parameters",code="invalid_configuration") from None


RECEIPT_FIELDS = {
    "cache_hit", "cache_type", "cost_saved", "cost_without_prune_usd",
    "cost_with_prune_usd", "tokens_saved", "input_tokens", "output_tokens",
    "prompt_tokens", "completion_tokens", "original_model", "routed_model",
    "receipt_request_sha256", "receipt_signature", "receipt_signature_alg",
    "receipt_key_id", "receipt_id", "receipt_signed_at", "signature", "signature_algorithm",
    "compression_ratio", "route_applied", "route_reason",
}


def _number(value: Any, *, integer: bool = False, signed: bool = False):
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return None
    if not math.isfinite(value) or (value < 0 and not signed) or (integer and int(value) != value):
        return None
    return int(value) if integer else float(value)


def _label(value: Any):
    return value[:256] if isinstance(value, str) else None


def _header(headers, name):
    return _label(headers.get(name))


def normalize_response(body, headers, *, provider: str, model: str, latency_ms: float):
    """Validate a provider payload; normalize unavailable values to None."""
    if not isinstance(body, dict):
        raise ProviderUnavailable(f"{provider} returned an invalid response", code="invalid_response")
    usage = {} if body.get("usage") is None else body["usage"]
    raw_metadata = ({} if body.get("prune_metadata") is None else body["prune_metadata"]) if provider == "prune" else {}
    choices = body.get("choices") or []
    if (not isinstance(usage, dict) or not isinstance(raw_metadata, dict)
        or not isinstance(choices, list) or not choices or not isinstance(choices[0], dict)
        or not isinstance(choices[0].get("message"), dict)
        or not isinstance(choices[0]["message"].get("content"), str)
        or not choices[0]["message"]["content"].strip()):
        raise ProviderUnavailable(f"{provider} returned an invalid response", code="invalid_response")
    # Keep evidence metadata, never arbitrary provider data that could contain prompts.
    metadata = {key: value for key, value in raw_metadata.items()
                if key in RECEIPT_FIELDS and (isinstance(value, (str, int, float, bool)) or value is None)}
    cache_hit = raw_metadata.get("cache_hit")
    if not isinstance(cache_hit, bool):
        header_hit = _header(headers, "X-Prune-Cache-Hit") if provider == "prune" else None
        cache_hit = {"true": True, "false": False}.get((header_hit or "").lower())
    cost = _number(raw_metadata.get("cost_with_prune_usd"))
    return {
        "response": choices[0]["message"]["content"],
        "provider": provider,
        "upstream_provider": _header(headers, "X-Prune-Provider") if provider == "prune" else "openai",
        "model": _label(body.get("model")) or model,
        "requested_model": model,
        "input_tokens": _number(usage.get("prompt_tokens"), integer=True),
        "output_tokens": _number(usage.get("completion_tokens"), integer=True),
        "latency_ms": round(latency_ms, 3),
        "actual_cost_usd": None,
        "cost_usd": cost,
        "cost_basis": "provider_reported_list_price_estimate" if cost is not None else "unavailable",
        "provider_estimated_savings_usd": _number(raw_metadata.get("cost_saved"), signed=True),
        "verified_savings_usd": None,
        "cache_hit": cache_hit,
        "cache_status": _label(raw_metadata.get("cache_type")) or (_header(headers, "X-Prune-Cache-Type") if provider == "prune" else None),
        "optimization_metadata": metadata,
        "receipt_id": _label(raw_metadata.get("receipt_id")),
        "receipt_request_hash": _label(raw_metadata.get("receipt_request_sha256")),
        "receipt_verified": False,
        "receipt_verification_status": "not_verified" if metadata else "unavailable",
        "model_equivalent": (_label(body.get("model")) or model) == model,
        "error": None,
    }


async def complete(messages, *, provider="prune", model="gpt-4o-mini", private=True,
                   organization_id=None, run_id=None, max_cost_usd=None, max_tokens=512):
    """Execute exactly one authorized call. No direct fallback or hidden retry.

    Passing private=False only enables exact caching. Semantic caching remains
    disabled here because account isolation is not citizen context isolation.
    """
    if provider not in {"prune", "direct"}:
        raise ValueError("Unsupported provider")
    if not isinstance(messages, list) or not messages or len(messages) > 50:
        raise ValueError("A bounded message list is required")
    if any(not isinstance(item, dict) or item.get("role") not in {"system", "user", "assistant"}
           or not isinstance(item.get("content"), str) or len(item["content"]) > 20000 for item in messages):
        raise ValueError("Invalid message schema")
    if not isinstance(model, str) or not model or len(model) > 100:
        raise ValueError("Invalid model")
    if isinstance(max_tokens, bool) or not isinstance(max_tokens, int) or not 1 <= max_tokens <= 4096:
        raise ValueError("Output token limit must be between 1 and 4096")
    if max_cost_usd is not None and (_number(max_cost_usd) is None or max_cost_usd <= 0):
        raise ValueError("A positive finite request budget is required")
    for identifier in [organization_id, run_id]:
        if identifier is not None and (not isinstance(identifier, str) or not re.fullmatch(r"[A-Za-z0-9_.:-]{1,120}", identifier)):
            raise ValueError("Invalid request scope identifier")
    key = os.getenv("PRUNE_API_KEY" if provider == "prune" else "OPENAI_API_KEY")
    if not key:
        raise ProviderUnavailable(f"{provider} credentials are not configured", code="not_configured")
    url = completion_url(provider)
    headers = {"Authorization": f"Bearer {key}", "Content-Type": "application/json"}
    if provider == "prune":
        headers["X-Prune-Cache"] = "off" if private else "exact"
        headers["X-Prune-Feature-Id"] = "janashare-knowledge-generation"
        if organization_id:
            headers["X-Prune-Customer-Id"] = organization_id
        if run_id:
            headers["X-Prune-Run-Id"] = run_id
        if max_cost_usd is not None and run_id:
            headers["X-Prune-Run-Budget-Usd"] = str(max_cost_usd)
    started = time.perf_counter()
    try:
        async with httpx.AsyncClient(timeout=40, follow_redirects=False) as client:
            response = await client.post(url, headers=headers, json={"model": model, "messages": messages, "temperature": 0, "max_tokens": max_tokens})
            response.raise_for_status()
            body = response.json()
    except httpx.HTTPStatusError as exc:
        status = exc.response.status_code
        code = "rate_limited" if status == 429 else "authentication_failed" if status in {401, 403} else "provider_http_error"
        raise ProviderUnavailable(f"{provider} request failed ({status}); no fallback was used", code=code, retryable=status == 429 or status >= 500) from None
    except (httpx.HTTPError, ValueError):
        raise ProviderUnavailable(f"{provider} request failed; no fallback was used", code="transport_or_payload_error", retryable=True) from None
    return normalize_response(body, response.headers, provider=provider, model=model,
                              latency_ms=(time.perf_counter() - started) * 1000)


def verify_receipt_signature(receipt, *, verifier=None):
    """Explicit optional SDK verification; may fetch Prune's published public key.

    It authenticates provider metadata, never independent costs or answer quality.
    No signing algorithm or allowlist is invented in application code.
    """
    if not isinstance(receipt, dict) or not isinstance(receipt.get("receipt_signature"), str):
        return {"receipt_verified": False, "receipt_verification_status": "unsigned", "verified_savings_usd": None}
    if len(str(receipt)) > 65536:
        return {"receipt_verified": False, "receipt_verification_status": "invalid_payload", "verified_savings_usd": None}
    if verifier is None:
        try:
            from prune.verify import verify_receipt
            verifier = verify_receipt
        except ImportError:
            return {"receipt_verified": False, "receipt_verification_status": "sdk_unavailable", "verified_savings_usd": None}
    try:
        outcome=verifier(receipt)
    except Exception:
        # SDK exceptions may contain receipt or HTTP material; do not expose them.
        return {"receipt_verified": False, "receipt_verification_status": "verification_failed", "verified_savings_usd": None}
    verified=outcome is True or outcome is None
    return {"receipt_verified": verified,"receipt_verification_status": "signature_verified" if verified else "verification_failed", "verified_savings_usd": None}

# Prune integration

Documentation checked on 12 December 2026. These are provider documentation claims, not measured JANASHARE results.

## Request contract

The [official quickstart](https://www.withprune.com/docs) documents `POST https://api.withprune.com/v1/chat/completions`, with `Authorization: Bearer $PRUNE_API_KEY` and an OpenAI-compatible `model` and `messages` JSON body. Provider keys must be vaulted in the Prune dashboard. Read the Prune key only on the server.

Successful responses may include `prune_metadata`, with `X-Prune-Provider` and `X-Prune-Cache-Hit` headers. Missing metadata is unavailable; it is never zero by implication. The Responses API is explicitly unsupported in this quickstart.

The [machine-readable reference](https://www.withprune.com/llms-full.txt) documents `X-Prune-Cache: off | exact | normalized | semantic`, routing headers and Shield error codes. Disable gateway caching for personalized requests. Account-level isolation alone does not establish citizen-level isolation. Compression, routing, cache and Shield are documented capabilities; their operation on a particular request requires returned evidence.

## Receipts and interpretation

The [signed receipt guide](https://www.withprune.com/docs/receipts) documents `cost_without_prune_usd`, `cost_with_prune_usd`, `cost_saved`, token fields and request hashes. It describes Ed25519 verification through `prune.verify.verify_receipt`, using `prune-sdk>=0.3.3`, and a public-key endpoint. A signature's presence does not prove successful verification. Preserve verification status separately from provider-reported metadata. A valid signature authenticates the provider's claim; it does not independently establish the counterfactual cost or answer quality.

The [request lifecycle reference](https://www.withprune.com/docs/how-it-works) describes `cost_saved` as an estimate using list pricing. Display it as provider-reported estimated savings, even when a receipt signature verifies. Compare returned models before calling a benchmark model-equivalent; this research did not establish a reliable routing-disable request header. The lifecycle reference mentions `X-Prune-Key`, while the quickstart explicitly supplies Bearer authentication; the adapter follows the latter documented request example.

## Live verification blocker

No credentials were supplied for this build. Do not label the integration connected until a real request succeeds. Do not silently substitute a direct provider when Prune fails. Paid tests require an explicit spending limit and user confirmation. Run repeated identical requests only with synthetic public content; capture actual response metadata and compare equivalent models, prompts and generation settings. Gateway routing must be evaluated separately from model-isolated comparisons. No marketing savings percentage should populate the application's dashboard.


## Version 2 adapter and evidence semantics

Rechecked official documentation on 12 December 2026. `backend/providers.py` provides one bounded non-streaming request with no silent retry or fallback. It validates messages and scope identifiers, disables redirects, caps output tokens, and returns safe errors without provider bodies or credentials. Optional organization/run attribution and run-budget headers follow the documented contract. Application authorization, consent and budget reservations remain the caller's responsibility; a header is not a guarantee of final billing.

Normalized `cost_usd` is a provider-reported list-price estimate when returned. `actual_cost_usd` and `verified_savings_usd` remain unavailable. Input/output tokens and cache status are unavailable when absent. Negative provider-estimated savings are retained rather than clamped or hidden. Receipt identifiers and hashes are captured only if supplied. A signature is retained as evidence but `receipt_verified` remains false: the separate optional `verify_receipt_signature` utility has not been executed against a real receipt. Unknown metadata is not persisted, to avoid accidental prompt retention. The explicit verifier uses the official `prune.verify.verify_receipt` procedure (optional `prune-sdk>=0.3.3`); it can fetch the published public key. SDK absence, an unsigned payload or verification failure remains unverified. No custom signing algorithm is invented.

Mocked contract tests cover private cache bypass, scoped headers, malformed payloads, optional fields, invalid numeric values, safe rate-limit errors and no fallback. These are not live connectivity tests. The normal inspect/execute routes disable paid requests even when credentials are present. The separate admin `/api/v2/generate` evaluation route additionally requires `JANASHARE_ENABLE_PAID_EXECUTION=true`, current server-side per-model pricing, explicit `confirm_paid`, a maximum USD amount, complete verified public source facts and an atomic organization budget reservation. It disables gateway caching and sends canonical intent instead of the raw citizen question. Returned content remains unverified and organization-private. Failure does not silently release a possibly billed reservation or fall back to another provider. No real paid call has been made.


## Deployment configuration

`PRUNE_BASE_URL` is now configurable on the backend, defaulting to `https://api.withprune.com/v1`. HTTPS bases ending in `/v1` and complete `/chat/completions` endpoints are normalized without duplication. URL credentials, query strings, fragments and non-HTTPS schemes are rejected. `OPENAI_BASE_URL` configures the direct adapter separately. Put keys and these provider settings on the FastAPI Vercel project, not the frontend. Mocked adapter tests do not establish live credentials, billing, gateway optimization or signed receipt verification.

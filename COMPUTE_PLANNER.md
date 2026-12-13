# Minimum compute planner

`plan_request` in `backend/engine.py` evaluates seven candidate paths:

1. `DETERMINISTIC_RESPONSE`
2. `VERIFIED_KNOWLEDGE_ASSEMBLY`
3. `PARTIAL_KNOWLEDGE_REUSE`
4. `PRUNE_LLM_GENERATION`
5. `DIRECT_LLM_BASELINE`
6. `CLARIFICATION_REQUIRED`
7. `HUMAN_VERIFICATION_REQUIRED`

Each candidate includes required, available and missing components; estimated cost/latency; evidence coverage; source, privacy and budget compatibility; feasibility; and rejection reasons. Verified source coverage, context isolation and validity are hard constraints. The planner picks the lowest estimated-cost feasible response path, with latency and deterministic path ordering as tie breakers. Safety fallbacks compete only when no answer-producing plan is feasible.

Cost and latency estimates are configuration inputs, not observed provider statistics. Missing estimates make paid plans infeasible. An LLM confidence score is never used. The direct baseline requires explicit selection. Provider generation requires complete verified source evidence, enabled credentials, bounded budget and cache bypass for private context. Minimum-compute assistance never triggers paid execution in this build. A separate explicitly gated admin `/generate` override can evaluate a provider with verified public facts, configured pricing, maximum cost reservation and confirmation; it is not represented as the least-cost planner choice. No paid evaluation was executed during this build.

Inspecting a plan records a sanitized run without saving the question or a citizen profile. Executing re-evaluates current atoms and budget instead of blindly replaying a previously inspected plan. Source changes therefore affect subsequent decisions.

A zero-LLM plan has zero model expenditure but still consumes application infrastructure. No avoided monetary cost or Prune savings is inferred from avoiding a call. Local compute receipts are explicitly separate from provider receipts.

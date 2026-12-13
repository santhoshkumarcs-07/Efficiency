# Benchmark and replay methodology

## Executable experiments

`backend/experiments.py` supplies an authenticated synthetic-only replay router at `/api/v2/replay`. It never calls providers, reads citizen prompts or mutates workspace knowledge. A fixed deterministic workload covers ten categories: repeated requests, partial overlap, English/Tamil/Tanglish equivalence, incompatible context, changed source, missing eligibility evidence, exhausted budget, organization isolation, unavailable provider and private context.

POST `{ "limit": 10, "cold_cache": true, "ablations": [] }` to run 1–1000 cases. Configuration, workload, creation time, measurement definitions and case records are returned. The workload generator is deterministic with a fixed fixture date; latency varies with host load and should not be compared across hosts without repeated controlled trials.

## Six architecture rows

| ID | Architecture | Current evidence |
| --- | --- | --- |
| A | Direct LLM | Unavailable: no authorized live workload |
| B | Conventional RAG | Unavailable: no authorized live workload |
| C | RAG + semantic cache | Unavailable: an equivalent provider baseline is required |
| D | Prune-powered RAG | Unavailable: an equivalent provider baseline is required |
| E | JANASHARE without Prune | Measured synthetic local planning, safety checks and memoization |
| F | JANASHARE with Prune | Same enabled local path as E; copied measurements explicitly labelled; gateway comparison unavailable |

E versus F is not a measured optimization comparison. Application zero-LLM responses do not count as Prune savings. Token, billed cost and verified savings values remain null for this experiment.

## Metrics and warmup

`perf_counter` measures local processing intervals. Aggregates include arithmetic mean, median and nearest-rank P95, safe-outcome agreement with expected synthetic abstention/reuse, zero-LLM response count, abstention count and decision-cache hits. A correct abstention is counted separately from an answer. These are not semantic answer-quality, official eligibility, live source-correctness or privacy certification scores.

Cold mode starts with an empty local decision memo. Warm mode performs real local prefill for every distinct compatible workload decision outside measured intervals, then measures the corresponding lookups. Each key includes context mutations and ablation identity. Cold mode has at least its first miss; later repeated compatible decisions may hit. The cache is not a deployed shared response cache and does not represent Prune warm/cold behavior.

## Ablations

The seven requested removal experiments are `no_knowledge_dna`, `no_firewall`, `no_version_checks` (immune-system version guard), `no_zero_llm`, `no_commons`, `no_multilingual_normalization` and `no_prune`. An additional backwards-compatible `no_planner` control is accepted. All operate only on isolated synthetic fixtures. `no_prune` is explicitly not applicable to current measured paths because the gateway is already disabled; it cannot show a gateway effect. Removing a safety check deliberately permits unsafe counterfactuals; compare safe-outcome counts to the unchanged policy. No live safety control is changed.

Export the result already returned by the API as JSON for exact measurement preservation. `/api/v2/replay/export?format=csv` or `format=json` executes a new measured replay with the supplied configuration; timestamps and timings will differ. CSV contains architecture availability plus per-case observations. Save configuration, fixture workload and host details with any published result.

## Future paid comparison protocol

Before any paid workload: configure server-only credentials, implement enabled authorization and budget reservation, choose a model/output cap, show the maximum requested spend and obtain explicit consent. Use equivalent model, messages, sources and generation settings for isolated gateway evaluation. Record the returned model and report routing differences separately. Use fresh public synthetic cache namespaces for cold experiments; no undocumented cache deletion is assumed. Report failures and quality regressions, and keep provider-estimated counterfactual savings distinct from independently measured billing.

The legacy `/api/benchmarks` remains a separate local keyword retrieval/redaction test. It is not the six-architecture experiment.

# Research context and prior art

JANASHARE combines established techniques into an inspectable civic-information workflow. The implementation does not claim to invent retrieval, semantic caching, dependency invalidation, policy planning, access control or multilingual rendering.

- [Lewis et al., Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks](https://arxiv.org/abs/2005.11401) combines parametric generation with retrieved non-parametric memory. JANASHARE's local path is simpler: it deterministically composes versioned structured facts and can abstain without a model.
- [GPTCache documentation](https://gptcache.readthedocs.io/en/latest/) describes exact and similarity-based reuse for LLM responses. JANASHARE's firewall treats contextual compatibility and provenance as additional mandatory checks; its current live store has no embedding semantic-cache implementation.
- [PostgreSQL row security](https://www.postgresql.org/docs/current/ddl-rowsecurity.html) provides policy-based row restrictions. JANASHARE's running local store is SQLite with scoped application queries and foreign keys. Included PostgreSQL migrations are a deployment reference, not evidence of live RLS enforcement.
- [Prune's official quickstart](https://www.withprune.com/docs) describes its OpenAI-compatible gateway. JANASHARE separates application knowledge reuse from gateway optimization, and treats available dollar metadata as provider estimates rather than verified billed savings.

The product contribution is an integrated, explainable demonstration: composable facts, mandatory context checks, transparent plan rejection, selective source-change invalidation, approved sharing and explicit evidence semantics. A research novelty claim would require stronger literature review, comparable live workloads and independent empirical results.

## Evaluation boundary

The replay uses deterministic synthetic cases for repeated questions, partial overlap, cross-language intent, incompatible contexts, changed sources, missing rules, exhausted budget, private organizations, unavailable providers and private records. Six architecture rows distinguish unavailable paid baselines from actual local measurements. E and F execute identical enabled application paths because Prune is disabled; they do not measure a gateway effect. Counterfactual ablations are synthetic-only and never relax live safety.

No user welfare outcome, real-world beneficiary count, provider savings improvement or state-of-the-art result is claimed.

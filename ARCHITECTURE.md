# Implemented architecture

JANASHARE AI 2.0 is a modular monolith: a Next.js/React/TypeScript interface proxies `/api/*` to a separately running FastAPI process. SQLite provides the executable local store. PostgreSQL/Supabase migrations are references, not the running database adapter. No Redis service, local model download or microservice cluster is required.

## Modules and ownership

- `backend/main.py`: compatible legacy citizen API and local retrieval benchmark, plus v2 router integration.
- `backend/engine.py`: pure multilingual normalization, content/context hashes, firewall decisions, constrained plan ranking and rendering.
- `backend/platform_store.py`: persistent organizations, memberships, source versions, atoms, dependencies, events, runs, budgets, contributions and reuse events. SQL reads/writes carry organization scope.
- `backend/platform.py`: workspace credentials/memberships, role checks, planner orchestration, deterministic execution, selective document invalidation, review/sharing workflows and ledger.
- `backend/providers.py`: bounded direct/Prune non-streaming adapters; provider calls disabled by default; an explicit guarded admin evaluation route is available.
- `backend/experiments.py`: synthetic-only six-row replay and ablations, local measurement and exports.
- `backend/knowledge.py`: preserved v1 freshness utility.

## Processing

Question → finite multilingual normalization → required components → visible scoped atom retrieval → provenance/version/freshness/privacy validation → candidate feasibility → minimum estimated-cost plan → verified deterministic assembly or safe abstention → local evidence receipt → scoped impact ledger.

The inspect endpoint records a sanitized plan. Execute replans with the current source versions and budget; it does not trust a stale browser-selected plan. Only verified feasible deterministic paths produce fact components. Unsupported government facts never become verified through generation. Synthetic fixtures and real welfare references are labelled separately.

## Persistence

The v2 store defaults to `backend/platform.db`, separate from v1 `backend/janashare.db`. `JANASHARE_PLATFORM_DB` and `JANASHARE_DB` can override them. Foreign keys are enabled in v2. Source document versions and public component hashes are persisted. Raw citizen questions, identity documents and private eligibility profiles are not persisted in runs. A request descriptor hash is not treated as an anonymous identity.

## Contracts

`GET /api/v2/bootstrap` returns the selected organization, available memberships, derived metrics, visible atoms/documents, graph, recent events, integration status and budget. The UI can refresh after a mutation rather than inventing optimistic metrics.

`POST /api/v2/inspect` accepts `question`, `language`, optional `scheme_id`, `jurisdiction` and `paid_confirmation`. It returns decomposition, selected plan/path, all candidate reasons, firewall checks, reuse identifiers and a run identifier. `POST /api/v2/execute` additionally returns a structured result and application receipt. A true paid confirmation is rejected by inspect/execute. The separate `/generate` route requires an additional server flag, admin confirmation, model pricing policy, bounded output and maximum cost reservation. It sends only canonical intent and verified public facts, never the raw citizen prompt. Generated text is stored as unverified organization-private knowledge; provider evidence remains distinct from authoritative source facts. Reservations remain held for billing reconciliation, including failed or invalid responses.

Source revisions compare canonical components. Verification and sharing routes require editor/admin roles; mutation queries require ownership. Public contributions are explicit, revocable approvals. Foreign source information must not reveal private sibling components merely because one atom was published.

Replay routes use the same workspace guard but isolated fixed synthetic inputs. They never mutate production knowledge or send prompts to a provider. See [methodology](BENCHMARK_METHODOLOGY.md).

## Security boundary

Local mode is intended solely for loopback demonstration. Hosted mode requires signed, expiring server credentials bound to organization and stored membership. The repository does not include a public identity issuance/revocation/login system or a tested managed PostgreSQL deployment. V2 applies a bounded in-memory per-workspace rate limiter; it is single-process and not a durable distributed abuse-control service. A reverse proxy reaching loopback does not itself make local mode safe for public users; configure hosted authorization before exposure.

Provider keys remain server-only. Prune dollar metadata is an estimate and receipt signatures remain unverified unless a documented verification routine is separately executed. No application zero-LLM work is attributed to gateway savings.


## Public website and application entry points

The root route and `/welcome` render the same dark editorial public site. `/workspace` renders the organization shell; a validated `view` query parameter links directly to supported infrastructure tools. `/citizen` preserves the citizen-facing portal. `app/navigation.ts` shares the platform view contract without importing a client-only component into the server router. The landing page consumes only `/api/v2/public-summary`, which exposes approved synthetic public metadata instead of private bootstrap records. The original source-grounded welfare samples remain explicitly unverified.

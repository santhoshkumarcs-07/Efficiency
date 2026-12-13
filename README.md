# JANASHARE AI 2.0

**Generate once. Verify continuously. Reuse responsibly. Serve more.**

A civic assistance workspace for discovering welfare programmes, inspecting their sources and understanding preliminary criteria. The product combines a citizen workspace with organizational tools for knowledge inspection, budgets, integration status and benchmark preparation.

**Current mode: local demonstration.** Scheme summaries and partial criteria are labelled unverified demonstration content. No paid provider requests, verified optimization savings or official eligibility determinations are claimed.

## Run locally

Prerequisites: Node.js 22 or later and Python 3.11 or later. Open two terminals in the repository root.

Backend:

```powershell
python -m venv .venv
.\.venv\Scripts\python -m pip install -r backend/requirements.txt
.\.venv\Scripts\python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

Frontend:

```powershell
npm install
npm run dev
```

Open [the public website](http://127.0.0.1:3000/). The [organization workbench](http://127.0.0.1:3000/workspace) is a separate route. The [public welcome page](http://127.0.0.1:3000/welcome) and [citizen workspace](http://127.0.0.1:3000/citizen) provide separate entry points. The Next.js server forwards `/api/*` requests to `http://127.0.0.1:8000` by default. The backend API explorer is at [localhost:8000/docs](http://127.0.0.1:8000/docs).

Use `BACKEND_URL` to change the server-side proxy destination and `JANASHARE_DB` to choose a writable SQLite path. Next.js reads `.env.local`; Python requires its variables to be exported in its process environment. `.env.example` is a configuration reference and is not loaded automatically by Python.

## Version 2 collective compute workspace

The infrastructure workspace adds an explainable compute planner, context firewall, source-dependency graph, selective invalidation, organization-scoped knowledge, approved contributions and an application impact ledger. These run locally with persisted SQLite records. Verified synthetic community-orientation facts demonstrate safe zero-LLM assembly. They are explicitly synthetic; live welfare references remain unverified.

A useful reproducible journey:

1. Inspect `community guide documents` in English, Tamil or Tanglish. Review all candidate plans and rejection reasons.
2. Execute the verified synthetic path and inspect the separate application receipt.
3. Revise one orientation component. Inspect affected graph nodes and preserved facts; a stale component must no longer be reused.
4. Review and reverify against the new source version. Publish or revoke an owned contribution and switch synthetic organizations to inspect visibility.
5. Run a small replay. A–D paid architecture baselines remain unavailable; E/F expose actual identical enabled local paths with no claimed gateway effect. Export JSON or CSV.

The original citizen workspace remains available at `/citizen`; `/welcome` introduces the platform, and `/workspace` opens the organization dashboard; `/` is the public landing page. No migration deletes existing assistance records.

## Existing citizen features

- Scheme search and official-source links for five demonstration programme records.
- Local English/Tamil assistance matching and structured scheme guidance without transmitting a prompt to an AI provider.
- Deterministic preliminary checks with explicit missing-information explanations.
- Public knowledge records with source references and content hashes.
- SQLite assistance counts, language distribution, saved budget settings and deletion of local assistance history.
- Transparent integration status, an empty receipt explorer and a synthetic 1,000-case benchmark workload. Local evaluations measure retrieval latency, synthetic programme matching and basic identifier redaction; paid provider comparisons remain blocked.

No raw questions or eligibility profiles are saved by the assistance API. The local database records only session metadata and administrative configuration. Dashboard AI cost and savings fields remain unavailable until real provider measurements exist. Server-only direct and Prune adapters are included with mocked contract tests; normal runtime paid execution remains disabled. An optional explicitly gated admin model-evaluation API is implemented; no live authenticated provider run is claimed.

## Verify

```powershell
python -m pytest backend -q
npm run lint
npm run typecheck
npm run build
```

Use the same Python environment that installed the backend dependencies. For a production frontend process, run the build followed by `npm start`; keep the backend running separately.

Optional browser smoke tests use Playwright:

```powershell
# Current test configuration uses an installed Microsoft Edge browser.
npm run test:e2e
```

Review the test configuration for server requirements. The current desktop/mobile suite contains fourteen desktop/mobile browser checks; see VALIDATION.md for the latest executed pass count. A browser installation requires network access, and results apply to the recorded local environment.

## Demonstration journey

1. Ask about scholarships or farming in the citizen workspace.
2. Open the related programme and review the official source and demonstration label.
3. Enter only the necessary preliminary eligibility information.
4. Inspect recorded assistance activity in the dashboard and public records in the knowledge library.
5. Run a small laboratory workload. Inspect genuine local retrieval and redaction measurements; observe that direct-versus-Prune comparisons remain unavailable.
6. Review provider status and privacy controls. Delete local assistance history when finished.

## Version 2 API

Administrative `/api/v2` platform routes apply workspace authorization. The minimal public-summary and configuration-status endpoints are exceptions; they expose no private workspace records. Local mode uses a synthetic administrator identity and loopback access. `X-Organization-ID` chooses a workspace in which the identity has a stored membership. For hosted mode, `JANASHARE_MODE` must be changed and a server authentication secret configured; signed expiring claims are checked against stored membership. This is not a full login or identity-provisioning service.

Routes include bootstrap, inspect, execute, knowledge, graph, events, runs, ledger, commons, document revisions, atom verification/sharing, contribution review, organizations, budgets and synthetic replay. `POST /api/v2/generate` is an optional paid model-evaluation override, separate from minimum-compute assistance. It requires server enablement, current configured pricing, an administrator, explicit confirmation, a maximum cost, verified public source facts and an atomic budget reservation. No real paid request was executed during this build. Generated explanations remain organization-private and unverified; they cannot automatically enter the commons. Reservations are retained until actual billing reconciliation, including ambiguous transport failures. See [architecture](ARCHITECTURE.md) for contracts and the generated FastAPI `/docs` for exact request schemas.

## Deployment boundary

Run the API on loopback for this demonstration. Hosted deployment now has operator-issued expiring workspace credentials and an optional official remote libSQL adapter. Real cloud persistence and provider connectivity still require deployment verification; durable public abuse controls and a complete identity lifecycle remain operational work. Frontend and FastAPI can both run on Vercel as two projects from this repository. Use root directory `backend` for the API project, and the repository root for Next.js. See [Vercel deployment instructions](DEPLOYMENT_VERCEL.md) for exact environment variables, database initialization, workspace provisioning and acceptance checks. The included Supabase SQL is an optional reference migration; it is not wired into the SQLite runtime or tested against a live Supabase project.

See [architecture](ARCHITECTURE.md), [Prune integration](PRUNE_INTEGRATION.md), [data sources](DATA_SOURCES.md), [benchmark methodology](BENCHMARK_METHODOLOGY.md), [privacy](PRIVACY_AND_SECURITY.md), [design system](DESIGN_SYSTEM.md) and [limitations](LIMITATIONS.md).


Version 2 engineering notes: [Knowledge DNA](KNOWLEDGE_DNA.md), [planner](COMPUTE_PLANNER.md), [commons](COMPUTE_COMMONS.md), [cache safety](CACHE_SAFETY.md), [immune system](KNOWLEDGE_IMMUNE_SYSTEM.md), and [prior art](RESEARCH_AND_PRIOR_ART.md).


Before deployment, read [functional verification](FUNCTIONAL_VERIFICATION.md) and [Vercel setup](DEPLOYMENT_VERCEL.md). Adding only a Prune key is insufficient: configure the durable database and workspace authentication too.

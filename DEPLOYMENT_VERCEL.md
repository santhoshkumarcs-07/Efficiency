# Deploy frontend and backend on Vercel

## Live deployment check — 13 December 2026

Frontend: https://janashare-ai.vercel.app. Backend: https://janashare-api.vercel.app.
Both projects deploy the `codex/janashare-ai-2` branch of `santhoshkumarcs-07/Efficiency`.
The backend is configured for hosted authentication and remote Turso storage.
Verified in the live browser: public scheme listing and details, source-linked citizen
guidance, configuration status, and public synthetic atoms read from remote storage.
No paid provider call was executed. Authenticated operator workflows and independent
cross-instance persistence checks still require verification. The deployment-status
endpoint deliberately does not convert configuration presence into live provider proof.

Cloud fixes: declare runtime dependencies in both Python manifests; exclude the
backend directory from top-level imports to prevent stdlib `platform` shadowing;
send `busy_timeout` only to local SQLite, because remote Hrana rejects that pragma.
Local checks after these changes: 91 backend tests, desktop/mobile restricted-metrics
regression tests, lint and TypeScript checks passed.

Both application layers can run on Vercel as **two projects from the same repository**. The database is a managed remote libSQL database; a local SQLite file or `/tmp` file is not durable application storage. No cloud project or paid workload was deployed during local verification.

References: [Vercel FastAPI support](https://vercel.com/docs/frameworks/backend/fastapi), [Vercel storage](https://vercel.com/docs/storage), [official Turso Python driver guidance](https://docs.turso.tech/sdk/python/quickstart).

## 1. Durable database

Create a **libSQL-compatible** remote database, such as a Turso libSQL database. This adapter uses the official `libsql==0.1.11` driver, not the newer Turso-rewrite `turso_serverless` engine. Keep its database URL and token private.

Backend environment variables:

| Variable | Value / purpose |
|---|---|
| `JANASHARE_DATABASE_DRIVER` | `libsql` |
| `TURSO_DATABASE_URL` | Your `libsql://...` database URL |
| `TURSO_AUTH_TOKEN` | Your database access token |
| `JANASHARE_MODE` | `hosted` |
| `JANASHARE_AUTH_SECRET` | A random server-only secret of at least 32 characters |
| `JANASHARE_ALLOWED_ORIGINS` | Your exact frontend HTTPS origin; comma-separated if needed |
| `PRUNE_API_KEY` | Your Prune key, on the backend project only |
| `PRUNE_BASE_URL` | Your HTTPS OpenAI-compatible Prune base URL, normally `https://api.withprune.com/v1` |
| `JANASHARE_ENABLE_PAID_EXECUTION` | Keep `false` until you explicitly authorize a bounded live test |
| `JANASHARE_MODEL_PRICING_JSON` | Keep `{}` until current model pricing is configured |

Do not use `NEXT_PUBLIC_` names for database credentials, provider keys, or the authentication secret.

Before serving traffic, export the database variables in a trusted operator terminal and initialize both schemas:

```powershell
python -m pip install -r backend/requirements.txt
python -m backend.prepare_database
```

The remote adapter never creates a local replica. The application rejects the local SQLite driver when `VERCEL=1`. Driver behavior has been tested locally, including row access, transactions, rollback, constraints, isolation and concurrent reservations. A real remote database round trip still needs your credentials.

## 2. Backend Vercel project

Create a separate Vercel project named, for example, `janashare-api`. For Git/dashboard deployment, set **Root Directory = `backend`** and Framework = **FastAPI**. `backend/vercel.json` and `backend/pyproject.toml` select `vercel_app:app`; that entrypoint preserves the existing `backend.*` imports without requiring files outside the project root. `backend/requirements.txt` installs the Python packages, and `backend/.python-version` selects Python 3.12. This subdirectory entrypoint is tested in isolation.

Alternatively, when deploying from the repository root with the Vercel CLI, explicitly select the root-level backend configuration:

```powershell
vercel --local-config vercel.backend.json
```

Link that working directory to the backend project when prompted. Configure the backend environment variables in that project's Vercel settings. The normal root `vercel.json` is for the frontend; do not accidentally deploy the backend using the Next.js preset. For Git-driven deployment, use the `backend` root directory above so the frontend root `vercel.json` cannot override the API framework.

After deployment, inspect:

```text
https://YOUR-API.vercel.app/api/health
https://YOUR-API.vercel.app/api/v2/deployment-status
https://YOUR-API.vercel.app/api/v2/public-summary
```

`deployment-status` reports configuration presence, not successful provider calls or verified remote persistence. A health response alone does not prove that the database works.

## 3. Frontend Vercel project

Create the frontend project from the same repository root, using the Next.js preset and root `vercel.json`.

Set only this proxy variable on the frontend project:

```text
BACKEND_URL=https://YOUR-API.vercel.app
```

This is the API project's **origin**, without `/api` or `/v1`. It is not the Prune URL. The frontend build now rejects a missing, non-HTTPS or localhost backend URL when running on Vercel.

Deploy the preview and test `/`, `/citizen`, and `/workspace`. Changing a rewrite destination requires a new frontend build/deployment.

## 4. Hosted workspace access

The public landing page and source-linked citizen guidance do not grant administration rights. Hosted v2 tools require an expiring signed token whose organization/user also has a stored membership. No anonymous administrator or automatic local-mode fallback is allowed.

From a trusted operator terminal configured with the same remote database and authentication secret, provision the intended administrator and issue a short-lived credential:

```powershell
python -m backend.issue_token --organization org-community --user YOUR-OPERATOR-ID --provision-admin --hours 1
```

Treat its output as a credential. Enter it in **Connect to a hosted workspace** on `/workspace`, with the matching organization ID. The frontend keeps it in memory only; a reload clears it. Never enter the Prune API key into this form.

This is operator-issued access, not a self-service registration/password-reset system. Build a full identity provider integration if you need public accounts, account recovery, or managed token revocation. Legacy shared administration endpoints remain local-only; hosted users should use v2 Budget Governance and Impact Ledger. Public scheme discovery, preliminary eligibility and citizen guidance are explicitly allowed in hosted mode.

## 5. Final verification after credentials are available

1. Confirm public fixture data loads through the frontend proxy.
2. Authenticate the workbench; inspect and execute a zero-LLM fixture request.
3. Create/review a synthetic source; verify it survives subsequent requests and a new deployment instance.
4. Test organization isolation, a zero budget, source invalidation, repair, sharing approval and revocation.
5. Check JSON/CSV exports and the ledger. Local zero-LLM work must not become Prune savings.
6. Only after explicit approval, configure current pricing and execute one bounded `/api/v2/generate` request. Verify returned model, usage, optional metadata, safe error behavior and the separate unverified draft. Provider credentials alone do not authorize this call.
7. Configure durable abuse controls/Vercel Firewall for public traffic. The included in-memory limiter is per process and resets with function instances.

Live A–D provider architecture comparisons are **not wired into the replay runner**; that laboratory currently measures local synthetic paths and ablations. Providing a Prune key does not change this limitation. Normal citizen guidance also remains deterministic; it does not automatically turn into a general-purpose paid chatbot.

## Current release decision

Local implementation checks can pass without cloud credentials. Do not claim a completed production verification until the remote database, Vercel routing, hosted access and one explicitly authorized real Prune request have been tested. See `FUNCTIONAL_VERIFICATION.md` for the exact verified/unverified split.

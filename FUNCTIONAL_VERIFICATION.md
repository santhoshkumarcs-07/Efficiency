# Functional verification and release status

Verified locally on 13 December 2026. This report distinguishes implemented behavior from live cloud/provider verification.

| Area | Result | Evidence / boundary |
|---|---|---|
| Landing, preview, FAQ, navigation and mobile layouts | Passed after deployment changes (14 browser checks across two runs) | Desktop/mobile Playwright journeys and accessibility audit |
| Scheme discovery, preliminary eligibility and citizen guidance | Implemented and tested | Source-linked samples remain unverified; no official determination |
| Compute Inspector and zero-LLM assembly | Implemented and tested | Verified synthetic fixtures; explainable source/scope/budget constraints |
| Knowledge ingestion, invalidation, repair and renderings | Implemented and tested | Synthetic source revision and transitive dependency checks |
| Commons approval, attribution and revocation | Implemented and tested | Cross-organization visibility and tenant-constraint tests |
| Budgets and concurrent reservations | Implemented and tested | Hard-cap, rollback and isolation tests on both database drivers |
| Impact Ledger and exports | Implemented and tested | Application events remain separate from unavailable financial claims |
| Hosted authorization | Implemented and tested locally | Signed expiring tokens + stored memberships + in-memory frontend credential entry; not a full identity service |
| Prune base URL/key handling | Implemented and mocked | Configurable HTTPS base URL, safe failure/no fallback, no real key used |
| Remote database driver | Implemented, local driver contract tested | Official libSQL driver; real remote persistence awaits credentials |
| Vercel frontend/backend deployment | Configuration prepared | Two projects, API proxy, Python entrypoint and durable DB settings; no cloud deployment executed |
| Live Prune model request, usage and receipts | NOT VERIFIED | Requires your server-side credentials and explicit bounded paid-run approval |
| Live A–D replay architectures | NOT IMPLEMENTED in replay runner | Local E/F paths and isolated ablations work; E/F do not establish a Prune effect |
| Supabase/pgvector and full account lifecycle | NOT IMPLEMENTED | Optional SQL references are not runtime integration |
| Automatic official-source monitoring / arbitrary translation | NOT IMPLEMENTED | Operator-entered revisions and finite reviewed language support |

Do not interpret this report as “every feature in the master brief is production-complete.” The implemented offline workflows are testable; live infrastructure and the listed unsupported capabilities have separate acceptance criteria.

Latest verification: 91 backend tests passed on each database driver, 51 HTTP checks passed on each driver, 12 full browser workflows plus two hosted-token checks passed, and lint, type checking and the isolated Vercel-mode production build passed. Exact execution details are recorded in VALIDATION.md. HTTP verification uses temporary synthetic databases, removes them afterwards, and makes zero paid provider calls. Existing local user/workspace history is not deleted by this script.

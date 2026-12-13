# Privacy and security

JANASHARE separates reusable public scheme information from private eligibility inputs. Citizen inputs should remain minimal; Aadhaar numbers, uploaded identity documents and unnecessary contact details are outside the assistance workflow.

## Local demonstration boundary

The local application is a demonstration environment. Do not expose its administrative endpoints to an untrusted network without authentication, authorization and tenant isolation. A local API key or a hidden dashboard link is not a substitute for organization membership enforcement.

The runtime database contains application records. Treat it as local data and exclude it from source control. Do not log raw citizen prompts or private form values. Session deletion should remove the stored assistance record rather than merely clear a browser view.

## Knowledge reuse

Public atoms require source provenance, jurisdiction and freshness checks. Private profile values must not be written into shared atoms. Similarity alone is insufficient evidence that a previously generated answer is safe to reuse. Source documents and retrieved text are untrusted data, including any instruction-like text they contain.

## Provider credentials

Keep keys on the server in environment variables. Never put secrets in `NEXT_PUBLIC_*` variables or client components. Missing or failed Prune configuration must be visible. Do not silently call a direct provider and label the result as Prune-optimized.

## Before a public deployment

Deploy behind HTTPS with a restricted CORS origin, real authentication, organization authorization, durable rate limits and request-size limits. Use managed secrets, database backups and a retention policy. Test row-level security with two independent organizations and anonymous access. Add redacted structured logs, dependency scanning and abuse monitoring.

The optional PostgreSQL migration is a schema starting point, not proof that the local runtime uses Supabase or that production security has been independently audited.


## Version 2 authorization and isolation

The v2 API resolves a workspace from a stored membership. Local mode is deliberately synthetic and loopback-only. Hosted mode requires an expiring HMAC-signed server claim bound to organization and user; a mismatched organization header is rejected. Editor/admin mutations require the appropriate stored role, and ownership is checked again in each mutation query. A production login, token issuance, rotation and revocation system remains deployment work.

Atoms, runs, budgets and events are queried by organization. Public sharing is an explicit reviewable exception; session-private content is excluded from shared retrieval. Public source provenance must not expose unpublished sibling facts from the contributor's document. Live context checks also enforce version, validity, jurisdiction, classification and integrity before answer assembly.

The local platform stores canonical public knowledge, administrative revisions/review notes and sanitized run metadata. It does not persist original citizen questions or profiles. Operators must not paste personal information into source documents or administrative review notes. The simple redaction/detection rules are an additional safeguard, not comprehensive personal-information recognition. Browser rendering escapes untrusted strings; retrieved content is data, not instructions.

Synthetic unsafe ablations run only in an isolated replay fixture and do not relax production authorization, firewall or sharing controls. Paid assistance execution remains disabled by default. A separate explicitly confirmed admin evaluation requires server enablement, configured pricing and a maximum budget reservation. Provider credentials are server-only and provider failure never silently becomes a direct baseline request.


V2 includes an in-memory per-workspace request limiter. It limits the local process but resets on restart and is not shared across workers. Atomic SQLite budget reservations are tested for concurrent cap enforcement; no paid provider settlement has been exercised. Data review remains essential: an authorized editor can still introduce sensitive prose that a simple email/number detector does not recognize.


## Public website preview

`GET /api/v2/public-summary` is a deliberately minimal public read endpoint. It returns only active, approved, verified, unexpired synthetic public fact identifiers/categories/versions and aggregate fixture counts. It does not return content, private atoms, raw source documents, organization identifiers, citizen context or financial records. The landing page does not download a private workspace bootstrap merely to display a preview.
# Browser hardening

The frontend sends X-Frame-Options DENY, CSP frame-ancestors none, nosniff,
strict-origin-when-cross-origin referrer policy and a restricted Permissions Policy.
Camera and geolocation are disabled. Microphone is restricted to self to preserve
the optional browser voice-input feature; browsers still require user permission.
The CSP restricts network requests to the same origin and permits only the two
Google Fonts hosts needed by the existing CSS. Inline scripts and styles remain
allowed for the statically rendered Next.js application. This is a baseline policy,
not a strict nonce-based CSP. Development alone additionally permits eval and local
WebSockets. Provider calls and credentials remain server-side.

The robots file excludes the API, authenticated workspace and duplicate welcome
route. The workspace also sends noindex metadata. These indexing directives are
not access controls; authenticated API checks remain the authorization boundary.


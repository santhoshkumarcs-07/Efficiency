# Validation record

Validated locally on 13 December 2026 after the user-selected FreelanceFlow-inspired redesign.

## Executed checks

- `python -m pytest backend/tests -q`: **74 passed**. Tests cover decomposition, context compatibility, partial knowledge requirements, source versioning, selective invalidation/repair, rendering consistency, organization isolation, sharing/revocation, hosted credential validation, deployment boundaries, concurrent reservations, safe provider normalization/failure handling, and synthetic replay. Tests use isolated databases and mocked providers; no paid requests were made.
- `npm run lint`: passed.
- `npm run typecheck`: passed.
- `npm run build`: passed; public landing, welcome alias and citizen routes are prerendered, and `/workspace` supports validated deep links.
- `npm run test:e2e`: **12 passed**, desktop Edge and mobile Chromium emulation, 1.6 minutes. Covers landing preview switching, FAQ, responsive navigation, workspace entry, malformed-data recovery, entry-page accessibility, multilingual zero-LLM assembly, context rejection, missing deadline escalation, zero-budget access, local replay, selective invalidation/repair, cross-organization public sharing, source links, conditional eligibility, and overflow checks.
- `node scripts/audit.mjs`: nine pages checked with axe WCAG 2 A/AA, 2.1 AA and 2.2 AA rule tags; **zero reported violations** on Overview, Compute Inspector, Knowledge DNA, Knowledge Health, Compute Commons, Impact Ledger, Compute Replay, Budget Governance and the public landing page. This automated result is not a complete WCAG conformance certification.
- Manual browser review: inspected the user-selected `freelanceflow.in` reference, the new mobile landing composition, functional product-preview tabs, a deep-linked inspector, and its actual deterministic plan result. Desktop full-page screenshots were also inspected.

## Evidence artifacts

- `artifacts/validation/accessibility.json`: major-page automated accessibility results.
- `artifacts/validation/review-welcome.png`: public landing page desktop screenshot.
- `artifacts/validation/review-*.png`: infrastructure screenshots.
- `test-results/desktop-landing.png`, `test-results/mobile-landing.png` and other browser-journey screenshots are recreated by the tests.

Browser tests create local synthetic assistance, execution, review, contribution and source-version records. They restore the orientation source and budget policy after mutation tests. These records are engineering test activity, not real citizens served. Audit history is preserved.

## Limits of verification

Both servers bind to loopback. The working public site is `/`, the organization workbench is `/workspace`, and citizen guidance is `/citizen`. The public preview exposes only approved current synthetic public fact metadata and aggregate fixture counts; a regression test confirms private and unverified workspace information is excluded.

No live paid AI workload, Prune connectivity, actual provider billing, live signed-receipt verification, independently measured optimization savings, Supabase deployment, production identity provisioning or real-world welfare outcome was verified. PostgreSQL migrations remain unexecuted deployment references. See LIMITATIONS.md.


## Deployment-readiness verification, 13 December 2026

- Backend suite: **91 passed on SQLite**, then **91 passed on the official libSQL driver** using local test databases. Includes packaging the backend with its own Vercel root, configurable provider URL validation, no-local-file fallback on Vercel, operator token scope/expiry, constraints, rollback and concurrent reservations.
- HTTP smoke checks: **51 passed on each driver**, using isolated synthetic databases; no paid requests. Source ingestion, review, repair, contribution approval/revocation, citizen routes, CSV export, zero-budget fallback, hosted token authorization and organization scope binding were exercised.
- Browser suite: **12 complete desktop/mobile workflows passed**, followed by **2 hosted-workspace-token checks passed**. The added checks verify the Authorization header and clearing the credential on reload.
- Lint and TypeScript: passed.
- Production build with `VERCEL=1` and a synthetic valid HTTPS backend origin: passed. A Windows/OneDrive lock prevented removing an old default build artifact, so the successful build used isolated `.next-verification-20261213` output. No real cloud backend was contacted by this build.
- Latest nine-page accessibility audit: see `artifacts/validation/accessibility.json`; automated checks do not certify full conformance.
- No real Vercel deployment, remote database persistence or Prune request was performed. See FUNCTIONAL_VERIFICATION.md and DEPLOYMENT_VERCEL.md.

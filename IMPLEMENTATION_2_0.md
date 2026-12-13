# JANASHARE 2.0 implementation map

The 1.0 citizen workspace, endpoints and tests are retained. New infrastructure is implemented under `/api/v2` and composed into the existing Next.js shell.

## Dependency graph and ownership

1. **Contracts and existing behavior** — root orchestrator; preserve v1 APIs and establish v2 response shapes.
2. **Pure compute engine** — `v2_engine`: `backend/engine.py`; request decomposition, canonical language normalization, context fingerprint/firewall, candidate planning and deterministic rendering.
3. **Persistent platform services** — `v2_service`: `backend/platform.py`, `backend/platform_store.py`, v2 migration; organizations, scoped knowledge, dependency invalidation, commons contribution/revocation, execution and local ledger. Depends on engine contract.
4. **Provider and independent review** — `v2_provider_review`: provider adapter, mocked contract tests, documentation, current official API research and independent security review. Coordinates paid-request guard with service.
5. **Infrastructure UI and integration** — root: Compute Inspector, Knowledge Health, Commons, Impact Ledger and dashboard; integration with existing citizen UI and browser verification. Depends on API contracts, not on live external credentials.
6. **Acceptance** — run existing and new tests, production build, lint, type checking and desktop/mobile browser journeys; independently review privacy and compute attribution.

## Evidence rules

- Synthetic verified fixtures demonstrate implementation behavior; they are not verified government schemes or measured social impact.
- Application reuse is distinct from Prune optimization. Unknown provider prices, tokens and savings remain unavailable.
- Planning a provider call does not authorize a paid request. Execution requires explicit confirmation, configured credentials, and an enforceable spending policy.
- Shared knowledge must satisfy explicit approval, source freshness and scope compatibility. Similarity alone is insufficient.
- Local workspace selection is a demonstration convenience. Production access must be authenticated and checked against membership records.

The full 30-section brief was received during implementation and incorporated. Live provider performance and managed hosting remain externally gated; these are reported as limitations rather than fabricated completion.

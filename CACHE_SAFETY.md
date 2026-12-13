# Semantic cache firewall

`firewall(atom, context)` returns an allow decision plus explicit rejection codes. Semantic similarity alone never grants reuse. Checks cover verification and sharing approval, active status, private context, domain, scheme, jurisdiction, organization/session classification, source provenance/version, verification time, validity interval, eligibility constraints, rendering language and canonical content hash.

The context fingerprint includes fact identity, jurisdiction, version map, constraints, language, classification, organization, validity and session scope. It is an identity digest, not proof that a statement is correct.

The live platform currently assembles stored atoms; it does not implement a shared embedding response cache. Prune adapter requests default to `X-Prune-Cache: off` for private contexts. Explicit public requests can use exact caching. Shared semantic gateway caching is deliberately not enabled because documented account-level scoping does not establish citizen-level isolation. See [Prune's integration reference](https://www.withprune.com/llms-full.txt).

The replay lab's warm/cold mode is synthetic in-memory decision memoization. It does not clear or warm a Prune cache. Unsafe ablations are isolated counterfactuals over synthetic fixtures and never change live firewall controls.

Tests cover near-identical facts with different scheme, jurisdiction, version, scope, expiry, integrity and private-context requirements. They demonstrate these code paths, not comprehensive resistance to all adversarial inputs.

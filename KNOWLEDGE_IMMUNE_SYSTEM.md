# Knowledge immune system

Documents have canonical content hashes and retained versions. The source-to-fact graph links documents, atoms, rules, templates, cached references and language renderings. Administrators can inspect the graph and event history.

A document revision compares component hashes against the previous version. Changed or removed components become stale, lose sharing approval, and revoke related contributions. Dependent graph nodes are traversed for invalidation. Unchanged atoms preserve their canonical facts and advance their compatible source version. New components are unverified. A source-change event records affected nodes, preserved atoms and the new cache namespace.

Review is explicit: an authorized editor verifies an atom against the current document version and records the reviewer. Removed source components cannot be reverified. No scheduled official-site crawler or autonomous factual repair is claimed; revisions are entered by an operator. Queued repair means recorded pending human verification, not a background job that silently approves information.

There is no assumed Prune cache-deletion endpoint. Request source identity/version changes or documented cache bypass are the safe gateway mechanisms. This build does not execute gateway cache invalidation calls.

Synthetic fixture verification demonstrates the lifecycle. It is distinct from official government verification, legal eligibility determination and translation validation.

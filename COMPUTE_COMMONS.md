# Compute Commons

The executable local platform uses SQLite organizations, stored memberships, document provenance, atoms, contribution reviews and reuse attribution. Two explicitly synthetic organizations make isolation reviewable.

Knowledge is public-shareable, organization-private or session-private. Retrieval never returns session-private records. Organization-private information is scoped to its owner. A shared public atom must be explicitly approved and active; the engine separately checks verification, freshness, source version and context compatibility before reuse.

Editors may submit owned verified atoms for contribution. An administrator approves or revokes publication. Revocation removes the public sharing approval, records an event and prevents future cross-organization retrieval. Source changes revoke affected contributions until review. Reuse records identify the consuming organization, contributor and public atom without saving citizen conversations.

This is a centrally hosted knowledge commons design. It does not implement federation, federated learning, distributed training or decentralized compute.

Local demonstration mode uses synthetic administrator identities on loopback. Hosted mode has a server-signed expiring workspace credential and stored membership checks; a production identity issuance/login/revocation service and managed database integration remain deployment work. SQL reference migrations do not establish a tested Supabase deployment.

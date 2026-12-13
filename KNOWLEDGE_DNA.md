# Knowledge DNA

`backend/engine.py` decomposes an English, Tamil or Tanglish request with a finite lexicon into a canonical scheme identifier, intent and required components. Components include description, documents, application steps, benefit and rules. This is deterministic intent normalization, not an embedding or unrestricted language-understanding model.

`backend/platform_store.py` persists canonical atoms with source document/version, jurisdiction, content hash, verification/validity metadata, dependencies, organization scope and sharing classification. `backend/platform.py` retrieves visible atoms, then calls the context firewall before allowing composition. Compatible current verified atoms can satisfy individual components. Missing components remain missing; an LLM does not become an authority for missing welfare facts.

Generated or ingested components remain unverified until an explicit human review. A verified synthetic community-orientation fixture demonstrates mechanics. It is not evidence that a real welfare programme has been verified. Live welfare reference records remain unverified and should produce a human-review path.

Canonical facts and their presentation are separate. `render_atom` accepts a reviewed language rendering only when its source version matches and numerical tokens agree. Otherwise it returns canonical content with an explicit fallback marker. This protects numerical consistency but does not prove a translation's semantic correctness.

Duplicate identity uses canonical JSON hashing. There is no live pgvector retrieval or semantic embedding index in this implementation.

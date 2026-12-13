"""Fail-closed validation for reusable public knowledge."""
from datetime import datetime, timezone

def reusable(atom, *, scheme_id, jurisdiction, language, current_version, at=None):
    """Similarity never overrides provenance, scope, privacy or expiration checks."""
    if atom.get("private") or atom.get("superseded"):
        return False
    if atom.get("verification_status") != "verified":
        return False
    if any(atom.get(key) != value for key, value in {"scheme_id":scheme_id,"jurisdiction":jurisdiction,"language":language,"document_version":current_version}.items()):
        return False
    if not atom.get("source") or not atom.get("last_verified") or not atom.get("valid_until"):
        return False
    try:
        expiry=datetime.fromisoformat(atom["valid_until"].replace("Z","+00:00"))
        verified=datetime.fromisoformat(atom["last_verified"].replace("Z","+00:00"))
        current=at or datetime.now(timezone.utc)
        return verified <= current < expiry
    except (ValueError, TypeError):
        return False

def supersede(atoms, scheme_id, new_version):
    """Return new records; never mutate records held by concurrent readers."""
    return [{**a,"superseded":True} if a.get("scheme_id")==scheme_id and a.get("document_version")!=new_version else dict(a) for a in atoms]

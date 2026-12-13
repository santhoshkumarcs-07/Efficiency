"""Persistent local platform repository with tenant-scoped SQL queries.

SQLite is the executable local store. No prompts or private profiles are persisted.
"""
from __future__ import annotations
import hashlib
import json
import os
import math
import sqlite3
from backend import storage
import uuid
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path

DB_PATH = Path(os.getenv("JANASHARE_PLATFORM_DB", str(Path(__file__).with_name("platform.db"))))

def timestamp():
    return datetime.now(timezone.utc).isoformat()

def digest(value):
    return hashlib.sha256(json.dumps(value, sort_keys=True, ensure_ascii=False, separators=(",", ":")).encode()).hexdigest()

def identifier(prefix):
    return f"{prefix}-{uuid.uuid4().hex[:16]}"

ORIENTATION_RENDERINGS={
    "description":{
        "canonical":"This synthetic community orientation introduces public-service information, digital access, and safe use of this demonstration.",
        "ta":"இந்த செயற்கை சமூக வழிகாட்டல் பொதுச் சேவைத் தகவல், டிஜிட்டல் அணுகல் மற்றும் இந்த செயல்விளக்கத்தைப் பாதுகாப்பாகப் பயன்படுத்துதல் ஆகியவற்றை அறிமுகப்படுத்துகிறது.",
        "tanglish":"Indha synthetic samuga orientation podhu sevai thagaval, digital anugal matrum indha demonstration-ai paadhugaappaaga payanpaduthuvadhai arimugappaduthugiradhu.",
    },
    "documents":{
        "canonical":["No identity documents are required for this synthetic orientation."],
        "ta":["இந்த செயற்கை வழிகாட்டலுக்கு அடையாள ஆவணங்கள் தேவையில்லை."],
        "tanglish":["Indha synthetic orientation-kku adaiyaala aavanangal thevai illai."],
    },
    "steps":{
        "canonical":["Choose a topic to explore.","Read source-linked public information.","Confirm live welfare conditions with the official authority."],
        "ta":["அறிய விரும்பும் தலைப்பைத் தேர்ந்தெடுக்கவும்.","ஆதாரத்துடன் இணைக்கப்பட்ட பொதுத் தகவலைப் படிக்கவும்.","தற்போதைய நலத்திட்ட நிபந்தனைகளை அதிகாரப்பூர்வ அமைப்பிடம் உறுதிப்படுத்தவும்."],
        "tanglish":["Ariya virumbum thalaippai therndhedukkavum.","Aadhaarathudan inaikkappatta podhu thagavalai padikkavum.","Tharpozhudhaiya nalathitta nibandhanaigalai adhigaarappoorva amaippidam urudhippaduthavum."],
    },
    "benefit":{
        "canonical":"A free synthetic information session; no government benefit is promised.",
        "ta":"இலவச செயற்கை தகவல் அமர்வு; அரசு நலத்திட்டப் பயன் எதுவும் உறுதியளிக்கப்படவில்லை.",
        "tanglish":"Ilavasa synthetic thagaval amarvu; arasu nalathitta payan edhuvum urudhiyalikkappadavillai.",
    },
}

def fixture_renderings(atom):
    definition=ORIENTATION_RENDERINGS.get(atom.get("category"))
    if atom.get("scheme_id")!="community-guide" or not atom.get("synthetic") or not definition or digest(atom.get("content"))!=digest(definition["canonical"]):
        return {}
    return {language:{"verified":True,"source_version":atom["source_version"],"content":definition[language],"review_basis":"Manually authored synthetic fixture rendering; no automatic translation."} for language in ("ta","tanglish")}

SCHEMA = """
CREATE TABLE IF NOT EXISTS organizations(id TEXT PRIMARY KEY,name TEXT NOT NULL,synthetic INTEGER NOT NULL DEFAULT 1,created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS memberships(organization_id TEXT NOT NULL REFERENCES organizations(id),user_id TEXT NOT NULL,role TEXT NOT NULL CHECK(role IN ('admin','editor','viewer')),PRIMARY KEY(organization_id,user_id));
CREATE TABLE IF NOT EXISTS documents(id TEXT PRIMARY KEY,organization_id TEXT NOT NULL REFERENCES organizations(id),name TEXT NOT NULL,source TEXT NOT NULL,current_version INTEGER NOT NULL,content_hash TEXT NOT NULL,synthetic INTEGER NOT NULL,payload TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS document_versions(document_id TEXT NOT NULL REFERENCES documents(id),version INTEGER NOT NULL,content_hash TEXT NOT NULL,content TEXT NOT NULL,created_at TEXT NOT NULL,PRIMARY KEY(document_id,version));
CREATE TABLE IF NOT EXISTS atoms(id TEXT PRIMARY KEY,organization_id TEXT NOT NULL REFERENCES organizations(id),document_id TEXT NOT NULL REFERENCES documents(id),sharing TEXT NOT NULL CHECK(sharing IN ('public-shareable','organization-private','session-private')),approved INTEGER NOT NULL DEFAULT 0,status TEXT NOT NULL DEFAULT 'active',payload TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS dependencies(organization_id TEXT NOT NULL REFERENCES organizations(id),source_id TEXT NOT NULL,target_id TEXT NOT NULL,node_kind TEXT NOT NULL,PRIMARY KEY(source_id,target_id));
CREATE TABLE IF NOT EXISTS dependent_nodes(id TEXT PRIMARY KEY,organization_id TEXT NOT NULL REFERENCES organizations(id),kind TEXT NOT NULL,name TEXT NOT NULL,status TEXT NOT NULL,payload TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS events(id TEXT PRIMARY KEY,organization_id TEXT NOT NULL REFERENCES organizations(id),kind TEXT NOT NULL,payload TEXT NOT NULL,created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS runs(id TEXT PRIMARY KEY,organization_id TEXT NOT NULL REFERENCES organizations(id),kind TEXT NOT NULL,selected_path TEXT NOT NULL,request_hash TEXT NOT NULL,payload TEXT NOT NULL,created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS budgets(organization_id TEXT PRIMARY KEY REFERENCES organizations(id),monthly_cap_usd REAL NOT NULL CHECK(monthly_cap_usd>=0),per_request_limit_usd REAL NOT NULL CHECK(per_request_limit_usd>=0),warning_threshold REAL NOT NULL CHECK(warning_threshold>0 AND warning_threshold<=1),request_limit INTEGER NOT NULL CHECK(request_limit>0),spent_usd REAL NOT NULL DEFAULT 0,reserved_usd REAL NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS contributions(id TEXT PRIMARY KEY,organization_id TEXT NOT NULL REFERENCES organizations(id),atom_id TEXT NOT NULL REFERENCES atoms(id),status TEXT NOT NULL CHECK(status IN ('pending','approved','revoked')),created_at TEXT NOT NULL,reviewed_at TEXT,reviewer TEXT);
CREATE TABLE IF NOT EXISTS reuse_events(id TEXT PRIMARY KEY,organization_id TEXT NOT NULL REFERENCES organizations(id),contributor_id TEXT NOT NULL REFERENCES organizations(id),atom_id TEXT NOT NULL REFERENCES atoms(id),run_id TEXT NOT NULL REFERENCES runs(id),created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS budget_reservations(id TEXT PRIMARY KEY,organization_id TEXT NOT NULL REFERENCES organizations(id),amount_usd REAL NOT NULL CHECK(amount_usd>=0),settled_usd REAL,status TEXT NOT NULL CHECK(status IN ('held','settled','released')),created_at TEXT NOT NULL,expires_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS atoms_scope ON atoms(organization_id,sharing,approved,status);
CREATE INDEX IF NOT EXISTS events_scope ON events(organization_id,created_at);
CREATE INDEX IF NOT EXISTS runs_scope ON runs(organization_id,created_at);
CREATE INDEX IF NOT EXISTS dependency_scope ON dependencies(organization_id,source_id);
CREATE TRIGGER IF NOT EXISTS atoms_tenant_document_insert BEFORE INSERT ON atoms
WHEN NOT EXISTS(SELECT 1 FROM documents WHERE id=NEW.document_id AND organization_id=NEW.organization_id)
BEGIN SELECT RAISE(ABORT,'Atom document tenant mismatch'); END;
CREATE TRIGGER IF NOT EXISTS atoms_tenant_document_update BEFORE UPDATE OF document_id,organization_id ON atoms
WHEN NOT EXISTS(SELECT 1 FROM documents WHERE id=NEW.document_id AND organization_id=NEW.organization_id)
BEGIN SELECT RAISE(ABORT,'Atom document tenant mismatch'); END;
CREATE TRIGGER IF NOT EXISTS contribution_tenant_insert BEFORE INSERT ON contributions
WHEN NOT EXISTS(SELECT 1 FROM atoms WHERE id=NEW.atom_id AND organization_id=NEW.organization_id)
BEGIN SELECT RAISE(ABORT,'Contribution atom tenant mismatch'); END;
CREATE TRIGGER IF NOT EXISTS contribution_tenant_update BEFORE UPDATE OF atom_id,organization_id ON contributions
WHEN NOT EXISTS(SELECT 1 FROM atoms WHERE id=NEW.atom_id AND organization_id=NEW.organization_id)
BEGIN SELECT RAISE(ABORT,'Contribution atom tenant mismatch'); END;
CREATE TRIGGER IF NOT EXISTS reuse_scope_insert BEFORE INSERT ON reuse_events
WHEN NOT EXISTS(SELECT 1 FROM runs WHERE id=NEW.run_id AND organization_id=NEW.organization_id)
 OR NOT EXISTS(SELECT 1 FROM atoms WHERE id=NEW.atom_id AND organization_id=NEW.contributor_id)
BEGIN SELECT RAISE(ABORT,'Reuse event tenant mismatch'); END;
"""

@contextmanager
def database():
    connection = storage.connect(DB_PATH, timeout=15)
    connection.execute("PRAGMA foreign_keys=ON")
    connection.executescript(SCHEMA)
    try:
        with connection:
            seed(connection)
            yield connection
    finally:
        connection.close()

def seed(connection):
    if connection.execute("SELECT 1 FROM organizations LIMIT 1").fetchone():
        # A narrow fixture-data migration; never translate or reapprove edited
        # user facts. Renderings are tied to the exact known canonical content.
        for row in connection.execute("SELECT payload FROM atoms WHERE document_id='doc-orientation' AND status='active'").fetchall():
            atom=json.loads(row[0])
            expected=fixture_renderings(atom)
            if expected and atom.get("renderings")!=expected:
                atom["renderings"]=expected
                connection.execute("UPDATE atoms SET payload=? WHERE id=?",(json.dumps(atom,ensure_ascii=False),atom["id"]))
        return
    at=timestamp()
    expires=(datetime.now(timezone.utc)+timedelta(days=90)).isoformat()
    for organization_id,name in [("org-community","Community Service Centre"),("org-learning","Learning Access Network")]:
        connection.execute("INSERT INTO organizations VALUES (?,?,1,?)",(organization_id,name,at))
        connection.execute("INSERT INTO memberships VALUES (?,?,?)",(organization_id,"local-demo-admin","admin"))
        connection.execute("INSERT INTO budgets VALUES (?,?,?,?,?,?,?)",(organization_id,10,0.05,0.8,1000,0,0))
    documents=[
        ("doc-orientation","org-community","Community orientation · synthetic fixture","https://example.org/janashare/synthetic-orientation",True,{
            "description":"This synthetic community orientation introduces public-service information, digital access, and safe use of this demonstration.",
            "documents":["No identity documents are required for this synthetic orientation."],
            "steps":["Choose a topic to explore.","Read source-linked public information.","Confirm live welfare conditions with the official authority."],
            "benefit":"A free synthetic information session; no government benefit is promised.",
            "rules":[{"field":"orientation_interest","operator":"eq","value":True,"label":"Interested in a synthetic orientation","source":"https://example.org/janashare/synthetic-orientation"}],
        }),
        ("doc-scholarship","org-community","National Scholarship Portal · unverified reference","https://scholarships.gov.in/",False,{
            "description":"National Scholarship Portal is a starting point for scholarship information. Current programme rules require official review.",
            "documents":["Read the current individual scholarship guidelines for required documents."],
            "steps":["Visit the official portal.","Read the current scheme guidelines before applying."],
        }),
        ("doc-learning-private","org-learning","Internal learning service notes · synthetic private fixture","https://example.org/janashare/private-fixture",True,{"description":"Synthetic internal service schedule for Learning Access Network; organization-private fixture."}),
    ]
    for document_id,org_id,name,source,synthetic,content in documents:
        document={"id":document_id,"organization_id":org_id,"name":name,"source":source,"current_version":1,"content_hash":digest(content),"synthetic":synthetic,"created_at":at,"updated_at":at,"verification_status":"verified_fixture" if synthetic else "unverified"}
        connection.execute("INSERT INTO documents VALUES (?,?,?,?,?,?,?,?)",(document_id,org_id,name,source,1,digest(content),int(synthetic),json.dumps(document,ensure_ascii=False)))
        connection.execute("INSERT INTO document_versions VALUES (?,?,?,?,?)",(document_id,1,digest(content),json.dumps(content,ensure_ascii=False),at))
        scheme_id="community-guide" if document_id=="doc-orientation" else "nsp" if document_id=="doc-scholarship" else "private-learning"
        for category,value in content.items():
            atom_id=f"{document_id}:{category}"
            sharing="organization-private" if document_id=="doc-learning-private" or not synthetic else "public-shareable"
            # Approval means reviewed for reuse; public visibility additionally
            # requires the explicit public-shareable classification.
            approved=bool(synthetic)
            atom={"id":atom_id,"scheme_id":scheme_id,"entity_id":scheme_id,"domain":"public-information" if synthetic else "welfare","category":category,"content":value,"canonical_content":value,"source":source,"source_document_id":document_id,"source_version":"1","document_version":"1","jurisdiction":"India","verification_status":"verified" if synthetic else "unverified","last_verified":at if synthetic else None,"valid_until":expires if synthetic else None,"content_hash":digest(value),"dependencies":[document_id],"sharing":sharing,"organization_id":org_id,"approved":approved,"status":"active","synthetic":synthetic,"language":"canonical","embedding_reference":None,"review_note":"Verified against the explicit synthetic fixture only; not official welfare information." if synthetic else "Awaiting official source verification."}
            atom["renderings"]=fixture_renderings(atom)
            connection.execute("INSERT INTO atoms VALUES (?,?,?,?,?,?,?)",(atom_id,org_id,document_id,sharing,int(approved),"active",json.dumps(atom,ensure_ascii=False)))
            connection.execute("INSERT INTO dependencies VALUES (?,?,?,?)",(org_id,document_id,atom_id,"atom"))
            if category in {"description","rules","steps"}:
                for kind in (["eligibility_rule"] if category=="rules" else ["response_template","cached_reference","language_rendering"]):
                    node_id=f"{atom_id}:{kind}"
                    payload={"source_version":"1","languages":["en","ta","tanglish"] if kind=="language_rendering" else [],"synthetic":True}
                    connection.execute("INSERT INTO dependent_nodes VALUES (?,?,?,?,?,?)",(node_id,org_id,kind,f"{category.replace('_',' ')} · {kind.replace('_',' ')}","active",json.dumps(payload)))
                    connection.execute("INSERT INTO dependencies VALUES (?,?,?,?)",(org_id,atom_id,node_id,kind))
            if approved and sharing=="public-shareable":
                contribution_id=f"contribution-{atom_id}"
                connection.execute("INSERT INTO contributions VALUES (?,?,?,?,?,?,?)",(contribution_id,org_id,atom_id,"approved",at,at,"synthetic-seed-review"))
    event(connection,"org-community","fixture_initialized",{"message":"Explicit synthetic orientation fixtures initialized. Welfare references remain unverified.","synthetic":True})

def event(connection, organization_id, kind, payload):
    event_id=identifier("event")
    connection.execute("INSERT INTO events VALUES (?,?,?,?,?)",(event_id,organization_id,kind,json.dumps(payload,ensure_ascii=False),timestamp()))
    return event_id

def visible_atoms(connection, organization_id):
    # Session-private facts are never available to shared retrieval.
    rows=connection.execute("SELECT payload FROM atoms WHERE (organization_id=? AND sharing!='session-private') OR (sharing='public-shareable' AND approved=1 AND status='active' AND json_extract(payload,'$.verification_status')='verified' AND julianday(json_extract(payload,'$.valid_until'))>julianday('now')) ORDER BY id",(organization_id,)).fetchall()
    return [json.loads(row[0]) for row in rows]

def own_atom(connection, organization_id, atom_id):
    row=connection.execute("SELECT payload FROM atoms WHERE id=? AND organization_id=?",(atom_id,organization_id)).fetchone()
    return json.loads(row[0]) if row else None

def save_atom(connection, atom):
    connection.execute("UPDATE atoms SET sharing=?,approved=?,status=?,payload=? WHERE id=? AND organization_id=?",(atom["sharing"],int(atom["approved"]),atom["status"],json.dumps(atom,ensure_ascii=False),atom["id"],atom["organization_id"]))

def documents_for(connection, organization_id):
    rows=connection.execute("SELECT payload FROM documents WHERE organization_id=? OR id IN (SELECT document_id FROM atoms WHERE sharing='public-shareable' AND approved=1 AND status='active' AND json_extract(payload,'$.verification_status')='verified' AND julianday(json_extract(payload,'$.valid_until'))>julianday('now')) ORDER BY name",(organization_id,)).fetchall()
    documents=[]
    for row in rows:
        document=json.loads(row[0])
        if document["organization_id"]!=organization_id:
            document={key:document[key] for key in ("id","organization_id","source","current_version","synthetic")}
            document["name"]="Shared public source · approved components only"
        documents.append(document)
    return documents

def events_for(connection, organization_id):
    return [{"id":row["id"],"kind":row["kind"],"created_at":row["created_at"],**json.loads(row["payload"])} for row in connection.execute("SELECT * FROM events WHERE organization_id=? ORDER BY created_at DESC LIMIT 100",(organization_id,))]

def budget_for(connection, organization_id):
    row=dict(connection.execute("SELECT * FROM budgets WHERE organization_id=?",(organization_id,)).fetchone())
    row["remaining_usd"]=max(0,round(row["monthly_cap_usd"]-row["spent_usd"]-row["reserved_usd"],6))
    row["request_count"]=connection.execute("SELECT count(*) FROM runs WHERE organization_id=? AND kind='execute' AND substr(created_at,1,7)=?",(organization_id,timestamp()[:7])).fetchone()[0]
    row["paid_execution_enabled"]=os.getenv("JANASHARE_ENABLE_PAID_EXECUTION")=="true" and bool(os.getenv("JANASHARE_MODEL_PRICING_JSON")) and bool(os.getenv("PRUNE_API_KEY") or os.getenv("OPENAI_API_KEY"))
    row["currency"]="USD"
    row["spent_basis"]="Recorded local application cost; excludes unavailable provider billing."
    return row

class BudgetExceeded(ValueError):
    """A hard organization cap or request policy rejected a reservation."""

def reserve_budget(organization_id,amount_usd,*,ttl_seconds=300):
    """Atomically reserve a documented upper-bound estimate before paid work.

    This utility does not enable or execute a provider request. Unknown estimates
    cannot be reserved. SQLite BEGIN IMMEDIATE serializes concurrent writers.
    """
    if isinstance(amount_usd,bool) or not isinstance(amount_usd,(int,float)) or not math.isfinite(amount_usd) or amount_usd<0:
        raise BudgetExceeded("A finite nonnegative upper-bound cost estimate is required")
    amount=round(amount_usd,6)
    if amount_usd>0 and amount==0:
        raise BudgetExceeded("Estimate is below supported accounting precision")
    if not 1<=ttl_seconds<=3600:
        raise BudgetExceeded("Reservation lifetime must be 1 to 3600 seconds")
    with database() as connection:
        connection.commit()
        connection.execute("BEGIN IMMEDIATE")
        at=timestamp()
        expired=connection.execute("SELECT id,amount_usd FROM budget_reservations WHERE organization_id=? AND status='held' AND expires_at<=?",(organization_id,at)).fetchall()
        for row in expired:
            connection.execute("UPDATE budget_reservations SET status='released' WHERE id=? AND organization_id=?",(row["id"],organization_id))
        row=connection.execute("SELECT * FROM budgets WHERE organization_id=?",(organization_id,)).fetchone()
        if not row:
            raise BudgetExceeded("Organization budget is unavailable")
        held=connection.execute("SELECT coalesce(sum(amount_usd),0) FROM budget_reservations WHERE organization_id=? AND status='held'",(organization_id,)).fetchone()[0]
        paid_count=connection.execute("SELECT count(*) FROM budget_reservations WHERE organization_id=? AND status IN ('held','settled') AND amount_usd>0 AND substr(created_at,1,7)=?",(organization_id,at[:7])).fetchone()[0]
        if amount>row["per_request_limit_usd"]+1e-9 or row["spent_usd"]+held+amount>row["monthly_cap_usd"]+1e-9 or (amount>0 and paid_count>=row["request_limit"]):
            raise BudgetExceeded("Organization spending cap or request limit exceeded")
        reservation_id=identifier("reservation")
        expiry=(datetime.now(timezone.utc)+timedelta(seconds=ttl_seconds)).isoformat()
        connection.execute("INSERT INTO budget_reservations VALUES (?,?,?,?,?,?,?)",(reservation_id,organization_id,amount,None,"held",at,expiry))
        connection.execute("UPDATE budgets SET reserved_usd=? WHERE organization_id=?",(round(held+amount,6),organization_id))
        event(connection,organization_id,"budget_reserved",{"reservation_id":reservation_id,"upper_bound_usd":amount})
        return {"id":reservation_id,"organization_id":organization_id,"amount_usd":amount,"status":"held","expires_at":expiry}

def release_budget(organization_id,reservation_id):
    with database() as connection:
        connection.commit();connection.execute("BEGIN IMMEDIATE")
        row=connection.execute("SELECT * FROM budget_reservations WHERE id=? AND organization_id=?",(reservation_id,organization_id)).fetchone()
        if not row:
            raise BudgetExceeded("Reservation not found in this organization")
        if row["status"]=="held":
            connection.execute("UPDATE budget_reservations SET status='released' WHERE id=? AND organization_id=?",(reservation_id,organization_id))
            connection.execute("UPDATE budgets SET reserved_usd=max(0,reserved_usd-?) WHERE organization_id=?",(row["amount_usd"],organization_id))
            event(connection,organization_id,"budget_released",{"reservation_id":reservation_id})
        return {"id":reservation_id,"status":"released" if row["status"]=="held" else row["status"]}

def settle_budget(organization_id,reservation_id,actual_cost_usd):
    """Settle independently recorded cost, never an unavailable/provider estimate."""
    if isinstance(actual_cost_usd,bool) or not isinstance(actual_cost_usd,(int,float)) or not math.isfinite(actual_cost_usd) or actual_cost_usd<0:
        raise BudgetExceeded("Measured actual cost is required for settlement")
    actual=round(actual_cost_usd,6)
    with database() as connection:
        connection.commit();connection.execute("BEGIN IMMEDIATE")
        row=connection.execute("SELECT * FROM budget_reservations WHERE id=? AND organization_id=?",(reservation_id,organization_id)).fetchone()
        if not row or row["status"]!="held":
            raise BudgetExceeded("Active reservation not found in this organization")
        if actual>row["amount_usd"]+1e-9:
            raise BudgetExceeded("Actual cost exceeds the reserved bound; reconciliation is required")
        connection.execute("UPDATE budget_reservations SET status='settled',settled_usd=? WHERE id=? AND organization_id=?",(actual,reservation_id,organization_id))
        connection.execute("UPDATE budgets SET reserved_usd=max(0,reserved_usd-?),spent_usd=spent_usd+? WHERE organization_id=?",(row["amount_usd"],actual,organization_id))
        event(connection,organization_id,"budget_settled",{"reservation_id":reservation_id,"actual_cost_usd":actual})
        return {"id":reservation_id,"status":"settled","actual_cost_usd":actual}

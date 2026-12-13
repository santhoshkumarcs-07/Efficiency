import sqlite3
import pytest
from backend import providers, storage

@pytest.mark.parametrize('base,expected',[
 ('https://api.withprune.com','https://api.withprune.com/v1/chat/completions'),
 ('https://api.withprune.com/v1/','https://api.withprune.com/v1/chat/completions'),
 ('https://gateway.example/custom/v1','https://gateway.example/custom/v1/chat/completions'),
 ('https://gateway.example/v1/chat/completions','https://gateway.example/v1/chat/completions'),
])
def test_prune_operator_base_url(monkeypatch,base,expected):
    monkeypatch.setenv('PRUNE_BASE_URL',base)
    assert providers.completion_url('prune')==expected

@pytest.mark.parametrize('base',['http://gateway.example/v1','https://secret@gateway.example/v1','https://gateway.example/v1?key=secret','https://gateway.example/#secret','not-a-url'])
def test_invalid_prune_base_url_never_leaks_configuration(monkeypatch,base):
    monkeypatch.setenv('PRUNE_BASE_URL',base)
    with pytest.raises(providers.ProviderUnavailable) as exc:providers.completion_url('prune')
    assert exc.value.code=='invalid_configuration' and base not in str(exc.value)

def test_vercel_never_falls_back_to_local_sqlite(monkeypatch,tmp_path):
    monkeypatch.setenv('VERCEL','1');monkeypatch.setenv('JANASHARE_DATABASE_DRIVER','sqlite')
    with pytest.raises(sqlite3.OperationalError):storage.connect(tmp_path/'must-not-exist.db')
    assert not (tmp_path/'must-not-exist.db').exists()

def test_remote_database_requires_credentials(monkeypatch,tmp_path):
    monkeypatch.setenv('JANASHARE_DATABASE_DRIVER','libsql');monkeypatch.delenv('TURSO_DATABASE_URL',raising=False);monkeypatch.delenv('TURSO_AUTH_TOKEN',raising=False)
    with pytest.raises(sqlite3.OperationalError):storage.connect(tmp_path/'must-not-exist.db')

def test_official_libsql_adapter_roundtrip_and_rollback(monkeypatch,tmp_path):
    pytest.importorskip('libsql');monkeypatch.delenv('VERCEL',raising=False);monkeypatch.setenv('JANASHARE_DATABASE_DRIVER','libsql-local')
    connection=storage.connect(tmp_path/'driver.db')
    connection.executescript('CREATE TABLE records(id INTEGER PRIMARY KEY, name TEXT);')
    with connection:connection.execute('INSERT INTO records(name) VALUES (?)',('public',))
    row=connection.execute('SELECT * FROM records').fetchone()
    assert row[0]==1 and row['name']=='public' and dict(row)=={'id':1,'name':'public'}
    with pytest.raises(ValueError):
        with connection:
            connection.execute('INSERT INTO records(name) VALUES (?)',('rollback',))
            raise ValueError('synthetic rollback')
    assert connection.execute('SELECT count(*) FROM records').fetchone()[0]==1
    connection.close()

def test_operator_token_is_expiring_and_scoped():
    import base64,json,time
    from backend.issue_token import build_token
    token=build_token('synthetic-test-secret-of-32-characters','org-community','operator',1)
    encoded,_signature=token.split('.')
    claims=json.loads(base64.urlsafe_b64decode(encoded+'='*(-len(encoded)%4)))
    assert claims['organization_id']=='org-community' and claims['user_id']=='operator'
    assert time.time()<claims['exp']<=time.time()+3600
    with pytest.raises(ValueError):build_token('short','org-community','operator')

def test_deployment_status_does_not_claim_live_success(monkeypatch):
    from backend.platform import deployment_status
    monkeypatch.delenv('PRUNE_API_KEY',raising=False)
    result=deployment_status()
    assert result['live_prune_verified'] is False and result['live_database_verified'] is False
    assert 'PRUNE_API_KEY' not in result and not result['prune_configured']

def test_remote_driver_uses_official_remote_connection_without_local_replica(monkeypatch,tmp_path):
    libsql=pytest.importorskip('libsql');recorded=[]
    def connect_remote(**kwargs):
        recorded.append(kwargs)
        return sqlite3.connect(':memory:')
    monkeypatch.setattr(libsql,'connect',connect_remote)
    monkeypatch.setenv('JANASHARE_DATABASE_DRIVER','libsql')
    monkeypatch.setenv('TURSO_DATABASE_URL','libsql://synthetic.example')
    monkeypatch.setenv('TURSO_AUTH_TOKEN','synthetic-database-token')
    with storage.connect(tmp_path/'unused-local.db') as connection:
        connection.execute('CREATE TABLE test(id INTEGER)')
    connection.close()
    assert recorded==[{'database':'libsql://synthetic.example','auth_token':'synthetic-database-token'}]
    assert not (tmp_path/'unused-local.db').exists()

def test_vercel_backend_subdirectory_entrypoint_imports_without_repository_parent():
    import subprocess,sys
    from pathlib import Path
    result=subprocess.run([sys.executable,'-c','from vercel_app import app; assert any(r.path=="/api/v2/bootstrap" for r in app.routes); print("entrypoint-ok")'],cwd=Path(__file__).resolve().parents[1],capture_output=True,text=True,timeout=20)
    assert result.returncode==0,result.stderr
    assert 'entrypoint-ok' in result.stdout

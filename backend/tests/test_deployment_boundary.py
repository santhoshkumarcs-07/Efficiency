"""Host/origin and legacy-route boundaries stay fail-closed in hosted mode."""
from starlette.requests import Request
from starlette.responses import JSONResponse
from backend.main import deployment_boundary

def resolve(coroutine):
    try:
        coroutine.send(None)
    except StopIteration as done:
        return done.value
    raise AssertionError("Boundary unexpectedly performed external IO")

def request(path="/api/v2/bootstrap",host="localhost",origin=None):
    headers=[(b"host",host.encode())]
    if origin:
        headers.append((b"origin",origin.encode()))
    return Request({"type":"http","method":"GET","path":path,"headers":headers,"client":("127.0.0.1",10000),"scheme":"http","server":("localhost",8000),"query_string":b""})

async def next_response(_request):
    return JSONResponse({"passed_to_authenticated_router":True})

def test_local_host_and_origin_guard(monkeypatch):
    monkeypatch.setenv("JANASHARE_MODE","local")
    assert resolve(deployment_boundary(request(host="evil.example"),next_response)).status_code==403
    assert resolve(deployment_boundary(request(origin="https://evil.example"),next_response)).status_code==403
    assert resolve(deployment_boundary(request(origin="http://127.0.0.1:3000"),next_response)).status_code==200

def test_hosted_legacy_cannot_bypass_workspace_authorization(monkeypatch):
    monkeypatch.setenv("JANASHARE_MODE","hosted")
    assert resolve(deployment_boundary(request(path="/api/budget"),next_response)).status_code==503
    assert resolve(deployment_boundary(request(path="/api/assist"),next_response)).status_code==503
    assert resolve(deployment_boundary(request(),next_response)).status_code==200

def test_vercel_rejects_anonymous_local_admin_mode(monkeypatch):
    monkeypatch.setenv('VERCEL','1');monkeypatch.setenv('JANASHARE_MODE','local')
    assert resolve(deployment_boundary(request(),next_response)).status_code==503

"""HTTP contract smoke checks with isolated synthetic data and no paid calls."""
import asyncio
import json
import os
import tempfile
from pathlib import Path
import httpx

async def run():
    report=[]
    with tempfile.TemporaryDirectory(prefix='janashare-verification-') as temporary:
        os.environ['JANASHARE_MODE']='local'
        os.environ['JANASHARE_ENABLE_PAID_EXECUTION']='false'
        os.environ['JANASHARE_DB']=str(Path(temporary)/'citizen.db')
        os.environ['JANASHARE_PLATFORM_DB']=str(Path(temporary)/'platform.db')
        from backend.main import app
        from backend.issue_token import build_token
        transport=httpx.ASGITransport(app=app,client=('127.0.0.1',1234))
        async with httpx.AsyncClient(transport=transport,base_url='http://localhost') as client:
            async def check(name,method,path,status=200,body=None,headers=None,assertion=None):
                response=await client.request(method,path,**({'json':body} if body is not None else {}),headers=headers or {})
                assert response.status_code==status,f'{name}: expected {status}, received {response.status_code}'
                if assertion:assert assertion(response),f'{name}: response contract failed'
                report.append({'check':name,'status':response.status_code,'passed':True})
                return response
            for path in ['/api/health','/api/schemes','/api/knowledge','/api/metrics','/api/integrations','/api/receipts','/api/budget','/api/benchmarks/dataset?limit=10','/api/v2/public-summary','/api/v2/deployment-status','/api/v2/bootstrap','/api/v2/knowledge','/api/v2/graph','/api/v2/events','/api/v2/runs','/api/v2/ledger','/api/v2/commons','/api/v2/budget','/api/v2/replay']:
                await check('read '+path,'GET',path)
            await check('missing scheme','GET','/api/schemes/not-a-scheme',404)
            await check('citizen source-grounded guidance','POST','/api/assist',body={'question':'Education scholarship guidance','language':'en'},assertion=lambda r:r.json()['scheme']['id']=='nsp')
            await check('invalid citizen language','POST','/api/assist',422,{'question':'Scholarship','language':'invalid'})
            await check('preliminary eligibility','POST','/api/eligibility',body={'scheme_id':'nsp','student':True},assertion=lambda r:r.json()['outcome']=='Insufficient information')
            await check('local measured benchmark','POST','/api/benchmarks',body={'limit':10,'confirm_paid':False},assertion=lambda r:r.json()['status']=='completed')
            await check('paid benchmark not silently enabled','POST','/api/benchmarks',409,{'limit':10,'confirm_paid':True})
            await check('zero LLM plan','POST','/api/v2/inspect',body={'question':'community guide documents'},assertion=lambda r:r.json()['selected_path']=='DETERMINISTIC_RESPONSE')
            await check('zero LLM execution','POST','/api/v2/execute',body={'question':'community guide documents'},assertion=lambda r:r.json()['result']['completed'] and r.json()['receipt']['provider'] is None)
            await check('missing fact safely escalates','POST','/api/v2/inspect',body={'question':'community guide documents and deadline'},assertion=lambda r:r.json()['selected_path']=='HUMAN_VERIFICATION_REQUIRED')
            await check('tenant isolation','GET','/api/v2/bootstrap',403,headers={'X-Organization-ID':'unowned-workspace'})
            await check('organization budget policy','PUT','/api/v2/budget',body={'monthly_cap_usd':0,'per_request_limit_usd':0,'request_limit':1,'warning_threshold':.8})
            await check('zero budget preserves public facts','POST','/api/v2/execute',body={'question':'community guide documents'},assertion=lambda r:r.json()['result']['completed'])
            await check('synthetic compute replay','POST','/api/v2/replay',body={'limit':10,'cold_cache':False,'ablations':['no_firewall']},assertion=lambda r:len(r.json()['architectures'])==6)
            await check('CSV export','POST','/api/v2/replay/export?format=csv',body={'limit':10},assertion=lambda r:r.text.startswith('architecture,status'))
            ingested=await check('structured source ingestion','POST','/api/v2/documents',body={'title':'Synthetic HTTP verification source','source':'https://example.org/verification-fixture','scheme_id':'verification-fixture','domain':'public-information','content':{'description':'An explicitly synthetic source.'},'synthetic':True})
            document_id=ingested.json()['document']['id'];atom_id=ingested.json()['atom_ids'][0]
            await check('new fact requires review','POST',f'/api/v2/atoms/{atom_id}/verify',body={'approved':True})
            revised=await check('source version invalidation','POST',f'/api/v2/documents/{document_id}/revise',body={'content':{'description':'A revised synthetic source.'}},assertion=lambda r:r.json()['changed'] and atom_id in r.json()['affected_nodes'])
            await check('reviewed fact repair','POST',f'/api/v2/atoms/{atom_id}/verify',body={'approved':True})
            submitted=await check('public contribution submission','POST','/api/v2/contributions',body={'atom_id':atom_id})
            contribution_id=submitted.json()['id']
            await check('explicit contribution approval','POST',f'/api/v2/contributions/{contribution_id}/approve',body={'approved':True})
            await check('approved cross-organization reuse visibility','GET','/api/v2/knowledge',headers={'X-Organization-ID':'org-learning'},assertion=lambda r:any(a['id']==atom_id for a in r.json()))
            await check('sharing revocation','POST',f'/api/v2/contributions/{contribution_id}/revoke',body={})
            await check('revoked fact is hidden cross-organization','GET','/api/v2/knowledge',headers={'X-Organization-ID':'org-learning'},assertion=lambda r:not any(a['id']==atom_id for a in r.json()))
            await check('paid generation requires authorization','POST','/api/v2/generate',409,{'question':'community guide documents','provider':'prune','max_cost_usd':.01,'confirm_paid':False})
            await check('synthetic session deletion','DELETE','/api/sessions',assertion=lambda r:r.json()['deleted'])
            await check('deletion affects records','GET','/api/metrics',assertion=lambda r:r.json()['total_sessions']==0)
            os.environ['JANASHARE_MODE']='hosted'
            os.environ['JANASHARE_AUTH_SECRET']='synthetic-http-verification-secret-32-characters'
            await check('hosted workspace rejects anonymous access','GET','/api/v2/bootstrap',401)
            token=build_token(os.environ['JANASHARE_AUTH_SECRET'],'org-community','local-demo-admin')
            headers={'Authorization':'Bearer '+token,'X-Organization-ID':'org-community'}
            await check('hosted signed workspace credential','GET','/api/v2/bootstrap',headers=headers)
            await check('hosted organization scope binding','GET','/api/v2/bootstrap',401,headers={**headers,'X-Organization-ID':'org-learning'})
            await check('hosted public scheme discovery','GET','/api/schemes')
            await check('hosted public citizen guidance','POST','/api/assist',body={'question':'Scholarship guidance','language':'en'})
            await check('hosted legacy administration blocked','PUT','/api/budget',503,{'monthly_budget':100})
    output=Path('artifacts/validation');output.mkdir(parents=True,exist_ok=True)
    (output/'api-http.json').write_text(json.dumps({'checks':report,'paid_requests':0,'live_remote_database_verified':False,'live_prune_verified':False},indent=2))
    print(f'{len(report)} HTTP checks passed; no paid requests; isolated synthetic databases removed.')

if __name__=='__main__':asyncio.run(run())

"""Core/handler checks avoid socketpair-dependent event loop in restricted Windows hosts."""
import pytest
from fastapi import HTTPException
from pydantic import ValidationError
from backend import main

def resolve(coroutine):
    try:
        coroutine.send(None)
    except StopIteration as result:
        return result.value
    raise AssertionError('Unexpected external IO in offline handler')

@pytest.fixture(autouse=True)
def isolated_db(tmp_path, monkeypatch):
    monkeypatch.setattr(main,'DB_PATH',tmp_path/'test.db')

def test_assistance_and_deletion():
    response=resolve(main.assist(main.Question(question='I need a scholarship person@example.org 9876543210')))
    assert response['privacy_filtered']
    assert response['scheme']['id']=='nsp'
    assert resolve(main.metrics())['total_sessions']==1
    with main.db() as connection:
        assert 'question' not in [r[1] for r in connection.execute('PRAGMA table_info(sessions)')]
    resolve(main.delete_sessions())
    assert resolve(main.metrics())['total_sessions']==0

def test_eligibility_and_validation():
    result=resolve(main.eligibility(main.Eligibility(scheme_id='nsp',student=True)))
    assert result['outcome']=='Insufficient information' and result['satisfied']
    assert main.evaluate(main.get_scheme('nsp'),{'student':False})['not_satisfied']
    with pytest.raises(ValidationError):
        main.Eligibility(scheme_id='nsp',age=-1)

def test_budget_and_benchmarks():
    assert resolve(main.put_budget(main.Budget(monthly_budget=250)))['monthly_budget']==250
    with pytest.raises(HTTPException):
        resolve(main.benchmark(main.Benchmark(confirm_paid=True)))
    result=resolve(main.benchmark(main.Benchmark(limit=5)))
    assert result['status']=='completed' and result['savings'] is None
    assert result['local']['retrieval_total']==5
    assert result['local']['privacy_total']==1
    assert result['local']['privacy_passed']==1
    assert result['local']['average_latency_ms']>=0
    assert len(main.dataset())==1000

def test_source_and_metric_integrity():
    assert len(resolve(main.knowledge()))==15
    assert all(s['verification_status']=='demonstration_only' for s in resolve(main.schemes()))
    assert resolve(main.receipts())==[]
    with pytest.raises(HTTPException):
        main.get_scheme('missing')
    assert resolve(main.metrics())['verified_savings'] is None

def test_provider_requires_credentials(monkeypatch):
    from backend.providers import complete, ProviderUnavailable
    monkeypatch.delenv('PRUNE_API_KEY',raising=False)
    with pytest.raises(ProviderUnavailable):
        resolve(complete([{'role':'user','content':'hello'}]))

def test_verified_complete_rules_boundary_and_missing_values():
    scheme={'verification_status':'verified','rules_complete':True,'source':'https://example.gov','rules':[{'field':'age','operator':'min','value':18,'label':'At least 18'},{'field':'annual_income','operator':'max','value':100000,'label':'Income at most 100000'}]}
    assert main.evaluate(scheme,{'age':18,'annual_income':100000})['outcome']=='Potentially eligible'
    assert main.evaluate(scheme,{'age':17,'annual_income':100000})['outcome']=='Does not meet the documented criteria'
    assert main.evaluate(scheme,{'age':18})['outcome']=='Insufficient information'
    assert main.evaluate(scheme,{'age':'invalid','annual_income':0})['outcome']=='Insufficient information'
    scheme['verification_status']='demonstration_only'
    assert main.evaluate(scheme,{'age':18,'annual_income':0})['outcome']=='Insufficient information'

def test_atom_freshness_and_version_isolation():
    from datetime import datetime, timezone
    from backend.knowledge import reusable, supersede
    atom={'id':'a1','scheme_id':'nsp','jurisdiction':'India','language':'en','document_version':'v1','verification_status':'verified','source':'https://example.gov','last_verified':'2026-01-01T00:00:00+00:00','valid_until':'2026-12-31T00:00:00+00:00'}
    context={'scheme_id':'nsp','jurisdiction':'India','language':'en','current_version':'v1','at':datetime(2026,12,12,tzinfo=timezone.utc)}
    assert reusable(atom,**context)
    for change in [{'private':True},{'superseded':True},{'valid_until':'2026-12-01T00:00:00+00:00'},{'document_version':'v0'},{'jurisdiction':'Tamil Nadu'},{'language':'ta'},{'verification_status':'demonstration_only'}]:
        assert not reusable({**atom,**change},**context)
    updated=supersede([atom],'nsp','v2')
    assert updated[0]['superseded']
    assert 'superseded' not in atom

def test_stratified_sampling_and_no_benchmark_session_pollution():
    sample=main.stratified_cases(10)
    assert len(set(c['id'] for c in sample))==10
    assert len(set(c['category'] for c in sample))==5
    resolve(main.benchmark(main.Benchmark(limit=10)))
    assert resolve(main.metrics())['total_sessions']==0

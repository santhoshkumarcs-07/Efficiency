-- Optional Supabase schema. The local SQLite runtime does not apply this file.
-- Apply to a new Supabase project using its migration tooling after review.
begin;
create extension if not exists pgcrypto;

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 200),
  created_at timestamptz not null default now()
);
create table public.organization_memberships (
  organization_id uuid not null references public.organizations on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  role text not null check (role in ('admin', 'analyst')),
  primary key (organization_id, user_id)
);
-- Prevent membership-policy recursion. Membership provisioning is server-only.
create function public.is_org_member(org uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.organization_memberships
    where organization_id = org and user_id = auth.uid());
$$;
revoke all on function public.is_org_member(uuid) from public;
grant execute on function public.is_org_member(uuid) to authenticated;

create table public.welfare_schemes (
  id text primary key, name text not null, category text not null,
  jurisdiction text not null, official_url text not null,
  verification_status text not null check (verification_status in ('unverified','verified','expired')),
  verified_at timestamptz
);
create table public.source_documents (
  id uuid primary key default gen_random_uuid(),
  scheme_id text not null references public.welfare_schemes,
  official_url text not null
);
create table public.source_document_versions (
  id uuid primary key default gen_random_uuid(),
  source_id uuid not null references public.source_documents,
  version text not null, content_hash text not null,
  fetched_at timestamptz not null default now(),
  unique(source_id, version)
);
create table public.knowledge_atoms (
  id uuid primary key default gen_random_uuid(),
  scheme_id text not null references public.welfare_schemes,
  source_version_id uuid not null references public.source_document_versions,
  category text not null, content text not null, language text not null,
  jurisdiction text not null, content_hash text not null,
  status text not null check (status in ('unverified','verified','superseded','expired')),
  verified_at timestamptz, valid_until timestamptz,
  unique(scheme_id, source_version_id, content_hash, language)
);
create index knowledge_scheme_idx on public.knowledge_atoms(scheme_id, status);
create table public.eligibility_rules (
  id uuid primary key default gen_random_uuid(),
  scheme_id text not null references public.welfare_schemes,
  source_version_id uuid not null references public.source_document_versions,
  rule jsonb not null check (jsonb_typeof(rule) = 'object')
);
create table public.assistance_sessions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations,
  user_id uuid references auth.users on delete set null,
  category text, language text not null,
  status text not null check (status in ('completed','failed')),
  created_at timestamptz not null default now()
  -- No raw prompts or private eligibility profiles.
);
create table public.ai_requests (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations,
  session_id uuid references public.assistance_sessions,
  provider text not null, model text, status text not null,
  input_tokens bigint check(input_tokens >= 0),
  output_tokens bigint check(output_tokens >= 0),
  cost numeric(18,8) check(cost >= 0),
  currency text, latency_ms numeric check(latency_ms >= 0),
  created_at timestamptz not null default now()
);
alter table public.assistance_sessions add unique (id, organization_id);
alter table public.ai_requests add constraint session_tenant_match
  foreign key (session_id, organization_id)
  references public.assistance_sessions (id, organization_id);
alter table public.ai_requests add unique (id, organization_id);
create table public.optimization_receipts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations,
  request_id uuid not null references public.ai_requests,
  provider_receipt_id text,
  verification_status text not null check(verification_status in ('unavailable','provider_reported','verified','failed')),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
alter table public.optimization_receipts add constraint receipt_tenant_match
  foreign key (request_id, organization_id)
  references public.ai_requests (id, organization_id);
create table public.budget_policies (
  organization_id uuid primary key references public.organizations,
  currency text not null, amount numeric(18,8) not null check(amount >= 0),
  warning_fraction numeric not null check(warning_fraction between 0 and 1),
  request_limit bigint check(request_limit >= 0)
);
create table public.benchmark_runs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations,
  configuration jsonb not null, status text not null,
  created_at timestamptz not null default now()
);
create table public.benchmark_test_cases (
  id uuid primary key default gen_random_uuid(), category text not null,
  synthetic_input jsonb not null, expected_result jsonb
);
create table public.benchmark_results (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations,
  run_id uuid not null references public.benchmark_runs,
  case_id uuid not null references public.benchmark_test_cases,
  pipeline text not null, outcome jsonb not null
);
alter table public.benchmark_runs add unique (id, organization_id);
alter table public.benchmark_results add constraint benchmark_tenant_match
  foreign key (run_id, organization_id)
  references public.benchmark_runs (id, organization_id);
create table public.audit_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations,
  actor_id uuid references auth.users on delete set null,
  event_type text not null, created_at timestamptz not null default now()
);

alter table public.organizations enable row level security;
create policy member_read on public.organizations for select to authenticated
  using (public.is_org_member(id));
alter table public.organization_memberships enable row level security;
create policy own_membership_read on public.organization_memberships for select to authenticated
  using (user_id = auth.uid());

-- Public knowledge may be read; all modifications require a trusted service.
do $$ declare t text; begin
  foreach t in array array['welfare_schemes','source_documents','source_document_versions','knowledge_atoms','eligibility_rules','benchmark_test_cases'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy public_read on public.%I for select to anon, authenticated using (true)', t);
    execute format('grant select on public.%I to anon, authenticated', t);
  end loop;
  foreach t in array array['assistance_sessions','ai_requests','optimization_receipts','budget_policies','benchmark_runs','benchmark_results','audit_events'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy organization_read on public.%I for select to authenticated using (public.is_org_member(organization_id))', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
end $$;
grant select on public.organizations, public.organization_memberships to authenticated;
-- Intentionally no client write policies. A validated server using a protected
-- service role must authorize organization membership before writing records.
commit;

-- Optional Supabase/PostgreSQL deployment reference, not the executable SQLite
-- runtime. Apply only after reviewing identity provisioning and service access.
-- All mutable writes are intentionally reserved for the trusted API/service role.
create schema if not exists janashare_v2;

create table if not exists janashare_v2.organizations (
  id uuid primary key default gen_random_uuid(), name text not null,
  created_at timestamptz not null default now()
);
create table if not exists janashare_v2.memberships (
  organization_id uuid not null references janashare_v2.organizations(id),
  user_id uuid not null references auth.users(id),
  role text not null check(role in ('admin','editor','viewer')),
  primary key(organization_id,user_id)
);
create or replace function janashare_v2.is_member(org uuid)
returns boolean language sql stable security definer
set search_path = janashare_v2, auth, pg_temp as $$
 select exists(select 1 from janashare_v2.memberships where organization_id=org and user_id=auth.uid());
$$;
revoke all on function janashare_v2.is_member(uuid) from public;
grant execute on function janashare_v2.is_member(uuid) to authenticated;

create table if not exists janashare_v2.documents (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references janashare_v2.organizations(id),
  title text not null, source_url text not null check(source_url like 'https://%'),
  current_version integer not null check(current_version>0),
  content_hash text not null, synthetic boolean not null default false,
  unique(id,organization_id)
);
create table if not exists janashare_v2.document_versions (
  document_id uuid not null, organization_id uuid not null,
  version integer not null check(version>0), content jsonb not null,
  content_hash text not null, created_at timestamptz not null default now(),
  primary key(document_id,version),
  foreign key(document_id,organization_id) references janashare_v2.documents(id,organization_id)
);
create table if not exists janashare_v2.atoms (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references janashare_v2.organizations(id),
  document_id uuid not null, source_version integer not null,
  entity_id text not null, domain text not null, category text not null,
  canonical_content jsonb not null, content_hash text not null,
  jurisdiction text not null, valid_until timestamptz, last_verified timestamptz,
  verification_status text not null check(verification_status in ('unverified','verified','stale')),
  status text not null check(status in ('active','stale','revoked')),
  sharing text not null check(sharing in ('public-shareable','organization-private','session-private')),
  approved boolean not null default false, synthetic boolean not null default false,
  unique(id,organization_id),
  foreign key(document_id,organization_id) references janashare_v2.documents(id,organization_id),
  foreign key(document_id,source_version) references janashare_v2.document_versions(document_id,version)
);
create index if not exists atoms_context on janashare_v2.atoms(entity_id,jurisdiction,source_version);
create index if not exists atoms_scope on janashare_v2.atoms(organization_id,sharing,approved,status);

create table if not exists janashare_v2.dependencies (
  organization_id uuid not null references janashare_v2.organizations(id),
  source_id text not null,target_id text not null,node_kind text not null,
  primary key(organization_id,source_id,target_id)
);
create table if not exists janashare_v2.contributions (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null,
  atom_id uuid not null,status text not null check(status in ('pending','approved','revoked')),
  created_at timestamptz not null default now(), reviewed_at timestamptz,
  foreign key(atom_id,organization_id) references janashare_v2.atoms(id,organization_id)
);
create table if not exists janashare_v2.runs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references janashare_v2.organizations(id),
  selected_path text not null, sanitized_evidence jsonb not null,
  created_at timestamptz not null default now(), unique(id,organization_id)
);
create table if not exists janashare_v2.events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references janashare_v2.organizations(id),
  kind text not null,sanitized_payload jsonb not null,
  created_at timestamptz not null default now()
);
create table if not exists janashare_v2.budgets (
  organization_id uuid primary key references janashare_v2.organizations(id),
  monthly_cap_usd numeric(18,6) not null check(monthly_cap_usd>=0),
  per_request_limit_usd numeric(18,6) not null check(per_request_limit_usd>=0),
  warning_threshold numeric not null check(warning_threshold>0 and warning_threshold<=1),
  request_limit integer not null check(request_limit>0)
);
create table if not exists janashare_v2.reservations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references janashare_v2.organizations(id),
  amount_usd numeric(18,6) not null check(amount_usd>=0),
  actual_cost_usd numeric(18,6), status text not null check(status in ('held','released','settled')),
  expires_at timestamptz not null,created_at timestamptz not null default now(),
  check(actual_cost_usd is null or actual_cost_usd between 0 and amount_usd)
);

alter table janashare_v2.organizations enable row level security;
alter table janashare_v2.memberships enable row level security;
alter table janashare_v2.documents enable row level security;
alter table janashare_v2.document_versions enable row level security;
alter table janashare_v2.atoms enable row level security;
alter table janashare_v2.dependencies enable row level security;
alter table janashare_v2.contributions enable row level security;
alter table janashare_v2.runs enable row level security;
alter table janashare_v2.events enable row level security;
alter table janashare_v2.budgets enable row level security;
alter table janashare_v2.reservations enable row level security;

create policy organizations_member_read on janashare_v2.organizations for select to authenticated using(janashare_v2.is_member(id));
create policy memberships_self_read on janashare_v2.memberships for select to authenticated using(user_id=auth.uid());
create policy documents_member_read on janashare_v2.documents for select to authenticated using(janashare_v2.is_member(organization_id));
-- No foreign document bodies are exposed just because one sibling atom is public.
create policy versions_member_read on janashare_v2.document_versions for select to authenticated using(janashare_v2.is_member(organization_id));
create policy atoms_scoped_read on janashare_v2.atoms for select to authenticated using(
  (janashare_v2.is_member(organization_id) and sharing<>'session-private') or
  (sharing='public-shareable' and approved and status='active' and verification_status='verified' and valid_until>now())
);
create policy dependencies_member_read on janashare_v2.dependencies for select to authenticated using(janashare_v2.is_member(organization_id));
create policy contributions_scoped_read on janashare_v2.contributions for select to authenticated using(
  janashare_v2.is_member(organization_id) or (status='approved' and exists(select 1 from janashare_v2.atoms a where a.id=atom_id and a.sharing='public-shareable' and a.approved and a.status='active' and a.verification_status='verified' and a.valid_until>now()))
);
create policy runs_member_read on janashare_v2.runs for select to authenticated using(janashare_v2.is_member(organization_id));
create policy events_member_read on janashare_v2.events for select to authenticated using(janashare_v2.is_member(organization_id));
create policy budgets_member_read on janashare_v2.budgets for select to authenticated using(janashare_v2.is_member(organization_id));
create policy reservations_member_read on janashare_v2.reservations for select to authenticated using(janashare_v2.is_member(organization_id));

grant usage on schema janashare_v2 to authenticated;
grant select on all tables in schema janashare_v2 to authenticated;
revoke insert,update,delete on all tables in schema janashare_v2 from authenticated,anon;
-- Service-side mutations must apply the same membership checks as the local API.
-- Paid reservation execution must lock the organization's budget row with
-- SELECT ... FOR UPDATE in the same transaction as the reservation insert.

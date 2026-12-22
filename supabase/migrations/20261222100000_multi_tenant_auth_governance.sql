-- Multi-tenant platform: organizations bound to an owner e-mail, memberships, plans,
-- e-mail blocking, billing status with immediate cut-off, audit log, deletion with a
-- 30-day grace period (or immediate) and RLS rewritten around organization membership.
-- Idempotent. Existing data is assigned to the default organization "David Basto Real Estate".

-- ---------------------------------------------------------------------------
-- 1. Platform tables
-- ---------------------------------------------------------------------------
create table if not exists public.plans (
  code text primary key,
  name text not null,
  max_properties integer not null,
  max_members integer not null,
  monthly_reports integer not null,
  monthly_official_syncs integer not null,
  price_cop bigint not null default 0,
  sort_order integer not null default 0
);

insert into public.plans (code, name, max_properties, max_members, monthly_reports, monthly_official_syncs, price_cop, sort_order) values
  ('trial',        'Prueba 14 días', 10,   2,   30,   10,  0,       0),
  ('starter',      'Inicial',        50,   3,   300,  60,  149000,  1),
  ('professional', 'Profesional',    300,  10,  2000, 400, 349000,  2),
  ('enterprise',   'Empresarial',    5000, 100, 20000, 4000, 0,     3)
on conflict (code) do nothing;

create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 3 and 80),
  slug text not null unique check (slug ~ '^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$' and slug !~ '--'),
  owner_user_id uuid references auth.users(id) on delete set null,
  owner_email text check (owner_email is null or owner_email = lower(owner_email)),
  billing_status text not null default 'active' check (billing_status in ('active', 'past_due', 'suspended', 'canceled')),
  suspended_reason text,
  suspended_at timestamptz,
  plan_code text not null default 'trial' references public.plans(code),
  trial_ends_at timestamptz,
  current_period_end timestamptz,
  custom_domain text unique check (custom_domain is null or custom_domain = lower(custom_domain)),
  whatsapp_phone text,
  theme_config jsonb not null default '{}',
  branding_config jsonb not null default '{}',
  is_default boolean not null default false,
  deletion_scheduled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists organizations_owner_email_idx on public.organizations (owner_email);
create index if not exists organizations_owner_user_idx on public.organizations (owner_user_id);
create unique index if not exists organizations_single_default_idx on public.organizations (is_default) where is_default;

create table if not exists public.organization_members (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  email text not null check (email = lower(email)),
  role text not null default 'advisor' check (role in ('owner', 'admin', 'advisor')),
  is_blocked boolean not null default false,
  created_at timestamptz not null default now(),
  unique (organization_id, user_id)
);
create index if not exists organization_members_user_idx on public.organization_members (user_id);

create table if not exists public.organization_invitations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  email text not null check (email = lower(email)),
  role text not null default 'advisor' check (role in ('admin', 'advisor')),
  token uuid not null unique default gen_random_uuid(),
  invited_by uuid references auth.users(id) on delete set null,
  expires_at timestamptz not null default now() + interval '7 days',
  accepted_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists organization_invitations_org_idx on public.organization_invitations (organization_id);

create table if not exists public.blocked_emails (
  email text primary key check (email = lower(email)),
  reason text,
  blocked_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.platform_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

-- No FK to organizations: the log must survive the deletion it records.
create table if not exists public.audit_logs (
  id bigint generated always as identity primary key,
  organization_id uuid,
  organization_slug text,
  actor_user_id uuid,
  actor_email text,
  action text not null,
  details jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index if not exists audit_logs_org_idx on public.audit_logs (organization_id, created_at desc);
create index if not exists audit_logs_created_idx on public.audit_logs (created_at desc);

create table if not exists public.usage_counters (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  period date not null,
  metric text not null check (metric in ('reports', 'official_syncs')),
  count integer not null default 0,
  primary key (organization_id, period, metric)
);

create table if not exists public.billing_events (
  id bigint generated always as identity primary key,
  provider text not null,
  external_id text not null,
  organization_id uuid references public.organizations(id) on delete set null,
  event_type text not null,
  status text,
  amount_cop bigint,
  payload jsonb not null default '{}',
  created_at timestamptz not null default now(),
  unique (provider, external_id)
);

alter table public.plans enable row level security;
alter table public.organizations enable row level security;
alter table public.organization_members enable row level security;
alter table public.organization_invitations enable row level security;
alter table public.blocked_emails enable row level security;
alter table public.platform_admins enable row level security;
alter table public.audit_logs enable row level security;
alter table public.usage_counters enable row level security;
alter table public.billing_events enable row level security;

-- ---------------------------------------------------------------------------
-- 2. Default organization and backfill of the existing single-tenant data
-- ---------------------------------------------------------------------------
insert into public.organizations (name, slug, owner_user_id, owner_email, plan_code, is_default, theme_config, whatsapp_phone)
select 'David Basto Real Estate', 'david-basto',
  (select u.id from auth.users u join public.admin_users a on a.user_id = u.id order by (lower(u.email) = 'davidbasto.ingcivil@gmail.com') desc, u.created_at limit 1),
  (select lower(u.email) from auth.users u join public.admin_users a on a.user_id = u.id order by (lower(u.email) = 'davidbasto.ingcivil@gmail.com') desc, u.created_at limit 1),
  'enterprise', true, '{"primary":"#0f1115","accent":"#d4af37"}', '573125372457'
where not exists (select 1 from public.organizations where is_default);

-- Every previous administrator becomes a member of the default organization; the
-- owner (or the oldest admin) is also the platform super admin.
insert into public.organization_members (organization_id, user_id, email, role)
select o.id, u.id, lower(u.email), case when u.id = o.owner_user_id then 'owner' else 'admin' end
from public.admin_users a join auth.users u on u.id = a.user_id cross join public.organizations o
where o.is_default and u.email is not null
on conflict (organization_id, user_id) do nothing;

insert into public.platform_admins (user_id)
select owner_user_id from public.organizations where is_default and owner_user_id is not null
on conflict do nothing;

-- organization_id on tenant data
do $$
declare
  default_org uuid := (select id from public.organizations where is_default);
  t text;
begin
  foreach t in array array['properties', 'property_official_data', 'property_geo_analytics', 'property_valuations', 'properties_geoai_metrics', 'leads', 'site_settings'] loop
    execute format('alter table public.%I add column if not exists organization_id uuid references public.organizations(id) on delete cascade', t);
    execute format('update public.%I set organization_id = %L where organization_id is null', t, default_org);
    execute format('alter table public.%I alter column organization_id set not null', t);
    execute format('create index if not exists %I on public.%I (organization_id)', t || '_organization_idx', t);
  end loop;
end $$;

-- site_settings: one 'brand' row per organization.
alter table public.site_settings drop constraint if exists site_settings_single_brand;
do $$ begin
  if exists (select 1 from pg_constraint where conname = 'site_settings_pkey' and pg_get_constraintdef(oid) = 'PRIMARY KEY (id)') then
    alter table public.site_settings drop constraint site_settings_pkey;
    alter table public.site_settings add constraint site_settings_pkey primary key (organization_id, id);
  end if;
end $$;
alter table public.site_settings drop constraint if exists site_settings_brand_only;
alter table public.site_settings add constraint site_settings_brand_only check (id = 'brand');

-- One featured property per organization (was one in the whole table).
drop index if exists public.properties_single_featured_idx;
create unique index if not exists properties_single_featured_per_org_idx on public.properties (organization_id) where featured;
-- Property codes are unique inside an organization, not across the platform.
drop index if exists public.properties_property_code_unique;
create unique index if not exists properties_property_code_per_org_idx on public.properties (organization_id, property_code) where property_code is not null and property_code <> '';
create index if not exists properties_org_published_idx on public.properties (organization_id, is_published, updated_at desc);

-- Child rows inherit the organization of their property, so code never has to send it.
create or replace function private.inherit_property_organization() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.property_id is not null then
    select p.organization_id into new.organization_id from public.properties p where p.id = new.property_id;
  end if;
  if new.organization_id is null then raise exception 'organization_required' using errcode = '23502'; end if;
  return new;
end $$;

create or replace function private.inherit_lead_organization() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.interested_property_id is not null then
    select p.organization_id into new.organization_id from public.properties p where p.id = new.interested_property_id;
  end if;
  -- Leads without a property (owners offering a property) default to the platform organization.
  new.organization_id := coalesce(new.organization_id, (select id from public.organizations where is_default));
  return new;
end $$;

-- A property inserted without organization_id goes to the user's only active organization
-- (keeps older clients working during the rollout); several organizations require it explicitly.
create or replace function private.default_property_organization() returns trigger
language plpgsql security definer set search_path = '' as $$
declare candidates uuid[];
begin
  if new.organization_id is null then
    select array_agg(m.organization_id) into candidates from public.organization_members m join public.organizations o on o.id = m.organization_id
    where m.user_id = (select auth.uid()) and not m.is_blocked and o.billing_status in ('active', 'past_due') and o.deletion_scheduled_at is null;
    if coalesce(array_length(candidates, 1), 0) = 1 then new.organization_id := candidates[1];
    else raise exception 'organization_required' using errcode = '23502', hint = 'Indica la organización del inmueble.'; end if;
  end if;
  return new;
end $$;
drop trigger if exists properties_default_organization on public.properties;
create trigger properties_default_organization before insert on public.properties for each row execute function private.default_property_organization();
drop trigger if exists site_settings_default_organization on public.site_settings;
create trigger site_settings_default_organization before insert on public.site_settings for each row execute function private.default_property_organization();

do $$
declare t text;
begin
  foreach t in array array['property_official_data', 'property_geo_analytics', 'property_valuations', 'properties_geoai_metrics'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_inherit_org', t);
    execute format('create trigger %I before insert or update of property_id on public.%I for each row execute function private.inherit_property_organization()', t || '_inherit_org', t);
  end loop;
end $$;
drop trigger if exists leads_inherit_org on public.leads;
create trigger leads_inherit_org before insert on public.leads for each row execute function private.inherit_lead_organization();

-- ---------------------------------------------------------------------------
-- 3. Access helpers (SECURITY DEFINER so policies can call them without recursion)
-- ---------------------------------------------------------------------------
create or replace function public.current_email() returns text
language sql stable set search_path = '' as $$ select lower(nullif(auth.jwt() ->> 'email', '')) $$;

create or replace function public.is_platform_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.platform_admins where user_id = (select auth.uid()))
$$;

create or replace function public.is_current_email_blocked() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.blocked_emails where email = public.current_email())
$$;

create or replace function public.org_is_operational(p_organization_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.organizations o where o.id = p_organization_id
    and o.billing_status in ('active', 'past_due') and o.deletion_scheduled_at is null)
$$;

-- True when the signed-in user may work inside the organization: active membership with
-- one of the roles, not blocked, e-mail not blocked, organization operational.
-- Platform admins pass for any organization (support), still subject to nothing else.
create or replace function public.has_org_role(p_organization_id uuid, p_roles text[] default array['owner', 'admin', 'advisor']) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_platform_admin() or exists (
    select 1 from public.organization_members m join public.organizations o on o.id = m.organization_id
    where m.organization_id = p_organization_id and m.user_id = (select auth.uid())
      and m.role = any (p_roles) and not m.is_blocked
      and o.billing_status in ('active', 'past_due') and o.deletion_scheduled_at is null
      and not exists (select 1 from public.blocked_emails b where b.email = public.current_email())
  )
$$;

-- Organizations the user can work in (operational, unblocked membership).
create or replace function public.my_active_organization_ids() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select m.organization_id from public.organization_members m join public.organizations o on o.id = m.organization_id
  where m.user_id = (select auth.uid()) and not m.is_blocked
    and o.billing_status in ('active', 'past_due') and o.deletion_scheduled_at is null
    and not exists (select 1 from public.blocked_emails b where b.email = public.current_email())
$$;

drop function if exists public.my_organizations();
create function public.my_organizations()
returns table (organization_id uuid, name text, slug text, role text, billing_status text, suspended_reason text, plan_code text, deletion_scheduled_at timestamptz, is_blocked boolean, is_default boolean, custom_domain text)
language sql stable security definer set search_path = '' as $$
  select o.id, o.name, o.slug, m.role, o.billing_status, o.suspended_reason, o.plan_code, o.deletion_scheduled_at, m.is_blocked, o.is_default, o.custom_domain
  from public.organization_members m join public.organizations o on o.id = m.organization_id
  where m.user_id = (select auth.uid())
  order by (o.billing_status in ('active', 'past_due') and o.deletion_scheduled_at is null and not m.is_blocked) desc, o.created_at
$$;

-- Tenant served on a host: exact custom domain, then "<slug>.<anything>", then the default organization.
create or replace function public.resolve_public_organization(p_host text)
returns table (id uuid, slug text, name text, billing_status text)
language plpgsql stable security definer set search_path = '' as $$
declare
  host text := lower(regexp_replace(coalesce(p_host, ''), ':\d+$', ''));
  first_label text;
begin
  host := regexp_replace(host, '^www\.', '');
  first_label := split_part(host, '.', 1);
  return query select o.id, o.slug, o.name, o.billing_status from public.organizations o where o.custom_domain = host and o.deletion_scheduled_at is null limit 1;
  if found then return; end if;
  if host like '%.%' and first_label <> '' then
    return query select o.id, o.slug, o.name, o.billing_status from public.organizations o where o.slug = first_label and o.deletion_scheduled_at is null limit 1;
    if found then return; end if;
  end if;
  return query select o.id, o.slug, o.name, o.billing_status from public.organizations o where o.is_default limit 1;
end $$;

-- Public pages and anonymous PDFs only see organizations that are operational.
create or replace function public.org_is_public(p_organization_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$ select public.org_is_operational(p_organization_id) $$;

-- ---------------------------------------------------------------------------
-- 4. Audit helper
-- ---------------------------------------------------------------------------
create or replace function private.audit(p_organization_id uuid, p_action text, p_details jsonb default '{}') returns void
language sql security definer set search_path = '' as $$
  insert into public.audit_logs (organization_id, organization_slug, actor_user_id, actor_email, action, details)
  values (p_organization_id, (select slug from public.organizations where id = p_organization_id), (select auth.uid()), public.current_email(), p_action, coalesce(p_details, '{}'))
$$;

-- ---------------------------------------------------------------------------
-- 5. Self-service RPCs (onboarding, branding, invitations)
-- ---------------------------------------------------------------------------
create or replace function public.create_organization(p_name text, p_slug text, p_whatsapp text default null, p_custom_domain text default null, p_theme jsonb default '{}')
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
  mail text := public.current_email();
  new_id uuid;
  owned integer;
  clean_slug text := lower(btrim(p_slug));
begin
  if uid is null or mail is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  if exists (select 1 from public.blocked_emails where email = mail) then raise exception 'email_blocked' using errcode = '42501'; end if;
  if not exists (select 1 from auth.users where id = uid and email_confirmed_at is not null) then
    raise exception 'email_not_confirmed' using errcode = '42501';
  end if;
  select count(*) into owned from public.organizations where owner_user_id = uid;
  if owned >= 1 and not public.is_platform_admin() then raise exception 'quota_exceeded' using errcode = '42501'; end if;
  if clean_slug in ('www', 'app', 'admin', 'api', 'login', 'auth', 'mail', 'soporte', 'support', 'static', 'cdn', 'platform', 'plataforma') then
    raise exception 'reserved_slug' using errcode = '22023';
  end if;
  if exists (select 1 from public.organizations where slug = clean_slug) then raise exception 'slug_taken' using errcode = '23505'; end if;
  if p_custom_domain is not null and exists (select 1 from public.organizations where custom_domain = lower(p_custom_domain)) then
    raise exception 'domain_taken' using errcode = '23505';
  end if;

  insert into public.organizations (name, slug, owner_user_id, owner_email, plan_code, trial_ends_at, custom_domain, whatsapp_phone, theme_config)
  values (btrim(p_name), clean_slug, uid, mail, 'trial', now() + interval '14 days', nullif(lower(btrim(p_custom_domain)), ''), nullif(btrim(p_whatsapp), ''), coalesce(p_theme, '{}'))
  returning id into new_id;

  insert into public.organization_members (organization_id, user_id, email, role) values (new_id, uid, mail, 'owner');

  insert into public.site_settings (organization_id, id, data) values (new_id, 'brand', jsonb_build_object(
    'brandName', btrim(p_name), 'brandSubtitle', 'Inmobiliaria', 'brandMark', upper(left(regexp_replace(btrim(p_name), '[^[:alnum:]]', '', 'g'), 2)),
    'heroTitle', 'El lugar donde', 'heroAccent', 'todo comienza.', 'heroDescription', 'Encuentra tu próximo hogar o inversión.',
    'siteDescription', btrim(p_name) || ': inmuebles en venta y arriendo.', 'contactName', btrim(p_name), 'contactRole', 'Asesor inmobiliario',
    'phone', coalesce(nullif(btrim(p_whatsapp), ''), ''), 'whatsappPhone', coalesce(nullif(regexp_replace(coalesce(p_whatsapp, ''), '\D', '', 'g'), ''), ''),
    'heroImage', '', 'advisorImage', '',
    'colors', jsonb_build_object('forest', coalesce(p_theme ->> 'primary', '#10251b'), 'gold', coalesce(p_theme ->> 'accent', '#b99a5d'), 'ink', '#171a17', 'paper', '#f8f7f3')));

  perform private.audit(new_id, 'organization.created', jsonb_build_object('owner_email', mail));
  return new_id;
end $$;

create or replace function public.update_organization_branding(p_organization_id uuid, p_branding jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_org_role(p_organization_id, array['owner', 'admin']) then raise exception 'forbidden' using errcode = '42501'; end if;
  update public.organizations set branding_config = branding_config || coalesce(p_branding, '{}'), updated_at = now() where id = p_organization_id;
end $$;

create or replace function public.invite_organization_member(p_organization_id uuid, p_email text, p_role text default 'advisor')
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  mail text := lower(btrim(p_email));
  limit_members integer;
  used integer;
  invite_token uuid;
begin
  if not public.has_org_role(p_organization_id, array['owner', 'admin']) then raise exception 'forbidden' using errcode = '42501'; end if;
  if mail !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'invalid_email' using errcode = '22023'; end if;
  if p_role not in ('admin', 'advisor') then raise exception 'invalid_role' using errcode = '22023'; end if;
  if exists (select 1 from public.blocked_emails where email = mail) then raise exception 'email_blocked' using errcode = '42501'; end if;
  select p.max_members into limit_members from public.organizations o join public.plans p on p.code = o.plan_code where o.id = p_organization_id;
  select (select count(*) from public.organization_members where organization_id = p_organization_id)
       + (select count(*) from public.organization_invitations where organization_id = p_organization_id and accepted_at is null and expires_at > now())
    into used;
  if used >= limit_members then raise exception 'member_limit' using errcode = '42501'; end if;
  insert into public.organization_invitations (organization_id, email, role, invited_by) values (p_organization_id, mail, p_role, (select auth.uid()))
  returning token into invite_token;
  perform private.audit(p_organization_id, 'member.invited', jsonb_build_object('email', mail, 'role', p_role));
  return invite_token;
end $$;

create or replace function public.accept_organization_invitation(p_token uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  invitation public.organization_invitations;
  mail text := public.current_email();
  limit_members integer;
  used integer;
begin
  if (select auth.uid()) is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  select * into invitation from public.organization_invitations where token = p_token and accepted_at is null and expires_at > now() for update;
  if not found then raise exception 'invitation_invalid' using errcode = 'P0002'; end if;
  if invitation.email <> mail then raise exception 'invitation_email_mismatch' using errcode = '42501'; end if;
  if exists (select 1 from public.blocked_emails where email = mail) then raise exception 'email_blocked' using errcode = '42501'; end if;
  select p.max_members into limit_members from public.organizations o join public.plans p on p.code = o.plan_code where o.id = invitation.organization_id;
  select count(*) into used from public.organization_members where organization_id = invitation.organization_id;
  if used >= limit_members then raise exception 'member_limit' using errcode = '42501'; end if;
  insert into public.organization_members (organization_id, user_id, email, role)
  values (invitation.organization_id, (select auth.uid()), mail, invitation.role)
  on conflict (organization_id, user_id) do update set role = excluded.role, is_blocked = false;
  update public.organization_invitations set accepted_at = now() where id = invitation.id;
  perform private.audit(invitation.organization_id, 'member.joined', jsonb_build_object('email', mail, 'role', invitation.role));
  return invitation.organization_id;
end $$;

-- Owner/admin manage members (block, change role, remove). The owner cannot be changed here.
create or replace function public.set_organization_member(p_organization_id uuid, p_user_id uuid, p_role text default null, p_blocked boolean default null, p_remove boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
declare target public.organization_members;
begin
  if not public.has_org_role(p_organization_id, array['owner', 'admin']) then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into target from public.organization_members where organization_id = p_organization_id and user_id = p_user_id;
  if not found then raise exception 'member_not_found' using errcode = 'P0002'; end if;
  if target.role = 'owner' then raise exception 'owner_locked' using errcode = '42501'; end if;
  if target.user_id = (select auth.uid()) then raise exception 'self_change' using errcode = '42501'; end if;
  if p_remove then
    delete from public.organization_members where id = target.id;
  else
    if p_role is not null and p_role not in ('admin', 'advisor') then raise exception 'invalid_role' using errcode = '22023'; end if;
    update public.organization_members set role = coalesce(p_role, role), is_blocked = coalesce(p_blocked, is_blocked) where id = target.id;
  end if;
  perform private.audit(p_organization_id, case when p_remove then 'member.removed' when p_blocked then 'member.blocked' when p_blocked is false then 'member.unblocked' else 'member.updated' end,
    jsonb_build_object('email', target.email, 'role', coalesce(p_role, target.role)));
end $$;

-- Usage metering for plan limits (reports and official-data syncs per calendar month).
create or replace function public.consume_usage(p_organization_id uuid, p_metric text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  limit_value integer;
  used integer;
  month date := date_trunc('month', now())::date;
begin
  if not public.org_is_operational(p_organization_id) then return false; end if;
  select case p_metric when 'reports' then p.monthly_reports when 'official_syncs' then p.monthly_official_syncs end
    into limit_value from public.organizations o join public.plans p on p.code = o.plan_code where o.id = p_organization_id;
  if limit_value is null then return false; end if;
  insert into public.usage_counters (organization_id, period, metric, count) values (p_organization_id, month, p_metric, 0)
  on conflict do nothing;
  update public.usage_counters set count = count + 1
  where organization_id = p_organization_id and period = month and metric = p_metric and count < limit_value
  returning count into used;
  return used is not null;
end $$;

create or replace function public.organization_usage(p_organization_id uuid)
returns table (plan_code text, plan_name text, max_properties integer, properties_used bigint, max_members integer, members_used bigint,
  monthly_reports integer, reports_used integer, monthly_official_syncs integer, official_syncs_used integer, billing_status text, trial_ends_at timestamptz, current_period_end timestamptz)
language sql stable security definer set search_path = '' as $$
  select p.code, p.name, p.max_properties, (select count(*) from public.properties where organization_id = o.id),
    p.max_members, (select count(*) from public.organization_members where organization_id = o.id),
    p.monthly_reports, coalesce((select count from public.usage_counters where organization_id = o.id and period = date_trunc('month', now())::date and metric = 'reports'), 0),
    p.monthly_official_syncs, coalesce((select count from public.usage_counters where organization_id = o.id and period = date_trunc('month', now())::date and metric = 'official_syncs'), 0),
    o.billing_status, o.trial_ends_at, o.current_period_end
  from public.organizations o join public.plans p on p.code = o.plan_code
  where o.id = p_organization_id and (public.has_org_role(o.id) or public.is_platform_admin())
$$;

-- Property limit per plan.
create or replace function private.enforce_property_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare limit_value integer; used integer;
begin
  select p.max_properties into limit_value from public.organizations o join public.plans p on p.code = o.plan_code where o.id = new.organization_id;
  select count(*) into used from public.properties where organization_id = new.organization_id;
  if used >= coalesce(limit_value, 0) then raise exception 'plan_property_limit' using errcode = '42501', hint = 'Mejora el plan para publicar más inmuebles.'; end if;
  return new;
end $$;
drop trigger if exists properties_enforce_plan_limit on public.properties;
create trigger properties_enforce_plan_limit before insert on public.properties for each row execute function private.enforce_property_limit();

-- ---------------------------------------------------------------------------
-- 6. Platform governance RPCs (super admin only)
-- ---------------------------------------------------------------------------
create or replace function private.require_platform_admin() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_platform_admin() then raise exception 'platform_admin_required' using errcode = '42501'; end if;
end $$;

drop function if exists public.admin_list_organizations();
create function public.admin_list_organizations()
returns table (organization_id uuid, name text, slug text, owner_email text, billing_status text, suspended_reason text, plan_code text,
  property_count bigint, member_count bigint, last_sign_in_at timestamptz, created_at timestamptz, deletion_scheduled_at timestamptz, owner_blocked boolean, is_default boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_platform_admin();
  return query
  select o.id, o.name, o.slug, o.owner_email, o.billing_status, o.suspended_reason, o.plan_code,
    (select count(*) from public.properties p where p.organization_id = o.id),
    (select count(*) from public.organization_members m where m.organization_id = o.id),
    (select max(u.last_sign_in_at) from public.organization_members m join auth.users u on u.id = m.user_id where m.organization_id = o.id),
    o.created_at, o.deletion_scheduled_at,
    exists (select 1 from public.blocked_emails b where b.email = o.owner_email),
    o.is_default
  from public.organizations o order by o.created_at;
end $$;

create or replace function public.admin_set_organization_status(p_organization_id uuid, p_status text, p_reason text default null, p_block_owner_email boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
declare org public.organizations;
begin
  perform private.require_platform_admin();
  if p_status not in ('active', 'past_due', 'suspended', 'canceled') then raise exception 'invalid_status' using errcode = '22023'; end if;
  select * into org from public.organizations where id = p_organization_id for update;
  if not found then raise exception 'organization_not_found' using errcode = 'P0002'; end if;
  if org.is_default and p_status in ('suspended', 'canceled') then raise exception 'default_organization_protected' using errcode = '42501'; end if;
  update public.organizations set billing_status = p_status,
    suspended_reason = case when p_status = 'active' then null else coalesce(p_reason, suspended_reason) end,
    suspended_at = case when p_status in ('suspended', 'canceled') then now() when p_status = 'active' then null else suspended_at end,
    updated_at = now()
  where id = p_organization_id;
  if p_block_owner_email and org.owner_email is not null then
    insert into public.blocked_emails (email, reason, blocked_by) values (org.owner_email, coalesce(p_reason, 'Suspensión de la organización'), (select auth.uid()))
    on conflict (email) do update set reason = excluded.reason;
  end if;
  if p_status = 'active' and org.owner_email is not null then delete from public.blocked_emails where email = org.owner_email; end if;
  perform private.audit(p_organization_id, 'organization.status.' || p_status, jsonb_build_object('reason', p_reason, 'owner_email_blocked', p_block_owner_email, 'previous', org.billing_status));
end $$;

create or replace function public.admin_block_email(p_email text, p_reason text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare mail text := lower(btrim(p_email));
begin
  perform private.require_platform_admin();
  if mail = public.current_email() then raise exception 'cannot_block_self' using errcode = '42501'; end if;
  insert into public.blocked_emails (email, reason, blocked_by) values (mail, p_reason, (select auth.uid()))
  on conflict (email) do update set reason = excluded.reason;
  perform private.audit((select id from public.organizations where owner_email = mail limit 1), 'email.blocked', jsonb_build_object('email', mail, 'reason', p_reason));
end $$;

create or replace function public.admin_unblock_email(p_email text)
returns void language plpgsql security definer set search_path = '' as $$
declare mail text := lower(btrim(p_email));
begin
  perform private.require_platform_admin();
  delete from public.blocked_emails where email = mail;
  perform private.audit((select id from public.organizations where owner_email = mail limit 1), 'email.unblocked', jsonb_build_object('email', mail));
end $$;

create or replace function public.admin_schedule_organization_deletion(p_organization_id uuid, p_confirm_slug text)
returns timestamptz language plpgsql security definer set search_path = '' as $$
declare org public.organizations; due timestamptz := now() + interval '30 days';
begin
  perform private.require_platform_admin();
  select * into org from public.organizations where id = p_organization_id for update;
  if not found then raise exception 'organization_not_found' using errcode = 'P0002'; end if;
  if org.slug <> p_confirm_slug then raise exception 'slug_mismatch' using errcode = '22023'; end if;
  if org.is_default then raise exception 'default_organization_protected' using errcode = '42501'; end if;
  update public.organizations set deletion_scheduled_at = due, billing_status = 'canceled', suspended_at = now(),
    suspended_reason = coalesce(suspended_reason, 'Eliminación programada'), updated_at = now() where id = p_organization_id;
  perform private.audit(p_organization_id, 'organization.deletion_scheduled', jsonb_build_object('due', due, 'owner_email', org.owner_email));
  return due;
end $$;

create or replace function public.admin_cancel_organization_deletion(p_organization_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_platform_admin();
  update public.organizations set deletion_scheduled_at = null, billing_status = 'suspended', suspended_reason = 'Eliminación cancelada: pendiente de reactivar', updated_at = now()
  where id = p_organization_id;
  if not found then raise exception 'organization_not_found' using errcode = 'P0002'; end if;
  perform private.audit(p_organization_id, 'organization.deletion_canceled', '{}');
end $$;

-- Atomic delete: audit snapshot, every dependent row (cascades) and the organization.
-- Returns the Storage object paths the caller must remove (files under "<org_id>/" plus
-- legacy files referenced by the organization's properties and brand settings).
create or replace function public.admin_delete_organization_cascade(p_organization_id uuid, p_confirm_slug text)
returns text[] language plpgsql security definer set search_path = '' as $$
declare
  org public.organizations;
  paths text[];
  marker constant text := '/storage/v1/object/public/property-images/';
begin
  perform private.require_platform_admin();
  select * into org from public.organizations where id = p_organization_id for update;
  if not found then raise exception 'organization_not_found' using errcode = 'P0002'; end if;
  if org.slug <> p_confirm_slug then raise exception 'slug_mismatch' using errcode = '22023'; end if;
  if org.is_default then raise exception 'default_organization_protected' using errcode = '42501'; end if;

  with referenced as (
    select split_part(url, marker, 2) as path from public.properties p, unnest(coalesce(p.images, '{}')) url where p.organization_id = org.id and url like '%' || marker || '%'
    union select split_part(t ->> 'url', marker, 2) from public.properties p, jsonb_array_elements(p.audio_tours || p.video_presentations) t where p.organization_id = org.id and t ->> 'url' like '%' || marker || '%'
    union select split_part(v, marker, 2) from public.site_settings s, jsonb_each_text(s.data) e(k, v) where s.organization_id = org.id and v like '%' || marker || '%'
    union select split_part(org.branding_config ->> 'logo_url', marker, 2) where org.branding_config ->> 'logo_url' like '%' || marker || '%'
    union select o.name from storage.objects o where o.bucket_id = 'property-images' and o.name like org.id::text || '/%'
  )
  select coalesce(array_agg(distinct path) filter (where path <> ''), '{}') into paths from referenced;

  insert into public.audit_logs (organization_id, organization_slug, actor_user_id, actor_email, action, details)
  values (org.id, org.slug, (select auth.uid()), public.current_email(), 'organization.deleted', jsonb_build_object(
    'name', org.name, 'owner_email', org.owner_email, 'billing_status', org.billing_status,
    'properties', (select count(*) from public.properties where organization_id = org.id),
    'members', (select count(*) from public.organization_members where organization_id = org.id),
    'storage_objects', coalesce(array_length(paths, 1), 0)));

  delete from public.organizations where id = org.id; -- cascades to members, invitations, properties and every child table
  return paths;
end $$;

-- Billing webhook (service role only): applies a verified payment-provider event.
create or replace function public.billing_apply_event(p_provider text, p_external_id text, p_organization_id uuid, p_event_type text, p_status text, p_amount_cop bigint, p_payload jsonb)
returns text language plpgsql security definer set search_path = '' as $$
declare inserted integer;
begin
  insert into public.billing_events (provider, external_id, organization_id, event_type, status, amount_cop, payload)
  values (p_provider, p_external_id, p_organization_id, p_event_type, p_status, p_amount_cop, coalesce(p_payload, '{}'))
  on conflict (provider, external_id) do nothing;
  get diagnostics inserted = row_count;
  if inserted = 0 then return 'duplicate'; end if;
  if p_organization_id is null then return 'unmatched'; end if;
  if p_status = 'APPROVED' then
    update public.organizations set billing_status = 'active', suspended_reason = null, suspended_at = null,
      current_period_end = greatest(coalesce(current_period_end, now()), now()) + interval '1 month', updated_at = now()
    where id = p_organization_id and deletion_scheduled_at is null;
  elsif p_status in ('DECLINED', 'ERROR', 'VOIDED') then
    update public.organizations set billing_status = 'past_due', suspended_reason = 'El último pago fue rechazado', updated_at = now()
    where id = p_organization_id and billing_status = 'active';
  end if;
  insert into public.audit_logs (organization_id, organization_slug, action, details)
  values (p_organization_id, (select slug from public.organizations where id = p_organization_id), 'billing.' || lower(coalesce(p_status, 'event')),
    jsonb_build_object('provider', p_provider, 'external_id', p_external_id, 'amount_cop', p_amount_cop));
  return 'applied';
end $$;

-- Daily housekeeping (call from a scheduler with the service role): expired trials and
-- unpaid periods move to past_due, then to suspended after 7 days of grace.
create or replace function public.billing_daily_maintenance()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare to_past_due integer; to_suspended integer;
begin
  update public.organizations set billing_status = 'past_due', suspended_reason = 'Periodo de prueba o pago vencido', updated_at = now()
  where billing_status = 'active' and not is_default and deletion_scheduled_at is null
    and coalesce(current_period_end, trial_ends_at) < now();
  get diagnostics to_past_due = row_count;
  update public.organizations set billing_status = 'suspended', suspended_at = now(), suspended_reason = 'Pago vencido por más de 7 días', updated_at = now()
  where billing_status = 'past_due' and not is_default and deletion_scheduled_at is null
    and coalesce(current_period_end, trial_ends_at) < now() - interval '7 days';
  get diagnostics to_suspended = row_count;
  return jsonb_build_object('past_due', to_past_due, 'suspended', to_suspended);
end $$;

-- ---------------------------------------------------------------------------
-- 7. Policies for the platform tables
-- ---------------------------------------------------------------------------
drop policy if exists "Plans are public" on public.plans;
create policy "Plans are public" on public.plans for select to anon, authenticated using (true);

drop policy if exists "Members read their organizations" on public.organizations;
create policy "Members read their organizations" on public.organizations for select to authenticated
  using (public.is_platform_admin() or id in (select organization_id from public.organization_members where user_id = (select auth.uid())));
drop policy if exists "Owners and admins edit their organization" on public.organizations;
create policy "Owners and admins edit their organization" on public.organizations for update to authenticated
  using (public.has_org_role(id, array['owner', 'admin'])) with check (public.has_org_role(id, array['owner', 'admin']));

-- Billing, plan and ownership columns can only change through the governance RPCs.
revoke update on public.organizations from authenticated;
grant update (name, whatsapp_phone, theme_config, branding_config, updated_at) on public.organizations to authenticated;

drop policy if exists "Members read their team" on public.organization_members;
create policy "Members read their team" on public.organization_members for select to authenticated
  using (user_id = (select auth.uid()) or public.has_org_role(organization_id) or public.is_platform_admin());

drop policy if exists "Owners and admins read invitations" on public.organization_invitations;
create policy "Owners and admins read invitations" on public.organization_invitations for select to authenticated
  using (public.has_org_role(organization_id, array['owner', 'admin']) or email = public.current_email());
drop policy if exists "Owners and admins revoke invitations" on public.organization_invitations;
create policy "Owners and admins revoke invitations" on public.organization_invitations for delete to authenticated
  using (public.has_org_role(organization_id, array['owner', 'admin']));

drop policy if exists "Platform admins read blocked emails" on public.blocked_emails;
create policy "Platform admins read blocked emails" on public.blocked_emails for select to authenticated using (public.is_platform_admin());

drop policy if exists "Platform admins read platform admins" on public.platform_admins;
create policy "Platform admins read platform admins" on public.platform_admins for select to authenticated
  using (user_id = (select auth.uid()) or public.is_platform_admin());

drop policy if exists "Audit visible to platform admins and owners" on public.audit_logs;
create policy "Audit visible to platform admins and owners" on public.audit_logs for select to authenticated
  using (public.is_platform_admin() or (organization_id is not null and public.has_org_role(organization_id, array['owner', 'admin'])));

drop policy if exists "Members read usage" on public.usage_counters;
create policy "Members read usage" on public.usage_counters for select to authenticated using (public.has_org_role(organization_id) or public.is_platform_admin());

drop policy if exists "Platform admins read billing events" on public.billing_events;
create policy "Platform admins read billing events" on public.billing_events for select to authenticated using (public.is_platform_admin());

-- admin_users is kept only for backwards compatibility; nobody needs to read it now.
drop policy if exists "Admins can see their own allow-list entry" on public.admin_users;
create policy "Admins can see their own allow-list entry" on public.admin_users for select to authenticated using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- 8. Tenant data policies (replace every admin_users-based policy)
-- ---------------------------------------------------------------------------
-- properties
drop policy if exists "Admins can add properties" on public.properties;
drop policy if exists "Admins can delete properties" on public.properties;
drop policy if exists "Admins can edit properties" on public.properties;
drop policy if exists "Authenticated users can read published properties; admins can r" on public.properties;
drop policy if exists "Public can read published properties" on public.properties;
drop policy if exists "Published properties of active organizations are public" on public.properties;
drop policy if exists "Members read their organization properties" on public.properties;
drop policy if exists "Members add properties" on public.properties;
drop policy if exists "Members edit properties" on public.properties;
drop policy if exists "Owners and admins delete properties" on public.properties;
create policy "Published properties of active organizations are public" on public.properties for select to anon, authenticated
  using (is_published and public.org_is_public(organization_id));
create policy "Members read their organization properties" on public.properties for select to authenticated
  using (organization_id in (select public.my_active_organization_ids()) or public.is_platform_admin());
create policy "Members add properties" on public.properties for insert to authenticated
  with check (public.has_org_role(organization_id));
create policy "Members edit properties" on public.properties for update to authenticated
  using (public.has_org_role(organization_id)) with check (public.has_org_role(organization_id));
create policy "Owners and admins delete properties" on public.properties for delete to authenticated
  using (public.has_org_role(organization_id, array['owner', 'admin']));

-- property_official_data
drop policy if exists "property_official_data_admin_write" on public.property_official_data;
drop policy if exists "property_official_data_public_read" on public.property_official_data;
drop policy if exists "Official data public read" on public.property_official_data;
drop policy if exists "Official data member write" on public.property_official_data;
create policy "Official data public read" on public.property_official_data for select to anon, authenticated
  using (exists (select 1 from public.properties p where p.id = property_id and p.is_published and public.org_is_public(p.organization_id))
    or public.has_org_role(organization_id));
create policy "Official data member write" on public.property_official_data for all to authenticated
  using (public.has_org_role(organization_id)) with check (public.has_org_role(organization_id));

-- property_geo_analytics
drop policy if exists "property_geo_analytics_admin_delete" on public.property_geo_analytics;
drop policy if exists "property_geo_analytics_admin_insert" on public.property_geo_analytics;
drop policy if exists "property_geo_analytics_admin_update" on public.property_geo_analytics;
drop policy if exists "property_geo_analytics_public_read" on public.property_geo_analytics;
drop policy if exists "Geo analytics public read" on public.property_geo_analytics;
drop policy if exists "Geo analytics member write" on public.property_geo_analytics;
create policy "Geo analytics public read" on public.property_geo_analytics for select to anon, authenticated
  using (exists (select 1 from public.properties p where p.id = property_id and p.is_published and public.org_is_public(p.organization_id))
    or public.has_org_role(organization_id));
create policy "Geo analytics member write" on public.property_geo_analytics for all to authenticated
  using (public.has_org_role(organization_id)) with check (public.has_org_role(organization_id));

-- property_valuations
drop policy if exists "Admins can read valuations" on public.property_valuations;
drop policy if exists "Admins can save valuations" on public.property_valuations;
drop policy if exists "Members read valuations" on public.property_valuations;
drop policy if exists "Members save valuations" on public.property_valuations;
create policy "Members read valuations" on public.property_valuations for select to authenticated using (public.has_org_role(organization_id));
create policy "Members save valuations" on public.property_valuations for insert to authenticated
  with check (evaluator_user_id = (select auth.uid()) and public.has_org_role(organization_id));

-- properties_geoai_metrics
drop policy if exists "Admins can read GeoAI metrics" on public.properties_geoai_metrics;
drop policy if exists "Members read GeoAI metrics" on public.properties_geoai_metrics;
create policy "Members read GeoAI metrics" on public.properties_geoai_metrics for select to authenticated using (public.has_org_role(organization_id));

-- leads (personal data: only the organization that owns the property)
drop policy if exists "Admins can read leads" on public.leads;
drop policy if exists "Public can submit a lead" on public.leads;
drop policy if exists "Members read leads" on public.leads;
drop policy if exists "Owners and admins delete leads" on public.leads;
create policy "Public can submit a lead" on public.leads for insert to anon, authenticated
  with check (length(btrim(name)) between 2 and 100
    and length(regexp_replace(phone_number, '[^0-9]', '', 'g')) between 7 and 15
    and lead_type in ('property_inquiry', 'sell_property', 'rent_property')
    and consent_accepted and length(details) <= 2000
    and public.org_is_public(organization_id));
create policy "Members read leads" on public.leads for select to authenticated using (public.has_org_role(organization_id));
create policy "Owners and admins delete leads" on public.leads for delete to authenticated using (public.has_org_role(organization_id, array['owner', 'admin']));

-- site_settings
drop policy if exists "Admins can add brand settings" on public.site_settings;
drop policy if exists "Admins can edit brand settings" on public.site_settings;
drop policy if exists "Brand settings are public" on public.site_settings;
drop policy if exists "Brand settings of active organizations are public" on public.site_settings;
drop policy if exists "Owners and admins write brand settings" on public.site_settings;
drop policy if exists "Owners and admins update brand settings" on public.site_settings;
create policy "Brand settings of active organizations are public" on public.site_settings for select to anon, authenticated
  using (public.org_is_public(organization_id) or public.has_org_role(organization_id));
create policy "Owners and admins write brand settings" on public.site_settings for insert to authenticated
  with check (public.has_org_role(organization_id, array['owner', 'admin']));
create policy "Owners and admins update brand settings" on public.site_settings for update to authenticated
  using (public.has_org_role(organization_id, array['owner', 'admin'])) with check (public.has_org_role(organization_id, array['owner', 'admin']));

-- Shared catalogs: property types, OSM caches and market comparables stay global.
-- Any active member may add types or refresh caches; only platform admins edit or delete them.
drop policy if exists "Admins can add property types" on public.property_types;
drop policy if exists "Admins can delete property types" on public.property_types;
drop policy if exists "Admins can edit property types" on public.property_types;
drop policy if exists "Members add property types" on public.property_types;
drop policy if exists "Platform admins edit property types" on public.property_types;
drop policy if exists "Platform admins delete property types" on public.property_types;
create policy "Members add property types" on public.property_types for insert to authenticated
  with check (exists (select 1 from public.my_active_organization_ids()) or public.is_platform_admin());
create policy "Platform admins edit property types" on public.property_types for update to authenticated using (public.is_platform_admin()) with check (public.is_platform_admin());
create policy "Platform admins delete property types" on public.property_types for delete to authenticated using (public.is_platform_admin());

drop policy if exists "Admins can manage spatial areas" on public.spatial_areas;
drop policy if exists "Members maintain spatial areas" on public.spatial_areas;
create policy "Members maintain spatial areas" on public.spatial_areas for all to authenticated
  using (exists (select 1 from public.my_active_organization_ids()) or public.is_platform_admin())
  with check (exists (select 1 from public.my_active_organization_ids()) or public.is_platform_admin());

drop policy if exists "Admins can manage spatial POIs" on public.spatial_pois;
drop policy if exists "Members maintain spatial POIs" on public.spatial_pois;
create policy "Members maintain spatial POIs" on public.spatial_pois for all to authenticated
  using (exists (select 1 from public.my_active_organization_ids()) or public.is_platform_admin())
  with check (exists (select 1 from public.my_active_organization_ids()) or public.is_platform_admin());

-- ---------------------------------------------------------------------------
-- 9. Storage: files live under "<organization_id>/..." (legacy paths stay editable by the
--    default organization). Reads stay public: the bucket serves listing photos.
-- ---------------------------------------------------------------------------
create or replace function public.can_write_storage_object(p_name text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare folder text := split_part(p_name, '/', 1);
begin
  if public.is_platform_admin() then return true; end if;
  if folder ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return public.has_org_role(folder::uuid);
  end if;
  -- Legacy layout (properties/…, brand/…, <property_id>/…) belongs to the default organization.
  return public.has_org_role((select id from public.organizations where is_default));
end $$;

drop policy if exists "Admins can remove property media" on storage.objects;
drop policy if exists "Admins can replace property media" on storage.objects;
drop policy if exists "Admins can upload property media" on storage.objects;
drop policy if exists "Members upload organization media" on storage.objects;
drop policy if exists "Members replace organization media" on storage.objects;
drop policy if exists "Members remove organization media" on storage.objects;
create policy "Members upload organization media" on storage.objects for insert to authenticated
  with check (bucket_id = 'property-images' and public.can_write_storage_object(name));
create policy "Members replace organization media" on storage.objects for update to authenticated
  using (bucket_id = 'property-images' and public.can_write_storage_object(name))
  with check (bucket_id = 'property-images' and public.can_write_storage_object(name));
create policy "Members remove organization media" on storage.objects for delete to authenticated
  using (bucket_id = 'property-images' and public.can_write_storage_object(name));

-- ---------------------------------------------------------------------------
-- 10. Hardening of existing functions
-- ---------------------------------------------------------------------------
-- Map search: scoped to one organization (the public site passes the tenant of its host).
drop function if exists public.get_properties_in_bounds_v2(text, integer);
create or replace function public.get_properties_in_bounds_v2(bounds_wkt text, limit_count integer default 500, p_organization_id uuid default null)
returns table (id bigint, title text, slug text, price numeric, type text, area numeric, bedrooms integer, bathrooms integer, location text, lat numeric, lng numeric, status text, image text)
language plpgsql stable set search_path = '' as $$
declare
  safe_limit integer := least(greatest(coalesce(limit_count, 500), 1), 500);
  search_bounds extensions.geography;
begin
  if bounds_wkt is null or length(bounds_wkt) > 2000 or bounds_wkt not ilike 'POLYGON((%' then
    raise exception 'Bounds must be a valid WKT polygon.' using errcode = '22023';
  end if;
  search_bounds := extensions.st_geogfromtext(bounds_wkt);
  return query
  select p.id::bigint, p.title, p.slug, p.price, p.type, p.area, p.bedrooms::integer, p.bathrooms::integer, p.location, p.lat, p.lng, p.status, p.images[1]
  from public.properties p
  where p.coordinates is not null and extensions.st_intersects(p.coordinates, search_bounds)
    and (p_organization_id is null or p.organization_id = p_organization_id)
  order by p.id desc limit safe_limit;
end $$;
grant execute on function public.get_properties_in_bounds_v2(text, integer, uuid) to anon, authenticated;

-- Featured property: one per organization, only its members.
create or replace function public.set_featured_property(target_id bigint)
returns void language plpgsql set search_path = '' as $$
declare org uuid;
begin
  select organization_id into org from public.properties where id = target_id;
  if org is null then raise exception 'No se encontró la propiedad solicitada.'; end if;
  if not public.has_org_role(org) then raise exception 'Solo un administrador de la inmobiliaria puede destacar una propiedad.' using errcode = '42501'; end if;
  update public.properties set featured = false, updated_at = now() where organization_id = org and featured and id <> target_id;
  update public.properties set featured = true, updated_at = now() where id = target_id;
end $$;

-- Comparables: internal listings only from the caller's own organization (members) plus
-- the shared market data. Anonymous callers cannot run the AVM functions any more.
create or replace function public.get_unified_comparables(target_lat double precision, target_lng double precision, radius double precision, p_type text, p_area double precision)
returns table (id text, title text, price numeric, area_m2 numeric, price_per_m2 numeric, distance_meters numeric, stratum integer, rooms integer, bathrooms integer, similarity_score numeric, source_kind text, source_portal text, source_url text, location_precision text)
language plpgsql stable security definer set search_path = 'extensions', 'pg_catalog' as $$
declare origin extensions.geography(Point, 4326);
begin
  if (select auth.uid()) is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  if target_lat is null or target_lng is null or target_lat not between -90 and 90 or target_lng not between -180 and 180 or (target_lat = 0 and target_lng = 0)
     or radius is null or radius < 100 or radius > 15000 or p_type is null or btrim(p_type) = '' or p_area is null or p_area <= 0 then
    raise exception 'Ubicación, radio, tipo y área deben ser válidos.' using errcode = '22023';
  end if;
  origin := extensions.st_setsrid(extensions.st_makepoint(target_lng, target_lat), 4326)::extensions.geography;
  return query
  with candidates as (
    select p.id::text, p.title::text, p.price::numeric, p.area::numeric area_m2,
      round((p.price / nullif(p.area, 0))::numeric, 2) price_per_m2,
      extensions.st_distance(p.coordinates, origin)::numeric distance_meters, null::integer stratum,
      p.bedrooms::integer rooms, p.bathrooms::integer bathrooms, 'properties'::text source_kind,
      null::text source_portal, null::text source_url, 'stored'::text location_precision
    from public.properties p
    where p.organization_id in (select public.my_active_organization_ids())
      and p.is_published and lower(p.status) not like '%vendido%' and lower(p.type) = lower(p_type)
      and p.price > 0 and p.area > 0 and p.coordinates is not null
      and p.area between p_area * 0.8 and p_area * 1.2 and extensions.st_dwithin(p.coordinates, origin, radius)
    union all
    select m.id::text, m.title, m.price, m.area_m2, m.price_per_m2,
      extensions.st_distance(m.location, origin)::numeric, m.stratum, m.rooms, m.bathrooms,
      'market_comparables'::text, m.source_portal, m.source_url, m.location_precision
    from public.market_comparables m
    where lower(m.property_type) = lower(p_type) and m.area_m2 between p_area * 0.8 and p_area * 1.2
      and extensions.st_dwithin(m.location, origin, radius)
  )
  select c.id, c.title, c.price, c.area_m2, c.price_per_m2, c.distance_meters, c.stratum, c.rooms, c.bathrooms,
    round(greatest(0, 100 - abs(c.area_m2 - p_area) / p_area * 100 - least(25, c.distance_meters / radius * 25)), 2),
    c.source_kind, c.source_portal, c.source_url, c.location_precision
  from candidates c order by c.distance_meters asc limit 50;
end $$;

create or replace function public.get_avm_comparables(target_lat double precision, target_lng double precision, target_type text, target_area numeric, max_distance_meters integer default 1500, limit_count integer default 10, target_property_id bigint default null)
returns table (id bigint, title text, price numeric, area_m2 numeric, price_per_m2 numeric, distance_meters numeric, stratum integer, rooms integer, bathrooms integer, similarity_score numeric)
language plpgsql stable security definer set search_path = 'extensions', 'pg_catalog' as $$
declare origin extensions.geography(Point,4326); safe_radius integer := coalesce(max_distance_meters, 1500); safe_limit integer := coalesce(limit_count, 10);
begin
  if (select auth.uid()) is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  if target_lat is null or target_lng is null or target_lat not between -90 and 90 or target_lng not between -180 and 180 or (target_lat = 0 and target_lng = 0)
     or target_type is null or btrim(target_type) = '' or target_area is null or target_area <= 0 then
    raise exception 'A valid location, property type and area are required.' using errcode = '22023';
  end if;
  if safe_radius < 100 or safe_radius > 15000 or safe_limit < 1 or safe_limit > 25 then
    raise exception 'Radius must be 100-15000 m and limit_count must be 1-25.' using errcode = '22023';
  end if;
  origin := extensions.st_setsrid(extensions.st_makepoint(target_lng, target_lat), 4326)::extensions.geography;
  return query select p.id::bigint, p.title::text, p.price::numeric, p.area::numeric, round(p.price / nullif(p.area, 0), 2)::numeric,
    round(extensions.st_distance(p.coordinates, origin)::numeric, 1)::numeric, null::integer, p.bedrooms::integer, p.bathrooms::integer,
    round(greatest(0, 100 - abs(p.area - target_area) / target_area * 100 - least(25, extensions.st_distance(p.coordinates, origin)::numeric / safe_radius * 25)), 2)::numeric
  from public.properties p
  where p.organization_id in (select public.my_active_organization_ids())
    and p.is_published and lower(p.status) not like '%vendido%' and lower(p.type) = lower(target_type) and p.price > 0 and p.area > 0
    and p.coordinates is not null and p.area between target_area * 0.8 and target_area * 1.2
    and (target_property_id is null or p.id <> target_property_id) and extensions.st_dwithin(p.coordinates, origin, safe_radius)
  order by p.coordinates operator(extensions.<->) origin limit safe_limit;
end $$;

create or replace function public.refresh_property_geoai_metrics(target_property_id bigint)
returns void language plpgsql security definer set search_path = '' as $$
declare property_row record; score jsonb;
begin
  select id, lat, lng, organization_id into property_row from public.properties where id = target_property_id;
  if not found then raise exception 'Property not found.' using errcode = 'P0002'; end if;
  if not public.has_org_role(property_row.organization_id, array['owner', 'admin']) then
    raise exception 'Only organization owners or admins can refresh property metrics.' using errcode = '42501';
  end if;
  score := public.get_location_intelligence_score(property_row.lat::double precision, property_row.lng::double precision, 1500);
  insert into public.properties_geoai_metrics (property_id, organization_id, accessibility_score, commercial_density_score, infrastructure_growth_score, risk_score, opportunity_score, poi_counts, analysis_radius_m, confidence, model_version, calculated_at)
  values (target_property_id, property_row.organization_id, (score ->> 'accessibility_score')::numeric, (score ->> 'commercial_density_score')::numeric, (score ->> 'infrastructure_growth_score')::numeric,
    (score ->> 'risk_score')::numeric, (score ->> 'opportunity_score')::numeric, score -> 'poi_counts', 1500, score ->> 'confidence', score ->> 'model_version', now())
  on conflict (property_id) do update set accessibility_score = excluded.accessibility_score, commercial_density_score = excluded.commercial_density_score,
    infrastructure_growth_score = excluded.infrastructure_growth_score, risk_score = excluded.risk_score, opportunity_score = excluded.opportunity_score,
    poi_counts = excluded.poi_counts, analysis_radius_m = excluded.analysis_radius_m, confidence = excluded.confidence,
    model_version = excluded.model_version, calculated_at = excluded.calculated_at;
end $$;

-- Location scores read only the shared POI cache; they stay available to signed-in users.
revoke execute on function public.get_avm_comparables(double precision, double precision, text, numeric, integer, integer, bigint) from public, anon;
revoke execute on function public.get_unified_comparables(double precision, double precision, double precision, text, double precision) from public, anon;
revoke execute on function public.get_location_intelligence_heatmap(double precision, double precision, integer, integer) from public, anon;
revoke execute on function public.get_location_intelligence_score(double precision, double precision, integer) from public, anon;
revoke execute on function public.refresh_property_geoai_metrics(bigint) from public, anon;
grant execute on function public.get_avm_comparables(double precision, double precision, text, numeric, integer, integer, bigint) to authenticated;
grant execute on function public.get_unified_comparables(double precision, double precision, double precision, text, double precision) to authenticated;
grant execute on function public.get_location_intelligence_heatmap(double precision, double precision, integer, integer) to authenticated;
grant execute on function public.get_location_intelligence_score(double precision, double precision, integer) to authenticated;
grant execute on function public.refresh_property_geoai_metrics(bigint) to authenticated;

-- Trigger-only functions are not callable as RPCs.
revoke execute on function public.sync_property_category_id() from public, anon, authenticated;
revoke execute on function public.sync_property_coordinates() from public, anon, authenticated;

-- New RPC privileges: everything defaults to no access, then explicit grants.
do $$
declare f text;
begin
  foreach f in array array[
    'public.current_email()', 'public.is_platform_admin()', 'public.is_current_email_blocked()', 'public.org_is_operational(uuid)',
    'public.has_org_role(uuid, text[])', 'public.my_active_organization_ids()', 'public.my_organizations()', 'public.resolve_public_organization(text)',
    'public.org_is_public(uuid)', 'public.create_organization(text, text, text, text, jsonb)', 'public.update_organization_branding(uuid, jsonb)',
    'public.invite_organization_member(uuid, text, text)', 'public.accept_organization_invitation(uuid)', 'public.set_organization_member(uuid, uuid, text, boolean, boolean)',
    'public.consume_usage(uuid, text)', 'public.organization_usage(uuid)', 'public.admin_list_organizations()',
    'public.admin_set_organization_status(uuid, text, text, boolean)', 'public.admin_block_email(text, text)', 'public.admin_unblock_email(text)',
    'public.admin_schedule_organization_deletion(uuid, text)', 'public.admin_cancel_organization_deletion(uuid)',
    'public.admin_delete_organization_cascade(uuid, text)', 'public.billing_apply_event(text, text, uuid, text, text, bigint, jsonb)',
    'public.billing_daily_maintenance()'
  ] loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
  end loop;
end $$;

-- Public (anonymous) site: tenant resolution and policy helpers.
grant execute on function public.resolve_public_organization(text) to anon, authenticated;
grant execute on function public.org_is_public(uuid) to anon, authenticated;
grant execute on function public.org_is_operational(uuid) to anon, authenticated;
grant execute on function public.current_email() to anon, authenticated;
grant execute on function public.is_platform_admin() to anon, authenticated;
grant execute on function public.has_org_role(uuid, text[]) to anon, authenticated;
grant execute on function public.my_active_organization_ids() to anon, authenticated;
-- Signed-in users.
grant execute on function public.is_current_email_blocked() to authenticated;
grant execute on function public.my_organizations() to authenticated;
grant execute on function public.create_organization(text, text, text, text, jsonb) to authenticated;
grant execute on function public.update_organization_branding(uuid, jsonb) to authenticated;
grant execute on function public.invite_organization_member(uuid, text, text) to authenticated;
grant execute on function public.accept_organization_invitation(uuid) to authenticated;
grant execute on function public.set_organization_member(uuid, uuid, text, boolean, boolean) to authenticated;
grant execute on function public.consume_usage(uuid, text) to anon, authenticated;
grant execute on function public.organization_usage(uuid) to authenticated;
-- Governance (each function re-checks platform_admins).
grant execute on function public.admin_list_organizations() to authenticated;
grant execute on function public.admin_set_organization_status(uuid, text, text, boolean) to authenticated;
grant execute on function public.admin_block_email(text, text) to authenticated;
grant execute on function public.admin_unblock_email(text) to authenticated;
grant execute on function public.admin_schedule_organization_deletion(uuid, text) to authenticated;
grant execute on function public.admin_cancel_organization_deletion(uuid) to authenticated;
grant execute on function public.admin_delete_organization_cascade(uuid, text) to authenticated;
-- Server-only (payment webhook and daily job).
grant execute on function public.billing_apply_event(text, text, uuid, text, text, bigint, jsonb) to service_role;
grant execute on function public.billing_daily_maintenance() to service_role;

-- Policies call can_write_storage_object, so it lives in public with an explicit grant.
grant execute on function public.can_write_storage_object(text) to authenticated;

-- leads uses column-level INSERT grants; the public site sends the organization explicitly.
grant insert (organization_id) on public.leads to anon, authenticated;
-- The "Owners and admins delete leads" policy needs the matching privilege.
grant delete on public.leads to authenticated;

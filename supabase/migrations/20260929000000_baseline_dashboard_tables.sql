-- Baseline of the tables that were created from the Supabase dashboard before the
-- project kept migrations (exported from the live database on 2026-12-22).
-- Idempotent: on the existing project every statement is a no-op. It lets a fresh
-- environment (staging, a new client, local) be rebuilt from the migrations folder.

create extension if not exists postgis with schema extensions;
create schema if not exists private;

create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.property_types (
  id text primary key,
  label text not null unique,
  description text not null default '',
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.properties (
  id serial primary key,
  title text not null,
  slug text not null unique,
  description text,
  price numeric not null,
  location text not null,
  lat numeric not null,
  lng numeric not null,
  bedrooms integer default 0,
  bathrooms integer default 0,
  area numeric default 0,
  type text not null,
  status text default 'En Venta',
  images text[],
  features text[],
  created_at timestamptz default now(),
  category_id text not null references public.property_types(id) on update cascade on delete restrict,
  municipality text not null default '',
  "ubicación" text not null default '',
  categories text[] not null default '{}',
  payment text[] not null default '{}',
  featured boolean not null default false,
  is_published boolean not null default true,
  updated_at timestamptz not null default now(),
  coordinates extensions.geography(Point, 4326),
  cadastral_id varchar(50),
  deposits integer not null default 0,
  municipality_code varchar(5),
  chip varchar(40),
  national_cadastral_number varchar(30),
  real_estate_registration varchar(40),
  stratum smallint,
  cadastral_appraisal numeric(16,2),
  official_lot_area numeric(10,2),
  official_built_area numeric(10,2),
  property_code text,
  periodicity text not null default 'Único',
  garage_spaces integer not null default 0,
  audio_tours jsonb not null default '[]',
  video_presentations jsonb not null default '[]',
  dossier jsonb not null default '{}'
);

create table if not exists public.site_settings (
  id text primary key default 'brand',
  data jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.admin_users enable row level security;
alter table public.property_types enable row level security;
alter table public.properties enable row level security;
alter table public.site_settings enable row level security;

create index if not exists properties_category_id_idx on public.properties (category_id);
create index if not exists properties_coordinates_gist_idx on public.properties using gist (coordinates);
create index if not exists properties_avm_lookup_idx on public.properties (lower(type), is_published, price, area);

-- Category and coordinate helpers (exact live definitions).
create or replace function public.sync_property_category_id() returns trigger
language plpgsql set search_path = public as $$
declare resolved_category text;
begin
  select id into resolved_category from public.property_types where lower(label) = lower(new.type);
  if resolved_category is null then
    raise exception 'Tipo de inmueble no registrado: %', coalesce(new.type, '(vacío)');
  end if;
  new.category_id := resolved_category;
  return new;
end $$;

create or replace function public.sync_property_coordinates() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.lat is null or new.lng is null or new.lat not between -90 and 90 or new.lng not between -180 and 180 or (new.lat = 0 and new.lng = 0) then new.coordinates := null;
  else new.coordinates := extensions.st_setsrid(extensions.st_makepoint(new.lng::double precision, new.lat::double precision), 4326)::extensions.geography; end if;
  return new;
end $$;

do $$ begin
  if not exists (select 1 from pg_trigger where tgname = 'properties_sync_category_id') then
    create trigger properties_sync_category_id before insert or update of type on public.properties for each row execute function public.sync_property_category_id();
  end if;
  if not exists (select 1 from pg_trigger where tgname = 'properties_sync_coordinates') then
    create trigger properties_sync_coordinates before insert or update of lat, lng on public.properties for each row execute function public.sync_property_coordinates();
  end if;
end $$;

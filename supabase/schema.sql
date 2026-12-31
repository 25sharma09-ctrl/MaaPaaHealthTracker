-- Maa & Papa Health Tracker
-- Run in Supabase SQL Editor as project owner.
create extension if not exists pgcrypto;

create table if not exists public.people (
  id uuid primary key default gen_random_uuid(),
  display_name text not null check (display_name in ('Maa', 'Papa')),
  created_at timestamptz not null default now()
);

create table if not exists public.household_members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('admin', 'person')),
  person_id uuid unique references public.people(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint person_role_has_person check ((role = 'person' and person_id is not null) or (role = 'admin' and person_id is null))
);

create table if not exists public.daily_logs (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.people(id) on delete cascade,
  log_date date not null,
  exercise boolean not null default false,
  supplements boolean not null default false,
  methi_water boolean not null default false,
  adequate_water boolean not null default false,
  medication boolean not null default false,
  walk_breakfast boolean not null default false,
  walk_lunch boolean not null default false,
  walk_dinner boolean not null default false,
  healthy_eating boolean not null default false,
  foot_check boolean not null default false,
  notes text not null default '',
  updated_at timestamptz not null default now(),
  unique (person_id, log_date)
);

create table if not exists public.health_measurements (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.people(id) on delete cascade,
  measured_on date not null,
  glucose_mg_dl numeric(7,2),
  weight_kg numeric(6,2),
  systolic_bp integer,
  diastolic_bp integer,
  notes text,
  created_at timestamptz not null default now(),
  constraint bp_pair_together check ((systolic_bp is null and diastolic_bp is null) or (systolic_bp is not null and diastolic_bp is not null))
);

-- Security-definer helpers avoid recursive RLS checks on household_members.
create or replace function public.is_tracker_admin()
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.household_members where user_id = auth.uid() and role = 'admin'); $$;

create or replace function public.can_access_person(target_person uuid)
returns boolean language sql stable security definer set search_path = public
as $$ select public.is_tracker_admin() or exists (select 1 from public.household_members where user_id = auth.uid() and role = 'person' and person_id = target_person); $$;

alter table public.people enable row level security;
alter table public.household_members enable row level security;
alter table public.daily_logs enable row level security;
alter table public.health_measurements enable row level security;

drop policy if exists "members read people" on public.people;
create policy "members read people" on public.people for select to authenticated using (public.can_access_person(id) or public.is_tracker_admin());
drop policy if exists "admins manage people" on public.people;
create policy "admins manage people" on public.people for all to authenticated using (public.is_tracker_admin()) with check (public.is_tracker_admin());

drop policy if exists "users read own membership" on public.household_members;
create policy "users read own membership" on public.household_members for select to authenticated using (user_id = auth.uid() or public.is_tracker_admin());
drop policy if exists "admins manage memberships" on public.household_members;
create policy "admins manage memberships" on public.household_members for all to authenticated using (public.is_tracker_admin()) with check (public.is_tracker_admin());

drop policy if exists "read accessible daily logs" on public.daily_logs;
create policy "read accessible daily logs" on public.daily_logs for select to authenticated using (public.can_access_person(person_id));
drop policy if exists "insert accessible daily logs" on public.daily_logs;
create policy "insert accessible daily logs" on public.daily_logs for insert to authenticated with check (public.can_access_person(person_id));
drop policy if exists "update accessible daily logs" on public.daily_logs;
create policy "update accessible daily logs" on public.daily_logs for update to authenticated using (public.can_access_person(person_id)) with check (public.can_access_person(person_id));
drop policy if exists "delete accessible daily logs" on public.daily_logs;
create policy "delete accessible daily logs" on public.daily_logs for delete to authenticated using (public.can_access_person(person_id));

drop policy if exists "read accessible measurements" on public.health_measurements;
create policy "read accessible measurements" on public.health_measurements for select to authenticated using (public.can_access_person(person_id));
drop policy if exists "insert accessible measurements" on public.health_measurements;
create policy "insert accessible measurements" on public.health_measurements for insert to authenticated with check (public.can_access_person(person_id));
drop policy if exists "update accessible measurements" on public.health_measurements;
create policy "update accessible measurements" on public.health_measurements for update to authenticated using (public.can_access_person(person_id)) with check (public.can_access_person(person_id));
drop policy if exists "delete accessible measurements" on public.health_measurements;
create policy "delete accessible measurements" on public.health_measurements for delete to authenticated using (public.can_access_person(person_id));

-- Seed the two profiles. Safe to re-run.
insert into public.people (display_name) values ('Maa'), ('Papa') on conflict do nothing;

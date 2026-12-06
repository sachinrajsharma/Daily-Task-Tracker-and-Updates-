-- Tracker and Updates: core setup (people, access control, daily updates).
-- Run once in the Supabase SQL editor, before 02_tracker.sql. Safe to run again.
--
-- BEFORE RUNNING: replace admin@example.com below with the email you will sign in with as the first admin.
-- After that, the admin invites everyone else from the app (Settings > Team).

-- 1. Invite list. Only these emails can use the app. No policies: it is edited only through the invite_user function (02_tracker.sql) or this editor.
create table if not exists public.allowed_users (
  email text primary key,
  name  text not null,
  role  text not null check (role in ('manager','developer','qa','viewer'))
);
alter table public.allowed_users enable row level security;

insert into public.allowed_users (email, name, role) values
  ('admin@example.com', 'Admin', 'manager')          -- <-- change this email
on conflict (email) do update set name = excluded.name, role = excluded.role;

-- 2. People and daily updates.
create table if not exists public.profiles (
  id         uuid primary key references auth.users(id) on delete cascade,
  email      text not null,
  name       text not null,
  role       text not null check (role in ('manager','developer','qa','viewer')),
  created_at timestamptz not null default now()
);

create table if not exists public.daily_logs (
  id            uuid primary key default gen_random_uuid(),
  owner         uuid not null references public.profiles(id) on delete cascade,
  log_date      date not null,
  done_text     text not null default '',
  plan_text     text not null default '',
  blockers_text text not null default '',
  hours         numeric,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (owner, log_date)
);

-- 3. Who is the admin? (security definer so the policies below can call it safely)
create or replace function public.is_manager() returns boolean
language sql security definer stable set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'manager')
$$;

-- 4. Privacy rules (row level security).
alter table public.profiles   enable row level security;
alter table public.daily_logs enable row level security;

drop policy if exists profiles_select on public.profiles;
drop policy if exists profiles_update on public.profiles;
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_manager());
create policy profiles_update on public.profiles for update to authenticated
  using (public.is_manager()) with check (public.is_manager());

-- Daily updates are private to their author and the admin.
drop policy if exists logs_select on public.daily_logs;
drop policy if exists logs_insert on public.daily_logs;
drop policy if exists logs_update on public.daily_logs;
create policy logs_select on public.daily_logs for select to authenticated
  using (owner = auth.uid() or public.is_manager());
create policy logs_insert on public.daily_logs for insert to authenticated
  with check (owner = auth.uid());
create policy logs_update on public.daily_logs for update to authenticated
  using (owner = auth.uid()) with check (owner = auth.uid());

-- 5. First sign-in: the app calls this to create the person's profile from the invite list.
create or replace function public.claim_profile() returns public.profiles
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  em  text := lower(auth.jwt() ->> 'email');
  a   public.allowed_users;
  p   public.profiles;
begin
  if uid is null then return null; end if;
  select * into p from public.profiles where id = uid;
  if p.id is not null then return p; end if;
  select * into a from public.allowed_users where lower(email) = em;
  if a.email is null then return null; end if;
  insert into public.profiles (id, email, name, role) values (uid, em, a.name, a.role) returning * into p;
  return p;
end $$;
revoke all on function public.claim_profile() from public, anon;
grant execute on function public.claim_profile() to authenticated;

-- 6. API access. The privacy rules above still decide which rows a person can touch.
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.daily_logs to authenticated;
grant select, update                 on public.profiles   to authenticated;
grant execute on function public.is_manager()    to authenticated;
grant execute on function public.claim_profile() to authenticated;

-- 7. Create profiles for users added from the Supabase dashboard, now and in future.
insert into public.profiles (id, email, name, role)
select u.id, lower(u.email), a.name, a.role
from auth.users u
join public.allowed_users a on lower(a.email) = lower(u.email)
on conflict (id) do nothing;

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, name, role)
  select new.id, lower(new.email), a.name, a.role
  from public.allowed_users a where lower(a.email) = lower(new.email)
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Tracker and Updates: issues, projects, sprints, comments, work logs and history.
-- Run once in the Supabase SQL editor after 01_core.sql. Safe to run again.
-- Every column maps to a Jira CSV import column, so moving to Jira later is an export and an import.

-- 1. Roles: manager (= Jira admin), developer, qa, viewer (read only, e.g. a stakeholder).
alter table public.allowed_users drop constraint if exists allowed_users_role_check;
alter table public.allowed_users add  constraint allowed_users_role_check check (role in ('manager','developer','qa','viewer'));
alter table public.profiles      drop constraint if exists profiles_role_check;
alter table public.profiles      add  constraint profiles_role_check      check (role in ('manager','developer','qa','viewer'));

-- 2. Small helpers used by the rules below.
create or replace function public.my_role() returns text
language sql security definer stable set search_path = public as $$
  select role from public.profiles where id = auth.uid()
$$;
create or replace function public.is_member() returns boolean
language sql security definer stable set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid())
$$;
create or replace function public.can_write() returns boolean
language sql security definer stable set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role <> 'viewer')
$$;

-- 3. Tables.
create table if not exists public.projects (
  id               uuid primary key default gen_random_uuid(),
  key              text not null unique check (key ~ '^[A-Z][A-Z0-9]{1,5}$'),
  name             text not null,
  description      text not null default '',
  lead             uuid references public.profiles(id) on delete set null,
  default_assignee uuid references public.profiles(id) on delete set null,
  components       text[] not null default '{}',
  color            text not null default '#3949ab',
  rag              text not null default 'green' check (rag in ('green','amber','red')),
  rag_note         text not null default '',
  qa_gate          boolean not null default true,   -- only QA/admin may move an issue to Done
  next_number      int  not null default 1,
  archived         boolean not null default false,
  created_at       timestamptz not null default now()
);

create table if not exists public.sprints (
  id         uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  name       text not null,
  goal       text not null default '',
  start_date date,
  end_date   date,
  state      text not null default 'future' check (state in ('future','active','closed')),
  started_at timestamptz,
  closed_at  timestamptz,
  created_at timestamptz not null default now()
);
create unique index if not exists one_active_sprint on public.sprints(project_id) where state = 'active';

create table if not exists public.issues (
  id                 uuid primary key default gen_random_uuid(),
  project_id         uuid not null references public.projects(id) on delete cascade,
  number             int  not null,
  key                text not null,
  type               text not null default 'task'   check (type in ('epic','story','task','bug','subtask','spike')),
  summary            text not null,
  description        text not null default '',
  status             text not null default 'todo'   check (status in ('todo','in_progress','in_review','in_testing','blocked','done')),
  priority           text not null default 'medium' check (priority in ('highest','high','medium','low','lowest')),
  assignee           uuid references public.profiles(id) on delete set null,
  reporter           uuid references public.profiles(id) on delete set null,
  parent_id          uuid references public.issues(id) on delete set null,   -- epic for story/task/bug, parent for sub-task
  sprint_id          uuid references public.sprints(id) on delete set null,
  story_points       numeric,
  original_estimate  numeric,            -- hours
  labels             text[] not null default '{}',
  components         text[] not null default '{}',
  due                date,
  flagged            boolean not null default false,
  blocked_reason     text not null default '',
  rank               double precision not null default 0,
  resolved_at        timestamptz,
  legacy_task_id     uuid unique,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  unique (project_id, number)
);
create index if not exists issues_project_idx  on public.issues(project_id);
create index if not exists issues_assignee_idx on public.issues(assignee);
create index if not exists issues_sprint_idx   on public.issues(sprint_id);
create index if not exists issues_parent_idx   on public.issues(parent_id);

create table if not exists public.issue_comments (
  id         uuid primary key default gen_random_uuid(),
  issue_id   uuid not null references public.issues(id) on delete cascade,
  author     uuid references public.profiles(id) on delete set null default auth.uid(),
  body       text not null,
  created_at timestamptz not null default now(),
  edited_at  timestamptz
);
create index if not exists comments_issue_idx on public.issue_comments(issue_id);

create table if not exists public.worklogs (
  id         uuid primary key default gen_random_uuid(),
  issue_id   uuid not null references public.issues(id) on delete cascade,
  author     uuid references public.profiles(id) on delete set null default auth.uid(),
  hours      numeric not null check (hours > 0 and hours <= 24),
  work_date  date not null default current_date,
  note       text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists worklogs_issue_idx on public.worklogs(issue_id);

create table if not exists public.issue_links (
  id         uuid primary key default gen_random_uuid(),
  from_issue uuid not null references public.issues(id) on delete cascade,
  to_issue   uuid not null references public.issues(id) on delete cascade,
  link_type  text not null default 'relates' check (link_type in ('blocks','relates','duplicates')),
  created_at timestamptz not null default now(),
  check (from_issue <> to_issue),
  unique (from_issue, to_issue, link_type)
);

create table if not exists public.issue_history (
  id        bigint generated always as identity primary key,
  issue_id  uuid not null references public.issues(id) on delete cascade,
  actor     uuid,
  field     text not null,
  old_value text,
  new_value text,
  at        timestamptz not null default now()
);
create index if not exists history_issue_idx on public.issue_history(issue_id);
create index if not exists history_at_idx    on public.issue_history(at);

-- 4. Triggers: issue keys (SKR-12), rank, resolved date, the QA gate, and the audit trail.
create or replace function public.issue_before_insert() returns trigger
language plpgsql security definer set search_path = public as $$
declare n int; k text;
begin
  update public.projects set next_number = next_number + 1 where id = new.project_id
    returning next_number - 1, key into n, k;
  if n is null then raise exception 'Unknown project'; end if;
  new.number := n; new.key := k || '-' || n;
  if new.rank = 0 then
    select coalesce(max(rank), 0) + 1000 into new.rank from public.issues where project_id = new.project_id;
  end if;
  if new.reporter is null then new.reporter := auth.uid(); end if;
  if new.status = 'done' and new.resolved_at is null then new.resolved_at := now(); end if;
  return new;
end $$;
drop trigger if exists issue_bi on public.issues;
create trigger issue_bi before insert on public.issues for each row execute function public.issue_before_insert();

create or replace function public.issue_before_update() returns trigger
language plpgsql security definer set search_path = public as $$
declare gate boolean;
begin
  new.updated_at := now();
  new.key := old.key; new.number := old.number; new.project_id := old.project_id;   -- never changes
  if new.status = 'done' and old.status is distinct from 'done' then
    select qa_gate into gate from public.projects where id = new.project_id;
    if gate and auth.uid() is not null and public.my_role() not in ('qa','manager') then
      raise exception 'Only QA or an admin can move an issue to Done. Move it to In Testing instead.';
    end if;
    new.resolved_at := now();
  elsif new.status <> 'done' then
    new.resolved_at := null;
  end if;
  return new;
end $$;
drop trigger if exists issue_bu on public.issues;
create trigger issue_bu before update on public.issues for each row execute function public.issue_before_update();

create or replace function public.issue_audit() returns trigger
language plpgsql security definer set search_path = public as $$
declare o jsonb; n jsonb; f text;
begin
  if tg_op = 'INSERT' then
    insert into public.issue_history(issue_id, actor, field, new_value) values (new.id, auth.uid(), 'created', new.key);
    return new;
  end if;
  o := to_jsonb(old); n := to_jsonb(new);
  foreach f in array array['status','assignee','priority','type','sprint_id','parent_id','story_points','original_estimate','due','summary','flagged'] loop
    if o->>f is distinct from n->>f then
      insert into public.issue_history(issue_id, actor, field, old_value, new_value) values (new.id, auth.uid(), f, o->>f, n->>f);
    end if;
  end loop;
  if old.description is distinct from new.description then
    insert into public.issue_history(issue_id, actor, field) values (new.id, auth.uid(), 'description');
  end if;
  return new;
end $$;
drop trigger if exists issue_audit_t on public.issues;
create trigger issue_audit_t after insert or update on public.issues for each row execute function public.issue_audit();

-- 5. Privacy rules. Everyone on the team can read every project. Viewers cannot change anything.
alter table public.projects       enable row level security;
alter table public.sprints        enable row level security;
alter table public.issues         enable row level security;
alter table public.issue_comments enable row level security;
alter table public.worklogs       enable row level security;
alter table public.issue_links    enable row level security;
alter table public.issue_history  enable row level security;

drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated using (public.is_member());

drop policy if exists projects_select on public.projects;
drop policy if exists projects_write  on public.projects;
create policy projects_select on public.projects for select to authenticated using (public.is_member());
create policy projects_write  on public.projects for all    to authenticated using (public.is_manager()) with check (public.is_manager());

drop policy if exists sprints_select on public.sprints;
drop policy if exists sprints_write  on public.sprints;
create policy sprints_select on public.sprints for select to authenticated using (public.is_member());
create policy sprints_write  on public.sprints for all    to authenticated using (public.can_write()) with check (public.can_write());

drop policy if exists issues_select on public.issues;
drop policy if exists issues_insert on public.issues;
drop policy if exists issues_update on public.issues;
drop policy if exists issues_delete on public.issues;
create policy issues_select on public.issues for select to authenticated using (public.is_member());
create policy issues_insert on public.issues for insert to authenticated with check (public.can_write());
create policy issues_update on public.issues for update to authenticated using (public.can_write()) with check (public.can_write());
create policy issues_delete on public.issues for delete to authenticated using (public.is_manager());

drop policy if exists comments_select on public.issue_comments;
drop policy if exists comments_insert on public.issue_comments;
drop policy if exists comments_update on public.issue_comments;
drop policy if exists comments_delete on public.issue_comments;
create policy comments_select on public.issue_comments for select to authenticated using (public.is_member());
create policy comments_insert on public.issue_comments for insert to authenticated with check (public.can_write() and author = auth.uid());
create policy comments_update on public.issue_comments for update to authenticated using (author = auth.uid()) with check (author = auth.uid());
create policy comments_delete on public.issue_comments for delete to authenticated using (author = auth.uid() or public.is_manager());

drop policy if exists worklogs_select on public.worklogs;
drop policy if exists worklogs_insert on public.worklogs;
drop policy if exists worklogs_delete on public.worklogs;
create policy worklogs_select on public.worklogs for select to authenticated using (public.is_member());
create policy worklogs_insert on public.worklogs for insert to authenticated with check (public.can_write() and author = auth.uid());
create policy worklogs_delete on public.worklogs for delete to authenticated using (author = auth.uid() or public.is_manager());

drop policy if exists links_select on public.issue_links;
drop policy if exists links_write  on public.issue_links;
create policy links_select on public.issue_links for select to authenticated using (public.is_member());
create policy links_write  on public.issue_links for all    to authenticated using (public.can_write()) with check (public.can_write());

drop policy if exists history_select on public.issue_history;
create policy history_select on public.issue_history for select to authenticated using (public.is_member());   -- written only by triggers

-- Daily updates stay private to their author and the admin (see 01_core.sql).

-- 6. Team management without the SQL editor (manager only).
create or replace function public.invite_user(p_email text, p_name text, p_role text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_manager() then raise exception 'Only an admin can invite people'; end if;
  if p_role not in ('manager','developer','qa','viewer') then raise exception 'Unknown role'; end if;
  insert into public.allowed_users(email, name, role) values (lower(trim(p_email)), trim(p_name), p_role)
    on conflict (email) do update set name = excluded.name, role = excluded.role;
  update public.profiles set role = p_role, name = trim(p_name) where lower(email) = lower(trim(p_email));
end $$;
revoke all on function public.invite_user(text,text,text) from public, anon;
grant execute on function public.invite_user(text,text,text) to authenticated;

create or replace function public.team_invites() returns setof public.allowed_users
language sql security definer stable set search_path = public as $$
  select * from public.allowed_users where public.is_manager()
$$;
revoke all on function public.team_invites() from public, anon;
grant execute on function public.team_invites() to authenticated;

-- 7. Grants (the rules above still decide which rows a person can touch).
grant select, insert, update, delete on public.projects, public.sprints, public.issues, public.issue_comments,
  public.worklogs, public.issue_links to authenticated;
grant select on public.issue_history to authenticated;
grant execute on function public.my_role(), public.is_member(), public.can_write() to authenticated;

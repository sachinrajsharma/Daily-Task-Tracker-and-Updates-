-- Optional: bring over tasks from the earlier single-table version (public.tasks) into a General project.
-- Run after 02_tracker.sql. Does nothing if that table does not exist. Safe to run again.

insert into public.projects (key, name, description, lead)
select 'GEN', 'General', 'Tasks carried over from the first version', (select id from public.profiles where role = 'manager' order by created_at limit 1)
where to_regclass('public.tasks') is not null
on conflict (key) do nothing;

do $$
declare gid uuid; t record; new_id uuid;
begin
  select id into gid from public.projects where key = 'GEN';
  if gid is null or to_regclass('public.tasks') is null then return; end if;
  for t in execute 'select * from public.tasks tk where not exists (select 1 from public.issues i where i.legacy_task_id = tk.id) order by created_at' loop
    insert into public.issues (project_id, type, summary, description, status, priority, assignee, reporter, original_estimate, due, legacy_task_id, created_at)
    values (gid, 'task', t.title, t.notes,
      case t.status when 'doing' then 'in_progress' when 'review' then 'in_review' when 'done' then 'done' else 'todo' end,
      case t.priority when 'high' then 'high' when 'low' then 'low' else 'medium' end,
      t.owner, coalesce(t.created_by, t.owner), nullif(t.estimate, 0), t.due, t.id, t.created_at)
    returning id into new_id;
    if t.status = 'done' then
      update public.issues set resolved_at = coalesce(t.done_at, now()) where id = new_id;
    end if;
  end loop;
end $$;

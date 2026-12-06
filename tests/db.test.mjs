// Database rules, tested against a real Postgres engine (PGlite) with a small stand-in for Supabase's auth schema.
// Run with: npm test
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';

const sql = f => fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'supabase', f), 'utf8');
const db = new PGlite();
const q = (text, params) => db.query(text, params);
const id = {};   // user ids by name

/** Run fn as a signed-in user (row level security applies). */
async function as(user, fn) {
  await db.exec(`select set_config('request.jwt.claim.sub','${id[user]}',false);
                 select set_config('request.jwt.claim.email',(select email from auth.users where id='${id[user]}'),false);
                 set role authenticated;`);
  try { return await fn(); } finally { await db.exec('reset role'); }
}
const rejects = (fn, re) => assert.rejects(fn, re);
const addUser = async (name, email) => { id[name] = (await q('insert into auth.users(email) values($1) returning id', [email])).rows[0].id; };

let project;
before(async () => {
  // Minimal stand-in for what Supabase provides
  await db.exec(`
    create schema auth;
    create table auth.users(id uuid primary key default gen_random_uuid(), email text);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    create function auth.jwt() returns jsonb language sql stable as $$ select jsonb_build_object('email',current_setting('request.jwt.claim.email',true)) $$;
    create role authenticated; create role anon;
    grant usage on schema auth to authenticated; grant select on auth.users to authenticated;`);
  await db.exec(sql('01_core.sql'));
  await db.exec(sql('02_tracker.sql'));
  await addUser('admin', 'admin@example.com');          // the placeholder admin from 01_core.sql
  // invite two people, then they sign up
  await as('admin', async () => { await q(`select public.invite_user('dev@example.com','Dev','developer')`); await q(`select public.invite_user('qa@example.com','QA','qa')`); await q(`select public.invite_user('view@example.com','Viewer','viewer')`); });
  await addUser('dev', 'dev@example.com'); await addUser('qa', 'qa@example.com'); await addUser('viewer', 'view@example.com');
  await as('admin', async () => { project = (await q(`insert into public.projects(key,name) values('APP','App') returning id`)).rows[0].id; });
});

test('both migrations are safe to run twice', async () => {
  await db.exec(sql('01_core.sql').replace(/\('admin@example.com'[^\n]*\n/, "('admin@example.com', 'Admin', 'manager')\n"));
  await db.exec(sql('02_tracker.sql'));
});

test('the invited admin and people get profiles with the right roles', async () => {
  const r = (await q('select email, role from public.profiles order by email')).rows;
  assert.deepEqual(r.map(x => x.role), ['manager', 'developer', 'qa', 'viewer']);
});

test('issue keys count up per project and rank increases', async () => {
  const [a, b] = await as('dev', async () => [
    (await q(`insert into public.issues(project_id,summary,type) values($1,'First','story') returning key,rank,reporter`, [project])).rows[0],
    (await q(`insert into public.issues(project_id,summary) values($1,'Second') returning key,rank`, [project])).rows[0]]);
  assert.equal(a.key, 'APP-1'); assert.equal(b.key, 'APP-2');
  assert.ok(b.rank > a.rank);
  assert.equal(a.reporter, id.dev, 'reporter defaults to the creator');
});

test('QA gate: developers cannot move to Done, QA can, reopening clears the resolved date', async () => {
  const i = (await q(`select id from public.issues where key='APP-1'`)).rows[0].id;
  await rejects(() => as('dev', () => q(`update public.issues set status='done' where id=$1`, [i])), /Only QA/);
  await as('dev', () => q(`update public.issues set status='in_testing' where id=$1`, [i]));
  await as('qa', () => q(`update public.issues set status='done' where id=$1`, [i]));
  let r = (await q('select status, resolved_at from public.issues where id=$1', [i])).rows[0];
  assert.equal(r.status, 'done'); assert.ok(r.resolved_at);
  await as('qa', () => q(`update public.issues set status='in_progress' where id=$1`, [i]));
  r = (await q('select resolved_at from public.issues where id=$1', [i])).rows[0];
  assert.equal(r.resolved_at, null);
});

test('QA gate can be switched off per project', async () => {
  const i = (await q(`select id from public.issues where key='APP-2'`)).rows[0].id;
  await as('admin', () => q(`update public.projects set qa_gate=false where id=$1`, [project]));
  await as('dev', () => q(`update public.issues set status='done' where id=$1`, [i]));
  assert.equal((await q('select status from public.issues where id=$1', [i])).rows[0].status, 'done');
  await as('admin', () => q(`update public.projects set qa_gate=true where id=$1`, [project]));
  await as('qa', () => q(`update public.issues set status='todo' where id=$1`, [i]));
});

test('issue key and number cannot be rewritten', async () => {
  const i = (await q(`select id from public.issues where key='APP-1'`)).rows[0].id;
  await as('dev', () => q(`update public.issues set key='X-1', number=99 where id=$1`, [i]));
  assert.equal((await q('select key, number from public.issues where id=$1', [i])).rows[0].key, 'APP-1');
});

test('every change is written to history by the database', async () => {
  const i = (await q(`select id from public.issues where key='APP-1'`)).rows[0].id;
  await as('dev', () => q(`update public.issues set priority='high', story_points=5 where id=$1`, [i]));
  const fields = (await q('select field from public.issue_history where issue_id=$1', [i])).rows.map(r => r.field);
  for (const f of ['created', 'status', 'priority', 'story_points']) assert.ok(fields.includes(f), 'history has ' + f);
});

test('viewers can read everything but change nothing', async () => {
  const seen = await as('viewer', async () => (await q('select count(*)::int c from public.issues')).rows[0].c);
  assert.ok(seen >= 2);
  await rejects(() => as('viewer', () => q(`insert into public.issues(project_id,summary) values($1,'no')`, [project])), /row-level security/);
  const i = (await q(`select id from public.issues where key='APP-1'`)).rows[0].id;
  await as('viewer', () => q(`update public.issues set priority='low' where id=$1`, [i]));
  assert.equal((await q('select priority from public.issues where id=$1', [i])).rows[0].priority, 'high');
});

test('only admins delete issues, edit projects or invite people', async () => {
  const i = (await q(`insert into public.issues(project_id,summary) values($1,'temp') returning id`, [project])).rows[0].id;
  await as('dev', () => q('delete from public.issues where id=$1', [i]));
  assert.equal((await q('select count(*)::int c from public.issues where id=$1', [i])).rows[0].c, 1);
  await as('admin', () => q('delete from public.issues where id=$1', [i]));
  assert.equal((await q('select count(*)::int c from public.issues where id=$1', [i])).rows[0].c, 0);
  await as('dev', () => q(`update public.projects set name='Hacked' where id=$1`, [project]));
  assert.equal((await q('select name from public.projects where id=$1', [project])).rows[0].name, 'App');
  await rejects(() => as('dev', () => q(`select public.invite_user('x@example.com','X','manager')`)), /Only an admin/);
});

test('a project can have only one active sprint', async () => {
  await as('dev', () => q(`insert into public.sprints(project_id,name,state) values($1,'S1','active')`, [project]));
  await rejects(() => as('dev', () => q(`insert into public.sprints(project_id,name,state) values($1,'S2','active')`, [project])), /one_active_sprint/);
});

test('comments and work logs are tied to the signed-in person', async () => {
  const i = (await q(`select id from public.issues where key='APP-1'`)).rows[0].id;
  await rejects(() => as('dev', () => q(`insert into public.issue_comments(issue_id,author,body) values($1,$2,'spoof')`, [i, id.qa])));
  await as('dev', () => q(`insert into public.issue_comments(issue_id,body) values($1,'hello')`, [i]));
  assert.equal((await q('select author from public.issue_comments where issue_id=$1', [i])).rows[0].author, id.dev);
  await rejects(() => as('dev', () => q(`insert into public.worklogs(issue_id,hours) values($1,30)`, [i])));
  await as('dev', () => q(`insert into public.worklogs(issue_id,hours) values($1,2.5)`, [i]));
});

test('daily updates stay private to their author and the admin', async () => {
  await as('qa', () => q(`insert into public.daily_logs(owner,log_date,done_text) values($1,current_date,'x')`, [id.qa]));
  assert.equal(await as('dev', async () => (await q('select count(*)::int c from public.daily_logs')).rows[0].c), 0);
  assert.equal(await as('admin', async () => (await q('select count(*)::int c from public.daily_logs')).rows[0].c), 1);
});

test('upgrade script moves tasks from the earlier single-table version', async () => {
  await db.exec(`create table public.tasks(id uuid primary key default gen_random_uuid(), owner uuid, title text, notes text default '', priority text, estimate numeric default 0,
                 due date, status text, created_by uuid, created_at timestamptz default now(), done_at timestamptz);`);
  await q(`insert into public.tasks(owner,title,priority,estimate,status,created_at) values($1,'Old open','high',4,'doing','2026-01-01'),($1,'Old done','low',0,'done','2026-01-02')`, [id.dev]);
  await db.exec(sql('upgrade_from_dev_daily_tracker.sql'));
  await db.exec(sql('upgrade_from_dev_daily_tracker.sql'));   // twice: no duplicates
  const r = (await q(`select i.key, i.status, i.priority from public.issues i join public.projects p on p.id=i.project_id where p.key='GEN' order by number`)).rows;
  assert.deepEqual(r.map(x => x.key + ':' + x.status), ['GEN-1:in_progress', 'GEN-2:done']);
});

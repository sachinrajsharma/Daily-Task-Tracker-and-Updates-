// App logic, run in Node with a tiny stand-in for the browser. Uses the built-in sample workspace as data.
// Run with: npm test
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const toast = { hidden: true, textContent: '' };
const node = { hidden: true, textContent: '', innerHTML: '', contains: () => false, querySelector: () => null, matches: () => false, firstElementChild: null, dataset: {} };
const ctx = vm.createContext({
  console, Date, Math, JSON, URL, URLSearchParams, setTimeout, clearTimeout, crypto: globalThis.crypto,
  localStorage: { getItem: () => null, setItem() {} }, location: { hash: '', search: '', origin: 'http://localhost', pathname: '/' },
  document: { addEventListener() {}, querySelector: s => (s === '#toast' ? toast : node), querySelectorAll: () => [], activeElement: null,
    createElement: () => ({ click() {}, remove() {} }), body: { appendChild() {} }, documentElement: { dataset: {} } },
  window: {}, navigator: {}
});
const files = ['core', 'ui', 'views-work', 'views-insight', 'modals', 'demo'];
before(() => {
  for (const f of files) vm.runInContext(fs.readFileSync(path.join(root, 'js', f + '.js'), 'utf8'), ctx, { filename: f + '.js' });
  vm.runInContext("S.demo=true;buildDemo();S.me=S.people['u-alex'];S.role='manager';S.ready=true;", ctx);
});
// Results are copied to plain objects so they compare equal across the VM boundary.
const run = async code => { const v = await vm.runInContext(`(async()=>{${code}})()`, ctx); return v === undefined ? v : JSON.parse(JSON.stringify(v)); };
const as = (user, code) => run(`setDemoUser('${user}');${code}`);

test('developers cannot mark an issue Done when the QA gate is on', async () => {
  const r = await as('u-priya', `const i=issueByKey('WEB-10');const ok=await updateIssue(i.id,{status:'done'});return {ok,status:i.status}`);
  assert.deepEqual(r, { ok: false, status: 'in_testing' });
});

test('QA can mark Done; reopening clears the resolved date; history is recorded', async () => {
  const r = await as('u-sam', `const i=issueByKey('WEB-10');
    const a=await updateIssue(i.id,{status:'done'});const resolved=!!i.resolved_at;
    await updateIssue(i.id,{status:'in_testing'});
    return {a,resolved,cleared:i.resolved_at===null,hist:S.history[i.id].filter(h=>h.field==='status').length}`);
  assert.deepEqual(r, { a: true, resolved: true, cleared: true, hist: 2 });
});

test('viewers are read-only', async () => {
  const r = await as('u-taylor', `const i=issueByKey('WEB-8');const ok=await updateIssue(i.id,{priority:'low'});const c=await createIssue({project_id:'p-WEB',summary:'x'});return {ok,priority:i.priority,created:c}`);
  assert.deepEqual(r, { ok: false, priority: 'highest', created: null });
});

test('new issues get sequential keys; blank summaries are rejected', async () => {
  const r = await as('u-priya', `const n=projByKey('WEB').next_number;const a=await createIssue({project_id:'p-WEB',summary:'A'});const b=await createIssue({project_id:'p-WEB',summary:'B',type:'bug'});const c=await createIssue({project_id:'p-WEB',summary:'   '});return {a:a.key,b:b.key,n,c}`);
  assert.equal(r.a, 'WEB-' + r.n); assert.equal(r.b, 'WEB-' + (r.n + 1)); assert.equal(r.c, null);
});

test('only one sprint can run at a time; completing moves unfinished work', async () => {
  const r = await as('u-alex', `const s4=S.sprints.find(s=>s.name==='Sprint 4'&&s.project_id==='p-WEB');
    const refused=await startSprint(s4.id,{name:'Sprint 4',goal:'',start:todayStr(),end:todayStr()});
    const s3=activeSprint('p-WEB');const open=S.issues.filter(i=>i.sprint_id===s3.id&&!isDone(i)).length;
    await completeSprint(s3.id,s4.id);
    const moved=S.issues.filter(i=>i.sprint_id===s4.id).length;
    const started=await startSprint(s4.id,{name:'Sprint 4',goal:'g',start:todayStr(),end:ymd(addDays(new Date(),13))});
    return {refused,closed:s3.state,movedAtLeastOpen:moved>=open,started,active:activeSprint('p-WEB').id===s4.id}`);
  assert.deepEqual(r, { refused: false, closed: 'closed', movedAtLeastOpen: true, started: true, active: true });
});

test('every page renders without throwing', async () => {
  const views = ['vDashboard', 'vBoard', 'vBacklog', 'vEpics', 'vIssues', 'vReports', 'vStandup', 'vSettings'];
  for (const v of views) {
    const html = await run(`S.route={view:'x',proj:'WEB',issue:null};return ${v}()`);
    assert.ok(html.length > 150, v + ' rendered');
  }
});

test('user text is escaped everywhere it is shown', async () => {
  const html = await as('u-alex', `const i=await createIssue({project_id:'p-WEB',summary:'<img src=x onerror=alert(1)>',description:'<script>x</script>',labels:['<b>'],type:'task'});
    S.route={view:'board',proj:'WEB',issue:null};S.f.bscope='all';
    openIssue(i.key,true);return vBoard()+vBacklog()+vIssues()`);
  assert.ok(!/<img src=x/.test(html) && !/<script>x/.test(html));
  assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;'));
});

test('Jira CSV export has Jira column names and quotes awkward text correctly', async () => {
  const csv = await as('u-alex', `let out='';globalThis.download=(n,m,t)=>{out=t};
    const i=await createIssue({project_id:'p-WEB',summary:'Comma, "quote" and\\nnewline',description:'line1\\nline2',labels:['a','b'],type:'story',story_points:3});
    await exportCsv([i]);return out`);
  const rows = csv.replace(/^﻿/, '').split('\r\n');
  const head = rows[0].split(',');
  for (const col of ['Issue Type', 'Summary', 'Status', 'Priority', 'Assignee', 'Sprint', 'Epic Link', 'Story point estimate', 'Due Date', 'Labels', 'Component/s']) assert.ok(head.includes(col), 'column ' + col);
  assert.equal(head.filter(c => c === 'Labels').length, 2, 'one Labels column per label');
  assert.ok(csv.includes('"Comma, ""quote"" and\nnewline"'));
});

test('the weekly summary lists blocked work first and every project', async () => {
  const text = await as('u-alex', `return fridaySummary()`);
  assert.match(text, /NEEDS YOUR DECISION/);
  assert.match(text, /WEB PLATFORM|WEB PLATFORM —/i);
  assert.ok(text.indexOf('NEEDS YOUR DECISION') < text.indexOf('WEB PLATFORM'));
});

test('filters narrow by assignee, text and blocked state', async () => {
  const r = await as('u-alex', `resetFilters();const all=S.issues.filter(i=>i.project_id==='p-WEB').length;
    S.f.q='sign-up';const q=applyFilters(S.issues).length;resetFilters();
    S.f.flagged=true;const fl=applyFilters(S.issues).every(i=>i.flagged||i.status==='blocked');resetFilters();
    S.f.assignee='__none';const un=applyFilters(S.issues).every(i=>!i.assignee);resetFilters();
    return {narrowed:q>0&&q<all,fl,un}`);
  assert.deepEqual(r, { narrowed: true, fl: true, un: true });
});

test('burndown never reports more remaining than the scope', async () => {
  const r = await as('u-alex', `const s=S.sprints.find(s=>s.project_id==='p-API'&&s.state==='active');const b=burndown(s);
    return {total:b.total,max:Math.max(...b.actual.filter(v=>v!=null)),days:b.days.length}`);
  assert.ok(r.max <= r.total && r.days > 2);
});

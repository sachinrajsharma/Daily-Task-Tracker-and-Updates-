'use strict';
/* Dashboard (stakeholder view), Reports, Standup, Settings. */

const real=i=>i.type!=='epic';
const week0=()=>mondayOf(new Date());
const inLast=(v,days)=>v&&T(v)>Date.now()-days*864e5;

/* ---------- Dashboard ---------- */
function projStats(p){
  const all=S.issues.filter(i=>i.project_id===p.id&&real(i));
  const open=all.filter(i=>!isDone(i));
  const sp=activeSprint(p.id);
  const sprintIssues=sp?all.filter(i=>i.sprint_id===sp.id):[];
  const usePts=sprintIssues.some(i=>i.story_points!=null);
  const w=i=>usePts?(Number(i.story_points)||0):1;
  return {all,open,blocked:open.filter(i=>i.status==='blocked'||i.flagged),highest:open.filter(i=>i.priority==='highest'),
    overdue:open.filter(isOverdue),bugs:open.filter(i=>i.type==='bug'),done7:all.filter(i=>isDone(i)&&inLast(i.resolved_at,7)),
    sp,sprintTotal:sum(sprintIssues,w),sprintDone:sum(sprintIssues.filter(isDone),w),usePts};
}
function weeklyBuckets(list,n){
  const w0=week0(),labels=[],created=[],resolved=[];
  for(let k=n-1;k>=0;k--){
    const s=addDays(w0,-7*k).getTime(),e=addDays(w0,-7*k+7).getTime();
    labels.push(fmtDay(ymd(new Date(s))));
    created.push(list.filter(i=>{const t=T(i.created_at);return t>=s&&t<e}).length);
    resolved.push(list.filter(i=>{const t=T(i.resolved_at);return t>=s&&t<e}).length);
  }
  return {labels,created,resolved};
}
function vDashboard(){
  const sev={red:0,amber:1,green:2};
  const projs=activeProjects().sort((a,b)=>sev[a.rag]-sev[b.rag]||a.name.localeCompare(b.name));   // trouble first
  if(!projs.length)return noProject();
  const st=Object.fromEntries(projs.map(p=>[p.id,projStats(p)]));
  const all=S.issues.filter(real),open=all.filter(i=>!isDone(i));
  const me=S.me.id;
  const blocked=open.filter(i=>i.status==='blocked'||i.flagged);
  const overdue=open.filter(isOverdue).sort((a,b)=>a.due.localeCompare(b.due));
  const mine=open.filter(i=>i.assignee===me).sort((a,b)=>PRI_ORDER[a.priority]-PRI_ORDER[b.priority]).slice(0,8);
  const wk=weeklyBuckets(all,8);
  const bugs=open.filter(i=>i.type==='bug');
  const bugRows=PRIS.map(([k,l])=>[k,l,bugs.filter(i=>i.priority===k).length]);
  const people=peopleList().filter(x=>x.role!=='viewer');
  const load=people.map(x=>{const l=open.filter(i=>i.assignee===x.id);return {x,n:l.length,pts:points(l),est:sum(l,i=>i.original_estimate),blocked:l.filter(i=>i.status==='blocked').length}});
  const maxN=Math.max(1,...load.map(l=>l.n));
  const rag=p=>`<${isAdmin()?`button data-act="rag" data-id="${esc(p.id)}" title="Change status"`:'span'} class="rag ${esc(p.rag)}"><i></i>${esc(RAG_LABEL[p.rag])}</${isAdmin()?'button':'span'}>`;
  const row=i=>`<div class="irow" data-open="${esc(i.key)}" tabindex="0" style="grid-template-columns:auto auto minmax(0,1fr) auto">${typeIcon(i.type)}${keyLink(i)}<span class="sum">${esc(i.summary)}</span>${avatar(i.assignee)}</div>`;
  return `<div class="pagehead"><div><h1>Dashboard</h1><div class="sub">All projects · ${esc(new Date().toLocaleDateString([], {weekday:'long',day:'numeric',month:'long',year:'numeric'}))}</div></div>
    <div class="row"><button class="btn ghost" data-act="friday">Weekly summary</button>${canWrite()?'<button class="btn" data-act="create">Create</button>':''}</div></div>
   <div class="stats" style="margin-bottom:14px">
     <div class="stat"><b>${open.length}</b><span>Open issues</span></div>
     <div class="stat"><b style="${blocked.length?'color:var(--bad)':''}">${blocked.length}</b><span>Blocked or flagged</span></div>
     <div class="stat"><b style="${overdue.length?'color:var(--bad)':''}">${overdue.length}</b><span>Overdue</span></div>
     <div class="stat"><b>${open.filter(i=>i.priority==='highest').length}</b><span>Highest priority</span></div>
     <div class="stat"><b>${bugs.length}</b><span>Open bugs</span></div>
     <div class="stat"><b>${all.filter(i=>isDone(i)&&inLast(i.resolved_at,7)).length}</b><span>Done in 7 days</span></div></div>
   <div class="grid" style="margin-bottom:14px">${projs.map(p=>{const s=st[p.id];const pct=s.sprintTotal?Math.round(s.sprintDone*100/s.sprintTotal):0;
     return `<section class="panel stack tight"><div class="row between"><a href="#/board/${esc(p.key)}" style="text-decoration:none;color:inherit"><h3><span class="dot" style="background:${esc(p.color)}"></span> ${esc(p.name)} <span class="muted">${esc(p.key)}</span></h3></a>${rag(p)}</div>
       ${p.rag_note?`<div class="sub txt">${esc(p.rag_note)}</div>`:''}
       <div class="stats"><div class="stat"><b>${s.open.length}</b><span>Open</span></div><div class="stat"><b style="${s.blocked.length?'color:var(--bad)':''}">${s.blocked.length}</b><span>Blocked</span></div>
         <div class="stat"><b style="${s.overdue.length?'color:var(--bad)':''}">${s.overdue.length}</b><span>Overdue</span></div><div class="stat"><b>${s.done7.length}</b><span>Done 7d</span></div></div>
       ${s.sp?`<div><div class="row between sub"><span>${esc(s.sp.name)}</span><span>${s.sprintDone}/${s.sprintTotal} ${s.usePts?'pts':'issues'}</span></div><div class="bar-track" style="margin-top:4px"><div class="bar-fill" style="width:${pct}%"></div></div></div>`:'<div class="sub">No active sprint</div>'}
     </section>`}).join('')}</div>
   <div class="grid2">
    <section class="panel stack tight"><h3>Needs a decision (blocked or flagged)</h3>${blocked.length?blocked.slice(0,10).map(row).join(''):'<div class="muted">Nothing is blocked.</div>'}</section>
    <section class="panel stack tight"><h3>Overdue</h3>${overdue.length?overdue.slice(0,10).map(i=>`${row(i)}`).join(''):'<div class="muted">Nothing is overdue.</div>'}</section>
    <section class="panel stack tight"><h3>Assigned to me</h3>${mine.length?mine.map(row).join(''):'<div class="muted">Nothing is assigned to you.</div>'}</section>
    <section class="panel stack tight"><h3>Created vs resolved, last 8 weeks</h3>${barChart({labels:wk.labels,label:'Created versus resolved issues per week',series:[{name:'Created',color:'#c26a0a',vals:wk.created},{name:'Resolved',color:'#1f8a4c',vals:wk.resolved}]})}</section>
    <section class="panel stack tight"><h3>Open bugs by priority</h3>${bugRows.map(([k,l,n])=>`<div class="row nowrap" style="gap:10px">${priIcon(k)}<span style="width:70px">${esc(l)}</span><div class="bar-track grow"><div class="bar-fill" style="width:${bugs.length?n*100/bugs.length:0}%;background:var(--bad)"></div></div><b>${n}</b></div>`).join('')}</section>
    <section class="panel stack tight"><h3>Workload</h3>${load.length?`<table class="tbl"><thead><tr><th>Person</th><th>Open</th><th>Points</th><th>Est. h</th><th>Blocked</th></tr></thead><tbody>${load.map(l=>`<tr><td><span class="row nowrap" style="gap:6px">${avatar(l.x.id)}${esc(l.x.name)}</span></td><td><div class="row nowrap" style="gap:6px"><div class="bar-track" style="width:60px"><div class="bar-fill" style="width:${l.n*100/maxN}%;background:var(--accent)"></div></div>${l.n}</div></td><td>${l.pts||'–'}</td><td>${l.est||'–'}</td><td>${l.blocked||'–'}</td></tr>`).join('')}</tbody></table>`:'<div class="muted">No people yet.</div>'}</section>
   </div>`;
}
function fridaySummary(){
  const w0=week0(),end=addDays(w0,4);
  const all=S.issues.filter(real);
  const decide=all.filter(i=>!isDone(i)&&(i.status==='blocked'||i.flagged));
  const list=(a,n)=>a.length?a.slice(0,n).map(i=>`${i.key} ${i.summary}`).join('; ')+(a.length>n?` (+${a.length-n} more)`:''):'none';
  let o=`Weekly update, ${fmtDay(ymd(w0))} to ${fmtDay(ymd(end))}\n\nNEEDS YOUR DECISION\n`;
  o+=decide.length?decide.map(i=>`- ${projById(i.project_id).name}: ${i.key} ${i.summary}${i.blocked_reason?' ('+i.blocked_reason+')':''}`).join('\n'):'- Nothing this week';
  o+='\n';
  activeProjects().forEach(p=>{
    const s=projStats(p);
    const doneW=s.all.filter(i=>isDone(i)&&T(i.resolved_at)>=w0.getTime());
    const prog=s.all.filter(i=>['in_progress','in_review','in_testing'].includes(i.status));
    const next=s.open.filter(i=>i.status==='todo'&&(s.sp?i.sprint_id===s.sp.id:true)).sort((a,b)=>PRI_ORDER[a.priority]-PRI_ORDER[b.priority]);
    o+=`\n${p.name.toUpperCase()} — ${({green:'🟢',amber:'🟠',red:'🔴'})[p.rag]} ${RAG_LABEL[p.rag]}${p.rag_note?' ('+p.rag_note+')':''}\n`;
    o+=`Done: ${list(doneW,6)}\nIn progress: ${list(prog,6)}\nBlocked / needs your decision: ${list(s.blocked,6)}\nNext week: ${list(next,5)}\n`;
  });
  return o;
}

/* ---------- Reports ---------- */
function burndown(s){
  const issues=S.issues.filter(i=>i.sprint_id===s.id&&real(i));
  const usePts=issues.some(i=>i.story_points!=null);
  const w=i=>usePts?(Number(i.story_points)||0):1;
  const start=parseYmd(s.start_date||s.started_at||s.created_at);
  let end=parseYmd(s.end_date||ymd(addDays(start,13)));
  const today=parseYmd(todayStr());
  const last=s.state==='active'&&today>end?today:end;
  const days=[];for(let d=new Date(start);d<=last&&days.length<70;d=addDays(d,1))days.push(new Date(d));
  const total=sum(issues,w);
  const nIdeal=Math.max(1,Math.round((end-start)/864e5));
  const actual=days.map(d=>{if(d>today)return null;const e=addDays(d,1).getTime();return total-sum(issues.filter(i=>isDone(i)&&T(i.resolved_at)<e),w)});
  const ideal=days.map((d,i)=>Math.max(0,total*(1-Math.min(i,nIdeal)/nIdeal)));
  return {days:days.map(d=>fmtDay(ymd(d))),total,actual,ideal,usePts,issues};
}
function vReports(){
  const p=curProject();if(!p)return noProject();
  const sprints=S.sprints.filter(s=>s.project_id===p.id).sort((a,b)=>T(a.created_at)-T(b.created_at));
  const pickId=S.f.rsprint&&sprintById(S.f.rsprint)?S.f.rsprint:(activeSprint(p.id)||sprints.filter(s=>s.state==='closed').pop()||{}).id;
  const sp=pickId?sprintById(pickId):null;
  let burn='<div class="empty">Start a sprint to see its burndown.</div>';
  if(sp){const b=burndown(sp);
    burn=`<div class="sub" style="margin-bottom:6px">${esc(sp.name)} · ${b.total} ${b.usePts?'points':'issues'} in scope · ${sp.state==='closed'?'closed sprint shows completed work only':'scope changes are not tracked'}</div>`+
      lineChart({days:b.days,label:'Sprint burndown',max:b.total,series:[{name:'Ideal',color:'#9a9a8a',dash:true,vals:b.ideal},{name:'Remaining',color:'#c26a0a',vals:b.actual}]});}
  const closed=sprints.filter(s=>s.state==='closed').slice(-8);
  const vel=closed.map(s=>{const l=S.issues.filter(i=>i.sprint_id===s.id&&isDone(i)&&real(i));const up=l.some(i=>i.story_points!=null);return {s,v:up?points(l):l.length,up}});
  const logs=S.worklogs.filter(wl=>{const i=issueById(wl.issue_id);return i&&i.project_id===p.id&&inLast(wl.work_date+'T12:00:00',30)});
  const byPerson={};logs.forEach(wl=>{byPerson[wl.author]=(byPerson[wl.author]||0)+Number(wl.hours)});
  const open=S.issues.filter(i=>i.project_id===p.id&&real(i)&&!isDone(i));
  const wk=weeklyBuckets(S.issues.filter(i=>i.project_id===p.id&&real(i)),8);
  return `<div class="pagehead"><div><h1>${esc(p.name)} reports</h1></div>
    <label class="f" style="min-width:200px">Sprint<select data-rsprint>${opts(sprints.map(s=>[s.id,s.name+(s.state==='active'?' (active)':s.state==='closed'?' (closed)':'')]),pickId,'Choose a sprint')}</select></label></div>
   <div class="grid2">
    <section class="panel stack tight"><h3>Burndown</h3>${burn}</section>
    <section class="panel stack tight"><h3>Velocity, last ${closed.length||8} sprints</h3>${vel.length?barChart({labels:vel.map(x=>x.s.name.replace(/^Sprint\s*/i,'S')),label:'Completed per sprint',series:[{name:vel.some(x=>x.up)?'Points completed':'Issues completed',color:'#1f8a4c',vals:vel.map(x=>x.v)}]}):'<div class="empty">Complete a sprint to see velocity.</div>'}</section>
    <section class="panel stack tight"><h3>Created vs resolved</h3>${barChart({labels:wk.labels,label:'Created versus resolved',series:[{name:'Created',color:'#c26a0a',vals:wk.created},{name:'Resolved',color:'#1f8a4c',vals:wk.resolved}]})}</section>
    <section class="panel stack tight"><h3>Open work by status</h3>${STATUSES.filter(s=>s[0]!=='done').map(([k,l])=>{const n=open.filter(i=>i.status===k).length;return `<div class="row nowrap" style="gap:10px"><span style="width:96px">${statusChip(k)}</span><div class="bar-track grow"><div class="bar-fill" style="width:${open.length?n*100/open.length:0}%;background:var(--${k})"></div></div><b>${n}</b></div>`}).join('')}</section>
    <section class="panel stack tight"><h3>Time logged, last 30 days</h3>${Object.keys(byPerson).length?`<table class="tbl"><tbody>${Object.entries(byPerson).sort((a,b)=>b[1]-a[1]).map(([id,h])=>`<tr><td><span class="row nowrap" style="gap:6px">${avatar(id)}${esc(pname(id))}</span></td><td style="text-align:right"><b>${Math.round(h*10)/10} h</b></td></tr>`).join('')}</tbody></table>`:'<div class="muted">No time logged yet. Log work from inside an issue.</div>'}</section>
   </div>`;
}

/* ---------- Standup (daily updates, kept from v1) ---------- */
function vStandup(){
  const tabs=[['mine','My update'],...(isAdmin()?[['team','Team'],['week','Week']]:[]),['history','History']];
  if(!tabs.some(t=>t[0]===S.su))S.su='mine';
  const nav=`<nav class="tabs2" role="tablist">${tabs.map(([k,l])=>`<button role="tab" aria-selected="${S.su===k}" data-su="${k}">${l}</button>`).join('')}</nav>`;
  let body='';
  const myLogs=S.logs.filter(l=>l.owner===S.me.id);
  if(S.su==='mine'){
    const t=todayStr(),log=myLogs.find(l=>l.log_date===t),prev=myLogs.find(l=>l.log_date<t);
    const mine=S.issues.filter(i=>i.assignee===S.me.id&&['in_progress','in_review','in_testing','blocked'].includes(i.status));
    body=canWrite()?`<div class="grid2"><section class="panel"><h2>Today's update · ${esc(fmtDayLong(t))}</h2>
      ${prev&&prev.plan_text?`<p class="sub">You planned on ${esc(fmtDay(prev.log_date))}: <span class="txt">${esc(prev.plan_text)}</span></p>`:''}
      <form id="logForm" class="stack" style="margin-top:10px">
       <label class="f">What I got done<textarea id="f-done" data-keep>${esc(log?.done_text||'')}</textarea></label>
       <label class="f">What I'm doing today<textarea id="f-plan" data-keep>${esc(log?.plan_text||'')}</textarea></label>
       <label class="f">Blockers or things I need<textarea id="f-block" data-keep placeholder="Leave empty if nothing is blocking you">${esc(log?.blockers_text||'')}</textarea></label>
       <label class="f" style="max-width:170px">Hours worked<input id="f-hours" data-keep type="number" min="0" max="24" step="0.5" value="${esc(log?.hours??'')}"></label>
       <div class="row"><button class="btn" type="submit">${log?'Update today\'s post':'Post update'}</button><span class="sub">${log?'Last saved '+esc(fmtTime(log.updated_at)):'Not posted yet today'}</span></div></form></section>
      <section class="panel stack tight"><h3>My issues in flight</h3>${mine.length?mine.map(i=>`<div class="irow" data-open="${esc(i.key)}" tabindex="0" style="grid-template-columns:auto auto minmax(0,1fr) auto">${typeIcon(i.type)}${keyLink(i)}<span class="sum">${esc(i.summary)}</span>${statusChip(i.status)}</div>`).join(''):'<div class="muted">Nothing in progress. Move an issue to In Progress when you start it.</div>'}</section></div>`
      :'<div class="empty">You have view-only access. Daily updates are posted by developers and QA.</div>';
  }else if(S.su==='history'){
    body=myLogs.length?`<div class="stack">${myLogs.map(logCard).join('')}</div>`:'<div class="empty">Your past updates appear here after your first post.</div>';
  }else if(S.su==='team'){
    const day=S.suDay||todayStr();
    const ppl=peopleList().filter(x=>x.role!=='viewer');
    body=`<div class="row" style="margin-bottom:12px"><label class="f">Day<input type="date" data-suday value="${esc(day)}" max="${todayStr()}"></label></div>
      <div class="grid2">${ppl.map(x=>{const l=S.logs.find(q=>q.owner===x.id&&q.log_date===day);return `<section class="panel stack tight"><div class="row between"><h3>${avatar(x.id)} ${esc(x.name)}</h3>${l?`<span class="chip ok">Posted ${esc(fmtTime(l.updated_at))}${l.hours?' · '+esc(l.hours)+' h':''}</span>`:'<span class="chip late">No update</span>'}</div>${l?logBody(l):''}</section>`}).join('')}</div>`;
  }else if(S.su==='week'){
    const w0=week0(),wm=w0.getTime(),we=addDays(w0,7).getTime();
    const ppl=peopleList().filter(x=>x.role!=='viewer');
    body=`<section class="panel scroll"><table class="tbl"><thead><tr><th>Person</th><th>Issues done</th><th>In flight</th><th>Updates posted</th><th>Blockers</th><th>Hours (updates)</th><th>Hours (worklogs)</th></tr></thead><tbody>
     ${ppl.map(x=>{const ls=S.logs.filter(l=>l.owner===x.id&&parseYmd(l.log_date).getTime()>=wm&&parseYmd(l.log_date).getTime()<we);
       const done=S.issues.filter(i=>i.assignee===x.id&&isDone(i)&&T(i.resolved_at)>=wm);
       const fl=S.issues.filter(i=>i.assignee===x.id&&['in_progress','in_review','in_testing'].includes(i.status));
       const wl=sum(S.worklogs.filter(q=>q.author===x.id&&parseYmd(q.work_date).getTime()>=wm&&parseYmd(q.work_date).getTime()<we),q=>q.hours);
       return `<tr><td><span class="row nowrap" style="gap:6px">${avatar(x.id)}${esc(x.name)}</span></td><td>${done.length}</td><td>${fl.length}</td><td>${ls.length}</td><td>${ls.filter(l=>l.blockers_text).length}</td><td>${sum(ls,l=>l.hours)||'–'}</td><td>${wl||'–'}</td></tr>`}).join('')}</tbody></table></section>`;
  }
  return `<div class="pagehead"><div><h1>Daily updates</h1><div class="sub">The short end-of-day note each person posts.</div></div></div>${nav}<div style="margin-top:14px">${body}</div>`;
}
const logBody=l=>`${l.done_text?`<div><div class="lab">Done</div><div class="txt">${esc(l.done_text)}</div></div>`:''}${l.plan_text?`<div><div class="lab">Doing</div><div class="txt">${esc(l.plan_text)}</div></div>`:''}${l.blockers_text?`<div class="note warn"><div class="lab" style="color:inherit">Blockers</div><div class="txt">${esc(l.blockers_text)}</div></div>`:''}`;
const logCard=l=>`<section class="panel stack tight"><div class="row between"><h3>${esc(fmtDayLong(l.log_date))}</h3><span class="sub">${l.hours?esc(l.hours)+' h · ':''}posted ${esc(fmtTime(l.updated_at))}</span></div>${logBody(l)}</section>`;
async function postLog(){
  const t=todayStr(),done=$('#f-done').value.trim(),plan=$('#f-plan').value.trim(),block=$('#f-block').value.trim(),h=num($('#f-hours').value);
  if(!done&&!plan&&!block){toast('Write at least one line before posting');return}
  const old=S.logs.find(l=>l.owner===S.me.id&&l.log_date===t);const now=new Date().toISOString();
  const row={owner:S.me.id,log_date:t,done_text:done,plan_text:plan,blockers_text:block,hours:h,created_at:old?old.created_at:now,updated_at:now};
  S.logs=[row,...S.logs.filter(l=>!(l.owner===S.me.id&&l.log_date===t))].sort((a,b)=>b.log_date.localeCompare(a.log_date));
  toast('Update saved');scheduleRender();
  if(!S.demo){const {error}=await S.sb.from('daily_logs').upsert(row,{onConflict:'owner,log_date'});if(error){toast(error.message);loadLogs()}}
}

/* ---------- Settings: projects and team ---------- */
async function loadInvites(){
  if(S.demo||!isAdmin()||S.invites)return;
  const {data}=await S.sb.rpc('team_invites');S.invites=data||[];scheduleRender();
}
function vSettings(){
  const tabs=[['projects','Projects'],['team','Team']];
  if(!tabs.some(t=>t[0]===S.st))S.st='projects';
  const nav=`<nav class="tabs2" role="tablist">${tabs.map(([k,l])=>`<button role="tab" aria-selected="${S.st===k}" data-st="${k}">${l}</button>`).join('')}</nav>`;
  const ro=isAdmin()?'':' disabled';
  let body='';
  if(S.st==='projects'){
    const ppl=peopleList().filter(x=>x.role!=='viewer');
    body=`<div class="stack">${S.projects.slice().sort((a,b)=>a.name.localeCompare(b.name)).map(p=>`<section class="panel stack tight" data-proj="${esc(p.id)}">
      <div class="row between"><h3><span class="dot" style="background:${esc(p.color)}"></span> ${esc(p.name)} <span class="muted">${esc(p.key)}</span> ${p.archived?'<span class="chip">Archived</span>':''}</h3>
        <span class="sub">${S.issues.filter(i=>i.project_id===p.id).length} issues</span></div>
      <div class="g2"><label class="f">Name<input data-pf="name" value="${esc(p.name)}"${ro}></label>
       <label class="f">Description<input data-pf="description" value="${esc(p.description)}"${ro}></label>
       <label class="f">Project lead<select data-pf="lead"${ro}>${opts(ppl.map(x=>[x.id,x.name]),p.lead,'None')}</select></label>
       <label class="f">Default assignee<select data-pf="default_assignee"${ro}>${opts(ppl.map(x=>[x.id,x.name]),p.default_assignee,'None')}</select></label>
       <label class="f">Components (comma separated)<input data-pf="components" value="${esc((p.components||[]).join(', '))}"${ro}></label>
       <label class="f">Colour<input data-pf="color" type="color" value="${esc(p.color)}"${ro} style="height:34px"></label></div>
      <div class="row"><label class="row"><input type="checkbox" data-pf="qa_gate"${p.qa_gate?' checked':''}${ro}> Only QA or an admin can move issues to Done</label>
        <label class="row"><input type="checkbox" data-pf="archived"${p.archived?' checked':''}${ro}> Archived</label></div></section>`).join('')}
      <section class="panel"><h3 style="margin-bottom:8px">Export your data</h3>
        <p class="sub" style="margin:0 0 10px">The CSV has one row per issue with standard column names (Issue Type, Status, Priority, Assignee, Sprint, Epic Link, Labels, Comment and more) and opens in any spreadsheet or importer. The backup JSON keeps everything, including comments and links.</p>
        <div class="row"><button class="btn" data-act="exportall">Export all issues (CSV)</button><button class="btn ghost" data-act="exportbackup">Full backup (JSON)</button></div></section>
      ${isAdmin()?`<section class="panel"><h3 style="margin-bottom:8px">New project</h3><form id="projForm" class="row"><label class="f" style="width:110px">Key<input id="np-key" maxlength="6" placeholder="ABC" required style="text-transform:uppercase"></label><label class="f grow">Name<input id="np-name" required></label><button class="btn" type="submit" style="align-self:end">Create project</button></form><p class="sub" style="margin:8px 0 0">The key becomes the prefix of every issue (ABC-1, ABC-2). It cannot be changed later.</p></section>`:''}</div>`;
  }else{
    const pending=(S.invites||[]).filter(a=>!Object.values(S.people).some(p=>p.email.toLowerCase()===a.email.toLowerCase()));
    body=`<section class="panel scroll"><table class="tbl"><thead><tr><th>Person</th><th>Email</th><th>Role</th></tr></thead><tbody>
      ${peopleList().map(x=>`<tr><td><span class="row nowrap" style="gap:6px">${avatar(x.id)}${esc(x.name)}</span></td><td>${esc(x.email)}</td><td>${isAdmin()?`<select data-role="${esc(x.id)}">${opts(ROLES,x.role)}</select>`:esc(ROLE_LABEL[x.role]||x.role)}</td></tr>`).join('')}
      ${pending.map(a=>`<tr><td>${esc(a.name)} <span class="chip">Not signed in yet</span></td><td>${esc(a.email)}</td><td>${esc(ROLE_LABEL[a.role]||a.role)}</td></tr>`).join('')}</tbody></table></section>
     <section class="panel" style="margin-top:14px"><h3 style="margin-bottom:8px">Invite or change a person</h3>
      ${isAdmin()?`<form id="inviteForm" class="row"><label class="f">Name<input id="iv-name" required></label><label class="f">Email<input id="iv-email" type="email" required></label><label class="f">Role<select id="iv-role">${opts(ROLES,'developer')}</select></label><button class="btn" type="submit" style="align-self:end">Save</button></form>
      <p class="sub" style="margin:8px 0 0">Roles: Admin does everything. Developer and QA create and edit issues. Only QA and Admin can move an issue to Done (per project setting). Viewer can read everything and change nothing. The person then signs in with that email, using the email link or a password you set in Supabase.</p>`:'<div class="sub">Only an admin can change the team.</div>'}</section>`;
    loadInvites();
  }
  return `<div class="pagehead"><div><h1>Settings</h1></div></div>${nav}<div style="margin-top:14px">${body}</div>`;
}

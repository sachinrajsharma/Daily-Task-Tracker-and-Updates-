'use strict';
/* Project views: Board, Backlog, Epics, Issues. */

function curProject(){
  const r=S.route.proj&&projByKey(S.route.proj);if(r)return r;
  const saved=localStorage.getItem('tracker.proj');const s=saved&&projByKey(saved);
  if(s&&!s.archived)return s;
  // first visit: the project with the most open work
  const open=p=>S.issues.filter(i=>i.project_id===p.id&&!isDone(i)).length;
  return activeProjects().sort((a,b)=>open(b)-open(a))[0]||null;
}
const noProject=()=>`<div class="empty"><h2 style="margin-bottom:6px">No projects yet</h2>${isAdmin()?'Create the first one in Settings.':'Ask an admin to create one.'}</div>`;
const sprintDays=s=>{if(!s||!s.end_date)return null;return Math.ceil((parseYmd(s.end_date)-parseYmd(todayStr()))/864e5)};
function sprintChip(s){
  const d=sprintDays(s);
  if(d==null)return '';
  return `<span class="chip ${d<0?'late':d<=2?'warn':''}">${d<0?Math.abs(d)+' days over':d===0?'Ends today':d+' days left'}</span>`;
}

/* ---------- Board ---------- */
function vBoard(){
  const p=curProject();if(!p)return noProject();
  const sp=activeSprint(p.id);
  let items=S.issues.filter(i=>i.project_id===p.id&&i.type!=='epic');
  const inSprintMode=sp&&S.f.bscope!=='all';
  if(inSprintMode)items=items.filter(i=>i.sprint_id===sp.id);
  else items=items.filter(i=>!isDone(i)||T(i.resolved_at)>Date.now()-14*864e5);
  items=applyFilters(items);
  const cols=STATUSES.map(([k,label])=>{
    const list=items.filter(i=>i.status===k).sort(byRank);
    const pts=points(list);
    return `<section class="col" data-dropstatus="${k}" aria-label="${esc(label)}"><div class="colh"><span>${esc(label)} <span class="muted">${list.length}${pts?' · '+pts+' pts':''}</span></span></div>
      ${list.map(issueCard).join('')||'<div class="muted" style="font-size:12px;padding:4px">Nothing here</div>'}</section>`}).join('');
  return `<div class="pagehead"><div><h1>${esc(p.name)} board</h1>
      <div class="sprint-bar">${sp?`<b>${esc(sp.name)}</b>${sprintChip(sp)}${sp.goal?`<span class="sub">Goal: ${esc(sp.goal)}</span>`:''}`:'<span class="sub">No active sprint. Showing all open work, like a Kanban board. Start a sprint from the Backlog.</span>'}</div></div>
    <div class="row">${sp?`<button class="pill" data-bscope="${inSprintMode?'all':'sprint'}" aria-pressed="${!inSprintMode}">Show all open work</button>`:''}
      ${sp&&canWrite()?`<button class="btn ghost sm" data-act="completesprint" data-id="${esc(sp.id)}">Complete sprint</button>`:''}
      ${canWrite()?`<button class="btn" data-act="create">Create</button>`:''}</div></div>
    ${filterBar(p)}
    <div class="board">${cols}</div>`;
}

/* ---------- Backlog ---------- */
function sectionHtml(p,s){
  const list=S.issues.filter(i=>i.project_id===p.id&&i.type!=='epic'&&(s?i.sprint_id===s.id:(!i.sprint_id&&!isDone(i)))).sort(byRank);
  const filtered=applyFilters(list);
  const pts=points(list),donePts=points(list.filter(isDone));
  const head=s?`<div class="sect-h"><h3>${esc(s.name)}</h3>${s.state==='active'?'<span class="chip ok">Active</span>':'<span class="chip">Planned</span>'}
      ${s.start_date?`<span class="sub">${esc(fmtDay(s.start_date))} to ${esc(fmtDay(s.end_date))}</span>`:''}${s.state==='active'?sprintChip(s):''}
      <span class="sub">${list.length} issues · ${pts} pts${s.state==='active'?` · ${donePts} done`:''}</span>${s.goal?`<span class="sub grow">Goal: ${esc(s.goal)}</span>`:'<span class="grow"></span>'}
      ${canWrite()?(s.state==='active'?`<button class="btn ghost sm" data-act="completesprint" data-id="${esc(s.id)}">Complete sprint</button>`:`<button class="btn sm" data-act="startsprint" data-id="${esc(s.id)}">Start sprint</button>`):''}
      ${canWrite()?`<button class="btn ghost sm" data-act="editsprint" data-id="${esc(s.id)}">Edit</button>`:''}</div>`
    :`<div class="sect-h"><h3>Backlog</h3><span class="sub">${list.length} issues · ${pts} pts</span><span class="grow"></span>${canWrite()?'<button class="btn ghost sm" data-act="newsprint">Create sprint</button>':''}</div>`;
  const rows=filtered.map(issueRow).join('')||`<div class="empty" style="border:0;border-radius:0">${list.length?'No issues match the filters.':s?'Drag issues here from the backlog to plan this sprint.':'The backlog is empty.'}</div>`;
  const quick=canWrite()?`<form class="quick" data-quick="${esc(s?s.id:'')}"><input data-keep placeholder="+ Create issue (type a summary, press Enter)" aria-label="Quick create issue" maxlength="200"><select name="t" aria-label="Type">${opts(TYPES.filter(t=>t[0]!=='epic'&&t[0]!=='subtask').map(t=>[t[0],t[1]]),'task')}</select></form>`:'';
  return `<section class="sect" data-dropsprint="${esc(s?s.id:'')}">${head}<div data-rows>${rows}</div>${quick}</section>`;
}
function vBacklog(){
  const p=curProject();if(!p)return noProject();
  const sprints=sprintsOf(p.id);
  return `<div class="pagehead"><div><h1>${esc(p.name)} backlog</h1><div class="sub">Drag issues to reorder them or move them into a sprint.</div></div>
    <div class="row">${canWrite()?'<button class="btn ghost" data-act="newsprint">Create sprint</button><button class="btn" data-act="create">Create</button>':''}</div></div>
   ${filterBar(p)}
   ${sprints.map(s=>sectionHtml(p,s)).join('')}${sectionHtml(p,null)}`;
}

/* ---------- Epics ---------- */
function vEpics(){
  const p=curProject();if(!p)return noProject();
  const epics=S.issues.filter(i=>i.project_id===p.id&&i.type==='epic').sort(byRank);
  const cards=epics.map(e=>{
    const kids=childrenOf(e.id).flatMap(c=>[c,...childrenOf(c.id)]);
    const done=kids.filter(isDone).length,tot=kids.length;
    const pDone=points(kids.filter(isDone)),pTot=points(kids);
    const pct=tot?Math.round(done*100/tot):0;
    return `<details class="panel"><summary style="cursor:pointer;display:flex;flex-wrap:wrap;gap:10px;align-items:center">
      ${typeIcon('epic')}${keyLink(e)}<b class="grow" style="min-width:160px">${esc(e.summary)}</b>${statusChip(e.status)}${avatar(e.assignee)}
      <span class="sub">${done}/${tot} done${pTot?` · ${pDone}/${pTot} pts`:''}</span></summary>
      <div class="bar-track" style="margin:10px 0"><div class="bar-fill" style="width:${pct}%"></div></div>
      ${e.description?`<p class="txt muted" style="margin:0 0 8px">${esc(e.description)}</p>`:''}
      ${kids.length?kids.sort(byRank).map(issueRow).join(''):'<div class="muted">No issues in this epic yet. Open an issue and set its Epic.</div>'}
      <div class="row" style="margin-top:10px"><button class="btn ghost sm" data-open="${esc(e.key)}">Open epic</button>${canWrite()?`<button class="btn ghost sm" data-act="create" data-epic="${esc(e.id)}">Add issue to epic</button>`:''}</div></details>`}).join('');
  return `<div class="pagehead"><div><h1>${esc(p.name)} epics</h1><div class="sub">Big pieces of work. Progress comes from the issues inside each epic.</div></div>
    ${canWrite()?'<button class="btn" data-act="create" data-type="epic">Create epic</button>':''}</div>
   <div class="stack">${cards||'<div class="empty">No epics yet. Create epics for the 3 or 4 big themes in this project.</div>'}</div>`;
}

/* ---------- Issues (list + search) ---------- */
const QUICK=[['','All issues'],['open','Open'],['my_open','My open issues'],['reported','Reported by me'],['unassigned','Unassigned'],['blocked','Blocked or flagged'],['overdue','Overdue'],['new_week','Created this week'],['done_week','Done this week']];
const COLS=[['key','Key'],['type','Type'],['summary','Summary'],['status','Status'],['priority','Priority'],['assignee','Assignee'],['sprint','Sprint'],['due','Due'],['updated','Updated']];
function sortVal(i,k){
  switch(k){
    case 'key':return i.project_id+String(i.number).padStart(6,'0');
    case 'type':return i.type;case 'summary':return i.summary.toLowerCase();
    case 'status':return STATUSES.findIndex(s=>s[0]===i.status);
    case 'priority':return PRI_ORDER[i.priority];
    case 'assignee':return pname(i.assignee).toLowerCase();
    case 'sprint':return (sprintById(i.sprint_id)||{name:'~'}).name;
    case 'due':return i.due||'9999';
    default:return i.updated_at||'';
  }
}
function issuesFiltered(){
  const scope=S.f.scope==='proj'&&curProject()?curProject().id:null;
  let list=S.issues.filter(i=>!scope||i.project_id===scope);
  list=applyFilters(list,{quick:true});
  const k=S.f.sort,d=S.f.dir;
  return list.sort((a,b)=>{const x=sortVal(a,k),y=sortVal(b,k);return (x<y?-1:x>y?1:0)*d});
}
function vIssues(){
  const p=curProject();
  const list=issuesFiltered(),shown=list.slice(0,300);
  const proj=i=>projById(i.project_id);
  return `<div class="pagehead"><div><h1>Issues</h1><div class="sub">${list.length} issue${list.length===1?'':'s'}${S.f.scope==='proj'&&p?' in '+esc(p.name):' across all projects'}</div></div>
    <div class="row"><button class="btn ghost" data-act="exportcsv">Export for Jira (CSV)</button>${canWrite()?'<button class="btn" data-act="create">Create</button>':''}</div></div>
   <div class="filters">${QUICK.map(([k,l])=>`<button class="pill" data-filter="quick" data-v="${k}" aria-pressed="${S.f.quick===k}">${esc(l)}</button>`).join('')}
     <button class="pill" data-scope="${S.f.scope==='proj'?'all':'proj'}" aria-pressed="${S.f.scope==='proj'}">Only ${p?esc(p.name):'this project'}</button></div>
   ${filterBar(p,{epics:true,status:true,priority:true})}
   <section class="panel scroll" style="padding:0"><table class="tbl"><thead><tr>${COLS.map(([k,l])=>`<th scope="col" aria-sort="${S.f.sort===k?(S.f.dir>0?'ascending':'descending'):'none'}"><button data-sort="${k}">${l}${S.f.sort===k?(S.f.dir>0?' ▲':' ▼'):''}</button></th>`).join('')}</tr></thead><tbody>
   ${shown.map(i=>`<tr class="click" data-open="${esc(i.key)}"><td>${keyLink(i)}</td><td>${typeIcon(i.type)}</td><td class="sum" title="${esc(i.summary)}">${esc(i.summary)}${S.f.scope==='proj'?'':` <span class="muted">· ${esc(proj(i).name)}</span>`}</td><td>${statusChip(i.status)}</td><td>${priIcon(i.priority)} <span class="sub">${esc(PRI_LABEL[i.priority])}</span></td><td>${i.assignee?`<span class="row nowrap" style="gap:6px">${avatar(i.assignee)}${esc(pname(i.assignee))}</span>`:'<span class="muted">Unassigned</span>'}</td><td>${esc((sprintById(i.sprint_id)||{}).name||'')}</td><td>${dueChip(i)}</td><td class="sub">${esc(fmtWhen(i.updated_at))}</td></tr>`).join('')||`<tr><td colspan="9"><div class="empty" style="border:0">No issues match.</div></td></tr>`}
   </tbody></table></section>${list.length>300?`<p class="sub">Showing the first 300 of ${list.length}. Narrow the filters to see the rest.</p>`:''}`;
}

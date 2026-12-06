'use strict';
/* Dialogs: issue detail, create issue, sprint start/edit/complete, project status, Weekly summary, plus export. */

const modalEl=()=>$('#modal');
function closeModal(){
  S.modal=null;modalEl().innerHTML='';
  if(S.route.issue){S.route.issue=null;setHash(true)}
  if(S.pending)scheduleRender();
}
const overlay=(inner,wide)=>`<div class="ov" data-act="ovclick"><div class="box${wide?' wide':''}" role="dialog" aria-modal="true">${inner}</div></div>`;

/* ---------- issue detail ---------- */
function openIssue(key,noHash){
  const it=issueByKey(key);if(!it){toast('Issue '+key+' not found');return}
  S.modal={type:'issue',issue:it.id,tab:S.modal&&S.modal.issue===it.id?S.modal.tab:'comments',editDesc:false};
  S.route.issue=it.key;if(!noHash)setHash(false);
  drawIssueModal();loadDetail(it.id);
}
function histVal(f,v){
  if(v==null||v==='')return '<i>none</i>';
  if(f==='status')return esc(STATUS_LABEL[v]||v);
  if(f==='priority')return esc(PRI_LABEL[v]||v);
  if(f==='type')return esc(TYPE_LABEL[v]||v);
  if(f==='assignee')return esc(pname(v));
  if(f==='sprint_id')return esc((sprintById(v)||{name:'a removed sprint'}).name);
  if(f==='parent_id')return esc((issueById(v)||{key:'removed'}).key);
  if(f==='flagged')return v==='true'?'flagged':'not flagged';
  if(f==='due')return esc(fmtDay(v));
  return esc(v);
}
const FIELD_NAME={status:'Status',assignee:'Assignee',priority:'Priority',type:'Type',sprint_id:'Sprint',parent_id:'Epic / parent',story_points:'Story points',original_estimate:'Original estimate',due:'Due date',summary:'Summary',flagged:'Flag'};
function histLine(h){
  const who=h.actor?esc(pname(h.actor)):'Someone';
  if(h.field==='created')return `<b>${who}</b> created the issue`;
  if(h.field==='description')return `<b>${who}</b> updated the description`;
  return `<b>${who}</b> changed <b>${esc(FIELD_NAME[h.field]||h.field)}</b> from ${histVal(h.field,h.old_value)} to ${histVal(h.field,h.new_value)}`;
}
function drawIssueModal(){
  const m=S.modal;if(!m||m.type!=='issue')return;
  const i=issueById(m.issue);if(!i){closeModal();return}
  const p=projById(i.project_id),w=canWrite(),ro=w?'':' disabled';
  const kids=childrenOf(i.id).sort(byRank);
  const epics=S.issues.filter(x=>x.project_id===i.project_id&&x.type==='epic'&&x.id!==i.id);
  const sprints=S.sprints.filter(s=>s.project_id===i.project_id&&(s.state!=='closed'||s.id===i.sprint_id));
  const parent=i.parent_id?issueById(i.parent_id):null;
  const links=S.links.filter(l=>l.from_issue===i.id||l.to_issue===i.id);
  const logged=loggedHours(i.id);
  const comments=S.comments[i.id]||[],hist=S.history[i.id]||[];
  const tab=m.tab;
  const linkLabel=(l)=>{const out=l.from_issue===i.id;const o=issueById(out?l.to_issue:l.from_issue);
    const t={blocks:out?'blocks':'is blocked by',relates:'relates to',duplicates:out?'duplicates':'is duplicated by'}[l.link_type];return {t,o}};
  const left=`
    <div class="row between"><div class="row" style="gap:6px">${typeIcon(i.type)}${p?`<span class="sub">${esc(p.name)}</span>`:''}
      ${parent&&parent.type!=='epic'?`<span class="sub">/</span><button class="linkbtn" data-open="${esc(parent.key)}">${esc(parent.key)}</button>`:''}
      ${epicOf(i)&&i.type!=='epic'?`<span class="sub">/</span>${epicChip(i)}`:''}<span class="sub">/</span><b>${esc(i.key)}</b></div>
      <div class="row"><button class="btn ghost sm" data-act="copylink" data-key="${esc(i.key)}">Copy link</button><button class="btn ghost sm" data-act="closemodal" aria-label="Close">✕</button></div></div>
    <input class="title-in" data-ifield="summary" value="${esc(i.summary)}" maxlength="200" aria-label="Summary"${ro}>
    <div><div class="lab">Description</div><textarea data-ifield="description" placeholder="${w?'Add a description: what, why, and how to know it is done':''}" style="min-height:96px"${ro}>${esc(i.description)}</textarea></div>
    ${i.status==='blocked'||i.flagged?`<label class="f">Why is this blocked? (shows on the Weekly summary)<input data-ifield="blocked_reason" value="${esc(i.blocked_reason)}" maxlength="240"${ro}></label>`:''}
    ${i.type==='epic'||kids.length?`<div><div class="lab">${i.type==='epic'?'Issues in this epic':'Sub-tasks'} (${kids.length})</div>${kids.map(issueRow).join('')||'<div class="muted">None yet.</div>'}</div>`:''}
    ${w&&i.type!=='epic'&&i.type!=='subtask'?`<form class="row" data-subform="${esc(i.id)}"><input data-keep placeholder="+ Add a sub-task" style="flex:1" aria-label="New sub-task"><button class="btn ghost sm" type="submit">Add</button></form>`:''}
    <div><div class="lab">Linked issues</div>${links.map(l=>{const {t,o}=linkLabel(l);return o?`<div class="row"><span class="sub">${esc(t)}</span><button class="linkbtn" data-open="${esc(o.key)}">${esc(o.key)} ${esc(o.summary)}</button>${statusChip(o.status)}${w?`<button class="linkbtn" data-act="rmlink" data-id="${esc(l.id)}" aria-label="Remove link">✕</button>`:''}</div>`:''}).join('')||'<span class="muted">None</span>'}
      ${w?`<form class="row" data-linkform="${esc(i.id)}" style="margin-top:6px"><select name="t" aria-label="Link type"><option value="blocks">blocks</option><option value="relates">relates to</option><option value="duplicates">duplicates</option></select><input name="k" data-keep placeholder="Issue key, e.g. ${esc(p?p.key:'ABC')}-12" style="width:170px" aria-label="Issue key"><button class="btn ghost sm" type="submit">Link</button></form>`:''}</div>
    <nav class="tabs2" role="tablist"><button role="tab" aria-selected="${tab==='comments'}" data-itab="comments">Comments (${comments.length})</button><button role="tab" aria-selected="${tab==='work'}" data-itab="work">Work log</button><button role="tab" aria-selected="${tab==='history'}" data-itab="history">History</button></nav>
    ${tab==='comments'?`<div>${comments.map(c=>`<div class="cm">${avatar(c.author,true)}<div><div class="row"><b>${esc(pname(c.author))}</b><span class="sub">${esc(fmtWhen(c.created_at))}</span>${(c.author===S.me.id||isAdmin())?`<button class="linkbtn" data-act="delcomment" data-id="${esc(c.id)}" style="margin-left:auto">Delete</button>`:''}</div><div class="txt">${esc(c.body)}</div></div></div>`).join('')||'<div class="muted">No comments yet.</div>'}
      ${w?`<form data-commentform="${esc(i.id)}" class="stack tight" style="margin-top:8px"><textarea data-keep placeholder="Add a comment. Ctrl+Enter to post." aria-label="Comment" style="min-height:64px"></textarea><div><button class="btn sm" type="submit">Comment</button></div></form>`:''}</div>`:''}
    ${tab==='work'?`<div>${S.worklogs.filter(x=>x.issue_id===i.id).sort((a,b)=>b.work_date.localeCompare(a.work_date)).map(x=>`<div class="hist row"><b>${esc(pname(x.author))}</b> logged <b>${esc(x.hours)} h</b> on ${esc(fmtDay(x.work_date))}${x.note?` <span class="muted">· ${esc(x.note)}</span>`:''}${(x.author===S.me.id||isAdmin())?`<button class="linkbtn" data-act="delwork" data-id="${esc(x.id)}" style="margin-left:auto">Delete</button>`:''}</div>`).join('')||'<div class="muted">No time logged yet.</div>'}
      ${w?`<form data-workform="${esc(i.id)}" class="row" style="margin-top:8px"><input name="h" type="number" min="0.25" max="24" step="0.25" placeholder="Hours" style="width:90px" aria-label="Hours" required><input name="d" type="date" value="${todayStr()}" max="${todayStr()}" aria-label="Date"><input name="n" data-keep placeholder="What did you do?" style="flex:1;min-width:140px" aria-label="Note"><button class="btn sm" type="submit">Log work</button></form>`:''}</div>`:''}
    ${tab==='history'?`<div>${hist.map(h=>`<div class="hist">${histLine(h)} <span class="sub">${esc(fmtWhen(h.at))}</span></div>`).join('')||'<div class="muted">No history yet.</div>'}</div>`:''}`;
  const fld=(l,inner)=>`<div class="fld"><span>${l}</span><div>${inner}</div></div>`;
  const right=`<aside class="fields" aria-label="Details">
    ${fld('Status',`<select data-ifield="status"${ro}>${opts(STATUSES,i.status)}</select>`)}
    ${fld('Assignee',`<select data-ifield="assignee"${ro}>${peopleOpts(i.assignee,'Unassigned')}</select>${w&&i.assignee!==S.me.id?`<button class="linkbtn" data-act="assignme" data-id="${esc(i.id)}">Assign to me</button>`:''}`)}
    ${fld('Reporter',`<span class="row nowrap" style="gap:6px">${avatar(i.reporter)}${esc(pname(i.reporter))}</span>`)}
    ${fld('Priority',`<select data-ifield="priority"${ro}>${opts(PRIS.map(x=>[x[0],x[1]]),i.priority)}</select>`)}
    ${fld('Type',`<select data-ifield="type"${ro}>${opts(TYPES.map(x=>[x[0],x[1]]),i.type)}</select>`)}
    ${i.type==='subtask'?fld('Parent',parent?`<button class="linkbtn" data-open="${esc(parent.key)}">${esc(parent.key)}</button>`:'<span class="muted">None</span>'):
      i.type==='epic'?'':fld('Epic',`<select data-ifield="parent_id"${ro}>${opts(epics.map(e=>[e.id,e.summary]),i.parent_id,'None')}</select>`)}
    ${i.type==='epic'?'':fld('Sprint',`<select data-ifield="sprint_id"${ro}>${opts(sprints.map(s=>[s.id,s.name+(s.state==='active'?' (active)':'')]),i.sprint_id,'Backlog')}</select>`)}
    ${i.type==='epic'?'':fld('Story points',`<input data-ifield="story_points" type="number" min="0" step="0.5" value="${esc(i.story_points??'')}"${ro}>`)}
    ${fld('Estimate (h)',`<input data-ifield="original_estimate" type="number" min="0" step="0.25" value="${esc(i.original_estimate??'')}"${ro}>`)}
    ${fld('Time logged',`<span>${Math.round(logged*100)/100} h${i.original_estimate?` of ${esc(i.original_estimate)} h`:''}</span>`)}
    ${fld('Due date',`<input data-ifield="due" type="date" value="${esc(i.due||'')}"${ro}>`)}
    ${fld('Labels',`<input data-ifield="labels" value="${esc((i.labels||[]).join(', '))}" placeholder="comma, separated"${ro}>`)}
    ${fld('Components',`<input data-ifield="components" list="dl-comp" value="${esc((i.components||[]).join(', '))}" placeholder="${esc((p&&p.components||[]).join(', '))}"${ro}><datalist id="dl-comp">${((p&&p.components)||[]).map(c=>`<option value="${esc(c)}">`).join('')}</datalist>`)}
    ${w?fld('Flag',`<label class="row" style="font-weight:400"><input type="checkbox" data-ifield="flagged"${i.flagged?' checked':''}> Flagged as impediment</label>`):''}
    <div class="sub">Created ${esc(fmtWhen(i.created_at))}<br>Updated ${esc(fmtWhen(i.updated_at))}${i.resolved_at?`<br>Resolved ${esc(fmtWhen(i.resolved_at))}`:''}</div>
    ${isAdmin()?`<button class="btn ghost sm" data-act="delissue" data-id="${esc(i.id)}">Delete issue</button>`:''}
  </aside>`;
  const active=document.activeElement;const aid=active&&active.dataset&&active.dataset.ifield&&modalEl().contains(active)?active.dataset.ifield:null;
  const scroll=modalEl().firstElementChild?modalEl().firstElementChild.scrollTop:0;
  modalEl().innerHTML=overlay(`<div class="issue-grid"><div class="stack">${left}</div>${right}</div>`,true);
  const ov=modalEl().firstElementChild;if(ov)ov.scrollTop=scroll;
  if(aid){const n=modalEl().querySelector(`[data-ifield="${aid}"]`);if(n)n.focus()}
}
/* Only redraw the open issue when the change alters what is on screen. Redrawing under a click would swallow it. */
function refreshModal(id,fields){
  const m=S.modal;if(!m||m.type!=='issue'||m.issue!==id)return;
  if(m.tab==='history'||fields.some(f=>['status','type','assignee','flagged'].includes(f)))drawIssueModal();
}

/* ---------- create issue ---------- */
function openCreate(d){
  d=d||{};
  const p=d.project_id?projById(d.project_id):(curProject()||activeProjects()[0]);
  if(!p){toast('Create a project first');return}
  S.modal={type:'create'};
  drawCreate({project_id:p.id,type:d.type||'task',priority:'medium',assignee:d.assignee!==undefined?d.assignee:(p.default_assignee||''),parent_id:d.parent_id||'',sprint_id:d.sprint_id||'',summary:'',description:'',story_points:'',original_estimate:'',labels:'',components:'',due:''});
}
function readCreate(){
  const f=$('#createForm');if(!f)return {};const g=n=>f.elements[n]?f.elements[n].value:'';
  return {project_id:g('project_id'),type:g('type'),summary:g('summary'),description:g('description'),priority:g('priority'),assignee:g('assignee'),parent_id:g('parent_id'),sprint_id:g('sprint_id'),story_points:g('story_points'),original_estimate:g('original_estimate'),labels:g('labels'),components:g('components'),due:g('due')};
}
function drawCreate(v){
  const p=projById(v.project_id);
  const epics=S.issues.filter(i=>i.project_id===p.id&&i.type==='epic');
  const parents=S.issues.filter(i=>i.project_id===p.id&&['story','task','bug'].includes(i.type));
  const sprints=S.sprints.filter(s=>s.project_id===p.id&&s.state!=='closed');
  const sub=v.type==='subtask';
  modalEl().innerHTML=overlay(`<form id="createForm" class="stack tight">
    <h2>Create issue</h2>
    <div class="g2"><label class="f">Project<select name="project_id" data-recreate>${opts(activeProjects().map(x=>[x.id,x.name+' ('+x.key+')']),v.project_id)}</select></label>
      <label class="f">Issue type<select name="type" data-recreate>${opts(TYPES.map(t=>[t[0],t[1]]),v.type)}</select></label></div>
    <label class="f">Summary<input name="summary" required maxlength="200" value="${esc(v.summary)}" autofocus></label>
    <label class="f">Description<textarea name="description">${esc(v.description)}</textarea></label>
    <div class="g2"><label class="f">Priority<select name="priority">${opts(PRIS.map(x=>[x[0],x[1]]),v.priority)}</select></label>
      <label class="f">Assignee<select name="assignee">${peopleOpts(v.assignee,'Unassigned')}</select></label>
      ${sub?`<label class="f">Parent issue<select name="parent_id" required>${opts(parents.map(x=>[x.id,x.key+' '+x.summary]),v.parent_id,'Choose')}</select></label>`:v.type==='epic'?'<input type="hidden" name="parent_id" value="">':`<label class="f">Epic<select name="parent_id">${opts(epics.map(x=>[x.id,x.summary]),v.parent_id,'None')}</select></label>`}
      ${v.type==='epic'?'<input type="hidden" name="sprint_id" value="">':`<label class="f">Sprint<select name="sprint_id">${opts(sprints.map(s=>[s.id,s.name+(s.state==='active'?' (active)':'')]),v.sprint_id,'Backlog')}</select></label>`}
      <label class="f">Story points<input name="story_points" type="number" min="0" step="0.5" value="${esc(v.story_points)}"></label>
      <label class="f">Estimate (hours)<input name="original_estimate" type="number" min="0" step="0.25" value="${esc(v.original_estimate)}"></label>
      <label class="f">Due date<input name="due" type="date" value="${esc(v.due)}"></label>
      <label class="f">Labels<input name="labels" value="${esc(v.labels)}" placeholder="comma, separated"></label>
      <label class="f">Components<input name="components" list="dl-c2" value="${esc(v.components)}" placeholder="${esc((p.components||[]).join(', '))}"><datalist id="dl-c2">${(p.components||[]).map(c=>`<option value="${esc(c)}">`).join('')}</datalist></label></div>
    <div class="row between"><label class="row" style="font-weight:400"><input type="checkbox" id="another"> Create another</label>
      <div class="row"><button class="btn ghost" type="button" data-act="closemodal">Cancel</button><button class="btn" type="submit">Create</button></div></div>
  </form>`);
  setTimeout(()=>{const s=$('#createForm [name=summary]');s&&s.focus()},30);
}
async function submitCreate(){
  const v=readCreate();
  if(v.type==='subtask'&&!v.parent_id){toast('Choose a parent issue for the sub-task');return}
  const row=await createIssue({...v,labels:csvList(v.labels),components:csvList(v.components)});
  if(!row)return;
  toast(row.key+' created');
  if($('#another')&&$('#another').checked){drawCreate({...v,summary:'',description:''});$('#another').checked=true;return}
  closeModal();
}

/* ---------- sprints ---------- */
function openSprintModal(kind,id){
  const s=id?sprintById(id):null;
  S.modal={type:'sprint',kind,id};
  if(kind==='complete'){
    const issues=S.issues.filter(i=>i.sprint_id===s.id&&i.type!=='epic');
    const done=issues.filter(isDone),open=issues.filter(i=>!isDone(i));
    const future=S.sprints.filter(x=>x.project_id===s.project_id&&x.state==='future');
    modalEl().innerHTML=overlay(`<form id="sprintForm" class="stack tight"><h2>Complete ${esc(s.name)}</h2>
      <div class="stats"><div class="stat"><b>${done.length}</b><span>Done</span></div><div class="stat"><b>${open.length}</b><span>Not done</span></div><div class="stat"><b>${points(done)}</b><span>Points done</span></div></div>
      ${open.length?`<label class="f">Move the ${open.length} unfinished issue${open.length>1?'s':''} to<select name="to"><option value="backlog">Backlog</option>${future.map(x=>`<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('')}</select></label>`:'<p class="sub">Everything is done.</p>'}
      <div class="row"><button class="btn" type="submit">Complete sprint</button><button class="btn ghost" type="button" data-act="closemodal">Cancel</button></div></form>`);
    return;
  }
  const start=kind==='start'?todayStr():(s.start_date||'');
  const end=kind==='start'?ymd(addDays(new Date(),13)):(s.end_date||'');
  modalEl().innerHTML=overlay(`<form id="sprintForm" class="stack tight"><h2>${kind==='start'?'Start':'Edit'} sprint</h2>
    <label class="f">Name<input name="name" required value="${esc(s.name)}"></label>
    <label class="f">Goal<textarea name="goal" style="min-height:60px">${esc(s.goal)}</textarea></label>
    <div class="g2"><label class="f">Start<input type="date" name="start" value="${esc(start)}"${kind==='start'?' required':''}></label><label class="f">End<input type="date" name="end" value="${esc(end)}"${kind==='start'?' required':''}></label></div>
    <div class="row between"><div class="row"><button class="btn" type="submit">${kind==='start'?'Start sprint':'Save'}</button><button class="btn ghost" type="button" data-act="closemodal">Cancel</button></div>
    ${kind==='edit'?'<button class="btn ghost" type="button" data-act="delsprint">Delete sprint</button>':''}</div></form>`);
}
async function submitSprint(){
  const m=S.modal,f=$('#sprintForm').elements;
  if(m.kind==='complete'){await completeSprint(m.id,f.to?f.to.value:'backlog');closeModal();toast('Sprint completed');return}
  const vals={name:f.name.value.trim()||'Sprint',goal:f.goal.value.trim(),start:f.start.value||null,end:f.end.value||null};
  if(vals.start&&vals.end&&vals.end<vals.start){toast('The end date is before the start date');return}
  if(m.kind==='start'){if(await startSprint(m.id,vals)){closeModal();location.hash='#/board/'+projById(sprintById(m.id).project_id).key;toast('Sprint started')}}
  else{await patchSprint(m.id,{name:vals.name,goal:vals.goal,start_date:vals.start,end_date:vals.end});closeModal()}
}

/* ---------- project status and Weekly summary ---------- */
function openRag(id){
  const p=projById(id);S.modal={type:'rag',id};
  modalEl().innerHTML=overlay(`<form id="ragForm" class="stack tight"><h2>${esc(p.name)} status</h2>
    ${['green','amber','red'].map(k=>`<label class="row" style="font-weight:500"><input type="radio" name="rag" value="${k}"${p.rag===k?' checked':''}> <span class="rag ${k}"><i></i>${RAG_LABEL[k]}</span></label>`).join('')}
    <label class="f">One line for stakeholders<textarea name="note" style="min-height:60px" maxlength="300">${esc(p.rag_note)}</textarea></label>
    <div class="row"><button class="btn" type="submit">Save</button><button class="btn ghost" type="button" data-act="closemodal">Cancel</button></div></form>`);
}
function openFriday(){
  S.modal={type:'friday'};
  modalEl().innerHTML=overlay(`<div class="stack tight"><h2>Weekly summary</h2><p class="sub" style="margin:0">Built from the current issues and project statuses. Edit before sending.</p>
    <textarea id="fridayText" style="min-height:360px;font-family:ui-monospace,Consolas,monospace;font-size:12.5px">${esc(fridaySummary())}</textarea>
    <div class="row"><button class="btn" data-act="copyfriday">Copy</button><button class="btn ghost" data-act="closemodal">Close</button></div></div>`);
}

/* ---------- export (Jira-ready) ---------- */
const JIRA_STATUS={todo:'To Do',in_progress:'In Progress',in_review:'In Review',in_testing:'In Testing',blocked:'Blocked',done:'Done'};
const JIRA_TYPE={epic:'Epic',story:'Story',task:'Task',bug:'Bug',subtask:'Sub-task',spike:'Task'};
const csvCell=v=>{v=v==null?'':String(v);return /[",\r\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v};
const stamp=v=>{if(!v)return '';const d=new Date(v);return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())+' '+pad(d.getHours())+':'+pad(d.getMinutes())};
function download(name,mime,text){
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type:mime}));a.download=name;document.body.appendChild(a);a.click();
  setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},500);
}
async function allComments(){
  if(S.demo)return Object.values(S.comments).flat();
  try{return await fetchAll('issue_comments','created_at')}catch(e){toast('Comments could not be loaded for the export');return []}
}
async function exportCsv(list){
  const comments=await allComments();
  const cBy={};comments.forEach(c=>(cBy[c.issue_id]=cBy[c.issue_id]||[]).push(c));
  const maxL=Math.max(1,...list.map(i=>(i.labels||[]).length)),maxC=Math.max(1,...list.map(i=>(i.components||[]).length)),maxM=Math.max(0,...list.map(i=>(cBy[i.id]||[]).length));
  const sprintOf=i=>(sprintById(i.sprint_id)||{}).name||'';
  const head=['Issue key','Issue id','Project key','Project name','Issue Type','Summary','Status','Priority','Assignee','Reporter','Description',
    ...Array(maxL).fill('Labels'),...Array(maxC).fill('Component/s'),'Sprint','Epic Link','Parent id','Story point estimate','Original Estimate (hours)','Time spent (hours)','Due Date','Created','Updated','Resolved','Flagged',...Array(maxM).fill('Comment')];
  const rows=list.map(i=>{
    const p=projById(i.project_id),par=i.parent_id?issueById(i.parent_id):null;
    const ep=i.type==='subtask'?'':(par&&par.type==='epic'?par.key:'');
    const cm=(cBy[i.id]||[]).map(c=>`${stamp(c.created_at)};${(person(c.author)||{}).email||''};${c.body}`);
    return [i.key,i.number,p.key,p.name,JIRA_TYPE[i.type],i.summary,JIRA_STATUS[i.status],PRI_LABEL[i.priority],(person(i.assignee)||{}).email||'',(person(i.reporter)||{}).email||'',i.description,
      ...pad2(i.labels||[],maxL),...pad2(i.components||[],maxC),sprintOf(i),ep,i.type==='subtask'&&par?par.number:'',i.story_points??'',i.original_estimate??'',Math.round(loggedHours(i.id)*100)/100||'',i.due||'',stamp(i.created_at),stamp(i.updated_at),stamp(i.resolved_at),i.flagged?'Impediment':'',...pad2(cm,maxM)];
  });
  const csv='﻿'+[head,...rows].map(r=>r.map(csvCell).join(',')).join('\r\n');
  download('tracker-export-'+todayStr()+'.csv','text/csv;charset=utf-8',csv);
  toast(list.length+' issues exported');
}
const pad2=(a,n)=>[...a,...Array(Math.max(0,n-a.length)).fill('')];
async function exportBackup(){
  const comments=await allComments();
  const out={exported_at:new Date().toISOString(),people:Object.values(S.people),projects:S.projects,sprints:S.sprints,issues:S.issues,comments,worklogs:S.worklogs,links:S.links};
  download('tracker-backup-'+todayStr()+'.json','application/json',JSON.stringify(out,null,2));
  toast('Backup downloaded');
}

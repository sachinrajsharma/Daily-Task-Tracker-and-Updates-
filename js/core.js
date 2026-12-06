'use strict';
/* Tracker and Updates core: constants, state, helpers, data layer (Supabase or in-memory sample), mutations. */

const STATUSES=[['todo','To Do'],['in_progress','In Progress'],['in_review','In Review'],['in_testing','In Testing'],['blocked','Blocked'],['done','Done']];
const STATUS_LABEL=Object.fromEntries(STATUSES);
const TYPES=[['epic','Epic','E'],['story','Story','S'],['task','Task','T'],['bug','Bug','B'],['subtask','Sub-task','↳'],['spike','Spike','?']];
const TYPE_LABEL=Object.fromEntries(TYPES.map(t=>[t[0],t[1]]));
const TYPE_GLYPH=Object.fromEntries(TYPES.map(t=>[t[0],t[2]]));
const PRIS=[['highest','Highest','▲▲'],['high','High','▲'],['medium','Medium','='],['low','Low','▼'],['lowest','Lowest','▼▼']];
const PRI_LABEL=Object.fromEntries(PRIS.map(p=>[p[0],p[1]]));
const PRI_GLYPH=Object.fromEntries(PRIS.map(p=>[p[0],p[2]]));
const PRI_ORDER={highest:0,high:1,medium:2,low:3,lowest:4};
const ROLES=[['manager','Admin'],['developer','Developer'],['qa','QA'],['viewer','Viewer']];
const ROLE_LABEL=Object.fromEntries(ROLES);
const RAG_LABEL={green:'On track',amber:'At risk',red:'Off track'};
const AV_COLORS=['#2563c9','#c26a0a','#7a4fc7','#1f8a4c','#b3261e','#0e7490','#be185d','#a16207'];

const $=(s,r=document)=>r.querySelector(s);
const $$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad=n=>String(n).padStart(2,'0');
const ymd=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const todayStr=()=>ymd(new Date());
const parseYmd=s=>{const[a,b,c]=String(s).slice(0,10).split('-').map(Number);return new Date(a,b-1,c)};
const addDays=(d,n)=>{const x=new Date(d);x.setDate(x.getDate()+n);return x};
const mondayOf=d=>{const x=new Date(d);x.setHours(0,0,0,0);x.setDate(x.getDate()-((x.getDay()+6)%7));return x};
const fmtDay=s=>s?parseYmd(s).toLocaleDateString([], {day:'numeric',month:'short'}):'';
const fmtDayLong=s=>s?parseYmd(s).toLocaleDateString([], {weekday:'short',day:'numeric',month:'short'}):'';
const fmtWhen=v=>v?new Date(v).toLocaleString([], {day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}):'';
const fmtTime=v=>new Date(v).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'});
const T=v=>v?Date.parse(v):0;
const uuid=()=>crypto.randomUUID?crypto.randomUUID():'id-'+Math.random().toString(36).slice(2)+Date.now().toString(36);
const num=v=>{if(v===''||v==null)return null;const n=Number(v);return Number.isFinite(n)?n:null};
const sum=(a,f)=>a.reduce((s,x)=>s+(Number(f(x))||0),0);
const csvList=s=>String(s||'').split(',').map(x=>x.trim()).filter(Boolean);

/* ---------- state ---------- */
const S={
  demo:false,sb:null,me:null,role:'viewer',ready:false,err:'',
  people:{},projects:[],sprints:[],issues:[],worklogs:[],links:[],logs:[],logsLoaded:false,
  comments:{},history:{},        // per issue, loaded when an issue is opened
  route:{view:'dashboard',proj:null,issue:null},
  f:{q:'',assignee:'',type:'',epic:'',status:'',priority:'',mine:false,flagged:false,sort:'updated',dir:-1,quick:'',scope:'all',bscope:'sprint'},
  sprintView:{}, modal:null, pending:false, theme:null
};
const IX={issue:{},key:{},proj:{},projKey:{},sprint:{}};
function reindex(){
  IX.issue={};IX.key={};IX.proj={};IX.projKey={};IX.sprint={};
  S.issues.forEach(i=>{IX.issue[i.id]=i;IX.key[i.key]=i});
  S.projects.forEach(p=>{IX.proj[p.id]=p;IX.projKey[p.key]=p});
  S.sprints.forEach(s=>IX.sprint[s.id]=s);
}
const issueById=id=>IX.issue[id];
const issueByKey=k=>IX.key[String(k).toUpperCase()];
const projById=id=>IX.proj[id];
const projByKey=k=>IX.projKey[String(k||'').toUpperCase()];
const sprintById=id=>IX.sprint[id];
const person=id=>S.people[id];
const pname=id=>id&&S.people[id]?S.people[id].name:'Unassigned';
const initials=n=>String(n||'?').trim().split(/\s+/).map(w=>w[0]).slice(0,2).join('').toUpperCase();
const avColor=id=>AV_COLORS[[...String(id||'')].reduce((a,c)=>a+c.charCodeAt(0),0)%AV_COLORS.length];
const peopleList=()=>Object.values(S.people).sort((a,b)=>a.name.localeCompare(b.name));
const activeProjects=()=>S.projects.filter(p=>!p.archived).sort((a,b)=>a.name.localeCompare(b.name));

/* ---------- permissions ---------- */
const isAdmin=()=>S.role==='manager';
const canWrite=()=>S.role!=='viewer';
const canMarkDone=p=>!p||!p.qa_gate||S.role==='qa'||S.role==='manager';

/* ---------- derived ---------- */
const isDone=i=>i.status==='done';
const isOverdue=i=>!isDone(i)&&i.due&&i.due<todayStr();
const childrenOf=id=>S.issues.filter(i=>i.parent_id===id);
const epicOf=i=>{if(!i.parent_id)return null;const p=issueById(i.parent_id);if(!p)return null;if(p.type==='epic')return p;return p.parent_id?epicOf(p):null};
const loggedHours=id=>sum(S.worklogs.filter(w=>w.issue_id===id),w=>w.hours);
const activeSprint=pid=>S.sprints.find(s=>s.project_id===pid&&s.state==='active');
const sprintsOf=pid=>S.sprints.filter(s=>s.project_id===pid&&s.state!=='closed').sort((a,b)=>(a.state==='active'?-1:1)-(b.state==='active'?-1:1)||T(a.created_at)-T(b.created_at));
const byRank=(a,b)=>(a.rank||0)-(b.rank||0);
const points=list=>sum(list,i=>i.story_points);

/* ---------- toast / render scheduling ---------- */
let toastT;
function toast(m){const t=$('#toast');t.textContent=m;t.hidden=false;clearTimeout(toastT);toastT=setTimeout(()=>t.hidden=true,3200)}

/* ---------- data layer ---------- */
async function fetchAll(table,order){
  const out=[];
  for(let from=0;;from+=1000){
    let q=S.sb.from(table).select('*').range(from,from+999);
    if(order)q=q.order(order);
    const {data,error}=await q;
    if(error)throw error;
    out.push(...data);
    if(data.length<1000)break;
  }
  return out;
}
let loading=false;
async function loadAll(){
  if(S.demo||!S.sb||loading)return;
  loading=true;
  try{
    const [prof,projects,sprints,issues,worklogs,links]=await Promise.all([
      fetchAll('profiles'),fetchAll('projects'),fetchAll('sprints'),fetchAll('issues','created_at'),fetchAll('worklogs'),fetchAll('issue_links')]);
    S.people=Object.fromEntries(prof.map(p=>[p.id,p]));
    S.projects=projects;S.sprints=sprints;S.issues=issues;S.worklogs=worklogs;S.links=links;
    S.err='';reindex();S.ready=true;
  }catch(e){
    S.err=(e&&e.message)||'Could not load';
    if(/relation .* does not exist|schema cache|issues/i.test(S.err))S.err+=' Run supabase/002_jira_upgrade.sql in the Supabase SQL editor first.';
  }finally{loading=false}
  scheduleRender();
}
async function loadLogs(){
  if(S.demo||!S.sb)return;
  const {data,error}=await S.sb.from('daily_logs').select('*').order('log_date',{ascending:false});
  if(!error){S.logs=data;S.logsLoaded=true;scheduleRender()}
}
async function loadDetail(id){
  if(S.demo)return;
  const [c,h]=await Promise.all([
    S.sb.from('issue_comments').select('*').eq('issue_id',id).order('created_at'),
    S.sb.from('issue_history').select('*').eq('issue_id',id).order('at',{ascending:false}).limit(100)]);
  if(!c.error)S.comments[id]=c.data;
  if(!h.error)S.history[id]=h.data;
  if(S.modal&&S.modal.issue===id)drawIssueModal();
}

/* ---------- mutations ---------- */
function localHistory(id,field,oldV,newV){
  (S.history[id]=S.history[id]||[]).unshift({id:uuid(),issue_id:id,actor:S.me.id,field,old_value:oldV==null?null:String(oldV),new_value:newV==null?null:String(newV),at:new Date().toISOString()});
}
const AUDITED=['status','assignee','priority','type','sprint_id','parent_id','story_points','original_estimate','due','summary','flagged'];

async function updateIssue(id,patch){
  const it=issueById(id);if(!it)return false;
  if(!canWrite()){toast('You have view-only access');return false}
  if(patch.status==='done'&&it.status!=='done'&&!canMarkDone(projById(it.project_id))){
    toast('Only QA or an admin can move an issue to Done. Move it to In Testing instead.');return false}
  const before={...it};
  const now=new Date().toISOString();
  const changed=AUDITED.filter(f=>f in patch&&String(patch[f]??'')!==String(it[f]??''));
  Object.assign(it,patch,{updated_at:now});
  if('status' in patch)it.resolved_at=patch.status==='done'?(before.resolved_at&&before.status==='done'?before.resolved_at:now):null;
  if(S.demo){changed.forEach(f=>localHistory(id,f,before[f],it[f]))}
  scheduleRender();refreshModal(id,Object.keys(patch));
  if(S.demo)return true;
  const {error}=await S.sb.from('issues').update(patch).eq('id',id);
  if(error){Object.assign(it,before);toast(error.message);scheduleRender();refreshModal(id,['status','type','assignee','flagged']);return false}
  if(changed.length&&S.history[id])loadDetail(id);
  return true;
}
async function createIssue(f){
  if(!canWrite()){toast('You have view-only access');return null}
  const p=projById(f.project_id);if(!p){toast('Pick a project');return null}
  const row={id:uuid(),project_id:p.id,type:f.type||'task',summary:f.summary.trim(),description:f.description||'',status:'todo',
    priority:f.priority||'medium',assignee:f.assignee||null,reporter:S.me.id,parent_id:f.parent_id||null,sprint_id:f.sprint_id||null,
    story_points:num(f.story_points),original_estimate:num(f.original_estimate),labels:f.labels||[],components:f.components||[],due:f.due||null,
    flagged:false,blocked_reason:'',rank:0};
  if(!row.summary){toast('Summary is required');return null}
  if(S.demo){
    row.number=p.next_number++;row.key=p.key+'-'+row.number;
    row.rank=Math.max(0,...S.issues.filter(i=>i.project_id===p.id).map(i=>i.rank||0))+1000;
    row.created_at=row.updated_at=new Date().toISOString();row.resolved_at=null;
    S.issues.push(row);reindex();localHistory(row.id,'created',null,row.key);scheduleRender();return row;
  }
  const {data,error}=await S.sb.from('issues').insert(row).select().single();
  if(error){toast(error.message);return null}
  S.issues.push(data);reindex();scheduleRender();return data;
}
async function deleteIssue(id){
  const it=issueById(id);if(!it)return;
  S.issues=S.issues.filter(i=>i.id!==id);S.issues.forEach(i=>{if(i.parent_id===id)i.parent_id=null});reindex();scheduleRender();
  if(S.demo)return;
  const {error}=await S.sb.from('issues').delete().eq('id',id);
  if(error){toast(error.message);loadAll()}
}
async function addComment(id,body){
  body=body.trim();if(!body)return;
  const row={id:uuid(),issue_id:id,author:S.me.id,body,created_at:new Date().toISOString(),edited_at:null};
  (S.comments[id]=S.comments[id]||[]).push(row);drawIssueModal();
  if(S.demo)return;
  const {error}=await S.sb.from('issue_comments').insert(row);
  if(error){S.comments[id]=S.comments[id].filter(c=>c.id!==row.id);toast(error.message);drawIssueModal()}
}
async function deleteComment(issueId,cid){
  S.comments[issueId]=(S.comments[issueId]||[]).filter(c=>c.id!==cid);drawIssueModal();
  if(!S.demo){const {error}=await S.sb.from('issue_comments').delete().eq('id',cid);if(error){toast(error.message);loadDetail(issueId)}}
}
async function addWorklog(id,hours,date,note){
  const h=num(hours);if(!h||h<=0||h>24){toast('Enter hours between 0 and 24');return}
  const row={id:uuid(),issue_id:id,author:S.me.id,hours:h,work_date:date||todayStr(),note:note||'',created_at:new Date().toISOString()};
  S.worklogs.push(row);drawIssueModal();scheduleRender();
  if(S.demo)return;
  const {error}=await S.sb.from('worklogs').insert(row);
  if(error){S.worklogs=S.worklogs.filter(w=>w.id!==row.id);toast(error.message);drawIssueModal()}
}
async function deleteWorklog(wid){
  const w=S.worklogs.find(x=>x.id===wid);S.worklogs=S.worklogs.filter(x=>x.id!==wid);drawIssueModal();scheduleRender();
  if(!S.demo){const {error}=await S.sb.from('worklogs').delete().eq('id',wid);if(error){if(w)S.worklogs.push(w);toast(error.message);drawIssueModal()}}
}
async function addLink(from,to,type){
  if(from===to)return;
  if(S.links.some(l=>l.from_issue===from&&l.to_issue===to&&l.link_type===type))return;
  const row={id:uuid(),from_issue:from,to_issue:to,link_type:type,created_at:new Date().toISOString()};
  S.links.push(row);drawIssueModal();
  if(!S.demo){const {error}=await S.sb.from('issue_links').insert(row);if(error){S.links=S.links.filter(l=>l.id!==row.id);toast(error.message);drawIssueModal()}}
}
async function removeLink(id){
  const l=S.links.find(x=>x.id===id);S.links=S.links.filter(x=>x.id!==id);drawIssueModal();
  if(!S.demo){const {error}=await S.sb.from('issue_links').delete().eq('id',id);if(error){if(l)S.links.push(l);toast(error.message);drawIssueModal()}}
}

/* sprints */
async function createSprint(pid,name){
  const row={id:uuid(),project_id:pid,name:name||'Sprint',goal:'',start_date:null,end_date:null,state:'future',started_at:null,closed_at:null,created_at:new Date().toISOString()};
  S.sprints.push(row);reindex();scheduleRender();
  if(!S.demo){const {error}=await S.sb.from('sprints').insert(row);if(error){S.sprints=S.sprints.filter(s=>s.id!==row.id);reindex();toast(error.message);scheduleRender()}}
}
async function patchSprint(id,patch){
  const s=sprintById(id);if(!s)return false;const before={...s};
  Object.assign(s,patch);scheduleRender();
  if(S.demo)return true;
  const {error}=await S.sb.from('sprints').update(patch).eq('id',id);
  if(error){Object.assign(s,before);toast(error.message);scheduleRender();return false}
  return true;
}
async function startSprint(id,f){
  if(activeSprint(sprintById(id).project_id)){toast('Complete the current sprint first. Only one sprint can run at a time.');return false}
  return patchSprint(id,{name:f.name,goal:f.goal,start_date:f.start,end_date:f.end,state:'active',started_at:new Date().toISOString()});
}
async function completeSprint(id,moveTo){
  const open=S.issues.filter(i=>i.sprint_id===id&&!isDone(i));
  const ok=await patchSprint(id,{state:'closed',closed_at:new Date().toISOString()});
  if(!ok)return;
  const target=moveTo==='backlog'?null:moveTo;
  open.forEach(i=>{i.sprint_id=target});
  scheduleRender();
  if(!S.demo&&open.length){
    const {error}=await S.sb.from('issues').update({sprint_id:target}).in('id',open.map(i=>i.id));
    if(error){toast(error.message);loadAll()}
  }
}
async function deleteSprint(id){
  S.issues.forEach(i=>{if(i.sprint_id===id)i.sprint_id=null});
  S.sprints=S.sprints.filter(s=>s.id!==id);reindex();scheduleRender();
  if(!S.demo){const {error}=await S.sb.from('sprints').delete().eq('id',id);if(error){toast(error.message);loadAll()}}
}

/* projects and people (admin) */
async function saveProject(id,patch){
  const p=projById(id);if(!p)return;const before={...p};Object.assign(p,patch);scheduleRender();
  if(S.demo)return;
  const {error}=await S.sb.from('projects').update(patch).eq('id',id);
  if(error){Object.assign(p,before);toast(error.message);scheduleRender()}
}
async function createProject(key,name){
  key=key.trim().toUpperCase();name=name.trim();
  if(!/^[A-Z][A-Z0-9]{1,5}$/.test(key)){toast('Key: 2 to 6 capital letters or digits, starting with a letter');return}
  if(!name){toast('Name is required');return}
  if(projByKey(key)){toast('That key is already used');return}
  const row={id:uuid(),key,name,description:'',lead:S.me.id,default_assignee:null,components:[],color:'#3949ab',rag:'green',rag_note:'',qa_gate:true,next_number:1,archived:false,created_at:new Date().toISOString()};
  if(!S.demo){const {data,error}=await S.sb.from('projects').insert(row).select().single();if(error){toast(error.message);return}Object.assign(row,data)}
  S.projects.push(row);reindex();scheduleRender();toast('Project '+key+' created');
}
async function inviteUser(email,name,role){
  if(S.demo){
    const id=uuid();S.people[id]={id,email,name,role};scheduleRender();return true}
  const {error}=await S.sb.rpc('invite_user',{p_email:email,p_name:name,p_role:role});
  if(error){toast(error.message);return false}
  toast('Saved. They can now sign in with that email.');await loadAll();return true;
}

/* ---------- render scheduling (set by main.js) ---------- */
let renderFn=()=>{};
function setRenderer(fn){renderFn=fn}
function scheduleRender(){
  const a=document.activeElement;
  if(a&&/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)&&$('#view')&&$('#view').contains(a)&&a.dataset.keep!==undefined){S.pending=true;return}
  S.pending=false;renderFn();
}
document.addEventListener('focusout',()=>setTimeout(()=>{if(S.pending)scheduleRender()},80));

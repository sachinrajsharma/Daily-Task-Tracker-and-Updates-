'use strict';
/* Routing, page shell, events, sign-in and boot. */

const VIEWS={dashboard:vDashboard,board:vBoard,backlog:vBacklog,epics:vEpics,issues:vIssues,reports:vReports,standup:vStandup,settings:vSettings};
const NAV=[['dashboard','Dashboard',false],['board','Board',true],['backlog','Backlog',true],['epics','Epics',true],['issues','Issues',false],['reports','Reports',true],['standup','Daily updates',false],['settings','Settings',false]];
const PROJECT_VIEWS=new Set(['board','backlog','epics','reports']);
const appEl=$('#app');
let gate=null;

/* ---------- routing ---------- */
function parseHash(){
  const raw=location.hash.replace(/^#\/?/,'');const [path,query]=raw.split('?');
  const [view,proj]=path.split('/');
  return {view:VIEWS[view]?view:'dashboard',proj:proj||null,issue:query?(new URLSearchParams(query).get('i')||null):null};
}
function hashFor(r){
  let h='#/'+r.view+(r.proj?'/'+r.proj:'');
  if(r.issue)h+='?i='+encodeURIComponent(r.issue);
  return h;
}
function setHash(replace){
  const h=hashFor(S.route);
  if(location.hash===h)return;
  if(replace)history.replaceState(null,'',h);else location.hash=h;
}
function go(view,proj){S.route={view,proj:proj||null,issue:null};if(S.modal)closeModalQuiet();location.hash=hashFor(S.route)}
function closeModalQuiet(){S.modal=null;$('#modal').innerHTML=''}
function onHash(){
  if(gate)return;
  const r=parseHash(),prev=S.route;
  if(r.view!==prev.view||r.proj!==prev.proj)resetFilters();
  S.route={view:r.view,proj:r.proj,issue:r.issue};
  if(PROJECT_VIEWS.has(r.view)||r.proj){const p=curProject();if(p)localStorage.setItem('tracker.proj',p.key)}
  if(r.view==='standup'&&!S.logsLoaded)loadLogs();
  render();
  if(r.issue){if(!S.modal||S.modal.issue!==(issueByKey(r.issue)||{}).id)openIssue(r.issue,true)}
  else if(S.modal&&S.modal.type==='issue')closeModalQuiet();
}
window.addEventListener('hashchange',onHash);

/* ---------- shell ---------- */
function headerHtml(){
  const p=curProject(),view=S.route.view;
  const link=([k,l,pv])=>`<a href="${hashFor({view:k,proj:pv&&p?p.key:null})}"${view===k?' aria-current="page"':''}>${l}</a>`;
  return `<header class="bar"><div class="bar-in">
    <a class="brand" href="#/dashboard"><span class="mark">✓</span>Tracker and Updates</a>
    <label class="sr" for="proj-pick">Project</label>
    <select id="proj-pick" class="proj-pick" data-act="pickproj">${activeProjects().map(x=>`<option value="${esc(x.key)}"${p&&p.id===x.id?' selected':''}>${esc(x.name)}</option>`).join('')}</select>
    <nav class="nav" aria-label="Main">${NAV.map(link).join('')}</nav>
    <div class="bar-right">
      <form id="gsearch" role="search"><label class="sr" for="g-q">Search or jump to issue</label><input id="g-q" type="search" placeholder="Search or jump to key (/)" style="width:200px"></form>
      ${canWrite()?'<button class="btn" data-act="create">Create</button>':''}
      <button class="btn ghost sm" data-act="theme" title="Switch light or dark" aria-label="Switch theme">◐</button>
      <span class="row nowrap" style="gap:6px" title="${esc(S.me.email||'')}">${avatar(S.me.id)}<span class="sub hide-s">${esc(S.me.name)} · ${esc(ROLE_LABEL[S.role])}</span></span>
      ${S.demo?'':'<button class="btn ghost sm" data-act="signout">Sign out</button>'}
    </div></div></header>`;
}
function render(){
  if(gate){appEl.innerHTML=gate;return}
  if(!S.me)return;   // still signing in; the loading message stays
  const a=document.activeElement,fid=a&&a.id&&appEl.contains(a)?a.id:null;
  const ss=fid&&a.selectionStart!=null?[a.selectionStart,a.selectionEnd]:null;
  let body;
  try{body=VIEWS[S.route.view]()}catch(e){console.error(e);body='<div class="empty">Something went wrong drawing this page. Try reloading.</div>'}
  appEl.innerHTML=`${headerHtml()}${S.demo?demoBar():''}<main id="view">${S.err?`<div class="note warn" style="margin-bottom:12px">${esc(S.err)}</div>`:''}${body}</main>`;
  if(fid){const n=document.getElementById(fid);if(n){n.focus();if(ss&&n.setSelectionRange)try{n.setSelectionRange(ss[0],ss[1])}catch(e){}}}
}
setRenderer(render);

/* ---------- sign in ---------- */
const loginHtml=msg=>`<section class="login"><div class="panel stack">
  <div class="brand" style="font-size:20px"><span class="mark">✓</span>Tracker and Updates</div>
  <p class="sub" style="margin:0">Sign in with the email you were invited with.</p>
  <form id="loginForm" class="stack tight"><label class="f">Email<input id="lg-email" type="email" autocomplete="username" required></label>
   <label class="f">Password<input id="lg-pass" type="password" autocomplete="current-password"></label><button class="btn" type="submit">Sign in</button></form>
  <div class="sub">No password yet? <button type="button" class="btn ghost sm" data-act="sendlink">Email me a sign-in link</button></div>
  <div id="lg-msg" class="sub" role="status">${esc(msg||'')}</div>
  <hr style="border:0;border-top:1px solid var(--line);width:100%"><button type="button" class="btn ghost" data-act="demo">Explore the sample workspace</button></div></section>`;
async function doPassword(){
  const email=$('#lg-email').value.trim(),password=$('#lg-pass').value;
  if(!email||!password){$('#lg-msg').textContent='Enter your email and password.';return}
  $('#lg-msg').textContent='Signing in…';
  const {error}=await S.sb.auth.signInWithPassword({email,password});
  if(error){$('#lg-msg').textContent='Could not sign in: '+error.message;return}
  location.reload();
}
async function doSendLink(){
  const email=$('#lg-email').value.trim();if(!email){$('#lg-msg').textContent='Enter your email first.';return}
  $('#lg-msg').textContent='Sending…';
  const {error}=await S.sb.auth.signInWithOtp({email,options:{emailRedirectTo:location.origin+location.pathname}});
  $('#lg-msg').textContent=error?'Could not send the link: '+error.message:'Check your inbox for the sign-in link, then open it in this browser.';
}
async function doSignOut(){try{await S.sb.auth.signOut()}catch(e){}location.reload()}
function enterDemo(){
  S.demo=true;gate=null;buildDemo();S.me=S.people['u-alex'];S.role='manager';S.ready=true;
  if(!location.hash)location.hash='#/dashboard';
  onHash();render();
}

/* ---------- events ---------- */
const downIn=(e,sel)=>e.target.closest&&e.target.closest(sel);
document.addEventListener('click',async e=>{
  const t=e.target;
  const act=t.closest('[data-act]');
  if(act){
    const a=act.dataset.act;
    if(a==='ovclick'){if(t===act)closeModal();return}
    if(a==='closemodal'){closeModal();return}
    if(a==='create'){const d={};if(act.dataset.type)d.type=act.dataset.type;if(act.dataset.epic)d.parent_id=act.dataset.epic;openCreate(d);return}
    if(a==='pickproj')return;
    if(a==='theme'){setTheme(document.documentElement.dataset.theme==='dark'?'light':'dark');return}
    if(a==='signout'){doSignOut();return}
    if(a==='sendlink'){doSendLink();return}
    if(a==='demo'){enterDemo();return}
    if(a==='exitdemo'){location.reload();return}
    if(a==='demouser'){setDemoUser(act.dataset.id);return}
    if(a==='startsprint'){openSprintModal('start',act.dataset.id);return}
    if(a==='editsprint'){openSprintModal('edit',act.dataset.id);return}
    if(a==='completesprint'){openSprintModal('complete',act.dataset.id);return}
    if(a==='newsprint'){const p=curProject();if(p)await createSprint(p.id,p.key+' Sprint '+(S.sprints.filter(s=>s.project_id===p.id).length+1));return}
    if(a==='delsprint'){const id=S.modal.id;closeModal();if(confirm('Delete this sprint? Its issues go back to the backlog.'))deleteSprint(id);return}
    if(a==='assignme'){updateIssue(act.dataset.id,{assignee:S.me.id});return}
    if(a==='delissue'){if(confirm('Delete this issue and its comments for good? This cannot be undone.')){const id=act.dataset.id;closeModal();deleteIssue(id);toast('Issue deleted')}return}
    if(a==='copylink'){const u=location.origin+location.pathname+'#/board/?i='+act.dataset.key;try{await navigator.clipboard.writeText(u);toast('Link copied')}catch(x){toast(u)}return}
    if(a==='rmlink'){removeLink(act.dataset.id);return}
    if(a==='delcomment'){deleteComment(S.modal.issue,act.dataset.id);return}
    if(a==='delwork'){deleteWorklog(act.dataset.id);return}
    if(a==='rag'){openRag(act.dataset.id);return}
    if(a==='friday'){openFriday();return}
    if(a==='copyfriday'){const v=$('#fridayText').value;try{await navigator.clipboard.writeText(v);toast('Copied')}catch(x){$('#fridayText').select();toast('Press Ctrl+C to copy')}return}
    if(a==='exportcsv'){exportCsv(issuesFiltered());return}
    if(a==='exportall'){exportCsv(S.issues);return}
    if(a==='exportbackup'){exportBackup();return}
  }
  const open=t.closest('[data-open]');
  if(open&&!t.closest('select,input,textarea')){openIssue(open.dataset.open);return}
  const fl=t.closest('button[data-filter]');
  if(fl){const k=fl.dataset.filter;
    if(k==='clear')resetFilters();
    else if(k==='mine'||k==='flagged')S.f[k]=!S.f[k];
    else if(k==='quick')S.f.quick=fl.dataset.v;
    else S.f[k]=S.f[k]===fl.dataset.v?'':fl.dataset.v;
    render();return}
  const bs=t.closest('[data-bscope]');if(bs){S.f.bscope=bs.dataset.bscope;render();return}
  const sc=t.closest('[data-scope]');if(sc){S.f.scope=sc.dataset.scope;render();return}
  const so=t.closest('[data-sort]');if(so){const k=so.dataset.sort;if(S.f.sort===k)S.f.dir*=-1;else{S.f.sort=k;S.f.dir=1}render();return}
  const it=t.closest('[data-itab]');if(it){S.modal.tab=it.dataset.itab;drawIssueModal();return}
  const su=t.closest('[data-su]');if(su){S.su=su.dataset.su;render();return}
  const st=t.closest('[data-st]');if(st){S.st=st.dataset.st;render();return}
});
document.addEventListener('keydown',e=>{
  const typing=/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName);
  if(e.key==='Escape'&&S.modal){closeModal();return}
  if((e.key==='Enter'||e.key===' ')&&document.activeElement.matches&&document.activeElement.matches('[data-open][tabindex]')&&!typing){e.preventDefault();openIssue(document.activeElement.dataset.open);return}
  if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)&&document.activeElement.closest&&document.activeElement.closest('[data-commentform]')){document.activeElement.closest('form').requestSubmit();return}
  if(typing||S.modal||e.ctrlKey||e.metaKey||e.altKey)return;
  if(e.key==='c'&&canWrite()&&!gate){e.preventDefault();openCreate({})}
  else if(e.key==='/'){e.preventDefault();const g=$('#g-q');g&&g.focus()}
});
document.addEventListener('input',e=>{
  const el=e.target;
  if(el.matches&&el.matches('input[data-filter="q"]')){S.f.q=el.value;render()}
});
document.addEventListener('change',e=>{
  const el=e.target;
  if(el.id==='proj-pick'){const v=S.route.view;go(PROJECT_VIEWS.has(v)?v:'board',el.value);return}
  if(el.matches('select[data-filter]')){S.f[el.dataset.filter]=el.value;render();return}
  if(el.dataset.rsprint!==undefined){S.f.rsprint=el.value;render();return}
  if(el.dataset.suday!==undefined){S.suDay=el.value;render();return}
  if(el.dataset.recreate!==undefined){
    const v=readCreate();
    if(el.name==='project_id'){const p=projById(v.project_id);v.assignee=p.default_assignee||'';v.parent_id='';v.sprint_id='';v.components=''}
    if(el.name==='type'){v.parent_id=''}
    drawCreate(v);return}
  if(el.dataset.ifield&&S.modal&&S.modal.type==='issue'){issueFieldChange(el);return}
  if(el.dataset.pf){const pid=el.closest('[data-proj]').dataset.proj,k=el.dataset.pf;let v=el.type==='checkbox'?el.checked:el.value;
    if(k==='components')v=csvList(v);else if(k==='lead'||k==='default_assignee')v=v||null;else if(k==='name'&&!v.trim()){toast('Name cannot be empty');render();return}
    saveProject(pid,{[k]:v});return}
  if(el.dataset.role){const x=person(el.dataset.role);if(x)inviteUser(x.email,x.name,el.value);return}
  if(el.dataset.act==='pickproj'){return}
});
function issueFieldChange(el){
  const id=S.modal.issue,f=el.dataset.ifield,it=issueById(id);let v=el.type==='checkbox'?el.checked:el.value;
  if(f==='summary'){v=v.trim();if(!v){toast('Summary cannot be empty');el.value=it.summary;return}}
  else if(f==='story_points'||f==='original_estimate')v=num(v);
  else if(f==='labels'||f==='components')v=csvList(v);
  else if(['assignee','sprint_id','parent_id','due'].includes(f))v=v||null;
  else if(f==='description'||f==='blocked_reason')v=v.trim();
  if(JSON.stringify(v)===JSON.stringify(it[f]??(Array.isArray(v)?[]:null)))return;
  updateIssue(id,{[f]:v}).then(ok=>{if(ok===false)drawIssueModal()});
}
document.addEventListener('submit',async e=>{
  e.preventDefault();const f=e.target;
  if(f.id==='loginForm'){doPassword();return}
  if(f.id==='gsearch'){const q=$('#g-q').value.trim();if(!q)return;const it=issueByKey(q);
    if(it){openIssue(it.key)}else{resetFilters();S.f.q=q;S.f.scope='all';S.f.quick='';S.f.sort='updated';S.f.dir=-1;go('issues')}
    $('#g-q').value='';return}
  if(f.id==='createForm'){submitCreate();return}
  if(f.id==='sprintForm'){submitSprint();return}
  if(f.id==='ragForm'){const v=f.elements;saveProject(S.modal.id,{rag:v.rag.value,rag_note:v.note.value.trim()});closeModal();return}
  if(f.id==='logForm'){postLog();return}
  if(f.id==='projForm'){await createProject($('#np-key').value,$('#np-name').value);f.reset();return}
  if(f.id==='inviteForm'){if(await inviteUser($('#iv-email').value.trim(),$('#iv-name').value.trim(),$('#iv-role').value))f.reset();return}
  if(f.dataset.quick!==undefined){
    const input=f.querySelector('input'),p=curProject();if(!p||!input.value.trim())return;
    const sid=f.dataset.quick,type=f.querySelector('select').value;
    const row=await createIssue({project_id:p.id,type,summary:input.value,sprint_id:sid||null,assignee:p.default_assignee||null});
    if(row){toast(row.key+' created');setTimeout(()=>{const n=document.querySelector(`[data-quick="${sid}"] input`);n&&n.focus()},30)}
    return}
  if(f.dataset.commentform){const ta=f.querySelector('textarea');addComment(f.dataset.commentform,ta.value);return}
  if(f.dataset.workform){const x=f.elements;addWorklog(f.dataset.workform,x.h.value,x.d.value,x.n.value.trim());return}
  if(f.dataset.subform){const input=f.querySelector('input'),par=issueById(f.dataset.subform);if(!input.value.trim())return;
    const row=await createIssue({project_id:par.project_id,type:'subtask',summary:input.value,parent_id:par.id,sprint_id:par.sprint_id,assignee:par.assignee,priority:par.priority});
    if(row){input.value='';drawIssueModal()}return}
  if(f.dataset.linkform){const x=f.elements,o=issueByKey(x.k.value.trim());if(!o){toast('No issue with that key');return}addLink(f.dataset.linkform,o.id,x.t.value);return}
});

/* ---------- drag and drop ---------- */
let dragId=null;
document.addEventListener('dragstart',e=>{
  const el=e.target.closest&&e.target.closest('[data-drag="issue"]');if(!el||!canWrite()){return}
  dragId=el.dataset.id;e.dataTransfer.setData('text/plain',dragId);e.dataTransfer.effectAllowed='move';setTimeout(()=>el.classList.add('dragging'),0);
});
document.addEventListener('dragend',()=>{dragId=null;$$('.dragging,.over,.dropbefore').forEach(n=>n.classList.remove('dragging','over','dropbefore'))});
document.addEventListener('dragover',e=>{
  if(!dragId)return;
  const zone=e.target.closest('[data-dropstatus],[data-dropsprint]');if(!zone)return;
  e.preventDefault();e.dataTransfer.dropEffect='move';
  $$('.over,.dropbefore').forEach(n=>n.classList.remove('over','dropbefore'));
  zone.classList.add('over');
  const row=e.target.closest('.irow[data-id]');if(row&&row.dataset.id!==dragId&&zone.dataset.dropsprint!==undefined)row.classList.add('dropbefore');
});
document.addEventListener('drop',e=>{
  if(!dragId)return;
  const zone=e.target.closest('[data-dropstatus],[data-dropsprint]');if(!zone)return;
  e.preventDefault();const id=dragId;dragId=null;
  $$('.dragging,.over,.dropbefore').forEach(n=>n.classList.remove('dragging','over','dropbefore'));
  const it=issueById(id);if(!it)return;
  if(zone.dataset.dropstatus){if(it.status!==zone.dataset.dropstatus)updateIssue(id,{status:zone.dataset.dropstatus});return}
  const sid=zone.dataset.dropsprint||null;
  const sibs=S.issues.filter(i=>i.project_id===it.project_id&&i.type!=='epic'&&i.id!==id&&(sid?i.sprint_id===sid:(!i.sprint_id&&!isDone(i)))).sort(byRank);
  const row=e.target.closest('.irow[data-id]');let rank;
  const idx=row?sibs.findIndex(i=>i.id===row.dataset.id):-1;
  if(idx>=0){const prev=sibs[idx-1];rank=prev?(prev.rank+sibs[idx].rank)/2:sibs[idx].rank-1000}
  else rank=(sibs.length?sibs[sibs.length-1].rank:0)+1000;
  const patch={rank};if((it.sprint_id||null)!==sid)patch.sprint_id=sid;
  updateIssue(id,patch);
});

/* ---------- theme and boot ---------- */
function setTheme(t){document.documentElement.dataset.theme=t;localStorage.setItem('tracker.theme',t)}
(function(){const s=localStorage.getItem('tracker.theme');setTheme(s||(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'))})();

async function init(){
  const CFG=window.TRACKER_CONFIG||{};
  if(/[?&]demo\b/.test(location.search)){enterDemo();return}
  if(!CFG.SUPABASE_URL||!CFG.SUPABASE_ANON_KEY||!window.supabase){
    gate=`<section class="login"><div class="empty"><h2>Setup not finished</h2><p>Add the Supabase project URL and key to config.js, and check the page can reach the internet.</p><button class="btn ghost" data-act="demo">Explore the sample workspace</button></div></section>`;render();return}
  S.sb=window.supabase.createClient(CFG.SUPABASE_URL,CFG.SUPABASE_ANON_KEY);
  const {data:{session}}=await S.sb.auth.getSession();
  if(!session){gate=loginHtml();render();return}
  const {data:prof,error}=await S.sb.rpc('claim_profile');
  if(error){gate=`<section class="login"><div class="empty"><h2>Could not load your account</h2><p>${esc(error.message)}</p></div></section>`;render();return}
  if(!prof||!prof.id){gate=`<section class="login"><div class="panel stack"><h2>This email is not on the invite list</h2><p class="sub" style="margin:0">Signed in as ${esc(session.user.email||'')}. Ask an admin to add this address, then sign in again.</p><div><button class="btn ghost" data-act="signout">Sign out</button></div></div></section>`;render();return}
  S.me={id:prof.id,name:prof.name,email:prof.email,role:prof.role};S.role=prof.role;
  await loadAll();
  if(!location.hash)history.replaceState(null,'','#/dashboard');
  onHash();
  setInterval(()=>{if(!document.hidden&&!S.modal)loadAll()},45000);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!S.modal)loadAll()});
}
render();init();

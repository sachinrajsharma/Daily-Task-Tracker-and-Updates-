'use strict';
/* Small UI pieces shared by every view. */

const typeIcon=t=>`<span class="ti ${esc(t)}" title="${esc(TYPE_LABEL[t]||t)}" aria-label="${esc(TYPE_LABEL[t]||t)}">${esc(TYPE_GLYPH[t]||'T')}</span>`;
const priIcon=p=>`<span class="pri ${esc(p)}" title="${esc(PRI_LABEL[p]||p)} priority" aria-label="${esc(PRI_LABEL[p]||p)} priority">${esc(PRI_GLYPH[p]||'=')}</span>`;
const statusChip=s=>`<span class="status ${esc(s)}">${esc(STATUS_LABEL[s]||s)}</span>`;
function avatar(id,lg){
  const p=person(id);
  if(!p)return `<span class="av ${lg?'lg':''}" style="background:var(--surface2);color:var(--muted)" title="Unassigned" aria-label="Unassigned">?</span>`;
  return `<span class="av ${lg?'lg':''}" style="background:${avColor(id)}" title="${esc(p.name)}" aria-label="${esc(p.name)}">${esc(initials(p.name))}</span>`;
}
const keyLink=i=>`<span class="key">${esc(i.key)}</span>`;
const epicChip=i=>{const e=epicOf(i);return e?`<span class="chip epic" title="Epic: ${esc(e.summary)}">${esc(e.summary.length>22?e.summary.slice(0,21)+'…':e.summary)}</span>`:''};
const dueChip=i=>i.due?`<span class="chip ${isOverdue(i)?'late':''}">${isOverdue(i)?'Overdue · ':''}${esc(fmtDay(i.due))}</span>`:'';
const opts=(list,sel,blank)=>(blank!=null?`<option value="">${esc(blank)}</option>`:'')+list.map(([v,l])=>`<option value="${esc(v)}"${String(sel)===String(v)?' selected':''}>${esc(l)}</option>`).join('');
const peopleOpts=(sel,blank)=>opts(peopleList().filter(p=>p.role!=='viewer'||p.id===sel).map(p=>[p.id,p.name]),sel,blank);

function issueCard(i){
  const flag=i.flagged||i.status==='blocked';
  return `<article class="card${flag?' flag':''}" draggable="${canWrite()}" data-drag="issue" data-id="${esc(i.id)}" data-open="${esc(i.key)}" tabindex="0">
    <div class="sum">${esc(i.summary)}</div>
    ${epicChip(i)?`<div>${epicChip(i)}</div>`:''}
    <div class="foot">${typeIcon(i.type)}${keyLink(i)}${priIcon(i.priority)}${i.flagged?'<span class="chip bad" title="Flagged">⚑</span>':''}${dueChip(i)}
      <span class="sp row nowrap" style="gap:5px">${i.story_points!=null?`<span class="pts" title="Story points">${esc(i.story_points)}</span>`:''}${avatar(i.assignee)}</span></div>
  </article>`;
}
function issueRow(i){
  return `<div class="irow ${isDone(i)?'done':''}" draggable="${canWrite()}" data-drag="issue" data-id="${esc(i.id)}" data-open="${esc(i.key)}" tabindex="0">
    ${typeIcon(i.type)}${keyLink(i)}
    <span class="sum">${esc(i.summary)} ${epicChip(i)}</span>
    <span class="hide-s">${statusChip(i.status)}</span><span class="hide-s">${priIcon(i.priority)}</span>
    <span class="hide-s">${i.story_points!=null?`<span class="pts">${esc(i.story_points)}</span>`:'<span class="pts" style="opacity:.4">–</span>'}</span>
    ${avatar(i.assignee)}</div>`;
}

/* ---------- filtering ---------- */
function applyFilters(list,opt){
  const f=S.f,q=f.q.trim().toLowerCase(),me=S.me&&S.me.id;
  return list.filter(i=>{
    if(q&&!(i.key.toLowerCase().includes(q)||i.summary.toLowerCase().includes(q)||(i.labels||[]).some(l=>l.toLowerCase().includes(q))||(i.description||'').toLowerCase().includes(q)))return false;
    if(f.assignee==='__none'){if(i.assignee)return false}else if(f.assignee&&i.assignee!==f.assignee)return false;
    if(f.type&&i.type!==f.type)return false;
    if(f.status&&i.status!==f.status)return false;
    if(f.priority&&i.priority!==f.priority)return false;
    if(f.epic){const e=i.type==='epic'?i:epicOf(i);if(!e||e.id!==f.epic)return false}
    if(f.mine&&i.assignee!==me)return false;
    if(f.flagged&&!(i.flagged||i.status==='blocked'))return false;
    if(opt&&opt.quick){const k=f.quick;
      if(k==='my_open'&&!(i.assignee===me&&!isDone(i)))return false;
      if(k==='reported'&&i.reporter!==me)return false;
      if(k==='overdue'&&!isOverdue(i))return false;
      if(k==='blocked'&&!(i.status==='blocked'||i.flagged))return false;
      if(k==='unassigned'&&(i.assignee||isDone(i)))return false;
      if(k==='open'&&isDone(i))return false;
      if(k==='done_week'&&!(isDone(i)&&T(i.resolved_at)>Date.now()-7*864e5))return false;
      if(k==='new_week'&&!(T(i.created_at)>Date.now()-7*864e5))return false;
    }
    return true;
  });
}
function filterBar(p,o){
  o=o||{};
  const epics=p?S.issues.filter(i=>i.project_id===p.id&&i.type==='epic'):[];
  const avs=peopleList().filter(x=>x.role!=='viewer');
  return `<div class="filters">
    <input type="search" id="f-q" data-keep data-filter="q" placeholder="Search this view" value="${esc(S.f.q)}" aria-label="Search" style="width:190px">
    ${o.people!==false?`<div class="avs" role="group" aria-label="Filter by assignee">${avs.map(x=>`<button class="avbtn" data-filter="assignee" data-v="${esc(x.id)}" aria-pressed="${S.f.assignee===x.id}" title="${esc(x.name)}">${avatar(x.id)}</button>`).join('')}
      <button class="avbtn" data-filter="assignee" data-v="__none" aria-pressed="${S.f.assignee==='__none'}" title="Unassigned"><span class="av" style="background:var(--surface2);color:var(--muted)">?</span></button></div>`:''}
    <select data-filter="type" aria-label="Type">${opts(TYPES.filter(t=>o.epics||t[0]!=='epic').map(t=>[t[0],t[1]]),S.f.type,'All types')}</select>
    ${o.status?`<select data-filter="status" aria-label="Status">${opts(STATUSES,S.f.status,'All statuses')}</select>`:''}
    ${o.priority?`<select data-filter="priority" aria-label="Priority">${opts(PRIS.map(x=>[x[0],x[1]]),S.f.priority,'All priorities')}</select>`:''}
    ${epics.length?`<select data-filter="epic" aria-label="Epic">${opts(epics.map(e=>[e.id,e.summary]),S.f.epic,'All epics')}</select>`:''}
    <button class="pill" data-filter="mine" aria-pressed="${S.f.mine}">Only my issues</button>
    <button class="pill" data-filter="flagged" aria-pressed="${S.f.flagged}">Blocked or flagged</button>
    ${S.f.q||S.f.assignee||S.f.type||S.f.status||S.f.priority||S.f.epic||S.f.mine||S.f.flagged||S.f.quick?`<button class="linkbtn" data-filter="clear">Clear filters</button>`:''}
  </div>`;
}
function resetFilters(){Object.assign(S.f,{q:'',assignee:'',type:'',epic:'',status:'',priority:'',mine:false,flagged:false,quick:''})}

/* ---------- tiny SVG charts ---------- */
function lineChart(o){ // o: {w,h,days:[labels],series:[{name,color,vals,dash}],max}
  const w=o.w||560,h=o.h||220,m={l:36,r:10,t:10,b:26},iw=w-m.l-m.r,ih=h-m.t-m.b,n=o.days.length;
  const max=Math.max(1,o.max||Math.max(...o.series.flatMap(s=>s.vals.filter(v=>v!=null))));
  const X=i=>m.l+(n<=1?0:iw*i/(n-1)),Y=v=>m.t+ih-ih*v/max;
  const ticks=[0,.25,.5,.75,1].map(t=>Math.round(max*t));
  const every=Math.ceil(n/8);
  return `<svg class="chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(o.label||'Chart')}" style="width:100%;height:auto">
   ${ticks.map(t=>`<line class="gl" x1="${m.l}" x2="${w-m.r}" y1="${Y(t)}" y2="${Y(t)}"/><text x="${m.l-6}" y="${Y(t)+4}" text-anchor="end">${t}</text>`).join('')}
   ${o.days.map((d,i)=>i%every===0?`<text x="${X(i)}" y="${h-8}" text-anchor="middle">${esc(d)}</text>`:'').join('')}
   ${o.series.map(s=>{const pts=s.vals.map((v,i)=>v==null?null:`${X(i)},${Y(v)}`).filter(Boolean);
     return pts.length?`<polyline fill="none" stroke="${s.color}" stroke-width="2.2" ${s.dash?'stroke-dasharray="5 4"':''} points="${pts.join(' ')}"/>`:''}).join('')}
  </svg>
  <div class="row" style="gap:14px;font-size:12px">${o.series.map(s=>`<span class="row" style="gap:5px"><i style="width:14px;height:3px;background:${s.color};display:inline-block;border-radius:2px"></i>${esc(s.name)}</span>`).join('')}</div>`;
}
function barChart(o){ // o: {labels:[], series:[{name,color,vals}]}
  const w=o.w||560,h=o.h||220,m={l:36,r:10,t:10,b:26},iw=w-m.l-m.r,ih=h-m.t-m.b,n=o.labels.length,k=o.series.length;
  const max=Math.max(1,...o.series.flatMap(s=>s.vals));
  const gw=iw/Math.max(n,1),bw=Math.min(26,gw*.8/k);
  const Y=v=>m.t+ih-ih*v/max;
  const ticks=[0,.5,1].map(t=>Math.round(max*t));
  return `<svg class="chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(o.label||'Chart')}" style="width:100%;height:auto">
   ${ticks.map(t=>`<line class="gl" x1="${m.l}" x2="${w-m.r}" y1="${Y(t)}" y2="${Y(t)}"/><text x="${m.l-6}" y="${Y(t)+4}" text-anchor="end">${t}</text>`).join('')}
   ${o.labels.map((l,i)=>{const cx=m.l+gw*i+gw/2;
     return o.series.map((s,j)=>{const v=s.vals[i],x=cx-bw*k/2+bw*j;return `<rect x="${x}" y="${Y(v)}" width="${bw-2}" height="${Math.max(0,m.t+ih-Y(v))}" rx="2" fill="${s.color}"><title>${esc(s.name)}: ${v}</title></rect>`}).join('')+
     `<text x="${cx}" y="${h-8}" text-anchor="middle">${esc(l)}</text>`}).join('')}
  </svg>
  <div class="row" style="gap:14px;font-size:12px">${o.series.map(s=>`<span class="row" style="gap:5px"><i style="width:10px;height:10px;background:${s.color};display:inline-block;border-radius:2px"></i>${esc(s.name)}</span>`).join('')}</div>`;
}

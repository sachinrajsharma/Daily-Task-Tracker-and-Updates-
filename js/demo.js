'use strict';
/* Sample workspace. Nothing is saved or sent anywhere: it lets anyone try every screen and every role without signing in. */

function buildDemo(){
  const now=Date.now(),DAY=864e5;
  const ago=(d,h)=>new Date(now-d*DAY-(h||0)*36e5).toISOString();
  const ahead=d=>ymd(new Date(now+d*DAY));
  const P={alex:'u-alex',priya:'u-priya',sam:'u-sam',jordan:'u-jordan',taylor:'u-taylor'};
  S.people={
    [P.alex]:{id:P.alex,name:'Alex Morgan',email:'alex@example.com',role:'manager'},
    [P.priya]:{id:P.priya,name:'Priya Nair',email:'priya@example.com',role:'developer'},
    [P.sam]:{id:P.sam,name:'Sam Carter',email:'sam@example.com',role:'qa'},
    [P.jordan]:{id:P.jordan,name:'Jordan Lee',email:'jordan@example.com',role:'qa'},
    [P.taylor]:{id:P.taylor,name:'Taylor Brooks',email:'taylor@example.com',role:'viewer'}};
  const proj=[['WEB','Web Platform','#3949ab',P.sam,'green','Release candidate on track.'],
    ['API','API and Backend','#7a4fc7',P.jordan,'amber','Waiting on third-party credentials.'],
    ['APP','Mobile App','#be185d',P.sam,'amber','App store review pending.'],
    ['MKT','Marketing Site','#c26a0a',P.jordan,'green',''],
    ['DSG','Design System','#0e7490',null,'red','No owner assigned yet.'],
    ['INF','Infrastructure','#475569',P.priya,'green','']];
  S.projects=proj.map(([key,name,color,da,rag,note])=>({id:'p-'+key,key,name,description:'',lead:P.alex,default_assignee:da,components:['Frontend','Backend','Design'].slice(0,key==='INF'?2:3),color,rag,rag_note:note,qa_gate:true,next_number:1,archived:false,created_at:ago(60)}));
  S.sprints=[];S.issues=[];S.worklogs=[];S.links=[];S.comments={};S.history={};
  const sp=(pk,name,state,s,e,goal)=>{const x={id:'s-'+pk+'-'+name,project_id:'p-'+pk,name,goal:goal||'',start_date:ahead(s),end_date:ahead(e),state,started_at:state==='future'?null:ago(-s),closed_at:state==='closed'?ago(-e):null,created_at:ago(40)};S.sprints.push(x);return x};
  const s1=sp('WEB','Sprint 1','closed',-28,-15,'Sign-up and onboarding'),s2=sp('WEB','Sprint 2','closed',-14,-1,'Search and profile'),
        s3=sp('WEB','Sprint 3','active',-6,8,'Relevance scoring v1 and release candidate'),s4=sp('WEB','Sprint 4','future',9,22,'');
  const a1=sp('API','Sprint 1','active',-4,10,'Public API v1 end to end');
  const projById0=pk=>S.projects.find(p=>p.key===pk);
  const mk=(pk,type,summary,status,pri,asg,o)=>{
    o=o||{};const p=projById0(pk);const n=p.next_number++;
    const it={id:'i-'+pk+n,project_id:p.id,number:n,key:pk+'-'+n,type,summary,description:o.desc||'',status,priority:pri,assignee:asg,reporter:o.rep||P.alex,
      parent_id:o.epic||o.parent||null,sprint_id:o.sprint?o.sprint.id:null,story_points:o.pts??null,original_estimate:o.est??null,labels:o.labels||[],components:o.comps||[],
      due:o.due||null,flagged:!!o.flag,blocked_reason:o.reason||'',rank:n*1000,resolved_at:status==='done'?ago(o.res??1):null,legacy_task_id:null,created_at:ago(o.age??10),updated_at:ago(o.upd??1)};
    S.issues.push(it);S.history[it.id]=[{id:'h'+pk+n,issue_id:it.id,actor:it.reporter,field:'created',old_value:null,new_value:it.key,at:it.created_at}];return it};

  // Web Platform: the busy project with an active sprint
  const eAuth=mk('WEB','epic','Accounts and onboarding','in_progress','high',P.priya,{age:40,desc:'Everything a new user touches in their first five minutes.'});
  const eRec=mk('WEB','epic','Search and recommendations','in_progress','highest',P.priya,{age:30,desc:'Rank results by relevance to the person searching.'});
  const eRel=mk('WEB','epic','Launch readiness','todo','medium',P.alex,{age:20});
  mk('WEB','story','Email sign-up with verification','done','high',P.priya,{epic:eAuth.id,sprint:s1,pts:5,est:12,age:35,res:24});
  mk('WEB','story','Profile completion wizard','done','medium',P.priya,{epic:eAuth.id,sprint:s1,pts:8,est:20,age:35,res:18});
  mk('WEB','story','Search with filters','done','high',P.priya,{epic:eRec.id,sprint:s2,pts:8,est:18,age:25,res:6});
  mk('WEB','bug','Avatar upload fails on large photos','done','medium',P.priya,{sprint:s2,pts:2,est:3,age:20,res:5});
  mk('WEB','story','Relevance scoring v1','in_progress','highest',P.priya,{epic:eRec.id,sprint:s3,pts:8,est:20,age:12,upd:0,comps:['Backend'],due:ahead(5)});
  mk('WEB','story','Results page','in_review','high',P.priya,{epic:eRec.id,sprint:s3,pts:5,est:10,age:9,comps:['Frontend']});
  mk('WEB','bug','Password reset email lands in spam','in_testing','high',P.priya,{sprint:s3,pts:3,est:4,age:8,labels:['email']});
  mk('WEB','task','Set up staging environment','done','medium',P.priya,{sprint:s3,pts:3,est:6,age:9,res:3});
  mk('WEB','bug','Crash when profile photo is removed','blocked','highest',P.priya,{sprint:s3,pts:2,est:2,age:5,flag:true,reason:'Needs the new storage bucket from Infrastructure.',comps:['Backend']});
  mk('WEB','story','Saved searches','todo','medium',null,{epic:eRec.id,sprint:s3,pts:5,age:7});
  mk('WEB','task','Write release notes','todo','low',P.alex,{epic:eRel.id,sprint:s3,pts:1,age:6,due:ahead(7)});
  mk('WEB','story','Notification preferences','todo','medium',null,{sprint:s4,pts:5,age:6});
  mk('WEB','story','Referral links','todo','low',null,{pts:3,age:4});
  mk('WEB','task','Accessibility pass on sign-up','todo','medium',null,{epic:eAuth.id,pts:3,age:3});
  mk('WEB','bug','Date picker off by one in some time zones','todo','high',null,{age:2,due:ahead(-1)});
  // API
  const aE=mk('API','epic','Public API v1','in_progress','high',P.priya,{age:15});
  mk('API','story','Request validation layer','in_progress','high',P.priya,{epic:aE.id,sprint:a1,pts:8,age:6,est:16});
  mk('API','task','Payment provider integration','blocked','highest',P.priya,{epic:aE.id,sprint:a1,pts:5,age:6,flag:true,reason:'Provider credentials not received. Needs a decision from the sponsor.'});
  mk('API','spike','Evaluate rate-limiting libraries','done','medium',P.priya,{sprint:a1,pts:3,age:6,res:2});
  mk('API','story','Audit log storage','todo','medium',null,{epic:aE.id,sprint:a1,pts:5,age:5});
  mk('API','bug','Pagination skips a row on the last page','todo','high',null,{age:2});
  // Mobile, marketing, design, infrastructure
  mk('APP','story','App store listing and screenshots','in_progress','high',P.sam,{age:10,flag:true,reason:'Store review pending since Monday.',due:ahead(2)});
  mk('APP','bug','Back button exits the app during onboarding','todo','high',P.priya,{age:3});
  mk('APP','story','Offline mode for saved items','in_review','medium',P.priya,{pts:8,age:14});
  mk('MKT','task','Refresh homepage hero','in_progress','medium',P.jordan,{age:7});
  mk('MKT','task','Fix broken footer links','done','low',P.jordan,{age:9,res:4});
  mk('MKT','task','Publish the December content calendar','todo','medium',null,{age:6});
  mk('DSG','story','Date picker component','todo','high',null,{age:12,due:ahead(-3)});
  mk('DSG','task','Document colour tokens','todo','medium',null,{age:8});
  mk('INF','task','Rotate the database service key','todo','highest',P.priya,{age:2,due:ahead(1)});
  mk('INF','task','Move repositories to the organisation account','in_progress','medium',P.alex,{age:11});
  mk('INF','bug','Staging deploy fails on cold start','in_review','high',P.priya,{age:5});
  // links, comments, work logs
  const byKey=k=>S.issues.find(i=>i.key===k);
  const crash=byKey('WEB-12');
  S.links.push({id:'l1',from_issue:byKey('INF-3').id,to_issue:crash.id,link_type:'blocks',created_at:ago(2)});
  S.comments[crash.id]=[{id:'c1',issue_id:crash.id,author:P.priya,body:'Reproduced. The storage call throws when the path is empty. The fix is ready but needs the new bucket.',created_at:ago(2),edited_at:null},
    {id:'c2',issue_id:crash.id,author:P.alex,body:'I will ask for the bucket today.',created_at:ago(1),edited_at:null}];
  [['WEB-8',P.priya,5],['WEB-8',P.priya,6],['WEB-9',P.priya,4],['WEB-10',P.priya,3],['API-5',P.priya,6],['APP-3',P.priya,4],['WEB-11',P.sam,2]].forEach(([k,a,h],n)=>
    S.worklogs.push({id:'w'+n,issue_id:byKey(k).id,author:a,hours:h,work_date:ymd(new Date(now-(n%5)*DAY)),note:'',created_at:ago(n%5)}));
  S.logs=[{owner:P.priya,log_date:todayStr(),done_text:'First pass of relevance scoring.',plan_text:'Finish scoring, then address review comments on the results page.',blockers_text:'Need the storage bucket (WEB-12).',hours:7,created_at:ago(0,2),updated_at:ago(0,2)}];
  S.logsLoaded=true;S.invites=[];
  reindex();
}
function setDemoUser(id){
  S.me=S.people[id];S.role=S.me.role;scheduleRender();
}
function demoBar(){
  return `<div class="demo-bar"><b>Sample workspace.</b> Nothing here is real or saved. View as:
    ${['u-alex','u-priya','u-sam','u-taylor'].map(id=>`<button class="pill" data-act="demouser" data-id="${id}" aria-pressed="${S.me.id===id}">${esc(S.people[id].name.split(' ')[0])} (${esc(ROLE_LABEL[S.people[id].role])})</button>`).join('')}
    <button class="linkbtn" data-act="exitdemo">Exit sample</button></div>`;
}

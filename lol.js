{
"use strict";
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const slug=s=>String(s).toLowerCase().replace(/&/g,'and').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')||'x';
const hsh=s=>{let h=5381;for(let i=0;i<s.length;i++)h=((h*33)^s.charCodeAt(i))>>>0;return h.toString(36)};
const clone=o=>JSON.parse(JSON.stringify(o));
const RM=matchMedia('(prefers-reduced-motion: reduce)').matches;
const isAct=n=>n.t==='T'||n.t==='C'||(n.t==='U'&&!n.exp);
const TYPES=[['T','Step'],['C','Step That Opens a Diagram'],['S','Start'],['E','End'],['I','Event Along the Way'],['X','Decision (One Path)'],['O','Choice (One or More Paths)'],['P','All Paths at Once'],['V','Wait for an Event']];
const nodeKind=t=>({S:'Start',E:'End',I:'Event',B:'Event',X:'Decision',O:'Choice',P:'All paths',V:'Wait for an event',U:'Group'}[t]||'Step');
const LC={pre:'var(--l-pre)',orig:'var(--l-orig)',sec:'var(--l-sec)',serv:'var(--l-serv)',sup:'var(--l-sup)'};
const HEX={pre:'#74bfeb',orig:'#2477b8',sec:'#4f5fc7',serv:'#14486e',sup:'#2a9fb8'};

/* ---------------- defaults used when a model is first imported ---------------- */

/* ---------------- turning an imported file into the stored model ---------------- */
const SUFX=/(Community of Practice|Development Workgroup|Workgroup|COP|CoP|DWG)(\s*\((?:DWG|CoP|COP)\))?/g;
function canonWG(s){let t=String(s).replace(/\s+/g,' ').trim().replace(/^(and|the|by|of|for)\s+/i,'').replace(/\((?:DWG|PaVS|CoP|COP)\)\s*/g,'').replace(/\s*\(for [^)]*\)/ig,'').replace(/\s&\s/g,' and ').replace(/\bDocs to Data\b/,'Documents to Data').replace(/\s+(COP|CoP)$/,' Community of Practice').replace(/\s+DWG$/,' Development Workgroup').trim();
  return t.replace(/^emortgage/i,'eMortgage').replace(/^eheloc/i,'eHELOC')}
function wgFromText(txt){const out=[];let last=0,m;SUFX.lastIndex=0;
  while((m=SUFX.exec(txt))){const seg=txt.slice(last,m.index);const words=seg.trim().split(/\s+/);const keep=[];
    for(let i=words.length-1;i>=0;i--){const w=words[i];if(/^[A-Z(]|^e[A-Z]|^&$|^and$|^of$/.test(w))keep.unshift(w);else break}
    while(keep.length&&/^(and|of|&)$/.test(keep[0]))keep.shift();
    if(keep.length&&keep.length<=7)out.push(canonWG(keep.join(' ')+' '+m[1]));last=m.index+m[0].length}
  return out}
function fromImport(raw){
  const procs={},docs={};
  for(const id in raw.procs){const p=clone(raw.procs[id]);procs[id]=p}
  for(const name in raw.docs){const d=raw.docs[name],out={name,s:[],wg:[],p:[]};const seenW=new Set();
    for(const sec of d.s||[]){
      if(sec.kind==='loc')continue;
      if(sec.kind==='wg'){let prose='';for(const b of sec.b){const links=(b.a||[]).filter(l=>/Community|Workgroup|COP|DWG|Group/i.test(l.t));
          const names=links.length?links.map(l=>({t:canonWG(l.t),h:l.h})):wgFromText(b.x).map(t=>({t}));
          names.forEach(w=>{const k=w.t.toLowerCase();if(!seenW.has(k)){seenW.add(k);out.wg.push(w)}});
          if(b.x.length>90)prose+=(prose?' ':'')+b.x}
        if(prose)out.wgNote=prose;continue}
      if(sec.kind==='mp'){for(const b of sec.b){if(b.a&&b.a.length===1)out.p.push({t:b.x.length<140?b.x:b.a[0].t,h:b.a[0].h});else if(b.a&&b.a.length>1)b.a.forEach(l=>out.p.push({t:l.t,h:l.h}));else out.p.push({t:b.x})}continue}
      out.s.push({k:sec.kind,t:sec.title,b:sec.b})}
    docs[name]=out}
  const byName={};Object.values(procs).forEach(p=>byName[p.name]=p.id);
  const nodeId=(pn,sn)=>{const p=procs[byName[pn]];if(!p)return null;const n=p.nodes.find(n=>n.n===sn);return n?[p.id,n.id]:null};
  /* the stages, Start Here text and transit map aren't in this public code: they're kept with the model in the private
     data. A diagram import keeps the ones already saved; with none saved, the stages come from the top diagram. */
  const base=(SV&&SV.meta)||M.meta||null;
  const map=base&&base.map?clone(base.map):{stations:[],lines:[],notes:[],route:[]};
  const meta={format:'mismo-lol-2',source:raw.meta&&raw.meta.source||'',imported:raw.meta&&raw.meta.imported||'',fixes:raw.meta&&raw.meta.fixes||[],root:raw.root,intro:base?base.intro||'':'',
    stages:(base&&base.stages?base.stages.map(s=>({...s,id:byName[s.name]||s.id||null})):((procs[raw.root]||{nodes:[]}).nodes.filter(n=>n.to&&procs[n.to]).map((n,i)=>({name:n.n,short:n.n,c:['pre','orig','sec','serv','sup'][i%5],intro:'',id:n.to})))),map};
  return {meta,procs,docs};
}

/* ---------------- the model: what's stored, plus unsaved changes ---------------- */
let SV={meta:null,procs:{},docs:{},sha:null,dsha:null},HIST=[],M={meta:null,procs:{},docs:{}};
let DP=new Set(),DD=new Set(),DMt=false,UNDO=[],editing=false,ready=false;
const P=id=>M.procs[id];const docOf=n=>n?M.docs[n]:null;
const hasWU=d=>!!d&&((d.s||[]).some(s=>s.k!=='def'&&(s.b||[]).length)||(d.wg||[]).length>0||(d.p||[]).length>0);const isWU=n=>hasWU(docOf(n));
function rebuild(){const m={meta:DMt?M.meta:SV.meta,procs:{...SV.procs},docs:{...SV.docs}};DP.forEach(id=>{if(M.procs[id])m.procs[id]=M.procs[id];else delete m.procs[id]});DD.forEach(n=>{if(M.docs[n])m.docs[n]=M.docs[n];else delete m.docs[n]});M=m;index()}
let PA={},STG={},BYNAME={};
function index(){PA={};STG={};BYNAME={};if(!M.meta)return;const root=M.meta.root;Object.values(M.procs).forEach(p=>BYNAME[p.name]=p.id);
  if(P(root)){PA[root]=[root];const q=[root];while(q.length){const k=q.shift(),p=P(k);for(const n of p.nodes){const t=n.to;if(t&&P(t)&&!PA[t]){PA[t]=PA[k].concat(t);q.push(t)}}}}
  (M.meta.stages||[]).forEach(s=>{if(s.id)STG[s.id]=s});}
const stageOf=k=>{const p=PA[k];if(!p)return null;const s=p[1];return s&&STG[s]?STG[s]:null};
const colOf=k=>{const s=stageOf(k);return s?HEX[s.c]:'#0d314c'};
const LITE=new Set(['#74bfeb']);
const wCache=new Map();
function weight(k,seen=new Set()){const ck=k;if(!seen.size&&wCache.has(ck))return wCache.get(ck);const p=P(k);if(!p||seen.has(k))return 1;const s2=new Set(seen).add(k);let w=0;
  for(const n of p.nodes){if(!isAct(n))continue;if(n.to&&P(n.to))w+=weight(n.to,s2);else w+=1}w=Math.max(w,1);if(!seen.size)wCache.set(ck,w);return w}
function descNames(k,seen=new Set()){const p=P(k),out=new Set();if(!p||seen.has(k))return out;seen.add(k);for(const n of p.nodes){if(!isAct(n))continue;if(n.to&&P(n.to))descNames(n.to,seen).forEach(x=>out.add(x));else if(n.n)out.add(n.n)}return out}
function allSteps(){const out=[];for(const k in M.procs){if(!PA[k])continue;M.procs[k].nodes.forEach(n=>{if(isAct(n)&&n.n)out.push({proc:k,id:n.id,name:n.n,t:n.t,to:n.to})})}return out}
function idx(){const wg={},pr={};for(const s of allSteps()){const d=docOf(s.name);if(!d)continue;(d.wg||[]).forEach(w=>{(wg[w.t]=wg[w.t]||{h:w.h,list:[]}).list.push(s);if(w.h&&!wg[w.t].h)wg[w.t].h=w.h});(d.p||[]).forEach(p=>{if(p.note)return;(pr[p.t]=pr[p.t]||{h:p.h,list:[]}).list.push(s)})}return {wg,pr}}
function guidedCount(names){return names.filter(isWU).length}

/* ---------------- storage: the save relay, GitMISMO/life-of-loan-data ---------------- */
const RELAY_URL='https://rgvdi67cg27o5kcmiytcqbqnrm0hmztx.lambda-url.us-east-1.on.aws',PROJECT='life-of-loan',TOOL='Life of Loan';
const PREVIEW=!!window.MP_PREVIEW,BUILD=window.MP_BUILD||'dev';
function RS(){return window.ResourcesSession||null}
function me(){if(PREVIEW)return {email:'',name:'Preview'};const s=RS()&&RS().current();return s?{email:String(s.email||'').toLowerCase(),name:s.name||s.email}:{email:'',name:''}}
function canEdit(){return PREVIEW||!!(RS()&&RS().canEdit(PROJECT))}
const HEALTH={loadedAt:0,lastSave:0,lastSaveError:'',loadError:'',histError:''};
function err(code,msg,status){const e=new Error(msg||code);e.code=code;e.status=status||0;return e}
function call(path,method,body){const tok=RS()&&RS().token();if(!tok)return Promise.reject(err('SIGNED_OUT','Your sign-in has ended.',401));
  const headers={Authorization:'Bearer '+tok};if(body)headers['Content-Type']='application/json';
  return fetch(RELAY_URL+'/'+PROJECT+path,{method,cache:'no-store',headers,body:body?JSON.stringify(body):undefined}).then(r=>r.json().catch(()=>({})).then(b=>{if(r.ok)return b;const e=err((b&&b.error)||('HTTP_'+r.status),b&&b.message,r.status);e.body=b;throw e}),()=>{throw err('OFFLINE','Could not reach resources.mismo.org',0)})}
const lsGet=(k,d)=>{try{const v=localStorage.getItem('tools:life-of-loan:'+k);return v?JSON.parse(v):d}catch(e){return d}};
const lsSet=(k,v)=>{try{if(v==null)localStorage.removeItem('tools:life-of-loan:'+k);else localStorage.setItem('tools:life-of-loan:'+k,JSON.stringify(v))}catch(e){}};
let SAVING=false;
/* data/model.json holds the stages, map and diagrams; data/docs.json holds the write-ups (each well under the relay's save limit) */
function applyServer(d,sha,docs,dsha){SV={meta:d.meta||null,procs:d.procs||{},docs:docs||d.docs||{},sha,dsha:dsha||null};HEALTH.loadedAt=Date.now();HEALTH.loadError='';wCache.clear();rebuild()}
async function getOr(path){try{const b=await call(path,'GET');return b||{}}catch(e){if(e.status===404)return {};throw e}}
async function connect(){
  if(PREVIEW){if(window.__FIXTURE){const raw=window.__FIXTURE,m=raw.format==='mismo-lol-2'?raw:fromImport(raw);applyServer(m,null);start()}else showEmpty('This is the Life of Loan’s page code. Open it at resources.mismo.org/life-of-loan/ to sign in and see the model.');return}
  const rs=RS();if(!rs){showEmpty('Couldn’t load the sign-in. Reload the page.');return}
  await rs.requireAccess(PROJECT,{toolName:TOOL});
  try{const [b,dd]=await Promise.all([call('/data/model','GET'),getOr('/data/docs')]);if(!b||!b.data||!b.data.meta){SV={meta:null,procs:{},docs:{},sha:(b&&b.sha)||null,dsha:dd.sha||null};showEmpty('The Life of Loan hasn’t been loaded yet.')}else{applyServer(b.data,b.sha||null,dd.data&&dd.data.docs,dd.sha);restoreUnsaved();start()}}
  catch(e){if(e.status===404){SV={meta:null,procs:{},docs:{},sha:null};showEmpty('The Life of Loan hasn’t been loaded yet.')}else{HEALTH.loadError=e.code||e.message;showEmpty('Couldn’t load the Life of Loan ('+(e.message||e.code)+'). Reload the page to try again.')}}
  loadHist();
  setInterval(async()=>{if(document.hidden||SAVING||!ready)return;try{const [b,dd]=await Promise.all([call('/data/model','GET'),getOr('/data/docs')]);if(b.data&&b.data.meta&&(b.sha!==SV.sha||(dd.sha||null)!==SV.dsha)&&!dirtyN()){applyServer(b.data,b.sha,dd.data&&dd.data.docs,dd.sha);refresh()}}catch(e){}},120000);
}
function showEmpty(msg){$('#loader').classList.add('done');ready=false;$('#imp-panel').hidden=!canEdit();showPage('changes',1);$('#ch-list').innerHTML=`<div class="crow"><div class="ci"><b>${esc(msg)}</b><span style="color:var(--ink-2)">${!PREVIEW&&canEdit()?'Paste a Life of Loan model under Import to load it.':''}</span></div></div>`}
function refresh(){if(!M.meta){showEmpty('The Life of Loan hasn’t been loaded yet.');return}wCache.clear();renderAll();if(cur&&P(cur)&&$('#pg-explorer').classList.contains('on')){const keep={...VB},sv=sel;drawProc(false);VB=keep;apply();if(sv&&nodeById(sv)){sel=sv;markSel()}}}
function dirtyN(){return DP.size+DD.size+(DMt?1:0)}
function snapU(){UNDO.push(JSON.stringify({meta:M.meta,procs:M.procs,docs:M.docs,DP:[...DP],DD:[...DD],DMt,cur,sel}));if(UNDO.length>50)UNDO.shift();updSave()}
function doUndo(){const s=UNDO.pop();if(!s)return;const o=JSON.parse(s);M.meta=o.meta;M.procs=o.procs;M.docs=o.docs;DP=new Set(o.DP);DD=new Set(o.DD);DMt=o.DMt;index();wCache.clear();renderAll();
  if($('#pg-explorer').classList.contains('on')&&P(cur)){const keep={...VB};drawProc(false);VB=keep;apply();if(o.sel&&nodeById(o.sel))pick(o.sel);else{sel=null;closeRR()}}updSave()}
function touchP(id){DP.add(id);wCache.clear();updSave()}function touchD(n){DD.add(n);updSave()}function touchM(){DMt=true;updSave()}
/* unsaved work is kept in this browser until the relay has it, so a closed tab or an expired sign-in never loses it */
function keepUnsaved(){if(PREVIEW)return;const n=dirtyN();if(!n){lsSet('unsaved:'+me().email,null);return}const o={at:Date.now(),procs:{},docs:{},meta:DMt?M.meta:null};DP.forEach(id=>o.procs[id]=M.procs[id]||null);DD.forEach(k=>o.docs[k]=M.docs[k]||null);lsSet('unsaved:'+me().email,o)}
function restoreUnsaved(){const o=lsGet('unsaved:'+me().email,null);if(!o)return;Object.keys(o.procs||{}).forEach(id=>{M.procs[id]=o.procs[id];if(!o.procs[id])delete M.procs[id];DP.add(id)});Object.keys(o.docs||{}).forEach(k=>{M.docs[k]=o.docs[k];if(!o.docs[k])delete M.docs[k];DD.add(k)});if(o.meta){M.meta=o.meta;DMt=true}index();updSave();$('#savestate').textContent='Unsaved changes from earlier are back; press Save to keep them'}
function updSave(){const n=dirtyN(),b=$('#savebar');b.classList.toggle('on',n>0||UNDO.length>0&&editing);$('#sb-t').textContent=n?`${n} unsaved ${n===1?'change':'changes'}`:'All changes saved';$('#sb-save').disabled=!n||SAVING;$('#sb-undo').disabled=!UNDO.length;if(n)$('#savestate').textContent=SAVING?'Saving…':'Unsaved changes';else if(!SAVING&&/^Unsaved/.test($('#savestate').textContent))$('#savestate').textContent='';keepUnsaved()}
const histBase=()=>{const d=new Date();return 'history-'+d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')};
async function appendHist(items){for(let i=1;i<=9;i++){const f='/data/'+histBase()+(i>1?'-'+i:'');let cur={items:[]},sha=null;
    try{const b=await call(f,'GET');cur=b.data||{items:[]};sha=b.sha}catch(e){if(e.status!==404)throw e}
    if(JSON.stringify(cur).length>600000)continue;cur.items=(cur.items||[]).concat(items);await call(f,'PUT',{content:cur,sha});return}}
async function loadHist(){if(PREVIEW)return;const d=new Date(),months=[0,1].map(k=>{const x=new Date(d.getFullYear(),d.getMonth()-k,1);return 'history-'+x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0')});const all=[];
  await Promise.all(months.map(async m=>{for(let i=1;i<=9;i++){const f=m+(i>1?'-'+i:'');try{const b=await call('/data/'+f,'GET');if(!b||!b.data)break;(b.data.items||[]).forEach((x,j)=>all.push({...x,_id:f+'#'+j}))}catch(e){if(e.status!==404)HEALTH.histError=e.code||e.message;break}}}));
  HIST=all.sort((a,b)=>String(b.at).localeCompare(String(a.at)));if(ready&&M.meta){renderChanges();renderStart();renderHealth()}}
async function save(){
  if(!dirtyN()||SAVING)return;
  if(PREVIEW){const n=clone(M);SV={meta:n.meta,procs:n.procs,docs:n.docs,sha:null};DP.clear();DD.clear();DMt=false;UNDO=[];updSave();$('#savestate').textContent='Preview · nothing is saved';return}
  if(!canEdit()){$('#savestate').textContent='Not saved: your access is view only';return}
  SAVING=true;updSave();$('#savestate').textContent='Saving…';const at=new Date().toISOString(),batch=hsh(at+Math.random()),by=me().name;
  try{
    const [b,dd]=await Promise.all([call('/data/model','GET'),getOr('/data/docs')]);const curM=b.data||{procs:{}},items=[];curM.procs=curM.procs||{};
    const curD=(dd.data&&dd.data.docs)||curM.docs||{};delete curM.docs;curM.format='mismo-lol-2';
    DP.forEach(id=>{const before=curM.procs[id]||null,now=M.procs[id]||null,nm=(now||before||{}).name||id;if(now)curM.procs[id]=now;else delete curM.procs[id];items.push({at,batch,by,kind:'proc',key:id,name:nm,what:before?(now?'Changed the '+nm+' diagram':'Removed the '+nm+' diagram'):'Added the '+nm+' diagram',before:before?JSON.stringify(before):''})});
    DD.forEach(k=>{const before=curD[k]||null,now=M.docs[k]||null;if(now)curD[k]=now;else delete curD[k];items.push({at,batch,by,kind:'doc',key:k,name:k,what:before?(now?'Changed the write-up for '+k:'Removed the write-up for '+k):'Added a write-up for '+k,before:before?JSON.stringify(before):''})});
    if(DMt){items.push({at,batch,by,kind:'meta',key:'main',name:'Stages, Start Here and the Transit Map',what:'Changed the stages, Start Here or the transit map',before:curM.meta?JSON.stringify(curM.meta):''});curM.meta=M.meta}
    /* write-ups first, then the model (which also drops any write-ups still kept inside it from before they had their own file) */
    let dsha=dd.sha||null,sha=b.sha||null;
    if(DD.size||!dd.data){const r2=await call('/data/docs','PUT',{content:{docs:curD},sha:dsha});dsha=(r2&&r2.sha)||dsha}
    if(DP.size||DMt||(b.data&&b.data.docs)){const r1=await call('/data/model','PUT',{content:curM,sha});sha=(r1&&r1.sha)||sha}
    try{await appendHist(items)}catch(e){HEALTH.histError=e.code||e.message}
    SV={meta:curM.meta,procs:curM.procs,docs:curD,sha,dsha};DP.clear();DD.clear();DMt=false;UNDO=[];SAVING=false;HEALTH.lastSave=Date.now();HEALTH.lastSaveError='';rebuild();updSave();
    $('#savestate').textContent='Saved';setTimeout(()=>{if($('#savestate').textContent==='Saved')$('#savestate').textContent=''},2500);loadHist();renderTree();
    save._r=0;
  }catch(e){SAVING=false;
    if(e.status===409&&!save._r){save._r=1;return save()}save._r=0;
    HEALTH.lastSaveError=e.code||e.message;updSave();
    if(e.status===429||e.code==='RATE_LIMITED'){$('#savestate').textContent='Saving is paused for a minute by GitHub. Your changes are kept; press Save again shortly.';return}
    if(e.code==='TOKEN_EXPIRED'||e.code==='SIGNED_OUT'||e.status===401){RS().signIn({reason:'expired'}).then(save,()=>{$('#savestate').textContent='Not saved: sign in to finish saving'});return}
    if(e.code==='VIEW_ONLY'){$('#savestate').textContent='Not saved: your access is view only';return}
    $('#savestate').textContent='Not saved yet. Your changes are kept in this browser; press Save to try again.'}
}
/* page errors go to data/errors.json (no names or emails), never to a pop-up */
const ERRS={q:{},t:0};
function noteError(msg,where){if(/message channel closed|Extension context|chrome-extension:|moz-extension:/i.test(String(msg)+' '+String(where)))return;msg=String(msg||'Unknown error').replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g,'(email)').slice(0,300);where=String(where||'').slice(0,200);const k=hsh(msg+'|'+where),q=ERRS.q[k]||(ERRS.q[k]={message:msg,where,count:0});q.count++;q.last=Date.now();if(!ERRS.t&&!PREVIEW)ERRS.t=setTimeout(sendErrors,5000)}
function sendErrors(){ERRS.t=0;const q=ERRS.q,keys=Object.keys(q);if(!keys.length||!(RS()&&RS().token()))return;ERRS.q={};
  call('/data/errors','GET').catch(e=>{if(e.status===404)return {data:{errors:{}},sha:null};throw e}).then(b=>{const cur=(b.data&&b.data.errors)||{},cut=Date.now()-7*86400000,out={};Object.keys(cur).forEach(k=>{if(cur[k]&&cur[k].last>cut)out[k]=cur[k]});
    keys.forEach(k=>{const o=out[k];out[k]=o?Object.assign(o,{count:(o.count||0)+q[k].count,last:q[k].last}):Object.assign(q[k],{first:q[k].last})});Object.keys(out).sort((x,y)=>out[y].last-out[x].last).slice(40).forEach(k=>delete out[k]);return call('/data/errors','PUT',{content:{errors:out},sha:b.sha||null})}).catch(()=>{})}
addEventListener('error',ev=>noteError(ev.message,(ev.filename||'').split('/').pop()+':'+(ev.lineno||0)));
addEventListener('unhandledrejection',ev=>{const r=ev.reason;if(r&&r.status!==undefined)return;noteError(r&&(r.message||r.code)||r,'promise')});
$('#sb-save').onclick=save;$('#sb-undo').onclick=doUndo;
addEventListener('beforeunload',e=>{if(dirtyN()&&!PREVIEW){e.preventDefault();e.returnValue=''}});

/* ---------------- write-ups: text <-> blocks ---------------- */
const https=h=>String(h||'').replace(/^http:\/\//i,'https://');
function linkify(x,links){let h=esc(x);(links||[]).forEach(l=>{l={...l,h:https(l.h)};if(!/^https:\/\//.test(l.h))return;const t=esc(l.t.replace(/[,.]$/,''));const a=`<a href="${esc(l.h)}" target="_blank" rel="noopener">${t}</a>`;if(t&&h.includes(t))h=h.replace(t,a);else h+=` (${a.replace(t,'link')})`});return h}
function blocksHTML(bs){let h='',inL=0,inO=0,inL2=0;const close=()=>{if(inL2){h+='</ul></li>';inL2=0}if(inL){h+='</ul>';inL=0}if(inO){h+='</ol>';inO=0}};
  for(const b of bs||[]){if(b.k==='li'){if(inO)close();if((b.l||1)>1){if(!inL){h+='<ul>';inL=1}if(!inL2){h+='<li style="list-style:none"><ul>';inL2=1}}else{if(inL2){h+='</ul></li>';inL2=0}if(!inL){h+='<ul>';inL=1}}h+=`<li>${linkify(b.x,b.a)}</li>`}
    else if(b.k==='ol'){if(inL)close();if(!inO){h+='<ol>';inO=1}h+=`<li>${linkify(b.x,b.a)}</li>`}
    else{close();h+=`<p>${linkify(b.x,b.a)}</p>`}}close();return h}
function blocksText(bs){return (bs||[]).map(b=>{let x=b.x;(b.a||[]).forEach(l=>{const t=l.t.replace(/[,.]$/,'');if(t&&x.includes(t))x=x.replace(t,`[${t}](${l.h})`);else x+=` [link](${l.h})`});return b.k==='li'?((b.l||1)>1?'    - ':'- ')+x:b.k==='ol'?'1. '+x:x}).join('\n')}
function textBlocks(t){return String(t||'').split('\n').map(l=>l.replace(/\s+$/,'')).filter(l=>l.trim()).map(l=>{let k='p',lv=0,x=l;const m=l.match(/^(\s*)[-•]\s+(.*)$/);if(m){k='li';lv=m[1].length>=2?2:1;x=m[2]}else if(/^\s*\d+[.)]\s+/.test(l)){k='ol';x=l.replace(/^\s*\d+[.)]\s+/,'')}
  const a=[];x=x.replace(/\[([^\]]+)\]\((https:\/\/[^)\s]+)\)/g,(_,t,h)=>{a.push({t,h});return t});const b={k,x:x.trim()};if(lv>1)b.l=2;if(a.length)b.a=a;return b})}
function firstSentence(d){if(!d)return'';const ov=(d.s||[]).find(s=>s.k==='ov')||(d.s||[])[0];if(!ov)return'';const t=(ov.b||[]).map(b=>b.x).join(' ');const m=t.match(/^.{20,260}?[.!?](\s|$)/);return m?m[0].trim():t.slice(0,240)}

/* ---------------- render everything ---------------- */
function count(el,to){if(RM){el.textContent=to;return}let t0=null;const f=t=>{t0=t0||t;const p=Math.min(1,(t-t0)/1100);el.textContent=Math.round(to*(1-Math.pow(1-p,3))).toLocaleString();if(p<1)requestAnimationFrame(f)};requestAnimationFrame(f)}
function stats(){const st=allSteps(),I=idx();return {stages:(M.meta.stages||[]).length,procs:Object.keys(M.procs).filter(k=>PA[k]).length,steps:st.length,guided:st.filter(s=>isWU(s.name)).length,wg:Object.keys(I.wg).length,pr:Object.keys(I.pr).length}}
function renderAll(){if(!M.meta)return;renderStart();renderHealth();renderMap();renderStory();renderIce();renderTree();renderWG();renderPR();renderChanges();renderHelp()}
function start(){ready=true;$('#loader').classList.add('done');$$('[data-edit]').forEach(b=>b.hidden=!canEdit());$('#imp-panel').hidden=!canEdit();renderAll();route();if(dirtyN())updSave()}

/* Start Here */
function renderStart(){
  const s=stats();const F=[[s.stages,'Stages','journey','#74bfeb'],[s.procs,'Process Diagrams','explorer','#4aa3e8'],[s.steps,'Steps','explorer','#8a96f0'],[s.guided,'Steps With Write-Ups','products','#3fc0d6'],[s.wg,'Workgroups','workgroups','#a9d8f3'],[s.pr,'MISMO Products','products','#d6ebf8']];
  $('#figs').innerHTML=F.map(f=>`<button class="fig" type="button" data-go="${f[2]}" style="--c:${f[3]}"><b data-n="${f[0]}">0</b><span>${esc(f[1])}</span></button>`).join('');
  $$('#figs b').forEach(b=>count(b,+b.dataset.n));$$('#figs .fig').forEach(b=>b.onclick=()=>go(b.dataset.go));
  $('#intro').innerHTML=editing?`<textarea id="intro-t" style="width:100%;min-height:110px;font:inherit;font-size:16px;border-radius:6px;padding:8px 10px;border:1px solid rgba(255,255,255,.4);background:rgba(255,255,255,.08);color:#fff">${esc(M.meta.intro)}</textarea>`:esc(M.meta.intro);
  const it=$('#intro-t');if(it)it.oninput=()=>{if(!DMt||!it.dataset.s){snapU();it.dataset.s=1}M.meta.intro=it.value;touchM()};
  const last=HIST[0];$('#glance').textContent=`${s.procs} process diagrams and ${s.steps} steps across ${s.stages} stages; ${s.guided} steps carry MISMO write-ups${last?`. Last changed ${new Date(last.at).toLocaleDateString('en-US',{month:'short',day:'numeric'})}${last.by?' by '+last.by:''}.`:'.'}`;
  $('#keys').innerHTML=KEYS.map(k=>`<div class="key"><svg viewBox="0 0 64 44" aria-hidden="true">${k[0]}</svg><span><b>${k[1]}</b>${k[2]}</span></div>`).join('');
  if($('#mroute')&&$('#mroute').getAttribute('d'))renderStory();
}
/* ---------------- Start Here: the night map, the story and the standards web ---------------- */
const DHEX={pre:'#74bfeb',orig:'#4aa3e8',sec:'#8a96f0',serv:'#d6ebf8',sup:'#3fc0d6'};
const NUMW=['Zero','One','Two','Three','Four','Five','Six','Seven','Eight','Nine','Ten'];
function nightMap(pfx,opts={}){const m=MP();let h=`<defs><filter id="${pfx}glow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="8"/></filter><filter id="${pfx}soft" x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="4"/></filter></defs>`;
  m.lines.forEach((l,i)=>{const d=lineD(l),c=LC[l.c];h+=`<g class="lnw c-${l.c}"><path class="ln-glow" d="${d}" style="stroke:${c}" filter="url(#${pfx}glow)"/><path class="ln ${l.cls||''}" d="${d}" style="stroke:${c};animation-delay:${(i*.14).toFixed(2)}s"/>${l.cls==='dash'||RM?'':`<path class="ln-flow" d="${d}" style="animation-duration:${(1.8+((i*7)%10)/7).toFixed(2)}s"/>`}</g>`});
  m.stations.forEach((s,i)=>{h+=`<g class="sg c-${s.c}${s.kind==='term'?' term':''}" data-id="${esc(s.id)}" style="animation-delay:${(1.4+i*.035).toFixed(2)}s">${stationSVG(s)}</g>`});
  const rd=$('#mroute')&&$('#mroute').getAttribute('d');if(rd)h+=`<path id="${pfx}route" d="${rd}" fill="none" stroke="none"/>`;
  return h}
function cometSVG(pfx,anim){const L=RIDE.len||1;let h=`<g class="comet-g" id="${pfx}loan">`;
  if(anim){const dur=Math.max(26,L/62).toFixed(1);
    h+=`<circle r="18" fill="#74bfeb" opacity=".5" filter="url(#${pfx}soft)"><animateMotion dur="${dur}s" begin="0s" repeatCount="indefinite"><mpath href="#${pfx}route"/></animateMotion></circle>`;
    for(let k=13;k>=0;k--)h+=`<circle r="${(7.5-k*.48).toFixed(2)}" fill="${k?'#a9d8f3':'#fff'}" opacity="${(1-k/14).toFixed(2)}"><animateMotion dur="${dur}s" begin="${(-k*.09).toFixed(2)}s" repeatCount="indefinite"><mpath href="#${pfx}route"/></animateMotion></circle>`}
  else{h+=`<circle class="halo" r="22" fill="#74bfeb" opacity=".45" filter="url(#${pfx}soft)"><animate attributeName="r" values="18;28;18" dur="2.2s" repeatCount="indefinite"/></circle>`;for(let k=13;k>=1;k--)h+=`<circle class="tr" r="${(7.5-k*.48).toFixed(2)}" fill="#a9d8f3" opacity="${(1-k/14).toFixed(2)}"/>`;h+=`<circle class="hd" r="8.5" fill="#fff" stroke="#74bfeb" stroke-width="3"/>`}
  return h+'</g>'}
let STORY={i:-1,len:0,vb:[0,-60,1460,990],raf:0,vraf:0,io:null,key:''};
function storyChapters(){const m=MP(),route=RIDE.route||[],ch=[{key:'all',c:'#74bfeb',kind:'intro',t:'The Whole Journey'}];
  (M.meta.stages||[]).forEach((s,i)=>ch.push({key:s.c,c:DHEX[s.c]||'#74bfeb',kind:'stage',stage:s,n:i+1,t:'Stage '+(i+1)+' · '+(s.short||s.name)}));
  const ends=m.stations.filter(s=>s.kind==='term'&&s.id!==route[0]);if(ends.length)ch.push({key:'ends',c:'#d6ebf8',kind:'ends',ends,t:'The End of the Line'});
  return ch}
function stopInfo(s){const r=stRef(s);let name=s.label,sum='';if(r&&r.proc&&P(r.proc)){name=P(r.proc).name;const d=docOf(name);sum=d?firstSentence(d):`${countProcs(r.proc)>1?countProcs(r.proc)+' diagrams · ':''}${weight(r.proc)} steps inside`}
  else if(r&&r.step){const p=P(r.step[0]),n=p&&p.nodes.find(x=>x.id===r.step[1]);if(n){name=n.n;sum=firstSentence(docOf(n.n))}}
  if(!sum&&s.text)sum=s.text;if(sum.length>170)sum=sum.slice(0,165).replace(/\s+\S*$/,'')+'…';return {name,sum}}
function stageStops(c){const route=RIDE.route||[];return MP().stations.filter(s=>s.c===c&&s.kind!=='term'&&s.kind!=='hub'||s.c===c&&s.kind==='hub').map(s=>({s,ri:route.indexOf(s.id)})).sort((a,b)=>(a.ri<0)-(b.ri<0)||a.ri-b.ri||a.s.x-b.s.x||a.s.y-b.s.y)}
function stageWG(st){const I=idx(),out=[];for(const k in I.wg){const n=I.wg[k].list.filter(s=>{const g=stageOf(s.proc);return g&&g.c===st.c}).length;if(n)out.push([k,n])}return out.sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]))}
function chapterHTML(ch,i){const st=ch.stage;
  if(ch.kind==='intro'){const S=M.meta.stages||[];return `<div class="cnum">Start Here</div><h2>${NUMW[S.length]||S.length} Lines, <em>One Loan</em></h2><p class="cl">Think of the Life of Loan as a transit map. Each colored line is a stage of a mortgage, each station is a process with its own diagram, and a loan rides from the first station to one of the ends. Scroll, and follow one the whole way.</p>
    <div class="legend2">${S.map(s=>`<div><i style="background:${DHEX[s.c]};color:${DHEX[s.c]}"></i>${esc(s.name)}${P(s.id)&&P(s.id).draft?' (draft)':''}</div>`).join('')}<div><i class="dot" style="color:#74bfeb;border-color:#74bfeb"></i>Dotted lines: work that can happen at any time</div><div><i class="ring"></i>Large rings: where a loan’s life begins and ends</div></div>`}
  if(ch.kind==='ends')return `<div class="cnum">The End of the Line</div><h2>${NUMW[ch.ends.length]||ch.ends.length} Ways a Loan’s <em>Life Ends</em></h2><p class="cl">Every loan leaves the map at one of these stations. Choose one to see what happens there.</p>
    <div class="ends">${ch.ends.map(s=>{const f=stopInfo(s);return `<button type="button" data-st="${esc(s.id)}"><b>${esc(s.label)}</b><small>${esc(f.sum||'')}</small></button>`}).join('')}</div>
    <p class="clabel">Keep Going</p><div class="acts" style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn pri" type="button" data-go="journey">Ride the Whole Map&nbsp;→</button><button class="btn" type="button" data-go="explorer">Open the Diagrams</button><button class="btn" type="button" data-go="workgroups">Meet the Workgroups</button></div>`;
  const stops=stageStops(st.c),dg=st.id?countProcs(st.id):0,w=st.id&&P(st.id)?weight(st.id):0,names=st.id?[...descNames(st.id)]:[],wgs=stageWG(st).slice(0,8),MAX=12;
  return `<div class="cnum">Stage ${String(ch.n).padStart(2,'0')}${P(st.id)&&P(st.id).draft?' · Draft':''}</div><h2><em>${esc(st.name)}</em></h2>${editing?`<textarea data-si="${ch.n-1}" aria-label="About ${esc(st.name)}" style="width:100%;min-height:120px;font:inherit;font-size:15px;border-radius:6px;padding:8px 10px;border:1px solid rgba(255,255,255,.4);background:rgba(255,255,255,.08);color:#fff;margin-bottom:16px">${esc(st.intro)}</textarea>`:`<p class="cl">${esc(st.intro)}</p>`}
    <div class="cstats"><div><b>${dg}</b><span>${dg===1?'diagram':'diagrams'}</span></div><div><b>${w}</b><span>steps</span></div><div><b>${guidedCount(names)}</b><span>with MISMO write-ups</span></div></div>
    ${stops.length?`<p class="clabel">Stops on This Line</p><ol class="stops">${stops.slice(0,MAX).map(o=>{const f=stopInfo(o.s);return `<li class="${o.ri<0?'any':''}" data-st="${esc(o.s.id)}"><b>${esc(o.s.label)}</b>${f.sum?`<small>${esc(f.sum)}</small>`:''}</li>`}).join('')}${stops.length>MAX?`<li class="more">and ${stops.length-MAX} more on the map</li>`:''}</ol>`:''}
    ${wgs.length?`<p class="clabel">Who Writes Its Standards</p><div class="wgs">${wgs.map(x=>`<button type="button" data-wg="${esc(x[0])}">${esc(x[0])} · ${x[1]}</button>`).join('')}</div>`:''}
    <div style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn pri" type="button" data-open="${esc(st.id||'')}">Open the ${esc(st.short||st.name)} Diagrams&nbsp;→</button></div>`}
function renderStory(){const ha=$('#heroart'),sm=$('#smap');if(!ha||!sm||!M.meta||!MP())return;
  const key=JSON.stringify(MP())+'|'+(RIDE.len|0);
  if(STORY.key!==key){STORY.key=key;ha.innerHTML=nightMap('h')+cometSVG('h',!RM);sm.innerHTML=nightMap('s')+cometSVG('s',false);
    $$('#smap .sg').forEach(g=>{g.onclick=()=>{const s=stById(g.dataset.id);if(s)openStation(s)};g.addEventListener('mouseenter',e=>{const s=stById(g.dataset.id);if(s)tipStation(s,e)});g.addEventListener('mousemove',moveTip);g.addEventListener('mouseleave',hideTip)})}
  const CH=storyChapters();STORY.ch=CH;
  $('#chapters').innerHTML=CH.map((c,i)=>`<section class="chap" data-i="${i}" style="--c:${c.c}"><div class="ccard">${chapterHTML(c,i)}</div></section>`).join('');
  $('#sprog').innerHTML=CH.map(c=>`<i style="--c:${c.c}"></i>`).join('');
  $$('#chapters [data-st]').forEach(b=>b.onclick=()=>{const s=stById(b.dataset.st);if(s)openStation(s)});
  $$('#chapters [data-wg]').forEach(b=>b.onclick=()=>openWG(b.dataset.wg));
  $$('#chapters [data-open]').forEach(b=>b.onclick=()=>{if(b.dataset.open){navPath=[M.meta.root,b.dataset.open];openProc(b.dataset.open)}});
  $$('#chapters [data-go]').forEach(b=>b.onclick=()=>go(b.dataset.go));
  $$('#chapters textarea[data-si]').forEach(t=>t.oninput=()=>{if(!t.dataset.s){snapU();t.dataset.s=1}M.meta.stages[+t.dataset.si].intro=t.value;touchM()});
  if(STORY.io)STORY.io.disconnect();
  STORY.io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting)storyGo(+e.target.dataset.i)}),{rootMargin:'-42% 0px -42% 0px'});
  $$('#chapters .chap').forEach(c=>STORY.io.observe(c));
  const i0=STORY.i<0?0:Math.min(STORY.i,CH.length-1);STORY.i=-1;storyGo(i0,true);
  renderWeb()}
function storyGo(i,now){const CH=STORY.ch,ch=CH[i];if(!ch||i===STORY.i)return;STORY.i=i;
  $$('#chapters .chap').forEach(c=>c.classList.toggle('on',+c.dataset.i===i));
  $$('#sprog i').forEach((b,k)=>{b.classList.toggle('on',k===i);b.classList.toggle('done',k<i)});
  const sm=$('#smap');sm.dataset.on=ch.key;$('#shud-b').textContent=ch.t;$('#shud-b').style.color=ch.c;
  let pts=[];if(ch.kind==='stage')pts=MP().stations.filter(s=>s.c===ch.key);else if(ch.kind==='ends')pts=ch.ends;
  let vb=[20,30,1440,900];
  if(pts.length){let x0=Math.min(...pts.map(s=>s.x)),x1=Math.max(...pts.map(s=>s.x)),y0=Math.min(...pts.map(s=>s.y)),y1=Math.max(...pts.map(s=>s.y));const pad=130;x0-=pad;x1+=pad+110;y0-=pad*1.2;y1+=pad;let w=Math.max(560,x1-x0),h=Math.max(400,y1-y0);const cx=(x0+x1)/2,cy=(y0+y1)/2;vb=[cx-w/2,cy-h/2,w,h]}
  const route=RIDE.route||[];let tgt=STORY.len;
  if(ch.kind==='intro')tgt=0;else if(ch.kind==='ends')tgt=RIDE.len;else{let k=-1;route.forEach((id,j)=>{const s=stById(id);if(s&&s.c===ch.key)k=j});if(k>=0)tgt=RIDE.at[k]||0}
  if(ch.kind==='stage'){const st=ch.stage;$('#shud-s').textContent=`${st.id?countProcs(st.id):0} diagrams · ${st.id&&P(st.id)?weight(st.id):0} steps`}else if(ch.kind==='ends')$('#shud-s').textContent=`${ch.ends.length} ends`;else $('#shud-s').textContent=`${(M.meta.stages||[]).length} stages · ${MP().stations.length} stations`;
  animStory(vb,tgt,now||RM)}
function placeStoryLoan(L){const p=$('#sroute');if(!p)return;const len=p.getTotalLength();const at=l=>p.getPointAtLength(Math.max(0,Math.min(len,l)));const h=at(L);
  const g=$('#sloan');if(!g)return;g.querySelectorAll('.hd,.halo').forEach(c=>{c.setAttribute('cx',h.x);c.setAttribute('cy',h.y)});
  g.querySelectorAll('.tr').forEach((c,k)=>{const q=at(L-(13-k)*7);c.setAttribute('cx',q.x);c.setAttribute('cy',q.y)})}
function animStory(vb,tgt,now){const sm=$('#smap');cancelAnimationFrame(STORY.raf);const v0=STORY.vb.slice(),l0=STORY.len,t0=performance.now(),D=now?0:1500,ease=t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;
  const step=t=>{const k=D?Math.min(1,(t-t0)/D):1,e=ease(k);const v=v0.map((x,j)=>x+(vb[j]-x)*e);sm.setAttribute('viewBox',v.map(x=>x.toFixed(1)).join(' '));STORY.vb=v;const L=l0+(tgt-l0)*e;STORY.len=L;placeStoryLoan(L);if(k<1)STORY.raf=requestAnimationFrame(step)};
  STORY.raf=requestAnimationFrame(step);if(now)step(t0+1)}
function renderWeb(){const svg=$('#web');if(!svg)return;const I=idx(),S=(M.meta.stages||[]);const pairs={},tot={},stTot={};
  for(const k in I.wg)I.wg[k].list.forEach(s=>{const g=stageOf(s.proc);if(!g)return;(pairs[k]=pairs[k]||{})[g.c]=(pairs[k][g.c]||0)+1;tot[k]=(tot[k]||0)+1;stTot[g.c]=(stTot[g.c]||0)+1});
  const wgs=Object.keys(tot).sort((a,b)=>tot[b]-tot[a]||a.localeCompare(b));const stg=S.filter(s=>stTot[s.c]);if(!wgs.length){svg.innerHTML='';return}
  const W=1360,GR=7,GL=30,T=wgs.reduce((a,k)=>a+tot[k],0),H=Math.max(560,wgs.length*25),sc=Math.min(9,(H-GR*(wgs.length-1))/T);
  const R={};let y=10;wgs.forEach(k=>{const h=Math.max(4,tot[k]*sc);R[k]={y:y+Math.max(0,(24-h)/2)*(h<24?1:0),h,o:0};y+=Math.max(h,24)+GR});const HH=y;
  const LT=stg.reduce((a,s)=>a+stTot[s.c]*sc,0)+GL*(stg.length-1);let ly=10+(HH-10-LT)/2;const Lp={};stg.forEach(s=>{const h=stTot[s.c]*sc;Lp[s.c]={y:ly,h,o:0};ly+=h+GL});
  const xL=250,xR=W-560,nw=14;let rb='',nd='',lb='';
  stg.forEach(s=>{wgs.forEach(k=>{const n=(pairs[k]||{})[s.c];if(!n)return;const h=n*sc,a=Lp[s.c],b=R[k];const y1=a.y+a.o,y2=y1+h,y3=b.y+b.o,y4=y3+h;a.o+=h;b.o+=h;const x1=xL+nw,x2=xR,mx=(x1+x2)/2;
    rb+=`<path class="rb" data-s="${s.c}" data-w="${esc(k)}" d="M${x1},${y1.toFixed(1)} C${mx},${y1.toFixed(1)} ${mx},${y3.toFixed(1)} ${x2},${y3.toFixed(1)} L${x2},${y4.toFixed(1)} C${mx},${y4.toFixed(1)} ${mx},${y2.toFixed(1)} ${x1},${y2.toFixed(1)}Z" fill="url(#wg-${s.c})"><title>${esc(s.name)} → ${esc(k)}: ${n} ${n===1?'step':'steps'}</title></path>`})});
  stg.forEach(s=>{const a=Lp[s.c];nd+=`<rect class="nd2" data-s="${s.c}" x="${xL}" y="${a.y.toFixed(1)}" width="${nw}" height="${Math.max(2,a.h).toFixed(1)}" rx="2" fill="${DHEX[s.c]}"/>`;lb+=`<text class="sl2" x="${xL-14}" y="${(a.y+a.h/2-2).toFixed(1)}" text-anchor="end" style="fill:${DHEX[s.c]}">${esc(s.short||s.name)}</text><text class="sl3" x="${xL-14}" y="${(a.y+a.h/2+16).toFixed(1)}" text-anchor="end">${stTot[s.c]} ${stTot[s.c]===1?'step':'steps'}</text>`});
  wgs.forEach(k=>{const b=R[k];nd+=`<rect class="nd2" data-w="${esc(k)}" x="${xR}" y="${b.y.toFixed(1)}" width="${nw}" height="${b.h.toFixed(1)}" rx="2" fill="#a9d8f3"/>`;lb+=`<text class="wl" data-w="${esc(k)}" x="${xR+nw+12}" y="${(b.y+b.h/2+5).toFixed(1)}">${esc(k)} <tspan class="wl n">${tot[k]}</tspan></text>`});
  const defs=`<defs>${stg.map(s=>`<linearGradient id="wg-${s.c}" x1="0" x2="1"><stop offset="0" stop-color="${DHEX[s.c]}"/><stop offset="1" stop-color="${DHEX[s.c]}" stop-opacity=".55"/></linearGradient>`).join('')}</defs>`;
  svg.setAttribute('viewBox',`0 0 ${W} ${HH+10}`);svg.innerHTML=defs+rb+nd+lb;
  const hl=(s,w)=>{svg.classList.add('hl');$$('#web .rb').forEach(r=>r.classList.toggle('on',(s&&r.dataset.s===s)||(w&&r.dataset.w===w)));const on=new Set($$('#web .rb.on').map(r=>r.dataset.w));$$('#web .wl[data-w]').forEach(t=>t.classList.toggle('on',on.has(t.dataset.w)))};
  const off=()=>{svg.classList.remove('hl');$$('#web .on').forEach(x=>x.classList.remove('on'))};
  $$('#web .rb').forEach(r=>{r.onmouseenter=()=>hl(null,r.dataset.w);r.onmouseleave=off;r.onclick=()=>openWG(r.dataset.w)});
  $$('#web [data-w]:not(.rb)').forEach(r=>{r.style.cursor='pointer';r.onmouseenter=()=>hl(null,r.dataset.w);r.onmouseleave=off;r.onclick=()=>openWG(r.dataset.w)});
  $$('#web .nd2[data-s]').forEach(r=>{r.onmouseenter=()=>hl(r.dataset.s);r.onmouseleave=off;r.onclick=()=>{const st=S.find(x=>x.c===r.dataset.s);if(st&&st.id){navPath=[M.meta.root,st.id];openProc(st.id)}}})}
const KEYS=[
 ['<circle cx="32" cy="22" r="13" class="k-box" style="stroke:var(--ink-2)"/>','Start','Where a process begins.'],
 ['<circle cx="32" cy="22" r="13" class="k-box" style="stroke:var(--navy);stroke-width:4"/>','End','Where it finishes.'],
 ['<rect x="6" y="8" width="52" height="28" rx="6" class="k-box"/>','Step','A piece of work someone does.'],
 ['<rect x="6" y="8" width="52" height="28" rx="6" class="k-call"/><rect x="26" y="26" width="12" height="8" rx="1.5" fill="none" stroke="#fff" stroke-width="1.4"/><path d="M29 30h6M32 27v6" stroke="#fff" stroke-width="1.4"/>','Opens a Diagram','A step with its own diagram. Click it to go inside.'],
 ['<path d="M32 4L50 22 32 40 14 22Z" class="k-box"/><path d="M26 16l12 12M38 16L26 28" class="k-ink"/>','Decision','Exactly one path is taken.'],
 ['<path d="M32 4L50 22 32 40 14 22Z" class="k-box"/><circle cx="32" cy="22" r="7" class="k-ink"/>','Choice','One or more paths can be taken.'],
 ['<path d="M32 4L50 22 32 40 14 22Z" class="k-box"/><path d="M32 13v18M23 22h18" class="k-ink"/>','All Paths','Every path happens.'],
 ['<circle cx="32" cy="22" r="13" class="k-box" style="stroke:var(--ink-2)"/><circle cx="32" cy="22" r="9.5" fill="none" style="stroke:var(--ink-2);stroke-width:1.4"/>','Event Along the Way','Something that happens mid-process, like a payoff arriving.'],
 ['<rect x="4" y="5" width="56" height="34" rx="7" fill="none" stroke="var(--border-strong)" stroke-dasharray="5 4" stroke-width="1.6"/><rect x="12" y="15" width="18" height="14" rx="3" class="k-box"/><rect x="34" y="15" width="18" height="14" rx="3" class="k-box"/>','Group','Steps done as needed, in any order.'],
 ['<path d="M6 22h44" class="k-ink"/><path d="M48 17l8 5-8 5z" fill="var(--ink-2)"/><text x="16" y="15" class="k-txt">Yes</text>','Arrow','What comes next. A label says when.']];
function countProcs(k,seen=new Set()){const p=P(k);if(!p||seen.has(k))return 0;seen.add(k);let c=1;for(const n of p.nodes)if(n.to&&P(n.to)&&!seen.has(n.to))c+=countProcs(n.to,seen);return c}

/* ---------------- transit map ---------------- */
let SHARE=false,MWG='',RIDE={i:0,on:false,at:[],len:0,pts:[]},MAPEDIT=null;
const MP=()=>M.meta.map;const stById=id=>MP().stations.find(s=>s.id===id);
function rpath(p,r=26){if(p.length<2)return'';if(p.length<3)return'M'+p.map(q=>q.join(',')).join(' L');let d=`M${p[0][0]},${p[0][1]}`;
  for(let i=1;i<p.length-1;i++){const [x0,y0]=p[i-1],[x1,y1]=p[i],[x2,y2]=p[i+1];const l1=Math.hypot(x1-x0,y1-y0)||1,l2=Math.hypot(x2-x1,y2-y1)||1,k=Math.min(r,l1/2,l2/2);
    d+=` L${x1-(x1-x0)/l1*k},${y1-(y1-y0)/l1*k} Q${x1},${y1} ${x1+(x2-x1)/l2*k},${y1+(y2-y1)/l2*k}`}
  const q=p[p.length-1];return d+` L${q[0]},${q[1]}`}
const vpt=v=>Array.isArray(v)?v:(()=>{const s=stById(v);return s?[s.x,s.y]:null})();
function lineD(l){if(l.d)return l.d;if(l.circle){const [cx,cy,r]=l.circle;return `M${cx-r},${cy} a${r},${r} 0 1,0 ${r*2},0 a${r},${r} 0 1,0 ${-r*2},0`}return rpath((l.via||[]).map(vpt).filter(Boolean))}
function stRef(s){if(!s.ref)return null;if(s.ref.p)return {proc:s.ref.p};if(s.ref.s)return {step:s.ref.s};return null}
function stNames(s){const r=stRef(s);if(!r)return new Set();if(r.proc)return descNames(r.proc);const p=P(r.step[0]);const n=p&&p.nodes.find(n=>n.id===r.step[1]);return new Set(n?[n.n]:[])}
function stAgg(s){const names=[...stNames(s)],wg=new Set(),pr=new Set();let g=0;const r=stRef(s);const extra=r&&r.proc?[P(r.proc)&&P(r.proc).name]:[];
  names.concat(extra).forEach((n,i)=>{const d=docOf(n);if(!d)return;if(i<names.length&&hasWU(d))g++;(d.wg||[]).forEach(w=>wg.add(w.t));(d.p||[]).forEach(p=>pr.add(p.t))});
  return {names,guided:g,wg:[...wg].sort((a,b)=>a.localeCompare(b)),pr:[...pr].sort((a,b)=>a.localeCompare(b))}}
function wrap(t,max){const w=String(t||'').split(/\s+/),L=[];let l='';for(const x of w){if((l+' '+x).trim().length>max&&l){L.push(l);l=x}else l=(l+' '+x).trim()}if(l)L.push(l);return L}
function stationSVG(s){const r0=stRef(s);const w=r0&&r0.proc&&P(r0.proc)?weight(r0.proc):1;const r=s.kind==='hub'?17:s.kind==='term'?13:s.small?7:Math.min(15,8+Math.sqrt(w)*1.1);s._r=r;
  let g=`<circle class="ring" cx="${s.x}" cy="${s.y}" r="${r+3}"/>`;
  if(s.kind==='term')g+=`<circle class="o" cx="${s.x}" cy="${s.y}" r="${r}" style="stroke:var(--st-fill)"/><circle class="o2" cx="${s.x}" cy="${s.y}" r="${r+5}" style="stroke:${LC[s.c]}"/>`;
  else g+=`<circle class="o" cx="${s.x}" cy="${s.y}" r="${r}" style="stroke:${LC[s.c]}"/>`+(s.kind==='hub'?`<circle cx="${s.x}" cy="${s.y}" r="7" style="fill:${LC[s.c]}"/>`:'');
  const big=s.kind==='term';let lab='';
  if(s.pos==='u')lab=`<text class="sl" transform="translate(${s.x+4},${s.y-r-6}) rotate(-48)">${esc(s.label)}</text>`;
  else{const L=wrap(s.label,['r','l','bl','al','ar'].includes(s.pos)?22:14).slice(0,3),lh=16;let x=s.x,y=s.y,a='middle';
    if(s.pos==='a')y=s.y-r-8-(L.length-1)*lh;else if(s.pos==='b')y=s.y+r+17;else if(s.pos==='r'){x=s.x+r+9;a='start';y=s.y+5-(L.length-1)*lh/2}else if(s.pos==='l'){x=s.x-r-9;a='end';y=s.y+5-(L.length-1)*lh/2}else if(s.pos==='bl'){x=s.x-r-6;a='end';y=s.y+r+14}else if(s.pos==='ar'){x=s.x+r+8;a='start';y=s.y-r-4}else if(s.pos==='al'){x=s.x-r-4;a='end';y=s.y-r-8}
    lab=L.map((t,j)=>`<text class="sl${big?' t':''}" x="${x}" y="${y+j*lh}" text-anchor="${a}">${esc(t)}</text>`).join('')}
  return `<g class="stn${s.kind==='term'?' term':''}" data-id="${esc(s.id)}" tabindex="0" role="button" aria-label="${esc(s.label)}">${g}${lab}</g>`}
function mapSVG(opts={}){const m=MP();let h=`<defs><pattern id="mgrid${opts.pfx||''}" width="30" height="30" patternUnits="userSpaceOnUse"><path d="M30 0H0V30" fill="none" stroke="var(--paper-grid)" stroke-width="1"/></pattern><filter id="glow${opts.pfx||''}" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="8"/></filter></defs>`;
  if(!opts.bare)h+=`<rect x="-200" y="-60" width="1860" height="990" fill="url(#mgrid${opts.pfx||''})"/>`+(m.notes||[]).map(n=>`<text class="sl n" x="${n[0]}" y="${n[1]}" text-anchor="${n[3]||'start'}">${esc(n[2])}</text>`).join('');
  m.lines.forEach(l=>{h+=`<path class="ln-halo" d="${lineD(l)}"/>`});
  if(!opts.bare)m.lines.forEach(l=>{h+=`<path class="ln-glow" d="${lineD(l)}" style="stroke:${LC[l.c]}" filter="url(#glow${opts.pfx||''})"/>`});
  m.lines.forEach((l,i)=>{h+=`<path id="${opts.pfx||'m'}l${i}" class="ln ${l.cls||''}" d="${lineD(l)}" style="stroke:${LC[l.c]}"/>`});
  if(!opts.bare&&!RM)m.lines.forEach((l,i)=>{if(l.cls!=='dash')h+=`<path class="ln-flow" d="${lineD(l)}" style="animation-duration:${(1.8+((i*7)%10)/7).toFixed(2)}s"/>`});
  return h}
function renderMap(){
  const svg=$('#msvg');let h=mapSVG();h+='<g id="mshare"></g><g id="mtrains"></g>';
  MP().stations.forEach(s=>h+=stationSVG(s));
  h+=`<path id="mroute" fill="none" stroke="none"/><g class="loan" id="mloan" style="display:none"><circle r="15" fill="var(--sky)" opacity=".35"><animate attributeName="r" values="12;19;12" dur="1.6s" repeatCount="indefinite"/></circle><circle r="8" fill="#fff" stroke="var(--l-orig)" stroke-width="3"/></g>`;
  svg.innerHTML=h;$('#mapwrap').classList.toggle('edit',editing);$('#m-add').hidden=!editing;
  $$('#msvg .stn').forEach(g=>{const s=stById(g.dataset.id);g.addEventListener('click',()=>{if(editing){openStationEdit(s);return}const i=MP().route.indexOf(s.id);if(i>=0)rideTo(i);openStation(s)});g.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();g.dispatchEvent(new Event('click'))}};
    g.addEventListener('mouseenter',e=>{if(!editing)tipStation(s,e)});g.addEventListener('mousemove',moveTip);g.addEventListener('mouseleave',hideTip);
    g.addEventListener('pointerdown',e=>{if(!editing)return;e.preventDefault();MAPEDIT={s,sx:e.clientX,sy:e.clientY,x:s.x,y:s.y,moved:0};svg.setPointerCapture(e.pointerId)})});
  if(!RM){let t='';MP().lines.forEach((l,i)=>{if(l.cls==='dash'||l.cls==='thin')return;const el=document.getElementById('ml'+i);if(!el)return;const len=el.getTotalLength();const n=Math.max(1,Math.round(len/420));const dur=(len/55).toFixed(1);for(let j=0;j<n;j++)t+=`<circle class="train" r="5" style="stroke:${LC[l.c]}"><animateMotion dur="${dur}s" begin="-${(dur*j/n).toFixed(1)}s" repeatCount="indefinite" path="${lineD(l)}"/></circle>`});$('#mtrains').innerHTML=t}
  buildRoute();
  $('#mlegend').innerHTML=(M.meta.stages||[]).map(s=>`<button type="button" data-k="${esc(s.id||'')}"><i style="background:${LC[s.c]}"></i>${esc(s.short)}${P(s.id)&&P(s.id).draft?' (Draft)':''}</button>`).join('');
  $$('#mlegend button').forEach(b=>b.onclick=()=>{if(b.dataset.k){navPath=[M.meta.root,b.dataset.k];openProc(b.dataset.k)}});
  const I=idx();$('#m-wg').innerHTML='<option value="">Highlight a Workgroup</option>'+Object.keys(I.wg).sort((a,b)=>a.localeCompare(b)).map(w=>`<option ${w===MWG?'selected':''}>${esc(w)}</option>`).join('');
  mapLens();drawShare();caption();placeLoan(RIDE.at[RIDE.i]||0);
}
$('#msvg').addEventListener('pointermove',e=>{if(!MAPEDIT)return;const svg=$('#msvg'),r=svg.getBoundingClientRect(),vb=svg.viewBox.baseVal,k=vb.width/r.width;const dx=(e.clientX-MAPEDIT.sx)*k,dy=(e.clientY-MAPEDIT.sy)*k;if(Math.abs(dx)+Math.abs(dy)>3){if(!MAPEDIT.moved){snapU();MAPEDIT.moved=1}MAPEDIT.s.x=Math.round((MAPEDIT.x+dx)/5)*5;MAPEDIT.s.y=Math.round((MAPEDIT.y+dy)/5)*5;cancelAnimationFrame(MAPEDIT.raf);MAPEDIT.raf=requestAnimationFrame(renderMap)}});
$('#msvg').addEventListener('pointerup',()=>{if(MAPEDIT&&MAPEDIT.moved)touchM();MAPEDIT=null});
/* the loan's route: shortest way along the lines between each stop */
function buildRoute(){
  const m=MP(),G=new Map(),key=p=>Array.isArray(p)?p.join(','):p,pos=k=>{const s=stById(k);if(s)return [s.x,s.y];return k.split(',').map(Number)};
  const add=(a,b,pts)=>{const ka=key(a),kb=key(b);const L=pts.reduce((t,p,i)=>i?t+Math.hypot(p[0]-pts[i-1][0],p[1]-pts[i-1][1]):0,0);if(!G.has(ka))G.set(ka,[]);if(!G.has(kb))G.set(kb,[]);G.get(ka).push({to:kb,pts,L});G.get(kb).push({to:ka,pts:pts.slice().reverse(),L})};
  m.lines.forEach(l=>{if(l.via){for(let i=1;i<l.via.length;i++){const a=l.via[i-1],b=l.via[i],pa=vpt(a),pb=vpt(b);if(pa&&pb)add(a,b,[pa,pb])}}
    if(l.circle){const [cx,cy,r]=l.circle;const on=[...m.stations.filter(s=>Math.abs(Math.hypot(s.x-cx,s.y-cy)-r)<4).map(s=>({k:s.id,a:Math.atan2(s.y-cy,s.x-cx)}))];
      m.lines.forEach(l2=>(l2.via||[]).forEach(v=>{if(Array.isArray(v)&&Math.abs(Math.hypot(v[0]-cx,v[1]-cy)-r)<4)on.push({k:v,a:Math.atan2(v[1]-cy,v[0]-cx)})}));
      on.sort((a,b)=>a.a-b.a);for(let i=0;i<on.length;i++){const A=on[i],B=on[(i+1)%on.length];let a1=A.a,a2=B.a;if(a2<=a1)a2+=Math.PI*2;const pts=[];for(let t=0;t<=12;t++){const a=a1+(a2-a1)*t/12;pts.push([cx+r*Math.cos(a),cy+r*Math.sin(a)])}add(A.k,B.k,pts)}}});
  const path=(a,b)=>{const dist=new Map([[a,0]]),prev=new Map(),Q=new Set([a]);while(Q.size){let u=null,best=1e12;Q.forEach(k=>{if(dist.get(k)<best){best=dist.get(k);u=k}});Q.delete(u);if(u===b)break;for(const e of G.get(u)||[]){const nd=best+e.L;if(nd<(dist.has(e.to)?dist.get(e.to):1e12)){dist.set(e.to,nd);prev.set(e.to,{u,e});Q.add(e.to)}}}
    if(!prev.has(b))return [pos(a),pos(b)];const segs=[];let k=b;while(k!==a){const p=prev.get(k);segs.unshift(p.e.pts);k=p.u}return segs.flat()};
  const route=m.route.filter(id=>stById(id));let pts=[],at=[0];
  for(let i=1;i<route.length;i++){const seg=path(route[i-1],route[i]);if(!pts.length)pts.push(seg[0]);pts.push(...seg.slice(1));at.push(pts.length-1)}
  if(!pts.length&&route.length){const s=stById(route[0]);pts=[[s.x,s.y]]}
  RIDE.route=route;const d='M'+pts.map(p=>p.map(v=>v.toFixed(1)).join(',')).join(' L');$('#mroute').setAttribute('d',d);
  const cum=[0];for(let i=1;i<pts.length;i++)cum.push(cum[i-1]+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]));RIDE.at=at.map(i=>cum[i]||0);RIDE.len=cum[cum.length-1]||0;
  if(RIDE.i>=route.length)RIDE.i=0}
function mapLens(){$$('#msvg .stn').forEach(g=>{const s=stById(g.dataset.id);if(!MWG){g.classList.remove('hit','dim');return}const hit=!s.kind&&stAgg(s).wg.includes(MWG);g.classList.toggle('hit',hit);g.classList.toggle('dim',!hit)})}
function drawShare(){const g=$('#mshare');if(!g)return;$('#m-share').classList.toggle('on',SHARE);if(!SHARE){g.innerHTML='';return}
  const list=MP().stations.filter(s=>!s.kind).map(s=>({s,n:stNames(s)}));const pairs=[];
  for(let i=0;i<list.length;i++)for(let j=i+1;j<list.length;j++){const a=list[i],b=list[j];if(a.s.c===b.s.c)continue;const sh=[...a.n].filter(x=>b.n.has(x));if(sh.length)pairs.push({a:a.s,b:b.s,sh})}
  pairs.sort((p,q)=>q.sh.length-p.sh.length);
  g.innerHTML=pairs.slice(0,10).map((p,i)=>{const mx=(p.a.x+p.b.x)/2,my=Math.min(p.a.y,p.b.y)-Math.max(50,Math.abs(p.a.x-p.b.x)*.22),bx=(p.a.x+2*mx+p.b.x)/4,by=(p.a.y+2*my+p.b.y)/4;
    return `<g style="animation:fadein .5s ${i*.06}s both"><title>${esc(p.a.label+' and '+p.b.label+' share: '+p.sh.join(', '))}</title><path class="share" d="M${p.a.x},${p.a.y} Q${mx},${my} ${p.b.x},${p.b.y}"/><circle class="share-b" cx="${bx}" cy="${by}" r="10"/><text class="share-t" x="${bx}" y="${by+4}" text-anchor="middle">${p.sh.length}</text></g>`}).join('')}
const stageName=c=>{const s=(M.meta.stages||[]).find(x=>x.c===c);return s?s.short:''};
function caption(){const route=RIDE.route||[];const s=stById(route[RIDE.i])||MP().stations[0];if(!s)return;const a=stAgg(s),r=stRef(s);const d=r&&r.proc?docOf(P(r.proc)&&P(r.proc).name):r?docOf([...stNames(s)][0]):null;
  const meta=s.kind?'':(r&&r.proc?`${a.names.length} steps · ${a.guided} with MISMO write-ups`:'Step')+(a.wg.length?` · ${a.wg.length} ${a.wg.length===1?'workgroup':'workgroups'}`:'');
  const fs=firstSentence(d);const txt=s.text||fs||(a.wg.length?'MISMO workgroups here: '+a.wg.slice(0,3).join(', ')+(a.wg.length>3?` and ${a.wg.length-3} more.`:'.'):'Steps here: '+a.names.slice(0,5).join(', ')+(a.names.length>5?'…':'.'));
  $('#ride').innerHTML=`<div><small>Stop ${RIDE.i+1} of ${route.length} · ${esc(stageName(s.c))}${meta?' · '+esc(meta):''}</small><h3>${esc(s.label)}</h3><p>${esc(txt)}</p></div>
  <div class="rb"><button class="btn" type="button" id="r-prev" aria-label="Previous stop"><svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg></button><button class="btn pri" type="button" id="r-play">${RIDE.on?'Pause':'Follow a Loan'}</button><button class="btn" type="button" id="r-next" aria-label="Next stop"><svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg></button>${s.kind?'':`<button class="btn" type="button" id="r-open">Details&nbsp;→</button>`}</div>
  <div class="prog"><i style="width:${(RIDE.i/Math.max(1,route.length-1)*100).toFixed(1)}%"></i></div>`;
  $('#r-prev').onclick=()=>{stopRide();rideTo(Math.max(0,RIDE.i-1))};$('#r-next').onclick=()=>{stopRide();rideTo(Math.min(route.length-1,RIDE.i+1))};$('#r-play').onclick=toggleRide;const o=$('#r-open');if(o)o.onclick=()=>openStation(s);
  $$('#msvg .stn').forEach(g=>g.classList.toggle('cur',g.dataset.id===s.id));const mp=$('#m-play');if(mp)mp.lastChild.textContent=RIDE.on?'Pause':'Follow a Loan'}
let rideAnim=0;
function placeLoan(l){const p=$('#mroute');if(!p||!RIDE.len&&l)return;try{const q=p.getPointAtLength(l);const g=$('#mloan');g.style.display='';g.setAttribute('transform',`translate(${q.x},${q.y})`)}catch(e){}}
function rideTo(i){const from=RIDE.at[RIDE.i]||0,to=RIDE.at[i]||0;RIDE.i=i;caption();cancelAnimationFrame(rideAnim);if(RM){placeLoan(to);return Promise.resolve()}
  return new Promise(res=>{const dur=Math.min(2200,250+Math.abs(to-from)*3);let t0=null;const f=t=>{t0=t0||t;const k=Math.min(1,(t-t0)/dur),e=k<.5?2*k*k:1-Math.pow(-2*k+2,2)/2;placeLoan(from+(to-from)*e);if(k<1)rideAnim=requestAnimationFrame(f);else res()};rideAnim=requestAnimationFrame(f)})}
function stopRide(){RIDE.on=false;caption()}
async function toggleRide(){if(RIDE.on){stopRide();return}if(!$('#pg-journey').classList.contains('on'))go('journey');RIDE.on=true;if(RIDE.i>=RIDE.route.length-1){RIDE.i=0;placeLoan(0)}caption();
  while(RIDE.on&&RIDE.i<RIDE.route.length-1){await new Promise(r=>setTimeout(r,RM?2600:2100));if(!RIDE.on)break;await rideTo(RIDE.i+1)}RIDE.on=false;caption()}
$('#m-play').onclick=toggleRide;$('#m-share').onclick=()=>{SHARE=!SHARE;drawShare()};$('#m-wg').onchange=e=>{MWG=e.target.value;mapLens()};
function openStation(s){const r=stRef(s);
  if(s.kind==='term'||!r){const k=s.id==='begin'?M.meta.root:(M.meta.stages.find(x=>x.c===s.c)||{}).id||M.meta.root;rrHead(HEX[s.c],s.id==='begin'?'Where the Journey Starts':'End of the Line',s.label,`<button class="btn" type="button" id="rr-open">Open ${esc(P(k)?P(k).name:'')}&nbsp;→</button>`);
    rewireHead=()=>{const o=$('#rr-open');if(o)o.onclick=()=>{closeRR();navPath=PA[k]||[M.meta.root];openProc(k)}};rewireHead();EC=null;
    $('#rr-b').innerHTML=`<div class="col"><div class="sec"><h3>What Happens Here</h3><p>${esc(s.text||'')}</p></div></div><div class="col"><div class="sec"><h3>On the Map</h3><p>${esc(s.id==='begin'?'From here the loan rides the Pre-Application line into Origination.':'One of the ways a loan’s life in servicing ends: paid off, liquidated or transferred.')}</p></div></div>`;openRR();return}
  if(r.step){const p=P(r.step[0]);const n=p&&p.nodes.find(n=>n.id===r.step[1]);if(n)showStep({name:n.n,t:n.t,to:n.to,proc:p.id,v:n.id});return}
  showProcSummary(r.proc)}
function tipStation(s,e){const a=stAgg(s),r=stRef(s);const d=r&&r.proc?docOf(P(r.proc)&&P(r.proc).name):r?docOf(a.names[0]):null;
  showTip(`<b>${esc(s.label)}</b>${esc(s.text||firstSentence(d)||(r&&r.proc?a.names.length+' steps inside':''))}<small>${s.kind?'Click to read more':r&&r.proc?a.names.length+' steps · '+a.guided+' write-ups · click for details':'Click for details'}</small>`,e)}

/* station editing */
function openStationEdit(s){const m=MP();rrHead(HEX[s.c],'Transit Map Station',s.label||'New Station','');rewireHead=()=>{};EC=null;
  const procOpts=Object.values(M.procs).filter(p=>PA[p.id]).sort((a,b)=>a.name.localeCompare(b.name)).map(p=>`<option value="p:${esc(p.id)}" ${s.ref&&s.ref.p===p.id?'selected':''}>${esc(p.name)}</option>`).join('');
  const lineOpts=(M.meta.stages||[]).map(st=>`<option value="${st.c}" ${s.c===st.c?'selected':''}>${esc(st.short)}</option>`).join('');
  $('#rr-b').innerHTML=`<div class="col"><div class="sec"><div class="fld"><label for="ms-l">Label on the Map</label><input id="ms-l" value="${esc(s.label)}"></div>
  <div class="fld"><label for="ms-r">What It Opens</label><select id="ms-r"><option value="">Nothing</option>${s.ref&&s.ref.s?`<option value="keep" selected>The step ${esc((P(s.ref.s[0])||{nodes:[]}).nodes.find(n=>n.id===s.ref.s[1])?.n||'')}</option>`:''}${procOpts}</select></div>
  <div class="fld"><label for="ms-c">Line</label><select id="ms-c">${lineOpts}</select></div>
  <div class="fld"><label for="ms-p">Label Position</label><select id="ms-p">${[['a','Above'],['b','Below'],['r','Right'],['l','Left'],['u','Slanted'],['ar','Above Right'],['bl','Below Left']].map(o=>`<option value="${o[0]}" ${s.pos===o[0]?'selected':''}>${o[1]}</option>`).join('')}</select></div>
  <label style="display:flex;gap:8px;align-items:center;font-size:14px;margin-bottom:12px"><input type="checkbox" id="ms-route" ${m.route.includes(s.id)?'checked':''} style="width:18px;height:18px"> A stop on Follow a Loan</label>
  <div class="erow"><button class="btn warn" type="button" id="ms-del">Remove This Station</button></div><p class="note">Drag a station on the map to move it; its lines follow.</p></div></div>`;openRR();
  const ch=f=>{snapU();f();touchM();renderMap()};
  $('#ms-l').onchange=e=>ch(()=>s.label=e.target.value);$('#ms-p').onchange=e=>ch(()=>s.pos=e.target.value);$('#ms-c').onchange=e=>ch(()=>s.c=e.target.value);
  $('#ms-r').onchange=e=>ch(()=>{const v=e.target.value;if(v==='keep')return;if(!v)delete s.ref;else s.ref={p:v.slice(2)}});
  $('#ms-route').onchange=e=>ch(()=>{const R=m.route;const i=R.indexOf(s.id);if(i>=0)R.splice(i,1);if(e.target.checked){let best=R.length,bd=1e9;R.forEach((id,j)=>{const o=stById(id);if(!o)return;const d=Math.hypot(o.x-s.x,o.y-s.y);if(d<bd){bd=d;best=j+1}});R.splice(best,0,s.id)}});
  $('#ms-del').onclick=()=>ch(()=>{m.stations=m.stations.filter(x=>x!==s);m.lines.forEach(l=>{if(l.via){const i=l.via.indexOf(s.id);if(i>=0)l.via.splice(i,1,[s.x,s.y])}});m.route=m.route.filter(id=>id!==s.id);closeRR()});
}
$('#m-add').onclick=()=>{const m=MP();snapU();const id='st'+Date.now().toString(36);const s={id,label:'New Station',x:700,y:300,pos:'b',c:'orig'};m.stations.push(s);m.lines.push({c:'orig',cls:'thin',via:[[640,300],id]});touchM();renderMap();openStationEdit(s)};

/* ---------------- the loan at a glance ---------------- */
let DIRF='';
function renderIce(){const box=$('#ice');if(!box||!M.meta)return;const root=M.meta.root,kids={};Object.keys(PA).forEach(k=>{const p=PA[k];if(p.length>1){const par=p[p.length-2];(kids[par]=kids[par]||[]).push(k)}});
  const S=(M.meta.stages||[]).filter(s=>s.id&&P(s.id));const cards=[];
  S.forEach(st=>{const ch=(kids[st.id]||[]).slice().sort((a,b)=>weight(b)-weight(a));cards.push({k:st.id,st,top:1,stage:ch.length>0});ch.forEach(k=>cards.push({k,st}))});
  const maxW=Math.max(1,...cards.map(c=>weight(c.k)));
  const rows=(k,d,out)=>{if(d===1&&cards.find(c=>c.k===k&&c.stage))return out;(kids[k]||[]).slice().sort((a,b)=>weight(b)-weight(a)).forEach(c=>{out.push({k:c,d});rows(c,d+1,out)});return out};
  box.innerHTML=cards.map(c=>{const col=HEX[c.st.c],w=weight(c.k),r=rows(c.k,1,[]),nd=r.length;
    return `<div class="dcard" data-c="${c.st.c}" style="--c:${col}"><button class="dhead" type="button" data-k="${esc(c.k)}"><small>${esc(c.st.short||c.st.name)}${c.stage?' · the whole stage':c.top?'':' · process'}</small><b>${esc(P(c.k).name)}</b><span>${c.stage?`${countProcs(c.k)} diagrams · ${w} steps in all · the processes below`:`${w} ${w===1?'step':'steps'}${nd?` · ${nd} ${nd===1?'diagram':'diagrams'} inside`:''}`}</span></button>${nd?`<ul class="drows">${r.map(x=>{const ww=weight(x.k);return `<li><button class="drow" type="button" data-k="${esc(x.k)}" style="--d:${Math.min(x.d,4)}"><span class="dn">${esc(P(x.k).name)}</span><span class="bar"><i style="width:${Math.max(4,Math.round(ww/maxW*100))}%"></i></span><span class="n">${ww}</span></button></li>`}).join('')}</ul>`:''}</div>`}).join('');
  $('#dirleg').innerHTML=`<button type="button" data-f="" aria-pressed="${!DIRF}">All Stages</button>`+S.map(s=>`<button type="button" data-f="${s.c}" aria-pressed="${DIRF===s.c}"><i style="background:${HEX[s.c]}"></i>${esc(s.short||s.name)}</button>`).join('');
  $$('#dirleg button').forEach(b=>b.onclick=()=>{DIRF=b.dataset.f;renderIce()});
  if(DIRF)$$('#ice .dcard').forEach(c=>c.hidden=c.dataset.c!==DIRF);
  $$('#ice [data-k]').forEach(e=>e.onclick=()=>{navPath=PA[e.dataset.k]||[root,e.dataset.k];openProc(e.dataset.k)})}

/* ---------------- tree ---------------- */
function renderTree(){let h='';const root=M.meta.root;const kidsOf=k=>{const out=[];for(const n of P(k).nodes)if(n.to&&P(n.to)&&PA[n.to]&&PA[n.to].length===PA[k].length+1&&PA[n.to][PA[k].length-1]===k&&!out.includes(n.to))out.push(n.to);return out};
  const row=(k,d)=>{h+=`<button type="button" data-k="${esc(k)}" style="padding-left:${8+d*14}px" class="${k===cur?'cur':''}"><i style="background:${colOf(k)}"></i>${esc(P(k).name)}${DP.has(k)?'<span class="ed">Unsaved</span>':`<em>${weight(k)}</em>`}</button>`;kidsOf(k).forEach(c=>row(c,d+1))};
  if(P(root))h+=`<button type="button" data-k="${esc(root)}" class="${cur===root?'cur':''}"><i style="background:var(--navy)"></i>Life of Loan</button>`;
  (M.meta.stages||[]).forEach(s=>{if(s.id&&P(s.id)){h+=`<h4>${esc(s.short)}</h4>`;row(s.id,0)}});
  const orphan=Object.values(M.procs).filter(p=>!PA[p.id]&&!p.archived);if(orphan.length){h+='<h4>Not Linked Yet</h4>';orphan.sort((a,b)=>a.name.localeCompare(b.name)).forEach(p=>h+=`<button type="button" data-k="${esc(p.id)}" class="${p.id===cur?'cur':''}"><i style="background:var(--ink-3)"></i>${esc(p.name)}</button>`)}
  $('#tree').innerHTML=h;$$('#tree button').forEach(b=>b.onclick=()=>{navPath=PA[b.dataset.k]||[root,b.dataset.k];openProc(b.dataset.k)})}

/* ---------------- diagrams ---------------- */
let cur=null,sel=null,selE=null,navPath=[],VB={x:0,y:0,w:1000,h:600},LENS=null,DRAG=null,CONN=null;
const nodeById=id=>P(cur)&&P(cur).nodes.find(n=>n.id===id);
const ctr=n=>[n.x+n.w/2,n.y+n.h/2];
function shapeBox(n){return {x:n.x,y:n.y,w:n.w,h:n.h}}
function autoRoute(s,t){const [sx,sy]=ctr(s),[tx,ty]=ctr(t);const dx=tx-sx,dy=ty-sy;
  if(Math.abs(dx)>=Math.abs(dy)){const a=[dx>0?s.x+s.w:s.x,sy],b=[dx>0?t.x:t.x+t.w,ty];const mx=(a[0]+b[0])/2;return Math.abs(a[1]-b[1])<2?[a,b]:[a,[mx,a[1]],[mx,b[1]],b]}
  const a=[sx,dy>0?s.y+s.h:s.y],b=[tx,dy>0?t.y:t.y+t.h];const my=(a[1]+b[1])/2;return Math.abs(a[0]-b[0])<2?[a,b]:[a,[a[0],my],[b[0],my],b]}
function flowPts(p,f){const s=p.nodes.find(n=>n.id===f.s),t=p.nodes.find(n=>n.id===f.t);if(!s||!t)return null;return f.wp&&f.wp.length>1?f.wp:autoRoute(s,t)}
function wrapW(t,w){return wrap(t,Math.max(6,Math.floor((w-10)/6.4)))}
function drawProc(animate){
  const p=P(cur),svg=$('#dsvg');if(!p){svg.innerHTML='';return}
  const sc=colOf(cur),root=cur===M.meta.root;let es='',ls='',ns='',gs='';
  const groups=p.nodes.filter(n=>n.t==='U'&&n.exp);
  groups.forEach(n=>{const L=n.lb?[n.lb[0],n.lb[1]+12]:[n.x+8,n.y+18];gs+=`<g class="nd grp${n.adhoc?' adhoc':''}" data-v="${esc(n.id)}" tabindex="0" role="button" aria-label="${esc(n.n||'Group')}"><rect class="frame" x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="12"/><text x="${L[0]}" y="${L[1]}">${esc(n.n||'')}${n.adhoc?'  ·  done as needed':''}</text></g>`});
  const order=flowOrder(p);
  p.flows.forEach((f,i)=>{const pts=flowPts(p,f);if(!pts)return;const d=rpath(pts,8);const o=order.get(f.id)||0;
    es+=`<path class="e${selE===f.id?' sel':''}" id="ep-${i}" data-f="${esc(f.id)}" d="${d}" marker-end="url(#ar)" ${animate&&!RM?`style="stroke-dasharray:2000;stroke-dashoffset:2000;animation:draw .9s ${(o*.07).toFixed(2)}s forwards"`:''}/>`+(RM?'':`<path class="e flow" d="${d}" data-ff="${esc(f.id)}"/>`)+`<path class="ehit" data-f="${esc(f.id)}" d="${d}"/>`;
    if(f.n){let x,y,w;if(f.lb&&f.wp){x=f.lb[0]+f.lb[2]/2;y=f.lb[1]+10;w=Math.max(f.lb[2],60)}else{const m=pts[Math.floor((pts.length-1)/2)],m2=pts[Math.floor((pts.length-1)/2)+1]||m;x=(m[0]+m2[0])/2;y=(m[1]+m2[1])/2-6;w=110}
      ls+=wrapW(f.n,w+20).map((t,j)=>`<text class="elab" x="${x}" y="${y+j*13}" text-anchor="middle" ${animate&&!RM?`style="opacity:0;animation:fadein .4s ${(o*.07+.4).toFixed(2)}s forwards"`:''}>${esc(t)}</text>`).join('')}});
  p.nodes.forEach(n=>{if(n.t==='U'&&n.exp)return;const t=n.t,[cx,cy]=ctr(n);let g='';const o=(order.get('n:'+n.id)||0);
    if(isAct(n)){const drill=n.to&&P(n.to),nc=root&&drill?colOf(n.to):sc,nl=LITE.has(nc),cls=drill?' call'+(nl?' lite':''):(t==='C'?' ext':'');
      g+=`<rect class="box" x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="10" ${drill?`style="fill:${nc};stroke:${nc}"`:''}/>`;
      const L=wrapW(n.n||'',n.w).slice(0,5),y0=cy-(L.length-1)*7-(drill?5:0);g+=L.map((l,j)=>`<text x="${cx}" y="${y0+j*14}" text-anchor="middle" dominant-baseline="central">${esc(l)}</text>`).join('');
      if(drill)g+=`<rect x="${cx-8}" y="${n.y+n.h-16}" width="16" height="11" rx="2" class="plus"/><path class="plus" d="M${cx-4},${n.y+n.h-10.5}h8M${cx},${n.y+n.h-14.5}v8"/>`;
      if(docOf(n.n))g+=`<circle class="badge" cx="${n.x+n.w-2}" cy="${n.y+2}" r="9"/><text class="badge-t" x="${n.x+n.w-2}" y="${n.y+2.5}" text-anchor="middle" dominant-baseline="central">i</text>`;
      ns+=`<g class="nd${cls}" data-v="${esc(n.id)}" tabindex="0" role="button" aria-label="${esc(n.n)}" ${animate&&!RM?`style="opacity:0;animation:popin .45s ${(o*.07).toFixed(2)}s cubic-bezier(.2,.9,.3,1.3) forwards;transform-box:fill-box;transform-origin:center"`:''}>${g}</g>`}
    else{const r=Math.min(n.w,n.h)/2;
      if('SEIB'.includes(t)){g+=`<circle class="ev${t==='E'?' end':''}" cx="${cx}" cy="${cy}" r="${r}"/>`;if(t==='I'||t==='B')g+=`<circle class="ev" cx="${cx}" cy="${cy}" r="${r-4}" style="fill:none"/>`}
      else{const R=Math.max(n.w,n.h)/2;g+=`<path class="gw" d="M${cx},${cy-R}L${cx+R},${cy}L${cx},${cy+R}L${cx-R},${cy}Z"/>`;
        if(t==='X')g+=`<path class="sym" d="M${cx-7},${cy-7}L${cx+7},${cy+7}M${cx+7},${cy-7}L${cx-7},${cy+7}"/>`;if(t==='O')g+=`<circle class="sym" cx="${cx}" cy="${cy}" r="9"/>`;if(t==='P')g+=`<path class="sym" d="M${cx},${cy-10}V${cy+10}M${cx-10},${cy}H${cx+10}"/>`;
        if(t==='V')g+=`<circle class="sym" cx="${cx}" cy="${cy}" r="10" style="stroke-width:1.3"/><path class="sym" style="stroke-width:1.3" d="M${cx},${cy-6}L${cx+6},${cy-1}L${cx+4},${cy+6}H${cx-4}L${cx-6},${cy-1}Z"/>`}
      if(n.n){let lx=cx,ly=n.y+n.h+14,lw=110;if(n.lb){lx=n.lb[0]+n.lb[2]/2;ly=n.lb[1]+11;lw=Math.max(n.lb[2],90)}g+=wrapW(n.n,lw+10).slice(0,3).map((l,j)=>`<text class="evl" x="${lx}" y="${ly+j*13}" text-anchor="middle">${esc(l)}</text>`).join('')}
      ns+=`<g class="nd" data-v="${esc(n.id)}" tabindex="0" role="button" aria-label="${esc(n.n||nodeKind(t))}" ${animate&&!RM?`style="opacity:0;animation:popin .4s ${(o*.07).toFixed(2)}s cubic-bezier(.2,.9,.3,1.3) forwards;transform-box:fill-box;transform-origin:center"`:''}><rect x="${n.x-6}" y="${n.y-6}" width="${n.w+12}" height="${n.h+12}" fill="transparent"/>${g}</g>`}});
  svg.innerHTML=`<defs><marker id="ar" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0L10,5L0,10z" fill="var(--ink-3)"/></marker></defs><g id="vp">${gs}${es}${ls}${ns}<g id="handles"></g><path id="ghost" class="ghost" style="display:none"/><circle id="tok" class="token" r="9" style="display:none"/></g>`;
  wireNodes();markSel();lens()}
function flowOrder(p){const out=new Map(),inn=new Map();p.flows.forEach(f=>{(out.get(f.s)||out.set(f.s,[]).get(f.s)).push(f);inn.set(f.t,(inn.get(f.t)||0)+1)});
  const ord=new Map(),q=p.nodes.filter(n=>!inn.get(n.id)&&n.t!=='U').map(n=>[n.id,0]);const seen=new Set();
  while(q.length){const [id,d]=q.shift();if(seen.has(id))continue;seen.add(id);ord.set('n:'+id,d);for(const f of out.get(id)||[]){if(!ord.has(f.id))ord.set(f.id,d+.5);q.push([f.t,d+1])}}
  p.nodes.forEach(n=>{if(!ord.has('n:'+n.id))ord.set('n:'+n.id,(n.x||0)/150)});return ord}
function wireNodes(){
  $$('#dsvg .nd').forEach(g=>{const id=g.dataset.v;
    g.addEventListener('click',ev=>{ev.stopPropagation();if(DRAG&&DRAG.moved)return;if(ev.detail>1)return;pick(id)});
    g.addEventListener('dblclick',ev=>{ev.stopPropagation();const n=nodeById(id);if(!editing&&n&&n.to&&P(n.to)&&!(n.t==='U'&&n.exp))diveInto(n)});
    g.addEventListener('keydown',ev=>{if(ev.key==='Enter')pick(id)});
    g.addEventListener('mouseenter',e=>{if(DRAG)return;hoverNode(id,true);const n=nodeById(id);if(n&&!editing)tipNode(n,e)});g.addEventListener('mousemove',moveTip);g.addEventListener('mouseleave',()=>{hoverNode(id,false);hideTip()});
    g.addEventListener('pointerdown',e=>{if(!editing)return;e.stopPropagation();const n=nodeById(id);if(!n)return;const pt=svgPt(e);DRAG={id,x0:pt.x,y0:pt.y,ox:n.x,oy:n.y,moved:0,kids:n.t==='U'&&n.exp?P(cur).nodes.filter(k=>k.in===id).map(k=>[k,k.x,k.y]):[]};$('#canvas').setPointerCapture(e.pointerId)})});
  $$('#dsvg .ehit').forEach(h=>h.addEventListener('click',e=>{e.stopPropagation();pickFlow(h.dataset.f)}))}
let lastClick=null;
function hoverNode(id,on){if(LENS||playing)return;const p=P(cur);const ins=new Set(),outs=new Set();if(on){p.flows.forEach(f=>{if(f.t===id){ins.add(f.id);}if(f.s===id){outs.add(f.id)}})}
  const near=new Set([id]);p.flows.forEach(f=>{if(ins.has(f.id))near.add(f.s);if(outs.has(f.id))near.add(f.t)});
  $$('#dsvg .nd').forEach(g=>g.classList.toggle('dim',on&&!near.has(g.dataset.v)&&!g.classList.contains('grp')));
  $$('#dsvg path.e:not(.flow)').forEach(e=>{const f=e.dataset.f;e.style.opacity=on&&!ins.has(f)&&!outs.has(f)?'.15':'';e.style.stroke=on&&(ins.has(f)||outs.has(f))?'var(--sky)':'';e.style.strokeWidth=on&&(ins.has(f)||outs.has(f))?'2.6':''});
  $$('#dsvg path.flow').forEach(e=>e.style.opacity=on&&!ins.has(e.dataset.ff)&&!outs.has(e.dataset.ff)?'0':'')}
function svgPt(e){const svg=$('#dsvg');const p=svg.createSVGPoint();p.x=e.clientX;p.y=e.clientY;return p.matrixTransform(svg.getScreenCTM().inverse())}
function bounds(){const p=P(cur);if(!p||!p.nodes.length)return {x:0,y:0,w:600,h:400};let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;p.nodes.forEach(n=>{x0=Math.min(x0,n.x);y0=Math.min(y0,n.y);x1=Math.max(x1,n.x+n.w);y1=Math.max(y1,n.y+n.h+(n.lb?40:24))});p.flows.forEach(f=>(f.wp||[]).forEach(q=>{x0=Math.min(x0,q[0]);x1=Math.max(x1,q[0]);y0=Math.min(y0,q[1]);y1=Math.max(y1,q[1])}));return {x:x0-50,y:y0-130,w:x1-x0+100,h:y1-y0+170}}
function apply(){$('#dsvg').setAttribute('viewBox',`${VB.x} ${VB.y} ${VB.w} ${VB.h}`)}
function fitVB(readable){const b=bounds(),cv=$('#canvas'),cw=Math.max(cv.clientWidth,300),ch=Math.max(cv.clientHeight,200),ar=cw/ch;let w=b.w,h=b.h;if(w/h<ar)w=h*ar;else h=w/ar;const minW=cw/1.25;if(w<minW){w=minW;h=w/ar}
  if(readable){const maxW=cw/.62;if(w>maxW){w=maxW;h=w/ar;const v={x:b.x,y:b.y+b.h/2-h/2,w,h};if(b.h>h)v.y=b.y;return v}}return {x:b.x+b.w/2-w/2,y:b.y+b.h/2-h/2,w,h}}
function fit(readable){VB=fitVB(readable);apply()}
function animVB(to,dur=650){return new Promise(res=>{if(RM){VB=to;apply();return res()}const from={...VB};let t0=null;const f=t=>{t0=t0||t;const k=Math.min(1,(t-t0)/dur),e=1-Math.pow(1-k,3);VB={x:from.x+(to.x-from.x)*e,y:from.y+(to.y-from.y)*e,w:from.w+(to.w-from.w)*e,h:from.h+(to.h-from.h)*e};apply();k<1?requestAnimationFrame(f):res()};requestAnimationFrame(f)})}
function zoom(f,cx,cy){const nx=cx??VB.x+VB.w/2,ny=cy??VB.y+VB.h/2;VB={x:nx-(nx-VB.x)*f,y:ny-(ny-VB.y)*f,w:VB.w*f,h:VB.h*f};apply()}
async function diveInto(n){hideTip();closeRR();const svg=$('#dsvg');const ar=VB.w/VB.h;let w=n.w*2.2,h=w/ar;await animVB({x:n.x+n.w/2-w/2,y:n.y+n.h/2-h/2,w,h},560);svg.style.transition='opacity .18s';svg.style.opacity='0';await new Promise(r=>setTimeout(r,170));if(navPath[navPath.length-1]!==n.to)navPath=navPath.concat(n.to);openProc(n.to,{dive:1});svg.style.opacity='1'}
function wireCanvas(){const cv=$('#canvas');let pan=null;
  cv.addEventListener('wheel',e=>{e.preventDefault();const pt=svgPt(e);zoom(e.deltaY>0?1.12:1/1.12,pt.x,pt.y)},{passive:false});
  cv.addEventListener('pointerdown',e=>{if(e.target.closest('.nd')||e.target.closest('.tag')||e.target.closest('.handle')||e.target.closest('.ehit'))return;pan={x:e.clientX,y:e.clientY,vx:VB.x,vy:VB.y,m:0};cv.setPointerCapture(e.pointerId);cv.classList.add('grab')});
  cv.addEventListener('pointermove',e=>{if(CONN){const pt=svgPt(e);const s=nodeById(CONN.from);const [sx,sy]=ctr(s);$('#ghost').style.display='';$('#ghost').setAttribute('d',`M${sx},${sy} L${pt.x},${pt.y}`);return}
    if(DRAG){const pt=svgPt(e),dx=pt.x-DRAG.x0,dy=pt.y-DRAG.y0;if(Math.abs(dx)+Math.abs(dy)>3){if(!DRAG.moved){snapU();DRAG.moved=1}const n=nodeById(DRAG.id);n.x=Math.round(DRAG.ox+dx);n.y=Math.round(DRAG.oy+dy);DRAG.kids.forEach(([k,x,y])=>{k.x=Math.round(x+dx);k.y=Math.round(y+dy)});
      const ids=new Set([DRAG.id,...DRAG.kids.map(k=>k[0].id)]);P(cur).flows.forEach(f=>{if(ids.has(f.s)||ids.has(f.t)){delete f.wp;delete f.lb}});if(n.lb)delete n.lb;cancelAnimationFrame(DRAG.raf);DRAG.raf=requestAnimationFrame(()=>{drawProc(false);showHandles()})}return}
    if(!pan)return;const r=cv.getBoundingClientRect();const dx=e.clientX-pan.x,dy=e.clientY-pan.y;if(Math.abs(dx)+Math.abs(dy)>3)pan.m=1;VB.x=pan.vx-dx/r.width*VB.w;VB.y=pan.vy-dy/r.height*VB.h;apply()});
  const up=e=>{if(CONN){const el=document.elementFromPoint(e.clientX,e.clientY);const g=el&&el.closest&&el.closest('.nd');if(g&&g.dataset.v!==CONN.from){snapU();P(cur).flows.push({id:'f'+Date.now().toString(36),s:CONN.from,t:g.dataset.v});touchP(cur);drawProc(false);pick(CONN.from)}CONN=null;$('#ghost').style.display='none';return}
    if(DRAG){const d=DRAG;if(d.moved)touchP(cur);else pick(d.id);setTimeout(()=>DRAG=null,0);return}
    if(pan&&!pan.m&&(sel||selE)){sel=null;selE=null;markSel();closeRR();showHandles()}pan=null;cv.classList.remove('grab')};
  cv.addEventListener('pointerup',up);cv.addEventListener('pointercancel',up);
  $('#b-fit').onclick=()=>animVB(fitVB(false));$('#b-zin').onclick=()=>zoom(1/1.25);$('#b-zout').onclick=()=>zoom(1.25);$('#b-play').onclick=play;
  $('#b-add').onclick=()=>{const p=P(cur);snapU();const id='n'+Date.now().toString(36);p.nodes.push({id,t:'T',n:'New Step',x:Math.round(VB.x+VB.w/2-50),y:Math.round(VB.y+VB.h/2-38),w:100,h:76});touchP(cur);drawProc(false);pick(id,true)};
  $('#b-bpmn').onclick=async()=>{try{await navigator.clipboard.writeText(toBPMN(cur));flash('#b-bpmn','Copied')}catch(e){flash('#b-bpmn','Copy blocked')}};
  addEventListener('keydown',e=>{if(!editing||!sel||/INPUT|TEXTAREA|SELECT/.test(e.target.tagName))return;if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();deleteNode(sel)}})}
function flash(s,t){const b=$(s),o=b.lastChild.textContent;b.lastChild.textContent=t;setTimeout(()=>b.lastChild.textContent=o,1500)}
function showHandles(){const g=$('#handles');if(!g)return;g.innerHTML='';if(!editing||!sel)return;const n=nodeById(sel);if(!n||n.t==='E')return;g.innerHTML=`<circle class="handle" cx="${n.x+n.w+10}" cy="${n.y+n.h/2}" r="8"><title>Drag to another step to connect</title></circle>`;
  g.querySelector('.handle').addEventListener('pointerdown',e=>{e.stopPropagation();CONN={from:sel};$('#canvas').setPointerCapture(e.pointerId)})}
function markSel(){$$('#dsvg .nd').forEach(g=>g.classList.toggle('sel',g.dataset.v===sel));$$('#dsvg path.e:not(.flow)').forEach(e=>e.classList.toggle('sel',e.dataset.f===selE))}
function lens(){if(!LENS){$$('#dsvg .nd').forEach(g=>g.classList.remove('dim','lit'));return}const p=P(cur);$$('#dsvg .nd').forEach(g=>{const n=p.nodes.find(x=>x.id===g.dataset.v);if(!n)return;const d=docOf(n.n),hit=d&&(d.wg||[]).some(w=>w.t===LENS);g.classList.toggle('lit',!!hit);g.classList.toggle('dim',!hit&&isAct(n))})}
function centerOn(id){const n=nodeById(id);if(!n)return;const cv=$('#canvas');const open=$('#rr').classList.contains('open')&&!$('#rr').classList.contains('wide');const frac=open&&innerWidth>700?Math.max(.1,(cv.clientWidth-innerWidth*.75)/cv.clientWidth/2):.5;animVB({...VB,x:n.x+n.w/2-VB.w*frac,y:n.y+n.h/2-VB.h/2},450)}
/* walk through */
let playing=false;
async function play(){if(playing){playing=false;return}const p=P(cur);if(!p||!p.flows.length)return;playing=true;$('#b-play').classList.add('on');$('#b-play').lastChild.textContent='Stop';
  const out={};p.flows.forEach((f,i)=>(out[f.s]=out[f.s]||[]).push(i));const inn=new Set(p.flows.map(f=>f.t));let v=(p.nodes.find(n=>n.t==='S'&&out[n.id]&&!n.in)||p.nodes.find(n=>out[n.id]&&!inn.has(n.id))||{}).id;if(!v){playing=false;return}
  const seen=new Set(),tok=$('#tok');tok.style.display='';const lit=id=>{const g=document.querySelector(`#dsvg .nd[data-v="${CSS.escape(id)}"]`);if(g)g.classList.add('lit')};lit(v);
  const narrate=id=>{const n=nodeById(id);if(n&&isAct(n)&&n.n)showStep({name:n.n,t:n.t,to:n.to,proc:cur,v:id,walk:1})};narrate(v);
  while(playing){seen.add(v);const ei=(out[v]||[]).find(i=>!seen.has(p.flows[i].t));if(ei==null)break;const path=document.getElementById('ep-'+ei);if(!path)break;const L=path.getTotalLength(),dur=RM?1:Math.min(1400,350+L*2.2);
    await new Promise(r=>{let t0=null;const f=t=>{if(!playing)return r();t0=t0||t;const k=Math.min(1,(t-t0)/dur),pt=path.getPointAtLength(L*k);tok.setAttribute('cx',pt.x);tok.setAttribute('cy',pt.y);k<1?requestAnimationFrame(f):r()};requestAnimationFrame(f)});
    v=p.flows[ei].t;lit(v);const n=nodeById(v);if(n&&isAct(n)){narrate(v);await new Promise(r=>setTimeout(r,RM?400:1500))}else await new Promise(r=>setTimeout(r,RM?0:250))}
  await new Promise(r=>setTimeout(r,800));playing=false;tok.style.display='none';$('#b-play').classList.remove('on');$('#b-play').lastChild.textContent='Walk Through';$$('#dsvg .nd').forEach(g=>g.classList.remove('lit'));lens()}

/* open a diagram */
let skipHash=false;
function openProc(k,o={}){if(!P(k))return;if(GAL.on&&!o.keepGal)galaxy(false);cur=k;sel=null;selE=null;playing=false;
  if(!navPath.length||navPath[navPath.length-1]!==k){const i=navPath.indexOf(k);navPath=i>=0?navPath.slice(0,i+1):(PA[k]||[M.meta.root,k])}
  if(!o.noHash){const h='#p-'+slug(P(k).name);if(location.hash!==h)try{history.replaceState(history.state,'',location.pathname+location.search+h)}catch(e){}}
  showPage('explorer');const p=P(k),s=stageOf(k),d=docOf(p.name);
  $('#crumbs').innerHTML=navPath.map((x,i)=>i===navPath.length-1?`<b>${esc(P(x)?P(x).name:'')}</b>`:`<button type="button" data-i="${i}">${esc(P(x)?P(x).name:'')}</button><span>›</span>`).join('');
  $$('#crumbs button').forEach(b=>b.onclick=async()=>{const i=+b.dataset.i;const child=navPath[i+1];navPath=navPath.slice(0,i+1);openProc(navPath[i]);const n=child&&P(navPath[i]).nodes.find(n=>n.to===child);if(n&&!RM){const ar=VB.w/VB.h,to={...VB};let w=n.w*2.2,h=w/ar;VB={x:n.x+n.w/2-w/2,y:n.y+n.h/2-h/2,w,h};apply();animVB(to,600)}});
  const acts=p.nodes.filter(isAct).length,subs=p.nodes.filter(n=>n.to&&P(n.to)).length;
  $('#cinfo').innerHTML=`<h2>${esc(p.name)}</h2>${s?`<span class="tag"><i style="width:9px;height:9px;border-radius:2px;background:${HEX[s.c]}"></i>${esc(s.short)}</span>`:''}<span class="tag">${acts} steps</span>${subs?`<span class="tag">${subs} open further diagrams</span>`:''}${p.adhoc?'<span class="tag">Done as needed</span>':''}${p.draft?'<span class="tag draft">Draft, not yet published</span>':''}<button class="tag" type="button" id="aboutp">About This Diagram</button>${LENS?`<button class="tag" type="button" id="lensx">Showing ${esc(LENS)} ×</button>`:''}`;
  $('#aboutp').onclick=()=>showProcSummary(k,true);const lx=$('#lensx');if(lx)lx.onclick=()=>{LENS=null;openProc(cur,{keep:1,noHash:1})};
  drawProc(!o.keep);renderTree();
  if(!o.keep){if(o.dive&&!RM){const to=fitVB(true);VB={x:to.x+to.w*.35,y:to.y+to.h*.35,w:to.w*.3,h:to.h*.3};apply();animVB(to,700)}else VB=fitVB(true),apply()}
  closeRR();$('#znote').textContent=editing?'Drag steps to move them · drag the sky dot to connect · Delete removes':'Scroll to zoom · drag to move · hover a step · double-click a filled box to go inside'}
function pick(id,focus){sel=id;selE=null;markSel();showHandles();const n=nodeById(id);if(!n)return;if(n.t==='U'&&n.exp){showGroup(n);return}showStep({name:n.n,t:n.t,to:n.to,proc:cur,v:id},focus);requestAnimationFrame(()=>centerOn(id))}
function pickFlow(fid){selE=fid;sel=null;markSel();showHandles();const p=P(cur),f=p.flows.find(x=>x.id===fid);if(!f)return;const s=p.nodes.find(n=>n.id===f.s),t=p.nodes.find(n=>n.id===f.t);
  rrHead(colOf(cur),'Arrow in '+p.name,(s&&(s.n||nodeKind(s.t)))+' → '+(t&&(t.n||nodeKind(t.t))),'');rewireHead=()=>{};EC=null;
  $('#rr-b').innerHTML=`<div class="col"><div class="sec"><h3>What This Arrow Means</h3><p>${f.n?`When “${esc(f.n)}”, the work moves from ${esc(s.n||nodeKind(s.t))} to ${esc(t.n||nodeKind(t.t))}.`:`After ${esc(s.n||nodeKind(s.t))}, the work moves to ${esc(t.n||nodeKind(t.t))}.`}</p></div>${editing?`<div class="sec"><div class="fld"><label for="fl-n">Label</label><input id="fl-n" value="${esc(f.n||'')}"></div><div class="erow"><button class="btn" type="button" id="fl-r">Straighten the Route</button><button class="btn warn" type="button" id="fl-d">Delete This Arrow</button></div></div>`:''}</div>`;openRR();
  if(editing){$('#fl-n').oninput=e=>{if(!e.target.dataset.s){snapU();e.target.dataset.s=1}const v=e.target.value.trim();if(v)f.n=v;else delete f.n;delete f.lb;touchP(cur);const keep={...VB};drawProc(false);VB=keep;apply();selE=fid;markSel()};
    $('#fl-r').onclick=()=>{snapU();delete f.wp;delete f.lb;touchP(cur);drawProc(false);selE=fid;markSel()};$('#fl-d').onclick=()=>{snapU();p.flows=p.flows.filter(x=>x!==f);touchP(cur);selE=null;closeRR();drawProc(false)}}}

/* ---------------- right rail ---------------- */
const RR=$('#rr');let EC=null,rewireHead=()=>{};
function closeRR(){RR.classList.remove('open','slim');RR.setAttribute('aria-hidden','true');if(window.MismoBack)MismoBack.check()}
if(window.MismoBack)MismoBack.layer({isOpen:()=>RR.classList.contains('open'),close:()=>{closeRR();sel=null;selE=null;markSel();showHandles()}});
function openRR(){RR.classList.add('open');RR.setAttribute('aria-hidden','false');$('#rr-b').scrollTop=0;if(window.MismoBack)MismoBack.check()}
function rrHead(color,small,title,btns){RR.classList.remove('slim');const h=$('#rr-h');h.style.background=`linear-gradient(120deg,${color},color-mix(in srgb,${color} 62%,#06202f))`;
  h.innerHTML=`<small>${esc(small)}</small><h2>${esc(title)}</h2><div class="crow2">${btns||''}</div><div class="rr-x"><button type="button" id="rr-wide" title="${RR.classList.contains('wide')?'Back to normal size':'Expand'}"><svg viewBox="0 0 24 24">${RR.classList.contains('wide')?'<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>':'<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'}</svg></button><button type="button" id="rr-close" title="Close"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>`;
  $('#rr-wide').onclick=()=>{RR.classList.toggle('wide');rrHead(color,small,title,btns);rewireHead()};$('#rr-close').onclick=()=>{closeRR();sel=null;selE=null;markSel();showHandles()}}
function placesOf(name){const out=[];for(const k in M.procs){if(!PA[k])continue;M.procs[k].nodes.forEach(n=>{if(n.n===name&&isAct(n))out.push({k,id:n.id})})}return out}
function docHTML(d,L,R){const sec=(t,h)=>`<div class="sec">${t}${h}</div>`;
  (d.s||[]).forEach(s=>{if(!(s.b||[]).length)return;const target=s.k==='def'||s.k==='ov'||s.k==='how'||s.k==='mb'||s.k==='other'||s.k==='more'||s.k==='hist'?L:R;target.push(sec(`<h3>${esc({def:'Definition',ov:'Overview',how:'What Happens',mb:'MISMO-Based Products',hist:'Historical MISMO Products',more:'More Information'}[s.k]||s.t||'More')}</h3>${s.t&&s.k!=='def'&&!/^MISMO[- ]Based|^What happens during this process\??$|^Historical/i.test(s.t)&&s.k!=='other'?`<h4>${esc(s.t.replace(/^Overview:?\s*/i,''))}</h4>`:''}`,blocksHTML(s.b)))});
  if(!hasWU(d)){L.push(sec('<h3>MISMO Write-Up</h3>','<p class="none">No MISMO write-up for this step yet; the definition above is from the published model.</p>'));return}
  R.unshift(sec('<h3>MISMO Products</h3>',(d.p||[]).length?`<ul class="plist">${d.p.map(x=>x.note?`<li class="pnote">${esc(x.t)}</li>`:`<li>${https(x.h)&&/^https:/.test(https(x.h))?`<a href="${esc(https(x.h))}" target="_blank" rel="noopener">${esc(x.t)}</a>`:esc(x.t)}${x.d?`<span class="pdesc">${esc(x.d.startsWith(x.t)?x.d.slice(x.t.length).replace(/^\s*[-–:]\s*/,''):x.d)}</span>`:''}</li>`).join('')}</ul>`:'<p class="none">None listed.</p>'));
  R.unshift(sec('<h3>MISMO Workgroups</h3>',((d.wg||[]).length?`<div class="chips">${d.wg.map(w=>`<button class="tag" type="button" data-wg="${esc(w.t)}">${esc(w.t)}</button>`).join('')}</div>`:'<p class="none">None listed.</p>')+(d.wgNote?`<p style="margin-top:10px;color:var(--ink-2);font-size:14px">${esc(d.wgNote)}</p>`:'')+((d.wg||[]).some(w=>w.h)?`<p style="margin-top:8px;font-size:13.5px">${d.wg.filter(w=>w.h&&/^https?:/.test(w.h)).map(w=>`<a href="${esc(https(w.h))}" target="_blank" rel="noopener">${esc(w.t)} page&nbsp;↗</a>`).join(' · ')}</p>`:'')))}
function showStep(s,focus){
  const p=P(s.proc),n=p&&p.nodes.find(x=>x.id===s.v),d=docOf(s.name),drill=s.to&&P(s.to);
  const kind=isAct({t:s.t,exp:0})?(drill?'Step That Opens a Diagram':'Step'):nodeKind(s.t);
  rrHead(colOf(s.proc),kind+' in '+(p?p.name:''),s.name||nodeKind(s.t),drill?`<button class="btn" type="button" id="rr-open">Go Inside This Diagram&nbsp;→</button>`:'');
  rewireHead=()=>{const o=$('#rr-open');if(o)o.onclick=()=>{closeRR();if(cur===s.proc&&n&&$('#pg-explorer').classList.contains('on'))diveInto(n);else{navPath=(PA[s.proc]||[]).concat(s.to);openProc(s.to)}}};rewireHead();
  if(editing&&n){EC=null;$('#rr-b').innerHTML=editForm(p,n);openRR();wireEdit(p,n,focus);return}
  const L=[],R=[];if(d)docHTML(d,L,R);else L.push(`<div class="sec"><h3>Overview</h3><p class="none">${isAct({t:s.t})?(drill?'This step has its own diagram. Go inside to see its steps.':'No MISMO write-up for this step yet.'):'This marks a point in the flow.'}</p></div>`);
  const pl=placesOf(s.name);if(isAct({t:s.t})&&s.name)R.push(`<div class="sec"><h3>Where It Appears (${pl.length})</h3><div class="where">${pl.map(x=>`<button type="button" data-k="${esc(x.k)}" data-i="${esc(x.id)}"><b>${esc(P(x.k).name)}</b><br>${esc((PA[x.k]||[]).map(i=>P(i).name).join(' › '))}</button>`).join('')}</div></div>`);
  if(n){const ins=p.flows.filter(f=>f.t===n.id),outs=p.flows.filter(f=>f.s===n.id),nm=id=>{const x=p.nodes.find(y=>y.id===id);return x?(x.n||nodeKind(x.t)):''};
    R.push(`<div class="sec"><h3>Comes After</h3><div class="conn">${ins.length?ins.map(f=>`<div>${esc(nm(f.s))}${f.n?` <span class="tag">${esc(f.n)}</span>`:''}</div>`).join(''):'<span class="none">Nothing; this is where it begins.</span>'}</div><h3 style="margin-top:14px">Leads To</h3><div class="conn">${outs.length?outs.map(f=>`<div>${esc(nm(f.t))}${f.n?` <span class="tag">${esc(f.n)}</span>`:''}</div>`).join(''):'<span class="none">Nothing; this is where it ends.</span>'}</div></div>`)}
  EC=null;$('#rr-b').innerHTML=`<div class="col">${L.join('')}</div><div class="col">${R.join('')}</div>`;RR.classList.toggle('slim',!hasWU(d));openRR();
  $$('#rr-b [data-wg]').forEach(x=>x.onclick=()=>openWG(x.dataset.wg));
  $$('#rr-b .where button').forEach(x=>x.onclick=()=>{navPath=PA[x.dataset.k]||[M.meta.root,x.dataset.k];openProc(x.dataset.k);setTimeout(()=>pick(x.dataset.i),80)})}
function showGroup(n){const p=P(cur);const kids=p.nodes.filter(k=>k.in===n.id&&isAct(k));rrHead(colOf(cur),'Group in '+p.name,n.n||'Group','');rewireHead=()=>{};EC=null;
  $('#rr-b').innerHTML=`<div class="col"><div class="sec"><h3>About This Group</h3><p>${n.adhoc?'These steps are done as needed, in any order.':'These steps run together as one part of the diagram.'}</p></div>${editing?`<div class="sec"><div class="fld"><label for="g-n">Group Name</label><input id="g-n" value="${esc(n.n||'')}"></div></div>`:''}</div><div class="col"><div class="sec"><h3>Steps in This Group (${kids.length})</h3><div class="wglist">${kids.map(k=>`<button type="button" data-i="${esc(k.id)}" style="border-left-color:${colOf(cur)}"><b>${esc(k.n)}</b><span>${docOf(k.n)?'MISMO write-up':''}</span></button>`).join('')}</div></div></div>`;openRR();
  $$('#rr-b .wglist button').forEach(b=>b.onclick=()=>pick(b.dataset.i));const gn=$('#g-n');if(gn)gn.oninput=()=>{if(!gn.dataset.s){snapU();gn.dataset.s=1}n.n=gn.value;touchP(cur);const k={...VB};drawProc(false);VB=k;apply();sel=n.id;markSel()}}
function showProcSummary(k,about){const p=P(k);if(!p)return;const names=[...descNames(k)],d=docOf(p.name)||{},st=stageOf(k);const wg=new Set(),pr=new Set();names.concat(p.name).forEach(n=>{const x=docOf(n);if(!x)return;(x.wg||[]).forEach(w=>wg.add(w.t));(x.p||[]).forEach(q=>pr.add(q.t))});
  rrHead(colOf(k),'Process Diagram'+(st?' in '+st.short:''),p.name,about?'':`<button class="btn" type="button" id="rr-open">Open the Diagram&nbsp;→</button>`);
  rewireHead=()=>{const o=$('#rr-open');if(o)o.onclick=()=>{closeRR();navPath=PA[k]||[M.meta.root,k];openProc(k)}};rewireHead();
  const acts=p.nodes.filter(n=>isAct(n)&&n.n);
  if(editing){EC=null;$('#rr-b').innerHTML=`<div class="col"><div class="sec"><div class="fld"><label for="p-n">Diagram Name</label><input id="p-n" value="${esc(p.name)}"></div><label style="display:flex;gap:8px;align-items:center;font-size:14px"><input type="checkbox" id="p-ad" ${p.adhoc?'checked':''} style="width:18px;height:18px"> Steps are done as needed, in any order</label><label style="display:flex;gap:8px;align-items:center;font-size:14px;margin-top:8px"><input type="checkbox" id="p-dr" ${p.draft?'checked':''} style="width:18px;height:18px"> Draft, not yet published</label></div>${docEditor(p.name)}</div>`;openRR();
    const pn=$('#p-n');pn.oninput=()=>{if(!pn.dataset.s){snapU();pn.dataset.s=1}p.name=pn.value;touchP(k);index();renderTree()};pn.onchange=()=>{const old=pn.dataset.o||'';};
    $('#p-ad').onchange=e=>{snapU();p.adhoc=e.target.checked?1:0;touchP(k)};$('#p-dr').onchange=e=>{snapU();p.draft=e.target.checked?1:0;touchP(k)};wireDocEditor(p.name);return}
  const L=[],R=[];if(d.s&&d.s.length)docHTML(d,L,R);else{L.push(`<div class="sec"><h3>Overview</h3><p>${esc(p.name)} holds ${names.length} ${names.length===1?'step':'steps'}${acts.some(n=>n.to&&P(n.to))?' across its own diagram and the diagrams inside it':''}; ${guidedCount(names)} of them have MISMO write-ups.</p></div>`);
    R.push(`<div class="sec"><h3>MISMO Workgroups (${wg.size})</h3>${wg.size?`<div class="chips">${[...wg].sort().map(w=>`<button class="tag" type="button" data-wg="${esc(w)}">${esc(w)}</button>`).join('')}</div>`:'<p class="none">None listed for these steps yet.</p>'}</div><div class="sec"><h3>MISMO Products (${pr.size})</h3>${pr.size?`<ul class="plist">${[...pr].sort().map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`:'<p class="none">None listed for these steps yet.</p>'}</div>`)}
  L.push(`<div class="sec"><h3>Steps in This Diagram (${acts.length})</h3><div class="wglist">${acts.map(n=>`<button type="button" data-i="${esc(n.id)}" style="border-left-color:${colOf(k)}"><b>${esc(n.n)}</b><span>${n.to&&P(n.to)?'Opens a diagram':isWU(n.n)?'MISMO write-up':docOf(n.n)?'Definition':''}</span></button>`).join('')}</div></div>`);
  EC=null;$('#rr-b').innerHTML=`<div class="col">${L.join('')}</div><div class="col">${R.join('')}</div>`;openRR();
  $$('#rr-b .wglist button').forEach(b=>b.onclick=()=>{if(cur!==k||!$('#pg-explorer').classList.contains('on')){navPath=PA[k]||[M.meta.root,k];openProc(k)}setTimeout(()=>pick(b.dataset.i),80)});
  $$('#rr-b [data-wg]').forEach(x=>x.onclick=()=>openWG(x.dataset.wg))}

/* ---------------- editing a step ---------------- */
function setEdit(on){if(on&&!canEdit())on=false;editing=on;$$('[data-edit]').forEach(b=>{b.classList.toggle('on',on);b.lastChild.textContent=on?'Editing':'Edit Mode'});$('#b-add').hidden=!on;$('#canvas').classList.toggle('edit',on);
  if(ready){renderStart();renderMap();if($('#pg-explorer').classList.contains('on')&&P(cur)){const k={...VB};drawProc(false);VB=k;apply();if(sel)pick(sel)}}$('#znote').textContent=on?'Drag steps to move them · drag the sky dot to connect · Delete removes':'Scroll to zoom · drag to move · hover a step · double-click a filled box to go inside';updSave()}
$$('[data-edit]').forEach(b=>b.onclick=()=>setEdit(!editing));
function editForm(p,n){const procOpts=Object.values(M.procs).sort((a,b)=>a.name.localeCompare(b.name)).map(q=>`<option value="${esc(q.id)}" ${n.to===q.id?'selected':''}>${esc(q.name)}</option>`).join('');
  const outs=p.flows.map((f,i)=>[f,i]).filter(([f])=>f.s===n.id);const nodeOpts=t=>p.nodes.filter(x=>x.id!==n.id&&!(x.t==='U'&&x.exp)).map(x=>`<option value="${esc(x.id)}" ${x.id===t?'selected':''}>${esc(x.n||nodeKind(x.t))}</option>`).join('');
  return `<div class="col"><div class="sec"><div class="fld"><label for="f-name">Name</label><input id="f-name" value="${esc(n.n)}"></div>
  <div class="fld"><label for="f-type">Type</label><select id="f-type">${TYPES.map(t=>`<option value="${t[0]}" ${t[0]===n.t?'selected':''}>${t[1]}</option>`).join('')}</select></div>
  <div class="fld" ${n.t==='C'||n.t==='U'?'':'hidden'}><label for="f-to">Opens This Diagram</label><select id="f-to"><option value="">None</option>${procOpts}<option value="__new">Create a New Diagram</option></select></div>
  <div class="fld"><label>Leads To</label><div id="f-e">${outs.map(([f,i])=>`<div class="lrow" data-ei="${i}"><select aria-label="Leads to">${nodeOpts(f.t)}</select><input value="${esc(f.n||'')}" placeholder="Label (optional)" aria-label="Arrow label"><button class="xbtn" type="button" data-x aria-label="Remove arrow">×</button></div>`).join('')}</div><button class="btn" type="button" id="f-addc">Add an Arrow</button><span class="note">Or drag the sky dot beside the step onto another step.</span></div>
  <div class="erow"><button class="btn" type="button" id="f-after"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>Add a Step After This</button><button class="btn warn" type="button" id="f-del">Delete This Step</button></div></div></div>
  <div class="col">${isAct(n)&&n.n?docEditor(n.n):'<div class="sec"><p class="none">Events and decision points don’t carry write-ups.</p></div>'}</div>`}
function docEditor(name){const d=docOf(name)||{s:[],wg:[],p:[]};const pl=placesOf(name).length;
  return `<div class="sec" id="de"><h3>Write-Up</h3><p class="note" style="margin-bottom:10px">Shared by every place “${esc(name)}” appears (${pl}). Start a line with “- ” for a bullet; write links as [text](https://…).</p>
  <div id="de-s">${(d.s||[]).map((s,i)=>secEd(s,i)).join('')}</div><button class="btn" type="button" id="de-add">Add a Section</button>
  <div class="fld" style="margin-top:14px"><span class="lab">MISMO Workgroups</span><div id="de-w">${(d.wg||[]).map(w=>pairRow('w',w)).join('')}</div><button class="btn" type="button" data-addr="w">Add a Workgroup</button></div>
  <div class="fld"><span class="lab">MISMO Products</span><div id="de-p">${(d.p||[]).map(x=>pairRow('p',x)).join('')}</div><button class="btn" type="button" data-addr="p">Add a Product</button></div></div>`}
const KINDS=[['def','Definition'],['ov','Overview'],['how','What Happens'],['mb','MISMO-Based Products'],['other','Other']];
function secEd(s,i){return `<div class="secbox" data-si="${i}"><div class="lrow"><select data-sk aria-label="Section kind">${KINDS.map(k=>`<option value="${k[0]}" ${s.k===k[0]?'selected':''}>${k[1]}</option>`).join('')}</select><button class="xbtn" type="button" data-sx aria-label="Remove section">×</button></div><div class="fld"><label>Heading</label><input data-st value="${esc(s.t||'')}"></div><div class="fld"><label>Text</label><textarea data-sb>${esc(blocksText(s.b))}</textarea></div></div>`}
const pairRow=(k,v)=>`<div class="lrow" data-r="${k}"><input data-rt value="${esc(v.t||'')}" placeholder="${k==='w'?'Workgroup name':'Product name'}" aria-label="Name"${k==='w'?' list="wg-dl"':''}><input data-rh value="${esc(v.h||'')}" placeholder="https:// link (optional)" aria-label="Link"><button class="xbtn" type="button" data-rx aria-label="Remove">×</button></div>`;
function wireDocEditor(name){let dl=$('#wg-dl');if(!dl){dl=document.createElement('datalist');dl.id='wg-dl';document.body.appendChild(dl)}dl.innerHTML=Object.keys(idx().wg).sort().map(w=>`<option value="${esc(w)}">`).join('');
  const box=$('#de');if(!box)return;let sn=false;const once=()=>{if(!sn){snapU();sn=true}};
  const read=()=>{const s=$$('#de-s .secbox').map(b=>({k:b.querySelector('[data-sk]').value,t:b.querySelector('[data-st]').value.trim(),b:textBlocks(b.querySelector('[data-sb]').value)})).filter(s=>s.t||s.b.length);
    const pr=k=>$$('#de-'+k+' .lrow').map(r=>{const t=r.querySelector('[data-rt]').value.trim(),h=r.querySelector('[data-rh]').value.trim();const o={t};if(/^https:\/\//.test(h))o.h=h;return o}).filter(o=>o.t);
    const old=docOf(name)||{};const d={name,s,wg:pr('w'),p:pr('p')};if(old.wgNote)d.wgNote=old.wgNote;M.docs[name]=d;touchD(name);if(cur&&$('#pg-explorer').classList.contains('on')){const k={...VB};drawProc(false);VB=k;apply();markSel();showHandles()}};
  box.addEventListener('input',()=>{once();read()});box.addEventListener('change',()=>{once();read()});box.addEventListener('focusout',()=>{sn=false});
  box.addEventListener('click',e=>{const x=e.target.closest('[data-sx],[data-rx]');if(x){snapU();x.closest('.secbox,.lrow').remove();read();return}
    const a=e.target.closest('[data-addr]');if(a){const k=a.dataset.addr;$('#de-'+k).insertAdjacentHTML('beforeend',pairRow(k,{}));$('#de-'+k).lastElementChild.querySelector('input').focus();return}
    if(e.target.id==='de-add'){const n=$$('#de-s .secbox').length;$('#de-s').insertAdjacentHTML('beforeend',secEd({k:'other',t:'',b:[]},n));$('#de-s').lastElementChild.querySelector('[data-st]').focus()}})}
function wireEdit(p,n,focus){const nm=$('#f-name');if(focus){nm.focus();nm.select()}let sn=false;const once=()=>{if(!sn){snapU();sn=true}};const oldName=n.n;
  const redraw=()=>{const k={...VB};drawProc(false);VB=k;apply();sel=n.id;markSel();showHandles();renderTree()};
  nm.oninput=()=>{once();n.n=nm.value;touchP(p.id);redraw();const h=$('#rr-h h2');if(h)h.textContent=n.n};nm.onblur=()=>{sn=false};
  nm.onchange=()=>{const nw=n.n;if(nw!==oldName&&M.docs[oldName]&&!M.docs[nw]){M.docs[nw]={...clone(M.docs[oldName]),name:nw};touchD(nw);if(!placesOf(oldName).length){delete M.docs[oldName];touchD(oldName)}}pick(n.id)};
  $('#f-type').onchange=e=>{snapU();const t=e.target.value,c=ctr(n);n.t=t;if(!'CU'.includes(t))delete n.to;if(isAct({t})){if(n.w<80){n.w=100;n.h=76;n.x=Math.round(c[0]-50);n.y=Math.round(c[1]-38)}}else if('SEIBV'.includes(t)){n.w=n.h=36;n.x=Math.round(c[0]-18);n.y=Math.round(c[1]-18)}else{n.w=n.h=42;n.x=Math.round(c[0]-21);n.y=Math.round(c[1]-21)}delete n.lb;p.flows.forEach(f=>{if(f.s===n.id||f.t===n.id){delete f.wp;delete f.lb}});touchP(p.id);redraw();pick(n.id)};
  const to=$('#f-to');if(to)to.onchange=e=>{snapU();let k=e.target.value;if(k==='__new'){k='p'+Date.now().toString(36);M.procs[k]={id:k,name:n.n||'New Diagram',path:'/',nodes:[{id:k+'s',t:'S',n:'',x:80,y:120,w:36,h:36},{id:k+'e',t:'E',n:'',x:400,y:120,w:36,h:36}],flows:[{id:k+'f',s:k+'s',t:k+'e'}]};touchP(k)}if(k)n.to=k;else delete n.to;index();touchP(p.id);redraw();pick(n.id)};
  $$('#f-e .lrow').forEach(r=>{const f=p.flows[+r.dataset.ei];r.querySelector('select').onchange=e=>{snapU();f.t=e.target.value;delete f.wp;delete f.lb;touchP(p.id);redraw()};
    r.querySelector('input').oninput=e=>{once();const v=e.target.value.trim();if(v)f.n=v;else delete f.n;delete f.lb;touchP(p.id);redraw()};r.querySelector('input').onblur=()=>sn=false;
    r.querySelector('[data-x]').onclick=()=>{snapU();p.flows=p.flows.filter(x=>x!==f);touchP(p.id);redraw();pick(n.id)}});
  $('#f-addc').onclick=()=>{const t=p.nodes.find(x=>x.id!==n.id&&!(x.t==='U'&&x.exp));if(!t)return;snapU();p.flows.push({id:'f'+Date.now().toString(36),s:n.id,t:t.id});touchP(p.id);redraw();pick(n.id)};
  $('#f-after').onclick=()=>{snapU();const id='n'+Date.now().toString(36);const nn={id,t:'T',n:'New Step',x:n.x+n.w+70,y:Math.round(n.y+n.h/2-38),w:100,h:76};if(n.in)nn.in=n.in;p.nodes.push(nn);
    p.flows.forEach(f=>{if(f.s===n.id){f.s=id;delete f.wp;delete f.lb}});if(!p.adhoc)p.flows.push({id:'f'+Date.now().toString(36),s:n.id,t:id});touchP(p.id);redraw();pick(id,true)};
  $('#f-del').onclick=()=>deleteNode(n.id);
  if(isAct(n)&&n.n)wireDocEditor(n.n)}
function deleteNode(id){const p=P(cur);const n=p.nodes.find(x=>x.id===id);if(!n)return;snapU();const ins=p.flows.filter(f=>f.t===id),outs=p.flows.filter(f=>f.s===id);let F=p.flows.filter(f=>f.s!==id&&f.t!==id);
  ins.forEach(a=>outs.forEach(b=>{if(!F.some(f=>f.s===a.s&&f.t===b.t)){const f={id:'f'+Date.now().toString(36)+Math.random().toString(36).slice(2,5),s:a.s,t:b.t};if(b.n)f.n=b.n;F.push(f)}}));
  p.flows=F;p.nodes=p.nodes.filter(x=>x!==n).map(x=>{if(x.in===id)delete x.in;return x});touchP(cur);sel=null;closeRR();drawProc(false);showHandles()}

/* ---------------- workgroups & products ---------------- */
function stageBar(list){const c={};list.forEach(s=>{const st=stageOf(s.proc);if(st)c[st.c]=(c[st.c]||0)+1});const t=list.length||1;return `<div class="sbar">${(M.meta.stages||[]).map(s=>c[s.c]?`<i style="width:${c[s.c]/t*100}%;background:${HEX[s.c]}" title="${esc(s.short)}: ${c[s.c]}"></i>`:'').join('')}</div>`}
const uniq=list=>[...new Set(list.map(s=>s.name))];
function renderWG(){const {wg}=idx(),keys=Object.keys(wg).sort((a,b)=>a.localeCompare(b)),q=($('#wg-q').value||'').toLowerCase();
  $('#wg-figs').innerHTML=[[keys.length,'Workgroups Named in the Model'],[keys.filter(k=>/community of practice/i.test(k)).length,'Communities of Practice'],[keys.filter(k=>/workgroup/i.test(k)).length,'Development Workgroups'],[new Set(keys.flatMap(k=>wg[k].list.map(s=>s.name))).size,'Steps With a Named Workgroup']].map(f=>`<div class="kbox"><b>${f[0]}</b><span>${f[1]}</span></div>`).join('');
  $('#wg-cards').innerHTML=keys.filter(k=>!q||k.toLowerCase().includes(q)).map(k=>{const u=uniq(wg[k].list);return `<button class="wcard" type="button" data-wg="${esc(k)}"><h3>${esc(k)}</h3>${stageBar(wg[k].list)}<div class="meta"><span>${u.length} ${u.length===1?'step':'steps'}</span><span>${new Set(wg[k].list.map(s=>stageOf(s.proc)&&stageOf(s.proc).c)).size} of ${(M.meta.stages||[]).length} stages</span></div></button>`}).join('');
  $$('#wg-cards .wcard').forEach(b=>b.onclick=()=>openWG(b.dataset.wg))}
function renderPR(){const {pr}=idx(),keys=Object.keys(pr).sort((a,b)=>a.localeCompare(b)),q=($('#pr-q').value||'').toLowerCase();
  $('#pr-figs').innerHTML=[[keys.length,'MISMO Products Referenced'],[new Set(keys.flatMap(k=>pr[k].list.map(s=>s.name))).size,'Steps Supported by a Product'],[keys.filter(k=>pr[k].h).length,'Products Linked to mismo.org'],[keys.filter(k=>/SMART Doc/i.test(k)).length,'SMART Doc Products']].map(f=>`<div class="kbox"><b>${f[0]}</b><span>${f[1]}</span></div>`).join('');
  $('#pr-cards').innerHTML=keys.filter(k=>!q||k.toLowerCase().includes(q)).map(k=>{const u=uniq(pr[k].list);return `<button class="wcard" type="button" data-pr="${esc(k)}"><h3>${esc(k.length>140?k.slice(0,k.lastIndexOf(' ',137))+'…':k)}</h3>${stageBar(pr[k].list)}<div class="meta"><span>${u.length} ${u.length===1?'step':'steps'}</span><span>${esc(u.slice(0,2).join(', '))}${u.length>2?'…':''}</span></div></button>`}).join('');
  $$('#pr-cards .wcard').forEach(b=>b.onclick=()=>{const k=b.dataset.pr;openList('MISMO Product',k,pr[k])})}
function openWG(k){const {wg}=idx();if(wg[k])openList('MISMO Workgroup',k,wg[k],true)}
function openList(kind,k,o,isWG){const list=o.list;rrHead(isWG?'#14486e':'#1f6fae',kind,k,(isWG?`<button class="btn" type="button" id="rr-lens">Light It Up in the Diagrams&nbsp;→</button>`:'')+(o.h&&/^https:/.test(o.h)?`<a class="btn" href="${esc(o.h)}" target="_blank" rel="noopener">Open on mismo.org&nbsp;↗</a>`:''));
  rewireHead=()=>{const l=$('#rr-lens');if(l)l.onclick=()=>{LENS=k;MWG=k;closeRR();go('journey');$('#m-wg').value=k;mapLens()}};rewireHead();
  const by={};list.forEach(s=>{const st=stageOf(s.proc);const c=st?st.c:'x';(by[c]=by[c]||[]).push(s)});let b='';
  (M.meta.stages||[]).forEach(st=>{const L=by[st.c];if(!L)return;const seen=new Set();b+=`<div class="sec" style="grid-column:1/-1"><h3>${esc(st.name)} (${uniq(L).length})</h3><div class="wglist">${L.filter(s=>{const key=s.name+'|'+s.proc;if(seen.has(key))return false;seen.add(key);return true}).sort((a,c)=>a.name.localeCompare(c.name)).map(s=>`<button type="button" style="border-left-color:${HEX[st.c]}" data-k="${esc(s.proc)}" data-i="${esc(s.id)}"><b>${esc(s.name)}</b><span>${esc(P(s.proc).name)}</span></button>`).join('')}</div></div>`});
  EC=null;$('#rr-b').innerHTML=b||'<div class="sec"><p class="none">No steps list this yet.</p></div>';openRR();
  $$('#rr-b .wglist button').forEach(x=>x.onclick=()=>{if(isWG)LENS=k;navPath=PA[x.dataset.k]||[M.meta.root,x.dataset.k];openProc(x.dataset.k);setTimeout(()=>pick(x.dataset.i),80)})}
$('#wg-q').oninput=renderWG;$('#pr-q').oninput=renderPR;

/* ---------------- changes, export, import ---------------- */
function renderChanges(){if(!M.meta)return;const saves=[...new Set(HIST.map(h=>h.batch))];
  $('#ch-figs').innerHTML=[[saves.length,'Saves'],[new Set(HIST.filter(h=>h.kind==='proc').map(h=>h.key)).size,'Diagrams Changed'],[new Set(HIST.filter(h=>h.kind==='doc').map(h=>h.key)).size,'Write-Ups Changed'],[HIST[0]?new Date(HIST[0].at).toLocaleDateString():(M.meta.imported||'—'),HIST[0]?'Last Saved':'Imported']].map(f=>`<div class="kbox"><b>${esc(f[0])}</b><span>${f[1]}</span></div>`).join('');
  const groups={};HIST.forEach(h=>(groups[h.batch]=groups[h.batch]||[]).push(h));
  let h=Object.values(groups).map(g=>`<div class="crow"><time>${esc(new Date(g[0].at).toLocaleString())}</time><div class="ci">${g.map(x=>`<div class="cl"><span>${esc(x.what)}${x.by?` <span style="color:var(--ink-3)">· ${esc(x.by)}</span>`:''}</span>${x.before?`${canEdit()&&x.before?`<button class="btn" type="button" data-rs="${esc(x._id)}" style="min-height:28px;padding:3px 10px;font-size:12.5px">Put Back What Was There</button>`:''}`:''}</div>`).join('')}</div></div>`).join('');
  h+=`<div class="crow"><time>${esc(M.meta.imported||'')}</time><div class="ci"><div class="cl"><span>Imported from ${esc(M.meta.source||'the original model')}. This page is now the source.</span></div>${(M.meta.fixes||[]).map(f=>`<div class="cl"><span style="color:var(--ink-2)">${esc(f)}</span></div>`).join('')}</div></div>`;
  $('#ch-list').innerHTML=h;
  $$('#ch-list [data-rs]').forEach(b=>b.onclick=()=>{if(b.dataset.armed!=='1'){b.dataset.armed='1';b.textContent='Press Again to Put It Back';return}const x=HIST.find(y=>y._id===b.dataset.rs);if(!x)return;snapU();const v=JSON.parse(x.before);
    if(x.kind==='proc'){M.procs[x.key]=v;touchP(x.key)}else if(x.kind==='doc'){M.docs[x.key]=v;touchD(x.key)}else{M.meta=v;touchM()}index();renderAll();b.textContent='Put back; press Save to keep it'})}
$('#b-copy').onclick=async()=>{try{await navigator.clipboard.writeText(JSON.stringify({format:'mismo-lol-2',meta:M.meta,procs:M.procs,docs:M.docs}));$('#copied').textContent='Copied the whole model.'}catch(e){$('#copied').textContent='The browser blocked copying.'}};
let IMP=null;
$('#b-imp').onclick=()=>{IMP=null;$('#b-imp2').hidden=true;try{const raw=JSON.parse($('#imp-t').value);let m;if(raw.format==='mismo-lol-2')m={meta:raw.meta,procs:raw.procs,docs:raw.docs};else if(raw.procs&&raw.root)m=fromImport(raw);else throw 0;
  const V=Object.values(m.procs);IMP=m;$('#imp-s').textContent=`Ready: ${V.length} diagrams, ${V.reduce((a,p)=>a+p.nodes.length,0)} elements, ${V.reduce((a,p)=>a+p.flows.length,0)} arrows, ${Object.keys(m.docs).length} write-ups.${SV.meta?' This replaces what’s saved now; the copy before it stays in the data repository’s history.':''}`;$('#b-imp2').hidden=false}catch(e){$('#imp-s').textContent='That isn’t a Life of Loan model.'}};
$('#b-imp2').onclick=async()=>{if(!IMP||!canEdit())return;const b=$('#b-imp2');if(SV.meta&&b.dataset.armed!=='1'){b.dataset.armed='1';b.textContent='Press Again to Replace';return}b.disabled=true;const at=new Date().toISOString(),batch=hsh(at);const tot=Object.keys(IMP.procs).length+Object.keys(IMP.docs).length+1;
  try{$('#imp-s').textContent='Importing…';const [o,od]=await Promise.all([getOr('/data/model'),getOr('/data/docs')]);
    const r2=await call('/data/docs','PUT',{content:{docs:IMP.docs},sha:od.sha||null});
    const res=await call('/data/model','PUT',{content:{format:'mismo-lol-2',meta:IMP.meta,procs:IMP.procs},sha:o.sha||null});
    const prev=SV.meta?[{at,batch,by:me().name,kind:'all',key:'model',name:'The whole model',what:'Replaced the whole model by an import',before:''}]:[{at,batch,by:me().name,kind:'all',key:'model',name:'The whole model',what:'Imported the Life of Loan ('+tot+' items)',before:''}];
    try{await appendHist(prev)}catch(e){}
    applyServer(IMP,(res&&res.sha)||null,IMP.docs,(r2&&r2.sha)||null);$('#imp-s').textContent=`Imported ${tot} items.`;b.hidden=true;b.disabled=false;b.dataset.armed='';$('#imp-t').value='';if(!ready)start();else refresh();loadHist()}catch(e){$('#imp-s').textContent='The import didn’t finish ('+(e.message||e.code)+'). Nothing was changed; press Import again.';b.disabled=false}};
function toBPMN(k){const p=P(k);const tag={S:'startEvent',E:'endEvent',T:'task',C:'callActivity',U:'subProcess',X:'exclusiveGateway',O:'inclusiveGateway',P:'parallelGateway',V:'eventBasedGateway',I:'intermediateCatchEvent',B:'boundaryEvent'};const x=s=>esc(s);
  const el=(n)=>{const d=docOf(n.n);const doc=d&&isAct(n)?`<bpmn:documentation>${x((d.s||[]).map(s=>(s.t?s.t+'\n':'')+blocksText(s.b)).join('\n\n'))}</bpmn:documentation>`:'';const kids=n.t==='U'&&n.exp?p.nodes.filter(c=>c.in===n.id).map(el).join('')+p.flows.filter(f=>{const s=p.nodes.find(q=>q.id===f.s);return s&&s.in===n.id}).map(fl).join(''):'';
    return `<bpmn:${tag[n.t]} id="${x(n.id)}" name="${x(n.n||'')}"${n.t==='C'&&n.to?` calledElement="${x(n.to)}"`:''}${n.t==='B'&&n.att?` attachedToRef="${x(n.att)}"`:''}>${doc}${kids}</bpmn:${tag[n.t]}>`};
  const fl=f=>`<bpmn:sequenceFlow id="${x(f.id)}" sourceRef="${x(f.s)}" targetRef="${x(f.t)}"${f.n?` name="${x(f.n)}"`:''}/>`;
  const top=p.nodes.filter(n=>!n.in),topF=p.flows.filter(f=>{const s=p.nodes.find(q=>q.id===f.s);return !s||!s.in});
  const sh=p.nodes.map(n=>`<bpmndi:BPMNShape id="${x(n.id)}_di" bpmnElement="${x(n.id)}"${n.t==='U'&&n.exp?' isExpanded="true"':''}><dc:Bounds x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}"/></bpmndi:BPMNShape>`).join('');
  const ed=p.flows.map(f=>{const pts=flowPts(p,f)||[];return `<bpmndi:BPMNEdge id="${x(f.id)}_di" bpmnElement="${x(f.id)}">${pts.map(q=>`<di:waypoint x="${Math.round(q[0])}" y="${Math.round(q[1])}"/>`).join('')}</bpmndi:BPMNEdge>`}).join('');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI" xmlns:dc="http://www.omg.org/spec/DD/20100524/DC" xmlns:di="http://www.omg.org/spec/DD/20100524/DI" id="defs_${x(k)}" targetNamespace="https://www.mismo.org/life-of-loan"><bpmn:process id="${x(k)}" name="${x(p.name)}" isExecutable="false">${top.map(el).join('')}${topF.map(fl).join('')}</bpmn:process><bpmndi:BPMNDiagram id="dia_${x(k)}"><bpmndi:BPMNPlane id="plane_${x(k)}" bpmnElement="${x(k)}">${sh}${ed}</bpmndi:BPMNPlane></bpmndi:BPMNDiagram></bpmn:definitions>`}


/* ---------------- the constellation: every diagram around the whole ---------------- */
let GAL={on:false,vb:[-760,-700,1520,1400],pan:null};
function galTree(){const root=M.meta.root,kids={};Object.keys(PA).forEach(k=>{const p=PA[k];if(p.length>1){const par=p[p.length-2];(kids[par]=kids[par]||[]).push(k)}});
  const order=(M.meta.stages||[]).map(s=>s.id);if(kids[root])kids[root].sort((a,b)=>{const ia=order.indexOf(a),ib=order.indexOf(b);return (ia<0?99:ia)-(ib<0?99:ib)});
  Object.keys(kids).forEach(k=>{if(k!==root)kids[k].sort((a,b)=>P(a).name.localeCompare(P(b).name))});return {root,kids}}
function renderGalaxy(){const svg=$('#gsvg');if(!svg||!M.meta)return;const {root,kids}=galTree();const leaves={};const L=k=>leaves[k]??(leaves[k]=(kids[k]||[]).length?(kids[k]||[]).reduce((t,c)=>t+L(c),0):1);L(root);
  const RAD=[0,175,330,450,545,615,670,715,750],pos={};const place=(k,a0,a1,d)=>{const a=(a0+a1)/2,r=RAD[Math.min(d,RAD.length-1)];pos[k]={a,r,d,x:r*Math.cos(a)*1.5,y:r*Math.sin(a)*.86};let t=a0;const sh=c=>d===0?L(c)+5:L(c),tot=(kids[k]||[]).reduce((s,c)=>s+sh(c),0);(kids[k]||[]).forEach(c=>{const span=(a1-a0)*sh(c)/tot;place(c,t,t+span,d+1);t+=span})};
  place(root,-Math.PI/2,Math.PI*1.5,0);
  const col=k=>{const s=stageOf(k);return s?DHEX[s.c]:'#a9d8f3'};let rnd=7;const R=()=>(rnd=(rnd*9301+49297)%233280)/233280;
  let h=`<defs><filter id="gglow" x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="6"/></filter><radialGradient id="gcore"><stop offset="0" stop-color="#ffffff"/><stop offset=".45" stop-color="#a9d8f3"/><stop offset="1" stop-color="#2477b8"/></radialGradient></defs>`;
  for(let i=0;i<340;i++){const x=-1400+R()*2800,y=-900+R()*1800;h+=`<circle class="gstar" cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="${(R()*1.3+.2).toFixed(2)}" opacity="${(R()*.6+.1).toFixed(2)}"/>`}
  [175,330,450,545,615,670].forEach(r=>h+=`<ellipse cx="0" cy="0" rx="${r*1.5}" ry="${r*.86}" fill="none" stroke="rgba(116,191,235,.08)" stroke-dasharray="2 7"/>`);
  const pol=(a,r)=>[r*Math.cos(a)*1.5,r*Math.sin(a)*.86];
  Object.keys(pos).forEach(k=>{if(k===root)return;const par=PA[k][PA[k].length-2],p0=pos[par],p1=pos[k];const m=(p0.r+p1.r)/2,c1=pol(p0.a,m),c2=pol(p1.a,m);
    h+=`<path class="glink" data-k="${esc(k)}" d="M${p0.x.toFixed(1)},${p0.y.toFixed(1)} C${c1[0].toFixed(1)},${c1[1].toFixed(1)} ${c2[0].toFixed(1)},${c2[1].toFixed(1)} ${p1.x.toFixed(1)},${p1.y.toFixed(1)}" style="stroke:${col(k)}"/>`});
  const ks=Object.keys(pos).sort((a,b)=>pos[a].d-pos[b].d);
  ks.forEach(k=>{const o=pos[k],w=weight(k),r=k===root?52:o.d===1?Math.max(18,9+Math.sqrt(w)*2):Math.max(7,5+Math.sqrt(w)*1.5),c=k===root?'url(#gcore)':col(k),delay=(.15+o.d*.22+((o.a+Math.PI)%(Math.PI*2))*.04).toFixed(2);
    let lab='';const nm=P(k).name;
    if(k===root)lab=`<text x="0" y="${r+34}" text-anchor="middle">${esc(nm.toUpperCase())}</text>`;
    else if(o.d===1){const [lx,ly]=pol(o.a,o.r+r/1.2+16);const anc=Math.abs(Math.cos(o.a))<.25?'middle':Math.cos(o.a)>0?'start':'end';lab=`<text x="${lx.toFixed(1)}" y="${(ly+6).toFixed(1)}" text-anchor="${anc}">${esc(nm.length>34?(stageOf(k)||{}).short||nm:nm)}</text>`}
    else{let deg=o.a*180/Math.PI;const flip=Math.cos(o.a)<0;const t=nm.length>40?nm.slice(0,38)+'…':nm;lab=`<text transform="translate(${o.x.toFixed(1)},${o.y.toFixed(1)}) rotate(${(flip?deg+180:deg).toFixed(1)})" x="${flip?-(r+7):r+7}" y="4" text-anchor="${flip?'end':'start'}">${esc(t)}</text>`}
    h+=`<g class="gnode gpop d${Math.min(o.d,3)}" data-k="${esc(k)}" style="animation-delay:${delay}s"><circle class="gh" cx="${o.x.toFixed(1)}" cy="${o.y.toFixed(1)}" r="${(r*1.9).toFixed(1)}" fill="${k===root?'#74bfeb':col(k)}" filter="url(#gglow)"/><circle class="gc" cx="${o.x.toFixed(1)}" cy="${o.y.toFixed(1)}" r="${r.toFixed(1)}" fill="${c}"/>${lab}<title>${esc(nm)}: ${w} steps</title></g>`});
  svg.innerHTML=h;GAL.pos=pos;
  $('#ghud-s').textContent=`${Object.keys(pos).length} diagrams · ${stats().steps} steps`;
  $('#gleg').innerHTML=(M.meta.stages||[]).map(s=>`<div><i style="background:${DHEX[s.c]};color:${DHEX[s.c]}"></i>${esc(s.short||s.name)}</div>`).join('');
  const chain=k=>{const set=new Set(PA[k]||[]);const add=x=>{set.add(x);(kids[x]||[]).forEach(add)};add(k);return set};
  $$('#gsvg .gnode').forEach(g=>{const k=g.dataset.k;
    g.onmouseenter=()=>{const set=chain(k);$('#galaxy').classList.add('hl');$$('#gsvg .gnode').forEach(n=>n.classList.toggle('on',set.has(n.dataset.k)));$$('#gsvg .glink').forEach(l=>l.classList.toggle('on',set.has(l.dataset.k)&&(PA[l.dataset.k]||[]).some(x=>x===k)||(PA[k]||[]).includes(l.dataset.k)))};
    g.onmouseleave=()=>{$('#galaxy').classList.remove('hl');$$('#gsvg .on').forEach(n=>n.classList.remove('on'))};
    g.onclick=e=>{if(GAL.moved)return;clearTimeout(GAL.ct);GAL.ct=setTimeout(()=>showProcSummary(k,true),280)};
    g.ondblclick=()=>{clearTimeout(GAL.ct);galaxy(false);navPath=PA[k]||[root,k];openProc(k,{dive:1})}});
  galApply()}
function galApply(){$('#gsvg').setAttribute('viewBox',GAL.vb.map(v=>v.toFixed(1)).join(' '));$('#galaxy').classList.toggle('near',GAL.vb[2]<1500)}
function galaxy(on){GAL.on=on;$('#galaxy').hidden=!on;$('#b-gal').classList.toggle('on',on);$('#b-gal span').textContent=on?'Back to the Diagram':'Constellation';
  ['#b-play','#b-fit','#b-zin','#b-zout','#b-bpmn'].forEach(s=>{const b=$(s);if(b)b.hidden=on});$('.xmain').classList.toggle('galon',on);if(on){closeRR();GAL.vb=[-1100,-700,2200,1400];renderGalaxy();try{history.replaceState(history.state,'',location.pathname+location.search+'#constellation')}catch(e){}}
  else if(cur&&P(cur))try{history.replaceState(history.state,'',location.pathname+location.search+'#p-'+slug(P(cur).name))}catch(e){}}
$('#b-gal').onclick=()=>{if(!GAL.on&&!(cur&&P(cur))){navPath=[M.meta.root];openProc(M.meta.root)}galaxy(!GAL.on)};
(()=>{const g=$('#galaxy');const pt=e=>{const r=g.getBoundingClientRect(),vb=GAL.vb,k=Math.max(vb[2]/r.width,vb[3]/r.height);return {k,x:vb[0]+(e.clientX-r.left-(r.width-vb[2]/k)/2)*k,y:vb[1]+(e.clientY-r.top-(r.height-vb[3]/k)/2)*k}};
  g.addEventListener('wheel',e=>{e.preventDefault();e.stopPropagation();const p=pt(e),f=e.deltaY>0?1.12:1/1.12,vb=GAL.vb;const w=Math.min(3000,Math.max(260,vb[2]*f)),h=w*vb[3]/vb[2];GAL.vb=[p.x-(p.x-vb[0])*w/vb[2],p.y-(p.y-vb[1])*h/vb[3],w,h];galApply()},{passive:false});
  g.addEventListener('pointerdown',e=>{e.stopPropagation();GAL.pan={x:e.clientX,y:e.clientY,vb:GAL.vb.slice(),k:pt(e).k};GAL.moved=false});
  g.addEventListener('pointermove',e=>{const P0=GAL.pan;if(!P0)return;const dx=e.clientX-P0.x,dy=e.clientY-P0.y;if(Math.abs(dx)+Math.abs(dy)>4){GAL.moved=true;g.classList.add('grab')}if(GAL.moved){GAL.vb=[P0.vb[0]-dx*P0.k,P0.vb[1]-dy*P0.k,P0.vb[2],P0.vb[3]];galApply()}});
  addEventListener('pointerup',()=>{GAL.pan=null;g.classList.remove('grab');setTimeout(()=>GAL.moved=false,0)})})();
/* ---------------- system health ---------------- */
function renderHealth(){const el=$('#health');if(!el)return;const kb=o=>new TextEncoder().encode(JSON.stringify(o,null,2)).length,sm=SV.meta?kb({format:'mismo-lol-2',meta:SV.meta,procs:SV.procs}):0,sd=kb({docs:SV.docs}),size=Math.max(sm,sd),LIM=716800;
  const ago=t=>{if(!t)return'not yet';const m=Math.round((Date.now()-t)/60000);return m<1?'just now':m<60?m+' min ago':Math.round(m/60)+' hr ago'};
  const row=(name,ok,what,where)=>`<tr><td><span class="hdot ${ok===true?'ok':ok===false?'bad':'warn'}"></span>${esc(name)}</td><td>${what}</td><td>${esc(where)}</td></tr>`;
  el.innerHTML=`<table class="htab stack"><thead><tr><th>Part</th><th>How It’s Doing</th><th>Where</th></tr></thead><tbody>`+
  row('Loading',!HEALTH.loadError,HEALTH.loadError?'Couldn’t load: '+esc(HEALTH.loadError):'Working. Loaded '+esc(ago(HEALTH.loadedAt))+'; checked for others’ changes every 2 minutes while this page is showing.','Save relay, project life-of-loan → GitMISMO/life-of-loan-data, data/model.json and data/docs.json')+
  row('Saving',HEALTH.lastSaveError?false:true,HEALTH.lastSaveError?'Last save failed: '+esc(HEALTH.lastSaveError)+'. Changes are kept in this browser until a save works.':'Working. '+(HEALTH.lastSave?'Last saved '+esc(ago(HEALTH.lastSave))+'.':'Nothing saved from this page yet.')+' Each save lays your changes over the newest copy, so no one’s work is overwritten.','Save relay → data/model.json, data/docs.json')+
  row('Change history',!HEALTH.histError,HEALTH.histError?'Couldn’t read: '+esc(HEALTH.histError):'Working. '+HIST.length+' saved '+(HIST.length===1?'change':'changes')+' in the last two months.','data/history-<year>-<month>.json')+
  row('Storage',size<=LIM,`The diagrams file is about ${Math.round(sm/1024)} kB and the write-ups file about ${Math.round(sd/1024)} kB, against a watch line of 700 kB each (70% of the 1 MB a save can hold).`,'GitMISMO/life-of-loan-data; also checked daily by its Storage Check')+
  row('Incoming connections',true,'None. Life of Loan reads no other system.','')+
  row('Version',true,esc(BUILD),'GitMISMO/life-of-loan')+'</tbody></table>';
  const s=stats(),rec=HIST.slice(0,8),dr=Object.values(M.procs).filter(p=>p.draft).length;
  $('#health2').innerHTML=`<div class="panel"><h3>What the Model Holds</h3><table class="htab"><tbody>${[['Stages',s.stages],['Process diagrams',s.procs],['Steps',s.steps],['Steps with MISMO write-ups',s.guided],['Write-ups',Object.keys(M.docs).length],["Workgroups named",s.wg],["MISMO products named",s.pr],['Draft diagrams',dr]].map(r=>`<tr><td>${r[0]}</td><td style="text-align:right;font-variant-numeric:tabular-nums;font-weight:600">${r[1]}</td></tr>`).join('')}</tbody></table></div>
  <div class="panel"><h3>Latest Saves</h3>${rec.length?`<table class="htab"><tbody>${rec.map(x=>`<tr><td style="white-space:nowrap">${esc(new Date(x.at).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}))}</td><td>${esc(x.what)}${x.by?`<div style="color:var(--ink-3);font-size:12.5px">${esc(x.by)}</div>`:''}</td></tr>`).join('')}</tbody></table>`:'<p style="color:var(--ink-2);margin:0">No saves yet. Each save is listed here and under Changes, where anything can be put back the way it was.</p>'}</div>`}
/* ---------------- help ---------------- */
function renderHelp(){$('#help').innerHTML=`<h3>What This Is</h3><p>MISMO’s Life of Loan: every stage, process and step of a mortgage, with the MISMO workgroups and products behind each step. It was imported once, in full, from the model published in Trisotech (version 2026.01) on ${esc(M.meta.imported||'')}, and this page is now where it lives and is kept up to date. Anyone with access through People &amp; Access can read it; people with Edit access can change it.</p>
<h3>Finding Your Way</h3><ul><li><b>Start Here</b> explains the stages and how to read a diagram. <b>Take the Tour</b> rides a loan from first contact to payoff.</li><li><b>The Journey</b> is the transit map: each line is a stage and each station a process. Hover a station for a summary, click it for everything. Follow a Loan narrates the ride; Highlight a Workgroup lights up where a group works; Shared Steps shows standards that cross stages.</li><li><b>Process Explorer</b> shows every diagram as MISMO’s modelers drew it. Hover a step to light up what leads into and out of it. Double-click a filled box to zoom inside. Walk Through sends a loan through the diagram and explains each step.</li><li><b>Workgroups</b> and <b>MISMO Products</b> show where each one sits across the whole loan, with links to mismo.org.</li><li>For any term, the MISMO Business Glossary has over 7,000 definitions.</li></ul>
<h3>Adding and Changing</h3><ul><li>Press <b>Edit Mode</b>. In a diagram: drag steps to move them, drag the sky dot beside a selected step onto another step to draw an arrow, click an arrow to label, straighten or delete it, press Delete to remove a step, or use Add Step. Click a step to rename it, change its type, point it at another diagram (or create a new one), and edit its full write-up, workgroups and products.</li><li>On the map: drag stations (their lines follow), click a station to change its label, line or what it opens, or add it to Follow a Loan, and use Add Station.</li><li>On Start Here: edit the introduction and each stage’s description.</li><li>Nothing is kept until you press <b>Save</b> on the bar at the bottom. Undo steps back one change at a time.</li><li>A step’s write-up is shared by every place that step appears.</li></ul>
<h3>Keeping It Safe</h3><ul><li>Every save keeps what was there before. <b>Changes</b> lists every saved change with Put Back What Was There.</li><li><b>Copy the Whole Model</b> on Changes gives a complete backup; <b>Import</b> loads one. <b>Copy as BPMN</b> in a diagram gives a standard BPMN file any modeling tool can open, so the Life of Loan is never tied to one program.</li></ul>
<h3>What Drives What</h3><ul><li>The model is two files in the private repository GitMISMO/life-of-loan-data: <b>data/model.json</b> (stages, Start Here, the transit map and every diagram) and <b>data/docs.json</b> (the write-ups), read and saved only through the resources.mismo.org save relay (project <b>life-of-loan</b>) after the shared sign-in. Every save is a commit with the saver’s name, and each save also records what was there before in <b>data/history-&lt;year&gt;-&lt;month&gt;.json</b>.</li><li>A daily Storage Check in that repository measures every file against 70% of the relay’s 1 MB limit and reports to the Failure Watcher. Page errors are kept in data/errors.json (no names or emails). Nothing is read from or sent to Trisotech or anywhere else, and Life of Loan sends no email.</li><li>Team HQ shows Life of Loan as a tile from this page’s figures. No other system reads from or writes to it.</li><li>Version ${esc(BUILD)}.</li><li>Secondary Marketing / Capital Markets is the BPM Community of Practice’s draft, marked Draft, because no published diagram exists for it.</li>${(M.meta.fixes||[]).map(f=>`<li>${esc(f)}.</li>`).join('')}</ul>`}

/* ---------------- tooltips ---------------- */
function showTip(html,e){const t=$('#tip');t.innerHTML=html;t.style.display='block';moveTip(e)}
function moveTip(e){const t=$('#tip');if(t.style.display!=='block')return;const x=Math.min(innerWidth-t.offsetWidth-12,e.clientX+16),y=Math.min(innerHeight-t.offsetHeight-12,e.clientY+16);t.style.left=x+'px';t.style.top=y+'px'}
function hideTip(){$('#tip').style.display='none'}
function tipNode(n,e){if(!isAct(n)||!n.n){if(n.n)showTip(`<b>${esc(n.n)}</b>${esc(nodeKind(n.t))}`,e);return}const d=docOf(n.n);const drill=n.to&&P(n.to);
  showTip(`<b>${esc(n.n)}</b>${esc(firstSentence(d)||(drill?'Has its own diagram with '+weight(n.to)+' steps.':'A step in '+P(cur).name+'.'))}<small>${drill?'Double-click to go inside · ':''}${d?'MISMO write-up · ':''}Click for details</small>`,e)}

/* ---------------- pages & routing ---------------- */
function showPage(pg,quiet){$$('.page').forEach(s=>s.classList.remove('on'));const el=$('#pg-'+pg);if(el)el.classList.add('on');$$('.hq nav button').forEach(b=>b.toggleAttribute('aria-current',b.dataset.hq===pg));if(pg!=='explorer'){closeRR();hideTip()}if(pg==='journey'&&ready)requestAnimationFrame(renderIce)}
function go(pg){if(!ready)return;if(pg==='explorer'){const k=cur&&P(cur)?cur:M.meta.root;navPath=PA[k]||[M.meta.root];openProc(k);return}showPage(pg);const h=pg==='start'?'':'#'+pg;if(location.hash!==h)try{history.replaceState(history.state,'',location.pathname+location.search+h)}catch(e){}window.scrollTo(0,0);if(window.MismoBack)MismoBack.check()}
$$('.hq nav button').forEach(b=>b.addEventListener('click',()=>go(b.dataset.hq)));
$$('[data-go]').forEach(b=>b.addEventListener('click',()=>go(b.dataset.go)));
$('#b-story').onclick=$('#b-cue').onclick=()=>$('#story').scrollIntoView({behavior:RM?'auto':'smooth'});
$('#b-tour').onclick=()=>{go('journey');RIDE.i=0;setTimeout(()=>{if(!RIDE.on)toggleRide()},700)};
function route(){const h=location.hash.slice(1);
  if(h.startsWith('p-')){const k=Object.keys(M.procs).find(x=>slug(M.procs[x].name)===h.slice(2));if(k){navPath=PA[k]||[M.meta.root,k];openProc(k,{noHash:1});return}}
  if(h==='constellation'){navPath=[M.meta.root];openProc(M.meta.root,{noHash:1});galaxy(true);return}if(['journey','workgroups','products','changes','help','start','health'].includes(h)){showPage(h);return}showPage('start')}
addEventListener('hashchange',()=>{if(ready)route()});
addEventListener('keydown',e=>{if(e.key==='Escape'&&RR.classList.contains('open')){closeRR();sel=null;selE=null;markSel();showHandles()}if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='z'&&editing&&!/INPUT|TEXTAREA/.test(e.target.tagName)){e.preventDefault();doUndo()}});

/* ---------------- search ---------------- */
window.__lolSearch=t=>{const out=[];if(!ready)return out;const seen=new Set();
  Object.values(M.procs).forEach(p=>{if(PA[p.id]&&p.name.toLowerCase().includes(t))out.push({group:'Process Diagrams',name:p.name,where:(PA[p.id]||[]).slice(0,-1).map(i=>P(i).name).join(' › '),go:()=>{navPath=PA[p.id];openProc(p.id)}})});
  allSteps().forEach(s=>{const key=s.name+'|'+s.proc;if(seen.has(key)||!s.name.toLowerCase().includes(t))return;seen.add(key);out.push({group:'Steps',name:s.name,where:P(s.proc).name,go:()=>{navPath=PA[s.proc];openProc(s.proc);setTimeout(()=>pick(s.id),80)}})});
  Object.entries(M.docs).forEach(([n,d])=>{if(seen.has('d|'+n))return;const txt=(d.s||[]).map(s=>s.b.map(b=>b.x).join(' ')).join(' ').toLowerCase();if(t.length>3&&txt.includes(t)&&!n.toLowerCase().includes(t)){const pl=placesOf(n)[0];if(pl){seen.add('d|'+n);out.push({group:'Mentioned In',name:n,where:'Write-up mentions “'+t+'”',go:()=>{navPath=PA[pl.k];openProc(pl.k);setTimeout(()=>pick(pl.id),80)}})}}});
  const I=idx();Object.keys(I.wg).forEach(k=>{if(k.toLowerCase().includes(t))out.push({group:'Workgroups',name:k,where:uniq(I.wg[k].list).length+' steps',go:()=>{go('workgroups');openWG(k)}})});
  Object.keys(I.pr).forEach(k=>{if(k.toLowerCase().includes(t))out.push({group:'MISMO Products',name:k,where:uniq(I.pr[k].list).length+' steps',go:()=>{go('products');openList('MISMO Product',k,I.pr[k])}})});return out};

window.__lolBPMN=()=>cur?toBPMN(cur):'';
if(PREVIEW)window.__lolModel=()=>JSON.stringify({format:'mismo-lol-2',meta:M.meta,procs:M.procs,docs:M.docs});
wireCanvas();
connect();
}

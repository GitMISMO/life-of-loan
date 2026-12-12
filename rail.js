(function(){
  "use strict";
  const KEY='hq.rail.off';
  function set(off,remember){document.body.classList.toggle('railmini',!!off);const h=document.getElementById('rail-hide');if(h){h.setAttribute('aria-expanded',off?'false':'true');h.setAttribute('aria-label',off?'Open the menu':'Narrow the menu');h.title=(off?'Open the menu':'Narrow the menu')+' (backslash)'}if(off)close();if(remember!==false){try{localStorage.setItem(KEY,off?'1':'0')}catch(e){}}setTimeout(()=>{window.dispatchEvent(new Event('resize'))},230)}
  function toggle(){set(!document.body.classList.contains('railmini'))}
  function start(){let off=null;try{const v=localStorage.getItem(KEY);if(v!==null)off=(v==='1')}catch(e){}if(off===null)off=window.matchMedia('(max-width:900px)').matches;set(off,false);
    document.getElementById('rail-hide').addEventListener('click',toggle);document.getElementById('rail-scrim').addEventListener('click',()=>set(true));
    document.getElementById('rail-qb').addEventListener('click',()=>{set(false);setTimeout(()=>{document.getElementById('rail-q').focus()},230)});
    document.querySelectorAll('.hq nav button[data-hq]').forEach(b=>b.addEventListener('click',()=>{if(window.matchMedia('(max-width:900px)').matches)set(true)}));wireFind()}
  document.addEventListener('keydown',e=>{const t=e.target;const typing=t&&(t.tagName==='INPUT'||t.tagName==='TEXTAREA'||t.tagName==='SELECT'||t.isContentEditable);
    if(e.key==='\\'&&!typing&&!e.metaKey&&!e.ctrlKey&&!e.altKey){e.preventDefault();toggle()}
    if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();set(false);setTimeout(()=>{const q=document.getElementById('rail-q');if(q){q.focus();q.select()}},230)}});
  const HITS=()=>document.getElementById('rail-hits');let picked=-1,rows=[];
  function norm(x){return String(x||'').replace(/\s+/g,' ').trim().toLowerCase()}
  function gather(q){const t=norm(q);if(t.length<2)return[];const score=n=>{n=norm(n);return n===t?3:n.indexOf(t)===0?2:n.indexOf(t)>=0?1:0};
    let out=[];try{out=(window.__lolSearch?window.__lolSearch(t):[]).map(h=>({...h,s:score(h.name)}))}catch(e){}
    const best={};out.forEach(h=>{best[h.group]=Math.max(best[h.group]||0,h.s)});const ORDER=['Process Diagrams','Steps','Workgroups','MISMO Products','Mentioned In'];
    out.sort((a,b)=>(best[b.group]-best[a.group])||(ORDER.indexOf(a.group)-ORDER.indexOf(b.group))||(b.s-a.s)||String(a.name).localeCompare(String(b.name)));return out}
  function draw(list){const box=HITS();box.textContent='';rows=[];picked=-1;if(!list.length){const n=document.createElement('div');n.className='rh-none';n.textContent='Nothing matches.';box.appendChild(n);box.hidden=false;return}
    let g=null;list.slice(0,30).forEach(h=>{if(h.group!==g){g=h.group;const hd=document.createElement('div');hd.className='rh-g';hd.textContent=g;box.appendChild(hd)}
      const b=document.createElement('button');b.type='button';b.className='rh';const nm=document.createElement('b');nm.textContent=h.name;b.appendChild(nm);if(h.where){const w=document.createElement('i');w.textContent=h.where;b.appendChild(w)}
      b.addEventListener('click',()=>{close();h.go()});rows.push(b);box.appendChild(b)});box.hidden=false}
  function close(){const b=HITS();if(b){b.hidden=true;b.textContent=''}rows=[];picked=-1}
  function mark(){rows.forEach((r,i)=>r.classList.toggle('on',i===picked));if(rows[picked])try{rows[picked].scrollIntoView({block:'nearest'})}catch(e){}}
  function wireFind(){const q=document.getElementById('rail-q'),x=document.getElementById('rail-qx');let tmr=null;
    const run=()=>{const v=q.value;x.hidden=!v;if(norm(v).length<2){close();return}draw(gather(v))};
    q.addEventListener('input',()=>{clearTimeout(tmr);tmr=setTimeout(run,150)});q.addEventListener('focus',()=>{if(norm(q.value).length>=2)run()});
    q.addEventListener('keydown',e=>{if(e.key==='Escape'){close();q.blur();return}if(!rows.length)return;if(e.key==='ArrowDown'){e.preventDefault();picked=(picked+1)%rows.length;mark()}else if(e.key==='ArrowUp'){e.preventDefault();picked=(picked-1+rows.length)%rows.length;mark()}else if(e.key==='Enter'){e.preventDefault();(rows[picked]||rows[0]).click()}});
    x.addEventListener('click',()=>{q.value='';x.hidden=true;close();q.focus()});document.addEventListener('click',e=>{if(!e.target.closest('.railfind'))close()})}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
})();
(function theme(){var btn=document.getElementById("theme-btn");function cur(){var t=document.documentElement.getAttribute("data-theme");if(t)return t;return window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"}
  function paint(){const dark=cur()==="dark";document.getElementById("theme-lab").textContent=dark?"Light Mode":"Dark Mode";btn.title="Switch to "+(dark?"light":"dark")+" mode"}
  btn.addEventListener("click",function(){document.documentElement.setAttribute("data-theme",cur()==="dark"?"light":"dark");paint();try{localStorage.setItem("mismo.portal.theme",cur())}catch(e){}window.dispatchEvent(new Event("resize"))});paint()})();

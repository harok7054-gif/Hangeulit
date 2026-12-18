const $=id=>document.getElementById(id);
const icon=id=>'<svg class="i" aria-hidden="true"><use href="#i-'+id+'"></use></svg>';
const lex=$('lex').textContent, dictMap=new Map(), keys=[];
for(const row of lex.split('\n')){
  if(!row)continue;
  let b=row.indexOf(' '),w=row.slice(1,b); dictMap.set(w,row.slice(b+1).split('|'));keys.push(w);
}
const getPref=(name,defaultValue)=>{try{return JSON.parse(localStorage.getItem('hanink.'+name))??defaultValue}catch{return defaultValue}};
const setPref=(name,value)=>{try{localStorage.setItem('hanink.'+name,JSON.stringify(value));return true}catch{return false}};
const initial={compat:"auto",auto:true,delay:350,grid:true,width:6,stylusOnly:false};
const baseSize=keys.length;
let myWords=getPref('myWords',{});
myWords=Object.fromEntries(Object.entries(myWords||{}).filter(([w,v])=>/^[가-힣]{1,8}$/.test(w)&&!dictMap.has(w)&&Array.isArray(v)&&v.length&&v.every(t=>typeof t==='string'&&t.length<=80)));
function mergeCustom(){for(const [w,v] of Object.entries(myWords)){keys.push(w);dictMap.set(w,v);}}
let prefs={...initial,...getPref('prefs',{})}, saved=getPref('words',[]);
mergeCustom();
saved=Array.isArray(saved)?saved.filter(w=>dictMap.has(w)):[];
let toastTimer, job=0, timer=0, reader=null, worker=null, pending=null;
const canvas=$('canvas'),ctx=canvas.getContext('2d');
let ink=[],undos=[],redos=[],pointer=null,erasing=false,example='',results=[],current='',raw='',weak=false;
let base={w:0,h:0},viewSize={w:0,h:0},vp={x:0,y:0,k:1};
function toast(msg){clearTimeout(toastTimer);$('toast').textContent=msg;$('toast').hidden=false;toastTimer=setTimeout(()=>$('toast').hidden=true,2500);}
function setStatus(kind,txt){$('status').removeAttribute('title');$('status').hidden=!txt;$('status').dataset.kind=kind;$('status').textContent=txt||'';}
function decode(text){const str=atob(text.trim()),u=new Uint8Array(str.length);for(let i=0;i<str.length;i++)u[i]=str.charCodeAt(i);return u;}
function initialize(){
  const lex=$('lex').textContent+'\n'+Object.keys(myWords).map(w=>'2'+w+' custom').join('\n');
  const weights=decode($('weights').textContent),wasm=decode($('wasm').textContent);
  let url;
  function fallback(){
    if(worker)worker.terminate();
    worker=null;
    try{reader=engine(loadNetwork(weights,wasm),buildDict(lex));if(pending)run(pending);}
    catch{setStatus('hint','모델을 열 수 없어요');emptyResult('직접 수정으로 단어를 찾아보세요.');}
  }
  try{
    const body=$('recognizer').textContent+
      '\nlet recognize; onmessage=e=>{const p=e.data; if(p.weights){recognize=engine(loadNetwork(p.weights,p.wasm),buildDict(p.lex));postMessage({ready:true});} else {const t=performance.now();const data=recognize(p.ink);postMessage({id:p.id,data,ms:performance.now()-t});}};';
    url=URL.createObjectURL(new Blob([body],{type:'text/javascript'}));
    worker=new Worker(url);
    worker.onmessage=({data})=>{if(data.ready){URL.revokeObjectURL(url);return;}accept(data);};
    worker.onerror=e=>{e.preventDefault();URL.revokeObjectURL(url);fallback();};
    worker.postMessage({weights,wasm,lex});
  }catch{if(url)URL.revokeObjectURL(url);fallback();}
}
function run(p){
  pending=p;
  if(worker)worker.postMessage(p);
  else if(reader)setTimeout(()=>{if(p.id===job){const t=performance.now();accept({id:p.id,data:reader(p.ink),ms:performance.now()-t});}},0);
}
function cancel(){job++;pending=null;clearTimeout(timer);}
function recognize(){
  cancel();
  if(!ink.length)return;
  if(!example)setStatus('progress','인식 중');
  run({id:job,ink:ink.map(s=>s.p)});
}
function schedule(immediate=false){
  cancel();updateTools();
  if(!ink.length){setStatus();emptyResult();return;}
  if(!prefs.auto&&!immediate){setStatus('hint','번역 버튼을 눌러 주세요');emptyResult('번역 버튼을 누르면 결과가 나타나요.');return;}
  if(immediate)recognize();
  else {setStatus('sample','입력 중');timer=setTimeout(recognize,prefs.delay);}
}
function accept({id,data,ms}){
  if(id!==job||pointer)return;
  pending=null;
  const a=data.items.filter(o=>dictMap.has(o.w));
  if(!a.length){
    emptyResult(ink.length<2?'두 획 이상 써 주세요.':'글자 사이를 띄워 한 줄로 다시 써 주세요.');
    setStatus('hint',ink.length<2?'조금 더 써 주세요':'다시 써 주세요');return;
  }
  weak=data.weak;raw=data.raw||'';results=a;
  if(example)setStatus('sample','예시');
  else if(weak)setStatus('hint',raw&&raw!==a[0].w?'필기 추정 ‘'+raw+'’ · 후보 확인':'후보를 확인해 주세요');
  else setStatus('good','인식 완료');
  $('status').title='모델과 사전 처리 시간 '+Math.round(ms)+'ms';
  showWord(a[0].w);
}
function emptyResult(msg){
  $('vocab').hidden=true;currentRows=[];selectedEnglish='';
  results=[];current='';raw='';weak=false;
  const card=$('resultCard');card.dataset.state='empty';card.className='resultCard';
  $('matchText').textContent='인식 대기';$('save').hidden=true;
  $('empty').innerHTML='단어를 쓰면 여기에<br>영어 뜻이 표시돼요';
  $('results').innerHTML='<div class="emptyList"></div>';
  $('results').firstElementChild.textContent=msg||'글씨와 비슷한 단어를 함께 보여드려요.';
  $('otherTitle').textContent='비슷한 손글씨';$('info').hidden=true;
}
function showWord(w,action='recognize'){
  const words=dictMap.get(w);if(!words)return;
  if('speechSynthesis' in window&&$('speak').classList.contains('playing')){speechSynthesis.cancel();$('speak').classList.remove('playing');}
  current=w;
  const card=$('resultCard'),en=words[0],item=results.find(o=>o.w===w);
  const long=en.length>7||w.length>=5, extra=en.length>15;
  card.className='resultCard'+(long?' long':'')+(extra?' xlong':'');
  card.dataset.state='shown';
  $('matchText').textContent=item&&Number.isFinite(item.score)?'유사도 '+item.score+'%':(action==='saved'?'내 단어장':'직접 입력');
  $('kWord').textContent=w;$('english').textContent=en;
  renderTerms(w);

  $('save').hidden=false;updateSaved();
  $('results').replaceChildren();
  const alternatives=results.filter(o=>o.w!==w).slice(0,3);
  $('info').hidden=!alternatives.length;$('otherTitle').textContent='비슷한 손글씨';
  if(!alternatives.length)$('results').innerHTML='<div class="emptyList">손글씨를 쓰면 비슷한 후보도 함께 보여드려요.</div>';
  for(const {w:alt,score} of alternatives){
    const b=document.createElement('button');b.className='alt';
    b.innerHTML='<strong></strong><span class="gloss" lang="en"></span><span class="score"><i><b></b></i><span></span></span>';
    b.firstChild.textContent=alt;
    b.querySelector('.gloss').textContent=dictMap.get(alt)[0];
    b.querySelector('b').style.width=score+'%';b.querySelector('.score span').textContent=score+'%';
    b.title=alt+' · '+dictMap.get(alt).join(', ');b.setAttribute('aria-label',b.title+' · 유사도 '+score+'% 선택');
    b.onclick=()=>{showWord(alt,'choose');if(!example)setStatus('good','후보 선택');};
    $('results').appendChild(b);
  }
}
function updateSaved(){
  const yes=saved.includes(current);
  $('save').setAttribute('aria-pressed',yes);$('save').title=yes?'단어장에서 삭제':'단어장에 저장';$('save').setAttribute('aria-label',$('save').title);
  $('savedCount').hidden=!saved.length;$('savedCount').textContent=saved.length;
}
function toggleSaved(w){
  if(!w)return;
  const remove=saved.includes(w);
  saved=remove?saved.filter(x=>x!==w):[w,...saved];
  const persisted=setPref('words',saved);updateSaved();
  if(!$('modal').open)toast(persisted?(remove?'단어장에서 삭제했어요':'단어장에 저장했어요'):'이 창을 닫기 전까지만 기억할 수 있어요.');
}
$('save').onclick=()=>toggleSaved(current);
$('copy').onclick=async()=>{
  if(!current)return;
  return copyText(selectedEnglish);
};
async function copyText(text){
  try{await navigator.clipboard.writeText(text);toast('영어 뜻을 복사했어요');}
  catch{
    const field=document.createElement('textarea');field.value=text;field.style.cssText='position:fixed;top:0;left:-2000px';document.body.append(field);field.select();
    let ok=false;try{ok=document.execCommand('copy');}catch{}field.remove();
    toast(ok?'영어 뜻을 복사했어요':'영어 뜻을 선택해 복사해 주세요.');
  }
};
if('speechSynthesis'in window)window.speechSynthesis.getVoices();
$('speak').onclick=()=>{
  let en=current&&selectedEnglish;if(!en)return;
  const fail=()=>{$('speak').classList.remove('playing');toast('기기에 영어 음성이 필요해요. 시스템의 음성 설정을 확인해 주세요.');};
  if(!('speechSynthesis'in window))return fail();
  const synth=window.speechSynthesis;
  const voices=synth.getVoices().filter(v=>v.localService&&/^en([-_]|$)/i.test(v.lang));
  if(!voices.length)return fail();
  if($('speak').classList.contains('playing')){synth.cancel();$('speak').classList.remove('playing');return;}
  const u=new SpeechSynthesisUtterance(en);
  u.voice=voices.find(v=>v.lang==='en-US')||voices[0];u.lang=u.voice.lang;u.rate=.87;
  $('speak').classList.add('playing');u.onend=()=>$('speak').classList.remove('playing');
  u.onerror=e=>{if(['canceled','interrupted'].includes(e.error))$('speak').classList.remove('playing');else fail();};
  synth.speak(u);
};
// The drawing stays in its original coordinate system after a resize or rotation.
let resizeAfterStroke=false;
function resize(){
  const r=canvas.getBoundingClientRect(),dpr=Math.min(3,window.devicePixelRatio||1.0);
  if(!r.width||!r.height)return;
  if(pointer){resizeAfterStroke=true;return;}
  viewSize={w:r.width,h:r.height};
  if(!base.w||!ink.length)base={...viewSize};
  canvas.width=Math.round(r.width*dpr);canvas.height=Math.round(r.height*dpr);
  viewport();paint();
}
function viewport(){
  if(!viewSize.w||!base.w)return;
  // Always contain the whole drawing, including strokes written in newly exposed margins.
  let minX=0,minY=0,maxX=base.w,maxY=base.h;
  for(const s of ink){
    for(const [x,y]of s.p){
      minX=Math.min(minX,x-s.width/2);minY=Math.min(minY,y-s.width/2);
      maxX=Math.max(maxX,x+s.width/2);maxY=Math.max(maxY,y+s.width/2);
    }
  }
  const k=Math.min(viewSize.w/(maxX-minX),viewSize.h/(maxY-minY));
  vp={x:(viewSize.w-(maxX+minX)*k)/2,y:(viewSize.h-(maxY+minY)*k)/2,k};
}
function brush(s){
  const pts=s.p;if(!pts.length)return;
  const radius=s.width;
  const a=pts[0];ctx.strokeStyle='#19253a';ctx.fillStyle=ctx.strokeStyle;
  ctx.lineCap='round';ctx.lineJoin='round';
  if(pts.length===1){ctx.beginPath();ctx.arc(a[0],a[1],radius/2,0,Math.PI*2);ctx.fill();return;}
  if(!s.demo){
    ctx.lineWidth=radius;ctx.beginPath();ctx.moveTo(...a);
    for(let j=1;j<pts.length-1;j++){const [x,y]=pts[j],q=pts[j+1];ctx.quadraticCurveTo(x,y,(x+q[0])/2,(y+q[1])/2);}
    ctx.lineTo(...pts.at(-1));ctx.stroke();return;
  }
  // Smooth, varying pressure for the prerecorded pen paths.
  let total=pts.length-1,last=a;
  for(let j=0;j<total;j++){
    const p0=pts[Math.max(0,j-1)],p1=pts[j],p2=pts[j+1],p3=pts[Math.min(total,j+2)];
    for(let n=1;n<=12;n++){
      const t=n/12,f=(j+t)/total;
      const pt=[0,1].map(d=>.5*((2*p1[d])+(-p0[d]+p2[d])*t+(2*p0[d]-5*p1[d]+4*p2[d]-p3[d])*t*t+(-p0[d]+3*p1[d]-3*p2[d]+p3[d])*t*t*t));
      const tilt=Math.abs(pt[1]-last[1])/(.001+Math.hypot(pt[1]-last[1],pt[0]-last[0]));
      ctx.lineWidth=radius*(.73+.23*Math.sin(f*Math.PI)+.13*tilt)*(.95+.056*Math.cos(f*12))*(f<.83?1:(1-1.62*(f-.83)));
      ctx.beginPath();ctx.moveTo(...last);ctx.lineTo(...pt);ctx.stroke();last=pt;
    }
  }
}
function paint(){
  ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,canvas.width,canvas.height);
  if(!viewSize.w||!viewSize.h)return;
  ctx.scale(canvas.width/viewSize.w,canvas.height/viewSize.h);ctx.translate(vp.x,vp.y);ctx.scale(vp.k,vp.k);
  for(const q of ink)brush(q);
}
function updateTools(){
  $('undo').disabled=!undos.length&&!ink.length;$('redo').disabled=!redos.length;
  $('clear').disabled=!ink.length&&!current;$('manual').disabled=!ink.length;
  $('guide').hidden=!example;
  $('placeholder').hidden=!!ink.length||!!pointer;
  document.querySelectorAll('.sample').forEach(b=>b.setAttribute('aria-pressed',b.dataset.word===example));
}
function tool(erase){
  if(pointer)return;
  erasing=erase;$('pen').setAttribute('aria-pressed',!erase);$('erase').setAttribute('aria-pressed',erase);
  canvas.classList.toggle('erasing',erase);
}
function snap(){return {ink:ink.slice(),base:{...base},example};}
function pushHistory(){undos.push(snap());if(undos.length>105)undos.shift();redos=[];}
function restore(s){ink=s.ink;base=s.base;example=s.example;viewport();paint();tool(false);schedule(!!example);}
function undo(){
  if(pointer)return;
  if(!undos.length&&ink.length)undos.push({ink:ink.slice(0,-1),base:{...base},example:''});
  if(!undos.length)return;redos.push(snap());restore(undos.pop());
}
function redo(){if(pointer||!redos.length)return;undos.push(snap());restore(redos.pop());}
$('pen').onclick=()=>tool(false);$('erase').onclick=()=>tool(true);
$('undo').onclick=undo;$('redo').onclick=redo;
$('clear').onclick=()=>{
  if(pointer)return;
  if(ink.length)pushHistory();
  ink=[];example='';base={...viewSize};viewport();tool(false);paint();schedule();
};
function demo(w){
  if(pointer)return;cancel();tool(false);example=w;undos=[];redos=[];base={...viewSize};viewport();
  const paths=examples[w],box=bound(paths),scale=Math.min(base.w*.59/box.w,base.h*.47/box.h);
  ink=paths.map(p=>({demo:true,width:Math.max(5.5,scale*9.3),p:p.map(([x,y])=>[(x-box.left-box.w/2)*scale+base.w/2,(y-box.top-box.h/2)*scale+base.h*.475])}));
  paint();updateTools();setStatus('sample','예시');recognize();
}
for(const [key,id] of [['하늘','sky'],['사과','apple'],['황제','crown'],['고착','links'],['사랑','heart'],['나무','tree'],['바다','wave']]){
  const b=document.createElement('button');b.className='sample';b.dataset.word=key;b.innerHTML=icon(id)+key;b.title=key+' 예시 불러오기';b.onclick=()=>{
    demo(key);
    if(smallScreen()&&$('sheet').getBoundingClientRect().top<0)$('sheet').scrollIntoView({block:'start'});
  };
  $('examples').append(b);
}
function point(e){
  const r=canvas.getBoundingClientRect();
  return [(Math.min(1,Math.max((e.clientX-r.left)/(r.width||1),0))*viewSize.w-vp.x)/vp.k,(Math.min(1,Math.max((e.clientY-r.top)/(r.height||1),0))*viewSize.h-vp.y)/vp.k];
}
function hits(s,[x,y]){
  const rad=(11/vp.k+s.width/2)**2;
  for(let j=0;j<s.p.length;j++){
    const a=s.p[j],b=s.p[j+1]||a,dx=b[0]-a[0],dy=b[1]-a[1];
    const t=Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy||1)));
    if((a[0]+t*dx-x)**2+(a[1]+t*dy-y)**2<rad)return true;
  }return false;
}
function insert(p){
  if(erasing){ink=ink.filter(s=>!hits(s,p));return;}
  const last=ink[ink.length-1].p,prev=last.at(-1);
  if(!prev||Math.hypot(p[0]-prev[0],p[1]-prev[1])*vp.k>1){
    if(last.length>=1600)last.splice(0,last.length,...simplify(last,1.2/vp.k));
    last.push(p);
  }
}
// Limit gesture capture to the paper. The rest of the page can scroll and zoom.
let redrawToken=0;
function framePaint(){
  if(redrawToken)return;
  redrawToken=requestAnimationFrame(()=>{redrawToken=0;paint();});
}
function startStroke(e,id,kind,source){
  if(pointer||$('modal').open)return;
  if(kind==='touch'&&prefs.stylusOnly){toast('펜 전용 모드예요. 설정에서 끌 수 있어요.');return;}
  cancel();
  if(example&&!erasing){ink=[];undos=[];redos=[];emptyResult();}
  if(!ink.length){base={...viewSize};viewport();if(current)emptyResult();}
  pointer={id,kind,source,before:snap(),erasing,redos};
  example='';pushHistory();
  if(!erasing){
    const penScale=Math.max(kind==='touch' ? .8 : .72,Math.min(1,viewSize.w/495));
    ink.push({p:[],width:prefs.width*penScale/vp.k});
  }
  insert(point(e));paint();setStatus();updateTools();
}
function endStroke(e,id,aborted=false){
  if(!pointer||pointer.id!==id)return;
  const active=pointer;
  if(aborted||erasing&&active.before.ink.length===ink.length){
    pointer=null;undos.pop();redos=active.redos;ink=active.before.ink;example=active.before.example;
    base=active.before.base;viewport();
  }else{
    if(e&&!erasing)insert(point(e));
    pointer=null;
  }
  if(redrawToken){cancelAnimationFrame(redrawToken);redrawToken=0;}
  if(resizeAfterStroke){resizeAfterStroke=false;resize();}else paint();schedule(!!example);
}
// On WebKit phones a native touch stream and pointer capture may not end together.
// Give one stream ownership of a stroke, including when the active finger leaves the canvas.
const iosTouch=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const routeTouch=()=>!window.PointerEvent||prefs.compat==='touch'||(prefs.compat!=='pointer'&&iosTouch);
const area=$('sheet'),block={passive:false,capture:true};
let lastContact=-Infinity;
const touchKind=t=>t.touchType==='stylus'?'pen':'touch';
const findContact=e=>Array.from(e.changedTouches).find(t=>pointer?.source==='native'&&t.identifier===pointer.id);
const preventTouch=e=>{if(e.cancelable)e.preventDefault();};
for(const name of ['contextmenu','selectstart','gesturestart','gesturechange','gestureend'])area.addEventListener(name,preventTouch,block);
area.addEventListener('touchstart',e=>{
  preventTouch(e);
  lastContact=performance.now();
  if(!routeTouch()&&pointer?.source==='pointer')return;
  const list=Array.from(e.changedTouches);
  const t=list.find(a=>touchKind(a)==='pen')||list[0];
  if(!t)return;
  const kind=touchKind(t);
  if(kind==='pen'&&pointer?.kind==='touch')endStroke(null,pointer.id,true);
  if(pointer||kind==='touch'&&e.touches.length>1)return;
  startStroke(t,t.identifier,kind,'native');
},block);
area.addEventListener('touchmove',e=>{
  preventTouch(e);
  const t=findContact(e);if(!t)return;
  insert(point(t));framePaint();
},block);
for(const name of ['touchend','touchcancel'])area.addEventListener(name,e=>{
  preventTouch(e);lastContact=performance.now();
  const t=findContact(e);if(!t)return;
  const interrupted=name==='touchcancel';
  // Keep a real drawn line when Safari interrupts it, never create a spurious dot.
  const drawn=!erasing&&ink.at(-1)?.p.length>2;
  endStroke(interrupted?null:t,t.identifier,interrupted&&!drawn);
},block);
if(window.PointerEvent){
  canvas.addEventListener('pointerdown',e=>{
    if(e.pointerType==='touch'&&routeTouch())return;
    if(e.pointerType==='mouse'&&performance.now()-lastContact<680)return;
    if(e.button!==0||(e.isPrimary===false&&e.pointerType!=='pen'))return;
    if(e.pointerType==='pen'&&pointer?.kind==='touch')endStroke(null,pointer.id,true);
    if(pointer)return;
    preventTouch(e);
    startStroke(e,e.pointerId,e.pointerType,'pointer');
    if(pointer?.source==='pointer')try{canvas.setPointerCapture(e.pointerId);}catch{}
  });
  const mine=e=>pointer?.source==='pointer'&&e.pointerId===pointer.id;
  window.addEventListener('pointermove',e=>{
    if(!mine(e))return;
    const pts=e.getCoalescedEvents?.();
    if(pts?.length)for(const p of pts)insert(point(p));
    insert(point(e));framePaint();
  },{passive:true});
  window.addEventListener('pointerup',e=>{if(mine(e))endStroke(e,e.pointerId);});
  for(const type of ['pointercancel','lostpointercapture']){
    (type==='pointercancel'?window:canvas).addEventListener(type,e=>{
      if(!mine(e))return;
      endStroke(null,pointer.id,erasing||ink.at(-1)?.p.length<3);
    });
  }
}else{
  canvas.addEventListener('mousedown',e=>{if(!e.button&&performance.now()-lastContact>680)startStroke(e,'mouse','mouse','mouse');});
  window.addEventListener('mousemove',e=>{if(pointer?.id==='mouse'){insert(point(e));framePaint();}});
  window.addEventListener('mouseup',e=>{if(pointer?.id==='mouse')endStroke(e,'mouse');});
}
window.addEventListener('blur',()=>{if(pointer)endStroke(null,pointer.id,erasing||ink.at(-1)?.p.length<3);});
$('expand').onclick=()=>{
  if(pointer)return;
  const enlarged=document.body.classList.toggle('widePad');
  const label=enlarged?'입력판 축소':'입력판 확대';
  $('expand').setAttribute('aria-pressed',String(enlarged));$('expand').setAttribute('aria-label',label);
  $('expand').title=label;$('expand').innerHTML=icon(enlarged?'shrink':'expand');
  resize();
  if($('board-title').getBoundingClientRect().top<0)$('board-title').scrollIntoView({block:'start'});
};
document.addEventListener('keydown',e=>{
  if($('modal').open||pointer)return;
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();e.shiftKey?redo():undo();}
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='y'){e.preventDefault();redo();}
  if(e.key==='Escape'&&ink.length)$('clear').click();
  if(e.key==='Enter'&&document.activeElement===canvas)recognize();
});
$('manual').onclick=recognize;
function applyPrefs(){
  $('auto').checked=prefs.auto;
  document.querySelector('.tools').classList.toggle('useManual',!prefs.auto);
  $('guide').textContent=prefs.stylusOnly?'펜으로 쓰면 예시가 사라져요':(smallScreen()?'손가락이나 펜으로 바로 써 보세요':'바로 쓰면 예시가 사라져요');
  $('placeholder').querySelector('strong').textContent=prefs.stylusOnly?'펜으로 한글 단어를 써 보세요':'한글 단어를 써 보세요';
  $('sheet').classList.toggle('dotted',prefs.grid);$('manual').hidden=prefs.auto;
  setPref('prefs',prefs);
}
$('auto').onchange=()=>{
  prefs.auto=$('auto').checked;applyPrefs();cancel();
  if(prefs.auto&&ink.length)recognize();
  else if(!example&&ink.length)setStatus('hint','버튼으로 번역');
};
const modal=$('modal'),body=$('modalBody');
function openBox(title,html){
  $('modalTitle').textContent=title;body.innerHTML=html;
  if(!modal.open)modal.showModal();adaptDialog();
  modal.scrollTop=0;
}
$('exit').onclick=()=>modal.close();
modal.addEventListener('click',e=>{if(e.target===modal){const r=modal.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)modal.close();}});
function lookup(book=false){
  openBox(book?'단어장':'직접 수정','<label class="lookup">'+icon('find')+'<input id="query" type="search" autocomplete="off" spellcheck="false" maxlength="32" aria-label="단어 검색" placeholder="'+(book?'저장한 단어 검색':'한글 단어 입력')+'"></label><div id="suggestions"></div>');
  const q=$('query'),list=$('suggestions');
  if(!book)q.value=current||raw;
  function render(){
    const search=q.value.trim().normalize('NFC').toLowerCase();list.replaceChildren();
    let found=book?saved.filter(w=>w.includes(search)||allEnglish(rowsFor(w)).some(en=>en.toLowerCase().includes(search))):keys.filter(w=>w.startsWith(search)).slice(0,14);
    if(!book&&dictMap.has(search))found=[search,...found.filter(w=>w!==search)].slice(0,14);
    if(!found.length){
      list.innerHTML='<p class="blank">'+(book&&!saved.length?icon('bookmark')+'단어장이 비어 있어요.<br>번역 결과의 북마크를 눌러 저장하세요.':(book?'저장한 단어 중 일치하는 결과가 없어요.':'사전에 없는 단어예요.<br>동사는 기본형으로 검색해 보세요.'))+'</p>';return;
    }
    for(const w of found){
      const row=document.createElement('div');row.className='wordLine';
      row.innerHTML='<button class="pick"><strong></strong><span lang="en"></span></button>'+(book?'<button class="sq" aria-label="단어장에서 삭제">'+icon('trash')+'</button>':'');
      const pick=row.firstChild;pick.firstChild.textContent=w;pick.lastChild.textContent=dictMap.get(w).join(' · ');
      pick.onclick=()=>{
        cancel();modal.close();
        if(book||example){if(ink.length)pushHistory();ink=[];example='';paint();results=[];setStatus();updateTools();}
        else if(!example&&ink.length)setStatus('good','직접 수정');
        showWord(w,book?'saved':'edit');updateTools();
      };
      if(book)row.lastChild.onclick=()=>{toggleSaved(w);render();};
      list.append(row);
    }
  }
  const add=document.createElement('button');if(!book){add.className='lightBtn addPersonal';add.textContent='내 단어 추가';add.onclick=()=>{const word=q.value.trim();customWord(dictMap.has(word)?'':word);};body.append(add);}
  q.oninput=render;q.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)list.querySelector('.pick')?.click();};render();
  if(!book){q.focus();q.select();}
}
$('correct').onclick=()=>lookup();$('book').onclick=()=>lookup(true);
$('info').onclick=()=>openBox('유사도는 어떻게 계산하나요?',
  '<p>획의 모양과 방향, 쓴 순서를 보고 각 글자의 초성·중성·종성을 추정합니다. 글자 간격과 사전에 있는 단어의 사용 빈도도 반영합니다.</p><p class="note">유사도는 후보를 비교하는 점수입니다. 정답일 확률을 뜻하지 않으며, 점수를 모두 더해도 100%가 되지 않습니다.</p><p>원하는 단어가 보이면 후보를 눌러 뜻을 확인하세요. 목록에 없을 때는 ‘직접 수정’에서 찾아볼 수 있어요.</p>');
function about(){
  openBox('오프라인 사용 안내',
    '<p>마우스나 펜, 손가락으로 한글 단어를 왼쪽부터 한 줄로 써 보세요. 최대 8글자까지 인식하며, 글자 사이에 간격을 두면 더 잘 읽습니다.</p>'+
    '<p>필기가 멈추면 기기에서 소형 CNN이 글씨를 읽고 '+keys.length.toLocaleString('ko-KR')+'개 표제어의 영어 뜻을 검색합니다. 추가 학습한 모델도 합성 자료를 사용해 흘려 쓴 글씨나 이어 쓴 획은 잘못 읽을 수 있습니다. 일부 뜻은 자동으로 정리되어 문맥과 다를 수 있습니다.</p>'+
    '<p class="note">필기 데이터는 외부로 전송하지 않습니다. 단어장과 설정은 이 브라우저에만 저장하며, 발음은 설치된 영어 음성을 사용합니다.</p>'+
    '<p>아이폰에서는 Safari에서 웹앱을 직접 여세요. 파일 미리보기에서는 필기가 작동하지 않을 수 있어요. 손가락으로 쓰실 때 펜 전용 모드는 꺼 두세요. 입력이 끊길 때는 설정에서 손가락 입력 방식을 바꿔 보세요. 아이폰의 자동 모드는 터치 방식을 우선 사용합니다.</p>'+
    '<p class="availability" id="cacheStatus"></p>'+
    (localDocument?'':'<p>휴대폰에서는 설정에서 ‘홈 화면에 추가’를 확인해 보세요. PC에서는 아래 파일을 내려받아 브라우저로 열 수 있어요.</p><button id="download" class="primary wide">'+icon('save')+'오프라인 파일 저장</button>')+
    '<details><summary>사전 데이터 및 글꼴 출처</summary><div id="credits"></div></details>');
  showCacheState();$('credits').append($('sources').content.cloneNode(true));
  if($('download'))$('download').onclick=()=>{
    const link=document.createElement('a');
    link.href='./Hangeulit_Offline.html';link.download='Hangeulit_Offline.html';
    document.body.append(link);link.click();link.remove();
  };
}
$('localInfo').onclick=about;
$('settings').onclick=()=>{
  openBox('설정',
    '<label class="pref">멈춘 뒤 인식까지<select id="delay"><option value="200">0.2초</option><option value="350">0.35초</option><option value="550">0.55초</option><option value="800">0.8초</option></select></label>'+
    '<label class="pref">펜 굵기<select id="width"><option value="4">가늘게</option><option value="6">보통</option><option value="9">굵게</option></select></label>'+
    '<label class="pref switchLabel">입력판 점 격자<input id="grid" type="checkbox" role="switch"><span class="toggle"></span></label>'+
    '<label class="pref switchLabel">펜 전용 모드<input id="stylusOnly" type="checkbox" role="switch"><span class="toggle"></span></label>'+
    '<button id="phoneHelp">'+icon('mobile')+(smallScreen()?'홈 화면에 추가':'휴대폰에서 열기')+'</button>'+
    '<label class="pref">손가락 입력 방식<select id="compat"><option value="auto">자동</option><option value="touch">터치 우선</option><option value="pointer">포인터 우선</option></select></label>'+
    '<button class="manageLocal" id="manageLocal">'+icon('book')+'내 단어 관리</button>'+
    '<div class="rowBtns"><button class="lightBtn" id="help">'+icon('offline')+'오프라인 사용 안내</button><button class="lightBtn" id="reset">기본값 복원</button></div>');
  $('manageLocal').onclick=localWordsPanel;
  const fill=()=>{$('compat').value=prefs.compat;$('delay').value=prefs.delay;$('width').value=prefs.width;$('grid').checked=prefs.grid;$('stylusOnly').checked=prefs.stylusOnly;};
  fill();for(const name of ['delay','width','grid','stylusOnly','compat'])$(name).onchange=()=>{prefs[name]=name==='compat'?$(name).value:$(name).type==='checkbox'?$(name).checked:+$(name).value;applyPrefs();};
  $('reset').onclick=()=>{prefs={...initial};applyPrefs();fill();};$('help').onclick=about;$('phoneHelp').onclick=phoneInfo;
};
// Decode only the group containing the selected word. The OCR worker never needs definitions.
const packedCards=$('vocabulary').textContent.trim().split('\n');
const blocks=new Map(),order=new Map();for(let i=0;i<baseSize;i++)order.set(keys[i],i);
let selectedEnglish='',currentRows=[];
const originLabel={E:'한글잇',N:'한국어기초사전',L:'Langle',B:'기본 사전',K:'Kengdic',R:'영한 역색인',U:'내 단어'};
function rowsFor(word){
  const idx=order.get(word);
  if(idx===undefined)return [['U','직접 추가','',dictMap.get(word)||[]]];
  const part=idx>>8;
  if(!blocks.has(part)){
    const raw=InkZip.gunzipSync(decode(packedCards[part]));
    blocks.set(part,JSON.parse(new TextDecoder().decode(raw)));
    if(blocks.size>6)blocks.delete(blocks.keys().next().value);
  }
  return blocks.get(part)[idx&255];
}
function allEnglish(rows){
  const unique=new Map();
  for(const row of rows)for(const t of [...row[3],...(row[4]||[])])if(!unique.has(t.toLowerCase()))unique.set(t.toLowerCase(),t);
  return Array.from(unique.values());
}
function focusTerm(en,scroll=false){
  if(!en)return;
  if('speechSynthesis'in window&&$('speak').classList.contains('playing')){speechSynthesis.cancel();$('speak').classList.remove('playing');}
  selectedEnglish=en;
  $('english').textContent=en;
  $('resultCard').classList.toggle('long',en.length>7||current.length>=5);
  $('resultCard').classList.toggle('xlong',en.length>15);
  const terms=allEnglish(currentRows);
  const extra=terms.filter(a=>a.toLowerCase()!==en.toLowerCase());
  const button=$('also');
  button.hidden=!extra.length;
  const group=currentRows.find(row=>row[3].includes(en)||row[4]?.includes(en));
  const siblings=group?[...group[3],...(group[4]||[])].filter(t=>t!==en):[];
  button.innerHTML='<em></em><span></span><b></b>';
  button.firstChild.textContent=siblings.length?'유의 표현':'다른 뜻';
  button.children[1].textContent=(siblings.length?siblings:extra).slice(0,3).join(' · ');
  button.lastChild.textContent=terms.length+'개 보기';
  for(const chip of $('meanings').querySelectorAll('.term'))chip.setAttribute('aria-pressed',String(chip.textContent===en));
  if(scroll&&$('english').getBoundingClientRect().bottom<35)$('resultCard').scrollIntoView({block:'start'});
}
function renderTerms(w){
  currentRows=rowsFor(w);$('meanings').replaceChildren();
  const many=currentRows.length>1;
  currentRows.forEach(([src,pos,clue,terms,syn],i)=>{
    const row=document.createElement('div');row.className='sense';
    const line=document.createElement('div');line.className='definition';
    const badge=document.createElement('span');badge.textContent=pos||(src==='R'?'역번역':src==='K'?'사전':'표현');
    badge.title=originLabel[src];line.appendChild(badge);
    const text=document.createElement('span');
    text.textContent=clue||(src==='R'?'영한사전에서 함께 찾은 표현':(many?'뜻 '+(i+1):'영어 표현'));
    line.appendChild(text);
    row.appendChild(line);
    const chips=(items,isExtra)=>{
      const wrap=document.createElement('div');wrap.className='chips';
      if(isExtra){const label=document.createElement('span');label.textContent='WordNet 유의어';wrap.appendChild(label);}
      for(const en of items){
        const btn=document.createElement('button');btn.className='term';btn.lang='en';btn.textContent=en;btn.title=(isExtra?'WordNet':originLabel[src])+' · '+en;
        btn.onclick=()=>focusTerm(en,true);wrap.appendChild(btn);
      }
      row.appendChild(wrap);
    };
    chips(terms,false);if(syn?.length)chips(syn,true);
    $('meanings').appendChild(row);
  });
  $('vocab').hidden=false;
  focusTerm(currentRows[0][3][0]);
}
$('also').onclick=()=>{$('vocab').scrollIntoView({block:'start'});$('vocab').focus({preventScroll:true});};
$('termInfo').onclick=()=>{
  openBox('뜻과 유의어를 읽는 법','<p>같은 줄에는 해당 의미에서 쓸 수 있는 영어 표현이 모여 있습니다. 품사와 문맥에 따라 바꾸어 쓸 수 있는 범위가 달라요. 영어 표현을 누르면 위의 대표 번역과 발음·복사 대상이 바뀝니다.</p><p class="note">아래의 WordNet 유의어는 영어 의미 묶음에서 선별한 추가 후보입니다. 역번역은 영한사전에서 거꾸로 찾은 후보입니다. 자동으로 구성된 묶음에는 다른 의미가 섞일 수 있습니다.</p><p id="usedSources"></p><button class="lightBtn" id="showCredits">전체 출처와 이용 안내</button>');
  $('usedSources').textContent='현재 단어의 자료는 '+[...new Set(currentRows.map(a=>originLabel[a[0]]))].join(', ')+(currentRows.some(a=>a[4]?.length)?', Princeton WordNet':'')+'입니다.';
  $('showCredits').onclick=about;
};
$('copyTerms').onclick=()=>copyText(current+'\n'+currentRows.map(([,p,c,a,b])=>[p,c,[...a,...(b||[])].join(', ')].filter(Boolean).join(' · ')).join('\n'));

// User-added words stay in this browser and use the same CNN dictionary decoder.
function localWordsPanel(){
  const local=Object.keys(myWords);
  openBox('내 단어 관리','<p class="note">추가한 단어는 이 브라우저에서만 사용합니다. 원본 필기와 단어를 서버에 보내지 않습니다.</p><div id="localList"></div><button id="newWord" class="primary wide">단어 추가</button>');
  const out=$('localList');
  if(!local.length)out.innerHTML='<p class="blank">아직 추가한 단어가 없어요.</p>';
  for(const w of local){
    const row=document.createElement('div');row.className='wordLine';
    row.innerHTML='<button class="pick"><strong></strong><span></span></button><button class="sq" aria-label="선택 단어 삭제">'+icon('trash')+'</button>';
    row.firstChild.firstChild.textContent=w;row.firstChild.lastChild.textContent=myWords[w].join(', ');
    row.firstChild.onclick=()=>customWord(w,true);
    row.lastChild.onclick=()=>{
      if(!confirm('‘'+w+'’을 내 단어와 단어장에서 삭제할까요?'))return;
      const next={...myWords};delete next[w];
      if(!setPref('myWords',next)){toast('이 브라우저에서는 저장할 수 없어요.');return;}
      if(saved.includes(w)){saved=saved.filter(v=>v!==w);setPref('words',saved);}
      myWords=next;dictMap.delete(w);keys.splice(keys.indexOf(w),1);
      if(w===current)emptyResult();else if(current){results=results.filter(o=>o.w!==w);showWord(current);}
      restartReader();localWordsPanel();
    };
    out.appendChild(row);
  }
  $('newWord').onclick=()=>customWord('');
}
function restartReader(){
  cancel();
  if(worker)worker.terminate();
  worker=null;reader=null;initialize();
}
function customWord(word,edit=false){
  openBox(edit?'내 단어 수정':'내 단어 추가','<form id="personalForm"><label>한글 단어<input id="personalKey" required maxlength="8" placeholder="한글 1~8글자"></label><label>영어 뜻과 유의어<input id="personalValues" required maxlength="300" placeholder="여러 표현은 쉼표로 구분하세요" autocapitalize="none" lang="en"></label><p id="errWord" role="alert"></p><button class="primary wide">이 기기에 저장</button></form>');
  $('personalKey').value=word;$('personalKey').readOnly=edit;
  if(edit)$('personalValues').value=myWords[word].join(', ');
  $('personalForm').onsubmit=e=>{
    e.preventDefault();const w=$('personalKey').value.trim().normalize('NFC');
    const terms=[...new Set($('personalValues').value.split(/[,;|]/).map(v=>v.trim()).filter(Boolean))];
    const err=msg=>{$('errWord').textContent=msg;};
    if(!/^[가-힣]{1,8}$/.test(w))return err('한글 한 단어를 띄어쓰기 없이 입력해 주세요.');
    if(!edit&&dictMap.has(w))return err('이미 등록된 단어입니다.');
    if(!terms.length||terms.some(t=>!/[A-Za-z]/.test(t)||t.length>80))return err('각 영어 표현을 80자 이내로 입력해 주세요.');
    const next={...myWords,[w]:terms};
    if(!setPref('myWords',next))return err('이 브라우저가 저장을 허용하지 않거나 공간이 부족합니다.');
    myWords=next;dictMap.set(w,terms);if(!edit)keys.push(w);
    restartReader();modal.close();results=[];showWord(w,'edit');setStatus('good','내 단어');updateTools();
    if(example){example='';ink=[];paint();updateTools();}
    toast('내 단어에 저장했어요.');
  };
  (word?$('personalValues'):$('personalKey')).focus();
}

function smallScreen(){
  return window.matchMedia('(max-width: 860px), (pointer: coarse)').matches;
}
function adaptDialog(){
  const vh=window.visualViewport;
  if(!vh||!modal.open)return;
  const clipped=vh.height<window.innerHeight-80;
  modal.style.setProperty('--visible-dialog',Math.max(140,vh.height-20)+'px');
  modal.style.top=clipped?(vh.offsetTop+8)+'px':'';
  modal.style.bottom=clipped?'auto':'';
  modal.style.marginBlock=clipped?'0':'';
}
window.visualViewport?.addEventListener('resize',adaptDialog);
window.visualViewport?.addEventListener('scroll',adaptDialog);
modal.addEventListener('close',()=>{modal.style.top='';modal.style.bottom='';modal.style.marginBlock='';});
let installRequest=null;
const standalone=()=>window.matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
window.addEventListener('beforeinstallprompt',e=>{
  e.preventDefault();installRequest=e;
  if($('pwaInstall'))$('pwaInstall').hidden=false;
});
window.addEventListener('appinstalled',()=>{
  installRequest=null;if($('pwaInstall'))$('pwaInstall').hidden=true;
});
const localDocument=location.protocol==='file:';
let cacheState=localDocument?'file':'open';
function showCacheState(state=cacheState){
  cacheState=state;
  const place=$('cacheStatus');
  const ok=state==='ready'||state==='file';
  $('localInfo').classList.toggle('liveSession',!ok);
  $('localInfo').innerHTML='<i></i>'+(ok?'오프라인 사용 가능':'기기에서 인식');
  if(!place)return;
  const notes={
    file:'저장한 HTML 파일입니다. 파일을 지원하는 브라우저에서 인터넷 없이 열 수 있어요.',
    open:'지금 열린 화면에서 인터넷 없이 인식할 수 있어요. 다시 열 때에는 연결이 필요할 수 있습니다.',
    saving:'이 브라우저에 필기 인식 모델과 사전을 저장하고 있어요.',
    ready:'오프라인 준비 완료. 저장된 데이터를 유지하면 연결 없이 이 브라우저에서 다시 열 수 있어요.'
  };
  place.dataset.ok=ok?'yes':'no';place.innerHTML=icon(ok?'offline':'info')+'<span></span>';
  place.lastChild.textContent=notes[state];
}
function phoneInfo(){
  const qr=!smallScreen();
  openBox(qr?'휴대폰에서 열기':'홈 화면에 추가',
    '<div id="qrHolder"></div>'+
    (standalone()?'<p class="note">홈 화면에서 실행 중입니다.</p>':
      '<div class="phoneHelp">'+icon('mobile')+'<div><b>iPhone · iPad</b>Safari에서 공유 메뉴를 열고 ‘홈 화면에 추가’를 선택하세요. ‘웹 앱으로 열기’가 보이면 켜고 추가하세요.</div></div>'+
      '<div class="phoneHelp">'+icon('home')+'<div><b>Android</b>Chrome의 더보기 메뉴에서 ‘설치 및 바로가기 만들기’ 또는 ‘홈 화면에 추가’를 선택하세요.</div></div>')+
    '<button class="primary wide" id="pwaInstall" hidden>한글잇 설치</button>'+
    '<p class="availability" id="cacheStatus" role="status"></p>'+
    '<p>홈 화면에 추가한 뒤에는 인터넷에 연결된 상태에서 아이콘을 한 번 열어 주세요.</p>');
  if(qr)$('qrHolder').append($('onPhone').content.cloneNode(true));
  else if(location.protocol==='file:')$('qrHolder').innerHTML='<p><a href="@@LIVE@@" rel="noopener" target="_blank">한글잇 웹앱 열기</a>에서 시작하세요.</p>';
  $('pwaInstall').hidden=!installRequest||standalone();
  $('pwaInstall').onclick=async()=>{
    const installer=installRequest;if(!installer)return;
    installRequest=null;$('pwaInstall').hidden=true;
    try{await installer.prompt();await installer.userChoice;}catch{}
  };
  showCacheState();
}
$('toPhone').onclick=phoneInfo;
function enableOffline(){
  showCacheState();
  const offlineCopy=document.documentElement.hasAttribute('data-offline');
  if(localDocument||!['https:','http:'].includes(location.protocol)||!window.isSecureContext||!('serviceWorker' in navigator)||!('caches' in window))return;
  showCacheState('saving');
  const timer=setTimeout(()=>{if(cacheState==='saving')showCacheState('open');},11000);
  function reportReady(){
    navigator.serviceWorker.ready.then(async registration=>{
      const check=await caches.match(new URL('./Hangeulit_Offline.html',location.href).href);
      if(check?.headers.get('X-Hangeulit')==='@@VERSION@@'&&registration.active){
        clearTimeout(timer);showCacheState('ready');
      }
    }).catch(()=>showCacheState('open'));
  }
  if(offlineCopy){if(navigator.serviceWorker.controller)reportReady();else{clearTimeout(timer);showCacheState('open');}return;}
  navigator.serviceWorker.addEventListener('controllerchange',reportReady);
  navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'}).then(reportReady).catch(()=>{
    clearTimeout(timer);showCacheState('open');
  });
}
enableOffline();

applyPrefs();resize();
if('ResizeObserver' in window)new ResizeObserver(resize).observe(canvas);
else window.addEventListener('resize',resize);
initialize();updateSaved();emptyResult();demo('하늘');

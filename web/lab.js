// Only a deliberate save creates a label. Neither the live guess, the demo nor
// the practice prompt is allowed to bias the recognizer or add training data.
function hasHandwriting(){
  return ink.length>0&&!example&&!ink.some(s=>s.demo)&&ink.every(s=>s.p.length);
}
function countLabels(rows=personal){
  const train=rows.filter(q=>q.role==='train').length;
  return {train,test:rows.length-train};
}
function labStatus(){
  const n=countLabels(),live=hasHandwriting();
  $('teach').querySelector('span').textContent=practice?'정답 확인':live?'정답 등록':'내 글씨 학습';
  $('teach').disabled=!!pointer||!!(practice&&!live);
  $('records').disabled=!!pointer;
  $('recordCount').textContent=profileFault?'저장 형식 확인':trainingNow?'학습 중…':
    (n.train&&!useLearned?'꺼짐 · ':'')+'학습 '+n.train+' · 평가 '+n.test;
  $('practice').hidden=!practice;
  if(practice){
    $('practice').firstElementChild.textContent='‘'+practice.word+'’  '+(practice.step<3?'학습':'평가')+'  '+(practice.step+1)+'/5';
    $('placeholder').querySelector('strong').textContent='‘'+practice.word+'’ 따라 쓰기';
  }else $('placeholder').querySelector('strong').textContent=prefs.stylusOnly?'펜으로 한글 단어를 써 보세요':'한글 단어를 써 보세요';
}
function resetBoard(){
  cancel();ink=[];undos=[];redos=[];example='';base={...viewSize};viewport();tool(false);paint();schedule();
}
function profileSave(next,refit=true){
  if(profileFault){alert('저장된 필기 형식을 먼저 확인하세요.');return false;}
  try{ next=checkedInk(next); }catch(e){alert(e.message);return false;}
  if(!setPref('handwriting',next)){
    alert('브라우저의 저장 공간이 부족하거나 저장을 허용하지 않습니다. 기존 기록은 그대로입니다.');return false;
  }
  personal=next;compareId++;lastComparison=null;
  if(refit){
    round++;cancel();trainingNow=next.some(r=>r.role==='train');
    sendReader(trainPacket());
    if(ink.length&&prefs.auto)recognize();
  }
  labStatus();return true;
}
function thumb(paths){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 100 100');svg.setAttribute('aria-hidden','true');
  const b=bound(paths),k=76/Math.max(b.h,b.w,1);
  for(const stroke of paths){
    const line=document.createElementNS(svg.namespaceURI,'path');
    const coords=stroke.map(([x,y])=>[(50+(x-b.left-b.w/2)*k).toFixed(2),(50+(y-b.top-b.h/2)*k).toFixed(2)].join(' '));
    line.setAttribute('d','M'+coords.join(' L')+(coords.length===1?' l.01 .01':''));
    line.setAttribute('fill','none');line.setAttribute('stroke','currentColor');
    line.setAttribute('stroke-linecap','round');line.setAttribute('stroke-linejoin','round');
    line.setAttribute('stroke-width','4.4');svg.appendChild(line);
  }
  return svg;
}
function captureWord(){
  if(pointer)return;
  if(!hasHandwriting()){recordPanel();return;}
  const paths=normalizeSample(ink.map(s=>s.p));
  const predicted=current;
  let cuts=[],oldLength=0;
  openBox('정답 확인',
    '<div class="labField"><label for="groundTruth">직접 쓴 단어</label><input id="groundTruth" autocomplete="off" maxlength="8" spellcheck="false" placeholder="한글 1~8글자"></div>'+
    '<p id="guessHint" class="labHint"></p><div id="partition"></div><div id="splitHelp" class="labHint"></div>'+
    '<div id="labError" role="alert"></div><div class="saveChoices"><button class="primary" id="saveTrain">학습에 저장</button><button id="saveTest">평가에만 저장</button></div>'+
    '<p class="labPrivacy">정답과 획 좌표를 이 브라우저에 저장합니다. 평가 필기는 학습에 쓰지 않습니다.</p>');
  $('guessHint').textContent=practice?'칸마다 해당 글자가 맞는지 확인하세요.':(predicted?'현재 표시된 단어는 ‘'+predicted+'’입니다. ':'')+'정답을 직접 입력하세요.';
  const input=$('groundTruth');
  input.value=practice?.word||'';
  if(practice){
    input.readOnly=true;
    $('saveTrain').hidden=practice.step>=3;
    $('saveTest').hidden=practice.step<3;
  }
  function review(){
    const label=input.value.trim().normalize('NFC');
    const valid=/^[가-힣]{1,8}$/.test(label)&&label.length<=paths.length;
    $('labError').textContent=label&&!valid?'한글 한 단어를 입력하고 획 수를 확인하세요.':'';
    const region=$('partition');region.replaceChildren();$('splitHelp').textContent='';
    $('saveTest').disabled=$('saveTrain').disabled=!valid;
    if(!valid){region.append(thumb(paths));return;}
    if(label.length!==oldLength){oldLength=label.length;cuts=suggestCuts(paths,label.length);}
    const pieces=inkPieces({paths,cuts});
    const boxes=document.createElement('div');boxes.className='pieces';
    pieces.forEach((p,i)=>{
      const card=document.createElement('div');card.className='piece';
      const caption=document.createElement('strong');caption.textContent=label[i]+' · '+p.length+'획';
      card.append(thumb(p),caption);boxes.appendChild(card);
    });
    region.appendChild(boxes);
    if(cuts.length){
      const adjust=document.createElement('details');
      adjust.innerHTML='<summary>글자 경계 조정</summary>';
      cuts.forEach((v,i)=>{
        const line=document.createElement('div');line.className='cutLine';
        const title=document.createElement('span');title.textContent=label[i]+' / '+label[i+1]+' 경계';line.appendChild(title);
        for(const delta of [-1,1]){
          const b=document.createElement('button');b.textContent=delta<0?'앞 글자 −1획':'앞 글자 +1획';
          b.disabled=v+delta<=(cuts[i-1]||0)||v+delta>=(cuts[i+1]||paths.length);
          b.onclick=()=>{cuts[i]+=delta;review();region.querySelector('details').open=true;};
          line.appendChild(b);
        }
        adjust.appendChild(line);
      });
      region.appendChild(adjust);
      $('splitHelp').textContent='글씨가 잘못 나뉘었으면 경계를 조정하세요. 두 글자가 한 획으로 연결됐다면 다시 써 주세요.';
    }
    if(!dictMap.has(label))$('labError').textContent='이 단어는 사전에 없어 단어 후보로 뜨지 않아요. 직접 수정에서 먼저 추가할 수 있어요.';
  }
  function save(role){
    const label=input.value.trim().normalize('NFC');
    const row={role,label,paths,cuts};
    if(personal.some(r=>inkKey(r)===inkKey(row))){$('labError').textContent='이미 기록한 필기예요. 새로 써 주세요.';return;}
    if(!profileSave([...personal,row],role==='train'))return;
    if(role==='train'&&!useLearned){useLearned=true;setPref('enabled',true);}
    modal.close();
    const finished=practice&&++practice.step===5;
    if(finished)practice=null;
    resetBoard();
    if(finished){recordPanel();compare();return;}
    if(practice&&practice.step===3)toast('이제 두 번 새로 써서 평가합니다.');
    else toast(role==='train'?'학습 기록에 저장했어요.':'평가 기록에만 저장했어요.');
    if($('sheet').getBoundingClientRect().top<0)$('sheet').scrollIntoView({block:'start'});
  }
  input.oninput=review;
  $('saveTrain').onclick=()=>save('train');$('saveTest').onclick=()=>save('test');
  review();
  if(!practice)input.focus();
}
function compare(){
  const rows=personal.filter(q=>q.role==='test');
  if(!rows.length)return;
  $('compareNow').disabled=true;
  $('comparison').textContent='같은 평가 필기를 두 모델로 읽고 있습니다…';
  const packet={compare:rows,serial:++compareId};lastComparison=packet;sendReader(packet);
}
function renderComparison(rows){
  lastComparison=null;
  const out=$('comparison');if(!out)return;
  $('compareNow').disabled=false;
  out.replaceChildren();
  const hits=key=>rows.filter(q=>q[key]===q.label).length;
  const n=rows.length;
  const caption=document.createElement('strong');
  caption.textContent='첫 후보 정답  '+hits('base')+'/'+n+'  →  '+hits('personal')+'/'+n;
  out.appendChild(caption);
  const table=document.createElement('table');
  table.innerHTML='<thead><tr><th>정답</th><th>기본</th><th>개인화</th></tr></thead>';
  const b=document.createElement('tbody');
  for(const row of rows){
    const tr=document.createElement('tr');
    for(const k of ['label','base','personal']){
      const td=document.createElement('td');td.textContent=row[k];
      if(k!=='label')td.className=row.label===row[k]?'labGood':'labMiss';
      tr.appendChild(td);
    }
    b.appendChild(tr);
  }
  table.appendChild(b);out.appendChild(table);
  const note=document.createElement('p');note.className='labHint';
  note.textContent='상위 4개 포함  '+rows.filter(q=>q.base4).length+'/'+n+' → '+rows.filter(q=>q.personal4).length+'/'+n+' · 현재 전체 평가 기록 기준';
  out.appendChild(note);
}
function exportInk(){
  const value=profileFault?getPref('handwriting',[]):personal;
  const blob=new Blob([JSON.stringify({format:INK_FORMAT,records:value})],{type:'application/json'});
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='Hangeulit_MyInk.json';
  document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),15000);
}
async function importInk(file){
  if(!file)return;
  try{
    if(file.size>5000000)throw Error('5MB 이하의 필기 파일만 불러올 수 있어요.');
    const data=JSON.parse(await file.text());
    if(data?.format!==INK_FORMAT)throw Error('한글잇 필기 백업을 선택하세요.');
    const fresh=checkedInk(data.records),exists=new Set(personal.map(inkKey));
    const add=fresh.filter(r=>!exists.has(inkKey(r)));
    if(!add.length){alert('새로 추가할 기록이 없습니다.');return;}
    if(!confirm('현재 필기에 기록 '+add.length+'개를 추가할까요? 같은 필기는 건너뜁니다.'))return;
    if(profileSave([...personal,...add]))recordPanel();
  }catch(e){alert(e instanceof SyntaxError?'JSON 파일 형식이 맞지 않습니다.':e.message);}
}
function recordPanel(){
  if(pointer)return;
  const n=countLabels();
  openBox('내 글씨 학습',
    '<div class="labCounters"><div>학습용<strong>'+n.train+'개</strong></div><div>평가 전용<strong>'+n.test+'개</strong></div></div>'+
    '<div id="coach"><h3>한 단어로 시작하기</h3><p class="labHint">처음 세 번은 학습하고, 새로 쓴 두 번으로 비교해요. 단어는 바꿀 수 있어요.</p>'+
    '<div class="coachRow"><input id="coachWord" aria-label="연습할 단어" maxlength="8" value="기립" autocomplete="off"><button id="beginCoach" class="primary">5회 연습 시작</button></div></div>'+
    '<div id="labError" role="alert"></div>'+
    '<label class="pref switchLabel">개인 학습 적용<input id="adaptToggle" type="checkbox" role="switch"><span class="toggle"></span></label>'+
    '<button id="compareNow" class="primary wide">기본 모델과 비교</button><div id="comparison" aria-live="polite"></div>'+
    '<div id="entries"></div><p class="labPrivacy">직접 등록한 단어와 획 좌표만 이 브라우저에 남습니다. 내보낸 JSON에는 필기 원본에 가까운 좌표가 담깁니다. 사이트 데이터 삭제 전에 백업하세요.</p>'+
    '<div class="backup"><button id="exportInk">내보내기</button><button id="importInk">불러오기</button><button id="wipeInk">전체 삭제</button></div>'+
    '<input type="file" id="importFile" accept=".json,application/json" hidden>');
  $('coach').hidden=!!practice;
  $('beginCoach').onclick=()=>{
    const word=$('coachWord').value.trim().normalize('NFC');
    if(!/^[가-힣]{1,8}$/.test(word)||!dictMap.has(word)){
      $('labError').textContent='사전에 있는 단어를 고르거나 직접 수정에서 먼저 추가하세요.';return;
    }
    if(hasHandwriting()&&!confirm('현재 필기판을 비우고 연습을 시작할까요?'))return;
    practice={word,step:0};modal.close();resetBoard();
    if($('sheet').getBoundingClientRect().top<0)$('sheet').scrollIntoView({block:'start'});
  };
  if(profileFault)$('labError').textContent='이전 기록 형식을 읽지 못했습니다. 백업한 뒤 초기화해 주세요.';
  $('adaptToggle').checked=useLearned;
  $('adaptToggle').onchange=()=>{
    useLearned=$('adaptToggle').checked;setPref('enabled',useLearned);labStatus();
    if(ink.length)recognize();
  };
  $('compareNow').disabled=!n.test;
  $('compareNow').onclick=compare;
  if(!n.test)$('comparison').textContent='평가용 필기를 저장하면 첫 후보를 비교할 수 있어요.';
  if(personal.length){
    const details=document.createElement('details');
    details.innerHTML='<summary>등록한 필기 보기 · '+personal.length+'개</summary>';
    const list=document.createElement('div');details.appendChild(list);
    details.ontoggle=()=>{
      if(!details.open||list.childNodes.length)return;
      for(let index=personal.length-1;index>=0;index--){
        const row=personal[index],line=document.createElement('div');
        line.className='inkRecord';
        const name=document.createElement('span');name.textContent=row.label+' · '+(row.role==='train'?'학습':'평가');
        const remove=document.createElement('button');remove.textContent='삭제';
        remove.onclick=()=>{
          if(!confirm('이 필기 한 건을 삭제할까요?'))return;
          if(profileSave(personal.filter((_,j)=>index!==j),row.role==='train'))recordPanel();
        };
        line.append(thumb(row.paths),name,remove);list.appendChild(line);
      }
    };
    $('entries').appendChild(details);
  }
  $('exportInk').disabled=$('wipeInk').disabled=!personal.length&&!profileFault;
  $('exportInk').onclick=exportInk;
  $('importInk').onclick=()=>$('importFile').click();
  $('importFile').onchange=e=>{importInk(e.target.files[0]);e.target.value='';};
  $('wipeInk').onclick=()=>{
    if(!confirm('저장한 필기와 개인 학습 결과를 모두 삭제할까요? 단어장은 남습니다.'))return;
    const oldFault=profileFault;profileFault=false;
    if(profileSave([])){practice=null;labStatus();recordPanel();}
    else profileFault=oldFault;
  };
}
$('teach').onclick=captureWord;
$('records').onclick=recordPanel;
$('stopPractice').onclick=()=>{practice=null;labStatus();};

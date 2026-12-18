// Only a deliberate save creates a label. Neither the live guess, the demo nor
// the practice prompt is allowed to bias the recognizer or add training data.
function hasHandwriting(){
  return ink.length>0&&!example&&!ink.some(s=>s.demo)&&ink.every(s=>s.p.length);
}
function countLabels(rows=personal){
  const train=rows.filter(q=>q.role==='train').length;
  return {train,test:rows.length-train};
}
const coach=wordCoach(coachPool,w=>dictMap.has(w));
let coachMode=getPref('coachMode','smart')==='mix'?'mix':'smart';
let suggestion=coach.draw(coachMode),initialPick=true;

function updateReview(signals){
  coach.refresh(signals);
  const n=coach.summary().reviews;
  if(initialPick&&!practice&&(!modal.open||$('coach')?.hidden)&&!hasHandwriting()&&coachMode==='smart'&&n){
    suggestion=coach.draw(coachMode,'',true);
  }
  initialPick=false;
  showPick();
}
function showPick(){
  for(const prefix of ['pick','panel']){
    if(!$(prefix+'Word'))continue;
    $(prefix+'Word').textContent=suggestion.word;
    $(prefix+'Reason').textContent='추천 · '+suggestion.reason;
  }
  if($('reviewCount')){
    const n=coach.summary().reviews;
    $('reviewCount').textContent=coachMode==='mix'?'사전에서 2~4글자 단어를 무작위로 뽑아요.':n?'최근 학습 필기에서 복습할 단어 '+n+'개를 찾았어요.':'겹받침과 복합 모음, 서로 헷갈리는 단어를 우선해요.';
  }
}
function anotherWord(avoid=''){
  initialPick=false;
  suggestion=coach.draw(coachMode,avoid);
  showPick();
}
function scrollToPad(){
  const focus=practice?$('practice'):$('sheet');
  if(focus.getBoundingClientRect().top<0)focus.scrollIntoView({block:'start'});
}
function beginPractice(word,continuous){
  if(pointer||practice)return;
  if(!/^[가-힣]{1,8}$/.test(word)||!dictMap.has(word)){
    if($('labError'))$('labError').textContent='사전에 있는 단어를 고르거나 직접 수정에서 먼저 추가하세요.';
    else{anotherWord();toast('다른 단어를 골랐어요.');}
    return;
  }
  if(profileFault||personal.length+(continuous?1:5)>INK_LIMIT){
    recordPanel();
    if(!profileFault)$('labError').textContent='저장할 자리가 부족해요. 내보내기로 백업한 뒤 기록을 정리해 주세요.';
    return;
  }
  if(hasHandwriting()&&!confirm('아직 저장하지 않은 필기를 지우고 연습을 시작할까요?'))return;
  initialPick=false;
  practice={word,step:0,continuous,reason:continuous?suggestion.reason:''};
  if(modal.open)modal.close();
  resetBoard();scrollToPad();
}
function advancePractice(skip){
  if(!practice?.continuous||pointer)return;
  if(skip&&hasHandwriting()&&!confirm('쓰던 필기를 저장하지 않고 다음 단어로 넘어갈까요?'))return;
  anotherWord(practice.word);
  practice.word=suggestion.word;practice.reason=suggestion.reason;
  if(!skip)practice.step++;
  resetBoard();scrollToPad();
}
function labStatus(){
  const n=countLabels(),live=hasHandwriting();
  $('teach').querySelector('span').textContent=practice?'정답 확인':live?'정답 등록':'내 글씨 학습';
  $('teach').disabled=!!pointer||!!(practice&&!live);
  $('records').disabled=$('syncBadge').disabled=!!pointer;
  $('recordCount').textContent=profileFault?'저장 형식 확인':trainingNow?'학습 중…':
    (n.train&&!useLearned?'꺼짐 · ':'')+'학습 '+n.train+' · 평가 '+n.test;
  $('volatileNote').hidden=!temporary;
  $('practice').hidden=!practice;
  $('recommendation').hidden=!!practice||!!(ink.length&&!example)||!!pointer;
  $('examples').parentElement.hidden=!!practice;
  if(practice){
    $('goalWord').textContent=practice.word;
    $('roundHint').textContent=practice.continuous?
      practice.reason+' · '+practice.step+'개 완료':
      (practice.step<3?'학습용':'평가 전용')+' · '+(practice.step+1)+'/5';
    $('skipWord').hidden=!practice.continuous;
    $('skipWord').disabled=$('stopPractice').disabled=!!pointer;
    $('placeholder').querySelector('strong').textContent='‘'+practice.word+'’ 따라 쓰기';
  }else $('placeholder').querySelector('strong').textContent=prefs.stylusOnly?'펜으로 한글 단어를 써 보세요':'한글 단어를 써 보세요';
}
function resetBoard(){
  cancel();ink=[];undos=[];redos=[];example='';base={...viewSize};viewport();tool(false);paint();schedule();
}
function profileSave(next,refit=true,refreshResult=true,fromSync=false){
  if(profileFault){alert('저장된 필기 형식을 먼저 확인하세요.');return false;}
  try{ next=checkedInk(next); }catch(e){alert(e.message);return false;}
  if(!temporary){
    try{
      if(localStorage.getItem(profileKey)!==profileSnapshot){
        alert('다른 창에서 기록이 바뀌었어요. 기존 기록을 덮어쓰지 않았습니다. 이 창을 새로 열고 다시 시도하세요.');return false;
      }
      const encoded=JSON.stringify(next);
      localStorage.setItem(profileKey,encoded);
      profileSnapshot=encoded;
    }catch{
      alert('저장 공간이 부족하거나 저장이 차단됐어요. 기존 기록을 내보낸 뒤 공간을 확보해 주세요.');return false;
    }
  }
  if(next.length<personal.length&&refit){
    coach.refresh([]);
    anotherWord();
  }
  personal=next;compareId++;lastComparison=null;
  if(!fromSync)githubInk.saved();
  if(refit){
    round++;cancel();trainingNow=next.some(r=>r.role==='train');
    sendReader(trainPacket());
    if(refreshResult&&ink.length&&prefs.auto)recognize();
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
  if(!hasHandwriting()){recordPanel('learn');return;}
  const paths=normalizeSample(ink.map(s=>s.p));
  const predicted=current;
  let cuts=[],oldLength=0;
  openBox('정답 확인',
    '<div class="labField"><label for="groundTruth">직접 쓴 단어</label><input id="groundTruth" autocomplete="off" maxlength="8" spellcheck="false" placeholder="한글 1~8글자"></div>'+
    '<p id="guessHint" class="labHint"></p><div id="partition"></div><div id="splitHelp" class="labHint"></div>'+
    '<div id="labError" role="alert"></div><div class="saveChoices"><button class="primary" id="saveTrain">학습에 저장</button><button id="saveTest">평가에만 저장</button></div>'+
    (githubInk.connected()?'<p class="labPrivacy">정답과 획 좌표를 비공개 GitHub 저장소에 동기화합니다. 평가 필기는 학습에 쓰지 않습니다.</p>':
      temporary?'<p class="storeAlert">이 창에서만 임시 보관합니다. 닫거나 새로고침하기 전에 내보내세요.</p>':
      '<p class="labPrivacy">정답과 획 좌표를 이 브라우저에 저장합니다. 평가 필기는 학습과 추천에서 제외합니다.</p>'));
  $('guessHint').textContent=practice?'칸마다 해당 글자가 맞는지 확인하세요.':(predicted?'현재 표시된 단어는 ‘'+predicted+'’입니다. ':'')+'정답을 직접 입력하세요.';
  const input=$('groundTruth');
  input.value=practice?.word||'';
  if(practice){
    input.readOnly=true;
    $('saveTrain').hidden=!practice.continuous&&practice.step>=3;
    $('saveTest').hidden=practice.continuous||practice.step<3;
    if(practice.continuous)$('saveTrain').textContent='학습에 저장하고 다음 단어';
  }
  function review(){
    const label=input.value.trim().normalize('NFC');
    const valid=/^[가-힣]{1,8}$/.test(label)&&label.length<=paths.length&&paths.length>=2;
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
    if(!modal.open||$('saveTrain').disabled)return;
    if(practice&&role!==(!practice.continuous&&practice.step>=3?'test':'train'))return;
    const label=input.value.trim().normalize('NFC');
    const row={role,label,paths,cuts};
    if(personal.some(r=>inkKey(r)===inkKey(row))){$('labError').textContent='이미 기록한 필기예요. 새로 써 주세요.';return;}
    if(!profileSave([...personal,row],role==='train',false))return;
    if(role==='train'&&!useLearned){useLearned=true;setPref('enabled',true);}
    modal.close();
    if(practice?.continuous){
      if(personal.length>=INK_LIMIT){
        practice=null;resetBoard();recordPanel();
      }else{
        advancePractice(false);
        toast(temporary?'임시 보관했어요. 닫기 전에 내보내세요.':'‘'+label+'’ 저장 완료');
      }
      return;
    }
    const finished=practice&&++practice.step===5;
    if(finished){practice=null;anotherWord(label);}
    resetBoard();
    if(finished){recordPanel();compare();return;}
    if(practice&&practice.step===3)toast('이제 두 번 새로 써서 평가합니다.');
    else toast(temporary?'임시 보관했어요. 닫기 전에 내보내세요.':role==='train'?'학습 기록에 저장했어요.':'평가 기록에만 저장했어요.');
    scrollToPad();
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
  const value=profileFault?profileSnapshot:JSON.stringify({format:INK_FORMAT,records:personal});
  const blob=new Blob([value],{type:'application/json'});
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='Hangeulit_MyInk.json';
  document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),15000);
  if($('backupHint'))$('backupHint').textContent='브라우저 다운로드 목록에서 Hangeulit_MyInk.json 파일이 저장됐는지 확인하세요.';
}
async function importInk(file){
  if(!file)return;
  try{
    if(file.size>12000000)throw Error('12MB 이하의 필기 파일만 불러올 수 있어요.');
    const data=JSON.parse(await file.text());
    if(data?.format!==INK_FORMAT)throw Error('한글잇 필기 백업을 선택하세요.');
    const fresh=checkedInk(data.records),exists=new Set(personal.map(inkKey));
    const add=fresh.filter(r=>!exists.has(inkKey(r)));
    if(!add.length){alert('새로 추가할 기록이 없습니다.');return;}
    if(!confirm('현재 필기에 기록 '+add.length+'개를 추가할까요? 같은 필기는 건너뜁니다.'))return;
    if(profileSave([...personal,...add])){initialPick=true;recordPanel();}
  }catch(e){alert(e instanceof SyntaxError?'JSON 파일 형식이 맞지 않습니다.':e.message);}
}
function recordPanel(view='manage'){
  if(pointer)return;
  const n=countLabels();
  const storeMsg=temporary?'임시 보관 · 창을 닫으면 사라져요':'이 브라우저에 저장 · '+personal.length+' / '+INK_LIMIT+'개';
  openBox('내 글씨 학습',
    '<div class="labCounters"><div>학습용<strong>'+n.train+'개</strong></div><div>평가 전용<strong>'+n.test+'개</strong></div></div>'+
    '<div id="storeLocation" class="'+(temporary?'storeAlert':'')+'">'+storeMsg+'</div>'+
    '<div id="labNav" role="group" aria-label="학습실 메뉴"><button id="openCoach" aria-controls="coach">연습 시작</button><button id="openManage" aria-controls="manage">기록 · 백업</button></div>'+
    '<div id="labError" role="alert"></div>'+
    '<section id="coach">'+
      '<div class="focusHeader"><h3>랜덤 연습</h3><select id="coachMode" aria-label="추천 기준"><option value="smart">어려운 단어 우선</option><option value="mix">골고루 무작위</option></select></div>'+
      '<div class="wordPick"><div class="pickText" aria-live="polite"><small id="panelReason"></small><strong id="panelWord"></strong></div>'+
        '<button class="changePick" aria-label="다른 단어 추천" id="shufflePanel">'+icon('shuffle')+'</button>'+
        '<button class="primary" id="beginRandom">연속 연습</button></div>'+
      '<p class="labHint"><span id="reviewCount"></span> 정답을 확인해 저장하면 다음 단어가 나와요.</p>'+
      '<div class="focusHeader"><h3><label for="coachWord">직접 입력</label></h3><button id="copyPrompt">추천 단어 사용</button></div>'+
      '<div class="coachRow"><input id="coachWord" aria-label="연습할 단어" placeholder="예) 기립" maxlength="8" autocomplete="off" spellcheck="false"><button id="beginCoach" class="primary">5회 연습 시작</button></div>'+
      '<p class="labHint">같은 단어를 세 번 학습한 뒤, 새로 쓴 두 번으로 개인화 전후를 비교해요.</p>'+
    '</section>'+
    '<div id="manage">'+
    '<button id="syncHub">'+icon('sync')+'<span><strong>GitHub 동기화</strong><small id="cloudNotice"></small></span><b aria-hidden="true">›</b></button>'+
    '<section class="labBackup"><h3>필기 백업</h3>'+
      '<p class="labPrivacy">'+(temporary?'닫거나 새로고침하기 전에 내보내세요. ':'브라우저나 파일 경로를 바꾸기 전에 내보내세요. ')+
      '백업에는 정답과 필기 좌표가 포함돼요.</p>'+
      '<div class="backup"><button id="exportInk">내보내기</button><button id="importInk">불러오기</button><button id="wipeInk">전체 삭제</button></div>'+
      '<div id="backupHint" role="status"></div><input type="file" id="importFile" accept=".json,application/json" hidden></section>'+
    '<label class="pref switchLabel">개인 학습 적용<input id="adaptToggle" type="checkbox" role="switch"><span class="toggle"></span></label>'+
    '<button id="compareNow" class="primary wide">기본 모델과 비교</button><div id="comparison" aria-live="polite"></div>'+
    '<div id="entries"></div></div>');
  function switchPanel(learn){
    $('coach').hidden=!learn;$('manage').hidden=learn;
    $('openCoach').setAttribute('aria-pressed',String(learn));
    $('openManage').setAttribute('aria-pressed',String(!learn));
    if(!profileFault&&personal.length<INK_LIMIT)$('labError').textContent='';
  }
  $('labNav').hidden=!!practice;
  $('openCoach').onclick=()=>switchPanel(true);
  $('openManage').onclick=()=>switchPanel(false);
  switchPanel(view==='learn'&&!practice&&!profileFault&&personal.length<INK_LIMIT);
  $('coachMode').value=coachMode;
  $('coachMode').onchange=e=>{
    coachMode=e.target.value;setPref('coachMode',coachMode);anotherWord();
  };
  $('shufflePanel').onclick=()=>anotherWord();
  $('beginRandom').onclick=()=>beginPractice(suggestion.word,true);
  $('copyPrompt').onclick=()=>{$('coachWord').value=suggestion.word;$('labError').textContent='';};
  $('beginCoach').onclick=()=>beginPractice($('coachWord').value.trim().normalize('NFC'),false);
  $('coachWord').onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing&&e.keyCode!==229)$('beginCoach').click();};
  showPick();
  if(personal.length>=INK_LIMIT)$('labError').textContent='저장 한도에 도달했어요. 내보내기로 백업한 뒤 필요 없는 필기를 정리하세요.';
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
        remove.onclick=()=>githubInk.remove([row],false);
        line.append(thumb(row.paths),name,remove);list.appendChild(line);
      }
    };
    $('entries').appendChild(details);
  }
  $('exportInk').disabled=$('wipeInk').disabled=!personal.length&&!profileFault;
  $('syncHub').onclick=githubInk.panel;githubInk.update();
  $('exportInk').onclick=exportInk;
  $('importInk').onclick=()=>$('importFile').click();
  $('importFile').onchange=e=>{importInk(e.target.files[0]);e.target.value='';};
  $('wipeInk').onclick=()=>githubInk.remove(personal,true);
}
$('teach').onclick=captureWord;
$('records').onclick=()=>recordPanel();
$('stopPractice').onclick=()=>{
  if(pointer)return;
  const word=practice?.word;
  practice=null;anotherWord(word);labStatus();
};
$('skipWord').onclick=()=>advancePractice(true);
$('randomStart').onclick=()=>beginPractice(suggestion.word,true);
$('reshuffle').onclick=()=>anotherWord();
showPick();

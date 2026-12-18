// Credentials are session-only unless the owner explicitly chooses this device.
// The optional IndexedDB key is non-exportable. Same-origin scripts still have
// access to this browser profile; never enable remembering on shared devices.
const githubInk=(()=>{
  let link=null,busy=false,connecting=false,paused=false,timer,dirty=false,last=0;
  let serial=0,notice='이 브라우저에서만 사용 중',status='off',busyDelete=false;
  const vaultName='haninkLab.sync.v1';
  const canConnect=()=>window.isSecureContext&&!!globalThis.crypto?.subtle&&
    (['file:','https:'].includes(location.protocol)||['localhost','127.0.0.1','[::1]'].includes(location.hostname));
  const remembered=()=>getPref('rememberInkSync',false)===true;
  function vault(action,secret){
    return new Promise((resolve,reject)=>{
      const opening=indexedDB.open(vaultName,1);
      opening.onupgradeneeded=()=>opening.result.createObjectStore('device');
      opening.onerror=opening.onblocked=()=>reject(Error());
      opening.onsuccess=()=>{
        const db=opening.result;
        try{
          const tx=db.transaction('device',action==='read'?'readonly':'readwrite');
          const entries=tx.objectStore('device');
          const r=action==='read'?entries.get('account'):action==='write'?entries.put(secret,'account'):entries.clear();
          tx.oncomplete=()=>{db.close();resolve(r.result);};
          tx.onabort=tx.onerror=()=>{db.close();reject(Error());};
        }catch{db.close();reject(Error());}
      };
    });
  }
  async function remember(token,pin){
    const key=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
    const iv=crypto.getRandomValues(new Uint8Array(12));
    const data=new TextEncoder().encode(JSON.stringify({token,pin}));
    const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,data);
    await vault('write',{key,iv,cipher});
    if(!setPref('rememberInkSync',true)){
      await vault('clear');throw Error();
    }
  }
  function update(){
    const dot=$('syncBadge');
    dot.dataset.state=status;dot.title='GitHub · '+notice;
    dot.setAttribute('aria-label','GitHub 동기화 · '+notice);
    for(const el of [$('cloudNotice'),$('syncNotice')])if(el){
      el.textContent=notice;
      el.dataset.state=status;
    }
    if($('syncCount'))$('syncCount').textContent='이 브라우저의 필기 '+personal.length+'건';
    if($('pushNow'))$('pushNow').disabled=busy||connecting;
    if($('connectGit'))$('connectGit').disabled=connecting||!canConnect()||profileFault;
  }
  function say(kind,message){status=kind;notice=message;update();}
  function friendly(error){
    return error instanceof SyncFault?error.message:'연결을 마치지 못했어요. 브라우저와 네트워크를 확인하세요.';
  }
  function queue(delay=2200){
    if(!link||paused)return;
    clearTimeout(timer);timer=setTimeout(run,delay);
  }
  function saved(){
    if(!link)return;
    dirty=true;
    if(!paused){say('pending','기기에 저장됨 · 동기화 대기');queue();}
  }
  function currentStorage(){
    return !profileFault&&(temporary||localStorage.getItem(profileKey)===profileSnapshot);
  }
  async function run(){
    if(!link||paused||busy||busyDelete)return;
    clearTimeout(timer);
    if(navigator.onLine===false){say('pending','오프라인 · 연결되면 자동 재시도');return;}
    if(pointer||modal.open&&$('groundTruth')){queue(3000);return;}
    const active=link,rows=personal,pending=active.deleted;
    busy=true;dirty=false;
    say('busy','비공개 저장소와 동기화 중…');
    try{
      syncDemand(currentStorage(),'저장된 필기가 다른 창에서 바뀌었습니다. 다시 열어 주세요.');
      if(!active.verified){
        const pin=await active.client.identify(active.pin);
        if(link!==active)return;
        active.pin=pin;active.verified=true;
      }
      const current=()=>link===active&&personal===rows&&active.deleted===pending&&currentStorage();
      const merged=await exchangeInk(active.client,rows,pending,current);
      if(link!==active)return;
      if(!merged||!current()||busyDelete||pointer||modal.open&&$('groundTruth')){
        dirty=true;return;
      }
      if(JSON.stringify(merged)!==JSON.stringify(rows)){
        const trained=items=>JSON.stringify(items.filter(item=>item.role==='train'));
        const changed=trained(merged)!==trained(rows);
        if(!profileSave(merged,changed,true,true))throw new SyncFault('기기 저장을 완료하지 못했습니다. 공간을 확인하세요.');
        if(modal.open&&$('manage')&&!$('manage').hidden)recordPanel();
      }
      if(pending.length){
        active.deleted=[];
        if(!temporary)setPref(active.queue,[]);
      }
      active.failures=0;last=Date.now();
      say('ok',new Date(last).toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit'})+' · '+merged.length+'건 동기화 완료');
    }catch(err){
      if(link===active){
        paused=!(err instanceof SyncFault&&([-1,409,422].includes(err.code)||err.code>=500));
        if(!paused)active.failures++;
        say('error',friendly(err));
      }
    }finally{
      if(link===active){
        busy=false;update();
        if(!paused&&active.failures)queue(Math.min(300000,15000*2**Math.min(5,active.failures-1)));
        else if(dirty&&!paused)queue();
      }
    }
  }
  function activate(client,pin,verified,persistent){
    const queueKey='syncRemoved.'+pin.repoId;
    const deleted=getPref(queueKey,[]);
    syncDemand(Array.isArray(deleted)&&deleted.length<=20000&&deleted.every(v=>typeof v==='string'&&SYNC_ID.test(v)),
      '이 기기의 삭제 대기 목록을 확인하세요.');
    link={client,pin,verified,persistent,queue:queueKey,deleted,failures:0};
    last=0;paused=false;dirty=true;
    say('pending','동기화 대기 중');queue(10);
  }
  async function connect(){
    if(connecting||link||!canConnect()||profileFault)return;
    const input=$('inkSecret'),persist=$('keepLink').checked;
    const token=input.value.trim();input.value='';
    if(!/^github_pat_[A-Za-z0-9_]{20,}$/.test(token)){
      say('error','이 저장소에만 권한이 있는 Fine-grained 토큰을 입력하세요.');return;
    }
    const id=++serial;
    const client=gitInkClient(token);
    connecting=true;say('busy','계정과 비공개 설정 확인 중…');
    try{
      const pin=await client.identify();
      if(id!==serial||!modal.open||input!==$('inkSecret')){client.close();say('off','연결을 취소했습니다.');return;}
      if(!confirm(pin.owner+'/'+INK_REMOTE_NAME+' 비공개 저장소에 이 기기의 학습·평가 필기 '+personal.length+'건을 합치고 이후 변경을 자동으로 동기화할까요? Git 이력에 이전 내용이 남습니다.')){
        client.close();say('off','연결을 취소했습니다.');return;
      }
      let persisted=false;
      if(persist){
        try{await remember(token,pin);persisted=true;}
        catch{alert('브라우저가 연결 정보 보관을 허용하지 않았어요. 이 창에서만 연결합니다.');}
      }
      activate(client,pin,true,persisted);
      if(modal.open&&$('inkSecret'))panel();
    }catch(err){client.close();say('error',friendly(err));}
    finally{connecting=false;update();}
  }
  async function restore(){
    update();
    if(!remembered())return;
    if(!canConnect()){say('error','기기의 HTML 원본 또는 HTTPS 주소로 여세요.');return;}
    connecting=true;say('busy','이 기기의 GitHub 연결 확인 중…');
    try{
      const {key,iv,cipher}=await vault('read');
      const data=await crypto.subtle.decrypt({name:'AES-GCM',iv},key,cipher);
      const {token,pin}=JSON.parse(new TextDecoder().decode(data));
      activate(gitInkClient(token),pin,false,true);
      if(modal.open&&$('inkSecret'))panel();
    }catch{say('error','이 기기에서 기억한 연결을 해제한 뒤 다시 연결하세요.');}
    finally{connecting=false;update();}
  }
  function stop(){
    ++serial;clearTimeout(timer);link?.client.close();
    link=null;busy=false;dirty=false;paused=false;connecting=false;
    say('off','이 브라우저에서만 사용 중');
  }
  async function disconnect(){
    if(!confirm('이 브라우저에서 자동 동기화를 중단할까요? 필기는 기기와 GitHub 양쪽에 남습니다.'))return;
    const remove=remembered()||link?.persistent;
    stop();
    if(remove){
      setPref('rememberInkSync',false);
      try{await vault('clear');}
      catch{say('error','연결 정보 삭제를 확인하지 못했어요. GitHub에서 해당 토큰을 취소하세요.');}
    }
    if(modal.open)panel();
  }
  async function remove(rows,all){
    if(busyDelete||!rows.length&&!profileFault)return;
    const prompt=all?'이 기기에서 등록된 필기 전체와 개인 학습 결과를 삭제할까요?':'선택한 필기 한 건을 삭제할까요?';
    if(!confirm(prompt+(link?' 이 기록은 GitHub와 연결된 기기에서도 삭제되며 과거 커밋에는 남습니다.':' GitHub의 기존 백업은 유지됩니다.')))return;
    const active=link,before=personal;
    busyDelete=true;
    try{
      let pending;
      if(active){
        const ids=await Promise.all(rows.map(inkDigest));
        if(active!==link||before!==personal||!currentStorage())throw Error();
        pending=[...new Set([...active.deleted,...ids])];
        if(!temporary&&!setPref(active.queue,pending))throw Error();
      }
      const next=all?[]:before.filter(r=>!rows.includes(r));
      const oldFault=profileFault;if(all)profileFault=false;
      if(!profileSave(next,all||rows.some(r=>r.role==='train'))){
        profileFault=oldFault;
        if(active&&!temporary)setPref(active.queue,active.deleted);
        return;
      }
      if(active)active.deleted=pending;
      if(all){practice=null;labStatus();}
      recordPanel();
    }catch{alert('기록이 변경되었거나 저장이 불가능해요. 삭제를 완료하지 않았습니다.');}
    finally{busyDelete=false;if(dirty)queue();}
  }
  function panel(){
    if(pointer)return;
    const connected=!!link;
    const info=connected?
      '<div class="cloudTarget"><span>비공개 저장소</span><strong id="targetName"></strong><code>'+INK_REMOTE_PATH+'</code></div>'+
      '<p class="labHint">'+(link.persistent?'이 기기에서 자동으로 다시 연결합니다.':'이 창을 닫으면 연결이 해제됩니다.')+' 저장한 뒤와 화면으로 돌아올 때 동기화하고, 앱을 보는 동안 15초마다 확인해요.</p>'+
      '<button class="primary wide" id="pushNow">지금 동기화</button>':
      '<p class="labHint">이 기기에서 저장한 학습·평가 필기를 내 GitHub 비공개 저장소와 합칩니다. 기본 모델과 단어장은 그대로 유지돼요.</p>'+
      '<ol class="cloudSteps"><li>내 비공개 저장소 <b>Hangeulit-MyInk</b>의 main에 필기 파일이 있으면 다음 단계로 가세요. <a href="https://github.com/harok7054-gif/Hangeulit#github-sync" target="_blank" rel="noopener noreferrer">처음 준비하는 방법 ↗</a></li>'+
      '<li><a href="https://github.com/settings/personal-access-tokens/new?name=Hangeulit%20MyInk&amp;contents=write" target="_blank" rel="noopener noreferrer">GitHub에서 토큰 만들기 ↗</a><br>Only select repositories에서 이 저장소 하나만 선택하고 Contents를 Read and write로 설정하세요.</li></ol>'+
      '<div class="labField"><label for="inkSecret">Fine-grained 토큰</label><input type="password" id="inkSecret" autocapitalize="none" spellcheck="false" autocomplete="off" placeholder="이 기기에서 직접 입력"></div>'+
      '<label class="keepLink"><input type="checkbox" id="keepLink">이 기기에서 연결 기억</label>'+
      '<p class="labHint">선택하면 이 브라우저에 암호화한 토큰과 키를 보관합니다. 본인만 사용하는 기기에서 선택하세요.</p>'+
      '<button class="primary wide" id="connectGit">연결하고 동기화</button>';
    openBox('GitHub 동기화',
      '<div class="syncSummary"><strong id="syncCount"></strong><span id="syncNotice" role="status"></span></div>'+
      info+((connected||remembered())?'<button class="wide" id="disconnectGit">연결 해제</button>':'')+
      '<p class="labPrivacy">JSON에는 정답과 획 좌표가 포함됩니다. 연결 중 삭제한 필기는 다른 기기에서도 삭제됩니다. 이전 버전은 비공개 Git 기록에 남습니다.</p>'+
      '<button class="lightBtn" id="backInk">‹ 기록 · 백업</button>');
    if(connected){
      $('targetName').textContent=link.pin.owner+'/'+INK_REMOTE_NAME;
      $('pushNow').onclick=()=>{paused=false;run();};
    }else{
      $('connectGit').onclick=connect;
      $('keepLink').disabled=temporary||!('indexedDB' in window);
      if(!canConnect()){
        $('inkSecret').disabled=true;$('keepLink').disabled=true;
        say('error','동기화는 보안 연결에서만 가능합니다. 기기의 HTML 원본이나 HTTPS 주소로 여세요.');
      }else if(profileFault)say('error','읽을 수 없는 기기 필기 기록을 먼저 확인하세요.');
    }
    if($('disconnectGit'))$('disconnectGit').onclick=disconnect;
    $('backInk').onclick=()=>recordPanel();
    update();
  }
  function wake(){
    if(link&&!paused&&!document.hidden&&(dirty||Date.now()-last>5000))queue(300);
  }
  modal.addEventListener('close',()=>{if($('inkSecret'))$('inkSecret').value='';});
  $('syncBadge').onclick=panel;
  window.addEventListener('online',wake);
  window.addEventListener('focus',wake);
  document.addEventListener('visibilitychange',wake);
  window.addEventListener('storage',e=>{
    if(link?.persistent&&(e.key===null||e.key==='haninkLab.rememberInkSync'&&e.newValue!=='true')){
      stop();if(modal.open&&$('pushNow'))panel();
    }
  });
  setInterval(()=>{if(link&&!link.failures&&!paused&&!document.hidden&&!busy)queue(20);},15000);
  return {saved,panel,update,restore,remove,connected:()=>!!link};
})();

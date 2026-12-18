// The account is selected by the user's token. No login, URL, credentials or
// branch are read from imported handwriting or from the page's query string.
const INK_REMOTE_NAME='Hangeulit-MyInk';
const INK_REMOTE_PATH='Hangeulit_MyInk.json';
const MAX_INK_BYTES=12000000;
const SYNC_ID=/^[0-9a-f]{64}$/;
class SyncFault extends Error {
  constructor(message,code=0){super(message);this.code=code;}
}
function syncDemand(condition,message){
  if(!condition)throw new SyncFault(message);
}
async function inkDigest(row){
  const raw=new TextEncoder().encode(inkKey(row));
  const digest=await crypto.subtle.digest('SHA-256',raw);
  return [...new Uint8Array(digest)].map(n=>n.toString(16).padStart(2,'0')).join('');
}
function encodeBackup(value){
  const bytes=new TextEncoder().encode(JSON.stringify(value)+'\n');
  syncDemand(bytes.length<=MAX_INK_BYTES,'백업 파일이 너무 큽니다. 먼저 로컬로 내보내세요.');
  const blocks=[];
  for(let i=0;i<bytes.length;i+=16384)blocks.push(String.fromCharCode(...bytes.subarray(i,i+16384)));
  return btoa(blocks.join(''));
}
function decodeBackup(base64){
  try{
    if(typeof base64!=='string'||!base64.length||base64.length>MAX_INK_BYTES*1.5)throw Error();
    const str=atob(base64);
    if(str.length>MAX_INK_BYTES)throw Error();
    const bytes=new Uint8Array(str.length);
    for(let i=0;i<str.length;i++)bytes[i]=str.charCodeAt(i);
    return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
  }catch{throw new SyncFault('GitHub 필기 파일을 읽을 수 없어요. 원본을 확인하세요.');}
}
function syncDoc(data){
  syncDemand(data&&data.format===INK_FORMAT&&Array.isArray(data.records)&&
    Object.keys(data).every(k=>['format','records','removed'].includes(k)),
    'GitHub 필기 형식이 달라 동기화를 멈췄어요. 파일을 확인하세요.');
  const removed=data.removed===undefined?[]:data.removed;
  syncDemand(Array.isArray(removed)&&removed.length<=20000&&removed.every(id=>typeof id==='string'&&SYNC_ID.test(id)),
    '삭제 기록을 확인하세요. 원본을 유지했습니다.');
  try{return {format:INK_FORMAT,records:checkedInk(data.records),removed};}
  catch{throw new SyncFault('GitHub의 필기 형식이나 개수를 확인하세요. 원본을 유지했습니다.');}
}
// Stable order is significant. Appending only missing local rows avoids commits
// on every check and keeps the same training order on all clients.
async function mergeBackup(remote,local,deleted=[]){
  const cloud=syncDoc(remote),rows=checkedInk(local);
  const removed=new Set([...cloud.removed,...deleted]);
  syncDemand(removed.size<=20000&&[...removed].every(k=>typeof k==='string'&&SYNC_ID.test(k)),'삭제 기록을 확인하세요.');
  const all=cloud.records.concat(rows),ids=await Promise.all(all.map(inkDigest)),keep=new Map();
  for(const [i,row] of all.entries()){
    const id=ids[i];
    if(removed.has(id))continue;
    const old=keep.get(id);
    if(old){
      syncDemand(old.role===row.role&&old.label===row.label&&String(old.cuts)===String(row.cuts),
        '같은 필기의 정답·경계 또는 학습/평가 구분이 달라요. 연결을 해제한 뒤 로컬 중복 기록을 확인하세요.');
    }else keep.set(id,row);
  }
  syncDemand(keep.size<=INK_LIMIT,'합치면 '+INK_LIMIT+'건을 넘어요. 양쪽 원본을 유지했습니다. 내보내기로 백업하고 기록을 정리하세요.');
  const value={format:INK_FORMAT,records:[...keep.values()],removed:[...removed]};
  return {value,upload:JSON.stringify(value)!==JSON.stringify(cloud),
    apply:JSON.stringify(value.records)!==JSON.stringify(rows)};
}
function gitInkClient(token,transport=globalThis.fetch.bind(globalThis)){
  let controller=null,closed=false,owner='',uid=0,repoId=0,previous=null;
  const base=()=>'/repos/'+owner+'/'+INK_REMOTE_NAME;
  const file=()=>base()+'/contents/'+INK_REMOTE_PATH;
  const errors={
    401:'토큰이 만료되었거나 유효하지 않아요. 연결을 해제한 뒤 새 토큰으로 연결하세요.',
    403:'Contents 읽기·쓰기 권한 또는 GitHub 요청 한도를 확인하세요.',
    404:'비공개 Hangeulit-MyInk 저장소와 토큰의 저장소 선택을 확인하세요.',
    409:'다른 기기가 먼저 저장했어요. 다시 동기화해 주세요.',
    422:'브랜치나 파일 버전이 달라졌어요. 다시 동기화해 주세요.',
    429:'GitHub 요청 한도에 도달했어요. 잠시 후 다시 시도하세요.'
  };
  async function request(path,body,conditional=false){
    syncDemand(!closed,'연결이 해제되었습니다.');
    const abort=new AbortController();controller=abort;
    const timer=setTimeout(()=>abort.abort(),25000);
    try{
      const accept=path.includes('/contents/')&&!body?'application/vnd.github.object+json':'application/vnd.github+json';
      const headers={Accept:accept,Authorization:'Bearer '+token};
      if(body)headers['Content-Type']='application/json';
      if(conditional&&previous?.etag)headers['If-None-Match']=previous.etag;
      const response=await transport('https://api.github.com'+path,{
        method:body?'PUT':'GET',headers,body:body?JSON.stringify(body):undefined,
        signal:abort.signal,credentials:'omit',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer'
      });
      if(conditional&&response.status===304&&previous?.etag)return {unchanged:true};
      if(response.status===404&&path.includes('/contents/'))throw new SyncFault(
        'main의 '+INK_REMOTE_PATH+' 파일과 Contents 권한을 확인하세요. 기존 백업이 있다면 복원해 주세요.',404);
      if(!response.ok)throw new SyncFault(errors[response.status]||'GitHub 요청을 완료하지 못했어요.',response.status);
      if(conditional)return {data:await response.json(),etag:response.headers?.get('etag')};
      return await response.json();
    }catch(error){
      if(error instanceof SyncFault)throw error;
      throw new SyncFault('네트워크를 확인하세요. 기기의 필기는 유지됩니다.',-1);
    }finally{clearTimeout(timer);if(controller===abort)controller=null;}
  }
  async function verify(){
    const repo=await request(base());
    syncDemand(repo.private===true&&repo.visibility==='private'&&!repo.fork&&!repo.archived&&
      repo.owner?.id===uid&&repo.owner?.type==='User'&&repo.full_name===owner+'/'+INK_REMOTE_NAME&&
      Number.isSafeInteger(repo.id)&&repo.id>0&&(!repoId||repo.id===repoId),
      '본인 소유의 동일한 비공개 저장소인지 확인하지 못했어요. 전송을 중단했습니다.');
    syncDemand(repo.default_branch==='main','필기 저장소의 기본 브랜치를 main으로 설정해 주세요.');
    repoId=repo.id;
  }
  async function identify(pin){
    const user=await request('/user');
    syncDemand(typeof user.login==='string'&&/^[a-z\d-]{1,39}$/i.test(user.login)&&
      Number.isSafeInteger(user.id)&&user.id>0,'GitHub 계정을 확인할 수 없어요.');
    owner=user.login;uid=user.id;
    if(pin){
      syncDemand(pin.uid===uid&&pin.owner===owner&&Number.isSafeInteger(pin.repoId)&&pin.repoId>0,
        '연결한 계정 정보가 달라졌습니다. 다시 연결해 주세요.');
      repoId=pin.repoId;
    }
    await verify();
    return {owner,uid,repoId};
  }
  async function read(){
    syncDemand(!!repoId,'GitHub 계정을 먼저 연결하세요.');
    await verify();
    const response=await request(file()+'?ref=main',null,true);
    if(response.unchanged)return previous.doc;
    const data=response.data;
    syncDemand(data.type==='file'&&data.path===INK_REMOTE_PATH&&/^[a-f0-9]{40}$/.test(data.sha)&&
      Number.isSafeInteger(data.size)&&data.size<=MAX_INK_BYTES,'백업 파일 크기 또는 경로를 확인하세요.');
    // For a large Contents response GitHub can omit the inline base64.
    const source=data.encoding==='base64'&&data.content?data:await request(base()+'/git/blobs/'+data.sha);
    syncDemand(source.sha===data.sha&&source.encoding==='base64','GitHub의 파일 버전을 확인하세요.');
    const doc={sha:data.sha,value:decodeBackup(source.content)};
    previous={etag:response.etag,doc};
    return doc;
  }
  async function write(sha,doc){
    syncDemand(!!repoId&&/^[a-f0-9]{40}$/.test(sha),'필기 파일 버전을 먼저 읽어 주세요.');
    const content=encodeBackup(syncDoc(doc));
    await verify();
    previous=null;
    const data=await request(file(),{message:'Sync handwriting',branch:'main',sha,content});
    syncDemand(data.content?.path===INK_REMOTE_PATH&&/^[a-f0-9]{40}$/.test(data.content.sha),
      '저장 결과를 다시 확인해 주세요.');
  }
  return {identify,read,write,close(){closed=true;controller?.abort();token='';previous=null;}};
}
// A revision change between the initial GET and PUT requires a fresh merge.
// Never replace a file unconditionally, including after a network failure.
async function exchangeInk(client,local,deletes,stillCurrent,pause=()=>new Promise(f=>setTimeout(f,1400))){
  for(let attempt=0;attempt<3;attempt++){
    if(!stillCurrent())return null;
    const doc=await client.read();
    const merged=await mergeBackup(doc.value,local,deletes);
    if(!stillCurrent())return null;
    if(merged.upload){
      try{await client.write(doc.sha,merged.value);}
      catch(err){
        if((err.code===409||err.code===422)&&attempt<2){await pause();continue;}
        throw err;
      }
    }
    return stillCurrent()?merged.value.records:null;
  }
}

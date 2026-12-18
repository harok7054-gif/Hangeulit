// Disposable in-process GitHub API simulation. No network or personal data.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const rd=file=>fs.readFileSync(path.resolve(__dirname,'../web',file),'utf8');
const crypto=require('node:crypto').webcrypto;
const bundle=['engine.js','adapt.js','sync.js'].map(rd).join('\n');
const {gitInkClient,encodeBackup,decodeBackup,mergeBackup,inkDigest,exchangeInk}=new Function('crypto',bundle+
  '\nreturn {gitInkClient,encodeBackup,decodeBackup,mergeBackup,inkDigest,exchangeInk}')(crypto);
function sample(i,label='기립',role='train'){
  return {label,role,cuts:[1],paths:[[[0,0],[i,300],[0,911]],[[900,1000],[900,1]]]};
}
const a=sample(110),b=sample(209,'황제','test'),c=sample(545,'교착'),d=sample(612,'고착');
const doc=(records=[],removed=[])=>({format:'hangeulit.ink.v1',records,removed});
const token='test-only';
const owner={id:123,login:'TestUser',type:'User'};
const repo='Hangeulit-MyInk',file='Hangeulit_MyInk.json';
function server(){
  let state={calls:[],writes:0,version:1,record:doc(),conflict:false,large:false,skipped:0,
    meta:{id:12,owner,full_name:owner.login+'/'+repo,private:true,visibility:'private',default_branch:'main'}};
  const version=()=>String(state.version).padStart(40,'0');
  state.api=async(url,opt)=>{
    const result=(status,obj={})=>({ok:status>=200&&status<300,status,json:async()=>structuredClone(obj)});
    assert.equal(new URL(url).origin,'https://api.github.com');
    assert.equal(opt.headers.Authorization,'Bearer '+token);assert.equal(opt.redirect,'error');
    assert.ok(!url.includes(token));assert.equal(opt.credentials,'omit');
    const u=new URL(url),base='/repos/'+owner.login+'/'+repo;
    state.calls.push([opt.method,u.pathname]);
    if(state.denied)return result(state.denied);
    if(u.pathname==='/user')return result(200,owner);
    if(u.pathname===base)return result(200,state.meta);
    if(u.pathname===base+'/git/blobs/'+version()){
      return result(200,{content:encodeBackup(state.record),sha:version(),encoding:'base64'});
    }
    if(u.pathname!==base+'/contents/'+file) throw Error('unexpected path');
    if(opt.method==='GET'){
      assert.equal(u.search,'?ref=main');
      if(opt.headers['If-None-Match']===version()&&!state.large){state.skipped++;return result(304);}
      const val=state.large?'':encodeBackup(state.record);
      const info={encoding:state.large?'none':'base64',type:'file',path:file,sha:version(),size:state.large?1100000:val.length,content:val};
      if(state.becamePublic){state.meta.private=false;state.meta.visibility='public';}
      return {...result(200,info),headers:{get:()=>version()}};
    }
    assert.equal(opt.method,'PUT');
    const body=JSON.parse(opt.body);assert.equal(body.branch,'main');assert.equal(body.sha,version());
    assert.ok(!opt.body.includes(token));
    if(state.conflict){state.record.records.push(d);state.conflict=false;state.version++;return result(409);}
    state.record=decodeBackup(body.content);state.version++;state.writes++;
    return result(200,{content:{path:file,sha:version()}});
  };
  state.client=()=>gitInkClient(token,state.api);
  return state;
}
const exchange=(client,rows,deleted=[])=>exchangeInk(client,rows,deleted,()=>true,async()=>{});
async function run(){
  assert.deepEqual(decodeBackup(encodeBackup(doc([a,b]))),doc([a,b]));
  const s=server(),app=s.client(),pin=await app.identify();
  assert.deepEqual(pin,{uid:owner.id,owner:owner.login,repoId:s.meta.id});
  assert.deepEqual(await exchange(app,[a,b]),[a,b]);
  assert.equal(s.writes,1);
  const tablet=s.client();await tablet.identify(pin);
  assert.deepEqual(await exchange(tablet,[]),[a,b]);
  assert.deepEqual(await exchange(tablet,[a,b]),[a,b]);
  assert.equal(s.skipped,1);
  assert.equal(s.writes,1); // read-only restore
  s.conflict=true;
  assert.deepEqual(await exchange(tablet,[c,b]),[a,b,d,c]);
  assert.equal(s.writes,2);
  assert.deepEqual(await exchange(app,[a,b]),[a,b,d,c]);assert.equal(s.writes,2);
  const removed=await inkDigest(a);
  assert.deepEqual(await exchange(app,[b,d,c],[removed]),[b,d,c]);
  assert.deepEqual(await exchange(tablet,[a,b,d,c]),[b,d,c]);
  assert.deepEqual(s.record,doc([b,d,c],[removed]));
  assert.equal(s.writes,3);
  s.large=true;
  assert.deepEqual(await exchange(tablet,[c,b]),[b,d,c]);
  assert.ok(s.calls.some(([,p])=>p.includes('/git/blobs/')));
  await assert.rejects(exchange(app,[{...b,role:'train'}]),/학습\/평가/);
  await assert.rejects(exchange(app,[{...c,label:'교차'}]),/같은 필기/);
  await assert.rejects(mergeBackup(doc([a]),Array.from({length:200},(_,k)=>sample(201+k))),/200건/);
  await assert.rejects(mergeBackup({records:[]},[a]),/형식/);
  await assert.rejects(mergeBackup(doc([],[undefined]),[a]),/삭제/);
  await assert.rejects(mergeBackup(doc([{...a,cuts:[0]}]),[b]),/형식/);
  assert.equal(await exchangeInk(app,[a],[],()=>false),null);
  assert.equal(s.writes,3);
  s.meta.id++;await assert.rejects(exchange(app,[a]),/비공개/);
  const q=server();q.meta.private=false;await assert.rejects(q.client().identify(),/비공개/);
  assert.equal(q.writes,0);
  const r=server(),c2=r.client();await c2.identify();r.becamePublic=true;
  await assert.rejects(exchange(c2,[a]),/비공개/);
  assert.ok(!r.calls.some(([method])=>method==='PUT'));
  const other=server();
  await assert.rejects(other.client().identify({...pin,uid:999}),/계정/);
  other.denied=401;await assert.rejects(other.client().identify(),/만료/);
  other.denied=404;await assert.rejects(other.client().identify(),/비공개/);
  app.close();await assert.rejects(app.read(),/해제/);
  console.log('PASS create/update, 2 devices, version conflict, deduplication, evaluation isolation, deletion, large blob, stale/revoked credentials and public-repo guard');
}
run().catch(e=>{console.error(e);process.exitCode=1;});

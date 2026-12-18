// Exercise the actual connection callbacks with a fake, isolated device vault,
// reversible in-memory repository, test-only token and controllable clocks.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const crypto=require('node:crypto').webcrypto;
const rd=file=>fs.readFileSync(path.join(__dirname,'..','web',file),'utf8');
const bundle=['engine.js','adapt.js','sync.js','sync-ui.js'].map(rd).join('\n');
const secret=['github','pat','x'.repeat(30)].join('_');
const cloud={rows:[],removed:[]};let writes=0,requests=0;
const sha='a'.repeat(40);
const transport=async(url,opts)=>{
  assert.equal(opts.headers.Authorization,'Bearer '+secret);requests++;
  const payload=v=>({ok:true,json:async()=>v});
  if(url.endsWith('/user'))return payload({id:22,login:'sample'});
  if(url.endsWith('/Hangeulit-MyInk'))return payload({id:44,owner:{id:22,type:'User'},full_name:'sample/Hangeulit-MyInk',visibility:'private',private:true,default_branch:'main'});
  const file='Hangeulit_MyInk.json';
  if(opts.method==='PUT'){
    const data=JSON.parse(Buffer.from(JSON.parse(opts.body).content,'base64').toString('utf8'));
    cloud.rows=data.records;cloud.removed=data.removed;writes++;
    return payload({content:{sha,path:file}});
  }
  return payload({type:'file',path:file,sha,size:124,encoding:'base64',content:Buffer.from(JSON.stringify({format:'hangeulit.ink.v1',records:cloud.rows,removed:cloud.removed})).toString('base64')});
};
function device(disk,connected=true,secure=true){
  const nodes={},events={},navigator={onLine:connected},timers=new Map();
  let count=0,tick;
  const node=id=>nodes[id]??={dataset:{},value:'',setAttribute(){},addEventListener(){}};
  const prefs=disk.prefs;
  const openBox=(title,html)=>{
    for(const id of Object.keys(nodes))if(id!=='syncBadge')delete nodes[id];
    for(const match of html.matchAll(/ id="([A-Za-z]+)"/g))node(match[1]);
    modal.open=true;
  };
  const modal={open:false,addEventListener(){}};
  const indexedDB={open:()=>{
    const request={result:{close(){},transaction:()=>{
      const tx={objectStore:()=>({
        get(){return {result:structuredClone(disk.key)};},
        put(v){disk.key=structuredClone(v);return {};},clear(){delete disk.key;return {};}
      })};queueMicrotask(()=>tx.oncomplete());return tx;
    }}};
    queueMicrotask(()=>request.onsuccess());return request;
  }};
  const addEventListener=(n,h)=>events[n]=h;
  node('syncBadge');
  const ui={
    modal,openBox,$:id=>nodes[id]||null,crypto,globalThis:{crypto,fetch:transport},
    navigator,document:{hidden:false,addEventListener},window:{isSecureContext:secure,indexedDB,addEventListener},
    location:{protocol:'file:',hostname:''},indexedDB,
    getPref:(key,d)=>prefs[key]??d,setPref:(k,v)=>{prefs[k]=v;return true;},
    setTimeout:(f,delay)=>{timers.set(++count,{f,delay});return count;},clearTimeout:k=>timers.delete(k),
    setInterval:f=>{tick=f;},localStorage:{getItem:()=>JSON.stringify(disk.rows)},confirm:()=>true,alert:()=>assert.fail('unexpected alert'),
    recordPanel(){},labStatus(){},disk
  };
  const api=new Function(...Object.keys(ui),`
    let personal=disk.rows,temporary=false,profileFault=false,profileKey='rows',
      profileSnapshot=JSON.stringify(personal),pointer=null,practice=null;
    ${bundle}
    function profileSave(rows,refit,refresh,remote){
      disk.rows=personal=rows;profileSnapshot=JSON.stringify(rows);
      if(!remote)githubInk.saved();return true;
    }
    return {...githubInk,add:row=>profileSave([...personal,row])};
  `)(...Object.values(ui));
  return {...api,events,navigator,nodes,tick:()=>tick(),async flush(){
    for(const [k,t] of [...timers])if(t.delay<20000){timers.delete(k);await t.f();}
  }};
}
const trace=(i,role='train')=>({label:'황제',role,cuts:[1],paths:[[[0,0],[i,333]],[[800,777],[998,999]]]});
const A=trace(10),B=trace(130,'test'),C=trace(250);
async function run(){
  const disk={rows:[A],prefs:{}},insecure=device(disk,true,false);
  insecure.panel();assert.ok(insecure.nodes.connectGit.disabled);
  const one=device(disk);
  await one.restore();one.tick();await one.flush();
  assert.equal(requests,0);
  one.panel();one.nodes.inkSecret.value=secret;one.nodes.keepLink.checked=true;
  await one.nodes.connectGit.onclick();await one.flush();
  assert.ok(one.connected());assert.deepEqual(cloud.rows,[A]);
  assert.ok(disk.key.cipher&&disk.key.key.extractable===false);
  assert.ok(!JSON.stringify(disk).includes(secret));
  one.add(B);await one.flush();assert.deepEqual(cloud.rows,[A,B]);
  const next=device(disk,false);await next.restore();await next.flush();assert.ok(next.connected());
  next.add(C);await next.flush();assert.equal(cloud.rows.length,2);
  next.navigator.onLine=true;next.events.online();await next.flush();assert.equal(cloud.rows.length,3);
  const secondDisk={rows:[],prefs:{}},second=device(secondDisk);second.panel();
  second.nodes.inkSecret.value=secret;second.nodes.keepLink.checked=false;
  await second.nodes.connectGit.onclick();await second.flush();
  assert.equal(secondDisk.key,undefined);assert.deepEqual(secondDisk.rows,[A,B,C]);
  await next.remove([disk.rows[0]],false);await next.flush();
  assert.deepEqual(cloud.rows,[B,C]);second.tick();await second.flush();
  assert.deepEqual(secondDisk.rows,[B,C]);assert.equal(writes,4);
  next.panel();await next.nodes.disconnectGit.onclick();
  assert.equal(disk.key,undefined);assert.equal(next.connected(),false);
  const num=requests;next.add(A);next.tick();await next.flush();assert.equal(requests,num);
  console.log('PASS opt-in, encrypted reconnect, offline changes, foreground refresh, second device, synced deletion, disconnect');
}
run().catch(e=>{console.error(e);process.exitCode=1;});

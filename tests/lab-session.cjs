// Exercise real app callbacks with disposable storage. No user's browser or ink.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const rd=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const app=rd('web/app.js');
const take=(a,b)=>app.slice(app.indexOf(a),app.indexOf(b,app.indexOf(a)));
function session(memory,blocked=false){
  const elements=new Map();
  class Element{
    constructor(){this.style={};this.children=[];}
    click(){if(!this.disabled)this.onclick?.();}
    setAttribute(){}
    append(...nodes){this.children.push(...nodes);}
    appendChild(node){this.children.push(node);}
    getBoundingClientRect(){return {top:0};}
    get parentElement(){return this;}
    querySelector(){return this;}
    replaceChildren(){this.children=[];}
    close(){this.open=false;}
    focus(){}
    remove(){}
  }
  const $=id=>{if(!elements.has(id))elements.set(id,new Element());return elements.get(id);};
  const packets=[],alerts=[],downloads=[];
  const ui={
    githubInk:{connected:()=>false,saved(){},update(){},panel(){},remove(){}},
    $,alert:m=>alerts.push(m),confirm:()=>true,icon:()=>'',openBox:()=>{
      $('modal').open=true;
      for(const id of ['saveTrain','saveTest','groundTruth','coachWord','labError'])elements.delete(id);
    },
    localStorage:{
      getItem:k=>{if(blocked)throw Error('blocked');return memory.get(k)??null;},
      setItem:(k,v)=>{if(blocked)throw Error('blocked');memory.set(k,v);},
      removeItem:k=>memory.delete(k)
    },
    document:{createElement:()=>new Element(),createElementNS:()=>new Element(),body:new Element()},
    URL:{createObjectURL:blob=>{downloads.push(blob);return 'blob:';},revokeObjectURL(){}},
    setTimeout(){},toast(){},paint(){},schedule(){},cancel(){},tool(){},viewport(){},
    sendReader:packet=>packets.push(packet)
  };
  const code=[
    rd('web/engine.js'),rd('web/adapt.js'),rd('web/recommend.js'),
    take('const getPref=','const initial='),take('let personal=[]','function fromReader'),
    take('function trainPacket()','function initialize()'),
    `let ink=[],undos=[],redos=[],base={},viewSize={},prefs={auto:false},pointer=null,example='',current='';
    const modal=$('modal'),dictMap=new Map(),coachPool=[];
    for(const row of lex.split('\\n')){
      if(!row)continue;
      const w=row.slice(1,row.indexOf(' '));dictMap.set(w,1);
      if(row[0]<='1'&&w.length>=2&&w.length<=4)coachPool.push(w);
    }`,rd('web/lab.js'),
    `labStatus();
    return {personal:()=>personal,enter:paths=>{ink=paths.map(p=>({p}));labStatus();},
      state:()=>practice,profileSave,importInk,temporary,profileFault,exportInk};`
  ].join('\n');
  const logic=new Function(...Object.keys(ui),'lex',code)(...Object.values(ui),rd('.cache/index.txt'));
  return {...logic,$,alerts,packets,downloads};
}
const storage=new Map(),key='haninkLab.handwriting';
const lab=session(storage),$=lab.$;
const synth=i=>Array.from({length:12},(_,k)=>[[k*8,2],[k*8+7,i+6+k],[k*8+3,84]]);
async function run(){
  const first=$('pickWord').textContent;
  $('randomStart').click();assert.equal(lab.state().word,first);
  $('skipWord').click();assert.notEqual(lab.state().word,first);
  assert.ok(!storage.has(key));
  // Continuous practice must still use training after the 3rd and 5th saves.
  for(let i=0;i<7;i++){
    const prompt=lab.state().word;
    lab.enter(synth(i));$('teach').click();
    assert.equal($('groundTruth').value,prompt);
    assert.equal($('saveTest').hidden,true);
    assert.equal($('saveTrain').hidden,false);
    assert.equal(lab.personal().length,i);
    $('saveTrain').click();
    assert.notEqual(lab.state().word,prompt);
    assert.equal(lab.state().step,i+1);
    assert.equal(lab.personal().at(-1).label,prompt);
  }
  $('stopPractice').click();
  $('records').click();
  assert.equal($('manage').hidden,false);assert.equal($('coach').hidden,true);
  $('openCoach').click();assert.equal($('coach').hidden,false);
  $('modal').close();
  $('teach').click();
  assert.equal($('manage').hidden,true);assert.equal($('coach').hidden,false);
  $('copyPrompt').click();assert.equal($('coachWord').value,$('pickWord').textContent);
  $('coachWord').value='기립';$('beginCoach').click();
  assert.equal(lab.state().word,'기립');
  for(let i=0;i<5;i++){
    lab.enter(synth(20+i));$('teach').click();
    assert.equal($('saveTrain').hidden,i>=3);
    assert.equal($('saveTest').hidden,i<3);
    $(i<3?'saveTrain':'saveTest').click();
  }
  assert.equal(lab.state(),null);
  assert.equal($('manage').hidden,false);
  assert.equal(lab.packets.at(-1).compare.length,2);
  assert.ok(lab.packets.every(p=>!p.train||p.train.every(q=>q.role==='train')));
  const loaded=session(storage);
  assert.deepEqual(loaded.personal(),lab.personal());
  assert.equal(loaded.personal().length,12);
  loaded.exportInk();
  const backup=loaded.downloads[0],copy=session(new Map(),true);
  assert.ok(copy.temporary);
  await copy.importInk(backup);
  assert.deepEqual(copy.personal(),loaded.personal());
  await copy.importInk(backup);
  assert.equal(copy.personal().length,12);
  assert.match(copy.alerts.at(-1),/새로 추가/);
  copy.exportInk();assert.equal(await backup.text(),await copy.downloads[0].text());
  assert.ok(loaded.profileSave([]));
  assert.equal(session(storage).personal().length,0);
  assert.equal(lab.profileSave(lab.personal()),false);
  assert.match(lab.alerts.at(-1),/다른 창/);
  assert.equal(storage.get(key),'[]');
  storage.set(key,'malformed');
  const bad=session(storage);assert.ok(bad.profileFault);
  assert.equal(bad.profileSave([]),false);
  assert.equal(storage.get(key),'malformed');
  console.log('PASS skip, 7 random saves, 3+2 manual, reload, export/import, blocked, stale and malformed storage');
}
run().catch(e=>{console.error(e);process.exitCode=1;});

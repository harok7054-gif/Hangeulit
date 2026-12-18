const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const rd=(file,encoding='utf8')=>fs.readFileSync(path.join(__dirname,'..',file),encoding);
const api=new Function(rd('web/engine.js')+'\n'+rd('web/adapt.js')+'\n'+rd('web/recommend.js')+
  '\nreturn {wordCoach,wordShape,reviewTraining,inkSession,normalizeSample,checkedInk}')();
const lex=rd('.cache/index.txt');
const pool=[],dict=new Set();
for(const row of lex.split('\n')){
  const word=row.slice(1,row.indexOf(' '));dict.add(word);
  if(row[0]<='1'&&word.length>=2&&word.length<=4)pool.push(word);
}
let seed=251231;
const rng=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const coach=api.wordCoach(pool,w=>dict.has(w),rng);
const sizes=coach.summary();
console.log('Practice pools',sizes);
assert.ok(sizes.all>10000&&sizes.hard>5000&&sizes.clusters>100);
for(const [w,why] of [['앉다','겹받침'],['황제','복합 모음'],['쓰다','된소리'],['정답','받침 여러 개']]){
  assert.equal(api.wordShape(w).reason,why);
}
assert.ok(!api.wordShape('가요').hard);
let calls=0;
const review=api.reviewTraining(paths=>{
  calls++;
  return {items:[{w:'황제',score:71},{w:'화제',score:paths[0][0][0]}]};
});
const rows=['기립','황제','황제','고착'].map((label,i)=>({label,role:i===3?'test':'train',paths:[[[[54,66,65,99][i],0]]]}));
assert.deepEqual(review(rows).map(o=>o.issue),['miss','close','']);
assert.equal(calls,3);
coach.refresh(review(rows));
assert.equal(calls,3);
assert.equal(coach.summary().reviews,2);
assert.ok(['기립','황제'].includes(coach.draw('smart','',true).word));
review([]);review(rows);assert.equal(calls,6);
const many=Array.from({length:50},(_,i)=>({label:'황제',role:'train',paths:[[[i,0]]]}));
assert.equal(review(many).length,32);
coach.refresh([]);
const recent=[],seen=new Set();
let h=0,uniform=0;
for(const mode of ['smart','mix']){
  for(let n=0;n<2000;n++){
    const item=coach.draw(mode);
    assert.ok(dict.has(item.word));
    assert.ok(!recent.includes(item.word));
    assert.ok(!item.reason.includes('오인식'));
    if(mode==='mix'){
      assert.ok(item.word.length>=2&&item.word.length<=4);
      uniform+=api.wordShape(item.word).hard;
    }else h+=api.wordShape(item.word).hard;
    recent.push(item.word);if(recent.length>8)recent.shift();
    seen.add(item.word);
  }
}
assert.ok(h>uniform+300);
for(const key of ['황제','화제','고착','교착','기립','깽'])assert.ok(seen.has(key));
console.log('Hard shapes out of 2,000 per mode',h,uniform);
// Synthetic trace. Confirm that true model mistakes, never test labels,
// reach the recommendation signal and disappear after deletion.
const buf=p=>new Uint8Array(rd(p,null));
const service=api.inkSession(new Uint8Array([...buf('ml/model.bin'),...buf('ml/compact.bin')]),buf('assets/infer.wasm'),lex);
const sample=i=>{
  const paths=structuredClone(require('./compact-ink.cjs').기입[2]);
  paths[2]=Array.from({length:18},(_,k)=>[80+8*Math.sin(k/17*(6.28-i*.27)),31-10*Math.cos(k/17*(6.28-i*.27))]);
  return {label:'기입',role:'train',paths:api.normalizeSample(paths),cuts:[2]};
};
const [train,test]=api.checkedInk([sample(9),{...sample(9.2),role:'test'}]);
const first=service({ink:train.paths,id:1}).data.items[0].w;
assert.equal(first,'기립');
let signals=service({train:[train,{...test,label:'독립'}],round:1}).signals;
assert.deepEqual(signals,[{word:'기입',issue:'miss'}]);
assert.equal(service({ink:test.paths,id:2}).data.items[0].w,'기입');
coach.refresh(signals);assert.equal(coach.summary().reviews,1);
coach.refresh(service({train:[test],round:2}).signals);
assert.equal(coach.summary().reviews,0);
assert.equal(service({ink:train.paths,id:3}).data.items[0].w,first);
console.log('PASS coach modes, recent exclusion, train-only diagnostics, reset');

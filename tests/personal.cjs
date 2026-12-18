const assert=require('node:assert/strict');
const lab=require('./v21-reader.cjs'),cases=require('./compact-ink.cjs');
const {net,plain,normalizeSample,suggestCuts,engine,dict,personalize,checkedInk,pairedTrial,inkPieces,raster}=lab;
// A deliberately unfinished initial circle makes 입 resemble 립.
// A fresh, slightly different test trace must stay out of the weight update.
function sample(i,role){
  const paths=cases.기입[2].map(s=>s.map(([x,y])=>[x,y]));
  paths[2]=Array.from({length:18},(_,k)=>[80+8*Math.sin(k/17*(6.28-i*.27)),31-10*Math.cos(k/17*(6.28-i*.27))]);
  return {label:'기입',role,paths:normalizeSample(paths),cuts:[2]};
}
const train=sample(9,'train'),test=sample(9.2,'test');
const samples=checkedInk([train,test]);
assert.throws(()=>checkedInk([train,{...train,role:'test'}]));
assert.throws(()=>checkedInk([{...train,cuts:[0]}]));
assert.throws(()=>checkedInk([{...train,label:'<script>'}]));
assert.throws(()=>checkedInk([{...test,paths:[[[0,0]],[[NaN,0]]]}]));
for(const variant of cases.기립)assert.deepEqual(suggestCuts(variant,2),[2]);
for(const ar of [.52,.71,.86]){
  const x=raster(inkPieces(train)[1]),a=new Float32Array(256),b=new Float32Array(256);
  net(x,a,ar);plain(x,b,ar);
  assert.ok(a.some(n=>n>0));
  assert.ok(Math.max(...a.map((v,i)=>Math.abs(v-b[i])))<.0001);
}
assert.equal(personalize(net,[test]),net);
const before=engine(net,dict),fit=personalize(net,[train]),after=engine(fit,dict);
assert.ok(fit.delta.some(v=>Math.abs(v)>1e-4));
assert.deepEqual(fit.delta,personalize(net,samples).delta);
assert.deepEqual(fit.delta,personalize(net,[train,{...test,label:'메모'}]).delta);
const trial=pairedTrial(before,after,test);
console.log('Open-circle diagnostic',trial);
assert.equal(trial.base,'기립');assert.equal(trial.personal,'기입');
assert.equal(engine(net,dict)(test.paths).items[0].w,trial.base);
assert.equal(after(cases.깽[0]).items[0].w,'깽');
assert.equal(after(cases.기립[0]).items[0].w,'기립');
console.log('PASS update, feature parity, holdout separation, duplicate rejection, reset and controls');

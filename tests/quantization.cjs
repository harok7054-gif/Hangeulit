// Compare two browser runtimes to a fresh PyTorch export on the same examples.
const fs=require('node:fs'),assert=require('node:assert/strict');
const read=name=>new Float32Array(new Uint8Array(fs.readFileSync(__dirname+'/../ml/'+name+'.bin')).buffer);
const x=read('xtest'),y=read('ytest');
const reader=require('./reader.cjs');
const outputs=[];
for(const plain of [false,true]){
  const {net,describe}=reader('new','0가 test',plain);
  const out=[],labels=[];
  for(let i=0;i<x.length;i+=2304){
    const scores=net(x.slice(i,i+2304));
    out.push(...scores);labels.push(describe(scores).char);
  }
  const mae=out.reduce((sum,value,i)=>sum+Math.abs(value-y[i]),0)/out.length;
  assert.equal(out.length,y.length);
  assert.ok(Number.isFinite(mae)&&mae<.5);
  outputs.push(labels.join(''));
  console.log(plain?'JS':'WASM',outputs.at(-1),mae);
}
assert.equal(outputs[0],outputs[1]);

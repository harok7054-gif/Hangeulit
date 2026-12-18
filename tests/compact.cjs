const fs=require('node:fs'),assert=require('node:assert/strict');
const lab=require('./v21-reader.cjs'),old=require('./reader.cjs')();
const words=require('./compact-ink.cjs'),scores={};
let seed=3335;
const rnd=()=>{seed=Math.imul(1664525,seed)+1013904223>>>0;return seed/4294967296;};
const n=()=>rnd()+rnd()+rnd()-1.5;
for(const [label,forms] of Object.entries(words)){
  const hits=[0,0],top4=[0,0];
  const sample=forms.map(ink=>[old.run(ink).items[0]?.w,lab.run(ink).items[0]?.w]);
  for(let j=0;j<64;j++){
    const strokes=forms[j%forms.length],shear=n()*.13,dx=n()*6.8,sx=1+n()*.21,noise=(1+j%4)*.4;
    const ink=strokes.map((s,k)=>{
      const ox=n()*1.6+(k>=2?dx:0),oy=n()*2;
      return s.map(([x,y])=>[x*sx+shear*y+ox+noise*n(),y+oy+noise*n()]);
    });
    for(const [i,run] of [old.run,lab.run].entries()){
      const a=run(ink).items;
      hits[i]+=a[0]?.w===label;top4[i]+=a.slice(0,4).some(o=>o.w===label);
    }
  }
  console.log(label,hits,top4,sample);
  scores[label]={N:64,top1:hits,top4,sample};
}
fs.writeFileSync(__dirname+'/../docs/narrow-words.json',JSON.stringify(scores,null,2)+'\n');
assert.ok(scores.기립.top1[1]>scores.기립.top1[0]);
assert.ok(scores.깽.top1[1]>=60&&scores.기입.top1[1]>=58);

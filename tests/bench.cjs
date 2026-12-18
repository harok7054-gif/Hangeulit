if(!['old','new','compact'].includes(process.argv[2]))throw new Error('node tests/bench.cjs old|new|compact')
const fs=require('node:fs');const cases=require('./cases.cjs');const {run}=process.argv[2]==='compact'?require('./v21-reader.cjs'):require('./reader.cjs')(process.argv[2]||'new');const {samples,glyph,words,join}=require('./test-ink.cjs');
let seed=4561;
function r(){seed=Math.imul(1664525,seed)+1013904223>>>0;return seed/4294967296}
function n(){return (r()+r()+r()-1.5)*2}
function vary(w,noise,sp){
 let ox=0,slant=.09*n(),skew=.055*n(),out=[];
 for(let c of [...w]){
   let strokes=glyph[c],ys=1+.12*n(),xs=1+.13*n(),dy=n()*5;
   let cur=strokes.map(s=>s.map(([x,y])=>[(x+n()*noise+slant*y)*xs,(y+n()*noise+skew*x)*ys+dy]));
   if(r()<.42)cur=cur.flatMap(s=>s.length>=3&&s.length<=7&&r()<.65?s.slice(1).map((a,i)=>[s[i],a]):[s]);
   const left=Math.min(...cur.flat().map(p=>p[0])),right=Math.max(...cur.flat().map(p=>p[0]));
   out.push(...cur.map(s=>s.map(([x,y])=>[ox+x-left,y])));
   ox+=right-left+sp+n()*6;
 }
 return out;
}
const times=[],stats={},results={};
function evalOne(w,ink,set){
 const start=performance.now(),ans=run(ink),t=performance.now()-start;times.push(t);
 const top=ans.items[0]?.w,ok=ans.items.slice(0,4).some(o=>o.w===w);
 for(const a of [stats[w]??=[0,0,0],results[set]??=[0,0,0]]){a[0]+=w===top;a[1]+=ok;a[2]++;}
}
for(let i=0;i<18;i++)for(let w of words)evalOne(w,vary(w,1.6+(i%3)*1.4,[7,14,23][Math.floor(i/3)%3]),'legacy');
let traces={};for(const [w,ink] of Object.entries(cases))traces[w]=run(ink).items.slice(0,4);
seed=510186;
for(let j=0;j<64;j++)for(const [w,ink] of Object.entries(cases)){
 const slant=.075*n(),skew=.047*n(),xs=1+.095*n(),noise=(j%4)*.78+.4;
 const q=ink.map(s=>{const ox=n()*2,oy=n()*2;
   return s.map(([x,y])=>[x*xs+noise*n()+y*slant+ox,y+x*skew+n()*noise+oy])});
 evalOne(w,q,'traces');
}
times.sort((a,b)=>a-b); const summary={engine:process.argv[2],totals:results,caseRanking:traces,perWord:stats,median_ms:+times[times.length>>1].toFixed(1),p95_ms:+times[Math.floor(.95*times.length)].toFixed(1)};
fs.writeFileSync(__dirname+'/../docs/bench-'+process.argv[2]+'.json',JSON.stringify(summary,null,2)+'\n');
console.log(summary.engine,summary.totals,summary.median_ms,summary.p95_ms,Object.keys(cases).map(w=>[w,stats[w],traces[w][0]]));
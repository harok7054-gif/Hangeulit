// Read a single Korean word represented by an array of strokes and [x,y] points.
const fs=require('node:fs'),zlib=require('node:zlib');
const read=path=>fs.readFileSync(__dirname+'/../'+path,'utf8');
const lines=read('.cache/index.txt').split('\n');
const entries=new Map(lines.map((line,i)=>[line.slice(1,line.indexOf(' ')),i]));
const blocks=read('.cache/cards.b64').split('\n');
const {run}=require('../tests/reader.cjs')();
const ink=JSON.parse(fs.readFileSync(process.argv[2] || __dirname+'/../tests/apple.json','utf8'));
if(!Array.isArray(ink)||ink.length>105||!ink.every(line=>Array.isArray(line)&&line.length&&line.length<=2000&&
  line.every(point=>Array.isArray(point)&&point.length===2&&point.every(Number.isFinite)))) {
  throw new Error('좌표는 [[[x,y],...],...] 순서로 입력하세요.');
}
const {items,raw,weak}=run(ink);
const candidates=items.slice(0,4).map(({w,score})=>{
  const i=entries.get(w);
  const senses=JSON.parse(zlib.gunzipSync(Buffer.from(blocks[i>>8],'base64')).toString('utf8'))[i&255];
  return {word:w,similarity:score,english:senses[0][3][0],senses:
    senses.map(([source,pos,meaning,translations,wordnet=[]])=>({source,pos,meaning,translations,wordnet}))};
});
console.log(JSON.stringify({raw,weak,candidates},null,2));

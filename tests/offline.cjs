const fs=require('fs'), assert=require('node:assert/strict');
const html=fs.readFileSync(process.argv[2]||__dirname+'/../dist/Hangeulit_Offline.html','utf8');
const source=id=>html.match(new RegExp('<script id="'+id+'"[^>]*>([\\s\\S]+?)</script>'))[1];
const binary=id=>new Uint8Array(Buffer.from(source(id),'base64'));
const api=new Function(source('recognizer')+';return {engine,buildDict,loadNetwork:loadBlend}')();
const dict=api.buildDict(source('lex')),wasm=binary('wasm'),weights=binary('weights');
const w=api.loadNetwork(weights,wasm);
const run=api.engine(w,dict),js=api.engine(api.loadNetwork(weights),dict);
const main=html.slice(html.lastIndexOf('<script>')+8,html.lastIndexOf('</script>'));
new Function(main); // syntax check for the complete app
const {examples,InkZip}=new Function(main.slice(0,main.indexOf('const $=id=>'))+';return {examples,InkZip}')();
assert.ok(WebAssembly.validate(wasm));
const testWords=[['산',[[[361,299],[282,416]],[[328,357],[402,411]],[[459,286],[454,451]],[[457,358],[537,353]],[[335,444],[334,530]],[[333,530],[502,522]]]],['사과',[[[259,342],[201,456]],[[235,393],[294,446]],[[342,306],[338,535]],[[342,414],[397,409]],[[439,349],[536,340]],[[536,340],[527,416]],[[472,417],[471,479]],[[421,481],[548,472]],[[578,315],[576,529]],[[575,407],[644,406]]]],['바다',[[[64,202],[63,274]],[[116,201],[115,273]],[[62,240],[118,238]],[[64,274],[115,272]],[[143,182],[141,306]],[[143,231],[177,229]],[[205,212],[258,208]],[[206,212],[205,275]],[[205,275],[261,271]],[[282,189],[280,305]],[[283,234],[314,231]]]]];
for(let [word,strokes] of [...Object.entries(examples),...testWords,...Object.entries(require("./cases.cjs"))]){
 const a=run(strokes).items,b=js(strokes).items;
 console.log(word,a[0].w,a[0].score,b[0].w);
 assert.equal(a[0].w,word);assert.equal(b[0].w,word);assert.equal(new Set(a.map(o=>o.w)).size,a.length);
 assert.ok(a.every((o,i)=>!i||a[i-1].score>=o.score));
}
assert.ok(!html.includes('<iframe')&&!html.includes('@@')&&!html.includes('XMLHttpRequest')&&!html.includes('https://fonts'));
assert.ok(html.match(/<script/g).length===6);
const lex=source('lex').split('\n'), summary=require('../docs/dictionary.json');
const seen=new Set(),special=new Map();
const norm=v=>v.toLowerCase().trim().replace(/^to /,'');
let count=0,senses=0,links=0,multi=0,wn=0;
for(const b of source('vocabulary').split('\n')){
  const rows=JSON.parse(new TextDecoder().decode(InkZip.gunzipSync(new Uint8Array(Buffer.from(b,'base64')))));
  for(const entry of rows){
    const line=lex[count++],j=line.indexOf(' '),w=line.slice(1,j);
    assert.match(line,/^[0-4][가-힣]{1,8} ./u);assert.ok(!seen.has(w));seen.add(w);
    assert.equal(entry[0][3][0],line.slice(j+1),w);
    senses+=entry.length;
    const terms=new Set(entry.flatMap(r=>[...r[3],...(r[4]||[])]).map(norm));
    links+=terms.size;multi+=Number(terms.size>1);wn+=Number(entry.some(r=>r[4]));
    if(['황제','화제','고착','교착','사과'].includes(w))special.set(w,terms);
  }
}
assert.deepEqual([count,senses,links,multi,wn],[summary.headwords,summary.sense_rows,summary.word_english_pairs,summary.multi_translation_headwords,summary.with_wordnet]);
assert.equal(count,lex.length);
for(const [w,terms] of Object.entries({황제:['emperor'],화제:['topic'],고착:['fixation','entrenchment','solidification','stuck'],교착:['deadlock','impasse'],사과:['apple','apology']}))
  for(const term of terms)assert.ok(special.get(w).has(term),w+' '+term);
assert.ok(!special.get('고착').has('deadlock'));
if(html.includes('data-offline>')){
  assert.ok(html.includes("connect-src https://api.github.com; worker-src blob:"));
  assert.ok(!html.includes('https://api.github.com/repos/'));
  assert.ok(!html.match(/github_pat_[a-zA-Z0-9_]{25,}/));
  assert.equal((html.match(/globalThis\.fetch\.bind/g)||[]).length,1);
}
console.log('PASS JS + WASM,',count,'headwords,',senses,'rows,',links,'distinct word/gloss pairs');

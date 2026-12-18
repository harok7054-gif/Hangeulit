const fs=require('node:fs'),path=require('node:path');
const read=(file,encoding)=>fs.readFileSync(path.resolve(__dirname,'..',file),encoding);
module.exports=function reader(mode='new',lex,plain=false){
 const api=new Function(read(mode==='old'?'tests/v1-engine.js':'tests/v2-engine.js','utf8')+';return ({loadNetwork,buildDict,engine,raster,splits,simplify,bound,describe})')();
 const f=path=>new Uint8Array(read(path));
 const net=api.loadNetwork(f(mode==='old'?'ml/v1.bin':'ml/model.bin'),plain?null:f('assets/infer.wasm'));
 const dict=api.buildDict(lex||read(mode==='old'?'data/v1.txt':'.cache/index.txt','utf8'));
 return {...api,net,dict,run:api.engine(net,dict)}
}

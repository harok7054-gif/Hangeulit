const fs=require('node:fs'),path=require('node:path');
const rd=(f,enc='utf8')=>fs.readFileSync(path.resolve(__dirname,'..',f),enc);
const api=new Function(rd('web/engine.js')+'\n'+rd('web/adapt.js')+
  '\nreturn {loadBlend,loadNetwork,engine,buildDict,raster,simplify,bound,splits,describe,normalizeSample,inkPieces,inkKey,checkedInk,suggestCuts,personalize,pairedTrial}')();
const f=path=>new Uint8Array(rd(path,null));
const bin=new Uint8Array([...f('ml/model.bin'),...f('ml/compact.bin')]);
const net=api.loadBlend(bin,f('assets/infer.wasm'));
const dict=api.buildDict(rd('.cache/index.txt'));
module.exports={...api,net,dict,run:api.engine(net,dict),plain:api.loadBlend(bin)};

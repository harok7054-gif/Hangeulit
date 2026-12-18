// Local supervised personalization. The base CNN never mutates. Store only checked
// ink and its ground truth, then deterministically refit a residual linear head.
const INK_FORMAT='hangeulit.ink.v1';
const INK_LIMIT=200, INK_LABELS=[[0,19],[19,40],[40,68]];
function normalizeSample(paths){
  const b=bound(paths),scale=1000/Math.max(b.w,b.h);
  return paths.map(path=>path.map(([x,y])=>[Math.round((x-b.left)*scale),Math.round((y-b.top)*scale)]));
}
function inkKey(s){
  return JSON.stringify(normalizeSample(s.paths).map(p=>simplify(p,5)));
}
function checkedInk(records){
  if(!Array.isArray(records)||records.length>INK_LIMIT)throw Error('저장 한도는 '+INK_LIMIT+'개입니다.');
  const known=new Set();
  return records.map(row=>{
    const {label,paths,cuts,role}=row||{};
    const bad=()=>{throw Error('필기 형식을 확인해 주세요.');};
    if(typeof label!=='string'||!/^[가-힣]{1,8}$/.test(label)||!['train','test'].includes(role))bad();
    if(!Array.isArray(paths)||paths.length<2||paths.length>105||paths.length<label.length)bad();
    if(!Array.isArray(cuts)||cuts.length!==label.length-1||
      cuts.some((v,i)=>!Number.isInteger(v)||v<=(cuts[i-1]||0)||v>=paths.length))bad();
    if(paths.some(p=>!Array.isArray(p)||!p.length||p.length>1024||
      p.some(q=>!Array.isArray(q)||q.length!==2||q.some(n=>!Number.isInteger(n)||n<0||n>1000))))bad();
    if(paths.reduce((s,p)=>s+p.length,0)>4096||Math.max(bound(paths).w,bound(paths).h)<20)bad();
    const k=inkKey({paths});
    if(known.has(k))throw Error('이미 등록한 필기예요. 다시 쓴 글씨로 시도하세요.');
    known.add(k);
    return {label,role,cuts,paths};
  });
}
function inkPieces(row){
  let start=0;
  return [...row.cuts,row.paths.length].map(stop=>{
    const part=row.paths.slice(start,stop);
    start=stop;return part;
  });
}
function suggestCuts(paths,count){
  if(count===1)return [];
  const ranked=splits(paths).find(s=>s.parts.length===count);
  if(ranked)return ranked.parts.slice(1).map(pair=>pair[0]);
  // Editable fallback for a split rejected by the decoder.
  const b=bound(paths),n=paths.length;
  const gaps=Array.from({length:n-1},(_,k)=>{
    const x=bound(paths.slice(0,k+1)).right,y=bound(paths.slice(k+1)).left;
    return {i:k+1,g:(y-x)/b.h};
  });
  return gaps.sort((a,b)=>b.g-a.g).slice(0,count-1).map(v=>v.i).sort((a,b)=>a-b);
}
function unitHidden(v){
  let norm=1e-8;
  for(let j=0;j<256;j++)norm+=v[j]*v[j];
  norm=Math.sqrt(norm);
  for(let j=0;j<256;j++)v[j]/=norm;
  return v;
}
function personalize(baseNet,records){
  const train=records.filter(r=>r.role==='train');
  if(!train.length)return baseNet;
  const W=new Float32Array(68*256),features=[],anchors=[];
  for(const row of train){
    const eps=.011*bound(row.paths).h;
    inkPieces(row).forEach((piece,i)=>{
      const code=row.label.charCodeAt(i)-44032;
      const y=[code/588|0,19+((code/28|0)%21),40+code%28];
      const pts=piece.map(p=>simplify(p,eps));
      // The second view reduces dependence on the user's exact pen order.
      for(const [w,t] of [[1.66,.89],[1.46,.08]]){
        const h=new Float32Array(256),z=baseNet(raster(pts,w,t),h,ratio(pts));
        unitHidden(h);
        features.push({h,z,y});
        if(t===.89)anchors.push(h);
      }
    });
  }
  function dotRow(h,k){
    let sum=0;
    for(let j=0,offset=k*256;j<256;j++)sum+=h[j]*W[offset+j];
    return sum;
  }
  // Minimize three softmax cross-entropies on frozen activations with SGD,
  // a small target margin and shrinkage towards the original classifier.
  const scores=new Float32Array(68);
  let seed=17253;
  for(let epoch=0;epoch<10;epoch++){
    for(let j=features.length-1;j>0;j--){
      seed=(Math.imul(1664525,seed)+1013904223)>>>0;
      const k=seed%(j+1);[features[k],features[j]]=[features[j],features[k]];
    }
    const rate=1.45/(1+epoch*.12);
    for(const {h,z,y} of features){
      for(let a=0;a<3;a++){
        const [lo,hi]=INK_LABELS[a];
        let max=-Infinity,total=0;
        for(let k=lo;k<hi;k++){
          scores[k]=z[k]+dotRow(h,k)-(k===y[a]?2.25:0);
          if(scores[k]>max)max=scores[k];
        }
        for(let k=lo;k<hi;k++)total+=(scores[k]=Math.exp(scores[k]-max));
        for(let k=lo;k<hi;k++){
          const step=rate*((k===y[a]?1:0)-scores[k]/total);
          if(Math.abs(step)<1e-5)continue;
          for(let j=0,o=k*256;j<256;j++)W[o+j]+=step*h[j];
        }
      }
    }
    for(let j=0;j<W.length;j++)W[j]*=.986;
  }
  function adapted(x,unused,ar=1){
    const h=new Float32Array(256),logits=baseNet(x,h,ar);
    unitHidden(h);
    // Interpolate only near the user's representations to reduce interference.
    let best=0;
    for(const anchor of anchors){
      let cos=0;
      for(let i=0;i<256;i++)cos+=anchor[i]*h[i];
      best=Math.max(best,cos);
      if(best>.95)break;
    }
    const gate=Math.min(1,Math.max(0,(best-.67)/.26));
    if(gate>0)for(let k=0;k<68;k++)logits[k]+=gate*Math.max(-12,Math.min(12,dotRow(h,k)));
    return logits;
  }
  adapted.delta=W;
  return adapted;
}
// Labels are only accessed for scoring after both recognizers have returned.
function pairedTrial(baseline,custom,row){
  const a=baseline(row.paths).items.slice(0,4).map(v=>v.w);
  const b=custom(row.paths).items.slice(0,4).map(v=>v.w);
  return {label:row.label,base:a[0]||'—',personal:b[0]||'—',base4:a.includes(row.label),personal4:b.includes(row.label)};
}
// Inspect recent *training* handwriting with the unchanged model, before
// looking at each label. Reuse predictions until those samples are removed.
function reviewTraining(baseline){
  let cache=new Map();
  return rows=>{
    const next=new Map(),signals=[];
    for(const row of rows.filter(r=>r.role==='train').slice(-32)){
      const key=JSON.stringify(row.paths);
      const result=cache.get(key)||baseline(row.paths);
      next.set(key,result);
      const [first,second]=result.items;
      const issue=first?.w!==row.label?'miss':
        second&&first.score-second.score<=5?'close':
        result.weak?'weak':'';
      signals.push({word:row.label,issue});
    }
    cache=next;
    return signals;
  };
}
// One recognition service for both the worker and non-worker fallback.
// Validation words are never sent to the gradient routine.
function inkSession(weights,wasm,lex){
  const baseNet=loadBlend(weights,wasm),dict=buildDict(lex),before=engine(baseNet,dict);
  const review=reviewTraining(before);
  let after=before;
  return packet=>{
    if(packet.train){
      const trained=personalize(baseNet,packet.train.filter(q=>q.role==='train'));
      after=trained===baseNet?before:engine(trained,dict);
      return {ready:true,round:packet.round,signals:review(packet.train)};
    }
    if(packet.compare){
      return {comparison:packet.compare.filter(q=>q.role==='test').map(row=>pairedTrial(before,after,row)),serial:packet.serial};
    }
    const at=performance.now(),data=(packet.baseOnly?before:after)(packet.ink);
    return {id:packet.id,data,ms:performance.now()-at};
  };
}

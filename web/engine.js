// Inputs are arrays of chronological strokes, each containing [x,y] samples.
// The four image planes store density, two local direction components and stroke time.
function loadNetwork(bin, wasm) {
  let layers=[], mem, fn, buf, dest=0;
  if (wasm && typeof WebAssembly!=='undefined') try {
    fn=new WebAssembly.Instance(new WebAssembly.Module(wasm)).exports;
    mem=new Float32Array(fn.memory.buffer);dest=fn.params()>>2;
  } catch { fn=null; }
  const bits=new Int8Array(bin.buffer,bin.byteOffset,bin.length), floats=new Float32Array(bin.buffer,bin.byteOffset,bin.length/4),uint=new Uint32Array(bin.buffer,bin.byteOffset,bin.length/4);
  for(let at=0;at<bin.length;){
    let out=uint[at/4],rows=uint[at/4+1];at+=8;
    let bias=floats.slice(at/4,at/4+out);at+=out*4;
    let scale=floats.slice(at/4,at/4+out);at+=out*4;
    let weights=new Float32Array(rows*out);
    for(let i=0;i<weights.length;i++)weights[i]=scale[i%out]*bits[at++];
    if(fn){ mem.set(bias,dest);dest+=bias.length;mem.set(weights,dest);dest+=weights.length;}
    else layers.push({out,rows,bias,weights});
  }
  // infer.c stores the last 256 post-ReLU features in buffer A before writing logits to B.
  if(fn)return (x,features)=>{
    const h=fn.input()>>2;
    mem.set(x,h);
    const p=fn.run()>>2;
    if(features)features.set(mem.subarray(h,h+256));
    return mem.slice(p,p+68);
  };
  // Classic JS also works where a browser policy disallows WebAssembly.
  return (x,features)=>{
    let I=24,C=4;
    for(let l=0;l<7;l++){
      const {out:D,bias,weights:W}=layers[l],conv=l<5,stride=[1,2,2,1,2][l],O=conv?I/stride:1;
      let y=new Float32Array(O*O*D);
      if(conv) {
        for(let r=0;r<O;r++)for(let t=0;t<O;t++){
          const b=(r*O+t)*D; y.set(bias,b);
          for(let dy=0;dy<3;dy++)for(let dx=0;dx<3;dx++){
            const v=r*stride+dy-1,u=t*stride+dx-1;
            if(v<0||u<0||u>=I||v>=I)continue;
            let a=(v*I+u)*C,p=(3*dy+dx)*C*D;
            for(let k=0;k<C;k++,p+=D){
              const z=x[a+k];if(!z)continue;
              for(let j=0;j<D;j++)y[b+j]+=z*W[p+j];
            }
          }
        }
      }else {
        y.set(bias);
        for(let i=0;i<x.length;i++){
          let v=x[i];if(!v)continue;
          for(let j=0;j<D;j++)y[j]+=v*W[i*D+j];
        }
      }
      if(l!==6)for(let k=0;k<y.length;k++)if(y[k]<0)y[k]=0;
      if(l===5&&features)features.set(y);
      x=y;I=O;C=D;
    }
    return x;
  };
}
// The narrow-letter checkpoint is used only on narrow input. The base
// model remains the default. Both share the same 256-dimensional layer layout.
function loadBlend(bin,wasm){
  const size=299032;
  if(bin.length===size)return loadNetwork(bin,wasm);
  if(bin.length!==2*size)throw Error('Wrong model size');
  const wide=loadNetwork(bin.slice(0,size),wasm);
  const narrow=loadNetwork(bin.slice(size),wasm);
  return (x,h,ar=1)=>{
    const mix=Math.max(0,Math.min(1,(.763-ar)/.15));
    if(mix===0)return wide(x,h);
    if(mix===1)return narrow(x,h);
    const second=h?new Float32Array(256):undefined;
    const a=wide(x,h),b=narrow(x,second);
    for(let j=0;j<68;j++)a[j]+=(b[j]-a[j])*mix;
    if(h)for(let j=0;j<256;j++)h[j]+=(second[j]-h[j])*mix;
    return a;
  };
}
function ratio(strokes){const b=bound(strokes);return b.w/b.h;}
function bound(strokes) {
  let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
  for(const s of strokes)for(const [x,y] of s){
    left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
  }
  return {left,right,top,bottom,w:Math.max(right-left,.00001),h:Math.max(bottom-top,.00001)};
}
function raster(strokes,width=1.66,timeWeight=.89) {
  const {left,right,top,bottom,w,h}=bound(strokes),m=Math.max(w,h);
  const sx=19.2/(.69*w+.31*m),sy=19.2/(.69*h+.31*m);
  const out=new Float32Array(2304);
  for(let s=0;s<strokes.length;s++){
    const t=(2*s/Math.max(1,strokes.length-1)-1)*timeWeight;
    const p=strokes[s].map(([x,y])=>[(x-(left+right)*.5)*sx+11.5,(y-(top+bottom)*.5)*sy+11.5]);
    for(let j=0;j<Math.max(1,p.length-1);j++){
      const a=p[j],b=p[j+1]||a,dx=b[0]-a[0],dy=b[1]-a[1],d=dx*dx+dy*dy+1e-5;
      const co=(dx*dx-dy*dy)/d,si=2*dx*dy/d,k=1+Math.floor(Math.sqrt(d)*2.45);
      for(let q=0;q<=k;q++){
        const x=a[0]+dx*q/k,y=a[1]+dy*q/k;
        for(let iy=Math.max(0,(y|0)-1);iy<=Math.min(23,(y|0)+2);iy++)
          for(let ix=Math.max(0,(x|0)-1);ix<=Math.min(23,(x|0)+2);ix++){
            const v=Math.min(1,width-Math.sqrt((x-ix)**2+(y-iy)**2)),id=4*(iy*24+ix);
            if(out[id]<v){out[id]=v;out[id+1]=v*co;out[id+2]=v*si;out[id+3]=v*t;}
          }
      }
    }
  }
  return out;
}
function simplify(points,eps){
  if(points.length<3)return points;
  const p=points[0],q=points[points.length-1],dx=q[0]-p[0],dy=q[1]-p[1],d=dx*dx+dy*dy||1;
  let best=eps*eps,where=-1;
  for(let i=1;i<points.length-1;i++){
    let x=points[i][0]-p[0],y=points[i][1]-p[1],t=Math.min(1,Math.max(0,(x*dx+y*dy)/d));
    let h=(x-dx*t)**2+(y-dy*t)**2;if(h>best){where=i;best=h;}
  }
  return where>0?simplify(points.slice(0,where+1),eps).slice(0,-1).concat(simplify(points.slice(where),eps)):[p,q];
}
function buildDict(source) {
  const list=Array.from({length:9},()=>({items:[],seq:[],bands:[]}));
  const chars=new Map();
  for (const row of source.split('\n')){
    if(!row)continue;
    const w=row.slice(1,row.indexOf(' ')), group=list[w.length];
    if(!group)continue;
    for(let j=0;j<w.length;j++){
      const n=w.charCodeAt(j)-44032;
      if(!chars.has(n))chars.set(n,chars.size);
      group.seq.push(chars.get(n));
    }
    group.items.push(w);group.bands.push(+row[0]);
  }
  for(const g of list){
    g.seq=Uint16Array.from(g.seq);g.bands=Uint8Array.from(g.bands);
  }
  const entries=new Uint8Array(4*chars.size);
  for(const [n,id] of chars){
    const c=(n/588)|0,v=19+((n/28)|0)%21,t=40+n%28;
    entries.set([c,v,t,strokesPerJamo[c]+strokesPerJamo[v]+strokesPerJamo[t]],id*4);
  }
  list.entriesBySyllable=entries;
  return list;
}
// Retain plausible syllable boundaries instead of requiring equally spaced boxes.
function splits(ink) {
  const all=bound(ink),n=ink.length,H=all.h;
  if(n<2||all.w/H<.12||all.w/H>15)return [];
  const bs=ink.map(s=>bound([s])),cuts=Array(n+1).fill(0);
  let right=-Infinity;
  for(let i=1;i<n;i++){
    right=Math.max(right,bs[i-1].right);
    let left=Infinity;
    for(let k=i;k<n;k++)left=Math.min(left,bs[k].left);
    cuts[i]=(left-right)/H;
  }
  const beam=Array.from({length:n+1},()=>[]);beam[0]=[{parts:[],pen:0}];
  for(let e=2;e<=n;e++){
    if(e<n&&(cuts[e]<-.31||n-e<2))continue;
    for(let a=Math.max(0,e-21);a<=e-2;a++){
      if(!beam[a].length)continue;
      let box=bound(ink.slice(a,e)),ar=box.w/box.h,h=box.h/H;
      if(ar<.16||ar>2.7||h<.3)continue;
      let gap=0;
      for(let m=a+1;m<e;m++){
        // A wide consonant-to-vowel gap alone does not prove two complete blocks.
        const internal=m-a<2||e-m<2;
        gap=Math.max(gap,cuts[m]*(internal ? .52 : 1));
      }
      let c=(ar<.86 ? .92 : 1.6)*(Math.log(ar/.86))**2+4.5*(1-h)**2+
        16*Math.max(0,gap-.14)**1.25+9*Math.max(0,ar-1.28)**2;
      // A vertical white lane between two tall, self-contained groups matters even
      // if the bounding box around the entire word is almost square.
      for(let m=a+2;m<=e-2;m++){
        if(cuts[m]<.065)continue;
        const l=bound(ink.slice(a,m)),r=bound(ink.slice(m,e));
        if(Math.min(l.h,r.h)<.61*box.h||Math.min(l.w,r.w)<.23*box.h)continue;
        if(l.w/l.h<.27||r.w/r.h<.27)continue;
        c+=Math.min(1.95,Math.max(0,cuts[m]-.065)*14);
      }
      if(a>0)c+=Math.min(6,9*Math.max(0,.075-cuts[a]))+.23;
      for(let v of beam[a]){
        if(v.parts.length<8)beam[e].push({parts:[...v.parts,[a,e]],pen:v.pen+c});
      }
    }
    beam[e].sort((x,y)=>x.pen-y.pen);beam[e].length=Math.min(8,beam[e].length);
  }
  return beam[n].filter(s=>s.pen<beam[n][0].pen+3.8).slice(0,5);
}
function describe(logits) {
  let loss=new Float32Array(68),certainty=0,ids=[];
  for(let [a,b] of [[0,19],[19,40],[40,68]]){
    let id=a;
    for(let i=a+1;i<b;i++)if(logits[i]>logits[id])id=i;
    let z=0;
    for(let i=a;i<b;i++){
      let diff=logits[id]-logits[i];
      z+=Math.exp(-diff/1.7);loss[i]=diff<6?diff:Math.min(16,6+.55*(diff-6));
    }
    certainty+=Math.log(z);ids.push(id-a);
  }
  return {loss,certainty,char:String.fromCharCode(44032+ids[0]*588+ids[1]*28+ids[2])};
}
// Penalize merging adjacent syllables whose total number of pen lifts is
// implausible for a single Korean block. Joined strokes remain allowed.
const strokesPerJamo=[
  1,2,1,2,4,3,3,4,8,2,4,1,2,4,3,2,3,4,3,
  2,3,3,4,2,3,3,4,2,4,5,3,3,2,4,5,3,3,1,2,1,
  0,1,2,3,1,3,4,2,3,4,6,7,5,6,7,6,3,4,6,2,4,1,2,3,2,3,4,3
];
function roundTail(pts,b,all){
  if(pts.length<6||b.top<all.top+.485*all.h||b.h<.09*all.h||b.w<.116*all.w||b.h>.49*all.h)return 0;
  const a=pts[0],e=pts.at(-1);
  if(Math.hypot((a[0]-e[0])/b.w,(a[1]-e[1])/b.h)>.53)return 0;
  let sector=0,radial=0,turn=0;
  for(let j=0;j<pts.length;j++){
    const x=(pts[j][0]-b.left)/b.w-.5,y=(pts[j][1]-b.top)/b.h-.5;
    sector|=1<<Math.floor((Math.atan2(y,x)+Math.PI)*8/(2*Math.PI+.0001));
    radial+=Math.abs(Math.hypot(x,y)-.5);
    if(j){const [u,v]=pts[j-1];turn+=Math.atan2((u-pts[j][0])/b.w*y-(v-pts[j][1])/b.h*x,((u-b.left)/b.w-.5)*x+((v-b.top)/b.h-.5)*y);}
  }
  let coverage=0;for(;sector;sector>>=1)coverage+=sector&1;
  if(coverage<5||Math.abs(turn)<4.45)return 0;
  return Math.max(0,Math.min(1,(.155-radial/pts.length)*14));
}
function maxVowel(raw){let m=-Infinity;for(let i=19;i<40;i++)m=Math.max(m,raw[i]);return m;}
function horizontalBars(strokes,all){
  if(strokes.length<3)return;
  const bs=strokes.map(s=>bound([s]));
  for(let i=0;i<bs.length;i++){
    const b=bs[i],y=(b.top+b.bottom)/2;
    if(b.w<all.w*.56||b.h>b.w*.28||y<all.top+.30*all.h)continue;
    let up=0,down=0;
    for(let j=0;j<bs.length;j++){
      const q=bs[j],x=(q.left+q.right)/2;
      if(q.w>.45*q.h||q.h<.125*all.h||q.h>.70*all.h||x<b.left+.095*b.w||x>b.right-.095*b.w)continue;
      if(Math.abs(q.bottom-y)<.115*all.h&&q.top<y-.11*all.h&&j<i)up++;
      if(Math.abs(q.top-y)<.115*all.h&&q.bottom>y+.11*all.h&&j>i)down++;
    }
    if(up&&up<=2&&!down)return [27,31,up];
    if(down&&down<=2&&!up)return [32,36,down];
  }
}
function engine(net,words) {
  const cache=new Map();
  function infer(strokes){
    const hash=JSON.stringify(strokes);
    if(cache.has(hash))return cache.get(hash);
    const ar=ratio(strokes),img=raster(strokes),raw=net(img,null,ar),d=describe(raw);
    if(d.certainty>.24){
      const extra=net(raster(strokes,1.46,.08),null,ar),b=net(raster(strokes,1.85,1),null,ar);
      for(let j=0;j<68;j++)raw[j]=raw[j]*.45+extra[j]*.3+b[j]*.25;
    }
    // Test the contour of the final pen stroke in the original aspect ratio.
    // A small ring below a compound vowel can reach the right edge of the block.
    const letter=bound(strokes),last=strokes.at(-1),lo=bound([last]);
    const ring=roundTail(last,lo,letter);
    if(ring){
      raw[61]+=ring*4.5;
      raw[40]-=ring*1.65;
      raw[56]-=ring*1.2;
      // Estimate the upper part separately. Never discard the first prediction.
      const body=strokes.slice(0,-1),upper=net(raster(body),null,ratio(body));
      for(let k=0;k<40;k++)raw[k]+=(upper[k]-raw[k])*.40*ring;
    }
    // Compare ㅗ / ㅛ and ㅜ / ㅠ by counting separate bars on their shared baseline.
    const bar=horizontalBars(strokes,letter);
    if(bar){
      const [first,second,n]=bar;
      if(Math.max(raw[first],raw[second])>=maxVowel(raw)-2.5){
        const v=n===1?1:-1;
        raw[first]+=1.9*v; raw[second]-=1.9*v;
      }
    }
    const out=describe(raw);
    const C=words.entriesBySyllable,loss=out.loss,lookup=new Float32Array(C.length/4);
    for(let i=0,k=0;i<C.length;i+=4,k++){
      const excess=strokes.length-C[i+3];
      lookup[k]=loss[C[i]]+loss[C[i+1]]+loss[C[i+2]]+(excess>1?Math.min(22,(excess-1)*2.45):excess< -3?(-3-excess)*.6:0);
    }
    out.lookup=lookup;
    if(cache.size>160)cache.delete(cache.keys().next().value);
    cache.set(hash,out);return out;
  }
  return function recognize(strokes){
    if(!strokes.length||strokes.length>105)return {items:[]};
    const H=bound(strokes).h;
    const ink=strokes.map(s=>simplify(s,.011*H));
    if(ink.every(p=>{const b=bound([p]);return b.w+b.h<.11*H;}))return {items:[]};
    // Two straight lines alone contain neither a complete initial nor a vowel.
    if(ink.length===2&&ink.every(p=>p.length<=2))return {items:[]};
    const options=splits(ink);
    if(!options.length)return {items:[]};
    let best=[],bestRaw='',bestRawCost=Infinity;
    const prior=[0,1.15,2.3,3.5,5.3];
    for(let split of options){
      let parts=split.parts.map(([a,e])=>infer(ink.slice(a,e)));
      const L=parts.length, raw=parts.map(p=>p.char).join(''),unc=parts.reduce((a,b)=>a+b.certainty,0);
      const base=3.24*split.pen+unc*1.85,scale=Math.pow(L,.39);
      if(base/scale<bestRawCost){bestRaw=raw;bestRawCost=base/scale;}
      
      const {items,seq,bands}=words[L];
      const costMaps=parts.map(p=>p.lookup);
      let ceiling=Infinity;
      for(let j=0;j<items.length;j++){
        const level=bands[j];let sum=prior[level];
        for(let c=0;c<L;c++)sum+=costMaps[c][seq[j*L+c]];
        if(sum>=ceiling)continue;
        const cost=(base+sum)/scale;
        if(best.length===15&&cost>=best[14].cost)continue;
        const w=items[j],prev=best.findIndex(o=>o.w===w);
        if(prev>=0){if(best[prev].cost<=cost)continue;best.splice(prev,1);}
        best.push({w,cost,raw,base,unc,sum,L,geometry:split.pen,level});
        best.sort((a,b)=>a.cost-b.cost);if(best.length>15)best.pop();
        if(best.length===15)ceiling=best[14].cost*scale-base;
      }
    }
    if(!best.length)return {items:[],raw:bestRaw};
    const first=best[0],topCost=first.cost;
    const rival=best.find(o=>o.L!==first.L);
    const ambiguous=rival && rival.cost-topCost<4.5;
    let topScore=98*Math.exp(-(first.unc*1.4+first.sum+Math.max(0,first.geometry-.5)*1.75)/(12*Math.sqrt(first.L)));
    for(let j=1;j<best.length;j++){
      const o=best[j];
      if(o.L!==first.L)o.cost+=ambiguous?1.25:8;
      else {
        let k=0;
        for(let i=0;i<o.L;i++)if(o.w[i]!==first.w[i])k++;
        o.cost+=3.5*Math.max(0,k-1)+.78*Math.max(0,o.level-1);
      }
    }
    best.sort((a,b)=>a.cost-b.cost);
    if(ambiguous&&best.indexOf(rival)>3){
      best.splice(best.indexOf(rival),1);
      best.splice(3,0,rival);
      // Keep a competing length visible, while preserving displayed score order.
      best.splice(4);
      best.sort((a,b)=>a.cost-b.cost);
    }
    const items=best.slice(0,5).map(o=>({w:o.w,score:Math.max(1,Math.min(99,Math.round(topScore*Math.exp((topCost-o.cost)/(14*Math.pow(first.L,.19))))))}));
    return {items,raw:bestRaw,lengthConflict:!!ambiguous,weak:!!ambiguous||topScore<60||(bestRaw!==first.w&&first.sum>8)};
  };
}

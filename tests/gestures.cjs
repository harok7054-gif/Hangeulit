// Replay both streams through production event handlers with a stub DOM. No device emulation.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const s=fs.readFileSync(__dirname+'/../web/app.js','utf8');
function part(a,b){
  const i=s.indexOf(a),j=s.indexOf(b,i);
  assert.ok(i>=0 && j>i,a);
  return s.slice(i,j);
}
function simulate(device,pointerSupport=true){
  const h={},noop=()=>{},rect={left:0,top:0,width:380,height:251};
  const listen=(key,fn,options)=>{ h[key]=fn; if(key.startsWith('touch'))assert.equal(options.passive,false); };
  const ctx={window:{PointerEvent:pointerSupport,addEventListener:listen,devicePixelRatio:3},
    navigator:{userAgent:device,platform:device,maxTouchPoints:5},performance,
    canvas:{getBoundingClientRect:()=>rect,addEventListener:listen,setPointerCapture:noop},
    $:()=>({open:false,addEventListener:listen}),toast:noop,paint:noop,schedule:noop,cancel:noop,
    emptyResult:noop,setStatus:noop,updateTools:noop,requestAnimationFrame:()=>1,cancelAnimationFrame:noop};
  const code=part('let ink=[]','function toast')+part('let resizeAfterStroke','function brush')+
    part('function snap','function restore')+part('function point(e)',"$('expand').onclick");
  const a=vm.runInNewContext(code+`
    let prefs={width:6,compat:'auto'};resize();
    ({prefs,ink:()=>ink,ptr:()=>pointer,undo:()=>undos.length,resize,view:()=>viewSize,
      viewport:()=>vp,eraser:value=>erasing=value,routeTouch})
  `,ctx);
  const ev=(id,x=15,y=30,kind='touch')=>({pointerId:id,pointerType:kind,button:0,isPrimary:true,
    clientX:x,clientY:y,identifier:id,touchType:kind});
  function touch(name,point,count=1){
    let prevented=false;
    h['touch'+name]({changedTouches:[point],touches:Array(count).fill(point),
      cancelable:true,preventDefault(){prevented=true}});
    assert.ok(prevented);
  }
  if(device==='Android'){
    assert.ok(!a.routeTouch());
    h.pointerdown(ev(1));touch('start',ev(11));
    h.pointermove(ev(1,110,95));touch('move',ev(11,110,95));
    h.pointerup(ev(1,155,134));touch('end',ev(11,155,134),0);
    assert.equal(a.ink().length,1);assert.equal(a.ink()[0].p.length,3);
    a.prefs.stylusOnly=true;
    h.pointerdown(ev(2));touch('start',ev(12));assert.equal(a.ptr(),null);
    h.pointerdown(ev(3,23,46,'pen'));touch('start',ev(13,23,46,'stylus'));
    h.pointermove(ev(3,80,123,'pen'));h.pointerup(ev(3,90,142,'pen'));
    touch('end',ev(13,90,142,'stylus'),0);
    assert.equal(a.ink().length,2);assert.equal(a.ptr(),null);
  }else if(device==='desktop'){
    assert.ok(!a.routeTouch());
    h.pointerdown(ev(1));h.pointerdown({...ev(2),isPrimary:false});
    h.pointermove(ev(2,340,160));h.pointerup(ev(2));
    assert.equal(a.ink()[0].p.length,1);
    h.pointermove({...ev(1,90,120),getCoalescedEvents:()=>[ev(1,40,60),ev(1,90,120)]});
    h.pointerup(ev(1,120,180));assert.equal(a.ink()[0].p.length,4);assert.equal(a.ptr(),null);
    h.pointerdown(ev(3));h.pointerdown(ev(4,15,20,'pen'));h.pointerup(ev(3));
    assert.equal(a.ptr().kind,'pen');h.pointerup(ev(4,310,45,'pen'));
    assert.equal(a.ink().length,2);assert.equal(a.undo(),2);
    h.pointerdown(ev(5));h.pointercancel(ev(5));assert.equal(a.ink().length,2);assert.equal(a.undo(),2);
    a.prefs.stylusOnly=true;h.pointerdown(ev(6));assert.equal(a.ptr(),null);
    h.pointerdown(ev(7,30,60,'pen'));h.pointerup(ev(7,365,241,'pen'));assert.equal(a.ink().length,3);
    a.prefs.compat='touch';assert.ok(a.routeTouch());
  }else{
    assert.ok(a.routeTouch());
    if(pointerSupport){h.pointerdown(ev(1));assert.equal(a.ptr(),null);}
    touch('start',ev(0,50,50));touch('start',ev(1,80,50),2);touch('move',ev(1,320,80),2);
    touch('end',ev(1,320,100));assert.equal(a.ptr().id,0);assert.equal(a.ink()[0].p.length,1);
    touch('move',ev(0,100,100));touch('move',ev(0,160,120));
    if(pointerSupport){h.pointercancel(ev(0));assert.equal(a.ptr().source,'native');}
    touch('cancel',ev(0,0,0),0);assert.equal(a.ink()[0].p.length,3);assert.equal(a.ptr(),null);
    touch('start',ev(2));touch('cancel',ev(2,0,0),0);assert.equal(a.ink().length,1);
    a.prefs.stylusOnly=true;touch('start',ev(3));assert.equal(a.ptr(),null);
    touch('start',ev(4,200,50,'stylus'));touch('end',ev(4,220,200,'stylus'),0);
    assert.equal(a.ink().length,2);
    a.prefs.stylusOnly=false;
    a.eraser(true);touch('start',ev(5,50,50));touch('end',ev(5,50,50),0);
    assert.equal(a.ink().length,1);a.eraser(false);
    if(pointerSupport){
      h.pointerdown(ev(6,0,0,'mouse'));assert.equal(a.ptr(),null);
      a.prefs.compat='pointer';assert.ok(!a.routeTouch());
      h.pointerdown(ev(7));touch('start',ev(10));touch('end',ev(10),0);h.pointerup(ev(7,20,50));
      assert.equal(a.ink().length,2);
      a.prefs.compat='auto';
    }
  }
  a.prefs.stylusOnly=false;a.prefs.compat='touch';
  touch('start',ev(15));rect.width=540;rect.height=200;a.resize();
  assert.equal(a.view().w,380);touch('end',ev(15,255,195),0);assert.equal(a.view().w,540);
  const {x,y,k}=a.viewport();
  for(const stroke of a.ink())for(const [u,v] of stroke.p)assert.ok(x+k*u>=0&&x+k*u<=540&&y+k*v>=0&&y+k*v<=200);
  console.log('PASS',device,pointerSupport?'pointer + touch':'touch only');
}
simulate('desktop');simulate('Android');simulate('iPhone');simulate('MacIntel');simulate('iPhone',false);

#include <omp.h>
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <random>
#include <vector>
#include <initializer_list>
using namespace std;
thread_local mt19937 rnd;
inline float r(){return (rnd()>>8)*(1.0f/16777216);}
inline float u(float a,float b){return a+(b-a)*r();}
inline float n(){return (r()+r()+r()+r()-2.f)*1.73205f;}
struct P{float x,y; P operator*(float f)const{return {x*f,y*f};}P operator+(const P &p)const{return {x+p.x,y+p.y};}};
using Path=vector<P>;
struct Writer{
 vector<Path> paths;
 float x,y,w,h,b,slant,f;
 Writer(){f=u(.55,1.7);b=u(0,.265);slant=n()*.102*f;}
 void set(float X,float Y,float W,float H){x=X;y=Y;w=W;h=H;}
 template<class...T> void line(T...args){initializer_list<float> in{float(args)...};
   auto it=in.begin(); Path p;
   float dx=n()*.039*f,dy=n()*.032*f;
   while(it!=in.end()){
    float xx=*it++ + dx+n()*.028*f, yy=*it++ + dy+n()*.039*f;
    P t={x+w*xx,y+h*yy};
    if(p.size()){ P a=p.back();P mid=(a+t)*.5;mid.x+= (t.y-a.y)*n()*.041*f;mid.y+= (t.x-a.x)*n()*.046*f;p.push_back(mid); }
    p.push_back(t);
   }
   paths.push_back(p);
 }
 void circle(){
  if(r()<.14){ // open or flat hand-written ovals
    line(.43,0,.07,.1,0,.67,.24,.96,.78,.97,.98,.74,.94,.1,.77,.01,.43,0);return;
  }
  float start=u(-2.95,-.4); if(r()<.18) start=u(-3.14,3.14);
  float dt=(r()<.72?-1:1)*u(5.19,7.4)/24,skew=n()*.095*f;
  Path p;
  for(int k=0;k<=24;k++){float t=start+k*dt;
   p.push_back({x+w*(.5f+.5f*cosf(t)+n()*.012f*f+skew*sinf(t)),y+h*(.5f+.5f*sinf(t)+n()*.012f*f)});}
  paths.push_back(p);
 }
 void box(float a){
    if(r()<.35) line(0,0,1,0,1,1,0,1,0,0);
    else {line(0,0,0,1);line(0,0,1,0,1,1);line(0,1,1,1);}
 }
 void top(){if(r()<.5) line(.45,-.06,.55,u(.115,.25)); else {float k=u(.16,.38); line(k,0,1-k,0);}}
 void ss(float start=0){
    if(r()<.16)line(0,1,.5,start,1,1);
    else{float m=u(.39,.65);line(m,start,m*.76f,start+(1-start)*.57f,0,1);line(m*u(.6,.98),u(.24,.55)*(1-start)+start,1,1);}
 }
 void jj(float start=0){
    if(r()<.52){line(0,start,.96,start,.55,start+(1-start)*.57f,0,1);line(.49,start+(1-start)*u(.36,.57),1,1);}
    else{line(0,start,1,start);ss(start+.02);}
 }
 void cons(int c,float X,float Y,float W,float H){
   set(X,Y,W,H);float k=u(.04,.433);
   if(c==1||c==4||c==8||c==10||c==13){float s=u(.42,.57);cons(c-1,x,y,W*(s-.033),H);cons(c-1,X+W*(s+.033),Y+H*n()*.05,W*(1-s-.033),H);return;}
   switch(c){
    case 0: if(r()<.19)line(0,.02,.76,-.06,.92,.14,1.15,.75,1.17,1);else if(r()<.38)line(0,0,1,0,1-k*.62,.58,1-k*1.47,1);else line(0,0,1,0,1-k*.43,1);break;
    case 2: line(0,0,k*.24,1,1,1);break;
    case 3: if(r()<.48) line(1,0,0,0,0,1,1,1);else {line(0,0,1,0);line(0,0,0,1,1,1);} break;
    case 5:
#ifdef COMPACT_INK
       // One-stroke open rieul with a loop or a short rising final segment.
       if(r()<.53){
          float a=u(.28,.84);
          if(r()<.58) line(0,0,a*.68,-.035,a,.09,a,.38,a-u(.07,.36),.81,a-.10,1,a+.12,.95,1,u(.5,1));
          else line(0,0,a,0,a*.87,.38,a*.18,.51,a*.15,.86,a*.34,.98,1,u(.45,.96));
          break;
       }
#endif
       if(r()<.50) line(0,0,1,0,.94,.5,.02,.5,0,1,1,1);
       else{line(0,0,1,0,.91,.5);line(.04,.5,.94,.5);line(.04,.5,.02,1,1,1);}break;
    case 6:box(0);break;
    case 7:
#ifdef COMPACT_INK
       if(r()<.6){
         float mid=u(.34,.65),b=u(.15,.38);
         if(r()<.50)line(0,0,0,.48,b,.96,1-b,1,.95,.54,1,0);
         else{line(0,0,.035,.58,b,1,1-b,1);line(1,0,.97,.39,1-b,1);}
         line(.04,mid,.95,mid-.02);break;
       }
#endif
       if(r()<.32){line(0,0,0,1,1,1,1,0);line(0,.49,1,.49);}
        else{line(0,0,0,1);line(1,0,1,1);line(0,.51,1,.51);line(.01,1,1,1);}break;
    case 9:ss();break;
    case 11: circle();break;
    case 12:jj();break;
    case 14:top();jj(u(.22,.35));break;
    case 15:line(0,0,1,0,1-.36*k,1);line(.07,.48,.93,.48);break;
    case 16:line(0,0,1,0);line(0,.48,.94,.48);line(0,0,0,1,1,1);break;
    case 17:line(0,0,1,0);line(.23,0,.29,1);line(.77,0,.7,1);line(-.04,1,1.04,1);break;
    case 18:{top();line(0,.28,1,.28);float t=u(.028,.22);set(X+t*W,Y+H*u(.31,.56),W*(1-2*t),u(.40,.68)*H);
      if(r()<.17)line(.08,0,.02,.92,.81,1,1,.17,.62,.08,.3,.1);else circle();break;}
   }
 }
 void vert(int v,float X,float Y,float W,float H){
  set(X,Y,W,H);bool right=(v<=3),dbl=(v==2||v==3||v==6||v==7),ee=(v%2==1);
  if(v>=20){line(.47,0,.46,1);return;}
  float l=right?.06:(ee?.51:.91),k=right?(ee?.59:1):.01,m=u(.328,.627),d=u(.058,.183);
  if(right)line(l,0,l,1);
  if(dbl){line(right?l:k,m-d,right?k:l,m-d);line(right?l:k,m+d,right?k:l,m+d);}
  else line(right?l:k,m,right?k:l,m+n()*.036);
  if(!right)line(l,0,l,1);if(ee)line(.97,-.02,.95,1.03);
 }
 void horiz(int v,float X,float Y,float W,float H){
  set(X,Y,W,H);float m=u(.325,.664),d=u(.105,.203);
  if(v==8)line(m,u(-.46,.20),m+n()*.092,1);
  if(v==12){line(m-d,0,m-d,1);line(m+d,0,m+d,1);}
  float t=(v==8||v==12)?1:(v==18?.5:0);line(0,t,1,t);
  if(v==13)line(m,0,m,1);
  if(v==17){line(m-d,0,m-d,1);line(m+d,0,m+d,1);}
 }
 void draw(int c,int v,int t){
   bool V=v<=7||v==20, H=v==8||v==12||v==13||v==17||v==18;
   bool tight=t&&(r()<(H?.26:.48));
   float base=t?(tight?u(.60,.83):u(.44,.713)):1;
   if(V){
    float s=(v%2&&v!=20?u(.29,.51):u(.36,.655)),mx=u(-.015,.185),sy=u(-.025,.237);
    float ch=u(.46,.925);
#ifdef COMPACT_INK
    if(v==20 && r()<.82){
       s=u(.37,.69);mx=u(.04,.22);ch=t?u(.42,.77):u(.28,.8);sy=u(.065,.28);
    }
#endif
    cons(c,0,sy*base,s,base*ch);
    vert(v,s+mx,0,1-s-mx,base);
   }else{
    float span=H?1:((v==10||v==15)?u(.48,.63):u(.47,.78));
    float top=(v==18||v==19)?u(.46,.78):u(.345,.605),cx=u(.034,.228),gap=u(-.008,.17);
    float shift=H?0:u(.0,.183); cons(c,span*cx,base*shift,span*(1-2*cx),base*(top-shift*.64));
    float gapY=top+gap;float bottom=H?1:u(.73,1.19);
    horiz(v<=12? (v==12?12:8):v<18?(v==17?17:13):18,0,gapY*base,span,base*max(.10f,bottom-gapY));
    if(!H){float ax=span+u(-.076,.12);if(v==14||v==15)ax-=.11;vert(v==9?0:v==10?1:v==14?4:v==15?5:20,ax,base*u(-.14,.34),1-ax,base*u(.65,1.1));}
   }
   if(t){
    int a[]={-1,0,1,0,2,2,2,3,5,5,5,5,5,5,5,5,6,7,7,9,10,11,12,14,15,16,17,18};
    int b[]={-1,-1,-1,9,-1,12,18,-1,-1,0,6,7,9,16,17,18,-1,-1,9,-1,-1,-1,-1,-1,-1,-1,-1,-1};
    float gap=u(-.035,.151)*(1.25-base),sx=u(.035,.245),fw=1-2*sx,fy=base+gap;
    if(t==21){sx+=.054;fw-=.108;}
    if(t==1||t==4){sx-=.035;fw+=.076;}
    if(tight && b[t]==-1) {
      fw=(t==21||t==16)?u(.173,.48):u(.30,.84);
      sx=u(.32, .92)-fw*.50;
      fy-=u(.0,.104);
      if(!V&&!H&&t==21&&r()<.62){sx=u(.565,.78);fw=u(.165,.34);fy=u(.67,.83);}
    }else if(b[t]==-1){sx+=n()*.085f;}
    #ifdef COMPACT_INK
    if(t && b[t]==-1 && r()<.5){fw=u(.41,.83);sx=u(.27,.57)-(fw-.4)*.50;fy=base+u(.01,.086);}
#endif
    if(b[t]==-1)cons(a[t],sx,fy,fw,1-fy);
    else{cons(a[t],sx,fy,fw*.43,1-fy);cons(b[t],sx+fw*.53,fy,fw*.47,1-fy);}
   }
   if(r()<.28&&paths.size()>2){int i=rnd()%(paths.size()-1);swap(paths[i],paths[i+1]);}
   if(r()<.23 && paths.size()>2){
     for(size_t j=1;j<paths.size();j++){
       P d=paths[j].front()+paths[j-1].back()*(-1);
       if(d.x*d.x+d.y*d.y<.077 && r()<.5){paths[j-1].insert(paths[j-1].end(),paths[j].begin(),paths[j].end());paths.erase(paths.begin()+j);j--;}
     }
   }
   if(r()<.31 && paths.size()>2) {
     int j=rnd()%paths.size();
     if(paths[j].size()>=5 && paths[j].size()<=12) {
       Path q(paths[j].begin()+2,paths[j].end());paths[j].resize(3);paths.insert(paths.begin()+j+1,q);
     }
   }
   if (r()<.19) {auto j=rnd()%paths.size(); reverse(paths[j].begin(),paths[j].end());}
   float rot=n()*.073*f,xs=u(.77,1.19),skew=n()*.077*f;
   #ifdef COMPACT_INK
   if(V && r()<.78)xs=u(.48,.90);
#endif
   for(auto &p:paths){
    auto q=p;float rad=u(0,b);
    for(int j=1;j+1<p.size();j++)p[j]=q[j]*(1-2*rad)+(q[j-1]+q[j+1])*rad;
    for(P &k:p)k={xs*k.x+k.y*(slant-rot),k.y+k.x*(rot+skew)};
   }
 }
 void render(float* out){
   constexpr int L=24, NN=L*L;
   fill(out,out+4*NN,0);
   float x0=1e3,x1=-1e3,y0=1e3,y1=-1e3;
   for(auto &p:paths)for(P v:p){x0=min(x0,v.x);x1=max(x1,v.x);y0=min(y0,v.y);y1=max(y1,v.y);}
   float W=x1-x0,H=y1-y0,ss=u(18.2,20.2),cx=11.5+n()*.35,cy=11.5+n()*.35;
   float sx=ss/(.69*W+.31*max(W,H)),sy=ss/(.69*H+.31*max(W,H));
   float width=u(1.33,1.99),tm=r()<.16?0:u(.65,1.07);
   int index=0;
   for(auto &p:paths){
    float time=tm*(2.f*(index++)/max(1,(int)paths.size()-1)-1);
    for(P &v:p){v.x=(v.x-(x0+x1)*.5)*sx+cx;v.y=(v.y-(y0+y1)*.5)*sy+cy;}
    for(int j=1;j<p.size();j++){
      P a=p[j-1],q=p[j];float dx=q.x-a.x,dy=q.y-a.y,m=dx*dx+dy*dy+1e-5;
      float co=(dx*dx-dy*dy)/m,si=2*dx*dy/m;int k=1+int(sqrtf(m)*2.45f);
      for(int i=0;i<=k;i++){
        float x=a.x+dx*i/k,y=a.y+dy*i/k;
        for(int iy=max(0,int(y)-1);iy<=min(L-1,int(y)+2);iy++) for(int ix=max(0,int(x)-1);ix<=min(L-1,int(x)+2);ix++){
           float v=min(1.f,width-sqrtf((x-ix)*(x-ix)+(y-iy)*(y-iy)));int id=iy*L+ix;
           if(v>out[id]){out[id]=v;out[id+NN]=v*co;out[id+2*NN]=v*si;out[id+3*NN]=v*time;}
        }
      }
    }
   }
 }
};
extern "C" void generate(long *labels, int count, float *out,int seed){
  #pragma omp parallel num_threads(2)
  {
    extern int omp_get_thread_num(void);
    rnd.seed(seed+omp_get_thread_num()*32464);
    #pragma omp for
    for(int i=0;i<count;i++){Writer g;g.draw(labels[3*i],labels[3*i+1],labels[3*i+2]);g.render(out+i*24*24*4);}
  }
}

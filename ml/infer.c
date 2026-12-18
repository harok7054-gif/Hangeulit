typedef float v4f __attribute__((vector_size(16)));
static float A[24*24*16] __attribute__((aligned(16)));
static float B[24*24*16] __attribute__((aligned(16)));
static float params[400000] __attribute__((aligned(16)));
__attribute__((export_name("input"))) float * input(void) {return A;}
__attribute__((export_name("params"))) float * weights(void) {return params;}
static inline v4f relu(v4f a){return __builtin_wasm_max_f32x4(a,(v4f){0,0,0,0});}
static inline float *conv(float *restrict input, float *restrict output,int is,int C,int D,int stride,float *restrict bias){
  int os=is/stride;
  float *kw=bias+D;
  for(int y=0;y<os;y++)for(int x=0;x<os;x++){
    v4f sums[20];
    for (int j=0;j<D/4;j++)sums[j]=((v4f*)bias)[j];
    for(int dy=0;dy<3;dy++){
     int iy=y*stride+dy-1;
     if(iy<0||iy>=is)continue;
     for(int dx=0;dx<3;dx++){
      int ix=x*stride+dx-1;
      if(ix<0||ix>=is)continue;
      float *ptr=input+(iy*is+ix)*C;
      v4f *w=(v4f*)(kw+(3*dy+dx)*C*D);
      for(int k=0;k<C;k++) {
        float f=ptr[k];
        if(f==0){w+=D/4;continue;}
        for(int j=0;j<D/4;j++)sums[j]+=f*(*w++);
      }
     }
    }
    v4f *dst=(v4f*)(output+(y*os+x)*D);
    for(int j=0;j<D/4;j++)dst[j]=relu(sums[j]);
  }
  return kw+9*C*D;
}
static inline float *dense(float *restrict input,float *restrict output,int C,int D,float *restrict bias,int act){
  v4f *dst=(v4f*)output,*kw=(v4f*)(bias+D);
  for(int j=0;j<D/4;j++)dst[j]=((v4f*)bias)[j];
  for(int k=0;k<C;k++){
    float f=input[k];
    if(f==0){kw+=D/4;continue;}
    for(int j=0;j<D/4;j++)dst[j]+=f*(*kw++);
  }
  if(act)for(int j=0;j<D/4;j++)dst[j]=relu(dst[j]);
  return bias+D+C*D;
}
__attribute__((export_name("run"))) float *run(void){
  float *p=conv(A,B,24,4,16,1,params);
  p=conv(B,A,24,16,32,2,p);
  p=conv(A,B,12,32,48,2,p);
  p=conv(B,A,6,48,64,1,p);
  p=conv(A,B,6,64,80,2,p);
  p=dense(B,A,720,256,p,1);
  dense(A,B,256,68,p,0);
  return B;
}

import os,sys,time,ctypes,math
os.environ['OPENBLAS_NUM_THREADS']='1'
import numpy as np,torch
from torch import nn
import torch.nn.functional as F
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
torch.set_num_threads(6)
torch.manual_seed(823)
dll=ctypes.CDLL('./varied.so')
dll.generate.argtypes=[ctypes.c_void_p,ctypes.c_int,ctypes.c_void_p,ctypes.c_int]
dims=(19,21,28)
def block(a,b,s):
 return [nn.Conv2d(a,b,3,s,1,bias=False),nn.BatchNorm2d(b),nn.ReLU()]
def network():
 return nn.Sequential(*block(4,16,1),*block(16,32,2),*block(32,48,2),*block(48,64,1),*block(64,80,2),nn.Flatten(),nn.Linear(720,256,bias=False),nn.BatchNorm1d(256),nn.ReLU(),nn.Dropout(.07),nn.Linear(256,68)).to(memory_format=torch.channels_last)
def synth(seed,N,chars=None):
 rng=np.random.default_rng(seed)
 if chars is None:
  c=rng.choice([*range(19),0,2,3,5,6,7,9,11,12,14,18],N)
  v=rng.choice([*range(21)]+[0,0,1,4,5,6,8,13,18,20]*2,N)
  t=rng.choice([*range(28)]+[1,4,8,16,17,19,21]*5+[0]*42,N)
  y=np.stack([c,v,t],1)
 else:
  y=np.array([((ord(z)-44032)//588,(ord(z)-44032)//28%21,(ord(z)-44032)%28)for z in chars]);N=len(y)
 x=np.empty((N,4,24,24),dtype=np.float32)
 dll.generate(y.ctypes.data,N,x.ctypes.data,seed)
 return torch.from_numpy(x).to(memory_format=torch.channels_last),torch.from_numpy(y)
if __name__=='__main__':
 B=256
 test='사과학교안녕하세요사랑하늘바다물불산새집고양이강아지책상로봇기계비행기친구엄마아이웃다자동차대한민국한글가나다라마바사아자차카타파하곰꿈꽃별달봄빵문눈배오이날씨영어한국서울행복여름가을겨울'
 x,y=synth(525,0,test[:80]*4)
 pic=(x[:,0].reshape(16,20,24,24).permute(0,2,1,3).reshape(384,480).numpy()*255).astype('uint8')
 Image.fromarray(255-pic).resize((960,768)).save('sim2.png')
 net=network()
 if len(sys.argv)>1:net.load_state_dict(torch.load(sys.argv[1],weights_only=True))
 opt=torch.optim.AdamW(net.parameters(),lr=.0028,fused=True)
 steps=int(os.environ.get('STEPS',5400))
 sched=torch.optim.lr_scheduler.OneCycleLR(opt,max_lr=.00115,total_steps=steps,pct_start=.08,div_factor=5,final_div_factor=7)
 pool=ThreadPoolExecutor(max_workers=1);future=pool.submit(synth,71000,B)
 start=time.time()
 for i in range(steps):
  a,b=future.result()
  future=pool.submit(synth,i+71001,B)
  z=net(a).split(dims,1)
  loss=sum(F.cross_entropy(z[j],b[:,j]) for j in range(3))
  opt.zero_grad(set_to_none=True);loss.backward();opt.step();sched.step()
  if i%100==0 or i==steps-1:
   net.eval()
   with torch.no_grad():
    v=net(x);a1=torch.stack([s.argmax(1) for s in v.split(dims,1)],1)==y
    print(i,round(time.time()-start,1),round(loss.item(),4),'jamo',a1.float().mean(0).numpy().round(3),'word',round(a1.all(1).float().mean().item(),3),flush=True)
   torch.save(net.state_dict(),'tmp2.pt');os.replace('tmp2.pt','fine.pt');net.train()

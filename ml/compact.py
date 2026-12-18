import os,sys,time,ctypes,math
os.environ['OPENBLAS_NUM_THREADS']='1'
import numpy as np,torch
from torch import nn
import torch.nn.functional as F
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
torch.set_num_threads(6)
torch.manual_seed(5290)
dll=ctypes.CDLL('./compact_gen.so')
dll.generate.argtypes=[ctypes.c_void_p,ctypes.c_int,ctypes.c_void_p,ctypes.c_int]
dims=(19,21,28)
def block(a,b,s):
 return [nn.Conv2d(a,b,3,s,1,bias=False),nn.BatchNorm2d(b),nn.ReLU()]
def network():
 return nn.Sequential(*block(4,16,1),*block(16,32,2),*block(32,48,2),*block(48,64,1),*block(64,80,2),nn.Flatten(),nn.Linear(720,256,bias=False),nn.BatchNorm1d(256),nn.ReLU(),nn.Dropout(.07),nn.Linear(256,68)).to(memory_format=torch.channels_last)
def synth(seed,N,chars=None):
 rng=np.random.default_rng(seed)
 if chars is None:
  c=rng.choice([*range(19),0,2,3,5,6,7,9,11,12,14,18,5,5,5,5,5,5,5,5,5,5],N)
  v=rng.choice([*range(21)]+[0,0,1,4,5,6,8,13,18,20,20,20,20,20]*2,N)
  t=rng.choice([*range(28)]+[1,4,8,16,17,19,21,17]*4+[21,21,1,4,8,16,17]+[0]*34,N)
  y=np.stack([c,v,t],1)
 else:
  y=np.array([((ord(z)-44032)//588,(ord(z)-44032)//28%21,(ord(z)-44032)%28)for z in chars]);N=len(y)
 x=np.empty((N,4,24,24),dtype=np.float32)
 dll.generate(y.ctypes.data,N,x.ctypes.data,seed)
 return torch.from_numpy(x).to(memory_format=torch.channels_last),torch.from_numpy(y)
if __name__=='__main__':
    from refine import synth as neutral
    from pathlib import Path
    B=256
    start=time.time()
    net=network()
    net.load_state_dict(torch.load(sys.argv[1] if len(sys.argv)>1 else 'v2.pt',map_location='cpu',weights_only=True))
    nsteps=int(os.environ.get('STEPS',2200))
    opt=torch.optim.AdamW(net.parameters(),lr=.0008,fused=True)
    sched=torch.optim.lr_scheduler.OneCycleLR(opt,max_lr=.00053,total_steps=nsteps,pct_start=.10,div_factor=8,final_div_factor=9)
    val=[fn(832112,1536) for fn in (neutral,synth)]
    @torch.no_grad()
    def validate(step):
        net.eval()
        cols=[]
        for x,y in val:
            z=torch.cat([net(a) for a in x.split(B)])
            eq=torch.stack([s.argmax(1) for s in z.split(dims,1)],1)==y
            cols.extend([round(eq.all(1).float().mean().item(),5),round(eq[y[:,2]==21,2].float().mean().item(),5)])
        print(step, round(time.time()-start,2),*cols,flush=True)
        net.train()
    print('step seconds ordinary ordinaryFinalNG varied variedFinalNG',flush=True)
    validate(0)
    def batch(i):return (neutral if i%5 in [0,1] else synth)(662021+i,B)
    pool=ThreadPoolExecutor(max_workers=1)
    future=pool.submit(batch,0)
    for i in range(nsteps):
        a,b=future.result()
        future=pool.submit(batch,i+1)
        y=net(a).split(dims,1)
        loss=sum(F.cross_entropy(v,b[:,j]) for j,v in enumerate(y))
        opt.zero_grad(set_to_none=True)
        loss.backward()
        opt.step()
        sched.step()
        if (i+1)%400==0 or i==nsteps-1:
            validate(i+1)
            torch.save(net.state_dict(),'temp.pt')
            os.replace('temp.pt','compact.pt')

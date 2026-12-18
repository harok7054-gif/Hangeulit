from train import *
import base64,struct,json
net=network()
net.load_state_dict(torch.load(sys.argv[1] if len(sys.argv)>1 else 'model.pt',weights_only=True));net.eval()
def quant():
 data=bytearray()
 for i,l in enumerate(net):
  if type(l)in(nn.Conv2d,nn.Linear):
   w=l.weight.detach().numpy();b=l.bias
   if b is None:
    bn=net[i+1]
    s=bn.weight.detach().numpy()/np.sqrt(bn.running_var.numpy()+bn.eps)
    b=bn.bias.detach().numpy()-s*bn.running_mean.numpy()
    w=w*s.reshape([-1]+[1]*(w.ndim-1))
   else:b=b.detach().numpy()
   if w.ndim==4:w=w.transpose(2,3,1,0)
   elif i==16:w=w.reshape(256,80,3,3).transpose(2,3,1,0)
   else:w=w.T
   w=w.reshape(-1,b.size)
   scale=np.maximum(np.abs(w).max(axis=0)/127.,1e-8)
   q=np.round(w/scale).astype(np.int8)
   data.extend(struct.pack('<II',len(b),len(w)));data.extend(b.astype('<f').tobytes());data.extend(scale.astype('<f').tobytes());data.extend(q.tobytes())
 return data
open(sys.argv[2] if len(sys.argv)>2 else 'model.bin','wb').write(quant())
x,y=synth(365,0,'안녕하세요하늘학교물사과로봇강아지')
x.permute(0,2,3,1).numpy().tofile('xtest.bin')
net(x).detach().numpy().tofile('ytest.bin')

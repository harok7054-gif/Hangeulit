"""Final, frozen FP32 checkpoints. Use a different seed family from training & monitoring."""
import json
from pathlib import Path
import torch
from compact import synth as narrow
from fine import synth as base
from refine import synth as varied, network, dims
def load(p):
    model=network()
    model.load_state_dict(torch.load(p,map_location='cpu',weights_only=True))
    return model.eval()
@torch.no_grad()
def run():
    out={}
    nets=[load('v2.pt'),load('compact.pt')]
    for name,fn in [('regular',base),('diverse',varied),('compact',narrow)]:
        x,y=fn(795631,8192)
        out[name]=[]
        for model in nets:
            z=torch.cat([model(a) for a in x.split(256)])
            match=torch.stack([s.argmax(1) for s in z.split(dims,1)],1)==y
            ng=y[:,2]==21
            out[name].append(dict(syllables=len(y),correct=int(match.all(1).sum()),
              final_ng=int(ng.sum()),correct_final_ng=int(match[ng,2].sum()),
              initial=int(match[:,0].sum()),vowel=int(match[:,1].sum()),final=int(match[:,2].sum())))
    t=json.dumps(out,indent=2)
    print(t)
    Path('../docs/compact-eval.json').write_text(t+'\n',encoding='utf8')
if __name__=='__main__':run()

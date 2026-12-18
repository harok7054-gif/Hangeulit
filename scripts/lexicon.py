"""Compile source-separated lexical records into a fast index and lazy per-sense blocks."""
from pathlib import Path
from collections import defaultdict,Counter
import re,json,gzip,base64
ROOT=Path(__file__).resolve().parents[1]
DATA=ROOT/'data'
def read(name):
    return json.loads(gzip.decompress((DATA/(name+'.json.gz')).read_bytes()))
def norm(term):
    return term.lower().strip().removeprefix('to ')
def assemble():
    k=read('keng')
    d=read('nikl')
    l=read('langle')
    r=read('inverse')
    levels=read('bands')
    old={}
    for line in (DATA/'v1.txt').read_text(encoding='utf8').splitlines():
        code,terms=line.split(' ',1)
        old[code[1:]]=terms.split('|')
        levels[code[1:]]=min(levels.get(code[1:],4),int(code[0]))
    expert=defaultdict(list)
    for line in (DATA/'cards.tsv').read_text('utf8').splitlines():
        if not line or line[0]=='#':continue
        word,pos,clue,terms=line.split('\t')
        expert[word].append([pos,clue,terms.split('|')])
    wn=defaultdict(list)
    for pos,entries in read('synsets'):
        for en in entries:wn[norm(en)].append((pos,entries))
    lookup={'동사':'verb','형용사':'adj','명사':'noun','부사':'adv'}
    def related(pos,terms):
        sign=lookup.get(pos,'')
        words=set(map(norm,terms))
        more={}
        for key in sorted(words):
            group=[(p,variants) for p,variants in wn[key] if not sign or sign==p]
            for p,variants in group:
                # Only admit a polysemous lemma if its sense is supported by a second gloss.
                overlap=sum(norm(w) in words for w in variants)
                if len(group)>1 and overlap<2:continue
                if len(group)==1 and len(words)>1 and overlap<2 and not sign:continue
                for w in variants:
                    if norm(w) in words or len(w)>36 or len(w)<=1 or not w[0].islower():continue
                    if len(variants)>12 and overlap<2:continue
                    more.setdefault(norm(w),w)
        return list(more.values())
    headwords=set(d)|set(old)|set(l)|set(k)|set(r)|set(expert)
    out={}
    sources=Counter()
    for w in sorted(headwords):
        if not re.fullmatch('[가-힣]{1,8}',w):continue
        rows=[]
        seen=set()
        def add(source,pos,clue,terms,primary=False):
            vals={}
            for en in terms:
                if en and re.search('[A-Za-z]',en) and not re.search('[<>\t\n|]',en):vals.setdefault(norm(en),en)
            if not vals or not primary and not (set(vals)-seen):return
            if not primary and source in ['B','R'] and rows:
                vals={a:b for a,b in vals.items() if a not in seen}
                if not vals:return
            terms=list(vals.values())
            seen.update(vals)
            extras=related(pos,terms) if source in ('N','L','K') else []
            if extras:seen.update(map(norm,extras))
            row=[source,pos,clue,terms]
            if extras:row.append(extras)
            if row not in rows:rows.append(row)
        if w in expert:
            for a in expert[w]:add('E',*a,True)
        else:
            for a in d.get(w,[]):add('N',*a,True)
            for a in l.get(w,[]):add('L',*a)
            if w in old:add('B','','',old[w])
            for a in k.get(w,[]):add('K',*a)
            # Reverse translations are subordinate, never promoted over direct headwords.
            if w in r and (not rows or len(w)>1):add('R','','',r[w])
        if not rows:continue
        priority=norm(old.get(w,[''])[0])
        if w not in expert and priority:
            for i,row in enumerate(rows):
                if priority in [norm(t) for t in row[3]]:
                    j=[norm(t) for t in row[3]].index(priority)
                    row[3].insert(0,row[3].pop(j))
                    rows.insert(0,rows.pop(i))
                    break
        level=levels.get(w,4)
        if w not in d and w not in old and w not in expert:level=max(2,level)
        if rows[0][0]=='R':level=4
        if w in expert:level=min(2,level)
        sources[rows[0][0]]+=1
        out[w]=(level,rows)
    return out,sources
def compile_data(target):
    out,sources=assemble()
    keys=sorted(out,key=lambda w:(out[w][0],w))
    plain=[]
    encoded=[]
    senses=translations=multiple=wnwords=0
    def gz(raw):
        return base64.b64encode(gzip.compress(raw.encode(),compresslevel=7,mtime=0)).decode()
    for start in range(0,len(keys),256):
        chunk=[]
        for key in keys[start:start+256]:
            level,rows=out[key]
            plain.append(str(level)+key+' '+rows[0][3][0])
            chunk.append(rows)
            senses+=len(rows)
            distinct=set(norm(e) for row in rows for e in row[3]+(row[4] if len(row)>4 else []))
            translations+=len(distinct)
            multiple+=len(distinct)>1
            wnwords+=any(len(row)>4 for row in rows)
        encoded.append(gz(json.dumps(chunk,ensure_ascii=False,separators=(',',':'))))
    stats=dict(headwords=len(keys),sense_rows=senses,word_english_pairs=translations,multi_translation_headwords=multiple,with_wordnet=wnwords,lead_source=sources)
    print(stats)
    target.mkdir(parents=True,exist_ok=True)
    (target/'index.txt').write_text('\n'.join(plain),encoding='utf8')
    (target/'cards.b64').write_text('\n'.join(encoded),encoding='ascii')
    (ROOT/'docs'/'dictionary.json').write_text(json.dumps(stats,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
    return out
if __name__=='__main__':compile_data(ROOT/'.cache')

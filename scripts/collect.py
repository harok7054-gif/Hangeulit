"""Extract redistributable dictionary text from local snapshots. Never ship examples, audio or media."""
import io, gzip, hashlib, json, re, sys, unicodedata
from pathlib import Path
from collections import defaultdict
from xml.etree.ElementTree import iterparse
from wordfreq import top_n_list

ROOT=Path(__file__).resolve().parents[1]
DST=ROOT/'data'
SRC=Path(sys.argv[1]).absolute()
def pack(name,obj):
    raw=json.dumps(obj,ensure_ascii=False,sort_keys=True,separators=(',',':')).encode()
    (DST/(name+'.json.gz')).write_bytes(gzip.compress(raw,compresslevel=9,mtime=0))
    print(name,len(obj),len(raw),flush=True)

def ok(w):
    return bool(re.fullmatch('[가-힣]{1,8}',w))
def clean(s):
    s=re.sub(r'\s+',' ',unicodedata.normalize('NFC',s)).strip(' .\t')
    if len(s)>98 or not re.match('[A-Za-z]',s) or re.search(r'[<>|{}가-힣\x00-\x1f]',s):return ''
    return s
def uniq(values):
    d={}
    for x in values:
        if x:d.setdefault(x.casefold(),x)
    return list(d.values())
def attr(e,a):
    v=e.find('./feat[@att="'+a+'"]') if e is not None else None
    return '' if v is None else v.attrib.get('val','').strip()
def krdict():
    result=defaultdict(list)
    levels={}
    for fn,sha in json.loads((DST/'krdict-source.json').read_text()).items():
        path=SRC/fn
        assert hashlib.sha1(f'blob {path.stat().st_size}\0'.encode()+path.read_bytes()).hexdigest()==sha,fn
        raw=re.sub(rb'[\x00-\x08\x0b\x0c\x0e-\x1f]',b'',path.read_bytes())
        for _,e in iterparse(io.BytesIO(raw)):
            if e.tag!='LexicalEntry':continue
            word=attr(e.find('Lemma'),'writtenForm')
            pos=attr(e,'partOfSpeech')
            if ok(word) and pos not in ('접사','어미','조사','품사 없음'):
                for sense in e.findall('Sense'):
                    for tr in sense.findall('Equivalent'):
                        if attr(tr,'language')!='영어':continue
                        terms=uniq(clean(t) for t in attr(tr,'lemma').split(';'))
                        terms=[x for x in terms if x.lower() not in ('no equivalent','no equivalent expression')]
                        if terms:
                            gloss=re.sub(' +',' ',attr(sense,'definition')).strip()
                            if re.search('[<>]',gloss):gloss=''
                            result[word].append([pos,gloss,terms])
                            lv={'초급':0,'중급':1,'고급':2}.get(attr(e,'vocabularyLevel'),3)
                            levels[word]=min(levels.get(word,4),lv)
            e.clear()
    pack('nikl',result)
    return levels
def kenglish():
    k=defaultdict(list)
    for line in (SRC/'kengdic.tsv').read_text(encoding='utf-8-sig').splitlines()[1:]:
        part=line.split('\t')
        if len(part)<4:continue
        w=part[1].strip()
        if not ok(w):continue
        g=re.sub(r'\([^()]+\)','',part[3]).strip()
        if re.search('^((alt|other) form|same as|short for|see |abbreviation|a suffix|a prefix)',g,re.I):continue
        parts=[]
        for v in re.split(r'[,;]|\s+or\s+',g):
            v=clean(re.sub(r'^(?:[Aa]n?|[Tt]he)\s+','',v.strip()))
            if not v or len(v)==1 or v in ['etc','sth','etc.','something','someone'] or re.search(r'\b(?:sb|sth)\b',v):continue
            if v[0].isupper() and not v[1].isupper():v=v[0].lower()+v[1:]
            parts.append(v)
        if parts:
            han=part[2].strip()
            if not re.fullmatch(r'[一-龥, ·]{1,18}',han):han=''
            k[w].append(['',han,uniq(parts)])
    pack('keng',k)
def langle():
    d=defaultdict(list)
    for i in [1,2]:
        for w,rows in json.loads((SRC/f'ko-{i}.json').read_text('utf8')).items():
            if not ok(w):continue
            for pos,raw,*_ in rows:
                if pos not in ('noun','verb','adj','adv','pron','intj','name','num','det','conj','adjective','adverb','proper noun','interjection','pronoun','determiner'):continue
                if re.search(r'alternative|dialect|Yukjin|nonstandard|variant of|synonym of|form of|suffix|prefix|contraction of|abbreviation|honorific|archaic|obsolete|clipping|short for|spelling|misspelling|slang for|romanization|name of the|North Korean|South Korean',raw,re.I):continue
                raw=re.sub(r'\([^()]+\)','',raw)
                terms=uniq(clean(re.sub(r'^(?:the |an? )','',t.strip(),flags=re.I)) for t in re.split('[,;]',raw))
                terms=[t for t in terms if len(t)>1 and t.lower() not in ('etc','and','or','literally') and len(t)<57]
                if terms:d[w].append([{'noun':'명사','verb':'동사','adjective':'형용사','adverb':'부사','adj':'형용사','adv':'부사'}.get(pos,''),'',terms])
    pack('langle',d)
    rev=defaultdict(list)
    for i in (1,2):
        for en,entry in json.loads((SRC/f'en-{i}.json').read_text('utf8')).items():
            if not re.fullmatch("[a-z][a-z'-]{1,30}",en):continue
            for pos,raw,*_ in entry[0]:
                if pos not in ('noun','verb','adjective','adverb','adj','adv'):continue
                for w in re.split('[,;]',raw):
                    w=w.strip()
                    if not ok(w) or len(w)<2:continue
                    if pos in ('verb','adjective','adj') and not w.endswith('다'):continue
                    if pos=='noun' and w.endswith(('한','된','있는','의','하는','하고')):continue
                    if en not in rev[w]:rev[w].append(en)
    pack('inverse',rev)
def synonyms():
    sets=[]
    for pos in ['noun','verb','adj','adv']:
        for row in (SRC/'wordnet'/('data.'+pos)).read_text('utf8').splitlines():
            if not row or not row[0].isdigit():continue
            a=row.split('|')[0].split()
            terms=uniq(clean(re.sub(r'\((?:a|p|ip)\)$','',w).replace('_',' ')) for w in a[4:4+2*int(a[3],16):2])
            if terms:sets.append([pos,terms])
    pack('synsets',sets)
if __name__=='__main__':
    kenglish()
    langle()
    synonyms()
    levels=krdict()
    freqs={w:i for i,w in enumerate(top_n_list('ko',110000)) if ok(w)}
    def band(w):
        f=freqs.get(w,freqs.get(w[:-1],500000) if w.endswith('다') else 500000)
        return 1 if f<4500 else 2 if f<19500 else 3 if f<42000 else 4
    pack('bands',{w:min(levels.get(w,4),band(w)) for w in set(levels)|set(freqs)})

"""Build a network-independent file and a browser-installable web version with Python 3.10+."""
import argparse, base64, hashlib, html, json, re, shutil
from pathlib import Path
from scripts.lexicon import compile_data
ROOT=Path(__file__).resolve().parent
CACHE=ROOT/'.cache'
text=lambda path:(ROOT/path).read_text(encoding='utf8')
binary=lambda path:base64.b64encode((ROOT/path).read_bytes()).decode()
LIVE='https://hangeul-ink.jk-park-3802.chatgpt.site/'
def write(dest,cache=False):
    if not (cache and (CACHE/'cards.b64').exists() and (CACHE/'index.txt').exists()):
        compile_data(CACHE)
    dest.mkdir(exist_ok=True,parents=True)
    for name in ['icon-180.png','icon-192.png','icon-512.png','manifest.webmanifest']:
        shutil.copyfile(ROOT/'assets'/name,dest/name)
    notice="""<p>국립국어원 <a href="https://krdict.korean.go.kr/" target="_blank" rel="noopener">한국어기초사전</a> 2026년 6월 19일 자료에서 표제어, 품사, 한국어 풀이와 영어 대응어를 추려 재배열했습니다. 해당 자료는 <a href="https://creativecommons.org/licenses/by-sa/2.0/kr/" target="_blank" rel="noopener">CC BY-SA 2.0 KR</a>입니다. 예문과 미디어는 제외했습니다.</p>
    <p>Joe Speigle의 <a href="https://github.com/garfieldnate/kengdic" target="_blank" rel="noopener">Kengdic</a>에서 한국어와 영어 대응어 및 한자를 선별했습니다. 변경한 Kengdic 자료는 Mozilla Public License 2.0으로 제공하며 아래 저장소의 data/keng.json.gz와 scripts/collect.py에서 확인할 수 있습니다.</p>
    <p>영어 유의어에는 Princeton WordNet 3.0을 활용했습니다. 영한 역색인은 Langle en-ko 자료를 정리했습니다. 한글잇이 직접 구성한 뜻별 어휘도 포함합니다. 어휘별 저작권과 라이선스는 각각 유지됩니다.</p>
    <p><a href="https://github.com/harok7054-gif/Hangeulit" target="_blank" rel="noopener">프로젝트의 자료 및 소스 코드</a></p>"""
    for file in ['WORDNET.txt','langle-en-ko.txt','MPL-2.0.txt','fflate.txt']:
        notice+='<pre>'+html.escape(text('licenses/'+file))+'</pre>'
    sources=notice+text('assets/sources.html').replace('한영 사전은','기존 한영 사전 자료는')
    data={'ICONS':text('web/icons.svg'),'MARK':text('assets/mark.svg'),'LOGO':binary('assets/mark.svg'),'SCENE':text('assets/sky.svg'),'STYLE':text('web/style.css')+'\n'+text('web/lab.css'),'FONT':binary('assets/ui.woff2'),'WORDS':text('.cache/index.txt'),'CARDS':text('.cache/cards.b64'),'ZIP':text('assets/gunzip.js'),'ENGINE':text('web/engine.js')+'\n'+text('web/adapt.js'),'MODEL':base64.b64encode((ROOT/'ml/model.bin').read_bytes()+(ROOT/'ml/compact.bin').read_bytes()).decode(),'WASM':binary('assets/infer.wasm'),'APP':text('web/app.js').replace('/*PERSONAL_LAB*/','\n'.join(text('web/'+name+'.js') for name in ['recommend','sync','sync-ui','lab'])).replace('@@LIVE@@',LIVE),'SAMPLES':text('web/samples.js'),'SOURCES':sources,'QR':binary('assets/mobile-link.png')}
    assert '<' not in data['WORDS'] and len(data['CARDS'].splitlines())==(len(data['WORDS'].splitlines())+255)//256
    tmpl=re.sub(r'(?<!@)@([a-z-]+)@(?!@)',r'<svg class="i" aria-hidden="true"><use href="#i-\1"></use></svg>',text('web/app.html'))
    tag='inklab-'+hashlib.sha256((tmpl+''.join(data.values())+text('web/sw-template.js')).encode()).hexdigest()[:14]
    data['APP']=data['APP'].replace('@@VERSION@@',tag)
    for offline in (False,True):
        data['APPHEAD']='' if offline else '<link rel="manifest" href="./manifest.webmanifest" crossorigin="use-credentials">\n<link rel="apple-touch-icon" href="./icon-180.png">'
        doc=re.sub(r'@@([A-Z]+)@@',lambda m:data[m[1]],tmpl)
        assert '@@' not in doc and '<iframe' not in doc
        if offline:
            doc=doc.replace('<html lang="ko">','<html lang="ko" data-offline>').replace('<head>',"""<head>
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'wasm-unsafe-eval' blob:; font-src data:; style-src 'unsafe-inline'; img-src data:; connect-src https://api.github.com; worker-src blob:;">""")
            raw=doc.encode('utf8')
            (dest/'Hangeulit_Offline.html').write_bytes(raw)
            (dest/'offline-shell.txt').write_bytes(raw)
        else:(dest/'index.html').write_bytes(doc.encode('utf8'))
    h=hashlib.sha256(raw).hexdigest()
    (dest/'sw.js').write_bytes(text('web/sw-template.js').replace('@@VERSION@@',tag).replace('@@HASH@@',h).encode('utf-8'))
    print(tag,len(raw),'bytes',dest)
if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--out',type=Path,default=ROOT/'dist')
    parser.add_argument('--cached',action='store_true',help='Reuse .cache if no dictionary input was edited')
    args=parser.parse_args()
    write(args.out,args.cached)

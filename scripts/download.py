"""Optional source retrieval. The app builds offline from the preprocessed data directory."""
import hashlib
import io
import json
from pathlib import Path
import sys
import tarfile
from urllib.request import urlopen
import zipfile

ROOT = Path(__file__).resolve().parents[1]
out = Path(sys.argv[1] if len(sys.argv) > 1 else ROOT/'raw')
out.mkdir(parents=True,exist_ok=True)
def fetch(name, url, checksum):
    def digest(data):
        if len(checksum) == 40:
            return hashlib.sha1(f'blob {len(data)}\0'.encode()+data).hexdigest()
        return hashlib.sha256(data).hexdigest()
    path = out/name
    if path.exists():
        data = path.read_bytes()
    else:
        print('Downloading',name,flush=True)
        with urlopen(url,timeout=180) as response:
            data = response.read()
    if digest(data) != checksum:
        raise ValueError(f'{name} has changed. Use the tracked processed files or review the new upstream version.')
    if not path.exists():
        path.write_bytes(data)
    return data

def extract(name,data):
    path = out/name
    path.parent.mkdir(parents=True,exist_ok=True)
    if path.exists() and path.read_bytes() != data:
        raise ValueError(f'Conflicting input at {path}')
    if not path.exists():
        path.write_bytes(data)

if __name__ == '__main__':
    for pair,release,sha in [
        ('ko-en','2026.1214.0','9db31a2fc93e7e6f091cda16321adb89041a3bc86a2544c1e24dcba27a14a4eb'),
        ('en-ko','2026.1217.1','2e5342018e5d07748459c6fa5708aeee59ac2a066703f58e575a65ca8f91f99d')]:
        name = f'{pair}-{release}.tgz'
        tgz = fetch(name, f'https://registry.npmjs.org/@langle/{pair}/-/{name}',sha)
        with tarfile.open(fileobj=io.BytesIO(tgz),mode='r:gz') as package:
            for idx in (1,2):
                extract(f'{pair[:2]}-{idx}.json',package.extractfile(f'package/dict-{idx}.json').read())
    raw = 'https://raw.githubusercontent.com/'
    fetch('kengdic.tsv',raw+'garfieldnate/kengdic/master/kengdic.tsv',
          'd23236d5676f506514721e605534647ba4735a85bbb76b9e12d1ec067b8cfdb4')
    archive = fetch('wordnet.zip',raw+'nltk/nltk_data/gh-pages/packages/corpora/wordnet.zip',
                    'cbda5ea6eef7f36a97a43d4a75f85e07fccbb4f23657d27b4ccbc93e2646ab59')
    with zipfile.ZipFile(io.BytesIO(archive)) as wordnet:
        for pos in ('noun','verb','adj','adv'):
            path = 'wordnet/data.'+pos
            extract(path,wordnet.read(path))
    for xml,sha in json.loads((ROOT/'data/krdict-source.json').read_text()).items():
        fetch(xml,raw+'spellcheck-ko/korean-dict-nikl/master/krdict/'+xml,sha)
    print('Source checksums verified.')

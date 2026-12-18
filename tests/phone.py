import sys
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import urlopen,Request
from threading import Thread
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from start_phone import lan,handler,ThreadingHTTPServer
assert lan('192.168.1.21') and not lan('0.0.0.0') and not lan('8.8.8.8')
data=(Path(__file__).resolve().parents[1]/'Hangeulit_Personal_Lab.html').read_bytes()
with ThreadingHTTPServer(('127.0.0.1',0),handler(data,'/labtest')) as server:
    t=Thread(target=server.serve_forever,daemon=True)
    t.start()
    try:
        u='http://127.0.0.1:'+str(server.server_port)
        assert urlopen(u+'/labtest',timeout=5).read()==data
        for url,method in [('/','GET'),('/README.md','GET'),('/labtest','POST')]:
            try:urlopen(Request(u+url,method=method),timeout=5)
            except HTTPError as e:assert e.code in (404,501)
            else:raise AssertionError('unexpected open route')
    finally:server.shutdown()
print('PASS one-file handoff, no listing or upload')

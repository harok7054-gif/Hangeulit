"""Serve one local practice page on a trusted home LAN. No uploads or directory access."""
import argparse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from ipaddress import ip_address, ip_network
from pathlib import Path
import secrets
import socket
import sys

PRIVATE = [ip_network(s) for s in ('192.168.0.0/16','10.0.0.0/8','172.16.0.0/12')]
def lan(ip):
    a=ip_address(ip)
    return any(a in network for network in PRIVATE)

def candidates():
    try:
        return sorted({a[4][0] for a in socket.getaddrinfo(socket.gethostname(),None,socket.AF_INET)
                       if lan(a[4][0])}, key=lambda x:(not x.startswith('192.168.'),x))
    except OSError:
        return []

def handler(content,route):
    class Handler(BaseHTTPRequestHandler):
        def log_message(self,*args): pass
        def do_GET(self):
            if not secrets.compare_digest(self.path.encode(),route.encode()):
                self.send_error(404)
                return
            self.send_response(200)
            self.send_header('Content-Type','text/html; charset=utf-8')
            self.send_header('Cache-Control','no-store')
            self.send_header('Referrer-Policy','no-referrer')
            self.send_header('X-Content-Type-Options','nosniff')
            self.send_header('Content-Length',str(len(content)))
            self.end_headers()
            self.wfile.write(content)
    return Handler

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--ip',help='Private IPv4 address of this PC')
    parser.add_argument('--port',type=int,default=8765)
    args=parser.parse_args()
    address=args.ip
    if not address:
        choices=candidates()
        if len(choices)==1:
            address=choices[0]
        else:
            print('이 PC의 Wi-Fi IPv4 주소를 선택하거나 직접 입력하세요.')
            for i,ip in enumerate(choices,1):print(f'{i}. {ip}')
            value=input('번호 또는 IP 주소 > ').strip()
            address=choices[int(value)-1] if value.isdigit() and 1<=int(value)<=len(choices) else value
    if not lan(address):
        raise ValueError('사설 네트워크의 IPv4 주소를 지정하세요.')
    content=Path(__file__).with_name('Hangeulit_Personal_Lab.html').read_bytes()
    route='/'+secrets.token_hex(5)
    with ThreadingHTTPServer((address,args.port),handler(content,route)) as host:
        print('신뢰하는 개인 Wi-Fi에서만 사용하세요. 같은 Wi-Fi에 연결한 휴대폰이나 태블릿의 브라우저에서 아래 주소를 여세요.')
        print(f'\nhttp://{address}:{host.server_port}{route}\n',flush=True)
        print('등록한 필기는 화면을 연 브라우저가 보관합니다. 임시 보관 안내가 뜨면 닫기 전에 내보내세요.')
        print('이 Wi-Fi 주소에서는 GitHub 연결을 사용할 수 없습니다. JSON 내보내기와 불러오기는 가능합니다.')
        print('화면이 열린 뒤 Ctrl+C로 파일 제공을 종료할 수 있습니다.')
        try:host.serve_forever()
        except KeyboardInterrupt:pass
if __name__=='__main__':
    try:main()
    except (ValueError,OSError) as err:
        print('실행 실패',err,file=sys.stderr)
        sys.exit(1)

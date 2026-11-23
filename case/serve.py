# 설계툴 정적 서버: http.server + Cache-Control: no-cache
# 크롬이 ES 모듈(core.js 등)을 휴리스틱 캐시해서, 코드를 고친 뒤 일반 새로고침으로는 예전 계산·STL 이 나왔다(2026-11-23).
# no-cache 는 매번 Last-Modified 로 다시 물어(안 바뀌면 304) 일반 새로고침만으로 새 코드가 반영된다.
# 사용: python3 serve.py [포트=8817] — 이 파일이 있는 폴더를 서빙
import functools, http.server, os, sys

class H(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache')
        super().end_headers()

port = int(sys.argv[1]) if len(sys.argv) > 1 else 8817
http.server.ThreadingHTTPServer(('0.0.0.0', port), functools.partial(H, directory=os.path.dirname(os.path.abspath(__file__)))).serve_forever()

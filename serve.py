"""Runs the site on this PC: python serve.py, then http://localhost:8790"""
import http.server,os,sys
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)),'site'))
class H(http.server.SimpleHTTPRequestHandler):
    extensions_map={**http.server.SimpleHTTPRequestHandler.extensions_map,'.js':'text/javascript','.glb':'model/gltf-binary','.webp':'image/webp'}
    def end_headers(s): s.send_header('Cache-Control','no-cache'); super().end_headers()
    def log_message(s,*a): pass
http.server.ThreadingHTTPServer(('127.0.0.1',int(sys.argv[1]) if len(sys.argv)>1 else 8790),H).serve_forever()

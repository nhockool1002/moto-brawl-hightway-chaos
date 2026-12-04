import http.server, sys, os
os.chdir('/home/claude/moto3/dist')
class H(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Content-Security-Policy', "default-src 'self' 'unsafe-inline' 'unsafe-eval' blob: data:; connect-src 'self'; img-src data: blob:; font-src https://fonts.gstatic.com data:; style-src 'unsafe-inline' https://fonts.googleapis.com")
        super().end_headers()
    def log_message(self,*a): pass
http.server.ThreadingHTTPServer(('127.0.0.1',5189),H).serve_forever()

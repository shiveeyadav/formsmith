# Forgot password end to end with a fake Resend: python3 tools/forgot-test.py
import subprocess, time, json, re, http.server, threading, urllib.request, os, shutil
from playwright.sync_api import sync_playwright
MAILS=[]
class H(http.server.BaseHTTPRequestHandler):
    def do_POST(s):
        MAILS.append(json.loads(s.rfile.read(int(s.headers['Content-Length'])))); s.send_response(200); s.end_headers(); s.wfile.write(b'{}')
    def log_message(*a): pass
srv=http.server.HTTPServer(('127.0.0.1',3994),H); threading.Thread(target=srv.serve_forever,daemon=True).start()
shutil.rmtree('/tmp/fsf',ignore_errors=True)
app=subprocess.Popen(['node','server.js'],env={**os.environ,'PORT':'3995','DATA_DIR':'/tmp/fsf','RESEND_API_KEY':'re_test','RESEND_API':'http://127.0.0.1:3994/emails','PUBLIC_URL':'http://localhost:3995'}); time.sleep(1)
U='http://localhost:3995'; out=[]; ok=lambda c,m: out.append(('PASS ' if c else 'FAIL ')+m)
def api(p,b):
    r=urllib.request.Request(U+'/api/'+p,data=json.dumps(b).encode(),headers={'Content-Type':'application/json'})
    try: return json.load(urllib.request.urlopen(r))
    except urllib.error.HTTPError as e: return {'status':e.code,**json.load(e)}
try:
    api('register',{'email':'ana@x.io','password':'oldpass12','name':'Ana'})
    with sync_playwright() as p:
        b=p.chromium.launch(executable_path='/usr/bin/google-chrome')
        for vp,name in [({'width':1280,'height':800},'desk'),({'width':390,'height':844},'phone')]:
            pg=b.new_page(viewport=vp); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e))); pg.route('**/*',lambda r: r.abort() if 'saintmichael-apps' in r.request.url or 'fonts.g' in r.request.url else r.continue_())
            MAILS.clear(); pg.goto(U+'/login'); pg.click('text=Forgot password?'); pg.wait_for_selector('#fe'); pg.fill('#fe','ana@x.io'); pg.click('#ff button'); pg.wait_for_timeout(700)
            ok('on its way' in pg.text_content('#fok') and len(MAILS)==1,name+' reset e-mail sent')
            link=re.search(r'href="([^"]*/reset\?t=[^"]+)"',MAILS[0]['html']).group(1)
            pg.goto(link); pg.wait_for_selector('#fp'); pg.fill('#fp','newpass12'+name); pg.click('#ff button'); pg.wait_for_url('**/app'); ok(True,name+' reset logs in')
            ok(api('login',{'email':'ana@x.io','password':'newpass12'+name}).get('token'),name+' new password works')
            ok(api('login',{'email':'ana@x.io','password':'oldpass12'}).get('status')==401,name+' old password refused')
            ok(not errs,name+' no page errors '+str(errs[:2]))
        b.close()
finally:
    app.kill(); srv.shutdown()
print('\n'.join(out))

# Drop-off ("where people stop") on the results page. Server: DATA_DIR=/tmp/fsdo PORT=3991 node server.js
from playwright.sync_api import sync_playwright
import json,urllib.request,random,re
U='http://localhost:3991'; R={'p':0,'f':0}
def ok(c,m): R['p' if c else 'f']+=1; print(('PASS ' if c else 'FAIL ')+m)
def api(p,b=None,t='',method=None):
    r=urllib.request.Request(U+'/api/'+p,data=json.dumps(b).encode() if b is not None else None,method=method,headers={'Content-Type':'application/json','Authorization':'Bearer '+t})
    try: return json.loads(urllib.request.urlopen(r).read())
    except urllib.error.HTTPError as e: return {'_s':e.code,**json.loads(e.read())}
em=f'do{random.randint(1,10**9)}@t.dev'; tok=api('register',{'email':em,'password':'goodpass123','name':'D'})['token']
F=api('forms',{'title':'Drop test'},tok)['form']
F['fields']=[{'type':'short','label':'Your name','required':True},{'type':'long','label':'Tell us your story','required':True},{'type':'email','label':'Email','required':True}]
F=api('forms/'+F['id'],F,tok,'PUT')['form']; link=U+'/f/'+F['slug']
with sync_playwright() as p:
    br=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    def visit(full):
        pg=br.new_page(); pg.route(re.compile(r'fonts\.|shipvolta'),lambda r:r.abort()); pg.goto(link); pg.wait_for_selector('.fz')
        st=pg.locator('text=/^Start/').first
        if st.count(): st.click()
        pg.wait_for_selector('[data-in]'); pg.fill('[data-in]','Asha'); pg.keyboard.press('Enter'); pg.wait_for_selector('textarea[data-in]')
        if full:
            pg.fill('textarea[data-in]','A long story'); pg.click('#nx') if pg.locator('#nx').count() else pg.keyboard.press('Control+Enter'); pg.wait_for_selector('input[data-in]'); pg.fill('input[data-in]','a@b.co'); pg.keyboard.press('Enter'); pg.wait_for_timeout(1500)
        pg.wait_for_timeout(400); pg.close()
    visit(False); visit(False); visit(True)
    f=api('forms/'+F['id'],None,tok)['form']; fid=[x['id'] for x in F['fields']]
    ok(f['starts']==3 and f['reach'].get(fid[0])==3 and f['reach'].get(fid[1])==3 and f['reach'].get(fid[2])==1, 'reach counted per question '+json.dumps(f['reach']))
    pg=br.new_page(); pg.route(re.compile(r'fonts\.|shipvolta'),lambda r:r.abort()); pg.goto(U+'/'); pg.evaluate(f"localStorage.setItem('fs_token','{tok}')")
    pg.goto(U+'/app/forms/'+F['id']+'/results'); pg.wait_for_selector('text=Where people stop',timeout=10000); t=pg.inner_text('#rv')
    ok('3 started' in t and '1 finished' in t and 'Tell us your story' in t.split('most people leave at')[1][:40], 'results show where people stop')
    br.close()
print(f"\n{R['p']} passed, {R['f']} failed")

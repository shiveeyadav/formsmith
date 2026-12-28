# Matrix (grid) question + saved progress. Server: DATA_DIR=/tmp/fsm PORT=3991 node server.js
from playwright.sync_api import sync_playwright
import json,urllib.request,random,re
U='http://localhost:3991'; R={'p':0,'f':0}
def ok(c,m): R['p' if c else 'f']+=1; print(('PASS ' if c else 'FAIL ')+m)
def api(p,b=None,t='',method=None):
    r=urllib.request.Request(U+'/api/'+p,data=json.dumps(b).encode() if b is not None else None,method=method,headers={'Content-Type':'application/json','Authorization':'Bearer '+t})
    try: return json.loads(urllib.request.urlopen(r).read())
    except urllib.error.HTTPError as e: return {'_s':e.code,**json.loads(e.read())}
em=f'mx{random.randint(1,10**9)}@t.dev'; tok=api('register',{'email':em,'password':'goodpass123','name':'M'})['token']
F=api('forms',{'title':'Matrix test'},tok)['form']
F['fields']=[{'type':'short','label':'Your name','required':True},{'type':'matrix','label':'Rate us','required':True,'options':['Food','Service'],'cols':['Bad','OK','Great']},{'type':'long','label':'Anything else?'}]
F=api('forms/'+F['id'],F,tok,'PUT')['form']; mx=F['fields'][1]; ok(mx['cols']==['Bad','OK','Great'] and mx['options']==['Food','Service'],'matrix saved with rows and columns')
link=U+'/f/'+F['slug']
bad=api('f/'+F['slug'],{'answers':{F['fields'][0]['id']:'A',mx['id']:{'Food':'Great'}}}); ok(bad.get('_s')==400,'server: every row needed when required')
bad=api('f/'+F['slug'],{'answers':{F['fields'][0]['id']:'A',mx['id']:{'Food':'Great','Service':'Wow'}}}); ok(bad.get('_s')==400,'server: only real columns allowed')
with sync_playwright() as p:
    br=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    for tag,vp in [('desk',{'width':1360,'height':880}),('phone',{'width':390,'height':844})]:
        ctx=br.new_context(viewport=vp); pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
        pg.route(re.compile(r'fonts\.|shipvolta'),lambda r:r.abort())
        pg.goto(link); pg.wait_for_selector('.fz'); 
        st=pg.locator('text=/^Start/').first
        if st.count(): st.click()
        pg.wait_for_selector('[data-in]'); pg.fill('[data-in]','Asha'); pg.keyboard.press('Enter'); pg.wait_for_selector('.mx')
        ok(pg.locator('.mxc').count()==6,tag+' grid has 2 rows x 3 columns')
        pg.locator('[data-r="Food"][data-v="Great"]').click(); pg.wait_for_timeout(1700)
        pg.screenshot(path=f'/tmp/fs-mx-{tag}.png')
        # leave and come back: answers kept
        pg.goto(link); pg.wait_for_selector('.fz'); st=pg.locator('text=/^Start/').first
        if st.count(): st.click()
        pg.wait_for_selector('[data-in]'); ok(pg.input_value('[data-in]')=='Asha',tag+' came back: name kept on this device')
        pg.keyboard.press('Enter'); pg.wait_for_selector('.mx'); ok(pg.locator('[data-r="Food"][data-v="Great"].on').count()==1,tag+' came back: grid answer kept')
        pg.locator('[data-r="Service"][data-v="OK"]').click(); pg.wait_for_timeout(900)
        if not pg.locator('[data-in]').count(): pg.keyboard.press('Enter')
        pg.wait_for_timeout(500)
        b=pg.locator('#sendb'); 
        if not b.count(): pg.keyboard.press('Enter'); pg.wait_for_timeout(500)
        pg.locator('#sendb').click(); pg.wait_for_selector('.done',timeout=8000); ok(True,tag+' sent')
        ok(pg.evaluate("localStorage.getItem('fs_prog_"+F['slug']+"')") is None,tag+' saved progress cleared after sending')
        ok(not errs,tag+' no JS errors '+str(errs[:2])); ctx.close()
    r=api('forms/'+F['id']+'/responses',t=tok); rs=r.get('responses',[])
    ok(len(rs)==2 and all(x['answers'][mx['id']]=={'Food':'Great','Service':'OK'} for x in rs),'answers stored as row → column')
    pg=br.new_page(viewport={'width':1360,'height':900}); pg.goto(U+'/'); pg.evaluate(f"localStorage.fs_token='{tok}'"); pg.goto(U+'/app/forms/'+F['id']+'/results' if False else U+'/')
    br.close()
print(f"\n{R['p']} passed, {R['f']} failed")

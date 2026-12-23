# File upload, signature, hidden fields, answer recall, webhook. Server: DATA_DIR=/tmp/fsx PORT=3992 node server.js
from playwright.sync_api import sync_playwright
import random,json,urllib.request,threading,http.server,base64,os
U='http://localhost:3992'; ok=lambda c,m: print(('PASS ' if c else 'FAIL ')+m)
def api(p,b=None,t='',method=None):
    r=urllib.request.Request(U+'/api/'+p,data=json.dumps(b).encode() if b is not None else None,method=method,headers={'Content-Type':'application/json','Authorization':'Bearer '+t})
    try: return json.loads(urllib.request.urlopen(r).read())
    except urllib.error.HTTPError as e: return {'_s':e.code,**json.loads(e.read())}
open('/tmp/fs_doc.pdf','wb').write(b'%PDF-1.4 test file '+os.urandom(2000))
open('/tmp/fs_big.bin','wb').write(os.urandom(11*1048576))
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    for tag,vp in [('desk',{'width':1280,'height':860}),('phone',{'width':390,'height':844})]:
        em=f'x{random.randint(1,10**9)}@x.io'; tok=api('register',{'email':em,'password':'secret123','name':'Q'})['token']
        F=api('forms',{'template':'blank'},tok)['form']
        fields=[{'id':'nm','type':'short','label':'Your name?','required':True},{'id':'cv','type':'file','label':'Thanks {{1}}! Upload your CV','required':True},{'id':'sg','type':'signature','label':'Sign here','required':True}]
        F=api('forms/'+F['id'],{'fields':fields,'hidden':'source, campaign','layout':'focus'},tok,'PUT')['form']
        ok(F['hidden']==['source','campaign'],tag+' hidden fields saved')
        ok(api('forms/'+F['id'],{'webhook':'https://example.com/hook'},tok,'PUT')['form']['webhook']=='https://example.com/hook',tag+' webhook saved')
        ctx=b.new_context(viewport=vp,has_touch=tag=='phone'); pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
        pg.route('https://fonts.googleapis.com/**',lambda r:r.fulfill(status=200,content_type='text/css',body=''))
        pg.goto(f"{U}/f/{F['slug']}?source=newsletter&campaign=xmas&other=no"); pg.wait_for_selector('#nx'); pg.click('#nx')
        pg.fill('[data-in]','Ana'); pg.keyboard.press('Enter'); pg.wait_for_selector('[data-file]',state='attached')
        ok('Thanks Ana!' in pg.text_content('h2'),tag+' answer recall shows the name')
        pg.click('#nx'); ok('upload' in pg.text_content('.ferr').lower() or 'fill' in pg.text_content('.ferr').lower(),tag+' file required')
        pg.set_input_files('[data-file]','/tmp/fs_big.bin'); pg.wait_for_timeout(500); ok('10 MB' in pg.text_content('[data-fst]'),tag+' too-big file explained')
        pg.set_input_files('[data-file]','/tmp/fs_doc.pdf'); pg.wait_for_selector('.filebox:not(.drop)'); ok('fs_doc.pdf' in pg.text_content('.filebox'),tag+' file uploaded and shown')
        pg.click('#nx'); pg.wait_for_selector('canvas[data-sig]')
        box=pg.locator('canvas[data-sig]').bounding_box(); x0,y0=box['x']+30,box['y']+box['height']/2
        pg.mouse.move(x0,y0); pg.mouse.down()
        for k in range(12): pg.mouse.move(x0+k*20,y0+(15 if k%2 else -15))
        pg.mouse.up(); pg.wait_for_function("document.querySelector('[data-fst]').textContent.includes('saved')",timeout=8000)
        ok(True,tag+' signature saved'); pg.screenshot(path=f'/tmp/fs_{tag}_sig.png')
        pg.click('#sendb'); pg.wait_for_selector('.done'); ctx.close()
        R=api(f"forms/{F['id']}/responses",t=tok)['responses']; r=R[0]
        ok(r['answers']['nm']=='Ana' and r['answers']['cv']['name']=='fs_doc.pdf' and r['answers']['sg']['key'],tag+' answer has file and signature')
        ok(r.get('hidden')=={'source':'newsletter','campaign':'xmas'},tag+' hidden fields saved, unknown params ignored')
        st=urllib.request.urlopen(f"{U}/files/{r['answers']['cv']['key']}?t={tok}").read(); ok(st.startswith(b'%PDF'),tag+' owner can download the file')
        try: urllib.request.urlopen(f"{U}/files/{r['answers']['cv']['key']}?t=wrong"); ok(False,tag+' file is private')
        except urllib.error.HTTPError as e: ok(e.code==404,tag+' file is private')
        # forged answer pointing at someone else's file is refused
        F2=api('forms',{'template':'blank'},tok)['form']; F2=api('forms/'+F2['id'],{'fields':[{'id':'cv','type':'file','label':'File','required':True}]},tok,'PUT')['form']
        ok(api('f/'+F2['slug'],{'answers':{'cv':{'key':r['answers']['cv']['key']}}}).get('_s')==400,tag+' cannot reuse a file from another form')
        # results page shows the file link and hidden columns
        pg2=b.new_page(viewport=vp); pg2.goto(U+'/'); pg2.evaluate(f"localStorage.setItem('fs_token','{tok}')"); pg2.goto(f"{U}/app/forms/{F['id']}/results"); pg2.wait_for_selector('#vt'); pg2.click('#vt'); pg2.wait_for_selector('.tbl')
        ok('fs_doc.pdf' in pg2.text_content('.tbl') and 'newsletter' in pg2.text_content('.tbl') and pg2.locator('.tbl img.sigimg').count()==1,tag+' results show file, signature and hidden fields')
        pg2.screenshot(path=f'/tmp/fs_{tag}_results.png',full_page=True); pg2.close()
        ok(not errs,tag+' no page errors '+str(errs[:3]))
    b.close()

# Formsmith end to end as a brand-new user: sign up, make a form from a template, edit, logic, theme, share, fill it in (focus + classic), results, CSV, limits.
# Server: DATA_DIR=/tmp/fsd PORT=3991 node server.js
from playwright.sync_api import sync_playwright
import random,json,urllib.request
U='http://localhost:3991'; ok=lambda c,m: print(('PASS ' if c else 'FAIL ')+m)
def api(p,b=None,t='',method=None):
    r=urllib.request.Request(U+'/api/'+p,data=json.dumps(b).encode() if b is not None else None,method=method,headers={'Content-Type':'application/json','Authorization':'Bearer '+t})
    try: return json.loads(urllib.request.urlopen(r).read())
    except urllib.error.HTTPError as e: return {'_s':e.code,**json.loads(e.read())}
with sync_playwright() as p:
    br=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    for tag,vp in [('desk',{'width':1360,'height':880}),('phone',{'width':390,'height':844})]:
        ctx=br.new_context(viewport=vp); pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('dialog',lambda d:d.accept())
        pg.route('https://fonts.googleapis.com/**',lambda r:r.fulfill(status=200,content_type='text/css',body=''))
        pg.goto(U+'/'); ok('enjoy filling in' in pg.text_content('h1'),tag+' landing'); pg.screenshot(path=f'/tmp/fs_{tag}_home.png',full_page=True)
        pg.click('text=Make a form, it\'s free'); pg.wait_for_url('**/signup'); em=f'qa{random.randint(1,999999)}@x.io'
        pg.fill('#an','Maria'); pg.fill('#ae',em); pg.fill('#ap','secret123'); pg.click('#af button'); pg.wait_for_url('**/app'); pg.wait_for_selector('#nf2'); ok(True,tag+' signed up, empty dashboard')
        pg.click('#nf2'); pg.click('[data-t=rsvp]'); pg.wait_for_url('**/edit'); pg.wait_for_selector('.q'); ok(pg.locator('.q').count()==4,tag+' RSVP template has 4 questions')
        pg.click('.q >> nth=0'); pg.fill('.q.on [data-k=label]','What is your full name?'); pg.click('[data-add=rating]'); pg.fill('.q.on [data-k=label]','How excited are you?'); pg.click('[data-add=email]'); pg.fill('.q.on [data-k=label]','Your email'); pg.check('.q.on [data-b=required]')
        pg.click('[data-th=ocean]'); pg.wait_for_timeout(900); ok(pg.text_content('#sv')=='All changes saved',tag+' autosave')
        tok=pg.evaluate("localStorage.fs_token"); F=api('forms',t=tok)['forms'][0]; ok(F['theme']=='ocean' and len(F['fields'])==6 and F['fields'][1]['logic'][0]['to']=='end',tag+' saved: theme, new questions, logic kept')
        pg.screenshot(path=f'/tmp/fs_{tag}_build.png',full_page=True)
        pg.click('text=Share'); pg.wait_for_selector('#lk'); link=pg.input_value('#lk'); ok('/f/' in link,tag+' share link')
        # fill it in, focus mode, answering Yes (no jump)
        f2=ctx.new_page(); f2.on('pageerror',lambda e:errs.append(str(e))); f2.route('https://fonts.googleapis.com/**',lambda r:r.fulfill(status=200,content_type='text/css',body='')); f2.goto(link); f2.wait_for_selector('#nx'); f2.keyboard.press('Enter')
        f2.wait_for_selector('[data-in]'); f2.keyboard.press('Enter'); f2.wait_for_selector('.ferr'); ok('fill this in' in f2.text_content('.ferr'),tag+' required question stops you')
        f2.fill('[data-in]','Ana Silva'); f2.keyboard.press('Enter'); f2.wait_for_selector('[data-op]'); f2.keyboard.press('y'); f2.wait_for_selector('input[type=number]'); f2.screenshot(path=f'/tmp/fs_{tag}_fill.png')
        f2.fill('[data-in]','9'); f2.keyboard.press('Enter'); f2.wait_for_selector('.ferr'); ok('biggest number is 5' in f2.text_content('.ferr'),tag+' number limits checked')
        f2.fill('[data-in]','2'); f2.keyboard.press('Enter'); f2.wait_for_selector('[data-op]'); f2.click('[data-op] >> nth=0'); f2.click('#nx'); f2.wait_for_selector('.star'); f2.keyboard.press('4'); f2.wait_for_selector('input[type=email]')
        f2.fill('[data-in]','ana@'); f2.keyboard.press('Enter'); f2.wait_for_selector('.ferr'); f2.fill('[data-in]','ana@example.com'); f2.keyboard.press('Enter'); f2.wait_for_selector('.done'); ok('Thanks' in f2.text_content('.done'),tag+' sent, thank-you screen'); f2.screenshot(path=f'/tmp/fs_{tag}_done.png')
        # answering No jumps to the end
        f2.goto(link); f2.wait_for_selector('#nx'); f2.click('#nx'); f2.fill('[data-in]','Rui'); f2.keyboard.press('Enter'); f2.wait_for_selector('[data-op]'); f2.click('[data-op][data-v=No]'); f2.wait_for_selector('.done',timeout=8000); ok(True,tag+' jump logic: "No" ends the form early')
        # classic layout
        api('forms/'+F['id'],{'layout':'classic'},tok,'PUT'); f2.goto(link); f2.wait_for_selector('#sendb'); f2.click('#sendb'); ok(f2.locator('.ferr:not(.hidden)').count()>=2,tag+' classic: missing answers flagged')
        f2.fill('[data-in] >> nth=0','Joao'); f2.click('[data-op][data-v=No]'); f2.wait_for_timeout(200); ok(f2.locator('.cq').count()==2,tag+' classic: logic hides the skipped questions'); f2.click('#sendb'); f2.wait_for_selector('.done'); f2.close()
        pg.goto(U+f"/app/forms/{F['id']}/results"); pg.wait_for_selector('.stat'); ok(pg.locator('.stat b >> nth=1').text_content()=='3',tag+' results: 3 answers'); ok('4.0' in pg.text_content('#rv'),tag+' rating average'); pg.screenshot(path=f'/tmp/fs_{tag}_results.png',full_page=True)
        pg.click('#vt'); pg.wait_for_selector('.tbl'); ok(pg.locator('.tbl tbody tr').count()==3,tag+' answers table')
        with pg.expect_download() as d: pg.click('#csv')
        csv=open(d.value.path(),encoding='utf-8-sig').read(); ok('Ana Silva' in csv and csv.count('\n')>=3,tag+' CSV export')
        # free plan: unlimited forms (like Tally)
        for t in ['contact','feedback']: api('forms',{'template':t},tok)
        r=api('forms',{'template':'job'},tok); ok('form' in r,tag+' free plan has no form limit')
        api('forms/'+F['id'],{'closed':True},tok,'PUT'); g=ctx.new_page(); g.goto(link); g.wait_for_selector('.done'); ok('closed' in g.text_content('.done'),tag+' closed form says so'); g.close()
        ok(not errs,tag+' no page errors '+str(errs[:3])); ctx.close()
    br.close()

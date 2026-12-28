# Template gallery: public page, filters, "Use this template" for a new visitor (sign up, then the form opens) and for a member. Server: DATA_DIR=/tmp/fst PORT=3994 node server.js
from playwright.sync_api import sync_playwright
import re,random,json,urllib.request
U='http://localhost:3994'; R={'p':0,'f':0}
def ok(c,m): R['p' if c else 'f']+=1; print(('PASS ' if c else 'FAIL ')+m)
info=json.loads(urllib.request.urlopen(U+'/api/info').read()); ok(len(info['templates'])>=20,f"{len(info['templates'])} templates")
with sync_playwright() as p:
    br=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    for tag,vp in [('desk',{'width':1360,'height':880}),('phone',{'width':390,'height':844})]:
        ctx=br.new_context(viewport=vp); pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
        pg.route(re.compile(r'fonts\.|shipvolta'),lambda r:r.abort())
        pg.goto(U+'/templates'); pg.wait_for_selector('.tgc'); n=pg.locator('.tgc').count(); ok(n>=19,tag+f' gallery shows {n} templates')
        pg.click('[data-c=Events]'); vis=pg.locator('.tgc:not([hidden])').count(); ok(0<vis<n,tag+f' category filter ({vis} events)')
        pg.screenshot(path=f'/tmp/fs-tg-{tag}.png',full_page=False)
        pg.click('[data-c=""]'); pg.locator('[data-use=wedding]').click(); pg.wait_for_function("location.pathname==='/signup'"); pg.wait_for_selector('#an')
        pg.fill('#an','T'); pg.fill('#ae',f't{random.randint(1,10**9)}@t.dev'); pg.fill('#ap','goodpass123'); pg.click('#af button')
        pg.wait_for_function("/\\/app\\/forms\\/.+\\/edit/.test(location.pathname)"); pg.wait_for_timeout(800); ok('Wedding' in pg.content(),tag+' new visitor: signs up and the wedding template opens')
        pg.goto(U+'/templates'); pg.wait_for_selector('.tgc'); pg.locator('[data-use=test]').click(); pg.wait_for_function("/\\/app\\/forms\\/.+\\/edit/.test(location.pathname)"); pg.wait_for_timeout(800)
        tok=pg.evaluate('localStorage.fs_token'); fs=json.loads(urllib.request.urlopen(urllib.request.Request(U+'/api/forms',headers={'Authorization':'Bearer '+tok})).read())['forms']
        q=[f for f in fs if f['title']=='Quick quiz'][0]; ok(q.get('quiz') and q['fields'][0].get('correct')=='Canberra',tag+' member: quiz template keeps the right answers')
        ok(not errs,tag+' no JS errors '+str(errs[:2])); ctx.close()
    br.close()
print(f"\n{R['p']} passed, {R['f']} failed")

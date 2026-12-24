# Calculator in the builder, live total on the form, total after sending and in results; domain card on the plan page.
# Starts its own server on :3993 (fake Shipvolta not needed: domain card shows "Coming soon" without a key).
import subprocess, time, json, urllib.request, shutil, os
from playwright.sync_api import sync_playwright
shutil.rmtree('/tmp/fscu', ignore_errors=True)
srv = subprocess.Popen(['node', 'server.js'], env={**os.environ, 'PORT': '3993', 'DATA_DIR': '/tmp/fscu'}, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
U = 'http://localhost:3993'; ok = lambda c, m: print(('PASS ' if c else 'FAIL ') + m)
def call(p, b=None, t=None, m=None):
  r = urllib.request.urlopen(urllib.request.Request(U + '/api/' + p, data=json.dumps(b).encode() if b is not None else None, method=m or ('POST' if b is not None else 'GET'), headers={'Content-Type': 'application/json', **({'Authorization': 'Bearer ' + t} if t else {})})); return json.load(r)
try:
  tok = call('register', {'email': 'calc@x.com', 'password': 'secret123', 'name': 'C'})['token']
  F = call('forms', {'template': 'blank'}, tok)['form']
  F['fields'] = [{'id': 'size', 'type': 'choice', 'label': 'Size', 'options': ['Small', 'Large']}, {'id': 'qty', 'type': 'number', 'label': 'How many?'}]
  call('forms/' + F['id'], F, tok, 'PUT')
  with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome'); pg = b.new_page(viewport={'width': 1300, 'height': 900}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.route('**/*', lambda r: r.abort() if ('fonts.g' in r.request.url or 'shipvolta' in r.request.url) else r.continue_())
    pg.goto(U); pg.evaluate(f"localStorage.setItem('fs_token','{tok}')"); keys = pg.evaluate("Object.keys(localStorage)")
    pg.goto(U + '/app/forms/' + F['id'] + '/edit'); pg.wait_for_selector('#clc', timeout=8000)
    pg.check('#clc'); pg.wait_for_selector('#clab'); pg.fill('#clab', 'Price'); pg.fill('#cpre', '£')
    pg.click('[data-q=size]'); pg.wait_for_selector('.q.on [data-pt]'); pg.fill('.q.on [data-pt="Small"]', '10'); pg.fill('.q.on [data-pt="Large"]', '20')
    pg.click('[data-q=qty]'); pg.wait_for_selector('.q.on [data-k=mul]'); pg.fill('.q.on [data-k=mul]', '5')
    pg.fill('#thx', 'Your price: {{total}}'); pg.wait_for_timeout(1500); pg.screenshot(path='/tmp/c_builder.png')
    G = call('forms/' + F['id'], None, tok)['form']; ok(G['calc'] and G['calc']['label'] == 'Price' and G['fields'][0].get('points') == {'Small': 10, 'Large': 20} and G['fields'][1].get('mul') == 5, 'builder saves the calculator')
    q = b.new_page(viewport={'width': 420, 'height': 860}); q.on('pageerror', lambda e: errs.append(str(e)))
    q.route('**/*', lambda r: r.abort() if ('fonts.g' in r.request.url or 'shipvolta' in r.request.url) else r.continue_())
    q.goto(U + '/f/' + G['slug']); q.click('#nx'); q.wait_for_timeout(500); ok('£0' in q.inner_text('#calcpill'), 'live total starts at £0')
    q.click('text=Large'); q.wait_for_timeout(700); ok('£20' in q.inner_text('#calcpill'), 'picking Large → £20')
    q.fill('[data-in]', '3'); q.wait_for_timeout(300); ok('£35' in q.inner_text('#calcpill'), '3 × 5 added → £35'); q.screenshot(path='/tmp/c_form.png')
    q.click('#sendb'); q.wait_for_selector('.done'); t = q.inner_text('.done'); ok('£35' in t and 'Your price: £35' in t, 'thank-you page shows the total'); q.screenshot(path='/tmp/c_done.png')
    pg.goto(U + '/app/forms/' + F['id'] + '/results'); pg.wait_for_selector('.stats'); ok('Average price' in pg.inner_text('.stats') and '£35' in pg.inner_text('.stats'), 'results show the average total')
    pg.click('#vt'); pg.wait_for_timeout(300); ok('£35' in pg.inner_text('#rv'), 'answers table shows the total')
    pg.goto(U + '/app/billing'); pg.wait_for_selector('#domcard'); pg.wait_for_timeout(600); ok('Coming soon' in pg.inner_text('#domcard'), 'domain card without a Shipvolta key')
    print('errs', errs)
finally:
  srv.kill()

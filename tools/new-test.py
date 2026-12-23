# Ranking, quiz score, password and payment questions, end to end in a browser, with a fake Stripe.
# Run: python3 tools/new-test.py   (starts its own server and fake Stripe)
import json, urllib.request, threading, http.server, subprocess, os, time, shutil, urllib.parse
from playwright.sync_api import sync_playwright
P = 3996; U = f'http://127.0.0.1:{P}'; R = []
def ok(c, m): R.append(bool(c)); print(('PASS ' if c else 'FAIL ') + m, flush=True)
S = {}
class Fake(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def _j(self, o, code=200): b = json.dumps(o).encode(); self.send_response(code); self.send_header('Content-Type', 'application/json'); self.end_headers(); self.wfile.write(b)
    def do_GET(self):
        if 'limit=' in self.path: return self._j({'data': []})
        if self.path == '/account': return self._j({'id': 'acct_1', 'email': 'shop@x.com'})
        for k, v in S.items():
            if k in self.path: return self._j(v)
        self._j({}, 404)
    def do_POST(self):
        f = urllib.parse.parse_qs(self.rfile.read(int(self.headers['content-length'])).decode())
        i = 'cs_f%d' % len(S); S[i] = {'id': i, 'payment_status': 'unpaid', 'metadata': {'response': f['metadata[response]'][0]}, 'amount_total': int(f['line_items[0][price_data][unit_amount]'][0]), 'currency': f['line_items[0][price_data][currency]'][0], 'payment_intent': 'pi_' + i, 'success': f['success_url'][0]}
        self._j({'id': i, 'url': 'https://checkout.stripe.com/pay/' + i})
threading.Thread(target=http.server.HTTPServer(('127.0.0.1', 4992), Fake).serve_forever, daemon=True).start()
shutil.rmtree('/tmp/fsn', ignore_errors=True)
srv = subprocess.Popen(['node', 'server.js'], env={**os.environ, 'PORT': str(P), 'DATA_DIR': '/tmp/fsn', 'PUBLIC_URL': U, 'STRIPE_API': 'http://127.0.0.1:4992/'}); time.sleep(.8)
def api(p, b=None, t='', method=None):
    r = urllib.request.Request(U + '/api/' + p, data=json.dumps(b).encode() if b is not None else None, method=method, headers={'Content-Type': 'application/json', 'Authorization': 'Bearer ' + t})
    try: return json.loads(urllib.request.urlopen(r).read())
    except urllib.error.HTTPError as e: return {'_s': e.code, **json.loads(e.read())}
tok = api('register', {'email': 'shop@x.com', 'password': 'secret123', 'name': 'Shop'})['token']
F = api('forms', {'template': 'blank'}, tok)['form']
fields = [{'id': 'nm', 'type': 'short', 'label': 'Your name', 'required': True}, {'id': 'cap', 'type': 'choice', 'label': 'Capital of France?', 'options': ['Paris', 'Rome'], 'correct': 'Paris', 'required': True},
          {'id': 'yn', 'type': 'yesno', 'label': 'Is the sea salty?', 'correct': 'Yes', 'required': True}, {'id': 'rk', 'type': 'ranking', 'label': 'Rank these', 'options': ['Price', 'Quality', 'Speed'], 'required': True}]
api('forms/' + F['id'], {'title': 'Quiz', 'fields': fields, 'quiz': True, 'password': 'open sesame'}, tok, 'PUT')
r = api('f/' + F['slug']); ok(r.get('locked') and 'fields' not in json.dumps(r), 'password hides the form')
r = api('f/' + F['slug'], {'answers': {'nm': 'x'}}); ok(r.get('_s') == 401, 'cannot submit without password')
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox']); ctx = b.new_context(viewport={'width': 1200, 'height': 860})
    ctx.route('**/*', lambda rt: rt.abort() if 'fonts.' in rt.request.url or 'saintmichael-apps' in rt.request.url else (rt.fulfill(body='<h1>Stripe</h1>', content_type='text/html') if rt.request.url.startswith('https://checkout.stripe.com') else rt.continue_()))
    ctx.set_default_timeout(8000); pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(U + '/f/' + F['slug']); pg.wait_for_selector('#pwi'); pg.fill('#pwi', 'wrong'); pg.click('#pwf .ok'); pg.wait_for_selector('#pwf:has-text("Wrong password")', timeout=5000); ok(True, 'wrong password message')
    pg.fill('#pwi', 'open sesame'); pg.click('#pwf .ok'); pg.wait_for_selector('#nx'); ok(True, 'right password opens the form')
    pg.click('#nx'); pg.fill('[data-in=nm]', 'Ana'); pg.keyboard.press('Enter'); pg.wait_for_selector('[data-op=cap]'); pg.click('[data-op=cap][data-v=Paris]'); pg.wait_for_selector('[data-op=yn]'); pg.click('[data-op=yn][data-v=No]')
    pg.wait_for_selector('.rank'); pg.click('[data-rk=rk][data-j="2"][data-d="-1"]'); pg.wait_for_timeout(100); ok(pg.inner_text('.rank li >> nth=1').find('Speed') >= 0, 'ranking arrows move items')
    pg.click('#sendb'); pg.wait_for_selector('.score'); ok(pg.inner_text('.score').replace('\n', ' ').startswith('1'), 'quiz score shown: ' + pg.inner_text('.score').replace('\n', ' '))
    rs = api('forms/' + F['id'] + '/responses', None, tok)['responses']; ok(rs[0]['score'] == 1 and rs[0]['max'] == 2 and rs[0]['answers']['rk'] == ['Price', 'Speed', 'Quality'], 'answer saved with score and ranking')
    # payment form
    F2 = api('forms', {'template': 'blank'}, tok)['form']
    api('forms/' + F2['id'], {'title': 'Order', 'fields': [{'id': 'em', 'type': 'email', 'label': 'Email', 'required': True}, {'id': 'pay', 'type': 'payment', 'label': 'Deposit', 'amount': 25, 'currency': 'gbp'}]}, tok, 'PUT')
    r = api('f/' + F2['slug'], {'answers': {'em': 'a@b.co'}}); ok(r.get('_s') == 400 and 'payments' in r.get('error', ''), 'no Stripe connected → clear error')
    r = api('me/stripe', {'key': 'sk_live_abcdefghijkl'}, tok); ok(r.get('ok') and r.get('account') == 'shop@x.com', 'owner connects Stripe')
    pg.goto(U + '/f/' + F2['slug']); pg.wait_for_selector('#nx'); pg.click('#nx'); pg.fill('[data-in=em]', 'buyer@x.com'); pg.keyboard.press('Enter'); pg.wait_for_selector('.paybox'); ok('£25.00' in pg.inner_text('.paybox'), 'payment question shows £25')
    pg.click('#sendb'); pg.wait_for_url('https://checkout.stripe.com/**'); ok(True, 'submit → Stripe checkout')
    cs = list(S.values())[-1]; ok(cs['amount_total'] == 2500 and cs['currency'] == 'gbp', 'charges £25.00')
    ok(len(api('forms/' + F2['id'] + '/responses', None, tok)['responses']) == 0, 'unpaid answer not shown to the owner')
    cs['payment_status'] = 'paid'; pg.goto(cs['success']); pg.wait_for_selector('.done h1:not(:has-text("Confirming"))', timeout=15000); ok('Thanks' in pg.inner_text('.done'), 'back from Stripe → thank-you')
    rs = api('forms/' + F2['id'] + '/responses', None, tok)['responses']; ok(len(rs) == 1 and rs[0]['paid']['amount'] == 25, 'paid answer reaches the owner')
    # owner screens
    pg.goto(U + '/'); pg.evaluate(f"localStorage.setItem('fs_tok', '{tok}')") if False else None
    for k in ['fs_token', 'fs_tok', 'token']: pg.evaluate(f"localStorage.setItem('{k}', '{tok}')")
    pg.goto(U + f"/app/forms/{F2['id']}/results"); pg.wait_for_timeout(1200); ok('Collected' in pg.inner_text('body'), 'results show money collected')
    pg.goto(U + f"/app/forms/{F['id']}/results"); pg.wait_for_timeout(1200); ok('Average score' in pg.inner_text('body') and 'average place' in pg.inner_text('body'), 'results show score and ranking summary')
    pg.screenshot(path='/tmp/fs-results.png', full_page=True)
    pg.goto(U + f"/app/forms/{F['id']}/edit"); pg.wait_for_timeout(1200); pg.click('[data-q=cap]'); pg.wait_for_timeout(200); ok(pg.locator('[data-k=correct]').count() == 1, 'editor: correct-answer picker in quiz mode')
    pg.screenshot(path='/tmp/fs-editor.png')
    ok(not errs, 'no JS errors ' + str(errs[:2]))
    b.close()
srv.kill(); print(f'\n{sum(R)} passed, {len(R) - sum(R)} failed')

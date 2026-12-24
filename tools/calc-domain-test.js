// Calculator (values per option, multiplied numbers, {{total}}) and custom domains through a fake Shipvolta API.
const { spawn } = require('child_process'), http = require('http'), fs = require('fs');
const PORT = 3992, B = 'http://127.0.0.1:' + PORT; let pass = 0, fail = 0; const ok = (c, m, x) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m + (c || x === undefined ? '' : ' — ' + JSON.stringify(x).slice(0, 220))); };
const SVD = {}; let auth = '';
const sv = http.createServer((q, r) => { let b = ''; q.on('data', c => b += c); q.on('end', () => { r.setHeader('Content-Type', 'application/json'); auth = q.headers.authorization; const u = q.url.replace('/api/v1/', '');
  if (q.headers.authorization !== 'Bearer svk_good') { r.statusCode = 401; return r.end('{"error":"Invalid API key."}'); }
  const rec = d => ({ domain: d.name, status: d.status, error: d.error, records: [{ type: 'TXT', name: '_shipvolta.' + d.name, value: 'sv-tok' }, { type: 'CNAME', name: d.name, value: 'formsmith.shipvolta.com' }] });
  if (q.method === 'POST' && u === 'domains') { const d = JSON.parse(b).domain; if (SVD[d]) { r.statusCode = 400; return r.end('{"error":"This domain is already connected to an app."}'); } SVD[d] = { name: d, status: 'pending', error: null, checks: 0 }; return r.end(JSON.stringify({ domain: rec(SVD[d]) })); }
  let m = u.match(/^domains\/([^/]+)\/verify$/); if (m) { const d = SVD[decodeURIComponent(m[1])]; d.checks++; if (d.checks > 1) { d.status = 'active'; d.error = null; } else d.error = 'TXT record not found yet.'; return r.end(JSON.stringify({ domain: rec(d) })); }
  m = u.match(/^domains\/([^/]+)$/); if (m && q.method === 'DELETE') { delete SVD[decodeURIComponent(m[1])]; return r.end('{"ok":true}'); }
  r.statusCode = 404; r.end('{}'); }); }).listen(4996);
fs.rmSync('/tmp/fscd', { recursive: true, force: true });
const srv = spawn('node', ['server.js'], { env: { ...process.env, PORT, DATA_DIR: '/tmp/fscd', PUBLIC_URL: B, SHIPVOLTA_API_KEY: 'svk_good', SHIPVOLTA_API: 'http://127.0.0.1:4996/api/v1/', ADMIN_EMAILS: 'boss@x.com' }, stdio: 'ignore' });
const j = async (p, o = {}, t, hdr = {}) => { const r = await fetch(B + '/api/' + p, { method: o.method || (o.body ? 'POST' : 'GET'), redirect: 'manual', headers: { 'Content-Type': 'application/json', ...(t ? { Authorization: 'Bearer ' + t } : {}), ...hdr }, body: o.body ? JSON.stringify(o.body) : undefined }); return { s: r.status, d: await r.json().catch(() => ({})) }; };
(async () => { await new Promise(r => setTimeout(r, 900));
  const reg = async e => (await j('register', { body: { email: e, password: 'secret123', name: 'X' } })).d.token;
  const T = await reg('ana@x.com'), T2 = await reg('bob@x.com');
  // ---- calculator ----
  let r = await j('forms', { body: { template: 'blank' } }, T); const F = r.d.form;
  const fields = [{ id: 'size', type: 'choice', label: 'Size', options: ['Small', 'Large'], points: { Small: 10, Large: 25, Nope: 99 } },
    { id: 'extras', type: 'multi', label: 'Extras', options: ['Cheese', 'Olives'], points: { Cheese: 2, Olives: 1.5 } },
    { id: 'qty', type: 'number', label: 'How many?', mul: 3 }, { id: 'ok', type: 'yesno', label: 'Delivery?', points: { Yes: 5 } }];
  r = await j('forms/' + F.id, { method: 'PUT', body: { ...F, fields, calc: { on: true, label: 'Price', prefix: '£', base: 1 }, thanks: 'Your price is {{total}}' } }, T);
  ok(r.s === 200 && r.d.form.calc && r.d.form.calc.label === 'Price', 'calculator saved', r.d);
  const fs2 = r.d.form.fields; ok(JSON.stringify(fs2[0].points) === '{"Small":10,"Large":25}' && fs2[2].mul === 3, 'option values kept, unknown options dropped');
  r = await j('f/' + F.slug); ok(r.d.form.calc && r.d.form.calc.prefix === '£' && r.d.form.fields[0].points, 'public form has the calculator');
  r = await j('f/' + F.slug, { body: { answers: { size: 'Large', extras: ['Cheese', 'Olives'], qty: '2', ok: 'Yes' } } });
  ok(r.s === 200 && r.d.calc && r.d.calc.value === 1 + 25 + 3.5 + 6 + 5 && r.d.calc.text === '£40.5', 'total = 1 + 25 + 3.5 + 2×3 + 5 = £40.5', r.d);
  r = await j('f/' + F.slug, { body: { answers: { size: 'Small' } } }); ok(r.d.calc.value === 11, 'total with fewer answers');
  r = await j('forms/' + F.id + '/responses', {}, T); ok(r.d.responses.length === 2 && r.d.responses.map(x => x.calc).sort().join() === '11,40.5', 'totals saved with the answers', r.d.responses && r.d.responses.map(x => x.calc));
  r = await j('forms/' + F.id, { method: 'PUT', body: { calc: { on: false } } }, T); ok(!r.d.form.calc, 'calculator can be switched off');
  r = await j('f/' + F.slug, { body: { answers: { size: 'Small' } } }); ok(!r.d.calc, 'no total when off');

  // ---- custom domain ----
  r = await j('me/domain', {}, T); ok(r.d.available && r.d.domain === null, 'custom domains available');
  r = await j('me/domain', { body: { domain: 'forms.ana.com' } }, T); ok(r.s === 402, 'custom domain needs Pro');
  // make Ana Pro directly in the data file
  srv.kill(); await new Promise(r => setTimeout(r, 400)); const db = JSON.parse(fs.readFileSync('/tmp/fscd/db.json')); const A = Object.values(db.users).find(u => u.email === 'ana@x.com'); A.plan = 'pro'; A.planUntil = Date.now() + 30 * 864e5; fs.writeFileSync('/tmp/fscd/db.json', JSON.stringify(db));
  const srv2 = spawn('node', ['server.js'], { env: { ...process.env, PORT, DATA_DIR: '/tmp/fscd', PUBLIC_URL: B, SHIPVOLTA_API_KEY: 'svk_good', SHIPVOLTA_API: 'http://127.0.0.1:4996/api/v1/' }, stdio: 'ignore' }); await new Promise(r => setTimeout(r, 900));
  r = await j('me/domain', { body: { domain: 'not a domain' } }, T); ok(r.s === 400, 'bad domain refused');
  r = await j('me/domain', { body: { domain: 'https://Forms.Ana.com/' } }, T); const D = r.d.domain; ok(r.s === 200 && D.name === 'forms.ana.com' && D.status === 'pending' && D.records.length === 2 && auth === 'Bearer svk_good', 'domain added on Shipvolta, DNS records shown', r.d);
  r = await j('me/domain/verify', { body: {} }, T); ok(r.d.domain.status === 'pending' && /TXT/.test(r.d.domain.error), 'first check: DNS not ready');
  r = await j('f/' + F.slug, {}, null, { 'X-Shipvolta-Domain': 'forms.ana.com' }); ok(r.s === 200, 'pending domain: nothing special yet');
  r = await j('me/domain/verify', { body: {} }, T); ok(r.d.domain.status === 'active', 'second check: live');
  r = await j('me', {}, T); ok(r.d.user.domain === 'forms.ana.com', 'account shows the live domain');
  const F2 = (await j('forms', { body: { template: 'blank' } }, T2)).d.form;
  r = await j('f/' + F.slug, {}, null, { 'X-Shipvolta-Domain': 'forms.ana.com' }); ok(r.s === 200, 'Ana\'s form opens on her domain');
  r = await j('f/' + F2.slug, {}, null, { 'X-Shipvolta-Domain': 'forms.ana.com' }); ok(r.s === 404, 'someone else\'s form does not open on her domain');
  let h = await fetch(B + '/', { redirect: 'manual', headers: { 'X-Shipvolta-Domain': 'forms.ana.com' } }); ok(h.status === 302 && h.headers.get('location') === '/f/' + F.slug, 'domain home opens her newest form', h.headers.get('location'));
  h = await fetch(B + '/app', { redirect: 'manual', headers: { 'X-Shipvolta-Domain': 'forms.ana.com' } }); ok(h.status === 302 && h.headers.get('location') === B + '/app', 'the app itself stays on Formsmith');
  h = await fetch(B + '/f/' + F.slug, { headers: { 'X-Shipvolta-Domain': 'forms.ana.com' } }); ok(h.status === 200 && /<html/i.test(await h.text()), 'form page loads on the domain');
  r = await j('me/domain', { method: 'PUT', body: { home: F2.slug } }, T); ok(r.s === 400, 'home must be your own form');
  const F3 = (await j('forms', { body: { template: 'contact' } }, T)).d.form; r = await j('me/domain', { method: 'PUT', body: { home: F.slug } }, T); ok(r.d.domain.home === F.slug, 'pick the home form');
  h = await fetch(B + '/', { redirect: 'manual', headers: { 'X-Shipvolta-Domain': 'forms.ana.com' } }); ok(h.headers.get('location') === '/f/' + F.slug, 'home goes to the picked form, not the newest');
  r = await j('me/domain', { body: { domain: 'forms.ana.com' } }, T2); ok(r.s === 402 || r.s === 400, 'another user cannot take it');
  r = await j('me/domain', { method: 'DELETE' }, T); ok(r.d.domain === null && !SVD['forms.ana.com'], 'remove domain (also on Shipvolta)');
  r = await j('f/' + F2.slug, {}, null, { 'X-Shipvolta-Domain': 'forms.ana.com' }); ok(r.s === 200, 'after removing, the header means nothing');
  console.log(`\n${pass} passed, ${fail} failed`); srv2.kill(); sv.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });

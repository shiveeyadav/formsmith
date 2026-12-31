// Formsmith front end: landing, sign in, forms dashboard, builder, share, results, billing, and the public form itself.
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let token = localStorage.getItem('fs_token'), ME = null, INFO = null;
function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove('on'), 2600); }
let FPW = ''; const money2 = (n, c) => new Intl.NumberFormat(undefined, { style: 'currency', currency: (c || 'usd').toUpperCase() }).format(n);
async function api(p, o = {}) { const r = await fetch('/api/' + p, { method: o.method || (o.body ? 'POST' : 'GET'), headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}), ...(FPW ? { 'X-Form-Password': FPW } : {}) }, body: o.body ? JSON.stringify(o.body) : undefined });
  const j = await r.json().catch(() => ({})); if (r.status === 401 && token && !p.startsWith('f/')) { token = null; localStorage.removeItem('fs_token'); go('/login'); } if (!r.ok) throw Object.assign(new Error(j.error || 'Something went wrong'), j, { status: r.status, field: j.field }); return j; }
function go(p) { history.pushState(null, '', p); route(); }
document.addEventListener('click', e => { const a = e.target.closest('a[data-nav]'); if (a && !e.metaKey && !e.ctrlKey) { e.preventDefault(); go(a.getAttribute('href')); } });
addEventListener('popstate', route);
const modal = h => { $('#mcard').innerHTML = h; $('#modal').classList.remove('hidden'); }, closeModal = () => $('#modal').classList.add('hidden');
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal') closeModal(); });
const LOGO = '<a class="logo" href="/" data-nav><img src="/icon.svg" alt="">Formsmith</a>';
const TYPE = { short: ['Short answer', '✏️'], long: ['Long answer', '📝'], email: ['Email', '✉️'], phone: ['Phone', '📞'], number: ['Number', '#'], choice: ['Multiple choice', '◉'], multi: ['Checkboxes', '☑'], dropdown: ['Dropdown', '▾'], yesno: ['Yes / No', '👍'], rating: ['Rating', '★'], scale: ['Opinion scale', '📊'], date: ['Date', '📅'], file: ['File upload', '📎'], signature: ['Signature', '✍️'], ranking: ['Ranking', '🔢'], payment: ['Payment', '💳'], statement: ['Statement', '💬'], matrix: ['Matrix (grid)', '▦'] };
const THEMES = { ink: ['#17142b', '#b8a6ff', 'Ink'], ocean: ['#0b3550', '#7fe3ff', 'Ocean'], forest: ['#123b2e', '#b6f07e', 'Forest'], sunset: ['#fff1e6', '#e8590c', 'Sunset'], grape: ['#2d0b4e', '#ffa8f3', 'Grape'], paper: ['#ffffff', '#4f2ee8', 'Paper'] };
const money = n => (INFO && INFO.currency === 'gbp' ? '£' : INFO && INFO.currency === 'eur' ? '€' : '$') + n;

// ---------- routes ----------
async function route() {
  const p = location.pathname; window.scrollTo(0, 0); closeModal();
  if (!INFO) INFO = await api('info').catch(() => ({ plans: [], templates: [] }));
  let m;
  if ((m = p.match(/^\/f\/([\w-]+)$/))) return publicForm(m[1]);
  if (p === '/login' || p === '/signup') return auth(p === '/signup');
  if (p === '/templates') return gallery();
  if (p === '/forgot' || p === '/reset') return forgot();
  if (p.startsWith('/app')) {
    if (!token) return go('/login');
    try { ME = (await api('me')).user; } catch (_) { return; }
    if ((m = p.match(/^\/app\/forms\/([\w-]+)\/(edit|share|results)$/))) return editor(m[1], m[2]);
    if (p === '/app/billing') return billing();
    return dashboard();
  }
  return landing();
}

// ---------- landing ----------
function landing() {
  const pro = (INFO.plans || []).find(x => x.id === 'pro') || { price: 19 };
  $('#view').innerHTML = `<header class="top">${LOGO}<nav><a class="btn ghost hide-s" href="/templates" data-nav>Templates</a><a class="btn ghost hide-s" href="#pricing">Pricing</a>${token ? '<a class="btn pri" href="/app" data-nav>My forms</a>' : '<a class="btn ghost" href="/login" data-nav>Sign in</a><a class="btn pri" href="/signup" data-nav>Start free</a>'}</nav></header>
  <section class="hero"><div><h1>Forms people <mark>actually</mark> enjoy filling in</h1><p>Ask one question at a time, like a conversation. More people finish your forms, and every answer lands in one tidy place.</p>
    <a class="btn pri big" href="${token ? '/app' : '/signup'}" data-nav>Make a form, it's free</a><p class="dim small" style="margin-top:12px">No card needed. Unlimited forms and answers, free.</p></div>
    <div class="demo" id="demo"><i class="pb"></i><span class="dn">2 →</span><h2>How did you hear about us?</h2><div class="ch"><b>A</b>A friend told me</div><div class="ch"><b>B</b>Instagram</div><div class="ch"><b>C</b>Google search</div><div class="ch"><b>D</b>Somewhere else</div></div></section>
  <section class="band"><h2 class="t">Everything you need, nothing you don't</h2><div class="grid3">
    <div class="tile"><div class="em">🎯</div><h3>One question at a time</h3><p>A calm, full-screen form that works with the keyboard: press Enter to move on, or A, B, C to answer.</p></div>
    <div class="tile"><div class="em">🔀</div><h3>Jump logic</h3><p>Show the right next question: if someone says "No" to coming, skip straight to the end.</p></div>
    <div class="tile"><div class="em">🎨</div><h3>Themes</h3><p>Six looks to match your brand, plus a classic all-on-one-page layout if you prefer.</p></div>
    <div class="tile"><div class="em">📊</div><h3>Answers summarised</h3><p>Charts for every question, the average for ratings, completion rate, and a table you can export to Excel.</p></div>
    <div class="tile"><div class="em">🔗</div><h3>Share anywhere</h3><p>A short link for WhatsApp and email, or embed the form right on your own website.</p></div>
    <div class="tile"><div class="em">⚡</div><h3>Ready-made templates</h3><p>Contact, feedback, RSVP, job application, event sign-up, quizzes, donations and more, ready in one click. <a href="/templates" data-nav>See all templates</a></p></div></div></section>
  <section class="band" id="pricing"><h2 class="t">Simple pricing</h2><div class="prices">
    <div class="price"><b>Free</b><div class="amt">${money(0)}</div><ul><li>Unlimited forms</li><li>Unlimited answers</li><li>All question types and logic</li><li>File uploads up to 10 MB and signatures</li><li>Hidden fields and answer recall</li><li>CSV export and email alerts</li></ul><a class="btn" href="/signup" data-nav style="width:100%">Start free</a></div>
    <div class="price pro"><b>Pro</b><div class="amt">${money(pro.price)}<small class="dim" style="font-size:16px">/month</small></div><ul><li>Everything in Free</li><li>Remove "Made with Formsmith"</li><li>Webhooks to Zapier, Make or your own system</li><li>File uploads up to 50 MB</li></ul><a class="btn pri" href="${token ? '/app/billing' : '/signup'}" data-nav style="width:100%">Go Pro</a></div></div></section>
  <footer class="foot">© ${new Date().getFullYear()} Formsmith · Made by Saint Michael Web Services Limited</footer>`;
  let k = 0; const chs = $$('#demo .ch'); clearInterval(window._demo); window._demo = setInterval(() => { if (!$('#demo')) return clearInterval(window._demo); chs.forEach((c, i) => c.classList.toggle('on', i === k % 4)); k++; }, 1100);
}

// ---------- sign in / up ----------
function forgot() {
  const t = new URLSearchParams(location.search).get('t'), reset = location.pathname === '/reset';
  $('#view').innerHTML = `<div class="auth"><form class="box" id="ff">${LOGO}<h1>${reset ? 'Choose a new password' : 'Forgot your password?'}</h1><p class="dim">${reset ? 'At least 8 characters.' : 'Type the e-mail you signed up with. We will send you a link to choose a new password.'}</p>
    ${reset ? '<label class="lb" for="fp">New password</label><input class="in" id="fp" type="password" required minlength="8" autocomplete="new-password">' : '<label class="lb" for="fe">Email</label><input class="in" id="fe" type="email" required autocomplete="email">'}
    <div class="err hidden" id="ferr" role="alert"></div><p class="hidden" id="fok" role="status"></p><button class="btn pri big">${reset ? 'Save new password' : 'Send me a link'}</button>
    <p class="dim small" style="margin-top:14px;text-align:center"><a href="/login" data-nav>Back to sign in</a></p></form></div>`;
  $('#ff').onsubmit = async e => { e.preventDefault(); const b = $('#ff button'); b.disabled = true; $('#ferr').classList.add('hidden');
    try { if (reset) { const j = await api('reset', { body: { t, password: $('#fp').value } }); token = j.token; localStorage.setItem('fs_token', token); go('/app'); }
      else { await api('forgot', { body: { email: $('#fe').value } }); $('#fok').textContent = 'If that e-mail has an account, a link is on its way. Check your inbox (and spam) in a minute.'; $('#fok').classList.remove('hidden'); b.disabled = false; } }
    catch (er) { $('#ferr').textContent = er.message; $('#ferr').classList.remove('hidden'); b.disabled = false; } };
}
function auth(up) {
  $('#view').innerHTML = `<div class="auth"><form class="box" id="af">${LOGO}<h1>${up ? 'Create your account' : 'Welcome back'}</h1><p class="dim">${up ? 'Free forever for small forms.' : 'Sign in to see your forms.'}</p>
    ${up ? '<label class="lb" for="an">Your name</label><input class="in" id="an" autocomplete="name">' : ''}
    <label class="lb" for="ae">Email</label><input class="in" id="ae" type="email" required autocomplete="email"><label class="lb" for="ap">Password</label><input class="in" id="ap" type="password" required minlength="${up ? 8 : 1}" autocomplete="${up ? 'new' : 'current'}-password" placeholder="${up ? 'At least 8 characters' : ''}">
    <div class="err hidden" id="aerr" role="alert"></div><button class="btn pri big">${up ? 'Create account' : 'Sign in'}</button>
    <p class="dim small" style="margin-top:14px;text-align:center">${up ? 'Already have an account? <a href="/login" data-nav>Sign in</a>' : 'New here? <a href="/signup" data-nav>Create an account</a><br><a href="/forgot" data-nav>Forgot password?</a>'}</p></form></div>`;
  $('#af').onsubmit = async e => { e.preventDefault(); const b = $('#af button'); b.disabled = true;
    try { const j = await api(up ? 'register' : 'login', { body: { email: $('#ae').value, password: $('#ap').value, name: up ? $('#an').value : undefined } }); token = j.token; localStorage.setItem('fs_token', token); const pend = localStorage.getItem('fs_tpl'); if (pend) { localStorage.removeItem('fs_tpl'); try { const f = await api('forms', { body: { template: pend } }); return go(`/app/forms/${f.form.id}/edit`); } catch (_) {} } go('/app'); }
    catch (er) { $('#aerr').textContent = er.message; $('#aerr').classList.remove('hidden'); b.disabled = false; } };
}

// ---------- template gallery (a public page people land on from search and ads) ----------
function gallery() {
  document.title = 'Free form templates | Formsmith';
  const T = INFO.templates.filter(t => t.id !== 'blank'), cats = [...new Set(T.map(t => t.cat || 'More'))], EM = { Business: '💼', Feedback: '💬', Events: '🎉', Marketing: '📣', Education: '🎓', HR: '🧑‍💼', Community: '🤝', More: '✨' };
  const icon = ty => (TYPE[ty] || ['', '•'])[1];
  $('#view').innerHTML = `<header class="top">${LOGO}<nav>${token ? '<a class="btn pri" href="/app" data-nav>My forms</a>' : '<a class="btn ghost" href="/login" data-nav>Sign in</a><a class="btn pri" href="/signup" data-nav>Start free</a>'}</nav></header>
    <section class="tg"><h1>Free form templates</h1><p class="lead">${T.length} ready-made forms and surveys. Pick one, change anything, share the link. Free, with unlimited answers.</p>
    <div class="tgf"><button class="on" data-c="">All</button>${cats.map(c => `<button data-c="${esc(c)}">${EM[c] || ''} ${esc(c)}</button>`).join('')}</div>
    <div class="tgg">${T.map(t => `<article class="tgc" data-cat="${esc(t.cat || 'More')}"><div class="tgh"><span>${EM[t.cat] || '✨'}</span><small>${esc(t.cat || '')}${t.quiz ? ' · graded quiz' : ''}</small></div><h3>${esc(t.title)}</h3><p class="dim">${esc(t.desc || t.intro || '')}</p>
      <ol class="tgq">${t.q.slice(0, 5).map(([ty, l]) => `<li><span aria-hidden="true">${icon(ty)}</span>${esc(l)}</li>`).join('')}${t.q.length > 5 ? `<li class="dim">+ ${t.q.length - 5} more</li>` : ''}</ol>
      <button class="btn pri" data-use="${t.id}">Use this template</button></article>`).join('')}</div>
    <p class="dim center" style="margin:30px 0">Don't see yours? <a href="${token ? '/app' : '/signup'}" data-nav>Start blank${INFO.ai ? ' or describe it and AI builds it' : ''}</a>.</p></section>`;
  $$('[data-c]').forEach(b => b.onclick = () => { $$('[data-c]').forEach(x => x.classList.toggle('on', x === b)); $$('.tgc').forEach(c => c.hidden = !!b.dataset.c && c.dataset.cat !== b.dataset.c); });
  $$('[data-use]').forEach(b => b.onclick = async () => { if (!token) { localStorage.setItem('fs_tpl', b.dataset.use); return go('/signup'); } b.disabled = true; try { const j = await api('forms', { body: { template: b.dataset.use } }); go(`/app/forms/${j.form.id}/edit`); } catch (e) { toast(e.message); b.disabled = false; } });
}

// ---------- app shell ----------
function shell(active, body) {
  const L = ME.limits, used = ME.usage, pct = Math.min(100, used / L.monthly * 100);
  $('#view').innerHTML = `<div class="app"><aside class="side">${LOGO}<a class="nv ${active === 'forms' ? 'on' : ''}" href="/app" data-nav>📋 My forms</a><a class="nv ${active === 'billing' ? 'on' : ''}" href="/app/billing" data-nav>💳 Plan</a>
    <div class="plan"><b>${ME.plan === 'pro' ? 'Pro' : 'Free'} plan</b>${used} of ${L.monthly.toLocaleString()} answers this month<div class="meter"><i style="width:${pct}%"></i></div>${ME.plan === 'pro' ? '' : '<a href="/app/billing" data-nav>Upgrade to Pro</a>'}<br><a href="#" id="lo" class="dim">Sign out</a></div></aside>
    <div><div class="mob">${LOGO}<nav><a class="btn sm ghost" href="/app" data-nav>Forms</a><a class="btn sm ghost" href="/app/billing" data-nav>Plan</a></nav></div><main class="main">${body}</main></div></div>`;
  $('#lo').onclick = async e => { e.preventDefault(); await api('logout', { body: {} }).catch(() => {}); token = null; localStorage.removeItem('fs_token'); go('/'); };
}

async function dashboard() {
  let F = []; try { F = (await api('forms')).forms; } catch (e) { return toast(e.message); }
  const rate = f => f.views ? Math.round(f.count / Math.max(f.views, f.count) * 100) + '% finish' : '';
  shell('forms', `<div class="ph"><h1>My forms</h1><button class="btn pri" id="nf">+ New form</button></div>
    ${F.length ? `<div class="cards">${F.map(f => `<a class="fc" href="/app/forms/${f.id}/edit" data-nav><div class="sw" style="background:${THEMES[f.theme][0]};color:${['sunset', 'paper'].includes(f.theme) ? '#17142b' : '#fff'};border-bottom:4px solid ${THEMES[f.theme][1]}">${esc(f.title)}</div>
      <div class="bd"><span><b>${f.count}</b> answers</span><span>${rate(f)}</span><span style="margin-left:auto" class="pill ${f.open ? '' : 'off'}">${f.open ? 'Open' : 'Closed'}</span></div></a>`).join('')}</div>`
      : `<div class="empty"><h2>Make your first form</h2><p class="dim">Start from a template or a blank page. It takes a minute.</p><br><button class="btn pri big" id="nf2">+ New form</button></div>`}`);
  const pick = () => modal(`<h3>New form</h3>${INFO.ai ? `<div class="aibox"><label class="lb" for="aip">✨ Describe your form and AI builds it</label><textarea class="in" id="aip" rows="3" maxlength="1000" placeholder="e.g. Booking form for my yoga class: name, email, which class, experience level, any injuries"></textarea><button class="btn pri" id="aigo">Build my form</button></div><p class="dim" style="margin-top:14px">Or start from a template. You can change everything.</p>` : '<p class="dim">Start from a template. You can change everything.</p>'}<div class="tpls">${INFO.templates.map(t => `<button class="tpl" data-t="${t.id}"><b>${esc(t.title)}</b><small>${t.n} question${t.n > 1 ? 's' : ''}</small></button>`).join('')}</div><button class="btn" onclick="closeModal()">Cancel</button>`) || $$('[data-t]').forEach(b => b.onclick = async () => { try { const j = await api('forms', { body: { template: b.dataset.t } }); closeModal(); go(`/app/forms/${j.form.id}/edit`); } catch (e) { closeModal(); toast(e.message); if (e.status === 402) go('/app/billing'); } });
  const pick2 = () => { pick(); const g = $('#aigo'); if (g) g.onclick = async () => { g.disabled = true; g.textContent = 'Building your form…'; try { const j = await api('forms/ai', { body: { prompt: $('#aip').value } }); closeModal(); toast('Here is your form. Change anything you like.'); go(`/app/forms/${j.form.id}/edit`); } catch (e) { g.disabled = false; g.textContent = 'Build my form'; toast(e.message); if (e.status === 402) { closeModal(); go('/app/billing'); } } }; };
  [$('#nf'), $('#nf2')].forEach(b => b && (b.onclick = pick2));
}

// ---------- builder ----------
let F = null, sel = null, saveT = null;
async function editor(fid, tab) {
  try { F = (await api('forms/' + fid)).form; } catch (e) { toast(e.message); return go('/app'); }
  const link = location.origin + '/f/' + F.slug;
  shell('forms', `<div class="ph" style="margin-bottom:8px"><input class="title-in" id="ttl" value="${esc(F.title)}" aria-label="Form title"></div>
    <div class="ph"><span class="saved" id="sv">All changes saved</span><span style="margin-left:auto"></span><a class="btn sm" href="/f/${F.slug}" target="_blank" rel="noopener">👁 Preview</a><button class="btn sm" id="cpl">🔗 Copy link</button><button class="btn sm ghost" id="more">⋯</button></div>
    <nav class="tabs"><a href="/app/forms/${F.id}/edit" data-nav class="${tab === 'edit' ? 'on' : ''}">Questions</a><a href="/app/forms/${F.id}/share" data-nav class="${tab === 'share' ? 'on' : ''}">Share</a><a href="/app/forms/${F.id}/results" data-nav class="${tab === 'results' ? 'on' : ''}">Results <span class="dim">${F.count}</span></a></nav><div id="tab"></div>`);
  $('#cpl').onclick = () => copy(link);
  $('#ttl').oninput = () => { F.title = $('#ttl').value; queue(); };
  $('#more').onclick = () => { modal(`<h3>${esc(F.title)}</h3><div style="display:grid;gap:8px;margin-top:12px"><button class="btn" id="dup">Duplicate form</button><button class="btn danger" id="del">Delete form and its answers</button><button class="btn ghost" onclick="closeModal()">Close</button></div>`);
    $('#dup').onclick = async () => { try { const j = await api(`forms/${F.id}/copy`, { body: {} }); closeModal(); toast('Copied'); go(`/app/forms/${j.form.id}/edit`); } catch (e) { toast(e.message); } };
    $('#del').onclick = async () => { if (!confirm('Delete this form and all its answers? This cannot be undone.')) return; await api('forms/' + F.id, { method: 'DELETE' }); closeModal(); toast('Form deleted'); go('/app'); }; };
  if (tab === 'share') return shareTab(link);
  if (tab === 'results') return results();
  sel = sel && F.fields.some(f => f.id === sel) ? sel : null; builder();
}
function copy(t) { navigator.clipboard.writeText(t).then(() => toast('Copied'), () => prompt('Copy this:', t)); }
function queue() { $('#sv') && ($('#sv').textContent = 'Saving…'); clearTimeout(saveT); saveT = setTimeout(saveNow, 500); }
async function saveNow() { clearTimeout(saveT); try { const j = await api('forms/' + F.id, { method: 'PUT', body: F }); F.fields = j.form.fields; $('#sv') && ($('#sv').textContent = 'All changes saved'); } catch (e) { $('#sv') && ($('#sv').textContent = 'Not saved'); toast(e.message); } }
const uid = () => Math.random().toString(36).slice(2, 7);
function builder() {
  const opts = f => ['choice', 'multi', 'dropdown', 'ranking', 'matrix'].includes(f.type);
  const targets = i => F.fields.slice(i + 1).map((x, k) => `<option value="${x.id}">${i + k + 2}. ${esc(x.label.slice(0, 40))}</option>`).join('') + '<option value="end">End of the form</option>';
  const answersFor = f => f.type === 'yesno' ? ['Yes', 'No'] : opts(f) ? f.options : f.type === 'rating' ? Array.from({ length: f.max }, (_, i) => String(i + 1)) : f.type === 'scale' ? Array.from({ length: f.max - f.min + 1 }, (_, i) => String(f.min + i)) : null;
  const qBody = (f, i) => `<div class="qbody">
    <label class="lb">Question</label><input class="in" data-k="label" value="${esc(f.label)}">${i > 0 ? `<p class="dim small" style="margin:4px 0 0">Tip: write <code>{{1}}</code> to show the answer to question 1, e.g. "Thanks {{1}}!"</p>` : ''}
    ${f.type === 'file' ? `<p class="dim small" style="margin:10px 0 0">People can upload one file (photos, PDFs, documents), up to ${ME && ME.plan === 'pro' ? 50 : 10} MB.</p>` : ''}${f.type === 'signature' ? '<p class="dim small" style="margin:10px 0 0">People sign with their finger or mouse. You get the signature as an image.</p>' : ''}
    <label class="lb">Description <span class="dim small">(optional)</span></label><input class="in" data-k="help" value="${esc(f.help || '')}">
    ${f.type === 'short' || f.type === 'long' ? `<label class="lb">Placeholder</label><input class="in" data-k="placeholder" value="${esc(f.placeholder || '')}">` : ''}
    ${opts(f) ? `<label class="lb">Options</label><div class="opts">${f.options.map((o, k) => `<div class="row"><input class="in" data-o="${k}" value="${esc(o)}"><button class="btn sm ghost" data-od="${k}" aria-label="Remove option">✕</button></div>`).join('')}</div><button class="btn sm" data-oa>+ Add option</button>${!['dropdown', 'ranking'].includes(f.type) ? `<label class="chk" style="margin-top:10px"><input type="checkbox" data-b="other" ${f.other ? 'checked' : ''}> Allow "Other" with their own answer</label>` : ''}` : ''}
    ${F.calc && F.calc.on && ['choice', 'multi', 'dropdown', 'yesno'].includes(f.type) ? `<label class="lb">Calculator values <span class="dim small">(added to ${esc(F.calc.label || 'Total')} when picked)</span></label><div class="cvals">${(f.type === 'yesno' ? ['Yes', 'No'] : f.options).map(o => `<label class="cval"><span>${esc(o)}</span><input class="in" type="number" step="any" data-pt="${esc(o)}" value="${(f.points || {})[o] ?? ''}" placeholder="0"></label>`).join('')}</div>` : ''}
    ${F.calc && F.calc.on && ['number', 'rating', 'scale'].includes(f.type) ? `<label class="lb">Calculator: multiply the answer by</label><input class="in" type="number" step="any" data-k="mul" value="${f.mul ?? ''}" placeholder="Leave empty to skip"><p class="dim small">E.g. a "How many people?" question × 25 adds £25 per person.</p>` : ''}
    ${F.quiz && ['choice', 'dropdown', 'yesno'].includes(f.type) ? `<label class="lb">Correct answer <span class="dim small">(quiz)</span></label><select class="in" data-k="correct"><option value="">No correct answer</option>${(f.type === 'yesno' ? ['Yes', 'No'] : f.options).map(o => `<option ${f.correct === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>` : ''}
    ${f.type === 'matrix' ? `<label class="lb">Columns <span class="dim small">(comma separated; the options above are the rows)</span></label><input class="in" data-cols value="${esc((f.cols || []).join(', '))}">` : ''}
    ${f.type === 'ranking' ? '<p class="dim small" style="margin:10px 0 0">People put these in order, from most to least important.</p>' : ''}
    ${f.type === 'payment' ? `<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px"><div><label class="lb">Amount</label><input class="in" type="number" min="0.5" step="0.01" data-k="amount" value="${f.amount || 10}"></div><div><label class="lb">Currency</label><select class="in" data-k="currency">${['usd', 'gbp', 'eur', 'inr', 'cad', 'aud'].map(c => `<option value="${c}" ${(f.currency || 'usd') === c ? 'selected' : ''}>${c.toUpperCase()}</option>`).join('')}</select></div></div>
      <p class="dim small" style="margin:10px 0 0">${ME && ME.pay && ME.pay.connected ? '✓ People pay you on Stripe when they press Submit. Their answer arrives once the payment is made.' : '⚠ <a href="/app/billing" data-nav>Connect your Stripe account</a> so people can pay.'}</p>` : ''}
    ${f.type === 'rating' ? `<label class="lb">Stars</label><select class="in" data-k="max">${[3, 5, 10].map(n => `<option ${f.max === n ? 'selected' : ''}>${n}</option>`).join('')}</select>` : ''}
    ${f.type === 'scale' ? `<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px"><div><label class="lb">From</label><select class="in" data-k="min"><option ${f.min === 0 ? 'selected' : ''}>0</option><option ${f.min === 1 ? 'selected' : ''}>1</option></select></div><div><label class="lb">To</label><select class="in" data-k="max">${[3, 4, 5, 6, 7, 8, 9, 10].map(n => `<option ${f.max === n ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
      <div><label class="lb">Low label</label><input class="in" data-k="lo" value="${esc(f.lo || '')}" placeholder="Not likely"></div><div><label class="lb">High label</label><input class="in" data-k="hi" value="${esc(f.hi || '')}" placeholder="Very likely"></div></div>` : ''}
    ${f.type === 'number' ? `<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px"><div><label class="lb">Smallest</label><input class="in" type="number" data-k="minV" value="${f.minV ?? ''}"></div><div><label class="lb">Biggest</label><input class="in" type="number" data-k="maxV" value="${f.maxV ?? ''}"></div></div>` : ''}
    ${answersFor(f) && i < F.fields.length ? `<div class="logic"><b class="small">Jump logic</b> <span class="dim small">Send people somewhere else depending on their answer</span>
      ${(f.logic || []).map((r, k) => `<div class="row"><span class="small">If the answer is</span><select class="in" data-li="${k}">${answersFor(f).map(a => `<option ${r.is === a ? 'selected' : ''}>${esc(a)}</option>`).join('')}</select><span class="small">go to</span><select class="in" data-lt="${k}">${targets(i).replace(`value="${r.to}"`, `value="${r.to}" selected`)}</select><button class="btn sm ghost" data-ld="${k}" aria-label="Remove rule">✕</button></div>`).join('')}
      <button class="btn sm" data-la style="margin-top:8px">+ Add a rule</button></div>` : ''}
    <div class="qtools">${f.type !== 'statement' ? `<label class="chk"><input type="checkbox" data-b="required" ${f.required ? 'checked' : ''}> Required</label>` : ''}<select class="in" data-ty style="width:auto">${Object.entries(TYPE).map(([k, [n]]) => `<option value="${k}" ${f.type === k ? 'selected' : ''}>${n}</option>`).join('')}</select>
      <span style="margin-left:auto"></span><button class="btn sm ghost" data-mv="-1" ${i === 0 ? 'disabled' : ''} aria-label="Move up">↑</button><button class="btn sm ghost" data-mv="1" ${i === F.fields.length - 1 ? 'disabled' : ''} aria-label="Move down">↓</button><button class="btn sm ghost" data-cp aria-label="Duplicate">⧉</button><button class="btn sm ghost danger" data-rm aria-label="Delete question">🗑</button></div></div>`;
  $('#tab').innerHTML = `<div class="build"><div><div id="qs">${F.fields.map((f, i) => `<div class="q ${sel === f.id ? 'on' : ''}" data-q="${f.id}"><div class="qh"><span class="qn">${i + 1}</span><span class="qt">${esc(f.label)}${f.required ? ' <span class="req">*</span>' : ''}</span>${(f.logic || []).length ? '<span class="ty">🔀 logic</span>' : ''}<span class="ty">${TYPE[f.type][1]} ${TYPE[f.type][0]}</span></div>${sel === f.id ? qBody(f, i) : ''}</div>`).join('')}</div>
      <div class="addbar"><b class="small" style="width:100%">Add a question</b>${Object.entries(TYPE).map(([k, [n, e]]) => `<button class="btn sm" data-add="${k}">${e} ${n}</button>`).join('')}</div></div>
    <aside class="panel"><h3>Welcome text</h3><textarea class="in" id="intro" rows="3" placeholder="Shown before the first question (optional)">${esc(F.intro || '')}</textarea>
      <h3 style="margin-top:16px">Layout</h3><select class="in" id="lay"><option value="focus" ${F.layout === 'focus' ? 'selected' : ''}>One question at a time</option><option value="classic" ${F.layout === 'classic' ? 'selected' : ''}>All questions on one page</option></select>
      <h3 style="margin-top:16px">Theme</h3><div class="themes">${Object.entries(THEMES).map(([k, [bg, ac, n]]) => `<button class="th ${F.theme === k ? 'on' : ''}" data-th="${k}" style="background:${bg};color:${ac}">${n}</button>`).join('')}</div>
      <h3 style="margin-top:16px">After sending</h3><textarea class="in" id="thx" rows="2">${esc(F.thanks || '')}</textarea><input class="in" id="red" placeholder="Or go to a web page: https://…" value="${esc(F.redirect || '')}" style="margin-top:8px">
      <h3 style="margin-top:16px">Settings</h3><label class="chk"><input type="checkbox" id="opn" ${F.closed ? '' : 'checked'}> Taking answers</label>
      <label class="lb">Stop after this many answers</label><input class="in" id="lim" type="number" min="0" placeholder="No limit" value="${F.limit || ''}">
      <label class="lb">Close on</label><input class="in" id="cat" type="date" value="${F.closeAt ? new Date(F.closeAt).toISOString().slice(0, 10) : ''}">
      <label class="chk" style="margin-top:12px"><input type="checkbox" id="ntf" ${F.notify ? 'checked' : ''}> Email me every new answer</label>
      <label class="chk" style="margin-top:8px"><input type="checkbox" id="cpy" ${F.copy ? 'checked' : ''}> Email people a copy of their answers <span class="dim small">(needs an Email question)</span></label>
      <label class="chk" style="margin-top:8px"><input type="checkbox" id="onc" ${F.once ? 'checked' : ''}> One answer per person</label>
      <label class="chk" style="margin-top:8px"><input type="checkbox" id="qz" ${F.quiz ? 'checked' : ''}> Quiz: mark correct answers and show the score at the end</label>
      <label class="chk" style="margin-top:8px"><input type="checkbox" id="clc" ${F.calc && F.calc.on ? 'checked' : ''}> Calculator: add up a total (price, points)</label>
      ${F.calc && F.calc.on ? `<div class="calcset"><div style="display:grid;grid-template-columns:1fr 1fr;gap:8px"><div><label class="lb">Name</label><input class="in" id="clab" value="${esc(F.calc.label || 'Total')}" maxlength="40"></div><div><label class="lb">Start at</label><input class="in" id="cbase" type="number" step="any" value="${F.calc.base || 0}"></div>
        <div><label class="lb">Before</label><input class="in" id="cpre" value="${esc(F.calc.prefix || '')}" maxlength="6" placeholder="£"></div><div><label class="lb">After</label><input class="in" id="csuf" value="${esc(F.calc.suffix || '')}" maxlength="12" placeholder="points"></div></div>
        <p class="dim small">Give options a value in each question. People see the total as they go and after sending; write <code>{{total}}</code> in any text to show it.</p></div>` : ''}
      <label class="lb">Password</label><input class="in" id="fpw" type="password" autocomplete="new-password" placeholder="${F.password ? 'Set · type a new one to change' : 'Anyone with the link can answer'}">${F.password ? '<button class="lnk small" id="fpwx">Remove password</button>' : ''}
      <h3 style="margin-top:16px">Hidden fields</h3><input class="in" id="hid" placeholder="source, campaign" value="${esc((F.hidden || []).join(', '))}"><p class="dim small">Track where answers come from: add <code>?source=newsletter</code> to your link and it's saved with each answer.</p>
      <h3 style="margin-top:16px">Webhook ${ME && ME.plan === 'pro' ? '' : '<span class="pill">Pro</span>'}</h3><input class="in" id="whk" placeholder="https://hooks.zapier.com/…" value="${esc(F.webhook || '')}" ${ME && ME.plan === 'pro' ? '' : 'disabled'}><p class="dim small">${ME && ME.plan === 'pro' ? 'Every answer is sent here as JSON, to connect Zapier, Make, Sheets or your own system.' : '<a href="/app/billing" data-nav>Go Pro</a> to send every answer to Zapier, Make or your own system.'}</p></aside></div>`;
  const re = () => builder();
  $$('[data-q]').forEach(el => el.addEventListener('click', e => { if (sel === el.dataset.q) return; sel = el.dataset.q; re(); setTimeout(() => { const i = $(`[data-q="${sel}"] [data-k=label]`); i && i.focus(); }, 0); }));
  const cur = () => F.fields.find(f => f.id === sel), idx = () => F.fields.findIndex(f => f.id === sel);
  $$('.q.on [data-k]').forEach(i => i.oninput = () => { const f = cur(), k = i.dataset.k; f[k] = ['max', 'min', 'amount'].includes(k) ? +i.value : k === 'mul' ? (i.value === '' ? undefined : +i.value) : ['minV', 'maxV'].includes(k) ? (i.value === '' ? undefined : +i.value) : i.value; if (k === 'label') $('.q.on .qt').innerHTML = esc(i.value) + (f.required ? ' <span class="req">*</span>' : ''); queue(); if (i.tagName === 'SELECT') re(); });
  $$('.q.on [data-b]').forEach(i => i.onchange = () => { cur()[i.dataset.b] = i.checked; queue(); });
  $$('.q.on [data-o]').forEach(i => i.oninput = () => { cur().options[+i.dataset.o] = i.value; queue(); });
  $$('.q.on [data-cols]').forEach(i => i.oninput = () => { cur().cols = i.value.split(',').map(x => x.trim()).filter(Boolean); queue(); });
  $$('.q.on [data-pt]').forEach(i => i.oninput = () => { const f = cur(); f.points = f.points || {}; if (i.value === '') delete f.points[i.dataset.pt]; else f.points[i.dataset.pt] = +i.value; queue(); });
  $$('.q.on [data-od]').forEach(b => b.onclick = () => { const f = cur(); if (f.options.length < 2) return toast('Keep at least one option'); f.options.splice(+b.dataset.od, 1); queue(); re(); });
  const oa = $('.q.on [data-oa]'); oa && (oa.onclick = () => { const f = cur(); f.options.push('Option ' + (f.options.length + 1)); queue(); re(); setTimeout(() => { const l = $$('.q.on [data-o]').pop(); l.focus(); l.select(); }, 0); });
  const la = $('.q.on [data-la]'); la && (la.onclick = () => { const f = cur(), i = idx(); f.logic = f.logic || []; const a = ({ yesno: 'No' })[f.type] || (f.options || [])[0] || String(f.min ?? 1); f.logic.push({ is: a, to: (F.fields[i + 2] || {}).id || 'end' }); queue(); re(); });
  $$('.q.on [data-li]').forEach(s => s.onchange = () => { cur().logic[+s.dataset.li].is = s.value; queue(); });
  $$('.q.on [data-lt]').forEach(s => s.onchange = () => { cur().logic[+s.dataset.lt].to = s.value; queue(); });
  $$('.q.on [data-ld]').forEach(b => b.onclick = () => { cur().logic.splice(+b.dataset.ld, 1); queue(); re(); });
  const ty = $('.q.on [data-ty]'); ty && (ty.onchange = () => { const f = cur(); f.type = ty.value; if (['choice', 'multi', 'dropdown', 'ranking', 'matrix'].includes(f.type) && !f.options) f.options = ['Option 1', 'Option 2']; if (f.type === 'matrix' && !f.cols) f.cols = ['Poor', 'OK', 'Good', 'Great']; if (f.type === 'payment') { f.amount = f.amount || 10; f.currency = f.currency || 'usd'; } if (f.type === 'rating') f.max = f.max && [3, 5, 10].includes(f.max) ? f.max : 5; if (f.type === 'scale') { f.min = 0; f.max = 10; } f.logic = []; if (f.type === 'statement') f.required = false; queue(); re(); });
  $$('.q.on [data-mv]').forEach(b => b.onclick = () => { const i = idx(), j = i + +b.dataset.mv; [F.fields[i], F.fields[j]] = [F.fields[j], F.fields[i]]; queue(); re(); });
  const cp = $('.q.on [data-cp]'); cp && (cp.onclick = () => { const i = idx(), c = { ...JSON.parse(JSON.stringify(cur())), id: uid(), logic: [] }; F.fields.splice(i + 1, 0, c); sel = c.id; queue(); re(); });
  const rm = $('.q.on [data-rm]'); rm && (rm.onclick = () => { if (F.fields.length < 2) return toast('A form needs at least one question'); const i = idx(), gone = sel; F.fields.splice(i, 1); F.fields.forEach(f => f.logic = (f.logic || []).filter(r => r.to !== gone)); sel = (F.fields[i] || F.fields[i - 1]).id; queue(); re(); });
  $$('[data-add]').forEach(b => b.onclick = () => { const t = b.dataset.add, f = { id: uid(), type: t, label: { statement: 'A few words before the next questions', file: 'Upload a file', signature: 'Please sign here', yesno: 'Do you agree?', rating: 'How would you rate it?', scale: 'How likely are you to recommend us?' }[t] || '', required: false, logic: [] };
    if (['choice', 'multi', 'dropdown'].includes(t)) f.options = ['Option 1', 'Option 2']; if (t === 'ranking') { f.options = ['Price', 'Quality', 'Speed']; f.label = 'Put these in order of importance'; } if (t === 'matrix') { f.options = ['Quality', 'Price', 'Service']; f.cols = ['Poor', 'OK', 'Good', 'Great']; f.label = 'How would you rate us on each of these?'; } if (t === 'payment') { f.amount = 10; f.currency = 'usd'; f.label = 'Payment'; f.required = true; } if (t === 'rating') f.max = 5; if (t === 'scale') { f.min = 0; f.max = 10; }
    F.fields.push(f); sel = f.id; queue(); re(); setTimeout(() => { const i = $(`[data-q="${sel}"] [data-k=label]`); i.scrollIntoView({ block: 'center' }); i.focus(); }, 0); });
  $('#intro').oninput = () => { F.intro = $('#intro').value; queue(); }; $('#lay').onchange = () => { F.layout = $('#lay').value; queue(); };
  $$('[data-th]').forEach(b => b.onclick = () => { F.theme = b.dataset.th; $$('[data-th]').forEach(x => x.classList.toggle('on', x === b)); queue(); });
  $('#thx').oninput = () => { F.thanks = $('#thx').value; queue(); }; $('#red').onchange = () => { F.redirect = $('#red').value.trim(); if (F.redirect && !/^https?:\/\//.test(F.redirect)) { toast('The web page must start with https://'); } queue(); };
  $('#opn').onchange = () => { F.closed = !$('#opn').checked; queue(); }; $('#lim').onchange = () => { F.limit = +$('#lim').value || 0; queue(); };
  $('#cat').onchange = () => { F.closeAt = $('#cat').value ? new Date($('#cat').value + 'T23:59:59').getTime() : 0; queue(); };
  $('#ntf').onchange = () => { F.notify = $('#ntf').checked; queue(); };
  $('#cpy').onchange = () => { F.copy = $('#cpy').checked; queue(); }; $('#onc').onchange = () => { F.once = $('#onc').checked; queue(); };
  $('#qz').onchange = () => { F.quiz = $('#qz').checked; queue(); re(); };
  $('#clc').onchange = () => { F.calc = $('#clc').checked ? { on: true, label: (F.calc && F.calc.label) || 'Total', prefix: (F.calc && F.calc.prefix) || '', suffix: (F.calc && F.calc.suffix) || '', base: (F.calc && F.calc.base) || 0 } : { on: false }; queue(); re(); };
  const cs = () => { F.calc = { on: true, label: $('#clab').value, prefix: $('#cpre').value, suffix: $('#csuf').value, base: +$('#cbase').value || 0 }; queue(); };
  ['#clab', '#cpre', '#csuf', '#cbase'].forEach(k => $(k) && ($(k).oninput = cs));
  $('#fpw').onchange = async () => { if (!$('#fpw').value) return; F.password = $('#fpw').value; await saveNow(); delete F.password; F.password = true; toast('Password set'); re(); };
  $('#fpwx') && ($('#fpwx').onclick = async () => { F.password = ''; await saveNow(); F.password = false; toast('Password removed'); re(); });
  $('#hid').onchange = () => { F.hidden = $('#hid').value.split(/[\s,]+/).map(x => x.trim().toLowerCase()).filter(Boolean); queue(); };
  $('#whk').onchange = () => { F.webhook = $('#whk').value.trim(); if (F.webhook && !/^https:\/\//.test(F.webhook)) toast('The webhook address must start with https://'); queue(); };
}

function shareTab(link) {
  const embed = `<iframe src="${link}?embed=1" width="100%" height="560" style="border:0;border-radius:12px" title="${esc(F.title)}"></iframe>`;
  if (ME && ME.domain) link = `https://${ME.domain}/f/${F.slug}`;
  $('#tab').innerHTML = `<div class="share"><div class="box"><h3>Share the link</h3><p class="dim small">Send it on WhatsApp, email or social media.</p><div class="cp" style="margin-top:10px"><input class="in" readonly value="${link}" id="lk"><button class="btn pri" id="c1">Copy</button></div>
      <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap"><a class="btn sm" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(F.title + ' ' + link)}">WhatsApp</a><a class="btn sm" href="mailto:?subject=${encodeURIComponent(F.title)}&body=${encodeURIComponent(link)}">Email</a><a class="btn sm" target="_blank" rel="noopener" href="${link}">Open</a></div></div>
    <div class="box"><h3>Put it on your website</h3><p class="dim small">Paste this where the form should appear.</p><code class="blk" id="em">${esc(embed)}</code><button class="btn sm" id="c2" style="margin-top:10px">Copy code</button></div>
    ${F.open ? '' : '<div class="box"><b>This form is closed.</b> <span class="dim">Turn on "Taking answers" in Questions → Settings to open it again.</span></div>'}</div>`;
  $('#c1').onclick = () => copy(link); $('#c2').onclick = () => copy(embed);
}

async function results() {
  let R; try { R = (await api(`forms/${F.id}/responses`)).responses; } catch (e) { return toast(e.message); }
  const Q = F.fields.filter(f => f.type !== 'statement' && f.type !== 'payment'), n = R.length, fin = F.views ? Math.round(n / Math.max(F.views, n) * 100) : 0;
  const avgT = n ? Math.round(R.reduce((s, r) => s + (r.secs || 0), 0) / n) : 0;
  const furl = v => `${location.origin}/files/${v.key}?t=${encodeURIComponent(token)}`;
  const show = v => Array.isArray(v) ? v.join(', ') : v && typeof v === 'object' ? (v.key ? v.name : Object.entries(v).map(([a, b]) => a + ': ' + b).join('; ')) : v ?? '';
  const cell = (f, v) => v && v.key ? (f.type === 'signature' ? `<a href="${furl(v)}" target="_blank" rel="noopener"><img class="sigimg" src="${furl(v)}" alt="Signature"></a>` : `<a href="${furl(v)}&dl=1">📎 ${esc(v.name)}</a>`) : esc(show(v));
  const HK = [...new Set(R.flatMap(r => Object.keys(r.hidden || {})))], QZ = R.some(r => r.max), PAY = R.some(r => r.paid), CL = !!(F.calc && F.calc.on), ctext = v => (F.calc.prefix || '') + (+v).toLocaleString('en-US', { maximumFractionDigits: 2 }) + (F.calc.suffix ? ' ' + F.calc.suffix : '');
  const bars = (rows, tot) => rows.map(([k, c]) => `<div class="bar"><span title="${esc(k)}">${esc(k)}</span><span class="t"><i style="width:${tot ? c / tot * 100 : 0}%"></i></span><span>${c} · ${tot ? Math.round(c / tot * 100) : 0}%</span></div>`).join('');
  const summary = f => { const vals = R.map(r => r.answers[f.id]).filter(v => v != null && v !== ''), got = vals.length;
    let body = `<p class="dim small">${got} of ${n} answered</p>`;
    if (['choice', 'multi', 'dropdown', 'yesno'].includes(f.type)) { const c = {}; (f.type === 'yesno' ? ['Yes', 'No'] : f.options).forEach(o => c[o] = 0); vals.flat().forEach(v => c[v] = (c[v] || 0) + 1); body += bars(Object.entries(c).sort((a, b) => b[1] - a[1]), got); }
    else if (['rating', 'scale', 'number'].includes(f.type)) { const nums = vals.map(Number), avg = nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : 0; body += `<div class="big">${nums.length ? avg.toFixed(1) : '–'}<small class="dim" style="font-size:16px"> average${f.type === 'rating' ? ` of ${f.max} ★` : ''}</small></div>`;
      if (f.type === 'scale' && f.min === 0 && f.max === 10 && nums.length) { const pro = nums.filter(x => x >= 9).length, det = nums.filter(x => x <= 6).length; body += `<p class="dim">NPS <b style="color:var(--ink)">${Math.round((pro - det) / nums.length * 100)}</b> · ${pro} promoters, ${det} detractors</p>`; }
      if (f.type !== 'number') { const c = {}; for (let k = f.type === 'rating' ? 1 : f.min; k <= f.max; k++) c[k] = 0; nums.forEach(v => c[v]++); body += bars(Object.entries(c).reverse(), got); } }
    else if (f.type === 'matrix') body += f.options.map(o => { const c = {}; (f.cols || []).forEach(x => c[x] = 0); let t = 0; vals.forEach(v => { if (v && v[o] != null) { c[v[o]] = (c[v[o]] || 0) + 1; t++; } }); return `<h4 style="margin:12px 0 4px">${esc(o)}</h4>` + bars(Object.entries(c), t); }).join('');
    else if (f.type === 'ranking') { const pos = {}; f.options.forEach(o => pos[o] = []); vals.forEach(v => (Array.isArray(v) ? v : []).forEach((o, j) => pos[o] && pos[o].push(j + 1))); body += `<ol class="texts">${Object.entries(pos).map(([o, p]) => [o, p.length ? p.reduce((a, b) => a + b, 0) / p.length : 99]).sort((a, b) => a[1] - b[1]).map(([o, a]) => `<li>${esc(o)} <span class="dim small">average place ${a === 99 ? '–' : a.toFixed(1)}</span></li>`).join('')}</ol>`; }
    else if (f.type === 'file' || f.type === 'signature') body += `<div class="texts">${vals.slice(0, 50).map(v => `<p>${cell(f, v)}</p>`).join('') || '<p class="dim">No answers yet</p>'}</div>`;
    else body += `<div class="texts">${vals.slice(0, 50).map(v => `<p>${esc(show(v))}</p>`).join('') || '<p class="dim">No answers yet</p>'}</div>`;
    return `<div class="sum"><h3>${esc(f.label)}</h3>${body}</div>`; };
  $('#tab').innerHTML = `<div class="stats"><div class="stat"><b>${F.views || 0}</b><small>Views</small></div><div class="stat"><b>${n}</b><small>Answers</small></div><div class="stat"><b>${fin}%</b><small>Finished</small></div>${CL && R.some(r => r.calc != null) ? `<div class="stat"><b>${esc(ctext(R.filter(r => r.calc != null).reduce((a, r) => a + r.calc, 0) / R.filter(r => r.calc != null).length))}</b><small>Average ${esc(F.calc.label.toLowerCase())}</small></div>` : ''}${QZ ? `<div class="stat"><b>${(R.filter(r => r.max).reduce((a, r) => a + r.score / r.max, 0) / Math.max(1, R.filter(r => r.max).length) * 100).toFixed(0)}%</b><small>Average score</small></div>` : ''}${PAY ? `<div class="stat"><b>${money2(R.reduce((a, r) => a + (r.paid ? r.paid.amount : 0), 0), (R.find(r => r.paid) || { paid: {} }).paid.currency)}</b><small>Collected</small></div>` : ''}<div class="stat"><b>${avgT >= 60 ? Math.round(avgT / 60) + 'm' : avgT + 's'}</b><small>Average time</small></div></div>
    <div class="ph"><div class="tabs" style="margin:0;border:0"><a href="#" class="on" id="vs">Summary</a><a href="#" id="vt">All answers</a></div><span style="margin-left:auto"></span><button class="btn sm" id="csv" ${n ? '' : 'disabled'}>⬇ Download CSV</button></div><div id="rv"></div>`;
  const funnel = () => { const st = F.starts || 0, rc = F.reach || {}; if (!st || !Object.keys(rc).length) return ''; const steps = F.fields.filter(f => f.type !== 'statement' || rc[f.id]).map(f => ({ f, n: Math.min(st, rc[f.id] || 0) })); let worst = null;
    steps.forEach((s, k) => { const next = k < steps.length - 1 ? steps[k + 1].n : n, lost = s.n - next; if (lost > 0 && (!worst || lost > worst.lost)) worst = { lost, s, prev: s.n }; });
    return `<div class="sum"><h3>Where people stop</h3><p class="dim small">${st} started · ${n} finished (${Math.round(n / st * 100)}%)${worst ? ` · most people leave at “${esc(worst.s.f.label.slice(0, 60))}” (${Math.round(worst.lost / Math.max(1, worst.prev) * 100)}% stop there)` : ''}</p>
      ${steps.map((s, k) => `<div class="bar"${worst && worst.s === s ? ' style="font-weight:700"' : ''}><span title="${esc(s.f.label)}">${k + 1}. ${esc(s.f.label || s.f.type)}</span><span class="t"><i style="width:${Math.round(s.n / st * 100)}%;${worst && worst.s === s ? 'background:#e5484d' : ''}"></i></span><span>${Math.round(s.n / st * 100)}%</span></div>`).join('')}
      <div class="bar"><span>Finished</span><span class="t"><i style="width:${Math.round(n / st * 100)}%;background:#16a34a"></i></span><span>${Math.round(n / st * 100)}%</span></div></div>`; };
  const sumV = () => { $('#rv').innerHTML = n ? funnel() + Q.map(summary).join('') : `<div class="empty"><h2>No answers yet</h2><p class="dim">Share your form and answers show up here as they come in.</p><br><a class="btn pri" href="/app/forms/${F.id}/share" data-nav>Share the form</a></div>`; };
  const tblV = () => { $('#rv').innerHTML = `<div class="tblw"><table class="tbl"><thead><tr><th>When</th>${QZ ? '<th>Score</th>' : ''}${CL ? `<th>${esc(F.calc.label)}</th>` : ''}${PAY ? '<th>Paid</th>' : ''}${Q.filter(f => f.type !== 'payment').map(f => `<th>${esc(f.label.slice(0, 40))}</th>`).join('')}${HK.map(k => `<th>${esc(k)}</th>`).join('')}<th></th></tr></thead><tbody>${R.map(r => `<tr><td>${new Date(r.at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</td>${QZ ? `<td>${r.max ? r.score + ' / ' + r.max : ''}</td>` : ''}${CL ? `<td>${r.calc != null ? esc(ctext(r.calc)) : ''}</td>` : ''}${PAY ? `<td>${r.paid ? money2(r.paid.amount, r.paid.currency) : ''}</td>` : ''}${Q.filter(f => f.type !== 'payment').map(f => `<td>${cell(f, r.answers[f.id])}</td>`).join('')}${HK.map(k => `<td>${esc((r.hidden || {})[k] || '')}</td>`).join('')}<td><button class="btn sm ghost danger" data-dr="${r.id}" aria-label="Delete answer">🗑</button></td></tr>`).join('')}</tbody></table></div>`;
    $$('[data-dr]').forEach(b => b.onclick = async () => { if (!confirm('Delete this answer?')) return; await api('responses/' + b.dataset.dr, { method: 'DELETE' }); toast('Deleted'); results(); }); };
  $('#vs').onclick = e => { e.preventDefault(); $('#vs').classList.add('on'); $('#vt').classList.remove('on'); sumV(); };
  $('#vt').onclick = e => { e.preventDefault(); $('#vt').classList.add('on'); $('#vs').classList.remove('on'); tblV(); };
  $('#csv').onclick = () => { const q = v => '"' + String(v ?? '').replace(/"/g, '""') + '"', rows = [['Submitted', ...(CL ? [F.calc.label] : []), ...Q.map(f => f.label), ...HK].map(q).join(','), ...R.map(r => [new Date(r.at).toISOString(), ...(CL ? [r.calc ?? ''] : []), ...Q.map(f => { const v = r.answers[f.id]; return v && v.key ? furl(v) : show(v); }), ...HK.map(k => (r.hidden || {})[k] || '')].map(q).join(','))];
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + rows.join('\r\n')], { type: 'text/csv' })); a.download = F.title.replace(/[^\w ]+/g, '').trim().replace(/ +/g, '-').toLowerCase() + '-answers.csv'; a.click(); };
  sumV();
}

async function billing() {
  const q = new URLSearchParams(location.search);
  if (q.get('paid')) { try { await api('billing/confirm', { body: { session: q.get('paid') } }); ME = (await api('me')).user; toast('Welcome to Pro! 🎉'); } catch (e) { toast(e.message); } history.replaceState(null, '', '/app/billing'); }
  const pro = INFO.plans.find(x => x.id === 'pro');
  shell('billing', `<div class="ph"><h1>Your plan</h1></div><div class="prices">
    <div class="price ${ME.plan === 'free' ? 'pro' : ''}"><b>Free</b><div class="amt">${money(0)}</div><ul><li>Unlimited forms and answers</li><li>All question types and logic</li><li>Uploads up to 10 MB, signatures</li></ul>${ME.plan === 'free' ? '<span class="pill">Your plan</span>' : ''}</div>
    <div class="price ${ME.plan === 'pro' ? 'pro' : ''}"><b>Pro</b><div class="amt">${money(pro.price)}<small class="dim" style="font-size:16px">/month</small></div><ul><li>Everything in Free</li><li>No Formsmith branding</li><li>Webhooks</li><li>Uploads up to 50 MB</li></ul>
      ${ME.plan === 'pro' ? `<span class="pill">Your plan</span> <span class="dim small">until ${new Date(ME.planUntil).toLocaleDateString()}</span><br><br><button class="btn sm" id="cn">Cancel at the end of the month</button>` : `<button class="btn pri" id="up" style="width:100%">Upgrade to Pro</button>${INFO.payments ? '' : '<p class="dim small" style="margin-top:8px">Online payment is being set up.</p>'}`}</div></div>
    <div class="card" style="margin-top:22px;padding:20px" id="domcard"><h3>🌐 Your own domain</h3><p class="dim">Loading…</p></div>
    <div class="card" style="margin-top:22px;padding:20px"><h3>💳 Take payments in your forms</h3>${ME.pay && ME.pay.connected ? `<p>✓ Stripe connected${ME.pay.account ? ' to <b>' + esc(ME.pay.account) + '</b>' : ''}${ME.pay.test ? ' (test mode)' : ''}. Add a <b>Payment</b> question to any form: people pay you when they submit, and the money goes straight to your Stripe account.</p><button class="btn sm" id="sdis">Disconnect</button>`
      : `<p class="dim">Sell products, take deposits or registration fees. Paste a <b>secret key</b> from your Stripe account (Developers → API keys). A restricted key works if it can write Checkout Sessions.</p><div style="display:flex;gap:8px;margin-top:8px"><input class="in" id="skey" type="password" autocomplete="off" placeholder="sk_live_… or rk_live_…" aria-label="Stripe secret key"><button class="btn pri" id="sconn">Connect</button></div><p class="dim small" id="smsg"></p>`}</div>`);
  domainCard();
  $('#sconn') && ($('#sconn').onclick = async () => { $('#smsg').textContent = 'Checking with Stripe…'; try { await api('me/stripe', { body: { key: $('#skey').value } }); ME = (await api('me')).user; toast('Stripe connected'); billing(); } catch (e) { $('#smsg').textContent = '⚠ ' + e.message; } });
  $('#sdis') && ($('#sdis').onclick = async () => { if (!confirm('Disconnect Stripe? Forms with a payment question stop taking answers until you connect again.')) return; await api('me/stripe', { body: { key: '' } }); ME = (await api('me')).user; billing(); });
  $('#up') && ($('#up').onclick = async () => { $('#up').disabled = true; try { location.href = (await api('billing/checkout', { body: {} })).url; } catch (e) { toast(e.message); $('#up').disabled = false; } });
  $('#cn') && ($('#cn').onclick = async () => { if (!confirm('Cancel Pro? You keep it until the end of this month.')) return; try { await api('billing/cancel', { body: {} }); toast('Pro ends at the end of this month'); } catch (e) { toast(e.message); } });
}

// ---------- the public form ----------
async function publicForm(slug) {
  let form; try { form = (await api('f/' + slug + '?view=1')).form; } catch (e) { if (e.locked) { $('#view').innerHTML = `<div class="fz" data-t="${esc(e.theme || 'ink')}"><div class="stage"><form class="slide" id="pwf"><div class="em">🔒</div><h1>${esc(e.title)}</h1><p class="help">${FPW ? 'Wrong password. Try again.' : 'This form is protected. Enter the password to open it.'}</p><input type="password" id="pwi" placeholder="Password" autocomplete="off" required><div class="go"><button class="ok">Open</button></div></form></div></div>`;
      $('#pwi').focus(); $('#pwf').onsubmit = ev => { ev.preventDefault(); FPW = $('#pwi').value; publicForm(slug); }; return; }
    $('#view').innerHTML = `<div class="fz" data-t="paper"><div class="stage"><div class="slide done"><div class="em">🔍</div><h1>This form doesn't exist</h1><p class="help">Check the link, or ask whoever sent it.</p></div></div></div>`; return; }
  document.title = form.title; const embed = new URLSearchParams(location.search).get('embed');
  const thanksHTML = j => `<div class="stage"><div class="slide done"><div class="em">🎉</div>${j.max ? `<div class="score"><b>${j.score}</b><span>/ ${j.max}</span></div><p class="help">${j.score === j.max ? 'Perfect score!' : j.score / j.max >= .6 ? 'Nicely done!' : 'Thanks for taking the quiz.'}</p>` : ''}${j.calc ? `<div class="score calc"><span>${esc(j.calc.label)}</span><b>${esc(j.calc.text)}</b></div>` : ''}<h1>${esc(j.thanks || 'Thanks! Your answers have been sent.').replace(/\{\{\s*total\s*\}\}/gi, j.calc ? esc(j.calc.text) : '')}</h1>${form.branding ? '<p class="help" style="margin-top:22px">Make a form like this in a minute. <a href="/" style="color:var(--fac)">Try Formsmith free</a></p>' : ''}</div></div>`;
  const paidId = new URLSearchParams(location.search).get('paid');
  if (paidId) { $('#view').innerHTML = `<div class="fz" data-t="${form.theme}"><div class="stage"><div class="slide done"><div class="em">💳</div><h1>Confirming your payment…</h1></div></div></div>`; let j = null, msg = '';
    for (let k = 0; k < 5; k++) { try { j = await api('f/' + slug + '/paid', { body: { response: paidId } }); break; } catch (e) { msg = e.message; if (e.status !== 402) break; await new Promise(r => setTimeout(r, 2000)); } }
    history.replaceState(null, '', location.pathname); if (j) { if (j.redirect) { location.href = j.redirect; return; } $('#view').innerHTML = `<div class="fz" data-t="${form.theme}">${thanksHTML(j)}</div>`; return; } toast(msg); }
  const A = {}, t0 = Date.now(); let started = false, i = -1, dir = 1, err = '';
  // one answer per person: a random id kept on this device
  let DEV = ''; try { DEV = localStorage.getItem('fs_dev') || ''; if (!DEV) { DEV = Array.from(crypto.getRandomValues(new Uint8Array(16)), x => x.toString(16).padStart(2, '0')).join(''); localStorage.setItem('fs_dev', DEV); } } catch (_) {}
  if (form.once && !embed) { try { if (localStorage.getItem('fs_done_' + slug)) return root(`<div class="stage"><div class="slide done"><div class="em">✅</div><h1>You have already answered</h1><p class="help">This form takes one answer per person. Thank you!</p></div></div>`); } catch (_) {} }
  // pre-fill from the link: ?q=<question id or the question's words>=value, e.g. ?email=ana@x.com
  { const sp = new URLSearchParams(location.search), norm = x => String(x).toLowerCase().replace(/[^a-z0-9]+/g, ''); for (const [k, v] of sp) { const f = form.fields.find(q => q.id === k || norm(q.label) === norm(k) || (q.type === norm(k) && ['email', 'phone'].includes(q.type))); if (f && v && ['short', 'long', 'email', 'phone', 'number', 'date', 'url'].includes(f.type)) A[f.id] = f.type === 'number' ? +v : v; else if (f && v && ['choice', 'dropdown'].includes(f.type) && (f.options || []).includes(v)) A[f.id] = v; } }
  // progress is kept on this device, so someone who leaves halfway finds their answers when they come back
  const PK = 'fs_prog_' + slug, keep = f => !['file', 'signature', 'payment'].includes(f.type);
  try { const old = JSON.parse(localStorage.getItem(PK) || 'null'); if (old && Date.now() - old.at < 30 * 864e5) { let n = 0; for (const f of form.fields) if (keep(f) && old.a[f.id] != null) { A[f.id] = old.a[f.id]; n++; } if (n) setTimeout(() => toast('Welcome back. Your answers so far are saved on this device.'), 400); } } catch (_) {}
  const progT = setInterval(() => { try { const a = {}; for (const f of form.fields) if (keep(f) && A[f.id] != null && A[f.id] !== '') a[f.id] = A[f.id]; if (Object.keys(a).length) localStorage.setItem(PK, JSON.stringify({ at: Date.now(), a })); } catch (_) {} }, 1500);
  const forget = () => { clearInterval(progT); try { localStorage.removeItem(PK); } catch (_) {} };
  const qp = new URLSearchParams(location.search), HID = Object.fromEntries((form.hidden || []).map(k => [k, qp.get(k) || '']).filter(([, v]) => v));
  // answer recall: {{2}} shows the answer to question 2
  const CALC = form.calc, calcNow = () => { if (!CALC) return null; let t = CALC.base || 0; for (const q of form.fields) { const a = A[q.id]; if (a == null || a === '') continue; if (q.points) for (const x of [].concat(a)) t += q.points[x] || 0; if (q.mul && isFinite(+a)) t += +a * q.mul; } return Math.round(t * 100) / 100; };
  const pill = () => { if (!CALC) return; let el = $('#calcpill'); const host = $('.fz'); if (!host) return; if (!el) { el = document.createElement('div'); el.id = 'calcpill'; el.className = 'calcpill'; host.appendChild(el); } el.innerHTML = `${esc(CALC.label)} <b>${esc(calcText(calcNow()))}</b>`; };
  if (CALC) document.addEventListener('input', () => setTimeout(pill, 0));
  const calcText = v => (CALC.prefix || '') + (+v).toLocaleString('en-US', { maximumFractionDigits: 2 }) + (CALC.suffix ? ' ' + CALC.suffix : '');
  const pipe = t => esc(t).replace(/\{\{\s*total\s*\}\}/gi, () => CALC ? esc(calcText(calcNow())) : '').replace(/\{\{\s*(\d{1,3})\s*\}\}/g, (m0, n) => { const q = form.fields[+n - 1], v = q && A[q.id]; return v == null || v === '' ? '…' : esc(Array.isArray(v) ? v.join(', ') : v && v.name ? v.name : String(v)); });
  const qs = () => { const seen = [], idx = Object.fromEntries(form.fields.map((f, k) => [f.id, k])); let k = 0, g = 0;
    while (k < form.fields.length && g++ < 500) { const f = form.fields[k]; seen.push(f); const a = A[f.id], vals = Array.isArray(a) ? a : [a]; const r = (f.logic || []).find(r => vals.some(x => String(x ?? '').toLowerCase() === r.is.toLowerCase())); if (r) { if (r.to === 'end') break; if (idx[r.to] > k) { k = idx[r.to]; continue; } } k++; } return seen; };
  const check = f => { if (f.type === 'ranking' && !Array.isArray(A[f.id])) A[f.id] = f.options.slice(); if (f.type === 'payment') return ''; if (UP && UP[f.id]) return 'Please wait, still uploading'; const v = A[f.id], empty = v == null || v === '' || (Array.isArray(v) && !v.length) || (f.type === 'matrix' && !Object.keys(v || {}).length); if (empty) return f.required ? 'Please fill this in' : ''; if (f.type === 'matrix' && f.required && f.options.some(o => !v[o])) return 'Please answer every row';
    if (f.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) return 'Hmm… that email doesn\'t look right';
    if (f.type === 'phone' && !/^[+\d][\d\s().-]{5,}$/.test(v)) return 'Please enter a phone number';
    if (f.type === 'number') { if (!isFinite(+v)) return 'Please enter a number'; if (f.minV != null && +v < f.minV) return `The smallest number is ${f.minV}`; if (f.maxV != null && +v > f.maxV) return `The biggest number is ${f.maxV}`; } return ''; };
  const branding = form.branding && !embed ? '<a class="brand" href="/" target="_blank" rel="noopener">Made with Formsmith</a>' : '';
  const root = c => { $('#view').innerHTML = `<div class="fz" data-t="${form.theme}">${c}${branding}</div>`; };
  const SEEN = new Set(); const start = () => { if (!started) { started = true; fetch('/api/f/' + slug + '/start', { method: 'POST' }); } };
  const answerUI = (f, k) => { const v = A[f.id], L = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    switch (f.type) {
      case 'long': return `<textarea data-in="${f.id}" placeholder="${esc(f.placeholder || 'Type your answer here…')}">${esc(v || '')}</textarea>`;
      case 'choice': case 'multi': { const arr = [].concat(v || []), other = arr.find(x => !f.options.includes(x));
        return f.options.map((o, j) => `<button class="opt ${arr.includes(o) ? 'on' : ''}" data-op="${f.id}" data-v="${esc(o)}"><span class="k">${L[j]}</span>${esc(o)}</button>`).join('') + (f.other ? `<div class="opt ${other != null ? 'on' : ''}"><span class="k">${L[f.options.length]}</span><input data-oth="${f.id}" placeholder="Other…" value="${esc(other || '')}"></div>` : '') + (f.type === 'multi' ? '<p class="hint">Choose as many as you like</p>' : ''); }
      case 'dropdown': return `<select class="sel" data-in="${f.id}"><option value="">Choose…</option>${f.options.map(o => `<option ${v === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
      case 'yesno': return ['Yes', 'No'].map((o, j) => `<button class="opt ${v === o ? 'on' : ''}" data-op="${f.id}" data-v="${o}" style="max-width:200px"><span class="k">${o[0]}</span>${o}</button>`).join('');
      case 'rating': return `<div class="stars">${Array.from({ length: f.max }, (_, j) => `<button class="star ${v >= j + 1 ? 'on' : ''}" data-st="${f.id}" data-v="${j + 1}" aria-label="${j + 1} star${j ? 's' : ''}">★</button>`).join('')}</div>`;
      case 'scale': return `<div class="scale">${Array.from({ length: f.max - f.min + 1 }, (_, j) => `<button class="${v === f.min + j ? 'on' : ''}" data-sc="${f.id}" data-v="${f.min + j}">${f.min + j}</button>`).join('')}</div>${f.lo || f.hi ? `<div class="scale-l"><span>${esc(f.lo)}</span><span>${esc(f.hi)}</span></div>` : ''}`;
      case 'statement': return '';
      case 'matrix': { const o = v && typeof v === 'object' ? v : {}; return `<div class="mx" role="table" style="--n:${f.cols.length}"><div class="mxr mxh" role="row"><span></span>${f.cols.map(c => `<span role="columnheader">${esc(c)}</span>`).join('')}</div>${f.options.map(r => `<div class="mxr" role="row"><span class="mxl" role="rowheader">${esc(r)}</span>${f.cols.map(c => `<button type="button" class="mxc ${o[r] === c ? 'on' : ''}" data-mx="${f.id}" data-r="${esc(r)}" data-v="${esc(c)}" aria-label="${esc(r)}: ${esc(c)}" aria-pressed="${o[r] === c}"><i></i><em>${esc(c)}</em></button>`).join('')}</div>`).join('')}</div>`; }
      case 'ranking': { const arr = Array.isArray(v) && v.length === f.options.length ? v : f.options.slice(); A[f.id] = A[f.id] || null;
        return `<ol class="rank">${arr.map((o, j) => `<li><span class="k">${j + 1}</span><span class="rt">${esc(o)}</span><button data-rk="${f.id}" data-j="${j}" data-d="-1" ${j === 0 ? 'disabled' : ''} aria-label="Move ${esc(o)} up">↑</button><button data-rk="${f.id}" data-j="${j}" data-d="1" ${j === arr.length - 1 ? 'disabled' : ''} aria-label="Move ${esc(o)} down">↓</button></li>`).join('')}</ol><p class="hint">${v ? '✓ Order saved' : 'Use the arrows to put them in order, then press OK'}</p>`; }
      case 'payment': return `<div class="paybox"><div><b>${money2(f.amount, f.currency)}</b><span class="hint">Paid securely with Stripe when you press ${esc(form.button || 'Submit')}</span></div><span class="cards">💳</span></div>`;
      case 'file': return v && v.key ? `<div class="filebox"><span>📎 ${esc(v.name)} <small>(${v.size >= 1048576 ? (v.size / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(v.size / 1024)) + ' KB'})</small></span><button class="lnk" data-frm="${f.id}">Remove</button></div>`
        : `<label class="filebox drop"><input type="file" data-file="${f.id}" hidden><span>📎 <b>Choose a file</b> or drop it here</span><small>Up to ${form.upload || 10} MB</small></label><div class="hint" data-fst="${f.id}"></div>`;
      case 'signature': return v && v.key ? `<div class="filebox"><span>✍️ Signed</span><button class="lnk" data-frm="${f.id}">Sign again</button></div>`
        : `<div class="sig"><canvas data-sig="${f.id}" width="600" height="200" aria-label="Sign here with your finger or mouse"></canvas><div class="sigbar"><span class="hint">Sign above</span><button class="lnk" data-sclr="${f.id}">Clear</button></div></div><div class="hint" data-fst="${f.id}"></div>`;
      default: return `<input type="${{ email: 'email', phone: 'tel', number: 'number', date: 'date' }[f.type] || 'text'}" data-in="${f.id}" value="${esc(v ?? '')}" placeholder="${esc(f.placeholder || { email: 'name@example.com', phone: '+44 7700 900123', number: 'Type a number' }[f.type] || 'Type your answer here…')}" ${f.type === 'number' ? 'inputmode="decimal"' : ''}>`;
    } };
  const UP = {}; let rerender = () => {};
  const upload = async (f, name, data) => { const st = $(`[data-fst="${f.id}"]`); UP[f.id] = true; st && (st.textContent = 'Uploading…');
    try { const j = await api('f/' + slug + '/upload', { body: { field: f.id, name, data } }); A[f.id] = j.file; start(); return true; }
    catch (e) { st && (st.textContent = '⚠ ' + e.message); return false; } finally { delete UP[f.id]; } };
  const pickFile = async (f, file) => { if (!file) return; const lim = (form.upload || 10) * 1048576, st = $(`[data-fst="${f.id}"]`);
    if (file.size > lim) { st && (st.textContent = `⚠ That file is ${(file.size / 1048576).toFixed(1)} MB. Files can be up to ${form.upload || 10} MB.`); return; }
    const data = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(file); });
    if (await upload(f, file.name, data)) rerender(); };
  const bind = (after) => {
    $$('[data-file]').forEach(el => { const f = form.fields.find(x => x.id === el.dataset.file), box = el.closest('.filebox');
      el.onchange = () => pickFile(f, el.files[0]);
      box.ondragover = e => { e.preventDefault(); box.classList.add('over'); }; box.ondragleave = () => box.classList.remove('over');
      box.ondrop = e => { e.preventDefault(); box.classList.remove('over'); pickFile(f, e.dataTransfer.files[0]); }; });
    $$('[data-frm]').forEach(b => b.onclick = e => { e.preventDefault(); delete A[b.dataset.frm]; rerender(); });
    $$('[data-rk]').forEach(b => b.onclick = e => { e.preventDefault(); start(); const f = form.fields.find(x => x.id === b.dataset.rk), arr = (Array.isArray(A[f.id]) ? A[f.id] : f.options).slice(), j = +b.dataset.j, k = j + +b.dataset.d; [arr[j], arr[k]] = [arr[k], arr[j]]; A[f.id] = arr; rerender(); });
    $$('[data-sig]').forEach(cv => { const f = form.fields.find(x => x.id === cv.dataset.sig), x = cv.getContext('2d'); let down = false, drawn = false, t;
      const paper = () => { x.fillStyle = '#fff'; x.fillRect(0, 0, cv.width, cv.height); }; paper(); x.lineWidth = 3; x.lineCap = x.lineJoin = 'round'; x.strokeStyle = '#14122b'; // dark ink on white, so the saved signature reads anywhere
      const pt = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * cv.width / r.width, (e.clientY - r.top) * cv.height / r.height]; };
      cv.onpointerdown = e => { down = true; cv.setPointerCapture(e.pointerId); x.beginPath(); x.moveTo(...pt(e)); clearTimeout(t); };
      cv.onpointermove = e => { if (!down) return; x.lineTo(...pt(e)); x.stroke(); drawn = true; };
      cv.onpointerup = () => { down = false; if (!drawn) return; clearTimeout(t); t = setTimeout(async () => { const st = $(`[data-fst="${f.id}"]`); if (await upload(f, 'signature.png', cv.toDataURL('image/png'))) st && (st.textContent = '✓ Signature saved'); }, 600); };
      const clr = $(`[data-sclr="${f.id}"]`); clr && (clr.onclick = e => { e.preventDefault(); paper(); drawn = false; delete A[f.id]; const st = $(`[data-fst="${f.id}"]`); st && (st.textContent = ''); }); });
    $$('[data-in]').forEach(el => { const f = form.fields.find(x => x.id === el.dataset.in); el.oninput = () => { start(); A[f.id] = el.value; }; if (el.tagName === 'SELECT') el.onchange = () => { start(); A[f.id] = el.value; after && after(f, true); }; });
    $$('[data-op]').forEach(b => b.onclick = () => { start(); const f = form.fields.find(x => x.id === b.dataset.op), v = b.dataset.v;
      if (f.type === 'multi') { const a = [].concat(A[f.id] || []); A[f.id] = a.includes(v) ? a.filter(x => x !== v) : [...a, v]; b.classList.toggle('on'); after && after(f, false); }
      else { A[f.id] = v; $$(`[data-op="${f.id}"]`).forEach(x => x.classList.toggle('on', x === b)); const o = $(`[data-oth="${f.id}"]`); o && (o.value = '', o.parentNode.classList.remove('on')); b.classList.add('blink'); after && after(f, true); } });
    $$('[data-oth]').forEach(el => el.oninput = () => { start(); const f = form.fields.find(x => x.id === el.dataset.oth); const val = el.value.trim();
      if (f.type === 'multi') { A[f.id] = [...[].concat(A[f.id] || []).filter(x => f.options.includes(x)), ...(val ? [val] : [])]; } else { A[f.id] = val || undefined; $$(`[data-op="${f.id}"]`).forEach(x => x.classList.remove('on')); } el.parentNode.classList.toggle('on', !!val); });
    $$('[data-mx]').forEach(b => b.onclick = e => { e.preventDefault(); start(); const f = form.fields.find(x => x.id === b.dataset.mx), r = b.dataset.r; A[f.id] = { ...(A[f.id] || {}), [r]: b.dataset.v }; $$(`[data-mx="${f.id}"]`).forEach(x => { if (x.dataset.r === r) { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); } }); if (f.options.every(o => A[f.id][o])) after && after(f, true); });
    $$('[data-st]').forEach(b => b.onclick = () => { start(); const f = form.fields.find(x => x.id === b.dataset.st); A[f.id] = +b.dataset.v; $$(`[data-st="${f.id}"]`).forEach((x, j) => x.classList.toggle('on', j < A[f.id])); after && after(f, true); });
    $$('[data-sc]').forEach(b => b.onclick = () => { start(); const f = form.fields.find(x => x.id === b.dataset.sc); A[f.id] = +b.dataset.v; $$(`[data-sc="${f.id}"]`).forEach(x => x.classList.toggle('on', x === b)); after && after(f, true); });
  };
  let sending = false;
  const submit = async () => { if (sending) return; sending = true; const box = $('#sendb'); box && (box.textContent = 'Sending…');
    try { const j = await api('f/' + slug, { body: { answers: A, hidden: HID, device: DEV || undefined, password: FPW || undefined, secs: Math.round((Date.now() - t0) / 1000), website: ($('#hp') || {}).value || '' } });
      if (j.pay) { forget(); box && (box.textContent = 'Opening secure payment…'); (embed ? window.top : window).location.href = j.pay; return; }
      forget(); if (form.once) try { localStorage.setItem('fs_done_' + slug, '1'); } catch (_) {} if (j.redirect) { location.href = j.redirect; return; }
      root(thanksHTML(j)); }
    catch (e) { sending = false; if (e.field && form.layout === 'focus') { const k = qs().findIndex(f => f.id === e.field); if (k >= 0) { i = k; err = e.message; return draw(); } } if (box) box.textContent = form.button || 'Submit'; toast(e.message); } };

  if (!form.open) return root(`<div class="stage"><div class="slide done"><div class="em">🔒</div><h1>This form is closed</h1><p class="help">It isn't taking answers any more. Thanks for your interest!</p></div></div>`);

  if (form.layout === 'classic') {
    const drawC = () => { rerender = () => { const y = scrollY; drawC(); scrollTo(0, y); }; const seen = new Set(qs().map(f => f.id));
      root(`<div class="classic"><h1 style="font-family:var(--fd);font-size:clamp(30px,4vw,44px);letter-spacing:-.02em">${esc(form.title)}</h1>${form.intro ? `<p class="help" style="color:var(--fmut);font-size:18px;margin-top:8px">${esc(form.intro)}</p>` : ''}
        ${form.fields.filter(f => seen.has(f.id)).map((f, k) => `<div class="cq slide" style="animation:none" id="q_${f.id}"><h2>${pipe(f.label)}${f.required ? ' <span class="rq">*</span>' : ''}</h2>${f.help ? `<p class="help">${pipe(f.help)}</p>` : ''}<div class="ans">${answerUI(f, k)}</div><div class="ferr hidden" data-err="${f.id}"></div></div>`).join('')}
        <input id="hp" name="website" tabindex="-1" autocomplete="off" style="position:absolute;left:-9999px" aria-hidden="true"><div class="go"><button class="ok" id="sendb">${esc(form.button || 'Submit')}</button></div></div>`);
      pill(); bind((f, redraw) => { pill(); const before = [...seen].join(); const now = qs().map(x => x.id).join(); if (before !== now) { const y = scrollY; drawC(); scrollTo(0, y); } });
      $('#sendb').onclick = () => { let first = null; for (const f of qs()) { const e = check(f), box = $(`[data-err="${f.id}"]`); if (box) { box.textContent = e ? '⚠ ' + e : ''; box.classList.toggle('hidden', !e); } if (e && !first) first = f; }
        if (first) return $('#q_' + first.id).scrollIntoView({ behavior: 'smooth', block: 'center' }); submit(); }; };
    return drawC();
  }

  // focus layout: welcome screen, then one question per screen
  const draw = () => { rerender = draw;
    const list = qs(), f = list[i], total = list.length;
    if (f && !SEEN.has(f.id)) { SEEN.add(f.id); fetch('/api/f/' + slug + '/reach', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ q: f.id }) }).catch(() => {}); }
    if (i < 0) { return root(`<div class="stage"><div class="slide"><h1>${esc(form.title)}</h1>${form.intro ? `<p class="help">${esc(form.intro)}</p>` : ''}<div class="go"><button class="ok" id="nx">Start</button><span class="hint">press <b>Enter ↵</b></span></div><p class="hint" style="margin-top:16px">⏱ Takes about ${Math.max(1, Math.round(total * 12 / 60))} minute${total > 5 ? 's' : ''}</p></div></div>`), $('#nx').onclick = next, $('#nx').focus(); }
    const last = i === total - 1;
    root(`<div class="prog"><i style="width:${Math.round(i / total * 100)}%"></i></div><div class="stage"><div class="slide ${dir < 0 ? 'back' : ''}">
      <div class="qno">${i + 1} →</div><h2>${pipe(f.label)}${f.required ? ' <span class="rq">*</span>' : ''}</h2>${f.help ? `<p class="help">${pipe(f.help)}</p>` : ''}
      <div class="ans">${answerUI(f, i)}</div>${err ? `<div class="ferr">⚠ ${esc(err)}</div>` : ''}<input id="hp" name="website" tabindex="-1" autocomplete="off" style="position:absolute;left:-9999px" aria-hidden="true">
      <div class="go"><button class="ok" id="${last ? 'sendb' : 'nx'}">${last ? esc(form.button || 'Submit') : f.type === 'statement' ? 'Continue' : 'OK ✓'}</button><span class="hint">${f.type === 'long' ? 'press <b>Shift ⇧ + Enter ↵</b> for a new line' : 'press <b>Enter ↵</b>'}</span></div></div></div>
      <div class="nav2"><button id="pv" ${i <= 0 ? 'disabled' : ''} aria-label="Previous question">↑</button><button id="nv" ${last ? 'disabled' : ''} aria-label="Next question">↓</button></div>`);
    err = ''; pill(); bind((g, auto) => { pill(); if (auto && g.type !== 'multi') setTimeout(() => { if (qs()[i] === g) next(); }, 380); });
    $('#nx') && ($('#nx').onclick = next); $('#sendb') && ($('#sendb').onclick = next); $('#pv').onclick = prev; $('#nv').onclick = next;
    const inp = $('[data-in]'); if (inp && matchMedia('(pointer:fine)').matches) inp.focus();
  };
  function next() { const list = qs(); if (i >= 0) { const f = list[i], e = check(f); if (e) { err = e; dir = 0; return draw(); } } else start();
    if (i === list.length - 1) return submit(); i++; dir = 1; draw(); }
  function prev() { if (i > 0) { i--; dir = -1; draw(); } }
  document.onkeydown = e => { if (!$('.fz') || form.layout !== 'focus') return; const f = qs()[i];
    if (e.key === 'Enter' && !(e.shiftKey && f && f.type === 'long') && !(e.target.tagName === 'TEXTAREA' && e.shiftKey)) { if (e.target.tagName === 'BUTTON' && e.target.id !== 'nx' && e.target.id !== 'sendb') return; e.preventDefault(); next(); return; }
    if (!f || e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.metaKey || e.ctrlKey) return;
    const k = e.key.toUpperCase(); if (['choice', 'multi', 'yesno'].includes(f.type)) { const btns = $$(`[data-op="${f.id}"]`), j = f.type === 'yesno' ? 'YN'.indexOf(k) : k.charCodeAt(0) - 65; if (btns[j] && k.length === 1) btns[j].click(); }
    if (f.type === 'rating' || f.type === 'scale') { const n = parseInt(e.key, 10); const b = $(`[data-${f.type === 'rating' ? 'st' : 'sc'}="${f.id}"][data-v="${n}"]`); if (b) b.click(); } };
  draw();
}

route();


// ---------- custom domain (Pro) ----------
async function domainCard() {
  const box = $('#domcard'); if (!box) return; let D; try { D = await api('me/domain'); } catch (e) { box.remove(); return; }
  if (!D.available) { box.innerHTML = '<h3>🌐 Your own domain</h3><p class="dim">Coming soon: show your forms on your own domain, like forms.yoursite.com.</p>'; return; }
  const d = D.domain, pro = ME.plan === 'pro';
  const forms = d ? (await api('forms')).forms || [] : [];
  box.innerHTML = `<h3>🌐 Your own domain ${pro ? '' : '<span class="pill">Pro</span>'}</h3>${!d ? `<p class="dim">Show your forms on your own address, like <b>forms.yoursite.com</b>, with HTTPS.</p>
      <div style="display:flex;gap:8px;margin-top:8px"><input class="in" id="dom" placeholder="forms.yoursite.com" autocomplete="off" ${pro ? '' : 'disabled'}><button class="btn pri" id="dadd" ${pro ? '' : 'disabled'}>Add</button></div>${pro ? '' : '<p class="dim small" style="margin-top:6px">Upgrade to Pro to use your own domain.</p>'}`
    : d.status === 'active' ? `<p>✓ <b>${esc(d.name)}</b> is live with HTTPS. Your forms open at <code>https://${esc(d.name)}/f/…</code></p>
      <label class="lb">When people open https://${esc(d.name)}, show</label><select class="in" id="dhome"><option value="">My newest form</option>${forms.map(f => `<option value="${esc(f.slug)}" ${d.home === f.slug ? 'selected' : ''}>${esc(f.title)}</option>`).join('')}</select>
      <button class="btn sm" id="ddel" style="margin-top:12px">Remove domain</button>`
    : `<p>Add these DNS records where you manage <b>${esc(d.name)}</b> (GoDaddy, Namecheap, Cloudflare…), then press Check.</p>
      <div class="tblw"><table class="tbl"><thead><tr><th>Type</th><th>Name</th><th>Value</th></tr></thead><tbody>${d.records.map(r => `<tr><td>${esc(r.type)}</td><td><code>${esc(r.name)}</code></td><td><code>${esc(r.value)}</code> <button class="btn sm ghost" data-cpv="${esc(r.value)}">Copy</button></td></tr>`).join('')}</tbody></table></div>
      <p class="dim small">On Cloudflare, set the record to "DNS only" (grey cloud). DNS changes can take a few minutes.</p>${d.error ? `<p class="small" style="color:#c0392b">${esc(d.error)}</p>` : ''}
      <div style="display:flex;gap:8px;margin-top:10px"><button class="btn pri" id="dchk">Check now</button><button class="btn sm" id="ddel">Remove</button></div>`}`;
  $$('[data-cpv]').forEach(b => b.onclick = () => copy(b.dataset.cpv));
  $('#dadd') && ($('#dadd').onclick = async () => { $('#dadd').disabled = true; try { await api('me/domain', { body: { domain: $('#dom').value } }); domainCard(); } catch (e) { toast(e.message); $('#dadd').disabled = false; } });
  $('#dchk') && ($('#dchk').onclick = async () => { $('#dchk').disabled = true; $('#dchk').textContent = 'Checking… (up to a minute)'; try { const j = await api('me/domain/verify', { body: {} }); if (j.domain.status === 'active') { toast('Your domain is live!'); ME = (await api('me')).user; } domainCard(); } catch (e) { toast(e.message); domainCard(); } });
  $('#dhome') && ($('#dhome').onchange = async () => { try { await api('me/domain', { method: 'PUT', body: { home: $('#dhome').value } }); toast('Saved'); } catch (e) { toast(e.message); } });
  $('#ddel') && ($('#ddel').onclick = async () => { if (!confirm('Remove this domain? Links on it stop working.')) return; await api('me/domain', { method: 'DELETE' }); ME = (await api('me')).user; domainCard(); });
}

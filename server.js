// Formsmith — beautiful forms and surveys like Typeform / Tally. Build a form, share a link (or embed it), collect answers,
// see a summary, export CSV. One-question-at-a-time or classic layout, jump logic, themes, templates, plans.
// Zero dependencies: Node 18+. Data in DATA_DIR/db.json.
//
//   PUBLIC_URL          public address, e.g. https://formsmith.shipvolta.com
//   RESEND_API_KEY, MAIL_FROM   e-mail the form owner on every new answer (optional)
//   STRIPE_SECRET_KEY   Pro plan through Stripe Checkout; CURRENCY (default usd), PRO_PRICE (default 19)
const http = require('http'), crypto = require('crypto'), fs = require('fs'), path = require('path'), zlib = require('zlib');
const PORT = process.env.PORT || 3000, DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data'), PUB = path.join(__dirname, 'public');
fs.mkdirSync(DATA_DIR, { recursive: true });
const PUBLIC_URL = (process.env.PUBLIC_URL || '').replace(/\/$/, '');
const RESEND = process.env.RESEND_API_KEY || '', MAIL_FROM = process.env.MAIL_FROM || 'Formsmith <onboarding@resend.dev>';
const STRIPE = process.env.STRIPE_SECRET_KEY || '', CURRENCY = (process.env.CURRENCY || 'usd').toLowerCase();
// like Tally: forms and answers are unlimited on Free (fair use); Pro removes the branding and adds webhooks and bigger uploads
const PLANS = { free: { name: 'Free', price: 0, forms: +(process.env.FREE_FORMS || 100000), monthly: +(process.env.FREE_MONTHLY || 100000), upload: 10 }, pro: { name: 'Pro', price: +(process.env.PRO_PRICE || 19), forms: 100000, monthly: 1000000, upload: 50 } };
const TYPES = ['short', 'long', 'email', 'phone', 'number', 'choice', 'multi', 'dropdown', 'yesno', 'rating', 'scale', 'date', 'file', 'signature', 'statement', 'ranking', 'matrix', 'payment'];
const FILES = path.join(DATA_DIR, 'files'); fs.mkdirSync(FILES, { recursive: true });

// ---------- storage ----------
const DB_FILE = path.join(DATA_DIR, 'db.json');
let db = { users: {}, sessions: {}, forms: {}, responses: {}, files: {} };
try { db = { ...db, ...JSON.parse(fs.readFileSync(DB_FILE, 'utf8')) }; } catch (_) {}
let saveT; const save = () => { clearTimeout(saveT); saveT = setTimeout(() => { fs.writeFileSync(DB_FILE + '.tmp', JSON.stringify(db)); fs.renameSync(DB_FILE + '.tmp', DB_FILE); }, 150); };

// write pending changes before a redeploy or restart stops the server
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => { try { clearTimeout(saveT); fs.writeFileSync(DB_FILE, JSON.stringify(db)); } catch (_) {} process.exit(0); });
const hash = (pw, salt = crypto.randomBytes(16).toString('hex')) => salt + ':' + crypto.scryptSync(pw, salt, 32).toString('hex');
const checkPw = (pw, h) => { const [salt, x] = String(h).split(':'); if (!salt || !x) return false; return crypto.timingSafeEqual(Buffer.from(x, 'hex'), Buffer.from(crypto.scryptSync(pw, salt, 32).toString('hex'), 'hex')); };
const id = (n = 8) => crypto.randomBytes(n).toString('base64url');
const clean = (s, n) => String(s ?? '').replace(/[\u0000-\u0008\u000b-\u001f]/g, '').trim().slice(0, n);
const month = () => new Date().toISOString().slice(0, 7);

// ---------- forms ----------
function cleanField(f, i) {
  const type = TYPES.includes(f.type) ? f.type : 'short';
  const o = { id: typeof f.id === 'string' && /^[\w-]{1,20}$/.test(f.id) ? f.id : id(5), type, label: clean(f.label, 300) || `Question ${i + 1}`, help: clean(f.help, 500), required: !!f.required && type !== 'statement' };
  if (['choice', 'multi', 'dropdown'].includes(type)) { o.options = (Array.isArray(f.options) ? f.options : []).map(x => clean(x, 120)).filter(Boolean).slice(0, 50); if (!o.options.length) o.options = ['Option 1', 'Option 2']; o.other = !!f.other && type !== 'dropdown'; }
  if (type === 'matrix') { o.options = (Array.isArray(f.options) ? f.options : []).map(x => clean(x, 120)).filter(Boolean).slice(0, 20); if (!o.options.length) o.options = ['Quality', 'Price', 'Service'];
    o.cols = [...new Set((Array.isArray(f.cols) ? f.cols : []).map(x => clean(x, 40)).filter(Boolean))].slice(0, 10); if (o.cols.length < 2) o.cols = ['Poor', 'OK', 'Good', 'Great']; }
  if (type === 'ranking') { o.options = (Array.isArray(f.options) ? f.options : []).map(x => clean(x, 120)).filter(Boolean).slice(0, 20); if (o.options.length < 2) o.options = ['First thing', 'Second thing', 'Third thing']; }
  if (type === 'payment') { o.amount = Math.max(0.5, Math.min(100000, Math.round((+f.amount || 10) * 100) / 100)); o.currency = ['usd', 'gbp', 'eur', 'inr', 'cad', 'aud'].includes(f.currency) ? f.currency : 'usd'; o.required = true; }
  if (['choice', 'dropdown', 'yesno'].includes(type) && f.correct != null && f.correct !== '') { const c = clean(f.correct, 120); if (type === 'yesno' ? ['Yes', 'No'].includes(c) : (o.options || []).includes(c)) o.correct = c; }
  // calculator: each option can be worth a number; number, rating and scale answers can be multiplied
  if (['choice', 'multi', 'dropdown', 'yesno'].includes(type) && f.points && typeof f.points === 'object') { const ok = type === 'yesno' ? ['Yes', 'No'] : o.options; const p = {}; for (const [k, v] of Object.entries(f.points)) if (ok.includes(k) && v !== '' && v != null && isFinite(+v) && +v !== 0) p[k] = Math.round(+v * 100) / 100; if (Object.keys(p).length) o.points = p; }
  if (['number', 'rating', 'scale'].includes(type) && f.mul !== '' && f.mul != null && isFinite(+f.mul) && +f.mul !== 0) o.mul = Math.round(+f.mul * 10000) / 10000;
  if (type === 'rating') o.max = [3, 5, 10].includes(+f.max) ? +f.max : 5;
  if (type === 'scale') { o.min = +f.min === 1 ? 1 : 0; o.max = Math.max(o.min + 2, Math.min(10, +f.max || 10)); o.lo = clean(f.lo, 40); o.hi = clean(f.hi, 40); }
  if (type === 'number') { if (f.minV !== '' && f.minV != null && isFinite(+f.minV)) o.minV = +f.minV; if (f.maxV !== '' && f.maxV != null && isFinite(+f.maxV)) o.maxV = +f.maxV; }
  if (type === 'short' || type === 'long') o.placeholder = clean(f.placeholder, 120);
  // jump logic: when the answer is X go to question Y (or the end)
  o.logic = (Array.isArray(f.logic) ? f.logic : []).slice(0, 20).map(r => ({ is: clean(r.is, 120), to: clean(r.to, 20) })).filter(r => r.is && r.to);
  return o;
}
const THEMES = ['ink', 'ocean', 'forest', 'sunset', 'grape', 'paper'];
function cleanForm(b, f = {}) {
  if (b.title !== undefined) f.title = clean(b.title, 140) || 'Untitled form';
  if (b.intro !== undefined) f.intro = clean(b.intro, 1000);
  if (b.fields !== undefined) { const seen = new Set(); f.fields = (Array.isArray(b.fields) ? b.fields : []).slice(0, 100).map(cleanField).map(q => { while (seen.has(q.id)) q.id = id(5); seen.add(q.id); return q; }); }
  if (b.layout !== undefined) f.layout = b.layout === 'classic' ? 'classic' : 'focus';
  if (b.theme !== undefined) f.theme = THEMES.includes(b.theme) ? b.theme : 'ink';
  if (b.thanks !== undefined) f.thanks = clean(b.thanks, 500);
  if (b.redirect !== undefined) f.redirect = /^https?:\/\//.test(b.redirect || '') ? clean(b.redirect, 400) : '';
  if (b.closed !== undefined) f.closed = !!b.closed;
  if (b.limit !== undefined) f.limit = Math.max(0, Math.min(1e6, Math.round(+b.limit || 0)));
  if (b.closeAt !== undefined) f.closeAt = b.closeAt ? Math.max(0, +new Date(b.closeAt) || 0) : 0;
  if (b.notify !== undefined) f.notify = !!b.notify;
  if (b.copy !== undefined) f.copy = !!b.copy; // e-mail the person who answered a copy of their answers (needs an e-mail question)
  if (b.once !== undefined) f.once = !!b.once; // one answer per person (per device), like Tally
  if (b.button !== undefined) f.button = clean(b.button, 40);
  // hidden fields: values read from the link, e.g. ?source=newsletter
  if (b.calc !== undefined) { const c = b.calc || {}; f.calc = c.on ? { on: true, label: clean(c.label, 40) || 'Total', prefix: clean(c.prefix, 6), suffix: clean(c.suffix, 12), base: isFinite(+c.base) ? Math.round(+c.base * 100) / 100 : 0 } : null; }
  if (b.hidden !== undefined) f.hidden = [...new Set((Array.isArray(b.hidden) ? b.hidden : String(b.hidden).split(/[\s,]+/)).map(x => clean(x, 40).toLowerCase()).filter(x => /^[a-z][a-z0-9_]{0,39}$/.test(x)))].slice(0, 20);
  if (b.quiz !== undefined) f.quiz = !!b.quiz;
  if (typeof b.password === 'string') { const pw = String(b.password || ''); f.pw = pw ? hash(pw.slice(0, 100)) : ''; }
  if (b.webhook !== undefined) f.webhook = /^https:\/\/[^\s]+$/.test(b.webhook || '') ? clean(b.webhook, 500) : '';
  return f;
}
// "Build with AI" like Tally AI: describe a form in plain words, get the questions. MiniMax (OpenAI-compatible) via MINIMAX_API_KEY.
const MM_KEY = process.env.MINIMAX_API_KEY || '', MM_BASE = (process.env.MINIMAX_BASE_URL || 'https://api.minimax.io/v1').replace(/\/$/, ''), MM_MODEL = process.env.MINIMAX_MODEL || 'MiniMax-M3';
async function aiForm(prompt) {
  const sys = `You design short, friendly online forms. Reply with JSON only, no prose: {"title": string, "intro": string, "thanks": string, "fields": [ ... ]}.
Each field: {"type": one of short|long|email|phone|number|url|date|choice|multi|dropdown|yesno|rating|scale|ranking|matrix|statement, "label": string, "help": string (optional), "required": boolean, "options": [strings] (only for choice|multi|dropdown|ranking; for matrix these are the rows), "cols": [strings] (matrix columns, e.g. ["Poor","OK","Good","Great"]), "max": 5 (rating), "min": 0, "max": 10 (scale)}.
Rules: 3 to 12 questions; plain, warm wording; ask the name and email only when the form needs to reply to people; put the most important question first; options short.`;
  const r = await fetch(MM_BASE + '/chat/completions', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + MM_KEY }, body: JSON.stringify({ model: MM_MODEL, temperature: 0.5, messages: [{ role: 'system', content: sys }, { role: 'user', content: prompt }] }), signal: AbortSignal.timeout(60000) });
  const j = await r.json().catch(() => ({})); if (!r.ok || !j.choices) throw new Error('The AI is not available right now. Try again in a minute.');
  const txt = String(j.choices[0].message.content || '').replace(/<think>[\s\S]*?<\/think>/g, ''), m = txt.match(/\{[\s\S]*\}/); if (!m) throw new Error('The AI gave an unexpected answer. Try describing the form again.');
  const out = JSON.parse(m[0]); if (!Array.isArray(out.fields) || !out.fields.length) throw new Error('The AI did not suggest any questions. Try again with more detail.');
  return { title: String(out.title || 'Untitled form').slice(0, 120), intro: String(out.intro || '').slice(0, 500), thanks: String(out.thanks || '').slice(0, 300), fields: out.fields.slice(0, 15).map(f => ({ ...f, type: TYPES.includes(f.type) && f.type !== 'payment' ? f.type : 'short' })) };
}
const TEMPLATES = {
  blank: { cat: '', desc: 'Start from scratch', title: 'Untitled form', fields: [{ type: 'short', label: 'What is your name?', required: true }] },
  contact: { cat: 'Business', desc: 'A simple contact form for your website', title: 'Contact us', intro: 'We usually reply within one working day.', fields: [{ type: 'short', label: 'Your name', required: true }, { type: 'email', label: 'Your email', required: true }, { type: 'dropdown', label: 'What is it about?', options: ['A question', 'A quote', 'Support', 'Something else'] }, { type: 'long', label: 'Your message', required: true }] },
  feedback: { cat: 'Feedback', desc: 'NPS score plus what to improve', title: 'How did we do?', intro: 'Two minutes of your time helps us a lot.', fields: [{ type: 'scale', label: 'How likely are you to recommend us to a friend?', min: 0, max: 10, lo: 'Not likely', hi: 'Very likely', required: true }, { type: 'choice', label: 'What did you like most?', options: ['Quality', 'Price', 'Speed', 'Service'], other: true }, { type: 'long', label: 'What could we do better?' }] },
  rsvp: { cat: 'Events', desc: 'Who is coming, with guests and diet', title: 'Are you coming?', intro: 'Let us know by Friday so we can plan.', fields: [{ type: 'short', label: 'Your full name', required: true }, { type: 'yesno', label: 'Will you attend?', required: true, logic: [{ is: 'No', to: 'end' }] }, { type: 'number', label: 'How many guests are you bringing?', minV: 0, maxV: 5 }, { type: 'multi', label: 'Any dietary needs?', options: ['Vegetarian', 'Vegan', 'Gluten free', 'None'] }] },
  job: { cat: 'HR', desc: 'Collect applications with a CV upload', title: 'Job application', intro: 'Thanks for your interest in joining us.', fields: [{ type: 'short', label: 'Full name', required: true }, { type: 'email', label: 'Email', required: true }, { type: 'phone', label: 'Phone' }, { type: 'dropdown', label: 'Which role?', options: ['Sales', 'Support', 'Engineering', 'Marketing'], required: true }, { type: 'short', label: 'Link to your CV or LinkedIn', required: true }, { type: 'long', label: 'Why do you want to work with us?' }] },
  order: { cat: 'Business', desc: 'Quote requests from customers', title: 'Order request', intro: 'Tell us what you need and we will send you a quote.', fields: [{ type: 'short', label: 'Company or name', required: true }, { type: 'email', label: 'Email', required: true }, { type: 'multi', label: 'Which products?', options: ['Product A', 'Product B', 'Product C'], required: true }, { type: 'number', label: 'Quantity', minV: 1 }, { type: 'date', label: 'When do you need it?' }, { type: 'long', label: 'Anything else?' }] },
  quiz: { cat: 'Feedback', desc: 'Customer satisfaction in under a minute', title: 'Customer satisfaction', fields: [{ type: 'rating', label: 'How would you rate your experience?', max: 5, required: true }, { type: 'yesno', label: 'Did we solve your problem?', required: true }, { type: 'long', label: 'Tell us more' }] },
  event: { cat: 'Events', desc: 'Sign people up for a workshop, webinar or meetup', title: 'Event registration', intro: 'Save your place. We will email you the details.', fields: [{ type: 'short', label: 'Full name', required: true }, { type: 'email', label: 'Email', required: true }, { type: 'choice', label: 'Which session?', options: ['Morning (10:00)', 'Afternoon (14:00)', 'Online'], required: true }, { type: 'dropdown', label: 'How did you hear about us?', options: ['Instagram', 'Facebook', 'A friend', 'Google', 'Other'] }, { type: 'long', label: 'Anything we should know? (access needs, questions)' }] },
  wedding: { cat: 'Events', desc: 'Wedding RSVP with meal choice and a song request', title: 'Wedding RSVP', intro: 'We would love to celebrate with you.', fields: [{ type: 'short', label: 'Your name(s)', required: true }, { type: 'yesno', label: 'Will you join us?', required: true }, { type: 'number', label: 'How many guests (including you)?', minV: 1, maxV: 6 }, { type: 'choice', label: 'Meal choice', options: ['Meat', 'Fish', 'Vegetarian', 'Vegan'] }, { type: 'short', label: 'A song that will get you dancing' }, { type: 'long', label: 'A message for the couple' }] },
  lead: { cat: 'Marketing', desc: 'Turn website visitors into leads', title: 'Get a free quote', intro: 'Tell us a little about your project. We reply within 24 hours.', fields: [{ type: 'short', label: 'Your name', required: true }, { type: 'email', label: 'Work email', required: true }, { type: 'short', label: 'Company' }, { type: 'choice', label: 'What do you need?', options: ['A new website', 'Online ads', 'Branding', 'Something else'], required: true }, { type: 'dropdown', label: 'Budget', options: ['Under £1,000', '£1,000–£5,000', '£5,000–£20,000', 'Over £20,000'] }, { type: 'date', label: 'When do you want to start?' }] },
  newsletter: { cat: 'Marketing', desc: 'Grow your email list with topics people pick', title: 'Join our newsletter', intro: 'One email a week. No spam, unsubscribe any time.', fields: [{ type: 'short', label: 'First name' }, { type: 'email', label: 'Email', required: true }, { type: 'multi', label: 'What would you like to hear about?', options: ['New products', 'Offers', 'Tips and guides', 'Events'] }] },
  product: { cat: 'Feedback', desc: 'Find out what users love and what to build next', title: 'Product feedback', intro: 'Help us decide what to build next.', fields: [{ type: 'rating', label: 'How happy are you with the product?', max: 5, required: true }, { type: 'matrix', label: 'How would you rate these?', options: ['Ease of use', 'Speed', 'Design', 'Value for money'], cols: ['Poor', 'OK', 'Good', 'Great'] }, { type: 'ranking', label: 'Which new features matter most to you?', options: ['Mobile app', 'Integrations', 'Team accounts', 'Reports'] }, { type: 'long', label: 'What one thing would make it better?' }] },
  restaurant: { cat: 'Feedback', desc: 'Short feedback form for a QR code on the table', title: 'How was your meal?', intro: 'Thank you for dining with us.', fields: [{ type: 'rating', label: 'Food', max: 5, required: true }, { type: 'rating', label: 'Service', max: 5, required: true }, { type: 'yesno', label: 'Would you come back?' }, { type: 'long', label: 'Anything we could do better?' }, { type: 'email', label: 'Email (for a 10% off code next time)' }] },
  course: { cat: 'Education', desc: 'End-of-course evaluation for teachers and trainers', title: 'Course evaluation', fields: [{ type: 'short', label: 'Course name', required: true }, { type: 'matrix', label: 'How much do you agree?', options: ['The content was useful', 'The trainer explained things clearly', 'The pace was right', 'I would recommend it'], cols: ['Disagree', 'Not sure', 'Agree', 'Strongly agree'], required: true }, { type: 'long', label: 'What was the most useful part?' }, { type: 'long', label: 'What should we change?' }] },
  test: { cat: 'Education', desc: 'A graded quiz: people see their score at the end', title: 'Quick quiz', quiz: true, intro: 'Five questions. Good luck!', fields: [{ type: 'choice', label: 'What is the capital of Australia?', options: ['Sydney', 'Canberra', 'Melbourne'], correct: 'Canberra', required: true }, { type: 'choice', label: 'How many continents are there?', options: ['5', '6', '7'], correct: '7', required: true }, { type: 'yesno', label: 'Is the Sun a star?', correct: 'Yes', required: true }, { type: 'choice', label: 'Which planet is known as the red planet?', options: ['Venus', 'Mars', 'Jupiter'], correct: 'Mars', required: true }, { type: 'choice', label: 'Water boils at what temperature at sea level?', options: ['90°C', '100°C', '120°C'], correct: '100°C', required: true }] },
  appointment: { cat: 'Business', desc: 'Appointment requests for salons, clinics or tutors', title: 'Book an appointment', intro: 'Pick a time that suits you and we will confirm by email.', fields: [{ type: 'short', label: 'Full name', required: true }, { type: 'phone', label: 'Phone', required: true }, { type: 'email', label: 'Email', required: true }, { type: 'dropdown', label: 'Service', options: ['Consultation', 'Standard appointment', 'Follow-up'], required: true }, { type: 'date', label: 'Preferred date', required: true }, { type: 'choice', label: 'Preferred time', options: ['Morning', 'Afternoon', 'Evening'] }] },
  intake: { cat: 'Business', desc: 'New client onboarding for agencies and freelancers', title: 'New client questionnaire', intro: 'So we can get started on the right foot.', fields: [{ type: 'short', label: 'Business name', required: true }, { type: 'short', label: 'Website' }, { type: 'long', label: 'What does your business do?', required: true }, { type: 'long', label: 'Who are your customers?' }, { type: 'multi', label: 'What do you need help with?', options: ['Strategy', 'Design', 'Content', 'Ads', 'Website'] }, { type: 'file', label: 'Logo or brand files (optional)' }, { type: 'signature', label: 'Sign to confirm the details are correct' }] },
  bug: { cat: 'Business', desc: 'Let customers report problems with screenshots', title: 'Report a problem', fields: [{ type: 'email', label: 'Your email', required: true }, { type: 'dropdown', label: 'Where did it happen?', options: ['Website', 'Mobile app', 'Checkout', 'Account'], required: true }, { type: 'long', label: 'What happened?', required: true }, { type: 'file', label: 'Screenshot (optional)' }, { type: 'choice', label: 'How serious is it?', options: ['Small annoyance', 'Something is broken', 'I cannot use it at all'] }] },
  volunteer: { cat: 'Community', desc: 'Sign up volunteers with their availability', title: 'Volunteer with us', intro: 'Thank you for giving your time!', fields: [{ type: 'short', label: 'Full name', required: true }, { type: 'email', label: 'Email', required: true }, { type: 'phone', label: 'Phone' }, { type: 'multi', label: 'When are you free?', options: ['Weekday mornings', 'Weekday evenings', 'Saturdays', 'Sundays'], required: true }, { type: 'multi', label: 'What would you like to help with?', options: ['Events', 'Fundraising', 'Driving', 'Admin', 'Anything'] }] },
  donation: { cat: 'Community', desc: 'Take donations with a card payment', title: 'Make a donation', intro: 'Every gift makes a difference. Thank you.', fields: [{ type: 'short', label: 'Your name' }, { type: 'email', label: 'Email for your receipt', required: true }, { type: 'yesno', label: 'Can we thank you publicly?' }, { type: 'payment', label: 'Donation', amount: 20, currency: 'gbp' }] },
  staff: { cat: 'HR', desc: 'Anonymous employee satisfaction survey', title: 'Team survey', intro: 'Anonymous. Please be honest; it helps us improve.', fields: [{ type: 'scale', label: 'How likely are you to recommend working here to a friend?', min: 0, max: 10, lo: 'Not likely', hi: 'Very likely', required: true }, { type: 'matrix', label: 'How do you feel about these?', options: ['My workload', 'My manager', 'Pay and benefits', 'Growth', 'Team spirit'], cols: ['Unhappy', 'OK', 'Happy'] }, { type: 'long', label: 'What is one thing we should change?' }] },
};

// ---------- answers ----------
function checkAnswer(f, v) {
  const empty = v == null || v === '' || (Array.isArray(v) && !v.length);
  if (f.type === 'payment') return null;
  if (empty) return f.required ? 'This question needs an answer.' : null;
  const s = String(v);
  switch (f.type) {
    case 'email': return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s) ? null : 'Please enter a real email address.';
    case 'phone': return /^[+\d][\d\s().-]{5,}$/.test(s) ? null : 'Please enter a phone number.';
    case 'number': { const n = +s; if (!isFinite(n)) return 'Please enter a number.'; if (f.minV != null && n < f.minV) return `The smallest number is ${f.minV}.`; if (f.maxV != null && n > f.maxV) return `The biggest number is ${f.maxV}.`; return null; }
    case 'choice': case 'dropdown': return f.options.includes(s) || (f.other && s.length <= 300) ? null : 'Please pick one of the options.';
    case 'multi': return Array.isArray(v) && v.every(x => f.options.includes(x) || (f.other && String(x).length <= 300)) ? null : 'Please pick from the options.';
    case 'yesno': return ['Yes', 'No'].includes(s) ? null : 'Please answer yes or no.';
    case 'rating': return Number.isInteger(+s) && +s >= 1 && +s <= f.max ? null : 'Please pick a rating.';
    case 'scale': return Number.isInteger(+s) && +s >= f.min && +s <= f.max ? null : 'Please pick a number.';
    case 'matrix': { if (!v || typeof v !== 'object' || Array.isArray(v)) return 'Please answer each row.'; for (const [k, x] of Object.entries(v)) if (!f.options.includes(k) || !f.cols.includes(x)) return 'Please pick from the columns.'; return f.required && f.options.some(o => !v[o]) ? 'Please answer every row.' : null; }
    case 'ranking': return Array.isArray(v) && v.length === f.options.length && f.options.every(o => v.includes(o)) ? null : 'Please put all the items in order.';
    case 'payment': return null;
    case 'date': return /^\d{4}-\d{2}-\d{2}$/.test(s) ? null : 'Please pick a date.';
    case 'file': case 'signature': { const ok = v && typeof v === 'object' && db.files[v.key] && db.files[v.key].form === f.form && db.files[v.key].field === f.id;
      return ok ? null : f.type === 'file' ? 'Please upload the file again.' : 'Please sign again.'; }
    default: return s.length <= (f.type === 'long' ? 10000 : 1000) ? null : 'That answer is too long.';
  }
}
// the questions a person actually sees, following the jump logic with their answers
function path_(form, answers) {
  const seen = [], idx = Object.fromEntries(form.fields.map((f, i) => [f.id, i])); let i = 0, guard = 0;
  while (i < form.fields.length && guard++ < 500) { const f = form.fields[i]; seen.push(f); const a = answers[f.id], vals = Array.isArray(a) ? a : [a];
    const rule = (f.logic || []).find(r => vals.some(x => String(x ?? '').toLowerCase() === r.is.toLowerCase()));
    if (rule) { if (rule.to === 'end') break; if (idx[rule.to] > i) { i = idx[rule.to]; continue; } } i++; }
  return seen;
}
const isOpen = f => !f.closed && !(f.closeAt && Date.now() > f.closeAt) && !(f.limit && f.count >= f.limit);

// ---------- users & plans ----------
const planOf = u => (u && u.plan === 'pro' && (u.planUntil || 0) > Date.now() ? 'pro' : 'free');
const usage = u => { const m = month(); if (u.usageMonth !== m) { u.usageMonth = m; u.usage = 0; } return u.usage; };
async function stripe(p, form) {
  const r = await fetch((process.env.STRIPE_API || 'https://api.stripe.com/v1/') + p, { method: form ? 'POST' : 'GET', headers: { Authorization: 'Bearer ' + STRIPE, ...(form ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}) }, body: form ? new URLSearchParams(form) : undefined });
  const j = await r.json(); if (!r.ok) throw new Error((j.error && j.error.message) || 'Payment provider error'); return j;
}
const periodEnd = s => ((s.current_period_end || (s.items && s.items.data && s.items.data[0] && s.items.data[0].current_period_end) || 0) * 1000);
async function refreshPlan(u) { if (!STRIPE || !u.sub || (u.checkedAt || 0) > Date.now() - 6 * 36e5) return; u.checkedAt = Date.now();
  try { const s = await stripe('subscriptions/' + encodeURIComponent(u.sub)); if (['active', 'trialing'].includes(s.status)) u.planUntil = periodEnd(s) + 6 * 36e5; else if (['canceled', 'unpaid', 'incomplete_expired'].includes(s.status)) u.planUntil = 0; save(); } catch (_) {} }
async function mail(to, subject, html) { if (!RESEND || !to) return; try { await fetch(process.env.RESEND_API || 'https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + RESEND, 'Content-Type': 'application/json' }, body: JSON.stringify({ from: MAIL_FROM, to, subject, html }) }); } catch (_) {} }
// payments inside a form: the form owner connects their own Stripe account; the person filling it in pays the owner directly
async function ownerStripe(u, p, form) { const r = await fetch((process.env.STRIPE_API || 'https://api.stripe.com/v1/') + p, { method: form ? 'POST' : 'GET', headers: { Authorization: 'Bearer ' + u.stripeKey, ...(form ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}) }, body: form ? new URLSearchParams(form) : undefined, signal: AbortSignal.timeout(15000) });
  const j = await r.json(); if (!r.ok) throw new Error((j.error && j.error.message) || 'Stripe error'); return j; }
function calcOf(f, out) { const c = f.calc; if (!c || !c.on) return null; let t = c.base || 0;
  for (const q of f.fields) { const a = out[q.id]; if (a == null || a === '') continue;
    if (q.points) for (const x of [].concat(a)) t += q.points[x] || 0;
    if (q.mul && isFinite(+a)) t += +a * q.mul; }
  t = Math.round(t * 100) / 100; return { label: c.label, value: t, text: (c.prefix || '') + t.toLocaleString('en-US', { maximumFractionDigits: 2 }) + (c.suffix ? ' ' + c.suffix : '') }; }
const scoreOf = (f, out) => { const qs = f.fields.filter(q => q.correct != null); return { score: qs.filter(q => out[q.id] === q.correct).length, max: qs.length }; };
const unlocked = (f, pw) => !f.pw || (pw && checkPw(String(pw).slice(0, 100), f.pw));
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function finish(f, r, owner, out, hid, req, res) {
        db.responses[r.id] = r; if (r.dev) { f.devices = f.devices || []; if (!f.devices.includes(r.dev)) f.devices.push(r.dev); if (f.devices.length > 20000) f.devices.shift(); } f.count = (f.count || 0) + 1; owner.usage = usage(owner) + 1; save();
        if (f.notify) mail(f.owner, `New answer: ${f.title}`, `<h2>${esc(f.title)}</h2>${f.fields.filter(q => q.id in out).map(q => `<p><b>${esc(q.label)}</b><br>${esc([].concat(out[q.id]).join(', '))}</p>`).join('')}<p><a href="${base(req)}/app/forms/${f.id}/results">See all answers</a></p>`);
        if (f.copy) { const eq = f.fields.find(q => q.type === 'email' && typeof out[q.id] === 'string'); if (eq) mail(out[eq.id], `Your answers: ${f.title}`, `<p>Thanks for filling in <b>${esc(f.title)}</b>. Here is a copy of what you sent.</p>${f.fields.filter(q => q.id in out && q.type !== 'payment').map(q => `<p><b>${esc(q.label)}</b><br>${esc(out[q.id] && out[q.id].key ? (out[q.id].name || 'File') : [].concat(typeof out[q.id] === 'object' && !Array.isArray(out[q.id]) ? Object.entries(out[q.id]).map(([k, v]) => k + ': ' + v) : out[q.id]).join(', '))}</p>`).join('')}${r.max ? `<p><b>Score:</b> ${r.score} / ${r.max}</p>` : ''}`); }
        if (f.webhook && planOf(owner) === 'pro') { // send the answer to the owner's own system (Zapier, Make, their server…)
          const payload = { event: 'form.response', form: { id: f.id, title: f.title }, response: { id: r.id, submitted: new Date(r.at).toISOString(), hidden: hid, ...(r.calc != null ? { calculation: { label: f.calc ? f.calc.label : 'Total', value: r.calc } } : {}),
            answers: f.fields.filter(q => q.id in out).map(q => ({ id: q.id, question: q.label, type: q.type, answer: out[q.id] && out[q.id].key ? `${base(req)}/files/${out[q.id].key}` : out[q.id] })) } };
          fetch(f.webhook, { method: 'POST', headers: { 'Content-Type': 'application/json', 'User-Agent': 'Formsmith-Webhook' }, body: JSON.stringify(payload), signal: AbortSignal.timeout(8000) })
            .then(x => { f.webhookStatus = x.status; save(); }).catch(e => { f.webhookStatus = 'error'; save(); }); }
        return send(res, 200, { ok: true, thanks: f.thanks, redirect: f.redirect, ...(r.max ? { score: r.score, max: r.max } : {}), ...(r.calc != null && f.calc ? { calc: calcOf(f, r.answers) } : {}) });
}
// ---------- http ----------
const MIME = { '.xml': 'application/xml; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain' };
const send = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(obj)); };
// Custom domains (Pro): the owner's forms on their own domain, e.g. forms.theirsite.com. Shipvolta adds the domain
// and the HTTPS certificate through its API (SHIPVOLTA_API_KEY from the app page) and tells us the domain in X-Shipvolta-Domain.
const SV_KEY = process.env.SHIPVOLTA_API_KEY || '', SV_API = (process.env.SHIPVOLTA_API || 'https://shipvolta.com/api/v1/').replace(/\/?$/, '/');
async function sv(method, path, body) { const r = await fetch(SV_API + path, { method, headers: { Authorization: 'Bearer ' + SV_KEY, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(50000) });
  const j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(j.error || 'The domain service did not answer. Try again.'), { status: r.status }); return j; }
const domainOwner = req => { const h = String(req.headers['x-shipvolta-domain'] || '').toLowerCase().replace(/:\d+$/, ''); if (!h) return null; return Object.values(db.users).find(u => u.domain && u.domain.name === h && u.domain.status === 'active') || null; };
const domOut = u => u.domain ? { name: u.domain.name, status: u.domain.status, error: u.domain.error || null, records: u.domain.records || [], home: u.domain.home || '' } : null;
const base = req => PUBLIC_URL || ((req.headers['x-forwarded-proto'] || 'http') + '://' + req.headers.host);
const rate = new Map(); const limited = (k, max, ms) => { const a = (rate.get(k) || []).filter(t => Date.now() - t < ms); if (a.length >= max) return true; a.push(Date.now()); rate.set(k, a); return false; };
const pubForm = f => ({ once: !!f.once, calc: f.calc && f.calc.on ? f.calc : null, quiz: !!f.quiz, slug: f.slug, title: f.title, intro: f.intro, fields: f.fields, layout: f.layout, theme: f.theme, thanks: f.thanks, redirect: f.redirect, button: f.button, open: isOpen(f), hidden: f.hidden || [], upload: PLANS[planOf(db.users[f.owner])].upload, branding: planOf(db.users[f.owner]) !== 'pro' });
const ownForm = f => ({ ...pubForm(f), password: !!f.pw, id: f.id, closed: !!f.closed, limit: f.limit || 0, closeAt: f.closeAt || 0, notify: !!f.notify, copy: !!f.copy, webhook: f.webhook || '', count: f.count || 0, views: f.views || 0, starts: f.starts || 0, reach: f.reach || {}, created: f.created, updated: f.updated });

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x'), p = url.pathname, ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress).split(',')[0].trim();
  try {
    const DO = domainOwner(req);
    if (DO && !p.startsWith('/api/f/') && !p.startsWith('/f/') && !/\.(js|css|svg|png|ico|webp|woff2?)$/.test(p) && p !== '/api/info') { // only the owner's forms live on their domain
      const home = DO.domain.home && Object.values(db.forms).find(f => f.slug === DO.domain.home && f.owner === DO.email) || Object.values(db.forms).filter(f => f.owner === DO.email).sort((a, b) => (b.created || 0) - (a.created || 0))[0];
      res.writeHead(302, { Location: p === '/' && home ? '/f/' + home.slug : (PUBLIC_URL || 'https://formsmith.shipvolta.com') + (p === '/' ? '' : p) }); return res.end(); }
    if (p.startsWith('/api/')) {
      const maxBody = /\/upload$/.test(p) ? 72e6 : 2e6; let raw = ''; for await (const c of req) { raw += c; if (raw.length > maxBody) return send(res, 413, { error: 'That file is too big.' }); }
      let b = {}; try { b = raw ? JSON.parse(raw) : {}; } catch (_) { return send(res, 400, { error: 'Bad request' }); }
      const fslug = sl => { const f = Object.values(db.forms).find(x => x.slug === sl); return f && (!DO || f.owner === DO.email) ? f : undefined; };
      let m; const M = (method, re) => req.method === method && (typeof re === 'string' ? p === re : (m = p.match(re)));
      const tok = (req.headers.authorization || '').replace(/^Bearer /, ''), s = db.sessions[tok], me = s && db.users[s.user];

      if (M('GET', '/api/info')) return send(res, 200, { ai: !!MM_KEY, payments: !!STRIPE, currency: CURRENCY, plans: Object.entries(PLANS).map(([k, v]) => ({ id: k, ...v })), templates: Object.entries(TEMPLATES).map(([k, t]) => ({ id: k, title: t.title, n: t.fields.length, cat: t.cat || '', desc: t.desc || '', intro: t.intro || '', quiz: !!t.quiz, q: t.fields.map(f => [f.type, f.label]) })) });
      // forgot password: e-mail a one-hour link (same answer whether or not the account exists)
      if (M('POST', '/api/forgot')) {
        if (limited('forgot:' + ip, 5, 36e5)) return send(res, 429, { error: 'Too many tries. Wait a while and try again.' });
        if (!RESEND) return send(res, 400, { error: 'Password reset by e-mail is not switched on yet. Contact support.' });
        const email = clean(b.email, 120).toLowerCase(), u = db.users[email];
        if (u) { const t = id(24); db.resets = db.resets || {}; for (const [k, v] of Object.entries(db.resets)) if (Date.now() - v.at > 36e5 || v.user === email) delete db.resets[k]; db.resets[t] = { user: email, at: Date.now() }; save();
          const link = base(req) + '/reset?t=' + t;
          mail(email, 'Reset your Formsmith password', `<div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#16142b"><h2 style="margin:0 0 12px">Reset your password</h2><p>Someone (hopefully you) asked to reset the Formsmith password for ${email.replace(/</g, '&lt;')}. The link works for 1 hour.</p><p style="margin:24px 0"><a href="${link}" style="background:#5b3ff3;color:#fff;padding:12px 20px;border-radius:10px;text-decoration:none;font-weight:700">Choose a new password</a></p><p style="color:#667;font-size:13px">If you did not ask for this, ignore this e-mail. Your password stays the same.</p></div>`); }
        return send(res, 200, { ok: true });
      }
      if (M('POST', '/api/reset')) {
        const r = (db.resets || {})[String(b.t || '')]; if (!r || Date.now() - r.at > 36e5 || !db.users[r.user]) return send(res, 400, { error: 'This link has expired. Ask for a new one.' });
        const pw = String(b.password || ''); if (pw.length < 8) return send(res, 400, { error: 'Use at least 8 characters for your password.' });
        const u = db.users[r.user]; u.pw = hash(pw); delete db.resets[String(b.t)]; for (const [k, v] of Object.entries(db.sessions)) if (v.user === r.user) delete db.sessions[k];
        const t = id(24); db.sessions[t] = { user: r.user, at: Date.now() }; save(); return send(res, 200, { token: t, user: { email: r.user, name: u.name } });
      }
      if (M('POST', '/api/register') || M('POST', '/api/login')) {
        if (limited('auth:' + ip, 20, 6e5)) return send(res, 429, { error: 'Too many tries. Wait a few minutes.' });
        const email = clean(b.email, 120).toLowerCase(), pw = String(b.password || '');
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return send(res, 400, { error: 'Enter a valid email.' });
        if (p === '/api/register') { if (pw.length < 8) return send(res, 400, { error: 'Use at least 8 characters for your password.' }); if (db.users[email]) return send(res, 409, { error: 'That email already has an account. Sign in instead.' });
          db.users[email] = { email, name: clean(b.name, 80), pw: hash(pw), created: Date.now(), plan: 'free' }; }
        else if (!db.users[email] || !checkPw(pw, db.users[email].pw)) return send(res, 401, { error: 'Wrong email or password. Forgot it? Use "Forgot password" below.' });
        const t = id(24); db.sessions[t] = { user: email, at: Date.now() }; save(); return send(res, 200, { token: t, user: { email, name: db.users[email].name } });
      }

      // ----- public form -----
      if ((m = M('GET', /^\/api\/f\/([\w-]+)$/))) { const f = fslug(m[1]); if (!f) return send(res, 404, { error: 'This form does not exist.' });
        if (!unlocked(f, req.headers['x-form-password'])) { if (req.headers['x-form-password'] && limited('fpw:' + ip, 20, 6e5)) return send(res, 429, { error: 'Too many tries. Wait a few minutes.' }); return send(res, 401, { locked: true, title: f.title, theme: f.theme, error: req.headers['x-form-password'] ? 'Wrong password.' : 'This form is protected.' }); }
        if (url.searchParams.get('view') === '1') { f.views = (f.views || 0) + 1; save(); } return send(res, 200, { form: pubForm(f) }); }
      if ((m = M('POST', /^\/api\/f\/([\w-]+)\/upload$/))) { // a file or a signature for one question; the answer then points at it
        const f = fslug(m[1]); if (!f) return send(res, 404, { error: 'This form does not exist.' });
        if (!isOpen(f)) return send(res, 410, { error: 'This form is closed.' }); if (limited('up:' + ip, 60, 36e5)) return send(res, 429, { error: 'Too many uploads. Try again later.' });
        const q = f.fields.find(x => x.id === b.field && (x.type === 'file' || x.type === 'signature')); if (!q) return send(res, 400, { error: 'Bad upload.' });
        const mt = String(b.data || '').match(/^data:([\w/+.-]+);base64,(.*)$/); if (!mt) return send(res, 400, { error: 'That file could not be read.' });
        const buf = Buffer.from(mt[2], 'base64'), lim = PLANS[planOf(db.users[f.owner])].upload;
        if (!buf.length) return send(res, 400, { error: 'That file is empty.' }); if (buf.length > lim * 1048576) return send(res, 413, { error: `Files can be up to ${lim} MB.` });
        if (q.type === 'signature' && mt[1] !== 'image/png') return send(res, 400, { error: 'Bad signature.' });
        const key = id(12), name = q.type === 'signature' ? 'signature.png' : (clean(b.name, 120).replace(/[\\/:*?"<>|]+/g, '_') || 'file');
        fs.mkdirSync(path.join(FILES, f.id), { recursive: true }); fs.writeFileSync(path.join(FILES, f.id, key), buf);
        db.files[key] = { form: f.id, field: q.id, name, type: mt[1].slice(0, 100), size: buf.length, at: Date.now() }; save();
        return send(res, 200, { file: { key, name, size: buf.length } }); }
      if ((m = M('POST', /^\/api\/f\/([\w-]+)\/reach$/))) { const f = fslug(m[1]), q = clean(b.q, 40); if (f && f.fields.some(x => x.id === q) && !limited('reach:' + ip, 600, 36e5)) { f.reach = f.reach || {}; f.reach[q] = (f.reach[q] || 0) + 1; save(); } return send(res, 200, { ok: true }); }
      if ((m = M('POST', /^\/api\/f\/([\w-]+)\/start$/))) { const f = fslug(m[1]); if (f) { f.starts = (f.starts || 0) + 1; save(); } return send(res, 200, { ok: true }); }
      if ((m = M('POST', /^\/api\/f\/([\w-]+)$/))) {
        const f = fslug(m[1]); if (!f) return send(res, 404, { error: 'This form does not exist.' });
        if (!isOpen(f)) return send(res, 410, { error: 'This form is closed and no longer takes answers.' });
        if (b.website) return send(res, 200, { ok: true }); // bots fill the hidden field
        if (!unlocked(f, b.password)) return send(res, 401, { error: 'This form is protected.' });
        const dev = f.once ? require('crypto').createHash('sha256').update(f.id + ':' + clean(b.device, 64)).digest('hex').slice(0, 24) : '';
        if (f.once && clean(b.device, 64).length >= 16 && (f.devices || []).includes(dev)) return send(res, 409, { error: 'You have already answered this form. Thank you!', already: true });
        if (limited('sub:' + ip + f.id, 30, 36e5)) return send(res, 429, { error: 'Too many answers from you. Try again later.' });
        const owner = db.users[f.owner]; if (usage(owner) >= PLANS[planOf(owner)].monthly) return send(res, 402, { error: 'This form has reached its monthly answer limit. Please contact the form owner.' });
        const a = b.answers && typeof b.answers === 'object' ? b.answers : {}, out = {}, seen = path_(f, a);
        for (const q of seen) { if (q.type === 'statement') continue; let v = a[q.id]; if (typeof v === 'string') v = clean(v, 10000); if (Array.isArray(v)) v = v.map(x => clean(x, 300)).slice(0, 50);
          if (q.type === 'file' || q.type === 'signature') { const k = v && typeof v === 'object' ? String(v.key || '') : ''; v = db.files[k] ? { key: k, name: db.files[k].name, size: db.files[k].size } : (v ? { key: '' } : undefined); }
          q.form = f.id;
          const e = checkAnswer(q, v); delete q.form; if (e) return send(res, 400, { error: e, field: q.id }); if (v != null && v !== '' && !(Array.isArray(v) && !v.length)) out[q.id] = q.type === 'number' || q.type === 'rating' || q.type === 'scale' ? +v : v; }
        const hid = {}; for (const k of f.hidden || []) { const v = b.hidden && b.hidden[k]; if (v != null && v !== '') hid[k] = clean(v, 300); }
        const pay = seen.find(q => q.type === 'payment'), sc = f.quiz ? scoreOf(f, out) : null;
        const cl = calcOf(f, out), r = { id: id(8), ...(dev ? { dev } : {}), form: f.id, at: Date.now(), answers: out, ...(sc ? { score: sc.score, max: sc.max } : {}), ...(cl ? { calc: cl.value } : {}), ...(Object.keys(hid).length ? { hidden: hid } : {}), secs: Math.max(0, Math.min(36000, Math.round(+b.secs || 0))) };
        for (const v of Object.values(out)) if (v && v.key && db.files[v.key]) db.files[v.key].response = r.id;
        if (pay) { // hold the answer until the payment is made on the owner's Stripe
          if (!owner.stripeKey) return send(res, 400, { error: 'This form cannot take payments right now. Please contact its owner.' });
          r.status = 'pending'; db.responses[r.id] = r; save();
          try { const back = base(req) + '/f/' + f.slug; const cs = await ownerStripe(owner, 'checkout/sessions', { mode: 'payment', 'metadata[response]': r.id, 'payment_intent_data[metadata][response]': r.id, success_url: back + '?paid=' + r.id, cancel_url: back, ...(Object.values(out).find(v => typeof v === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) ? { customer_email: Object.values(out).find(v => typeof v === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) } : {}),
              'line_items[0][quantity]': '1', 'line_items[0][price_data][currency]': pay.currency, 'line_items[0][price_data][unit_amount]': String(Math.round(pay.amount * 100)), 'line_items[0][price_data][product_data][name]': (pay.label || f.title).slice(0, 200) });
            r.checkout = cs.id; save(); return send(res, 200, { pay: cs.url }); }
          catch (e) { delete db.responses[r.id]; save(); return send(res, 502, { error: 'Payment could not start: ' + e.message }); } }
        return finish(f, r, owner, out, hid, req, res);
      }
      if ((m = M('POST', /^\/api\/f\/([\w-]+)\/paid$/))) { const f = fslug(m[1]), r = f && db.responses[clean(b.response, 20)]; if (!r || r.form !== f.id) return send(res, 404, { error: 'Answer not found.' });
        if (r.status !== 'pending') return send(res, 200, { ok: true, thanks: f.thanks, redirect: f.redirect, ...(r.max ? { score: r.score, max: r.max } : {}), ...(r.calc != null && f.calc ? { calc: calcOf(f, r.answers) } : {}) });
        const owner = db.users[f.owner]; try { const cs = await ownerStripe(owner, 'checkout/sessions/' + encodeURIComponent(r.checkout)); if (cs.payment_status !== 'paid' || (cs.metadata || {}).response !== r.id) return send(res, 402, { error: 'The payment has not gone through yet.' });
          r.status = 'paid'; r.paid = { amount: cs.amount_total / 100, currency: cs.currency, pi: cs.payment_intent }; return finish(f, r, owner, r.answers, r.hidden || {}, req, res); } catch (e) { return send(res, 502, { error: e.message }); }
      }

      if (!me) return send(res, 401, { error: 'Please sign in.' });
      await refreshPlan(me);
      const mine = () => Object.values(db.forms).filter(f => f.owner === me.email).sort((x, y) => y.updated - x.updated);
      const own = fid => { const f = db.forms[fid]; return f && f.owner === me.email ? f : null; };
      if (M('GET', '/api/me')) return send(res, 200, { user: { domain: me.domain && me.domain.status === 'active' ? me.domain.name : null, email: me.email, name: me.name, plan: planOf(me), planUntil: me.planUntil || 0, usage: usage(me), limits: PLANS[planOf(me)], pay: { connected: !!me.stripeKey, test: /_test_/.test(me.stripeKey || ''), account: me.stripeAccount || '' } } });
      if (M('GET', '/api/me/domain')) return send(res, 200, { available: !!SV_KEY, domain: domOut(me) });
      if (M('POST', '/api/me/domain')) { if (!SV_KEY) return send(res, 400, { error: 'Custom domains are not switched on on this server yet.' }); if (planOf(me) !== 'pro') return send(res, 402, { error: 'Custom domains are part of Pro.' });
        const d = clean(b.domain, 253).toLowerCase().replace(/^[a-z]+:\/\//, '').replace(/[/?#].*$/, '').replace(/\.$/, ''); if (!/^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(d)) return send(res, 400, { error: 'Enter a domain like forms.yoursite.com' });
        if (Object.values(db.users).some(u => u !== me && u.domain && u.domain.name === d)) return send(res, 400, { error: 'That domain is already in use.' });
        if (me.domain) { try { await sv('DELETE', 'domains/' + encodeURIComponent(me.domain.name)); } catch (_) {} }
        try { const j = await sv('POST', 'domains', { domain: d }); me.domain = { name: d, status: j.domain.status, records: j.domain.records, error: null }; save(); return send(res, 200, { domain: domOut(me) }); }
        catch (e) { me.domain = null; save(); return send(res, e.status === 400 ? 400 : 502, { error: e.message }); } }
      if (M('POST', '/api/me/domain/verify')) { if (!me.domain) return send(res, 400, { error: 'Add a domain first.' });
        try { const j = await sv('POST', 'domains/' + encodeURIComponent(me.domain.name) + '/verify'); Object.assign(me.domain, { status: j.domain.status, error: j.domain.error || null, records: j.domain.records }); save(); return send(res, 200, { domain: domOut(me) }); }
        catch (e) { return send(res, 502, { error: e.message }); } }
      if (M('PUT', '/api/me/domain')) { if (!me.domain) return send(res, 400, { error: 'Add a domain first.' }); const h = clean(b.home, 40); if (h && !Object.values(db.forms).some(f => f.slug === h && f.owner === me.email)) return send(res, 400, { error: 'Pick one of your forms.' });
        me.domain.home = h; save(); return send(res, 200, { domain: domOut(me) }); }
      if (M('DELETE', '/api/me/domain')) { if (me.domain) { try { await sv('DELETE', 'domains/' + encodeURIComponent(me.domain.name)); } catch (_) {} } me.domain = null; save(); return send(res, 200, { domain: null }); }
      if (M('POST', '/api/me/stripe')) { const k = String(b.key || '').trim();
        if (!k) { delete me.stripeKey; delete me.stripeAccount; save(); return send(res, 200, { ok: true }); }
        if (!/^(sk|rk)_(live|test)_[A-Za-z0-9]{10,}$/.test(k)) return send(res, 400, { error: 'That does not look like a Stripe secret key. It starts with sk_live_ or rk_live_.' });
        try { const t = { stripeKey: k }; await ownerStripe(t, 'checkout/sessions?limit=1'); me.stripeKey = k; try { const a = await ownerStripe(t, 'account'); me.stripeAccount = (a.settings && a.settings.dashboard && a.settings.dashboard.display_name) || a.email || ''; } catch (_) { me.stripeAccount = ''; } save(); return send(res, 200, { ok: true, account: me.stripeAccount }); }
        catch (e) { return send(res, 400, { error: 'Stripe did not accept this key: ' + e.message }); } }
      if (M('POST', '/api/logout')) { delete db.sessions[tok]; save(); return send(res, 200, { ok: true }); }
      if (M('GET', '/api/forms')) return send(res, 200, { forms: mine().map(ownForm) });
      if (M('POST', '/api/forms/ai')) {
        if (!MM_KEY) return send(res, 400, { error: 'AI form building is not switched on yet.' });
        if (mine().length >= PLANS[planOf(me)].forms) return send(res, 402, { error: `The Free plan has ${PLANS.free.forms} forms. Delete one or upgrade to Pro for unlimited forms.` });
        const prompt = clean(b.prompt, 1000); if (prompt.length < 8) return send(res, 400, { error: 'Describe the form in a sentence or two.' });
        if (limited('ai:' + me.email, 20, 36e5)) return send(res, 429, { error: 'That is a lot of AI forms in an hour. Try again later.' });
        let t; try { t = await aiForm(prompt); } catch (e) { return send(res, 502, { error: e.message }); }
        const f = cleanForm({ ...t, layout: 'focus', theme: b.theme || 'ink', thanks: t.thanks || 'Thanks! Your answers have been sent.', button: '' }, { id: id(6), owner: me.email, created: Date.now(), updated: Date.now(), count: 0 });
        let slug; do slug = id(5).toLowerCase().replace(/[^a-z0-9]/g, 'x'); while (Object.values(db.forms).some(x => x.slug === slug)); f.slug = slug;
        db.forms[f.id] = f; save(); return send(res, 200, { form: ownForm(f) });
      }
      if (M('POST', '/api/forms')) {
        if (mine().length >= PLANS[planOf(me)].forms) return send(res, 402, { error: `The Free plan has ${PLANS.free.forms} forms. Delete one or upgrade to Pro for unlimited forms.` });
        const t = TEMPLATES[b.template] || TEMPLATES.blank, f = cleanForm({ ...JSON.parse(JSON.stringify(t)), layout: 'focus', theme: b.theme || 'ink', thanks: 'Thanks! Your answers have been sent.', button: '' }, { id: id(6), owner: me.email, created: Date.now(), updated: Date.now(), count: 0 });
        let slug; do slug = id(5).toLowerCase().replace(/[^a-z0-9]/g, 'x'); while (Object.values(db.forms).some(x => x.slug === slug)); f.slug = slug;
        db.forms[f.id] = f; save(); return send(res, 200, { form: ownForm(f) });
      }
      if ((m = M('GET', /^\/api\/forms\/([\w-]+)$/))) { const f = own(m[1]); return f ? send(res, 200, { form: ownForm(f) }) : send(res, 404, { error: 'Not found' }); }
      if ((m = M('PUT', /^\/api\/forms\/([\w-]+)$/))) { const f = own(m[1]); if (!f) return send(res, 404, { error: 'Not found' });
        cleanForm(b, f); f.updated = Date.now(); save(); return send(res, 200, { form: ownForm(f) }); }
      if ((m = M('POST', /^\/api\/forms\/([\w-]+)\/copy$/))) { const f = own(m[1]); if (!f) return send(res, 404, { error: 'Not found' });
        if (mine().length >= PLANS[planOf(me)].forms) return send(res, 402, { error: 'You have reached the forms on your plan.' });
        const c = { ...JSON.parse(JSON.stringify(f)), id: id(6), title: f.title + ' (copy)', created: Date.now(), updated: Date.now(), count: 0, views: 0, starts: 0 }; let slug; do slug = id(5).toLowerCase().replace(/[^a-z0-9]/g, 'x'); while (Object.values(db.forms).some(x => x.slug === slug)); c.slug = slug;
        db.forms[c.id] = c; save(); return send(res, 200, { form: ownForm(c) }); }
      if ((m = M('DELETE', /^\/api\/forms\/([\w-]+)$/))) { const f = own(m[1]); if (!f) return send(res, 404, { error: 'Not found' }); delete db.forms[f.id]; for (const r of Object.values(db.responses)) if (r.form === f.id) delete db.responses[r.id]; for (const [k, fl] of Object.entries(db.files)) if (fl.form === f.id) delete db.files[k]; fs.rmSync(path.join(FILES, f.id), { recursive: true, force: true }); save(); return send(res, 200, { ok: true }); }
      if ((m = M('GET', /^\/api\/forms\/([\w-]+)\/responses$/))) { const f = own(m[1]); if (!f) return send(res, 404, { error: 'Not found' });
        const rs = Object.values(db.responses).filter(r => r.form === f.id && r.status !== 'pending').sort((x, y) => y.at - x.at);
        return send(res, 200, { form: ownForm(f), responses: rs.slice(0, 5000) }); }
      if ((m = M('DELETE', /^\/api\/responses\/([\w-]+)$/))) { const r = db.responses[m[1]], f = r && own(r.form); if (!f) return send(res, 404, { error: 'Not found' }); delete db.responses[r.id]; for (const [k, fl] of Object.entries(db.files)) if (fl.response === r.id) { fs.rmSync(path.join(FILES, fl.form, k), { force: true }); delete db.files[k]; } f.count = Math.max(0, (f.count || 1) - 1); save(); return send(res, 200, { ok: true }); }

      // ----- plan -----
      if (M('POST', '/api/billing/checkout')) { if (!STRIPE) return send(res, 400, { error: 'Payments are not set up yet.' }); if (planOf(me) === 'pro') return send(res, 400, { error: 'You are already on Pro.' });
        try { const j = await stripe('checkout/sessions', { mode: 'subscription', success_url: base(req) + '/app/billing?paid={CHECKOUT_SESSION_ID}', cancel_url: base(req) + '/app/billing', customer_email: me.email, 'metadata[user]': me.email,
          'line_items[0][quantity]': '1', 'line_items[0][price_data][currency]': CURRENCY, 'line_items[0][price_data][unit_amount]': String(Math.round(PLANS.pro.price * 100)), 'line_items[0][price_data][recurring][interval]': 'month', 'line_items[0][price_data][product_data][name]': 'Formsmith Pro' });
          return send(res, 200, { url: j.url }); } catch (e) { return send(res, 502, { error: e.message }); } }
      if (M('POST', '/api/billing/confirm')) { const sid = clean(b.session, 200); if (!STRIPE || !sid) return send(res, 400, { error: 'Nothing to confirm.' });
        try { const j = await stripe('checkout/sessions/' + encodeURIComponent(sid) + '?expand[]=subscription'); if (j.status !== 'complete' || (j.metadata || {}).user !== me.email || !j.subscription) return send(res, 400, { error: 'That payment is not complete.' });
          me.plan = 'pro'; me.sub = j.subscription.id || j.subscription; me.planUntil = (periodEnd(j.subscription) || Date.now() + 31 * 864e5) + 6 * 36e5; save(); return send(res, 200, { ok: true, plan: 'pro' }); } catch (e) { return send(res, 502, { error: e.message }); } }
      if (M('POST', '/api/billing/cancel')) { if (!me.sub) return send(res, 400, { error: 'No subscription.' }); try { await stripe('subscriptions/' + encodeURIComponent(me.sub), { cancel_at_period_end: 'true' }); me.cancelled = true; save(); return send(res, 200, { ok: true }); } catch (e) { return send(res, 502, { error: e.message }); } }
      return send(res, 404, { error: 'Not found' });
    }
    // ----- uploaded files, for the form owner -----
    const fm = p.match(/^\/files\/([\w-]+)$/); if (fm) { const fl = db.files[fm[1]], s = db.sessions[url.searchParams.get('t') || ''], fo = fl && db.forms[fl.form];
      if (!fl || !s || !fo || fo.owner !== s.user) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('Not found (sign in to Formsmith first)'); }
      const safe = /^image\/(png|jpe?g|gif|webp)$/.test(fl.type);
      res.writeHead(200, { 'Content-Type': safe ? fl.type : 'application/octet-stream', 'Content-Disposition': `${safe && !url.searchParams.get('dl') ? 'inline' : 'attachment'}; filename="${fl.name.replace(/"/g, '')}"`, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, no-store' });
      return res.end(fs.readFileSync(path.join(FILES, fl.form, fm[1]))); }
    // ----- static -----
    let file = path.join(PUB, path.normalize(p).replace(/^(\.\.[/\\])+/, ''));
    if (!file.startsWith(PUB) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(PUB, 'index.html');
    const ext = path.extname(file), body = fs.readFileSync(file), gz = /gzip/.test(req.headers['accept-encoding'] || '') && /\.(html|js|css|svg|json)$/.test(ext);
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=300', ...(gz ? { 'Content-Encoding': 'gzip' } : {}), 'X-Content-Type-Options': 'nosniff' });
    res.end(gz ? zlib.gzipSync(body) : body);
  } catch (e) { console.error(e); if (!res.headersSent) send(res, 500, { error: 'Something went wrong.' }); }
}).listen(PORT, () => console.log('Formsmith on :' + PORT));
// uploads that never became part of a sent answer are removed after a day
setInterval(() => { let n = 0; for (const [k, fl] of Object.entries(db.files)) if (!fl.response && Date.now() - fl.at > 864e5) { fs.rmSync(path.join(FILES, fl.form, k), { force: true }); delete db.files[k]; n++; } if (n) save(); }, 36e5).unref();

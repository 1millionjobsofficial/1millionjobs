const $ = s => document.querySelector(s);
// Text is always added as text, never as HTML, because applicants type it
function el(tag, props = {}, ...kids) { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; }
const API = window.API_URL || '';
async function api(url, method = 'GET', body) {
  const r = await fetch(API + '/api/admin/' + url, { method, credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && url !== 'login') login();
  if (!r.ok) throw new Error(j.error || 'Request failed (error ' + r.status + ')');
  return j;
}
let data, tab = 'apps';
const act = fn => async e => { e.preventDefault(); try { await fn(e); } catch (x) { alert(x.message); } };
function login() {
  $('#bar').replaceChildren(el('b', {}, 'Admin login'));
  const email = el('input', { type: 'email', placeholder: 'Email', required: true }), pw = el('input', { type: 'password', placeholder: 'Password', required: true });
  $('#main').replaceChildren(el('form', { className: 'card', onsubmit: act(async () => { await api('login', 'POST', { email: email.value, password: pw.value }); await load(); }) }, email, pw, el('button', {}, 'Log in')));
}
async function load() { data = await api('overview'); show(); }
function show() {
  const nav = (name, label) => el('button', { onclick: () => { tab = name; show(); } }, label);
  $('#bar').replaceChildren(el('b', {}, '2 Million Jobs Admin'), nav('apps', 'Applications'), nav('jobs', 'Jobs'),
    el('button', { onclick: act(async () => { await api('logout', 'POST'); login(); }) }, 'Log out'));
  const stats = el('div', { className: 'card' }, `Users: ${data.users} · Paid applications: ${data.apps.length} · Fees: GH₵${data.revenue}`);
  const list = tab === 'apps' ? data.apps.map(appCard) : [jobForm(), ...data.jobs.map(jobCard)];
  $('#main').replaceChildren(stats, ...(list.length ? list : [el('p', {}, 'No applications yet.')]));
}
function appCard(a) {
  const status = el('select', { onchange: act(async () => { await api('applications/' + a.id, 'PATCH', { status: status.value }); await load(); }) }, ...data.statuses.map(s => el('option', {}, s)));
  status.value = a.status;
  return el('div', { className: 'card' }, el('b', {}, `${a.name} — ${a.job}${a.withdrawn ? ' (withdrawn)' : ''}`),
    el('div', {}, `${a.email} · ${a.phone} · ${a.address}`), el('div', {}, `${a.gender || ''} · ${a.extra || ''} · GH₵${a.fee} · ${a.created.slice(0, 10)}`), el('div', {}, a.note || ''),
    el('div', { className: 'row' }, status, el('a', { className: 'btn', href: `${API}/api/admin/applications/${a.id}/cv` }, 'Download CV')));
}
function jobCard(j) {
  return el('div', { className: 'card' }, el('b', {}, j.t + (j.closed ? ' (closed)' : '')), el('div', {}, `${j.co} · ${j.loc} · ${j.pay}`),
    el('div', { className: 'row' }, el('button', { onclick: () => { const f = jobForm(j); $('#main form').replaceWith(f); f.scrollIntoView(); } }, 'Edit'),
      el('button', { onclick: act(async () => { await api('jobs/' + j.id, 'PUT', { closed: !j.closed }); await load(); }) }, j.closed ? 'Reopen' : 'Close')));
}
function jobForm(j = {}) {
  const fields = { t: 'Job title', co: 'Company', loc: 'Location', area: 'City (local jobs)', cat: 'Category', pay: 'Pay', exp: 'Expiry date', d: 'Description' }, inp = {};
  for (const k in fields) inp[k] = el(k === 'd' ? 'textarea' : 'input', { placeholder: fields[k], value: j[k] || '', required: k !== 'area' && k !== 'exp' });
  inp.exp.type = 'date';
  const grp = el('select', { disabled: !!j.id }, el('option', { value: 'i' }, 'International'), el('option', { value: 'l' }, 'Local'));
  grp.value = j.id ? j.id[0] : 'i';
  const type = el('select', {}, ...['Full-time', 'Part-time', 'Contract', 'Remote'].map(t => el('option', {}, t))); type.value = j.type || 'Full-time';
  const visa = el('input', { type: 'checkbox', checked: !!j.visa }); visa.style.width = 'auto';
  return el('form', { className: 'card', onsubmit: act(async () => {
    const body = { type: type.value, visa: visa.checked ? 1 : 0 };
    for (const k in inp) body[k] = inp[k].value.trim();
    await api('jobs/' + (j.id || grp.value + Date.now().toString(36)), 'PUT', body); await load();
  }) }, el('b', {}, j.id ? 'Edit job' : 'Add a job'), grp, ...Object.values(inp), type, el('label', {}, visa, ' Visa sponsored'), el('div', { className: 'row' }, el('button', {}, 'Save job')));
}
load().catch(() => {});

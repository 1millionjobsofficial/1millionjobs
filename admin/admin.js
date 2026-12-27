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
  data = null; openId = null; tab = 'apps'; picked.clear();
  $('#bar').replaceChildren(el('b', {}, 'Admin login'));
  const email = el('input', { type: 'email', placeholder: 'Email', required: true }), pw = el('input', { type: 'password', placeholder: 'Password', required: true });
  $('#main').replaceChildren(el('form', { className: 'card', onsubmit: act(async () => { await api('login', 'POST', { email: email.value, password: pw.value }); await load(); }) }, email, pw, el('button', {}, 'Log in')));
}
async function load() {
  const o = await api('overview');
  const [site, userList, staff] = o.owner ? await Promise.all([api('settings'), api('users'), api('staff')]) : [{}, [], []];
  const shop = o.owner ? await api('shop') : null;
  data = { ...o, site, userList, staff, shop }; show();
}
const button = (label, fn) => el('button', { type: 'button', className: label === 'Delete' ? 'danger' : '', onclick: act(fn) }, label);
const badge = (text, kind = '') => el('span', { className: 'badge ' + kind }, text);
const remove = (what, url) => button('Delete', async () => { if (confirm(`Delete ${what} permanently?`)) { await api(url, 'DELETE'); await load(); } });
let query = '', only = '';
function searchable(items, text, card) {
  const list = el('div'), box = el('input', { type: 'search', placeholder: 'Search', value: query });
  const draw = () => { const found = items.filter(i => text(i).toLowerCase().includes(query.toLowerCase())); list.replaceChildren(...(found.length ? found.map(card) : [el('p', {}, 'Nothing found.')])); };
  box.oninput = () => { query = box.value; draw(); }; draw();
  return [el('div', { className: 'card' }, box), list];
}
function userCard(u) {
  return el('div', { className: 'card' }, el('b', {}, u.login + (u.blocked ? ' (blocked)' : '')), el('div', {}, `Paid applications: ${u.apps}`),
    el('div', { className: 'row' }, button(u.blocked ? 'Unblock' : 'Block', async () => { await api('users/' + u.id, 'PATCH', { blocked: !u.blocked }); await load(); }),
      button('Set new password', async () => { const password = prompt('New password (8 or more characters)'); if (password) { await api('users/' + u.id, 'PATCH', { password }); alert('Password changed.'); } }),
      remove('this user with their applications and CVs', 'users/' + u.id)));
}
function exportCsv() {
  const cols = ['created', 'name', 'email', 'phone', 'address', 'job', 'status', 'fee', 'paid'];
  const cell = v => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
  const csv = [cols, ...data.apps.map(a => cols.map(c => a[c]))].map(r => r.map(cell).join(',')).join('\n');
  el('a', { href: URL.createObjectURL(new Blob([csv], { type: 'text/csv' })), download: 'applications.csv' }).click();
}
function settingsForm() {
  const labels = { banner: 'Announcement at the top of the website (empty = none)', whatsapp: 'WhatsApp number with country code (empty = no button)',
    feeLocal: 'Local job fee (GH₵)', feeIntl: 'International job fee (GH₵)', payLater: 'If online payment is not set up, still receive applications (marked Not paid)', signups: 'Allow new sign-ups', applications: 'Accept applications',
    maintenance: 'Maintenance mode (covers the whole website)', maintenanceText: 'Maintenance message' };
  const inp = {}, rows = Object.entries(labels).map(([k, label]) => {
    const v = data.site[k];
    if (typeof v === 'boolean') { inp[k] = el('input', { type: 'checkbox', checked: v }); inp[k].style.width = 'auto'; return el('p', {}, el('label', {}, inp[k], ' ' + label)); }
    inp[k] = el('input', { type: typeof v === 'number' ? 'number' : 'text', value: v, maxLength: 500 }); return el('label', {}, label, inp[k]);
  });
  return el('form', { className: 'card', onsubmit: act(async () => {
    const body = {};
    for (const k in inp) body[k] = typeof data.site[k] === 'boolean' ? inp[k].checked : typeof data.site[k] === 'number' ? Number(inp[k].value) : inp[k].value.trim();
    await api('settings', 'PUT', body); await load(); alert('Saved. Visitors see it when they reload the website.');
  }) }, el('b', {}, 'Website controls'), ...rows, el('div', { className: 'row' }, el('button', {}, 'Save settings')));
}
function show() {
  const fresh = data.apps.filter(a => !a.seen).length;
  document.title = (fresh ? `(${fresh}) ` : '') + 'Admin – 2 Million Jobs';
  const nav = (name, label) => el('button', { className: name === tab ? 'on' : '', onclick: () => { openId = null; query = ''; tab = name; show(); } }, label);
  $('#bar').replaceChildren(el('b', {}, '2 Million Jobs Admin'), nav('apps', 'Applications' + (fresh ? ` (${fresh} new)` : '')),
    ...(data.owner ? [nav('jobs', 'Jobs'), nav('users', 'Users'), nav('site', 'Website'), nav('staff', 'Staff'), nav('shop', 'Shop' + (data.shop.orders.some(o => o.status === 'New') ? ` (${data.shop.orders.filter(o => o.status === 'New').length})` : '')),
      el('a', { className: 'btn', href: API + '/api/admin/backup' }, 'Backup')] : []),
    el('button', { onclick: act(async () => { await api('logout', 'POST'); login(); }) }, 'Log out'));
  const tile = (label, value) => el('div', { className: 'stat' }, el('strong', {}, String(value)), label);
  const stats = el('div', { className: 'stats' }, tile('Applications', data.apps.length), tile('New', fresh), tile('Paid', data.apps.filter(a => a.paid).length), tile('Users', data.users),
    ...(data.owner ? [tile('Fees collected', 'GH₵' + data.revenue), tile('GH₵250 received', 'GH₵' + 250 * data.apps.filter(a => a.due_paid).length),
      tile('GH₵250 owing', 'GH₵' + 250 * data.apps.filter(a => a.agreed && !a.due_paid && !a.withdrawn && a.status === 'Offer').length)] : []));
  let list;
  if (tab === 'site') list = [settingsForm()];
  else if (tab === 'staff') list = staffView();
  else if (tab === 'shop') list = shopView();
  else if (tab === 'users') list = searchable(data.userList, u => u.login, userCard);
  else if (tab === 'jobs') list = [jobForm(), ...data.jobs.map(jobCard)];
  else if (data.apps.some(a => a.id === openId)) list = [detail(data.apps.find(a => a.id === openId))];
  else {
    const filter = el('select', { onchange: () => { only = filter.value; show(); } }, el('option', { value: '' }, 'All statuses'), ...data.statuses.map(s => el('option', {}, s)));
    filter.value = only;
    list = [el('div', { className: 'row' }, filter, button('Export to CSV', async () => exportCsv()), button('Refresh', load)), bulkBar(),
      ...searchable(data.apps.filter(a => !only || a.status === only), a => `${a.name} ${a.email} ${a.phone} ${a.job}`, appCard)];
  }
  $('#main').replaceChildren(stats, ...list);
}
let openId = null;
const picked = new Set();
// Check for new applications, without redrawing while you are typing or reading one
setInterval(() => { if (data && tab === 'apps' && openId === null && !document.hidden && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) load().catch(() => {}); }, 30000);
function bulkBar() {
  const status = el('select', {}, ...data.statuses.map(s => el('option', {}, s)));
  return el('div', { className: 'row' }, el('span', {}, 'Move ticked to'), status, button('Apply', async () => {
    const ids = data.apps.filter(a => picked.has(a.id)).map(a => a.id);
    if (!ids.length) return alert('Tick at least one application.');
    if (confirm(`Move ${ids.length} application(s) to ${status.value}?`)) { await api('applications', 'PATCH', { ids, status: status.value }); picked.clear(); await load(); }
  }));
}
function productForm(p = {}) {
  const name = el('input', { placeholder: 'Product name', value: p.name || '', required: true, maxLength: 100 });
  const price = el('input', { type: 'number', step: '0.01', min: '0.01', placeholder: 'Price (GH₵)', value: p.price || '', required: true });
  const info = el('textarea', { placeholder: 'Description', value: p.info || '', maxLength: 1000 });
  const category = el('input', { placeholder: 'Category (optional, e.g. Stationery)', value: p.category || '', maxLength: 40 });
  const unit = el('input', { placeholder: 'Sold per (optional, e.g. m²)', value: p.unit || '', maxLength: 10 });
  const oldprice = el('input', { type: 'number', step: '0.01', min: '0', placeholder: 'Old price, to show a sale (optional)', value: p.oldprice || '' });
  const image = el('input', { type: 'file', accept: '.jpg,.jpeg,.png,.webp' });
  return el('form', { className: 'card', id: 'product', onsubmit: act(async () => {
    const f = new FormData(); if (p.id) f.append('id', p.id);
    f.append('name', name.value); f.append('price', price.value); f.append('info', info.value); f.append('category', category.value); f.append('unit', unit.value); f.append('oldprice', oldprice.value); if (image.files[0]) f.append('image', image.files[0]);
    const r = await fetch(API + '/api/admin/products', { method: 'POST', credentials: 'include', body: f });
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'Could not save the product.');
    await load();
  }) }, el('b', {}, p.id ? 'Edit product' : 'Add a product'), name, price, unit, oldprice, category, info, el('label', {}, 'Picture (JPG, PNG or WebP, up to 2 MB)', image), el('button', {}, 'Save product'));
}
function shopView() {
  const orders = data.shop.orders.map(o => {
    const change = async body => { await api('orders/' + o.id, 'PATCH', body); await load(); };
    const status = el('select', { onchange: act(() => change({ status: status.value })) }, ...data.shop.statuses.map(s => el('option', {}, s))); status.value = o.status;
    return el('div', { className: 'card' }, el('b', {}, `#${o.id} · ${o.item.includes('×') ? o.item : o.qty + ' × ' + o.item} — GH₵${o.total}`), el('div', {}, `${o.name} · ${o.phone} · ${o.email} · ${o.address}`),
      el('div', { className: 'row' }, o.paid ? badge('Paid', 'good') : badge('NOT PAID', 'warn'), status,
        ...(o.paid ? [] : [button('Mark as paid', async () => { if (confirm('Confirm you received the money?')) await change({ paid: true }); })])),
      button(o.note ? 'Change message to buyer' : 'Send message to buyer', async () => { const note = prompt('Message the buyer will see with this order', o.note || ''); if (note !== null) await change({ note }); }),
      ...(o.note ? [el('p', {}, 'Message: ' + o.note)] : []));
  });
  const products = data.shop.products.map(p => el('div', { className: 'card' }, el('b', {}, `${p.name} — GH₵${p.price}`), p.active ? '' : ' (hidden)', p.soldout ? ' (sold out)' : '', el('div', {}, p.info),
    el('div', { className: 'row' }, button('Edit', async () => { const f = productForm(p); $('#product').replaceWith(f); f.scrollIntoView(); }),
      button(p.active ? 'Hide' : 'Show', async () => { await api('products/' + p.id, 'PATCH', { active: !p.active }); await load(); }), button(p.soldout ? 'Back in stock' : 'Mark sold out', async () => { await api('products/' + p.id, 'PATCH', { soldout: !p.soldout }); await load(); }), remove('this product', 'products/' + p.id))));
  return [productForm(), el('h3', {}, 'Products'), ...products, el('h3', {}, 'Orders'), ...(orders.length ? orders : [el('p', {}, 'No orders yet.')])];
}
function staffView() {
  const email = el('input', { type: 'email', placeholder: 'Staff email', required: true }), pw = el('input', { type: 'password', placeholder: 'Password (10 or more characters)', required: true, autocomplete: 'new-password' });
  return [el('form', { className: 'card', onsubmit: act(async () => { await api('staff', 'POST', { email: email.value, password: pw.value }); await load(); }) },
      el('b', {}, 'Add a staff account'), el('p', {}, 'Staff can view applications and CVs, and update status, messages and notes. Nothing else.'), email, pw, el('button', {}, 'Add')),
    ...data.staff.map(s => el('div', { className: 'card' }, el('b', {}, s.email), el('div', { className: 'row' }, remove('this staff account', 'staff/' + s.id))))];
}
function appCard(a) {
  const tick = el('input', { type: 'checkbox', checked: picked.has(a.id), ariaLabel: 'Select ' + a.name, onchange: () => tick.checked ? picked.add(a.id) : picked.delete(a.id) });
  const card = el('div', { className: 'card' }, tick, ' ', el('b', {}, `${a.seen ? '' : 'NEW · '}${a.name} — ${a.job}`),
    el('div', { className: 'row' }, badge(a.status, a.status === 'Rejected' ? 'bad' : a.status === 'Offer' ? 'good' : ''), a.paid ? badge('Paid', 'good') : badge('NOT PAID', 'warn'),
      ...(a.agreed && a.status === 'Offer' ? [a.due_paid ? badge('GH₵250 paid', 'good') : badge('GH₵250 owing', 'bad')] : []),
      ...(a.withdrawn ? [badge('Withdrawn', 'bad')] : []), el('span', {}, a.created.slice(0, 10))),
    el('div', { className: 'row' }, button('Open', async () => { openId = a.id; if (!a.seen) { await api('applications/' + a.id, 'PATCH', { seen: true }); a.seen = 1; } show(); scrollTo(0, 0); })));
  if (!a.seen) card.style.cssText = 'border-left:6px solid #e8a000;background:#fff8e6';
  return card;
}
function detail(a) {
  const change = async body => { await api('applications/' + a.id, 'PATCH', body); await load(); };
  const status = el('select', { onchange: act(() => change({ status: status.value })) }, ...data.statuses.map(s => el('option', {}, s)));
  status.value = a.status;
  const note = el('textarea', { value: a.adminNote || '', rows: 4, maxLength: 2000 }); note.style.cssText = 'width:100%;box-sizing:border-box';
  const message = el('textarea', { value: a.msg || '', rows: 3, maxLength: 500, placeholder: 'Example: Your documents are being processed.' }); message.style.cssText = 'width:100%;box-sizing:border-box';
  const line = (label, value) => el('p', {}, el('b', {}, label + ': '), value || '—');
  const link = (label, href) => el('a', { className: 'btn', href, target: '_blank', rel: 'noopener' }, label);
  const cv = `${API}/api/admin/applications/${a.id}/cv`, phone = a.phone.replace(/\D/g, '').replace(/^0/, '233');
  return el('div', { className: 'card' }, button('← Back to list', async () => { openId = null; show(); }),
    el('h2', {}, a.name), line('Job', a.job), line('Sent', a.created), line('Email', a.email), line('Phone', a.phone), line('Address', a.address),
    line('Gender', a.gender), line('Extra answer', a.extra), line('Message', a.note), line('CV', a.cv_name),
    line('Payment', (a.paid ? 'Paid' : 'Not paid') + ` (GH₵${a.fee})`), line('Withdrawn by applicant', a.withdrawn ? 'Yes' : 'No'),
    line('GH₵250 approval fee', !a.agreed ? 'Applicant was not asked to agree to it' : a.due_paid ? 'Paid' : a.status === 'Offer' ? 'Owing' : 'Due when the stage is Offer'),
    ...(data.owner && a.agreed && !a.due_paid && a.status === 'Offer' ? [button('Mark GH₵250 received', async () => { if (confirm('Confirm you received GH₵250?')) await change({ duePaid: true }); })] : []),
    el('div', { className: 'row' }, ...(/\.pdf$/i.test(a.cv_name) ? [link('View CV', cv + '?view=1')] : []), link('Download CV', cv),
      link('Email applicant', 'mailto:' + encodeURIComponent(a.email)), link('WhatsApp', 'https://wa.me/' + phone)),
    el('p', {}, el('b', {}, 'Status (the applicant sees this in their account)')), status,
    el('p', {}, el('b', {}, 'Message to the applicant (they can read this)')), message,
    el('div', { className: 'row' }, button('Send update', async () => { await change({ msg: message.value }); alert('Update sent.'); })),
    el('p', {}, el('b', {}, 'Private note (only admins see this)')), note,
    el('div', { className: 'row' }, button('Save note', async () => { await change({ note: note.value }); alert('Note saved.'); }),
      ...(a.paid || !data.owner ? [] : [button('Mark as paid', async () => { if (confirm('Confirm you received the money?')) await change({ paid: true }); })]),
      ...(data.owner ? [remove('this application and its CV', 'applications/' + a.id)] : [])));
}
function jobCard(j) {
  const thumb = j.image ? [el('img', { src: `${API}/api/jobs/${j.id}/image?v=${j.image}`, alt: '', width: 120 }), el('br')] : [];
  return el('div', { className: 'card' }, ...thumb, el('b', {}, j.t + (j.closed ? ' (closed)' : '')), el('div', {}, `${j.co} · ${j.loc} · ${j.pay}`),
    el('div', { className: 'row' }, el('button', { onclick: () => { const f = jobForm(j); $('#main form').replaceWith(f); f.scrollIntoView(); } }, 'Edit'),
      el('button', { onclick: act(async () => { await api('jobs/' + j.id, 'PUT', { closed: !j.closed }); await load(); }) }, j.closed ? 'Reopen' : 'Close'),
      button(j.featured ? 'Unpin' : 'Pin to top', async () => { await api('jobs/' + j.id, 'PUT', { featured: j.featured ? 0 : 1 }); await load(); }),
      remove('this job', 'jobs/' + j.id)));
}
function jobForm(j = {}) {
  const fields = { t: 'Job title', co: 'Company', loc: 'Location', area: 'City (local jobs)', cat: 'Category', pay: 'Pay', exp: 'Expiry date', d: 'Description' }, inp = {};
  for (const k in fields) inp[k] = el(k === 'd' ? 'textarea' : 'input', { placeholder: fields[k], value: j[k] || '', required: k !== 'area' && k !== 'exp' });
  inp.exp.type = 'date';
  const grp = el('select', { disabled: !!j.id }, el('option', { value: 'i' }, 'International'), el('option', { value: 'l' }, 'Local'));
  grp.value = j.id ? j.id[0] : 'i';
  const type = el('select', {}, ...['Full-time', 'Part-time', 'Contract', 'Remote'].map(t => el('option', {}, t))); type.value = j.type || 'Full-time';
  const visa = el('input', { type: 'checkbox', checked: !!j.visa }); visa.style.width = 'auto';
  const image = el('input', { type: 'file', accept: '.jpg,.jpeg,.png,.webp' });
  const drop = el('input', { type: 'checkbox' });
  return el('form', { className: 'card', onsubmit: act(async () => {
    if (image.files[0] && image.files[0].size > 2 * 1024 * 1024) throw new Error('The picture is larger than 2 MB.');
    const id = j.id || grp.value + Date.now().toString(36);
    const body = { type: type.value, visa: visa.checked ? 1 : 0 };
    for (const k in inp) body[k] = inp[k].value.trim();
    await api('jobs/' + id, 'PUT', body);
    if (image.files[0]) {
      const f = new FormData(); f.append('image', image.files[0]);
      const r = await fetch(`${API}/api/admin/jobs/${id}/image`, { method: 'POST', credentials: 'include', body: f });
      if (!r.ok) { await load(); throw new Error('The job was saved, but the picture was not. Use Edit to try again.'); }
    } else if (drop.checked) await api(`jobs/${id}/image`, 'DELETE');
    await load();
  }) }, el('b', {}, j.id ? 'Edit job' : 'Add a job'), grp, ...Object.values(inp), type, el('label', {}, visa, ' Visa sponsored'),
    el('label', {}, 'Job picture (optional: JPG, PNG or WebP, up to 2 MB)', image), ...(j.image ? [el('label', {}, drop, ' Remove the current picture')] : []), el('div', { className: 'row' }, el('button', {}, 'Save job')));
}
load().catch(() => {});

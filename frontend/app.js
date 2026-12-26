// Connects the page to the server
(function () {
  const API = window.API_URL || '';
  async function api(url, method, body) {
    const form = body instanceof FormData;
    const r = await fetch(API + url, { method, credentials: 'include', body: form ? body : body && JSON.stringify(body), headers: body && !form ? { 'Content-Type': 'application/json' } : {} });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'Request failed (error ' + r.status + ' from ' + url + ')');
    return j;
  }
  let logged = false, timer;
  save = function () {
    if (!logged) return;
    clearTimeout(timer);
    timer = setTimeout(() => api('/api/me', 'PUT', { saved: S.saved, p: S.p }).catch(e => toast(e.message)), 500);
  };
  // Settings chosen in the admin dashboard
  function control(s) {
    document.querySelectorAll('.mj-ctl').forEach(e => e.remove());
    const add = (tag, text, css) => { const e = document.createElement(tag); e.className = 'mj-ctl'; e.textContent = text; e.style.cssText = css; document.body.prepend(e); return e; };
    if (s.banner) add('div', s.banner, 'background:#ffd54a;color:#17233b;padding:10px 16px;text-align:center;font-weight:600');
    if (s.whatsapp) { const a = add('a', 'WhatsApp us', 'position:fixed;right:16px;bottom:80px;z-index:50;background:#128c4a;color:#fff;padding:10px 16px;border-radius:99px;text-decoration:none'); a.href = 'https://wa.me/' + s.whatsapp.replace(/\D/g, ''); a.target = '_blank'; a.rel = 'noopener'; }
    if (s.maintenance) add('div', s.maintenanceText, 'position:fixed;inset:0;z-index:9999;background:#102b52;color:#fff;display:flex;align-items:center;justify-content:center;padding:24px;text-align:center;font-size:20px');
  }
  async function sync() {
    const d = await api('/api/jobs');
    JOBS = d.jobs; FEE = i => d.fees[i ? 1 : 0];
    control(d.site || {});
    try {
      Object.assign(S, await api('/api/me'));
      logged = true; localStorage.setItem('mj_session', 'server');
    } catch (e) {
      S.apps = []; S.saved = []; S.p = {};
      localStorage.removeItem('mj_session'); localStorage.removeItem('wb2');
    }
    render();
  }

  // Pick up status changes made by the admin without reloading the page
  async function refresh() {
    if (!logged || document.hidden || document.querySelector('dialog[open]')) return;
    const d = await api('/api/me').catch(() => null);
    if (d && JSON.stringify(d.apps) !== JSON.stringify(S.apps)) { S.apps = d.apps; render(); }
  }
  setInterval(refresh, 30000); addEventListener('hashchange', refresh);

  // Password recovery without email
  function popup(title, text, fields, label, submit) {
    const make = (tag, props) => Object.assign(document.createElement(tag), props);
    const d = make('dialog', {}), form = make('form', {}), msg = make('p', {});
    d.style.cssText = 'max-width:360px;width:90%;border:0;border-radius:12px;padding:20px'; msg.style.color = '#b42318';
    const inputs = fields.map(([placeholder, type]) => { const i = make('input', { placeholder, type, required: true }); i.style.cssText = 'width:100%;box-sizing:border-box;margin-bottom:8px;padding:10px'; return i; });
    const ok = make('button', { className: 'btn m', textContent: label }), close = make('button', { type: 'button', className: 'btn', textContent: 'Close' });
    close.onclick = () => d.close(); d.onclose = () => d.remove();
    form.onsubmit = async e => { e.preventDefault(); e.stopPropagation(); ok.disabled = true;
      try { const next = await submit(inputs.map(i => i.value)); d.close(); if (next) next(); } catch (x) { msg.textContent = x.message; ok.disabled = false; } };
    form.append(make('h3', { textContent: title }), make('p', { textContent: text }), ...inputs, msg, ok, ' ', ...(fields.length ? [close] : []));
    d.append(form); document.body.append(d); d.showModal();
    if (!fields.length) d.oncancel = e => e.preventDefault();
  }
  const showCode = code => popup('Save your recovery code', code + ' — Write it down or take a screenshot. You need it if you forget your password. It is not shown again.', [], 'I have saved it', () => {});
  const forgot = () => popup('Reset your password', 'Enter your recovery code. No code? Contact support.', [['Email or phone number', 'text'], ['Recovery code', 'text'], ['New password (8 or more characters)', 'password']], 'Reset password', async ([login, code, password]) => {
    const r = await api('/api/reset', 'POST', { login, code, password });
    if (!location.hash || location.hash === '#home') location.hash = 'intl-overview';
    await sync(); return () => showCode(r.code);
  });
  const getCode = () => popup('Recovery code', 'Enter your password to get a new code. Any older code stops working.', [['Password', 'password']], 'Get code', async ([password]) => {
    const r = await api('/api/recovery', 'POST', { password }); return () => showCode(r.code);
  });
  new MutationObserver(() => {
    const add = (id, text, fn, place, where) => { if (document.getElementById(id) || !place) return; const b = document.createElement('button'); b.type = 'button'; b.id = id; b.className = 'btn'; b.textContent = text; b.style.margin = '8px 8px 0 0'; b.onclick = fn; place[where](b); };
    if (document.querySelector('#ap2')?.autocomplete === 'current-password') add('mj-forgot', 'Forgot password?', forgot, document.querySelector('#ae'), 'before');
    add('mj-code', 'Get recovery code', getCode, document.querySelector('#lo2'), 'after');
  }).observe(document.body, { childList: true, subtree: true });

  // Shop tab in the dashboard
  V.push(['shop', 'Shop', 'M5 8h14l-1 12H6zM9 8a3 3 0 016 0']);
  const node = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
  document.head.append(node('style', { textContent: `
#mj-shop{color:#1c2430;grid-column:1/-1}
#mj-shop h2{font-size:26px;margin:0 0 4px}#mj-shop h3{font-size:16px;margin:0}
.sh-note{margin:0 0 18px;color:#5f6875}
.sh-tools{display:flex;gap:10px;flex-wrap:wrap;border-bottom:1px solid #d9dde3;padding-bottom:14px;margin-bottom:20px}
.sh-tools input,.sh-tools select,.sh-modal input{font:inherit;padding:9px 12px;border:1px solid #c6ccd5;border-radius:6px;background:#fff;color:#1c2430}
.sh-tools input{flex:1;min-width:180px}
.sh-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:18px;margin-bottom:32px}
.sh-card{background:#fff;border:1px solid #d9dde3;border-radius:8px;overflow:hidden;display:flex;flex-direction:column}
.sh-pic{aspect-ratio:1;width:100%;border:0;padding:0;background:#eef0f3;color:#79818d;font:14px system-ui,sans-serif;cursor:pointer;display:flex;align-items:center;justify-content:center}
.sh-pic img{width:100%;height:100%;object-fit:cover}
.sh-body{padding:12px 14px 14px;display:flex;flex-direction:column;flex:1;gap:6px}
.sh-body p{margin:0;font-size:14px;color:#5f6875;flex:1;overflow-wrap:anywhere}
.sh-foot,.sh-row{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-top:6px}
.sh-price{font-weight:700;font-size:17px}
.sh-buy{background:#102b52;color:#fff;border:0;border-radius:6px;padding:9px 20px;font:600 14px system-ui,sans-serif;cursor:pointer}
.sh-order{background:#fff;border:1px solid #d9dde3;border-radius:8px;padding:12px 14px;margin-top:10px}
.sh-status{font-size:14px;color:#5f6875;margin-top:4px}
.sh-empty{grid-column:1/-1;padding:32px 0;color:#5f6875}
.sh-modal{width:min(420px,92vw);border:1px solid #c6ccd5;border-radius:8px;padding:20px;background:#fff;color:#1c2430}
.sh-modal::backdrop{background:#0008}
.sh-modal h3{margin:0 0 6px}.sh-modal p{white-space:pre-line;overflow-wrap:anywhere;color:#5f6875}
.sh-modal input{width:100%;box-sizing:border-box;margin-bottom:10px}
.sh-modal label{font-size:13px;font-weight:600}
.sh-plain{background:none;border:0;cursor:pointer;font:inherit;color:#5f6875}
` }));
  const money = n => 'GH₵' + Number(n).toFixed(2);
  function picture(p, onclick) {
    const b = node('button', { type: 'button', className: 'sh-pic', ariaLabel: 'View ' + p.name, onclick });
    b.append(p.hasImage ? node('img', { src: API + '/api/shop/image/' + p.id, alt: p.name, loading: 'lazy' }) : 'No photo');
    return b;
  }
  function modal(...kids) {
    const d = node('dialog', { className: 'sh-modal' }, ...kids);
    d.onclose = () => d.remove(); document.body.append(d); d.showModal(); return d;
  }
  function view(p) {
    const d = modal(picture(p), node('h3', { textContent: p.name }), node('p', { textContent: p.info }),
      node('div', { className: 'sh-row' }, node('span', { className: 'sh-price', textContent: money(p.price) }),
        node('span', {}, node('button', { className: 'sh-plain', textContent: 'Close', onclick: () => d.close() }), node('button', { className: 'sh-buy', textContent: 'Buy now', onclick: () => { d.close(); buy(p); } }))));
  }
  async function shop() {
    const page = document.querySelector('#page');
    if (!page || route().v !== 'shop' || page.querySelector('#mj-shop')) return;
    const box = node('div', { id: 'mj-shop' },
      node('h2', { textContent: 'Shop' }), node('p', { className: 'sh-note', textContent: 'Choose an item and place your order.' }));
    page.replaceChildren(box);
    try {
      const [items, orders] = await Promise.all([api('/api/shop'), logged ? api('/api/shop/orders') : []]);
      const grid = node('div', { className: 'sh-grid' });
      const search = node('input', { type: 'search', placeholder: 'Search the shop', ariaLabel: 'Search the shop' });
      const sort = node('select', { ariaLabel: 'Sort products' }, ...[['new', 'Newest'], ['low', 'Price: low to high'], ['high', 'Price: high to low']].map(([value, textContent]) => node('option', { value, textContent })));
      const draw = () => {
        const list = items.filter(p => (p.name + ' ' + p.info).toLowerCase().includes(search.value.toLowerCase()));
        if (sort.value !== 'new') list.sort((a, b) => sort.value === 'low' ? a.price - b.price : b.price - a.price);
        grid.replaceChildren(...list.map(p => node('article', { className: 'sh-card' }, picture(p, () => view(p)),
          node('div', { className: 'sh-body' }, node('h3', { textContent: p.name }), node('p', { textContent: p.info }),
            node('div', { className: 'sh-foot' }, node('span', { className: 'sh-price', textContent: money(p.price) }), node('button', { className: 'sh-buy', textContent: 'Buy', onclick: () => buy(p) }))))));
        if (!list.length) grid.append(node('div', { className: 'sh-empty', textContent: items.length ? 'Nothing matches your search.' : 'New products are on the way. Check back soon.' }));
      };
      search.oninput = sort.onchange = draw; draw();
      box.append(node('div', { className: 'sh-tools' }, search, sort), grid);
      if (orders.length) box.append(node('h3', { textContent: 'My orders' }), ...orders.map(o => node('div', { className: 'sh-order' },
        node('div', { className: 'sh-row' }, node('strong', { textContent: `${o.qty} × ${o.item}` }), node('span', { textContent: money(o.total) })),
        node('div', { className: 'sh-status', textContent: `${o.status === 'New' ? 'Received' : o.status} · ${o.paid ? 'Paid' : 'Not paid'}` }))));
    } catch (x) { box.append(node('p', { textContent: x.message })); }
  }
  const redraw = () => { document.querySelector('#mj-shop')?.remove(); shop(); };
  function buy(p) {
    if (!logged) return toast('Please log in to order.');
    const inputs = {}, fields = [['qty', 'Quantity', 'number'], ['name', 'Your name', 'text'], ['phone', 'Phone number', 'tel'], ['email', 'Email', 'email'], ['address', 'Delivery address', 'text']];
    const rows = fields.flatMap(([k, label, type]) => { inputs[k] = node('input', { id: 'sh-' + k, type, required: true }); return [node('label', { htmlFor: 'sh-' + k, textContent: label }), inputs[k]]; });
    Object.assign(inputs.qty, { value: 1, min: 1, max: 100 });
    const total = node('span', { className: 'sh-price', textContent: money(p.price) }), error = node('p', { role: 'alert' });
    inputs.qty.oninput = () => { total.textContent = money(p.price * (Number(inputs.qty.value) || 0)); };
    const ok = node('button', { className: 'sh-buy', textContent: 'Place order' });
    const form = node('form', {}, node('h3', { textContent: 'Your order' }), node('p', { textContent: p.name + ' · ' + money(p.price) + ' each' }), ...rows, error,
      node('div', { className: 'sh-row' }, node('span', {}, 'Total ', total), node('span', {}, node('button', { type: 'button', className: 'sh-plain', textContent: 'Cancel', onclick: () => d.close() }), ok)));
    const d = modal(form);
    form.onsubmit = async e => {
      e.preventDefault(); e.stopPropagation(); ok.disabled = true;
      const body = Object.fromEntries(Object.entries(inputs).map(([k, i]) => [k, i.value])); body.qty = Number(body.qty);
      try {
        const r = await api('/api/shop/order', 'POST', { id: p.id, ...body });
        if (r.url) return location.assign(r.url);
        d.close(); toast('Order received. We will contact you.'); redraw();
      } catch (x) { error.textContent = x.message; ok.disabled = false; }
    };
  }

  // Shop button on the home page
  const door = node('a', { id: 'mj-door', href: '#intl-shop', textContent: 'Visit the Shop' });
  door.style.cssText = 'position:fixed;left:16px;bottom:80px;z-index:50;background:#a87d2f;color:#fff;padding:11px 20px;border-radius:99px;font-weight:700;text-decoration:none;box-shadow:0 6px 18px #0004';
  document.body.append(door);
  const showDoor = () => { door.hidden = !['', '#', '#home'].includes(location.hash); };
  addEventListener('hashchange', showDoor); showDoor();

  const drawPage = render;
  render = function () { drawPage.apply(this, arguments); shop(); };
  addEventListener('hashchange', shop);

  // Sign up and log in (replaces the browser-only accounts)
  document.addEventListener('submit', async e => {
    if (e.target.id !== 'af') return;
    e.preventDefault(); e.stopPropagation();
    const up = $('#ap2').autocomplete === 'new-password';
    try {
      const r = await api(up ? '/api/signup' : '/api/login', 'POST', { login: $('#ai2').value, password: $('#ap2').value });
      if (!location.hash || location.hash === '#home') location.hash = 'intl-overview';
      await sync();
      if (r.code) showCode(r.code);
    } catch (x) { $('#ae').textContent = x.message; }
  }, true);

  document.addEventListener('click', async e => {
    if (e.target.closest('.lo, #lo2')) {
      e.stopPropagation();
      await api('/api/logout', 'POST'); localStorage.removeItem('mj_session'); localStorage.removeItem('wb2');
      location.href = '/';
    }
    const w = e.target.closest('[data-wd]');
    if (w) api('/api/applications/' + w.dataset.wd, 'DELETE').catch(x => toast(x.message));
  }, true);

  const draw = openApply;
  openApply = function (id) {
    draw(id);
    if (!$('#dlg').open) return;
    $('#pm').required = false; $('#pm').hidden = true; $('label[for=pm]').hidden = true; // Paystack asks how to pay
    $('#frm').onsubmit = async ev => {
      if (!ev.submitter || ev.submitter.value !== 'go') return;
      ev.preventDefault();
      const btn = ev.submitter, f = new FormData();
      const vals = { jobId: id, name: '#n', email: '#e', phone: '#ph', address: '#ad', gender: '#g', note: '#c' };
      for (const k in vals) f.append(k, k === 'jobId' ? id : $(vals[k]).value);
      f.append('extra', $('#frm select:not([id])').value);
      f.append('cv', $('#cv').files[0]);
      btn.disabled = true;
      try {
        const r = await api('/api/apply', 'POST', f);
        if (r.url) return location.assign(r.url);
        $('#dlg').close(); await sync(); toast(r.unpaid ? 'Application received. We will contact you about payment.' : 'Test application sent (no money taken)');
      } catch (x) { btn.disabled = false; alert(x.message); }
    };
  };

  sync().then(() => {
    const p = new URLSearchParams(location.search).get('paid');
    if (p) toast(p === '1' ? 'Payment received. Application sent.' : 'Payment not confirmed.');
  }).catch(() => toast('Cannot reach the server'));
})();

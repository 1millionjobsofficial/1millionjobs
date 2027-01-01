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
    window.SITE = d.site || {};
    control(window.SITE);
    try {
      Object.assign(S, await api('/api/me'));
      logged = true; localStorage.setItem('mj_session', 'server');
    } catch (e) {
      S.apps = []; S.saved = []; S.p = {};
      localStorage.removeItem('mj_session'); localStorage.removeItem('wb2');
    }
    render();
  }

  addEventListener('click', async e => {
    const b = e.target.closest?.('[data-due]'); if (!b) return;
    e.preventDefault(); e.stopPropagation(); b.disabled = true;
    try { location.assign((await api(`/api/applications/${encodeURIComponent(b.dataset.due)}/pay-fee`, 'POST')).url); }
    catch (x) { toast(x.message); b.disabled = false; }
  }, true);

  // Match the phone's top bar to the screen being shown
  const tint = () => document.querySelector('meta[name="theme-color"]')?.setAttribute('content', ['', '#', '#home'].includes(location.hash) ? '#f4f6fa' : '#122f5a');
  addEventListener('hashchange', tint); tint();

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

  // The shop is its own page (shop.html). These are only the ways into it.
  V.push(['shop', 'Shop', 'M5 8h14l-1 12H6zM9 8a3 3 0 016 0']);
  const openShop = () => { if (location.hash.endsWith('-shop')) location.replace('/shop.html'); };
  addEventListener('hashchange', openShop); openShop();
  const door = Object.assign(document.createElement('a'), { id: 'mj-door', href: '/shop.html', textContent: 'Visit the Shop' });
  door.style.cssText = 'position:fixed;left:16px;bottom:80px;z-index:50;background:#a87d2f;color:#fff;padding:11px 20px;border-radius:99px;font-weight:700;text-decoration:none';
  document.body.append(door);
  const showDoor = () => { door.hidden = !['', '#', '#home'].includes(location.hash); };
  addEventListener('hashchange', showDoor); showDoor();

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
        if (window.SITE?.online) {
          const id = f.get('jobId'), job = find(id), method = await chooseMethod(job.appFee || FEE(id[0] === 'i'), job.t);
          if (!method) { btn.disabled = false; return; }
          f.append('channel', method);
        }
        const r = await api('/api/apply', 'POST', f);
        if (r.url) return location.assign(r.url);
        $('#dlg').close(); await sync(); toast(r.unpaid ? 'Application received. We will contact you about payment.' : 'Test application sent (no money taken)');
      } catch (x) { btn.disabled = false; alert(x.message); }
    };
  };

  // Our own "choose how to pay" page. Numbers and PINs are entered on Paystack's page, never here.
  function chooseMethod(fee, title) {
    const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
    const amount = 'GH₵' + Number(fee).toFixed(2);
    const option = (value, mark, name, info) => make('label', { className: 'pm-option' },
      make('input', { type: 'radio', name: 'pm', value, checked: value === 'mobile_money' }), make('span', { className: 'pm-mark ' + value, textContent: mark }),
      make('span', {}, make('strong', { textContent: name }), make('small', { textContent: info })));
    const form = make('form', { method: 'dialog' },
      make('div', { className: 'pm-head' }, make('img', { src: '/icon-192.png?v=3', alt: '' }), make('small', { textContent: 'Application fee' }), make('b', { textContent: amount }), make('span', { textContent: title })),
      make('div', { className: 'pm-body' }, make('h3', { textContent: 'How would you like to pay?' }),
        option('mobile_money', 'MoMo', 'Mobile Money', 'MTN, Telecel, AirtelTigo'), option('card', 'CARD', 'Bank card', 'Visa or Mastercard'),
        make('button', { className: 'pm-pay', value: 'pay', textContent: 'Continue to pay ' + amount }), make('button', { className: 'pm-back', value: '', textContent: 'Go back' }),
        make('p', { textContent: '🔒 You will finish on Paystack’s secure page. Your application is sent once payment is confirmed.' })));
    const d = make('dialog', { className: 'pm' }, form);
    document.body.append(d); d.showModal();
    return new Promise(done => {
      form.addEventListener('submit', e => e.stopPropagation());
      d.onclose = () => { d.remove(); done(d.returnValue === 'pay' ? form.elements.pm.value : null); };
    });
  }
  document.head.append(Object.assign(document.createElement('style'), { textContent: `
dialog.pm{width:min(420px,100vw);max-width:100vw;max-height:100dvh;padding:0;border:0;border-radius:18px;overflow:auto;background:#fff;color:#14233c}
dialog.pm::backdrop{background:#081a33b3}
.pm-head{display:flex;flex-direction:column;align-items:center;text-align:center;background:#0f2747;color:#fff;padding:22px 20px}
.pm-head img{width:60px;height:60px;border-radius:14px;margin-bottom:8px}.pm-head b{font-size:34px;line-height:1.2}.pm-head small{opacity:.8}.pm-head span{font-size:14px;opacity:.9}
.pm-body{padding:20px}.pm-body h3{margin:0 0 12px;font-size:17px}
.pm-option{display:flex;align-items:center;gap:12px;border:2px solid #e1e7f0;border-radius:14px;padding:14px;margin-bottom:10px;cursor:pointer}
.pm-option:has(input:checked){border-color:#147a3c;background:#eef8f1}
.pm-option input{width:18px!important;height:18px!important;min-height:0!important;padding:0!important;border:0!important;box-shadow:none!important;outline:0;background:none!important;flex:none;margin:0;accent-color:#147a3c}.pm-option:has(input:focus-visible){outline:3px solid #7aa7f0}
.pm-mark{flex:none;width:52px;height:36px;border-radius:8px;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:12px;background:#ffcc00;color:#14233c}.pm-mark.card{background:#1d5fd1;color:#fff}
.pm-option small{display:block;color:#64718a}
.pm-body button{display:block;width:100%;border:0;border-radius:99px;font:700 15px system-ui,sans-serif;cursor:pointer}
.pm-pay{background:#147a3c;color:#fff;padding:15px;margin-top:6px}.pm-back{background:none;color:#64718a;padding:12px}
.pm-body p{font-size:12px;color:#64718a;text-align:center;margin:4px 0 0}
@media(max-width:480px){dialog.pm{width:100vw;height:100dvh;margin:0;border-radius:0}}
` }));

  sync().then(() => {
    const p = new URLSearchParams(location.search).get('paid');
    if (p) toast(p === '1' ? 'Payment received. Application sent.' : 'Payment not confirmed.');
  }).catch(() => toast('Cannot reach the server'));
})();

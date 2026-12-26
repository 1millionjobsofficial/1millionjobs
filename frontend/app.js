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
  async function sync() {
    const d = await api('/api/jobs');
    JOBS = d.jobs; FEE = i => d.fees[i ? 1 : 0];
    try {
      Object.assign(S, await api('/api/me'));
      logged = true; localStorage.setItem('mj_session', 'server');
    } catch (e) {
      S.apps = []; S.saved = []; S.p = {};
      localStorage.removeItem('mj_session'); localStorage.removeItem('wb2');
    }
    render();
  }

  // Sign up and log in (replaces the browser-only accounts)
  document.addEventListener('submit', async e => {
    if (e.target.id !== 'af') return;
    e.preventDefault(); e.stopPropagation();
    const up = $('#ap2').autocomplete === 'new-password';
    try {
      await api(up ? '/api/signup' : '/api/login', 'POST', { login: $('#ai2').value, password: $('#ap2').value });
      if (!location.hash || location.hash === '#home') location.hash = 'intl-overview';
      await sync();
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
        $('#dlg').close(); await sync(); toast('Test application sent (no money taken)');
      } catch (x) { btn.disabled = false; alert(x.message); }
    };
  };

  sync().then(() => {
    const p = new URLSearchParams(location.search).get('paid');
    if (p) toast(p === '1' ? 'Payment received. Application sent.' : 'Payment not confirmed.');
  }).catch(() => toast('Cannot reach the server'));
})();

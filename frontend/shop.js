// The shop page
(function () {
  const API = window.API_URL || '';
  async function api(url, method, body) {
    const r = await fetch(API + url, { method, credentials: 'include', body: body && JSON.stringify(body), headers: body ? { 'Content-Type': 'application/json' } : {} });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'Request failed (error ' + r.status + ')');
    return j;
  }
  const node = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
  let logged = false, timer;
  function toast(text) {
    const t = document.querySelector('#toast'); t.textContent = text; t.hidden = false;
    clearTimeout(timer); timer = setTimeout(() => { t.hidden = true; }, 3000);
  }
  function session() {
    const b = document.querySelector('#account'); b.textContent = logged ? 'Log out' : 'Log in';
    b.onclick = logged ? async () => { await api('/api/logout', 'POST').catch(() => {}); logged = false; session(); redraw(); } : login;
  }
  function login() {
    const id = node('input', { id: 'l-id', required: true, autocomplete: 'username' }), pw = node('input', { id: 'l-pw', type: 'password', required: true, autocomplete: 'current-password' });
    const error = node('p', { role: 'alert' });
    const form = node('form', {}, node('h3', { textContent: 'Log in to continue' }), node('label', { htmlFor: 'l-id', textContent: 'Email or phone number' }), id, node('label', { htmlFor: 'l-pw', textContent: 'Password' }), pw, error,
      node('p', {}, node('a', { href: '/#intl-overview', textContent: 'Create an account or reset your password' })),
      node('div', { className: 'sh-row' }, btn('Cancel', () => d.close(), 'sh-plain'), node('button', { className: 'sh-buy', textContent: 'Log in' })));
    const d = modal(form);
    form.onsubmit = async e => {
      e.preventDefault();
      try { await api('/api/login', 'POST', { login: id.value, password: pw.value }); logged = true; d.close(); session(); if (!document.querySelector('.sh-modal[open]')) redraw(); toast('You are logged in.'); }
      catch (x) { error.textContent = x.message; }
    };
  }
  // Order tracking
  function drawOrders(track, orders) {
    const steps = ['New', 'Processing', 'On the way', 'Delivered'], label = s => s === 'New' ? 'Received' : s;
    if (!logged) return track.replaceChildren(node('h3', { textContent: 'Track your orders' }), btn('Log in to see your orders', login));
    track.replaceChildren(node('h3', { textContent: 'Track your orders' }), ...(orders.length ? orders.map(o => node('div', { className: 'sh-order' },
      node('div', { className: 'sh-row' }, node('strong', { textContent: `Order #${o.id} · ${o.created.slice(0, 10)}` }), node('span', { textContent: `${money(o.total)} · ${o.paid ? 'Paid' : 'Not paid'}` })),
      node('div', { textContent: o.item.includes('×') ? o.item : `${o.qty} × ${o.item}` }),
      node('ol', { className: 'sh-track' }, ...(o.status === 'Cancelled' ? [node('li', { textContent: 'Cancelled' })] : steps.map((s, i) => node('li', { className: i <= steps.indexOf(o.status) ? 'done' : '', textContent: label(s) })))),
      ...(o.note ? [node('p', { className: 'sh-status', textContent: 'Message from us: ' + o.note })] : []),
      ...(o.status === 'New' && !o.paid ? [btn('Cancel order', async () => {
        if (!confirm('Cancel this order?')) return;
        try { await api(`/api/shop/orders/${o.id}/cancel`, 'POST'); } catch (x) { toast(x.message); }
        drawOrders(track, await api('/api/shop/orders'));
      }, 'sh-plain')] : []))) : [node('p', { textContent: 'You have no orders yet.' })]));
  }
  setInterval(async () => {
    const track = document.querySelector('#orders');
    if (track && logged && !document.hidden && !document.querySelector('dialog[open]')) drawOrders(track, await api('/api/shop/orders').catch(() => []));
  }, 30000);
  const money = n => 'GH₵' + Number(n).toFixed(2);
  const recall = k => { try { return JSON.parse(localStorage.getItem(k)) || {}; } catch { return {}; } };
  const keep = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage is off */ } };
  const cart = recall('mj_cart'), saved = recall('mj_fav');
  let cat = 'All', term = '', order = 'new';
  const btn = (textContent, onclick, className = 'sh-buy') => node('button', { type: 'button', textContent, onclick, className });
  function picture(p, onclick) {
    const b = node('button', { type: 'button', className: 'sh-pic', ariaLabel: 'View ' + p.name, onclick });
    b.append(p.hasImage ? node('img', { src: API + '/api/shop/image/' + p.id, alt: p.name, loading: 'lazy' }) : 'No photo');
    return b;
  }
  function modal(...kids) {
    const d = node('dialog', { className: 'sh-modal' }, ...kids);
    d.onclick = e => { if (e.target === d) d.close(); };
    d.onclose = () => d.remove(); document.body.append(d); d.showModal(); return d;
  }
  const price = p => node('span', {}, node('span', { className: 'sh-price', textContent: p.unit ? `GHS ${p.price}/${p.unit}` : money(p.price) }), ...(p.oldprice > p.price ? [' ', node('s', { textContent: money(p.oldprice) })] : []));
  const count = () => Object.values(cart).reduce((a, b) => a + b, 0);
  function add(p) {
    cart[p.id] = Math.min(2000, (cart[p.id] || 0) + 1); keep('mj_cart', cart);
    const c = document.querySelector('#sh-cart'); if (c) c.textContent = `Cart (${count()})`;
    toast(p.name + ' added to cart');
  }
  const addButton = p => p.soldout ? node('button', { className: 'sh-buy', textContent: 'Sold out', disabled: true }) : btn('Add to cart', () => add(p));
  function view(p) {
    const d = modal(picture(p), node('div', { className: 'sh-detail' }, ...(p.category ? [node('span', { className: 'sh-kicker', textContent: p.category })] : []),
      node('h3', { textContent: p.name }), price(p), node('p', { textContent: p.info }), addButton(p), btn('Close', () => d.close(), 'sh-plain')));
    d.classList.add('wide');
  }
  function openCart(items) {
    const body = node('div'), d = modal(body);
    d.classList.add('drawer'); d.onclick = null;
    const draw = () => {
      for (const id in cart) if (!items.some(p => p.id == id && !p.soldout)) delete cart[id];
      keep('mj_cart', cart);
      const lines = items.filter(p => cart[p.id]);
      document.querySelector('#sh-cart').textContent = `Cart (${count()})`;
      if (!lines.length) return body.replaceChildren(node('h3', { textContent: 'Your cart is empty' }), btn('Close', () => d.close()));
      body.replaceChildren(node('h3', { textContent: 'Your cart' }), ...lines.map(p => {
        const step = n => () => { cart[p.id] = Math.min(2000, cart[p.id] + n); if (cart[p.id] < 1) delete cart[p.id]; draw(); };
        return node('div', { className: 'sh-row sh-line' }, node('span', { textContent: p.name }),
          node('span', {}, btn('−', step(-1), 'sh-step'), node('input', { type: 'number', className: 'sh-qty', value: cart[p.id], min: 1, max: 2000, ariaLabel: 'Quantity of ' + p.name, onchange: e => { cart[p.id] = Math.max(1, Math.min(2000, Math.round(Number(e.target.value)) || 1)); draw(); } }), p.unit ? ' ' + p.unit + ' ' : ' ', btn('+', step(1), 'sh-step'), ' ', node('strong', { textContent: money(p.price * cart[p.id]) })));
      }), node('div', { className: 'sh-row' }, node('span', { className: 'sh-price', textContent: 'Total ' + money(lines.reduce((t, p) => t + p.price * cart[p.id], 0)) }),
        node('span', {}, btn('Keep shopping', () => d.close(), 'sh-plain'), btn('Checkout', checkout))));
    };
    function checkout() {
      if (!logged) return login();
      const inputs = {}, fields = [['name', 'Your name', 'text'], ['phone', 'Phone number', 'tel'], ['email', 'Email', 'email'], ['address', 'Delivery address', 'text']];
      const rows = fields.flatMap(([k, label, type]) => { inputs[k] = node('input', { id: 'sh-' + k, type, required: true }); return [node('label', { htmlFor: 'sh-' + k, textContent: label }), inputs[k]]; });
      const error = node('p', { role: 'alert' }), ok = node('button', { className: 'sh-buy', textContent: 'Place order' });
      const form = node('form', {}, node('h3', { textContent: 'Delivery details' }), ...rows, error, node('div', { className: 'sh-row' }, btn('Back to cart', draw, 'sh-plain'), ok));
      form.onsubmit = async e => {
        e.preventDefault(); e.stopPropagation(); ok.disabled = true;
        try {
          const r = await api('/api/shop/order', 'POST', { items: Object.entries(cart).map(([id, qty]) => ({ id: Number(id), qty })), ...Object.fromEntries(Object.entries(inputs).map(([k, i]) => [k, i.value])) });
          for (const id in cart) delete cart[id]; keep('mj_cart', cart);
          if (r.url) return location.assign(r.url);
          d.close(); toast('Order received. We will contact you.'); redraw();
        } catch (x) { error.textContent = x.message; ok.disabled = false; }
      };
      body.replaceChildren(form);
    }
    draw();
  }
  async function shop() {
    const page = document.querySelector('#page');
    const cartButton = document.querySelector('#sh-cart'); cartButton.textContent = `Cart (${count()})`;
    const box = node('div', { id: 'mj-shop' });
    page.replaceChildren(box);
    try {
      const [items, orders] = await Promise.all([api('/api/shop'), logged ? api('/api/shop/orders') : []]);
      cartButton.onclick = () => openCart(items);
      const grid = node('div', { className: 'sh-grid' }), tabs = node('nav', { className: 'sh-tabs' }), found = node('span', { className: 'sh-count' });
      const search = node('input', { type: 'search', placeholder: 'Search the shop', ariaLabel: 'Search the shop', value: term });
      const sort = node('select', { ariaLabel: 'Sort products' }, ...[['new', 'Newest'], ['low', 'Price: low to high'], ['high', 'Price: high to low']].map(([value, textContent]) => node('option', { value, textContent })));
      sort.value = order;
      const draw = () => {
        term = search.value; order = sort.value;
        const cats = ['All', ...new Set(items.map(p => p.category).filter(Boolean)), 'Saved'];
        if (!cats.includes(cat)) cat = 'All';
        tabs.replaceChildren(...cats.map(c => btn(c, () => { cat = c; draw(); }, c === cat ? 'on' : '')));
        const list = items.filter(p => (cat === 'All' || (cat === 'Saved' ? saved[p.id] : p.category === cat)) && (p.name + ' ' + p.info).toLowerCase().includes(term.toLowerCase()));
        if (order !== 'new') list.sort((a, b) => order === 'low' ? a.price - b.price : b.price - a.price);
        found.textContent = `${list.length} ${list.length === 1 ? 'item' : 'items'}`;
        grid.replaceChildren(...list.map(p => {
          const heart = btn(saved[p.id] ? '♥' : '♡', () => { saved[p.id] = !saved[p.id]; keep('mj_fav', saved); draw(); }, 'sh-heart');
          heart.ariaLabel = (saved[p.id] ? 'Remove from saved: ' : 'Save ') + p.name;
          return node('article', { className: 'sh-card' },
            node('div', { className: 'sh-media' }, picture(p, () => view(p)), heart, ...(p.soldout ? [node('span', { className: 'sh-tag', textContent: 'Sold out' })] : p.oldprice > p.price ? [node('span', { className: 'sh-tag sale', textContent: 'Sale' })] : [])),
            ...(p.category ? [node('span', { className: 'sh-kicker', textContent: p.category })] : []),
            node('h3', { textContent: p.name }), price(p), addButton(p));
        }));
        if (!list.length) grid.append(node('div', { className: 'sh-empty', textContent: items.length ? 'Nothing here yet.' : 'New products are on the way. Check back soon.' }));
      };
      search.oninput = sort.onchange = draw; draw();
      box.append(tabs, node('div', { className: 'sh-tools' }, found, search, sort), grid);
      const track = node('section', { id: 'orders' });
      box.append(track); drawOrders(track, orders);
    } catch (x) { box.append(node('p', { textContent: x.message })); }
  }
  const redraw = () => { document.querySelector('#mj-shop')?.remove(); shop(); };

  (async () => {
    const [me, d] = await Promise.all([api('/api/me').catch(() => null), api('/api/jobs').catch(() => ({}))]);
    logged = !!me; session();
    const s = d.site || {};
    if (s.maintenance) return document.body.replaceChildren(node('p', { className: 'sh-closed', textContent: s.maintenanceText }));
    if (s.banner) document.body.prepend(node('div', { className: 'sh-banner', textContent: s.banner }));
    await shop();
    if (new URLSearchParams(location.search).get('paid') === '1') toast('Payment received. Thank you.');
    if (location.hash === '#orders') document.querySelector('#orders')?.scrollIntoView();
  })();
})();

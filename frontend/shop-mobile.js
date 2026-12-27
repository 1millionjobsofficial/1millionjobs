// Phone layout controls. They drive the same search, cart and account as the computer layout.
(function () {
  const $ = s => document.querySelector(s), main = $('#products');
  const inShop = () => $('#mj-shop .sh-tools input');
  function search(text) { const i = inShop(); if (i) { i.value = text; i.oninput(); } }
  $('#m-search').addEventListener('input', e => { search(e.target.value); });
  function mark(id) { for (const b of document.querySelectorAll('.m-bar nav>*')) b.classList.toggle('on', b.id === id); }
  $('#m-menu').onclick = () => { const d = $('#m-drop'); d.hidden = !d.hidden; $('#m-menu').setAttribute('aria-expanded', String(!d.hidden)); };
  $('#m-drop').onclick = () => { $('#m-drop').hidden = true; };
  $('#m-home').onclick = () => { main.classList.remove('browse'); mark('m-home'); scrollTo({ top: 0, behavior: 'smooth' }); };
  $('#m-shop').onclick = () => { main.classList.add('browse'); mark('m-shop'); main.scrollIntoView({ behavior: 'smooth' }); };
  $('#m-all').onclick = () => { $('#m-search').value = ''; search(''); $('#mj-shop .sh-tabs button')?.click(); $('#m-shop').onclick(); };
  $('#m-account').onclick = () => { if ($('#account').textContent === 'Log in') $('#account').click(); else { mark('m-account'); $('#orders')?.scrollIntoView({ behavior: 'smooth' }); } };
  for (const b of document.querySelectorAll('.m-cart')) b.onclick = () => $('#sh-cart').click();
  const count = () => { for (const b of document.querySelectorAll('.m-cart b')) b.textContent = $('#sh-cart').textContent.replace(/\D/g, '') || '0'; };
  new MutationObserver(count).observe($('#sh-cart'), { childList: true }); count();
})();

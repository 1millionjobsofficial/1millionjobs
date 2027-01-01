// Suggests installing the app. Browsers only install after the visitor taps, so this shows our own box first.
(function () {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  if (matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || navigator.standalone) return;
  const WAIT = 7 * 864e5; // after "Not now", ask again in a week
  try { if (Date.now() - Number(localStorage.getItem('mj_install')) < WAIT) return; } catch { /* storage is off */ }
  const ua = navigator.userAgent, ios = /iphone|ipad|ipod/i.test(ua), phone = ios || /android/i.test(ua);
  let prompt = null, box = null;
  const later = () => { try { localStorage.setItem('mj_install', String(Date.now())); } catch { /* storage is off */ } box?.remove(); };
  function show() {
    box?.remove();
    const make = (tag, css, text) => { const e = document.createElement(tag); e.style.cssText = css; if (text) e.textContent = text; return e; };
    box = make('div', 'position:fixed;left:12px;right:12px;bottom:calc(12px + env(safe-area-inset-bottom,0px));max-width:440px;margin:auto;z-index:1000;background:#fff;color:#14233c;border-radius:16px;box-shadow:0 12px 40px #0006;padding:14px;display:flex;flex-wrap:wrap;gap:12px;align-items:center;font:14px/1.4 system-ui,sans-serif');
    box.id = 'mj-install'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Install the app');
    const icon = make('img', 'width:52px;height:52px;border-radius:12px'); icon.src = '/icon-192.png?v=3'; icon.alt = '';
    const how = prompt ? 'Open it from your home screen, like any app.' : ios ? 'Tap the Share button, then “Add to Home Screen”.' : 'Open the browser menu (⋮), then tap “Add to Home screen” or “Install app”.';
    const text = make('div', 'flex:1;min-width:180px'); text.append(make('strong', 'display:block;font-size:15px', 'Install the 2 Million Jobs app'), make('span', 'color:#5b6578', how));
    const buttons = make('div', 'display:flex;gap:8px;width:100%;justify-content:flex-end');
    const no = make('button', 'border:0;background:none;color:#5b6578;font:600 14px system-ui,sans-serif;padding:10px 14px;cursor:pointer', prompt ? 'Not now' : 'Close'); no.type = 'button'; no.onclick = later; buttons.append(no);
    if (prompt) {
      const yes = make('button', 'border:0;background:#147a3c;color:#fff;border-radius:99px;font:700 14px system-ui,sans-serif;padding:10px 24px;cursor:pointer', 'Install'); yes.type = 'button';
      yes.onclick = async () => { const p = prompt; prompt = null; box.remove(); p.prompt(); if ((await p.userChoice).outcome !== 'accepted') later(); };
      buttons.append(yes);
    }
    box.append(icon, text, buttons); document.body.append(box);
  }
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); prompt = e; show(); });
  addEventListener('appinstalled', () => box?.remove());
  // Phones whose browser offers no button (such as iPhone) get the steps instead
  if (phone) setTimeout(() => { if (!prompt && !box) show(); }, 3500);
})();

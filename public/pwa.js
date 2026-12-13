// Install the player page as an app (Progressive Web App): icon on the home screen, full screen.
// Buttons: .pwa-install (install, or show how), .pwa-fs (full screen in the browser).
// Both hide themselves once the page runs as an installed app; "install" is offered on phones and
// tablets only, not in desktop browsers.
(function () {
  let deferred = null; // Chrome/Edge: the browser's own install prompt
  const standalone = () => matchMedia('(display-mode: standalone)').matches
    || matchMedia('(display-mode: fullscreen)').matches || navigator.standalone === true;
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  // Phone or tablet: iOS, Android or another mobile browser, or a touch screen without a mouse.
  const mobile = ios || /Android|Mobi|Tablet/i.test(navigator.userAgent)
    || (matchMedia('(pointer: coarse)').matches && matchMedia('(hover: none)').matches);
  const root = document.documentElement;
  const fsFn = root.requestFullscreen || root.webkitRequestFullscreen;
  const isFs = () => !!(document.fullscreenElement || document.webkitFullscreenElement);

  function sync() {
    const app = standalone();
    document.querySelectorAll('.pwa-install, .pwa-hint').forEach((el) => el.classList.toggle('hidden', app || !mobile));
    document.querySelectorAll('.pwa-fs').forEach((el) => el.classList.toggle('hidden', app || !fsFn || isFs()));
  }
  async function install() {
    if (deferred) {
      const e = deferred;
      deferred = null;
      e.prompt();
      await e.userChoice.catch(() => null);
      return sync();
    }
    const t = I18N.t;
    const text = ios ? t('pwa.ios') : t('pwa.other') + (window.isSecureContext ? '' : '\n\n' + t('pwa.http'));
    await vlConfirm(text, { alert: true, danger: false });
  }
  function fullscreen() {
    if (!fsFn) return;
    try { const r = fsFn.call(root); if (r && r.catch) r.catch(() => {}); } catch {}
  }

  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; });
  window.addEventListener('appinstalled', () => { deferred = null; sync(); });
  document.addEventListener('fullscreenchange', sync);
  document.addEventListener('webkitfullscreenchange', sync);
  document.addEventListener('click', (e) => {
    if (e.target.closest('.pwa-install')) install();
    else if (e.target.closest('.pwa-fs')) fullscreen();
  });
  // Service workers need https (or localhost); over plain http the page still works, just not installable in Chrome.
  if ('serviceWorker' in navigator && window.isSecureContext) navigator.serviceWorker.register('/sw.js').catch(() => {});

  window.VLPwa = { standalone, mobile, sync, install, fullscreen };
  sync();
})();

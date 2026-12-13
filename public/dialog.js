// In-page confirmation dialog in the VibeLife look. Replaces window.confirm(),
// which embedded web views (e.g. the desktop app) may not show at all.
//   vlConfirm('Wirklich entfernen?', { ok: 'Entfernen' }).then((yes) => …)
//   vlConfirm('Nur zur Info', { alert: true, danger: false })   one button
(function () {
  function vlConfirm(message, opts) {
    opts = opts || {};
    return new Promise((resolve) => {
      const prevFocus = document.activeElement;
      const wrap = document.createElement('div');
      wrap.className = 'vl-dialog';
      wrap.innerHTML =
        '<div class="vl-dialog-box" role="alertdialog" aria-modal="true">' +
        '<p class="vl-dialog-text"></p>' +
        '<div class="vl-dialog-actions">' +
        '<button type="button" class="btn ghost" data-answer="no"></button>' +
        '<button type="button" class="btn" data-answer="yes"></button>' +
        '</div></div>';
      const text = wrap.querySelector('.vl-dialog-text');
      const no = wrap.querySelector('[data-answer="no"]');
      const yes = wrap.querySelector('[data-answer="yes"]');
      text.textContent = message;
      text.style.whiteSpace = 'pre-line';
      if (opts.alert) no.remove(); // information only: one button
      const tr = (key, fallback) => (window.I18N ? I18N.t(key) : fallback);
      no.textContent = opts.cancel || tr('dlg.cancel', 'Cancel');
      yes.textContent = opts.ok || tr('dlg.ok', 'OK');
      yes.classList.add(opts.danger === false ? 'primary' : 'danger');

      let done = false;
      function close(answer) {
        if (done) return;
        done = true;
        document.removeEventListener('keydown', onKey, true);
        wrap.remove();
        if (prevFocus && prevFocus.focus) prevFocus.focus();
        resolve(answer);
      }
      function onKey(e) {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(false); }
        else if (e.key === 'Tab') { // keep focus inside the dialog
          e.preventDefault();
          (document.activeElement === yes && no.isConnected ? no : yes).focus();
        }
      }
      no.onclick = () => close(false);
      yes.onclick = () => close(true);
      wrap.addEventListener('click', (e) => { if (e.target === wrap) close(false); });
      document.addEventListener('keydown', onKey, true);
      document.body.appendChild(wrap);
      yes.focus();
    });
  }
  window.vlConfirm = vlConfirm;
})();

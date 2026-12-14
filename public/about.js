// About page: VibeLife's license and the components it ships (public/licenses.json, made by
// scripts/licenses.mjs). Opened from the console and the phones; "Back" returns there.
(function () {
  const t = I18N.t;
  const GROUPS = [
    ['npm', 'about.groupServer'],
    ['fonts', 'about.groupFonts'],
    ['css', 'about.groupCss'],
    ['desktop', 'about.groupDesktop'],
    ['android', 'about.groupAndroid'],
  ];

  // Only same-site pages may be the target of "Back" (no open redirect).
  const from = new URLSearchParams(location.search).get('from');
  if (from && /^\/[a-z]*$/.test(from)) document.getElementById('backLink').href = from;

  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  };

  fetch('/licenses.json')
    .then((r) => r.json())
    .then((data) => {
      const app = data.app;
      document.getElementById('appLine').textContent = `${t('about.version')} ${app.version} · ${app.license}`;
      const src = document.getElementById('sourceLink');
      src.href = app.source;
      src.textContent = `${t('about.source')}: ${app.source.replace(/^https:\/\//, '')}`;
      const box = document.getElementById('groups');
      for (const [group, title] of GROUPS) {
        const items = data.components.filter((c) => c.group === group);
        if (!items.length) continue;
        box.append(el('h3', 'about-group', t(title)));
        const table = el('table', 'about-table');
        for (const c of items) {
          const tr = el('tr');
          const name = el('td');
          if (/^https?:\/\//.test(c.url)) {
            const a = el('a', null, c.name);
            a.href = c.url;
            a.target = '_blank';
            a.rel = 'noopener';
            name.append(a);
          } else {
            name.textContent = c.name;
          }
          tr.append(name, el('td', 'hint', c.version), el('td', null, c.license));
          table.append(tr);
        }
        box.append(table);
      }
    })
    .catch(() => {
      document.getElementById('groups').append(el('p', 'error', t('about.loadError')));
    });
})();

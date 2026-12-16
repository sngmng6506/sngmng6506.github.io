(() => {
  const root = document.documentElement;
  root.classList.add('js');
  try { const saved = localStorage.getItem('theme'); root.dataset.theme = saved === 'light' ? 'light' : 'dark'; }
  catch { root.dataset.theme = 'dark'; }
  document.addEventListener('DOMContentLoaded', () => {
    const theme = document.querySelector('.theme-toggle');
    const sync = () => {
      const dark = root.dataset.theme === 'dark';
      theme?.setAttribute('aria-pressed', String(dark));
      theme?.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
    };
    sync();
    theme?.addEventListener('click', () => {
      root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
      try { localStorage.setItem('theme', root.dataset.theme); } catch {}
      sync();
    });
    const menu = document.querySelector('.nav-toggle');
    const nav = document.getElementById('site-navigation');
    if (!menu || !nav) return;
    const setOpen = open => {
      nav.classList.toggle('is-open', open);
      menu.setAttribute('aria-expanded', String(open));
    };
    root.classList.add('site-ready');
    setOpen(false);
    menu.addEventListener('click', () => setOpen(menu.getAttribute('aria-expanded') !== 'true'));
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') { setOpen(false); menu.focus(); }
    });
    window.matchMedia('(min-width: 62rem)').addEventListener('change', () => setOpen(false));
  });
})();

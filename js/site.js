/* Every page: tabs, theme switch, footer year. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const root = document.documentElement;

  /* ---------- navigation and theme ---------- */
  const head = $('head');
  let last = scrollY;
  const onScroll = () => {
    head.classList.toggle('solid', scrollY > 24);
    /* On phones the tabs step aside while reading down and return on the way up. */
    if (Math.abs(scrollY - last) > 6 || scrollY < 24) { head.classList.toggle('away', scrollY > last && scrollY > 160); last = scrollY; }
  };
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  const theme = $('theme');
  const isDark = () => (root.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark';
  const labelTheme = () => theme.setAttribute('aria-label', isDark() ? 'Switch to light theme' : 'Switch to dark theme');
  theme.addEventListener('click', () => {
    root.dataset.theme = isDark() ? 'light' : 'dark';
    try { localStorage.setItem('theme', root.dataset.theme); } catch { /* private mode */ }
    labelTheme();
  });
  labelTheme();

  $('year').textContent = new Date().getFullYear();
})();

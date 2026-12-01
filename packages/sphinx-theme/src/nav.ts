/**
 * The contents' toggle, on a narrow screen: pressed, it shows the documentation's contents over the page; their close
 * button, Escape, or a link followed in them hides them again, the focus back on the toggle. Built into the theme's
 * `static/mondarth.js`.
 */
document.addEventListener('DOMContentLoaded', () => {
  const toggle = document.querySelector<HTMLButtonElement>('.mdr-docs-nav-toggle');
  const nav = document.getElementById('mdr-docs-nav');
  if (toggle === null || nav === null) return;
  const show = (open: boolean): void => {
    toggle.setAttribute('aria-expanded', String(open));
    nav.classList.toggle('mdr-docs-nav-open', open);
  };
  toggle.addEventListener('click', () => {
    const open = toggle.getAttribute('aria-expanded') !== 'true';
    show(open);
    if (open) nav.querySelector<HTMLElement>('.mdr-docs-nav-close')?.focus();
  });
  nav.querySelector('.mdr-docs-nav-close')?.addEventListener('click', () => {
    show(false);
    toggle.focus();
  });
  nav.addEventListener('click', event => {
    if (event.target instanceof Element && event.target.closest('a') !== null) show(false);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
      show(false);
      toggle.focus();
    }
  });
});

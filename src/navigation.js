const toggle = document.querySelector('.menu'),
  links = document.querySelector('.navlinks'),
  header = document.querySelector('header');
function closeMenu() {
  links.classList.remove('open');
  toggle.setAttribute('aria-expanded', 'false');
  toggle.setAttribute('aria-label', 'Open navigation');
}
toggle.addEventListener('click', () => {
  const open = links.classList.toggle('open');
  toggle.setAttribute('aria-expanded', String(open));
  toggle.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
});
links.querySelectorAll('a').forEach((link) => link.addEventListener('click', closeMenu));
document.addEventListener('click', (event) => {
  if (!event.target.closest('header')) closeMenu();
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && links.classList.contains('open')) {
    closeMenu();
    toggle.focus();
  }
});
const mobile = matchMedia('(max-width:1000px)');
mobile.addEventListener('change', () => {
  if (!mobile.matches) closeMenu();
});
function offset() {
  document.documentElement.style.setProperty(
    '--header-offset',
    Math.ceil(header.getBoundingClientRect().height + 18) + 'px',
  );
}
offset();
if ('ResizeObserver' in window) new ResizeObserver(offset).observe(header);
for (const link of links.querySelectorAll('a')) {
  const url = new URL(link.href);
  if (url.pathname === location.pathname && !url.hash) link.setAttribute('aria-current', 'page');
}

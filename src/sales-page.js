const header = document.querySelector('header');
function offset() {
  document.documentElement.style.setProperty(
    '--header-offset',
    header.getBoundingClientRect().height + 18 + 'px',
  );
}
offset();
if ('ResizeObserver' in window) new ResizeObserver(offset).observe(header);

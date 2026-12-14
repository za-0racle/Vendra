// Consume confirmation fragments before this call. Never load Meta on a private URL.
export function cleanConfirmationUrl(win) {
  try {
    if (!['/thank-you.html', '/thank-you'].includes(win.location.pathname)) return false;
    if (win.location.search || win.location.hash)
      win.history.replaceState(null, '', win.location.pathname);
    return !win.location.search && !win.location.hash;
  } catch {
    return false;
  }
}

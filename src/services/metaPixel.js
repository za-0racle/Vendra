import { products, defaultProductId } from '../../supabase/functions/_shared/catalog.js';
export const PIXEL_ID = '1647872930362613';
const CONSENT_KEY = 'vendrahub-advertising-consent-v1';
const EVENTS = new Set([
  'PageView',
  'ViewContent',
  'InitiateCheckout',
  'Lead',
  'CompleteRegistration',
  'Search',
  'AddToCart',
  'Purchase',
]);

export function createMetaPixel(win, doc) {
  let consent = false,
    initialized = false,
    lastPage = null;
  const seen = new Set();
  const safely = (fn) => {
    try {
      return fn();
    } catch {
      return false;
    }
  };
  const permittedPage = () => {
    const url = new URL(win.location.href);
    // Confirmation tracking is allowed only after its private URL was cleaned.
    if (['/thank-you.html', '/thank-you'].includes(url.pathname)) return !url.search && !url.hash;
    // Never send private tracking URLs or arbitrary URL parameters to Meta.
    return (
      [
        '/',
        '/index.html',
        '/9in1scrubber',
        '/carvisor',
        '/hot-deals.html',
        '/car-visor.html',
      ].includes(url.pathname) &&
      [...url.searchParams.keys()].every((key) =>
        [
          'fbclid',
          'utm_source',
          'utm_medium',
          'utm_campaign',
          'utm_content',
          'utm_term',
          'utm_id',
          'campaign_id',
          'ad_id',
          'adset_id',
        ].includes(key),
      ) &&
      (!url.hash || Boolean(doc.getElementById(url.hash.slice(1))))
    );
  };
  function load() {
    if (initialized) return true;
    if (!consent || !permittedPage()) return false;
    // Official asynchronous Meta Pixel queue/bootstrap, gated before script injection.
    if (!win.fbq) {
      const n = (win.fbq = function () {
        n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments);
      });
      if (!win._fbq) win._fbq = n;
      n.push = n;
      n.loaded = true;
      n.version = '2.0';
      n.queue = [];
      const script = doc.createElement('script');
      script.async = true;
      script.src = 'https://connect.facebook.net/en_US/fbevents.js';
      script.onerror = () => {
        /* Tracking failure must never affect ordering. */
      };
      doc.head.appendChild(script);
    }
    win.fbq('consent', 'grant');
    win.fbq('set', 'autoConfig', false, PIXEL_ID);
    win.fbq('init', PIXEL_ID);
    initialized = true;
    return true;
  }
  function track(name, params = {}, { eventId, once = false } = {}) {
    return safely(() => {
      if (!consent || !permittedPage() || !EVENTS.has(name) || !load()) return false;
      const id = eventId || win.crypto.randomUUID(),
        key = `${name}:${id}`;
      if (
        once &&
        (seen.has(key) || safely(() => win.localStorage.getItem('meta-event:' + key)) === '1')
      )
        return false;
      const data = {};
      // Never forward form data or entire API responses. No advanced matching.
      for (const field of [
        'content_ids',
        'content_type',
        'contents',
        'currency',
        'value',
        'num_items',
        'registration_role',
      ]) {
        if (params[field] !== undefined) data[field] = params[field];
      }
      win.fbq('trackSingle', PIXEL_ID, name, data, { eventID: id });
      if (once) {
        seen.add(key);
        safely(() => win.localStorage.setItem('meta-event:' + key, '1'));
      }
      return id;
    });
  }
  function pageView() {
    return safely(() => {
      const page = win.location.pathname;
      if (page === lastPage) return false; // Section anchors are not application routes.
      const id = track('PageView');
      if (id) lastPage = page;
      return id;
    });
  }
  function setConsent(value) {
    return safely(() => {
      consent = value === true;
      safely(() => win.localStorage.setItem(CONSENT_KEY, consent ? 'granted' : 'denied'));
      if (!consent && initialized) win.fbq('consent', 'revoke');
      if (consent) {
        if (initialized) win.fbq('consent', 'grant');
        pageView();
      }
      return true;
    });
  }
  function restoreConsent() {
    const saved = safely(() => win.localStorage.getItem(CONSENT_KEY));
    if (saved === 'granted') setConsent(true);
    return saved;
  }
  return { track, pageView, setConsent, restoreConsent };
}
export const metaPixel = typeof window === 'undefined' ? null : createMetaPixel(window, document);
// Stable catalog identifiers with package quantity separate.
export function scrubberContent(
  quantity = 1,
  value = products[defaultProductId].prices[1],
  productId = defaultProductId,
) {
  return {
    content_ids: [productId],
    content_type: 'product',
    contents: [{ id: productId, quantity }],
    currency: 'GHS',
    value,
    num_items: quantity,
  };
}

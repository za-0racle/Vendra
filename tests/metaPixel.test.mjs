import test from 'node:test';
import assert from 'node:assert/strict';
import { createMetaPixel, PIXEL_ID, scrubberContent } from '../src/services/metaPixel.js';

function browser({
  href = 'https://www.vendrahub.com/',
  storage = new Map(),
  blocked = false,
} = {}) {
  const scripts = [],
    calls = [];
  const win = {
    location: new URL(href),
    crypto: { randomUUID: () => `event-${calls.length}` },
    localStorage: {
      getItem: (key) => {
        if (blocked) throw Error('blocked');
        return storage.get(key) || null;
      },
      setItem: (key, value) => {
        if (blocked) throw Error('blocked');
        storage.set(key, value);
      },
    },
  };
  const doc = {
    getElementById: (id) => (id === 'order' ? {} : null),
    createElement: () => ({}),
    head: { appendChild: (s) => scripts.push(s) },
  };
  const pixel = createMetaPixel(win, doc);
  const capture = () => {
    win.fbq.callMethod = (...args) => calls.push(args);
  };
  return { pixel, win, scripts, calls, capture, storage };
}
test('no script or event before consent, including decline', () => {
  const b = browser();
  b.pixel.restoreConsent();
  b.pixel.pageView();
  b.pixel.track('Lead');
  b.pixel.setConsent(false);
  assert.equal(b.scripts.length, 0);
  assert.equal(b.win.fbq, undefined);
});
test('grant loads one official script and one PageView; anchors and repeated grant do not duplicate', () => {
  const b = browser();
  b.pixel.setConsent(true);
  assert.equal(b.scripts.length, 1);
  assert.equal(b.scripts[0].src, 'https://connect.facebook.net/en_US/fbevents.js');
  const queued = b.win.fbq.queue.map((args) => [...args]);
  assert.ok(queued.some((args) => args[0] === 'init' && args[1] === PIXEL_ID));
  assert.equal(queued.filter((args) => args[2] === 'PageView').length, 1);
  b.capture();
  b.pixel.setConsent(true);
  b.win.location = new URL('https://www.vendrahub.com/#order');
  b.pixel.pageView();
  assert.equal(b.calls.filter((args) => args[2] === 'PageView').length, 0);
  assert.equal(b.scripts.length, 1);
});
test('revocation stops events and regrant does not replay denied conversions', () => {
  const b = browser();
  b.pixel.setConsent(true);
  b.capture();
  b.pixel.setConsent(false);
  assert.equal(b.pixel.track('Lead', {}, { eventId: 'denied', once: true }), false);
  assert.deepEqual(b.calls, [['consent', 'revoke']]);
  b.pixel.setConsent(true);
  assert.equal(
    b.calls.some((args) => args[2] === 'Lead'),
    false,
  );
});
test('purchase IDs deduplicate across instances; value and currency are sent without PII', () => {
  const b = browser();
  b.pixel.setConsent(true);
  b.capture();
  const params = {
    ...scrubberContent(2, 900),
    email: 'private@example.com',
    token: 'secret',
    password: 'secret',
  };
  assert.equal(b.pixel.track('Purchase', params, { eventId: 'order-123', once: true }), 'order-123');
  assert.equal(b.pixel.track('Purchase', params, { eventId: 'order-123', once: true }), false);
  const event = b.calls[0];
  assert.equal(event[0], 'trackSingle');
  assert.equal(event[2], 'Purchase');
  assert.deepEqual(event[3], scrubberContent(2, 900));
  assert.deepEqual(event[4], { eventID: 'order-123' });
  const next = browser({ storage: b.storage });
  next.pixel.restoreConsent();
  assert.equal(next.pixel.track('Purchase', params, { eventId: 'order-123', once: true }), false);
});
test('private paths, tokens and unknown query parameters cannot initialize Pixel', () => {
  for (const path of [
    '/track.html#token=secret',
    '/thank-you.html#tracking=secret',
    '/thank-you.html?order=private',
    '/thank-you#token=secret',
    '/admin.html',
    '/?email=private@example.com',
    '/#token=secret',
  ]) {
    const b = browser({ href: 'https://www.vendrahub.com' + path });
    b.pixel.setConsent(true);
    assert.equal(b.scripts.length, 0);
  }
});
test('visor page tracks its own product after consent without contact details', () => {
  const b = browser({ href: 'https://www.vendrahub.com/car-visor.html' });
  b.pixel.setConsent(true);
  b.capture();
  b.pixel.track('ViewContent', scrubberContent(1, 520, 'anti-glare-car-visor'));
  assert.equal(b.calls[0][3].content_ids[0], 'anti-glare-car-visor');
  assert.equal(b.calls[0][3].value, 520);
});
test('clean sales URLs accept advertising campaign links after consent', () => {
  for (const path of ['/9in1scrubber', '/carvisor']) {
    const b = browser({
      href: 'https://vendrahub.com' + path + '?fbclid=sample&utm_id=campaign&ad_id=advert',
    });
    b.pixel.setConsent(true);
    assert.equal(b.scripts.length, 1);
    b.capture();
    assert.ok(b.pixel.track('InitiateCheckout', scrubberContent(2, 980)));
    assert.ok(
      b.pixel.track('Lead', scrubberContent(2, 980), { eventId: 'order-lead-test', once: true }),
    );
    assert.equal(b.pixel.track('Lead', {}, { eventId: 'order-lead-test', once: true }), false);
  }
});
test('clean thank-you page sends a PageView only after advertising consent', () => {
  for (const path of ['/thank-you.html', '/thank-you']) {
    const b = browser({ href: 'https://www.vendrahub.com' + path });
    b.pixel.pageView();
    assert.equal(b.scripts.length, 0);
    b.pixel.setConsent(true);
    assert.equal(b.scripts.length, 1);
    const events = b.win.fbq.queue
      .map((args) => [...args])
      .filter((args) => args[0] === 'trackSingle');
    assert.equal(events.length, 1);
    assert.equal(events[0][2], 'PageView');
  }
});
test('blocked storage and tracking exceptions do not interrupt business actions', () => {
  const b = browser({ blocked: true });
  assert.doesNotThrow(() => b.pixel.restoreConsent());
  b.pixel.setConsent(true);
  b.capture();
  assert.equal(b.pixel.track('Lead', {}, { eventId: 'one', once: true }), 'one');
  assert.equal(b.pixel.track('Lead', {}, { eventId: 'one', once: true }), false);
  b.win.fbq.callMethod = () => {
    throw Error('tracking failure');
  };
  assert.equal(b.pixel.track('Lead'), false);
});

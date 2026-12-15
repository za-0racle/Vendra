import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateOrder,
  notifyOrder,
  notifyCustomer,
} from '../supabase/functions/_shared/orders.js';
const input = {
  name: 'Ama Mensah',
  phone: '+233 24 123 4567',
  email: 'ama@example.com',
  address: '12 Sample Street, Accra',
  quantity: 2,
  requestKey: '12345678-1234-1234-1234-123456789abc',
};
const secrets = {
  SUPABASE_URL: 'https://example.supabase.co',
  SUPABASE_SERVICE_ROLE_KEY: 'test-service-key',
  RESEND_API_KEY: 'test-resend-key',
  EMAIL_FROM: 'orders@vendrahub.com',
  ORDER_EMAIL: 'vendrahub5@gmail.com',
  ALLOWED_ORIGINS: 'https://vendrahub.example',
  RATE_LIMIT_SALT: 'test-random-salt',
  KEEPALIVE_SECRET: 'test-only-health-secret-at-least-32-characters',
};
const handlers = [];
globalThis.Deno = {
  env: { get: (key) => secrets[key] },
  serve: (handler) => handlers.push(handler),
};
await import('../supabase/functions/place-order/index.ts');
await import('../supabase/functions/admin-orders/index.ts');
await import('../supabase/functions/track-order/index.ts');
await import('../supabase/functions/backend-health/index.ts');
const [place, admin, track, health] = handlers;
const origin = 'https://vendrahub.example';
const response = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
function request(method = 'POST', data = input, extra = {}) {
  return new Request('https://example.supabase.co/functions/v1/place-order', {
    method,
    headers: { origin, 'Content-Type': 'application/json', ...extra },
    ...(method === 'GET' || method === 'OPTIONS' ? {} : { body: JSON.stringify(data) }),
  });
}
function gateway({ mailFail = false, isAdmin = true, validToken = true, limit = true } = {}) {
  const rows = [],
    notifications = [],
    sent = [];
  let emails = 0,
    customerEmails = 0;
  globalThis.fetch = async (url, options = {}) => {
    const path = new URL(url).pathname,
      search = new URL(url).searchParams,
      data = options.body ? JSON.parse(options.body) : null;
    if (url === 'https://api.resend.com/emails') {
      const customer = options.headers['Idempotency-Key'].startsWith('customer-');
      if (customer) customerEmails++;
      else emails++;
      assert.equal(options.headers.Authorization, 'Bearer ' + secrets.RESEND_API_KEY);
      assert.equal(data.from, 'Vendrahub <orders@vendrahub.com>');
      if (customer) {
        assert.equal(data.to[0], rows[0]?.email || input.email);
        assert.ok(data.text.includes('/track#token='));
        assert.ok(data.html.includes('Track your order'));
      } else {
        assert.equal(
          options.headers['Idempotency-Key'],
          'order-abcdef01-1234-1234-1234-123456789abc',
        );
        assert.equal(data.to[0], 'vendrahub5@gmail.com');
      }
      sent.push({ data, key: options.headers['Idempotency-Key'] });
      const failed =
        typeof mailFail === 'object'
          ? Boolean(mailFail[customer ? 'customer' : 'admin'])
          : mailFail;
      return response(
        failed ? { name: 'validation_error' } : { id: 'mail-123' },
        failed ? 422 : 201,
      );
    }
    if (path === '/auth/v1/user')
      return response(
        validToken ? { id: '11111111-1111-1111-1111-111111111111' } : {},
        validToken ? 200 : 401,
      );
    if (path.endsWith('/order_admins')) return response(isAdmin ? [{ user_id: 'admin' }] : []);
    if (path.endsWith('/rpc/consume_order_limit')) return response(limit);
    if (path.endsWith('/rpc/claim_order_email')) {
      const row = rows.find((r) => r.id === data.p_id);
      if (!row || !['pending', 'failed'].includes(row.email_status)) return response(false);
      row.email_status = 'sending';
      return response(true);
    }
    if (path.endsWith('/rpc/claim_customer_notification')) {
      let notification = notifications.find(
        (n) => n.order_id === data.p_order_id && n.event === data.p_event,
      );
      if (!notification) {
        notification = { order_id: data.p_order_id, event: data.p_event, state: 'pending' };
        notifications.push(notification);
      }
      if (!['pending', 'failed'].includes(notification.state)) return response(false);
      notification.state = 'sending';
      return response(true);
    }
    if (path.endsWith('/order_customer_notifications')) {
      const matches = notifications.filter(
        (n) =>
          (!search.get('order_id') || n.order_id === search.get('order_id').slice(3)) &&
          (!search.get('event') || n.event === search.get('event').slice(3)),
      );
      if (options.method === 'PATCH') {
        matches.forEach((n) => Object.assign(n, data));
        return new Response(null, { status: 204 });
      }
      return response(matches);
    }
    if (path.endsWith('/orders')) {
      if (options.method === 'POST') {
        if (rows.some((r) => r.request_key === data.request_key)) return response([]);
        const row = {
          ...data,
          id: 'abcdef01-1234-1234-1234-123456789abc',
          created_at: new Date().toISOString(),
          status: 'new',
          email_status: 'pending',
          order_number: 'VH000001',
          tracking_token: '11112222-1234-1234-1234-123456789abc',
        };
        rows.push(row);
        return response([row]);
      }
      const filtered = rows.filter(
        (row) =>
          (!search.get('id') || row.id === search.get('id').slice(3)) &&
          (!search.get('request_key') || row.request_key === search.get('request_key').slice(3)) &&
          (!search.get('tracking_token') ||
            row.tracking_token === search.get('tracking_token').slice(3)),
      );
      if (options.method === 'PATCH') {
        filtered.forEach((row) => Object.assign(row, data));
        return new Response(null, { status: 204 });
      }
      return response(filtered);
    }
    throw new Error('Unexpected test request: ' + url);
  };
  return {
    rows,
    notifications,
    sent,
    emailCount: () => emails,
    customerEmailCount: () => customerEmails,
    setMailFail: (value) => (mailFail = value),
  };
}
test('public catalog reports current prices without reading orders', async () => {
  const g = gateway();
  const result = await place(request('GET', null));
  assert.equal(result.status, 200);
  const { products } = await result.json();
  for (const product of Object.values(products))
    assert.deepEqual(product.prices, { 1: 520, 2: 980, 3: 1400 });
  assert.equal(g.rows.length, 0);
  assert.equal(g.sent.length, 0);
});
test('price mismatch is rejected before saving or emailing an order', async () => {
  const g = gateway();
  const result = await place(request('POST', { ...input, expected_total: 900 }));
  assert.equal(result.status, 409);
  assert.equal(g.rows.length, 0);
  assert.equal(g.sent.length, 0);
});
test('new totals match checkout, emails, admin and tracking for both products', async () => {
  for (const product_id of ['9-in-1-spin-scrubber', 'anti-glare-car-visor']) {
    for (const [quantity, total] of [
      [1, 520],
      [2, 980],
      [3, 1400],
    ]) {
      const g = gateway();
      const result = await place(
        request('POST', { ...input, product_id, quantity, expected_total: total }),
      );
      assert.equal(result.status, 201);
      assert.equal((await result.json()).total, total);
      assert.equal(g.rows[0].total, total);
      assert.ok(g.sent.every((mail) => mail.data.text.includes(`Total: GH₵ ${total}`)));
      const list = await admin(request('GET', null, { authorization: 'Bearer admin' }));
      assert.equal((await list.json()).orders[0].total, total);
      const tracked = await track(request('POST', { token: g.rows[0].tracking_token }));
      assert.equal((await tracked.json()).order.total, total);
    }
  }
});
test('prices cannot be overridden by the customer', () => {
  for (const [quantity, total] of [
    [1, 520],
    [2, 980],
    [3, 1400],
  ])
    assert.equal(validateOrder({ ...input, quantity, total: 1 }).total, total);
});
test('visor checkout validates prices and sends product-specific emails', async () => {
  for (const [quantity, total] of [
    [1, 520],
    [2, 980],
    [3, 1400],
  ])
    assert.equal(
      validateOrder({ ...input, product_id: 'anti-glare-car-visor', quantity, total: 1 }).total,
      total,
    );
  const g = gateway();
  const result = await place(request('POST', { ...input, product_id: 'anti-glare-car-visor' }));
  assert.equal(result.status, 201);
  assert.equal(g.rows[0].product_id, 'anti-glare-car-visor');
  assert.ok(
    g.sent.every(
      (mail) => mail.data.text.includes('2 car visors') && !mail.data.text.includes('scrubber'),
    ),
  );
  assert.equal((await place(request())).status, 409);
  for (const product_id of ['unknown', '__proto__', ''])
    assert.throws(() => validateOrder({ ...input, product_id, total: 520 }));
});
test('WhatsApp number is optional, validated, saved and included in admin notification', async () => {
  assert.equal(validateOrder(input).whatsapp, '');
  assert.throws(() => validateOrder({ ...input, whatsapp: 'invalid' }));
  const g = gateway();
  const result = await place(request('POST', { ...input, whatsapp: '+233 24 765 4321' }));
  assert.equal(result.status, 201);
  assert.equal(g.rows[0].whatsapp, '+233 24 765 4321');
  assert.ok(g.sent.some((mail) => mail.data.text.includes('WhatsApp: +233 24 765 4321')));
  assert.equal(
    (await place(request('POST', { ...input, whatsapp: '+233 24 000 0000' }))).status,
    409,
  );
});
test('tracking includes product identity without disclosing the WhatsApp number', async () => {
  const g = gateway();
  await place(
    request('POST', { ...input, product_id: 'anti-glare-car-visor', whatsapp: '+233 24 765 4321' }),
  );
  const result = await track(request('POST', { token: g.rows[0].tracking_token }));
  const { order } = await result.json();
  assert.equal(order.product_id, 'anti-glare-car-visor');
  assert.ok(!('whatsapp' in order));
});
test('rejects missing details, invalid quantity, invalid email and bot trap', () => {
  for (const change of [
    { name: '' },
    { address: 'short' },
    { quantity: 4 },
    { quantity: 1.5 },
    { email: 'bad' },
    { website: 'bot' },
    { requestKey: 'invalid' },
    { phone: 'hello' },
  ])
    assert.throws(() => validateOrder({ ...input, ...change }));
});
test('records order and sends Resend notification', async () => {
  const g = gateway();
  const r = await place(request());
  assert.equal(r.status, 201);
  assert.equal(g.rows.length, 1);
  assert.equal(g.rows[0].total, 980);
  assert.equal(g.rows[0].email_status, 'sent');
  assert.equal(g.emailCount(), 1);
});
test('same submission retry does not duplicate order or email', async () => {
  const g = gateway();
  await place(request());
  await place(request());
  assert.equal(g.rows.length, 1);
  assert.equal(g.emailCount(), 1);
});
test('reusing a submission key with changed details is rejected', async () => {
  const g = gateway();
  await place(request());
  const r = await place(request('POST', { ...input, name: 'Different Person' }));
  assert.equal(r.status, 409);
  assert.equal(g.rows.length, 1);
});
test('failed notification retains accepted order for admin retry', async () => {
  const g = gateway({ mailFail: true });
  const r = await place(request());
  assert.equal(r.status, 201);
  assert.equal(g.rows[0].email_status, 'failed');
  assert.equal(g.rows.length, 1);
});
test('rate limit rejects before inserting order', async () => {
  const g = gateway({ limit: false });
  assert.equal((await place(request())).status, 429);
  assert.equal(g.rows.length, 0);
});
test('unknown origin is rejected and preflight allows only configured site', async () => {
  gateway();
  assert.equal(
    (await place(request('POST', input, { origin: 'https://other.example' }))).status,
    403,
  );
  const r = await place(request('OPTIONS'));
  assert.equal(r.status, 204);
  assert.equal(r.headers.get('Access-Control-Allow-Origin'), origin);
});
test('unconfigured mail service returns unavailable without recording an order', async () => {
  const g = gateway();
  const { env } = await import('../supabase/functions/_shared/http.ts');
  const key = env.RESEND_API_KEY;
  env.RESEND_API_KEY = '';
  try {
    assert.equal((await place(request())).status, 503);
    assert.equal(g.rows.length, 0);
  } finally {
    env.RESEND_API_KEY = key;
  }
});
test('admin requires a valid user and explicit admin membership', async () => {
  gateway();
  assert.equal((await admin(request('GET', null))).status, 401);
  gateway({ validToken: false });
  assert.equal((await admin(request('GET', null, { authorization: 'Bearer bad' }))).status, 401);
  gateway({ isAdmin: false });
  assert.equal((await admin(request('GET', null, { authorization: 'Bearer user' }))).status, 403);
});
test('admin can list orders, update status, and reject invalid status', async () => {
  const g = gateway();
  await place(request());
  const list = await admin(request('GET', null, { authorization: 'Bearer admin' }));
  assert.equal(list.status, 200);
  assert.equal((await list.json()).orders.length, 1);
  const id = g.rows[0].id;
  const update = await admin(
    request('PATCH', { id, status: 'dispatched' }, { authorization: 'Bearer admin' }),
  );
  assert.equal(update.status, 200);
  assert.equal(g.rows[0].status, 'dispatched');
  assert.equal(
    (await admin(request('PATCH', { id, status: 'paid' }, { authorization: 'Bearer admin' })))
      .status,
    400,
  );
});
test('admin cannot resend a notification already accepted by Resend', async () => {
  const g = gateway();
  await place(request());
  assert.equal(
    (
      await admin(
        request(
          'POST',
          { id: g.rows[0].id, action: 'retry-email' },
          { authorization: 'Bearer admin' },
        ),
      )
    ).status,
    409,
  );
  assert.equal(g.emailCount(), 1);
});
test('only one concurrent notification can claim an order', async () => {
  let claimed = false,
    calls = 0;
  const store = {
    claim: async () => {
      if (claimed) return false;
      claimed = true;
      return true;
    },
    patch: async () => {},
  };
  await Promise.all(
    [1, 2].map(() =>
      notifyOrder(
        { ...validateOrder(input), id: 'test' },
        {
          env: secrets,
          store,
          fetcher: async () => {
            calls++;
            return response({ id: 'ok' });
          },
        },
      ),
    ),
  );
  assert.equal(calls, 1);
});

test('admin retry sends a failed notification without creating another order', async () => {
  const g = gateway({ mailFail: true });
  await place(request());
  assert.equal(g.rows[0].email_status, 'failed');
  g.setMailFail(false);
  const r = await admin(
    request('POST', { id: g.rows[0].id, action: 'retry-email' }, { authorization: 'Bearer admin' }),
  );
  assert.equal(r.status, 200);
  assert.equal(g.rows[0].email_status, 'sent');
  assert.equal(g.rows.length, 1);
  assert.equal(g.emailCount(), 2);
});

test('default origins permit Vendrahub domains and the Vercel alias only', async () => {
  const { env } = await import('../supabase/functions/_shared/http.ts');
  const previous = env.ALLOWED_ORIGINS;
  env.ALLOWED_ORIGINS = '';
  try {
    for (const origin of [
      'https://vendrahub.com',
      'https://www.vendrahub.com',
      'https://vendra-rose.vercel.app',
    ]) {
      const good = await place(request('OPTIONS', null, { origin }));
      assert.equal(good.status, 204);
      assert.equal(good.headers.get('Access-Control-Allow-Origin'), origin);
    }
    assert.equal(
      (await place(request('OPTIONS', null, { origin: 'https://other.example' }))).status,
      403,
    );
  } finally {
    env.ALLOWED_ORIGINS = previous;
  }
});

test('customer receives a separate confirmation and short reference', async () => {
  const g = gateway();
  const r = await place(request());
  const body = await r.json();
  assert.equal(body.order_number, 'VH000001');
  assert.ok(body.tracking_url.endsWith('#token=11112222-1234-1234-1234-123456789abc'));
  assert.equal(body.customer_email_status, 'sent');
  assert.equal(g.customerEmailCount(), 1);
  assert.equal(g.notifications[0].state, 'sent');
  await place(request());
  assert.equal(g.customerEmailCount(), 1);
});
test('email stays optional and no customer notification is attempted without it', async () => {
  const g = gateway();
  const r = await place(request('POST', { ...input, email: '' }));
  assert.equal(r.status, 201);
  assert.equal((await r.json()).customer_email_status, 'not_requested');
  assert.equal(g.emailCount(), 1);
  assert.equal(g.customerEmailCount(), 0);
});
test('customer mail failure is independent of admin delivery and can be retried', async () => {
  const g = gateway({ mailFail: { customer: true } });
  const r = await place(request());
  assert.equal((await r.json()).customer_email_status, 'failed');
  assert.equal(g.rows[0].email_status, 'sent');
  assert.equal(g.notifications[0].state, 'failed');
  assert.ok(g.notifications[0].error.includes('Resend HTTP 422'));
  g.setMailFail(false);
  const retry = await admin(
    request(
      'POST',
      { id: g.rows[0].id, action: 'retry-customer-email', event: 'received' },
      { authorization: 'Bearer admin' },
    ),
  );
  assert.equal(retry.status, 200);
  assert.equal(g.notifications[0].state, 'sent');
  assert.equal(g.rows.length, 1);
});
test('admin status change sends the customer a tracking update only once per status', async () => {
  const g = gateway();
  await place(request());
  await admin(
    request('PATCH', { id: g.rows[0].id, status: 'dispatched' }, { authorization: 'Bearer admin' }),
  );
  assert.equal(g.customerEmailCount(), 2);
  assert.ok(g.sent.some((mail) => mail.data.subject.includes('Dispatched')));
  await admin(
    request('PATCH', { id: g.rows[0].id, status: 'dispatched' }, { authorization: 'Bearer admin' }),
  );
  assert.equal(g.customerEmailCount(), 2);
});
test('tracking requires a private token and never returns customer contact details', async () => {
  const g = gateway();
  await place(request());
  const good = await track(request('POST', { token: g.rows[0].tracking_token }));
  assert.equal(good.status, 200);
  const { order } = await good.json();
  assert.equal(order.order_number, 'VH000001');
  for (const field of ['name', 'phone', 'email', 'address', 'id', 'tracking_token'])
    assert.ok(!(field in order));
  assert.equal((await track(request('POST', { token: 'VH000001' }))).status, 400);
  assert.equal(
    (await track(request('POST', { token: '00000000-0000-0000-0000-000000000000' }))).status,
    404,
  );
});
test('structured Ghana address is validated and safely assembled', () => {
  const order = validateOrder({
    ...input,
    address: undefined,
    region: 'Greater Accra',
    city: 'Tema',
    street: '12 Sample Road',
    landmark: 'Near the school',
    digital_address: 'GA-123-4567',
  });
  assert.equal(order.region, 'Greater Accra');
  assert.ok(order.address.includes('Tema, Greater Accra'));
  assert.throws(() =>
    validateOrder({ ...input, region: 'Fake Region', city: 'Accra', street: '12 Sample Road' }),
  );
  assert.throws(() =>
    validateOrder({ ...input, region: 'Ashanti', city: '', street: '12 Sample Road' }),
  );
});
test('customer HTML escapes customer-provided content', async () => {
  let captured;
  await notifyCustomer(
    {
      ...validateOrder(input),
      name: '<img src=x onerror=alert(1)>',
      id: 'test',
      order_number: 'VH000002',
      tracking_token: '11112222-1234-1234-1234-123456789abc',
    },
    'received',
    {
      env: secrets,
      store: { claimCustomer: async () => true, patchCustomer: async () => {} },
      fetcher: async (_url, options) => {
        captured = JSON.parse(options.body);
        return response({ id: 'safe' });
      },
    },
  );
  assert.ok(!captured.html.includes('<img src=x'));
  assert.ok(captured.html.includes('&lt;img'));
});

test('health endpoint rejects missing or incorrect secret before any database call', async () => {
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    throw new Error('Should not call');
  };
  assert.equal((await health(request('GET', null))).status, 401);
  assert.equal((await health(request('GET', null, { authorization: 'Bearer wrong' }))).status, 401);
  assert.equal(calls, 0);
});
test('health endpoint checks database read-only and returns no order data', async () => {
  let calls = 0;
  globalThis.fetch = async (url, options) => {
    calls++;
    assert.ok(url.endsWith('/rest/v1/orders?select=id&limit=1'));
    assert.equal(options.method, 'GET');
    return response([{ id: 'private-order-id' }]);
  };
  const r = await health(
    request('GET', null, { authorization: 'Bearer ' + secrets.KEEPALIVE_SECRET }),
  );
  assert.equal(r.status, 200);
  const body = await r.json();
  assert.equal(body.database, 'reachable');
  assert.ok(!JSON.stringify(body).includes('private-order-id'));
  assert.equal(calls, 1);
});
test('health endpoint reports database failure and refuses write methods', async () => {
  globalThis.fetch = async () => response({}, 500);
  assert.equal(
    (await health(request('GET', null, { authorization: 'Bearer ' + secrets.KEEPALIVE_SECRET })))
      .status,
    503,
  );
  assert.equal(
    (await health(request('POST', {}, { authorization: 'Bearer ' + secrets.KEEPALIVE_SECRET })))
      .status,
    405,
  );
});

test('order notifications default to the updated Gmail inbox', async () => {
  let recipient;
  await notifyOrder(
    { ...validateOrder(input), id: 'default-recipient' },
    {
      env: { RESEND_API_KEY: 'test', EMAIL_FROM: 'orders@vendrahub.com' },
      store: { claim: async () => true, patch: async () => {} },
      fetcher: async (_url, options) => {
        recipient = JSON.parse(options.body).to[0];
        return response({ id: 'default-mail' });
      },
    },
  );
  assert.equal(recipient, 'vendrahub5@gmail.com');
});

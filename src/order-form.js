import { products, defaultProductId } from '../supabase/functions/_shared/catalog.js';
import { request } from './services.js';
import { ghanaLocations } from '../supabase/functions/_shared/ghana.js';
import './advertising.js';
import { metaPixel, scrubberContent } from './services/metaPixel.js';
const form = document.querySelector('#order-form'),
  region = document.querySelector('#order-region'),
  city = document.querySelector('#order-city'),
  other = document.querySelector('#order-other-city'),
  otherField = document.querySelector('#other-city-field');
const productId = form.dataset.productId || defaultProductId;
const totals = products[productId].prices;
for (const name of Object.keys(ghanaLocations)) {
  const option = new Option(name, name);
  region.add(option);
}
function updateCity() {
  city.replaceChildren(
    new Option(region.value ? 'Select your town / city' : 'Choose a region first', ''),
  );
  city.disabled = !region.value;
  for (const name of ghanaLocations[region.value] || []) city.add(new Option(name, name));
  if (region.value) city.add(new Option('Other town / city', '__other__'));
  updateOther();
}
function updateOther() {
  const show = city.value === '__other__';
  otherField.hidden = !show;
  other.disabled = !show;
  other.required = show;
  if (!show) other.value = '';
}
region.addEventListener('change', updateCity);
city.addEventListener('change', updateOther);
function total() {
  const selected = form.querySelector('[name="quantity"]:checked');
  document.querySelector('#order-total').textContent =
    'GH₵ ' + totals[selected.value].toLocaleString('en-GH');
}
form
  .querySelectorAll('[name="quantity"]')
  .forEach((input) => input.addEventListener('change', total));
document.querySelectorAll('.package .btn').forEach((button, index) =>
  button.addEventListener('click', () => {
    form.querySelector(`[name="quantity"][value="${index + 1}"]`).checked = true;
    total();
  }),
);
let requestKey = crypto.randomUUID();
form.addEventListener('focusin', () => {
  const quantity = Number(form.querySelector('[name="quantity"]:checked').value);
  metaPixel.track('InitiateCheckout', scrubberContent(quantity, totals[quantity], productId), {
    eventId: 'checkout-' + requestKey,
    once: true,
  });
});
form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = document.querySelector('#submit-order'),
    result = document.querySelector('#order-result');
  button.disabled = true;
  result.classList.remove('error');
  result.textContent = 'Submitting your order...';
  try {
    const data = Object.fromEntries(new FormData(form));
    data.city = city.value === '__other__' ? other.value.trim() : city.value;
    delete data.city_selection;
    delete data.other_city;
    data.requestKey = requestKey;
    data.product_id = productId;
    // Check the deployed backend before saving so an old function cannot silently
    // charge a different price from the package shown on the sales page.
    let liveCatalog;
    try {
      liveCatalog = await request('/functions/v1/place-order');
    } catch {
      throw new Error(
        'Ordering is being updated. Please try again shortly or contact Vendrahub on WhatsApp.',
      );
    }
    const expectedTotal = totals[Number(data.quantity)];
    if (liveCatalog.products?.[productId]?.prices?.[data.quantity] !== expectedTotal)
      throw new Error(
        'The package prices are being updated. Please refresh the page or contact Vendrahub.',
      );
    data.expected_total = expectedTotal;
    const payload = await request('/functions/v1/place-order', { method: 'POST', body: data });
    // Count an accepted cash-on-delivery order as a purchase, once per saved order.
    if (payload.id && Number.isFinite(payload.total))
      metaPixel.track('Purchase', scrubberContent(Number(data.quantity), payload.total, productId), {
        eventId: 'order-purchase-' + payload.id,
        once: true,
      });
    const ref = payload.order_number || payload.id;
    result.textContent = payload.message + ' Order reference: ' + ref;
    const confirmation = {
      reference: ref,
      productId,
      trackingUrl: payload.tracking_url || '',
      emailProvided: Boolean(data.email),
      emailStatus: payload.customer_email_status || 'pending',
      createdAt: Date.now(),
    };
    let destination = '/thank-you';
    try {
      sessionStorage.setItem('vendrahub-confirmation', JSON.stringify(confirmation));
    } catch {
      const fallback = new URLSearchParams({
        order: ref,
        product: productId,
        email: confirmation.emailProvided ? confirmation.emailStatus : 'not_requested',
      });
      if (payload.tracking_url) {
        const token = new URL(payload.tracking_url).hash;
        fallback.set('tracking', token);
      }
      destination += '#' + fallback.toString();
    }
    form.reset();
    updateCity();
    total();
    requestKey = crypto.randomUUID();
    window.location.assign(destination);
  } catch (error) {
    result.classList.add('error');
    result.textContent = error.message || 'Unable to submit your order. Please try again.';
  } finally {
    button.disabled = false;
  }
});
const mobile = document.querySelector('.mobile-order');
if (mobile && 'IntersectionObserver' in window)
  new IntersectionObserver(
    (entries) => mobile.classList.toggle('is-hidden', entries[0].isIntersecting),
    { threshold: 0 },
  ).observe(form);

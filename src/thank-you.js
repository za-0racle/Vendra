import { products, defaultProductId } from '../supabase/functions/_shared/catalog.js';
import { cleanConfirmationUrl } from './services/confirmationPrivacy.js';
import scrubberImage from '../public/scrubber-full-kit.jpg';
import visorImage from '../public/car-visor.jpg';

const $ = (id) => document.getElementById(id);
const productImages = {
  '9-in-1-spin-scrubber': scrubberImage,
  'anti-glare-car-visor': visorImage,
};
let confirmation;
try {
  confirmation = JSON.parse(sessionStorage.getItem('vendrahub-confirmation') || 'null');
} catch {
  /* Read the fragment fallback when session storage is unavailable. */
}
if (!confirmation && location.hash) {
  const params = new URLSearchParams(location.hash.slice(1));
  const tracking = params.get('tracking') || '';
  confirmation = {
    reference: params.get('order'),
    productId: params.get('product') || defaultProductId,
    trackingUrl: tracking ? '/track' + tracking : '',
    emailProvided: params.get('email') !== 'not_requested',
    emailStatus: params.get('email'),
    createdAt: Date.now(),
  };
}
if (
  confirmation &&
  typeof confirmation.reference === 'string' &&
  confirmation.reference.length > 0 &&
  confirmation.reference.length <= 80 &&
  Number.isFinite(confirmation.createdAt) &&
  Date.now() - confirmation.createdAt >= 0 &&
  Date.now() - confirmation.createdAt < 86400000
) {
  // Older stored confirmations were scrubber-only and have no product identity.
  const productId = Object.hasOwn(products, confirmation.productId)
    ? confirmation.productId
    : defaultProductId;
  $('thanks-title').textContent = 'Thank you! Your order has been received!';
  $('thanks-message').textContent =
    `Your ${products[productId].name} order has been submitted successfully!`;
  $('confirmation-copy').hidden = false;
  $('confirmation-detail').textContent =
    "We're excited to serve you, and we're preparing to confirm your order.";
  $('call-message').textContent = 'Please expect our confirmation call!';
  $('thanks-product-image').src = productImages[productId];
  $('thanks-product-image').alt = products[productId].name;
  $('product-photo').hidden = false;
}

// Load tracking only after private confirmation URL data has been consumed and removed.
if (cleanConfirmationUrl(window))
  import('./advertising.js').catch(() => {
    /* Tracking must never interrupt confirmation. */
  });

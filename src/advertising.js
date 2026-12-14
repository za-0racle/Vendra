import { metaPixel, scrubberContent } from './services/metaPixel.js';
import './advertising.css';

const saved = metaPixel.restoreConsent();
const panel = document.createElement('section');
panel.className = 'advertising-consent';
panel.setAttribute('aria-label', 'Advertising privacy preferences');
panel.innerHTML = `<p>Allow advertising cookies? With your permission, we share page visits and order activity with Meta to measure Facebook and Instagram ads and show relevant ads. You can change your choice at any time.</p><div><button type="button" data-choice="allow">Allow advertising</button><button type="button" data-choice="deny">Decline</button></div>`;
panel.hidden = saved === 'granted' || saved === 'denied';
const settings = document.createElement('button');
settings.type = 'button';
settings.className = 'advertising-settings';
settings.textContent = 'Advertising privacy';
settings.addEventListener('click', () => {
  panel.hidden = false;
  panel.querySelector('button').focus();
});
let viewed = false;
function showProduct() {
  if (!document.body.dataset.productId) return;
  if (!viewed)
    viewed = Boolean(
      metaPixel.track(
        'ViewContent',
        scrubberContent(1, undefined, document.body.dataset.productId),
      ),
    );
}
panel.addEventListener('click', (event) => {
  const choice = event.target.dataset.choice;
  if (!choice) return;
  metaPixel.setConsent(choice === 'allow');
  panel.hidden = true;
  if (choice === 'allow') showProduct();
});
window.addEventListener('storage', (event) => {
  if (event.key === 'vendrahub-advertising-consent-v1') {
    metaPixel.setConsent(event.newValue === 'granted');
    if (event.newValue === 'granted') showProduct();
  }
});
// Current architecture uses full document navigation and section anchors, no SPA router.
window.addEventListener('popstate', () => metaPixel.pageView());
document.body.append(panel, settings);
showProduct();

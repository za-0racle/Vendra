# Meta Pixel tracking

Pixel: `1647872930362613`. The existing Vite multipage architecture and Supabase order/payment behavior are unchanged.

## Current event mapping

Canonical sales URLs are `/9in1scrubber` and `/carvisor`. Both accept normal Meta campaign parameters, send PageView and ViewContent after consent, track InitiateCheckout on order-form focus, and send Lead after the API saves an order. `/thank-you` supports a consent-based PageView only after removing all URL fragments and query parameters. Admin and private tracking pages stay excluded.

| Activity                                          | Event            | Source                                                                                     |
| ------------------------------------------------- | ---------------- | ------------------------------------------------------------------------------------------ |
| Public storefront visit after advertising consent | PageView         | Once per document/path; section anchors do not count as routes                             |
| Thank-you page after advertising consent          | PageView         | URL query/fragment removed before loading Meta; no automatic Lead or Purchase on page load |
| Spin scrubber product page                        | ViewContent      | Once per document after consent                                                            |
| First focus in the order form                     | InitiateCheckout | Selected quantity and existing package total                                               |
| Successful place-order API response               | Lead             | Server-returned order ID and total; deduplicated across retries                            |

The shop sells in **GHS**, with package totals 520 / 980 / 1400 for both products. Stable product identifiers are `9-in-1-spin-scrubber` and `anti-glare-car-visor`.

There is no cart, product search, buyer/vendor registration, or verified payment success flow in this repository. Consequently AddToCart, Search, CompleteRegistration and Purchase are supported by the reusable utility but have no fabricated triggers. Admin sign-in and private order lookup are not advertising conversions. A saved order is a Lead, not a paid Purchase. When registration is implemented, pass `registration_role: 'buyer'` or `'vendor'` only after verified success. Add Purchase only at a trusted payment confirmation boundary.

## Consent and privacy

`src/advertising.js` presents Allow advertising / Decline, and an Advertising privacy button for changing the choice. No Meta script or tracking image loads before opt-in. Preferences persist in localStorage; with blocked storage the default remains off on the next visit. Revocation calls Meta's consent revoke API and suppresses further application events. Events occurring without consent are discarded, never replayed. Previously sent events cannot be recalled. Other tabs synchronize consent changes.

The public storefront and clean thank-you page load this integration. The thank-you script reads the local confirmation, removes all query parameters and fragments with history.replaceState, then dynamically imports the consent interface. If URL cleanup fails, tracking remains disabled. Admin and tracking pages stay excluded. Parameters use an explicit allowlist; no customer form objects, names, phone numbers, WhatsApp numbers, email addresses, addresses, passwords, or access tokens are passed. Automatic configuration is disabled; do not enable automatic advanced matching or URL/button-based automatic events in Events Manager. There is no unconditional noscript pixel.

## Verification

1. Run `npm test` and `npm run build`, then `npm run preview`. In a fresh browser profile, confirm no `fbevents.js` or `facebook.com/tr` request before consent, including after declining.
2. In Meta Events Manager, select this Pixel/dataset, open **Test Events**, and use the website testing flow to open the storefront. Allow advertising. Verify one PageView and one ViewContent. Meta Pixel Helper should identify `1647872930362613` without duplicate events.
3. Follow section links and change package quantity: no additional PageView or ViewContent. Focus the order form: one InitiateCheckout with GHS and the selected package. Further field focus should not duplicate it.
4. On an authorized staging backend, submit a valid order. Expect one Lead after the successful API response, with its server total. Failed validation, HTTP failures, and merely opening/reloading thank-you must not produce a Lead or Purchase. **This test creates a real order and can send notification emails.** Do not run it against production casually.
5. Check payloads for product ID, quantity, GHS value, and eventID, and absence of personal information. Admin and private tracking pages must not load Meta. The thank-you page must remove private URL data before loading Meta and emit PageView only after consent. Opening or refreshing it must never create another Lead or Purchase. Revoke using Advertising privacy; subsequent activity must not send events. Test with blocked storage and an ad blocker: ordering must still work.
6. Disable any existing Events Manager Event Setup Tool rules that duplicate these manually tracked events. Test Events delivery requires network access, a Meta account with dataset access, and a browser without tracking blockers.

## Future Conversions API

An access token is not needed for the browser Pixel and does not fix a missing browser script. If the supplied token is a Conversions API token, store it exclusively in Supabase Edge Function secrets (for example META_CAPI_ACCESS_TOKEN), never a VITE_ variable or browser file. No server event sender is currently implemented. Confirm the exact Events Manager error and intended event before adding it. Prefer the existing Lead event for saved orders; a URL-based thank-you custom conversion also counts direct visits and reloads.

`track(name, params, {eventId, once})` returns the event ID on dispatch/queue, or false if suppressed. Browser calls pass `{eventID}`. A future secure server sender must use the identical `event_name` and `event_id` for deduplication. Lead IDs are `order-lead-<server order UUID>`. Generate and persist a stable server-side payment event ID for future Purchase events. Enforce consent on the server independently; browser storage is not server consent evidence. Keep CAPI credentials exclusively in server secrets. Do not send a second copy under a different event name or ID.

There is currently no SPA router. For future public routes, extend the service's public-path allowlist and call `pageView()` after successful navigation; do not attach tracking to repeated renders. Tracking functions catch failures and never gate business operations. A browser-only event can be lost during navigation or due to blockers; successful delivery is not guaranteed until a consent-aware server implementation is added.

Official references: [Meta Pixel setup](https://developers.facebook.com/docs/meta-pixel/get-started/), [conversion events](https://developers.facebook.com/docs/meta-pixel/implementation/conversion-tracking/), [consent](https://developers.facebook.com/docs/meta-pixel/implementation/gdpr/), [browser/server deduplication](https://developers.facebook.com/docs/marketing-api/conversions-api/deduplicate-pixel-and-server-events/).

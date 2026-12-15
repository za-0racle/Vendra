# Vendrahub orders: Vercel + Supabase + Resend

## December 2026 prices, WhatsApp, and car visor

### Dated order references

Run `supabase/migrations/202612150001_dated_order_references.sql` once after the previous migrations. New references use `VH` + two-digit year + two-digit month + a serial padded to at least four digits, based on the creation date in Ghana. December 2026 serial 20 is `VH26120020`. The existing global serial continues without resetting each month. Existing references and tracking links are preserved. Emails, admin, tracking, and confirmation already read the saved reference, so this change needs only the database migration. It has not been applied to the live database by the coding agent.

### Clean sales pages and price synchronization — December 15

Public URLs are `/` (products), `/9in1scrubber` (scrubber), `/carvisor` (visor), `/thank-you`, `/track`, and `/admin`. Product sales pages have a brand-only header. Vercel redirects old `.html` and Hot Deals links to the clean URLs; old private tracking fragments continue to work. The HTML source filenames remain unchanged for the Vite build.

Checkout now reads the public catalog from `GET /functions/v1/place-order` before submitting. If the deployed function is old or its prices differ, no order is submitted. The POST also checks `expected_total` against its own validated price. Both products use GH₵520 / GH₵980 / GH₵1,400. Admin, customer emails, and tracking display the saved order total. Existing orders retain their original totals.

To apply this version, run the product-catalog migration only if it has not already been applied, then redeploy `place-order`, `admin-orders`, and `track-order` from the regenerated `supabase/dashboard/` files, then deploy the frontend to Vercel. Updating frontend files alone cannot change deployed Supabase pricing or email content. An older `place-order` function will fail the new catalog check until redeployed.

Browser Meta tracking supports both clean sales URLs and the clean thank-you URL after advertising consent. Successful submitted orders emit Lead with product identity and the server total. No paid Purchase event is fabricated for payment-on-delivery orders; Conversions API still requires its separate server integration and secret.

1. Run `supabase/migrations/202612140001_product_catalog.sql` after the two existing migrations. It preserves previous totals, identifies past orders as scrubbers, adds an optional WhatsApp number, and replaces the original fixed-price database constraint. Do not rerun earlier migrations on an existing database.
2. Run `npm run prepare:dashboard`, then redeploy `place-order`, `admin-orders`, and `track-order` using the matching files in `supabase/dashboard/`.
3. Deploy the frontend after the migration and functions. Both products now cost GH₵520 / GH₵980 / GH₵1,400 for 1 / 2 / 3 units. Product pricing lives in `supabase/functions/_shared/catalog.js`; backend validation determines the saved total. Historical orders and notification retries use their saved totals.
4. The visor sales page is `/carvisor`. Its checkout saves the product identity and sends product-specific notifications. WhatsApp is an optional customer contact field; it is not sent to Meta or exposed through order tracking.

The scrubber battery copy follows the supplied JY-9011 packaging photo: 3-hour charging, 90-minute continuous use, 25W maximum power. The photo does not confirm a mAh capacity. Return requests are directed to support; no return period has been invented.

Visor reference and photo source: https://verginy.com/products/drive-car-visor (photo `71yH63NSoJL._AC_SL1500.jpg`). Product copy describes the clip and folding panels; unverified polarization, UV protection, and night-vision claims have been omitted.

The storefront is `index.html`; order management is `admin.html` (visit `/admin.html`). Vercel serves the frontend. Supabase stores orders and authorizes admins. Supabase Edge Functions notify `vendrahub5@gmail.com` through Resend. WhatsApp links are for enquiries only.

## Customer tracking update — deploy this version in order

1. Run ONLY the new migration supabase/migrations/202610150002_customer_tracking.sql in the Supabase SQL editor. Do not rerun the original migration. This adds VH000001-style references, separate delivery fields, private tracking tokens, customer-notification records, and safe email-error codes. Existing UUIDs and orders stay intact.
2. Regenerate dashboard copies with npm run prepare:dashboard. Replace and redeploy place-order and admin-orders from supabase/dashboard/. Create and deploy the third function track-order using supabase/dashboard/track-order.ts. Keep gateway Verify JWT off for all three; admin access remains checked inside admin-orders.
3. Resend must have vendrahub.com verified to send to arbitrary customer addresses. A sender in testing mode may deliver to the account owner but reject other recipients; the dashboard now displays failed customer notifications and safe provider error codes. Keep ORDER_EMAIL as your chosen receiving Gmail inbox if configured that way. SITE_URL is optional and defaults to https://vendrahub.com.
4. Deploy the frontend to Vercel. It now builds index.html, admin.html, and track.html. Static brand icons are copied at stable root URLs for social metadata.
5. Test an order with an email, one without, a private tracking link, and an admin status change. Old orders with an email can receive their first confirmation using Retry confirmation in the updated dashboard.

The tracking page shows admin-entered order status, not courier GPS or an invented arrival date. Its private UUID token is in the URL fragment, and the public API returns only order reference, status, package, total, and creation date. The short VH reference alone cannot retrieve a customer's order.

Customer confirmation emails and each first transition to a status have independent, retryable notification records. A failed customer email never erases the order or blocks the admin notification. Resend accepts the email request; inbox delivery remains subject to the provider and recipient. Do not treat an accepted request as proof of delivery.

Ghana region and capital suggestions use https://lgs.gov.gh/regions/; Other town / city keeps locations outside the suggestions orderable.

## Production connection checklist

- Frontend: https://vendrahub.com/ (Vercel); admin: https://vendrahub.com/admin.
- Supabase project: https://vrbxegdyfkzypsuikpkr.supabase.co ; project ref: vrbxegdyfkzypsuikpkr. This project already provides a Postgres database; the migration below creates its application tables.
- In Vercel, set the two public VITE_SUPABASE variables from local .env.local for Production and redeploy. They are build-time settings, not browser runtime secrets.
- In Supabase Edge Function secrets, set ALLOWED_ORIGINS to https://vendrahub.com,https://www.vendrahub.com,https://vendra-rose.vercel.app. Set RESEND_API_KEY, EMAIL_FROM, ORDER_EMAIL, and RATE_LIMIT_SALT privately.
- In Supabase Authentication > URL Configuration, set Site URL to https://vendrahub.com and add https://vendrahub.com/admin and https://vendrahub.com/admin.html as permitted redirects for future auth email flows.
- Apply the database migration, create/allowlist the admin user, and deploy both functions. The migration is transactional so a failure does not leave half-created tables.
- Run npm run check:backend to verify the public Auth connection and custom-domain preflight access. This does not write data or send emails. An end-to-end order test is still needed after deployment.
- Order notifications go to `vendrahub5@gmail.com`. Set the deployed Supabase `ORDER_EMAIL` secret to this address; it overrides the code default. Keep `EMAIL_FROM` as a sender verified in Resend.

## Connect Supabase

1. In your Supabase project, run `supabase/migrations/202610150001_orders.sql` in the SQL editor. It creates the orders, admin allowlist, and rate-limit tables, enables row-level security, and denies direct browser access to customer data.
2. In Supabase Authentication, create the admin user with a strong password. Disable public email/password signups if you do not need customer accounts. Add the user's UUID to the allowlist in the SQL editor:

   ```sql
   insert into public.order_admins(user_id) values ('YOUR_ADMIN_AUTH_USER_UUID');
   ```

3. Set Edge Function secrets in Supabase:

   - `RESEND_API_KEY`: your transactional API key.
   - `EMAIL_FROM`: a sender address verified in Resend, e.g. `orders@vendrahub.com`.
   - `ORDER_EMAIL`: `vendrahub5@gmail.com` (must be an existing inbox; Resend does not create one).
   - `ALLOWED_ORIGINS`: `https://vendrahub.com,https://www.vendrahub.com,https://vendra-rose.vercel.app` (the configured defaults), plus any additional exact custom-domain origins, comma-separated; no trailing slash. Add `http://localhost:5173` for local development if needed. Preview deployments require explicit origins; no wildcard is used.
   - `RATE_LIMIT_SALT`: a long randomly generated secret for hashing rate-limit identities.

   Supabase provides `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` to functions. Never put the service-role key or Resend key in frontend variables, source control, or chat.

4. Deploy `place-order` and `admin-orders` from this repository using the Supabase CLI:

   ```text
   supabase link --project-ref YOUR_PROJECT_REF
   supabase functions deploy place-order --no-verify-jwt
   supabase functions deploy admin-orders --no-verify-jwt
   ```

   The public order function validates input and computes prices. The admin function manually verifies the Supabase Auth bearer token and checks the admin allowlist on every request. Gateway JWT verification is disabled intentionally because the functions implement their own access rules and support public submissions.

## Connect Vercel

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in Vercel. Use the publishable/anon key, not a secret/service-role key. Select Vite, build command `npm run build`, output directory `dist`. Redeploy after changing these values. The shop, admin, and tracking HTML pages are build entrypoints.

Use Node.js 24 or newer for development and builds.

Local preview: copy `.env.example` to `.env`, enter the two public Supabase values, then run `npm run dev`. Add the local origin to Supabase's `ALLOWED_ORIGINS`. The local frontend uses your configured Supabase project; do not submit real customer data to a test project.

## Order behavior

- Packages cost GH₵ 490, GH₵ 900, and GH₵ 1,250. Delivery is free. This is order capture, not payment collection.
- Every order is stored before sending its notification. A failed notification leaves the order visible to admins, with a retry action.
- A browser submission UUID prevents duplicate inserts when the same request is retried. Reusing the UUID with different customer details is rejected.
- Statuses: new, confirmed, dispatched, delivered, cancelled.
- The dashboard searches/filters the latest 1,000 orders. Order value excludes cancelled orders and is not money collected.
- “Accepted by Resend” records API acceptance, not inbox delivery. Delivery tracking would require Resend webhooks.
- Admin sessions use Supabase Auth access/refresh tokens held in sessionStorage for the current tab. Sign out clears them and requests server-side logout. Access-token validity follows Supabase's configured expiry.
- A notification stuck in “sending” can be retried after two minutes. Resend requests use the order UUID as an idempotency key to prevent duplicate notifications within Resend’s 24-hour idempotency window. A retry after that window may send another email, but never creates another order.

## Validation and launch checks

`npm test` exercises actual Edge Function handlers with mocked Supabase/Resend services: pricing, validation, duplicate prevention, email failure retention, origins, rate limits, admin access and status changes. `npm run build` checks both frontend pages. These checks do not execute the SQL against a real project.

Before going live, apply the migration, deploy the functions, verify the sender in Resend, confirm the recipient inbox, and test one order and admin login in the deployed environment. The supplied Supabase project URL and public publishable key are configured in ignored `.env.local` for local builds. Add those same two public settings in Vercel and redeploy. Private Resend secrets, the database migration, and Edge Function deployment still need to be configured in Supabase.

Official references: https://resend.com/docs/api-reference/emails/send-email ; https://supabase.com/docs/guides/functions/auth ; https://supabase.com/docs/guides/database/postgres/row-level-security

Current storefront: `https://vendrahub.com/`. The Edge Functions accept the apex domain, `https://www.vendrahub.com`, and the existing Vercel URL when `ALLOWED_ORIGINS` is unset. If this secret already exists in Supabase, update it explicitly because it overrides these defaults. Deploy updated functions to apply code changes.

## Deploy using the dashboard editor

Run `npm run prepare:dashboard` after backend source changes. It generates standalone copies in `supabase/dashboard/` with all shared code included.

In Supabase Edge Functions > Deploy a new function > Via Editor, replace all index.ts contents with the corresponding generated file. Name the functions exactly `place-order` and `admin-orders`, then deploy each. Set the gateway Verify JWT option off for both, matching supabase/config.toml. The admin handler still verifies the user token and administrator membership itself. Do not paste the modular source entrypoints alone: they depend on shared files.

## Scheduled backend health checks

See CRON_SETUP.md for the secret-protected backend-health function and external scheduler setup. No extra database migration or frontend changes are required.

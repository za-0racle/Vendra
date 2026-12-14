begin;
-- Existing orders keep their original totals and are identified as scrubber orders.
alter table public.orders add column product_id text not null default '9-in-1-spin-scrubber'
 check (product_id in ('9-in-1-spin-scrubber','anti-glare-car-visor'));
alter table public.orders add column whatsapp text not null default ''
 check (whatsapp = '' or whatsapp ~ '^[+0-9 ()-]{7,30}$');
-- Original package-price constraint blocks new pricing. Pricing is now validated
-- against the server catalog; only the service role can insert/update orders.
alter table public.orders drop constraint orders_check;
alter table public.orders add constraint orders_positive_total check (total > 0);
commit;

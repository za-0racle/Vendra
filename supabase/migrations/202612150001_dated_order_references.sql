begin;

-- Keep every existing reference, along with its unique index. Converting the
-- generated column to a regular column preserves all stored values.
alter table public.orders alter column order_number drop expression;
alter table public.orders alter column order_number set not null;

-- Continue the existing global identity sequence; do not restart it each month.
-- Example: December 2026, serial 20 => VH + 26 + 12 + 0020 = VH26120020.
-- Larger serials expand beyond four digits instead of being truncated.
create function public.assign_dated_order_reference()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
begin
  new.order_number := 'VH'
    || to_char(new.created_at at time zone 'Africa/Accra', 'YYMM')
    || lpad(new.order_sequence::text, greatest(4, length(new.order_sequence::text)), '0');
  return new;
end;
$$;

revoke all on function public.assign_dated_order_reference() from public, anon, authenticated;
grant execute on function public.assign_dated_order_reference() to service_role;

create trigger assign_dated_order_reference
before insert on public.orders
for each row execute function public.assign_dated_order_reference();

commit;

-- ============================================================
-- MR.RIDER · Migration 32 · SALE, PERCENTAGE OFF
--
-- The club wants to mark a product "20% OFF". There was no field for
-- it (prices were retired in migration 15), so it was being typed in
-- as a size. Products get a `sale_percent`, set from /admin →
-- Products → Edit, and the site shows it as a badge on the card and
-- on the product's page.
--
-- Still no prices on the floor: this is a percentage only, and riders
-- still press Club Price for the figure. It is separate from the
-- Clearance tick box, which decides what the Clearance page lists.
--
-- Depends on: 20 (daily_listings), 25 (sizes).
-- Idempotent: safe to run more than once. Changes no existing product.
-- ============================================================

begin;

alter table public.products
  add column if not exists sale_percent smallint;

comment on column public.products.sale_percent is
  'Percentage off shown as a badge, 1 to 99. Null = not on sale. Independent of the clearance flag.';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.products'::regclass
      and conname = 'products_sale_percent_range'
  ) then
    alter table public.products
      add constraint products_sale_percent_range
      check (sale_percent between 1 and 99);
  end if;
end $$;

-- Postgres fixes the column list of a `select *` view when it is
-- created, so both are recreated to carry the new column. Same
-- definitions as migration 25.
create or replace view public.daily_listings
with (security_invoker = on) as
  select *
  from public.products
  where daily_listing = true
    and listed_at >= current_date - 1;

create or replace view public.clearance_items
with (security_invoker = on) as
  select * from public.products where clearance = true;

commit;

-- ============================================================
-- Check it landed (should return 3 rows: clearance_items,
-- daily_listings, products):
--
--   select table_name from information_schema.columns
--    where table_schema = 'public' and column_name = 'sale_percent'
--    order by table_name;
--
-- Products with a "%" typed in as a size, to tidy in /admin:
--
--   select id, name, variants from public.products
--    where variants::text like '%\%%';
-- ============================================================

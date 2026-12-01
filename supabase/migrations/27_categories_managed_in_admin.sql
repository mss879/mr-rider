-- ============================================================
-- MR.RIDER · Migration 27 · CATEGORIES MANAGED FROM THE ADMIN
--
-- The club asked to add new categories, and to take one off the menu,
-- without a developer. Until now the category list lived in the
-- website's code (src/lib/taxonomy.ts). From this migration the site
-- reads it from public.categories, and /admin has a Categories tab.
--
--   1. categories.in_menu — untick to take a category off the menu, the
--      footer and the homepage. Its products are not touched and can
--      still be found in the shop. Tick it again to bring it back.
--   2. categories.types — the product types of a category made in the
--      admin, e.g. Gravel Bikes → "Gravel Bikes", "Gravel Framesets".
--      Saving the list keeps public.subcategories in step, so the
--      product form's "Product type" menu and the shop filters offer
--      them. Left empty, the category gets one product type with its
--      own name. The fifteen categories the site launched with keep
--      NULL here: their product types and menu columns stay exactly as
--      they are in the code.
--   3. Position in the menu: a category saved at position 3 becomes the
--      third; the ones from 3 down move down one place.
--   4. Delete only works on a category made in the admin that holds no
--      products. The original fifteen cannot be deleted at all — hide
--      them instead (point 1).
--
-- Depends on: 01 (categories), 08 (is_super_admin), 09 (admin policies),
-- 12 (subcategories), 26 (brands.categories).
-- Idempotent: safe to run more than once. Changes no existing category
-- (all fifteen stay in the menu, in the same order) and deletes nothing.
-- ============================================================

begin;

-- ------------------------------------------------------------
-- PART 1 · Columns and checks
-- ------------------------------------------------------------

alter table public.categories
  add column if not exists in_menu boolean not null default true;

alter table public.categories
  add column if not exists types jsonb;

comment on column public.categories.in_menu is
  'Shown in the main menu, footer and homepage. Untick in /admin → Categories to hide a category without touching its products.';

comment on column public.categories.types is
  'Product types of a category made in the admin: [{"slug": "...", "name": "..."}]. NULL for the original categories, whose product types live in the code.';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.categories'::regclass and conname = 'categories_slug_format'
  ) then
    alter table public.categories
      add constraint categories_slug_format check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$');
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.categories'::regclass and conname = 'categories_name_not_blank'
  ) then
    alter table public.categories
      add constraint categories_name_not_blank check (btrim(name) <> '');
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.categories'::regclass and conname = 'categories_types_is_array'
  ) then
    alter table public.categories
      add constraint categories_types_is_array
      check (types is null or jsonb_typeof(types) = 'array');
  end if;
end $$;

-- ------------------------------------------------------------
-- PART 2 · Product type ids
--
-- A product type's id is made from its name: "Gravel Framesets" →
-- gravel-framesets. Ids are shared by every category, so where the name
-- is already taken elsewhere the category's id goes in front
-- (gravel-road-bikes), then a number.
-- ------------------------------------------------------------

create or replace function public.mr_slugify(t text)
returns text
language sql
immutable
as $$
  select coalesce(
    nullif(
      btrim(
        regexp_replace(
          replace(replace(lower(coalesce(t, '')), '%', ' percent '), '&', ' and '),
          '[^a-z0-9]+', '-', 'g'),
        '-'),
      ''),
    'type');
$$;

create or replace function public.category_type_slug(cat text, type_name text, taken text[])
returns text
language plpgsql
stable
set search_path = public
as $$
declare
  base text := mr_slugify(type_name);
  candidate text := base;
  n int := 2;
begin
  if not (candidate = any(taken))
     and not exists (select 1 from subcategories where slug = candidate and category_slug <> cat) then
    return candidate;
  end if;
  base := cat || '-' || base;
  candidate := base;
  while candidate = any(taken)
     or exists (select 1 from subcategories where slug = candidate and category_slug <> cat) loop
    candidate := base || '-' || n;
    n := n + 1;
  end loop;
  return candidate;
end;
$$;

-- ------------------------------------------------------------
-- PART 3 · Before a category is saved
--
-- Tidies the name, places a new category at the end of the menu unless
-- a position was given, makes room at a chosen position, and turns the
-- product type list the form sends (names, or {slug, name}) into
-- [{slug, name}] — keeping the id of every type that already exists, so
-- its products stay where they are.
-- ------------------------------------------------------------

create or replace function public.categories_prepare()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  e jsonb;
  nm text;
  sl text;
  seen text[] := '{}';
  taken text[] := '{}';
  clean jsonb := '[]'::jsonb;
begin
  new.name := btrim(new.name);
  new.blurb := btrim(coalesce(new.blurb, ''));

  if tg_op = 'UPDATE' and new.sort_order is null then
    new.sort_order := old.sort_order;
  end if;
  if tg_op = 'INSERT' and coalesce(new.sort_order, 0) <= 0 then
    select coalesce(max(sort_order), 0) + 1 into new.sort_order from categories;
  end if;

  -- Only for the row the admin saved, not the rows moved to make room.
  if pg_trigger_depth() = 1
     and (tg_op = 'INSERT' or new.sort_order is distinct from old.sort_order)
     and exists (select 1 from categories c where c.sort_order = new.sort_order and c.slug <> new.slug) then
    update categories
       set sort_order = sort_order + 1
     where sort_order >= new.sort_order and slug <> new.slug;
  end if;

  if new.types is null then
    return new;
  end if;
  if jsonb_typeof(new.types) <> 'array' then
    raise exception 'Product types must be a list';
  end if;

  for e in select value from jsonb_array_elements(new.types) loop
    nm := btrim(case jsonb_typeof(e)
                  when 'string' then e #>> '{}'
                  when 'object' then e ->> 'name'
                end);
    if nm is null or nm = '' or lower(nm) = any(seen) then
      continue;
    end if;
    nm := left(nm, 60);
    seen := seen || lower(nm);
    sl := null;

    -- 1. The id it already carries, if that id is this category's.
    if jsonb_typeof(e) = 'object' and coalesce(e ->> 'slug', '') <> '' then
      sl := e ->> 'slug';
      if sl = any(taken)
         or exists (select 1 from subcategories s where s.slug = sl and s.category_slug <> new.slug) then
        sl := null;
      end if;
    end if;

    -- 2. A product type of this category with the same name.
    if sl is null then
      select s.slug into sl
      from subcategories s
      where s.category_slug = new.slug
        and lower(s.name) = lower(nm)
        and not (s.slug = any(taken))
      limit 1;
    end if;

    -- 3. A new id from the name.
    if sl is null then
      sl := category_type_slug(new.slug, nm, taken);
    end if;

    taken := taken || sl;
    clean := clean || jsonb_build_object('slug', sl, 'name', nm);
  end loop;

  -- No types given: one named after the category, so the menu and the
  -- product form always have something to offer.
  if jsonb_array_length(clean) = 0 then
    select s.slug into sl
    from subcategories s
    where s.category_slug = new.slug and lower(s.name) = lower(new.name)
    limit 1;
    sl := coalesce(sl, category_type_slug(new.slug, new.name, '{}'));
    clean := jsonb_build_array(jsonb_build_object('slug', sl, 'name', new.name));
  end if;

  new.types := clean;
  return new;
end;
$$;

-- ------------------------------------------------------------
-- PART 4 · After a category is saved
--
-- Writes its product types into public.subcategories (what products,
-- the product form and the shop filters read). A type taken off the
-- list is removed — unless products still use it, in which case the
-- save is refused with a message saying which one.
-- ------------------------------------------------------------

create or replace function public.categories_sync_types()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  busy text;
begin
  if new.types is null then
    return null;
  end if;
  if tg_op = 'UPDATE' and new.types is not distinct from old.types then
    return null;
  end if;

  select s.name into busy
  from subcategories s
  where s.category_slug = new.slug
    and not exists (select 1 from jsonb_array_elements(new.types) t where t ->> 'slug' = s.slug)
    and exists (select 1 from products p where p.subcategory = s.slug)
  limit 1;
  if busy is not null then
    raise exception 'Product type "%" still has products. Move them to another product type first (Products tab → Edit), or keep its name as it was.', busy;
  end if;

  delete from subcategories s
  where s.category_slug = new.slug
    and not exists (select 1 from jsonb_array_elements(new.types) t where t ->> 'slug' = s.slug);

  insert into subcategories (slug, category_slug, section, name, is_future, note, sort_order)
  select t ->> 'slug', new.slug, 'Shop by Type', t ->> 'name', false, '', ord::int
  from jsonb_array_elements(new.types) with ordinality as x(t, ord)
  on conflict (slug) do update
    set name = excluded.name,
        section = excluded.section,
        sort_order = excluded.sort_order
    where subcategories.category_slug = excluded.category_slug;

  return null;
end;
$$;

-- ------------------------------------------------------------
-- PART 5 · Before a category is deleted
--
-- The original fifteen cannot be deleted, and nor can any category that
-- still holds products. Otherwise its product types go with it and it
-- is taken off every brand's aisle list.
-- ------------------------------------------------------------

create or replace function public.categories_guard_delete()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  n int;
begin
  if old.types is null then
    raise exception '"%" is one of the original categories and can''t be deleted. Edit it and untick "Show in the menu" to hide it instead.', old.name;
  end if;

  select count(*) into n from products where category = old.slug;
  if n > 0 then
    raise exception '"%" still has % product(s). Move them to another category first (Products tab → Edit → Category), then delete it.', old.name, n;
  end if;

  update brands set categories = array_remove(categories, old.slug)
  where old.slug = any(categories);
  delete from subcategories where category_slug = old.slug;
  return old;
end;
$$;

drop trigger if exists categories_prepare on public.categories;
create trigger categories_prepare
  before insert or update on public.categories
  for each row execute function public.categories_prepare();

drop trigger if exists categories_sync_types on public.categories;
create trigger categories_sync_types
  after insert or update on public.categories
  for each row execute function public.categories_sync_types();

drop trigger if exists categories_guard_delete on public.categories;
create trigger categories_guard_delete
  before delete on public.categories
  for each row execute function public.categories_guard_delete();

-- ------------------------------------------------------------
-- PART 6 · Admin write access
--
-- Migration 09 already lets the admin insert, update and delete
-- categories. Made sure of here, in case 09 was run before 08.
-- ------------------------------------------------------------

do $$
begin
  if to_regprocedure('public.is_super_admin()') is null then
    raise notice 'public.is_super_admin() not found — skipping admin write policies (run 08_superadmin.sql, then re-run this file).';
    return;
  end if;

  drop policy if exists "admins insert categories" on public.categories;
  create policy "admins insert categories" on public.categories
    for insert to authenticated with check (public.is_super_admin());

  drop policy if exists "admins update categories" on public.categories;
  create policy "admins update categories" on public.categories
    for update to authenticated
    using (public.is_super_admin()) with check (public.is_super_admin());

  drop policy if exists "admins delete categories" on public.categories;
  create policy "admins delete categories" on public.categories
    for delete to authenticated using (public.is_super_admin());
end $$;

commit;

-- ============================================================
-- Check it landed (run after — 15 rows, all in_menu = true and
-- types = null; then 3 rows):
--
--   select slug, name, sort_order, in_menu, types
--     from public.categories order by sort_order;
--
--   select tgname from pg_trigger
--    where tgname like 'categories_%' and not tgisinternal;
-- ============================================================

-- ============================================================
-- MR.RIDER · Migration 29 · LAUNCH COUNTDOWN
--
-- Until the launch time every public page shows a countdown instead
-- of the site. At the launch time the site opens by itself.
--
-- One row, edited from /admin → Launch:
--   launch_gate     on = countdown up until launch_at; off = site open now
--   launch_at       when the site opens (stored in UTC; the admin shows and
--                   takes Sri Lanka time)
--   launch_message  the line printed under the countdown
--
-- Starts at 17 December 2026, 08:20 Sri Lanka time, countdown on.
--
-- Anyone may READ the row (the countdown page needs the time). Only a
-- super admin may change it. Nobody may add or delete rows.
--
-- Depends on: 08 (is_super_admin).
-- Idempotent: safe to run more than once. Re-running does not reset a
-- launch time the club has already changed.
-- ============================================================

begin;

create table if not exists public.site_settings (
  id             smallint primary key default 1,
  launch_gate    boolean     not null default true,
  launch_at      timestamptz not null default '2026-12-17 08:20:00+05:30',
  launch_message text        not null default '',
  updated_at     timestamptz not null default now(),
  constraint site_settings_single_row check (id = 1),
  constraint site_settings_message_length check (char_length(launch_message) <= 280)
);

comment on table public.site_settings is
  'One row of site-wide switches. Edited from /admin → Launch (migration 29).';

insert into public.site_settings (id) values (1)
on conflict (id) do nothing;

create or replace function public.site_settings_touch()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.id := 1;
  new.launch_message := btrim(coalesce(new.launch_message, ''));
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists site_settings_touch on public.site_settings;
create trigger site_settings_touch
  before update on public.site_settings
  for each row execute function public.site_settings_touch();

alter table public.site_settings enable row level security;

grant select on public.site_settings to anon, authenticated;
grant update (launch_gate, launch_at, launch_message) on public.site_settings to authenticated;
revoke insert, delete, truncate on public.site_settings from anon, authenticated;

drop policy if exists "anyone reads site settings" on public.site_settings;
create policy "anyone reads site settings" on public.site_settings
  for select to anon, authenticated using (true);

do $$
begin
  if to_regprocedure('public.is_super_admin()') is null then
    raise notice 'public.is_super_admin() not found — skipping the admin update policy (run 08_superadmin.sql, then re-run this file).';
    return;
  end if;

  drop policy if exists "admins update site settings" on public.site_settings;
  create policy "admins update site settings" on public.site_settings
    for update to authenticated
    using (public.is_super_admin()) with check (public.is_super_admin());
end $$;

commit;

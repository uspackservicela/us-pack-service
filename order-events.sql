-- ============================================================
--  US PACK SERVICE - ORDER TAPS (one-time paste)
--  Creates public.order_events: one row per order-action tap on
--  the menu site (Quick Order / text buttons, appointment).
--  Customers can only ADD rows - nobody can read them back from
--  the site. Only the signed-in admin (the admins allowlist,
--  public.is_admin) can read the list and mark rows seen.
--  Safe to run more than once.
-- ============================================================

create table if not exists public.order_events (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  channel text not null default '',
  summary text not null default '',
  seen boolean not null default false
);

alter table public.order_events enable row level security;

drop policy if exists "public log order tap" on public.order_events;
create policy "public log order tap" on public.order_events
  for insert with check (true);

drop policy if exists "admin read order taps" on public.order_events;
create policy "admin read order taps" on public.order_events
  for select to authenticated using (public.is_admin());

drop policy if exists "admin update order taps" on public.order_events;
create policy "admin update order taps" on public.order_events
  for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

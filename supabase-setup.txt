-- ============================================================
--  US PACK SERVICE — SUPABASE SETUP (v2)
--  Paste this whole file into Supabase: SQL Editor → New query → Run
--  Creates all tables, your starting categories, seeded FAQ questions,
--  the settings row, the photo bucket, and the access rules.
--  Public can READ. Only your logged-in admin account can WRITE.
--  (Customer stories/reviews can be SUBMITTED publicly but stay
--   hidden until you approve them in the admin page.)
-- ============================================================

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  emoji text default '',
  sort int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.items (
  id uuid primary key default gen_random_uuid(),
  category_id uuid references public.categories(id) on delete set null,
  name text not null,
  price text default '',
  details text default '',
  photo_url text default '',
  video_url text default '',
  is_new boolean not null default false,
  is_trending boolean not null default false,
  is_favorite boolean not null default false,
  sold_out boolean not null default false,
  sort int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  stars int not null default 5 check (stars between 1 and 5),
  text text not null,
  approved boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.faqs (
  id uuid primary key default gen_random_uuid(),
  question text not null,
  answer text not null default '',
  sort int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.settings (
  id int primary key check (id = 1),
  phone text not null default '',
  sms_script text not null default 'What''s up, I found US Pack Service — what packs are landing right now? 🏄‍♂️',
  drops_banner text not null default '',
  about_text text not null default '',
  appointment_note text not null default '',
  stat1_value text not null default '', stat1_label text not null default '',
  stat2_value text not null default '', stat2_label text not null default '',
  stat3_value text not null default '', stat3_label text not null default ''
);

insert into public.settings (id) values (1) on conflict (id) do nothing;

insert into public.categories (name, emoji, sort) values
  ('Authentic Dispos/Carts', '🛒', 1),
  ('Extracts', '🕯️', 2),
  ('Flower', '🪷', 3),
  ('Replica Dispos', '🖊️', 4),
  ('Pre Packaged Flower', '🌺', 5),
  ('Pre Rolls', '🚬', 6),
  ('Edibles', '🍬', 7)
on conflict do nothing;

-- FAQ questions seeded with starter answers — EDIT THEM in the admin page
insert into public.faqs (question, answer, sort) values
  ('How do I place an order?', 'Browse the menu, add items to your cart, and tap Quick Order. That opens a text to us with your order written out — we confirm, then your pack moves.', 1),
  ('What payment methods do you accept?', 'Payment is confirmed when you place your order with us directly. Reach out and we will walk you through it.', 2),
  ('How long does delivery take?', 'Timing is confirmed on your order. Every pack is tracked until it lands.', 3),
  ('Is my order discreet?', 'Yes. Plain, discreet packaging — nothing on the outside says what is inside.', 4),
  ('Can I track my order?', 'Yes — once your pack is moving, we keep you posted until it lands.', 5),
  ('What if I''m not satisfied with my order?', 'Tell us. If a pack does not land or something is wrong, we make it right.', 6),
  ('Do you offer bulk discounts?', 'Yes — ask us about bulk and rates when you reach out.', 7),
  ('How do I contact support?', 'Tap Message anywhere on this site, or find us on Tato Talk and Instagram @uspackservicela.', 8)
on conflict do nothing;

-- Photo storage bucket (public so item photos show on the site)
insert into storage.buckets (id, name, public)
values ('item-photos', 'item-photos', true)
on conflict (id) do nothing;

-- Access rules
alter table public.categories enable row level security;
alter table public.items enable row level security;
alter table public.settings enable row level security;
alter table public.faqs enable row level security;
alter table public.reviews enable row level security;

drop policy if exists "public read categories" on public.categories;
create policy "public read categories" on public.categories for select using (true);
drop policy if exists "admin write categories" on public.categories;
create policy "admin write categories" on public.categories for all
  to authenticated using (true) with check (true);

drop policy if exists "public read items" on public.items;
create policy "public read items" on public.items for select using (true);
drop policy if exists "admin write items" on public.items;
create policy "admin write items" on public.items for all
  to authenticated using (true) with check (true);

drop policy if exists "public read settings" on public.settings;
create policy "public read settings" on public.settings for select using (true);
drop policy if exists "admin write settings" on public.settings;
create policy "admin write settings" on public.settings for all
  to authenticated using (true) with check (true);

drop policy if exists "public read faqs" on public.faqs;
create policy "public read faqs" on public.faqs for select using (true);
drop policy if exists "admin write faqs" on public.faqs;
create policy "admin write faqs" on public.faqs for all
  to authenticated using (true) with check (true);

-- Reviews: public sees only APPROVED ones; anyone can submit (lands unapproved)
drop policy if exists "public read approved reviews" on public.reviews;
create policy "public read approved reviews" on public.reviews for select
  using (approved = true);
drop policy if exists "public submit review" on public.reviews;
create policy "public submit review" on public.reviews for insert
  with check (approved = false);
drop policy if exists "admin all reviews" on public.reviews;
create policy "admin all reviews" on public.reviews for all
  to authenticated using (true) with check (true);

drop policy if exists "public read photos" on storage.objects;
create policy "public read photos" on storage.objects for select
  using (bucket_id = 'item-photos');
drop policy if exists "admin write photos" on storage.objects;
create policy "admin write photos" on storage.objects for all
  to authenticated using (bucket_id = 'item-photos') with check (bucket_id = 'item-photos');

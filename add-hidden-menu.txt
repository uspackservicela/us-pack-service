-- ============================================================
--  US PACK SERVICE - MENU - HIDE AN ITEM (HIDDEN FLAG)
--  Run this ONCE in the SAME project as the menu site:
--  SQL Editor -> New query -> paste this whole file -> Run.
--  Safe to run any time. Only adds one new thing: a hidden
--  column on items. The owner flips it per item in the admin
--  (the Hidden switch in the item editor, or the Hidden
--  button on an item's card): a hidden item is kept in the
--  admin but flagged off the menu. Until this is run,
--  everything still works exactly as before - items just
--  cannot be published as hidden, and Publish will say so
--  if one is set.
--  All text below is plain ASCII on purpose (phone paste safe).
-- ============================================================

alter table public.items
  add column if not exists hidden boolean not null default false;

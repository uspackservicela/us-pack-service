-- ============================================================
--  US PACK SERVICE - MENU - PHOTO CENTER (FOCAL)
--  Run this ONCE in the SAME project as the menu site:
--  SQL Editor -> New query -> paste this whole file -> Run.
--  Safe to run any time. Only adds one new thing: a focal
--  column on items. The owner sets it per item in the admin
--  (edit an item -> Media -> Photo center): it stores where
--  the cover photo centers when the shop crops it, as text
--  like '50% 40%'. Empty means automatic.
--  Until this is run, everything still works exactly as
--  before - items just cannot keep a hand-set photo center
--  when published, and Publish will say so if one is set.
--  All text below is plain ASCII on purpose (phone paste safe).
-- ============================================================

alter table public.items
  add column if not exists focal text;

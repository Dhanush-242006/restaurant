-- =====================================================================
-- Sheru Bhai's Dawat — add Fried Rice & Noodles to an EXISTING database
-- Run once in Supabase Dashboard → SQL Editor → New query → Run.
-- Safe to run twice: a dish is skipped if one with the same name exists.
-- =====================================================================

insert into public.menu_items (category, subtitle, name, tagline, description, price, image_url, is_veg, sort_order)
select v.* from (values
  ('Fried Rice', 'Massa tawa specials', 'Veg Fried Rice', 'Tawa mass masala, full kick-u!', 'Wok-tossed rice with fresh vegetables and Indo-Chinese masala.', 180, null, true, 11),
  ('Fried Rice', 'Massa tawa specials', 'Egg Fried Rice', 'Double anda, ghop ghop rice!', 'Fried rice scrambled with double egg, spring onion and pepper.', 200, null, false, 12),
  ('Fried Rice', 'Massa tawa specials', 'Chicken Fried Rice', 'Mukka mukka ki majaa anthe!', 'Smoky tawa rice loaded with spicy chicken pieces and egg.', 230, null, false, 13),
  ('Noodles', 'Fast & spicy', 'Veg Noodles', 'Veggie twist, next level vibe!', 'Hakka noodles tossed with crunchy vegetables and soy-chilli sauce.', 80, null, true, 14),
  ('Noodles', 'Fast & spicy', 'Egg Noodles', 'Anda power, double dhamaka!', 'Street-style noodles tossed with scrambled egg and spices.', 100, null, false, 15),
  ('Noodles', 'Fast & spicy', 'Chicken Noodles', 'Spicy chicken strings, mass blast!', 'Hakka noodles with chicken strips in a fiery wok sauce.', 120, null, false, 16)
) as v(category, subtitle, name, tagline, description, price, image_url, is_veg, sort_order)
where not exists (select 1 from public.menu_items m where lower(m.name) = lower(v.name));

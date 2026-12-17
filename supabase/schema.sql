-- =====================================================================
-- Sheru Bhai's Dawat — Supabase schema
-- Run this whole file once in Supabase Dashboard → SQL Editor → New query
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- Tables ----------------------------------------------------

create table if not exists public.menu_items (
  id          uuid primary key default gen_random_uuid(),
  category    text not null,            -- e.g. 'Biryanis', 'Chicken Starters'
  subtitle    text,                     -- e.g. "Bhai's Favorites"
  name        text not null,
  tagline     text,                     -- the fun line under the dish
  description text,
  price       integer not null check (price >= 0),  -- in rupees
  image_url   text,
  is_veg      boolean not null default false,
  available   boolean not null default true,
  sort_order  integer not null default 0,
  created_at  timestamptz not null default now()
);

create table if not exists public.orders (
  id             uuid primary key default gen_random_uuid(),
  order_no       bigint generated always as identity (start with 1001) unique,
  customer_name  text not null check (char_length(customer_name) between 1 and 60),
  customer_phone text not null check (customer_phone ~ '^[0-9+ ]{7,15}$'),
  note           text check (char_length(note) <= 200),
  items          jsonb not null,        -- [{id,name,price,qty}]
  total          integer not null check (total >= 0),
  status         text not null default 'new'
                 check (status in ('new','preparing','ready','completed','cancelled')),
  paid           boolean not null default false,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create index if not exists orders_created_at_idx on public.orders (created_at desc);

-- Admins: only users listed here can see orders / edit the menu
create table if not exists public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

-- ---------- Row Level Security ----------------------------------------

alter table public.menu_items enable row level security;
alter table public.orders     enable row level security;
alter table public.admins     enable row level security;

drop policy if exists "menu readable by everyone" on public.menu_items;
create policy "menu readable by everyone" on public.menu_items
  for select using (true);

drop policy if exists "menu managed by admins" on public.menu_items;
create policy "menu managed by admins" on public.menu_items
  for all using (public.is_admin()) with check (public.is_admin());

-- Customers never touch the orders table directly (they use place_order()).
drop policy if exists "orders for admins" on public.orders;
create policy "orders for admins" on public.orders
  for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "admins see themselves" on public.admins;
create policy "admins see themselves" on public.admins
  for select using (user_id = auth.uid());

-- ---------- Customer functions ----------------------------------------

-- Lets a customer check the status of their own order (needs the secret order id).
create or replace function public.get_order_status(p_order_id uuid)
returns table (order_no bigint, status text, total integer)
language sql stable security definer set search_path = public as $$
  select o.order_no, o.status, o.total from public.orders o where o.id = p_order_id;
$$;

grant execute on function public.get_order_status(uuid) to anon, authenticated;

-- ---------- Pickup time + order history --------------------------------

alter table public.orders add column if not exists pickup_at timestamptz;  -- null = as soon as possible

-- Places an order. Prices are taken from the database, never from the browser.
-- p_pickup_at: chosen pickup time, or null for "as soon as possible".
drop function if exists public.place_order(text, text, text, jsonb);
create or replace function public.place_order(
  p_name text, p_phone text, p_note text, p_items jsonb, p_pickup_at timestamptz default null
) returns table (order_id uuid, order_no bigint, total integer)
language plpgsql security definer set search_path = public as $$
declare
  v_items jsonb := '[]'::jsonb;
  v_total integer := 0;
  r record;
  v_id uuid; v_no bigint;
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Cart is empty';
  end if;
  if jsonb_array_length(p_items) > 30 then
    raise exception 'Too many items';
  end if;
  if p_pickup_at is not null and (p_pickup_at < now() - interval '5 minutes' or p_pickup_at > now() + interval '24 hours') then
    raise exception 'Please choose a pickup time later today';
  end if;

  for r in
    select m.id, m.name, m.price, least(greatest((x->>'qty')::int, 1), 20) as qty
    from jsonb_array_elements(p_items) x
    join public.menu_items m on m.id = (x->>'id')::uuid and m.available
  loop
    v_items := v_items || jsonb_build_object('id', r.id, 'name', r.name, 'price', r.price, 'qty', r.qty);
    v_total := v_total + r.price * r.qty;
  end loop;

  if jsonb_array_length(v_items) = 0 then
    raise exception 'Items are not available';
  end if;

  insert into public.orders (customer_name, customer_phone, note, items, total, pickup_at)
  values (trim(p_name), trim(p_phone), nullif(trim(coalesce(p_note,'')), ''), v_items, v_total, p_pickup_at)
  returning orders.id, orders.order_no into v_id, v_no;

  return query select v_id, v_no, v_total;
end $$;

-- Past orders for a phone number. The customer must also give one of their
-- order numbers, so nobody can browse orders just by guessing a phone number.
-- Returns no names or notes, only what is needed to reorder.
create or replace function public.get_order_history(p_phone text, p_order_no bigint)
returns table (order_no bigint, created_at timestamptz, items jsonb, total integer, status text)
language plpgsql stable security definer set search_path = public as $$
declare v_key text := right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 10);
begin
  if length(v_key) < 10 then return; end if;
  if not exists (select 1 from public.orders o
                 where o.order_no = p_order_no
                   and right(regexp_replace(o.customer_phone, '\D', '', 'g'), 10) = v_key) then
    return;
  end if;
  return query
    select o.order_no, o.created_at, o.items, o.total, o.status from public.orders o
    where right(regexp_replace(o.customer_phone, '\D', '', 'g'), 10) = v_key
    order by o.created_at desc limit 10;
end $$;

revoke all on function public.place_order(text,text,text,jsonb,timestamptz) from public;
grant execute on function public.place_order(text,text,text,jsonb,timestamptz) to anon, authenticated;
revoke all on function public.get_order_history(text,bigint) from public;
grant execute on function public.get_order_history(text,bigint) to anon, authenticated;

-- keep updated_at fresh
create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$ begin new.updated_at = now(); return new; end $$;
drop trigger if exists orders_touch on public.orders;
create trigger orders_touch before update on public.orders
  for each row execute function public.touch_updated_at();

-- ---------- Realtime (live orders on /admin) ---------------------------

do $$ begin
  alter publication supabase_realtime add table public.orders;
exception when duplicate_object then null; end $$;

-- ---------- Storage bucket for dish photos ----------------------------

insert into storage.buckets (id, name, public)
values ('dish-photos', 'dish-photos', true)
on conflict (id) do nothing;

drop policy if exists "dish photos public read" on storage.objects;
create policy "dish photos public read" on storage.objects
  for select using (bucket_id = 'dish-photos');

drop policy if exists "dish photos admin write" on storage.objects;
create policy "dish photos admin write" on storage.objects
  for all using (bucket_id = 'dish-photos' and public.is_admin())
  with check (bucket_id = 'dish-photos' and public.is_admin());

-- ---------- Seed menu (from the menu card) -----------------------------

insert into public.menu_items (category, subtitle, name, tagline, description, price, image_url, is_veg, sort_order)
select * from (values
  ('Biryanis', 'Dum pukht royalty', '"Billionaire" Chicken Dum Biryani', 'Arban kharban taste, next level anthe!', 'Long-grain basmati and tender chicken, sealed and slow-cooked on dum.', 199, 'assets/dum-biryani.png', false, 1),
  ('Biryanis', 'Dum pukht royalty', '"Ghop Ghop" Chicken Fry Biryani', 'Tad-ban tad-ban spice!', 'Fragrant biryani rice topped with crispy, spicy fried chicken.', 199, 'assets/fry-biryani.png', false, 2),
  ('Chicken Starters', 'Bhai''s Favorites', 'Chilli Chicken', 'Notlo veste blast!', 'Crispy chicken tossed with green chilli, garlic and soy.', 199, null, false, 3),
  ('Chicken Starters', 'Bhai''s Favorites', 'Chicken Pakodi', 'Crunchy kabab!', 'Bite-sized chicken fritters, fried golden and crunchy.', 199, null, false, 4),
  ('Chicken Starters', 'Bhai''s Favorites', 'Chicken Lollipop (4 pcs)', 'Billionaire level crunch!', 'Four frenched wings, marinated and fried to a deep red crunch.', 199, null, false, 5),
  ('Chicken Starters', 'Bhai''s Favorites', 'Dawat SPL', 'Special damaka!', 'The house special chicken starter. Ask Bhai what''s inside.', 199, null, false, 6),
  ('Prawn Starters', 'Samundrapu maja', 'Chilli Prawns', 'Crazy taste!', 'Juicy prawns tossed in a fiery chilli-garlic sauce.', 270, null, false, 7),
  ('Fish Starters', 'Samundrapu spice', 'Apollo Fish', 'Notlo karigipoddi!', 'Hyderabadi-style boneless fish in a tangy, spicy coating.', 250, null, false, 8),
  ('Veg Starters', 'Side players', 'Crispy Corn', 'Karakaralade maja!', 'Golden fried sweet corn tossed with pepper and spices.', 139, null, true, 9),
  ('Veg Starters', 'Side players', 'Paneer 65', 'Rich and tasty!', 'Soft paneer cubes in a spicy, crispy 65-style masala.', 199, null, true, 10),
  ('Fried Rice', 'Massa tawa specials', 'Veg Fried Rice', 'Tawa mass masala, full kick-u!', 'Wok-tossed rice with fresh vegetables and Indo-Chinese masala.', 180, null, true, 11),
  ('Fried Rice', 'Massa tawa specials', 'Egg Fried Rice', 'Double anda, ghop ghop rice!', 'Fried rice scrambled with double egg, spring onion and pepper.', 200, null, false, 12),
  ('Fried Rice', 'Massa tawa specials', 'Chicken Fried Rice', 'Mukka mukka ki majaa anthe!', 'Smoky tawa rice loaded with spicy chicken pieces and egg.', 230, null, false, 13),
  ('Noodles', 'Fast & spicy', 'Veg Noodles', 'Veggie twist, next level vibe!', 'Hakka noodles tossed with crunchy vegetables and soy-chilli sauce.', 80, null, true, 14),
  ('Noodles', 'Fast & spicy', 'Egg Noodles', 'Anda power, double dhamaka!', 'Street-style noodles tossed with scrambled egg and spices.', 100, null, false, 15),
  ('Noodles', 'Fast & spicy', 'Chicken Noodles', 'Spicy chicken strings, mass blast!', 'Hakka noodles with chicken strips in a fiery wok sauce.', 120, null, false, 16)
) as v(category, subtitle, name, tagline, description, price, image_url, is_veg, sort_order)
where not exists (select 1 from public.menu_items);

-- =====================================================================
-- AFTER running this file:
--  1. Authentication → Sign In / Providers → turn OFF "Allow new users to sign up".
--  2. Authentication → Users → Add user → create your admin email + password.
--  3. Run (with your email):
--       insert into public.admins (user_id)
--       select id from auth.users where email = 'you@example.com';
-- =====================================================================

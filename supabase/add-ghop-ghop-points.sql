-- =====================================================================
-- Sheru Bhai's Dawat — Ghop Ghop points
-- For a live database: run add-pickup-and-history.sql FIRST, then this file,
-- in Supabase Dashboard → SQL Editor → New query → Run. Safe to run twice.
-- Orders already marked paid get their points straight away.
-- =====================================================================

-- 10% of every PAID bill becomes points (1 point = ₹1 off a later order).
-- Points unlock on the 3rd day (India time): bought on 18 Dec → usable from 20 Dec.
-- Customers prove a phone number is theirs with one of its order numbers.

alter table public.orders add column if not exists pickup_at timestamptz;          -- (from pickup feature)
alter table public.orders add column if not exists points_used integer not null default 0 check (points_used >= 0);
-- orders.total is the amount to pay at the counter, after points.

create or replace function public.phone_key(p text) returns text
language sql immutable as $$ select right(regexp_replace(coalesce(p, ''), '\D', '', 'g'), 10) $$;

create or replace function public.india_today() returns date
language sql stable as $$ select (now() at time zone 'Asia/Kolkata')::date $$;

create table if not exists public.points_ledger (
  id             bigint generated always as identity primary key,
  phone_key      text not null,
  order_id       uuid not null references public.orders(id) on delete cascade,
  kind           text not null check (kind in ('earn', 'redeem')),
  points         integer not null,       -- earn: positive, redeem: negative
  available_from date not null,
  created_at     timestamptz not null default now(),
  unique (order_id, kind)
);
create index if not exists points_ledger_phone_idx on public.points_ledger (phone_key);

alter table public.points_ledger enable row level security;
drop policy if exists "points for admins" on public.points_ledger;
create policy "points for admins" on public.points_ledger for select using (public.is_admin());

-- Keeps the ledger in step with each order:
--  paid (and not cancelled) → earns 10% of what was paid; unpaid/cancelled → no points
--  cancelled → points used on it go back to the customer
create or replace function public.sync_order_points() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_earn integer := floor(new.total * 0.10);
begin
  delete from public.points_ledger where order_id = new.id and kind = 'earn';
  if new.paid and new.status <> 'cancelled' and v_earn > 0 then
    insert into public.points_ledger (phone_key, order_id, kind, points, available_from)
    values (public.phone_key(new.customer_phone), new.id, 'earn', v_earn,
            (new.created_at at time zone 'Asia/Kolkata')::date + 2);
  end if;

  if new.status = 'cancelled' then
    delete from public.points_ledger where order_id = new.id and kind = 'redeem';
  elsif new.points_used > 0 then
    insert into public.points_ledger (phone_key, order_id, kind, points, available_from)
    values (public.phone_key(new.customer_phone), new.id, 'redeem', -new.points_used, public.india_today())
    on conflict (order_id, kind) do nothing;   -- reopened after a cancel: take the points again
  end if;
  return new;
end $$;

drop trigger if exists orders_points on public.orders;
create trigger orders_points after insert or update of paid, status, total, points_used on public.orders
  for each row execute function public.sync_order_points();

-- Points for orders that were already paid before this feature existed
insert into public.points_ledger (phone_key, order_id, kind, points, available_from)
select public.phone_key(o.customer_phone), o.id, 'earn', floor(o.total * 0.10)::int,
       (o.created_at at time zone 'Asia/Kolkata')::date + 2
from public.orders o
where o.paid and o.status <> 'cancelled' and floor(o.total * 0.10) > 0
on conflict (order_id, kind) do nothing;

-- Usable balance for a phone (internal)
create or replace function public.points_balance(p_key text) returns integer
language sql stable security definer set search_path = public as $$
  select greatest(0, coalesce(sum(points) filter (where kind = 'redeem' or available_from <= public.india_today()), 0))::int
  from public.points_ledger where phone_key = p_key;
$$;
revoke all on function public.points_balance(text) from public, anon, authenticated;

-- Customer view of their points. Needs phone + one of its order numbers.
create or replace function public.get_points(p_phone text, p_order_no bigint)
returns table (available integer, pending integer, next_available date)
language plpgsql stable security definer set search_path = public as $$
declare v_key text := public.phone_key(p_phone);
begin
  if length(v_key) < 10 or not exists (
    select 1 from public.orders o where o.order_no = p_order_no and public.phone_key(o.customer_phone) = v_key) then
    return;
  end if;
  return query
    select public.points_balance(v_key),
           coalesce(sum(l.points) filter (where l.kind = 'earn' and l.available_from > public.india_today()), 0)::int,
           min(l.available_from) filter (where l.kind = 'earn' and l.available_from > public.india_today())
    from public.points_ledger l where l.phone_key = v_key;
end $$;

-- Places an order. Prices come from the database, never from the browser.
-- p_pickup_at: chosen pickup time, or null for "as soon as possible".
-- p_use_points / p_verify_order_no: points to spend, and one past order number of this phone.
drop function if exists public.place_order(text, text, text, jsonb);
drop function if exists public.place_order(text, text, text, jsonb, timestamptz);
create or replace function public.place_order(
  p_name text, p_phone text, p_note text, p_items jsonb, p_pickup_at timestamptz default null,
  p_use_points integer default 0, p_verify_order_no bigint default null
) returns table (order_id uuid, order_no bigint, total integer, points_used integer)
language plpgsql security definer set search_path = public as $$
declare
  v_items jsonb := '[]'::jsonb;
  v_sum integer := 0;
  v_use integer := 0;
  v_key text := public.phone_key(p_phone);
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
    v_sum := v_sum + r.price * r.qty;
  end loop;

  if jsonb_array_length(v_items) = 0 then
    raise exception 'Items are not available';
  end if;

  if coalesce(p_use_points, 0) > 0 then
    if not exists (select 1 from public.orders o where o.order_no = p_verify_order_no and public.phone_key(o.customer_phone) = v_key) then
      raise exception 'Could not confirm your Ghop Ghop points. Please check your phone number.';
    end if;
    perform pg_advisory_xact_lock(hashtext('points:' || v_key));   -- no double spending from two tabs
    v_use := least(p_use_points, public.points_balance(v_key), v_sum);
  end if;

  insert into public.orders (customer_name, customer_phone, note, items, total, pickup_at, points_used)
  values (trim(p_name), trim(p_phone), nullif(trim(coalesce(p_note,'')), ''), v_items, v_sum - v_use, p_pickup_at, v_use)
  returning orders.id, orders.order_no into v_id, v_no;

  return query select v_id, v_no, v_sum - v_use, v_use;
end $$;

revoke all on function public.place_order(text,text,text,jsonb,timestamptz,integer,bigint) from public;
grant execute on function public.place_order(text,text,text,jsonb,timestamptz,integer,bigint) to anon, authenticated;
revoke all on function public.get_points(text,bigint) from public;
grant execute on function public.get_points(text,bigint) to anon, authenticated;

-- =====================================================================
-- Sheru Bhai's Dawat — pickup time slots + order history
-- For a database that was set up with the older schema.sql.
-- Run once in Supabase Dashboard → SQL Editor → New query → Run.
-- Safe to run more than once.
-- =====================================================================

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

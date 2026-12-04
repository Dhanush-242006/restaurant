# Sheru Bhai's Dawat · Takeaway ordering website

Customers browse an animated "open book" menu, add dishes, and place a takeaway order with their name and phone number. They pay at the counter (UPI or cash). Every order appears instantly on the admin dashboard at **`/admin`**, with live sales figures.

## What's inside

| Path | What it is |
|---|---|
| `index.html` | Customer site: book menu with page-flip, full menu, cart, checkout, live order status |
| `admin/index.html` | Admin dashboard (`yoursite.com/admin`): live orders, sales, menu editor |
| `config.js` | Your Supabase URL + key and restaurant details |
| `supabase/schema.sql` | Database tables, security rules, order functions and the seed menu |
| `assets/` | Styles, scripts and images |

No build step. It's plain HTML, CSS and JavaScript, so it runs on any static host.

## Try it locally (demo mode)

With `config.js` left empty the site runs in **demo mode**: orders are stored in your browser only.

```bash
python3 -m http.server 8000
# open http://localhost:8000 and http://localhost:8000/admin in two tabs
```

Place an order on the site tab and watch it pop up on the admin tab. In demo mode any email/password logs in.

## Go live (about 10 minutes)

1. **Create a Supabase project** at supabase.com (the free tier is enough).
2. **SQL Editor → New query** → paste all of `supabase/schema.sql` → **Run**.
3. **Authentication → Sign In / Providers**: turn **off** "Allow new users to sign up".
4. **Authentication → Users → Add user**: create the admin email + password.
5. Back in the SQL Editor, make that user an admin:
   ```sql
   insert into public.admins (user_id)
   select id from auth.users where email = 'you@example.com';
   ```
6. **Project Settings → API**: copy the Project URL and the `anon` / publishable key into `config.js`. Also fill in phone, address and hours there.
7. **Deploy**: import this GitHub repo on [Vercel](https://vercel.com/new) or [Netlify](https://app.netlify.com/start) (framework: *Other*, no build command, output directory: root). The admin page is then at `https://your-site/admin`.

The anon key is meant to be public. Security comes from the database rules in `schema.sql`:
customers can only read the menu and place orders through `place_order()` (prices are recalculated on the server, so nobody can change them from the browser). Only users in the `admins` table can see orders or edit the menu.

## Admin dashboard

- **Orders**: new orders appear live with a sound. Move each one through *Start preparing → Mark ready → Picked up & paid*. You can also mark paid/unpaid, cancel, reopen and search.
- **Stats**: today's paid sales, orders today, active orders, money still to collect, and 90-day sales.
- **Sales**: hourly (today) or daily (7/30/90 days) chart, best sellers, order list and CSV download. Sales only count orders marked **paid**.
- **Menu**: change prices, mark dishes sold out, add or delete dishes, and upload photos (stored in Supabase Storage). Changes show on the site right away.

## Customer flow

1. Open the menu book, flip pages (swipe on mobile), or use the full menu list.
2. Add to order → enter name + phone → **Place order**.
3. Get an order number with a live tracker (Received → Preparing → Ready → Picked up).
4. Pay at the counter.

Dishes without a photo get an illustrated bowl. Upload real photos from `/admin → Menu → Edit` (transparent PNGs look best floating above the book).

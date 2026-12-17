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

## Upgrading an existing database

If the site is already live, run these once in **SQL Editor → New query** (each is safe to run twice):

- `supabase/add-fried-rice-noodles.sql`: adds the Fried Rice and Noodles dishes.
- `supabase/add-pickup-and-history.sql`: adds pickup times and the "My orders" lookup.
- `supabase/add-ghop-ghop-points.sql`: adds Ghop Ghop points (run it after the pickup file). Orders already marked paid get their points straight away.

**Run these before deploying the new code**, or orders will fail.

## Settings in `config.js`

- `WHATSAPP`: the number that receives order messages, with country code (e.g. `919876543210`). Empty = use `PHONE`; both empty = no WhatsApp button.
- `OPEN_TIME` / `CLOSE_TIME`: 24-hour times (e.g. `"12:00"`, `"23:00"`) that limit the pickup slots. Empty = slots for the next 4 hours.
- `SLOT_MINUTES` (default 15) and `PREP_MINUTES` (default 20): gap between slots and the earliest pickup.

## Customer flow

1. Open the menu book, flip pages (swipe on mobile), or use the full menu list.
2. Add to order → enter name + phone → pick a **pickup time** (or "as soon as possible") → **Place order**.
3. Get an order number with a live tracker (Received → Preparing → Ready → Picked up), and a **Send order on WhatsApp** button that opens WhatsApp with the order summary ready to send.
4. Pay at the counter.
5. Next time, **My orders** (top right) lists past orders on that phone with a one-tap **Reorder**. From another phone, customers enter their phone number plus one of their order numbers (the order number stops strangers from looking up someone else's orders by phone).

## Ghop Ghop points

10% of every **paid** bill (the amount actually paid, after points) becomes points: 1 point = ₹1 off a later order. Points unlock on the 3rd day in India time, so an order on 18 Dec gives points usable from 20 Dec. Points are tied to the phone number. To use them, the customer's browser proves the number is theirs with one of its order numbers (remembered automatically on the phone they ordered from). Marking an order unpaid or cancelled removes the points it earned; cancelling an order that used points gives them back. The server re-checks the balance on every order, so points can't be faked from the browser.

On `/admin`, each order shows its pickup time (amber when due within 15 minutes, red when due or late), and active orders are sorted by pickup time.

Dishes without a photo get an illustrated bowl. Upload real photos from `/admin → Menu → Edit` (transparent PNGs look best floating above the book).

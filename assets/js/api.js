// Data layer shared by the customer site and /admin.
// Uses Supabase when config.js has keys, otherwise a localStorage demo backend.
(function () {
  const cfg = window.DAWAT_CONFIG || {};
  const live = !!(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY && window.supabase);

  const SEED = [
    ["Biryanis", "Dum pukht royalty", '"Billionaire" Chicken Dum Biryani', "Arban kharban taste, next level anthe!", "Long-grain basmati and tender chicken, sealed and slow-cooked on dum.", 199, "assets/dum-biryani.png", false],
    ["Biryanis", "Dum pukht royalty", '"Ghop Ghop" Chicken Fry Biryani', "Tad-ban tad-ban spice!", "Fragrant biryani rice topped with crispy, spicy fried chicken.", 199, "assets/fry-biryani.png", false],
    ["Chicken Starters", "Bhai's Favorites", "Chilli Chicken", "Notlo veste blast!", "Crispy chicken tossed with green chilli, garlic and soy.", 199, null, false],
    ["Chicken Starters", "Bhai's Favorites", "Chicken Pakodi", "Crunchy kabab!", "Bite-sized chicken fritters, fried golden and crunchy.", 199, null, false],
    ["Chicken Starters", "Bhai's Favorites", "Chicken Lollipop (4 pcs)", "Billionaire level crunch!", "Four frenched wings, marinated and fried to a deep red crunch.", 199, null, false],
    ["Chicken Starters", "Bhai's Favorites", "Dawat SPL", "Special damaka!", "The house special chicken starter. Ask Bhai what's inside.", 199, null, false],
    ["Prawn Starters", "Samundrapu maja", "Chilli Prawns", "Crazy taste!", "Juicy prawns tossed in a fiery chilli-garlic sauce.", 270, null, false],
    ["Fish Starters", "Samundrapu spice", "Apollo Fish", "Notlo karigipoddi!", "Hyderabadi-style boneless fish in a tangy, spicy coating.", 250, null, false],
    ["Veg Starters", "Side players", "Crispy Corn", "Karakaralade maja!", "Golden fried sweet corn tossed with pepper and spices.", 139, null, true],
    ["Veg Starters", "Side players", "Paneer 65", "Rich and tasty!", "Soft paneer cubes in a spicy, crispy 65-style masala.", 199, null, true],
    ["Fried Rice", "Massa tawa specials", "Veg Fried Rice", "Tawa mass masala, full kick-u!", "Wok-tossed rice with fresh vegetables and Indo-Chinese masala.", 180, null, true],
    ["Fried Rice", "Massa tawa specials", "Egg Fried Rice", "Double anda, ghop ghop rice!", "Fried rice scrambled with double egg, spring onion and pepper.", 200, null, false],
    ["Fried Rice", "Massa tawa specials", "Chicken Fried Rice", "Mukka mukka ki majaa anthe!", "Smoky tawa rice loaded with spicy chicken pieces and egg.", 230, null, false],
    ["Noodles", "Fast & spicy", "Veg Noodles", "Veggie twist, next level vibe!", "Hakka noodles tossed with crunchy vegetables and soy-chilli sauce.", 80, null, true],
    ["Noodles", "Fast & spicy", "Egg Noodles", "Anda power, double dhamaka!", "Street-style noodles tossed with scrambled egg and spices.", 100, null, false],
    ["Noodles", "Fast & spicy", "Chicken Noodles", "Spicy chicken strings, mass blast!", "Hakka noodles with chicken strips in a fiery wok sauce.", 120, null, false],
  ].map((r, i) => ({
    id: "demo-" + (i + 1), category: r[0], subtitle: r[1], name: r[2], tagline: r[3],
    description: r[4], price: r[5], image_url: r[6], is_veg: r[7], available: true, sort_order: i + 1,
  }));

  // ---------- small storage helpers (demo) ----------
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  };
  let bc = null; try { bc = new BroadcastChannel("dawat-demo"); } catch {}
  const demoMenu = () => { let m = store.get("dawat_menu"); if (!m) { m = SEED; store.set("dawat_menu", m); } return m; };
  const demoOrders = () => store.get("dawat_orders", []);
  const pk = p => String(p || "").replace(/\D/g, "").slice(-10);
  const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  // Demo version of the Ghop Ghop points rules in schema.sql
  function demoPoints(key) {
    const today = ymd(new Date()); let avail = 0, pending = 0, next = null;
    demoOrders().filter(o => pk(o.customer_phone) === key && o.status !== "cancelled").forEach(o => {
      avail -= o.points_used || 0;
      const earn = o.paid ? Math.floor(o.total * 0.1) : 0; if (!earn) return;
      const d = new Date(o.created_at); d.setDate(d.getDate() + 2); const ds = ymd(d);
      if (ds <= today) avail += earn; else { pending += earn; if (!next || ds < next) next = ds; }
    });
    return { available: Math.max(0, avail), pending, next_available: next };
  }
  const demoOwns = (key, no) => demoOrders().some(o => pk(o.customer_phone) === key && o.order_no === +no);
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random());

  let sb = null;
  if (live) sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);

  const api = {
    live,

    async getMenu() {
      if (!live) return demoMenu().slice().sort((a, b) => a.sort_order - b.sort_order);
      const { data, error } = await sb.from("menu_items").select("*").order("sort_order");
      if (error) throw error; return data;
    },

    async placeOrder({ name, phone, note, items, pickupAt, usePoints, verifyNo }) {
      if (!live) {
        const menu = demoMenu();
        const lines = items.map(i => { const m = menu.find(x => x.id === i.id && x.available); return m && { id: m.id, name: m.name, price: m.price, qty: Math.min(Math.max(i.qty | 0, 1), 20) }; }).filter(Boolean);
        if (!lines.length) throw new Error("Items are not available");
        const sum = lines.reduce((s, l) => s + l.price * l.qty, 0);
        let used = 0;
        if (usePoints > 0) {
          if (!demoOwns(pk(phone), verifyNo)) throw new Error("Could not confirm your Ghop Ghop points. Please check your phone number.");
          used = Math.min(usePoints, demoPoints(pk(phone)).available, sum);
        }
        const orders = demoOrders();
        const no = (orders.reduce((mx, o) => Math.max(mx, o.order_no), 1000)) + 1;
        const o = { id: uid(), order_no: no, customer_name: name, customer_phone: phone, note: note || null, items: lines, pickup_at: pickupAt || null,
          total: sum - used, points_used: used, status: "new", paid: false,
          created_at: new Date().toISOString(), updated_at: new Date().toISOString() };
        orders.push(o); store.set("dawat_orders", orders); bc && bc.postMessage({ type: "INSERT", order: o });
        return { order_id: o.id, order_no: o.order_no, total: o.total, points_used: used };
      }
      const { data, error } = await sb.rpc("place_order", { p_name: name, p_phone: phone, p_note: note || "", p_items: items, p_pickup_at: pickupAt || null,
        p_use_points: usePoints || 0, p_verify_order_no: usePoints ? +verifyNo : null });
      if (error) throw error; return data[0];
    },

    async getOrderStatus(id) {
      if (!live) { const o = demoOrders().find(x => x.id === id); return o ? { order_no: o.order_no, status: o.status, total: o.total } : null; }
      const { data, error } = await sb.rpc("get_order_status", { p_order_id: id });
      if (error) throw error; return data[0] || null;
    },

    // Past orders for a phone number; one of its order numbers proves it's theirs.
    async getOrderHistory(phone, orderNo) {
      const key = String(phone || "").replace(/\D/g, "").slice(-10);
      if (key.length < 10 || !orderNo) return [];
      if (!live) {
        const mine = demoOrders().filter(o => String(o.customer_phone).replace(/\D/g, "").slice(-10) === key);
        if (!mine.some(o => o.order_no === +orderNo)) return [];
        return mine.sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 10)
          .map(o => ({ order_no: o.order_no, created_at: o.created_at, items: o.items, total: o.total, status: o.status }));
      }
      const { data, error } = await sb.rpc("get_order_history", { p_phone: phone, p_order_no: +orderNo });
      if (error) throw error; return data || [];
    },

    // Ghop Ghop points for a phone; returns null if the order number doesn't belong to it.
    async getPoints(phone, orderNo) {
      const key = pk(phone); if (key.length < 10 || !orderNo) return null;
      if (!live) return demoOwns(key, orderNo) ? demoPoints(key) : null;
      const { data, error } = await sb.rpc("get_points", { p_phone: phone, p_order_no: +orderNo });
      if (error) throw error; return data && data[0] ? data[0] : null;
    },

    // ---------- admin ----------
    async session() {
      if (!live) return store.get("dawat_demo_admin", false) ? { user: { email: "demo@admin" } } : null;
      const { data } = await sb.auth.getSession(); return data.session;
    },
    async signIn(email, password) {
      if (!live) { store.set("dawat_demo_admin", true); return; }
      const { error } = await sb.auth.signInWithPassword({ email, password }); if (error) throw error;
      const { data: ok } = await sb.rpc("is_admin");
      if (!ok) { await sb.auth.signOut(); throw new Error("This account is not an admin."); }
    },
    async signOut() { if (!live) return store.set("dawat_demo_admin", false); await sb.auth.signOut(); },

    async listOrders(sinceISO) {
      if (!live) return demoOrders().filter(o => o.created_at >= sinceISO).sort((a, b) => b.created_at.localeCompare(a.created_at));
      const { data, error } = await sb.from("orders").select("*").gte("created_at", sinceISO).order("created_at", { ascending: false }).limit(2000);
      if (error) throw error; return data;
    },
    async updateOrder(id, patch) {
      if (!live) {
        const orders = demoOrders(); const o = orders.find(x => x.id === id); if (!o) return;
        Object.assign(o, patch, { updated_at: new Date().toISOString() }); store.set("dawat_orders", orders);
        bc && bc.postMessage({ type: "UPDATE", order: o }); return o;
      }
      const { data, error } = await sb.from("orders").update(patch).eq("id", id).select().single();
      if (error) throw error; return data;
    },
    subscribeOrders(cb) {
      if (!live) {
        const h = e => cb(e.data.type, e.data.order); bc && bc.addEventListener("message", h);
        const s = e => { if (e.key === "dawat_orders") cb("RELOAD"); }; window.addEventListener("storage", s);
        return () => { bc && bc.removeEventListener("message", h); window.removeEventListener("storage", s); };
      }
      const ch = sb.channel("orders-live")
        .on("postgres_changes", { event: "*", schema: "public", table: "orders" }, p => cb(p.eventType, p.new))
        .subscribe();
      return () => sb.removeChannel(ch);
    },

    async saveMenuItem(item) {
      if (!live) {
        const menu = demoMenu();
        if (item.id) { const m = menu.find(x => x.id === item.id); Object.assign(m, item); }
        else menu.push({ ...item, id: uid(), sort_order: item.sort_order ?? menu.length + 1 });
        store.set("dawat_menu", menu); return;
      }
      const { id, created_at, ...rest } = item;
      const q = id ? sb.from("menu_items").update(rest).eq("id", id) : sb.from("menu_items").insert(rest);
      const { error } = await q; if (error) throw error;
    },
    async deleteMenuItem(id) {
      if (!live) { store.set("dawat_menu", demoMenu().filter(x => x.id !== id)); return; }
      const { error } = await sb.from("menu_items").delete().eq("id", id); if (error) throw error;
    },
    async uploadPhoto(file) {
      if (!live) return await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(file); });
      const path = Date.now() + "-" + file.name.replace(/[^a-z0-9.]/gi, "_").toLowerCase();
      const { error } = await sb.storage.from("dish-photos").upload(path, file, { upsert: false, contentType: file.type });
      if (error) throw error;
      return sb.storage.from("dish-photos").getPublicUrl(path).data.publicUrl;
    },
  };

  // Resolve image paths stored as "assets/…" relative to the site root.
  api.img = (url, root) => (!url ? null : /^(https?:|data:|\/)/.test(url) ? url : (root || "") + url);
  window.DawatAPI = api;
})();

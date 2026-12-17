(function () {
  const api = window.DawatAPI;
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const rs = n => "₹" + Math.round(Number(n) || 0).toLocaleString("en-IN");
  const ROOT = "../";
  const ACTIVE = ["new", "preparing", "ready"];

  let orders = [], menu = [], filter = "active", range = 1, query = "", unsub = null;
  let sound = localStorage.getItem("dawat_sound") !== "off";
  const freshIds = new Set();

  const dayStart = (offsetDays = 0) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - offsetDays); return d; };
  const isToday = o => new Date(o.created_at) >= dayStart(0);
  const counts = o => o.status !== "cancelled";
  const ago = iso => { const m = Math.floor((Date.now() - new Date(iso)) / 60000); return m < 1 ? "just now" : m < 60 ? m + " min ago" : m < 1440 ? Math.floor(m / 60) + " h " + (m % 60) + " min ago" : new Date(iso).toLocaleDateString("en-IN"); };
  const hhmm = iso => new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
  // When the customer wants it: chosen pickup time, or ~20 min after ordering for "as soon as possible".
  const dueAt = o => o.pickup_at ? new Date(o.pickup_at) : new Date(new Date(o.created_at).getTime() + 20 * 60e3);
  function pickupTag(o) {
    if (o.status === "completed" || o.status === "cancelled") return o.pickup_at ? `<div class="o-pick">🕒 Pickup was ${hhmm(o.pickup_at)}</div>` : "";
    const mins = Math.round((dueAt(o) - Date.now()) / 60000);
    const when = o.pickup_at ? `Pickup ${new Date(o.pickup_at).toDateString() === new Date().toDateString() ? "" : new Date(o.pickup_at).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) + ", "}${hhmm(o.pickup_at)}` : "As soon as possible";
    const cls = mins <= 0 ? "late" : mins <= 15 ? "soon" : "";
    const rel = mins <= 0 ? (o.pickup_at ? "due now" : "") : mins < 60 ? `in ${mins} min` : "";
    return `<div class="o-pick ${cls}">🕒 ${when}${rel ? ` <span>· ${rel}</span>` : ""}</div>`;
  }
  function toast(msg, bad) { const t = $("#toast"); t.textContent = msg; t.className = "toast on" + (bad ? " bad" : ""); clearTimeout(t._h); t._h = setTimeout(() => t.className = "toast", 2200); }

  // ---------- auth ----------
  async function boot() {
    if (!api.live) $("#demoNote").hidden = false;
    const s = await api.session();
    if (s) return start(s);
    $("#login").hidden = false;
  }
  $("#loginForm").addEventListener("submit", async e => {
    e.preventDefault(); const fd = new FormData(e.target);
    $("#loginBtn").disabled = true; $("#loginErr").textContent = "";
    try { await api.signIn(fd.get("email"), fd.get("password")); $("#login").hidden = true; start(await api.session()); }
    catch (ex) { $("#loginErr").textContent = ex.message || "Could not sign in"; }
    $("#loginBtn").disabled = false;
  });
  $("#logout").onclick = async () => { unsub && unsub(); await api.signOut(); location.reload(); };

  async function start(session) {
    $("#app").hidden = false;
    $("#who").textContent = (session?.user?.email || "") + (api.live ? "" : " · demo mode");
    $("#soundBtn").classList.toggle("off", !sound);
    await Promise.all([loadOrders(), loadMenu()]);
    unsub = api.subscribeOrders(onChange);
    $("#live").classList.add("on");
    setInterval(renderOrders, 30000);
    if (api.live) setInterval(loadOrders, 60000); // safety net if realtime drops
  }

  async function loadOrders() {
    try { orders = await api.listOrders(dayStart(89).toISOString()); renderAll(); }
    catch (e) { toast("Could not load orders: " + e.message, true); }
  }
  async function loadMenu() { menu = await api.getMenu(); renderMenu(); }

  function onChange(type, o) {
    if (type === "RELOAD") return loadOrders();
    if (!o || !o.id) return;
    const i = orders.findIndex(x => x.id === o.id);
    if (type === "INSERT" && i < 0) { orders.unshift(o); freshIds.add(o.id); ding(); flashTitle(o.order_no); toast(`New order #${o.order_no} · ${rs(o.total)}`); }
    else if (type === "UPDATE" && i >= 0) orders[i] = o;
    else if (type === "UPDATE") orders.unshift(o);
    else if (type === "DELETE") orders = orders.filter(x => x.id !== (o.id));
    renderAll();
  }

  // ---------- sound + title ----------
  let actx = null;
  document.addEventListener("click", () => { if (!actx) try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch {} }, { once: true });
  function ding() {
    if (!sound || !actx) return;
    [880, 1175, 1568].forEach((f, i) => { const o = actx.createOscillator(), g = actx.createGain(); o.frequency.value = f; o.type = "sine";
      const t = actx.currentTime + i * 0.16; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.3, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
      o.connect(g).connect(actx.destination); o.start(t); o.stop(t + 0.4); });
  }
  let titleH = null; const baseTitle = document.title;
  function flashTitle(no) { clearInterval(titleH); let on = false; titleH = setInterval(() => { document.title = (on = !on) ? `🔔 New order #${no}` : baseTitle; }, 900); }
  window.addEventListener("focus", () => { clearInterval(titleH); document.title = baseTitle; });
  $("#soundBtn").onclick = () => { sound = !sound; localStorage.setItem("dawat_sound", sound ? "on" : "off"); $("#soundBtn").classList.toggle("off", !sound); toast(sound ? "Sound on" : "Sound off"); if (sound) ding(); };

  // ---------- rendering ----------
  function renderAll() { renderStats(); renderOrders(); renderSales(); }

  function renderStats() {
    const today = orders.filter(o => isToday(o) && counts(o));
    const sales = today.filter(o => o.paid).reduce((s, o) => s + o.total, 0);
    const active = orders.filter(o => ACTIVE.includes(o.status));
    const toCollect = orders.filter(o => counts(o) && !o.paid && ACTIVE.includes(o.status)).reduce((s, o) => s + o.total, 0);
    const paidCount = today.filter(o => o.paid).length;
    const allSales = orders.filter(o => counts(o) && o.paid).reduce((s, o) => s + o.total, 0);
    $("#stats").innerHTML = [
      ["Today's sales (paid)", rs(sales), `${paidCount} paid order${paidCount === 1 ? "" : "s"}`, "g"],
      ["Orders today", today.length, `${today.filter(o => o.status === "completed").length} picked up`],
      ["Active now", active.length, `${active.filter(o => o.status === "new").length} new · ${active.filter(o => o.status === "ready").length} ready`],
      ["To collect at counter", rs(toCollect), "unpaid active orders"],
      ["Last 90 days sales", rs(allSales), `avg ${rs(paidCount ? sales / paidCount : 0)} today`],
    ].map(([k, v, s, c]) => `<div class="stat"><div class="k">${k}</div><div class="v ${c || ""}">${v}</div><div class="s">${s}</div></div>`).join("");
    const b = $("#activeBadge"); b.textContent = active.length; b.classList.toggle("z", !active.filter(o => o.status === "new").length);
  }

  function orderCard(o) {
    const acts = [];
    if (o.status === "new") acts.push(`<button class="btn amber sm" data-st="preparing" data-id="${o.id}">Start preparing</button>`);
    if (o.status === "preparing") acts.push(`<button class="btn blue sm" data-st="ready" data-id="${o.id}">Mark ready</button>`);
    if (o.status === "ready") acts.push(`<button class="btn green sm" data-st="completed" data-paid="1" data-id="${o.id}">Picked up &amp; paid</button>`);
    if (o.status !== "cancelled") acts.push(`<button class="btn ghost sm" data-pay="${o.paid ? 0 : 1}" data-id="${o.id}">${o.paid ? "Mark unpaid" : "Mark paid"}</button>`);
    if (ACTIVE.includes(o.status)) acts.push(`<button class="btn danger sm" data-st="cancelled" data-id="${o.id}" style="flex:0">Cancel</button>`);
    if (o.status === "completed" || o.status === "cancelled") acts.push(`<button class="btn ghost sm" data-st="ready" data-id="${o.id}" style="flex:0">Reopen</button>`);
    return `<article class="order ${freshIds.has(o.id) ? "fresh" : ""}">
      <div class="o-head"><div><div class="o-no">#${o.order_no}</div><span class="st ${o.status}">${o.status === "completed" ? "picked up" : o.status}</span></div>
        <div class="o-time">${hhmm(o.created_at)}<br>${ago(o.created_at)}</div></div>
      <div class="o-body">
        <div class="o-cust"><b>${esc(o.customer_name)}</b><a href="tel:${esc(o.customer_phone)}">📞 ${esc(o.customer_phone)}</a></div>
        ${pickupTag(o)}
        <ul class="o-items">${(o.items || []).map(i => `<li><span><b>${i.qty}×</b>${esc(i.name)}</span><span>${rs(i.price * i.qty)}</span></li>`).join("")}</ul>
        ${o.points_used ? `<div class="o-pts"><span>🪙 Ghop Ghop points used</span><span>−${rs(o.points_used)}</span></div>` : ""}
        ${o.note ? `<div class="o-note">📝 ${esc(o.note)}</div>` : ""}
        <div class="o-total"><span>${rs(o.total)}</span><span class="paid ${o.paid ? "y" : "n"}">${o.paid ? "PAID" : "NOT PAID"}</span></div>
      </div>
      <div class="o-act">${acts.join("")}</div></article>`;
  }

  function renderOrders() {
    let list = orders.slice();
    if (filter === "active") list = list.filter(o => ACTIVE.includes(o.status)).sort((a, b) => dueAt(a) - dueAt(b));
    else if (filter === "all") list = list.filter(isToday);
    else list = list.filter(o => o.status === filter && isToday(o));
    if (query) { const q = query.toLowerCase().replace(/^#/, ""); list = list.filter(o => String(o.order_no).includes(q) || o.customer_name.toLowerCase().includes(q) || o.customer_phone.includes(q)); }
    $("#board").innerHTML = list.length ? list.map(orderCard).join("") :
      `<div class="empty"><img src="${ROOT}assets/lion.png" alt="">${filter === "active" ? "No active orders. New orders will pop up here with a sound." : "Nothing here yet today."}</div>`;
    setTimeout(() => freshIds.clear(), 2500);
  }

  $("#board").addEventListener("click", async e => {
    const b = e.target.closest("button[data-id]"); if (!b) return;
    const patch = {};
    if (b.dataset.st) patch.status = b.dataset.st;
    if (b.dataset.paid) patch.paid = true;
    if (b.dataset.pay) patch.paid = b.dataset.pay === "1";
    if (patch.status === "cancelled" && !confirm("Cancel this order?")) return;
    b.disabled = true;
    try { const o = await api.updateOrder(b.dataset.id, patch); if (o) { const i = orders.findIndex(x => x.id === o.id); if (i >= 0) orders[i] = o; } renderAll(); }
    catch (ex) { toast("Update failed: " + ex.message, true); b.disabled = false; }
  });

  // ---------- sales ----------
  function periodOrders() { const since = dayStart(range - 1); return orders.filter(o => new Date(o.created_at) >= since && counts(o) && o.paid); }
  function renderSales() {
    const list = periodOrders();
    // chart
    const days = [];
    for (let i = range - 1; i >= 0; i--) { const d = dayStart(i); days.push({ d, t: 0, n: 0 }); }
    if (range === 1) { // hourly for today
      const hrs = Array.from({ length: 24 }, (_, h) => ({ h, t: 0 }));
      list.forEach(o => hrs[new Date(o.created_at).getHours()].t += o.total);
      const used = hrs.filter(h => h.t > 0); const lo = used.length ? Math.min(...used.map(h => h.h), 11) : 11, hi = used.length ? Math.max(...used.map(h => h.h), 22) : 22;
      const shown = hrs.slice(lo, hi + 1); const mx = Math.max(1, ...shown.map(h => h.t));
      $("#chart").innerHTML = shown.map(h => `<div class="col"><div class="b" style="height:${(h.t / mx) * 85}%">${h.t ? `<span>${rs(h.t)}</span>` : ""}</div><div class="d">${(h.h % 12) || 12}${h.h < 12 ? "a" : "p"}</div></div>`).join("");
    } else {
      list.forEach(o => { const t = new Date(o.created_at); t.setHours(0, 0, 0, 0); const b = days.find(x => +x.d === +t); if (b) { b.t += o.total; b.n++; } });
      const mx = Math.max(1, ...days.map(x => x.t));
      const showVal = range <= 30;
      $("#chart").innerHTML = days.map(x => `<div class="col"><div class="b" style="height:${(x.t / mx) * 85}%">${x.t && showVal && range <= 7 ? `<span>${rs(x.t)}</span>` : ""}</div><div class="d">${range <= 7 ? x.d.toLocaleDateString("en-IN", { weekday: "short" }) : x.d.getDate()}</div></div>`).join("");
    }
    // top items
    const agg = {};
    list.forEach(o => (o.items || []).forEach(i => { const a = agg[i.name] ||= { q: 0, r: 0 }; a.q += i.qty; a.r += i.qty * i.price; }));
    const top = Object.entries(agg).sort((a, b) => b[1].q - a[1].q);
    const mq = top[0]?.[1].q || 1;
    $("#top").innerHTML = top.length ? top.slice(0, 8).map(([n, a], i) => `<div class="top-row"><span class="r">${i + 1}</span><span>${esc(n)}</span><span class="muted">${a.q} sold</span><b>${rs(a.r)}</b><div class="bar2"><i style="width:${(a.q / mq) * 100}%"></i></div></div>`).join("") : `<p class="muted">No paid orders in this period yet.</p>`;
    // table
    const total = list.reduce((s, o) => s + o.total, 0);
    $("#salesTbl").innerHTML = `<thead><tr><th>Order</th><th>Date &amp; time</th><th>Customer</th><th>Phone</th><th>Items</th><th class="num">Amount</th></tr></thead><tbody>` +
      list.map(o => `<tr><td>#${o.order_no}</td><td>${new Date(o.created_at).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "numeric", minute: "2-digit" })}</td><td>${esc(o.customer_name)}</td><td>${esc(o.customer_phone)}</td><td>${(o.items || []).reduce((s, i) => s + i.qty, 0)}</td><td class="num">${rs(o.total)}</td></tr>`).join("") +
      `</tbody><tfoot><tr><th colspan="5">Total · ${list.length} paid orders · avg ${rs(list.length ? total / list.length : 0)}</th><th class="num">${rs(total)}</th></tr></tfoot>`;
  }
  $("#csv").onclick = () => {
    const rows = [["Order", "Date", "Time", "Pickup", "Customer", "Phone", "Items", "Points used", "Amount paid", "Status"]];
    periodOrders().forEach(o => { const d = new Date(o.created_at); rows.push([o.order_no, d.toLocaleDateString("en-IN"), d.toLocaleTimeString("en-IN"), o.pickup_at ? hhmm(o.pickup_at) : "ASAP", o.customer_name, o.customer_phone, (o.items || []).map(i => `${i.qty}x ${i.name}`).join("; "), o.points_used || 0, o.total, o.status]); });
    const csv = rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" })); a.download = `dawat-sales-${range}d.csv`; a.click();
  };

  // ---------- menu ----------
  const art = it => it.image_url ? `<img src="${esc(api.img(it.image_url, ROOT))}" alt="">` : window.dishArt(it.name, { steam: false });
  function renderMenu() {
    let lastCat = null;
    $("#menuList").innerHTML = menu.map(it => {
      const sep = it.category !== lastCat ? `<div class="cat-sep">${esc(lastCat = it.category)}</div>` : "";
      return sep + `<div class="mi ${it.available ? "" : "off"}">
        <div class="th">${art(it)}</div>
        <div class="nm"><b>${esc(it.name)}</b><small>${it.is_veg ? "🟢 Veg" : "🔴 Non-veg"} · ${esc(it.tagline || "")}</small></div>
        <label class="pr">₹<input type="number" min="0" value="${it.price}" data-price="${esc(it.id)}" aria-label="Price"></label>
        <label class="sw"><input type="checkbox" ${it.available ? "checked" : ""} data-avail="${esc(it.id)}"> ${it.available ? "Available" : "Sold out"}</label>
        <button class="btn ghost sm ed" data-edit="${esc(it.id)}">Edit</button></div>`;
    }).join("");
    $("#catList").innerHTML = [...new Set(menu.map(m => m.category))].map(c => `<option value="${esc(c)}">`).join("");
  }
  $("#menuList").addEventListener("change", async e => {
    const t = e.target;
    const id = t.dataset.price || t.dataset.avail; if (!id) return;
    const it = menu.find(m => m.id === id);
    const patch = t.dataset.price ? { price: Math.max(0, parseInt(t.value) || 0) } : { available: t.checked };
    try { await api.saveMenuItem({ id, ...patch }); Object.assign(it, patch); renderMenu(); toast(t.dataset.price ? `Price updated: ${it.name}` : `${it.name} is now ${it.available ? "available" : "sold out"}`); }
    catch (ex) { toast("Save failed: " + ex.message, true); renderMenu(); }
  });

  let editing = null, pendingImg; // pendingImg: undefined = unchanged, null = remove, string = new url
  const dlg = $("#editor"), form = $("#itemForm");
  function openEditor(it) {
    editing = it || null; pendingImg = undefined;
    $("#edTitle").textContent = it ? "Edit dish" : "Add a dish"; $("#edErr").textContent = ""; $("#edDelete").hidden = !it; $("#edFile").value = "";
    const v = it || { name: "", category: menu.at(-1)?.category || "", subtitle: "", price: 199, sort_order: (menu.at(-1)?.sort_order || 0) + 1, tagline: "", description: "", is_veg: false, available: true };
    ["name", "category", "subtitle", "price", "sort_order", "tagline", "description"].forEach(k => form.elements[k].value = v[k] ?? "");
    form.elements.is_veg.checked = !!v.is_veg; form.elements.available.checked = v.available !== false;
    $("#edPrev").innerHTML = v.name ? art(v) : "";
    dlg.showModal();
  }
  $("#menuList").addEventListener("click", e => { const b = e.target.closest("[data-edit]"); if (b) openEditor(menu.find(m => m.id === b.dataset.edit)); });
  $("#addItem").onclick = () => openEditor(null);
  $("#edCancel").onclick = () => dlg.close();
  $("#edClear").onclick = () => { pendingImg = null; $("#edPrev").innerHTML = window.dishArt(form.elements.name.value || "dish", { steam: false }); };
  $("#edFile").onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    if (f.size > 4 * 1024 * 1024) { $("#edErr").textContent = "Please use an image under 4 MB."; return; }
    $("#edSave").disabled = true; $("#edErr").textContent = "Uploading photo…";
    try { pendingImg = await api.uploadPhoto(f); $("#edPrev").innerHTML = `<img src="${esc(pendingImg)}" alt="">`; $("#edErr").textContent = ""; }
    catch (ex) { $("#edErr").textContent = "Upload failed: " + ex.message; }
    $("#edSave").disabled = false;
  };
  form.addEventListener("submit", async e => {
    e.preventDefault();
    const f = form.elements;
    const item = { name: f.name.value.trim(), category: f.category.value.trim(), subtitle: f.subtitle.value.trim() || null, price: Math.max(0, parseInt(f.price.value) || 0),
      sort_order: parseInt(f.sort_order.value) || 0, tagline: f.tagline.value.trim() || null, description: f.description.value.trim() || null, is_veg: f.is_veg.checked, available: f.available.checked };
    if (!item.name || !item.category) { $("#edErr").textContent = "Name and category are required."; return; }
    if (pendingImg !== undefined) item.image_url = pendingImg;
    if (editing) item.id = editing.id;
    $("#edSave").disabled = true;
    try { await api.saveMenuItem(item); dlg.close(); await loadMenu(); toast(editing ? "Dish updated" : "Dish added"); }
    catch (ex) { $("#edErr").textContent = "Save failed: " + ex.message; }
    $("#edSave").disabled = false;
  });
  $("#edDelete").onclick = async () => {
    if (!editing || !confirm(`Delete "${editing.name}" from the menu? Past orders keep their record.`)) return;
    try { await api.deleteMenuItem(editing.id); dlg.close(); await loadMenu(); toast("Dish deleted"); } catch (ex) { $("#edErr").textContent = "Delete failed: " + ex.message; }
  };

  // ---------- tabs & filters ----------
  $("#tabs").addEventListener("click", e => { const b = e.target.closest("[data-tab]"); if (!b) return; $$("#tabs button").forEach(x => x.classList.toggle("on", x === b)); $$(".tab").forEach(t => t.hidden = t.id !== "tab-" + b.dataset.tab); });
  $("#orderFilter").addEventListener("click", e => { const b = e.target.closest("[data-f]"); if (!b) return; filter = b.dataset.f; $$("#orderFilter button").forEach(x => x.classList.toggle("on", x === b)); renderOrders(); });
  $("#range").addEventListener("click", e => { const b = e.target.closest("[data-r]"); if (!b) return; range = +b.dataset.r; $$("#range button").forEach(x => x.classList.toggle("on", x === b)); renderSales(); });
  $("#orderSearch").addEventListener("input", e => { query = e.target.value.trim(); renderOrders(); });

  boot();
})();

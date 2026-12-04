(function () {
  const api = window.DawatAPI;
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const rs = n => "₹" + Number(n).toLocaleString("en-IN");
  const pad = n => String(n).padStart(2, "0");
  const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
  const isMobile = () => matchMedia("(max-width:760px)").matches;

  let menu = [], idx = 0, busy = false, opened = false;
  let cart = store.get("dawat_cart", {});
  const qtyPick = {};

  if (!api.live) $("#demoBanner").hidden = false;
  $("#yr").textContent = new Date().getFullYear();
  const c = window.DAWAT_CONFIG || {};
  $("#visitInfo").innerHTML = [c.ADDRESS && "📍 " + esc(c.ADDRESS), c.HOURS && "🕒 " + esc(c.HOURS), c.PHONE && "📞 " + esc(c.PHONE)].filter(Boolean).join("<br>");

  // ---------- rendering ----------
  const art = (it, steam) => it.image_url ? `<img src="${esc(api.img(it.image_url))}" alt="${esc(it.name)}">` : window.dishArt(it.name, { steam });
  const corners = `<i class="corner tl"></i><i class="corner tr"></i><i class="corner bl"></i><i class="corner br"></i>`;
  function catIndex(it) { const same = menu.filter(m => m.category === it.category); return pad(same.indexOf(it) + 1); }

  function leftHTML(it, i) {
    return `${corners}<div class="pg">
      <div class="kicker">${esc(it.category)} · ${catIndex(it)}</div>
      <div class="dname">${esc(it.name)}</div>
      <div class="price">${rs(it.price)}</div>
      <div class="tag">${esc(it.tagline || "")}</div></div>
      <span class="pageno">${pad(i * 2 + 1)}</span>`;
  }
  function addRow(it) {
    if (!it.available) return `<div class="sold">SOLD OUT TODAY</div>`;
    const q = qtyPick[it.id] || 1;
    return `<div class="add-row"><span class="stepper"><button data-q="-1" aria-label="Less">−</button><span>${q}</span><button data-q="1" aria-label="More">+</button></span>
      <button class="add" data-add="${esc(it.id)}">ADD · ${rs(it.price * q)}</button></div>`;
  }
  function rightHTML(it, i) {
    return `${corners}<div class="pg">
      <div class="desc">${esc(it.description || it.tagline || "")}</div>
      <div class="rule"></div>
      <div class="mark ${it.is_veg ? "v" : ""}"><i></i>${it.is_veg ? "VEG" : "NON-VEG"} · ${esc((it.subtitle || "").toUpperCase())}</div>
      ${addRow(it)}</div>
      <span class="pageno">${pad(i * 2 + 2)}</span>`;
  }
  function singleHTML(it, i) {
    return `${corners}<div class="pg">
      <div class="kicker">${esc(it.category)} · ${catIndex(it)}</div>
      <div class="dname">${esc(it.name)}</div>
      <div class="tag">${esc(it.tagline || "")}</div>
      <div class="price">${rs(it.price)}</div>
      <div class="rule"></div>
      <div class="desc">${esc(it.description || "")}</div>
      <div class="mark ${it.is_veg ? "v" : ""}"><i></i>${it.is_veg ? "VEG" : "NON-VEG"}</div>
      ${addRow(it)}</div><span class="pageno">${pad(i + 1)}</span>`;
  }
  const blank = `${corners}<div class="pg"></div>`;

  function paint(i) {
    const it = menu[i];
    if (isMobile()) { $("#pageR").innerHTML = singleHTML(it, i); }
    else { $("#pageL").innerHTML = leftHTML(it, i); $("#pageR").innerHTML = rightHTML(it, i); }
    $("#counter").textContent = `${pad(i + 1)} / ${pad(menu.length)}`;
    document.querySelectorAll("[data-cat]").forEach(b => b.classList.toggle("on", b.dataset.cat === it.category));
    const chip = document.querySelector(`#chips [data-cat="${CSS.escape(it.category)}"]`);
    chip && chip.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
  }
  function showDish(i, animate) {
    const d = $("#dish");
    const put = () => { d.className = "dish" + (animate ? " in" : ""); d.innerHTML = art(menu[i], true); burst(); };
    if (animate && d.innerHTML) { d.className = "dish out"; setTimeout(put, 380); } else put();
  }
  function burst() {
    const box = $("#spices"); box.innerHTML = "";
    const kinds = ["", "c", "o"];
    for (let k = 0; k < 9; k++) {
      const s = document.createElement("i");
      s.className = "spice " + kinds[k % 3];
      const left = 20 + Math.random() * 60, top = 20 + Math.random() * 50;
      s.style.cssText = `left:${left}%;top:${top}%;--dx:${(left - 50) * 4}px;--dy:${-40 - Math.random() * 60}px;animation-delay:${Math.random() * 3}s`;
      box.appendChild(s);
    }
  }

  function go(to) {
    if (busy || !menu.length) return;
    to = (to + menu.length) % menu.length;
    if (to === idx) return;
    if (!opened) openCover();
    const fwd = (to > idx && !(idx === 0 && to === menu.length - 1)) || (idx === menu.length - 1 && to === 0);
    busy = true;
    const from = idx; idx = to;
    const mobile = isMobile();
    const leaf = document.createElement("div");
    leaf.className = "leaf " + (fwd ? "fwd" : "back");
    const it0 = menu[from], it1 = menu[to];
    const front = mobile ? singleHTML(it0, from) : fwd ? rightHTML(it0, from) : leftHTML(it0, from);
    const back = mobile ? blank : fwd ? leftHTML(it1, to) : rightHTML(it1, to);
    leaf.innerHTML = `<div class="face page ${mobile ? "r" : fwd ? "r" : "l"}">${front}</div><div class="face b page ${mobile ? "r" : fwd ? "l" : "r"}">${back}</div>`;
    // pages underneath show the destination on the side the leaf uncovers
    if (mobile) $("#pageR").innerHTML = singleHTML(it1, to);
    else if (fwd) $("#pageR").innerHTML = rightHTML(it1, to);
    else $("#pageL").innerHTML = leftHTML(it1, to);
    $("#book").appendChild(leaf);
    showDish(to, true);
    setTimeout(() => { paint(to); leaf.remove(); busy = false; }, 900);
  }

  function openCover() {
    if (opened) return; opened = true;
    $("#cover").classList.add("open");
    setTimeout(() => $("#cover").remove(), 1600);
    showDish(idx, true);
  }

  // ---------- full menu ----------
  function cats() { return [...new Set(menu.map(m => m.category))]; }
  function renderNav() {
    const btns = cats().map(c2 => `<button data-cat="${esc(c2)}">${esc(c2)}</button>`).join("");
    $("#cats").innerHTML = btns; $("#chips").innerHTML = btns;
  }
  function renderFull() {
    $("#fullMenu").innerHTML = cats().map(c2 => {
      const items = menu.filter(m => m.category === c2);
      return `<div class="cat-block"><div class="cat-head"><h3>${esc(c2)}</h3><span>${esc(items[0].subtitle || "")}</span></div>
        <div class="grid">${items.map(it => `<div class="card">
          <div class="thumb">${art(it, false)}</div>
          <div class="info"><h4><span class="dot ${it.is_veg ? "v" : ""}"></span>${esc(it.name)}</h4><div class="t">${esc(it.tagline || "")}</div><div class="p">${rs(it.price)}</div></div>
          <div class="act">${!it.available ? `<span class="sold">SOLD OUT</span>` : cart[it.id]
            ? `<span class="mini"><button data-inc="${esc(it.id)}" data-d="-1">−</button><span>${cart[it.id]}</span><button data-inc="${esc(it.id)}" data-d="1">+</button></span>`
            : `<button class="addsm" data-inc="${esc(it.id)}" data-d="1">ADD</button>`}</div></div>`).join("")}</div></div>`;
    }).join("");
  }

  // ---------- cart ----------
  function cartLines() { return Object.entries(cart).map(([id, q]) => ({ it: menu.find(m => m.id === id), q })).filter(l => l.it && l.it.available && l.q > 0); }
  function saveCart() {
    store.set("dawat_cart", cart);
    const lines = cartLines(); const n = lines.reduce((s, l) => s + l.q, 0); const t = lines.reduce((s, l) => s + l.q * l.it.price, 0);
    $("#cartCount").textContent = n;
    $("#mcartTxt").innerHTML = `<b>${n} item${n === 1 ? "" : "s"}</b> · ${rs(t)}`;
    $("#mcart").classList.toggle("on", n > 0 && !$("#drawer").classList.contains("on"));
    renderFull();
    if ($("#drawer").classList.contains("on") && $("#drawer").dataset.mode === "cart") renderCart();
  }
  function add(id, d) {
    cart[id] = Math.max(0, Math.min(20, (cart[id] || 0) + d));
    if (!cart[id]) delete cart[id];
    saveCart();
    if (d > 0) { $("#cartBtn").classList.remove("bump"); void $("#cartBtn").offsetWidth; $("#cartBtn").classList.add("bump"); }
  }
  function toast(msg) { const t = $("#toast"); t.textContent = msg; t.classList.add("on"); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("on"), 1800); }

  function openDrawer(mode) {
    $("#drawer").dataset.mode = mode;
    $("#drawer").classList.add("on"); $("#scrim").classList.add("on"); $("#mcart").classList.remove("on");
    mode === "cart" ? renderCart() : renderStatus();
  }
  function closeDrawer() { $("#drawer").classList.remove("on"); $("#scrim").classList.remove("on"); clearInterval(pollH); saveCart(); }

  function renderCart() {
    $("#drTitle").textContent = "YOUR ORDER";
    const lines = cartLines();
    if (!lines.length) {
      $("#drBody").innerHTML = `<div class="empty"><img src="assets/lion.png" alt="">Eyy Banti, your plate is empty!<br>Add something tasty from the menu.</div>`;
      $("#drFoot").innerHTML = ""; return;
    }
    $("#drBody").innerHTML = lines.map(l => `<div class="line"><div class="n">${esc(l.it.name)}<small>${rs(l.it.price)} each</small></div>
      <span class="stepper"><button data-inc="${esc(l.it.id)}" data-d="-1">−</button><span>${l.q}</span><button data-inc="${esc(l.it.id)}" data-d="1">+</button></span>
      <div class="amt">${rs(l.q * l.it.price)}</div></div>`).join("");
    const total = lines.reduce((s, l) => s + l.q * l.it.price, 0);
    const prev = store.get("dawat_customer", {});
    const f = $("#drFoot");
    if (!f.querySelector("form")) {
      f.innerHTML = `<div class="total"><span>Total</span><span id="tot"></span></div>
      <form id="checkout" novalidate>
        <label class="field"><span>YOUR NAME</span><input name="name" required maxlength="60" autocomplete="name" value="${esc(prev.name || "")}"></label>
        <label class="field"><span>PHONE NUMBER</span><input name="phone" required inputmode="tel" maxlength="15" autocomplete="tel" placeholder="10-digit mobile" value="${esc(prev.phone || "")}"></label>
        <label class="field"><span>NOTE FOR THE KITCHEN (OPTIONAL)</span><textarea name="note" maxlength="200" placeholder="Less spicy, extra onions…"></textarea></label>
        <div class="err" id="err"></div>
        <button class="place" id="placeBtn">PLACE ORDER · PAY AT COUNTER</button>
        <div class="paynote">Takeaway only. Pay by UPI or cash when you pick up.</div>
      </form>`;
      f.querySelector("form").addEventListener("submit", submitOrder);
    }
    $("#tot").textContent = rs(total);
  }

  async function submitOrder(e) {
    e.preventDefault();
    const fd = new FormData(e.target);
    const name = fd.get("name").trim(), phone = fd.get("phone").replace(/[^0-9+]/g, ""), note = fd.get("note").trim();
    const err = $("#err");
    if (!name) return err.textContent = "Please enter your name.";
    if (!/^\+?[0-9]{10,13}$/.test(phone)) return err.textContent = "Please enter a valid phone number.";
    const lines = cartLines(); if (!lines.length) return;
    err.textContent = ""; $("#placeBtn").disabled = true; $("#placeBtn").textContent = "PLACING ORDER…";
    try {
      const r = await api.placeOrder({ name, phone, note, items: lines.map(l => ({ id: l.it.id, qty: l.q })) });
      store.set("dawat_customer", { name, phone });
      store.set("dawat_last_order", { id: r.order_id, no: r.order_no, at: Date.now() });
      cart = {}; saveCart(); $("#drFoot").innerHTML = "";
      openDrawer("status"); updatePill();
    } catch (ex) {
      err.textContent = "Couldn't place the order: " + (ex.message || "please try again.");
      $("#placeBtn").disabled = false; $("#placeBtn").textContent = "PLACE ORDER · PAY AT COUNTER";
    }
  }

  // ---------- order status ----------
  let pollH = null;
  const STEPS = [["new", "Received", "✓"], ["preparing", "Preparing", "🔥"], ["ready", "Ready", "🛍"], ["completed", "Picked up", "★"]];
  async function renderStatus() {
    const o = store.get("dawat_last_order"); if (!o) return closeDrawer();
    $("#drTitle").textContent = "ORDER STATUS"; $("#drFoot").innerHTML = "";
    let st = null; try { st = await api.getOrderStatus(o.id); } catch {}
    const status = st ? st.status : "new";
    const at = STEPS.findIndex(s => s[0] === status);
    const msg = { new: "Bhai got your order! The kitchen will start soon.", preparing: "Your dawat is being cooked. Ghop ghop!", ready: "Ready! Come to the counter and pay by UPI or cash.", completed: "Enjoy your dawat, Bhai!", cancelled: "This order was cancelled. Please call us if this is a mistake." }[status];
    $("#drBody").innerHTML = `<div class="done"><h4>YOUR ORDER NUMBER</h4><div class="no">#${o.no}</div>
      ${st ? `<p>Total to pay at counter: <b>${rs(st.total)}</b></p>` : ""}
      ${status === "cancelled" ? `<p class="cancelled">${msg}</p>` : `<div class="track"><span class="bar" style="width:${Math.max(0, at) * 25.3}%"></span>${STEPS.map((s, i) => `<div class="s ${i <= at ? "on" : ""}"><i>${s[2]}</i>${s[1]}</div>`).join("")}</div><p>${msg}</p>`}
      <p style="margin-top:18px;font-size:15px;color:#6b4524">Show this number at the counter. This page updates by itself.</p>
      <button class="place" style="margin-top:20px" id="again">ORDER SOMETHING MORE</button></div>`;
    $("#again").onclick = () => { closeDrawer(); location.hash = "#full"; };
    clearInterval(pollH);
    if (!["completed", "cancelled"].includes(status)) pollH = setInterval(() => $("#drawer").dataset.mode === "status" && $("#drawer").classList.contains("on") && renderStatus(), 8000);
    updatePill(status);
  }
  async function updatePill(knownStatus) {
    const o = store.get("dawat_last_order"); const p = $("#trackPill");
    if (!o || Date.now() - o.at > 12 * 3600e3) { p.classList.remove("on"); return; }
    let s = knownStatus; if (!s) { try { s = (await api.getOrderStatus(o.id))?.status; } catch {} }
    if (!s || s === "completed" || s === "cancelled") { p.classList.remove("on"); return; }
    p.innerHTML = `Order <b>#${o.no}</b> · ${s === "ready" ? "READY to pick up! 🛍" : s === "preparing" ? "Preparing 🔥" : "Received ✓"}`;
    p.classList.add("on");
  }

  // ---------- events ----------
  document.addEventListener("click", e => {
    const t = e.target.closest("button,[data-cat]"); if (!t) return;
    if (t.dataset.cat) { const i = menu.findIndex(m => m.category === t.dataset.cat); if (i >= 0) { if (!opened) { openCover(); idx = i; paint(i); showDish(i, true); } else go(i); } document.getElementById("menu").scrollIntoView({ behavior: "smooth" }); return; }
    if (t.dataset.q) { const it = menu[idx]; qtyPick[it.id] = Math.max(1, Math.min(20, (qtyPick[it.id] || 1) + +t.dataset.q)); const s = t.parentElement.querySelector("span"); s.textContent = qtyPick[it.id]; t.closest(".add-row").querySelector(".add").textContent = "ADD · " + rs(it.price * qtyPick[it.id]); return; }
    if (t.dataset.add) { const it = menu.find(m => m.id === t.dataset.add); add(it.id, qtyPick[it.id] || 1); toast(`${qtyPick[it.id] || 1} × ${it.name} added`); qtyPick[it.id] = 1; paint(idx); return; }
    if (t.dataset.inc) { add(t.dataset.inc, +t.dataset.d); return; }
  });
  $("#cover").addEventListener("click", openCover);
  $("#cover").addEventListener("keydown", e => (e.key === "Enter" || e.key === " ") && openCover());
  $("#next").onclick = () => opened ? go(idx + 1) : openCover();
  $("#prev").onclick = () => opened ? go(idx - 1) : openCover();
  $("#cartBtn").onclick = () => openDrawer("cart");
  $("#mcart").onclick = () => openDrawer("cart");
  $("#trackPill").onclick = () => openDrawer("status");
  $("#closeDr").onclick = closeDrawer; $("#scrim").onclick = closeDrawer;
  document.addEventListener("keydown", e => {
    if (e.target.matches("input,textarea")) return;
    if (e.key === "ArrowRight") opened ? go(idx + 1) : openCover();
    if (e.key === "ArrowLeft") opened && go(idx - 1);
    if (e.key === "Escape") closeDrawer();
  });
  let sx = null, sy = null;
  const bk = $("#book");
  bk.addEventListener("touchstart", e => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
  bk.addEventListener("touchend", e => {
    if (sx == null) return; const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy; sx = null;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) opened ? go(idx + (dx < 0 ? 1 : -1)) : openCover();
  });
  let wasMobile = isMobile();
  addEventListener("resize", () => { if (isMobile() !== wasMobile) { wasMobile = isMobile(); if (menu.length) paint(idx); } });

  // ---------- boot ----------
  (async () => {
    try { menu = await api.getMenu(); } catch (e) { $("#fullMenu").innerHTML = `<p class="empty" style="color:#e9d9b8">Menu could not load. Please refresh.</p>`; return; }
    if (!menu.length) return;
    renderNav(); paint(0); saveCart(); updatePill(); setInterval(() => updatePill(), 15000);
    const o = store.get("dawat_last_order");
    if (o && Date.now() - o.at < 15 * 60e3 && new URLSearchParams(location.search).has("track")) openDrawer("status");
  })();
})();

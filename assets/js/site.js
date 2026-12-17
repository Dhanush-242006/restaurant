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
  const WA = (() => { let n = String(c.WHATSAPP || c.PHONE || "").replace(/\D/g, ""); if (n.length === 10) n = "91" + n; return n.length >= 11 ? n : ""; })();
  const timeTxt = d => new Date(d).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
  const dayTxt = d => { const t = new Date(); t.setHours(0, 0, 0, 0); const diff = Math.round((new Date(d).setHours(0, 0, 0, 0) - t) / 864e5);
    return diff === 0 ? "Today" : diff === -1 ? "Yesterday" : diff === 1 ? "Tomorrow" : new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short" }); };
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
    mode === "cart" ? renderCart() : mode === "history" ? renderHistory() : renderStatus();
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
    if (!f.querySelector("#checkout")) {
      f.innerHTML = `<div class="total sub" id="ptsLine" style="display:none"><span>Ghop Ghop points</span><span id="ptsAmt"></span></div>
      <div class="total"><span>Total</span><span id="tot"></span></div>
      <form id="checkout" novalidate>
        <label class="field"><span>YOUR NAME</span><input name="name" required maxlength="60" autocomplete="name" value="${esc(prev.name || "")}"></label>
        <label class="field"><span>PHONE NUMBER</span><input name="phone" required inputmode="tel" maxlength="15" autocomplete="tel" placeholder="10-digit mobile" value="${esc(prev.phone || "")}"></label>
        <div id="ptsBox"></div>
        <label class="field"><span>PICKUP TIME</span><select name="pickup" id="pickupSel"></select></label>
        <label class="field"><span>NOTE FOR THE KITCHEN (OPTIONAL)</span><textarea name="note" maxlength="200" placeholder="Less spicy, extra onions…"></textarea></label>
        <div class="err" id="err"></div>
        <button class="place" id="placeBtn">PLACE ORDER · PAY AT COUNTER</button>
        <div class="paynote">Takeaway only. Pay by UPI or cash when you pick up.</div>
      </form>`;
      f.querySelector("form").addEventListener("submit", submitOrder);
      const ph = f.querySelector("[name=phone]"); let ph_t;
      ph.addEventListener("input", () => { clearTimeout(ph_t); ph_t = setTimeout(() => { ptsAsking = false; loadPoints(ph.value); }, 400); });
      loadPoints(ph.value);
    }
    $("#tot").textContent = rs(total);
    const sel = $("#pickupSel"); if (sel) sel.innerHTML = slotOptions(sel.value);
    renderPtsBox();
  }

  async function submitOrder(e) {
    e.preventDefault();
    const fd = new FormData(e.target);
    const name = fd.get("name").trim(), phone = fd.get("phone").replace(/[^0-9+]/g, ""), note = fd.get("note").trim(), pickup = fd.get("pickup") || null;
    const err = $("#err");
    if (!name) return err.textContent = "Please enter your name.";
    if (!/^\+?[0-9]{10,13}$/.test(phone)) return err.textContent = "Please enter a valid phone number.";
    const lines = cartLines(); if (!lines.length) return;
    err.textContent = ""; $("#placeBtn").disabled = true; $("#placeBtn").textContent = "PLACING ORDER…";
    try {
      const sum = lines.reduce((s, l) => s + l.q * l.it.price, 0);
      const usePoints = pts && !pts.unknown && pts.key === phoneKey(phone) ? ptsUse(sum) : 0;
      const r = await api.placeOrder({ name, phone, note, pickupAt: pickup, usePoints, verifyNo: usePoints ? pts.no : null, items: lines.map(l => ({ id: l.it.id, qty: l.q })) });
      const items = lines.map(l => ({ id: l.it.id, name: l.it.name, price: l.it.price, qty: l.q }));
      store.set("dawat_customer", { name, phone });
      store.set("dawat_last_order", { id: r.order_id, no: r.order_no, at: Date.now(), name, items, total: r.total, pickup, pointsUsed: r.points_used || 0 });
      store.set("dawat_points_id", { key: phoneKey(phone), no: r.order_no });
      pts = null; usePts = false; ptsAsking = false;
      store.set("dawat_history", [{ no: r.order_no, at: Date.now(), items, total: r.total }, ...store.get("dawat_history", [])].slice(0, 10));
      cart = {}; saveCart(); $("#drFoot").innerHTML = "";
      openDrawer("status"); updatePill();
    } catch (ex) {
      err.textContent = "Couldn't place the order: " + (ex.message || "please try again.");
      $("#placeBtn").disabled = false; $("#placeBtn").textContent = "PLACE ORDER · PAY AT COUNTER";
    }
  }

  // ---------- pickup slots ----------
  // Times from (now + prep time) to closing, every SLOT_MINUTES. Without OPEN/CLOSE_TIME: the next 4 hours.
  function pickupSlots() {
    const step = Math.max(5, +c.SLOT_MINUTES || 15), prep = c.PREP_MINUTES === 0 ? 0 : Math.max(0, +c.PREP_MINUTES || 20);
    const now = new Date();
    const at = hm => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(hm || "").trim()); if (!m) return null; const d = new Date(now); d.setHours(+m[1], +m[2], 0, 0); return d; };
    const open = at(c.OPEN_TIME), close = at(c.CLOSE_TIME);
    if (open && close && close <= open) { if (now < close) open.setDate(open.getDate() - 1); else close.setDate(close.getDate() + 1); } // open past midnight
    let t = new Date(now.getTime() + prep * 60e3);
    if (open && t < open) t = new Date(open);
    t.setSeconds(0, 0); const r = t.getMinutes() % step; if (r) t.setMinutes(t.getMinutes() + step - r);
    const end = close || new Date(now.getTime() + 4 * 3600e3);
    const out = []; while (t <= end && out.length < 60) { out.push(new Date(t)); t = new Date(t.getTime() + step * 60e3); }
    return { slots: out, prep, closedNow: !!(open && close && (now < open || now > close)) };
  }
  function slotOptions(selected) {
    const { slots, prep, closedNow } = pickupSlots();
    const asap = closedNow ? "" : `<option value="">As soon as possible (about ${prep} min)</option>`;
    const opts = slots.map(d => { const v = d.toISOString(); return `<option value="${v}" ${v === selected ? "selected" : ""}>${dayTxt(d) === "Today" ? "" : dayTxt(d) + ", "}${timeTxt(d)}</option>`; });
    return (asap + opts.join("")) || `<option value="">As soon as possible</option>`;
  }

  // ---------- Ghop Ghop points ----------
  // 10% of a paid bill → points (1 point = ₹1), usable from the 3rd day. The server checks everything again.
  const phoneKey = p => String(p || "").replace(/\D/g, "").slice(-10);
  const dateTxt = d => new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
  const ymdDate = s => { const [y, m, d] = String(s).split("-").map(Number); return new Date(y, m - 1, d); };
  const inDays = n => { const d = new Date(); d.setDate(d.getDate() + n); return d; };
  let pts = null, usePts = false, ptsAsking = false, ptsSeq = 0;
  const ptsUse = sum => (usePts && pts && pts.available > 0 ? Math.min(pts.available, sum) : 0);
  async function loadPoints(phone) {
    const key = phoneKey(phone);
    if (key.length < 10) { pts = null; return renderPtsBox(); }
    if (pts && pts.key === key && !pts.unknown) return renderPtsBox();
    const id = store.get("dawat_points_id");
    if (!id || id.key !== key) { pts = { key, unknown: true }; usePts = false; return renderPtsBox(); }
    const seq = ++ptsSeq;
    try { const r = await api.getPoints(phone, id.no); if (seq !== ptsSeq) return; pts = r ? { ...r, key, no: id.no } : { key, unknown: true }; }
    catch { pts = { key, unknown: true }; }
    renderPtsBox();
  }
  const pendingTxt = p => p && p.pending > 0 && p.next_available ? `<small>+${p.pending} more unlock on ${dateTxt(ymdDate(p.next_available))}</small>` : "";
  function renderPtsBox() {
    const box = $("#ptsBox"); if (!box) return;
    const sum = cartLines().reduce((s, l) => s + l.q * l.it.price, 0);
    const use = ptsUse(sum), pay = sum - use, earn = Math.floor(pay * 0.1);
    $("#ptsLine").style.display = use ? "" : "none"; $("#ptsAmt").textContent = "−" + rs(use);
    $("#tot").textContent = rs(pay);
    const earnTxt = earn > 0 ? `<div class="pts-earn">This order earns <b>${earn} points</b> once paid, usable from <b>${dateTxt(inDays(2))}</b>.</div>` : "";
    if (!pts) { box.innerHTML = earnTxt ? `<div class="pts">🪙 <b>Ghop Ghop points</b>${earnTxt}</div>` : ""; return; }
    if (pts.unknown) {
      box.innerHTML = `<div class="pts">🪙 <b>Ghop Ghop points</b>${earnTxt}
        ${ptsAsking ? `<div class="pts-find"><input id="ptsNo" inputmode="numeric" maxlength="8" placeholder="Your old order no."><button type="button" class="addsm" id="ptsCheck">CHECK</button></div><div class="err" id="ptsErr"></div>`
          : `<button type="button" class="linkbtn" id="ptsAsk">Ordered before? Check your points</button>`}</div>`;
      const ask = $("#ptsAsk"); if (ask) ask.onclick = () => { ptsAsking = true; renderPtsBox(); $("#ptsNo").focus(); };
      const chk = $("#ptsCheck"); if (chk) chk.onclick = async () => {
        const phone = $("#checkout [name=phone]").value, no = $("#ptsNo").value.replace(/\D/g, "");
        if (!no) return $("#ptsErr").textContent = "Enter one of your old order numbers.";
        chk.disabled = true;
        try {
          const r = await api.getPoints(phone, no);
          if (!r) { $("#ptsErr").textContent = "That order number doesn't match this phone number."; chk.disabled = false; return; }
          store.set("dawat_points_id", { key: phoneKey(phone), no: +no }); ptsAsking = false;
          pts = { ...r, key: phoneKey(phone), no: +no }; renderPtsBox();
        } catch (ex) { $("#ptsErr").textContent = "Couldn't check: " + (ex.message || "try again"); chk.disabled = false; }
      };
      return;
    }
    box.innerHTML = `<div class="pts">${pts.available > 0
        ? `<label class="pts-use"><input type="checkbox" id="ptsChk" ${usePts ? "checked" : ""}><span>🪙 Use <b>${Math.min(pts.available, sum)}</b> Ghop Ghop points <small>(you have ${pts.available})</small></span></label>`
        : `🪙 <b>Ghop Ghop points:</b> none ready to use yet`}
      ${pendingTxt(pts)}${earnTxt}</div>`;
    const cb = $("#ptsChk"); if (cb) cb.onchange = () => { usePts = cb.checked; renderPtsBox(); };
  }

  // ---------- WhatsApp ----------
  function waLink(o) {
    const lines = [`Hi Sheru Bhai! I just ordered on the website.`, ``, `*Order #${o.no}*`, `Name: ${o.name || ""}`,
      ...(o.items || []).map(i => `${i.qty} × ${i.name} = ${rs(i.price * i.qty)}`),
      ...(o.pointsUsed ? [`Ghop Ghop points used: ${o.pointsUsed} (−${rs(o.pointsUsed)})`] : []),
      `*To pay: ${rs(o.total)}*`, `Pickup: ${o.pickup ? dayTxt(o.pickup) + " " + timeTxt(o.pickup) : "As soon as possible"}`, `I'll pay at the counter.`];
    return `https://wa.me/${WA}?text=${encodeURIComponent(lines.join("\n"))}`;
  }

  // ---------- my orders (history + reorder) ----------
  let histList = [];
  function renderHistory(found) {
    $("#drawer").dataset.mode = "history";
    $("#drTitle").textContent = "MY ORDERS";
    const local = store.get("dawat_history", []).map(h => ({ order_no: h.no, created_at: new Date(h.at).toISOString(), items: h.items, total: h.total }));
    histList = found || local;
    const stLabel = { new: "Received", preparing: "Preparing", ready: "Ready", completed: "Picked up", cancelled: "Cancelled" };
    $("#drBody").innerHTML = `<div id="histPts"></div>` + (found ? `<p class="h-note">Orders for this phone number</p>` : "") + (histList.length ? histList.map((o, i) => `<div class="hist">
        <div class="h-top"><b>#${o.order_no}</b><span>${dayTxt(o.created_at)}, ${timeTxt(o.created_at)}</span></div>
        <div class="h-items">${(o.items || []).map(it => `${it.qty} × ${esc(it.name)}`).join(", ")}</div>
        <div class="h-bot"><span>${rs(o.total)}${o.status ? ` · ${stLabel[o.status] || esc(o.status)}` : ""}</span><button class="addsm" data-reorder="${i}">REORDER</button></div></div>`).join("")
      : `<div class="empty"><img src="assets/lion.png" alt="">${found ? "No orders found for that phone and order number." : "No orders on this phone yet, Bhai."}</div>`);
    histPoints();
    const prev = store.get("dawat_customer", {});
    $("#drFoot").innerHTML = `<form id="findForm" novalidate>
        <p class="h-note" style="margin-bottom:8px">Ordered from another phone? Enter your phone number and any one of your order numbers.</p>
        <div class="row2"><label class="field"><span>PHONE NUMBER</span><input name="phone" inputmode="tel" maxlength="15" value="${esc(prev.phone || "")}"></label>
        <label class="field"><span>ORDER NO.</span><input name="no" inputmode="numeric" maxlength="8" placeholder="1001"></label></div>
        <div class="err" id="findErr"></div>
        <button class="place" id="findBtn">FIND MY ORDERS</button></form>`;
    $("#findForm").addEventListener("submit", async e => {
      e.preventDefault(); const fd = new FormData(e.target);
      const phone = String(fd.get("phone")).replace(/[^0-9+]/g, ""), no = String(fd.get("no")).replace(/\D/g, "");
      if (!/^\+?[0-9]{10,13}$/.test(phone)) return $("#findErr").textContent = "Please enter a valid phone number.";
      if (!no) return $("#findErr").textContent = "Please enter one of your order numbers.";
      $("#findBtn").disabled = true; $("#findBtn").textContent = "SEARCHING…";
      try { const list = await api.getOrderHistory(phone, no); if (list.length) store.set("dawat_points_id", { key: phoneKey(phone), no: +no }); renderHistory(list); }
      catch (ex) { $("#findErr").textContent = "Couldn't search: " + (ex.message || "please try again."); $("#findBtn").disabled = false; $("#findBtn").textContent = "FIND MY ORDERS"; }
    });
  }
  async function histPoints() {
    const id = store.get("dawat_points_id"); if (!id) return;
    let r = null; try { r = await api.getPoints(id.key, id.no); } catch {}
    const el = $("#histPts"); if (!r || !el) return;
    el.innerHTML = `<div class="pts" style="margin-top:12px">🪙 <b>Ghop Ghop points: ${r.available}</b> ready to use${r.available ? " (₹" + r.available + " off)" : ""} ${pendingTxt(r)}
      <div class="pts-earn">You earn 10% of every paid bill as points, usable from the 3rd day.</div></div>`;
  }
  function reorder(i) {
    const o = histList[i]; if (!o) return;
    let added = 0; const missing = [];
    (o.items || []).forEach(it => {
      const m = menu.find(x => x.id === it.id && x.available) || menu.find(x => x.available && x.name.toLowerCase() === String(it.name).toLowerCase());
      if (m) { cart[m.id] = Math.min(20, (cart[m.id] || 0) + it.qty); added++; } else missing.push(it.name);
    });
    saveCart();
    if (!added) return toast("Those dishes aren't available right now");
    openDrawer("cart");
    toast(missing.length ? `Added. Not available today: ${missing.join(", ")}` : `Order #${o.order_no} added to your cart`);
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
      ${o.pointsUsed ? `<p>Ghop Ghop points used: <b>${o.pointsUsed}</b> (−${rs(o.pointsUsed)})</p>` : ""}
      ${status !== "cancelled" && st && Math.floor(st.total * 0.1) > 0 ? `<div class="pts" style="text-align:left;margin:14px 0">🪙 ${status === "completed" ? "You earned" : "Pay at the counter to earn"} <b>${Math.floor(st.total * 0.1)} Ghop Ghop points</b>, usable from <b>${dateTxt(new Date(o.at + 2 * 864e5))}</b>.</div>` : ""}
      ${status !== "cancelled" && o.items ? `<p>Pickup: <b>${o.pickup ? dayTxt(o.pickup) + ", " + timeTxt(o.pickup) : "As soon as possible"}</b></p>` : ""}
      ${status === "cancelled" ? `<p class="cancelled">${msg}</p>` : `<div class="track"><span class="bar" style="width:${Math.max(0, at) * 25.3}%"></span>${STEPS.map((s, i) => `<div class="s ${i <= at ? "on" : ""}"><i>${s[2]}</i>${s[1]}</div>`).join("")}</div><p>${msg}</p>`}
      <p style="margin-top:18px;font-size:15px;color:#6b4524">Show this number at the counter. This page updates by itself.</p>
      ${WA && o.items && status !== "cancelled" ? `<a class="wa" href="${esc(waLink(o))}" target="_blank" rel="noopener">SEND ORDER ON WHATSAPP</a>` : ""}
      <button class="place" style="margin-top:12px" id="again">ORDER SOMETHING MORE</button></div>`;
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
    if (t.dataset.reorder) { reorder(+t.dataset.reorder); return; }
  });
  $("#cover").addEventListener("click", openCover);
  $("#cover").addEventListener("keydown", e => (e.key === "Enter" || e.key === " ") && openCover());
  $("#next").onclick = () => opened ? go(idx + 1) : openCover();
  $("#prev").onclick = () => opened ? go(idx - 1) : openCover();
  $("#cartBtn").onclick = () => openDrawer("cart");
  $("#histBtn").onclick = () => openDrawer("history");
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

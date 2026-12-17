// Shared behaviour for every page: mobile menu, FAQ accordions, saved homes, small helpers.
(function () {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));

  // Mobile menu
  const menu = $("#mobile-menu");
  const openBtn = $("[data-menu-open]");
  if (menu && openBtn) {
    const close = () => { menu.hidden = true; openBtn.setAttribute("aria-expanded", "false"); document.body.style.overflow = ""; openBtn.focus(); };
    openBtn.addEventListener("click", () => {
      menu.hidden = false; openBtn.setAttribute("aria-expanded", "true"); document.body.style.overflow = "hidden";
      $("[data-menu-close]", menu).focus();
    });
    $("[data-menu-close]", menu).addEventListener("click", close);
    menu.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
  }

  // FAQ accordions
  $$(".faq-item button").forEach((btn) => {
    btn.addEventListener("click", () => {
      const open = btn.getAttribute("aria-expanded") === "true";
      btn.setAttribute("aria-expanded", String(!open));
      document.getElementById(btn.getAttribute("aria-controls")).hidden = open;
    });
  });

  $$("[data-year]").forEach((el) => { el.textContent = new Date().getFullYear(); });

  // Saved homes live in this browser only until the renter account exists.
  const KEY = "saved-homes";
  const readSaved = () => { try { return JSON.parse(localStorage.getItem(KEY) || "[]"); } catch (e) { return []; } };
  const writeSaved = (ids) => { try { localStorage.setItem(KEY, JSON.stringify(ids)); } catch (e) { /* storage blocked */ } };
  document.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-save]");
    if (!btn) return;
    e.preventDefault();
    const id = btn.dataset.save;
    const saved = readSaved();
    const on = !saved.includes(id);
    writeSaved(on ? saved.concat(id) : saved.filter((x) => x !== id));
    btn.setAttribute("aria-pressed", String(on));
  });

  // Helpers shared by the search, listing and home scripts
  const icon = (name, cls = "icon") => `<svg class="${cls}" aria-hidden="true"><use href="/assets/icons.svg#${name}"/></svg>`;
  const money = (n) => "$" + Number(n).toLocaleString("en-US");
  const fmtDate = (iso) => {
    const d = new Date(iso + "T12:00:00");
    return d <= new Date() ? "Available now" : "Available " + d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const tones = ["t1", "t2", "t3", "t4"];
  // A home's photos live at /assets/listings/<id>/01.jpg and on. Until a home has its own photos, the cover
  // image of its 3D tour, served by Matterport, stands in.
  const photoUrl = (l, i) => `/assets/listings/${l.id}/${String(i + 1).padStart(2, "0")}.jpg`;
  const cover = (l) => l.photos ? photoUrl(l, 0) : l.matterport ? `https://my.matterport.com/api/v2/player/models/${encodeURIComponent(l.matterport)}/thumb?width=1200` : "";

  // A home for rent that is also for sale shows on the buying side at its sale price, on the same page.
  const asSale = (l) => Object.assign({}, l, { mode: "sale", price: l.ask, rentPrice: l.price, saleView: true });
  const homeLink = (l) => `/listing/?id=${l.id}${l.saleView ? "&view=sale" : ""}`;

  function card(l) {
    const saved = readSaved().includes(l.id);
    const price = l.mode === "rent" ? `${money(l.price)}<span>/mo</span>` : money(l.price);
    const chips = [`<span class="badge badge-solid">${l.mode === "rent" ? "For rent" : "For sale"}</span>`];
    if (l.tour3d) chips.push(`<span class="badge badge-solid">${icon("cube")}3D tour</span>`);
    const extra = [];
    if (l.mode === "rent" && (l.pets.cats || l.pets.dogs)) extra.push("Pets considered");
    if (l.forSale && !l.saleView) extra.push("Also for sale");
    if (l.saleView) extra.push(`Also for rent at ${money(l.rentPrice)}/mo`);
    if (l.parking) extra.push(l.parking);
    return `<article class="listing-card">
      <div class="chips">${chips.join("")}</div>
      <button class="save-btn" type="button" data-save="${l.id}" aria-pressed="${saved}" aria-label="Save ${esc(l.address)}">${icon("heart")}</button>
      <div class="ph ${tones[l.n % 4]}">${cover(l) ? `<div class="ph-inner"><img src="${cover(l)}" alt="" loading="lazy" style="width:100%;height:100%;object-fit:cover"></div>` : `<div class="ph-inner">${icon("camera")}</div>`}</div>
      <div class="body">
        <div class="price">${price}</div>
        <div class="addr"><a href="${homeLink(l)}">${esc(l.address)}, ${esc(l.city)}, ${l.state} ${l.zip}</a></div>
        <div class="specs"><span>${icon("bed")}${l.beds === 0 ? "Studio" : l.beds + " bd"}</span><span>${icon("bath")}${l.baths} ba</span>${l.sqft ? `<span>${icon("area")}${l.sqft.toLocaleString("en-US")} sq ft</span>` : ""}</div>
        <div class="meta"><span>${l.mode === "rent" ? fmtDate(l.available) : esc(l.typeLabel)}</span><span>${extra.join(" · ")}</span></div>
      </div>
    </article>`;
  }


  // Typewriter cycling word, used for the rotating state in the home headline
  const still = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  $$("[data-typewriter]").forEach((el) => {
    let words; try { words = JSON.parse(el.dataset.typewriter); } catch (e) { return; }
    if (!words || !words.length || still) return;
    let w = 0, c = words[0].length, deleting = true;
    const tick = () => {
      const word = words[w];
      if (deleting) {
        c--; el.textContent = word.slice(0, c);
        if (c === 0) { deleting = false; w = (w + 1) % words.length; return setTimeout(tick, 300); }
        return setTimeout(tick, 45);
      }
      c++; el.textContent = words[w].slice(0, c);
      if (c === words[w].length) { deleting = true; return setTimeout(tick, 1600); }
      setTimeout(tick, 90);
    };
    setTimeout(tick, 1600);
  });

  window.Site = { $, $$, icon, money, fmtDate, esc, card, readSaved, photoUrl, cover, asSale, homeLink };
})();

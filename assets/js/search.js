// Search results for /rent/ and /buy/. Filters live in the URL so every search can be shared and saved.
(function () {
  const { $, $$, icon, money, card, asSale, homeLink } = window.Site;
  const mode = document.body.dataset.mode === "buy" ? "sale" : "rent";
  const form = $("#filters");
  const list = $("#results-list");
  const mapbox = $("#mapbox");
  const layout = $("#results");
  const pills = { beds: "", baths: "" };
  // Map state. area holds the map bounds once the visitor pans or zooms, and limits the list to homes in view.
  let map = null, starting = false, markers = [], area = null, matched = [];

  $$("[data-mode-link]").forEach((a) => { if ((a.dataset.modeLink === "buy") === (mode === "sale")) a.setAttribute("aria-current", "page"); });
  $("#results-title").textContent = mode === "rent" ? "Homes for rent" : "Homes for sale";
  $$(mode === "sale" ? "[data-rent-only]" : "[data-sale-only]").forEach((el) => el.remove());
  $('#f-sort option[value="avail"]').hidden = mode === "sale";

  // Price options differ for rent and sale
  const steps = mode === "rent" ? [500, 750, 1000, 1250, 1500, 1750, 2000, 2500, 3000, 4000] : [100000, 150000, 200000, 250000, 300000, 400000, 500000, 750000];
  const opts = (label) => `<option value="">${label}</option>` + steps.map((s) => `<option value="${s}">${money(s)}</option>`).join("");
  $("#f-min").innerHTML = opts("No minimum");
  $("#f-max").innerHTML = opts("No maximum");

  // Read the URL into the form
  const params = new URLSearchParams(location.search);
  params.forEach((v, k) => {
    if (k in pills) { pills[k] = v; return; }
    $$(`[name="${k}"]`).forEach((el) => {
      if (el.type === "checkbox") el.checked = v.split(",").includes(el.value);
      else el.value = v;
    });
  });
  if (params.get("view")) layout.dataset.view = params.get("view");

  function setPills() {
    $$("[data-pills]").forEach((g) => $$("button", g).forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.v === pills[g.dataset.pills]))));
  }
  $$("[data-pills] button").forEach((b) => b.addEventListener("click", () => { pills[b.closest("[data-pills]").dataset.pills] = b.dataset.v; setPills(); run(); }));

  function state() {
    const fd = new FormData(form);
    const s = { loc: (fd.get("loc") || "").trim(), min: fd.get("min"), max: fd.get("max"), type: fd.getAll("type"), sort: fd.get("sort") || "new", kw: (fd.get("kw") || "").trim() };
    ["cats", "dogs", "laundry", "garage", "stepfree", "tour3d", "video"].forEach((k) => { s[k] = fd.get(k) === "1"; });
    s.avail = fd.get("avail") || "";
    s.hoa = fd.get("hoa") || ""; s.year = fd.get("year") || "";
    s.beds = pills.beds; s.baths = pills.baths;
    return s;
  }

  function matches(l, s) {
    if (l.mode !== mode) return false;
    if (s.loc) {
      const hay = `${l.address} ${l.city} ${l.state} ${l.zip} ${l.city}, ${l.state}`.toLowerCase();
      if (!s.loc.toLowerCase().split(/[\s,]+/).filter(Boolean).every((w) => hay.includes(w))) return false;
    }
    if (s.min && l.price < +s.min) return false;
    if (s.max && l.price > +s.max) return false;
    if (s.beds !== "" && l.beds < +s.beds) return false;
    if (s.baths !== "" && l.baths < +s.baths) return false;
    if (s.type.length && !s.type.includes(l.type)) return false;
    if (s.cats && !l.pets.cats) return false;
    if (s.dogs && !l.pets.dogs) return false;
    if (s.avail && l.available > s.avail) return false;
    if (s.hoa !== "" && (l.hoa || 0) > +s.hoa) return false;
    if (s.year && !(l.year >= +s.year)) return false;
    if (s.laundry && l.laundry !== "In unit") return false;
    if (s.garage && !/garage/i.test(l.parking)) return false;
    if (s.stepfree && !l.amenities.some((a) => /step-free/i.test(a))) return false;
    if (s.tour3d && !l.tour3d) return false;
    if (s.video && !l.video) return false;
    if (s.kw && !`${l.description} ${l.amenities.join(" ")}`.toLowerCase().includes(s.kw.toLowerCase())) return false;
    return true;
  }

  const sorters = {
    new: (a, b) => b.n - a.n,
    "price-asc": (a, b) => (a.price ?? Infinity) - (b.price ?? Infinity),
    "price-desc": (a, b) => (b.price ?? -1) - (a.price ?? -1),
    avail: (a, b) => (a.available || "9999").localeCompare(b.available || "9999"),
    size: (a, b) => (b.sqft || 0) - (a.sqft || 0),
  };

  function chips(s) {
    const out = [];
    const add = (label, clear) => out.push({ label, clear });
    if (area) add("Map area", () => { area = null; });
    if (s.loc) add(s.loc, () => { $("#f-loc").value = ""; });
    if (s.min) add(`From ${money(s.min)}`, () => { $("#f-min").value = ""; });
    if (s.max) add(`Up to ${money(s.max)}`, () => { $("#f-max").value = ""; });
    if (s.beds !== "") add(s.beds === "0" ? "Studio+" : `${s.beds}+ beds`, () => { pills.beds = ""; setPills(); });
    if (s.baths !== "") add(`${s.baths}+ baths`, () => { pills.baths = ""; setPills(); });
    s.type.forEach((t) => add(t[0].toUpperCase() + t.slice(1), () => { $(`[name="type"][value="${t}"]`).checked = false; }));
    const flags = { cats: "Cats", dogs: "Dogs", laundry: "In-unit laundry", garage: "Garage", stepfree: "Step-free entry", tour3d: "3D tour", video: "Video tour" };
    Object.keys(flags).forEach((k) => { if (s[k]) add(flags[k], () => { $(`[name="${k}"]`).checked = false; }); });
    if (s.avail) add(`Move in by ${s.avail}`, () => { $("#f-avail").value = ""; });
    if (s.hoa !== "") add(s.hoa === "0" ? "No HOA fee" : `HOA up to ${money(s.hoa)}`, () => { $("#f-hoa").value = ""; });
    if (s.year) add(`Built ${s.year} or later`, () => { $("#f-year").value = ""; });
    if (s.kw) add(`"${s.kw}"`, () => { $("#f-kw").value = ""; });
    const box = $("#active-chips");
    box.innerHTML = out.map((c, i) => `<button type="button" data-i="${i}" aria-label="Remove filter ${c.label}">${c.label}${icon("x")}</button>`).join("");
    $$("button", box).forEach((b) => b.addEventListener("click", () => { out[+b.dataset.i].clear(); run(); }));
    // Mark filter buttons that have something set
    $('[aria-controls="pop-price"]').classList.toggle("active", !!(s.min || s.max));
    $('[aria-controls="pop-rooms"]').classList.toggle("active", s.beds !== "" || s.baths !== "");
    $('[aria-controls="pop-type"]').classList.toggle("active", s.type.length > 0);
    const moreN = ["cats", "dogs", "laundry", "garage", "stepfree", "tour3d", "video"].filter((k) => s[k]).length + [s.avail, s.kw, s.hoa, s.year].filter((v) => v !== "").length;
    $("#more-btn").classList.toggle("active", moreN > 0);
    $("#more-count").textContent = moreN ? ` (${moreN})` : "";
  }

  function writeUrl(s) {
    const p = new URLSearchParams();
    Object.entries(s).forEach(([k, v]) => {
      if (k === "sort" && v === "new") return;
      if (Array.isArray(v)) { if (v.length) p.set(k, v.join(",")); }
      else if (v === true) p.set(k, "1");
      else if (v !== false && v !== "" && v != null) p.set(k, v);
    });
    if (layout.dataset.view !== "split") p.set("view", layout.dataset.view);
    history.replaceState(null, "", location.pathname + (p.toString() ? "?" + p : ""));
  }

  const located = (l) => typeof l.lat === "number" && typeof l.lng === "number";
  const inArea = (l) => !area || (located(l) && l.lng >= area.w && l.lng <= area.e && l.lat >= area.s && l.lat <= area.n);

  function drawPins() {
    if (!map) return;
    markers.forEach((m) => m.remove());
    markers = matched.filter(located).map((l) => window.SiteMap.pin(map, l.lng, l.lat,
      mode === "rent" ? money(l.price) : "$" + Math.round(l.price / 1000) + "K",
      homeLink(l), `${l.address}, ${money(l.price)}`));
  }

  // Frame every matching home, unless the visitor has chosen a map area.
  function fitPins() {
    const pts = matched.filter(located);
    if (!map || area || !pts.length) return;
    const b = new window.maplibregl.LngLatBounds();
    pts.forEach((l) => b.extend([l.lng, l.lat]));
    map.fitBounds(b, { padding: 56, maxZoom: 13, duration: 0 });
  }

  // The map starts only while it is on screen, because a hidden map has no size to draw into.
  async function startMap() {
    if (map || starting || !window.SiteMap || !mapbox.offsetWidth) return;
    starting = true;
    map = await window.SiteMap.create(mapbox, { center: [-90, 37], zoom: 3.5 });
    if (!map) return;
    map.on("load", () => { drawPins(); fitPins(); });
    // Only moves made by the visitor carry originalEvent, so fitting the pins never sets an area.
    map.on("moveend", (e) => {
      if (!e.originalEvent) return;
      const b = map.getBounds();
      area = { w: b.getWest(), e: b.getEast(), s: b.getSouth(), n: b.getNorth() };
      run();
    });
  }

  function run() {
    const s = state();
    // The buying side also shows homes for rent whose owners are selling them, at their sale price.
    const pool = mode === "sale" ? window.LISTINGS.filter((l) => l.mode === "sale").concat(window.LISTINGS.filter((l) => l.forSale && l.ask).map(asSale)) : window.LISTINGS;
    matched = pool.filter((l) => matches(l, s)).sort(sorters[s.sort] || sorters.new);
    const found = matched.filter(inArea);
    list.innerHTML = found.length ? found.map(card).join("") : area && matched.length ?
      `<div class="empty"><h2 style="font-size:1.25rem">No homes in this part of the map</h2><p class="muted">Zoom out or move the map to see more homes.</p><p style="margin-top:1rem"><button class="btn btn-outline btn-sm" type="button" data-show-all>Show all ${matched.length} ${matched.length === 1 ? "home" : "homes"}</button></p></div>` :
      `<div class="empty"><h2 style="font-size:1.25rem">No homes match these filters</h2><p class="muted">Remove a filter or try a nearby city. New homes are added every week.</p><p style="margin-top:1rem"><button class="btn btn-outline btn-sm" type="button" data-clear>Clear all filters</button></p></div>`;
    $("#results-count").textContent = `${found.length} ${found.length === 1 ? "home" : "homes"}${area ? " in this map area" : s.loc ? " in " + s.loc : ""}`;
    drawPins();
    fitPins();
    startMap();
    chips(s);
    writeUrl(s);
  }

  // Popovers
  $$("[data-pop]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const pop = document.getElementById(btn.getAttribute("aria-controls"));
      const open = pop.hidden;
      $$(".popover").forEach((p) => { p.hidden = true; });
      $$("[data-pop]").forEach((b) => b.setAttribute("aria-expanded", "false"));
      pop.hidden = !open; btn.setAttribute("aria-expanded", String(open));
    });
  });
  document.addEventListener("click", (e) => { if (!e.target.closest(".pop-wrap")) { $$(".popover").forEach((p) => { p.hidden = true; }); $$("[data-pop]").forEach((b) => b.setAttribute("aria-expanded", "false")); } });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") { $$(".popover").forEach((p) => { p.hidden = true; }); closeDrawer(); } });

  // More filters drawer
  const drawer = $("#more-drawer"), overlay = $("#more-overlay"), moreBtn = $("#more-btn");
  function closeDrawer() { if (drawer.hidden) return; drawer.hidden = true; overlay.hidden = true; moreBtn.setAttribute("aria-expanded", "false"); moreBtn.focus(); }
  moreBtn.addEventListener("click", () => { drawer.hidden = false; overlay.hidden = false; moreBtn.setAttribute("aria-expanded", "true"); $("[data-drawer-close]", drawer).focus(); });
  overlay.addEventListener("click", closeDrawer);
  $$("[data-drawer-close]", drawer).forEach((b) => b.addEventListener("click", closeDrawer));
  document.addEventListener("click", (e) => {
    if (!e.target.closest("[data-clear]")) return;
    form.reset(); $$('[form="filters"]').forEach((el) => { if (el.type === "checkbox") el.checked = false; else if (el.tagName !== "SELECT") el.value = ""; });
    pills.beds = ""; pills.baths = ""; area = null; setPills(); run();
  });
  document.addEventListener("click", (e) => { if (e.target.closest("[data-show-all]")) { area = null; run(); } });

  // View switch
  $$("[data-view]").forEach((b) => b.addEventListener("click", () => {
    layout.dataset.view = window.matchMedia("(min-width: 64rem)").matches ? b.dataset.view : (b.dataset.view === "split" ? "map" : "list");
    $$("[data-view]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    writeUrl(state());
    if (map) { map.resize(); fitPins(); } else startMap();
  }));
  if (!window.matchMedia("(min-width: 64rem)").matches && layout.dataset.view === "split") layout.dataset.view = "list";
  $$("[data-view]").forEach((x) => x.setAttribute("aria-pressed", String(layout.dataset.view === x.dataset.view || (layout.dataset.view === "map" && x.dataset.view === "split"))));


  // Fields in the drawer and the sort menu sit outside the form element, so listen on the document
  ["input", "change"].forEach((ev) => document.addEventListener(ev, (e) => {
    if (e.target.form === form || e.target.closest("#filters")) run();
  }));
  form.addEventListener("submit", (e) => { e.preventDefault(); run(); });
  setPills();
  run();
})();

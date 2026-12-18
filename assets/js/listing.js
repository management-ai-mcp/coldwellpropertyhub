// Listing detail. In production each listing is a static page generated at /rent/<city>/<slug>/
// so search engines can index it. The prototype renders one template from ?id=.
(function () {
  const { $, $$, icon, money, fmtDate, esc, card, readSaved, photoUrl, cover, asSale, homeLink } = window.Site;
  const params = new URLSearchParams(location.search);
  const id = params.get("id") || "";
  const found = window.LISTINGS.find((x) => x.id === id) || window.LISTINGS[0];
  // A home that is for rent and for sale has one page with two views: rent (default) and ?view=sale.
  const both = !!(found.forSale && found.ask);
  const l = both && params.get("view") === "sale" ? asSale(found) : found;
  const rent = l.mode === "rent";
  const full = `${l.address}, ${l.city}, ${l.state} ${l.zip}`;
  const contactName = l.saleView ? "our buying team" : l.lister.kind === "owner" ? l.lister.name : l.lister.kind === "broker" ? "the listing agent" : "the Coldwell Banker Properties leasing team";

  document.title = `${full} | ${rent ? "For rent" : "For sale"} | Coldwell Banker Properties`;
  if (!rent) {
    $$('.nav-links a').forEach((a) => a.removeAttribute("aria-current"));
    const buy = $('.nav-links a[data-section="buy"]'); if (buy) buy.setAttribute("aria-current", "page");
  }

  // Breadcrumb
  const base = rent ? "/rent/" : "/buy/";
  $("#crumbs").innerHTML += `<li><a href="${base}">${rent ? "Rent" : "Buy"}</a></li><li><a href="${base}?loc=${encodeURIComponent(l.city + ", " + l.state)}">${esc(l.city)}, ${l.state}</a></li><li aria-current="page">${esc(l.address)}</li>`;

  // Gallery
  $("#gallery-chips").innerHTML = `<span class="badge badge-success">${icon("check-circle")}${rent ? "Live listing" : "For sale"}</span>`;
  // Gallery images: the home's own photos, or the 3D tour's cover until the photos arrive.
  const boxes = $$("#gallery .ph");
  const photoLabel = (i) => (l.photoLabels && l.photoLabels[i]) || `Photo ${i + 1}`;
  if (l.photos) boxes.forEach((box, i) => { if (i < l.photos) { box.classList.add("has-img"); box.style.cursor = "zoom-in"; box.dataset.photo = i; box.innerHTML = `<img src="${photoUrl(l, i)}" alt="${esc(photoLabel(i))}"${i ? ' loading="lazy"' : ""}>`; } else box.hidden = true; });
  // Photo viewer: every photo in order, with its room, opened from the gallery or "View all photos".
  function openPhotos(start) {
    const view = document.createElement("div");
    view.className = "modal"; view.setAttribute("role", "dialog"); view.setAttribute("aria-modal", "true"); view.setAttribute("aria-label", `Photos of ${l.address}`);
    view.innerHTML = `<div class="modal-backdrop" data-photos-close></div><div class="modal-panel" style="max-width:72rem;width:96vw;max-height:92vh;overflow:auto;padding:1rem">
      <div class="row" style="justify-content:space-between;position:sticky;top:0;background:var(--color-surface,#fff);padding:.25rem 0 .75rem;z-index:1"><strong>${l.photos} photos · ${esc(l.address)}</strong><button class="icon-btn" type="button" aria-label="Close" data-photos-close>${icon("x")}</button></div>
      <div class="stack" style="gap:1rem">${Array.from({ length: l.photos }, (_, i) => `<figure id="photo-${i}" style="margin:0"><img src="${photoUrl(l, i)}" alt="${esc(photoLabel(i))}" loading="lazy" style="width:100%;border-radius:.75rem;display:block"><figcaption class="small muted" style="margin-top:.35rem">${esc(photoLabel(i))}</figcaption></figure>`).join("")}</div></div>`;
    const close = () => { view.remove(); document.body.style.overflow = ""; };
    view.addEventListener("click", (e) => { if (e.target.closest("[data-photos-close]")) close(); });
    view.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
    document.body.appendChild(view); document.body.style.overflow = "hidden";
    view.querySelector("[data-photos-close].icon-btn").focus();
    if (start) view.querySelector(`#photo-${start}`).scrollIntoView();
  }
  document.addEventListener("click", (e) => {
    if (e.target.closest("#all-photos")) openPhotos(0);
    const box = e.target.closest("#gallery .ph[data-photo]"); if (box) openPhotos(+box.dataset.photo);
  });
  if (!l.photos && cover(l)) { $("#gallery").classList.add("gallery-single"); boxes[0].classList.add("has-img"); boxes[0].innerHTML = `<img src="${cover(l)}" alt="Inside ${esc(l.address)}, from the 3D tour">`; }
  else if (!l.photos && l.forSale) { $("#gallery").classList.add("gallery-single"); boxes[0].dataset.label = "Photos coming soon"; }
  const acts = [];
  if (l.photos) acts.push(`<button class="btn btn-sm" type="button" id="all-photos">${icon("camera")}View all ${l.photos} photos</button>`);
  if (l.tour3d) acts.push(`<a class="btn btn-sm" href="#tours" data-goto-tab="3d">${icon("cube")}3D tour</a>`);
  if (l.video) acts.push(`<a class="btn btn-sm" href="#tours" data-goto-tab="video">${icon("video")}Video</a>`);
  if (l.floorplan || !l.forSale) acts.push(`<a class="btn btn-sm" href="#tours" data-goto-tab="plan">${icon("plan")}Floor plan</a>`);
  acts.push(`<a class="btn btn-sm" href="/listing/sheet/?id=${l.id}" target="_blank" rel="noopener">${icon("file")}Download PDF</a>`);
  $("#gallery-actions").innerHTML = acts.join("");

  // Title block
  const saved = readSaved().includes(l.id);
  $("#title-block").innerHTML = `
    <div class="row" style="justify-content:space-between">
      <div class="price">${money(l.price)}${rent ? "<span>/mo</span>" : ""}</div>
      <div class="row">
        <button class="btn btn-outline btn-sm" type="button" data-save="${l.id}" aria-pressed="${saved}">${icon("heart")}Save</button>
        <button class="btn btn-outline btn-sm" type="button" id="share-btn">${icon("share")}Share</button>
      </div>
    </div>
    <h1>${esc(full)}</h1>
    <div class="specs"><span>${icon("bed")}${l.beds === 0 ? "Studio" : l.beds + " bedrooms"}</span><span>${icon("bath")}${l.baths} bathrooms</span>${l.sqft ? `<span>${icon("area")}${l.sqft.toLocaleString("en-US")} sq ft</span>` : ""}<span>${icon("home")}${l.typeLabel}</span></div>
    ${both ? `<div class="row small" role="group" aria-label="Rent or buy this home" style="gap:.5rem"><a class="btn btn-sm ${rent ? "btn-primary" : "btn-outline"}" href="/listing/?id=${l.id}" ${rent ? 'aria-current="page"' : ""}>For rent ${money(rent ? l.price : l.rentPrice)}/mo</a><a class="btn btn-sm ${rent ? "btn-outline" : "btn-primary"}" href="/listing/?id=${l.id}&view=sale" ${rent ? "" : 'aria-current="page"'}>For sale ${money(rent ? l.ask : l.price)}</a></div>
    <p class="small muted">${rent ? "Also listed for sale. If it sells before you sign a lease, we tell you right away." : `Also for rent at ${money(l.rentPrice)} a month. Listed for sale by ${esc(l.listedBy || "another brokerage")}.`}</p>` : ""}
    <div class="row small">${rent ? `<span class="badge badge-info">${icon("calendar")}${fmtDate(l.available)}</span>` : ""}<span class="muted">Listing ID <strong class="tabular">${l.id}</strong></span><a href="/verify/?id=${l.id}" class="small">${icon("shield")} Verified listing</a></div>`;
  $("#share-btn").addEventListener("click", async () => {
    try { if (navigator.share) await navigator.share({ title: full, url: location.href }); else { await navigator.clipboard.writeText(location.href); $("#share-btn").lastChild.textContent = "Link copied"; } } catch (e) { /* cancelled */ }
  });

  // Online tours
  const tabs = [];
  if (l.matterport) tabs.push(["3d", "3D tour", "cube", "Walk through every room at your own pace. The tour opens here when you press start."]);
  else if (l.tour3d) tabs.push(["3d", "3D tour", "cube", "The 3D tour loads here when the renter presses play, so the page stays fast. Embeds come from Matterport, Zillow 3D Home or Kuula, pasted into the listing builder as a link."]);
  if (l.video) tabs.push(["video", "Video tour", "video", "A walkthrough video loads here on press, with captions. Hosted on YouTube (unlisted) or the platform's own storage."]);
  if (l.floorplan || !l.forSale) tabs.push(["plan", "Floor plan", "plan", "The floor plan image shows here with room sizes. Drawn from the photo shoot or uploaded by the owner."]);
  $("#tour-tabs").innerHTML = tabs.map((t, i) => `<button role="tab" type="button" id="tab-${t[0]}" aria-controls="tour-panel" aria-selected="${i === 0}">${t[1]}</button>`).join("");
  function showTab(key) {
    const t = tabs.find((x) => x[0] === key) || tabs[0];
    $$("#tour-tabs [role=tab]").forEach((b) => b.setAttribute("aria-selected", String(b.id === "tab-" + t[0])));
    $("#tour-panel").setAttribute("aria-labelledby", "tab-" + t[0]);
    // A real tour loads only when the renter presses start, so the page stays fast.
    const live = t[0] === "3d" && l.matterport;
    $("#tour-panel").innerHTML = live
      ? `<div class="ph tour-embed t3 has-img"><img src="${cover(l)}" alt=""><button class="btn btn-primary" type="button" id="tour-play" style="position:relative">${icon("cube")}Start the 3D tour</button></div><p class="small muted" style="margin-top:.75rem">${t[3]}</p>`
      : `<div class="ph tour-embed t3" data-label="${t[1]}">${icon(t[2], "icon icon-lg")}</div><p class="small muted" style="margin-top:.75rem">${t[3]}</p>`;
    if (live) $("#tour-play").addEventListener("click", () => {
      const frame = document.createElement("iframe");
      frame.src = `https://my.matterport.com/show/?m=${encodeURIComponent(l.matterport)}&play=1&brand=0`;
      frame.title = `3D tour of ${full}`;
      frame.allow = "fullscreen; xr-spatial-tracking";
      frame.allowFullscreen = true;
      frame.style.cssText = "position:absolute;inset:0;width:100%;height:100%;border:0";
      $("#tour-panel .tour-embed").replaceChildren(frame);
    });
  }
  $("#tour-panel").setAttribute("role", "tabpanel");
  $$("#tour-tabs [role=tab]").forEach((b) => b.addEventListener("click", () => showTab(b.id.slice(4))));
  document.addEventListener("click", (e) => { const a = e.target.closest("[data-goto-tab]"); if (a) showTab(a.dataset.gotoTab); });
  if (tabs.length) showTab(tabs[0][0]); else $("#tours").hidden = true;

  // Description and facts
  $("#desc").textContent = l.description;
  const facts = [["home", "Home type", l.typeLabel], ["bed", "Bedrooms", l.beds], ["bath", "Bathrooms", l.baths], ["calendar", "Year built", l.year], ["car", "Parking", l.parking], ["washer", "Laundry", l.laundry], ["snow", "Heating and cooling", l.heating && `${l.heating}, ${l.cooling}`]];
  if (rent) facts.push(["paw", "Pets", l.pets.note], ["file", "Lease length", l.leaseTerm], ["info", "Utilities", l.utilities]);
  $("#facts").innerHTML = facts.filter((f) => f[2] != null && f[2] !== "").map(([i, k, v]) => `<div>${icon(i)}<div><dt>${k}</dt><dd>${esc(v)}</dd></div></div>`).join("");
  $("#amenities").innerHTML = l.amenities.map((a) => `<li>${icon("check")}${esc(a)}</li>`).join("");
  if (!l.amenities.length) $("#amenities").closest(".detail-section").hidden = true;

  // Costs
  if (rent) {
    $("#h-costs").textContent = "Rent, deposit and fees";
    $("#cost-table").innerHTML = `<caption class="visually-hidden">Costs to rent this home</caption>
      <tbody>
        <tr><th scope="row">Monthly rent</th><td>${money(l.price)}</td></tr>
        <tr><th scope="row">Security deposit (refundable)</th><td>${money(l.deposit)}</td></tr>
        <tr><th scope="row">Application fee</th><td>None</td></tr>
        <tr><th scope="row">Pets</th><td style="white-space:normal;max-width:16rem">${esc(l.pets.note)}</td></tr>
        ${l.utilities ? `<tr><th scope="row">Utilities</th><td style="white-space:normal;max-width:16rem">${esc(l.utilities)}</td></tr>` : ""}
      </tbody>
      <tfoot><tr><th scope="row">Due before move-in (first month and deposit)</th><td>${money(l.price + l.deposit)}</td></tr></tfoot>`;
    $("#cost-note").textContent = `These are all the fees required to rent this home. Optional costs such as renters insurance are not included. Deposits follow ${l.state} limits.`;
  } else {
    $("#h-costs").textContent = "Price and monthly costs";
    $("#cost-table").innerHTML = `<caption class="visually-hidden">Costs to buy this home</caption>
      <tbody>
        <tr><th scope="row">List price</th><td>${money(l.price)}</td></tr>
        ${l.saleView ? "" : `<tr><th scope="row">Homeowners association fee</th><td>${l.hoa ? money(l.hoa) + "/mo" : "None"}</td></tr>`}
        ${l.tax ? `<tr><th scope="row">Property tax (last year)</th><td>${money(l.tax)}/yr</td></tr>` : ""}
        ${l.sqft ? `<tr><th scope="row">Price per square foot</th><td>${money(Math.round(l.price / l.sqft))}</td></tr>` : ""}
      </tbody>`;
    $("#cost-note").textContent = l.saleView ? "The association fee, property tax and disclosures come from the listing agent. Ask us and we get them for you." : "Disclosures, the property survey and the association documents are available from the listing agent.";
  }

  // How to apply (rent) or how buying works (sale)
  $("#how-to-apply").innerHTML = rent ? `
    <h2 id="h-apply">How to apply</h2>
    <ol class="steps">
      <li><strong>Review the home online</strong><span class="muted">Read the details, costs and rules on this page. <a href="/listing/sheet/?id=${l.id}" target="_blank" rel="noopener">Download the property sheet</a> as a PDF with photos, features, costs and the floor plan, to keep or share.</span></li>
      <li><strong>Take the 3D tour</strong><span class="muted"><a href="#tours" data-goto-tab="3d">Walk through every room</a> at your own pace, then watch the video tour and check the floor plan. Touring in person is optional: use Request a tour if you want to see it, or skip straight to applying. Because of rental demand, we may only be able to offer one in-person tour, so review everything online first.</span></li>
      <li><strong>Apply online in about 15 minutes</strong><span class="muted">Free. Every adult 18 or older applies. Have a photo ID, proof of income and your free credit report ready.</span></li>
      <li><strong>Screening takes 1 to 3 business days</strong><span class="muted">Every applicant is checked against the same written criteria below.</span></li>
      <li><strong>Get a decision by email</strong><span class="muted">If the answer is no, you get the reasons in writing and how to dispute a report.</span></li>
      <li><strong>Sign the lease and pay move-in funds</strong><span class="muted">You sign the lease with us. Move-in funds (${money(l.price + l.deposit)}: the first month's rent and the refundable security deposit) are due when you sign and must be paid in full before you get the keys. You can pay by bank transfer (ACH), wire, cashier's check or money order. Your payment details are in your signed lease. If you have any questions about the lease or payments, check with us first.</span></li>
    </ol>
    <h3 style="margin-top:1.5rem">After you sign</h3>
    <ol class="steps">
      <li><strong>Set up utilities</strong><span class="muted">Your lease says which utilities you put in your name. Book them about two weeks before your lease starts, so they are on when you move in. <a href="/utilities/" data-utility-guide>See which companies serve ${esc(l.city)}</a>.</span></li>
      <li><strong>Move-in inspection and key handover</strong><span class="muted">On move-in day you walk through the home with Coldwell Banker Properties and record its condition on a move-in checklist with photos. You both sign it, and you get the keys. You have 5 days to add anything you notice later. The checklist is used when your deposit is returned, with an itemized list of any deductions, within the time ${l.state} law sets.</span></li>
      <li><strong>Pay rent each month</strong><span class="muted">Rent is due on the 1st of each month. Pay by bank transfer, wire, cashier's check or money order, and set up a recurring transfer with your bank if you like. You get a receipt in your tenant account for every payment. Late fees follow your lease and ${l.state} law.</span></li>
      <li><strong>Maintenance, repairs and entry notice</strong><span class="muted">Request repairs in your tenant account with photos and track them to done. For an emergency such as flooding, a gas smell or no heat, email maintenance@coldwellpropertyhub.com right away. If anyone is in danger, call 911 first. Coldwell Banker Properties gives you written notice at least 48 hours before entering the home for repairs or inspections, except in an emergency.</span></li>
    </ol>
    <div class="faq">
      <div class="faq-item"><button type="button" aria-expanded="false" aria-controls="crit">Screening criteria<span class="plus">${icon("plus")}</span></button>
        <div class="answer" id="crit" hidden><ul>
          <li>Income: household income of 3 times the monthly rent. All lawful sources of income count, including housing vouchers, benefits and support payments. With a voucher, the 3 times rule applies only to the share of rent you pay.</li>
          <li>Rental history: a reference from your current or last landlord. Eviction cases that were dismissed or decided in your favor are never considered, and state limits on using eviction records always apply.</li>
          <li>Credit: we look at how you have paid rent, utilities and other bills, not a minimum score. Medical debt and student loans are not counted. No credit history is not a reason to decline.</li>
          <li>Criminal history: we ask only after a conditional offer, and any record is assessed individually. Arrests without a conviction and sealed or expunged records are never considered.</li>
          <li>Occupancy: generally two people per bedroom, with the home's size and layout considered and any lower local limit applied.</li>
          <li>A reusable tenant screening report from the last 30 days is accepted.</li>
        </ul><p class="small">The full written criteria are shown before you start your application.</p></div></div>
    </div>
    <div><a class="btn btn-secondary" href="/apply/?id=${l.id}">Start your application</a></div>` : `
    <h2 id="h-apply">How buying works</h2>
    <ol class="steps">
      <li><strong>Request a showing</strong><span class="muted">${l.saleView ? `Take the 3D tour first, then ask us for a showing. We arrange it with the listing agent at ${esc(l.listedBy || "the listing brokerage")}, and we can represent you as your buyer's agent.` : "The listing agent confirms a time with you or your agent."}</span></li>
      <li><strong>Get pre-approved</strong><span class="muted">A lender letter makes your offer stronger.</span></li>
      <li><strong>Make an offer through a licensed agent</strong><span class="muted">Your agent or the listing agent prepares the written offer.</span></li>
    </ol>`;
  // Point "Set up utilities" at the city's guide, else the state's guide; with neither it stays on the list of guides.
  const guideLink = $("#how-to-apply [data-utility-guide]");
  if (guideLink) fetch("/assets/data/utility-guides.json").then((r) => r.json()).then((rows) => {
    const guide = rows.find((g) => g.city === l.city && g.state === l.state) || rows.find((g) => !g.city && g.state === l.state);
    if (guide) guideLink.href = guide.url;
  }).catch(() => {});
  $$("#how-to-apply .faq-item button").forEach((btn) => btn.addEventListener("click", () => {
    const open = btn.getAttribute("aria-expanded") === "true";
    btn.setAttribute("aria-expanded", String(!open)); document.getElementById(btn.getAttribute("aria-controls")).hidden = open;
  }));

  // Side card: who lists it, contact, apply
  const initials = l.saleView ? "CBP" : l.lister.kind === "owner" ? "LLC" : l.lister.kind === "broker" ? "BRK" : "CBP";
  const role = l.saleView ? "Your buyer's agent" : { pm: "Managed by", owner: "Listed by the owner", broker: "Listed by" }[l.lister.kind];
  $("#side-card").innerHTML = `
    <div><div class="price tabular" style="font-size:1.5rem;font-weight:800">${money(l.price)}${rent ? '<span class="muted" style="font-size:1rem;font-weight:500">/mo</span>' : ""}</div>
    ${rent ? `<p class="small muted">${fmtDate(l.available)}</p>` : ""}</div>
    ${rent ? `<a class="btn btn-primary btn-block" href="#tours" data-goto-tab="3d">${icon("cube")}Take the 3D tour</a>
    <a class="btn btn-outline btn-block" href="/listing/sheet/?id=${l.id}" target="_blank" rel="noopener">${icon("file")}Download property details (PDF)</a>
    <a class="btn btn-secondary btn-block" href="/apply/?id=${l.id}">Start your application</a>
    <button class="btn btn-outline btn-block" type="button" data-contact="tour">${icon("calendar")}Request a tour</button>` : `<button class="btn btn-primary btn-block" type="button" data-contact="tour">${icon("calendar")}Request a showing</button>
    <a class="btn btn-outline btn-block" href="/listing/sheet/?id=${l.id}" target="_blank" rel="noopener">${icon("file")}Download property details (PDF)</a>`}
    <button class="btn btn-ghost btn-block" type="button" data-contact="question">${icon("message")}Ask a question</button>
    <hr style="border:0;border-top:1px solid var(--color-border);margin:0">
    <div class="lister"><span class="avatar">${initials}</span><div><p class="small muted">${role}</p><p><strong>${esc(l.lister.name)}</strong></p><p class="small muted">${esc(l.lister.license)}</p></div></div>
    <p class="small muted">${icon("clock")} Replies within 1 business day. Your request goes to ${esc(contactName)}.</p>`;

  $("#mobile-cta").innerHTML = (rent ? `<a class="btn btn-primary" href="#tours" data-goto-tab="3d">3D tour</a><a class="btn btn-secondary" href="/apply/?id=${l.id}">Apply</a>` : `<button class="btn btn-primary" type="button" data-contact="tour">Request a showing</button>`) + (rent ? "" : `<button class="btn btn-outline" type="button" data-contact="question">Ask a question</button>`);

  // Contact modal
  const modal = $("#contact-modal");
  let lastBtn = null;
  function openModal(kind) {
    const tour = kind === "tour";
    $("#contact-form").dataset.backendForm = tour ? "tour" : "question";
    $("#contact-title").textContent = tour ? (rent ? "Request a tour" : "Request a showing") : "Ask a question";
    $("#tour-pref").hidden = !(tour && rent);
    $("#contact-form").elements.tourpref[0].checked = true;
    $("#tour-times").hidden = !tour;
    $("#c-msg").required = !tour;
    $("#contact-submit").textContent = tour ? "Send tour request" : "Send question";
    $("#contact-intro").textContent = `About ${full}. ${tour ? `${contactName[0].toUpperCase() + contactName.slice(1)} will contact you to confirm a time.` : "We answer with the published facts, and pass anything else to the person who can decide."}`;
    $("#contact-form").hidden = false; $("#contact-done").hidden = true;
    modal.hidden = false; $("#c-name").focus();
  }
  function closeModal() { modal.hidden = true; if (lastBtn) lastBtn.focus(); }
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-contact]"); if (b) { lastBtn = b; openModal(b.dataset.contact); }
    if (e.target.closest("[data-modal-close]")) closeModal();
  });
  modal.addEventListener("keydown", (e) => { if (e.key === "Escape") closeModal(); });
  $("#tour-pref").addEventListener("change", () => {
    const none = $("#contact-form").elements.tourpref.value === "none";
    $("#tour-times").hidden = none;
    $("#contact-submit").textContent = none ? "Start your application" : "Send tour request";
  });
  $("#contact-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (rent && $("#contact-form").elements.tourpref.value === "none" && !$("#tour-pref").hidden) { location.href = `/apply/?id=${l.id}`; return; }
    await window.SiteForms.submit($("#contact-form"), {
      form: $("#contact-form").dataset.backendForm,
      extra: Object.assign({ listing_id: l.id }, $("#contact-form").dataset.backendForm === "tour" ? { view: l.saleView ? "sale" : "rent" } : {}),
      button: $("#contact-submit"),
      onSuccess: (result) => {
        $("#contact-form").hidden = true; $("#contact-done").hidden = false;
        $("#contact-done-text").textContent = result.prototype ? `Thanks. ${contactName[0].toUpperCase() + contactName.slice(1)} will reply within 1 business day by email or phone. Prototype: nothing was sent. In production this creates a lead in the platform and alerts the right person.` : `Thanks. ${contactName[0].toUpperCase() + contactName.slice(1)} will reply within 1 business day by email or phone.`;
        $("#contact-done").focus();
      }
    });
  });

  $("#verify-link").href = `/verify/?id=${l.id}`;

  // Similar homes
  const side = l.saleView ? window.LISTINGS.filter((x) => x.forSale && x.ask).map(asSale) : window.LISTINGS;
  const sim = side.filter((x) => x.mode === l.mode && x.id !== l.id).sort((a, b) => (b.city === l.city) - (a.city === l.city) || Math.abs(a.price - l.price) - Math.abs(b.price - l.price)).slice(0, 3);
  $("#similar").innerHTML = sim.map(card).join("");

  // Location map
  const mapEl = $("#listing-map");
  if (typeof l.lat !== "number" || typeof l.lng !== "number") mapEl.closest(".detail-section").hidden = true;
  else if (window.SiteMap) window.SiteMap.create(mapEl, { center: [l.lng, l.lat], zoom: 14, scrollZoom: false }).then((map) => {
    if (map) window.SiteMap.pin(map, l.lng, l.lat, l.mode === "rent" ? money(l.price) : "$" + Math.round(l.price / 1000) + "K", null, `${l.address}, ${l.city}, ${l.state}`);
  });
})();

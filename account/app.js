/* Tenant account front end: sign-in, then one view per tab. Every call is a text/plain POST of JSON to the forms backend,
   the same way the site's forms send theirs, so the browser needs no cross-origin permission check. The session token
   from the emailed link is kept in this browser and sent with each call. */
(function () {
  "use strict";

  const $ = (sel) => document.querySelector(sel);
  const esc = (value) => String(value == null ? "" : value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const money = (cents) => (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
  const date = (iso) => iso ? new Date(iso.length === 10 ? iso + "T12:00:00Z" : iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "";
  // Monthly amount, with pet rent shown on its own when there is any.
  const monthlyLine = (t) => t.pet_rent_cents > 0 ? `Rent ${money(t.rent_cents + t.pet_rent_cents)} (${money(t.rent_cents)} rent and ${money(t.pet_rent_cents)} pet rent)` : `Rent ${money(t.rent_cents)}`;
  const ordinal = (n) => n + (["th", "st", "nd", "rd"][(n % 100 - 20) % 10] || ["th", "st", "nd", "rd"][n % 100] || "th");

  const SESSION_KEY = "cbp_account_session";
  const local = ["localhost", "127.0.0.1"].includes(location.hostname);
  const endpoint = () => (local ? "http://localhost:8004/exec" : (window.SITE_CONFIG || {}).formsEndpoint);

  const stored = {
    get() { try { return localStorage.getItem(SESSION_KEY) || ""; } catch (error) { return ""; } },
    set(value) { try { localStorage.setItem(SESSION_KEY, value); } catch (error) { /* private browsing */ } },
    clear() { try { localStorage.removeItem(SESSION_KEY); } catch (error) { /* private browsing */ } }
  };

  async function api(name, params) {
    let response;
    try {
      response = await fetch(endpoint(), {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(Object.assign({ api: name, token: stored.get() }, params))
      });
    } catch (error) {
      throw new Error("We could not reach our server. Check your internet connection and try again.");
    }
    const body = await response.json().catch(() => ({}));
    if (body.signedOut) { stored.clear(); showSignIn(); throw new Error("signed out"); }
    if (!body.ok) throw new Error(body.error || "Something went wrong. Please try again.");
    return body;
  }

  // Files travel as base64 inside the JSON, and come back the same way.
  function readBase64(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).split(",")[1] || "");
      reader.onerror = () => reject(new Error("A selected file could not be read."));
      reader.readAsDataURL(file);
    });
  }

  function saveFile(result) {
    const bytes = Uint8Array.from(atob(result.data), (c) => c.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([bytes], { type: result.type || "application/octet-stream" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = result.name || "download";
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }

  const APP_STATUS = {
    received: ["Received", "We have your application and will start screening."],
    screening: ["Screening", "We are checking your ID, income, rental history and credit report. The landlord may also have questions or want to speak with you before deciding. If so, we email you the next steps."],
    more_info: ["We need something from you", "Check your email for what we need."],
    approved: ["Approved", "Your lease and move-in documents go in Documents as soon as they are ready."],
    declined: ["Not approved", "We emailed you the reasons in writing and how to dispute a report."],
    withdrawn: ["Withdrawn", "This application is closed."]
  };
  const REPAIR_STATUS = { new: "Received", scheduled: "Scheduled", in_progress: "In progress", done: "Done", closed: "Closed" };
  // Badge colours follow the state: green when approved or done, amber when we need something, red when declined.
  const appBadge = (status) => ({ approved: "a-badge-success", more_info: "a-badge-warning", declined: "a-badge-error" })[status] || "";
  const repairBadge = (status) => ["done", "closed"].includes(status) ? "a-badge-success" : "";
  const LEVEL = { emergency: "Emergency", urgent: "Urgent", routine: "Routine" };
  const levelBadge = (priority) => ({ emergency: "a-badge-error", urgent: "a-badge-warning" })[priority] || "";
  const docsLink = `<a href="#documents">Open your documents</a>`;
  // Before move-in, approval holds only once the move-in total is paid in full.
  const conditional = (t) => t.status === "upcoming" && t.move_in_left_cents > 0;
  const conditionalText = (t) => `Your approval is conditional until your move-in total of ${money(t.move_in_total_cents)} is paid in full by ${date(t.move_in_due_date)}. Once it is paid and the lease is signed, your lease starts on ${date(t.lease_start)}.`;
  const moveInBadge = (t) => t.move_in_left_cents <= 0 ? `<span class="a-badge a-badge-success">Paid</span>`
    : t.move_in_left_cents < t.move_in_total_cents ? `<span class="a-badge a-badge-warning">Part paid</span>` : `<span class="a-badge a-badge-warning">Unpaid</span>`;
  // A ready-to-send email asking the office to add payment details to the account.
  const detailsRequest = (address) => "mailto:info@coldwellpropertyhub.com?subject=" + encodeURIComponent("Payment details for " + address) +
    "&body=" + encodeURIComponent(`Hello,\n\nPlease add the payment details for my move-in funds to my tenant account.\n\nName: ${me.user.name || ""}\nEmail: ${me.user.email}\nHome: ${address}\n\nThank you.`);
  const METHOD = { ach: "Bank transfer (ACH)", wire: "Wire", cashiers_check: "Cashier's check", money_order: "Money order", check: "Check", other: "Other" };

  let me = null;

  function showSignIn() {
    $("#loading").hidden = true;
    $("#tabs").hidden = true;
    $("#sign-out").hidden = true;
    document.querySelectorAll("[data-view]").forEach((v) => { v.hidden = true; });
    $("#signin").hidden = false;
  }

  $("#signin-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = event.target.querySelector("button");
    const error = $("#signin-error");
    error.hidden = true;
    button.disabled = true;
    try {
      await api("request", { email: $("#signin-email").value });
      event.target.hidden = true;
      $("#signin-sent").hidden = false;
      $("#signin-sent").focus();
    } catch (err) {
      error.textContent = err.message;
      error.hidden = false;
    } finally { button.disabled = false; }
  });

  $("#sign-out").addEventListener("click", () => {
    stored.clear();
    location.hash = "";
    location.reload();
  });

  /* Views */
  function renderHome() {
    const parts = [`<h1>Hello${me.user.name ? ", " + esc(me.user.name.split(" ")[0]) : ""}</h1>`];
    const t = me.tenancy;
    if (t && conditional(t)) parts.push(`<p class="a-notice a-notice-warning">${conditionalText(t)}</p>`);
    if (t) {
      parts.push(`<div class="a-grid">
        <div class="a-card"><p class="a-muted a-small">Your home</p><p><strong>${esc(t.address)}</strong></p><p class="a-small a-muted">${monthlyLine(t)}, due on the ${ordinal(t.due_day)} of each month</p>${t.status === "upcoming" && t.lease_start ? `<p class="a-small"><span class="a-badge">Lease starts ${date(t.lease_start)}</span></p>` : ""}</div>
        ${t.status === "upcoming" && t.move_in_total_cents > 0
          ? `<div class="a-card"><p class="a-muted a-small">Move-in total due ${moveInBadge(t)}</p><p class="a-stat">${money(t.move_in_left_cents)}</p><p class="a-small">${t.move_in_left_cents > 0 ? `Due by ${date(t.move_in_due_date)}. Your first month and security deposit.` : "Paid in full. Thank you."}${t.next_rent_date ? ` Your next rent is due ${date(t.next_rent_date)}.` : ""}</p><a href="#payments">How to pay</a></div>`
          : `<div class="a-card"><p class="a-muted a-small">Balance due now</p><p class="a-stat">${money(Math.max(t.balance_cents, 0))}</p>${t.next_due_cents > 0 ? `<p class="a-small">Next: ${money(t.next_due_cents)} due ${date(t.next_due_date)}</p>` : ""}<a href="#payments">Payment details and receipts</a></div>`}
        <div class="a-card"><p class="a-muted a-small">Open repair requests</p><p class="a-stat">${t.open_repairs}</p><a href="#repairs">Report a repair</a></div>
      </div>`);
      if (t.status === "upcoming" && t.utility_guide_url) parts.push(`<div class="a-card"><h2>Set up your utilities</h2><p>Your lease says which utilities you put in your name. ${t.utility_book_by ? `Book them by <strong>${date(t.utility_book_by)}</strong> so they are on when you move in.` : "Book them about two weeks before you move in."}</p><a href="${esc(t.utility_guide_url)}" target="_blank" rel="noopener">See which companies serve your home</a></div>`);
    }
    const open = me.applications.filter((a) => !["declined", "withdrawn"].includes(a.status));
    if (open.length) {
      parts.push(`<div class="a-card"><h2>Your application</h2>${open.map((a) => `<p><strong>${esc(a.address || a.listing_id || a.reference)}</strong> <span class="a-badge ${appBadge(a.status)}">${esc(APP_STATUS[a.status][0])}</span></p><p class="a-small a-muted">${esc(APP_STATUS[a.status][1])}${a.status === "approved" ? " " + docsLink + "." : ""}</p>`).join("")}<a href="#application">See every step</a></div>`);
      // Before a lease exists, applicants see what comes next and how they will hear about it.
      if (!t) parts.push(`<div class="a-card"><h2>What happens next</h2><ol class="a-timeline">
          <li><strong>Screening.</strong> We check your ID, income, rental history and credit report.</li>
          <li><strong>Decision.</strong> We compare the results with our written criteria and email you with a decision or a question, usually within 1 to 3 business days. The landlord may also have questions or want to speak with you before deciding, often by phone. If so, we email you the next steps, so keep an eye on your inbox and spam folder.</li>
          <li><strong>If approved.</strong> Your lease and move-in documents appear under Documents, and this account becomes your tenant account, with your move-in total and how to pay.</li>
        </ol><p class="a-small a-muted">Every change also shows here. Questions? Email info@coldwellpropertyhub.com.</p></div>`);
    }
    if (!t && !me.applications.length) parts.push(`<div class="a-card"><p>Nothing here yet. When you apply for a home or sign a lease with us, it shows up here.</p></div>`);
    return parts.join("");
  }

  function renderApplication() {
    if (!me.applications.length) return `<h1>Application</h1><div class="a-card"><p>You have no applications yet.</p></div>`;
    return `<h1>Application</h1>` + me.applications.map((a) => {
      const [label, help] = APP_STATUS[a.status];
      return `<div class="a-card">
        <h2>${esc(a.address || a.listing_id || "Your application")}</h2>
        <p><span class="a-badge ${appBadge(a.status)}">${esc(label)}</span></p>
        <p class="a-muted">${esc(help)}${a.status === "approved" ? " " + docsLink + "." : ""}</p>${a.status === "approved" && me.tenancy && conditional(me.tenancy) ? `<p class="a-notice a-notice-warning a-small">${conditionalText(me.tenancy)}</p>` : ""}
        <p class="a-small a-muted">Reference ${esc(a.reference)}, sent ${date(a.submitted_at)}</p>
        <h3>Steps so far</h3>
        <ul class="a-timeline">${a.events.map((e) => `<li><strong>${esc((APP_STATUS[e.status] || [e.status])[0])}</strong> <span class="a-small a-muted">${date(e.created_at)}</span>${e.note ? `<br><span class="a-small">${esc(e.note)}</span>` : ""}${e.status === "approved" ? `<br><span class="a-small">${docsLink}</span>` : ""}</li>`).join("")}</ul>
      </div>`;
    }).join("");
  }

  async function renderPayments() {
    const data = await api("payments");
    if (!data.tenancy) return `<h1>Payments</h1><div class="a-card"><p>Payments open once your lease is set up.</p></div>`;
    const i = data.instructions;
    const row = (label, value) => value ? `<dt>${label}</dt><dd>${esc(value)}</dd>` : "";
    const details = i ? `<dl class="a-details">
        ${row("Account holder", i.account_holder)}${row("Bank", i.bank_name)}${row("Routing number", i.routing_number)}${row("Account number", i.account_number)}
        ${row("Wire instructions", i.wire_instructions)}${row("Checks payable to", i.check_payable_to)}${row("Mail checks to", i.check_mail_address)}${row("Notes", i.notes)}
      </dl><p class="a-small a-muted">Last updated ${date(i.updated_at)}.</p>` : `<p>Your payment details are not in your account yet. Email us and we will add them.</p>
        <p><a class="a-btn a-btn-primary" href="${detailsRequest(data.tenancy.address)}">Email us for payment details</a></p>`;
    const t = data.tenancy;
    const rentLine = `${monthlyLine(t)} is due on the ${ordinal(t.due_day)} of each month. Pay by bank transfer (ACH), wire, cashier's check or money order.`;
    const deposits = [["Security deposit", t.deposit_cents], ["Pet deposit", t.pet_deposit_cents]].filter((d) => d[1] > 0);
    let intro = `<p>${rentLine}</p>`;
    if (t.status === "upcoming") {
      const moveIn = data.charges.filter((c) => !t.lease_start || c.due_date <= t.lease_start).sort((a, b) => a.due_date.localeCompare(b.due_date));
      const total = moveIn.reduce((sum, c) => sum + c.amount_cents, 0);
      const paid = data.payments.reduce((sum, p) => sum + p.amount_cents, 0);
      if (total > 0) intro = `<p>Your move-in total is <strong>${money(total)}</strong>, due by ${date(moveIn[0].due_date)}.</p>
        <table class="a-table"><tbody>${moveIn.map((c) => `<tr><td>${esc(c.description || c.kind)}</td><td>${money(c.amount_cents)}</td></tr>`).join("")}
        ${paid > 0 ? `<tr><td>Paid so far</td><td>${money(paid)}</td></tr><tr><th>Left to pay</th><th>${money(Math.max(total - paid, 0))}</th></tr>` : `<tr><th>Total</th><th>${money(total)}</th></tr>`}</tbody></table>`;
    }
    return `<h1>Payments</h1>
      <div class="a-card"><h2>How to pay</h2>
        ${intro}
        ${details}
        ${t.status === "upcoming" ? `<p>After you move in, ${rentLine.charAt(0).toLowerCase() + rentLine.slice(1)}</p>` : ""}
        <p class="a-small">Paid? <a href="#documents">Upload your payment confirmation</a> under Documents so we can match it. Your payment shows below once the funds reach us.</p>
        <p class="a-small a-muted">If you have any questions about these details or a payment, contact us at <a href="mailto:info@coldwellpropertyhub.com">info@coldwellpropertyhub.com</a>.</p>
      </div>
      ${deposits.length ? `<div class="a-card"><h2>Deposits on your lease</h2><table class="a-table"><tbody>${deposits.map((d) => `<tr><td>${d[0]}</td><td>${money(d[1])}</td></tr>`).join("")}</tbody></table><p class="a-small a-muted">We hold deposits until you move out, then return them or send an itemized list of any deductions within the time your state's law sets.</p></div>` : ""}
      <div class="a-card"><h2>Payments received</h2>${data.payments.length ? `<table class="a-table"><thead><tr><th>Date</th><th>Amount</th><th>Method</th><th>Receipt</th></tr></thead><tbody>
        ${data.payments.map((p) => `<tr><td>${date(p.received_date)}</td><td>${money(p.amount_cents)}</td><td>${esc(METHOD[p.method] || p.method)}</td><td>${esc(p.receipt_number)}</td></tr>`).join("")}
      </tbody></table>` : `<p class="a-muted">No payments recorded yet. Payments show here once we receive them.</p>`}</div>
      <div class="a-card"><h2>Charges</h2>${data.charges.length ? `<table class="a-table"><thead><tr><th>Due</th><th>Item</th><th>Amount</th></tr></thead><tbody>
        ${data.charges.map((c) => `<tr><td>${date(c.due_date)}</td><td>${esc(c.description || c.kind)}</td><td>${money(c.amount_cents)}</td></tr>`).join("")}
      </tbody></table>` : `<p class="a-muted">No charges yet.</p>`}</div>`;
  }

  async function renderRepairs() {
    const data = await api("repairs");
    const list = data.requests.length ? data.requests.map((r) => `<div class="a-card">
        <p><strong>${esc(r.id)}</strong> <span class="a-badge ${levelBadge(r.priority)}">${esc(LEVEL[r.priority] || r.priority)}</span> <span class="a-badge ${repairBadge(r.status)}">${esc(REPAIR_STATUS[r.status] || r.status)}</span> <span class="a-small a-muted">${date(r.created_at)}</span></p>
        <p>${esc(r.description)}</p>
        ${r.photos.length ? `<div class="a-photo-links">${r.photos.map((p, index) => `<button class="a-link-button" type="button" data-photo="${esc(p.id)}" data-repair="${esc(r.id)}">Photo ${index + 1}</button>`).join(" ")}</div>` : ""}
        ${r.updates.length ? `<ul class="a-timeline">${r.updates.map((u) => `<li><span class="a-small a-muted">${date(u.created_at)}</span> ${esc(u.note || REPAIR_STATUS[u.status] || "")}</li>`).join("")}</ul>` : ""}
      </div>`).join("") : `<p class="a-muted">No repair requests yet.</p>`;
    return `<h1>Repairs</h1>
      <div class="a-card"><h2>Report a repair</h2>
        <form id="repair-form" novalidate>
          <p class="a-notice a-notice-error">If anyone is in danger, call 911 first.</p>
          <fieldset><legend>How urgent is it?</legend>
            <label class="a-choice"><input type="radio" name="priority" value="emergency"> <span><strong>Emergency: danger to people or the home right now.</strong> Fire or smoke, a gas smell, a carbon monoxide alarm going off, flooding or a burst pipe, sewage coming up into the home, no water at all, no heat when it is below 55°F outside, no air conditioning when it is 90°F or hotter outside, no power anywhere in the home, sparks or a burning smell from wiring, a ceiling or wall coming down, or an outside door or ground floor window that will not lock. We reply within 1 hour and send help the same day.</span></label>
            <label class="a-choice"><input type="radio" name="priority" value="urgent"> <span><strong>Urgent: hard to live with, but nobody is in danger.</strong> No hot water, heating or air conditioning not working in milder weather, a leak that is not flooding, the only toilet not working, a fridge or stove not working, a smoke or carbon monoxide alarm that does not work, mice, rats, roaches or bed bugs, part of the home without power, or a broken window. We reply within 24 hours and fix it within 72 hours.</span></label>
            <label class="a-choice"><input type="radio" name="priority" value="routine"> <span><strong>Routine: everything else.</strong> A dripping tap, a slow drain, a toilet that keeps running, a sticking door or window, a loose cabinet or handle, a light fitting, or an appliance that works but not well. We reply within 3 business days and fix it within 14 days.</span></label>
          </fieldset>
          <p class="a-small a-muted">Not sure? Choose the higher level. We change it if needed.</p>
          ${data.state_note ? `<p class="a-notice a-notice-warning a-small">In your state: ${esc(data.state_note)}</p>` : ""}
          <p class="a-notice a-notice-error" id="emergency-help" role="alert" hidden>If anyone is in danger, call 911 now. If you smell gas, leave the home with everyone in it and call your gas company or 911 from outside. For a carbon monoxide alarm, get everyone into fresh air and call 911. Then send this request, or email maintenance@coldwellpropertyhub.com with EMERGENCY in the subject.</p>
          <div class="a-field"><label for="repair-category">What kind of problem?</label>
            <select id="repair-category" name="category">
              <option value="plumbing">Plumbing or leaks</option><option value="electrical">Electrical</option><option value="heating_cooling">Heating or air conditioning</option>
              <option value="appliance">Appliance</option><option value="doors_locks">Doors, windows or locks</option><option value="pests">Pests</option>
              <option value="roof_leak">Roof or ceiling leak</option><option value="other">Something else</option>
            </select></div>
          <div class="a-field"><label for="repair-description">What is wrong, and where in the home?</label><textarea id="repair-description" name="description" maxlength="4000" required></textarea></div>
          <fieldset><legend>Can we enter if you are not home?</legend>
            <label class="a-choice"><input type="radio" name="entry_permission" value="yes" checked> Yes, with the usual written notice</label>
            <label class="a-choice"><input type="radio" name="entry_permission" value="call_first"> Contact me first</label>
          </fieldset>
          <div class="a-field"><label for="repair-photos">Photos (optional, up to 5)</label><input id="repair-photos" name="photos" type="file" accept="image/jpeg,image/png,image/heic,image/heif,.heic,.heif" multiple><p class="a-small a-muted">JPG, PNG or HEIC, up to 10 MB each.</p></div>
          <p class="a-notice a-notice-error" id="repair-error" role="alert" hidden></p>
          <button class="a-btn a-btn-primary" type="submit">Send repair request</button>
        </form>
        <p class="a-notice a-notice-success" id="repair-done" hidden tabindex="-1"></p>
      </div>
      <h2>Your requests</h2>${list}`;
  }

  // Photos and documents are fetched with the session and saved from the page, so no file link ever works without signing in.
  function bindDownloads(root) {
    root.querySelectorAll("[data-photo]").forEach((button) => button.addEventListener("click", async () => {
      button.disabled = true;
      try { saveFile(await api("photo", { repair: button.dataset.repair, id: button.dataset.photo })); }
      catch (err) { if (err.message !== "signed out") alert(err.message); }
      finally { button.disabled = false; }
    }));
    root.querySelectorAll("[data-document]").forEach((button) => button.addEventListener("click", async () => {
      button.disabled = true;
      try { saveFile(await api("document", { id: button.dataset.document })); }
      catch (err) { if (err.message !== "signed out") alert(err.message); }
      finally { button.disabled = false; }
    }));
  }

  function bindRepairs() {
    const form = $("#repair-form");
    if (!form) return;
    form.addEventListener("change", () => { $("#emergency-help").hidden = form.priority.value !== "emergency"; });
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const button = form.querySelector("button[type=submit]");
      const error = $("#repair-error");
      error.hidden = true;
      button.disabled = true;
      try {
        const photos = [...form.photos.files];
        const allowed = ["image/jpeg", "image/jpg", "image/png", "image/heic", "image/heif"];
        if (photos.length > 5 || photos.some((file) => file.size > 10 * 1024 * 1024 || (!allowed.includes(file.type) && !(!file.type && /\.(heic|heif)$/i.test(file.name))))) throw new Error("Choose up to 5 JPG, PNG or HEIC photos, no more than 10 MB each.");
        const result = await api("repair_new", {
          priority: form.priority.value, category: form.category.value, description: form.description.value, entry_permission: form.entry_permission.value
        });
        for (const file of photos) {
          await api("repair_photo", { repair: result.id, name: file.name, type: file.type, data: await readBase64(file) });
        }
        form.hidden = true;
        const done = $("#repair-done");
        done.textContent = `Request ${result.id} sent. Our maintenance team has it and will update you here.`;
        done.hidden = false;
        done.focus();
      } catch (err) {
        error.textContent = err.message;
        error.hidden = false;
      } finally { button.disabled = false; }
    });
  }

  async function renderNotices() {
    const data = await api("notices");
    return `<h1>Notices</h1>` + (data.notices.length ? data.notices.map((n) => `<div class="a-card"><h2>${esc(n.title)}</h2><p class="a-small a-muted">${date(n.created_at)}</p><p>${esc(n.body).replace(/\n/g, "<br>")}</p></div>`).join("") : `<div class="a-card"><p class="a-muted">No notices yet.</p></div>`);
  }

  async function renderDocuments() {
    const data = await api("documents");
    const upload = me.tenancy ? `<div class="a-card"><h2>Upload signed documents or proof of payment</h2>
        <p>Download your lease, the repairs and emergencies addendum and, if you have a pet, your pet agreement from the list above. Sign each one electronically, or print it and sign it in ink, then upload each signed copy here. Every adult on the lease signs. We sign for the firm and add the fully signed copies to this page.</p>
        <p>After you pay, you can also upload your payment confirmation, such as a transfer or wire confirmation or a photo of the cashier's check. It helps us match your payment. Your balance changes once the funds reach us and we record them.</p>
        <form id="lease-form" novalidate>
          <div class="a-field"><label for="lease-kind">Which document?</label><select id="lease-kind" name="kind"><option value="lease">Signed lease</option><option value="pet_agreement">Signed pet agreement</option><option value="repairs_addendum">Signed repairs and emergencies addendum</option><option value="payment_proof">Proof of payment</option></select></div>
          <div class="a-field"><label for="lease-file">File (PDF, JPG or PNG, up to 10 MB)</label><input id="lease-file" name="file" type="file" accept="application/pdf,image/jpeg,image/png" required></div>
          <p class="a-notice a-notice-error" id="lease-error" role="alert" hidden></p>
          <button class="a-btn a-btn-primary" type="submit">Upload</button>
        </form>
        <p class="a-notice a-notice-success" id="lease-done" hidden tabindex="-1"></p>
      </div>` : "";
    return `<h1>Documents</h1><div class="a-card">` + (data.documents.length
      ? `<ul class="a-timeline">${data.documents.map((d) => `<li><button class="a-link-button" type="button" data-document="${esc(d.id)}">${esc(d.title)}</button> <span class="a-small a-muted">${date(d.created_at)}${d.mine ? " · You uploaded this" : ""}</span></li>`).join("")}</ul>`
      : `<p class="a-muted">Your lease, move-in checklist and other documents show here once we add them.</p>`) + `</div>` + upload;
  }

  function bindDocuments() {
    const form = $("#lease-form");
    if (!form) return;
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const button = form.querySelector("button[type=submit]");
      const error = $("#lease-error");
      error.hidden = true;
      button.disabled = true;
      try {
        const file = form.file.files[0];
        if (!file || !["application/pdf", "image/jpeg", "image/png"].includes(file.type) || file.size > 10 * 1024 * 1024) throw new Error("Choose a PDF, JPG or PNG up to 10 MB.");
        await api("upload", { kind: form.kind.value, name: file.name, type: file.type, data: await readBase64(file) });
        const label = form.kind.options[form.kind.selectedIndex].text.toLowerCase();
        const proof = form.kind.value === "payment_proof";
        form.reset();
        const done = $("#lease-done");
        done.textContent = proof ? "Thank you. We have your proof of payment and will record the payment once the funds reach us." : `Thank you. We have your ${label} and will add the fully signed copy here. Upload the next one the same way.`;
        done.hidden = false;
        done.focus();
      } catch (err) {
        error.textContent = err.message;
        error.hidden = false;
      } finally { button.disabled = false; }
    });
  }

  const VIEWS = { home: renderHome, application: renderApplication, payments: renderPayments, repairs: renderRepairs, notices: renderNotices, documents: renderDocuments };

  async function route() {
    if (!me) return;
    let name = (location.hash || "#home").slice(1);
    if (!VIEWS[name]) name = "home";
    document.querySelectorAll("#tabs a").forEach((a) => a.setAttribute("aria-current", a.getAttribute("href") === "#" + name ? "page" : "false"));
    document.querySelectorAll("[data-view]").forEach((v) => { v.hidden = v.id !== "view-" + name; });
    const view = $("#view-" + name);
    view.innerHTML = `<p class="a-muted">Loading…</p>`;
    try {
      view.innerHTML = await VIEWS[name]();
      bindDownloads(view);
      if (name === "repairs") bindRepairs();
      if (name === "documents") bindDocuments();
    } catch (err) {
      if (err.message !== "signed out") view.innerHTML = `<p class="a-notice a-notice-error">${esc(err.message)}</p>`;
    }
  }

  async function start() {
    if (!stored.get()) { showSignIn(); return; }
    try { me = await api("me"); } catch { return; }
    $("#loading").hidden = true;
    $("#sign-out").hidden = false;
    $("#tabs").hidden = false;
    // Applicants see the Application tab; tenants see payments, repairs and notices.
    document.querySelectorAll("#tabs [data-for]").forEach((a) => {
      a.hidden = a.dataset.for === "tenant" ? !me.tenancy : !me.applications.length;
    });
    window.addEventListener("hashchange", route);
    route();
  }

  start();
})();

/* The page the emailed sign-in link opens. Opening it only shows a button, because mail scanners open links on their own.
   Pressing the button spends the link and stores the session for 30 days. */
(function () {
  "use strict";
  const $ = (selector) => document.querySelector(selector);
  const local = ["localhost", "127.0.0.1"].includes(location.hostname);
  const endpoint = local ? "http://localhost:8004/exec" : (window.SITE_CONFIG || {}).formsEndpoint;
  const token = new URLSearchParams(location.search).get("t") || "";

  if (!/^[A-Za-z0-9_-]{20,100}$/.test(token)) { $("#bad").hidden = false; return; }
  $("#ready").hidden = false;

  $("#continue").addEventListener("click", async (event) => {
    const button = event.currentTarget;
    const error = $("#verify-error");
    error.hidden = true;
    button.disabled = true;
    try {
      const response = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ api: "verify", link: token }) });
      const body = await response.json().catch(() => ({}));
      if (!body.ok) {
        $("#ready").hidden = true;
        $("#bad").hidden = false;
        return;
      }
      try { localStorage.setItem("cbp_account_session", body.session); } catch (e) { /* private browsing */ }
      location.replace("/account/");
    } catch (err) {
      error.textContent = "We could not reach our server. Check your internet connection and try again.";
      error.hidden = false;
      button.disabled = false;
    }
  });
})();

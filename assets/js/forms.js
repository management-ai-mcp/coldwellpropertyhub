(function () {
  "use strict";

  const config = window.SITE_CONFIG || {};
  const placeholder = (value) => !value || /^\[.*\]$/.test(value);
  function formValues(form) {
    const values = {};
    new FormData(form).forEach((value, key) => {
      if (!(value instanceof File)) values[key] = value;
    });
    return values;
  }

  function readFile(file, field) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve({ field, name: file.name, type: file.type, data: reader.result });
      reader.onerror = () => reject(new Error("A selected file could not be read."));
      reader.readAsDataURL(file);
    });
  }

  // The backend accepts up to 10 MB per file and 30 MB per application.
  const MAX_FILE = 10 * 1024 * 1024, MAX_TOTAL = 30 * 1024 * 1024;
  function tooBig(message) { const e = new Error(message); e.userMessage = message; return e; }

  async function filesFor(form) {
    const pending = [];
    let total = 0;
    form.querySelectorAll('input[type="file"][name]').forEach((input) => {
      Array.from(input.files || []).forEach((file) => {
        if (file.size > MAX_FILE) throw tooBig(`${file.name} is larger than 10 MB. Please upload a smaller file or a photo of the page.`);
        total += file.size;
        pending.push(readFile(file, input.name));
      });
    });
    if (total > MAX_TOTAL) throw tooBig("Your files add up to more than 30 MB. Please upload smaller files.");
    return Promise.all(pending);
  }

  const HELP = " If it keeps happening, email info@coldwellpropertyhub.com.";

  function showError(form, message, kind) {
    const node = form.querySelector("[data-form-error]");
    if (!node) return;
    node.textContent = message;
    node.dataset.kind = kind || "";
    node.hidden = false;
    node.classList.add("form-error");
    node.focus({ preventScroll: true });
    node.scrollIntoView({ block: "center", behavior: "smooth" });
  }

  // Native checks first: every missing or wrong answer is outlined, and the browser names the first one beside it.
  function checkFields(form) {
    form.classList.add("was-checked");
    if (form.checkValidity()) return true;
    showError(form, "Some answers are missing or not filled in correctly. They are outlined in red.", "fields");
    const first = Array.from(form.querySelectorAll(":invalid")).find((field) => field.offsetParent !== null || field.type === "file");
    if (first) { first.scrollIntoView({ block: "center" }); first.reportValidity(); }
    return false;
  }

  function userError(message) { const e = new Error(message); e.userMessage = message; return e; }

  async function submit(form, options) {
    const settings = options || {};
    const button = settings.button || form.querySelector('button[type="submit"]');
    const oldText = button ? button.textContent : "";
    const error = form.querySelector("[data-form-error]");
    if (button && button.disabled) return { ok: false };
    if (error) error.hidden = true;
    if (!settings.skipFieldCheck && !checkFields(form)) return { ok: false };
    if (button) { button.disabled = true; button.textContent = "Sending..."; }
    try {
      if (placeholder(config.formsEndpoint)) {
        if (settings.onSuccess) settings.onSuccess({ prototype: true });
        return { ok: true, prototype: true };
      }
      const payload = Object.assign(formValues(form), settings.extra || {}, {
        form: settings.form || form.dataset.backendForm
      });
      if (payload.form === "application") payload.files = await filesFor(form);
      let response;
      try {
        response = await fetch(config.formsEndpoint, {
          method: "POST",
          headers: { "Content-Type": "text/plain;charset=utf-8" },
          body: JSON.stringify(payload)
        });
      } catch (networkError) {
        throw userError("We could not reach our server. Check your internet connection and try again." + HELP);
      }
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.ok) throw userError((result.error || "Your form was not sent. Please try again.") + HELP);
      if (settings.onSuccess) settings.onSuccess(result);
      return result;
    } catch (err) {
      showError(form, (err && err.userMessage) || "Your form was not sent. Please try again." + HELP, err && err.kind);
      return { ok: false };
    } finally {
      if (button) { button.disabled = false; button.textContent = oldText; }
    }
  }

  // Once someone has pressed Send, take the summary message away as soon as every answer is filled in.
  function bindRecheck(form) {
    const recheck = () => {
      const error = form.querySelector("[data-form-error]");
      if (form.classList.contains("was-checked") && error && error.dataset.kind === "fields" && form.checkValidity()) error.hidden = true;
    };
    form.addEventListener("input", recheck);
    form.addEventListener("change", recheck);
  }

  function bindSimple(form) {
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      submit(form, {
        onSuccess: () => {
          // Swap the form for its thank-you block so a sent form cannot be sent again by mistake.
          const done = document.getElementById(form.dataset.successTarget);
          form.reset();
          Array.from(form.children).forEach((child) => { if (child !== done) child.hidden = true; });
          if (done) { done.hidden = false; done.focus(); }
        }
      });
    });
  }

  // List the chosen file names under each file input so people can see the upload took.
  function bindFileLists() {
    document.querySelectorAll('input[type="file"]').forEach((input) => {
      const list = document.createElement("p");
      list.className = "small file-list";
      list.setAttribute("aria-live", "polite");
      list.hidden = true;
      input.after(list);
      input.addEventListener("change", () => {
        const names = Array.from(input.files || []).map((file) => file.name);
        list.textContent = names.length ? "Added: " + names.join(", ") : "";
        list.hidden = !names.length;
      });
    });
  }

  window.SiteForms = { submit, checkFields, showError };
  document.addEventListener("DOMContentLoaded", () => {
    bindFileLists();
    document.querySelectorAll("form[data-backend-form][data-success-target]").forEach(bindSimple);
    document.querySelectorAll("form[data-backend-form]").forEach(bindRecheck);
  });
})();

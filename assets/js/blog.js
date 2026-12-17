// Topic filter on the blog index: shows the cards whose label matches the pressed button, and keeps the choice in ?topic= so a filtered view can be shared.
(function () {
  const group = document.querySelector('[aria-label="Filter by topic"]');
  if (!group) return;
  const buttons = [...group.querySelectorAll("button")];
  const cards = [...document.querySelectorAll(".blog-card")];
  const slug = (text) => text.trim().toLowerCase().replace(/\s+/g, "-");
  const labelOf = (card) => slug((card.querySelector(".overline") || {}).textContent || "");

  function show(topic, remember) {
    const known = buttons.some((button) => slug(button.textContent) === topic);
    const active = known ? topic : "all";
    buttons.forEach((button) => button.setAttribute("aria-pressed", String(slug(button.textContent) === active)));
    cards.forEach((card) => { card.hidden = active !== "all" && labelOf(card) !== active; });
    if (remember) {
      const url = new URL(location.href);
      active === "all" ? url.searchParams.delete("topic") : url.searchParams.set("topic", active);
      history.replaceState(null, "", url);
    }
  }

  buttons.forEach((button) => button.addEventListener("click", () => show(slug(button.textContent), true)));
  show(new URLSearchParams(location.search).get("topic") || "all", false);
})();

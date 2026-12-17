// Location search for the search boxes on the home, rent and buy pages.
// A visitor can type a city, a ZIP code, an address, a state code ("TX") or a state name ("Texas"),
// in any mix ("Dallas, Texas"). The suggestion lists and the "Browse by city" links are built from
// the homes in window.LISTINGS, so a new state or city shows up as soon as its first home is listed.
(function () {
  const STATES = {
    AL: "Alabama", AK: "Alaska", AZ: "Arizona", AR: "Arkansas", CA: "California", CO: "Colorado",
    CT: "Connecticut", DE: "Delaware", DC: "District of Columbia", FL: "Florida", GA: "Georgia",
    HI: "Hawaii", ID: "Idaho", IL: "Illinois", IN: "Indiana", IA: "Iowa", KS: "Kansas", KY: "Kentucky",
    LA: "Louisiana", ME: "Maine", MD: "Maryland", MA: "Massachusetts", MI: "Michigan", MN: "Minnesota",
    MS: "Mississippi", MO: "Missouri", MT: "Montana", NE: "Nebraska", NV: "Nevada", NH: "New Hampshire",
    NJ: "New Jersey", NM: "New Mexico", NY: "New York", NC: "North Carolina", ND: "North Dakota",
    OH: "Ohio", OK: "Oklahoma", OR: "Oregon", PA: "Pennsylvania", RI: "Rhode Island", SC: "South Carolina",
    SD: "South Dakota", TN: "Tennessee", TX: "Texas", UT: "Utah", VT: "Vermont", VA: "Virginia",
    WA: "Washington", WV: "West Virginia", WI: "Wisconsin", WY: "Wyoming",
  };
  // Longest names first, so "West Virginia" is found before "Virginia".
  const NAMES = Object.keys(STATES).map((code) => ({ code, name: STATES[code].toLowerCase() }))
    .sort((a, b) => b.name.length - a.name.length);
  const NAME_WORDS = new Set(NAMES.flatMap((s) => s.name.split(" ")));

  const words = (text) => String(text || "").toLowerCase().replace(/[^a-z0-9#\s-]/g, " ").split(/[\s-]+/).filter(Boolean);
  const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

  // True when the home matches everything typed. Each typed word must be a whole word of the
  // home's address, city, ZIP or state code, so "CA" no longer matches "Cactus Rd". The last word
  // may be unfinished ("Hous" for Houston, "Tex" for Texas) while the visitor is still typing.
  function match(home, query) {
    let q = " " + words(query).join(" ") + " ";
    if (!q.trim()) return true;
    const state = String(home.state || "").toUpperCase();
    // A full state name counts for homes in that state. Elsewhere its words are left to match
    // the city, so "Kansas City" still finds Kansas City, Missouri, and "New York" finds the city.
    for (const s of NAMES) {
      const re = new RegExp(" " + escape(s.name) + " ");
      if (re.test(q) && s.code === state) q = q.replace(re, " ");
    }
    const typed = q.split(" ").filter(Boolean);
    if (!typed.length) return true;
    const hay = words(`${home.address} ${home.city} ${home.zip} ${state}`);
    const stateName = words(STATES[state]);
    return typed.every((w, i) => {
      if (hay.includes(w)) return true;
      if (i !== typed.length - 1) return false;
      // Unfinished last word. A complete state code stays exact, so "CA" or "IN" never matches part of a street name.
      if (w.length < 3 && STATES[w.toUpperCase()]) return false;
      // A whole state-name word ("carolina") must come as the full name, so it can't pull in the other Carolina.
      return hay.some((h) => h.startsWith(w)) || (!NAME_WORDS.has(w) && stateName.some((h) => h.startsWith(w)));
    });
  }

  // Places that have homes, most homes first: states by full name, then "City, ST".
  function places(homes) {
    const count = (key) => homes.reduce((m, l) => (m[key(l)] = (m[key(l)] || 0) + 1, m), {});
    const rank = (m) => Object.keys(m).sort((a, b) => m[b] - m[a] || a.localeCompare(b));
    const states = rank(count((l) => l.state)).filter((c) => STATES[c]).map((c) => STATES[c]);
    const cities = rank(count((l) => `${l.city}, ${l.state}`));
    return { states, cities };
  }

  function option(value) {
    const o = document.createElement("option");
    o.value = value;
    return o;
  }

  // <datalist data-places="rent|sale|all|auto"> gets every state and city with homes of that kind ("auto" follows the page).
  // <div data-city-links="8"> gets links to the cities with the most homes.
  function fill() {
    const all = window.LISTINGS || [];
    const forSale = (l) => l.mode === "sale" || (l.forSale && l.ask);
    document.querySelectorAll("datalist[data-places]").forEach((list) => {
      const kind = list.dataset.places === "auto" ? (document.body.dataset.mode === "buy" ? "sale" : "rent") : list.dataset.places;
      const homes = kind === "rent" ? all.filter((l) => l.mode === "rent") : kind === "sale" ? all.filter(forSale) : all;
      const p = places(homes);
      list.replaceChildren(...p.states.concat(p.cities).map(option));
    });
    document.querySelectorAll("[data-city-links]").forEach((box) => {
      const p = places(all);
      const max = +box.dataset.cityLinks || 8;
      box.innerHTML = p.cities.slice(0, max).map((c) => {
        const hasRent = all.some((l) => l.mode === "rent" && `${l.city}, ${l.state}` === c);
        const href = (hasRent ? "/rent/" : "/buy/") + "?loc=" + encodeURIComponent(c).replace(/%20/g, "+");
        return `<a href="${href}"><svg class="icon" aria-hidden="true"><use href="/assets/icons.svg#pin"/></svg>${c.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</a>`;
      }).join("");
      const section = box.closest("section");
      if (section) section.hidden = !p.cities.length;
    });
  }

  window.Places = { match, places, STATES };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", fill);
  else fill();
})();

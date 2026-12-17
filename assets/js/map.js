// Maps for search, listing and contact pages: MapLibre with free OpenFreeMap tiles built from OpenStreetMap data.
// No key and no cookies. The library loads only on pages with a map, and the page still works if the map cannot load.
(function () {
  const LIB = "/assets/vendor/maplibre-gl-4.7.1/maplibre-gl";
  const STYLE = "https://tiles.openfreemap.org/styles/positron";
  let loading;

  function load() {
    if (window.maplibregl) return Promise.resolve(window.maplibregl);
    if (!loading) {
      loading = new Promise((resolve, reject) => {
        const css = document.createElement("link");
        css.rel = "stylesheet"; css.href = LIB + ".css";
        document.head.appendChild(css);
        const script = document.createElement("script");
        script.src = LIB + ".js";
        script.onload = () => resolve(window.maplibregl);
        script.onerror = reject;
        document.head.appendChild(script);
      });
    }
    return loading;
  }

  function fail(el) {
    el.classList.add("map-failed");
    const note = el.querySelector(".map-fallback");
    if (note) note.hidden = false;
  }

  // Returns the map, or null when the browser cannot draw it (no WebGL, or the library is blocked).
  async function create(el, options) {
    try {
      const gl = await load();
      const map = new gl.Map(Object.assign({ container: el, style: STYLE, attributionControl: { compact: true }, dragRotate: false, pitchWithRotate: false }, options));
      map.touchZoomRotate.disableRotation();
      map.addControl(new gl.NavigationControl({ showCompass: false }), "top-right");
      map.on("error", (e) => { if (e.error && /style/i.test(e.error.message || "")) fail(el); });
      return map;
    } catch (error) {
      fail(el);
      return null;
    }
  }

  // A pin on the map. With href it is a link, otherwise a plain marker.
  function pin(map, lng, lat, text, href, label) {
    const el = document.createElement(href ? "a" : "span");
    el.className = "pin";
    el.textContent = text;
    if (href) el.href = href;
    if (label) el.setAttribute("aria-label", label);
    return new window.maplibregl.Marker({ element: el, anchor: "bottom" }).setLngLat([lng, lat]).addTo(map);
  }

  window.SiteMap = { create, pin };
})();

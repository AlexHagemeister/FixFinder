// Real app parts on the stage. AppParts (app-parts.js) holds each Part's HTML as /parts renders it;
// app.css holds the app's styles, kept inside .app. A part is laid out at the app's own width and scaled up.
const Kit = (() => {
  // The part's HTML without the /parts heading and rule.
  function part(name) {
    const box = document.createElement("div");
    box.innerHTML = AppParts[name] || "";
    box.querySelectorAll(":scope > h2.ui-section, :scope > .ui-part-rule").forEach((n) => n.remove());
    return box;
  }
  // One piece of a part (a CSS selector inside it; nth picks among matches), as HTML.
  function piece(name, selector, nth = 0) {
    const found = part(name).querySelectorAll(selector)[nth];
    return found ? found.outerHTML : "";
  }
  // Wrap app HTML so the app's styles apply: laid out `width` px wide, drawn `scale` times larger.
  function app(html, { width = 390, scale = 2, id = "", cls = "" } = {}) {
    return `<div class="app-box ${cls}" ${id ? `id="${id}"` : ""} style="width:${width * scale}px"><div class="app" style="width:${width}px;transform:scale(${scale})"><div class="ui-screen">${html}</div></div></div>`;
  }
  // After the stage is filled, give each app box the height its scaled content needs.
  function settle(root = document) {
    root.querySelectorAll(".app-box").forEach((box) => {
      const inner = box.firstElementChild;
      const k = Number((inner.style.transform.match(/scale\(([\d.]+)\)/) || [0, 1])[1]);
      box.style.height = inner.offsetHeight * k + "px";
    });
  }
  // A part's first step: clear whatever was on stage before it, bring in its own layer, and set how bright the map is.
  function enterPart(tl, id, { map = 0.35, at = 0 } = {}) {
    tl.to(`.part:not(#${id}), #title, #street, #interviews, #unreported, #caption, #video-wrap`, { opacity: 0, duration: 0.4 }, at);
    tl.to("#m-city, #m-311, #m-orphans, #m-sf", { opacity: 0, duration: 0.4 }, at);
    tl.to("#" + id, { opacity: 1, duration: 0.4 }, at + 0.2);
    tl.to("#world", { opacity: map, duration: 0.6 }, at);
  }
  // One of the app's line icons by its name on /parts, as SVG at `size` px.
  function icon(name, size = 20) {
    const cell = [...part("Icons").querySelectorAll(".ui-icon-cell")].find((c) => c.textContent.trim() === name);
    if (!cell) return "";
    const svg = cell.querySelector("svg");
    svg.setAttribute("width", size); svg.setAttribute("height", size);
    return svg.outerHTML;
  }
  // Text that writes itself out. Safe when the timeline is jumped to its end: the last update writes it whole.
  function type(tl, id, text, at, dur, from = "") {
    const p = { n: 0 };
    tl.to(p, { n: text.length, duration: dur, ease: "none", onUpdate() {
      const e = document.getElementById(id);
      if (e) e.textContent = from + text.slice(0, Math.round(p.n));
    } }, at);
  }
  // A design principle named on stage: plain type that comes up, stays a few seconds and goes (it stays in a still).
  // The fade runs outside the click's build, so it never holds up the next press.
  function named(tl, sel, at) {
    tl.fromTo(sel, { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.5, ease: "power3.out" }, at);
    tl.call(() => { if (!Stage.STILL) gsap.to(sel, { opacity: 0, duration: 0.6, delay: 3.6, overwrite: "auto" }); }, null, at + 0.5);
  }
  return { part, piece, app, settle, enterPart, icon, type, named };
})();

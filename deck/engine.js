// The step engine for the presentation stage.
//
// A step has an arrival (a GSAP timeline built by `enter`) and optional resting loops (`rest`).
// Next: if an arrival is still playing, jump it to its finished state; otherwise start the next step.
// Back, and ?step=N, rebuild the stage from scratch and fast-forward every arrival up to that step,
// so every step has one fixed finished state no matter how you got there.
// ?still turns the loops off, for taking the PDF pages.
const Stage = (() => {
  const steps = [];
  const params = new URLSearchParams(location.search);
  const STILL = params.has("still");
  // The copy the team rehearses from is published as an artifact, which passes no ?query: it opens with the script
  // strip showing, keeps its place in a plain #page, and a click on the stage moves on (index.html sets the flag).
  const PUBLISHED = Boolean(window.STAGE_PUBLISHED);
  // A phone (touch screen): iPhone Safari reloads the page over and over when it runs out of memory, so on a phone
  // videos load only when their page plays, glow and blur effects are off (deck.css, body.phone), and a tap on the
  // left side goes back, since there is no ← key.
  const PHONE = matchMedia("(pointer: coarse)").matches;
  let current = -1;
  let arrival = null;
  let arriving = false;
  let loops = [];
  let ambient = [];
  let initialHTML = "";
  let onReset = () => {};

  const el = (id) => document.getElementById(id);

  function add(def) { steps.push(def); }

  // A step's name in the address bar: its storyboard number ("15-17"), which stays the same when steps before it merge.
  const label = (i) => (steps[i].n === undefined ? String(i) : String(steps[i].n).replace("\u2013", "-"));
  function find(name) {
    if (name === null || name === "") return 0;
    const i = steps.findIndex((_, k) => label(k) === String(name));
    return i >= 0 ? i : Number(name) || 0;
  }

  // A part puts its own layer on the stage (before the edge things), ahead of start().
  function mount(html) { el("hud").insertAdjacentHTML("beforebegin", html); }

  function stopLoops() {
    loops.forEach((l) => l.progress(0).kill());
    loops = [];
  }

  function startRest() {
    if (STILL) return;
    const s = steps[current];
    if (s && s.rest) loops = (s.rest() || []).filter(Boolean);
  }

  function build(i) {
    const tl = gsap.timeline({ paused: true });
    if (steps[i].enter) steps[i].enter(tl);
    return tl;
  }

  // The things at the stage's edges: the speaker's name, the step number, the task tag.
  function hud(live) {
    const s = steps[current];
    let speaker = "", task = "";
    for (let i = 0; i <= current; i++) {
      if (steps[i].speaker !== undefined) speaker = steps[i].speaker;
      if (steps[i].task !== undefined) task = steps[i].task;
    }
    const name = el("hud-name"), tag = el("hud-task"), num = el("hud-step");
    // Which click this is, out of how many, and what one more press brings (with the name of whoever takes over).
    num.textContent = s ? `${current + 1} / ${steps.length}` : "";
    const nx = steps[current + 1];
    el("hud-next").innerHTML = nx && nx.name ? `Next: ${nx.speaker && nx.speaker !== speaker ? `<b>${nx.speaker}</b> · ` : ""}${nx.name}` : "";
    const swap = (node, text) => {
      if (node.dataset.text === text) return;
      node.dataset.text = text;
      node.innerHTML = text;
      node.style.visibility = text ? "visible" : "hidden";
      if (live && text) gsap.fromTo(node, { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.5, ease: "power3.out" });
    };
    swap(name, speaker);
    swap(tag, task);
    el("hud-foot").style.visibility = speaker ? "visible" : "hidden";
    script();
    try {
      history.replaceState(null, "", PUBLISHED ? `#${label(current)}` : `?step=${label(current)}${STILL ? "&still" : ""}${scriptOn() ? "&script" : ""}`);
    } catch (e) { /* a sandboxed frame may refuse; the stage works without it */ }
  }

  // S shows what is said over the page on screen, in a strip under the stage. For rehearsal; off by default.
  // A speaker can also write their own wording for a page there. It is kept in this browser only (localStorage),
  // under the page's label, so it is still there after the stage is updated. Each one remembers the original line
  // it was written against, so the strip can say when that line has since changed.
  const scriptOn = () => document.body.classList.contains("script");
  const MINE_KEY = "fixfinder-stage-my-script-v1";
  let mine = {};
  try { mine = JSON.parse(localStorage.getItem(MINE_KEY)) || {}; } catch (e) { mine = {}; }
  const keepMine = () => { try { localStorage.setItem(MINE_KEY, JSON.stringify(mine)); return true; } catch (e) { return false; } };
  let showOrig = false, editing = false, showOld = false, saveFailed = false;

  const make = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
  const button = (text, on, cls = "") => {
    const b = make("button", "sb-btn " + cls, text);
    b.type = "button";
    b.addEventListener("click", (e) => { e.stopPropagation(); b.blur(); on(); });
    return b;
  };

  function script() {
    let bar = el("script-bar");
    if (!bar) { bar = document.createElement("div"); bar.id = "script-bar"; document.body.appendChild(bar); }
    const s = steps[current] || {};
    const key = label(current), my = mine[key];
    let who = "";
    for (let i = current; i >= 0 && !who; i--) if (steps[i].speaker !== undefined) who = steps[i].speaker;
    // Versions written for a page label the stage no longer has (pages merged or split since).
    const labels = steps.map((_, i) => label(i));
    const old = Object.keys(mine).filter((k) => !labels.includes(k));
    if (!old.length) showOld = false;

    bar.textContent = "";
    const head = make("p", "sb-head");
    head.appendChild(make("b", "", s.say ? who : "Nobody speaks"));
    head.appendChild(make("span", "", `page ${key} · ${current + 1} of ${steps.length} · ${editing && s.say ? "saved on this device only" : (PUBLISHED ? (PHONE ? "tap: next · tap left side: back · " : "→ or click: next · ←: back · ") : "") + "S hides this"}`));
    const tools = make("span", "sb-tools");
    head.appendChild(tools);
    bar.appendChild(head);

    if (showOld) {
      tools.appendChild(button("Back to this page", () => { showOld = false; script(); }));
      const list = make("div", "sb-old");
      old.forEach((k) => {
        const row = make("p", "");
        row.appendChild(make("b", "", `Page ${k} (no longer in the talk): `));
        row.appendChild(make("span", "", mine[k].text));
        row.appendChild(button("Remove", () => { delete mine[k]; keepMine(); script(); }));
        list.appendChild(row);
      });
      bar.appendChild(list);
      return;
    }

    const plain = (html) => { const d = document.createElement("div"); d.innerHTML = html || ""; return d.textContent; };
    const sayText = plain(s.say);
    if (!s.say) editing = false;
    const hasMine = Boolean(my && s.say);
    // The original is never replaced: a person's own wording sits under it, and the original can be shown or hidden.
    const origShown = !hasMine || showOrig || editing;

    let box = null, save = null;
    if (editing) {
      box = make("p", "sb-say sb-mine is-editing");
      box.contentEditable = "plaintext-only";
      if (box.contentEditable !== "plaintext-only") box.contentEditable = "true";
      box.spellcheck = true;
      box.textContent = my ? my.text : sayText;
      save = () => {
        const text = box.innerText.replace(/\r/g, "").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
        if (text && text.replace(/\s+/g, " ") !== sayText.replace(/\s+/g, " ").trim()) mine[key] = { text, original: s.say, saved: Date.now() }; else delete mine[key];
        saveFailed = !keepMine();
        editing = false; script();
      };
      box.addEventListener("click", (e) => e.stopPropagation());
      box.addEventListener("keydown", (e) => {
        e.stopPropagation();
        if (e.key === "Escape") { editing = false; script(); }
        else if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); save(); }
      });
      tools.appendChild(button("Cancel", () => { editing = false; script(); }));
      const saveBtn = button("Save", save, "is-main");
      saveBtn.title = "Saved on this device only";
      tools.appendChild(saveBtn);
    } else if (s.say) {
      if (saveFailed) tools.appendChild(make("span", "sb-note is-warn", "This browser would not save it"));
      else if (hasMine && plain(my.original) !== sayText) tools.appendChild(make("span", "sb-note is-warn", "The original changed after you wrote this"));
      if (hasMine) tools.appendChild(button(showOrig ? "Hide original" : "Show original", () => { showOrig = !showOrig; script(); }, showOrig ? "is-on" : ""));
      tools.appendChild(button(hasMine ? "Edit mine" : "Write my version", () => { editing = true; script(); }));
    }
    if (!editing && old.length) tools.appendChild(button(`${old.length} from an earlier version`, () => { showOld = true; script(); }));

    // The words sit in a body that scrolls. Their size is set once, by shrinking the original until it fits the strip
    // by itself; a person's own version uses that same size and never changes it, however long it gets.
    const body = make("div", "sb-body");
    bar.appendChild(body);
    const orig = make("p", "sb-say" + (s.say ? "" : " none"));
    orig.innerHTML = s.say || s.note || "";
    body.appendChild(orig);
    let size = Math.min(innerHeight * 0.03, innerWidth * 0.022);
    if (PHONE) size = Math.max(size, 16);
    orig.style.fontSize = size + "px";
    while (scriptOn() && body.scrollHeight > body.clientHeight && size > (PHONE ? 16 : 11)) { size -= 1; orig.style.fontSize = size + "px"; }
    if (hasMine || editing) orig.classList.add("is-orig");
    if (!origShown) orig.remove();
    const m = editing ? box : hasMine ? make("p", "sb-say sb-mine", my.text) : null;
    if (m) { m.style.fontSize = size + "px"; body.appendChild(m); }
    if (editing) {
      box.focus();
      const r = document.createRange(); r.selectNodeContents(box); r.collapse(false);
      const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
    }
  }

  function leave() {
    const s = steps[current];
    if (s && s.leave) s.leave();
  }

  function next(force) {
    if (arriving) { arrival.progress(1); if (!force) return; }
    const s = steps[current];
    if (!force && s && s.locked && s.locked()) return;
    if (current >= steps.length - 1) return;
    stopLoops();
    leave();
    current += 1;
    arrival = build(current);
    arriving = true;
    arrival.eventCallback("onComplete", () => { arriving = false; startRest(); });
    hud(true);
    if (steps[current].live) steps[current].live();
    arrival.play();
  }

  function jump(n) {
    n = Math.max(0, Math.min(steps.length - 1, n));
    stopLoops();
    leave();
    if (arrival) arrival.kill();
    arriving = false;
    ambient.forEach((a) => a.kill());
    gsap.killTweensOf("*");
    el("stage").innerHTML = initialHTML;
    for (let i = 0; i <= n; i++) build(i).progress(1);
    current = n;
    arrival = null;
    ["hud-name", "hud-task"].forEach((id) => { delete el(id).dataset.text; });
    hud(false);
    ambient = STILL ? [] : onReset() || [];
    startRest();
  }

  function fit() {
    // On a phone the wide stage can stretch the page itself, so measure the screen, not the page.
    const W = PHONE ? document.documentElement.clientWidth : innerWidth;
    const H = PHONE ? document.documentElement.clientHeight : innerHeight;
    const room = H * (scriptOn() ? (PHONE ? 0.7 : 0.76) : 1);
    const k = Math.min(W / 1920, room / 1080);
    const stage = el("stage");
    stage.style.transform = `translate(${(W - 1920 * k) / 2}px, ${(room - 1080 * k) / 2}px) scale(${k})`;
  }

  function start(opts = {}) {
    onReset = opts.ambient || onReset;
    if (PHONE) {
      document.body.classList.add("phone");
      el("stage").querySelectorAll("video").forEach((v) => { v.preload = "none"; });
    }
    initialHTML = el("stage").innerHTML;
    document.body.classList.toggle("still", STILL);
    document.body.classList.toggle("script", PUBLISHED || params.has("script"));
    if (PUBLISHED) el("stage").addEventListener("click", (e) => (PHONE && e.clientX < innerWidth * 0.3 ? jump(current - 1) : next()));
    fit();
    addEventListener("resize", () => { fit(); script(); });
    addEventListener("keydown", (e) => {
      if (e.target && e.target.tagName === "TEXTAREA") return;
      if (["ArrowRight", "PageDown", " ", "Enter"].includes(e.key)) { e.preventDefault(); next(); }
      else if (["ArrowLeft", "PageUp"].includes(e.key)) { e.preventDefault(); jump(current - 1); }
      else if (e.key === "Home") jump(0);
      else if (e.key === "b" || e.key === "B" || e.key === ".") document.body.classList.toggle("blank");
      else if (e.key === "s" || e.key === "S") { document.body.classList.toggle("script"); fit(); hud(false); }
      else if (e.key === "f" || e.key === "F") document.documentElement.requestFullscreen?.();
    });
    const first = find(PUBLISHED ? location.hash.slice(1) : params.get("step"));
    // ?step=N&at=3.5 shows step N's arrival 3.5 seconds in, for checking a build and for PDF pages taken mid-build.
    if (params.has("at") && first > 0) {
      jump(first - 1);
      stopLoops();
      current = first;
      arrival = build(first);
      arrival.time(Number(params.get("at")));
      hud(false);
    } else jump(first);
  }

  // A loop that goes back to where it began when the step is left.
  const loop = (target, vars) => gsap.to(target, { repeat: -1, yoyo: true, ease: "sine.inOut", ...vars });

  return { add, mount, find, start, next, jump, loop, STILL, get current() { return current; }, get count() { return steps.length; } };
})();

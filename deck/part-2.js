// Part 2 (Alex): Task 1, reporting a problem, and the three AI calls. Steps 11 to 22.
// Seven clicks: 11-12, 13-14, 15-16, 17, 18-19, 20, 21-22. The report text (DRAFT) is still a placeholder.
// Every app part here is the app's own (kit.js); the wording is the app's own (Result.tsx, CheckReport.tsx, Sent.tsx,
// berkeley-routing.ts). The example is the smashed bus shelter at University & Milvia, which goes to AC Transit.
(() => {
  const { add, loop, mount } = Stage;
  const SPEAKER = "Alex";
  const TASK = "<b>Task 1</b> Report a problem to whoever is responsible for fixing it";
  const WHAT = "Bus shelter glass smashed";
  const WHERE = "University Ave & Milvia St, Berkeley";
  const PARTY = "AC Transit";
  // Not yet a captured answer from the real AI: written on the pattern of the app's own sample draft. Replace with the real one.
  const DRAFT = "Hello, I'd like to report smashed glass at the bus shelter at University Ave & Milvia St, Berkeley. Broken glass is on the sidewalk by the bench. Could you please take a look? Thank you.";
  // The routing table's 23 responsible parties, by name, in the table's order (src/routing/berkeley-routing.ts).
  const PARTIES = ["City of Berkeley 311", "Berkeley Public Works, Streets & Utilities", "Berkeley Public Works, Sidewalk Repair",
    "Berkeley Parks Division, Urban Forestry", "Berkeley Animal Care Services", "Berkeley Police Department", "Berkeley Shared Mobility Program",
    "Veo (VeoRide)", "Lime", "Caltrans (District 4)", "California Highway Patrol, Oakland Area", "EBMUD", "PG&E", "AC Transit",
    "BART Customer Services", "BART Police", "East Bay Regional Park District", "Downtown Berkeley Association",
    "Solano Avenue Business Improvement District", "UC Berkeley Facilities Services", "UC Berkeley Parking & Transportation",
    "UC Berkeley Police (UCPD)", "UC Berkeley Environment, Health & Safety (Creeks)"];

  const check = Kit.piece("Step list", ".ui-step.is-done .ui-mark svg");
  const alert = Kit.piece("Step list", ".ui-step.is-failed .ui-mark svg");
  // A step row that can be waiting, current, done or failed: the app's own markup, with every state's mark and detail inside.
  const step = (id, title, current, done, state = "is-waiting") =>
    `<li class="ui-step ${state}" id="${id}"><span class="ui-mark"><span class="m-done">${check}</span><span class="m-failed">${alert}</span><span class="ui-spin m-current"></span><span class="ui-wait m-waiting"></span></span>` +
    `<div class="ui-step-body"><span class="ui-step-title">${title}</span><div class="ui-step-detail"><span class="m-waiting">Waiting</span><span class="m-current">${current}</span><span class="m-done m-failed">${done}</span></div></div></li>`;
  const stepIs = (tl, id, state, at) => tl.set("#" + id, { attr: { class: "ui-step " + state } }, at);
  const steps = (prefix) => `<h2 class="ui-title">Working on your report</h2><ol class="ui-steps p2-steps">` +
    step(prefix + "1", "Reading the photo", "Looking at what the photo shows", WHAT) +
    step(prefix + "2", "Pinning down the location", "Getting your location", WHERE) +
    // The third step checks without naming the party: the next click's lookup page is where the answer is revealed.
    step(prefix + "3", "Finding who is responsible", "Checking who maintains this location", "Checking who maintains this location") + `</ol>`;

  const field = (icon, label, value, extra = "", action = "") =>
    `<div class="ui-field"><div class="ui-field-head"><span class="ui-label">${Kit.icon(icon, 15)}${label}${extra}</span>${action}</div><div class="ui-field-value">${value}</div></div>`;
  const yours = (icon, text, id) => `<span class="ui-chip is-yours" id="${id}">${Kit.icon(icon, 11)}${text}</span>`;
  const sourceLink = `<a class="ui-link">Source: actransit.org${Kit.icon("external", 15)}</a>`;

  const tiles = PARTIES.map((name, i) => `<div class="p2-tile${name === PARTY ? " is-it" : ""}" style="--i:${i}"><span>${name}</span></div>`).join("");

  mount(`<div id="p2" class="part">
    <!-- 11-14: the photo, AI call 1, and the steps -->
    <div id="p2-a" class="p2-page">
      <div class="panel pad" id="p2-a-steps">${Kit.app(steps("p2-s"), { width: 330, scale: 2.5 })}</div>
      <p class="dt-tag" id="p2-tag-1">Task 1 <i>·</i> Reporting a problem</p><p class="dt-tag" id="p2-tag-2">Task 1 <i>·</i> AI call 1, reading the photo</p>
      <p id="p2-task">Report a problem to <b>whoever is responsible for fixing it</b></p>
      <p id="p2-who"><span>On the move:</span> <span>walking,</span> <span>bussing,</span> <span>cycling.</span></p>
      <p class="t-md pname" id="p2-tag-a"><span class="muted">Visibility of</span> system status</p>
      <div id="p2-photo"><div id="p2-photo-empty">${Kit.icon("camera", 120)}<p class="t-sm muted">Take a photo or pick one</p></div>
        <img src="img/bus-shelter-glass.webp" alt=""><div id="p2-flash"></div></div>
    </div>

    <!-- 15-17: AI call 2, the lookup, and the routing table -->
    <div id="p2-b" class="p2-page">
      <p class="dt-tag" id="p2-tag-3">Task 1 <i>·</i> AI call 2, finding who is responsible</p><p class="dt-tag" id="p2-tag-4">Task 1 <i>·</i> AI call 2, only from the table</p>
      <div class="panel pad" id="p2-gets">
        <p class="t-label">It gets</p>
        <div class="p2-get"><img src="img/bus-shelter-glass.webp" alt=""><span>The photo</span></div>
        <div class="p2-get">${Kit.icon("pencil", 40)}<span>${WHAT}</span></div>
        <div class="p2-get">${Kit.icon("pin", 40)}<span>University Ave &amp; Milvia St</span></div>
        <div class="p2-get">${Kit.icon("list", 40)}<span>The routing table</span></div>
      </div>
      <div class="panel pad" id="p2-answer"><p class="t-label">It decides</p><p class="t-lg"><span class="green">${Kit.icon("check", 56)}</span> ${PARTY}</p><p class="t-sm muted">id: ac-transit</p></div>
      <div id="p2-wall-head"><span class="t-label">Routing table</span><span class="t-md"><b>23</b> responsible parties</span></div>
      <div id="p2-wall">${tiles}</div>
      <svg id="p2-fence" viewBox="0 0 1040 710"><rect x="6" y="6" width="1028" height="698" rx="40" pathLength="1"/></svg>
      <div class="ptag" id="p2-only">Only ids from this table</div>
      <div id="p2-fake">Dept. of Bus Shelters?<i>${Kit.icon("x", 34)}</i></div>
      <p class="t-lg" id="p2-impossible">Impossible, <span class="muted">not unlikely.</span></p>
    </div>

    <!-- 18-19: you check it -->
    <div id="p2-c" class="p2-page">
      <p class="dt-tag" id="p2-tag-5">Task 1 <i>·</i> You check it</p>
      <div class="panel pad" id="p2-result">${Kit.app(
        `<p class="result-kicker">Here is what FixFinder found</p>
         <div class="result-desc"><div class="result-desc-row"><h1 class="ui-display" id="p2-desc">${WHAT}</h1><button class="ui-action" id="p2-edit">${Kit.icon("pencil", 15)}Edit</button></div>${yours("pencil", "Your edit", "p2-chip-edit")}</div>` +
        field("pin", "Location", `<div class="ui-value">${WHERE}</div>`, yours("pin", "Your pick", "p2-chip-pick"), `<button class="ui-action" id="p2-change">Change</button>`) +
        field("building", "Responsible party", `<div id="p2-party"><div class="ui-value">${PARTY}</div>${sourceLink}</div><ol class="ui-steps" id="p2-recheck">${step("p2-r3", "Finding who is responsible", "Checking who maintains this location", PARTY, "is-current")}</ol>`),
        { width: 400, scale: 1.8 })}</div>
      <p class="t-md pname" id="p2-tag-c">User control <span class="muted">and freedom</span></p>
      <div id="p2-marks">
        <div class="p2-mark" id="p2-mark-edit">${Kit.app(yours("pencil", "Your edit", ""), { width: 90, scale: 3.2 })}<p class="t-md">You changed the words</p></div>
        <div class="p2-mark" id="p2-mark-pick">${Kit.app(yours("pin", "Your pick", ""), { width: 90, scale: 3.2 })}<p class="t-md">You moved the pin</p></div>
        <div class="p2-mark" id="p2-mark-none"><span class="p2-nochip">No chip</span><p class="t-md muted">FixFinder's guess</p></div>
      </div>
    </div>

    <!-- 20: when something fails -->
    <div id="p2-d" class="p2-page">
      <p class="dt-tag" id="p2-tag-6">Task 1 <i>·</i> When something fails</p>
      <p class="t-lg" id="p2-fail-head"><span class="amber">The cause</span>, and <span class="blue">the matching fix</span></p>
      <div class="panel pad p2-fail" id="p2-fail-1">${Kit.app(
        `<ol class="ui-steps">${step("p2-f1", "Reading the photo", "", "Couldn't reach the photo reader", "is-failed")}</ol>
         <div class="ui-notice">${Kit.icon("alert", 18)}<span>FixFinder couldn't reach its photo reader. Try again, or describe the problem yourself.</span></div>
         <div class="p2-btns"><button class="ui-btn" id="p2-try">${Kit.icon("retry", 20)}Try again</button><button class="ui-btn-text">Describe it yourself</button></div>`, { width: 370, scale: 2.0 })}</div>
      <div class="panel pad p2-fail" id="p2-fail-2">${Kit.app(
        `<ol class="ui-steps">${step("p2-f2", "Reading the photo", "", "Couldn't tell what the problem is", "is-failed")}</ol>
         <div class="ui-notice">${Kit.icon("alert", 18)}<span>FixFinder couldn't tell what the problem is from this photo.</span></div>
         <div class="p2-btns"><button class="ui-btn" id="p2-retake">${Kit.icon("camera", 20)}Retake photo</button><button class="ui-btn-text" id="p2-describe">Describe it yourself</button></div>`, { width: 370, scale: 2.0 })}</div>
    </div>

    <!-- 21-22: AI call 3 drafts the report, and you send it -->
    <div id="p2-e" class="p2-page">
      <p class="dt-tag" id="p2-tag-7">Task 1 <i>·</i> AI call 3, drafting the report</p>
      <div class="panel pad" id="p2-report">${Kit.app(
        `<h1 class="ui-display">Check the report</h1>
         <div class="ui-field is-first"><div class="ui-field-head"><span class="ui-label">${Kit.icon("building", 15)}Goes to</span></div><div class="ui-field-value"><div class="ui-value">${PARTY}</div><p class="ui-small goes-to-meta"><span>Online portal</span> · <a>Source: actransit.org${Kit.icon("external", 13)}</a></p></div></div>
         <div class="ui-field"><div class="ui-field-head"><span class="ui-label">Report text</span><span class="ui-small" id="p2-drafted">Drafted by FixFinder</span></div><div class="ui-field-value"><div class="ui-input is-area" id="p2-draft-box"><span id="p2-draft"></span><span id="p2-caret"></span></div></div></div>
         <div class="p2-btns"><button class="ui-btn" id="p2-submit">Copy and open the form${Kit.icon("external", 20)}</button></div>`, { width: 470, scale: 1.55 })}</div>
      <div id="p2-label-big"><p class="t-lg">Drafted by FixFinder</p><svg viewBox="0 0 700 16"><path d="M4 8H696" pathLength="1"/></svg></div>
      <p class="t-md" id="p2-anyword">You can change <span class="blue">any word.</span></p>
      <p class="t-lg" id="p2-yousend">You send it <span class="green">yourself.</span></p>
      <div id="p2-sparks"></div>
      <div class="panel pad" id="p2-sent">${Kit.app(
        `<div class="ui-title-head is-alone"><span class="ui-bigmark is-ok" id="p2-bigmark"><svg class="ui-icon" width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path id="p2-bigcheck" pathLength="1" d="M20 6 9 17l-5-5"></path></svg></span>
         <div class="ui-title-row"><h1 class="ui-title">Sent to ${PARTY}</h1></div><p class="ui-body-text">You submitted it on their online portal.</p></div>`, { width: 330, scale: 1.45 })}</div>
    </div>
  </div>`);

  // 20 sparks for Sent, placed by a fixed sequence so every run looks the same.
  (() => {
    let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    document.getElementById("p2-sparks").innerHTML = Array.from({ length: 22 }, (_, i) => {
      const a = (i / 22) * Math.PI * 2 + rnd() * 0.3, d = 110 + rnd() * 170;
      return `<i style="--x:${Math.round(Math.cos(a) * d)}px;--y:${Math.round(Math.sin(a) * d)}px;--s:${10 + Math.round(rnd() * 16)}px" class="${i % 3 ? "g" : "w"}"></i>`;
    }).join("");
  })();

  const show = (tl, sel, at, vars = {}) => tl.fromTo(sel, { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.5, ease: "power3.out", ...vars }, at);
  const page = (tl, from, to) => {
    if (from) tl.to(from, { opacity: 0, x: -80, duration: 0.4, ease: "power2.in" }, 0);
    tl.fromTo(to, { opacity: 0, x: 80 }, { opacity: 1, x: 0, duration: 0.55, ease: "power3.out" }, from ? 0.3 : 0.2);
  };
  const press = (tl, sel, at) => tl.to(sel, { scale: 0.94, duration: 0.12, yoyo: true, repeat: 1, ease: "power2.inOut" }, at);

  // 11-12. "Our first task is reporting a problem... You take a photo or pick one."
  add({
    n: "11–12", name: "Task 1, reporting a problem", speaker: SPEAKER,
    say: "Our first task is reporting a problem to whoever is responsible for fixing it. You take a photo or pick one.",
    enter(tl) {
      Kit.enterPart(tl, "p2", { map: 0.3 });
      World.look(tl, { x: 1150, y: 600, zoom: 1.5, tilt: 54, dur: 1.2 });
      page(tl, null, "#p2-a");
      // a beat, then sentence one: the task
      tl.to("#p2-tag-1", { opacity: 1, duration: 0.4 }, 0.3);
      show(tl, "#p2-task", 0.4);
      // Who and when, for the grading line "who the user is, what situation they're in". Its four pieces come up one at a time.
      tl.set("#p2-who", { opacity: 1, y: 0 }, 0);
      [1.8, 4.0, 5.2, 6.2].forEach((at, i) => show(tl, `#p2-who span:nth-child(${i + 1})`, at, { duration: 0.9, ease: "power2.out" }));
      // "You take a photo or pick one." (after the who-and-when line has finished)
      tl.to("#p2-flash", { opacity: 1, duration: 0.08 }, 7.4).to("#p2-flash", { opacity: 0, duration: 0.5 }, 7.5);
      tl.to("#p2-photo-empty", { opacity: 0, duration: 0.1 }, 7.45);
      tl.fromTo("#p2-photo img", { opacity: 0, scale: 1.15 }, { opacity: 1, scale: 1, duration: 0.7, ease: "power3.out" }, 7.45);
      tl.to("#p2-photo", { borderColor: "rgba(255,255,255,0)", duration: 0.3 }, 7.5);
    },
    rest: () => [loop("#p2-photo-empty svg", { scale: 1.08, transformOrigin: "50% 50%", duration: 1.4 })],
  });

  // 13-14. "The first AI call names what's wrong... visibility of system status."
  add({
    n: "13–14", name: "AI call 1, reading the photo", task: TASK,
    say: "The first AI call names what's wrong in a few words. While it works, the screen shows each step with a mark that turns from a spinner to a check, so you never wonder whether it's working: visibility of system status.",
    enter(tl) {
      // the task moves up into its tag (the stage's own, upper right); the label names what this page is about
      tl.to("#p2-task, #p2-who", { opacity: 0, y: -20, duration: 0.35, ease: "power2.in" }, 0);
      tl.to("#p2-tag-1", { opacity: 0, duration: 0.3 }, 0); tl.to("#p2-tag-2", { opacity: 1, duration: 0.4 }, 0.3);
      // "The first AI call names what's wrong in a few words.": the first step spins, then checks with the description under it
      stepIs(tl, "p2-s1", "is-current", 0.3);
      show(tl, "#p2-a-steps", 0.4);
      stepIs(tl, "p2-s1", "is-done", 2.2);
      stepIs(tl, "p2-s2", "is-current", 2.3);
      tl.fromTo("#p2-s1 .ui-mark", { scale: 1.5 }, { scale: 1, duration: 0.45, ease: "back.out(3)" }, 2.2);
      // "While it works, the screen shows each step with a mark that turns from a spinner to a check..."
      stepIs(tl, "p2-s2", "is-done", 5.5);
      stepIs(tl, "p2-s3", "is-current", 5.6);
      tl.fromTo("#p2-s2 .ui-mark", { scale: 1.5 }, { scale: 1, duration: 0.45, ease: "back.out(3)" }, 5.5);
      // "...so you never wonder whether it's working": the last step checks too
      stepIs(tl, "p2-s3", "is-done", 8.0);
      tl.fromTo("#p2-s3 .ui-mark", { scale: 1.5 }, { scale: 1, duration: 0.45, ease: "back.out(3)" }, 8.0);
      // "...visibility of system status."
      Kit.named(tl, "#p2-tag-a", 8.6);
    },
  });

  const glow = (tl, sel, at) => tl.fromTo(sel, { boxShadow: "0 0 0 0 rgba(76,154,255,0)" }, { boxShadow: "0 0 0 10px rgba(76,154,255,0.35)", duration: 0.5, ease: "power2.out" }, at);

  // 15-16. "The second AI call, the lookup, gets... and decides who is responsible."
  add({
    n: "15–16", name: "AI call 2, finding who is responsible",
    say: "The second AI call, the lookup, gets the photo, the description, your location, and our routing table of 23 parties, and decides who is responsible.",
    enter(tl) {
      page(tl, "#p2-a", "#p2-b");
      World.dim(tl, 0.14, 0, 0.6);
      tl.to("#p2-tag-3", { opacity: 1, duration: 0.4 }, 0.3);
      show(tl, "#p2-gets", 0.4);
      // "...gets the photo, the description, your location, and our routing table of 23 parties": one at a time
      tl.fromTo(".p2-get", { opacity: 0, x: -40 }, { opacity: 1, x: 0, duration: 0.4, stagger: 0.7 }, 1.2);
      show(tl, "#p2-wall-head", 3.3);
      tl.fromTo(".p2-tile", { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.35, stagger: 0.02 }, 3.4);
      // a wave crosses the table once while it looks
      tl.to(".p2-tile", { keyframes: [{ backgroundColor: "#16212e", borderColor: "#4c9aff", duration: 0.2 }, { backgroundColor: "#17181b", borderColor: "#34363c", duration: 0.4 }], stagger: 0.05 }, 4.3);
      // "...and decides who is responsible."
      tl.to(".p2-tile:not(.is-it)", { opacity: 0.42, duration: 0.5 }, 6.2);
      tl.to(".p2-tile.is-it", { backgroundColor: "rgba(108,203,142,0.16)", borderColor: "#6ccb8e", color: "#f4f4f2", scale: 1.12, duration: 0.5, ease: "back.out(2.5)" }, 6.2);
      show(tl, "#p2-answer", 6.4);
    },
    rest: () => [loop(".p2-tile.is-it", { boxShadow: "0 0 50px rgba(108,203,142,0.55)", duration: 1.4 })],
  });

  // 17. "It can only answer with ids from that table... impossible rather than unlikely."
  add({
    n: 17, name: "AI call 2, only from the table",
    say: "It can only answer with ids from that table. Sending a report to a made-up agency is the worst failure this app could have, so we used a constraint to make it impossible rather than unlikely.",
    enter(tl) {
      tl.to("#p2-tag-3", { opacity: 0, duration: 0.3 }, 0); tl.to("#p2-tag-4", { opacity: 1, duration: 0.4 }, 0.3);
      // "It can only answer with ids from that table."
      tl.fromTo("#p2-fence rect", { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 1.0, ease: "power2.inOut" }, 0.4);
      show(tl, "#p2-only", 1.0);
      // "Sending a report to a made-up agency is the worst failure this app could have..." (from about 4 s)
      tl.fromTo("#p2-fake", { opacity: 0, x: 0, y: 0, rotation: 0 }, { opacity: 1, duration: 0.3 }, 4.0);
      tl.to("#p2-fake", { x: 290, duration: 0.5, ease: "power2.in" }, 5.0);
      tl.to("#p2-fake", { x: 190, rotation: -6, duration: 0.5, ease: "power3.out" }, 5.5);
      tl.to("#p2-fence rect", { keyframes: [{ stroke: "#e9c46a", duration: 0.1 }, { stroke: "#4c9aff", duration: 0.6 }] }, 5.5);
      tl.fromTo("#p2-fake i", { opacity: 0, scale: 0.3 }, { opacity: 1, scale: 1, duration: 0.3, ease: "back.out(3)" }, 5.6);
      // "...so we used a constraint to make it impossible rather than unlikely."
      tl.to("#p2-fake", { opacity: 0, duration: 0.4 }, 8.4);
      show(tl, "#p2-impossible", 8.9);
    },
    rest: () => [loop(".p2-tile.is-it", { boxShadow: "0 0 50px rgba(108,203,142,0.55)", duration: 1.4 })],
  });

  // 18-19. "Then you check it... apart from what the AI guessed."
  add({
    n: "18–19", name: "You check it",
    say: "Then you check it. Edit the description or move the pin, and the lookup runs again: user control and freedom. \"Your edit\" and \"Your pick\" mark what you decided, apart from what the AI guessed.",
    enter(tl) {
      page(tl, "#p2-b", "#p2-c");
      tl.to("#p2-tag-5", { opacity: 1, duration: 0.4 }, 0.3);
      const EDITED = "Bus shelter glass smashed, shards on the sidewalk";
      // "Edit the description or move the pin..."
      press(tl, "#p2-edit", 1.4);
      Kit.type(tl, "p2-desc", EDITED.slice(WHAT.length), 1.7, 1.0, WHAT);
      press(tl, "#p2-change", 3.0);
      // "...and the lookup runs again: user control and freedom."
      tl.set("#p2-party", { opacity: 0 }, 3.5).set("#p2-recheck", { opacity: 1 }, 3.5);
      tl.set("#p2-recheck", { opacity: 0 }, 5.5).set("#p2-party", { opacity: 1 }, 5.5);
      tl.fromTo("#p2-party", { y: 10 }, { y: 0, duration: 0.3 }, 5.5);
      Kit.named(tl, "#p2-tag-c", 5.0);
      // "'Your edit' and 'Your pick' mark what you decided, apart from what the AI guessed."
      tl.fromTo("#p2-chip-edit", { opacity: 0, scale: 0.4 }, { opacity: 1, scale: 1, duration: 0.4, ease: "back.out(3)" }, 7.0);
      show(tl, "#p2-mark-edit", 7.1);
      tl.fromTo("#p2-chip-pick", { opacity: 0, scale: 0.4 }, { opacity: 1, scale: 1, duration: 0.4, ease: "back.out(3)" }, 7.9);
      show(tl, "#p2-mark-pick", 8.0);
      show(tl, "#p2-mark-none", 9.4);
    },
  });

  // 20. "When something fails, the app names the cause and offers the matching fix, like Try again."
  add({
    n: 20, name: "When something fails",
    say: "When something fails, the app names the cause and offers the matching fix, like Try again.",
    enter(tl) {
      page(tl, "#p2-c", "#p2-d");
      tl.to("#p2-tag-6", { opacity: 1, duration: 0.4 }, 0.3);
      show(tl, "#p2-fail-head", 0.4);
      tl.fromTo("#p2-fail-1", { opacity: 0, y: 60 }, { opacity: 1, y: 0, duration: 0.5, ease: "power3.out" }, 0.9);
      tl.fromTo("#p2-fail-2", { opacity: 0, y: 60 }, { opacity: 1, y: 0, duration: 0.5, ease: "power3.out" }, 2.0);
      // "...like Try again."
      glow(tl, "#p2-try", 3.6); press(tl, "#p2-try", 3.6);
      glow(tl, "#p2-retake", 4.6); press(tl, "#p2-retake", 4.6);
    },
  });

  // 21-22. "The third AI call drafts the report... You send it yourself."
  add({
    n: "21–22", name: "AI call 3, drafting the report",
    say: "The third AI call drafts the report, labeled \"Drafted by FixFinder\", and you can change any word. You send it yourself.",
    enter(tl) {
      page(tl, "#p2-d", "#p2-e");
      tl.to("#p2-tag-7", { opacity: 1, duration: 0.4 }, 0.3);
      // "The third AI call drafts the report..."
      Kit.type(tl, "p2-draft", DRAFT, 0.6, 2.0);
      // "...labeled 'Drafted by FixFinder'..."
      show(tl, "#p2-label-big", 2.8);
      tl.fromTo("#p2-label-big path", { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.6, ease: "power2.out" }, 3.1);
      tl.fromTo("#p2-drafted", { color: "#a1a3aa" }, { color: "#4c9aff", duration: 0.4 }, 3.0);
      // "...and you can change any word."
      show(tl, "#p2-anyword", 4.6);
      tl.fromTo("#p2-draft-box", { borderColor: "#70747e" }, { borderColor: "#4c9aff", duration: 0.3 }, 4.8);
      const i = DRAFT.indexOf("smashed");
      const changed = DRAFT.slice(0, i) + "shattered" + DRAFT.slice(i + 7);
      const p = { n: 0 };
      tl.to(p, { n: 1, duration: 0.01, onUpdate() { const e = document.getElementById("p2-draft"); if (e && p.n >= 1) e.textContent = changed; } }, 5.4);
      // "You send it yourself." (from about 7 s)
      glow(tl, "#p2-submit", 7.0); press(tl, "#p2-submit", 7.0);
      show(tl, "#p2-yousend", 7.3);
      tl.fromTo("#p2-sent", { opacity: 0, scale: 0.8 }, { opacity: 1, scale: 1, duration: 0.5, ease: "back.out(1.8)" }, 7.6);
      tl.fromTo("#p2-bigcheck", { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.45, ease: "power2.out" }, 7.9);
      tl.fromTo("#p2-sparks i", { opacity: 1, x: 0, y: 0, scale: 1 }, { x: (i, el) => el.style.getPropertyValue("--x"), y: (i, el) => el.style.getPropertyValue("--y"), opacity: 0, scale: 0.3, duration: 1.1, ease: "power2.out", immediateRender: false }, 7.95);
    },
    rest: () => [gsap.to("#p2-caret", { opacity: 0, duration: 0.5, repeat: -1, yoyo: true, ease: "steps(1)" }), loop("#p2-bigmark", { boxShadow: "0 0 40px rgba(108,203,142,0.5)", duration: 1.6 })],
  });
})();

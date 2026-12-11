// Part 3 (Alan): Task 2, backing a problem, and Task 3, a campaign. Steps 23 to 30.
// Task 2 is 23-24 and 25-27 (one click that ends on the resolved rabble); Task 3 is 28 and 29-30. Task 3 (28, 29-30) is not built yet.
// The example is the app's demo rabble, Streetlight out at Telegraph & Dwight, 7 joined (scripts/seed-data.ts).
// Every app part is the app's own (kit.js); the wording is the app's own (Home.tsx, Rabble.tsx, Result.tsx).
(() => {
  const { add, loop, mount } = Stage;
  const SPEAKER = "Alan";
  const TASK2 = "<b>Task 2</b> Back a problem your neighbors have already reported";
  const WHAT = "Streetlight out", WHERE = "Telegraph &amp; Dwight";

  // The rabble's card as Near you shows it: the app's Feed card, with this rabble's photo, words and count.
  const joinedChip = Kit.piece("Feed card", ".ui-feed-foot .ui-chip.is-ok");
  const resolvedChip = Kit.piece("Feed card", ".ui-feed-tags .ui-chip.is-ok");
  const card = (id, count) => `<div class="ui-feed"><div class="ui-feed-card" id="${id}">` + Kit.piece("Feed card", ".ui-feed-card")
    .replace(/^<div[^>]*>/, "").replace(/<\/div>$/, "")
    .replace("img/pothole.webp", "img/streetlight.webp")
    .replace(/<span class="ui-feed-badge"[\s\S]*?<\/span>(?=<\/span>)/, "")
    .replace("Deep pothole in the bike lane", WHAT)
    .replace("Shattuck &amp; Center · 0.1 mi", WHERE)
    .replace('<span class="ui-chip is-kind">Rabble</span>', `<span class="ui-chip is-kind">Rabble</span><span class="p3-resolved">${resolvedChip}</span>`)
    .replace("12 joined", `<span class="p3-count">${count}</span> joined`)
    .replace(/<button type="button" class="ui-obtn">Join the rabble<\/button>/, `<span class="p3-swap"><button type="button" class="ui-obtn p3-join">Join the rabble</button><span class="p3-joined">${joinedChip}</span></span>`) + `</div></div>`;

  const done = (title, detail) => Kit.piece("Step list", ".ui-step.is-done")
    .replace(/<span class="ui-step-action">[\s\S]*?<\/span>(?=<\/li>)/, "").replace("Reading the photo", title).replace("Pothole", detail);
  const current = Kit.piece("Step list", ".ui-step.is-current").replace("Pinning down the location", "Finding who is responsible").replace("Getting your location", "Checking who maintains this location");

  // Task 3. The form is Start a campaign as the app lays it out (StartCampaign.tsx); the card and comments are the
  // demo campaign, Public restrooms open at Civic Center Park, 6 joined (scripts/seed-data.ts).
  const TASK3 = "<b>Task 3</b> Start or join a campaign for a change you want to see";
  const GOAL = "Bike racks outside the Central Library", PLACE = "Berkeley Central Library";
  const form = `<h1 class="ui-title">Start a campaign</h1>
    <div><label class="ui-field-label">What do you want here?</label><input class="ui-input" id="p3-goal" type="text" readonly></div>
    <div><label class="ui-field-label">Location</label><input class="ui-input" id="p3-place" type="text" readonly></div>
    <div id="p3-photo"><span class="ui-field-label">Photo (optional)</span><div class="ui-pair"><button type="button" class="ui-obtn is-wide">Take a photo</button><button type="button" class="ui-obtn is-wide">Choose a photo</button></div></div>
    <button type="button" class="ui-btn" id="p3-start">Start a campaign</button>`;
  const campaign = `<div class="ui-feed"><div class="ui-feed-card" id="p3-c3">` + Kit.piece("Feed card", ".ui-feed-card", 3)
    .replace(/^<div[^>]*>/, "").replace(/<\/div>$/, "")
    .replace("34 joined", `<span class="p3-count">6</span> joined`)
    .replace(/<span class="ui-chip is-ok">(?:(?!<\/span>)[\s\S])*Joined<\/span>/, `<span class="p3-swap"><button type="button" class="ui-obtn p3-join">Join campaign</button><span class="p3-joined">${joinedChip}</span></span>`) + `</div></div>`;
  const comment = (who, text) => `<div class="ui-row p3-comment"><div class="ui-row-top"><div class="ui-row-title">${who}</div></div><p class="post-text">${text}</p></div>`;

  mount(`<div id="p3" class="part">
    <!-- 23-24: the task, and joining -->
    <div id="p3-a" class="p3-page">
      <p class="dt-tag" id="p3-tag-1">Task 2 <i>·</i> Backing a problem</p>
      <p class="p3-task" id="p3-task-2">Back a problem your <b>neighbors have already reported</b></p>
      <p class="p3-who" id="p3-who-2"><span>While idle:</span> <span>waiting in line,</span><br><span>riding the bus,</span> <span>bored at home.</span></p>
      <div class="panel pad" id="p3-card-a">${Kit.app(card("p3-c1", 7), { width: 360, scale: 2.0 })}</div>
    </div>

    <!-- 25-26: joining sends nothing, so the app asks -->
    <div id="p3-b" class="p3-page">
      <p class="dt-tag" id="p3-tag-2">Task 2 <i>·</i> After you join</p>
      <div class="panel" id="p3-sheet">${Kit.app(
        `<div class="ui-sheet"><div class="ui-grab"></div><div class="ui-sheet-body"><h2 class="ui-title">File your own report?</h2><p class="ui-small">You’ve joined the rabble.</p></div>
         <div class="ui-actions"><button class="ui-btn" id="p3-file">File a report</button><button class="ui-btn-text">Not now</button></div></div>`, { width: 390, scale: 1.9 })}</div>
      <div class="panel pad" id="p3-steps">${Kit.app(
        `<h2 class="ui-title">Working on your report</h2><ol class="ui-steps">${done("Using the rabble’s description", WHAT)}${done("Pinning down the location", WHERE)}${current.replace("<li", '<li id="p3-s3-now"')}${done("Finding who is responsible", "Berkeley Public Works").replace("<li", '<li id="p3-s3-done" style="display:none"')}</ol>`, { width: 330, scale: 2.15 })}</div>
    </div>

    <!-- 27: resolved, so Join goes away -->
    <div id="p3-c" class="p3-page">
      <p class="dt-tag" id="p3-tag-3">Task 2 <i>·</i> When it’s resolved</p>
      <div class="panel pad" id="p3-card-c">${Kit.app(card("p3-c2", 8), { width: 360, scale: 2.3 })}</div>
      <p class="t-lg" id="p3-res-1">Reported <span class="green">resolved</span></p>
      <p class="t-lg" id="p3-res-2"><span class="muted">Join</span> goes away</p>
      <p class="t-md pname" id="p3-tag-c">Error prevention</p>
    </div>

    <!-- 28: the task, and what the people we interviewed asked for -->
    <div id="p3-d" class="p3-page">
      <p class="dt-tag" id="p3-tag-4">Task 3 <i>·</i> Campaigns</p>
      <p class="p3-task" id="p3-task-3">Start or join a campaign for a <b>change you want to see</b></p>
      <p class="p3-who" id="p3-who-3"><span>When something you need is missing<br>or needs upgrading:</span><br><span>nowhere to lock your bike,</span> <span>nowhere to sit,</span> <span>etc.</span></p>
      <p class="t-sm muted" id="p3-asked">The people we interviewed asked for</p>
      <div class="panel p3-want" id="p3-want-1">Bike racks</div>
      <div class="panel p3-want" id="p3-want-2">Seating</div>
    </div>

    <!-- 29-30: starting one, then neighbors join and comment -->
    <div id="p3-e" class="p3-page">
      <p class="dt-tag" id="p3-tag-5">Task 3 <i>·</i> Starting a campaign</p>
      <div class="panel pad" id="p3-form">${Kit.app(form, { width: 340, scale: 1.7 })}</div>
      <div class="panel pad" id="p3-card-e">${Kit.app(campaign, { width: 400, scale: 1.7 })}</div>
      <div class="panel pad" id="p3-comments">${Kit.app(`<div class="ui-rows">${comment("Marcus Thompson", "There’s nowhere to go during the farmers market. Daytime hours would be enough.")}${comment("Aisha Bello", "I bring my kids to the playground every week. A changing table would help a lot.")}</div>`, { width: 400, scale: 1.7 })}</div>
    </div>
  </div>`);

  const show = (tl, sel, at, vars = {}) => tl.fromTo(sel, { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.5, ease: "power3.out", ...vars }, at);
  const page = (tl, from, to) => {
    if (from) tl.to(from, { opacity: 0, x: -80, duration: 0.4, ease: "power2.in" }, 0);
    tl.fromTo(to, { opacity: 0, x: 80 }, { opacity: 1, x: 0, duration: 0.55, ease: "power3.out" }, from ? 0.3 : 0.2);
  };
  const press = (tl, sel, at) => tl.to(sel, { scale: 0.94, duration: 0.12, yoyo: true, repeat: 1, ease: "power2.inOut" }, at);
  const pop = (tl, sel, at) => tl.fromTo(sel, { opacity: 0, scale: 0.4 }, { opacity: 1, scale: 1, duration: 0.4, ease: "back.out(3)" }, at);
  const text = (tl, sel, value, at) => { const p = { n: 0 }; tl.to(p, { n: 1, duration: 0.01, onUpdate() { const e = document.querySelector(sel); if (e && p.n >= 1) e.textContent = value; } }, at); };

  // 23-24. The card rests with Join unpressed; the next click presses it.
  add({
    n: "23–24", name: "Task 2, backing a problem", speaker: SPEAKER, task: "",
    say: "Our second task is backing a problem your neighbors have already reported. You tap Join the rabble.",
    enter(tl) {
      Kit.enterPart(tl, "p3", { map: 0.3 });
      World.look(tl, { x: 1700, y: 1150, zoom: 1.5, tilt: 54, dur: 1.2 });
      page(tl, null, "#p3-a");
      tl.to("#p3-tag-1", { opacity: 1, duration: 0.4 }, 0.3);
      show(tl, "#p3-task-2", 0.4);
      show(tl, "#p3-card-a", 1.4);
      // Who and when, for the grading line "who the user is, what situation they're in"; the pieces come up one at a time, as on task 1.
      [1.8, 4.0, 5.2, 6.2].forEach((at, i) => show(tl, `#p3-who-2 span:nth-of-type(${i + 1})`, at, { duration: 0.9, ease: "power2.out" }));
    },
  });

  // 25-26. "Joining sends nothing to the city, so FixFinder asks... description and location filled in."
  add({
    n: "25–27", name: "After you join, when it’s resolved", task: TASK2,
    say: "Joining sends nothing to the city, so FixFinder asks, \"File your own report?\" If you do, it starts with the rabble's description and location filled in. Once a problem is reported resolved, Join goes away: error prevention.",
    enter(tl) {
      // The click presses Join: the chip and the new count show for a second, then the page moves on.
      press(tl, "#p3-c1 .p3-join", 0.1);
      tl.to("#p3-c1 .p3-join", { opacity: 0, duration: 0.15 }, 0.35);
      pop(tl, "#p3-c1 .p3-joined", 0.4);
      text(tl, "#p3-c1 .p3-count", "8", 0.4);
      tl.fromTo("#p3-c1 .p3-count", { scale: 1.6 }, { scale: 1, duration: 0.4, ease: "back.out(3)", immediateRender: false }, 0.4);
      tl.to("#p3-a", { opacity: 0, x: -80, duration: 0.4, ease: "power2.in" }, 1.7);
      tl.fromTo("#p3-b", { opacity: 0, x: 80 }, { opacity: 1, x: 0, duration: 0.55, ease: "power3.out" }, 2.0);
      tl.to("#p3-tag-2", { opacity: 1, duration: 0.4 }, 2.0);
      // "...so FixFinder asks, 'File your own report?'"
      tl.fromTo("#p3-sheet", { opacity: 0, y: 160 }, { opacity: 1, y: 0, duration: 0.6, ease: "power3.out" }, 2.2);
      // "If you do, it starts with the rabble's description and location filled in." (from about 5.5 s)
      press(tl, "#p3-file", 5.4);
      show(tl, "#p3-steps", 5.8);
      tl.fromTo("#p3-steps .ui-step.is-done:not(#p3-s3-done) .ui-mark", { scale: 1.5 }, { scale: 1, duration: 0.45, ease: "back.out(3)", stagger: 0.5 }, 6.3);
      // The last step finishes, so the page doesn't rest on a spinner.
      tl.set("#p3-s3-now", { display: "none" }, 8.2);
      tl.set("#p3-s3-done", { display: "" }, 8.2);
      tl.fromTo("#p3-s3-done .ui-mark", { scale: 1.5 }, { scale: 1, duration: 0.45, ease: "back.out(3)", immediateRender: false }, 8.2);
      // The same click carries on: the page turns into the resolved rabble.
      // "Once a problem is reported resolved..." (from about 11 s)
      const T = 10.4;
      tl.to("#p3-b", { opacity: 0, x: -80, duration: 0.4, ease: "power2.in" }, T);
      tl.fromTo("#p3-c", { opacity: 0, x: 80 }, { opacity: 1, x: 0, duration: 0.55, ease: "power3.out" }, T + 0.3);
      tl.to("#p3-tag-3", { opacity: 1, duration: 0.4 }, T + 0.3);
      pop(tl, "#p3-c2 .p3-resolved", T + 1.2);
      show(tl, "#p3-res-1", T + 1.3);
      // "...Join goes away..."
      tl.to("#p3-c2 .p3-join", { opacity: 0, scale: 0.5, duration: 0.4, ease: "power2.in" }, T + 2.8);
      show(tl, "#p3-res-2", T + 2.9);
      // "...error prevention."
      Kit.named(tl, "#p3-tag-c", T + 4.4);
    },
  });

  const value = (tl, id, textValue, at, dur) => { const p = { n: 0 }; tl.to(p, { n: textValue.length, duration: dur, ease: "none", onUpdate() { const e = document.getElementById(id); if (e) e.value = textValue.slice(0, Math.round(p.n)); } }, at); };

  // 28. "Our third task is starting or joining a campaign... like the bike racks and seating the people we interviewed asked for."
  add({
    n: 28, name: "Task 3, campaigns", task: "",
    say: "Our third task is starting or joining a campaign for a change you want to see, like the bike racks and seating the people we interviewed asked for.",
    enter(tl) {
      page(tl, "#p3-c", "#p3-d");
      tl.to("#p3-tag-4", { opacity: 1, duration: 0.4 }, 0.3);
      show(tl, "#p3-task-3", 0.4);
      // The opening is a full clause, so it gets time to be read before the examples follow.
      [1.8, 4.0, 5.2, 6.2].forEach((at, i) => show(tl, `#p3-who-3 span:nth-of-type(${i + 1})`, at, { duration: 0.9, ease: "power2.out" }));
      // "...like the bike racks and seating the people we interviewed asked for." (after the who-and-when line has finished)
      show(tl, "#p3-asked", 7.4);
      show(tl, "#p3-want-1", 7.8);
      show(tl, "#p3-want-2", 8.5);
    },
  });

  // 29-30. "You name what you want and where, add a photo if you like, and neighbors join and talk it through..."
  add({
    n: "29–30", name: "Starting a campaign", task: TASK3,
    say: "You name what you want and where, add a photo if you like, and neighbors join and talk it through in its comments.",
    enter(tl) {
      page(tl, "#p3-d", "#p3-e");
      tl.to("#p3-tag-5", { opacity: 1, duration: 0.4 }, 0.3);
      show(tl, "#p3-form", 0.4);
      // "You name what you want and where..."
      value(tl, "p3-goal", GOAL, 1.0, 1.5);
      value(tl, "p3-place", PLACE, 2.8, 0.8);
      // "...add a photo if you like..."
      tl.fromTo("#p3-photo .ui-obtn", { scale: 1 }, { scale: 1.06, duration: 0.25, yoyo: true, repeat: 1, stagger: 0.15, ease: "power2.inOut" }, 4.2);
      // "...and neighbors join..."
      show(tl, "#p3-card-e", 5.6);
      press(tl, "#p3-c3 .p3-join", 6.5);
      tl.to("#p3-c3 .p3-join", { opacity: 0, duration: 0.15 }, 6.75);
      pop(tl, "#p3-c3 .p3-joined", 6.8);
      text(tl, "#p3-c3 .p3-count", "7", 6.8);
      tl.fromTo("#p3-c3 .p3-count", { scale: 1.6 }, { scale: 1, duration: 0.4, ease: "back.out(3)", immediateRender: false }, 6.8);
      // "...and talk it through in its comments."
      show(tl, "#p3-comments", 7.8);
      tl.fromTo("#p3-comments .p3-comment", { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.45, ease: "power3.out", stagger: 0.5 }, 8.1);
    },
  });
})();

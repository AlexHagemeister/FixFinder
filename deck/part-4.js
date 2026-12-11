// Part 4 (Angy): the status plan that changed, and how we built it. Steps 31 to 38, six clicks.
// The old card and screens are real screenshots of the Dec 1 prototype (design-evolution/2026-12-01-old-style).
// Today's parts are the app's own (kit.js); the wording is the app's own (Home.tsx, ProblemUpdates.tsx, Report.tsx).
(() => {
  const { add, mount } = Stage;
  const SPEAKER = "Angy";

  // Report status as a report's page shows it today: only where it was sent and when.
  const sent = Kit.piece("Report status", ".ui-report-status", 0).replace("Caltrans · Nov 30", "Berkeley Public Works · Nov 12");
  // Home's Is this still there?: one nearby problem, with Add update (Home.tsx).
  const asked = (id) => `<div class="ui-section-head"><h2 class="ui-section">Is this still there?</h2></div><div class="ui-rows">` +
    Kit.piece("Rows", ".ui-row", 0)
      .replace("img/pothole.webp", "img/street-sign.webp")
      .replace(/Pothole<svg[\s\S]*?<\/svg>/, "Fallen street sign")
      .replace(/Shattuck Ave &amp; Rose St[^<]*/, `<span class="p4-meta">Hearst &amp; Oxford · reported Nov 12</span>`)
      .replace(/<button type="button" class="ui-obtn">[\s\S]*?<\/button>/, `<span class="p4-swap"><button type="button" class="ui-obtn p4-add">Add update</button><button type="button" class="ui-obtn is-inverse p4-undo">Undo</button></span>`)
      .replace(/<\/div>$/, `<div class="ui-row-meta ui-update-confirmation p4-thanks">Thanks for checking. Update saved.</div></div>`)
      .replace('<div class="ui-row">', `<div class="ui-row" id="${id}">`) + `</div>`;
  const choices = `<h2 class="ui-title">Add update</h2><div class="ui-pair"><button type="button" class="ui-obtn is-wide" id="p4-still">Still there</button><button type="button" class="ui-obtn is-wide" id="p4-resolved">Resolved</button></div>`;
  const statusPage = Kit.piece("Report status", ".ui-report-status", 3).replace(/<a class="ui-link[\s\S]*?<\/a>/, "");
  const rabbleCard = `<div class="ui-feed">${Kit.piece("Feed card", ".ui-feed-card", 0).replace("Deep pothole in the bike lane", "Pothole in the bike lane")}</div>`;
  const screen = (id, file, name) => `<figure class="p4-screen" id="${id}"><img src="img/${file}.webp" alt=""><figcaption>${name}</figcaption></figure>`;
  const arrow = (id) => `<svg class="p4-next" id="${id}" viewBox="0 0 48 48"><path d="M8 24h30M26 12l12 12-12 12"/></svg>`;
  // A line dissolves in from nothing, slowly, like a thought arriving (Alex, Dec 8).
  const dissolve = (tl, sel, at) => tl.fromTo(sel, { opacity: 0, filter: "blur(10px)" }, { opacity: 1, filter: "blur(0px)", duration: 1.4, ease: "power1.inOut" }, at);
  const tile = (i, name) => `<div class="panel p4-tile" id="p4-tile-${i}">${name}</div>`;

  mount(`<div id="p4" class="part">
    <!-- 31-32 and 33: the plan, why it failed, what the app says now -->
    <div id="p4-a" class="p4-page">
      <p class="dt-tag" id="p4-tag-1">A plan that changed <i>·</i> Our plan</p><p class="dt-tag" id="p4-tag-2">A plan that changed <i>·</i> Our idea</p><p class="dt-tag" id="p4-tag-2b">A plan that changed <i>·</i> What it led to</p>
      <!-- Beat 1, one click: the early design on the left, the three points on the right. The card is rebuilt from
           the Dec 1 prototype (design/system/prototype.html, Home's "Your latest report"); the words under the circles are added. -->
      <div id="p4-b1">
        <div class="p4-pts">
          <p id="p4-l0">Our plan:</p>
          <p id="p4-l1">We’d hoped to update users with the status of their reports.</p>
          <p id="p4-l2">…But, we discovered that data <span class="amber">isn’t publicly available.</span></p>
          <p id="p4-l3">So what do we do now?</p>
        </div>
        <figure class="p4-early" id="p4-card">
          <div class="p4-rcard">
            <div class="p4-rtop"><div><div class="t">Broken streetlight</div><div class="s">Telegraph Ave &amp; Dwight Way</div></div><svg class="go" viewBox="0 0 24 24"><path d="m9 18 6-6-6-6"/></svg></div>
            <div class="p4-rimg"></div>
            <div class="p4-steps">
              <span class="dot"><svg viewBox="0 0 24 24"><path d="M14.54 21.69a.5.5 0 0 0 .94-.03l6.5-19a.5.5 0 0 0-.64-.63l-19 6.5a.5.5 0 0 0-.02.93l7.93 3.18a2 2 0 0 1 1.11 1.11zM21.85 2.15 10.91 13.09"/></svg></span><span class="ln todo"></span>
              <span class="dot todo"><svg viewBox="0 0 24 24"><path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/></svg></span><span class="ln todo"></span>
              <span class="dot todo"><svg viewBox="0 0 24 24"><path d="M20 6 9 17l-5-5"/></svg></span>
            </div>
            <div class="p4-names"><span>Submitted</span><span>Received</span><span>Resolved</span></div>
            <div class="p4-cant"><i></i><span>We can’t see these</span></div>
          </div>
          <figcaption>An early design</figcaption>
        </figure>
      </div>
      <!-- Beat 2, one click: the real app on the left (the Resolved update, cut as a loop from the video's take
           2026-12-07-sim-resolved-take3: Add update, Resolved, Submit update, the green Resolved line), the lines on the right. -->
      <div id="p4-b2">
        <div class="p4-phone" id="p4-phone"><video id="p4-v-update" src="media/p4-update-loop.mp4" preload="auto" muted playsinline loop></video><img id="p4-still" src="media/p4-rabble.png" alt=""></div>
        <!-- Beat 3 grows out of beat 2 on the same page: the phone steps aside and shrinks, a second phone joins it
             (Start a campaign, a frame of the video's take sim-task2-task3-take2). The only words are the two names: Angy says the rest. -->
        <div class="p4-phone" id="p4-phone2"><img src="media/p4-campaign.png" alt=""></div>
        <p class="p4-kind" id="p4-k1">Rabbles</p><p class="p4-kind" id="p4-k2">Campaigns</p>
        <div class="p4-pts" id="p4-pts2">
          <p id="p4-m0">Our idea:</p>
          <p id="p4-m1">We knew we wanted community features anyway.</p>
          <p id="p4-m2"><span id="p4-m2a">And we realized that instead of relying on an agency,</span> <span id="p4-m2b">we could <span class="blue">crowdsource the status</span> of problems.</span></p>
        </div>
      </div>
    </div>

    <!-- 36: prototypes -->
    <div id="p4-d" class="p4-page">
      <p class="dt-tag" id="p4-tag-4">How we built it</p>
      <p class="t-sm muted" id="p4-figma">A few sketches in Figma, then</p>
      <p class="t-lg" id="p4-click">Prototypes we could <span class="blue">click through</span></p>
      ${screen("p4-s1", "proto-working", "Working")}${arrow("p4-n1")}${screen("p4-s2", "proto-result", "Result")}${arrow("p4-n2")}${screen("p4-s3", "proto-change-location", "Change location")}
      <p class="t-sm muted" id="p4-early">An early prototype</p>
    </div>

    <!-- 37: one design system -->
    <div id="p4-e" class="p4-page">
      <p class="dt-tag" id="p4-tag-5">How we built it <i>·</i> One design system</p>
      <p class="t-lg" id="p4-parts"><span class="muted">One set of</span> parts and rules</p>
      <p class="t-md pname" id="p4-ptag-e">Consistency <span class="muted">and standards</span></p>
      <!-- the app's real parts page (localhost /parts, captured 2026-12-07 as five tiles), rolling slowly in a window -->
      <div id="p4-win"><div id="p4-roll">${[0, 1, 2, 3, 4].map((i) => `<img src="media/p4-parts-${i}.png" alt="">`).join("")}</div></div>
      <p class="t-sm" id="p4-same"><span class="muted">The same button,</span> everywhere</p>
    </div>

    <!-- 38: each piece of work ran through the whole app -->
    <div id="p4-f" class="p4-page">
      <p class="dt-tag" id="p4-tag-6">How we built it <i>·</i> Everyone, the whole app</p>
      <p class="t-lg" id="p4-whole"><span class="muted">Each piece of work,</span> the whole app</p>
      <p class="t-sm" id="p4-piece">One piece of work</p>
      <svg id="p4-run" viewBox="0 0 1700 20"><path pathLength="1" d="M30 10H1630" /></svg>
      ${["Home", "Report", "Rabble", "Campaign", "My activity"].map((n, i) => tile(i, n)).join("")}
      <p class="t-sm muted" id="p4-notone">Not one area per person</p>
      <div id="p4-five">${["Alan", "Alex", "Allena", "Angy", "Brian"].map((n) => `<span><i></i>${n}</span>`).join("")}</div>
      <p class="t-md" id="p4-view"><span class="muted">All five of us kept</span> the whole design in view</p>
    </div>
  </div>`);

  const show = (tl, sel, at, vars = {}) => tl.fromTo(sel, { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.5, ease: "power3.out", ...vars }, at);
  const page = (tl, from, to) => {
    if (from) tl.to(from, { opacity: 0, x: -80, duration: 0.4, ease: "power2.in" }, 0);
    tl.fromTo(to, { opacity: 0, x: 80 }, { opacity: 1, x: 0, duration: 0.55, ease: "power3.out" }, from ? 0.3 : 0.2);
  };
  const press = (tl, sel, at) => tl.to(sel, { scale: 0.94, duration: 0.12, yoyo: true, repeat: 1, ease: "power2.inOut" }, at);
  const draw = (tl, sel, at, dur) => tl.fromTo(sel, { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: dur, ease: "power2.inOut" }, at);
  const html = (tl, sel, value, at) => { const p = { n: 0 }; tl.to(p, { n: 1, duration: 0.01, onUpdate() { const e = document.querySelector(sel); if (e && p.n >= 1) e.innerHTML = value; } }, at); };

  // 31-32. Beat 1. "We'd planned to show report status, but we don't have access to it once the agency has the report."
  add({
    n: "31–32", name: "A plan that changed", speaker: SPEAKER, task: "",
    say: "When we were first designing this app, we'd planned to show report status, but we found out that we don't have access to info about report status once it's received by the agency.",
    enter(tl) {
      Kit.enterPart(tl, "p4", { map: 0.22 });
      page(tl, null, "#p4-a");
      tl.to("#p4-tag-1", { opacity: 1, duration: 0.4 }, 0.3);
      // One click. The card comes in plainly, then "Our plan:" and each line dissolve in with a beat between.
      tl.set("#p4-b1", { opacity: 1 }, 0.3);
      tl.fromTo("#p4-card", { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.6, ease: "power3.out" }, 0.4);
      dissolve(tl, "#p4-l0", 1.3);
      dissolve(tl, "#p4-l1", 2.6);
      dissolve(tl, "#p4-l2", 5.0);
      dissolve(tl, "#p4-l3", 7.4);
    },
  });

  // 33. Beat 2. "We knew we wanted community features anyway, and we realized that instead of relying on an agency, we could crowdsource the status of problems."
  let live2 = false;
  const AT = new URLSearchParams(location.search).has("at") ? Number(new URLSearchParams(location.search).get("at")) : null;
  const clip = () => document.getElementById("p4-v-update");
  add({
    n: 33, name: "Our idea",
    say: "We knew we wanted to add some community features anyway, and we realized that instead of relying on an agency, we could crowdsource the status of problems.",
    live() { live2 = true; }, leave() { live2 = false; clip() && clip().pause(); },
    enter(tl) {
      tl.to("#p4-tag-1", { opacity: 0, duration: 0.3 }, 0); tl.to("#p4-tag-2", { opacity: 1, duration: 0.4 }, 0.3);
      tl.to("#p4-b1", { opacity: 0, duration: 0.3 }, 0);
      // One click. The phone comes in, then each line dissolves in.
      tl.set("#p4-b2", { opacity: 1 }, 0.3);
      tl.fromTo("#p4-phone", { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.6, ease: "power3.out" }, 0.4);
      dissolve(tl, "#p4-m0", 1.3);
      dissolve(tl, "#p4-m1", 2.6);
      dissolve(tl, "#p4-m2a", 5.0);
      dissolve(tl, "#p4-m2b", 7.4); // a beat after the comma
      // Live: the loop plays from its start. Not live (a jump, a still): hold its settled frame, the green Resolved line.
      tl.call(() => { const v = clip(); if (!v) return;
        if (live2) { v.currentTime = 0; v.play().catch(() => {}); }
        else { const go = () => { v.currentTime = AT !== null ? Math.min(Math.max(AT - 0.4, 0), 7.4) : 7.0; }; if (v.readyState >= 1) go(); else v.addEventListener("loadedmetadata", go, { once: true }); }
      }, null, 0.4);
    },
  });

  // 34-35. Beat 3. "And this constraint is what actually led us to the idea for rabbles and campaigns."
  // The same page transforms: no slide change (Alex, Dec 8).
  add({
    n: "34–35", name: "What it led to",
    say: "And this constraint is what actually led us to the idea for rabbles and campaigns.",
    enter(tl) {
      tl.to("#p4-tag-2", { opacity: 0, duration: 0.3 }, 0); tl.to("#p4-tag-2b", { opacity: 1, duration: 0.4 }, 0.3);
      tl.to("#p4-pts2", { opacity: 0, filter: "blur(10px)", duration: 0.6, ease: "power1.in" }, 0);
      // The loop settles under a still of its last frame, so the phone is at rest while it moves.
      tl.to("#p4-still", { opacity: 1, duration: 0.4 }, 0);
      tl.to("#p4-phone", { x: 205, y: -10, scale: 0.88, duration: 0.9, ease: "power3.inOut" }, 0.4);
      tl.fromTo("#p4-phone2", { opacity: 0, y: 30, scale: 0.88 }, { opacity: 1, y: 0, scale: 0.88, duration: 0.6, ease: "power3.out" }, 1.0);
      dissolve(tl, "#p4-k1", 1.5);
      dissolve(tl, "#p4-k2", 2.1);
    },
  });

  // 36. "We sketched a little in Figma, then moved quickly to HTML prototypes we could click through..."
  add({
    n: 36, name: "How we built it",
    say: "We sketched a little in Figma, then moved quickly to HTML prototypes we could click through, to feel how a flow worked before building it.",
    enter(tl) {
      page(tl, "#p4-a", "#p4-d");
      tl.to("#p4-tag-4", { opacity: 1, duration: 0.4 }, 0.3);
      show(tl, "#p4-figma", 0.4);
      // "...then moved quickly to HTML prototypes we could click through..." (from about 2.5 s)
      show(tl, "#p4-click", 2.2);
      show(tl, "#p4-s1", 2.8);
      // "...to feel how a flow worked before building it."
      tl.to("#p4-n1", { opacity: 1, duration: 0.3 }, 5.6);
      show(tl, "#p4-s2", 5.8);
      tl.to("#p4-n2", { opacity: 1, duration: 0.3 }, 6.6);
      show(tl, "#p4-s3", 6.8);
      show(tl, "#p4-early", 7.4);
    },
  });

  // 37. "Every screen is built from one design system, a shared set of components and rules... consistency and standards."
  add({
    n: 37, name: "One design system",
    say: "Every screen is built from one design system, a shared set of components and rules, so the same thing always looks and works the same: consistency and standards.",
    enter(tl) {
      page(tl, "#p4-d", "#p4-e");
      tl.to("#p4-tag-5", { opacity: 1, duration: 0.4 }, 0.3);
      show(tl, "#p4-parts", 0.4);
      // the real parts page comes up at its top; it starts rolling once the build is done (see rest)
      tl.set("#p4-roll", { y: 0 }, 0);
      tl.fromTo("#p4-win", { opacity: 0, y: 60 }, { opacity: 1, y: 0, duration: 0.7, ease: "power3.out" }, 1.0);
      // "...so the same thing always looks and works the same..." (from about 6 s)
      show(tl, "#p4-same", 6.0);
      // "...consistency and standards."
      Kit.named(tl, "#p4-ptag-e", 8.6);
    },
    // The page rolls from top to bottom and back, slowly, for as long as the click is up. It never holds up a press.
    rest: () => [gsap.to("#p4-roll", { y: () => 880 - document.getElementById("p4-roll").offsetHeight, duration: 100, ease: "none", repeat: -1, yoyo: true, repeatDelay: 1.5 })],
  });

  // 38. "And each piece of work ran through the whole app, not one area per person, so all five of us kept..."
  add({
    n: 38, name: "Everyone, the whole app",
    say: "And each piece of work ran through the whole app, not one area per person, so all five of us kept the whole design in view.",
    enter(tl) {
      page(tl, "#p4-e", "#p4-f");
      tl.to("#p4-tag-6", { opacity: 1, duration: 0.4 }, 0.3);
      show(tl, "#p4-whole", 0.4);
      tl.fromTo(".p4-tile", { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.4, ease: "power3.out", stagger: 0.1 }, 0.9);
      // "...each piece of work ran through the whole app..."
      tl.to("#p4-piece", { opacity: 1, duration: 0.3 }, 1.8);
      draw(tl, "#p4-run path", 1.9, 2.0);
      tl.to(".p4-tile", { borderColor: "#4c9aff", boxShadow: "0 0 30px rgba(76,154,255,0.45)", duration: 0.3, stagger: 0.38 }, 2.0);
      // "...not one area per person..."
      show(tl, "#p4-notone", 4.6);
      // "...so all five of us kept the whole design in view."
      tl.fromTo("#p4-five span", { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.35, ease: "power3.out", stagger: 0.12 }, 6.2);
      show(tl, "#p4-view", 7.0);
    },
  });
})();

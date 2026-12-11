// Opening (steps 0 to 2) and Part 1 (steps 3 to 10). The storyboard has the plan for each step.
(() => {
  const { add, loop } = Stage;
  const SPEAKER_1 = "Allena";
  const draw = (tl, targets, at, dur = 0.5, stagger = 0.05) =>
    tl.to(targets, { strokeDashoffset: 0, duration: dur, ease: "power2.out", stagger }, at);
  const pop = (tl, targets, at, vars = {}) =>
    tl.fromTo(targets, { opacity: 0, scale: 0.4 }, { opacity: 1, scale: 1, duration: 0.5, ease: "back.out(2.2)", transformOrigin: "50% 50%", ...vars }, at);

  // 0. The title, up while we plug in.
  add({
    n: 0, name: "Title",
    note: "The title is up while the team sets up.",
    // The map sits to the right of the name, with one problem showing on it.
    enter(tl) {
      tl.set("#title", { opacity: 1 });
      tl.set("#map", { x: 470 });
      tl.set("#map-pins .pin:not(#pin-shelter)", { opacity: 0 });
    },
  });

  // 1. The video. Next moves on and stops it, the same as any other step. When it ends by itself, the stage moves on too.
  const video = () => document.getElementById("video");
  add({
    n: 1, name: "The video",
    note: "The video plays with its own sound. When it ends, the next page comes up by itself.",
    enter(tl) {
      tl.to("#title", { opacity: 0, duration: 0.5, ease: "power2.in" }, 0);
      World.dim(tl, 0, 0, 0.5);
      tl.fromTo("#video-wrap", { opacity: 0, scale: 0.12 }, { opacity: 1, scale: 1, duration: 0.8, ease: "power3.out" }, 0.3);
    },
    live() {
      const v = video(), at = Stage.current;
      v.currentTime = 0;
      v.addEventListener("ended", () => { if (Stage.current === at) Stage.next(); if (Stage.current === at) Stage.next(); }, { once: true });
      v.play().catch(() => {});
    },
    leave() { video().pause(); },
  });

  // 2-3. The video ends, the name comes back, and the team arrives under it. "Hi, we're Team Octopod..."
  add({
    n: "2\u20133", name: "Team Octopod", speaker: SPEAKER_1,
    say: "Hi, we're Team Octopod, and this is our app, FixFinder.",
    enter(tl) {
      tl.to("#video-wrap", { opacity: 0, duration: 0.6 }, 0);
      tl.set("#team-line", { opacity: 0 }, 0);
      tl.to("#title", { opacity: 1, duration: 0.6 }, 0);
      World.dim(tl, 1, 0.1, 0.9);
      tl.to("#team-line", { opacity: 1, duration: 0.6, ease: "power2.out" }, 0.8);
    },
  });

  // 4-7, The Detour: three clicks over one page that builds. Who it's for; what we found; what comes of it.
  // The street and its people are the map's own: a blue line, white dots, amber pins where something is broken.
  const PINS = [400, 960, 1520], SY = 884;
  const CARDS = [
    { img: "sidewalk", who: "Pedestrians", guesses: ["Public Works?", "Berkeley 311?"] },
    { img: "bus-shelter-glass", who: "Transit riders", guesses: ["AC Transit?", "Berkeley 311?"] },
    { img: "pothole", who: "Cyclists", guesses: ["Caltrans?", "Public Works?"] },
  ];
  // The street, bending round each pin on one side (s = -1 above, 1 below).
  const around = (s) => `M-40 ${SY}` + PINS.map((cx) => `H${cx - 170}C${cx - 100} ${SY} ${cx - 95} ${SY + s * 50} ${cx - 25} ${SY + s * 50}H${cx + 25}C${cx + 95} ${SY + s * 50} ${cx + 100} ${SY} ${cx + 170} ${SY}`).join("") + `H1960`;
  const WAIT = [0, 30, 56, 90, 118]; // how far back from a pin each waiting person stands
  Stage.mount(`<div id="detour" class="layer">
    <p id="dt-for">FixFinder is for the people who rely most on Berkeley's <b>streets, sidewalks, and stops</b></p>
    <p class="dt-tag" id="dt-tag-4">The problem <i>·</i> Who it's for</p><p class="dt-tag" id="dt-tag-5">The problem <i>·</i> Our research</p><p class="dt-tag" id="dt-tag-6">The problem <i>·</i> The outcome</p>
    <div id="dt-found"><p id="dt-iv">We interviewed <b>four people</b> and watched <b>two</b> try to report a problem</p>
      <p id="dt-ask">Who fixes this?</p><p id="dt-stat"><span><b>3 of the 4</b> didn't know</span><span>who was responsible.</span></p></div>
    <p id="dt-never"><span>Never reported.</span> <span>Never fixed.</span></p>
    <svg id="dt-floor" viewBox="0 0 1920 1080">
      <path id="dt-street" pathLength="1" d="M-40 ${SY}H1960"/>
      <g id="dt-split">${[-1, 1].map((s) => `<path class="dt-lane" pathLength="1" d="${around(s)}"/>`).join("")}</g>
      <path id="dt-flow" class="dt-people" d="M-40 ${SY}H1960"/>
      <g id="dt-go-flow"><path class="dt-people" style="stroke-dasharray:0.1 310" d="${around(-1)}"/><path class="dt-people" style="stroke-dasharray:0.1 390;stroke-dashoffset:-140" d="${around(1)}"/></g>
      <g id="dt-waiting">${PINS.map((cx, z) => WAIT.map((w, k) => `<circle class="dt-wait" cx="${cx - 58 - w - ((z + k) % 2) * 6}" cy="${SY}" r="9"/>`).join("")).join("")}</g>
      ${PINS.map((cx) => `<g class="dt-pin" transform="translate(${cx} ${SY})"><circle class="halo" r="34"/><circle class="core" r="12"/></g>`).join("")}
    </svg>
    <div id="dt-cards">${CARDS.map((c, i) => `<div class="dt-card" id="dt-card-${i}" style="left:${PINS[i] - 170}px">
      <div class="dt-photo"><img src="img/${c.img}.webp" alt=""></div>
      <p class="dt-who">${c.who}</p>
      <p class="dt-guess">${c.guesses.map((g) => `<span>${g}</span>`).join("")}</p>
    </div>`).join("")}</div>
  </div>`);

  // 4. Who it's for.
  add({
    n: 4, name: "Who it's for",
    say: "FixFinder is for the people who rely most on Berkeley's streets, sidewalks, and stops: pedestrians, transit riders, and cyclists, and anyone who cares about them.",
    enter(tl) {
      tl.to("#title", { opacity: 0, duration: 0.45, ease: "power2.in" }, 0);
      World.dim(tl, 0.14, 0, 0.6);
      // the map goes back to where the rest of the talk expects it, with every problem showing
      tl.to("#map", { x: -190, duration: 0.6, ease: "power2.inOut" }, 0);
      tl.to("#map-pins .pin", { opacity: 1, duration: 0.6 }, 0);
      tl.set("#detour", { opacity: 1 }, 0.2);
      tl.to("#dt-tag-4", { opacity: 1, duration: 0.4 }, 0.25);
      tl.fromTo("#dt-for", { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 0.5, ease: "power3.out" }, 0.3);
      tl.fromTo("#dt-street", { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.9, ease: "power2.inOut" }, 0.5);
      tl.fromTo("#dt-flow", { opacity: 0 }, { opacity: 1, duration: 0.6 }, 1.1);
      // the three arrive one at a time, each over the spot it is about
      tl.fromTo(".dt-card", { opacity: 0, y: 70 }, { opacity: 1, y: 0, duration: 0.6, ease: "power3.out", stagger: 0.55 }, 1.0);
      tl.fromTo(".dt-pin", { opacity: 0 }, { opacity: 1, duration: 0.4, stagger: 0.55 }, 1.2);
    },
    rest: () => [
      gsap.to("#dt-flow", { strokeDashoffset: -230.1, duration: 3.6, ease: "none", repeat: -1 }),
      gsap.to(".dt-card", { y: -8, duration: 3.2, ease: "sine.inOut", repeat: -1, yoyo: true, stagger: 0.5 }),
    ],
  });

  // 5. What we found.
  add({
    n: 5, name: "Our research",
    say: "We interviewed four people who walk, scoot, and bike around campus, and watched two of them try to report a problem. Three of the four didn't know who was responsible for fixing it.",
    enter(tl) {
      tl.to("#dt-for", { opacity: 0, y: -20, duration: 0.35, ease: "power2.in" }, 0);
      tl.to("#dt-tag-4", { opacity: 0, duration: 0.3 }, 0); tl.to("#dt-tag-5", { opacity: 1, duration: 0.4 }, 0.3);
      tl.to("#dt-flow", { opacity: 0, duration: 0.4 }, 0);
      // Timed to the two sentences: a beat to look, sentence one (about 1.5s to 6s), sentence two (from about 6.5s).
      tl.set("#dt-found", { opacity: 1 }, 0.3);
      tl.fromTo("#dt-iv", { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.6, ease: "power3.out" }, 0.4);
      // "four people who walk, scoot, and bike": people reach each spot, one by one, and stop
      tl.fromTo(".dt-wait", { opacity: 0, x: -220 }, { opacity: 1, x: 0, duration: 1.2, ease: "power2.out", stagger: 0.12 }, 1.2);
      // "watched two of them try to report a problem"
      tl.fromTo("#dt-ask", { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.7, ease: "power3.out" }, 3.4);
      // "Three of the four didn't know who was responsible"
      tl.fromTo(".dt-guess", { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.5, stagger: 0.7 }, 6.4);
      tl.fromTo("#dt-stat", { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.7, ease: "power3.out" }, 8.0);
    },
    rest: () => [
      gsap.to(".dt-wait", { x: -10, duration: 1.3, ease: "sine.inOut", repeat: -1, yoyo: true, stagger: { each: 0.17, from: "random" } }),
      gsap.to(".dt-card", { y: -8, duration: 3.2, ease: "sine.inOut", repeat: -1, yoyo: true, stagger: 0.5 }),
      gsap.timeline({ repeat: -1 }).to(".dt-guess span:first-child", { opacity: 0, duration: 0.3 }, 2.4).to(".dt-guess span:last-child", { opacity: 1, duration: 0.3 }, 2.6)
        .to(".dt-guess span:last-child", { opacity: 0, duration: 0.3 }, 5.0).to(".dt-guess span:first-child", { opacity: 1, duration: 0.3 }, 5.2).to({}, { duration: 0.1 }, 5.4),
    ],
  });

  // 6-7. What comes of it.
  add({
    n: "6–7", name: "The outcome",
    say: "So most problems never get reported, never get fixed, and people learn to go around them.",
    enter(tl) {
      tl.to("#dt-found, .dt-guess", { opacity: 0, duration: 0.35 }, 0);
      tl.to("#dt-tag-5", { opacity: 0, duration: 0.3 }, 0); tl.to("#dt-tag-6", { opacity: 1, duration: 0.4 }, 0.3);
      tl.to(".dt-photo img", { filter: "grayscale(1) brightness(0.6)", duration: 0.8 }, 0.1);
      tl.to(".dt-who", { color: "#6e7077", duration: 0.8 }, 0.1);
      tl.fromTo("#dt-never span", { opacity: 0, y: 40 }, { opacity: 1, y: 0, duration: 0.5, ease: "power3.out", stagger: 0.5 }, 0.4);
      // the street parts round each spot, and the people with it
      tl.to(".dt-wait", { opacity: 0, x: 40, duration: 0.5, stagger: 0.02 }, 1.3);
      tl.to("#dt-street", { opacity: 0.25, duration: 0.6 }, 1.3);
      tl.fromTo(".dt-lane", { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 1.4, ease: "power2.inOut" }, 1.3);
      tl.fromTo("#dt-go-flow", { opacity: 0 }, { opacity: 1, duration: 0.6 }, 2.2);
    },
    rest: () => [gsap.to("#dt-go-flow path", { strokeDashoffset: (i) => (i ? -140 - 390.1 : -310.1), duration: (i) => (i ? 6.2 : 5), ease: "none", repeat: -1 })],
  });

  // 8. "Today they'd use Berkeley's 311..."
  const cap = (tl, show, hide, at) => {
    if (hide) tl.to(hide, { opacity: 0, y: -16, duration: 0.3 }, at);
    tl.fromTo(show, { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 0.45, ease: "power3.out" }, at + 0.25);
  };
  const fizzle = (sel, points, repeat, delay = 0) => {
    const t = gsap.timeline({ repeat, repeatDelay: 0.7, delay });
    t.set(sel, { attr: { cx: points[0][0], cy: points[0][1], r: 12 }, opacity: 1 });
    points.slice(1).forEach(([cx, cy, dur]) => t.to(sel, { attr: { cx, cy }, duration: dur, ease: "none" }));
    t.to(sel, { attr: { r: 60 }, opacity: 0, duration: 0.5, ease: "power2.out" });
    return t;
  };
  const TRY_A = [[300, 950], [300, 600, 0.7], [820, 600, 1.0]];
  const TRY_B = [[1300, 1150], [1300, 980, 0.5], [1230, 980, 0.25]];
  const TRY_C = [[1950, 980], [1640, 980, 0.6]];
  const GAP_AT = 7.5; // seconds 311 and its city departments hold before the others arrive ("If the problem belongs to the state...")
  add({
    n: "8\u20139", name: "Berkeley 311",
    say: "Berkeley has a service line, 311, for reporting problems to the city. But it only works when the city is the one responsible. If the problem belongs to the state, to BART, or to AC Transit, you have to report to them.",
    enter(tl) {
      tl.to("#detour", { opacity: 0, duration: 0.45 }, 0);
      World.dim(tl, 1, 0.1, 0.6);
      World.look(tl, { x: 1050, y: 900, zoom: 0.74, tilt: 40, dur: 1.2 });
      tl.set("#m-311, #m-city", { opacity: 1 }, 0.5);
      tl.fromTo("#m-311 .hub, #m-311 .hubtext", { opacity: 0, scale: 0.3, svgOrigin: "1150 700" }, { opacity: 1, scale: 1, svgOrigin: "1150 700", duration: 0.5, ease: "back.out(2.2)" }, 0.5);
      tl.fromTo("#m-city .route", { opacity: 0 }, { opacity: 1, duration: 0.4, stagger: 0.07 }, 0.9);
      tl.fromTo("#m-city .dept", { opacity: 0 }, { opacity: 1, duration: 0.4, stagger: 0.07 }, 1.05);
      tl.set("#caption", { opacity: 1 }, 0);
      cap(tl, "#cap-8", null, 0.8);
      tl.to("#tag-8", { opacity: 1, duration: 0.4 }, 0.5);

      const g = GAP_AT;
      tl.set("#m-orphans", { opacity: 1 }, g);
      tl.set("#m-orphans .pulse", { opacity: 0 }, g);
      tl.fromTo("#m-orphans .try", { opacity: 0 }, { opacity: 0.7, duration: 0.4, stagger: 0.25 }, g);
      tl.to("#pin-sanpablo", { scale: 1.9, svgOrigin: "300 950", duration: 0.45, ease: "back.out(3)" }, g);
      tl.to("#pin-station", { scale: 1.9, svgOrigin: "1300 1150", duration: 0.45, ease: "back.out(3)" }, g + 0.25);
      tl.to("#pin-bus", { scale: 1.9, svgOrigin: "1950 980", duration: 0.45, ease: "back.out(3)" }, g + 0.5);
      tl.to("#own-sanpablo", { opacity: 0.9, duration: 0.6 }, g + 0.7);
      tl.fromTo("#m-orphans .owner", { opacity: 0 }, { opacity: 1, duration: 0.5, stagger: 0.25 }, g + 0.8);
      tl.to("#m-orphans .noanswer", { opacity: 1, duration: 0.3 }, g + 1.1);
      cap(tl, "#cap-9", "#cap-8", g + 0.3);
      tl.add(fizzle("#pulse-a", TRY_A, 1), g + 1.2);
      tl.add(fizzle("#pulse-b", TRY_B, 2), g + 1.6);
      tl.add(fizzle("#pulse-c", TRY_C, 2), g + 2.0);
    },
    rest: () => [loop("#m-311 .hub", { scale: 1.07, svgOrigin: "1150 700", duration: 1.5 })],
  });

  // 10. Solve SF, on its own click.
  add({
    n: 10, name: "Solve SF",
    say: "Solve SF turns a photo into a 311 report for you, but only in San Francisco. And neither Solve SF nor 311 lets neighbors act together.",
    enter(tl) {
      const SF_AT = 0;
      World.look(tl, { x: 560, y: 900, zoom: 0.56, dur: 1.1, at: SF_AT });
      tl.to("#m-orphans .try, #m-orphans .noanswer", { opacity: 0.35, duration: 0.4 }, SF_AT);
      tl.fromTo("#m-sf", { opacity: 0, x: -300 }, { opacity: 1, x: 0, duration: 0.9, ease: "power3.out" }, SF_AT + 0.2);
      tl.to("#map .lones", { opacity: 1, duration: 0.5, stagger: 0.25 }, SF_AT + 1.0);
      cap(tl, "#cap-10", "#cap-9", SF_AT + 0.3);
    },
    rest: () => [loop("#map .lone", { scale: 1.6, transformOrigin: "50% 50%", duration: 0.9, stagger: { each: 0.45, repeat: -1, yoyo: true } })],
  });
})();

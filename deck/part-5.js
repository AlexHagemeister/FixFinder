// Part 5 (Brian): room for the small things, and the close. Steps 39 to 46, five clicks.
// Click 1 gathers the six principle tags from Parts 2 to 4. Clicks 2 to 5 show the real app in a phone frame:
// each is a simulator recording named in CLIPS (the raw takes are in video/media/raw/, dated 2026-12-07, with the
// waits cut out; SIMULATOR-TAKES.md there lists every take and cut). A clip plays, and its chime sounds, only when
// its step is reached with Next. Reached any other way (going back, a link to the page, a still) the clip just
// shows the frame it would have got to.
// The camera comes in close once (41-42), stays close through Leave and Undo (43), and pulls back once (44-45).
// While it is close the clip loops, with the key moments frozen for a beat and the touches drawn into the clip.
// The chime sounds on the first pass only. Cue words build on a steady beat; they are not timed to the speaker.
(() => {
  const { add, mount } = Stage;
  const SPEAKER = "Brian";

  // Simulator recordings, in deck/media/. null = not recorded yet, so the placeholder shows. Home is a still.
  const CLIPS = { join: "p5-join-loop.mp4", leave: "p5-leave-loop.mp4", sent: "p5-sent.mp4", home: "p5-home.png" };
  const LOOPS = ["join", "leave"];
  // A loop ends by dissolving back to its first frame, so its resting frame (Joined, settled) is a little before the end.
  const REST = { join: 3.6, leave: 5.6 };
  // The app's own sounds for joining and for a report reaching Sent.
  const CHIMES = { join: new Audio("media/p5-cue-join.wav"), sent: new Audio("media/p5-cue-sent.wav") };
  const WAITING = {
    join: "Home, the bus shelter rabble’s card pressed, its page opens, Join the rabble, Joined with sparks",
    leave: "Joined tapped, Leave this rabble?, Leave rabble, the toast with Undo, Undo, Joined is back",
    sent: "A pothole report reaching Sent: the big green check and its sparks",
    home: "Home, at rest",
  };
  const screen = (key) => `<div class="p5-screen" id="p5-s-${key}">` + (!CLIPS[key]
    ? `<div class="p5-wait"><b>Simulator recording</b><span>${WAITING[key]}</span></div>`
    : CLIPS[key].endsWith(".png") ? `<img src="media/${CLIPS[key]}" alt="">`
    : `<video id="p5-v-${key}" src="media/${CLIPS[key]}" preload="auto" muted playsinline${LOOPS.includes(key) ? " loop" : ""}></video>`) + `</div>`;

  // The step being arrived at by a press of Next. Only then do clips play and chimes sound.
  let liveStep = null;
  const AT = new URLSearchParams(location.search).has("at") ? Number(new URLSearchParams(location.search).get("at")) : null;
  // The stage is rebuilt on every jump, so a clip's element is looked up each time, never kept.
  const vid = (key) => document.getElementById("p5-v-" + key);
  const seek = (v, t) => {
    const go = () => { v.currentTime = Math.max(0, Math.min(t, v.duration - 0.05)); };
    if (v.readyState >= 1) go(); else v.addEventListener("loadedmetadata", go, { once: true });
  };
  // Start a step's clip `at` seconds into its build. Not live: show the frame the clip would be on.
  const play = (tl, n, key, at) => tl.call(() => {
    const v = vid(key);
    if (!v) return;
    if (liveStep === n) { v.currentTime = 0; v.play().catch(() => {}); }
    else seek(v, AT !== null && Stage.find(String(n).replace("\u2013", "-")) === Stage.current ? AT - at : REST[key] || 1e6);
  }, null, at);
  const chime = (tl, n, key, at) => tl.call(() => {
    if (liveStep !== n || Stage.STILL) return;
    CHIMES[key].currentTime = 0;
    CHIMES[key].play().catch(() => {});
  }, null, at);
  const live = (n) => ({ live() { liveStep = n; }, leave() { liveStep = null; Object.keys(CLIPS).forEach((k) => vid(k) && vid(k).pause()); Object.values(CHIMES).forEach((a) => a.pause()); } });
  // A browser only lets a page make sound after a press, so the first press readies the chimes.
  const ready = () => Object.values(CHIMES).forEach((a) => { a.muted = true; a.play().then(() => { a.pause(); a.currentTime = 0; a.muted = false; }).catch(() => { a.muted = false; }); });
  ["keydown", "pointerdown"].forEach((e) => addEventListener(e, ready, { once: true }));

  const TAGS = ["Visibility of system status", "User control and freedom", "Error prevention", "A true system image", "Recognition rather than recall", "Consistency and standards"];
  // Cue lines in the stage's usual two-tone type. They build into a short stack.
  const cue = (id, words) => `<p class="t-lg p5-cue" id="${id}">${words}</p>`;

  mount(`<div id="p5" class="part">
    <!-- 39-40: the principles, then what we put first -->
    <div id="p5-a" class="p5-page">
      <p class="dt-tag" id="p5-tag-1">Room for the small things <i>·</i> Our priorities</p>
      <p class="t-md" id="p5-practice"><span class="muted">Design principles,</span> in practice</p>
      <div id="p5-tags">${TAGS.map((t) => `<div class="ptag">${t}</div>`).join("")}</div>
      <p class="t-lg" id="p5-first">Experience <span class="muted">first</span></p>
      <p class="t-lg" id="p5-room"><span class="muted">Room for</span> design and execution</p>
    </div>

    <!-- 41-46: the real app in a phone, with cue words beside it -->
    <div id="p5-b" class="p5-page">
      <p class="dt-tag" id="p5-tag-2">Room for the small things <i>·</i> Joining a rabble</p>
      <p class="dt-tag" id="p5-tag-3">Room for the small things <i>·</i> User control and freedom</p>
      <p class="dt-tag" id="p5-tag-4">Room for the small things <i>·</i> Together</p>
      <div id="p5-scrim"></div>
      <div id="p5-phone">${["join", "leave", "sent", "home"].map(screen).join("")}</div>

      <p class="t-sm muted" id="p5-details">Time for the details</p>
      ${cue("p5-c-cards", `Cards <span class="muted">give</span>`)}${cue("p5-c-joined", `Joined <span class="muted">pops in</span>`)}${cue("p5-c-sparks", `Sparks <span class="muted">fly</span>`)}${cue("p5-c-chime", `<span class="muted">A soft</span> chime`)}
      ${cue("p5-c-leave", "Leave")}${cue("p5-c-undo", `Undo <span class="muted">brings you back</span>`)}
      <p class="t-md" id="p5-back"><span class="muted">Reversible</span> changes</p>

      <p id="p5-subtle" class="muted">These details are subtle.</p>
      <p id="p5-pothole"><span id="p5-tog">But <span class="fgw">together</span>,</span> <span id="p5-make">they can make even<br>something as ordinary as<br><span class="fgw">reporting a pothole</span></span></p>
      <p id="p5-sent"><span id="p5-feel" class="muted">feel</span> <span id="p5-vib" class="blue">vibrant</span> <span id="p5-and" class="muted">and</span> <span id="p5-alive" class="green">alive.</span></p>

      <div id="p5-qr"><p>Try it on your phone</p><img src="img/qr-fixfinder.svg" alt="QR code for fixfinder.alexhagemeister.workers.dev"></div>
      <div id="p5-close">
        <p class="t-lg" id="p5-thanks">Thank you</p>
        <p id="p5-name">FixFinder</p>
        <p id="p5-tagline">Snap it. We’ll find who fixes it.</p>
        <p id="p5-team"><b>Team Octopod</b>Alan, Alex, Allena, Angy, Brian</p>
      </div>
    </div>
  </div>`);

  const show = (tl, sel, at, vars = {}) => tl.fromTo(sel, { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.5, ease: "power3.out", ...vars }, at);
  const hide = (tl, sel, at) => tl.to(sel, { opacity: 0, y: -20, duration: 0.35, ease: "power2.in" }, at);
  // The beat that cue words build on.
  const BEAT = 0.8;
  const build = (tl, sels, at) => sels.forEach((sel, i) => show(tl, sel, at + i * BEAT));
  // The camera: a close shot of the lower part of the phone (from under the photo to the bottom button), twice the size.
  // While it is close, the top of the phone fades into the dark so the section label stays readable over it.
  const closeIn = (tl, at) => { tl.to("#p5-phone", { scale: 2, x: 10, y: -702, duration: 0.9, ease: "power2.inOut" }, at); tl.to("#p5-scrim", { opacity: 1, duration: 0.9 }, at); };
  const pullBack = (tl, at) => { tl.to("#p5-phone", { scale: 1, x: 0, y: 0, duration: 0.9, ease: "power2.inOut" }, at); tl.to("#p5-scrim", { opacity: 0, duration: 0.6 }, at); };
  const relabel = (tl, from, to) => { tl.to(from, { opacity: 0, duration: 0.3 }, 0.1); tl.to(to, { opacity: 1, duration: 0.4 }, 0.3); };
  const page = (tl, from, to) => {
    if (from) tl.to(from, { opacity: 0, x: -80, duration: 0.4, ease: "power2.in" }, 0);
    tl.fromTo(to, { opacity: 0, x: 80 }, { opacity: 1, x: 0, duration: 0.55, ease: "power3.out" }, from ? 0.3 : 0.2);
  };
  // One phone screen gives way to the next.
  const cut = (tl, from, to, at) => { tl.to("#p5-s-" + from, { opacity: 0, duration: 0.4 }, at); tl.to("#p5-s-" + to, { opacity: 1, duration: 0.4 }, at); };

  // 39-40. "Our priority was putting the design principles we've learned into practice. So, we put user experience..."
  add({
    n: "39–40", name: "Our priorities", speaker: SPEAKER, task: "",
    say: "Our priority was putting the design principles we've learned into practice. So, we put user experience ahead of revenue model, and scoped to leave room for design and execution.",
    enter(tl) {
      Kit.enterPart(tl, "p5", { map: 0.22 });
      page(tl, null, "#p5-a");
      tl.to("#p5-tag-1", { opacity: 1, duration: 0.4 }, 0.3);
      // "Our priority was putting the design principles we've learned into practice."
      show(tl, "#p5-practice", 0.4);
      tl.fromTo("#p5-tags .ptag", { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.45, ease: "power3.out", stagger: 0.3 }, 1.2);
      // "So, we put user experience ahead of revenue model..." (from about 6.5 s)
      tl.to("#p5-practice, #p5-tags", { opacity: 0.35, duration: 0.5 }, 6.2);
      show(tl, "#p5-first", 6.5);
      // "...and scoped to leave room for design and execution."
      show(tl, "#p5-room", 9.6);
    },
  });

  // 41-42. "That left time for the details. Watch as someone joins a rabble. Cards give a little under your finger..."
  add({
    n: "41–42", name: "Joining a rabble", ...live("41–42"),
    say: "That left time for the details. Watch as someone joins a rabble. Cards give a little under your finger. The Joined chip pops in, sparks fly, and a soft chime plays.",
    enter(tl) {
      page(tl, "#p5-a", "#p5-b");
      tl.to("#p5-tag-2", { opacity: 1, duration: 0.4 }, 0.3);
      // "That left time for the details."
      show(tl, "#p5-details", 0.5);
      tl.fromTo("#p5-phone", { opacity: 0, y: 120 }, { opacity: 1, y: 0, duration: 0.8, ease: "power3.out" }, 0.6);
      tl.set("#p5-s-join", { opacity: 1 }, 0.6);
      // "Watch as someone joins a rabble": move in close before anything is touched, and stay.
      tl.set("#p5-phone", { transformOrigin: "0 0" }, 0);
      closeIn(tl, 3.1);
      // The clip loops: card pressed, its page opens, Join the rabble, the Joined chip 2.55 s in. Chime on the first pass.
      play(tl, "41–42", "join", 4.2);
      chime(tl, "41–42", "join", 6.75);
      build(tl, ["#p5-c-cards", "#p5-c-joined", "#p5-c-sparks", "#p5-c-chime"], 4.4);
    },
  });

  // 43. "Leave, and Undo brings you right back. We made changes reversible, so you stay in charge."
  add({
    n: 43, name: "User control and freedom", ...live(43),
    say: "Leave, and Undo brings you right back. We made changes reversible, so you stay in charge.",
    enter(tl) {
      // Still close. The clip loops: Joined tapped, Leave rabble, the toast, Undo, Joined is back.
      // The loop before stopped wherever it was: rest it on its last frame (Joined) so the change of clip is clean.
      tl.call(() => vid("join") && seek(vid("join"), REST.join), null, 0);
      hide(tl, "#p5-details, #p5-c-cards, #p5-c-joined, #p5-c-sparks, #p5-c-chime", 0.1);
      cut(tl, "join", "leave", 0.3);
      play(tl, 43, "leave", 0.5);
      relabel(tl, "#p5-tag-2", "#p5-tag-3");
      build(tl, ["#p5-c-leave", "#p5-c-undo", "#p5-back"], 0.6);
    },
  });

  // 44-45. "These details are subtle. But together, they can make even something as ordinary as reporting a pothole..."
  add({
    n: "44–45", name: "Together", ...live("44–45"),
    say: "These details are subtle. But together, they can make even something as ordinary as reporting a pothole feel vibrant and alive.",
    enter(tl) {
      // The details have been shown: pull back to the whole phone, once.
      hide(tl, "#p5-c-leave, #p5-c-undo, #p5-back", 0.1);
      tl.call(() => vid("leave") && seek(vid("leave"), REST.leave), null, 0);
      pullBack(tl, 0.2);
      relabel(tl, "#p5-tag-3", "#p5-tag-4");
      // "These details are subtle. But together..."
      const dissolve = (sel, at) => tl.fromTo(sel, { opacity: 0, filter: "blur(10px)" }, { opacity: 1, filter: "blur(0px)", duration: 1.4, ease: "power1.inOut" }, at);
      dissolve("#p5-subtle", 0.5);
      // "But together," then a beat
      dissolve("#p5-tog", 2.6);
      cut(tl, "leave", "sent", 2.4);
      // The clip: the pothole being worked on, the report checked, then Sent 4.5 s in.
      play(tl, "44–45", "sent", 2.5);
      chime(tl, "44–45", "sent", 7.0);
      // "...they can make even something as ordinary as reporting a pothole..." (from about 4 s)
      dissolve("#p5-make", 4.2);
      // "...feel vibrant and alive."
      dissolve("#p5-feel, #p5-vib", 7.0);
      dissolve("#p5-and, #p5-alive", 7.9);
      // The city behind comes up as the line lands.
      tl.to("#world", { opacity: 0.4, duration: 2.4, ease: "power1.inOut" }, 7.0);
    },
  });

  // 46. "Thank you."
  add({
    n: 46, name: "Thank you",
    say: "Thank you.",
    enter(tl) {
      tl.to("#p5-tag-4", { opacity: 0, duration: 0.3 }, 0.1);
      hide(tl, "#p5-subtle, #p5-pothole, #p5-sent", 0.1);
      cut(tl, "sent", "home", 0.3);
      // The phone slides left so the phone, the words and the code sit centred as one group (165 px clear each side).
      tl.to("#p5-phone", { x: -85, duration: 0.9, ease: "power2.inOut" }, 0.1);
      tl.to("#world", { opacity: 0.16, duration: 1.2 }, 0.2); // dim enough that no street reads through the words
      show(tl, "#p5-thanks", 0.4);
      show(tl, "#p5-name", 1.4);
      show(tl, "#p5-tagline", 1.8);
      show(tl, "#p5-team", 2.4);
      // The live app, to scan during questions. The code is a local file (img/qr-fixfinder.svg), made with qrencode.
      show(tl, "#p5-qr", 3.0);
    },
  });
})();

// The map under the whole talk: the camera that travels across it, and the slow life that never stops.
const World = (() => {
  // The stage point a map location lands on when the camera looks at it (the tilt's own pivot).
  const CX = 960, CY = 626;

  // Look at map point (x, y) at a zoom. Tilt is in degrees: 54 is the usual view, 0 is from straight above.
  function look(tl, { x, y, zoom = 1, tilt, dur = 1.3, at = 0 }) {
    tl.to("#map", { x: CX - x * zoom, y: CY - y * zoom, scale: zoom, duration: dur, ease: "power3.inOut" }, at);
    if (tilt !== undefined) tl.to("#tilt", { rotationX: tilt, duration: dur, ease: "power3.inOut" }, at);
  }

  // Dim the map when the stage's own content needs the room's eyes.
  function dim(tl, opacity, at = 0, dur = 0.8) {
    tl.to("#world", { opacity, duration: dur, ease: "power2.out" }, at);
  }

  // People as dots, moving along the streets. Placed by a fixed sequence so every run looks the same.
  const ROUTES = [
    [300, 100, 300, 1500], [1150, 150, 1150, 1500], [1300, 100, 1300, 1500], [1700, 820, 1700, 1500],
    [150, 600, 1420, 600], [250, 1150, 2200, 1150],
  ];
  function ambient() {
    const g = document.getElementById("map-dots");
    const tweens = [];
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 18; i++) {
      const [x1, y1, x2, y2] = ROUTES[i % ROUTES.length];
      const c = document.createElementNS("http://www.w3.org/2000/svg", "circle");
      c.setAttribute("r", 7);
      const from = rnd(), to = rnd();
      c.setAttribute("cx", x1 + (x2 - x1) * from);
      c.setAttribute("cy", y1 + (y2 - y1) * from);
      g.appendChild(c);
      tweens.push(gsap.fromTo(c,
        { attr: { cx: x1 + (x2 - x1) * from, cy: y1 + (y2 - y1) * from } },
        { attr: { cx: x1 + (x2 - x1) * to, cy: y1 + (y2 - y1) * to }, duration: 16 + rnd() * 22, ease: "sine.inOut", repeat: -1, yoyo: true }));
    }
    tweens.push(gsap.to("#drift", { x: 36, y: -14, rotation: 0.6, duration: 19, ease: "sine.inOut", repeat: -1, yoyo: true }));
    return tweens;
  }

  return { look, dim, ambient };
})();

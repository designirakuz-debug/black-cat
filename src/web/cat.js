(() => {
  var __defProp = Object.defineProperty;
  var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
  var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);

  // src/cat/cat-draw.ts
  var INK = "#0b0b0c";
  var YELLOW = "#efcb6a";
  var NS = "http://www.w3.org/2000/svg";
  var el = (tag, attrs = {}, parent) => {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, String(attrs[k]));
    if (parent) parent.appendChild(e);
    return e;
  };
  function smooth(pts) {
    let d = `M${pts[0][0].toFixed(2)},${pts[0][1].toFixed(2)}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
      const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
      const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
      d += `C${c1[0].toFixed(2)},${c1[1].toFixed(2)} ${c2[0].toFixed(2)},${c2[1].toFixed(2)} ${p2[0].toFixed(2)},${p2[1].toFixed(2)}`;
    }
    return d;
  }
  var HEAD_D = "M0,-31.5 C21,-31.5 35,-26 39.5,-12 C42.5,-2 42,12 37,21 C30,31 16,34 0,34 C-16,34 -30,31 -37,21 C-42,12 -42.5,-2 -39.5,-12 C-35,-26 -21,-31.5 0,-31.5Z";
  var EAR_D = "M11,-29 C16.5,-35 21.5,-42 25,-46.6 C28,-50.4 33.2,-50 34.1,-45.6 C35.4,-37.5 37.5,-24 39.6,-12 L37,2 L18,-12Z";
  var EAR_PIVOT = [27, -24];
  function buildHead(parent, o = {}) {
    const g = el("g", { class: "head" }, parent);
    const ears = [-1, 1].map((s) => {
      const outer = el("g", { transform: `scale(${s},1)` }, g);
      const e = el("g", {}, outer);
      el("path", { d: EAR_D, fill: INK }, e);
      return e;
    });
    el("path", { d: HEAD_D, fill: INK }, g);
    const wh = el("g", { stroke: INK, "stroke-width": 1.3, "stroke-linecap": "round", fill: "none" }, g);
    const whisk = [];
    if (o.whiskers !== false) for (const s of [-1, 1]) {
      const w = el("g", {}, wh);
      whisk.push({ g: w, s });
      el("path", { d: `M${s * 37},9 Q${s * 44},7 ${s * 50},6.5` }, w);
      el("path", { d: `M${s * 37},13.5 Q${s * 44},14 ${s * 49.5},15.5` }, w);
    }
    const face = el("g", { class: "face" }, g);
    const eyes = [-1, 1].map((s) => {
      const e = el("g", { transform: `translate(${s * 18},2)` }, face);
      const open = el("circle", { r: 10.4, fill: INK, stroke: YELLOW, "stroke-width": 2 }, e);
      const shut = el("path", { d: "M-9.5,1 Q0,7 9.5,1", fill: "none", stroke: YELLOW, "stroke-width": 2.1, "stroke-linecap": "round", style: "display:none" }, e);
      const glint = el("g", { fill: "#fff" }, e);
      el("circle", { r: 2.6, cx: -3.6, cy: -3.6 }, glint);
      el("circle", { r: 1.1, cx: 2.6, cy: 3 }, glint);
      return { g: e, open, shut, glint, s };
    });
    return { g, ears, face, eyes, whisk };
  }
  function tailPts(t, sway) {
    const pts = [[t.x, t.y]];
    let a = t.a, x = t.x, y = t.y;
    for (let i = 0; i < t.n; i++) {
      const k = i / (t.n - 1);
      a += t.c + (t.ck || 0) * k + sway * (0.25 + 0.75 * k);
      x += Math.cos(a) * t.len;
      y += Math.sin(a) * t.len;
      pts.push([x, y]);
    }
    return pts;
  }
  var leg = (p, x1, y1, x2, y2, w = 12) => el("path", { d: `M${x1},${y1} L${x2},${y2}`, stroke: INK, "stroke-width": w, "stroke-linecap": "round", fill: "none" }, p);
  var blob = (p, d) => el("path", { d, fill: INK }, p);
  var POSES = {
    sit: {
      // 3/4 sit: tall pear body, haunch bulge, tail along the ground curling up
      head: { x: 2, y: -96, s: 1, turn: 0.35, rot: 3 },
      tail: { x: 26, y: -5, a: -0.08, c: -0.03, ck: -0.34, n: 11, len: 6.8, w: 11 },
      draw(p) {
        blob(p, "M-24,-74 C-30,-60 -44,-44 -44,-22 C-44,-6 -36,0 -24,0 L-4,0 Q-1.5,-4.5 1,0 L18,0 C28,0 33,-6 32,-18 C31,-36 26,-58 24,-74Z");
      }
    },
    stand: {
      // chunky long body, short legs, head over the front, tail straight up
      head: { x: 22, y: -76, s: 1, turn: 0.35, rot: -2 },
      tail: { x: -52, y: -58, a: -1.7, c: 0, ck: 0.17, n: 12, len: 6.8, w: 11 },
      draw(p) {
        leg(p, -48, -30, -48, -6, 13);
        leg(p, -34, -30, -34, -6, 13);
        leg(p, 10, -30, 10, -6, 13);
        leg(p, 24, -30, 24, -6, 13);
        blob(p, "M-52,-24 C-66,-32 -66,-66 -48,-73 C-24,-80 12,-78 30,-72 C46,-64 47,-34 36,-24 C18,-16 -36,-16 -52,-24Z");
      }
    },
    hunt: {
      // play bow: rear up high, chin on the ground, paws stretched forward
      head: { x: 34, y: -38, s: 0.96, turn: 0.2, rot: 5 },
      tail: { x: -36, y: -99, a: -1.7, c: 0.1, ck: 0.32, n: 12, len: 6.6, w: 11 },
      draw(p) {
        leg(p, 8, -12, 76, -12, 10.5);
        blob(p, "M70,-12 C70,-17.5 74,-19.5 79,-19.5 C85,-19.5 88,-16 88,-12 C88,-9 85,-7 80,-7 L74,-7Z");
        leg(p, 14, -8, 86, -6, 11);
        blob(p, "M80,-6 C80,-11.5 84,-13 89,-13 C95,-13 98,-9.5 98,-6 C98,-2 95,0 90,0 L84,0 C81.5,0 80,-2.5 80,-6Z");
        blob(p, "M-18,-102 C-46,-108 -72,-86 -67,-56 C-64,-34 -58,-15 -53,-6 C-52,-1 -46,0 -40,0 L-30,0 Q-27.5,-4 -25,0 L-16,0 C-12,-8 0,-12 14,-12 C26,-12 34,-12 42,-12 L48,-40 C34,-46 22,-54 14,-66 C6,-82 2,-99 -18,-102Z");
      }
    },
    loaf: {
      // bread loaf: head is the high end, back slopes down, flat bottom
      head: { x: 34, y: -60, s: 1 },
      tail: { x: -58, y: -8, a: 3, c: 0.04, ck: 0.45, n: 6, len: 6.6, w: 11 },
      draw(p) {
        blob(p, "M-56,0 C-74,-4 -76,-38 -62,-54 C-50,-68 -26,-72 -2,-72 L34,-70 C60,-66 72,-52 73,-30 C74,-12 72,-2 62,0 L54,0 Q51.5,-4 49,0 L36,0 Q33.5,-4 31,0Z");
      }
    },
    sleep: {
      // round mound, face low on the left, eyes shut
      head: { x: 26, y: -46, s: 1, rot: 4, closed: 1 },
      tail: { x: -56, y: -9, a: 3.042, c: 0.05, ck: 0.4, n: 6, len: 6.5, w: 11 },
      draw(p) {
        blob(p, "M60,0 C74,-4 76,-30 66,-52 C56,-74 20,-80 -8,-78 C-40,-76 -64,-62 -68,-36 C-72,-12 -64,0 -48,0Z");
      }
    },
    jump: {
      // surprised hop: big round cat, tiny paws, tail hooks up
      head: { x: 4, y: -80, s: 1.04, rot: -5 },
      tail: { x: -41, y: -46, a: -2.9, c: 0.15, ck: 0.06, n: 13, len: 7, w: 11 },
      draw(p) {
        leg(p, 19, -22, 23, -12, 13.5);
        leg(p, 6, -20, 7, -10, 13.5);
        leg(p, -21, -22, -26, -12, 14);
        leg(p, -8, -20, -9, -10, 14);
        blob(p, "M-45,-50 C-47,-77 -22,-89 2,-89 C29,-89 49,-75 47,-48 C45,-25 25,-15 0,-15 C-25,-15 -43,-27 -45,-50Z");
      }
    },
    peek: {
      // menu open: stands on four legs, head hangs low over the front to look at the menu
      head: { x: 36, y: -50, s: 1, turn: 0.1, rot: 7 },
      tail: { x: -52, y: -58, a: -1.95, c: 0.05, ck: 0.16, n: 12, len: 6.8, w: 11 },
      draw(p) {
        leg(p, -48, -30, -48, -6, 13);
        leg(p, -34, -30, -34, -6, 13);
        leg(p, 12, -30, 13, -6, 13);
        leg(p, 26, -30, 28, -6, 13);
        blob(p, "M-52,-24 C-66,-32 -66,-66 -48,-74 C-24,-82 8,-78 26,-68 C42,-58 46,-34 36,-24 C18,-16 -36,-16 -52,-24Z");
      }
    },
    laptop: {
      // side-on at a small laptop, glasses on, both paws typing
      head: { x: -22, y: -92, s: 1, turn: 0.5, rot: 5 },
      tail: { x: -62, y: -6, a: 3.05, c: 0.04, ck: 0.36, n: 9, len: 6.4, w: 11 },
      draw(p) {
        blob(p, "M-48,-74 C-56,-60 -72,-44 -72,-22 C-72,-6 -64,0 -52,0 L-8,0 C4,0 8,-7 6,-18 C4,-38 0,-58 -2,-74Z");
      },
      front(p, head) {
        const gl = el("g", { fill: "none", stroke: "#f4f1ea", "stroke-width": 2.4, "stroke-linecap": "round" }, head.querySelector(".face"));
        el("circle", { cx: -18, cy: 2, r: 14 }, gl);
        el("circle", { cx: 18, cy: 2, r: 14 }, gl);
        el("path", { d: "M-4,0 Q0,-3 4,0" }, gl);
        const glow = el("path", { d: "M82,-56 L68,-8 L25,-58 L26,-94Z", fill: "#fff6d6", opacity: 0.2 }, p);
        const far = el("path", { stroke: "#2b2b2f", "stroke-width": 10.5, "stroke-linecap": "round", fill: "none" }, p);
        el("path", { d: "M12,-3.5 L70,-3.5", stroke: "#aeb4bd", "stroke-width": 7, "stroke-linecap": "round" }, p);
        el("path", { d: "M71,-5 L86,-56", stroke: "#c9ced6", "stroke-width": 6, "stroke-linecap": "round" }, p);
        el("path", { d: "M67.5,-9 L81.5,-55", stroke: "#fff3c4", "stroke-width": 2.4, "stroke-linecap": "round" }, p);
        const near = el("path", { stroke: INK, "stroke-width": 11.5, "stroke-linecap": "round", fill: "none" }, p);
        return (t, busy) => {
          const tap = (o) => busy ? 7 * Math.max(0, Math.sin(t * 17 + o)) : 0, slide = busy ? 3 * Math.sin(t * 2.3) : 0;
          far.setAttribute("d", `M2,-38 Q24,-36 ${46 + slide},${-13 - tap(Math.PI)}`);
          near.setAttribute("d", `M-14,-40 Q8,-26 ${30 + slide},${-13 - tap(0)}`);
          glow.setAttribute("opacity", (0.2 + 0.04 * Math.sin(t * 3)).toFixed(3));
        };
      }
    },
    book: {
      // peeks over an open book, reads line by line and turns a page
      head: { x: 0, y: -80, s: 1, turn: 0, rot: 0 },
      tail: { x: 40, y: -6, a: -0.05, c: -0.03, ck: -0.34, n: 11, len: 6.6, w: 11 },
      draw(p) {
        blob(p, "M-26,-66 C-40,-54 -52,-38 -52,-20 C-52,-6 -44,0 -32,0 L32,0 C44,0 52,-6 52,-20 C52,-38 40,-54 26,-66Z");
      },
      front(p) {
        const page = el("path", { fill: "#fffaf0", stroke: "#d9d2c3", "stroke-width": 1 }, p);
        el("path", { d: "M-49,-50 Q-24,-57 0,-49 Q24,-57 49,-50 L49,-44 L-49,-44Z", fill: "#fffaf0" }, p);
        el("path", { d: "M-53,-47 Q-25,-52 0,-44 L0,2 Q-25,-5 -53,-1Z", fill: "#e63946" }, p);
        el("path", { d: "M53,-47 Q25,-52 0,-44 L0,2 Q25,-5 53,-1Z", fill: "#d32f3d" }, p);
        el("path", { d: "M0,-44 L0,2", stroke: "#a82430", "stroke-width": 3, "stroke-linecap": "round" }, p);
        const fish = el("g", { fill: "#ffd9a0", transform: "translate(27,-24)" }, p);
        el("path", { d: "M-12,0 C-6,-8 5,-8 9,0 C5,8 -6,8 -12,0Z M7,0 L15,-6 L15,6Z" }, fish);
        el("circle", { cx: -6, cy: -1.5, r: 1.4, fill: "#d32f3d" }, fish);
        const paws = [-1, 1].map(() => el("path", { stroke: INK, "stroke-width": 11, "stroke-linecap": "round", fill: "none" }, p));
        return (t, busy) => {
          const k = busy ? Math.min(1, Math.max(0, (t % 6 - 5.1) / 0.8)) : 0, on = k > 0 && k < 1, x = 47 * Math.cos(k * Math.PI), h = 24 * Math.sin(k * Math.PI);
          page.setAttribute("d", on ? `M0,-46 L0,-50 Q${(x * 0.55).toFixed(1)},${(-54 - h * 1.1).toFixed(1)} ${x.toFixed(1)},${(-50 - h).toFixed(1)} L${x.toFixed(1)},-44Z` : "");
          const lift = on ? 6 * Math.sin(k * Math.PI) : 0;
          paws[0].setAttribute("d", "M-55,-27 L-47,-25");
          paws[1].setAttribute("d", `M55,${-27 - lift} L${47 - lift},${-25 - lift}`);
        };
      }
    }
  };

  // src/cat/cat.ts
  var Spring = class {
    constructor(x, k, c) {
      __publicField(this, "x", x);
      __publicField(this, "k", k);
      __publicField(this, "c", c);
      __publicField(this, "v", 0);
      __publicField(this, "t");
      this.t = x;
    }
    step(dt) {
      this.v += (this.k * (this.t - this.x) - this.c * this.v) * dt;
      this.x += this.v * dt;
    }
  };
  var clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  var ease = (p) => p * p * (3 - 2 * p);
  var LOAF_AFTER = 10;
  var SLEEP_AFTER = 20;
  var FULL = 168;
  var NEAR = 170;
  var CLOSE = 85;
  var NOTICE = 260;
  var ANTIC = { pop: 0.16, settle: 0.22, hop: 0.16 };
  var pick = (v, id) => typeof v === "string" ? document.querySelector(v) : v || document.getElementById(id);
  function initCat(opts = {}) {
    var _a;
    const svg = pick(opts.svg, "cat");
    const dock = pick(opts.dock, "dock"), music = pick(opts.music, "music"), player = pick(opts.player, "player");
    if (!svg || !dock || !music || !player) return null;
    const rig = document.getElementById("cat-rig"), posesG = document.getElementById("cat-poses"), fxG = document.getElementById("cat-fx");
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const P = {};
    for (const name of Object.keys(POSES)) {
      const def = POSES[name];
      const g = el("g", { class: "pose", style: "display:none" }, posesG);
      const tail = el("path", { stroke: INK, "stroke-width": def.tail.w, "stroke-linecap": "round", "stroke-linejoin": "round", fill: "none" }, g);
      def.draw(g);
      const head = def.head ? buildHead(g) : null;
      P[name] = { g, tail, head, front: def.front && head ? def.front(g, head.g) : null };
    }
    const phones = el("g", { style: "display:none" }, P.sit.head.g);
    el("path", { d: "M-42,0 C-44,-29 -24,-42 0,-42 C24,-42 44,-29 42,0", fill: "none", stroke: "#e63946", "stroke-width": 6, "stroke-linecap": "round" }, phones);
    el("rect", { x: -53, y: -14, width: 19, height: 33, rx: 9.5, fill: "#e63946" }, phones);
    el("rect", { x: 34, y: -14, width: 19, height: 33, rx: 9.5, fill: "#e63946" }, phones);
    const marks = [0, 1, 2].map(() => el("text", { opacity: 0, "font-size": 14, fill: INK }, fxG));
    const puffs = [0, 1, 2, 3].map(() => el("path", { stroke: INK, "stroke-width": 2.2, "stroke-linecap": "round", fill: "none", opacity: 0 }, fxG));
    const speed = [0, 1, 2].map(() => el("path", { stroke: INK, "stroke-width": 2, "stroke-linecap": "round", fill: "none", opacity: 0 }, fxG));
    const heart = el("path", { d: "M0,4 C-8,-2 -8,-9 -3.5,-9 C-1.5,-9 0,-7.5 0,-6 C0,-7.5 1.5,-9 3.5,-9 C8,-9 8,-2 0,4Z", fill: "#e63946", opacity: 0 }, fxG);
    const state = { mouse: null, lastMove: 0, menuOpen: false, music: false, clicked: false, work: null, paused: false };
    let clock = 0;
    let seed = 7;
    const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    const beat = { at: -10, n: 0, level: 0, avg: 0 };
    const sx = new Spring(1, 260, 17), sy = new Spring(1, 260, 17);
    const ears = [new Spring(0, 300, 11), new Spring(0, 300, 11)];
    const tailKick = new Spring(0, 90, 7);
    const bob = new Spring(0, 140, 14);
    const lookX = new Spring(0, 380, 36), lookY = new Spring(0, 380, 36);
    const pupil = new Spring(2, 30, 10);
    let gazeX = 0, gazeY = 0, nextSaccade = 0;
    const T = {
      cur: "sit",
      flip: 1,
      phase: "idle",
      t0: 0,
      next: { pose: "sit", flip: 1 },
      style: "pop",
      held: 0,
      hopY: 0,
      hopV: 0,
      waking: -1,
      puffAt: -10,
      heartAt: -10,
      happyUntil: -10
    };
    let nextBlink = 1.5, blinkEnd = -1, blinkDouble = false, nextTwitch = 4, tailPhase = 0;
    function show(name, flip) {
      posesG.appendChild(P[name].g);
      for (const k of Object.keys(P)) P[k].g.style.display = k === name ? "" : "none";
      T.cur = name;
      T.flip = flip;
    }
    const kickEars = (s = 1) => {
      ears[0].v += (150 + rnd() * 80) * s;
      ears[1].v += (150 + rnd() * 80) * s;
    };
    function want(t, m) {
      if (state.menuOpen) return { pose: "peek", flip: -1 };
      if (state.work) return { pose: state.work, flip: 1 };
      if (state.music) return { pose: "sit", flip: 1 };
      const still = t - state.lastMove;
      const hold = T.cur === "hunt" ? 30 : 0, holdN = T.cur === "stand" || T.cur === "hunt" ? 40 : 0;
      const side = m ? Math.abs(m.dx) < 25 ? T.flip : m.dx < 0 ? -1 : 1 : 1;
      if (m && m.dist < CLOSE + hold) return { pose: "hunt", flip: side };
      if (m && m.dist < NEAR + holdN) return { pose: "stand", flip: side };
      if (still > SLEEP_AFTER) return { pose: "sleep", flip: T.flip };
      if (still > LOAF_AFTER) return { pose: "loaf", flip: T.flip };
      return { pose: "sit", flip: 1 };
    }
    function startTransition(t, w, style) {
      T.phase = "antic";
      T.t0 = t;
      T.next = w;
      T.style = style;
    }
    function mouseInfo() {
      if (!state.mouse) return null;
      const r = svg.getBoundingClientRect();
      if (!r.width) return null;
      const ppu = r.width / 220;
      const dx = state.mouse.x - (r.left + r.width / 2), dy = state.mouse.y - (r.top + r.height * 0.8 - 80 * ppu);
      const k = r.width / FULL;
      const dist = Math.hypot(dx, dy) / k;
      if (dist > NOTICE) return null;
      return { dx: dx / k, dy: dy / k, dist, ux: dx / ppu, uy: dy / ppu };
    }
    let analyser = null, bins = null, actx = null;
    function listen(audio) {
      audio.addEventListener("play", () => {
        if (!analyser) {
          try {
            const AC = window.AudioContext || window.webkitAudioContext;
            actx = new AC();
            const src = actx.createMediaElementSource(audio);
            analyser = actx.createAnalyser();
            analyser.fftSize = 512;
            analyser.smoothingTimeConstant = 0.25;
            src.connect(analyser);
            analyser.connect(actx.destination);
            bins = new Uint8Array(analyser.frequencyBinCount);
          } catch {
            analyser = null;
          }
        }
        actx == null ? void 0 : actx.resume();
      });
    }
    function pollBeat(t) {
      if (analyser && bins) {
        analyser.getByteFrequencyData(bins);
        let e = 0;
        for (let i = 1; i <= 5; i++) e += bins[i];
        e /= 5;
        beat.avg = beat.avg * 0.98 + e * 0.02;
        if (e > beat.avg * 1.18 + 6 && t - beat.at > 0.27) {
          beat.at = t;
          beat.n++;
          onBeat();
        }
      }
      if (t - beat.at > 0.9) {
        beat.at = t;
        beat.n++;
        onBeat();
      }
    }
    function onBeat() {
      bob.t = (beat.n % 2 ? 1 : -1) * 5;
      tailKick.v += (beat.n % 2 ? 1 : -1) * 3;
    }
    function update(t, dt) {
      clock = t;
      const m = state.work && !state.paused ? null : mouseInfo();
      let w = want(t, m);
      if (T.cur === "sleep" && w.pose !== "sleep" && T.phase === "idle") {
        if (T.waking < 0) {
          T.waking = t;
          kickEars(0.6);
        }
        if (t - T.waking < 0.8) w = { pose: "sleep", flip: T.flip };
      } else if (T.cur !== "sleep") T.waking = -1;
      if (state.clicked) {
        state.clicked = false;
        if (T.phase === "idle") {
          startTransition(t, w, "hop");
          T.happyUntil = t + 1.4;
        }
      }
      if (T.phase === "idle" && (w.pose !== T.cur || w.flip !== T.flip) && t - T.held > 0.32) startTransition(t, w, w.pose === "loaf" || w.pose === "sleep" ? "settle" : "pop");
      if (T.phase === "antic") {
        const p = clamp((t - T.t0) / ANTIC[T.style], 0, 1), e = ease(p), amt = T.style === "settle" ? 0.6 : 1;
        sx.x = 1 + 0.07 * e * amt;
        sy.x = 1 - 0.09 * e * amt;
        sx.v = sy.v = 0;
        if (p >= 1) {
          if (T.style === "hop") {
            show("jump", T.next.flip);
            T.phase = "air";
            T.hopV = -300;
            T.hopY = 0;
            sx.x = 0.91;
            sy.x = 1.11;
            kickEars(-0.7);
            tailKick.v -= 3;
            T.heartAt = t;
          } else {
            show(T.next.pose, T.next.flip);
            T.phase = "idle";
            T.held = t;
            if (T.style === "settle") {
              sx.x = 1.04;
              sy.x = 0.95;
              kickEars(0.4);
            } else {
              sx.x = 0.93;
              sy.x = 1.09;
              kickEars(0.7);
              T.puffAt = t;
            }
            tailKick.v += 2.5;
          }
        }
      } else if (T.phase === "air") {
        T.hopV += 1250 * dt;
        T.hopY += T.hopV * dt;
        if (T.hopY >= 0 && T.hopV > 0) {
          T.hopY = 0;
          T.phase = "idle";
          T.held = t;
          show(T.next.pose, T.next.flip);
          sx.x = 1.1;
          sy.x = 0.89;
          sx.v = sy.v = 0;
          kickEars(0.7);
          tailKick.v += 3;
          T.puffAt = t;
        }
      }
      if (T.phase !== "antic") for (let i = 0; i < 4; i++) {
        sx.step(dt / 4);
        sy.step(dt / 4);
      }
      for (const e of ears) for (let i = 0; i < 4; i++) e.step(dt / 4);
      tailKick.step(dt);
      if (t > nextTwitch) {
        ears[rnd() < 0.5 ? 0 : 1].v += 260;
        nextTwitch = t + 4 + rnd() * 6;
      }
      const cur = T.cur, def = POSES[cur], part = P[cur];
      const music2 = state.music && cur === "sit";
      if (music2) pollBeat(t);
      const since = t - beat.at;
      const pulse = music2 ? since < 0.05 ? since / 0.05 : since < 0.3 ? Math.pow(1 - (since - 0.05) / 0.25, 2) : 0 : 0;
      bob.step(dt);
      let gx, gy;
      if (m) {
        gx = clamp(m.ux / 140, -1, 1) * T.flip;
        gy = clamp(m.uy / 140, -1, 1);
      } else {
        gx = gazeX;
        gy = gazeY;
        if (t > nextSaccade) {
          gx = (rnd() - 0.5) * 0.9;
          gy = (rnd() - 0.3) * 0.5;
        }
      }
      if (cur === "peek") gy = Math.max(gy, 0.85);
      const busy = !!state.work && !state.paused, thinking = cur === "laptop" && t % 9 > 7.2;
      if (state.work && (cur === "laptop" || cur === "book")) {
        if (!busy) {
          if (!m) {
            gx = 0;
            gy = 0;
          }
        } else if (cur === "laptop") {
          gx = thinking ? 0.2 : 0.75 + 0.25 * Math.sign(Math.sin(t * 2.6));
          gy = thinking ? -0.9 : 0.8;
        } else {
          gx = -0.8 + 0.4 * Math.floor(t % 2 / 2 * 5);
          gy = 1;
        }
        gazeX = gx;
        gazeY = gy;
      }
      if (Math.hypot(gx - gazeX, gy - gazeY) > 0.16 || m && t > nextSaccade) {
        gazeX = gx;
        gazeY = gy;
        nextSaccade = t + (m ? 0.25 : 1.2 + rnd() * 2.2);
      }
      lookX.t = gazeX;
      lookY.t = gazeY;
      pupil.t = cur === "hunt" ? 1.3 : cur === "stand" || cur === "jump" ? 1.6 : cur === "loaf" ? 2.7 : 2;
      pupil.step(dt);
      for (let i = 0; i < 4; i++) {
        lookX.step(dt / 4);
        lookY.step(dt / 4);
      }
      const breath = cur === "sleep" ? 0.028 * Math.sin(t * 1.25) : cur === "loaf" ? 0.016 * Math.sin(t * 1.5) : 0.01 * Math.sin(t * 1.9);
      let rot = 0;
      if (cur === "hunt" && T.phase === "idle") {
        const b = t % 2.4;
        if (b < 0.7) rot = 1.6 * Math.sin(b * 42) * Math.sin(b / 0.7 * Math.PI);
      }
      const fsx = sx.x * (1 + 0.02 * pulse), fsy = sy.x * (1 + breath - 0.035 * pulse);
      rig.setAttribute("transform", `translate(0,${T.hopY.toFixed(2)}) rotate(${rot.toFixed(2)},${36 * T.flip},-20) scale(${(fsx * T.flip).toFixed(4)},${fsy.toFixed(4)})`);
      if (part.head && def.head) {
        const H = def.head, hd = part.head;
        const turn = cur === "sit" ? lookX.x * 0.8 : (H.turn || 0) + lookX.x * 0.35;
        let hy = H.y, hr = (H.rot || 0) + lookX.x * 4;
        if (music2) {
          hy += 3 * pulse;
          hr += bob.x;
        }
        if (cur === "sleep") hy += 1.2 * Math.sin(t * 1.25);
        hd.g.setAttribute("transform", `translate(${(H.x + lookX.x * 1.2).toFixed(2)},${hy.toFixed(2)}) rotate(${hr.toFixed(2)}) scale(${H.s})`);
        hd.face.setAttribute("transform", `translate(${(turn * 6 + lookX.x * 2.5).toFixed(2)},${(lookY.x * 2.6).toFixed(2)})`);
        hd.ears.forEach((e, i) => e.setAttribute("transform", `rotate(${clamp(ears[i].x, -9, 9).toFixed(2)},${EAR_PIVOT[0]},${EAR_PIVOT[1]}) translate(${(-turn * 2 * (i ? -1 : 1)).toFixed(2)},0)`));
        phones.style.display = music2 ? "" : "none";
        for (const wk of hd.whisk) {
          const k = clamp(1 - wk.s * turn * 1.05, 0.12, 1.6), rx = wk.s * 37;
          wk.g.setAttribute("transform", `translate(${(turn * 3).toFixed(2)},0) translate(${rx},0) scale(${k.toFixed(3)},1) translate(${-rx},0)`);
        }
        if (t > nextBlink && T.phase === "idle") {
          const slow = cur === "loaf";
          blinkEnd = t + (slow ? 0.38 : 0.11);
          blinkDouble = !slow && rnd() < 0.25;
          nextBlink = t + (slow ? 2 + rnd() * 2 : 2.4 + rnd() * 3.5);
        }
        if (blinkDouble && t > blinkEnd + 0.12) {
          blinkEnd = t + 0.1;
          blinkDouble = false;
        }
        const blinking = t < blinkEnd, happy = music2 || t < T.happyUntil;
        hd.eyes.forEach((e, i) => {
          let shut = !!H.closed || blinking || happy;
          if (cur === "sleep" && T.waking >= 0) shut = i === 1 ? true : t - T.waking < 0.18;
          if (cur === "jump" && t >= T.happyUntil) shut = false;
          e.open.style.display = shut ? "none" : "";
          e.shut.style.display = shut ? "" : "none";
          e.glint.style.display = shut ? "none" : "";
          e.g.setAttribute("transform", `translate(${(e.s * 18 + lookX.x * 2.4).toFixed(2)},${(2 + lookY.x * 2.2).toFixed(2)})`);
          e.open.setAttribute("stroke-width", pupil.x.toFixed(2));
          e.shut.setAttribute("d", happy ? "M-9,4 Q0,-4.5 9,4" : "M-9,1 Q0,6.5 9,1");
        });
      }
      if (part.front) part.front(t, busy && !thinking);
      const TS = { sit: [1.5, 0.05], stand: [2.6, 0.06], hunt: [6, 0.035], loaf: [0.9, 0.035], sleep: [0.5, 0.015], jump: [3, 0.05], peek: [1.6, 0.07], laptop: [1.4, 0.05], book: [1, 0.05] };
      tailPhase += dt * TS[cur][0];
      const sway = TS[cur][1] * Math.sin(tailPhase) + tailKick.x * 0.03;
      part.tail.setAttribute("d", smooth(tailPts(def.tail, sway)));
      const pp = (t - T.puffAt) / 0.28;
      puffs.forEach((pf, i) => {
        if (pp < 0 || pp > 1) {
          pf.setAttribute("opacity", "0");
          return;
        }
        const s = i < 2 ? -1 : 1, up = i % 2, e = 1 - Math.pow(1 - pp, 2);
        pf.setAttribute("d", `M${s * (50 + 18 * e)},${-3 - up * (7 + 6 * e)} l${s * 7},${-up * 3 - 1}`);
        pf.setAttribute("opacity", (1 - pp).toFixed(2));
      });
      speed.forEach((l, i) => {
        l.setAttribute("d", `M${-22 + i * 22},${8 + i % 2 * 4} l0,${12 + i * 3}`);
        l.setAttribute("opacity", T.phase === "air" && T.hopV < 120 ? "0.55" : "0");
      });
      const hg = (t - T.heartAt) / 1.2;
      heart.setAttribute("opacity", hg >= 0 && hg < 1 ? (1 - hg).toFixed(2) : "0");
      heart.setAttribute("transform", `translate(${(36 + 4 * Math.sin(hg * 8)).toFixed(1)},${(-140 - hg * 30).toFixed(1)}) scale(${(1 + hg * 0.4).toFixed(2)})`);
      const zz = cur === "sleep" && T.waking < 0;
      marks.forEach((n, i) => {
        const life = (t * (zz ? 0.35 : 0.85) + i / 3) % 1;
        n.textContent = zz ? "z" : i % 2 ? "\u266B" : "\u266A";
        n.setAttribute("font-size", String(zz ? 10 + i * 3 : 15));
        n.setAttribute("opacity", zz || music2 ? Math.sin(life * Math.PI).toFixed(3) : "0");
        n.setAttribute("x", ((zz ? 30 : 52) + i * 7 + Math.sin(life * 6 + i) * 4).toFixed(1));
        n.setAttribute("y", ((zz ? -86 : -136) - life * 34).toFixed(1));
      });
    }
    function place() {
      const d = dock.getBoundingClientRect(), p = player.getBoundingClientRect(), w = svg.getBoundingClientRect().width;
      if (!w) return;
      svg.style.left = `${clamp(p.left + p.width / 2 - d.left - w / 2, 4 - d.left, innerWidth - 4 - w - d.left)}px`;
    }
    place();
    addEventListener("resize", place);
    (_a = document.fonts) == null ? void 0 : _a.ready.then(place);
    if ("ResizeObserver" in window) {
      const ro = new ResizeObserver(place);
      ro.observe(dock);
      ro.observe(player);
    }
    const now = () => performance.now() / 1e3;
    function snap() {
      const w = want(0, null);
      show(w.pose === "peek" || state.work ? w.pose : "sit", w.flip);
      update(0, 1 / 60);
    }
    const sync = () => {
      state.menuOpen = dock.classList.contains("is-open");
      state.music = music.getAttribute("aria-pressed") === "true";
      state.lastMove = now();
      if (reduce) snap();
    };
    new MutationObserver(sync).observe(dock, { attributes: true, attributeFilter: ["class"] });
    new MutationObserver(sync).observe(music, { attributes: true, attributeFilter: ["aria-pressed"] });
    if (opts.audio) listen(opts.audio);
    addEventListener("pointermove", (e) => {
      state.mouse = { x: e.clientX, y: e.clientY };
      if (mouseInfo()) state.lastMove = now();
    }, { passive: true });
    document.documentElement.addEventListener("pointerleave", () => {
      state.mouse = null;
    });
    svg.addEventListener("click", () => {
      state.lastMove = now();
      state.clicked = true;
    });
    const api = {
      setMenuOpen(v) {
        state.menuOpen = !!v;
        state.lastMove = now();
        if (reduce) snap();
      },
      setMusic(v) {
        state.music = !!v;
        state.lastMove = now();
        if (reduce) snap();
      },
      /* pomodoro: the cat is busy with a laptop or a book; paused = it looks up at you */
      setWork(kind, paused = false) {
        if (state.work === kind && state.paused === paused) return;
        state.work = kind;
        state.paused = paused;
        state.lastMove = now();
        if (reduce) snap();
      },
      attachAudio(a) {
        listen(a);
        if (!a.paused) a.dispatchEvent(new Event("play"));
      },
      place
    };
    show("sit", 1);
    state.lastMove = now();
    if (reduce) snap();
    else {
      let last = 0;
      const frame = (ms) => {
        const t = ms / 1e3, dt = Math.min(1 / 20, t - last || 1 / 60);
        last = t;
        update(t, dt);
        requestAnimationFrame(frame);
      };
      requestAnimationFrame((ms) => {
        last = ms / 1e3;
        state.lastMove = last;
        requestAnimationFrame(frame);
      });
    }
    return api;
  }

  // src/cat/entry.ts
  window.initBlackCat = (o) => {
    window.blackCat = initCat(o);
    return window.blackCat;
  };
})();

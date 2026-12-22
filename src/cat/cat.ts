// The black cat that lives on the dock. It sits above the music button and reacts to:
//  - the cursor, but only when it comes close (stands, then crouches to hunt it)
//  - the panel opening (stands on four legs and looks down at it)
//  - the music (headphones, happy eyes, head bob on the beat)
//  - nothing happening (lies down after 10 s, falls asleep after 20 s)
// Every pose is its own drawing (cat-draw.ts). Poses change like in a cartoon: a short squash, a swap of drawings, a soft spring settle.
import { POSES, EAR_PIVOT, INK, buildHead, el, smooth, tailPts, type PoseName, type Animate } from "./cat-draw";

class Spring {
  v = 0; t: number;
  constructor(public x: number, private k: number, private c: number) { this.t = x; }
  step(dt: number) { this.v += (this.k * (this.t - this.x) - this.c * this.v) * dt; this.x += this.v * dt; }
}
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const ease = (p: number) => p * p * (3 - 2 * p);

type Want = { pose: PoseName; flip: number };
type Near = { dx: number; dy: number; dist: number; ux: number; uy: number };
type Style = "pop" | "settle" | "hop";

const LOAF_AFTER = 10, SLEEP_AFTER = 20;     // seconds without anything happening
const FULL = 168;                              // width in px the distances below were tuned for
const NEAR = 170, CLOSE = 85, NOTICE = 260;   // px from the cat's head at that width: it ignores the cursor beyond NOTICE
const ANTIC: Record<Style, number> = { pop: 0.16, settle: 0.22, hop: 0.16 };

export type CatOptions = { svg?: string | Element; dock?: string | Element; music?: string | Element; player?: string | Element; audio?: HTMLAudioElement | null };
const pick = (v: string | Element | undefined, id: string) => typeof v === "string" ? document.querySelector(v) : v || document.getElementById(id);

export function initCat(opts: CatOptions = {}) {
  const svg = pick(opts.svg, "cat") as unknown as SVGSVGElement | null;
  const dock = pick(opts.dock, "dock") as HTMLElement | null, music = pick(opts.music, "music") as HTMLElement | null, player = pick(opts.player, "player") as HTMLElement | null;
  if (!svg || !dock || !music || !player) return null;
  const rig = document.getElementById("cat-rig")!, posesG = document.getElementById("cat-poses")!, fxG = document.getElementById("cat-fx")!;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- build every pose once; one is visible at a time ---------- */
  const P = {} as Record<PoseName, { g: SVGElement; tail: SVGElement; head: ReturnType<typeof buildHead> | null; front: Animate | null }>;
  for (const name of Object.keys(POSES) as PoseName[]) {
    const def = POSES[name];
    const g = el("g", { class: "pose", style: "display:none" }, posesG);
    const tail = el("path", { stroke: INK, "stroke-width": def.tail.w, "stroke-linecap": "round", "stroke-linejoin": "round", fill: "none" }, g);
    def.draw(g);
    const head = def.head ? buildHead(g) : null;
    P[name] = { g, tail, head, front: def.front && head ? def.front(g, head.g) : null };
  }
  /* headphones sit on the head of the sitting cat */
  const phones = el("g", { style: "display:none" }, P.sit.head!.g);
  el("path", { d: "M-42,0 C-44,-29 -24,-42 0,-42 C24,-42 44,-29 42,0", fill: "none", stroke: "#e63946", "stroke-width": 6, "stroke-linecap": "round" }, phones);
  el("rect", { x: -53, y: -14, width: 19, height: 33, rx: 9.5, fill: "#e63946" }, phones);
  el("rect", { x: 34, y: -14, width: 19, height: 33, rx: 9.5, fill: "#e63946" }, phones);

  /* effects: z and notes, dust puffs, speed lines, a heart */
  const marks = [0, 1, 2].map(() => el("text", { opacity: 0, "font-size": 14, fill: INK }, fxG));
  const puffs = [0, 1, 2, 3].map(() => el("path", { stroke: INK, "stroke-width": 2.2, "stroke-linecap": "round", fill: "none", opacity: 0 }, fxG));
  const speed = [0, 1, 2].map(() => el("path", { stroke: INK, "stroke-width": 2, "stroke-linecap": "round", fill: "none", opacity: 0 }, fxG));
  const heart = el("path", { d: "M0,4 C-8,-2 -8,-9 -3.5,-9 C-1.5,-9 0,-7.5 0,-6 C0,-7.5 1.5,-9 3.5,-9 C8,-9 8,-2 0,4Z", fill: "#e63946", opacity: 0 }, fxG);

  /* ---------- state ---------- */
  const state = { mouse: null as { x: number; y: number } | null, lastMove: 0, menuOpen: false, music: false, clicked: false, work: null as "laptop" | "book" | null, paused: false };
  let clock = 0;
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const beat = { at: -10, n: 0, level: 0, avg: 0 };

  const sx = new Spring(1, 260, 17), sy = new Spring(1, 260, 17);          // squash and stretch: one soft bounce
  const ears = [new Spring(0, 300, 11), new Spring(0, 300, 11)];
  const tailKick = new Spring(0, 90, 7);
  const bob = new Spring(0, 140, 14);                                      // head bob on the beat
  const lookX = new Spring(0, 380, 36), lookY = new Spring(0, 380, 36);    // quick darts, not a slow drift
  const pupil = new Spring(2, 30, 10);                                     // ring thickness: thin = wide pupils (excited), thick = narrow (sleepy)
  let gazeX = 0, gazeY = 0, nextSaccade = 0;
  const T = { cur: "sit" as PoseName, flip: 1, phase: "idle" as "idle" | "antic" | "air", t0: 0, next: { pose: "sit", flip: 1 } as Want, style: "pop" as Style,
              held: 0, hopY: 0, hopV: 0, waking: -1, puffAt: -10, heartAt: -10, happyUntil: -10 };
  let nextBlink = 1.5, blinkEnd = -1, blinkDouble = false, nextTwitch = 4, tailPhase = 0;

  function show(name: PoseName, flip: number) {
    posesG.appendChild(P[name].g);
    for (const k of Object.keys(P) as PoseName[]) P[k].g.style.display = k === name ? "" : "none";
    T.cur = name; T.flip = flip;
  }
  const kickEars = (s = 1) => { ears[0].v += (150 + rnd() * 80) * s; ears[1].v += (150 + rnd() * 80) * s; };

  /* where the cat wants to be right now */
  function want(t: number, m: Near | null): Want {
    if (state.menuOpen) return { pose: "peek", flip: -1 };   // faces the panel, which grows on the left
    if (state.work) return { pose: state.work, flip: 1 };
    if (state.music) return { pose: "sit", flip: 1 };
    const still = t - state.lastMove;
    const hold = T.cur === "hunt" ? 30 : 0, holdN = T.cur === "stand" || T.cur === "hunt" ? 40 : 0;   // hysteresis: no flicker on the edge
    const side = m ? (Math.abs(m.dx) < 25 ? T.flip : m.dx < 0 ? -1 : 1) : 1;
    if (m && m.dist < CLOSE + hold) return { pose: "hunt", flip: side };
    if (m && m.dist < NEAR + holdN) return { pose: "stand", flip: side };
    if (still > SLEEP_AFTER) return { pose: "sleep", flip: T.flip };
    if (still > LOAF_AFTER) return { pose: "loaf", flip: T.flip };
    return { pose: "sit", flip: 1 };
  }
  function startTransition(t: number, w: Want, style: Style) { T.phase = "antic"; T.t0 = t; T.next = w; T.style = style; }

  function mouseInfo(): Near | null {
    if (!state.mouse) return null;
    const r = svg!.getBoundingClientRect(); if (!r.width) return null;
    const ppu = r.width / 220;
    const dx = state.mouse.x - (r.left + r.width / 2), dy = state.mouse.y - (r.top + r.height * 0.8 - 80 * ppu);   // roughly the head
    const k = r.width / FULL;                    // the distances below are for the full-size cat, so a smaller cat notices the cursor from nearer
    const dist = Math.hypot(dx, dy) / k;
    if (dist > NOTICE) return null;
    return { dx: dx / k, dy: dy / k, dist, ux: dx / ppu, uy: dy / ppu };
  }

  /* ---------- the real music: beats come from the track itself ---------- */
  let analyser: AnalyserNode | null = null, bins: Uint8Array<ArrayBuffer> | null = null, actx: AudioContext | null = null;
  function listen(audio: HTMLAudioElement) {
    audio.addEventListener("play", () => {
      if (!analyser) {
        try {
          const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
          actx = new AC();
          const src = actx.createMediaElementSource(audio);
          analyser = actx.createAnalyser(); analyser.fftSize = 512; analyser.smoothingTimeConstant = 0.25;
          src.connect(analyser); analyser.connect(actx.destination);
          bins = new Uint8Array(analyser.frequencyBinCount);
        } catch { analyser = null; }
      }
      actx?.resume();
    });
  }
  function pollBeat(t: number) {
    if (analyser && bins) {
      analyser.getByteFrequencyData(bins);
      let e = 0; for (let i = 1; i <= 5; i++) e += bins[i]; e /= 5;          // the low end: kick and bass
      beat.avg = beat.avg * 0.98 + e * 0.02;
      if (e > beat.avg * 1.18 + 6 && t - beat.at > 0.27) { beat.at = t; beat.n++; onBeat(); }
    }
    if (t - beat.at > 0.9) { beat.at = t; beat.n++; onBeat(); }   // no beat heard (quiet part): keep a calm 100 bpm pulse
  }
  function onBeat() { bob.t = (beat.n % 2 ? 1 : -1) * 5; tailKick.v += (beat.n % 2 ? 1 : -1) * 3; }

  function update(t: number, dt: number) {
    clock = t;
    const m = state.work && !state.paused ? null : mouseInfo();   // busy: the cursor does not distract the cat
    let w = want(t, m);

    /* waking up: one eye opens first, a beat later the cat pops up */
    if (T.cur === "sleep" && w.pose !== "sleep" && T.phase === "idle") {
      if (T.waking < 0) { T.waking = t; kickEars(0.6); }
      if (t - T.waking < 0.8) w = { pose: "sleep", flip: T.flip };
    } else if (T.cur !== "sleep") T.waking = -1;

    /* click: a happy hop */
    if (state.clicked) {
      state.clicked = false;
      if (T.phase === "idle") { startTransition(t, w, "hop"); T.happyUntil = t + 1.4; }
    }
    if (T.phase === "idle" && (w.pose !== T.cur || w.flip !== T.flip) && t - T.held > 0.32) startTransition(t, w, w.pose === "loaf" || w.pose === "sleep" ? "settle" : "pop");

    /* ---- transition phases ---- */
    if (T.phase === "antic") {
      const p = clamp((t - T.t0) / ANTIC[T.style], 0, 1), e = ease(p), amt = T.style === "settle" ? 0.6 : 1;
      sx.x = 1 + 0.07 * e * amt; sy.x = 1 - 0.09 * e * amt; sx.v = sy.v = 0;
      if (p >= 1) {
        if (T.style === "hop") {
          show("jump", T.next.flip); T.phase = "air"; T.hopV = -300; T.hopY = 0;
          sx.x = 0.91; sy.x = 1.11; kickEars(-0.7); tailKick.v -= 3; T.heartAt = t;
        } else {
          show(T.next.pose, T.next.flip); T.phase = "idle"; T.held = t;
          if (T.style === "settle") { sx.x = 1.04; sy.x = 0.95; kickEars(0.4); }
          else { sx.x = 0.93; sy.x = 1.09; kickEars(0.7); T.puffAt = t; }
          tailKick.v += 2.5;
        }
      }
    } else if (T.phase === "air") {
      T.hopV += 1250 * dt; T.hopY += T.hopV * dt;
      if (T.hopY >= 0 && T.hopV > 0) {
        T.hopY = 0; T.phase = "idle"; T.held = t;
        show(T.next.pose, T.next.flip);
        sx.x = 1.1; sy.x = 0.89; sx.v = sy.v = 0; kickEars(0.7); tailKick.v += 3; T.puffAt = t;
      }
    }

    /* ---- springs ---- */
    if (T.phase !== "antic") for (let i = 0; i < 4; i++) { sx.step(dt / 4); sy.step(dt / 4); }
    for (const e of ears) for (let i = 0; i < 4; i++) e.step(dt / 4);
    tailKick.step(dt);
    if (t > nextTwitch) { ears[rnd() < 0.5 ? 0 : 1].v += 260; nextTwitch = t + 4 + rnd() * 6; }

    const cur = T.cur, def = POSES[cur], part = P[cur];
    const music = state.music && cur === "sit";
    if (music) pollBeat(t);
    const since = t - beat.at;
    const pulse = music ? (since < 0.05 ? since / 0.05 : since < 0.3 ? Math.pow(1 - (since - 0.05) / 0.25, 2) : 0) : 0;
    bob.step(dt);

    /* gaze: the eyes jump to a target and hold, like real eyes, instead of gliding after the cursor */
    let gx: number, gy: number;
    if (m) { gx = clamp(m.ux / 140, -1, 1) * T.flip; gy = clamp(m.uy / 140, -1, 1); }
    else { gx = gazeX; gy = gazeY; if (t > nextSaccade) { gx = (rnd() - 0.5) * 0.9; gy = (rnd() - 0.3) * 0.5; } }
    if (cur === "peek") gy = Math.max(gy, 0.85);
    const busy = !!state.work && !state.paused, thinking = cur === "laptop" && t % 9 > 7.2;
    if (state.work && (cur === "laptop" || cur === "book")) {
      if (!busy) { if (!m) { gx = 0; gy = 0; } }
      else if (cur === "laptop") { gx = thinking ? 0.2 : 0.75 + 0.25 * Math.sign(Math.sin(t * 2.6)); gy = thinking ? -0.9 : 0.8; }
      else { gx = -0.8 + 0.4 * Math.floor(((t % 2) / 2) * 5); gy = 1; }     // along the line in small jumps, then back
      gazeX = gx; gazeY = gy;
    }
    if (Math.hypot(gx - gazeX, gy - gazeY) > 0.16 || (m && t > nextSaccade)) { gazeX = gx; gazeY = gy; nextSaccade = t + (m ? 0.25 : 1.2 + rnd() * 2.2); }
    lookX.t = gazeX; lookY.t = gazeY;
    pupil.t = cur === "hunt" ? 1.3 : cur === "stand" || cur === "jump" ? 1.6 : cur === "loaf" ? 2.7 : 2;
    pupil.step(dt);
    for (let i = 0; i < 4; i++) { lookX.step(dt / 4); lookY.step(dt / 4); }

    /* ---- body: breathing, hunt wiggle, music bounce ---- */
    const breath = cur === "sleep" ? 0.028 * Math.sin(t * 1.25) : cur === "loaf" ? 0.016 * Math.sin(t * 1.5) : 0.01 * Math.sin(t * 1.9);
    let rot = 0;
    if (cur === "hunt" && T.phase === "idle") { const b = t % 2.4; if (b < 0.7) rot = 1.6 * Math.sin(b * 42) * Math.sin((b / 0.7) * Math.PI); }
    const fsx = sx.x * (1 + 0.02 * pulse), fsy = sy.x * (1 + breath - 0.035 * pulse);
    rig.setAttribute("transform", `translate(0,${T.hopY.toFixed(2)}) rotate(${rot.toFixed(2)},${36 * T.flip},-20) scale(${(fsx * T.flip).toFixed(4)},${fsy.toFixed(4)})`);

    /* ---- head ---- */
    if (part.head && def.head) {
      const H = def.head, hd = part.head;
      const turn = cur === "sit" ? lookX.x * 0.8 : (H.turn || 0) + lookX.x * 0.35;
      let hy = H.y, hr = (H.rot || 0) + lookX.x * 4;
      if (music) { hy += 3 * pulse; hr += bob.x; }
      if (cur === "sleep") hy += 1.2 * Math.sin(t * 1.25);
      hd.g.setAttribute("transform", `translate(${(H.x + lookX.x * 1.2).toFixed(2)},${hy.toFixed(2)}) rotate(${hr.toFixed(2)}) scale(${H.s})`);
      hd.face.setAttribute("transform", `translate(${(turn * 6 + lookX.x * 2.5).toFixed(2)},${(lookY.x * 2.6).toFixed(2)})`);
      hd.ears.forEach((e, i) => e.setAttribute("transform", `rotate(${clamp(ears[i].x, -9, 9).toFixed(2)},${EAR_PIVOT[0]},${EAR_PIVOT[1]}) translate(${(-turn * 2 * (i ? -1 : 1)).toFixed(2)},0)`));
      phones.style.display = music ? "" : "none";
      /* whiskers: the side the head turns away from gets shorter (hidden behind the cheek), the near side longer */
      for (const wk of hd.whisk) {
        const k = clamp(1 - wk.s * turn * 1.05, 0.12, 1.6), rx = wk.s * 37;
        wk.g.setAttribute("transform", `translate(${(turn * 3).toFixed(2)},0) translate(${rx},0) scale(${k.toFixed(3)},1) translate(${-rx},0)`);
      }
      /* eyes: blink = a hard swap to a line (cartoon), arcs for sleep and happy */
      if (t > nextBlink && T.phase === "idle") {
        const slow = cur === "loaf";
        blinkEnd = t + (slow ? 0.38 : 0.11); blinkDouble = !slow && rnd() < 0.25;
        nextBlink = t + (slow ? 2 + rnd() * 2 : 2.4 + rnd() * 3.5);
      }
      if (blinkDouble && t > blinkEnd + 0.12) { blinkEnd = t + 0.1; blinkDouble = false; }
      const blinking = t < blinkEnd, happy = music || t < T.happyUntil;
      hd.eyes.forEach((e, i) => {
        let shut = !!H.closed || blinking || happy;
        if (cur === "sleep" && T.waking >= 0) shut = i === 1 ? true : t - T.waking < 0.18;   // the left eye peeks open first
        if (cur === "jump" && t >= T.happyUntil) shut = false;
        e.open.style.display = shut ? "none" : ""; e.shut.style.display = shut ? "" : "none";
        e.glint.style.display = shut ? "none" : "";
        e.g.setAttribute("transform", `translate(${(e.s * 18 + lookX.x * 2.4).toFixed(2)},${(2 + lookY.x * 2.2).toFixed(2)})`);
        e.open.setAttribute("stroke-width", pupil.x.toFixed(2));
        e.shut.setAttribute("d", happy ? "M-9,4 Q0,-4.5 9,4" : "M-9,1 Q0,6.5 9,1");
      });
    }

    /* ---- tail: the phase is integrated, so a change of speed never jerks ---- */
    if (part.front) part.front(t, busy && !thinking);
    const TS: Record<PoseName, [number, number]> = { sit: [1.5, 0.05], stand: [2.6, 0.06], hunt: [6, 0.035], loaf: [0.9, 0.035], sleep: [0.5, 0.015], jump: [3, 0.05], peek: [1.6, 0.07], laptop: [1.4, 0.05], book: [1, 0.05] };
    tailPhase += dt * TS[cur][0];
    const sway = TS[cur][1] * Math.sin(tailPhase) + tailKick.x * 0.03;
    part.tail.setAttribute("d", smooth(tailPts(def.tail, sway)));

    /* ---- effects ---- */
    const pp = (t - T.puffAt) / 0.28;
    puffs.forEach((pf, i) => {
      if (pp < 0 || pp > 1) { pf.setAttribute("opacity", "0"); return; }
      const s = i < 2 ? -1 : 1, up = i % 2, e = 1 - Math.pow(1 - pp, 2);
      pf.setAttribute("d", `M${s * (50 + 18 * e)},${-3 - up * (7 + 6 * e)} l${s * 7},${-up * 3 - 1}`);
      pf.setAttribute("opacity", (1 - pp).toFixed(2));
    });
    speed.forEach((l, i) => {
      l.setAttribute("d", `M${-22 + i * 22},${8 + (i % 2) * 4} l0,${12 + i * 3}`);
      l.setAttribute("opacity", T.phase === "air" && T.hopV < 120 ? "0.55" : "0");
    });
    const hg = (t - T.heartAt) / 1.2;
    heart.setAttribute("opacity", hg >= 0 && hg < 1 ? (1 - hg).toFixed(2) : "0");
    heart.setAttribute("transform", `translate(${(36 + 4 * Math.sin(hg * 8)).toFixed(1)},${(-140 - hg * 30).toFixed(1)}) scale(${(1 + hg * 0.4).toFixed(2)})`);

    const zz = cur === "sleep" && T.waking < 0;
    marks.forEach((n, i) => {
      const life = (t * (zz ? 0.35 : 0.85) + i / 3) % 1;
      n.textContent = zz ? "z" : i % 2 ? "♫" : "♪";
      n.setAttribute("font-size", String(zz ? 10 + i * 3 : 15));
      n.setAttribute("opacity", zz || music ? Math.sin(life * Math.PI).toFixed(3) : "0");
      n.setAttribute("x", ((zz ? 30 : 52) + i * 7 + Math.sin(life * 6 + i) * 4).toFixed(1));
      n.setAttribute("y", ((zz ? -86 : -136) - life * 34).toFixed(1));
    });
  }

  /* ---------- sit right above the music button ---------- */
  function place() {
    const d = dock!.getBoundingClientRect(), p = player!.getBoundingClientRect(), w = svg!.getBoundingClientRect().width;
    if (!w) return;
    svg!.style.left = `${clamp(p.left + p.width / 2 - d.left - w / 2, 4 - d.left, innerWidth - 4 - w - d.left)}px`;   // never past the screen edge
  }
  place();
  addEventListener("resize", place);
  document.fonts?.ready.then(place);
  if ("ResizeObserver" in window) { const ro = new ResizeObserver(place); ro.observe(dock); ro.observe(player); }

  /* ---------- the real page drives the cat ---------- */
  const now = () => performance.now() / 1000;
  /* reduced motion: no loop, no hopping. The cat just takes the pose that fits: sitting, listening, or looking at the panel. */
  function snap() { const w = want(0, null); show(w.pose === "peek" || state.work ? w.pose : "sit", w.flip); update(0, 1 / 60); }
  const sync = () => {
    state.menuOpen = dock.classList.contains("is-open");
    state.music = music.getAttribute("aria-pressed") === "true";
    state.lastMove = now();                                   // the menu or the music just changed: not idle
    if (reduce) snap();
  };
  new MutationObserver(sync).observe(dock, { attributes: true, attributeFilter: ["class"] });
  new MutationObserver(sync).observe(music, { attributes: true, attributeFilter: ["aria-pressed"] });
  if (opts.audio) listen(opts.audio);

  /* the cursor only matters when it is close; moving it around the rest of the page changes nothing */
  addEventListener("pointermove", (e) => { state.mouse = { x: e.clientX, y: e.clientY }; if (mouseInfo()) state.lastMove = now(); }, { passive: true });
  document.documentElement.addEventListener("pointerleave", () => { state.mouse = null; });
  svg.addEventListener("click", () => { state.lastMove = now(); state.clicked = true; });

  /* ---------- public API ---------- */
  const api = {
    setMenuOpen(v: boolean) { state.menuOpen = !!v; state.lastMove = now(); if (reduce) snap(); },
    setMusic(v: boolean) { state.music = !!v; state.lastMove = now(); if (reduce) snap(); },
    /* pomodoro: the cat is busy with a laptop or a book; paused = it looks up at you */
    setWork(kind: "laptop" | "book" | null, paused = false) { if (state.work === kind && state.paused === paused) return; state.work = kind; state.paused = paused; state.lastMove = now(); if (reduce) snap(); },
    attachAudio(a: HTMLAudioElement) { listen(a); if (!a.paused) a.dispatchEvent(new Event("play")); },
    place,
  };

  /* ---------- run ---------- */
  show("sit", 1);
  state.lastMove = now();
  if (reduce) snap();
  else {
    let last = 0;
    const frame = (ms: number) => { const t = ms / 1000, dt = Math.min(1 / 20, t - last || 1 / 60); last = t; update(t, dt); requestAnimationFrame(frame); };
    requestAnimationFrame((ms) => { last = ms / 1000; state.lastMove = last; requestAnimationFrame(frame); });
  }
  return api;
}

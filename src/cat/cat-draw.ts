/* ---------- drawings: one hand-drawn picture per pose, ground at y = 0 ---------- */
export const INK = '#0b0b0c', YELLOW = '#efcb6a', NS = 'http://www.w3.org/2000/svg';
export type Attrs = Record<string, string | number>;
export type Pt = [number, number];
export const el = (tag: string, attrs: Attrs = {}, parent?: Element): SVGElement => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, String(attrs[k])); if (parent) parent.appendChild(e); return e; };

/* catmull-rom through points -> smooth open path */
export function smooth(pts: Pt[]): string {
  let d = `M${pts[0][0].toFixed(2)},${pts[0][1].toFixed(2)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${c1[0].toFixed(2)},${c1[1].toFixed(2)} ${c2[0].toFixed(2)},${c2[1].toFixed(2)} ${p2[0].toFixed(2)},${p2[1].toFixed(2)}`;
  }
  return d;
}

/* ---- head (local coords, centre 0,0, half width 40) ---- */
const HEAD_D = 'M0,-31.5 C21,-31.5 35,-26 39.5,-12 C42.5,-2 42,12 37,21 C30,31 16,34 0,34 C-16,34 -30,31 -37,21 C-42,12 -42.5,-2 -39.5,-12 C-35,-26 -21,-31.5 0,-31.5Z';
const EAR_D = 'M11,-29 C16.5,-35 21.5,-42 25,-46.6 C28,-50.4 33.2,-50 34.1,-45.6 C35.4,-37.5 37.5,-24 39.6,-12 L37,2 L18,-12Z';
export const EAR_PIVOT: Pt = [27, -24];
export function buildHead(parent: Element, o: { whiskers?: boolean } = {}) {
  const g = el('g', { class: 'head' }, parent);
  const ears = [-1, 1].map((s) => {
    const outer = el('g', { transform: `scale(${s},1)` }, g);
    const e = el('g', {}, outer);
    el('path', { d: EAR_D, fill: INK }, e);
    return e;
  });
  el('path', { d: HEAD_D, fill: INK }, g);
  const wh = el('g', { stroke: INK, 'stroke-width': 1.3, 'stroke-linecap': 'round', fill: 'none' }, g);
  const whisk: { g: SVGElement; s: number }[] = [];   // one group per side, so a head turn can foreshorten the far side
  if (o.whiskers !== false) for (const s of [-1, 1]) {
    const w = el('g', {}, wh); whisk.push({ g: w, s });
    el('path', { d: `M${s * 37},9 Q${s * 44},7 ${s * 50},6.5` }, w);
    el('path', { d: `M${s * 37},13.5 Q${s * 44},14 ${s * 49.5},15.5` }, w);
  }
  const face = el('g', { class: 'face' }, g);
  const eyes = [-1, 1].map((s) => {
    const e = el('g', { transform: `translate(${s * 18},2)` }, face);
    const open = el('circle', { r: 10.4, fill: INK, stroke: YELLOW, 'stroke-width': 2 }, e);
    const shut = el('path', { d: 'M-9.5,1 Q0,7 9.5,1', fill: 'none', stroke: YELLOW, 'stroke-width': 2.1, 'stroke-linecap': 'round', style: 'display:none' }, e);
    // highlights stay where the light is (upper left); the eye itself moves to show the gaze
    const glint = el('g', { fill: '#fff' }, e);
    el('circle', { r: 2.6, cx: -3.6, cy: -3.6 }, glint); el('circle', { r: 1.1, cx: 2.6, cy: 3 }, glint);
    return { g: e, open, shut, glint, s };
  });
  return { g, ears, face, eyes, whisk };
}

/* ---- tail: chain of segments drawn as a round-capped stroke ---- */
export function tailPts(t: TailDef, sway: number): Pt[] {
  const pts: Pt[] = [[t.x, t.y]]; let a = t.a, x = t.x, y = t.y;
  for (let i = 0; i < t.n; i++) {
    const k = i / (t.n - 1);
    a += t.c + (t.ck || 0) * k + sway * (0.25 + 0.75 * k);
    x += Math.cos(a) * t.len; y += Math.sin(a) * t.len;
    pts.push([x, y]);
  }
  return pts;
}

/* ---- legs: round-capped thick strokes ---- */
const leg = (p: Element, x1: number, y1: number, x2: number, y2: number, w = 12) => el('path', { d: `M${x1},${y1} L${x2},${y2}`, stroke: INK, 'stroke-width': w, 'stroke-linecap': 'round', fill: 'none' }, p);
const blob = (p: Element, d: string) => el('path', { d, fill: INK }, p);

/* ---- pose drawings. ground at y = 0 ---- */
export type TailDef = { x: number; y: number; a: number; c: number; ck: number; n: number; len: number; w: number };
export type HeadDef = { x: number; y: number; s: number; turn?: number; rot?: number; closed?: number };
export type Animate = (t: number, busy: boolean) => void;
/* front: things drawn over the head (laptop, book, paws). Returns what moves on every frame. */
export type PoseDef = { head: HeadDef | null; tail: TailDef; draw: (p: Element) => void; front?: (p: Element, head: Element) => Animate };
export type PoseName = "sit" | "stand" | "hunt" | "loaf" | "sleep" | "jump" | "peek" | "laptop" | "book";
export const POSES: Record<PoseName, PoseDef> = {
  sit: {   // 3/4 sit: tall pear body, haunch bulge, tail along the ground curling up
    head: { x: 2, y: -96, s: 1, turn: 0.35, rot: 3 },
    tail: { x: 26, y: -5, a: -0.08, c: -0.03, ck: -0.34, n: 11, len: 6.8, w: 11 },
    draw(p) {
      blob(p, 'M-24,-74 C-30,-60 -44,-44 -44,-22 C-44,-6 -36,0 -24,0 L-4,0 Q-1.5,-4.5 1,0 L18,0 C28,0 33,-6 32,-18 C31,-36 26,-58 24,-74Z');
    },
  },
  stand: {   // chunky long body, short legs, head over the front, tail straight up
    head: { x: 22, y: -76, s: 1, turn: 0.35, rot: -2 },
    tail: { x: -52, y: -58, a: -1.7, c: 0.0, ck: 0.17, n: 12, len: 6.8, w: 11 },
    draw(p) {
      leg(p, -48, -30, -48, -6, 13); leg(p, -34, -30, -34, -6, 13);
      leg(p, 10, -30, 10, -6, 13); leg(p, 24, -30, 24, -6, 13);
      blob(p, 'M-52,-24 C-66,-32 -66,-66 -48,-73 C-24,-80 12,-78 30,-72 C46,-64 47,-34 36,-24 C18,-16 -36,-16 -52,-24Z');
    },
  },
  hunt: {    // play bow: rear up high, chin on the ground, paws stretched forward
    head: { x: 34, y: -38, s: 0.96, turn: 0.2, rot: 5 },
    tail: { x: -36, y: -99, a: -1.7, c: 0.1, ck: 0.32, n: 12, len: 6.6, w: 11 },
    draw(p) {
      leg(p, 8, -12, 76, -12, 10.5); blob(p, 'M70,-12 C70,-17.5 74,-19.5 79,-19.5 C85,-19.5 88,-16 88,-12 C88,-9 85,-7 80,-7 L74,-7Z');
      leg(p, 14, -8, 86, -6, 11); blob(p, 'M80,-6 C80,-11.5 84,-13 89,-13 C95,-13 98,-9.5 98,-6 C98,-2 95,0 90,0 L84,0 C81.5,0 80,-2.5 80,-6Z');
      blob(p, 'M-18,-102 C-46,-108 -72,-86 -67,-56 C-64,-34 -58,-15 -53,-6 C-52,-1 -46,0 -40,0 L-30,0 Q-27.5,-4 -25,0 L-16,0 C-12,-8 0,-12 14,-12 C26,-12 34,-12 42,-12 L48,-40 C34,-46 22,-54 14,-66 C6,-82 2,-99 -18,-102Z');
    },
  },
  loaf: {    // bread loaf: head is the high end, back slopes down, flat bottom
    head: { x: 34, y: -60, s: 1 },
    tail: { x: -58, y: -8, a: 3.0, c: 0.04, ck: 0.45, n: 6, len: 6.6, w: 11 },
    draw(p) {
      blob(p, 'M-56,0 C-74,-4 -76,-38 -62,-54 C-50,-68 -26,-72 -2,-72 L34,-70 C60,-66 72,-52 73,-30 C74,-12 72,-2 62,0 L54,0 Q51.5,-4 49,0 L36,0 Q33.5,-4 31,0Z');
    },
  },
  sleep: {   // round mound, face low on the left, eyes shut
    head: { x: 26, y: -46, s: 1, rot: 4, closed: 1 },
    tail: { x: -56, y: -9, a: 3.042, c: 0.05, ck: 0.4, n: 6, len: 6.5, w: 11 },
    draw(p) {
      blob(p, 'M60,0 C74,-4 76,-30 66,-52 C56,-74 20,-80 -8,-78 C-40,-76 -64,-62 -68,-36 C-72,-12 -64,0 -48,0Z');
    },
  },
  jump: {    // surprised hop: big round cat, tiny paws, tail hooks up
    head: { x: 4, y: -80, s: 1.04, rot: -5 },
    tail: { x: -41, y: -46, a: -2.9, c: 0.15, ck: 0.06, n: 13, len: 7, w: 11 },
    draw(p) {
      leg(p, 19, -22, 23, -12, 13.5); leg(p, 6, -20, 7, -10, 13.5);
      leg(p, -21, -22, -26, -12, 14); leg(p, -8, -20, -9, -10, 14);
      blob(p, 'M-45,-50 C-47,-77 -22,-89 2,-89 C29,-89 49,-75 47,-48 C45,-25 25,-15 0,-15 C-25,-15 -43,-27 -45,-50Z');
    },
  },
  peek: {   // menu open: stands on four legs, head hangs low over the front to look at the menu
    head: { x: 36, y: -50, s: 1, turn: 0.1, rot: 7 },
    tail: { x: -52, y: -58, a: -1.95, c: 0.05, ck: 0.16, n: 12, len: 6.8, w: 11 },
    draw(p) {
      leg(p, -48, -30, -48, -6, 13); leg(p, -34, -30, -34, -6, 13);
      leg(p, 12, -30, 13, -6, 13); leg(p, 26, -30, 28, -6, 13);
      blob(p, 'M-52,-24 C-66,-32 -66,-66 -48,-74 C-24,-82 8,-78 26,-68 C42,-58 46,-34 36,-24 C18,-16 -36,-16 -52,-24Z');
    },
  },
  laptop: {   // side-on at a small laptop, glasses on, both paws typing
    head: { x: -22, y: -92, s: 1, turn: 0.5, rot: 5 },
    tail: { x: -62, y: -6, a: 3.05, c: 0.04, ck: 0.36, n: 9, len: 6.4, w: 11 },
    draw(p) {
      blob(p, 'M-48,-74 C-56,-60 -72,-44 -72,-22 C-72,-6 -64,0 -52,0 L-8,0 C4,0 8,-7 6,-18 C4,-38 0,-58 -2,-74Z');
    },
    front(p, head) {
      const gl = el('g', { fill: 'none', stroke: '#f4f1ea', 'stroke-width': 2.4, 'stroke-linecap': 'round' }, head.querySelector('.face')!);
      el('circle', { cx: -18, cy: 2, r: 14 }, gl); el('circle', { cx: 18, cy: 2, r: 14 }, gl); el('path', { d: 'M-4,0 Q0,-3 4,0' }, gl);
      const glow = el('path', { d: 'M82,-56 L68,-8 L25,-58 L26,-94Z', fill: '#fff6d6', opacity: 0.2 }, p);
      const far = el('path', { stroke: '#2b2b2f', 'stroke-width': 10.5, 'stroke-linecap': 'round', fill: 'none' }, p);
      el('path', { d: 'M12,-3.5 L70,-3.5', stroke: '#aeb4bd', 'stroke-width': 7, 'stroke-linecap': 'round' }, p);
      el('path', { d: 'M71,-5 L86,-56', stroke: '#c9ced6', 'stroke-width': 6, 'stroke-linecap': 'round' }, p);
      el('path', { d: 'M67.5,-9 L81.5,-55', stroke: '#fff3c4', 'stroke-width': 2.4, 'stroke-linecap': 'round' }, p);
      const near = el('path', { stroke: INK, 'stroke-width': 11.5, 'stroke-linecap': 'round', fill: 'none' }, p);
      return (t, busy) => {
        const tap = (o: number) => busy ? 7 * Math.max(0, Math.sin(t * 17 + o)) : 0, slide = busy ? 3 * Math.sin(t * 2.3) : 0;
        far.setAttribute('d', `M2,-38 Q24,-36 ${46 + slide},${-13 - tap(Math.PI)}`);
        near.setAttribute('d', `M-14,-40 Q8,-26 ${30 + slide},${-13 - tap(0)}`);
        glow.setAttribute('opacity', (0.2 + 0.04 * Math.sin(t * 3)).toFixed(3));
      };
    },
  },
  book: {   // peeks over an open book, reads line by line and turns a page
    head: { x: 0, y: -80, s: 1, turn: 0, rot: 0 },
    tail: { x: 40, y: -6, a: -0.05, c: -0.03, ck: -0.34, n: 11, len: 6.6, w: 11 },
    draw(p) {
      blob(p, 'M-26,-66 C-40,-54 -52,-38 -52,-20 C-52,-6 -44,0 -32,0 L32,0 C44,0 52,-6 52,-20 C52,-38 40,-54 26,-66Z');
    },
    front(p) {
      const page = el('path', { fill: '#fffaf0', stroke: '#d9d2c3', 'stroke-width': 1 }, p);
      el('path', { d: 'M-49,-50 Q-24,-57 0,-49 Q24,-57 49,-50 L49,-44 L-49,-44Z', fill: '#fffaf0' }, p);
      el('path', { d: 'M-53,-47 Q-25,-52 0,-44 L0,2 Q-25,-5 -53,-1Z', fill: '#e63946' }, p);
      el('path', { d: 'M53,-47 Q25,-52 0,-44 L0,2 Q25,-5 53,-1Z', fill: '#d32f3d' }, p);
      el('path', { d: 'M0,-44 L0,2', stroke: '#a82430', 'stroke-width': 3, 'stroke-linecap': 'round' }, p);
      const fish = el('g', { fill: '#ffd9a0', transform: 'translate(27,-24)' }, p);
      el('path', { d: 'M-12,0 C-6,-8 5,-8 9,0 C5,8 -6,8 -12,0Z M7,0 L15,-6 L15,6Z' }, fish); el('circle', { cx: -6, cy: -1.5, r: 1.4, fill: '#d32f3d' }, fish);
      const paws = [-1, 1].map(() => el('path', { stroke: INK, 'stroke-width': 11, 'stroke-linecap': 'round', fill: 'none' }, p));
      return (t, busy) => {
        const k = busy ? Math.min(1, Math.max(0, (t % 6 - 5.1) / 0.8)) : 0, on = k > 0 && k < 1, x = 47 * Math.cos(k * Math.PI), h = 24 * Math.sin(k * Math.PI);
        page.setAttribute('d', on ? `M0,-46 L0,-50 Q${(x * 0.55).toFixed(1)},${(-54 - h * 1.1).toFixed(1)} ${x.toFixed(1)},${(-50 - h).toFixed(1)} L${x.toFixed(1)},-44Z` : '');
        const lift = on ? 6 * Math.sin(k * Math.PI) : 0;
        paws[0].setAttribute('d', 'M-55,-27 L-47,-25'); paws[1].setAttribute('d', `M55,${-27 - lift} L${47 - lift},${-25 - lift}`);
      };
    },
  },
};

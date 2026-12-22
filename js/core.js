'use strict';
// Core: math helpers, canvas/view, input, effects, particles, spring grid, background, bloom.

const W = 1600, H = 900, TAU = Math.PI * 2;
const rand = (a, b) => a + Math.random() * (b - a);
const randi = (a, b) => Math.floor(rand(a, b + 1));
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const dist2 = (ax, ay, bx, by) => { const dx = ax - bx, dy = ay - by; return dx * dx + dy * dy; };
const angTo = (ax, ay, bx, by) => Math.atan2(by - ay, bx - ax);
const angDiff = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
const easeOutCubic = t => 1 - Math.pow(1 - t, 3);
const easeOutBack = t => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
const easeInOut = t => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const REDUCED_MOTION = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

const rgbCache = {};
function rgba(hex, a) {
  let c = rgbCache[hex];
  if (!c) { const n = parseInt(hex.slice(1), 16); c = rgbCache[hex] = `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`; }
  return `rgba(${c},${a})`;
}

const COL = {
  player: '#7df9ff', bullet: '#aef6ff', crit: '#fff27a',
  ebullet: '#ff4d7d', ebullet2: '#ff9a3d',
  shard: '#9dfcff', heart: '#ff6b9a',
  arena: '#7b5cff', text: '#ece6ff', dim: '#8d84b8',
  atk: '#ff4fd8', def: '#4dff9a', util: '#ffd23f',
};
const FONT = (size, w = 600) => `${w} ${size}px "Chakra Petch", "Segoe UI", system-ui, sans-serif`;
const DISPLAY = size => `${size}px "Michroma", "Chakra Petch", "Segoe UI", sans-serif`;

// ---------- Canvas & view ----------
const canvas = document.getElementById('game');
const mainCtx = canvas.getContext('2d');
// Game objects render to their own layer so only they bloom, not the nebula behind them.
const layer = document.createElement('canvas');
const layerCtx = layer.getContext('2d');
let ctx = mainCtx;
const view = { scale: 1, ox: 0, oy: 0, dpr: 1, cw: 1, ch: 1, safe: { l: 0, r: 0, t: 0, b: 0 } };

function resize() {
  const r = canvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  view.cw = Math.max(1, r.width); view.ch = Math.max(1, r.height); view.dpr = dpr;
  // Notch / rounded-corner margins, read from a hidden element padded with the CSS safe-area insets.
  const probe = document.getElementById('safe');
  if (probe) {
    const cs = getComputedStyle(probe), px = v => parseFloat(v) || 0;
    view.safe = { l: px(cs.paddingLeft), r: px(cs.paddingRight), t: px(cs.paddingTop), b: px(cs.paddingBottom) };
  }
  canvas.width = layer.width = Math.round(view.cw * dpr); canvas.height = layer.height = Math.round(view.ch * dpr);
  view.scale = Math.min(view.cw / W, view.ch / H);
  view.ox = (view.cw - W * view.scale) / 2; view.oy = (view.ch - H * view.scale) / 2;
  Bloom.resize(canvas.width, canvas.height);
  Bg.resize();
}
function worldTransform(sx = 0, sy = 0) {
  const s = view.scale * view.dpr;
  ctx.setTransform(s, 0, 0, s, (view.ox + sx * view.scale) * view.dpr, (view.oy + sy * view.scale) * view.dpr);
}
function screenTransform() { ctx.setTransform(1, 0, 0, 1, 0, 0); }
function toWorld(cx, cy) {
  const r = canvas.getBoundingClientRect();
  return { x: (cx - r.left - view.ox) / view.scale, y: (cy - r.top - view.oy) / view.scale };
}

// ---------- Storage ----------
const Store = {
  get(k, d) { try { const v = localStorage.getItem('prismrift.' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('prismrift.' + k, JSON.stringify(v)); } catch (e) { /* storage blocked */ } },
};

// ---------- Settings (saved between runs) ----------
const Settings = {
  v: Object.assign({ fullscreen: true, master: 0.8, music: 0.7, sfx: 0.8, shake: 1, bloom: true, autoFire: false }, Store.get('settings', {})),
  save() { Store.set('settings', this.v); },
};

// ---------- Fullscreen ----------
// Browsers only allow entering fullscreen right after a key press or click, so the saved
// preference is applied on the player's first input rather than at load.
const Fullscreen = {
  started: false, pending: false, fails: 0,
  get supported() { return !!document.documentElement.requestFullscreen; },
  get on() { return !!document.fullscreenElement; },
  apply() {
    const want = Settings.v.fullscreen;
    if (!this.supported || want === this.on) return;
    if (want) {
      document.documentElement.requestFullscreen({ navigationUI: 'hide' }).then(() => {
        this.pending = false; this.fails = 0;
        // Keep Esc for the pause menu instead of letting it drop out of fullscreen.
        if (navigator.keyboard && navigator.keyboard.lock) navigator.keyboard.lock(['Escape']).catch(() => {});
        // Phones and tablets: hold the screen sideways while the game fills it.
        if (Input.touch && screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {});
      }).catch(() => {
        // On touch screens the request is refused until the finger lifts; try again then (a few times at most).
        this.fails++; this.pending = this.fails < 4;
      });
    } else document.exitFullscreen().catch(() => {});
  },
  set(on) { Settings.v.fullscreen = !!on; Settings.save(); this.fails = 0; this.apply(); },
  toggle() { this.set(!this.on); },
  firstGesture() { if (!this.started) { this.started = true; this.apply(); } },
  gesture() { if (this.pending) { this.pending = false; this.apply(); } },
};

// ---------- Input ----------
const Input = {
  keys: Object.create(null), pressed: Object.create(null),
  mx: W / 2, my: H / 2, mdown: false, click: null, rclick: false,
  // Touch: a move stick under the left thumb, an aim stick under the right, and one tracked
  // finger (tid/tx/ty) for dragging sliders in menus.
  touch: !!(window.matchMedia && matchMedia('(hover: none) and (pointer: coarse)').matches),
  stick: { id: null, ox: 0, oy: 0, x: 0, y: 0 }, aimStick: { id: null, ox: 0, oy: 0, x: 0, y: 0 }, tap: null,
  tid: null, tdown: false, tx: 0, ty: 0,
  down(...c) { return c.some(k => this.keys[k]); },
  hit(...c) { return c.some(k => this.pressed[k]); },
  endFrame() { this.pressed = Object.create(null); this.click = null; this.rclick = false; this.tap = null; },
  releaseTouches() { this.stick.id = this.aimStick.id = this.tid = null; this.tdown = false; },
  moveVec() {
    let x = 0, y = 0;
    if (this.down('KeyA', 'ArrowLeft')) x -= 1;
    if (this.down('KeyD', 'ArrowRight')) x += 1;
    if (this.down('KeyW', 'ArrowUp')) y -= 1;
    if (this.down('KeyS', 'ArrowDown')) y += 1;
    const st = this.stick;
    if (st.id !== null) {
      const R = Pad.stickR, dx = st.x - st.ox, dy = st.y - st.oy, m = Math.hypot(dx, dy);
      if (m > R * 0.09) { const k = Math.min(m, R) / R / m; x = dx * k; y = dy * k; }
    }
    const l = Math.hypot(x, y);
    if (l > 1) { x /= l; y /= l; }
    return { x, y };
  },
  // Direction the right thumb is pushing, or null while it is resting (the ship then aims itself).
  aimVec() {
    const a = this.aimStick;
    if (a.id === null) return null;
    const dx = a.x - a.ox, dy = a.y - a.oy;
    return Math.hypot(dx, dy) > Pad.stickR * 0.22 ? { x: dx, y: dy } : null;
  },
};

// ---------- Touch layout ----------
// On a phone the 1600x900 playfield is shown small, so touch controls are sized for thumbs rather
// than for the playfield, and anchored to the real screen edges (clear of notches and round corners).
const Pad = {
  get k() { return clamp(0.55 / view.scale, 1, 1.45); },        // button size multiplier
  get stickR() { return clamp(46 / view.scale, 70, 120); },     // joystick radius, in playfield units
  get zoom() { return Input.touch ? clamp(0.6 / view.scale, 1, 1.3) : 1; },   // how much menus and the HUD are magnified
  edges() {
    const s = view.scale, f = view.safe;
    return { l: (f.l - view.ox) / s, r: W + (view.ox - f.r) / s, t: (f.t - view.oy) / s, b: H + (view.oy - f.b) / s };
  },
  layout() {
    const e = this.edges(), k = this.k;
    return {
      dash: { x: e.r - 112 * k, y: e.b - 124 * k, r: 62 * k },
      nova: { x: e.r - 266 * k, y: e.b - 86 * k, r: 50 * k },
      pause: { x: e.r - 58 * k, y: e.t + 58 * k, r: 30 * k },
      move: { x: e.l + 170 * k, y: e.b - 170 * k },             // where the idle move-stick hint sits
    };
  },
  // Which on-screen button (if any) a touch landed on. Buttons only exist during play.
  buttonAt(p) {
    if (typeof G === 'undefined' || G.state !== 'play') return null;
    const L = this.layout();
    for (const id of ['pause', 'nova', 'dash']) { const b = L[id]; if (dist2(p.x, p.y, b.x, b.y) < (b.r * 1.22) ** 2) return id; }
    return null;
  },
  // Sticks float: they start where the thumb lands and are dragged along if it strays too far.
  drag(st, p) {
    st.x = p.x; st.y = p.y;
    const R = this.stickR, dx = st.x - st.ox, dy = st.y - st.oy, m = Math.hypot(dx, dy);
    if (m > R) { st.ox += dx * (1 - R / m); st.oy += dy * (1 - R / m); }
  },
};

window.addEventListener('keydown', e => {
  AudioSys.init();
  if (e.code === 'F11' || (e.altKey && (e.code === 'Enter' || e.code === 'NumpadEnter'))) {
    e.preventDefault();
    if (!e.repeat) { Fullscreen.started = true; Fullscreen.toggle(); }
    return;
  }
  Fullscreen.firstGesture();
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
  Input.keys[e.code] = true;
  if (!e.repeat) Input.pressed[e.code] = true;
  Input.touch = false;
});
window.addEventListener('keyup', e => { Input.keys[e.code] = false; });
window.addEventListener('blur', () => { Input.keys = Object.create(null); Input.mdown = false; Input.releaseTouches(); });
canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('pointerdown', e => {
  AudioSys.init();
  Fullscreen.firstGesture();
  canvas.focus();
  const p = toWorld(e.clientX, e.clientY);
  if (e.pointerType === 'touch') {
    Input.touch = true;
    const leftSide = e.clientX - canvas.getBoundingClientRect().left < view.cw * 0.5;
    const btn = Pad.buttonAt(p), st = leftSide ? Input.stick : Input.aimStick;
    if (!btn && st.id === null) { st.id = e.pointerId; st.ox = st.x = p.x; st.oy = st.y = p.y; }
    Input.tap = { x: p.x, y: p.y, btn };
    Input.tid = e.pointerId; Input.tdown = true; Input.tx = p.x; Input.ty = p.y;
  } else {
    Input.touch = false;
    Input.mx = p.x; Input.my = p.y;
    if (e.button === 0) { Input.mdown = true; Input.click = p; }
    if (e.button === 2) Input.rclick = true;
  }
});
window.addEventListener('pointermove', e => {
  const p = toWorld(e.clientX, e.clientY);
  if (e.pointerType === 'touch') {
    if (Input.stick.id === e.pointerId) Pad.drag(Input.stick, p);
    else if (Input.aimStick.id === e.pointerId) Pad.drag(Input.aimStick, p);
    if (Input.tid === e.pointerId) { Input.tx = p.x; Input.ty = p.y; }
  } else { Input.mx = p.x; Input.my = p.y; }
});
const releasePointer = e => {
  if (e.pointerType === 'touch') {
    if (Input.stick.id === e.pointerId) Input.stick.id = null;
    if (Input.aimStick.id === e.pointerId) Input.aimStick.id = null;
    if (Input.tid === e.pointerId) { Input.tid = null; Input.tdown = false; }
    // Phones only count a finished tap as a "user action", so sound and fullscreen are (re)tried here.
    if (e.type === 'pointerup') { AudioSys.init(); Fullscreen.gesture(); }
  } else if (e.button === 0 || e.type === 'pointercancel') Input.mdown = false;
};
window.addEventListener('pointerup', releasePointer);
window.addEventListener('pointercancel', releasePointer);
// Stop the page itself from scrolling, zooming or rubber-banding under the player's thumbs.
canvas.addEventListener('touchmove', e => e.preventDefault(), { passive: false });
document.addEventListener('gesturestart', e => e.preventDefault());

// ---------- Screen effects ----------
const Fx = {
  trauma: 0, sx: 0, sy: 0, hitstopT: 0, slowT: 0, slowScale: 1, flashA: 0, flashC: '#ffffff', time: 0,
  shake(a) { this.trauma = Math.min(1, this.trauma + a * (REDUCED_MOTION ? 0.3 : 1) * Settings.v.shake); },
  hitstop(t) { this.hitstopT = Math.max(this.hitstopT, t); },
  slowmo(scale, t) { this.slowScale = scale; this.slowT = t; },
  flash(c, a) { this.flashC = c; this.flashA = Math.max(this.flashA, a); },
  get timeScale() { return this.slowT > 0 ? this.slowScale : 1; },
  update(rdt) {
    this.time += rdt;
    this.trauma = Math.max(0, this.trauma - rdt * 1.5);
    const s = this.trauma * this.trauma * 24, t = this.time;
    this.sx = (Math.sin(t * 91.3) * 0.6 + Math.sin(t * 37.7) * 0.4) * s;
    this.sy = (Math.sin(t * 83.9 + 1.7) * 0.6 + Math.sin(t * 29.3 + 0.4) * 0.4) * s;
    this.flashA = Math.max(0, this.flashA - rdt * 2.6);
    if (this.slowT > 0) { this.slowT -= rdt; if (this.slowT <= 0) this.slowScale = 1; }
  },
  reset() { this.trauma = 0; this.hitstopT = 0; this.slowT = 0; this.slowScale = 1; this.flashA = 0; },
};

// ---------- Glow sprites ----------
const glowCache = {};
function glowSprite(hex) {
  let c = glowCache[hex];
  if (c) return c;
  c = glowCache[hex] = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d'), grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, rgba(hex, 1)); grd.addColorStop(0.18, rgba(hex, 0.75));
  grd.addColorStop(0.45, rgba(hex, 0.22)); grd.addColorStop(1, rgba(hex, 0));
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  return c;
}
function drawGlow(x, y, r, hex, a = 1) {
  if (r <= 0) return;
  const prev = ctx.globalAlpha;
  ctx.globalAlpha = prev * a;
  ctx.drawImage(glowSprite(hex), x - r, y - r, r * 2, r * 2);
  ctx.globalAlpha = prev;
}

// ---------- Shapes ----------
function regular(n, rot = 0, s = 1) { const p = []; for (let i = 0; i < n; i++) { const a = rot + (i / n) * TAU; p.push([Math.cos(a) * s, Math.sin(a) * s]); } return p; }
function star(n, inner, rot = 0) { const p = []; for (let i = 0; i < n * 2; i++) { const a = rot + (i / (n * 2)) * TAU, s = i % 2 ? inner : 1; p.push([Math.cos(a) * s, Math.sin(a) * s]); } return p; }
const SH = {
  ship: [[20, 0], [-12, -13], [-6, 0], [-12, 13]],
  diamond: [[1.15, 0], [0, 0.72], [-1.15, 0], [0, -0.72]],
  dart: [[1.3, 0], [-0.9, 0.85], [-0.45, 0], [-0.9, -0.85]],
  square: regular(4, Math.PI / 4, 1.1),
  hex: regular(6, 0, 1),
  oct: regular(8, Math.PI / 8, 1),
  bowtie: [[1, 0.8], [0.35, 0], [1, -0.8], [-1, -0.8], [-0.35, 0], [-1, 0.8]],
  pent: star(5, 0.5, -Math.PI / 2),
  tri: regular(3, 0, 1),
  shard: [[1, 0], [0, 0.5], [-1, 0], [0, -0.5]],
};
function polyPath(pts, x, y, ang, s) {
  const ca = Math.cos(ang), sa = Math.sin(ang);
  ctx.beginPath();
  for (let i = 0; i < pts.length; i++) {
    const px = pts[i][0] * s, py = pts[i][1] * s, X = x + px * ca - py * sa, Y = y + px * sa + py * ca;
    if (i) ctx.lineTo(X, Y); else ctx.moveTo(X, Y);
  }
  ctx.closePath();
}
function neonPoly(pts, x, y, ang, s, hex, fillA = 0.14, lw = 2.5, core = 0.75) {
  polyPath(pts, x, y, ang, s);
  ctx.lineJoin = 'round';
  if (fillA > 0) { ctx.fillStyle = rgba(hex, fillA); ctx.fill(); }
  ctx.lineWidth = lw * 3; ctx.strokeStyle = rgba(hex, 0.16); ctx.stroke();
  ctx.lineWidth = lw; ctx.strokeStyle = hex; ctx.stroke();
  if (core > 0) { ctx.lineWidth = Math.max(0.8, lw * 0.4); ctx.strokeStyle = `rgba(255,255,255,${core})`; ctx.stroke(); }
}
function neonCircle(x, y, r, hex, lw = 2, a = 1) {
  ctx.beginPath(); ctx.arc(x, y, Math.max(0.1, r), 0, TAU);
  ctx.lineWidth = lw * 3; ctx.strokeStyle = rgba(hex, 0.15 * a); ctx.stroke();
  ctx.lineWidth = lw; ctx.strokeStyle = rgba(hex, a); ctx.stroke();
}

// ---------- Particles ----------
// kinds: 0 spark streak, 1 glow dot, 2 ring, 3 text, 4 debris segment, 5 ship ghost
const Particles = {
  list: [], cap: 2200,
  add(p) { if (this.list.length < this.cap) this.list.push(p); return p; },
  spark(x, y, vx, vy, c, life = 0.45, w = 2, drag = 0.9) { return this.add({ k: 0, x, y, vx, vy, c, life, max: life, w, drag }); },
  glow(x, y, vx, vy, c, r, life = 0.5, drag = 0.92) { return this.add({ k: 1, x, y, vx, vy, c, r, life, max: life, drag }); },
  ring(x, y, r0, r1, c, life = 0.5, w = 3) { return this.add({ k: 2, x, y, r0, r1, c, life, max: life, w }); },
  text(x, y, txt, c, size = 22, life = 0.9) { return this.add({ k: 3, x, y, vy: -60, txt, c, size, life, max: life }); },
  ghost(x, y, a, c) { return this.add({ k: 5, x, y, a, c, life: 0.28, max: 0.28 }); },
  burst(x, y, c, n, spd, life = 0.5, w = 2) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU), s = spd * rand(0.25, 1);
      this.spark(x, y, Math.cos(a) * s, Math.sin(a) * s, c, life * rand(0.6, 1.2), w);
    }
  },
  explosion(x, y, c, size = 1) {
    this.burst(x, y, c, Math.round(16 * size + 6), 520 * Math.sqrt(size), 0.55, 2.4);
    this.burst(x, y, '#ffffff', Math.round(6 * size), 380 * Math.sqrt(size), 0.35, 1.6);
    this.glow(x, y, 0, 0, c, 70 * size, 0.4);
    this.glow(x, y, 0, 0, '#ffffff', 28 * size, 0.18);
    this.ring(x, y, 6, 70 * size + 20, c, 0.45, 4);
    for (let i = 0; i < 5 * size; i++) {
      const a = rand(0, TAU), s = rand(40, 180) * size;
      this.glow(x, y, Math.cos(a) * s, Math.sin(a) * s, c, rand(10, 22) * Math.sqrt(size), rand(0.4, 0.9), 0.94);
    }
  },
  shatter(pts, x, y, ang, s, c, vx = 0, vy = 0) {
    const ca = Math.cos(ang), sa = Math.sin(ang);
    for (let i = 0; i < pts.length; i++) {
      const p0 = pts[i], p1 = pts[(i + 1) % pts.length];
      const ax = (p0[0] * ca - p0[1] * sa) * s, ay = (p0[0] * sa + p0[1] * ca) * s;
      const bx = (p1[0] * ca - p1[1] * sa) * s, by = (p1[0] * sa + p1[1] * ca) * s;
      const mx = (ax + bx) / 2, my = (ay + by) / 2, out = Math.atan2(my, mx), sp = rand(120, 300);
      this.add({ k: 4, x: x + mx, y: y + my, vx: vx * 0.4 + Math.cos(out) * sp, vy: vy * 0.4 + Math.sin(out) * sp,
        a: Math.atan2(by - ay, bx - ax), va: rand(-12, 12), len: Math.hypot(bx - ax, by - ay), c, life: rand(0.5, 0.85), max: 0.85, drag: 0.93 });
    }
  },
  update(dt) {
    const L = this.list;
    let j = 0;
    for (let i = 0; i < L.length; i++) {
      const p = L[i];
      p.life -= dt;
      if (p.life <= 0) continue;
      if (p.k === 0 || p.k === 1 || p.k === 4) {
        const d = Math.pow(p.drag, dt * 60);
        p.vx *= d; p.vy *= d; p.x += p.vx * dt; p.y += p.vy * dt;
        if (p.k === 4) p.a += p.va * dt;
      } else if (p.k === 3) { p.y += p.vy * dt; p.vy *= Math.pow(0.9, dt * 60); }
      L[j++] = p;
    }
    L.length = j;
  },
  draw() {
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (const p of this.list) {
      const a = clamp(p.life / p.max, 0, 1);
      switch (p.k) {
        case 0:
          ctx.strokeStyle = rgba(p.c, a); ctx.lineWidth = p.w * a + 0.4;
          ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.035, p.y - p.vy * 0.035); ctx.stroke();
          break;
        case 1: drawGlow(p.x, p.y, p.r * (0.4 + 0.6 * a), p.c, a); break;
        case 2: {
          const t = 1 - a, r = p.r0 + (p.r1 - p.r0) * easeOutCubic(t);
          neonCircle(p.x, p.y, r, p.c, p.w * a + 0.5, a);
          break;
        }
        case 3:
          ctx.font = FONT(p.size, 700); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillStyle = rgba(p.c, Math.min(1, a * 2)); ctx.fillText(p.txt, p.x, p.y);
          break;
        case 4: {
          const cx = Math.cos(p.a) * p.len / 2, cy = Math.sin(p.a) * p.len / 2;
          ctx.strokeStyle = rgba(p.c, a); ctx.lineWidth = 2.2;
          ctx.beginPath(); ctx.moveTo(p.x - cx, p.y - cy); ctx.lineTo(p.x + cx, p.y + cy); ctx.stroke();
          break;
        }
        case 5:
          polyPath(SH.ship, p.x, p.y, p.a, 1);
          ctx.lineWidth = 2; ctx.strokeStyle = rgba(p.c, a * 0.55); ctx.stroke();
          break;
      }
    }
    ctx.globalCompositeOperation = 'source-over';
  },
  clear() { this.list.length = 0; },
};

// ---------- Spring grid (the rift floor ripples under every impact) ----------
const Grid = {
  sp: 50, cols: 0, rows: 0,
  init() {
    this.cols = Math.round(W / this.sp) + 1; this.rows = Math.round(H / this.sp) + 1;
    const n = this.cols * this.rows;
    this.dx = new Float32Array(n); this.dy = new Float32Array(n);
    this.vx = new Float32Array(n); this.vy = new Float32Array(n);
  },
  push(x, y, radius, force) {
    const { cols, rows, sp } = this, r2 = radius * radius;
    const c0 = Math.max(1, Math.floor((x - radius) / sp)), c1 = Math.min(cols - 2, Math.ceil((x + radius) / sp));
    const r0 = Math.max(1, Math.floor((y - radius) / sp)), r1 = Math.min(rows - 2, Math.ceil((y + radius) / sp));
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      const i = r * cols + c, px = c * sp + this.dx[i], py = r * sp + this.dy[i];
      const ddx = px - x, ddy = py - y, d2 = ddx * ddx + ddy * ddy;
      if (d2 >= r2 || d2 < 1) continue;
      const d = Math.sqrt(d2), f = force * (1 - d / radius);
      this.vx[i] += (ddx / d) * f; this.vy[i] += (ddy / d) * f;
    }
  },
  update(dt) {
    const { cols, rows, dx, dy, vx, vy } = this;
    const steps = Math.max(1, Math.ceil(dt / (1 / 60)));
    const h = dt / steps, damp = Math.pow(0.06, h);
    for (let s = 0; s < steps; s++) {
      for (let r = 1; r < rows - 1; r++) for (let c = 1; c < cols - 1; c++) {
        const i = r * cols + c;
        const lx = dx[i - 1] + dx[i + 1] + dx[i - cols] + dx[i + cols] - 4 * dx[i];
        const ly = dy[i - 1] + dy[i + 1] + dy[i - cols] + dy[i + cols] - 4 * dy[i];
        vx[i] = (vx[i] + (-60 * dx[i] + 260 * lx) * h) * damp;
        vy[i] = (vy[i] + (-60 * dy[i] + 260 * ly) * h) * damp;
      }
      for (let i = 0; i < dx.length; i++) {
        dx[i] = clamp(dx[i] + vx[i] * h, -40, 40); dy[i] = clamp(dy[i] + vy[i] * h, -40, 40);
      }
    }
  },
  draw(pulse = 0) {
    const { cols, rows, sp, dx, dy } = this;
    for (let pass = 0; pass < 2; pass++) {
      ctx.beginPath();
      for (let r = 0; r < rows; r++) {
        if ((r % 4 === 0) !== (pass === 1)) continue;
        for (let c = 0; c < cols; c++) { const i = r * cols + c, x = c * sp + dx[i], y = r * sp + dy[i]; if (c) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
      }
      for (let c = 0; c < cols; c++) {
        if ((c % 4 === 0) !== (pass === 1)) continue;
        for (let r = 0; r < rows; r++) { const i = r * cols + c, x = c * sp + dx[i], y = r * sp + dy[i]; if (r) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
      }
      ctx.lineWidth = pass ? 1.6 : 1;
      ctx.strokeStyle = pass ? `rgba(130,96,255,${0.3 + pulse * 0.3})` : `rgba(100,70,230,${0.15 + pulse * 0.15})`;
      ctx.stroke();
    }
  },
  reset() { this.dx.fill(0); this.dy.fill(0); this.vx.fill(0); this.vy.fill(0); },
};

// ---------- Background: nebula, parallax stars, vignette ----------
const Bg = {
  stars: [], nebula: null, vignette: null,
  init() {
    for (let i = 0; i < 260; i++) this.stars.push({ x: Math.random(), y: Math.random(), z: rand(0.15, 1), tw: rand(0, TAU), c: pick(['#ffffff', '#bfe9ff', '#ffd6f5', '#d7caff']) });
    const n = this.nebula = document.createElement('canvas');
    n.width = 640; n.height = 360;
    const g = n.getContext('2d');
    g.fillStyle = '#05030c'; g.fillRect(0, 0, 640, 360);
    const blobs = [['#3b1a7a', 0.5], ['#0f3a6b', 0.45], ['#5a1250', 0.38], ['#14205a', 0.5], ['#2a0f5c', 0.4], ['#0c4a5a', 0.25]];
    for (let i = 0; i < 14; i++) {
      const [c, a] = blobs[i % blobs.length], x = rand(0, 640), y = rand(0, 360), r = rand(90, 240);
      const grd = g.createRadialGradient(x, y, 0, x, y, r);
      grd.addColorStop(0, rgba(c, a)); grd.addColorStop(1, rgba(c, 0));
      g.fillStyle = grd; g.fillRect(0, 0, 640, 360);
    }
  },
  resize() {
    const v = this.vignette = document.createElement('canvas');
    v.width = canvas.width; v.height = canvas.height;
    const g = v.getContext('2d'), cx = v.width / 2, cy = v.height / 2, R = Math.hypot(cx, cy);
    const grd = g.createRadialGradient(cx, cy, R * 0.35, cx, cy, R);
    grd.addColorStop(0, 'rgba(3,1,10,0)'); grd.addColorStop(1, 'rgba(3,1,10,0.78)');
    g.fillStyle = grd; g.fillRect(0, 0, v.width, v.height);
  },
  draw(px, py, t) {
    screenTransform();
    const cw = canvas.width, ch = canvas.height, ox = (px / W - 0.5), oy = (py / H - 0.5);
    const s = Math.max(cw / 600, ch / 337);
    ctx.drawImage(this.nebula, (cw - 640 * s) / 2 - ox * 30 * view.dpr, (ch - 360 * s) / 2 - oy * 20 * view.dpr, 640 * s, 360 * s);
    ctx.globalCompositeOperation = 'lighter';
    const unit = Math.max(cw, ch);
    for (const st of this.stars) {
      const x = ((st.x * cw - ox * st.z * 60 * view.dpr - t * 6 * st.z * view.dpr) % cw + cw) % cw;
      const y = ((st.y * ch - oy * st.z * 40 * view.dpr) % ch + ch) % ch;
      const a = (0.35 + 0.65 * st.z) * (0.6 + 0.4 * Math.sin(t * 2 + st.tw));
      ctx.fillStyle = rgba(st.c, a);
      const sz = (st.z * 1.8 + 0.4) * unit / 1600;
      ctx.fillRect(x, y, sz, sz);
    }
    ctx.globalCompositeOperation = 'source-over';
  },
  drawVignette() { screenTransform(); ctx.drawImage(this.vignette, 0, 0); },
};

// ---------- Bloom: downsample, blur, add back ----------
const Bloom = {
  c1: document.createElement('canvas'), c2: document.createElement('canvas'),
  resize(w, h) {
    this.c1.width = Math.max(1, w >> 2); this.c1.height = Math.max(1, h >> 2);
    this.c2.width = Math.max(1, w >> 3); this.c2.height = Math.max(1, h >> 3);
    this.x1 = this.c1.getContext('2d'); this.x2 = this.c2.getContext('2d');
    this.canFilter = typeof this.x2.filter === 'string';
  },
  apply(src, strength = 0.85) {
    const { x1, x2, c1, c2 } = this;
    x1.globalCompositeOperation = 'copy'; x1.drawImage(src, 0, 0, c1.width, c1.height);
    x2.globalCompositeOperation = 'copy';
    if (this.canFilter) x2.filter = 'blur(2px)';
    x2.drawImage(c1, 0, 0, c2.width, c2.height);
    if (this.canFilter) x2.filter = 'none';
    screenTransform();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = strength; ctx.drawImage(c2, 0, 0, canvas.width, canvas.height);
    ctx.globalAlpha = strength * 0.45; ctx.drawImage(c1, 0, 0, canvas.width, canvas.height);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  },
};

function wrapText(text, maxW) {
  const words = text.split(' '), lines = [];
  let line = '';
  for (const w of words) {
    const t = line ? line + ' ' + w : w;
    if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t;
  }
  if (line) lines.push(line);
  return lines;
}
function fmtTime(s) { const m = Math.floor(s / 60), r = Math.floor(s % 60); return `${m}:${r < 10 ? '0' : ''}${r}`; }

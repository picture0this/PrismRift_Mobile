'use strict';
// Rendering: world, HUD, screens, upgrade cards, and the main loop.

const fmt = n => Math.round(n).toLocaleString('en-US');
const hasLS = 'letterSpacing' in ctx;
function spacing(px) { if (hasLS) ctx.letterSpacing = px + 'px'; }
function text(str, x, y, font, color, align = 'left', base = 'alphabetic', ls = 0) {
  ctx.font = font; ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = base;
  spacing(ls); ctx.fillText(str, x, y); spacing(0);
}
function chroma(str, x, y, font, color, off, a = 1) {
  const prev = ctx.globalAlpha;
  ctx.font = font; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = a * 0.7;
  ctx.fillStyle = '#00e5ff'; ctx.fillText(str, x - off, y);
  ctx.fillStyle = '#ff2fb4'; ctx.fillText(str, x + off, y);
  ctx.globalAlpha = a;
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = color; ctx.fillText(str, x, y);
  ctx.globalAlpha = prev;
}
function rr(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function strokeNeon(col, lw) {
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.lineWidth = lw * 3; ctx.strokeStyle = rgba(col, 0.18); ctx.stroke();
  ctx.lineWidth = lw; ctx.strokeStyle = col; ctx.stroke();
}
function heartPath(x, y, s) {
  ctx.beginPath(); ctx.moveTo(x, y + s * 0.9);
  ctx.bezierCurveTo(x - s * 1.6, y - s * 0.2, x - s * 0.6, y - s * 1.3, x, y - s * 0.4);
  ctx.bezierCurveTo(x + s * 0.6, y - s * 1.3, x + s * 1.6, y - s * 0.2, x, y + s * 0.9); ctx.closePath();
}

// ======================= WORLD =======================
function drawArena() {
  const bossy = G.boss || (G.def && G.def.boss && G.state === 'play');
  ctx.globalCompositeOperation = 'lighter';
  Grid.draw(bossy ? 0.3 + 0.3 * Math.sin(Fx.time * 4) : 0);
  const c = bossy ? '#ff4f9a' : COL.arena;
  ctx.strokeStyle = rgba(c, 0.18); ctx.lineWidth = 12; ctx.strokeRect(0, 0, W, H);
  ctx.strokeStyle = rgba(c, 0.85); ctx.lineWidth = 2.5; ctx.strokeRect(0, 0, W, H);
  const L = 46;
  ctx.beginPath();
  for (const [x, y, sx, sy] of [[0, 0, 1, 1], [W, 0, -1, 1], [0, H, 1, -1], [W, H, -1, -1]]) {
    ctx.moveTo(x + sx * L, y + sy * 6); ctx.lineTo(x + sx * 6, y + sy * 6); ctx.lineTo(x + sx * 6, y + sy * L);
  }
  strokeNeon('#e4dcff', 3);
  ctx.globalCompositeOperation = 'source-over';
}

function drawWorld() {
  ctx.globalCompositeOperation = 'lighter';
  // Spawn portals
  for (const s of G.spawns) {
    const t = 1 - s.t / s.max, R = lerp(s.r * 3.4 + 20, s.r, easeInOut(t));
    ctx.setLineDash([8, 9]); ctx.lineDashOffset = -Fx.time * 70;
    neonCircle(s.x, s.y, R, s.c, 2, 0.4 + 0.6 * t);
    ctx.setLineDash([]); ctx.lineDashOffset = 0;
    ctx.beginPath(); ctx.moveTo(s.x - R - 8, s.y); ctx.lineTo(s.x - R * 0.5, s.y); ctx.moveTo(s.x + R * 0.5, s.y); ctx.lineTo(s.x + R + 8, s.y);
    ctx.moveTo(s.x, s.y - R - 8); ctx.lineTo(s.x, s.y - R * 0.5); ctx.moveTo(s.x, s.y + R * 0.5); ctx.lineTo(s.x, s.y + R + 8);
    ctx.lineWidth = 1.5; ctx.strokeStyle = rgba(s.c, 0.6 * t); ctx.stroke();
    drawGlow(s.x, s.y, s.r * 2 * t + 4, s.c, t);
  }
  // Pickups
  for (const k of G.pickups) {
    const blink = k.kind !== 'life' && k.t > 11 && !G.vacuum && Math.floor(k.t * 8) % 2 === 0;
    if (blink) continue;
    if (k.kind === 'shard') {
      drawGlow(k.x, k.y, 16, COL.shard, 0.55);
      neonPoly(SH.shard, k.x, k.y, k.spin, 7, COL.shard, 0.4, 1.6, 0.8);
    } else if (k.kind === 'life') {
      // Extra-life heart: bigger, ringed, and it never fades.
      const beat = Math.pow(Math.max(0, Math.sin(k.t * 5)), 6), s = 13 + beat * 3;
      drawGlow(k.x, k.y, 52 + beat * 12, COL.heart, 0.75);
      ctx.setLineDash([6, 8]); ctx.lineDashOffset = -k.t * 30;
      neonCircle(k.x, k.y, 27, '#ffffff', 1.5, 0.55);
      ctx.setLineDash([]); ctx.lineDashOffset = 0;
      heartPath(k.x, k.y, s); ctx.fillStyle = rgba(COL.heart, 0.6); ctx.fill(); strokeNeon(COL.heart, 2.6);
      ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.stroke();
    } else {
      const s = 9 + Math.sin(k.t * 6) * 1.5;
      drawGlow(k.x, k.y, 30, COL.heart, 0.6);
      heartPath(k.x, k.y, s); ctx.fillStyle = rgba(COL.heart, 0.35); ctx.fill(); strokeNeon(COL.heart, 2);
    }
  }
  // Beams
  if (G.beams.length) {
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
    for (const b of G.beams) {
      const ox = b.owner.x, oy = b.owner.y, ex = ox + Math.cos(b.ang) * 2000, ey = oy + Math.sin(b.ang) * 2000;
      ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(ex, ey); ctx.lineCap = 'round';
      if (b.t < b.warn) {
        ctx.setLineDash([18, 14]); ctx.lineDashOffset = -b.t * 200;
        ctx.lineWidth = 2; ctx.strokeStyle = rgba(COL.ebullet, 0.3 + 0.4 * Math.abs(Math.sin(b.t * 24))); ctx.stroke();
        ctx.setLineDash([]); ctx.lineDashOffset = 0;
      } else {
        const ft = b.t - b.warn, g = Math.min(1, ft / 0.12) * Math.min(1, (b.life - ft) / 0.25);
        const w = b.w * g * (1 + 0.08 * Math.sin(ft * 70));
        ctx.lineWidth = w * 2.4; ctx.strokeStyle = rgba(COL.ebullet, 0.16); ctx.stroke();
        ctx.lineWidth = w; ctx.strokeStyle = rgba(COL.ebullet, 0.85); ctx.stroke();
        ctx.lineWidth = w * 0.35; ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.stroke();
      }
    }
    ctx.restore();
    ctx.globalCompositeOperation = 'lighter';
  }
  // Enemies
  for (const e of G.enemies) e.draw();
  // Player bullets
  ctx.lineCap = 'round';
  for (const b of G.bullets) {
    const c = b.crit ? COL.crit : COL.bullet;
    ctx.beginPath(); ctx.moveTo(b.x - b.vx * 0.02, b.y - b.vy * 0.02); ctx.lineTo(b.x, b.y);
    ctx.lineWidth = 7; ctx.strokeStyle = rgba(c, 0.22); ctx.stroke();
    ctx.lineWidth = 3; ctx.strokeStyle = c; ctx.stroke();
    ctx.lineWidth = 1.2; ctx.strokeStyle = '#ffffff'; ctx.stroke();
  }
  // Player
  if (G.player) G.player.draw();
  ctx.globalCompositeOperation = 'lighter';
  // Enemy bullets drawn last so they always read clearly
  for (const b of G.ebullets) drawGlow(b.x, b.y, b.r * 3.2, b.c, 0.85);
  ctx.beginPath();
  for (const b of G.ebullets) { ctx.moveTo(b.x + b.r * 0.55, b.y); ctx.arc(b.x, b.y, b.r * 0.55, 0, TAU); }
  ctx.fillStyle = '#ffffff'; ctx.fill();
  // Novas
  for (const n of G.novas) {
    const a = clamp(1 - n.t / (n.dur + 0.1), 0, 1);
    neonCircle(n.x, n.y, n.r, COL.player, 7 * a + 1, a);
    neonCircle(n.x, n.y, n.r * 0.86, '#ffffff', 2, a * 0.6);
  }
  ctx.globalCompositeOperation = 'source-over';
}

// Magnify what is drawn next around a fixed point (used for menus and the HUD on small touch screens).
function zoomAt(px, py, z) { if (z !== 1) { ctx.translate(px, py); ctx.scale(z, z); ctx.translate(-px, -py); } }

// ======================= HUD =======================
function drawHUD(alpha = 1) {
  const p = G.player;
  ctx.globalAlpha = alpha;
  const z = Pad.zoom;
  // Score
  ctx.save(); zoomAt(0, 0, z);
  text('SCORE', 36, 40, FONT(13, 600), COL.dim, 'left', 'alphabetic', 3);
  text(fmt(G.shownScore), 36, 80, FONT(38, 700), COL.text);
  text(`BEST ${fmt(Math.max(G.best, G.score))}`, 36, 104, FONT(14, 500), COL.dim, 'left', 'alphabetic', 1);
  ctx.restore();

  // Wave / boss bar
  ctx.save(); zoomAt(W / 2, 0, z);
  if (G.boss && !G.boss.dead) {
    const b = G.boss, bw = 640, bx = W / 2 - bw / 2, by = 54, pct = clamp(b.hp / b.maxHp, 0, 1);
    text(b.d.name, W / 2, 42, DISPLAY(16), '#ffd6f0', 'center', 'alphabetic', 4);
    ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fillRect(bx, by, bw, 10);
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = b.color; ctx.fillRect(bx, by, bw * pct, 10);
    drawGlow(bx + bw * pct, by + 5, 24, b.color, 0.8);
    ctx.globalCompositeOperation = 'source-over';
    if (b.type === 'heart') { ctx.fillStyle = 'rgba(5,3,12,0.9)'; ctx.fillRect(bx + bw * 0.33 - 1, by, 2, 10); ctx.fillRect(bx + bw * 0.66 - 1, by, 2, 10); }
    ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 1; ctx.strokeRect(bx - 0.5, by - 0.5, bw + 1, 11);
  } else if (G.def) {
    text(`WAVE ${G.wave} / ${FINAL_WAVE}`, W / 2, 42, FONT(16, 700), COL.text, 'center', 'alphabetic', 4);
    const bw = 300, bx = W / 2 - bw / 2, pct = G.def.boss ? 0 : clamp(G.killedMain / G.total, 0, 1);
    ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fillRect(bx, 54, bw, 4);
    ctx.fillStyle = COL.arena; ctx.fillRect(bx, 54, bw * pct, 4);
    text(G.def.name.toUpperCase(), W / 2, 78, FONT(12, 500), COL.dim, 'center', 'alphabetic', 3);
  }
  ctx.restore();

  // Combo (kept clear of the pause button on touch screens)
  const pz = Pad.layout().pause, rx = Input.touch ? Math.min(W - 36, pz.x - pz.r - 20) : W - 36;
  ctx.save(); zoomAt(rx, 0, z);
  if (G.combo > 1) {
    const m = G.mult(), c = m >= 5 ? COL.atk : m >= 3 ? COL.util : COL.player;
    const pop = 1 + Math.max(0, G.comboT - 2.4) * 1.2;
    ctx.save(); ctx.translate(rx, 76); ctx.scale(pop, pop);
    text(`x${m.toFixed(1)}`, 0, 0, FONT(38, 700), c, 'right');
    ctx.restore();
    text(`${G.combo} CHAIN`, rx, 40, FONT(13, 600), COL.dim, 'right', 'alphabetic', 3);
    ctx.fillStyle = 'rgba(255,255,255,0.1)'; ctx.fillRect(rx - 120, 92, 120, 3);
    ctx.fillStyle = c; ctx.fillRect(rx - 120 * clamp(G.comboT / 2.6, 0, 1), 92, 120 * clamp(G.comboT / 2.6, 0, 1), 3);
  }

  ctx.restore();
  if (!p) { ctx.globalAlpha = 1; return; }
  // Lives
  ctx.save(); zoomAt(0, H, z);
  text('LIVES', 36, H - 66, FONT(12, 600), COL.dim, 'left', 'alphabetic', 3);
  for (let i = 0; i < p.maxHp; i++) {
    const x = 50 + i * 34, y = H - 38, full = i < p.hp;
    const low = p.hp <= 1 && full && Math.sin(Fx.time * 10) > 0;
    heartPath(x, y, 11.5);
    if (full) { ctx.fillStyle = low ? '#ffffff' : rgba(COL.heart, 0.9); ctx.fill(); }
    ctx.lineWidth = 2; ctx.strokeStyle = full ? COL.heart : 'rgba(141,132,184,0.45)'; ctx.stroke();
  }
  // Dash (on touch screens the DASH button shows this instead)
  if (!Input.touch) {
  const dx = 50 + p.maxHp * 34 + 24, dReady = p.dashCD <= 0, dPct = dReady ? 1 : 1 - p.dashCD / p.stats.dashCD;
  text('DASH', dx, H - 66, FONT(12, 600), COL.dim, 'left', 'alphabetic', 3);
  ctx.fillStyle = 'rgba(255,255,255,0.1)'; ctx.fillRect(dx, H - 42, 70, 6);
  ctx.fillStyle = dReady ? COL.player : rgba(COL.player, 0.5); ctx.fillRect(dx, H - 42, 70 * dPct, 6);
  }
  ctx.restore();

  // Nova meter
  ctx.save(); zoomAt(W / 2, H, z);
  const nw = 380, nx = W / 2 - nw / 2, ny = H - 40, ready = p.nova >= 100;
  text(ready ? (Input.touch ? 'NOVA READY' : 'NOVA READY  ·  PRESS E') : 'NOVA', W / 2, ny - 14, FONT(13, 700), ready ? COL.player : COL.dim, 'center', 'alphabetic', 4);
  ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fillRect(nx, ny, nw, 8);
  ctx.globalCompositeOperation = 'lighter';
  const ng = ctx.createLinearGradient(nx, 0, nx + nw, 0);
  ng.addColorStop(0, '#3fa9ff'); ng.addColorStop(0.5, '#b46bff'); ng.addColorStop(1, '#ff4fd8');
  ctx.fillStyle = ng; ctx.fillRect(nx, ny, nw * p.nova / 100, 8);
  if (ready) drawGlow(W / 2, ny + 4, 200 + Math.sin(Fx.time * 6) * 20, '#b46bff', 0.35);
  ctx.globalCompositeOperation = 'source-over';

  ctx.restore();
  if (G.autoFire && !Input.touch) text('AUTO-FIRE', W - 36, H - 34, FONT(13, 700), COL.util, 'right', 'alphabetic', 3);
  ctx.globalAlpha = 1;
}

function drawBanner() {
  const b = G.banner;
  if (!b) return;
  const tin = clamp(b.t / 0.3, 0, 1), tout = clamp((b.dur - b.t) / 0.4, 0, 1), a = Math.min(tin, tout);
  const y = H * 0.36, col = b.boss ? '#ff4f7a' : b.clear ? COL.def : COL.text;
  if (b.boss) {
    ctx.save(); ctx.globalAlpha = a * 0.85;
    ctx.beginPath(); ctx.rect(0, y - 70, W, 140); ctx.clip();
    ctx.fillStyle = 'rgba(40,0,16,0.55)'; ctx.fillRect(0, y - 70, W, 140);
    ctx.fillStyle = 'rgba(255,60,110,0.22)';
    const off = (Fx.time * 80) % 60;
    for (let x = -120 + off; x < W + 120; x += 60) {
      for (const yy of [y - 70, y + 58]) { ctx.beginPath(); ctx.moveTo(x, yy); ctx.lineTo(x + 30, yy); ctx.lineTo(x + 42, yy + 12); ctx.lineTo(x + 12, yy + 12); ctx.closePath(); ctx.fill(); }
    }
    ctx.restore();
  }
  const sc = 1 + (1 - easeOutCubic(tin)) * 0.35;
  ctx.save(); ctx.translate(W / 2, y - 8); ctx.scale(sc, sc);
  chroma(b.title, 0, 0, DISPLAY(60), col, 3 + (1 - tin) * 14, a);
  ctx.restore();
  const lw = 260 * easeOutCubic(tin);
  ctx.globalAlpha = a; ctx.fillStyle = col;
  ctx.fillRect(W / 2 - 330 - lw, y + 40, lw, 2); ctx.fillRect(W / 2 + 330, y + 40, lw, 2);
  ctx.globalAlpha = 1;
  text(b.sub, W / 2, y + 46, FONT(18, 600), rgba(col === COL.text ? '#c9c0f0' : col, a), 'center', 'middle', 6);
}

function drawTouchControls() {
  if (!Input.touch || G.state !== 'play' || !G.player) return;
  const p = G.player, L = Pad.layout(), k = Pad.k, R = Pad.stickR;
  ctx.globalCompositeOperation = 'lighter';
  // Sticks: a ring where the thumb landed and a glowing nub that follows it.
  for (const [st, col] of [[Input.stick, COL.player], [Input.aimStick, COL.atk]]) {
    if (st.id === null) continue;
    neonCircle(st.ox, st.oy, R, '#ffffff', 2, 0.32);
    const dx = st.x - st.ox, dy = st.y - st.oy, m = Math.hypot(dx, dy), q = m > R ? R / m : 1;
    drawGlow(st.ox + dx * q, st.oy + dy * q, R * 0.62, col, 0.75);
  }
  // A faint ring shows where the left thumb goes until it is down.
  if (Input.stick.id === null) {
    neonCircle(L.move.x, L.move.y, R * 0.8, '#ffffff', 1.5, 0.14);
    text('MOVE', L.move.x, L.move.y, FONT(Math.round(14 * k), 700), 'rgba(236,230,255,0.3)', 'center', 'middle', 3);
  }
  // First wave only: a reminder that the right thumb can aim.
  if (G.wave === 1 && Input.aimStick.id === null) {
    const ax = L.dash.x - 110 * k, ay = L.dash.y - 250 * k;
    neonCircle(ax, ay, R * 0.8, '#ffffff', 1.5, 0.14);
    text('AIM', ax, ay, FONT(Math.round(14 * k), 700), 'rgba(236,230,255,0.3)', 'center', 'middle', 3);
  }
  // DASH: the ring refills while it recharges.
  const d = L.dash, dReady = p.dashCD <= 0;
  neonCircle(d.x, d.y, d.r, COL.player, 2, dReady ? 0.85 : 0.3);
  if (!dReady) {
    ctx.strokeStyle = rgba(COL.player, 0.7); ctx.lineWidth = 4 * k;
    ctx.beginPath(); ctx.arc(d.x, d.y, d.r - 8 * k, -Math.PI / 2, -Math.PI / 2 + (1 - p.dashCD / p.stats.dashCD) * TAU); ctx.stroke();
  }
  text('DASH', d.x, d.y, FONT(Math.round(18 * k), 700), rgba(COL.player, dReady ? 0.95 : 0.4), 'center', 'middle', 3);
  // NOVA: the ring fills with the charge and glows when ready.
  const n = L.nova, nr = p.nova >= 100;
  neonCircle(n.x, n.y, n.r, '#b46bff', 2, nr ? 0.95 : 0.3);
  if (nr) drawGlow(n.x, n.y, n.r * 1.7, '#b46bff', 0.3 + 0.15 * Math.sin(Fx.time * 6));
  else if (p.nova > 0) {
    ctx.strokeStyle = rgba('#b46bff', 0.75); ctx.lineWidth = 4 * k;
    ctx.beginPath(); ctx.arc(n.x, n.y, n.r - 8 * k, -Math.PI / 2, -Math.PI / 2 + (p.nova / 100) * TAU); ctx.stroke();
  }
  text('NOVA', n.x, n.y, FONT(Math.round(15 * k), 700), rgba('#d9b8ff', nr ? 1 : 0.4), 'center', 'middle', 2);
  // Pause
  const z = L.pause, bw = z.r * 0.2, bh = z.r * 0.76;
  neonCircle(z.x, z.y, z.r, '#ffffff', 1.5, 0.5);
  ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fillRect(z.x - bw * 1.5, z.y - bh / 2, bw, bh); ctx.fillRect(z.x + bw * 0.5, z.y - bh / 2, bw, bh);
  ctx.globalCompositeOperation = 'source-over';
}

function drawReticle() {
  if (Input.touch) return;
  const x = Input.mx, y = Input.my, firing = G.state === 'play' && G.player && G.player.firing;
  const r = firing ? 9 : 12, a = Fx.time * 1.5;
  ctx.globalCompositeOperation = 'lighter';
  neonCircle(x, y, r, COL.player, 1.6, 0.9);
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const t = a + i * Math.PI / 2;
    ctx.moveTo(x + Math.cos(t) * (r + 4), y + Math.sin(t) * (r + 4)); ctx.lineTo(x + Math.cos(t) * (r + 10), y + Math.sin(t) * (r + 10));
  }
  ctx.lineWidth = 2; ctx.strokeStyle = COL.player; ctx.stroke();
  ctx.fillStyle = '#ffffff'; ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
  ctx.globalCompositeOperation = 'source-over';
}

// ======================= UPGRADE CARDS =======================
function drawIcon(id, x, y, s, col) {
  ctx.beginPath();
  switch (id) {
    case 'rapid': for (let i = -1; i <= 1; i++) { ctx.moveTo(x + i * s * 0.5 - s * 0.25, y - s * 0.5); ctx.lineTo(x + i * s * 0.5 + s * 0.2, y); ctx.lineTo(x + i * s * 0.5 - s * 0.25, y + s * 0.5); } break;
    case 'twin': for (let i = -1; i <= 1; i++) { ctx.moveTo(x, y + s * 0.7); ctx.lineTo(x + i * s * 0.6, y - s * 0.7); } break;
    case 'heavy': ctx.arc(x, y, s * 0.35, 0, TAU); ctx.moveTo(x + s * 0.7, y); ctx.arc(x, y, s * 0.7, 0, TAU); break;
    case 'rail': ctx.moveTo(x - s * 0.8, y); ctx.lineTo(x + s * 0.8, y); ctx.lineTo(x + s * 0.4, y - s * 0.35); ctx.moveTo(x + s * 0.8, y); ctx.lineTo(x + s * 0.4, y + s * 0.35);
      ctx.moveTo(x - s * 0.8, y - s * 0.4); ctx.lineTo(x - s * 0.2, y - s * 0.4); ctx.moveTo(x - s * 0.8, y + s * 0.4); ctx.lineTo(x - s * 0.2, y + s * 0.4); break;
    case 'pierce': ctx.rect(x - s * 0.25, y - s * 0.5, s * 0.5, s); ctx.moveTo(x - s * 0.9, y); ctx.lineTo(x + s * 0.9, y); ctx.lineTo(x + s * 0.6, y - s * 0.25); ctx.moveTo(x + s * 0.9, y); ctx.lineTo(x + s * 0.6, y + s * 0.25); break;
    case 'bounce': ctx.moveTo(x + s * 0.7, y - s * 0.8); ctx.lineTo(x + s * 0.7, y + s * 0.8); ctx.moveTo(x - s * 0.8, y - s * 0.5); ctx.lineTo(x + s * 0.6, y); ctx.lineTo(x - s * 0.8, y + s * 0.5); break;
    case 'crit': ctx.arc(x, y, s * 0.55, 0, TAU); for (const [a, b] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) { ctx.moveTo(x + a * s * 0.3, y + b * s * 0.3); ctx.lineTo(x + a * s * 0.85, y + b * s * 0.85); } break;
    case 'homing': ctx.arc(x - s * 0.1, y + s * 0.2, s * 0.6, Math.PI, Math.PI * 1.85); { const ex = x - s * 0.1 + Math.cos(Math.PI * 1.85) * s * 0.6, ey = y + s * 0.2 + Math.sin(Math.PI * 1.85) * s * 0.6; ctx.moveTo(ex, ey); ctx.lineTo(ex - s * 0.35, ey - s * 0.05); ctx.moveTo(ex, ey); ctx.lineTo(ex - s * 0.05, ey + s * 0.35); } break;
    case 'orbital': ctx.arc(x, y, s * 0.7, 0, TAU); ctx.moveTo(x + s * 0.18, y); ctx.arc(x, y, s * 0.18, 0, TAU); ctx.moveTo(x + s * 0.7 + s * 0.2, y - s * 0.3); ctx.lineTo(x + s * 0.7, y - s * 0.5); ctx.lineTo(x + s * 0.5, y - s * 0.3); ctx.lineTo(x + s * 0.7, y - s * 0.1); ctx.closePath(); break;
    case 'hull': for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; ctx[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * s * 0.75, y + Math.sin(a) * s * 0.75); } ctx.closePath(); ctx.moveTo(x - s * 0.3, y); ctx.lineTo(x + s * 0.3, y); ctx.moveTo(x, y - s * 0.3); ctx.lineTo(x, y + s * 0.3); break;
    case 'repair': ctx.moveTo(x - s * 0.7, y); ctx.lineTo(x + s * 0.7, y); ctx.moveTo(x, y - s * 0.7); ctx.lineTo(x, y + s * 0.7); break;
    case 'phase': for (let i = 0; i < 3; i++) { const ox = x - s * 0.5 + i * s * 0.45; ctx.moveTo(ox + s * 0.35, y); ctx.lineTo(ox - s * 0.2, y - s * 0.35); ctx.lineTo(ox - s * 0.2, y + s * 0.35); ctx.closePath(); } break;
    case 'thrust': for (let i = 0; i < 2; i++) { const oy = y - s * 0.2 + i * s * 0.5; ctx.moveTo(x - s * 0.6, oy + s * 0.25); ctx.lineTo(x, oy - s * 0.3); ctx.lineTo(x + s * 0.6, oy + s * 0.25); } break;
    case 'magnet': for (let i = 1; i <= 3; i++) { ctx.moveTo(x + s * 0.28 * i, y); ctx.arc(x, y, s * 0.28 * i, 0, TAU); } break;
    case 'nova': for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, r0 = s * 0.3, r1 = i % 2 ? s * 0.6 : s * 0.9; ctx.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0); ctx.lineTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1); } break;
  }
  strokeNeon(col, 3);
  ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.stroke();
}

const CAT_LABEL = { atk: 'OFFENSE', def: 'DEFENSE', util: 'UTILITY' };
function drawCard(c) {
  const u = c.u, lvl = G.levels[u.id] || 0;
  // Cards you cannot pay for go grey until the purchase is made.
  const can = G.chosen >= 0 || G.canAfford(u), col = can ? COL[u.cat] : '#6f688f';
  const tin = clamp((G.stateT - 0.1 - c.i * 0.09) / 0.45, 0, 1);
  if (tin <= 0) return;
  let a = Math.min(1, tin * 1.5) * (can ? 1 : 0.6), off = (1 - easeOutBack(tin)) * 90 - c.hover * (can ? 14 : 4), sc = 1;
  const shakeX = Math.sin(c.deny * 34) * c.deny * 9;
  if (G.chosen >= 0) {
    const t = clamp(G.chosenT / 0.5, 0, 1);
    if (G.chosen === c.i) { sc = 1 + 0.06 * Math.sin(t * Math.PI); a *= 1 - clamp((G.chosenT - 0.45) / 0.3, 0, 1); }
    else { a *= 1 - t; off += t * 40; }
  }
  if (a <= 0) return;
  const cx = c.x + c.w / 2 + shakeX, cy = c.y + c.h / 2 + off;
  ctx.save(); ctx.globalAlpha = a; ctx.translate(cx, cy); ctx.scale(sc, sc); ctx.translate(-c.w / 2, -c.h / 2);
  const glow = can ? Math.max(c.hover, G.chosen === c.i ? 1 : 0) : 0;
  if (glow > 0.01) { ctx.globalCompositeOperation = 'lighter'; drawGlow(c.w / 2, c.h / 2, 260, col, 0.25 * glow * a); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = a; }
  rr(0, 0, c.w, c.h, 16);
  const bg = ctx.createLinearGradient(0, 0, 0, c.h);
  bg.addColorStop(0, 'rgba(26,16,56,0.96)'); bg.addColorStop(1, 'rgba(10,6,24,0.96)');
  ctx.fillStyle = bg; ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = rgba(col, 0.35 + 0.65 * glow); ctx.stroke();
  ctx.fillStyle = col; ctx.fillRect(24, 0, 60, 3);
  text(CAT_LABEL[u.cat], 24, 38, FONT(12, 700), col, 'left', 'alphabetic', 4);
  rr(c.w - 50, 18, 28, 28, 6); ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(236,230,255,0.4)'; ctx.stroke();
  text(String(c.i + 1), c.w - 36, 33, FONT(15, 700), COL.text, 'center', 'middle');
  ctx.globalCompositeOperation = 'lighter';
  drawGlow(c.w / 2, 130, 80, col, 0.35 + 0.3 * glow);
  neonCircle(c.w / 2, 130, 54, col, 2, 0.8);
  ctx.save(); ctx.translate(c.w / 2, 130); ctx.rotate(Math.sin(Fx.time * 2 + c.i) * 0.06 * glow); drawIcon(u.id, 0, 0, 30, col); ctx.restore();
  ctx.globalCompositeOperation = 'source-over';
  text(u.name, c.w / 2, 236, FONT(26, 700), COL.text, 'center', 'middle');
  ctx.font = FONT(17, 500);
  wrapText(u.desc, c.w - 52).forEach((ln, i) => text(ln, c.w / 2, 276 + i * 24, FONT(17, 500), '#bfb6e6', 'center', 'middle'));
  if (u.max < 99) {
    const n = u.max, gap = 18, x0 = c.w / 2 - ((n - 1) * gap) / 2;
    for (let i = 0; i < n; i++) {
      polyPath(SH.diamond, x0 + i * gap, c.h - 78, 0, 6);
      if (i < lvl) { ctx.fillStyle = col; ctx.fill(); }
      else if (i === lvl) { ctx.fillStyle = rgba(col, 0.4 + 0.4 * Math.sin(Fx.time * 6)); ctx.fill(); }
      ctx.lineWidth = 1.2; ctx.strokeStyle = rgba(col, 0.7); ctx.stroke();
    }
    text(lvl === 0 ? 'NEW' : `LEVEL ${lvl} → ${lvl + 1}`, c.w / 2, c.h - 100, FONT(12, 600), COL.dim, 'center', 'middle', 3);
  } else text('INSTANT', c.w / 2, c.h - 84, FONT(12, 600), COL.dim, 'center', 'middle', 3);
  // Price, paid in lives
  const hc = can ? COL.heart : '#ff5a6e', py = c.h - 30;
  ctx.fillStyle = rgba(hc, can ? 0.1 : 0.14); ctx.fillRect(1, c.h - 56, c.w - 2, 1.5);
  if (can) {
    const label = 'COST', gapH = 30;
    ctx.font = FONT(13, 700); spacing(3);
    const lw = ctx.measureText(label).width; spacing(0);
    const total = lw + 14 + u.cost * gapH - 6, x0 = c.w / 2 - total / 2;
    text(label, x0, py + 1, FONT(13, 700), COL.dim, 'left', 'middle', 3);
    for (let i = 0; i < u.cost; i++) {
      const hx = x0 + lw + 14 + 12 + i * gapH;
      heartPath(hx, py, 10); ctx.fillStyle = rgba(hc, 0.9); ctx.fill();
      ctx.lineWidth = 1.5; ctx.strokeStyle = '#ffd9e6'; ctx.stroke();
    }
  } else {
    text(`NEEDS ${u.cost + 1} LIVES`, c.w / 2, py + 1, FONT(13, 700), hc, 'center', 'middle', 3);
  }
  ctx.restore();
}

function drawUpgrade() {
  const t = clamp(G.stateT / 0.4, 0, 1);
  ctx.fillStyle = `rgba(5,3,12,${0.62 * t})`; ctx.fillRect(-W, -H, W * 3, H * 3);
  const a = G.chosen >= 0 ? 1 - clamp(G.chosenT / 0.5, 0, 1) : t;
  ctx.globalAlpha = a;
  chroma('CHOOSE AN AUGMENT', W / 2, 108, DISPLAY(34), COL.text, 2, a);
  const next = WAVES[G.wave];
  text(`WAVE ${G.wave} CLEARED  ·  NEXT: ${next ? next.name.toUpperCase() : ''}`, W / 2, 152, FONT(16, 600), COL.dim, 'center', 'middle', 4);
  // Your wallet: augments are bought with lives.
  const p = G.player, gapH = 30;
  ctx.font = FONT(14, 700); spacing(3);
  const lw = ctx.measureText('YOUR LIVES').width; spacing(0);
  const x0 = W / 2 - (lw + 16 + p.hp * gapH - 6) / 2;
  text('YOUR LIVES', x0, 195, FONT(14, 700), COL.text, 'left', 'middle', 3);
  for (let i = 0; i < p.hp; i++) {
    heartPath(x0 + lw + 16 + 12 + i * gapH, 194, 10.5);
    ctx.fillStyle = rgba(COL.heart, 0.9); ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = '#ffd9e6'; ctx.stroke();
  }
  ctx.globalAlpha = 1;
  for (const c of G.cards) drawCard(c);
  // Skip button
  const b = SKIP_BTN, h = G.skipHover || 0, sa = a * clamp((G.stateT - 0.45) / 0.3, 0, 1);
  ctx.globalAlpha = sa;
  rr(b.x, b.y, b.w, b.h, 10);
  ctx.fillStyle = `rgba(123,92,255,${0.1 + 0.16 * h})`; ctx.fill();
  ctx.lineWidth = 1.5; ctx.strokeStyle = `rgba(200,190,255,${0.4 + 0.6 * h})`; ctx.stroke();
  text(Input.touch ? 'SKIP  ·  KEEP YOUR LIVES' : 'SKIP  ·  KEEP YOUR LIVES  [4]', W / 2, b.y + b.h / 2 + 1, FONT(15, 700), COL.text, 'center', 'middle', 3);
  ctx.globalAlpha = a;
  const hint = Input.touch ? 'Tap a card to buy it with lives. Your last life can never be spent.'
    : 'Click a card or press 1, 2 or 3 to buy it with lives. Your last life can never be spent.';
  text(hint, W / 2, 776, FONT(15, 500), COL.dim, 'center', 'middle', 1);
  ctx.globalAlpha = 1;
}

// ======================= SCREENS =======================
function drawPrism(cx, cy, t) {
  const s = 118, rot = Math.sin(t * 0.6) * 0.05;
  const pts = [0, 1, 2].map(i => { const a = -Math.PI / 2 + rot + (i / 3) * TAU; return [cx + Math.cos(a) * s, cy + Math.sin(a) * s]; });
  const inX = lerp(pts[0][0], pts[2][0], 0.55), inY = lerp(pts[0][1], pts[2][1], 0.55);
  const outX = lerp(pts[0][0], pts[1][0], 0.55), outY = lerp(pts[0][1], pts[1][1], 0.55);
  ctx.globalCompositeOperation = 'lighter';
  ctx.beginPath(); ctx.moveTo(cx - 700, cy + 150); ctx.lineTo(inX, inY);
  ctx.lineWidth = 9; ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.stroke();
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(inX, inY); ctx.lineTo(outX, outY); ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.stroke();
  const rays = ['#ff3b5c', '#ff8a3d', '#ffd23f', '#4dff9a', '#3fa9ff', '#b46bff'];
  rays.forEach((c, i) => {
    const a = -0.12 + i * 0.075 + Math.sin(t * 1.3 + i) * 0.006, L = 760;
    ctx.beginPath(); ctx.moveTo(outX, outY); ctx.lineTo(outX + Math.cos(a) * L, outY + Math.sin(a) * L);
    ctx.lineWidth = 8; ctx.strokeStyle = rgba(c, 0.14); ctx.stroke();
    ctx.lineWidth = 2.5; ctx.strokeStyle = rgba(c, 0.75 + 0.25 * Math.sin(t * 3 + i)); ctx.stroke();
  });
  ctx.beginPath(); ctx.moveTo(...pts[0]); ctx.lineTo(...pts[1]); ctx.lineTo(...pts[2]); ctx.closePath();
  ctx.fillStyle = 'rgba(160,140,255,0.08)'; ctx.fill();
  strokeNeon('#e4dcff', 3);
  drawGlow(outX, outY, 40, '#ffffff', 0.7);
  ctx.globalCompositeOperation = 'source-over';
}

function keyChip(k, label, x, y) {
  ctx.font = FONT(14, 700);
  const kw = Math.max(34, ctx.measureText(k).width + 20);
  rr(x, y - 15, kw, 30, 6); ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(200,190,255,0.5)'; ctx.stroke();
  ctx.fillStyle = 'rgba(123,92,255,0.12)'; ctx.fill();
  text(k, x + kw / 2, y + 1, FONT(14, 700), COL.text, 'center', 'middle', 1);
  text(label, x + kw + 12, y + 1, FONT(16, 500), '#bfb6e6', 'left', 'middle');
}

function drawTitle() {
  const t = Fx.time, a = clamp(G.stateT / 0.6, 0, 1);
  ctx.globalAlpha = a;
  drawPrism(W / 2, 220, t);
  ctx.globalAlpha = a;
  ctx.font = DISPLAY(88);
  const tw = ctx.measureText('PRISM RIFT').width, fs = tw > 1300 ? 88 * 1300 / tw : 88;
  chroma('PRISM RIFT', W / 2, 425, DISPLAY(fs), '#f4f0ff', 3 + Math.sin(t * 2) * 1.5, a);
  text('Ten waves stand between you and the Rift Heart. Shatter it to seal the rift.', W / 2, 492, FONT(20, 500), '#c9c0f0', 'center', 'middle', 0.5);
  if (Input.touch) {
    text('Left thumb moves  ·  Right thumb aims, or rest it and your ship targets for you', W / 2, 574, FONT(22, 500), '#bfb6e6', 'center', 'middle');
    text('DASH slips through danger  ·  Prism shards charge the NOVA blast', W / 2, 618, FONT(22, 500), '#bfb6e6', 'center', 'middle');
  } else {
    const cols = [[['WASD', 'Move'], ['MOUSE', 'Aim']], [['CLICK', 'Fire'], ['SPACE', 'Dash']], [['E', 'Nova blast'], ['F', 'Auto-fire']], [['ESC', 'Pause'], ['M', 'Mute']]];
    cols.forEach((col, i) => col.forEach(([k, l], j) => keyChip(k, l, 470 + i * 180, 572 + j * 46)));
  }
  const pulse = 0.55 + 0.45 * Math.sin(t * 4);
  text(Input.touch ? 'TAP TO LAUNCH' : 'CLICK OR PRESS ENTER TO LAUNCH', W / 2, 726, FONT(22, 700), rgba(COL.player, pulse), 'center', 'middle', 6);
  if (G.best > 0) text(`BEST ${fmt(G.best)}`, W / 2, 772, FONT(15, 600), COL.dim, 'center', 'middle', 4);
  drawButton(titleSetBtn(), Input.touch ? 'SETTINGS' : 'SETTINGS  [S]');
  text(AudioSys.muted ? 'SOUND OFF' : 'SOUND ON', W - 36, H - 30, FONT(12, 600), COL.dim, 'right', 'middle', 3);
  ctx.globalAlpha = 1;
}

function statBlock(label, value, x, y, col = COL.text) {
  text(label, x, y, FONT(13, 600), COL.dim, 'center', 'middle', 4);
  text(value, x, y + 38, FONT(34, 700), col, 'center', 'middle');
}

function drawEnd(won) {
  const t = G.stateT, a = clamp(t / 0.6, 0, 1), rise = (1 - easeOutCubic(a)) * 30;
  ctx.fillStyle = `rgba(5,3,12,${0.66 * a})`; ctx.fillRect(-W, -H, W * 3, H * 3);
  ctx.globalAlpha = a;
  if (won) drawPrism(W / 2, 150, Fx.time);
  ctx.globalAlpha = a;
  chroma(won ? 'RIFT SEALED' : 'SIGNAL LOST', W / 2, 300 + rise, DISPLAY(70), won ? '#fff6d8' : '#ff8fb0', 3 + Math.sin(Fx.time * 3) * 1.5, a);
  const sub = won ? 'The Rift Heart is shattered and the light holds. Well flown, pilot.'
    : `Your prism went dark on wave ${G.wave}, ${G.def ? G.def.name : ''}.`;
  text(sub, W / 2, 362 + rise, FONT(20, 500), '#c9c0f0', 'center', 'middle');
  const stats = [['SCORE', fmt(G.score), COL.text], ['WAVE', `${G.wave} / ${FINAL_WAVE}`, COL.text], ['KILLS', fmt(G.kills), COL.text], ['BEST CHAIN', String(G.maxCombo), COL.util], ['TIME', fmtTime(G.time), COL.text]];
  stats.forEach(([l, v, c], i) => statBlock(l, v, W / 2 + (i - 2) * 220, 450 + rise, c));
  if (G.newBest) {
    const p = 0.7 + 0.3 * Math.sin(Fx.time * 5);
    rr(W / 2 - 90, 548 + rise, 180, 36, 18); ctx.fillStyle = rgba(COL.util, 0.15 * p); ctx.fill();
    ctx.lineWidth = 1.5; ctx.strokeStyle = rgba(COL.util, p); ctx.stroke();
    text('NEW BEST', W / 2, 567 + rise, FONT(15, 700), COL.util, 'center', 'middle', 5);
  } else text(`BEST ${fmt(G.best)}`, W / 2, 567 + rise, FONT(15, 600), COL.dim, 'center', 'middle', 4);
  if (t > 1.2) {
    const pulse = 0.55 + 0.45 * Math.sin(Fx.time * 4);
    text(Input.touch ? 'TAP TO FLY AGAIN' : 'CLICK OR PRESS ENTER TO FLY AGAIN', W / 2, 676, FONT(22, 700), rgba(COL.player, pulse), 'center', 'middle', 6);
    if (!Input.touch) text('ESC  ·  TITLE SCREEN', W / 2, 718, FONT(13, 600), COL.dim, 'center', 'middle', 4);
    else drawButton(END_MENU_BTN, 'MAIN MENU');
  }
  ctx.globalAlpha = 1;
}

// A menu button drawn on the canvas; lights up under the mouse.
function drawButton(b, label, lit = false) {
  const over = lit || (!Input.touch && inRect({ x: Input.mx, y: Input.my }, b));
  rr(b.x, b.y, b.w, b.h, 10);
  ctx.fillStyle = `rgba(123,92,255,${over ? 0.26 : 0.1})`; ctx.fill();
  ctx.lineWidth = over ? 2 : 1.5; ctx.strokeStyle = over ? COL.player : 'rgba(200,190,255,0.4)'; ctx.stroke();
  text(label, b.x + b.w / 2, b.y + b.h / 2 + 1, FONT(b.h > 50 ? 20 : 15, 700), COL.text, 'center', 'middle', 3);
}

function drawSettings() {
  const a = clamp(G.stateT / 0.25, 0, 1), L = SET, items = SETTINGS_ITEMS, inGame = G.settingsFrom === 'paused';
  ctx.fillStyle = `rgba(5,3,12,${(inGame ? 0.8 : 0.5) * a})`; ctx.fillRect(-W, -H, W * 3, H * 3);
  ctx.globalAlpha = a;
  chroma('SETTINGS', W / 2, 128, DISPLAY(46), COL.text, 2.5, a);
  ctx.fillStyle = rgba(COL.arena, 0.8); ctx.fillRect(W / 2 - 60, 176, 120, 2);
  items.forEach((it, i) => {
    const y = L.y0 + i * L.rh, h = L.rh - 8, cy = y + h / 2, sel = G.setSel === i, v = G.settingValue(it);
    rr(L.x, y, L.w, h, 10);
    ctx.fillStyle = sel ? 'rgba(123,92,255,0.2)' : 'rgba(20,12,44,0.6)'; ctx.fill();
    ctx.lineWidth = sel ? 2 : 1; ctx.strokeStyle = sel ? COL.player : 'rgba(200,190,255,0.16)'; ctx.stroke();
    if (sel) { ctx.fillStyle = COL.player; ctx.fillRect(L.x, y + 12, 3, h - 24); }
    text(it.label, L.x + 30, cy + 1, FONT(20, 600), sel ? COL.text : '#c9c0f0', 'left', 'middle', 1);
    if (it.type === 'slider') {
      ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect(L.barX, cy - 4, L.barW, 8);
      const g = ctx.createLinearGradient(L.barX, 0, L.barX + L.barW, 0);
      g.addColorStop(0, '#3fa9ff'); g.addColorStop(1, '#b46bff');
      ctx.fillStyle = g; ctx.fillRect(L.barX, cy - 4, L.barW * v, 8);
      ctx.beginPath(); ctx.arc(L.barX + L.barW * v, cy, sel ? 10 : 8, 0, TAU);
      ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = COL.player; ctx.stroke();
      text(v > 0 ? `${Math.round(v * 100)}%` : 'OFF', L.x + L.w - 28, cy + 1, FONT(17, 700), v > 0 ? COL.text : COL.dim, 'right', 'middle', 1);
    } else {
      const label = it.id === 'fullscreen' && !Fullscreen.supported ? 'N/A' : it.type === 'toggle' ? (v ? 'ON' : 'OFF') : (it.options.find(o => o[0] === v) || it.options[0])[1];
      const off = v === false || v === 0;
      text(label, L.ctrlX, cy + 1, FONT(19, 700), off ? COL.dim : COL.def, 'center', 'middle', 3);
      ctx.fillStyle = sel ? COL.player : 'rgba(200,190,255,0.45)';
      for (const s of [-1, 1]) {
        const ax = L.ctrlX + s * 92;
        ctx.beginPath(); ctx.moveTo(ax + s * 7, cy); ctx.lineTo(ax - s * 4, cy - 8); ctx.lineTo(ax - s * 4, cy + 8); ctx.closePath(); ctx.fill();
      }
    }
  });
  drawButton(SET_BACK, Input.touch ? 'BACK' : 'BACK  [ESC]', G.setSel === items.length);
  const cur = items[G.setSel];
  if (cur) {
    const noFs = cur.id === 'fullscreen' && !Fullscreen.supported;
    const d = noFs ? 'Not available in this browser. Add this page to your Home Screen to play without the browser bars.' : (Input.touch && cur.tdesc) || cur.desc;
    text(d, W / 2, SET_BACK.y + 86, FONT(16, 500), '#c9c0f0', 'center', 'middle', 0.5);
  }
  if (!Input.touch) text('W / S  select   ·   A / D  change   ·   or use the mouse', W / 2, SET_BACK.y + 122, FONT(13, 600), COL.dim, 'center', 'middle', 3);
  ctx.globalAlpha = 1;
}

function drawPause() {
  ctx.fillStyle = 'rgba(5,3,12,0.7)'; ctx.fillRect(-W, -H, W * 3, H * 3);
  chroma('PAUSED', W / 2, H / 2 - 60, DISPLAY(64), COL.text, 2.5);
  if (Input.touch) PAUSE_TOUCH.forEach(b => drawButton(b, b.label));
  else {
    text('ESC to resume  ·  R to restart  ·  Q to quit to title', W / 2, H / 2 + 20, FONT(18, 500), '#c9c0f0', 'center', 'middle', 2);
    drawButton(PAUSE_SET_BTN, 'SETTINGS  [S]');
  }
  const p = G.player;
  if (p) {
    const s = p.stats;
    const line = `Damage ${s.damage.toFixed(1)}  ·  Fire rate ${s.fireRate.toFixed(1)}/s  ·  Beams ${s.shots}  ·  Pierce ${s.pierce}  ·  Crit ${Math.round(s.crit * 100)}%  ·  Drones ${s.orbitals}`;
    text(line, W / 2, H / 2 + (Input.touch ? 46 : 80), FONT(Input.touch ? 17 : 15, 500), COL.dim, 'center', 'middle', 1);
  }
}

// ======================= FRAME =======================
function render() {
  const p = G.player;
  // 1. Game layer (bloomed)
  ctx = layerCtx;
  screenTransform(); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  ctx.clearRect(0, 0, layer.width, layer.height);
  worldTransform(Fx.sx, Fx.sy);
  drawArena();
  const menuOnly = G.state === 'title' || (G.state === 'settings' && G.settingsFrom === 'title');
  if (!menuOnly) drawWorld();
  Particles.draw();
  // 2. Background, then the layer and its bloom on top
  ctx = mainCtx;
  screenTransform();
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  ctx.fillStyle = '#05030c'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  Bg.draw(p ? p.x : W / 2, p ? p.y : H / 2, Fx.time);
  worldTransform(Fx.sx, Fx.sy);
  ctx.fillStyle = 'rgba(6,3,18,0.6)'; ctx.fillRect(0, 0, W, H);
  screenTransform();
  ctx.drawImage(layer, 0, 0);
  if (Settings.v.bloom) Bloom.apply(layer, 1.0);
  Bg.drawVignette();
  worldTransform(0, 0);
  switch (G.state) {
    case 'play': drawHUD(); drawBanner(); drawTouchControls(); break;
    case 'upgrade': drawHUD(0.5); break;
    case 'paused': drawHUD(0.4); break;
    case 'settings': if (G.settingsFrom === 'paused') drawHUD(0.25); break;
  }
  // Menus are magnified around the screen centre on small touch screens so they stay readable.
  ctx.save(); zoomAt(W / 2, H / 2, uiZoom());
  switch (G.state) {
    case 'title': drawTitle(); break;
    case 'upgrade': drawUpgrade(); break;
    case 'paused': drawPause(); break;
    case 'settings': drawSettings(); break;
    case 'over': drawEnd(false); break;
    case 'win': drawEnd(true); break;
  }
  ctx.restore();
  drawReticle();
  if (Fx.flashA > 0) { screenTransform(); ctx.fillStyle = rgba(Fx.flashC, Fx.flashA * 0.55); ctx.fillRect(0, 0, canvas.width, canvas.height); }
  if (Input.touch && view.ch > view.cw * 1.05) {
    screenTransform(); ctx.fillStyle = 'rgba(5,3,12,0.86)'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    text('Turn your device sideways', view.cw / 2, view.ch / 2, FONT(20, 700), COL.text, 'center', 'middle', 2);
    text('Prism Rift plays in landscape', view.cw / 2, view.ch / 2 + 30, FONT(14, 500), COL.dim, 'center', 'middle', 1);
  }
}

let lastT = performance.now();
function frame(now) {
  const rdt = Math.min(0.05, Math.max(0, (now - lastT) / 1000));
  lastT = now;
  Fx.update(rdt);
  G.update(rdt);
  render();
  Input.endFrame();
  requestAnimationFrame(frame);
}

if (document.fonts && document.fonts.load) {
  ['400 16px "Chakra Petch"', '500 16px "Chakra Petch"', '600 16px "Chakra Petch"', '700 16px "Chakra Petch"', '16px "Michroma"']
    .forEach(f => document.fonts.load(f).catch(() => {}));
}
Grid.init();
Bg.init();
resize();
// Phones resize when they rotate or when the browser bars slide away; turning upright mid-fight pauses.
function onResize() {
  resize();
  if (Input.touch && view.ch > view.cw * 1.05 && G.state === 'play') G.setState('paused');
}
window.addEventListener('resize', onResize);
window.addEventListener('orientationchange', () => setTimeout(onResize, 250));
if (window.visualViewport) window.visualViewport.addEventListener('resize', onResize);
canvas.focus();
requestAnimationFrame(t => { lastT = t; frame(t); });

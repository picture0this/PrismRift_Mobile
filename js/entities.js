'use strict';
// Entities: the player's prism ship, the rift's creatures and its two guardians.

function eShot(x, y, a, spd, o = {}) {
  G.ebullets.push({ x, y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, r: o.r || 7, c: o.c || COL.ebullet,
    life: o.life || 8, curve: o.curve || 0, acc: o.acc || 0, t: 0 });
}

// ======================= PLAYER =======================
class Player {
  constructor() {
    this.x = W / 2; this.y = H / 2 + 60; this.vx = 0; this.vy = 0; this.r = 13;
    this.angle = -Math.PI / 2; this.aim = -Math.PI / 2;
    this.maxHp = 5; this.hp = 5; this.inv = 0; this.flash = 0;
    this.fireT = 0; this.dashT = 0; this.dashCD = 0; this.dashDir = 0; this.dashId = 0; this.ghostT = 0;
    this.nova = 0; this.orbitAng = 0; this.alive = true; this.firing = false;
    this.stats = { fireRate: 7, damage: 1, bulletSpeed: 1100, range: 0.72, shots: 1, pierce: 0, bounce: 0, crit: 0.05,
      speed: 380, dashCD: 1.0, dashDmg: 0, magnet: 120, orbitals: 0, novaGain: 1, novaDmg: 14, homing: 0 };
  }

  update(dt) {
    const s = this.stats, mv = Input.moveVec();
    // Aim: mouse on desktop. On touch the right thumb aims and fires; while it rests, the ship
    // targets the nearest enemy by itself.
    const av = Input.touch ? Input.aimVec() : null;
    if (av) {
      this.aim = Math.atan2(av.y, av.x);
      this.firing = true;
    } else if (Input.touch) {
      const t = G.nearestEnemy(this.x, this.y, 760);
      if (t) this.aim = angTo(this.x, this.y, t.x, t.y);
      else if (mv.x || mv.y) this.aim = Math.atan2(mv.y, mv.x);
      this.firing = !!t;
    } else {
      this.aim = angTo(this.x, this.y, Input.mx, Input.my);
      this.firing = Input.mdown || G.autoFire;
    }
    this.angle += angDiff(this.angle, this.aim) * Math.min(1, dt * 20);

    // Dash
    this.dashCD -= dt;
    if ((Input.hit('Space', 'ShiftLeft', 'ShiftRight') || Input.rclick || G.touchDash) && this.dashCD <= 0 && this.dashT <= 0) {
      this.dashDir = (mv.x || mv.y) ? Math.atan2(mv.y, mv.x) : this.aim;
      this.dashT = 0.17; this.dashCD = s.dashCD; this.dashId++;
      SFX.dash(); Grid.push(this.x, this.y, 160, 260);
      Particles.ring(this.x, this.y, 8, 50, COL.player, 0.3, 2);
    }
    if (this.dashT > 0) {
      this.dashT -= dt;
      this.vx = Math.cos(this.dashDir) * 1250; this.vy = Math.sin(this.dashDir) * 1250;
      this.ghostT -= dt;
      if (this.ghostT <= 0) { this.ghostT = 0.018; Particles.ghost(this.x, this.y, this.angle, COL.player); }
      if (this.dashT <= 0) { this.vx *= 0.35; this.vy *= 0.35; }
      if (s.dashDmg > 0) for (const e of G.enemies) {
        if (e.dead || e.dashHit === this.dashId || e.born < 1) continue;
        if (dist2(this.x, this.y, e.x, e.y) < (e.r + this.r + 10) ** 2) {
          e.dashHit = this.dashId;
          e.hit(s.dashDmg * s.damage, Math.cos(this.dashDir), Math.sin(this.dashDir), false);
          Particles.burst(e.x, e.y, COL.player, 10, 400, 0.4);
        }
      }
    } else {
      const k = 1 - Math.exp(-dt * 14);
      this.vx += (mv.x * s.speed - this.vx) * k; this.vy += (mv.y * s.speed - this.vy) * k;
    }
    this.x += this.vx * dt; this.y += this.vy * dt;
    const m = this.r + 4;
    if (this.x < m) { this.x = m; this.vx = 0; } else if (this.x > W - m) { this.x = W - m; this.vx = 0; }
    if (this.y < m) { this.y = m; this.vy = 0; } else if (this.y > H - m) { this.y = H - m; this.vy = 0; }

    // Fire
    this.fireT -= dt;
    if (this.firing && this.fireT <= 0 && this.dashT <= 0) { this.fire(); this.fireT = 1 / s.fireRate; }

    // Engine exhaust
    const sp = Math.hypot(this.vx, this.vy);
    if (sp > 60 && Math.random() < dt * 50) {
      const ba = this.angle + Math.PI + rand(-0.3, 0.3);
      Particles.glow(this.x - Math.cos(this.angle) * 12, this.y - Math.sin(this.angle) * 12,
        Math.cos(ba) * 120, Math.sin(ba) * 120, Math.random() < 0.5 ? '#ff8a3d' : '#ffcf5a', rand(5, 9), 0.35, 0.9);
    }

    this.inv -= dt; this.flash -= dt;

    // Halo drones: shred enemies and eat bullets.
    this.orbitAng += dt * 3.4;
    for (let k = 0; k < s.orbitals; k++) {
      const a = this.orbitAng + (k / s.orbitals) * TAU, ox = this.x + Math.cos(a) * 64, oy = this.y + Math.sin(a) * 64;
      for (const e of G.enemies) {
        if (e.dead || e.orbHit > 0 || e.born < 1) continue;
        if (dist2(ox, oy, e.x, e.y) < (e.r + 12) ** 2) {
          e.orbHit = 0.22; e.hit(1.4 * s.damage, Math.cos(a + 1.57), Math.sin(a + 1.57), false);
          Particles.burst(ox, oy, COL.player, 5, 300, 0.3);
        }
      }
      for (const b of G.ebullets) {
        if (b.life > 0 && dist2(ox, oy, b.x, b.y) < (b.r + 10) ** 2) { b.life = 0; Particles.burst(b.x, b.y, b.c, 5, 220, 0.25); }
      }
    }
  }

  fire() {
    const s = this.stats, n = s.shots, step = n > 1 ? Math.min(0.13, 0.62 / (n - 1)) : 0;
    for (let i = 0; i < n; i++) {
      const a = this.aim + (i - (n - 1) / 2) * step + rand(-0.03, 0.03);
      const crit = Math.random() < s.crit;
      G.bullets.push({ x: this.x + Math.cos(a) * 18, y: this.y + Math.sin(a) * 18, vx: Math.cos(a) * s.bulletSpeed, vy: Math.sin(a) * s.bulletSpeed,
        life: s.range, dmg: s.damage * (crit ? 2.2 : 1), crit, pierce: s.pierce, bounce: s.bounce, hits: [] });
    }
    const mx = this.x + Math.cos(this.aim) * 20, my = this.y + Math.sin(this.aim) * 20;
    Particles.glow(mx, my, 0, 0, COL.player, 16, 0.08);
    this.vx -= Math.cos(this.aim) * 22; this.vy -= Math.sin(this.aim) * 22;
    SFX.shoot();
  }

  draw() {
    if (!this.alive) return;
    const blink = this.inv > 0 && this.dashT <= 0 && Math.floor(this.inv * 14) % 2 === 0;
    const ca = Math.cos(this.angle), sa = Math.sin(this.angle), x = this.x, y = this.y;
    ctx.globalAlpha = blink ? 0.3 : 1;
    // Engine flame
    const fl = 8 + Math.hypot(this.vx, this.vy) * 0.022 + Math.random() * 7;
    const P = (lx, ly) => [x + lx * ca - ly * sa, y + lx * sa + ly * ca];
    const f0 = P(-8, -5), f1 = P(-8 - fl, 0), f2 = P(-8, 5);
    ctx.beginPath(); ctx.moveTo(...f0); ctx.lineTo(...f1); ctx.lineTo(...f2); ctx.closePath();
    ctx.fillStyle = 'rgba(255,140,60,0.75)'; ctx.fill();
    drawGlow(x - ca * 16, y - sa * 16, 14 + fl * 0.5, '#ff7a3d', blink ? 0.2 : 0.55);
    // Hull
    drawGlow(x, y, 34, COL.player, blink ? 0.15 : 0.35);
    neonPoly(SH.ship, x, y, this.angle, 1, this.flash > 0 ? '#ffffff' : COL.player, 0.25, 2.6, 0.9);
    const c = P(3, 0);
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(c[0], c[1], 2.6, 0, TAU); ctx.fill();
    ctx.globalAlpha = 1;
    // Aim guide (on touch, only while the right thumb is aiming)
    if (!Input.touch || Input.aimVec()) {
      ctx.strokeStyle = rgba(COL.player, 0.22); ctx.lineWidth = 1.5; ctx.setLineDash([4, 8]);
      ctx.beginPath(); ctx.moveTo(x + Math.cos(this.aim) * 28, y + Math.sin(this.aim) * 28);
      ctx.lineTo(x + Math.cos(this.aim) * 90, y + Math.sin(this.aim) * 90); ctx.stroke(); ctx.setLineDash([]);
    }
    // Dash recharge arc
    if (this.dashCD > 0) {
      const t = 1 - this.dashCD / this.stats.dashCD;
      ctx.strokeStyle = rgba(COL.player, 0.5); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x, y, 24, -Math.PI / 2, -Math.PI / 2 + t * TAU); ctx.stroke();
    }
    // Drones
    const n = this.stats.orbitals;
    for (let k = 0; k < n; k++) {
      const a = this.orbitAng + (k / n) * TAU, ox = x + Math.cos(a) * 64, oy = y + Math.sin(a) * 64;
      drawGlow(ox, oy, 20, COL.player, 0.6);
      neonPoly(SH.diamond, ox, oy, a * 2, 8, '#dffcff', 0.3, 2, 0.9);
    }
  }
}

// ======================= ENEMIES =======================
let ENEMY_ID = 0;
const seek = (e, p, spd, dt, wob = 0.5, resp = 3) =>
  e.steer(angTo(e.x, e.y, p.x, p.y) + Math.sin(e.t * 2.2 + e.seed) * wob, spd, dt, resp);

const ENEMY = {
  drifter: { r: 16, hp: 2, speed: 125, score: 50, color: '#ff4fd8', shape: SH.diamond, shards: 1, spin: 1.6, inner: true,
    update(e, dt, p) { seek(e, p, e.speed, dt, 0.6); } },

  dart: { r: 14, hp: 2, speed: 160, score: 80, color: '#ffd23f', shape: SH.dart, shards: 1, noSpin: true, bounce: true,
    init(e) { e.wait = rand(0.6, 1.4); },
    update(e, dt, p) {
      e.stateT += dt;
      const pa = angTo(e.x, e.y, p.x, p.y), d = Math.sqrt(dist2(e.x, e.y, p.x, p.y));
      if (e.state === 0) {
        e.ang += angDiff(e.ang, pa) * Math.min(1, dt * 6);
        e.steer(d > 320 ? pa : pa + Math.PI / 2, d > 320 ? e.speed : e.speed * 0.5, dt, 3);
        if (e.stateT > e.wait && d < 650 && e.born >= 1) { e.state = 1; e.stateT = 0; SFX.charge(); }
      } else if (e.state === 1) {
        const k = Math.pow(0.001, dt); e.vx *= k; e.vy *= k;
        if (e.stateT < 0.45) e.ang += angDiff(e.ang, pa) * Math.min(1, dt * 10);
        if (e.stateT > 0.7) { e.state = 2; e.stateT = 0; const sp = 900 * G.diff.spd; e.vx = Math.cos(e.ang) * sp; e.vy = Math.sin(e.ang) * sp; }
      } else if (e.state === 2) {
        e.ang = Math.atan2(e.vy, e.vx);
        if (Math.random() < dt * 45) Particles.spark(e.x, e.y, -e.vx * 0.25 + rand(-50, 50), -e.vy * 0.25 + rand(-50, 50), e.color, 0.3, 2);
        if (e.stateT > 0.5) { e.state = 3; e.stateT = 0; }
      } else {
        const k = Math.pow(0.02, dt); e.vx *= k; e.vy *= k;
        if (e.stateT > 0.5) { e.state = 0; e.stateT = 0; e.wait = rand(0.7, 1.5); }
      }
    },
    drawUnder(e) {
      if (e.state !== 1) return;
      const a = 0.25 + 0.35 * Math.abs(Math.sin(e.stateT * 30));
      ctx.strokeStyle = rgba(e.color, a); ctx.lineWidth = 2; ctx.setLineDash([10, 10]);
      ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(e.x + Math.cos(e.ang) * 440, e.y + Math.sin(e.ang) * 440); ctx.stroke();
      ctx.setLineDash([]);
    } },

  splitter: { r: 22, hp: 5, speed: 85, score: 120, color: '#4dff9a', shape: SH.square, shards: 2, spin: 0.9, inner: true, mass: 2,
    update(e, dt, p) { seek(e, p, e.speed, dt, 0.3, 2); },
    onDeath(e) {
      for (let i = 0; i < 3; i++) {
        const a = e.ang + (i / 3) * TAU, m = G.spawnNow('mini', e.x + Math.cos(a) * 12, e.y + Math.sin(a) * 12, true);
        m.vx = Math.cos(a) * 280; m.vy = Math.sin(a) * 280; m.born = 0.6;
      }
    } },

  mini: { r: 9, hp: 1, speed: 205, score: 25, color: '#9bffc7', shape: SH.square, shards: 0.4, spin: 4,
    update(e, dt, p) { seek(e, p, e.speed, dt, 0.4, 2.5); } },

  shooter: { r: 18, hp: 4, speed: 120, score: 150, color: '#3fa9ff', shape: SH.hex, shards: 2, spin: 0.7, mass: 1.5,
    init(e) { e.fireT = rand(1.4, 2.4); e.orbitDir = Math.random() < 0.5 ? 1 : -1; },
    update(e, dt, p) {
      const pa = angTo(e.x, e.y, p.x, p.y), d = Math.sqrt(dist2(e.x, e.y, p.x, p.y));
      if (d > 430) e.steer(pa, e.speed, dt, 2.5);
      else if (d < 300) e.steer(pa + Math.PI, e.speed, dt, 2.5);
      else e.steer(pa + e.orbitDir * Math.PI / 2, e.speed * 0.6, dt, 2);
      if (e.born < 1) return;
      e.fireT -= dt;
      if (e.fireT <= 0) {
        for (let i = -1; i <= 1; i++) eShot(e.x + Math.cos(pa) * 20, e.y + Math.sin(pa) * 20, pa + i * 0.2, 290 * G.diff.spd);
        e.vx -= Math.cos(pa) * 120; e.vy -= Math.sin(pa) * 120;
        SFX.enemyShoot(); e.fireT = rand(2.0, 2.8);
      }
    },
    drawOver(e, s, c) {
      neonPoly(SH.tri, e.x, e.y, -e.ang * 2, s * 0.45, c, 0, 1.6, 0.4);
      if (e.fireT < 0.55) drawGlow(e.x, e.y, 8 + 32 * (1 - e.fireT / 0.55), COL.ebullet, 0.9);
    } },

  weaver: { r: 13, hp: 2, speed: 215, score: 90, color: '#b46bff', shape: SH.bowtie, shards: 1, noSpin: true,
    update(e, dt, p) {
      e.steer(angTo(e.x, e.y, p.x, p.y) + Math.sin(e.t * 4.5 + e.seed) * 1.05, e.speed, dt, 5);
      e.ang = Math.atan2(e.vy, e.vx);
    } },

  tank: { r: 34, hp: 18, speed: 55, score: 300, color: '#ff8a3d', shape: SH.oct, shards: 4, spin: 0.4, inner: true, mass: 6, lw: 3.2,
    update(e, dt, p) { seek(e, p, e.speed, dt, 0.2, 1.5); },
    onDeath(e) { for (let i = 0; i < 10; i++) eShot(e.x, e.y, (i / 10) * TAU + e.ang, 190, { c: COL.ebullet2, r: 8 }); } },

  spawner: { r: 26, hp: 12, speed: 45, score: 250, color: '#ff3b5c', shape: SH.pent, shards: 3, spin: 0.6, mass: 3,
    init(e) { e.spawnT = 2; e.wa = rand(0, TAU); },
    update(e, dt, p) {
      const d2 = dist2(e.x, e.y, p.x, p.y);
      e.wa += rand(-2, 2) * dt;
      e.steer(d2 < 300 * 300 ? angTo(p.x, p.y, e.x, e.y) : e.wa, e.speed, dt, 1.5);
      if (e.born < 1) return;
      e.spawnT -= dt;
      if (e.spawnT <= 0) {
        e.spawnT = 3.6;
        let kids = 0;
        for (const o of G.enemies) if (o.parent === e && !o.dead) kids++;
        for (let i = 0; i < Math.min(2, 6 - kids); i++) {
          const a = rand(0, TAU), m = G.spawnNow('swarmer', e.x, e.y, true);
          m.parent = e; m.vx = Math.cos(a) * 300; m.vy = Math.sin(a) * 300; m.born = 0.5;
        }
        Particles.ring(e.x, e.y, 10, 60, e.color, 0.4, 3); SFX.spawn();
      }
    },
    drawOver(e, s) { if (e.spawnT < 0.6) neonCircle(e.x, e.y, s * (1.2 + (0.6 - e.spawnT)), e.color, 2, 1 - e.spawnT / 0.6); } },

  swarmer: { r: 8, hp: 1, speed: 240, score: 20, color: '#ff6f8e', shape: SH.tri, shards: 0.3, noSpin: true,
    update(e, dt, p) { seek(e, p, e.speed, dt, 0.7, 3); e.ang = Math.atan2(e.vy, e.vx); } },

  // ------------------- Boss: The Warden (wave 5) -------------------
  warden: { boss: true, name: 'THE WARDEN', r: 62, hp: 460, speed: 70, score: 5000, color: '#6f7bff', shape: SH.hex, shards: 30, noSpin: true, mass: 60,
    init(e) { e.atk = -1; e.atkT = 1.2; e.spin = 0; e.cycle = 0; e.chA = 0; e.tx = W / 2; e.ty = H / 2 - 60; },
    update(e, dt, p) {
      if (e.born < 1) return;
      const enr = e.hp < e.maxHp * 0.5 ? 1.3 : 1, pa = angTo(e.x, e.y, p.x, p.y);
      e.ang += dt * 0.6 * enr; e.spin += dt * 2.3 * enr;
      if (e.atk !== 3) {
        if (dist2(e.x, e.y, e.tx, e.ty) < 900) { e.tx = rand(320, W - 320); e.ty = rand(220, H - 220); }
        e.steer(angTo(e.x, e.y, e.tx, e.ty), e.speed, dt, 1.5);
      }
      if (e.atk < 0) {
        e.atkT -= dt * enr;
        if (e.atkT <= 0) {
          e.atk = [0, 1, 3, 2, 0, 3, 1, 3][e.cycle++ % 8]; e.dur = [3.2, 2.0, 1.4, 2.4][e.atk]; e.aT = 0; e.n = 0;
          if (e.atk === 3) SFX.warn();
        }
        return;
      }
      e.aT += dt * enr;
      switch (e.atk) {
        case 0: { // twin spiral
          const arms = enr > 1 ? 3 : 2;
          while (e.n * 0.075 < e.aT) { e.n++; for (let k = 0; k < arms; k++) eShot(e.x, e.y, e.spin + (k / arms) * TAU, 230); SFX.enemyShoot(); }
          break;
        }
        case 1: // pulse rings
          while (e.n < 3 && e.n * 0.6 <= e.aT) {
            const off = e.n % 2 ? Math.PI / 22 : 0;
            for (let i = 0; i < 22; i++) eShot(e.x, e.y, off + (i / 22) * TAU, 200, { c: COL.ebullet2 });
            e.n++; SFX.enemyShoot(); Grid.push(e.x, e.y, 260, 260); Particles.ring(e.x, e.y, e.r, e.r + 60, e.color, 0.4, 3);
          }
          break;
        case 2: // summon
          if (e.n === 0) {
            e.n = 1; SFX.spawn();
            for (let i = 0; i < 4; i++) {
              const a = (i / 4) * TAU + e.ang;
              G.queueSpawn(pick(['drifter', 'dart', 'weaver']), clamp(e.x + Math.cos(a) * 170, 60, W - 60), clamp(e.y + Math.sin(a) * 170, 60, H - 60), true);
            }
          }
          break;
        case 3: // charge
          if (e.aT < 0.9) {
            e.chA = e.aT < 0.65 ? pa : e.chA;
            const k = Math.pow(0.01, dt); e.vx *= k; e.vy *= k;
          } else if (e.n === 0) {
            e.n = 1; e.vx = Math.cos(e.chA) * 760; e.vy = Math.sin(e.chA) * 760; SFX.dash(); Fx.shake(0.2);
          } else if (e.n === 1) {
            if (Math.random() < dt * 40) Particles.spark(e.x, e.y, -e.vx * 0.3 + rand(-80, 80), -e.vy * 0.3 + rand(-80, 80), e.color, 0.4, 3);
            const m = e.r + 1;
            if (e.x <= m || e.x >= W - m || e.y <= m || e.y >= H - m) {
              e.n = 2; e.vx = 0; e.vy = 0; Fx.shake(0.55); SFX.explode(2);
              Grid.push(e.x, e.y, 360, 700); Particles.explosion(e.x, e.y, e.color, 1.2);
              for (let i = 0; i < 16; i++) eShot(e.x, e.y, (i / 16) * TAU, 220, { c: COL.ebullet2 });
            }
          }
          break;
      }
      if (e.aT >= e.dur) { e.atk = -1; e.atkT = 0.9; }
    },
    draw(e, s, c) {
      drawGlow(e.x, e.y, s * 3, e.color, 0.45);
      if (e.atk === 3 && e.aT < 0.9) {
        ctx.strokeStyle = rgba(COL.ebullet, 0.3 + 0.4 * Math.abs(Math.sin(e.aT * 26))); ctx.lineWidth = 3; ctx.setLineDash([16, 12]);
        ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(e.x + Math.cos(e.chA) * 1800, e.y + Math.sin(e.chA) * 1800); ctx.stroke(); ctx.setLineDash([]);
      }
      neonPoly(SH.hex, e.x, e.y, e.ang, s, c, 0.1, 3.5);
      neonPoly(SH.hex, e.x, e.y, -e.ang * 1.6, s * 0.64, c, 0.08, 2.4, 0.5);
      neonPoly(SH.tri, e.x, e.y, e.spin, s * 0.34, '#dfe3ff', 0.3, 2.2);
      for (let i = 0; i < 6; i++) {
        const a = e.ang + (i / 6) * TAU, nx = e.x + Math.cos(a) * s, ny = e.y + Math.sin(a) * s;
        drawGlow(nx, ny, 16 + 4 * Math.sin(e.t * 5 + i), e.color, 0.9);
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(nx, ny, 3.5, 0, TAU); ctx.fill();
      }
    } },

  // ------------------- Final boss: Rift Heart (wave 10) -------------------
  heart: { boss: true, name: 'RIFT HEART', r: 76, hp: 1300, speed: 80, score: 15000, color: '#ff4fd8', shape: SH.oct, shards: 0, noSpin: true, mass: 90,
    init(e) { e.atk = null; e.atkT = 1.4; e.phase = 1; e.spin = 0; e.cycle = 0; e.tx = W / 2; e.ty = H / 2 - 40; },
    pools: { 1: ['fan', 'spiral', 'rings', 'fan', 'spiral'], 2: ['beams', 'fan', 'summon', 'spiral', 'beams', 'rings'], 3: ['storm', 'beams', 'spiral2', 'fan', 'summon', 'beams'] },
    durs: { fan: 2.4, spiral: 3.4, spiral2: 3.8, rings: 2.4, beams: 3.6, summon: 1.4, storm: 3.2 },
    update(e, dt, p) {
      if (e.born < 1) return;
      const pct = e.hp / e.maxHp, ph = pct > 0.66 ? 1 : pct > 0.33 ? 2 : 3;
      if (ph !== e.phase) { e.phase = ph; e.atk = null; e.atkT = 1.8; e.cycle = 0; G.bossPhase(e, ph); }
      const rate = ph === 3 ? 1.35 : ph === 2 ? 1.12 : 1, pa = angTo(e.x, e.y, p.x, p.y);
      e.spin += dt * (ph === 3 ? 2.1 : 1.5); e.ang += dt * 0.45 * rate;
      if (dist2(e.x, e.y, e.tx, e.ty) < 1600) {
        if (ph === 3) { e.tx = clamp(lerp(W / 2, p.x, 0.6) + rand(-150, 150), 200, W - 200); e.ty = clamp(lerp(H / 2, p.y, 0.6) + rand(-100, 100), 180, H - 180); }
        else { e.tx = W / 2 + rand(-300, 300); e.ty = H / 2 + rand(-160, 160); }
      }
      const beaming = e.atk === 'beams';
      e.steer(angTo(e.x, e.y, e.tx, e.ty), beaming ? 25 : e.speed * (ph === 3 ? 1.7 : 1), dt, 1.2);
      if (!e.atk) {
        e.atkT -= dt * rate;
        if (e.atkT <= 0) {
          const pool = this.pools[ph];
          e.atk = pool[e.cycle++ % pool.length]; e.dur = this.durs[e.atk]; e.aT = 0; e.n = 0; e.vol = 0;
          if (e.atk === 'beams') {
            const n = ph === 3 ? 4 : 3, base = pa + Math.PI / n, dir = Math.random() < 0.5 ? 1 : -1;
            for (let k = 0; k < n; k++) G.beams.push({ owner: e, ang: base + (k / n) * TAU, rot: dir * (ph === 3 ? 0.55 : 0.42), warn: 1.15, life: 2.2, t: 0, w: 30, fired: false });
            SFX.warn();
          }
        }
        return;
      }
      e.aT += dt * rate;
      switch (e.atk) {
        case 'fan':
          while (e.vol < 4 && e.vol * 0.5 <= e.aT) {
            const n = ph === 1 ? 7 : 9, spread = 1.1;
            for (let i = 0; i < n; i++) eShot(e.x, e.y, pa + (i / (n - 1) - 0.5) * spread, 290, { c: e.vol % 2 ? COL.ebullet2 : COL.ebullet });
            e.vol++; SFX.enemyShoot();
          }
          break;
        case 'spiral':
          while (e.n * 0.06 < e.aT) { e.n++; for (let k = 0; k < 4; k++) eShot(e.x, e.y, e.spin + (k / 4) * TAU, 210, { curve: 0.12 }); SFX.enemyShoot(); }
          break;
        case 'spiral2':
          while (e.n * 0.075 < e.aT) {
            e.n++;
            for (let k = 0; k < 3; k++) {
              eShot(e.x, e.y, e.spin + (k / 3) * TAU, 230);
              eShot(e.x, e.y, -e.spin * 1.2 + (k / 3) * TAU, 200, { c: COL.ebullet2 });
            }
            SFX.enemyShoot();
          }
          break;
        case 'rings':
          while (e.vol < 4 && e.vol * 0.55 <= e.aT) {
            const n = 26, off = e.vol % 2 ? Math.PI / n : 0;
            for (let i = 0; i < n; i++) eShot(e.x, e.y, off + (i / n) * TAU, 190, { c: e.vol % 2 ? COL.ebullet2 : COL.ebullet });
            e.vol++; SFX.enemyShoot(); Grid.push(e.x, e.y, 280, 300); Particles.ring(e.x, e.y, e.r, e.r + 70, e.color, 0.4, 3);
          }
          break;
        case 'summon':
          if (e.n === 0) {
            e.n = 1; SFX.spawn();
            const types = ph === 3 ? ['dart', 'shooter', 'weaver', 'splitter'] : ['dart', 'drifter', 'weaver', 'shooter'];
            for (let i = 0; i < 5; i++) G.queueSpawn(pick(types), rand(120, W - 120), rand(120, H - 120), true);
          }
          break;
        case 'storm':
          while (e.n * 0.1 < e.aT) {
            e.n++;
            const side = randi(0, 3), x = side < 2 ? rand(40, W - 40) : side === 2 ? 4 : W - 4, y = side >= 2 ? rand(40, H - 40) : side === 0 ? 4 : H - 4;
            eShot(x, y, angTo(x, y, W / 2, H / 2) + rand(-0.5, 0.5), rand(170, 230), { c: COL.ebullet2 });
            if (e.n % 5 === 0) { eShot(e.x, e.y, pa, 330); SFX.enemyShoot(); }
          }
          break;
      }
      if (e.aT >= e.dur) { e.atk = null; e.atkT = ph === 3 ? 0.5 : 0.85; }
    },
    draw(e, s, c) {
      const pc = e.phase === 3 ? '#ff3355' : e.phase === 2 ? '#d45bff' : e.color, col = e.flash > 0 ? '#ffffff' : pc;
      const beat = Math.pow(Math.max(0, Math.sin(e.t * (e.phase === 3 ? 9 : 6))), 8);
      drawGlow(e.x, e.y, s * (3.2 + beat * 0.6), pc, 0.5);
      neonPoly(star(8, 0.72), e.x, e.y, e.ang, s, col, 0.08, 3.2);
      neonPoly(SH.hex, e.x, e.y, -e.ang * 1.4, s * 0.62, col, 0.1, 2.4, 0.5);
      for (let i = 0; i < 8; i++) {
        const a = e.spin * 0.7 + (i / 8) * TAU, R = s * (1.38 + 0.06 * Math.sin(e.t * 3 + i));
        neonPoly(SH.shard, e.x + Math.cos(a) * R, e.y + Math.sin(a) * R, a, 12, col, 0.3, 2);
      }
      const coreR = s * (0.26 + beat * 0.07);
      drawGlow(e.x, e.y, coreR * 3, '#ffffff', 0.7);
      neonCircle(e.x, e.y, coreR, '#ffffff', 3);
    } },
};

class Enemy {
  constructor(type, x, y, child = false) {
    const d = ENEMY[type];
    this.type = type; this.d = d; this.id = ++ENEMY_ID;
    this.x = x; this.y = y; this.vx = 0; this.vy = 0; this.r = d.r; this.color = d.color;
    this.maxHp = this.hp = d.hp * (d.boss ? 1 : G.diff.hp);
    this.speed = d.speed * (d.boss ? 1 : G.diff.spd);
    this.ang = rand(0, TAU); this.t = 0; this.seed = rand(0, 100);
    this.flash = 0; this.dead = false; this.child = child; this.parent = null;
    this.state = 0; this.stateT = 0; this.born = 0; this.orbHit = 0; this.dashHit = -1; this.mass = d.mass || 1;
    if (d.init) d.init(this);
  }
  steer(a, spd, dt, resp = 4) {
    const k = 1 - Math.exp(-resp * dt);
    this.vx += (Math.cos(a) * spd - this.vx) * k; this.vy += (Math.sin(a) * spd - this.vy) * k;
  }
  update(dt, p) {
    const d = this.d;
    this.t += dt; this.flash -= dt; this.orbHit -= dt;
    this.born = Math.min(1, this.born + dt * (d.boss ? 0.7 : 3.5));
    d.update.call(d, this, dt, p);
    this.x += this.vx * dt; this.y += this.vy * dt;
    if (!d.noSpin) this.ang += (d.spin || 1) * dt;
    const m = this.r, rb = d.bounce ? 1 : 0.3;
    if (this.x < m) { this.x = m; this.vx = Math.abs(this.vx) * rb; } else if (this.x > W - m) { this.x = W - m; this.vx = -Math.abs(this.vx) * rb; }
    if (this.y < m) { this.y = m; this.vy = Math.abs(this.vy) * rb; } else if (this.y > H - m) { this.y = H - m; this.vy = -Math.abs(this.vy) * rb; }
    if (p.alive && this.born >= 0.6 && dist2(this.x, this.y, p.x, p.y) < (this.r * 0.85 + p.r * 0.7) ** 2) G.hurtPlayer(1, this);
  }
  hit(dmg, kx, ky, crit) {
    if (this.dead) return;
    this.hp -= dmg; this.flash = 0.07;
    if (!this.d.boss) { const kb = 150 / this.mass; this.vx += kx * kb; this.vy += ky * kb; }
    if (crit) Particles.text(this.x, this.y - this.r - 8, 'CRIT', COL.crit, 16, 0.5);
    SFX.hit();
    if (this.hp <= 0) G.killEnemy(this);
  }
  draw() {
    const d = this.d, s = this.r * (this.born < 1 ? Math.max(0.01, easeOutBack(this.born)) : 1);
    const c = this.flash > 0 ? '#ffffff' : this.color;
    if (d.drawUnder) d.drawUnder(this);
    if (d.draw) { d.draw(this, s, c); this.drawHeartMark(s); return; }
    drawGlow(this.x, this.y, s * 2.4, this.color, 0.32);
    neonPoly(d.shape, this.x, this.y, this.ang, s, c, 0.16, d.lw || 2.5);
    if (d.inner) neonPoly(d.shape, this.x, this.y, -this.ang * 1.3, s * 0.45, c, 0, 1.6, 0.4);
    if (d.drawOver) d.drawOver(this, s, c);
    if (this.maxHp >= 8 && this.hp < this.maxHp) {
      ctx.strokeStyle = rgba(this.color, 0.7); ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(this.x, this.y, s + 9, -Math.PI / 2, -Math.PI / 2 + TAU * (this.hp / this.maxHp)); ctx.stroke();
    }
    this.drawHeartMark(s);
  }
  // The wave's heart carrier wears a pulsing heart so the player can hunt it down.
  drawHeartMark(s) {
    if (!this.heart || this.born < 1) return;
    const beat = Math.pow(Math.max(0, Math.sin(this.t * 5)), 6);
    const hy = this.y - s - 20 - (this.maxHp >= 8 ? 8 : 0), hs = 7.5 + beat * 2;
    drawGlow(this.x, hy, 24 + beat * 8, COL.heart, 0.75);
    heartPath(this.x, hy, hs); ctx.fillStyle = rgba(COL.heart, 0.55); ctx.fill(); strokeNeon(COL.heart, 1.8);
  }
}

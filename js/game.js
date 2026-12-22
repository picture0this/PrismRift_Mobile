'use strict';
// Game state: waves, combat resolution, upgrades, and the flow between screens.

// Every augment is paid for in lives: `cost` is 1 or 2. You can never spend your last life.
const MAX_LIVES = 12;
const UPGRADES = [
  { id: 'rapid', cat: 'atk', cost: 1, name: 'Rapid Cycler', desc: '+22% fire rate.', max: 6, apply: p => { p.stats.fireRate *= 1.22; } },
  { id: 'twin', cat: 'atk', cost: 2, name: 'Split Prism', desc: 'Fire one more beam with every shot.', max: 4, apply: p => { p.stats.shots++; } },
  { id: 'heavy', cat: 'atk', cost: 2, name: 'Heavy Photons', desc: '+30% damage on everything you fire.', max: 6, apply: p => { p.stats.damage *= 1.3; } },
  { id: 'rail', cat: 'atk', cost: 1, name: 'Rail Lens', desc: 'Shots travel 25% faster and farther.', max: 3, apply: p => { p.stats.bulletSpeed *= 1.25; p.stats.range *= 1.1; } },
  { id: 'pierce', cat: 'atk', cost: 1, name: 'Lance Rounds', desc: 'Shots punch through one more enemy.', max: 3, apply: p => { p.stats.pierce++; } },
  { id: 'bounce', cat: 'atk', cost: 1, name: 'Mirror Shell', desc: 'Shots ricochet off the rift walls.', max: 3, apply: p => { p.stats.bounce++; p.stats.range *= 1.15; } },
  { id: 'crit', cat: 'atk', cost: 1, name: 'Focal Point', desc: '+12% chance to land a 2.2x critical hit.', max: 4, apply: p => { p.stats.crit += 0.12; } },
  { id: 'homing', cat: 'atk', cost: 2, name: 'Seeker Optics', desc: 'Shots bend toward nearby enemies.', max: 3, apply: p => { p.stats.homing++; } },
  { id: 'orbital', cat: 'def', cost: 2, name: 'Halo Drone', desc: 'A drone circles you, cutting enemies and eating bullets.', max: 4, apply: p => { p.stats.orbitals++; } },
  { id: 'hull', cat: 'def', cost: 1, name: 'Reinforced Hull', desc: 'Room for 2 more lives.', max: 3, cond: p => p.maxHp < MAX_LIVES, apply: p => { p.maxHp = Math.min(MAX_LIVES, p.maxHp + 2); } },
  { id: 'phase', cat: 'def', cost: 1, name: 'Phase Drive', desc: 'Dash recharges 25% faster and slices through enemies.', max: 3, apply: p => { p.stats.dashCD *= 0.75; p.stats.dashDmg += 4; } },
  { id: 'thrust', cat: 'util', cost: 1, name: 'Ion Thrusters', desc: '+14% movement speed.', max: 4, apply: p => { p.stats.speed *= 1.14; } },
  { id: 'magnet', cat: 'util', cost: 1, name: 'Gravity Well', desc: 'Pull prism shards from 60% farther away.', max: 3, apply: p => { p.stats.magnet *= 1.6; } },
  { id: 'nova', cat: 'util', cost: 2, name: 'Nova Capacitor', desc: 'Nova charges 35% faster and hits 40% harder.', max: 3, apply: p => { p.stats.novaGain *= 1.35; p.stats.novaDmg *= 1.4; } },
];

const WAVES = [
  { name: 'First Contact', n: 12, pool: { drifter: 1 }, rate: 1.0, group: [1, 3] },
  { name: 'Needles', n: 18, pool: { drifter: 3, dart: 1.4 }, rate: 0.95, group: [2, 3] },
  { name: 'Interference', n: 24, pool: { drifter: 2, dart: 1, weaver: 1.5 }, rate: 0.9, group: [2, 4] },
  { name: 'Cascade', n: 28, pool: { drifter: 1.5, splitter: 1, shooter: 1, weaver: 1 }, rate: 0.9, group: [2, 4] },
  { name: 'The Warden', boss: 'warden' },
  { name: 'Heavy Matter', n: 32, pool: { drifter: 2, dart: 1.5, shooter: 1, tank: 0.5, weaver: 1 }, rate: 0.8, group: [3, 4] },
  { name: 'Hive Signal', n: 34, pool: { splitter: 1.2, shooter: 1, weaver: 1.4, spawner: 0.5, dart: 1 }, rate: 0.8, group: [3, 5] },
  { name: 'Fault Line', n: 40, pool: { drifter: 2, dart: 1.5, tank: 0.8, shooter: 1.3, spawner: 0.5 }, rate: 0.7, group: [3, 5] },
  { name: 'Collapse', n: 46, pool: { drifter: 1.5, dart: 1.5, splitter: 1, shooter: 1.2, weaver: 1.5, tank: 0.7, spawner: 0.6 }, rate: 0.65, group: [4, 6] },
  { name: 'Rift Heart', boss: 'heart' },
];
const FINAL_WAVE = WAVES.length;

function weighted(pool) {
  let sum = 0;
  for (const k in pool) sum += pool[k];
  let r = Math.random() * sum;
  for (const k in pool) { r -= pool[k]; if (r <= 0) return k; }
  return Object.keys(pool)[0];
}

const G = {
  state: 'title', stateT: 0,
  player: null, enemies: [], bullets: [], ebullets: [], pickups: [], spawns: [], beams: [], novas: [],
  wave: 0, def: null, phase: 'intro', phaseT: 0, toSpawn: 0, spawnT: 0, total: 1, killedMain: 0,
  score: 0, shownScore: 0, best: Store.get('best', 0), combo: 0, comboT: 0, maxCombo: 0, kills: 0, time: 0,
  boss: null, bossDying: null, banner: null, cards: [], chosen: -1, chosenT: 0, levels: {},
  autoFire: Settings.v.autoFire, touchDash: false, vacuum: false, pickupChain: 0, pickupT: 0,
  settingsFrom: 'title', setSel: 0, setDrag: -1, setMx: -1, setMy: -1,
  diff: { hp: 1, spd: 1 }, deathT: 0, newBest: false, won: false, titleT: 0,

  // ---------- Flow ----------
  newGame() {
    this.enemies = []; this.bullets = []; this.ebullets = []; this.pickups = []; this.spawns = []; this.beams = []; this.novas = [];
    this.player = new Player();
    this.score = 0; this.shownScore = 0; this.combo = 0; this.comboT = 0; this.maxCombo = 0; this.kills = 0; this.time = 0;
    this.levels = {}; this.boss = null; this.bossDying = null; this.newBest = false; this.won = false;
    Particles.clear(); Grid.reset(); Fx.reset();
    this.setState('play');
    AudioSys.startMusic();
    this.startWave(1);
  },
  setState(s) { this.state = s; this.stateT = 0; },
  toTitle() { this.setState('title'); this.enemies = []; this.ebullets = []; this.beams = []; this.spawns = []; this.bullets = []; this.pickups = []; Fx.reset(); AudioSys.setIntensity(0); },

  startWave(n) {
    this.wave = n;
    const d = this.def = WAVES[n - 1];
    this.diff = { hp: 1 + (n - 1) * 0.1, spd: 1 + (n - 1) * 0.03 };
    this.phase = 'intro'; this.phaseT = 0; this.vacuum = false;
    this.toSpawn = d.boss ? 0 : d.n; this.total = d.boss ? 1 : d.n; this.killedMain = 0; this.spawnT = 0;
    // One random enemy of the wave carries an extra-life heart (on guardian waves the guardian does).
    this.spawnCount = 0; this.heartAt = d.boss ? 0 : randi(1, d.n);
    this.banner = d.boss
      ? { title: 'WARNING', sub: n === FINAL_WAVE ? 'THE RIFT HEART AWAKENS' : 'A GUARDIAN APPROACHES', t: 0, dur: 2.8, boss: true }
      : { title: `WAVE ${n}`, sub: d.name.toUpperCase(), t: 0, dur: 2.2 };
    if (d.boss) { SFX.bossRoar(); AudioSys.setIntensity(2); } else { SFX.wave(); AudioSys.setIntensity(1); }
  },

  waveClear() {
    this.phase = 'clear'; this.phaseT = 0; this.vacuum = true;
    const bonus = this.wave * 250, p = this.player;
    this.score += bonus;
    if (p.hp < p.maxHp) { p.hp++; Particles.text(p.x, p.y - 40, '+1 LIFE', COL.def, 20, 1.2); }
    this.banner = { title: 'WAVE CLEAR', sub: `+${bonus} BONUS`, t: 0, dur: 2.0, clear: true };
    SFX.clear(); AudioSys.setIntensity(0);
    for (const b of this.ebullets) b.life = 0;
  },

  openUpgrades() {
    const p = this.player;
    const avail = UPGRADES.filter(u => (this.levels[u.id] || 0) < u.max && (!u.cond || u.cond(p)));
    for (let i = avail.length - 1; i > 0; i--) { const j = randi(0, i); [avail[i], avail[j]] = [avail[j], avail[i]]; }
    const pickN = avail.slice(0, 3);
    // Whenever a 1-life augment exists, make sure at least one is on offer.
    const cheap = avail.find(u => u.cost === 1);
    if (cheap && pickN.length && !pickN.some(u => u.cost === 1)) pickN[pickN.length - 1] = cheap;
    this.cards = pickN.map((u, i) => ({ u, i, hover: 0, deny: 0, x: 310 + i * 340, y: 240, w: 300, h: 440 }));
    this.chosen = -1; this.chosenT = 0; this.skipHover = 0;
    this.setState('upgrade');
  },

  // Lives are the currency, and the last one can never be spent.
  canAfford(u) { return this.player.hp > u.cost; },

  choose(i) {
    if (this.chosen >= 0 || !this.cards[i]) return;
    const c = this.cards[i], u = c.u, p = this.player;
    if (!this.canAfford(u)) { c.deny = 1; SFX.deny(); return; }
    this.chosen = i; this.chosenT = 0;
    p.hp -= u.cost;
    this.levels[u.id] = (this.levels[u.id] || 0) + 1;
    u.apply(p);
    SFX.select(); Fx.flash(COL[u.cat], 0.15);
    // The cards are magnified on phones, so place the effects where the card is actually drawn.
    const z = uiZoom('upgrade'), fx = W / 2 + (c.x + c.w / 2 - W / 2) * z, fy = y => H / 2 + (y - H / 2) * z;
    Particles.burst(fx, fy(c.y + c.h / 2), COL[u.cat], 40, 700, 0.7, 2.5);
    Particles.text(fx, fy(c.y - 24), u.cost === 1 ? '-1 LIFE' : `-${u.cost} LIVES`, COL.heart, 24, 1.1);
  },

  skipUpgrade() {
    if (this.chosen >= 0) return;
    this.chosen = SKIP; this.chosenT = 0;
    SFX.hover();
  },

  gainLife() {
    const p = this.player;
    if (p.hp >= p.maxHp && p.maxHp >= MAX_LIVES) {
      this.score += 500;
      Particles.text(p.x, p.y - 40, 'LIVES FULL  +500', COL.heart, 20, 1.2);
    } else {
      if (p.hp >= p.maxHp) p.maxHp++;
      p.hp++;
      Particles.text(p.x, p.y - 44, 'EXTRA LIFE', COL.heart, 24, 1.4);
    }
    SFX.heal(); Fx.flash(COL.heart, 0.2);
    Particles.ring(p.x, p.y, 10, 120, COL.heart, 0.5, 4);
    Particles.burst(p.x, p.y, COL.heart, 22, 420, 0.6, 2.2);
  },

  finishRun() {
    if (this.score > this.best) { this.best = this.score; this.newBest = true; Store.set('best', this.best); }
  },

  win() {
    this.won = true;
    this.score += this.player.hp * 1000;
    this.finishRun();
    this.setState('win');
    SFX.victory(); AudioSys.setIntensity(0);
  },

  // ---------- Spawning ----------
  queueSpawn(type, x, y, child = false, delay = 0.85) {
    this.spawns.push({ type, x, y, child, t: delay, max: delay, c: ENEMY[type].color, boss: !!ENEMY[type].boss, r: ENEMY[type].r });
    SFX.spawn();
  },
  spawnNow(type, x, y, child = false) { const e = new Enemy(type, x, y, child); this.enemies.push(e); return e; },
  spawnGroup(n) {
    const p = this.player;
    let cx, cy, tries = 0;
    do { cx = rand(110, W - 110); cy = rand(110, H - 110); } while (dist2(cx, cy, p.x, p.y) < 340 * 340 && ++tries < 40);
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU), r = n > 1 ? rand(30, 110) : 0;
      this.queueSpawn(weighted(this.def.pool), clamp(cx + Math.cos(a) * r, 50, W - 50), clamp(cy + Math.sin(a) * r, 50, H - 50), false, 0.85 + i * 0.07);
      if (++this.spawnCount === this.heartAt) this.spawns[this.spawns.length - 1].heart = true;
    }
  },

  nearestEnemy(x, y, maxD) {
    let best = null, bd = maxD * maxD;
    for (const e of this.enemies) {
      if (e.dead || e.born < 0.5) continue;
      const d = dist2(x, y, e.x, e.y);
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  },
  mult() { return 1 + Math.min(this.combo, 60) * 0.1; },

  // ---------- Combat events ----------
  killEnemy(e) {
    if (e.dead) return;
    e.dead = true;
    const d = e.d, p = this.player;
    if (!e.child) this.killedMain++;
    this.kills++; this.combo++; this.comboT = 2.6; this.maxCombo = Math.max(this.maxCombo, this.combo);
    const pts = Math.round(d.score * this.mult());
    this.score += pts;
    if (!d.boss) Particles.text(e.x, e.y - e.r, String(pts), e.color, pts >= 400 ? 22 : 16, 0.7);
    Particles.explosion(e.x, e.y, e.color, d.boss ? 3.2 : clamp(e.r / 18, 0.6, 1.9));
    Particles.shatter(d.shape, e.x, e.y, e.ang, e.r, e.color, e.vx, e.vy);
    Grid.push(e.x, e.y, 100 + e.r * 3, 240 + e.r * 7);
    Fx.shake(d.boss ? 1 : 0.05 + e.r / 220);
    if (e.r > 30) Fx.hitstop(0.05);
    SFX.explode(e.r / 16);
    const n = Math.floor(d.shards) + (Math.random() < d.shards % 1 ? 1 : 0);
    for (let i = 0; i < n; i++) this.drop('shard', e.x, e.y);
    if (!d.boss && p.hp < p.maxHp && Math.random() < 0.025) this.drop('heart', e.x, e.y);
    if (e.heart) this.drop('life', e.x, e.y);
    if (d.onDeath) d.onDeath(e);
    if (d.boss) this.bossDeath(e);
  },

  bossDeath(e) {
    this.bossDying = { x: e.x, y: e.y, t: 0, n: 0, c: e.color, final: e.type === 'heart' };
    this.boss = null;
    Fx.slowmo(0.28, 1.6); Fx.flash('#ffffff', 0.85); Fx.shake(1); SFX.bigExplode();
    Grid.push(e.x, e.y, 900, 1400);
    this.beams.length = 0; this.spawns.length = 0;
    for (const o of this.enemies) if (!o.dead) this.killEnemy(o); // also reaches splitter children pushed mid-loop
    for (const b of this.ebullets) { b.life = 0; Particles.burst(b.x, b.y, b.c, 3, 200, 0.3); }
    if (e.type === 'warden') { this.drop('heart', e.x, e.y); this.drop('heart', e.x, e.y); }
  },

  bossPhase(e, ph) {
    SFX.bossRoar(); Fx.shake(0.7); Fx.flash(e.color, 0.4);
    Grid.push(e.x, e.y, 700, 1200);
    Particles.ring(e.x, e.y, e.r, 900, '#ffffff', 0.9, 6);
    for (const b of this.ebullets) { b.life = 0; Particles.burst(b.x, b.y, b.c, 3, 180, 0.3); }
    this.beams.length = 0;
    this.banner = { title: ph === 2 ? 'PHASE II' : 'PHASE III', sub: ph === 2 ? 'THE HEART SPLITS LIGHT' : 'THE HEART IS BREAKING', t: 0, dur: 1.8, boss: true };
  },

  hurtPlayer(dmg) {
    const p = this.player;
    if (!p.alive || p.inv > 0 || p.dashT > 0 || this.state !== 'play' || this.bossDying) return;
    p.hp -= dmg; p.inv = 1.5; p.flash = 0.15;
    this.combo = 0; this.comboT = 0;
    Fx.shake(0.65); Fx.hitstop(0.09); Fx.flash('#ff2a5a', 0.35); SFX.playerHit();
    Grid.push(p.x, p.y, 320, 900);
    Particles.burst(p.x, p.y, COL.ebullet, 26, 600, 0.6, 2.5);
    Particles.ring(p.x, p.y, 10, 150, COL.ebullet, 0.5, 4);
    for (const b of this.ebullets) if (dist2(b.x, b.y, p.x, p.y) < 170 * 170) { b.life = 0; Particles.burst(b.x, b.y, b.c, 4, 200, 0.3); }
    if (p.hp <= 0) this.playerDie();
  },

  playerDie() {
    const p = this.player;
    p.alive = false; p.hp = 0; this.deathT = 2.4;
    Particles.explosion(p.x, p.y, COL.player, 2.8);
    Particles.shatter(SH.ship, p.x, p.y, p.angle, 1.5, COL.player, 0, 0);
    Fx.slowmo(0.25, 1.3); Fx.shake(1); Fx.flash('#ffffff', 0.6); SFX.bigExplode();
    Grid.push(p.x, p.y, 700, 1300);
    AudioSys.setIntensity(0);
    this.finishRun();
  },

  drop(kind, x, y) {
    const a = rand(0, TAU), s = rand(80, 260);
    this.pickups.push({ kind, x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: 0, spin: rand(0, TAU) });
  },

  triggerNova() {
    const p = this.player;
    if (p.nova < 100 || !p.alive) return;
    p.nova = 0; p.inv = Math.max(p.inv, 0.6);
    this.novas.push({ x: p.x, y: p.y, r: 0, max: 470, t: 0, dur: 0.55, hit: new Set() });
    SFX.nova(); Fx.shake(0.5); Fx.flash(COL.player, 0.35); Grid.push(p.x, p.y, 560, 1200);
  },

  // ---------- Per-frame update ----------
  update(rdt) {
    if (Input.hit('KeyM')) AudioSys.toggleMute();
    this.stateT += rdt;
    switch (this.state) {
      case 'title': this.updateTitle(rdt); break;
      case 'play': this.updatePlay(rdt); break;
      case 'upgrade': this.updateUpgrade(rdt); break;
      case 'paused': this.updatePaused(); break;
      case 'settings': this.updateSettings(rdt); break;
      case 'over': case 'win': this.updateEnd(rdt); break;
    }
  },

  updateTitle(rdt) {
    this.titleT += rdt;
    if (Math.random() < rdt * 1.2) Grid.push(rand(0, W), rand(0, H), 220, rand(150, 320));
    Grid.update(rdt); Particles.update(rdt);
    if (this.stateT <= 0.3) return;
    const pt = Input.click || Input.tap;
    if (Input.hit('KeyS') || (pt && hitRect(pt, titleSetBtn()))) { AudioSys.init(); this.openSettings('title'); }
    else if (Input.hit('Enter', 'Space', 'NumpadEnter') || pt) { AudioSys.init(); this.newGame(); }
  },

  updatePaused() {
    const pt = uiPoint(Input.click || Input.tap);
    let act = null;
    if (Input.touch) { const b = pt && PAUSE_TOUCH.find(q => hitRect(pt, q, 6)); if (b) act = b.id; }   // on touch only the buttons respond
    else if (pt) act = inRect(pt, PAUSE_SET_BTN) ? 'settings' : 'resume';
    if (Input.hit('KeyS') || act === 'settings') { this.openSettings('paused'); return; }
    if (Input.hit('Escape', 'KeyP') || act === 'resume') { this.setState('play'); return; }
    if (Input.hit('KeyR') || act === 'restart') this.newGame();
    else if (Input.hit('KeyQ') || act === 'title') this.toTitle();
  },

  // ---------- Settings screen ----------
  openSettings(from) {
    this.settingsFrom = from; this.setSel = 0; this.setDrag = -1; this.setMx = Input.mx; this.setMy = Input.my;
    this.setState('settings'); SFX.select();
  },
  closeSettings() { this.setDrag = -1; this.setState(this.settingsFrom); SFX.hover(); },

  settingValue(it) { return it.id === 'fullscreen' ? Fullscreen.on : Settings.v[it.id]; },

  applySetting(it, val) {
    if (val === this.settingValue(it)) return;
    if (it.id === 'fullscreen') Fullscreen.set(val);
    else { Settings.v[it.id] = val; Settings.save(); }
    if (it.id === 'autoFire') this.autoFire = val;
    if (it.type === 'slider') AudioSys.applyVolumes();
    if (it.id === 'shake') { Fx.trauma = 0; Fx.shake(0.6); } // let the player feel the new strength
    SFX.hover();
  },

  // dir: -1 / +1 steps the value, 0 is "activate" (flip a toggle, advance a choice).
  adjustSetting(it, dir) {
    const v = this.settingValue(it);
    if (it.type === 'toggle') this.applySetting(it, !v);
    else if (it.type === 'choice') {
      const n = it.options.length, i = Math.max(0, it.options.findIndex(o => o[0] === v));
      this.applySetting(it, it.options[(i + (dir || 1) + n) % n][0]);
    } else if (dir) this.applySetting(it, clamp(Math.round((v + dir * 0.1) * 10) / 10, 0, 1));
  },

  updateSettings(rdt) {
    if (this.settingsFrom === 'title' && Math.random() < rdt * 1.2) Grid.push(rand(0, W), rand(0, H), 220, rand(150, 320));
    Grid.update(rdt); Particles.update(rdt);
    const items = SETTINGS_ITEMS, n = items.length, L = SET;
    const rowAt = q => {
      if (q.x < L.x || q.x > L.x + L.w) return -1;
      const i = Math.floor((q.y - L.y0) / L.rh);
      return i >= 0 && i < n && q.y - L.y0 - i * L.rh < L.rh - 8 ? i : -1;
    };
    const sliderAt = x => clamp(Math.round(((x - L.barX) / L.barW) * 10) / 10, 0, 1);

    // Keyboard: W/S or arrows pick a row, A/D or arrows change it.
    if (Input.hit('Escape')) { this.closeSettings(); return; }
    const prev = this.setSel;
    if (Input.hit('ArrowUp', 'KeyW')) this.setSel = (this.setSel + n) % (n + 1);
    if (Input.hit('ArrowDown', 'KeyS')) this.setSel = (this.setSel + 1) % (n + 1);
    const dir = Input.hit('ArrowLeft', 'KeyA') ? -1 : Input.hit('ArrowRight', 'KeyD') ? 1 : 0;
    if (dir && this.setSel < n) this.adjustSetting(items[this.setSel], dir);
    if (Input.hit('Enter', 'NumpadEnter', 'Space')) {
      if (this.setSel === n) { this.closeSettings(); return; }
      this.adjustSetting(items[this.setSel], 0);
    }

    // Mouse / touch: hovering picks a row, clicking changes it, sliders can be dragged.
    const m = { x: Input.mx, y: Input.my };
    if (!Input.touch && (m.x !== this.setMx || m.y !== this.setMy)) {
      this.setMx = m.x; this.setMy = m.y;
      const r = rowAt(m);
      if (r >= 0) this.setSel = r; else if (inRect(m, SET_BACK)) this.setSel = n;
    }
    const pt = this.stateT > 0.15 ? uiPoint(Input.click || Input.tap) : null;
    if (pt) {
      if (hitRect(pt, SET_BACK)) { this.closeSettings(); return; }
      const r = rowAt(pt);
      if (r >= 0) {
        const it = items[r];
        this.setSel = r;
        if (it.type === 'slider') {
          const reach = Input.touch ? 44 : 18;
          if (pt.x > L.barX - reach && pt.x < L.barX + L.barW + reach) { this.setDrag = r; this.applySetting(it, sliderAt(pt.x)); }
        } else this.adjustSetting(it, it.type === 'choice' && pt.x < L.ctrlX ? -1 : it.type === 'choice' ? 1 : 0);
      }
    }
    if (this.setDrag >= 0) {
      // Sliders follow the mouse while its button is held, or the finger that touched them.
      if (!(Input.touch ? Input.tdown : Input.mdown)) this.setDrag = -1;
      else this.applySetting(items[this.setDrag], sliderAt(Input.touch ? uiPoint({ x: Input.tx, y: Input.ty }).x : Input.mx));
    }
    if (this.setSel !== prev) SFX.hover();
  },

  updateEnd(rdt) {
    if (this.state === 'win' && Math.random() < rdt * 2.5) {
      const c = pick(['#ff4fd8', '#ffd23f', '#4dff9a', '#3fa9ff', '#b46bff', '#7df9ff']), x = rand(200, W - 200), y = rand(120, 420);
      Particles.explosion(x, y, c, rand(0.8, 1.6)); Grid.push(x, y, 260, 500); SFX.explode(0.6);
    }
    Grid.update(rdt); Particles.update(rdt);
    if (this.stateT > 1.2) {
      const pt = uiPoint(Input.click || Input.tap);
      if (Input.touch && pt && hitRect(pt, END_MENU_BTN)) this.toTitle();
      else if (Input.hit('Enter', 'Space', 'NumpadEnter', 'KeyR') || pt) this.newGame();
      else if (Input.hit('Escape')) this.toTitle();
    }
  },

  updateUpgrade(rdt) {
    Grid.update(rdt); Particles.update(rdt);
    this.shownScore = lerp(this.shownScore, this.score, Math.min(1, rdt * 8));
    if (this.chosen >= 0) {
      this.chosenT += rdt;
      if (this.chosenT > 0.75) { this.setState('play'); this.startWave(this.wave + 1); }
      return;
    }
    const ready = this.stateT > 0.55, pt = uiPoint(Input.click || Input.tap);
    for (const c of this.cards) {
      const over = !Input.touch && Input.mx > c.x && Input.mx < c.x + c.w && Input.my > c.y && Input.my < c.y + c.h;
      if (over && c.hover < 0.5 && ready) SFX.hover();
      c.hover = lerp(c.hover, over && ready ? 1 : 0, Math.min(1, rdt * 14));
      c.deny = Math.max(0, c.deny - rdt * 2.5);
      if (ready && pt && pt.x > c.x && pt.x < c.x + c.w && pt.y > c.y - 20 && pt.y < c.y + c.h) this.choose(c.i);
    }
    const b = SKIP_BTN, inBtn = q => q.x > b.x && q.x < b.x + b.w && q.y > b.y && q.y < b.y + b.h;
    const overSkip = ready && !Input.touch && inBtn({ x: Input.mx, y: Input.my });
    if (overSkip && this.skipHover < 0.5) SFX.hover();
    this.skipHover = lerp(this.skipHover, overSkip ? 1 : 0, Math.min(1, rdt * 14));
    if (!ready || this.chosen >= 0) return;
    if (pt && inBtn(pt)) { this.skipUpgrade(); return; }
    if (Input.hit('Digit1', 'Numpad1')) this.choose(0);
    else if (Input.hit('Digit2', 'Numpad2')) this.choose(1);
    else if (Input.hit('Digit3', 'Numpad3')) this.choose(2);
    else if (Input.hit('Digit4', 'Numpad4')) this.skipUpgrade();
  },

  updatePlay(rdt) {
    if (Input.hit('Escape', 'KeyP')) { this.setState('paused'); return; }
    if (Input.hit('KeyF')) { this.autoFire = Settings.v.autoFire = !this.autoFire; Settings.save(); Particles.text(this.player.x, this.player.y - 40, this.autoFire ? 'AUTO-FIRE ON' : 'AUTO-FIRE OFF', COL.util, 18, 1); }
    if (this.banner) { this.banner.t += rdt; if (this.banner.t > this.banner.dur) this.banner = null; }
    this.shownScore = lerp(this.shownScore, this.score, Math.min(1, rdt * 8));
    if (Fx.hitstopT > 0) { Fx.hitstopT -= rdt; return; }
    const dt = rdt * Fx.timeScale, p = this.player;
    this.time += dt;

    // Touch buttons
    this.touchDash = false;
    let touchNova = false;
    if (Input.tap && Input.tap.btn) {
      if (Input.tap.btn === 'pause') { this.setState('paused'); return; }
      if (Input.tap.btn === 'nova') touchNova = true; else this.touchDash = true;
    }

    if (p.alive) {
      p.update(dt);
      if (Input.hit('KeyE', 'KeyQ') || touchNova) this.triggerNova();
    } else {
      this.deathT -= rdt;
      if (this.deathT <= 0) { this.setState('over'); SFX.gameOver(); }
    }

    if (this.comboT > 0) { this.comboT -= dt; if (this.comboT <= 0) this.combo = 0; }
    this.pickupT -= dt; if (this.pickupT <= 0) this.pickupChain = 0;

    this.updateWave(dt);
    this.updateSpawns(dt);
    for (const e of this.enemies) if (!e.dead) e.update(dt, p);
    this.separate();
    this.updateBullets(dt);
    this.updateEnemyBullets(dt);
    this.updateBeams(dt);
    this.updateNovas(dt);
    this.updatePickups(dt);
    this.updateBossDeath(rdt);

    this.enemies = this.enemies.filter(e => !e.dead);
    this.bullets = this.bullets.filter(b => b.life > 0);
    this.ebullets = this.ebullets.filter(b => b.life > 0);
    this.pickups = this.pickups.filter(k => !k.gone);
    Particles.update(dt); Grid.update(dt);
  },

  updateWave(dt) {
    this.phaseT += dt;
    const d = this.def;
    if (this.phase === 'intro') {
      if (this.phaseT > (d.boss ? 2.6 : 1.5)) {
        this.phase = 'fight'; this.phaseT = 0;
        if (d.boss) this.queueSpawn(d.boss, W / 2, H / 2 - 110, false, 1.8);
      }
    } else if (this.phase === 'fight') {
      if (!d.boss) {
        this.spawnT -= dt;
        const alive = this.enemies.length + this.spawns.length, cap = 12 + this.wave * 2;
        if (this.toSpawn > 0 && (this.spawnT <= 0 || alive === 0) && alive < cap) {
          const n = Math.min(this.toSpawn, randi(d.group[0], d.group[1]));
          this.spawnGroup(n); this.toSpawn -= n;
          this.spawnT = d.rate * n * 0.65 * rand(0.85, 1.2);
        }
      }
      if (this.toSpawn === 0 && this.spawns.length === 0 && this.enemies.length === 0 && !this.bossDying && this.player.alive) this.waveClear();
    } else if (this.phase === 'clear' && this.phaseT > 2.3 && this.player.alive) {
      this.openUpgrades();
    }
  },

  updateSpawns(dt) {
    for (const s of this.spawns) {
      s.t -= dt;
      if (s.t > 0) continue;
      const e = this.spawnNow(s.type, s.x, s.y, s.child);
      if (s.heart || (s.boss && this.wave < FINAL_WAVE)) e.heart = true;
      Particles.ring(s.x, s.y, s.r * 3, s.r, s.c, 0.3, 3);
      Particles.burst(s.x, s.y, s.c, s.boss ? 50 : 10, s.boss ? 700 : 260, 0.5);
      Grid.push(s.x, s.y, s.boss ? 500 : 130, s.boss ? -900 : -220);
      if (s.boss) { this.boss = e; Fx.shake(0.7); Fx.flash(s.c, 0.35); SFX.bossRoar(); }
    }
    this.spawns = this.spawns.filter(s => s.t > 0);
  },

  separate() {
    const E = this.enemies;
    for (let i = 0; i < E.length; i++) {
      const a = E[i];
      if (a.d.boss) continue;
      for (let j = i + 1; j < E.length; j++) {
        const b = E[j];
        if (b.d.boss) continue;
        const dx = b.x - a.x, dy = b.y - a.y, rr = a.r + b.r, d2 = dx * dx + dy * dy;
        if (d2 < rr * rr && d2 > 0.01) {
          const d = Math.sqrt(d2), push = (rr - d) * 0.25, nx = dx / d, ny = dy / d;
          a.x -= nx * push; a.y -= ny * push; b.x += nx * push; b.y += ny * push;
        }
      }
    }
  },

  updateBullets(dt) {
    const s = this.player.stats;
    for (const b of this.bullets) {
      if (s.homing > 0) {
        b.tgT = (b.tgT || 0) - dt;
        if (!b.tg || b.tg.dead || b.tgT <= 0) { b.tg = this.nearestEnemy(b.x, b.y, 300); b.tgT = 0.12; }
        if (b.tg) {
          const cur = Math.atan2(b.vy, b.vx), want = angTo(b.x, b.y, b.tg.x, b.tg.y);
          const na = cur + clamp(angDiff(cur, want), -s.homing * 4 * dt, s.homing * 4 * dt), sp = Math.hypot(b.vx, b.vy);
          b.vx = Math.cos(na) * sp; b.vy = Math.sin(na) * sp;
        }
      }
      b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
      if (b.x < 0 || b.x > W || b.y < 0 || b.y > H) {
        if (b.bounce > 0) {
          b.bounce--;
          if (b.x < 0 || b.x > W) { b.vx = -b.vx; b.x = clamp(b.x, 0, W); }
          if (b.y < 0 || b.y > H) { b.vy = -b.vy; b.y = clamp(b.y, 0, H); }
          b.hits.length = 0;
          Particles.burst(b.x, b.y, COL.bullet, 4, 200, 0.25);
        } else {
          b.life = 0;
          Particles.burst(clamp(b.x, 0, W), clamp(b.y, 0, H), COL.bullet, 3, 160, 0.2, 1.5);
          continue;
        }
      }
      for (const e of this.enemies) {
        if (e.dead || e.born < 0.5 || b.hits.includes(e.id)) continue;
        if (dist2(b.x, b.y, e.x, e.y) < (e.r + 6) ** 2) {
          const sp = Math.hypot(b.vx, b.vy) || 1;
          b.hits.push(e.id);
          e.hit(b.dmg, b.vx / sp, b.vy / sp, b.crit);
          Particles.burst(b.x, b.y, b.crit ? COL.crit : e.color, b.crit ? 8 : 4, 280, 0.3, 1.8);
          if (b.pierce > 0) b.pierce--; else { b.life = 0; break; }
        }
      }
    }
  },

  updateEnemyBullets(dt) {
    const p = this.player;
    for (const b of this.ebullets) {
      b.t += dt;
      if (b.curve) { const c = Math.cos(b.curve * dt), s = Math.sin(b.curve * dt), vx = b.vx; b.vx = vx * c - b.vy * s; b.vy = vx * s + b.vy * c; }
      b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
      if (b.x < -30 || b.x > W + 30 || b.y < -30 || b.y > H + 30) b.life = 0;
      if (b.life > 0 && p.alive && dist2(b.x, b.y, p.x, p.y) < (b.r * 0.75 + p.r * 0.55) ** 2) {
        if (p.inv <= 0 && p.dashT <= 0) { b.life = 0; this.hurtPlayer(1); }
      }
    }
  },

  updateBeams(dt) {
    const p = this.player;
    for (const b of this.beams) {
      b.t += dt;
      const firing = b.t > b.warn;
      b.ang += b.rot * dt * (firing ? 1 : 0.25);
      if (firing && !b.fired) { b.fired = true; SFX.laser(); Fx.shake(0.3); }
      if (firing && p.alive) {
        const ox = b.owner.x, oy = b.owner.y, ca = Math.cos(b.ang), sa = Math.sin(b.ang);
        const dx = p.x - ox, dy = p.y - oy, along = dx * ca + dy * sa, perp = Math.abs(-dx * sa + dy * ca);
        if (along > 0 && perp < b.w * 0.45 + p.r * 0.4) this.hurtPlayer(1);
        if (Math.random() < dt * 20) { const d = rand(100, 1400); Grid.push(ox + ca * d, oy + sa * d, 90, 160); }
      }
    }
    this.beams = this.beams.filter(b => b.t < b.warn + b.life && !b.owner.dead);
  },

  updateNovas(dt) {
    const s = this.player.stats;
    for (const n of this.novas) {
      n.t += dt;
      n.r = n.max * easeOutCubic(Math.min(1, n.t / n.dur));
      for (const b of this.ebullets) if (b.life > 0 && dist2(b.x, b.y, n.x, n.y) < n.r * n.r) { b.life = 0; Particles.burst(b.x, b.y, COL.player, 3, 200, 0.3); }
      for (const e of this.enemies) {
        if (e.dead || n.hit.has(e.id) || dist2(e.x, e.y, n.x, n.y) > (n.r + e.r) ** 2) continue;
        n.hit.add(e.id);
        const a = angTo(n.x, n.y, e.x, e.y);
        e.hit(s.novaDmg * s.damage * (e.d.boss ? 1.6 : 1), Math.cos(a) * 3, Math.sin(a) * 3, false);
      }
    }
    this.novas = this.novas.filter(n => n.t < n.dur + 0.1);
  },

  updatePickups(dt) {
    const p = this.player, mag = p.stats.magnet;
    for (const k of this.pickups) {
      k.t += dt; k.spin += dt * 3;
      const d2 = dist2(k.x, k.y, p.x, p.y);
      if (p.alive && k.t > 0.3 && (this.vacuum || d2 < mag * mag)) {
        const a = angTo(k.x, k.y, p.x, p.y), sp = this.vacuum ? 1000 : 700, f = Math.min(1, dt * 9);
        k.vx += (Math.cos(a) * sp - k.vx) * f; k.vy += (Math.sin(a) * sp - k.vy) * f;
      } else { const f = Math.pow(0.04, dt); k.vx *= f; k.vy *= f; }
      k.x = clamp(k.x + k.vx * dt, 8, W - 8); k.y = clamp(k.y + k.vy * dt, 8, H - 8);
      if (p.alive && d2 < (p.r + 14) ** 2) {
        k.gone = true;
        if (k.kind === 'shard') {
          const was = p.nova;
          p.nova = Math.min(100, p.nova + 2.6 * p.stats.novaGain);
          this.score += 10;
          SFX.pickup(this.pickupChain++); this.pickupT = 0.5;
          Particles.glow(p.x, p.y, 0, 0, COL.shard, 18, 0.2);
          if (was < 100 && p.nova >= 100) { Particles.text(p.x, p.y - 44, 'NOVA READY', COL.player, 20, 1.2); SFX.heal(); }
        } else if (k.kind === 'life') {
          this.gainLife();
        } else {
          p.hp = Math.min(p.maxHp, p.hp + 1);
          SFX.heal(); Particles.text(p.x, p.y - 40, '+1 LIFE', COL.def, 20, 1.1);
          Particles.ring(p.x, p.y, 10, 70, COL.heart, 0.4, 3);
        }
      }
      if (k.t > 14 && !this.vacuum && k.kind !== 'life') k.gone = true; // extra-life hearts never fade
    }
  },

  updateBossDeath(rdt) {
    const bd = this.bossDying;
    if (!bd) return;
    bd.t += rdt;
    while (bd.n * 0.14 < Math.min(bd.t, 1.6)) {
      bd.n++;
      const x = bd.x + rand(-110, 110), y = bd.y + rand(-110, 110);
      Particles.explosion(x, y, pick([bd.c, '#ffffff', COL.ebullet2]), rand(0.8, 1.8));
      Grid.push(x, y, 300, 600); Fx.shake(0.35); SFX.explode(1.5);
    }
    if (bd.t > 2.6) {
      this.bossDying = null;
      if (bd.final) this.win(); else { this.toSpawn = 0; this.waveClear(); }
    }
  },
};

const SKIP = 99, SKIP_BTN = { x: W / 2 - 190, y: 702, w: 380, h: 44 };
const inRect = (q, b) => q.x > b.x && q.x < b.x + b.w && q.y > b.y && q.y < b.y + b.h;
const TITLE_SET_BTN = { x: W / 2 - 125, y: 800, w: 250, h: 44 }, PAUSE_SET_BTN = { x: W / 2 - 125, y: H / 2 + 118, w: 250, h: 44 };

// ---------- Touch-screen menus ----------
// Fingers need bigger targets than a mouse, and there are no keys for "restart" or "back to title".
const TITLE_SET_BTN_TOUCH = { x: W / 2 - 170, y: 790, w: 340, h: 62 };
const titleSetBtn = () => (Input.touch ? TITLE_SET_BTN_TOUCH : TITLE_SET_BTN);
const PAUSE_TOUCH = [
  { id: 'resume', label: 'RESUME', x: W / 2 - 300, y: H / 2 + 112, w: 288, h: 60 },
  { id: 'restart', label: 'RESTART', x: W / 2 + 12, y: H / 2 + 112, w: 288, h: 60 },
  { id: 'settings', label: 'SETTINGS', x: W / 2 - 300, y: H / 2 + 186, w: 288, h: 60 },
  { id: 'title', label: 'MAIN MENU', x: W / 2 + 12, y: H / 2 + 186, w: 288, h: 60 },
];
const END_MENU_BTN = { x: W / 2 - 150, y: 722, w: 300, h: 58 };
// Like inRect, but forgiving around the edges when the pointer is a finger.
const hitRect = (q, b, pad = 14) => { const m = Input.touch ? pad : 0; return q.x > b.x - m && q.x < b.x + b.w + m && q.y > b.y - m && q.y < b.y + b.h + m; };
// On small touch screens the menus are drawn magnified around the screen centre (see render()).
function uiZoom(state = G.state) {
  const z = Pad.zoom;
  if (z === 1) return 1;
  switch (state) {
    case 'upgrade': return Math.min(z, 1.18);
    case 'settings': return Math.min(z, 1.2);
    case 'paused': case 'over': return z;
    case 'win': return Math.min(z, 1.08);
    default: return 1;
  }
}
// A click or tap, converted into the coordinates the current menu is laid out in.
function uiPoint(p) {
  if (!p) return null;
  const z = uiZoom();
  return { x: W / 2 + (p.x - W / 2) / z, y: H / 2 + (p.y - H / 2) / z };
}
const SETTINGS_ITEMS = [
  { id: 'fullscreen', type: 'toggle', label: 'Fullscreen', desc: 'Fill the whole screen. F11 switches it at any time.', tdesc: 'Fill the whole screen and hold it sideways.' },
  { id: 'master', type: 'slider', label: 'Master volume', desc: 'Overall loudness. M mutes everything at any time.', tdesc: 'Overall loudness.' },
  { id: 'music', type: 'slider', label: 'Music volume', desc: 'Loudness of the soundtrack.' },
  { id: 'sfx', type: 'slider', label: 'Sound effects', desc: 'Loudness of shots, explosions and pickups.' },
  { id: 'shake', type: 'choice', label: 'Screen shake', options: [[0, 'OFF'], [0.5, 'LOW'], [1, 'FULL']], desc: 'How hard the screen rattles on impacts.' },
  { id: 'bloom', type: 'toggle', label: 'Glow effects', desc: 'The neon bloom. Turn it off if the game runs slowly.' },
  { id: 'autoFire', type: 'toggle', label: 'Auto-fire', desc: 'Fire constantly without holding the mouse button. F switches it mid-game.', tdesc: 'For mouse players. On a touch screen your ship always fires on its own.' },
];
// Settings layout: rows on the left, each row's control (centred on ctrlX, or the slider bar) on the right.
const SET = { x: 400, w: 800, y0: 222, rh: 62, ctrlX: 1020, barX: 880, barW: 220 };
const SET_BACK = { x: W / 2 - 125, y: SET.y0 + SETTINGS_ITEMS.length * SET.rh + 12, w: 250, h: 46 };

document.addEventListener('visibilitychange', () => { if (document.hidden) { Input.releaseTouches(); if (G.state === 'play') G.setState('paused'); } });
// If fullscreen is left mid-fight (Esc where it cannot be captured, or F11), don't leave the player exposed.
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && G.state === 'play') G.setState('paused'); });

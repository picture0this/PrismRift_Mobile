'use strict';
// Procedural audio: every sound and the soundtrack are synthesized with WebAudio.
const AudioSys = (() => {
  let ac = null, master = null, sfxBus = null, musicBus = null, noiseBuf = null;
  let muted = false;
  try { muted = localStorage.getItem('prismrift.muted') === '1'; } catch (e) { /* storage blocked */ }
  const last = {};

  // Bus gains from the saved settings (the defaults give the original mix).
  function volumes() {
    const s = typeof Settings !== 'undefined' ? Settings.v : { master: 0.8, music: 0.7, sfx: 0.8 };
    return { master: muted ? 0 : 0.94 * s.master, sfx: 0.75 * s.sfx, music: 0.43 * s.music };
  }
  function applyVolumes() {
    if (!ac) return;
    const v = volumes(), t = ac.currentTime;
    master.gain.setTargetAtTime(v.master, t, 0.03);
    sfxBus.gain.setTargetAtTime(v.sfx, t, 0.03);
    musicBus.gain.setTargetAtTime(v.music, t, 0.03);
  }

  function init() {
    if (ac) { if (ac.state !== 'running') ac.resume().catch(() => {}); return; } // phones suspend or interrupt audio often
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ac = new AC();
    const v = volumes();
    master = ac.createGain();
    master.gain.value = v.master;
    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 10; comp.ratio.value = 5;
    master.connect(comp); comp.connect(ac.destination);
    sfxBus = ac.createGain(); sfxBus.gain.value = v.sfx; sfxBus.connect(master);
    musicBus = ac.createGain(); musicBus.gain.value = v.music; musicBus.connect(master);
    noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }

  function throttle(name, ms) {
    const n = performance.now();
    if (last[name] && n - last[name] < ms) return false;
    last[name] = n; return true;
  }

  function toneAt(t, f0, f1, dur, type, vol, dest) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest);
    o.start(t); o.stop(t + dur + 0.03);
  }
  function tone(f0, f1, dur, type = 'square', vol = 0.2, delay = 0) {
    if (!ac) return;
    toneAt(ac.currentTime + delay, f0, f1, dur, type, vol, sfxBus);
  }
  function noiseAt(t, dur, vol, fType, f0, f1, q, dest) {
    const s = ac.createBufferSource(); s.buffer = noiseBuf;
    const f = ac.createBiquadFilter(); f.type = fType; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ac.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(dest);
    s.start(t, Math.random() * 0.6); s.stop(t + dur + 0.03);
  }
  function noise(dur, vol, fType, f0, f1, delay = 0, q = 1) {
    if (!ac) return;
    noiseAt(ac.currentTime + delay, dur, vol, fType, f0, f1, q, sfxBus);
  }
  const semi = (f, s) => f * Math.pow(2, s / 12);

  const sfx = {
    shoot() { if (!ac || !throttle('shoot', 60)) return; tone(900 + Math.random() * 90, 240, 0.07, 'square', 0.035); },
    hit() { if (!ac || !throttle('hit', 35)) return; noise(0.05, 0.12, 'highpass', 3200, 1600); tone(320, 130, 0.05, 'triangle', 0.07); },
    explode(size = 1) {
      if (!ac || !throttle('explode', 45)) return;
      noise(0.28 + 0.12 * size, 0.32, 'lowpass', 2600, 70); tone(150, 40, 0.25 * size + 0.05, 'sine', 0.28);
    },
    bigExplode() { noise(1.2, 0.6, 'lowpass', 3200, 40); tone(90, 24, 1.1, 'sine', 0.5); tone(180, 30, 0.9, 'sawtooth', 0.12); },
    playerHit() { noise(0.45, 0.5, 'lowpass', 1600, 60); tone(210, 45, 0.45, 'sawtooth', 0.22); },
    pickup(p = 0) { if (!ac || !throttle('pickup', 28)) return; const f = semi(660, Math.min(p, 24)); tone(f, f * 1.5, 0.08, 'sine', 0.08); },
    dash() { noise(0.26, 0.22, 'bandpass', 500, 3400, 0, 2); tone(220, 660, 0.12, 'sine', 0.05); },
    nova() { noise(1.3, 0.5, 'bandpass', 180, 5000, 0, 1.4); tone(110, 880, 0.6, 'sawtooth', 0.14); tone(55, 28, 1.1, 'sine', 0.5); },
    spawn() { if (!ac || !throttle('spawn', 70)) return; tone(180, 620, 0.3, 'sine', 0.04); },
    enemyShoot() { if (!ac || !throttle('eshoot', 75)) return; tone(540, 270, 0.12, 'triangle', 0.05); },
    charge() { if (!ac || !throttle('charge', 120)) return; tone(300, 950, 0.4, 'sawtooth', 0.035); },
    wave() { [0, 4, 7, 12].forEach((s, i) => tone(semi(330, s), semi(330, s), 0.28, 'square', 0.06, i * 0.085)); },
    clear() { [0, 7, 12, 16, 19].forEach((s, i) => tone(semi(440, s), semi(440, s), 0.3, 'triangle', 0.1, i * 0.07)); },
    select() { tone(523, 1046, 0.16, 'triangle', 0.14); tone(784, 1568, 0.22, 'sine', 0.09, 0.06); },
    deny() { if (!ac || !throttle('deny', 150)) return; tone(190, 140, 0.14, 'sawtooth', 0.09); tone(150, 110, 0.18, 'sawtooth', 0.09, 0.09); },
    hover() { if (!ac || !throttle('hover', 60)) return; tone(1250, 1250, 0.035, 'sine', 0.035); },
    heal() { [0, 4, 7].forEach((s, i) => tone(semi(523, s), semi(1046, s), 0.22, 'sine', 0.09, i * 0.07)); },
    bossRoar() { tone(62, 30, 1.7, 'sawtooth', 0.3); tone(65, 28, 1.7, 'sawtooth', 0.3); noise(1.6, 0.3, 'lowpass', 700, 50); },
    laser() { tone(150, 120, 1.0, 'sawtooth', 0.1); noise(1.0, 0.1, 'bandpass', 2200, 900, 0, 4); },
    warn() { if (!ac || !throttle('warn', 250)) return; tone(880, 880, 0.08, 'square', 0.045); tone(880, 880, 0.08, 'square', 0.045, 0.13); },
    gameOver() { [12, 7, 3, 0, -5].forEach((s, i) => tone(semi(220, s), semi(216, s), 0.45, 'triangle', 0.13, i * 0.22)); },
    victory() { [0, 4, 7, 12, 16, 19, 24].forEach((s, i) => tone(semi(392, s), semi(392, s), 0.4, 'square', 0.07, i * 0.1)); },
  };

  // ---- Music: a small synthwave sequencer with three intensities ----
  const music = { on: false, step: 0, next: 0, timer: null, intensity: 0, bpm: 108 };
  const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
  const PROG = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]];       // Am F C G
  const BOSS = [[57, 60, 64], [58, 62, 65], [57, 60, 64], [56, 60, 63]];       // Am Bb Am Ab+

  function mnote(m, t, dur, type, vol, cutoff) {
    const o = ac.createOscillator(), g = ac.createGain(), f = ac.createBiquadFilter();
    o.type = type; o.frequency.value = mtof(m);
    f.type = 'lowpass'; f.frequency.value = cutoff; f.Q.value = 3;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(f); f.connect(g); g.connect(musicBus);
    o.start(t); o.stop(t + dur + 0.05);
  }
  function kick(t) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.frequency.setValueAtTime(160, t); o.frequency.exponentialRampToValueAtTime(38, t + 0.16);
    g.gain.setValueAtTime(0.85, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
    o.connect(g); g.connect(musicBus); o.start(t); o.stop(t + 0.3);
  }
  function step(s, t) {
    const sx = 60 / music.bpm / 4, I = music.intensity;
    const pos = s % 16, chord = (I >= 2 ? BOSS : PROG)[Math.floor(s / 16) % 4];
    if (pos % 2 === 0) mnote(chord[0] - 24 + (pos % 4 === 2 ? 12 : 0), t, sx * 1.8, 'sawtooth', I === 0 ? 0.1 : 0.17, I >= 2 ? 1000 : 650);
    if (I >= 1 || pos % 2 === 0) {
      const n = chord[[0, 1, 2, 1][pos % 4]] + 12 + (Math.floor(pos / 4) % 2 ? 12 : 0);
      mnote(n, t, sx * 0.9, 'square', I === 0 ? 0.022 : 0.032, I === 0 ? 1600 : 2600);
    }
    if (pos === 0) chord.forEach(m => mnote(m, t, sx * 15, 'triangle', 0.045, 1300));
    if (I >= 1) {
      if (pos % 4 === 0) kick(t);
      if (pos % 4 === 2) noiseAt(t, 0.05, 0.07, 'highpass', 8000, 6000, 1, musicBus);
      if (I >= 2 && pos % 2 === 1) noiseAt(t, 0.03, 0.035, 'highpass', 9000, 7000, 1, musicBus);
      if (pos === 4 || pos === 12) noiseAt(t, 0.16, 0.16, 'bandpass', 1800, 900, 0.8, musicBus);
    }
  }
  function tick() {
    if (!ac || !music.on) return;
    const sx = 60 / music.bpm / 4;
    if (music.next < ac.currentTime - 0.05) music.next = ac.currentTime + 0.03;
    while (music.next < ac.currentTime + 0.12) {
      step(music.step, music.next);
      music.next += sx; music.step++;
    }
  }

  return {
    sfx, init,
    startMusic() {
      if (!ac || music.on) return;
      music.on = true; music.next = ac.currentTime + 0.05; music.step = 0;
      music.timer = setInterval(tick, 25);
    },
    setIntensity(i) { music.intensity = i; music.bpm = i >= 2 ? 124 : i === 1 ? 114 : 100; },
    toggleMute() {
      muted = !muted;
      try { localStorage.setItem('prismrift.muted', muted ? '1' : '0'); } catch (e) { /* storage blocked */ }
      applyVolumes();
    },
    applyVolumes,
    get muted() { return muted; },
  };
})();
const SFX = AudioSys.sfx;

// Töne und Musik, alles im Code erzeugt (keine Dateien)
'use strict';

const Sound = {
  ac: null, master: null, sfxBus: null, musicBus: null, muted: false, noiseBuf: null,
  music: null, lastPlay: {},
  init() {
    if (this.ac) return;
    try {
      this.ac = new (window.AudioContext || window.webkitAudioContext)();
    } catch (e) { return; }
    const ac = this.ac;
    this.master = ac.createGain(); this.master.gain.value = this.muted ? 0 : 0.8; this.master.connect(ac.destination);
    this.sfxBus = ac.createGain(); this.sfxBus.gain.value = 0.55; this.sfxBus.connect(this.master);
    this.musicBus = ac.createGain(); this.musicBus.gain.value = 0.22; this.musicBus.connect(this.master);
    const len = ac.sampleRate;
    this.noiseBuf = ac.createBuffer(1, len, ac.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  },
  setMuted(m) { this.muted = m; if (this.master) this.master.gain.value = m ? 0 : 0.8; },

  tone(freq, dur, type = 'square', vol = 0.3, slide = 0, delay = 0) {
    const ac = this.ac; if (!ac) return;
    const t = ac.currentTime + delay;
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.sfxBus); o.start(t); o.stop(t + dur + 0.02);
  },
  noise(dur, vol = 0.3, filt = 1200, type = 'lowpass', delay = 0, q = 1) {
    const ac = this.ac; if (!ac) return;
    const t = ac.currentTime + delay;
    const s = ac.createBufferSource(); s.buffer = this.noiseBuf;
    const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = filt; f.Q.value = q;
    const g = ac.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.sfxBus); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
  },

  play(name) {
    if (!this.ac || this.muted) return;
    const now = performance.now();
    if (this.lastPlay[name] && now - this.lastPlay[name] < 40) return;   // nicht 20 gleiche Töne auf einmal
    this.lastPlay[name] = now;
    const S = SFX[name]; if (S) S(this);
  },

  // ---- Musik: ruhige Akkordfolgen, je Ort anders ----
  startMusic(kind) {
    if (!this.ac) return;
    if (this.music && this.music.kind === kind) return;
    this.stopMusic();
    const tracks = {
      camp:   { bpm: 76, wave: 'triangle', root: 57, chords: [[0, 4, 7], [-3, 0, 4], [5, 9, 12], [7, 11, 14]], arp: true, bass: true },
      dungeon:{ bpm: 64, wave: 'sine',     root: 45, chords: [[0, 3, 7], [-4, 0, 3], [-2, 2, 5], [-5, -2, 2]], arp: true, bass: true, dark: true },
      boss:   { bpm: 132, wave: 'sawtooth', root: 40, chords: [[0, 3, 7], [1, 4, 8], [0, 3, 7], [-2, 2, 5]], arp: true, bass: true, drums: true },
      menu:   { bpm: 70, wave: 'triangle', root: 52, chords: [[0, 4, 7], [5, 9, 12], [-3, 0, 4], [7, 11, 14]], arp: true },
    };
    const tr = tracks[kind]; if (!tr) return;
    const m = { kind, step: 0, next: this.ac.currentTime + 0.1, tr, timer: null };
    const beat = 60 / tr.bpm / 2;
    const midi = n => 440 * Math.pow(2, (n - 69) / 12);
    const sched = () => {
      const ac = this.ac;
      while (m.next < ac.currentTime + 0.3) {
        const bar = Math.floor(m.step / 8) % tr.chords.length, sub = m.step % 8;
        const ch = tr.chords[bar];
        const t = m.next;
        const note = (n, dur, vol, type, oct = 0) => {
          const o = ac.createOscillator(), g = ac.createGain();
          o.type = type; o.frequency.value = midi(tr.root + n + oct);
          g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
          o.connect(g); g.connect(this.musicBus); o.start(t); o.stop(t + dur + 0.05);
        };
        if (sub === 0) ch.forEach(n => note(n, beat * 8, tr.dark ? 0.05 : 0.04, tr.dark ? 'sine' : 'triangle', 12));
        if (tr.bass && (sub === 0 || sub === 4 || (tr.drums && sub % 2 === 0))) note(ch[0], beat * 1.8, 0.11, tr.drums ? 'square' : 'triangle', -12);
        if (tr.arp && (tr.drums || sub % 2 === 0)) {
          const seq = [0, 1, 2, 1, 2, 0, 2, 1];
          if (!tr.dark || Math.random() < 0.7) note(ch[seq[sub]], beat * 1.5, tr.drums ? 0.035 : 0.05, tr.wave, 24);
        }
        if (tr.drums) {
          if (sub % 4 === 0) { this.drum(t, 'kick'); }
          if (sub % 4 === 2) { this.drum(t, 'snare'); }
        }
        m.step++; m.next += beat;
      }
    };
    sched();
    m.timer = setInterval(sched, 100);
    this.music = m;
  },
  drum(t, kind) {
    const ac = this.ac;
    if (kind === 'kick') {
      const o = ac.createOscillator(), g = ac.createGain();
      o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.15);
      g.gain.setValueAtTime(0.25, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      o.connect(g); g.connect(this.musicBus); o.start(t); o.stop(t + 0.2);
    } else {
      const s = ac.createBufferSource(); s.buffer = this.noiseBuf;
      const f = ac.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 1500;
      const g = ac.createGain(); g.gain.setValueAtTime(0.12, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      s.connect(f); f.connect(g); g.connect(this.musicBus); s.start(t); s.stop(t + 0.15);
    }
  },
  stopMusic() { if (this.music) { clearInterval(this.music.timer); this.music = null; } },
};

const SFX = {
  click: s => s.tone(660, 0.06, 'square', 0.12),
  swing: s => s.noise(0.12, 0.25, 2200, 'bandpass', 0, 0.8),
  heavy: s => { s.noise(0.2, 0.35, 900, 'bandpass'); s.tone(110, 0.15, 'square', 0.12, -40); },
  hit: s => { s.noise(0.08, 0.3, 1800); s.tone(180, 0.07, 'square', 0.12, -80); },
  crit: s => { s.noise(0.1, 0.35, 2600); s.tone(520, 0.1, 'square', 0.12, -200); },
  shoot: s => { s.tone(900, 0.08, 'triangle', 0.15, -500); s.noise(0.05, 0.12, 4000, 'highpass'); },
  magic: s => { s.tone(440, 0.25, 'sine', 0.18, 440); s.tone(660, 0.2, 'triangle', 0.08, 300, 0.03); },
  fire: s => { s.noise(0.35, 0.3, 700); s.tone(160, 0.3, 'sawtooth', 0.08, -60); },
  boom: s => { s.noise(0.6, 0.55, 400); s.tone(70, 0.5, 'sine', 0.4, -30); },
  frost: s => { s.noise(0.4, 0.25, 5000, 'highpass'); s.tone(1200, 0.3, 'sine', 0.1, 600); },
  heal: s => { s.tone(523, 0.3, 'sine', 0.15, 0); s.tone(659, 0.3, 'sine', 0.12, 0, 0.08); s.tone(784, 0.4, 'sine', 0.12, 0, 0.16); },
  holy: s => { s.tone(392, 0.5, 'triangle', 0.15, 392); s.noise(0.4, 0.15, 3000, 'bandpass'); },
  roar: s => { s.noise(0.6, 0.45, 300, 'lowpass', 0, 3); s.tone(90, 0.6, 'sawtooth', 0.15, -30); },
  howl: s => { s.tone(500, 0.8, 'sine', 0.15, 300); s.tone(500, 0.8, 'triangle', 0.06, 280, 0.05); },
  shift: s => { s.noise(0.3, 0.25, 1200, 'bandpass'); s.tone(200, 0.3, 'triangle', 0.15, 300); },
  dash: s => s.noise(0.15, 0.2, 3000, 'highpass'),
  coin: s => { s.tone(1320, 0.07, 'square', 0.08); s.tone(1760, 0.12, 'square', 0.08, 0, 0.06); },
  chest: s => { s.tone(330, 0.12, 'square', 0.12); s.tone(440, 0.12, 'square', 0.12, 0, 0.1); s.tone(660, 0.25, 'square', 0.12, 0, 0.2); },
  hurt: s => { s.tone(220, 0.18, 'sawtooth', 0.2, -120); s.noise(0.1, 0.2, 1000); },
  down: s => { s.tone(330, 0.6, 'triangle', 0.2, -250); },
  revive: s => { s.tone(392, 0.2, 'sine', 0.15); s.tone(523, 0.2, 'sine', 0.15, 0, 0.1); s.tone(784, 0.5, 'sine', 0.15, 0, 0.2); },
  die: s => { s.noise(0.25, 0.25, 600); s.tone(150, 0.25, 'square', 0.08, -90); },
  enemyShoot: s => s.tone(380, 0.12, 'square', 0.08, -150),
  portal: s => { s.tone(220, 1.2, 'sine', 0.2, 660); s.tone(330, 1.2, 'triangle', 0.08, 990, 0.1); },
  stairs: s => { for (let i = 0; i < 4; i++) s.tone(400 - i * 60, 0.12, 'square', 0.1, 0, i * 0.1); },
  buy: s => { s.tone(880, 0.08, 'square', 0.1); s.tone(1320, 0.15, 'square', 0.1, 0, 0.07); },
  upgrade: s => { s.noise(0.15, 0.3, 2500, 'bandpass'); [523, 659, 784, 1046].forEach((f, i) => s.tone(f, 0.2, 'square', 0.08, 0, 0.06 * i)); },
  deny: s => s.tone(140, 0.2, 'square', 0.12),
  bossDie: s => { s.noise(1.5, 0.5, 300); s.tone(100, 1.5, 'sawtooth', 0.2, -60); [392, 523, 659, 784].forEach((f, i) => s.tone(f, 0.5, 'triangle', 0.12, 0, 0.6 + i * 0.12)); },
  telegraph: s => s.tone(260, 0.25, 'sawtooth', 0.06, 120),
  slam: s => { s.noise(0.5, 0.5, 250); s.tone(55, 0.4, 'sine', 0.4, -20); },
  potion: s => { s.tone(300, 0.1, 'sine', 0.15, 400); s.tone(500, 0.25, 'sine', 0.12, 300, 0.1); },
};

// Effekte: Partikel, Schadenszahlen, Hiebe, Ringe, Wackeln (nur Optik, läuft bei jedem Spieler selbst)
'use strict';

const FX = {
  parts: [], nums: [], slashes: [], rings: [], beams: [], shake: 0, flash: 0, flashCol: '#fff',
  clear() { this.parts.length = this.nums.length = this.slashes.length = this.rings.length = this.beams.length = 0; this.shake = 0; },

  burst(x, y, col, n = 10, spd = 120, life = 0.5, size = 2.5, opts = {}) {
    for (let i = 0; i < n; i++) {
      const a = opts.dir !== undefined ? opts.dir + rand(-(opts.spread || 0.6), opts.spread || 0.6) : rand(0, Math.PI * 2);
      const s = rand(spd * 0.3, spd);
      this.parts.push({ x, y, z: opts.z || 8, vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.7, vz: opts.up !== undefined ? rand(opts.up * 0.5, opts.up) : rand(20, 90),
        g: opts.grav !== undefined ? opts.grav : 260, life: rand(life * 0.6, life), max: life, col: Array.isArray(col) ? pick(col) : col, size: rand(size * 0.6, size), glow: opts.glow, drag: opts.drag || 2 });
    }
  },
  sparkle(x, y, col, n = 8, rad = 18) {
    for (let i = 0; i < n; i++) this.parts.push({ x: x + rand(-rad, rad), y: y + rand(-rad * 0.5, rad * 0.5), z: rand(0, 30), vx: 0, vy: 0, vz: rand(30, 70), g: 0, life: rand(0.5, 1), max: 1, col, size: rand(1.5, 3), glow: true, drag: 0 });
  },
  num(x, y, v, col = '#fff', big = false) {
    this.nums.push({ x: x + rand(-6, 6), y, z: 30, vz: 70, v: String(v), col, big, life: big ? 1.1 : 0.85, max: big ? 1.1 : 0.85 });
    if (this.nums.length > 80) this.nums.shift();
  },
  slash(x, y, a, r, arc, col = '#fff', w = 6) { this.slashes.push({ x, y, a, r, arc, col, w, life: 0.18, max: 0.18 }); },
  ring(x, y, r, col, life = 0.4, w = 4, fill = false) { this.rings.push({ x, y, r, col, life, max: life, w, fill }); },
  beam(x1, y1, x2, y2, col) { this.beams.push({ x1, y1, x2, y2, col, life: 0.3, max: 0.3 }); },
  addShake(s) { this.shake = Math.min(14, Math.max(this.shake, s)); },

  update(dt) {
    for (const p of this.parts) {
      p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vz -= p.g * dt;
      if (p.z < 0 && p.g > 0) { p.z = 0; p.vz *= -0.35; p.vx *= 0.6; p.vy *= 0.6; }
      const d = Math.exp(-p.drag * dt); p.vx *= d; p.vy *= d;
    }
    this.parts = this.parts.filter(p => p.life > 0);
    if (this.parts.length > 900) this.parts.splice(0, this.parts.length - 900);
    for (const n of this.nums) { n.life -= dt; n.z += n.vz * dt; n.vz *= Math.exp(-4 * dt); }
    this.nums = this.nums.filter(n => n.life > 0);
    for (const s of this.slashes) s.life -= dt; this.slashes = this.slashes.filter(s => s.life > 0);
    for (const r of this.rings) r.life -= dt; this.rings = this.rings.filter(r => r.life > 0);
    for (const b of this.beams) b.life -= dt; this.beams = this.beams.filter(b => b.life > 0);
    this.shake = Math.max(0, this.shake - dt * 30);
    this.flash = Math.max(0, this.flash - dt * 3);
  },

  // Bodeneffekte (unter den Figuren)
  drawGround(g) {
    for (const r of this.rings) {
      const t = 1 - r.life / r.max, rad = r.r * (0.3 + 0.7 * Math.sqrt(t));
      g.globalAlpha = (r.life / r.max) * 0.9;
      if (r.fill) { g.fillStyle = r.col; g.globalAlpha *= 0.35; g.beginPath(); g.ellipse(r.x, r.y, rad, rad * 0.6, 0, 0, 7); g.fill(); g.globalAlpha /= 0.35; }
      g.strokeStyle = r.col; g.lineWidth = r.w * (1 - t * 0.5);
      g.beginPath(); g.ellipse(r.x, r.y, rad, rad * 0.6, 0, 0, 7); g.stroke();
    }
    g.globalAlpha = 1;
  },
  // Effekte über den Figuren
  drawTop(g) {
    for (const s of this.slashes) {
      const t = 1 - s.life / s.max;
      g.globalAlpha = 1 - t;
      g.strokeStyle = s.col; g.lineCap = 'round';
      for (let k = 0; k < 3; k++) {
        g.lineWidth = s.w * (1 - k * 0.3);
        const rr = s.r * (0.75 + 0.1 * k + t * 0.15);
        g.beginPath(); g.ellipse(s.x, s.y - 12, rr, rr * 0.7, 0, s.a - s.arc / 2 + t * 0.4, s.a + s.arc / 2 + t * 0.4); g.stroke();
      }
    }
    g.globalAlpha = 1;
    for (const b of this.beams) {
      g.globalAlpha = b.life / b.max; g.strokeStyle = b.col; g.lineWidth = 4;
      g.beginPath(); g.moveTo(b.x1, b.y1 - 18); g.lineTo(b.x2, b.y2 - 18); g.stroke();
      g.lineWidth = 1.5; g.strokeStyle = '#fff'; g.stroke();
    }
    g.globalAlpha = 1;
    for (const p of this.parts) {
      g.globalAlpha = clamp(p.life / p.max * 1.5, 0, 1);
      g.fillStyle = p.col;
      const s = p.size;
      g.fillRect(Math.round(p.x - s / 2), Math.round(p.y - p.z - s / 2), Math.ceil(s), Math.ceil(s));
    }
    g.globalAlpha = 1;
  },
  // Zahlen in Bildschirmpixeln (scharf)
  drawNums(cam) {
    for (const n of this.nums) {
      const sx = (n.x - cam.x) * Z + canvas.width / 2, sy = (n.y - n.z - cam.y) * Z + canvas.height / 2;
      const t = n.life / n.max;
      ctx.globalAlpha = clamp(t * 2, 0, 1);
      const pop = n.big ? 1 + Math.max(0, (t - 0.8) * 3) : 1;
      txt(n.v, sx, sy, (n.big ? 20 : 14) * pop * (Z / 3 / DPR + 0.5), n.col, 'center');
    }
    ctx.globalAlpha = 1;
  },
};

// Ereignisse vom Host (oder lokal) in Effekte umsetzen
function applyEvent(e) {
  switch (e.k) {
    case 'sfx': Sound.play(e.n); break;
    case 'slash': FX.slash(e.x, e.y, e.a, e.r, e.arc, e.c, e.w || 6); break;
    case 'ring': FX.ring(e.x, e.y, e.r, e.c, e.l || 0.4, e.w || 4, e.f); break;
    case 'burst': FX.burst(e.x, e.y, e.c, e.n || 10, e.s || 120, e.l || 0.5, e.z || 2.5, { glow: e.gl, up: e.up, dir: e.dir, spread: e.sp, grav: e.gr }); break;
    case 'sparkle': FX.sparkle(e.x, e.y, e.c, e.n || 8, e.r || 18); break;
    case 'num': FX.num(e.x, e.y, e.v, e.c || '#fff', e.b); break;
    case 'beam': FX.beam(e.x1, e.y1, e.x2, e.y2, e.c); break;
    case 'shake': FX.addShake(e.s); break;
    case 'boom':
      FX.ring(e.x, e.y, e.r, e.c || '#ffb070', 0.45, 6, true);
      FX.burst(e.x, e.y, e.cs || ['#ffb070', '#ff7a3a', '#ffe08a', '#5a3a3a'], e.n || 26, e.r * 3.2, 0.7, 3.5, { up: 160 });
      FX.addShake(e.sh || 6); break;
    case 'toast': toast(e.m); break;
    case 'flash': FX.flash = 1; FX.flashCol = e.c || '#fff'; break;
  }
}

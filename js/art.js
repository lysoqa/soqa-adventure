// Grafiken: Heldenbilder laden, alles andere als Pixel-Art im Code zeichnen
'use strict';

const OUTLINE = '#1e0f19';
const IMG = {};          // Heldenbilder
const IMG_FLASH = {};    // weiße Version (Treffer-Blitz)
const SPR = {};          // erzeugte Sprites

function loadImages(done) {
  const names = ['krieger', 'kriegerin', 'schuetze', 'schuetzin', 'magier', 'magierin', 'heilpriester', 'heilpriesterin',
    'paladin', 'paladinin', 'druide', 'druidin', 'druidenbaer', 'druidenbaerin', 'druidenwolf', 'druidenwoelfin'];
  const animNames = typeof ANIM_META !== 'undefined' ? Object.keys(ANIM_META) : [];
  const staticNames = [...new Set(Object.values(ENEMIES).filter(d => d.img).map(d => d.img))];
  const lagerNames = ['waldlager.jpg', 'eldric.png', 'zelt.png', 'eiche.png', 'tanne.png', 'beerenbusch.png', 'borin.png', 'mira.png'];
  const kampfNames = typeof KAMPF_META !== 'undefined' ? Object.keys(KAMPF_META) : [];
  let left = names.length + animNames.length + staticNames.length + lagerNames.length + kampfNames.length;
  names.forEach(n => {
    const im = new Image();
    im.onload = () => {
      IMG[n] = im;
      IMG_FLASH[n] = tintCopy(im, '#ffffff');
      if (--left === 0) done();
    };
    im.onerror = () => { console.warn('Bild fehlt', n); if (--left === 0) done(); };
    im.src = 'assets/' + n + '.png';
  });
  // Animations-Blätter (Zeilen: idle, walk, evtl. shoot; je 8 Bilder)
  animNames.forEach(n => {
    const im = new Image();
    im.onload = () => {
      const m = ANIM_META[n];
      ANIM[n] = { img: im, flash: tintCopy(im, '#ffffff'), red: tintCopy(im, '#ff4a3a'), w: m.w, h: m.h, frames: m.frames, rows: m.rows };
      if (--left === 0) done();
    };
    im.onerror = () => { console.warn('Animation fehlt', n); if (--left === 0) done(); };
    im.src = 'assets/anim/' + n + '.png';
  });
  // Gegner als Einzelbild: wie ein Animations-Blatt mit nur einem Bild
  staticNames.forEach(n => {
    const im = new Image();
    im.onload = () => { ANIM[n] = { img: im, flash: tintCopy(im, '#ffffff'), red: tintCopy(im, '#ff4a3a'), w: im.width, h: im.height, frames: 1, rows: ['idle'], static: true }; if (--left === 0) done(); };
    im.onerror = () => { console.warn('Gegnerbild fehlt', n); if (--left === 0) done(); };
    im.src = 'assets/gegner/' + n + '.png';
  });
  // Kampf-Animationen (8 Bilder, eigene Zeiten, Ankerpunkt an den Füßen)
  kampfNames.forEach(n => {
    const im = new Image();
    im.onload = () => { KAMPF[n] = Object.assign({ img: im, flash: tintCopy(im, '#ffffff'), red: tintCopy(im, '#ff4a3a') }, KAMPF_META[n]); KAMPF[n].total = KAMPF[n].durs.reduce((a, b) => a + b, 0); KAMPF[n].pre = KAMPF[n].durs.slice(0, KAMPF[n].action).reduce((a, b) => a + b, 0); if (--left === 0) done(); };
    im.onerror = () => { console.warn('Kampfanimation fehlt', n); if (--left === 0) done(); };
    im.src = 'assets/kampf/' + n + '.png';
  });
  // Lager-Bilder (Waldlager-Karte, Eldric, Zelt, Bäume)
  lagerNames.forEach(f => {
    const im = new Image(), n = f.split('.')[0];
    im.onload = () => { IMG_LAGER[n] = im; if (--left === 0) done(); };
    im.onerror = () => { console.warn('Lagerbild fehlt', f); if (--left === 0) done(); };
    im.src = 'assets/lager/' + f;
  });
}
const ANIM = {};
const IMG_LAGER = {};
const KAMPF = {};
// Welches Kampf-Bild ist nach ms Millisekunden dran? -1 = Animation vorbei
function kampfFrameAt(K, ms) { let t = 0; for (let i = 0; i < K.frames; i++) { t += K.durs[i]; if (ms < t) return i; } return -1; }
// Kampf-Bild zeichnen: Füße bei 0,0, Körper so hoch wie bodyH
function drawKampfFrame(g, K, f, bodyH, variant) {
  const s = bodyH / K.bodyH;
  const src = variant === 'flash' ? K.flash : variant === 'red' ? K.red : K.img;
  g.drawImage(src, f * K.w, 0, K.w, K.h, -K.ax * s, -K.ay * s, K.w * s, K.h * s);
}
// Ein Bild aus einem Animations-Blatt zeichnen (Füße unten in der Mitte bei 0,0)
function drawAnimFrame(g, A, row, frame, h, variant) {
  let r = A.rows.indexOf(row); if (r < 0) r = 0;
  const f = ((frame % A.frames) + A.frames) % A.frames;
  const s = h / A.h, w = A.w * s;
  const src = variant === 'flash' ? A.flash : variant === 'red' ? A.red : A.img;
  g.drawImage(src, f * A.w, r * A.h, A.w, A.h, -w / 2, -h, w, h);
}
function tintCopy(src, color) {
  const c = document.createElement('canvas'); c.width = src.width; c.height = src.height;
  const g = c.getContext('2d');
  g.drawImage(src, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = color; g.fillRect(0, 0, c.width, c.height);
  return c;
}

// --- Pixel-Sprite: mit Formen zeichnen, dann Kanten hart machen und dunklen Umriss ziehen ---
function makeCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function pixelSprite(w, h, fn, outline = true) {
  const c = makeCanvas(w + 2, h + 2), g = c.getContext('2d');
  g.translate(1, 1); fn(g); g.setTransform(1, 0, 0, 1, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height), a = d.data;
  for (let i = 3; i < a.length; i += 4) a[i] = a[i] > 100 ? 255 : 0;
  if (outline) {
    const W = c.width, H = c.height, solid = new Uint8Array(W * H);
    for (let i = 0; i < W * H; i++) solid[i] = a[i * 4 + 3] ? 1 : 0;
    const ol = [parseInt(OUTLINE.slice(1, 3), 16), parseInt(OUTLINE.slice(3, 5), 16), parseInt(OUTLINE.slice(5, 7), 16)];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x; if (solid[i]) continue;
      if ((x > 0 && solid[i - 1]) || (x < W - 1 && solid[i + 1]) || (y > 0 && solid[i - W]) || (y < H - 1 && solid[i + W])) {
        a[i * 4] = ol[0]; a[i * 4 + 1] = ol[1]; a[i * 4 + 2] = ol[2]; a[i * 4 + 3] = 255;
      }
    }
  }
  g.putImageData(d, 0, 0);
  c.flash = tintCopy(c, '#ffffff');
  return c;
}
// Zeichenhelfer
function ell(g, x, y, rx, ry, col) { g.fillStyle = col; g.beginPath(); g.ellipse(x, y, Math.max(0.5, rx), Math.max(0.5, ry), 0, 0, Math.PI * 2); g.fill(); }
function rect(g, x, y, w, h, col) { g.fillStyle = col; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); }
function poly(g, pts, col) { g.fillStyle = col; g.beginPath(); g.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]); g.closePath(); g.fill(); }
function line(g, x1, y1, x2, y2, w, col) { g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); }

// Farbpaletten je Gebiet
const TINTS = {
  gruft: { slime: ['#4fb0c6', '#2f7d9a', '#a6e6f0'], floor: ['#5b5468', '#544d61', '#4b4559', '#6a6279'], wallTop: '#352d40', wallFace: ['#2c2536', '#231d2c'], moss: '#4f6b45', accent: '#8c7fa8' },
  moor:  { slime: ['#8cc04f', '#5a8a2e', '#d2f0a0'], floor: ['#4d5a45', '#46523f', '#3e4938', '#5a6850'], wallTop: '#2c3528', wallFace: ['#28301f', '#20271a'], moss: '#6f9a42', accent: '#9ab86a' },
  glut:  { slime: ['#f08a3c', '#b4522a', '#ffd08a'], floor: ['#5e403c', '#563a36', '#4c3330', '#6c4a44'], wallTop: '#3a2224', wallFace: ['#33201f', '#2a1919'], moss: '#a0462e', accent: '#e07a3c' },
};

function buildSprites() {
  // ---------------- Gegner ----------------
  for (const tk in TINTS) {
    const [c1, c2, c3] = TINTS[tk].slime;
    SPR['schleim_' + tk] = [0, 1, 2, 3].map(f => {
      const s = Math.sin(f / 4 * Math.PI * 2);
      return pixelSprite(28, 22, g => {
        const rx = 12 * (1 + s * 0.12), ry = 8.5 * (1 - s * 0.14), cy = 21 - ry;
        ell(g, 14, cy, rx, ry, c2);
        ell(g, 14, cy - 1.5, rx - 1.5, ry - 2, c1);
        ell(g, 9.5, cy - ry * 0.45, 2.6, 1.8, c3);
        rect(g, 15, cy - 3, 2, 3, OUTLINE); rect(g, 20, cy - 3, 2, 3, OUTLINE);
        rect(g, 15, cy - 3, 1, 1, '#fff'); rect(g, 20, cy - 3, 1, 1, '#fff');
      });
    });
  }
  SPR.fledermaus = [0, 1, 2].map(f => pixelSprite(28, 18, g => {
    const wy = [-5, 0, 4][f];
    poly(g, [14, 9, 2, 6 + wy, 5, 10 + wy * 0.5, 8, 9, 11, 12], '#4a2f5c');
    poly(g, [14, 9, 26, 6 + wy, 23, 10 + wy * 0.5, 20, 9, 17, 12], '#4a2f5c');
    ell(g, 14, 10, 4.5, 4.5, '#6b4682');
    poly(g, [11, 7, 12, 3, 13.5, 7], '#6b4682'); poly(g, [14.5, 7, 16, 3, 17, 7], '#6b4682');
    rect(g, 15, 9, 2, 1, '#ff5a4a'); rect(g, 12, 9, 2, 1, '#ff5a4a');
  }));
  const skel = (f, bow, scarf) => pixelSprite(24, 32, g => {
    const lg = f % 2 ? 2 : -2;
    line(g, 10, 22, 9 + lg, 30, 2.4, '#d9d1bc'); line(g, 14, 22, 15 - lg, 30, 2.4, '#d9d1bc');
    rect(g, 9, 13, 7, 10, '#cfc6ae');
    for (let i = 0; i < 3; i++) rect(g, 9, 14 + i * 3, 7, 1, '#8f8670');
    if (scarf) rect(g, 8, 12, 9, 3, scarf);
    ell(g, 12.5, 8, 6, 5.5, '#ebe4d0'); rect(g, 10, 12, 6, 3, '#d9d1bc');
    rect(g, 13, 7, 2, 2, OUTLINE); rect(g, 16, 7, 2, 2, OUTLINE);
    if (bow) { g.strokeStyle = '#8a5a2b'; g.lineWidth = 2; g.beginPath(); g.arc(17, 18, 7, -1.2, 1.2); g.stroke(); line(g, 19.5, 11.5, 19.5, 24.5, 1, '#e8e0cc'); line(g, 15, 17, 18, 18, 2, '#d9d1bc'); }
    else { line(g, 16, 18, 22, 8, 2.5, '#9aa0a8'); rect(g, 15, 17, 4, 2, '#6b4b2a'); line(g, 7, 16, 9, 20, 2, '#d9d1bc'); }
  });
  SPR.skelett = [0, 1].map(f => skel(f, false, null));
  SPR.knochenschuetze = [0, 1].map(f => skel(f, true, '#8a2f3a'));
  const shroom = (f, cap, dots) => pixelSprite(24, 26, g => {
    const b = f ? 1 : 0;
    rect(g, 8, 13 + b, 8, 10 - b, '#efe2c4'); rect(g, 7, 22, 4, 3, '#efe2c4'); rect(g, 13, 22, 4, 3, '#efe2c4');
    rect(g, 13, 16 + b, 2, 2, OUTLINE); rect(g, 10, 16 + b, 2, 2, OUTLINE);
    ell(g, 12, 10 + b, 11, 7, cap); ell(g, 12, 8 + b, 9, 4, cap);
    rect(g, 4, 9 + b, 3, 3, dots); rect(g, 11, 5 + b, 3, 3, dots); rect(g, 17, 9 + b, 3, 2, dots);
  });
  SPR.pilzling_gruft = SPR.pilzling_moor = [0, 1].map(f => shroom(f, '#9a4fc0', '#f2d7ff'));
  SPR.pilzling_glut = [0, 1].map(f => shroom(f, '#d0402e', '#fff1d8'));
  const brute = (f, skin, cloth) => pixelSprite(40, 40, g => {
    const lg = f ? 2 : -2;
    rect(g, 11 + lg, 30, 7, 9, skin); rect(g, 22 - lg, 30, 7, 9, skin);
    ell(g, 20, 23, 14, 11, skin); rect(g, 9, 26, 22, 6, cloth);
    ell(g, 20, 12, 7, 6, skin); rect(g, 15, 14, 10, 3, '#3b2a20');
    rect(g, 17, 10, 2, 2, '#ffd24a'); rect(g, 22, 10, 2, 2, '#ffd24a');
    rect(g, 16, 15, 2, 3, '#f0ead6'); rect(g, 23, 15, 2, 3, '#f0ead6');
    line(g, 31, 26, 37, 8, 5, '#7a5230'); ell(g, 37, 8, 4, 5, '#5e3d22');
    ell(g, 6, 24, 4, 5, skin);
  });
  SPR.grobian_gruft = [0, 1].map(f => brute(f, '#8a9a7a', '#5b3a2a'));
  SPR.grobian_moor = [0, 1].map(f => brute(f, '#6f8f4f', '#4a3a2a'));
  SPR.grobian_glut = [0, 1].map(f => brute(f, '#b0705a', '#3a2020'));
  SPR.kultist = [0, 1].map(f => pixelSprite(24, 32, g => {
    const sw = f ? 1 : -1;
    poly(g, [12, 3, 21 + sw, 31, 3 - sw, 31], '#3a2050');
    poly(g, [12, 5, 18, 31, 6, 31], '#4f2b6b');
    ell(g, 12, 9, 5.5, 5.5, '#2a1638'); rect(g, 9, 9, 7, 4, '#120a18');
    rect(g, 10, 10, 2, 1, '#ff4fd0'); rect(g, 14, 10, 2, 1, '#ff4fd0');
    rect(g, 4, 19, 16, 2, '#c49a3a');
    ell(g, 20, 17, 3, 3, '#ff7ae0');
  }));
  SPR.irrlicht = [0, 1, 2].map(f => pixelSprite(16, 20, g => {
    const w = [0, 1, -1][f];
    poly(g, [8, 19, 4 + w, 10, 12 + w, 10], '#5fe0e8');
    ell(g, 8, 8, 6, 6, '#7ff0f0'); ell(g, 8, 8, 3.5, 3.5, '#e0ffff');
    rect(g, 6, 7, 1, 2, OUTLINE); rect(g, 9, 7, 1, 2, OUTLINE);
  }));
  SPR.puppe = [pixelSprite(26, 40, g => {
    rect(g, 12, 18, 3, 22, '#7a5230');
    line(g, 3, 20, 23, 20, 3, '#7a5230');
    ell(g, 13, 22, 8, 9, '#d8b860'); ell(g, 13, 22, 5, 6, '#e05a4f'); ell(g, 13, 22, 3, 3.5, '#f8e3b8'); ell(g, 13, 22, 1.2, 1.2, '#e05a4f');
    ell(g, 13, 8, 6, 6.5, '#d8b860'); rect(g, 10, 7, 2, 2, OUTLINE); rect(g, 15, 7, 2, 2, OUTLINE);
    line(g, 9, 3, 7, 1, 1.4, '#c0a050'); line(g, 16, 3, 19, 1, 1.4, '#c0a050');
  })];

  // ---------------- Bosse ----------------
  SPR.knochenkoenig = [0, 1].map(f => pixelSprite(64, 72, g => {
    const lg = f ? 3 : -3;
    poly(g, [20, 22, 44, 22, 52, 66, 12, 66], '#4b2560');
    poly(g, [22, 24, 42, 24, 47, 64, 17, 64], '#6a3585');
    line(g, 27, 50, 25 + lg, 70, 4, '#d9d1bc'); line(g, 37, 50, 39 - lg, 70, 4, '#d9d1bc');
    rect(g, 24, 25, 16, 22, '#cfc6ae');
    for (let i = 0; i < 5; i++) rect(g, 24, 27 + i * 4, 16, 1.5, '#8f8670');
    ell(g, 32, 15, 11, 10, '#ebe4d0'); rect(g, 26, 21, 12, 5, '#d9d1bc');
    rect(g, 27, 13, 4, 4, '#ff3a3a'); rect(g, 34, 13, 4, 4, '#ff3a3a');
    for (let i = 0; i < 4; i++) rect(g, 28 + i * 2.6, 23, 1.4, 3, OUTLINE);
    poly(g, [21, 7, 24, 0, 27, 5, 32, -1, 37, 5, 40, 0, 43, 7, 43, 9, 21, 9], '#f0b54a');
    rect(g, 30, 3, 4, 3, '#e0564f');
    line(g, 44, 34, 60, 6, 5, '#aab0b8'); line(g, 46, 30, 58, 9, 2, '#d8dde2'); rect(g, 41, 33, 8, 4, '#6b4b2a');
    line(g, 18, 30, 12, 42, 4, '#d9d1bc');
  }));
  SPR.moosgolem = [0, 1].map(f => pixelSprite(76, 70, g => {
    const lg = f ? 2 : -2;
    rect(g, 18 + lg, 50, 14, 19, '#6a6778'); rect(g, 44 - lg, 50, 14, 19, '#6a6778');
    ell(g, 38, 38, 27, 20, '#7d7a8c'); ell(g, 38, 34, 24, 15, '#908ca0');
    ell(g, 38, 20, 13, 10, '#7d7a8c');
    ell(g, 9, 40, 9, 12, '#6a6778'); ell(g, 67, 40, 9, 12, '#6a6778');
    ell(g, 30, 24, 14, 5, '#6f9a42'); ell(g, 48, 26, 10, 4, '#5a8034'); ell(g, 24, 40, 8, 4, '#6f9a42'); ell(g, 54, 44, 9, 4, '#6f9a42');
    rect(g, 31, 18, 5, 4, '#9cff7a'); rect(g, 41, 18, 5, 4, '#9cff7a');
    rect(g, 33, 26, 10, 3, '#3a3848');
    ell(g, 66, 12, 3, 3, '#e05a9a'); ell(g, 12, 18, 3, 3, '#f8e3b8');
  }));
  SPR.schattenhexe = [0, 1].map(f => pixelSprite(52, 70, g => {
    const sw = f ? 2 : -2;
    poly(g, [26, 20, 46 + sw, 64, 6 - sw, 64], '#2a1638');
    poly(g, [26, 22, 40, 62, 12, 62], '#4f2b6b');
    for (let i = 0; i < 5; i++) poly(g, [8 + i * 8 - sw, 62, 12 + i * 8, 69, 16 + i * 8 + sw, 62], '#2a1638');
    ell(g, 26, 22, 7, 7, '#c8b4d8'); rect(g, 22, 21, 3, 2, '#ff4fd0'); rect(g, 28, 21, 3, 2, '#ff4fd0');
    poly(g, [12, 16, 40, 16, 30, 12, 34, -1, 22, 11], '#2a1638'); rect(g, 12, 14, 28, 3, '#1a0e24');
    rect(g, 20, 12, 12, 2, '#9a4fc0');
    line(g, 44, 18, 46, 62, 3, '#5e3d22'); ell(g, 44, 15, 5, 5, '#ff7ae0'); ell(g, 44, 15, 2.5, 2.5, '#ffe0ff');
    line(g, 14, 32, 8, 42, 3, '#c8b4d8');
  }));

  // ---------------- NPCs im Lager ----------------
  const npc = (fn) => pixelSprite(30, 46, fn);
  SPR.schmied = npc(g => {
    rect(g, 8, 36, 5, 9, '#3b2a20'); rect(g, 16, 36, 5, 9, '#3b2a20');
    ell(g, 14.5, 28, 10, 10, '#a0522d'); rect(g, 8, 24, 13, 14, '#5b4a3a');
    ell(g, 14.5, 13, 7, 7, '#e8b48a'); ell(g, 14.5, 18, 7, 6, '#b5562a'); rect(g, 9, 9, 11, 3, '#7a3a1a');
    rect(g, 12, 12, 2, 2, OUTLINE); rect(g, 17, 12, 2, 2, OUTLINE);
    line(g, 24, 30, 27, 18, 3, '#6b4b2a'); rect(g, 23, 14, 7, 5, '#8a9098');
    ell(g, 5, 29, 3.5, 5, '#e8b48a');
  });
  SPR.haendlerin = npc(g => {
    poly(g, [15, 10, 27, 45, 3, 45], '#3f6b45'); poly(g, [15, 12, 23, 45, 7, 45], '#4f8a55');
    rect(g, 6, 30, 18, 3, '#c49a3a');
    ell(g, 15, 13, 7.5, 8, '#2f5535'); ell(g, 15, 15, 5, 5.5, '#f0c8a0');
    rect(g, 13, 15, 1.5, 2, OUTLINE); rect(g, 17, 15, 1.5, 2, OUTLINE); rect(g, 14, 19, 3, 1, '#c0605a');
    poly(g, [8, 11, 15, 3, 22, 11, 15, 8], '#2f5535');
    ell(g, 25, 33, 4, 5, '#8a5a2b'); rect(g, 23, 28, 4, 2, '#6b4b2a');
  });
  SPR.lehrmeister = npc(g => {
    poly(g, [15, 12, 26, 45, 4, 45], '#2f4a8a'); poly(g, [15, 14, 21, 45, 9, 45], '#3f62b0');
    rect(g, 6, 28, 18, 2, '#f0b54a');
    ell(g, 15, 13, 6.5, 6.5, '#eac0a0');
    poly(g, [9, 15, 21, 15, 18, 30, 15, 33, 12, 30], '#eeeeee');
    rect(g, 12, 11, 2, 2, OUTLINE); rect(g, 17, 11, 2, 2, OUTLINE);
    poly(g, [8, 9, 15, 0, 22, 9], '#2f4a8a'); rect(g, 7, 8, 16, 3, '#253a6e');
    line(g, 26, 12, 27, 45, 2.5, '#7a5230'); ell(g, 26, 10, 3.5, 3.5, '#7fd0ff');
  });
  SPR.statue = pixelSprite(36, 58, g => {
    rect(g, 2, 46, 32, 11, '#77728a'); rect(g, 4, 44, 28, 3, '#8e89a2');
    rect(g, 11, 36, 5, 9, '#9893ab'); rect(g, 20, 36, 5, 9, '#9893ab');
    rect(g, 9, 20, 18, 17, '#a39eb6'); ell(g, 18, 13, 7, 7, '#aaa5bd');
    poly(g, [3, 21, 9, 19, 9, 34, 6, 37, 3, 33], '#8e89a2');
    line(g, 29, 34, 33, 4, 3, '#b5b0c8');
    rect(g, 15, 12, 2, 2, '#6c6880'); rect(g, 20, 12, 2, 2, '#6c6880');
  });

  // ---------------- Lager-Objekte ----------------
  SPR.zelt = pixelSprite(64, 46, g => {
    poly(g, [32, 2, 62, 44, 2, 44], '#b5562a'); poly(g, [32, 2, 46, 44, 18, 44], '#d07a3a');
    poly(g, [32, 18, 40, 44, 24, 44], '#3b1c14');
    line(g, 32, 0, 32, 6, 2, '#6b4b2a'); rect(g, 31, 0, 6, 4, '#f0b54a');
  });
  SPR.zelt2 = pixelSprite(58, 42, g => {
    poly(g, [29, 2, 56, 40, 2, 40], '#4f6b8a'); poly(g, [29, 2, 42, 40, 16, 40], '#6a8ab0');
    poly(g, [29, 16, 36, 40, 22, 40], '#1c2433');
  });
  SPR.esse = pixelSprite(48, 46, g => {
    rect(g, 4, 14, 40, 31, '#5d5570'); rect(g, 6, 16, 36, 4, '#77708a');
    for (let y = 0; y < 3; y++) for (let x = 0; x < 4; x++) rect(g, 6 + x * 9 + (y % 2) * 4, 22 + y * 7, 7, 5, '#4a4457');
    rect(g, 14, 28, 20, 12, '#22101d'); ell(g, 24, 38, 9, 4, '#ff8a3a'); ell(g, 24, 38, 5, 2.5, '#ffd27a');
    rect(g, 16, 0, 16, 15, '#4a4457'); rect(g, 14, 0, 20, 3, '#5d5570');
  });
  SPR.amboss = pixelSprite(30, 20, g => {
    rect(g, 10, 10, 10, 9, '#3a3d45'); poly(g, [2, 3, 28, 3, 25, 10, 6, 10], '#5a5f6a'); rect(g, 2, 3, 26, 2, '#7a808c');
  });
  SPR.stand = pixelSprite(62, 52, g => {
    rect(g, 4, 18, 3, 33, '#6b4b2a'); rect(g, 55, 18, 3, 33, '#6b4b2a');
    rect(g, 2, 34, 58, 16, '#8a5a2b'); rect(g, 2, 34, 58, 3, '#a8743a');
    for (let i = 0; i < 6; i++) poly(g, [i * 10 + 1, 10, i * 10 + 11, 10, i * 10 + 11, 22, i * 10 + 6, 25, i * 10 + 1, 22], i % 2 ? '#f8e3b8' : '#4f8a55');
    rect(g, 0, 8, 62, 4, '#3f6b45');
    ell(g, 14, 31, 4, 4, '#e0564f'); ell(g, 24, 31, 4, 4, '#6db3e8'); ell(g, 34, 31, 4, 4, '#8fc46a'); rect(g, 42, 27, 12, 7, '#d8b860');
  });
  SPR.lagerfeuer = pixelSprite(30, 14, g => {
    line(g, 4, 10, 26, 5, 4, '#6b4b2a'); line(g, 4, 5, 26, 10, 4, '#7a5230');
    for (let i = 0; i < 7; i++) ell(g, 15 + Math.cos(i) * 12, 9 + Math.sin(i) * 4, 3, 2.4, '#77728a');
  });
  SPR.tanne = [0, 1].map(v => pixelSprite(46, 78, g => {
    rect(g, 20, 60, 7, 17, '#5e3d22');
    const cols = v ? ['#2f5a4a', '#3d7058', '#4f8a66'] : ['#2b5240', '#386650', '#4a7f5c'];
    for (let i = 0; i < 4; i++) {
      const y = 8 + i * 14, w = 9 + i * 6;
      poly(g, [23, y - 8, 23 + w, y + 16, 23 - w, y + 16], cols[0]);
      poly(g, [23, y - 6, 23 + w - 4, y + 13, 23 - w + 2, y + 13], cols[1]);
      poly(g, [21, y - 4, 23 - w + 6, y + 10, 18, y + 10], cols[2]);
    }
  }));
  SPR.fels = [0, 1].map(v => pixelSprite(v ? 26 : 34, v ? 18 : 22, g => {
    const w = v ? 26 : 34, h = v ? 18 : 22;
    ell(g, w / 2, h / 2 + 1, w / 2, h / 2 - 1, '#6a6778'); ell(g, w / 2 - 2, h / 2 - 2, w / 2 - 4, h / 2 - 4, '#8e89a2');
    ell(g, w / 2 - 4, h / 2 - 5, w / 4, 2.5, '#6f9a42');
  }));
  SPR.blume = ['#f8e3b8', '#e0564f', '#9a7cf0', '#f0b54a'].map(c => pixelSprite(6, 7, g => {
    rect(g, 2, 3, 1, 4, '#4f8a55'); rect(g, 1, 0, 3, 3, c); rect(g, 2, 1, 1, 1, '#f0b54a');
  }, false));
  SPR.busch = pixelSprite(30, 20, g => { ell(g, 15, 12, 14, 8, '#386650'); ell(g, 11, 9, 8, 6, '#4a7f5c'); ell(g, 20, 10, 6, 5, '#4a7f5c'); });
  SPR.bogen = pixelSprite(120, 112, g => {   // Steinbogen = Portal
    const stone = '#77728a', stone2 = '#8e89a2', dark = '#5d5570';
    rect(g, 4, 40, 22, 72, stone); rect(g, 94, 40, 22, 72, stone);
    g.strokeStyle = stone; g.lineWidth = 20; g.beginPath(); g.arc(60, 52, 46, Math.PI, 0); g.stroke();
    g.strokeStyle = stone2; g.lineWidth = 6; g.beginPath(); g.arc(60, 52, 52, Math.PI * 1.05, -0.05); g.stroke();
    for (let i = 0; i < 9; i++) { const a = Math.PI + i * Math.PI / 8; line(g, 60 + Math.cos(a) * 37, 52 + Math.sin(a) * 37, 60 + Math.cos(a) * 55, 52 + Math.sin(a) * 55, 1.2, dark); }
    for (let y = 48; y < 110; y += 10) { rect(g, 4, y, 22, 1.5, dark); rect(g, 94, y, 22, 1.5, dark); }
    rect(g, 50, 0, 20, 16, stone2); poly(g, [60, 3, 66, 8, 60, 13, 54, 8], '#f0b54a');
    ell(g, 16, 40, 10, 4, '#6f9a42'); ell(g, 100, 44, 9, 4, '#6f9a42'); ell(g, 36, 12, 12, 4, '#6f9a42');
    rect(g, 22, 44, 2, 22, '#6f9a42'); rect(g, 96, 48, 2, 30, '#6f9a42'); rect(g, 40, 10, 2, 18, '#6f9a42');
  });

  // ---------------- Dungeon-Objekte ----------------
  SPR.truhe = pixelSprite(26, 20, g => {
    rect(g, 1, 7, 24, 12, '#8a5a2b'); rect(g, 1, 2, 24, 7, '#a8743a'); rect(g, 1, 8, 24, 2, '#c49a3a');
    rect(g, 4, 2, 3, 17, '#c49a3a'); rect(g, 19, 2, 3, 17, '#c49a3a'); rect(g, 11, 7, 4, 5, '#f0b54a');
  });
  SPR.truheOffen = pixelSprite(26, 22, g => {
    rect(g, 1, 9, 24, 12, '#8a5a2b'); rect(g, 1, 0, 24, 6, '#6b4422'); rect(g, 3, 6, 20, 4, '#22101d');
    ell(g, 13, 8, 7, 2, '#f0b54a');
    rect(g, 4, 9, 3, 12, '#c49a3a'); rect(g, 19, 9, 3, 12, '#c49a3a');
  });
  SPR.gold = [0, 1, 2, 3].map(f => pixelSprite(8, 8, g => {
    const w = [3.5, 2.5, 1, 2.5][f];
    ell(g, 4, 4, w, 3.5, '#f0b54a'); if (w > 1.5) rect(g, 3, 2, 1, 3, '#ffe9a0');
  }));
  SPR.goldhaufen = pixelSprite(18, 12, g => {
    ell(g, 9, 8, 8, 4, '#c88a2a'); ell(g, 9, 6, 6, 3.5, '#f0b54a'); ell(g, 7, 4.5, 3, 2, '#ffe9a0');
    rect(g, 13, 2, 3, 3, '#f0b54a'); rect(g, 2, 5, 3, 3, '#f0b54a');
  });
  SPR.trank = pixelSprite(10, 14, g => {
    rect(g, 3, 0, 4, 3, '#8a5a2b'); rect(g, 4, 3, 2, 2, '#c8d8e8'); ell(g, 5, 9, 4.5, 4.5, '#c8d8e8'); ell(g, 5, 10, 3.5, 3, '#e0564f'); rect(g, 3, 8, 1, 2, '#fff');
  });
  SPR.treppe = pixelSprite(64, 64, g => {
    rect(g, 0, 0, 64, 64, '#2b2433');
    for (let i = 0; i < 6; i++) { const c = 60 - i * 9; rect(g, 4 + i * 2, 4 + i * 9, 56 - i * 4, 8, `rgb(${c + 40},${c + 34},${c + 54})`); rect(g, 4 + i * 2, 4 + i * 9, 56 - i * 4, 2, `rgb(${c + 70},${c + 64},${c + 86})`); }
    rect(g, 18, 56, 28, 8, '#0b0710');
  }, false);
  SPR.knochen = pixelSprite(14, 8, g => { line(g, 2, 6, 12, 2, 2, '#d9d1bc'); ell(g, 2, 6, 1.6, 1.6, '#d9d1bc'); ell(g, 12, 2, 1.6, 1.6, '#d9d1bc'); }, false);
  SPR.schaedel = pixelSprite(10, 9, g => { ell(g, 5, 4, 4, 3.5, '#d9d1bc'); rect(g, 3, 3, 1.5, 1.5, OUTLINE); rect(g, 6, 3, 1.5, 1.5, OUTLINE); rect(g, 4, 7, 3, 2, '#c0b8a0'); });
  SPR.fass = pixelSprite(18, 22, g => { ell(g, 9, 11, 8, 10, '#8a5a2b'); rect(g, 1, 5, 16, 2, '#4a4457'); rect(g, 1, 15, 16, 2, '#4a4457'); ell(g, 9, 3, 6, 2, '#a8743a'); });
  SPR.fackel = pixelSprite(8, 14, g => { rect(g, 3, 5, 2, 9, '#6b4b2a'); rect(g, 2, 4, 4, 2, '#8a9098'); }, false);
  SPR.pilze = pixelSprite(14, 9, g => { rect(g, 3, 4, 2, 4, '#efe2c4'); ell(g, 4, 3, 3, 2, '#9a4fc0'); rect(g, 9, 5, 2, 3, '#efe2c4'); ell(g, 10, 4.5, 2.5, 1.8, '#9a4fc0'); }, false);
  SPR.kristall = pixelSprite(14, 18, g => { poly(g, [7, 0, 11, 8, 7, 17, 3, 8], '#e07a3c'); poly(g, [7, 0, 9, 8, 7, 17], '#ffb070'); });
}

// ---------------- Kacheln ----------------
const TILES = {};
function buildTiles() {
  for (const tk in TINTS) {
    const P = TINTS[tk], rng = makeRng(tk.length * 999);
    TILES[tk] = {
      floor: [0, 1, 2, 3].map(v => {
        const c = makeCanvas(T, T), g = c.getContext('2d');
        rect(g, 0, 0, T, T, P.floor[0]);
        // Steinplatten
        const slabs = v % 2 ? [[0, 0, 16, 16], [16, 0, 16, 16], [0, 16, 32, 16]] : [[0, 0, 32, 14], [0, 14, 12, 18], [12, 14, 20, 18]];
        slabs.forEach(([x, y, w, h], i) => {
          rect(g, x + 1, y + 1, w - 2, h - 2, P.floor[(i + v) % 3]);
          rect(g, x + 1, y + 1, w - 2, 1, P.floor[3]);
          rect(g, x, y + h - 1, w, 1, '#00000040');
        });
        for (let i = 0; i < 14; i++) rect(g, rng.int(0, 31), rng.int(0, 31), 1, 1, rng() < 0.5 ? P.floor[3] : '#00000030');
        if (v === 3) { rect(g, 8, 20, 6, 1, '#00000050'); rect(g, 13, 21, 1, 4, '#00000050'); }
        return c;
      }),
      wall: [0, 1].map(v => {
        const c = makeCanvas(T, T), g = c.getContext('2d');
        rect(g, 0, 0, T, T, P.wallFace[0]);
        for (let y = 0; y < 4; y++) for (let x = -1; x < 3; x++) {
          const ox = x * 14 + (y % 2) * 7 + (v ? 3 : 0);
          rect(g, ox + 1, y * 8 + 1, 12, 6, y % 2 ? P.wallFace[0] : P.wallFace[1]);
          rect(g, ox + 1, y * 8 + 1, 12, 1, '#ffffff14');
        }
        rect(g, 0, T - 3, T, 3, '#00000055');
        return c;
      }),
      top: (() => { const c = makeCanvas(T, T), g = c.getContext('2d'); rect(g, 0, 0, T, T, P.wallTop); rect(g, 0, T - 3, T, 3, '#ffffff22'); for (let i = 0; i < 10; i++) rect(g, rng.int(0, 31), rng.int(0, 31), 2, 2, '#00000022'); return c; })(),
    };
  }
  // Lager
  const rng = makeRng(77);
  TILES.gras = [0, 1, 2].map(v => {
    const c = makeCanvas(T, T), g = c.getContext('2d');
    rect(g, 0, 0, T, T, ['#4f7a3f', '#4a7540', '#537f42'][v]);
    for (let i = 0; i < 26; i++) { const x = rng.int(0, 31), y = rng.int(0, 31); rect(g, x, y, 1, 2, rng() < 0.5 ? '#6a9a4a' : '#3f6535'); }
    return c;
  });
  TILES.weg = [0, 1].map(v => {
    const c = makeCanvas(T, T), g = c.getContext('2d');
    rect(g, 0, 0, T, T, '#8a7a5a');
    for (let i = 0; i < 5; i++) { const x = rng.int(0, 26), y = rng.int(0, 26); ell(g, x + 3, y + 3, rng.int(3, 6), rng.int(2, 4), i % 2 ? '#a8946a' : '#9a8862'); }
    for (let i = 0; i < 12; i++) rect(g, rng.int(0, 31), rng.int(0, 31), 1, 1, '#6b5d44');
    return c;
  });
}

// ---------------- Symbole für Fähigkeiten ----------------
const ICONS = {};
function icon(id) {
  if (ICONS[id]) return ICONS[id];
  const c = pixelSprite(22, 22, g => {
    const gold = '#f0b54a', steel = '#c8ccd4', red = '#e0564f', green = '#8fc46a', blue = '#6db3e8', purple = '#9a7cf0', cream = '#f8e3b8', brown = '#8a5a2b';
    switch (id) {
      case 'schwert': line(g, 4, 18, 17, 5, 3, steel); line(g, 4, 12, 10, 18, 2.5, gold); break;
      case 'wirbel': g.strokeStyle = steel; g.lineWidth = 3; g.beginPath(); g.arc(11, 11, 8, 0, 4.8); g.stroke(); poly(g, [19, 4, 21, 11, 14, 8], steel); break;
      case 'schrei': poly(g, [3, 8, 9, 8, 15, 3, 15, 19, 9, 14, 3, 14], red); line(g, 18, 6, 20, 4, 1.5, cream); line(g, 18, 11, 21, 11, 1.5, cream); line(g, 18, 16, 20, 18, 1.5, cream); break;
      case 'pfeil': line(g, 3, 19, 18, 4, 2, brown); poly(g, [20, 2, 13, 5, 17, 9], steel); line(g, 3, 19, 6, 14, 2, cream); break;
      case 'faecher': for (let i = -2; i <= 2; i++) { const a = -Math.PI / 2 + i * 0.35; line(g, 11, 20, 11 + Math.cos(a) * 16, 20 + Math.sin(a) * 16, 1.6, steel); } break;
      case 'hagel': for (let i = 0; i < 5; i++) line(g, 3 + i * 4, 2 + (i % 2) * 4, 3 + i * 4, 12 + (i % 2) * 4, 1.6, steel); ell(g, 11, 18, 9, 3, red); break;
      case 'feuerball': ell(g, 12, 12, 7, 7, '#ff8a3a'); ell(g, 13, 11, 4, 4, '#ffe08a'); poly(g, [6, 12, 1, 6, 9, 7], '#ff5a2a'); break;
      case 'frostnova': for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; line(g, 11, 11, 11 + Math.cos(a) * 9, 11 + Math.sin(a) * 9, 2, blue); } ell(g, 11, 11, 3, 3, '#e0f4ff'); break;
      case 'meteor': ell(g, 14, 14, 6, 6, '#c05030'); ell(g, 14, 14, 3.5, 3.5, '#ffb070'); line(g, 2, 2, 10, 10, 3, '#ff8a3a'); break;
      case 'licht': ell(g, 11, 11, 6, 6, gold); ell(g, 11, 11, 3, 3, '#fff8d0'); line(g, 11, 1, 11, 21, 1.5, gold); line(g, 1, 11, 21, 11, 1.5, gold); break;
      case 'heilung': rect(g, 8, 3, 6, 16, green); rect(g, 3, 8, 16, 6, green); rect(g, 9, 4, 2, 6, '#d0f0b0'); break;
      case 'kreis': g.strokeStyle = gold; g.lineWidth = 2.5; g.beginPath(); g.arc(11, 11, 8, 0, 7); g.stroke(); rect(g, 9, 6, 4, 10, green); rect(g, 6, 9, 10, 4, green); break;
      case 'hammer': line(g, 5, 19, 13, 9, 3, brown); rect(g, 10, 2, 10, 8, steel); rect(g, 10, 2, 10, 2, '#e8ecf0'); break;
      case 'weihe': ell(g, 11, 11, 9, 9, gold); ell(g, 11, 11, 6, 6, '#fff3c0'); rect(g, 10, 6, 2, 10, gold); rect(g, 7, 9, 8, 2, gold); break;
      case 'segen': poly(g, [11, 2, 19, 6, 18, 14, 11, 20, 4, 14, 3, 6], steel); poly(g, [11, 5, 16, 8, 15, 13, 11, 17], gold); break;
      case 'dorn': line(g, 3, 19, 19, 3, 2, '#6a8a3a'); poly(g, [8, 12, 6, 9, 10, 10], green); poly(g, [13, 7, 12, 4, 16, 6], green); break;
      case 'verjuengung': poly(g, [11, 2, 18, 10, 11, 20, 4, 10], green); line(g, 11, 4, 11, 18, 1.5, '#d0f0b0'); break;
      case 'wildwuchs': for (let i = 0; i < 3; i++) { g.strokeStyle = green; g.lineWidth = 2; g.beginPath(); g.arc(6 + i * 5, 20, 6 + i * 2, -1.6, -0.2); g.stroke(); } ell(g, 17, 6, 3, 2, '#d0f0b0'); break;
      case 'pranke': for (let i = 0; i < 3; i++) line(g, 5 + i * 5, 3, 3 + i * 5, 19, 2.5, red); break;
      case 'bruellen': ell(g, 9, 11, 7, 6, brown); rect(g, 8, 12, 6, 3, '#3a1a10'); for (let i = 0; i < 3; i++) line(g, 17, 6 + i * 5, 21, 4 + i * 6, 1.5, cream); break;
      case 'fell': poly(g, [11, 2, 19, 6, 18, 14, 11, 20, 4, 14, 3, 6], brown); poly(g, [11, 6, 15, 8, 14, 13, 11, 16, 8, 13, 7, 8], '#c08a5a'); break;
      case 'biss': poly(g, [3, 6, 19, 6, 11, 11], cream); poly(g, [3, 16, 19, 16, 11, 11], cream); rect(g, 3, 5, 16, 1.5, red); rect(g, 3, 16, 16, 1.5, red); break;
      case 'sprung': g.strokeStyle = cream; g.lineWidth = 2; g.beginPath(); g.arc(11, 16, 9, Math.PI, 0); g.stroke(); poly(g, [20, 16, 16, 12, 22, 12], cream); break;
      case 'heulen': ell(g, 11, 6, 4, 4, '#e8ecf0'); for (let i = 0; i < 3; i++) { g.strokeStyle = blue; g.lineWidth = 1.6; g.beginPath(); g.arc(11, 14, 3 + i * 3, 0.3, Math.PI - 0.3); g.stroke(); } break;
      case 'dash': for (let i = 0; i < 3; i++) line(g, 2 + i * 2, 6 + i * 5, 12 + i * 2, 6 + i * 5, 2, cream); poly(g, [14, 3, 21, 11, 14, 19], gold); break;
      case 'trank': rect(g, 9, 2, 4, 4, brown); ell(g, 11, 13, 7, 7, '#c8d8e8'); ell(g, 11, 14, 5.5, 5, red); break;
      case 'rolle': rect(g, 4, 5, 14, 13, cream); ell(g, 4, 11, 2.5, 6.5, '#d8c090'); ell(g, 18, 11, 2.5, 6.5, '#d8c090'); line(g, 7, 9, 15, 9, 1, brown); line(g, 7, 13, 15, 13, 1, brown); break;
      case 'mensch': ell(g, 11, 7, 4, 4, '#e8b48a'); poly(g, [5, 20, 11, 11, 17, 20], green); break;
      case 'baer': ell(g, 11, 12, 8, 7, brown); ell(g, 5, 6, 3, 3, brown); ell(g, 17, 6, 3, 3, brown); ell(g, 11, 15, 3, 2, '#e0b080'); break;
      case 'wolf': poly(g, [4, 4, 9, 9, 13, 9, 18, 4, 18, 13, 11, 20, 4, 13], '#9aa0a8'); rect(g, 7, 11, 2, 2, OUTLINE); rect(g, 13, 11, 2, 2, OUTLINE); break;
      default: ell(g, 11, 11, 7, 7, purple);
    }
  });
  ICONS[id] = c;
  return c;
}

// Welt zeichnen: Boden, Figuren, Gegner, Geschosse, Licht
'use strict';

const HERO_SCALE = 0.29, FORM_SCALE = 0.31;
let lightC = null, lightG = null;
const LABELS = [];      // Namen und Hinweise, die scharf in Bildschirmpixeln gezeichnet werden

function heroImgName(cls, gender, form) {
  const C = CLASSES[cls]; if (!C) return 'krieger';
  if (C.forms) return C.forms[form || 'mensch'].img[gender ? 1 : 0];
  return C.img[gender ? 1 : 0];
}
function sprOf(o) {
  if (o.spr === 'tanne0') return SPR.tanne[0];
  if (o.spr === 'tanne1') return SPR.tanne[1];
  if (o.spr === 'fels') return SPR.fels[o.v || 0];
  return SPR[o.spr];
}
function enemyFrames(e) {
  const tint = G.map ? G.map.tint : 'gruft';
  return SPR[e.type + '_' + tint] || SPR[e.type];
}

function render() {
  const map = G.map;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#0b0710'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  if (!map) return;
  const sh = FX.shake, ox = rand(-sh, sh), oy = rand(-sh, sh);
  const camX = CAM.x + ox * 0.5, camY = CAM.y + oy * 0.5;
  const tx = Math.round(canvas.width / 2 - camX * Z), ty = Math.round(canvas.height / 2 - camY * Z);
  ctx.setTransform(Z, 0, 0, Z, tx, ty);
  const vx0 = camX - VW / 2 - 4, vy0 = camY - VH / 2 - 4, vw = VW + 8, vh = VH + 8;
  // Boden
  const MW = map.W * T, MH = map.H * T;
  const sx = clamp(Math.floor(vx0), 0, MW), sy = clamp(Math.floor(vy0), 0, MH);
  const sw = clamp(Math.ceil(vw), 0, MW - sx), shh = clamp(Math.ceil(vh), 0, MH - sy);
  if (map.bg) { ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(map.bg, 0, 0, map.W * T, map.H * T); ctx.imageSmoothingEnabled = false; }
  else if (sw > 0 && shh > 0) ctx.drawImage(map.canvas, sx, sy, sw, shh, sx, sy, sw, shh);
  LABELS.length = 0;
  const now = performance.now() / 1000;

  drawExits(now);
  drawZones(now);
  FX.drawGround(ctx);

  // Alles mit Tiefe sammeln und nach y sortieren
  const list = [];
  const inView = (x, y, m = 80) => x > vx0 - m && x < vx0 + vw + m && y > vy0 - m && y < vy0 + vh + m * 1.5;
  if (map.objects) for (const o of map.objects) if (inView(o.x, o.y, 160)) list.push({ y: o.low ? o.y - 20 : o.y, f: () => { if (o.img) { drawLagerImg(o.img, o.x, o.y, o.h); return; } const s = sprOf(o); if (s) ctx.drawImage(s, Math.round(o.x - s.width / 2), Math.round(o.y - s.height + 2)); } });
  if (map.decor) for (const d of map.decor) if (!d.flat && inView(d.x, d.y)) list.push({ y: d.y, f: () => { const s = SPR[d.kind]; if (s) ctx.drawImage(s, Math.round(d.x - s.width / 2), Math.round(d.y - s.height + 2)); } });
  if (map.npcs) for (const n of map.npcs) if ((n.spr || n.img) && inView(n.x, n.y)) list.push({ y: n.y, f: () => drawNpc(n, now) });
  for (const t of map.torches) if (!t.big && !t.lantern && inView(t.x, t.y)) list.push({ y: t.y - 30, f: () => drawTorch(t, now) });
  if (map.fire) list.push({ y: map.fire.y + 2, f: () => drawFire(map.fire, now) });
  for (const d of G.drops) if (inView(d.x, d.y)) list.push({ y: d.y, f: () => drawDrop(d, now) });
  for (const e of G.enemies) { const x = e.rx ?? e.x, y = e.ry ?? e.y; if (inView(x, y, 120)) list.push({ y, f: () => drawEnemy(e, x, y, now) }); }
  for (const P of playersList()) { const x = P.id === MY_ID ? ME.x : (P.rx ?? P.x), y = P.id === MY_ID ? ME.y : (P.ry ?? P.y); list.push({ y: P.down ? y - 10 : y, f: () => drawHero(P, x, y, now) }); }
  list.sort((a, b) => a.y - b.y);
  for (const it of list) it.f();

  for (const p of G.projs) drawProj(p, now);
  FX.drawTop(ctx);

  drawLighting(camX, camY, tx, ty, now);
  // Bildschirmblitz
  if (FX.flash > 0) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = FX.flash * 0.5; ctx.fillStyle = FX.flashCol; ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.globalAlpha = 1; }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  // Namen, Zahlen
  for (const L of LABELS) {
    const lx = (L.x - camX) * Z + canvas.width / 2, ly = (L.y - camY) * Z + canvas.height / 2;
    txt(L.t, lx, ly, L.s || 12, L.c || '#f8e3b8', 'center');
  }
  FX.drawNums({ x: camX, y: camY });
}

function shadow(x, y, rx, a = 0.35) { ctx.fillStyle = `rgba(10,5,15,${a})`; ctx.beginPath(); ctx.ellipse(x, y, rx, rx * 0.35, 0, 0, 7); ctx.fill(); }

// ---------------- Helden ----------------
function drawHero(P, x, y, now) {
  const isMe = P.id === MY_ID;
  const form = isMe ? ME.form : P.form;
  const name = heroImgName(P.cls, P.gender, form);
  const img = IMG[name]; if (!img) return;
  const isForm = form && form !== 'mensch';
  const s = isForm ? FORM_SCALE : HERO_SCALE;
  const w = img.width * s, h = img.height * s;
  const moving = isMe ? ME.moving : P.moving;
  const atkT = isMe ? ME.atkT : P.atkT, atkA = isMe ? ME.atkA : P.atkA;
  const face = isMe ? ME.face : P.face;
  const t = isMe ? ME.walkT : now;
  const z = isMe ? (ME.leapZ || 0) : 0;
  shadow(x, y, w * 0.33);
  // Buff-Auren unter der Figur
  const B = P.buffs || {};
  if (B.taunt) { ctx.strokeStyle = 'rgba(224,86,79,0.7)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(x, y, 22 + Math.sin(now * 8) * 2, 8, 0, 0, 7); ctx.stroke(); }
  if (B.howl) { ctx.strokeStyle = 'rgba(159,220,255,0.6)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(x, y, 20, 7, 0, 0, 7); ctx.stroke(); }
  if (P.down) {
    ctx.save(); ctx.translate(x, y - 8); ctx.rotate(face * Math.PI / 2);
    ctx.globalAlpha = P.dead ? 0.35 : 0.8;
    ctx.drawImage(img, -w / 2, -h * 0.75, w, h);
    ctx.restore(); ctx.globalAlpha = 1;
    if (!P.dead) {
      // Wiederbelebungs-Anzeige
      ctx.fillStyle = 'rgba(20,10,20,0.8)'; ctx.fillRect(x - 18, y - 36, 36, 5);
      ctx.fillStyle = '#8ff07a'; ctx.fillRect(x - 18, y - 36, 36 * clamp(P.reviveP / REVIVE_TIME, 0, 1), 5);
      ctx.fillStyle = '#e0564f'; ctx.fillRect(x - 18, y - 30, 36 * clamp(P.downT / DOWN_TIME, 0, 1), 2);
      const near = !isMe && myP() && !myP().down && dist(ME.x, ME.y, x, y) < 46;
      LABELS.push({ x, y: y - 46, t: near ? 'E halten: wiederbeleben' : 'Gefallen', c: near ? '#8ff07a' : '#ff8a7a', s: 12 });
    }
    return;
  }
  const A = ANIM[name];
  let bob = 0, sq = 1, lean = 0;
  if (A) { /* Bewegung kommt aus der Animation */ }
  else if (moving) { bob = Math.abs(Math.sin(t * 11)) * 2.2; lean = Math.sin(t * 11) * 0.05; }
  else sq = 1 + Math.sin(now * 2.4) * 0.012;
  let lx = 0, ly = 0;
  if (atkT > 0 && !KAMPF[name]) { const k = Math.sin((atkT / 0.22) * Math.PI); lx = Math.cos(atkA) * k * 5; ly = Math.sin(atkA) * k * 3; lean += face * k * 0.08; }
  ctx.save();
  ctx.translate(Math.round(x + lx), Math.round(y + ly - bob - z));
  ctx.rotate(lean);
  ctx.scale(face, sq);
  const K = KAMPF[name];
  // Angriff erkannt (Angriffs-Zeit springt hoch) -> Kampfanimation starten
  if (atkT > (P._pa || 0) + 0.05) P._as = now;
  P._pa = atkT;
  const kf = K && P._as !== undefined ? kampfFrameAt(K, (now - P._as) * 1000 * 1.5) : -1;
  if (kf >= 0) {
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    drawKampfFrame(ctx, K, kf, h * 0.97);
    if (P.hurtT > 0) { ctx.globalAlpha = 0.7; drawKampfFrame(ctx, K, kf, h * 0.97, 'flash'); ctx.globalAlpha = 1; }
    ctx.imageSmoothingEnabled = false;
  } else if (A) {
    // gleiche Größe wie das Originalbild, Bilder pro Sekunde: Laufen 12, Stehen 7
    const fr = moving ? Math.floor(t * 12) : Math.floor(now * 7 + (P.id.length * 3));
    const row = moving ? 'walk' : 'idle';
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    drawAnimFrame(ctx, A, row, fr, h * 0.97);
    if (P.hurtT > 0) { ctx.globalAlpha = 0.7; drawAnimFrame(ctx, A, row, fr, h * 0.97, 'flash'); ctx.globalAlpha = 1; }
    ctx.imageSmoothingEnabled = false;
  } else {
    ctx.drawImage(img, -w / 2, -h, w, h);
    if (P.hurtT > 0) { ctx.globalAlpha = 0.7; ctx.drawImage(IMG_FLASH[name], -w / 2, -h, w, h); ctx.globalAlpha = 1; }
  }
  ctx.restore();
  if (B.segen) { ctx.strokeStyle = 'rgba(240,181,74,0.55)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(x, y - h / 2, w * 0.45, h * 0.6, 0, 0, 7); ctx.stroke(); }
  if (B.fell) { ctx.strokeStyle = 'rgba(192,138,90,0.7)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(x, y - h / 2, w * 0.5, h * 0.6, 0, 0, 7); ctx.stroke(); }
  // Name und Lebensbalken über Mitspielern
  if (!isMe || playersList().length > 1) {
    const C = CLASSES[P.cls];
    LABELS.push({ x, y: y - h - 12, t: P.name, c: isMe ? '#f0b54a' : C.color, s: 11 });
  }
  if (!isMe && G.mode === 'dungeon') {
    ctx.fillStyle = 'rgba(20,10,20,0.8)'; ctx.fillRect(x - 15, y - h - 6, 30, 4);
    ctx.fillStyle = '#8ff07a'; ctx.fillRect(x - 15, y - h - 6, 30 * clamp(P.hp / P.maxHp, 0, 1), 4);
  }
}

// ---------------- Gegner ----------------
const WALK_STATES = ['chase', 'hop', 'charge', 'retreat'];
function drawAnimEnemy(e, x, y, now, A) {
  const D = e.def || ENEMIES[e.type] || {};
  const h = (D.drawH || 30) * (e.elite ? 1.25 : 1);
  const w = A.w * h / A.h;
  const fly = D.fly ? 8 + Math.sin(e.anim * 4) * 3 : 0;
  shadow(x, y, Math.min(w, h) * 0.38, 0.4);
  if (e.elite) { ctx.fillStyle = 'rgba(240,181,74,0.25)'; ctx.beginPath(); ctx.ellipse(x, y, w * 0.5, w * 0.18, 0, 0, 7); ctx.fill(); }
  // Kampfanimation: so schnell, dass das Treffer-Bild genau beim echten Treffer kommt
  const K = KAMPF[D.anim || D.img];
  if (e._aseq === undefined) e._aseq = e.atkSeq || 0;
  else if ((e.atkSeq || 0) !== e._aseq) { e._aseq = e.atkSeq || 0; e._as = now; e._ar = K && e.atkW > 0 ? K.pre / 1000 / e.atkW : 1.6; }
  const kf = K && e._as !== undefined ? kampfFrameAt(K, (now - e._as) * 1000 * e._ar) : -1;
  let row = WALK_STATES.includes(e.state) ? 'walk' : 'idle', fr;
  if (e._ls !== e.state) { e._ls = e.state; e._st = now; }
  if (e.state === 'windup' && A.rows.includes('shoot')) { row = 'shoot'; fr = Math.min(4, Math.floor((now - e._st) / (D.windup || 0.5) * 5)); }
  else fr = Math.floor(e.anim * (row === 'walk' ? 11 : 7) + e.id);
  let shake = 0, sc = 1;
  if (e.state === 'windup' || e.state === 'fuse') shake = Math.sin(now * 60) * 1.2;
  if (e.state === 'sleep') sc = 0.97 + Math.sin(now * 1.5) * 0.02;
  ctx.save();
  ctx.translate(Math.round(x + shake), Math.round(y - fly));
  if (A.static && kf < 0) {
    // Einzelbild: beim Laufen hüpfen und kippeln, im Stehen atmen
    if (row === 'walk') { const p = e.anim * 9 + e.id; ctx.translate(0, -Math.abs(Math.sin(p)) * 3); ctx.rotate(Math.sin(p) * 0.07); }
    else sc *= 1 + Math.sin(e.anim * 3 + e.id) * 0.03;
  }
  ctx.scale(e.face * (D.look || 1), sc);
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  if (e.slow) ctx.filter = 'hue-rotate(160deg) saturate(0.7) brightness(1.2)';
  const draw = v => kf >= 0 ? drawKampfFrame(ctx, K, kf, h, v) : drawAnimFrame(ctx, A, row, fr, h, v);
  draw();
  ctx.filter = 'none';
  if (e.flash > 0) { ctx.globalAlpha = 0.85; draw('flash'); }
  else if ((e.state === 'windup' || e.state === 'fuse') && Math.floor(now * 12) % 2) { ctx.globalAlpha = 0.45; draw('red'); }
  ctx.globalAlpha = 1; ctx.imageSmoothingEnabled = false;
  ctx.restore();
  return { h, fly };
}
function drawEnemy(e, x, y, now) {
  const D0 = e.def || ENEMIES[e.type];
  if (e.type === 'puppe' && G.map && G.map.bg) return;   // Puppen sind im Waldlager-Bild schon zu sehen
  const A0 = D0 && (D0.anim || D0.img) && ANIM[D0.anim || D0.img];
  if (A0) { const r = drawAnimEnemy(e, x, y, now, A0); enemyExtras(e, x, y, now, r.h, r.fly); return; }
  const fr = enemyFrames(e);
  let spr;
  if (fr) {
    const n = fr.length;
    let i = 0;
    if (e.type === 'schleim' || e.type.startsWith('schleim')) i = e.state === 'hop' ? 2 : Math.floor(e.anim * 4) % n;
    else i = Math.floor(e.anim * (e.fly ? 10 : 5)) % n;
    spr = fr[i] || fr[0];
  }
  if (!spr) return;
  const bossScale = 1;
  let sc = (e.elite ? 1.25 : 1) * bossScale;
  const w = spr.width * sc, h = spr.height * sc;
  const fly = e.type === 'fledermaus' || e.type === 'irrlicht' ? 14 + Math.sin(e.anim * 4) * 3 : (e.type === 'schattenhexe' ? 6 + Math.sin(e.anim * 2) * 3 : 0);
  shadow(x, y, w * 0.38, 0.4);
  if (e.elite) { ctx.fillStyle = 'rgba(240,181,74,0.25)'; ctx.beginPath(); ctx.ellipse(x, y, w * 0.55, w * 0.2, 0, 0, 7); ctx.fill(); }
  let shake = 0, sy = 1, sxs = 1;
  if (e.state === 'windup' || e.state === 'fuse') { shake = Math.sin(now * 60) * 1.2; if (e.state === 'fuse') { const k = 1 + Math.sin(now * 30) * 0.08; sxs = k; sy = k; } }
  if (e.state === 'sleep') sy = 0.97 + Math.sin(now * 1.5) * 0.02;
  ctx.save();
  ctx.translate(Math.round(x + shake), Math.round(y - fly));
  ctx.scale(e.face * sxs, sy);
  if (e.slow) ctx.filter = 'hue-rotate(160deg) saturate(0.7) brightness(1.2)';
  ctx.drawImage(spr, -w / 2, -h, w, h);
  ctx.filter = 'none';
  if (e.flash > 0 || ((e.state === 'windup' || e.state === 'fuse') && Math.floor(now * 12) % 2)) {
    ctx.globalAlpha = e.flash > 0 ? 0.85 : 0.45;
    if (e.flash > 0) ctx.drawImage(spr.flash, -w / 2, -h, w, h);
    else { ctx.drawImage(redCopy(spr), -w / 2, -h, w, h); }
    ctx.globalAlpha = 1;
  }
  ctx.restore();
  enemyExtras(e, x, y, now, h, fly);
}
function enemyExtras(e, x, y, now, h, fly) {
  if (e.root) { ctx.strokeStyle = '#5a8a2e'; ctx.lineWidth = 2; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(x + (i - 1) * 6, y - 2, 6, Math.PI, 0); ctx.stroke(); } }
  if (e.stun) for (let i = 0; i < 3; i++) { const a = now * 5 + i * 2.1; ctx.fillStyle = '#ffe08a'; ctx.fillRect(Math.round(x + Math.cos(a) * 10 - 1.5), Math.round(y - h - fly - 4 + Math.sin(a) * 3), 3, 3); }
  if (e.state === 'windup' && !e.boss) LABELS.push({ x, y: y - h - fly - 8, t: '!', c: '#ff5a4a', s: 16 });
  if (e.state === 'sleep') LABELS.push({ x: x + 16, y: y - h - 4 - (now * 10 % 10), t: 'z', c: '#c8c0e0', s: 13 });
  // Lebensbalken
  if (!e.boss && e.type !== 'puppe' && e.hp < e.maxHp) {
    const bw = Math.max(18, e.r * 2.2);
    ctx.fillStyle = 'rgba(20,10,20,0.85)'; ctx.fillRect(Math.round(x - bw / 2) - 1, Math.round(y - h - fly - 5), bw + 2, 4);
    ctx.fillStyle = e.elite ? '#f0b54a' : '#e0564f'; ctx.fillRect(Math.round(x - bw / 2), Math.round(y - h - fly - 4), bw * clamp(e.hp / e.maxHp, 0, 1), 2);
  }
  if (e.elite) LABELS.push({ x, y: y - h - fly - 12, t: 'Champion', c: '#f0b54a', s: 10 });
}
const redCache = new Map();
function redCopy(spr) { if (!redCache.has(spr)) redCache.set(spr, tintCopy(spr, '#ff4a3a')); return redCache.get(spr); }

// ---------------- NPCs, Lager ----------------
function drawLagerImg(name, x, y, h) {
  const im = IMG_LAGER[name]; if (!im) return;
  const w = im.width * h / im.height;
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(im, x - w / 2, y - h, w, h);
  ctx.imageSmoothingEnabled = false;
}
function drawNpc(n, now) {
  if (n.img) {
    const im = IMG_LAGER[n.img]; if (!im) return;
    shadow(n.x, n.y, 13);
    const b = Math.sin(now * 2 + n.x) * 0.012, face = ME.x < n.x ? -1 : 1, w = im.width * n.h / im.height;
    ctx.save(); ctx.translate(Math.round(n.x), Math.round(n.y)); ctx.scale(face, 1 + b);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    const K = KAMPF[n.img], kf = K ? kampfFrameAt(K, ((now + 2) % 6) * 1000) : -1;
    if (kf >= 0) drawKampfFrame(ctx, K, kf, n.h * 0.92); else ctx.drawImage(im, -w / 2, -n.h, w, n.h);
    ctx.imageSmoothingEnabled = false; ctx.restore();
    const near = dist(ME.x, ME.y, n.x, n.y) < 52;
    LABELS.push({ x: n.x, y: n.y - n.h - 6, t: n.name, c: near ? '#f0b54a' : '#f8e3b8', s: 11 });
    if (near) LABELS.push({ x: n.x, y: n.y - n.h - 20, t: '[E] Sprechen', c: '#ffffff', s: 12 });
    return;
  }
  const s = SPR[n.spr]; if (!s) return;
  shadow(n.x, n.y, 12);
  const b = Math.sin(now * 2 + n.x) * 0.6;
  const face = ME.x < n.x ? -1 : 1;
  ctx.save(); ctx.translate(Math.round(n.x), Math.round(n.y + b * 0.3)); ctx.scale(face, 1 + b * 0.01);
  ctx.drawImage(s, -s.width / 2, -s.height + 2); ctx.restore();
  const near = dist(ME.x, ME.y, n.x, n.y) < 52;
  LABELS.push({ x: n.x, y: n.y - s.height - 6, t: n.name, c: near ? '#f0b54a' : '#f8e3b8', s: 11 });
  if (near) LABELS.push({ x: n.x, y: n.y - s.height - 20, t: '[E] Sprechen', c: '#ffffff', s: 12 });
}
function drawTorch(t, now) {
  ctx.drawImage(SPR.fackel, Math.round(t.x - 4), Math.round(t.y - 26));
  const f = Math.sin(now * 13 + t.x) * 1.2;
  ctx.fillStyle = '#ff8a3a'; ctx.beginPath(); ctx.ellipse(t.x, t.y - 26, 3.5, 5 + f, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#ffe08a'; ctx.beginPath(); ctx.ellipse(t.x, t.y - 25, 1.8, 3 + f * 0.5, 0, 0, 7); ctx.fill();
}
function drawFire(f, now) {
  for (let i = 0; i < 3; i++) {
    const k = Math.sin(now * (9 + i * 3) + i) * 2;
    ctx.fillStyle = ['#ff6a2a', '#ffa03a', '#ffe08a'][i];
    ctx.beginPath(); ctx.ellipse(f.x + (i - 1) * 2, f.y - 6 - i * 2, 9 - i * 2.5, 12 - i * 3 + k, 0, 0, 7); ctx.fill();
  }
  if (Math.random() < 0.3) FX.parts.push({ x: f.x + rand(-6, 6), y: f.y, z: 12, vx: rand(-8, 8), vy: 0, vz: rand(30, 60), g: 0, life: 1, max: 1, col: pick(['#ffb070', '#ffe08a']), size: 1.5, drag: 0 });
}

// ---------------- Beute ----------------
function drawDrop(d, now) {
  if (d.kind === 'gold') {
    const s = SPR.gold[Math.floor(now * 8 + d.id) % 4];
    shadow(d.x, d.y, 3, 0.3);
    ctx.drawImage(s, Math.round(d.x - 4), Math.round(d.y - 8 - (d.z || 0)));
  } else if (d.kind === 'pile') {
    shadow(d.x, d.y, 9, 0.3); ctx.drawImage(SPR.goldhaufen, Math.round(d.x - 9), Math.round(d.y - 12));
    if (Math.floor(now * 3 + d.id) % 5 === 0) FX.sparkle(d.x, d.y - 6, '#fff3a0', 1, 8);
  } else if (d.kind === 'chest') {
    const s = d.open ? SPR.truheOffen : SPR.truhe;
    shadow(d.x, d.y, 13, 0.35); ctx.drawImage(s, Math.round(d.x - s.width / 2), Math.round(d.y - s.height + 2));
    if (!d.open && Math.floor(now * 2 + d.id) % 4 === 0 && Math.random() < 0.2) FX.sparkle(d.x, d.y - 10, '#ffe9a0', 1, 10);
  } else if (d.kind === 'potion') {
    const b = Math.sin(now * 4 + d.id) * 2;
    shadow(d.x, d.y, 5, 0.3); ctx.drawImage(SPR.trank, Math.round(d.x - 5), Math.round(d.y - 16 - (d.z || 0) + b));
  }
}

// ---------------- Geschosse ----------------
function drawProj(p, now) {
  const a = Math.atan2(p.vy, p.vx);
  ctx.save(); ctx.translate(Math.round(p.x), Math.round(p.y));
  switch (p.kind) {
    case 'pfeil': case 'pfeilE':
      ctx.rotate(a); ctx.fillStyle = p.kind === 'pfeil' ? '#c89a5a' : '#d9d1bc'; ctx.fillRect(-10, -1, 14, 2);
      ctx.fillStyle = '#e8ecf0'; ctx.beginPath(); ctx.moveTo(7, 0); ctx.lineTo(2, -3); ctx.lineTo(2, 3); ctx.fill();
      ctx.fillStyle = p.kind === 'pfeil' ? '#e0564f' : '#8a2f3a'; ctx.fillRect(-11, -2, 3, 4); break;
    case 'feuer':
      ctx.fillStyle = '#ff6a2a'; ctx.beginPath(); ctx.arc(0, 0, 7, 0, 7); ctx.fill();
      ctx.fillStyle = '#ffe08a'; ctx.beginPath(); ctx.arc(1, -1, 4, 0, 7); ctx.fill();
      if (Math.random() < 0.8) FX.parts.push({ x: p.x, y: p.y + 10, z: 10, vx: rand(-20, 20), vy: rand(-20, 20), vz: rand(-10, 30), g: 0, life: 0.35, max: 0.35, col: pick(['#ff6a2a', '#ffb070', '#5a3a3a']), size: 3, drag: 3 });
      break;
    case 'licht':
      ctx.fillStyle = '#fff3a0'; ctx.beginPath(); ctx.arc(0, 0, 6, 0, 7); ctx.fill(); ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(0, 0, 3, 0, 7); ctx.fill();
      if (Math.random() < 0.5) FX.sparkle(p.x, p.y + 14, '#fff3a0', 1, 3); break;
    case 'dorn':
      ctx.rotate(a); ctx.fillStyle = '#5a8a2e'; ctx.fillRect(-8, -1.5, 12, 3); ctx.fillStyle = '#b8f07a'; ctx.beginPath(); ctx.moveTo(8, 0); ctx.lineTo(3, -3); ctx.lineTo(3, 3); ctx.fill(); break;
    case 'knochen':
      ctx.rotate(now * 14); ctx.fillStyle = '#e8e0cc'; ctx.fillRect(-6, -1.5, 12, 3); ctx.fillRect(-7, -3, 3, 6); ctx.fillRect(4, -3, 3, 6); break;
    default: {
      const c = p.col || '#ff7ae0';
      ctx.fillStyle = c; ctx.globalAlpha = 0.35; ctx.beginPath(); ctx.arc(0, 0, 10, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
      ctx.beginPath(); ctx.arc(0, 0, 5.5, 0, 7); ctx.fill(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(-1, -1, 2.2, 0, 7); ctx.fill();
    }
  }
  ctx.restore();
}

// ---------------- Flächen und Warnungen ----------------
function drawZones(now) {
  for (const z of G.zones) {
    const k = z.max ? 1 - z.t / z.max : 0;
    ctx.save();
    switch (z.kind) {
      case 'warn': {
        const col = z.col || '#ff4a3a';
        ctx.globalAlpha = 0.18; ctx.fillStyle = col;
        ctx.beginPath(); ctx.ellipse(z.x, z.y, z.r, z.r * 0.62, 0, 0, 7);
        if (z.inner) ctx.ellipse(z.x, z.y, z.inner, z.inner * 0.62, 0, 0, 7, true);
        ctx.fill('evenodd');
        ctx.globalAlpha = 0.4; ctx.beginPath();
        if (z.inner) { const rr = lerp(z.inner, z.r, k); ctx.ellipse(z.x, z.y, rr, rr * 0.62, 0, 0, 7); ctx.ellipse(z.x, z.y, z.inner, z.inner * 0.62, 0, 0, 7, true); ctx.fill('evenodd'); }
        else { ctx.ellipse(z.x, z.y, z.r * k, z.r * k * 0.62, 0, 0, 7); ctx.fill(); }
        ctx.globalAlpha = 0.9; ctx.strokeStyle = col; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.ellipse(z.x, z.y, z.r, z.r * 0.62, 0, 0, 7); ctx.stroke();
        break;
      }
      case 'line': {
        ctx.translate(z.x, z.y); ctx.scale(1, 0.8); ctx.rotate(z.a);
        ctx.globalAlpha = 0.2; ctx.fillStyle = '#ff4a3a'; ctx.fillRect(0, -z.w / 2, z.len, z.w);
        ctx.globalAlpha = 0.45; ctx.fillRect(0, -z.w / 2, z.len * k, z.w);
        ctx.globalAlpha = 0.9; ctx.strokeStyle = '#ff4a3a'; ctx.lineWidth = 1.5; ctx.strokeRect(0, -z.w / 2, z.len, z.w);
        break;
      }
      case 'hagel': {
        ctx.globalAlpha = 0.25; ctx.strokeStyle = '#b8f07a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(z.x, z.y, z.r, z.r * 0.62, 0, 0, 7); ctx.stroke();
        ctx.globalAlpha = 0.9;
        for (let i = 0; i < 7; i++) {
          const a = Math.random() * 7, rr = Math.sqrt(Math.random()) * z.r, px = z.x + Math.cos(a) * rr, py = z.y + Math.sin(a) * rr * 0.62;
          const fall = Math.random() * 30;
          ctx.fillStyle = '#c89a5a'; ctx.fillRect(px, py - 40 + fall, 1.5, 12);
          if (Math.random() < 0.15) FX.burst(px, py, '#8a7a5a', 2, 40, 0.3, 2, { up: 30 });
        }
        break;
      }
      case 'meteor': {
        ctx.globalAlpha = 0.25 + k * 0.3; ctx.fillStyle = '#ff6a2a';
        ctx.beginPath(); ctx.ellipse(z.x, z.y, z.r, z.r * 0.62, 0, 0, 7); ctx.fill();
        ctx.globalAlpha = 0.9; ctx.strokeStyle = '#ffb070'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(z.x, z.y, z.r * (1 - k * 0.3), z.r * 0.62 * (1 - k * 0.3), 0, 0, 7); ctx.stroke();
        const mx = z.x + (1 - k) * 120, my = z.y - (1 - k) * 260;
        ctx.globalAlpha = 1; ctx.fillStyle = '#c05030'; ctx.beginPath(); ctx.arc(mx, my, 14, 0, 7); ctx.fill(); ctx.fillStyle = '#ffb070'; ctx.beginPath(); ctx.arc(mx - 3, my + 3, 8, 0, 7); ctx.fill();
        FX.parts.push({ x: mx, y: my + 20, z: 20, vx: rand(10, 40), vy: rand(-60, -20), vz: 0, g: 0, life: 0.4, max: 0.4, col: pick(['#ff6a2a', '#ffe08a', '#5a3a3a']), size: 4, drag: 2 });
        break;
      }
      case 'kreis': case 'weihe': {
        ctx.globalAlpha = (1 - k) * 0.5; ctx.fillStyle = '#fff3a0';
        ctx.beginPath(); ctx.ellipse(z.x, z.y, z.r * (0.5 + k * 0.5), z.r * 0.62 * (0.5 + k * 0.5), 0, 0, 7); ctx.fill();
        ctx.globalAlpha = 1 - k; ctx.strokeStyle = '#f0b54a'; ctx.lineWidth = 3; ctx.stroke();
        break;
      }
      case 'ranken': {
        ctx.globalAlpha = Math.min(1, z.t) * 0.8; ctx.strokeStyle = '#5a8a2e'; ctx.lineWidth = 3;
        for (let i = 0; i < 10; i++) { const a = i * 0.63 + z.id, rr = z.r * (0.3 + (i % 3) * 0.25); ctx.beginPath(); ctx.arc(z.x + Math.cos(a) * rr, z.y + Math.sin(a) * rr * 0.6, 6, Math.PI, 0); ctx.stroke(); }
        ctx.globalAlpha *= 0.3; ctx.fillStyle = '#8fc46a'; ctx.beginPath(); ctx.ellipse(z.x, z.y, z.r, z.r * 0.62, 0, 0, 7); ctx.fill();
        break;
      }
      case 'gift': {
        ctx.globalAlpha = Math.min(1, z.t) * 0.35; ctx.fillStyle = '#9a4fc0';
        ctx.beginPath(); ctx.ellipse(z.x, z.y, z.r, z.r * 0.62, 0, 0, 7); ctx.fill();
        if (Math.random() < 0.3) FX.parts.push({ x: z.x + rand(-z.r, z.r) * 0.8, y: z.y + rand(-z.r, z.r) * 0.5, z: 0, vx: 0, vy: 0, vz: 20, g: 0, life: 0.8, max: 0.8, col: '#c070ff', size: 3, drag: 0 });
        break;
      }
    }
    ctx.restore();
  }
}

// ---------------- Ausgänge ----------------
function drawExits(now) {
  for (const ex of G.exits) {
    const col = ex.kind === 'home' ? ['#6db3e8', '#c8ecff'] : ex.kind === 'stairs' ? ['#f0b54a', '#fff3c0'] : ['#c070ff', '#ffd0ff'];
    const ready = G.ready && G.ready.kind === ex.kind;
    if (ex.kind === 'stairs' && !G.map.boss) {
      ctx.strokeStyle = col[0]; ctx.globalAlpha = 0.4 + Math.sin(now * 3) * 0.2; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(ex.x, ex.y, ex.r, ex.r * 0.62, 0, 0, 7); ctx.stroke(); ctx.globalAlpha = 1;
    } else if (ex.kind === 'dungeon' && G.map.bg) {
      if (Math.random() < 0.5) FX.sparkle(G.map.portalGlow.x + rand(-30, 30), G.map.portalGlow.y + rand(-10, 40), pick(['#c8a0ff', '#9fdcff', '#ffffff']), 1, 8);
    } else {
      // wirbelndes Portal
      const px = ex.x, py = ex.y - (ex.kind === 'dungeon' ? 26 : 22);
      const rw = ex.kind === 'dungeon' ? 30 : 20, rh = ex.kind === 'dungeon' ? 40 : 28;
      ctx.save(); ctx.globalAlpha = 0.85;
      const gr = ctx.createRadialGradient(px, py, 2, px, py, rh);
      gr.addColorStop(0, col[1]); gr.addColorStop(0.5, col[0]); gr.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gr; ctx.beginPath(); ctx.ellipse(px, py, rw, rh, 0, 0, 7); ctx.fill();
      ctx.strokeStyle = col[1]; ctx.lineWidth = 1.5;
      for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.ellipse(px, py, rw * (0.4 + i * 0.2), rh * (0.4 + i * 0.2), 0, now * (2 + i) + i, now * (2 + i) + i + 3.5); ctx.stroke(); }
      ctx.restore();
      if (Math.random() < 0.4) FX.sparkle(px, py + rh, col[1], 1, rw);
      ctx.strokeStyle = col[0]; ctx.globalAlpha = 0.35; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(ex.x, ex.y, ex.r, ex.r * 0.62, 0, 0, 7); ctx.stroke(); ctx.globalAlpha = 1;
    }
    if (ready) {
      ctx.strokeStyle = col[1]; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(ex.x, ex.y, ex.r + 4, (ex.r + 4) * 0.62, 0, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp(G.ready.t / 1.4, 0, 1)); ctx.stroke();
    }
    const label = ex.kind === 'dungeon' ? 'Zum Dungeon' : ex.kind === 'stairs' ? 'Tiefer hinab' : 'Heimkehr ins Lager';
    const near = dist(ME.x, ME.y, ex.x, ex.y) < ex.r + 60;
    if (near) LABELS.push({ x: ex.x, y: ex.y - (ex.kind === 'dungeon' ? 80 : 60), t: label, c: col[1], s: 13 });
  }
}

// ---------------- Licht ----------------
function drawLighting(camX, camY, tx, ty, now) {
  const map = G.map;
  const LS = 4;     // Lichtkarte in Viertel-Auflösung (weich und schnell)
  const lw = Math.ceil(canvas.width / LS), lh = Math.ceil(canvas.height / LS);
  if (!lightC || lightC.width !== lw || lightC.height !== lh) { lightC = makeCanvas(lw, lh); lightG = lightC.getContext('2d'); }
  const g = lightG;
  const toL = (x, y) => [((x - camX) * Z + canvas.width / 2) / LS, ((y - camY) * Z + canvas.height / 2) / LS];
  const zl = Z / LS;
  g.globalCompositeOperation = 'source-over';
  g.clearRect(0, 0, lw, lh);
  if (map.kind === 'camp') {
    // Abendstimmung im Lager
    const gr = g.createLinearGradient(0, 0, 0, lh);
    gr.addColorStop(0, 'rgba(60,20,70,0.08)'); gr.addColorStop(1, 'rgba(25,10,40,0.16)');
    g.fillStyle = gr; g.fillRect(0, 0, lw, lh);
  } else {
    g.fillStyle = map.boss ? 'rgba(6,3,10,0.80)' : 'rgba(6,3,10,0.90)'; g.fillRect(0, 0, lw, lh);
  }
  g.globalCompositeOperation = 'destination-out';
  const hole = (x, y, r, a = 1) => {
    const [lx, ly] = toL(x, y), rr = r * zl;
    if (lx < -rr || ly < -rr || lx > lw + rr || ly > lh + rr) return;
    const gr = g.createRadialGradient(lx, ly, 0, lx, ly, rr);
    gr.addColorStop(0, `rgba(0,0,0,${a})`); gr.addColorStop(0.55, `rgba(0,0,0,${a * 0.75})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(lx, ly, rr, 0, 7); g.fill();
  };
  for (const P of playersList()) { const x = P.id === MY_ID ? ME.x : P.rx ?? P.x, y = P.id === MY_ID ? ME.y : P.ry ?? P.y; hole(x, y - 16, P.down ? 90 : 210, 1); }
  for (const t of map.torches) hole(t.x, t.y - 20, (t.big ? 170 : 115) + Math.sin(now * 11 + t.x) * 5, 0.9);
  for (const p of G.projs) if (p.kind !== 'pfeil' && p.kind !== 'pfeilE' && p.kind !== 'knochen') hole(p.x, p.y, 60, 0.8);
  for (const z of G.zones) if (z.kind === 'meteor' || z.kind === 'kreis' || z.kind === 'weihe' || z.kind === 'warn') hole(z.x, z.y, z.r * 1.3, 0.6);
  for (const ex of G.exits) hole(ex.x, ex.y - 20, 110, 0.8);
  for (const e of G.enemies) if (e.type === 'irrlicht' || e.boss) hole(e.rx ?? e.x, (e.ry ?? e.y) - 20, e.boss ? 140 : 60, 0.6);
  for (const d of G.drops) if (d.kind === 'pile' || (d.kind === 'chest' && !d.open)) hole(d.x, d.y, 40, 0.4);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(lightC, 0, 0, lw * LS, lh * LS);
  ctx.imageSmoothingEnabled = false;
  // warmes Leuchten
  ctx.setTransform(Z, 0, 0, Z, tx, ty);
  ctx.globalCompositeOperation = 'lighter';
  for (const t of map.torches) {
    const r = (t.big ? 90 : 48) + Math.sin(now * 9 + t.x) * 3;
    const gr = ctx.createRadialGradient(t.x, t.y - 22, 0, t.x, t.y - 22, r);
    gr.addColorStop(0, 'rgba(255,150,60,0.28)'); gr.addColorStop(1, 'rgba(255,120,40,0)');
    ctx.fillStyle = gr; ctx.fillRect(t.x - r, t.y - 22 - r, r * 2, r * 2);
  }
  for (const p of G.projs) {
    if (p.kind === 'pfeil' || p.kind === 'pfeilE' || p.kind === 'knochen') continue;
    const c = p.kind === 'feuer' ? '255,120,50' : p.kind === 'licht' ? '255,240,160' : p.kind === 'dorn' ? '150,240,120' : p.kind === 'funke' ? '120,240,240' : '255,110,220';
    const gr = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 26);
    gr.addColorStop(0, `rgba(${c},0.45)`); gr.addColorStop(1, `rgba(${c},0)`);
    ctx.fillStyle = gr; ctx.fillRect(p.x - 26, p.y - 26, 52, 52);
  }
  for (const p of FX.parts) if (p.glow) { ctx.fillStyle = p.col; ctx.globalAlpha = clamp(p.life / p.max, 0, 1) * 0.6; ctx.fillRect(p.x - 2, p.y - p.z - 2, 4, 4); }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
}

// Anzeige im Spiel: Lebensbalken, Fähigkeiten, Gruppe, Karte, Boss
'use strict';

function hudU() { return Math.max(0.8, canvas.height / 760); }

function drawHud(dt) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const U = hudU(), W = canvas.width, H = canvas.height;
  const P = myP();
  drawParty(U);
  drawTopRight(U, W);
  drawBossBar(U, W);
  if (P) drawActionBar(U, W, H, P);
  drawCenterInfo(U, W, H, P);
  drawCrosshair(U);
}

function panel(x, y, w, h, alpha = 0.82) {
  ctx.fillStyle = `rgba(28,13,23,${alpha})`; ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = '#b5742a'; ctx.lineWidth = 2; ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
}
function bar(x, y, w, h, frac, col, back = '#2a1520') {
  ctx.fillStyle = '#1c0d17'; ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
  ctx.fillStyle = back; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = col; ctx.fillRect(x, y, Math.round(w * clamp(frac, 0, 1)), h);
  ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(x, y, Math.round(w * clamp(frac, 0, 1)), Math.max(1, h * 0.3));
}
function portrait(P, x, y, s) {
  const img = IMG[heroImgName(P.cls, P.gender, P.id === MY_ID ? ME.form : P.form)]; if (!img) return;
  ctx.fillStyle = '#22101d'; ctx.fillRect(x, y, s, s);
  const sw = img.width * 0.78, sx = (img.width - sw) / 2;
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, s, s); ctx.clip();
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(img, sx, 0, sw, sw, x, y + 2, s, s);
  ctx.imageSmoothingEnabled = false;
  if (P.down) { ctx.fillStyle = 'rgba(40,0,0,0.55)'; ctx.fillRect(x, y, s, s); }
  ctx.restore();
  ctx.strokeStyle = CLASSES[P.cls].color; ctx.lineWidth = 2; ctx.strokeRect(x + 1, y + 1, s - 2, s - 2);
}

function drawParty(U) {
  const list = playersList().sort((a, b) => (a.id === MY_ID ? -1 : b.id === MY_ID ? 1 : 0));
  let y = 12 * U;
  for (const P of list) {
    const s = 46 * U, x = 12 * U, w = 190 * U;
    panel(x, y, w, s + 8 * U);
    portrait(P, x + 4 * U, y + 4 * U, s);
    const bx = x + s + 10 * U;
    txt(P.name, bx, y + 13 * U, 13 * U / DPR, P.id === MY_ID ? '#f0b54a' : '#f8e3b8');
    const C = CLASSES[P.cls];
    txt(C.name[P.gender ? 1 : 0], bx + w - s - 18 * U, y + 13 * U, 10 * U / DPR, C.color, 'right', false);
    bar(bx, y + 25 * U, w - s - 20 * U, 10 * U, P.hp / P.maxHp, P.hp / P.maxHp < 0.3 ? '#e0564f' : '#6fcf5a');
    txt(P.down ? (P.dead ? 'bewusstlos' : `gefallen ${Math.ceil(P.downT)}s`) : `${Math.max(0, Math.round(P.hp))} / ${P.maxHp}`, bx + (w - s - 20 * U) / 2, y + 30 * U, 9 * U / DPR, '#fff', 'center');
    // Buffs
    let ix = bx;
    const B = P.buffs || {};
    const bmap = { taunt: ['schrei', '#e0564f'], fell: ['fell', '#c08a5a'], segen: ['segen', '#f0b54a'], howl: ['heulen', '#9fdcff'] };
    for (const k in B) if (bmap[k]) { ctx.drawImage(icon(bmap[k][0]), ix, y + 40 * U, 13 * U, 13 * U); ix += 15 * U; }
    if (P.hot || (P.hots && P.hots.length)) { ctx.drawImage(icon('verjuengung'), ix, y + 40 * U, 13 * U, 13 * U); ix += 15 * U; }
    y += s + 14 * U;
  }
}

function drawTopRight(U, W) {
  const x = W - 12 * U;
  let y = 20 * U;
  const gold = G.mode === 'dungeon' ? G.runGold : SAVE.gold;
  ctx.drawImage(SPR.gold[0], x - 150 * U, y - 9 * U, 18 * U, 18 * U);
  txt(`${gold}`, x - 126 * U, y, 18 * U / DPR, '#ffd24a');
  txt(G.mode === 'dungeon' ? 'Beute' : 'Gold', x, y, 11 * U / DPR, '#c8b090', 'right', false);
  y += 22 * U;
  if (G.mode === 'dungeon') {
    txt(`Ebene ${G.floor}`, x, y, 15 * U / DPR, '#f8e3b8', 'right'); y += 17 * U;
    txt(biomeFor(G.floor).name, x, y, 11 * U / DPR, '#c8b090', 'right', false); y += 16 * U;
  } else if (G.mode === 'camp') {
    txt('Lager', x, y, 15 * U / DPR, '#f8e3b8', 'right'); y += 18 * U;
  }
  if (Net.role === 'host' && Net.code) {
    txt(`Lobby-Code: ${Net.code}`, x, y, 14 * U / DPR, '#9fdcff', 'right'); y += 16 * U;
    txt(`${playersList().length}/${MAX_PLAYERS} Spieler`, x, y, 11 * U / DPR, '#c8b090', 'right', false); y += 14 * U;
  } else if (Net.role === 'client') {
    txt(`Gruppe ${Net.code} · ${playersList().length}/${MAX_PLAYERS}`, x, y, 12 * U / DPR, '#9fdcff', 'right'); y += 14 * U;
  }
  if (G.mode === 'dungeon') drawMinimap(U, W, y + 6 * U);
}

function drawMinimap(U, W, y0) {
  const m = G.map; if (!m || !m.explored) return;
  const size = 150 * U, sc = size / Math.max(m.W, m.H);
  const x0 = W - 12 * U - size;
  ctx.fillStyle = 'rgba(14,7,14,0.75)'; ctx.fillRect(x0 - 4, y0 - 4, size + 8, size + 8);
  ctx.strokeStyle = '#b5742a'; ctx.lineWidth = 2; ctx.strokeRect(x0 - 3, y0 - 3, size + 6, size + 6);
  ctx.fillStyle = 'rgba(200,180,220,0.45)';
  for (let ty = 0; ty < m.H; ty++) for (let tx = 0; tx < m.W; tx++) {
    const i = ty * m.W + tx;
    if (m.explored[i] && m.tiles[i] === 0) ctx.fillRect(x0 + tx * sc, y0 + ty * sc, Math.ceil(sc), Math.ceil(sc));
  }
  for (const ex of G.exits) {
    const tx = Math.floor(ex.x / T), ty = Math.floor(ex.y / T);
    if (m.explored[ty * m.W + tx] || m.boss) { ctx.fillStyle = ex.kind === 'home' ? '#6db3e8' : '#f0b54a'; ctx.fillRect(x0 + ex.x / T * sc - 3, y0 + ex.y / T * sc - 3, 6, 6); }
  }
  for (const e of G.enemies) if (e.boss) { ctx.fillStyle = '#ff4a4a'; ctx.fillRect(x0 + e.x / T * sc - 3, y0 + e.y / T * sc - 3, 6, 6); }
  for (const P of playersList()) {
    const px = P.id === MY_ID ? ME.x : P.x, py = P.id === MY_ID ? ME.y : P.y;
    ctx.fillStyle = P.id === MY_ID ? '#ffffff' : CLASSES[P.cls].color;
    ctx.fillRect(x0 + px / T * sc - 2.5, y0 + py / T * sc - 2.5, 5, 5);
  }
}

function drawBossBar(U, W) {
  const b = G.enemies.find(e => e.boss);
  if (!b || (!G.bossAwake && b.state === 'sleep')) return;
  const w = Math.min(560 * U, W * 0.5), x = (W - w) / 2, y = 26 * U;
  txt(b.def.name + (b.rage ? '  (wütend)' : ''), W / 2, y - 2 * U, 15 * U / DPR, b.rage ? '#ff6a5a' : '#f0b54a', 'center');
  bar(x, y + 10 * U, w, 14 * U, b.hp / b.maxHp, b.rage ? '#ff3a3a' : '#c0303a');
}

function drawActionBar(U, W, H, P) {
  const st = myStats();
  const slots = [
    { key: 'LMT', id: st.kit.lmb.id, cd: ME.cds.lmb, max: st.kit.lmb.cd },
    { key: 'RMT', id: st.kit.rmb.id, cd: ME.cds.rmb, max: st.kit.rmb.cd * st.cdMul },
    { key: 'Q', id: st.kit.q.id, cd: ME.cds.q, max: st.kit.q.cd * st.cdMul },
    { key: 'Leer', id: 'dash', cd: ME.cds.dash, max: DASH.cd },
    { key: 'F', id: 'trank', cd: ME.cds.pot, max: POTION.cd, count: P.potions, gap: true },
  ];
  if (P.scrolls > 0) slots.push({ key: 'H', id: 'rolle', cd: 0, max: 1, count: P.scrolls });
  const s = 46 * U, gap = 8 * U;
  const total = slots.length * s + (slots.length - 1) * gap + 14 * U;
  let x = (W - total) / 2;
  const y = H - s - 16 * U;
  // Lebensbalken
  const hbw = total, hby = y - 26 * U;
  bar(x, hby, hbw, 14 * U, P.hp / P.maxHp, P.hp / P.maxHp < 0.3 ? '#e0564f' : '#6fcf5a');
  txt(`${Math.max(0, Math.round(P.hp))} / ${P.maxHp}`, x + hbw / 2, hby + 7 * U, 11 * U / DPR, '#fff', 'center');
  // Druiden-Gestalten
  if (SAVE.cls === 'druide') {
    const forms = [['mensch', '1'], ['baer', '2'], ['wolf', '3']];
    const fs = 30 * U;
    let fx = (W - (fs * 3 + 8 * U * 2)) / 2;
    const fy = hby - fs - 10 * U;
    for (const [f, k] of forms) {
      const on = ME.form === f;
      ctx.fillStyle = on ? 'rgba(95,192,138,0.5)' : 'rgba(28,13,23,0.8)'; ctx.fillRect(fx, fy, fs, fs);
      ctx.strokeStyle = on ? '#8ff07a' : '#b5742a'; ctx.lineWidth = 2; ctx.strokeRect(fx + 1, fy + 1, fs - 2, fs - 2);
      ctx.drawImage(icon(f), fx + 4 * U, fy + 4 * U, fs - 8 * U, fs - 8 * U);
      if (ME.cds.form > 0) { ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(fx, fy, fs, fs * ME.cds.form / FORM_CD); }
      txt(k, fx + 4 * U, fy + 6 * U, 9 * U / DPR, '#fff', 'left');
      fx += fs + 8 * U;
    }
  }
  for (const sl of slots) {
    if (sl.gap) x += 14 * U;
    ctx.fillStyle = 'rgba(28,13,23,0.88)'; ctx.fillRect(x, y, s, s);
    ctx.drawImage(icon(sl.id), x + 5 * U, y + 5 * U, s - 10 * U, s - 10 * U);
    if (sl.cd > 0) {
      const k = clamp(sl.cd / sl.max, 0, 1);
      ctx.fillStyle = 'rgba(10,5,10,0.65)';
      ctx.beginPath(); ctx.moveTo(x + s / 2, y + s / 2); ctx.arc(x + s / 2, y + s / 2, s, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k); ctx.closePath();
      ctx.save(); ctx.beginPath(); ctx.rect(x, y, s, s); ctx.clip();
      ctx.beginPath(); ctx.moveTo(x + s / 2, y + s / 2); ctx.arc(x + s / 2, y + s / 2, s, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k); ctx.closePath(); ctx.fill();
      ctx.restore();
      if (sl.max > 1.5) txt(sl.cd >= 1 ? Math.ceil(sl.cd) + '' : sl.cd.toFixed(1), x + s / 2, y + s / 2, 15 * U / DPR, '#fff', 'center');
    }
    if (sl.count !== undefined) { if (sl.count <= 0) { ctx.fillStyle = 'rgba(10,5,10,0.6)'; ctx.fillRect(x, y, s, s); } txt('' + sl.count, x + s - 5 * U, y + s - 9 * U, 13 * U / DPR, '#fff', 'right'); }
    ctx.strokeStyle = sl.cd > 0 ? '#6b4a2a' : '#f0b54a'; ctx.lineWidth = 2; ctx.strokeRect(x + 1, y + 1, s - 2, s - 2);
    txt(sl.key, x + 4 * U, y + 8 * U, 9 * U / DPR, '#f8e3b8', 'left');
    x += s + gap;
  }
}

function drawCenterInfo(U, W, H, P) {
  let y = H * 0.24;
  if (G.recall) { txt(`Heimkehr in ${Math.ceil(G.recall.t)} …`, W / 2, y, 20 * U / DPR, '#9fdcff', 'center'); y += 26 * U; }
  if (G.ready && G.ready.need) {
    const name = G.ready.kind === 'dungeon' ? 'Betrete den Dungeon' : G.ready.kind === 'stairs' ? 'Abstieg' : 'Heimkehr';
    const msg = G.ready.n < G.ready.need ? `${name}: warte auf die Gruppe (${G.ready.n}/${G.ready.need})` : `${name} …`;
    txt(msg, W / 2, y, 17 * U / DPR, '#f0b54a', 'center'); y += 24 * U;
  }
  if (P && P.down) {
    txt(P.dead ? 'Du bist bewusstlos' : 'Du bist gefallen!', W / 2, H * 0.4, 30 * U / DPR, '#ff6a5a', 'center');
    txt(P.dead ? 'Auf der nächsten Ebene wachst du wieder auf.' : (playersList().length > 1 ? `Ein Mitspieler kann dich mit E wiederbeleben (${Math.ceil(P.downT)}s)` : 'Allein gibt es keine Rettung …'), W / 2, H * 0.4 + 32 * U, 15 * U / DPR, '#f8e3b8', 'center');
  }
  if (G.mode === 'camp' && SAVE.stats.runs === 0 && !G.ready) {
    txt('Sprich mit den Leuten im Lager [E] oder geh durch das Portal oben, um loszuziehen.', W / 2, 70 * U, 14 * U / DPR, '#f8e3b8', 'center', false);
  }
}

function drawCrosshair(U) {
  if (Input.blocked) return;
  const x = Input.mx, y = Input.my, r = 7 * U;
  ctx.strokeStyle = '#1c0d17'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.stroke();
  ctx.strokeStyle = '#f8e3b8'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.stroke();
  ctx.fillStyle = '#f0b54a'; ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
}

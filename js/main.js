// Spielablauf: eigene Figur steuern, Spielschleife, Wechsel zwischen Lager und Dungeon
'use strict';

let STATE = 'loading';      // loading | title | menu | classes | play
let PAUSED = false;
const CAM = { x: 0, y: 0 };

// Die eigene Figur (wird hier gesteuert, der Host bekommt die Position)
const ME = {
  x: 0, y: 0, face: 1, ax: 0, ay: 0, e: false, moving: false, tp: 0, form: 'mensch',
  dashT: 0, dashVx: 0, dashVy: 0, cds: { lmb: 0, rmb: 0, q: 0, pot: 0, form: 0, dash: 0 },
  atkT: 0, atkA: 0, leap: null, walkT: 0, st: null, stKey: '',
};
function myP() { return G.players[MY_ID]; }
function myStats() {
  const key = SAVE.cls + ME.form + JSON.stringify(gearOf(SAVE.cls)) + JSON.stringify(talentsOf(SAVE.cls));
  if (key !== ME.stKey) { ME.st = computeStats(sanitizeProfile(myProfile()), ME.form); ME.stKey = key; }
  return ME.st;
}
function syncMeFromHost() {
  const P = myP(); if (!P) return;
  if (P.tp !== ME.tp) { ME.x = P.x; ME.y = P.y; ME.tp = P.tp; ME.form = P.form; ME.leap = null; ME.dashT = 0; CAM.x = ME.x; CAM.y = ME.y - 20; }
}

// ---------------- Spielstart ----------------
function beginSolo() {
  Net.close(); IS_HOST = true; MY_ID = 'p0';
  startHostWorld();
}
function startHostWorld() {
  G.players = {}; G.events = []; G.nextId = 1;
  const P = makePlayer(MY_ID, sanitizeProfile(myProfile()), 0, 0);
  G.players[MY_ID] = P;
  enterCamp();
  syncMeFromHost();
  enterPlay();
}
function beginClient() {
  IS_HOST = false;
  G.mode = 'none'; G.players = {}; G.enemies = []; G.projs = []; G.drops = []; G.zones = []; G.exits = [];
  ME.tp = -1;
  enterPlay();
}
function enterPlay() {
  STATE = 'play'; PAUSED = false;
  ['title', 'menu', 'classes', 'pause', 'runEnd', 'dialog'].forEach(s => show(s, false));
  Input.blocked = false;
}
function leaveToMenu(msg) {
  Net.close();
  G.mode = 'none'; G.map = null; G.players = {};
  Sound.startMusic('menu');
  STATE = 'menu';
  ['pause', 'runEnd', 'dialog', 'classes'].forEach(s => show(s, false));
  showMenu(msg);
}
function onHostLost() { leaveToMenu('Die Verbindung zum Host wurde getrennt.'); }

function onMapChanged() {
  FX.clear();
  if (G.map) { CAM.x = G.map.start.x; CAM.y = G.map.start.y; }
  ME.leap = null; ME.dashT = 0;
  if (G.mode === 'camp') Sound.startMusic('camp');
  else if (G.mode === 'dungeon') {
    Sound.startMusic('dungeon');
    if (G.floor > 0) toast(`Ebene ${G.floor} · ${biomeFor(G.floor).name}${G.floor % BOSS_EVERY === 0 ? ' · Bossebene!' : ''}`, 3200);
    SAVE.stats.deepest = Math.max(SAVE.stats.deepest, G.floor); writeSave();
  }
}
// Ein Lauf ist vorbei (Heimkehr oder Niederlage)
function onRunEnd(sum) {
  const me = sum.players.find(p => p.id === MY_ID);
  SAVE.gold += sum.kept;
  SAVE.stats.runs++; SAVE.stats.goldTotal += sum.kept; SAVE.stats.deepest = Math.max(SAVE.stats.deepest, sum.floor);
  if (me) {
    const g = gearOf(SAVE.cls);
    g.wDur = me.wDur; g.aDur = me.aDur;
    SAVE.potions = Math.min(potionCap(), me.potions); SAVE.scrolls = me.scrolls;
    SAVE.stats.kills += me.kills;
  }
  writeSave();
  showRunEnd(sum);
  setTimeout(sendProfile, 300);
}
// Spielstand-Änderung (Händler, Klassenwechsel) an den Host
function sendProfile() {
  ME.stKey = '';
  const prof = sanitizeProfile(myProfile());
  if (IS_HOST) { const P = myP(); if (P) { updateProfile(P, prof); ME.form = P.form; } }
  else Net.send({ t: 'prof', prof });
}

// ---------------- Eigene Figur ----------------
function mouseWorld() { return { x: CAM.x + (Input.mx - canvas.width / 2) / Z, y: CAM.y + (Input.my - canvas.height / 2) / Z }; }

function tryCast(slot, extra) {
  const P = myP(); if (!P || P.down || P.dead) return;
  const st = myStats();
  const m = mouseWorld();
  let land;
  if (slot === 'pot') { if (ME.cds.pot > 0 || P.potions <= 0) { if (P.potions <= 0) toastOnce('Keine Heiltränke mehr'); return; } if (P.hp >= P.maxHp) { toastOnce('Du bist schon voll geheilt'); return; } ME.cds.pot = POTION.cd; }
  else if (slot === 'scroll') { if (P.scrolls <= 0) { toastOnce('Keine Heimkehrrolle (Händlerin im Lager)'); return; } if (G.mode !== 'dungeon') return; }
  else if (slot === 'form') {
    if (SAVE.cls !== 'druide' || ME.form === extra || ME.cds.form > 0) return;
    ME.form = extra; ME.cds.form = FORM_CD; ME.stKey = '';
  } else {
    const sk = st.kit[slot]; if (!sk || ME.cds[slot] > 0) return;
    ME.cds[slot] = sk.cd * (slot === 'lmb' ? 1 : st.cdMul);
    ME.atkT = 0.22; ME.atkA = angTo(ME.x, ME.y - 14, m.x, m.y);
    ME.face = m.x < ME.x ? -1 : 1;
    if (sk.id === 'sprung') {
      // Sprung: Ziel begrenzen und selbst hinspringen
      const a = angTo(ME.x, ME.y, m.x, m.y), dd = Math.min(170, dist(ME.x, ME.y, m.x, m.y));
      const probe = { x: ME.x, y: ME.y };
      moveBody(G.map, probe, Math.cos(a) * dd, Math.sin(a) * dd, 10);
      ME.leap = { fx: ME.x, fy: ME.y, tx: probe.x, ty: probe.y, t: 0, dur: 0.26 };
      land = { x: probe.x, y: probe.y };
    }
  }
  if (IS_HOST) { pushMeToHost(); castSkill(P, slot, m.x, m.y, slot === 'form' ? extra : land); }
  else Net.send({ t: 'c', s: slot, ax: Math.round(m.x), ay: Math.round(m.y), x: r1(ME.x), y: r1(ME.y), tp: ME.tp, f: extra, land });
}
let lastToast = 0;
function toastOnce(m) { if (performance.now() - lastToast > 1200) { toast(m); lastToast = performance.now(); } }

function updateMe(dt) {
  const P = myP();
  for (const k in ME.cds) ME.cds[k] = Math.max(0, ME.cds[k] - dt);
  ME.atkT = Math.max(0, ME.atkT - dt);
  if (!P || !G.map) return;
  const m = mouseWorld(); ME.ax = m.x; ME.ay = m.y;
  ME.e = Input.down('KeyE');
  if (P.down || P.dead) { ME.moving = false; return; }
  const st = myStats();
  // Bewegung
  let mx = 0, my = 0;
  if (Input.down('KeyW') || Input.down('ArrowUp')) my -= 1;
  if (Input.down('KeyS') || Input.down('ArrowDown')) my += 1;
  if (Input.down('KeyA') || Input.down('ArrowLeft')) mx -= 1;
  if (Input.down('KeyD') || Input.down('ArrowRight')) mx += 1;
  const len = Math.hypot(mx, my); if (len) { mx /= len; my /= len; }
  if (ME.leap) {
    const L = ME.leap; L.t += dt;
    const k = Math.min(1, L.t / L.dur);
    ME.x = lerp(L.fx, L.tx, k); ME.y = lerp(L.fy, L.ty, k); ME.leapZ = Math.sin(k * Math.PI) * 26;
    if (k >= 1) { ME.leap = null; ME.leapZ = 0; }
  } else if (ME.dashT > 0) {
    ME.dashT -= dt;
    moveBody(G.map, ME, ME.dashVx * dt, ME.dashVy * dt, 10);
    if (Math.random() < 0.8) FX.burst(ME.x, ME.y - 4, '#e8e0cc', 1, 30, 0.35, 2.5, { up: 20 });
  } else {
    const spd = st.speed * (P.buffs && P.buffs.howl ? 1.15 : 1) * (ME.atkT > 0 && !['wolf'].includes(ME.form) ? 0.75 : 1);
    moveBody(G.map, ME, mx * spd * dt, my * spd * dt, 10);
    ME.moving = len > 0;
    if (ME.moving) ME.walkT += dt;
  }
  if (ME.atkT <= 0) ME.face = m.x < ME.x ? -1 : 1;
  // Ausweichen
  if (Input.hit('Space') && ME.cds.dash <= 0 && ME.dashT <= 0 && !ME.leap) {
    const a = len ? Math.atan2(my, mx) : angTo(ME.x, ME.y, m.x, m.y);
    ME.dashT = DASH.time; ME.dashVx = Math.cos(a) * DASH.dist / DASH.time; ME.dashVy = Math.sin(a) * DASH.dist / DASH.time;
    ME.cds.dash = DASH.cd;
    FX.burst(ME.x, ME.y, '#e8e0cc', 8, 80, 0.4, 3, { up: 30 });
    if (IS_HOST) { pushMeToHost(); castSkill(P, 'dash'); } else { Net.send({ t: 'c', s: 'dash', tp: ME.tp }); Sound.play('dash'); }
  }
  // Fähigkeiten (in der Basis nur an Übungspuppen sinnvoll, geht aber überall)
  const busy = ME.leap || ME.dashT > 0;
  if (!busy) {
    if (Input.mouse(0)) tryCast('lmb');
    if (Input.click(2)) tryCast('rmb');
    if (Input.hit('KeyQ')) tryCast('q');
  }
  if (Input.hit('KeyF')) tryCast('pot');
  if (Input.hit('KeyH')) tryCast('scroll');
  if (SAVE.cls === 'druide') {
    if (Input.hit('Digit1')) tryCast('form', 'mensch');
    if (Input.hit('Digit2')) tryCast('form', 'baer');
    if (Input.hit('Digit3')) tryCast('form', 'wolf');
  }
  // Mit NPCs sprechen
  if (G.mode === 'camp' && Input.hit('KeyE')) {
    const n = nearNpc(); if (n) openNpc(n.id);
  }
}
function nearNpc() {
  if (!G.map || !G.map.npcs) return null;
  let best = null, bd = 52;
  for (const n of G.map.npcs) { const d = dist(ME.x, ME.y, n.x, n.y); if (d < bd) { bd = d; best = n; } }
  return best;
}
function pushMeToHost() {
  const P = myP(); if (!P) return;
  if (P.tp !== ME.tp) { syncMeFromHost(); return; }
  P.x = ME.x; P.y = ME.y; P.face = ME.face; P.ax = ME.ax; P.ay = ME.ay; P.e = ME.e; P.moving = ME.moving;
}

// ---------------- Kamera ----------------
function updateCamera(dt) {
  const m = mouseWorld();
  const tx = ME.x + clamp((m.x - ME.x) * 0.12, -40, 40), ty = ME.y - 20 + clamp((m.y - ME.y) * 0.12, -30, 30);
  const k = 1 - Math.exp(-dt * 8);
  CAM.x += (tx - CAM.x) * k; CAM.y += (ty - CAM.y) * k;
  if (G.map) {
    const W = G.map.W * T, H = G.map.H * T;
    if (W > VW) CAM.x = clamp(CAM.x, VW / 2, W - VW / 2); else CAM.x = W / 2;
    if (H > VH) CAM.y = clamp(CAM.y, VH / 2, H - VH / 2); else CAM.y = H / 2;
  }
}

// ---------------- Mitspieler: weich bewegen ----------------
function smoothRemote(dt) {
  const k = 1 - Math.exp(-dt * 14);
  for (const P of playersList()) {
    if (P.id === MY_ID) { P.rx = ME.x; P.ry = ME.y; continue; }
    if (P.rx === undefined || dist2(P.rx, P.ry, P.x, P.y) > 200 * 200) { P.rx = P.x; P.ry = P.y; }
    P.rx += (P.x - P.rx) * k; P.ry += (P.y - P.ry) * k;
  }
  for (const e of G.enemies) {
    if (IS_HOST) { e.rx = e.x; e.ry = e.y; continue; }
    if (e.rx === undefined || dist2(e.rx, e.ry, e.x, e.y) > 150 * 150) { e.rx = e.x; e.ry = e.y; }
    e.rx += (e.x - e.rx) * k; e.ry += (e.y - e.ry) * k;
    e.anim = (e.anim || 0) + dt;
  }
  if (!IS_HOST) for (const p of G.projs) { p.x += p.vx * dt; p.y += p.vy * dt; }
  for (const d of G.drops) { d.age = (d.age || 0) + dt; }
}

// ---------------- Schleife ----------------
let lastT = performance.now();
function frame(now) {
  let dt = Math.min(0.05, (now - lastT) / 1000); lastT = now;
  if (STATE === 'play' && G.map) {
    const solo = Net.role === 'solo';
    if (!(PAUSED && solo)) {
      updateMe(dt);
      if (IS_HOST) {
        pushMeToHost();
        hostUpdate(dt);
        for (const e of G.events) applyEvent(e);
        Net.hostTick(dt);
        G.events.length = 0;
        syncMeFromHost();
      } else {
        Net.clientTick(dt);
      }
      smoothRemote(dt);
      FX.update(dt);
      updateCamera(dt);
      updateMusic();
      updateExplored();
    }
    render();
    drawHud(dt);
  } else if (STATE === 'play') {
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#0b0710'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    txt('Verbinde mit der Gruppe …', canvas.width / 2, canvas.height / 2, 20, '#f0b54a', 'center');
  }
  if (STATE === 'play' && Input.pressed.has('Escape')) togglePause(!PAUSED);
  Input.endFrame();
  requestAnimationFrame(frame);
}
function updateMusic() {
  if (G.mode !== 'dungeon') return;
  const bossAlive = G.bossAwake && G.enemies.some(e => e.boss);
  Sound.startMusic(bossAlive ? 'boss' : 'dungeon');
}
function updateExplored() {
  const m = G.map; if (!m || m.kind !== 'dungeon') return;
  const tx = Math.floor(ME.x / T), ty = Math.floor(ME.y / T), R = 7;
  for (let y = ty - R; y <= ty + R; y++) for (let x = tx - R; x <= tx + R; x++) if (x >= 0 && y >= 0 && x < m.W && y < m.H && (x - tx) ** 2 + (y - ty) ** 2 <= R * R) m.explored[y * m.W + x] = 1;
}

// Läuft das Fenster im Hintergrund (minimiert, anderer Tab), hält der Browser die Bildschleife an.
// Damit die Welt für die Mitspieler weiterläuft, tickt dann ein Hintergrund-Takt die Logik weiter.
let bgLast = 0;
function startBackgroundTicker() {
  try {
    const src = 'setInterval(() => postMessage(0), 33);';
    const w = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
    w.onmessage = () => {
      const now = performance.now();
      if (STATE !== 'play' || !G.map || now - lastT < 250) { bgLast = now; return; }   // Bildschleife läuft noch
      const dt = Math.min(0.1, (now - (bgLast || now)) / 1000); bgLast = now;
      if (dt <= 0) return;
      if (IS_HOST) {
        if (Net.role === 'solo') return;              // allein: einfach anhalten
        ME.moving = false; pushMeToHost();
        hostUpdate(dt); for (const e of G.events) if (e.k !== 'sfx') applyEvent(e);
        Net.hostTick(dt); G.events.length = 0; syncMeFromHost();
        FX.update(dt);
      } else { ME.moving = false; Net.clientTick(dt); }
    };
  } catch (e) { console.warn('Kein Hintergrund-Takt', e); }
}

// ---------------- Start ----------------
function boot() {
  buildSprites(); buildTiles();
  loadImages(() => {
    el('loading').remove();
    initUi();
    STATE = 'title'; show('title');
    startBackgroundTicker();
    requestAnimationFrame(frame);
  });
}
boot();

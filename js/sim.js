// Spiellogik. Läuft beim Host (auch im Solo-Spiel). Andere Spieler bekommen den Zustand übers Netz.
'use strict';

const G = {
  mode: 'none', floor: 0, seed: 1, map: null,
  players: {}, enemies: [], projs: [], drops: [], zones: [], exits: [],
  time: 0, runGold: 0, nextId: 1, events: [], flow: null, flowT: 0,
  ready: null, recall: null, wipeT: 0, bossId: 0, bossAwake: false, runStats: null,
};
let IS_HOST = true;
let MY_ID = 'p0';
const nid = () => G.nextId++;

function emit(e) { G.events.push(e); }
function playersList() { return Object.values(G.players); }
function alivePlayers() { return playersList().filter(p => !p.down && !p.dead); }
function partySize() { return Math.max(1, playersList().length); }

// ---------------- Spieler ----------------
function makePlayer(id, prof, x, y) {
  const P = {
    id, prof, name: prof.name, cls: prof.cls, gender: prof.gender, form: 'mensch',
    x, y, face: 1, ax: x + 50, ay: y, moving: false, e: false,
    hp: 1, maxHp: 1, down: false, dead: false, downT: 0, reviveP: 0, iframes: 0, hurtT: 0, atkT: 0, atkA: 0,
    buffs: {}, hots: [], cds: { lmb: 0, rmb: 0, q: 0, pot: 0, form: 0, dash: 0 },
    potions: prof.potions, scrolls: prof.scrolls, wDur: prof.gear.wDur, aDur: prof.gear.aDur, kills: 0, dmg: 0, healed: 0,
  };
  refreshStats(P, true);
  return P;
}
function refreshStats(P, full) {
  const ratio = P.maxHp > 1 ? P.hp / P.maxHp : 1;
  const prof = Object.assign({}, P.prof, { gear: Object.assign({}, P.prof.gear, { wDur: P.wDur, aDur: P.aDur }) });
  P.st = computeStats(prof, P.form);
  P.maxHp = P.st.maxHp;
  P.hp = full ? P.maxHp : Math.max(1, Math.round(P.maxHp * ratio));
}
function updateProfile(P, prof) {
  P.prof = prof; P.name = prof.name;
  if (P.cls !== prof.cls) { P.cls = prof.cls; P.form = 'mensch'; }
  P.gender = prof.gender; P.potions = prof.potions; P.scrolls = prof.scrolls;
  P.wDur = prof.gear.wDur; P.aDur = prof.gear.aDur;
  refreshStats(P, G.mode === 'camp');
}

function dmgMulOf(P) { return P.st.dmgMul * (P.buffs.howl ? 1 + P.buffs.howl.v : 1); }
function playerDR(P) {
  let m = 1;
  for (const k of ['taunt', 'fell', 'segen']) if (P.buffs[k]) m *= 1 - P.buffs[k].v;
  return m;
}

function hurtPlayer(P, dmg, srcName) {
  if (G.mode !== 'dungeon' || P.down || P.dead || P.iframes > 0) return;
  let d = armorReduce(dmg, P.st.armor) * playerDR(P);
  d = Math.max(1, Math.round(d));
  P.hp -= d; P.hurtT = 0.2; P.iframes = 0.22;
  P.aDur = Math.max(0, P.aDur - DURABILITY.armorLossPerHit);
  emit({ k: 'num', x: P.x, y: P.y - 40, v: d, c: '#ff6a5a' });
  emit({ k: 'burst', x: P.x, y: P.y - 18, c: ['#c0303a', '#ff6a5a'], n: 6, s: 90 });
  if (P.id === MY_ID) { FX.addShake(3); } else emit({ k: 'sfx', n: 'hurt' });
  if (P.hp <= 0) downPlayer(P, srcName);
}
function downPlayer(P, srcName) {
  P.hp = 0; P.down = true; P.downT = DOWN_TIME; P.reviveP = 0; P.hots = []; P.buffs = {};
  P.wDur = Math.max(0, P.wDur - DURABILITY.deathLoss); P.aDur = Math.max(0, P.aDur - DURABILITY.deathLoss);
  emit({ k: 'sfx', n: 'down' });
  emit({ k: 'toast', m: `${P.name} ist gefallen${srcName ? ' (' + srcName + ')' : ''}!` });
  emit({ k: 'burst', x: P.x, y: P.y - 16, c: ['#ff6a5a', '#fff'], n: 20, s: 140 });
}
function revivePlayer(P, frac) {
  P.down = false; P.dead = false; P.hp = Math.round(P.maxHp * frac); P.iframes = 1.5; P.reviveP = 0;
  emit({ k: 'sfx', n: 'revive' });
  emit({ k: 'sparkle', x: P.x, y: P.y - 20, c: '#fff3a0', n: 18, r: 20 });
  emit({ k: 'ring', x: P.x, y: P.y, r: 50, c: '#fff3a0', l: 0.6 });
}
function healPlayer(P, amount, src, silent) {
  if (P.down || P.dead) return 0;
  const a = Math.round(amount * (src ? src.st.healMul : 1));
  const real = Math.min(a, P.maxHp - P.hp);
  P.hp += real;
  if (src) src.healed += real;
  if (!silent && a > 0) emit({ k: 'num', x: P.x, y: P.y - 44, v: '+' + a, c: '#8ff07a' });
  return real;
}

// ---------------- Gegner treffen ----------------
function hurtEnemy(e, dmg, P, o = {}) {
  if (e.dead || e.inv > 0) return;
  let d = dmg * (P ? dmgMulOf(P) : 1);
  let crit = false;
  const cc = P && P.cls === 'schuetze' ? 0.2 : 0.08;
  if (!o.noCrit && Math.random() < cc) { crit = true; d *= P && P.cls === 'schuetze' ? 2 : 1.6; }
  d = Math.max(1, Math.round(d * (e.vuln || 1)));
  e.hp -= d; e.flash = 0.12;
  if (P) { P.dmg += d; P.wDur = Math.max(0, P.wDur - DURABILITY.weaponLossPerHit); }
  emit({ k: 'num', x: e.x, y: e.y - e.h - 6, v: d, c: crit ? '#ffd24a' : '#ffffff', b: crit });
  if (o.kb && !e.boss && !e.heavy) { const a = o.kbA !== undefined ? o.kbA : angTo(P.x, P.y, e.x, e.y); e.kbx = Math.cos(a) * o.kb; e.kby = Math.sin(a) * o.kb; }
  if (o.stun) e.stun = Math.max(e.stun, e.boss ? o.stun * 0.25 : o.stun);
  if (o.slow) e.slow = Math.max(e.slow, o.slow);
  if (o.root) e.root = Math.max(e.root, e.boss ? 0 : o.root);
  if (e.state === 'idle') e.state = 'chase';
  emit({ k: 'sfx', n: crit ? 'crit' : 'hit' });
  if (e.hp <= 0) killEnemy(e, P);
}
function killEnemy(e, P) {
  e.dead = true;
  if (P) P.kills++;
  if (e.type === 'puppe') { e.dead = false; e.hp = e.maxHp; return; }
  emit({ k: 'burst', x: e.x, y: e.y - e.h / 2, c: e.boss ? ['#fff', '#ffd24a', '#ff7ae0'] : ['#e8e0cc', '#9a8a7a', e.col || '#fff'], n: e.boss ? 60 : 14, s: e.boss ? 260 : 130, l: 0.7, up: 120 });
  emit({ k: 'sfx', n: e.boss ? 'bossDie' : 'die' });
  const D = e.boss ? e.def : ENEMIES[e.type];
  let gold = Math.round(randi(D.gold[0], D.gold[1]) * difficulty(1, G.floor).gold * (e.elite ? 3 : 1));
  if (gold > 0) spillGold(e.x, e.y, gold, e.boss ? 18 : Math.min(6, 1 + (gold / 4 | 0)));
  if (Math.random() < (e.elite ? 0.5 : 0.035)) G.drops.push({ id: nid(), kind: 'potion', x: e.x, y: e.y, vx: rand(-40, 40), vy: rand(-40, 40), z: 10, vz: 120 });
  if (e.boss) onBossDead(e);
}
function spillGold(x, y, total, pieces) {
  pieces = Math.max(1, Math.min(pieces, total));
  for (let i = 0; i < pieces; i++) {
    const v = Math.floor(total / pieces) + (i < total % pieces ? 1 : 0);
    const a = rand(0, Math.PI * 2), s = rand(30, 110);
    G.drops.push({ id: nid(), kind: 'gold', v, x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.7, z: 8, vz: rand(90, 170), age: 0 });
  }
}

// ---------------- Fähigkeiten ----------------
// Liefert true, wenn die Fähigkeit ausgeführt wurde
function castSkill(P, slot, ax, ay, extra) {
  if (P.down || P.dead || !P.st) return false;
  const slack = 0.12;
  if (slot === 'dash') { P.iframes = Math.max(P.iframes, DASH.iframes); emit({ k: 'sfx', n: 'dash' }); return true; }
  if (slot === 'pot') {
    if (P.potions <= 0 || P.cds.pot > slack || P.hp >= P.maxHp) return false;
    P.potions--; P.cds.pot = POTION.cd;
    healPlayer(P, P.maxHp * POTION.heal, P);
    emit({ k: 'sfx', n: 'potion' }); emit({ k: 'sparkle', x: P.x, y: P.y - 20, c: '#ff8a8a', n: 12 });
    return true;
  }
  if (slot === 'scroll') {
    if (P.scrolls <= 0 || G.mode !== 'dungeon' || G.recall) return false;
    P.scrolls--; G.recall = { t: 3, by: P.name };
    emit({ k: 'toast', m: `${P.name} liest eine Heimkehrrolle …` }); emit({ k: 'sfx', n: 'portal' });
    return true;
  }
  if (slot === 'form') {
    const f = extra;
    if (P.cls !== 'druide' || !CLASSES.druide.forms[f] || P.form === f || P.cds.form > slack) return false;
    P.form = f; P.cds.form = FORM_CD; refreshStats(P, false);
    emit({ k: 'sfx', n: 'shift' });
    emit({ k: 'burst', x: P.x, y: P.y - 20, c: ['#5fc08a', '#8fc46a', '#d0f0b0', '#8a5a2b'], n: 24, s: 120, up: 100 });
    return true;
  }
  const sk = P.st.kit[slot]; if (!sk) return false;
  if (P.cds[slot] > slack) return false;
  const cd = sk.cd * (slot === 'lmb' ? 1 : P.st.cdMul);
  P.cds[slot] = cd;
  P.ax = ax; P.ay = ay; P.atkT = 0.22; P.atkA = angTo(P.x, P.y - 14, ax, ay);
  if (ax < P.x) P.face = -1; else P.face = 1;
  SKILLS[sk.id](P, sk, ax, ay, extra);
  return true;
}

function meleeHit(P, sk, ax, ay, col, opts = {}) {
  const a = angTo(P.x, P.y - 12, ax, ay);
  const cx = P.x, cy = P.y - 10;
  let hits = 0;
  for (const e of G.enemies) {
    if (e.dead) continue;
    const d = dist(cx, cy, e.x, e.y - e.h * 0.4);
    if (d > sk.range + e.r) continue;
    if (Math.abs(angDiff(a, angTo(cx, cy, e.x, e.y - e.h * 0.4))) > sk.arc / 2 && d > e.r + 8) continue;
    hurtEnemy(e, sk.dmg, P, Object.assign({ kb: 160, kbA: a }, opts)); hits++;
  }
  emit({ k: 'slash', x: P.x, y: P.y, a, r: sk.range, arc: sk.arc, c: col, w: opts.w || 6 });
  emit({ k: 'sfx', n: hits ? 'heavy' : 'swing' });
  if (hits) emit({ k: 'shake', s: 2 });
  return hits;
}
function aoeEnemies(x, y, r, fn) { for (const e of G.enemies) if (!e.dead && dist2(x, y, e.x, e.y) < (r + e.r) * (r + e.r)) fn(e); }
function alliesNear(x, y, r) { return alivePlayers().filter(p => dist2(x, y, p.x, p.y) < r * r); }
function allyAtCursor(P, ax, ay) {
  let best = null, bd = 70 * 70;
  for (const p of alivePlayers()) { const d = dist2(ax, ay, p.x, p.y - 20); if (d < bd) { bd = d; best = p; } }
  return best || P;
}
function shoot(P, kind, ax, ay, sk, o = {}) {
  const a = o.a !== undefined ? o.a : angTo(P.x, P.y - 16, ax, ay);
  const sp = sk.speed || 400;
  G.projs.push(Object.assign({ id: nid(), kind, team: 'p', owner: P.id, x: P.x + Math.cos(a) * 14, y: P.y - 16 + Math.sin(a) * 10, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
    dmg: sk.dmg, life: o.life || 0.9, r: o.r || 5, pierce: o.pierce || 0, hit: [] }, o));
}

const SKILLS = {
  // Krieger
  schwert: (P, sk, ax, ay) => meleeHit(P, sk, ax, ay, '#ffffff'),
  wirbel: (P, sk) => {
    aoeEnemies(P.x, P.y - 10, sk.range, e => hurtEnemy(e, sk.dmg, P, { kb: 220 }));
    emit({ k: 'ring', x: P.x, y: P.y, r: sk.range, c: '#ffffff', l: 0.3, w: 7 });
    emit({ k: 'slash', x: P.x, y: P.y, a: 0, r: sk.range * 0.9, arc: 6.2, c: '#e8ecf0', w: 8 });
    emit({ k: 'sfx', n: 'heavy' }); emit({ k: 'shake', s: 4 });
  },
  schrei: (P, sk) => {
    P.buffs.taunt = { t: sk.dur, v: sk.dr };
    aoeEnemies(P.x, P.y, sk.range, e => { e.taunt = { id: P.id, t: sk.dur }; if (e.state === 'idle') e.state = 'chase'; });
    emit({ k: 'ring', x: P.x, y: P.y, r: sk.range, c: '#e0564f', l: 0.6, w: 6 });
    emit({ k: 'sfx', n: 'roar' }); emit({ k: 'shake', s: 5 });
  },
  // Schütze
  pfeil: (P, sk, ax, ay) => { shoot(P, 'pfeil', ax, ay, sk, { life: 0.8, r: 4 }); emit({ k: 'sfx', n: 'shoot' }); },
  faecher: (P, sk, ax, ay) => {
    const a0 = angTo(P.x, P.y - 16, ax, ay);
    for (let i = 0; i < sk.count; i++) shoot(P, 'pfeil', ax, ay, Object.assign({ speed: 480 }, sk), { a: a0 + (i - (sk.count - 1) / 2) * 0.14, life: 0.6, r: 4, pierce: 1 });
    emit({ k: 'sfx', n: 'shoot' });
  },
  hagel: (P, sk, ax, ay) => { G.zones.push({ id: nid(), kind: 'hagel', x: ax, y: ay, r: sk.radius, t: sk.dur, max: sk.dur, owner: P.id, dmg: sk.dmg, tick: 0 }); emit({ k: 'sfx', n: 'shoot' }); },
  // Magier
  feuerball: (P, sk, ax, ay) => { shoot(P, 'feuer', ax, ay, sk, { life: 1.0, r: 6, aoe: sk.aoe }); emit({ k: 'sfx', n: 'fire' }); },
  frostnova: (P, sk) => {
    aoeEnemies(P.x, P.y - 10, sk.range, e => hurtEnemy(e, sk.dmg, P, { slow: sk.slow, kb: 120 }));
    emit({ k: 'ring', x: P.x, y: P.y, r: sk.range, c: '#9fdcff', l: 0.5, w: 6, f: true });
    emit({ k: 'burst', x: P.x, y: P.y - 10, c: ['#e0f4ff', '#9fdcff', '#6db3e8'], n: 36, s: 260, l: 0.6, up: 60 });
    emit({ k: 'sfx', n: 'frost' });
  },
  meteor: (P, sk, ax, ay) => { G.zones.push({ id: nid(), kind: 'meteor', x: ax, y: ay, r: sk.radius, t: sk.delay, max: sk.delay, owner: P.id, dmg: sk.dmg }); emit({ k: 'sfx', n: 'magic' }); },
  // Priester
  licht: (P, sk, ax, ay) => { shoot(P, 'licht', ax, ay, sk, { life: 0.85, r: 6, heal: sk.heal, healed: [] }); emit({ k: 'sfx', n: 'magic' }); },
  heilung: (P, sk, ax, ay) => {
    const t = allyAtCursor(P, ax, ay);
    healPlayer(t, sk.heal, P);
    if (t !== P) emit({ k: 'beam', x1: P.x, y1: P.y, x2: t.x, y2: t.y, c: '#f3d27a' });
    emit({ k: 'sparkle', x: t.x, y: t.y - 22, c: '#fff3a0', n: 16, r: 16 });
    emit({ k: 'ring', x: t.x, y: t.y, r: 30, c: '#f3d27a', l: 0.5 });
    emit({ k: 'sfx', n: 'heal' });
  },
  kreis: (P, sk) => {
    for (const a of alliesNear(P.x, P.y, sk.radius)) { healPlayer(a, sk.heal, P); a.hots.push({ t: sk.dur, per: sk.hot, src: P.id }); emit({ k: 'sparkle', x: a.x, y: a.y - 20, c: '#fff3a0', n: 12 }); }
    G.zones.push({ id: nid(), kind: 'kreis', x: P.x, y: P.y, r: sk.radius, t: 1.2, max: 1.2 });
    emit({ k: 'sfx', n: 'holy' });
  },
  // Paladin
  hammer: (P, sk, ax, ay) => meleeHit(P, sk, ax, ay, '#ffe9a0', { w: 8 }),
  weihe: (P, sk) => {
    aoeEnemies(P.x, P.y - 10, sk.range, e => hurtEnemy(e, sk.dmg, P, { kb: 140 }));
    for (const a of alliesNear(P.x, P.y, sk.range)) healPlayer(a, sk.heal, P);
    G.zones.push({ id: nid(), kind: 'weihe', x: P.x, y: P.y, r: sk.range, t: 0.6, max: 0.6 });
    emit({ k: 'burst', x: P.x, y: P.y - 10, c: ['#fff3a0', '#f0b54a'], n: 30, s: 200, up: 120 });
    emit({ k: 'sfx', n: 'holy' });
  },
  segen: (P, sk) => {
    for (const a of alliesNear(P.x, P.y, sk.radius)) {
      healPlayer(a, sk.heal, P); a.buffs.segen = { t: sk.dur, v: sk.shield };
      if (a !== P) emit({ k: 'beam', x1: P.x, y1: P.y, x2: a.x, y2: a.y, c: '#f0b54a' });
      emit({ k: 'sparkle', x: a.x, y: a.y - 22, c: '#ffe9a0', n: 10 });
    }
    emit({ k: 'ring', x: P.x, y: P.y, r: sk.radius, c: '#f0b54a', l: 0.7, w: 5 }); emit({ k: 'sfx', n: 'heal' });
  },
  // Druide (Mensch)
  dorn: (P, sk, ax, ay) => { shoot(P, 'dorn', ax, ay, sk, { life: 0.8, r: 4, pierce: 2 }); emit({ k: 'sfx', n: 'shoot' }); },
  verjuengung: (P, sk, ax, ay) => {
    const t = allyAtCursor(P, ax, ay);
    t.hots = t.hots.filter(h => h.kind !== 'verj'); t.hots.push({ t: sk.dur, per: sk.hot, src: P.id, kind: 'verj' });
    if (t !== P) emit({ k: 'beam', x1: P.x, y1: P.y, x2: t.x, y2: t.y, c: '#8fc46a' });
    emit({ k: 'sparkle', x: t.x, y: t.y - 20, c: '#b8f07a', n: 14 }); emit({ k: 'sfx', n: 'heal' });
  },
  wildwuchs: (P, sk) => {
    for (const a of alliesNear(P.x, P.y, sk.radius)) healPlayer(a, sk.heal, P);
    aoeEnemies(P.x, P.y, sk.radius, e => hurtEnemy(e, sk.dmg, P, { root: 2 }));
    G.zones.push({ id: nid(), kind: 'ranken', x: P.x, y: P.y, r: sk.radius, t: 2, max: 2 });
    emit({ k: 'sfx', n: 'shift' });
  },
  // Bär
  pranke: (P, sk, ax, ay) => meleeHit(P, sk, ax, ay, '#ffb0a0', { w: 7 }),
  bruellen: (P, sk) => {
    aoeEnemies(P.x, P.y, sk.range, e => { hurtEnemy(e, sk.dmg, P, { stun: sk.stun, kb: 120 }); e.taunt = { id: P.id, t: 4 }; });
    emit({ k: 'ring', x: P.x, y: P.y, r: sk.range, c: '#c08a5a', l: 0.5, w: 7 }); emit({ k: 'sfx', n: 'roar' }); emit({ k: 'shake', s: 6 });
  },
  fell: (P, sk) => { P.buffs.fell = { t: sk.dur, v: sk.dr }; emit({ k: 'ring', x: P.x, y: P.y, r: 34, c: '#c08a5a', l: 0.5 }); emit({ k: 'sfx', n: 'shift' }); },
  // Wolf
  biss: (P, sk, ax, ay) => meleeHit(P, sk, ax, ay, '#f0f0f0', { w: 4 }),
  sprung: (P, sk, ax, ay, land) => {   // Landepunkt kommt vom Spieler (er bewegt sich selbst)
    const lx = land ? land.x : ax, ly = land ? land.y : ay;
    G.zones.push({ id: nid(), kind: 'sprung', x: lx, y: ly, r: 52, t: 0.26, max: 0.26, owner: P.id, dmg: sk.dmg });
    emit({ k: 'sfx', n: 'dash' });
  },
  heulen: (P, sk) => {
    for (const a of alliesNear(P.x, P.y, sk.radius)) { a.buffs.howl = { t: sk.dur, v: sk.bonus }; emit({ k: 'sparkle', x: a.x, y: a.y - 20, c: '#9fdcff', n: 10 }); }
    emit({ k: 'ring', x: P.x, y: P.y, r: sk.radius, c: '#9fdcff', l: 0.8, w: 4 }); emit({ k: 'sfx', n: 'howl' });
  },
};

// ---------------- Spieler-Update (Host) ----------------
function updatePlayers(dt) {
  for (const P of playersList()) {
    for (const k in P.cds) P.cds[k] = Math.max(0, P.cds[k] - dt);
    P.iframes = Math.max(0, P.iframes - dt); P.hurtT = Math.max(0, P.hurtT - dt); P.atkT = Math.max(0, P.atkT - dt);
    for (const k in P.buffs) { P.buffs[k].t -= dt; if (P.buffs[k].t <= 0) delete P.buffs[k]; }
    if (P.hots.length) {
      for (const h of P.hots) {
        h.t -= dt; h.acc = (h.acc || 0) + h.per * dt;
        if (h.acc >= 1) { const src = G.players[h.src]; const a = Math.floor(h.acc); h.acc -= a; healPlayer(P, a, src, true); }
      }
      P.hots = P.hots.filter(h => h.t > 0);
      if (Math.random() < dt * 6) emit({ k: 'sparkle', x: P.x, y: P.y - 18, c: '#b8f07a', n: 1, r: 12 });
    }
    if (P.down && !P.dead) {
      P.downT -= dt;
      // Wiederbeleben: ein anderer Spieler hält E in der Nähe
      const helper = alivePlayers().find(o => o !== P && o.e && dist(o.x, o.y, P.x, P.y) < 46);
      if (helper) { P.reviveP += dt; if (P.reviveP >= REVIVE_TIME) { revivePlayer(P, REVIVE_HP); emit({ k: 'toast', m: `${helper.name} hat ${P.name} wiederbelebt!` }); } }
      else P.reviveP = Math.max(0, P.reviveP - dt * 0.5);
      if (P.downT <= 0) { P.dead = true; emit({ k: 'toast', m: `${P.name} ist bewusstlos bis zur nächsten Ebene.` }); }
    }
    // In der Basis: Leben voll
    if (G.mode === 'camp') { if (P.down) revivePlayer(P, 1); P.hp = Math.min(P.maxHp, P.hp + P.maxHp * 0.5 * dt); }
  }
}

// ---------------- Geschosse ----------------
function updateProjectiles(dt) {
  const map = G.map;
  for (const p of G.projs) {
    p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt;
    if (p.homing) {
      const t = G.players[p.homing]; if (t && !t.down) { const a = angTo(p.x, p.y, t.x, t.y - 18), ca = Math.atan2(p.vy, p.vx), na = ca + clamp(angDiff(ca, a), -2 * dt, 2 * dt), s = Math.hypot(p.vx, p.vy); p.vx = Math.cos(na) * s; p.vy = Math.sin(na) * s; }
    }
    if (solidAt(map, p.x, p.y + 14)) { p.life = 0; projectileEnd(p, true); continue; }
    if (p.team === 'p') {
      const owner = G.players[p.owner];
      for (const e of G.enemies) {
        if (e.dead || p.hit.includes(e.id)) continue;
        if (dist2(p.x, p.y, e.x, e.y - e.h * 0.45) < (p.r + e.r + 2) ** 2) {
          p.hit.push(e.id);
          if (p.aoe) { p.life = 0; projectileEnd(p, false); break; }
          if (owner) hurtEnemy(e, p.dmg, owner, { kb: 70, kbA: Math.atan2(p.vy, p.vx) });
          emit({ k: 'burst', x: p.x, y: p.y, c: p.kind === 'licht' ? '#fff3a0' : p.kind === 'dorn' ? '#8fc46a' : '#e8e0cc', n: 4, s: 80 });
          if (p.pierce-- <= 0) { p.life = 0; break; }
        }
      }
      if (p.heal && owner) for (const a of alivePlayers()) {
        if (a === owner || p.healed.includes(a.id)) continue;
        if (dist2(p.x, p.y, a.x, a.y - 18) < 26 * 26) { p.healed.push(a.id); healPlayer(a, p.heal, owner); emit({ k: 'sparkle', x: a.x, y: a.y - 20, c: '#fff3a0', n: 6 }); }
      }
    } else {
      for (const P of alivePlayers()) {
        if (dist2(p.x, p.y, P.x, P.y - 18) < (p.r + 10) ** 2) { hurtPlayer(P, p.dmg, p.src); p.life = 0; emit({ k: 'burst', x: p.x, y: p.y, c: p.col || '#ff7ae0', n: 6, s: 90 }); break; }
      }
    }
    if (p.life <= 0 && p.aoe && !p.ended) projectileEnd(p, false);
  }
  G.projs = G.projs.filter(p => p.life > 0);
}
function projectileEnd(p, wall) {
  if (p.ended) return; p.ended = true;
  if (p.aoe) {
    const owner = G.players[p.owner];
    if (p.team === 'p' && owner) aoeEnemies(p.x, p.y, p.aoe, e => hurtEnemy(e, p.dmg, owner, { kb: 120, kbA: angTo(p.x, p.y, e.x, e.y) }));
    emit({ k: 'boom', x: p.x, y: p.y + 10, r: p.aoe, sh: 3, n: 14 }); emit({ k: 'sfx', n: 'boom' });
  } else if (wall) emit({ k: 'burst', x: p.x, y: p.y, c: '#9a8a7a', n: 4, s: 60 });
}

// ---------------- Flächen (Pfeilhagel, Meteor, Warnkreise …) ----------------
function updateZones(dt) {
  for (const z of G.zones) {
    z.t -= dt;
    const owner = G.players[z.owner];
    if (z.kind === 'hagel') {
      z.tick -= dt;
      if (z.tick <= 0) { z.tick = 0.2; if (owner) aoeEnemies(z.x, z.y, z.r, e => hurtEnemy(e, z.dmg, owner, { noCrit: true })); }
    } else if (z.kind === 'meteor' && z.t <= 0) {
      if (owner) aoeEnemies(z.x, z.y, z.r, e => hurtEnemy(e, z.dmg, owner, { kb: 260, kbA: angTo(z.x, z.y, e.x, e.y), stun: 0.6 }));
      emit({ k: 'boom', x: z.x, y: z.y, r: z.r, sh: 10, n: 40 }); emit({ k: 'sfx', n: 'boom' });
    } else if (z.kind === 'sprung' && z.t <= 0) {
      if (owner) aoeEnemies(z.x, z.y, z.r, e => hurtEnemy(e, z.dmg, owner, { kb: 180, kbA: angTo(z.x, z.y, e.x, e.y) }));
      emit({ k: 'ring', x: z.x, y: z.y, r: z.r, c: '#e8ecf0', l: 0.35, w: 5 }); emit({ k: 'shake', s: 4 }); emit({ k: 'sfx', n: 'heavy' });
    } else if (z.kind === 'warn' && z.t <= 0) {
      for (const P of alivePlayers()) { const dd = dist(z.x, z.y, P.x, P.y); if (dd < z.r && dd >= (z.inner || 0)) hurtPlayer(P, z.dmg, z.src); }
      if (z.inner) emit({ k: 'ring', x: z.x, y: z.y, r: z.r, c: z.col || '#9cff7a', l: 0.4, w: 10 }); else emit({ k: 'boom', x: z.x, y: z.y, r: z.r, c: z.col || '#ff7ae0', cs: z.cs, sh: z.sh || 4, n: 18 });
      emit({ k: 'sfx', n: z.snd || 'boom' });
    } else if (z.kind === 'gift') {
      z.tick = (z.tick || 0) - dt;
      if (z.tick <= 0) { z.tick = 0.5; for (const P of alivePlayers()) if (dist2(z.x, z.y, P.x, P.y) < z.r * z.r) hurtPlayer(P, z.dmg, 'Gift'); }
    }
  }
  G.zones = G.zones.filter(z => z.t > 0);
}

// ---------------- Beute ----------------
function updateDrops(dt) {
  const ps = alivePlayers();
  for (const d of G.drops) {
    if (d.vz !== undefined) {
      d.x += (d.vx || 0) * dt; d.y += (d.vy || 0) * dt; d.z += d.vz * dt; d.vz -= 420 * dt;
      if (d.z <= 0) { d.z = 0; d.vz = Math.abs(d.vz) > 60 ? -d.vz * 0.35 : 0; d.vx *= 0.5; d.vy *= 0.5; }
      if (solidAt(G.map, d.x, d.y)) { d.x -= (d.vx || 0) * dt * 2; d.y -= (d.vy || 0) * dt * 2; d.vx = 0; d.vy = 0; }
    }
    d.age = (d.age || 0) + dt;
    if (d.kind === 'gold' || d.kind === 'pile') {
      if (d.age < 0.35) continue;
      for (const P of ps) {
        const dd = dist(P.x, P.y, d.x, d.y);
        if (dd < 70) { const a = angTo(d.x, d.y, P.x, P.y), s = 260 * (1 - dd / 90); d.x += Math.cos(a) * s * dt; d.y += Math.sin(a) * s * dt; }
        if (dd < 16) { d.taken = true; G.runGold += d.v; emit({ k: 'sfx', n: 'coin' }); if (d.v >= 5) emit({ k: 'num', x: d.x, y: d.y - 14, v: '+' + d.v, c: '#ffd24a' }); break; }
      }
    } else if (d.kind === 'potion') {
      for (const P of ps) if (dist(P.x, P.y, d.x, d.y) < 22 && P.potions < (P.prof.potCap || 2)) {
        d.taken = true; P.potions++; emit({ k: 'toast', m: `${P.name} findet einen Heiltrank` }); emit({ k: 'sfx', n: 'buy' }); break;
      }
    } else if (d.kind === 'chest' && !d.open) {
      for (const P of ps) if (dist(P.x, P.y, d.x, d.y) < 30) {
        d.open = true; emit({ k: 'sfx', n: 'chest' });
        emit({ k: 'sparkle', x: d.x, y: d.y - 10, c: '#ffd24a', n: 16 });
        spillGold(d.x, d.y + 4, Math.round(randi(CHEST_GOLD[0], CHEST_GOLD[1]) * difficulty(1, G.floor).gold), 8);
        if (Math.random() < 0.4) G.drops.push({ id: nid(), kind: 'potion', x: d.x, y: d.y + 6, vx: rand(-50, 50), vy: rand(20, 60), z: 10, vz: 150 });
        break;
      }
    }
  }
  G.drops = G.drops.filter(d => !d.taken);
}

// ---------------- Ausgänge (alle müssen hinein) ----------------
function updateExits(dt) {
  const ps = alivePlayers();
  let any = null;
  for (const ex of G.exits) {
    const inside = ps.filter(p => dist(p.x, p.y, ex.x, ex.y) < ex.r);
    if (inside.length) any = { ex, n: inside.length, need: ps.length };
  }
  if (any && any.n === any.need && ps.length) {
    if (!G.ready || G.ready.kind !== any.ex.kind) G.ready = { kind: any.ex.kind, t: 0 };
    G.ready.t += dt; G.ready.n = any.n; G.ready.need = any.need;
    if (G.ready.t >= 1.4) { const k = G.ready.kind; G.ready = null; useExit(k); }
  } else if (any) {
    G.ready = { kind: any.ex.kind, t: 0, n: any.n, need: any.need };
  } else G.ready = null;
}
function useExit(kind) {
  if (kind === 'dungeon') startRun();
  else if (kind === 'stairs') enterFloor(G.floor + 1);
  else if (kind === 'home') endRun('home');
}

// ---------------- Ablauf ----------------
function enterCamp() {
  G.mode = 'camp'; G.floor = 0; G.map = buildCamp();
  G.enemies = []; G.projs = []; G.zones = []; G.drops = []; G.ready = null; G.recall = null; G.bossId = 0;
  G.exits = [{ kind: 'dungeon', x: G.map.portal.x, y: G.map.portal.y, r: G.map.portal.r }];
  G.map.dummies.forEach(d => spawnEnemy('puppe', d.x, d.y, { hp: 1, dmg: 1 }));
  for (const P of playersList()) { const s = spawnSpot(G.map.start); P.x = s.x; P.y = s.y; P.tp = (P.tp || 0) + 1; P.down = P.dead = false; P.form = 'mensch'; refreshStats(P, true); P.hots = []; P.buffs = {}; }
  onMapChanged();
}
function startRun() {
  G.runGold = 0; G.seed = (Math.random() * 1e9) | 0;
  G.runStats = { start: G.time };
  for (const P of playersList()) { P.kills = 0; P.dmg = 0; P.healed = 0; }
  emit({ k: 'sfx', n: 'portal' });
  enterFloor(1);
}
function spawnSpot(s) {
  const n = playersList().length;
  const i = Math.floor(Math.random() * 4);
  return findFloorNear(G.map, s.x + [-24, 24, -24, 24][i] * (n > 1 ? 1 : 0), s.y + [-12, -12, 14, 14][i] * (n > 1 ? 1 : 0));
}
function enterFloor(f) {
  G.mode = 'dungeon'; G.floor = f;
  G.map = generateFloor(G.seed, f);
  G.enemies = []; G.projs = []; G.zones = []; G.drops = []; G.exits = []; G.ready = null; G.bossId = 0; G.bossAwake = false;
  for (const P of playersList()) {
    const s = spawnSpot(G.map.start); P.x = s.x; P.y = s.y; P.tp = (P.tp || 0) + 1;
    if (P.down || P.dead) { P.down = false; P.dead = false; P.hp = Math.round(P.maxHp * 0.3); }
    P.iframes = 1.5;
  }
  populateFloor(G.map);
  if (!G.map.boss) G.exits.push({ kind: 'stairs', x: G.map.stairs.x, y: G.map.stairs.y, r: 38 });
  emit({ k: 'sfx', n: 'stairs' });
  onMapChanged();
}
function onBossDead(e) {
  G.exits.push({ kind: 'stairs', x: G.map.stairs.x, y: G.map.stairs.y, r: 36 });
  G.exits.push({ kind: 'home', x: G.map.homePortal.x, y: G.map.homePortal.y, r: 36 });
  emit({ k: 'toast', m: `${e.def.name} ist besiegt!` });
  emit({ k: 'flash', c: '#fff3c0' });
  emit({ k: 'shake', s: 12 });
  G.bossKilled = true;
  for (const P of playersList()) if (P.down || P.dead) revivePlayer(P, 0.5);
}
function endRun(reason) {
  const kept = reason === 'wipe' ? Math.floor(G.runGold * WIPE_KEEP) : G.runGold;
  const summary = { reason, floor: G.floor, gold: G.runGold, kept, bossKilled: !!G.bossKilled,
    players: playersList().map(p => ({ id: p.id, name: p.name, cls: p.cls, gender: p.gender, kills: p.kills, dmg: Math.round(p.dmg), healed: Math.round(p.healed), wDur: p.wDur, aDur: p.aDur, potions: p.potions, scrolls: p.scrolls })) };
  G.bossKilled = false;
  Net.broadcastRunEnd(summary);
  onRunEnd(summary);
  enterCamp();
}

// Haupt-Update des Hosts
function hostUpdate(dt) {
  G.time += dt;
  updatePlayers(dt);
  updateEnemies(dt);
  updateProjectiles(dt);
  updateZones(dt);
  updateDrops(dt);
  updateExits(dt);
  if (G.recall) { G.recall.t -= dt; if (G.recall.t <= 0) { G.recall = null; endRun('home'); return; } }
  if (G.mode === 'dungeon') {
    const all = playersList();
    if (all.length && all.every(p => p.down || p.dead)) {
      G.wipeT += dt;
      if (G.wipeT > 2.5) { G.wipeT = 0; endRun('wipe'); }
    } else G.wipeT = 0;
  }
}

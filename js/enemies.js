// Gegner: Erzeugen, Verhalten, Bosse (läuft beim Host)
'use strict';

const ENEMY_H = { schleim: 20, fledermaus: 16, skelett: 30, knochenschuetze: 30, pilzling: 24, grobian: 38, kultist: 30, irrlicht: 18, puppe: 38,
  knochenkoenig: 68, moosgolem: 66, schattenhexe: 66 };

function spawnEnemy(type, x, y, d, elite) {
  const D = ENEMIES[type];
  const e = {
    id: nid(), type, x, y, r: D.r, h: D.drawH || ENEMY_H[type] || 24, face: Math.random() < 0.5 ? -1 : 1,
    hp: 1, maxHp: 1, dmg: D.dmg * d.dmg, speed: D.speed, state: type === 'puppe' ? 'idle' : 'idle', t: 0, atkCd: rand(0.5, 1.5),
    flash: 0, stun: 0, slow: 0, root: 0, kbx: 0, kby: 0, taunt: null, anim: Math.random() * 10, touchCd: 0, elite: !!elite, def: D,
    heavy: type === 'grobian', fly: !!D.fly, vuln: 1,
  };
  e.maxHp = e.hp = Math.round(D.hp * d.hp * (elite ? 2.6 : 1));
  if (elite) { e.dmg *= 1.4; e.r *= 1.25; e.h *= 1.25; e.speed *= 1.1; }
  G.enemies.push(e);
  return e;
}

function populateFloor(map) {
  const n = partySize(), d = difficulty(n, map.floor), B = biomeFor(map.floor);
  const cycle = Math.floor((map.floor - 1) / (BOSS_EVERY * 3));
  if (map.boss) {
    const def = BOSSES[((map.floor / BOSS_EVERY) - 1) % BOSSES.length];
    const e = {
      id: nid(), type: def.id, boss: true, def, x: map.bossPos.x, y: map.bossPos.y, r: def.r, h: ENEMY_H[def.id], face: 1,
      maxHp: Math.round(def.hp * d.hp * (1 + cycle * 0.5)), hp: 0, dmg: def.dmg * d.dmg, speed: def.speed, state: 'sleep', t: 0, atkCd: 1.5,
      flash: 0, stun: 0, slow: 0, root: 0, kbx: 0, kby: 0, anim: 0, touchCd: 0, pattern: 0, rage: false, vuln: 1, heavy: true,
    };
    e.hp = e.maxHp;
    G.enemies.push(e); G.bossId = e.id;
    return;
  }
  const weights = { schleim: 3, fledermaus: 2, skelett: 3, knochenschuetze: 2, pilzling: 2, grobian: 1, kultist: 1.5, irrlicht: 1.5,
    kristallfledermaus: 2, spukglocke: 1.5, buchmimik: 2, frostwidder: 1.2, waldstumpf: 2, sumpfkroete: 2, kannenkrabbe: 1.2, gewitterqualle: 1.5, glutsalamander: 2.5, sandwirbler: 2,
    zombie: 3, hornskarabaeus: 1, laternengeist: 1.5, pilzfechter: 2.5, schneegreif: 1.2 };
  const pickType = (list) => { let tot = 0; list.forEach(t => tot += weights[t]); let r = Math.random() * tot; for (const t of list) { r -= weights[t]; if (r <= 0) return t; } return list[0]; };
  const freeTile = (r) => {
    for (let k = 0; k < 20; k++) {
      const tx = randi(r.x + 1, r.x + r.w - 2), ty = randi(r.y + 1, r.y + r.h - 2);
      if (tileAt(map, tx, ty) === 0) return { x: (tx + 0.5) * T, y: (ty + 0.5) * T };
    }
    return { x: (r.cx + 0.5) * T, y: (r.cy + 0.5) * T };
  };
  map.rooms.forEach((r, i) => {
    if (i === 0) return;
    const base = 2 + randi(0, 2) + Math.floor(map.floor / 3);
    let cnt = Math.round(base * d.count * rand(0.8, 1.2));
    if (r === map.stairsRoom) cnt += 2;
    const pool = [pickType(B.enemies), pickType(B.enemies), pickType(B.enemies)];
    for (let k = 0; k < cnt; k++) {
      const p = freeTile(r);
      spawnEnemy(pick(pool), p.x, p.y, d, map.floor >= 2 && Math.random() < 0.07);
    }
    if (Math.random() < 0.4) { const p = freeTile(r); G.drops.push({ id: nid(), kind: 'pile', v: Math.round(randi(GOLD_PILE[0], GOLD_PILE[1]) * d.gold), x: p.x, y: p.y, age: 1 }); }
  });
  const rooms = map.rooms.slice(1).sort(() => Math.random() - 0.5).slice(0, 3);
  rooms.forEach(r => { const p = freeTile(r); G.drops.push({ id: nid(), kind: 'chest', x: p.x, y: p.y, open: false }); });
}

// ---------------- Update ----------------
function pickTarget(e) {
  if (e.taunt) { const t = G.players[e.taunt.id]; if (t && !t.down && !t.dead) return t; }
  let best = null, bd = 1e9;
  for (const P of alivePlayers()) { const d = dist2(e.x, e.y, P.x, P.y); if (d < bd) { bd = d; best = P; } }
  return best;
}
function enemyMove(e, dirx, diry, spd, dt) {
  const s = spd * (e.slow > 0 ? 0.45 : 1) * dt;
  moveBody(G.map, e, dirx * s, diry * s, e.r);
  if (Math.abs(dirx) > 0.2) e.face = dirx > 0 ? 1 : -1;
}
function chaseDir(e, tx, ty) {
  const d = dist(e.x, e.y, tx, ty);
  if (d < T * 4 && lineOfSight(G.map, e.x, e.y, tx, ty)) { const a = angTo(e.x, e.y, tx, ty); return { x: Math.cos(a), y: Math.sin(a) }; }
  if (G.flow) { const f = flowDir(G.map, G.flow, e.x, e.y); if (f) return f; }
  const a = angTo(e.x, e.y, tx, ty); return { x: Math.cos(a), y: Math.sin(a) };
}
function eShoot(e, a, kind, dmg, spd, o = {}) {
  G.projs.push(Object.assign({ id: nid(), kind, team: 'e', x: e.x + Math.cos(a) * e.r, y: e.y - e.h * 0.5, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, dmg, life: 2.4, r: 5, src: e.def.name, hit: [] }, o));
}
function warn(x, y, r, t, dmg, src, o = {}) { G.zones.push(Object.assign({ id: nid(), kind: 'warn', x, y, r, t, max: t, dmg, src, team: 'e' }, o)); }
function atkStart(e, w) { e.atkSeq = (e.atkSeq || 0) + 1; e.atkW = w || 0; }
function touchDamage(e, t, mul = 1) {
  if (e.touchCd > 0 || !t) return;
  if (dist(e.x, e.y, t.x, t.y) < e.r + 12) { hurtPlayer(t, e.dmg * mul, e.def.name); e.touchCd = 0.9; atkStart(e, 0); }
}

function updateEnemies(dt) {
  if (G.mode === 'dungeon') {
    G.flowT -= dt;
    if (G.flowT <= 0) { G.flowT = 0.35; G.flow = bfs(G.map, alivePlayers().map(p => [Math.floor(p.x / T), Math.floor(p.y / T)]), 45); }
  }
  for (const e of G.enemies) {
    if (e.dead) continue;
    e.anim += dt; e.flash = Math.max(0, e.flash - dt); e.touchCd = Math.max(0, e.touchCd - dt);
    e.slow = Math.max(0, e.slow - dt); e.root = Math.max(0, e.root - dt);
    if (e.taunt) { e.taunt.t -= dt; if (e.taunt.t <= 0) e.taunt = null; }
    if (e.kbx || e.kby) {
      moveBody(G.map, e, e.kbx * dt, e.kby * dt, e.r);
      const k = Math.exp(-10 * dt); e.kbx *= k; e.kby *= k; if (Math.abs(e.kbx) + Math.abs(e.kby) < 5) e.kbx = e.kby = 0;
    }
    if (e.type === 'puppe') continue;
    if (e.stun > 0) { e.stun -= dt; if (e.state === 'windup' && !e.boss) { e.state = 'chase'; e.atkCd = 0.6; } continue; }
    if (e.boss) { bossUpdate(e, dt); continue; }
    const t = pickTarget(e);
    if (!t) { e.state = 'idle'; continue; }
    const d = dist(e.x, e.y, t.x, t.y);
    if (e.state === 'idle') {
      if (d < e.def.aggro && lineOfSight(G.map, e.x, e.y - 8, t.x, t.y - 8)) {
        e.state = 'chase';
        for (const o of G.enemies) if (o.state === 'idle' && dist2(o.x, o.y, e.x, e.y) < 170 * 170) o.state = 'chase';
      } else continue;
    }
    e.atkCd -= dt;
    AI[e.def.ai](e, t, d, dt);
  }
  // Gegner schieben sich auseinander
  const list = G.enemies.filter(e => !e.dead && !e.boss);
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const a = list[i], b = list[j], min = a.r + b.r;
    const dx = b.x - a.x, dy = b.y - a.y, dd = dx * dx + dy * dy;
    if (dd > 0.01 && dd < min * min) {
      const d = Math.sqrt(dd), push = (min - d) * 0.5;
      moveBody(G.map, a, -dx / d * push, -dy / d * push, a.r); moveBody(G.map, b, dx / d * push, dy / d * push, b.r);
    }
  }
  G.enemies = G.enemies.filter(e => !e.dead);
}

const AI = {
  dummy() {},
  hopper(e, t, d, dt) {
    e.t -= dt;
    if (e.state === 'hop') {
      if (!e.root) enemyMove(e, e.hx, e.hy, e.speed * 2.6, dt);
      touchDamage(e, t);
      if (e.t <= 0) { e.state = 'chase'; e.t = rand(0.5, 0.9); }
    } else if (e.t <= 0) {
      const c = chaseDir(e, t.x, t.y); e.hx = c.x; e.hy = c.y; e.state = 'hop'; e.t = 0.32;
    } else touchDamage(e, t);
  },
  flyer(e, t, d, dt) {
    e.t -= dt;
    if (e.state === 'retreat') { const a = angTo(t.x, t.y, e.x, e.y); enemyMove(e, Math.cos(a), Math.sin(a), e.speed * 0.8, dt); if (e.t <= 0) e.state = 'chase'; return; }
    const c = chaseDir(e, t.x, t.y - 4), w = Math.sin(e.anim * 6) * 0.7;
    if (!e.root) enemyMove(e, c.x - c.y * w, c.y + c.x * w, e.speed, dt);
    if (d < e.r + 14 && e.touchCd <= 0) { touchDamage(e, t); e.state = 'retreat'; e.t = 0.5; }
  },
  melee(e, t, d, dt) {
    if (e.state === 'windup') {
      e.t -= dt;
      if (e.t <= 0) {
        const a = angTo(e.x, e.y, t.x, t.y);
        for (const P of alivePlayers()) {
          const pd = dist(e.x, e.y, P.x, P.y);
          if (pd < e.def.atkRange + 16 && Math.abs(angDiff(e.atkA, angTo(e.x, e.y, P.x, P.y))) < 1.1) hurtPlayer(P, e.dmg, e.def.name);
        }
        emit({ k: 'slash', x: e.x, y: e.y + 4, a: e.atkA, r: e.def.atkRange + 4, arc: 2, c: '#ff8a7a', w: 4 });
        emit({ k: 'sfx', n: 'swing' });
        e.state = 'recover'; e.t = 0.45; e.atkCd = e.def.atkCd;
      }
      return;
    }
    if (e.state === 'recover') { e.t -= dt; if (e.t <= 0) e.state = 'chase'; return; }
    if (d < e.def.atkRange + 10 && e.atkCd <= 0) { e.state = 'windup'; e.t = e.def.windup; atkStart(e, e.def.windup); e.atkA = angTo(e.x, e.y, t.x, t.y); e.face = t.x > e.x ? 1 : -1; return; }
    if (d > e.def.atkRange && !e.root) { const c = chaseDir(e, t.x, t.y); enemyMove(e, c.x, c.y, e.speed, dt); }
  },
  ranged(e, t, d, dt) {
    if (e.state === 'windup') {
      e.t -= dt; e.face = t.x > e.x ? 1 : -1;
      if (e.t <= 0) {
        const lead = 0.15, a = angTo(e.x, e.y - e.h * 0.5, t.x, t.y - 18);
        eShoot(e, a, e.def.proj || 'pfeilE', e.dmg, e.def.projSpeed, { col: e.def.projCol || '#e8e0cc' });
        emit({ k: 'sfx', n: 'enemyShoot' });
        e.state = 'chase'; e.atkCd = e.def.atkCd * rand(0.8, 1.2);
      }
      return;
    }
    const los = lineOfSight(G.map, e.x, e.y - 10, t.x, t.y - 10);
    if (los && d < e.def.range && e.atkCd <= 0) { e.state = 'windup'; e.t = e.def.windup; atkStart(e, e.def.windup); return; }
    if (e.root) return;
    if (!los || d > e.def.range * 0.85) { const c = chaseDir(e, t.x, t.y); enemyMove(e, c.x, c.y, e.speed, dt); }
    else if (d < e.def.range * 0.45) { const a = angTo(t.x, t.y, e.x, e.y); enemyMove(e, Math.cos(a), Math.sin(a), e.speed * 0.8, dt); }
  },
  bomber(e, t, d, dt) {
    if (e.state === 'fuse') {
      e.t -= dt;
      if (e.t <= 0) {
        e.hp = 0; e.dead = true;
        emit({ k: 'burst', x: e.x, y: e.y - 10, c: ['#d8a0ff', '#9a4fc0', '#fff1d8'], n: 20, s: 160 });
        if (G.map.tint === 'moor') G.zones.push({ id: nid(), kind: 'gift', x: e.x, y: e.y, r: 46, t: 4, max: 4, dmg: e.dmg * 0.25 });
        spillGold(e.x, e.y, randi(1, 3), 2);
      }
      return;
    }
    if (d < 44) { e.state = 'fuse'; e.t = e.def.fuse; warn(e.x, e.y, e.def.blast, e.def.fuse, e.dmg, e.def.name, { col: '#c070ff', cs: ['#d8a0ff', '#9a4fc0', '#fff1d8'] }); emit({ k: 'sfx', n: 'telegraph' }); return; }
    if (!e.root) { const c = chaseDir(e, t.x, t.y); enemyMove(e, c.x, c.y, e.speed, dt); }
  },
  charger(e, t, d, dt) {
    if (e.state === 'windup') {
      e.t -= dt;
      if (e.t <= 0) { e.state = 'charge'; e.t = 0.55; e.hitList = []; emit({ k: 'sfx', n: 'heavy' }); }
      return;
    }
    if (e.state === 'charge') {
      e.t -= dt;
      const hit = moveBody(G.map, e, Math.cos(e.atkA) * 380 * dt, Math.sin(e.atkA) * 380 * dt, e.r);
      for (const P of alivePlayers()) if (!e.hitList.includes(P.id) && dist(e.x, e.y, P.x, P.y) < e.r + 14) { e.hitList.push(P.id); hurtPlayer(P, e.dmg, e.def.name); }
      if (Math.random() < 0.5) emit({ k: 'burst', x: e.x, y: e.y, c: '#8a7a5a', n: 2, s: 40, up: 30 });
      if (hit || e.t <= 0) { e.state = 'recover'; e.t = hit ? 1.4 : 0.9; e.atkCd = e.def.atkCd; if (hit) { emit({ k: 'shake', s: 5 }); emit({ k: 'sfx', n: 'slam' }); e.stun = 1.0; } }
      return;
    }
    if (e.state === 'recover') { e.t -= dt; if (e.t <= 0) e.state = 'chase'; return; }
    const los = lineOfSight(G.map, e.x, e.y - 10, t.x, t.y - 10);
    if (e.atkCd <= 0 && los && d < 230) {
      e.state = 'windup'; e.t = e.def.windup; e.atkA = angTo(e.x, e.y, t.x, t.y); e.face = t.x > e.x ? 1 : -1; atkStart(e, e.def.windup);
      G.zones.push({ id: nid(), kind: 'line', x: e.x, y: e.y, a: e.atkA, len: 210, w: e.r * 2, t: e.def.windup, max: e.def.windup });
      emit({ k: 'sfx', n: 'telegraph' });
      return;
    }
    if (!e.root) { const c = chaseDir(e, t.x, t.y); enemyMove(e, c.x, c.y, e.speed, dt); }
    touchDamage(e, t, 0.5);
  },
  caster(e, t, d, dt) {
    if (e.state === 'windup') {
      e.t -= dt;
      if (e.t <= 0) {
        if (e.alt = !e.alt) { warn(t.x, t.y, 46, 1.0, e.dmg * 1.2, e.def.name, { col: '#ff4fd0', cs: ['#ff7ae0', '#9a4fc0', '#2a1638'] }); emit({ k: 'sfx', n: 'telegraph' }); }
        else { eShoot(e, angTo(e.x, e.y, t.x, t.y), 'orb', e.dmg, 150, { homing: t.id, life: 3, r: 7, col: '#ff7ae0' }); emit({ k: 'sfx', n: 'magic' }); }
        e.state = 'chase'; e.atkCd = e.def.atkCd * rand(0.8, 1.2);
      }
      return;
    }
    const los = lineOfSight(G.map, e.x, e.y - 10, t.x, t.y - 10);
    if (los && d < e.def.range && e.atkCd <= 0) { e.state = 'windup'; e.t = e.def.windup; atkStart(e, e.def.windup); return; }
    if (e.root) return;
    if (!los || d > e.def.range * 0.8) { const c = chaseDir(e, t.x, t.y); enemyMove(e, c.x, c.y, e.speed, dt); }
    else if (d < 120) { const a = angTo(t.x, t.y, e.x, e.y); enemyMove(e, Math.cos(a), Math.sin(a), e.speed, dt); }
  },
  wisp(e, t, d, dt) {
    const want = 140, a0 = angTo(t.x, t.y, e.x, e.y) + dt * 1.2;
    const tx = t.x + Math.cos(a0) * want, ty = t.y + Math.sin(a0) * want;
    const c = d > 260 ? chaseDir(e, t.x, t.y) : { x: Math.cos(angTo(e.x, e.y, tx, ty)), y: Math.sin(angTo(e.x, e.y, tx, ty)) };
    if (!e.root) enemyMove(e, c.x, c.y, e.speed, dt);
    if (e.atkCd <= 0 && d < e.def.range && lineOfSight(G.map, e.x, e.y - 10, t.x, t.y - 10)) {
      eShoot(e, angTo(e.x, e.y - 14, t.x, t.y - 18), e.def.proj || 'funke', e.dmg, e.def.projSpeed, { col: e.def.projCol || '#7ff0f0', r: 5 });
      emit({ k: 'sfx', n: 'enemyShoot' }); e.atkCd = e.def.atkCd * rand(0.8, 1.3); atkStart(e, 0);
    }
  },
};

// ---------------- Bosse ----------------
function bossUpdate(e, dt) {
  const t = pickTarget(e);
  if (e.state === 'sleep') {
    if (t && dist(e.x, e.y, t.x, t.y) < 300) {
      e.state = 'chase'; G.bossAwake = true; e.atkCd = 1.6;
      emit({ k: 'toast', m: `${e.def.name} erwacht!`, }); emit({ k: 'sfx', n: 'roar' }); emit({ k: 'shake', s: 8 });
    }
    return;
  }
  if (!t) return;
  if (!e.rage && e.hp < e.maxHp * 0.5) {
    e.rage = true; e.speed *= 1.25;
    emit({ k: 'toast', m: `${e.def.name} wird wütend!` }); emit({ k: 'sfx', n: 'roar' }); emit({ k: 'shake', s: 10 });
    emit({ k: 'ring', x: e.x, y: e.y, r: 140, c: '#ff4a4a', l: 0.8, w: 8 });
  }
  const d = dist(e.x, e.y, t.x, t.y);
  e.face = t.x > e.x ? 1 : -1;
  if (e.state === 'act') { e.t -= dt; e.act(dt); if (e.t <= 0) { e.state = 'chase'; e.atkCd = (e.rage ? 1.0 : 1.6) * rand(0.8, 1.2); } return; }
  e.atkCd -= dt;
  if (e.atkCd <= 0) { BOSS_AI[e.def.id](e, t, d); return; }
  if (d > 70) { const c = chaseDir(e, t.x, t.y); enemyMove(e, c.x, c.y, e.speed, dt); }
  touchDamage(e, t, 0.6);
}
function bossAct(e, dur, fn) { e.state = 'act'; e.t = dur; e.act = fn; e.actT = 0; }
const BOSS_AI = {
  knochenkoenig(e, t, d) {
    const pat = ['sweep', 'barrage', 'spikes', 'summon'][e.pattern++ % 4];
    const D = e.dmg;
    if (pat === 'sweep' && d < 140) {
      const a = angTo(e.x, e.y, t.x, t.y);
      for (let i = 0; i < 3; i++) warn(e.x + Math.cos(a + (i - 1) * 0.6) * 60, e.y + Math.sin(a + (i - 1) * 0.6) * 60, 48, 0.8, D * 1.3, e.def.name, { sh: 6, snd: 'slam' });
      emit({ k: 'sfx', n: 'telegraph' }); bossAct(e, 1.0, () => {});
    } else if (pat === 'barrage' || pat === 'sweep') {
      let waves = e.rage ? 3 : 2, timer = 0;
      bossAct(e, waves * 0.55 + 0.2, (dt) => {
        timer -= dt;
        if (timer <= 0 && waves > 0) {
          timer = 0.55; waves--;
          const n = 14, off = waves * 0.22;
          for (let i = 0; i < n; i++) eShoot(e, off + i * Math.PI * 2 / n, 'knochen', D * 0.7, 170, { r: 6, col: '#e8e0cc' });
          emit({ k: 'sfx', n: 'enemyShoot' });
        }
      });
    } else if (pat === 'spikes') {
      const a = angTo(e.x, e.y, t.x, t.y);
      for (let i = 1; i <= 7; i++) warn(e.x + Math.cos(a) * i * 40, e.y + Math.sin(a) * i * 40, 26, 0.55 + i * 0.09, D, e.def.name, { col: '#e8e0cc', cs: ['#e8e0cc', '#9a8a7a'], sh: 2, snd: 'hit' });
      if (e.rage) for (const P of alivePlayers()) warn(P.x, P.y, 34, 1.0, D, e.def.name, { col: '#e8e0cc', cs: ['#e8e0cc'] });
      emit({ k: 'sfx', n: 'telegraph' }); bossAct(e, 0.9, () => {});
    } else {
      const adds = G.enemies.filter(x => !x.dead && !x.boss).length;
      if (adds < 6) {
        const dd = difficulty(partySize(), G.floor);
        for (let i = 0; i < (e.rage ? 3 : 2); i++) {
          const p = findFloorNear(G.map, e.x + rand(-80, 80), e.y + rand(-30, 60));
          const s = spawnEnemy(i % 2 ? 'knochenschuetze' : 'zombie', p.x, p.y, { hp: dd.hp * 0.6, dmg: dd.dmg * 0.8 }); s.state = 'chase';
          emit({ k: 'burst', x: p.x, y: p.y, c: ['#9a7cf0', '#e8e0cc'], n: 14, s: 100 });
        }
        emit({ k: 'sfx', n: 'magic' });
      }
      bossAct(e, 0.6, () => {});
    }
  },
  moosgolem(e, t, d) {
    const pat = ['slam', 'rocks', 'roll', 'quake'][e.pattern++ % 4];
    const D = e.dmg;
    if (pat === 'slam') {
      warn(e.x, e.y, 110, 1.0, D * 1.4, e.def.name, { col: '#9cff7a', cs: ['#8a7a5a', '#6f9a42', '#bdb8cc'], sh: 10, snd: 'slam' });
      emit({ k: 'sfx', n: 'telegraph' }); bossAct(e, 1.2, () => {});
    } else if (pat === 'rocks') {
      const ps = alivePlayers();
      for (const P of ps) warn(P.x, P.y, 44, 1.2, D, e.def.name, { col: '#bdb8cc', cs: ['#8a7a5a', '#bdb8cc'], sh: 4 });
      for (let i = 0; i < (e.rage ? 7 : 4); i++) { const p = findFloorNear(G.map, t.x + rand(-160, 160), t.y + rand(-110, 110)); warn(p.x, p.y, 40, rand(1.0, 1.6), D, e.def.name, { col: '#bdb8cc', cs: ['#8a7a5a', '#bdb8cc'], sh: 3 }); }
      emit({ k: 'sfx', n: 'roar' }); bossAct(e, 0.8, () => {});
    } else if (pat === 'roll') {
      const a = angTo(e.x, e.y, t.x, t.y);
      G.zones.push({ id: nid(), kind: 'line', x: e.x, y: e.y, a, len: 320, w: e.r * 2, t: 0.8, max: 0.8 });
      emit({ k: 'sfx', n: 'telegraph' });
      let phase = 0.8; const hit = [];
      bossAct(e, 1.6, (dt) => {
        phase -= dt;
        if (phase > 0) return;
        const wall = moveBody(G.map, e, Math.cos(a) * 420 * dt, Math.sin(a) * 420 * dt, e.r);
        for (const P of alivePlayers()) if (!hit.includes(P.id) && dist(e.x, e.y, P.x, P.y) < e.r + 14) { hit.push(P.id); hurtPlayer(P, D * 1.2, e.def.name); }
        if (wall) { e.t = 0; emit({ k: 'shake', s: 8 }); emit({ k: 'sfx', n: 'slam' }); }
      });
    } else {
      for (let i = 0; i < 3; i++) warn(e.x, e.y, 70 + i * 55, 0.8 + i * 0.45, D * 0.8, e.def.name, { col: '#9cff7a', cs: ['#6f9a42', '#8a7a5a'], sh: 4, snd: 'slam', ring: true, inner: i ? 15 + i * 55 : 0 });
      emit({ k: 'sfx', n: 'telegraph' }); bossAct(e, 1.6, () => {});
    }
  },
  schattenhexe(e, t, d) {
    const pat = ['blink', 'spiral', 'orbs', 'circles'][e.pattern++ % 4];
    const D = e.dmg;
    if (pat === 'blink') {
      const A = G.map.arena, p = findFloorNear(G.map, (A.x + randi(3, A.w - 3)) * T, (A.y + randi(3, A.h - 3)) * T);
      emit({ k: 'burst', x: e.x, y: e.y - 30, c: ['#2a1638', '#9a4fc0', '#ff7ae0'], n: 24, s: 140 });
      e.x = p.x; e.y = p.y; e.inv = 0;
      emit({ k: 'burst', x: e.x, y: e.y - 30, c: ['#2a1638', '#9a4fc0', '#ff7ae0'], n: 24, s: 140 });
      emit({ k: 'sfx', n: 'magic' });
      if (e.rage) for (let i = 0; i < 2; i++) { const s = spawnEnemy('laternengeist', e.x + rand(-40, 40), e.y + rand(-20, 20), { hp: difficulty(partySize(), G.floor).hp * 0.6, dmg: difficulty(partySize(), G.floor).dmg }); s.state = 'chase'; }
      bossAct(e, 0.4, () => {});
    } else if (pat === 'spiral') {
      let ang = Math.random() * 6, timer = 0;
      bossAct(e, e.rage ? 2.6 : 2.0, (dt) => {
        timer -= dt; ang += dt * 2.2;
        if (timer <= 0) { timer = 0.12; for (let k = 0; k < (e.rage ? 4 : 3); k++) eShoot(e, ang + k * Math.PI * 2 / (e.rage ? 4 : 3), 'orb', D * 0.6, 150, { r: 6, col: '#ff7ae0' }); }
      });
      emit({ k: 'sfx', n: 'magic' });
    } else if (pat === 'orbs') {
      for (const P of alivePlayers()) for (let i = 0; i < (e.rage ? 2 : 1); i++) eShoot(e, angTo(e.x, e.y, P.x, P.y) + (i ? 0.6 : -0.3), 'orb', D, 130, { homing: P.id, life: 4, r: 8, col: '#c070ff' });
      emit({ k: 'sfx', n: 'magic' }); bossAct(e, 0.6, () => {});
    } else {
      for (const P of alivePlayers()) for (let i = 0; i < 5; i++) {
        const a = i * Math.PI * 2 / 5;
        warn(P.x + Math.cos(a) * 46, P.y + Math.sin(a) * 30, 30, 1.1, D, e.def.name, { col: '#ff4fd0', cs: ['#ff7ae0', '#2a1638'] });
      }
      for (const P of alivePlayers()) warn(P.x, P.y, 30, 1.5, D, e.def.name, { col: '#ff4fd0', cs: ['#ff7ae0', '#2a1638'] });
      emit({ k: 'sfx', n: 'telegraph' }); bossAct(e, 1.0, () => {});
    }
  },
};

// Welt: Dungeon-Ebenen erzeugen, Lager bauen, Kollision, Wegfindung
'use strict';

// Kachelarten: 0 Boden, 1 Wand, 2 Hindernis (Lager)
function tileAt(map, tx, ty) { if (tx < 0 || ty < 0 || tx >= map.W || ty >= map.H) return 1; return map.tiles[ty * map.W + tx]; }
function solidAt(map, x, y) { return tileAt(map, Math.floor(x / T), Math.floor(y / T)) !== 0; }
function boxHits(map, x, y, r) {
  const hw = r * 0.85, hh = r * 0.5;
  return solidAt(map, x - hw, y - hh) || solidAt(map, x + hw, y - hh) || solidAt(map, x - hw, y + hh) || solidAt(map, x + hw, y + hh);
}
// bewegt ein Wesen und lässt es an Wänden entlang gleiten
function moveBody(map, e, dx, dy, r) {
  let hit = false;
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 8));
  const sx = dx / steps, sy = dy / steps;
  for (let i = 0; i < steps; i++) {
    if (sx) { if (!boxHits(map, e.x + sx, e.y, r)) e.x += sx; else hit = true; }
    if (sy) { if (!boxHits(map, e.x, e.y + sy, r)) e.y += sy; else hit = true; }
  }
  return hit;
}
function lineOfSight(map, x1, y1, x2, y2) {
  const d = dist(x1, y1, x2, y2), n = Math.ceil(d / 10);
  for (let i = 1; i < n; i++) { const t = i / n; if (solidAt(map, lerp(x1, x2, t), lerp(y1, y2, t))) return false; }
  return true;
}
function findFloorNear(map, x, y) {
  const tx0 = Math.floor(x / T), ty0 = Math.floor(y / T);
  for (let r = 0; r < 12; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (tileAt(map, tx0 + dx, ty0 + dy) === 0) return { x: (tx0 + dx + 0.5) * T, y: (ty0 + dy + 0.5) * T };
  }
  return { x, y };
}

// ---------------- Dungeon ----------------
function generateFloor(seed, floor) {
  const rng = makeRng(seed * 7919 + floor * 104729);
  const boss = floor % BOSS_EVERY === 0;
  const W = boss ? 40 : 76, H = boss ? 44 : 76;
  const tiles = new Uint8Array(W * H).fill(1);
  const carve = (x, y, w, h) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (i > 0 && j > 0 && i < W - 1 && j < H - 1) tiles[j * W + i] = 0; };
  const rooms = [];
  const corridor = (a, b) => {
    const ax = a.cx, ay = a.cy, bx = b.cx, by = b.cy;
    const horizFirst = rng() < 0.5;
    const hseg = (x1, x2, y) => carve(Math.min(x1, x2) - 1, y - 1, Math.abs(x2 - x1) + 3, 3);
    const vseg = (y1, y2, x) => carve(x - 1, Math.min(y1, y2) - 1, 3, Math.abs(y2 - y1) + 3);
    if (horizFirst) { hseg(ax, bx, ay); vseg(ay, by, bx); } else { vseg(ay, by, ax); hseg(ax, bx, by); }
  };

  if (boss) {
    const start = { x: 15, y: 33, w: 10, h: 8 };
    const arena = { x: 6, y: 4, w: 28, h: 21 };
    [start, arena].forEach(r => { r.cx = r.x + (r.w >> 1); r.cy = r.y + (r.h >> 1); carve(r.x, r.y, r.w, r.h); rooms.push(r); });
    carve(18, 24, 4, 10);
    // Säulen in der Arena
    [[11, 9], [28, 9], [11, 19], [28, 19]].forEach(([x, y]) => { tiles[y * W + x] = 1; tiles[y * W + x + 1] = 1; });
  } else {
    let tries = 0;
    const target = 11 + Math.min(5, Math.floor(floor / 3));
    while (rooms.length < target && tries++ < 600) {
      const w = rng.int(8, 14), h = rng.int(7, 11);
      const x = rng.int(2, W - w - 3), y = rng.int(2, H - h - 3);
      if (rooms.some(r => x < r.x + r.w + 3 && x + w + 3 > r.x && y < r.y + r.h + 3 && y + h + 3 > r.y)) continue;
      const r = { x, y, w, h, cx: x + (w >> 1), cy: y + (h >> 1) };
      rooms.push(r); carve(x, y, w, h);
    }
    // Räume verbinden (kürzeste Verbindungen + ein paar Schleifen)
    const linked = [0], rest = rooms.map((_, i) => i).slice(1);
    while (rest.length) {
      let best = null;
      for (const a of linked) for (const b of rest) {
        const d = Math.abs(rooms[a].cx - rooms[b].cx) + Math.abs(rooms[a].cy - rooms[b].cy);
        if (!best || d < best.d) best = { a, b, d };
      }
      corridor(rooms[best.a], rooms[best.b]);
      linked.push(best.b); rest.splice(rest.indexOf(best.b), 1);
    }
    for (let i = 0; i < 3; i++) corridor(rng.pick(rooms), rng.pick(rooms));
    // Säulen in großen Räumen
    rooms.forEach(r => {
      if (r.w >= 12 && r.h >= 9 && rng() < 0.5) {
        [[r.x + 2, r.y + 2], [r.x + r.w - 3, r.y + 2], [r.x + 2, r.y + r.h - 3], [r.x + r.w - 3, r.y + r.h - 3]].forEach(([x, y]) => tiles[y * W + x] = 1);
      }
    });
  }

  const map = { kind: 'dungeon', W, H, tiles, rooms, floor, boss, tint: biomeFor(floor).tint, torches: [], decor: [], seed };
  // Start = erster Raum; Treppe im am weitesten entfernten Raum
  const startRoom = boss ? rooms[0] : rooms[0];
  map.start = { x: (startRoom.cx + 0.5) * T, y: (startRoom.cy + 0.5) * T };
  const field = bfs(map, [[startRoom.cx, startRoom.cy]], 9999);
  if (boss) {
    map.arena = rooms[1];
    map.bossPos = { x: (rooms[1].cx + 0.5) * T, y: (rooms[1].y + 5) * T };
    map.stairs = { x: (rooms[1].cx + 3) * T, y: (rooms[1].y + 3) * T };      // erscheint erst nach dem Boss
    map.homePortal = { x: (rooms[1].cx - 3) * T, y: (rooms[1].y + 3) * T };
  } else {
    let far = rooms[1], fd = -1;
    rooms.forEach((r, i) => { if (i === 0) return; const d = field[r.cy * W + r.cx]; if (d > fd && d < 30000) { fd = d; far = r; } });
    map.stairsRoom = far;
    map.stairs = { x: (far.cx) * T, y: (far.cy) * T };
    // Treppe (2x2 Kacheln) bleibt begehbar
  }
  // Fackeln an Wänden mit Boden darunter
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    if (tiles[y * W + x] === 1 && tiles[(y + 1) * W + x] === 0 && tiles[y * W + x - 1] === 1 && tiles[y * W + x + 1] === 1 && rng() < 0.07)
      map.torches.push({ x: (x + 0.5) * T, y: (y + 1) * T - 8 });
  }
  // Deko auf dem Boden
  const decoKinds = map.tint === 'moor' ? ['pilze', 'knochen', 'pilze', 'fels1'] : map.tint === 'glut' ? ['kristall', 'schaedel', 'knochen', 'fass'] : ['knochen', 'schaedel', 'fass', 'knochen'];
  rooms.forEach((r, i) => {
    const n = rng.int(1, 4);
    for (let k = 0; k < n; k++) {
      const tx = rng.int(r.x + 1, r.x + r.w - 2), ty = rng.int(r.y + 1, r.y + r.h - 2);
      if (tiles[ty * W + tx] !== 0) continue;
      if (map.stairs && Math.abs(tx * T - map.stairs.x) < 70 && Math.abs(ty * T - map.stairs.y) < 70) continue;
      const kind = rng.pick(decoKinds);
      map.decor.push({ kind, x: (tx + rng.range(0.2, 0.8)) * T, y: (ty + rng.range(0.3, 0.9)) * T, flat: kind !== 'fass' && kind !== 'kristall' });
    }
  });
  map.explored = new Uint8Array(W * H);
  renderMapCanvas(map);
  return map;
}

// Breitensuche: Entfernung jeder Kachel zu den Startpunkten (für Gegner-Wegfindung)
function bfs(map, starts, maxD) {
  const { W, H, tiles } = map;
  const d = new Int16Array(W * H).fill(32000);
  const q = new Int32Array(W * H); let qh = 0, qt = 0;
  for (const [x, y] of starts) { if (x < 0 || y < 0 || x >= W || y >= H) continue; const i = y * W + x; if (d[i] !== 0) { d[i] = 0; q[qt++] = i; } }
  while (qh < qt) {
    const i = q[qh++], v = d[i]; if (v >= maxD) continue;
    const x = i % W, y = (i / W) | 0;
    if (x > 0 && tiles[i - 1] === 0 && d[i - 1] > v + 1) { d[i - 1] = v + 1; q[qt++] = i - 1; }
    if (x < W - 1 && tiles[i + 1] === 0 && d[i + 1] > v + 1) { d[i + 1] = v + 1; q[qt++] = i + 1; }
    if (y > 0 && tiles[i - W] === 0 && d[i - W] > v + 1) { d[i - W] = v + 1; q[qt++] = i - W; }
    if (y < H - 1 && tiles[i + W] === 0 && d[i + W] > v + 1) { d[i + W] = v + 1; q[qt++] = i + W; }
  }
  return d;
}
// Richtung, in die ein Gegner laufen soll (bergab im Entfernungsfeld)
function flowDir(map, field, x, y) {
  const W = map.W, tx = Math.floor(x / T), ty = Math.floor(y / T);
  const here = field[ty * W + tx];
  let best = here, bx = 0, by = 0;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    if (!dx && !dy) continue;
    const nx = tx + dx, ny = ty + dy;
    if (tileAt(map, nx, ny) !== 0) continue;
    if (dx && dy && (tileAt(map, tx + dx, ty) !== 0 || tileAt(map, tx, ty + dy) !== 0)) continue;
    const v = field[ny * W + nx] + (dx && dy ? 0.4 : 0);
    if (v < best) { best = v; bx = dx; by = dy; }
  }
  if (!bx && !by) return null;
  const tx2 = (tx + bx + 0.5) * T, ty2 = (ty + by + 0.5) * T;
  const a = angTo(x, y, tx2, ty2);
  return { x: Math.cos(a), y: Math.sin(a), d: here };
}

// Karte einmal vorzeichnen (schneller beim Spielen)
function renderMapCanvas(map) {
  const { W, H, tiles } = map;
  const c = makeCanvas(W * T, H * T), g = c.getContext('2d');
  g.fillStyle = '#0b0710'; g.fillRect(0, 0, c.width, c.height);
  const TL = TILES[map.tint];
  const rng = makeRng(map.seed * 31 + map.floor);
  const floorAt = (x, y) => tileAt(map, x, y) === 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const t = tiles[y * W + x];
    if (t === 0) {
      g.drawImage(TL.floor[(rng() * 4) | 0], x * T, y * T);
      if (!floorAt(x, y - 1)) { const gr = g.createLinearGradient(0, y * T, 0, y * T + 14); gr.addColorStop(0, 'rgba(0,0,0,0.5)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x * T, y * T, T, 14); }
      if (!floorAt(x - 1, y)) { g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x * T, y * T, 5, T); }
      if (!floorAt(x + 1, y)) { g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(x * T + T - 4, y * T, 4, T); }
    } else {
      let near = false;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (floorAt(x + dx, y + dy)) near = true;
      if (!near) continue;
      if (floorAt(x, y + 1)) {
        g.drawImage(TL.wall[(x + y) % 2], x * T, y * T);
        g.drawImage(TL.top, 0, 0, T, 8, x * T, y * T - 8, T, 8);
        if (rng() < 0.15) { g.fillStyle = TINTS[map.tint].moss; g.fillRect(x * T + rng.int(2, 20), y * T, rng.int(4, 10), 3); }
      } else {
        g.drawImage(TL.top, x * T, y * T);
      }
    }
  }
  // Kanten der Wandoberseite
  g.fillStyle = 'rgba(255,255,255,0.08)';
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (tiles[y * W + x] && !floorAt(x, y + 1) && floorAt(x, y + 2) === false && floorAt(x, y - 1)) g.fillRect(x * T, y * T, T, 2);
  // flache Deko
  map.decor.filter(d => d.flat).forEach(d => {
    const s = d.kind === 'fels1' ? SPR.fels[1] : SPR[d.kind];
    if (s) g.drawImage(s, Math.round(d.x - s.width / 2), Math.round(d.y - s.height / 2));
  });
  if (map.stairs && !map.boss) g.drawImage(SPR.treppe, Math.round(map.stairs.x - 32), Math.round(map.stairs.y - 32));
  map.canvas = c;
}

// ---------------- Lager ----------------
function buildCamp() {
  const W = 46, H = 32;
  const tiles = new Uint8Array(W * H);
  const map = { kind: 'camp', W, H, tiles, objects: [], npcs: [], torches: [], decor: [], seed: 1, floor: 0, tint: 'gruft' };
  const rng = makeRng(4242);
  const solidRect = (x, y, w, h) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (i >= 0 && j >= 0 && i < W && j < H) tiles[j * W + i] = 2; };
  // Rand aus Bäumen
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (x < 3 || y < 3 || x >= W - 3 || y >= H - 2) tiles[y * W + x] = 2;
  const obj = (spr, x, y, solid) => { map.objects.push({ spr, x, y }); if (solid) solidRect(solid[0], solid[1], solid[2], solid[3]); };
  // Portal-Bogen oben in der Mitte
  map.portal = { x: 23 * T, y: 6.4 * T, r: 40 };
  obj('bogen', 23 * T, 7 * T, null); solidRect(21, 4, 1, 3); solidRect(25, 4, 1, 3); solidRect(21, 3, 5, 2);
  // Schmiede links
  obj('esse', 8 * T, 12 * T, [7, 11, 2, 1]); obj('amboss', 11 * T, 13 * T, [10, 12, 2, 1]);
  map.npcs.push({ id: 'schmied', name: 'Schmied Borin', spr: 'schmied', x: 12.5 * T, y: 14.6 * T });
  // Händlerin rechts
  obj('stand', 35 * T, 13 * T, [34, 12, 2, 1]);
  map.npcs.push({ id: 'haendlerin', name: 'Händlerin Mira', spr: 'haendlerin', x: 35 * T, y: 14.6 * T });
  // Lehrmeister und Zelte
  obj('zelt', 16 * T, 21 * T, [15, 20, 3, 1]); obj('zelt2', 31 * T, 21 * T, [30, 20, 2, 1]); obj('zelt2', 40 * T, 7 * T, [39, 6, 2, 1]);
  map.npcs.push({ id: 'lehrmeister', name: 'Lehrmeister Eldric', spr: 'lehrmeister', x: 19 * T, y: 21.4 * T });
  // Heldenstatue (Klasse wechseln)
  obj('statue', 28 * T, 22.6 * T, [27, 22, 2, 1]);
  map.npcs.push({ id: 'statue', name: 'Heldenstatue', spr: null, x: 28 * T, y: 23.4 * T });
  // Lagerfeuer
  map.fire = { x: 23 * T, y: 15 * T };
  obj('lagerfeuer', 23 * T, 15.2 * T, [22, 14, 2, 1]);
  map.torches.push({ x: 23 * T, y: 14.6 * T, big: true });
  // Übungspuppen links unten
  map.dummies = [{ x: 7 * T, y: 23 * T }, { x: 10 * T, y: 25 * T }, { x: 7 * T, y: 26.5 * T }];
  // Bäume am Rand
  for (let x = 0; x < W; x += 1.3) { obj('tanne' + (rng() < 0.5 ? 0 : 1), x * T + rng.range(-8, 8), rng.range(1.6, 2.8) * T, null); obj('tanne' + (rng() < 0.5 ? 0 : 1), x * T + rng.range(-8, 8), (H - rng.range(0.2, 1.2)) * T, null); }
  for (let y = 3; y < H - 1; y += 1.4) { obj('tanne' + (rng() < 0.5 ? 0 : 1), rng.range(0.6, 2.6) * T, y * T, null); obj('tanne' + (rng() < 0.5 ? 0 : 1), (W - rng.range(0.6, 2.6)) * T, y * T, null); }
  [[5, 5], [42, 18], [38, 27], [4, 17], [14, 6], [32, 5]].forEach(([x, y], i) => { obj('fels', x * T, y * T, [x, y - 1, 1, 1]); map.objects[map.objects.length - 1].v = i % 2; });
  for (let i = 0; i < 14; i++) { const x = rng.int(5, 40), y = rng.int(5, 28); if (tiles[y * W + x] === 0) map.objects.push({ spr: 'busch', x: x * T, y: y * T + 10, low: true }); }
  map.start = { x: 23 * T, y: 26 * T };
  map.explored = new Uint8Array(W * H).fill(1);

  // Boden vorzeichnen: Gras + Weg
  const c = makeCanvas(W * T, H * T), g = c.getContext('2d');
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) g.drawImage(TILES.gras[(rng() * 3) | 0], x * T, y * T);
  const path = (x1, y1, x2, y2) => { const n = Math.ceil(dist(x1, y1, x2, y2) * 2); for (let i = 0; i <= n; i++) { const t = i / n; g.drawImage(TILES.weg[i % 2], Math.round(lerp(x1, x2, t) * T - 16), Math.round(lerp(y1, y2, t) * T - 16)); } };
  path(23, 28, 23, 7); path(12, 15, 34, 15); path(23, 20, 28, 23); path(23, 20, 18, 21.5); path(12, 15, 9, 23);
  g.fillStyle = 'rgba(30,15,25,0.25)'; g.beginPath(); g.ellipse(23 * T, 15 * T, 70, 34, 0, 0, 7); g.fill();
  for (let i = 0; i < 90; i++) { const s = rng.pick(SPR.blume); g.drawImage(s, rng.int(4, W - 4) * T + rng.int(0, 30), rng.int(4, H - 3) * T + rng.int(0, 30)); }
  map.canvas = c;
  return map;
}

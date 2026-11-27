// Welt: Dungeon-Ebenen erzeugen, Lager bauen, Kollision, Wegfindung
'use strict';

// Kachelarten: 0 Boden, 1 Wand, 2 Hindernis (Lager)
function tileAt(map, tx, ty) {
  if (tx < 0 || ty < 0 || tx >= map.W || ty >= map.H) return 1;
  if (map.rects) return pointSolid(map, (tx + 0.5) * T, (ty + 0.5) * T) ? 1 : 0;
  return map.tiles[ty * map.W + tx];
}
function solidAt(map, x, y) { return map.rects ? pointSolid(map, x, y) : tileAt(map, Math.floor(x / T), Math.floor(y / T)) !== 0; }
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

// ---------------- Lager (Waldlager-Bild als Boden) ----------------
// Alle Maße unten sind Pixel im Originalbild (1672 x 941) und werden auf die Welt umgerechnet.
const CAMP_IMG_W = 1672, CAMP_K = 1024 / 1672;
const CAMP_SOLIDS = [
  // Rand: Bäume, Felsen, Büsche
  [0, 0, 770, 205], [935, 0, 1672, 205], [770, 0, 935, 150], [230, 150, 430, 250], [100, 190, 260, 300],
  [1100, 150, 1330, 235], [1480, 0, 1672, 330], [0, 0, 130, 941], [0, 280, 165, 941], [0, 800, 540, 941],
  [1150, 830, 1672, 941], [1380, 700, 1672, 941], [1590, 330, 1672, 941], [0, 915, 1672, 941],
  // Übungsplatz links
  [140, 290, 350, 470], [340, 365, 400, 440], [110, 410, 165, 495], [232, 450, 340, 500], [165, 590, 230, 640], [95, 545, 170, 590], [300, 705, 375, 750],
  // Zelt, Tisch, Hocker, Stein rechts
  [1245, 245, 1595, 455], [1385, 440, 1605, 545], [1415, 525, 1475, 578], [1515, 520, 1570, 572], [1180, 615, 1280, 672],
];
function pointSolid(map, x, y) {
  if (x < 0 || y < 0 || x >= map.W * T || y >= map.H * T) return true;
  for (const r of map.rects) if (x >= r[0] && x <= r[2] && y >= r[1] && y <= r[3]) return true;
  return false;
}
function buildCamp() {
  const W = 32, H = 18;
  const k = CAMP_K, P = (x, y) => ({ x: x * k, y: y * k });
  const map = { kind: 'camp', W, H, tiles: new Uint8Array(W * H), objects: [], npcs: [], torches: [], decor: [], seed: 1, floor: 0, tint: 'gruft', bg: IMG_LAGER.waldlager };
  map.rects = CAMP_SOLIDS.map(r => [r[0] * k, r[1] * k, r[2] * k, r[3] * k]);
  const solid = (x1, y1, x2, y2) => map.rects.push([x1 * k, y1 * k, x2 * k, y2 * k]);
  const obj = (img, x, y, h, o = {}) => map.objects.push(Object.assign({ img, x: x * k, y: y * k, h }, o));
  const npc = (id, name, x, y, o = {}) => map.npcs.push(Object.assign({ id, name, x: x * k, y: y * k }, o));
  // Portal oben (im Bild), Treppe davor ist der Ausgang
  map.portal = Object.assign(P(852, 190), { r: 34 });
  map.portalGlow = P(852, 110);
  // Lehrmeister Eldric vor seinem Zelt mit Büchertisch
  npc('lehrmeister', 'Lehrmeister Eldric', 1330, 575, { img: 'eldric', h: 50 });
  // Händlerin mit Zelt (Zelt-Bild), auf der Wiese rechts der Mitte
  obj('zelt', 1110, 560, 78); solid(1040, 470, 1180, 560);
  npc('haendlerin', 'Händlerin Mira', 1050, 610, { img: 'mira', h: 48 });
  // Schmied mit Esse und Amboss links unten
  map.objects.push({ spr: 'esse', x: 560 * k, y: 700 * k }, { spr: 'amboss', x: 650 * k, y: 715 * k });
  solid(520, 650, 600, 700); solid(625, 690, 680, 715);
  npc('schmied', 'Schmied Borin', 610, 770, { img: 'borin', h: 46 });
  // Heldenstatue rechts vom Weg
  map.objects.push({ spr: 'statue', x: 1010 * k, y: 330 * k }); solid(975, 300, 1045, 330);
  npc('statue', 'Heldenstatue', 1010, 360, {});
  // Übungspuppen: stehen schon im Bild, hier nur zum Draufhauen
  map.dummies = [P(452, 525), P(292, 625)];
  // Bäume und Büsche aus den Lager-Bildern als Vordergrund am unteren Rand
  obj('tanne', 70, 985, 120); obj('eiche', 1580, 990, 120); obj('beerenbusch', 1040, 955, 34); obj('beerenbusch', 590, 950, 30); obj('tanne', 1660, 760, 110);
  // Licht: Laterne am Zelt, Portal
  map.torches.push(Object.assign(P(1478, 300), { lantern: true }));
  map.start = P(790, 870);
  map.explored = new Uint8Array(W * H).fill(1);
  return map;
}

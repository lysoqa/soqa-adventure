// Online-Mehrspieler mit PeerJS. Der Host rechnet die Welt, alle anderen schicken ihre Eingaben.
'use strict';

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const PEER_PREFIX = 'soqa-adventure-v1-';

const Net = {
  role: 'solo',          // 'solo' | 'host' | 'client'
  peer: null, conns: {}, hostConn: null, code: '',
  sendT: 0, inT: 0, outEvents: [], lastSnap: 0,

  genCode() { let s = ''; for (let i = 0; i < 5; i++) s += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]; return s; },
  peerOpts() { return { debug: 0, config: { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:global.stun.twilio.com:3478' }] } }; },

  // ---------- Host ----------
  host(cb, tries = 0) {
    if (typeof Peer === 'undefined') return cb('Netzwerk-Bibliothek fehlt.');
    this.close();
    this.role = 'host'; this.code = this.genCode();
    const peer = new Peer(PEER_PREFIX + this.code, this.peerOpts());
    this.peer = peer;
    let done = false;
    const timer = setTimeout(() => { if (!done) { done = true; cb('Keine Verbindung zum Lobby-Server. Bist du online?'); } }, 12000);
    peer.on('open', () => { if (done) return; done = true; clearTimeout(timer); cb(null, this.code); });
    peer.on('error', err => {
      if (!done && err.type === 'unavailable-id' && tries < 4) { done = true; clearTimeout(timer); peer.destroy(); this.host(cb, tries + 1); return; }
      if (!done) { done = true; clearTimeout(timer); cb(netErrorText(err)); }
      else console.warn('Peer-Fehler', err);
    });
    peer.on('disconnected', () => { try { peer.reconnect(); } catch (e) {} });
    peer.on('connection', conn => this.acceptClient(conn));
  },
  acceptClient(conn) {
    conn.on('open', () => {});
    conn.on('data', msg => this.onClientMsg(conn, msg));
    conn.on('close', () => this.dropClient(conn));
    conn.on('error', () => this.dropClient(conn));
  },
  onClientMsg(conn, m) {
    if (!m || typeof m !== 'object') return;
    if (m.t === 'hello') {
      if (playersList().length >= MAX_PLAYERS) { conn.send({ t: 'full' }); setTimeout(() => conn.close(), 300); return; }
      if (m.ver !== GAME_VERSION) { conn.send({ t: 'version', ver: GAME_VERSION }); setTimeout(() => conn.close(), 300); return; }
      const id = 'p' + nid();
      conn.pid = id; this.conns[id] = conn;
      const s = G.mode === 'dungeon' && alivePlayers().length ? findFloorNear(G.map, alivePlayers()[0].x, alivePlayers()[0].y) : spawnSpot(G.map.start);
      const P = makePlayer(id, sanitizeProfile(m.prof), s.x, s.y);
      P.tp = 1;
      G.players[id] = P;
      conn.send({ t: 'welcome', id, code: this.code });
      emit({ k: 'toast', m: `${P.name} ist der Gruppe beigetreten (${playersList().length}/${MAX_PLAYERS})` });
      emit({ k: 'sfx', n: 'revive' });
      return;
    }
    const P = G.players[conn.pid]; if (!P) return;
    if (m.t === 'i') {
      if (m.tp === P.tp) { P.x = +m.x || P.x; P.y = +m.y || P.y; }
      P.face = m.f; P.ax = m.ax; P.ay = m.ay; P.e = !!m.e; P.moving = !!m.mv;
    } else if (m.t === 'c') {
      if (m.tp === P.tp && typeof m.x === 'number') { P.x = m.x; P.y = m.y; }
      castSkill(P, m.s, m.ax, m.ay, m.s === 'form' ? m.f : m.land);
    } else if (m.t === 'prof') {
      updateProfile(P, sanitizeProfile(m.prof));
    }
  },
  dropClient(conn) {
    const id = conn.pid; if (!id || !G.players[id]) return;
    emit({ k: 'toast', m: `${G.players[id].name} hat die Gruppe verlassen` });
    delete G.players[id]; delete this.conns[id];
  },
  // Zustand an alle schicken (20x pro Sekunde)
  hostTick(dt) {
    this.outEvents.push(...G.events);
    if (this.role !== 'host') { this.outEvents.length = 0; return; }
    this.sendT -= dt;
    if (this.sendT > 0) return;
    this.sendT = 0.05;
    const ids = Object.keys(this.conns);
    if (!ids.length) { this.outEvents.length = 0; return; }
    const snap = packSnapshot(this.outEvents);
    this.outEvents = [];
    for (const id of ids) { const c = this.conns[id]; if (c.open) { try { c.send(snap); } catch (e) {} } }
  },
  broadcastRunEnd(summary) {
    if (this.role !== 'host') return;
    for (const id in this.conns) { try { this.conns[id].send({ t: 'runEnd', summary }); } catch (e) {} }
  },

  // ---------- Mitspieler ----------
  join(code, cb) {
    if (typeof Peer === 'undefined') return cb('Netzwerk-Bibliothek fehlt.');
    this.close();
    this.role = 'client'; this.code = code;
    const peer = new Peer(undefined, this.peerOpts());
    this.peer = peer;
    let done = false;
    const fail = msg => { if (done) return; done = true; clearTimeout(timer); this.close(); cb(msg); };
    const timer = setTimeout(() => fail('Lobby nicht gefunden oder keine Verbindung.'), 15000);
    peer.on('error', err => { if (!done) fail(netErrorText(err)); else console.warn(err); });
    peer.on('open', () => {
      const conn = peer.connect(PEER_PREFIX + code, { reliable: true, serialization: 'json' });
      this.hostConn = conn;
      conn.on('open', () => conn.send({ t: 'hello', prof: myProfile(), ver: GAME_VERSION }));
      conn.on('data', m => {
        if (!m) return;
        if (m.t === 'welcome') { if (!done) { done = true; clearTimeout(timer); MY_ID = m.id; cb(null); } }
        else if (m.t === 'full') fail('Die Lobby ist voll (4 Spieler).');
        else if (m.t === 'version') fail(`Andere Spielversion beim Host (${m.ver}). Bitte beide aktualisieren.`);
        else if (m.t === 's') applySnapshot(m);
        else if (m.t === 'runEnd') onRunEnd(m.summary);
      });
      conn.on('close', () => { if (done && this.role === 'client') onHostLost(); });
      conn.on('error', () => {});
    });
  },
  send(m) { if (this.hostConn && this.hostConn.open) { try { this.hostConn.send(m); } catch (e) {} } },
  clientTick(dt) {
    this.inT -= dt;
    if (this.inT > 0) return;
    this.inT = 1 / 30;
    this.send({ t: 'i', x: r1(ME.x), y: r1(ME.y), f: ME.face, ax: Math.round(ME.ax), ay: Math.round(ME.ay), e: ME.e, mv: ME.moving, tp: ME.tp });
  },

  close() {
    try { if (this.peer) this.peer.destroy(); } catch (e) {}
    this.peer = null; this.conns = {}; this.hostConn = null; this.outEvents = [];
    this.role = 'solo'; this.code = '';
  },
};

function netErrorText(err) {
  const t = err && err.type;
  if (t === 'peer-unavailable') return 'Keine Lobby mit diesem Code gefunden.';
  if (t === 'network' || t === 'server-error' || t === 'socket-error' || t === 'socket-closed') return 'Keine Verbindung zum Lobby-Server. Bist du online?';
  if (t === 'browser-incompatible') return 'Online-Spiel wird hier nicht unterstützt.';
  return 'Verbindungsfehler: ' + (t || err);
}
function sanitizeProfile(p) {
  p = p || {};
  const cls = CLASSES[p.cls] ? p.cls : 'krieger';
  const g = p.gear || {};
  const num = (v, lo, hi, def) => (typeof v === 'number' && isFinite(v)) ? clamp(v, lo, hi) : def;
  const t = p.tal || {};
  return {
    name: String(p.name || 'Held').slice(0, 14), cls, gender: p.gender ? 1 : 0,
    gear: { wLvl: num(g.wLvl, 0, SHOP.maxGearLvl, 0), aLvl: num(g.aLvl, 0, SHOP.maxGearLvl, 0), wDur: num(g.wDur, 0, 100, 100), aDur: num(g.aDur, 0, 100, 100) },
    tal: { macht: num(t.macht, 0, 5, 0), zaehigkeit: num(t.zaehigkeit, 0, 5, 0), fokus: num(t.fokus, 0, 5, 0), segen: num(t.segen, 0, 5, 0) },
    potions: num(p.potions, 0, 9, 2), scrolls: num(p.scrolls, 0, 1, 0), potCap: num(p.potCap, 2, 9, 2),
  };
}

// ---------- Zustand verpacken / auspacken ----------
function packSnapshot(events) {
  const R = Math.round;
  return {
    t: 's', m: G.mode, f: G.floor, sd: G.seed, g: G.runGold, rd: G.ready, rc: G.recall ? r1(G.recall.t) : 0, ba: G.bossAwake ? 1 : 0, bi: G.bossId,
    pl: playersList().map(P => ({ id: P.id, n: P.name, c: P.cls, g: P.gender, f: P.form, x: r1(P.x), y: r1(P.y), fa: P.face, hp: R(P.hp), mh: P.maxHp,
      dn: P.down ? 1 : 0, dd: P.dead ? 1 : 0, dt: r1(P.downT), rp: r1(P.reviveP), bf: Object.keys(P.buffs).join(','), ho: P.hots.length ? 1 : 0, at: r1(P.atkT), aa: r1(P.atkA),
      po: P.potions, sc: P.scrolls, wd: R(P.wDur), ad: R(P.aDur), ax: R(P.ax), ay: R(P.ay), tp: P.tp || 0, ht: P.hurtT > 0 ? 1 : 0, mv: P.moving ? 1 : 0, pc: P.prof.potCap })),
    en: G.enemies.map(e => [e.id, e.type, R(e.x), R(e.y), R(e.hp), e.maxHp, e.face, e.state, e.flash > 0 ? 1 : 0, e.elite ? 1 : 0, e.stun > 0 ? 1 : 0, R(e.r), R(e.h), e.slow > 0 ? 1 : 0, e.root > 0 ? 1 : 0, e.rage ? 1 : 0, e.atkSeq || 0, r1(e.atkW || 0)]),
    pr: G.projs.map(p => [p.id, p.kind, R(p.x), R(p.y), R(p.vx), R(p.vy), p.team === 'p' ? 1 : 0, p.col || '']),
    dr: G.drops.map(d => [d.id, d.kind, R(d.x), R(d.y), R(d.z || 0), d.open ? 1 : 0, d.v || 0]),
    zn: G.zones.map(z => [z.id, z.kind, R(z.x), R(z.y), R(z.r || 0), r1(z.t), r1(z.max), z.col || '', r1(z.a || 0), R(z.len || 0), R(z.w || 0), R(z.inner || 0)]),
    ex: G.exits,
    ev: events,
  };
}

function applySnapshot(s) {
  // Ort gewechselt? Karte neu bauen
  if (s.m !== G.mode || s.f !== G.floor || (s.m === 'dungeon' && s.sd !== G.seed)) {
    G.mode = s.m; G.floor = s.f; G.seed = s.sd;
    G.map = s.m === 'camp' ? buildCamp() : generateFloor(s.sd, s.f);
    onMapChanged();
  }
  G.runGold = s.g; G.ready = s.rd; G.recall = s.rc ? { t: s.rc } : null; G.bossAwake = !!s.ba; G.bossId = s.bi; G.exits = s.ex || [];
  const oldP = G.players; G.players = {};
  for (const p of s.pl) {
    const o = oldP[p.id] || {};
    const P = Object.assign(o, {
      id: p.id, name: p.n, cls: p.c, gender: p.g, form: p.f, x: p.x, y: p.y, face: p.fa, hp: p.hp, maxHp: p.mh, down: !!p.dn, dead: !!p.dd,
      downT: p.dt, reviveP: p.rp, buffs: {}, hot: !!p.ho, atkT: p.at, atkA: p.aa, potions: p.po, scrolls: p.sc, wDur: p.wd, aDur: p.ad, ax: p.ax, ay: p.ay, tp: p.tp, hurtT: p.ht ? 0.1 : 0, moving: !!p.mv, potCap: p.pc,
    });
    if (p.bf) p.bf.split(',').forEach(k => P.buffs[k] = { t: 1 });
    if (P.rx === undefined) { P.rx = P.x; P.ry = P.y; }
    G.players[p.id] = P;
  }
  const oldE = {}; for (const e of G.enemies) oldE[e.id] = e;
  G.enemies = s.en.map(a => {
    const o = oldE[a[0]] || { rx: a[2], ry: a[3], anim: Math.random() * 10 };
    return Object.assign(o, { id: a[0], type: a[1], x: a[2], y: a[3], hp: a[4], maxHp: a[5], face: a[6], state: a[7], flash: a[8] ? 0.1 : 0, elite: !!a[9], stun: a[10], r: a[11], h: a[12], slow: a[13], root: a[14], rage: !!a[15], atkSeq: a[16], atkW: a[17],
      boss: !!BOSSES.find(b => b.id === a[1]), def: ENEMIES[a[1]] || BOSSES.find(b => b.id === a[1]) });
  });
  const oldPr = {}; for (const p of G.projs) oldPr[p.id] = p;
  G.projs = s.pr.map(a => { const o = oldPr[a[0]] || {}; return Object.assign(o, { id: a[0], kind: a[1], x: a[2], y: a[3], vx: a[4], vy: a[5], team: a[6] ? 'p' : 'e', col: a[7] }); });
  const oldD = {}; for (const d of G.drops) oldD[d.id] = d;
  G.drops = s.dr.map(a => Object.assign(oldD[a[0]] || {}, { id: a[0], kind: a[1], x: a[2], y: a[3], z: a[4], open: !!a[5], v: a[6] }));
  G.zones = s.zn.map(a => ({ id: a[0], kind: a[1], x: a[2], y: a[3], r: a[4], t: a[5], max: a[6], col: a[7], a: a[8], len: a[9], w: a[10], inner: a[11] }));
  for (const e of s.ev || []) applyEvent(e);
  Net.lastSnap = performance.now();
  syncMeFromHost();
}

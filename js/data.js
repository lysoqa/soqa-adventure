// ALLE Werte des Spiels stehen hier (Balance hier anpassen)
'use strict';

const GAME_VERSION = '0.3.1';
const T = 32;                 // Größe einer Bodenkachel in Weltpixeln
const MAX_PLAYERS = 4;
const BOSS_EVERY = 5;         // jede 5. Ebene ist eine Bossebene

// ---------------- Klassen ----------------
// img: [männlich, weiblich]. heal: 0-3 (wie gut die Klasse heilen kann)
// Fähigkeiten: lmb = linke Maustaste, rmb = rechte Maustaste, q = Taste Q
const CLASSES = {
  krieger: {
    name: ['Krieger', 'Kriegerin'], img: ['krieger', 'kriegerin'], role: 'Nahkampf · Beschützer', heal: 0,
    color: '#e05a4f', hp: 175, armor: 6, speed: 118, stats: { Angriff: 3, Leben: 5, Tempo: 2, Heilung: 0 },
    kit: {
      lmb: { id: 'schwert', name: 'Schwerthieb', cd: 0.48, dmg: 24, range: 46, arc: 1.9, desc: 'Breiter Hieb vor dir.' },
      rmb: { id: 'wirbel', name: 'Wirbelwind', cd: 6, dmg: 46, range: 70, desc: 'Drehhieb, trifft alles um dich herum.' },
      q:   { id: 'schrei', name: 'Kampfschrei', cd: 16, dur: 5, dr: 0.35, range: 190, desc: 'Gegner greifen nur dich an, du nimmst 35% weniger Schaden.' },
    },
  },
  schuetze: {
    name: ['Schütze', 'Schützin'], img: ['schuetze', 'schuetzin'], role: 'Fernkampf · Präzision', heal: 0,
    color: '#7cc26a', hp: 105, armor: 2, speed: 136, stats: { Angriff: 4, Leben: 2, Tempo: 5, Heilung: 0 },
    kit: {
      lmb: { id: 'pfeil', name: 'Pfeilschuss', cd: 0.34, dmg: 17, speed: 520, desc: 'Schneller Pfeil. Kritische Treffer möglich.' },
      rmb: { id: 'faecher', name: 'Fächerschuss', cd: 5, dmg: 15, count: 7, desc: 'Sieben Pfeile auf einmal.' },
      q:   { id: 'hagel', name: 'Pfeilhagel', cd: 14, dmg: 13, radius: 78, dur: 2.4, desc: 'Ein Pfeilregen am Mauszeiger.' },
    },
  },
  magier: {
    name: ['Magier', 'Magierin'], img: ['magier', 'magierin'], role: 'Fernkampf · Flächenschaden', heal: 0,
    color: '#9a7cf0', hp: 95, armor: 1, speed: 126, stats: { Angriff: 5, Leben: 1, Tempo: 3, Heilung: 0 },
    kit: {
      lmb: { id: 'feuerball', name: 'Feuerball', cd: 0.58, dmg: 22, speed: 330, aoe: 34, desc: 'Explodiert beim Aufprall.' },
      rmb: { id: 'frostnova', name: 'Frostnova', cd: 7, dmg: 32, range: 110, slow: 2.5, desc: 'Eiswelle um dich, verlangsamt stark.' },
      q:   { id: 'meteor', name: 'Meteor', cd: 15, dmg: 130, radius: 82, delay: 0.9, desc: 'Großer Meteor am Mauszeiger.' },
    },
  },
  priester: {
    name: ['Heilpriester', 'Heilpriesterin'], img: ['heilpriester', 'heilpriesterin'], role: 'Heiler · Unterstützung', heal: 3,
    color: '#f3d27a', hp: 100, armor: 2, speed: 126, stats: { Angriff: 2, Leben: 2, Tempo: 3, Heilung: 5 },
    kit: {
      lmb: { id: 'licht', name: 'Lichtgeschoss', cd: 0.45, dmg: 14, speed: 380, heal: 6, desc: 'Schadet Gegnern, heilt Verbündete, die es durchfliegt.' },
      rmb: { id: 'heilung', name: 'Große Heilung', cd: 2.2, heal: 55, desc: 'Heilt den Verbündeten am Mauszeiger (oder dich) stark.' },
      q:   { id: 'kreis', name: 'Heiliger Kreis', cd: 14, heal: 70, hot: 12, dur: 5, radius: 120, desc: 'Heilt die ganze Gruppe und gibt Heilung über Zeit.' },
    },
  },
  paladin: {
    name: ['Paladin', 'Paladinin'], img: ['paladin', 'paladinin'], role: 'Nahkampf · etwas Heilung', heal: 1,
    color: '#f0b54a', hp: 150, armor: 5, speed: 116, stats: { Angriff: 3, Leben: 4, Tempo: 2, Heilung: 2 },
    kit: {
      lmb: { id: 'hammer', name: 'Hammerschlag', cd: 0.55, dmg: 26, range: 44, arc: 1.6, desc: 'Wuchtiger Schlag.' },
      rmb: { id: 'weihe', name: 'Weihe', cd: 7, dmg: 34, range: 88, heal: 14, desc: 'Heiliges Licht um dich: Schaden und ein bisschen Heilung für alle in der Nähe.' },
      q:   { id: 'segen', name: 'Segen des Lichts', cd: 18, heal: 32, shield: 0.25, dur: 4, radius: 170, desc: 'Heilt die Gruppe etwas, 25% weniger Schaden für 4 Sekunden.' },
    },
  },
  druide: {
    name: ['Druide', 'Druidin'], img: ['druide', 'druidin'], role: 'Gestaltwandler · etwas Heilung', heal: 1,
    color: '#5fc08a', hp: 115, armor: 3, speed: 124, stats: { Angriff: 3, Leben: 3, Tempo: 3, Heilung: 2 },
    // Gestalten: 1 = Mensch, 2 = Bär, 3 = Wolf
    forms: {
      mensch: { name: 'Menschengestalt', img: ['druide', 'druidin'], hpMul: 1, armor: 0, speed: 1,
        kit: {
          lmb: { id: 'dorn', name: 'Dornengeschoss', cd: 0.45, dmg: 15, speed: 400, desc: 'Ein Dorn, der Gegner durchbohrt.' },
          rmb: { id: 'verjuengung', name: 'Verjüngung', cd: 5, hot: 9, dur: 5, desc: 'Heilt den Verbündeten am Mauszeiger über Zeit (etwas).' },
          q:   { id: 'wildwuchs', name: 'Wildwuchs', cd: 16, heal: 24, radius: 130, dmg: 24, desc: 'Ranken heilen die Gruppe etwas und fesseln Gegner.' },
        } },
      baer: { name: 'Bärengestalt', img: ['druidenbaer', 'druidenbaerin'], hpMul: 1.6, armor: 6, speed: 0.88,
        kit: {
          lmb: { id: 'pranke', name: 'Prankenhieb', cd: 0.6, dmg: 28, range: 50, arc: 2.2, desc: 'Breiter Prankenhieb.' },
          rmb: { id: 'bruellen', name: 'Brüllen', cd: 8, dmg: 18, range: 110, stun: 1.4, desc: 'Betäubt Gegner um dich und zieht ihre Wut auf dich.' },
          q:   { id: 'fell', name: 'Dickes Fell', cd: 16, dr: 0.5, dur: 4, desc: '50% weniger Schaden für 4 Sekunden.' },
        } },
      wolf: { name: 'Wolfsgestalt', img: ['druidenwolf', 'druidenwoelfin'], hpMul: 1.0, armor: 1, speed: 1.35,
        kit: {
          lmb: { id: 'biss', name: 'Biss', cd: 0.3, dmg: 15, range: 40, arc: 1.3, desc: 'Schnelle Bisse.' },
          rmb: { id: 'sprung', name: 'Anspringen', cd: 4.5, dmg: 36, desc: 'Sprung zum Mauszeiger, Schaden bei der Landung.' },
          q:   { id: 'heulen', name: 'Rudelgeheul', cd: 18, dur: 6, bonus: 0.25, radius: 200, desc: 'Gruppe macht 25% mehr Schaden und ist schneller.' },
        } },
    },
  },
};
const CLASS_ORDER = ['krieger', 'paladin', 'schuetze', 'magier', 'priester', 'druide'];

// Für alle gleich
const DASH = { cd: 1.1, dist: 92, time: 0.16, iframes: 0.26 };
const POTION = { heal: 0.45, cd: 1.5 };        // Heiltrank heilt 45% der Lebenspunkte
const DOWN_TIME = 22;                           // so lange kann man jemanden wiederbeleben
const REVIVE_TIME = 2.2;
const REVIVE_HP = 0.4;
const FORM_CD = 1.0;

// ---------------- Lager: Händler und Preise ----------------
const SHOP = {
  weaponCost: lvl => Math.round(70 * Math.pow(1.6, lvl)),     // Waffe Stufe lvl -> lvl+1
  armorCost: lvl => Math.round(70 * Math.pow(1.6, lvl)),
  maxGearLvl: 10,
  weaponDmgPerLvl: 0.12,       // +12% Schaden pro Waffenstufe
  armorHpPerLvl: 0.09,         // +9% Leben pro Rüstungsstufe
  armorArmorPerLvl: 1,
  repairCost: (missing, lvl) => Math.ceil(missing * (0.35 + 0.2 * lvl)),
  potionCost: 25,
  beltCost: n => Math.round(120 * Math.pow(2, n)),           // n = bisherige Gürtel-Erweiterungen
  potionStart: 2, potionMaxCap: 7,
  scrollCost: 90,
  talentCost: r => Math.round(110 * Math.pow(1.75, r)),
  talentMax: 5,
};
// Haltbarkeit: 100 = neu. Kaputte Ausrüstung bringt nur noch einen Teil ihres Bonus.
const DURABILITY = { armorLossPerHit: 0.4, weaponLossPerHit: 0.06, deathLoss: 12, brokenFactor: 0.0, wornAt: 30, wornFactor: 0.6 };

const TALENTS = {
  macht:     { name: 'Macht', desc: '+8% Schaden pro Stufe', per: 0.08 },
  zaehigkeit:{ name: 'Zähigkeit', desc: '+8% Leben pro Stufe', per: 0.08 },
  fokus:     { name: 'Fokus', desc: '-7% Abklingzeit (rechte Maus und Q) pro Stufe', per: 0.07 },
  segen:     { name: 'Heilkunst', desc: '+12% Heilung (auch Tränke) pro Stufe', per: 0.12 },
};

// ---------------- Schwierigkeit ----------------
// n = Spieler in der Gruppe, f = Ebene
function difficulty(n, f) {
  return {
    hp: (1 + 0.7 * (n - 1)) * Math.pow(1.11, f - 1),
    dmg: (1 + 0.12 * (n - 1)) * Math.pow(1.07, f - 1),
    count: 1 + 0.32 * (n - 1) + Math.min(0.6, (f - 1) * 0.05),
    gold: 1 + 0.15 * (f - 1),
  };
}

// ---------------- Gegner ----------------
// ai: Verhalten (enemies.js). gold: [min,max]
const ENEMIES = {
  schleim:    { name: 'Schleim', hp: 34, dmg: 9, speed: 60, r: 11, ai: 'hopper', gold: [1, 4], aggro: 230 },
  fledermaus: { name: 'Fledermaus', hp: 18, dmg: 6, speed: 150, r: 9, ai: 'flyer', gold: [1, 3], aggro: 280, fly: true },
  skelett:    { name: 'Skelett', hp: 50, dmg: 12, speed: 78, r: 11, ai: 'melee', gold: [2, 5], aggro: 260, atkRange: 28, atkCd: 1.3, windup: 0.4 },
  knochenschuetze: { name: 'Skelettbogenschütze', hp: 36, dmg: 10, speed: 66, r: 11, ai: 'ranged', gold: [2, 6], aggro: 300, range: 230, atkCd: 2.0, windup: 0.55, projSpeed: 210, anim: 'skelettbogenschuetze', drawH: 36, look: -1 },
  pilzling:   { name: 'Pilzling', hp: 42, dmg: 22, speed: 70, r: 11, ai: 'bomber', gold: [2, 5], aggro: 240, fuse: 0.9, blast: 56 },
  grobian:    { name: 'Grobian', hp: 150, dmg: 24, speed: 56, r: 17, ai: 'charger', gold: [6, 12], aggro: 260, atkRange: 36, atkCd: 2.2, windup: 0.6 },
  kultist:    { name: 'Schattenkultist', hp: 46, dmg: 16, speed: 64, r: 11, ai: 'caster', gold: [4, 8], aggro: 300, range: 260, atkCd: 3.0, windup: 0.8 },
  irrlicht:   { name: 'Irrlicht', hp: 26, dmg: 8, speed: 110, r: 9, ai: 'wisp', gold: [2, 5], aggro: 280, fly: true, range: 200, atkCd: 1.6, projSpeed: 170 },
  // Gegner mit gezeichneten Animationen (assets/anim). drawH = Höhe im Spiel, look = -1: Bild schaut nach links
  kristallfledermaus: { name: 'Kristallfledermaus', hp: 22, dmg: 7, speed: 150, r: 10, ai: 'flyer', gold: [1, 4], aggro: 280, fly: true, anim: 'kristallfledermaus', drawH: 26 },
  spukglocke: { name: 'Spukglocke', hp: 46, dmg: 15, speed: 60, r: 11, ai: 'caster', gold: [4, 8], aggro: 300, range: 260, atkCd: 3.0, windup: 0.8, fly: true, anim: 'spukglocke', drawH: 34, look: -1 },
  buchmimik:  { name: 'Buchmimik', hp: 38, dmg: 11, speed: 105, r: 11, ai: 'flyer', gold: [3, 7], aggro: 260, fly: true, anim: 'buchmimik', drawH: 26 },
  frostwidder:{ name: 'Frostwidder', hp: 85, dmg: 18, speed: 64, r: 14, ai: 'charger', gold: [5, 9], aggro: 250, atkRange: 32, atkCd: 2.2, windup: 0.6, anim: 'frostwidder', drawH: 34, look: -1 },
  waldstumpf: { name: 'Waldstumpf', hp: 75, dmg: 14, speed: 56, r: 12, ai: 'melee', gold: [3, 7], aggro: 240, atkRange: 30, atkCd: 1.5, windup: 0.5, anim: 'waldstumpf', drawH: 38 },
  sumpfkroete:{ name: 'Sumpfkröte', hp: 62, dmg: 12, speed: 55, r: 14, ai: 'hopper', gold: [3, 6], aggro: 230, anim: 'sumpfkroete', drawH: 34, look: -1 },
  kannenkrabbe:{ name: 'Kannenkrabbe', hp: 90, dmg: 18, speed: 62, r: 14, ai: 'charger', gold: [5, 9], aggro: 250, atkRange: 32, atkCd: 2.4, windup: 0.6, anim: 'kannenkrabbe', drawH: 32, look: -1 },
  gewitterqualle:{ name: 'Gewitterqualle', hp: 36, dmg: 11, speed: 80, r: 11, ai: 'wisp', gold: [3, 7], aggro: 280, fly: true, range: 210, atkCd: 1.8, projSpeed: 200, proj: 'blitz', projCol: '#ffe24a', anim: 'gewitterqualle', drawH: 34 },
  glutsalamander:{ name: 'Glutsalamander', hp: 40, dmg: 12, speed: 80, r: 11, ai: 'ranged', gold: [3, 7], aggro: 300, range: 220, atkCd: 1.8, windup: 0.45, projSpeed: 220, proj: 'feuerE', projCol: '#ff7a2a', anim: 'glutsalamander', drawH: 26, look: -1 },
  sandwirbler:{ name: 'Sandwirbler', hp: 34, dmg: 10, speed: 120, r: 11, ai: 'flyer', gold: [2, 5], aggro: 280, anim: 'sandwirbler', drawH: 34 },
  // Gegner als Einzelbild (assets/gegner), bewegen sich durch Wippen im Code
  zombie:     { name: 'Zombie', hp: 55, dmg: 13, speed: 62, r: 11, ai: 'melee', gold: [2, 6], aggro: 260, atkRange: 30, atkCd: 1.4, windup: 0.45, img: 'zombie', drawH: 38 },
  hornskarabaeus: { name: 'Hornskarabäus', hp: 140, dmg: 24, speed: 58, r: 16, ai: 'charger', gold: [6, 12], aggro: 260, atkRange: 36, atkCd: 2.2, windup: 0.6, img: 'hornskarabaeus', drawH: 38, look: -1 },
  laternengeist: { name: 'Laternengeist', hp: 30, dmg: 10, speed: 100, r: 10, ai: 'wisp', gold: [3, 6], aggro: 280, fly: true, range: 210, atkCd: 1.7, projSpeed: 170, proj: 'geistflamme', projCol: '#7cff6a', img: 'laternengeist', drawH: 36 },
  pilzfechter: { name: 'Pilzfechter', hp: 48, dmg: 14, speed: 92, r: 11, ai: 'melee', gold: [3, 7], aggro: 260, atkRange: 34, atkCd: 1.0, windup: 0.3, img: 'pilzfechter', drawH: 36, look: -1 },
  schneegreif: { name: 'Schneegreif', hp: 70, dmg: 15, speed: 135, r: 14, ai: 'flyer', gold: [5, 9], aggro: 300, fly: true, img: 'schneegreif', drawH: 40 },
  puppe:      { name: 'Übungspuppe', hp: 999999, dmg: 0, speed: 0, r: 12, ai: 'dummy', gold: [0, 0], aggro: 0 },
};

// Bosse: kommen der Reihe nach (Ebene 5, 10, 15 …, danach von vorn, aber stärker)
const BOSSES = [
  { id: 'knochenkoenig', name: 'Knochenkönig Varrok', hp: 1200, dmg: 22, speed: 70, r: 26, gold: [140, 180] },
  { id: 'moosgolem', name: 'Moosgolem Gruum', hp: 1500, dmg: 28, speed: 52, r: 30, gold: [180, 230] },
  { id: 'schattenhexe', name: 'Schattenhexe Ysolde', hp: 1350, dmg: 24, speed: 90, r: 22, gold: [220, 280] },
];

// Gebiete je nach Tiefe
const BIOMES = [
  { name: 'Vergessene Gruft', floors: [1, 5], enemies: ['schleim', 'kristallfledermaus', 'zombie', 'knochenschuetze', 'spukglocke', 'buchmimik', 'frostwidder', 'schneegreif'], tint: 'gruft' },
  { name: 'Moorhöhlen', floors: [6, 10], enemies: ['schleim', 'pilzling', 'pilzfechter', 'sumpfkroete', 'waldstumpf', 'kannenkrabbe', 'gewitterqualle', 'hornskarabaeus', 'knochenschuetze'], tint: 'moor' },
  { name: 'Glutfeste', floors: [11, 99], enemies: ['glutsalamander', 'sandwirbler', 'kultist', 'hornskarabaeus', 'laternengeist', 'zombie', 'knochenschuetze'], tint: 'glut' },
];
function biomeFor(f) { const i = Math.floor((f - 1) / 5) % 3; return BIOMES[i]; }

const GOLD_PILE = [8, 20];      // Goldhaufen auf dem Boden
const CHEST_GOLD = [35, 60];
const WIPE_KEEP = 0.5;          // bei Niederlage behält man die Hälfte

// ---------------- Spielstand ----------------
const SAVE_KEY = 'soqa-adventure-save';
function newGear() { return { wLvl: 0, aLvl: 0, wDur: 100, aDur: 100 }; }
function defaultSave() {
  return {
    v: 1, name: '', gold: 0, cls: 'krieger', gender: 0,
    gear: {}, talents: {}, potions: SHOP.potionStart, belt: 0, scrolls: 0,
    stats: { runs: 0, deepest: 0, bosses: 0, goldTotal: 0, kills: 0 },
  };
}
function loadSave() {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (s && s.v === 1) return Object.assign(defaultSave(), s);
  } catch (e) {}
  return defaultSave();
}
function writeSave() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(SAVE)); } catch (e) {} }
let SAVE = loadSave();

function gearOf(cls) { if (!SAVE.gear[cls]) SAVE.gear[cls] = newGear(); return SAVE.gear[cls]; }
function talentsOf(cls) { if (!SAVE.talents[cls]) SAVE.talents[cls] = { macht: 0, zaehigkeit: 0, fokus: 0, segen: 0 }; return SAVE.talents[cls]; }
function potionCap() { return SHOP.potionStart + SAVE.belt; }

// Profil, das an den Host geschickt wird (aus dem eigenen Spielstand)
function myProfile() {
  return {
    name: SAVE.name || 'Held', cls: SAVE.cls, gender: SAVE.gender,
    gear: Object.assign({}, gearOf(SAVE.cls)), tal: Object.assign({}, talentsOf(SAVE.cls)),
    potions: SAVE.potions, scrolls: SAVE.scrolls, potCap: potionCap(),
  };
}

// Werte eines Spielers aus seinem Profil berechnen
function computeStats(prof, form) {
  const C = CLASSES[prof.cls];
  const g = prof.gear || newGear(), t = prof.tal || {};
  const durF = d => d <= 0 ? DURABILITY.brokenFactor : d < DURABILITY.wornAt ? DURABILITY.wornFactor : 1;
  const wBonus = SHOP.weaponDmgPerLvl * g.wLvl * durF(g.wDur);
  const aF = durF(g.aDur);
  const F = C.forms ? C.forms[form || 'mensch'] : null;
  let hp = C.hp * (1 + SHOP.armorHpPerLvl * g.aLvl * aF) * (1 + TALENTS.zaehigkeit.per * (t.zaehigkeit || 0));
  if (F) hp *= F.hpMul;
  return {
    maxHp: Math.round(hp),
    armor: C.armor + SHOP.armorArmorPerLvl * g.aLvl * aF + (F ? F.armor : 0),
    speed: C.speed * (F ? F.speed : 1),
    dmgMul: (1 + wBonus) * (1 + TALENTS.macht.per * (t.macht || 0)),
    healMul: 1 + TALENTS.segen.per * (t.segen || 0),
    cdMul: 1 - TALENTS.fokus.per * (t.fokus || 0),
    kit: F ? F.kit : C.kit,
  };
}
// Rüstung verringert Schaden: 6 Rüstung = ca. 20% weniger
function armorReduce(dmg, armor) { return dmg * (100 / (100 + armor * 4)); }

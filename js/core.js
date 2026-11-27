// Grundlagen: Bildschirm, Eingabe, Hilfsfunktionen
'use strict';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const VIEW_H = 310;           // so viele Weltpixel sieht man in der Höhe
let Z = 2, VW = 640, VH = VIEW_H, DPR = 1;

function resize() {
  DPR = window.devicePixelRatio || 1;
  canvas.width = Math.floor(innerWidth * DPR);
  canvas.height = Math.floor(innerHeight * DPR);
  canvas.style.width = innerWidth + 'px';
  canvas.style.height = innerHeight + 'px';
  Z = canvas.height / VIEW_H;
  VW = canvas.width / Z;
  VH = VIEW_H;
  ctx.imageSmoothingEnabled = false;
}
addEventListener('resize', resize);
resize();

// ---------- Mathe ----------
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const dist = (ax, ay, bx, by) => Math.hypot(bx - ax, by - ay);
const dist2 = (ax, ay, bx, by) => (bx - ax) * (bx - ax) + (by - ay) * (by - ay);
const angTo = (ax, ay, bx, by) => Math.atan2(by - ay, bx - ax);
const rand = (a, b) => a + Math.random() * (b - a);
const randi = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
function angDiff(a, b) { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; }
const r1 = v => Math.round(v * 10) / 10;

// Zufall mit Startwert (für Karten, damit alle Spieler dieselbe Ebene sehen)
function makeRng(seed) {
  let a = seed >>> 0;
  const f = () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  f.int = (lo, hi) => Math.floor(lo + f() * (hi - lo + 1));
  f.pick = arr => arr[Math.floor(f() * arr.length)];
  f.range = (lo, hi) => lo + f() * (hi - lo);
  return f;
}

// ---------- Eingabe ----------
const Input = {
  keys: new Set(), pressed: new Set(),
  mx: 0, my: 0, mdown: [false, false, false], mpressed: [false, false, false],
  blocked: false,     // true, solange ein Menü offen ist
  down(code) { return !this.blocked && this.keys.has(code); },
  hit(code) { return !this.blocked && this.pressed.has(code); },
  mouse(b) { return !this.blocked && this.mdown[b]; },
  click(b) { return !this.blocked && this.mpressed[b]; },
  endFrame() { this.pressed.clear(); this.mpressed = [false, false, false]; },
};
function typingInField() { const a = document.activeElement; return a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA'); }
addEventListener('keydown', e => {
  if (typingInField()) return;
  if (!Input.keys.has(e.code)) Input.pressed.add(e.code);
  Input.keys.add(e.code);
  if (['Tab', 'Space', 'F1', 'AltLeft'].includes(e.code)) e.preventDefault();
});
addEventListener('keyup', e => Input.keys.delete(e.code));
addEventListener('blur', () => { Input.keys.clear(); Input.mdown = [false, false, false]; });
canvas.addEventListener('mousemove', e => { Input.mx = e.clientX * DPR; Input.my = e.clientY * DPR; });
canvas.addEventListener('mousedown', e => { Input.mdown[e.button] = true; Input.mpressed[e.button] = true; });
addEventListener('mouseup', e => { Input.mdown[e.button] = false; });
addEventListener('contextmenu', e => e.preventDefault());

// ---------- Text auf dem Canvas (in Bildschirmpixeln) ----------
function txt(s, x, y, size = 14, color = '#f8e3b8', align = 'left', bold = true, shadow = true) {
  ctx.font = `${bold ? 'bold ' : ''}${Math.round(size * DPR)}px "Trebuchet MS", sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  if (shadow) { ctx.fillStyle = '#1c0d17'; ctx.fillText(s, x, y + 2 * DPR); }
  ctx.fillStyle = color;
  ctx.fillText(s, x, y);
}

// ---------- kleine Helfer ----------
function el(id) { return document.getElementById(id); }
function show(id, on = true) { el(id).classList.toggle('on', on); }
function toast(msg, ms = 2600) {
  const d = document.createElement('div');
  d.className = 'toast'; d.textContent = msg;
  el('toasts').appendChild(d);
  setTimeout(() => d.remove(), ms);
  while (el('toasts').children.length > 4) el('toasts').firstChild.remove();
}
function esc(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

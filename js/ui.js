// Menüs und Fenster (HTML über dem Spiel)
'use strict';

let pendingMode = 'solo';      // was nach der Klassenwahl passiert: solo | host | join | change
let pendingCode = '';
let classSel = { cls: 'krieger', gender: 0 };

const HELP_HTML = `
  <b>Bewegen:</b> <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> · <b>Zielen:</b> Maus<br>
  <b>Angriff:</b> <kbd>Linke Maustaste</kbd> (gedrückt halten) · <b>Fähigkeit:</b> <kbd>Rechte Maustaste</kbd> · <b>Spezial:</b> <kbd>Q</kbd><br>
  <b>Ausweichen:</b> <kbd>Leertaste</kbd> (kurz unverwundbar)<br>
  <b>Heiltrank:</b> <kbd>F</kbd> · <b>Heimkehrrolle:</b> <kbd>H</kbd><br>
  <b>Sprechen / Wiederbeleben:</b> <kbd>E</kbd> (bei Gefallenen gedrückt halten)<br>
  <b>Druide:</b> <kbd>1</kbd> Mensch · <kbd>2</kbd> Bär · <kbd>3</kbd> Wolf<br>
  <b>Pause:</b> <kbd>Esc</kbd><br><br>
  Gold sammelst du im Dungeon. Bei <b>Heimkehr</b> behältst du alles, bei einer <b>Niederlage</b> nur die Hälfte.
  Alle ${BOSS_EVERY} Ebenen wartet ein Boss, danach kannst du heimkehren. Je mehr Spieler, desto mehr und stärkere Gegner.`;

function initUi() {
  el('verLabel').textContent = 'Version ' + GAME_VERSION;
  el('btnStart').onclick = () => { Sound.init(); Sound.play('click'); Sound.startMusic('menu'); show('title', false); STATE = 'menu'; showMenu(); };
  el('inName').value = SAVE.name || '';
  el('inName').oninput = () => { SAVE.name = el('inName').value.trim().slice(0, 14); writeSave(); };
  el('inCode').oninput = () => { el('inCode').value = el('inCode').value.toUpperCase().replace(/[^A-Z0-9]/g, ''); };
  el('inCode').onkeydown = e => { if (e.key === 'Enter') el('btnJoin').click(); };
  el('btnSolo').onclick = () => { if (!needName()) return; pendingMode = 'solo'; openClassSelect(); };
  el('btnHost').onclick = () => { if (!needName()) return; pendingMode = 'host'; openClassSelect(); };
  el('btnJoin').onclick = () => {
    if (!needName()) return;
    const c = el('inCode').value.trim().toUpperCase();
    if (c.length !== 5) { el('menuErr').textContent = 'Der Code hat 5 Zeichen.'; return; }
    pendingMode = 'join'; pendingCode = c; openClassSelect();
  };
  el('menuHelp').innerHTML = HELP_HTML; el('help').innerHTML = HELP_HTML;
  el('menuHelp').style.cssText += 'font-size:14px;line-height:1.6;margin-top:8px';
  el('btnHelp').onclick = () => { const h = el('menuHelp'); h.style.display = h.style.display === 'none' ? 'block' : 'none'; };
  el('btnPauseHelp').onclick = () => { const h = el('help'); h.style.display = h.style.display === 'none' ? 'block' : 'none'; };
  el('btnResume').onclick = () => togglePause(false);
  el('btnMute').onclick = () => { Sound.setMuted(!Sound.muted); el('btnMute').textContent = 'Ton: ' + (Sound.muted ? 'aus' : 'an'); };
  el('btnLeave').onclick = () => leaveToMenu();
  el('gM').onclick = () => { classSel.gender = 0; renderClassSelect(); };
  el('gF').onclick = () => { classSel.gender = 1; renderClassSelect(); };
  el('btnPick').onclick = pickClass;
  document.querySelectorAll('button').forEach(b => b.addEventListener('click', () => Sound.play('click')));
  addEventListener('keydown', e => {
    if (e.code !== 'Escape') return;
    if (el('dialog').classList.contains('on')) { closeDialog(); e.stopImmediatePropagation(); }
    else if (el('classes').classList.contains('on') && pendingMode === 'change') { show('classes', false); Input.blocked = false; e.stopImmediatePropagation(); }
  }, true);
}
function needName() {
  const n = el('inName').value.trim();
  if (!n) { el('menuErr').textContent = 'Bitte gib einen Namen ein.'; el('inName').focus(); return false; }
  SAVE.name = n.slice(0, 14); writeSave(); el('menuErr').textContent = ''; return true;
}
function showMenu(err) {
  show('menu');
  el('menuErr').textContent = err || '';
  const s = SAVE.stats;
  el('menuStats').innerHTML = `Gold: <span class="gold">${SAVE.gold}</span> · Tiefste Ebene: ${s.deepest} · Läufe: ${s.runs}`;
  Input.blocked = true;
}

// ---------------- Klassenwahl ----------------
function openClassSelect() {
  classSel = { cls: SAVE.cls, gender: SAVE.gender };
  show('menu', false); show('classes');
  el('classTitle').textContent = pendingMode === 'change' ? 'Klasse wechseln' : 'Wähle deine Klasse';
  el('btnPick').textContent = pendingMode === 'change' ? 'Übernehmen' : pendingMode === 'join' ? 'Gruppe beitreten' : pendingMode === 'host' ? 'Lobby öffnen' : "Los geht's";
  el('btnPick').disabled = false;
  Input.blocked = true;
  renderClassSelect();
}
function renderClassSelect() {
  const grid = el('classGrid'); grid.innerHTML = '';
  for (const id of CLASS_ORDER) {
    const C = CLASSES[id];
    const d = document.createElement('div');
    d.className = 'ccard' + (classSel.cls === id ? ' sel' : '');
    const gear = gearOf(id);
    d.innerHTML = `<img src="assets/${C.img[classSel.gender]}.png"><span>${C.name[classSel.gender]}</span>` +
      (C.heal ? `<div class="tag" title="kann heilen">${'✚'.repeat(C.heal >= 3 ? 3 : 1)}</div>` : '') +
      ((gear.wLvl || gear.aLvl) ? `<div class="tag" style="left:6px;right:auto;color:#f0b54a">+${gear.wLvl}/+${gear.aLvl}</div>` : '');
    d.onclick = () => { classSel.cls = id; Sound.play('click'); renderClassSelect(); };
    grid.appendChild(d);
  }
  const C = CLASSES[classSel.cls], g = classSel.gender;
  el('gM').classList.toggle('on', g === 0); el('gF').classList.toggle('on', g === 1);
  let hero = animHtml(C.img[g], 1.7);
  if (C.forms) hero += animHtml(C.forms.baer.img[g], 1.1) + animHtml(C.forms.wolf.img[g], 1.1);
  el('ciHero').innerHTML = hero;
  el('ciName').textContent = C.name[g];
  el('ciRole').textContent = C.role;
  el('ciBars').innerHTML = Object.entries(C.stats).map(([k, v]) => `<div class="b"><label>${k}</label><i style="width:${v * 22}px;${k === 'Heilung' ? 'background:#8fc46a' : ''}"></i></div>`).join('');
  const kitLines = (kit, title) => (title ? `<div style="margin-top:6px;color:#9fdcff">${title}</div>` : '') +
    ['lmb', 'rmb', 'q'].map(s => `<div><b>${{ lmb: 'LMT', rmb: 'RMT', q: 'Q' }[s]} · ${kit[s].name}:</b> ${kit[s].desc}</div>`).join('');
  if (C.forms) {
    el('ciSkills').innerHTML = `<div>Wechselt mit <b>1 / 2 / 3</b> zwischen Mensch, ${g ? 'Bärin' : 'Bär'} und ${g ? 'Wölfin' : 'Wolf'}.</div>` +
      kitLines(C.forms.mensch.kit, 'Menschengestalt (heilt etwas)') + kitLines(C.forms.baer.kit, (g ? 'Bärin' : 'Bär') + ' (zäh, hält Gegner fest)') + kitLines(C.forms.wolf.kit, (g ? 'Wölfin' : 'Wolf') + ' (schnell, viel Schaden)');
  } else el('ciSkills').innerHTML = kitLines(C.kit);
}
// Figur in der Klassenwahl animiert anzeigen (Steh-Animation), sonst das normale Bild
function animHtml(name, scale) {
  const A = ANIM_META[name];
  if (!A) return `<img src="assets/${name}.png">`;
  const w = Math.round(A.w * scale), h = Math.round(A.h * scale);
  return `<div class="anim" style="width:${w}px;height:${h}px;--fw:${w}px;background-image:url(assets/anim/${name}.png);background-size:${w * A.frames}px ${h * A.rows.length}px;animation-duration:${1.1 + Math.random() * 0.3}s"></div>`;
}
function pickClass() {
  SAVE.cls = classSel.cls; SAVE.gender = classSel.gender; writeSave();
  ME.form = 'mensch'; ME.stKey = '';
  if (pendingMode === 'change') { show('classes', false); Input.blocked = false; sendProfile(); toast(`Du bist jetzt ${CLASSES[SAVE.cls].name[SAVE.gender]}`); Sound.play('upgrade'); return; }
  if (pendingMode === 'solo') { beginSolo(); return; }
  el('btnPick').disabled = true;
  if (pendingMode === 'host') {
    el('btnPick').textContent = 'Öffne Lobby …';
    Net.host((err, code) => {
      if (err) { Net.close(); show('classes', false); showMenu(err); return; }
      IS_HOST = true; MY_ID = 'p0';
      startHostWorld();
      toast(`Lobby offen! Code: ${code}`, 6000);
    });
  } else if (pendingMode === 'join') {
    el('btnPick').textContent = 'Verbinde …';
    Net.join(pendingCode, err => {
      if (err) { show('classes', false); showMenu(err); return; }
      beginClient();
      toast('Du bist der Gruppe beigetreten!');
    });
  }
}

// ---------------- Pause ----------------
function togglePause(on) {
  if (STATE !== 'play') return;
  if (el('dialog').classList.contains('on') || el('classes').classList.contains('on') || el('runEnd').classList.contains('on')) return;
  PAUSED = on;
  show('pause', on);
  Input.blocked = on;
  el('pauseInfo').textContent = Net.role === 'solo' ? 'Das Spiel ist angehalten.' : 'Im Mehrspieler läuft das Spiel weiter!';
  el('btnLeave').textContent = Net.role === 'host' ? 'Lobby schließen' : Net.role === 'client' ? 'Gruppe verlassen' : 'Zum Hauptmenü';
}

// ---------------- Laufende ----------------
function showRunEnd(sum) {
  const win = sum.reason !== 'wipe';
  const rows = sum.players.map(p => `<tr><td style="text-align:left;color:${CLASSES[p.cls].color}">${esc(p.name)}</td><td>${p.kills}</td><td>${p.dmg}</td><td>${p.healed}</td></tr>`).join('');
  el('runEndBody').innerHTML = `
    <h2>${win ? 'Sicher heimgekehrt!' : 'Niederlage …'}</h2>
    <div>Erreichte Ebene: <b>${sum.floor}</b>${sum.bossKilled ? ' · Boss besiegt' : ''}</div>
    <div style="margin:10px 0;font-size:20px">Gold: <span class="gold">+${sum.kept}</span>${win ? '' : ` <span class="muted">(von ${sum.gold}, die Hälfte ist verloren)</span>`}</div>
    <table style="width:100%;font-size:14px;margin:8px 0;border-collapse:collapse">
      <tr class="muted"><td style="text-align:left">Held</td><td>Besiegt</td><td>Schaden</td><td>Geheilt</td></tr>${rows}
    </table>
    <div class="muted">Deine Ausrüstung hat etwas gelitten. Der Schmied repariert sie.</div>
    <button class="btn wide" id="btnRunOk" style="margin-top:12px">Weiter</button>`;
  show('runEnd'); Input.blocked = true;
  el('btnRunOk').onclick = () => { Sound.play('click'); show('runEnd', false); Input.blocked = false; };
}

// ---------------- NPC-Fenster ----------------
let dialogNpc = null;
function openNpc(id) {
  if (id === 'statue') { pendingMode = 'change'; openClassSelect(); return; }
  dialogNpc = id; show('dialog'); Input.blocked = true; renderDialog();
}
function closeDialog() { show('dialog', false); Input.blocked = false; dialogNpc = null; }
function npcPortrait(spr, img) {
  if (img && IMG_LAGER[img]) { const im = IMG_LAGER[img], c = document.createElement('canvas'), sz = Math.min(im.width, im.height * 0.62); c.width = c.height = sz; const g = c.getContext('2d'); g.drawImage(im, (im.width - sz) / 2, 0, sz, sz, 0, 0, sz, sz); c.style.imageRendering = 'auto'; return c; }
  const c = document.createElement('canvas'); const s = SPR[spr];
  c.width = s.width; c.height = s.width;
  c.getContext('2d').drawImage(s, 0, 0, s.width, s.width, 0, 0, s.width, s.width);
  return c;
}
function spend(cost) {
  if (SAVE.gold < cost) { Sound.play('deny'); toast('Nicht genug Gold'); return false; }
  SAVE.gold -= cost; return true;
}
function durBar(v) { const c = v <= 0 ? '#e0564f' : v < DURABILITY.wornAt ? '#f0a040' : '#6fcf5a'; return `<span class="dur"><i style="width:${v}%;background:${c}"></i></span> ${Math.round(v)}%`; }

function renderDialog() {
  const id = dialogNpc; if (!id) return;
  const npc = G.map.npcs.find(n => n.id === id);
  const g = gearOf(SAVE.cls), tl = talentsOf(SAVE.cls), C = CLASSES[SAVE.cls];
  const cname = C.name[SAVE.gender];
  let html = '', quote = '';
  const item = (title, desc, label, action, disabled) =>
    `<div class="item"><div class="t"><b>${title}</b><div>${desc}</div></div><button class="btn small ${disabled ? 'off' : ''}" data-a="${action}" ${disabled ? 'disabled' : ''}>${label}</button></div>`;
  if (id === 'schmied') {
    quote = 'Klinge stumpf? Rüstung verbeult? Her damit!';
    const wc = SHOP.weaponCost(g.wLvl), ac = SHOP.armorCost(g.aLvl);
    const wMax = g.wLvl >= SHOP.maxGearLvl, aMax = g.aLvl >= SHOP.maxGearLvl;
    html += `<div class="muted">Ausrüstung für: <b>${cname}</b></div>`;
    html += item(`Waffe verbessern (Stufe ${g.wLvl}${wMax ? ', max' : ' → ' + (g.wLvl + 1)})`, `+${Math.round(SHOP.weaponDmgPerLvl * 100)}% Schaden pro Stufe`, wMax ? 'Maximum' : `${wc} Gold`, 'wup', wMax || SAVE.gold < wc);
    html += item(`Rüstung verbessern (Stufe ${g.aLvl}${aMax ? ', max' : ' → ' + (g.aLvl + 1)})`, `+${Math.round(SHOP.armorHpPerLvl * 100)}% Leben und +${SHOP.armorArmorPerLvl} Rüstung pro Stufe`, aMax ? 'Maximum' : `${ac} Gold`, 'aup', aMax || SAVE.gold < ac);
    const wr = SHOP.repairCost(100 - g.wDur, g.wLvl), ar = SHOP.repairCost(100 - g.aDur, g.aLvl);
    html += item('Waffe reparieren', `Haltbarkeit ${durBar(g.wDur)}`, wr ? `${wr} Gold` : 'Heil', 'wrep', !wr || SAVE.gold < wr);
    html += item('Rüstung reparieren', `Haltbarkeit ${durBar(g.aDur)}`, ar ? `${ar} Gold` : 'Heil', 'arep', !ar || SAVE.gold < ar);
    html += `<div class="muted" style="margin-top:6px">Unter ${DURABILITY.wornAt}% wirkt eine Verbesserung nur noch zum Teil, bei 0% gar nicht mehr.</div>`;
  } else if (id === 'haendlerin') {
    quote = 'Tränke, Gürtel, Schriftrollen – alles, was Helden brauchen.';
    const cap = potionCap(), bc = SHOP.beltCost(SAVE.belt), beltMax = cap >= SHOP.potionMaxCap;
    html += item(`Heiltrank (${SAVE.potions}/${cap})`, `Heilt ${Math.round(POTION.heal * 100)}% deines Lebens. Taste F.`, `${SHOP.potionCost} Gold`, 'pot', SAVE.potions >= cap || SAVE.gold < SHOP.potionCost);
    html += item('Tränke auffüllen', `Füllt alle Plätze auf.`, `${(cap - SAVE.potions) * SHOP.potionCost} Gold`, 'potall', SAVE.potions >= cap || SAVE.gold < (cap - SAVE.potions) * SHOP.potionCost);
    html += item('Größerer Gürtel', `+1 Platz für Heiltränke (jetzt ${cap})`, beltMax ? 'Maximum' : `${bc} Gold`, 'belt', beltMax || SAVE.gold < bc);
    html += item(`Heimkehrrolle (${SAVE.scrolls}/1)`, 'Taste H im Dungeon: Die ganze Gruppe kehrt mit aller Beute heim.', `${SHOP.scrollCost} Gold`, 'scroll', SAVE.scrolls >= 1 || SAVE.gold < SHOP.scrollCost);
  } else if (id === 'lehrmeister') {
    quote = `Jede Klasse lernt für sich. Was willst du als ${cname} lernen?`;
    for (const k in TALENTS) {
      const r = tl[k] || 0, max = r >= SHOP.talentMax, cost = SHOP.talentCost(r);
      const pips = '●'.repeat(r) + '○'.repeat(SHOP.talentMax - r);
      html += item(`${TALENTS[k].name} <span style="color:#f0b54a;letter-spacing:2px">${pips}</span>`, TALENTS[k].desc, max ? 'Gemeistert' : `${cost} Gold`, 'tal:' + k, max || SAVE.gold < cost);
    }
  }
  el('dlgBody').innerHTML = `<div class="npcHead"><div id="npcPic"></div><div><h2 style="margin:0">${npc.name}</h2><p>„${quote}“</p></div></div>
    <div style="margin-bottom:6px">Dein Gold: <span class="gold">${SAVE.gold}</span></div>${html}
    <button class="btn wide" id="btnDlgClose" style="margin-top:10px">Schließen (Esc)</button>`;
  el('npcPic').appendChild(npcPortrait(npc.spr, npc.img));
  el('btnDlgClose').onclick = closeDialog;
  el('dlgBody').querySelectorAll('[data-a]').forEach(b => b.onclick = () => shopAction(b.dataset.a));
}
function shopAction(a) {
  const g = gearOf(SAVE.cls), tl = talentsOf(SAVE.cls);
  let ok = false, snd = 'buy';
  if (a === 'wup' && g.wLvl < SHOP.maxGearLvl && spend(SHOP.weaponCost(g.wLvl))) { g.wLvl++; ok = true; snd = 'upgrade'; }
  else if (a === 'aup' && g.aLvl < SHOP.maxGearLvl && spend(SHOP.armorCost(g.aLvl))) { g.aLvl++; ok = true; snd = 'upgrade'; }
  else if (a === 'wrep' && spend(SHOP.repairCost(100 - g.wDur, g.wLvl))) { g.wDur = 100; ok = true; snd = 'upgrade'; }
  else if (a === 'arep' && spend(SHOP.repairCost(100 - g.aDur, g.aLvl))) { g.aDur = 100; ok = true; snd = 'upgrade'; }
  else if (a === 'pot' && SAVE.potions < potionCap() && spend(SHOP.potionCost)) { SAVE.potions++; ok = true; }
  else if (a === 'potall' && SAVE.potions < potionCap() && spend((potionCap() - SAVE.potions) * SHOP.potionCost)) { SAVE.potions = potionCap(); ok = true; }
  else if (a === 'belt' && potionCap() < SHOP.potionMaxCap && spend(SHOP.beltCost(SAVE.belt))) { SAVE.belt++; ok = true; }
  else if (a === 'scroll' && SAVE.scrolls < 1 && spend(SHOP.scrollCost)) { SAVE.scrolls = 1; ok = true; }
  else if (a.startsWith('tal:')) { const k = a.slice(4); if ((tl[k] || 0) < SHOP.talentMax && spend(SHOP.talentCost(tl[k] || 0))) { tl[k] = (tl[k] || 0) + 1; ok = true; snd = 'upgrade'; } }
  if (ok) {
    Sound.play(snd); writeSave(); sendProfile();
    const P = myP(); if (P && IS_HOST) { P.potions = SAVE.potions; P.scrolls = SAVE.scrolls; }
  }
  renderDialog();
}

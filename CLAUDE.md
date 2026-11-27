# Soqa Adventure – Hinweise für Claude

Eigenständiger Online-Koop-Dungeon-Crawler (Ansicht von oben, Pixel-Art, Echtzeit). 1–4 Spieler wählen eine Klasse, ziehen vom **Lager** aus in zufällige Dungeon-Ebenen, sammeln Gold und verbessern im Lager ihre Ausrüstung.
Der Nutzer vibecodet, spricht Deutsch und ist kein Profi. Kurz und verständlich erklären, Antworten auf Deutsch.
**Hat nichts mit Soulgrind zu tun** (ausdrücklicher Nutzerwunsch): keinen Code, keine Mechaniken, keinen Stil von dort übernehmen und den Soulgrind-Ordner nicht anfassen. Soll aber später in den Soqa Launcher.

## Starten
- Testen im Browser: `node tools/server.js`, dann http://localhost:8765 (Doppelklick auf `index.html` geht auch, Online-Lobby braucht aber Internet).
- Kein Build. `index.html` lädt `lib/peerjs.min.js` und `js/*.js` als klassische Scripts (gemeinsame globale Variablen, Reihenfolge beachten).

## Vom Nutzer festgelegt
- Klassen: Krieger, Paladin, Schütze, Magier, Heilpriester, Druide. **Immer männlich und weiblich** (Bilder in `assets/`, z. B. `krieger`/`kriegerin`).
- Heilen können: Priester **viel**, Paladin und Druide **etwas**.
- Bär- und Wolfsgestalt gehören dem Druiden (Druide: `druidenbaer`/`druidenwolf`, Druidin: `druidenbaerin`/`druidenwoelfin`). Tasten 1/2/3.
- Multiplayer online mit Lobby-Code (PeerJS, öffentlicher PeerJS-Server). Mehr Spieler = mehr und stärkere Gegner (`difficulty()` in `data.js`).
- Gold im Dungeon, im Lager: Schmied (Waffe/Rüstung verbessern, reparieren), Händlerin (Tränke, Gürtel, Heimkehrrolle), Lehrmeister (Talente), Heldenstatue (Klasse wechseln), Übungspuppen.

## Technik
- Welt in Weltpixeln, Kachel `T = 32`, Kamera zeigt `VIEW_H = 310` Weltpixel in der Höhe (`core.js`).
- Heldenbilder (`assets/*.png`) sind die verkleinerten Originale (Skript-Maßstab 0.16), genutzt für Klassenwahl-Karten, Porträts und als Größenmaß.
- **Animationen** (ab 0.2.0, vom Nutzer per ChatGPT erstellt): `assets/anim/<name>.png` mit Zeilen idle / walk (/ shoot), je 8 Bilder; Größen in `js/animdata.js`. Erzeugt mit `tools/prep-anim.ps1` aus Blättern 1024x128 (füllt KI-Lücken-Zeilen, schneidet zu). Helden werden so groß wie ihr Originalbild gezeichnet; Gegner mit `anim`, `drawH` (Höhe) und `look: -1` (Bild schaut nach links) in `ENEMIES`.
- **Kampf-Animationen** (ab 0.3.0): `assets/kampf/<name>.png` (8 Bilder, Zeiten und Treffer-Bild in `js/kampfdata.js`, erzeugt mit `tools/prep-kampf.ps1` aus Kampf.png 1280x160 + Animationen.json). Helden: startet, wenn die Angriffszeit (`atkT`) hochspringt. Gegner: Host zählt `atkSeq` hoch (`atkStart` in `enemies.js`, wird mitgeschickt), Abspieltempo so, dass das Treffer-Bild mit dem echten Treffer zusammenfällt.
- **Gegner als Einzelbild** (`img` in `ENEMIES`, `assets/gegner/`, mit `tools/prep-images.ps1` zugeschnitten): Zombie, Hornskarabäus, Laternengeist, Pilzfechter, Schneegreif. Bewegung durch Wippen im Code.
- **Lager = Waldlager-Bild** (`assets/lager/waldlager.jpg`, vom Nutzer): 1024x576 Weltpixel, Kollision über Rechtecke in Bild-Pixeln (`CAMP_SOLIDS` in `world.js`). Eldric, Zelt, Eiche, Tanne, Beerenbusch sind Bilder aus `assets/lager/`. Die Puppen sind im Bild, die Übungspuppen-Gegner werden dort unsichtbar gezeichnet.
- Borin und Mira (ab 0.3.1) sind Bilder aus `assets/lager/` wie Eldric.
- Noch im Code gezeichnet: Schleim, Pilzling, Kultist, Bosse, Esse/Amboss, Statue, Dungeon-Kacheln, Symbole (`art.js`, `pixelSprite`).
- Neue oder reparierte Animations-Blätter: über die alten Quellblätter legen und `prep-anim.ps1` / `prep-kampf.ps1` für alle neu laufen lassen (Kampf braucht `Animationen.json` im Quellordner).
- Netz: Der **Host rechnet die Welt** (`sim.js`, `enemies.js`), schickt 20x/s einen Zustand (`packSnapshot`). Jeder Spieler bewegt seine **eigene Figur selbst** (`ME` in `main.js`) und schickt Position + Fähigkeiten. `tp`-Zähler: Host erhöht ihn beim Versetzen (neue Ebene), dann übernimmt der Spieler die Host-Position.
- Solo = Host ohne Mitspieler (gleicher Code).
- Hintergrund-Takt (Worker in `main.js`): Wenn die Bildschleife steht (Fenster minimiert), läuft die Logik weiter, damit Mitspieler nicht einfrieren.
- Spielstand: `localStorage['soqa-adventure-save']` (Gold, Ausrüstung und Talente je Klasse, Tränke, Statistik).

| Datei | Inhalt |
|---|---|
| `js/data.js` | **Alle Werte**: Klassen und Fähigkeiten, Preise, Haltbarkeit, Talente, Schwierigkeit, Gegner, Bosse, Gebiete, Spielstand |
| `js/core.js` | Bildschirm, Eingabe, Mathe, Text, Toasts |
| `js/sound.js` | Töne und Musik (im Code erzeugt) |
| `js/art.js` | Bilder laden, Pixel-Art erzeugen, Kacheln, Fähigkeits-Symbole |
| `js/world.js` | Dungeon-Erzeugung (`generateFloor`, gleicher Startwert = gleiche Karte bei allen), Lager (`buildCamp`), Kollision, Wegfindung |
| `js/fx.js` | Partikel, Zahlen, Hiebe, Ringe, `applyEvent` (Ereignisse vom Host) |
| `js/sim.js` | Host-Logik: Spieler, Fähigkeiten (`SKILLS`), Geschosse, Flächen, Beute, Ausgänge, Ablauf (Lager/Ebene/Laufende) |
| `js/enemies.js` | Gegner-Verhalten (`AI`), Bosse (`BOSS_AI`), Befüllen der Ebenen |
| `js/net.js` | PeerJS: Lobby erstellen/beitreten, Zustand packen/auspacken |
| `js/render.js` | Welt zeichnen, Licht |
| `js/hud.js` | Anzeige: Gruppe, Aktionsleiste, Karte, Bossleiste |
| `js/ui.js` | HTML-Menüs: Titel, Hauptmenü, Klassenwahl, NPC-Fenster, Pause, Laufende |
| `js/main.js` | eigene Figur, Spielschleife, `GAME_VERSION` steht in `data.js` |

## Testen
Im Browser-Pane mit `node tools/server.js`. Szenarien per JavaScript: `beginSolo(); startRun(); enterFloor(5)`, Mehrspieler mit zwei Tabs (Host: `pendingMode='host'`, Gast: `pendingMode='join'`). Nach Tests `localStorage.removeItem('soqa-adventure-save')`.
Der Nutzer testet das Spielgefühl selbst. Balance-Werte immer in `data.js` bündeln und sagen, wo sie stehen.

## Releases (Soqa Launcher)
Repo `lysoqa/soqa-adventure` (öffentlich). Seit Soqa Launcher 0.8.0 im Regal; der Launcher holt das Spiel aus dem neuesten Release (Launcher-Eintrag in `Projekte/Soulgrind/src/games.default.json`, dort liegt nur der Launcher-Code).
1. `GAME_VERSION` in `js/data.js` erhöhen (Host und Gäste brauchen dieselbe Version), committen, pushen. Commits mit `339582153+lysoqa@users.noreply.github.com`, nie mit privater E-Mail.
2. Zip: `C:WindowsSystem32	ar.exe -a -cf SoqaAdventure-<version>.zip index.html js lib assets`
3. `gh release create v<version> SoqaAdventure-<version>.zip --title "Soqa Adventure <version>" --notes-file notes-<version>.md`. Patch Notes auf Deutsch, für Spieler.

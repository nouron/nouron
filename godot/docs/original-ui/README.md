# Original-UI als Vorlage (SvelteKit-Frontend, Handy 450x800)

Aufgenommen am 2026-12-05 mit `tools/uicheck/uicheck` + Vite + Playwright (Wegwerf-DB). `techtree-overview.png` zeigt den Techtree.
Neu aufnehmen: Ablauf in `tools/uicheck/example.js` (Run in der Lobby starten, dann `/colony`, `/techtree`).

## Gemeinsame Gestaltung
- **Wortmarke** „NOURON": Serifenschrift, stark gesperrt (Buchstabenabstand), Großbuchstaben; ebenso Seitentitel und Abschnittsüberschriften.
- **Ecken** (`frontend/src/lib/styles/controls.css`, `corner-shape: bevel`): jede Rundung wird zur geraden Schräge, an allen Ecken mit Radius. Knöpfe: Schräge oben rechts und unten links (9 px); Karten kleine Schrägen an vier Ecken (`.cc-card` 8 px, `.nexusdb-item` 10 px); Dialoge ein gemeinsamer Rahmen mit großer Schräge, dunkler Haarlinie und Akzentbalken. **Nie geschrägt:** Reiter (`.comm-tab`, unterstrichen), Navigationskacheln, Schließen-Kreuze. Seiten haben keinen Schließen-Knopf; man verlässt sie über die untere Navigation.
- **Kopfzeile:** Wortmarke links, Vertrauens-Chip („Vertrauen / Stabil"), AP-Ring, „SOL n"-Kasten mit rotem Überspringen-Knopf (Sol beenden), Profil-Icon. Darunter gelbe Hinweisleiste mit Schließen.
- **Untere Navigation** (5 Punkte): Kolonie, Labor (= Techtree), Cantina, Hangar, Datenarchiv; aktiver Punkt mit rotem Strich oben und rosa Hintergrund.
- **Ressourcenleiste** links auf der Karte als halbtransparente Chips mit Kürzel: CR, KOL, RG, OR, CO.

## Techtree (`frontend/src/routes/(game)/techtree`, `lib/js/techtree-canvas.js`, `lib/styles/techtree-view.css`)
- Canvas-Graph, zoom-/verschiebbar; Knoten nach Phasen-Bändern (Etikett „START", „CC STUFE 1" in dunklem Anthrazit-Schild) von oben nach unten.
- **Knoten:** weiße/helle Fläche in der Typfarbe, **dicker Seitenstreifen links**, kleine Schräge, Name fett, darunter „Stufe 1/5" oder „1 / 6".
- **Typfarben:** Gebäude blau (#5599dd, Text #1e40af, Fläche #dbeafe), Kenntnisse grün (#27ae60 / #166534 / #dcfce7), Schiffe gelb (#d4a017 / #7a5500 / #fef3c7), Berater violett (#7c65cc / #5b21b6 / #ede9fe).
- **Kanten:** dicke Linien in der Typfarbe der Voraussetzung, rechtwinklig mit Rundung, Pfeilspitze am Ziel.
- Steuerung oben rechts: „+", „−", „Start", „Übersicht" (abgeschrägte Knöpfe). Punkte unten für die Spalten (aktive rot, sechseckig). Legende (4 Typfarben) darunter.
- **Detail** (Handy): Vollbild-Sheet, Serif-Titel in Großbuchstaben, roter Strich + Typfarbstreifen unter dem Kopf, Typ-Chip („GEBÄUDE"), „STUFE 1 / 5", Bild, Beschreibung, Abschnitte („AUF DER KARTE" …). Kenntnisse: AP-Button mit Chip, Deckel-Hinweis.

## Abweichungen im Godot-Port (Stand 2026-12-05)
Kolonie-Screen angeglichen: Serif-Wortmarke, abgeschrägte Buttons/Chips (`NBevelBox`), Sol-Kasten mit rotem Überspringen-Knopf, untere Navigation (Kolonie, Labor aktiv; Cantina, Hangar, Datenarchiv gesperrt bis zu ihren Screens). Mikrointeraktionen in `NFx`: Druck-Squash an Buttons, Einblenden von Panel/Sheets, Aufblitzen geänderter Ressourcen. Libre Baskerville (OFL) liegt in `assets/fonts`.

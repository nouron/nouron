---
name: nouron-ui-check
description: Use when a change in Nouron's frontend (`frontend/`, CSS, Svelte pages, cards, navigation, texts on screen) is about to be reported as done, reviewed or merged, or when the owner reports "sieht falsch aus", "sehe keinen Unterschied", "wischen geht nicht", "abgeschnitten", "Layout springt". Covers screenshots, touch swipes, scenario saves and the owner's visual rules.
---

# Nouron UI-Check

Eine UI-Änderung ist erst fertig, wenn sie so geprüft ist, wie der Owner spielt: am Build, mit Wischgesten, mit einem passenden Spielstand. Grüne Typen und Tests zeigen keine Layoutfehler.

## Ablauf

```
(cd frontend && npm run check && npm run build)
tools/uicheck/uicheck start build                       # Port 5199, installiert Playwright bei Bedarf
node tools/uicheck/example.js <scratchpad>/shots phase2-hangar-1
tools/uicheck/uicheck stop
```

`example.js` fotografiert alle Seiten auf Handy (411×821) und Desktop und meldet Konsolenfehler und Überbreite. Für die geänderte Stelle ein eigenes Skript mit `open()` und `swipe()` aus `tools/uicheck/lib.cjs` schreiben. **Bilder selbst ansehen**, nicht nur erzeugen.

- Ändert sich etwas, das über mehrere Sole wirkt (Ereignis, Frist, Sol-Ende, Nexus), zusätzlich einen ganzen Run spielen: `node tools/uicheck/run.js <scratchpad>/run --seed=1 --answers=yes,no,silent`, zwei bis drei Seeds parallel. Es klickt die echten Knöpfe; die Kolonie ist künstlich versorgt, über Schwierigkeit sagt der Lauf nichts.
- `npm run build` ersetzt den Stand, den der Owner auf Port 4173 spielt. Spielt er gerade, vorher fragen.
- Spielstände: `storage/scenarios/`, neu erzeugen in `game/` mit `npm run scenario -- <name> --opening=hangar` (Namen: `game/README.md`). Den Stand wählen, der die Änderung zeigt: Schiff in der Bucht, Gäste in der Cantina, mehrere Instanzen eines Gebäudes, beendete Runs.
- Mehrere Breiten oder Stände gleichzeitig prüfen, je Lauf unter einer Minute.
- `.click()` wartet bei `aria-disabled` ewig: `locator.evaluate((b) => b.click())`.

## Prüfliste (daran hat der Owner wiederholt etwas beanstandet)

| Punkt | Soll |
|---|---|
| Gleiche Sache, anderer Ort | Karte in Kolonie, Techtree, Hangar und Berater-Screen ist dieselbe Komponente. Wurde ein Muster (Reiter, Karte, Knopf) geändert: **alle** Seiten mit diesem Muster ansehen |
| Knöpfe | ganz unten, darunter kein Text; gesperrt = grau, Grund steht vor dem Klick da |
| Wischen | vor, zurück, über das Ende hinaus; Pfeile auch bei schmalem Desktop-Fenster; Antippen öffnet und schließt nicht sofort wieder |
| Umdrehen | Klick auf die ganze Karte (außer Knöpfe), Rahmen dreht mit, kein Scrollbalken währenddessen |
| Ruhe | nichts springt, wenn ein Hinweis erscheint oder schließt; keine Leiste überdeckt eine andere |
| Platz | kein unnötiges Scrollen in der Karte, kein großer Leerraum, Bilder nicht abgeschnitten oder verzerrt |
| Doppeltes | jede Angabe steht einmal |
| Linien, Reiter, Navigation | Rahmen 1 px neutral grau; Reiter schlicht unterstrichen; Navigation ohne Knopf-Optik |
| Breiten | 320, 411, etwa 700 (schmales Fenster), 1400 |
| Zurück-Taste | schließt zuerst das oberste offene Element |

Vollständige Regeln: `docs/frontend-conventions.md`, `docs/design-system/readme.md`.

## Bericht

1. Was sich sichtbar geändert hat, mit geöffnetem Bild.
2. Was geprüft ist (Seiten, Breiten, Spielstand) und was **nicht**. Simuliertes Wischen ist kein Test am echten Handy.
3. Wie der Owner es sieht: läuft sein Server (`ss -ltnp | grep 4173`)? Richtiger Branch? Neu gebaut? Dann Strg+Umschalt+R, weil der Service Worker den alten Stand ausliefert. Meldet er „sehe keinen Unterschied“, zuerst diese drei Fragen klären, dann Code suchen.

Nach größeren Umbauten ein Review durch `ui-specialist` vorschlagen (nur Bericht).

# ADR 0008: Spielkern in TypeScript im Browser (offline)

**Datum:** 2026-12-13
**Status:** Angenommen (Owner-Entscheidung)
**Bezug:** ADR 0003, ADR 0005, ADR 0006; Spec `docs/superpowers/specs/2026-12-13-offline-typescript-port-design.md`

## Kontext

Das Spiel soll offline am Handy (PWA) und im Desktop-Browser laufen. ADR 0006 hat Spiellogik im Client
ausgeschlossen, weil Laravel bleiben sollte und die Logik sonst doppelt gepflegt würde.

## Entscheidung

- Die Spiellogik wird nach TypeScript portiert (`game/`) und läuft im Browser. Laravel und MySQL
  werden nach der Portierung entfernt.
- Der Spielstand ist ein Objekt, gespeichert in IndexedDB; keine Datenbank.
- Rein lokal. Ein Online-Zusatz (Abgleich, Feedback, Ranglisten, Mehrspieler) bleibt eine Option:
  Zufall aus dem Seed, Aktionen als protokollierte Daten, Speichern hinter einer Schnittstelle.

## Folgen

- Ersetzt aus ADR 0006 den Ausschluss der Client-Logik (Stufe 3) und die Server-Autorität; die
  Entscheidung für SvelteKit/PWA bleibt.
- ADR 0005 (Produktions-Datenbank, Hosting) wird mit dem Umschalten hinfällig.
- Die doppelte Pflege ist auf die Portierungszeit begrenzt; PHP ist solange der Prüfstein.
- Ohne Server kann ein Spieler den Spielstand manipulieren; relevant erst mit Ranglisten.

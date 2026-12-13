# Design: Offline-Spiel durch Portierung des Backends nach TypeScript

**Datum:** 2026-12-13 · **Status:** vom Owner vorab freigegeben („alles wie empfohlen“) · **ADR:** 0008

## Ziel und Grund

Nouron soll offline spielbar sein: als PWA am Smartphone und im Desktop-Browser. Heute braucht jede
Aktion Laravel und MySQL online. Eine Godot-Portierung wurde erprobt und verworfen (Engine zu groß für
das Spiel, Owner ist in der Webentwicklung zu Hause).

**Ziele**
- Das komplette Spiel läuft im Browser ohne Server, nur statisches Hosting.
- Das Svelte-Frontend bleibt; die Spielregeln verhalten sich wie auf `master`.
- Ein späterer Online-Zusatz (Spielstand-Abgleich, Feedback, Ranglisten, evtl. Mehrspieler) bleibt möglich.

**Nicht-Ziele (jetzt)**
- Kein Server, kein Login, kein Abgleich, keine Ranglisten.
- Keine neuen Mechaniken, keine Balance-Änderungen, kein UI-Umbau.
- Kein Import alter MySQL-Spielstände.

**Fehlschlag wäre:** ein Spiel, das sich anders spielt als das PHP-Original, oder zwei Regelwerke,
die dauerhaft parallel gepflegt werden müssen.

## Ansätze

| Ansatz | Dafür | Dagegen | Ergebnis |
|---|---|---|---|
| SQLite (WebAssembly) im Browser, Services 1:1 | nah am Original | schwere App, heikle Persistenz, MySQL-Schema bleibt | verworfen |
| **Spielstand als TypeScript-Objekt** | klein, testbar, Export = eine Datei, Godot-Port belegt Machbarkeit | Datenzugriffe neu schreiben | **gewählt** |
| PHP als WebAssembly | keine Portierung | zu schwer fürs Handy, MySQL trotzdem zu ersetzen | verworfen |
| Framework (boardgame.io, NestJS, Redux/XState/ECS) | Vorgaben statt eigener Regeln | Mehrspieler-Modell, Server-Framework oder ohne passendes Problem | verworfen |

## Architektur

```
Svelte-Seiten -> api() -> game/api (Antwortformat wie /api/v1)
                            -> game/rules (Aktionen, Sol-Wechsel)  -> GameState
                            -> game/data  (aus config/ exportiert)
                          GameState -> SaveStore -> IndexedDB
```

- `game/` ist ein eigenes Paket im Repo-Wurzelverzeichnis: reines TypeScript, ohne Svelte, DOM oder
  Node-APIs. Der Linter und eine `tsconfig` ohne DOM-Bibliothek erzwingen das.
- Die Naht zum Frontend ist `api()` in `frontend/src/lib/stores/auth.ts` (plus Sprachtexte in
  `i18n.ts`). `game/api` liefert dieselben JSON-Formen wie heute, damit die Seiten unverändert bleiben.

### Regeln für `game/`

1. Eine Spielaktion ist eine Funktion: Spielstand und Eingabe hinein, neuer Spielstand oder Fehler heraus.
2. Ganz oder gar nicht: Die Aktion arbeitet auf einer Kopie (`structuredClone`); bei einem Fehler bleibt
   der alte Stand. Ersetzt die Datenbank-Transaktion.
3. Zufall nur aus dem Seed im Spielstand (gleiches Verfahren wie `SeededRandom`: Xoshiro256**, crc32).
4. Aktionen sind serialisierbare Daten und werden im Spielstand protokolliert (Grundlage für späteres
   Nachspielen auf einem Server).
5. Der Spielstand trägt eine Versionsnummer und wird beim Laden mit Zod geprüft.
6. Speichern liegt hinter der Schnittstelle `SaveStore` (IndexedDB; Tests im Speicher; später Server).

### Daten

`config/*.php` und `database/seeders/data/*.php` bleiben bis zum Umschalten die Quelle. Ein Export
(`tools/port/export-data.php`) erzeugt JSON nach `game/src/data/`; die Überschreibungen von
`game:sync-config` werden in TypeScript nachgebildet. Sprachtexte werden später genauso exportiert.
Beim Umschalten wird JSON bzw. TypeScript zur Quelle.

### Werkzeuge

TypeScript `strict`, Zod, Vitest, ESLint (typescript-eslint, strenges Profil), Prettier, npm.
Offline über den Service Worker von SvelteKit, Hosting statisch.

## Prüfung gegen das Original

Das PHP-Spiel bleibt unverändert liegen und ist der Prüfstein. Ein Export schreibt Referenzwerte
(„golden files“) aus dem PHP-Code: Zufallsfolgen, Karten, Startzustand, später Zustände nach N Sols bei
festem Seed und fester Aktionsfolge. Vitest vergleicht exakt. Die PHPUnit-Tests (v. a. die
HTTP-Tests) sind die Vorlage für die TypeScript-Tests; `godot/scripts/core` ist zweite Vorlage.

## Reihenfolge

| Etappe | Inhalt | Prüfung |
|---|---|---|
| 1 Fundament | Paket, Datenexport, Zufall, Spielstand, Aktionsrahmen, Speicher | Zufall gleich wie PHP |
| 2 Neuer Lauf | Karte, Funde, Kolonie-Zone, Startzustand | Karte und Startzustand gleich wie PHP |
| 3 Wirtschaft | Ressourcen, Supply, AP, Bauen, Reparieren, Techtree, Berater | Aktionsfolgen |
| 4 Sol-Wechsel | Tick, Vertrauen, Ereignisse, Sturmfront, Hunger | Zustände nach N Sols |
| 5 Nebensysteme | Hangar, Cantina, Händler, Handel, Nexus, Run-Ziele, Hinweise, Sol-Bericht, Codex | dito |
| 6 Anschluss | `game/api`, Frontend umstellen, Sprachtexte, PWA, Export/Import des Spielstands | Browser-Checks |
| 7 Nacharbeit | PlaytestBot nach TypeScript, Grafiken verkleinern, Laravel entfernen | Vergleich Bot-Läufe |

Bis Etappe 6 läuft das Spiel weiter nur in der PHP-Version. Während der Portierung sollten sich Regeln
auf `master` möglichst nicht ändern; wenn doch, werden Daten und Referenzwerte neu exportiert.

## Offen für später

- PlaytestBot (Balance-Werkzeug) wird erst in Etappe 7 portiert; Balance-Messungen laufen bis dahin in PHP.
- Online-Zusatz: eigenes Design, wenn er Priorität bekommt.
- Accounts/Registrierung/Feedback-Admin entfallen offline; Feedback kommt mit dem Online-Zusatz zurück.

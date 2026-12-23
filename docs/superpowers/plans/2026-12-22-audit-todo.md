# Audit-TODO (begonnen 2026-12-22)

Befunde aus Aufräum-Prüfung, Code-Audit und Oberflächen-Audit. Nummern bleiben stabil; erledigt = abhaken.

## 1. Aufräumen (geprüft 2026-12-22)

### Erledigt am 2026-12-22 (PR #555; A15 auf Branch `feat/scenario-saves`)

- [x] **A1** Gebäudebilder sind jetzt echtes WebP (48 MB → rund 6 MB), Test `game/test/assets.test.ts` prüft Format und Größe. Auch die Kopien im Design-System.
- [x] **A2** Ungenutzte Grafikordner gelöscht.
- [x] **A3** Tote CSS-Regeln entfernt; Bildvergleich alter gegen neuen Stand auf 12 Seiten.
- [x] **A4** Tote Texte entfernt (98 Schlüssel je Sprache).
- [x] **A5** Kommentare mit Verweisen auf gelöschte PHP-Dateien bereinigt. „Wie in PHP“-Begründungen im Kern bleiben, sie erklären das Verhalten.
- [x] **A6** Überholte Dokumente gelöscht (Git-Historie), Verweise angepasst.
- [x] **A7** `design-system/uploads/` gelöscht. `styles.css` und `tokens/` baut die App ein, `_ds_bundle.js` brauchen die Vorschauseiten.
- [x] **A8** README berichtigt.
- [x] **A9** Überflüssige Exporte entfernt.
- [x] **A10** Wurzel-`package.json` und Prettier-Dateien entfernt.
- [x] **A11** Lokale gemergte Branches gelöscht; auf GitHub waren sie schon weg.
- [x] **A13** PHP-Reste und `.env`-Dateien gelöscht (nichts zu übernehmen: nur drei Entwickler-Schalter, alle aus). `bin/` enthielt nur Composer-Startdateien.
- [x] **A14** Alte Läufe und PHP-Ablage in `storage/` gelöscht; die Messungen vom 2026-12-22 bleiben.
- [x] **A15** Sichern und Laden in den Einstellungen; Szenario-Spielstände mit `npm run scenario` (`game/README.md`).
- [x] **A17** Skizzen bleiben (Owner).
- [x] **A16** `bot --compare` entfernt, `game/README.md` berichtigt.

### Offen

- [x] **A12 Arbeitskopien und Stashes:** `../nouron-assets`, `../nouron-config`, zwei „Teleport“-Stashes: alles gelöscht (Owner 2026-12-23). Der Godot-Zweig wird nicht weiterverfolgt (Test); seine uncommitteten Änderungen standen schon in `dev/godot-port`.
- [x] **A18 Zwei Gebäude zeigen dasselbe Bild:** Die Leitstelle (`security-hub.webp`) hat ein eigenes. `depot.webp` gehört zu keinem Gebäude mehr (Depot im Juni entfernt).
- **Nicht anfassen:** `public/img/_*` (Rohbilder, nirgends sonst gesichert), `.antigravity-plugin/`.

### PHP-Werkzeuge: migrieren? (Owner 2026-12-22, geprüft; Stand im Tag `letzter-php-stand`)

| Werkzeug (PHP) | Heute | Empfehlung |
|---|---|---|
| `game:playtest`, `phase1-budget`, `ap-idle`, `bot-tests` | `npm run bot` / `budget` / `idle`, Vitest | erledigt |
| `game:playtest-compare` (Eröffnungen paarweise, Kriterien K1–K23) | fehlt; nur Siegzählung `tools/playtest-wins.py` | nach Bedarf, wenn die drei Eröffnungen wieder verglichen werden |
| `colony:seed-demo`, `game:reset-player` (Szenarien Phase 2, kurz vor dem Scheitern …) | `npm run scenario` | erledigt |
| `game:snapshot` (Spielstand sichern und zurückholen) | Sichern und Laden in den Einstellungen | erledigt |
| `game:validate-colony` | fehlt | prüfen im Code-Audit (Prüfung beim Laden des Spielstands) |
| `tools/playtest-dashboard.php` (Läufe grafisch) | fehlt | nach Bedarf |
| `tools/dev-panel.php` (Cantina-Plätze, Ressourcen, Techtree verschieben) | fehlt | nicht migrieren, außer die Werkzeuge für Cantina-Plätze oder Techtree werden vermisst |
| `tools/economy-model.php` (Regolith-Modell) | fehlt | nicht migrieren; der Bot misst statt zu rechnen |
| `game:tick-dry-run`, `game:sync-config`, `db:reset`, `user:reset-password`, `tools/port/*` | entfällt (keine Datenbank, keine Konten, keine Aufzeichnungen) | nichts |

## 2. Code-Audit (2026-12-22)

Angenommene Last: ein Spieler, ein Browser, möglicherweise mehrere Tabs.

### Muss behoben werden

- [x] **C1 Zwei offene Tabs überschrieben sich gegenseitig.** Behoben: vor jedem Aufruf wird der Stand neu gelesen, Lesen und Schreiben laufen unter einer Sperre über alle Tabs (Web Locks). Die Sperre braucht `https` oder `localhost`. Ein zweiter Tab zeigt bis zur nächsten Aktion noch die alten Werte.
- [x] **C2 Ein unlesbarer Spielstand sperrte das Spiel.** Behoben: eigene Seite mit „Spielstand sichern“, „Spielstand laden“ und „Neu beginnen“.

### Sollte behoben werden

- [x] **C3 Falsche Fehlermeldung beim Nexus-Import:** jeder Fehler außer „zu wenig Credits“ zeigt „Uplink benötigt“, auch eine ungültige Menge (`commandCenter.ts`, `importError`).
- [x] **C4 Deutsche Texte stehen fest im Code** und erscheinen auch auf Englisch: Kenntnis-Effekte, „Benötigt … Stufe“ im Techtree, mehrere Protokollzeilen, „Pfad-Berater“, „Kauf erfolgreich.“ (`api/techtree.ts`, `log.ts`, `colony.ts`, `advisors.ts`, `cantina.ts`).
- [x] **C5 Vier Fehlercodes ohne Text** (`invalid_tier`, `unknown_resource`, `invalid_ap` bei Kenntnis und Training, `mission_not_ported`); nur durch ungültige Eingaben erreichbar.
- [x] **C6 Config-Werte ohne Wirkung:** `run.score_weights` (die Formel steht fest im Code), `hangar.nexus_credit_trust_penalty` (doppelt zu `trust.events.nexus_credit`), `trust.events.treaty_signed` (wird nie ausgelöst), dazu `tick`, `dev_mode`, `bypass`, `testcase`, `allow_multiple`. Wer daran dreht, ändert nichts.
- [x] **C7 Die Sitzplätze der Cantina** (`cantinaSeats.ts`) haben seit dem Wegfall der PHP-Tests keinen Test.
- [x] **C8 Das Frontend hat keine Tests.** Cantina-Plätze und Klick-Bündelung haben jetzt Tests (aus `game/test`). Hexfeld und Karussell bleiben ohne Test (Browser-Code, bräuchten eine eigene Testumgebung).

### Kann warten

- [x] **C9 Ein wartendes Schiff überspringt die Lieferzeit** (`rules/hangar.ts`, `assignShip`). Nachgestellt: Schiff ohne freie Bucht, Hangar ausgebaut, zugewiesen, sofort angedockt. Erreichbar über das Schmuggler-Geschenk bei vollen Buchten.
- [x] **C10 „Händler besucht“ läuft an den Spielregeln vorbei** (`api/cantina.ts` setzt `visited` direkt, die Aktion `openMerchant` bleibt ungenutzt). Heute folgenlos; die Aktionsliste ist dadurch unvollständig.
- [x] **C11 Toter Code für einen zweiten Harvester** (Koloniekarte schickt `instance_id`, die niemand liest; es gibt immer nur einen).
- [x] **C12 `api/cantina.ts`** (890 Zeilen) mischt Ansichten und Befehle mehrerer Figuren.

- [x] **Q1 Kreditschiff während der Rückzahlung:** so entschieden (Spec 2026-11-29). Der Hinweis beim Kauf nennt jetzt die Fälligkeit mit der nächsten Rate.

Notiz: Protokoll und Aktionsliste wachsen unbegrenzt (Sol 95: 192 KB), bei 100 Sol unkritisch.

Gelesen: Spielregeln (bis auf `codex.ts`, `ledger.ts`, `map.ts`, `encounters`-nahe Ansichten nur teilweise), Befehlsseite der API, Speichern/Laden, zentrale Frontend-Helfer und Aktionen der Kolonie.
Nicht gelesen: die Ansichts-Hälften der API (ob angezeigte Zahlen den wirkenden entsprechen), der größte Teil der Svelte-Seiten, Hexfeld- und Techtree-Zeichner, Bot.

### Teil 2: angezeigte gegen wirkende Zahlen (2026-12-22)

- [x] **C13 Die Vertrauens-Vorschau für den nächsten Sol ist falsch** (`api/shell.ts`, `trustView`). Nachgestellt: nach der großen Kolonisten-Zulage sagt die Vorschau 52, tatsächlich sind es 55. Sie rechnet mit dem laufenden statt dem nächsten Sol; laut Code gilt das auch für abklingende Ereignisse.
- [x] **C14 Regolith-Vorschau nach einem Harvester-Ausfall um einen Sol daneben** (`api/shell.ts`): am letzten Ausfall-Sol zeigt sie 0, der nächste Sol fördert wieder (aus dem Code, nicht nachgestellt).
- [x] **C15 Der Sol-Bericht verschweigt neue Nexus-Schuld.** Reichen die Credits nicht für den Unterhalt, steht dort der volle Abzug; dass der Rest zur Schuld wird, fehlt (aus dem Code).

- [x] **Q2 Versetzen des Harvesters:** Entscheidung: keine Förderpause, wie das Spiel es bisher macht. GDD und Vorschau angeglichen.

Nicht gelesen: Teile von `api/actions.ts`, `log.ts` und `nexusDb.ts`, die meisten Svelte-Seiten (kommen im Oberflächen-Audit), Zeichner, Bot.

Beim Beheben von C4 gefunden (2026-12-22):

- [x] **C16 Händler-Waren hatten keinen Namen:** die Cantina zeigte nur den Preis-Knopf. Die Namen stehen jetzt in den Sprachdateien.
- [x] **C17 Figurenrollen auf Englisch:** Fehlbefund, die Bildschirme übersetzen sie. Nur wo die Rolle einen fehlenden Namen ersetzt, blieb sie englisch; behoben.
- [x] **C18 Die `label`-Werte der Händler-Waren in `config/game.ts`** liest niemand mehr (zu C6).

## 3. Oberflächen-Audit (2026-12-22)

Geprüft: alle Seiten mit frischem und spätem Spielstand auf 320, 390 und 1280 px, deutsch und englisch, dazu Hinweise, Gebäude-Sheet, „Sol beenden?“-Abfrage und Tastaturreihenfolge.

- [x] **U1 Das Banner „Alle Kolonisten sind beschäftigt“ verschwindet nie.** Nachgestellt: 88 von 90 beschäftigt, 2 frei, Banner steht trotzdem. Der Merker wird nur gesetzt, nie gelöscht (`rules/tick.ts`). Als Info-Karte statt Banner zeigen.
- [x] **U2 Karte per Tastatur:** wird nicht gebraucht (Owner 2026-12-22).
- [x] **U3 Die „Sol beenden?“-Abfrage ist kein echter Dialog:** ohne Dialog-Rolle, ohne Fokuswechsel, ohne Escape (`SolButton.svelte`).
- [x] **U4 Kommandozentrale läuft bei 320 px um 57 px über:** Zielzähler und dritter Rohstoff-Chip sind abgeschnitten.
- [x] **U5 Graue Schrift ist zu blass** (Kontrast 2,1 bis 2,6 statt 4,5): Zielzähler, „Zustand“ im Hangar, Sol-Trenner im Protokoll, leere Zustände, Seitenpanel-Text am Desktop.
- [x] **U6 Protokoll zeigt jeden AP-Klick als eigene Zeile** (im späten Spiel über 200 Einträge). Gleiche Einträge eines Sols zusammenfassen.
- [x] **U7 Gesperrte Cantina und gesperrter Hangar** (nur per Adresse erreichbar) zeigen nackten Text ohne Rand; die Cantina-Infokarte hat statt Bild ein großes „i“.
- [x] **U8 Berater-Karten zeigen den Platzhalter „Name folgt“.**
- [x] **U9 Techtree zeigt auch auf Englisch „Stufe“** (Frontend, gehört zu C4).
- [x] **U10 Techtree-Zeichenfläche hat keinen sichtbaren Fokusrahmen.**

Nicht geprüft: Sol-Bericht, Zielbildschirm, Ergebnis-Seite, Hangar-Dialoge, Screenreader, echtes Gerät.

## UI-Review zum Umbau „zentrale Spalte“ (2026-12-23)

Behoben: Beraterkarte im Techtree kam mitten ins Bild, Karte blieb beim Tipp auf die eigene Navigationskachel hängen, Karussell verrutschte beim Tabben, „Bau abgeschlossen“ war kein Toast, Limit-Text überlappte den AP-Chip.

Danach umgesetzt (2026-12-23):

- [x] Knöpfe am Handy immer sichtbar: Aktionen im Techtree und in der Cantina unten anheften wie in der Kolonie.
- [x] Fehlende Kommandozentrale-Stufe als Text über dem Ausbau-Knopf statt im Tooltip.
- [x] „Nicht bezahlbar“ schon am Knopf zeigen: Kolonisten-Zulage, Nexus-Import, Schiffsanforderung.
- [x] Missionsauswahl und gesperrte Schiffe: Grund voll lesbar, Kosten im Knopf, gemeinsame graue Optik.
- [x] Knöpfe und Links unter 44 px vergrößern (Dialoge, Rückbau, „Terrain & Standort“, Verhandeln, Karussellpfeile).
- [x] Techtree-Links: feste Blauwerte (Kontrast 3,3:1) durch Nebenknopf ersetzen; Bildmaße der Karte in `EntityCard` festlegen.
- [x] Beraterkarte im Techtree etwas zu hoch; Rückbau-Knopf wird von der Knopfleiste angeschnitten.
- [x] Hinweisleiste: alter Text beim Wechsel kurz dreizeilig über der Kopfzeile.
- [x] Politur: Wischen über die Tab-Reihe, Titel der Feldkarten, Layout „Schiff anfordern“, Vorlesenamen in der Cantina, doppelte Regeln in `advisors.css`.
- [x] Owner-Entscheidungen: Variante C2: Zustand als Balken neben der Stufe, Rückbau direkt dahinter, Reparieren über Ausbauen; Terrain später als eigene Karte; Schließkreuze weg; Farbbalken wird zum Kästchen vor dem Titel.

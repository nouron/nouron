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

- [ ] **A12 Arbeitskopien und Stashes:** `../nouron-assets`, `../nouron-config`, zwei „Teleport“-Stashes. **Owner entscheidet.** Der Godot-Zweig wird nicht weiterverfolgt (Test); seine uncommitteten Änderungen standen schon in `dev/godot-port`.
- [ ] **A18 Zwei Gebäude zeigen dasselbe Bild:** `depot.webp` und `security-hub.webp` sind identisch (schon vor der Umwandlung).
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

- [ ] **C1 Zwei offene Tabs überschreiben sich gegenseitig** (`game/src/api/index.ts`). Jeder Tab hält den Spielstand im Speicher. Nachgestellt: Tab A beendet einen Sol, Tab B ändert danach den Namen, der Sol ist weg. Fix: vor jedem Aufruf neu laden und Schreiben mit `navigator.locks` sperren (Laden kostet rund 5 ms).
- [ ] **C2 Ein unlesbarer Spielstand sperrt das Spiel.** Lobby und Kolonie zeigen den rohen Prüffehler, die Einstellungen bleiben leer; auch „Spielstand laden“ hilft nicht. Kann nach einer Änderung am Spielstandformat im eigenen Browser passieren, dann helfen nur die Entwicklerwerkzeuge. Fix: Fehlerseite mit „Stand sichern“, „Datei laden“, „neu beginnen“. Priorität entscheidet der Owner.

### Sollte behoben werden

- [ ] **C3 Falsche Fehlermeldung beim Nexus-Import:** jeder Fehler außer „zu wenig Credits“ zeigt „Uplink benötigt“, auch eine ungültige Menge (`commandCenter.ts`, `importError`).
- [ ] **C4 Deutsche Meldung im Code:** „Kauf erfolgreich.“ (`api/cantina.ts`) erscheint auch auf Englisch.
- [ ] **C5 Vier Fehlercodes ohne Text** (`invalid_tier`, `unknown_resource`, `invalid_ap` bei Kenntnis und Training, `mission_not_ported`); nur durch ungültige Eingaben erreichbar.
- [ ] **C6 Config-Werte ohne Wirkung:** `run.score_weights` (die Formel steht fest im Code), `hangar.nexus_credit_trust_penalty` (doppelt zu `trust.events.nexus_credit`), `trust.events.treaty_signed` (wird nie ausgelöst), dazu `tick`, `dev_mode`, `bypass`, `testcase`, `allow_multiple`. Wer daran dreht, ändert nichts.
- [ ] **C7 Die Sitzplätze der Cantina** (`cantinaSeats.ts`) haben seit dem Wegfall der PHP-Tests keinen Test.
- [ ] **C8 Das Frontend hat keine Tests**, nur Typprüfung; Hexfeld und Karussell sind reine Logik und testbar.

### Kann warten

- [ ] **C9 Ein wartendes Schiff überspringt die Lieferzeit** (`rules/hangar.ts`, `assignShip`). Nachgestellt: Schiff ohne freie Bucht, Hangar ausgebaut, zugewiesen, sofort angedockt. Erreichbar über das Schmuggler-Geschenk bei vollen Buchten.
- [ ] **C10 „Händler besucht“ läuft an den Spielregeln vorbei** (`api/cantina.ts` setzt `visited` direkt, die Aktion `openMerchant` bleibt ungenutzt). Heute folgenlos; die Aktionsliste ist dadurch unvollständig.
- [ ] **C11 Toter Code für einen zweiten Harvester** (Koloniekarte schickt `instance_id`, die niemand liest; es gibt immer nur einen).
- [ ] **C12 `api/cantina.ts`** (890 Zeilen) mischt Ansichten und Befehle mehrerer Figuren.

Frage an den Owner: **Q1** Ein auf Nexus-Kredit gekauftes Schiff wird bei laufender Rückzahlungsaufgabe mit der nächsten Rate komplett fällig. So gewollt?

Notiz: Protokoll und Aktionsliste wachsen unbegrenzt (Sol 95: 192 KB), bei 100 Sol unkritisch.

Gelesen: Spielregeln (bis auf `codex.ts`, `ledger.ts`, `map.ts`, `encounters`-nahe Ansichten nur teilweise), Befehlsseite der API, Speichern/Laden, zentrale Frontend-Helfer und Aktionen der Kolonie.
Nicht gelesen: die Ansichts-Hälften der API (ob angezeigte Zahlen den wirkenden entsprechen), der größte Teil der Svelte-Seiten, Hexfeld- und Techtree-Zeichner, Bot.

## 3. Oberflächen-Audit

Noch offen. Beim Aufräumen aufgefallen:

- Viele Stilregeln setzen noch PicoCSS zurück, das es nicht mehr gibt.
- Die Höhe der Techtree-Fläche hängt vom Zeitpunkt der Messung ab (einmal 7 px Abweichung).

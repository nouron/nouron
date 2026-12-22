# Audit-TODO (begonnen 2026-12-22)

Befunde aus Aufräum-Prüfung, Code-Audit und Oberflächen-Audit. Nummern bleiben stabil; erledigt = abhaken.

## 1. Aufräumen (geprüft 2026-12-22)

### Erledigt am 2026-12-22 (Branch `chore/cleanup-audit`)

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
- [x] **A16** `bot --compare` entfernt, `game/README.md` berichtigt.

### Offen

- [ ] **A12 Arbeitskopien und Stashes:** `../nouron-assets`, `../nouron-config`, `../nouron-godot`, `/mnt/c/dev/nouron-godot` (38 uncommittete Änderungen), zwei „Teleport“-Stashes, Godot-Zweig. **Owner entscheidet.**
- [ ] **A15 Szenario-Spielstände und Sichern/Zurückholen** neu bauen. **Owner entscheidet.**
- [ ] **A18 Zwei Gebäude zeigen dasselbe Bild:** `depot.webp` und `security-hub.webp` sind identisch (schon vor der Umwandlung).
- [ ] **A17 Drei Excalidraw-Skizzen** in `docs/` ohne Verweis: behalten oder löschen? **Owner entscheidet.**
- **Nicht anfassen:** `public/img/_*` (Rohbilder, nirgends sonst gesichert), `.antigravity-plugin/`.

### PHP-Werkzeuge: migrieren? (Owner 2026-12-22, geprüft; Stand im Tag `letzter-php-stand`)

| Werkzeug (PHP) | Heute | Empfehlung |
|---|---|---|
| `game:playtest`, `phase1-budget`, `ap-idle`, `bot-tests` | `npm run bot` / `budget` / `idle`, Vitest | erledigt |
| `game:playtest-compare` (Eröffnungen paarweise, Kriterien K1–K23) | fehlt; nur Siegzählung `tools/playtest-wins.py` | nach Bedarf, wenn die drei Eröffnungen wieder verglichen werden |
| `colony:seed-demo`, `game:reset-player` (Szenarien Phase 2, kurz vor dem Scheitern …) | fehlt; Browser-Checks nutzen handgebaute Spielstände außerhalb des Repos | **migrieren**: Szenario-Spielstände als Skript |
| `game:snapshot` (Spielstand sichern und zurückholen) | fehlt | **migrieren**, zusammen mit den Szenarien (Export/Import) |
| `game:validate-colony` | fehlt | prüfen im Code-Audit (Prüfung beim Laden des Spielstands) |
| `tools/playtest-dashboard.php` (Läufe grafisch) | fehlt | nach Bedarf |
| `tools/dev-panel.php` (Cantina-Plätze, Ressourcen, Techtree verschieben) | fehlt | nicht migrieren, außer die Werkzeuge für Cantina-Plätze oder Techtree werden vermisst |
| `tools/economy-model.php` (Regolith-Modell) | fehlt | nicht migrieren; der Bot misst statt zu rechnen |
| `game:tick-dry-run`, `game:sync-config`, `db:reset`, `user:reset-password`, `tools/port/*` | entfällt (keine Datenbank, keine Konten, keine Aufzeichnungen) | nichts |

## 2. Code-Audit

Noch offen. Beim Aufräumen aufgefallen:

- Die Sitzplätze der Cantina (`cantinaSeats.ts`) haben seit dem Wegfall der PHP-Tests keinen Test.
- `game.tick` in der Config (Server-Uhrzeit, Berechnungsfenster) wird offenbar nirgends gelesen.

## 3. Oberflächen-Audit

Noch offen. Beim Aufräumen aufgefallen:

- Viele Stilregeln setzen noch PicoCSS zurück, das es nicht mehr gibt.
- Die Höhe der Techtree-Fläche hängt vom Zeitpunkt der Messung ab (einmal 7 px Abweichung).

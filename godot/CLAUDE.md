# CLAUDE.md — Godot-Port (nur für `godot/`)

Offline-Mobile-Port von Nouron (Android zuerst) in Godot 4.4 / GDScript. Laravel + SvelteKit im Rest des Repos bleiben unberührt und sind die **Referenz**: Spielregeln werden 1:1 übernommen, nicht neu erfunden. Branch zum Wegwerfen: `dev/godot-port`.

## Befehle (aus dem Repo-Root)

```bash
php godot/tools/export_config.php                          # config/*.php + lang/de -> godot/data/*.json (nach jeder Config-Änderung)
godot --headless --path godot --import                     # einmalig/nach neuen class_name: Klassen-Cache
godot --headless --path godot -s res://tests/run_tests.gd  # alle Tests, Exit-Code 1 bei Fehlern
godot --path godot -e                                      # Editor
xvfb-run -a godot --path godot --rendering-method gl_compatibility --resolution 450x800 \
  -s res://tools/screenshot.gd -- out.png [q,r] [sheet] [move] [sol] [ld:building,instance]   # Screenshot zum Ansehen
```

## Regeln

- **TDD** (wie im Root-CLAUDE.md): erst Test in `godot/tests/test_*.gd`, rot sehen, dann implementieren. Eigener Mini-Runner, kein GUT.
- **Spielwerte nie hartcodieren:** sie kommen aus `data/*.json` (`NConfig.game("pfad")`, `NConfig.building(id)`). Texte aus `lang/de` über `NConfig.text("colony.build")`. `data/*.json` nie von Hand ändern.
- **Logik ohne UI:** `scripts/core/` (NConfig, NBuildingCost, NMapGen, NColony, NSolTick) kennt keine Nodes. Aktionen geben `""` bei Erfolg, sonst den Blocker-Schlüssel (wie die Fehlercodes in Laravel; Text über `colony.error_<blocker>`).
- Neue Logik portieren heißt: die PHP-Quelle lesen (Services, `GameTick`, `ColonyController`) und Abweichungen im `godot/README.md` unter „Annahmen“ eintragen.
- UI in `scripts/ui/` im Code gebaut, Farben aus `NTheme` (Design-Tokens in `docs/design-system/tokens`). Grafiken in `assets/img/` sind Kopien aus `public/img/` (WebP).
- Tests dürfen nie den echten Spielstand berühren (`save_path` im Smoke-Test überschreiben).
- Nach Änderungen: CHANGELOG-Zeile (Tagesblock), `godot/README.md` Stand-Tabelle aktuell halten. Kein Commit auf `master`.

## Stand und nächste Schritte

Portiert: Kosten, Hexkarte + Koloniezone + Erkunden, Bauen auf Kacheln, Harvester verlegen, AP-Investition mit Deckel, Reparatur, Rückbau, Versorgung/Kolonisten, Sol-Ende (Verfall, Produktion, Nahrung), Speichern, Kolonie-Screen.
Offen, in dieser Reihenfolge: Trust (Hunger, Gebäudezustand, AP-Wirkung) → Techtree/Kenntnisse → Begegnungen/Stürme → Berater/Cantina/Händler → Run-Ziele und -Ende → Android-Export.

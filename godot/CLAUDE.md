# CLAUDE.md — Godot-Port (nur für `godot/`)

Offline-Mobile-Port von Nouron (Android zuerst) in Godot 4.7 / GDScript. Laravel + SvelteKit im Rest des Repos bleiben unberührt und sind die **Referenz**: Spielregeln werden 1:1 übernommen, nicht neu erfunden. Branch zum Wegwerfen: `dev/godot-port`.

## Befehle (aus dem Repo-Root)

```bash
php godot/tools/export_config.php                          # config/*.php + lang/de -> godot/data/*.json (nach jeder Config-Änderung)
godot --headless --path godot --import                     # einmalig/nach neuen class_name: Klassen-Cache
godot --headless --path godot -s res://tests/run_tests.gd  # alle Tests, Exit-Code 1 bei Fehlern
godot --path godot -e                                      # Editor
xvfb-run -a godot --path godot --rendering-method gl_compatibility --resolution 450x800 \
  -s res://tools/screenshot.gd -- out.png [q,r] [sheet] [move] [sol] [ld:building,instance] [tt] [tt:id] [storm] [adv] [cant] [run] [hang]   # Screenshot zum Ansehen (xvfb-run braucht --audio-driver Dummy, sonst hängt das Beenden)
```

## Android-Emulator (WSL2 + Windows-Emulator)

Einmalig eingerichtet: JDK 17 in `~/android/jdk-*`, Linux-SDK in `~/android/sdk`, Debug-Keystore `~/.android/debug.keystore`, Pfade in `~/.config/godot/editor_settings-4.7.tres`, Export-Templates in `~/.local/share/godot/export_templates/4.7.2.stable`. Emulator und `adb.exe` kommen aus dem Windows-SDK (Android Studio, AVD `Medium_Phone_API_37.0`).

```bash
W=/mnt/c/Users/mario/AppData/Local/Android/Sdk
$W/emulator/emulator.exe -avd Medium_Phone_API_37.0 &       # starten, ~1 Min bis Boot
godot --headless --path godot --export-debug Android          # -> godot/build/android/nouron.apk
cp godot/build/android/nouron.apk /mnt/c/Users/mario/nouron.apk
$W/platform-tools/adb.exe install -r 'C:\Users\mario\nouron.apk'
$W/platform-tools/adb.exe shell monkey -p org.nouron.game -c android.intent.category.LAUNCHER 1
$W/platform-tools/adb.exe exec-out screencap -p > shot.png    # Screenshot
```

Web-Export (nur Größenmessung, keine Prio): `--export-release Web` -> `godot/build/web/`.
Fallen: Android liest `renderer/rendering_method.mobile` (ohne diesen Schlüssel läuft Vulkan trotz `gl_compatibility`); ETC2/ASTC-Import muss an sein; `stretch/aspect="expand"` verhindert schwarze Balken. Safe-Areas: `NSafeArea` (`scripts/ui/safe_area.gd`), nur am echten Gerät mit Notch prüfbar; der Emulator hat keinen.

## Regeln

- **TDD** (wie im Root-CLAUDE.md): erst Test in `godot/tests/test_*.gd`, rot sehen, dann implementieren. Eigener Mini-Runner, kein GUT.
- **Spielwerte nie hartcodieren:** sie kommen aus `data/*.json` (`NConfig.game("pfad")`, `NConfig.building(id)`). Texte aus `lang/de` über `NConfig.text("colony.build")`. `data/*.json` nie von Hand ändern.
- **Logik ohne UI:** `scripts/core/` (NConfig, NBuildingCost, NMapGen, NColony, NSolTick) kennt keine Nodes. Aktionen geben `""` bei Erfolg, sonst den Blocker-Schlüssel (wie die Fehlercodes in Laravel; Text über `colony.error_<blocker>`).
- Neue Logik portieren heißt: die PHP-Quelle lesen (Services, `GameTick`, `ColonyController`) und Abweichungen im `godot/README.md` unter „Annahmen“ eintragen.
- UI in `scripts/ui/` im Code gebaut, Farben aus `NTheme` (Design-Tokens in `docs/design-system/tokens`). Grafiken in `assets/img/` sind Kopien aus `public/img/` (WebP).
- Tests dürfen nie den echten Spielstand berühren (`save_path` im Smoke-Test überschreiben).
- Nach Änderungen: CHANGELOG-Zeile (Tagesblock), `godot/README.md` Stand-Tabelle aktuell halten. Kein Commit auf `master`.

## Stand und nächste Schritte

Portiert: Kosten, Hexkarte + Koloniezone + Erkunden, Bauen auf Kacheln, Harvester verlegen, AP-Investition mit Deckel, Reparatur, Rückbau, Versorgung/Kolonisten, Sol-Ende (Verfall, Produktion, Nahrung), Vertrauen (`NTrust`: Gebäude, Ereignisse, Hunger, Stufen-AP), Speichern, Kolonie-Screen.
Kenntnisse: Kern portiert (`NKnowledge`: Invest, Deckel, Gates, Aufstieg). Offen, in dieser Reihenfolge: Techtree/Kenntnisse Teilschritte (3 Rabatte, 4 Trust-Anteil, 5 Sol-Effekte sind erledigt) 6 Techtree-Screen für Kenntnisse ist erledigt (`NTechtreeSheet`, Knoten-Look `NNodeCard`) → Begegnungen/Stürme (erledigt: Sturmfront, Instabilität, Krankheitswelle) → Berater/Cantina/Händler (Plan `docs/plan-berater-cantina-haendler.md`; Block 0 Credits, 1 Berater, 2 Cantina-Gäste, 4 Händler erledigt, 3a–3c und Geschichten erledigt; Barkeeper wartet auf Beziehungen/Pfadtiefe → Run-Ziele und -Ende erledigt (Plan `docs/plan-run-ziele.md`); Nexus-Import erledigt (`NNexusImport`); Hangar erledigt (ohne Bergungsflug/Ruinen), Schmuggler und Nav-Rabatt sind nachgezogen; Funde/Bergungsflug erledigt; Beziehungen, Barkeeper, Kodex, Datenarchiv erledigt; Drill-Puffer, Berater-Sperre erledigt; Run-Ziel Stammrunde erledigt; offen: Android-Prüfung) → Techtree-Graph erledigt (`NTechGraph`) → Android-Export.

Design des Originals (SvelteKit) als Vorlage: `godot/docs/original-ui/README.md`. Live ansehen mit `tools/uicheck/uicheck start fresh` + Vite (Port 5173) + Playwright; dafür braucht der Worktree eine `.env` (Kopie aus dem Haupt-Checkout) und einen `frontend/node_modules`-Symlink dorthin.

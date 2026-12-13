# Abgleich Godot-Port ↔ Original (Stand 2026-12-13)

Quelle: Textschlüssel (`t()` im Frontend gegen `NConfig.text`), `config('game.*')` gegen `NConfig.game`, API-Routen und Fehlercodes der Controller. Der erste Durchgang meldete „Regeln vollständig“ — falsch: erst der Vergleich der Fehlercodes fand drei fehlende Sperren (Gebäudestufe braucht Kommandozentrale gleicher Stufe, Ausbau braucht freie Kolonisten, Händler-Verkauf schützt die Nahrungsreserve), seit 2026-12-13 portiert. Offen ist vor allem Oberfläche. Reihenfolge = Abarbeitung.

| # | Lücke | Original | Größe | Stand |
|---|---|---|---|---|
| 1 | AP-Knopf mit Segmentbalken, Sol-Limit-Marke, gesperrter Zustand (Ausbauen, Kenntnis, Hangar-Training); Knöpfe ohne genug AP/Regolith sehen gesperrt aus und nennen den Grund | `ApUpgradeButton`, `ap-bar.js`, `colony.reason_*` | M | fertig |
| 2 | Ressourcen-Details beim Antippen (Credits, Kolonisten, Regolith/Organika-Bilanz je Sol, Vertrauen mit Stufenleiter, AP-Herkunft, Sol) und Warnmarke an der Leiste | `ResourceBar`, `ResourceRail` | L | fertig (ohne Warnmarke an der eingeklappten Leiste) |
| 3 | Kachel-Infos: Gelände-Chips und Koordinaten, Harvester-Vorrat in Solen, nächste Zonenerweiterung, Fund-Meldung beim Erkunden | `TileTerrain`, Kolonie-Seite | M | fertig |
| 4 | Bauen/Ausbauen: Kosten und „bereits bezahlt“, Baustellen-Hinweis, „Stufe erreicht“-Meldung mit Wirkung, Fokus-Hinweis, Belegschaft, Tipps (Harvester verlegen, Kolonisten voll) | Kolonie-Seite, `colony.level_popup`, `onboarding_trigger_*` | M | fertig |
| 5 | Kommandozentrale: Nexus-Lieferung/-Rückzahlung mit Bestätigung, Fortschritt und Warnungen; Folgen bei Nahrungsmangel; Sprung zu Beratern | `command-center` | S | fertig |
| 6 | Hangar: Buchtwechsel, Missionsdialog (Verschleiß, Sperrgründe, Zielwahl), Lieferung/Wartestellung, Trainingsanzeige | `hangar` | M | fertig |
| 7 | Cantina: Barkeeper-Feinheiten, Verhandlungs-Label, Gesprächs-Deckel-Hinweise | `cantina` | S | fertig |
| 8 | Berater: Pfad-Führung, Voraussetzungen, Slot-Zeile | `advisors` | S | fertig (Slot-Zeile auf Wunsch des Owners entfernt) |
| 9 | Techtree: Zoom, Legende, Sprung zur Kachel | `techtree` | S | fertig (Zoom über Gesten, Legende war vorhanden) |
| 10 | Einstellungen: Hinweise aus/an; Lobby: Umbenennen, Run-Liste (Spalten) | `settings`, `lobby` | S | fertig (Umbenennen und Run-Liste waren vorhanden) |

Bewusst nicht portiert (Server-Funktionen): Anmeldung/Registrierung, Passwort/Profil, Feedback-Knopf, Admin, DebugBar, Netzfehler-Texte.

Server-Texte (zweiter Abgleich, `__()` in `app/`): Berater-Einstellung und fehlender Fund im Sol-Bericht, Funk (Scan, Umbenennung, verfallene Bonus-AP), Hangar-Bauhinweis, Handelsquellen in der Cantina — nachgezogen. Sol-Ende: alle Schritte aus `GameTick::handle()` haben ein Gegenstück; Forschungs-Verfall betrifft nur Nicht-Kenntnisse, die es nicht gibt.

Bekannte Reste: Warnmarke an der eingeklappten Ressourcenleiste; Fund-Karte nennt die nötige Hangar-Stufe nicht; Zoom-Knöpfe im Techtree (Gesten vorhanden); Pulsieren des Hinweis-Gebäudes; kleine Animationen. Der Abgleich beruht auf Schlüsseln und Fehlercodes, nicht auf einem Durchspielen beider Versionen nebeneinander — Regeln ohne eigenen Fehlercode oder Text kann er übersehen.

# Plan: Berater, Cantina, Händler (Godot-Port)

Stand 2026-12-06. Nur Planung, kein Code. Regel des Owners: 1:1 aus Laravel/Svelte, nichts Neues. Vorlage: `AdvisorService` (367 Zeilen), `BarService` (1688), `MerchantService` (608), `CantinaPresenceService`, `config/advisors.php`, `config/game.php` → `advisor`, `credits`, `bar`, `merchant`, `bartender`, `run`; Svelte `(game)/advisors` (452 Zeilen), `(game)/cantina` (1385).

## Wo der Port steht
Es gibt **keine Credits**, keine Nexus-Schuld, keine Berater, keinen Spielernamen für Charaktere. Die Gebäude Cantina (`bar`, id 52), Analytik-Labor und Hangar sind in den Daten da (bauen geht schon). AP-Pool = Basis + Vertrauensstufe − Krankheitswelle; Berater-AP und Fach-Deckel fehlen (`ap_cap_per_sol` kennt keinen Bonus).

## Abhängigkeiten (bestimmen die Reihenfolge)
Credits → Berater (Anwerben, Unterhalt, Beförderung) → Cantina (Preise nutzen Händler-Rang, Gutscheine, Kenntnis-Schübe) → Händler (kauft mit Credits, verteilt AP, Vertrauensschub). Hangar/Schiffe/Missionen gibt es noch nicht: Cantina-Ausgänge mit Schiff oder Mission (Schmuggler, Navigationsrabatt, Informationsmakler) bleiben vorerst ohne Wirkung und sind markiert.

## Blöcke
**Block 0 — Credits und Nexus** (klein, Voraussetzung)
- Start 3000 Credits (`run.start_loan`, ist ein Nexus-Darlehen), Zuschuss je Sol (`credits.nexus_subsidy` + Uplink-Relais je Stufe), Kürzel „CR“ in der Ressourcenleiste.
- Nexus-Schuld (`nexus_debt`) als Zahl führen: Fehlbeträge beim Unterhalt wandern dorthin. Wirkung (Niederlage ab 12000, Rückzahlung als Ziel) kommt erst mit Run-Zielen.

**Block 1 — Berater** (4 Typen: Ingenieur, Wissenschaftler, Pilot, Händler)
- Plätze = Stufe der Kommandozentrale (höchstens 4); Wissenschaftler/Pilot/Händler brauchen das Pfad-Gebäude (Labor/Hangar/Cantina) gebaut und platziert. Anwerben kostet Credits (300/400/500/350), Entlassen, Doppelt-Sperre.
- Rang nach aktiven Solen (15 / 45), Beförderung kostet Credits (150 / 250); Unterhalt je Sol 10/25/35 je Rang, Fehlbetrag → Nexus-Schuld.
- Wirkung: +AP im Pool je Rang (1/1/2), Fach-Deckel je Rang (1/2/2): Ingenieur = Bau-Deckel, Wissenschaftler = Kenntnis-Deckel (Port hat den Basis-Deckel schon), Pilot = Training (wirkt erst mit Hangar).
- Screen „Berater“ (Svelte `advisors`), Zugang über die Navigation.

**Block 2 — Cantina: Gäste und Handel**
- Pro Sol 0–2 Gäste (nach Händler-Rang) mit Tauschangeboten (Regolith/Werkstoffe/Organika, Preise aus `bar.base_prices` mit Streuung, Händler-Rabatt), Laufzeit und Höchstzahl nach Cantina-Stufe; Annehmen kostet AP; Verhandeln mit Chance (verdeckt, Deckel 95 %).
- Eigene Zufallsfolge wie bei den Stürmen.
- Cantina-Screen als Liste der Gäste (siehe Entscheidung E3).

**Block 3 — Cantina: Begegnungen**
- Einsatz/Auktion/Auftrag (`encounter`), Anliegen (`concern`, 9 Charaktere), Informations-Begegnungen (Veteran, KI-Forscherin), Geschichten (Prediger, Gründer, Fremder), Barkeeper (Rat alle n Sole). Ausgänge mit Gutscheinen (Gebäude-/Kenntnis-AP-Rabatt), Kenntnis-Schüben, Credits, Vertrauensereignissen. Anteil mit Schiff/Mission bleibt vorerst leer.
- Größter Block; vor dem Start eigener Detailplan mit Aufteilung nach Begegnungsart.

**Block 4 — Reisender Händler**
- Besuch ab Sol 15–20, danach alle 5–8 Sole, 2 Sole Aufenthalt, 3 Artikel (AP-Paket, Vollkartierung, Reparatur-Kit, Vertrauensschub …) für Credits plus Rohstoff-Angebote und Vorschau durch Händler-Rang.
- Braucht Block 0 (Credits), Block 1 (Händler-Rang). Artikel „Schiff“ erst mit Hangar.

## Aufwand grob
Block 0: klein. Block 1: mittel (Logik + Screen). Block 2: mittel. Block 3: groß (mehrere Sitzungen). Block 4: mittel.

## Entscheidungen, die ich von dir brauche
- **E1 Reihenfolge:** 0 → 1 → 4 → 2 → 3 (Händler vor der Cantina, weil klein und früh nützlich) oder 0 → 1 → 2 → 3 → 4 (Original-Reihenfolge der Roadmap)? Vorschlag: 0 → 1 → 2 → 4 → 3 (Begegnungen zuletzt, größter Block).
- **E2 Nexus-Schuld:** Nur führen und anzeigen, Wirkung mit den Run-Zielen. Passt?
- **E3 Cantina-Darstellung:** Das Original zeigt eine Szene mit Figuren an Tresen/Tischen (Charakter-Grafiken in `public/img/characters`). Für den Port zuerst als Liste von Karten (Gast, Angebot, Knopf) und die Szene später, oder gleich die Szene? Vorschlag: Liste zuerst.
- **E4 Ausgänge ohne Hangar/Mission:** Schiffs- und Missions-Ausgänge (Schmuggler, Navigationsrabatt, Informationsmakler) aus den Zufalls-Pools herausnehmen, bis es Hangar gibt, damit nichts ohne Wirkung angeboten wird. Richtig?
- **E5 Pilot:** Anwerben geht erst, wenn ein Hangar steht (so ist es in Laravel); sein Fach-Deckel wirkt erst mit Training. Okay?
- **E6 Navigation:** Berater, Cantina (und später Hangar, Datenarchiv) gehören in die untere Navigation (dort stehen sie schon, grau). Beim Fertigstellen jeweils freischalten. Richtig?
- **E7 Texte/Charaktere:** Namen, Dialoge und Charakterbeschreibungen kommen aus `lang/de` (Export erweitern) und die Bilder aus `public/img/characters` als WebP-Kopien. Passt, auch wenn das Dutzende Dateien sind?


## Block 3 – Cantina-Begegnungen (Feinplan, 2026-12-06)

Reihenfolge in `processBarEncounters`: Begegnung (Einsatz/Auktion/Kontrakt) → Anliegen (nur wenn keine Begegnung feuerte) → Informations-Begegnung (immer eigener Kanal) → Geschichte → Kontrakt-Auszahlung. Zufall wie bei Gästen: eigener Seed, nicht PHP-gleich.

| Schritt | Inhalt | Quelle |
|---|---|---|
| 3a | Begegnung: 1 offene gleichzeitig, Chance je Cantina-Stufe, Typ gleichverteilt (Einsatz 45 %-Wette um Credits, Auktion Organika→Credits, Kontrakt Credits je Sol für 3 Sole), 1 AP, Frist 2 Sole | `generateEncounterForColony`, `acceptEncounter` |
| 3b | Anliegen: 9 Figuren (Gewichte, Cooldown, Erfolgschance, AP je Figur), Ausgänge je Figur. Schiffs-/Missions-Ausgänge (Schmuggler, Nav-Rabatt) bleiben draußen, bis der Hangar existiert | `generateConcernForColony`, `resolveConcern` |
| 3c | Informations-Begegnung (Deva/Lenn, Vier-Ausgänge-Pool) | `generateInformationEncounterForColony` |
| 3d | Geschichten-Begegnungen (nur Text) und Barkeeper Tomas (AP-Rat, Beziehungsstufe) | `pickStoryEncounter`, `talkToBartender` |

Nicht übernommen: Charakter-Kodex/Pfadtiefe (Datenarchiv kommt später), Figuren-Szene (E2: erst Kartenliste).

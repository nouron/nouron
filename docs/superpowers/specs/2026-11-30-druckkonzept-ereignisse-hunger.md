# Druckkonzept: Ereignisse mit Vorwarnung und Hungerfolgen (Entwurf)

Stand 2026-11-30. Entwurf des game-designers. Umgesetzt ist nur Teil A (siehe A.6); Teil B und C nicht. Kennzeichnung: **[g]** gemessen, **[n]** gerechnet, **[A]** Annahme. Bezug: ROADMAP T61, T59 / T59a; Spec `2026-11-24-ziele-und-spaetspiel-bewertung.md` §3.2; Spec `2026-11-14-vertrauen-skala.md`.

## 0. Rahmen (Owner 2026-11-30)

- Keine zusätzlichen Nexus-Abgaben, die Frist bleibt bei 100 Solen, keine Konzessionsstufen über Runs (höchstens später als Verfeinerung).
- Ereignisse mit Vorwarnung: ja.
- Wachsender Hunger: ja, aber nur automatisch aus wachsender Kolonie und knappen Ressourcen, keine Eskalation nach Sol.
- Sinkender Nexus-Zuschuss ohne neue Abgabe: später denkbar.

Ausgangslage [g] (M14 Anfänger, M15 übrige): Siege 15 / 44 / 44 von 48 (Anfänger / 3.–4. Run / gezielt).

## Teil A: Hungerfolgen

### A.1 Befund

[g] (Messung Hauptagent, M14/M15, je 48 Runs):

| | Anfänger | 3.–4. Run | gezielt |
|---|---|---|---|
| Hungersole Sol 41–70 | 6,5 % | 0 % | 0,3 % |
| Hungersole Sol 71–100 | 47,5 % | 17 % | 24,4 % |
| Runs mit mindestens einem Hungersol | 33 | 22 | 27 |

Längste Serie 37 Sole; niedrigstes Vertrauen in allen Runs 49, Median spät rund 60.

Geprüft in Config und Code:
- Die Ursache entsteht schon aus der Kolonie: Es gibt **einen** Agrardom bis Stufe 3 (Ertrag 16 + 20 + 30, mit Agronomie rund 73), aber jeder Arbeitsplatz bringt Bedarf. Über dieser Grenze ist Hunger nur durch Handel oder weniger Wachstum vermeidbar [n].
- Die Folge fehlt: Der Malus ist gedeckelt (`game.food.hunger_cap` 4), ein Fehlbedarf von 1 zählt wie einer von 50. Dazu entfällt „satt“ (+1). Aus „Zufrieden“ wird höchstens „Stabil“ [n].
- Der Seuchen-Zweig hängt schon an drei Hungersolen (5 % je Sol); wie oft er auslöst, ist nicht ausgezählt.

### A.2 Vorschlag: Folge nach Fehlbedarf

Malus je Hungersol = mindestens der Grundmalus, sonst Anteil der Unversorgten (`Fehlmenge / Bedarf`) mal Stärke, gerundet [A]. Er ersetzt die Zählung nach Seriendauer. Er wächst nur, wenn die Kolonie ihrer Versorgung davonwächst, und verschwindet mit dem ersten satten Sol.

- **Hebel:** neuer Schlüssel `game.food.hunger_share_malus`, Startwert 30 [A] (ein Viertel unversorgt: −8; die Hälfte: −15). `hunger_step` und `hunger_cap` entfallen. Braucht Code (`TrustService::hungerPenalty`, Fehlmenge im Sol speichern).
- **Kleine Alternative (nur Config):** `hunger_cap` 4 → 16 [A]. Das ist die Variante H1 aus T59a in milder Form: Sie eskaliert mit der Dauer, nicht mit der Größe des Mangels. Vom tiefsten Messwert aus ergäbe sich höchstens 37, also erstmals „Unruhig“ (Obergrenze [n]).
- **Keine Produktionswirkung** (GDD §14, T59): keine Spirale über die Nahrung. Anzeige: „n Kolonisten unversorgt, Vertrauen −x“ in Sol-Bericht und Kommandozentrale, Vorwarnung, wenn Bedarf die Ernte übersteigt.

### A.3 Test-Bot

| Spielertyp | Verhalten |
|---|---|
| Anfänger | wie heute: Agrardom ausbauen, wenn der nächste Sol nicht gedeckt ist |
| 3.–4. Run | zusätzlich vor Flug, Lieferung und Verkauf prüfen, ob Hunger entsteht (Bestand der heutigen Regeln prüfen) |
| gezielt | wie 3.–4. Run, dazu Organika vorausschauend zukaufen und Bauten mit neuen Arbeitsplätzen zurückstellen (neu) |

### A.4 Messhypothese [A]

Anfänger: Siege 15 → 9–12; spät mindestens ein Drittel der Runs unter „Zufrieden“. Übrige: höchstens 4 Siege weniger. Niederlagen durch Vertrauen: 0. Widerlegt, wenn das niedrigste Vertrauen über 45 bleibt oder gezielt mehr verliert als der Anfänger. Die Stärke 30 vorher an den Fehlmengen der vorhandenen Berichte prüfen (ohne neuen Lauf, falls dort erfasst).

### A.5 Risiken

- Gezielt hungert heute spät häufiger als 3.–4. Run (24,4 gegen 17 % [g]); der Hebel kann den Abstand verkleinern oder umdrehen, solange die Ursache im Bot nicht geklärt ist.
- Labor- und Hangar-Eröffnung haben weniger Wege zu Organika als die Cantina: Gleichwertigkeit prüfen.
- Rückkopplung: weniger Vertrauen, weniger AP, weniger Ausbau.
- **Kolonieblüte** wird schwerer. **Selbstversorgung** liest schon heute den Hunger und bleibt unverändert definiert.
- M-T1 (T59) gilt laut ROADMAP als offen; diese Änderung ersetzt dessen Hunger-Teil.

### A.6 Umsetzung und Vorab-Zählung (2026-11-30)

Umgesetzt wie A.2: `hunger_share_malus` 60 (Owner, nach Schritt 0; Entwurf: 30), `hunger_base_malus` 1, gespeichert in `glx_colonies.hunger_unfed` / `hunger_need`; Hinweise im Sol-Bericht. Nicht umgesetzt [A]: Vorwarnung in der Kommandozentrale; neue Bot-Regeln aus A.3 (Organika zukaufen, Bauten zurückstellen) bleiben weg, damit die Messung nur die Spielregel ändert.

Schritt 0, aus `20261130_m16_haendler` **geschätzt** (Ernte der Hungersole aus dem nächstgelegenen satten Sol desselben Runs; die Vertrauensrechnung ignoriert die AP-Rückwirkung):

| je 48 Runs | `aimless` | `default` | `focus` |
|---|---|---|---|
| Hungersole / Runs mit Hunger | 723 / 28 | 253 / 22 | 343 / 24 |
| Anteil Unversorgter (Median, 90 %) | 14 %, 21 % | 11 %, 19 % | 14 %, 22 % |
| tiefstes Vertrauen bei Stärke 30 / 60 / 100 | 46 / 32 / 14 | 54 / 49 / 41 | 52 / 47 / 37 |

Folgerung: Bei 30 liegt der Malus im Mittel bei etwa 4, also beim alten Deckel; A.4 würde damit vermutlich widerlegt. Die Fehlmengen sind kleiner als in A.2 angenommen. Owner-Entscheidung: **60**.

Owner dazu: Es soll auch Runs geben, die an mangelndem Vertrauen scheitern; das wird separat angegangen. Ersetzt Entscheidung 4 als Ziel, nicht als Gegenstand dieses Schritts.

Hypothese Messung `20261130_m17_hunger` (144 Runs, Vergleich `20261130_m16_haendler`, gleiche Ziehungen) [A]: Siege `aimless` 11 → 6–10; `default` und `focus` höchstens je 4 weniger als 44 / 43; Vertrauens-Niederlagen 0; tiefstes Vertrauen unter 45 beim Anfänger. Widerlegt, wenn das tiefste Vertrauen über 45 bleibt oder `focus` mehr Siege verliert als `aimless`.

**Ergebnis M17** (144 Runs, 81 min, keine Abbrüche, gleiche Ziehungen):

| von 48, M16 → M17 | `aimless` | `default` | `focus` |
|---|---|---|---|
| Siege | 11 → 11 | 44 → 43 | 43 → 44 |
| zwei Ziele bis Sol 85 | 7 → 7 | 26 → 26 | 29 → 28 |
| 3 von 3 Zielen | 3 → 3 | 24 → 24 | 22 → 19 |
| Kolonieblüte erfüllt | 8 → 7 von 17 | 10 → 9 von 17 | 9 → 6 von 17 |
| tiefstes Vertrauen eines Runs | 49 → 41 | 49 → 45 | 49 → 48 |
| Sole mit Vertrauen ≥60 | 25 → 22 % | 30 → 28 % | 27 → 25 % |
| erster Hungersol (Median der Runs mit Hunger) | 68 | 86,5 | 85 |
| Malus je Hungersol, Median (aus der Differenz zu M16 **abgeleitet**; alt im Mittel 3,2–3,5) | 5 | 9 | 9 |

Vertrauens-Niederlagen: 0. Kein Run fiel unter 40, also nie ein AP-Abzug durch Vertrauen.

Hypothese: **Kernaussage verfehlt** (`aimless` sollte auf 6–10 Siege fallen, blieb bei 11). Die Widerlegungsregeln griffen dem Wortlaut nach nicht (ein einziger `aimless`-Run kam unter 45); sie waren zu schwach formuliert.

Erklärung: Der Malus wirkt in der vorgesehenen Höhe (bis 20 bei einem Drittel Unversorgter). Die Fehlmengen sind aber meist klein, beim Anfänger kleiner als in Schritt 0 geschätzt, und der Hunger kommt spät (Siege im Median um Sol 83). Auf Vertrauen reagiert von den Zielen nur Kolonieblüte. Vollständigen Hunger hat kein Bot erlebt; die Messung sagt darüber nichts.

Befund Bot-Bericht: An Hungersolen sind `organics_sources.agrardom` und `organics_consumption.hunger_consumed` zu niedrig (die Ernte desselben Sols wird vor dem Essen gutgeschrieben, `RunReport` rechnet nur mit dem Startbestand). Betrifft nur diese zwei Berichtsfelder, nicht das Spiel; noch nicht behoben.

## Teil B: Ereignisse mit Vorwarnung (T61)

Muster aus §3.2 der Spec 2026-11-24: **Vorzeichen, Handlungsfenster, Ausgang.** Kein neuer Fail State, höchstens ein offenes Fenster. Lore: GDD §9 (verwundbare Ansiedlung, Zwischenfälle ohne Absicht), Ton nach `docs/narrative/lore_foundation.md`.

| Stufe | Ereignis (Lore) | Vorlauf [A] | Vorsorge | Folge ohne Vorsorge |
|---|---|---|---|---|
| 1 | **Sturmfront** (§9 Sturm, Wetter) | grob 5 Sole, genau 2 | **Sichern**: AP je Gebäude, höchstens eine feste Zahl je Sol | ungesicherte Gebäude eine Ausgangsstufe schlechter als ihr Zustand allein |
| 2 | **Beben** (§9 Geologische Instabilität) | 4 Sole | Harvester verlegen | Ausfall wie heute |
| 3 | **Krankheitswelle** (§9, Umbau Seuchenausbruch), später Verletzte | 2–3 Sole | Eindämmen als kleines AP-Projekt | AP-Abzug und Vertrauensmalus wie heute |

**Kleinste erste Ausbaustufe:** nur Sturmfront mit Vorwarnung und Sichern.

**Häufigkeit:** Vor M19 waren Stürme sehr selten (`base_chance` 0,012, Deckel 0,02, Abstand 3 Sole), etwa 1 je Run [n]; seit 2026-12-02 gilt 0,035 / 0,05 (Messung M19, unten). Ohne höhere Häufigkeit bleibt Vorsorge folgenlos. Ziel [A]: 3–5 Fronten je Run, vor allem in der zweiten Hälfte.

**Spieler sieht:** Meldung im Sol-Bericht, Restzeit in der Kommandozentrale, Knopf „Sichern“ mit AP-Chip am Gebäude, Markierung gesicherter Gebäude, danach eine Sammelzeile mit Grund. Leitstelle und Verteidigung mildern weiter, Kartografie oder Raumfahrer könnten den Vorlauf verlängern [A].

**Zielkarten:** Sichern konkurriert um AP mit Forschung, Gesprächen und Ausbau. Stufenverluste treffen **Ingenieursleistung**, Vertrauensfolgen **Kolonieblüte**, Schäden am Agrardom **Selbstversorgung** und Teil A. Keine neue Regel im Zielpool. Die Werte dieser Karten aus M14/M15 gelten danach nicht mehr.

**Config-Hebel:** `encounter.storm.base_chance`, `chance_cap`, `cooldown_sols` (vorhanden); neu `encounter.storm.warning_sols` (heute fest 1 Sol im Code), `encounter.secure.ap_per_building` 1 [A], `encounter.secure.cap_per_sol` 2 [A].

**Test-Bot:**

| Spielertyp | Verhalten |
|---|---|
| Anfänger | repariert wie heute; sichert erst nach der genauen Warnung |
| 3.–4. Run | sichert ab Vorausschau 3, wichtigste Gebäude zuerst |
| gezielt | beginnt bei der groben Warnung (Vorausschau 6), verteilt AP, repariert vorher |

Abstand zwischen den vorbereitenden Profilen entsteht nur, wenn der Vorlauf über 3 Solen liegt **und** sich die Vorsorge nicht in einen Sol pressen lässt (Deckel je Sol).

**Messhypothese Stufe 1 mit erhöhter Häufigkeit, Schritt 3 [A]** (gegen den Stand nach Schritt 2): Siege Anfänger −3 bis −6, 3.–4. Run −4 bis −8, gezielt höchstens −4. Widerlegt, wenn gezielt und 3.–4. Run gleich bleiben (Abstand unter 3) oder niemand mehr als 2 Siege verliert.

**Risiken:** Beschäftigungstherapie (Sichern ohne Entscheidung, falls AP für alles reicht); spät ist der ungenutzte AP-Anteil je nach Run sehr verschieden; mehr Zufall verlangt mehr Seeds; Spirale zusammen mit Teil A; Reparatur und Sichern dürfen sich nicht gegenseitig überflüssig machen.

## Teil C: Sinkender Nexus-Zuschuss (nur optional, später)

`credits.nexus_subsidy` sinkt in Phase 2, ohne neue Abgabe; ein Defizit läuft wie heute in die Nexus-Schuld. Er ist der Boden der Break-even-Regel (GDD §18.4), die dann neu herzuleiten ist. Er trifft vor allem Anfänger und Labor-Eröffnung (kein eigenes Credits-Einkommen). Bot: Einkommen wird gelesen, Rücklagen prüfen. Hypothese erst vor der Messung. Nur aufgreifen, wenn A und B nicht genügen.

## Reihenfolge der Messschritte

Je Messung eine Änderung, jeder Batch mit Freigabe; eine Mechanik und ihre Bot-Regel zählen als eine Änderung.

0. Ohne neuen Lauf: Fehlmengen, Stürme und Seuchenausbrüche je Run aus M14/M15 auszählen.
1. Hungerfolge nach Fehlbedarf (A.2).
2. Sturmfront: Vorlauf und Sichern (Häufigkeit unverändert; erwartete Siegwirkung klein, Prüfung: Bot sichert, Profile unterscheiden sich im Zeitpunkt).
3. Sturmhäufigkeit (Hypothese B).
4. Beben, danach Krankheitswelle.
5. Zuschuss, falls nötig.

## Owner-Entscheidungen (2026-11-30)

1. Hungerfolge **nach Anteil** der unversorgten Kolonisten.
2. Sturmfronten werden **mit der Zeit in Phase 2** häufiger (nur Stürme). Später denkbar: auch stärker.
3. Eine Sturmfront trifft auch gut gewartete Gebäude, wenn sie ungesichert sind.
4. Hunger führt **vorerst nicht** bis zur Niederlage; wird später genauer festgelegt.
5. Name **Krankheitswelle**.

## Zielquoten (Owner 2026-11-30)

„Sieg“ = erfolgreich beendeter Run. Anfänger unter 5 % (braucht sehr viel Glück), Spieler im 3./4. Run rund 30 % (verfolgt Ziele, macht noch viele Fehler), erfahrener gezielter Spieler 70–80 % (etwas Glück bei Ereignissen gehört dazu). In Läufen von 48 [A]: höchstens 2 / rund 14 / 34–38. Stand M15: 15 / 44 / 44.

Der Nexus fordert nur, was er schon fordert (profitable Kolonie, Schulden, Phase-2-Ziele); keine Änderung daraus.

## Messung M19: Sturmfront mit Sichern und mehr Stürmen (2026-12-02)

Geändert gegenüber M18 (zwei Dinge zugleich, auf Wunsch des Owners): Sturmfront (2 Sole Vorlauf, ungesicherte Gebäude eine Stufe härter, Sichern 1 AP, höchstens 2 je Sol, Bot sichert das Gebäude mit dem niedrigsten Zustand) **und** Sturmchance je Sol 1,2 % → 3,5 % (Deckel 5 %). Ziel: 2–3 Fronten je Run (Owner). Aufbau: 3 Profile (`aimless`, `default`, `focus`) × 3 Eröffnungen × 16 Seeds, Engine `utility`, ganzer Lauf.

Hypothese [A], Vergleich mit M18 (11 / 27 / 44 Siege von 48): Anfänger −2 bis −5, 3.–4. Run −3 bis −7, gezielt höchstens −4. Fronten je Run im Mittel 2–3. Widerlegt, wenn (a) die mittleren Fronten je Run unter 1,5 oder über 4 liegen, (b) gezielt und 3.–4. Run gleich bleiben (Abstand der Verluste unter 2) oder (c) niemand mehr als 2 Siege verliert. Beide Änderungen sind vermischt; ein Lauf nur mit Schritt 2 (Chance 1,2 %) trennt sie.

### Ergebnis M19 (2026-12-02, `20261202_m19_sturmfront`, 144 Runs, gemessen)

| Siege von 48 | M17/M18 (vorher) | M19 | Hypothese [A] | Owner-Ziel |
|---|---|---|---|---|
| `aimless` (Anfänger) | 11 | **6** | −2 bis −5 | höchstens 2 |
| `default` (3./4. Run) | 27 | **15** | −3 bis −7 | rund 14 |
| `focus` (gezielt) | 44 | **41** | höchstens −4 | 34–38 |

Fronten je Run (aus den Sichern-Aktionen des Bots geschätzt, daher untere Grenze): Mittel 2,7–2,9, Streuung 0–6. Sichern-Aktionen je Run: Anfänger 5,8, 3./4. Run 11,6, gezielt 10,7. Kein Run durch Vertrauen verloren; tiefstes Vertrauen 31.

Bewertung: Fronten je Run im Zielkorridor (a nicht widerlegt). Der Abstand der Verluste zwischen 3./4. Run (−12) und gezielt (−3) ist deutlich (b nicht widerlegt). Der 3./4. Run verliert **mehr** als vorhergesagt (−12 statt −3 bis −7) und trifft damit die Zielquote von rund 14; der Anfänger verliert 5 und liegt mit 6 noch über dem Ziel (höchstens 2); gezielt liegt mit 41 etwas über dem Korridor 34–38. Offen: beide Änderungen (Sturmfront, Häufigkeit) sind vermischt; Zufallsbreite bei 48 Läufen etwa ±4.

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

## Messung M20: breitere Koloniekarte (2026-12-22)

Aufbau wie M19 (144 Runs, TS-Bot, `utility`, ganzer Lauf). Zwei Batches mit demselben Code: alte Karte als Kontrolle (`20261222_m20_oldmap`, Randfelder per Config in einer Kopie abgeschaltet) und aktuelle Karte (`20261222_m20_newmap`).

| Siege von 48 | M19 (PHP) | alte Karte | breite Karte |
|---|---|---|---|
| `aimless` | 6 | 5 | 4 |
| `default` | 15 | 14 | 13 |
| `focus` | 41 | 37 | 29 |

Gemessen je Run: Erkundungen 19 → 32,6; letzte Erkundung Sol 8 → 17; Phase 2 ab Sol 11,4 → 14,5.

AP je Regel in Phase 1 (`npm run budget`, gemessen, alte → breite Karte): Erkunden 26 → 54, AP insgesamt 65 → 84, Forschung 3–6 → 0,1, Tiefenscan 2–4 → 0–0,4; Phase 1 endet im Median Sol 11 → 14. Das Erkunden verdrängt in Phase 1 Forschung und Tiefenscan.

Einordnung: Bei 48 Läufen streut die Siegzahl um etwa ±4. Die Unterschiede bei `aimless` und `default` sind Rauschen, `focus` 37 → 29 ist ein Hinweis, kein sicherer Effekt; belastbarer ist der spätere Beginn von Phase 2. Eine Hypothese wurde vor der Messung nicht notiert.

Der Bot deckt jedes unerforschte Feld auf, auch die Randfelder (`exploreCandidate`, `bot/legacy.ts`); ein Spieler muss das nicht. Vermutlich überzeichnet M20 deshalb den Karteneffekt. Seit 2026-12-22 erkundet der Bot Randfelder nur, wenn keine freie Lagerstätte bekannt ist (`test/botExplore.test.ts`); geplant als M21 in zwei Schritten: erst die neue Sanktion mit altem Bot, dann mit neuem. Nächster Schritt wäre eine Wiederholung mit zurückhaltendem Erkunden: Der Schalter `exploreOnlyWhenNeeded` (Profil `lean-explore`) existiert, bremst aber alle Erkundung, nicht nur die der Randfelder.

### Hypothesen M21 (notiert vor der Messung, 2026-12-22, Annahmen)

- **A (neue Sanktion als Wahl, alter Bot), gegen M20:** `focus` 29 → 30–35 Siege von 48, `aimless` und `default` innerhalb der Streuung. Widerlegt, wenn `focus` unter 26 fällt.
- **B (zusätzlich Randfelder nur bei Bedarf), gegen A:** Erkundungen je Run 32,6 → 18–25, Phase 2 im Mittel ab Sol 13 oder früher, `focus` steigt. Widerlegt, wenn die Erkundungen über 28 bleiben.

### Ergebnis M21 (2026-12-22, `20261222_m21a`, `20261222_m21b`, je 144 Runs, gemessen)

| | M20 | A | B | Owner-Ziel |
|---|---|---|---|---|
| `aimless` | 4 | 4 | 6 | höchstens 2 |
| `default` | 13 | 13 | 18 | rund 14 |
| `focus` | 29 | 29 | 40 | 34–38 |
| Erkundungen je Run | 32,6 | 32,6 | 20,4 | – |
| Phase 2 ab Sol (Mittel) | 14,5 | 14,5 | 11,4 | – |

A: nicht widerlegt, aber unter der Vorhersage; die Sanktion als Wahl ändert die Siegzahlen nicht. B: wie vorhergesagt. Der Rückgang in M20 kam vom Erkundungsverhalten des Bots, nicht von der Karte. Mit zurückhaltendem Erkunden liegen die Siege wieder nahe M19 und leicht über den Zielen (Streuung etwa ±4).

Sanktion (B): ausgelöst in 95 von 144 Runs, davon 62× Gebühr, 33× Berater. Der Bot zahlt immer, wenn die Credits reichen; die Aufteilung sagt nichts über die Wahl eines Spielers.

### M22: Wohnraum und Bauleistung (Owner 2026-12-22)

Basis M21 B (6/18/40). Gleiche 144 Läufe (Seeds 1–16), Bot unverändert. Hypothesen vor der Messung:

- A (6 statt 8 Kolonisten je Wohnstufe): Siege sinken auf etwa 3/13/34.
- B (7 Kolonisten, Wohnstufe 5 statt 4 AP): etwa 4/15/37.
- C (bessere Variante plus Bauleistung 38 statt 32): wenige Siege weniger, vor allem gezielt; Bauleistung deutlich seltener erfüllt.

Ergebnis (gemessen, je 144 Läufe; Kontrolle: 18 Läufe einer unveränderten Kopie sind identisch mit M21 B):

| | M21 B | A: 6 Kol. | B: 7 Kol., 5 AP | C: B + Bauleistung 38 |
|---|---|---|---|---|
| Siege `aimless` / `default` / `focus` (je 48) | 6 / 18 / 40 | 14 / 25 / 39 | 11 / 28 / 36 | 7 / 23 / 34 |
| Bauleistung erfüllt (von je 20 gestellten) | 6 / 6 / 9 | 13 / 15 / 12 | 8 / 8 / 5 | 0 / 0 / 0 |
| Sole mit Hunger | 18 / 10 / 3 % | 11 / 8 / 4 % | 6 / 2 / 1 % | 7 / 4 / 2 % |

A und B widerlegt: weniger Kolonisten je Wohnstufe machen das Spiel leichter. Beobachtet: weniger Hunger, bei A außerdem Bauleistung deutlich öfter erfüllt (zusätzliche Wohnstufen zählen mit). Die Ursache ist nicht belegt. Bauleistung 38 erreicht der Bot in keinem Lauf. Keine Werte geändert.

D (8 Kolonisten, Bauleistung 35, gemessen, 144 Läufe): Siege 3 / 14 / 37 (Basis 6 / 18 / 40, Ziele ≤2 / ~14 / 34–38). Bauleistung in 0 von 60 gestellten Fällen erfüllt; kein Lauf kommt über 34 Gebäudestufen. Die Siegzahlen entsprechen also einem Ziel, das der Bot nicht erreicht; ob ein Mensch 35 erreicht, ist nicht gemessen. Owner 2026-12-22: Bauleistung 35 übernommen, Kolonisten und AP bleiben.

### M23 und M24: Bot verfolgt die Bauleistung (2026-12-25)

Je 144 Läufe (Seeds 1–16), Spielwerte unverändert gegenüber M22 D.

- M23 (Stand nach dem Cantina-Umbau, Beziehungen nur mit Anwesenden): Siege 3 / 14 / 37 wie M22 D, Stammrunde 22 von 24 wie zuvor. Der Bot sprach schon immer nur mit Anwesenden, die Messung sagt also nichts über Spieler, die es anders machten.
- M24 (Bot-Korrektur: Regolith einer Ausbaustufe zählt nicht als Verlust, wenn die Bauleistung sein Ziel ist). Hypothese: `aimless` unverändert, `focus` erfüllt etwa die Hälfte und kommt auf etwa 42 Siege, `default` kaum besser.

| gemessen | M23 | M24 |
|---|---|---|
| Siege `aimless` / `default` / `focus` (je 48) | 3 / 14 / 37 | 3 / 14 / 43 |
| Bauleistung erfüllt (von je 20 gestellten) | 0 / 0 / 0 | 0 / 1 / 13 |

Hypothese bestätigt. Bauleistung 35 ist erreichbar, wenn man sie verfolgt (`focus`: Sol 56 bis 84), und fällt niemandem nebenbei zu. `default` verfolgt nur die erste Karte; das war in einem der 20 Fälle die Bauleistung, und dieser Lauf erfüllte sie. Die 0 von 60 aus M22 D lagen am Bot, nicht am Zielwert. `focus` liegt mit 43 Siegen jetzt über dem Zielbereich 34–38.

### M25 bis M27: Bot wägt mehr Aktionen ab (2026-12-25)

Spielwerte unverändert, nur der Bot. Volle Messungen mit 144 Läufen (Seeds 1–16), Zwischenschritte mit weniger Läufen.

- M25 (Selbstversorgung): Der Bot wächst gezielt bis zur geforderten Größe, sichert Agrardom und Wohnhabitate zuerst und repariert vor einem angekündigten Sturm, was sonst eine Stufe verlöre. Nur das Wachstum (M25a) brachte fast nichts, die Reparatur vor dem Sturm den großen Sprung.
- M26 (je 48 Läufe, jede Aktion einzeln): Verhandeln, Kolonisten-Zulage und verzögerter Import werden genutzt, ändern die Siege aber nicht messbar.
- M27 (alles zusammen, dazu das Vertrauensziel): Der Bot baut für Vertrauen, solange er es ernähren kann, und legt die nächste Darlehensrate zurück.

| gemessen | M24 | M25 | M27 |
|---|---|---|---|
| Siege `aimless` / `default` / `focus` (je 48) | 3 / 14 / 43 | 3 / 25 / 45 | 3 / 25 / 45 |
| Selbstversorgung erfüllt (von je 14) | 0 / 3 / 5 | 0 / 9 / 9 | 0 / 10 / 10 |
| Vertrauensziel erfüllt (von je 17) | 5 / 7 / 4 | 5 / 8 / 4 | 5 / 8 / 10 |

Befunde zum Spiel:

- `default` liegt mit 25 Siegen deutlich über dem Ziel (~14), `focus` mit 45 über 34–38. Wer Stürme vorbereitet, verliert kaum noch Stufen.
- Krankenstation und Medizin lohnen sich kaum. Eine Variante, die gezielt darauf hinarbeitete, verlor Siege: Die Werkstoffe sind im Einkauf kaum bezahlbar, und jede Stufe bringt so viele Esser, dass Hunger mehr Vertrauen kostet, als sie einbringt. Verworfen.
- Weiter ungenutzt: Berater entlassen, Rückbau, Mission abbrechen, Schiff einem Platz zuweisen.

### M28: stärkerer Sturmschaden (2026-12-25)

Nur der Zustandsverlust getroffener Gebäude geändert, je 144 Läufe (Seeds 1–16). Hypothese: bei 35 % `default` 18–21 und `focus` 41–43 Siege, bei 50 % `default` um 14 und `focus` 34–38.

| gemessen | 20 % (M27) | 35 % | 50 % |
|---|---|---|---|
| Siege `aimless` / `default` / `focus` (je 48) | 3 / 25 / 45 | 3 / 22 / 43 | 5 / 18 / 43 |
| verlorene Stufen je Sturm (`default` / `focus`) | 0,01 / 0,02 | 0,02 / 0,03 | 0,11 / 0,13 |
| Reparatur-AP je Lauf (`default` / `focus`) | 115 / 78 | 128 / 88 | 135 / 96 |

Hypothese für `focus` widerlegt: Er steckt die zusätzlichen Reparaturen weg und braucht einen anderen Hebel. Im Auge behalten: `default` gewinnt bei 50 % mit Labor-Eröffnung 3-mal, mit Cantina 9-mal (je 16 Läufe, kann Zufall sein).

Owner 2026-12-28: 50 % ausprobieren, Urteil nach dem eigenen Playtest. Das Limit von 100 Solen bleibt.

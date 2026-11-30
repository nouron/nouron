# Druckkonzept: Ereignisse mit Vorwarnung und Hungerfolgen (Entwurf)

Stand 2026-11-30. Entwurf des game-designers, keine Umsetzung. GDD, Config, Code und ROADMAP sind unverändert. Kennzeichnung: **[g]** gemessen, **[n]** gerechnet, **[A]** Annahme. Bezug: ROADMAP T61, T59 / T59a; Spec `2026-11-24-ziele-und-spaetspiel-bewertung.md` §3.2; Spec `2026-11-14-vertrauen-skala.md`.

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

## Teil B: Ereignisse mit Vorwarnung (T61)

Muster aus §3.2 der Spec 2026-11-24: **Vorzeichen, Handlungsfenster, Ausgang.** Kein neuer Fail State, höchstens ein offenes Fenster. Lore: GDD §9 (verwundbare Ansiedlung, Zwischenfälle ohne Absicht), Ton nach `docs/narrative/lore_foundation.md`.

| Stufe | Ereignis (Lore) | Vorlauf [A] | Vorsorge | Folge ohne Vorsorge |
|---|---|---|---|---|
| 1 | **Sturmfront** (§9 Sturm, Wetter) | grob 5 Sole, genau 2 | **Sichern**: AP je Gebäude, höchstens eine feste Zahl je Sol | ungesicherte Gebäude eine Ausgangsstufe schlechter als ihr Zustand allein |
| 2 | **Beben** (§9 Geologische Instabilität) | 4 Sole | Harvester verlegen | Ausfall wie heute |
| 3 | **Krankheitswelle** (§9, Umbau Seuchenausbruch), später Verletzte | 2–3 Sole | Eindämmen als kleines AP-Projekt | AP-Abzug und Vertrauensmalus wie heute |

**Kleinste erste Ausbaustufe:** nur Sturmfront mit Vorwarnung und Sichern.

**Häufigkeit:** Heute sind Stürme sehr selten (`base_chance` 0,012, Deckel 0,02, Abstand 3 Sole), etwa 1 je Run [n]. Ohne höhere Häufigkeit bleibt Vorsorge folgenlos. Ziel [A]: 3–5 Fronten je Run, vor allem in der zweiten Hälfte.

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

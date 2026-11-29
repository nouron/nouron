# Spec: Eröffnungsabhängige Phase-2-Ziele, 2026-11-27

**Status:** Zuschnitt vom Owner bestätigt (2026-11-27). Kein Code, keine Config geändert. Alle neuen Zielwerte sind **Annahmen**.
**Ersetzt:** Zielwert je Eröffnung (`opening_target`, Spec 2026-11-25 §3.1/§6 Option P5-A, Kriterium 10a) und Option A der Nacheichung 2026-11-26 in der bisherigen Form.
**Kennzeichnung:** gemessen (Quelle genannt), gerechnet (aus Config), Annahme.

## 0. Owner-Entscheidungen 2026-11-27 (fest)

1. Eröffnungsziele kommen nur in den Pool, wenn der Spieler diese Eröffnung gewählt hat (zuerst gebautes Pfadgebäude). Keine je Eröffnung verschiedenen Zielzahlen.
2. Jede Ziehung: genau ein Eröffnungsziel und zwei allgemeine.
3. Je Eröffnung zum Start ein mittelfristiges und ein langfristiges eigenes Ziel.
4. Exklusiv werden `task_expedition_coverage` (Hangar), `task_trade_volume` (Cantina) und `task_research_lead` (Labor). Letzteres ersetzt die frühere Entscheidung „bleibt allgemein“ und das vorgeschlagene neue Ziel „Fachgebiete“.
5. Die Ziehungsregel bleibt einfach: keine Ausschlussgruppen. Überschneiden sich Ziele, wird der Zuschnitt geändert.
6. Wartungsstand kommt als allgemeines mittelfristiges Ziel dazu, zuerst nur mitgemessen.
7. Als Eröffnung zählt das früheste platzierte Pfadgebäude mit mindestens Stufe 1 beim Phasenwechsel.
8. Eingespielte Crews und Stammrunde bleiben, mit Abbruchregel (§6). Expeditionen 24 und Händlerkäufe 18 sind vorläufige Annahmen bis zur Messung.

9. (nach Messung M7) Zuerst rüstet der Bot nach, danach werden Zielwerte festgelegt. Expeditionen zählt künftig nur Schwierigkeit „schwer“. Langfristiges Hangar-Ziel ist **Einsatzbreite** (verschiedene Missionsarten mindestens einmal erfolgreich; Startwert 9 von 12, **Annahme**); es ersetzt Eingespielte Crews und die Alternative Schwere Einsätze.

**Reihenfolge der Umsetzung:** (1) Ziehungsregel mit den drei bestehenden Fokus-Aufgaben; (2) neue Ziele und Wartungsstand mit vorläufigen Werten; (3) Bot verfolgt jedes Ziel gezielt, Expeditionen auf „schwer“; `aimless` bleibt unverändert; (4) Messung und Zielwerte.

**Stand:** (1) bis (3) umgesetzt; offen ist (4), die Messung. Bekannte Grenze: Der Bot erforscht nicht gezielt die Kenntnisse, die schwere Missionen oder weitere Missionsarten freischalten. Schlüssel: `task_research_breadth`, `task_mission_variety`, `task_cantina_circle`. Wartungsstand ist nicht im Pool (M7: Serie im Median 3 Sole).

Weiter gültig: mindestens ein mittel- und ein langfristiges Ziel, höchstens ein `economy`-Ziel, Sieg bei 2 von 3, keine Zielwahl durch den Spieler, erstes gespeichertes Ziel ab Phase-2-Start sichtbar. Kalibrierung: ohne Zielspiel frühestens ~Sol 90, gezielt Sol 70–85; `aimless` ~50 % Siege, `default` bis ~70 %.

Spielbegriff im UI: **Fokus-Aufgabe** (Glossar, Bedeutung wird angepasst); die Aufgabenkarte zeigt dazu das Fokus-Gebäude. Texte nennen weder „Pfad“ noch „Schwerpunkt“.

## 1. Ausgangslage

**Gemessen (M6, `storage/logs/playtest/20261126_m6`, 72 Runs):** Siege aimless 18/24 (Median Sol 75), default 20/24 (73), focus 22/24 (74,5). Bei Phase-2-Start stand in allen Runs genau ein Pfadgebäude; alle drei im Median erst ab Sol 47. Expeditionen und Handelspartner fallen ohne Zielspiel weit vor Sol 90; `focus` ist dort nicht schneller.

**Gemessen, Zusatz aus denselben Reports:** Kommandozentrale Stufe 5 erreichen 70 von 72 Runs, überwiegend zwischen Sol ~35 und ~65 (abgezählt: Run-Länge minus Sol-Einträge mit `cc_level` 5, auf wenige Sole genau). Das Stufen-Gate ist damit kein spätes Tor mehr. Kenntnisstufen am letzten Sol in vier Labor-Runs (Stichprobe):

| Run | Geologie / Agronomie / weitere | 4 höchste, je höchstens 4 | ohne Geologie und Agronomie |
|---|---|---|---|
| aimless Seed 1 (Sol 89) | 5 / 5 / 0 | 8 | 0 |
| aimless Seed 5 (Sol 88) | 5 / 4 / Konstruktion 1 | 9 | 1 |
| focus Seed 1 (Sol 75) | 5 / 4 / 3, 2, 2 | 13 | 7 |
| focus Seed 2 (Sol 95) | 5 / 5 / 1, 1, 1 | 10 | 3 |

Folge: Tiefe in den zwei Sockel-Kenntnissen entsteht nebenbei. Labor-Ziele müssen Breite über sie hinaus verlangen. Vergleichsanker: Forschungsvorsprung 16 braucht grob 60 AP über diesem Sockel (Annahme, gerechnet) und fällt gemessen (M6, `focus` Labor) um Sol 62–68.

## 2. Neue Ziehungsregel

### 2.1 Config je Ziel

- `opening`: `sciencelab` | `hangar` | `bar`, fehlt bei allgemeinen Zielen.
- `horizon`, `category`, `type`, `target` wie bisher.

### 2.2 Eröffnung bestimmen

Unter den Pfadgebäuden (31, 44, 52) der Kolonie mit `level >= 1` zählt das kleinste `MIN(placed_at_tick)`, bei Gleichstand die kleinere `building_id`; `NULL` gilt als zuletzt (Annahme). Dieselbe Abfrage steht in `AdvisorController::buildSlots`: nach `PathBuildingGateService` ziehen und gemeinsam nutzen. Bestimmt wird einmal beim Phasenwechsel; die gespeicherten Ziele ändern sich danach nie.

### 2.3 Ablauf

1. Pool nach `crc32(seed|task_key)` ordnen (einzige Zufallsquelle).
2. **Eröffnungsziel:** erstes Ziel der Rangfolge mit passendem `opening`. Der Seed entscheidet so zwischen mittel und lang.
3. **Zweites Ziel:** erstes allgemeines Ziel der jeweils anderen Zeithorizont-Klasse, das die `economy`-Regel einhält.
4. **Drittes Ziel:** erstes noch freie allgemeine Ziel beliebiger Klasse, das die `economy`-Regel einhält.
5. Speicherreihenfolge = Rangfolge (das erste ist sichtbar, nicht zwingend die Fokus-Aufgabe).
6. Fremde Eröffnungsziele werden nie gezogen. Eine Ziehung ohne Eröffnung gibt es nicht (Phase 1 verlangt ein Pfadgebäude).

Die Ziehung hängt jetzt an **Seed und Eröffnung** (und Config). Akzeptanzkriterium 2 der Spec 2026-11-25 und der Satz in GDD §15 „hängt nicht an der Eröffnung“ entfallen. Seed-Vergleiche in Messungen gelten nur noch innerhalb einer Eröffnung.

## 3. Die sechs Eröffnungsziele

| Eröffnung | Platz | Empfehlung | Schlüssel | Kategorie | Startwert |
|---|---|---|---|---|---|
| Labor | mittel | Forschungsvorsprung (bestehend) | `task_research_lead` | research | 16 |
| Labor | lang | Fächervielfalt | `task_research_breadth` | research | 11 |
| Hangar | mittel | Expeditionen (bestehend) | `task_expedition_coverage` | exploration | 24 |
| Hangar | lang | Eingespielte Crews | `task_hangar_experience` | exploration | 20 |
| Cantina | mittel | Handelspartner (bestehend) | `task_trade_volume` | economy | 18 |
| Cantina | lang | Stammrunde | `task_cantina_circle` | social (nicht `economy`) | 20 |

Alle vom Typ `counter`; Stufen sinken im Run nicht, also kein Rückschritt. Cantina-lang darf nicht `economy` sein, sonst wäre die Kreditreserve in jeder Cantina-Ziehung gesperrt. Muster: Kenntnisse, Missionen, Beziehungen (die Marke je Fokus-Gebäude).

### 3.1 Labor mittel: Forschungsvorsprung

- **Messgröße und Zielwert:** unverändert (Stufensumme aller Kenntnisse, 16). Neu ist nur, dass das Ziel ausschließlich nach einer Labor-Eröffnung gezogen wird.
- **Gemessen (M6, alle Eröffnungen):** `aimless` 1/6 erfüllt, `focus` 6/6 (Median Sol 63,5). Für Labor allein neu auswerten.

### 3.2 Labor lang: Fächervielfalt

- **Messgröße:** Stufensumme aller Kenntnisse **ohne die Sockel-Kenntnisse** Geologie und Agronomie (gleiche Quelle; Ausschlussliste in der Config).
- **Labor-Bezug:** wie oben, hier stärker: mehrere neue Kenntnisse bis in hohe Stufen brauchen gehobenen Deckel und Rabatt.
- **Nicht nebenbei:** Mit Labor allein ist nur Konstruktion offen (höchstens 5), also braucht es weitere Gebäude. 11 heißt z. B. 4 + 4 + 3: gerechnet 135 AP von null. Sockel ohne Zielspiel 0–1, bei Forschung auf ein anderes Ziel 3–7 (Stichprobe §1). Erwartet gezielt um Sol 78–90 (Annahme).
- **Anzeige:** „Fächervielfalt: Kenntnisse außer Geologie und Agronomie zusammen mindestens Stufe 11“.
- **Bot:** Konstruktion, Kartografie, Handel hochziehen; zweites und drittes Pfadgebäude, Analytiker-Rang.
- **Alternative:** vier höchste Kenntnisse zusammen 18 (Höchstwert 20; Sockel 10, es fehlen etwa 100 AP). Verworfen: drei höchste zusammen 14 (Höchstwert 15, Sockel 10, nur etwa 50 AP über dem Sockel, also zu früh).

> ⚠️ BALANCE CONCERN: Beide Labor-Ziele messen Forschung. Sie kommen nie in derselben Ziehung vor (ein Eröffnungsziel je Ziehung). Der Sockel stammt aus nur vier Runs.

### 3.3 Hangar mittel: Expeditionen

- **Messgröße:** unverändert, erfolgreiche Missionen ab Schwierigkeit „normal“ (`colony_hangar_missions`).
- **Startwert 24 (Annahme).** Gemessen (M6): 10 fällt mit Hangar bei `aimless` Sol 28–33, bei `focus` Sol 31–48. Linear fortgeschrieben läge die bisher angenommene 18 um Sol 50 (Annahme, rechtszensiert: Runs enden bei 2 von 3, Tempo nach Hangar-Ausbau unbekannt). 24 fällt fortgeschrieben um Sol 60–70, **auch bei `aimless`**; das verfehlt die Kalibrierregel bewusst vorerst (erst ~33 läge für `aimless` um Sol 90, dann läge auch `focus` jenseits von 85).
- **Anzeige:** wie heute mit Zielwert. **Bot:** muss Einsätze ab „normal“ und freie Buchten vorziehen können (heute ungeklärt).

### 3.4 Hangar lang: Eingespielte Crews

- **Messgröße:** Summe der Stufen aller Missionsfamilien (`colony_path_levels`, `kind` = Missionsfamilie, Spalte `level`).
- **Hangar-Bezug:** Training im Hangar. Bei Hangar-Stufe 2 sind höchstens 16 erreichbar (gerechnet aus Familien-Freischaltung und Stufen-Gate); 20 verlangt Hangar-Stufe 3.
- **Aufwand:** gerechnet 110 AP (fünf Familien auf 4) bis 128 AP (vier auf 5), begrenzt durch den Training-Deckel je Familie und Sol (Raumfahrer hebt ihn).
- **Anzeige:** „Eingespielte Crews: Missionserfahrung zusammen mindestens 20“. **Bot:** Training erhält Zielwert statt Restposten; Hangar 3, Raumfahrer.
- **Alternative:** Schwere Einsätze, 10 erfolgreiche Missionen der Schwierigkeit „hard“ (vorhandene Spalten `difficulty`, `succeeded`).

> ⚠️ BALANCE CONCERN: Der Bot trainiert mit übrigen AP (T58a), das Spätspiel hat viele ungenutzte AP. `aimless` könnte das Ziel nebenbei erfüllen. Die Reports erfassen keine Missionserfahrung: erst messen (Schritt 0).

### 3.5 Cantina mittel: Handelspartner

- **Messgröße:** unverändert, Käufe beim reisenden Händler (`merchant_items.sold`, braucht gebaute Cantina).
- **Startwert 18 (Annahme).** Gemessen (M6, Cantina, 24 Runs): 8 in 22/24 (Median Sol 48), 10 in 11/24, 14 in 9/24 (Sol 59), Run-Ende Median 69,5. Die Quoten sind durch das Run-Ende zensiert; die bisher angenommene 14 läge trotzdem klar vor Sol 70. 18 fällt im selben Tempo fortgeschrieben um Sol 65–70, ebenfalls **auch ohne Zielspiel** (Annahme; wie §3.3 bewusste vorläufige Abweichung). Vorher ohne Bot prüfen, wie viele Käufe die Händlerbesuche bis Sol 85 überhaupt zulassen.
- **Bot:** Credits für Händlerkäufe zurückhalten, Cantina und Uplink vorziehen (Wirkung offen).

### 3.6 Cantina lang: Stammrunde

- **Messgröße:** Summe der Beziehungsstufen der fünf engsten Figuren, je höchstens 4 („befreundet“) gezählt (`colony_path_levels`, `kind` = Figur). Config zusätzlich `count` 5, `level` 4.
- **Cantina-Bezug und Bremse:** ein Gespräch je Figur und Sol, nur anwesende Figuren (Tomas immer, sonst ein bis drei Gäste), langes Gespräch erst ab Cantina-Stufe 3. Gerechnet 50 AP und rund sieben Besuche je Figur mit langem Gespräch: Die **Anwesenheit** begrenzt, nicht die AP. Dauer unbekannt (Annahme: Spätspiel).
- **Anzeige:** „Stammrunde: fünf Figuren mindestens befreundet“, Fortschritt x/20.
- **Bot:** die fünf weitesten Figuren gezielt ansprechen statt „Tomas zuerst“; Cantina 3.
- **Alternative:** sieben Figuren mindestens „vertraut“ (21). Verworfen: erledigte Anliegen zählen (reiner Zufallsfluss; `bar_concerns` wird beim neuen Run nicht gelöscht).

> ⚠️ BALANCE CONCERN: Gleiches Nebenbei-Risiko wie §3.4 (Gespräche als Restposten); zu seltene Anwesenheit kann das Ziel auch unerreichbar machen. Erst messen.

## 4. Allgemeiner Pool und mögliche Ziehungen

Allgemein: mittelfristig Kreditreserve (`economy`), später Wartungsstand; langfristig Expertenstab, Ingenieursleistung, Selbstversorgung, Kolonieblüte.

Gerechnet: Anzahl möglicher Paare allgemeiner Ziele (nicht Häufigkeiten).

| Eröffnungsziel | ohne Wartungsstand | mit Wartungsstand |
|---|---|---|
| Labor mittel, Hangar mittel | 10 | 14 |
| Cantina mittel (`economy`) | 6 | 10 |
| jedes lange Eröffnungsziel | 4 (Kreditreserve immer) | 9 |
| Ziehungen je Eröffnung: Labor, Hangar, Cantina | 14, 14, 10 | 23, 23, 19 |

Bis Wartungsstand aufgenommen ist, steht neben jedem langen Eröffnungsziel die Kreditreserve.

**Wartungsstand** (bestätigt, zuerst Schattenwert) (`task_maintenance`, mittel, Kategorie `maintenance`, `streak`): Alle Gebäude halten mindestens 70 % ihrer Statuspunkte (`colony_buildings.status_points` gegen den Höchstwert), 20 Sole in Folge (beides Annahme). Zivil, für jede Eröffnung gleich, Entscheidung zwischen Reparieren und Ausbauen. Risiko: Der Bot repariert ohnehin, daher vor Aufnahme als Schattenwert messen. Anzeige: „Wartungsstand: alle Gebäude in gutem Zustand, 20 Sole in Folge“. Bot: Reparaturschwelle anheben, solange offen.

Die Kreditreserve bleibt allgemein; mit Cantina fällt sie früher (gemessen M4, `focus` Cantina Sol 39–40). Nach der Messung gesondert prüfen.

## 5. Auswirkungen

**Code:** `RunProgressService` (`selectObjectives` erhält die Eröffnung; drei neue Update-Methoden (Wartungsstand später)), `RunTaskCatalog` (`opening`, Beschriftung), `PathBuildingGateService`, `config/game.php` (`run.tasks`, `task_pool`, veraltete Kommentare), `ResetPlayer` (Szenario `objectives-done` prüfen). Keine Migration; neue Schlüssel passen in `task_key`.

**Tests:** `RunObjectivesTest`, `RunObjectivesRedesignTest`, `RunProgressServiceTest`, `PlaytestBotTest` und die Bot-Stellen, die die Ziehung nutzen (`BotStrategy`).

**Akzeptanzkriterien (TDD):**
1. Seeds 1–1000 je bestimmter Eröffnung (ausgelieferte Config): drei verschiedene Ziele, genau eines mit passendem `opening`, nie ein fremdes, mindestens je eines mittel und lang, höchstens ein `economy`.
2. Gleicher Seed und gleiche Eröffnung: gleiche Ziele, gleiche Reihenfolge (Rangfolge).
3. Zwei stehende Pfadgebäude: das früher platzierte zählt; Gleichstand: kleinere ID; Stufe 0 zählt nicht.
4. Je neuem Ziel: Zählung inklusive Deckelung (Fächervielfalt, Stammrunde), Erfüllungs-Sol, Beschriftung zeigt Config-Werte, Nexus-Leiter rechnet mit `current/target`.

**Doku:** GDD §15 (Ziehung, Tabelle, Fokus-Aufgaben, Frage „frühe Fokus-Aufgaben“ erledigt) und §18.1; `docs/game-reference.md` §18; `lang/de|en/run.php` (content-writer); Glossar (Fokus-Aufgabe: nur noch im eigenen Run, Forschungsvorsprung als Labor-Aufgabe; drei neue Aufgaben, später Wartungsstand); ROADMAP.

**Bot:** `BotContext` kennt die Eröffnung nur über die gezogenen Ziele; Zielbewertung je neuem Ziel (§3). `aimless` bewertet keines davon.

## 6. Umsetzung und Messung

Jeder Batch: Owner-Freigabe und Dauerschätzung vorher.

| Schritt | Änderung | Prüfung |
|---|---|---|
| 0 | Nur Messung: Reports erfassen je Sol die Messgrößen der sechs Eröffnungsziele und Wartungsstand; Messmodus ohne Run-Ende durch Sieg, bis Sol 100. Ohne Bot: Ziehungen Seeds 1–1000 auszählen, Händler-Obergrenze klären | Zielwert je Ziel so wählen, dass `aimless` ihn im Median nicht vor Sol 90 erreicht; erst dann Config |
| 1 | Ziehungsregel + drei neue Ziele + zwei neue Zielwerte + Bot-Bewertung | Batch wie M6 (3 Profile × 3 Eröffnungen × Seeds 1–8) |
| 2+ | je eine Änderung: ein Zielwert, oder Wartungsstand | gleicher Batch |

Schritt 1 ist begründet gebündelt: Jede Eröffnung braucht beide Ziele, ein halber Pool misst nichts; jedes Ziel hat einen eigenen Erfüllungs-Sol und ist einzeln widerlegbar.

**Hypothesen Schritt 1 (Annahme):**
- Siege `aimless` 10–14/24, `default` 14–18/24, `focus` mindestens 18/24 mit Median Sol 70–85.
- Eröffnungen (alle Profile) höchstens 15 Prozentpunkte auseinander.
- Forschungsvorsprung, Fächervielfalt, Crews, Stammrunde, wo gezogen: `aimless` erfüllt vor Sol 90 höchstens in 1 von 4 Runs; `focus` bis Sol 85 in mindestens der Hälfte. Widerlegt eines davon: nur diesen Zielwert ändern; bei Crews und Stammrunde ohne Abstand zwischen den Profilen auf die Alternative wechseln.
- Expeditionen (24) und Handelspartner (18): Erfüllungs-Median beider Profile Sol 60–75, `focus` nicht mehr als 5 Sole früher. Widerlegt, wenn der Median außerhalb liegt. Ob die Abweichung von „ohne Ziel ab Sol 90“ tragbar ist, entscheidet die Siegquote.

Offene Bot-Variablen: Training und Gespräche als Restposten, Missionswahl, Händlerkäufe (`focus` bisher nicht schneller), Bau weiterer Gebäude, Kommandozentrale 5.

> ⚠️ BALANCE CONCERN: Wo gezieltes Spiel das Tempo nicht erhöhen kann (Anwesenheit, Händlerbesuche), trennt kein Zielwert „ohne Ziel ab Sol 90“ von „gezielt Sol 70–85“. Dann ist die Mechanik zu prüfen, nicht die Zahl.

## 7. Weitere Ideen (später)

- Labor: Datenarchiv (gesamte investierte Forschungs-AP; braucht neue Erfassung).
- Hangar: Bergungsmeister (erfolgreiche Bergungsflüge; Funde sind begrenzt).
- Cantina: Vermittler (erfolgreich gelöste Anliegen; Run-Filter nötig).

## 8. Messung vor Schritt 0: neuer Vergleichswert

Schritt 0 ist zugleich die neue Vergleichsmessung. Sie enthält **zwei** Änderungen gegenüber M6: Der Bot repariert Schiffe (#504) und Bergungsflüge verschleißen (#505). Beide Wirkungen lassen sich nicht getrennt ablesen (Owner hat die gemeinsame Messung bestätigt). Die Hypothese wird vor der Freigabe des Laufs hier eingetragen. Nach dieser Messung dürfen die Rohberichte früherer Batches gelöscht werden.

### 8.1 Hypothese der Vergleichsmessung (vor dem Lauf notiert, 2026-11-27)

**Lauf:** 72 Runs wie M6 (`aimless`, `default`, `focus` × Labor, Hangar, Cantina × Seeds 1–8), Messmodus `GAME_BYPASS_VICTORY=true`, also jeder Run bis Sol 100 oder bis zu einer Niederlage. „Sieg“ heißt in der Auswertung: erster Sol mit zwei erfüllten gezogenen Aufgaben (alte Ziehung, alte Zielwerte). Alle Erwartungen sind **Annahmen**.

| Größe | Erwartung | Widerlegt, wenn |
|---|---|---|
| Siege je Profil | höchstens 3 von 24 neben M6 (18 / 20 / 22) | Abweichung größer |
| Median Sieg-Sol | Sol 70–80 je Profil | außerhalb |
| Schiffsreparatur | `ship_repair_spent` > 0 in Runs mit Schiff; `focus_expedition_mission` wird ausgeführt | nie ausgeführt |
| Expeditionen 24, Hangar-Runs | Median Sol 55–75 (`aimless`) | außerhalb |
| Händlerkäufe 18, Cantina-Runs | in mindestens der Hälfte erreicht, Median Sol 65–80 | seltener oder außerhalb |
| Fächervielfalt 11, Crews 20, Stammrunde 20, jeweils eigene Eröffnung | `aimless` erreicht sie vor Sol 90 höchstens in 2 von 8 Runs | öfter |
| Wartungsstand (20 Sole in Folge) | offen, reine Erhebung | — |

## 9. Messhistorie

### 9.1 Vergleichsmessung `20261127_m7` (2026-11-27)

72 Runs wie M6, Messmodus ohne Sieg-Ende, alle bis Sol 100. Enthält #504 (Bot repariert Schiffe) und #505 (Bergungsflüge verschleißen) gemeinsam. 9 Runs brachen zuerst mit Datenbank-Deadlocks ab und wurden mit demselben Batch-Namen nachgeholt. Alle Zahlen **gemessen**.

**Siege** (zwei gezogene Aufgaben erfüllt, alte Ziehung und Zielwerte):

| Profil | M6 | M7 | Median Sieg-Sol M7 |
|---|---|---|---|
| `aimless` | 18/24 | 23/24 | 74 |
| `default` | 20/24 | 22/24 | 75 |
| `focus` | 22/24 | 23/24 | 78 |

**Neue Zielwerte, jeweils nur Runs der eigenen Eröffnung** (erreicht von 8, in Klammern Median Sol):

| Messgröße (Wert) | Eröffnung | `aimless` | `default` | `focus` |
|---|---|---|---|---|
| Forschungsvorsprung (16) | Labor | 0 | 2 (70) | 2 (72,5) |
| Fächervielfalt (11) | Labor | 0 | 0 | 0 |
| Expeditionen (24) | Hangar | 8 (49,5) | 8 (50) | 8 (51,5) |
| Eingespielte Crews (20) | Hangar | 8 (82) | 8 (83) | 7 (83) |
| Händlerkäufe (18) | Cantina | 7 (80) | 7 (85) | 6 (83) |
| Stammrunde (20) | Cantina | 0 | 0 | 0 |

Wartungsstand (20 Sole in Folge): in keinem der 72 Runs erreicht, längste Serie im Median 3 Sole. Welches Gebäude die Serie bricht, ist nicht geprüft.

**Eröffnungen, `aimless`, Median an Sol 90:**

| Messgröße | Labor | Hangar | Cantina |
|---|---|---|---|
| Expeditionen | 51 | 45 | 30,5 |
| Händlerkäufe | 16 | 9,5 | 21 |
| Forschungsvorsprung | 10 | 10 | 17 |

Alle drei Pfadgebäude stehen am Ende in jedem Run. Expeditionen liegen nach Labor höher als nach Hangar.

**Abgleich mit der Hypothese (§8.1):**

| Erwartung | Ergebnis |
|---|---|
| Siege höchstens 3 neben M6 | **widerlegt** (`aimless` +5) |
| Median Sieg-Sol 70–80 | erfüllt |
| Schiffsreparatur findet statt | erfüllt (alle Runs) |
| `focus_expedition_mission` wird ausgeführt | **widerlegt** (0 Runs) |
| Expeditionen 24, Hangar, Median 55–75 | **widerlegt** (49,5; 36 fällt um Sol 61) |
| Händlerkäufe 18, Cantina | erfüllt, am oberen Rand (7/8, Median 80) |
| Crews 20 selten vor Sol 90 | **widerlegt** (`aimless` 8/8) |
| Fächervielfalt, Stammrunde selten vor Sol 90 | erfüllt (nie), Erreichbarkeit offen |

**Befunde zum Bot** (Einschränkung aller Werte):

- `focus_expedition_mission` ist nicht kaputt, sondern überflüssig: Die Regel `dispatch_credit_mission` steht davor und fliegt ausschließlich Missionen der Schwierigkeit „normal“, die bereits zählen. Die frühere Annahme, die fehlende Reparatur sei der Grund, war falsch oder unvollständig. Damit zählt auch jede Kurierfahrt für Expeditionen.
- Direkte Forschung geht bei `aimless` fast nur in Geologie und Agronomie (Labor und Hangar: ausschließlich). Die höheren Kenntnisstufen nach Cantina-Eröffnung kommen offenbar über die Cantina (Annahme; Handel steigt ohne direkten Forschungsauftrag). Forschungsvorsprung und Fächervielfalt messen deshalb vor allem die Vorlieben des Bots.
- Für die neuen Ziele gibt es noch keine Bot-Regeln; die `focus`-Werte dazu sind ungezielt.
- Wo gezieltes Spiel nicht schneller ist (Expeditionen, Händlerkäufe), trennt kein Zielwert „ohne Ziel ab Sol 90“ von „gezielt Sol 70–85“.

**Anwendung der Abbruchregel (§6):** Eingespielte Crews fällt nebenbei und ohne Abstand zwischen den Profilen. Es gilt die Alternative **Schwere Einsätze** (10 erfolgreiche Missionen der Schwierigkeit „schwer“, **Annahme**, ungemessen: Der Bot fliegt keine schweren Missionen).


### 9.2 Messung `20261127_m8` — Hypothese (vor dem Lauf notiert)

**Lauf:** wie M7 (72 Runs, Messmodus bis Sol 100). Änderungen gegenüber M7: neue Ziehung (ein Eröffnungsziel), drei neue Langzeitziele, Expeditionen nur „schwer“, neue Fokus-Regeln, `READ COMMITTED`. Zielwerte vorläufig. Gezieltes Spiel ist nur in Runs bewertbar, in denen das Ziel gezogen wurde (je Eröffnung etwa die Hälfte, also kleine Fallzahlen). Alle Erwartungen sind **Annahmen**.

| Größe | Erwartung | Widerlegt, wenn |
|---|---|---|
| Abbrüche durch Deadlocks | keine | mindestens ein Abbruch durch Deadlock |
| Siege `aimless` | 12–18 von 24 | außerhalb |
| Siege `focus` | nicht weniger als `aimless` | weniger |
| Expeditionen 10 „schwer“, Hangar | `aimless` vor Sol 90 höchstens 2 von 8; `focus` (gezogen) mindestens die Hälfte bis Sol 85 | eines davon verfehlt |
| Forschungsvorsprung 16, Labor | `aimless` höchstens 1 von 8; `focus` (gezogen) mindestens die Hälfte | eines davon verfehlt |
| Händlerkäufe 8, Cantina | beide Profile im Median bis Sol 65 (zu leicht) | Median später |
| Fächervielfalt 11, Einsatzbreite 9, Stammrunde 20, jeweils eigene Eröffnung | `aimless` vor Sol 90 höchstens 1 von 8; `focus` (gezogen) mindestens einmal erreicht | `aimless` öfter, oder `focus` nie (dann vermutlich unerreichbar) |

### 9.3 Messung `20261127_m8` — Ergebnis (2026-11-27)

72 von 72 Runs im ersten Durchgang, **keine Abbrüche** (ein Lauf mit 24 parallelen Bots; erster Beleg für `READ COMMITTED`). Alle Zahlen **gemessen**.

**Siege** (zwei gezogene Aufgaben bis Sol 100): `aimless` 14/24 (Median Sieg-Sol 83,5), `default` 20/24 (87,5), `focus` 18/24 (82). Je Eröffnung `aimless`: Labor 4/8, Hangar 3/8, Cantina 7/8.

**Eröffnungsziele** (Runs der eigenen Eröffnung; „gezielt“ = `focus`, Ziel gezogen, kleine Fallzahlen):

| Ziel (Wert) | ohne Zielspiel | gezielt | Urteil |
|---|---|---|---|
| Forschungsvorsprung (16) | 0/8, an Sol 90 Stand 10 | 2/2, Sol 69 | passt |
| Fächervielfalt (11) | 0/8, an Sol 90 Stand 0 | 6/6, Sol 84 | passt, eher spät |
| Händlerkäufe (8) | 4/4 (gezogen), Sol 36,5 | 4/4, Sol 42 | viel zu leicht |
| Stammrunde (20) | 0/8, an Sol 90 Stand 9 | 2/4, Sol 72,5 | erreichbar, eher zu hoch |
| Expeditionen (10, „schwer“) | 0 schwere Erfolge in allen Hangar-Runs | 0/3 | Bot-Lücke |
| Einsatzbreite (9) | höchstens 4 | höchstens 5 | Bot-Lücke |

Nachgerechnet aus denselben Reports (Schwelle: erster Sol, an dem der Wert erreicht war; gezogene Runs, 4 je Profil): Händlerkäufe 14 `aimless` Sol 73 / `focus` Sol 59; 16: 80 (3/4) / 66. Stammrunde 16: `aimless` 0/4 / `focus` Sol 67; `default` 89 (3/4).

**Abgleich mit der Hypothese (§9.2):** erfüllt: keine Abbrüche, Siege `aimless` 12–18, Forschungsvorsprung, Händlerkäufe zu leicht, Fächervielfalt, Stammrunde. Siege `focus` liegen wie erwartet nicht unter `aimless`, aber unter `default` (nicht vorhergesagt). **Widerlegt:** Expeditionen und Einsatzbreite (`focus` nie).

**Ursache der Hangar-Lücke (belegt):** Der Bot kauft nie eine Korvette (`shipToRequest` kennt nur Drohne und Frachter; alle 8 `aimless`- und `focus`-Hangar-Runs besitzen nur diese beiden). Schwere Missionen von Drohne und Frachter verlangen Kenntnisse, die der Bot nach Hangar-Eröffnung meist nicht hat (Konstruktion in 3 bzw. 2 von 8 Runs, Handel in keinem).

### 9.4 Entscheidungen nach M8 (Owner 2026-11-27)

- **Händlerkäufe 8 → 16** und **Stammrunde 20 → 16**. Forschungsvorsprung 16 und Fächervielfalt 11 bleiben. Händlerkäufe 16 fällt nach der Nachrechnung ohne Zielspiel weiterhin vor Sol 90 (um Sol 80).
- **Bot-Nachrüstung Hangar** (#515). Befund aus den M8-Reports: Der Frachterkauf belegte alle drei Hallenplätze, direkte Forschung ging in Hangar-Runs ausschließlich in Geologie und Agronomie. Bei offenem Hangar-Ziel kauft der gezielte Bot jetzt die Korvette und bewertet die Kenntnisstufen, die Missionen freischalten. `aimless` unverändert.
- **Drohnen-Nachkauf behoben** (Owner 2026-11-27, vor der Messung): Bei voller Halle kaufte der Bot wiederholt eine Drohne, die ohne Platz verfiel. Gezählt aus den M8-Reports (ungefähr, Käufe mit wartender Drohne am Sol-Ende): Hangar 21 von 24 Runs, etwa 1350–2060 Credits je Run; Labor 14 von 24, etwa 830–1050; Cantina 2 von 24 (nur `focus`). Jetzt nur noch mit freiem Platz. Das verschiebt den Vergleichswert **aller** Profile.

### 9.5 Messung `20261127_m9` — Hypothese (vor dem Lauf notiert)

Wie M8 (72 Runs, Messmodus bis Sol 100). Zwei Änderungen wirken auf den Vergleich: neue Zielwerte (§9.4) und Bot-Änderungen (Hangar-Nachrüstung, kein Drohnen-Nachkauf). Deshalb sind Unterschiede zu M8 nicht einer Ursache allein zuzuordnen. Alle Erwartungen sind **Annahmen**; gezieltes Spiel nur in gezogenen Runs (kleine Fallzahlen).

| Größe | Erwartung | Widerlegt, wenn |
|---|---|---|
| Drohnen ohne Platz | höchstens eine wartende Drohne je Run | wiederholte Nachkäufe |
| Händlerkäufe 16, Cantina | gezielt Median Sol 60–75; `aimless` Median Sol 70–90 | außerhalb |
| Stammrunde 16, Cantina | gezielt mindestens die Hälfte bis Sol 80; `aimless` vor Sol 90 höchstens 2 von 8 | eines davon verfehlt |
| Siege `aimless`, Cantina | weniger als 7 von 8 | 7 oder mehr |
| Siege `aimless`, Labor und Hangar | nicht weniger als M8 (4 bzw. 3 von 8): mehr Credits | weniger |
| Hangar `focus` (gezogen) | Korvette in mindestens der Hälfte der Runs; schwere Erfolge > 0; Einsatzbreite mindestens 7 | eines davon verfehlt |
| Expeditionen 10, Hangar | `focus` (gezogen) höchstens die Hälfte erreicht: eine Korvette fliegt etwa alle 6 Sole, Erfolgschance „schwer“ 60 % plus Boni | mehr als die Hälfte (dann zu pessimistisch angenommen) |
| `default`, Hangar | kauft die Korvette (wie `focus`), Siege der Hangar-Runs höchstens 2 neben M8 | größere Abweichung |

### 9.6 Messung `20261127_m9` — Ergebnis (2026-11-27)

72 von 72 Runs, Stand `72da40ad` (#515–#517), Messmodus bis Sol 100. Alle Zahlen **gemessen**.

**Siege** (zwei gezogene Aufgaben bis Sol 100; in Klammern M8):

| Profil | Siege | Median Sieg-Sol | Labor | Hangar | Cantina |
|---|---|---|---|---|---|
| `aimless` | 14/24 (14) | 87 (83,5) | 4/8 | 4/8 | 6/8 |
| `default` | 20/24 (20) | 85 (87,5) | 7/8 | 6/8 | 7/8 |
| `focus` | 24/24 (18) | 78,5 (82) | 8/8 | 8/8 | 8/8 |

**Eröffnungsziele** (Runs der eigenen Eröffnung mit gezogenem Ziel; kleine Fallzahlen):

| Ziel (Wert) | `aimless` | `focus` | Urteil |
|---|---|---|---|
| Forschungsvorsprung (16) | 0/2 | 2/2, Sol 69 | passt |
| Fächervielfalt (11) | 0/6 | 6/6, Sol 84 | passt, eher spät |
| Expeditionen (10, „schwer“) | 0/3 | 2/3, Sol 81 | passt |
| Einsatzbreite (9) | 0/5 | 5/5, Sol 78 | passt |
| Händlerkäufe (16) | 4/4, Sol 66 | 4/4, Sol 66 | ohne Zielspiel weiterhin zu leicht |
| Stammrunde (16) | 0/4 | 4/4, Sol 69,5 | passt |

`default` erreichte: Forschungsvorsprung 2/2 (Sol 69), Fächervielfalt 6/6 (86,5), Expeditionen 0/3, Einsatzbreite 4/5 (85), Händlerkäufe 4/4 (76,5), Stammrunde 3/4 (95).

Nachgerechnet aus denselben Reports (gezogene Runs, 4 je Profil): Händlerkäufe 18: `aimless` Median Sol 76 / `focus` 76; 20: `aimless` 86 / `focus` 79.

**Abgleich mit der Hypothese (§9.5):** erfüllt: höchstens eine wartende Drohne je Run, Stammrunde (beide Zeilen), Siege `aimless` Cantina unter 7/8, Labor und Hangar nicht unter M8, Hangar `focus` (Korvette in allen Runs, schwere Erfolge, Einsatzbreite 9 in allen 5 Runs, in denen sie gezogen war), `default` Hangar (Korvette, 6/8 wie M8). **Widerlegt:** Händlerkäufe `aimless` (Median Sol 66 statt 70–90; gezielt 66 erfüllt), Expeditionen (`focus` 2 von 3, mehr als die Hälfte; die Annahme war zu pessimistisch).

**Weitere Beobachtung:** Die allgemeine Aufgabe Kreditreserve fällt auch ohne Zielspiel früh (`aimless` 15 von 16 gezogenen Runs, Median je Eröffnung Sol 43–62).

**Einschränkung:** Gegenüber M8 wirken Zielwerte und Bot-Änderungen gemeinsam; Unterschiede sind nicht einer Ursache allein zuzuordnen.

**Befund Händlerkäufe:** Die Bot-Regel `buy_merchant_item` gilt für alle Profile und kauft jedes bezahlbare Angebot, billigstes zuerst (ausdrücklich auf diese Aufgabe ausgelegt). Auch `aimless` spielt das Ziel also gezielt; der fehlende Abstand zwischen den Profilen ist deshalb eine Eigenschaft des Bots, keine belegte Balance-Aussage.

**Offen (Owner):** Händlerkäufe — (a) Kaufverhalten des Bots ohne Zielspiel zurücknehmen und neu messen, (b) anderes mittelfristiges Cantina-Ziel (§6), (c) Wert 20 mit dünnem Abstand (`aimless` 86 / `focus` 79); Kreditreserve; ob `default` mit 20/24 (Ziel etwa 70 %) Anlass für weitere Änderungen ist.


## 10. Entscheidungen und Vorschläge 2026-11-28

### 10.1 Owner-Entscheidungen (fest)

1. **Schwierigkeit:** Roguelite-Prinzip. Ein ungezielt spielender Anfänger schließt einen Run fast nie erfolgreich ab; erster Erfolg frühestens im dritten Run. Nicht „Hardcore“. Ersetzt die früheren Zielquoten (`aimless` etwa 50 %).
2. **„Ungezielt“** heißt: Der Spieler liest die Zielkarten, weiß aber nicht, wie man sie klug erreicht.
3. **Expertenstab** (`task_senior_advisors`) kommt aus `run.task_pool`. Definition, Zählung und Texte bleiben (laufende Runs, umkehrbar).
4. Kreditreserve schwerer: Zustimmung. Die Idee „alle Kosten erhöhen“ war eine Vermutung zur Prüfung.

**Folge aus 2:** Ein Bot, der die Kreditreserve ignoriert, bildet niemanden ab; `aimless` spart weiter (Owner 2026-09-30). `aimless` ist nur bei Kreditreserve und Handelspartner ein „Kartenleser“; seine niedrigen Quoten bei den übrigen Zielen belegen unter dieser Deutung wenig. Jedes Ziel braucht eine naive und eine geübte Bot-Regel (Vorschlag).

**Offen (Owner):** messbare Regel (Vorschlag: naives Spiel erfüllt jedes Ziel in höchstens 1 von 4 Runs, in denen es gezogen war); Sol-Fenster; Kreditreserve ersetzen oder behalten; zweites mittelfristiges Ziel; Handelspartner.

### 10.2 Ziehungen nach der Entfernung (gerechnet)

Allgemein: mittelfristig Kreditreserve; langfristig Ingenieursleistung, Selbstversorgung, Kolonieblüte.

| Eröffnungsziel | Paare allgemeiner Ziele (vorher) |
|---|---|
| Labor mittel, Hangar mittel | 6 (10) |
| Cantina mittel | 3 (6) |
| jedes lange Eröffnungsziel | 3 (4), Kreditreserve immer |
| Ziehungen je Eröffnung: Labor, Hangar, Cantina | 9, 9, 6 (14, 14, 10) |

**Hypothese für die nächste Messung (gerechnet/Annahme):** Die Siege sinken, aber weniger, als „Expertenstab an 10 von 14 `aimless`-Siegen beteiligt“ nahelegt, weil die Kreditreserve nach einem mittleren Eröffnungsziel häufiger gezogen wird und für Sparer leicht bleibt.

### 10.3 Befunde aus M9 (nachgerechnet)

- Kreditreserve ohne Ziehung: in 0 von 8 Runs je Profil nebenbei erfüllt (längste Serie `aimless` 12). Die frühere Aussage „fällt auch ohne Zielspiel früh“ (§9.6) misst das Sparen des Bots.
- Expertenstab `focus`: mit Kreditreserve 0/5, mit Selbstversorgung ohne Reserve 1/3, ohne beide 4/4. Die Umkehrung war ein Bot-Effekt.

### 10.4 Vorschläge des game-designer (nicht entschieden)

| Vorschlag | Inhalt | Kennzeichen |
|---|---|---|
| Preise erhöhen | abgeraten: Käufe sind aufschiebbar; Faktor 1,3 verzögert die Reserve um grob 5 Sole | gerechnet, grob |
| A1 Reserve nur bei voller Besetzung | wenig Trennung | Annahme |
| **A2 „Nexus-Vorschuss tilgen“** (empfohlen, ROADMAP R21) | Zähler; Schuld 3000, Ablöse 9000 Credits in Raten zu 1000 | Werte Annahme |
| A3 „Selbst verdient“ | braucht neue Erfassung der Einnahmen | Annahme |
| **B1 Nexus-Lieferauftrag** (empfohlen) | Teillieferungen, z. B. 400 Regolith, 300 Organika, 60 Werkstoffe; Kategorie nicht `economy` | Werte Annahme |
| B2 Wartungsstand | Serie 10 statt 20; M7 Median längste Serie 3 | Annahme / gemessen |
| B3 Vorratslager | Geduld genügt | Annahme |
| Kolonieblüte | Serie 12 → 16 | aus M9 nachgerechnet |
| Ingenieursleistung | 32 → 36, vorher aus M9-Reports prüfen | Annahme |
| Handelspartner | durch „Vermittler“ ersetzen (§7); „alles kaufen“ ist die naive Lösung | Annahme |

Reihenfolge laut Vorschlag: B1-Mengen und B2-Serien aus allen 72 M9-Runs nachrechnen, dann zweites Ziel bauen und messen, dann A2; je Messung ein Hebel.

### 10.5 Owner-Entscheidungen zu den Vorschlägen (2026-11-28)

1. **„Nexus-Vorschuss tilgen“** (A2) ersetzt die Kreditreserve.
2. Zweites allgemeines mittelfristiges Ziel wird der **Nexus-Lieferauftrag** (B1); Mengen vorher aus M9 nachrechnen.

Reihenfolge: Lieferauftrag bauen und messen, dann A2; je Messung ein Hebel. Die Punkte „Kreditreserve“ und „zweites Ziel“ unter „Offen“ in 10.1 sind damit erledigt.

## 11. Verschärfung dreier Eröffnungsziele (Owner, 2026-11-29)

**Maßstab (Owner):** Der Bot `aimless` steht für den Anfänger, der die Karten liest, aber keinen Plan hat. `default` steht für den Spieler im dritten oder vierten Run: darf gelegentlich gewinnen, deutlich seltener als heute.

| Ziel | alt | neu [A] | Anlass: Erfüllungssol gezogener Runs, M11/M12 [g] |
|---|---|---|---|
| Stammrunde | 16 | 18 | `default` 90, `focus` 48 |
| Fächervielfalt | 11 | 13 | `default` 83, `focus` 69 |
| Forschungsvorsprung | 16 | 18 | `default` 69, `focus` 67: reine Nacheichung, kein Abstand erwartet |
| Handelspartner | 16 | 16 | kein Wert trennt die Bots (Kaufregel aller Profile, §9.6) |

Aus alten Berichten sind höhere Werte nicht ablesbar: Nach Erfüllung arbeitet der Bot nicht weiter auf das Ziel hin, und nicht gezogene Runs verfolgen das Geschwisterziel.

### Messung M13: Hypothese (vor dem Lauf)

Batch `20261129_m13`, 144 Runs wie M11. Vergleich: `aimless`/`default` gegen M11, `focus` gegen M12. Hangar-Runs enthalten kein geändertes Ziel und dienen als Rauschkontrolle. Alle Erwartungen [A]:
- Stammrunde, Fächervielfalt: `focus` erfüllt mindestens zwei Drittel der gezogenen Runs, Median Sol 70–90; `default` deutlich seltener als `focus`.
- Forschungsvorsprung: `default` und `focus` etwa gleich, seltener als bisher.
- Siege `default` unter 31/48, `focus` unter 41/48; `aimless` etwa unverändert (8/48).

### Messung M13: Ergebnis (2026-11-29) [g]

144 von 144 Berichten, Ziehungen wie M11/M12. Alt = M11 (`aimless`, `default`) und M12 (`focus`).

| Profil | Siege alt → neu | davon bis Sol 85 | alle 3 Ziele erfüllt (neu) |
|---|---|---|---|
| `aimless` (Anfänger) | 8/48 → 13/48 | 5 → 7 | 1/48 |
| `default` | 31/48 → 30/48 | 11 → 12 | 8/48 |
| `focus` | 41/48 → 40/48 | 24 → 19 | 20/48 |

| Ziel (erfüllt/gezogen, Median Sol) | `default` | `focus` | Hypothese |
|---|---|---|---|
| Stammrunde | 7/8 (91) → 3/8 (91) | 8/8 (48) → 8/8 (64) | teilweise: Abstand getroffen, Median unter 70 |
| Fächervielfalt | 9/9 (84) → 9/9 (90) | 9/9 (70) → 9/9 (76) | kein Abstand: verfehlt |
| Forschungsvorsprung | 7/7 (70) → 7/7 (76) | 7/7 (68) → 7/7 (73) | seltener erwartet: verfehlt, nur später |

Hypothese „`aimless` etwa unverändert“ verfehlt (8 → 13), aber nicht der Änderung zuzuordnen: Die Zugewinne liegen in Cantina-Runs (3 → 8 von 16), mit gezogenem Handelspartner 3 → 6 (kein geändertes Ziel enthalten), mit Stammrunde 0 → 2, wobei `aimless` die Stammrunde nie erfüllt. `default` Cantina fiel 11 → 7.

Rauschen: Gleiche Seeds laufen auseinander; in der Kontrolle M11 → M12 (`focus` ohne Ratenziel) Cantina ab Median Sol 15, Labor 70, Hangar 65. In den 48 Hangar-Runs von M13 kippten 9 Ziele (5 dazu, 4 weg). Siegänderungen von wenigen Runs je Eröffnung sind nicht belegbar.

Siege von `aimless` (13) nach beteiligtem Ziel: Handelspartner 6, Darlehen 6, Kolonieblüte 5, Ingenieursleistung 4, Selbstversorgung 4, Lieferauftrag 2. Darlehen erfüllt: Hangar 10/11, Labor 7/11, Cantina 1/7; Cantina: Handelspartner 7/8, Kolonieblüte 6/6.

Folgerung: Nur die Stammrunde trennt durch den höheren Wert.

Nachtrag 2026-11-29, Ursache der Abweichungen: Die Cantina-Besetzung je Sol (`CantinaPresenceService::cast`) und zwei Textauswahlen der Gespräche (`PathDepthService`) hingen an Datenbank-Nummern (Verstoß gegen die Regel in `RunSeed`). Mit parallelen Bot-Runs liefen gleiche Seeds deshalb auseinander. Behoben, mit Tests für diese zwei Stellen; Bestätigt mit Doppelläufen (`aimless`, Cantina, bis Sol 35, Seeds 1–8): einzeln, parallel und in umgekehrter Reihenfolge Aktion für Aktion gleich; ganze Runs und andere Eröffnungen zeigt die nächste Messung. Folge: Wer sitzt, ändert sich gegenüber M13, M13 ist nicht mehr direkt vergleichbar.

### Offen (Owner)

Innerhalb der heutigen Regeln: Handelspartner (Kaufverhalten des Bots, §9.6), Darlehensrate 1200, Messmethode (mehr Seeds oder Ursache der Abweichung suchen). Regeländerungen (vorher game-designer), falls das nicht reicht:

Nachgerechnet aus M13 [n] (Messmodus ohne Run-Ende durch Sieg, Bot-Verhalten unverändert angenommen):

| Siegregel | `aimless` | `default` | `focus` |
|---|---|---|---|
| 2 von 3 bis Sol 100 (heute) | 13/48 | 30/48 | 40/48 |
| 2 von 3 bis Sol 85 | 7/48 | 12/48 | 19/48 |
| 3 von 3 bis Sol 100 | 1/48 | 8/48 | 20/48 |


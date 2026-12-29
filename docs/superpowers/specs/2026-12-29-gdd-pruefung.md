# GDD-Prüfung vom 2026-12-29: Grundlage für die Neufassung

**Auftrag (ROADMAP „Als Nächstes“):** Das GDD neu fassen: nur geltende Regeln in Prosa, ohne Technik, Historie und Zahlen (ADR 0004). Die alte Fassung kommt vollständig nach `docs/gdd/`-Archiv, auch §13.7. Danach `docs/gdd/techtree.md` und `docs/gdd/onboarding.md` nachziehen; `entity-chips.md` und `progressive-discovery.md` auflösen.

Die Befunde stammen aus zwei Agentenprüfungen gegen den Code. Nachgeprüft sind Start, Harvester, Baukosten, Ausbau der Kommandozentrale, Corvans Angebot, Recycling und Siegregel; den Rest beim Einarbeiten am Code gegenlesen. Zeilennummern gelten für den Stand vom 2026-12-29, deshalb von unten nach oben arbeiten.

## Entscheidungen (Owner 2026-12-29)

1. Ein Sieg zählt vor jeder Niederlage im selben Sol. **Umgesetzt.**
2. Die Leitstelle gibt Material nur bei echtem Stufenverlust zurück. **Umgesetzt.** Offen: Soll Vernachlässigung auf Stufe 1 Folgen haben? Heute ist das Gebäude danach gratis wieder ganz.
3. Corvan verkauft nur noch ein AP-Paket. **Umgesetzt.**
4. Der Run endet beim zweiten Ziel; „3 von 3“ aus dem GDD streichen.
5. Die Uplink-Station braucht keine eigenen Stufen der Kommandozentrale, die allgemeine Regel genügt.
6. Run-Schwierigkeit, Schiffe bei Corvan, Kolonisten-Ausbildung und die ausführliche Ergebnisseite stehen im Ideenpool; im GDD streichen.

Schon vorher entschieden: Alle Kolonisten essen (T36, noch nicht gebaut). Das Schiff auf Nexus-Kredit kommt wie im Code zum nächsten Sol, solange nichts anderes entschieden ist.

## GDD-Prüfung Teil 1 (Zeilen 1–1656, `docs/gdd/techtree.md`, `docs/gdd/entity-chips.md`)
Stand: Worktree `(Arbeitsordner vom 2026-12-29)` inkl. uncommitteter Änderungen. Nichts geändert.
Pfade: Regeldateien ohne Pfad = `game/src/rules/`; `buildings.ts`, `game.ts`, `knowledge.ts` = `game/src/data/config/`. „tt“ = techtree.md.

### Gesamturteil
Der Kern des GDD stimmt (Gebäude-Voraussetzungen, Pfad-Schranke, Gefahrenzonen, Bergung, Verhandeln, Cantina-Besetzung, Rückbau). Falsch sind vor allem Kartenaufbau, Startsituation, Begegnungen, Baukosten und Händler-Angebot; mehrere Stellen widersprechen sich im GDD selbst. Dazu kommen viel PHP-Technik, Historie und erledigte offene Punkte, die ersatzlos weg können.

### A. Falsche Regeln (alle am Code belegt)
| Zeile | Steht dort | Richtig | Beleg | Ersatztext |
|---|---|---|---|---|
| 335; tt §11.5-Tabelle | Regolith wird beim Abschluss des Ausbaus abgezogen | fällig mit dem ersten AP der Stufe | actions.ts:277-287 | „Der Regolith einer Stufe ist mit dem ersten investierten AP fällig.“ |
| 690, 839, 840 | Errichten kostet halbe Levelup-Kosten; AP steigen mit dem Level | gleiche AP je Stufe, auch für Stufe 1; nur die CC steigt | economy.ts:477-482, actions.ts:281 | „Jede Stufe eines Gebäudes kostet gleich viele AP; nur die Kommandozentrale wird teurer.“ |
| 102, 428, 554 | immer drei volle Ringe | Ring 1–2 voll, Ring 3 teilweise, dazu Ausläufer bis Ring 4 (widerspricht auch 468) | map.ts:7,109-155 | „Die Karte ist ein Kern aus vollen Ringen mit unregelmäßigen Ausläufern.“ |
| 454, 542 | CC-Startposition zufällig | CC immer in der Mitte (so auch 507) | newRun.ts:25-48, actions.ts:163 | „Die CC steht in der Kartenmitte; zufällig ist das Gelände darum.“ |
| 450, 483 | erstes Ressourcenfeld garantiert in Ring 1; Lücken in den inneren Ringen | Ring 1 ist leer und erkundet, Ring 2 ohne Regolith, zwei bekannte Vorkommen in Ring 3 | map.ts:60-67,109-129, newRun.ts:25-43 | „Um die CC liegt freies, erkundetes Bauland. Zwei Vorkommen weiter außen sind von Anfang an bekannt.“ |
| 473 | CC-Ausbau erkundet keine Felder | deckt die neuen Koloniezonen-Felder auf (so auch 460) | actions.ts:312-317 | „Der CC-Ausbau erweitert die Koloniezone und deckt deren neue Felder auf.“ |
| 428, 487, 1296, 1624 | Run-Schwierigkeit steuert Felder, Sturm, Preise; Feldtypen „Reicher Erzknoten“, „Organik-freies Terrain“ | es gibt weder Schwierigkeit noch diese Typen | newRun.ts:45, map.ts:60-67, encounters.ts:347-357, merchant.ts:84-89 | streichen (Frage 5) |
| 503 | Beispiel Meteoriteneinschlag | nur Sturm, Instabilität, Krankheit | encounters.ts:414-426 | „z. B. ein Sturm“ |
| 735; tt Balance-Notiz | Umzug kostet einen Sol Förderung | kein Ausfall, nur AP nach Entfernung (so auch 297/299) | actions.ts:215, tick.ts:45,55,76 | „Der Umzug kostet AP je Feld Entfernung, aber keine Förderung.“ |
| 173 | Gebäude und Kenntnisse verfallen; Reihenfolge der Phasen | nur Gebäude. Reihenfolge: Hangar-Lieferungen, Nexus-Importe, Hand-Bergung, Missionen, Verfall, Produktion, Versorgung, Begegnungen, Wohnraum, Vertrauen, Credits, Unterhalt, Cantina, Händler, Run-Prüfung | tick.ts:24-34,230-248, actions.ts:520-525 | Tabelle auf diese Reihenfolge kürzen |
| 291 | Hunger-Malus eskaliert mit der Dauer; Start ohne Organika | richtet sich nach dem Anteil Unversorgter; kleiner Startvorrat vorhanden | tick.ts:153-158, newRun.ts:72 | „Je größer der Anteil unversorgter Kolonisten, desto stärker sinkt das Vertrauen.“ |
| 357 | Leitstelle: drei Effekte | vierter: dämpft den Zustandsverlust beschädigter Gebäude im Sturm | encounters.ts:307,315, buildings.ts:348 | Effekt ergänzen |
| 376-380; tt | eigene CC-Stufen für Uplink 2 und 3 | nur die allgemeine Regel gilt | actions.ts:261-263, buildings.ts:356 | Frage 1 |
| 384 | Uplink kostet Regolith und Credits | nur Regolith | economy.ts:485-489, buildings.ts:361 | „kostet Regolith“ |
| 761 | Verteidigung ab Hangar Stufe 2 | hängt an der Leitstelle | reference.json (research 96), knowledge.ts:77 | „ab Leitstelle“ |
| 869 | Start ohne Wohnhabitat, erster Schritt ist eines zu bauen | CC, Harvester und ein Wohnhabitat stehen, leicht beschädigt | newRun.ts:7-22,47 | „Die Kolonie startet mit CC, Harvester und einem Wohnhabitat, alle leicht beschädigt.“ |
| 917, 939 | Code addiert noch Kenntnis-Anteil zum Wohnraum | längst entfernt | economy.ts:440-445, game.ts:305-313 | streichen |
| 844, 955 | CC ausbauen hilft gegen Wohnraummangel | CC zählt fest, nur Wohnhabitate helfen (so auch 867) | economy.ts:440-445 | „Wohnhabitat bauen oder ausbauen“ |
| 1023 | Hangar hat Instanzen | eine Halle mit Buchten | reference.json is_instanced 0 | „Instanzen (Wohnhabitat)“ |
| 1030 | sinkendes Vertrauen → mehr Verfall | Vertrauen wirkt nur auf AP | tick.ts:24-34, ap.ts | „… → weniger AP → weniger Reparatur“ |
| 1135 | Schiff auf Nexus-Kredit sofort da | dockt beim nächsten Sol-Wechsel an | hangar.ts:81-92,119,242-247 | „Schiff zum nächsten Sol“ (Frage 7) |
| 1138, 1152, 1463, 1632 | Corvan verkauft Schiffe | nicht im Angebot; ein Gratis-Schiff kommt nur von Dax | game.ts:1109-1120, cantinaActions.ts:180-182 | streichen (Frage 6) |
| 1227 | Organika = Basis − (Level über Schranke − 1) | schon die erste Stufe darüber senkt den Bedarf | hangar.ts:153-162 | „Jede Hangar-Stufe über der Voraussetzung senkt den Proviant je Sol, bis zu einem Mindestwert.“ |
| 1280, 1286-1288 | gepflegtes Gebäude übersteht fast alles; kritisch = evtl. Stufen- oder Instanzverlust | nur gepflegt **und** gesichert; ungesichert zählt eine Schwere schlechter; kritisch = Zustand null und eine Stufe weniger (nie unter Stufe 1), nie Instanzverlust | encounters.ts:305-319, levelDown.ts:17-19 | „Zustand und Sicherung entscheiden gemeinsam. Kritisch getroffene Gebäude verlieren ihren ganzen Zustand und eine Stufe, nie das Gebäude.“ |
| 1321-1323 | jedes Ereignis 1 Sol vorher angekündigt | nur der Sturm, mehrere Sole vorher (1274 richtig) | encounters.ts:321-323,347-412 | „Nur Stürme kündigen sich an, mit einigen Solen Vorlauf.“ |
| 1330, 1333 | Cooldown und Krankheit als Ereignis noch offen | beides vorhanden | encounters.ts:386,418-422 | streichen |
| 1464 | 0–2 Gäste, 2–4 Sole | Zahl hängt am Konsul-Rang, Dauer an der Cantina-Stufe | cantina.ts:103 | so formulieren, ohne Zahlen |
| 1554, 1562 | Werkstoff-Neigung allgemein | nur bei höchstem Konsul-Rang und nur in Corvans Ankauf | merchant.ts:39-42 | einschränken |
| 1566 | „Heute stacken … künftig gilt“ | umgesetzt | trade.ts:24-41, cantinaActions.ts:62-67 | nur die Regel im Präsens |
| 1620 | 3–4 Items | immer gleich viele | game.ts:1089, merchant.ts:24-31 | „ein kleines, festes Angebot“ |
| 1630-1631 | AP-Paket eines Typs bzw. für ein Ziel | beide füllen den gemeinsamen Pool des laufenden Sols | merchant.ts:114-117 | „AP für den laufenden Sol“ (Frage 2) |
| 1634 | Credits-Notfallkredit | gibt es nicht | game.ts:1109-1120 | streichen |
| 259 | Credits aus Handel nur durch Organika an Corvan | Gäste kaufen gelegentlich auch Regolith | cantina.ts:67-70 | ergänzen |
| 85, 92-93, 111 | ein Sol je Kalendertag | der Spieler beendet den Sol selbst (so auch 136) | actions.ts:520 | „Der Sol endet, wenn der Spieler ihn beendet.“ |
| 126 / 140 | Sol beginnt bei 1 / Zähler bei 0 | Anzeige beginnt bei Sol 1, intern bei 0 | newRun.ts:1,55, game/src/api/shell.ts:219 | nur „Ein Run beginnt mit Sol 1.“ |
| 327, 647, 967 | „drei Achsen“ (nennt vier); „Ratssubvention“; Verweis „Supply-Cap-Quellen“ | – | GDD selbst | „vier“; „Nexus-Subvention“; Verweis auf §10 der game-reference |

**techtree.md zusätzlich:** Harvester max. 1 statt 2 (buildings.ts:106-107) und ohne CC-Bedingung; Hangar ist eine Halle; Krankenstation ab CC 3 statt 2, Leitstelle ab CC 2 statt 3; Cantina braucht kein Wohnhabitat (alles reference.json); Beraterplätze = CC-Stufe, höchstens vier, eigenes Pfadgebäude muss stehen (actions.ts:365-372, game.ts:429); Korvette leistet Schutzdienst statt zu kämpfen; Bauabbruch ist umgesetzt (colonyActions.ts:73-74); Rastertabelle weicht durchgehend von reference.json ab; Zeile 3 „Übersicht + Forschung“ ist falsch, Forschen läuft im Labor; Zeile 19 muss auf §11.5 zeigen; Spalte „AP-Typ“ und zweiter Harvester entfallen.

### B. Streichen oder kürzen
| Zeilen | Grund | Was bleibt |
|---|---|---|
| 57 | alter Techstack | „Läuft offline im Browser.“ |
| 128, 138-166, 179 | Zähler, Artisan, Umsetzung | „Die Sol-Nummer zählt je Run.“ |
| 299-303 | Harvester-Nachträge | ein Absatz mit der Regel |
| 351, 368, 386, 405, 795, 887, 891, 1146, 1560 | TODOs und Ideen (795 erledigt: Karte zeigt den Zuwachs, gains.ts `rows`) | gültige Ideen in den Ideenpool |
| 409-420, 544-561, 766-768, 799-805 | Datenbank, Schema, Config | ein Satz zu gestuft/mehrfach baubar |
| 475-479, 599, 654, 660, 668-670 | Historie, offene Punkte | – |
| 931-949, 1043-1071 | PHP-Config, GameTick, Migration | „Kenntnisse und Schiffe verfallen nicht mit der Zeit.“ |
| 990-994, 1026-1030 | lange Herleitung | die Regel |
| 1083, 1088-1089, 1102, 1110-1112 | Status, Burnout-Historie | höchstens eine Zeile |
| 1159-1168, 1254-1266 | UI-Tabellen, Alpine/PicoCSS | – |
| 1172, 1186, 1190, 1222, 1240, 1246-1252 | Status- und Balance-Notizen | – |
| 1302-1315, 1327-1333 | „Status quo vor dieser Entscheidung“, erledigte Punkte | – |
| 1388-1389, 1410, 1431-1435 | Nachträge, Dopplung | – |
| 1412-1429 | Kolonisten-Ausbildung gibt es nicht | in den Ideenpool |
| 1476-1480, 1491-1495, 1512, 1516, 1532, 1604-1606, 1614 | Iterations-Umfang, PHP-Sprachdateien | – |
| tt: Rastertabelle, „Implementierungshinweise (Blade/JS)“, Balance-Bedenken | falsch bzw. veraltet | Verweis auf `game/src/data/reference.json` |
| entity-chips.md ganz | laut eigenem Kopf seit 2026-12-23 überholt, nur Blade/Alpine/PHP | löschen, Link in GDD 43 entfernen |

### C. Kleine Einzelstellen
- **Technikreste:** 291, 297-298, 307, 327, 379, 411, 418, 476, 495-496, 523, 623, 630, 731, 745, 1010, 1150-1154, 1236, 1244, 1457, 1483, 1520, 1581, 1633.
- **AP-Typen trotz eines Pools** („Bau-AP“, „Navigation-AP“): 73, 75, 434, 461, 469, 885, 1032, 1094, 1180, 1186, 1230, 1261, 1516 → nur „AP“.
- **„Supply“ statt „Kolonisten/Wohnraum“:** 822, 903, 911.
- **Konkrete Zahlen:** 185, 273-289, 303, 380, 428, 450, 694, 1015-1021, 1102, 1220, 1240, 1246, 1464, 1509, 1620, 1630.
- **Owner-Daten und Kürzel** (A13, T59, T60, F2, „Owner 2026-…“): durchgehend entfernen.
- **Tote Anker in `docs/game-reference.md`:** 196 `ressourcen-startwerte`, 242 `werkstoff-preise`, 331 `gebäude-baukosten`, 803 `ressourcenproduktion`, 1051 `verfall-und-decay-raten`, 1408 und 1550 `kenntnisse-7-…` (Überschrift heißt „6. Kenntnisse (7) …“).
- **Andere Verweise:** 30 (Anker passt nicht zu „13.1 Ein gemeinsamer AP-Pool“), 1184 (§4 → §4a), 1194 (§12 → §13), 1002-1008 (doppelte Überschrift).
- **Verunglückte Sätze:** 660 (Ende), 1026, 1380, 1388.

### Was fehlt
- Startsituation im Ganzen; die Startcredits sind ein Nexus-Darlehen (newRun.ts:47,59,66).
- Der Harvester steht zu Beginn auf leerem Feld neben der CC und fördert nichts, bis er umzieht (newRun.ts:47, tick.ts:56-58). Das ist die wichtigste erste Handlung.
- Platzieren kostet AP, die schon auf Stufe 1 zählen (actions.ts:198,229).
- Auch ein noch ungeklärtes Signal sperrt ein Feld zum Bauen (actions.ts:171).
- Nicht bezahlter Unterhalt wird Nexus-Schuld (tick.ts:217-223); steht evtl. in §13+, bitte mit Teil 2 abgleichen.

### Fragen an den Owner
1. **Uplink:** Sollen Stufe 2 und 3 eigene CC-Stufen verlangen? Empfehlung: nein, die allgemeine Regel genügt.
2. **Gezieltes AP-Paket bei Corvan:** Es hat kein Ziel und unterscheidet sich nur in Preis und Menge. Empfehlung: streichen.
3. **Recycling der Leitstelle (Stufe 3):** Es zahlt auch, wenn ein Gebäude auf Stufe 1 auf null fällt, obwohl keine Stufe verloren geht; das Gebäude bekommt dabei gratis vollen Zustand (levelDown.ts:17-36). Empfehlung: nur bei echtem Stufenverlust zahlen. Soll Vernachlässigung auf Stufe 1 überhaupt Folgen haben?
4. **Versorgung:** Essen alle Kolonisten (Zielregel im GDD, ROADMAP T36) oder nur die beschäftigten (Code, tick.ts:102-105)? Empfehlung: eine der beiden Regeln festlegen, das GDD nennt dann nur diese.
5. **Run-Schwierigkeit:** Empfehlung: aus dem GDD in den Ideenpool.
6. **Schiffe bei Corvan:** Empfehlung: ebenso in den Ideenpool.
7. **Schiff auf Nexus-Kredit:** „sofort“ oder „nächster Sol“? Empfehlung: nächster Sol, wie im Code.

Nebenbefund, kein GDD: Kommentare in game.ts:1152-1154 (Phase 1 bis Sol 15–20, neu 8–12) und game.ts:351-354 sind veraltet.

### Nicht geprüft
- Oberfläche: `frontend/src` nicht gelesen, aus `game/src/api` nur Techtree, Kolonie und Kartenwerte. Ungeprüft sind daher Aussagen zu ausgegrauten Missionen (1220), Handelsdialog (1576), Countdown (745), Karussells und Hinweisen (1325).
- `objectives.ts` und `advice.ts` nicht gelesen; Zahlen in game-reference.md nicht gegen die Config geprüft, nur ihre Überschriften.
- Alles aus Codelesen, nichts im laufenden Spiel nachgestellt. Zeilennummern gelten nur für den jetzigen Stand; beim Einarbeiten am besten von unten nach oben vorgehen.

## GDD-Prüfung Teil 2 (§13–§19, onboarding.md, progressive-discovery.md)

Stand 2026-12-29, Arbeitsordner `(Arbeitsordner vom 2026-12-29)` inkl. uncommitteter Änderungen. Es wurde nichts geändert. Belege relativ zu `game/src/`, Zeilen ohne Dateiname = `docs/GDD.md`.

### Gesamturteil
Die Kernregeln (gemeinsamer AP-Vorrat, AP-Deckel, Vertrauensstufen, 2-von-3-Ziele, Nexus-Kontrollpunkte, Sanktionswahl) stimmen mit dem Code überein. Falsch oder veraltet sind vor allem Einzelregeln rund um Sieg, Harvester, Entlassung und Reparatur sowie die Beschreibungen von Dashboard, Ergebnisseite und Nexus-DB. §13.7 gehört ins Archiv, und die Kapitel zu Schema und Implementierung können weg. `progressive-discovery.md` beschreibt überwiegend nicht Gebautes.

### Tabelle A – Falsche Regeln
Alle Zeilen sind am Code gelesen, nicht im Spiel ausprobiert.

| Zeile | Steht dort | Richtig ist | Beleg | Ersatztext |
|---|---|---|---|---|
| 1691 | Regolith wird erst beim Abschluss abgezogen | Platzieren kostet sofort voll; bei weiteren Stufen fällt Regolith mit dem ersten AP an. 2217 widerspricht 1691. | rules/economy.ts:59-63, actions.ts:240, 277-286 | „Regolith wird beim Platzieren voll bezahlt, bei jeder weiteren Stufe mit dem ersten investierten AP.“ |
| 1751, 1843, 2075, 2218 | Koloniereife-Rabatt, Staffelkosten f(L), Kostenklassen „geplant“ | Vom Owner gestrichen | Owner 2026-12-29, ROADMAP „Doku“ | ersatzlos streichen |
| 1888 | Berater-Slots nach Fertigstellung | Reihenfolge nach Sol der Platzierung, bei Gleichstand nach Gebäude-ID | api/advisors.ts:32-34, rules/run.ts:53-62 | „Die Slots öffnen in der Reihenfolge, in der die Pfadgebäude platziert wurden.“ |
| 1913–1918 | Entlassener Berater wird arbeitslos oder handelbar | Er verschwindet, Rang und Dienstzeit sind weg. Neu einstellen kostet wieder, beginnt auf Rang 1 und geht nicht im selben Sol. | rules/actions.ts:360-402 | „Wer entlassen wird, ist fort. Eine Neueinstellung beginnt auf dem untersten Rang, frühestens im nächsten Sol.“ |
| 1763–1781 | Dashboard mit Instandhaltungsanteil, Restzeit, Restertrag, Konzessions-Prognose; „welcher AP-Pool“ | Nichts davon gebaut; es gibt nur einen Pool. Die Wartungsliste zeigt nur dringende Gebäude. | command-center/+page.svelte 233-570, api/commandCenter.ts:220 | „Die Kommandozentrale zeigt Aufgaben, Nexus-Lieferung, Sturmfront, Versorgung, Schulden und Rate, Zulage, dringende Wartung, letzte Sol-Bilanz, Berater und Vertrauensereignisse.“ |
| 1977–1982 | Raumfahrer mit eigenem Navigations-Pool | Ein gemeinsamer Vorrat | rules/ap.ts | streichen |
| 2171 | Reparatur: feste Menge Regolith und AP | Ein Klick kostet wenig AP und stellt mehrere Zustandspunkte her. Stufenverlust setzt den Zustand auf voll und fällt nie unter Stufe 1. | rules/economy.ts:65-71, levelDown.ts:17-19 | „Reparatur läuft in kleinen Schritten. Ein Stufenverlust setzt den Zustand zurück, die erste Stufe bleibt immer.“ |
| 2186–2192 | Bedarfskette Phase 1 ohne Uplink-Station | Die Uplink-Station ist Abschlussbedingung; die Summe ist zu niedrig | rules/run.ts:46, config/buildings.ts:357-361 | entfällt mit §13.7 |
| 2276 | Schiffe als Vertrauensquelle | Quellen: Grundwert, Gebäude, Kenntnisse, Ereignisse, Hunger | rules/tick.ts:161-175 | „Schiffe“ streichen (auch `GLOSSAR.md` prüfen) |
| 2298 | Untere Hälfte der Vertrauensskala praktisch unerreichbar | Rechnerisch erreichbar, seit Hunger nach Anteil der Unversorgten wirkt. In M17 fiel das Vertrauen nie unter 40. | rules/tick.ts:153-157, CHANGELOG 191 | „Die unteren Stufen erreicht nur, wer große Teile der Kolonie hungern lässt.“ |
| 2352 | Grenze „eine Zulage pro Sol“ fehlt noch | Ist eingebaut | rules/colonyActions.ts:60 | „Pro Sol ist eine Zulage möglich.“ |
| 2383 | Optionaler Deckel für Ereignis-Vertrauen | Der Wert steht auf leer und wird nur angezeigt, nie angewendet | config/game.ts:799, rules/tick.ts:135-151 | streichen |
| 2487 | Harvester produziert ab Start sofort | Er steht auf leerem Boden und liefert erst nach dem Umzug auf ein Vorkommen | rules/newRun.ts (Startgebäude), de.json:227 | „Der Harvester steht bereit, fördert aber erst auf einem Vorkommen.“ Ergänzen: Wohnhabitat steht, Startgebäude sind abgenutzt. |
| 2515 | Aufgaben messen noch alte Fassungen | Alles umgesetzt | rules/objectives.ts:49-106 | streichen |
| 2527 | Neutrale mittlere Aufgabe nur „Darlehensablösung“ | Zwei: Darlehen ablösen, Nexus-Lieferauftrag. Die Zahl der Fokus-Aufgaben in 2527 und 2528 widerspricht sich. | config/game.ts:923, 1013 | „Neutral sind Darlehensablösung und Nexus-Lieferauftrag.“ |
| 2530, 2554 | Zielwert je Eröffnung, Bestätigung offen | Überholt: Die Forschungsaufgabe wird nur bei Labor-Eröffnung gezogen | config/game.ts:949-955 | streichen |
| 2625 | Sanktion/Bonus als AP-Boost je Berater-Typ | Passt nicht zum gemeinsamen Vorrat | rules/ap.ts | streichen |
| 2631 | Sanktion: Gebühr oder Berater | Ohne freien Berater wird die Gebühr automatisch fällig | rules/objectives.ts:175, 208-211 | „Ist kein Berater verfügbar, wird die Gebühr fällig.“ |
| 2656 | Genau vier Fail States | Dazu kommt das freiwillige Abbrechen, es zählt als gescheitert | api/lobby.ts:86-97 | „Vier Fail States; dazu kann der Spieler einen Run abbrechen.“ |
| 2679, 2686, 2773, 2888, 2921 | 3 von 3 möglich, höherer Score | Der Run endet beim zweiten Ziel. 3/3 geht nur, wenn zwei im selben Sol fertig werden. | rules/run.ts:129-131 | siehe Frage 1 |
| 2783 | Sieg hat immer Vorrang | In der späten Phase 2 beendet zu hohe Nexus-Schuld den Run vor dem Sieg | rules/run.ts:119-127 | siehe Frage 2 |
| 2797 | Protokollmeldung der Kolonisten bei sinkendem Vertrauen | Gibt es nicht, nur die Nexus-Warnung bei kritischem Vertrauen | rules/run.ts:156-159 | „Bei kritischem Vertrauen meldet sich Nexus.“ |
| 2860 | Warn-Sol noch anzupassen | Ist angepasst | config/game.ts:866, rules/run.ts:150 | Annahme streichen |
| 2873–2906 | Reiche Ergebnisseite mit Nexus-Kommentaren und Score-Aufschlüsselung | Titel, ein Text je Grund, Gesamtpunkte, Aufgaben mit Fortschritt, Knopf zur Lobby | frontend/src/routes/(infra)/run/[id]/+page.svelte 45-92 | „Die Ergebnisseite nennt Ausgang, Grund, Punktzahl und Stand der Aufgaben.“ |
| 2960 | Expeditionen zählen ab Schwierigkeit normal | Nur schwere; 2553 sagt es richtig. Der Bergungsflug zählt nicht dazu, wohl aber bei der Einsatzbreite. | config/game.ts:966-973, rules/objectives.ts:86-94 | „Es zählen nur schwere Missionen.“ |
| 2994–2999 | Nexus-DB ohne Wertetabelle | Fünf Reiter (Begriffe, Gebäude, Kenntnisse, Schiffe, Berater) mit Kosten und Wirkungen aus der Config | api/nexusDb.ts:144-157 | „Die Nexus-DB zeigt zu jedem Eintrag die geltenden Werte. Figuren stehen im Codex.“ |

**onboarding.md**

| Zeile | Steht dort | Richtig ist | Beleg |
|---|---|---|---|
| 27, 173–191 | Techtree mit Gruppen „Jetzt verfügbar“, dort forschen | Techtree zeigt nur an, geforscht wird im Labor | Seiten `/techtree`, `/lab` |
| 57–60 | Beispiel „Kein Wohnhabitat gebaut“ | Hinweis gibt es nicht, das Wohnhabitat steht ab Start | rules/hints.ts, newRun.ts |
| 77 | Baustellen-Hinweis nur vor CC-Stufe 2 | Gilt für jede offene Baustelle mit AP-Spielraum | rules/hints.ts:169-171, 204 |
| 79 | Bau-Hinweis prüft Bezahlbarkeit | Prüft er nicht | rules/hints.ts:174-177, 213-217 |
| 89 | Große Funde brauchen einen Frachter | Drohne holt eine Ladung, Frachter den ganzen Fund | rules/hangar.ts:201-219, de.json:888 |
| 107 | Cantina verfällt am schnellsten | Religiöse Stätte | config/buildings.ts:308 |
| 111, 199 | Wohnhabitat vor der CC dringend | Beide verfallen gleich schnell, also etwa gleichzeitig | config/buildings.ts |
| 115 | Konsul oder Analytiker jederzeit zuerst | Braucht das zugehörige Pfadgebäude | rules/actions.ts:368-372 |
| 158, 159, 232 | Prioritätsränge der Hinweise | Baustelle 7, dritter Hinweis 13, zweiter Berater-Slot 8 | rules/hints.ts |
| 212, 262 | Harvester produziert weiter / unterwegs nichts | Am Startplatz nichts, nach dem Umzug ab dem nächsten Sol | rules/actions.ts:215 |
| 254–268 | Fünf Kontext-Auslöser | Drei gibt es (AP-Deckel, fehlende Kolonisten, Harvester-Tipp); Verfall- und Vertrauensmeldung fehlen | api/actions.ts:97-99, 132-134 |

**progressive-discovery.md**
- Zeile 35: Die Aufgaben erscheinen nicht sofort, sondern gestaffelt nach Sol oder beim ersten Fortschritt (rules/objectives.ts:13-23).
- §17.2 und §17.3 sind nicht gebaut; alle Einträge der Nexus-DB sind von Anfang an offen. Der Wissensbonus ist vom Owner gestrichen (2026-11-08).

### Tabelle B – Streichen oder kürzen

| Zeilen | Grund | Was bleibt |
|---|---|---|
| **2053–2242 (§13.7)** | Erklärt sich in 2057 selbst für veraltet; Erträge und Summen falsch, Oktober-Zielbild gestrichen | Kurzer Absatz: Der Harvester trägt das Überleben, der Pfad das Wachstum. Breite kostet Regolith, Tiefe kostet AP. Pfadgebäude sind gleich teuer. Verfall heißt „wie teuer ist Vergessen“. Phase 1 endet um Sol 8–12, gebremst vom AP-Deckel. Hebeltabelle 2225–2236 in den Balance-Skill. |
| 1829–1857 (teilweise) | Geplante Rabatte und Bedenken | geltende Wirkungen |
| 1892–1918, 2011–2016 | Datenmodell, Implementierung | Regel zur Entlassung |
| 1938–1940 | Außendienst-Notiz | nichts |
| 2020–2048 | Berater als Informationsebene, nur in Teilen gebaut, steht schon im Ideenpool | ein Satz: Konsul sagt Corvans Besuch voraus |
| 2410–2412, 2428–2465 | Historie, Schema, Sol-Integration, Erweiterungen | nichts |
| 2566–2568, 2595, 2621–2626, 2648–2650 | Alte Annahmen, geplante Boni, TODOs | nichts |
| 2704–2723, 2727, 2764–2771, 2826 | Lobby-Pläne, Pseudocode, Bearbeitungsnotizen | Ablauf der Lobby in Prosa |
| 2871–2906 | Nicht gebaute Ergebnisseite | echte Seite und Tonregel |
| 2957–2978, 2982–2988, 3013–3043 | Kalibrierungsgeschichte, Credits-Tabelle, Zahlenanhang mit gestrichenem Regolith-Satz | Verweis auf `docs/game-reference.md` |
| onboarding 93–97, 135, 287–306 | Server, User-Preferences, Blade/Alpine/DB | „Hinweise lassen sich in den Einstellungen abschalten.“ |
| progressive-discovery §17.2–17.4 | Nicht gebaut; §17.4 ist PHP mit Tabellen | gestaffelte Aufgaben als kurzer Absatz in §15; Datei auflösen, Ideen in `docs/ideenpool.md` |

### Liste C – Kleine Stellen
- **Alttechnik:** 1711, 1745–1746, 1789, 1884–1886, 1995, 2002, 2290, 2371, 2377, 2388 (Laravel-Event), 2398, 2564, 2692 („nach Login“), 2749, 2783, 2814, 2824, 2836, 2853, 2904–2906, 2937, 2999 (`config/*.php`), 3015. Dazu überall `config('game…')`; onboarding 118, 217 („Server“).
- **Konkrete Zahlen außerhalb der Blöcke in B:** 1713, 1725, 2675.
- **Historie im Fließtext:** Owner-Daten, T-Nummern und „seit 2026-…“ durchgehend, z. B. 2298, 2373, 2804.
- **Nummerierung:** §18 springt von 18.4 auf 18.6.
- **Tote Links:** keine gefunden (geprüft wurden Verweise auf `docs/*.md`).

### Was fehlt
- Zielquoten: Anfänger unter 5 %, 3./4. Run rund 30 %, gezielt 70–80 % (§15 oder §18.4).
- Ein gesperrter Berater kostet weiter Unterhalt und sammelt keine Dienstzeit (rules/tick.ts:218-228).
- Vor jedem Pfadgebäude muss der Agrardom stehen (rules/actions.ts:192), fehlt bei 1884.
- AP-Verbrauch 2005–2009: Bergung von Hand, per Drohne oder Frachter in Ladungen; Sichern vor dem Sturm.
- Trennung von Labor und Techtree in §16; Codex als eigene Seite.

### Fragen an den Owner
1. **Sieg mit 3 von 3?** Der Run endet beim zweiten Ziel. Empfehlung: so lassen, 3/3 aus dem GDD streichen.
2. **Schuld vor Sieg?** In der späten Phase 2 verliert, wer das zweite Ziel schafft und zugleich zu hohe Schulden hat. Empfehlung: Sieg zuerst, wie im GDD, also Code ändern.
3. **Hunger bis zur Niederlage?** Du wolltest das vorerst nicht, der Code verhindert es nicht. Gerechnet müssten ohne andere Quellen gut drei Viertel der Kolonisten hungern. Empfehlung: hinnehmen und so ins GDD schreiben.
4. **Instandhaltungsanteil im Dashboard?** Das GDD nennt ihn unverzichtbar, gebaut ist er nicht. Empfehlung: Anspruch streichen, Rest läuft unter A1.
5. **§13.7 ins Archiv?** Empfehlung: ja, mit dem kurzen Absatz aus Tabelle B.
6. **Frist und Kontrollpunkte** (2597, 2937–2944) rechnen mit einem späteren Phase-1-Ende als Sol 8–12. Empfehlung: Text erst nach T35 anpassen, bis dahin Rechnung streichen.
7. **Reiche Ergebnisseite und Berater-Dialoge in den Ideenpool?** Empfehlung: ja. Almanach und Berater-Dialoge stehen dort schon.

### Nebenfund (Fehler im Spieltext, nicht im GDD)
Die Begrüßung von Nexus nennt „Phase 1 … bis Sol 30“, die Frist ist aber Sol 20 (`lang/de.json:1006`, `en.json:1008`; config/game.ts:865). Laut Code zeigt der Nexus-Funk genau diesen Text (api/log.ts:336, rules/newRun.ts:110). onboarding.md:40 nennt als Quelle einen anderen Text (de.json:281), den kein Code verwendet.

### Nicht geprüft
- Nichts im Browser angesehen und keine Tests ausgeführt; Aussagen zur Oberfläche stammen aus dem Quelltext.
- **Vermutet, nicht belegt:** „Erster Cantina-Besuch immer gutes Angebot“ (2046) habe ich im Code nicht gefunden. Dringende Hinweise (onboarding 107) nimmt die lokale API zum Wegklicken an; ob die Oberfläche es anbietet, ist offen.
- §1–§12 und die Richtigkeit von `docs/game-reference.md`.
- Risiko: Zeilennummern gelten für den jetzigen Arbeitsstand. Beim Einarbeiten von unten nach oben vorgehen, sonst verschieben sie sich.

# Messung M33–M36: Funde, Feldregeln, Korrekturen (2026-12-29)

Je 288 Läufe auf denselben 32 Karten (drei Eröffnungen, drei Spielweisen, volle 100 Sole). Jeder Stand enthält den vorherigen.

| gemessen | M33 (`master`, Sturmschaden 50 %) | M34 (dazu Funde, Bergung in Ladungen, Missionen) | M35 (dazu Feldregeln) | M36 (dazu Korrekturen) |
|---|---|---|---|---|
| Siege `aimless` / `default` / `focus` (je 96) | 12 / 33 / 86 | 11 / 40 / 87 | 11 / 42 / 86 | 9 / 35 / 86 |
| `default` nach Eröffnung Labor / Hangar / Cantina (je 32) | 5 / 8 / 20 | 7 / 9 / 24 | 9 / 10 / 23 | 6 / 10 / 19 |
| `focus` nach Eröffnung (je 32) | 28 / 29 / 29 | 27 / 30 / 30 | 27 / 30 / 29 | 27 / 30 / 29 |
| Beginn Phase 2 (Median) | Sol 9–10 | Sol 9–10 | Sol 9–10 | Sol 9–10 |
| `default` Bergungen je Run, von Hand / per Schiff | 2,3 / 3,4 | 4,5 / 7,8 | 4,6 / 7,6 | 4,8 / 7,2 |
| `default` erkundete Felder je Run | 20,6 | 20,5 | 17,5 | 17,3 |

Korrekturen in M36: Sieg vor Nexus-Schuld, Recycling nur bei echtem Stufenverlust, ein AP-Paket weniger bei Corvan.

## Ergebnis

- Keine der Änderungen verschiebt die Siege über die Streuung (±6) hinaus. Der größte Schritt ist `default` von 42 auf 35 in M36 (3 Läufe gewonnen, 10 verloren): knapp, nicht belegt.
- Die Funde werden etwa doppelt so oft geborgen. Eine Bergung bringt seitdem nur eine Ladung, daher sind die Zahlen nicht direkt als Mehrertrag zu lesen.
- Aufgedeckte Zonenfelder sparen rund drei Erkundungen je Run.
- Phase 1 endet in 73 von 96 Läufen im Zielfenster Sol 8–12, die übrigen fast alle früher (Sol 7).
- **Jeder verlorene Lauf endet am Sol-Limit.** Kein Lauf scheitert an Vertrauen, Nexus-Schuld oder Phase-1-Frist, auch nicht mit 50 % Sturmschaden.
- Der Cantina-Vorsprung bleibt bei `default` (19 von 32 gegen 6 und 10). Bei `focus` gibt es ihn nicht.

Gemessen gegen M32 (Sturmschaden 20 %, sonst fast gleich: 13 / 38 / 86) ändert auch der höhere Sturmschaden nichts über die Streuung hinaus.

## Nachtrag M37: kaputte Gebäude, begrenzter Hungerabzug, Korrekturen aus dem GDD-Abgleich

Gleiche 32 Karten, 288 Läufe, verglichen mit M36. Die Änderungen wurden zusammen gemessen, nicht einzeln.

| gemessen | M36 | M37 | gekippt (gewonnen / verloren) |
|---|---|---|---|
| Siege `aimless` / `default` / `focus` (je 96) | 9 / 35 / 86 | 14 / 39 / 87 | 5/0, 7/3, 1/0 |
| `default` nach Eröffnung Labor / Hangar / Cantina (je 32) | 6 / 10 / 19 | 8 / 9 / 22 | |
| Läufe mit Hunger (`aimless` / `default` / `focus`) | 73 / 44 / 19 | 64 / 41 / 20 | |
| Tiefstes Vertrauen (`aimless` / `default` / `focus`) | 21 / 40 / 39 | 29 / 28 / 39 | |
| AP für Reparatur je Run (Mittel) | 145 / 152 / 108 | 159 / 155 / 111 | |

- Je Spielweise liegt der Unterschied innerhalb der Streuung (±6). Zusammen kippen 13 Läufe zum Sieg und 3 zur Niederlage: ein Hinweis, dass es etwas leichter wird. Welche Änderung das bewirkt, ist nicht untersucht.
- Alle verlorenen Läufe enden weiter am Sol-Limit, keiner am Vertrauen. Der begrenzte Hungerabzug wurde damit nicht im Extremfall geprüft; das deckt nur der Test ab.
- Wie oft Gebäude kaputtgehen, steht nicht in den Berichten.

## Nachtrag M38: Labor, Hangar und Cantina stehen kaputt still

288 Läufe auf denselben 32 Karten wie M37, einzige Änderung ist der Stillstand von Labor, Hangar und Cantina. Erwartet: keine Verschiebung über die Streuung hinaus.

- **Siege:** aimless/default/focus 14/39/87, genau wie in M37, kein Lauf kippt. Hunger, niedrigstes Vertrauen und Beginn der Phase 2 sind gleich.
- **Wirkung:** In 41 Läufen ging mindestens eines der drei Gebäude kaputt, 8 davon verliefen danach anders. Die Bots reparieren fast immer am nächsten Sol; nur eine Cantina blieb einen weiteren Sol liegen.
- **Wie oft Gebäude kaputtgehen** (neu im Bericht, `broken`): in 167 von 288 Läufen (80/50/37). Am häufigsten Uplink-Station (240-mal in 144 Läufen) und Wohnhabitat (143-mal in 74 Läufen), dann Cantina 25, Hangar 14, Labor 12, Harvester 7, Agrardom 6, Leitstelle 1.
- **Grenze:** Die Messung sagt nichts über Spieler, die ein kaputtes Gebäude liegen lassen.

## Nachtrag M39: Kaputte Gebäude arbeiten nicht

288 Läufe auf denselben 32 Karten wie M38. Änderungen zusammen gemessen: Uplink-Station, Leitstelle, Krankenstation und Handelsposten stehen kaputt still, der kaputte Agrardom verliert den Agronomie-Bonus, kaputte Gebäude lassen sich nicht sichern. Erwartet: Siege innerhalb der Streuung (±6 je Spielweise).

| gemessen (`aimless` / `default` / `focus`, je 96) | M38 | M39 |
|---|---|---|
| Siege | 14 / 39 / 87 | 14 / 36 / 87 |
| Läufe mit Hunger | 64 / 41 / 20 | 63 / 45 / 19 |
| Tiefstes Vertrauen | 29 / 28 / 39 | 29 / 42 / 39 |
| Credits im Mittel über den Lauf | 1350 / 1430 / 1415 | 1346 / 1411 / 1416 |

- **Siege:** Drei `default`-Läufe gehen verloren, keiner wird gewonnen. Das liegt innerhalb der Streuung, die Richtung passt aber zur Änderung (etwas schwerer).
- **Wirkung:** 140 von 288 Läufen verlaufen anders (71 / 41 / 28). Der Beginn der Phase 2 ist in allen Läufen gleich.
- **Ausfälle:** Uplink-Station 234-mal, Wohnhabitat 154-mal, die übrigen wie in M38. Die Bots reparieren weiter fast immer im nächsten Sol.
- **Grenze:** Die Messung sagt weiter nichts über Spieler, die ein kaputtes Gebäude liegen lassen.

## Nachtrag M40/M41: Korrekturen aus dem Playtest und neue Ausbaukosten

Je 288 Läufe auf denselben 32 Karten wie M39. M40 misst nur die Korrekturen vom 2026-12-30 (Sturm zählt den Zustand vor dem Verfall, AP-Paket hebt das Tageslimit der Kenntnisse). M41 misst zusätzlich zwei Änderungen zusammen (Owner): Kommandozentrale 8/12/16/20 statt 8/16/24/32 AP, andere Gebäude 4/6/8/10/12 statt immer 4 AP. Welche der beiden wie viel bewirkt, ist nicht getrennt gemessen.

| gemessen (`aimless` / `default` / `focus`, je 96) | M39 | M40 | M41 |
|---|---|---|---|
| Siege | 14 / 36 / 87 | 14 / 38 / 87 | 6 / 27 / 89 |
| Siege Labor (je 32) | 1 / 6 / 27 | 2 / 7 / 28 | 0 / 4 / 28 |
| Siege Hangar (je 32) | 3 / 9 / 30 | 3 / 9 / 30 | 4 / 7 / 32 |
| Siege Cantina (je 32) | 10 / 21 / 30 | 9 / 22 / 29 | 2 / 16 / 29 |
| Läufe mit Hunger | 63 / 45 / 19 | 63 / 42 / 18 | 80 / 60 / 17 |
| Kommandozentrale Stufe 5 (Median Sol) | 47,5 / 49 / 50 | 47 / 50 / 49 | 39 / 41 / 42 |
| Bauzeit Kommandozentrale Stufe 5 (Median Sole) | 11 | 11 | 7 |
| Bauzeit andere Gebäude Stufe 2 / 3 / 4 / 5 (Median Sole) | 2 / 2 / 2 / 2 | 2 / 2 / 2 / 2 | 3 / 3 / 4–5 / 5 |

- **M40:** keine Verschiebung über die Streuung hinaus.
- **M41:** Ungezieltes und normales Spiel wird schwerer, gezieltes bleibt gleich. Der Beginn der Phase 2 ist unverändert (Median Sol 8,5). Der Vorsprung der Cantina-Eröffnung schrumpft, bleibt bei `default` aber bestehen.
- **Hunger** nimmt bei `aimless` und `default` zu. Vermutung, nicht untersucht: Der Agrardom kommt später auf seine höheren Stufen.

### AP-Verbrauch je Bereich

Alle erfolgreichen Aktionen der Berichte, Ziel-Gebäude aus der Prüfsumme der Aktion zurückgerechnet (Anteil an allen AP, M40 → M41; 725 → 756 AP je Lauf).

| Bereich | M40 | M41 | | Gebäude | M40 | M41 |
|---|---|---|---|---|---|---|
| Bauen | 25 % | 28 % | | Labor (mit Forschen) | 25 % | 26 % |
| Reparieren | 17 % | 16 % | | Hangar (mit Missionen) | 25 % | 25 % |
| Forschen | 20 % | 19 % | | Cantina (mit Handel und Gesprächen) | 9 % | 9 % |
| Missionen (Flüge, Training, Schiffsreparatur) | 22 % | 21 % | | Rest | 42 % | 41 % |
| Handeln, Gespräche, Anliegen | 6 % | 5 % | | | | |
| Sonstiges | 11 % | 11 % | | | | |

Ab Sol 60 entfallen auf Bauen nur noch 7 % (M41: 8 %), auf Reparieren 23 %, auf Missionen ein Drittel.

## Nachtrag M42/M43: Beziehungskosten und Vertraute (T30)

Je 288 Läufe auf denselben 32 Karten. M42: Beziehungsstufen kosten 1/3/5/7/9 statt 1/3/3/3/3 AP. M43: dazu schaut mit 50 % Chance je Sol eine Figur ab Stufe 2 ohne Anlass vorbei.

| gemessen (`aimless` / `default` / `focus`) | M41 | M42 | M43 |
|---|---|---|---|
| Siege (je 96) | 6 / 27 / 89 | 6 / 28 / 87 | 6 / 28 / 87 |
| Siege Cantina (je 32) | 2 / 16 / 29 | 2 / 17 / 27 | 2 / 17 / 27 |
| Stammrunde erfüllt (je 17) | 17 / 17 / 15 | 16 / 16 / 14 | 17 / 16 / 17 |
| Stammrunde erfüllt (Median Sol) | 58 / 57 / 57 | 72 / 65,5 / 68 | 57 / 55 / 61 |

- Die höheren Kosten verzögern das Ziel, die Vertrauten holen das wieder auf. Die Siege ändern sich über die Streuung hinaus nicht.
- **Der Vorsprung bei `default` ist zu einem großen Teil eine Eigenheit des Bots.** Die Regel `focus_cantina_circle` greift bei jedem Profil, sobald die Karte offen ist. Andere Karten bereitet `default` nur als erste vor, `aimless` nie. Mit gezogener Stammrunde geben alle Profile rund 60 AP (M43: 86) gezielt dafür aus und stehen am Ende bei 18 Punkten. Ohne sie kommen sie nebenbei auf 4 bis 7 Punkte (M41, Median). Das Ziel fällt also nicht nebenbei an.
- Bei `focus`, das alle Karten verfolgt, gibt es keinen Vorsprung.

## Nachtrag M44: Bot-Regel der Stammrunde angeglichen (T30)

Einzige Änderung: Der Bot bereitet die Stammrunde nur noch so vor wie jede andere Zielkarte (`default` nur als erste Karte, `aimless` nie). Die Spielregeln sind dieselben wie in M43.

| gemessen (`aimless` / `default` / `focus`) | M43 | M44 |
|---|---|---|
| Siege (je 96) | 6 / 28 / 87 | 5 / 19 / 87 |
| Siege Labor (je 32) | 0 / 4 / 28 | 0 / 4 / 28 |
| Siege Hangar (je 32) | 4 / 7 / 32 | 4 / 7 / 32 |
| Siege Cantina (je 32) | 2 / 17 / 27 | 1 / 8 / 27 |
| Stammrunde erfüllt (je 17) | 17 / 16 / 17 | 0 / 1 / 17 |

- **Der Vorsprung der Cantina-Eröffnung war eine Eigenheit des Bots.** Bei `default` liegen die Eröffnungen jetzt bei 4, 7 und 8 Siegen.
- Nebenbei fällt die Stammrunde nicht an: Ohne Vorsatz schafft sie einer von 34 Läufen.
- Die 28 Siege von `default` in M41 bis M43 waren dadurch zu hoch. Vergleichswert für neue Messungen ist M44.

## Nachtrag M45: Hilfen von Sorel, Aldra und der Fremden

Änderung gegen M44: „Nachfragen“ bringt ab Beziehungsstufe 1 mit einer Chance von 1 zu 3 eine Hilfe, je Figur einmal im Run (zwei Sicherungen ohne AP, zwei Reparaturen ohne AP, ein sicherer Flug). Der Bot fragt die drei Figuren nach und lernt sie dafür mit 1 AP kennen. Erwartet waren 1,5 bis 2,5 Hilfen je Run und Siege innerhalb von ±6. Verworfen wäre die Annahme bei mehr als 6 zusätzlichen Siegen eines Profils oder weniger als einer Hilfe je Run.

| gemessen (`aimless` / `default` / `focus`) | M44 | M45 |
|---|---|---|
| Siege (je 96) | 5 / 19 / 87 | 5 / 16 / 88 |
| Siege Labor (je 32) | 0 / 4 / 28 | 0 / 3 / 28 |
| Siege Hangar (je 32) | 4 / 7 / 32 | 3 / 7 / 32 |
| Siege Cantina (je 32) | 1 / 8 / 27 | 2 / 6 / 28 |
| Hilfen je Run | – | 1,4 / 1,1 / 0,5 |
| Hilfen je Run, nur Cantina-Eröffnung | – | 1,6 / 1,7 / 1,4 |

- Die Siege bleiben innerhalb der Streuung. Die Hilfen machen das Spiel nicht leichter.
- `focus` baut die Cantina mit Labor- oder Hangar-Eröffnung erst spät (Median Sol 51 und 58,5) und bekommt deshalb kaum Hilfen. Dort liegt der Wert unter der erwarteten einen Hilfe je Run.

### Ereignisse (erstmals mitgezählt, M45)

| Läufe mit mindestens einem Ereignis (je 96) | `aimless` | `default` | `focus` |
|---|---|---|---|
| Sturm | 89 | 89 | 84 |
| Instabilität | 51 | 57 | 48 |
| Krankheitswelle | 49 | 30 | 7 |

## Nachtrag M46: Der Bot baut Krankenstation und Leitstelle vor dem Tempel

Owner 2026-12-30: Beide Gebäude mindern Krisen und gehen deshalb vor; der Tempel ist nur für das Vertrauen da. Einzige Änderung gegen M45 ist der Bot (`focus`, `default`; `aimless` unverändert): Er verkauft keine Werkstoffe mehr, solange eines der beiden Gebäude fehlt, nimmt Angebote mit Werkstoffen zuerst an und baut Wohnraum fertig, wenn nur noch die Kolonisten fehlen. Die Hypothese war nicht vorab notiert.

| gemessen (`aimless` / `default` / `focus`) | M45 | M46 |
|---|---|---|
| Siege (je 96) | 5 / 16 / 88 | 5 / 14 / 88 |
| Läufe mit Krankenstation | 0 / 3 / 2 | 0 / 22 / 5 |
| Läufe mit Leitstelle | 4 / 19 / 10 | 4 / 46 / 13 |
| Wohlstand erfüllt (je 39) | 12 / 18 / 30 | 12 / 17 / 32 |
| Werkstoffe je Run (Median, Zugänge) | 28 / 32,5 / 29 | 28 / 30 / 29 |
| Regolith am Ende (Median) | 911 / 927,5 / 579,5 | 911 / 839 / 547 |

- Die Siege ändern sich nicht über die Streuung hinaus. Die Gebäude kommen dafür zu spät: Median Sol 75 und 82,5 bei `default`.
- **Werkstoffe sind der Engpass.** Beide Gebäude kosten zusammen 50, ein Run bringt etwa 30. Insgesamt 15 Werkstoffe sind im Median in Sol 65 (`default`) und 57 (`focus`) zusammen, 25 erst in Sol 71 und 67,5. Gleichzeitig bleiben Hunderte Regolith liegen.
- `focus` baut sie weiter selten, weil es für Selbstversorgung und Wohlstand nur so weit wächst, wie die eigene Ernte reicht.
- Der Test zum Wohlstandsziel verglich das Vertrauen an einem einzelnen Sol und hing am Zufall. Er vergleicht jetzt den Durchschnitt über 30 Sole auf zwei Karten.

## Nachtrag M47: Krankenstation und Leitstelle kosten 15 statt 25 Werkstoffe

Owner-Freigabe 2026-12-30. Einziger Hebel gegen M46. **Erwartung vor der Messung:** `default` baut die Krankenstation in mehr als 45 und die Leitstelle in mehr als 60 von 96 Läufen, beide im Median mindestens 8 Sole früher. Siege bleiben innerhalb von ±6. Verworfen, wenn beide Gebäude weiter erst nach Sol 75 stehen; dann ist die Ausbeute der Missionen der nächste Hebel. Kopplung: Beide Gebäude brauchen Kolonisten, die mitessen.

| gemessen (`aimless` / `default` / `focus`) | M46 | M47 |
|---|---|---|
| Siege (je 96) | 5 / 14 / 88 | 4 / 15 / 89 |
| Läufe mit Krankenstation | 0 / 22 / 5 | 1 / 42 / 13 |
| Läufe mit Leitstelle | 4 / 46 / 13 | 17 / 68 / 23 |
| Median-Sol Krankenstation / Leitstelle (`default`) | 75 / 82,5 | 79 / 79,5 |

- **Nur halb erfüllt.** Die Leitstelle steht öfter als erwartet, die Krankenstation knapp seltener, beide aber weiter erst um Sol 79. Die Kosten allein reichen nicht.
- **Der Zeitpunkt ist das Problem.** Bis Sol 50 kommen bei `default` nur 14 (Cantina), 5 (Hangar) und 2 (Labor) Werkstoffe herein. Die erste Trümmerbergung startet im Median zwischen Sol 49 und 75. Die Funde sind im Median bis Sol 50 geborgen, bringen aber nur Regolith.

## Nachtrag M48: Instabilität als reines Umweltereignis

Owner-Freigabe 2026-12-30. Einziger Hebel gegen M47: je Sol 1 % Chance, unabhängig vom Umzug des Harvesters und von Geologie (vorher 0,15 % je Sol am selben Ort, Deckel 5 %, Geologie senkte). Ein Umzug beendet weiterhin einen laufenden Stillstand. **Erwartung vor der Messung:** im Mittel 0,7 bis 1,1 Fälle je Run (M45: 0,9 bis 1,0), Siege innerhalb von ±6. Verworfen bei weniger als 0,5 oder mehr als 1,5 Fällen je Run.

| gemessen (`aimless` / `default` / `focus`) | M47 | M48 |
|---|---|---|
| Siege (je 96) | 4 / 15 / 89 | 4 / 19 / 87 |
| Läufe mit Instabilität | 52 / 55 / 49 | 57 / 55 / 48 |
| Fälle je Run | 0,96 / 1,03 / 0,89 | 0,80 / 0,75 / 0,60 |

- Etwa gleich viele Läufe sind betroffen, Wiederholungen im selben Run sind seltener. `focus` liegt mit 0,60 etwas unter der Erwartung, aber über der Verwerfungsgrenze. Die Siege bleiben in der Streuung.

## Nachtrag M49: Krankheitswelle kann jede Kolonie treffen

Owner-Freigabe 2026-12-30. Einziger Hebel gegen M48: Grundchance 0,5 % je Sol; bei drei Solen Hunger oder Vertrauen unter 15 bleiben es 5 %. Krankenstation und Gesundheit senken beides. **Erwartung vor der Messung:** `focus` steigt von 7 auf 25 bis 40 Läufe mit mindestens einer Welle, Siege innerhalb von ±6. Verworfen, wenn `focus` mehr als 6 Siege verliert.

| gemessen (`aimless` / `default` / `focus`) | M48 | M49 |
|---|---|---|
| Siege (je 96) | 4 / 19 / 87 | 4 / 19 / 86 |
| Läufe mit Krankheitswelle | 51 / 44 / 9 | 68 / 59 / 25 |
| Fälle je Run | 0,78 / 0,56 / 0,11 | 1,08 / 0,88 / 0,34 |

- Erwartung erfüllt. Auch eine gut geführte Kolonie erlebt die Krankheitswelle in etwa jedem vierten Run, die Siege ändern sich nicht. Vergleichswert für neue Messungen ist M49.

## Nachtrag M50: Nexus-Abwurf

Owner-Freigabe 2026-12-30. Funde auf einem unbewohnten Planeten dürfen keine Werkstoffe enthalten (Owner). Stattdessen wirft der Nexus zu Beginn von Phase 2 einmalig drei Kisten mit je 5 Werkstoffen ab, die außerhalb der Koloniezone landen. Sie melden sich als Signal, werden gescannt und wie Funde geborgen. Einziger Hebel gegen M49; der Bot holt die Kisten vor den Funden. **Erwartung vor der Messung:** `default` hat das erste der beiden Gebäude (Krankenstation oder Leitstelle) in mindestens 75 von 96 Läufen, im Median vor Sol 60. Siege bleiben innerhalb von ±6. Verworfen, wenn das erste Gebäude im Median nach Sol 70 steht. Kopplung: `task_nexus_delivery` wird leichter (6 Werkstoffe je Lieferung), Scannen und Bergen kosten rund 9 AP früh im Run.

Vor der Messung in zwölf Probeläufen gefunden: Der Bot ließ die Kisten bis Sol 36–79 liegen, weil Scannen und Bergen erst mit übrigen AP drankamen. Planende Profile holen sie jetzt sofort (Test `are scanned and fetched by a planning player before the command center grows`), `aimless` weiter nur nebenbei. Die Probeläufe deuten schon an, dass die Gebäude trotz 15 Werkstoffen ab Sol 9 spät kommen (Sol 39–94); die Erwartung oben bleibt unverändert stehen.

**Ergebnis M50** (Ordner `20261230_m50_abwurf`, 288 Läufe, `aimless`/`default`/`focus`):

| | M49 | M50 |
|---|---|---|
| Siege | 4/19/86 | 4/18/88 |
| `default`: Läufe mit mindestens einem der beiden Gebäude (von 96) | 67 | 78 |
| `default`: erstes Gebäude, Median der Läufe, die es bauen | Sol 73 | Sol 68,5 |
| `default`: mindestens 15 Werkstoffe an Sol 30 | 5 | 64 |
| `default`: Krankenstation / Leitstelle gebaut | 41 / 61 | 53 / 61 |

Erwartung nur zum Teil erfüllt: Die Zahl der Läufe stimmt, das erste Gebäude kommt aber nicht vor Sol 60. Rechnet man die Läufe ohne Gebäude mit, liegt der Median bei Sol 72. Werkstoffe sind nicht mehr der Engpass. In 15 nachgespielten `default`-Läufen (Karten 1–5) waren an den Solen mit genug Werkstoffen meist mehrere Dinge zugleich offen: noch nicht alle drei Fokus-Gebäude platziert (Regel des Bots, keine Spielregel), zu wenig Regolith, zu wenig freie Kolonisten.

## Nachtrag M51: Bot baut vor den drei Fokus-Gebäuden

Owner-Freigabe 2026-12-30. Der Bot durfte Krankenstation und Leitstelle erst bauen, wenn Labor, Hangar und Cantina platziert waren; das ist keine Spielregel. Jetzt baut er sie, sobald Werkstoffe, Regolith, Kolonisten und Platz reichen. Zugekauft werden Werkstoffe weiter erst, wenn alle drei stehen. Einziger Hebel gegen M50, keine Spielwerte geändert. **Erwartung vor der Messung:** `default` hat das erste der beiden Gebäude in mindestens 85 von 96 Läufen, im Median vor Sol 50. Bleibt der Median über Sol 60, bremsen Regolith und Kolonisten. Kopplung: Das zweite und dritte Fokus-Gebäude kommen später (M50 `default`: alle drei im Median Sol 52), weil Regolith, Kolonisten und Bauplätze gebunden sind; Siege können dadurch sinken. Rückgang um mehr als 6 wäre ein Befund.

**Ergebnis M51** (Ordner `20261230_m51_frueher`, 288 Läufe):

| | M50 | M51 |
|---|---|---|
| Siege `aimless`/`default`/`focus` | 4/18/88 | 3/22/80 |
| `default`: Läufe mit mindestens einem der beiden Gebäude, Median | 78, Sol 68,5 | 87, Sol 31 |
| `focus`: Läufe mit mindestens einem der beiden Gebäude, Median | 42, Sol 65 | 73, Sol 35 |
| `default` / `focus`: Läufe mit allen drei Fokus-Gebäuden | 93 / 87 | 81 / 64 |

Erwartung für die Gebäude erfüllt. Nebenwirkung: `focus` verliert 8 Siege und damit mehr als die vorab gesetzte Grenze von 6; im Vergleich derselben Karten sind es 11 verlorene und 3 neu gewonnene Läufe. In 8 der 11 verlorenen Läufe kam das dritte Fokus-Gebäude gar nicht mehr zustande, vorher stand es in allen acht (Sol 46–64). Das passt zur erwarteten Kopplung über Regolith, Kolonisten und Bauplätze; welche davon den Ausschlag gibt, ist nicht einzeln gemessen.

## Nachtrag M52: Spielweisen für Werkstoffe

Der Owner fragt (2026-12-30), wie sich verschiedene Spielweisen auswirken, die Werkstoffe unterschiedlich verwenden, und ob weitere Gebäude Werkstoffe kosten sollten. Der Bot bekommt dafür einen Regler (`compounds`), Schreibweise `focus+trade`. Keine Spielwerte geändert, das Verhalten ohne Zusatz ist unverändert (Bot-Logs identisch). Vergleichswert ist deshalb M51.

| Zusatz | Verwendung der Werkstoffe |
|---|---|
| ohne | Krankenstation und Leitstelle zuerst (M51) |
| `+none` | keines der fünf Gebäude, Werkstoffe werden verkauft |
| `+trade` | Handelsposten zuerst (ab Kommandozentrale Stufe 4), danach wie M51 |
| `+trust` | Tempel und Denkmal zuerst, danach wie M51 |
| `+late` | wie M51, aber erst wenn alle drei Fokus-Gebäude platziert sind |

Beim Bauen gefunden: Der Handelsposten hatte in der Bewertung des Bots keinen Nutzen und blieb als Baustelle stehen. Mit `+trade` zählt jede Stufe so viel wie eine Stufe eines Fokus-Gebäudes (Annahme, kein gemessener Wert).

Umfang: `default` und `focus`, drei Eröffnungen, 32 Karten, vier Zusätze = 768 Läufe. **Erwartung vor der Messung** (Siege von 96, M51: `default` 22, `focus` 80):

- `+none`: `focus` gewinnt mindestens so oft wie M51, weil Regolith, Kolonisten und Bauplätze frei bleiben. Liegt `focus` mehr als 6 darüber, lohnen sich Krankenstation und Leitstelle für den Sieg nicht.
- `+late`: `focus` liegt bei 84 bis 90, wie in M50.
- `+trade`: Der Handelsposten steht in höchstens der Hälfte der Läufe und im Median nach Sol 50; Siege innerhalb von ±6.
- `+trust`: höheres Vertrauen, Siege innerhalb von ±6; das Denkmal steht in weniger als einem Drittel der Läufe.
- Gewinnt eine Spielweise in beiden Profilen mehr als 6 Läufe Vorsprung auf alle anderen, ist sie zu stark.

**Ergebnis M52** (Ordner `20261231_m52_spielweisen`, 768 Läufe, je Zelle 96; gebaut = mindestens Stufe 1):

| | ohne (M51) | `+none` | `+trade` | `+trust` | `+late` |
|---|---|---|---|---|---|
| Siege `default` | 22 | 25 | 27 | 19 | 18 |
| Siege `focus` | 80 | 88 | 89 | 78 | 87 |
| `focus`, Eröffnung Labor (von 32) | 23 | 28 | 29 | 18 | 30 |
| `focus`: neu gewonnen / verloren gegen M51 | – | 12 / 4 | 12 / 3 | 5 / 7 | 11 / 4 |
| alle drei Fokus-Gebäude `default` / `focus` | 81 / 64 | 93 / 91 | 93 / 87 | 80 / 65 | 93 / 90 |
| Krankenstation `default` / `focus` | 55 / 40 | 0 / 0 | 13 / 2 | 7 / 0 | 46 / 22 |
| Leitstelle `default` / `focus` | 70 / 48 | 0 / 0 | 20 / 8 | 10 / 0 | 65 / 24 |
| Tempel `default` / `focus` | 12 / 10 | 0 / 0 | 9 / 19 | 84 / 76 | 17 / 23 |
| Denkmal `default` / `focus` | 2 / 4 | 0 / 0 | 1 / 4 | 38 / 29 | 7 / 6 |
| Handelsposten `default` / `focus` (Median Sol) | 0 / 0 | 0 / 0 | 65 (74) / 29 (72) | 0 / 0 | 0 / 0 |
| Krankheitswellen je Run `default` / `focus` | 0,80 / 0,35 | 0,73 / 0,34 | 0,88 / 0,34 | 0,89 / 0,33 | 0,99 / 0,39 |
| mittleres Vertrauen ab Sol 30 `default` / `focus` | 56,9 / 57,9 | 56,5 / 56,2 | 54,9 / 56,2 | 57,1 / 56,9 | 55,7 / 56,4 |

- **Keines der fünf Gebäude bringt den Sieg näher.** `+none` gewinnt in beiden Profilen mindestens so oft wie jede andere Spielweise (Abstand zu `+trade` innerhalb der Streuung). Die vorab gesetzte Grenze (`focus` mehr als 6 über M51) ist mit 8 überschritten.
- **Früh gebaut kosten sie Siege im gezielten Spiel.** Beide Spielweisen, die früh bauen (M51, `+trust`), liegen bei 78 und 80, die drei anderen bei 87 bis 89. Bei den frühen fehlt in etwa einem Drittel der Läufe ein Fokus-Gebäude. Am stärksten trifft es die Eröffnung Labor.
- **Die Krisengebäude wirken kaum.** Die Zahl der Krankheitswellen ist mit und ohne Krankenstation gleich. Grund im Code: Je Stufe sinkt das Risiko nur um 8 % seines Werts, bei weniger als einer Welle je Run; die Folgen einer Welle mildert sie nicht. Die Leitstelle senkt Sturmschäden um ein Viertel und einzelne Vertrauensverluste um 1; auf Instabilität wirkt sie nicht.
- **Handelsposten:** steht in mehr Läufen als erwartet (`default` 65 statt höchstens 48), aber erst um Sol 72 bis 74. Sein Nutzen ist damit nicht beurteilbar.
- **Tempel und Denkmal:** Erwartung „höheres Vertrauen“ nicht erfüllt, der Unterschied bleibt unter 1 Punkt. Das Denkmal steht in `default` öfter als erwartet (38 statt unter 32).
- Keine Spielweise ist zu stark.

## Nachtrag M53–M61: Heimweh, Vertrauen und Krankheitswelle

Owner-Freigabe 2026-12-31 (Varianten und Begründung: `2026-12-31-krisen-und-vertrauen-varianten.md`). Je Schritt eine Änderung, aufeinander aufbauend, 576 Läufe: `default` und `focus`, jeweils ohne Zusatz, `+none` und `+trust`, drei Eröffnungen, 32 Karten. „Späte Sole ab 60“ = Anteil der Sole nach Sol 60 mit Vertrauen ab 60. **Erwartungen vor der Messung** (Siege von 96 in der Reihenfolge ohne / `+none` / `+trust`; Ausgang `default` 22/25/19, `focus` 80/88/78):

| | einzige Änderung | Erwartung | anhalten, wenn |
|---|---|---|---|
| M53 | Krankheitswelle dauert 5 statt 6 Sole (Fehler) | Siege ±6 | – |
| M54 | Heimweh: −1 Vertrauen je 10 Sole | späte Sole ab 60: `default` 40 → 10–20 %, `focus` 60 → 15–25 %; `focus+none` 80–86 Siege | `focus+none` unter 70, `default` unter 10 oder mehr als 2 Niederlagen durch Vertrauen |
| M55 | Tempel 2 → 8, Denkmal 2 → 10 Vertrauen | `+trust`: mindestens 50 % der späten Sole ab 60; `focus+trust` 3–8 Siege mehr | `+trust` unter 35 % |
| M56 | Zufrieden +2, Euphorisch +3 AP | `focus+trust` höchstens 4 hinter `focus+none` | `+trust` mehr als 10 vor `+none` oder `focus` in allen drei Spielweisen über 87 |
| M56b | Ausbaukosten (Owner 2026-12-31, Batch `m57_kosten`): Fokus-Gebäude 5/7/9/11/13, übrige 4/5/6 AP; gilt gegen M56 | `default` 17–23, `focus` 65–73 Siege; Phase 2 im Median höchstens 1 Sol später | `focus+trust` über 80 oder `default` unter 13 |
| M56c | nur Bot (Owner 2026-12-31, Batch `m58_karte`): `default` nimmt sich nach einer erfüllten Karte die nächste vor; nur `default`-Spielweisen, 288 Läufe, gilt gegen M56b | `default` 22–30 Siege, Karte 1 unverändert, Karte 2 deutlich über 13 | unter 26: der Rest liegt am Spiel |
| M56d | Heimatkanal mit Nachwirkung (+3 je Uplink-Stufe, 10 Sole, danach 5 Sole abklingend, 10 Sole Pause) samt Bot-Regel; gilt gegen M56c (`default`) und M56b (`focus`) | `default` 26–31, `focus` 69–76, `focus+trust` 72–80 Siege; Freigaben je Run 0,3–1 / 1–2 | `focus` über 77, `focus+trust` über 82, `focus+none` erfüllt Kolonieblüte mehr als 8-mal, `default` unter 23 |
| M62 | 32 / 30 / 34 | 77 / 77 / 70 | – | Anfragen des Nexus und dauerhafter Vertrauenspreis für Kredit (2027-01-01), Batch `20270101_m62_anfragen`, 576 Läufe, gleiche Seeds wie M56d. Alle Unterschiede in der Erwartung (±6); über die Seeds kein Befund (17 besser, 10 schlechter, 5 gleich). Antworten 1327 Ja / 962 Nein, kein Run am Vertrauen gescheitert, niedrigstes Vertrauen 6 (Grenze 5, vorher 20). Ohne Ziel Kolonieblüte sinkt das Vertrauen am Ende von 55 auf 46 ohne Siegverlust (188 → 203 von 342) |
| M57 | Leitstelle halbiert Sturmschäden | Siege ±6 | – |
| M58 | Krankheitswelle −2 AP | höchstens −4 | mehr als −6 |
| M59 | Krankenstation: 1 AP weniger Abzug, je Stufe 1 Sol kürzer | AP-Verlust je Welle mit Krankenstation höchstens halb so groß | nicht messbar |
| M60 | Grundchance der Welle 0,5 → 1 % | Wellen je Run `default` 1,0–1,3, `focus` 0,5–0,7; Siege höchstens −3 | mehr als −6 |
| M61 | Krankenstation 10 → 6 Kolonisten | öfter gebaut als in M60 | Siege mehr als +6 |

### Ergebnisse (gemessen, je 576 Läufe, je Profil 96)

| Nr. | Siege `default` / `+none` / `+trust` | Siege `focus` / `+none` / `+trust` | späte Sole mit Vertrauen ab 60: `default` / `focus` | Befund |
|---|---|---|---|---|
| Ausgang | 22 / 25 / 19 | 80 / 88 / 78 | 40 % / 61 % | – |
| M53 | 23 / 24 / 19 | 81 / 89 / 79 | 42 % / 61 % | wie erwartet neutral, höchstens 1 Sieg Unterschied |
| M54 | 16 / 18 / 16 | 64 / 69 / 63 | 11 % / 15 % | **Abbruchgrenze gerissen** (`focus+none` 69 statt mindestens 70), angehalten |
| M55 | 16 / 18 / 22 | 67 / 69 / 75 | 13 % / 18 % (`+trust` 34 % / 36 %) | Tempel und Denkmal lohnen sich jetzt; Erwartung 50 % verfehlt, **Grenze 35 % bei `default+trust` knapp unterschritten**, angehalten |
| M56 | 17 / 18 / 22 | 67 / 69 / 76 | 13 % / 19 % (`+trust` 33 % / 34 %) | neutral, höchstens 1 Sieg Unterschied; keine Grenze gerissen |
| M56b | 19 / 18 / 21 | 68 / 69 / 69 | 15 % / 18 % (`+trust` 34 % / 32 %) | neutral; `focus+trust` −7 liegt knapp über der Streuung; Phase 2 unverändert Sol 8,5; keine Grenze gerissen. `default` hat am Ende mehr Ausbaustufen als `focus` (31,7 gegen 30,8) und verliert trotzdem: es fehlt an der Ausrichtung auf die Ziele, nicht an AP |
| M56c | 26 / 25 / 30 | nicht gemessen | – | Erwartung getroffen: Karte 1 unverändert 51 von 96 (Median Sol 78), Karte 2 21 statt 13; Ziel rund 29 fast erreicht, `default+trust` erreicht es; Labor bleibt die schwächste Eröffnung (8 / 5 / 2 von 32) |
| M56d | 27 / 27 / 32 | 71 / 75 / 69 | – | Batch `m59_kanal`, 576 Läufe. `default` und `focus` in der Erwartung, `focus+trust` mit 69 knapp darunter (72–80), kein Abbruchkriterium erreicht; alle Abstände zu M56b/M56c im Rauschen. Freigaben je Run 0,85 / 0,90 / 1,07 und 0,93 / 0,99 / 1,18. Kolonieblüte (von 39): `default` 16 statt 11, `default+trust` 25 statt 20, `focus` 21 statt 18, `focus+none` 8 statt 0, `focus+trust` 28 statt 24. Bei `focus` steckt die Bot-Änderung aus M56c mit im Vergleich |

**M54, Ursache (gemessen):** Fast der ganze Verlust steckt in den Runs mit dem Ziel Kolonieblüte (Vertrauen 12 Sole in Folge ab 60), das 39 von 96 Runs je Profil ziehen. `focus+none` mit Kolonieblüte 37 → 14 Siege, ohne 52 → 55; `focus` 34 → 18, ohne 47 → 46. Erfüllt wurde Kolonieblüte bei `focus` 35 → 11 mal, bei `focus+none` 29 → 0 mal. Die AP je Sol ändern sich kaum (`focus+none` 8,35 → 8,31), Niederlagen durch Vertrauen gab es keine. Tempel und Denkmal gleichen das mit den alten Werten nicht aus (`focus+trust` 36 → 1 mal erfüllt); ob sie es mit den neuen tun, misst M55.

**M55 (gemessen):** `focus+trust` gewinnt 12 Runs mehr als in M54 (63 → 75) und liegt 6 vor `focus+none`; vorher lohnte sich diese Spielweise nie. Kolonieblüte wird bei `focus+trust` wieder 25 statt 1 mal erfüllt (M53: 36), bei `+none` bleibt es bei 0. Mit 67 / 69 / 75 von 96 liegt gezieltes Spiel bei 70 bis 78 % und damit im Ziel des Owners (70–80 %). Normales Spiel fällt auf 17 bis 23 % (Ziel rund 30 %). Euphorisch wird in keinem Lauf nennenswert erreicht (0 % der späten Sole).

**M56 (gemessen):** Die höheren Zuschläge bringen bei `+trust` 0,2 bis 0,25 AP je Sol mehr (`default` 8,84 → 9,09, `focus` 8,15 → 8,36), aber keine Siege. Erwartung für `focus` erfüllt (`+trust` 7 vor `+none`), für `default` nicht: Normales Spiel wird nicht leichter. Euphorisch kommt weiter nicht vor.

## M63: Berater-Ränge 1/2/3 (Owner 2027-01-02, auf Probe)

**Änderung:** Pool-AP je Rang 1/1/2 → 1/2/3, Fach-Deckel je Rang 1/2/2 → 1/2/3 (`game.advisor`). Beides zusammen, weil der Owner genau diese eine Regel beurteilen will („Rang = Zahl“); die Anteile von Pool und Deckel lassen sich daraus nicht trennen.

**Aufbau:** `aimless`, `default`, `focus`; drei Eröffnungen, Seeds 1–16, je Seite 144 Läufe; alte und neue Werte auf demselben Code und denselben Karten. Mit 48 Läufen je Profil ist das ein Ausprobieren, keine Entscheidungsgrundlage für den Merge.

**Erwartung (vor der Messung, gerechnet):** Phase 2 beginnt höchstens 1 Sol früher (Rang 2 gibt es erst nach 15 Solen). Siege `aimless` ±4, `default` +3 bis +9, `focus` +3 bis +8, je von 48; Siege fallen einige Sole früher. Kopplungen: mehr Unterhalt durch Beförderungen gibt es nicht zusätzlich, mehr AP verbrauchen aber mehr Regolith, der Gewinn kann also am Regolith hängen bleiben.

**Warnzeichen:** `focus` über 42 von 48 (87 %, Ziel des Owners 70–80 %).

**Ergebnis (gemessen 2027-01-02, Batches `20270102_m63_alt` / `_neu`, 288 Läufe, 13 Minuten):**

| | `aimless` alt → neu | `default` alt → neu | `focus` alt → neu |
|---|---|---|---|
| Siege von 48 | 0 → 0 | 16 → 21 (9 gewonnen, 4 verloren) | 37 → 38 (4 gewonnen, 3 verloren) |
| Sieg, Median (Sol wie im Bericht, im Spiel +1) | – | 87,5 → 81 | 83 → 72 |
| AP je Sol, Sol 15–44 | 6,5 → 8,5 | 6,3 → 8,2 | 6,2 → 8,0 |
| AP je Sol, ab Sol 45 | 9,6 → 13,0 | 9,5 → 12,9 | 9,2 → 11,6 |
| ungenutzt je Sol, ab Sol 45 | 0,0 → 2,5 | 0,2 → 1,6 | 0,2 → 1,2 |

- **Siege:** Alle Unterschiede liegen in oder knapp an der Streuung (±4). Die Erwartung ist bei `default` erfüllt, bei `focus` verfehlt (+1 statt +3 bis +8). Das Warnzeichen (`focus` über 42) ist nicht erreicht.
- **Tempo:** In den 46 Runs, die beide Seiten gewinnen, kommt der Sieg im Median 9 Sole früher (39 früher, 2 gleich, 5 später; `default` 7, `focus` 11,5). Das ist der deutliche Befund. `focus` gewinnt im Median nun am schnellen Ende des Korridors für einen sehr guten Run (GDD: Sol 70–85).
- **Phase 2** beginnt unverändert, Kommandozentrale Stufe 3 bis 5 höchstens 1 Sol verschoben.
- **Späte AP:** Ab Sol 45 bleiben AP übrig, vorher fast nie. Warum (Ziele am Deckel, Regolith, oder der Bot findet keine Verwendung), ist nicht untersucht.
- Eröffnungen (`default`, von 16): Labor 6 → 9, Hangar 7 → 6, Cantina 3 → 6; bei 16 Läufen kein Befund.

**Ergänzt auf 32 Karten (gemessen 2027-01-02, Seeds 17–32 dazu, zusammen 576 Läufe; gilt statt der 16 Karten oben):**

| | `aimless` alt → neu | `default` alt → neu | `focus` alt → neu |
|---|---|---|---|
| Siege von 96 | 1 → 3 | 32 → 42 (19 gewonnen, 9 verloren) | 77 → 76 (11 gewonnen, 12 verloren) |
| Sieg, Median (Sol wie im Bericht, im Spiel +1) | 92 → 100 (1 und 3 Siege) | 86 → 78 | 80 → 73 |
| AP je Sol, ab Sol 45 | 9,5 → 13,0 | 9,5 → 12,8 | 9,2 → 11,4 |
| ungenutzt je Sol, ab Sol 45 | 0,1 → 2,6 | 0,2 → 1,7 | 0,2 → 1,2 |
| Siege Labor / Hangar / Cantina, von je 32 | – | 10/13/9 → 16/11/15 | 22/29/26 → 27/23/26 |

- **Normales Spiel wird leichter:** 33 → 44 %, mehr als die Streuung (±6) und über dem Ziel von rund 30 % (A45). Ganz sicher ist der Unterschied nicht (19 gegen 9 gekippte Läufe).
- **Gezieltes Spiel** gewinnt gleich oft (80 → 79 %, Ziel 70–80 %).
- **Tempo bestätigt:** In 88 gemeinsamen Siegen kommt der Sieg im Median 7 Sole früher (74 früher, 7 gleich, 7 später).
- **Hangar** verliert in beiden Spielweisen Siege (42 → 34 von 64), Labor und Cantina gewinnen (67 → 84 von 128). Verdacht, Ursache nicht untersucht; gehört zu T30.

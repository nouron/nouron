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

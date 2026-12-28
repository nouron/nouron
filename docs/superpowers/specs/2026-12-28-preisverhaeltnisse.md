# Preisverhältnisse bei Nexus, Corvan und Cantina-Gästen

Anlass: Der Owner spürte im Playtest große Unterschiede zwischen den Angeboten. Eine Prüfung bestätigte das: Voss zahlte 2,5 Cr je Organika, Corvan 35 Cr; die namenlose Gestalt verlangte Werkstoffe im Wert von rund 5.000 Cr für höchstens 180 Cr.

## Entscheidungen (Owner 2026-12-28)

- Organika ist mehr wert als Regolith, etwa 1:3. Umgesetzt als 9 Regolith = 3 Organika = 1 Werkstoff.
- Jeder Verkauf gegen Credits hat einen Festpreis: kein Handelsvorteil, kein Verhandeln (galt bisher nur bei Corvan).
- Werte stehen in `game/src/data/config/game.ts` und `docs/game-reference.md` §7.

## Messungen

Je 144 Läufe (Seeds 1–16), Sturmschaden wie auf master (20 %).

| gemessen | M27 (vorher) | M29 (Grundpreise, Festpreis) | M30 (dazu die Figuren) |
|---|---|---|---|
| Siege `aimless` / `default` / `focus` (je 48) | 3 / 25 / 45 | 4 / 21 / 43 | 4 / 21 / 45 |
| `default` nach Eröffnung Labor / Hangar / Cantina (je 16) | 8 / 7 / 10 | 6 / 8 / 7 | 5 / 8 / 8 |
| Beginn Phase 2 (Median) | Sol 11 | Sol 11 | Sol 11 |
| `default` Credits an Sol 20 / 50 (Median) | 1.215 / 522 | 1.215 / 430 | 1.215 / 430 |
| `default` Regolith an Sol 20 / 50 (Median) | 66 / 67 | 69 / 69 | 69 / 71 |

Geprüft wurde die Sorge, billigeres Regolith mache die Frühphase leichter: nicht eingetreten. Alle Unterschiede bei den Siegen liegen in der Streuung (±4). Die Preise machen das Spiel stimmiger, nicht schwerer oder leichter; `focus` bleibt zu leicht.

Grenze der Messung: Begegnungen mit Rohstoffeinsatz sind selten. Wie lohnend sich Voss, Zara und die Gestalt anfühlen, zeigt erst ein Playtest.

### Nachmessung mit 32 Karten (M31/M32)

Der Bot baute in M27 bis M30 die Pflichtgebäude zu spät. Nach der Korrektur (PR #586) wurden alte und neue Preise auf denselben 32 Karten gespielt, 288 Läufe je Seite.

| gemessen | M31 (alte Preise) | M32 (neue Preise) |
|---|---|---|
| Siege `aimless` / `default` / `focus` (je 96) | 10 / 35 / 86 | 13 / 38 / 86 |
| `default` nach Eröffnung Labor / Hangar / Cantina (je 32) | 5 / 9 / 21 | 5 / 7 / 26 |

Phase 2 beginnt im Median in Sol 9 bis 10, nicht in Sol 11. Die Unterschiede zwischen den Preisen liegen in der Streuung (±6). Der Vorsprung der Cantina-Eröffnung besteht schon mit den alten Preisen und ist ein eigenes Thema.

## Offen (je einzeln messen, Entscheidung Owner)

- Tauschmengen der Gäste nach Wert statt nach Stück.
- Handelsvorteil des Konsuls und Verhandlungsbonus dämpfen.
- Schiffsnachlass des Konsuls senken.
- Handelsboni als absolute Beträge statt Prozente (beschlossen 2026-11-13, nicht umgesetzt).

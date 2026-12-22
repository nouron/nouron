# Nexus-Sanktion als Wahl (Variante C)

Status: umgesetzt 2026-12-22, nicht gemessen. Grundlage: Einschätzung game-designer und Owner-Gespräch 2026-12-22.

## Problem

Die heutige Sanktion (ein zufälliger Berater fehlt einen Sol) lässt dem Spieler keine Entscheidung und kostet kaum etwas. Sie trifft oft: in M20 (breite Karte) in 24 (`focus`), 32 (`default`) und 40 (`aimless`) von 48 Läufen. Die Läufe liefen noch mit dauerhafter Sperre.

## Entschieden (Owner 2026-12-22)

- Bei verfehlter Vorgabe wählt der Spieler zwischen Strafgebühr und Abstellung eines Beraters.
- Die Gebühr ist sofort in Credits fällig.
- Die Wahl erscheint im Nexus-Funk.
- Die Strafe ist spürbar, aber aufholbar.

## Werte und Regeln (Owner 2026-12-22)

- **Gebühr:** 300 Credits; was fehlt, geht auf die Nexus-Schuld.
- **Abstellung bei Wahl:** ein selbst gewählter Berater für der den laufenden Sol noch arbeitet und danach 3 volle Sole fehlt (Owner 2026-12-22).
- **Keine Antwort bis zum Sol-Ende:** ein zufälliger Berater fehlt 5 volle Sole.
- **Kein Berater verfügbar:** die Gebühr wird eingezogen.
- **Ankündigung:** Ist die Vorgabe bei Phase-2-Sol 50 erfüllt, nennt ein Funkspruch, was die Schlussprüfung kostet; bei verfehlter Vorgabe steht es in der Warnung.
- Während der Abstellung: keine AP, kein Deckel-, Handels- oder Missionsbonus, keine Dienstzeit; Unterhalt läuft weiter.
- Ein abgezogener Berater kann nicht entlassen werden, sonst endete die Sperre durch Neuanstellen früher (Ergänzung bei der Umsetzung).

## Zur Größe der Gebühr

Credits zum Zeitpunkt der Sanktion (M20, breite Karte, betroffene Läufe, gemessen):

| Profil | unteres Viertel | Median | oberes Viertel |
|---|---|---|---|
| `aimless` | 102 | 320 | 1067 |
| `default` | 153 | 414 | 891 |
| `focus` | 128 | 385 | 905 |

Bei 300 Credits kann etwa die Hälfte problemlos zahlen und behält wenig übrig; ein Viertel und mehr muss einen Teil auf die Schuld nehmen. Ob das „spürbar, aber aufholbar“ ist, ist eine Annahme und wird nach der Umsetzung gemessen.

## Umsetzung

`game.run.nexus_checkpoints` (Werte), `rules/objectives.ts` (Wahl, Fristablauf), Spielstand-Feld `sanction`, Route `POST /nexus/sanction`, Knöpfe im Nexus-Funk, Hinweis beim Sol-Wechsel, Bot-Regel `answer_sanction`. Tests: `game/test/sanction.test.ts`.

Offen: Messung nach der Umsetzung (Siege, wie oft welche Antwort, Gefühl „aufholbar“).

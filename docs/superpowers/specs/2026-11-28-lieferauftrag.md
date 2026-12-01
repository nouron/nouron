# Run-Ziel „Nexus-Lieferauftrag“

Stand 2026-11-28. Status: Owner hat Regel und beide Empfehlungen bestätigt, Spiel und Bot-Regeln umgesetzt, Messung offen. Ziel selbst vom Owner beschlossen (Spec 2026-11-27 §10.5).
Kennzeichen: [g] gemessen, [n] nachgerechnet aus M9, [A] Annahme.

## Regel [A]

- 6 Lieferungen, höchstens eine alle 12 Sole.
- Nur ganze Pakete: 60 Regolith, 40 Organika, 6 Werkstoffe. Keine Mengenwahl.
- Spieleraktion in der Kommandozentrale (bei den Nexus-Importen), sofort abgebucht, endgültig.
- Keine AP, keine Bezahlung, kein Vertrauenseffekt. Voraussetzung: Ziel offen, Uplink-Station ab Stufe 1, Takt frei, Bestand reicht.
- Kategorie `logistics`, Horizont `medium`, Typ `counter`.

Trennidee: Spätes Regolith ist frei, eine Mengenhürde trennt nicht; der Takt verlangt frühe Planung aller drei Waren.

## Technik

- Config `task_nexus_delivery` (`target` 6, `interval` 12, `packet_regolith` 60, `packet_organics` 40, `packet_compounds` 6) und Eintrag in `run.task_pool`.
- `NexusDeliveryService`; jede Lieferung als `colony.nexus_delivery` im `colony_log`, Zähler und Takt daraus (nur laufender Run). Keine Migration.
- `POST /api/v1/nexus/deliver`; Fehler `delivery_not_active`, `uplink_required`, `delivery_too_early`, `delivery_missing_goods`.
- Tests zuerst: ganz oder gar nicht; Sol +11 abgelehnt, +12 angenommen; nicht gezogen/erfüllt abgelehnt; frühere Runs zählen nicht; Erfüllung bei der sechsten.

Kartentext: „Nexus-Lieferauftrag: :target Lieferungen an Nexus, höchstens eine alle :interval Sole. Je Lieferung :packet_regolith Regolith, :packet_organics Organika und :packet_compounds Werkstoffe.“

## Bot

- Naiv (`aimless`, `default`): liefert, sobald Takt frei und Paket vorhanden; keine Vorsorge.
- Geübt (`focus`): sperrt ab 4 Sole vor Termin Regolith/Werkstoffe; Wohnraum nur bei Nahrungsüberschuss, sonst Agrardom zuerst; fehlende Werkstoffe per Bergungsflug oder Import; liefert nur bei Nahrung für 2 Sole.

## Vorprüfung ohne Bot-Lauf [n]

72 M9-Läufe, Termine ab Phase 2, Pakete vom Bestand abgezogen. Bots kennen das Ziel nicht; Verhalten und Hungerfolgen fehlen.

| Rechnung | alle drei Waren, 6/6 | Engstelle (6/6 einzeln, `aimless`/`default`/`focus` von je 24) |
|---|---|---|
| nur Bestand am Liefertag (obere Grenze) | 0/72, Median 1–2 Lieferungen | Regolith 13/16/11, Organika 1/11/11, Werkstoffe 1/0/2 |
| nie späteres Minus | 0/72, Median 0 | Werkstoffe 1/0/0 |

Folge: Nebenbei fällt das Ziel nicht. Ob geübtes Spiel es schafft, ist offen und zeigt erst die Messung.

## Messung

Hypothese [A]: naiv in höchstens 1 von 4 gezogenen Runs, `focus` in mindestens 2 von 3, Median Sol 70–85. Unter dem Ziel für `focus`: zuerst Organika 40 → 30. Naiv darüber: Takt 12 → 14. Mindestens 16 Seeds. Kreditreserve wird durch das neue Ziel seltener gezogen: je Ziel auswerten, nicht nur Siege.

## Owner-Entscheidungen 2026-11-28 (fest)

1. Regel mit festen Paketen und Abstand: ja.
2. Eine Lieferung darf Hunger auslösen; Warnzeile vor dem Abschicken.
3. Keine Bezahlung oder Belohnung.
4. Immer sichtbar: auch als zweite oder dritte Aufgabe von Phase-2-Beginn an (`announced`).

## Bot-Stand 2026-11-28

Umgesetzt: `deliver_nexus_order` (alle Profile), Rücklage von Regolith und Werkstoffen ab 4 Solen vor Termin und `import_compounds_for_delivery` (nur `focus`/`eager`), Nahrung für zwei Sole als Bedingung. **Fehlt:** Wohnraum nur bei Nahrungsüberschuss bzw. Agrardom zuerst (Punkt „Geübt“ 2); beschränkt `focus` bei Organika.

## Messung M10: Hypothese (vor dem Lauf, 2026-11-29)

Batch `20261129_m10`: `utility`, Profile `aimless`/`default`/`focus`, 3 Eröffnungen, Seeds 1–16 (144 Läufe), Messmodus bis Sol 100. Geändert seit M9: Expertenstab nicht mehr im Pool (#520), Lieferauftrag neu samt Bot-Regeln (#521). Lieferauftrag gezogen in 21 von 48 Läufen je Profil (gerechnet aus der Ziehung).

| Größe | Erwartung [A] |
|---|---|
| Lieferauftrag, `aimless`/`default` erfüllt | höchstens 5 von 21 (eher nahe 0) |
| Lieferauftrag, `focus` erfüllt | Ziel 14 von 21, Median Sol 70–85; erwartet darunter (Organika, fehlende Nahrungsplanung) |
| Siege je Profil gegenüber M9 (Seeds 1–8) | sinken |
| Läufe ohne Lieferauftrag | zeigen die Wirkung der Streichung des Expertenstabs |
| Übrige Ziele, Seeds 1–8 | ähnlich M9; Abweichungen durch geänderte Ziehung |


## Messung M10: Ergebnis (2026-11-29)

Batch `20261129_m10`, 144 von 144 Berichten, master `a4b3e576`. Alle Werte [gemessen], wenn nicht anders gekennzeichnet. Sieg = 2 von 3 Zielen.

### Siege

| Profil | M9, Seeds 1–8 | M10, Seeds 1–8 | M10, Seeds 1–16 | davon bis Sol 85 (1–16) |
|---|---|---|---|---|
| `aimless` | 14/24 | 2/24 | 8/48 | 6 |
| `default` | 20/24 | 14/24 | 31/48 | 16 |
| `focus` | 24/24 | 22/24 | 44/48 | 33 |

Seeds 9–16 allein: `aimless` 6/24, `default` 17/24, `focus` 22/24. Gegenüber M9 wirken zwei Änderungen gemeinsam (Expertenstab gestrichen, Lieferauftrag neu, damit auch andere Ziehungen); der Rückgang ist nicht einer allein zuzuordnen.

### Lieferauftrag

| Profil | erfüllt | Median Sol | Erwartung | Ergebnis |
|---|---|---|---|---|
| `aimless` | 2/21 | 95 | höchstens 5/21 | getroffen |
| `default` | 2/21 | 86 | höchstens 5/21 | getroffen |
| `focus` | 15/21 | 78 | 14/21, Median 70–85; darunter erwartet | Ziel erreicht, Befürchtung nicht eingetreten |

Runs mit gezogenem Lieferauftrag / ohne: `aimless` 2/21 / 6/27 Siege, `default` 9/21 / 22/27, `focus` 19/21 / 25/27 (die Gruppen unterscheiden sich auch in den übrigen Zielen).

### Übrige Ziele (erfüllt/gezogen, Seeds 1–16)

| Ziel | `aimless` | `default` | `focus` |
|---|---|---|---|
| Kreditreserve | 19/22 | 20/22 | 22/22 |
| Handelsvolumen | 5/8 | 8/8 | 7/8 |
| Selbstversorgung | 6/16 | 7/16 | 11/16 |
| Ingenieursleistung | 6/20 | 15/20 | 16/20 |
| Kolonieblüte | 5/17 | 12/17 | 12/17 |
| Forschungsbreite | 0/9 | 9/9 | 9/9 |
| Forschungsvorsprung | 0/7 | 7/7 | 7/7 |
| Missionsvielfalt | 0/10 | 4/10 | 10/10 |
| Cantina-Kreis | 0/8 | 6/8 | 8/8 |
| Expeditionsabdeckung | 0/6 | 1/6 | 4/6 |

Siege mit / ohne gezogene Kreditreserve: `aimless` 5/22 / 3/26, `default` 20/22 / 11/26, `focus` 21/22 / 23/26 [beobachtet, nicht kontrolliert: die Ziehung hängt am Eröffnungsziel].

### Die sechs gescheiterten `focus`-Runs

| Runs | Befund | Art |
|---|---|---|
| Cantina 16, Labor 16 | Kreditreserve mitgezogen (2 von 2 gescheitert): erste Lieferung genau in dem Sol, in dem die Reserve erfüllt ist (47, 67); vorher keine Werkstoff-Importe trotz hoher Credits. Erklärung: der Bot hält den Puffer der Reserve zurück | Bot-Zielkonflikt |
| Cantina 5, Cantina 9 | Organika fehlt; bei Cantina 5 Bedarf 80 über Ernte rund 73, Hunger in Folge | fehlende Nahrungsplanung beim Wohnraumbau bestätigt |
| Labor 13, Labor 6 | überwiegend Werkstoffe; Credits nahe der Import-Untergrenze von 1000 | Credits knapp bzw. Bot-Untergrenze [Annahme]; Labor 6 zusätzlich Organika |

Messfehler im Bericht: `organics_sources.agrardom` zeigt 0, wenn der Organika-Bestand vor dem Sol-Wechsel 0 war (Ernte wird sofort verzehrt).

### Folgerung

Keine Mengenänderung und keine Bot-Änderung: `focus` liegt im Zielfenster. Die Nahrungsplanung betrifft höchstens 2–3 der 21 Runs. Der Konflikt mit der Kreditreserve entfällt, wenn „Nexus-Vorschuss tilgen“ sie ersetzt; dessen Bot-Regel muss denselben Konflikt vermeiden.

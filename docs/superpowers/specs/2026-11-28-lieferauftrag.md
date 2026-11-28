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

## Offen

- Messung.


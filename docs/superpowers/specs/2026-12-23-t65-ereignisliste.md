# T65: Eine getypte Ereignisliste

Stand 2026-12-23, vom Owner freigegeben (Chat). Kein Eingriff in den Spielablauf.

## Warum

Regeln schreiben Ereignisse an gut 20 Stellen mit frei getippten Namen und Angaben. Sol-Bericht, Kommandozentrale,
Nexus-Kontrollpunkte und Hinweise lesen sie über dieselben Namen. Ein Tippfehler fiel bisher nicht auf.

## Entwurf

1. `game/src/events.ts` führt jedes Ereignis mit Bereich und Angaben auf (`EventParams`, `EVENT_AREAS`). Der Spielstand
   nutzt daraus den Typ `GameEvent`, damit prüft die Typprüfung auch die Lesestellen.
2. `record(state, name, angaben?, tick?)` ist die einzige Schreibstelle.
3. Neue Angaben und Protokollzeilen: gesichertes Gebäude, Nexus-Lieferung (Waren), Import (Menge, Preis, Ankunft),
   Händlerkauf (Ware, Preis), Darlehensrate (Betrag).
4. Texte ohne Ereignis sind gelöscht (Flotte, Handelsroute, `level_up_finished`, Umbenennung, alte Sturm-Ausgänge,
   Begegnung gewonnen/verloren, halbe Bergung). Ein Test hält Liste und Texte beider Sprachen deckungsgleich.

## Ansätze

- **Gewählt:** Liste mit Namen und Angaben, eine Schreibfunktion.
- Nur Namen typisieren: kleiner, aber fehlende Angaben blieben unbemerkt.
- Angaben beim Laden streng prüfen: lehnt ältere Spielstände ab, ohne Nutzen in der Entwicklung.

## Nicht enthalten

- Die knappen Cantina-Zeilen (Wette, Auktion, Kontrakt, Verhandlung).
- Regeln nutzen das Protokoll weiter als Gedächtnis (Kontrollpunkte, Lieferabstände, Sturmwarnung).
- Einträge älterer Spielstände ohne die neuen Angaben zeigen den allgemeinen Text.

## Plan

- [x] Tests zuerst: Angaben je Regel, Protokollzeilen, Deckungsgleichheit von Liste und Texten
- [x] `events.ts`, Typ im Spielstand, alle Schreibstellen auf `record`
- [x] Lesestellen (Protokoll, Sol-Bericht, Kommandozentrale, Hinweise) auf die Typen
- [x] Texte ergänzen und löschen, Snapshots prüfen, CHANGELOG und ROADMAP

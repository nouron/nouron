# Test-Bot: Spielertypen und Vorausschau (Stufe 1)

Stand 2026-11-30. Anlass: Audit `2026-11-29-bot-audit.md` (H1–H3, H5, H6, M1). Owner hat die drei Spielertypen, die Vorausschau (1/3/6 Sole, ersetzt die „3 von 10 Sole“) und „nur Stufe 1“ bestätigt. **[A]** = Deutung bei der Umsetzung, nicht vom Owner entschieden. Spielwerte bleiben unverändert.

Status: Stufe 1 umgesetzt 2026-11-30 (Bot-Tests 382, schnelle Tests 2589 grün), noch nicht gemessen.

## Spielertypen (Owner)

| | `aimless` (Anfänger) | `default` (3./4. Run) | `focus` (gezielt) |
|---|---|---|---|
| Liest nur sichtbare Zielkarten | ja | ja | ja |
| Tut bei jedem Ziel das Naheliegende | ja | ja | ja |
| Vorausschau in Solen | 1 | 3 | 6 |
| Grundversorgung im Blick | ja | ja | ja |
| Spart auf Bauten | ja | ja | ja |
| Bereitet für Ziele vor, wählt klug | nein | ja | ja |

Der Grundaufbau (Reparatur, Kommandozentrale-Reserve, Pfadgebäude-Puffer, Sparziel, Erkundung, Reihenfolge der Gebäude) bleibt für alle gleich; ihn für den Anfänger zu vereinfachen ist ein späterer, eigener Schritt (Owner).

„Naheliegend“ heißt: die Aktion der Karte ausführen, wenn sie in diesem Moment möglich ist. Nichts zurücklegen, nichts dafür beschaffen, keine Rangfolge nach Nutzen für das Ziel.

## Wo sich die Profile unterscheiden

`BotProfile` bekommt `horizon` (Sole). **Vorbereiten** gilt ab `horizon` > 1. `objectiveFocus` bestimmt nur noch das Zielgewicht der Bewertung (`aimless` 0, `default` 0,3, `focus` 1). Weitere Profile [A]: `thrifty` 1, `eager` 6, `lean-explore` 3.

| Stelle | heute | neu |
|---|---|---|
| Zielliste (`hasActiveObjective`, `BotContext::capture`) | alle offenen | nur sichtbare, Regel aus `ColonyService` |
| Fokusregeln (Missionen, Cantina-Kreis, Vertrauensgebäude) | `objectiveFocus` > 0, an 3 von 10 Solen | alle Profile, jeder Sol (naheliegend) |
| Zielgewicht (`Valuers`) und Forschungs-Schwelle | über Zielgewicht | Gewicht unverändert; Schwelle fällt auch für `aimless` bei sichtbarem Forschungsziel |
| Ernteschutz, Korvettenwunsch | `objectiveFocus` > 0 | Vorbereiten |
| Lieferauftrag: zurücklegen, zukaufen, Nahrungsprüfung | nur `focus`, 4 Sole | Vorbereiten, Fenster = `horizon` |
| Darlehen: zurücklegen, Puffer, kein Händlerkauf | nur `focus`, 4 Sole | Vorbereiten, Fenster = `horizon` |

## Je Ziel

| Ziel | Naheliegend (alle) | Vorbereiten (`default`, `focus`) |
|---|---|---|
| Handelspartner | jedes bezahlbare Angebot kaufen, in Angebotsreihenfolge | billigstes zuerst |
| Darlehen | Rate zahlen, wenn nach den Händlerkäufen genug da ist | Rate zurücklegen, vor dem Händler zahlen, Vertrauensschub nur bei sichtbarer Kolonieblüte und oberhalb der Rate |
| Lieferauftrag | liefern, wenn das Paket da ist | wie heute `focus` |
| Kolonieblüte | Vertrauensgebäude setzen, wenn möglich | Zielgewicht |
| Selbstversorgung | nichts zusätzlich | Ernteschutz, Zielgewicht |
| Ingenieursleistung | nichts zusätzlich (baut ohnehin aus) | Zielgewicht |
| Forschungsvorsprung, Fächervielfalt | auch Kenntnisse unter der Schwelle erforschen | Zielgewicht |
| Expeditionen | schwere Mission fliegen, wenn Schiff, Kenntnis, Proviant und AP da sind | Korvette beschaffen |
| Einsatzbreite | neue Missionsart fliegen, wenn möglich, auch Missionen mit Ziel | Korvette beschaffen |
| Cantina-Kreis | mit der ersten anwesenden Figur unter der Höchststufe sprechen | mit der engsten zuerst (wie heute) |

**Händler ohne sichtbares Handelsziel** [A]: alle Profile kaufen höchstens ein Angebot je Besuch, das erste bezahlbare in Angebotsreihenfolge („was ihm nützt“ ohne Nutzenmodell). Ratenzahlung für `aimless` steht in der Regelfolge hinter dem Händler.

## Vorausschau, Stufe 1

| Termin | Regel bei Vorausschau `h` |
|---|---|
| Nahrung | Agrardom ausbauen, wenn Vorrat plus `h` Ernten nicht `h`-mal den Bedarf decken (`h` = 1 entspricht heute) |
| Berater-Unterhalt | freiwillige Händlerkäufe lassen `h` − 1 Sole Netto-Unterhalt übrig (`h` = 1 entspricht heute) [A] |
| Lieferung, Rate | zurücklegen ab `h` Solen vor dem Termin (nur beim Vorbereiten) |

Nicht in Stufe 1: Ketten (Gebäude → Kenntnis → Schiff), Proviant-Planung, Kolonisten-Zulage, Verhandeln, Ingenieursleistungs-Regel in `utility`.

## Prüfung und Messung

Je Teilschritt zuerst ein Test. Danach Bot-Tests komplett. Messung nur mit Freigabe: kurzer Vergleich `aimless` vor/nach bis Phase-2-Beginn (3 Eröffnungen, Seeds 1–8; Abweichungen nur durch den Händler erwartet), dann neue Ausgangsmessung `20261130_m14` (144 Runs). Seit der Cantina-Korrektur sind gleiche Seeds gleich, M14 ist mit M13 nicht vergleichbar.

Abweichungen und Folgen aus der Umsetzung [A]:
- Die Händlerregel ohne Handelskarte wirkt auf die Wirtschaft aller Profile (M13: `aimless` rund 15 Käufe je Run); mehr Credits übrig, die Rate wird für `aimless` vermutlich leichter.
- Der Vertrauensschub ist nur eine Ausnahme von der Kaufsperre bei offenen Raten.
- Im naiven Cantina-Spiel steht der Wirt immer zuerst in der Liste; er spricht also vor allem mit einer Figur, ein deutlicher Abstand zu „engste zuerst“ ist nicht zu erwarten.
- Verdeckte Karten: Expeditionen zählt nur schwere Missionen, die der Bot nur bei sichtbarer Karte fliegt; als zweite oder dritte Karte öffnet sie sich für ihn nie (M13, `aimless`: 0 von 2 verdeckten Ziehungen mit Fortschritt). Selbstversorgung: 5 von 9, Fächervielfalt: 3 von 5 mit Fortschritt am Ende. Offen beim Owner vor M14: diese Karten „angekündigt“ (immer sichtbar) wie den Lieferauftrag?

Vergleichslauf 2026-11-30 (`20261130_par_before`/`_after`, `aimless`, 3 Eröffnungen, Seeds 1–8, bis Sol 10): alle 24 Runs Aktion für Aktion gleich. Der Grundaufbau ist bis dahin unverändert; Händlerbesuche kamen in diesem Fenster nicht zum Tragen.

Nachtrag Spielregel (Owner 2026-11-30): Karte 2 und 3 öffnen spätestens nach 5 bzw. 12 Phase-2-Solen (`run.objective_reveal_by_sol`), früher mit Fortschritt, und bleiben offen. Damit entfällt die oben genannte Lücke bei verdeckten Karten; `focus` verliert durch die Sichtbarkeit höchstens in den ersten 12 Solen von Phase 2.

Hypothese M14 [A]:
- `aimless` gewinnt eher mehr als in M13 (13/48), weil er jetzt fünf Ziele verfolgt, die er nie erfüllte; die geschenkten Handels- und Darlehenserfolge werden seltener.
- `default` rückt näher an `focus`: Nach Wegfall der 3-von-10-Sole trennen beide nur Vorausschau und Zielgewicht. Der Wunsch „deutlich seltener als heute“ wird durch diesen Umbau allein wahrscheinlich nicht erfüllt.
- `focus` verliert etwas, weil verdeckte Ziele erst ab erstem Fortschritt zählen.

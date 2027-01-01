# Test-Bot: Spielertypen und Vorausschau (Stufe 1)

Stand 2026-11-30. Anlass: Audit `2026-11-29-bot-audit.md` (H1–H3, H5, H6, M1). Owner hat die drei Spielertypen, die Vorausschau (1/3/6 Sole, ersetzt die „3 von 10 Sole“) und „nur Stufe 1“ bestätigt. **[A]** = Deutung bei der Umsetzung, nicht vom Owner entschieden. Spielwerte bleiben unverändert.

Status: Stufe 1 umgesetzt 2026-11-30 (Bot-Tests 382, schnelle Tests 2589 grün), gemessen als M14 (Ergebnis unten).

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

**Händler ohne sichtbares Handelsziel** (Owner 2026-11-30, nach M16; ersetzt „ein Angebot je Besuch“): alle Profile kaufen jedes bezahlbare Angebot in Angebotsreihenfolge, wie es das Spiel erlaubt. Ratenzahlung für `aimless` steht in der Regelfolge hinter dem Händler.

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

Ausgangsmessung `20261130_m14`: Commit `8e409ed3`, gestartet 2026-11-30 10:46.

Vergleichslauf 2026-11-30 (`20261130_par_before`/`_after`, `aimless`, 3 Eröffnungen, Seeds 1–8, bis Sol 10): alle 24 Runs Aktion für Aktion gleich. Der Grundaufbau ist bis dahin unverändert; Händlerbesuche kamen in diesem Fenster nicht zum Tragen.

Nachtrag Spielregel (Owner 2026-11-30): Karte 2 und 3 öffnen spätestens nach 5 bzw. 12 Phase-2-Solen (`run.objective_reveal_by_sol`), früher mit Fortschritt, und bleiben offen. Damit entfällt die oben genannte Lücke bei verdeckten Karten; `focus` verliert durch die Sichtbarkeit höchstens in den ersten 12 Solen von Phase 2.

Hypothese M14 [A]:
- `aimless` gewinnt eher mehr als in M13 (13/48), weil er jetzt fünf Ziele verfolgt, die er nie erfüllte; die geschenkten Handels- und Darlehenserfolge werden seltener.
- `default` rückt näher an `focus`: Nach Wegfall der 3-von-10-Sole trennen beide nur Vorausschau und Zielgewicht. Der Wunsch „deutlich seltener als heute“ wird durch diesen Umbau allein wahrscheinlich nicht erfüllt.
- `focus` verliert etwas, weil verdeckte Ziele erst ab erstem Fortschritt zählen.

## Ergebnis M14 (`20261130_m14`, 144 Runs, 0 Abbrüche, gleiche Ziehungen wie M13)

Gemessen sind Bot-Umbau **und** Aufdeckregel zusammen; die Wirkungen sind nicht trennbar. Sieg = mindestens 2 Ziele erfüllt, je Profil 48 Runs.

| | `aimless` M13 → M14 | `default` | `focus` |
|---|---|---|---|
| Siege | 13 → 15 | 30 → 40 | 40 → 40 |
| Siege bis Sol 85 | 7 → 12 | 12 → 24 | 19 → 23 |
| 3 von 3 | 1 → 5 | 8 → 20 | 20 → 20 |
| Siege Labor / Hangar / Cantina (je 16) | 5 / 0 / 10 | 13 / 15 / 12 | 11 / 13 / 16 |
| Ratenziel erfüllt (von 29) | 18 → 22 | 12 → 15 | 21 → 15 |
| Credits am Ende (Median) | 342 → 530 | 366 → 1963 | 754 → 2253 |

Abgleich mit der Hypothese: `aimless` gewinnt eher mehr (eingetreten); `default` rückt an `focus` (stärker: Gleichstand bei verschiedenen Verläufen, nur 8 gleiche Zielergebnisse); `focus` verliert etwas (nicht eingetreten). Cantina-Kreis bei `aimless` 0/8 → 8/8 (Median Sol 62, wie `focus`) — die Annahme „vor allem Wirt, kein Abstand“ war falsch herum: schon das naive Reden erfüllt das Ziel. `aimless`-Siege mit Kreis-Karte 7/8, ohne 8/40.

Ziel des Owners verfehlt: Anfänger rund 31 % Siege statt fast nie; `default` nicht seltener als `focus`.

Aufdeckregel: Das früheste erfüllte Ziel liegt bei Sol 55, Karte 3 ist dann längst offen; kein Ziel war beim Aufdecken schon erfüllt.

**Bot-Befund (aus den Berichten ausgezählt, nicht per Eingriff geprüft):** Beide Regeln stammen aus dem Darlehensziel (`focus`) und gelten seit dem Umbau auch für `default`; beide [A].
- Schiffe erst, wenn zusätzlich die volle Rate übrig ist: erstes Schiff in Runs mit / ohne Ratenkarte `default` Sol 68 / 45, `focus` 72 / 45, `aimless` 33 / 34; `default` insgesamt Sol 37 (M13) → 59, Geldmissionen je Run 45 → 38 (`aimless` 62).
- Zahlen erst bei Rate + zwei Sole Unterhalt, mit Lieferauftrag zusätzlich 1000 Cr + Zukauf: Sole mit mindestens 1300 Cr, fälliger Rate und ohne Zahlung kommen nur in Runs mit Lieferkarte vor (`default` und `focus` je 3 von 3, Ratenziel dort 0/3, `aimless` 2/3).
- Nicht erklärt: warum `focus` beim Ratenziel von 21 (M13) auf 15 fällt (Schiffsregel galt dort schon), und der spätere Schiffskauf auch ohne Ratenkarte (45 gegen 34).

Gegenrechnung Siegregel auf denselben Runs (gerechnet, `aimless`/`default`/`focus`): 3 von 3: 5/20/20; 3 von 3 bis Sol 90: 3/13/11; 2 von 3 bis Sol 75: 6/7/8. Keine trennt `default` von `focus`.

Nebenbefund: `aimless` hat weiter 0 Expeditionen und 0 Einsatzbreite (fliegt Missionen, beschafft aber keine Korvette — so spezifiziert); 680 abgelehnte Aktionen mangels Organika (M13: 588).

## Korrektur der Geld-Rücklagen (Owner 2026-11-30, nach M14)

Gilt nur für die vorbereitenden Profile; `aimless` bleibt Aktion für Aktion gleich, seine 48 Runs aus M14 gelten weiter. Ausgestaltung [A]:

| Stelle | bis M14 | jetzt |
|---|---|---|
| Schiffe (Regel und Frachter-Quelle) | erst, wenn zusätzlich die volle Rate übrig ist | Rate hält Schiffe nicht zurück (wie Einstellen und Befördern) |
| Rate zahlen | Rate + zwei Sole Unterhalt; mit Lieferauftrag + 1000 Cr + Zukauf | Rate + vom nächsten Einkommen ungedeckter Unterhalt (Warnung des Spiels) + Zukauf |
| Werkstoffe für die Lieferung kaufen | 1000 Cr müssen übrig bleiben | ungedeckter Unterhalt muss übrig bleiben |

Der Zukauf für Bauten (Krankenstation, Sicherheitszentrale) behält die 1000-Cr-Grenze. Händlerkäufe bleiben bei offener Rate gesperrt. Die Bewertung (`utility`) rechnet die offene Rate weiter in den Geldbedarf ein.

Hypothese Nachmessung `20261130_m15` (`default`, `focus`, 96 Runs): Ratenziel und Siege beider Profile steigen, erstes Schiff früher; der Abstand zwischen beiden bleibt klein. Risiko: Raten bleiben liegen, weil Schiffe das Geld zuerst nehmen.

Nachmessung `20261130_m15`: Commit `80eca2f2`, gestartet 2026-11-30 13:02.

## Ergebnis M15 (`20261130_m15`, 96 Runs, 0 Abbrüche, gleiche Ziehungen wie M14)

| Siege von 48 | `aimless` (M14, unverändert) | `default` M14 → M15 | `focus` M14 → M15 |
|---|---|---|---|
| bis Sol 100 | 15 | 40 → 44 | 40 → 44 |
| bis Sol 85 | 12 | 24 → 28 | 23 → 30 |
| 3 von 3 | 5 | 20 → 27 | 20 → 25 |
| Labor / Hangar / Cantina (je 16) | 5 / 0 / 10 | 15 / 16 / 13 | 14 / 15 / 15 |
| Ratenziel (von 29) | 22 | 15 → 22 | 15 → 21 |
| erstes Schiff (Median Sol) | 33,5 | 59 → 37 | 61 → 41 |
| Credits am Ende (Median) | 530 | 1963 → 1570 | 2253 → 1578 |

Hypothese eingetreten: Darlehen und Siege steigen, erstes Schiff früher, kein Abstand zwischen `default` und `focus` (nur 5 gleiche Zielergebnisse, je 4 Siege tauschen die Seite). Das Risiko „Raten bleiben liegen“ trat nicht ein; Sole mit mindestens 1300 Cr, fälliger Rate und ohne Zahlung: 0.

Nachgerechnet auf M15 (gerechnet, nicht gemessen; `aimless`/`default`/`focus`): Siegregel „Karte der Eröffnung plus eine weitere“ (Vorschlag Game-Designer) 11/43/43; ohne erfüllte Cantina-Stammrunde 4/36/35. 3 von 3: 5/27/25. Zählte die Eröffnungskarte nie: 9/28/26. Das ist die größte denkbare Wirkung von „`default` bereitet die Eröffnungskarte nicht vor“; die wirkliche ist kleiner, weil er das Naheliegende weiter tut (Labor-Karten erfüllt er vermutlich auch so). Mit der neuen Siegregel hätte ein solcher Spieler dort nur zufällige Siege (Hangar: keine ohne Korvette).

## Ergebnis M16 (`20261130_m16_haendler`, 144 Runs, 0 Abbrüche, gleiche Ziehungen)

Einzige Änderung (nur in der Messkopie): Der Bot darf ohne Handelskarte mehr als ein Angebot je Händlerbesuch kaufen; Geld-Rücklage und Kaufsperre bei offener Rate bleiben. Vergleich: `aimless` gegen M14, `default`/`focus` gegen M15.

| Werte je 48 Runs | `aimless` | `default` | `focus` |
|---|---|---|---|
| Siege bis Sol 100 | 15 → 11 | 44 → 44 | 44 → 43 |
| Siege bis Sol 85 | 12 → 7 | 28 → 26 | 30 → 29 |
| 3 von 3 | 5 → 3 | 27 → 24 | 25 → 22 |
| Käufe je Run ohne Handelskarte | 7,0 → 13,6 | 3,2 → 7,2 | 3,1 → 6,6 |
| Credits am Ende ohne Handelskarte (Median) | 1070 → 370 | 1726 → 738 | 1732 → 792 |
| Ratenziel (von 29) | 22 → 16 | 22 → 22 | 21 → 21 |

Die Deutung „Käufe verdrängen beim Anfänger die Raten“ passt zu Ratenziel und Geldstand, ist aber nicht am Einzelfall belegt. Bei den vorausschauenden Profilen frisst der Mehrkauf Geldüberschuss, ohne Siege zu ändern. Auch in Runs mit Handelskarte ändern sich die Käufe leicht (z. B. `aimless` 15,8 → 16,6). Übernahme in den Bot: für alle drei Profile (Owner 2026-11-30), umgesetzt.

## Nur eine Zielkarte für das 3./4. Run-Profil (Owner 2026-11-30, nach M16)

Gewollte Fehler für `default` (und `lean-explore`): **a** halbherzige Zielverfolgung und **b** nur ein Ziel im Kopf.

Prüfung von a am Code: Der Audit-Befund H3 gilt nur noch teilweise. Das Zielgewicht ist bereits anteilig (45 gegen 150), die Forschungsschwelle fällt bei sichtbarer Forschungskarte für alle Profile (so gewollt), die Schalter wirken für alle gleich naiv. In M17 erfüllt `default` die Forschungsziele wie `focus` (9/9 und 7/7, Median Sol 93 / 80 gegen 92 / 75): Es zählt offenbar, ob ein Gewicht da ist, kaum wie groß. a geht deshalb in b auf; das Gewicht selbst bleibt unverändert.

Umsetzung (`BotProfile::$oneCard`) [A]:

| Stelle | vorbereitete Karte | übrige Karten |
|---|---|---|
| Zielgewicht der Bewertung | wie bisher (0,3) | keines |
| Rücklagen, Zukauf, Rate vor Händlerkauf-Sperre, Lieferung | wie bisher | wie Anfänger |
| Ernteschutz, Korvettenwunsch, zusätzlicher Ausbau, Händler- und Cantina-Reihenfolge | wie bisher | wie Anfänger |
| naheliegende Aktion der Karte | ja | ja |

- Vorbereitet wird die erste gezogene Karte (ab Beginn von Phase 2 sichtbar), bis sie erfüllt ist. Dann rückt die nächste offene Karte nach (Owner 2026-12-31; bis dahin rückte keine nach).
- Die Vorausschau (3 Sole für Nahrung und Unterhalt) bleibt.
- Die Reihenfolge „Rate vor Händler“ gilt weiter je Profil, auch wenn das Darlehen nicht die vorbereitete Karte ist.

Messplan: nur `default` (48 Runs) gegen `20261130_m17_hunger`; `aimless` und `focus` sollen Aktion für Aktion gleich bleiben (Vergleichslauf). Hypothese [A]: Siege `default` 43 → 20–32 von 48, das Ziel von rund 14 wird nicht erreicht. Widerlegt, wenn `default` über 36 bleibt.

### Ergebnis M18 (2026-12-01, `20261201_m18_default`, 48 Runs; Kontrolle `20261201_m18_kontrolle`, 24 Runs)

Kontrolle: `aimless` und `focus` (Seeds 1–4) sind in allen 24 Runs identisch mit M17 (Aktionen, Sol-Werte, Ziele, Ausgang). Gleiche Ziehungen in allen 48 `default`-Runs.

| Gemessen | M17 `default` | M18 `default` | M17 `focus` (Vergleich) |
|---|---|---|---|
| Siege von 48 | 43 | **27** | 44 |
| davon Labor / Hangar / Cantina (je 16) | 15 / 16 / 12 | 10 / 7 / 10 | – |
| erfüllte Karten je Run 0 / 1 / 2 / 3 | 0 / 5 / 19 / 24 | 4 / 17 / 21 / 6 | 0 / 4 / 25 / 19 |
| 1. / 2. / 3. Karte erfüllt | 41 / 34 / 40 | 38 / 20 / 19 | 39 / 33 / 39 |
| Median Sol des Siegs | 83 | 88 | 83 |
| tiefstes Vertrauen | 45 | 41 | 48 |

- Hypothese (20–32 Siege) bestätigt; Zielquote rund 14 nicht erreicht. 2 Runs neu gewonnen, 18 verloren; keine vorzeitige Niederlage.
- Jeder Sieg enthält die vorbereitete Karte (27 von 38 Runs mit erfüllter erster Karte; 0 Siege ohne sie).
- Als nicht vorbereitete Karte nie mehr erfüllt: Forschungsvorsprung (0/6), Fächervielfalt (0/5), Einsatzbreite (0/6), Expeditionen (0/2), Lieferauftrag (0/6). Weiter erfüllt: Stammrunde, Handelspartner, Selbstversorgung (6/9), Ingenieursleistung (9/19), Darlehen (7/18), Kolonieblüte (6/14).

Nur nachgerechnet (kein Lauf, Bot spielt unverändert bis Sol 100), Siege `aimless` / `default` / `focus` von 48 bei anderer Siegregel; `aimless` und `focus` aus M17:

| Regel | `aimless` | `default` | `focus` |
|---|---|---|---|
| 2 von 3 bis Sol 100 (heute) | 11 | 27 | 44 |
| 2 von 3 bis Sol 95 | 11 | 23 | 41 |
| 2 von 3 bis Sol 90 | 9 | 19 | 32 |
| 2 von 3 bis Sol 88 | 8 | 17 | 31 |
| 2 von 3 bis Sol 85 | 7 | 10 | 28 |
| 3 von 3 bis Sol 100 | 3 | 6 | 19 |
| Zielquote Owner | ≤ 2 | rund 14 | 34–38 |

Keine dieser Regeln trifft alle drei Zielquoten.

## Anfänger-Grundaufbau: Bewertung, zurückgestellt (2026-12-01)

Owner 2026-12-01: Weitere Detailverbesserungen an den Bots bringen aktuell nicht weiter; Vorrang haben bekannte Punkte, Fehler und ein gut spielbares Spiel für lokale Tests. Es wird nichts umgesetzt und nicht gemessen.

Bewertung des game-designers (Wirkungen sind Annahmen, nicht gemessen), für eine spätere Wiederaufnahme:

- Optionen: A nur kritische Reparatur (Annahme 6–8 Siege statt 11, empfohlener erster Schritt), B höchstens zwei Wohnhabitate (8–10), C kein Sparziel (8–13, widerspricht der Spielertypen-Tabelle), D billigsten Ausbau zuerst (5–9).
- Höchstens 2 Siege sind allein über den Bot unwahrscheinlich; auch Spielwerte oder Ziele (früh erfüllte Cantina-Stammrunde) wären nötig.
- Gemeldeter Bot-Fehler, nicht nachgeprüft: `freeZoneTile` sieht Gelände und Funde verdeckter Felder.

# Kolonisten oder Nexus: Varianten (T71)

Stand 2027-01-01 · game-designer · Vorschlag, nichts davon ist entschieden oder umgesetzt.

Kennzeichnung: **[M]** gemessen (Quelle dabei) · **[G]** aus Config oder Code gerechnet · **[A]** Annahme oder eigene Deutung · **(Owner)** Owner-Aussage. Alle neuen Werte sind [A]. M-Nummern: `2026-12-29-messung-funde-felder.md`.

## 1. Bestandsaufnahme

### Wo der Spieler heute abwägt

| Entscheidung | Kolonisten | Nexus | Häufigkeit je Run | Ist es eine Wahl? |
|---|---|---|---|---|
| Heimatkanal | +3 Vertrauen je Uplink-Stufe, 10 Sole, klingt ab | keine Relaisvergütung | 0,85–1,2 [M56d], höchstens 5 [G] | Ja, kurz unter einer Stufengrenze. Sonst ist Nichtstun richtig. |
| Schiff auf Nexus-Kredit | −3 Vertrauen für einen Sol | Schiff ohne Credits, dafür Schuld | beim Menschen unbekannt, bei den Bots 0 (der Bot-Aufruf kennt nur Barkauf) | Kaum. Kredit ist fast immer besser, siehe unten. |
| Kolonisten-Zulage | +1 / +2 / +3 für einen Sol | – | nicht ausgewertet | Keine Wahl gegen den Nexus, nur Credits gegen Vertrauen. |
| Sanktion | – | Gebühr oder Berater | höchstens 1; 95 von 144 Runs [M21 B] | Echte Wahl, aber die Kolonisten kommen nicht vor. |
| Raten und Lieferauftrag | Credits und Organika fehlen in der Kolonie | Fortschritt der Aufgabe | nur, wenn gezogen | Mittelbar. Wer die Aufgabe will, zahlt. |

Fazit: Im ganzen Run gibt es etwa eine Entscheidung, in der beide Seiten etwas verlangen. Alle gehen vom Spieler aus. Der Nexus fragt nie etwas, das die Kolonisten trifft.

### Was Prüfungen und Schulden wirklich tun (am Code geprüft)

- **Die Prüfungen sehen weder Schulden noch Vertrauen.** Sie vergleichen nur den Fortschritt der Aufgaben (`game/src/rules/objectives.ts:109`, `:162`). Nur die dritte hat eine Folge.
- **Schulden haben bis zur Grenze keine Folge.** Es gibt keine Zinsen und keinen Punktabzug (`objectives.ts:216`). Der Run startet bei 3000 und endet über 12000 (`run.ts:98`), es bleiben also 9000 Spielraum [G]. Kein Bot-Lauf scheiterte daran [M36]. Sinken kann die Schuld nur über „Nexus auszahlen“.
- **Der Kredit ist dadurch fast geschenkt.** Ohne diese Aufgabe wird er nie zurückgezahlt. Frachter und Korvette kommen sogar früher als beim Barkauf (`hangar.ts:121`). Der Abzug gilt einen Sol, und zwei Kredite im selben Sol zählen wie einer (`tick.ts:141`).
- **Der Kaufdialog nennt den Vertrauensverlust nicht**, nur die Schuld (`frontend/src/lib/components/HangarDialogs.svelte:156`, `de.json:784`). Das widerspricht „Folgen vor dem Klick“.

### Warum kurze Abzüge nicht wehtun

Vertrauen wirkt fast nur über seine Stufen. Stabil reicht von 40 bis 59. Der gemessene Median an Sol 70 liegt bei 52 (Heimatkanal-Entwurf). Ein Abzug von 3 bis 6 für ein paar Sole ändert dort nichts [G]. Jede Variante „Credits jetzt, etwas weniger Vertrauen für ein paar Sole“ ist deshalb mitten in der Stufe geschenktes Geld. **Ein Abzug muss groß sein oder bleiben, damit er zählt.** Das entscheidet unten über die Reihenfolge.

## 2. Varianten

Die Beispielkolonien stammen aus dem Heimatkanal-Entwurf, jeweils an Sol 70 mit Heimweh −7 [G]: **48** (Cantina Stufe 2), **52** (dazu Krankenstation und Leitstelle), **56** (Cantina Stufe 2 und Religiöse Stätte).

### V1 (klein): Der Kredit bleibt in Erinnerung

Ein Schiff auf Nexus-Kredit kostet 3 Vertrauen bis zum Ende des Runs statt für einen Sol, und zwar je Schiff.

- **Spieler:** Im Kaufdialog steht am Kredit „−3 Vertrauen bis zum Ende des Runs“ neben der neuen Schuld. Ein Kauf, der über die Schuldengrenze führt, wird vorher angezeigt (schon in der ROADMAP).
- **Beispiel:** An Sol 24 fehlen 200 Credits für einen Frachter. Zwei Funde liegen offen. Der Spieler nimmt den Kredit, weil ihm noch viel Platz bis Unruhig bleibt. An Sol 50 steht er bei 59 und spart lieber auf das nächste Schiff.
- **Beide Seiten:** Kredit ist richtig, wenn das Schiff jetzt gebraucht wird. Bar ist richtig, wenn der Spieler Zufrieden halten will oder „Nexus auszahlen“ gezogen hat.
- **Häufigkeit:** 0–3, nur mit Hangar. Allein trägt V1 das Thema nicht.
- **Lore:** Der Kauf bindet die Kolonie enger an den Nexus. Die Leute, die das abarbeiten, wurden nicht gefragt.
- **Oberfläche:** Kaufdialog im Hangar, eine Zeile im Vertrauens-Popup.
- **Regeln:** `hangar.ts` (`requestShip` schreibt ein Ereignis), `tick.ts` (`trustBreakdown`), `state.ts` (`trustParts`), `api/shell.ts`, `solReport.ts`, Texte.
- **Risiken:** gering. Ein Kredit bleibt für arme Kolonien attraktiv, das ist gewollt [A].
- **Bot:** nichts. Er kauft nie auf Kredit, seine Läufe bleiben gleich. Die Wirkung ist damit auch nicht messbar.

### V2 (klein): Wem gehört die Leitung?

Der Heimatkanal bekommt ein Gegenstück. Ist die Leitung frei, kann der Spieler sie den Kolonisten geben (wie heute) oder zehn Sole ganz dem Nexus vermieten: doppelte Relaisvergütung, dafür −3 Vertrauen je Uplink-Stufe. Beide teilen sich dieselbe Pause.

- **Beispiel:** Sol 32, Vertrauen 51, Uplink-Stufe 1. Der Nexus zahlt 450 Credits zusätzlich [G], das Vertrauen sinkt auf 48, die Stufe bleibt. Bis Sol 52 ist die Leitung für die Kolonisten nicht zu haben.
- **Beide Seiten:** Kurz unter 60 lohnt sich der Kanal. Knapp über 60 oder knapp über 40 schadet die Vermietung. **Dazwischen ist sie fast immer richtig**, und das ist die meiste Zeit.
- **Häufigkeit:** 2–4. **Aufwand:** klein. **Lore:** sehr stimmig. Vermietet der Direktor die Leitung ganz, fallen auch die wenigen privaten Gespräche weg.
- **Oberfläche:** zweiter Knopf beim Heimatkanal. **Regeln:** `homeChannel.ts`, `tick.ts`, `api/commandCenter.ts`.
- **Risiken:** Routineklick alle 20 Sole, geschenkte Credits im frühen Spiel.
- **Bot:** vermietet, wenn die Stufe in allen zehn Solen gleich bleibt und der Kanal in dieser Zeit nichts brächte.

### V3 (klein bis mittel): Wer bekommt die Prämie?

Besteht die Kolonie eine Nexus-Prüfung, zahlt der Nexus eine Prämie. Der Spieler behält sie (400 Credits) oder verteilt sie (+4 Vertrauen für zehn Sole). Damit bekäme auch die zurückgestellte Idee A9 (Nexus-Boni für schnellen Fortschritt) eine Form.

- **Beispiel:** Die erste Prüfung an Sol 39 ist bestanden. Die Kolonie steht bei 57 und hat Kolonieblüte gezogen, also verteilt der Spieler. An der zweiten steht eine Rate an, und er behält die Credits.
- **Beide Seiten:** Nahe an 60 ist Verteilen besser, bei knapper Kasse Behalten.
- **Häufigkeit:** höchstens 3, nur in Phase 2. **Aufwand:** klein bis mittel. **Lore:** Die Kolonisten haben die Arbeit gemacht, der Vertrag nennt aber nur den Konzessionär.
- **Oberfläche:** Karte Nexus, Hinweis im Nexus-Funk. **Regeln:** `objectives.ts` (`nexusCheckpoint`), `tick.ts`, `api/log.ts`.
- **Risiken:** Sie belohnt, wer ohnehin vorn liegt. Gezieltes Spiel gewinnt schon 69–75 von 96 [M56d], die Grenze des Ziels liegt bei 77. Normales Spiel verfehlt die Prüfungen häufiger [M20] und hätte weniger davon.
- **Bot:** verteilt, wenn er damit Zufrieden erreicht, sonst behält er.

### V4 (mittel, Empfehlung): Anfragen des Nexus

Fünfmal im Run fragt der Nexus etwas an, das die Kolonisten trifft. Der Spieler sagt zu oder ab, und die Kolonisten merken sich die Antwort bis zum Ende des Runs.

| Antwort | sofort | bis zum Ende des Runs |
|---|---|---|
| Zusagen | +300 Credits | −3 Vertrauen |
| Absagen | – | +1 Vertrauen |
| keine Antwort nach drei Solen | – | – |

Termine: Sol 14, 28, 42, 56 und 70. Sie liegen zwischen den Prüfungen (rund Sol 39, 59 und 74 [G]). Nach Sol 70 kommt keine mehr, weil eine Zusage dann fast nichts kosten würde. Kein Glücksspiel, keine Strafe für eine Absage.

**Was der Spieler sieht** (Beispieltexte):

> **Nexus:** „Am Relais steht eine Messreihe an, die nur nachts möglich ist. Wir brauchen dafür acht Ihrer Kolonisten und vergüten den Einsatz mit 300 Credits.“
>
> Knöpfe: **Zusagen** (+300 Cr, −3 Vertrauen) · **Absagen** (+1 Vertrauen)
> Darunter: Die Kolonisten merken sich deine Antwort bis zum Ende des Runs. Bisher: 1 Zusage, 1 Absage, zusammen −2 Vertrauen.

> Nach einer Zusage: In der Küche stehen am Morgen noch die vollen Teller der Nachtschicht. Als du hereinkommst, hört das Gespräch auf.
>
> Nach einer Absage: Du hängst die Absage neben den Schichtplan. Am Abend hat jemand „Danke“ daruntergeschrieben.

Weitere Anlässe: Gesundheitsdaten der Kolonisten weitergeben, den freien Tag streichen, für Werbebilder des Nexus lächeln, die Dienstzeit um einige Wochen verlängern.

**Gespieltes Beispiel.** Sol 14: Der Spieler braucht Credits für den zweiten Berater und sagt zu. Sol 28: Er liegt bei 51, hat Luft nach unten und sagt wieder zu. Sol 42: Kolonieblüte ist aufgedeckt, er sagt ab. Sol 56: Die Religiöse Stätte steht, er sagt ab. Sol 70: Ihm fehlen Punkte zu 60, und er ärgert sich über die Nachtschicht von Sol 14. Er sagt ab und gibt die Leitung frei.

**Warum beide Seiten manchmal richtig sind** [G], Vertrauen an Sol 70 nach allen fünf Antworten:

| Kolonie | 0 Zusagen | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|---|
| 48 | 53 | 49 | 45 | 41 | **37** | **33** |
| 52 | 57 | 53 | 49 | 45 | 41 | **37** |
| 56 | **61** | 57 | 53 | 49 | 45 | 41 |

Fett heißt: andere Stufe (ab 60 +2 AP, unter 40 −1 AP). Bis Sol 90 zieht Heimweh noch zwei Punkte ab.

- Jede Kolonie verträgt eine andere Zahl an Zusagen. Die Frage ist nicht „für wen bin ich?“, sondern „kann ich mir diese Zusage noch leisten?“.
- Kolonie 56 hält mit fünf Absagen etwa Sol 60 bis 90 lang Zufrieden. Das sind rund 60 AP gegen 1500 Credits, also 25 Credits je AP. Der Heimatkanal kostet rund 23. Die Preise passen zusammen.
- Kolonie 52 kommt mit fünf Absagen auf 57 und mit dem Heimatkanal auf 60. Die beiden Mechaniken ergänzen sich.
- Die gezogenen Aufgaben verschieben die Antwort, ohne dass es eine Sonderregel braucht.

**Häufigkeit:** 5 je Run, etwa alle 14 Sole, davon eine früh in Phase 2. **Lore:** Vertrauen ist Erinnerung. Wer Leute nachts arbeiten lässt, bekommt das nach zehn Tagen nicht vergessen.

**Heimweh** bleibt unverändert und steht als eigene Zeile da. Fünf Absagen bringen +5, Heimweh kostet bis dahin 7 [G]. Es bleibt also spürbar (Owner).

**Oberfläche:** Die Anfrage steht oben auf der Karte Nexus der Kommandozentrale, der Reiter zeigt seine vorhandene Zahl. Der Nexus-Funk meldet sie und führt hin. Die Karte Kolonisten und das Vertrauens-Popup bekommen die Zeile „Deine Antworten“. Kein Popup, keine Unterbrechung; am letzten Sol erinnert der Dialog beim Beenden des Sols, wie bei der Sanktion.

**Regeln und Dateien:** neu `game/src/rules/nexusRequests.ts`. Wie beim Heimatkanal reicht die Ereignisliste als Speicher. Dazu `tick.ts` (`trustBreakdown`, neue Quelle), `state.ts` (`trustParts`), `actions.ts`, `events.ts`, `api/commandCenter.ts`, `api/log.ts`, `api/shell.ts`, `solReport.ts`, `config/game.ts`, die Karte der Kommandozentrale, `SolButton.svelte`, fünf Textpaare in zwei Sprachen. Doku: GDD §14 und §15, Glossar, Referenz. **Aufwand:** mittel.

**Risiken**

- **Dominante Wahl:** Mitten in Stabil sind die ersten Zusagen billig. Das ist der Preis der Stufen. Ob der Vorrat an Zusagen knapp genug ist, zeigt die Messung.
- **Lästigkeit:** gering bei fünf Klicks. Gleiche Anfragen in jedem Run nutzen sich ab, deshalb wechselnde Anlässe.
- **Todesspirale:** Fünf Zusagen ohne jedes Vertrauensgebäude ergeben an Sol 91 noch 26 statt 41. Hungert dann die halbe Kolonie drei Sole lang (−30), endet der Run; heute überlebt er mit 11 [G]. Die Nexus-Warnung, die Vorschau und die Zulage bleiben. Ich halte das für gewollt: „Wer zu sehr für den Nexus optimiert, verliert das Vertrauen der Siedler“ (GDD §15). Kein Abzug wächst von selbst weiter.
- **Widerspruch zum GDD:** §14 nennt Vertrauen „kein Vorrat, den man anspart“. Die Antworten wären ein kleiner, begrenzter Posten, der bleibt (−15 bis +5). Das braucht eine Owner-Entscheidung.

**Bot:** Er sagt ab, wenn Kolonieblüte offen ist, wenn die Zusage ihn unter 40 drückt oder wenn er mit Absagen 60 erreichen kann. Sonst sagt er zu. `aimless` sagt immer zu. Für die Messung braucht es außerdem zwei feste Haltungen (`+nexus`, `+colonists`). Die Schreibweise `focus+trust` kennt heute nur einen Zusatz und muss dafür erweitert werden.

### V5 (mittel): Freie Stunden

Der Spieler gibt übrige AP für eine Seite aus: Zuarbeit für den Nexus (2 AP für 60 Credits) oder Hilfe in den Quartieren (2 AP für +2 Vertrauen im nächsten Sol), einmal je Sol.

- **Beispiel:** Sol 78, drei AP sind übrig, das Vertrauen steht bei 58. Zwei AP gehen in die Quartiere, am nächsten Sol ist die Kolonie Zufrieden und bekommt 2 AP zurück.
- **Beide Seiten:** nahe 60 die Kolonisten, sonst der Nexus. Auch hier ist der Nexus mitten in der Stufe immer richtig.
- **Häufigkeit:** spät fast jeden Sol. **Lore:** Der Direktor packt selbst mit an oder schreibt Berichte.
- **Oberfläche:** Karten Kolonisten und Nexus. **Regeln:** neue Aktion, `tick.ts`, `config/game.ts`.
- **Risiken:** tägliche Pflichtübung, nimmt späten AP den Druck, und 2 AP kaufen 2 AP zurück, sodass die Kolonieblüte fast kostenlos gehalten wird. Als Ziel für übrige AP gibt es bessere Ideen im Pool.
- **Bot:** letzte Regel der Liste; er nutzt sie jeden Sol und würde den Wert überschätzen.

### Vergleich

| | Häufigkeit | Zwiespalt | immer richtige Seite? | Aufwand | Wirkung auf Siege [A] |
|---|---|---|---|---|---|
| V1 Kredit | 0–3 | mittel | nein, wenn der Abzug bleibt | klein | bei Bots keine |
| V2 Leitung | 2–4 | mittel | mitten in der Stufe der Nexus | klein | leichter |
| V3 Prämie | 0–3 | schwach, beides ist gut | nein | klein bis mittel | leichter, vor allem gezielt |
| V4 Anfragen | 5 | stark | nein, solange Zusagen knapp sind | mittel | etwa gleich |
| V5 Stunden | fast täglich | schwach | mitten in der Stufe der Nexus | mittel | leichter |

## 3. Empfehlung

**V4 als Kern, V1 im selben Umbau.** Beide benutzen dieselbe Zeile „Deine Antworten“: Ein Schiff auf Kredit zählt wie eine Zusage. Der Spieler lernt eine Regel: Was du für den Nexus entscheidest, merken sich die Kolonisten.

V3 kommt später infrage, wenn gezieltes Spiel Luft nach oben bekommt. V2 erst, wenn die Messung zeigt, dass fünf Anfragen zu wenig sind; die bleibende Erinnerung würde auch dort das Problem der geschenkten Credits lösen. V5 empfehle ich nicht.

**Stärkste Gegenrede:** Wer seine Aufgaben kennt, hat die Antwort für den ganzen Run. Mit Kolonieblüte sagt er fünfmal ab, mit „Nexus auszahlen“ fünfmal zu. Aus fünf Entscheidungen wird eine, und der Rest sind Klicks.

Der Einwand trifft zum Teil. Kolonieblüte liegt in 39 von 96 Runs [M54], dort ist die Antwort spät weitgehend klar. In den anderen Runs entscheidet die Zahl der verkraftbaren Zusagen, und die ändert sich mit Gebäuden, Heimweh und Hunger. Der Messplan prüft das direkt: Liegen die Antworten des Bots fast alle auf einer Seite, ist V4 in dieser Form gescheitert. Dann wechselt als nächster Schritt das Angebot, zum Beispiel Werkstoffe statt Credits. Das macht jede Anfrage zu einer eigenen Frage.

Zweiter Einwand: Ein früher Fehler hängt bis zum Ende nach. Er kostet 4 Punkte gegenüber einer Absage, und Cantina, Gesundheit oder Krankenstation holen das auf. Die Folge steht vor dem Klick da.

## 4. Messplan

Je Schritt eine Änderung; Mechanik und Bot-Regel zählen zusammen. Vergleich mit M56d auf denselben 32 Karten. Vorher prüfen, ob `master` noch genau dem Stand von M56d entspricht, sonst zuerst den Vergleichswert neu messen. Die Dauer wird vor jedem Batch geschätzt und freigegeben.

**Schritt 1, V1:** kein Batch. Die Bots kaufen nie auf Kredit, die Bot-Snapshots müssen unverändert bleiben. Ob der Abzug passt, zeigt nur ein Handtest.

**Schritt 2, V4:** 576 Läufe: `default` und `focus`, je mit eigener Bot-Regel, `+nexus` (immer zusagen) und `+colonists` (immer absagen), je 96.

| Messgröße | M56d [M] | Erwartung [A] |
|---|---|---|
| Siege `default` / `focus`, Bot-Regel | 27 / 71 | 26–33 / 70–76 |
| Siege `+nexus` | – | 25–33 / 65–75 |
| Siege `+colonists` | – | 24–32 / 69–77 |
| Kolonieblüte erfüllt von 39, `default` / `focus` | 16 / 21 | Bot-Regel und `+colonists` 18–24 / 25–31, `+nexus` höchstens 8 / 14 |
| Zusagen mit Bot-Regel | – | 30–70 % |
| Sole unter Stabil bei `+nexus`, ab Sol 61 | – | 15–40 % |
| Niederlagen durch Vertrauen | 0 [M54] | 0–2, bei `+nexus` höchstens 4 |

**Anhalten, wenn** eines zutrifft:

- `focus` gewinnt mehr als 77 oder `default` weniger als 21 oder mehr als 35 Runs.
- Eine feste Haltung liegt in beiden Profilen mehr als 6 Siege vor der anderen: Eine Seite ist immer besser.
- Die Bot-Regel sagt in beiden Profilen über 80 % oder unter 20 % zu: Die Entscheidung ist keine.
- Mit der Bot-Regel verlieren mehr als 2 von 96 Runs durch Vertrauen, mit `+nexus` mehr als 5.
- Eine Eröffnung verliert mehr als 6 von 32 Siegen gegenüber M56d.

**Schritt 3, nur ein Hebel nach Befund:** Zusagen zu stark: −3 auf −4 Vertrauen. Absagen zu stark: +1 auf 0. Beide Haltungen gleich, aber die Antworten einseitig: Angebote abwechseln. Danach ein neuer Batch mit eigener Erwartung.

**Grenze:** Siege sagen nichts darüber, ob sich der Zwiespalt gut anfühlt. Nach Schritt 2 gehört ein Handtest dazu: Hat der Spieler bei mindestens zwei Anfragen gezögert?

## 5. Widersprüche und offene Punkte

1. **Nexus-Forderungen:** Im Druckkonzept vom 2026-11-30 steht unter den Zielquoten des Owners: „Der Nexus fordert nur, was er schon fordert … keine Änderung daraus.“ V4 bringt Anfragen, die der Spieler folgenlos ablehnen kann, und keine Forderungen. Ich lese T71 als neueren Auftrag [A].
2. **Vertrauen als Vorrat:** siehe V4, GDD §14 müsste angepasst werden.
3. **Seltener Nexus:** GDD §15 sagt, der Nexus greife nur selten ein. Fünf Anfragen ohne Strafe halte ich für vereinbar [A].
4. **Text zur Niederlage:** Sagt ein Spieler oft zu und verliert durch Vertrauen, muss das Ende von den Kolonisten kommen. Der Nexus-Funk meldet heute noch das Ende der Konzession (ROADMAP T71).

## 6. Fragen an den Owner

1. **Dürfen sich die Kolonisten Entscheidungen bis zum Ende des Runs merken?** *Empfehlung:* ja, als eigener kleiner Posten. Ohne das bleiben Zusagen in der Mitte von Stabil fast kostenlos.
2. **Darf der Nexus fünfmal je Run etwas anfragen, das der Spieler ohne Strafe ablehnen kann?** *Empfehlung:* ja.
3. **Soll ein Schiff auf Kredit ebenso in Erinnerung bleiben?** *Empfehlung:* ja, mit Anzeige im Kaufdialog. Die fehlende Anzeige sollte auch ohne T71 nachgetragen werden.

## 7. Rückmeldung des Owners (2027-01-01)

- **V1:** guter Ansatz, im Playtest genauer prüfen. Gebaut.
- **V2:** als Idee zurückgestellt (Ideenpool).
- **V3:** interessant, noch nicht entschieden.
- **V4:** ja, aber der Nexus soll „weniger freundlich“ sein: Er bittet um etwas, und wer ablehnt, hat einen anderen Nachteil, „z.B. kann keine Schiffe auf Kredit kaufen für N Sole oder so“.
- **V5:** nein.

### V4 überarbeitet (Zwischenstand, ersetzt durch den nächsten Abschnitt)

Der Nexus bezahlt eine Zusage nicht mehr. Der Spieler wählt zwischen einem bleibenden Abzug beim Vertrauen und einem befristeten Nachteil beim Nexus.

| Antwort | Vertrauen bis zum Ende des Runs | Nexus |
|---|---|---|
| Zusagen | −3 | nichts |
| Absagen | +1 | Nachteil der Anfrage für zehn Sole |
| keine Antwort nach drei Solen | – | Nachteil der Anfrage für zehn Sole |

Jede Anfrage nennt ihren Nachteil vor der Antwort. Vorgesehen sind drei:

1. **Keine Relaisvergütung.** Trifft jede Kolonie mit Uplink-Station. Läuft gerade der Heimatkanal, beginnt die Frist erst danach, sonst wäre die Absage kostenlos.
2. **Höhere Preise beim Nexus** für Organika, Werkstoffe und Schiffe.
3. **Kein Kredit und längere Lieferzeiten.** Die Kreditsperre allein (Beispiel des Owners) träfe nur, wer gerade ein Schiff auf Kredit will. Zusammen mit der Lieferzeit trifft sie mehr Kolonien.

Häufigkeit: vier statt fünf Anfragen, weil der Nexus laut GDD §15 nur selten eingreift. Der Abzug nutzt die Vertrauensquelle aus V1.

Risiken: Trifft ein Nachteil den Spieler nicht, ist die Absage geschenkt (+1). Mit der Messung ist deshalb zu prüfen, wie oft jede der drei Anfragen abgelehnt wird. Der Messplan aus §4 bleibt, seine erwarteten Zahlen müssen vorher neu aufgestellt werden, weil die 300 Credits je Zusage entfallen.

### V4 gebaut (Owner 2027-01-01)

Owner zum Zwischenstand: „die Zusage an den Nexus hat dann aber gar kein Vorteil für den Spieler.. hier könnte man doch sowas machen wie Lieferzeiten verkürzen ... oder extra versorgungsabwurfe mit direkt ins Koloniezentrum“. Und: „muss aber nicht alles jetzt sein“.

Jede Anfrage hat deshalb einen Gefallen (Zusage) und einen Nachteil (Absage) zum selben Thema: Leitung, Lieferzeiten, Vorräte und Preise. Werte in `game.nexus_requests` und `docs/game-reference.md` §13, alle sind Annahmen. Nach einem Review am selben Tag bleibt der Heimatkanal zu, solange der Nexus nach der Leitung fragt; ohne arbeitende Uplink-Station fragt er nicht danach.

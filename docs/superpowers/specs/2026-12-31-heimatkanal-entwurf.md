# Heimatkanal: Entwurf

> **Umgesetzt am 2027-01-01** (Owner-Freigabe), mit einer Änderung: Der Owner möchte, dass der Kanal nachwirkt, „bevor der Effekt ganz verpufft“. Nach den zehn Solen klingt das Vertrauen deshalb über fünf Sole ab (`fade_sols`). Annahme: Die Nachwirkung liegt in der Pause und kostet nichts extra. Damit deckt ein Fenster die zwölf Sole der Kolonieblüte eher ab, als unten steht; die Messung muss das zeigen.

Stand 2026-12-31 · game-designer · noch nicht umgesetzt. Erster Baustein von „Kolonisten oder Nexus“ (ROADMAP T71, GDD §15).

Kennzeichnung: **[M]** gemessen (`2026-12-29-messung-funde-felder.md`, M55/M56) · **[G]** gerechnet · **[A]** Annahme · **(Owner)** Owner-Aussage.

## 1. Die Mechanik

Der Direktor gibt die Leitung der Uplink-Station zehn Sole lang den Kolonisten, damit sie mit ihren Familien sprechen. In dieser Zeit steigt ihr Vertrauen, und der Nexus zahlt keine Relaisvergütung. Danach braucht der Nexus die Leitung zehn Sole selbst, erst dann kann der Direktor sie wieder freigeben.

| Stufe der Uplink-Station | Vertrauen | Verzicht je Sol | Verzicht für zehn Sole |
|---|---|---|---|
| 1 | +3 | 45 Cr | 450 Cr |
| 2 | +6 | 90 Cr | 900 Cr |
| 3 | +9 | 135 Cr | 1350 Cr |

Es gibt genau einen Knopf, keine Auswahl und keinen Abbruch. AP kostet er nicht. Heimweh bleibt unverändert (Owner) und steht weiter als eigene Zeile da.

## 2. Entscheidungen

### Form: feste Buchung, zehn Sole, danach zehn Sole Pause

- **Buchung statt Schalter.** Der Gesamtpreis steht vor dem Klick fest. Einen Schalter müsste der Spieler jeden Sol neu abwägen, oder er bliebe immer an.
- **Volle Wirkung ab dem nächsten Sol**, wie bei der Zulage. Vertrauen und Verzicht laufen genau dieselben zehn Sole. Eine ansteigende Wirkung würde den Dauerbetrieb belohnen und wäre schwerer zu erklären.
- **Die Pause verhindert den Dauerbetrieb.** Der Kanal wirkt höchstens die halbe Zeit, Heimweh kommt also immer zurück. Zwischen Sol 10 und Sol 100 passen höchstens fünf Freigaben [G].
- **Kein Abbruch.** Er bräuchte einen zweiten Knopf und eine eigene Regel für die Pause.

### Wert: 3 Vertrauen je Stufe

Vertrauen und Verzicht steigen gleich stark. Ein Punkt für einen Sol kostet damit auf jeder Stufe 15 Cr. Bei einem festen Wert wäre Stufe 1 dreimal so günstig wie Stufe 3. Als Nebenwirkung bekommt Stufe 3 einen eigenen Nutzen (ROADMAP A11).

Vergleich mit den anderen Quellen [G]:

| | Credits je Punkt und Sol | Besonderheit |
|---|---|---|
| Zulage klein / mittel / groß | 100 / 150 / 200 | sofort, auch in der Pause, kommt dazu |
| Heimatkanal | 15 | nur die halbe Zeit |
| Religiöse Stätte (+8) über 40 Sole | rund 9 | 15 Werkstoffe zum Importpreis, dazu rund 20 AP; wirkt immer |

Der Kanal ist auf Dauer teurer als die Religiöse Stätte und viel billiger als die Zulage. Die Zulage behält nur ihre Rolle als letzte Hilfe für einzelne Sole. Ob ihre Preise noch passen, ist eine eigene Frage und nicht Teil dieses Schritts.

**Vertrauensstufen.** Beispielkolonien an Sol 70 [G]: Grundwert 50, Heimweh −7, satte Kolonisten +1, Religiöse Stätte 8. Zufrieden beginnt bei 60.

| Kolonie | ohne Kanal | Stufe 1 | Stufe 2 | Stufe 3 |
|---|---|---|---|---|
| Cantina Stufe 2 | 48 | 51 | 54 | 57 |
| dazu Krankenstation und Leitstelle (gemessener Median: 52) | 52 | 55 | 58 | **61** |
| Cantina Stufe 2 und Religiöse Stätte | 56 | 59 | **62** | **65** |
| alle vier, an Sol 80 | 59 | **62** | **65** | **68** |

- Ohne Vertrauensgebäude erreicht der Kanal allein die Stufe Zufrieden nicht. **Er ergänzt Religiöse Stätte und Denkmal und ersetzt sie nicht.**
- Vertrauen wirkt nur über die Stufe. Die Freigabe lohnt sich deshalb kurz unter einer Grenze. Weit darunter oder schon darüber verschenkt sie die Vergütung. Dauerbetrieb ist damit nie automatisch richtig.
- Hält der Kanal eine Kolonie zehn Sole auf Zufrieden, bringt das 20 AP (mit +2 AP aus M56; mit dem heutigen Wert im Worktree 10). Das kostet auf Stufe 1 rund 23 Cr je AP [G].
- In jedes Fenster von zehn Solen fällt genau ein weiterer Punkt Heimweh. Auf Stufe 1 braucht die Kolonie also 58 Punkte, um das ganze Fenster über 60 zu bleiben [G].

**Kolonieblüte** verlangt zwölf Sole in Folge ab 60, ein Fenster hat zehn. Zwei Sole muss die Kolonie aus eigener Kraft oder mit Zulagen schaffen. Das ist Absicht: Mit zwölf Solen wäre die Aufgabe für 450 Cr fast zu kaufen.

**Credits.** Vier Berater auf Rang 2 und 3 kosten 100 bis 140 Cr je Sol. Mit Stufe 1 fehlen ohne Kanal 5 bis 45 Cr je Sol, mit Kanal 50 bis 90 [G]. Zehn Sole verlangen also 500 bis 900 Cr Vorrat oder Einnahmen aus Missionen. Im normalen Spiel liegen spät im Median 240 Cr bereit [M]. Viele Spieler können sich den Kanal deshalb nicht jederzeit leisten.

**Abgrenzung zu „nie automatisch gekoppelt“ (GDD §15):** Die Freigabe ändert die Schuld nicht. Reichen die Credits danach nicht für den Unterhalt, entsteht Schuld nach der bestehenden Regel. Die Karte warnt vorher davor.

### Sonderfälle

| Fall | Regel |
|---|---|
| Uplink-Station kaputt | Kein Vertrauen und keine Vergütung, beides hängt an der arbeitenden Stufe. Die zehn Sole laufen weiter. Freigeben geht erst nach der Reparatur. |
| Verfall oder Rückbau um eine Stufe | Vertrauen und Verzicht sinken gemeinsam. |
| Ausbau während der Freigabe | Vertrauen und Verzicht steigen gemeinsam. Die Karte zeigt immer die aktuellen Werte. |
| Rückbau auf null | Wie kaputt. Ein Neubau setzt die Pause nicht zurück. |
| Nexus-Import, Lieferung, Rate, Nexus-Funk | Laufen weiter. Eine Bestellung ist eine kurze Nachricht, ein Gespräch belegt die Leitung. |
| Verfügbar ab | Uplink-Station Stufe 1, ohne Sperre in Phase 1. Dort ist Heimweh noch klein und der Kanal selten sinnvoll; die Vorschau auf der Karte zeigt das. |

### Reaktion des Nexus: eine Mitteilung, sonst nichts

Bei der ersten Freigabe eines Runs kommt eine kurze Mitteilung im Nexus-Funk. Es gibt keine Strafe und keinen Einfluss auf die Kontrollpunkte. Der Preis ist die entgangene Vergütung, eine zweite Strafe wäre nicht vorhersehbar. Der Zähler der Freigaben steht über die Ereignisliste bereit, falls T71 später darauf aufbauen soll.

## 3. Anzeige

**Ort:** eigene Karte auf dem Bildschirm der Kommandozentrale, direkt unter der Kolonisten-Zulage (`frontend/src/routes/(game)/command-center/+page.svelte`, nach der Karte „Widget 2“, Zeile 369). Sie ist immer sichtbar. Der Knopf steht ganz unten und ist grau, wenn er nicht geht.

| Zustand | Karte zeigt |
|---|---|
| bereit | Erklärung, entgangene Summe, Stimmung im nächsten Sol ohne und mit Kanal, Knopf mit zwei Chips (−45 Cr je Sol, +3 Vertrauen) |
| bereit, Credits zu knapp | zusätzlich die Warnung vor neuer Schuld; der Knopf bleibt benutzbar |
| läuft | verbleibende Sole und die aktuellen Werte, Knopf grau |
| Pause | Sol, ab dem es wieder geht, Knopf grau |
| Station fehlt oder kaputt | der Grund, Knopf grau |

- **Mit und ohne Labor:** Was der Kanal bringt (+3), steht immer da, wie bei der Zulage. Die Stimmungsvorschau nennt nur Stufen, keine Zahl. Das entspricht der heutigen Vorschau im Vertrauens-Popup.
- **Vertrauens-Popup:** eigene Zeile „Heimatkanal +3“ neben „Heimweh −7“. Ohne Labor steht nur „Heimatkanal“ bei den Quellen, das liefert `trustView` schon.
- **Credits-Popup:** Die Relaisvergütung steht auf 0, die Summe je Sol stimmt.
- **Sol-Bericht:** Am ersten Sol nennt die Vertrauenszeile „Heimatkanal +3“ als Grund, am Ende „Heimatkanal −3“ (Differenz wie bei Heimweh). Statt der Zeile „Relaisvergütung +45 Cr“ steht dort „Relaisvergütung: Leitung ist freigegeben“. Nach dem letzten Sol meldet eine Zeile bei den Ereignissen, dass der Nexus die Leitung wieder nutzt.

## 4. Umsetzung

Zeilennummern nach dem Stand des Worktrees beim Lesen; dort wurde parallel gearbeitet, im Zweifel gilt der Funktionsname.

**Config** (`game/src/data/config/game.ts`, im Block `trust` neben `homesickness`):

| Schlüssel | Wert |
|---|---|
| `trust.home_channel.trust_per_uplink_level` | 3 |
| `trust.home_channel.sols` | 10 |
| `trust.home_channel.pause_sols` | 10 |

Der Verzicht braucht keinen Wert, er ist `credits.relay_bonus_per_uplink_level`.

**Spielstand:** kein eigenes Feld für die Freigabe. Sie ergibt sich aus dem letzten Ereignis `colony.home_channel_opened`, so wie Raten und Lieferungen ihren Mindestabstand heute schon berechnen (`openTask`, `commandCenter.ts:91`). Nur `trustParts` bekommt `channel: int.default(0)` (`state.ts:208`), damit alte Spielstände laden.

Freigabe an Tick T: aktiv an T+1 bis T+`sols`, nächste Freigabe ab T+`sols`+`pause_sols`.

| Stelle | Änderung |
|---|---|
| `rules/tick.ts:162` | neu: `channelOpen(state)`, `channelTrust(state)` und `relayIncome(state)`, jeweils für `state.tick` |
| `rules/tick.ts:168` `trustBreakdown` | Quelle `channel`; `nextTrust` (193) stimmt dann von selbst, weil es mit dem nächsten Tick rechnet |
| `rules/tick.ts:211` `credits` | `relayIncome` statt eigener Rechnung |
| `api/commandCenter.ts:100` `creditsNet`, `api/shell.ts:110` | `relayIncome` für den **nächsten** Tick, sonst zeigen beide am Rand des Fensters eine falsche Zahl |
| `rules/colonyActions.ts:56` | neue Aktion neben `stipend`; Fehler `uplink_required`, `home_channel_busy`; erste Freigabe schreibt zusätzlich `run.nexus_home_channel` |
| `rules/actions.ts:99, 446, 499` | Aktion `openHomeChannel`, in `WORKPLACE` unter `UPLINK_STATION` |
| `events.ts:14, 100` | `colony.home_channel_opened`, `run.nexus_home_channel` |
| `api/log.ts:16, 76` | Nexus-Mitteilung und Protokollzeile |
| `api/commandCenter.ts:193, 302` | Daten der Karte, Route `POST /colony/home-channel` |
| `api/gains.ts:190` | Zeile „Vertrauen im Heimatkanal“ je Stufe |
| `rules/solReport.ts:74, 199, 231` | Ende des Fensters, Grund, Relaiszeile |
| Texte | `de.json` und `en.json`, darunter `resources.popup_trust_channel` |
| Doku | GDD §4, §14, §15, `docs/game-reference.md`, Glossar, ROADMAP T71 und A11, CHANGELOG |

**Tests (zuerst rot):**

1. Vertrauen steigt und Vergütung fehlt genau `sols` Sole lang, ab dem nächsten Sol, für Stufe 1 bis 3.
2. Heimweh hat mit und ohne Kanal denselben Wert.
3. Eine zweite Freigabe scheitert im Fenster und in der Pause und klappt am ersten Sol danach.
4. Ohne Station, auf einer Baustelle und bei kaputter Station geht die Freigabe nicht.
5. Geht die Station im Fenster kaputt, fallen Vertrauen und Vergütung weg und das Fenster läuft weiter. Eine Reparatur stellt nur das Vertrauen wieder her.
6. `nextTrust`, `creditsNet` und die Credits-Vorschau stimmen am ersten und letzten Sol mit dem tatsächlichen Sol-Wechsel überein.
7. Import, Lieferung und Rate gehen während der Freigabe.
8. Nexus-Mitteilung nur einmal je Run. Die Nexus-Schuld ändert sich durch die Freigabe nicht.
9. Ein alter Spielstand ohne `trustParts.channel` lädt.
10. Sol-Bericht mit und ohne Labor, erster und letzter Sol. Danach Snapshots neu aufnehmen.

**Bot-Regel** (neu in `game/bot/legacy.ts`, vor `pay_stipend`, Zeile 1207, damit der Bot die Zulage nicht vorher kauft). Der Bot gibt die Leitung frei, wenn alles gilt:

1. Er plant voraus (`plans`), also `default` und `focus`, nicht `aimless`.
2. Die Kolonie liegt unter Zufrieden und erreicht die Stufe mit dem Kanal auch nach dem nächsten Punkt Heimweh.
3. Seine freien Credits (`looseCredits`) decken den Unterhalt ohne Relaisvergütung für alle zehn Sole.

Normales und gezieltes Spiel nutzen dieselbe Regel. Der Unterschied entsteht daraus, dass `focus` mehr Credits, mehr hohe Uplink-Stufen und Rücklagen für die Raten hat. Eine Sonderregel für Kolonieblüte braucht es zuerst nicht: Fehlen am Ende des Fensters zwei Sole, greift die vorhandene Regel für die Zulage. Die Regel nutzt `nextTrust`, auf das auch einmalige Ereignisse wirken; einzelne Freigaben werden deshalb danebenliegen [A].

## 5. Messplan

Eine Änderung: der Kanal mit seiner Bot-Regel. Verglichen wird mit dem letzten angenommenen Schritt; die Zahlen unten beziehen sich auf M56. Heimweh, Religiöse Stätte und Denkmal müssen im Lauf auf den gemessenen Werten stehen (1, 8, 10), im Worktree tun sie das noch nicht. Umfang wie bisher 576 Läufe (`default` und `focus`, je ohne Zusatz, `+none`, `+trust`). Die Dauer wird vorher geschätzt und freigegeben.

| Messgröße | M56 [M] | Erwartung [A] |
|---|---|---|
| Freigaben je Run `default` / `focus` | – | 0,3–1 / 1–2 |
| Siege `default` von 96 | 17 | 17–21 |
| Siege `focus` von 96 | 67 | 68–74 |
| Siege `focus+trust` von 96 | 76 | 76–80 |
| Kolonieblüte erfüllt `default` / `focus` von 39 | 8 / 17 | 8–11 / 19–24 |
| Kolonieblüte erfüllt `focus+none` | 0 (M55) | 0–3 |
| späte Sole ab 60 `default` / `focus` | 13 % / 19 % | 15–19 % / 22–28 % |

**Anhalten, wenn** eines zutrifft:

- `focus` gewinnt mehr als 77 oder `focus+trust` mehr als 82 Runs: zu stark.
- `focus+none` erfüllt Kolonieblüte mehr als 8-mal: Der Kanal ersetzt Religiöse Stätte und Denkmal.
- `default` oder `focus` verliert mehr als 3 Siege, oder die Nexus-Schuld am Run-Ende steigt im Median: Der Bot verschuldet sich für den Kanal.
- Die Religiöse Stätte wird bei `+trust` in über 10 von 96 Runs weniger gebaut.

Liegen alle Werte innerhalb der Streuung und gibt es kaum Freigaben, ist die nächste Einzelmessung `trust_per_uplink_level` 4. Dauer und Pause bleiben dann gleich.

> ⚠️ BALANCE CONCERN: Der Kanal schließt die Lücke im normalen Spiel (17 statt rund 29 Siege) voraussichtlich nicht. Knappe Credits und Uplink-Stufe 1 (78 von 96 Runs [M]) begrenzen ihn genau dort. Dafür braucht es einen eigenen Hebel (A45).

## 6. Textvorschläge

**Glossar** (Abschnitt Mechaniken):

| Heimatkanal | `home_channel` | Der Direktor gibt die Leitung der Uplink-Station für einige Sole den Kolonisten: Ihr Vertrauen steigt, solange der Nexus keine Relaisvergütung zahlt; danach folgt eine Pause. |
|---|---|---|

Heimweh hat noch keinen Eintrag: „Heimweh | `homesickness` | Abzug vom Vertrauen, der mit der Dauer der Mission wächst.“

**GDD §4, Uplink-Station** (neuer Punkt):

> - Über die Station läuft auch der **Heimatkanal** (§14). Importe, Lieferungen und Raten gehen währenddessen weiter.

**GDD §14** (Formel um Heimweh und Heimatkanal ergänzen, dann neuer Abschnitt nach der Zulage):

> ### Heimatkanal
>
> Leitungen über diese Entfernung sind knapp. Der Nexus benutzt die Uplink-Station als Relais und zahlt dafür. Der Direktor kann die Leitung für einige Sole den Kolonisten geben, damit sie mit ihren Familien sprechen. Ihr Vertrauen steigt, dafür entfällt so lange die Relaisvergütung. Beides wächst mit der Stufe der Station. Danach braucht der Nexus die Leitung ebenso lange selbst.
>
> Der Kanal hilft gegen Heimweh, beseitigt es aber nicht. Er lohnt sich, wenn der Kolonie wenig bis zur nächsten Stufe fehlt. Religiöse Stätte und Kolonialdenkmal wirken dauerhaft und bleiben die Grundlage.

**GDD §15** (den Satz „Heute verlangt das nur das Schiff auf Nexus-Kredit …“ ersetzen):

> Heute verlangen das zwei Entscheidungen: Ein Schiff auf Nexus-Kredit kostet Vertrauen, und der Heimatkanal kostet die Vergütung des Nexus.

**Spielertexte** (Beispiele zur Abnahme, Englisch folgt danach):

| Stelle | Text |
|---|---|
| Titel | Heimatkanal |
| Erklärung | Die Kolonisten sprechen :sols Sole lang über deine Uplink-Station mit ihren Familien. In dieser Zeit zahlt der Nexus keine Relaisvergütung. Danach braucht er die Leitung :pause Sole lang selbst. |
| Summe | Dir entgehen insgesamt :total Credits. |
| Vorschau | Stimmung im nächsten Sol: :now. Mit dem Heimatkanal: :then. |
| Schuldenwarnung | Deine Credits reichen in dieser Zeit nicht für den Unterhalt deiner Berater. Der Fehlbetrag wird zu Nexus-Schuld. |
| Knopf | Leitung freigeben |
| Meldung nach dem Klick | Die Leitung gehört jetzt den Kolonisten. Ihr Vertrauen steigt ab dem nächsten Sol. |
| läuft | Die Kolonisten haben die Leitung noch :sols Sole. |
| Pause | Der Nexus nutzt die Leitung. Ab Sol :sol kannst du sie wieder freigeben. |
| Station fehlt | Du brauchst eine Uplink-Station, um die Leitung freizugeben. |
| Protokoll | Vor der Uplink-Station stehen die Kolonisten an. Wer herauskommt, hält der Nächsten die Tür auf. |
| Sol-Bericht, Ende | Der Nexus nutzt die Leitung wieder. |

**Nexus-Funk**, Titel „Relaisbetrieb ausgesetzt“, Marke „Hinweis“ (kühler Ton, ohne Zahl, weil diese Texte keine Platzhalter bekommen):

> Ihre Uplink-Station steht dem Relaisnetz vorübergehend nicht zur Verfügung. Für diesen Zeitraum entfällt die Relaisvergütung. Ihre Bestellungen werden weiter bearbeitet. Weitere Maßnahmen sind nicht vorgesehen.

## 7. Fragen an den Owner

1. **Soll der Kanal eine Pause haben, zehn Sole an und zehn Sole aus?** *Empfehlung:* ja. Ohne Pause könnte eine reiche Kolonie Heimweh dauerhaft wegkaufen.
2. **Reicht vom Nexus eine einzelne Mitteilung ohne Folgen?** *Empfehlung:* ja. Der Preis steht schon auf dem Knopf, und weitere Reaktionen gehören in die nächsten Bausteine von T71.

Nicht vorgeschlagen: Auswahl der Dauer, vorzeitiger Abbruch, Wirkung auf Kontrollpunkte, eigene Berater- oder Cantina-Texte zum Kanal.

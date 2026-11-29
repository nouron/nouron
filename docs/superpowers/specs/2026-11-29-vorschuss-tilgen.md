# Run-Ziel „Nexus-Darlehen ablösen“ (Entwurf)

Stand 2026-11-29, ersetzt den Entwurf mit Schuldaufstockung. Status: umgesetzt (Owner-Zustimmung 2026-11-29 zu allen vier Punkten unten), Werte ungemessen.
Kennzeichen: [g] gemessen (Batch M10 `20261129_m10` bzw. Code), [n] nachgerechnet, [A] Annahme.

## Fest (Owner 2026-11-29)

- Ersatz der Kreditreserve.
- Getilgt wird das vorhandene Startdarlehen, dazu Überweisungen von Gewinn an Nexus.
- Keine Schuldaufstockung, keine eigene Konzessionsabgabe.
- Zahlungen dürfen zu Unterhaltsschulden führen, die Karte warnt.
- Falls zu leicht: Betrag erhöhen, Takt belassen.

## Ausgangslage [g]

`runs.nexus_debt` startet bei 3000 (Gegenstück zu den 3000 Start-Credits), wächst durch unbezahlten Unterhalt und Schiffe auf Nexus-Kredit, sinkt nie; über 12000 scheitert der Run.

## Regel [A]

- **8 Raten zu 1000 Credits, höchstens eine alle 8 Sole.** Zähler 0–8.
- Raten 1–3 tilgen das Darlehen, Raten 4–8 sind Gewinnbeteiligung für Nexus.
- **Rückstände kommen auf die nächste Rate.** Fällig = 1000 + alles, was die Nexus-Schuld über dem planmäßigen Stand liegt. Planmäßig: 3000, nach Rate 1 2000, nach Rate 2 1000, danach 0. Der Knopf zeigt den fälligen Betrag, z. B. „1016 (davon 16 Rückstand)“.
- Nach jeder Rate steht die Schuld auf dem planmäßigen Stand, nie unter 0.
- Nur der volle fällige Betrag, keine AP, keine Belohnung, keine eigene Frist, nicht rückholbar.
- Voraussetzungen: Ziel offen, Uplink-Station ab Stufe 1, Takt frei, Credits ab fälligem Betrag.
- Grenze 12000 unverändert. Schulden nach der achten Rate haben für das Ziel keine Folge.
- Frühestens erfüllt in Sol 66–68 (Phase-2-Start Sol 10–12), spätester Beginn Sol 43 [n].

Damit kosten Unterhaltsschulden und Kreditschiffe genau ihren Betrag, bei unverändertem Ratenzähler. Ohne den Rückstandszuschlag wäre eine Unterhaltsschuld geschenkt, weil die nächste Rate sie mit abdeckte.

`category` `economy`, `horizon` `medium`, `type` `counter`, `announced`. Die Definition von `task_credit_reserve` bleibt für laufende Runs. Ziehungsregel unverändert; nach Händlerkäufen (`economy`) wird das Ziel nicht gezogen, mit dem Lieferauftrag kann es zusammen erscheinen.

**Kartentext:** „Nexus-Darlehen ablösen: :target Raten zu :rate Credits zahlen, höchstens eine alle :interval Sole. Die ersten Raten tilgen dein Startdarlehen, die übrigen sind Gewinnbeteiligung für Nexus. Rückstände kommen auf die nächste Rate.“

## Warum nicht nur 3000

Drei Läufe aus M10 [n]: `aimless` Labor 3, `aimless` Cantina 3, `focus` Labor 3. „Verfügbar“ = Bestand plus alle früheren Rückgänge ab Sol 10, also Obergrenze bei Verzicht auf jede weitere Ausgabe. Netto-Buchungen am selben Sol bleiben verdeckt.

| Sol | 20 | 40 | 60 | 70 | 85 | 99 |
|---|---|---|---|---|---|---|
| verfügbar, Spanne | 3400–3700 | 4900–6100 | 7100–7900 | 8100–8900 | 9700–10200 | 10400–12500 |

| Summe | Raten | etwa verfügbar ab | Urteil |
|---|---|---|---|
| 3000 | 3, früheste Erfüllung Sol 27 | Sol 12–20 | viel zu leicht |
| 6000 | 6, früheste Sol 50 | Sol 40–60 | vor dem Korridor |
| **8000** | 8, früheste Sol 66 | Sol 60–70 | passt zu Sol 70–85, wenn nebenbei ausgegeben wird [A] |
| 10000 | 10, bei Takt 8 spätester Beginn Sol 27 | Sol 82–99 | zu hart |

> ⚠️ BALANCE CONCERN: Wer ab Phase 2 jede Rate vor allem anderen zahlt, liegt nahe an der Obergrenze. Ein Kartenleser kann das Ziel also häufiger schaffen als gewünscht. Drei Läufe sind eine schmale Basis.

## Credit-Überschuss und Kosten

**Befund.** Median-Bestand [g]: `aimless` 3920 / 5255 / 5395 in Sol 30 / 40 / 50, ab Sol 80 nur 186–749; `focus` schon ab Sol 40 unter 2900.
- Ein Teil des Buckels ist das Sparen für die Kreditreserve (der Bot hält dafür einen Puffer) [g, Code]. In den zwei gelesenen Läufen mit Reserve ohne Händlerkäufe gibt es zwischen Sol 10 und 50 keine Ausgabe, dann große Käufe nach Erfüllung [n].
- Der Cantina-Lauf ohne Reserve gibt bis Sol 33 rund 4600 aus und liegt danach meist unter 1000 [n].
- Quellen [g, Config]: Start 3000; 50 plus 45 je Uplink-Stufe je Sol; Missionen 180–1100; Cantina.
- Abflüsse [g, Config]: Einstellen 300–500, Befördern 150/250, Unterhalt 10/25/35 je Sol, Schiffe 300–800, Händler 400–1200, Import 35/65/165 je Einheit, Zulagen 100–600, Bauplatz meist 100.
- Früh gibt es wenig zu kaufen (Einstellungen, Bauplätze; Händler erst mit Cantina). Der Überschuss ist vor allem Startkapital.

| Hebel (je einzeln) | Wirkung bis Sol 40 | Wirkung spät | Urteil |
|---|---|---|---|
| Alle Kosten ×1,3 | Labor-Läufe etwa +110, Cantina-Lauf etwa +1500 [n] | gesamt etwa +2300 bis +3600 je Run [n] | trifft den Überschuss kaum, Eröffnungen ungleich, würgt spät ab |
| **Startkapital und Darlehen 3000 → 2000** | −1000, direkt am Buckel | derselbe Betrag, keine laufende Last | gezielt und leicht erklärbar |
| Nexus-Zuschuss 50 → 35 je Sol | etwa −600 [n] | etwa −1350 bis Sol 99 [n] | trifft spät stärker |
| Nur Händlerpreise | nur Cantina früh | verschärft Händlerziel | zu einseitig |
| Ratenziel selbst | nur gezogene Runs | bindet 8000 | wirkt, erst messen |

Die Werte „bis Sol 40“ der Labor-Läufe stammen aus Runs, in denen der Bot für die Reserve sparte und Käufe aufschob. Ohne Reserve fallen Ausgaben früher an; ein Preisfaktor wirkt dann früher als hier ausgewiesen (Unterschätzung).

**Phase-1-Probe bei 2000** [n, Config]: Baumeister 300, Raumfahrer 500 (teuerste Wahl) und Bauplätze für Agrardom, Uplink-Station und Fokus-Gebäude zu etwa 50–100 ergeben rund 1000–1100. Phase 1 ist damit nicht gefährdet.

**Empfehlung:** Keine pauschale Preiserhöhung. Zuerst nur den Zieltausch messen, denn mit der Reserve fällt auch der Sparanreiz weg und die Kurve ändert sich ohnehin. Bleibt der Bestand in Sol 40 in Runs ohne dieses Ziel über etwa 4000 [A], danach Startkapital und Darlehen gemeinsam auf 2000 (ein Hebel, weil es dasselbe Geld ist). Dann Raten neu prüfen: Die verfügbaren Mittel sinken um 1000, etwa 8–12 Sole Verzug [A].

## Technik

- Config `task_nexus_repayment`: `target` 8, `rate` 1000, `interval` 8, `announced`; im `task_pool` statt `task_credit_reserve`.
- **Ein Wert für das Darlehen:** `game.run.start_loan` 3000, gelesen von `OnboardingService` für Start-Credits und Start-Schuld (beide heute fest im Code) und vom Ziel für den planmäßigen Schuldstand. Neue Runs hängen dann nicht am Spaltenstandard der Migration, und eine spätere Änderung ist ein Hebel.
- `NexusRepaymentService` wie `NexusDeliveryService` (Protokoll `colony.nexus_repayment`, Zeilensperre, keine Migration). Fällig und neuer Schuldstand in derselben Transaktion; keine Änderung an `drawObjectives`.
- `POST /api/v1/colony/nexus/repay`; Fehler `repayment_not_active`, `uplink_required`, `repayment_too_early`, `repayment_no_credits`.
- Kommandozentrale: Karte mit „Rate n/8“, Zweck (Darlehen oder Gewinnbeteiligung), Nexus-Schuld, fälligem Betrag, nächstem Sol, Knopf. Warnzeile, wenn Rest plus Zufluss den Unterhalt nicht deckt. Ressourcenleiste nachziehen.
- Doku: GDD §15, `game-reference.md` §18, Glossar, ROADMAP, CHANGELOG, `lang/de|en`; `ResetPlayer`-Szenarien prüfen.

## Bot

- Naiv (`aimless`, `default`): zahlt, sobald Takt frei und Credits reichen; kein Puffer.
- **Rang der naiven Zahlregel** [A]: direkt nach `hire_advisor` und `promote_advisor`, vor `buy_merchant_item`. So zehren die Raten das Startkapital nicht vor den Einstellungen auf. Dieser Rang ist die offene Bot-Variable von M11 und entscheidet das naive Ergebnis mit.
- Geübt (`focus`): hält den fälligen Betrag ab 4 Solen vor Termin zurück (Einstellen und Befördern ausgenommen, sonst Sperre wie in M9), zahlt nur mit zwei Solen Unterhalt Rest, Händler und Schiffe nur oberhalb der Rate, zieht Einnahmen vor (Uplink, Credit-Missionen).
- Der Bot-Puffer darf den Lieferauftrag nicht blockieren (M10, Cantina 16 und Labor 16) [g]: Werkstoff-Import für den nächsten Liefertermin geht vor.
- Auch in der `utility`-Engine (`BotContext`-Credit-Nachfrage nur für `focus`).

## Tests zuerst

Pool und Ziehung; Fälligkeit ohne und mit Rückstand, auch bei Kreditschiff; planmäßiger Stand nach jeder Rate, nie unter 0; ganz oder gar nicht; Takt +7/+8; Uplink, Credits, nicht aktiv; frühere Runs zählen nicht; Erfüllung bei der achten; sichtbar ab Phase 2, Text zeigt Config; laufende Runs mit Kreditreserve zählen weiter; Bot-Regeln.

## Messungen (je eine Änderung)

M11 gestartet 2026-11-29: Batch `20261129_m11`, `utility`, 3 Profile, 3 Eröffnungen, Seeds 1–16, bis Sol 100; Code = master `a4b3e576` plus dieser Umbau (uncommittet, Kopie `~/workspace/nouron-m11`). Die Rangfolge der Ziehung hängt am Aufgabenschlüssel, die Ziehungen weichen deshalb je Seed von M10 ab; Vergleich nur über Quoten.

1. **M11:** Zieltausch samt Bot, Aufbau wie M10 (144 Läufe). Offene Bot-Variable: Rang der Zahlregel gegenüber Einstellen, Befördern und Händler; bei überraschendem naivem Ergebnis zuerst die Einstellzeitpunkte vergleichen. Hypothese [A]: gezogen erfüllen `aimless`/`default` höchstens jeden vierten Run, `focus` mindestens zwei von drei, Median Sol 70–85. Siege `aimless` nicht über M10 (8/48 [g]). Zusätzlich Bestand in Sol 40 für Runs ohne das Ziel.
2. **Nur bei Bedarf, Ziel zu leicht:** Rate 1000 → 1200 (Takt bleibt; Darlehen dann in 2,5 Raten, der Rest der dritten ist Gewinnbeteiligung).
3. **Nur bei Bedarf, Überschuss bleibt:** Startkapital und Darlehen 2000.

Zu schwer (`focus` unter Ziel): Rate 800. Vorab ohne Bot-Lauf möglich: Skript über die M10-Berichte, das „verfügbar“ je Run ohne freiwillige Käufe berechnet.

## Messung M11: Ergebnis (2026-11-29) [g]

144 von 144 Berichten (`~/workspace/nouron-m11`). Vergleich mit M10 nur über Quoten (andere Ziehungen).

| Profil | Siege M10 → M11 | Ratenziel erfüllt | Median Sol | Kreditreserve in M10 | Siege mit / ohne Ratenziel |
|---|---|---|---|---|---|
| `aimless` | 8/48 → 8/48 | 18/29 | 75,5 | 19/22 | 5/29 / 3/19 |
| `default` | 31/48 → 31/48 | 14/29 | 86,5 | 20/22 | 21/29 / 10/19 |
| `focus` | 44/48 → 39/48 | 19/29 | 88 | 22/22 | 21/29 / 18/19 |

Hypothese verfehlt: naiv sollte höchstens jedes vierte Mal erfüllen, `focus` zwei von drei bei Median 70–85. `aimless` ist am schnellsten, `focus` verliert Siege durch das Ziel.

Ursache bei `focus`: Wartesole nach abgelaufenem Abstand überwiegend wegen fehlender Credits (638 gegen 130). In offenen Runs fallen die Credits an Händler-Kaufsolen im Median um rund 1200, in erfüllten um rund 200 (netto, grobes Maß): Der Bot kaufte alles oberhalb einer fälligen Rate. Startdarlehen 2000 nicht ausgelöst (Bestand ohne Ratenziel in Sol 40 unter 4000).

### Anpassung (eine Iterationsrunde, vom Owner ohne Rückfrage erlaubt)

Bot-Änderung, Spielwerte unverändert: `focus` kauft bei offenem Ratenziel nichts beim Händler. Die Ratenerhöhung wurde nicht gezogen: Sie hätte `focus` weiter aus dem Zielfenster geschoben.

Messung M12: nur `focus` (48 Runs, gleiche Seeds und Ziehungen wie M11); `aimless`/`default` sind von der Änderung nicht berührt. Hypothese [A]: `focus` erfüllt mindestens 22/29, Median Sol höchstens 85, Siege mindestens 41/48.

## Messung M12: Ergebnis (2026-11-29) [g]

48 von 48 Berichten, nur `focus`, gleiche Seeds und Ziehungen wie M11.

| Größe | M11 | M12 | Hypothese |
|---|---|---|---|
| Ratenziel erfüllt | 19/29 | 24/29 | mindestens 22/29: getroffen |
| Median Sol | 88 | 84,5 | höchstens 85: getroffen |
| Siege | 39/48 | 41/48 | mindestens 41/48: getroffen |

Messrauschen: In den 19 Runs ohne Ratenziel (von der Änderung nicht erreichbar) war kein Log identisch, 12 änderten Erfüllungssole, 6 Ziele kippten. Gleiche Seeds sind also nicht reproduzierbar. Der Gewinn beim Ratenziel (+5, 0 Verluste) liegt darüber hinaus nahe, der Siegzuwachs (39 → 41) liegt im Rauschen; alle drei Hypothesenwerte wurden nur knapp erreicht.

Kein Run verlor das Ratenziel, fünf gewannen es dazu. Offen bleiben 5 Runs (2 davon mit Lieferauftrag; mit beiden Zielen 1 von 3 erfüllt).

Stand nach der Runde: Ratenziel `aimless` 18/29, `default` 14/29 (M11, von der Änderung unberührt), `focus` 24/29. Gezielt liegt im Fenster, ungezielt weit über dem Ziel (höchstens jedes vierte Mal). Siege `default` ohne gezogenes Ratenziel: 10/19; das Roguelite-Ziel hängt also nicht allein an diesem Ziel.

Offen (Owner), nächste Runde:
1. Welche Bot-Spielweise ist der Maßstab für den Anfänger (`aimless` 8/48 Siege, `default` 31/48)?
2. Hebel: Rate 1200 (trifft auch `focus`, Wirkung [A]) oder zuerst die Ziele, die `default` fast immer erfüllt (Fächervielfalt 9/9, Forschungsvorsprung 7/7, Stammrunde 7/8, Handelspartner 7/8).

## Entschieden (Owner, 2026-11-29)

1. 8 Raten zu 1000 (3000 Darlehen plus 5000 Gewinnbeteiligung).
2. Rückstände kommen auf die nächste Rate.
3. Name „Nexus-Darlehen ablösen“.
4. Keine pauschale Preiserhöhung; erst M11, danach gegebenenfalls Startkapital und Darlehen 2000.

Texte: content-writer entscheidet. Umsetzungsdetail [A]: `focus` zieht Einnahmen nur über den höheren Credit-Bedarf vor (keine eigene Uplink-Regel); Händler und Schiffe kauft er bei offenem Ziel nur oberhalb des fälligen Betrags.

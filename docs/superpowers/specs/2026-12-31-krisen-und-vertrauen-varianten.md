# Krisen, Schutzgebäude und Vertrauen: Varianten

Stand 2026-12-31 · game-designer.

**Entscheidung des Owners (2026-12-31): A2 und B2, aber mit Heimweh statt der Ansprüche.** Dass der Ausbau der Kommandozentrale Vertrauen kostet, lehnt er ab: Das Vertrauen in eine größere Kolonie müsste eher steigen. Stattdessen sinkt das Vertrauen mit der Dauer der Mission, 1 Punkt je 10 Sole (`game.trust.homesickness`). Gemessen wird Schritt für Schritt als M53–M61, siehe `2026-12-29-messung-funde-felder.md`. Der Text darunter ist der ursprüngliche Vorschlag.

Kennzeichnung: **[M]** gemessen (`2026-12-29-messung-funde-felder.md`, M37–M52) · **[G]** aus Config und Messwerten gerechnet · **[A]** Annahme oder eigene Deutung · **(Owner)** Owner-Aussage.

## 1. Diagnose

**Krisen: Der ganze Schaden ist kleiner als der Preis des Schutzes.**

- Eine Krankheitswelle kostet −1 AP je Sol über rund 5 Sole. Bei 0,8 (`default`) und 0,35 (`focus`) Wellen je Run [M] sind das 2 bis 5 AP von rund 750 AP [G].
- Eine Krankenstation kostet allein für Bau und Reparatur über 40 Sole etwa 15 AP. Auch vollständiger Schutz würde das nicht einspielen [G]. Mehr Risikosenkung ist deshalb der falsche Hebel.
- Sie beschäftigt außerdem 10 Kolonisten, die 10 Organika je Sol essen. Eine frühere Bot-Variante mit Schwerpunkt Krankenstation verlor genau dadurch Siege (Druckkonzept 2026-11-30).
- Der Sturm ist die einzige Krise mit Gewicht: 2,4 bis 2,7 je Run [M], etwa 70 Zustandspunkte Schaden je Sturm [G; Annahme: 7 beschädigte Gebäude]. Die Leitstelle nimmt davon nur ein Fünftel weg.

**Vertrauen: beides, zuerst aber der Wert, der sich nicht bewegt.**

- Der Grundwert 50 steckt in jeder Summe. Dauerhafte Quellen ziehen nur nach oben und nach unten zieht nur Hunger. Ereignisse sind 1 bis 3 Punkte groß und nach einem Sol weg. Eine Stufe ist aber 20 bis 25 Punkte breit. In Sol 1–20 liegt der Wert darum bei 50–55 [M].
- Spät liegt der Median bei 57 (`default`) und 61 (`focus`) [M], also genau an der Grenze zu Zufrieden (60). Ob +1 AP kommt, entscheidet eher das Rauschen als eine Entscheidung des Spielers [A].
- +1 AP ist für sich nicht schwach (rund 12 % des Zuflusses) [G]. Ein stärkerer Zuschlag allein würde aber nur Kolonien beschenken, die ohnehin bei 60 liegen.
- Der Tempel verliert gegen seine eigene Reparatur: Sie kostet 0,4 AP je Sol, +2 Vertrauen bringt höchstens 0,15 AP je Sol [G].

**Kosten und Nutzen heute, Stufe 1, Betrieb über 40 Sole (Sol 60–100) [G]:**

| | Bau + Reparatur | Regolith | Werkstoffe | Kolonisten | Nutzen in AP |
|---|---|---|---|---|---|
| Krankenstation | 4 + 11 = 15 AP | 117 | 15 | 10 | unter 1, dazu +3 Vertrauen |
| Leitstelle | 4 + 8 = 12 AP | 129 | 15 | 8 | rund 5, dazu +1 Vertrauen |
| Tempel | 4 + 16 = 20 AP | 123 | 15 | 4 | 4–6 |
| Denkmal | 8 + 5 = 13 AP | 101 | 25 | 2 | 4–6 |

Dazu kommt je ein Bauplatz. Grundlagen: 3 Zustandspunkte je Reparatur-AP und 1 Regolith je Punkt, Bau-Regolith samt erster Stufe. Der Nutzen von +2 Vertrauen ist aus den Quantilen geschätzt: 10–15 % mehr Sole ab 60.

**Funde im Code**

1. Eine Krankheitswelle zieht **6 statt 5 Sole** lang AP ab. `untilTick` ist Auslösesol + 5, und der Auslösesol zählt schon mit (`encounters.ts:161`, `ap.ts:22`). Die Rechnungen unten gehen von echten 5 Solen aus (Schritt 0 in §5).
2. Die Leitstelle senkt den Sturmschaden real um 20 % statt 25 %: 7,5 wird auf 8 von 10 gerundet (`encounters.ts:75`). Kritische Treffer mildert sie gar nicht (`encounters.ts:76`).
3. Die Leitstelle mildert auch den Vertrauensverlust der Krankheitswelle (−3 → −2), weil beide dasselbe Ereignis nutzen (`encounters.ts:164`, `tick.ts:141`).

## 2. Teil A: Krisen, Krankenstation, Leitstelle

Die Eintrittschance der Instabilität bleibt in allen Varianten unverändert (Owner).

### A1 (klein): Schutzgebäude mildern die Folgen

Regel: Die Krankenstation verkürzt eine Welle, die Leitstelle halbiert den Schaden an beschädigten Gebäuden.

| Config-Schlüssel | alt | neu |
|---|---|---|
| `buildings.infirmary.plague_sols_shorter_per_level` (neu) | – | 2, Welle dauert mindestens 1 Sol |
| `buildings.securityHub.sp_loss_mitigation_pct` | 0,25 | 0,5 (Schaden 10 → 5 Punkte) |

- **Spieler:** Nach dem Sturm sind weniger Reparaturen offen. Er wägt ab, ob er vor einem Sturm weiter viele Gebäude sichern muss.
- **Leitstelle ab Sol 30:** spart rund 21 AP und 61 Regolith (heute 8 AP und 25 Regolith), kostet 18 AP und 147 Regolith [G]. Sie trägt sich in AP und bleibt eine Wahl.
- **Krankenstation:** spart höchstens 2–4 AP je Welle [G] und trägt sich weiter nicht.
- **Risiken:** gering. Das Spiel wird etwas leichter. **Aufwand:** klein, eine Regel und zwei Anzeigezeilen.

### A2 (mittel, Empfehlung): Die Krankheitswelle wird eine echte Krise

Regel: Eine Welle kostet 2 AP je Sol; eine arbeitende Krankenstation halbiert den Abzug, und jede Stufe verkürzt die Welle um einen Sol. Die Leitstelle wirkt wie in A1.

| Config-Schlüssel | alt | neu |
|---|---|---|
| `game.encounter.plague.ap_reduction` | 1 | 2 |
| `game.encounter.plague.base_chance` | 0,005 | 0,01 |
| `buildings.infirmary.plague_ap_mitigation` (neu) | – | 1 ab Stufe 1 |
| `buildings.infirmary.plague_sols_shorter_per_level` (neu) | – | 1 |
| `buildings.infirmary.supply_cost` | 10 | 6, wie die Fokus-Gebäude |
| `buildings.securityHub.sp_loss_mitigation_pct` | 0,25 | 0,5 |

| Kosten einer Welle [G] | ohne | Stufe 1 | Stufe 2 | Stufe 3 |
|---|---|---|---|---|
| AP | 10 | 4 | 3 | 2 |

- **Häufigkeit [G aus M49]:** `default` 0,8 → etwa 1,2, `focus` 0,35 → etwa 0,6 je Run. Ohne Krankenstation kostet das 12 beziehungsweise 6 AP je Run.
- **Spieler:** Eine Welle nimmt fast ein Viertel der AP weg. Der Unterschied mit und ohne Krankenstation ist im Sol-Bericht direkt zu sehen.
- **Nutzen:** ab Sol 40 im Mittel 4 AP, im schlechten Fall (zwei Wellen) 12 AP. Dagegen stehen rund 20 AP Kosten. **Durch Krisen allein lohnt sie sich nicht**, sie braucht den Vertrauensteil (+3 je Stufe, Teil B). Vier Kolonisten weniger sparen zusätzlich 4 Organika je Sol [G].
- **Risiken:** Hunger löst weiterhin mehr Wellen aus und trifft schwache Kolonien doppelt. Die Dauer ist begrenzt, und es fehlt keine Nahrung, daher entsteht keine Endlosspirale [A]. `default` liegt schon unter dem Siegziel. **Aufwand:** klein bis mittel, Anzeige und Texte.

### A3 (groß): Die Leitstelle nützt auch an ruhigen Tagen (Wartungsplan)

Regel: Je Stufe der Leitstelle wählt der Spieler ein Gebäude, das nicht verfällt; Stürme treffen es trotzdem. (Owner-Wunsch vom 2026-09-27, Ideenpool.) Krankenstation und Welle wie in A2.

| Config-Schlüssel | alt | neu |
|---|---|---|
| `buildings.securityHub.maintenance_slots_per_level` (neu) | – | 1 (Stufe 3 = 3 Gebäude) |

- **Spieler:** eine dauerhafte, umstellbare Entscheidung mit sofort sichtbarer Wirkung.
- **Nutzen:** Ein Platz spart 0,27 AP und 0,8 Regolith je Sol (Cantina, Labor, Harvester), beim Tempel 0,4 AP und 1,2 Regolith. Ab Sol 30 sind das 19 bis 28 AP je Platz [G]. Der Tempel verliert damit seinen größten Nachteil.
- **Risiken:** Reparaturen machen 16 % aller AP aus [M]. Auf Stufe 3 könnte die Leitstelle zur Pflicht werden; dann nur Stufe 2 und 3 mit Platz. **Aufwand:** groß (Spielstand, Auswahl auf der Karte, Bot-Regel).

## 3. Teil B: Vertrauen, Tempel, Denkmal

Grundlage der Rechnungen sind die gemessenen Quantile ohne die fünf Gebäude ab Sol 61: `default` 50/56/57/61/66, `focus` 49/56/59/61/65 [M].

### B1 (klein): Tempel und Denkmal wiegen mehr

Regel: Beide Gebäude geben deutlich mehr Vertrauen.

| Config-Schlüssel | alt | neu |
|---|---|---|
| `buildings.temple.trust_per_lv` | 2 | 8 |
| `buildings.monument.trust_per_lv` | 2 | 10 |

- **Spieler:** Ein Tempel hebt die Kolonie sichtbar auf Zufrieden und hält sie dort.
- **Nutzen:** Der Tempel bringt 19–25 AP in 40 Solen und kostet 20. Das Denkmal bringt danach nur noch rund 7 AP und kostet 13, weil Euphorisch (80) selten erreicht wird [G].
- **Risiken:** Vertrauen kennt weiter nur eine Richtung. Kolonieblüte wird leicht, und gezieltes Spiel liegt schon über dem Ziel. **Aufwand:** sehr klein.

### B2 (mittel, Empfehlung): Ansprüche wachsen mit der Kolonie

Regel: Jede Stufe der Kommandozentrale über der ersten senkt das Vertrauen um 2, weil eine größere Kolonie mehr erwartet. Dazu die Gebäudewerte aus B1 und ein stärkerer Zuschlag.

| Config-Schlüssel | alt | neu |
|---|---|---|
| `game.trust.demand_per_cc_level` (neu) | – | −2 (Stufe 2: −2, Stufe 5: −8) |
| `buildings.temple.trust_per_lv` | 2 | 8 |
| `buildings.monument.trust_per_lv` | 2 | 10 |
| `game.trust.bands` content / euphoric `ap` | +1 / +2 | +2 / +3 |

Grenzen der Stufen, Abzüge (−1/−2) und Niederlage unter 5 bleiben. Der höhere Zuschlag ändert T59. Begründung: Bei +1 AP frisst die Reparatur des Tempels fast den ganzen Nutzen auf.

| Kolonie auf Kommandozentrale 5 [G, `default`] | Median | Sole ab 60 | AP in 40 Solen | Kosten in AP | Werkstoffe |
|---|---|---|---|---|---|
| ohne die fünf Gebäude (heute 57, rund 30 %) | 49 | unter 5 % | 0–4 | 0 | 0 |
| Tempel | 57 | rund 30 % | 24 | 20 | 15 |
| Denkmal | 59 | rund 45 % | 36 | 13 | 25 |
| Tempel + Krankenstation Stufe 1 | 60 | rund 55 % | 44 | 35 | 30 |
| Tempel + Denkmal | 67 | rund 95 % | 76 | 33 | 40 |

- **Spieler:** Das Popup zeigt eine neue Zeile „Ansprüche −8“. Vor jedem Ausbau der Kommandozentrale steht da, was er kostet. Der Spieler entscheidet, ob er die Lücke schließt (Tempel, Denkmal, Krankenstation, Cantina, Gesundheit, Zulage) oder ohne Zuschlag weiterspielt.
- **Keine Pflicht:** Ohne Vertrauensgebäude bleibt die Kolonie Stabil und verliert nur den heutigen Zuschlag (0,3–0,6 AP je Sol). Ein Run bringt rund 33 Werkstoffe [M], Tempel und Denkmal zusammen verlangen also fast alle und gehen gegen die Krisengebäude.
- **Risiken:**
  - Kolonieblüte ist ohne Vertrauensgebäude kaum noch erreichbar. Sie ist eine von drei Aufgaben, zwei genügen.
  - Hungern alle Kolonisten, endet der Run im fünften statt im sechsten Hungersol; bei halber Versorgung endet er weiter nicht [G].
  - Die Cantina (+2 je Stufe) wird mehr wert. `focus` baut sie in den anderen Eröffnungen erst um Sol 51–58 [M], das kann die Cantina-Eröffnung bevorzugen.
  - Phase 1 ist kaum berührt: 52 → 50, dieselbe Stufe [G].
- **Aufwand:** klein bis mittel (eine Quelle mehr in `trustBreakdown`, Popup, Ausbau-Vorschau, Texte).

### B3 (groß): Krisen hinterlassen Spuren

Regel: Ereignisse wirken fünf Sole abklingend, und Krisen kosten doppelt so viel Vertrauen. Die Nachwirkung ist gebaut (T40, Owner 2026-10-23: fünf Sole, ohne satte Kolonisten), aber keinem Ereignis zugewiesen.

| Config-Schlüssel | alt | neu |
|---|---|---|
| `game.trust.event_profile` | nur Corvans Ware | `fade5` für alle außer `well_fed` und Corvans Ware |
| `game.trust.events.encounter_lost` | −2 | −4 (Verlauf −4, −3, −2, −2, −1) |
| `game.trust.events.colony_threatened` | −3 | −6 (Verlauf −6, −5, −4, −2, −1) |
| `game.trust.event_cap` | null | 10 |

- **Spieler:** Nach einem schweren Sturm ist die Stimmung mehrere Sole gedrückt. Die Zulage bekommt einen Zweck, weil auch sie nachklingt.
- **Nutzen der Gebäude:** Tempel und Denkmal werden zum Puffer, die Leitstelle dämpft jede Krise weiter um 1.
- **Allein fast wirkungslos:** Von 57 fällt der Wert auf 51 und bleibt in derselben Stufe [G]. Sinnvoll nur nach B2. Fertige Stufen klingen auch nach und heben den Wert um rund 1 Punkt [A].
- **Risiken:** Hunger, Sturm und Welle können sich addieren, dafür der Deckel. **Aufwand:** klein in den Regeln, mittel in der Messung.

**Nicht vorgeschlagen:** Vertrauen als angesparter Bestand (am 2026-10-23 verworfen; bei Ereignissen von 1–3 Punkten brächte es kaum mehr als die Nachwirkung) und eine Wirkung auf die Produktion (T59: Hunger würde sich selbst verstärken).

## 4. Zusammenspiel

- **A2 + B2 ergänzen sich:** Die Krankenstation lohnt sich über Vertrauen im Alltag und Schutz in der Krise. Sie konkurriert mit dem Tempel um dieselben 15 Werkstoffe. So entsteht die Wahl: robust (Krankenstation, Leitstelle) oder schnell (Tempel, Denkmal).
- **A3 + B2:** Der Wartungsplan nimmt dem Tempel seine Reparatur. Das ist reizvoll, kann aber zur festen Kombination werden. A3 deshalb erst nach B2 messen.

Zu vermeiden:
1. **Stärkerer Zuschlag ohne Ansprüche.** `focus` ist heute in 61 % der späten Sole Zufrieden [M] und bekäme die AP geschenkt.
2. **B1 zusammen mit stärkerem Zuschlag:** aus demselben Grund.
3. **B3 zusammen mit A2 in einem Schritt.** Welle und Vertrauensverlust treffen dieselbe schwache Kolonie, und die Ursache wäre nicht trennbar.
4. **Stärkere Abzüge unten zusammen mit B2 oder B3.** Das öffnet die Abwärtsspirale über AP.

## 5. Empfehlung und Messfolge

**A2 + B2.** A3 und B3 sind spätere Ausbaustufen, wenn die Messung zeigt, dass noch etwas fehlt.

Umfang je Schritt: `aimless`, `default` und `focus`, dazu bei `default` und `focus` die Zusätze `+none`, `+late` und `+trust`, je 96 Läufe. `+late` ist der faire Vergleich, weil frühes Bauen heute die Fokus-Gebäude verdrängt [M]. Vergleichswerte aus M52 (`default`/`focus`): `+late` 18/87, `+none` 25/88, `+trust` 19/78.

Alle Erwartungen sind [A].

| Schritt | einzige Änderung | Erwartung | Abbruch, wenn |
|---|---|---|---|
| 0 | Welle dauert echte 5 Sole; neuer Vergleichswert | Siege ±6 | – |
| 1 | Ansprüche −2 je Stufe | Sole ab 60 (ab Sol 61): `default` 40 → 5–15 %, `focus` 61 → 10–20 %; Siege `focus+late` 78–85, `default+late` 13–18 | `focus+late` unter 70, `default+late` unter 10 oder mehr als 2 Niederlagen durch Vertrauen |
| 2 | Tempel 8, Denkmal 10 | `+trust`: mindestens 50 % der späten Sole ab 60; `focus+trust` gewinnt 3–8 Siege gegen Schritt 1 | `+trust` unter 35 % der Sole |
| 3 | Zuschlag +2/+3 | Rückstand von `focus+trust` auf `focus+none` 10 → höchstens 4 | `+trust` mehr als 10 Siege vor `+none` (Pflichtgebäude) oder `focus+late` über 87 |
| 4 | Sturmschaden −50 % mit Leitstelle | 10–20 Reparatur-AP weniger in Läufen mit Leitstelle, Siege ±6 | weniger als 5 AP Ersparnis |
| 5 | Welle −2 AP | Siege `default` und `focus` höchstens −4 | mehr als −6 |
| 6 | Krankenstation mildert und verkürzt | AP-Verlust je Welle mit Krankenstation höchstens die Hälfte | Unterschied nicht messbar |
| 7 | Grundchance 1 % | Wellen `default` 1,0–1,3, `focus` 0,5–0,7; Siege höchstens −3 | mehr als −6 |
| 8 | Krankenstation 6 Kolonisten | öfter gebaut (`focus+late` 22 → über 30), weniger Hunger | Siege mehr als +6 |

- **Ziel am Ende:** `+none`, `+late` und `+trust` liegen in jedem Profil höchstens 6 Siege auseinander, `focus` bei 67–77 von 96 (70–80 %). Keine Eröffnung liegt mehr als 6 von 32 hinter der besten; das gilt in jedem Schritt als Warnzeichen.
- **`default` liegt mit 18–25 von 96 schon unter dem Ziel von 30 %** und wird durch A2 + B2 eher nicht leichter. Das ist ein eigener Hebel danach (A45).
- **Grenze der Messung:** Der Bot bewertet Vertrauen mit festem Preis je Punkt (`utility.ts`, `price.trust`) und kennt weder den Wert einer Stufe noch den Schutz vor Wellen. Die Zusätze erzwingen den Bau, daher sind Wirkungen messbar, kluge Reaktionen aber nicht. `focus` baut Vertrauensgebäude zusätzlich, wenn Kolonieblüte offen ist.
- Die Dauer jedes Batches wird vorher geschätzt und freigegeben.

## 6. Fragen an den Owner

1. **Welche Kombination?** *Empfehlung:* A2 + B2, danach A3 prüfen.
2. **Darf der Ausbau der Kommandozentrale Vertrauen kosten?** Das ist der Kern von B2 und macht das Spiel zunächst schwerer. *Empfehlung:* ja, sichtbar vor dem Ausbau.
3. **Darf die Zufrieden-Stufe +2 statt +1 AP bringen (Euphorisch +3)?** Das ändert die Entscheidung vom 2026-11-14. *Empfehlung:* ja, aber nur zusammen mit den Ansprüchen.
4. **Soll die Leitstelle auch die Folgen der Instabilität mildern (3 → 2 Sole Stillstand)?** Es brächte je Fall nur einen Harvester-Ertrag, und ein Umzug beendet den Stillstand schon heute. *Empfehlung:* nein, das Ereignis bleibt reine Umwelt.

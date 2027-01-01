# Erklärfigur und Tutorial „So funktioniert ein Run“

> **Entschieden am 2026-12-31 (Owner), geht dem Entwurf unten vor:** Die Figur ist keiner der drei Entwürfe, sondern ein kleiner Astronaut mit geschlossenem Helm, rotem Gürtel und roter Antennenkugel (`docs/characters/guide_figure.md`). Die sechs Karten sind Aufgabe, Sol, Grundaufbau, Fokus-Gebäude, Vertrauen und Verlieren; eine eigene Harvester-Karte gibt es nicht. Pfeile haben in jedem Bild dasselbe Rot.

Stand 2026-12-31, Entwurf. Auftrag des Owners: Tutorial überarbeiten, ein bis zwei Karten mehr, eigene Bilder als Infografik mit kleiner Erklärfigur und dicken Pfeilen, später auch an anderen Stellen nutzbar.
Figurenblatt des empfohlenen Entwurfs: `docs/characters/guide_figure.md`. Spielertexte schreibt danach der content-writer. Eigene Deutungen sind als **Annahme** markiert.

## 1. Kartenplan

Heute gibt es vier Karten (`frontend/src/lib/components/RunGuide.svelte:14-19`). Vorschlag: sechs Karten, jede mit einer Aussage.

**Was Neulingen heute fehlt**

- **Der Harvester fördert am Anfang nichts.** Er steht auf freiem Bauland (`newRun.ts:47`, Ring 1 ist immer leer: `newRun.ts:25-43`) und muss zuerst auf ein Regolith-Feld. Das Tutorial sagt heute nur, dass er fördert.
- **Der erste Schritt ist nicht der Agrardom.** Die Hinweisleiste schickt den Spieler zuerst zum Baumeister, dann zum Harvester, dann zum Agrardom (`hints.ts:207-216`).
- **Verschleiß hat keine genannte Folge.** Ein Gebäude verliert eine Stufe oder steht auf Stufe 1 still (`levelDown.ts:17-24`).
- **Berater kosten laufend Credits**, nicht nur einmal (`tick.ts:226-235`).

| # | Karte (Schlüssel) | Die eine Aussage | Danach weiß der Spieler |
|---|---|---|---|
| 1 | Aufgabe (`colony`) | Erfülle zwei von drei Zielen, bevor die Zeit um ist. | wann er gewinnt |
| 2 | Sol (`sol`) | Ein Sol ist eine Runde, und übrige AP verfallen. | womit er handelt und warum er alles ausgibt |
| 3 | Harvester (`harvester`, neu) | Der Harvester fördert nur auf einem Regolith-Feld. | was er im ersten Sol tun muss |
| 4 | Phase 1 (`phases`) | Bis zur Frist steht der Grundaufbau, in dieser Reihenfolge. | was er nacheinander baut |
| 5 | Versorgen (`upkeep`, neu) | Kolonisten und Gebäude brauchen laufend etwas von dir. | warum Organika und Reparaturen AP und Vertrauen sichern |
| 6 | Verlieren (`fail`) | Vier Dinge beenden den Run. | worauf er achten muss |

### Fakten je Karte (geprüft; Kürzel ohne Pfad liegen in `game/src/rules/`)

Zahlen kommen als Platzhalter aus der Config (`game/src/api/lobby.ts:56-61`), nie fest in den Text.

1. **Aufgabe.** Drei Ziele werden beim Übergang in Phase 2 gezogen (`run.ts:130-141`), zwei erfüllte bedeuten den Sieg (`run.ts:122`), höchstens `:sols` Sol (`run.ts:100`). Die drei Karten werden nach und nach aufgedeckt (`objectives.ts:13-23`). Der Text darf daher nicht versprechen, dass alle drei sofort zu sehen sind.
2. **Sol.** Ein gemeinsamer AP-Vorrat je Sol, Reste verfallen (`ap.ts:26-34`). Bauen, forschen, erkunden, reparieren und handeln kosten AP. Ein Gebäude nimmt je Sol nur begrenzt AP auf, investierte AP bleiben aber erhalten (`actions.ts:284-296`). Der zweite Teil gehört nur in den Text, wenn Platz ist.
3. **Harvester.** Zwei Regolith-Felder sind von Anfang an bekannt (`map.ts:123-128`). Umsetzen kostet AP je Feld Entfernung (`actions.ts:205-208`). Ab dem nächsten Sol fördert er (`actions.ts:225`, `tick.ts:45-55`). Regolith braucht man zum Bauen und meist auch zum Reparieren (`economy.ts:70-82`). Das Vorkommen geht irgendwann zu Ende (`tick.ts:59-62`).
4. **Phase 1.** Bedingungen (`run.ts:34-51`): Kommandozentrale Stufe 2, Harvester, Wohnhabitat, Agrardom, Uplink-Station, eines von Labor, Hangar oder Cantina, zwei Berater. Harvester und Wohnhabitat stehen schon (`newRun.ts:47`). Reihenfolge: Baumeister, Harvester, Agrardom, Kommandozentrale, Fokus-Gebäude und Uplink-Station, zweiter Berater. Der zweite Berater braucht sein Gebäude (`actions.ts:386-390`). Frist: `run.ts:99`.
5. **Versorgen.** Beschäftigte Kolonisten essen je Sol Organika (`tick.ts:101-132`), der Agrardom liefert sie. Hunger senkt das Vertrauen (`tick.ts:154-160`), niedriges Vertrauen kostet AP und hohes bringt welche (`ap.ts:9-11`). Gebäude verschleißen jeden Sol (`tick.ts:24-34`), Reparieren kostet AP (`actions.ts:353-366`). Das laufende Gehalt der Berater passt als Halbsatz hierher.
6. **Verlieren.** Vier Gründe (`run.ts:95-101`): Phase 1 nicht fertig, Vertrauen unter `:trust`, Schulden über `:debt` Cr, Zeit abgelaufen. Der Startkredit zählt schon als Schuld (`newRun.ts:59,66`).

**Hinweise für den content-writer**

- Das Vertrauen ist als Zahl erst mit Analytik-Labor sichtbar (`de.json:1682`). Auf Karte 6 sollte deshalb die Stufe **Aufruhr** (`de.json:2001`) neben oder statt der Zahl stehen.
- Das Beispiel „Berater nicht bezahlen“ für zu hohe Schulden trifft praktisch nicht zu (gerechnet): Vier Berater auf höchstem Rang kosten 140 Cr je Sol, die Zuwendung des Nexus bringt mindestens 50. Vom Startkredit bis zur Grenze fehlen 9000 Cr, das dauert länger als ein Run. Schneller wachsen Schulden durch Schiffe auf Nexus-Kredit (`hangar.ts:112-115`).
- Heimweh und die Stärke der Krankheitswelle werden gerade gemessen und kommen auf keiner Karte vor.
- Ziellänge je Karte höchstens etwa 260 Zeichen (**Annahme**; heute hat Karte „Die ersten Schritte“ rund 400). Mehr Karten kosten keine Höhe, kürzere Texte geben dem Bild Platz.

### Bildideen

Jedes Bild hat höchstens vier Elemente, Muster eingerechnet; die Pfeile kommen dazu. Kontrollfrage: Versteht jemand die Aussage, wenn der Text abgedeckt ist?

1. **Aufgabe.** Muster steht neben einer Tafel mit drei großen Sechseckfeldern. Zwei tragen ein dickes Häkchen, das dritte ist leer. Ein Pfeil führt von der Tafel zu einer Fahne auf der kleinen Kommandozentrale. Muster zeigt zwei Finger.
2. **Sol.** Muster hält einen Arm voll sechseckiger Spielmarken (die AP). Ein dicker Pfeil führt nach links zu einem halb fertigen Gebäude im Gerüst. Rechts geht die Sonne unter, und ein dünnerer Pfeil zeigt, wie eine übrige Marke vom Stapel in die Dämmerung fällt. Muster schaut ihr nach.
3. **Harvester.** Muster stemmt sich mit beiden Händen gegen das Heck des Harvesters. Links liegt ein leeres Sechseckfeld, rechts eines mit einem großen Regolith-Haufen. Ein großer Pfeil führt im Bogen vom leeren zum vollen Feld.
4. **Phase 1.** Drei Gebäude stehen auf drei ansteigenden Stufen: Agrardom, Kommandozentrale, Uplink-Station. Zwei Pfeile führen von Stufe zu Stufe. Muster steigt die Treppe hinauf und hat das Klemmbrett unter dem Arm. Baumeister, Fokus-Gebäude und Berater stehen im Text; mehr Gebäude trägt das Bild nicht.
5. **Versorgen.** Muster steht in der Mitte. Links wartet ein Kolonist mit leerer Schüssel, rechts steht ein Agrardom mit Riss und loser Platte. Ein Pfeil führt vom Organika-Glas in Musters einer Hand zur Schüssel, der zweite vom Schraubenschlüssel in der anderen zum Riss.
6. **Verlieren.** Muster balanciert einen viel zu hohen, kippenden Münzstapel. Links läuft eine Sanduhr ab (sie steht für beide Fristen), rechts dreht ein Kolonist mit verschränkten Armen den Rücken zu. Drei Pfeile zeigen auf Muster. Kolonisten mit Koffern sind falsch, denn im Spiel zieht niemand weg.

**Rückfall auf fünf Karten:** Karte 3 geht als erster Schritt in Karte 4 auf. Ich rate davon ab, weil der stehende Harvester der wichtigste fehlende Fakt ist.

## 2. Bildregeln

- **Format:** Querformat 2:1, Anzeige etwa 360×180 px, Lieferung 720×360 px, WebP mit Transparenz (ADR 0001). Ablage `frontend/static/img/guide/<schlüssel>.webp`.
- **Kleinste Anzeige:** Das Bild ist heute `min(11rem, 20dvh)` hoch (`RunGuide.svelte:99`). Auf einem Handy mit 568 px Höhe sind das nur etwa 228×114 px (gerechnet). Bei dieser Größe wird jedes Bild abgenommen. Kürzere Texte erlauben vielleicht mehr Höhe; das klärt der ui-specialist im Browser.
- **Strich:** dieselbe Tusche wie im Spiel, aber wie auf einem gedruckten Merkblatt. Kräftige Außenkontur, wenige Innenlinien, Schatten als einfache Schraffur oder schwarze Fläche. Keine Grautöne, kein Rost, kein Hintergrund außer einer Bodenlinie.
- **Farben:** Schwarz, Weiß und das Dunkelrot des Spiels (`--color-accent`, `#8b0000`). Rot sind nur Pfeile und Musters Halstuch. Keine Warnstreifen und keine roten Flächen an Gebäuden. Die Bilder von Harvester und Kommandozentrale tragen rote Streifen; als Vorlage müssen sie im Prompt ausdrücklich entfallen.
- **Pfeile:** flächig rot mit schwarzer Kontur, Schaft mindestens ein Zehntel der Bildhöhe, breite Spitze, höchstens drei je Bild. Ein Pfeil heißt immer „geht nach“ oder „wirkt auf“. Verluste bekommen einen dünneren, gestrichelten Pfeil.
- **Keine Schrift und keine Ziffern im Bild,** auch nicht auf Gebäuden, Tafeln oder Klemmbrett. Erlaubt sind Häkchen, Kreuz und leere Linien. Der Titel der Karte beschriftet das Bild. Beschriftungen im Frontend sind vorerst nicht nötig; fehlt später eine, kommt sie als Text über dem Bild aus den Lang-Dateien.
- **Barrierefreiheit:** Die Karte wird auch ohne Bild verstanden. `alt=""` bleibt richtig, solange der Text alles sagt.
- **Wiedererkennbarkeit:** Zuerst entsteht eine freigegebene Figurenstudie. Danach geht sie bei jedem Bild als Referenz mit, dazu das vorhandene Bild des gezeigten Gebäudes. Der Beschreibungssatz der Figur bleibt wortgleich (Figurenblatt, „Prompt block“).
- **Falsche Pfeile:** Stimmen Richtung oder Zahl nicht, wird die Szene ohne Pfeile erzeugt und die Pfeile werden danach ins Bild gesetzt.
- **Prompts ohne Vorbildnamen:** Marken und fremde Figuren werden auch nicht als Verbot genannt, weil Generatoren sich an genannten Namen orientieren (**Annahme**). Stattdessen verbieten wir Merkmale.

## 3. Drei Entwürfe für die Figur

### A. Muster (empfohlen)

- **Kernidee:** Muster ist die Beispielperson auf den Merkblättern des Nexus und führt mit unbewegtem Ernst vor, was man tun soll. Der Anzug ist zu groß, weil der Nexus nur eine Größe liefert.
- **Silhouette:** Ein Helm wie ein Einmachglas mit Schraubdeckel, breiter als die Schultern. Darunter ein kurzer Körper und sehr große Stiefel.
- **Kleidung:** heller Arbeitsanzug mit hochgekrempelten Ärmeln und Falten über den Stiefeln, dunkelrotes Halstuch, Klemmbrett am Riemen.
- **Passt in die Welt, weil** der Nexus alles normt und die Kolonie aus Fertigteilen besteht. Der Name funktioniert auf Deutsch („Max Mustermann“) und Englisch („to muster“).
- **Schwäche:** Astronauten sind verbreitet. Deckel, Halstuch und zu großer Anzug müssen immer zu sehen sein.

> Character study sheet of one original mascot named Muster, drawn as a printed instruction leaflet of the 1950s, black ink on pure white background. Full figure, about three heads tall. Muster wears a wide clear glass helmet shaped like a preserving jar with a flat ribbed screw lid on top, wider than the shoulders. Inside: a round bald head, two solid black dot eyes, thick short eyebrows, a small round nose, a short straight mouth, ageless and of no particular gender. A pale one-size work suit that is clearly too large, sleeves rolled up, trouser legs folded over very big heavy boots, plain gloves, a dark red neckerchief knotted below the helmet collar, a blank clipboard on a shoulder strap. Four poses side by side with the same design: pointing sideways with a whole arm while looking at the viewer; pushing something heavy with both hands, eyebrows pressed down; scratching the helmet, puzzled, head tilted; standing with a wrench in one hand and a jar with a seedling in the other. Bold even outlines, few inner lines, simple hatching, readable at small size. Only black, white and dark red #8b0000, red on the neckerchief only. No text, no letters, no numbers, no logos, no hazard stripes, no grey gradients, no hair, no thumbs up, no winking, no background.

### B. Frau Umlauf

- **Kernidee:** Eine Lagerverwalterin um die sechzig, die jeden Neuen einweist. Sie hat alles schon schiefgehen sehen. „Umlauf“ ist auch das Rundschreiben im Büro; im Englischen geht der Wortwitz verloren.
- **Silhouette:** klein und breit, hoher Dutt mit zwei Stiften darin, runde Brille, Kittel wie eine Glocke, sehr langer Zeigestock.
- **Kleidung:** heller Kittel, dunkelrote Armbinde, Filzpantoffeln, Schlüsselbund.
- **Passt in die Welt, weil** die Kolonie von Leuten lebt, die etwas ausgeben und reparieren.
- **Schwäche:** Sie wirkt wie eine echte Bewohnerin und konkurriert mit Cantina-Figuren und Beratern. Ein Menschengesicht bleibt schwerer über viele Bilder gleich.

> Character study sheet of one original mascot, a stout short woman about sixty years old, colony storekeeper, drawn as a printed instruction leaflet of the 1950s, black ink on pure white background. Full figure, about three heads tall, bell-shaped silhouette. High round hair bun with two pencils stuck through it, large round glasses, thick eyebrows, small firm mouth. Knee-length pale work coat, dark red armband without any symbol, felt slippers, a big key ring on the belt, a very long wooden pointer stick. Four poses side by side with the same design: pointing sideways with the stick; looking over the rim of her glasses, unimpressed; lifting a heavy crate; one hand raised in warning. Bold even outlines, few inner lines, simple hatching, readable at small size. Only black, white and dark red #8b0000, red on the armband only. No text, no letters, no numbers, no logos, no hazard stripes, no grey gradients, no thumbs up, no winking, no background.

### C. Krume

- **Kernidee:** Ein Brocken Regolith mit Armen und Beinen, in der Tradition der Werbefiguren, bei denen das Produkt selbst spricht.
- **Silhouette:** kantiger Klumpen auf dünnen Beinen, darauf ein viel zu kleiner Schutzhelm.
- **Kleidung:** Schutzhelm, große Handschuhe, schwere Schuhe, dunkelroter Schal.
- **Passt in die Welt, weil** sich im Spiel alles um Regolith dreht.
- **Schwäche:** Regolith wird verbaut und verbraucht, das verwirrt auf Karte 3. Ein sprechender Stein passt am wenigsten zum nüchternen Ton.

> Character study sheet of one original mascot, a living chunk of angular grey-white rock with thin arms and legs, drawn as a printed instruction leaflet of the 1950s, black ink on pure white background. Full figure, the faceted rock is both head and body, broader at the bottom, with two solid black dot eyes, thick eyebrows and a short straight mouth on the front facet. A much too small plain safety helmet on top, big work gloves, heavy shoes, a dark red scarf around the middle. Four poses side by side with the same design: pointing sideways with a whole arm; pushing something heavy; sitting down exhausted with a few crumbs fallen off; arms crossed, sceptical. Bold even outlines, few inner lines, simple hatching, readable at small size. Only black, white and dark red #8b0000, red on the scarf only. No text, no letters, no numbers, no logos, no hazard stripes, no grey gradients, no thumbs up, no winking, no background.

**Empfehlung: A.** Der Glashelm macht das Gesicht groß und einfach, dadurch bleibt der Ausdruck auch klein lesbar und die Figur lässt sich am leichtesten gleich halten (**Annahme**, die Studie zeigt es). Sie gehört niemandem in der Kolonie und stört das Ensemble nicht.

**Nexus als Herausgeber (geprüft):** Die Idee passt mit einer Einschränkung. Der Nexus ist laut Design-System nie freundlich (`docs/design-system/readme.md`, „Content fundamentals“). Muster lächelt deshalb nicht in die Kamera und wirbt für nichts; der Witz entsteht, weil er ernst bleibt, während etwas schiefgeht. Die Texte der Karten behalten den normalen Erzählton und werden kein Nexus-Funk. Die Herkunft wird im Spiel nicht erklärt.

## 4. Spätere Einsätze

**Gut geeignet:** kurze Erklärung beim ersten Besuch eines Bildschirms, Popup zu einem neu fertigen Gebäude, Begriffe in der Nexus-DB (AP, Vertrauen, Verschleiß, Phasen), leere Listen.

**Nicht einsetzen:** in der Cantina und auf Beraterkarten (dort sprechen echte Figuren), im Nexus-Funk, bei Sturm, Krankheitswelle und Hunger, auf den Bildschirmen für Sieg und Niederlage, in der Hinweisleiste und auf der Koloniekarte. Muster zeigt nie auf Knöpfe der Oberfläche, und das Tutorial öffnet sich nicht von selbst (GDD `docs/gdd/onboarding.md`, 16.7).

## 5. Reihenfolge

1. Owner wählt die Figur anhand der Studien (Abschnitt 6).
2. Ein Probebild (Karte 3) prüft Figur, Pfeil und Lesbarkeit bei 228×114 px.
3. content-writer schreibt sechs Karten in Deutsch und Englisch, danach entstehen die übrigen fünf Bilder.
4. ui-specialist baut Karten und Bilder ein und prüft bei 320 und 411 px.
5. Beim Einbau: Glossar-Zeile „Muster“, ROADMAP-Eintrag, neuer Bildtyp in ADR 0001.

## 6. Fragen an den Owner

1. **Welche Figur?** Empfehlung: zu allen drei Entwürfen je eine Studie erzeugen und danach entscheiden, mit Muster als Favorit.
2. **Soll die Figur vom Nexus stammen?** Empfehlung: ja, als stiller Hintergrund ohne Erklärung im Spiel.
3. **Sechs Karten statt vier?** Empfehlung: ja, weil Harvester und Versorgung eigene Karten brauchen und die Texte dadurch kürzer werden.

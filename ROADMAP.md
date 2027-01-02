# Nouron — Roadmap

**Stand: 2026-12-29.** Das Spiel läuft als reines TypeScript offline im Browser, ohne Server und ohne Konten; einen Online-Modus gibt es nicht (Owner 2026-12-20). Der jeweils gemergte Stand liegt auf `staging.nouron.de`. Alle Bildschirme, der Run-Bogen und der Playtest-Bot stehen; offen sind vor allem Balance, Feinschliff und die Veröffentlichung.

Ideen ohne Termin: [`docs/ideenpool.md`](docs/ideenpool.md) · Erledigtes: [`docs/roadmap-archiv.md`](docs/roadmap-archiv.md) · Tagesprotokoll: `CHANGELOG.md`

**Regeln für diese Datei:** je Punkt höchstens drei Sätze. Messreihen und Entwürfe gehören in die Specs, Erledigtes ins Archiv. Alte IDs (A, T, R) bleiben gültig. Bot-Messungen nur nach Freigabe des Owners mit Dauerschätzung, eine Änderung je Messung.

## Braucht den Owner

- [ ] **Playtest vom 2026-12-29 veröffentlichen** — Commit, PR und Merge auf `master`, danach Test auf Staging: Bergung in Ladungen, Missionen mit einem Klick, Techtree mit Ansichten und Aktionen, neue Bauplatz-Regeln.
- [ ] **Urteil zum Sturmschaden** — 50 % laufen auf Probe, in der Messung ohne spürbare Wirkung auf die Siege (M33). Owner 2026-12-30: gut, aber sehr stark; gut gepflegte Gebäude gehen seitdem nicht mehr kaputt, das bitte im nächsten Playtest mitbeurteilen.
- [ ] **Ausbaukosten im Playtest beurteilen** (Owner 2026-12-30) — Die Kommandozentrale ist in den späten Stufen billiger, andere Gebäude brauchen je Stufe mehr AP. Messung M40/M41 in `2026-12-29-messung-funde-felder.md`.
- [ ] **Berater-Ränge 1/2/3 beurteilen** (Owner 2027-01-02, auf Probe) — Jede Beförderung bringt einen AP und im Fach einen Punkt AP-Deckel mehr. Messung M63 (`2026-12-29-messung-funde-felder.md`): normales Spiel gewinnt 44 statt 33 % (Ziel rund 30 %), gezieltes unverändert 79 %, Siege rund 7 Sole früher, und spät bleiben AP übrig. Im Playtest beurteilen; die Hangar-Eröffnung fällt zurück (T30). Mitbeurteilen: Mit Rang 3 und Bautechnik Stufe 4 ist ein gewöhnliches Gebäude in einem Sol von Stufe 2 auf 3 ausgebaut, und ein Neubau schafft mit Rang 3 und zwei Gutscheinen von Vesper zwei Stufen in einem Sol.
- [ ] **T69 Rat der Berater** — gebaut, wartet auf den Playtest. Ob Labor- und Hangar-Spieler dasselbe Problem haben wie Cantina-Spieler, ist unbelegt (`docs/gdd/onboarding.md` §16.2).
- [ ] **R13 Eigene Durchspiel-Runs** — mindestens drei komplette Runs mit verschiedenen Eröffnungen. Funde kommen hierher.
- [ ] **T41 P7 Wirkung der Beziehungsstufen je Figur** — neun Fragen offen (`2026-11-11-p7-figuren-stufenwirkung.md`).

## Als Nächstes

1. **T30 Vorsprung der Cantina-Eröffnung untersuchen** (Owner 2026-12-29: vor weiteren Preisfragen) — Im 3./4. Run gewinnt der Bot mit Cantina 19 von 32 Läufen, mit Hangar 10, mit Labor 6; bei gezieltem Spiel sind alle drei gleich (M36, `2026-12-29-messung-funde-felder.md`). Mit den neuen Ausbaukosten sind es 16, 7 und 4 (M41); in die Cantina fließen nur 9 % aller AP, in Labor und Hangar je ein Viertel. Ziel sind drei gleichwertige Eröffnungen.
   - Stand (M45): Der Vorsprung war eine Eigenheit des Bots, der die Stammrunde in jedem Profil gezielt verfolgte. Mit angeglichener Regel gewinnt normales Spiel mit Labor 4, Hangar 7 und Cantina 8 von 32 Läufen (M44). Die Hilfen von Sorel, Aldra und der Fremden ändern daran nichts (M45). Offen: ob das eigene Ziel der Eröffnung immer die erste Karte sein soll, und dieselbe Regel für Deva und Lenn; Devas Vorsorge wirkt nur gegen Instabilität und Krankheitswelle. M46: Der Bot baut Krankenstation und Leitstelle vor dem Tempel, beide kommen aber zu spät, weil Werkstoffe fehlen. Krankenstation und Leitstelle kosten 15 statt 25 Werkstoffe und entstehen öfter, aber weiter spät (M47). Instabilität ist reines Umweltereignis (M48), Krankheitswelle kann jede Kolonie treffen (M49). Der Nexus-Abwurf bringt zu Beginn von Phase 2 genug Werkstoffe für eines der beiden Gebäude (M50); mehr Runs bauen sie, aber weiter spät. Baut der Bot sie sofort, steht das erste um Sol 31 statt 68 (M51). Dafür fehlt öfter das dritte Fokus-Gebäude, und gezieltes Spiel gewinnt 80 statt 88 von 96 Läufen. Offen: ob das als Abwägung für den Spieler so bleiben soll.
   - **Hangar fällt mit den neuen Berater-Rängen zurück** (M63) — 42 → 34 Siege von 64, Labor und Cantina gewinnen dazu. Ursache offen; Annahme: Der Raumfahrer beschleunigt nur das Training, und kein Auftrag zählt Trainingsstufen direkt.
   - **Eigenes Credits-Einkommen für Labor und Hangar** (Owner 2026-08-17) — entschieden, das Wie ist offen; beim Labor kommt auch eine Kenntnis infrage, die Kosten senkt.
   - **Laborstufen 2 und 4 haben keine eigene Wirkung** — Rabatte gibt es nur auf 3 und 5. Zu klären: eigene Wirkung oder weniger Stufen.
   - **Labor-Ziele getrennt prüfen** (Owner 2026-12-30) — „Forschungsvorsprung“ und die Kenntnis-Breite passen noch nicht; bei normalem Spiel nur 8 von 32 erfüllt.
2. **T35 Phase 1 auf Sol 8–12 ausrichten** (Owner 2026-12-29, ersetzt Sol 12–16) — Der Owner liegt bei Sol 7–9, der Bot bei Sol 9–10. Zu prüfen: Passen Frist (Sol 20) und Nexus-Kontrollpunkte noch dazu?
3. **T71 Kolonisten oder Nexus** (Owner 2026-12-31: war immer so geplant, Vorrang vor dem Ideenpool) — Der Spieler soll wiederholt abwägen, ob er für die Kolonisten (Vertrauen) oder für den Nexus (Schulden, Prüfungen) entscheidet. Heute kostet ein Schiff auf Nexus-Kredit Vertrauen, und der Heimatkanal kostet die Relaisvergütung (erster Baustein, 2027-01-01 gebaut und gemessen). Grundlage ist GDD §15, „Kolonisten oder Nexus“.
   - **Varianten** (Owner 2027-01-01, `docs/superpowers/specs/2027-01-01-kolonisten-oder-nexus-varianten.md`) — Kredit bleibt in Erinnerung: gebaut, im Handtest genauer prüfen. Anfragen des Nexus: erste Fassung mit drei Arten gebaut, Messung offen; weitere Arten später (Owner: „da kann man ganz viel machen“). Prämie behalten oder verteilen: interessant, noch nicht entschieden. Leitung an den Nexus vermieten: zurückgestellt (Ideenpool). Freie Stunden: verworfen.
   - **Warnung vor der Schuldengrenze** — Der Kaufdialog warnt seit 2027-01-01. Offen: Der Nexus soll sich melden, bevor die Grenze erreicht ist.
   - **Texte zur Niederlage** — Beim Vertrauenskollaps setzen die Kolonisten den Direktor ab, der Nexus-Funk meldet heute aber das Ende der Konzession. Dazu die Idee, dass bei kippender Stimmung die Kolonisten selbst warnen.
4. **A45 Schwierigkeit nachstellen** — siehe unten, nach T30.
5. **Spiel unter `play.nouron.de`** — siehe „Veröffentlichung“.

## Offen nach Bereich

### Schwierigkeit und Eröffnungen

- [ ] **A45 Siegquoten** — Ziel (Owner): Anfänger unter 5 %, 3./4. Run rund 30 %, gezielt 70–80 %. Gemessen (M41, neue Ausbaukosten): 6 / 28 / 93 %. Anfänger und 3./4. Run liegen damit nah am Ziel, gezieltes Spiel ist weiter zu leicht; das Limit von 100 Solen bleibt. Kein Bot-Lauf scheitert an Vertrauen, Schuld oder Frist, nur am Sol-Limit.
- [ ] **Krankenstation und Gesundheit (Kenntnis) lohnen sich kaum** (`2026-11-30-druckkonzept-ereignisse-hunger.md`).
- [ ] **T36 Alle Kolonisten essen** — entschieden im Oktober, heute essen nur die beschäftigten. Erst nach T30, weil es das Spiel schwerer macht (Owner 2026-12-29).
- [ ] **T61 Ereignisse mit AP-Bedarf im Mittel- und Spätspiel** — Sturmfront ist gebaut. Offen: Grenze beim Sichern, mehrtägige Stürme, Häufigkeit je Schwierigkeit, Beben, Krankheitswelle, und ob die Kenntnis Verteidigung den Schutz der Leitstelle verstärken soll.
- [ ] **T40 Vertrauens-Nachwirkung** — Mechanik gebaut, das Profil ist keinem Ereignis zugewiesen. Offen: Messung, dann Zuweisung (`2026-10-23-vertrauens-nachwirkung.md`).
- [ ] **T41 Kosten für Training und Gespräche** — alle Werte in `path_depth.ts` sind Platzhalter und brauchen eine Messung.

### Wirtschaft und Preise

- [ ] **Rover: mehr AP, weniger Credits** (Owner 2027-01-02) — Missionen von Cargo Rover und Patrol Rover sollen mehr AP kosten (Senke für das späte Spiel, Drohne ausgenommen), dafür darf ihr Kaufpreis sinken. Zwei getrennte Änderungen, jede mit eigener Messung; Ausgangspunkt ist M63.
- [ ] **Hangar als ein großer Raum** (Owner 2027-01-02) — Ein Raumbild wie in der Kommandozentrale statt eines Bildes je Bucht. Vorher klären, ob der Raum Fenster hat (gehört zur einheitlichen Kolonie-Architektur).
- [ ] **Preisverhältnisse** — Grundpreise 9:3:1 stehen. Einzeln zu messen: Tauschmengen nach Wert, Konsul- und Verhandlungsbonus dämpfen, Schiffsnachlass des Konsuls (`2026-12-28-preisverhaeltnisse.md`).
- [ ] **Handelsboni als feste Beträge statt Prozente** — beschlossen 2026-11-13, nicht umgesetzt.
- [ ] **Tauschgüter der Gäste nach Bestand statt gewürfelt** — geben, was im Überfluss da ist, nehmen, was fehlt.
- [ ] **A11 Uplink-Station Stufe 3** — bringt nur schnellere Importe, mehr Vergütung und seit dem Heimatkanal mehr Vertrauen, sonst nichts Neues.

### Cantina und Figuren

- [ ] **T68 Feinschliff der Cantina-Dialoge** — Aussehen ist abgenommen. Dazu das Ziel „Stammrunde“ beobachten, weil abwesende Figuren nicht mehr gepflegt werden können.
- [ ] **T70 Wechselnde Texte für Tomas, Voss, Deva und Lenn** — braucht Code; Tomas' Dialoge und Marets Anliegen klingen noch im alten Ton.
- [ ] **T70 Orins Codex öffnet sich durch Gespräche** (Owner 2026-12-29) — Orin bleibt vorerst ohne eigene Mechanik. Heute öffnet sich der Codex nie.
- [ ] **Fundtexte** — Die Fundnamen passen nicht zur Lore der unbekannten Kolonie; erst Lore klären, dann Bild und Text.

### Oberfläche und Grafik

- [ ] **Hinweis am Ausbau-Knopf kommt zu früh** (Prüfung PR #597) — „nimmt in diesem Sol keine AP mehr auf“ erscheint schon, sobald der Limit-Strich zu sehen ist, auch wenn heute noch AP passen. Bei Rang 3 rät er weiter zu einem erfahrenen Baumeister.
- [ ] **AP-Anzeige nach einer Entlassung mitten im Sol** (Prüfung PR #597) — Wer schon AP investiert hat und dann den Fach-Berater entlässt, sieht beim Training zum Beispiel „4/1“. Gesperrt wird richtig, nur die Anzeige passt nicht.
- [ ] **Automatischer Test für den Ausbau-Balken** (Prüfung PR #597) — Zweizeiliger Balken und Limit-Strich sind nur im Browser geprüft; die Rechnung hat einen Test, das CSS nicht.
- [ ] **AP-Farben je Bereich abschaffen** (Owner 2026-12-29) — Es gibt nur einen AP-Vorrat, also bekommen alle AP-Chips dieselbe Farbe.
- [ ] **T62 Letzte Spielgrafiken** — Icons für Funde auf der Karte (heute Kreise), rote Streifen am Hangar-Tor. Braucht Higgsfield-Credits.
- [ ] **Datenarchiv** — Nexus-DB und Codex zusammenführen, entschieden, nicht umgesetzt (`2026-11-08-nexusdb-codex-zusammenfuehren-entwurf.md`).
- [ ] **T43-C7 Sol-Übersicht aufräumen** — Details in der Kommandozentrale einsehbar. Vor Beginn mit dem heutigen Stand abgleichen.
- [ ] **A1 Kommandozentrale: Restzeit je Baustelle und AP-Verwendung** — Dazu soll man sehen, wie viele AP die Reparatur bindet und ob sich ein Projekt bis zum Run-Ende noch lohnt (GDD §13.4). Platz dafür ist auf der Karte „Lage“.
- [ ] **T67 Zurück-Taste bei „Sol beenden“ am echten Handy prüfen** — dort auch „Spielstand sichern“ testen.

### Veröffentlichung

- [x] **Staging unter `staging.nouron.de`** — Firebase Hosting, wird bei jedem Merge aktualisiert.
- [ ] **Spiel unter `play.nouron.de`, Landingpage `nouron.de` ebenfalls zu Firebase** (Owner 2026-12-24) — Kostenloser Tarif mit 10 GB Datenverkehr im Monat; danach ist die Seite bis zum Monatswechsel aus.

### Doku

- [ ] **Alte ADRs kennzeichnen** — 0003, 0005 und 0007 stehen auf „Akzeptiert“, obwohl Mehrspieler, Datenbank und Laravel weg sind.

## Später

| Punkt | Auslöser |
|---|---|
| **T57 Score neu konzipieren** — auch gescheiterte und abgebrochene Runs bekommen Punkte | wenn die Schwierigkeit sitzt |
| **T45 Kolonie nach Run-Ende ansehen** — Nur-Lese-Ansicht | zusammen mit T57 |
| **T33 Berater anheuern und tauschen, Siegziel „Kernstab“** — braucht zuerst einen GDD-Entwurf. Ein früheres Berater-Ziel fiel weg, weil es ohne Absicht genauso oft gelang (GDD §15, Kalibrierregel) | wenn die Berater wieder Thema sind |
| **A7 Letzte Warnung vor dem Sol-Limit**, kürzere Frist nach einer Sanktion | mit T61 |
| **A9 Nexus-Boni für schnellen Fortschritt** — Frühere Ideen: Credits, befristete AP oder ein leichteres Ziel, erst ab Phase 2 | mit A45 |

## Gestrichen am 2026-12-29 (Owner)

- **T31, A27** Regolith-Zielbild vom Oktober: Die heutigen Werte sind mehrfach gemessen.
- **A2, A3** Rabatte durch Berater-Rang und Koloniereife, steigende Baukosten je Stufe: Gezieltes Spiel ist schon zu leicht.

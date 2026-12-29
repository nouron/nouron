# Nouron — Roadmap

**Stand: 2026-12-29.** Das Spiel läuft als reines TypeScript offline im Browser, ohne Server und ohne Konten; einen Online-Modus gibt es nicht (Owner 2026-12-20). Der jeweils gemergte Stand liegt auf `staging.nouron.de`. Alle Bildschirme, der Run-Bogen und der Playtest-Bot stehen; offen sind vor allem Balance, Feinschliff und die Veröffentlichung.

Ideen ohne Termin: [`docs/ideenpool.md`](docs/ideenpool.md) · Erledigtes: [`docs/roadmap-archiv.md`](docs/roadmap-archiv.md) · Tagesprotokoll: `CHANGELOG.md`

**Regeln für diese Datei:** je Punkt höchstens drei Sätze. Messreihen und Entwürfe gehören in die Specs, Erledigtes ins Archiv. Alte IDs (A, T, R) bleiben gültig. Bot-Messungen nur nach Freigabe des Owners mit Dauerschätzung, eine Änderung je Messung.

## Braucht den Owner

- [ ] **Playtest vom 2026-12-29 veröffentlichen** — Commit, PR und Merge auf `master`, danach Test auf Staging: Bergung in Ladungen, Missionen mit einem Klick, Labor und Techtree getrennt, neue Bauplatz-Regeln.
- [ ] **Urteil zum Sturmschaden** — 50 % laufen auf Probe, in der Messung ohne spürbare Wirkung auf die Siege (M33); entschieden wird nach dem eigenen Playtest.
- [ ] **T69 Rat der Berater** — gebaut, wartet auf den Playtest. Ob Labor- und Hangar-Spieler dasselbe Problem haben wie Cantina-Spieler, ist unbelegt (`docs/gdd/onboarding.md` §16.2).
- [ ] **R13 Eigene Durchspiel-Runs** — mindestens drei komplette Runs mit verschiedenen Eröffnungen. Funde kommen hierher.
- [ ] **T41 P7 Wirkung der Beziehungsstufen je Figur** — neun Fragen offen (`2026-11-11-p7-figuren-stufenwirkung.md`).

## Als Nächstes

1. **T30 Vorsprung der Cantina-Eröffnung untersuchen** (Owner 2026-12-29: vor weiteren Preisfragen) — Im 3./4. Run gewinnt der Bot mit Cantina 19 von 32 Läufen, mit Hangar 10, mit Labor 6; bei gezieltem Spiel sind alle drei gleich (M36, `2026-12-29-messung-funde-felder.md`). Ziel sind drei gleichwertige Eröffnungen; mitprüfen, ob Labor und Hangar eine eigene Credits-Quelle brauchen (Owner 2026-08-17).
2. **T35 Phase 1 auf Sol 8–12 ausrichten** (Owner 2026-12-29, ersetzt Sol 12–16) — Der Owner liegt bei Sol 7–9, der Bot bei Sol 9–10. Zu prüfen: Passen Frist (Sol 20) und Nexus-Kontrollpunkte noch dazu?
3. **A45 Schwierigkeit nachstellen** — siehe unten, nach T30.
4. **Spiel unter `play.nouron.de`** — siehe „Veröffentlichung“.

## Offen nach Bereich

### Schwierigkeit und Eröffnungen

- [ ] **A45 Siegquoten** — Ziel (Owner): Anfänger unter 5 %, 3./4. Run rund 30 %, gezielt 70–80 %. Gemessen (M36): 9 / 36 / 90 %, gezieltes Spiel ist also zu leicht; das Limit von 100 Solen bleibt. Kein Bot-Lauf scheitert an Vertrauen, Schuld oder Frist, nur am Sol-Limit.
- [ ] **Krankenstation und Gesundheit (Kenntnis) lohnen sich kaum** (`2026-11-30-druckkonzept-ereignisse-hunger.md`).
- [ ] **T36 Alle Kolonisten essen** — entschieden im Oktober, heute essen nur die beschäftigten. Erst nach T30, weil es das Spiel schwerer macht (Owner 2026-12-29).
- [ ] **T61 Ereignisse mit AP-Bedarf im Mittel- und Spätspiel** — Sturmfront ist gebaut. Offen: Grenze beim Sichern, mehrtägige Stürme, Häufigkeit je Schwierigkeit, Beben, Krankheitswelle.
- [ ] **T40 Vertrauens-Nachwirkung** — Mechanik gebaut, das Profil ist keinem Ereignis zugewiesen. Offen: Messung, dann Zuweisung (`2026-10-23-vertrauens-nachwirkung.md`).
- [ ] **T41 Kosten für Training und Gespräche** — alle Werte in `path_depth.ts` sind Platzhalter und brauchen eine Messung.

### Wirtschaft und Preise

- [ ] **Vernachlässigte Gebäude auf Stufe 1** — Fällt der Zustand auf null, ist das Gebäude danach gratis wieder ganz. Braucht das Folgen?
- [ ] **Preisverhältnisse** — Grundpreise 9:3:1 stehen. Einzeln zu messen: Tauschmengen nach Wert, Konsul- und Verhandlungsbonus dämpfen, Schiffsnachlass des Konsuls (`2026-12-28-preisverhaeltnisse.md`).
- [ ] **Handelsboni als feste Beträge statt Prozente** — beschlossen 2026-11-13, nicht umgesetzt.
- [ ] **Tauschgüter der Gäste nach Bestand statt gewürfelt** — geben, was im Überfluss da ist, nehmen, was fehlt.
- [ ] **A11 Uplink-Station Stufe 3** — bringt nur schnellere Importe und mehr Vergütung, nichts Neues.

### Cantina und Figuren

- [ ] **T68 Feinschliff der Cantina-Dialoge** — Aussehen ist abgenommen. Dazu das Ziel „Stammrunde“ beobachten, weil abwesende Figuren nicht mehr gepflegt werden können.
- [ ] **T70 Wechselnde Texte für Tomas, Voss, Deva und Lenn** — braucht Code; Tomas' Dialoge und Marets Anliegen klingen noch im alten Ton.
- [ ] **T70 Orins Codex öffnet sich durch Gespräche** (Owner 2026-12-29) — Orin bleibt vorerst ohne eigene Mechanik. Heute öffnet sich der Codex nie.
- [ ] **Fundtexte** — Die Fundnamen passen nicht zur Lore der unbekannten Kolonie; erst Lore klären, dann Bild und Text.

### Oberfläche und Grafik

- [ ] **AP-Farben je Bereich abschaffen** (Owner 2026-12-29) — Es gibt nur einen AP-Vorrat, also bekommen alle AP-Chips dieselbe Farbe.
- [ ] **T62 Letzte Spielgrafiken** — Icons für Funde auf der Karte (heute Kreise), rote Streifen am Hangar-Tor. Braucht Higgsfield-Credits.
- [ ] **R14 Zwei Zeichnungen für „So funktioniert ein Run“** — Karten „Phasen“ und „Scheitern“ zeigen bisher Gebäudebilder.
- [ ] **Datenarchiv** — Nexus-DB und Codex zusammenführen, entschieden, nicht umgesetzt (`2026-11-08-nexusdb-codex-zusammenfuehren-entwurf.md`).
- [ ] **T43-C7 Sol-Übersicht aufräumen** — Details in der Kommandozentrale einsehbar. Vor Beginn mit dem heutigen Stand abgleichen.
- [ ] **A1 Kommandozentrale: Restzeit je Baustelle und AP-Verwendung** — Der Rest des Dashboards steht.
- [ ] **T67 Zurück-Taste bei „Sol beenden“ am echten Handy prüfen** — dort auch „Spielstand sichern“ testen.

### Veröffentlichung

- [x] **Staging unter `staging.nouron.de`** — Firebase Hosting, wird bei jedem Merge aktualisiert.
- [ ] **Spiel unter `play.nouron.de`, Landingpage `nouron.de` ebenfalls zu Firebase** (Owner 2026-12-24) — Kostenloser Tarif mit 10 GB Datenverkehr im Monat; danach ist die Seite bis zum Monatswechsel aus.

### Fehler im Spiel, gefunden beim GDD-Abgleich am 2026-12-29

Am Code gelesen, noch nicht im Browser nachgestellt.

- [ ] **Harvester-Rückbau ist eine Sackgasse** — Ein zurückgebauter Harvester lässt sich nicht neu errichten. Damit fehlt die Förderung, und Phase 1 ist nicht mehr zu schaffen.
- [ ] **Volle Kenntnis bleibt im Labor stecken** — Ist der Balken voll, während die Kommandozentrale zu niedrig ist, bleibt der Knopf auch nach deren Ausbau gesperrt.
- [ ] **Zwei Vertrauensereignisse wirken nie** — Schiff auf Nexus-Kredit und Sorels Anliegen werden auf den falschen Sol gebucht.
- [ ] **Berater ohne Gebäude** — Nach dem Rückbau seines Pfadgebäudes kostet ein Berater weiter Unterhalt, fehlt aber auf dem Berater-Bildschirm und lässt sich nicht entlassen.
- [ ] **Datensammelflug auf gesperrte Kenntnis** — Die Wahl ist möglich, der Ertrag verfällt.
- [ ] **Hinweise** — Übrige AP: nennt Labor, Cantina und Hangar auch, wenn dort nichts mehr geht. Der Tipp zum ersten Harvester-Umzug erscheint nie. Die Uplink-Station, Pflicht für Phase 1, nennt kein Hinweis.
- [ ] **Vertrauenskollaps ohne Nexus-Warnung** — Bei großem Hunger fällt das Vertrauen in einem Sol durch. Zu entscheiden: vorher warnen oder den Abzug begrenzen?
- [ ] **Falsche Texte** — Nexus-DB „Kolonisten-Kapazität“ (schnellerer Verfall, mehr Kapazität durch Kenntnisse); Protokoll nennt bei Devas Hilfe die ungekürzte Ausfalldauer.

### Doku

- [ ] **Alte ADRs kennzeichnen** — 0003, 0005 und 0007 stehen auf „Akzeptiert“, obwohl Mehrspieler, Datenbank und Laravel weg sind.

## Später

| Punkt | Auslöser |
|---|---|
| **T57 Score neu konzipieren** — auch gescheiterte und abgebrochene Runs bekommen Punkte | wenn die Schwierigkeit sitzt |
| **T45 Kolonie nach Run-Ende ansehen** — Nur-Lese-Ansicht | zusammen mit T57 |
| **T33 Berater anheuern und tauschen, Siegziel „Kernstab“** — braucht zuerst einen GDD-Entwurf | wenn die Berater wieder Thema sind |
| **A7 Letzte Warnung vor dem Sol-Limit**, kürzere Frist nach einer Sanktion | mit T61 |
| **A9 Nexus-Boni für schnellen Fortschritt** — Frage vorab: schon in Phase 1? | mit A45 |

## Gestrichen am 2026-12-29 (Owner)

- **T31, A27** Regolith-Zielbild vom Oktober: Die heutigen Werte sind mehrfach gemessen.
- **A2, A3** Rabatte durch Berater-Rang und Koloniereife, steigende Baukosten je Stufe: Gezieltes Spiel ist schon zu leicht.

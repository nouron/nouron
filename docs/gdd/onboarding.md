# Onboarding

> Hint-System, Trigger-Ränge und der Einstiegs-Flow für neue Spieler.
>
> Kapitelnummerierung und `§`-Verweise beziehen sich weiterhin auf das GDD.

---

## 16. Onboarding

### Designprinzipien für Onboarding

Vier Prinzipien leiten das gesamte Onboarding-Design und haben Vorrang vor allen konkreten Maßnahmen:

1. **Lernen durch Tun, nicht durch Lesen.** Erklärungen erscheinen genau dann, wenn sie relevant sind — nicht vorab und nicht als Pflichtlektüre.
2. **Kein separater Tutorial-Modus.** Onboarding passiert im echten Spielzustand. Tag 1 ist der echte Spielstart. Was im Onboarding gebaut wird, bleibt erhalten.
3. **Erfahrene Spieler werden nicht bevormundet.** Alle Hinweise sind schließbar, überspringbar oder deaktivierbar. Wer weiß was er tut, soll das sofort tun können.
4. **Minimaler Implementierungsaufwand.** Das System darf keine komplexe State-Maschine erfordern. Jede Maßnahme muss einzeln implementierbar und wartbar sein.

---

### Das Cold-Start-Problem

Ein neuer Spieler sieht nach dem ersten Login:

- Die **Koloniekarte** (Hex-Grid): CC, Harvester und ein Wohnhabitat stehen auf Stufe 1, der Rest der Kolonie-Zone ist leer.
- Den **Techtree-Screen**: Gebäude, Kenntnisse, Schiffe und Berater — alle ohne Erklärung der Zusammenhänge.
- Die **Ressourcenleiste**: das Startkapital in Credits (ein Nexus-Darlehen), Regolith für die ersten Bauten, etwas Organika, keine Werkstoffe (Werte: `docs/game-reference.md` §1).

Das Problem: Der Spieler sieht viele Optionen, hat aber keinen Hinweis, welche davon den größten Effekt hat. Jede Option sieht gleichwertig aus. Das erzeugt Paralyse.

**Die Lösung ist nicht mehr Information — sie ist Fokussteuerung.** Eine einzige klar hervorgehobene "erste Aktion" beseitigt die Paralyse ohne den Spieler in eine Reihenfolge zu zwingen.

---

### § 16.1 — Der erste Bildschirm: Nexus-Briefing

**Mechanik:** Beim allerersten Login eines Runs erscheint eine **Nexus-Nachricht im Kolonieprotokoll (Nexus-Funk)** (kein Popup, kein Modal). Die Nachricht ist bereits sichtbar ohne dass der Spieler aktiv etwas öffnen muss — sie ist der erste Eintrag im Kolonieprotokoll (Nexus-Funk), Absender "Nexus Command", Priorität "dringend".

**Inhalt der Nachricht (Ton: karg, professionell):** Text in `game/src/data/lang/de.json → colony.onboarding_nexus_briefing_body`. Sie meldet Kommandozentrale und Harvester betriebsbereit, nennt Startkapital (als Nexus-Darlehen mit ausstehender Rückzahlung) und Regolith-Reserve und kündigt die laufende Bewertung der Kolonie an.

Diese Nachricht erfüllt drei Funktionen gleichzeitig:
- Erklärt den Startzustand narrativ (Frontier-Atmosphäre bleibt erhalten)
- Macht klar, dass das Startkapital geliehen ist und der Nexus zusieht
- Ist kein Popup — erfahrene Spieler überlesen sie ohne Unterbrechung

**Technisch:** Die Nachricht ist das erste Ereignis eines neuen Laufs (`onboarding.nexus_briefing`, `game/src/rules/newRun.ts`). Die erste sinnvolle Aktion nennt nicht sie, sondern das Hint-System (§16.2).

---

### § 16.2 — "Nächste sinnvolle Aktion": das Hint-System

Das **Hint-System** zeigt zu jedem Zeitpunkt genau **einen** hervorgehobenen Hinweis an. Nie mehr als einen gleichzeitig. Der Hinweis verschwindet sobald die Aktion ausgeführt wurde.

**Darstellung:** Eine schmale, schließbare Hinweis-Leiste direkt unterhalb der Ressourcenleiste. Hintergrundfarbe: gedämpftes Gelb (Warnton, kein Alarm). Maximale Länge: eine Zeile Text + ein Aktions-Link.

Beispiel-Darstellung:
```
[!] Kein Wohnhabitat gebaut — Der Wohnraum bleibt bei der Basis. → Jetzt bauen
                                                                          [×]
```

Der Aktions-Link führt direkt zum relevanten Screen oder zur entsprechenden Kachel — kein Suchen nötig.

**Priorisierung: Der jeweils dringendste Zustand gewinnt.** Die Hinweise sind nach Dringlichkeit geordnet; wenn mehrere Bedingungen gleichzeitig zutreffen, gewinnt der Eintrag mit dem höchsten Rang:

> Die Rangfolge folgt der Ziellinie für die ersten Sole: **Sol 1 Agrardom → CC Lv2 → Pfadgebäude → Berater 2** (§16.5). Die Tabelle entspricht dem implementierten Stand (`hintList()` in `game/src/rules/hints.ts`).

| Rang | Key | Bedingung | Hinweistext (Kurzfassung) | Ziel-Link | Sol-Schwelle |
|------|-----|-----------|---------------------------|-----------|--------------|
| 1 | `hint_1` | Kein Baumeister-Berater aktiv | "Noch kein Baumeister eingestellt — die Kolonie arbeitet mit dem Grundwert." | `/advisors` | — (bewusst ohne Schwelle/Alternative, s. u.) |
| 2 | `hint_repair_urgent` | Gebäude (Level ≥ 1) auf/unter `hint_repair_urgent_sp` (3 von 20) — Leveldown-Gefahr | "Ein Gebäude steht kurz vor dem Stufenverlust — jetzt reparieren." | Colony-Screen | — |
| 3 | `hint_2` | Harvester steht auf `is_colony_zone=1`-Tile (Ring 1) | "Harvester steht noch in der Kolonie-Zone — verlegen." | Colony-Screen | — |
| 4 | `hint_agrardome` | Harvester ≥ Lv1, kein Agrardom platziert, bezahlbar — **erstes Bauprojekt der Kolonie**, Pflicht-Gate für CC Lv2 | "Erstes Bauprojekt: Agrardom — heute platzieren, restliche AP hineinstecken." | `/colony?build=41` | **Sol 1** (`hint_no_agrardome_after_tick=0`) |
| 5 | `hint_repair` | Gebäude (Level ≥ 1) **unter der Sichtbarkeits-Schwelle** (`game.repair.display_threshold`, 70 % der Max-SP) | "Ein Gebäude zeigt deutlichen Verschleiß — reparieren, bevor der Verfall teurer wird." | Colony-Screen | — (zustandsbasiert; greift durch Decay faktisch ab ~Sol 4, siehe §16.5) |
| 6 | `hint_harvester_low_regolith` | Das Vorkommen unter dem Harvester ist unter den Warnanteil (`game.harvester.low_regolith_warning_pct`) gefallen | Mit erkundetem Ausweich-Vorkommen: "jetzt verlegen"; ohne: "neues Vorkommen erkunden" | Colony-Screen | — |
| 7 | `hint_invest_site` | Aktive Baustelle (platziertes Level-0-Gebäude oder begonnener CC-Ausbau `ap_spend>0`), AP übrig, CC < Lv2 (danach Rente) | "AP nicht verfallen lassen — in die laufende Baustelle investieren." | Colony-Screen | — |
| 8 | `hint_advisor_slot2` | CC ≥ Lv2, freier Slot **und** das zugehörige Pfadgebäude steht (der Hangar zählt erst, wenn ein Schiff angekommen ist; sonst liefe der Hire in `path_building_missing`) — bewusst **vor** den Pfad-Hints, damit nach CC Lv2 zuerst "Berater einstellen" kommt | "Berater-Slot 2 ist offen und das dafür nötige Gebäude steht — den passenden Berater einstellen." (Text je Pfad: Analytiker, Raumfahrer oder Konsul) | `/advisors` | — (sofort nach CC2) |
| 9 | `hint_build_priority` | Noch kein Pfadgebäude platziert und ≥ 2 von (Sciencelab/Hangar/Cantina) gleichzeitig baubar (Pfadwahl offen, s. u., bezahlbar) | "Cantina, Analytik-Labor und Hangar stehen zur Wahl — eines zuerst auswählen." | Colony-Screen | — |
| 10 | `hint_6` | Pfadwahl offen, Housing ≥ Lv1, keine Cantina, bezahlbar | "Cantina noch nicht gebaut." | `/colony?build=52` | **Sol 2** (`hint_no_cantina_after_tick=1`) — gleichrangig mit `hint_analytik` und `hint_hangar_path` |
| 11 | `hint_analytik` | Pfadwahl offen, kein Analytik-Labor, bezahlbar | "Analytik-Labor noch nicht gebaut." | `/colony?build=31` | **Sol 2** (`hint_no_analytik_after_tick=1`) |
| 12 | `hint_hangar_path` | Pfadwahl offen, kein Hangar, bezahlbar | "Hangar noch nicht gebaut." | `/colony?build=44` | **Sol 2** (`hint_no_hangar_after_tick=1`) |
| 13 | `hint_3` | **Zustandsbasiert:** Agrardom ≥ Lv1, CC < Lv2, CC-Ausbau noch nicht begonnen (`ap_spend=0` — sonst führt `hint_invest_site`) | "Der Agrardom steht — jetzt die Kommandozentrale auf Level 2 ausbauen." (Text nennt Koloniezone, Beraterslot 2 und die freigeschalteten Pfadgebäude) | Colony-Screen | Sol 3 als Floor (`hint_cc_upgrade_after_tick=2`) |
| 14 | `hint_explore` | Sol ≤ `hint_explore_until_tick` (0 → nur Sol 1), unentdeckte Tiles vorhanden, < 6 Ring-≥2-Tiles erkundet, günstigstes Tile bezahlbar | "Umgebung erkunden — AP nutzen." | Colony-Screen | nur Sol 1 |
| 15 | `hint_4` | Keine Kenntnis auf Level > 0 (jede Kenntnis ist mit ihrem Gebäude erforschbar, Konstruktion also von Beginn an) | "Noch keine Kenntnis auf Level 1 — im Techtree AP einer Kenntnis zuweisen." | `/techtree` | **Sol 9** (`hint_no_knowledge_after_tick=8`) |
| 16 | `hint_5` | Vertrauen in der Stufe Unruhig oder tiefer (erste Stufe mit AP-Abzug, `hint_trust_threshold`) | "Vertrauen der Kolonie sinkt." | Colony-Screen | **Sol 6** (`hint_trust_min_ticks=5`) |
| 17 | `advice_*` | Ein eingestellter Berater hat einen noch ungelesenen Rat (siehe unten) | "Dein Konsul hat einen Rat für dich." | `/advisors?advisor=…` | `game.onboarding.advice` |
| 18 | `hint_encounter` | Die erste Gefahr des Runs (Sturm, Instabilität oder Krankheitswelle) ist gerade eingetreten; endet nach wenigen Solen von selbst (`hint_encounter_sols`) | "Gebäude mit niedrigem Zustand sind anfälliger für Zwischenfälle — regelmäßige Reparatur zahlt sich doppelt aus." | Colony-Screen | — |
| 19 | `hint_find_flight` | Ein gescannter Fund wartet, ein Schiff steht bereit, und noch kein Schiff hat einen Fund geholt | "Ab jetzt holen Schiffe die Funde: kaum AP, dafür Flugzeit und Organika. Große Funde brauchen einen Frachter." | `/hangar` | — |
| 20 | `hint_spend_remaining_ap` | Noch AP im gemeinsamen Pool. Der Text nennt die erste mögliche Verwendung in dieser Folge: Kenntnis (mit Analytik-Labor), unentdecktes Feld, Cantina, Gebäude, Hangar; sonst was fehlt | "Noch AP übrig — investieren." | je nach Verwendung | — |
| 21 | `hint_end_sol` | Fallback — greift nur, wenn **keine AP** mehr übrig sind | "Nichts mehr zu tun — Sol beenden." | Colony-Screen | jedes Sol (Universal-Floor) |

> **Rest-AP-Hinweis ehrlich:** `hint_spend_remaining_ap` empfiehlt „in ein Gebäude investieren“ nur, wenn das auch geht (Tages-Deckel nicht erreicht, Regolith für den nächsten Zyklus vorhanden oder schon bezahlt, Kommandozentrale-Stufe reicht). Sonst verweist er auf den Hangar oder sagt offen, dass Regolith oder AP-Deckel nicht reichen.
>
> **Fertigstellungs-Popup:** Wird erstmals ein Labor, Hangar, Cantina oder die Uplink-Station fertig, erscheint einmalig ein kurzes Popup, das erklärt, was das Gebäude jetzt freischaltet. Einmaligkeit läuft über die bestehende Liste der abgehakten Hints.

> **Bau-Gate-Hinweis:** Die Pfad-Hints (`hint_6`/`hint_analytik`/`hint_hangar_path`) feuern nur, solange der Server das nächste Pfadgebäude annimmt: Der Agrardom ist platziert, die Kommandozentrale hat die Stufe, die die Pfadgebäude verlangen, und das Pfad-Gate der aktuellen CC-Stufe (Anzahl gebauter Pfadgebäude gegen CC-Level, siehe §13) ist nicht ausgeschöpft. Der Spieler wird so nie auf ein Gebäude geschickt, das der Server ablehnt.

**Ergänzende Hinweise zur Tabelle:**
- `hint_advisor_slot2` (Rang 8): Feedback auf einen frei gewordenen, sofort besetzbaren Slot — feuert **vor** den Pfad-Hints (sonst würde zuerst "weiteres Pfadgebäude bauen" genagt statt "Berater einstellen").
- **"Pfadwahl offen"** (Gate der Ränge 9–12): Agrardom platziert **und** CC mindestens auf der Stufe, die die Pfadgebäude verlangen (CC Lv2), **und** das Pfad-Gate der aktuellen CC-Stufe nimmt ein weiteres Pfadgebäude an. Solange der CC-Ausbau aussteht, schweigen alle Pfad-Hints; `hint_3` (Rang 13) führt den Spieler dorthin.
- `hint_invest_site` (Rang 7) und `hint_explore` (Rang 14): lenken verbleibende AP in die aktive Baustelle bzw. in Erkundung, statt sie verfallen zu lassen.
- `hint_build_priority` (Rang 9): Reine Strategie-Hinweisebene, kein Aktionslink zu einem einzelnen Gebäude — signalisiert nur, dass eine Wahl zwischen mehreren gleichwertig bereiten Gebäuden besteht.
- `hint_end_sol` (Rang 21): Universeller Fallback, der verhindert, dass die Hint-Leiste je leer bleibt.
- `canAffordBuildingPlacement()`-Gate auf den Bau-Hints (Ränge 4, 10–12): Alle Bau-Hints prüfen tatsächliche Bezahlbarkeit (AP, Regolith, Werkstoffe, freie Kolonisten) bevor sie feuern — verhindert, dass der Hint auf ein Gebäude zeigt, das der Spieler in diesem Sol gar nicht bauen kann.

> **Designentscheidung zu Rang 2 (Reparieren dringend):** Eigener Hint getrennt vom Lehr-Hint `hint_repair` (Rang 5). `hint_repair` wird beim ersten Reparieren-Klick dauerhaft dismissed (Lehrmoment „du kannst reparieren"). `hint_repair_urgent` warnt dagegen **wiederkehrend** vor dem einzigen irreversiblen Verlust (Leveldown bei SP 0): er ist nicht dismissbar (kein Eintrag in `dismissed_hints`), selbst-clearend sobald alle Gebäude wieder über `hint_repair_urgent_sp` liegen, und feuert bei jedem erneuten Verfall. Höchste Repair-Priorität, nur hinter `hint_1` (Baumeister liefert die AP). Die Schwelle gibt selbst beim schnellsten Verfall (Cantina) noch mehr als einen Sol Reaktionszeit und sollte nach Playtest validiert werden.

> **Designentscheidung zu Rang 3 (Harvester):** Der Harvester startet im inneren Ring, also in der Kolonie-Zone, die für Gebäude reserviert ist. Der Hint motiviert, ihn auf eines der beiden Regolith-Felder in Ring 3 zu verlegen, die der Nexus-Scout vorab erkundet hat. Danach ist das innere Feld für Gebäude frei.

> **Designentscheidung zu Rang 5 (Reparieren — Lehr-Hint):** Alle drei Startgebäude starten beschädigt aber funktionsfähig. Dieser Schaden wird **nicht angezeigt**: Schadens-Badge, Statusfärbung und Lehr-Hint greifen erst unterhalb der Sichtbarkeits-Schwelle `game.repair.display_threshold`. Die Startbeschädigung ist damit ein **unsichtbarer Pacing-Timer**: Durch die unterschiedlichen Decay-Raten fällt der Harvester ~Sol 4 unter die Schwelle, das Wohnhabitat ~Sol 6, das CC ~Sol 8 — Repair-Lehrmomente tröpfeln gestaffelt ein, genau nach Abschluss der Sol-1–4-Bau-Rampe, wenn AP-Slack existiert. Ein Hint auf den Startschaden würde nur zum Verbrennen knapper AP einladen. Exakte SP bleiben in der Tile-Sidebar sichtbar — nichts wird versteckt, nur nicht aufgedrängt (§16.4-Transparenzprinzip). Der Hint **verschwindet beim ersten Reparieren-Klick** (dauerhaft dismissed). Der kritische Fall (Leveldown-Gefahr) wird vom separaten, nicht dismissbaren `hint_repair_urgent` (Rang 2) abgedeckt. Ein mechanisches Repair-Gate am Baumeister-Hire gibt es nicht: Es verletzt die Designlinie "Hints sind Hinweise, keine Gates" und würde im Urgent-Fall ohne angestellten Baumeister die einzige Rettungsaktion blockieren.

> **Designentscheidung zu Rang 13 (CC-Lv2-Hint zustandsbasiert):** `hint_3` feuert, sobald der Agrardom (harte Voraussetzung für CC Lv2) fertig ist. CC Lv2 schaltet die Pfadgebäude und Beraterslot 2 frei; der Hint führt den Spieler damit in die Pfadwahl. Er wartet nicht auf ein Pfadgebäude, da diese selbst CC Lv2 verlangen. `hint_cc_upgrade_after_tick` ist nur ein Floor.

> **Designentscheidung zu Rang 1 — "Baumeister zuerst" ist gewollt:** `hint_1` hat keine Tick-Schwelle und keine Alternative und verweist ausschließlich auf den Baumeister. Das ist beabsichtigt. Baumeister/AP ist die strukturell einzige Ressource, die in Sol 1 *alles* andere freischaltet — Wohnraum, Harvester-Verlegung, CC-Ausbau, später jedes Gebäude. Ohne AP-Hebel bleibt der Spieler in Sol 1 handlungsarm, unabhängig vom späteren Pfad. Ein Spieler, der bewusst zuerst Konsul oder Analytiker einstellen will, kann das jederzeit tun — `hint_1` ist dismissable (pro Hint-Typ) und blockiert keine Aktion, er ist der dauerhaft höchstrangige *Hinweis*, kein Gate. Eine *nahegelegte* Reihenfolge ist erlaubt, solange sie nicht erzwungen wird. Echte Wahlfreiheit setzt mit der Pfadwahl ab Sol 2 ein; Sol 1 ist ein linearer Bau-/Erkundungs-Einstieg.

> **Designentscheidung — Sol-1-Fokus: Agrardom zuerst, Pfadwahl ab Sol 2.** Sol 1 gehört nicht dem CC, sondern dem Agrardom; sonst versinken die AP im CC und der Beraterslot nach CC Lv2 bleibt leer.
> - `hint_no_agrardome_after_tick = 0` → der Agrardom ist das **erste Bauprojekt der Kolonie** (Sol 1): platzieren + Rest-AP investieren, fertig Sol 2. Er ist Pflicht-Gate für CC Lv2 und serverseitige Voraussetzung für alle Pfadgebäude.
> - `hint_no_cantina/analytik/hangar_after_tick = 1` → **Pfadwahl ab Sol 2** (sobald der Agrardom platziert ist und CC Lv2 steht). Kein Pfad hat strukturellen Vorlauf.
> - CC Lv2 folgt auf den Agrardom (zustandsbasiertes `hint_3`, s. o.) und schaltet die Pfadgebäude frei.
> - `hint_4` (Kenntnis fehlt, Sol 9) und `hint_5` (Vertrauen kritisch, Sol 6) liegen weit dahinter und tangieren die Rampe nicht.

> **Designentscheidung — echte, gleichwertige Wahl zwischen drei Pfaden (Sciencelab, Hangar, Cantina).** Alle drei Pfad-Hints stehen auf derselben Tick-Schwelle. Keiner hat strukturellen Vorlauf — alle drei werden, sobald ihre Prerequisites (Agrardom platziert für alle drei; Cantina zusätzlich Housing≥Lv1) erfüllt sind, gleichzeitig "bereit". Sobald der Spieler eines gebaut hat, verschwindet dessen Hint dauerhaft; `hint_build_priority` (Rang 9) signalisiert die Wahlsituation, solange ≥ 2 gleichzeitig bereit sind.
>
> **Standard-Empfehlung, keine Zwangsregel:** Wer Cantina zuerst priorisiert, sollte als nächsten Berater eher den **Konsul** anwerben. Wer Sciencelab zuerst priorisiert, eher den **Analytiker**. Wer Hangar zuerst priorisiert, eher den **Raumfahrer**. Diese Zuordnung ergibt sich **mechanisch** aus dem generischen Slot-System (§13): Der Slot, der durch das zuerst gebaute Pfad-Gebäude freigeschaltet wird, *ist* genau dieser passende Beratertyp. Es bleibt **explizit Raum für ausgefuchste Taktiken** (z. B. Pfad-Gebäude über Grund-AP abdecken, ohne den zugehörigen Slot sofort zu besetzen — der Slot bleibt offen, bis der Spieler ihn füllen will). Das deckt sich mit §16.7 "Kein Pflicht-Reihenfolge".

> **Designentscheidung — Agrardom ist Pflichtgebäude, kein Wahlgruppen-Mitglied.** Agrardom ist **CC2-Bau-Voraussetzung** (siehe §4). `hint_agrardome` ist eine Pflicht-Warnung, weil der CC-Ausbau sonst blockiert ist. `hint_build_priority` bezieht den Agrardom **nicht** in die Eligibility-Zählung der Pfadwahl ein — die Wahlgruppe besteht ausschließlich aus den drei echten Pfaden Sciencelab/Hangar/Cantina.

**Rat der Berater (Owner 2026-12-28).** Die Leiste sagt, was heute zu tun ist; der zuständige Berater sagt, was ein Ziel oder ein Fokus-Gebäude aufhält (`adviceList()` in `game/src/rules/advice.ts`). Anlass war ein Owner-Run, in dem die Cantina bis zuletzt auf der ersten Stufe blieb und die Stammrunde daran scheiterte, ohne dass das Spiel den Zusammenhang nannte.
- Der Rat steht als Zitat auf der Beraterkarte, ohne eigenes Gesprächsfenster, Auswahl, AP-Kosten oder Boni. Die Leiste und eine Zahl am Menüpunkt „Berater“ kündigen ihn an; jeder Rat wird pro Run einmal angekündigt.
- Konsul: Cantina früh ausbauen, lange Gespräche für die Stammrunde. Analytiker: fehlende Fächer für die Fächervielfalt, Laborstufe mit Rabatt bei vielen offenen Kenntnisstufen. Raumfahrer: Frachter für neue Missionen, bei der Einsatzbreite mit den Missionsarten. Der Baumeister gibt keinen Rat, seine Themen stehen schon in der Leiste.
- Höchstens ein Rat je Berater, der zu einem offenen, aufgedeckten Ziel geht vor. Er nennt die Folge und das nächste Hindernis (Stufe der Kommandozentrale, freie Kolonisten) und verschwindet, sobald der Ausbau begonnen hat.
- Die Zeitpunkte liegen hinter dem üblichen Ausbau-Zeitpunkt: Der Rat trifft Nachzügler und gibt keine Eröffnung vor. Fehlt der Berater oder hält der Nexus ihn fest, schweigt er.

**Deaktivierung:** Das Hint-System kann in den Einstellungen dauerhaft abgeschaltet werden (`onboarding_hints = false` in User-Preferences). Default: aktiviert. Schließen (`[×]`) eines Hinweises deaktiviert nur diesen spezifischen Hinweistyp bis zum Ende des Runs.

> **Designentscheidung:** Das System prüft Zustände, keine Sequenzen. Es gibt keine "abgehakten Tutorial-Schritte" — nur eine kontinuierliche Zustandsauswertung. Das ist wartungsarm und funktioniert ohne State-Maschine.

> **Designentscheidung:** Nur ein Hinweis gleichzeitig, nie eine Liste. Eine Liste erzeugt denselben Paralyseeffekt wie keine Hinweise. Der Spieler braucht eine klare Richtung, keine Aufgabenübersicht.

> **Designnotiz zu `hint_4`:** Der Kenntnis-Hint feuert spät und markiert keinen Eröffnungszwang, sondern eine Sicherheitswarnung für Spieler, die nach vielen Solen noch gar keine Kenntnis erforscht haben — unabhängig davon, ob sie den Cantina-, Analytik- oder Hangar-Pfad gewählt haben. Die Schwelle sollte eher erhöht als gesenkt werden. Die Pfadgebäude-Hints haben deutlich mehr Vorlauf, sodass der Kenntnis-Hint nie vor dem Gebäude-Hint feuert.

---

### § 16.3 — Visuelles Hervorheben: "Pulse"-Indikator

**Mechanik:** Wenn eine Techtree-Kachel oder ein Tile auf der Koloniekarte den ersten empfohlenen nächsten Schritt darstellt, erhält sie einen **Pulse-Indikator** — eine dezente, langsam pulsierende SVG-Umrandung (CSS animation `ring-pulse`, 2s Periode, ein Atemzug-Rhythmus, nicht aufdringlich).

**Trigger:** Der Pulse-Indikator wird ausschließlich durch denselben Zustandscheck wie das Hint-System gesteuert. Er zeigt auf genau die Kachel oder den Tile, auf den der aktive Hinweis verweist. Kein Pulse ohne zugehörigen Hint.

**Konkrete Darstellung (Koloniekarte):** Nur diese Hints setzen einen Pulse. Alle übrigen Hints (insbesondere `hint_end_sol` und die Bau-Hints) pulsen nichts; ihr Ziel ist der Aktions-Link der Hint-Leiste.

| Hint (Rang) | Pulsierendes Element |
|-------------|----------------------|
| `hint_repair_urgent` (2) | das Gebäude-Tile an der Stufenverlust-Grenze (höchstens 15 % der Max-SP) |
| `hint_2` (3, Harvester in Colony-Zone) | Harvester-Tile auf der Koloniekarte |
| `hint_repair` (5, Reparieren, < 70 % SP) | betroffenes Gebäude-Tile (gleiche Schwelle wie die Schadensanzeige, `game.repair.display_threshold`) |
| `hint_invest_site` (6, Baustelle investieren) | aktive Baustelle (Level-0-Tile) bzw. CC-Tile bei begonnenem CC-Ausbau |
| `hint_3` (12, CC-Ausbau) | CC-Tile auf der Koloniekarte |

Im Verlegemodus pulst zusätzlich das aktuelle Harvester-Tile, unabhängig vom Hint.

> Eine Gebäude-Kachel im Techtree hat keine Bauaktion (§11). Ein Pulse auf eine Gebäude-Kachel würde auf ein Element zeigen, das die empfohlene Aktion gar nicht ausführen kann. Gebäude-Pulse liegen deshalb in der Kolonieansicht.

**Deaktivierung:** Zusammen mit dem Hint-System (gleiche Einstellung).

**Abgrenzung zu bestehenden Indikatoren:** Der Tiefenscan-Pulse auf der Koloniekarte (§ 4a) ist ein anderer Indikator-Typ (orangefarbene Blitz-Animation). Onboarding-Pulse ist blau-weißlich — visuell eindeutig unterscheidbar.

> ⚠️ BALANCE CONCERN: Wenn zu viele Elemente gleichzeitig pulsierten (eigener Scan-Indicator, Onboarding-Pulse, zukünftige Event-Marker), wird die Karte visuell unruhig. Die Regel "nie mehr als ein Onboarding-Pulse gleichzeitig" muss auch auf UI-Ebene durchgesetzt werden.

---

### § 16.4 — Techtree-Kaltstart: Zugangshürde reduzieren

Der Techtree-Screen zeigt Gebäude, Kenntnisse, Schiffe und Berater auf einmal. Das ist für neue Spieler ein Orientierungsproblem.

**Maßnahme: Zustandsbasierte Kachel-Sortierung.**

Kacheln werden in drei Gruppen dargestellt, visuell getrennt durch einen Zwischenstrich und eine kleine Gruppenbezeichnung:

| Gruppe | Inhalt | Darstellung |
|--------|--------|-------------|
| **Jetzt verfügbar** | Gebäude, deren Voraussetzungen erfüllt sind und die sofort in der Kolonie errichtet werden können (Link „In der Kolonie errichten", §11.4), sowie sofort erforschbare Kenntnisse | Normal hell, oben |
| **Voraussetzung fehlt** | Gebäude, die noch gesperrt sind | Gedimmt (Opacity 0.6), Tooltip zeigt was fehlt |
| **Bereits vorhanden** | Gebaute Gebäude | Grüner Statusring, unten oder ausgeblendet |

**Kein separater "Anfänger-Modus"** — das ist die Standarddarstellung für alle Spieler. Erfahrene Spieler profitieren ebenfalls von einer schnellen "Was ist gerade baubar?"-Übersicht.

**Tooltip bei gesperrten Kacheln:** Ein einzeiliger Hinweis direkt auf der Kachel (kein separates Modal): z.B. "Benötigt: CC Lv4" oder "Benötigt: Hangar". Der Tooltip erscheint nur on-hover — nicht dauerhaft als Text auf der Kachel.

> **Designentscheidung:** Die Kacheln werden nicht dauerhaft verborgen oder ausgeblendet — der Spieler sieht immer den gesamten Techtree. "Jetzt verfügbar" herauszuheben ist weniger invasiv als Inhalte zu verstecken. Transparenz über das gesamte System ist ein Nouron-Merkmal. Das gilt auch vor dem Bau des Analytik-Labors: Der Techtree ist dann eine Vorschau mit groben Worten statt Zahlen (§11.4), aber erforschbar und kein gesperrter Menüpunkt.

---

### § 16.5 — Die ersten 3–5 Aktionen: natürlicher Pfad

Der Startzustand (CC, Harvester im inneren Ring und Wohnhabitat auf Stufe 1, alle leicht beschädigt) erzwingt einen natürlichen Pfad, wenn der Spieler dem Hint-System folgt. Der Pfad ist nicht zwingend — aber er ist der offensichtlich sinnvolle:

> **Startzustand:** CC, Harvester und Wohnhabitat starten auf Level 1 mit `status_points=16/20` (80 % Zustand) — funktionsfähig und beschädigt, aber **nicht sichtbar beschädigt**: Schadensanzeige und Repair-Hint greifen erst unterhalb der Sichtbarkeits-Schwelle (`game.repair.display_threshold = 0.70`, siehe §16.2 Rang 5). Die Startbeschädigung wirkt als unsichtbarer Pacing-Timer — der Decay bringt Harvester ~Sol 4, Wohnhabitat ~Sol 6, CC ~Sol 8 unter die Schwelle, sodass Repair-Lehrmomente gestaffelt nach der Bau-Rampe eintreffen. Der Harvester startet im inneren Ring. Zwei Ring-3-Regolith-Tiles sind vorab erkundet (Nexus-Scout, randomisierte Koordinaten) — ein garantiertes Gegensatzpaar aus hohem Ertrag/geringer Mächtigkeit und niedrigem Ertrag/großer Mächtigkeit, damit der Spieler beim Verlegen des Harvesters eine echte Wahl statt eines einzelnen bekannten Ziels hat.

**Aktion 1 — Baumeister einstellen (Berater-Screen)**

- Warum: Baumeister erhöht ab Sol 1 den Pool und über seinen Fach-Deckel das Bau-Tempo (GDD §13.2); hint_1 zeigt auf `/advisors`
- Kosten: Credits (`docs/game-reference.md` §5)
- Ergebnis: Der gemeinsame AP-Pool steigt, und jedes Gebäude nimmt pro Sol mehr AP auf.
- Feedback-Loop klar: Berater-Karte erscheint, die AP-Anzeige in der Kopfzeile steigt sofort

**Aktion 2 — Harvester auf ein erkundetes Regolith-Feld verlegen (Colony-Screen)**

- Warum: Harvester steht in der Kolonie-Zone (Ring 1) — dieser Slot ist für Gebäude reserviert. Der Nexus-Scout hat zwei Regolith-Felder in Ring 3 vorab erkundet; die Ziele sind sichtbar.
- Kosten: AP je Hex (`game.harvester.relocate_ap_per_hex`)
- Ergebnis: Tile (1,0) in Ring 1 wird frei für Gebäude; Harvester produziert weiterhin Regolith
- Feedback-Loop klar: Harvester-Sprite bewegt sich auf neues Tile

**Aktion 3 — Agrardom platzieren + Rest-AP investieren (Sol 1, `hint_agrardome` → `hint_invest_site`)**

- Warum: Der Agrardom ist Pflicht-Gate für CC Lv2 und serverseitige Voraussetzung für alle Pfadgebäude — er ist das erste Bauprojekt der Kolonie. Ohne ihn reicht der kleine Startvorrat Organika nur kurz (Verpflegungsmechanik §4a).
- Kosten: Regolith beim Platzieren, danach die AP der Ausbaustufe über mehrere Sol (AP-Deckel je Gebäude und Sol, GDD §13.2)
- Ergebnis: Die Baustelle läuft über mehrere Sol; keine Ausbaustufe wird an einem einzigen Sol fertig. `hint_invest_site` (Rang 7) lenkt die Rest-AP in die aktive Baustelle — der Rhythmus "platzieren → fertig investieren → nächstes platzieren" entsteht ohne Sequenz-Skript.
- Parallel: `hint_explore` (Rang 14) lenkt AP, die der Deckel nicht in die Baustelle lässt, in die Tile-Erkundung.

**Aktion 4 — CC auf Level 2 ausbauen (`hint_3`)**

- Warum: CC Lv2 schaltet die drei Pfadgebäude, den zweiten Berater-Slot und neue Felder der Kolonie-Zone frei. Pflicht-Voraussetzung ist der Agrardom.
- Kosten: steigende AP je CC-Zielstufe plus Regolith je Zielstufe (`buildings.commandCenter.cc_upgrade_ap_by_level`, `docs/game-reference.md` §3)
- Ergebnis: Koloniekarte aktualisiert sich live (Ring-Expansion §4a); die Pfadwahl öffnet sich.

**Aktion 5 — Pfadgebäude wählen und bauen (`hint_6`/`hint_analytik`/`hint_hangar_path`, ggf. `hint_build_priority`)**

- Warum: Mit CC Lv2 stehen Cantina, Sciencelab und Hangar gleichzeitig zur Wahl — die erste gleichwertige strategische Entscheidung: Handel, Forschung oder Schiffe zuerst. Der zweite Berater-Slot ist erst besetzbar, wenn ein Pfadgebäude steht (Slots 2–4 verlangen je eines).
- Kosten: Regolith beim Platzieren (alle drei Pfadgebäude gleich bepreist, GDD §13.7 G4), danach die AP der Ausbaustufe über mehrere Sol
- Ergebnis: Wer zuerst baut, bekommt automatisch den passenden Berater-Slot-Typ (Sciencelab → Analytiker, Hangar → Raumfahrer, Cantina → Konsul) — die Bau-Entscheidung *ist* die Berater-Entscheidung. `hint_advisor_slot2` (Rang 7) feuert, sobald das Gebäude fertig ist (beim Hangar, sobald ein Schiff da ist).
- **Kein permanenter Lockout:** Die anderen Pfade folgen bei höherem CC-Level — die Wahl bestimmt Reihenfolge, nicht endgültigen Zugang.

**Aktion 6 — Zweiten Berater einstellen (`hint_advisor_slot2`)**

- Der Slot ist generisch; der Typ ergibt sich aus dem gebauten Pfadgebäude (§13). Credits sind zu diesem Zeitpunkt reichlich vorhanden.
- An diesem Punkt hat der Spieler alle Kernsysteme berührt: Berater, Tile-Management, Bauen/Investieren, Pfadwahl, CC-Ausbau, Erkundung.

**Budget der ersten Sole:** Die frühere Sol-für-Sol-Rechnung ist entfallen (sie beruhte auf einer alten AP- und Regolith-Skala). Gültiges Pacing: GDD §13.7 „Phase-1-Pacing“ und `docs/superpowers/specs/2026-10-16-phase1-pacing-entscheidungen.md`; aktuelle Werte in `docs/game-reference.md`. Bindend sind der Regolith-Startbestand und der AP-Deckel je Ziel und Sol, nicht der Pool.

> Die Rampe lässt bewusst einen kleinen Regolith-Puffer für Repairs und Housing-Ausbau. Die Hebel dafür sind der Regolith-Satz je CC-Level und die gleich bepreisten Pfadgebäude; ein höherer Harvester-Yield wäre ein globaler Hebel mit Trivialisierungsrisiko im Midgame. Der Nexus-Kredit liefert Credits, der Engpass ist aber Regolith. **Offen (nach Playtest):** Nexus-Kredit als eigener Discovery-Moment, sobald die Cantina steht.

**Kein erzwungener Sequenz-Abschluss.** Der Spieler kann jederzeit von diesem Pfad abweichen. Die Hints verschwinden, wenn die jeweilige Bedingung nicht mehr zutrifft.

> ⚠️ BALANCE CONCERN: Die Einstellungskosten des Baumeisters müssen nach Playtest geprüft werden; gemessen am Startguthaben sollten sie kein Problem sein. Wert: `game/src/data/config/advisors.ts`.

---

### § 16.6 — Inline-Erklärungen statt Handbuch

Bestimmte Konzepte sind für neue Spieler nicht intuitiv. Statt ein Handbuch anzubieten, gibt es **kontextsensitive Inline-Erklärungen** — kurze Einzeiler die genau dann erscheinen, wenn das Konzept zum ersten Mal relevant wird.

**Trigger-Punkte (einmalig pro Run, nicht wiederholend):**

| Konzept | Trigger | Anzeigeform |
|---------|---------|-------------|
| Decay (Verfall) | Erstes Gebäude fällt auf < 80% Status-Points | Protokoll-Ereignis: "Ihre [Gebäudename] zeigt erste Verfallserscheinungen. Reparatur-AP verlangsamen den Prozess." |
| Keine freien Kolonisten | `freie_kolonisten` sinkt auf 0 | Inline-Banner (gelb) im Ressourcen-Header: "Keine freien Kolonisten — Neubau und Ausbau ruhen, bis der Wohnraum wächst." |
| Vertrauen fällt erstmals von Stabil nach Unruhig | Wechsel in die erste Stufe mit AP-Abzug | Protokoll-Ereignis (Absender: Kolonist): "Die Stimmung in der Kolonie ist angespannt." |
| Erstes AP-Limit | Spieler versucht Aktion aber AP = 0 | Tooltip am Button: "Alle AP dieses Sols sind aufgebraucht." |
| Harvester-Verlagerung | Erster Klick auf "Verlegen"-Aktion | Tooltip: "Harvester verlegen kostet AP pro Hex Distanz — er kommt nächsten Sol an und produziert unterwegs nichts." |

**Format:** Protokoll-Ereignisse für narrative Konzepte (Verfall, Vertrauen), Inline-Banner für kritische Systemgrenzen (Kolonisten), Tooltips für Aktions-Mechaniken. Kein Modal, kein Overlay.

**Technisch:** Alle fünf Trigger sind einmalige Kolonieprotokoll-Einträge (`colony_log`) mit einem Flag `is_onboarding_hint = true` (oder einem separaten `event_type`-Präfix `onboarding_*`). Sie werden beim Erzeugen markiert und nach dem Lesen nicht mehr wiederholt.

> **Designentscheidung:** Das Kolonieprotokoll ist der natürliche Kanal für alle narrativen Erklärungen — der Spieler lernt früh, dass das Protokoll wichtige Informationen liefert. Onboarding-Hinweise über denselben Kanal zu liefern stärkt diese Gewohnheit statt eine neue UI-Schicht einzuführen.

---

### § 16.7 — Was Onboarding bewusst nicht leistet

Explizit ausgeschlossen — diese Maßnahmen verletzen die Designprinzipien und werden nicht implementiert:

| Ausgeschlossen | Begründung |
|----------------|-----------|
| Pflicht-Reihenfolge (Story-Modus, "Schritt 1 von 5") | Macht den Roguelike-Start zur Lehrveranstaltung; verhindert eigene Erkundung |
| Gesperrte Screens bis Tutorial fertig | Bevormundet erfahrene Spieler; zerstört die "echter Spielstart von Tag 1"-Eigenschaft |
| Erklärungsmodal beim Laden des Spiels | Pop-up-Spam; wird weggeklickt; Informationen zu früh, nicht kontextsensitiv |
| Animierter Cursor-Zeiger ("Klick hier!") | Infantilisiert; passt nicht zum Direktor-Ton von Nouron |
| Permanente Sidebar-Erklärung aller Konzepte | Platzverschwendung; nach dem ersten Tag nicht mehr sinnvoll |
| Separater Sandbox-/Tutorial-Run | Hoher Implementierungsaufwand; Spieler wollen spielen, nicht üben |

---

### Technische Anforderungen (Zusammenfassung)

> Aufwandsschätzung aus der Planungszeit (PHP-Stand), nur noch zur Einordnung.

| Maßnahme | Implementierungsaufwand | Abhängigkeiten |
|----------|------------------------|----------------|
| Nexus-Briefing (Nexus-Funk-Nachricht beim Run-Start) | Klein — `EventService::createEvent()` erweitern | Run-Erzeugung muss Hook haben |
| Hint-System (Zustandscheck + Leiste unter Ressourcen) | Mittel — Alpine.js Komponente, 5 Bedingungsregeln | Ressourcenleiste-Layout, User-Preferences |
| Pulse-Indikator (CSS-Animation auf Kacheln/Tiles) | Klein — CSS-Klasse `ring-pulse` + Condition-Flag im Blade | Hint-System (welches Element pulsiert) |
| Kachel-Sortierung im Techtree | Mittel — Techtree-Controller liefert Gruppierungsflag | Techtree-Screen-Refactoring |
| Inline-Erklärungen (5 Trigger-Punkte) | Klein pro Trigger — Protokoll-Event + Flag | Run-State (Trigger darf nur einmal feuern) |
| User-Preference `onboarding_hints` | Klein — User-Settings-Tabelle oder Cookie | User-Settings-Screen |

**Konfiguration:** Alle Schwellen des Hint-Systems (Sol-Schwellen der Bau- und Kenntnis-Hints, Vertrauens-Schwelle, SP-Schwelle der Leveldown-Warnung, Erkundungs-Throttle) liegen in `game/src/data/config/game.ts → onboarding` (Quelle der Wahrheit; Werte siehe `docs/game-reference.md`). Die drei Pfad-Hints (Cantina, Analytik-Labor, Hangar) teilen sich dieselbe Schwelle.

> **TODO (Implementierung):** User-Preferences-Tabelle benötigt Spalte `onboarding_hints BOOLEAN DEFAULT 1`. Alternativ: Session-Storage für den ersten Run, persistente DB-Einstellung ab zweitem Run.

> **TODO (Design):** Der Nexus-Briefing-Text ist als Entwurf definiert. Finale Formulierung mit dem content-writer abstimmen (Ton: karg, lakonisch, Frontier-Atmosphäre — kein Tutorial-Handbuch-Ton).

> **TODO (Design):** Reihenfolge der ersten freigeschalteten Kenntnis-Slots im Roguelike-Zufallssystem (§ 10) beeinflusst Onboarding — der Kenntnis-Hint muss prüfen ob das Analytik-Labor überhaupt Teil des laufenden Runs ist. Falls nicht: Hint anpassen auf "erste verfügbare Kenntnis".

---

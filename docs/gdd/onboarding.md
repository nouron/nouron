# Onboarding

> Kapitel 16 des [GDD](../GDD.md): wie neue Spieler in das Spiel finden. `§`-Verweise ohne Zusatz meinen das GDD. Schwellen stehen in `game/src/data/config/game.ts` unter `onboarding`, die für Verschleiß und Vorkommen unter `repair` und `harvester`.

---

## 16. Onboarding

### Grundsätze

1. **Lernen durch Tun.** Erklärungen kommen, wenn sie gebraucht werden.
2. **Kein Tutorial-Modus.** Alles geschieht im echten Run und bleibt bestehen.
3. **Keine Bevormundung.** Hinweise lassen sich in den Einstellungen abschalten. Sie sperren nichts.
4. **Zustände statt Schritte.** Das Spiel prüft, was gerade zutrifft. Eine Liste abgehakter Lektionen gibt es nicht.

Ein neuer Spieler sieht Karte, Techtree und Vorräte und viele gleich wichtig wirkende Möglichkeiten. Dagegen hilft ein klarer nächster Schritt, nicht mehr Information.

---

### 16.1 Nexus-Briefing

Der erste Eintrag im Nexus-Funk bestätigt die Konzession und nennt die Frist der Phase 1. Er ist kein Popup. Den ersten sinnvollen Schritt nennt nicht er, sondern die Hinweisleiste.

---

### 16.2 Hinweisleiste

In der Kopfzeile, über den Rohstoffen, steht genau **ein** Hinweis mit einem Link zum passenden Ort. Meldungen zu Gefahren stehen zusätzlich darüber. Treffen mehrere zu, gewinnt der oberste dieser Liste (`hintList()` in `game/src/rules/hints.ts`):

| Rang | Schlüssel | erscheint, wenn |
|---|---|---|
| 1 | `hint_1` | kein Baumeister angestellt ist |
| 2 | `hint_repair_urgent` | ein Gebäude kurz vor dem Stufenverlust steht |
| 3 | `hint_2` | der Harvester noch in der Koloniezone steht |
| 4 | `hint_agrardome` | der Agrardom fehlt und platziert werden kann |
| 5 | `hint_repair` | ein Gebäude deutlich verschlissen ist; nur bis zur ersten Reparatur im Run |
| 6 | `hint_harvester_low_regolith` | das Vorkommen des Harvesters zur Neige geht |
| 7 | `hint_invest_site` | eine Baustelle oder ein begonnener Ausbau heute noch AP aufnimmt |
| 8 | `hint_advisor_slot2` | ein Beraterplatz frei ist und das Pfadgebäude eines noch fehlenden Beraters steht |
| 9 | `hint_build_priority` | noch kein Pfadgebäude steht und mehrere zur Wahl stehen |
| 10–12 | `hint_6`, `hint_analytik`, `hint_hangar_path` | Cantina, Labor oder Hangar gebaut werden kann |
| 13 | `hint_3` | der Agrardom steht und der Ausbau der Kommandozentrale auf Stufe 2 noch nicht begonnen hat |
| 14 | `hint_explore` | in Sol 1 noch Felder zu erkunden sind |
| 15 | `hint_4` | nach einigen Solen keine Kenntnis erforscht ist |
| 16 | `hint_5` | das Vertrauen auf „Unruhig“ fällt |
| 17 | `advice_*` | ein Berater einen ungelesenen Rat hat |
| 18 | `hint_encounter` | vor Kurzem die erste Gefahr des Runs eingetreten ist oder ein Sturm angekündigt wurde |
| 19 | `hint_find_flight` | ein Fund wartet, ein Schiff bereitsteht und noch keines einen geholt hat |
| 20 | `hint_spend_remaining_ap` | noch AP übrig sind |
| 21 | `hint_end_sol` | keine AP mehr übrig sind |

- **Reihenfolge der ersten Sole:** Baumeister, Harvester, Agrardom, Kommandozentrale, Pfadgebäude, zweiter Berater.
- **Die drei Pfadgebäude sind gleichrangig.** Beim ersten nennt der Hinweis die Wahl und empfiehlt keines. Später nennt er das erste baubare in der Reihenfolge Cantina, Labor, Hangar.
- **Übrige AP:** Der Hinweis nennt eine Verwendung: Forschung, Erkunden, Cantina, Bauen oder Hangar, in dieser Reihenfolge, und sonst den Grund. Ob Forschung, Cantina und Hangar heute noch etwas aufnehmen, prüft er noch nicht (ROADMAP).
- **Ein Hinweis verschwindet,** sobald seine Bedingung nicht mehr zutrifft. Einen Knopf zum Schließen gibt es nicht.
- **Startschaden** wird nicht hervorgehoben. Die Gebäude beginnen leicht abgenutzt und fallen nach und nach unter die Schwelle, meist wenn die ersten Bauten stehen und AP für Reparaturen frei werden.

**Fertigstellung:** Wird Labor, Hangar, Cantina oder Uplink-Station zum ersten Mal fertig, erklärt ein kurzes Popup, was sich damit öffnet, solange die Hinweise eingeschaltet sind.

#### Rat der Berater

Die Leiste sagt, was heute ansteht. Der zuständige Berater sagt, was ein Ziel oder ein Pfadgebäude aufhält.

- Der Rat steht als Zitat auf der Beraterkarte. Er kostet nichts und bringt keinen Vorteil. Leiste und eine Zahl am Menüpunkt „Berater“ kündigen jeden Rat einmal je Run an.
- **Konsul:** Cantina ausbauen, lange Gespräche. **Analytiker:** fehlende Fächer, Rabatt des Labors. **Raumfahrer:** weitere Schiffe und Missionsarten. Die Themen des Baumeisters stehen schon in der Leiste.
- Je Berater gibt es höchstens einen Rat; einer zu einem offenen Ziel geht vor. Er verschwindet, sobald der Ausbau begonnen hat, der Rat zu fehlenden Fächern erst, wenn genug Gebäude fertig sind. Gesperrte Berater geben keinen.
- Er kommt erst nach dem üblichen Zeitpunkt. So hilft er Nachzüglern und gibt keine Eröffnung vor.

---

### 16.3 Hervorhebung auf der Karte

Zeigt der Hinweis auf Gebäude, leuchten deren Felder ruhig auf: bei Reparatur, erstem Harvester-Umzug, offenen Baustellen und dem Ausbau der Kommandozentrale. Es leuchtet nie mehr als ein Hinweis zugleich. Die Hervorhebung lässt sich zusammen mit den Hinweisen abschalten.

---

### 16.4 Techtree für Einsteiger

Der Techtree verbirgt nichts und sperrt sich nicht. Gesperrte Einträge sind erkennbar und nennen, was fehlt (Techtree §11.4). Eine eigene Anfängeransicht gibt es nicht.

---

### 16.5 Die ersten Schritte

Wer den Hinweisen folgt, geht im Wesentlichen diesen Weg. Vorgeschrieben ist er nicht. Auf die Uplink-Station weist die Leiste noch nicht hin (ROADMAP).

1. **Baumeister einstellen.** Es gibt mehr AP, und Gebäude nehmen je Sol mehr davon auf.
2. **Harvester umsetzen.** Er steht auf freiem Bauland und fördert dort nichts. Zwei Vorkommen sind bekannt: eines mit höherem Ertrag, eines mit größerem Vorrat. Ab dem nächsten Sol fördert er.
3. **Agrardom bauen.** Er sichert die Versorgung und ist Voraussetzung für Stufe 2 der Kommandozentrale und die Pfadgebäude. AP, die die Baustelle nicht mehr aufnimmt, gehen ins Erkunden.
4. **Kommandozentrale auf Stufe 2.** Das bringt neue Bauplätze, die Pfadgebäude, die Uplink-Station und den zweiten Beraterplatz.
5. **Pfadgebäude wählen.** Labor, Hangar oder Cantina ist die erste strategische Entscheidung. Die anderen folgen später.
6. **Passenden Berater einstellen und Uplink-Station bauen.** Damit ist Phase 1 geschafft (§15).

---

### 16.6 Erklärungen im passenden Moment

- Fehlen AP oder freie Kolonisten, nennt die Meldung den Grund.
- Vor dem Harvester-Umzug zeigt die Karte die Kosten. Ein zusätzlicher Hinweis beim ersten Umzug ist vorgesehen, erscheint aber noch nicht (ROADMAP).
- Beim ersten Besuch im Run erklären Techtree, Labor, Cantina, Hangar, Berater und Nexus-DB kurz, wofür sie da sind.
- Begriffe stehen in der Nexus-DB (§19).

---

### 16.7 Was es bewusst nicht gibt

- keine vorgeschriebene Reihenfolge und keine gesperrten Seiten bis zum Ende eines Tutorials
- kein Erklärfenster beim Start und keine dauerhafte Erklärspalte
- keinen Zeiger mit „Klick hier“
- keinen eigenen Übungs-Run

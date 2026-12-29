# Onboarding

> Kapitel 16 des [GDD](../GDD.md): wie neue Spieler in das Spiel finden. `§`-Verweise ohne Zusatz meinen das GDD. Schwellen stehen in `game/src/data/config/game.ts` unter `onboarding`.

---

## 16. Onboarding

### Grundsätze

1. **Lernen durch Tun.** Erklärungen kommen, wenn sie gebraucht werden.
2. **Kein Tutorial-Modus.** Alles geschieht im echten Run und bleibt bestehen.
3. **Keine Bevormundung.** Hinweise lassen sich schließen und in den Einstellungen abschalten. Sie sperren nichts.
4. **Zustände statt Schritte.** Das Spiel prüft, was gerade zutrifft. Eine Liste abgehakter Lektionen gibt es nicht.

Ein neuer Spieler sieht Karte, Techtree und Vorräte und viele gleich wichtig wirkende Möglichkeiten. Dagegen hilft ein klarer nächster Schritt, nicht mehr Information.

---

### 16.1 Nexus-Briefing

Der erste Eintrag im Nexus-Funk meldet den Startzustand, nennt das Startkapital als Darlehen und kündigt die Frist der Phase 1 an. Er ist kein Popup. Den ersten sinnvollen Schritt nennt nicht er, sondern die Hinweisleiste.

---

### 16.2 Hinweisleiste

Unter den Ressourcen steht immer genau **ein** Hinweis, mit einem Link zum passenden Ort. Treffen mehrere zu, gewinnt der oberste dieser Liste (`hintList()` in `game/src/rules/hints.ts`):

| Rang | Schlüssel | erscheint, wenn |
|---|---|---|
| 1 | `hint_1` | kein Baumeister angestellt ist |
| 2 | `hint_repair_urgent` | ein Gebäude kurz vor dem Stufenverlust steht |
| 3 | `hint_2` | der Harvester noch in der Koloniezone steht |
| 4 | `hint_agrardome` | der Agrardom fehlt und platziert werden kann |
| 5 | `hint_repair` | ein Gebäude deutlich verschlissen ist |
| 6 | `hint_harvester_low_regolith` | das Vorkommen des Harvesters zur Neige geht |
| 7 | `hint_invest_site` | eine Baustelle heute noch AP aufnimmt |
| 8 | `hint_advisor_slot2` | ein Beraterplatz frei ist und das Pfadgebäude steht |
| 9 | `hint_build_priority` | noch kein Pfadgebäude steht und mehrere zur Wahl stehen |
| 10–12 | `hint_6`, `hint_analytik`, `hint_hangar_path` | Cantina, Labor oder Hangar gebaut werden kann |
| 13 | `hint_3` | der Agrardom steht und der Ausbau der Kommandozentrale noch nicht begonnen hat |
| 14 | `hint_explore` | in Sol 1 noch Felder zu erkunden sind |
| 15 | `hint_4` | nach einigen Solen keine Kenntnis erforscht ist |
| 16 | `hint_5` | das Vertrauen auf „Unruhig“ fällt |
| 17 | `advice_*` | ein Berater einen ungelesenen Rat hat |
| 18 | `hint_encounter` | gerade die erste Gefahr des Runs eingetreten ist |
| 19 | `hint_find_flight` | ein Fund wartet, ein Schiff bereitsteht und noch keines einen geholt hat |
| 20 | `hint_spend_remaining_ap` | noch AP übrig sind |
| 21 | `hint_end_sol` | nichts mehr zu tun ist |

- **Reihenfolge der ersten Sole:** Baumeister, Harvester, Agrardom, Kommandozentrale, Pfadgebäude, zweiter Berater.
- **Die drei Pfadgebäude sind gleichrangig.** Der Hinweis nennt die Wahl und empfiehlt keines.
- **Ehrlich bei übrigen AP:** Der Hinweis nennt nur Verwendungen, die gerade gehen, und sonst den Grund.
- **Schließen** blendet diesen Hinweis bis zum Ende des Runs aus.
- **Startschaden** wird nicht hervorgehoben. Die Gebäude beginnen leicht abgenutzt und fallen nach und nach unter die Schwelle, meist wenn die ersten Bauten stehen und AP für Reparaturen frei werden.

**Fertigstellung:** Wird Labor, Hangar, Cantina oder Uplink-Station zum ersten Mal fertig, erklärt ein kurzes Popup, was sich damit öffnet.

#### Rat der Berater

Die Leiste sagt, was heute ansteht. Der zuständige Berater sagt, was ein Ziel oder ein Pfadgebäude aufhält.

- Der Rat steht als Zitat auf der Beraterkarte. Er kostet nichts und bringt keinen Vorteil. Leiste und eine Zahl am Menüpunkt „Berater“ kündigen ihn einmal je Run an.
- **Konsul:** Cantina ausbauen, lange Gespräche. **Analytiker:** fehlende Fächer, Rabatt des Labors. **Raumfahrer:** weitere Schiffe und Missionsarten. Die Themen des Baumeisters stehen schon in der Leiste.
- Je Berater gibt es höchstens einen Rat; einer zu einem offenen Ziel geht vor. Er nennt Folge und nächstes Hindernis und verschwindet, sobald der Ausbau begonnen hat.
- Er kommt erst nach dem üblichen Zeitpunkt. So hilft er Nachzüglern und gibt keine Eröffnung vor.

---

### 16.3 Hervorhebung auf der Karte

Zeigt der Hinweis auf ein bestimmtes Feld, leuchtet es dort ruhig auf: bei Reparatur, Harvester, offener Baustelle und dem Ausbau der Kommandozentrale. Es leuchtet nie mehr als ein Hinweis zugleich. Die Hervorhebung lässt sich zusammen mit den Hinweisen abschalten.

---

### 16.4 Techtree für Einsteiger

Der Techtree verbirgt nichts und sperrt sich nicht. Gesperrte Einträge sind erkennbar und nennen, was fehlt (Techtree §11.4). Eine eigene Anfängeransicht gibt es nicht.

---

### 16.5 Die ersten Schritte

Wer den Hinweisen folgt, geht diesen Weg. Vorgeschrieben ist er nicht.

1. **Baumeister einstellen.** Es gibt mehr AP, und Gebäude nehmen je Sol mehr davon auf.
2. **Harvester umsetzen.** Er steht auf freiem Bauland und fördert dort nichts. Zwei Vorkommen sind bekannt: eines mit hohem Ertrag, eines mit großem Vorrat. Ab dem nächsten Sol fördert er.
3. **Agrardom bauen.** Er sichert die Versorgung und ist Voraussetzung für alles Weitere. AP, die die Baustelle nicht mehr aufnimmt, gehen ins Erkunden.
4. **Kommandozentrale auf Stufe 2.** Das bringt neue Bauplätze, die Pfadgebäude, die Uplink-Station und den zweiten Beraterplatz.
5. **Pfadgebäude wählen.** Labor, Hangar oder Cantina ist die erste strategische Entscheidung. Die anderen folgen später.
6. **Passenden Berater einstellen und Uplink-Station bauen.** Damit ist Phase 1 geschafft (§15).

---

### 16.6 Erklärungen im passenden Moment

- Fehlen AP oder freie Kolonisten, nennt die Meldung den Grund.
- Beim ersten Harvester-Umzug erklärt ein Hinweis die Kosten.
- Der erste Besuch mancher Seiten zeigt kurz, wofür sie da ist.
- Begriffe stehen in der Nexus-DB (§19).

---

### 16.7 Was es bewusst nicht gibt

- keine vorgeschriebene Reihenfolge und keine gesperrten Seiten bis zum Ende eines Tutorials
- kein Erklärfenster beim Start und keine dauerhafte Erklärspalte
- keinen Zeiger mit „Klick hier“
- keinen eigenen Übungs-Run

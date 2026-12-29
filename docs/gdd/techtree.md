# Techtree

> Kapitel 11 des [GDD](../GDD.md): was der Techtree zeigt, welche Voraussetzungen gelten, und die Gebäude-Aktionen auf der Karte samt Rückbau. `§`-Verweise ohne Zusatz meinen das GDD.

---

## 11. Techtree

Der Techtree ist die **Übersicht** über Gebäude, Kenntnisse, Schiffe und Berater einer Kolonie: Was gibt es, was ist offen, was fehlt noch, wie hängt es zusammen? In einer halben Minute soll klar sein, was als Nächstes möglich ist.

Gehandelt wird woanders, jede Aktion hat genau einen Ort:

| Aktion | Ort |
|---|---|
| bauen, ausbauen, reparieren, zurückbauen | Karte der Kolonie |
| forschen | Labor-Bildschirm |
| Schiffe und Missionen | Hangar |
| Berater einstellen und befördern | Berater-Bildschirm |

Der Techtree beantwortet die Frage „Was kommt als Nächstes, und was brauche ich dafür?“ und führt von jeder Karte an den passenden Ort. Alle Einträge sind von Anfang an sichtbar, auch die gesperrten.

---

### 11.1 Voraussetzungen

Maßgeblich ist `game/src/data/reference.json`.

**Gebäude**

| Gebäude | braucht Kommandozentrale | Besonderheit |
|---|---|---|
| Kommandozentrale | – | Stufe 2 braucht einen Agrardom |
| Harvester | – | steht ab Start, nur einer |
| Wohnhabitat | Stufe 1 | eines steht ab Start, mehrfach baubar |
| Agrardom | – | braucht den Harvester |
| Analytik-Labor, Hangar, Cantina | Stufe 2 | gestaffelt: je Stufe der Kommandozentrale eines mehr (§4b); braucht einen Agrardom |
| Uplink-Station, Leitstelle | Stufe 2 | |
| Krankenstation | Stufe 3 | |
| Religiöse Stätte, Handelsposten | Stufe 4 | |
| Kolonialdenkmal | Stufe 5 | |

**Kenntnisse** brauchen genau ein Gebäude, siehe §10.

**Schiffe** richten sich nach der Stufe des Hangars: Drohne 1, Frachter 2, Korvette 3.

**Berater** brauchen einen freien Platz und ihr Gebäude (§13.6).

---

### 11.2 Regeln

1. **Kommandozentrale gibt den Takt vor.** Sie öffnet Gebäude, und kein anderes Gebäude steht höher als sie.
2. **Kenntnisse:** Die beiden höchsten Stufen brauchen eine Kommandozentrale gleicher Stufe.
3. **Kolonisten:** Auch ein freigeschaltetes Gebäude braucht genug freie Kolonisten (§6).
4. **Keine Kreise:** Jede Kette endet bei der Kommandozentrale oder beim Harvester. Beide stehen ab Start.

---

### 11.3 Aufbau der Ansicht

Der Techtree ist in Abschnitte gegliedert, die ungefähr der Reihenfolge im Run folgen. Linien verbinden Einträge desselben Abschnitts. Jeder Eintrag hat seinen Platz innerhalb seines Abschnitts; die Koordinaten stehen in `game/src/data/reference.json`.

---

### 11.4 Karten

Ein Klick auf einen Eintrag öffnet seine Karte. Sie ist nur zum Lesen da:

- **Gebäude:** Beschreibung, Wirkung, Kosten der nächsten Stufe, fehlende Voraussetzungen und bei mehrfach baubaren die Anzahl. Weiter geht es zur Karte der Kolonie.
- **Kenntnisse:** Beschreibung, Wirkung, Voraussetzungen. Weiter geht es ins Labor.
- **Schiffe und Berater:** Voraussetzung und Aufgabe. Weiter geht es in den Hangar oder zu den Beratern.

**Ohne Analytik-Labor** zeigen Techtree und Labor-Bildschirm den Forschungsfortschritt nur in Worten. Erreichte Stufen und ihre Wirkung stehen genau da. Geschenkter Fortschritt trägt das Zeichen seiner Quelle, zum Beispiel von Tomas. Ein Hinweis erklärt, dass die Zahlen mit dem Labor kommen. Er empfiehlt es nicht, denn alle drei Eröffnungen sind gleichwertig.

---

### 11.5 Gebäude-Aktionen auf der Karte

| Aktion | Wirkung | Kosten |
|---|---|---|
| **Errichten** | setzt eine Baustelle auf ein passendes Feld | Material der ersten Stufe und ein AP; genug freie Kolonisten |
| **Ausbauen** | sammelt AP für die nächste Stufe | AP; Regolith mit dem ersten AP der Stufe; genug freie Kolonisten |
| **Reparieren** | stellt Zustand her | AP und Regolith, bei Kommandozentrale und Harvester nur AP |
| **Rückbau** | senkt die Stufe um eins | nichts |

Die Kosten stehen im Knopf, Rabatte sind schon eingerechnet.

#### Rückbau

Verfall nimmt Stufen durch Vernachlässigung, der Rückbau durch Entscheidung. Er ist ein Werkzeug zum Umplanen: Er macht Bauplatz frei, senkt den Pflegeaufwand und setzt Kolonisten frei. Weil er nichts zurückgibt, ist er nie ein Gewinngeschäft.

- Er wirkt auf ein Gebäude und eine Stufe, ohne Voraussetzungen.
- **Von der ersten Stufe aus räumt er das Feld,** ebenso bei einer Baustelle. Wer das Gebäude wieder will, zahlt voll.
- Die Kommandozentrale fällt nie unter Stufe 1.
- AP, die schon in der nächsten Stufe stecken, verfallen.
- Die verbleibende Stufe hat vollen Zustand, wie nach einem Verlust durch Verfall.
- Beim Wohnhabitat sinkt die Zahl der Kolonisten sofort, mit den Folgen aus §6.
- Ein eigenes Vertrauens-Ereignis gibt es nicht. Vertrauensgebäude verlieren den Beitrag der Stufe.
- **Bestandsschutz:** Was schon steht oder erreicht ist, bleibt, auch wenn eine Voraussetzung wegfällt. Geprüft werden nur neue Aktionen. Ausnahme sind Schiffe, deren Hangar zu niedrig ist (§7).
- **Rückfrage:** Vor jedem Rückbau zeigt das Spiel die neue Stufe, verfallende AP, frei werdende und wegfallende Kolonisten, unbesetzte Arbeitsplätze und ob das Feld geräumt wird.

**Beobachten:** Kurz vor einem Stufenverlust selbst zurückzubauen ersetzt die Reparatur, kostet aber die Stufe. Und ein Harvester ließe sich zurückbauen und neu errichten, statt ihn umzusetzen. Beides soll sich nicht lohnen.

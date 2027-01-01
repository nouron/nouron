# Techtree

> Kapitel 11 des [GDD](../GDD.md): was der Techtree zeigt, welche Voraussetzungen gelten, und die Gebäude-Aktionen auf der Karte samt Rückbau. `§`-Verweise ohne Zusatz meinen das GDD.

---

## 11. Techtree

Der Techtree ist die **Übersicht** über Gebäude, Kenntnisse, Schiffe und Berater einer Kolonie: Was gibt es, was ist offen, was fehlt noch, wie hängt es zusammen? In einer halben Minute soll klar sein, was als Nächstes möglich ist.

Im Techtree wird auch gehandelt. Jede Karte ist dieselbe wie auf dem Bildschirm, zu dem sie gehört, und trägt dieselben Knöpfe: reparieren und ausbauen, forschen, Schiffe anfordern und entsenden, Berater einstellen und befördern. Nur was ein Feld braucht (einen Bauplatz wählen, den Harvester verlegen), geschieht auf der Koloniekarte.

Ansichten zeigen nur die Einträge eines Bereichs: Baumeister (Gebäude), Analytiker (Kenntnisse), Raumfahrer (Schiffe) und Berater. Die Ansicht des Analytikers braucht ein arbeitendes Labor, die des Raumfahrers einen arbeitenden Hangar. Ohne Labor wird in der Gesamtansicht geforscht.

Der Techtree beantwortet die Frage „Was kommt als Nächstes, und was brauche ich dafür?“. Alle Einträge sind von Anfang an sichtbar, auch die gesperrten.

---

### 11.1 Voraussetzungen

Die Voraussetzungen stehen in `game/src/data/reference.json`, die Staffelung der Pfadgebäude und die Agrardom-Pflicht in den Spielregeln (`game/src/rules/actions.ts`).

**Gebäude**

| Gebäude | braucht Kommandozentrale | Besonderheit |
|---|---|---|
| Kommandozentrale | – | Stufe 2 braucht einen platzierten Agrardom |
| Harvester | – | steht ab Start, nur einer |
| Wohnhabitat | Stufe 1 | eines steht ab Start, mehrfach baubar |
| Agrardom | – | braucht den Harvester |
| Analytik-Labor, Hangar, Cantina | Stufe 2 | gestaffelt: je Stufe der Kommandozentrale eines mehr (§4b); braucht einen platzierten Agrardom |
| Uplink-Station, Leitstelle | Stufe 2 | |
| Krankenstation | Stufe 3 | |
| Religiöse Stätte, Handelsposten | Stufe 4 | |
| Kolonialdenkmal | Stufe 5 | |

**Kenntnisse** brauchen genau ein Gebäude, siehe §10.

**Schiffe** richten sich nach der Stufe des Hangars: Drohne 1, Frachter 2, Korvette 3.

**Berater** brauchen einen freien Platz und ihr Gebäude (§13.6).

---

### 11.2 Regeln

1. **Kommandozentrale gibt den Takt vor.** Sie öffnet Gebäude, und kein anderes Gebäude lässt sich höher ausbauen als sie.
2. **Kenntnisse:** Die beiden höchsten Stufen brauchen eine Kommandozentrale gleicher Stufe.
3. **Kolonisten:** Auch ein freigeschaltetes Gebäude braucht genug freie Kolonisten, ausgenommen Kommandozentrale und Wohnhabitat (§6).
4. **Keine Kreise:** Jede Kette endet bei der Kommandozentrale oder beim Harvester. Beide stehen ab Start.

---

### 11.3 Aufbau der Ansicht

Der Techtree ist in Abschnitte gegliedert, die ungefähr der Reihenfolge im Run folgen. Linien führen von einer Voraussetzung zu dem, was sie öffnet, auch über Abschnitte hinweg. Von der Kommandozentrale gibt es sie nur zum ersten Abschnitt. Jeder Eintrag hat seinen Platz innerhalb seines Abschnitts; die Koordinaten stehen in `game/src/data/reference.json`.

---

### 11.4 Karten

Ein Klick auf einen Eintrag öffnet seine Karte. Sie ist nur zum Lesen da:

- **Gebäude:** Beschreibung, Stufe, Wirkung jetzt und auf der nächsten Stufe, Voraussetzungen und bei mehrfach baubaren die Anzahl. Kosten, die Staffelung der Pfadgebäude und die Agrardom-Pflicht nennt erst die Karte der Kolonie; dorthin geht es weiter.
- **Kenntnisse:** Beschreibung, Wirkung, Voraussetzungen. Weiter geht es ins Labor.
- **Schiffe und Berater:** Voraussetzung und Aufgabe. Weiter geht es in den Hangar oder zu den Beratern.

**Ohne Analytik-Labor** zeigt der Techtree den Forschungsfortschritt nur in Worten. Erreichte Stufen und ihre Wirkung stehen genau da. Angefangener Fortschritt trägt im Techtree ein Zeichen. Auf der Karte erklärt ein Hinweis, dass die Zahlen mit dem Labor kommen. Er empfiehlt es nicht, denn alle drei Eröffnungen sind gleichwertig.

---

### 11.5 Gebäude-Aktionen auf der Karte

| Aktion | Wirkung | Kosten |
|---|---|---|
| **Errichten** | setzt eine Baustelle auf ein passendes Feld | Material der ersten Stufe und ein AP; genug freie Kolonisten |
| **Ausbauen** | sammelt AP für die nächste Stufe | AP; Regolith mit dem ersten AP der Stufe; genug freie Kolonisten |
| **Reparieren** | stellt Zustand her | AP und Regolith, bei Kommandozentrale und Harvester nur AP |
| **Rückbau** | senkt die Stufe um eins | nichts |

Freie Kolonisten brauchen Kommandozentrale und Wohnhabitat nicht. Die Kosten stehen vor dem Klick da, Rabatte sind schon eingerechnet.

#### Rückbau

Verfall nimmt Stufen durch Vernachlässigung, der Rückbau durch Entscheidung. Er ist ein Werkzeug zum Umplanen: Er setzt Kolonisten frei. Wird das Feld geräumt, macht er auch Bauplatz frei und spart Pflege. Weil er nichts zurückgibt, ist er nie ein Gewinngeschäft.

- Er wirkt auf ein Gebäude und eine Stufe, ohne Voraussetzungen.
- **Von der ersten Stufe aus räumt er das Feld,** ebenso bei einer Baustelle. Wer das Gebäude wieder will, zahlt voll.
- Die Kommandozentrale fällt nie unter Stufe 1.
- Der Harvester lässt sich nicht zurückbauen. Er ist die einzige eigene Quelle für Regolith.
- AP, die schon in der nächsten Stufe stecken, verfallen.
- Die verbleibende Stufe hat vollen Zustand, wie nach einem Verlust durch Verfall.
- Beim Wohnhabitat sinkt die Zahl der Kolonisten sofort, mit den Folgen aus §6.
- Ein eigenes Vertrauens-Ereignis gibt es nicht. Vertrauensgebäude verlieren den Beitrag der Stufe beim nächsten Sol-Wechsel.
- **Bestandsschutz:** Was schon steht oder erreicht ist, bleibt, auch wenn eine Voraussetzung wegfällt. Die Koloniezone schrumpft nicht. Geprüft werden nur neue Aktionen. Ausnahme sind Schiffe, deren Hangar zu niedrig ist (§7).
- **Rückfrage:** Vor jedem Rückbau zeigt das Spiel die neue Stufe, verfallende AP, frei werdende und wegfallende Kolonisten, unbesetzte Arbeitsplätze und ob das Feld geräumt wird.

**Beobachten:** Kurz vor einem Stufenverlust selbst zurückzubauen ersetzt die Reparatur, kostet aber die Stufe. Das soll sich nicht lohnen.

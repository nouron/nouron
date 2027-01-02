# Nouron — Game Design Document (GDD)

Dieses Dokument beschreibt, **welche Regeln gelten und warum**. Es nennt bewusst keine Zahlenwerte (ADR 0004): Die stehen in `game/src/data/config/*.ts` und als Nachschlagetabellen in [`docs/game-reference.md`](game-reference.md). Ausnahme sind Pacing-Angaben wie „Sol 30“. Bei Widerspruch gilt die Config.

- **Begriffe:** [`GLOSSAR.md`](../GLOSSAR.md) (Spielbegriff ↔ Code-Schlüssel).
- **Noch nicht gebaute Regeln** sind mit „Noch nicht umgesetzt“ markiert; Aufgaben stehen in `ROADMAP.md`, Ideen in [`docs/ideenpool.md`](ideenpool.md).
- **Ältere Fassung** mit Herleitungen und Verlauf: [`docs/gdd/archiv-gdd-bis-2026-12-29.md`](gdd/archiv-gdd-bis-2026-12-29.md). Sie gilt nicht mehr.

## Inhaltsverzeichnis

1. [Spielkonzept](#1-spielkonzept)
2. [Sol-Zyklus](#2-sol-zyklus)
3. [Ressourcen](#3-ressourcen)
4. [Gebäude](#4-gebäude) · 4a. [Kolonieoberfläche](#4a-kolonieoberfläche) · 4b. [Die drei Pfade](#4b-die-drei-pfade) · 4c. [Instanzen oder Stufen](#4c-instanzen-oder-stufen)
5. [Ressourcenproduktion](#5-ressourcenproduktion)
6. [Kolonisten und Wohnraum](#6-kolonisten-und-wohnraum)
7. [Verfall](#7-verfall)
8. [Hangar und Fahrzeuge](#8-hangar-und-fahrzeuge) · 8b. [Missionen](#8b-missionen)
9. [Begegnungen und Gefahren](#9-begegnungen-und-gefahren)
10. [Kenntnisse](#10-kenntnisse)
11. [Techtree](gdd/techtree.md) → eigene Datei
12. [Handel und Cantina](#12-handel-und-cantina)
13. [Berater und Aktionspunkte](#13-berater-und-aktionspunkte)
14. [Vertrauen](#14-vertrauen)
15. [Run-Struktur](#15-run-struktur)
16. [Onboarding](gdd/onboarding.md) → eigene Datei
17. [Schrittweises Aufdecken](#17-schrittweises-aufdecken)
18. [Run-Ende](#18-run-ende)
19. [Nexus-DB und Codex](#19-nexus-db-und-codex)

---

## 1. Spielkonzept

Nouron ist ein rundenbasiertes Weltraum-Strategiespiel für eine Person im Browser. Es läuft offline, ohne Konto und ohne Server. Der Spieler leitet als Direktor eine kleine, ressourcenarme Kolonie im Auftrag des Nexus und soll sie unter schwierigen Bedingungen am Leben halten und gedeihen lassen. Ein Imperium entsteht dabei nicht: Die Kolonie bleibt überschaubar.

Gespielt wird in **Runs**. Jeder Run hat konkrete Ziele, einen variablen Verlauf und ein klares Ende, Erfolg oder Scheitern. Es gibt höchstens einen laufenden Run mit genau einer Kolonie.

### 1.1 Designprinzipien

**Aufbau vor Konflikt.** Es gibt keine Armee, keine Flotten und keine Kämpfe. Die Fahrzeuge im Hangar sind zivile Werkzeuge für Erkundung, Logistik, Bergung und Schutzdienst. Gefahren sind klein und lokal: Stürme, geologische Instabilität, Krankheitswellen (§9). Sie treffen Gebäude, Förderung oder AP der Kolonie. Einen Gegner gibt es nicht.

**Vorsorge statt Verbot.** Alle Aktionspunkte (AP) kommen aus einem gemeinsamen Vorrat. Wer repariert oder ein Gebäude gegen den Sturm sichert, kann mit denselben AP nichts ausbauen. Vorsorge ist deshalb keine Pflichtübung, sondern eine Abwägung.

**Prüffrage für jede neue Mechanik:** Konkurriert sie sichtbar mit anderem um AP, Platz oder Rohstoffe? Bleibt eine echte Entscheidung ohne immer richtige Antwort?

**Verständlichkeit.** Eine angezeigte Zahl ist die wirkende Zahl. Kosten und Folgen stehen vor dem Klick da. Jede Mechanik muss sich auch auf dem Handy bequem bedienen lassen, deshalb bleiben Karte und Auswahl klein.

### 1.2 Was Nouron ausmacht

1. **Verfall als Systemprinzip.** Gebäude verfallen ohne Pflege, Fahrzeuge verschleißen im Einsatz. Kenntnisse bleiben dagegen für den ganzen Run.
2. **Eigenes Tempo.** Der Sol endet, wenn der Spieler ihn beendet. Es gibt keine Echtzeit und kein Warten. Nouron ist für Menschen gemacht, die lieber nachdenken als klicken. Wer am Tag nur wenige Minuten sorgfältig spielt, hat keinen Nachteil gegenüber jemandem mit viel Zeit.
3. **Eine Kolonie.** Alle Entscheidungen betreffen denselben Ort und dieselbe Gemeinschaft.
4. **Runs mit Folgen.** Ziele, Karte, Gäste und Ereignisse wechseln. Scheitern ist möglich und lehrreich.
5. **Eine kleine Welt.** Wenige Felder, wenige Funde. Jede Begegnung hat Gewicht.

### Vorbilder

- **Reunion** (1994): eine Heimatwelt, die Cantina, das Gefühl von Ort.
- **FTL** (2012): Run-Struktur, Zufallsereignisse, Scheitern als Teil des Spiels.
- **Catan** (1995): Knappheit, Tausch als Kernmechanik.
- **Master of Orion** (1993): Grundgerüst und Kommandopunkte.

---

## 2. Sol-Zyklus

Die Zeiteinheit heißt **Sol**, ein Tag auf dem kolonisierten Planeten. Ein Run beginnt mit Sol 1. Im Code heißt dieselbe Einheit `tick` und zählt ab null. Alle Dauern und Raten sind in Solen angegeben.

Der Spieler gibt seine AP aus und beendet den Sol dann selbst. Beim Sol-Wechsel wird alles Periodische in fester Reihenfolge berechnet:

1. bestellte Fahrzeuge und Importe treffen ein, von Hand geborgenes Regolith wird gutgeschrieben, Missionen kehren zurück
2. Gebäude verfallen
3. Harvester und Agrardom produzieren
4. die Kolonisten werden versorgt
5. Begegnungen treffen ein (§9)
6. Wohnraum und Vertrauen werden neu berechnet
7. Einnahmen gehen ein, der Unterhalt der Berater wird fällig
8. Cantina-Gäste und Corvan wechseln, laufende Kontrakte zahlen aus
9. Ziele, Nexus-Kontrollen und Run-Ende werden geprüft (§15, §18)

Der Sol-Bericht zeigt danach, was passiert ist.

---

## 3. Ressourcen

| Ressource | Rolle | Handelbar |
|---|---|---|
| **Credits** | Bezahlen: Berater, Fahrzeuge, Importe, Händler | – |
| **Regolith** | Baustoff für fast alles, laufende Reparatur | ja |
| **Organika** | Verpflegung, Proviant für Missionen und Bergungen | ja |
| **Werkstoffe** | knapper Zusatz für einige Gebäude | ja |
| **Kolonisten** | Kapazität: besetzen Arbeitsplätze (§6), kein Vorrat | – |
| **Vertrauen** | Stimmung der Kolonie (§14) | – |

Es gibt kein Lagerlimit, weil es gute Produktion bestrafen würde. Sammelt sich zu viel an, werden Einnahmen und Verwendung angepasst. Wasser und Energie sind keine Ressourcen.

### Knappheitsordnung

**Verbindlich für jede Balance-Arbeit.** Regolith ist am häufigsten, Organika seltener, Werkstoffe am knappsten. Die Preise folgen dieser Ordnung.

- **Regolith soll verfügbar sein.** Bauen soll an AP, Platz und Kolonisten scheitern, nur ausnahmsweise am Rohstoff.
- **Organika trägt sich bei ordentlicher Führung,** wird bei Missmanagement aber knapp. Dann drückt Hunger das Vertrauen.
- **Werkstoffe** sind anfangs sehr begrenzt und bleiben dauerhaft knapper als Organika.

Zeigt ein Playtest etwas anderes, wird die Produktion korrigiert, nicht die Ordnung.

### Woher und wofür

- **Regolith** fördert der Harvester; dazu kommen Funde, Missionen und Handel. Es fließt in Bau, Ausbau und Reparatur. Der Harvester kostet nie Regolith, die Kommandozentrale nur beim Ausbau. So bleibt die Regolith-Quelle auch ohne Vorrat erhalten.
- **Organika** baut der Agrardom an. Sie wird nie verbaut.
- **Werkstoffe** kann die Kolonie nicht herstellen. Es gibt vier Wege:
  1. **Nexus-Direktimport** über die Uplink-Station: jederzeit, sofort, ohne Zufall, aber teurer. Er ist das Sicherheitsnetz, damit kein Bauvorhaben endgültig festhängt.
  2. **Cantina:** günstiger, aber zufällig.
  3. **Missionen:** als Beute, mit Aufwand und Risiko.
  4. **Nexus-Abwurf:** einmalig zu Beginn von Phase 2, muss gesucht und geborgen werden (§4a).
- Alle drei handelbaren Rohstoffe werden gebraucht: Mit nur zweien gäbe es nichts zu tauschen.

### Credits

| Einnahme | Regel |
|---|---|
| Nexus-Subvention | fester Betrag je Sol, bedingungslos |
| Relaisvergütung | je Sol, steigt mit der Stufe der Uplink-Station |
| Missionen und Begegnungen | Belohnungen aus Hangar (§8b) und Cantina (§12) |
| Verkauf | Organika an Corvan, gelegentlich Regolith an Gäste, immer zum Festpreis |

Ausgegeben werden Credits für Berater, Fahrzeuge, Importe, Händlerangebote, Kolonisten-Zulagen sowie Raten und Strafgebühren an den Nexus. Reichen sie für den Unterhalt der Berater nicht, wächst der Fehlbetrag als **Nexus-Schuld** an.

---

## 4. Gebäude

| Gebäude | Aufgabe | Verfügbar |
|---|---|---|
| Kommandozentrale | erweitert die Koloniezone, begrenzt alle Ausbaustufen, öffnet Beraterplätze | steht ab Start |
| Harvester | fördert Regolith | steht ab Start |
| Wohnhabitat | Wohnraum, mehrfach baubar | eines steht ab Start |
| Agrardom | Organika | von Anfang an, Pflicht vor dem Ausbau der Kommandozentrale |
| Analytik-Labor, Hangar, Cantina | die drei Pfadgebäude (§4b) | ab Stufe 2 der Kommandozentrale, gestaffelt |
| Uplink-Station | Nexus-Importe, Relaisvergütung | ab Stufe 2 |
| Leitstelle | schützt gegen Rückschläge | ab Stufe 2 |
| Krankenstation | Vertrauen, weniger Krankheit | ab Stufe 3 |
| Handelsposten | bessere Preise | ab Stufe 4 |
| Religiöse Stätte | Vertrauen | ab Stufe 4 |
| Kolonialdenkmal | Vertrauen | ab Stufe 5 |

Kosten, Höchststufen und Voraussetzungen: `docs/game-reference.md`, Zusammenhänge im [Techtree](gdd/techtree.md).

### Bauen, ausbauen, reparieren, zurückbauen

Alle vier Aktionen führt der Spieler auf der Karte der Kolonie aus.

- **Bauen.** Beim Platzieren wird das Material für die erste Stufe voll bezahlt, dazu ein AP, der schon auf die Stufe zählt. Es müssen genug freie Kolonisten da sein. Werkstoffe brauchen zusätzlich nur die Leitstelle und alle Gebäude ab Stufe 3 der Kommandozentrale. Die Uplink-Station kostet nie Werkstoffe, weil sie deren Import erst öffnet. Auch die drei Pfadgebäude kosten keine, damit keine Eröffnung auf den Import warten muss.
- **Ausbauen.** Eine Stufe braucht mehrere AP, die sich über Sole verteilen lassen. Jede weitere Stufe braucht mehr AP als die vorige; am teuersten ist immer die Kommandozentrale, weil sie das Tempo der Kolonie bestimmt. Danach kommen die drei Pfadgebäude, die untereinander gleich viel kosten, dann alle übrigen. Das Regolith bleibt je Stufe gleich, nur bei der Kommandozentrale steigt es. Das Regolith der Stufe ist mit dem ersten AP fällig, und auch jede weitere Stufe braucht freie Kolonisten (§6). Eine fertige Stufe stellt den vollen Zustand her. Je Gebäude und Sol gibt es einen AP-Deckel (§13.2).
- **Stufengrenze.** Kein Gebäude lässt sich höher ausbauen als die Kommandozentrale.
- **Reparieren.** Ein Klick kostet einen AP und stellt etwas Zustand her, bezahlt wird das Regolith je Zustandspunkt. Kommandozentrale und Harvester brauchen nur AP. Ohne Regolith ist die Reparatur gesperrt.
- **Zurückbauen** ist kostenlos und gibt nichts zurück. Investierte AP eines laufenden Ausbaus verfallen. Von der ersten Stufe aus räumt der Rückbau das Feld; so bricht man auch eine Baustelle ab. Die Kommandozentrale bleibt mindestens auf Stufe 1. Der Harvester lässt sich nie zurückbauen, nur verlegen. Vor dem Rückbau fragt das Spiel nach.

Das Baumenü zeigt auch gesperrte Gebäude und nennt den Grund.

### Agrardom zuerst

Der Agrardom muss platziert sein, bevor der Ausbau der Kommandozentrale beginnt oder ein Pfadgebäude platziert wird; eine Baustelle genügt. Sonst wäre der kleine Startvorrat an Organika verbraucht, bevor der Spieler überhaupt eine Wirtschaftsentscheidung treffen konnte.

### Leitstelle

Ein optionales Gebäude für mehr Widerstandskraft. Sie gehört zu keinem Pfad und öffnet keinen Beraterplatz.

- Jede Stufe gibt etwas Vertrauen.
- Schlechte Ereignisse kosten weniger Vertrauen. Hunger dämpft sie nicht.
- Beschädigte Gebäude verlieren in Stürmen weniger Zustand.
- Auf der höchsten Stufe kommt ein kleiner Teil des Baumaterials zurück, wenn ein Gebäude durch Verfall oder Sturm eine Stufe verliert. Der Anteil bleibt so klein, dass sich absichtlicher Verfall nie lohnt.
- An ihr hängt die Kenntnis Verteidigung (§10).

### Uplink-Station

Die Funkanlage der Kolonie. Nachrichten des Nexus kommen immer an. Importe, Lieferungen und Ratenzahlungen brauchen das Gebäude, Fahrzeugbestellungen nicht.

- **Stufe 1:** Direktimport. Werkstoffe kommen sofort, Regolith und Organika nach einigen Solen. Bezahlt wird sofort.
- **Stufe 2:** Der erste Tiefenscan je Sol ist kostenlos, Importe kommen schneller.
- **Stufe 3:** Importe kommen noch schneller.
- Jede Stufe erhöht die Relaisvergütung.

Die Lieferzeit hängt nur an der Stufe der Uplink-Station, den Preis senken nur Handelsposten und Handelskenntnis.

### Handelsposten

Jede Stufe verbessert die Preise in einem weiteren Kanal: zuerst beim Warenhandel in der Cantina, auch mit Corvan, dann bei Corvans Sonderwaren, zuletzt beim Nexus-Import. Sein Beitrag addiert sich zu den anderen Quellen des Handelsvorteils (§12) und wirkt auch ohne Konsul. Selbst mit allen Vorteilen bleibt der Nexus der teurere Weg.

---

## 4a. Kolonieoberfläche

### Karte

Die Kolonie liegt auf einer kleinen Karte aus Sechseckfeldern, die Kommandozentrale steht immer in der Mitte. Darum liegen zwei volle Ringe, ein lückenhafter dritter und links und rechts Ausläufer. Von Run zu Run wechselt das Gelände, nicht die Lage der Kommandozentrale.

- **Ring 1** ist frei, erkundet und ohne Hindernisse: das erste Bauland.
- **Ring 2** enthält kein Regolith und keinen Fels, aber einzelne Gefahrenzonen und Signale. Eine Lücke im Bauland würde sonst schon vor dem Erkunden verraten, was dort liegt.
- **Ring 3** hat Regolith, seltener Fels, dazu Signale. Zwei Vorkommen sind von Anfang an bekannt: Eines hat den höheren Ertrag, das andere den größeren Vorrat.
- **Die Ausläufer** links und rechts sind erkundbar und tragen Regolith und Funde. Ring 3 und die Ausläufer gehören nie zur Koloniezone; dort steht nur der Harvester.

| Feld | Harvester | andere Gebäude |
|---|---|---|
| freies Gelände | nein | ja, in der Koloniezone |
| Regolith-Vorkommen | ja, wenn erkundet | nein |
| Gefahrenzone, Fels | nein | nein |

### Koloniezone

Gebaut wird nur in der Koloniezone und nur auf aufgedeckten Feldern. Jede Stufe der Kommandozentrale bis zur vierten fügt der Zone einige Felder hinzu, von innen nach außen und ohne Wahl des Spielers. Er entscheidet, **was** er wohin baut. Die neuen Felder sind sofort aufgedeckt.

- Regolith und Fels gehören nie zur Zone und zählen nicht mit.
- **Gefahrenzonen** zählen mit und kosten dadurch einen Bauplatz. In der voll ausgebauten Zone liegen höchstens wenige.
- Ein Signal sperrt sein Feld, bis es gescannt ist. Ein echter Fund sperrt es weiter, bis er ganz geborgen ist.

Auch voll ausgebaut bleibt der Platz knapp: Wohnhabitate konkurrieren mit allen anderen Gebäuden.

### Erkunden

Außerhalb der Koloniezone deckt der Spieler Felder einzeln und in beliebiger Reihenfolge gegen AP auf, weiter außen teurer. Manche Missionen decken ebenfalls Felder auf. Unter dem Nebel kann Fels liegen; dafür gibt es keine AP zurück, denn das Risiko gehört zur Entscheidung. Mit genügend Kartografie ist die erste Erkundung je Sol kostenlos.

### Signale, Tiefenscan, Bergung

Unter dem Nebel liegen einige Signale. Sie erscheinen, sobald das Feld aufgedeckt ist. Ein Tiefenscan zeigt, was dahintersteckt: ein kleiner, mittlerer oder großer Fund oder ein Fehlalarm. Ein Fund besteht aus mehreren Ladungen Regolith und bleibt liegen, bis die letzte geholt ist. Jede Bergung braucht etwas Organika.

| Weg | bringt | Ankunft | AP |
|---|---|---|---|
| **von Hand** | eine Ladung | nächster Sol | am meisten |
| **Drohne** | eine Ladung | sofort | wenig |
| **Cargo Rover** | den ganzen Fund | nächster Sol | wenig |

Die Fundkarte bietet immer den besten verfügbaren Weg an. Ein Hangar macht die Bergung damit besser, nie schlechter: Ist kein Fahrzeug bereit, bleibt die Handarbeit. Fahrten und Flüge nutzen das Fahrzeug ab, gewürfelt wird nicht. Solange ein Cargo Rover zu einem Fund unterwegs ist, ist dieser für andere Wege gesperrt. Der Vorrat an Funden ist im Kern der Karte in jedem Run gleich, in den Ausläufern schwankt er leicht. Von der Eröffnung hängt er nicht ab.

**Nexus-Abwurf.** Zu Beginn von Phase 2 wirft der Nexus einmal im Run Versorgungskisten ab und verfehlt dabei die Koloniezone. Der Nexus-Funk meldet den Abwurf, die Kisten senden auf der Karte ein Signal. Sie werden gescannt und geborgen wie Funde, enthalten aber **Werkstoffe** und jeweils nur eine Ladung. Der Inhalt aller Kisten reicht zusammen für eine Krankenstation oder eine Leitstelle. Funde selbst enthalten nie Werkstoffe, weil alles Brauchbare längst ausgebaut ist. Geblieben ist der Regolith, den sie geladen hatten. Woher die Wracks stammen, steht in §15.

---

## 4b. Die drei Pfade

Ab Stufe 2 der Kommandozentrale stehen **Analytik-Labor**, **Hangar** und **Cantina** offen, aber zunächst lässt sich nur eines davon bauen. Das zweite folgt mit Stufe 3, das dritte mit Stufe 4. Die Wahl legt also Reihenfolge und Vorsprung fest, sie schließt nichts dauerhaft aus. Eine so frühe Entscheidung soll Gewicht haben, aber niemanden für den Rest des Runs bestrafen. Das erste Pfadgebäude gehört in Phase 1, die anderen in Phase 2.

| | **Labor** | **Hangar** | **Cantina** |
|---|---|---|---|
| Berater | Analytiker | Raumfahrer | Konsul |
| Versprechen | einmal investieren, dauerhaft profitieren | aktiv arbeiten, breit versorgen | flexibel zukaufen, stabil bleiben |
| bringt | schnellere, billigere Forschung und genaue Zahlen | Fahrzeuge und Missionen | Gäste, Handel, Vertrauen |
| bezahlt mit | AP im Voraus | AP, Organika, Verschleiß | AP, Tauschwaren, Credits bei Corvan |
| Schwäche | der Ertrag kommt spät | dauerhafter Aufwand | Angebote sind nicht planbar |

Die Leitstelle ist kein vierter Pfad.

### Gleichwertige Eröffnungen

**Zentrale Regel der Pfadwahl:** Die Pfade unterscheiden sich im Wie, nicht im Ob. Jede Kolonie braucht Regolith, Organika, Credits und Vertrauen. Hätte ein Pfad auf eines davon keine Antwort, wäre die Wahl keine mehr. Harvester und Agrardom sind der gemeinsame Sockel, der Pfad kommt obendrauf:

| Bedarf | Labor | Hangar | Cantina |
|---|---|---|---|
| Regolith | Geologie schneller | Fundbergungen | Zukauf bei Corvan, Tausch mit Gästen |
| Organika | Agronomie schneller | Versorgungsflüge | Tausch und Zukauf |
| Credits | **offen** | die meisten Missionen | Begegnungen, Anliegen, Verkauf von Organika und Regolith |
| Vertrauen | Gesundheit schneller | Hilfstransport, Handelsfahrt, Patrouille | die Cantina selbst, Corvans Sonderware |

Bringt eine neue Mechanik einen neuen Bedarf mit, müssen alle drei Pfade ihn bedienen können.

**Offen:** Die Cantina-Eröffnung gewinnt in den Messungen im dritten und vierten Run deutlich öfter als die anderen beiden, bei gezieltem Spiel nicht. Labor und Hangar sollen ein eigenes Credits-Einkommen bekommen, das nicht von der Cantina abhängt (Entscheidung des Owners, **noch nicht umgesetzt**, ROADMAP T30). Für das Labor kommt auch eine Kenntnis infrage, die Kosten senkt.

### Vertiefung

Alle drei Pfadgebäude lassen sich nach demselben Muster vertiefen: Mehrere Dinge steigen durch investierte AP in fünf Stufen auf. Der Spieler wählt zwischen wenigen tiefen und vielen flachen Linien.

| | Labor | Hangar | Cantina |
|---|---|---|---|
| vertieft wird | eine Kenntnis (§10) | eine Missionsfamilie | die Beziehung zu einer Figur |
| eine Stufe bringt | den Effekt der Kenntnis | mehr Ertrag dieser Missionen | eine engere Beziehung, bei Tomas häufigeren Rat |
| braucht | das Gebäude der Kenntnis | die passende Hangar-Stufe | die Figur muss heute da sein |

- Aufgestiegen wird nur durch AP, nie nebenbei durch Nutzung; bei Kenntnissen zählen auch geschenkte AP (§10). Bei Missionsfamilien und Beziehungen macht eine Stufe die Ausführung besser, nicht billiger. Einige Kenntnisse senken auch Kosten. So gilt in allen drei Pfaden dieselbe Regel, die der Spieler nur einmal lernt, und übrige AP haben immer einen Zweck.
- Je Ding und Sol gibt es einen AP-Deckel, den der passende Berater anhebt (§13.2). Bei Gesprächen begrenzt ihn die Gesprächslänge.
- Alle Stufen gelten für den laufenden Run.
- **Gespräche:** Je Figur gibt es ein Gespräch pro Sol. Der Spieler wählt nur die Länge. Das lange Gespräch braucht eine voll ausgebaute Cantina. AP über die nächste Stufe hinaus verfallen, das Spiel warnt vorher. Jede weitere Stufe braucht mehr AP als die vorige, wie bei Gebäuden und Kenntnissen. Beziehungsstufen tragen Worte statt Zahlen, von „fremd“ bis „brüderlich“.

---

## 4c. Instanzen oder Stufen

Ein Gebäude wächst entweder, indem man es mehrfach baut, oder indem man es ausbaut. **Im Zweifel mehrfach**, denn das ist auf der Karte sichtbar und erzeugt eine Entscheidung über den Platz.

**Prüffrage:** Ergeben zwei davon in der Geschichte und im Spiel einen Sinn? Mehrere Wohnhabitate ja, zwei Kommandozentralen nein. Stufen passen außerdem, wenn jede etwas Bestimmtes freischaltet.

- **Wohnhabitat:** mehrfach baubar, jedes für sich ausbaubar, mit eigenem Zustand.
- **Harvester, Religiöse Stätte, Kolonialdenkmal:** einmal, ohne weitere Stufen.
- **alle übrigen:** einmal, mit Stufen. Der Agrardom ist eine bewusste Ausnahme von der Prüffrage: Er wächst schon durch Stufen und Agronomie, und ein zweiter würde nur einen knappen Bauplatz belegen.

### Harvester

Es gibt genau einen Harvester. Er sichert das Überleben; Wachstum kommt aus Geologie, Funden, Missionen und Handel. Zu Beginn steht er auf freiem Gelände neben der Kommandozentrale und fördert nichts: **Der erste Umzug auf ein Vorkommen ist die erste wichtige Handlung im Run.**

- Jedes Vorkommen hat einen Ertrag je Sol und einen Vorrat, beide in drei Stufen. Hoher Ertrag und großer Vorrat zusammen kommen nicht vor.
- Der Harvester fördert gleichbleibend viel, bis das Vorkommen leer ist. Dann fördert er nichts mehr.
- Ein Umzug kostet AP je Feld Entfernung, aber keine Förderung: Beim nächsten Sol-Wechsel liefert er vom neuen Ort. Je Sol ist ein Umzug möglich.
- Vor dem Umzug zeigt die Karte Kosten und Ertrag im Vergleich, dazu, wie lange das Vorkommen noch reicht. Ein Hinweis warnt rechtzeitig.

Mehrere Umzüge je Run sind gewollt, Routine sollen sie nicht werden. Dadurch hat das Erkunden einen wirtschaftlichen Zweck.

### Hangar

Es gibt eine Halle. Ihre Stufe bestimmt, welche Fahrzeugklasse sie aufnimmt, und öffnet je eine Bucht (§8).

---

## 5. Ressourcenproduktion

- **Harvester:** der Ertrag seines Vorkommens, erhöht durch Geologie.
- **Agrardom:** Jede Stufe legt mehr drauf als die vorige. Nach der letzten wächst die Ernte nur noch durch Agronomie; weitere Organika kommt aus Missionen und Handel. So bleibt Hunger ein Thema.
- Auf beide wirkt der **Besetzungsanteil**: Fehlen nach einem Wohnraumverlust Kolonisten, sinkt die Produktion anteilig (§6). Vertrauen wirkt nicht auf die Produktion.
- Die Karte des Gebäudes zeigt vor dem Ausbau, was die nächste Stufe bringt.

---

## 6. Kolonisten und Wohnraum

Die Zahl der Kolonisten ergibt sich allein aus dem Wohnraum: ein fester Grundstock durch die Kommandozentrale (unabhängig von ihrer Stufe) plus ein Beitrag je Stufe jedes Wohnhabitats. Begrenzt wird sie durch Höchstzahl und Höchststufe der Wohnhabitate. Es gibt keinen Zuzug, kein Wachstum und keinen Schwund. Ein fertiges Wohnhabitat bringt seine Kolonisten sofort mit. Im Code heißt die Größe `supply`.

Jedes Gebäude außer Kommandozentrale und Wohnhabitat braucht je Stufe Arbeitsplätze. Wer keinen Arbeitsplatz hat, ist **frei** und steht für Neues bereit. Berater, Fahrzeuge und Kenntnisse binden keine Kolonisten; Kenntnisse schaffen auch keinen Wohnraum und sparen keine Arbeitsplätze ein, weil sie sonst den Wohnbau ersetzen würden.

**Bauen und Ausbauen brauchen genug freie Kolonisten.** Verbraucht werden sie nicht. Ein Neubau belegt seine Arbeitsplätze ab dem Platzieren und kann daran nicht mehr scheitern. Ein Ausbau reserviert nichts: Er braucht bei jedem AP genug freie Kolonisten und wartet, wenn sie inzwischen woanders arbeiten. Kommandozentrale und Wohnhabitat sind nie gesperrt.

### Was die Kolonie begrenzt

| Achse | begrenzt durch | laufender Preis |
|---|---|---|
| **Breite** (Zahl der Gebäude) | Bauplatz | Instandhaltung |
| **Tiefe** (Summe der Stufen) | Kolonisten, Stufe der Kommandozentrale | Verpflegung der Beschäftigten |
| **Tempo** | AP je Sol | die Sole des Runs |

Verfall hängt am Gebäude, nicht an seiner Stufe. Viele kleine Gebäude kosten darum dauerhaft mehr Pflege, wenige große binden mehr Kolonisten. Produktionsgebäude brauchen wenige Leute, Labor und andere Dienste viele.

### Verpflegung

Jeder Kolonist isst je Sol eine Einheit Organika. Verpflegt werden **alle** Kolonisten, auch die freien. **Noch nicht umgesetzt:** Heute essen nur die beschäftigten (ROADMAP T36).

Reicht der Vorrat, steigt das Vertrauen etwas. Reicht er nicht, wird der Rest verbraucht und das Vertrauen sinkt, umso stärker, je länger der Hunger dauert. Wie weit es sinken kann, hängt vom Anteil der Unversorgten ab. Sind alle wieder satt, endet der Abzug sofort.

### Wenn Wohnraum verloren geht

Durch Verfall, Sturm oder Rückbau kann ein Wohnhabitat eine Stufe verlieren. Die Kolonisten dieser Stufe fehlen dann sofort. Freie Kolonisten fangen den Verlust auf. Reichen sie nicht, gilt:

- **Arbeitsplätze bleiben unbesetzt,** die Rohstoffproduktion sinkt anteilig. Andere Gebäudewirkungen bleiben.
- **Neubau und Ausbau sind gesperrt,** bis wieder genug Kolonisten frei sind. Reparatur, Wohnhabitate, Kommandozentrale und schon platzierte Baustellen gehen weiter.
- **Erholung:** Neuer Wohnraum behebt alles sofort, ohne Zusatzkosten.

Es gibt keine Frist und keinen eigenen Vertrauensabzug. Unbesetzte Arbeitsplätze beschleunigen auch den Verfall nicht, sonst entstünde eine Abwärtsspirale. Vor einem Rückbau nennt das Spiel die Folgen.

---

## 7. Verfall

**Gebäude** verlieren ab ihrer ersten Stufe jeden Sol etwas Zustand, je nach Bauart schneller oder langsamer. Fällt der Zustand auf null, verliert das Gebäude eine Stufe und steht mit vollem Zustand auf der niedrigeren. Die verlorene Stufe zurückzuholen kostet einen normalen Ausbau.

Auf Stufe 1 geht das Gebäude stattdessen **kaputt**. Es bleibt stehen, verschwindet nie und verliert keinen weiteren Zustand. **Ein kaputtes Gebäude arbeitet nicht, bis der Spieler es repariert.** Schon der erste Reparaturschritt bringt es wieder in Betrieb. Bis dahin trägt es nichts zum Vertrauen bei, lässt sich nicht ausbauen und nicht gegen einen Sturm sichern:

- **Harvester und Agrardom** fördern nichts, auch keinen Bonus aus Kenntnissen.
- **Hangar:** Keine Mission startet, kein Fahrzeug wird bestellt, zugewiesen oder repariert, kein Training. Fahrzeuge unterwegs lassen sich zurückrufen und kommen normal heim.
- **Cantina:** Niemand sitzt am Tisch, es kommen keine neuen Gäste und auch Corvan nicht. Fristen laufen weiter, laufende Verträge zahlen weiter.
- **Uplink-Station:** Keine Relaisvergütung, keine Importe, Lieferungen oder Raten an den Nexus. Schon bezahlte Importe kommen an, Nachrichten des Nexus auch.
- **Leitstelle, Krankenstation und Handelsposten:** Schutz und Rabatt ruhen.
- **Analytik-Labor:** Genaue Zahlen fehlen überall wie vor seinem Bau. Forschen geht weiter, weil es auch ohne Labor geht.

Ausgenommen ist, was die Kolonie am Leben hält: Ein kaputtes **Wohnhabitat** behält seine Kolonisten, und die **Kommandozentrale** versorgt die Kolonie weiter. Sonst entstünde eine Abwärtsspirale.

**Fahrzeuge** verschleißen nur im Einsatz, je Sol unterwegs. Leichte Fahrzeuge leiden stärker als schwere. Im Hangar altern sie nicht. Eine Reparatur kostet nur AP.

**Kenntnisse** verfallen nicht.

Sinkt der Hangar unter die Stufe, die ein Fahrzeug oder seine Bucht braucht, kann es keine neue Mission starten. Eine laufende Mission endet normal. Sobald die Stufe wieder da ist, ist auch das Fahrzeug wieder bereit.

---

## 8. Hangar und Fahrzeuge

Fahrzeuge kommen von außen, gebaut werden sie in der Kolonie nicht. Außer der Drohne fliegt keines: Die beiden Rover fahren. Sie sind ausschließlich für Missionen und Bergungen da; Flotten, Karten jenseits der Kolonie und Kämpfe gibt es nicht.

| Fahrzeug | Rolle | ab Hangar-Stufe |
|---|---|---|
| **Drohne** | Erkundung, Daten, Botenflüge, schnelle Bergung | 1 |
| **Cargo Rover** | Güter, ganze Funde | 2 |
| **Patrol Rover** | Schutzdienst, Bergung | 3 |

Jede Stufe des Hangars öffnet eine Bucht mit Platz für ein Fahrzeug. Dazu kommt das **Vorfeld** für die geschenkte Drohne. Mehrere Fahrzeuge eines Typs sind erlaubt. Fahrzeuge lassen sich weder verkaufen noch umsetzen, die Wahl gilt also für den ganzen Run.

### Woher Fahrzeuge kommen

- **Geschenk:** Mit dem ersten Hangar steht einmalig eine Drohne auf dem Vorfeld.
- **Bestellung beim Nexus** gegen Credits, mit Lieferzeit je Typ. Der Konsul kann den Preis mit AP drücken, sicher und umso stärker, je höher sein Rang ist.
- **Auf Nexus-Kredit** ab Stufe 2 der Kommandozentrale: Das Fahrzeug kommt zum nächsten Sol, der Preis wird Nexus-Schuld, und das Vertrauen sinkt bis zum Ende des Runs etwas.
- **Dax** beschafft in seltenen Fällen eine Drohne ohne Credits (§12).

Ein Fahrzeug ohne freie Bucht wartet einige Sole auf Zuweisung und ist danach verloren.

---

## 8b. Missionen

Eine Mission ist ein ziviler Auftrag. Sie kostet beim Start AP und Proviant (Organika) nach der einfachen Entfernung, der Hilfsgütertransport zusätzlich Organika als Ladung. Dauer und Verschleiß zählen Hin- und Rückweg.

**Start mit einem Klick.** Jede Mission außer der Fundbergung zeigt zwei Knöpfe mit je einer Schwierigkeit und nennt Erfolgschance, Ertrag und Kosten. Beim Datensammelflug wählt der Spieler vorher die Kenntnis. Mehr Risiko bringt mehr Ertrag.

- Die Erfolgschance steigt mit dem Rang des Raumfahrers und mit Kenntnisstufen über der Voraussetzung. Sicher ist sie nie, und es zählt der Stand bei der Rückkehr.
- Ein Fehlschlag bringt nichts. Bei schweren Missionen leidet zusätzlich das Fahrzeug.
- Der Ertrag steigt mit der trainierten Stufe der Missionsfamilie (§4b), das Vertrauen aus Missionen nicht.

**Freigeschaltet** ist eine Mission sofort oder ab einer bestimmten Kenntnisstufe; die Fundbergung braucht einen gescannten Fund. Zum Start müssen Fahrzeug, AP, Organika und Zustand reichen. Gesperrte Missionen bleiben sichtbar und nennen ihren Grund. Alle lassen sich wiederholen. Jeder Fahrzeugtyp hat mindestens eine Mission ohne nötige Kenntnis, damit sich kein Fahrzeug als Fehlkauf anfühlt. Die gesperrten Missionen zeigen, wofür sich weitere Gebäude und Kenntnisse lohnen.

| Familie | Missionen |
|---|---|
| Erkundung | Erkundungsflug, Datensammelflug, Fernexpedition |
| Bergung | Fundbergung, Trümmerbergung |
| Versorgung | Versorgungsfahrt, Hilfsgütertransport |
| Handel und Kurier | Botenflug, Handelsfahrt |
| Schutz | Konvoi-Begleitung, Umkreis-Patrouille |

- **Erfahrung spart Proviant:** Verlangt eine Mission eine Kenntnis, senkt jede Stufe darüber den Bedarf bis zu einem Mindestwert.
- **Kartografie** macht lange Missionen etwas günstiger in AP.
- **Rückkehr:** Ein Fahrzeug startet nur, wenn es den Weg nach Prognose übersteht. Fahrzeuge gehen auf Missionen nie verloren, weil ein solcher Verlust die Kolonie in eine Abwärtsspirale ziehen könnte.
- **Rückruf** ist jederzeit möglich. Er spart Verschleiß, bringt aber keinen Ertrag und keine Kosten zurück. Mit einem Teilertrag würde sich das Abbrechen auf halbem Weg lohnen.
- **Die Fundbergung** ist ein Sonderfall: Sie gelingt immer und bringt genau seine Ladung (§4a).

Eine Wartezeit zwischen Missionen gibt es nicht. Gebremst werden sie durch AP, Proviant und Verschleiß, auch bei der Drohne. Ist eine Mission zu ergiebig, sinkt ihr Ertrag. Der Erkundungsflug darf das Erkunden von Hand nicht überflüssig machen.

Missionen sind neben Import und Cantina die dritte Quelle für Werkstoffe. Der Import soll der schnelle Weg bleiben, die Mission der günstige.

---

## 9. Begegnungen und Gefahren

Gefahren sind örtliche Zwischenfälle: Wetter, Geologie, Krankheit. Es zählt, wie gut die Kolonie vorbereitet ist. In Phase 1 sind sie anfangs selten und werden häufiger. Nach einem Ereignis ist eine Weile Ruhe; eine Sturmwarnung zählt dabei nicht.

### Sturm

Ein Sturm kündigt sich als **Sturmfront** einige Sole vorher an und trifft dann alle Gebäude außer dem Harvester. Der Harvester bleibt verschont, weil ihn die Instabilität treffen kann. In einer großen Kolonie kommen Stürme nicht häufiger, weil dort ohnehin mehr Gebäude Schaden nehmen. Bis dahin kann der Spieler reparieren und einzelne Gebäude gegen AP **sichern**, je Sol nur eine begrenzte Zahl.

Für jedes Gebäude entscheiden Zustand und Sicherung gemeinsam. Es zählt der Zustand, den der Spieler beim Beenden des Sols gesehen hat; der Verschleiß dieses Sols kommt erst danach dazu. Ein gut gepflegtes Gebäude geht deshalb durch einen Sturm nie kaputt.

| Ausgang | Bedingung | Folge |
|---|---|---|
| abgewehrt | gut gepflegt und gesichert | kein Schaden |
| beschädigt | mittlerer Zustand und gesichert, oder gut gepflegt und ungesichert | verliert einen großen Teil seines Zustands; bleibt nichts übrig, auch eine Stufe |
| kritisch | schlechter Zustand, oder mittlerer Zustand und ungesichert | verliert eine Stufe und steht mit vollem Zustand auf der niedrigeren; auf Stufe 1 geht es kaputt (§7) |

Das Vertrauen reagiert einmal auf den ganzen Sturm, nach dem schlechtesten Ausgang. Sonst würde eine große Kolonie für dasselbe Ereignis mehrfach bestraft. Verteidigung senkt die Wahrscheinlichkeit von Stürmen, die Leitstelle den Schaden an beschädigten Gebäuden. Die Höhe des Schadens läuft auf Probe (ROADMAP).

### Geologische Instabilität

Trifft nur den Harvester und legt ihn einige Sole still. Sie ist ein reines Umweltereignis und in jedem Sol gleich wahrscheinlich; der Spieler kann das Risiko nicht beeinflussen. Er kann nur reagieren: Ein Umzug des Harvesters beendet einen laufenden Stillstand. Das Vertrauen bleibt unberührt.

### Krankheitswelle

Kann jede Kolonie treffen, eine gut geführte aber selten. Mehrere Sole Hunger in Folge oder sehr niedriges Vertrauen erhöhen die Gefahr deutlich. Einige Sole lang stehen weniger AP zur Verfügung, dazu sinkt das Vertrauen einmalig. Krankenstation und Gesundheit senken die Gefahr gemeinsam bis zu einer Grenze.

Instabilität und Krankheit kommen ohne Vorwarnung. Das Protokoll nennt den Ausgang, der Sol-Bericht auch die Ursache; der Sturm steht in beiden als eine Zusammenfassung.

---

## 10. Kenntnisse

Kenntnisse sind praktisches Kolonialwissen in fünf Stufen. Der Spieler erforscht sie im **Techtree** mit AP, auch ohne Labor. Alle sieben sind in jedem Run verfügbar und bleiben bis zum Ende erhalten.

**Das Gebäude schaltet seine Kenntnis frei, die Kenntnis verstärkt ihr Gebäude.** Das Labor ist keine Voraussetzung.

| Kenntnis | braucht | wirkt auf |
|---|---|---|
| **Bautechnik** | Kommandozentrale | billigere Ausbauten: Kommandozentrale, Kolonialdenkmal und alle Gebäude ab der zweiten Stufe |
| **Geologie** | Harvester | mehr Regolith |
| **Agronomie** | Agrardom | mehr Organika, Vertrauen |
| **Kartografie** | Hangar | günstigere lange Missionen, kostenlose erste Erkundung je Sol |
| **Handel** | Cantina | bessere Preise, mehr Angebote, bessere Chancen beim Verhandeln |
| **Gesundheit** | Krankenstation | weniger Krankheit, Vertrauen |
| **Verteidigung** | Leitstelle | weniger Stürme, Vertrauen |

- Bautechnik, Kartografie, Handel und Verteidigung öffnen außerdem Missionen (§8b).
- **Offen:** Verteidigung verstärkt die Leitstelle selbst bisher nicht und weicht damit vom Leitsatz ab (ROADMAP T61).
- Effekte wirken automatisch, sobald die Stufe erreicht ist.
- Jede Stufe kostet mehr als die vorige. Der Spieler wählt zwischen vielen niedrigen und wenigen hohen.
- Je Kenntnis und Sol gibt es einen AP-Deckel, den der Analytiker anhebt (§13.2).
- Die beiden höchsten Stufen brauchen eine Kommandozentrale gleicher Stufe.
- Wird das Gebäude zurückgebaut, bleiben erreichte Stufen; weitere Forschung wartet.

### Was das Labor bringt

Tempo und Genauigkeit für alle sieben Kenntnisse: den Platz für den Analytiker, billigere Kenntnisstufen auf höheren Laborstufen und genaue Zahlen. Ohne Labor zeigt das Spiel den Fortschritt nur in Worten und die Wirkung der nächsten Stufe gar nicht. Erreichte Stufen und ihre Wirkung sind immer genau sichtbar.

**Offen:** Die Laborstufen 2 und 4 haben keine eigene Wirkung (ROADMAP T30).

### Stille Forschung

Tomas, einige Gäste (§12) und der Datensammelflug bringen AP für eine Kenntnis. Sie zählen nicht zum Vorrat und nicht zum Deckel. Reichen sie für eine Stufe, steigt die Kenntnis von selbst. Gesperrte Kenntnisse lassen sich nicht wählen. Was über eine Stufe hinausgeht, verfällt, wenn die nächste gesperrt ist.

---

## 11. Techtree

Eigene Datei: [`docs/gdd/techtree.md`](gdd/techtree.md).

---

## 12. Handel und Cantina

Handel ist freiwillig, aber lohnend: Er beschleunigt und verbilligt, was auch ohne ihn geht. Gehandelt wird in der **Cantina** mit Gästen und mit Corvan, dazu kommt der Nexus-Import der Uplink-Station (§4). Kenntnisse sind nicht handelbar.

### Wer in der Cantina sitzt

**Tomas**, der Barkeeper, ist immer da. Dazu kommt je Sol eine kleine, wechselnde Zahl weiterer Figuren. **Corvan** hat Vorrang, wenn er zu Besuch ist; die übrigen Plätze verteilt der Zufall unter allen, die etwas mitbringen. Wer nicht da ist, hat weder Angebot noch Gespräch, und im Lauf des Sols rückt niemand nach.

Jedes Gästeangebot, jede Begegnung und jedes Anliegen hat eine eigene Karte. Nur Corvans Waren stehen zusammen auf einer.

### Angebote der Gäste

Gäste tauschen Rohstoffe gegeneinander und kaufen gelegentlich Regolith gegen Credits. Ein Angebot anzunehmen kostet AP. Höhere Stufen der Cantina und die Kenntnis Handel lassen mehr Angebote gleichzeitig zu, eine höhere Cantina hält sie länger offen, und ab seinem zweiten Rang bringt der Konsul mehr Angebote. Wie viele Figuren an einem Sol dasitzen, ändert sich dadurch nicht.

### Corvan, der Reisende Händler

Corvan kommt nach einer Anlaufzeit in unregelmäßigem Rhythmus und bleibt einige Sole. Er handelt nur gegen Credits:

- **Alltagsgeschäft:** Er verkauft Rohstoffe in Mengen, die sich die Kolonie leisten kann, und kauft Organika zum Festpreis, solange genug Vorrat für die Kolonisten bleibt. Bei einem Konsul vom höchsten Rang bringt er häufiger Werkstoffe mit.
- **Sonderwaren**, bei jedem Besuch eine Auswahl: ein AP-Paket für den laufenden Sol, das beim Forschen auch das Tageslimit einer Kenntnis überschreiten darf, Informationen, die alle verdeckten Felder aufdecken, und Einmal-Hilfen für Zustand oder Vertrauen.

Der Konsul beeinflusst nicht, wie oft Corvan kommt, denn das wäre ein passives Einkommen. Er sagt aber den nächsten Besuch voraus, mit höherem Rang früher; der höchste nennt auch die Art der Sonderwaren.

### Handelsvorteil

Alle dauerhaften Vorteile eines Kanals ergeben **einen sichtbaren Prozentwert**. Quellen sind der Rang des Konsuls (nur bei Gästen und Corvans Alltagsware), der Handelsposten und die Kenntnis Handel. Sie werden addiert, nie multipliziert.

- **Beim Warenhandel** gibt es entsprechend mehr Ware, der Einsatz bleibt gleich.
- **Bei Sonderwaren und Nexus-Import** sinkt der Preis.
- **Verkäufe gegen Credits** sind Festpreis. Sonst entstünde ein Kreislauf aus Kaufen und Zurückverkaufen.

Das Angebot zeigt Grundwert, jede wirkende Quelle und das Ergebnis.

### Verhandeln

Mit einem verfügbaren Konsul kann der Spieler ein Warenangebot verhandeln, statt es sofort anzunehmen. Das kostet gleich viele AP; entschieden wird allein zwischen sicher und riskant.

- **Gelingt es,** wird das Angebot besser, und das Annehmen kostet keine AP mehr.
- **Misslingt es,** ist das Angebot weg. Die eigenen Rohstoffe bleiben, das Vertrauen leidet nicht.
- Die Chance steigt mit dem Rang des Konsuls und der Kenntnis Handel und steht vorher da.

Verhandeln soll je nach Lage mal besser und mal schlechter sein als Annehmen. Wer schon viel Handelsvorteil hat oder die Ware dringend braucht, nimmt lieber sicher an. Beim Fahrzeugkauf ist der Nachlass des Konsuls dagegen garantiert (§8).

### Begegnungen

Neben dem Handel gibt es vier Arten von Begegnungen. Von Credits-Begegnungen, Anliegen und Informationen ist je höchstens eine offen; ein laufender Kontrakt blockiert neue Credits-Begegnungen. Am selben Sol kommt höchstens eine Credits-Begegnung oder ein Anliegen neu hinzu.

**Credits-Begegnungen** sind die Antwort der Cantina auf den Credits-Bedarf. Sie hängen an der Stufe der Cantina, nicht am Rang des Konsuls, damit kein garantiertes Einkommen entsteht:

- **Wette** mit Zara: Einsatz gegen Auszahlung, bei Pech ist er verloren.
- **Ankauf** durch Voss: Überschuss gegen eine einmalige Zahlung.
- **Kurzzeit-Kontrakt:** einige Sole lang Credits, ohne feste Figur.

**Anliegen:** Eine Figur bittet um Hilfe. Helfen kostet AP und kann bei einigen misslingen. Die Fremde verlangt dazu Werkstoffe als Einsatz. Sorels Anliegen hebt oder senkt das Vertrauen. Die Belohnungen sind breit gestreut: Rohstoffe, Credits, Vertrauen, AP für eine Kenntnis, ein Baugutschein oder ein Fahrzeug.

**Informationen** von Deva und Lenn können zusätzlich kommen. Deva mildert die nächste Instabilität oder Krankheitswelle (nicht den Sturm) oder hilft bei Geologie oder Gesundheit, Lenn schenkt eine Erkundung oder hilft bei Kartografie. Jeder dieser Vorteile kommt höchstens einmal je Run; danach bleiben Gespräche. „Nachfragen“ kostet nichts, und was dabei herauskommt, weiß der Spieler vorher nicht. Danach steht die Wirkung in einem klaren Satz da, auch wenn es keine gab. Jedes dieser Gespräche zählt für den Codex.

**Erzählungen:** Sorel, Aldra oder die Fremde sitzen manchmal nur da und erzählen, wenn man nachfragt. Das kostet nichts. Wer noch kein Gespräch mit ihnen geführt hat, bekommt nur die Geschichte, und das Spiel sagt es vorher. Danach kann eine Hilfe dabei sein, von jeder Figur einmal je Run: Sorel schickt Kolonisten, die vor einem Sturm Gebäude ohne AP sichern. Mit Aldras Hilfe kosten die nächsten Reparaturen an Gebäuden keine AP, nur Regolith. Die Fremde sorgt dafür, dass der nächste Missionsflug sicher gelingt, aber nur, wenn die Kolonie ein Fahrzeug hat. Fundbergungen verbrauchen diese Zusage nicht, ein abgebrochener Flug schon.

**Neue Gäste:** Sitzt jemand in der Cantina, den der Spieler noch nicht kennt, meldet das Spiel es zu Beginn des Sols. Die Zahl am Menüpunkt bleibt, bis er mit ihnen zu tun hatte.

**Vertraute Figuren** kommen öfter: Ist die Beziehung eng genug, schaut an manchen Solen eine von ihnen auch ohne Anlass vorbei. Sie hat einen eigenen Platz und verdrängt keinen Gast mit einem Angebot. Es bleibt bei Gespräch und Beziehung.

**AP kosten** Handel, Credits-Begegnungen und Anliegen. Corvans Sonderwaren und die Informationen kosten keine.

**Leitplanke:** Keine Figur wird zur planbaren Quelle eines Rohstoffs. Orin hat noch keine eigene Mechanik.

### Tomas' Rat

Der Spieler wählt eine Kenntnis, und Tomas gibt AP dafür: stille Forschung ohne Kosten und außerhalb des Deckels (§10). Je enger die Beziehung zu ihm, desto öfter gibt er Rat, aber nie mehr auf einmal. Vor der ersten Beziehungsstufe gibt er keinen. Ein Zeichen am Tresen zeigt, dass heute ein Rat offen ist.

### Texte der Figuren

Tauschgäste, Erzählungen und Anliegen haben mehrere Fassungen, die sich abwechseln; bei den übrigen Figuren fehlen sie noch (ROADMAP T70). Bei Tauschgästen, Erzählungen und einigen Anliegen öffnen der erste beendete und der erste gewonnene Run weitere, die als freigespielt gekennzeichnet sind. Sie erzählen nur und bringen keinen Vorteil. Weil jeder Run eine neue Kolonie ist, kennt die Figur den Spieler nicht wieder.

---

## 13. Berater und Aktionspunkte

### 13.1 Ein gemeinsamer AP-Vorrat

Aktionspunkte sind die Handlungswährung. Es gibt **einen** Vorrat für alles, er erneuert sich jeden Sol, und Reste verfallen. Er setzt sich als sichtbare Summe zusammen aus:

> Grundwert + Beitrag jedes verfügbaren Beraters + Vertrauen (§14) − Krankheitswelle (§9)

Corvans AP-Paket erhöht den Vorrat einmalig (§12).

Jeder AP für ein Gebäude fehlt bei Forschung, Mission oder Handel. Getrennte Vorräte je Bereich hätten nichts zum Abwägen gelassen. Einen reservierten Mindestanteil gibt es nicht: Eine Fehlentscheidung wirkt höchstens einen Sol.

AP-Werte sind kleine ganze Zahlen, damit jeder einzelne zählt. Wäre ein Effekt kleiner als ein AP, wirkt er über Häufigkeit oder Deckel, nie über Rundung.

### 13.2 Handlungen, Projekte und Deckel

- **Handlungen** wirken sofort oder nach fester Laufzeit: erkunden, scannen, bergen, Missionen starten, handeln, reparieren, vor dem Sturm sichern, den Harvester umsetzen.
- **Projekte** sammeln AP über mehrere Sole: Gebäude, Kenntnisse, Missionsfamilien und Beziehungen (§4b). Der Spieler darf beliebig viele gleichzeitig verfolgen.

**AP-Deckel:** Jedes Gebäude, jede Kenntnis und jede Missionsfamilie nimmt je Sol nur wenige AP auf. Ein Ausbau dauert dadurch meist mehrere Sole; mit einem beförderten Berater werden kleine Projekte auch in einem Sol fertig. Der Deckel gibt Phase 1 ihr Tempo, ohne den Rohstoffnachschub anzutasten, und wächst nicht mit der Stufe. Der passende Berater hebt ihn an. Reparaturen, der AP beim Platzieren und geschenkte AP für Kenntnisse zählen nicht dagegen, AP aus Corvans Paket schon.

**Handlungen sind durch ihr Angebot begrenzt, Projekte durch AP.** Es gibt je Sol nur begrenzt viele Gäste, Funde und freie Fahrzeuge. Was übrig bleibt, fließt in den Aufbau.

**Der Umschlag am Ende ist gewollt.** In den letzten Solen lohnt sich kein langes Projekt mehr, und der Spieler wechselt vom Aufbauen zum Ausführen.

### 13.3 Boni auf AP

1. Rabatte sind feste AP-Beträge und werden addiert. Prozente gibt es bei AP nicht.
2. Dauerhafte Rabatte gelten nur für große Projekte (Kommandozentrale, Kolonialdenkmal, Kenntnisse) und lange Missionen. Bei Projekten machen sie höchstens etwa ein Drittel aus, bei Missionen bis zur Hälfte.
3. Kleine Kosten bekommen Tempo oder Häufigkeit, zum Beispiel einen höheren Deckel oder einen kostenlosen Scan je Sol.
4. Kein Rabatt macht etwas ganz kostenlos. Null AP gibt es nur, wo „kostenlos“ dransteht.
5. Baugutscheine aus der Cantina gelten einmal und auch für kleine Ausbauten. Es wirkt immer nur der größte.

| Quelle | Wirkung |
|---|---|
| Rang des Beraters | mehr AP im Vorrat, höherer Deckel in seinem Fach |
| Bautechnik | billigere Kommandozentrale, billigeres Kolonialdenkmal, billigere Ausbauten ab der zweiten Stufe |
| Analytik-Labor | billigere Kenntnisstufen |
| Kartografie | billigere lange Missionen, kostenlose erste Erkundung |
| Uplink-Station | kostenloser erster Tiefenscan |

### 13.4 Kommandozentrale als Übersicht

Mehrsolige Projekte machen nur Spaß, wenn sie planbar sind. Die Kommandozentrale zeigt deshalb drei Karten. **Lage** nennt die verbleibenden Sole, die Aufgaben und die Bilanz des letzten Sols. Warnungen zu Versorgung, Sturmfront und stark beschädigten Gebäuden erscheinen dort nur, wenn sie ein Thema sind, und führen zur Abhilfe. **Kolonisten** zeigt den Heimatkanal, was gerade auf das Vertrauen wirkt, und die Zulage. **Nexus** bündelt Lieferauftrag, Raten, Schulden und Einkauf.

Hinweise auf übrige AP nennen nur Verwendungen, die gerade möglich sind.

Der Spieler soll außerdem sehen, wie viele seiner AP die Reparatur bindet und ob sich ein Projekt bis zum Ende des Runs noch lohnt. Sonst verliert er langsam, ohne es zu merken. **Noch nicht umgesetzt** (ROADMAP A1).

### 13.5 Wirtschaftliches Gerüst

- **Regolith ist nie bequem und nie tödlich.** Ein wachsender Haufen nimmt die Spannung, ein leeres Lager soll die Kolonie nicht beenden.
- **Harvester und Agrardom tragen das Überleben, der Pfad trägt das Wachstum.**
- **Breite kostet vor allem Regolith, Tiefe vor allem AP.** Ein neues Gebäude ist eine Entscheidung, eine weitere Stufe ein Schritt.
- **Instandhaltung ist eine wachsende Last, keine Krise.** Vergessen kostet eine Stufe, nicht den Run. Reparaturen kosten Regolith, damit der Rohstoff bis zum Ende des Runs gebraucht wird. Robuste Gebäude verzeihen lange, die Religiöse Stätte ist am pflegebedürftigsten.
- **Die drei Pfadgebäude kosten gleich viel** Regolith und Kolonisten. Unterscheiden sollen sie sich im Spiel.
- **Der Spieler kann im Kopf rechnen.**

Ein erfolgreicher Run hat am Ende die Mehrheit der Gebäudetypen, mittlere Stufen und einige Kenntnisse. Dass vieles offenbleibt, ist Absicht.

### 13.6 Berater

Berater sind einzelne Personen. Sie verlassen die Kolonie nicht, binden keine Kolonisten und kosten Credits: einmalig bei der Einstellung und als Unterhalt je Sol. Jeder Berater ist damit auch ein Risiko: Er bringt die Kolonie schneller voran, sein Unterhalt kann sie aber in die Schulden treiben. Der Spieler soll das rechtzeitig sehen.

| Berater | hebt an |
|---|---|
| **Baumeister** | Deckel je Gebäude |
| **Analytiker** | Deckel je Kenntnis |
| **Raumfahrer** | Deckel beim Missionstraining, Erfolgschance von Missionen |
| **Konsul** | Handelsvorteil, Verhandeln, mehr Gästeangebote, Fahrzeugpreise, Vorhersage von Corvans Besuch |

**Plätze:** Es gibt höchstens vier, je Stufe der Kommandozentrale einen. Der erste gehört dem Baumeister. Die anderen öffnen mit den Pfadgebäuden, in der Reihenfolge, in der sie platziert wurden. Jeder Berater braucht sein Gebäude: der Analytiker das Labor, der Raumfahrer den Hangar, der Konsul die Cantina.

**Ränge:** Es gibt drei. Der Rang ist zugleich die Zahl der AP, die ein Berater beiträgt, und die Zahl, um die er den Deckel in seinem Fach hebt. So versteht der Spieler jede Beförderung ohne Tabelle. Beim Konsul steigen statt eines Deckels die Handelswerte. Mit genug Dienstzeit wird die Beförderung möglich. Der Spieler löst sie selbst aus und kann warten, denn sie kostet einmalig Credits und erhöht den Unterhalt.

**Entlassen** ist endgültig und geht nicht, solange ein Berater gesperrt ist. Eine Neueinstellung beginnt auf dem untersten Rang, frühestens im nächsten Sol.

**Gesperrt** ist ein Berater nur nach einer Nexus-Sanktion (§15). Er bringt dann nichts, kostet weiter Unterhalt und sammelt keine Dienstzeit.

### 13.7 Herleitung der Regolith-Werte

Die Regeln stehen in §13.5, die Werte in der Config. Kommentare im Code, die auf §13.7 verweisen, meinen die frühere Herleitung im [Archiv](gdd/archiv-gdd-bis-2026-12-29.md). Sie gilt nicht mehr und taugt nicht als Sollwert.

---

## 14. Vertrauen

Vertrauen zeigt, wie die Kolonisten zur Führung stehen. Es belohnt eine ausgewogene, versorgte Kolonie und wirkt auf die AP. An ihm hängen außerdem eine Niederlage (§18), die Krankheitsgefahr (§9), eine Aufgabe (§15) und die Punktzahl. Produktion und Wohnraum beeinflusst es nicht.

Vertrauen ist eine leise Rückmeldung auf die Führung und kein Vorrat, den man anspart. Es senkt nie die Produktion, weil Hunger sich sonst selbst verstärken würde.

### Stufen

| Stufe | AP je Sol |
|---|---|
| Euphorisch | großer Zuschlag |
| Zufrieden | kleiner Zuschlag |
| Stabil | – |
| Unruhig | kleiner Abzug |
| Aufruhr | großer Abzug |

Der Spieler sieht Stufe und AP-Wirkung. Den genauen Stand und die Aufschlüsselung zeigt erst das Labor; ohne Labor nennt das Spiel nur, welche Quellen gerade wirken. Was eine Zulage oder ein Gebäude bringt, steht immer dabei. Eine Vorschau zeigt, ob sich die Stufe beim nächsten Sol ändert.

### Berechnung

Vertrauen wird jeden Sol neu addiert. Ansparen lässt es sich nicht, nur Entscheidungen für oder gegen den Nexus bleiben stehen:

> Grundwert + Gebäude + Kenntnisse + Ereignisse + Heimatkanal − Hunger − Heimweh ± Entscheidungen für oder gegen den Nexus

- **Gebäude**, je Stufe: Krankenstation, Religiöse Stätte, Kolonialdenkmal, Cantina, Leitstelle.
- **Kenntnisse**, je Stufe: Gesundheit, Agronomie, Verteidigung.
- **Ereignisse** wirken einen Sol, nur Corvans Vertrauensware klingt über mehrere Sole aus. Dazu gehören fertige Stufen, Ausgänge von Gefahren, einzelne Missionen, Sorels Anliegen, satte Kolonisten und Zulagen. Zulagen und fertige Stufen zählen ab dem nächsten Sol. Mehrere gleiche am selben Sol zählen einmal. Die Leitstelle schwächt schlechte Ereignisse ab.
- **Hunger** zieht ab, solange er anhält, und mit jedem hungrigen Sol in Folge mehr. Der Anteil der Unversorgten setzt die Obergrenze (§6).

- **Heimweh** wächst langsam mit der Dauer der Mission und geht nicht von selbst zurück. Je länger der Run dauert, desto mehr muss der Direktor für die Kolonisten tun, nur um die Stimmung zu halten.
- **Entscheidungen für oder gegen den Nexus** merken sich die Kolonisten bis zum Ende des Runs. Dazu gehören die Antworten auf Anfragen des Nexus (§15, eine Absage bringt Vertrauen) und jedes Fahrzeug auf Kredit: Es bindet die Kolonie enger an den Nexus, und die Leute, die es abarbeiten, hat niemand gefragt. Die Leitstelle mildert das nicht.

Hunger allein beendet einen Run deshalb nie über Nacht: Der Spieler sieht das Vertrauen über mehrere Sole fallen, und der Nexus warnt vorher. Hungern fast alle über mehrere Sole, endet der Run trotzdem. Fehlt nur wenigen etwas, bleibt es bei einem kleinen Abzug.

### Kolonisten-Zulage

Der Direktor kann Credits an die Kolonisten ausschütten: klein, mittel oder groß, einmal je Sol. Das hebt das Vertrauen kurz, etwa vor einem kritischen Sol. Die Zulage muss auch bei wenig AP ein Ausweg bleiben. Größere Zulagen bringen je Credit weniger, damit sie keine Dauerlösung werden.

### Heimatkanal

Leitungen über diese Entfernung sind knapp. Der Nexus benutzt die Uplink-Station als Relais und zahlt dafür. Der Direktor kann die Leitung für einige Sole den Kolonisten geben, damit sie mit ihren Familien sprechen. Ihr Vertrauen steigt, dafür entfällt so lange die Relaisvergütung. Beides wächst mit der Stufe der Station. Danach klingt die Wirkung über mehrere Sole ab, und der Nexus braucht die Leitung eine Weile selbst.

Der Kanal ist eine Überbrückung. Er hilft gegen Heimweh, beseitigt es aber nicht. Gebäude und Kenntnisse heben das Vertrauen dauerhaft und bleiben die Grundlage. Importe, Lieferungen und Raten laufen während der Gespräche weiter.

---

## 15. Run-Struktur

### Die Rolle des Spielers

Der Spieler ist **Direktor** einer Siedlung; so nennen ihn die Kolonisten. In den Akten des Nexus heißt er **Konzessionär**, denn er trägt vertraglich das Risiko. Der **Nexus** ist ein Entwicklungskonsortium. Er vergibt Konzessionen auf Zeit, streckt Kapital vor und verlangt am Ende Rechenschaft. In der Konzession steht nicht, wie rau der Ort ist, was die Kolonisten wirklich brauchen und wie wenig der Nexus hilft, wenn es brennt.

**Was der Nexus verschweigt.** Im ersten Funkspruch heißt es, das Gebiet werde erstmals vergeben. Tatsächlich gab es dort schon eine Konzession. Sie ist gescheitert, der Nexus hat ihren Registereintrag gelöscht und das Gebiet mit einem neuen Darlehen wieder ausgeschrieben. Er weiß das und sagt es nicht. Böse Absicht ist es nicht: Nach seinen Regeln gibt es ohne Eintrag keine Vorgänger, und weiter kümmert es ihn nicht. Von den Vorgängern stammen die Wracks und der Regolith darin. Das Spiel spricht das **nie** aus, weder in einem Funkspruch noch durch eine Figur oder im Codex. Es zeigt Spuren: aufgeschnittene Luken, eine Nummer ohne Eintrag, alte Bohrlöcher. Scheitert der Spieler am Nexus, liest er am Ende, dass auch sein Eintrag gelöscht wird. Den Schluss zieht er selbst. Jeder Run spielt in einem anderen Gebiet, deshalb findet er nie die eigene alte Kolonie. Viel älter als die Vorgänger sind die Nouronen. Sie kommen im Spiel noch nicht vor (`docs/narrative/lore_foundation.md`).

**Kolonisten oder Nexus.** Der Direktor steht zwischen zwei Loyalitäten: den Kolonisten (Vertrauen) und dem Nexus (Schulden). Wer zu sehr für den Nexus optimiert, verliert das Vertrauen der Siedler. Wer den Nexus ignoriert, wird zurückgerufen. Das ist kein Widerspruch, das ist der Job.

Dieser Zwiespalt gehört zum Kern des Spiels: Der Spieler soll ihn über den ganzen Run in seinen Entscheidungen spüren. Heute verlangen das drei Entscheidungen: Ein Fahrzeug auf Nexus-Kredit kostet Vertrauen bis zum Ende des Runs, der Heimatkanal kostet die Relaisvergütung des Nexus, und der Nexus stellt Anfragen. Der Ausbau steht als T71 in der ROADMAP.

**Anfragen des Nexus.** Einige Male im Run verlangt der Nexus etwas, das die Kolonisten trifft: eine Nachtschicht am Relais, das Umladen fremder Frachter oder ihre Gesundheitsakten. Der Direktor hat wenige Sole Zeit für die Antwort und sieht vorher, was beide Antworten bedeuten.

- **Zusagen** kostet Vertrauen bis zum Ende des Runs. Der Nexus erweist dafür einen Gefallen: eine Zeit lang doppelte Relaisvergütung, schnelle Lieferungen oder ein Abwurf direkt über dem Koloniezentrum.
- **Absagen** bringt etwas Vertrauen bis zum Ende des Runs. Der Nexus lässt es den Direktor eine Zeit lang spüren: Er sperrt die Leitung samt Heimatkanal, liefert langsamer und gibt keinen Kredit, oder er erhöht seine Preise.
- **Schweigen** zählt als Absage, aber die Kolonisten danken es nicht.

Gefallen und Nachteil gehören immer zum selben Thema. Nach der Leitung fragt der Nexus nur, wenn die Uplink-Station arbeitet und die Kolonisten die Leitung gerade nicht haben, weil sonst beide Antworten folgenlos wären. Bis zur Antwort bleibt der Heimatkanal zu. Würde eine Zusage den Run beenden, warnt die Karte davor.

Schulden und Vertrauen beeinflussen sich nie automatisch, denn der Zwiespalt soll aus Entscheidungen des Spielers entstehen. Der Nexus beobachtet still und greift nur selten ein. Jeder Eingriff ist einmalig oder befristet.

Das Startkapital ist ein **Darlehen**: Die Kolonie beginnt mit Credits und einer gleich hohen Nexus-Schuld. Das ist bewusste Härte: Die Schuld soll ab dem ersten Sol Druck machen.

### Startzustand

Eine kleine Gruppe Kolonisten ist schon vor dem Direktor da und hat den Anfang gemacht. Deshalb stehen Kommandozentrale, Harvester und ein Wohnhabitat bereits, alle leicht abgenutzt. Dazu kommen Credits, Regolith und ein kleiner Vorrat an Organika. Der Harvester fördert erst, wenn er auf ein Vorkommen umgezogen ist.

### Phase 1: Grundaufbau

Phase 1 endet beim Sol-Wechsel, sobald beides erfüllt ist:

1. Die Kommandozentrale steht auf Stufe 2. Harvester, Agrardom, Wohnhabitat, Uplink-Station und das erste Pfadgebäude sind gebaut.
2. Zwei Berater sind angestellt.

Das gelingt in der Regel zwischen Sol 8 und 12. An Sol 20 läuft die Frist ab. Das Tempo bestimmt vor allem der AP-Deckel. Ein Erfolgsbildschirm markiert den Übergang. Am Ende von Phase 1 soll genug Regolith für ein oder zwei zusätzliche Gebäude oder Stufen übrig sein, damit es mehr als eine gute Reihenfolge gibt. Stufe 3 der Kommandozentrale gehört bewusst in Phase 2.

### Phase 2: Aufgaben

Der Spieler bekommt drei Aufgaben. **Zwei davon zu erfüllen heißt Sieg.** So bleibt eine Wahl, und eine unpassende Aufgabe beendet den Run nicht.

**Ziehung:** eine Aufgabe passt zur eigenen Eröffnung, zwei sind allgemein. Mindestens eine ist mittelfristig und mindestens eine langfristig, höchstens eine gehört zur Wirtschaft. Als Eröffnung zählt unter den fertigen Pfadgebäuden das zuerst platzierte.

**Aufdecken:** Eine Aufgabe ist sofort sichtbar. Die anderen folgen nach festen Zeiten oder früher, sobald der Spieler bei ihnen Fortschritt macht. „Nexus auszahlen“ und der Lieferauftrag sind immer sofort sichtbar. Weil Gebäude immer schon stehen, gilt das auch für die Ingenieursleistung. Verdeckter Fortschritt zählt, ebenso alles, was in Phase 1 geschafft wurde. Eine erfüllte Aufgabe bleibt erfüllt.

| Aufgabe | Horizont | Eröffnung | verlangt |
|---|---|---|---|
| Handelspartner | mittel | Cantina | Sonderwaren bei Corvan kaufen; Rohstoffgeschäfte zählen nicht |
| Expeditionen | mittel | Hangar | gelungene schwere Missionen |
| Forschungsvorsprung | mittel | Labor | Summe aller Kenntnisstufen |
| Nexus auszahlen | mittel | – | Raten mit Mindestabstand aus den Credits |
| Nexus-Lieferauftrag | mittel | – | mehrere Lieferungen aus allen drei Rohstoffen, mit Mindestabstand |
| Ingenieursleistung | lang | – | Summe aller Ausbaustufen |
| Selbstversorgung | lang | – | eine größere Kolonie ernährt sich mehrere Sole in Folge aus eigener Ernte |
| Kolonieblüte | lang | – | mehrere Sole in Folge mindestens „Zufrieden“ |
| Fächervielfalt | lang | Labor | Kenntnisstufen außer Geologie und Agronomie |
| Einsatzbreite | lang | Hangar | verschiedene gelungene Missionsarten |
| Stammrunde | lang | Cantina | enge Beziehungen zu mehreren Figuren |

**Mittelfristige** Aufgaben messen eine Tätigkeit, **langfristige** den Reifegrad der Kolonie.

**Kalibrierregel:** Alle Aufgaben sollen gleich schwer sein. Wer gezielt auf eine hinspielt, schafft sie zwischen Sol 70 und 85. Ohne Absicht erreicht man sie frühestens um Sol 90 oder gar nicht. Einen frühesten Sol gibt es nicht. Eine Aufgabe misst, worauf der Spieler bewusst hinarbeitet. Horten, Routine und das bloße Bezahlen von Beratern taugen nicht als Ziel.

### Schwierigkeit

Nouron ist ein Roguelite. Ohne Erfahrung gelingt fast kein Run, der erste Erfolg kommt frühestens im dritten. Im dritten oder vierten Run soll etwa ein Drittel gelingen, bei gezieltem, erfahrenem Spiel die große Mehrheit.

### Kontrollpunkte des Nexus

Der Nexus prüft in Phase 2 dreimal, ob die Kolonie vorankommt. Gezählt wird ab Beginn der Phase 2, geprüft wird genau an diesem Sol. Es zählt der Fortschritt, weil auch gezieltes Spiel die erste Aufgabe erst spät erfüllt. Jede Anforderung muss eine andere Aufgabe erfüllen.

| Sol der Phase 2 | verlangt | sonst |
|---|---|---|
| 30 | eine Aufgabe zur Hälfte | Warnung |
| 50 | eine zu drei Vierteln, eine zweite zur Hälfte | zweite Warnung |
| 65 | eine erfüllt, eine zweite zu drei Vierteln | Sanktion |

Bei Aufgaben über mehrere Sole zählt die beste Serie im Run.

**Sanktion:** Der Spieler wählt im Nexus-Funk zwischen einer Strafgebühr und einem Berater, der einige Sole fehlt. Fehlende Credits werden Schuld. Antwortet er nicht, zieht der Nexus selbst einen Berater für länger ab. Ist kein Berater verfügbar, wird die Gebühr fällig. Die letzte Prüfung kündigt der Nexus immer an, die zweite nur nach einer verfehlten ersten.

Der Nexus meldet sich nur über den **Nexus-Funk**.

### Nexus-Schuld

Die Schuld beginnt mit dem Startdarlehen und wächst durch unbezahlten Unterhalt, Fahrzeuge auf Kredit und nicht gedeckte Strafen. Zinsen gibt es nicht. Senken lässt sie sich nur über die Aufgabe **Nexus auszahlen**: Rückstände kommen dabei auf die nächste Rate. Die ersten Raten tilgen das Darlehen, die übrigen sind die Gewinnbeteiligung des Nexus. Über der Grenze ist der Run verloren (§18).

### Punktzahl

Punkte zählen für erfüllte Aufgaben, frühen Abschluss, übrige Credits und Vertrauen. Ein verlorener Run ergibt null Punkte. Eine neue Wertung, die auch nicht abgeschlossene Runs berücksichtigt, ist geplant (ROADMAP T57).

### Die Runs-Seite

Hier startet der Spieler einen Run oder setzt ihn fort, sieht vergangene Runs und kann eine Kurzerklärung mit sechs Karten öffnen. Ein neuer Run beginnt ohne Zwischenschritt mit einem Zitat und dem Bildschirm zu Sol 1. Seinen Namen vergibt der Nexus.

---

## 16. Onboarding

Eigene Datei: [`docs/gdd/onboarding.md`](gdd/onboarding.md).

---

## 17. Schrittweises Aufdecken

Das Spiel zeigt nicht alles auf einmal:

- Aufgaben werden in Phase 2 nacheinander sichtbar (§15).
- Zahlen zu Vertrauen und Forschungsfortschritt brauchen das Labor (§10, §14).
- Pfadgebäude und Beraterplätze öffnen mit der Kommandozentrale (§4b, §13.6).
- Figuren erzählen im Codex mehr, je öfter man mit ihnen zu tun hat (§19).

Gesperrtes bleibt sichtbar und nennt seinen Grund. Weitergehende Ideen stehen im [Ideenpool](ideenpool.md).

---

## 18. Run-Ende

Das Ende soll niemanden überraschen: Jede Niederlage soll sich ankündigen.

### 18.1 Sieg

Der Run ist gewonnen, sobald zwei Aufgaben erfüllt sind, und endet am selben Sol. **Ein Sieg zählt vor jeder Niederlage im selben Sol.** Je früher er gelingt, desto mehr Punkte gibt es.

### 18.2 Niederlage

| Grund | tritt ein | Vorwarnung |
|---|---|---|
| **Vertrauenskollaps** | Vertrauen fällt tief in den Aufruhr | Vorschau auf die nächste Stufe und eine Nexus-Warnung beim Eintritt in den Aufruhr |
| **Schuldengrenze** | die Nexus-Schuld übersteigt das Limit | Schuldenbalken; Meldung des Nexus geplant |
| **Frist der Phase 1** | der Grundaufbau fehlt an Sol 20 | Nexus-Warnung einige Sole vorher |
| **Missionsende** | an Sol 100 sind keine zwei Aufgaben erfüllt | Countdown ab Sol 80 |

Geprüft wird beim Sol-Wechsel, ohne Nachfrist. Außerdem kann der Spieler einen Run abbrechen; er zählt dann als gescheitert.

**Jede Niederlage gehört einer Seite.** Beim Vertrauenskollaps setzen die Kolonisten den Direktor ab. Bei Schulden und versäumten Fristen entzieht oder beendet der Nexus die Konzession. Die Texte zum Run-Ende sollen beides auseinanderhalten.

**Noch nicht umgesetzt** (ROADMAP T71): Der Nexus meldet sich, bevor die Schuldengrenze erreicht ist. Ein Kauf auf Kredit zeigt schon heute vorher, ob er sie überschreitet.

### 18.3 Ergebnisseite

Sie nennt Ausgang, Grund, Punktzahl und den Stand der Aufgaben. Der Nexus klingt dabei kurz und sachlich: Er bewertet, er gratuliert und bedauert nicht.

### 18.4 Dauer

Ein Run dauert höchstens **100 Sole**.

| Verlauf | Sieg um |
|---|---|
| sehr guter Run mit Glück | Sol 70–85 |
| solider Run | Sol 85–95 |

Zwei Aufgaben konkurrieren um dieselben AP. Deshalb liegt der normale Sieg später, als es eine Aufgabe allein bräuchte. Ein holpriger Start soll knapp werden, aber nicht aussichtslos.

Passt das Tempo nicht, werden Zielwerte der Aufgaben oder Bedingungen der Phase 1 geändert, nicht die Länge des Runs.

---

## 19. Nexus-DB und Codex

- **Nexus-DB:** das Nachschlagewerk zu Begriffen, Gebäuden, Kenntnissen, Fahrzeugen und Beratern. Kosten und Wirkungen kommen direkt aus der Config, die Begriffe sind feste Texte. Sie zeigt nichts vom Stand des laufenden Runs. Der Nexus selbst ist die Organisation dahinter (§15).
- **Codex:** Hintergrundgeschichten der Cantina-Figuren. Einträge öffnen sich durch den Umgang mit der Figur: je nach Figur durch Handel, Begegnungen, Informationen oder ihr Anliegen, bei Tomas durch die Stufen der Cantina. Orins Einträge öffnen sich noch nicht (ROADMAP T70). Der Codex bleibt über alle Runs erhalten und bringt keinen Spielvorteil.

---

## Balance-Arbeit: was fest ist

Ein bestehender Zahlenwert ist kein Argument. Geht eine Rechnung nicht auf, werden zuerst die Werte infrage gestellt, statt einen Ausgleich darum herum zu bauen. Fest sind nur diese Entscheidungen des Owners:

- Ein Run dauert 100 Sole, mit dem Sieg-Korridor aus §18.4 und den Zielen für Phase 1 aus §15.
- Zwei von drei Aufgaben, die Ziehung und die Kalibrierregel aus §15, die Schwierigkeit als Roguelite.
- Ein gemeinsamer AP-Vorrat, vier Berater, kleine ganze AP-Werte und ein AP-Deckel je Ziel.
- Knappheitsordnung Regolith, Organika, Werkstoffe; alle drei bleiben im Spiel.
- Ein Harvester ohne Ausbaustufen. Die Kommandozentrale hat fünf Stufen.
- Drei gleichwertige Eröffnungen; die Pfadgebäude kosten gleich viel.

Ein Hebel soll nur das treffen, was im Playtest auffällt. Hängt ein Pfad zurück, wird sein eigener Vorteil gestärkt und nicht der gemeinsame Sockel verändert.

Vorgehen bei Messungen und Tabelle der Stellschrauben: Skill `nouron-balance-pass`.

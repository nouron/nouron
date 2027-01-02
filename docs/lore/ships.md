# Fahrzeuge — Visuelle Beschreibungen

**Interne Referenz für Grafik und UI.**
Stand: 2027-01-02

Dieser Katalog definiert die visuelle Richtung für die drei Fahrzeuge im Hangar.
Mechanikdaten und Supply-Kosten stehen im GDD §6 und in `docs/game-reference.md`.

---

## Terminologie-Entscheidung: Drohne, nicht Sonde

`lang/de/ships.php` verwendet aktuell "Drohne". Diese Entscheidung wird beibehalten.

**Begründung:** Im Nouron-Universum ist eine "Sonde" ein passiver Messkörper, der Daten sendet und sich nicht autonom bewegt — das Wort klingt nach Weltraum-Fernerkundung und passivem Empfangen. Eine "Drohne" hingegen ist ein aktiv gesteuertes unbemanntes Fahrzeug: es fliegt, erkundet, überwacht und kann verloren gehen. Das entspricht genau der Spielmechanik: die Drohne führt Navigation-Orders aus (erkunden, messen, beobachten), verbraucht kein Supply und benötigt keinen Hangar — aber sie ist verwundbar und kann durch Gefahren verloren gehen.

Das Wort "Drohne" hat auch im Deutschen den richtigen Klang: pragmatisch, technisch, unromantisch. Kein Nexus-Vorzeigeobjekt — ein Werkzeug.

---

## Drohne (`drone`)

**Rolle:** Unbemanntes Erkundungsfahrzeug. Kein Supply-Verbrauch, kein Hangar.

**Silhouette:** Kompakte sechseckige Plattform mit vier gefalteten Rotoren-/Schubdüsen-Armen, die in der Mitte zu einem zentralen Körper zusammenlaufen. In der Frontperspektive erinnert die Form an einen Pfeil oder ein Kreuz ohne Längsbalken. Flache Bauweise, kein Cockpit.

**Material / Oberfläche:** Mattschwarze Karbonkomposit-Verkleidung mit hell-grauen Nexus-Herstellermarkierungen (alphanumerisch, klein). Sensormodul an der Unterseite: dunkles Glas, leicht reflektierend. Keine Antenne — Kommunikation integriert.

**Größenverhältnis zur Kolonie:** So groß wie ein Fahrzeug auf der Erde. Zwei Kolonisten würden es zu dritt noch auf einen Anhänger heben können. Neben einem Hangar wirkt es winzig; neben der Kommandozentrale ist es kaum sichtbar. Es braucht keinen eigenen Hangar — es wird schlicht auf einer Außenplattform oder in einem freien Korridor abgestellt.

---

## Patrol Rover (`corvette`)

**Rolle:** Geländefahrzeug für Streifenfahrten und die Hilfe für Kolonisten in Not. Steht im Hangar.

**Silhouette:** Kurz und hoch. Geschlossene Kabine mit breiter Frontscheibe auf vier übergroßen Gitterrädern mit langen Federwegen. Scheinwerferreihe auf dem Dach, Antenne und kleine Schüssel, Seilwinde vorne, Ersatzrad hinten. Keine Waffen: Er wirkt wie ein Rettungsfahrzeug, nicht wie Militär.

---

## Cargo Rover (`freighter`)

**Rolle:** Schweres Transportfahrzeug für Funde und Versorgungsfahrten. Steht im Hangar.

**Silhouette:** Lang und niedrig. Kantige Kabine vorne, dahinter eine flache Ladefläche mit zwei verzurrten Containern und einem kleinen Ladekran. Acht große Gitterräder.

---

## Allgemeine Stilnotizen für alle Fahrzeuge

- Tuschezeichnung in Schwarz-Weiß auf weißem Grund, schräg von vorne links, im selben Stil wie der Harvester. Keine Farbe, keine Warnstreifen, keine Schrift.
- Alle Fahrzeuge wirken benutzt und gewartet, nicht neu.
- Alle Rover haben dieselben Räder (Owner 2027-01-02): luftlose Reifen aus grobem Metallgeflecht mit runder, genieteter Nabe. Keine Gummireifen.
- Nur die Drohne fliegt. Die Rover haben Räder, keine Triebwerke, Flügel oder Landebeine.
- Keine Waffen, Flaggen oder Insignien.

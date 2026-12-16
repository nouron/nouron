# Design: Anbindung des Frontends an den Offline-Spielkern (Etappe 6)

**Datum:** 2026-12-16 · **Status:** Entwurf, wartet auf Owner-Freigabe · **ADR:** 0008 ·
**Vorgänger:** `2026-12-13-offline-typescript-port-design.md`

## Ziel und Grund

Die Spielregeln laufen in `game/` und sind gegen das PHP-Spiel geprüft, aber man kann sie nicht spielen.
Nach dieser Etappe läuft Nouron im Browser ohne Laravel, ohne MySQL und ohne Login, als installierbare PWA.

**Nicht-Ziele:** kein UI-Umbau, keine neuen Mechaniken, kein Entfernen von Laravel (Etappe 7), kein Online-Abgleich.

**Fehlschlag wäre:** ein Spielstand, der beim Neuladen weg ist, oder Screens, die andere Zahlen zeigen als die
PHP-Version.

## Ausgangslage

- Alle Spielaufrufe des Frontends gehen durch `api()` in `frontend/src/lib/stores/auth.ts`. Sprachtexte kommen
  über `GET /locale/{lang}`, Grafiken über die Laravel-URL.
- `game/` kann die Aktionen und den Sol-Wechsel. Es fehlt alles, was die Screens **lesen**: Kolonieansicht,
  Techtree, Berater, Hangar, Cantina, Kommandozentrale, Protokoll, Nexus-DB, Lobby, Laufergebnis, Kopfleiste.
  Diese Ansichtsdaten entstehen heute in Controllern und Services (allein die betroffenen Controller: gut
  5000 Zeilen). Das ist der Hauptteil der Arbeit, nicht das Umhängen.
- Es fehlt das Spielerprofil: alles, was einen Lauf überlebt.

## Ansätze

| Ansatz | Dafür | Dagegen | Ergebnis |
|---|---|---|---|
| **A. Lokale API mit denselben Pfaden und JSON-Formen** | Screens bleiben unverändert; jede Antwort lässt sich gegen PHP aufzeichnen und vergleichen | übernimmt manche unschöne Form aus PHP | **Empfehlung** (so auch in der Spec vom 13.12.) |
| B. Screens lesen den Spielstand direkt | am Ende sauberer | alle Screens umbauen, kein Vergleich mit PHP, lange nichts spielbar | verworfen |
| C. Laravel-API in Node nachbauen (lokaler Server) | wenig Umdenken | braucht weiter einen Server, verfehlt das Ziel | verworfen |

## Aufbau

```
Svelte-Seite -> api(path) ─┬─ online:  fetch -> Laravel          (wie heute)
                           └─ lokal:   game/src/api -> rules -> GameState + Profile
                                                        └-> SaveStore -> IndexedDB
```

- **Schalter beim Build** (`VITE_LOCAL=1`). Ohne Schalter bleibt alles wie heute; die PHP-Version ist bis zum
  Schluss spielbar und dient zum Vergleichen.
- **Keine Mischung:** Ein lokaler Lauf spricht nie mit Laravel. Noch nicht umgehängte Screens zeigen im lokalen
  Modus „kommt noch“.
- **`game/src/api/`**: eine Funktion je Endpunkt, ohne DOM. Fehler kommen mit demselben Status und Code wie aus
  Laravel. Wo das Frontend Zeilen-IDs erwartet (Angebote, Begegnungen), vergibt diese Schicht sie; der
  Spielstand bleibt, wie er ist.
- **Schreiben:** Aktion rechnen, Stand speichern, erst dann antworten. Aufrufe laufen nacheinander (eine
  Warteschlange), damit ein Doppelklick auf „Sol beenden“ nicht zwei Sols rechnet.
- **Sprachtexte**: `lang/*` wird beim Build nach JSON exportiert. **Grafiken**: aus dem eigenen Build statt von
  der Laravel-URL.

## Spielstand und Profil

Zwei getrennte Einträge in IndexedDB, beide versioniert und beim Laden mit Zod geprüft:

| Eintrag | Inhalt | endet |
|---|---|---|
| Lauf | `GameState` des einen aktiven Laufs | mit dem nächsten neuen Lauf |
| Profil | Kodex über alle Läufe, abgeschlossene Läufe (für Lobby und Ergebnis), weggeklickte Hinweise, erste erlebte Gefahr, gesehene Popups, Sprache, Hinweise an/aus, Name | nie |

Lauf und Profil werden in einer IndexedDB-Transaktion zusammen geschrieben, sonst zählt ein Absturz am Laufende
den Kodex doppelt oder gar nicht. Lässt sich ein Stand nicht laden, wird er nicht überschrieben.

## Reihenfolge

Jeder Schritt ist ein eigener PR und endet mit etwas, das du ausprobieren kannst.

| Schritt | Inhalt | Danach kannst du |
|---|---|---|
| 6a | Schalter, lokale API, Speicher + Profil, Lobby (Lauf starten), Kopfleiste, Kolonie, Sol beenden mit Bericht, Hinweise | im Desktop-Browser die Kolonie bauen und Sol für Sol spielen, neu laden |
| 6b | Berater, Techtree, Kommandozentrale | Phase 1 vollständig spielen |
| 6c | Hangar | Hangar-Eröffnung spielen |
| 6d | Cantina und Händler | alle drei Eröffnungen spielen |
| 6e | Protokoll, Nexus-DB, Kodex, Laufergebnis, Einstellungen | einen ganzen Lauf bis Sieg oder Niederlage spielen |
| 6f | Service Worker, Spielstand exportieren/importieren, Login/Registrierung/Feedback im lokalen Modus weg, statisches Hosting | am Handy installieren und im Flugmodus spielen |

## Prüfung

- **Lese-Endpunkte:** PHPUnit-Aufzeichner fragen während des Zufallsspiels die echten `GET`-Endpunkte ab; Vitest
  vergleicht die Antworten der lokalen API. Gleiches Verfahren wie bei den Regeln.
- Aufzeichnungen wachsen. Große Dateien werden zur Laufzeit gelesen (sonst geht `tsc` der Speicher aus), und pro
  Endpunkt wird eine Stichprobe der Schritte aufgezeichnet statt jeder Schritt.
- **Je Schritt ein Browser-Check** am lokalen Build: Screen öffnen, eine Aktion, neu laden, Stand noch da.
- TDD wie bisher: Aufzeichnung und Test vor dem Code.

## Bekannte Stellen

- **Protokoll:** Die Ereignisse in `game/` tragen bisher nur die Angaben, die der Sol-Bericht braucht. Für die
  Protokolltexte kommen in 6e weitere dazu.
- **Grafiken** sind zusammen ~66 MB, davon ~50 MB Gebäude. Für „am Handy installieren“ ist das viel; 6f prüft, ob
  das Verkleinern aus Etappe 7 vorgezogen werden muss.
- **Browser dürfen Speicher räumen**, Safari besonders bei nicht installierten Seiten. 6f fragt dauerhaften
  Speicher an; der Export ist die Absicherung.
- **Funde im PHP-Spiel** (Seuche/Hunger im neuen Lauf, Anliegen ohne Kenntnis) werden hier nicht behoben. Ein neuer
  lokaler Lauf erbt nichts; das Anliegen verhält sich vorerst wie in PHP.

## Bleibt dem Umsetzer

Dateischnitt in `game/src/api/`, IndexedDB ohne oder mit Mini-Bibliothek, Größe der Stichproben, Aussehen des
„kommt noch“-Platzhalters. Debug-Leiste und Admin-Screens gibt es im lokalen Modus nicht.

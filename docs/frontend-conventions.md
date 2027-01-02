# Nouron — Frontend Engineering Conventions

**Verbindlich für:** Alle Seiten des SvelteKit-Frontends (`frontend/`) und die lokale API dahinter (`game/src/api`, ADR 0006 und 0008; sie antwortet im Browser, es gibt keinen Server). Ergänzt `docs/design-system/` (Optik/Tokens/Komponenten) um technische Verträge, die kein Design-System-Export abdeckt — Antwortformate der lokalen API, Screen-Kompositionsregeln, Breakpoint-Implementierungsdetails.

Migriert aus `docs/design-guide.md` (2026-08-01, abgelöst) — nur die Abschnitte ohne visuelles Gegenstück im Design System.

> **Optik:** Knöpfe, Karten, Reiter und Balken zeichnet `controls.css` (Abschnitt „SC2-light“ in `docs/design-system/readme.md`). Ein neuer Knopf- oder Kartentyp wird dort in die Liste eingetragen, statt eigene Farben zu setzen.

---

## 1. Live-Sync nach Aktionen (verbindlich)

Kopfzeile und Ressourcenleiste lesen den Store `shell` (`frontend/src/lib/stores/shell.ts`, Quelle `GET /shell`). Sie aktualisieren sich nicht von selbst. **Jede Seite mit Aktionen, die AP oder Ressourcen verändern, ruft nach einer erfolgreichen Aktion `refreshShell()` auf** (oder `setAp()` mit dem AP-Wert aus der Antwort, wenn nur AP betroffen sind; `setHint()` für einen mitgelieferten Hinweis).

Eine Seite **ohne** diesen Sync gilt als unvollständig — Symptom: Ressourcenleiste hinkt hinterher und korrigiert sich erst beim nächsten Laden.

**Abkürzungen sind fix und werden nie übersetzt:** `Cr`, `Rg`, `Co`, `Or`, `Sup`, `Nav`/`Con`/`Res`/`Eco`/`Str` + `AP` — jeder Kosten-/Ertrags-Chip verwendet dieselbe Abkürzung wie die Resource Bar, nie den ausgeschriebenen Ressourcennamen (auch nicht via Lang-Key).

**„Sol" ohne Kontext ist reserviert** für den absoluten Tageszähler-Chip der Resource Bar. Relative Zeitspannen (Missionsdauer, Cooldowns, Lieferzeiten o.ä.) brauchen ein Präfix (z.B. „Dauer: X Sole"), nie bloß „X Sole" — sonst wirkt es wie derselbe Zähler.

---

## 2. Fehlerantworten aus Aktionen (verbindlich)

Eine Aktion, die die Spielregeln verbieten, antwortet mit **HTTP 422** und diesem Body:

```json
{ "ok": false, "error": "resource_limit", "message": "Nicht genug Regolith." }
```

- **`error` ist immer ein stabiler Maschinencode** (snake_case), nie Anzeigetext. Er ist der Schlüssel, auf den Code verzweigen und zählen darf.
- **`message` ist immer der Spielertext** (aus der Sprachdatei), nie ein Code. Nur er wird angezeigt.
- Zusatzkontext kommt als eigene Felder daneben (`ap_type`, `current`, `cost`).

Der umgekehrte Weg — den übersetzten Satz in `error` zu legen — macht das Feld als Schlüssel unbrauchbar: jede Übersetzungsänderung bricht dann still alles, was darauf verzweigt oder aggregiert. Referenz: `fail()` in `game/src/api/actions.ts`.

**Im Frontend:** Aktionen rufen `api(path, { method, body, allowError: true })` (`#lib/stores/api.ts`) und verzweigen auf das JSON-Feld `res.ok`, nie auf den HTTP-Status — so behält jede Aufrufstelle ihre spezifische Meldung. Ohne `allowError` wirft `api()` bei Nicht-2xx einen `ApiError` (für Datenabrufe). Anzeige immer als `res.message ?? res.error`.

**Ohne laufenden Run** antworten die Spiel-Endpunkte mit 409 `{ "ok": false, "error": "run_not_started" }`; das Frontend schickt dann in die Lobby.

---

## 3. Screen-Typen (Kompositionsregeln)

### 3.1 Lobby

Einstiegspunkt vor und nach einem Run.

- Kein Subnav, keine Resource Bar
- Volle Breite der zentralen Spalte (`--page-max`), auf Desktop und Handy dieselbe Anordnung
- **Kein laufender Run:** Begrüßung mit sichtbarer H1, Text und Zeichnung (`/img/lobby/welcome.webp`, randlos; ihr leerer Himmel schiebt sich unter den Text). Darunter die Knöpfe, danach die Fakten in Muted-Farbe
- Die Höhe der Zeichnung folgt der Bildschirmhöhe (`--art-h`), damit der Hauptknopf ohne Scrollen sichtbar bleibt
- **Laufender Run:** seine Karte steht ganz oben, keine Begrüßung, H1 nur `sr-only`
- Sektionen durch H2-Überschriften mit Border-bottom getrennt; „Vergangene Runs“ am Ende und nur, wenn es welche gibt

### 3.2 In-Run Screens (Standard)

Gilt für: Kolonie, Kommandozentrale, Berater, Techtree, Hangar, Cantina, Protokoll, Nexus-DB (Routengruppe `(game)`).

**Schichtung (von oben nach unten):**
1. Kopfzeile (`AppHeader.svelte`, fix oben, hell): Logo, rechts Vertrauen, AP-Ring, Sol mit Sol-Knopf, Nutzermenü
2. Hinweisleiste (`HintBar.svelte`) direkt darunter
3. Seiteninhalt, bei Bedarf mit Subnav / Tabs am Anfang
4. Navigation unten (`BottomNav.svelte`, fix)

Die Ressourcenleiste ist eine feste Zeile über die volle Breite im Header, zwischen Kopfzeile und Hinweisleiste (Details in §4). Muster für Aktions-Karten, Kopfzeile und Popups: `docs/design-system/readme.md`, Abschnitt „Interaction patterns“.

- Kein eigener Page-Title als H1 nötig, wenn der Screen-Name bereits in der Navbar-Navigation aktiv ist
- H2 für Abschnitte innerhalb des Screens, Whitespace zwischen Sektionen: `lg` (32px)
- Meldungen: Fehler, Erfolge und Hinweise nach einer Aktion kommen **immer** als Toast über `showToast(text, 'error' | 'info')` (`lib/stores/toast.ts`), nie als Text in der Karte. `Toast.svelte` hängt einmal im Wurzel-Layout, steht unter der Kopfzeile und liegt auch über nativen Dialogen. Dauerhafte Gründe (Voraussetzung fehlt) stehen als Text **über** dem Knopf; „nicht bezahlbar“ zeigt der gesperrte Knopf mit rotem Kosten-Chip.
- Knöpfe stehen in Karten und Dialogen **ganz unten**; darunter steht kein Text mehr, auch kein Hinweis und kein Tooltip (der öffnet nach oben). Erreichtes Sol-Limit: der Text steht im Knopf unter der Beschriftung (`colony.ap_cap_reached`).
- Gesperrte Knöpfe sehen überall gleich aus: neutrales Grau, eine Regel in `controls.css` („Disabled“), nie ein blasseres Rot.

### 3.3 Carousel-Screens

Screens mit Carousel-Navigation (aktuell: Berater-Screen, Hangar-Screen, Kommandozentrale).

**Kommandozentrale (Owner 2027-01-01):** drei feste Karten (Lage, Kolonisten, Nexus). Keine Reiter, weil die Titel auf den Karten stehen; Wischen, Pfeile und Dots wie auf den anderen Carousel-Screens, auf dem Handy ohne Pfeile, weil sie dort Text verdecken. Die Adresse ändert sich nicht, sonst baut sich die Seite neu auf. Warnungen sind antippbare Zeilen, die nur bei Bedarf erscheinen und zur Abhilfe führen. Listen mit Knöpfen (Gebäude sichern) und Käufe öffnen als schwebende Karte (`MobileSheet card fit`) außerhalb der Wischfläche. Die Zahl am Dot der Karte Nexus zählt, was dort gerade bereit ist.

- Card-basierte Darstellung: eine Entität pro Card (ein Berater, eine Hangarbucht)
- Navigation: Swipe, Pfeil-Buttons auf jeder Breite (schweben links und rechts über den Karten, ohne eigenen Rand), Dots-Pager unterhalb der Cards als Positionsanzeige. Auf jeder Breite eine Karte in der Mitte (`--slide-w`), die Nachbarn schauen herein
- Kein horizontales Scrolling der gesamten Seite — nur der Carousel-Bereich scrollt
- Umsetzung: Klasse `Carousel` in `frontend/src/lib/carousel.svelte.ts` (aktiver Index, Swipe, Pfeile, Dots) mit `lib/styles/carousel.css`.
- Card-States: jede Card zeigt genau einen Zustand an (leer/aktiv/inaktiv/abwesend). Übergänge reaktiv im Svelte-State, nicht durch Neuladen.

### 3.4 Cantina / Bar

- Subnav und Resource Bar wie bei Standard In-Run Screens
- Hintergrundbild als dekoratives Layer, nicht als Content-Hintergrund
- Overlay/Surface-Panel (`#ffffff` oder `rgba(255,255,255,0.92)`) damit Text lesbar bleibt
- NPC-Charaktere als klickbare Portraits (Hotspots) wenn handelbar
- Nur die Szene, kein Bereich darunter: Das Bild füllt den Raum zwischen Ressourcenleiste und Navigation; Handelsvorteil und Marktbericht schweben klein darüber. Gespräche beginnen immer bei einer Figur in der Szene (Owner 2026-12-24)
- Kein dunkles Theme für die Cantina — die Atmosphäre kommt durch das Bild, nicht durch dunkle Flächen

---

## 4. Responsive Breakpoints — Implementierungsdetails

Verbindliches Set — keine weiteren Schwellwerte einführen:

| Stufe | CSS-Query | Geräteklasse |
|---|---|---|
| Mobile | `@media (max-width: 599px)` | Smartphones (Hochformat) |
| Tablet schmal | 600–767px (Basis bzw. `max-width: 767px`) | kleine Tablets, Phones quer |
| Desktop | `@media (min-width: 768px)` | Tablets quer, Laptops |
| Wide | `@media (min-width: 900px)` | volle Desktop-Breite |

- **Eine zentrale Spalte (Owner 2026-12-23):** Alles (Kopfzeile, Hinweise, Ressourcen, Seite, Navigation) liegt in einer Spalte von höchstens `--page-max` (`app.css`), der Rand daneben bleibt leer. Fixierte Elemente nehmen `left/right: var(--page-gutter)`. Desktop verhält sich wie Mobil; eigene Desktop-Regeln nur, wo es ohne nicht geht (z. B. Pfeile für die Maus, Cantina-Bild als Ganzes).
- **Mobile-first:** Neue Styles mobil als Basis schreiben, Desktop additiv über `min-width`. Bestehende `max-width`-Blöcke werden bei Migrationen schrittweise umgedreht.
- **Komplemente:** `max-width` immer 599 / 767 / 899 — nie 600 / 768 / 900, sonst matchen `min`- und `max`-Query bei exakter Breite gleichzeitig.
- **Viewport-Höhen:** `dvh` statt `vh` (mobile Adressleiste); `vh`-Zeile als Fallback davor stehen lassen.
- **JS spiegelt CSS:** Techtree: passt der ganze Baum nicht mehr lesbar in die Bühne, zeigt er Spalte für Spalte (`MIN_WIDE_S`); Cantina: das Bild füllt die freie Höhe, was breiter ist als die Spalte, wird geblättert (jede Breite).
- **Navigation (unten, `BottomNav.svelte`; Kopfzeile `AppHeader.svelte`: Logo, rechts Vertrauen, AP-Ring, Sol-Zeile mit SolButton darunter, Nutzermenü — die drei Anzeigen sind `ResourceBar` mit `top`, Popups öffnen unter dem Chip; der AP-Ring hat ein Segment je AP des Sol, verbrauchte grau; der SolButton pulsiert bei 0 AP, auf Handys nur Symbol):** Kachelleiste am unteren Rand, auf Desktop und Mobil gleich, keine Breakpoint-Staffel. Kacheln ≥ 44 px, Leiste ~64 px + `env(safe-area-inset-bottom)`; Labels niemals umbrechen (`white-space: nowrap`). Gruppen: Kolonie ▲ (Kommandozentrale, Karte, Berater, Protokoll, Nexus-DB), Techtree, Cantina, Hangar, Datenarchiv ▲ (Log, Nexus-DB, Codex); ▲-Gruppen klappen eine Kachelreihe direkt über der Leiste auf (Esc schließt und gibt den Fokus zurück, Klick außerhalb schließt, Fokus auf erste Kachel). Aktive Seite `aria-current="page"`. Gesperrte Ziele: grau, `aria-disabled`, Voraussetzung im `title` und per `aria-describedby` für Screenreader. Die Admin-Debug-Leiste sitzt unter der Navigation (einklappbar, Zustand in localStorage).
- **Ressourcenleiste (`ResourceBar.svelte`, gemountet in `AppHeader.svelte`):** eine Zeile mit gleich breiten Zellen (Icon + Zahl, Kürzel nur für Screenreader), immer sichtbar, nicht einklappbar, Teil von `--app-header-h`. Popups öffnen unter dem Chip.
- **Ressourcen-Beträge (`Res.svelte`, `ResText.svelte`, seit 2026-11-22):** Jeder Ressourcen-Betrag läuft über `Res` (Icon + Betrag + Kürzel); handgebaute Spans sind nicht mehr erlaubt. Credits, Ressourcen und AP haben seit 2027-01-02 denselben Chip (`cost-chip`, `ap-cost-chip`): heller Grund, feine graue Linie, keine Ressourcenfarbe; Rot und Gelb nur für Zustände. Standard ist der Chip; `plain` (nur Icon + Betrag, ohne Pille) für enge Stellen wie Baulisten, Kosten an Aktionsknöpfen und Fließtext. Texte aus `lang/*` mit Beträgen („300 CR“) über `ResText`, das Beträge selbst erkennt. Schreibweise der Kürzel: `CR`, `RG`, `OR`, `CO`, `KOL`.
- **Detail-Karte (`MobileSheet.svelte`):** Kolonie und Techtree zeigen Details auf jeder Breite als schwebende Karte in der Spalte, zwischen Kopfzeile und Navigation (z-index 190). Keine Seitenleiste, kein sichtbares X: schließen per Tippen daneben, Wischen, Zurück oder Esc; Fokus zurück an den Auslöser bzw. `returnFocus`. Bewusst kein natives `<dialog>`, damit Toasts (500) darüber sichtbar bleiben.
- **Zurück-Taste (`lib/backCloses.svelte.ts`):** Was sich über den Bildschirm legt (Karte, Popup, Untermenü, Modus), meldet sich mit `backCloses(isOpen, close)` an. `MobileSheet` tut das selbst, native `<dialog>` schließt der Browser. Kein eigenes `pushState`/`history.back()` in Komponenten.
- **Eine Karte je Art, überall dieselbe (Owner 2027-01-01):** `BuildingCard` (Kolonie, Techtree), `KnowledgeCard` (Techtree), `ShipCard` (Hangar, Techtree) und `AdvisorCard` (Berater-Screen, Techtree) sind jeweils ein Baustein samt Aktionen. Der Techtree handelt wieder (die Regel vom 2026-12-29 gilt nicht mehr), eine Labor-Seite gibt es nicht. Nur was ein Feld auf der Karte braucht (Verlegen, Bauplatz wählen, Scan, Bergen), bleibt in der Kolonie: Sie gibt es als Snippet `actions` hinein, der Techtree verlinkt dorthin.
- **Vorderseite und Rückseite (Owner 2027-01-01):** Zum Spielen reicht die Vorderseite: Bild in der oberen Hälfte (es nimmt den Platz, den die Angaben frei lassen), Name, die wichtigsten Angaben und die Hauptknöpfe unten. Ein Tipp dreht die Karte um, das Zeichen oben rechts sind Kreispfeile mit dem kleinen Wort der anderen Seite („Rückseite“, „Vorderseite“); hinten stehen alle Fakten (`EntityInfo`) und die selteneren Aktionen (`more`: Rückbau, Zurückrufen, Entlassen, Weiteres bauen, weiteres Schiff). Gibt es mehrere (Wohnhabitate, Schiffe einer Art), hat jede auf beiden Seiten einen Reiter. Rahmen für alle vier Arten ist `FlipCard.svelte` mit `flipcard.css`; nur die beiden Seiten tragen Rahmen und Grund, nie die Bühne dahinter (sonst stehen zwei Rahmen da). Im `MobileSheet` steht so eine Karte mit `bare captioned` in einem `.flip-sheet`: immer Hochformat, auch bei wenig Inhalt und auf dem Desktop, und ohne Scrollleiste beim Drehen. Die Beschreibung steht hinten, sobald vorne Zahlen stehen, auf niedrigen Bildschirmen immer. Ein Knopf nennt seinen Preis und, wenn er grau ist, den Grund. Fortschritt (AP einer Stufe, Erfahrung bis zur Beförderung) steht nur im Knopf, nicht zusätzlich als Balken darüber (Owner 2027-01-01). Den Zustand zeichnet für Gebäude und Schiffe `ConditionBar.svelte`. Bilder werden nie beschnitten; Zeichnungen mit Boden bis an den Rand (Gebäude) und Porträts laufen weich aus. Die Scanlinie läuft über beide Seiten der ganzen Karte, hinter den Knöpfen. Wird es niedrig, gibt zuerst das Bild nach, dann scrollen die Angaben. Trainingskarten und Cantina-Figuren sind Bedienflächen und drehen sich nicht.
- **Dialoge des Hangars (`HangarDialogs.svelte`):** einmal je Seite, außerhalb der Karten, damit Wischen im Dialog nichts anderes bewegt. Nach jeder Aktion laden Hangar und Techtree ihren Stand neu.
- **Gebäudekarte:** Zustand als Balken; auf der Rückseite steht direkt hinter der Stufe der Rückbau als Textknopf (Baustelle: „Bau abbrechen“ im Band „Im Bau“). Vorne unten Reparieren über Ausbauen. Erfüllte Voraussetzungen stehen nicht mehr da. Kein Terrain; ein Fund ist eine Zeile in den Fakten, sein Knopf (`FindAction.svelte`) liegt vorne bei den anderen. Vor jedem Namen steht ein schmales Kästchen in der Farbe der Art (`.kind-mark`, Farben `--kind-*` in `controls.css`).
- **Namen von Gebäuden, Kenntnissen, Fahrzeugen und Beratern im Text (Owner 2026-12-23):** schmales Rechteck in der Farbe der Art und fetter Name (`.kind-name`), kein Rahmen, kein Icon, kein Tooltip, nicht antippbar. Texte, in denen solche Namen vorkommen können, gehen durch `ResText` (oder `<Typed names>`); die Namen findet `lib/mentions.ts` selbst anhand der Sprachdatei. Den eigenen Namen der Karte lässt `except` unmarkiert. Ohne Rechteck bleiben Überschriften, Knöpfe, Navigation, gesprochene Zeilen in der Cantina und der Codex. Die Schrift wird nicht eingefärbt: Gelb und Grün wären auf Weiß zu blass. Kenntnisse immer mit vollem Namen (`techtree.knowledge_*`, einzige Quelle).
- **AP im Fließtext (Owner 2026-12-23):** Zahl vor Kürzel („3 AP“), halbfett, ohne Kästchen. Chips nur für Kosten und Erträge in Knöpfen und Angeboten. Beträge im Text über `<Res plain>`.
- **Stufen-Effekte (`game/src/api/gains.ts`):** Jeder Effekt steht mindestens kurz auf der Karte (Gesamtwert, in Klammern der Zugewinn der nächsten Stufe) und ausgeschrieben je Stufe in der Nexus-DB; reicht der Platz nicht, scrollt die Karte, statt etwas wegzulassen (Owner 2026-12-23). Texte: `techtree.gain_*` (wenige Wörter, keine Kürzel) und `nexusdb.gain_*`, ein Test verlangt beide. Jedes Feld aus `buildings.ts` steht in `FIELD_GAINS`, jedes aus `knowledge.ts` in `KNOWLEDGE_FIELDS`: Trägt ein Gebäude ein bekanntes Bonus-Feld, erscheint es von selbst; ein neues Feld kompiliert erst mit einer Zeile dort (Bonus mit Text oder `[]`). Neue Gebäude-Boni deshalb in `buildings.ts` anlegen; Werte aus `game.ts` brauchen von Hand eine Zeile in `OTHER_GAINS`.
- **Knopfleisten:** Aktionen einer Karte liegen in `.card-actions` (klebt unten), Knöpfe eines Dialogs in `.dialog-actions` (Hauptknopf `.dialog-primary` rechts). Kein sichtbares Schließkreuz, Knöpfe mindestens 44 px hoch.
- **Nicht bezahlbar:** Der Knopf ist gesperrt und der Kosten-Chip rot (`cost-chip--short`), statt erst nach dem Klick einen Fehler zu melden.
- **Karten kommen und gehen in zwei Schritten (Owner 2026-12-23):** erst dunkelt der Hintergrund ab, dann fährt die Karte von unten herein; beim Schließen umgekehrt, nach einem Wischen in dessen Richtung. Die Karte blendet nie. Svelte-Karten nehmen `lib/cardMotion.ts`, native `<dialog>` bekommen es aus `controls.css`; ein `<dialog>` in einem `{#if}` braucht `out:dialogOut`.
- **Navigation unten:** ab 768 px stehen alle sieben Ziele nebeneinander, darunter zwei Leisten mit Umschalter.
- **Layout-Höhen:** `(game)/+layout.svelte` misst `.app-header` und `.bottom-chrome` (Navigation + Debug-Leiste) und setzt `--app-header-h` / `--app-bottom-h` auf `:root`. Seiten-Offsets (`--page-offset-*`, `app.css`) sind davon abgeleitet: `calc(100dvh - var(--app-header-h) - var(--app-bottom-h) - <Seitenpadding>)`; `<main>` hat `padding-bottom: var(--app-bottom-h)`. Keine festen Pixel-Annahmen über die Chrome-Höhe.
- **Touch-Targets:** Interaktive Elemente min. 24×24 px Hitbox (Dots: sichtbarer Punkt via `::before`, Hitbox über Elementgröße).

---

## 5. Technische Do / Don't (nicht-visuell)

| Do | Don't |
|---|---|
| Svelte-State + `api()` aus `#lib/stores/api.ts` für alle Interaktionen | Eigene `fetch()`-Aufrufe an der lokalen API vorbei |
| Container in `em`/`rem` | Fixe `px`-Grössen für Icons und Portraits |
| Seitenspezifisches CSS im `<style>`-Block der Komponente (automatisch gescoped); geteilte Stylesheets in `lib/styles/` mit Wrapper-Präfix | Globale bare Klassen in geteilten Stylesheets — kollidieren seitenübergreifend |
| Sekundäre Detail-Zeilen (Werte neben Meta-Labels, Listeneinträge) klein + `font-weight: 500` halten, angelehnt an die Description-Textgröße (~0.8rem) | Body-Werte in Sidebars mit `font-weight: 600–700` + `~0.95rem` — wirkt in schmalen Panels zu groß/prägnant, nicht "modern/elegant/minimal" |

### Upgrade-Button mit segmentiertem AP-Balken (geteilte Komponente)

Kolonie „Ausbauen“, Kenntnis-Button im Labor und Hangar-Training nutzen **eine** Komponente: `frontend/src/lib/components/ApUpgradeButton.svelte`, Logik `lib/js/ap-bar.js`, Styles `lib/styles/ap-upgrade-button.css`. Keine eigenen Balken-Klassen/-Logik in Seiten.

- Zeilen-Vertrag: `ap_spend`, `ap_for_levelup` Pflicht; `ap_cap: null | { cap, spent, remaining }` optional. `null` = schlichter Balken. Gesetzt = vier Zustände (früher gefüllt / heute gefüllt `--today` / heute frei `--free` / heute gesperrt `--locked`), Tageslimit-Marker `.btn-seg-limit`; `remaining <= 0` sperrt den Button (`aria-disabled`) und zeigt `colony.ap_cap_reached`. Kein zusätzlicher Hinweistext (Owner 2027-01-02).
- Neue Seiten mit Upgrade-Buttons nutzen diese Komponente; ein neues Backend-Feld `ap_cap` schaltet die Zustände automatisch frei.

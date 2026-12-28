---
name: nouron-schreibstil
description: Use when writing, changing or reviewing any text a Nouron player or visitor reads - hints, tooltips, buttons, dialogs, advisor and cantina lines, lore, codex, `game/src/data/lang/*.json`, nouron.de - even a single string added alongside code, or when the owner says a text "klingt nach KI", "künstlich", "sperrig", "notizhaft", "flach" or "zu ausführlich".
---

# Nouron Schreibstil: menschlich, nicht nach KI

Der Owner hat das mehrfach zurückgegeben (2026-12-21 bis 2026-12-28). Gilt für alle Texte: Hinweise, Beraterkarten, Dialoge, Lore, Codex, Webseite. Der Nexus behält seinen kühlen Ton (Ausnahmen A/B in `.claude/agents/content-writer.md`), meidet aber dieselben Muster. Maßstab ist dieser Satz des Owners:

> „In einem Sol fördert der Harvester Regolith, den du zum Bauen brauchst. Kolonisten verbrauchen Organika und Gebäude verschleißen, wenn du sie nicht rechtzeitig reparierst.“

**So schreiben:** normale Aussagesätze, Subjekt zuerst, Zusammenhänge mit „weil“, „wenn“, „den du brauchst“. Sagen, was ist und was der Spieler davon hat.

**Diese Muster klingen nach KI und kommen nicht vor:**

| Muster | Beispiel | Stattdessen |
|---|---|---|
| Pointe am Satzende | „… sonst entscheidet der nächste Sol für dich.“ | „… sonst verliert es im nächsten Sol eine Stufe.“ |
| Gegensatz-Paar, „nicht X, sondern Y“ | „Ohne ihn steht alles still; mit ihm geht es voran.“ | die Wirkung einmal positiv nennen |
| Dreier-Aufzählung, Stichworte, Satzfetzen (außer in Figurenrede) | „Nachrichten, Waren — und manchmal Ärger.“ | ein ganzer Satz mit dem Wichtigsten |
| Gedankenstrich als Satzkleber, Doppelpunkt als Trommelwirbel | „Das Labor ist fertig — du kannst …“ | zwei Sätze oder „und“, „weil“ |
| umgestellter Satzanfang, Befehlskette | „Beendest du den Sol, … Repariere sie …“ | Subjekt zuerst, höchstens eine Aufforderung |
| bemühte Metapher | „der Herzschlag der Kolonie“ | ein konkretes Detail aus dem Alltag |

**Figurenrede** (Berater, Gäste) darf eigen klingen, bleibt aber gesprochene Alltagssprache. Gibt eine Figur einen Rat, nennt sie Folge und Grund. Mehr dazu unter „Erzählen wie in Film und Spiel“.

**Vor der Abgabe** jeden Text einmal laut denken und gegen die Tabelle prüfen. Fakten am Code prüfen (`game/src/rules`, `game/src/data/config`), alte Texte sind keine Quelle.

## Erzählen wie in Film und Spiel (Figuren, Ereignisse, Lore, Beschreibungen)

Owner 2026-12-28: schreiben „wie ein richtig guter SciFi-Autor“, „eher für Filme und Spiele, weniger für Bücher (da hier oft sehr ins Detail gegangen wird)“.

- **Wenige, genaue Details.** Ein oder zwei konkrete Dinge aus dem Alltag der Kolonie (ein Gegenstand, ein Handgriff, ein Geruch) stehen für den ganzen Ort. Keine Beschreibung, die von einem Merkmal zum nächsten wandert.
- **Beschreiben, was das Spiel nicht zeigt.** Nouron ist ein Browserspiel mit Standbildern: ein Porträt, ein Raum, eine Karte (Owner 2026-12-28: beschreibende Texte braucht es weiterhin). Geräusche, Gerüche, Bewegung, Licht, Wetter und das, was jemand gerade tut, muss der Text liefern, so wie eine Regieanweisung. Was auf dem Bild gut zu erkennen ist, braucht keinen zweiten Satz.
- **Figuren wollen etwas.** Vor der Zeile klären, was die Figur gerade vom Direktor will und was sie verschweigt. Gefühle zeigen sich an dem, was sie sagt oder tut, und werden nicht benannt.
- **Eigene Stimme.** Wortwahl und Satzlänge kommen aus Beruf und Herkunft der Figur. Probe: Ohne Namen muss erkennbar sein, wer spricht.
- **Sprechbar.** Jede Zeile laut lesen. Was ein Schauspieler nicht sagen würde, umschreiben. In der Rede sind kurze und unvollständige Sätze erlaubt, wenn ein Mensch so reden würde.
- **Niemand erklärt die Welt.** Technik und Vergangenheit kommen beiläufig vor, so wie Leute über ihren Arbeitsplatz reden. Keine Figur erzählt, was ihr Gegenüber längst weiß.
- **Spät rein, früh raus.** Mit dem Anlass beginnen und aufhören, sobald die Sache gesagt ist. Gesprächstexte höchstens etwa 170 Zeichen, eine kleine Handlung plus ein bis zwei gesprochene Sätze (Owner 2026-12-28: neuer Ton besser, die alten Texte waren aber angenehm kürzer).
- **Freiheiten in Szene und Rede.** Der letzte Satz einer Figur darf sitzen, ein Satz darf mit Ort oder Zeit beginnen, und „…“ steht für Abbruch oder Pause. Der Erzähler kommentiert nicht.
- **Glaubwürdige Zukunft.** Die Technik ist gebraucht, geflickt und hat Folgen für Menschen. Keine erfundenen Fachwörter ohne Bedeutung im Spiel, keine Genre-Floskeln („in den Weiten des Alls“).
- **Die Spielaussage bleibt klar.** Bietet eine Figur etwas an, versteht der Spieler sofort Angebot und Preis.

Beispiele aus dem Spiel (Ton vom Owner am 2026-12-28 bestätigt, danach gekürzt):

- Sarka, Mechanikerin: Die Leitung ist still. Sarka horcht noch einen Moment, dann erklärt sie dir, was du wissen wolltest. „Die Lampe hast du übrigens schief gehalten.“
- Die Fremde: „Brennt im Lager nachts immer Licht?“, fragt die Fremde. Du sagst ja. Dir fällt erst draußen ein, dass man das Lager von ihrem Platz aus gar nicht sehen kann.

## Schlichte UI-Texte (Fehler, Hinweise, Buttons, Chips)

Gilt zusätzlich für alles Spielerseitige außer Nexus-Texten, Lore und Codex:
- **Direkt ansprechen, positiv formulieren.** Sag, was der Spieler tun kann oder was fehlt. Beispiel: „Alle Berater-Slots sind belegt“ statt „Kein freier Berater-Slot“; „Dafür fehlen AP“ statt „Nicht genug AP verfügbar“.
- **Keine doppelten Verneinungen** („ohne X bleibt Y nicht freigeschaltet“). Stattdessen: „X wird benötigt, um Y freizuschalten.“
- **Kein „lässt sich (nicht) …“, kein Amtsdeutsch** („erforderlich“, „Inbetriebnahme“, „bezeichnet“). Stattdessen: „kannst du“, „braucht“, „Alle AP sind aufgebraucht“.
- **Einheitliche Begriffe:** „Nicht freigeschaltet“ (nie „Gesperrt“) für Dinge, die noch nicht verfügbar sind; „gesperrt“ nur, wenn eine Regel etwas blockiert (z. B. Neubau bei Unterbesetzung).
- Kurz: ein Gedanke pro Satz, höchstens zwei Sätze.
- **Zahl vor Kürzel** („3 AP“); Kenntnisse und Gebäude mit vollem Namen („Kommandozentrale Stufe 2“, nicht „CC Stufe 2“).

## Weitere Regeln

- Bei mehr als drei Texten zuerst einen Beispieltext zur Abnahme liefern, außer der Owner hat die Überarbeitung ausdrücklich beauftragt.
- Texte auf nouron.de stehen in der Ich-Form des Entwicklers und nennen Konkretes.
- Jeder Schlüssel wird in `de.json` und `en.json` gleichwertig geändert, Platzhalter (`:name`) bleiben gleich. Englisch ebenso natürlich schreiben, nicht wörtlich übersetzen.
- Keine „Seuche“ (Krankheitswelle), kein „Pfad“ oder „Schwerpunkt“ (Fokus-Gebäude). Übrige Begriffe: `GLOSSAR.md`.

## Pflege

Gibt der Owner einen Text zurück, kommt das Muster mit Beispiel und besserer Lösung als Zeile in die Tabelle oben. Agenten schlagen die Zeile im Bericht vor. Die Regeln stehen nur hier, nicht zusätzlich in Agenten-Dateien.

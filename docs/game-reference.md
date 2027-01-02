# Nouron — Spielreferenz: Zahlen-Lookup

> **Stand 2026-12-23:** alle Tabellen gegen `game/src/data/config/*.ts`, `game/src/data/reference.json` und die Regeln in `game/src/rules/` geprüft. Bei Abweichungen gilt die Config.

Vollständige Referenztabellen für Coding-Aufgaben, von Hand gepflegt (keine automatische Generierung). Bei Änderungen in der Config aktualisieren. „Tick“ und „Sol“ sind dasselbe. Genannte Funktionen liegen in `game/src/rules/`, wenn kein anderer Ort dabeisteht.

---

## 1. Ressourcen (6 aktiv)

| ID | Key | Name (DE) | Handelbar | Startwert |
|---|---|---|---|---|
| 1 | `credits` | Credits | Nein | 3000 (Darlehen, `game.run.start_loan`) |
| 2 | `supply` | Kolonisten (Wohnraum) | Nein | 18 (Kommandozentrale 10 + Wohnhabitat 8, Abschnitt 10) |
| 3 | `regolith` | Regolith | **Ja** | 300 (`game.onboarding.start_regolith`) |
| 4 | `compounds` | Werkstoffe | **Ja** | 0 |
| 5 | `organics` | Organika | **Ja** | 10 (`newRun.ts`) |
| 12 | `trust` | Vertrauen | Nein | 50 (Grundwert `game.trust.base`, Skala 0–100, Abschnitt 14) |

---

## 2. Gebäude: Errichtungskosten und Voraussetzungen

| Gebäude | Voraussetzung | Errichtungskosten (Rg / Wk) | Arbeitsplätze je Stufe (`supply_cost`) | Höchststufe | Instanzen |
|---|---|---|---|---|---|
| **Kommandozentrale (CC)** | steht beim Start auf Stufe 1; Ausbau braucht einen platzierten Agrardom | — | 0 | 5 | 1 |
| **Harvester** | steht beim Start auf Stufe 1 | — | 2 | 1 (kein Ausbau) | 1 |
| **Wohnhabitat** | CC Lv1; eines steht beim Start | 40 Rg | 0 | 3 je Instanz | 6 |
| **Agrardom** | Harvester Lv1 | 70 Rg | 2 | 3 | 1 |
| **Analytik-Labor** | CC Lv2, Pfad-Gate | 95 Rg | 6 | 5 | 1 |
| **Cantina** | CC Lv2, Pfad-Gate | 95 Rg | 6 | 3 | 1 |
| **Hangar** | CC Lv2, Pfad-Gate | 95 Rg | 6 | 3 | 1 (eine Halle, Abschnitt 7b) |
| **Leitstelle** | CC Lv2 | 80 Rg / 15 Wk | 8 | 3 | 1 |
| **Uplink-Station** | CC Lv2 | 80 Rg | 6 | 3 | 1 |
| **Krankenstation** | CC Lv3 | 60 Rg / 15 Wk | 10 | 3 | 1 |
| **Handelsposten** | CC Lv4 | 100 Rg / 25 Wk | 6 | 3 | 1 |
| **Religiöse Stätte** | CC Lv4 | 50 Rg / 15 Wk | 4 | 1 | 1 |
| **Kolonialdenkmal** | CC Lv5 | 60 Rg / 25 Wk | 2 | 1 | 1 |

> Pfad-Gebäude brauchen zusätzlich einen platzierten Agrardom.
> Dazu kommen beim Platzieren 25 Rg für Stufe 1 (Abschnitt 3); die Tabelle nennt nur die Errichtungskosten.
> **Rg** = Regolith, **Wk** = Werkstoffe (compounds)
> **Pfad-Gebäude-Gate** (Analytik-Labor/Hangar/Cantina, Regel seit 2026-10-14, `game.path_building_gate.cc_level_offset` = 1): ein neues Pfad-Gebäude nur solange `platzierte Pfad-Gebäude < CC-Level − 1` — CC Lv2: 1, Lv3: 2, Lv4: alle 3. Gesperrte Einträge bleiben im Baumenü sichtbar (mit Begründung); stehende Pfad-Gebäude bleiben bei CC-Rückbau unberührt.
> **Gebäude-Stufen-Gate** (Regel seit 2026-10-15, `game.building_cc_level_offset` = 0): jede Ausbaustufe eines Nicht-CC-Gebäudes braucht eine Kommandozentrale mindestens gleicher Stufe (Lv2-Gebäude → CC Lv2, Lv3 → CC Lv3 …); Fehlercode `building_cc_gate`. Die CC selbst ist ausgenommen.
> **AP-Deckel pro Gebäude und Sol** (Regel seit 2026-10-16, `game.build.ap_cap_per_sol.base` = 1; `null` schaltet aus): Deckel = `base` + Fach-Deckel des Baumeisters (`game.advisor.cap_bonus_per_rank`, Rang 1/2/3 = +1/+2/+3, also Bau-Deckel 2/3/4; ohne oder nicht verfügbarer Baumeister = nur `base`); gilt für Ausbau-AP inkl. CC, nicht für Reparatur oder Platzieren; Fehlercode `building_ap_cap`. Stufe 2 und höher kostet ohne Rabatt mindestens 5 AP und liegt damit über dem höchsten Bau-Deckel (4). In einem Sol fertig wird sie nur mit Rabatt: mit Baumeister Rang 3 und Bautechnik Stufe 4 gewöhnliche Gebäude von Stufe 2 auf 3 (6 − 2 = 4 AP), mit Vespers Gutschein schon ab Rang 2 von Stufe 1 auf 2. Stufe 1: Das Platzieren zählt als erster AP und fällt nicht unter den Deckel; ein Neubau steht deshalb ab Baumeister Rang 2 im selben Sol, Labor, Hangar und Cantina (5 AP) ab Rang 3.

> **Labor-AP-Deckel pro Kenntnis und Sol** (T43-G1, `game.knowledge_ap_cap_per_sol.base` = 1; `null` schaltet aus): Deckel = `base` + Fach-Deckel des Analytikers (`game.advisor.cap_bonus_per_rank`, +1/+2/+3, also 2/3/4; ohne Analytiker 1); gilt für AP aus dem gemeinsamen Pool (`addKnowledgeAp()`), nicht für zweckgebundene Bonus-AP (`investBonus`, z. B. Barkeeper); Fehlercode `knowledge_ap_cap`; Tageszähler `recordDaily()` (auch für Training und Gespräch), Reset mit dem Sol-Wechsel.
> **Stille Forschung** (seit 2026-11-11, Spec `2026-11-11-tomas-rat-rueckmeldung`): zweckgebundene Bonus-AP (`investBonus()`: Tomas, Sarka, Deva, Lenn) lassen die Kenntnis beim Erreichen der Schwelle selbst aufsteigen; Überschuss trägt in die nächste Stufe, ist die gesperrt, verfällt der Rest mit Grund. Es gelten dieselben Sperren wie für eigene Forschung: Gebäude der Kenntnis (Abschnitt 6), CC-Gate (`knowledge_cc_level_cap`) und Höchststufe. Auch Daten-Sweep-AP (`mission_data_sweep`, `research_ap`) folgen dieser Regel; kann die Zielkenntnis bei Rückkehr nichts aufnehmen, verfallen sie mit Protokoll-Eintrag. **Grobe Fortschrittsworte ohne Labor** (`game.knowledge_rough_progress_bands` = 0,34 / 0,67, **Vorschlag**): Anteil der Schwelle unter 0,34 = Wort 1, unter 0,67 = Wort 2, sonst Wort 3; bei 0 kein Wort.
> **Kenntnis-Höchststufe:** Höchststufe einer Kenntnis = letzter Schlüssel ihrer `levelup_costs` in `game/src/data/config/knowledge.ts` (derzeit 5); darüber kein Aufstieg und keine Investition (Fehlercode `max_level`).

---

## 3. Gebäude: Levelup & Repair

| Aspekt | Wert |
|---|---|
| **Levelup-Kosten (alle außer CC)** | 25 Rg (flat, `game.build.levelup_regolith_flat`) |
| **Levelup-AP Fokus-Gebäude** (Labor, Hangar, Cantina) | Ziel-Lv1/2/3/4/5 = 5/7/9/11/13 AP (`game.build.focus_building_ap`, seit 2026-12-31) |
| **Levelup-AP übrige Gebäude** (außer CC) | Ziel-Lv1/2/3 = 4/5/6 AP (`ap_for_levelup` in `reference.json` plus `game.build.levelup_ap_step` = 1 je weiterer Stufe, seit 2026-12-31); Kolonialdenkmal 8 AP |
| **CC-Levelup-AP** | Ziel-Lv2/3/4/5 = 8/12/16/20 AP (seit 2026-12-30, vorher 8/16/24/32; `buildings.commandCenter.cc_upgrade_ap_by_level`) |
| **Platzieren (Neubau)** | Errichtungskosten + 25 Rg für Stufe 1, in einer Zahlung beim Platzieren, dazu 1 AP (zählt schon für Stufe 1); Ausbau 0→1 danach nur AP |
| **CC-Levelup-Kosten** | Ziel-Level × 30 Rg (Lv2/3/4/5 = 60/90/120/150 Rg, `cc_upgrade_regolith_per_level`) |
| **Reparatur je Klick (Gebäude)** | 1 AP → +3 SP (`game.repair.sp_per_click` = 3), dazu 1 Rg je wiederhergestelltem SP (`regolith_per_sp` = 1); fehlen weniger als 3 SP, nur diese (und deren Rg) — der AP bleibt. CC und Harvester: nur AP. Fahrzeuge: siehe 7b |
| **Regolith-Startbestand** | 300 Rg (`game.onboarding.start_regolith`, T9-Kalibrierung 2026-10-02: Phase-1-Ende Median Sol ~17–18, vorher 370 → Sol ~12–13) |

---

## 4. Gebäude: Decay-Raten & Status-Points

Decay-Rate = **Status Points pro Tick** verloren. Wohnraumverlust beschleunigt den Verfall nicht (A14, 2026-09-24). Level-Down endet bei Stufe 1 (`levelDown()`), ein platziertes Gebäude verfällt nie auf Stufe 0.

| Gebäude | Klasse | Decay-Rate | Max SP | Sol bis Stufenverlust |
|---|---|---|---|---|
| Kommandozentrale | Robust | 0.40 | 20 | ~50 Sol |
| Wohnhabitat | Robust | 0.40 | 20 | ~50 Sol |
| Harvester | Beansprucht | 0.80 | 20 | ~25 Sol |
| Agrardom | Standard | 0.60 | 20 | ~33 Sol |
| Analytik-Labor | Beansprucht | 0.80 | 20 | ~25 Sol |
| Cantina | Beansprucht | 0.80 | 20 | ~25 Sol |
| Hangar | Standard | 0.60 | 20 | ~33 Sol |
| Krankenstation | Beansprucht | 0.80 | 20 | ~25 Sol |
| Religiöse Stätte | Fragil | 1.20 | 20 | ~17 Sol |
| Kolonialdenkmal | Robust | 0.40 | 20 | ~50 Sol |
| Leitstelle | Standard | 0.60 | 20 | ~33 Sol |
| Uplink-Station | Standard | 0.60 | 20 | ~33 Sol |
| Handelsposten | Standard | 0.60 | 20 | ~33 Sol |

---

## 5. Berater (Advisors): Hire-Kosten & AP-Beiträge

### Hire-Kosten (Rang 1)
| Typ | Key | Hire-Kosten | Fach-Deckel auf |
|---|---|---|---|
| Baumeister | `engineer` | 300 Cr | Ausbau je Gebäude |
| Analytiker | `scientist` | 400 Cr | Forschung je Kenntnis |
| Raumfahrer | `pilot` | 500 Cr | Hangar-Training |
| Konsul | `trader` | 350 Cr | — (Handelsvorteil, 7a) |

Alle Berater zahlen in denselben AP-Pool ein. Höchstens 4 Berater (`game.advisor.max_slots`), ein Platz je CC-Stufe.

### Rank-Progression
| Rang | Active-Ticks Threshold | Pool-AP/Tick (`ap_per_rank`) | Fach-Deckel (`cap_bonus_per_rank`) | Upkeep Cr/Tick | Promotion Cost |
|---|---|---|---|---|---|
| Rang 1 | — | +1 AP | +1 | 10 Cr | — |
| Rang 2 | 15 Ticks | +2 AP | +2 | 25 Cr | 150 Cr |
| Rang 3 | 45 Ticks | +3 AP | +3 | 35 Cr | 250 Cr |

> **Werte sind je Rang, nicht kumulativ zu addieren** (Owner 2027-01-02, auf Probe: Rang = Pool-AP = Fach-Deckel; vorher Pool 1/1/2, Deckel 1/2/2).
> **Fach-Deckel** (`game.advisor.cap_bonus_per_rank`, `capBonus()`): Baumeister → Bau-Deckel (`game.build.ap_cap_per_sol`), Analytiker → Labor-Deckel (`game.knowledge_ap_cap_per_sol`), Raumfahrer → Training-Deckel (`path_depth.training_ap_cap_per_sol`); Konsul ohne Deckel. Nicht verfügbarer Berater (Sanktion) = +0. Wirksamer Deckel = `base` (je 1) + Fach-Deckel = 1 / 2 / 3 / 4 (ohne / Rang 1 / 2 / 3).

> **Unterhalt**: je Sol, nach den passiven Einnahmen (GDD §12); fehlende Credits werden Nexus-Schuld.
> **Beförderung**: einmalige Kosten beim Erreichen des Rangs.

---

## 6. Kenntnisse (7): Levelup-Kosten & Effekte

Jede Kenntnis hängt an genau einem eigenen Gebäude (Stufe 1 reicht); das Analytik-Labor ist keine Voraussetzung, sondern senkt die AP (Abschnitt 20). Keine Credits-Kosten, kein Verfall.

| Kenntnis | Gebäude | Levelup-AP (Lv1→5) | Σ AP | Trust/Lv | Effekt |
|---|---|---|---|---|---|
| **construction** | Kommandozentrale | 8/11/14/18/21 | 72 AP | 0 | Gebäude-Levelup-AP: Lv2 −1, Lv4 −1 (Σ −2 AP, `ap_cost_reduction_per_lv`), nur auf Levelups ≥ `game.min_discountable_cost_ap` (6): CC, Fokus-Gebäude ab Ziel-Lv2, übrige Gebäude ab Ziel-Lv3 |
| **cartography** | Hangar | 8/11/14/18/21 | 72 AP | 0 | ab Lv2: Missionen mit Entfernung ≥ 3 kosten −1 AP (`mission_ap_reduction`, Untergrenze `game.action_min_cost_ap` = 1); ab Lv4: erste Erkundung je Sol kostenlos (`free_explore_from_level`) |
| **geology** | Harvester | 8/11/14/18/21 | 72 AP | 0 | Harvester +3/+3/+2/+2/+2 Rg/Sol |
| **agronomy** | Agrardom | 8/11/14/18/21 | 72 AP | +1 | Agrardom +1/+2/+2/+1/+1 Or/Sol |
| **health** | Krankenstation | 8/11/14/18/21 | 72 AP | +2 | Krankheitswellen-Risiko −3/−5/−5/−4/−3% |
| **trade** | Cantina | 8/11/14/18/21 | 72 AP | 0 | Cantina-Angebote +0/+1/+1/+0/+0; Handelsvorteil-Preisbonus (alle 3 Kanäle) +2/+3/+3/+2/+2% (Σ12%); Cantina-Verhandlung-Erfolgschance +1/+2/+2/+2/+1%-Punkte (Σ8%-Punkte, nur mit Konsul). Kein Bau-Rabatt auf AP mehr (A13, 2026-09-20 — vorher Σ15% additiv mit construction, gestrichen: Handel wirkt auf Preise/Angebote/Verhandlung, nicht auf Bauprojekte). |
| **defense** | Leitstelle | 8/11/14/18/21 | 72 AP | +1 | Sturm-Risiko −3/−5/−5/−4/−3% |

> **Rabatt-Regel** (`game.ts`, AP-Skala §5.1): alle AP-Rabatte absolut und additiv. `min_discountable_cost_ap` = 6 (dauerhafte Rabatte nur auf Kosten ≥ 6 AP), `project_min_cost_ap` = 2 (Untergrenze Projekte/Levelups nach Rabatt), `action_min_cost_ap` = 1 (Untergrenze Handlungen/Missionen). Einmal-Gutscheine (Vesper/Aldra) ignorieren `min_discountable_cost_ap`, respektieren aber die Untergrenze. Labor-Rabatt auf Kenntnisse: Abschnitt 20.
> **Sol je Kenntnis** (gerechnet aus Kosten ÷ Deckel): Lv1–5 bei Deckel 1 / 2 / 3 / 4 = Σ 72 / 37 / 25 / 20 Sol.

> **CC-Level Gate**: Lv4 & Lv5 knowledge erfordern CC Lv4 bzw. Lv5
> **Wohnraum**: Kenntnisse geben keine Kolonisten (Abschnitt 10).

---

## 6b. Pfad-Vertiefung (T41, vorläufig)

Alle Werte Platzhalter (Owner 2026-10-24), nicht per Bot gemessen. Quelle: `game/src/data/config/path_depth.ts`. Die Stufen gelten je Lauf.

| Art | AP für Stufe 1/2/3/4/5 | Σ AP | Deckel-Gebäude |
|---|---|---|---|
| Missionsfamilie (Hangar „Training“) | 3/5/6/8/10 | 32 | Hangar |
| Figur (Cantina „Beziehung pflegen“) | 1/3/5/7/9 | 25 | — (Gesprächslängen nach Cantina-Stufe) |

Gerechnete Sol (Kosten ÷ Tagesmaximum, ohne Übertrag): Training Lv1–5 bei Deckel 1 / 2 / 3 / 4 = Σ 32 / 17 / 12 / 10 Sol. Figur bekannt (Stufe 2) / vertraut (3) / brüderlich (5) mit 1 AP je Sol = 4 / 9 / 25 Sol, mit 2 AP je Sol (Cantina 3) = 3 / 6 / 15 Sol, jeweils nur an Solen, an denen die Figur da ist.

- **Gebäude-Deckel** (`path_depth.building_gate`, nur Missionsfamilien): Stufe 1–2 ab Hangarstufe 1, Stufe 3–4 ab 2, Stufe 5 ab 3. Figuren haben seit 2026-11-13 keinen Gebäude-Deckel mehr.
- **Hangar-Ertrag:** Faktor 1 + 0,05 × Familienstufe auf skalierbare Belohnungstypen.
- **Familien:** exploration, salvage, supply, trade, protection (Zuordnung in `game/src/data/config/path_depth.ts`).
- **Training-Sol-Limit** (T43-G2, `path_depth.training_ap_cap_per_sol.base` = 1 + Fach-Deckel des Raumfahrers +1/+2/+3, also 1 / 2 / 3 / 4; `null` schaltet aus): je Familie und Sol, Tageszähler `training:<Familie>`; Fehlercode `training_ap_cap`. Im Hangar gibt es keine zweckgebundenen Bonus-AP, daher keine Ausnahme.
- **Freischaltung nach Hangarstufe** (T43-G3, `path_depth.family_unlock_hangar_level`, **Platzhalter**, Designer-Annahme vom Owner bestätigt): exploration und salvage ab Stufe 1, supply und trade ab 2, protection ab 3; Fehlercode `training_locked`. Zusätzlich gilt weiter der Gebäude-Deckel je Familienstufe.
- **Cantina:** Investition, wenn die Figur im Lauf getroffen wurde oder heute in der Cantina sitzt (Tomas immer; seit 2026-11-13, `presence.ts`: Gast-Angebote auf den Hotspots, Wette/Auktion, Story-Begegnung, Anliegen, Informations-Begegnung). Das erste Gespräch legt die Beziehung an.
- **Cantina-Besetzung (T60, 2026-11-20):** neben Tomas `game.bar.guests_per_sol` = 1–3 Figuren pro Sol (Anzahl je Sol gewürfelt), der Reisende Händler zuerst, Rest Zufall; gespeichert je Sol (`cantina.cast` im Spielstand), damit niemand nachrückt. Die Angebotszahl je Cantina-Stufe (`level_max_concurrent`) gilt weiter für die Erzeugung; Angebote von Figuren außerhalb der Besetzung sind an diesem Sol nicht sichtbar und nicht annehmbar. Nicht gemessen.
- **Vertraute kommen öfter (Owner 2026-12-30):** Mit 50 % Chance je Sol sitzt zusätzlich eine Figur ab Beziehungsstufe 2 ohne Anlass da (`game.bar.friend_visit`: `chance_pct` 50, `min_level` 2). Tomas zählt nicht mit, höchstens eine je Sol, eigener Platz neben `guests_per_sol`.
- **Tomas' Rat-Rhythmus** (AP-Skala 2026-11-13 §6, ersetzt `ap_bonus_by_relationship_level` und `interaction_cooldown_ticks`): jeder Rat = `game.bartender.ap_bonus` = 1 zweckgebundener Bonus-AP; die Beziehungsstufe bestimmt den Abstand (`advice_every_sols_by_relationship_level`): Stufe 1/2 alle 3 Sol, Stufe 3/4 alle 2 Sol, Stufe 5 jeden Sol, gezählt ab dem letzten Rat (`talkToBartender()`). Stufe 0 („fremd“): kein Rat (Fehlercode `relationship_too_low`). Der Rat selbst kostet keine Pool-AP.
- Nur AP aus dem gemeinsamen Pool; Ausführung von Mission/Gespräch kostet unverändert.
- **Cantina-Gespräche, Variante C** (Owner 2026-11-13, `path_depth.conversation_options`): **ein Gespräch je Figur und Sol**, Länge wählbar: kurz (`short`) = 1 AP, lang (`long`) = 2 AP. Voller Preis immer (keine Kürzung); Fortschritt proportional zu den AP; kein Übertrag: Rest über der nächsten Beziehungsstufe verfällt, die API meldet je Länge die verfallenden AP (Warnchip + Hinweiszeile vor dem Klick, Ergebnis- und Protokollzeile danach). Namen je Länge aus einem Pool (`data/lang/*.json` (`pathdepth`) → `conversation_names`), pro Sol rotierend.
- **Gesprächslängen nach Cantina-Stufe** (`path_depth.conversation_option_cantina_level`): kurz ab Cantina-Stufe 1, lang ab 3. Fehlercode `conversation_option_locked` (mit `requires_cantina_level`); gesperrte Länge zeigt eine Figurenzeile aus `data/lang/*.json` (`pathdepth`) → `option_locked_lines.<Figur>` (Fallback `default`), pro Sol rotierend.
- **Gesprächs-Deckel** (`path_depth.conversation_ap_cap_per_sol.base` = 2, Owner 2026-11-13 „höchstens 2“; `null` = Deckel aus, die Ein-Gespräch-Regel bleibt): AP je Figur und Sol, Tageszähler `conversation:<Figur>`; Länge über dem Deckel nicht wählbar; Fehlercode `conversation_ap_cap`. Kein Fach-Deckel-Bonus.

---

## 7. Fahrzeuge

| Fahrzeug | Preis (`nexus_cost`) | Lieferzeit (`nexus_delivery_ticks`) | Max SP | Verschleiß (`wear_per_sol`) | Hangar | Fundbergung (`find_salvage`) |
|---|---|---|---|---|---|---|
| **Drohne** | 300 Cr | 1 Sol | 20 | 1,5 SP/Sol | Lv1 | eine Ladung, sofort zurück (`load`) |
| **Cargo Rover** | 500 Cr | 2 Sol | 20 | 1,0 SP/Sol | Lv2 | ganzer Fund, nächster Sol (`all`) |
| **Patrol Rover** | 800 Cr | 3 Sol | 20 | 0,75 SP/Sol | Lv3 | nein |

> Fahrzeuge brauchen keine Kolonisten. Nexus-Kredit (Fahrzeug auf Schuld) ab CC Lv2 (`game.hangar.nexus_credit_min_cc_level`); ein geliefertes Fahrzeug ohne Bucht verfällt nach 5 Solen (`pending_decay_ticks`).

> **Hangar-Level = Fahrzeugklasse und Buchten**: Lv1 = Drohne, Lv2 = Cargo Rover, Lv3 = Patrol Rover; Stufe n öffnet n Buchten (Details 7b). Max SP = `game.ship_repair.max_status_points`.

---

## 7b. Hangar B1 (T30 Schritt 3)

**Eine Halle**, nicht zweimal platzierbar. Stufe n = Fahrzeugklasse n **und** n Buchten (Bucht 1–3). Das **Vorfeld** (Bucht 0) existiert ab Stufe 1, gehört nur der Geschenk-Drohne und zählt nicht als Bucht. Ein Fahrzeug ist inaktiv, wenn Hallenstufe < max(Klassenstufe, Bucht). Stufenkosten unverändert flat 25 Rg.

**Geschenk-Drohne:** Beim ersten Erreichen von Hangar Stufe 1 steht eine Drohne auf dem Vorfeld, ohne Credits und Schuld; einmal pro Lauf (`ensureGiftDrone()`, mit Protokoll-Eintrag).

| Fahrzeug-Reparatur (`game.ship_repair`) | Wert |
|---|---|
| Deckel (`max_status_points`) | 20 SP |
| Pro Klick (`sp_per_click` / `ap_per_click`) | +6 SP für 1 AP |
| Kosten | nur AP (kein Rg, keine Credits), je Fahrzeug über `bay` inkl. Vorfeld, keine passive Dock-Reparatur |

**Rückkehr-Garantie** (`dispatch()`): Start nur, wenn `SP − wear_per_sol × Flugsole > 0` (Flugsole = 2 × `sol_distance`, Fundbergung 1). Fehlercode `ship_too_worn`. Gilt für alle Missionen.

**Fundbergung** (`mission_find_salvage`, `findFlight.ts`): nur zu gescannten echten Funden, Fahrzeug Drohne oder Cargo Rover, kein Erfolgswurf (`roll` false), Schwierigkeit `normal` (zählt seit 2026-11-27 nicht mehr für `task_expedition_coverage`).

| Fahrzeug | bringt | Rückkehr | AP (`finds.flight.ap_cost`) | Organika (`finds.organika`) | Verschleiß |
|---|---|---|---|---|---|
| Drohne | eine Ladung (`finds.types.*.load`) | sofort | 1 | 1 | ein Sol (1,5 SP) |
| Cargo Rover | alles, was noch da ist | nächster Sol | 1 | 1 | ein Sol (1,0 SP) |

Jede Bergung kostet 1 Organika, auch von Hand; ohne Organika ist der Knopf der Fundkarte gesperrt und nennt den Grund. Preis und Dauer sind für alle Ringe und Fundgrößen gleich. Bei Rückruf bleibt der Fund bestehen und wieder Flugziel.

**Katalog-Änderungen:** `mission_find_salvage` neu. `mission_prospecting_flight` und `mission_deep_survey` (Signalvermessung) gestrichen, Zieltyp `signal_tile` und Belohnung `deep_scan` entfallen. `mission_supply_run` zahlt nur noch Organika (kein Regolith).

Welche Aktion für eine Fundkachel gilt (`game/src/api/colony.ts`; die Fundkarte zeigt genau eine Aktion plus Begründung):

| Zustand | Aktion | Grund (`find_reason_*`) |
|---|---|---|
| nicht gescannt | scannen | `unscanned` |
| Fehlalarm | keine | `false` |
| Flug unterwegs | keine | `in_flight` |
| Cargo Rover bereit, mehr als eine Ladung übrig | Fahrt (ganzer Fund) | `freighter` |
| Drohne bereit | Flug (eine Ladung) | `drone` |
| kein Fahrzeug bereit (unterwegs, zu verschlissen, Bucht inaktiv) | Bergung von Hand | `self_no_ship` |
| kein Hangar | Bergung von Hand | `self` |

**Kennzahlen** (`game/bot/report.ts`, informativ): K12 = Anteil Pool-Rg über Fahrzeug (`regolith_sources.find_flight` / Pool gesamt). K16 und K17 (Wartesole, gesperrte Funde) entfielen am 2026-12-29 mit den Sperren. Dazu Reparatur-AP Sol 4–12 und bis Sol 25 (Information neben K4).

---

## 7a. Handel & Konsul (A13, `trade.ts`)

**Handelsvorteil-Kanäle** (`tradeAdvantage()`) — additive Quellen, nie multipliziert:

| Kanal | Quellen | Wirkung |
|---|---|---|
| `bar` (Cantina) | Konsul-Rang + Handelsposten (Stufe ≥1) + `trade`-Kenntnis | mehr Ware auf der Get-Seite |
| `merchant` (Corvans Sonderinventar) | Handelsposten (Stufe ≥2) + `trade`-Kenntnis (kein Konsul) | Preisnachlass |
| `nexus` (Direktimport-Preis) | Handelsposten (Stufe ≥3) + `trade`-Kenntnis (kein Konsul, F5) | Preisnachlass |

Stiller Deckel (nie im UI erklärt, `game.bar.trade_terms.silent_cap`): `bar` 60%, `merchant` 60%, `nexus` 25%.

**Konsul-Rang-Rabatt im `bar`-Kanal** (`game.bar.trader_discount`): Rang 0 → 0%, Rang 1 → 10%, Rang 2 → 20%, Rang 3 → 30%.

**Cantina-Verhandlung** (`negotiate()`, `negotiateChance()`, `game.bar`):
- `ap_cost_negotiate` = 1 (gleich `ap_cost_accept` = 1; Cantina-Begegnung annehmen `bar.encounter.ap_cost_accept` = 1)
- `negotiate_success_chance` je Konsul-Rang: 0 → 0%, 1 → 60%, 2 → 65%, 3 → 70%; zzgl. `knowledge.trade.negotiate_chance_bonus_per_lv` (Σ8%-Punkte bei Lv5), gedeckelt bei `negotiate_chance_max` = 95%
- `negotiate_bonus` (additiver Aufschlag auf die Get-Seite bei Erfolg): konstant 20% ab Rang 1
- Jeder Verkauf gegen Credits (Corvans Organika-Lose, Regolith an Gäste) ist Festpreis: kein Handelsvorteil, keine Verhandlung (`trade_terms.fixed_price_offers`)

**Rangskalierte Fahrzeugverhandlung im Hangar** (`requestShip()`, `game.hangar.consul_ap_discount`): Credits-Nachlass pro investiertem Verhandlungs-AP je Konsul-Rang — Rang 1 → 150 Cr/AP, Rang 2 → 180 Cr/AP, Rang 3 → 210 Cr/AP (×3 mit der AP-Skala, Credits-Nachlass je Verhandlung gleich). Risikofrei (kein Fehlschlag), 0 ohne verfügbaren Konsul.

**Marktbericht** (`game.merchant`): Vorlauf für Corvans nächsten Besuch je Konsul-Rang (`forecast_sols`) — Rang 0 → keine Ankündigung, Rang 1 → 1 Sol, Rang 2 → 2 Sole, Rang 3 → 3 Sole. Ab `forecast_inventory_min_rank` = 3 zusätzlich die Sonderinventar-Kategorien des kommenden Besuchs (nicht die Alltagsgeschäft-Lose).

**Regolith→Credits-Verkauf (T10, 2026-09-28 Owner-Entscheidung):** die anonyme Gästerotation (nicht Corvan) generiert pro Gast-Slot mit `game.bar.regolith_sell_offer_chance_pct` = 12% statt eines normalen Tausch-Angebots ein seltenes Regolith→Credits-Verkaufsangebot (`cantina.ts`). Preis: `base_prices[Regolith]` (15) ± `price_variance` (±20%). Corvans strukturierte Sell-Lots (`game.merchant.commodity`) bleiben unverändert auf Organika beschränkt — dieser Kanal ist bewusst separat und läuft ausschließlich über die generische Gästerotation.

**Grundpreise** (`game.bar.base_prices`, Owner 2026-12-28; Corvans Einkaufslose und Tauschgäste): Regolith 15 Cr, Organika 45 Cr, Werkstoffe 135 Cr je Einheit, also 9 Regolith = 3 Organika = 1 Werkstoff. Corvan kauft Organika für 30 Cr je Einheit (`merchant.commodity.sell_price_per_unit`).

**Cantina-Begegnungen und Anliegen mit Rohstoffen** (`game.bar.encounter`, `game.bar.concern`):

| Figur | Cantina I | II | III |
|---|---|---|---|
| Voss: Organika → Credits | 10 → 150 | 15 → 225 | 20 → 300 |
| Zara: Regolith → Credits, Chance 45 % | 30 → 330 | 40 → 440 | 50 → 550 |
| Kurzzeit-Kontrakt: Credits je Sol, 3 Sole | 16 | 24 | 32 |
| Maret: geschenkte Werkstoffe | 8 | 9 | 10 |

Namenlose Gestalt (2 AP, Chance 35 %, unabhängig von der Stufe): 4 Werkstoffe → 900–1.100 Cr.

**Nexus-Import** (Uplink-Station ab Lv1, `game.economy`; Preise vor dem `nexus`-Nachlass): Werkstoffe 200 Cr je Einheit, sofort. Regolith 25 Cr und Organika 60 Cr je Einheit, Lieferzeit 5 / 4 / 3 Sol bei Uplink Lv1 / 2 / 3.

---

## 8. Missionen: Belohnungen

Credit-Belohnungen am 2026-09-30 verdoppelt (Owner, `task_credit_reserve`: Credits sollen über Missionen und Ereignisse entstehen).

### Drohne
| Mission | Sol-Distanz | Organika-Kosten | **Belohnung** |
|---|---|---|---|
| `mission_courier_run` | 1 | 3 Or | 180 Cr |
| `mission_recon_flight` | 1 | 3 Or | 2 Tiles reveal |
| `mission_data_sweep` (Cart Lv1+) | 3 | 9 Or | 3 Research AP |
| `mission_long_range_expedition` (Cart Lv3+) | 5 | 15 Or | 700–1100 Cr / 8–12 Wk / 30–45 Rg (1 pick) |

### Drohne / Cargo Rover
| Mission | Sol-Distanz | Organika-Kosten | **Belohnung** |
|---|---|---|---|
| `mission_find_salvage` (gescannter Fund) | keine | 1 Or + 1 AP pauschal (`finds.organika`, `finds.flight.ap_cost`) | Drohne eine Ladung, Cargo Rover ganzer Fund, kein Wurf — siehe 7b |

### Cargo Rover
| Mission | Sol-Distanz | Organika-Kosten | **Belohnung** |
|---|---|---|---|
| `mission_supply_run` | 1 | 3 Or | 10 Or (nur Organika, T30: kein Regolith mehr) |
| `mission_trade_convoy` (Trade Lv1+) | 3 | 9 Or | 520 Cr + Trade Success (+1 Vertrauen) |
| `mission_aid_transport` | 2 | 6 Or + 10 Or extra | 180 Cr + Encounter Won (+1 Vertrauen) |

### Cargo Rover / Patrol Rover
| Mission | Sol-Distanz | Organika-Kosten | **Belohnung** |
|---|---|---|---|
| `mission_salvage_sweep` (Constr Lv1+) | 4 | 12 Or | 6–10 Wk |

### Patrol Rover
| Mission | Sol-Distanz | Organika-Kosten | **Belohnung** |
|---|---|---|---|
| `mission_escort_convoy` | 3 | 9 Or | 560 Cr |
| `mission_perimeter_patrol` (Def Lv1+) | 3 | 9 Or | 440 Cr + Encounter Won (+1 Vertrauen) |

> **Dispatch-AP** (`missions.ap_by_distance`): Entfernung 1/2/3/4/5 = 1/1/2/3/3 AP (jenseits der Tabelle der letzte Wert); `cartography` ab Lv2 −1 AP ab Entfernung 3 (Untergrenze 1), siehe Abschnitt 6.
> **Organika-Kosten** (Provisions): Entfernung × 3 Or; bei Missionen mit Kenntnis-Voraussetzung je Stufe über der verlangten −1 Or pro Sol Entfernung (mindestens 1)
> **Dispatch Anforderung**: Rückkehr-Garantie (`SP − Verschleiß × 2 × Distanz > 0`, Fehlercode `ship_too_worn`), siehe 7b

---

## Hangar-Missionen: Schwierigkeit

Werte aus `game/src/data/config/game.ts` → `missions.difficulty` (Platzhalter-Größenordnung, Nachjustierung nach Playtest, siehe GDD §8b).

| Stufe | Basis-Erfolgschance | Reward-Multiplikator |
|---|---|---|
| easy | 85% | ×0.7 |
| normal | 70% | ×1.0 |
| hard | 60% | ×1.4 |

| Globaler Wert | Wert |
|---|---|
| Pilot-Rang-Bonus (pro Raumfahrer-Rang) | +5% |
| Kenntnis-Bonus (pro Level über Gate) | +3% |
| Chance-Cap | 95% |
| Hard-Fail-Extra-Wear (nur Stufe "hard") | 1.0 SP |

### Mission → Schwierigkeitsstufen

Aus `game/src/data/config/missions.ts` → `catalog[*].difficulties`. Jede Mission bietet zwei der drei Stufen zur Wahl; die Fundbergung hat nur eine.

| Key | Name | Fahrzeug | Verfügbare Stufen |
|---|---|---|---|
| `mission_courier_run` | Botenflug | Drohne | easy / normal |
| `mission_recon_flight` | Erkundungsflug | Drohne | easy / normal |
| `mission_data_sweep` | Datensammelflug | Drohne | normal / hard |
| `mission_long_range_expedition` | Fernexpedition | Drohne | normal / hard |
| `mission_find_salvage` | Fundbergung | Drohne o. Cargo Rover | normal (kein Wurf) |
| `mission_supply_run` | Versorgungsfahrt | Cargo Rover | easy / normal |
| `mission_trade_convoy` | Handelsfahrt | Cargo Rover | normal / hard |
| `mission_aid_transport` | Hilfsgütertransport | Cargo Rover | easy / normal |
| `mission_salvage_sweep` | Trümmerbergung | Cargo Rover o. Patrol Rover | normal / hard |
| `mission_escort_convoy` | Konvoi-Begleitung | Patrol Rover | normal / hard |
| `mission_perimeter_patrol` | Umkreis-Patrouille | Patrol Rover | normal / hard |

---

## 9. Action Points (AP)

### Base & Advisor-Bonus
| Quelle | AP/Tick |
|---|---|
| **Base (Colony)** | 4 AP (1 shared pool, `game.ap.base`) |
| **Advisor Rang 1** | +1 AP |
| **Advisor Rang 2** | +2 AP |
| **Advisor Rang 3** | +3 AP |
| **Vertrauens-AP** | −2 / −1 / 0 / +2 / +3 je Stufe (Abschnitt 14) |
| **Krankheitswelle** | −1 AP für 5 Sol (`game.encounter.plague.debuff_sols`; `game.encounter.plague.ap_reduction`; 0 bei Devas Drill-Puffer) |

Pool = `max(0, base + Σ Berater + Vertrauens-AP − Krankheitswellen-AP)` (`apTotal()`, alle Summanden einzeln ausgewiesen). Sol 0 (Baumeister R1): 5; Phase-1-Ende (2 × R1): 6; **Maximum** 4 + 4 × 3 + 3 (Euphorisch) = 19 AP/Tick theoretisch.

### Deckel je Ziel und Sol
| Ziel | `base` | + Fach-Deckel | wirksam ohne / R1 / R2 / R3 |
|---|---|---|---|
| Gebäude-Instanz (`game.build.ap_cap_per_sol`) | 1 | Baumeister | 1 / 2 / 3 / 4 |
| Kenntnis (`game.knowledge_ap_cap_per_sol`) | 1 | Analytiker | 1 / 2 / 3 / 4 |
| Missionsfamilie-Training (`path_depth.training_ap_cap_per_sol`) | 1 | Raumfahrer | 1 / 2 / 3 / 4 |
| Figur-Gespräch (`path_depth.conversation_ap_cap_per_sol`) | 2 | — | 2 (ein Gespräch je Sol) |

### AP-Kosten
| Aktion | Kosten (AP, gemeinsamer Pool) | Config |
|---|---|---|
| Ausbaustufe Fokus-Gebäude, Ziel-Lv1–5 | 5/7/9/11/13 (`construction` wie unten) | `game.build.focus_building_ap` |
| Ausbaustufe übrige Gebäude, Ziel-Lv1–3 (außer CC, Denkmal) | 4/5/6 (`construction` −1 ab Lv2, −2 ab Lv4, erst ab 6 AP) | `ap_for_levelup` (`reference.json`), `game.build.levelup_ap_step` |
| Kolonialdenkmal | 8 | `ap_for_levelup` (`reference.json`) |
| CC Ziel-Lv2/3/4/5 | 8/12/16/20 (`construction` −1 ab Lv2, −2 ab Lv4) | `buildings.commandCenter.cc_upgrade_ap_by_level` |
| Kenntnis-Levelup Lv1–5 | 8/11/14/18/21 (Labor −1 ab Lv3, −2 ab Lv5) | `knowledge.*.levelup_costs` |
| Training Lv1–5 | 3/5/6/8/10 | `path_depth.levelup_ap.mission_family` |
| Beziehungsstufe 1–5 | 1/3/5/7/9 | `path_depth.levelup_ap.character` |
| Gespräch kurz / lang | 1 / 2 (lang ab Cantina 3) | `path_depth.conversation_options` |
| Feld erkunden Ring 1/2/3/4 | 1/1/2/3 (Default 1); ab `cartography` Lv4 erste Erkundung je Sol 0; Lenn-Gutschein 0 | `game.colony.explore_cost_per_ring` |
| Bauplatz | nur erkundetes freies Feld der Koloniezone; der Ausbau der Kommandozentrale deckt neue Felder auf; Gefahrenzone gesperrt, höchstens 2 in der voll ausgebauten Zone | `game.colony.zone_hazards_max` |
| Tiefenscan | 1; ab Uplink-Station Lv2 erster Scan je Sol 0 | `game.finds.scan_ap`, `free_scan_uplink_level` |
| Bergung von Hand klein/mittel/groß | 2/3/3 je Ladung, dazu 1 Organika | `game.finds.types.*.ap` |
| Fundbergung | 1 | `game.finds.flight.ap_cost` |
| Gebäude vor dem Sturm sichern | 1 je Gebäude, höchstens 2 je Sol | `game.encounter.secure` |
| Mission (Entfernung 1–5) | 1/1/2/3/3 | `missions.ap_by_distance` |
| Harvester-Umzug | 1 je Hex | `game.harvester.relocate_ap_per_hex` |
| Reparatur Gebäude / Fahrzeug | 1 je Klick → 3 / 6 SP | `game.repair.sp_per_click`, `game.ship_repair` |
| Handel annehmen / verhandeln | 1 / 1 | `game.bar.ap_cost_accept`, `ap_cost_negotiate` |
| Cantina-Begegnung annehmen | 1 | `game.bar.encounter.ap_cost_accept` |
| Anliegen | 1; Dax (Schmuggler) und namenlose Gestalt 2 | `game.bar.concern.ap_cost` |
| Tomas' Rat | 0 (gibt 1 Bonus-AP) | `game.bartender` |

### Bonus-AP (zweckgebunden, außerhalb der Deckel)
| Quelle | AP | Config |
|---|---|---|
| Tomas' Rat | 1 je Rat (Rhythmus siehe 6b) | `game.bartender.ap_bonus` |
| Sarka (Anliegen Mechanikerin) | 2 | `game.bar.concern.mechanic.ap_bonus` |
| Deva / Lenn (Kenntnis-Schub) | 5 | `game.bar.information_pool.*.knowledge_boost_ap` |
| Daten-Sweep | 3 | `missions.catalog.mission_data_sweep.reward.research_ap` |
| Händler AP-Paket (hebt das Tageslimit der Kenntnisse um dieselbe Zahl, seit 2026-12-30) | 7 (800 Cr) | `game.merchant.items.*.ap_amount` |

### Rabatte und Gutscheine (absolut)
| Quelle | Wirkung | Config |
|---|---|---|
| Vesper (Anliegen) | −2 AP auf die nächste abgeschlossene Ausbaustufe, ohne Ablauf | `game.bar.concern.information_broker.discount_ap` |
| Aldra (Anliegen) | −1 AP, verfällt nach 10 Sol | `game.bar.concern.founder` |
| Sorel (Nachfragen) | nächste 2 Sicherungen vor einem Sturm 0 AP, ohne Ablauf | `game.bar.story_encounter.help.preacher` |
| Aldra (Nachfragen) | nächste 2 Gebäude-Reparaturen 0 AP (Regolith bleibt), ohne Ablauf | `game.bar.story_encounter.help.founder` |
| Die Fremde (Nachfragen) | nächste Mission gelingt zu 100 % (nur mit Fahrzeug) | `game.bar.story_encounter.help.stranger` |
| Bedingung für alle drei | ab Beziehungsstufe 1, je Gespräch 1 zu 3 (`stories` 2), je Figur einmal im Run | `game.bar.story_encounter.help` |
| Untergrenzen | Projekte ≥ 2, Handlungen ≥ 1; dauerhafte Rabatte nur ab 6 AP Grundkosten | `game.project_min_cost_ap`, `action_min_cost_ap`, `min_discountable_cost_ap` |

---

## 10. Kolonisten (Supply-Cap-Formel)

`supplyCap()` in `economy.ts`, Anzeige `supplyBreakdown()` in `game/src/api/shell.ts`:

```
Cap = min(
  CC-Beitrag (flach, sobald CC-Stufe ≥ 1)
  + Σ(Stufen aller Wohnhabitat-Instanzen) × Wohnhabitat-Wert
  , game.supply.cap_max
)
CC-Stufe 0 → Cap = 0
```

### Supply-Cap-Quellen

| Quelle | Rechnung | Config-Key | Wert |
|---|---|---|---|
| Kommandozentrale | flach, unabhängig von der Stufe (nur Stufe ≥ 1) | `buildings.commandCenter.supply_cap` | 10 |
| Wohnhabitat | Stufe × Wert, über alle Instanzen summiert (max. 6 × Stufe 3 × 8 = 144) | `buildings.housingComplex.supply_cap` | 8 je Stufe |
| Hard-Cap | Deckel über alles | `game.supply.cap_max` | 200 |

**Beispiel Start (CC Lv1, 1× Wohnhabitat Lv1)**:
- CC: 10 (flach)
- Wohnhabitat: 1 × 8 = 8
- Zusammen: 18 Kolonisten

### Belegung (Arbeitsplätze)

`workplaces()` und `freeSupply()` in `economy.ts`:

```
Arbeitsplätze = Σ(Stufe × supply_cost)                             für Gebäude mit Stufe ≥ 1
              + Σ(supply_cost)                                     für platzierte Gebäude auf Stufe 0 (Reserve)
freies Supply = Cap − Arbeitsplätze
```

Bau-Gate: Platzieren und Ausbau n → n+1 (n ≥ 1) erfordern `freies Supply ≥ supply_cost`. Ausbau 0 → 1 wird nie geprüft (Reserve). Ausgenommen: CC, Wohnhabitat, erster Harvester (ungeprüft, reserviert aber).

---

## 10a. Wohnraumverlust / Unterbesetzung (A14, Option A2)

Kein eigener Config-Block; Logik in `staffingShare()` (`tick.ts`) und `colonistsOverview()` (`game/src/api/shell.ts`). Vertrauens-Konfiguration (Profile, Ereignis-Deckel): Abschnitt 13/14.

```
Arbeitsplätze  = siehe Abschnitt 10 (inkl. Reserve)
Kolonisten     = gespeicherter Cap (Kommandozentrale + Wohnhabitate), gilt sofort bei Abschluss und bei Wohnraumverlust
beschäftigt    = min(Kolonisten, Arbeitsplätze)
frei           = Kolonisten − beschäftigt
unbesetzt      = max(0, Arbeitsplätze − Kolonisten)
Personalanteil = beschäftigt / Arbeitsplätze   (1,0 solange nichts unbesetzt ist; wirkt nur auf Regolith-/Organika-Produktion)
food_need      = floor(beschäftigt / game.food.supply_per_eater)   (T43-G7: supply_per_eater = 1 → food_need = beschäftigt)
```

Kein gespeicherter Zustand, keine Frist, keine Abwanderung, kein „Wegschicken". Wohnraumverlust (Verfall, Sturm, Rückbau) senkt die Kolonisten im selben Moment; das Bau-Gate (freies Supply, Abschnitt 10) bleibt zu, bis wieder genug freie Kolonisten da sind. Tick-Reihenfolge: Decay → Produktion → Verpflegung → Begegnungen → Supply-Cap → Vertrauen.

---

## 11. Credits: Passive Income

Alle Werte Cr/Tick, angewendet nach der Produktion.

| Quelle | Bedingung | Wert |
|---|---|---|
| **Nexus-Subsidy** | CC > 0 | 50 Cr/Tick |
| **Relay-Bonus** | Uplink-Station je Level | 45 Cr/Tick × Uplink-Lv |

Konsul-Handelsvertrag (bedingungsloses Dauereinkommen) entfernt (2026-09-09, F3/A22) — Pfad-Paritätsverletzung, kein Ersatz geplant.

---

## 12. Credits: Kosten

| Aktion | Betrag |
|---|---|
| Advisor Hire (Rang 1) | je Typ: 300–500 Cr |
| Advisor Rank 1 → 2 Promotion | 150 Cr (einmalig) |
| Advisor Rank 2 → 3 Promotion | 250 Cr (einmalig) |
| Advisor Upkeep (Rang 1–3) | 10/25/35 Cr/Tick (laufend) |

---

## 13. Vertrauens-Ereignisse (`game.trust.events`)

Stand T59 (2026-11-14, Skala 0–100, Werte gegenüber der alten Skala halbiert). Beträge wirken nach ihrem Profil (`game.trust.event_profile`, Standard `instant` = genau ein Sol).

| Ereignis (Key) | Betrag | Auslöser |
|---|---|---|
| `building_level_up` | +1 | jede abgeschlossene Ausbaustufe |
| `research_level_up` | +1 | jede abgeschlossene Kenntnisstufe |
| `trade_success` | +1 | Handel erfolgreich (auch Belohnung `mission_trade_convoy`) |
| `well_fed` | +1 | in diesem Sol Organika-Vorrat ≥ Bedarf |
| `encounter_won` | +1 | Begegnung abgewehrt / Schutz- oder Hilfsmission erfolgreich |
| `encounter_lost` | −2 | Begegnung beschädigt (33–65 % SP) |
| `colony_threatened` | −3 | Sturm trifft ein Gebäude kritisch (< 33 % SP) oder eine Krankheitswelle bricht aus |
| `stipend_small` / `_medium` / `_large` | +1 / +2 / +3 | Kolonisten-Zulage für 100 / 300 / 600 Cr (`game.stipend.tiers`) |
| `story_concern_resolved` | +2 | Cantina-Anliegen (Sorel/Prediger) gelöst |
| `story_concern_failed` | −1 | Cantina-Anliegen gescheitert |
| `merchant_trust_boost` | +8, klingt ab | Händler-Item „Vertrauensschub“ (600 Cr, `game.merchant.items.trust_boost`), Profil `merchant_boost` |

**Heimatkanal** (`game.trust.home_channel`, seit 2027-01-01, gemessen in M56d): je Stufe der Uplink-Station +3 Vertrauen für 10 Sole, in dieser Zeit keine Relaisvergütung (45 Cr je Stufe und Sol). Danach klingt das Vertrauen über 5 Sole ab (Stufe 1: 3/2/2/1/1, Stufe 2: 5/4/3/2/1, Stufe 3: 8/6/5/3/2). Erneut möglich 10 Sole nach dem Ende.

**Entscheidungen für den Nexus** (`game.trust.nexus_credit`, T71, seit 2027-01-01): −3 Vertrauen je Fahrzeug auf Nexus-Kredit ab dem nächsten Sol bis zum Ende des Runs (vorher −3 für einen Sol). Jedes Fahrzeug zählt, auch zwei am selben Sol. Die Leitstelle mildert das nicht. Nicht gemessen, weil die Bots nie auf Kredit kaufen.

**Anfragen des Nexus** (`game.nexus_requests`, T71, seit 2027-01-01, noch nicht gemessen): in Phase 2 mit Ablauf von Sol 14, 30, 46 und 62, drei Sole Zeit für die Antwort. Der Seed bestimmt, welche der drei Arten zuerst kommt, dieselbe Art kommt nie zweimal hintereinander.

| Anfrage | Zusage: −3 Vertrauen bis zum Run-Ende | Absage: +1 Vertrauen bis zum Run-Ende (ohne Antwort 0) |
|---|---|---|
| Leitung (`relay`) | 10 Sole doppelte Relaisvergütung | 10 Sole keine Relaisvergütung, Heimatkanal gesperrt |
| Umladen (`delivery`) | 10 Sole Lieferung zum nächsten Sol | 10 Sole +3 Sole Lieferzeit, kein Fahrzeug auf Kredit |
| Gesundheitsakten (`supply`) | sofort 3 Werkstoffe und 10 Organika | 10 Sole +25 % auf alle Nexus-Preise |

Gebäude-Rückbau und Handel-blockiert lösen kein Vertrauens-Ereignis aus (keine Keys in Config).

**Stapel-Regel:** gleicher Key im selben Sol zählt nur einmal (stärkster gewinnt); derselbe Key in verschiedenen Solen addiert sich, solange die Nachwirkungen überlappen.

| Config-Key | Wert | Bedeutung |
|---|---|---|
| `game.trust.event_profiles` | `instant` [100]; `fade5` [100, 80, 60, 40, 20]; `merchant_boost` [100, 75, 63, 38, 25] | Prozent des Ereignisbetrags je Sol seit Auslösung (T40); `merchant_boost` ergibt aus +8 die Folge 8, 6, 5, 3, 2 |
| `game.trust.event_profile` | `merchant_trust_boost` → `merchant_boost`; alle anderen `instant` | `fade5` ist vorbereitet, aber keinem Ereignis zugewiesen (Messschritt offen) |
| `game.trust.event_cap` | aus (`null`) | Deckel auf den Gesamt-Ereignisanteil (±), Höhe nach Messung |
| `buildings.securityHub.trust_event_mitigation` | 1 | Leitstelle (Stufe ≥ 1): jedes negative Ereignis 1 Punkt näher an 0 (−3 → −2, −1 → 0), vor dem Profil; Hunger ausgenommen |

---

## 14. Vertrauen: Skala, Quellen, Stufen (T59)

```
Vertrauen = clamp(base + Σ Gebäude + Σ Kenntnisse + Ereignisse + Heimatkanal + Hunger − Heimweh ± Entscheidungen für oder gegen den Nexus, min, max)
          = clamp(50 + … , 0, 100)
```

Kein angesparter Bestand: jeden Sol neu berechnet (`trustBreakdown()`). Start = Grundwert 50. Keine Produktionswirkung mehr (Faktor-Tabelle entfällt, T59 Variante P0); Vertrauen wirkt nur über die AP der Stufe.

### Stufen (`game.trust.bands`, untere Grenze inklusive)
| Stufe (Key) | Spanne | AP auf den Pool |
|---|---|---|
| Aufruhr (`riot`) | 0–14 | −2 |
| Unruhig (`restless`) | 15–39 | −1 |
| Stabil (`stable`) | 40–59 | 0 |
| Zufrieden (`content`) | 60–79 | +2 |
| Euphorisch (`euphoric`) | 80–100 | +3 |

### Statische Quellen (je Stufe bzw. Einheit)
| Quelle | Config | Betrag | Maximum |
|---|---|---|---|
| Krankenstation (max 3) | `buildings.infirmary.trust_per_lv` | +3 | +9 |
| Cantina (max 3) | `buildings.bar.trust_per_lv` | +2 | +6 |
| Religiöse Stätte (max 1) | `buildings.temple.trust_per_lv` | +8 | +8 |
| Kolonialdenkmal (max 1) | `buildings.monument.trust_per_lv` | +10 | +10 |
| Leitstelle (max 3) | `buildings.securityHub.trust_per_lv` | +1 | +3 |
| Agronomie (max 5) | `knowledge.agronomy.trust_per_lv` | +1 | +5 |
| Gesundheit (max 5) | `knowledge.health.trust_per_lv` | +2 | +10 |
| Verteidigung (max 5) | `knowledge.defense.trust_per_lv` | +1 | +5 |

Übrige Gebäude und Kenntnisse: 0. Fahrzeuge und Berater sind keine Quelle.

### Hunger (`game.food`)
Strafe = −max(`hunger_base_malus`, min(gerundet Unversorgte / Bedarf × `hunger_share_malus`, hungrige Sole in Folge × `hunger_malus_per_sol`)). Obergrenze: ein Viertel unversorgt −15, die Hälfte −30, alle −60. Steigerung: höchstens −10 im 1. Sol, −20 im 2., −30 im 3. Endet mit dem ersten satten Sol.

### Heimweh (`game.trust.homesickness`)
−1 Vertrauen je volle 10 Sole der Mission (Sol 50: −5, Sol 100: −10). Geht nicht von selbst zurück.

### Schwellen
| Schwelle | Wert | Config |
|---|---|---|
| Niederlage | Vertrauen < 5 | `game.run.trust_fail_threshold` |
| Nexus-Warnung (einmalig) | < 15 | `game.run.trust_warning.nexus_warning` |
| Onboarding-Hinweis | < 40 (Eintritt Unruhig), frühestens ab Tick 5 | `game.onboarding.hint_trust_threshold`, `hint_trust_min_ticks` |
| Krankheitswelle über Vertrauen | < 15 (Aufruhr) | `game.encounter.plague.trust_below` |
| Kolonieblüte | Stufe ≥ Zufrieden, 12 Sole in Folge | `game.run.tasks.task_colony_prosperity` (`min_band` `content`) |
| Punktwertung | Vertrauen am Ende × 5 | `game.run.score_weights.trust_multiplier` |

Die Kopfzeilen-Farbe folgt der Stufe (`trust_chip_red` entfällt).

### Anzeige
Chip und Popup zeigen immer Stufenwort + AP-Wirkung und die Stufenleiste. Zahlen (Summe und Beträge der Quellen) nur mit Analytik-Labor Stufe ≥ 1; ohne Labor nur die Namen der gerade wirkenden Quellen (Grundwert immer).

> Erreichbarkeit (gerechnet, Spec §2.5, ungemessen): größte negative Summe aus bestehenden Quellen etwa −11, Aufruhr und Niederlage praktisch unerreichbar. Hunger nach Anteil ist seit 2026-11-30 umgesetzt, Wirkung ungemessen (ROADMAP T59a).

---

## 15. Food (Organika) System

| Aspekt | Wert |
|---|---|
| **Verbrauch pro Tick** | beschäftigte Kolonisten × 1 Organika (`game.food.supply_per_eater = 1`, T43-G7 2026-10-31; Berechnung Abschnitt 10a) |
| **Start-Organika** | 10 (`newRun.ts`, T43-G7 2026-10-31) |
| **Agrardom-Kurve** | 16 / 20 / 30 Organika je Sol (Marginalwerte Lv1/2/3; kumulativ 16/36/66; `game.production_curve[41][5]`, T43-G7 2026-10-31) |
| **"Gut versorgt" Bonus** | +1 Vertrauen (Ereignis `well_fed`, wenn Bestand ≥ Bedarf) |
| **Hunger-Strafe nach Anteil** | bis −60 Vertrauen, anteilig zu den Unversorgten (`hunger_share_malus`) |
| **Hunger-Steigerung** | höchstens −10 je hungrigem Sol in Folge (`hunger_malus_per_sol`) |
| **Hunger-Grundmalus** | mindestens −1 je hungrigem Sol (`hunger_base_malus`) |

---

## 16. Begegnungen (Encounters) — Trigger-Chancen

Alle Chancen Richtwerte (erste Kalibrierung), zu tunen nach PlaytestBot.

### Phase-1 Ramp
In Phase 1 steigen die Chancen über die ersten 15 Sol linear von 0 auf die volle Stärke (`phase1_ramp_sols`); ab Phase 2 gilt die volle Stärke.

| Begegnung | Chance je Sol | Deckel |
|---|---|---|
| **Sturm** | 3,5 % (seit 2026-12-02, M19) | 5 % |
| **Geologische Instabilität** | 1 %, durch nichts beeinflussbar (Owner 2026-12-30); Ausfall 3 Sol | — |
| **Krankheitswelle** (`plague`) | 0,5 % (Owner 2026-12-30), 5 % bei Hungerserie ≥ 3 oder Vertrauen < 15; −1 AP für 5 Sol und −3 Vertrauen (`colony_threatened`) | — |

> **Sturm-Re-Kalibrierung 2026-09-03:** Seit dem Wechsel auf koloniweiten Wirkbereich (GDD §9) trifft ein ausgelöster Sturm ALLE Colony-Zone-Gebäude gleichzeitig statt eines einzelnen — die Gesamtschwere skaliert dadurch bereits von selbst mit der Gebäudeanzahl. Ein zusätzlicher `chance_per_building`-Term hätte dasselbe Kolonie-Größen-Signal doppelt eingepreist (Trigger-Häufigkeit UND Schadenssumme). `chance_per_building` wurde daher entfernt und `base_chance` gesenkt, damit die erwartete Schadenssumme/Sol für eine typische Mid-/Lategame-Kolonie (5-12 Gebäude) grob auf dem alten, gedeckelten Einzelziel-Niveau bleibt statt mit der Gebäudeanzahl zu explodieren. Platzhalter-Größenordnung, Nachjustierung nach Playtest — siehe `game/src/data/config/game.ts` (`game.encounter.storm.*`) für den Rechenweg-Kommentar.

> **Sturmfront (2026-12-02):** `encounter.storm.warning_sols` 2 (Vorlauf zwischen Warnung und Einschlag), `encounter.storm.unsecured_tier_penalty` 1 (ungesicherte Gebäude eine Ausgangsstufe härter), `encounter.secure.ap_per_building` 1, `encounter.secure.cap_per_sol` 2. Solange eine Front unterwegs ist, wird kein zweiter Sturm gewürfelt.

> **Cooldown**: 3 Sol nach jeder resolved Begegnung, keine neue WARNING

### Begegnungs-Ergebnisse (SP-Prozent)
Gilt für den Sturm, je Gebäude nach seinem Zustand; ungesicherte Gebäude eine Stufe härter. Das Vertrauen folgt der schlechtesten Stufe. Es zählt der Zustand vor dem Verfall desselben Sols (seit 2026-12-30), damit ein Gebäude ab 66 % nie kritisch getroffen wird.

| Stufe | Zustand | Folge | Vertrauen |
|---|---|---|---|
| Abgewehrt | ≥66% | kein Schaden | +1 (encounter_won) |
| Beschädigt | 33–65% | −50 % der Max-SP (`damaged_sp_loss_pct`; mit Leitstelle ein Viertel weniger) | −2 (encounter_lost; mit Leitstelle −1) |
| Kritisch | <33% | Gebäude verliert eine Stufe (nie unter 1) | −3 (colony_threatened; mit Leitstelle −2) |

---

## 17. Harvester-System

### Depletion (GDD §4c)
```
Ertrag = Frischwert, solange Restvorkommen > 0, sonst 0 (konstante Rate, harter Cutoff — A24/A25)
```

**A44/H1 (2026-09-27):** zwei entkoppelte Achsen — Ertragstier (`y1`-`y3`) und Mächtigkeitstier (`d1`-`d3`), kombiniert zu 8 `tile_type`-Werten. `y3_d3` (bestes Tier auf beiden Achsen) existiert bewusst nicht.

**T30 (2026-10-09):** Fresh Yield 16/23/30 → 18/26/34 (Pfad-Parität, Spec §11), Resource Max unverändert.

**Fresh Yields** (Regolith pro Sol) und **Resource Max** (Gesamtvorkommen). **T10 (2026-09-28):** Resource Max ×1,5 (160/300/440 → 240/450/660) — behebt das Baustoff-/Kartenbudget-Problem, siehe `docs/superpowers/plans/2026-09-27-t10-regolith-credits-rekalibrierung-spec.md`:
| Tile-Typ | Fresh Yield | Resource Max |
|---|---|---|
| regolith_y1_d1 | 18 Rg | 240 Rg |
| regolith_y1_d2 | 18 Rg | 450 Rg |
| regolith_y1_d3 | 18 Rg | 660 Rg |
| regolith_y2_d1 | 26 Rg | 240 Rg |
| regolith_y2_d2 | 26 Rg | 450 Rg |
| regolith_y2_d3 | 26 Rg | 660 Rg |
| regolith_y3_d1 | 34 Rg | 240 Rg |
| regolith_y3_d2 | 34 Rg | 450 Rg |

**H2 — Sol-1-Gegensatzpaar:** zwei der 9 Ring-3-Frontier-Koordinaten werden immer pre-explored und mit einem Kontrast-Paar belegt (eine Kombi strikt höheres Ertragstier UND strikt niedrigeres Mächtigkeitstier als die andere) — welches konkrete Paar variiert pro Run/Seed (`map.ts`).

**Relocation**: 1 AP pro Hex (`game.harvester.relocate_ap_per_hex`)

**Instanzen**: genau ein Harvester (`max_instances` 1); es gibt keine zweite Instanz.

---

## 17a. Fundpool (T30 Pool v1, `game.finds`)

Fester Start-Pool versteckter Signale auf den Außenring-Feldern (Ring 2/3, nur `terrain_empty`), pfadneutral: für alle Eröffnungen gleich, kein Nachschub in v1. Dazu kommen auf den Randfeldern der breiteren Karte (`game.finds.scenery_pool`) zwei kleine Funde und ein falsches Signal. Platzierung `assignFinds()` (eigener Seed-Strom, der größte Fund bevorzugt Ring 3).

| Fundtyp | Anzahl im Pool | Regolith (`rg`) | Ladung (`load`) | AP je Bergung von Hand (`ap`) |
|---|---|---|---|---|
| `find_false` (Fehlalarm) | 2 | 0 | 0 | 0 |
| `find_small` | 3 | 10 | 5 | 2 |
| `find_medium` | 1 | 16 | 8 | 3 |
| `find_large` | 1 | 27 | 9 | 3 |

**Nexus-Abwurf** (`finds.supply_drop`, `dropSupplies()` in `map.ts`, Owner 2026-12-30): 3 Kisten (`find_crate`) mit je 5 Werkstoffen, Ladung 5, 2 AP und 1 Organika von Hand. Einmal zu Beginn von Phase 2, auf freiem Gelände außerhalb der Koloniezone (eigener Seed-Strom), sofort als Signal sichtbar. Von Hand geborgene Werkstoffe kommen am nächsten Sol (`compoundsDue`). Zählt nicht zum Pool.

Pool gesamt: 7 Signale, 73 Rg. Von Hand sind das 27 AP und 11 Organika, mit der Drohne 11 AP und 11 Organika, mit dem Cargo Rover 5 AP und 5 Organika. Bis 2026-12-29: 4/10/18 Rg für 1/2/2 AP in einer Sofort-Aktion.

| Parameter | Wert | Config |
|---|---|---|
| Tiefenscan eines Signals | 1 AP; ab Uplink-Station Lv2 ist der erste Scan je Sol kostenlos | `finds.scan_ap`, `finds.free_scan_uplink_level` = 2 |
| Bergung von Hand | je Aktion eine Ladung zu `finds.types.*.ap`, dazu 1 Organika (`finds.organika`), Regolith kommt am nächsten Sol (`salvageDue`), kein Sol-Deckel | `finds.types` |

Fundbergung und die Regel, welcher Weg angeboten wird: 7b. Signal-Kacheln sind bis zum Scan nicht bebaubar (`tile_has_find`); ein echter Fund bleibt unbebaubar, bis er vollständig geborgen ist, ein gescannter Fehlalarm wird bebaubar. Bot: Regeln `deep_scan_signal_tile`, `invest_find` (wenn kein Fahrzeug bereit ist) und `dispatch_find_flight`. Messung: `regolith_sources.find` und `find_flight` im Bot-Bericht (`game/bot/report.ts`).

---

## 18. Run-Struktur

| Aspekt | Wert |
|---|---|
| **Laufzeit** | 100 Sol (`game.run.tick_limit`) |
| **Phase 1 Deadline** | Sol 20 (hard fail, `game.run.phase1_deadline_sol`, Owner 2026-10-15) |
| **Phase 1 Warning** | Sol 17 (Nexus escalates, `game.run.phase1_warning_sol`) |
| **Phase-1-Ende** | Grundaufbau (`phase1Criteria()`, Owner 2026-10-15): CC Lv2; Harvester, Wohnhabitat, Agrardom, Uplink-Station und ein Pfadgebäude je mindestens Lv1; zwei Berater. Zielfenster Sol 8–12 (Owner 2026-12-29). Danach beginnt Phase 2 sofort. |
| **CC-Ausbau AP** | je Ziel-Level 8/12/16/20 für Lv2–Lv5 (`buildings.commandCenter.cc_upgrade_ap_by_level`, Owner 2026-12-30), zusätzlich zum Regolith (30 × Ziel-Level). Gerechnet bei Baumeister R1 (Deckel 2) 4/6/8/10 Sol, R2 (Deckel 3) 3/4/6/7 Sol, R3 (Deckel 4) 2/3/4/5 Sol. |
| **Trust Fail Threshold** | Vertrauen < 5 (instant fail, `game.run.trust_fail_threshold`; Nexus-Warnung < 15) |
| **Nexus Debt Cap** | 12000 Cr (instant fail) |
| **Countdown** | `countdown_sols_before_limit` 20 → Gesamt-Sol 80 |
| **Sieg-Korridor** (Owner) | Sol 70–85 nur sehr guter Run + Glück; realistisch Sol 85–95 |

### Objectives (GDD §15)
Der Pool umfasst 11 Aufgabentypen, pro Run werden 3 gezogen: genau eine der eigenen Eröffnung (`opening`: `sciencelab` → `task_research_lead`, `hangar` → `task_expedition_coverage`, `bar` → `task_trade_volume`, dazu langfristig `task_research_breadth` / `task_mission_variety` / `task_cantina_circle`; Eröffnung = zuerst platziertes Fokus-Gebäude ab Stufe 1) und zwei allgemeine, dabei mindestens eine mittelfristige und mindestens eine langfristige (`horizon`), höchstens eine aus der Kategorie `economy`. Gespeichert wird in der Rangfolge `crc32(seed|task_key)`, die erste ist von Anfang an sichtbar. Sieg bei 2 von 3 erfüllten Aufgaben. Herleitung: `docs/superpowers/specs/2026-11-25-run-ziele-umbau.md`.

**Kalibrierregel (Owner 2026-09-26):** Ohne gezieltes Spiel frühestens Sol ~90 oder gar nicht; gezielt Sol 70–85 (mittelfristig vorn, langfristig hinten im Korridor). Kein Mindest-Sol.

#### Ist-Stand (Code, `game/src/data/config/game.ts → run.tasks`, Stand 2026-11-26)

Alle Parameter liegen in `run.tasks`. Forschungsvorsprung, Expertenstab, Selbstversorgung und Ingenieursleistung sind seit 2026-11-26 neu definiert bzw. neu gesetzt und **ungemessen bis M5**; die übrigen vier sind Kontrollen (Stand R1, 2026-10-01).

| Task | `category` | `horizon` | `type` | Messung | Parameter | Status |
|---|---|---|---|---|---|---|
| `task_senior_advisors` | personal | long | counter | Summe der Ränge aller Berater der Kolonie (zeitweise abgezogene zählen mit, entlassene nicht) | **`target` 11** | **seit 2026-11-28 nicht mehr im Pool** (Owner); Definition bleibt für laufende Runs |
| `task_nexus_repayment` | economy | medium | counter | bezahlte Raten im Run (`colony.nexus_repayment`), nur voller Betrag, keine AP, Uplink-Station ab Lv1, von Phase-2-Beginn an sichtbar (`announced`); fällig = `rate` + Schuld über dem planmäßigen Stand `max(0, run.start_loan − bezahlt × rate)` | **`target` 8, `rate` 1000 Cr, `interval` 8 Sole** | Owner 2026-11-29 (Spec 2026-11-29, ersetzt die Kreditreserve); ungemessen |
| `task_credit_reserve` (nicht mehr im Pool) | economy | medium | streak | Credits ≥ `threshold` | `threshold` 6000, `target` 20 Sole | nur noch laufende Runs (Owner 2026-11-29) |
| `task_colony_prosperity` | diplomacy | long | streak | Vertrauensstufe ≥ `min_band` | **`min_band` content (Zufrieden, ≥ 60), `target` 12 Sole** | T59 Owner 2026-11-14 (vorher Vertrauen > 40 auf alter Skala, 8/8 @82–95); neu ungemessen |
| `task_research_lead` | research | medium | counter | Summe der Stufen aller Kenntnisse (eigene und stille Forschung) | **`target` 18** (gleich für alle Eröffnungen) | Owner 2026-11-29 (vorher 16: gezielt wie gelegentlich um Sol 68); ungemessen |
| `task_self_sufficiency` | survival | long | streak | eigene Ernte (Agrardom + Agronomie) ≥ Verpflegungsbedarf, Bedarf ≥ `min_fed`, kein Hunger | **`min_fed` 55, `target` 35 Sole** | Owner 2026-11-24 (vorher Regolith > 150 und Organika > 300); ungemessen |
| `task_expedition_coverage` | exploration | medium | counter | erfolgreiche Außenmissionen mit Schwierigkeit ≥ `min_difficulty` (Reihenfolge: `missions.difficulty.order`) | **`min_difficulty` hard, `target` 10** | Owner 2026-11-27: nur schwere Missionen; Zielwert seitdem ungemessen |
| `task_engineering_output` | research | long | counter | Summe der Ausbaustufen (`level`) aller Gebäude, jede Instanz einzeln | **`target` 35** | Owner 2026-12-22 (vorher 32), M22: Bot erreicht höchstens 34; für Spieler ungemessen |
| `task_trade_volume` | economy | medium | counter | gekaufte Händler-Items im Run | **`target` 16** | Owner 2026-11-27 (vorher 8: M8 schon um Sol 37–42); ungemessen |
| `task_research_breadth` | research | long | counter | Summe der Kenntnisstufen ohne `excluded` (Geologie, Agronomie) | **`target` 13** | Owner 2026-11-29 (vorher 11), Wert **Annahme**, ungemessen |
| `task_mission_variety` | exploration | long | counter | verschiedene Missionsarten (Katalogschlüssel) mindestens einmal erfolgreich, jede Schwierigkeit | **`target` 9** (von 11) | Owner 2026-11-27, Wert **Annahme**, ungemessen |
| `task_cantina_circle` | social | long | counter | Beziehungsstufen der `count` engsten Figuren, je höchstens `level` | **`count` 5, `level` 4, `target` 18** | Owner 2026-11-29 (vorher 16: gezielt um Sol 48); Wert **Annahme**, ungemessen |
| `task_nexus_delivery` | logistics | medium | counter | abgeschickte Lieferpakete im Run (`colony.nexus_delivery`), nur ganze Pakete, keine AP, keine Bezahlung, Uplink-Station ab Lv1, von Phase-2-Beginn an sichtbar (`announced`) | **`target` 6, `interval` 12 Sole; Paket `packet_regolith` 60, `packet_organics` 40, `packet_compounds` 6** | Owner 2026-11-28 (Spec 2026-11-28); ungemessen |

Vergleiche: `>` bzw. `≥` wie in der Spalte „Messung" (`objectives.ts`). Bei `streak`-Tasks hält der Spielstand die beste Serie (`best`) im Run fest. Sie zählt für die Nexus-Kontrollpunkte als Fortschritt, erfüllt wird der Task aber erst mit einer Serie der Länge `target`.

Herleitung (Annahme, grob; Details in der Spec §3):
- `task_research_lead` 18: Breite ist je Stufe billiger als Tiefe. Seit #498 hängt jede Kenntnis an ihrem eigenen Gebäude, das Labor ist kein Tor mehr; deshalb ein Wert für alle Eröffnungen, in M5 nachzueichen.
- `task_senior_advisors` 11: Rang 2 nach 15, Rang 3 nach 45 aktiven Solen (`advisor.rank_thresholds`), höchstens 4 Berater, also höchstens 12. 11 = drei auf Rang 3, einer auf Rang 2; braucht den vierten Platz (CC Lv4).
- `task_self_sufficiency` 55/35: Ein Agrardom liefert höchstens 66 plus Agronomie 7, also ~73 Organika je Sol. `min_fed` 55 lässt ein Band von ~18 Kolonisten.
- `task_engineering_output` 35: M22 (2026-12-22) Siege 3/14/37 von 48; der Bot kommt auf höchstens 34 Stufen.
- `task_expedition_coverage` 10 (nur „schwer“, Owner 2026-11-27): Zielwert aus der früheren Zählung ab „normal“ übernommen und **ungemessen**; schwere Missionen verlangen meist eine Kenntnis oder den Patrol Rover.

**Aufdecken der Zielkarten** (`run.objective_reveal_by_sol`, Owner 2026-11-30, Werte ungemessen): Karte 1 / 2 / 3 spätestens ab Phase-2-Sol 0 / 5 / 12; früher mit Fortschritt; `announced`-Aufgaben von Anfang an; einmal offen bleibt offen.

#### Nexus-Kontrollpunkte (Phase-2-Sol, nicht Gesamt-Sol)

Ist-Stand (Code, `game/src/data/config/game.ts → run.nexus_checkpoints`, Stand 2026-09-26, vorläufig). Steigende Leiter (Owner 2026-09-26), Prüfung auf **Fortschritt statt Erfüllung**. `requirements` listet je Anforderung einen Mindest-Fortschritt in Prozent (`≥`, ganzzahlig, keine Rundung; 100 = erfüllt). Jede Anforderung muss durch eine **andere** Aufgabe erfüllt werden. Bei Serien-Aufgaben zählt die **beste bisherige Serie** (`best`). Geprüft wird einmal, genau am jeweiligen Phase-2-Sol. `run.nexus_milestones` ist entfernt.

| Phase-2-Sol | `requirements` | Bedeutung | Folge bei Verfehlen (`event`) |
|---|---|---|---|
| 30 | `[50]` | ein Ziel ≥ 50 % | Warnung (`run.nexus_warning_sol30`) |
| 50 | `[75, 50]` | ein Ziel ≥ 75 %, ein zweites ≥ 50 % | 2. Warnung (`run.nexus_warning_sol50`) |
| 65 | `[100, 75]` | ein Ziel erfüllt, ein zweites ≥ 75 % | Sanktion (`run.nexus_sanction_sol65`), Wahl: `sanction.fee` 300 Cr sofort (Rest als Nexus-Schuld) oder gewählter Berater `lock_sols_chosen` 3 volle Sole, erst ab dem nächsten Sol; ohne Antwort zufälliger Berater `lock_sols_unanswered` 5 Sole. Bei erfüllter Sol-50-Vorgabe Ankündigung `run.nexus_notice_sol50` |

Weitere Nexus-Prüfungen außerhalb der Leiter:

| Auslöser | Prüfung | Folge |
|---|---|---|
| jeder Sol (`failReason()`); ein Sieg im selben Sol zählt zuerst | `nexus_debt` > `nexus_debt_fail_threshold` | Fail (`nexus_debt`) |
| Gesamt-Sol ≥ `tick_limit` − `countdown_sols_before_limit` (= 100 − 20 = Sol 80) | unabhängig vom Phase-2-Sol, einmal pro Run | Countdown-Meldung |

Bei einem Phase-1-Ende um Sol 15–20 liegt Phase-2-Sol 65 bei Gesamt-Sol 80–85.
### Nexus-Schulden

`nexus_debt` startet mit dem Darlehen `run.start_loan` (3000; dieselbe Zahl sind die Start-Credits) und wächst durch Fahrzeugkäufe auf Nexus-Kredit und Upkeep-Defizite. Ab `run.nexus_debt_warning` (9000) warnt der Nexus einmal im Run, über `nexus_debt_fail_threshold` (12000) ist der Run verloren. Sie sinkt nur durch die Raten des Run-Ziels `task_nexus_repayment`, nie automatisch.

### Punktwertung

Nur ein gewonnener Lauf zählt, Verluste werden mit 0 gewertet (`score()`).

```
Score = (Tasks_Done × 1000)
       + (100 − Sol des Siegs) × 10
       + Remaining_Credits ÷ 10
       + End_Trust × 5
```

---

## 20. Gebäude: Vertrauen und besondere Wirkung

| Gebäude | Vertrauen/Lv | Spezial-Effekt |
|---|---|---|
| Agrardom | 0 | Organika-Produktion (Abschnitt 15) |
| Cantina | +2/Lv | Handel und Begegnungen (7a); Voraussetzung für den Konsul |
| Analytik-Labor | 0 | Voraussetzung für den Analytiker; zeigt Vertrauen und Fortschritt in Zahlen; Kenntnis-Levelup-AP: ab Lv3 −1, ab Lv5 −2 (absolut, kumulativ, `knowledge_ap_cost_reduction_per_lv` [3 => 1, 5 => 1], Untergrenze 2) |
| Hangar | 0 | Fahrzeuge, Missionen und Training (7b); Voraussetzung für den Raumfahrer |
| Krankenstation | +3/Lv | Krankheitswellen-Risiko −8 % je Stufe (Deckel 50 %, gemeinsam mit der Kenntnis `health`) |
| Religiöse Stätte | +2 | — |
| Kolonialdenkmal | +2 | — |
| Leitstelle | +1/Lv | negative Vertrauens-Ereignisse 1 Punkt näher an 0 (`trust_event_mitigation`, absolut); Sturmschaden an beschädigten Gebäuden −25 % (`sp_loss_mitigation_pct`); ab Stufe 3 kommen bei einem Stufenverlust 10 % der Errichtungskosten zurück (`recycle_pct`) |
| Uplink-Station | 0 | Nexus-Vergütung +45 Cr je Stufe (Abschnitt 11); Nexus-Import, je Stufe schneller (7a); ab Lv2 erster Tiefenscan je Sol kostenlos |
| Handelsposten | 0 | 12 % Handelsvorteil (`merchant_price_bonus`), je Ausbaustufe ein Kanal mehr: Lv1 Bar-Kanal, Lv2 + Merchant-Kanal, Lv3 + Nexus-Kanal (additiv mit Konsul-Rang/`trade`-Kenntnis im Handelsvorteil, A13) |

---

## 20a. Rat der Berater (`game.onboarding.advice`)

Sole wie angezeigt; alle Werte sind Vorschläge (2026-12-28).

| Schlüssel | Wert | Bedeutung |
|---|---|---|
| `from_sol` | 20 | Cantina oder Hangar noch auf Stufe 1; Fächer oder Missionsarten fehlen für das Ziel |
| `objective_from_sol` | 26 | Cantina (Stammrunde) oder Labor (Forschungsziele) unter Stufe 3 |
| `general_until_sol` | 70 | danach kein Rat mehr ohne passendes Ziel |
| `min_age_sols` | 10 | so lange steht Cantina oder Hangar mindestens, bevor der allgemeine Rat kommt |
| `lab_min_open_levels` | 8 | so viele Kenntnisstufen müssen dem Ziel für den Labor-Rat mindestens fehlen |

Hinweis nach der ersten Gefahr: `game.onboarding.hint_encounter_sols` = 2 Sole.

## 21. Verwandte Dokumente

- **GDD** (`docs/GDD.md`) — vollständige Spielmechaniken-Beschreibung
- **Design System** (`docs/design-system/readme.md`) — Farben, Typo, Komponenten
- **Frontend Conventions** (`docs/frontend-conventions.md`) — Screens, Breakpoints
- **Character Sheets** (`docs/characters/`) — NPC-Biographien (EN)


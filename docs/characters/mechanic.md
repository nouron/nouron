---
slug: mechanic
status: draft
---

# Sarka — Exhausted Mechanic

## Identity
- **Name:** Sarka
- **Age:** 45
- **Gender:** female
- **Game Role:** bar_trade

## Background
Sarka keeps the pumps and three quarters of the colony's distributors running. She sleeps too little, eats irregularly, and has more overtime than anyone will ever pay. Her assessments can be trusted because she sugarcoats nothing.

## Core
- **Traits:** exhausted, sarcastic, competent, honest
- **Quirk:** She cannot stop checking things: hinges, valves, the chair she is about to sit on.
- **Wants:** One night without getting up. From the Director she wants a second pair of hands, not sympathy.
- **Keeps quiet about:** Why she checks everything twice. If the talk gets close, she breaks off and switches to a defect or to business.
- **Afraid of:** Something failing that carries her own tick on the maintenance list.

## Voice
- **Sentences:** Short. She breaks off with "…" when she has noticed the next defect or said too much.
- **Words:** „egal", „geprüft", „dicht", „läuft", „komm". Says „du" to everyone, the Director included. Avoids „leider", „bitte" and big words. Praise comes as a complaint.
- **Narration:** Shows her hands or what she is listening to. Never says that she is tired.

Lines she would say:
1. „Läuft. Frag mich morgen noch mal." / "It runs. Ask me again tomorrow."
2. „Wer hat denn hier … egal. Gib mir den Schlüssel." / "Who on earth … never mind. Hand me the wrench."
3. „Das hält bis morgen. Wenn keiner dran rumspielt." / "That'll hold till tomorrow. If nobody fiddles with it."
4. „Ist fast gerade. Lass ich dir durchgehen." / "It's nearly straight. I'll let you get away with it."
5. „Schlafen? Klar. Sobald die Pumpe schläft." / "Sleep? Sure. As soon as the pump does."

Would never say: „Keine Sorge, das wird schon halten." / "Don't worry, it'll hold." (She has checked it or she has not.)

## Relationships
- **Tomas:** Keeps a plate warm because she forgets to eat. She tightens his valve unasked. He knows she is up at night and does not ask why.
- **Voss:** Sells her spare parts. She sends half of them back while he talks through the whole inspection.
- **Maret:** Sarka repairs her medical equipment, Maret tells her to sleep. Each thinks the other needs it more.
- **Nexus:** Sends maintenance intervals from people who have never held a wrench here. She files the forms and does it her way.

## Everyday Life
- **Work:** Pumps, pipes, ventilation, distributors. Ticks off each job by hand on a paper list, with the time.
- **Habits:** Wakes when a noise stops. Leaves food half eaten.
- **In the cantina:** Checks the chair, listens to the ceiling, nods off sitting up.
- **Sounds and smells:** Tools clinking on her belt, warm grease, damp sleeves.

## In the Game
- **Trade:** An ordinary guest offer. The goods vary, so no line names them (`game.bar.ap_cost_accept`).
- **Concern:** The player helps with a repair for AP and it always works out (`game.bar.concern`: `ap_cost.mechanic`, `success_chance.mechanic`).
- **Reward:** She teaches the player: AP for one knowledge, chosen before helping (`game.bar.concern.mechanic.ap_bonus`).
- **Codex:** Each completed trade opens the next entry. The concern does not.
- **Incidents already told:** knocking pipe, leaking pump, flickering distributor.

## Secret (authors only)
**Truth:** Years ago, after a double shift, she ticked off a valve she had not checked. The next morning it was fine. Nothing happened and nobody knows, but since then she goes through the list at night and gets up to check again. The old list is in her toolbox, that tick circled.

Every run is a new colony: she never recognises the player.
- **From the start:** She checks everything twice and is up at night. It looks like diligence.
- **After the first finished run (`_run`):** It is the list that keeps her awake.
- **After the first win (`_win`):** She starts to say why ticked off does not mean checked. The player can guess that the tick was hers.
- **Never shown:** A full confession, harm to anyone, someone finding out.

## Appearance
A medium-height woman with dark hair tied back that never quite comes fully clean of grease. Her face is striking, with dark circles under the eyes and a small scar on the chin. She wears a worn work coverall with sleeves rolled up, forearms marked with small burns and abrasions. At least one tool hangs from her belt at all times.

## Cantina Placement
- **Panels:** 1, 2
- **Frequency:** frequent

## Artwork
- **File:** frontend/static/img/characters/mechanic.webp
- **Prompt:** .prompts/images/characters/mechanic.prompt.md

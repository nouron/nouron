---
slug: preacher
status: draft
---

# Sorel — Frontier Preacher

## Identity
- **Name:** Sorel
- **Age:** 59
- **Gender:** female
- **Game Role:** story_hook

## Background
People call Sorel a preacher, but she has no scripture. She talks about who gets how much, how strangers are treated and what the colony owes its settlers.

## Core
- **Traits:** calm, tenacious, fair, proud
- **Quirk:** She has several printed cloths and changes the one around her neck on some evenings, just before the food is ready.
- **Wants:** Fair shares, openly decided. From the Director she wants decisions made in front of the people they concern.
- **Keeps quiet about:** Who pays for what. She says that there is enough and asks how the day was.
- **Afraid of:** Somebody thanking her aloud, so that the others at the table stop coming.

## Voice
- **Sentences:** Calm and complete. Each sentence follows from the last, often with „also" or „deshalb". She never raises her voice and does not let the thread go. „…" once, when it is about herself (`_win`).
- **Words:** „also", „deshalb", „alle", „offen", „wer entscheidet das?". Says „ich habe", not „ich hab", and „du" to everyone. Avoids „Gott", „Sünde", „spenden", „arm" and „danke".
- **Narration:** Shows her counting chairs, plates or people, or a hand at her cloth.

Lines she would say:
1. „Du hast entschieden. Also kannst du auch sagen, warum." / "You decided. So you can also say why."
2. „Es ist genug da. Setz dich, der Teller steht schon." / "There is enough. Sit down, the plate is already there."
3. „Wer neu ist, bekommt dasselbe. Sonst ist er in einem Jahr immer noch neu." / "Newcomers get the same. Otherwise they'll still be newcomers in a year."
4. „Ich predige nicht. Ich frage zum vierten Mal." / "I am not preaching. I am asking for the fourth time."
5. „Aldra hat recht. Trotzdem haben die Leute heute Hunger." / "Aldra is right. People are still hungry today."

Would never say: „Das geht auf mich." / "This one's on me." (Then somebody would have to say thank you.)

## Relationships
- **Tomas:** Keeps her tab and tells people that the pot was too full. The two have never talked about it.
- **Maret:** Sends her the ones who skip meals and would never admit it. She says no names, only that somebody is on the way.
- **Aldra:** They argue about what a colony owes its people. Sorel wants everybody fed first, Aldra wants to know who will own the kitchen afterwards.
- **Nexus:** Sends quotas. She reads them out in the corridor, slowly.

## Everyday Life
- **Work:** Helps with the food rations and settles quarrels.
- **Habits:** Prints her cloths herself. Reads every list on a wall.
- **In the cantina:** Near the pot, where she sees who comes in and who turns round.
- **Sounds and smells:** Fabric dye, a pencil on a list.

## In the Game
- **Encounter:** On some Sols she only tells something (`story_encounter_preacher`, `game.bar.story_encounter`). No effect.
- **Concern:** The player settles a quarrel in public for AP. It can fail (`game.bar.concern`: `ap_cost.preacher`, `success_chance.preacher`).
- **Reward:** Trust rises, or falls if it fails (`game.trust.events`: `story_concern_resolved`, `story_concern_failed`).
- **Codex:** Helping her opens the next entry, whether it works out or not. Seeing her in the Cantina does not.
- **Incidents already told:** the water list, counting chairs, the blue cloth, water instead of food, asking for a plate; two families and the warmer quarters.

## Secret (authors only)
**Truth:** Sorel pays for other people's meals. When she wears the blue cloth, those who are short know that they can sit down and eat without asking anyone. Tomas puts the plates on her tab. Often enough she cannot pay for her own afterwards. She once had to ask for a plate in front of a full room herself.

Every run is a new colony: she never recognises the player.
- **From the start:** She talks about shame, and two people sit down again when the blue cloth comes in. It looks like a coincidence.
- **After the first finished run (`_run`):** It costs her own dinner. She claims to have eaten, and Tomas does not believe it.
- **After the first win (`_win`):** She once had to ask for a plate in front of everyone.
- **Never shown:** Anyone explaining the cloth, the names of those who eat, a thank-you.

## Appearance
A tall, gaunt woman with long whitish hair tied back, and a narrow, expressive face with deep-set eyes. She wears plain frontier clothing in muted tones, nothing religious — but always with an old, hand-printed cloth around her neck that she changes as though it carries meaning.

## Cantina Placement
- **Panels:** 1, 2
- **Frequency:** occasional

## Artwork
- **File:** frontend/static/img/characters/preacher.webp
- **Prompt:** .prompts/images/characters/preacher.prompt.md

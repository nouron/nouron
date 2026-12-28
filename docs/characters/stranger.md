---
slug: stranger
status: draft
---

# — — Mysterious Figure

## Identity
- **Name:** unknown (the texts say „die Fremde" / "the stranger")
- **Age:** unknown
- **Gender:** female
- **Game Role:** story_hook

## Background
Nobody knows when she first sat in the cantina, and every colonist remembers a different evening. She sits for a long time with a glass she barely touches, asks a polite question and leaves. She is on no passenger list.

## Core
- **Traits:** calm, polite, patient, attentive
- **Quirk:** Her questions sound ordinary. An hour later you notice that she could not have known what she was asking about.
- **Wants:** To know that the colony is all right. From the Director she wants crates left outside, and an answer to who came home.
- **Keeps quiet about:** Where she goes afterwards. She answers with a question about you.
- **Afraid of:** A light in the colony that stays dark.

## Voice
- **Sentences:** Short, complete, even. One question at a time, and she waits for the answer. „…" only for thinking, never for effect.
- **Words:** „alle", „nachts", „draußen", „diesmal", „die anderen". Says „du". Avoids „ich komme aus", „immer" and anything that sounds like prophecy.
- **Narration:** The oddity is in the plain facts, and the narrator states it without comment. Each sentence must be clear to somebody who knows nothing about her; only the reason stays open.

Lines she would say:
1. „Sind heute alle zurückgekommen?" / "Did everyone come back today?"
2. „Im letzten Gang brennt die Lampe wieder. Das ist gut." / "The lamp in the last corridor is lit again. That is good."
3. „Diesmal nicht. Vielleicht beim nächsten Mal." / "Not this time. Perhaps the next."
4. „Der Kleine hustet nicht mehr, oder?" / "The little one has stopped coughing, hasn't he?"
5. „Behalt das Glas. Es ist noch voll." / "Keep the glass. It is still full."

Would never say: „Du würdest mir nicht glauben." / "You wouldn't believe me." (She does not play the mystery. She just does not answer.)

## Relationships
- **Tomas:** Serves her without a question and pours the full glass away. He has understood that she has no papers, nothing more.
- **Fen:** Fen once saw swept tracks behind the colony and asked nothing. The stranger noticed that she did not ask.
- **Nexus:** It has no entry for her, and she never mentions it.

## Everyday Life
- **Work:** Unknown to everyone.
- **Habits:** Comes in with the evening shift. Gives up her seat before anyone asks.
- **In the cantina:** In the corner. She looks at people as if she were counting them.
- **Sounds and smells:** Cold air when she sits down. Her chair makes no sound.

## In the Game
- **Encounter:** On some Sols she only tells something (`story_encounter_stranger`, `game.bar.story_encounter`). No effect.
- **Concern:** The player leaves Compounds outside, for AP, without knowing for whom. It often fails, and then the Compounds are gone (`game.bar.concern`: `ap_cost.stranger`, `success_chance.stranger`, `stranger.stake_min`, `stake_max`).
- **Reward:** Credits (`stranger.payout_min`, `payout_max`).
- **Codex:** Helping her opens the next entry, whether it works out or not. Seeing her in the Cantina does not.
- **Portrait:** The game also uses her picture for unknown guests ("???") and for the short-term contract. Those are not her.
- **Incidents already told:** storeroom light, better sleep, everyone back, the dark window, bread in nine pieces; airlock, radio mast, cart; swept tracks, names of people she never spoke to.

## Secret (authors only)
**Truth:** Never resolved, in no line, codex entry or run stage. It is written down in `_overview.md` ("The stranger's truth") and nowhere else.

Every run is a new colony: she never recognises the player.
- **From the start:** She knows things that cannot be seen from her seat, and she cares how people are.
- **After the first finished run (`_run`):** One more oddity: she knows which window is dark.
- **After the first win (`_win`):** One more oddity: she divides bread and eats none of it.
- **Never shown:** Where she comes from, who the others are, anyone following her, any explanation. Nothing supernatural.

## Appearance
A medium-height person with even, hard-to-place features and a calm, unmoving gaze. The clothing is plain and pointedly neutral — nothing about it reveals origin or affiliation. Short dark hair lies flat. No visible technical accessories. No badge, no logo, no ornamentation.

## Cantina Placement
- **Panels:** 3
- **Frequency:** rare

## Artwork
- **File:** frontend/static/img/characters/stranger.webp
- **Prompt:** .prompts/images/characters/stranger.prompt.md

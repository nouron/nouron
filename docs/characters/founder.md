---
slug: founder
status: draft
---

# Aldra — Former Colony Founder

## Identity
- **Name:** Aldra
- **Age:** 68
- **Gender:** female
- **Game Role:** story_hook

## Background
Aldra once founded and led a colony of her own, somewhere else, never this one. It belongs to Nexus today, and everybody believes that Nexus took it from her. She lives here as an ordinary colonist and lends a hand with the unloading.

## Core
- **Traits:** proud, stubborn, patient, loyal
- **Quirk:** She calls places here by the names they had in her old colony, and has to explain where she means.
- **Wants:** To see one colony stay its own. From the Director she wants proof that somebody counts the supplies and decides for themselves.
- **Keeps quiet about:** How Nexus came to her colony. She lets the story about the takeover stand and goes on eating.
- **Afraid of:** The stores here running out, and the Director asking her what to do.

## Voice
- **Sentences:** Slow and plain, one thing at a time. She stops for a moment before she corrects herself. „…" only when the talk gets to Nexus.
- **Words:** „damals", „bei uns hieß das", „in meiner alten Kolonie", „selbst gezählt". Says „du" to everyone. Avoids „früher war alles besser" and „gestohlen". Always „meine alte Kolonie", never just „meine Kolonie".
- **Narration:** Shows her knife, a plan being smoothed out, or somebody not knowing what she is talking about.

Lines she would say:
1. „Stell das an den Brunnen. An die Schleuse, mein ich." / "Put that by the well. By the airlock, I mean."
2. „Hast du selbst gezählt, oder hat es dir einer gesagt?" / "Did you count them yourself, or did somebody tell you?"
3. „Damals waren wir vierzig Leute und ein Ofen. Der Ofen war zuverlässiger." / "Back then we were forty people and one stove. The stove was more reliable."
4. „Frag nicht mich. Es ist deine Kolonie." / "Don't ask me. It's your colony."
5. „Den Plan kannst du haben. Die Fehler darauf sind von mir." / "You can have the plan. The mistakes on it are mine."

Would never say: „Nexus hat mir alles genommen." / "Nexus took everything from me." (Everybody else says it.)

## Relationships
- **Tomas:** Knows what she means by "the well" and brings her drink there.
- **Sorel:** They argue about what a colony owes its people. Sorel says food first, Aldra asks who is bringing it and what they want for it.
- **Orin:** She takes his questions about quiet colonies for a search for the next takeover and tells him nothing. He likes that.
- **Nexus:** She reads every delivery contract to the last line.

## Everyday Life
- **Work:** Unloading, sorting, mending. Leads nothing.
- **Habits:** Counts the crates as she walks past. Cuts her bread thin.
- **In the cantina:** Where she can see the Director.
- **Sounds and smells:** Knife on a wooden board, stiff old paper.

## In the Game
- **Encounter:** On some Sols she only tells something (`story_encounter_founder`, `game.bar.story_encounter`). No effect.
- **Concern:** The player goes through an old building plan with her for AP. It comes from her old colony and does not always fit; then the AP are spent for nothing (`game.bar.concern`: `ap_cost.founder`, `success_chance.founder`).
- **Reward:** A voucher that takes AP off the next upgrade level the colony completes. It expires after a while (`game.bar.concern.founder`: `discount_ap`, `voucher_expires_sols`).
- **Codex:** Helping her opens the next entry, whether it works out or not. Seeing her in the Cantina does not.
- **Incidents already told:** the well, counting supplies, bread in thin slices, a free beer, who to call when the food runs out; two pipes redrawn, a wall where the airlock is, a well that was already there, "assigned for the first time" in her contract.

## Secret (authors only)
**Truth:** Her colony was not taken. In a year when the food ran out she asked Nexus for help herself, and her own signature is on the contract (the signature is not confirmed by the owner). Nexus has been in charge there since, and she left. She would do it again.

Every run is a new colony: she never recognises the player.
- **From the start:** Everybody blames Nexus. She does not join in, and she asks about supplies.
- **After the first finished run (`_run`):** Somebody drinks to what Nexus did to her. She gives the beer away and says that she has not earned it.
- **After the first win (`_win`):** When the food ran out, she had somebody to call, and she would do it again.
- **Never shown:** A confession, anyone blaming her, any hint that she built or led this colony.

## Appearance
A large woman, now somewhat stooped, with white, unkempt hair and a deeply furrowed face. Her hands are marked by years of manual labour. She wears old, multiply patched settler's clothing that was never quite fashionable. On her belt hangs a battered all-purpose knife she has carried since her old colony's first day.

## Cantina Placement
- **Panels:** 1, 2
- **Frequency:** occasional

## Artwork
- **File:** frontend/static/img/characters/founder.webp
- **Prompt:** .prompts/images/characters/founder.prompt.md

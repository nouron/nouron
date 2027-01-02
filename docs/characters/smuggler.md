---
slug: smuggler
status: draft
---

# Dax — Smuggler

## Identity
- **Name:** Dax
- **Age:** 50
- **Gender:** male
- **Game Role:** bar_trade

## Background
Dax has flown routes for twenty years that appear in no Nexus register. He knows which depots wave cargo through and when the patrols change shifts. People say he has no loyalties, only prices, and he lets them say it.

## Core
- **Traits:** quiet, cautious, mistrustful, pragmatic
- **Quirk:** He sits with his back to the wall and leaves through the storeroom, never through the main door.
- **Wants:** To come and go without questions. From the Director he wants small favours that look like nothing: a name on a roster, a label, an answer over the radio.
- **Keeps quiet about:** The one cargo he never delivered. He says there was no such cargo, or that it got off.
- **Afraid of:** Deva sitting down across from him and asking.

## Voice
- **Sentences:** Short and low, with „…" right before the word that could cost him something. He finishes his sentences, but late.
- **Words:** „falls einer fragt", „ohne Papiere", „hier nicht", „gehört mir". Talks about weight, time and doors. Avoids names, „ehrlich" and „versprochen".
- **Narration:** Shows where he looks before he speaks, or what stands under the table.

Lines he would say:
1. „Falls einer fragt … ich trink hier nur was." / "If anyone asks … I'm only having a drink."
2. „Was drin ist, weiß ich nicht. Es wiegt vierzig Kilo und will nicht nass werden." / "Don't know what's in it. It weighs forty kilos and doesn't want to get wet."
3. „Der Preis steht. Die Uhrzeit … steht auch." / "The price stands. The time … stands too."
4. „Sprich leiser. Nein, noch leiser … gut." / "Talk quieter. No, quieter than that … good."
5. „Ich geh hinten raus. Du zählst bis hundert." / "I'm going out the back. You count to a hundred."

Would never say: „Auf mich kannst du dich verlassen." / "You can rely on me." (It is true, and he would rather nobody knew.)

## Relationships
- **Tomas:** Leaves the storeroom door unlocked for him. Dax pays before he drinks.
- **Maret:** He brings her medicine without papers, she pays the same evening. He charges her less than anyone and blames the exchange rate.
- **Deva:** He takes the seat farthest from hers. Both know there is a question, and neither starts.
- **Lenn:** Flew him and his crates here. He did not ask what was humming inside, and Lenn has not forgotten that.
- **Nexus:** A register he is not in.

## Everyday Life
- **Work:** Small loads, awkward hours. Checks every strap himself.
- **Habits:** Counts the exits.
- **In the cantina:** By the wall, near the storeroom, a crate at his feet.
- **Sounds and smells:** A radio turned down to a crackle, cold cargo hold, canvas straps.

## In the Game
- **Trade:** An ordinary guest offer. The goods vary, so no line names them (`game.bar.ap_cost_accept`).
- **Concern:** The player covers for him for AP, and it always works out (`game.bar.concern`: `ap_cost.smuggler`, `success_chance.smuggler`).
- **Reward:** A free drone (`game.bar.concern.smuggler.ship_id`). Without a free berth it waits and is lost after a while (`game.hangar.pending_decay_ticks`).
- **Codex:** Each completed trade opens the next entry. The concern does not.
- **Incidents already told:** shift roster, crate with a "Filters" label, radio call; waiting for a laugh, moving seats, crate under the table, tightening a strap, a landing code older than the colony.

## Secret (authors only)
**Truth:** The cargo he never delivered was a passenger. He had been paid to bring a grown man back to his mother without telling him so. On the way the man worked it out, asked to be let off, and asked Dax not to say where. He was well when he left. Dax paid the advance back. The mother is Deva; she had hired him through a go-between and can only guess whose ship it was. Nobody pays Dax for keeping this promise.

Every run is a new colony: he never recognises the player.
- **From the start:** He is careful, and there is talk of a lost cargo. It looks like a deal gone wrong.
- **After the first finished run (`_run`):** That cargo got off by itself.
- **After the first win (`_win`):** He made a promise once, and it has to do with Deva's table.
- **Never shown:** Where the son is, Deva being told, Dax explaining himself.

## Appearance
A medium-height man with sun-darkened skin and a face that looks a few years older than it is. Short dark brown hair with first hints of grey, a three-day stubble. He wears practical, neutral clothing — a worn work jacket with several inner pockets, plain trousers, sturdy boots. No distinctive badges or markings.

## Cantina Placement
- **Panels:** 2, 3
- **Frequency:** occasional

## Artwork
- **File:** frontend/static/img/characters/smuggler.webp
- **Prompt:** .prompts/images/characters/smuggler.prompt.md

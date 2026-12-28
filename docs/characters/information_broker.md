---
slug: information_broker
status: draft
---

# Vesper — Information Broker

## Identity
- **Name:** Vesper
- **Age:** 47
- **Gender:** female
- **Game Role:** bar_trade

## Background
Vesper sells information about prices, staff changes and faulty equipment. She rarely comes, but usually with something the colony can use right now. The colonists believe that the plug behind her ear records everything, and they talk more quietly around her.

## Core
- **Traits:** composed, precise, courteous, curious
- **Quirk:** She repeats what somebody said weeks ago, word for word, and touches the plug behind her ear.
- **Wants:** To hear more than she says. From the Director she wants to be told things, the dull ones too.
- **Keeps quiet about:** Herself and the plug. Asked where she is from, she names a price.
- **Afraid of:** Someone who knows about such devices asking to look at the plug.

## Voice
- **Sentences:** Complete and in order, like a short briefing: first the matter, then the terms. She never breaks off, except once (`_win`).
- **Words:** „ich schlage vor", „das war umsonst", „dazu sage ich nichts", „wörtlich". Says „ich habe", not „ich hab". Says „du", politely. Avoids slang, „glaube ich" and „ungefähr".
- **Narration:** Shows her still hands, a finger at the plug, or other people lowering their voices. She never writes anything down.

Lines she would say:
1. „Das war umsonst. Das Nächste kostet etwas." / "That was free of charge. The next one is not."
2. „Du hast gesagt: ‚Das merkt keiner.' Vor elf Solen, an diesem Tisch." / "You said, 'Nobody will notice.' Eleven Sols ago, at this table."
3. „Zwei Dinge. Das zweite wird dir nicht gefallen." / "Two things. You will not like the second."
4. „Rede ruhig weiter. Ich höre gern zu." / "Do go on. I like listening."
5. „Woher ich komme? Das kannst du kaufen." / "Where I come from? You can buy that."

Would never say: „Warte, das muss ich mir aufschreiben." / "Wait, I have to write that down." (She keeps it anyway, and a note would show that the plug does nothing.)

## Relationships
- **Tomas:** Knows as much as she does and sells none of it. She has stopped asking him.
- **Zara:** Has seen through the plug. Vesper paid for her evening, and Zara has not mentioned it since.
- **Orin:** They trade facts. He pays her to find out how quiet a colony is at night, and she wonders what he wants with that.
- **Nexus:** She lets people think that she has contacts there. She neither confirms nor denies it.

## Everyday Life
- **Work:** Travels from colony to colony and listens in mess halls, repair shops and queues.
- **Habits:** Always lets the other person finish. Leaves a room when music starts.
- **In the cantina:** Sits near two tables that are talking and drinks slowly.
- **Sounds and smells:** Conversations dropping to a whisper around her. She smells of nothing, and Zara once lost a bet on that.

## In the Game
- **Trade:** An ordinary guest offer. The goods vary, so no line names them (`game.bar.ap_cost_accept`).
- **Concern:** The player tells her about the colony for AP, and it always works out (`game.bar.concern`: `ap_cost.information_broker`, `success_chance.information_broker`).
- **Reward:** She finds a mistake in the plans: a voucher that takes AP off the next upgrade level the colony completes. It does not expire (`game.bar.concern.information_broker.discount_ap`).
- **Codex:** Each completed trade opens the next entry. The concern does not.
- **Incidents already told:** the player's name at the bar, whispering at the next table, the whistled song, an hour of listening without notes.

## Secret (authors only)
**Truth:** The plug has been dead for years. Vesper simply remembers everything she hears, and always has. When it broke she noticed no difference. She keeps wearing it because people put up with a device that records them, but they stop talking to a person who forgets nothing.

Every run is a new colony: she never recognises the player.
- **From the start:** Everyone believes in the recording device, and she touches it when asked. She takes no notes.
- **After the first finished run (`_run`):** She cannot get rid of things: a badly whistled song from nine years ago.
- **After the first win (`_win`):** People forgive a device for keeping everything. She leaves the rest open.
- **Never shown:** Anyone saying that the plug is dead as a fact, her using a memory against somebody.

## Appearance
A middle-aged woman with dark, closely cropped hair and a calm, expressionless face that gives little away. She wears simple, well-fitting clothing in dark neutral tones — no jewellery except for a small, unobtrusive data plug behind her right ear. Her hands always rest quietly on the table.

## Cantina Placement
- **Panels:** 2, 3
- **Frequency:** rare

## Artwork
- **File:** frontend/static/img/characters/information_broker.webp
- **Prompt:** .prompts/images/characters/information_broker.prompt.md

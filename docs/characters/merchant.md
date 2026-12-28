---
slug: merchant
status: draft
---

# Corvan Ashe — Traveling Merchant

## Identity
- **Name:** Corvan Ashe
- **Age:** 57
- **Gender:** male
- **Game Role:** none — he is not in `game/src/data/config/characters.ts`; his rules are in `game/src/rules/merchant.ts`

## Background
Corvan has spent thirty years hauling cargo between colonies that are too small and too poor to matter to anyone else. He answers to no company and no contract. He stays for a day or two, does his business in the cantina and flies on.

## Core
- **Traits:** shrewd, well-travelled, dryly humorous, generous when nobody is looking
- **Quirk:** He prices everything aloud, even things that are not for sale.
- **Wants:** A good margin and a better story. From the Director he wants a quick yes or a quick no, and something to tell at the next stop.
- **Keeps quiet about:** The second column in his ledger. He closes the book and quotes a price for something in the room.
- **Afraid of:** Running out of pages in the ledger, because a new one would have only one column.

## Voice
- **Sentences:** Fast, one after another, mostly with a sum in them. He corrects himself downwards. He slows down only for stories about routes.
- **Words:** „macht zusammen", „unter Freunden", „geschenkt", „rechne mit", „nächster Halt". Says „du" to everyone. Avoids „wir": he says „ich", and hesitates before it. Never names the goods or prices that the dialog shows.
- **Narration:** Shows the loupe, the pockets of his coat, a tally mark in the ledger.

Lines he would say:
1. „Das Lachen da drüben? Vier Credits. Mit Bart sechs." / "That laugh over there? Four Credits. Six with the beard."
2. „Rechne mit: ein Tag Flug, zwei Tage Regen, und du guckst nur!" / "Do the sum: one day's flight, two days of rain, and you're just looking!"
3. „Der Brief kostet Porto. Was drinsteht, kostet nichts, das frag ich nicht." / "The letter costs postage. What's in it costs nothing, I don't ask."
4. „Zwei Tage nur Steine, langweilig! Fen war sofort unterwegs." / "Two days of nothing but rocks, dull! Fen set off at once."
5. „Morgen bin ich weg. Überlegen darfst du bis dahin umsonst." / "I'm gone tomorrow. Until then, thinking it over is free."

Would never say: „Das ist unbezahlbar." / "That's priceless." (Everything has a price; for one column he has simply stopped working it out.)

## Relationships
- **Tomas:** They haggle over his beer at every visit. He always ends up paying the full price.
- **Zara:** He posts her letters. She pays the postage without betting on it, and he does not ask, although he prices everything else aloud.
- **Fen:** They swap news about routes. He tells her which ones are dull, and those are the ones she takes.
- **Nexus:** Too slow for him and too fond of forms. He flies where it takes them weeks.

## Everyday Life
- **Work:** Flies, loads, reckons. Keeps his ledger by hand.
- **Habits:** Adds up twice.
- **In the cantina:** At a table on every Sol of his visit, satchel in front of him.
- **Sounds and smells:** Pencil on paper, a cold coat, foreign tea.

## In the Game
- **Trade:** Visits a colony with a cantina at irregular intervals (`game.merchant`: `first_appearance_*`, `interval_*`, `duration_ticks`). He sells special wares for Credits (`items`), buys organics at a fixed price and sells one lot of resources (`commodity`). The dialog is titled "Travelling Merchant" and shows no line of his.
- **Encounter, concern, relationship, codex:** None.
- **Incidents already told:** Zara's letter.

## Secret (authors only)
**Truth:** He used to fly with a partner. She kept the ledger and had her own column for her half. She died years ago, of an illness. He still fills in her column and rounds up in her favour, so that she is always a little ahead of him.

Every run is a new colony: he never recognises the player.
- **From the start:** He adds up twice and closes the book when somebody looks. It looks like a trader protecting his margin.
- **After the first finished run (`_run`, not supported for him yet):** He divides a profit in two, although he flies alone.
- **After the first win (`_win`, not supported for him yet):** He makes a small mistake in his sums, sees it and leaves it in.
- **Never shown:** Her name, how she died, anyone reading the column.

## Appearance
A weathered man in his mid-fifties with a short grey beard and a face read like a shipping manifest — sun and static damage in equal measure. He wears a heavy, well-worn travel coat lined with dozens of small pockets, a satchel strap slung across one shoulder. A worn ledger covered in handwritten tally marks is always tucked under one arm, and he holds a small handheld appraisal loupe up in the other, as if mid-transaction. His eyes are calculating but not unkind — the look of someone always doing the math, but not unwilling to let you win once in a while.

## Cantina Placement
- **Panels:** 0
- **Frequency:** occasional

## Artwork
- **File:** frontend/static/img/characters/merchant.webp
- **Prompt:** .prompts/images/characters/merchant.prompt.md

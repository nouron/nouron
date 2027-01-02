---
slug: prospector
status: draft
---

# Fen — Veteran Prospector

## Identity
- **Name:** Fen
- **Age:** 58
- **Gender:** female
- **Game Role:** bar_trade

## Background
For thirty years Fen has been looking for deposits that the survey teams missed. She comes to the colony to stock up on supplies, and for Tomas's beer, or so she says. When she says that a place is worth the walk, people go.

## Core
- **Traits:** pragmatic, dry, approachable, restless
- **Quirk:** She judges the weight and value of everything she picks up. Only the stone in her jacket pocket she calls worthless.
- **Wants:** A reason to set out again. From the Director she wants somebody who comes along and carries.
- **Keeps quiet about:** One crossed-out spot on her map. She says that there is nothing to be had there, before anyone has asked.
- **Afraid of:** Having nothing left to look for.

## Voice
- **Sentences:** Short and dry. Finding first, number second, price third. „…" only when she talks about not travelling.
- **Words:** weights, grades and distances: „dreihundert Gramm", „gute Qualität", „zwei Stunden von hier", „halber Preis". Says „du" and „ich hab". Avoids „Glück", „bestimmt" and praise. Mining terms only if the sentence explains them; say „da ist nichts zu holen", never „taub".
- **Narration:** Shows her lifting something and putting it down, her map, or dust falling out of her things.

Lines she would say:
1. „Zwei Kilo. Eins davon ist Dreck." / "Two kilos. One of them is dirt."
2. „Schöner Tisch. Vier Credits, wenn er nicht wackelt." / "Nice table. Four Credits, if it doesn't wobble."
3. „Vielleicht liegt da was. Vielleicht gehst du nur spazieren." / "There might be something there. Might just be a nice walk."
4. „Bis morgen. Dann bin ich weg." / "Till tomorrow. Then I'm gone."
5. „Da brauchst du nicht hin. Da ist nichts." / "No need to go there. There's nothing."

Would never say: „Noch ein Fund, dann höre ich auf." / "One more find and I'll stop." (Stopping is what she runs from.)

## Relationships
- **Tomas:** She says that she comes back for his beer. He has tasted it and says nothing.
- **Corvan:** They swap news about routes. He tells her which ones are dull, and those are the ones she takes.
- **The stranger:** Fen once saw swept tracks behind the colony and asked nothing. The stranger noticed that she did not ask.
- **Nexus:** Its survey teams fly over. She walks.

## Everyday Life
- **Work:** Walks for days, takes samples, sells what she can carry.
- **Habits:** Repairs her boots herself, again and again. Folds her map before anyone can read it.
- **In the cantina:** Sits near the door with her pack beside her. Never stays for more than a few evenings.
- **Sounds and smells:** Buckles, dust trickling onto the table, glue.

## In the Game
- **Trade:** An ordinary guest offer. The goods vary, so no line names them (`game.bar.ap_cost_accept`).
- **Concern:** The player follows a lead with her for AP. It can fail, and then the AP are spent and nothing is found (`game.bar.concern`: `ap_cost.prospector`, `success_chance.prospector`).
- **Reward:** Regolith, a share of the find (`game.bar.concern.prospector.regolith_min`, `regolith_max`). She must stay an occasional chance, not a steady source (GDD §12).
- **Codex:** Each completed trade opens the next entry. The concern does not.
- **Incidents already told:** appraising a glass and boots, swept tracks (in the stranger's codex), folding the map, gluing a sole, putting away the stone, a dig that works and one that does not, old drill holes in a straight line.

## Secret (authors only)
**Truth:** Fen once found a deposit that would have made her rich. Then she would not have had to search any more, and searching is her life. So she told everybody that there was nothing to be had there, crossed the spot out and moved on. The stone in her pocket is from that place. It is the only thing she ever lies about.

Every run is a new colony: she never recognises the player.
- **From the start:** She has a price for everything but the stone. It looks like a keepsake.
- **After the first finished run (`_run`):** One big find, and she would sit at the same window every evening. Meanwhile she glues the same sole for the fourth time.
- **After the first win (`_win`):** She puts the stone away and asks what you do the morning after you have found everything.
- **Never shown:** Where the deposit is, her admitting it, somebody else finding it.

## Appearance
A compact, weathered woman with broad shoulders and a face deeply bronzed by sun and dust. Her hair is short and dark grey, worn close to the head. She wears heavy prospecting clothes with dust in every seam, a wide belt with tool mounts, and sturdy, multiply repaired boots.

## Cantina Placement
- **Panels:** 1, 2
- **Frequency:** occasional

## Artwork
- **File:** frontend/static/img/characters/prospector.webp
- **Prompt:** .prompts/images/characters/prospector.prompt.md

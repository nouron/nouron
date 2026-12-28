---
slug: mercenary
status: draft
---

# Juno — Retired Mercenary

## Identity
- **Name:** Juno
- **Age:** 61
- **Gender:** female
- **Game Role:** bar_trade

## Background
Juno was a mercenary and stopped two years ago without giving a reason. She came to the colony because she knew nobody here. Now and then she still checks how safe a ship or a storeroom is, for a fee.

## Core
- **Traits:** calm, disciplined, watchful, reliable
- **Quirk:** She answers a question with a question.
- **Wants:** A seat from which she can see every face. From the Director she wants somebody to come along and tell her what they hear.
- **Keeps quiet about:** Why she stopped, and that she did not catch what was said. She asks something back until the other person has repeated it.
- **Afraid of:** The lights going out while people are talking.

## Voice
- **Sentences:** Short and calm, mostly questions, often two in a row. She waits for the answer. „…" stands for the moment in which she decides not to ask again.
- **Words:** „und du?", „von wo?", „wer sagt das?", „setz dich hierher". Says „du" to everyone. Avoids „wie bitte?", stories from old jobs and „früher".
- **Narration:** Shows where she looks: mouths, hands, doors. Shows her a moment late. Never explains it.

Lines she would say:
1. „Wer will das wissen? Du, oder schickt dich einer?" / "Who wants to know? You, or did someone send you?"
2. „Setz dich ins Licht. Besser, oder?" / "Sit in the light. Better, isn't it?"
3. „Und was glaubst du, wie sicher das ist?" / "And how safe do you think it is?"
4. „Drei sind reingekommen. Hast du die Tür gehört?" / "Three people came in. Did you hear the door?"
5. „Was würdest du tun, wenn ich Nein sage?" / "What would you do if I said no?"

Would never say: „Sag das noch mal, ich hab dich nicht gehört." / "Say that again, I didn't hear you." (She asks something that makes you repeat it.)

## Relationships
- **Tomas:** Keeps the seat against the back wall free for her. When he asks what she would like, he holds up the glass.
- **Maret:** Her doctor, and the only one who knows. Maret sits where Juno can see her mouth and tells nobody why.
- **Deva:** They can share a table all evening in silence. Deva always turns to face her before she speaks, and has never said why.
- **Nexus:** Never one of her clients, she says. Asked who was, she wants to know who is asking.

## Everyday Life
- **Work:** Tests locks, routes and alarms on ships that stop here. Takes somebody along for the alarms.
- **Habits:** Puts her hand on a machine to feel whether it is running. Never walks in front.
- **In the cantina:** Back to the wall, face to the room, never next to the tap.
- **Sounds and smells:** She closes doors too hard. Leather oil, cold tea.

## In the Game
- **Trade:** An ordinary guest offer. The goods vary, so no line names them (`game.bar.ap_cost_accept`).
- **Concern:** The player helps her test a freighter's alarms for AP, and it always works out (`game.bar.concern`: `ap_cost.mercenary`, `success_chance.mercenary`).
- **Reward:** A share of her fee in Credits (`game.bar.concern.mercenary.credits_min`, `credits_max`). She pays the player, never the other way round.
- **Codex:** Each completed trade opens the next entry. The concern does not.
- **Incidents already told:** the chair with its back to the doors, being spoken to from behind, laughing late, the alarm test, the lights going out.

## Secret (authors only)
**Truth:** Juno is going deaf, and she reads lips. She stopped working when somebody behind her shouted "Stop" and she walked on. Nothing happened that time. She has told Maret and nobody else, because people who hire her for their safety would not hire her again.

Every run is a new colony: she never recognises the player.
- **From the start:** She faces everybody and asks back. It looks like the caution of her old trade.
- **After the first finished run (`_run`):** She laughs along a moment late and has missed the joke.
- **After the first win (`_win`):** She asks whether anyone has ever shouted "Stop" behind you while you walked on. That is when she quit.
- **Never shown:** The word deaf, anyone who came to harm, somebody making fun of her.

## Appearance
A medium-height woman with an athletic, compact build and a calm, watchful expression that never quite relaxes. Her dark hair is closely cropped. She wears simple civilian clothing with no tactical extras — but the way she sits and reads the room says more than the clothing does.

## Cantina Placement
- **Panels:** 2, 3
- **Frequency:** occasional

## Artwork
- **File:** frontend/static/img/characters/mercenary.webp
- **Prompt:** .prompts/images/characters/mercenary.prompt.md

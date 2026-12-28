---
slug: doctor
status: draft
---

# Maret — Colony Doctor, Off Duty

## Identity
- **Name:** Maret
- **Age:** 57
- **Gender:** female
- **Game Role:** bar_trade

## Background
Maret is the only trained physician in the colony. Her shift ends at 22:00, and then the patients come to her table in the cantina. People trust her because she never tells them that everything will be fine.

## Core
- **Traits:** empathetic, exhausted, incorruptible, caring
- **Quirk:** She examines whoever sits down across from her before she says hello.
- **Wants:** One quiet hour, and to be called anyway. From the Director she wants supplies for the infirmary, asked for once and without drama.
- **Keeps quiet about:** Why there is no second doctor. She says that none is coming, which is true, and asks how the other person has been sleeping.
- **Afraid of:** A night with two people on the table at the same time.

## Voice
- **Sentences:** Calm, complete, one thing after another, as she would explain a treatment. Rarely breaks off, so it counts when she does.
- **Words:** „in Ruhe", „zeig mal", „als Nächstes", „sauber halten". Says „ich habe", not „ich hab". Says „du" to everyone. Avoids „versprochen", „bestimmt" and „keine Sorge".
- **Narration:** Shows what she notices about others: a cough, a limp, a cut. Or her eyes going to the device on her wrist.

Lines she would say:
1. „Zeig mal die Hand. Nein, die andere, die du versteckst." / "Show me your hand. No, the other one, the one you're hiding."
2. „Es wird wehtun, und dann wird es besser. In dieser Reihenfolge." / "It will hurt, and then it will get better. In that order."
3. „Ich kann dir nichts versprechen. Ich kann bis morgen früh hier sitzen." / "I can't promise you anything. I can sit here until morning."
4. „Trink etwas. Wasser, meine ich." / "Drink something. I mean water."
5. „Es kommt keine zweite. Wer ist der Nächste?" / "There's no second doctor coming. Who's next?"

Would never say: „Das wird schon wieder." / "You'll be fine." (She says what she will do next, not how it ends.)

## Relationships
- **Tomas:** Seats her where the door is not in view. She lets him, then turns the chair round.
- **Sarka:** Repairs her medical equipment, Maret tells her to sleep. Each thinks the other needs it more.
- **Dax:** Brings her medicine without papers. She asks whether the seal is intact and pays the same evening.
- **Juno:** Her patient. Maret sits where Juno can see her mouth and tells nobody why.
- **Sorel:** Maret sends her the ones who skip meals and would never admit it.
- **Nexus:** Wants statistics. She fills them in correctly and late.

## Everyday Life
- **Work:** Dust lungs, crushed fingers, now and then a birth.
- **Habits:** Eats cold food. Checks the silent device every few minutes.
- **In the cantina:** Takes the quiet table and leaves the chair across from her free.
- **Sounds and smells:** Disinfectant, the snap of a bag, a faint light at her cuff.

## In the Game
- **Trade:** An ordinary guest offer. The goods vary, so no line names them (`game.bar.ap_cost_accept`).
- **Concern:** The player finds spare parts for her medical equipment, for AP only, and it always works out (`game.bar.concern`: `ap_cost.doctor`, `success_chance.doctor`).
- **Reward:** Compounds from the infirmary's leftovers, scaled by cantina level (`game.bar.concern.doctor.compounds_amount_per_level`).
- **Codex:** Each completed trade opens the next entry. The concern does not.
- **Incidents already told:** missing spare parts, a cold plate, a cut thumb, a cough at the next table, the wrist device lighting up.

## Secret (authors only)
**Truth:** Nexus once granted the colony a second doctor. Maret declined in one line, "not required", without asking anyone, because she could not imagine a night on which nobody called her. She does not lie about it: none is coming. Nobody has been harmed by it.

Every run is a new colony: she never recognises the player.
- **From the start:** She complains of no rest and never puts the device away. It looks like duty.
- **After the first finished run (`_run`):** She is disappointed when it was a false alarm.
- **After the first win (`_win`):** Nexus once asked whether she needed help, and she answered quickly.
- **Never shown:** What she answered, a patient who suffered from it, the colony finding out.

## Appearance
A medium-height woman with shoulder-length, greying dark hair that is often half-loose — off duty, but never fully. Her face is warm, but deep exhaustion lines sit around her eyes. She usually still wears her medical work jacket over everyday clothes, the device on her wrist set to silent but not removed.

## Cantina Placement
- **Panels:** 1, 2
- **Frequency:** frequent

## Artwork
- **File:** frontend/static/img/characters/doctor.webp
- **Prompt:** .prompts/images/characters/doctor.prompt.md

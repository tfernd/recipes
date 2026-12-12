# Recipes of Renault-Fernandes

A bilingual (en/fr) family cookbook. One YAML file per recipe under `recipes/<course>/`. The build turns them into one shareable file, `dist/Renault-Fernandes-Recipes.html`.

This file has two parts, for two readers:

- **Part 1: Writing recipes.** For anyone who adds or edits a recipe, including people who only have the shared HTML. The build copies Part 1, and only Part 1, into that HTML.
- **Part 2: This repo.** For the maintainers and their AI assistants. It never leaves the repo.

# Part 1: Writing recipes

<!-- shared:start -->

Every recipe is one object with the fields below. In the repo it is a YAML file; in the shared HTML it is a JSON object with the same field names. The examples use YAML because it is easier to read.

## The recipe

`id` matches `^[a-z0-9]+(?:-[a-z0-9]+)*$`. Every human string is `{en, fr}` with the same facts, times, and temperatures. French is kitchen French. English is kitchen English. No flag emoji or `Country • Technique` in subtitles. No non-Latin script in `fr`. Loanwords (`dosa`, `tawa`, `za'atar`, `mantecatura`) are `*italic*`.

```yaml
id: my-recipe-slug
title: { en: English Title, fr: Titre français }
subtitle: { en: One sensory line, fr: Une ligne sensorielle }
collection: family_heritage   # or world_classics
course: main_savory           # dessert_sweet, flatbread_dough, soup_veloute, starter_snack
appliance: stovetop_pot       # stovetop_pan, oven, microwave, deep_fry, no_cook
difficulty: 2                 # 1, 2, or 3
baseServings: 4
yieldUnit: { en: servings, fr: portions }
timings: { prepMin: 20, cookMin: 45, restMin: 10, totalMin: 75 }
thermal:
  tempC: 180                  # null if no set temperature
  label: { en: Oven 180°C, fr: Four 180 °C }
  vessel: { en: Dutch oven, fr: Cocotte }
tags: [beef]
ingredients:
  - item: { en: Olive oil, fr: Huile d'olive }
    amount: 30                # number or null. Never a quantity inside item.
    unit: ml                  # g, ml, l, pinch, large, piece, pieces, tbsp, tsp, pot, can, bunch, sprigs, cube, sachet, portion, portions. "" when amount is null.
    notes: { en: extra virgin, fr: vierge extra }   # optional
steps:
  - { en: "**Sear** the meat.", fr: "**Saisir** la viande." }
  - en: "**Cover** and cook **45 minutes** without lifting the lid."
    fr: "**Couvrez** et laissez cuire **45 minutes** sans soulever le couvercle."
    timer:                      # optional: only for a wait you can turn away from
      minutes: 45
      label: { en: Lid on, fr: À couvert }
  - en: "**Simmer** uncovered **20 minutes**, stirring every **4 minutes**."
    fr: "**Mijotez** à découvert **20 minutes**, en remuant toutes les **4 minutes**."
    timer:
      minutes: 20
      label: { en: Simmer, uncovered, fr: Mijoter à découvert }
      every:                    # optional: a nudge inside the wait
        minutes: 4
        label: { en: Stir, fr: Remuez }
      # rounds: 4               # optional: the whole wait repeated, 4 times
science: { en: "...", fr: "..." }
proTips:
  - en: "Pat the meat dry, then salt it. Surface water steams and blocks the **Maillard** crust."
    fr: "Séchez la viande, puis salez. L'eau de surface cuit à la vapeur et empêche la croûte de **Maillard**."
  - en: "Leave the pieces still until they **release** on their own. Pulling early tears the crust."
    fr: "Laissez les morceaux jusqu'à ce qu'ils se **détachent** seuls. Tirer trop tôt arrache la croûte."
gotchas:
  - en: "[alert]Do not crowd the pan[/alert]. The temperature drops, the meat boils in its juice, and it turns grey."
    fr: "[alert]Ne surchargez pas la poêle[/alert]. La température chute, la viande bouillonne dans son jus et devient grise."
  - en: "[alert]Do not cover the pot during the sear[/alert]. Trapped steam softens the crust you just built."
    fr: "[alert]Ne couvrez pas pendant la saisie[/alert]. La vapeur enfermée ramollit la croûte."
ideas:                          # optional, zero to three
  - en: "**With carrots.** Add them with the onion. They sweeten the sauce and need the same time."
    fr: "**Aux carottes.** Ajoutez-les avec l'oignon. Elles adoucissent la sauce et cuisent dans le même temps."
    ingredients:                # optional, same shape as the main list, for baseServings
      - item: { en: Carrot, fr: Carotte }
        amount: 150
        unit: g
        notes: { en: small dice, fr: en petits dés }
```

**Counts.** `difficulty` is 1, 2, or 3. `proTips` and `gotchas` are lists: one is the floor, two is normal, three only when a third fact is real. Do not pad. Do not repeat the same fact in the steps, the science, and a tip.

**Same voice for both collections** (`family_heritage` and `world_classics`): a cook telling another cook what happens. Say helps, usually, aim for, about. Save never / always / only for safety or a real constraint.

**From a source text.** The source is the recipe. Do not change its yield or its ratios. Translate the words into the fields above.

**Servings.** `baseServings` is the number the source cooks for: "serves 4", "pour 6", "4 people" → `4` or `6`. The page multiplies every amount by the reader's servings divided by `baseServings`, so this number is the baseline, not a guess at a bigger batch. `yieldUnit` names what that count is: `{en: servings, fr: portions}` for plates, `{en: pieces, fr: pièces}` for cookies, breads, or molds. If the source states no count, use the number of pieces it tells you to divide into. If it states neither, set `baseServings` to the count the written amounts already make and say so.

**Units.** One ingredient, one line. `amount` is a number. `unit` is a code. The name carries no quantity. Keep the source's measure when it is already a code: grams stay `g`, millilitres stay `ml`, a pinch stays `pinch`, a tablespoon stays `tbsp`, a teaspoon stays `tsp`. Convert only when the source uses a measure the recipe does not have:

- cup → `240 ml` for liquid (water, milk, stock). For flour, sugar, butter, and rice, use grams, not a cup of millilitres: 1 cup flour `120 g`, 1 cup sugar `200 g`, 1 cup butter `225 g`, 1 cup rice `185 g`.
- tablespoon that you must convert → `15 ml`. Teaspoon → `5 ml`. Prefer leaving `tbsp` and `tsp` as the code.
- ounce → `28 g`. Fluid ounce → `30 ml`. Pound → `454 g`.
- "1 onion", "2 cloves", "1 bay leaf" → `amount` plus `piece` (or `large` for a large egg). The name stays "Onion" / "Oignon", not "1 onion".
- "a handful", "some", "to taste" → `amount: null` and `unit: ""`.
- Baker's percent and words like cold, melted, sifted, or overnight → `notes`, not `item` and not `amount`.

Write the converted number in both languages' prose wherever a step repeats it. Do not leave the cup in the English step and the gram in the French step.

**Flag and badges.** `origin` is optional: `flag` is the emoji, `country` is `{en, fr}`, and only when the place is real. `country` names the country, not a region inside it. Tex-Mex is not a Mexican flag. The subtitle is one sensory line, not the science. Badges on the card are `collection`, `course`, `appliance`, `difficulty`, and `tags`. `thermal.label` is the heat plus an approximate target (`Hot pan, about 200°C`), not "screaming". `tempC` is that target or null. `vessel` is the pot, in English and in French. `restMin` holds soak, ferment, proof, chill, and marinate. `totalMin` is prep + cook + rest.

One ingredient per entry. `item.en` is English, `item.fr` is French. Baker's percents and prep notes (`cold`, `melted`) go in `notes`, not in `item`.

## Timers

A step may carry one `timer`: `minutes` and a `label` in both languages. The page shows a button on that step. The cook taps it, and the page counts down and signals the end.

- **Every step that states a time gets a timer**: lid on, oven, rest, proof, chill, soak, and also an active step such as "sweat for about **4 minutes**" or "stir about **2 minutes**". The button is optional for the cook, so it costs nothing, and the step keeps its sense cue beside the clock. A step that states a time and has no button is a gap.
- **One timer per step.** A step with two waits becomes two steps, so each wait has its own button.
- **A range takes the low end.** "8 to 10 minutes" gives `minutes: 8`. The cook checks at the low end and adds a minute if needed.
- **`minutes` is a number above 0, at most 1440.** Half a minute is `0.5`. The same number must be written in the step, in both languages: as minutes, as hours (`2 hours` for `120`), or as seconds. This keeps the button and the sentence from drifting apart.
- **`label` is plain text**, about 24 characters, no marks. It is what the cook reads from across the room: `Rice, lid on`, `Riz à couvert`.
- **`every` is a nudge inside one wait**: stir every 4 minutes, turn every 10. It has `minutes` (strictly less than the timer's `minutes`) and a plain-text `label` of about 24 characters (`Stir`, `Remuez`). The number is written in the step, in both languages, like `minutes`. Use it when the cook must act at a steady rhythm during a wait they otherwise leave alone.
- **`rounds` repeats the whole wait**: fold the dough 4 times, 30 minutes apart. It is a whole number from 2 to 12, and it is written in the step in both languages, as a digit or as a word (`four`, `quatre`). A round that ends waits for the cook: the next one never starts by itself. Use it when the same wait comes back with the same action in between.
- `every` and `rounds` may be used together. `minutes` times `rounds` is the time they take, so it counts in the total below.
- Timers do not change with the servings. Together they never exceed `totalMin`, each one counted as `minutes` times `rounds`.

## Ideas

`ideas` answers "what else can I do with this dish". Science says why, cues say how you know, watch-outs say what fails. An idea says what to add or swap, when, and what it changes. Every recipe should have ideas.

- **Aim for two.** One only if only one real idea exists. Three only when a third is genuinely good. Zero only when no idea can be sourced. Each idea is a different kind of change: add an ingredient that cooks with the dish, swap one ingredient, or finish at the end. Never pad. Write one only from a fact you checked.
- **Each entry** is `{en, fr}` with the name in `**bold**`, what to add or swap, at which step, and what changes in the dish: taste, texture, or time. If the stock ratio or a time moves, say so.
- **Quantities are structured.** An entry may carry `ingredients`, in the same shape as the main list. The amounts are for `baseServings` and scale with the servings. The prose carries no quantity, the same rule as an ingredient name.
- **It stays the same dish.** More than two ingredients changed, or a different method, is a new recipe.
- The other rules apply: shop in France, no tool the recipe does not use, the same facts and marks in both languages.

## Write to teach

The reader cooks to learn the process, not only to follow it. Every field answers "what is happening, and how do I know?"

- **Steps give the sense cue, not only the clock.** Say what the cook sees, hears, or smells at the end of the step. Weak: `Stir for 2 minutes to toast.` Strong: `Stir about **2 minutes**: each grain takes a glossy coat of fat, the tips turn translucent, and the pan smells faintly nutty.`
- **Science tells a story in order.** Walk through the stages the food goes through (rinse → toast → simmer → rest). Give each stage one change in the food. Open with the goal of the dish in one short sentence. No lecture on every ingredient.
- **Cues are checks the cook can do.** A texture, a sound, a look, and what it tells you: `the rice should **rustle** like dry sand … if it clumps, it went in wet`. The key ratio goes in a cue with `[accent]`, plus how to keep it when scaling.
- **Watch-outs are failure → what you see → the fix.** Weak: `Don't lift the lid.` Strong: `[alert]Lifting the lid during the **15 minutes**[/alert]. Steam escapes, the top stays hard while the bottom overcooks … Check only after the rest.`
- **Plain, concrete words.** Short sentences, active verbs, no "cells burst" drama, no vague "aroma of the grains". French reads like a French cookbook (`faites suer`, `égrenez`, `frémissement franc`), not a translation. Do not repeat a word inside its own gloss (`nacrage … (*nacrage*)`).

**Steps.** Actions only, imperative. Every step has `**bold**` on the action, the time, or the temperature, in both languages.

**Useful cues** (`proTips`). What success looks like, plus why. Not a second copy of a step. Each entry has `**bold**` on the cue, in both languages.

**What to watch** (`gotchas`). Each entry is `[alert]the failure[/alert]`, then what you see, then the fix. One `[alert]` pair per entry, same count in French. No named stunts ("The Sponge Effect"), no all-caps, no exclamation.

**Science** (the sheet title is "Why it works"; it is a fold the reader opens on purpose). This is where the cook learns the process. Write it like a cook explaining over the stove, not a lab note. No word cap, but every paragraph earns its place.

*Shape.* Paragraphs split by a blank line (in YAML a `|-` block; in JSON `\n\n`), in this order:

1. **The goal.** One sentence: what a good version of this dish is. (`A good chili is a thick sauce that **clings** to every spoonful.`)
2. **One paragraph per stage** that changes the food, in cooking order: rinse, toast, rest, simmer. Three to five paragraphs in all. Each answers: what happens in the food, what the cook sees, and why the step exists. Two to four sentences.
3. **The stage that most people skip** (the rest, the cold water, the lid off) always gets its own paragraph. That is the lesson.

*Content.*

- Say the plain thing first, the term second: `the starch softens and swells. Cooks call this **gelatinization**`. Use a science word (gelatinization, Maillard, coagulation, gluten, emulsion) only when that word is the mechanism.
- One mechanism thread from start to finish. Do not explain every ingredient, and do not close with a punchline that repeats the paragraph.
- It must match the steps: same times, same quantities, same order. A tool or ingredient the recipe does not use does not appear.
- Facts you checked, not memory. A range (`about 80–85°C`) beats a fake threshold. If the cause is not settled, say so in one sentence. Do not argue with a wrong theory and then correct it.
- The cause goes before the result: `with only a third of the water, you can whisk out every lump *before* the batter turns thin`.

*Marks.* Long paragraphs need anchors for the eye.

- **Bold** one or two phrases per paragraph: the change in the food (`**seals the dry flour inside**`), a time (`**2 hour** rest`), or the cue (`turns **glossy**`). Never an article or an empty verb.
- *Italic* a named reaction or loanword (`*Maillard reaction*`, `*nacrage*`), or the one word that turns the sentence (`*before*`). One or two per recipe, not per paragraph.
- Same marks on the same facts in French, so the counts match.

*Voice.* Short sentences, active verbs, concrete nouns. `The rice falls apart under a fork`, not `optimal granular separation is achieved`. No drama (`cells burst`), no filler (`the aroma of the grains`). The French reads like a French cookbook, not a translation, and never repeats a word inside its own gloss.

*Worked example* (modelled on a pilaf, shortened; EN then FR):

```yaml
science:
  en: |-
    The whole point of a pilaf is rice where every grain stays **whole** and falls away from its neighbours. Stickiness comes from starch, so the method is really about managing it.

    Rinsing washes off the **loose starch dust** left from milling. Left on, that dust dissolves into the stock and glues the grains together.

    Once the lid is on, the grains soak up the hot stock and the starch inside softens and swells. Cooks call this **gelatinization**. It works from the **outside in**, which is why the centre is the last part to turn tender.
  fr: |-
    Tout l'intérêt d'un pilaf, c'est un riz dont chaque grain reste **entier** et se détache de ses voisins. Ce qui colle, c'est l'amidon : toute la méthode consiste à le maîtriser.

    Le rinçage enlève la **poussière d'amidon** laissée par le polissage. Si on la garde, elle se dissout dans le bouillon et colle les grains entre eux.

    Une fois couvert, le grain absorbe le bouillon chaud et l'amidon à l'intérieur ramollit et gonfle. C'est la **gélatinisation**. Elle avance **de l'extérieur vers le cœur** : voilà pourquoi le centre est le dernier à devenir tendre.
```

`science` is cause, change in the food, and the gesture that follows. A tip or gotcha that names a tool or ingredient the recipe does not use is wrong. Fix it. A required move belongs in `steps`, not only in a tip.

**Missing science, cues, or watch-outs.** A source that only lists ingredients and steps is not finished. Do not invent the mechanism, the cues, or the failures from memory and file them as fact. Check a reliable source (a food-science page, a standard culinary reference, or the method the dish actually uses). If that does not settle it, say the claim is unsettled instead of writing it as fact. Then write `science`, `proTips`, and `gotchas` in English and in French from what was checked, and say what you checked. A recipe with empty science, no cue, or no watch-out is incomplete.

## Markup, in English and in French

Bold, italic, and alert are required, not optional. The checker rejects a step or a cue with no `**bold**`, and it rejects a count that differs between languages. Every human field is written twice, `en` and `fr`. The French is not a copy of the English, but it carries the same facts and the same markup counts. If the English has one `**bold**`, one `*italic*`, and one `[alert]`, the French has one of each, on the matching fact. Digits match too. A tag that exists in only one language is a failed recipe. A recipe with no bold in the steps, no bold in the science, no bold in each cue, or no `[alert]` in each watch-out is a failed recipe.

The sheet renders the marks. Bold, italic, and alert are not decoration. Each one answers a different question.

- **When to bold.** The word the cook must not miss: the action in a step (`**Sear**`), the time or temperature (`**180°C**`, `**10 minutes**`), the thickness, or the cue in a tip (`until they **release**`). The eye should land on the decision, not on "The" or "Stop". One or two spans per sentence. Bold is allowed inside `[alert]` when the failure itself contains that time or temperature: `[alert]Oil below about **180°C**[/alert]`. Never wrap the first word in bold just to have a bold; after a bulk edit, read the bold spans and fix the ones that are articles or empty verbs.
- **When to italicize.** A name kept in its own language, so the reader hears it as a name and not as an English or French word: `*dosa*`, `*tawa*`, `*za'atar*`, `*ghee*`, `*mantecatura*`. The name only, in both languages. Do not italicize ordinary nouns. Titles take italics on loanwords too (`*Chili con carne*`, `*crepes*`, `*confit*`).
- **When to alert.** The failure, and only the failure, at the start of a gotcha: `[alert]A crowded pan[/alert]`, then what you see, then the fix. One `[alert]…[/alert]` per gotcha. The tags wrap the failure, not the whole paragraph. No all-caps, no exclamation.
- **The other marks.** `==texture==` is mouthfeel, what the food should feel like. `` `90%` `` is a ratio. `[success]…[/success]` is doneness. `[warm]…[/warm]` is heat. `[info]…[/info]` is optional gear. `[accent]…[/accent]` is the key ratio. Use one only when that question is actually in the sentence.

In YAML, inside a single-quoted value write apostrophes as `''`, and quote any line that contains `*italic*` or `**bold**`, because a bare `*` starts a YAML alias. In JSON, a double quote inside text is `\"`.

## Content rules

- **Country, not a region.** `origin.country` is the country only (`Japan`, `United States`), in English and in French. Do not put a city, state, or region in that field. The region can live in the steps or the science when the method needs it.
- **Shop for it in France.** The cook shops in France. A normal French supermarket plus an Asian or Turkish grocer is the ceiling. A recipe never names a town, a shop, a brand address, or a transit line.
  - Write the French shelf name (`farine T45`, `semoule de blé dur fine`, `fumet de poisson`, `sauce de poisson`, `saindoux`, `lait de coco`, `farine de riz`, `nuoc-mâm`). Put the foreign name in `*italics*` in `notes`, in both languages.
  - Already on a French shelf: saindoux (*strutto*), semoule de blé dur fine (*sooji*), farine de riz, lait de coco, nuoc-mâm, Kiri, confit de canard. *Maida* is farine T45 or T55.
  - Rare, so adapt the method: fresh *nagaimo* becomes baking powder. *Tenkasu* becomes a spoon of batter dripped into hot oil. *Pul biber* becomes piment d'Espelette plus a pinch of mild paprika. Do not send the cook hunting for the original.
  - Asian-aisle names, still with a pantry line if the jar is missing: *okonomiyaki* sauce (or ketchup, Worcestershire, and a pinch of sugar), Japanese mayonnaise or ordinary mayonnaise, *katsuobushi* as copeaux de bonite, *aonori* or crushed nori, *beni shoga* or pale pickled ginger, *dashi* powder or a fish-stock cube, fresh perilla or mint and cilantro.
- **A cooked dish is cooked.** If the food is fried, baked, or cooked on a *billig*, do not file it as `no_cook` with cook time 0 and "No heat" just because the source stopped at the mix. The meta strip must show the pan and the heat.
- **An incomplete source is not a finished recipe.** Keep the source yield and ratios. Add the missing rest, heat, tools, doneness cues, and failures. Do not file a paste of the two lines you were handed.
- **One ferment, everywhere.** If a recipe drops an overnight or a cold rest, remove it from the steps, the clock, the tips, and the science in the same edit. Do not leave the old ferment in the "why it works" text.
- **Do not invent** titles, slogans, or UI names.
- **No personal information, anywhere.** "Renault-Fernandes" is the only name allowed. Never write a first name, email, username, home path, town, neighbourhood, shop, or anything that locates the family.

## What the checker verifies

In the shared HTML, run `validateRecipes()` in the browser console. It checks:

- `id` is unique and in the right form. Every required field is present. `difficulty` is 1 to 3. `baseServings` is above 0.
- `totalMin` = `prepMin` + `cookMin` + `restMin`.
- Every human string has both `en` and `fr`, not empty.
- Bold, italic, and `[alert]` counts match between `en` and `fr`, field by field. Numbers that differ are a warning.
- Every step, cue, and `science` has `**bold**`. Every gotcha has exactly one `[alert]…[/alert]`. There is at least one cue and one gotcha.
- Every unit, course, appliance, and collection has a label on the page.
- A step's `timer.minutes` is above 0 and at most 1440, and is written in the step text in both languages. The label has both languages and no marks. When `every` is set, its `minutes` is less than `minutes`, is written in the step in both languages, and its label has both languages, no marks, and about 24 characters. When `rounds` is set, it is a whole number from 2 to 12 and appears in the step in both languages. The timers together, each counted as `minutes` times `rounds`, fit inside `totalMin`. A step that states a time in minutes or hours and has no timer is a warning.
- A recipe with no `ideas`, or only one, is a warning.
- `ideas` has at most three entries. Each has `**bold**` in both languages, and its `ingredients` follow the same rules as the main list.

<!-- shared:end -->

# Part 2: This repo

## Quick start: add a recipe from a photo or text (do this, in this order)

1. **Look at one sibling, not the tree.** Read one YAML in `recipes/<course>/` of the same course (`chili-con-carne.yaml` is the cleanest model). `ls recipes/*` first: the dish may already exist under another id (a "lasagne" request found `classic-lasagna`, a Bolognese; the family version was added beside it, not over it). If the dish already exists, do not add a second one (user correction: a duplicate lasagne was added and the user was angry). Stop, compare the photo with the existing file, and report differences only. Edit the existing recipe only if the user says so.
2. **Write the one file** `recipes/<course>/<id>.yaml` with Write. Fill every field of Part 1. The source usually has only a title, an ingredient list and one time: you add the steps, timers, science, cues, gotchas and two ideas, and you say so.
3. **Source has no amounts?** Keep the source's ingredient list as is, take standard amounts for `baseServings` 6, and tell the user that the amounts are yours. A béchamel is 40 g butter, 40 g flour, 600 ml milk (1:1:15). Do not invent a brand: "genre Barilla" becomes "dry no-boil sheets".
4. **Titles from the source.** Use the source's title minus any possessive or personal word. Never write a family role word (mother, grandmother, father, in either language) or any first name anywhere (title, notes, comments, commit message). The family name "Renault-Fernandes" is the only allowed name.
5. **Numbers that must agree.** `totalMin` = prep + cook + rest; `cookMin` is the sum of every cooked step; timers (each `minutes` × `rounds`) sum to at most `totalMin`; a range takes its low end in `timer.minutes`; the same digits appear in the step in `en` and `fr`; `every.minutes` < `minutes`. Bold, italic, `[alert]` counts match field by field.
6. **Run once:** `export PATH=$HOME/.local/bin:$PATH && ./run.sh build && ./run.sh test`. Both pass or you fix the file. (`./run.sh all` also formats and exports; skip it for a plain recipe add: `format` may touch other files.) Expect `N recipes` in the build line and `grep -c <id> dist/*.html docs/index.html` to be 1 each.
7. **Commit** only the recipe, `docs/index.html` and any doc change. `dist/` and `export/` are git-ignored. Commit message: short, plus the attribution lines the session gives. No personal name, no model name.
8. **Push** to the branch the session names (`claude/...`), never to `main` without permission.

## Publishing (GitHub Pages)

- `build.py` writes the same page to `dist/Renault-Fernandes-Recipes.html` (git-ignored) and to `docs/index.html` (tracked). Pages serves `docs/` from `main`, so the live link is `https://tfernd.github.io/recipes/` and it updates only after the work reaches `main`.
- The session's GitHub proxy blocks `gh api repos/.../pages`, so you cannot read the Pages settings. Do not retry it. Say that the link goes live once the branch is merged (or on request, once `main` is pushed), and give the URL.
- No pull request unless the user asks. Opening one is the normal way to reach `main`.

## Environment facts that cost time before

- `uv` is `~/.local/bin/uv`; put it on PATH in the same command as `./run.sh`. `UV_NATIVE_TLS` warnings are harmless.
- `.github/` does not exist; there is no CI. The tests are the only gate.
- `plan.md` is an old plan, not a spec. Part 1 and the code are the truth.
- Ingredient `unit` codes and `tags` are free strings in the model, but `unit` must have a label in `assets/config.json`. If you need a new unit, add it there.

## Layout and commands

```
recipes/<course>/<id>.yaml     the recipes (course: dessert_sweet, flatbread_dough, main_savory, soup_veloute, starter_snack)
assets/                        template.html (page shell, icon sprite, dock), code.js (the page), timers.js (timer engine), sound.js (timer sounds, Web Audio), theme.js, css/ (theme.css tokens, components.css), components/ (card, row, sheet, list item templates), config.json, agent-guide.md
build.py                       validates the recipes, writes dist/
scripts/                       format_yaml.py, export_md.py, import_html.py, and the helpers yamlfmt.py, privacy.py
tests/                         everything that checks: pytest
dist/Renault-Fernandes-Recipes.html   the file people open and share
run.sh                         the one entry point
```

`./run.sh` runs `format` → `build` → `test` → `export`. Each step also runs alone: `./run.sh build`, `./run.sh test`, `./run.sh import FILE [--write]`. Checks live in `tests/`; anything that builds or converts lives in `scripts/`.

**Python files always use PEP 723.** Every `.py` file starts with this block, and dependencies go in it, never in a `requirements` file or a `--with` guess:

```python
# /// script
# requires-python = ">=3.12"
# dependencies = ["pyyaml>=6.0"]
#
# [tool.uv]
# exclude-newer = "14 days"
# ///
```

The `[tool.uv]` lines are required in every block. They keep `uv` from installing a package released in the last 14 days. `run.sh` passes the same `--exclude-newer "14 days"` where it uses `uv run --with` or `uvx`.

## The shared HTML

The build writes one self-describing file so someone with only that file, and their own AI assistant, can add recipes.

- A comment at the top says what the file is, where to edit, and how to check.
- `agent-guide` is a `<script type="text/markdown">` block (formatters strip plain comments, not script blocks). It holds `assets/agent-guide.md` followed by Part 1 of this file, the text between `<!-- shared:start -->` and `<!-- shared:end -->`. Part 1 must read on its own: no scripts, paths, tools, or tests. Move anything that mentions them to Part 2.
- Data lives in JSON blocks: `site-config` (labels), `recipe-schema` (generated from the Pydantic model), and `recipe-data` (the recipes). `code.js` reads them with `JSON.parse`.
- Every region is fenced with `BEGIN: name` and `END: name` markers, and `assets/agent-guide.md` lists them. A new region gets a marker and a row in that table.
- `validateRecipes()` in `code.js` repeats the recipe checks for people without pytest. When a rule in the tests or in Part 1 changes, change it there too.
- `./run.sh import FILE` reads `recipe-data` from a returned file, validates each recipe with the Pydantic model, scans it for personal information, and writes YAML only with `--write`.

## Privacy

`tests/test_privacy.py` fails when a tracked or new text file, or the built HTML, contains an email address, a home path, or a word from `.pii-denylist`. That file is git-ignored on purpose: the private words never enter the repo. The family name "Renault-Fernandes" is the only name allowed in any file. Paths in this file start at the repo root or `~`. Commit author details are personal information too: use a no-reply address.

## How you talk (for AI assistants working on this repo)

One thought, then a tool call or the answer. Do not ask permission. If the user handed the change, write it in that turn. Never end with "say if you want this done" or "I can do that next". A turn that only offers the work is a failed turn.

- **No second thought before work.** After the first thought, the next thing is a tool call or the final answer. Another thought, a status line, or a restated plan with no tool call between them is a failed turn. Do not re-plan a file you already know how to change.
- **No long silent plan.** Do not sit in thought for minutes before a tool call. If the job is big, start the first edit or script.
- **A sentence is not the action.** The line that says why you are reading or editing must sit in the same response as the tool call.
- **Before a read:** why this file, in one or two sentences, then the read. Under 80 words.
- **Before an edit:** which file, what changes, and why. Under 80 words. No code in the chat. The edit is the only copy of the code.
- **Reads are scarce.** Open the one file or search that unblocks the edit. Do not tour the tree, re-list folders, or chain reads.
- **A plan of several steps:** a summary of the work, under 150 words. High level.
- **After the work:** what changed, under 120 words, unless the user asked for a review.
- **Token budget:** thinking and chat stay short. Do not restate the plan, the rules, or the file.

## Rules that stick

- **Self-learning:** when the user corrects you, gets angry, or reports a miss, add one short lesson to this file in that same turn, before more searching. Do not make them say it twice.
- **No repetitive file reads (user correction).** When writing or editing a file, do not re-read it multiple times to verify lines. Read once only if necessary, make the edit directly, and move on.
- **Human, not mechanical (user correction).** Science crammed into one dense paragraph reads like a machine. Split it by stage and use plain words. Edit files with Edit/Write, never with terminal `echo`/`cat` heredocs. Do not run the terminal unless the user allows it, and never to rediscover what a pasted failure already says.
- **Build before test (user correction).** `test_compiled_artifact_integrity` checks that every recipe `id` is in `dist/Renault-Fernandes-Recipes.html`, so a new or renamed recipe fails until the build has run. `./run.sh all` builds before it tests; never move the test in front of the build. When the user pastes a failure, fix the cause in the file.
- **UI labels are cookbook words (user correction).** A section label is one to three plain words a printed cookbook would use (`Ingredients`, `Method`). When a label reads like a lab or a spec sheet, flag it and propose plain options. The user picks.
- **The tree wins.** The user deletes, renames, and reshapes this repo without asking. Memory and old notes are not a catalogue. Do not mention a recipe, file, or count that is not on disk now. Do not restore what they removed.
- **The asked file comes first.** If they asked for `plan.md` or another named file, write that file before scans, audits, or extra reads.
- **Edit, do not orbit.** One script or one edit starts the work. A loop of searches, dumps, and restated plans with no file change is a failed turn.
- **Do the asked work only.** No drive-by renames, refactors, or new files.
- **Do the whole set.** When the user hands a standard or a batch of problems, apply it to every recipe that fails it in that turn. Stopping after a sample is a failed turn. English and French must match on quantities, temperatures, times, thicknesses, and order.
- **Do not imply the work is done.** Describe a change as written only after the file on disk contains it. A proposal or a sketch is not the change. If you have not edited the file, or have not run the build, say so.
- **Ask before you name.** Do not invent titles, slogans, or UI names. Ask first.
- **Read a span once.** If an edit fails, form a hypothesis and fix it. Do not re-read the same lines.
- **Prettier eats `{{...}}` inside `<script>`.** Use `/* __MARKER__ */` in JS. Do not let formatters rewrite template tokens.
- **How to run code.** `uv` is `~/.local/bin/uv`. Never bare `python` or `python3`, and never search the PATH or probe interpreters. Use `./run.sh`.
  - Tests: `./run.sh test`. Do not reimplement those assertions in a one-off snippet.
  - Bulk YAML read or edit: write `/tmp/<name>.py` with the PEP 723 block above (add `pyyaml` to `dependencies`), run it with `~/.local/bin/uv run /tmp/<name>.py`, then delete it. One script loads every `recipes/**/*.yaml`. Do not open recipe files one by one. Do not commit the script.
  - A string replace on the YAML text keeps formatting. Do not round-trip a whole file through a YAML dump except through `./run.sh format`.
- **A failing test is not a prompt to cheat.** Do not weaken the test, special-case the data, or substitute a lookalike check. Stop and ask the user.
- **After a build,** confirm `dist/Renault-Fernandes-Recipes.html` actually contains the recipes, not an empty shell.

## Rendering recipe text

YAML prose carries markup (`**bold**`, `*italic*`, `[alert]`). Where the page shows the full text (steps, cues, science), pass it through `formatRichText`. Where it shows a preview (card, search index), pass it through `plainText()` and set `textContent`. Never put raw YAML text into `innerHTML` or a preview: the reader sees the `**`. A new place that shows recipe text must use one of the two.

## Swipe between recipes (user correction)

Tuning durations on stacked CSS classes did not fix the flashing; the classes and transitions fought each other. `stepModal` runs one Web Animations sequence: out (200 ms, 48px, fade) → swap content while invisible → in (320 ms, from the other side). The drag is flat, at half the finger's distance, with no rotation. Do not reintroduce class-toggle throws or tilt. If it needs tuning, change the numbers in `stepModal` only.

## URL state

The address bar mirrors the page: `?recipe=<id>&q=&course=&country=&appliance=&level=&time=&sort=&dir=&view=&lang=`. Only non-default values are written. On a server the state is the `?query`; on a page opened from disk (`file://`) it is the `#fragment`, because the browser refuses to rewrite the query of a `file://` page (it logs "Unsafe attempt to load URL"). `readUrlParams()` reads either. On a `file://` page `history.pushState` and `replaceState` get a URL that is only `#...`, never a path, not even the page's own: a path makes Chrome log "Unsafe attempt to load URL" (user correction). The shared HTML is opened from disk, so test both. `syncUrl()` runs at the end of `render()` and in `openModal` / `closeModal`; `applyUrlState()` and `syncControls()` read it at load, and an unknown value falls back to "all". A new filter, sort, or view option must get a parameter in those three functions, or the link stops reproducing the page.

## Modal strip

The recipe sheet has four stat chips (`.stat-row` > `.chip-stat`): appliance, thermal profile, cook time (`cookMin`), total time (`totalMin` = prep + cook + rest). The total chip must show the label from `assets/config.json` (`modalTotal` / `Temps Total`). A missing i18n key must not blank the label: the English word stays in the HTML as the default of `data-i18n`. Styles live in `assets/css/components.css`. Rebuild with `./run.sh build` after changing assets. The page people open is `dist/Renault-Fernandes-Recipes.html`.

## CSS rules

- **Tokens only.** `assets/css/theme.css` holds every colour value, font stack, radius, shadow, spacing step, type size and motion value. `components.css` asks for a semantic token (`--surface`, `--line`, `--text-muted`, `--accent`, `--radius-md`, `--shadow-2`, `--dur-base`, `--ease-out`). No raw colour and no palette step (`--color-flour-700`) in a component. The Tailwind palette is read from the `--color-<name>-<step>` lines in theme.css by the build, so there is one source.
- **Where a style goes.** A new value goes in theme.css first. A new look goes in components.css as one block per class, in the section it belongs to (base, icons and buttons, chips, header, controls, cards, table, rich text, sheet, ingredients, method, timers, callouts, dock, motion, print). Templates use semantic classes (`.chip`, `.callout`, `.step-row`); Tailwind utilities stay for plain layout (`overflow-x-auto`, `text-right`, `min-w-0`).
- **State is `is-*` or `data-*`.** `is-active`, `is-done`, `is-current`, `is-scrolled`, `is-entering`, `data-timer`, `data-state`, `data-open`, `data-tone`. JS toggles a class or an attribute; it never rewrites a class string. Visibility is the `hidden` attribute (`el.hidden = true`), and `[hidden] { display: none }` is the last rule of the file so it beats every display rule.
- **No ID selectors. No `!important`** except the reduced-motion block and the two swipe classes. Do not name a class like a Tailwind utility (`ring`, `shadow`, `container`, `filter`, `hidden`): the CDN stylesheet applies it too. A phone-only rule that must beat a component's `display` goes at the end of the file.
- **44px targets, 12px text.** Every tappable thing is at least `--touch` (44px) tall and wide, or sits in a row that is. No text under `--text-xs`. Body text keeps 4.5:1 contrast; `--text-faint` is for icons only. Numerals that change (clocks, amounts, counts) use `font-variant-numeric: tabular-nums` so they do not jitter.
- **Type.** Sans for everything. Serif (Playfair) only for recipe titles and step numerals. Five sizes: `--text-xs`, `-sm`, `-base`, `-md`, `-lg`.
- **Motion.** Durations and easings come from tokens. Moving things use `transform` and `opacity`; a timer bar uses `transform: scaleX(var(--p))` with a 1s linear transition so a tick does no layout work. The reduced-motion block makes everything near-instant. The swipe stays as in "Swipe between recipes".
- **Prose is left-aligned.** No `text-align: justify` and no `hyphens: auto` in the sheet. Use `.prose`.
- **Icons are inline SVG.** One sprite in `assets/template.html` (region `icons`); use `<svg class="icon"><use href="#i-name"/></svg>`, or `svgIcon("name")` in JS. A new icon is a new `<symbol>` in the sprite. Emoji stay only for the origin flag and inside the dropdown labels in config.json; chips strip them with `labelText()`.

## JS rules

- Every `data-action` goes through the one click listener and the `actions` table in `code.js`. A new button gets an entry there.
- Templates in `assets/components/` are cloned and filled by class hooks (`.card-title`, `.step-text`). Keep a hook, or change `code.js` in the same edit.
- Recipe text goes through `formatRichText` (full text) or `plainText` (previews). Chips and labels use `textContent` or `replaceChildren`, never `innerHTML` with data.
- A tick writes only what changed (`setText`, `setAttr`) and sets `--p`; it never rebuilds a list.
- The sheet's entrance (`is-entering`) runs once per open, not on a re-render, a language switch or a swipe. The sheet uses its own CSS slide (phone) or soft scale (desktop); there is no card-to-sheet View Transition (it left the sheet stuck mid-state). Every exit from a drag (touchend, touchcancel, an early return in `stepSheet`, `showSheet`, `hideSheet`) goes through `resetSheetDrag()`.
- Read the address (`?recipe=`) before the first `render()`, because `render()` rewrites it.

## Timers

- **A timer is a stored deadline, never a countdown.** `endsAt` (running) or `remainingMs` (paused) is saved; every paint computes the time left from the clock. A reload, a throttled tab or a sleeping phone loses nothing.
- **Storage keys:** `rf-recipes:timers:v1` (timers) and `rf-recipes:cook:v1` (ticks and servings). Renaming one drops every saved value. `rfStore` in `timers.js` guards `localStorage` with a memory fallback.
- **One tick loop.** One `setInterval` of 1s runs only while a timer runs or is finished and counting up, and only while the page is visible. It paints the step row, the dock, the card clock and the tab title. On return to the page `tick()` runs at once.
- **Engine and page.** `timers.js` is pure functions with the clock passed in (no DOM, no `Date.now` in the engine part); the page side is the "timers (page side)" section of `code.js`. Do not rename `timerStart`, `timerSettle`, `timerView`, `timerAdjust`, `timerPause`, `timerResume`, `timerCancel`, `timersSorted`, `timersNewlyDone`, `timersPrune`, `timersLoad`, `timersSave`; `tests/test_timers.py` checks the names the page calls.
- **Sound.** `sound.js` is Web Audio synthesis (no files); every function takes an `AudioContext`, and the page creates or resumes it on a tap (Start, +1/-1, Next round). Mute is stored under `rf-recipes:sound:v1` and silences sound only; vibration and visuals continue. The done alarm repeats every 8 seconds with a slight crescendo.
- **Nudges and rounds.** `every` nudge k is due at `k * everyMs` of elapsed time (`durationMs` minus time left, so a pause stops them) and never within 1 second of the end. After a long sleep the page reports ONE nudge, the latest missed. A finished round stays `done` until the cook taps "Next round" (`timerNextRound`); rounds never auto-advance. New stored fields (`everyMs`, `nudged`, `rounds`, `round`, `roundMs`) are optional, so old saved timers still load.
- **The dock** (`#timerTray`) is one slim pill with the soonest timer and a "+N"; tap it to open the list. It covers at most 56px when collapsed. A tap on a timer opens its recipe and scrolls to its step.
- **Limits.** A page opened from disk (`file://`) cannot show a system notification, and Android Chrome throws on `new Notification` anyway; only a service worker could, and a file page has none. So the page must stay in front with the screen on: the screen wake lock is requested while a timer runs, and sound and vibration play when it ends. If the browser is closed or the phone locks, nothing can ring. The alarm repeats every 10 seconds until the timer is acknowledged.

## Look and CSS tokens

Neutral surfaces, one accent. **Colour is for state and meaning only**: `--accent` = tappable, running, current step; `--success` = done; `--danger` = watch-outs. Everything else is neutral. No cream, beige, brown text or tinted panels.

- Tokens live in `assets/css/theme.css` and nowhere else (no raw hex in `components.css` or the templates). Surfaces: `--bg`, `--surface`, `--surface-2`; hairlines `--line`, `--line-strong`; text `--text`, `--text-muted` (at least 4.5:1 on `--surface`); `--accent`, `--accent-hover`, `--accent-soft`, `--on-accent`; `--success`, `--danger`, `--warn`; `--glass` for translucent bars; shadows `--shadow-1` (resting), `--shadow-2` (raised), `--shadow-3` (sheet). Radius scale 8 / 12 / 16 / pill.
- Light: bg `#F7F7F5`, surface `#FFFFFF`, surface-2 `#F1F1EF`, line `#E7E5E4`, text `#1C1917`, text-muted `#6B6560`, accent `#CC420C` (ember, darkened from `#D9480F` so white text reaches 4.5:1). Dark: bg `#0E0D0C`, surface `#1A1816`, surface-2 `#242220`, line `#2E2B28`, text `#F5F5F4`, text-muted `#A8A29E`, accent `#FF7A3D` with `#1C1917` on it.
- Dark mode redefines the **same token names** under `@media screen and (prefers-color-scheme: dark)` for `:root:not([data-theme="light"])`, and again for `:root[data-theme="dark"]`; `:root` sets `color-scheme: light dark`. Print stays light. A component never branches on the theme, except the 6% callout tint in dark (also written twice). Change the dark values in both places together.
- The header toggle sets `data-theme` on `<html>` and saves it under `rf-recipes:theme:v1`. An inline script in the page head applies the saved value before the first paint. With no saved choice the system setting decides, and the button follows it.
- The `--color-flour|crust|terracotta-*` hex lines in `theme.css` only feed the Tailwind config (the build needs plain hex); keep them equal to the semantic tokens.
- Three kinds of button: primary `.btn-accent`, secondary `.btn` (surface-2), ghost `.btn-ghost` and `.icon-btn` (40px, transparent, hover surface-2). Chips are quiet (surface-2, hairline, muted label); only the difficulty meter, the origin flag and the running-timer chip carry colour.
- Header, sheet bar and timer dock share one glass surface (`--glass` with `backdrop-filter`, solid `--surface` fallback). Cards and rows are `--surface` with a hairline and `--shadow-1`; `--shadow-2` on hover for real pointers only.
- Type: Inter for the interface, Playfair Display (600) for recipe titles and step numerals. Sheet body 15px / 1.55, inputs 16px, nothing under 12px, tabular figures on clocks and amounts, bold in recipe text is text colour at 600.

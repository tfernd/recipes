# Editing this cookbook

You are reading the guide embedded in a single-file, bilingual (English and French) cookbook. The file was generated from a larger project, but you do not need that project: everything you need is in this file. Read this guide first, then edit the smallest thing that does the job.

## What this file is

A web page with no server. It opens in any browser. Recipes are **data**; cards, the table, and the recipe sheets are **rendered from that data at load time**. So to add or change a recipe, edit the data. Do not edit the rendered HTML, because it is rebuilt from the data every time the page opens.

## Map of the file

Every region is fenced with `BEGIN: name` and `END: name` markers. Search for the name.

| Marker name | What it holds | Edit it? |
| --- | --- | --- |
| `agent-guide` | This guide and the recipe-writing rules | No |
| `styles` | All CSS (colors, layout, animation) | Only for a visual change |
| `theme` | The Tailwind color and font setup | Rarely |
| `icons` | One SVG sprite: every icon on the page is a `<symbol>` here | Only to add an icon |
| `components` | HTML templates: card, table row, recipe sheet, list items | Only for a layout change |
| `site-config` | Every text label on the page, in `en` and `fr`, and unit names | When you add a course, appliance, or unit |
| `recipe-schema` | The exact shape a recipe must have (JSON Schema) | No, it is a reference |
| **`recipe-data`** | **All recipes, as a JSON array** | **Yes: this is where recipes live** |
| `timers` | The timer engine: a timer is a stored deadline, never a countdown | Only for a behaviour change |
| `sound` | Timer sounds made with Web Audio, no audio files | Only for a sound change |
| `app` | The JavaScript that renders and filters everything | Only for a behaviour change |

## Add a recipe

1. Find the `recipe-data` block. It is a JSON array of recipe objects.
2. Copy the object of a similar recipe, and change every field. The field names and structure must stay the same.
3. `id` is unique, lowercase, with hyphens (`tarte-tatin`).
4. Write every human text in both languages: `{ "en": "...", "fr": "..." }`. The French is kitchen French, not a word-for-word copy.
5. `totalMin` = `prepMin` + `cookMin` + `restMin`.
6. `course` and `appliance` must be codes the page already has labels for (see `courseLabels` and `applianceLabels` in `site-config`). A new code needs a label in both languages there.
7. Multi-paragraph text (the `science` field) uses `\n\n` between paragraphs inside the JSON string.
8. In JSON, a double quote inside text is written `\"`. Text such as `**bold**` needs no escaping.
9. A step with a wait you can turn away from (lid on, oven, rest, proof, chill, soak) may carry a `timer`: `{ "minutes": 15, "label": { "en": "...", "fr": "..." } }`. The same number must be written in the step text, in both languages. An untimed step has no `timer` key (or `null`). A timer may also carry `every` (`{ "minutes": 4, "label": { "en": "...", "fr": "..." } }`, a nudge inside the wait, shorter than `minutes`) and `rounds` (a whole number 2 to 12, the whole wait repeated); both numbers are written in the step text too.
10. A recipe should carry two `ideas` (what else to do with the dish), at most three. One only if only one real idea exists.
11. Run the checker (below). Fix everything it lists.

## Check your work

Open the page, open the browser developer console, and run:

```js
validateRecipes()
```

It prints every problem, per recipe, or "All N recipes OK". It also runs once when the page loads, and warns in the console if something is wrong. The page never blocks, so a broken recipe shows up as a warning, not a blank page.

## Change or remove a recipe

Edit or delete its object in `recipe-data`. Keep the rest of the array valid JSON: commas between objects, none after the last.

## Do not touch

- `id` and `class` names in `components`. The JavaScript finds elements by them.
- The keys inside `site-config`. Add to them; do not rename them.
- The field names `timer`, `minutes`, `label`, `every`, `rounds`, `ideas` and `ingredients` inside an idea. The page reads them.
- The browser storage keys `rf-recipes:cook:v1` (ticks and servings per recipe) `rf-recipes:timers:v1` (running timers) and `rf-recipes:sound:v1` (the mute switch). Renaming one makes every saved value vanish.
- The URL parameters (`recipe`, `q`, `course`, `country`, `appliance`, `level`, `time`, `sort`, `dir`, `view`, `lang`). Shared links depend on them.
- The rule that every label and recipe text exists in both languages.

## Sharing your changes back

The recipes are the valuable part. To send a recipe back, copy its object out of `recipe-data` and pass it on with the file. The owner can validate and import it. Do not put personal information (names other than the family name, emails, addresses, towns, shops) in a recipe.

---

# Recipe writing rules

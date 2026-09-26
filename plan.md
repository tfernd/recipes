# Plan: step timers, a variations section, and a front-end cleanup

**Status: plan only.** Nothing below is built. The only file written is this one. Tests were not run.

Read for this plan: `build.py`, `assets/template.html`, `assets/code.js` (1378 lines), `assets/css/components.css` (992 lines), `assets/css/theme.css`, `assets/theme.js`, `assets/config.json`, `assets/agent-guide.md`, three of the four component templates, `tests/test_recipes.py`, and `recipes/main_savory/pilaf-oignon-ail.yaml`. Not read: `recipe-row.html`, the scripts, the other three test files, the other seven recipes. Items marked **verify** are things I believe but did not confirm.

On disk today: 8 recipes (1 dessert, 4 breads and doughs, 3 mains).

---

## 1. Short answers to what you asked

- **Timers in the YAML, not guessed from the text: yes.** A regex cannot tell "stir 2 minutes" (hands busy, the cue is the look of the rice) from "cook 15 minutes, lid on" (walk away, the clock is the only cue). That is a cook's decision, so it belongs in the data. The cost is a duplicated number, and a test covers that (section 4.3).
- **An ideas section: yes, with rules.** Science is why, cues are how you know, watch-outs are what fails. Nothing says "what else can I do with this". The risk is filler, so each entry must say what to add, when, and what it changes. Quantities must scale with servings, so they are structured, not prose (section 4.2).
- **Two timers, two recipes: yes.** Timers live outside the sheet, keyed by recipe and step, and show in one tray on every screen.
- **Android notifications: partly.** A web page cannot schedule a notification for later on its own. What works and what does not is section 6. This is the one part of the plan that needs a test on the real phone before anything is built.
- **CSS: it needs a cleanup before it can pop.** Several classes in the templates produce no CSS at all, colours are defined in three places, and about 60 lines are dead. Section 3.

---

## 2. Decisions that are yours

Each one blocks the phase named. My pick is first.

| # | Decision | Options | Blocks |
| --- | --- | --- | --- |
| D1 | How does the page reach the Android phone? | **(a) Hosted on HTTPS and installed to the home screen**: system notifications become possible. (b) The HTML file only, opened from disk: timers, sound, vibration and screen-on still work, no system notification. Note: a public URL can carry a username. Pick a host that does not locate the family. | Phase 6 |
| D2 | Name of the new section. YAML key and the label on the sheet. | **`variations` / Variations / Variantes** (the cookbook word). Or `ideas` / Ideas / Idées. | Phase 2 |
| D3 | What starts a timer? | **A separate timer pill inside the step row**; the row tap still ticks the step as done. Or: ticking a timed step starts the timer. I advise against the second: "started" and "done" are different facts, and an accidental un-tick would cancel a running timer. | Phase 5 |
| D4 | Tailwind. | **(a) Keep it, compile it at build time, inline the CSS.** (b) Remove it and move the utilities into `components.css`. (c) Keep the CDN as today. See 3.2. | Phase 1 |
| D5 | Labels for the timer UI (section 5.5). | Proposed words are listed there. You pick. | Phase 5 |
| D6 | Browser tests (Playwright through `uv`, run by `./run.sh test`)? | **Yes, a small set**: timers and URL state on a `file://` page are otherwise checked by hand. Or: no, keep a console self-check like `validateRecipes()`. | Phase 4 |

---

## 3. What the audit found

### 3.1 JavaScript (`assets/code.js`)

| Where | Kind | Finding |
| --- | --- | --- |
| `:177-185`, `:719-855` | Bug, blocks timers | `toggleLanguage()` and `stepModal()` call `openModal()`, which rebuilds the whole sheet. Servings go back to base (`:725`), every ticked ingredient and step is lost, the science fold closes (`:797`). With a timer in a step row this would wipe the row. Fix: split into `openSheet(id)` (state) and `renderSheet()` (DOM), and keep ticks and servings in state, not in the DOM. |
| `:601` | Bug | `resetFilters()` assigns `currentCollection`, which is never declared. It becomes an accidental global. Delete the line. |
| `:200` | Bug | `updateUILabels()` reads `t.subtitle`. The key does not exist in `i18n`; the subtitle sits in `site.subtitle`, which the script never reads. The header subtitle is blanked on load. |
| `:347-348` | Bug | Sorting by title compares `id`, not the title in the current language. |
| `:644` | Risk | The italic regex uses a lookbehind `(?<!…)`. On a browser without lookbehind support (iOS Safari before 16.4) the whole script fails to parse and the page is blank. Rewrite without lookbehind. |
| `:872-926` | Bug | `stepModal()` sets `swipeBusy = true` and awaits `out.finished` with no `try/finally`. If the animation is cancelled, swiping stays dead until reload. |
| `:850`, `:1044` | Minor | `closeModal()` sets `body.style.overflow = "auto"` instead of clearing it. |
| sheet | UX, Android | The sheet opens with `replaceState` only. The Android back gesture leaves the page instead of closing the sheet. Push one history entry on open. The sheet also has no `role="dialog"`, no focus move, no focus return. |
| `:14` | Dead | `wakeLockSentinel` is declared and never used. `wakeLockOn` / `wakeLockOff` labels exist in `config.json`, and the print CSS hides a `#wakeLockBtn` that is not in any template. Timers need the wake lock, so revive it (Phase 6), do not delete it. |
| `:375` | Dead | `colName` is computed and never shown. |
| `:1331` | Stale | Comment says the card tilts. AGENTS.md says no tilt. |
| `:1265`, `:1280` | Noise | The row handlers dispatch a `change` event that nothing listens to. Ticked state is an `opacity-50` class on the row, selected as `#modalSteps > div`. Replace with an `is-done` state class. |
| `:2-16`, `:928`, `:1005` | Quality | About 17 top-level mutable variables hold the state. Move to one `state` object with one write path. |
| templates | Quality | 18 inline `onclick="…"` attributes call global functions. Use one delegated listener and `data-action`. |
| `:187-247`, `:727-747` | Quality | Around 45 `getElementById(…).textContent = t.key` lines, some guarded with `if`, some not. Use `data-i18n="key"` on the elements and one loop. A missing key should keep the text already in the HTML. |
| `:559-567` | Quality | `setViewMode()` rewrites full Tailwind class strings, copied four times. Use one `is-active` class and `aria-pressed`. |
| `:629-683` | Quality | `formatRichText()` writes Tailwind classes into its HTML strings. Styling for `[alert]`, `[accent]`, `==mark==` should be semantic classes (`.rt-alert`, `.rt-accent`) in the stylesheet. |
| `:290-361` | Quality | `getFilteredData()` runs on every keystroke and again in `updateModalNav()` and `stepModal()`, and strips markup from every science text each time. Build the search text once per language. Steps, cues and watch-outs are not searchable. |
| `:127-137` | **Verify** | KaTeX costs three CDN requests and re-scans the whole body after every render. The pilaf has no formula. If no recipe uses `$…$`, remove it. |
| template `:318-323`, code `:234-246` | i18n | The time filter options, and the "all" option of the appliance and level filters, stay English in French mode. |
| template `:92` | Minor | The count badge is hard-coded to `47` until the script runs. There are 8 recipes. |

### 3.2 CSS and Tailwind

| Where | Kind | Finding |
| --- | --- | --- |
| `template.html:13` | Risk | Tailwind comes from the Play CDN and compiles in the browser on each open. With no network (a kitchen, a file opened from a chat app) every utility class is gone and the layout collapses. The file is described as single-file, but it needs three CDNs to look right. |
| templates | Bug, **verify in devtools** | The page uses the v3 CDN (`tailwind.config = …`). `shadow-xs`, `shadow-2xs` and `backdrop-blur-xs` are v4 names, and `xs:` is not a default breakpoint and is not in `theme.js`. These classes produce no CSS: no header shadow, no backdrop blur, and the "Recipes:" label (`hidden xs:inline`) never shows. |
| `modal-items.html:7,25` | Dead | `text-terracotta-500 focus:ring-… rounded-sm` on checkboxes are forms-plugin idioms. The plugin is not loaded. The colour comes from `accent-color` in the CSS. |
| `theme.css`, `theme.js`, `components.css` | Quality | The palette is defined twice (CSS variables and Tailwind config), and `components.css` holds about 40 raw hex values. Some repeat a token (`#e8ded1` is `flour-300`, `#c25e27` is `terracotta-500`). About 20 are near-miss one-offs (`#eadfd2`, `#e4d8c8`, `#8a7560`, `#3a2f25`, `#9a4a24`). One source: CSS variables, with Tailwind reading them. |
| `components.css:740-797` | Dead | `tinder-throw-left/right`, `tinder-enter`, `tinder-from-*` and both `tinderEnter` keyframes. The script only uses `tinder-swiping` and `tinder-reset`. AGENTS.md forbids these throws. |
| `components.css:891-909`, `:979` | Dead | `.filter-chip-course` and `#wakeLockBtn` match nothing. |
| `:216/:367`, `:240/:371`, `:249/:288`, `:315/:349` | Quality | `.modal-steps`, `.modal-list`, `.science-fold` and `.science-prose` are each declared twice, the second silently overriding the first. Merge. |
| `:912-923` | Risk | A global `button { transition }` and `button:active { transform: scale(0.96) }`, while the templates also set `transition` and `active:scale-95`. Every new button, timer buttons included, inherits both. Scope it to a class. |
| `:685-761` | Quality | ID selectors plus `!important` to win specificity. One component, one class, state as `is-*` or `data-state`. |
| step rows | Quality | One component is styled in three places: utilities in the template, `#modalSteps > div` rules in the CSS, `opacity-50` toggled from JS. |
| fonts | Quality | The font stack is written out six times; `.meta-label` uses a different mono stack from the rest. Add `--font-sans`, `--font-serif`, `--font-mono`. Four families and 15 weights are requested; check which are used. |
| `recipe-modal.html:44` | Bug, Android | `max-h-[92vh]`: on Android Chrome `vh` ignores the address bar. Use `dvh`. |
| `recipe-modal.html:213-229` | UX | The servings buttons are 24 px squares with no `aria-label`. Wet fingers need 44 px. Step checkboxes are 16 px. |
| cards, strip | Readability | `text-flour-500` (`#b8a189`) on white is about 2.5:1 contrast, used for 10 px labels. Under the 4.5:1 guide. |
| `:973-992` | Bug | Printing an open recipe prints the page behind it, and the sheet is a fixed box that scrolls, so it cuts after one page. |

### 3.3 Config, tests, docs

- `config.json`: `site` is unused by the script, and `site.subtitle.fr` is English. `lblCollection`, `wakeLockOn`, `wakeLockOff`, `modalClose` have no element. `collectionLabels.world_classics` reads "World Flatbreads" / "Pains du Monde", but the pilaf is in that collection.
- The two validators have drifted. `tests/test_recipes.py:165-172` accepts a watch-out with `[alert]` **or** bold; AGENTS.md and `validateRecipes()` require exactly one `[alert]`. Python checks numbers and marks on science, steps, cues, watch-outs and notes only; the JS walks every `{en, fr}`. A number mismatch fails in Python and only warns in JS. Tightening a test is your call: I will list what would newly fail before changing any assertion.
- `build.py:63-65`: the `Recipe` docstring says labels live in `assets/code.js`. They live in `assets/config.json`.
- AGENTS.md lists eight unit codes. `config.json` has seventeen.

---

## 4. The data

Both new fields are **optional**. A recipe without them stays valid, so a shared HTML file from before this change still imports.

### 4.1 `timer` on a step

A step stays `{en, fr}`. A step with a wait gains one `timer`:

```yaml
steps:
  - en: '**Cover** tightly, turn the heat to **low**, and cook for **15 minutes** without lifting the lid.'
    fr: '**Couvrez** hermétiquement, passez à **feu doux** et laissez cuire **15 minutes** sans soulever le couvercle.'
    timer:
      minutes: 15
      label: { en: Rice, lid on, fr: Riz à couvert }
```

- `minutes`: a number above 0, at most 1440. Half a minute is `0.5`.
- `label`: what the cook reads on the tray and in the notification, from across the room. Plain text, no markup, about 24 characters, both languages.
- **One timer per step.** A step with two waits becomes two steps. That keeps one bar per row and one key per timer.
- **A timer is for a wait you can turn away from, or where the clock is the only cue** (lid on, oven, rest, proof, chill, soak). A short active step keeps its sense cue and gets no timer. In the pilaf that gives three: drain 5, covered 15, rest 5. The 4-minute sweat and the 2-minute *nacrage* get none.
- **A range takes the low end** (`8 to 10 minutes` gives `minutes: 8`): you check at the low end, then tap +1.
- Timers do not scale with servings.

Rejected: a list of timers per step (more UI and no stable key for little gain); seconds as the unit (`900` is easy to mistype); a `kind` field (nothing uses it yet).

### 4.2 The new section (name per D2; `variations` used below)

```yaml
variations:
  - en: '**With carrots.** Add them with the onion in step 2. …what it changes…'
    fr: '**Aux carottes.** Ajoutez-les avec l''oignon à l''étape 2. …ce que ça change…'
    ingredients:
      - item: { en: Carrot, fr: Carotte }
        amount: 150
        unit: g
        notes: { en: small dice, fr: en petits dés }
```

The text above is the shape only. The real entry is written from a checked source.

- An entry is `{en, fr}` plus an optional `ingredients` list with the same shape as the main list. Amounts are for `baseServings` and scale with the stepper. **The prose carries no quantity**, same rule as an ingredient name.
- Zero to three entries. Zero is normal. Do not pad.
- Each entry: the name in `**bold**`, what to add or swap, at which step, and what changes in the dish (taste, texture, time). If the stock ratio or a time moves, it says so.
- It stays the same dish. More than two ingredients changed, or a different method, is a new recipe file.
- The existing rules apply: shop in France, no tool the recipe does not use, checked facts.

### 4.3 Where the schema change lands

- [ ] `build.py`: `Timer`, `Step(Bi)` with `timer: Timer | None`, `Variation(Bi)` with `ingredients`, `Recipe.steps: list[Step]`, `Recipe.variations: list[Variation] = []`. Fix the stale docstring. The `recipe-schema` block regenerates on its own.
- [ ] `tests/test_recipes.py`, new checks:
  - `timer.minutes` appears as a number in the step text, in both languages (as minutes, or ×60 for seconds, or ÷60 for hours). This is the guard against the duplicated number drifting.
  - `timer.label` has both languages and no markup.
  - Sum of timers is at most `totalMin`.
  - Each variation has bold in both languages; its ingredients pass the existing ingredient checks; `bilingual_strings()` includes variations.
  - A **warning**, not a failure: a step that states 5 minutes or more and has no timer. This catches a forgotten timer without making the page depend on a regex.
- [ ] `assets/code.js` `validateRecipes()`: the same checks. Note that `collect()` stops at the step (it is an `{en, fr}`), so the timer label needs an explicit check.
- [ ] `scripts/yamlfmt.py`, `scripts/format_yaml.py`: key order (`timer` after `fr`; `variations` after `gotchas`). Never write `timer: null`.
- [ ] `scripts/import_html.py`: the JSON carries `"timer": null` on untimed steps; drop it on the way to YAML.
- [ ] `scripts/export_md.py`: print the variations, and the timer length beside a timed step.
- [ ] `assets/agent-guide.md`: the "Add a recipe" list and the "Do not touch" list (new field names, storage keys).

---

## 5. The timer

### 5.1 The rule: a timer is a deadline, not a countdown

Nothing counts down in memory. A running timer stores the moment it ends. Every paint computes `endsAt - Date.now()`. So a reload, a language switch, a sleeping phone or a throttled tab can delay the paint, but the time is right the moment the page is looked at.

```
key   "<recipeId>:<stepIndex>"
value { recipeId, step, durationMs, status: "running" | "paused" | "done",
        endsAt, remainingMs, doneAt }
```

- Stored under one `localStorage` key, versioned (`rf-recipes:timers:v1`), read at load, written on every change, wrapped in `try/catch` with an in-memory fallback. A second tab stays in sync through the `storage` event.
- Finished timers are dropped when acknowledged, or 6 hours after they end.
- One 1-second interval runs only while a timer runs and the page is visible. `visibilitychange` repaints at once.
- **+1 / −1 minute** moves `endsAt` (or `remainingMs` when paused) and `durationMs` by 60 s, so the bar stays honest. −1 is disabled under one minute left. On a finished timer, +1 starts one more minute: the "not quite there" case.
- New file `assets/timers.js`, added to the build as its own fenced region. The engine is pure functions over the state plus a clock argument, so it can be tested with a fake clock.

### 5.2 Per-recipe cook state

Two recipes at once only works if the sheet remembers each one. Same storage, second key: `{ servings, doneSteps, doneIngredients }` per recipe id, dropped after 12 hours, with one "start over" action on the sheet. This is the fix for the first row of 3.1.

### 5.3 The step row

| State | What the cook sees |
| --- | --- |
| idle | A pill in the row: clock, `15:00`, the label. Tap to start. |
| running | The row lifts and takes the accent edge. A bar along the bottom of the row fills left to right. Large mono digits count down (`tabular-nums`, so they do not jitter). "Ends 19:42". Buttons at 44 px: −1, +1, pause, cancel. |
| paused | Bar muted, digits steady, resume button. |
| done | Bar full, in the success colour. The row pulses three times. The digits count **up** ("+0:40 over"), so you see how late you are. Buttons: +1 min, OK. OK ticks the step and clears the timer. |

CSS: state on the row as `data-timer="running"`, progress as a custom property `--p` set once a second, the bar as `transform: scaleX(var(--p))` with a 1 s linear transition. No layout work per tick. Reduced motion: no pulse, no transition.

### 5.4 The tray

A fixed strip at the bottom of the page, above the sheet and above the safe-area inset, shown whenever a timer exists. One chip per timer, soonest first: recipe title, label, time left, a thin bar. Tap a chip to open that recipe and scroll to the step. This is how a timer from recipe A stays in view while reading recipe B.

Also: a small clock on the card of a recipe with a live timer; the soonest time in the tab title; an `aria-live` line when a timer ends.

### 5.5 Labels to confirm (D5)

| Key | English | French |
| --- | --- | --- |
| tray title | Timers | Minuteurs |
| start | Start | Lancer |
| pause / resume | Pause / Resume | Pause / Reprendre |
| cancel | Cancel | Annuler |
| done | Done | Terminé |
| over | over | de plus |
| ends at | Ends | Fin à |
| acknowledge | OK | OK |
| alert permission line | Alert me when a timer ends | Me prévenir à la fin d'un minuteur |

All in `assets/config.json`, both languages.

### 5.6 Other places that show a recipe

- "Copy for WhatsApp": add the variations block. Steps are unchanged; the prose already states the time.
- URL: timers are local state and do not go in the address. A notification click opens `?recipe=<id>` (or `#recipe=<id>` on a file).

---

## 6. Android: what a web page can and cannot do

Stated plainly, so the feature is not promised beyond what it can do.

- **Works anywhere, including the file opened from disk (verify on the phone):** deadline persistence, the screen kept on while a timer runs (Screen Wake Lock; the unused `wakeLockSentinel` is the start of this), a sound (a short Web Audio beep pattern, no asset file, unlocked by the Start tap), vibration, repeat every 10 s until acknowledged.
- **Needs HTTPS and a service worker (D1a):** a system notification. On Android, `new Notification()` throws; only `registration.showNotification()` works, a service worker cannot register from a `file://` or `content://` page, and it must be its own file. So the notification path means a hosted copy with `manifest.webmanifest` and `sw.js` beside the HTML. The single HTML still works without them and still travels by chat.
- **Not possible from a page alone:** firing at the right minute when the screen is off or Chrome is in the background. Android throttles, then freezes the page. To my knowledge no shipped web API schedules a local notification for later (the Notification Triggers trial in Chrome was dropped; **verify**). Guaranteed delivery needs a push server or a native wrapper. Both are out of scope.
- **The practical design:** while a timer runs, the screen stays on and the page stays in front, like a kitchen display. That is the state where sound, vibration and timing are reliable. If the cook switches apps for a moment, the notification covers it when the page is still alive.

**Phase 0 spike, on the real phone, before any build.** A throwaway test page, not committed:

1. Opened as a file from the chat app and from the file manager: does `localStorage` survive a reload and a reopen? Does the wake lock hold? Does the beep play after a tap? Does vibration fire?
2. Hosted on HTTPS: does `showNotification` fire with the tab in the background for 1, 5 and 15 minutes? With the screen off?
3. Does a silent looping audio element keep the page alive in the background so the alarm fires on time? This is a known workaround with a battery cost. Decide after measuring.

The answers pick D1 and set what Phase 6 builds.

---

## 7. Making it pop

Only after Phase 1. Concrete moves, not a restyle:

- **One accent.** Terracotta means "tap this" or "this is running". Today terracotta, crust, amber, rose, emerald and sky all compete on one sheet.
- **The method is the page.** Step numbers become a serif numeral in a left gutter. The current step (first one not ticked) is full strength. Done steps drop to one muted line. More air between rows.
- **The timer is the loudest thing on the sheet** while it runs: large digits, the filling bar, a lift.
- **Type scale tokens.** Five sizes, nothing under 12 px. Remove the 10 and 11 px labels.
- **Touch targets at 44 px** for the stepper, ticks and timer buttons.
- **Sheet header:** larger title, the four strip chips tighter.
- **Cards:** the two-line science preview on a card reads oddly beside the sensory subtitle. Propose dropping it and giving the title the room. Your call.
- **Motion:** the timer bar, the done pulse, and the existing sheet animation. Nothing else new.

Not proposed: dark mode, a new palette, new fonts.

---

## 8. AGENTS.md

**Part 1** (shared into the HTML; no paths, tools or tests):

- [ ] The schema example: one step with `timer`, and the new section.
- [ ] A "Timers" subsection: when a step gets one, one per step, the low end of a range, the label rule, the number must match the prose in both languages.
- [ ] A subsection for the new section: the rules in 4.2.
- [ ] "What the checker verifies": the new checks.
- [ ] The unit list, brought in line with `config.json`.

**Part 2** (repo only):

- [ ] **Layout**, one line per file saying what it owns: `template.html` (page shell and filters), each file in `components/`, `css/theme.css` (every token), `css/components.css` (every component), `theme.js`, `config.json` (every label), `code.js` by section, `timers.js`.
- [ ] **Timers**: the deadline rule, the two storage keys and their version, the one tick loop, what fires at the end, the Android limits from section 6, so nobody "fixes" it into a countdown.
- [ ] **CSS rules**: colours and fonts only through tokens, no raw hex; where a style goes (layout utility in the template, component look in `components.css`); state as `is-*` or `data-*`; no ID selectors, no `!important`; one block per class; touch target and minimum text size.
- [ ] **JS rules**: one `state` object; `renderSheet()` never resets state; no inline `onclick`; labels through `data-i18n`; recipe text through `formatRichText` or `plainText` (already there).
- [ ] A new filter, label, region or storage key: the list of places that must change together.

---

## 9. Work order

Each phase ends with `./run.sh` green and a look at `dist/Renault-Fernandes-Recipes.html` to confirm the recipes are in it.

**Phase 0. Decide and test on the phone.** D1 to D6, and the spike in section 6. No repo change.

**Phase 1. Clear the ground.** Small separate commits.
- [ ] Split `openModal` into state and render. Add the per-recipe cook state (5.2). Language switch and swipe keep ticks and servings.
- [ ] The bugs in 3.1: `currentCollection`, the subtitle, title sort, `swipeBusy`, the lookbehind regex, `overflow`, the stale comment, the back gesture.
- [ ] Tailwind per D4. Replace the classes that produce nothing with real ones.
- [ ] Remove dead CSS, merge the doubled blocks, scope the global `button` rule, move raw hex to tokens, one source for the palette.
- [ ] i18n gaps: time filter, the "all" options, the count badge. Remove unused config keys.
- [ ] KaTeX: check for use, remove if none.

**Phase 2. Schema.** Everything in 4.3, plus AGENTS.md Part 1. Recipes still build unchanged because both fields are optional.

**Phase 3. Recipes, all 8.**
- [ ] One throwaway script lists every step that states a duration, per recipe, as a review table. It does not write timers.
- [ ] Add `timer` by hand where the rule in 4.1 says so. English and French labels.
- [ ] Write variations where a real one exists, from a checked source, and say what was checked. A recipe with none stays at none.
- [ ] `./run.sh`.

**Phase 4. Timer engine.** `assets/timers.js`: state, storage, start, pause, resume, cancel, ±1, done, prune. Tests per D6 with a fake clock: reload mid-timer, two recipes, pause across a reload, ±1 at the edges.

**Phase 5. Timer UI.** The step row states, the tray, the card clock, the tab title, labels in `config.json`, variations on the sheet and in the copy text. Check on a `file://` page and on a served page.

**Phase 6. Android.** Wake lock, sound, vibration, the permission line (asked at the first Start, never at load). If D1 is (a): `manifest.webmanifest`, `sw.js`, the build step that writes them, and the privacy test extended to them.

**Phase 7. Visual pass.** Section 7.

**Phase 8. Docs.** AGENTS.md Part 2, `assets/agent-guide.md` (map table, new regions, "Do not touch"). Full `./run.sh`.

---

## 10. Not in this plan

- A push server, or a native Android wrapper.
- Splitting `code.js` into modules beyond the new `timers.js`. Worth doing later; it is a refactor nobody asked for yet.
- Dark mode.
- Scaling timers with servings.
- Any change to recipe prose beyond adding timers and variations.

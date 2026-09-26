# /// script
# requires-python = ">=3.12"
# dependencies = ["pyyaml>=6.0"]
#
# [tool.uv]
# exclude-newer = "14 days"
# ///
"""Export every recipe as bilingual Markdown sheets under export/."""

from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "export"
OUT.mkdir(exist_ok=True)

FR_UNITS = {
    "pinch": "pincée",
    "large": "gros",
    "piece": "pièce",
    "pieces": "pièces",
    "tbsp": "c. à s.",
    "tsp": "c. à c.",
    "can": "boîte",
    "bunch": "bouquet",
    "sprigs": "brins",
    "portion": "portion",
    "portions": "portions",
    "pot": "pot",
    "cube": "cube",
    "sachet": "sachet",
}

SECTIONS = {
    "01-ingredients.md": "Ingredients",
    "02-food-chemistry.md": "Why it works",
    "03-preparation-steps.md": "Method",
    "04-chef-pro-tips.md": "Useful cues",
    "05-critical-pitfalls.md": "What to watch",
    "06-complete-recipes.md": "Complete Bilingual Recipes",
}


def load_recipes() -> list[dict]:
    recipes = [
        yaml.safe_load(p.read_text(encoding="utf-8"))
        for p in sorted((ROOT / "recipes").glob("*/*.yaml"))
    ]
    return sorted(recipes, key=lambda r: r["id"])


def header(r: dict) -> str:
    return f"## {r['title']['en']}\n## {r['title']['fr']}\nid: {r['id']}\n"


def pair(en: str, fr: str) -> str:
    return f"### EN\n\n{en.strip()}\n\n### FR\n\n{fr.strip()}\n"


def numbered(items: list[dict], lang: str) -> str:
    lines = []
    for i, s in enumerate(items, 1):
        line = f"{i}. {s[lang].strip()}"
        timer = s.get("timer")
        if timer:
            note = f"timer: {timer['minutes']:g} min, {timer['label'][lang]}"
            every = timer.get("every")
            if every:
                note += f"; every {every['minutes']:g} min: {every['label'][lang]}"
            if timer.get("rounds"):
                note += f"; {timer['rounds']} rounds"
            line += f" *({note})*"
        lines.append(line)
    return "\n".join(lines)


def idea_lines(r: dict, lang: str) -> str:
    """Each idea as a bullet, its extra ingredients indented under it."""
    lines = []
    for idea in r.get("ideas") or []:
        lines.append(f"- {idea[lang].strip()}")
        for ing in idea.get("ingredients") or []:
            amt = ing.get("amount")
            amt_str = f"{amt:g}" if isinstance(amt, (int, float)) else ""
            unit = ing.get("unit", "")
            if lang == "fr":
                unit = FR_UNITS.get(unit, unit)
            qty = f"{amt_str} {unit}".strip()
            line = f"  - + {qty} {ing['item'][lang]}".replace("+  ", "+ ")
            notes = (ing.get("notes") or {}).get(lang)
            if notes:
                line += f" *({notes})*"
            lines.append(line)
    return "\n".join(lines)


def bullets(items: list[dict], lang: str) -> str:
    return "\n".join(f"- {s[lang].strip()}" for s in items)


def servings(r: dict, lang: str) -> str:
    default = "servings" if lang == "en" else "portions"
    return f"{r.get('baseServings', '')} {r.get('yieldUnit', {}).get(lang, default)}".strip()


def ingredient_lines(r: dict, lang: str) -> list[str]:
    lines = []
    for ing in r.get("ingredients", []):
        amt = ing.get("amount")
        amt_str = f"{amt:g}" if isinstance(amt, (int, float)) else ""
        unit = ing.get("unit", "")
        if lang == "fr":
            unit = FR_UNITS.get(unit, unit)
        qty = f"{amt_str} {unit}".strip()
        name = ing["item"][lang]
        line = f"- **{qty}** {name}" if qty else f"- {name}"
        notes = (ing.get("notes") or {}).get(lang)
        if notes:
            line += f" *({notes})*"
        lines.append(line)
    return lines


def ingredients_block(r: dict) -> str:
    en = f"**Yield:** {servings(r, 'en')}\n\n" + "\n".join(ingredient_lines(r, "en"))
    fr = f"**Rendement :** {servings(r, 'fr')}\n\n" + "\n".join(
        ingredient_lines(r, "fr")
    )
    return pair(en, fr)


def ideas_block(r: dict, lang: str, heading: str) -> str:
    return f"\n\n#### {heading}\n{idea_lines(r, lang)}" if r.get("ideas") else ""


def full_recipe(r: dict) -> str:
    t = r.get("timings", {})
    timing = (
        f"Prep: {t.get('prepMin', 0)} min | Cook: {t.get('cookMin', 0)} min | "
        f"Rest: {t.get('restMin', 0)} min | Total: {t.get('totalMin', 0)} min"
    )
    origin = r.get("origin") or {}
    flag = origin.get("flag", "")

    def origin_line(lang: str) -> str:
        country = (origin.get("country") or {}).get(lang, "")
        return f"{flag} {country}".strip() if (flag or country) else "N/A"

    thermal = r.get("thermal") or {}
    temp = thermal.get("tempC")
    temp_str = f"{temp} °C" if temp is not None else "N/A"

    def thermal_line(lang: str) -> str:
        label = (thermal.get("label") or {}).get(lang)
        return f"{label} ({temp_str})" if label else temp_str

    def vessel(lang: str, word: str) -> str:
        v = (thermal.get("vessel") or {}).get(lang)
        return f" | **{word}**: {v}" if v else ""

    tags = ", ".join(r.get("tags", []))

    en = f"""### EN

#### Subtitle
{r["subtitle"]["en"]}

#### Metadata
- **Collection**: `{r.get("collection", "")}`
- **Course**: `{r.get("course", "")}`
- **Difficulty**: {r.get("difficulty", "")}/3
- **Origin**: {origin_line("en")}
- **Appliance**: `{r.get("appliance", "")}`
- **Heat**: {thermal_line("en")}{vessel("en", "Vessel")}
- **Yield**: {servings(r, "en")}
- **Timings**: {timing}
- **Tags**: `{tags}`

#### Ingredients
{chr(10).join(ingredient_lines(r, "en"))}

#### Method
{numbered(r["steps"], "en")}

#### Why it works
{r["science"]["en"].strip()}

#### Useful cues
{bullets(r["proTips"], "en")}

#### What to watch
{bullets(r["gotchas"], "en")}{ideas_block(r, "en", "Ideas")}"""

    fr = f"""### FR

#### Sous-titre
{r["subtitle"]["fr"]}

#### Métadonnées
- **Collection**: `{r.get("collection", "")}`
- **Catégorie**: `{r.get("course", "")}`
- **Difficulté**: {r.get("difficulty", "")}/3
- **Origine**: {origin_line("fr")}
- **Appareil**: `{r.get("appliance", "")}`
- **Feu**: {thermal_line("fr")}{vessel("fr", "Récipient")}
- **Rendement**: {servings(r, "fr")}
- **Temps**: {timing}
- **Tags**: `{tags}`

#### Ingrédients
{chr(10).join(ingredient_lines(r, "fr"))}

#### Préparation
{numbered(r["steps"], "fr")}

#### Pourquoi ça marche
{r["science"]["fr"].strip()}

#### Repères
{bullets(r["proTips"], "fr")}

#### À surveiller
{bullets(r["gotchas"], "fr")}{ideas_block(r, "fr", "Idées")}"""

    return header(r) + "\n" + en + "\n\n" + fr + "\n"


recipes = load_recipes()
bodies = {name: [f"# {heading}\n"] for name, heading in SECTIONS.items()}

for r in recipes:
    head = header(r) + "\n"
    bodies["01-ingredients.md"].append(head + ingredients_block(r))
    bodies["02-food-chemistry.md"].append(
        head + pair(r["science"]["en"], r["science"]["fr"])
    )
    bodies["03-preparation-steps.md"].append(
        head + pair(numbered(r["steps"], "en"), numbered(r["steps"], "fr"))
    )
    bodies["04-chef-pro-tips.md"].append(
        head + pair(bullets(r["proTips"], "en"), bullets(r["proTips"], "fr"))
    )
    bodies["05-critical-pitfalls.md"].append(
        head + pair(bullets(r["gotchas"], "en"), bullets(r["gotchas"], "fr"))
    )
    bodies["06-complete-recipes.md"].append(full_recipe(r))

for name, chunks in bodies.items():
    (OUT / name).write_text("\n---\n\n".join(chunks).rstrip() + "\n", encoding="utf-8")
    print(f"export/{name} ({len(recipes)} recipes)")

# /// script
# requires-python = ">=3.12"
# dependencies = [
#     "pydantic>=2.0",
#     "pyyaml>=6.0",
# ]
#
# [tool.uv]
# exclude-newer = "14 days"
# ///
import json
import re
import subprocess
import yaml
from datetime import date
from pathlib import Path

from pydantic import BaseModel, ConfigDict, Field, ValidationError


class Bi(BaseModel):
    """One string in French and in English. Both are required."""

    model_config = ConfigDict(extra="forbid")
    en: str = Field(min_length=1)
    fr: str = Field(min_length=1)


class Ingredient(BaseModel):
    model_config = ConfigDict(extra="forbid")
    item: Bi
    amount: float | None = None
    unit: str = ""
    notes: Bi | None = None


class Timings(BaseModel):
    model_config = ConfigDict(extra="forbid")
    prepMin: int = Field(ge=0)
    cookMin: int = Field(ge=0)
    restMin: int = Field(ge=0)
    totalMin: int = Field(ge=0)


class Thermal(BaseModel):
    """How it is cooked. tempC is null for no-heat or 'to taste' heat."""

    model_config = ConfigDict(extra="forbid")
    tempC: float | None = None
    label: Bi
    vessel: Bi | None = None


class Origin(BaseModel):
    model_config = ConfigDict(extra="forbid")
    flag: str = Field(min_length=1)
    country: Bi


class TimerEvery(BaseModel):
    """A nudge inside the wait: stir every 4 minutes. Shorter than the timer itself."""

    model_config = ConfigDict(extra="forbid")
    minutes: float = Field(gt=0)
    label: Bi


class Timer(BaseModel):
    """A wait the cook can turn away from. `minutes` must also appear in the step text.

    `every` adds a nudge inside the wait; `rounds` repeats the whole wait (fold 4 times,
    30 minutes apart). Both are optional and may be used together.
    """

    model_config = ConfigDict(extra="forbid")
    minutes: float = Field(gt=0, le=1440)
    label: Bi
    every: TimerEvery | None = None
    rounds: int | None = Field(default=None, ge=2, le=12)


class Step(Bi):
    """A step is `{en, fr}`, plus an optional timer."""

    timer: Timer | None = None


class Idea(Bi):
    """What else to do with the dish. `ingredients` are for baseServings and scale."""

    ingredients: list[Ingredient] = []


class Recipe(BaseModel):
    """One dish. Course, appliance and collection are open slugs.

    Known slugs already have labels in assets/config.json (i18n) and options in
    assets/template.html. A new slug still builds; the UI shows the raw slug
    until those two places grow a label.
    """

    model_config = ConfigDict(extra="forbid")
    id: str = Field(pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
    title: Bi
    subtitle: Bi
    origin: Origin | None = None
    collection: str = Field(min_length=1)
    course: str = Field(min_length=1)
    appliance: str = Field(min_length=1)
    difficulty: int = Field(ge=1, le=3)
    baseServings: float = Field(gt=0)
    yieldUnit: Bi
    timings: Timings
    thermal: Thermal
    tags: list[str] = Field(min_length=1)
    ingredients: list[Ingredient] = Field(min_length=1)
    steps: list[Step] = Field(min_length=1)
    science: Bi
    proTips: list[Bi]
    gotchas: list[Bi]
    ideas: list[Idea] = Field(default=[], max_length=3)


def load_recipes(recipes_dir: Path) -> list[Recipe]:
    recipes: list[Recipe] = []
    seen: set[str] = set()

    yaml_files = sorted(recipes_dir.glob("*/*.yaml")) if recipes_dir.is_dir() else []

    for yf in yaml_files:
        item = yaml.safe_load(yf.read_text(encoding="utf-8"))
        if not item:
            continue
        try:
            recipe = Recipe.model_validate(item)
        except ValidationError as err:
            raise SystemExit(f"Recipe validation failed for {yf.name}:\n{err}") from err
        if recipe.id in seen:
            raise SystemExit(f"Duplicate recipe id found: {recipe.id!r}")
        seen.add(recipe.id)
        recipes.append(recipe)

    # Deterministic order by recipe ID
    recipes.sort(key=lambda r: r.id)
    return recipes


# The single file people open and share. Keep it descriptive: it travels by chat and email.
OUTPUT_NAME = "Renault-Fernandes-Recipes.html"


def script_safe(text: str) -> str:
    """A `</script>` inside a data block would end it early. `<\\/` is the same text to JSON."""
    return text.replace("</", "<\\/")


def region(name: str, body: str, kind: str = "html") -> str:
    """Fence a part of the page with BEGIN/END markers so a reader can find it."""
    if kind == "css":
        return f"/* ===== BEGIN: {name} ===== */\n{body}\n/* ===== END: {name} ===== */"
    return (
        f"<!-- ===== BEGIN: {name} ===== -->\n{body}\n<!-- ===== END: {name} ===== -->"
    )


def shared_rules(agents_text: str) -> str:
    """The recipe-writing part of AGENTS.md, between the shared markers."""
    found = re.search(
        r"<!-- shared:start -->(.*?)<!-- shared:end -->", agents_text, re.DOTALL
    )
    if not found:
        raise SystemExit(
            "AGENTS.md needs <!-- shared:start --> and <!-- shared:end -->"
        )
    return found.group(1).strip()


def theme_colors(theme_css: str) -> dict[str, dict[str, str]]:
    """Palette from the --color-<name>-<step> tokens in theme.css, for the Tailwind config."""
    colors: dict[str, dict[str, str]] = {}
    for name, step, value in re.findall(
        r"--color-([a-z]+)-(\d+):\s*(#[0-9a-fA-F]{6})\s*;", theme_css
    ):
        colors.setdefault(name, {})[step] = value
    return colors


def git_hash(root_dir: Path) -> str:
    try:
        out = subprocess.run(
            ["git", "rev-parse", "--short", "HEAD"],
            cwd=root_dir,
            capture_output=True,
            text=True,
            check=True,
        )
        return out.stdout.strip() or "no-git"
    except (subprocess.CalledProcessError, FileNotFoundError):
        return "no-git"


def main():
    root_dir = Path(__file__).resolve().parent
    assets_dir = root_dir / "assets"
    recipes_dir = root_dir / "recipes"
    css_dir = assets_dir / "css"
    components_dir = assets_dir / "components"
    dist_dir = root_dir / "dist"
    dist_dir.mkdir(exist_ok=True)
    docs_dir = root_dir / "docs"
    docs_dir.mkdir(exist_ok=True)

    template_file = assets_dir / "template.html"
    js_file = assets_dir / "code.js"

    # Read base files
    template_content = template_file.read_text(encoding="utf-8")
    js_code = js_file.read_text(encoding="utf-8")

    # Read CSS files
    theme_css = (css_dir / "theme.css").read_text(encoding="utf-8")
    components_css = (css_dir / "components.css").read_text(encoding="utf-8")
    all_css = region("styles", f"{theme_css}\n\n{components_css}", "css")

    # Read Tailwind JS config from dedicated JS file
    theme_js_file = assets_dir / "theme.js"
    theme_js = (
        theme_js_file.read_text(encoding="utf-8") if theme_js_file.exists() else ""
    )
    theme_js, swapped = re.subn(
        r"/\*\s*__THEME_COLORS__\s*\*/\s*\{\}",
        json.dumps(theme_colors(theme_css), indent=2),
        theme_js,
    )
    if theme_js_file.exists() and swapped != 1:
        raise SystemExit("assets/theme.js needs one `/* __THEME_COLORS__ */ {}` marker")
    theme_js = region("theme", theme_js, "css")

    # Read HTML Components
    component_files = sorted(components_dir.glob("*.html"))
    all_components = region(
        "components (HTML templates: card, table row, recipe sheet)",
        "\n\n".join(f.read_text(encoding="utf-8") for f in component_files),
    )

    # Read and validate recipes from recipes/. JSON written into the page is the validated dump.
    recipes = load_recipes(recipes_dir)
    recipes_data = [recipe.model_dump(mode="json") for recipe in recipes]
    json_recipes = script_safe(json.dumps(recipes_data, ensure_ascii=False, indent=2))
    json_schema = script_safe(
        json.dumps(Recipe.model_json_schema(), ensure_ascii=False, indent=2)
    )

    # Read site configuration
    config_file = assets_dir / "config.json"
    site_config = (
        json.loads(config_file.read_text(encoding="utf-8"))
        if config_file.exists()
        else {}
    )
    json_config = script_safe(json.dumps(site_config, ensure_ascii=False, indent=2))

    # Data lives in its own JSON blocks, so an editor changes data without touching code.
    data_blocks = "\n".join(
        [
            region(
                "site-config (every text label, en and fr, and unit names)",
                f'<script type="application/json" id="site-config">\n{json_config}\n</script>',
            ),
            region(
                "recipe-schema (reference only: the exact shape of a recipe)",
                f'<script type="application/json" id="recipe-schema">\n{json_schema}\n</script>',
            ),
            region(
                "recipe-data (EDIT HERE to add or change recipes)",
                f'<script type="application/json" id="recipe-data">\n{json_recipes}\n</script>',
            ),
        ]
    )
    full_script = (
        'const siteConfig = JSON.parse(document.getElementById("site-config").textContent);\n'
        "const i18n = siteConfig.i18n || {};\n"
        'const recipes = JSON.parse(document.getElementById("recipe-data").textContent);\n\n'
        f"{js_code}"
    )

    # The header: a short note first, then the guide and the shared writing rules.
    guide = (assets_dir / "agent-guide.md").read_text(encoding="utf-8").rstrip()
    rules = shared_rules((root_dir / "AGENTS.md").read_text(encoding="utf-8"))
    build_date = date.today().isoformat()
    stamp = f"{build_date}, {git_hash(root_dir)}"
    guide_block = script_safe(f"{guide}\n\n{rules}")
    guide_region = region(
        "agent-guide",
        f'<script type="text/markdown" id="agent-guide">\n{guide_block}\n</script>',
    )
    header = f"""<!--
  READ ME FIRST (for people and for AI assistants)
  This is a single-file, bilingual (en/fr) cookbook. It is generated, and you can still edit it.
  - Recipes are DATA. Edit the JSON in the region marked BEGIN: recipe-data. Cards, the table
    and the recipe sheets are rendered from it when the page opens, so do not hand-edit them.
  - The map of this file and the writing rules: the agent-guide script block just below.
  - Check your work: open the browser console and run validateRecipes().
  - Built {stamp}. {len(recipes_data)} recipes.
-->
    <meta name="generator" content="Renault-Fernandes recipes build" />
    <meta name="build-date" content="{build_date}" />
    <meta name="recipe-count" content="{len(recipes_data)}" />
    {guide_region}"""

    # Compile into single HTML
    output_html = template_content
    for marker in ("/* __INJECT_THEME_JS__ */", "{{INJECT_THEME_JS}}"):
        output_html = output_html.replace(marker, f"    {theme_js}")
    timers_file = assets_dir / "timers.js"
    timers_block = ""
    if timers_file.exists():
        timers_block = region(
            "timers (the timer engine: pure functions, no page access)",
            f"<script>\n{timers_file.read_text(encoding='utf-8')}\n</script>",
        )
    output_html = output_html.replace("{{INJECT_TIMERS}}", timers_block)
    sound_file = assets_dir / "sound.js"
    sound_block = ""
    if sound_file.exists():
        sound_block = region(
            "sound (timer sounds made with Web Audio: functions that take an AudioContext)",
            f"<script>\n{sound_file.read_text(encoding='utf-8')}\n</script>",
        )
    output_html = output_html.replace("{{INJECT_SOUND}}", sound_block)
    output_html = output_html.replace("{{INJECT_HEADER}}", header)
    output_html = output_html.replace("{{INJECT_DATA}}", data_blocks)
    output_html = output_html.replace("{{INJECT_CSS}}", all_css)
    output_html = output_html.replace("{{INJECT_COMPONENTS}}", all_components)
    for marker in ("/* __INJECT_SCRIPTS__ */", "{{INJECT_SCRIPTS}}"):
        output_html = output_html.replace(marker, full_script)

    out_file = dist_dir / OUTPUT_NAME
    out_file.write_text(output_html, encoding="utf-8")
    docs_file = docs_dir / "index.html"
    docs_file.write_text(output_html, encoding="utf-8")
    print(
        f"Successfully compiled single HTML: {out_file} and {docs_file} ({len(output_html)} bytes, {len(recipes_data)} recipes)"
    )


if __name__ == "__main__":
    main()

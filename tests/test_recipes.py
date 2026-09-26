# /// script
# requires-python = ">=3.12"
# dependencies = [
#     "pydantic>=2.0",
#     "pytest>=8.0",
#     "pyyaml>=6.0",
# ]
#
# [tool.uv]
# exclude-newer = "14 days"
# ///
import math
import re
import sys
import warnings
from pathlib import Path
import pytest
import yaml

# Add repository root to path
REPO_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(REPO_ROOT))

from build import Recipe

RECIPE_FILES = sorted(list((REPO_ROOT / "recipes").glob("*/*.yaml")))
TAG_PATTERNS = ["alert", "accent", "warm", "info", "success"]
EMBEDDED_AMOUNT_REGEX = re.compile(
    r"\(\s*\d+(?:\.\d+)?\s*(?:g|ml|kg|l|cl|tbsp|tsp|pinch|pieces?)\b",
    re.IGNORECASE,
)
NON_LATIN_REGEX = re.compile(r"[\u0600-\u06FF\u0900-\u097F\u4E00-\u9FFF]")


def get_recipe_files():
    return RECIPE_FILES


@pytest.mark.parametrize("file_path", RECIPE_FILES, ids=lambda p: p.stem)
def test_recipe_schema_validation(file_path: Path):
    """Test that all recipe YAMLs parse and strictly satisfy the Recipe Pydantic schema."""
    content = file_path.read_text(encoding="utf-8")
    data = yaml.safe_load(content)
    recipe = Recipe.model_validate(data)
    assert recipe.id == file_path.stem, (
        f"Recipe id '{recipe.id}' does not match file stem '{file_path.stem}'"
    )
    expected_course = file_path.parent.name
    assert recipe.course == expected_course, (
        f"Recipe course '{recipe.course}' does not match directory '{expected_course}'"
    )


@pytest.mark.parametrize("file_path", RECIPE_FILES, ids=lambda p: p.stem)
def test_recipe_ingredients_standards(file_path: Path):
    """Test ingredient data separation: numeric amount, standardized units, notes, and no embedded numbers."""
    data = yaml.safe_load(file_path.read_text(encoding="utf-8"))
    ingredients = data.get("ingredients", [])
    assert len(ingredients) > 0, "Recipe must contain at least one ingredient"

    for idx, ing in enumerate(ingredients):
        amount = ing.get("amount")
        unit = ing.get("unit", "")
        item = ing.get("item", {})
        notes = ing.get("notes")

        # Amount must be numeric or None
        assert amount is None or isinstance(amount, (int, float)), (
            f"ing[{idx}] amount must be numeric or null, got: {type(amount)}"
        )

        # Unit required when amount is present
        if amount is not None:
            assert isinstance(unit, str) and len(unit.strip()) > 0, (
                f"ing[{idx}] ({item.get('en')}) has amount={amount} but missing or empty unit"
            )

        # Disallow embedded amounts/units inside item text
        for lang in ("en", "fr"):
            name = item.get(lang, "")
            assert len(name.strip()) > 0, f"ing[{idx}] missing text for '{lang}'"
            assert not EMBEDDED_AMOUNT_REGEX.search(name), (
                f"ing[{idx}].item.{lang} contains embedded amount/unit: '{name}'. "
                f"Separate into 'amount' and 'unit' fields, and use 'notes' for baker's percentages."
            )

        # Notes if provided must be bilingual
        if notes is not None:
            assert isinstance(notes, dict), (
                f"ing[{idx}] notes must be an object with 'en' and 'fr'"
            )
            assert "en" in notes and "fr" in notes, (
                f"ing[{idx}] notes missing 'en' or 'fr'"
            )
            assert len(notes["en"].strip()) > 0 and len(notes["fr"].strip()) > 0


@pytest.mark.parametrize("file_path", RECIPE_FILES, ids=lambda p: p.stem)
def test_rich_text_markdown_tags(file_path: Path):
    """Test that all markdown bold, italic, highlights, and semantic tags are properly closed and matched."""
    data = yaml.safe_load(file_path.read_text(encoding="utf-8"))

    text_strings = []
    # Science
    science = data.get("science", {})
    text_strings.extend([science.get("en", ""), science.get("fr", "")])

    # Steps
    for step in data.get("steps", []):
        text_strings.extend([step.get("en", ""), step.get("fr", "")])

    # Pro Tips
    for pt in data.get("proTips", []):
        text_strings.extend([pt.get("en", ""), pt.get("fr", "")])

    # Gotchas
    for g in data.get("gotchas", []):
        text_strings.extend([g.get("en", ""), g.get("fr", "")])

    # Ideas
    for idea in data.get("ideas") or []:
        text_strings.extend([idea.get("en", ""), idea.get("fr", "")])

    for text in text_strings:
        if not text:
            continue

        # Check bold ** pairs
        bold_count = text.count("**")
        assert bold_count % 2 == 0, f"Unmatched bold '**' in text: {text}"

        # Check highlight == pairs
        highlight_count = text.count("==")
        assert highlight_count % 2 == 0, f"Unmatched highlight '==' in text: {text}"

        # Check semantic tags [tag]...[/tag]
        for tag in TAG_PATTERNS:
            open_count = len(re.findall(rf"\[{tag}\]", text, re.IGNORECASE))
            close_count = len(re.findall(rf"\[/{tag}\]", text, re.IGNORECASE))
            assert open_count == close_count, (
                f"Mismatched [{tag}] tags ({open_count} open vs {close_count} close) in text: {text}"
            )

    # Mandatory presence assertions:
    # 1. Science must have bold formatting in both languages
    assert "**" in science.get("en", ""), (
        f"[{file_path.stem}] science.en missing bold (**)"
    )
    assert "**" in science.get("fr", ""), (
        f"[{file_path.stem}] science.fr missing bold (**)"
    )

    # 2. Every step must have bold formatting
    for idx, st in enumerate(data.get("steps", [])):
        assert "**" in st.get("en", ""), (
            f"[{file_path.stem}] step[{idx}].en missing bold (**)"
        )
        assert "**" in st.get("fr", ""), (
            f"[{file_path.stem}] step[{idx}].fr missing bold (**)"
        )

    # 3. Every pro tip must have bold formatting
    for idx, pt in enumerate(data.get("proTips", [])):
        assert "**" in pt.get("en", ""), (
            f"[{file_path.stem}] proTips[{idx}].en missing bold (**)"
        )
        assert "**" in pt.get("fr", ""), (
            f"[{file_path.stem}] proTips[{idx}].fr missing bold (**)"
        )

    # 4. Every gotcha must have alert badge or bold formatting
    for idx, g in enumerate(data.get("gotchas", [])):
        assert "[alert]" in g.get("en", "") or "**" in g.get("en", ""), (
            f"[{file_path.stem}] gotchas[{idx}].en missing [alert] or bold (**)"
        )
        assert "[alert]" in g.get("fr", "") or "**" in g.get("fr", ""), (
            f"[{file_path.stem}] gotchas[{idx}].fr missing [alert] or bold (**)"
        )


def markup_counts(text: str) -> tuple[int, int, int]:
    """Bold pairs, italic pairs (single * left after **), and [alert] opens."""
    bold = text.count("**") // 2
    italic = text.replace("**", "").count("*") // 2
    alert = len(re.findall(r"\[alert\]", text, re.IGNORECASE))
    return bold, italic, alert


def bilingual_strings(data: dict) -> list[tuple[str, dict]]:
    pairs: list[tuple[str, dict]] = [("science", data["science"])]
    pairs += [(f"step[{i}]", step) for i, step in enumerate(data.get("steps", []))]
    pairs += [(f"proTips[{i}]", tip) for i, tip in enumerate(data.get("proTips", []))]
    pairs += [(f"gotchas[{i}]", got) for i, got in enumerate(data.get("gotchas", []))]
    for i, ing in enumerate(data.get("ingredients", [])):
        notes = ing.get("notes")
        if isinstance(notes, dict):
            pairs.append((f"ingredients[{i}].notes", notes))
    for i, step in enumerate(data.get("steps", [])):
        timer = step.get("timer")
        if isinstance(timer, dict):
            pairs.append((f"step[{i}].timer.label", timer["label"]))
            if isinstance(timer.get("every"), dict):
                pairs.append((f"step[{i}].timer.every.label", timer["every"]["label"]))
    for i, idea in enumerate(data.get("ideas") or []):
        pairs.append((f"ideas[{i}]", idea))
        for j, ing in enumerate(idea.get("ingredients") or []):
            notes = ing.get("notes")
            if isinstance(notes, dict):
                pairs.append((f"ideas[{i}].ingredients[{j}].notes", notes))
    return pairs


def number_tokens(text: str) -> list[str]:
    """Digits in the sentence. 1,5 and 1.5 are the same token. Order is ignored by the caller."""
    normalized = re.sub(r"(\d),(\d)", r"\1.\2", text)
    return re.findall(r"\d+(?:\.\d+)?", normalized)


def test_numbers_match_across_languages():
    """Every en/fr pair names the same numbers. 1,5 and 1.5 count as one value.

    One failure lists every mismatch. It does not stop at the first field.
    """
    mismatches = []
    for file_path in RECIPE_FILES:
        try:
            data = yaml.safe_load(file_path.read_text(encoding="utf-8"))
        except yaml.YAMLError as err:
            mismatches.append(f"{file_path.stem} YAML_ERROR {err}")
            continue
        for label, pair in bilingual_strings(data):
            en = sorted(number_tokens(pair.get("en", "")))
            fr = sorted(number_tokens(pair.get("fr", "")))
            if en != fr:
                mismatches.append(f"{file_path.stem} {label} en={en} fr={fr}")
    assert not mismatches, "numbers differ between en and fr:\n" + "\n".join(mismatches)


def test_markup_count_matches_across_languages():
    """Every en/fr pair, in every recipe, has the same bold, italic, and [alert] counts.

    One failure lists every mismatch. It does not stop at the first field.
    """
    mismatches = []
    for file_path in RECIPE_FILES:
        try:
            data = yaml.safe_load(file_path.read_text(encoding="utf-8"))
        except yaml.YAMLError as err:
            mismatches.append(f"{file_path.stem} YAML_ERROR {err}")
            continue
        for label, pair in bilingual_strings(data):
            en = markup_counts(pair.get("en", ""))
            fr = markup_counts(pair.get("fr", ""))
            if en != fr:
                mismatches.append(f"{file_path.stem} {label} en={en} fr={fr}")
    assert not mismatches, "markup counts differ (bold, italic, alert):\n" + "\n".join(
        mismatches
    )


@pytest.mark.parametrize("file_path", RECIPE_FILES, ids=lambda p: p.stem)
def test_bilingual_titles_and_cleanliness(file_path: Path):
    """Test that French titles do not contain non-Latin scripts and titles have bilingual parity."""
    data = yaml.safe_load(file_path.read_text(encoding="utf-8"))
    title = data.get("title", {})
    fr_title = title.get("fr", "")
    en_title = title.get("en", "")

    assert len(en_title.strip()) > 0, "Missing English title"
    assert len(fr_title.strip()) > 0, "Missing French title"
    assert not NON_LATIN_REGEX.search(fr_title), (
        f"French title contains non-Latin characters: '{fr_title}'"
    )


MARKUP_CHARS = re.compile(r"\*|\[/?[a-z]+\]|==|`")
# A quantity written in prose: the amount belongs in `ingredients`, so it can scale.
PROSE_QUANTITY = re.compile(
    r"\b\d+(?:[.,]\d+)?\s*(?:g|kg|ml|cl|l|tbsp|tsp|cups?|c\.\s*à\s*[sc]\.?)\b",
    re.IGNORECASE,
)
# "10 minutes", "8 to 10 min", "2 hours": the low end is what a timer would hold.
WAIT_IN_TEXT = re.compile(
    r"(\d+(?:[.,]\d+)?)(?:\s*(?:to|-|–|à)\s*\d+(?:[.,]\d+)?)?\s*(hours?|heures?|minutes?|min)\b",
    re.IGNORECASE,
)


NUMBER_WORDS = {
    "en": "two three four five six seven eight nine ten eleven twelve".split(),
    "fr": "deux trois quatre cinq six sept huit neuf dix onze douze".split(),
}


def _writes_minutes(text: str, minutes: float) -> bool:
    found = [float(n) for n in number_tokens(text)]
    return any(
        math.isclose(n, minutes)
        or math.isclose(n, minutes * 60)
        or math.isclose(n, minutes / 60)
        for n in found
    )


def _writes_count(text: str, count: int, lang: str) -> bool:
    if count in [int(float(n)) for n in number_tokens(text) if float(n).is_integer()]:
        return True
    word = NUMBER_WORDS[lang][count - 2]
    return re.search(rf"\b{word}\b", text, re.IGNORECASE) is not None


def timer_problems(data: dict) -> list[str]:
    """Every rule about timers, `every` and `rounds` included. Kept in step with
    validateRecipes() in assets/code.js."""
    problems = []
    total = 0.0
    for idx, step in enumerate(data["steps"], 1):
        timer = step.get("timer")
        if timer is None:
            continue
        minutes = timer["minutes"]
        rounds = timer.get("rounds")
        total += minutes * (rounds or 1)
        for lang in ("en", "fr"):
            if not _writes_minutes(step[lang], minutes):
                found = [float(n) for n in number_tokens(step[lang])]
                problems.append(
                    f"step {idx} {lang}: timer is {minutes} min, text has {found}"
                )
            label = timer["label"].get(lang, "")
            if not label.strip():
                problems.append(f"step {idx} timer label {lang} is empty")
            if MARKUP_CHARS.search(label):
                problems.append(f"step {idx} timer label {lang} has markup: {label!r}")
        every = timer.get("every")
        if every is not None:
            if every["minutes"] >= minutes:
                problems.append(f"step {idx} every.minutes must be less than minutes")
            for lang in ("en", "fr"):
                if not _writes_minutes(step[lang], every["minutes"]):
                    problems.append(
                        f"step {idx} {lang}: every is {every['minutes']} min, not in the text"
                    )
                label = every["label"].get(lang, "")
                if not label.strip():
                    problems.append(f"step {idx} every.label {lang} is empty")
                if MARKUP_CHARS.search(label):
                    problems.append(f"step {idx} every.label {lang} has markup")
                if len(label) > 32:
                    problems.append(
                        f"step {idx} every.label {lang} is over 32 characters"
                    )
        if rounds is not None:
            if not isinstance(rounds, int) or not 2 <= rounds <= 12:
                problems.append(f"step {idx} rounds must be a whole number 2 to 12")
            else:
                for lang in ("en", "fr"):
                    if not _writes_count(step[lang], rounds, lang):
                        problems.append(
                            f"step {idx} {lang}: rounds is {rounds}, not in the text"
                        )
    if total > data["timings"]["totalMin"]:
        problems.append(
            f"timers add up to {total} min, totalMin is {data['timings']['totalMin']}"
        )
    return problems


@pytest.mark.parametrize("file_path", RECIPE_FILES, ids=lambda p: p.stem)
def test_timers_match_their_steps(file_path: Path):
    """A timer's minutes, its `every` and its `rounds` appear in the step text in both
    languages; labels are plain text; the timers together fit inside totalMin."""
    data = yaml.safe_load(file_path.read_text(encoding="utf-8"))
    problems = timer_problems(data)
    assert not problems, "\n".join(problems)


def _timer_fixture(timer: dict, en: str, fr: str, total: int = 100) -> dict:
    return {
        "timings": {"totalMin": total},
        "steps": [{"en": en, "fr": fr, "timer": timer}],
    }


_LABEL = {"en": "Stir", "fr": "Remuez"}


def test_timer_rules_accept_good_every_and_rounds():
    good = _timer_fixture(
        {
            "minutes": 20,
            "label": {"en": "Simmer", "fr": "Mijoter"},
            "every": {"minutes": 4, "label": _LABEL},
            "rounds": 4,
        },
        "Simmer **20 minutes**, stir every **4 minutes**, 4 times.",
        "Mijotez **20 minutes**, remuez toutes les **4 minutes**, quatre fois.",
        total=100,
    )
    assert timer_problems(good) == []


def test_timer_rules_reject_bad_every_and_rounds():
    base = {"minutes": 20, "label": {"en": "Simmer", "fr": "Mijoter"}}
    text = (
        "Simmer **20 minutes**, stir every **4 minutes**.",
        "Mijotez **20 minutes**, remuez toutes les **4 minutes**.",
    )

    def run(timer, en=text[0], fr=text[1], total=100):
        return timer_problems(_timer_fixture({**base, **timer}, en, fr, total))

    assert run({"every": {"minutes": 20, "label": _LABEL}})  # not shorter
    assert run({"every": {"minutes": 4, "label": _LABEL}}, en="Simmer **20 minutes**.")
    assert run({"every": {"minutes": 4, "label": {"en": "Stir *it*", "fr": "Remuez"}}})
    assert run({"every": {"minutes": 4, "label": {"en": "x" * 40, "fr": "Remuez"}}})
    assert run(
        {"rounds": 4},
        en="Fold **20 minutes** later.",
        fr="Rabattez **20 minutes** après.",
    )
    assert run({"rounds": 13})
    assert run(
        {"rounds": 4},
        en="Fold **20 minutes** apart, four times.",
        fr="Rabattez **20 minutes** après, 4 fois.",
        total=60,
    )  # 20 x 4 = 80 > 60
    assert not run(
        {"rounds": 4},
        en="Fold **20 minutes** apart, four times.",
        fr="Rabattez **20 minutes** après, 4 fois.",
        total=80,
    )


@pytest.mark.parametrize("file_path", RECIPE_FILES, ids=lambda p: p.stem)
def test_steps_with_long_waits_have_timers(file_path: Path):
    """A warning, not a failure: a step that states a time in minutes or hours and has no timer.

    It catches a forgotten timer without making the page depend on a regex.
    """
    data = yaml.safe_load(file_path.read_text(encoding="utf-8"))
    for idx, step in enumerate(data["steps"], 1):
        if step.get("timer") is not None:
            continue
        longest = 0.0
        for amount, unit in WAIT_IN_TEXT.findall(step["en"]):
            value = float(amount.replace(",", "."))
            longest = max(
                longest, value * 60 if unit.lower().startswith("hour") else value
            )
        if longest > 0:
            warnings.warn(
                f"{file_path.stem} step {idx} states {longest:g} min and has no timer",
                UserWarning,
                stacklevel=1,
            )


@pytest.mark.parametrize("file_path", RECIPE_FILES, ids=lambda p: p.stem)
def test_ideas_standards(file_path: Path):
    """At most three ideas. Each has bold in both languages, no quantity in the prose,
    and ingredients written like the main list."""
    data = yaml.safe_load(file_path.read_text(encoding="utf-8"))
    ideas = data.get("ideas") or []
    assert len(ideas) <= 3, "at most three ideas"
    problems = []
    for i, idea in enumerate(ideas):
        for lang in ("en", "fr"):
            text = idea.get(lang, "")
            if "**" not in text:
                problems.append(f"ideas[{i}].{lang} needs a **bold** name")
            if PROSE_QUANTITY.search(text):
                problems.append(
                    f"ideas[{i}].{lang} has a quantity in the prose: {text!r}"
                )
        for j, ing in enumerate(idea.get("ingredients") or []):
            amount = ing.get("amount")
            if amount is not None and not isinstance(amount, (int, float)):
                problems.append(
                    f"ideas[{i}].ingredients[{j}] amount must be numeric or null"
                )
            if amount is not None and not str(ing.get("unit", "")).strip():
                problems.append(
                    f"ideas[{i}].ingredients[{j}] has an amount but no unit"
                )
            for lang in ("en", "fr"):
                name = ing["item"].get(lang, "")
                if not name.strip():
                    problems.append(f"ideas[{i}].ingredients[{j}] missing {lang} name")
                if EMBEDDED_AMOUNT_REGEX.search(name):
                    problems.append(
                        f"ideas[{i}].ingredients[{j}].item.{lang} has an amount inside the name"
                    )
    assert not problems, "\n".join(problems)


@pytest.mark.parametrize("file_path", RECIPE_FILES, ids=lambda p: p.stem)
def test_recipe_has_two_ideas(file_path: Path):
    """A warning, not a failure: no ideas, or only one. Aim for two."""
    data = yaml.safe_load(file_path.read_text(encoding="utf-8"))
    count = len(data.get("ideas") or [])
    if count == 0:
        warnings.warn(f"{file_path.stem} has no ideas", UserWarning, stacklevel=1)
    elif count == 1:
        warnings.warn(f"{file_path.stem} has only one idea", UserWarning, stacklevel=1)


def test_compiled_artifact_integrity():
    """Verify that dist/Renault-Fernandes-Recipes.html is built and has content."""
    dist_html = REPO_ROOT / "dist" / "Renault-Fernandes-Recipes.html"
    if not dist_html.exists():
        pytest.skip(f"{dist_html.name} does not exist yet. Run build first.")
    size = dist_html.stat().st_size
    html = dist_html.read_text(encoding="utf-8")
    recipes_dir = REPO_ROOT / "recipes"
    yaml_files = list(recipes_dir.glob("*/*.yaml")) if recipes_dir.is_dir() else []
    assert size > 500, f"{dist_html.name} is unexpectedly empty ({size} bytes)."
    for path in yaml_files:
        recipe_id = yaml.safe_load(path.read_text(encoding="utf-8"))["id"]
        assert recipe_id in html, f"{recipe_id} missing from {dist_html.name}"


def test_no_codex_or_forbidden_words():
    """Ensure forbidden marketing terms like 'codex' never appear in templates, assets, or recipes."""
    scan_paths = [
        REPO_ROOT / "assets",
        REPO_ROOT / "recipes",
    ]
    for root in scan_paths:
        for p in root.rglob("*"):
            if p.is_file() and p.suffix in [".html", ".js", ".css", ".yaml", ".json"]:
                content = p.read_text(encoding="utf-8")
                assert "codex" not in content.lower(), (
                    f"Forbidden word 'codex' found in {p.relative_to(REPO_ROOT)}"
                )


if __name__ == "__main__":
    pytest.main([__file__, "-v"])

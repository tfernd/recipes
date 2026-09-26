# /// script
# requires-python = ">=3.12"
# dependencies = ["pydantic>=2.0", "pytest>=8.0", "pyyaml>=6.0"]
#
# [tool.uv]
# exclude-newer = "14 days"
# ///
"""Recipe integrity: schema, file name, and how ingredients are written.

Moved here from scripts/check_recipes.py, so every check runs in one `pytest` pass.
"""

import re
import sys
from pathlib import Path

import yaml

REPO_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(REPO_ROOT))

from build import Recipe  # noqa: E402

RECIPE_FILES = sorted((REPO_ROOT / "recipes").glob("*/*.yaml"))

# Catches amounts inside item names, like (200 g), (500 ml), (2 kg)
EMBEDDED_AMOUNT = re.compile(
    r"\(\s*\d+(?:\.\d+)?\s*(?:g|ml|kg|l|cl|tbsp|tsp|pinch|pieces?)\b", re.IGNORECASE
)
NON_LATIN = re.compile(r"[؀-ۿऀ-ॿ一-鿿]")


def test_schema_slug_and_ingredients():
    problems = []
    for path in RECIPE_FILES:
        rel = path.relative_to(REPO_ROOT)
        try:
            recipe = Recipe.model_validate(
                yaml.safe_load(path.read_text(encoding="utf-8"))
            )
        except Exception as err:
            problems.append(f"[{rel}] schema error: {err}")
            continue

        if recipe.id != path.stem:
            problems.append(f"[{rel}] id {recipe.id!r} does not match file name")

        for idx, ing in enumerate(recipe.ingredients):
            for lang in ("en", "fr"):
                name = getattr(ing.item, lang)
                if EMBEDDED_AMOUNT.search(name):
                    problems.append(
                        f"[{rel}] ingredient {idx} {lang}: amount inside the name "
                        f"({name!r}). Use amount, unit, and notes."
                    )
            if ing.amount is not None and not ing.unit.strip():
                problems.append(
                    f"[{rel}] ingredient {idx} ({ing.item.en}) has an amount but no unit"
                )

        if NON_LATIN.search(recipe.title.fr):
            problems.append(f"[{rel}] French title has non-Latin characters")
    assert not problems, "\n".join(problems)

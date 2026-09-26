# /// script
# requires-python = ">=3.12"
# dependencies = ["pydantic>=2.0", "pyyaml>=6.0"]
#
# [tool.uv]
# exclude-newer = "14 days"
# ///
"""Bring recipes back from a shared HTML file into recipes/<course>/<id>.yaml.

    ./run.sh import friend-copy.html           # dry run: shows new, changed, same
    ./run.sh import friend-copy.html --write   # writes new and changed recipes

Every recipe is validated with the same model the build uses, and checked for
personal information, before anything is written.
"""

import difflib
import json
import re
import sys
from pathlib import Path

import yaml
from pydantic import ValidationError

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(Path(__file__).resolve().parent))

from build import Recipe  # noqa: E402
from privacy import find_pii  # noqa: E402
from yamlfmt import dump_recipe  # noqa: E402

DATA_BLOCK = re.compile(
    r'<script type="application/json" id="recipe-data">(.*?)</script>', re.DOTALL
)


def main(argv: list[str]) -> int:
    args = [a for a in argv if not a.startswith("--")]
    write = "--write" in argv
    if len(args) != 1:
        print(__doc__)
        return 2

    html = Path(args[0]).read_text(encoding="utf-8")
    match = DATA_BLOCK.search(html)
    if not match:
        print("No recipe-data block found. Is this a file from this cookbook?")
        return 1
    incoming = json.loads(match.group(1))

    problems = 0
    for raw in incoming:
        rid = raw.get("id", "<no id>")
        try:
            recipe = Recipe.model_validate(raw)
        except ValidationError as err:
            print(f"✗ {rid}: does not match the recipe format\n{err}\n")
            problems += 1
            continue

        # course becomes a folder name: only plain slugs, never a path
        if not re.fullmatch(r"[a-z0-9_]+", recipe.course):
            print(f"✗ {rid}: course {recipe.course!r} is not a plain slug")
            problems += 1
            continue

        text = dump_recipe(recipe.model_dump(mode="json"))
        pii = find_pii(text)
        if pii:
            print(f"✗ {rid}: personal information found: {'; '.join(pii)}")
            problems += 1
            continue

        target = ROOT / "recipes" / recipe.course / f"{recipe.id}.yaml"
        if not target.exists():
            print(f"+ {rid}: new -> {target.relative_to(ROOT)}")
        else:
            old = dump_recipe(yaml.safe_load(target.read_text(encoding="utf-8")))
            if old == text:
                print(f"= {rid}: same")
                continue
            print(f"~ {rid}: changed")
            diff = difflib.unified_diff(
                old.splitlines(), text.splitlines(), "current", "incoming", lineterm=""
            )
            print("\n".join(diff))
        if write:
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_text(text, encoding="utf-8")

    if not write:
        print("\nDry run. Add --write to apply.")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

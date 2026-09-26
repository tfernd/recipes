# /// script
# requires-python = ">=3.12"
# dependencies = ["pyyaml>=6.0"]
#
# [tool.uv]
# exclude-newer = "14 days"
# ///
"""Rewrite every recipe YAML without wrapped lines."""

from pathlib import Path

import yaml
from yamlfmt import dump_recipe

ROOT = Path(__file__).resolve().parent.parent

files = sorted((ROOT / "recipes").glob("*/*.yaml"))
for path in files:
    data = yaml.safe_load(path.read_text(encoding="utf-8"))
    path.write_text(dump_recipe(data), encoding="utf-8")
print(f"Formatted {len(files)} YAML files.")

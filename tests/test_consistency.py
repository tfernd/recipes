# /// script
# requires-python = ">=3.12"
# dependencies = [
#     "pytest>=8.0",
#     "pyyaml>=6.0",
# ]
#
# [tool.uv]
# exclude-newer = "14 days"
# ///
"""Content checks the build does not cover: arithmetic, LaTeX, banned voice."""

import re
from pathlib import Path
import yaml

ROOT = Path(__file__).resolve().parent.parent / "recipes"
FILES = sorted(ROOT.glob("*/*.yaml"))
BANNED = re.compile(
    r"screaming|shy pan|timid pan|wallpaper glue|incinerat|wants more room|black ash",
    re.I,
)
LATEX = re.compile(r"\\circ|\\text\{")
WAIT = re.compile(
    r"(?<!without )(?:rest|proof|ferment|soak|marinate|chill|infuse)[^.]{0,60}?(\d+)\s*(hours?|minutes?|min)",
    re.I,
)


def _wait_minutes(steps_en: str) -> int:
    found = []
    if re.search(r"overnight", steps_en, re.I):
        found.append(1440)
    if re.search(r"\b3 days\b", steps_en, re.I):
        found.append(4320)
    for n, unit in WAIT.findall(steps_en):
        n = int(n)
        found.append(n * 60 if unit.lower().startswith("hour") else n)
    return max(found) if found else 0


def test_timing_arithmetic_and_named_rests():
    problems = []
    for path in FILES:
        data = yaml.safe_load(path.read_text(encoding="utf-8"))
        t = data["timings"]
        total = t["prepMin"] + t["cookMin"] + t["restMin"]
        if t["totalMin"] != total:
            problems.append(f"{data['id']} total {t['totalMin']} != {total}")
        steps = " ".join(s["en"] for s in data["steps"])
        need = _wait_minutes(steps)
        if need and t["restMin"] < need:
            problems.append(f"{data['id']} restMin {t['restMin']} < step wait {need}")
    assert not problems, "\n".join(problems)


def test_no_latex_or_banned_voice():
    problems = []
    for path in FILES:
        data = yaml.safe_load(path.read_text(encoding="utf-8"))
        blob = path.read_text(encoding="utf-8")
        if LATEX.search(blob):
            problems.append(f"{data['id']} latex")
        prose = data["science"]["en"] + data["science"]["fr"]
        prose += " ".join(x["en"] + x["fr"] for x in data["proTips"] + data["gotchas"])
        if BANNED.search(prose):
            problems.append(f"{data['id']} banned phrase")
    assert not problems, "\n".join(problems)

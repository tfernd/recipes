# /// script
# requires-python = ">=3.12"
# dependencies = ["pytest>=8.0"]
#
# [tool.uv]
# exclude-newer = "14 days"
# ///
"""The timer engine, run under Node with a fake clock.

assets/timers.js is plain functions that take the clock as an argument, so the same
checks the page runs from the console (`timerSelfTest()`) run here. Skipped when
Node is not installed; the page does not need Node.
"""

import json
import shutil
import subprocess
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parent.parent
TIMERS_JS = REPO_ROOT / "assets" / "timers.js"


@pytest.mark.skipif(shutil.which("node") is None, reason="node is not installed")
def test_timer_self_test_passes():
    script = (
        f"const t = require({json.dumps(str(TIMERS_JS))});"
        "console.log(JSON.stringify(t.timerSelfTest({ quiet: true })));"
    )
    out = subprocess.run(
        ["node", "-e", script], capture_output=True, text=True, check=True
    )
    problems = json.loads(out.stdout.strip().splitlines()[-1])
    assert problems == [], "timerSelfTest failed:\n" + "\n".join(problems)


def test_timers_file_has_no_page_access():
    """The engine stays pure: it must not touch the DOM or read the real clock."""
    text = TIMERS_JS.read_text(encoding="utf-8")
    body = text.split("// ---- storage", 1)[0]
    for forbidden in ("document.", "window.", "Date.now", "new Date"):
        assert forbidden not in body, f"timers.js (engine part) uses {forbidden}"


def test_page_only_calls_engine_functions_that_exist():
    """A call to a timer function that is not defined throws inside the tick and freezes
    every clock. The engine test cannot see that, so check the names the page uses."""
    import re

    engine = TIMERS_JS.read_text(encoding="utf-8")
    page = (REPO_ROOT / "assets" / "code.js").read_text(encoding="utf-8")
    defined = set(re.findall(r"^(?:async\s+)?function\s+(\w+)", engine + page, re.M))
    defined |= set(re.findall(r"^(?:const|let)\s+(\w+)", engine + page, re.M))
    ours = re.compile(r"^(?:timers?[A-Z]\w*|formatClock|rf[A-Z]\w*)$")
    called = {
        name
        for name in re.findall(r"(?<![.\w])([A-Za-z_]\w*)\s*\(", page)
        if ours.match(name)
    }
    missing = sorted(called - defined)
    assert not missing, f"code.js calls undefined engine functions: {missing}"


SOUND_JS = REPO_ROOT / "assets" / "sound.js"


def test_sound_file_has_no_page_access():
    """sound.js is handed an AudioContext and touches nothing else."""
    text = SOUND_JS.read_text(encoding="utf-8")
    for forbidden in ("document.", "window.", "localStorage", "navigator."):
        assert forbidden not in text, f"sound.js uses {forbidden}"


@pytest.mark.skipif(shutil.which("node") is None, reason="node is not installed")
def test_sound_tables():
    """The pattern tables (pure data). Synthesis itself needs a browser."""
    script = (
        f"const s = require({json.dumps(str(SOUND_JS))});"
        "console.log(JSON.stringify({notes: s.SOUND_NOTES, vib: s.SOUND_VIBRATION,"
        " repeat: s.SOUND_DONE_REPEAT_MS, l0: s.soundLevel(0), l99: s.soundLevel(99)}));"
    )
    out = subprocess.run(
        ["node", "-e", script], capture_output=True, text=True, check=True
    )
    data = json.loads(out.stdout.strip().splitlines()[-1])
    assert [round(n["freq"]) for n in data["notes"]["nudge"]] == [659, 494]
    assert [round(n["freq"]) for n in data["notes"]["done"]] == [523, 659, 784, 1046]
    assert data["repeat"] == 8000
    assert data["vib"]["nudge"] != data["vib"]["done"]
    assert data["l0"] < data["l99"] <= 1

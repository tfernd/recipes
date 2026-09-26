# /// script
# requires-python = ">=3.12"
# dependencies = ["pytest>=8.0"]
#
# [tool.uv]
# exclude-newer = "14 days"
# ///
"""No personal information in the repo or in the shared HTML.

Generic patterns (email, home path) always run. Private words (a town, a first name)
come from `.pii-denylist`, a local git-ignored file, so they never enter the repo.
"""

import subprocess
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(REPO_ROOT / "scripts"))

from privacy import find_pii  # noqa: E402

TEXT_SUFFIXES = {
    ".md",
    ".py",
    ".sh",
    ".yaml",
    ".yml",
    ".json",
    ".html",
    ".css",
    ".js",
    ".txt",
    ".toml",
}
# These files hold the patterns themselves, so they would match their own rules.
SKIP = {"scripts/privacy.py", "tests/test_privacy.py"}


def _candidate_files() -> list[Path]:
    """Tracked files plus new, not-ignored ones. Falls back to a walk without git."""
    try:
        out = subprocess.run(
            ["git", "ls-files", "--cached", "--others", "--exclude-standard"],
            cwd=REPO_ROOT,
            capture_output=True,
            text=True,
            check=True,
        ).stdout.splitlines()
        paths = [REPO_ROOT / p for p in out]
    except (subprocess.CalledProcessError, FileNotFoundError):
        paths = [p for p in REPO_ROOT.rglob("*") if ".git" not in p.parts]
    return [
        p
        for p in paths
        if p.is_file()
        and p.suffix in TEXT_SUFFIXES
        and p.relative_to(REPO_ROOT).as_posix() not in SKIP
    ]


def test_no_personal_information_in_files():
    problems = []
    for path in _candidate_files():
        text = path.read_text(encoding="utf-8", errors="ignore")
        for hit in find_pii(text):
            problems.append(f"{path.relative_to(REPO_ROOT)}: {hit}")
    assert not problems, "Personal information found:\n" + "\n".join(problems)

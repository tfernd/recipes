# /// script
# requires-python = ">=3.12"
# dependencies = []
#
# [tool.uv]
# exclude-newer = "14 days"
# ///
"""Find personal information in text, so it never ships in the repo or the shared HTML.

Generic patterns (email, home path) are built in. Private words (a town, a first name,
a street) live in `.pii-denylist` at the repo root, one per line. That file is git-ignored,
so the words themselves never enter the repo.
"""

import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DENYLIST_FILE = ROOT / ".pii-denylist"

# The domain must end in letters, so package versions like katex@0.16.9 do not match.
EMAIL = re.compile(
    r"[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}\b"
)
HOME_PATH = re.compile(r"(?:/home/|/Users/|[A-Za-z]:\\Users\\)[A-Za-z0-9._-]+")

# Addresses that are examples, not people.
SAFE_EMAILS = {"noreply@anthropic.com"}


def load_denylist() -> list[str]:
    if not DENYLIST_FILE.exists():
        return []
    lines = DENYLIST_FILE.read_text(encoding="utf-8").splitlines()
    return [ln.strip() for ln in lines if ln.strip() and not ln.startswith("#")]


def find_pii(text: str, denylist: list[str] | None = None) -> list[str]:
    """Return a short description of every match. Empty list means clean."""
    found: list[str] = []
    for m in EMAIL.finditer(text):
        if m.group(0).lower() not in SAFE_EMAILS:
            found.append(f"email address: {m.group(0)}")
    for m in HOME_PATH.finditer(text):
        found.append(f"home path: {m.group(0)}")
    for term in load_denylist() if denylist is None else denylist:
        if re.search(rf"\b{re.escape(term)}\b", text, re.IGNORECASE):
            found.append(f"denylisted word: {term!r}")
    return found

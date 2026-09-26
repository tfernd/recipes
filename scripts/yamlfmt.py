# /// script
# requires-python = ">=3.12"
# dependencies = ["pyyaml>=6.0"]
#
# [tool.uv]
# exclude-newer = "14 days"
# ///
"""One way to write a recipe as YAML: no wrapped lines, multi-line text as `|` blocks.

Used by format_yaml.py and import_html.py, so a recipe looks the same however it got here.
"""

import sys

import yaml


class _Dumper(yaml.SafeDumper):
    pass


def _str_presenter(dumper, value):
    if "\n" in value:
        return dumper.represent_scalar("tag:yaml.org,2002:str", value, style="|")
    return dumper.represent_scalar("tag:yaml.org,2002:str", value)


_Dumper.add_representer(str, _str_presenter)


def _whole(value):
    """15.0 becomes 15, so a timer reads `minutes: 15`."""
    return int(value) if isinstance(value, float) and value.is_integer() else value


def _step(step: dict) -> dict:
    """en, fr, then timer. A step with no timer never carries `timer: null`, and a timer
    with no nudge or rounds never carries `every: null` or `rounds: null`."""
    out = {"en": step["en"], "fr": step["fr"]}
    timer = step.get("timer")
    if timer is not None:
        out["timer"] = {"minutes": _whole(timer["minutes"]), "label": timer["label"]}
        every = timer.get("every")
        if every is not None:
            out["timer"]["every"] = {
                "minutes": _whole(every["minutes"]),
                "label": every["label"],
            }
        if timer.get("rounds") is not None:
            out["timer"]["rounds"] = timer["rounds"]
    return out


def _idea(idea: dict) -> dict:
    out = {"en": idea["en"], "fr": idea["fr"]}
    if idea.get("ingredients"):
        out["ingredients"] = idea["ingredients"]
    return out


def normalize(data: dict) -> dict:
    """One key order: steps carry `timer` after `fr`; `ideas` follows `gotchas` and is
    left out when empty."""
    data = dict(data)
    data["steps"] = [_step(s) for s in data.get("steps", [])]
    ideas = [_idea(i) for i in data.pop("ideas", None) or []]
    out: dict = {}
    for key, value in data.items():
        out[key] = value
        if key == "gotchas" and ideas:
            out["ideas"] = ideas
    if ideas and "ideas" not in out:
        out["ideas"] = ideas
    return out


def dump_recipe(data: dict) -> str:
    return yaml.dump(
        normalize(data),
        Dumper=_Dumper,
        sort_keys=False,
        allow_unicode=True,
        default_flow_style=False,
        width=sys.maxsize,
    )

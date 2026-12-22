#!/usr/bin/env python3
"""Which stages must be redone when a value changes?

Usage: python3 tools/all/change-propagation/propagate.py cores
Conservative by design: a stage that is redone is assumed to change everything it delivers.
"""
import json
import sys
from pathlib import Path

STAGES = Path(__file__).resolve().parents[3] / "process/stages.json"


def load(path=STAGES):
    return json.loads(Path(path).read_text(encoding="utf-8"))


def problems(process):
    """Each value has one source, and a stage only reads what an earlier stage delivers."""
    errors, delivered = [], set()
    for stage in process["stages"]:
        for key in stage["reads"]:
            if key not in delivered:
                errors.append(f"{stage['id']} reads '{key}' before any stage delivers it")
        for key in stage["delivers"]:
            if key in delivered:
                errors.append(f"'{key}' is delivered twice")
            if key not in process["values"]:
                errors.append(f"'{key}' has no label")
            delivered.add(key)
    return errors


def affected(process, key):
    """Ordered [(stage id, [changed values it reads])] after `key` changes."""
    if key not in process["values"]:
        raise KeyError(key)
    changed, result = {key}, []
    for stage in process["stages"]:
        if key in stage["delivers"]:
            continue  # the change was made here, by a person
        causes = [k for k in stage["reads"] if k in changed]
        if causes:
            result.append((stage["id"], causes))
            changed.update(stage["delivers"])
    return result


if __name__ == "__main__":
    process = load()
    if len(sys.argv) != 2 or sys.argv[1] not in process["values"]:
        sys.exit("Usage: propagate.py <" + "|".join(process["values"]) + ">")
    for stage_id, causes in affected(process, sys.argv[1]):
        print(f"{stage_id}: {', '.join(causes)}")

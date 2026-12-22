#!/usr/bin/env python3
"""Joins the squares of the city map three by three, for a host that takes few files. Usage: python3 join.py city joined"""
import collections
import json
import sys
from pathlib import Path


def main(source, target):
    target.mkdir(parents=True, exist_ok=True)
    index, groups = json.loads((source / "index.json").read_text()), collections.defaultdict(list)
    for key, *_ in index["tiles"]:
        x, y = map(int, key.split("-"))
        groups[f"{x // 3}-{y // 3}"].append(key)
    for kind in ("lots", "buildings"):
        for group, keys in groups.items():
            parts = [json.dumps(k) + ":" + (source / f"{kind}-{k}.json").read_text() for k in keys]
            (target / f"{kind}-{group}.json").write_text("{" + ",".join(parts) + "}")
    index["joined"] = 3
    (target / "index.json").write_text(json.dumps(index, separators=(",", ":")))
    (target / "zoning.json").write_text((source / "zoning.json").read_text())
    print(len(list(target.iterdir())), "files")


if __name__ == "__main__":
    main(Path(sys.argv[1]), Path(sys.argv[2]))

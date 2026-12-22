#!/usr/bin/env python3
"""Joins the shell and the stage modules into one page. Usage: python3 build.py [output.html]"""
import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]


def fill(page, name, data):
    text = json.dumps(data, ensure_ascii=False).replace("</", "<\\/")
    return re.sub(rf"/\*{name}\*/.*?/\*END\*/", lambda _: text, page, count=1, flags=re.S)


def build():
    process = json.loads((ROOT / "process/stages.json").read_text(encoding="utf-8"))
    critique = HERE / "src/critique.json"
    page = (HERE / "src/shell.html").read_text(encoding="utf-8")
    page = fill(page, "PROCESS", process)
    page = fill(page, "CRITIQUE", json.loads(critique.read_text(encoding="utf-8")) if critique.exists() else [])
    wrap = lambda text: "<script>{\n" + text.replace("</script", "<\\/script") + "\n}</script>"
    modules = [wrap(p.read_text(encoding="utf-8")) for p in sorted((HERE / "src/lib").glob("*.js"))]
    for stage in process["stages"]:
        source = HERE / f"src/stages/{stage['id']}.js"
        if source.exists():
            modules.append(wrap(source.read_text(encoding="utf-8")))
        else:
            print("Missing module:", stage["id"], file=sys.stderr)
    return page.replace("/*STAGES*/", "\n".join(modules))


if __name__ == "__main__":
    out = Path(sys.argv[1]) if len(sys.argv) > 1 else HERE / "dist/index.html"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(build(), encoding="utf-8")
    print(out)

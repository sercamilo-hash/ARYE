# -*- coding: utf-8 -*-
"""Applies the sample files to a document and compares what Revit has with what was expected."""
import io
import json
import os

import apply_stage as A


def run(doc, folder, expected, scheme=None):
    """Four steps. Returns (passed, lines)."""
    lines, passed = [], [True]

    def check(name, got, want):
        ok = got == want
        passed[0] = passed[0] and ok
        lines.append("%s  %s: %s%s" % ("PASS" if ok else "FAIL", name, got, "" if ok else " (expected %s)" % want))

    def send(name, **k):
        return A.apply_stage(os.path.join(folder, name), "all", doc=doc, scheme=scheme, **k)

    def compare(want):
        model = A.Model(doc, scheme)
        DB = model.DB
        have = [(k, p, e) for k in model.found for p, e in model.elements(k) if not k.startswith(("version.", "view."))]
        op = lambda k: model.state["items"][k]["op"]["op"]
        check("levels", len([1 for k, p, e in have if op(k) == "level"]), want["level"])
        check("volumes", len([1 for k, p, e in have if op(k) == "mass"]), want["mass"])
        areas = [e for k, p, e in have if op(k) == "area" and ":" not in p]
        check("unit areas", len(areas), want["area"])
        total = sum(e.Area for e in areas)
        check("unit area in total within 0.5%", abs(total - want["area_sf"]) <= want["area_sf"] * 0.005, True)
        lines.append("      Revit measures %.0f sf, the page %.0f sf" % (total, want["area_sf"]))
        roof = model.elements("massing.ROOF")
        check("roof level, ft", round(roof[0][1].ProjectElevation, 2) if roof else None, want["roof"])
        p = doc.ProjectInformation.LookupParameter("Dwelling units")
        check("Dwelling units parameter", p.AsString() if p else None, want["units"])

    e = expected
    check("1. trial run", send("first.json", dry_run=True), e["dry"])
    check("2. first file", send("first.json"), e["first"])
    compare(e["after_first"])
    check("3. same file again", send("first.json"), e["again"])
    check("4. changed project", send("second.json"), e["second"])
    compare(e["after_second"])
    lines.append(A.report(doc, scheme))
    return passed[0], lines


def load(folder):
    with io.open(os.path.join(folder, "expected.json"), encoding="utf-8") as f:
        return json.load(f)

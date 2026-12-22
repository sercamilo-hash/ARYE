# -*- coding: utf-8 -*-
"""Tests Lot to Revit in a NEW blank project. Your open models are not touched."""
__title__ = "Run\ntest"
import io
import os
import time
import traceback

from Autodesk.Revit import DB
from pyrevit import HOST_APP, forms

import lot_to_revit_test as T

LIB = os.path.dirname(os.path.abspath(T.__file__))
OUT = os.path.join(os.path.expanduser("~"), "Downloads")
STAMP = time.strftime("%Y%m%d-%H%M%S")


def blank(app):
    """A project with an area scheme: Revit's own blank one, or else the default template."""
    doc = app.NewProjectDocument(DB.UnitSystem.Imperial)
    if DB.FilteredElementCollector(doc).OfClass(DB.AreaScheme).GetElementCount():
        return doc, "blank project"
    doc.Close(False)
    if not app.DefaultProjectTemplate:
        raise ValueError("the blank project has no area scheme, and Revit has no default template set")
    return app.NewProjectDocument(app.DefaultProjectTemplate), "default template"


def main():
    app, lines, passed, saved = HOST_APP.app, [], False, ""
    lines.append("Lot to Revit test, Revit %s (%s), %s" % (app.VersionNumber, app.VersionBuild, STAMP))
    try:
        started = time.time()
        doc, kind = blank(app)
        lines.append("Document: new %s" % kind)
        passed, found = T.run(doc, os.path.join(LIB, "sample"), T.load(os.path.join(LIB, "sample")))
        lines += found + ["Seconds: %.0f" % (time.time() - started)]
        saved = os.path.join(OUT, "LotToRevit-test-%s.rvt" % STAMP)
        doc.SaveAs(saved)
        doc.Close(False)
    except Exception:
        passed = False
        lines.append("STOPPED\n" + traceback.format_exc())
    lines.append("RESULT: " + ("everything passed" if passed else "something failed"))
    report = os.path.join(OUT, "LotToRevit-test-%s.txt" % STAMP)
    with io.open(report, "w", encoding="utf-8") as f:
        f.write(u"\n".join(u"%s" % x for x in lines))
    forms.alert("\n".join(lines[-14:]), title="Lot to Revit test", sub_msg="Report: %s\nModel: %s" % (report, saved or "not saved"), warn_icon=not passed)


main()

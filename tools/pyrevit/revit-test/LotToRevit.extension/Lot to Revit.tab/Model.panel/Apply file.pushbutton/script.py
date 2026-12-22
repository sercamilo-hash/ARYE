# -*- coding: utf-8 -*-
"""Applies a changes.json from the Lot to Revit page to the open model, after a trial run."""
__title__ = "Apply\nfile"
import os

from pyrevit import forms, revit

import apply_stage as A


def main():
    doc = revit.doc
    if doc is None or doc.IsFamilyDocument:
        return forms.alert("Open a project first.")
    path = forms.pick_file(file_ext="json", init_dir=os.path.join(os.path.expanduser("~"), "Downloads"))
    if not path:
        return
    trial = A.apply_stage(path, "all", dry_run=True, doc=doc)
    if "dry run" not in trial:  # an error, or nothing to do
        return forms.alert(trial, title="Nothing was changed")
    if forms.alert("Model: %s\n\n%s\n\nApply it? One Undo reverts everything." % (doc.Title, trial), title="Trial run", yes=True, no=True):
        forms.alert(A.apply_stage(path, "all", doc=doc), title="Lot to Revit")


main()

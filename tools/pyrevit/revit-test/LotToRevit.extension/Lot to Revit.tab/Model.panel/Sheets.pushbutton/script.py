# -*- coding: utf-8 -*-
"""Creates or updates sheets from the text copied in the Sheets section of the page, after a trial run."""
__title__ = "Sheets"
import clr
clr.AddReference("PresentationCore")
from System.Windows import Clipboard

from pyrevit import forms, revit

import apply_stage as A


def main():
    doc = revit.doc
    if doc is None or doc.IsFamilyDocument:
        return forms.alert("Open a project first.")
    text = Clipboard.GetText()
    if "ARYE SHEETS" not in text:
        return forms.alert("Copy the text in the Sheets section of the page first.")
    trial = A.apply_sheets(text, dry_run=True, doc=doc)
    if "dry run" not in trial:  # an error, or nothing to do
        return forms.alert(trial, title="Nothing was changed")
    if forms.alert("Model: %s\n\n%s\n\nApply it? One Undo reverts everything." % (doc.Title, trial), title="Trial run", yes=True, no=True):
        forms.alert(A.apply_sheets(text, doc=doc), title="Lot to Revit")


main()

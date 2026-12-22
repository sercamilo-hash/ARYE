# -*- coding: utf-8 -*-
"""Measures what Lot to Revit made in the open model and copies the result for the page. Changes nothing."""
__title__ = "Check\nmodel"
from pyrevit import forms, revit

import lot_to_revit_ui as ui


def main():
    doc = revit.doc
    if doc is None or doc.IsFamilyDocument:
        return forms.alert("Open a project first.")
    ui.give(ui.result(doc), "Check model")


main()

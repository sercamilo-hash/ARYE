# -*- coding: utf-8 -*-
"""Gives the result of Revit back to the person: on the clipboard and as a file in Downloads."""
import io
import os
import time

import clr
clr.AddReference("PresentationCore")
from System.Windows import Clipboard

from pyrevit import forms

import apply_stage as A


def give(text, title):
    """Copies the text, so it can be pasted in the page, and keeps a copy in Downloads."""
    path = os.path.join(os.path.expanduser("~"), "Downloads", "ARYE-report-%s.txt" % time.strftime("%Y%m%d-%H%M%S"))
    with io.open(path, "w", encoding="utf-8") as f:
        f.write(u"%s" % text)
    try:
        Clipboard.SetText(text)
        how = "Copied. Paste it in the page, Changes for Revit, Compare with Revit."
    except Exception:  # another program holds the clipboard
        how = "Paste the text of the report file in the page, Changes for Revit, Compare with Revit."
    forms.alert(text, title=title, sub_msg="%s\nReport: %s" % (how, path), warn_icon=False)


def result(doc, line=""):
    """The line of the last action, if there is one, and what the model has now."""
    return "\n".join(x for x in (line, A.report(doc)) if x)

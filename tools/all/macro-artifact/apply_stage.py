# -*- coding: utf-8 -*-
"""Applies a stage file from the Lot to Revit page to the open Revit model.

    apply_stage(file="massing.json", stage="massing")            one stage
    apply_stage(file="changes.json", stage="all")                every approved change
    apply_stage(file="massing.json", stage="massing", dry_run=True)
    apply_sheets(text)                                           only sheets, from the short text of the page
    report()                                                     what the model has, measured, to compare in the page

Returns ONE short line, so the reply through an MCP costs few tokens.

STATUS: the pure part (reading, checking, planning) is tested with plain Python.
THE REVIT PART HAS NOT BEEN RUN INSIDE REVIT. It was only exercised against a small
imitation of the API. Try it first on a copy of a model. Written for Revit 2026 and
pyRevit's IronPython engine; it must be called on Revit's main thread (pyRevit does this).

What it does
- Everything in the file goes in one transaction: all of it, or nothing. One Undo reverts it.
- Each element carries its id, so a later file updates it instead of drawing it twice.
- The version of each stage is kept in the model. A file made for another version is refused.
- It deletes only what it created. A level with other people's work on it is not removed.
  Tags and dimensions that depend on a removed element disappear with it, as always in Revit.

Placement
- Coordinates are local to the lot, in feet. The lot's (0, 0) goes on the model's INTERNAL
  ORIGIN: x along the street (project east), y to the rear (project north), z = 0 at Floor 01.
- True north, the survey point and the real ground elevation are set once by a person.

What each operation becomes
- level: Level. line: model lines. mass: DirectShape in the Mass category (turn on Show Mass).
- area: area boundary lines plus an Area on each floor, in the first area scheme that is not
  gross building, or in the one named in `scheme`.
- wall: Walls from level to level on their centre line, in one type per width ("ARYE 1.00 ft exterior").
  A wall whose line did not change is kept, with its doors and the type a person gave it.
- slab: a Floor per level, open at stairs and elevators. room: a Room with its name.
- sheet: ViewSheet with the title block whose name holds the size ("11x17"), and one view on it:
  floor and site plans, a 3D view, or an empty drafting view for tables, maps and text.
  Sections and elevations get an empty drafting view: a person places the cut.
  A plan is placed when its level is in the model, now or in a later file.
- param: a text project parameter, created if it does not exist.
- hide: hidden in every view that exists now; views made later are covered by the next run.
"""
import glob
import io
import json
import math
import os
import re
import uuid

SCHEMA = "arye-revit/1"
STAGE = re.compile(r"[a-z][a-z0-9_-]*$")  # any stage: projects add their own
# Order inside Revit: areas need levels, hiding comes last.
KINDS = ["level", "line", "mass", "area", "slab", "wall", "room", "sheet", "param", "hide"]
ON_FLOORS = ["area", "slab", "wall", "room"]
FIELDS = {"level": ["name", "z"], "line": ["style"], "mass": ["name", "ring", "z0", "z1"],
          "area": ["floors", "ring", "name", "type"], "param": ["target", "name", "value"], "hide": ["target"],
          "slab": ["floors", "ring", "holes"], "wall": ["floors", "kind", "width", "lines"], "room": ["floors", "points"],
          "sheet": ["number", "name", "size", "view"]}
VIEWS = ["plan", "site", "section", "elevation", "3d", "table", "map", "text"]
STYLES = ["property", "setback", "corridor"]
MAX_ERRORS = 5
try:
    TEXT = basestring  # noqa: F821  IronPython 2.7
except NameError:
    TEXT = str


# ---- Pure part: no Revit ----

def version_of(text):
    """Same hash as Engine.hash in the page, for plain ASCII text."""
    h = 0x811c9dc5
    for c in text:
        h = ((h ^ ord(c)) * 16777619) & 0xFFFFFFFF
    out = ""
    while h:
        h, r = divmod(h, 36)
        out = "0123456789abcdefghijklmnopqrstuvwxyz"[r] + out
    return out


NEVER_SENT = version_of("[]")


def is_stage(x):
    return isinstance(x, TEXT) and bool(STAGE.match(x)) and x not in ("all", "version", "view")


def number(x):
    return isinstance(x, (int, float)) and not isinstance(x, bool) and not math.isnan(x) and not math.isinf(x)


def signed_area(ring):
    return sum(a[0] * b[1] - b[0] * a[1] for a, b in edges(ring)) / 2.0


def edges(pts, closed=True):
    pairs = list(zip(pts, pts[1:]))
    return pairs + [(pts[-1], pts[0])] if closed else pairs


def level_id(floor):
    return "massing.L%02d" % floor


def matches(target, item_id):
    return item_id.startswith(target[:-1]) if target.endswith("*") else item_id == target


def parts_of(op):
    """How many Revit elements one operation makes."""
    if op["op"] == "line":
        return len(edges(op.get("ring") or op["pts"], "ring" in op))
    if op["op"] == "area":
        return (op["floors"][1] - op["floors"][0] + 1) * (1 + len(op["ring"]))
    if op["op"] in ON_FLOORS:
        return (op["floors"][1] - op["floors"][0] + 1) * len(op.get("lines") or op.get("points") or [0])
    return 1


def inner_point(ring):
    """A point well inside the outline, also for L and U shapes."""
    ys = sorted(set(p[1] for p in ring))
    best = None
    for low, high in zip(ys, ys[1:]):
        y = (low + high) / 2.0
        xs = sorted(a[0] + (y - a[1]) * (b[0] - a[0]) / float(b[1] - a[1])
                    for a, b in edges(ring) if (a[1] > y) != (b[1] > y))
        for left, right in zip(xs[::2], xs[1::2]):
            room = min(right - left, high - low)
            if best is None or room > best[0]:
                best = (room, (left + right) / 2.0, y)
    return best[1], best[2]


def check_points(pts, least):
    if not isinstance(pts, list) or len(pts) < least:
        return "needs at least %d points" % least
    if not all(isinstance(p, list) and len(p) == 2 and number(p[0]) and number(p[1]) for p in pts):
        return "has a point that is not two numbers"
    if any(abs(a[0] - b[0]) < 0.01 and abs(a[1] - b[1]) < 0.01 for a, b in zip(pts, pts[1:])):
        return "repeats a point"
    return None


def check_op(op, stage):
    """Returns what is wrong with one operation, or None."""
    if not isinstance(op, dict) or not isinstance(op.get("id"), TEXT):
        return "An operation has no id"
    name, kind = op["id"], op.get("op")
    if kind not in FIELDS:
        return "%s: unknown operation %s" % (name, kind)
    if not name.startswith(stage + "."):
        return "%s: does not belong to %s" % (name, stage)
    lost = [f for f in FIELDS[kind] if op.get(f) is None]
    if lost:
        return "%s: lacks %s" % (name, ", ".join(lost))
    bad = [f for f in ("name", "type", "target", "style", "number", "size", "view", "level", "kind") if f in op and (not isinstance(op[f], TEXT) or not op[f])]
    if bad:
        return "%s: %s is not text" % (name, bad[0])
    if not isinstance(op.get("needs", []), list) or any(not is_stage(n) for n in op.get("needs", [])):
        return "%s: needs is not a list of stages" % name
    if kind == "level" and not number(op["z"]):
        return "%s: z is not a number" % name
    if kind == "line":
        if op["style"] not in STYLES:
            return "%s: unknown line style" % name
        if "ring" not in op and "pts" not in op:
            return "%s: has no points" % name
        fault = check_points(op["ring"], 3) if "ring" in op else check_points(op["pts"], 2)
        if fault:
            return "%s: %s" % (name, fault)
    if kind in ("mass", "area", "slab"):
        fault = check_points(op["ring"], 3)
        if fault:
            return "%s: %s" % (name, fault)
        a, b = op["ring"][0], op["ring"][-1]
        if abs(a[0] - b[0]) < 0.01 and abs(a[1] - b[1]) < 0.01:
            return "%s: outline must not repeat its first point" % name
        if signed_area(op["ring"]) <= 0.01:
            return "%s: outline is empty or clockwise" % name
    if kind == "mass" and not (number(op["z0"]) and number(op["z1"]) and op["z1"] - op["z0"] > 0.01):
        return "%s: top is not above bottom" % name
    if kind == "slab" and (not isinstance(op["holes"], list) or any(check_points(h, 3) for h in op["holes"])):
        return "%s: has a faulty opening" % name
    if kind == "wall":
        if not number(op["width"]) or not 0.1 < op["width"] < 5:
            return "%s: width is not a wall width" % name
        if not isinstance(op["lines"], list) or not op["lines"] or any(not isinstance(x, list) or len(x) != 4 or not all(number(n) for n in x) or abs(x[0] - x[2]) + abs(x[1] - x[3]) < 0.1 for x in op["lines"]):
            return "%s: has a faulty line" % name
    if kind == "room" and (not isinstance(op["points"], list) or not op["points"] or any(
            not isinstance(x, list) or len(x) != 4 or not number(x[0]) or not number(x[1]) or not isinstance(x[2], TEXT) or not isinstance(x[3], TEXT) for x in op["points"])):
        return "%s: has a faulty point" % name
    if kind in ON_FLOORS:
        f = op["floors"]
        if not (isinstance(f, list) and len(f) == 2 and all(isinstance(n, int) for n in f) and 1 <= f[0] <= f[1]):
            return "%s: floors must be [first, last]" % name
    if kind == "sheet" and op["view"] not in VIEWS:
        return "%s: unknown view %s" % (name, op["view"])
    if kind == "sheet" and "scale" in op and not (isinstance(op["scale"], int) and 1 <= op["scale"] <= 24000):
        return "%s: scale is not a whole number" % name
    if kind == "param" and not (number(op["value"]) or isinstance(op["value"], TEXT)):
        return "%s: value must be text or a number" % name
    return None


def read(data, stage):
    """Returns (packs, errors) from the parsed file."""
    if not isinstance(data, dict) or data.get("schema") != SCHEMA:
        return [], ["This is not a %s file" % SCHEMA]
    if data.get("stage") != stage:
        return [], ["The file is for %s, not %s" % (data.get("stage"), stage)]
    packs = data.get("packs") if stage == "all" else [data]
    if not isinstance(packs, list) or not packs:
        return [], ["The file has no stages"]
    errors, seen, names = [], set(), set()
    for p in packs:
        if not isinstance(p, dict) or p.get("schema") != SCHEMA or not is_stage(p.get("stage")):
            return [], ["A part of the file has no known stage"]
        s = p["stage"]
        if s in names:
            errors.append("%s appears twice" % s)
        names.add(s)
        if p.get("units") != "ft":
            errors.append("%s: units must be ft" % s)
        if not all(isinstance(p.get(k), TEXT) and p.get(k) for k in ("base", "next")):
            errors.append("%s: has no version" % s)
        if not isinstance(p.get("set"), list) or not isinstance(p.get("remove"), list):
            errors.append("%s: lacks set or remove" % s)
            continue
        for op in p["set"]:
            fault = check_op(op, s)
            if fault:
                errors.append(fault)
            elif op["id"] in seen:
                errors.append("%s: repeated id" % op["id"])
            else:
                seen.add(op["id"])
        for x in p["remove"]:
            if not isinstance(x, TEXT) or not x.startswith(s + "."):
                errors.append("%s: cannot remove %s" % (s, x))
            elif x in seen:
                errors.append("%s: both set and removed" % x)
    return packs, errors


def plan(packs, state):
    """Compares the file with the model.

    state = {"versions": {stage: version}, "items": {id: {"op": {...}, "parts": n}}}
    Returns {"status": "apply" | "same" | "refused", "errors", "notes", "create", "update", "remove", "gone", "versions"}.
    create and update are operations in the order to apply; remove is a list of ids.
    """
    items, versions, errors, notes, fresh = state["items"], state["versions"], [], [], []
    out = {"status": "apply", "errors": errors, "notes": notes, "create": [], "update": [], "remove": [], "gone": 0, "same": 0, "versions": {}}
    for p in packs:
        s, have = p["stage"], versions.get(p["stage"], NEVER_SENT)
        if have == p["next"]:
            out["same"] += 1
            lost = [o["id"] for o in p["set"] if items.get(o["id"], {"parts": 0})["parts"] < parts_of(o)]
            if lost:
                notes.append("%d elements of %s were deleted by hand in Revit" % (len(lost), s))
        elif have != p["base"]:
            errors.append("%s: the file follows version %s, the model has %s" % (
                s, p["base"], have if s in versions else "none"))
        else:
            fresh.append(p)
    if errors:
        out["status"] = "refused"
        return out
    if not fresh:
        out["status"] = "same"
        return out
    after = dict((k, x["op"]) for k, x in items.items())
    for p in fresh:
        out["versions"][p["stage"]] = p["next"]
        for x in p["remove"]:
            if x in items:
                out["remove"].append(x)
                del after[x]
            else:
                out["gone"] += 1
        for o in p["set"]:
            after[o["id"]] = o
            out["update" if o["id"] in items else "create"].append(o)
    known = set(versions) | set(out["versions"])
    for o in out["create"] + out["update"]:
        missing = [n for n in o.get("needs", []) if n not in known]
        if missing:
            errors.append("%s: apply %s first" % (o["id"], ", ".join(missing)))
        if o["op"] == "param" and o["target"] != "project" and o["target"] not in after:
            errors.append("%s: %s is not in the model" % (o["id"], o["target"]))
        if o["op"] == "hide" and not any(matches(o["target"], k) for k in after):
            notes.append("%s hides nothing yet" % o["id"])
    # Every area, old or new, must keep its levels.
    for k in sorted(after):
        o = after[k]
        if o["op"] in ON_FLOORS:  # a slab may lie on the roof, one above the last floor
            lost = [n for n in range(o["floors"][0], o["floors"][1] + 1) if level_id(n) not in after
                    and not (o["op"] == "slab" and "massing.ROOF" in after and (n == 1 or level_id(n - 1) in after))]
            if lost:
                errors.append("%s: floor %d has no level%s" % (
                    k, lost[0], "" if o["id"].split(".")[0] in out["versions"] else ". Send %s in the same file" % k.split(".")[0]))
    names = {}
    for k in sorted(after):
        if after[k]["op"] == "level":
            names.setdefault(after[k]["name"], []).append(k)
    errors.extend("Two levels are called %s" % n for n in sorted(names) if len(names[n]) > 1)
    numbers = {}
    for k in sorted(after):
        if after[k]["op"] == "sheet":
            numbers.setdefault(after[k]["number"], []).append(k)
    errors.extend("Two sheets are numbered %s" % n for n in sorted(numbers) if len(numbers[n]) > 1)
    touched = set(out["remove"]) | set(o["id"] for o in out["update"])
    for k in sorted(touched):
        if items[k]["op"]["op"] not in ("wall", "slab", "room") and items[k]["parts"] > parts_of(items[k]["op"]):
            errors.append("%s: copied by hand in Revit; delete the copy" % k)
    order = lambda o: KINDS.index(o["op"])  # sorted() keeps the file order within a kind
    out["create"].sort(key=order)
    out["update"].sort(key=order)
    out["remove"].sort(key=lambda k: -order(items[k]["op"]))
    if errors:
        out["status"] = "refused"
    return out


def summary(stage, result, dry_run=False):
    """One line, at most five errors."""
    def few(texts):
        short = [re.sub(r"\s+", " ", t)[:110] for t in texts[:MAX_ERRORS]]
        return "; ".join(short) + ("; and %d more" % (len(texts) - MAX_ERRORS) if len(texts) > MAX_ERRORS else "")
    notes = " Note: %s." % few(result["notes"]) if result.get("notes") else ""
    if result["errors"]:
        n = len(result["errors"])
        return "%s: nothing applied, %d error%s. %s" % (stage, n, "" if n == 1 else "s", few(result["errors"]))
    if result["status"] == "same":
        return "%s: already applied, nothing changed.%s" % (stage, notes)
    return "%s: %s%d created, %d updated, %d removed, 0 errors.%s" % (
        stage, "dry run, would be " if dry_run else "", len(result["create"]), len(result["update"]), len(result["remove"]), notes)


def find_file(name, folder=None):
    """A full path is used as given. A bare name is looked up in the folder (Downloads if not
    given), taking the newest copy, because browsers save the second one as "massing (1).json"."""
    if os.path.isabs(name):
        return name
    folder = folder or os.path.join(os.path.expanduser("~"), "Downloads")
    stem, ext = os.path.splitext(name)
    pattern = re.compile(re.escape(stem) + r"( ?\(\d+\))?" + re.escape(ext) + r"$")
    found = [p for p in glob.glob(os.path.join(folder, "*" + ext)) if pattern.match(os.path.basename(p))]
    return max(found, key=os.path.getmtime) if found else os.path.join(folder, name)


def read_sheets(text):
    """Returns (packs, use_existing, errors) from the short text of the page:

    ARYE SHEETS 1 use-existing
    concept 48x36 1y2p0ij k3j9x1
    + A-101 | PROPOSED 1ST FLOOR PLAN | plan | 64 | L01
    - A-100
    """
    packs, reuse, started = [], False, False
    for raw in text.splitlines():
        line = raw.strip()
        if line.startswith("ARYE SHEETS"):
            words = line.split()
            if words[2:3] != ["1"]:
                return [], False, ["This text is for another version of this tool"]
            started, reuse = True, "use-existing" in words
        elif not started or not line:
            continue
        elif line.startswith("- ") and packs:
            packs[-1]["remove"].append("%s.sheet.%s" % (packs[-1]["stage"], line[2:].strip()))
        elif line.startswith("+ ") and packs:
            part = [x.strip() for x in line[2:].split("|")] + ["", ""]
            if len(part) < 5:
                return [], False, ["Cannot read: %s" % line]
            op = {"op": "sheet", "id": "%s.sheet.%s" % (packs[-1]["stage"], part[0]), "number": part[0], "name": part[1], "size": packs[-1]["size"], "view": part[2]}
            if part[3]:
                op["scale"] = int(part[3]) if part[3].isdigit() else part[3]
            if part[4]:
                op["level"] = "massing." + part[4]
            packs[-1]["set"].append(op)
        else:
            head = line.split()
            if len(head) != 4 or not is_stage(head[0]) or not re.match(r"[0-9]+x[0-9]+$", head[1]):
                return [], False, ["Cannot read: %s" % line]
            packs.append({"schema": SCHEMA, "stage": head[0], "units": "ft", "size": head[1], "base": head[2], "next": head[3], "set": [], "remove": []})
    if not packs:
        return [], False, ["There are no ARYE SHEETS in this text"]
    packs, errors = read({"schema": SCHEMA, "stage": "all", "packs": packs}, "all")
    return packs, reuse, errors


def as_text(value):
    if isinstance(value, TEXT):
        return value
    return ("%.3f" % value).rstrip("0").rstrip(".")


# ---- Revit part: NOT YET RUN INSIDE REVIT ----

STORE = "7f0c2b1e-5a64-4c0b-9d53-2f6b8a1e4c90"  # never change: it identifies our data in every model
PARAMS = uuid.UUID("0b8f3c52-8f0e-4d0f-9a57-6f6d1c2e7a11")


class Model(object):
    """The open document, seen as elements with an id."""

    def __init__(self, doc, scheme=None):
        import System
        from Autodesk.Revit import DB
        from System.Collections.Generic import List
        self.DB, self.List, self.System, self.doc, self.scheme = DB, List, System, doc, scheme
        self.store = self._store()
        self.found = {}  # id -> [(part, element)]
        self.state = {"versions": {}, "items": {}}
        self.areas = []  # (id, Area, expected area), measured before the commit
        self.reuse = False  # True: a sheet of the office with the same number is updated instead of refused
        for el in DB.FilteredElementCollector(doc).WherePasses(DB.ExtensibleStorage.ExtensibleStorageFilter(self.store.GUID)):
            tag = self.tag(el)
            if tag and tag[0].startswith("version."):
                self.state["versions"][tag[0][8:]] = tag[1]
            if tag:
                self.found.setdefault(tag[0], []).append((tag[2], el))
        for key, parts in self.found.items():
            if not key.startswith(("version.", "view.")):
                self.state["items"][key] = {"op": json.loads(self.tag(parts[0][1])[1]), "parts": len(parts)}

    # Data kept on each element
    def _store(self):
        ES, guid, text = self.DB.ExtensibleStorage, self.System.Guid(STORE), self.System.String
        found = ES.Schema.Lookup(guid)
        if found:
            return found
        b = ES.SchemaBuilder(guid)
        b.SetSchemaName("AryeLotToRevit")
        b.SetReadAccessLevel(ES.AccessLevel.Public)
        b.SetWriteAccessLevel(ES.AccessLevel.Public)
        for field in ("Id", "Op", "Part"):
            b.AddSimpleField(field, text)
        return b.Finish()

    def tag(self, el):
        e = el.GetEntity(self.store)
        if e is None or not e.IsValid():
            return None
        return tuple(e.Get[self.System.String](f) for f in ("Id", "Op", "Part"))

    def mark(self, el, key, op, part=""):
        e = self.DB.ExtensibleStorage.Entity(self.store)
        for f, x in (("Id", key), ("Op", op if isinstance(op, TEXT) else json.dumps(op, sort_keys=True)), ("Part", part)):
            e.Set[self.System.String](f, x)
        el.SetEntity(e)
        if all(x.Id != el.Id for _, x in self.found.get(key, [])):
            self.found.setdefault(key, []).append((part, el))

    def elements(self, key):
        return [(p, e) for p, e in self.found.get(key, []) if e.IsValidObject]

    def record(self, key, op):
        """For what is not an element: versions, parameters and hidden groups."""
        have = self.elements(key)
        self.mark(have[0][1] if have else self.DB.ExtensibleStorage.DataStorage.Create(self.doc), key, op)

    def delete(self, elements):
        ids = self.List[self.DB.ElementId]()
        for el in elements:
            if el.IsValidObject:
                ids.Add(el.Id)
        if ids.Count:
            self.doc.Delete(ids)

    # Geometry
    def lines(self, pts, z, closed=True):
        DB = self.DB
        return [DB.Line.CreateBound(DB.XYZ(a[0], a[1], z), DB.XYZ(b[0], b[1], z)) for a, b in edges(pts, closed)]

    # One method per operation
    def do_level(self, op):
        DB, have = self.DB, self.elements(op["id"])
        for other in DB.FilteredElementCollector(self.doc).OfClass(DB.Level):
            if other.Name == op["name"] and not (have and other.Id == have[0][1].Id):
                raise ValueError("the model already has a level called %s; rename it" % op["name"])
        level = have[0][1] if have else DB.Level.Create(self.doc, float(op["z"]))
        # ProjectElevation counts from the internal origin, whatever the level type displays.
        gap = op["z"] - level.ProjectElevation
        if abs(gap) > 1e-6:
            level.Elevation = level.Elevation + gap
        if level.Name != op["name"]:
            level.Name = op["name"]
        self.mark(level, op["id"], op)

    def do_line(self, op):
        DB, doc = self.DB, self.doc
        self.delete(e for _, e in self.elements(op["id"]))
        plane = DB.SketchPlane.Create(doc, DB.Plane.CreateByNormalAndOrigin(DB.XYZ.BasisZ, DB.XYZ.Zero))
        group = doc.Settings.Categories.get_Item(DB.BuiltInCategory.OST_Lines)
        name = "ARYE " + op["style"]
        style = next((c for c in group.SubCategories if c.Name == name), None) or doc.Settings.Categories.NewSubcategory(group, name)
        for n, line in enumerate(self.lines(op.get("ring") or op["pts"], 0.0, "ring" in op)):
            curve = doc.Create.NewModelCurve(line, plane)
            curve.LineStyle = style.GetGraphicsStyle(DB.GraphicsStyleType.Projection)
            self.mark(curve, op["id"], op, str(n))

    def do_mass(self, op):
        DB, have = self.DB, self.elements(op["id"])
        loop = DB.CurveLoop()
        for line in self.lines(op["ring"], op["z0"]):
            loop.Append(line)
        loops, shape = self.List[DB.CurveLoop](), self.List[DB.GeometryObject]()
        loops.Add(loop)
        shape.Add(DB.GeometryCreationUtilities.CreateExtrusionGeometry(loops, DB.XYZ.BasisZ, op["z1"] - op["z0"]))
        el = have[0][1] if have else DB.DirectShape.CreateElement(self.doc, DB.ElementId(DB.BuiltInCategory.OST_Mass))
        el.SetShape(shape)
        el.Name = op["name"]
        self.mark(el, op["id"], op)

    def area_view(self, floor, level):
        """The area plan of a floor. Uses the one in the model, or makes it."""
        DB, doc = self.DB, self.doc
        schemes = list(DB.FilteredElementCollector(doc).OfClass(DB.AreaScheme))
        if self.scheme:
            schemes = [s for s in schemes if s.Name == self.scheme]
        else:
            schemes.sort(key=lambda s: bool(s.IsGrossBuildingArea))
        if not schemes:
            raise ValueError("the model has no area scheme%s" % (" called " + self.scheme if self.scheme else ""))
        for view in DB.FilteredElementCollector(doc).OfClass(DB.ViewPlan):
            if (not view.IsTemplate and view.ViewType == DB.ViewType.AreaPlan and view.GenLevel is not None
                    and view.GenLevel.Id == level.Id and view.AreaScheme.Id == schemes[0].Id):
                return view
        view = DB.ViewPlan.CreateAreaPlan(doc, schemes[0].Id, level.Id)
        self.mark(view, "view.F%02d" % floor, "view")
        return view

    def do_area(self, op):
        DB, doc, have = self.DB, self.doc, self.elements(op["id"])
        kept = dict((p, e) for p, e in have if ":" not in p)
        floors = ["F%02d" % n for n in range(op["floors"][0], op["floors"][1] + 1)]
        self.delete([e for p, e in have if ":" in p] + [e for p, e in kept.items() if p not in floors])
        x, y = inner_point(op["ring"])
        for part in floors:
            floor = int(part[1:])
            level = self.elements(level_id(floor))[0][1]
            view, z = self.area_view(floor, level), level.ProjectElevation
            plane = DB.SketchPlane.Create(doc, level.Id)
            # Neighbours each own their side of a shared wall, so removing one never opens the other.
            for n, line in enumerate(self.lines(op["ring"], z)):
                self.mark(doc.Create.NewAreaBoundaryLine(plane, line, view), op["id"], op, "%s:%d" % (part, n))
            area = kept.get(part)
            if area is None:
                area = doc.Create.NewArea(view, DB.UV(x, y))
            else:  # the same Area is kept, with its tags and what people typed in it
                area.Location.Move(DB.XYZ(x, y, z) - area.Location.Point)
            area.Name = op["name"]
            area.Number = "%s-%s" % (part[1:], op["name"])
            self.write(area, "Unit type", op["type"])
            self.mark(area, op["id"], op, part)
            self.areas.append((op["id"], area, signed_area(op["ring"])))

    def on_floor(self, n):
        """The level of a floor; above the last one, the roof."""
        return (self.elements(level_id(n)) or self.elements("massing.ROOF"))[0][1]

    def sort_parts(self, op, wanted):
        """Elements that stay, by part. The others are deleted, and copies a person made are let go."""
        kept, away = {}, []
        for p, e in self.elements(op["id"]):
            if p not in wanted:
                away.append(e)
            elif p in kept:
                e.DeleteEntity(self.store)
            else:
                kept[p] = e
        self.delete(away)
        self.found[op["id"]] = list(kept.items())
        return kept

    def wall_type(self, kind, width):
        DB, name = self.DB, "ARYE %.2f ft %s" % (width, kind)
        basic = [t for t in DB.FilteredElementCollector(self.doc).OfClass(DB.WallType) if t.Kind == DB.WallKind.Basic]
        for t in basic:
            if DB.Element.Name.__get__(t) == name:
                return t.Id
        if not basic:
            raise ValueError("the model has no basic wall type")
        new = basic[0].Duplicate(name)
        new.SetCompoundStructure(DB.CompoundStructure.CreateSingleLayerCompoundStructure(DB.MaterialFunctionAssignment.Structure, float(width), DB.ElementId.InvalidElementId))
        return new.Id

    def do_wall(self, op):
        DB, doc, want, old = self.DB, self.doc, {}, {}
        for n in range(op["floors"][0], op["floors"][1] + 1):
            for x in op["lines"]:
                want["F%02d:%s" % (n, ",".join("%.2f" % c for c in x))] = (n, x)
        have = self.elements(op["id"])
        if have:
            old = json.loads(self.tag(have[0][1])[1])
        kept, kind = self.sort_parts(op, want), self.wall_type(op["kind"], op["width"])
        for part in sorted(want):
            n, x = want[part]
            low, high = self.on_floor(n), self.on_floor(n + 1)
            wall = kept.get(part)
            if wall is None:
                z = low.ProjectElevation
                line = DB.Line.CreateBound(DB.XYZ(x[0], x[1], z), DB.XYZ(x[2], x[3], z))
                wall = DB.Wall.Create(doc, line, kind, low.Id, float(high.ProjectElevation - z), 0.0, False, False)
            elif old.get("width") != op["width"]:
                wall.ChangeTypeId(kind)
            wall.get_Parameter(DB.BuiltInParameter.WALL_HEIGHT_TYPE).Set(high.Id)  # follows the levels when they move
            if op["kind"] == "partition":  # the unit stays one room; its walls inside do not divide it
                wall.get_Parameter(DB.BuiltInParameter.WALL_ATTR_ROOM_BOUNDING).Set(0)
            self.mark(wall, op["id"], op, part)

    def do_slab(self, op):
        DB, doc, have = self.DB, self.doc, self.elements(op["id"])
        old = json.loads(self.tag(have[0][1])[1]) if have else {}
        same = old.get("ring") == op["ring"] and old.get("holes") == op["holes"]
        parts = dict(("F%02d" % n, n) for n in range(op["floors"][0], op["floors"][1] + 1))
        kept = self.sort_parts(op, parts if same else {})
        for part in sorted(parts):
            level, slab = self.on_floor(parts[part]), kept.get(part)
            if slab is None or slab.LevelId != level.Id:
                self.delete([slab] if slab else [])
                loops = self.List[DB.CurveLoop]()
                for pts in [op["ring"]] + op["holes"]:
                    loop = DB.CurveLoop()
                    for line in self.lines(pts, level.ProjectElevation):
                        loop.Append(line)
                    loops.Add(loop)
                kinds = [t for t in DB.FilteredElementCollector(doc).OfClass(DB.FloorType) if not t.IsFoundationSlab]
                if not kinds:
                    raise ValueError("the model has no floor type")
                slab = DB.Floor.Create(doc, loops, kinds[0].Id, level.Id)
            self.mark(slab, op["id"], op, part)

    def do_room(self, op):
        DB, doc, want = self.DB, self.doc, {}
        for n in range(op["floors"][0], op["floors"][1] + 1):
            for k, x in enumerate(op["points"]):
                want["F%02d:%s" % (n, x[3] or "%s %d" % (x[2], k))] = (n, k, x)
        have = self.elements(op["id"])
        old = dict((x[3], x[2]) for x in json.loads(self.tag(have[0][1])[1]).get("points", [])) if have else {}
        kept = self.sort_parts(op, want)
        for part in sorted(want):
            n, k, x = want[part]
            level, room = self.on_floor(n), kept.get(part)
            if room is None or room.Location is None:  # a room without a place was taken out by hand
                self.delete([room] if room else [])
                room = doc.Create.NewRoom(level, DB.UV(x[0], x[1]))
                room.Name = x[2]
                room.Number = "%02d-%s" % (n, x[3] or "S%02d" % (k + 1))
            else:
                room.Location.Move(DB.XYZ(x[0], x[1], room.Location.Point.Z) - room.Location.Point)
                if x[3] and old.get(x[3], x[2]) != x[2]:  # only a name this tool changed; one typed by hand stays
                    room.Name = x[2]
            self.mark(room, op["id"], op, part)

    def sheets_of_others(self, ops):
        """Sheets of the model, not made by this tool, that have a number of these operations."""
        numbers = dict((o["number"], o["id"]) for o in ops if o["op"] == "sheet")
        out = {}
        for s in self.DB.FilteredElementCollector(self.doc).OfClass(self.DB.ViewSheet):
            if s.SheetNumber in numbers and all(e.Id != s.Id for _, e in self.elements(numbers[s.SheetNumber])):
                out[s.SheetNumber] = s
        return out

    def do_sheet(self, op):
        DB, doc, have = self.DB, self.doc, self.elements(op["id"])
        other = self.sheets_of_others([op]).get(op["number"])
        if other and (have or not self.reuse or self.tag(other)):
            raise ValueError("the model already has a sheet %s; rename it or leave this one out" % op["number"])
        part = have[0][0] if have else "existing" if other else ""  # an existing sheet keeps its views, and is never deleted
        sheet = have[0][1] if have else other or DB.ViewSheet.Create(doc, self.title_block(op["size"]))
        if sheet.SheetNumber != op["number"]:
            sheet.SheetNumber = op["number"]
        name = self.clean(op["name"])
        if sheet.Name != name:
            sheet.Name = name
        old = json.loads(self.tag(sheet)[1]) if have else {}
        if have and any(old.get(k) != op.get(k) for k in ("view", "level")):
            self.delete(e for _, e in self.elements("view." + op["id"]))
        for _, view in self.elements("view." + op["id"]):  # the view stays, with what people drew on it
            view.Name = self.view_name(op)
            if op.get("scale"):
                view.Scale = op["scale"]
        if have and part != "existing" and old.get("size") != op["size"]:
            block = self.title_block(op["size"])
            for e in list(DB.FilteredElementCollector(doc, sheet.Id).OfCategory(DB.BuiltInCategory.OST_TitleBlocks).WhereElementIsNotElementType()):
                if block != DB.ElementId.InvalidElementId:
                    e.ChangeTypeId(block)
        self.mark(sheet, op["id"], op, part)

    def view_name(self, op):
        return "ARYE %s %s" % (op["number"], self.clean(op["name"]))

    def clean(self, name):
        return re.sub(r"[\\:{}\[\]|;<>?`~]", " ", name).strip()  # Revit refuses these in names

    def title_block(self, size):
        DB, plain = self.DB, lambda t: re.sub(r"[^0-9a-z]", "", t.lower())
        a, b = size.split("x")
        for block in DB.FilteredElementCollector(self.doc).OfCategory(DB.BuiltInCategory.OST_TitleBlocks).WhereElementIsElementType():
            name = plain(block.FamilyName + " " + DB.Element.Name.__get__(block))
            if a + "x" + b in name or b + "x" + a in name:
                return block.Id
        return DB.ElementId.InvalidElementId  # a sheet without title block; a person loads the family

    def place_views(self):
        """Puts a view on each sheet that has none yet. Returns the plans that wait for their level."""
        DB, doc, waiting = self.DB, self.doc, []
        for key in [k for k in self.found if ".sheet." in k and not k.startswith("view.")]:
            have = self.elements(key)
            if not have or self.elements("view." + key):
                continue
            sheet, op = have[0][1], json.loads(self.tag(have[0][1])[1])
            if have[0][0] == "existing" and sheet.GetAllPlacedViews().Count:
                continue
            if op["view"] in ("plan", "site"):
                level = self.elements(op["level"]) if op.get("level") else []
                if not level:
                    if op.get("level"):  # a cellar has no level yet: a person places that plan
                        waiting.append(op["number"])
                    continue
                view = DB.ViewPlan.Create(doc, self.view_type("FloorPlan"), level[0][1].Id)
            elif op["view"] == "3d":
                view = DB.View3D.CreateIsometric(doc, self.view_type("ThreeDimensional"))
            else:
                view = DB.ViewDrafting.Create(doc, self.view_type("Drafting"))
            view.Name = self.view_name(op)
            if op.get("scale"):
                view.Scale = op["scale"]
            self.mark(view, "view." + key, "view")
            o = sheet.Outline
            DB.Viewport.Create(doc, sheet.Id, view.Id, DB.XYZ((o.Min.U + o.Max.U) / 2.0, (o.Min.V + o.Max.V) / 2.0, 0))
        return sorted(waiting)

    def view_type(self, family):
        DB = self.DB
        for t in DB.FilteredElementCollector(self.doc).OfClass(DB.ViewFamilyType):
            if t.ViewFamily == getattr(DB.ViewFamily, family):
                return t.Id
        raise ValueError("the model has no %s view type" % family)

    def write(self, el, name, value):
        DB, p = self.DB, el.LookupParameter(name)
        if p is None:
            self.add_parameter(name)
            p = el.LookupParameter(name)
        if p is None:
            raise ValueError("parameter %s exists but not for this kind of element" % name)
        if p.IsReadOnly:
            raise ValueError("parameter %s cannot be edited" % name)
        if p.StorageType == DB.StorageType.String:
            p.Set(as_text(value))
        elif p.StorageType == DB.StorageType.Double and number(value):
            p.Set(float(value))  # feet and square feet are Revit's own units
        elif p.StorageType == DB.StorageType.Integer and number(value) and value == int(value):
            p.Set(int(value))
        else:
            raise ValueError("parameter %s has another type" % name)

    def add_parameter(self, name):
        DB, doc, app = self.DB, self.doc, self.doc.Application
        it = doc.ParameterBindings.ForwardIterator()
        while it.MoveNext():
            if it.Key.Name == name:
                return
        before, path = app.SharedParametersFilename, os.path.join(self.System.IO.Path.GetTempPath(), "arye-%s.txt" % uuid.uuid4())
        io.open(path, "w").close()
        try:
            app.SharedParametersFilename = path
            options = DB.ExternalDefinitionCreationOptions(name, DB.SpecTypeId.String.Text)
            options.GUID = self.System.Guid(str(uuid.uuid5(PARAMS, str(name))))  # same id in every project
            definition = app.OpenSharedParameterFile().Groups.Create("ARYE").Definitions.Create(options)
            cats, B = app.Create.NewCategorySet(), DB.BuiltInCategory
            for c in (B.OST_ProjectInformation, B.OST_Mass, B.OST_Areas, B.OST_Levels):
                cats.Insert(doc.Settings.Categories.get_Item(c))
            doc.ParameterBindings.Insert(definition, app.Create.NewInstanceBinding(cats), DB.GroupTypeId.IdentityData)
        finally:
            app.SharedParametersFilename = before
            os.remove(path)
        doc.Regenerate()

    def owners(self, op):
        return [self.doc.ProjectInformation] if op["target"] == "project" else [e for p, e in self.elements(op["target"]) if ":" not in p]

    def do_param(self, op):
        for el in self.owners(op):
            self.write(el, op["name"], op["value"])
        self.record(op["id"], op)

    def do_hide(self, op):
        self.record(op["id"], op)  # hidden at the end, in hide_all

    def hide_all(self, shown):
        """Hides every superseded element in every view; brings back `shown`."""
        ops = [json.loads(self.tag(self.elements(k)[0][1])[1]) for k in self.found if self.elements(k) and not k.startswith(("version.", "view."))]
        targets = [o["target"] for o in ops if o["op"] == "hide"]
        pick = lambda tests: [e for k in self.found for _, e in self.elements(k) if any(matches(t, k) for t in tests)]
        away = pick(targets)
        ids = set(e.Id.Value for e in away)
        back = [e for e in pick(shown) if e.Id.Value not in ids]
        if not away and not back:
            return
        for view in self.DB.FilteredElementCollector(self.doc).OfClass(self.DB.View):
            if view.IsTemplate or not view.AreGraphicsOverridesAllowed():
                continue
            for group, hide in ((away, True), (back, False)):
                some = self.List[self.DB.ElementId]()
                for e in group:
                    if e.CanBeHidden(view) and e.IsHidden(view) != hide:
                        some.Add(e.Id)
                if some.Count:
                    (view.HideElements if hide else view.UnhideElements)(some)

    def remove(self, key):
        DB, op, have = self.DB, self.state["items"][key]["op"], self.elements(key)
        if op["op"] == "level":
            for _, level in have:
                self.guard(level)
        if op["op"] == "param":
            for el in self.owners(op):  # cleared only if nobody typed over it
                p = el.LookupParameter(op["name"])
                if p and not p.IsReadOnly and p.StorageType == DB.StorageType.String and p.AsString() == as_text(op["value"]):
                    p.Set("")
        if op["op"] == "sheet":
            self.delete(e for _, e in self.elements("view." + key))
            if have and have[0][0] == "existing":  # it was here before: let it go, do not delete it
                have[0][1].DeleteEntity(self.store)
                del self.found[key]
                return
        self.delete(e for _, e in have)

    def guard(self, level):
        """Revit deletes what stands on a level together with it. Stop if any of that is not ours."""
        DB, foreign = self.DB, 0
        for i in level.GetDependentElements(None):
            el = self.doc.GetElement(i)
            if el is None or el.Id == level.Id or self.tag(el):
                continue
            drawn = isinstance(el, (DB.View, DB.TextNote, DB.Dimension, DB.CurveElement, DB.FilledRegion))
            if drawn or (el.LevelId is not None and el.LevelId == level.Id):
                foreign += 1
        if foreign:
            raise ValueError("%s holds %d elements not made by this tool; move them first" % (level.Name, foreign))

    def measure(self):
        """Compares each new area as Revit measures it with its outline."""
        self.doc.Regenerate()
        return ["%s: Revit measures %.0f sf, the outline has %.0f" % (key, el.Area, want)
                for key, el, want in self.areas if abs(el.Area - want) > max(1.0, want * 0.005)]


def _failures(DB, errors):
    """Keeps Revit from opening dialogs: warnings are accepted, errors cancel the run."""
    class Quiet(DB.IFailuresPreprocessor):
        __namespace__ = "ArYe"

        def PreprocessFailures(self, access):
            stop, solved = False, False
            for m in list(access.GetFailureMessages()):
                if m.GetSeverity() == DB.FailureSeverity.Warning:
                    access.DeleteWarning(m)
                elif m.HasResolutionOfType(DB.FailureResolutionType.DetachElements):  # two walls that cannot join stay apart
                    m.SetCurrentResolutionType(DB.FailureResolutionType.DetachElements)
                    access.ResolveFailure(m)
                    solved = True
                else:
                    stop = True
                    errors.append("Revit: " + m.GetDescriptionText())
            if stop:
                return DB.FailureProcessingResult.ProceedWithRollBack
            return DB.FailureProcessingResult.ProceedWithCommit if solved else DB.FailureProcessingResult.Continue
    return Quiet()


def _apply(model, result, title):
    DB, doc, errors = model.DB, model.doc, result["errors"]
    t = DB.Transaction(doc, title)
    t.Start()
    try:
        options = t.GetFailureHandlingOptions()
        options.SetFailuresPreprocessor(_failures(DB, errors))
        options.SetForcedModalHandling(False)
        t.SetFailureHandlingOptions(options)
        shown = [model.state["items"][k]["op"]["target"] for k in result["remove"] if model.state["items"][k]["op"]["op"] == "hide"]
        shown += [model.state["items"][o["id"]]["op"]["target"] for o in result["update"] if o["op"] == "hide"]
        steps = [(k, lambda k=k: model.remove(k)) for k in result["remove"]]
        for o in sorted(result["update"] + result["create"], key=lambda o: KINDS.index(o["op"])):
            steps.append((o["id"], lambda o=o: getattr(model, "do_" + o["op"])(o)))
        for key, step in steps:  # goes on after an error, to report them together
            try:
                step()
            except Exception as e:
                errors.append("%s: %s" % (key, e))
        if not errors:
            errors.extend(model.measure())
        if not errors:
            waiting = model.place_views()
            if waiting:
                result["notes"].append("the plan view of %s waits for its level; send Massing" % ", ".join(waiting))
            model.hide_all(shown)
            for stage, version in result["versions"].items():
                model.record("version." + stage, version)
            if t.Commit() != DB.TransactionStatus.Committed and not errors:
                errors.append("Revit did not accept the changes")
    except Exception as e:
        errors.append(str(e))
    finally:
        if t.HasStarted() and not t.HasEnded():
            t.RollBack()


def apply_stage(file, stage, dry_run=False, folder=None, scheme=None, doc=None):
    """Applies the file and returns one line. dry_run only compares; it writes nothing."""
    result = {"status": "refused", "errors": [], "notes": []}
    try:
        with io.open(find_file(file, folder), encoding="utf-8") as f:
            packs, result["errors"] = read(json.load(f), stage)
        if not result["errors"]:
            result = _run(packs, stage, dry_run, scheme, doc)
    except Exception as e:
        result["errors"] = result["errors"] or ["%s: %s" % (type(e).__name__, e)]
    return summary(stage, result, dry_run)


def apply_sheets(text, dry_run=False, doc=None):
    """Creates or updates sheets from the short text of the page and returns one line."""
    result = {"status": "refused", "errors": [], "notes": []}
    try:
        packs, reuse, result["errors"] = read_sheets(text)
        if not result["errors"]:
            result = _run(packs, "sheets", dry_run, None, doc, reuse)
    except Exception as e:
        result["errors"] = result["errors"] or ["%s: %s" % (type(e).__name__, e)]
    return summary("sheets", result, dry_run)


def report(doc=None, scheme=None):
    """Measures what this tool made in the open model. Changes nothing. The page reads this text and compares it:

    ARYE REPORT 1
    versions lot:1x2 massing:9ab
    levels 12 of 12
    """
    if doc is None:
        from pyrevit import revit
        doc = revit.doc
    model = Model(doc, scheme)
    items, versions = model.state["items"], model.state["versions"]
    if not versions:
        return "ARYE REPORT 1\nversions none"
    count, lost, sf, want_sf = {}, [], 0.0, 0.0
    for key in sorted(items):
        op, have = items[key]["op"], model.elements(key)
        kind = op["op"]
        total, good = 1, len(have)
        if kind == "level":  # right name and right height
            good = len([1 for _, e in have if e.Name == op["name"] and abs(e.ProjectElevation - op["z"]) < 0.01])
        elif kind == "area":
            total, each = op["floors"][1] - op["floors"][0] + 1, abs(signed_area(op["ring"]))
            areas = [e.Area for p, e in have if ":" not in p]  # the parts with ":" are its boundary lines
            good = len([a for a in areas if abs(a - each) <= max(1.0, each * 0.01)])
            sf, want_sf = sf + sum(areas), want_sf + each * total
        elif kind in ON_FLOORS:
            total, good = parts_of(op), len([1 for _, e in have if kind != "room" or e.Area > 0])
        elif kind not in ("mass", "sheet"):
            continue
        n = count.setdefault(kind, [0, 0])
        n[0], n[1] = n[0] + min(good, total), n[1] + total
        if good < total:
            lost.append(key)
    # A level or a volume deleted by hand leaves no trace on itself, so the page compares the totals with its own.
    lines = ["ARYE REPORT 1", "versions " + " ".join("%s:%s" % (k, versions[k]) for k in sorted(versions))]
    for kind, name in (("level", "levels"), ("mass", "volumes"), ("area", "areas"), ("slab", "slabs"), ("wall", "walls"), ("room", "rooms"), ("sheet", "sheets")):
        if kind in count:
            lines.append("%s %d of %d" % (name, count[kind][0], count[kind][1]))
    if want_sf:
        lines.append("sf %.0f of %.0f" % (sf, want_sf))
    roof = model.elements("massing.ROOF")
    if roof:
        lines.append("roof %.2f" % roof[0][1].ProjectElevation)
    units = doc.ProjectInformation.LookupParameter("Dwelling units")
    if units is not None and units.AsString():
        lines.append("units %s" % units.AsString())
    if lost:
        lines.append("check %s%s" % (" ".join(lost[:MAX_ERRORS]), " and %d more" % (len(lost) - MAX_ERRORS) if len(lost) > MAX_ERRORS else ""))
    return "\n".join(lines)


def _run(packs, title, dry_run, scheme, doc, reuse=False):
    if doc is None:
        from pyrevit import revit
        doc = revit.doc
    model = Model(doc, scheme)
    model.reuse = reuse
    result = plan(packs, model.state)
    if result["status"] != "apply":
        return result
    others = sorted(model.sheets_of_others(result["create"] + result["update"]))  # known before anyone says yes
    leaving = set(model.state["items"][k]["op"].get("number") for k in result["remove"])
    others = [n for n in others if n not in leaving]
    if others and not reuse:
        result["errors"].append("the model already has a sheet %s; rename it, leave it out, or copy the text again with Use sheets already in Revit" % ", ".join(others))
        result["status"] = "refused"
    elif others:
        result["notes"].append("takes over the existing %s: new title, its views stay" % ", ".join(others))
    if result["status"] == "apply" and not dry_run:
        _apply(model, result, "Lot to Revit: " + title)
    return result

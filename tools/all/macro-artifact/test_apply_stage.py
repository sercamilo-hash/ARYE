"""Usage: python3 test_apply_stage.py

The first group tests the pure part. The second runs the Revit part against a small imitation
of the Revit API: it finds mistakes in our own logic, and says nothing about the real Revit.
"""
import copy
import json
import os
import sys
import tempfile
import types
import unittest

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import apply_stage as A  # noqa: E402

BOX = [[0, 0], [20, 0], [20, 30], [0, 30]]


def level(n, z):
    return {"op": "level", "id": "massing.L%02d" % n, "name": "Floor %02d" % n, "z": z}


def area(name, a=1, b=2, ring=BOX):
    return {"op": "area", "id": "blocking.A." + name, "floors": [a, b], "ring": ring, "name": name, "type": "br1", "needs": ["massing"]}


def mass(id, z1=20.0):
    return {"op": "mass", "id": id, "name": "Volume", "ring": BOX, "z0": 0, "z1": z1}


def pack(stage, ops, base=A.NEVER_SENT, next="v1", remove=()):
    return {"schema": A.SCHEMA, "stage": stage, "units": "ft", "base": base, "next": next, "set": list(ops), "remove": list(remove)}


def everything(*packs):
    return {"schema": A.SCHEMA, "stage": "all", "packs": list(packs)}


LEVELS = [level(1, 0), level(2, 13), {"op": "level", "id": "massing.ROOF", "name": "Roof", "z": 23}]
EMPTY = {"versions": {}, "items": {}}


def after(state, packs):
    """The state the model would have once the packs are applied."""
    s = copy.deepcopy(state)
    for p in packs:
        s["versions"][p["stage"]] = p["next"]
        for k in p["remove"]:
            s["items"].pop(k, None)
        for o in p["set"]:
            s["items"][o["id"]] = {"op": o, "parts": A.parts_of(o)}
    return s


class Pure(unittest.TestCase):
    def test_hash_is_the_one_of_the_page(self):
        self.assertEqual(A.NEVER_SENT, "w7k42t")  # Engine.hash({}) in the page
        self.assertEqual(A.version_of('[["a","b"]]'), "q0fzug")  # Engine.hash({a: "b"})

    def test_good_file(self):
        self.assertEqual(A.read(pack("massing", LEVELS), "massing")[1], [])

    def test_wrong_file_is_refused(self):
        p = pack("massing", LEVELS)
        self.assertTrue(A.read(p, "blocking")[1])
        self.assertTrue(A.read({"schema": "other"}, "massing")[1])
        self.assertTrue(A.read([], "massing")[1])
        for key, value in (("units", "m"), ("base", ""), ("next", None), ("set", None), ("remove", ["blocking.x"])):
            self.assertTrue(A.read(dict(p, **{key: value}), "massing")[1], key)

    def test_faulty_operations(self):
        good = area("1")
        self.assertIsNone(A.check_op(good, "blocking"))
        for change in ({"op": "wall"}, {"id": "massing.x"}, {"ring": BOX[::-1]}, {"ring": BOX + [[0, 0]]}, {"ring": [[0, 0], [1, 1]]},
                       {"ring": [[0, 0], [float("nan"), 0], [1, 1]]}, {"floors": [3, 2]}, {"floors": 3}, {"name": ""}, {"type": None}, {"needs": ["Roof 1"]}):
            self.assertTrue(A.check_op(dict(good, **change), "blocking"), change)
        self.assertTrue(A.check_op(mass("massing.v", 0), "massing"))
        self.assertTrue(A.check_op({"op": "line", "id": "lot.b", "style": "wavy", "ring": BOX}, "lot"))
        self.assertTrue(A.check_op({"op": "line", "id": "lot.b", "style": "property"}, "lot"))

    def test_repeated_id(self):
        self.assertIn("repeated id", A.read(pack("massing", [LEVELS[0], LEVELS[0]]), "massing")[1][0])

    def test_levels_come_before_areas_in_any_file_order(self):
        r = A.plan([pack("blocking", [area("1")]), pack("massing", LEVELS)], EMPTY)
        self.assertEqual((r["status"], [o["op"] for o in r["create"]]), ("apply", ["level"] * 3 + ["area"]))

    def test_areas_without_levels_are_refused(self):
        r = A.plan([pack("blocking", [area("1")])], EMPTY)
        self.assertEqual(r["status"], "refused")
        self.assertIn("apply massing first", r["errors"][0])

    def test_twice_is_already_applied(self):
        p = [pack("massing", LEVELS)]
        r = A.plan(p, after(EMPTY, p))
        self.assertEqual(A.summary("massing", r), "massing: already applied, nothing changed.")

    def test_elements_deleted_by_hand_are_reported(self):
        p = [pack("massing", LEVELS)]
        s = after(EMPTY, p)
        del s["items"]["massing.ROOF"]
        self.assertIn("1 elements of massing were deleted by hand", A.summary("massing", A.plan(p, s)))

    def test_other_version_is_refused(self):
        r = A.plan([pack("massing", LEVELS, base="zzz")], EMPTY)
        self.assertEqual(r["status"], "refused")
        self.assertIn("follows version zzz, the model has none", A.summary("massing", r))

    def test_update_create_remove(self):
        s = after(EMPTY, [pack("massing", LEVELS + [mass("massing.volume.A")])])
        r = A.plan([pack("massing", [level(2, 14), mass("massing.volume.B")], "v1", "v2", ["massing.volume.A", "massing.old"])], s)
        self.assertEqual(([o["id"] for o in r["create"]], [o["id"] for o in r["update"]], r["remove"], r["gone"]),
                         (["massing.volume.B"], ["massing.L02"], ["massing.volume.A"], 1))
        self.assertEqual(A.summary("massing", r), "massing: 1 created, 1 updated, 1 removed, 0 errors.")

    def test_level_in_use_is_not_removed_alone(self):
        s = after(EMPTY, [pack("massing", LEVELS), pack("blocking", [area("1")])])
        gone = pack("massing", [], "v1", "v2", ["massing.L02"])
        self.assertIn("Send blocking in the same file", A.plan([gone], s)["errors"][0])
        self.assertEqual(A.plan([gone, pack("blocking", [area("1", 1, 1)], "v1", "v2")], s)["status"], "apply")

    def test_copied_element_stops_the_run(self):
        s = after(EMPTY, [pack("massing", [mass("massing.volume.A")])])
        s["items"]["massing.volume.A"]["parts"] = 2
        self.assertIn("copied by hand", A.plan([pack("massing", [mass("massing.volume.A", 30)], "v1", "v2")], s)["errors"][0])

    def test_summary_is_short(self):
        line = A.summary("blocking", {"errors": ["x" * 500] * 40, "status": "refused"})
        self.assertLess(len(line), 700)
        self.assertNotIn("\n", line)
        self.assertIn("and 35 more", line)

    def test_inner_point_of_l_and_u_shapes(self):
        l_shape = [[0, 0], [100, 0], [100, 10], [10, 10], [10, 100], [0, 100]]
        x, y = A.inner_point(l_shape)
        self.assertTrue((0 < x < 100 and 0 < y < 10) or (0 < x < 10 and 0 < y < 100))
        self.assertEqual(A.inner_point(BOX), (10, 15))
        u_shape = [[0, 0], [90, 0], [90, 50], [60, 50], [60, 20], [30, 20], [30, 50], [0, 50]]
        x, y = A.inner_point(u_shape)
        self.assertTrue(0 < x < 90 and 0 < y < 50 and not (30 < x < 60 and y > 20))

    def test_newest_copy_of_a_download(self):
        with tempfile.TemporaryDirectory() as d:
            for k, n in enumerate(("massing.json", "massing (1).json", "massing-old.json")):
                open(os.path.join(d, n), "w").close()
                os.utime(os.path.join(d, n), (k, k))
            self.assertEqual(os.path.basename(A.find_file("massing.json", d)), "massing (1).json")


# ---- Imitation of the Revit API ----

class Bag(object):
    def __init__(self, **k):
        self.__dict__.update(k)


class Generic(object):
    """entity.Get[String](field), List[T]()"""
    def __init__(self, f):
        self.f = f

    def __getitem__(self, _):
        return self.f


class Items(list):
    Count = property(len)
    Add = list.append


class Vec(object):
    def __init__(self, x=0.0, y=0.0, z=0.0):
        self.x, self.y, self.z = self.X, self.Y, self.Z = x, y, z

    def __sub__(self, o):
        return Vec(self.x - o.x, self.y - o.y, self.z - o.z)


Vec.BasisZ, Vec.Zero = Vec(0, 0, 1), Vec()


class Id(object):
    def __init__(self, v):
        self.Value = v

    def __eq__(self, o):
        return isinstance(o, Id) and o.Value == self.Value

    def __hash__(self):
        return hash(self.Value)


NEVER = A.NEVER_SENT


class Entity(object):
    def __init__(self, schema=None):
        self.data = {}
        self.Get, self.Set = Generic(self.data.get), Generic(self.data.__setitem__)

    def IsValid(self):
        return bool(self.data)


class Element(object):
    Name, LevelId = "", None

    def __init__(self, doc):
        doc.last += 1
        self.doc, self.Id, self.entity, self.params, self.hidden = doc, Id(doc.last), Entity(), {}, False
        doc.all.append(self)

    IsValidObject = property(lambda s: s in s.doc.all)

    def GetEntity(self, _):
        return self.entity

    def DeleteEntity(self, _):
        self.entity = Entity()

    def SetEntity(self, e):
        assert self.doc.open, "changed outside a transaction"
        self.entity = e

    def LookupParameter(self, n):
        return self.params.setdefault(n, Parameter()) if n in self.doc.bound else None

    def GetDependentElements(self, _):
        return [e.Id for e in self.doc.all if e.LevelId == self.Id]

    def CanBeHidden(self, _):
        return True

    def IsHidden(self, _):
        return self.hidden


class Parameter(object):
    IsReadOnly, StorageType, value = False, "String", None

    def Set(self, v):
        self.value = v

    def AsString(self):
        return self.value


class Level(Element):
    Elevation = 0.0
    ProjectElevation = property(lambda s: s.Elevation)


class Area(Element):
    pass


class View(Element):
    IsTemplate, ViewType, GenLevel = False, "Plan", None

    def AreGraphicsOverridesAllowed(self):
        return True

    def HideElements(self, ids):
        for e in self.doc.all:
            e.hidden = e.hidden or e.Id in ids

    def UnhideElements(self, ids):
        for e in self.doc.all:
            e.hidden = e.hidden and e.Id not in ids


class ViewPlan(View):
    pass


class ViewSheet(View):
    SheetNumber, ViewType = "", "DrawingSheet"

    def GetAllPlacedViews(self):
        return Bag(Count=len([e for e in self.doc.all if isinstance(e, Viewport) and e.sheet is self]))

    Outline = property(lambda s: Bag(Min=Bag(U=0.0, V=0.0), Max=Bag(U=1.4, V=0.9)))


class ViewDrafting(View):
    ViewType = "Drafting"


class View3D(View):
    ViewType = "3D"


class Viewport(Element):
    pass


class ViewFamilyType(Element):
    ViewFamily = None


class DirectShape(Element):
    def SetShape(self, s):
        self.shape = s


class DataStorage(Element):
    pass


class Kind(Element):
    """A wall type or a floor type."""
    Kind, IsFoundationSlab = "Basic", False

    def Duplicate(self, name):
        e = type(self)(self.doc)
        e.Name = name
        return e

    def SetCompoundStructure(self, s):
        self.width = s


class WallType(Kind):
    pass


class FloorType(Kind):
    pass


class Wall(Element):
    bounding = 1

    def get_Parameter(self, k):
        return Bag(Set=lambda v: setattr(self, "bounding" if "BOUNDING" in str(k) else "top", v))

    def ChangeTypeId(self, k):
        self.kind = k


class Floor(Element):
    pass


class Room(Element):
    Area = 100.0


class AreaScheme(Element):
    IsGrossBuildingArea = False


class CurveElement(Element):
    pass


class Doc(object):
    """Deleting a level deletes what stands on it, as Revit does. RollBack restores."""

    def __init__(self):
        self.all, self.last, self.open, self.bound, self.shape_ring = [], 0, False, {}, None
        self.ProjectInformation = Element(self)
        self.view = View(self)
        for f in ("FloorPlan", "ThreeDimensional", "Drafting"):
            ViewFamilyType(self).ViewFamily = f
        WallType(self).Name = "Generic"
        FloorType(self).Name = "Generic"
        scheme = AreaScheme(self)
        scheme.Name = "Rentable"
        self.ParameterBindings = Bag(ForwardIterator=lambda: Bag(MoveNext=lambda: False), Insert=lambda d, *_: self.bound.__setitem__(d, 1))
        lines = Bag(SubCategories=[])

        def sub(group, name):
            c = Bag(Name=name, GetGraphicsStyle=lambda _: name)
            group.SubCategories.append(c)
            return c
        self.Settings = Bag(Categories=Bag(get_Item=lambda _: lines, NewSubcategory=sub))
        self.Application = Bag(SharedParametersFilename="office.txt", Create=Bag(NewCategorySet=lambda: Bag(Insert=lambda c: 0), NewInstanceBinding=lambda c: c),
                               OpenSharedParameterFile=lambda: Bag(Groups=Bag(Create=lambda g: Bag(Definitions=Bag(Create=lambda o: o.name)))))

        def curve(*a):
            return CurveElement(self)

        def boundary(plane, line, view):
            e = CurveElement(self)
            e.LevelId, e.line = view.GenLevel.Id, line
            return e

        def new_area(view, uv):
            e = Area(self)
            e.LevelId, e.at = view.GenLevel.Id, uv
            e.Location = Bag(Point=Vec(), Move=lambda v: None)
            return e
        def new_room(level, uv):
            e = Room(self)
            e.LevelId, e.at = level.Id, uv
            e.Location = Bag(Point=Vec(uv[0], uv[1]), Move=lambda v: None)
            return e
        self.Create = Bag(NewModelCurve=curve, NewAreaBoundaryLine=boundary, NewArea=new_area, NewRoom=new_room)

    def GetElement(self, i):
        return next((e for e in self.all if e.Id == i), None)

    def Delete(self, ids):
        assert self.open
        self.all = [e for e in self.all if e.Id not in ids and e.LevelId not in ids]

    def Regenerate(self):
        for a in self.all:
            if isinstance(a, Area):  # measured from the boundary lines with the same id
                mine = [e.line for e in self.all if isinstance(e, CurveElement) and e.LevelId == a.LevelId and e.entity.data.get("Id") == a.entity.data.get("Id")]
                a.Area = sum(p.x * q.y - q.x * p.y for p, q in mine) / 2 * self.shrink if mine else 0

    shrink = 1
    ours = lambda self, kind: [e for e in self.all if isinstance(e, kind) and e.entity.IsValid()]


def fake_api():
    class Collector(object):
        def __init__(self, doc, view=None):
            self.items = list(doc.all)

        def WherePasses(self, _):
            return [e for e in self.items if e.entity.IsValid()]

        def OfCategory(self, _):
            return Bag(WhereElementIsElementType=lambda: [], WhereElementIsNotElementType=lambda: [])

        def OfClass(self, k):
            return [e for e in self.items if isinstance(e, k)]

    class Transaction(object):
        def __init__(self, doc, name):
            self.doc, self.ended = doc, False

        def Start(self):
            self.doc.open, self.before = True, [(e, copy.copy(e.__dict__)) for e in self.doc.all]

        def Commit(self):
            self.doc.open, self.ended = False, True
            return "Committed"

        def RollBack(self):
            self.doc.all = [e for e, _ in self.before]
            for e, d in self.before:
                e.__dict__.clear()
                e.__dict__.update(d)
            self.doc.open, self.ended = False, True

        HasStarted = lambda self: True
        HasEnded = lambda self: self.ended
        GetFailureHandlingOptions = lambda self: Bag(SetFailuresPreprocessor=lambda p: 0, SetForcedModalHandling=lambda b: 0)
        SetFailureHandlingOptions = lambda self, o: None

    def new_level(doc, z):
        e = Level(doc)
        e.Elevation = z
        return e

    def area_plan(doc, scheme, level_id):
        e = ViewPlan(doc)
        e.ViewType, e.GenLevel, e.AreaScheme, e.LevelId = "AreaPlan", doc.GetElement(level_id), Bag(Id=scheme), level_id
        return e

    def on_level(doc, kind, level_id):
        e = ViewPlan(doc)
        e.LevelId, e.kind = level_id, kind
        return e

    def viewport(doc, sheet, view, at):
        e = Viewport(doc)
        e.LevelId, e.view, e.sheet = sheet, view, sheet  # goes away with its sheet
        return e

    def new_wall(doc, line, kind, level, height, *_):
        e = Wall(doc)
        e.LevelId, e.kind, e.height, e.line = level, kind, height, line
        return e

    def new_floor(doc, loops, kind, level):
        e = Floor(doc)
        e.LevelId, e.loops = level, len(loops)
        return e
    Wall.Create, Floor.Create = staticmethod(new_wall), staticmethod(new_floor)
    ViewSheet.Create, ViewDrafting.Create, View3D.CreateIsometric = staticmethod(lambda d, b: ViewSheet(d)), staticmethod(lambda d, k: ViewDrafting(d)), staticmethod(lambda d, k: View3D(d))
    ViewPlan.Create, Viewport.Create, Id.InvalidElementId = staticmethod(on_level), staticmethod(viewport), Id(-1)
    Level.Create, ViewPlan.CreateAreaPlan = staticmethod(new_level), staticmethod(area_plan)
    DirectShape.CreateElement, DataStorage.Create = staticmethod(lambda doc, c: DirectShape(doc)), staticmethod(DataStorage)
    made = {}

    class Builder(object):
        def __init__(self, guid):
            self.guid = guid

        def Finish(self):
            made[self.guid] = Bag(GUID=self.guid)
            return made[self.guid]
        SetSchemaName = SetReadAccessLevel = SetWriteAccessLevel = lambda self, x: None
        AddSimpleField = lambda self, f, t: None

    class Names(object):
        def __getattr__(self, n):
            return n
    DB = types.ModuleType("DB")
    DB.ExtensibleStorage = Bag(Schema=Bag(Lookup=made.get), SchemaBuilder=Builder, AccessLevel=Names(), Entity=Entity, DataStorage=DataStorage, ExtensibleStorageFilter=lambda g: g)
    DB.__dict__.update(FilteredElementCollector=Collector, Transaction=Transaction, ElementId=Id, Level=Level, View=View, ViewPlan=ViewPlan, ViewSheet=ViewSheet, ViewDrafting=ViewDrafting, View3D=View3D, Viewport=Viewport, ViewFamilyType=ViewFamilyType, ViewFamily=Names(), AreaScheme=AreaScheme,
                       Wall=Wall, WallType=WallType, WallKind=Names(), Floor=Floor, FloorType=FloorType, Element=Bag(Name=Bag(__get__=lambda e: e.Name)), CompoundStructure=Bag(CreateSingleLayerCompoundStructure=lambda f, w, m: w), MaterialFunctionAssignment=Names(), BuiltInParameter=Names(), FailureResolutionType=Names(),
                       DirectShape=DirectShape, CurveElement=CurveElement, TextNote=Bag, Dimension=Bag, FilledRegion=Bag, XYZ=Vec, UV=lambda x, y: (x, y), CurveLoop=lambda: Bag(Append=lambda x: 0), GeometryObject=object,
                       Line=Bag(CreateBound=lambda a, b: (a, b)), Plane=Bag(CreateByNormalAndOrigin=lambda *a: 0), SketchPlane=Bag(Create=lambda *a: 0),
                       GeometryCreationUtilities=Bag(CreateExtrusionGeometry=lambda loops, d, h: h), IFailuresPreprocessor=object, FailureSeverity=Names(), FailureProcessingResult=Names(),
                       BuiltInCategory=Names(), GraphicsStyleType=Names(), ViewType=Names(), StorageType=Names(), TransactionStatus=Names(), SpecTypeId=Bag(String=Names()), GroupTypeId=Names(),
                       ExternalDefinitionCreationOptions=lambda n, t: Bag(name=n))
    system = types.ModuleType("System")
    system.String, system.Guid = str, str
    system.IO = Bag(Path=Bag(GetTempPath=tempfile.gettempdir))
    generic = types.ModuleType("System.Collections.Generic")
    generic.List = Generic(Items)
    revit = types.ModuleType("Autodesk.Revit")
    revit.DB = DB
    sys.modules.update({"System": system, "System.Collections": types.ModuleType("c"), "System.Collections.Generic": generic, "Autodesk": types.ModuleType("a"), "Autodesk.Revit": revit})


class Imitation(unittest.TestCase):
    def setUp(self):
        fake_api()
        self.doc, self.dir = Doc(), tempfile.TemporaryDirectory()
        self.addCleanup(self.dir.cleanup)

    def send(self, data, **k):
        path = os.path.join(self.dir.name, "f.json")
        with open(path, "w") as f:
            json.dump(data, f)
        return A.apply_stage(path, data["stage"], doc=self.doc, **k)

    def start(self):
        concept = pack("concept", [mass("concept.volume.base"), mass("concept.core-1")])
        massing = pack("massing", LEVELS + [mass("massing.volume.A"), {"op": "hide", "id": "massing.hide", "target": "concept.volume*"},
                                            {"op": "param", "id": "massing.gross", "target": "project", "name": "Gross floor area", "value": 1200.0}])
        lot = pack("lot", [{"op": "line", "id": "lot.boundary", "style": "property", "ring": BOX}])
        return self.send(everything(lot, concept, pack("blocking", [area("1"), area("2", ring=[[20, 0], [40, 0], [40, 30], [20, 30]])]), massing))

    def test_everything_then_again(self):
        self.assertEqual(self.start(), "all: 11 created, 0 updated, 0 removed, 0 errors.")
        d = self.doc
        self.assertEqual([len(d.ours(k)) for k in (Level, DirectShape, Area, CurveElement)], [3, 3, 4, 4 + 16])
        self.assertEqual([e.entity.data["Id"] for e in d.all if e.hidden], ["concept.volume.base"])
        self.assertEqual(d.ProjectInformation.params["Gross floor area"].value, "1200")
        self.assertEqual(d.Application.SharedParametersFilename, "office.txt")
        n = len(d.all)
        self.assertEqual(self.start(), "all: already applied, nothing changed.")
        self.assertEqual(len(d.all), n)

    def test_update_keeps_the_element(self):
        self.start()
        before = {e.entity.data["Id"] + e.entity.data["Part"]: e.Id for e in self.doc.ours((Level, Area))}
        line = self.send(everything(pack("massing", [level(2, 14)], "v1", "v2"), pack("blocking", [area("1", ring=[[0, 0], [20, 0], [20, 28], [0, 28]])], "v1", "v2")))
        self.assertEqual(line, "all: 0 created, 2 updated, 0 removed, 0 errors.")
        self.assertEqual(before, {e.entity.data["Id"] + e.entity.data["Part"]: e.Id for e in self.doc.ours((Level, Area))})

    def test_sheets_get_their_view_when_the_level_arrives(self):
        plan = {"op": "sheet", "id": "concept.sheet.A-101", "number": "A-101", "name": "FIRST FLOOR", "size": "48x36", "view": "plan", "scale": 64, "level": "massing.L01"}
        table = {"op": "sheet", "id": "concept.sheet.T-001", "number": "T-001", "name": "TITLE", "size": "48x36", "view": "text"}
        self.assertEqual(self.send(pack("concept", [plan, table])), "concept: 2 created, 0 updated, 0 removed, 0 errors. Note: the plan view of A-101 waits for its level; send Massing.")
        self.assertEqual([len(self.doc.ours(k)) for k in (ViewSheet, ViewDrafting, ViewPlan)], [2, 1, 0])
        self.send(pack("massing", LEVELS))
        views = self.doc.ours(ViewPlan)
        self.assertEqual([(v.Name, v.Scale) for v in views], [("ARYE A-101 FIRST FLOOR", 64)])
        self.send(pack("concept", [], "v1", "v2", ["concept.sheet.A-101"]))
        self.assertEqual([len(self.doc.ours(k)) for k in (ViewSheet, ViewPlan)], [1, 0])

    def test_a_sheet_number_of_someone_else_is_respected(self):
        ViewSheet(self.doc).SheetNumber = "T-001"
        op = {"op": "sheet", "id": "concept.sheet.T-001", "number": "T-001", "name": "TITLE", "size": "48x36", "view": "text"}
        self.assertIn("already has a sheet T-001", self.send(pack("concept", [op])))

    def test_the_short_text_creates_and_then_updates_only_what_changed(self):
        first = "ARYE SHEETS 1\nconcept 48x36 %s v1\n+ A-101 | FIRST FLOOR | plan | 64 | L01\n+ T-001 | TITLE | text" % NEVER
        self.assertIn("dry run, would be 2 created", A.apply_sheets(first, dry_run=True, doc=self.doc))
        self.assertEqual(self.doc.ours(ViewSheet), [])
        line = A.apply_sheets("Use the revit-sheets skill:\n" + first, doc=self.doc)
        self.assertEqual(line, "sheets: 2 created, 0 updated, 0 removed, 0 errors. Note: the plan view of A-101 waits for its level; send Massing.")
        ids = {s.SheetNumber: s.Id for s in self.doc.ours(ViewSheet)}
        table = self.doc.ours(ViewDrafting)[0].Id
        self.assertIn("already applied", A.apply_sheets(first, doc=self.doc))
        line = A.apply_sheets("ARYE SHEETS 1\nconcept 48x36 v1 v2\n+ T-001 | COVER | text\n+ A-102 | SECOND FLOOR | plan | 64 | L02\n- A-101", doc=self.doc)
        self.assertTrue(line.startswith("sheets: 1 created, 1 updated, 1 removed, 0 errors."), line)
        now = {s.SheetNumber: (s.Id, s.Name) for s in self.doc.ours(ViewSheet)}
        self.assertEqual(sorted(now), ["A-102", "T-001"])
        self.assertEqual(now["T-001"], (ids["T-001"], "COVER"))
        self.assertEqual([(v.Id, v.Name) for v in self.doc.ours(ViewDrafting)], [(table, "ARYE T-001 COVER")])
        self.assertIn("follows version v1, the model has v2", A.apply_sheets("ARYE SHEETS 1\nconcept 48x36 v1 v3\n- T-001", doc=self.doc))

    def test_a_sheet_of_the_office_is_taken_only_when_asked_and_never_deleted(self):
        theirs = ViewSheet(self.doc)
        theirs.SheetNumber, theirs.Name = "T-001", "OLD"
        port = Viewport(self.doc)
        port.sheet, port.view = theirs, None
        text = "ARYE SHEETS 1%s\nconcept 48x36 " + NEVER + " v1\n+ T-001 | TITLE | text"
        self.assertIn("already has a sheet T-001", A.apply_sheets(text % "", dry_run=True, doc=self.doc))
        self.assertIn("takes over the existing T-001", A.apply_sheets(text % " use-existing", dry_run=True, doc=self.doc))
        self.assertEqual(theirs.Name, "OLD")
        A.apply_sheets(text % " use-existing", doc=self.doc)
        self.assertEqual((theirs.Name, len(self.doc.ours(ViewDrafting))), ("TITLE", 0))
        self.assertIn("1 removed, 0 errors", A.apply_sheets("ARYE SHEETS 1\nconcept 48x36 v1 v2\n- T-001", doc=self.doc))
        self.assertIn(theirs, self.doc.all)
        self.assertFalse(theirs.entity.IsValid())

    def test_the_report_measures_the_model(self):
        self.assertEqual(A.report(self.doc), "ARYE REPORT 1\nversions none")
        self.start()
        n = len(self.doc.all)
        text = A.report(self.doc)
        self.assertIn("levels 3 of 3", text)
        self.assertNotIn("check", text)
        self.assertEqual(len(self.doc.all), n)
        self.doc.ours(Level)[0].Elevation += 1.0
        self.assertIn("levels 2 of 3", A.report(self.doc))
        self.assertIn("check massing.", A.report(self.doc))

    def test_walls_slabs_and_rooms(self):
        def full(lines, next, base=A.NEVER_SENT, width=1.0, floors=(1, 2)):
            f = list(floors)
            return pack("pyrevit", [{"op": "wall", "id": "pyrevit.wall.unit-01", "floors": f, "kind": "unit", "width": width, "lines": lines},
                                    {"op": "slab", "id": "pyrevit.slab.01", "floors": f, "ring": BOX, "holes": [[[2, 2], [4, 2], [4, 4]]]},
                                    {"op": "slab", "id": "pyrevit.slab.roof", "floors": [f[1] + 1] * 2, "ring": BOX, "holes": []},
                                    {"op": "room", "id": "pyrevit.room.01", "floors": f, "points": [[5, 5, "1BR", "N01"], [9, 9, "Stair", ""]]}], base, next)
        self.assertIn("floor 1 has no level", self.send(full([[0, 0, 10, 0]], "v1")))
        self.start()
        self.assertIn("4 created, 0 updated, 0 removed, 0 errors", self.send(full([[0, 0, 10, 0], [5, 0, 5, 9]], "v1")))
        d = self.doc
        self.assertEqual([len(d.ours(k)) for k in (Wall, Floor, Room)], [4, 3, 4])
        self.assertTrue(all(w.height > 5 and w.top for w in d.ours(Wall)))
        self.assertEqual(len([e for e in d.all if isinstance(e, WallType)]), 2)
        text = A.report(d)
        for line in ("walls 4 of 4", "slabs 3 of 3", "rooms 4 of 4"):
            self.assertIn(line, text)
        same = {w.Id.Value for w in d.ours(Wall) if w.entity.data["Part"].endswith("0.00,0.00,10.00,0.00")}
        rooms = {r.Id.Value for r in d.ours(Room)}
        self.assertIn("4 updated", self.send(full([[0, 0, 10, 0], [6, 0, 6, 9]], "v2", "v1")))
        now = {w.Id.Value for w in d.ours(Wall)}
        self.assertTrue(same < now, "a wall that did not move is kept")
        self.assertEqual((len(now), {r.Id.Value for r in d.ours(Room)}), (4, rooms))
        self.assertTrue(all(w.bounding == 1 for w in d.ours(Wall)))
        inside = pack("types", [{"op": "wall", "id": "types.wall.partition-T1", "floors": [1, 2], "kind": "partition", "width": 0.4, "lines": [[1, 1, 1, 5]]},
                       {"op": "room", "id": "types.room.T1", "floors": [1, 2], "points": [[5, 5, "1BR-A", "N01"]]}], next="t1")
        self.assertIn("2 created", self.send(inside))
        walls = [w for w in d.ours(Wall) if w.entity.data["Id"].startswith("types.")]
        self.assertEqual([w.bounding for w in walls], [0, 0], "interior walls do not divide the room of the unit")
        self.assertTrue(all(w.top for w in walls))
        d.all.remove(d.ours(Wall)[0])
        self.assertIn("walls 5 of 6", A.report(d))
        self.assertIn("faulty line", self.send(full([[0, 0, 0, 0]], "v3", "v2")))

    def test_a_broken_text_changes_nothing(self):
        for text in ("hello", "ARYE SHEETS 2\nconcept 48x36 a b", "ARYE SHEETS 1\nconcept 48x36 a", "ARYE SHEETS 1\nconcept 48x36 a b\n+ A-1 | X",
                     "ARYE SHEETS 1\nconcept 48x36 a b\n+ A-1 | X | plan | big", "ARYE SHEETS 1\nconcept 48x36 a b\n+ A-1 | X | cartoon"):
            self.assertIn("nothing applied, 1 error", A.apply_sheets(text, doc=self.doc), text)
        self.assertEqual(self.doc.ours(ViewSheet), [])

    def test_dry_run_writes_nothing(self):
        n = len(self.doc.all)
        self.assertIn("dry run, would be 3 created", self.send(pack("massing", LEVELS), dry_run=True))
        self.assertEqual(len(self.doc.all), n)

    def test_one_error_applies_nothing(self):
        Level(self.doc).Name = "Roof"  # the office template already has one
        n = len(self.doc.all)
        line = self.send(pack("massing", LEVELS))
        self.assertIn("nothing applied, 1 error. massing.ROOF: the model already has a level called Roof", line)
        self.assertEqual(len(self.doc.all), n)

    def test_area_that_revit_measures_differently_applies_nothing(self):
        self.doc.shrink = 0.9
        self.assertIn("Revit measures 540 sf, the outline has 600", self.start())
        self.assertEqual(self.doc.ours(Element), [])

    def test_level_with_other_work_is_kept(self):
        self.start()
        top = next(e for e in self.doc.ours(Level) if e.Name == "Roof")
        wall = Element(self.doc)
        wall.LevelId = top.Id
        self.assertIn("Roof holds 1 elements not made by this tool", self.send(pack("massing", [], "v1", "v2", ["massing.ROOF"])))
        self.assertIn(top, self.doc.all)

    def test_fewer_floors(self):
        self.start()
        line = self.send(everything(pack("blocking", [area("1", 1, 1), area("2", 1, 1, [[20, 0], [40, 0], [40, 30], [20, 30]])], "v1", "v2"), pack("massing", [], "v1", "v2", ["massing.L02"])))
        self.assertEqual(line, "all: 0 created, 2 updated, 1 removed, 0 errors.")
        self.assertEqual(len(self.doc.ours(Area)), 2)

    def test_removing_the_hide_shows_again(self):
        self.start()
        self.send(pack("massing", [], "v1", "v2", ["massing.hide", "massing.gross"]))
        self.assertFalse(any(e.hidden for e in self.doc.all))
        self.assertEqual(self.doc.ProjectInformation.params["Gross floor area"].value, "")


if __name__ == "__main__":
    unittest.main()

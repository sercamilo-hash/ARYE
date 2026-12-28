"""Reads the floor plans of a layouts PDF made by the office into one short JSON file for Lot to Revit.

    python3 -I read_drawing.py set.pdf out.json --street right --scale 0.1875 14:2-3 15:4-6 ...

Each PAGE:FROM-TO is a plan sheet and the floors it stands for. --scale is inches of paper for each foot.
--street is the side of the sheet where the street is. Nothing is typed: outline, units, rooms, walls, doors and windows
are the vectors of the PDF, turned so the street is below, in feet from the corner of the building on the street.
Needs pymupdf and shapely. The output is project data: it never goes to the repository.
"""
import argparse, json, re, sys, warnings
warnings.filterwarnings("ignore")
import pymupdf
from shapely.geometry import LineString, Point, Polygon, box
from shapely.affinity import translate
from shapely.ops import unary_union

# What each colour means on these sheets. The office has three styles; the colour of the unit labels tells which one a sheet is in.
# rooms: several buildings on one sheet, each a dark outline; every room has the colour of its unit type and the label says "1 BR, 400 SF".
# white: units are white, windows and doors are gaps in the walls. color: units have the colour of their type, and gaps are painted over the walls.
WHITE = (1, 1, 1)
STYLES = {
    "white": {"wall": (.227, .227, .227), "wet": (.663, .737, .796), "glass": (.851, .937, 1), "label": (.122, .227, .373), "ink": [(0, 0, 0)], "arc": .4, "leaf": 1.5, "soft": (.467, .467, .467)},
    "color": {"wall": (.122, .165, .216), "wet": (.561, .639, .722), "glass": None, "label": (.11, .239, .388), "ink": [(.122, .165, .216), (.776, .157, .157)], "arc": .54, "leaf": 2.16, "soft": (.435, .467, .502), "stair": (.945, .945, .945)},
    "rooms": {"wall": (.133, .133, .133), "wet": None, "glass": None, "label": None, "ink": [(0, 0, 0)], "arc": .58, "leaf": 1.5, "soft": None, "unit": (.227, .227, .227), "front": (.184, .525, .878)},
}
SAYS = re.compile(r"^(STUDIO|\d BR), ([\d,]+) SF$")
TYPES = {"studio": "studio", "1 br": "br1", "2 br": "br2", "3 br": "br3", "1br": "br1", "2br": "br2", "3br": "br3"}
USE = [("recreation", "amenity"), ("lounge", "amenity"), ("laundry", "amenity"), ("meter", "mech"), ("mechanical", "mech"), ("service", "mech"), ("amenities", "amenity"), ("bikes", "amenity"), ("wc", "amenity")]
KIND = [("bed", "bed"), ("bath", "bath"), ("living", "live"), ("closet", "closet"), ("coat", "closet"), ("w/d", "closet"), ("linen", "closet"), ("laundry", "closet"), ("storage", "closet"), ("library", "live")]
r2 = lambda x: round(x + 0.0, 2)
same = lambda c, v: c is not None and all(abs(a - b) < .012 for a, b in zip(c, v))


def shape(items, at):
    """A path as one shape: every closed run is a ring, and a ring inside another is a hole."""
    rings, end = [], None
    for i in items:
        p = [i[1], i[2]] if i[0] == "l" else [i[1].tl, i[1].tr, i[1].br, i[1].bl] if i[0] == "re" else [i[1].ul, i[1].ur, i[1].lr, i[1].ll] if i[0] == "qu" else [i[1], i[4]]
        if end is None or abs(end) > 0 and abs(p[0] - end) > .01 or i[0] in ("re", "qu"):
            rings.append([])
        rings[-1] += [at(q) for q in p]; end = p[-1]
    g = Polygon()
    for q in rings:
        if len(set(q)) > 2:
            g = g.symmetric_difference(Polygon(q).buffer(0))
    return g


def polygons(g):
    return [q for q in getattr(g, "geoms", [g]) if q.geom_type == "Polygon" and q.area > .05]


def turner(street):
    """Paper feet, y down, to building feet with the street below, y up. Only turns, never mirrors."""
    return {"right": lambda x, y: (-y, -x), "bottom": lambda x, y: (x, -y), "left": lambda x, y: (y, x), "top": lambda x, y: (-x, y)}[street]


def facing(rings, most, least=.5):
    """Lines halfway between two faces that look at each other across a wall, with its thickness."""
    E = []
    for name, ring in rings:
        p = list(ring.exterior.coords)
        if not ring.exterior.is_ccw:
            p.reverse()
        for a, b in zip(p, p[1:]):
            l = ((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2) ** .5
            if l > .3:
                E.append((name, a, b, ((b[0] - a[0]) / l, (b[1] - a[1]) / l), l))
    out = []
    for k, (n, a, b, u, l) in enumerate(E):
        for m, c, d, w, _ in E[k + 1:]:
            if u[0] * w[0] + u[1] * w[1] > -.998:
                continue
            gap = -((c[0] - a[0]) * -u[1] + (c[1] - a[1]) * u[0])  # to the right of a ccw face: outside the space
            t = sorted(((q[0] - a[0]) * u[0] + (q[1] - a[1]) * u[1]) for q in (c, d))
            s, e = max(0, t[0]), min(l, t[1])
            if .15 < gap < most and e - s > least:
                at = lambda t: (a[0] + u[0] * t + u[1] * gap / 2, a[1] + u[1] * t - u[0] * gap / 2)
                out.append((n, m, gap, at(s), at(e)))
    return out


def joined(L):
    """Pieces of one wall become one line; its ends reach the middle of the walls they meet."""
    out = []
    for kind, w, a, b in sorted(L, key=lambda q: -LineString(q[2:]).length):
        d = (b[0] - a[0], b[1] - a[1]); l = (d[0] ** 2 + d[1] ** 2) ** .5; u = (d[0] / l, d[1] / l)
        for q in out:
            v = q["u"]; o = abs((a[0] - q["a"][0]) * -v[1] + (a[1] - q["a"][1]) * v[0])
            if q["kind"] == kind and abs(u[0] * v[1] - u[1] * v[0]) < .01 and o < .2 and abs(w - q["w"]) < .2:
                T = [((p[0] - q["a"][0]) * v[0] + (p[1] - q["a"][1]) * v[1]) for p in (a, b)]; lo, hi = min(T), max(T)
                if lo < q["t1"] + 1.3 and hi > q["t0"] - 1.3:
                    q["t0"], q["t1"] = min(q["t0"], lo), max(q["t1"], hi); break
        else:
            out.append({"kind": kind, "w": w, "a": a, "u": u, "t0": 0, "t1": l})
    return [{"kind": q["kind"], "w": r2(q["w"]), "line": [r2(q["a"][k % 2] + q["u"][k % 2] * (q["t0"] if k < 2 else q["t1"])) for k in range(4)]} for q in out]


def whole(g):
    """A shape with holes as several without: cut across the middle of each hole."""
    out = []
    for q in polygons(g):
        if not q.interiors:
            out.append(q); continue
        x0, y0, x1, y1 = q.bounds; h = Polygon(q.interiors[0]).centroid
        out += whole(q.intersection(box(x0 - 1, y0 - 1, h.x, y1 + 1))) + whole(q.intersection(box(h.x, y0 - 1, x1 + 1, y1 + 1)))
    return out


def outlines(spaces, fixed, out, cores):
    """Each space out to the middle of the walls it shares and to the outside of the building."""
    got, taken, band = [], unary_union(fixed), out.difference(out.buffer(-.94, join_style="mitre"))
    # Each space takes the outside wall straight in front of it, so the line between two of them runs straight to the street.
    spaces = [max(polygons(unary_union([s, *[translate(s, x, y).intersection(band) for x, y in ((1.1, 0), (-1.1, 0), (0, 1.1), (0, -1.1))]]).buffer(.05, join_style="mitre").buffer(-.05, join_style="mitre").intersection(out)), key=lambda q: q.area) for s in [*spaces, *cores]]
    for k, s in enumerate(spaces[:-len(cores) or None]):
        g = s.buffer(1.08, join_style="mitre").intersection(out).difference(taken)
        for n, t in enumerate(spaces):
            if n != k and s.distance(t) < 1.4:
                g = g.difference(t.buffer(s.distance(t) / 2 if s.distance(t) > .05 else .001, join_style="mitre"))
        q = max(polygons(g), key=lambda q: q.intersection(s).area).buffer(-.02, join_style="mitre").buffer(.02, join_style="mitre"); q = max(polygons(q), key=lambda q: q.area)
        got.append(q); taken = unary_union([taken, q])
    return got


def lines_of(page):
    """Text lines, also the ones written upwards: text, size and middle, in points."""
    out = []
    for b in page.get_text("dict")["blocks"]:
        for l in b.get("lines", []):
            t = " ".join(s["text"].strip() for s in l["spans"]).strip(); x = l["bbox"]
            if re.search("[A-Za-z]", t):
                out.append((t, max(s["size"] for s in l["spans"]), (x[0] + x[2]) / 2, (x[1] + x[3]) / 2))
    return out


def pieces(D, text, out, st):
    """The rooms style: its units with their label and walls, its white and grey spaces, elevators, doors, fixtures and the walls that can have windows."""
    white = lambda g: g.get("fill") and same(g["fill"], WHITE); line = lambda g, w: g["type"] == "s" and abs((g["width"] or 0) - w) < .05
    plain = [(n, g, shape_of) for n, (g, p, shape_of) in enumerate(D) if g["type"] == "f" and shape_of is not None and shape_of.area > 1]
    units, solid = [], {}
    body = [(n, q) for n, g, q in plain if same(g["fill"], st["unit"])]
    for k, (n, q) in enumerate(body):
        L = [m for s, _, p in text if q.contains(p) for m in [SAYS.match(s)] if m]; name = (chr(65 + k // 26 - 1) if k > 25 else "") + chr(65 + k % 26)
        if len(L) != 1 or abs(q.area - int(L[0][2].replace(",", ""))) > 4:
            sys.exit(f"Unit {name}: its shape has {q.area:.0f} sf and its label says {', '.join(m[2] for m in L) or 'nothing'}")
        units.append((name, TYPES[L[0][1].lower()], int(L[0][2].replace(",", "")), q, n))
        solid[name] = q.difference(unary_union([o for m, g, o in plain if m > n and not same(g["fill"], st["unit"]) and o.within(q.buffer(.05))]))
    U = unary_union([q for _, q in body]); lift, stairs, spaces = [], [], []
    bars = [LineString(p) for g, p, _ in D if line(g, 4.5)]; cross = [LineString(p) for g, p, _ in D if line(g, .67)]; over = unary_union([])
    for n, g, q in reversed(plain):  # the last one painted is the one seen
        if same(g["fill"], st["wall"]) or same(g["fill"], st["unit"]) or q.within(U.buffer(.05)):
            continue
        if white(g) and any(q.buffer(.05).contains(b) and b.length > .9 * max(q.bounds[2] - q.bounds[0], q.bounds[3] - q.bounds[1]) for b in bars):
            stairs.append(q)
        elif white(g) and sum(q.buffer(.05).contains(b) for b in cross) == 2:
            lift.append(q)
        else:
            for o in polygons(q.difference(over).difference(U)):
                if o.area > 12:
                    L = [s for s, _, p in text if o.buffer(.1).contains(p)]; spaces.append((["CORRIDOR"] if white(g) else L or ["STORAGE"], o))
        over = unary_union([over, q])
    doors = []
    for (g, p, _), (h, l, _) in zip(D, D[1:]):
        if line(g, 3.78) and same(g["color"], WHITE) and line(h, 1.5) and len(l) == 2:
            hinge, tip = sorted(l, key=lambda q: min(Point(q).distance(Point(a)) for a in p)); doors.append((hinge, tip, max(p, key=lambda a: Point(a).distance(Point(hinge)))))
    fixed = [(q, "c" in {i[0] for i in g["items"]}) for g, _, q in D if g["type"] == "fs" and white(g) and q is not None and q.area < 60]
    return units, solid, lift[::-1], stairs[::-1], spaces[::-1], doors, fixed, [LineString(p) for g, p, _ in D if line(g, 5.2) and same(g["color"], st["front"])]


def fronts(room, faces):
    """One window in the middle of each side a room has on a wall that can have windows. These sheets mark the wall and not each window."""
    out = []
    for f in faces:
        c = room.buffer(1, join_style="mitre").intersection(f)
        for l in getattr(c, "geoms", [c]):
            if l.geom_type == "LineString" and l.length > 6:
                out.append(LineString([l.interpolate(2.5), l.interpolate(l.length - 2.5)]).buffer(.3, cap_style="flat"))
    return out


def read(page, scale, street, origin=None, use=(), building=1):
    S, turn = 72 * scale, turner(street); at = lambda p: turn(p[0] / S, p[1] / S); D = []
    for g in page.get_drawings():
        pts = []
        for i in g["items"]:
            pts += [i[1], i[2]] if i[0] == "l" else [i[1].tl, i[1].tr, i[1].br, i[1].bl] if i[0] == "re" else [i[1].ul, i[1].ur, i[1].lr, i[1].ll] if i[0] == "qu" else [i[1], i[4]] if i[0] == "c" else []
        D.append((g, [at(p) for p in pts]))
    # Exact match: the greys and navies of the two styles are close to each other.
    text = [(t, z, Point(at((x, y)))) for t, z, x, y in lines_of(page)]
    if any(SAYS.match(t) for t, *_ in text):
        st = STYLES["rooms"]; D3 = [(g, p, shape(g["items"], at) if g.get("fill") else None) for g, p in D]
        O = [o for g, _, o in D3 if g["type"] == "f" and same(g["fill"], st["wall"]) and o.area > 400]
        if len(O) < building:
            sys.exit(f"This sheet has {len(O)} buildings")
        out = O[building - 1]; near = out.buffer(.6); D3 = [q for q in D3 if q[1] and near.contains(LineString(q[1]) if len(q[1]) > 1 else Point(q[1][0]))]
        units, solid, lift, stairs, spaces, doors, fixed, faces = pieces(D3, text, out, st); b = out.bounds
        return finish([q[:2] for q in D3], text, out, "rooms", origin or (b[0], b[1]), use, units, [], [*spaces, *[(["STAIR"], q) for q in stairs]], lift, [], [], (solid, doors, fixed, faces))
    kind = lambda st: 0 if not st["label"] else sum(1 for g, p in D if g.get("fill") and same(g["fill"], st["label"])) + sum(1 for g, p in D if g.get("fill") and same(g["fill"], st["wall"]))
    style = max(STYLES, key=lambda k: kind(STYLES[k])); st = STYLES[style]; WALL, WET, GLASS, LABEL = st["wall"], st["wet"], st["glass"], st["label"]; painted = style == "color"
    ink = lambda g: g.get("color") and any(same(g["color"], c) for c in st["ink"])
    fill = lambda c, least=0: [(n, q) for n, (g, p) in enumerate(D) if g.get("fill") and same(g["fill"], c) and len(p) > 2 for q in [shape(g["items"], at)] if q.area > least]
    dark = fill(WALL); out = max((q for _, q in dark), key=lambda q: q.area); b = out.bounds; ox, oy = origin or (b[0], b[1])
    inside = lambda g: [(t, z) for t, z, p in text if g.buffer(.1).contains(p)]
    whites, tags = fill(WHITE, 18), [q for _, q in fill(LABEL)]
    lift = [q for n, q in whites if not painted and any(same(g.get("color"), (0, 0, 0)) and g.get("width") and abs(Polygon(p).area - q.area) < .1 and Polygon(p).centroid.distance(q.centroid) < .1 for g, p in D if "s" in g["type"] and len(p) == 4)]
    if painted:
        lift = [q for n, q in whites if any(p.within(q) and s.startswith("ELEV.") for s, _, p in text)]
    named = []  # a unit = the white shape whose label, in the navy box, was written over it
    for t in tags:
        L = [s for s, _, p in text if t.contains(p)]; m = re.search(r"UNIT (\w+)", " ".join(L)); k = re.search(r"(Studio|\dBR)", " ".join(L)); a = re.search(r"([\d,]+) SF net", " ".join(L))
        named.append((m[1], TYPES[k[1].lower()], int(a[1].replace(",", "")), t))
    if painted:  # a unit has the colour of its type: any light fill inside the building can be one
        body = [(n, q) for n, (g, p) in enumerate(D) if g.get("fill") and len(p) > 2 and min(g["fill"]) > .8 and not same(g["fill"], WHITE) for q in [shape(g["items"], at)] if q.area > 18 and q.within(out.buffer(.1))]
    units, used = [], set()
    for name, kind, says, t in named:
        near = [(n, q) for n, q in (body if painted else whites) if n not in used and abs(q.area - says) < 4 and q.buffer(1).contains(t.centroid)]
        if len(near) != 1:
            sys.exit(f"Unit {name}: {len(near)} shapes of {says} sf under its label")
        used.add(near[0][0]); units.append((name, kind, says, near[0][1], near[0][0]))
    U = unary_union([u[3] for u in units]); rest = [(n, q) for n, q in whites if n not in used and not any(q.equals_exact(l, .1) for l in lift)]
    other = [(n, Polygon(p).buffer(0), g["fill"]) for n, (g, p) in enumerate(D) if g.get("fill") and len(p) > 2 and not any(c and same(g["fill"], c) for c in (WALL, WHITE, WET, GLASS, LABEL)) and max(g["fill"]) > .5 and Polygon(p).area > 18 and Polygon(p).buffer(0).within(out.buffer(.1))]
    walls0 = unary_union([q for _, q in dark if q.area < out.area - 1 and q.within(out.buffer(.2))])
    paint = {n: c for n, _, c in other}; rest = [(n, q) for n, q in rest if not painted or any(q.contains(p) for _, _, p in text)]  # a white with no name is the gap of a door
    big = lambda t: re.search("STAIR|ELEV|REFUSE|CORRIDOR|HALL|STORAGE|LOBBY|RECREATION|LOUNGE|EXIT|BIKES|LAUNDRY|METER|OFFICE|STORE|MECH|RETAIL|AMENITIES|WC|SERVICE", t)
    spaces, over = [], unary_union([])
    for n, q in sorted([(n, q) for n, q, _ in other] + rest, key=lambda s: -s[0]):  # the last one painted is the one seen
        q = polygons(q.difference(over).difference(U)); over = unary_union([over, *q])
        for g in q:
            L = ["STAIR"] if painted and n in paint and same(paint[n], st["stair"]) else [t for t, z in inside(g) if big(t) and not (painted and re.search("^ELEV\\.|^STAIR|^SCISSOR", t))][:3]
            if g.area > 12:
                spaces.append([L, g])
    return finish(D, text, out, style, (ox, oy), use, units, tags, spaces, lift, dark, [q for _, q in fill(WHITE) if q.area < 6] if painted else [], None, fill)


def finish(D, text, out, style, origin, use, units, tags, spaces, lift, dark, white, cells=None, fill=lambda c: []):
    """The file of one floor from its parts, whatever the style of the sheet."""
    (ox, oy), st, painted = origin, STYLES[style], style == "color"; U = unary_union([u[3] for u in units])
    ink = lambda g: g.get("color") and any(same(g["color"], c) for c in st["ink"])
    # Whites that touch and are open to each other are one corridor.
    hall = [s for s in spaces if not s[0] or re.search("CORRIDOR|^HALL", s[0][0])]; spaces = [s for s in spaces if s not in hall]
    corridor = polygons(unary_union([s[1].buffer(.62, join_style="mitre") for s in hall]).buffer(-.62, join_style="mitre").difference(unary_union([U, *[s[1] for s in spaces], *lift]))) if hall else []
    clean = lambda g: [[r2(x - ox), r2(y - oy)] for x, y in list(g.simplify(.02).exterior.coords)[:-1]][:: 1 if g.exterior.is_ccw else -1]
    seg = lambda p: [r2(p[0][0] - ox), r2(p[0][1] - oy), r2(p[-1][0] - ox), r2(p[-1][1] - oy)]
    F = {"ring": clean(out), "gross": r2(out.area)}; stairs = [g for L, g in spaces if (L == ["STAIR"] if painted or cells else "STAIR" in " ".join(L))]; rooms = [(" ".join(L), g) for L, g in spaces if g not in stairs]
    square = lambda g, w: box(g.bounds[0] - w, g.bounds[1] - w, g.bounds[2] + w, g.bounds[3] + w)
    units.sort(key=lambda u: u[4]); corridor = [g for g in corridor if g.area > 12]
    lines = outlines([*[u[3] for u in units], *corridor, *[g for _, g in rooms]], [square(g, .5) for g in [*stairs, *lift]], out, [*stairs, *lift]); hx = lambda q: [r2(q.bounds[0] - ox), r2(q.bounds[1] - oy), r2(q.bounds[2] - q.bounds[0]), r2(q.bounds[3] - q.bounds[1])]
    F["cores"] = [{"kind": k, "box": hx(square(g, .5))} for k, L in (("stair", stairs), ("lift", lift)) for g in L]
    F["corridor"] = [{"ring": clean(g), "outline": clean(lines[len(units) + k]), "net": r2(g.area)} for k, g in enumerate(corridor)]
    F["rooms"] = [{"name": re.sub(r"\s*,\s*", ", ", t).capitalize(), "use": next((u for w, u in [*use, *USE] if w in t.lower()), ""), "ring": clean(g), "outline": clean(lines[len(units) + len(corridor) + k]), "net": r2(g.area)} for k, (t, g) in enumerate(rooms)]
    wet = [q for _, q in fill(st["wet"])]
    glass = [] if cells else [q for _, q in fill(st["glass"])] if st["glass"] else [Polygon(p).buffer(0) for g, p in D if g["type"] == "s" and g["items"][0][0] == "qu" and ink(g) and abs((g["width"] or 0) - 1) < .05 and Polygon(p).within(out.buffer(.1))]
    arcs = [(g, p) for g, p in D if g["type"] == "s" and ink(g) and len(p) > 20 and abs((g["width"] or 0) - st["arc"]) < .05]
    leaves = [p for g, p in D if g["type"] == "s" and ink(g) and len(p) == 2 and abs((g["width"] or 0) - st["leaf"]) < .1]
    middle = lambda p: (lambda a, b, c, d: [((a[0] + d[0]) / 2, (a[1] + d[1]) / 2), ((b[0] + c[0]) / 2, (b[1] + c[1]) / 2)] if Point(a).distance(Point(b)) > Point(b).distance(Point(c)) else [((a[0] + b[0]) / 2, (a[1] + b[1]) / 2), ((c[0] + d[0]) / 2, (c[1] + d[1]) / 2)])(p[0], p[1], p[2], p[3])
    slides = [middle(p) for g, p in D if g["type"] == "s" and ink(g) and g["items"][0][0] == "qu" and abs((g["width"] or 0) - .6) < .05] if painted else [p for g, p in D if g["type"] == "s" and same(g.get("color"), (0, 0, 0)) and len(p) == 2 and abs((g["width"] or 0) - .9) < .05]
    doors = list(cells[1]) if cells else []
    for g, p in arcs if not cells else []:
        c = LineString(p); leaf = min(leaves, key=lambda l: min(Point(l[0]).distance(c), Point(l[1]).distance(c)) + abs(LineString(l).length - ((p[0][0] - p[-1][0]) ** 2 + (p[0][1] - p[-1][1]) ** 2) ** .5 / 2 ** .5))
        tip, hinge = sorted(leaf, key=lambda q: min(Point(q).distance(Point(p[0])), Point(q).distance(Point(p[-1])))); shut = max((p[0], p[-1]), key=lambda q: Point(q).distance(Point(tip)))
        doors.append((hinge, tip, shut))
    # The gaps painted white over a wall, where there is a door or a closet front.
    marks = [LineString([a, c]) for a, _, c in doors] + [LineString(p) for p in slides]
    gaps = unary_union([LineString([a, c]).buffer(.22, cap_style="flat") for a, _, c in doors]) if cells else unary_union([q for q in white if any(q.buffer(.12).intersection(m).length > .7 * m.length for m in marks)]).buffer(.03, join_style="mitre") if painted else Polygon()
    soft = [LineString(p).bounds for g, p in D if g["type"] == "s" and g.get("color") and st["soft"] and same(g["color"], st["soft"]) and len(p) > 1]; soft += [q.bounds for q, _ in cells[2]] if cells else []
    halls = unary_union([*corridor, *[g for t, g in rooms if "LOBBY" in t]]); F["units"], P = [], []
    for (name, kind, says, q, n), line in zip(units, lines):
        W = cells[0][name] if cells else unary_union([d for k, d in dark if d.intersection(q).area > .5 * d.area and d.area < out.area - 1]).intersection(q); W = W.difference(gaps) if painted or cells else W; T = [(s, p) for s, z, p in text if q.contains(p) and not SAYS.match(s) and not any(t.contains(p) for t in tags) and any(w in s.lower() for w, _ in KIND)]
        own = [d for d in doors if q.buffer(.3).contains(Point(d[1]))]; shut = [p for p in slides if q.contains(LineString(p))]
        # Rooms: what is left between the walls once every opening, a door or a closet front, is shut.
        stop = [LineString([a, c]).buffer(.19, cap_style="flat") for a, _, c in own] + [LineString(p).buffer(.16, cap_style="square") for p in shut]
        parts = [g for p in polygons(q.difference(unary_union([W, *stop, *[w for w in wet if q.intersects(w)]]).buffer(.03, join_style="mitre")).buffer(-.12, join_style="mitre")) for g in polygons(p.buffer(.15, join_style="mitre"))]; R = []  # each piece on its own: two rooms that meet at a corner stay two
        for g in sorted(parts, key=lambda g: -g.area):
            L = [s for s, p in T if g.buffer(.05).contains(p)]
            if not L and g.area < 6:
                continue
            s = L[0] if L else ""; k = next((k for w, k in KIND if w in s.lower()), "hall")
            if cells and not s and any(c and .7 < f.area < .8 and g.contains(f.centroid) for f, c in cells[2]):  # a toilet and no name
                s, k = "Bath", "bath"
            R.append({"name": "W/D" if s == "W/D" else s.capitalize().replace("/ k", "/ K").replace("/ s", "/ S"), "kind": k, "ring": clean(g), "net": r2(g.area)})
        # Fixtures and furniture: the lines that touch make one box.
        B = [box(*c).buffer(.04) for c in soft if q.buffer(.1).contains(Point((c[0] + c[2]) / 2, (c[1] + c[3]) / 2))]
        if cells:
            glass = [w for r in R if r["kind"] in ("live", "bed") for w in fronts(translate(Polygon(r["ring"]), ox, oy), cells[3])]
        # The front of a unit: its outside walls that have a window, on each side of the building, to the middle of its side walls.
        seen = [w for w in glass if w.buffer(.5 if cells else .25).intersects(q)]; E, sides, front = list(zip(line.exterior.coords, line.exterior.coords[1:])), {}, 0; turn2 = 1 if line.exterior.is_ccw else -1
        for a, c in E:
            l = Point(a).distance(Point(c)); e = LineString([a, c])
            if l < .3 or e.interpolate(.5, normalized=True).distance(out.exterior) > .3:
                continue
            nx, ny = (c[1] - a[1]) / l * turn2, (a[0] - c[0]) / l * turn2; g = sum(w.buffer(1.1).intersection(e).length for w in seen if w.distance(e) < 1.05)
            if g > .5:
                front += l; k = ("E" if nx > 0 else "W") if abs(nx) > abs(ny) else ("N" if ny > 0 else "S"); sides[k] = sides.get(k, 0) + g
        gate = min(own, key=lambda d: LineString([d[0], d[2]]).distance(halls), default=None)
        if gate is None or LineString([gate[0], gate[2]]).distance(halls) > 1.2:
            sys.exit(f"Unit {name}: no door from the corridor")
        U1 = {"id": name, "type": kind, "says": says, "net": r2(q.area), "ring": clean(q), "outline": clean(line), "front": r2(front), "sides": "".join(sorted(sides, key=lambda k: -sides[k])), "door": [r2((gate[0][0] + gate[2][0]) / 2 - ox), r2((gate[0][1] + gate[2][1]) / 2 - oy)], "rooms": R,
            "wet": [clean(w.intersection(q)) for w in wet if w.intersection(q).area > 1], "solid": [clean(w) for w in whole(W)], "doors": [[*seg([a, b]), *seg([a, c])[2:]] for a, b, c in own], "slides": [seg(p) for p in shut], "windows": [hx(w) for w in seen],
            "things": [hx(g) for g in polygons(unary_union(B)) if g.envelope.area > .6]}
        P1 = []
        for w in polygons(W):  # the outside runs one way and the holes the other, so the wall is always on the left
            E = []
            for r, up in [(w.exterior, w.exterior.is_ccw), *[(h, not h.is_ccw) for h in w.interiors]]:
                p = list(r.coords) if up else list(r.coords)[::-1]; E += [(a, b) for a, b in zip(p, p[1:]) if Point(a).distance(Point(b)) > .25]
            for k, (a, b) in enumerate(E):
                l = Point(a).distance(Point(b)); d = ((b[0] - a[0]) / l, (b[1] - a[1]) / l)
                for c, e in E[k + 1:]:
                    m = Point(c).distance(Point(e))
                    if d[0] * (e[0] - c[0]) / m + d[1] * (e[1] - c[1]) / m > -.998:
                        continue
                    gap = (c[0] - a[0]) * -d[1] + (c[1] - a[1]) * d[0]; t = sorted((q[0] - a[0]) * d[0] + (q[1] - a[1]) * d[1] for q in (c, e)); s, z = max(0, t[0]), min(l, t[1])
                    if .2 < gap < .6 and z - s > .45:
                        f = lambda t: (a[0] + d[0] * t - d[1] * gap / 2 - ox, a[1] + d[1] * t + d[0] * gap / 2 - oy); P1.append(("partition", gap, f(s), f(z)))
        U1["walls"] = [w["line"] for w in joined(P1)]; F["units"].append(U1)
    # Walls between spaces for Revit, on their axis.
    core = [("core", g) for g in [*stairs, *lift]]; spots = [("unit " + u[0], u[3]) for u in units] + [("room", g) for _, g in rooms] + [("hall", g) for g in corridor]
    L = [("core" if "core" in (n, m) else "corridor" if "hall" in (n, m) else "unit", w, (a[0] - ox, a[1] - oy), (c[0] - ox, c[1] - oy)) for n, m, w, a, c in facing(core + spots, 1.4) if not n == m == "hall"]
    F["walls"] = joined(L)
    return F, (ox, oy)


if __name__ == "__main__":
    A = argparse.ArgumentParser(); A.add_argument("pdf"); A.add_argument("out"); A.add_argument("floors", nargs="+"); A.add_argument("--street", default="bottom"); A.add_argument("--scale", type=float, default=.1875); A.add_argument("--source", default=""); A.add_argument("--building", type=int, default=1); A.add_argument("--use", action="append", default=[], help="lobby=amenity: what a room counts as in the deductions")
    a = A.parse_args(); doc, floors, origin = pymupdf.open(a.pdf), [], None
    for s in a.floors:
        p, n = s.split(":"); lo, _, hi = n.partition("-"); F, origin = read(doc[int(p) - 1], a.scale, a.street, origin, [tuple(q.split("=")) for q in a.use], a.building); floors.append({"from": int(lo), "to": int(hi or lo), **F})
        print(f"Floors {n}: gross {F['gross']}, " + ", ".join(f"{u['id']} {u['type']} {u['net']} ({u['says']})" for u in F["units"]) + f"; {len(F['rooms'])} rooms, {sum(len(u['doors']) for u in F['units'])} doors, {sum(len(u['windows']) for u in F['units'])} windows")
        wrong = [u["id"] for u in F["units"] if abs(u["net"] - u["says"]) > 1]; named = sum(Polygon(q["outline"]).area for q in [*F["units"], *F["rooms"], *F["corridor"]]) + sum(c["box"][2] * c["box"][3] for c in F["cores"])
        print(f"  {'Every unit has the area of its label' if not wrong else 'Not the area of the label: ' + ', '.join(wrong)}. Without a name: {F['gross'] - named:.1f} sf")
        blind = [u["id"] for u in F["units"] if not u["windows"]]
        if blind: print(f"  Look at the PDF, no window found in: {', '.join(blind)}")
    json.dump({"schema": "arye-drawn/1", "source": a.source, "floors": sorted(floors, key=lambda f: f["from"])}, open(a.out, "w"), separators=(",", ":"))

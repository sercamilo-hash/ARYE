"""Draws a small invented floor as a PDF, in the office drawing style, and reads it back. Run: python3 -B test_read_drawing.py"""
import json, math, os, subprocess, sys, tempfile
import pymupdf

HERE = os.path.dirname(os.path.abspath(__file__)); S = 72 * .1875
WALL, WHITE, WET, GLASS, NAVY, GREY, BLACK = (.23,) * 3, (1, 1, 1), (.66, .74, .80), (.85, .94, 1), (.12, .23, .37), (.467,) * 3, (0, 0, 0)
# 30 x 40 ft, street below. One unit of 2 rooms at the street, a corridor, storage, a stair and an elevator behind.
UNIT, NET = (1, 1, 28, 20), 560


def draw(path, says=NET, street="bottom"):
    doc = pymupdf.open(); g = doc.new_page(width=900, height=700); R = lambda x, y, w, d: (x, y, w, d)
    P = {"bottom": lambda x, y: pymupdf.Point(60 + x * S, 640 - y * S), "right": lambda x, y: pymupdf.Point(700 - y * S, 600 - x * S)}[street]
    def rect(q, fill=None, line=None, w=0.5):
        x, y, a, b = q; s = g.new_shape(); s.draw_rect(pymupdf.Rect(P(x, y), P(x + a, y + b)).normalize()); s.finish(fill=fill, color=line, width=w); s.commit()
    def path_(pts, w, c=BLACK):
        s = g.new_shape(); s.draw_polyline([P(*p) for p in pts]); s.finish(color=c, width=w, closePath=False); s.commit()
    def word(x, y, t, c=BLACK): g.insert_text(P(x, y), t, fontsize=5, color=c)
    rect((0, 0, 30, 40), WALL); rect(UNIT, WHITE); rect((1, 22, 14, 6), WHITE); rect((1, 29, 14, 10), WHITE); rect((16, 22, 13, 8), WHITE)
    rect((16, 31, 7, 8), WHITE); rect((16, 31, 7, 8), None, BLACK); word(3, 25, "CORRIDOR"); word(3, 34, "STORAGE"); word(18, 26, "STAIR")
    rect((15, 1, .3, 6), WALL); rect((15, 10, .3, 11), WALL); word(4, 12, "LIVING / KITCHEN"); word(20, 5, "BEDROOM")       # partition with an opening of 3 ft
    rect((15.3, 13, 7, .3), WALL); rect((22.3, 13, .3, 2), WALL); rect((22.3, 18, .3, 3), WALL); rect((15.3, 20, 7, 1), WET); word(16, 16, "BATH")
    for h, t, c in (((15.15, 7), (18.15, 7), (15.15, 10)), ((22.45, 15), (25.45, 15), (22.45, 18)), ((8, 21.5), (8, 18.5), (11, 21.5))):
        path_([h, t], 1.5); path_([(h[0] + (t[0] - h[0]) * math.cos(k * math.pi / 60) + (c[0] - h[0]) * math.sin(k * math.pi / 60), h[1] + (t[1] - h[1]) * math.cos(k * math.pi / 60) + (c[1] - h[1]) * math.sin(k * math.pi / 60)) for k in range(31)], .4)
    rect((4, 0, 6, 1), GLASS); rect((20, 0, 5, 1), GLASS); path_([(2, 3), (7, 3), (7, 6), (2, 6), (2, 3)], .5, GREY)
    rect((5, 8, 9, 3), NAVY); word(5.3, 10.6, "UNIT A", WHITE); word(8, 10.1, "1BR", WHITE); word(11, 10.6, f"{says} SF net", WHITE); doc.save(path)


def draw_color(path, says=NET, street="bottom"):
    """The same floor in the second style: units in the colour of their type, and gaps painted white over the walls."""
    doc = pymupdf.open(); g = doc.new_page(width=900, height=700); P = lambda x, y: pymupdf.Point(60 + x * S, 640 - y * S)
    ink, wet, tag, pale, step = (.122, .165, .216), (.561, .639, .722), (.11, .239, .388), (.86, .92, .97), (.945,) * 3
    def rect(q, fill=None, line=None, w=0.5, quad=False):
        x, y, a, b = q; s = g.new_shape(); r = pymupdf.Rect(P(x, y), P(x + a, y + b)).normalize(); s.draw_quad(r.quad) if quad else s.draw_rect(r); s.finish(fill=fill, color=line, width=w); s.commit()
    def path_(pts, w, c=ink):
        s = g.new_shape(); s.draw_polyline([P(*p) for p in pts]); s.finish(color=c, width=w, closePath=False); s.commit()
    def word(x, y, t, c=ink): g.insert_text(P(x, y), t, fontsize=5, color=c)
    rect((0, 0, 30, 40), ink); rect(UNIT, pale); rect((1, 22, 14, 6), WHITE); rect((1, 29, 14, 10), WHITE); rect((16, 22, 13, 8), step); rect((16, 31, 7, 8), WHITE)
    word(3, 25, "CORRIDOR"); word(3, 34, "STORAGE"); word(18, 26, "SCISSOR STAIR"); word(17, 35, "ELEV. 1")
    rect((15, 1, .3, 20), ink); rect((15.3, 13, 7, .3), ink); rect((22.3, 13, .3, 8), ink); rect((15.3, 20, 7, 1), wet); word(4, 12, "LIVING / KITCHEN"); word(20, 5, "BEDROOM"); word(16, 16, "BATH")
    rect((15, 7, .3, 3), WHITE); rect((22.3, 15, .3, 3), WHITE)   # the openings are painted over whole walls
    for h, t, c in (((15.15, 7), (18.15, 7), (15.15, 10)), ((22.45, 15), (25.45, 15), (22.45, 18)), ((8, 21.5), (8, 18.5), (11, 21.5))):
        path_([h, t], 2.16); path_([(h[0] + (t[0] - h[0]) * math.cos(k * math.pi / 60) + (c[0] - h[0]) * math.sin(k * math.pi / 60), h[1] + (t[1] - h[1]) * math.cos(k * math.pi / 60) + (c[1] - h[1]) * math.sin(k * math.pi / 60)) for k in range(31)], .54)
    rect((4, .2, 6, .6), None, ink, 1, True); rect((20, .2, 5, .6), None, ink, 1, True); path_([(2, 3), (7, 3), (7, 6), (2, 6), (2, 3)], .5, (.435, .467, .502))
    rect((5, 8, 9, 3), tag); word(5.3, 10.6, "UNIT A", WHITE); word(8, 10.1, "1BR", WHITE); word(11, 10.6, f"{says} SF net", WHITE); doc.save(path)


def draw_rooms(path, says=553, street="bottom"):
    """The third style: every room painted over a dark unit, and a blue line on the walls that can have windows. The street wall is thick."""
    doc = pymupdf.open(); g = doc.new_page(width=900, height=700); P = lambda x, y: pymupdf.Point(60 + x * S, 640 - y * S); dark, body, pale, blue = (.133,) * 3, (.227,) * 3, (.77, .86, .95), (.184, .525, .878)
    def rect(q, fill, line=None, w=0):
        x, y, a, b = q; s = g.new_shape(); s.draw_rect(pymupdf.Rect(P(x, y), P(x + a, y + b)).normalize()); s.finish(fill=fill, color=line, width=w); s.commit()
    def line(a, b, c, w):
        s = g.new_shape(); s.draw_line(P(*a), P(*b)); s.finish(color=c, width=w, closePath=False); s.commit()
    def word(x, y, t): g.insert_text(P(x, y), t, fontsize=4)
    rect((0, 0, 30, 40), dark); line((.5, .5), (29.5, .5), blue, 5.2); rect((1, 22, 14, 6), WHITE); rect((1, 29, 14, 10), (.867,) * 3); word(3, 34, "STORAGE")
    rect((16, 22, 13, 8), WHITE); line((16, 26), (29, 26), BLACK, 4.5); rect((16, 31, 7, 8), WHITE); line((16, 31), (23, 39), BLACK, .67); line((16, 39), (23, 31), BLACK, .67)
    rect((1, 1.25, 28, 19.75), body)
    for q in ((1, 1.25, 14, 19.75), (15.3, 1.25, 13.7, 11.75), (15.3, 13.3, 7, 7.7), (22.6, 13.3, 6.4, 7.7)): rect(q, pale)
    word(3, 6, "LIVING, KITCHEN"); word(3, 4, f"1 BR, {says} SF"); word(20, 5, "BEDROOM"); word(16, 16, "BATH"); word(24, 16, "CLOSET"); rect((3, 14, 5, 3), WHITE, BLACK, 1)
    for tip, h, shut in (((18.15, 7), (15.15, 7), (15.15, 10)), ((18.6, 16), (15.15, 16), (15.15, 19)), ((8, 18.5), (8, 21.5), (11, 21.5))): line(shut, h, WHITE, 3.78); line(tip, h, BLACK, 1.5)
    doc.save(path)


def read(t, *a, how=draw, **k):
    p, o = os.path.join(t, "a.pdf"), os.path.join(t, "o.json"); how(p, *a, **k)
    r = subprocess.run([sys.executable, "-I", os.path.join(HERE, "read_drawing.py"), p, o, "1:1-3", "--street", k.get("street", "bottom"), "--use", "storage=amenity"], capture_output=True, text=True)
    return r, json.load(open(o))["floors"][0] if r.returncode == 0 else None


near = lambda a, b, e=.15: abs(a - b) <= e
with tempfile.TemporaryDirectory() as t:
    for street, how in (("bottom", draw), ("right", draw), ("bottom", draw_color)):
        r, F = read(t, street=street, how=how); assert F, r.stderr; u = F["units"][0]
        assert (F["from"], F["to"]) == (1, 3) and near(F["gross"], 1200, .5), F["gross"]
        assert "Every unit has the area of its label" in r.stdout, r.stdout
        assert (u["id"], u["type"]) == ("A", "br1") and near(u["net"], NET, 1) and u["sides"][0] == "S", u["net"]
        assert near(min(p[0] for p in u["outline"]), 0) and near(max(p[0] for p in u["outline"]), 30) and near(max(p[1] for p in u["outline"]), 21.5), u["outline"]
        R = {q["name"]: q for q in u["rooms"]}; assert {"Bedroom", "Bath", "Living / Kitchen"} <= set(R), list(R)
        assert R["Bath"]["kind"] == "bath" and near(R["Bath"]["net"], 7 * 6.7, 3), R["Bath"]["net"]
        assert len(u["doors"]) == 3 and near(u["door"][0], 9.5, .3) and near(u["door"][1], 21.5, .3), u["door"]
        assert len(u["windows"]) == 2 and len(u["things"]) == 1 and len(u["wet"]) == 1 and len(u["walls"]) >= 3
        assert [c["kind"] for c in F["cores"]] == ["stair", "lift"] and near(F["corridor"][0]["net"], 84, 1), (F["cores"], F["corridor"], F["rooms"])
        assert [(q["name"], q["use"]) for q in F["rooms"]] == [("Storage", "amenity")]
        assert {w["kind"] for w in F["walls"]} == {"core", "corridor", "unit"} or {w["kind"] for w in F["walls"]} == {"core", "corridor"}
    for how in (draw, draw_color):
        r, F = read(t, says=700, how=how); assert r.returncode and "Unit A" in r.stderr, "a label that does not match its shape has to stop"
    r, F = read(t, how=draw_rooms); assert F, r.stderr; u = F["units"][0]; R = {q["name"]: q for q in u["rooms"]}
    assert near(F["gross"], 1200, .5) and u["type"] == "br1" and near(u["net"], 553, 1) and "Every unit has the area of its label" in r.stdout, r.stdout
    assert {"Bedroom", "Bath", "Living, kitchen", "Closet"} <= set(R) and near(R["Bedroom"]["net"], 13.7 * 11.75, 3), {k: q["net"] for k, q in R.items()}
    assert [c["kind"] for c in F["cores"]] == ["stair", "lift"] and [q["name"] for q in F["rooms"]] == ["Storage"], (F["cores"], F["rooms"])
    assert u["sides"] == "S" and len(u["windows"]) == 2 and near(u["front"], 30, 1.5), (u["sides"], u["windows"], u["front"])  # also through a thick wall
    r, F = read(t, says=700, how=draw_rooms); assert r.returncode and "Unit A" in r.stderr, r.stderr
print("read_drawing: ok")

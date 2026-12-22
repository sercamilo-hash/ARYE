import unittest

from fetch_lot import build, clean, width_of


def lot(name, x, y, w, d, floors=0):
    return {"id": name, "name": name, "ring": [(x, y), (x + w, y), (x + w, y + d), (x, y + d)], "recorded_area": w * d, "floors": floors, "districts": ["R7A"]}


class LotFileTest(unittest.TestCase):
    def setUp(self):
        lots = [lot("a", 1000, 500, 100, 100), lot("b", 1100, 500, 50, 100, floors=4), lot("c", 1000, 600, 150, 100)]
        shape = lots[1]["ring"]
        streets = [{"name": "South", "width": 60, "segments": [((900, 470), (1300, 470))]}, {"name": "West", "width": 80, "segments": [((960, 300), (960, 800))]}]
        self.site = build("a", lots, {"b": [{"ring": shape, "height": 0}], "c": [{"ring": lots[2]["ring"], "height": 52.5}]}, streets)
        self.lots = {l["id"]: l for l in self.site["lots"]}

    def test_only_sides_without_a_neighbour_are_streets(self):
        self.assertEqual({(s["edge"], s["name"]) for s in self.lots["a"]["streets"]}, {(0, "South"), (3, "West")})

    def test_measured_and_estimated_heights_are_told_apart(self):
        self.assertEqual([(b["height"], b["height_source"]) for b in self.lots["b"]["buildings"] + self.lots["c"]["buildings"]], [(40, "estimated"), (52.5, "measured")])

    def test_first_corner_is_the_origin(self):
        self.assertEqual(self.lots["a"]["ring"][0], [0, 0])

    def test_clean_removes_repeated_and_straight_points(self):
        self.assertEqual(len(clean([(0, 0), (0, 10), (10, 10), (10, 0), (5, 0), (0, 0)])), 4)

    def test_unclear_street_width_stays_missing(self):
        self.assertEqual((width_of("60"), width_of("60-80"), width_of("varies"), width_of(None)), (60, 0, 0, 0))


if __name__ == "__main__":
    unittest.main()

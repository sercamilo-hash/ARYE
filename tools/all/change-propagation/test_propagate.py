import copy
import unittest

from propagate import affected, load, problems


class PropagationTest(unittest.TestCase):
    def setUp(self):
        self.p = load()

    def ids(self, key):
        return [s for s, _ in affected(self.p, key)]

    def test_process_is_consistent(self):
        self.assertEqual(problems(self.p), [])

    def test_moving_the_core_keeps_zoning_and_mix(self):
        self.assertEqual(self.ids("cores"), ["blocking", "massing", "types", "plans", "pyrevit"])

    def test_changing_the_mix_keeps_the_concept(self):
        self.assertEqual(self.ids("unit_mix"), ["blocking", "massing", "types", "plans", "pyrevit"])

    def test_lot_area_reaches_the_end(self):
        self.assertEqual(self.ids("lot_area"),
                         ["zoning", "rules", "feasibility", "concept", "mix", "blocking", "massing", "types", "plans", "pyrevit"])

    def test_last_value_affects_nothing(self):
        self.assertEqual(self.ids("model"), [])

    def test_reading_ahead_is_an_error(self):
        broken = copy.deepcopy(self.p)
        broken["stages"][0]["reads"].append("unit_mix")
        self.assertTrue(problems(broken))


if __name__ == "__main__":
    unittest.main()

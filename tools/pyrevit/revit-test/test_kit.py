"""Usage: python3 test_kit.py   Builds the kit and runs its test against the imitation of Revit."""
import json
import os
import subprocess
import sys
import tempfile
import unittest
import zipfile

sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, "LotToRevit.extension", "lib"), os.path.join(HERE, "..", "..", "all", "macro-artifact")]
import lot_to_revit_test as T  # noqa: E402
import test_apply_stage as fake  # noqa: E402


class Kit(unittest.TestCase):
    def setUp(self):
        fake.fake_api()
        self.dir = tempfile.TemporaryDirectory()
        self.addCleanup(self.dir.cleanup)
        path = os.path.join(self.dir.name, "kit.zip")
        subprocess.run(["node", os.path.join(HERE, "build_kit.js"), path], check=True, capture_output=True)
        with zipfile.ZipFile(path) as z:
            z.extractall(self.dir.name)
        self.sample = os.path.join(self.dir.name, "LotToRevit.extension", "lib", "sample")

    def test_the_four_steps_pass(self):
        passed, lines = T.run(fake.Doc(), self.sample, T.load(self.sample))
        self.assertTrue(passed, "\n".join(lines))

    def test_a_wrong_result_is_reported(self):
        want = T.load(self.sample)
        want["after_second"]["area"] += 1
        passed, lines = T.run(fake.Doc(), self.sample, want)
        self.assertFalse(passed)
        self.assertEqual(len([x for x in lines if x.startswith("FAIL")]), 1)


if __name__ == "__main__":
    unittest.main()

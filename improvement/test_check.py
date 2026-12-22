"""Each rule of the gate must catch the mistake it exists for."""
import shutil
import tempfile
import unittest
from pathlib import Path

from check import check

REPO = Path(__file__).resolve().parent.parent


class GateTest(unittest.TestCase):
    def setUp(self):
        self.root = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.root)
        shutil.copytree(REPO / ".claude", self.root / ".claude")
        (self.root / "improvement").mkdir()
        shutil.copy(REPO / "improvement/log.md", self.root / "improvement")
        self.log = self.root / "improvement/log.md"

    def assertCaught(self, text):
        self.assertTrue(any(text in e for e in check(self.root)), check(self.root))

    def add(self, line):
        self.log.write_text(self.log.read_text(encoding="utf-8") + line + "\n", encoding="utf-8")

    def test_clean_repo_passes(self):
        self.assertEqual(check(self.root), [])

    def test_lesson_without_evidence(self):
        self.add("| L90 | x |  | code | 1 | proposed |")
        self.assertCaught("no evidence")

    def test_duplicated_id(self):
        self.add("| L01 | x | y | code | 1 | proposed |")
        self.assertCaught("duplicated id")

    def test_unknown_state(self):
        self.add("| L90 | x | y | code | 1 | done |")
        self.assertCaught("unknown state")

    def test_private_data(self):
        for text, label in (("a.b@example.com", "email"), ("3012345678", "BBL"),
                            ("123 Example Street", "street address"),
                            ("12-34 East Example Ave", "street address")):
            with self.subTest(text):
                (self.root / "note.md").write_text(text, encoding="utf-8")
                self.assertCaught(label)

    def test_page_changed_after_its_critique(self):
        source = self.root / "tools/all/macro-artifact/src"
        source.mkdir(parents=True)
        (source / "shell.html").write_text("new", encoding="utf-8")
        self.assertCaught("critique-artifact")

    def test_judges_cannot_edit(self):
        for name in ("quality-control", "architect-critic", "measurer", "zoning-intake"):
            with self.subTest(name):
                path = self.root / f".claude/agents/{name}.md"
                original = path.read_text(encoding="utf-8")
                path.write_text(original.replace("tools: Read", "tools: Edit, Read"), encoding="utf-8")
                self.assertCaught(f"{name} must list")
                path.write_text(original, encoding="utf-8")

    def test_stage_with_unknown_role(self):
        (self.root / "process").mkdir()
        (self.root / "process/stages.json").write_text('{"stages":[{"id":"x","roles":["nobody"]}]}', encoding="utf-8")
        self.assertCaught("role 'nobody'")

    def test_agent_name_mismatch(self):
        (self.root / ".claude/agents/other.md").write_text("---\nname: x\ndescription: y\n---\n", encoding="utf-8")
        self.assertCaught("name must be 'other'")

    def test_tool_needs_run_instructions_and_a_real_stage(self):
        tool = self.root / "tools/nowhere/thing"
        tool.mkdir(parents=True)
        (tool / "README.md").write_text("# Thing\nDoes it.\n\n## Run it\n\n## Tested\nno\n", encoding="utf-8")
        self.assertCaught("'nowhere' is not a stage")
        self.assertCaught("'Run it' is missing or empty")
        self.assertCaught("'If it fails' is missing or empty")
        self.assertCaught("out of date")

    def test_key_is_caught(self):
        (self.root / "x.py").write_text("k = 'ghp_" + "a" * 30 + "'", encoding="utf-8")
        self.assertCaught("possible key")


if __name__ == "__main__":
    unittest.main()

import csv
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
import visuals


class VisualReview(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.work = Path(temp.name)
        self.project = self.work / "story"
        self.project.mkdir()
        self.sheet = self.project / "visuals.csv"
        self.history = self.work / "cast-history.csv"
        (self.project / "shots.csv").write_text("id,place\nS1,office\nS4,lobby\n", encoding="utf-8-sig")
        self.role = dict(id="V1", kind="ordinary", subject="Clerk", design="clerk-01", shots="S1 S4",
                         reference="黑色短发, round chin", review="S4 matches S1", reason="")

    def write(self, *changes):
        with self.sheet.open("w", encoding="utf-8-sig", newline="") as stream:
            writer = csv.DictWriter(stream, fieldnames=self.role)
            writer.writeheader()
            for change in changes:
                writer.writerow({**self.role, **change})

    def cli(self, *options):
        return subprocess.run([sys.executable, ROOT / "scripts/visuals.py", self.project, *options],
                              text=True, capture_output=True)

    def test_legacy_and_empty(self):
        self.assertEqual(visuals.review(self.project), [])
        self.assertNotEqual(self.cli("--remember-cast").returncode, 0)
        self.write()
        self.assertTrue(visuals.review(self.project))
        self.assertFalse(self.history.exists())

    def test_fields_and_shots(self):
        self.write(dict(shots="S1 S99", reference="", review=" Pending "),
                   dict(kind="other", subject="", design="", shots="", review=""))
        notes = "\n".join(visuals.review(self.project))
        for item in ("row 2", "V1", "unknown shot S99", "missing reference", "review pending",
                     "row 3", "duplicate id", "unknown kind", "missing subject", "missing design",
                     "missing shots", "missing review"):
            self.assertIn(item, notes)

    def test_real_portraits_need_a_photo_date_and_source(self):
        for ref, hint in [("previous cartoon.mp4", "recent real photo"),
                          ("https://example.org/2026-01-15/event", "capture date"),
                          ("photo=2026-02-30 art/person.jpg", "invalid photo"),
                          ("photo=2026-01-15", "photo source"),
                          ("photo=2026-01-15 old-film.mp4", "photo source")]:
            with self.subTest(reference=ref):
                self.write(dict(kind="real", reference=ref))
                self.assertIn(hint, " ".join(visuals.review(self.project)))

    def test_multiple_dated_real_photo_sources(self):
        self.write(dict(kind="real", reference="photo=2026-01-11 art/press photo.webp | "
                                               "photo=2026-01-12 https://example.org/event"))
        self.assertEqual(visuals.review(self.project), [])
        self.assertEqual(visuals.remember_cast(self.project), 0)

    def test_bad_csv(self):
        for data in ("id,kind\nV1,real\n", ",".join(self.role) + "\nV1,ordinary\n",
                     ",".join(self.role) + '\nV1,"bad quote'):
            with self.subTest(data=data):
                self.sheet.write_text(data, encoding="utf-8")
                self.assertIn("visuals.csv", " ".join(visuals.review(self.project)))
                with self.assertRaises(ValueError):
                    visuals.remember_cast(self.project)
        self.assertFalse(self.history.exists())

    def test_bundled_and_local_reuse(self):
        self.write(dict(design="studio-sales-v1"))
        self.assertIn("Salesman", " ".join(visuals.review(self.project, self.work / "elsewhere.csv")))
        self.write(dict(design="studio-sales-v1", reason="Approved reprise in a flashback"))
        self.assertEqual(visuals.review(self.project), [])
        self.write({}, dict(id="V2", subject="Customer", design="CLERK-01"))
        self.assertIn("V1", " ".join(visuals.review(self.project)))
        self.assertNotEqual(self.cli("--remember-cast").returncode, 0)
        self.assertFalse(self.history.exists())

    def test_justified_second_role_stays_valid_after_registration(self):
        self.write({}, dict(id="V2", subject="Twin", reason="The clerk's identical twin"))
        self.assertEqual(visuals.remember_cast(self.project), 2)
        self.assertEqual(visuals.remember_cast(self.project), 0)

    def test_same_episode_exemption_only_for_same_role(self):
        self.write({})
        self.assertEqual(visuals.remember_cast(self.project), 1)
        self.assertEqual(visuals.review(self.project), [])
        self.write(dict(subject="Guard"))
        self.assertIn("Clerk", " ".join(visuals.review(self.project)))
        self.write({})
        other = self.project.rename(self.work / "sequel")
        self.assertIn("story", " ".join(visuals.review(other)))
        self.assertEqual(visuals.review(other, self.work / "another.csv"), [])

    def test_append_preserves_history_and_deduplicates(self):
        before = "episode,role,design,features\nfirst,Coach,coach-01,blue hat".encode("utf-8-sig")
        self.history.write_bytes(before)
        guest = dict(id="V2", subject="Coach", kind="recurring", design="coach-01")
        self.write({}, guest)
        self.assertIn("reason", " ".join(visuals.review(self.project)))
        with self.assertRaises(ValueError):
            visuals.remember_cast(self.project)
        self.assertEqual(self.history.read_bytes(), before)
        guest["reason"] = "Same coach in the return game"
        others = [dict(id="V" + str(i), kind=k) for i, k in
                  enumerate(("real", "brand", "place", "prop", "motion"), 3)]
        others[0]["reference"] = "photo=2026-01-10 art/guest.jpg"
        self.write({}, guest, *others)
        self.assertEqual(visuals.remember_cast(self.project), 2)
        saved = self.history.read_bytes()
        self.assertTrue(saved.startswith(before))
        with self.history.open(encoding="utf-8-sig", newline="") as stream:
            rows = list(csv.DictReader(stream))
        self.assertEqual([r["role"] for r in rows], ["Coach", "Clerk", "Coach"])
        self.assertEqual(rows[1]["features"], self.role["reference"])
        self.write(dict(reference="Same clerk, new costume"), guest)
        self.assertEqual(visuals.remember_cast(self.project), 0)
        self.assertEqual(self.history.read_bytes(), saved)

    def test_cli_history_and_validation(self):
        channel = self.work / "shared" / "channel.csv"
        self.write(dict(review="pending"))
        result = self.cli("--history", channel, "--remember-cast")
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("pending", result.stderr)
        self.assertFalse(channel.exists())
        self.write({})
        self.assertEqual(self.cli("--history", channel).returncode, 0)
        self.assertFalse(channel.exists())
        self.assertEqual(self.cli("--history", channel, "--remember-cast").returncode, 0)
        self.assertIn("story,Clerk,clerk-01", channel.read_text(encoding="utf-8"))
        self.assertFalse(self.history.exists())
        self.write(dict(subject="Guard"))
        self.assertIn("Clerk", self.cli("--history", channel).stderr)

    def test_invalid_registry_is_untouched(self):
        self.write({})
        before = b"wrong,headers\n"
        self.history.write_bytes(before)
        with self.assertRaisesRegex(ValueError, "cast-history.csv"):
            visuals.remember_cast(self.project)
        self.assertEqual(self.history.read_bytes(), before)


if __name__ == "__main__":
    unittest.main()

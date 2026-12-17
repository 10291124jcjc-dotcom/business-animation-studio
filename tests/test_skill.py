import csv
from contextlib import redirect_stdout
import io
import json
from pathlib import Path
import re
import shutil
import sys
import tempfile
import unittest

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/"scripts"))
import episode
import reference
import check_media
import voices


class Studio(unittest.TestCase):
    def setUp(self):
        temp=tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.work=Path(temp.name)
        self.project=self.work/"plan"
        shutil.copytree(ROOT/"examples"/"plan",self.project)
        mute=redirect_stdout(io.StringIO())
        mute.__enter__()
        self.addCleanup(mute.__exit__,None,None,None)

    def test_new(self):
        episode.init(self.work/"new","Trial")
        for key in episode.TABLES:
            self.assertEqual(list(episode.rows(self.work/"new",key)),[])
        self.assertTrue((self.work/"new"/"takes").is_dir())
        with self.assertRaises(FileExistsError):
            episode.init(self.work/"new","No overwrite")

    def test_cast_warnings_in_build(self):
        sheet = self.project / "visuals.csv"
        sheet.write_text("id,kind,subject,design,shots,reference,review,reason\n"
                         "V1,ordinary,New reporter,studio-sales-v1,S1,sketch,pending,\n",
                         encoding="utf-8")
        report = episode.build(self.project)
        warnings = "\n".join(report["editorial_review"])
        self.assertIn("studio-sales-v1 reused", warnings)
        self.assertIn("review pending", warnings)
        self.assertEqual(report["lock_blockers"], [])

    def test_current_plan(self):
        report=episode.build(self.project,True)
        self.assertEqual((report["frames"],report["shots"],report["captions"]),(444,10,10))
        self.assertIn("S9 resembles S2",report["editorial_review"][0])
        f=self.project/"locked"/"captions.en.srt"
        self.assertEqual(f.read_text(encoding="utf-8").strip(),
                         (ROOT/"examples"/"customer"/"customer.en.srt").read_text(encoding="utf-8").strip())

    def test_voice(self):
        dest=self.work/"dry"
        voices.build(self.project,dest,444)
        self.assertEqual((dest/"cues.csv").read_bytes(),(self.project/"cues.csv").read_bytes())
        self.assertEqual(len(json.loads((dest/"mouths.json").read_text())),444)
        self.assertEqual(json.loads((dest/"times.json").read_text(encoding="utf-8")),
                         json.loads((ROOT/"examples"/"customer"/"times.json").read_text(encoding="utf-8")))
        with self.assertRaises(ValueError):
            voices.build(self.project,self.work/"bad",390)

    def test_draft(self):
        p=self.project/"cues.csv"
        p.write_bytes(p.read_bytes().replace(b"measured",b"draft",1))
        episode.build(self.project)
        self.assertFalse((self.project/"draft"/"captions.en.srt").exists())
        with self.assertRaises(ValueError):
            episode.build(self.project,True)

    def test_bad_frames(self):
        p=self.project/"shots.csv"
        p.write_bytes(p.read_bytes().replace(b"S2,53,",b"S2,54,"))
        with self.assertRaises(ValueError):
            episode.build(self.project,True)

    def test_missing_evidence(self):
        p=self.project/"cues.csv"
        p.write_bytes(p.read_bytes().replace(b"E3",b"E99",1))
        with self.assertRaises(ValueError):
            episode.build(self.project,True)

    def test_srt(self):
        p=self.work/"invalid.srt"
        p.write_text("1\n00:00:01,000 --> 00:00:02,000\nGo\n\n2\n00:00:01,750 --> 00:00:02,800\nToo late.\n")
        r={"blockers":[],"review":[],"media":{"video_seconds":2.1}}
        check_media.captions(p,r)
        self.assertEqual(len(r["blockers"]),2)

    def test_reference(self):
        self.assertEqual(len(list(reference.index())),13+177)
        self.assertIn(reference.digest(reference.REF/"buffett.en.srt"),(reference.REF/"SHA256SUMS").read_text())
        r={"blockers":[],"review":[],"media":{"video_seconds":762.25}}
        check_media.captions(reference.REF/"buffett.en.srt",r)
        self.assertFalse(r["blockers"])
        self.assertEqual(r["subtitles"]["blocks"],278)

    def test_docs(self):
        doc=(ROOT/"SKILL.md").read_text(encoding="utf-8")
        self.assertTrue(doc.startswith("---\nname: business-animation-studio\ndescription:"))
        for d in [ROOT/"README.md",ROOT/"SKILL.md",*(ROOT/"references").rglob("*.md")]:
            for url in re.findall(r"\]\(([^)]+)\)",d.read_text(encoding="utf-8")):
                if not url.startswith("https://"):
                    self.assertTrue((d.parent/url).exists(),f"{d} links to missing {url}")


if __name__=="__main__":
    unittest.main()

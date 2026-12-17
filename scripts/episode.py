#!/usr/bin/env python3
"""Make a working folder, validate production decisions, then export measured cues."""
from pathlib import Path
import argparse
import csv
import json
import re
import shutil
import sys
from collections import Counter, defaultdict

if __package__:
    from . import visuals
else:
    import visuals

HERE = Path(__file__).resolve().parents[1]
TABLES = {
    "evidence": "id,kind,source,date,locator,claim_en,limit,checked",
    "beats": "id,question_en,answer_en,decision,consequence,payoff_shot",
    "assets": "id,name,rights,continuity",
    "shots": "id,in_frame,out_frame,beat,place,framing,action,before,after,trigger,sound,assets,return_reason,chapter_en",
    "cues": "id,in_ms,out_ms,speaker,en,evidence,timing",
    "repairs": "id,version,frame,symptom,change,retest"
}


def rows(folder, table):
    with (folder / (table + ".csv")).open(encoding="utf-8-sig", newline="") as f:
        read = csv.DictReader(f)
        if read.fieldnames != TABLES[table].split(","):
            raise ValueError("Wrong CSV header in " + table)
        seen = set()
        for line, row in enumerate(read, 2):
            if None in row or None in row.values():
                raise ValueError(f"{table}, row {line}: check commas and quoted fields")
            row = {k: v.strip() for k, v in row.items()}
            if not any(row.values()):
                continue
            ident = row["id"]
            if not re.fullmatch("[A-Za-z][A-Za-z0-9_-]*", ident) or ident in seen:
                raise ValueError(f"{table}, row {line}: invalid or duplicate id {ident}")
            seen.add(ident)
            yield row


def stamp(ms):
    s, m = divmod(ms, 1000)
    return f"{s//3600:02d}:{s//60%60:02d}:{s%60:02d},{m:03d}"


def init(path, title):
    shutil.copytree(HERE / "assets/template", path)
    for d in ("renders", "audio", "art", "review", "takes"):
        (path / d).mkdir()
    if title:
        (path / "title.txt").write_text(title.strip() + "\n", encoding="utf-8")
    print("Created", path)


def build(root, lock=False, output=None):
    out = output or root / ("locked" if lock else "draft")
    data = {k: list(rows(root, k)) for k in TABLES}
    by = {k: {r["id"]: r for r in tab} for k, tab in data.items()}
    shots, cues = data["shots"], data["cues"]
    issues, review, chapters = [], [], []
    if not shots or not cues:
        raise ValueError("Supply shots and cues. Do not invent speech timings before a read.")
    uses = defaultdict(list)
    for t in ("beats", "evidence", "assets", "shots", "cues"):
        for r in data[t]:
            for k, v in r.items():
                if not v and k not in {"chapter_en", "return_reason"}:
                    issues.append(f"{r['id']}: missing {k}")
    for e in data["evidence"]:
        if e["kind"] not in ("fact", "claim", "estimate", "example", "drama"):
            issues.append(e["id"] + ": unknown evidence kind")
        if e["checked"] != "yes":
            issues.append(e["id"] + ": unchecked evidence or math")
    for a in data["assets"]:
        if a["rights"] not in ("own", "licensed", "supplied", "public-domain"):
            issues.append(a["id"] + ": unresolved asset rights")
    for q in data["beats"]:
        pay = by["shots"].get(q["payoff_shot"])
        if not pay:
            issues.append(q["id"] + ": no payoff shot")
    end = 0
    for shot in shots:
        i = shot["id"]
        a, b = int(shot["in_frame"]), int(shot["out_frame"])
        if a != end or b <= a:
            raise ValueError(f"{i}: continuous frames required. Expected start {end}, got [{a},{b})")
        end = b
        if shot["beat"] not in by["beats"]:
            issues.append(i + ": unknown beat")
        for asset in shot["assets"].split():
            if asset not in by["assets"]:
                issues.append(f"{i}: unknown asset {asset}")
        if shot["before"] == shot["after"]:
            review.append(i + ": same before and after")
        key = tuple(shot[k].casefold() for k in ("place", "framing", "action"))
        if uses[key]:
            review.append(f"{i} resembles {uses[key][-1]} — " + (shot["return_reason"] or "justify return or restage"))
        uses[key].append(i)
        if shot["chapter_en"]:
            chapters.append([a, shot["chapter_en"]])
    if not chapters or chapters[0][0] != 0:
        review.append("No chapter at frame zero")
    run_ends = [s["action"].casefold() for s in shots]
    for j in range(2, len(shots)):
        if len(set(run_ends[j-2:j+1])) == 1:
            review.append(shots[j]["id"] + ": same action three shots in a row")
    previous = 0
    srt, spoken = [], []
    for j, c in enumerate(cues, 1):
        i = c["id"]
        start, stop = int(c["in_ms"]), int(c["out_ms"])
        if start < previous or stop <= start or stop > round(end*1000/24):
            raise ValueError(i + ": overlapping, out of range, or invalid time")
        previous = stop
        if c["timing"] != "measured":
            issues.append(i + ": provisional voice timing")
        for eid in c["evidence"].split():
            if eid not in by["evidence"]:
                issues.append(f"{i}: unknown evidence {eid}")
        body = c["en"].replace("|", "\n")
        if "-->" in body or any(not line.strip() for line in body.split("\n")):
            raise ValueError(i + ": invalid caption")
        srt.append(f"{j}\n{stamp(start)} --> {stamp(stop)}\n{body}\n")
        spoken.append(body.replace("\n", " "))
    for row in data["repairs"]:
        if not row["retest"]:
            review.append(row["id"] + ": retest pending")
    review.extend(visuals.review(root))
    summary = dict(fps=24, frames=end, seconds=end/24, shots=len(shots), captions=len(cues),
                   speech_by_cue_count=Counter(c["speaker"] for c in cues),
                   lock_blockers=issues, editorial_review=review)
    print(json.dumps(summary, ensure_ascii=False, indent=2))
    if lock and issues:
        raise ValueError("Cannot lock. Resolve lock_blockers first. Discard obsolete exports.")
    if out.exists() and any(out.iterdir()):
        raise ValueError("Choose a fresh --out folder to preserve prior exports")
    out.mkdir(parents=True, exist_ok=True)
    def save(name, text):
        (out / name).write_text(text + "\n", encoding="utf-8")
    save("report.json", json.dumps(summary, indent=2, ensure_ascii=False))
    save("spoken.en.txt", "\n".join(spoken))
    save("read.en.txt", "\n".join(f"{c['speaker']}  {t}" for c, t in zip(cues, spoken)))
    save("timeline.json", json.dumps({"fps": 24, "frames": end, "locked": lock, "chapters": chapters,
                                      "shots": shots, "cues": cues}, ensure_ascii=False, indent=2))
    if lock:
        save("captions.en.srt", "\n".join(srt).rstrip())
        save("chapters.txt", "\n".join(f"{f//1440:02d}:{f//24%60:02d} {n}" for f,n in chapters))
    return summary


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="cmd", required=True)
    add = sub.add_parser("new")
    add.add_argument("folder", type=Path)
    add.add_argument("--title")
    run = sub.add_parser("build")
    run.add_argument("folder", type=Path)
    run.add_argument("--lock", action="store_true", help="require reviewed sources, rights and measured timing")
    run.add_argument("--out", type=Path)
    args = parser.parse_args()
    try:
        if args.cmd == "new":
            init(args.folder, args.title)
        else:
            build(args.folder, args.lock, args.out)
    except (ValueError, OSError, csv.Error) as exc:
        sys.exit(str(exc))


if __name__ == "__main__":
    main()

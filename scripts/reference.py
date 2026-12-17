#!/usr/bin/env python3
"""Check the original reference file and optionally seek to a chapter or visual sample."""
import argparse
import csv
import hashlib
from pathlib import Path
import subprocess
import sys

REF = Path(__file__).resolve().parents[1]/"references"/"buffett"


def digest(file):
    h=hashlib.sha256()
    with file.open("rb") as f:
        for data in iter(lambda:f.read(1024*1024), b""):
            h.update(data)
    return h.hexdigest()


def index():
    with (REF/"chapters.csv").open(encoding="utf-8",newline="") as f:
        for n,c in enumerate(csv.DictReader(f),1):
            yield f"CH{n:02}",float(c["start_s"]),c["title"]
    with (REF/"visual-index.csv").open(encoding="utf-8-sig",newline="") as f:
        for row in csv.DictReader(f):
            m,s=row["代表帧"].split(":")
            yield row["画面段"],int(m)*60+float(s),row["所见变化"]


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("movie",nargs="?",type=Path,default=REF/"Buffett-1080p.mp4")
    p.add_argument("--find",help="search chapter and scene notes without the MP4")
    p.add_argument("--at",help="chapter or visual ID, e.g. B006 or CH08")
    p.add_argument("--still",type=Path,help="an unused .jpg path for --at")
    a=p.parse_args()
    if a.find:
        for key,t,title in index():
            if a.find.casefold() in (key+title).casefold():
                print(f"{key}  {t:07.3f}  {title}")
        return
    if not a.movie.is_file():
        sys.exit("Provide the original Buffett-1080p.mp4 or put it in references/buffett/.")
    for line in (REF/"SHA256SUMS").read_text(encoding="utf-8").splitlines():
        expected,filename=line.split()
        target=a.movie if filename=="Buffett-1080p.mp4" else REF/filename
        if digest(target)!=expected:
            sys.exit("SHA-256 mismatch: "+target.name)
        print("OK",target.name,expected)
    if bool(a.at)!=bool(a.still):
        p.error("Use --at with --still")
    if a.at:
        point=next((row for row in index() if row[0]==a.at.upper()),None)
        if not point or a.still.suffix.lower()!=".jpg" or a.still.exists():
            p.error("Use a valid ID and an unused .jpg file")
        print(*point)
        subprocess.run(["ffmpeg","-nostdin","-v","error","-n","-ss",str(point[1]),"-i",
                        str(a.movie.resolve()),"-frames:v","1","-q:v","2",str(a.still.resolve())],check=True)
        if not a.still.stat().st_size:
            sys.exit("No picture at this point")


if __name__=="__main__":
    main()

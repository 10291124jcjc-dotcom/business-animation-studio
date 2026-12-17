#!/usr/bin/env python3
"""Mux a locked picture (one file or one H.264 MP4 per shot), mix and subtitles at 24 fps."""
import argparse
from fractions import Fraction
import json
from pathlib import Path
import re
import shutil
import subprocess as sp
import sys
import tempfile


def info(file, kind):
    result = sp.check_output(["ffprobe", "-v", "error", "-select_streams", kind+":0",
                              "-show_streams","-show_data_hash","sha256","-of","json",str(file.resolve())])
    items = json.loads(result)["streams"]
    if not items:
        raise ValueError(f"No {kind} stream in {file.name}")
    return items[0]


def verify_movie(path, frames):
    v=info(path,"v")
    if any(Fraction(v[k])!=24 for k in ("avg_frame_rate","r_frame_rate")) or int(v["nb_frames"])!=frames:
        raise ValueError(f"Check fps and frame count for {path.name}, expected {frames} at 24 fps")
    if v["codec_name"]!="h264" or v["pix_fmt"]!="yuv420p" or abs(float(v["duration"])-frames/24)>.002:
        raise ValueError("Supply constant 24 fps H.264 yuv420p with matching duration")
    return tuple(v.get(k) for k in ("width","height","time_base","profile","level","extradata_hash"))


def main():
    ap=argparse.ArgumentParser(description=__doc__)
    for arg in ["locked","picture","mix","output"]:
        ap.add_argument(arg,type=Path)
    a=ap.parse_args()
    if a.output.exists() or a.output.suffix.lower()!=".mp4":
        ap.error("Supply an unused .mp4 output path")
    tl=json.loads((a.locked/"timeline.json").read_text(encoding="utf-8"))
    if not tl.get("locked") or tl.get("fps")!=24:
        ap.error("Use a locked 24 fps timeline")
    frames=tl["frames"]
    captions=a.locked/"captions.en.srt"
    stream=info(a.mix,"a")
    if abs(float(stream["duration"])-frames/24)>.025:
        ap.error("Print the full mix to the exact picture duration, including tail")
    with tempfile.TemporaryDirectory(dir=a.output.parent) as tmp:
        work=Path(tmp).resolve()
        if a.picture.is_dir():
            lines=["ffconcat version 1.0"]
            prev=None
            total=0
            for shot in tl["shots"]:
                name=shot["id"]
                if not re.fullmatch("[A-Za-z][A-Za-z0-9_-]*",name):
                    raise ValueError("Invalid shot name")
                path=a.picture/(name+".mp4")
                size=int(shot["out_frame"])-int(shot["in_frame"])
                if int(shot["in_frame"])!=total or size<=0:
                    raise ValueError("Noncontiguous shot "+name)
                total+=size
                key=verify_movie(path,size)
                if prev and prev!=key:
                    raise ValueError("Encode every shot with identical settings: "+name)
                prev=key
                # Strip audio and use a fixed local basename for the concat manifest.
                sp.run(["ffmpeg","-v","error","-nostdin","-xerror","-i",str(path.resolve()),"-map","0:v:0",
                        "-c:v","copy","-map_chapters","-1",str(work/(name+".mp4"))],check=True)
                lines.extend([f"file '{name}.mp4'", f"duration {size/24:.9f}"])
            if total!=frames:
                raise ValueError("Timeline length mismatch")
            (work/"cuts.ffconcat").write_text("\n".join(lines)+"\n",encoding="utf-8")
            picture=["-f","concat","-safe","1","-i",str(work/"cuts.ffconcat")]
        else:
            verify_movie(a.picture,frames)
            picture=["-i",str(a.picture.resolve())]
        meta=[";FFMETADATA1"]
        chapters=tl["chapters"]
        for (start, label),(stop,_) in zip(chapters,chapters[1:]+[[frames,""]]):
            if "\n" in label or "\r" in label:
                raise ValueError("Multi-line chapter title")
            title=re.sub(r"([\\=;#])",r"\\\1",label)
            meta.extend(("[CHAPTER]","TIMEBASE=1/24",f"START={start}",f"END={stop}","title="+title))
        (work/"meta").write_text("\n".join(meta)+"\n",encoding="utf-8")
        mp4=work/"final-cut-temp.mp4"
        sp.run(["ffmpeg","-nostdin","-v","error","-xerror","-n",*picture,
                "-i",str(a.mix.resolve()),"-i",str(captions.resolve()),"-f","ffmetadata","-i",str(work/"meta"),
                "-map","0:v:0","-map","1:a:0","-map","2:s:0","-map_metadata","3","-map_chapters","3",
                "-c:v","copy","-c:a","aac","-b:a","224k","-ar","48000","-ac","2","-c:s","mov_text",
                "-metadata:s:s:0","language=eng","-metadata:s:a:0","language=eng","-disposition:s:0","0",
                "-movflags","+faststart",str(mp4)],check=True)
        verify_movie(mp4,frames)
        sp.run([sys.executable,str(Path(__file__).with_name("check_media.py")),str(mp4),str(captions)],check=True)
        shutil.move(str(mp4),str(a.output))
    print("Ready for review:",a.output)


if __name__=="__main__":
    try:
        main()
    except (ValueError, OSError, sp.CalledProcessError, KeyError) as exc:
        sys.exit("Finish failed: "+str(exc))

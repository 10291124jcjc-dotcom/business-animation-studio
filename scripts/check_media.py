#!/usr/bin/env python3
"""Audit a local MP4 + UTF-8 English SRT. Requires FFprobe. --deep adds FFmpeg.

Exit 0: checks passed, possibly with items for human review.
Exit 1: media/subtitle blockers. Exit 2: CLI, dependency or I/O error.
The thresholds below are editorial defaults, not platform requirements.
"""
import argparse
from fractions import Fraction
import json
from pathlib import Path
import re
import subprocess
import sys


def number(s):
    try:
        return float(Fraction(str(s)))
    except (ZeroDivisionError, ValueError, OverflowError):
        return 0.0


def run(cmd):
    return subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                          encoding="utf-8", errors="replace", stdin=subprocess.DEVNULL)


def probe(path, report, delivery):
    result = run(["ffprobe", "-v", "error", "-show_streams", "-show_format",
                  "-of", "json", str(path.resolve())])
    errors = report["blockers"]
    if result.returncode or result.stderr.strip():
        errors.append("FFprobe: " + (result.stderr.strip() or "invalid input")[-500:])
        return
    data = json.loads(result.stdout)
    streams = data.get("streams", [])
    streams = [s for s in streams if not s.get("disposition", {}).get("attached_pic")]
    selected = {}
    for kind in ("video", "audio"):
        usable = [s for s in streams if s.get("codec_type") == kind]
        if not usable:
            errors.append("Missing " + kind + " track")
            continue
        if len(usable) > 1:
            report["review"].append("Multiple %s tracks. Only the first was checked." % kind)
        selected[kind] = usable[0]
    if len(selected) != 2:
        return
    v, a = selected["video"], selected["audio"]
    width, height = v.get("width", 0), v.get("height", 0)
    fps = number(v.get("avg_frame_rate")) or number(v.get("r_frame_rate"))
    total = number(data["format"].get("duration"))
    vd, ad = number(v.get("duration")), number(a.get("duration"))
    offset = number(a.get("start_time")) - number(v.get("start_time"))
    report["media"] = dict(seconds=total, video_seconds=vd, audio_seconds=ad,
                           audio_offset_s=round(offset, 4), width=width, height=height,
                           fps=round(fps, 4), pixel_format=v.get("pix_fmt"),
                           video=v.get("codec_name"), audio=a.get("codec_name"),
                           hz=number(a.get("sample_rate")), channels=a.get("channels"))
    if min(width, height, fps, total, vd, ad, number(a.get("sample_rate")),
           a.get("channels", 0)) <= 0:
        errors.append("Invalid or missing dimensions, frame rate, audio parameters or duration")
    if delivery and (width, height) != (1920, 1080):
        errors.append("Delivery requires 1920x1080")
    if delivery and (v.get("codec_name"), a.get("codec_name"), v.get("pix_fmt")) != (
            "h264", "aac", "yuv420p"):
        report["review"].append("Check player compatibility. Reference is H.264 yuv420p + AAC.")
    if abs(fps - 24) > 0.05:
        report["review"].append("Frame rate differs from the reference 24 fps.")
    skew = max(abs(offset), abs(ad + offset - vd))
    if skew > 0.12:
        (errors if skew > 1.0 else report["review"]).append(
            "A/V start or end differs by %.3fs" % skew)
    if abs(total - vd) > 0.25:
        report["review"].append("Container length differs from video length. Check the last frame.")
    return v["index"], a["index"]


STAMP = r"(\d{2,}:[0-5]\d:[0-5]\d,\d{3})"
RANGE = re.compile(STAMP + r"[ \t]+-->[ \t]+" + STAMP)


def millis(stamp):
    h, m, s, ms = map(int, re.split("[:,]", stamp))
    return ((h * 60 + m) * 60 + s) * 1000 + ms


def captions(path, report):
    errors = report["blockers"]
    try:
        text = path.read_text(encoding="utf-8-sig").strip()
    except UnicodeDecodeError:
        errors.append("SRT must be UTF-8")
        return
    if not text:
        errors.append("Empty SRT")
        return
    bound = report.get("media", {}).get("video_seconds", 0) * 1000
    rows = re.split(r"\n(?:[ \t]*\n)+", text)
    previous = 0
    suggested = []
    for index, block in enumerate(rows, 1):
        lines = block.splitlines()
        label = "SRT #%d" % index
        match = RANGE.fullmatch(lines[1].strip()) if len(lines) > 2 else None
        if not lines[0].strip().isascii() or not lines[0].strip().isdigit() or not match:
            errors.append(label + " invalid ID, time range or missing text")
            continue
        if lines[0].strip() != str(index):
            errors.append(label + " expected sequential ID")
        body = [re.sub(r"<[^>]*>", "", line).strip() for line in lines[2:]]
        if not any(body) or any("-->" in line for line in body):
            errors.append(label + " empty text or missing blank separator")
        start, end = map(millis, match.groups())
        if end <= start or start < previous:
            errors.append(label + " nonpositive, overlapping or out of order")
        if bound and end > round(bound) + 1:
            errors.append(label + " ends beyond video")
        previous = end
        cps = len(" ".join(body)) * 1000 / max(1, end - start)
        if len(body) > 2 or max(map(len, body)) > 42 or cps > 21 or end - start < 700:
            suggested.append(dict(cue=index, at=match[1], lines=len(body),
                                  longest=max(map(len, body)), cps=round(cps, 1),
                                  seconds=(end-start)/1000))
    report["subtitles"] = dict(blocks=len(rows), last_end_s=previous/1000, review=suggested)
    if suggested:
        report["review"].append("%d captions to review (>2 lines, >42 chars/line, >21 cps or <0.7s)"
                                % len(suggested))


def inspect_log(log, report):
    """All intervals are in seconds. A hold or black title card may be intentional."""
    duration = report["media"]["video_seconds"]
    checks = {"black_s": [], "near_static_s": [], "silence_s": []}
    number_pat = r"(-?\d+(?:\.\d+)?(?:e[+-]?\d+)?)"
    for prefix, name in (("black", "black_s"), ("freeze", "near_static_s"),
                         ("silence", "silence_s")):
        start = None
        for event, sec in re.findall(prefix + r"_(start|end):\s*" + number_pat, log):
            if event == "start":
                start = round(float(sec), 3)
            elif start is not None:
                checks[name].append([start, round(float(sec), 3)])
                start = None
        if start is not None:
            checks[name].append([start, duration])
    for key, pattern in (("integrated_lufs", "I"), ("true_peak_dbtp", "Peak")):
        found = re.findall(r"(?m)^\s*" + pattern + r":\s*(-?\d+(?:\.\d+)?|-inf)\b", log)
        if not found:
            report["blockers"].append("FFmpeg did not report " + key)
            continue
        checks[key] = None if found[-1] == "-inf" else float(found[-1])
    if checks.get("true_peak_dbtp") is None:
        report["blockers"].append("No measurable audio peak")
    elif checks["true_peak_dbtp"] > -1:
        report["review"].append("Peak above -1 dBTP. Check headroom.")
    if not -20 <= (checks.get("integrated_lufs") or 0) <= -13:
        report["review"].append("Check speech level. Integrated loudness outside -20 to -13 LUFS.")
    if any(checks[k] for k in ("black_s", "near_static_s", "silence_s")):
        report["review"].append(
            "Inspect detected intervals in seconds. Black cards, reaction holds and pauses may be intentional.")
    report["deep"] = checks


def decode(path, indexes, report):
    cmd = ["ffmpeg", "-nostdin", "-hide_banner", "-nostats", "-loglevel", "info",
           "-xerror", "-threads", "2", "-filter_threads", "1", "-i", str(path.resolve()),
           "-map", "0:%s" % indexes[0], "-map", "0:%s" % indexes[1],
           "-vf", "scale=320:-2:flags=fast_bilinear,blackdetect=d=0.35:pix_th=0.1:pic_th=0.97,"
                  "freezedetect=n=-45dB:d=2.5",
           "-af", "silencedetect=n=-45dB:d=1.25,ebur128=peak=true:framelog=verbose",
           "-f", "null", "-"]
    result = run(cmd)
    if result.returncode:
        report["blockers"].append("FFmpeg decode or filter failed: " + result.stderr[-550:])
        return
    inspect_log(result.stderr, report)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("mp4", type=Path)
    parser.add_argument("srt", type=Path)
    parser.add_argument("--delivery", action="store_true", help="Require 1920x1080")
    parser.add_argument("--deep", action="store_true", help="Decode and inspect sound and picture")
    parser.add_argument("--json", type=Path, help="Also save report to a JSON file")
    args = parser.parse_args()
    for path in (args.mp4, args.srt):
        if not path.is_file():
            parser.error("Missing local file: %s" % path)
    if args.json and (args.json.suffix.lower() != ".json" or
                      (args.json.exists() and any(args.json.samefile(p) for p in (args.mp4, args.srt)))):
        parser.error("Use a separate .json report path")
    report = dict(movie=args.mp4.name, srt=args.srt.name, delivery=args.delivery,
                  deep_requested=args.deep, blockers=[], review=[])
    try:
        indexes = probe(args.mp4, report, args.delivery)
        captions(args.srt, report)
        if args.deep and indexes:
            decode(args.mp4, indexes, report)
        report["status"] = "blocked" if report["blockers"] else ("review" if report["review"] else "ok")
        if args.json:
            args.json.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print(json.dumps(report, separators=(",", ":")))
        return int(bool(report["blockers"]))
    except (OSError, json.JSONDecodeError) as exc:
        print("Media check failed: %s" % exc, file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())

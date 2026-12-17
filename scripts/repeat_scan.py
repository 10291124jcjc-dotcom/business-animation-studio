#!/usr/bin/env python3
"""Find repeated compositions in an edit. Candidates for review only, no automatic cuts."""
import os
import argparse
import csv
from pathlib import Path
import subprocess
import sys

os.environ["OPENBLAS_NUM_THREADS"] = "1"
os.environ["OMP_NUM_THREADS"] = "1"
try:
    import numpy as np
except ImportError:
    sys.exit("Install numpy for this optional scan: python3 -m pip install numpy")


def candidates(x, gap, threshold, count):
    # At 4 fps a 13-minute episode has ~3100 samples. Scan in blocks to bound memory.
    y = x.reshape(len(x), -1).astype('float32')
    light = y.mean(axis=1) > 28
    norm = np.sum(y*y, 1)
    n = len(y)
    if n < gap + count:
        return []
    seen = {}
    possible = []
    stride = 128
    for row in range(0, n-gap, stride):
        stop = min(n-gap, row+stride)
        d = np.maximum(norm[row:stop, None] + norm[None, :] - 2*(y[row:stop] @ y.T), 0) / y.shape[1]
        hits = (d < threshold**2) & light[row:stop,None] & light[None,:]
        for offset, mask in enumerate(hits):
            i = row+offset
            keep = {}
            for diff in np.flatnonzero(mask[i+gap:]) + gap:
                a, total = seen.pop(diff, (i, 0))
                keep[diff] = a, total + d[offset, i+diff]**0.5
            for diff, (a, total) in seen.items():
                if i-a >= count:
                    possible.append((total/(i-a), a, i, a+diff, i+diff))
            seen = keep
    for diff, (a,total) in seen.items():
        if n-gap-a >= count:
            possible.append((total/(n-gap-a), a, n-gap, a+diff, n-gap+diff))
    out = []
    for error, a, b, c, d in sorted(possible):
        if any(left-4 <= a <= right+4 and left2-4 <= c <= right2+4 for _,left,right,left2,right2 in out):
            continue
        out.append((error, a, b, c, d))
        if len(out) == 200:
            break
    return sorted(out, key=lambda item: item[1])


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("video", type=Path)
    ap.add_argument("csv", type=Path)
    ap.add_argument("--threshold", type=float, default=17, help="32x18 RGB RMS difference, lower is stricter")
    args = ap.parse_args()
    if not args.video.is_file() or args.csv.suffix.lower() != ".csv" or args.csv.exists():
        ap.error("Specify a video and a new output .csv path")
    if not 0 < args.threshold <= 40:
        ap.error("Use a threshold greater than zero and at most 40.")
    raw = subprocess.check_output(["ffmpeg","-nostdin","-v","error","-xerror","-threads","3",
                                   "-i",str(args.video.resolve()),"-an","-sn","-vf",
                                   "fps=4,scale=32:18:flags=area","-pix_fmt","rgb24","-f","rawvideo","-"])
    frames = np.frombuffer(raw,dtype=np.uint8).reshape(-1,18,32,3)
    if not len(frames):
        sys.exit("No video frames")
    result = candidates(frames,24,args.threshold,7)
    with args.csv.open("x",encoding="utf-8-sig",newline="") as f:
        out=csv.writer(f)
        out.writerow(["start1_s","end1_s","start2_s","end2_s","rms","decision","new_information"])
        for err,a,b,c,d in result:
            out.writerow([a/4,b/4,c/4,d/4,round(err,2),"",""])
    print(f"{len(result)} candidate pairs, max 200. Inspect both ranges. Sampling at 4 fps can miss short repeats.")


if __name__ == "__main__":
    main()

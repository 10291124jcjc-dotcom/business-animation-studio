#!/usr/bin/env python3
"""Place pre-trimmed mono WAV takes on a 24 fps timeline. Never synthesize or infer words."""
import argparse
import array
import csv
import json
import math
from pathlib import Path
import re
import sys
import wave


def read(path):
    with wave.open(str(path), "rb") as w:
        sr=w.getframerate()
        if w.getnchannels()!=1 or w.getsampwidth()!=2 or sr not in (24000,48000):
            raise ValueError(f"{path.name}: expected mono PCM16, 24 or 48 kHz")
        raw=w.readframes(w.getnframes())
        if len(raw)!=w.getnframes()*2 or not raw:
            raise ValueError(f"{path.name}: truncated or empty take")
    return sr,raw


def build(root, out, frames):
    if not 1<=frames<=24*60*60:
        raise ValueError("Use between 1 frame and 1 hour per reel")
    with (root/"record.csv").open(encoding="utf-8-sig",newline="") as f:
        rows=list(csv.DictReader(f))
    if not rows:
        raise ValueError("Empty recording sheet")
    timing=[]
    cues=[]
    seen=set()
    last=0
    mouth=[0.0]*frames
    for r in rows:
        i, role, start, text, ev = (r[k].strip() for k in ("id","role","start_frame","en","evidence"))
        if not re.fullmatch("[A-Za-z][A-Za-z0-9_-]*",i) or i in seen or not role or not text:
            raise ValueError("Check clip ID, role and text: "+i)
        seen.add(i)
        start=int(start)
        rate,raw=read(root/"takes"/(i+".wav"))
        if not timing:
            sr=rate
            spf=sr//24
            audio=bytearray(frames*spf*2)
        if rate!=sr:
            raise ValueError("Match all take sample rates")
        end=start+math.ceil(len(raw)/(2*spf))
        if start<last or end>frames:
            raise ValueError(f"{i}: overlap or take past end. Need [{start},{end}) after {last}.")
        last=end
        audio[start*spf*2:start*spf*2+len(raw)]=raw
        samples=array.array("h",raw)
        if sys.byteorder!="little":
            samples.byteswap()
        for j in range(end-start):
            v=samples[j*spf:(j+1)*spf]
            rms=math.sqrt(sum(a*a for a in v)/spf)/32768
            mouth[start+j]=round(min(1,rms*5+.113),4) if rms>=.012 else 0
        if max(mouth[start:end])==0:
            raise ValueError(i+": take is silent or too quiet")
        timing.append([start,end,role,text.replace("|"," ")])
        stop=round((start*spf+len(raw)//2)*1000/sr+150)
        cues.append([i, round(start*1000/24), stop, role, text, ev, "measured"])
    out.mkdir(parents=True,exist_ok=False)
    with wave.open(str(out/"dry.wav"),"wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(sr)
        w.writeframes(audio)
    for key,val in (("mouths",mouth),("times",timing)):
        (out/(key+".json")).write_text(json.dumps(val,ensure_ascii=False)+"\n",encoding="utf-8")
    with (out/"cues.csv").open("w",encoding="utf-8",newline="") as f:
        wr=csv.writer(f,lineterminator="\n")
        wr.writerow(["id","in_ms","out_ms","speaker","en","evidence","timing"])
        for i,cue in enumerate(cues):
            cue[2]=min(cue[2],cues[i+1][1] if i+1<len(cues) else round(frames*1000/24))
            wr.writerow(cue)
    print(f"{len(rows)} takes, {frames} frames. Check cue tails and mouth motion against actual audio.")


if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("project",type=Path)
    p.add_argument("output",type=Path)
    p.add_argument("--frames",type=int,required=True)
    a=p.parse_args()
    try:
        build(a.project,a.output,a.frames)
    except (ValueError, OSError, KeyError, wave.Error, EOFError, AttributeError) as exc:
        sys.exit("Voice build failed: "+str(exc))

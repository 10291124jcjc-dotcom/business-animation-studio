#!/usr/bin/env python3
"""Check shot references and cast reuse. Register adopted designs with --remember-cast."""
import argparse
import csv
from datetime import date
from pathlib import Path
import re
import sys

BUNDLED = Path(__file__).resolve().parents[1] / "assets" / "cast-history.csv"
VISUAL = "id,kind,subject,design,shots,reference,review,reason".split(",")
CAST = "episode,role,design,features".split(",")
KINDS = {"ordinary", "recurring", "real", "brand", "place", "prop", "motion"}


def _rows(path, columns, issues, *, allow_extra=False):
    """Keep going after a bad record so the reviewer can fix several rows at once."""
    with path.open(encoding="utf-8-sig", newline="") as stream:
        reader = csv.DictReader(stream, strict=True)
        try:
            fields = reader.fieldnames or []
            valid = all(fields.count(k) == 1 for k in columns) if allow_extra else fields == columns
            if not valid:
                issues.append(f"{path}: expected columns {','.join(columns)}")
                return
            for row in reader:
                if None in row or None in row.values():
                    issues.append(f"{path}, row {reader.line_num}: check commas and quoted fields")
                    continue
                row = {k: v.strip() for k, v in row.items()}
                if any(row.values()):
                    yield reader.line_num, row
        except csv.Error as exc:
            issues.append(f"{path}, row {reader.line_num}: {exc}")


def _photo_notes(reference, where):
    """Check the declared capture date and source, without treating a URL's date as a photo date."""
    entries = [s.strip() for s in reference.split("|") if s.strip().startswith("photo=")]
    if not entries:
        yield f"{where}: add a recent real photo with capture date and source (photo=YYYY-MM-DD URL)"
        return
    for entry in entries:
        parts = entry[6:].split(maxsplit=1)
        try:
            if not parts or date.fromisoformat(parts[0]).isoformat() != parts[0]:
                raise ValueError
        except ValueError:
            yield f"{where}: invalid photo capture date, use YYYY-MM-DD"
        if len(parts) < 2 or not re.match(
            r"(?:https?://[^/\s]+(?:/\S*)?$|.+\.(?:png|jpeg|jpg|webp|avif|heic|tiff?|bmp)$)",
            parts[1], re.IGNORECASE
        ):
            yield f"{where}: add a photo source URL or local image path"


def _check(project, history):
    issues, additions, registered = [], [], set()
    records = list(_rows(project / "visuals.csv", VISUAL, issues))
    if not records:
        return issues or ["visuals.csv: no visual reviews recorded"], []
    shots = {r["id"] for _, r in _rows(project / "shots.csv", ["id"], issues, allow_extra=True)}
    designs = {}
    registries = [BUNDLED]
    if history != BUNDLED and history.exists():
        registries.append(history)
    for path in registries:
        for line, row in _rows(path, CAST, issues):
            if not all(row.values()):
                issues.append(f"{path}, row {line}: incomplete cast record")
                continue
            episode, role, design = row["episode"], row["role"], row["design"].casefold()
            if path == history:
                registered.add((episode, role.casefold(), design))
            designs.setdefault(design, []).append((episode, role))

    # A justified second role must not flag the original after both have been recorded.
    justified = {(r["design"].casefold(), r["subject"].casefold()) for _, r in records
                 if r["kind"] in {"ordinary", "recurring"} and r["reason"]}
    ids, ordinary = set(), {}
    for line, row in records:
        ident, kind, role = row["id"], row["kind"], row["subject"]
        where = f"visuals.csv, row {line} ({ident or 'no id'})"
        if not re.fullmatch(r"[A-Za-z][A-Za-z0-9_-]*", ident) or ident in ids:
            issues.append(f"{where}: invalid or duplicate id")
        ids.add(ident)
        for field in VISUAL[1:]:
            value = row[field]
            if not value and field != "reason":
                issues.append(f"{where}: missing {field}")
            elif re.match(r"pending\b", value, re.IGNORECASE):
                issues.append(f"{where}: {field} pending")
        if kind and kind not in KINDS:
            issues.append(f"{where}: unknown kind {kind}")
        for shot in row["shots"].split():
            if shot not in shots:
                issues.append(f"{where}: unknown shot {shot}")
        if kind == "real":
            issues.extend(_photo_notes(row["reference"], where))
        if kind not in {"ordinary", "recurring"}:
            continue
        design = row["design"].casefold()
        if kind == "recurring" and not row["reason"]:
            issues.append(f"{where}: recurring character needs a reason")
        if kind == "ordinary" and design and not row["reason"]:
            if design in ordinary:
                issues.append(f"{where}: design {design} also used by {ordinary[design]}. "
                              "Choose a distinct design or give a reason.")
            ordinary.setdefault(design, f"{ident} ({role})")
            for episode, prior in designs.get(design, []):
                if episode == project.name:
                    if prior.casefold() == role.casefold() or (design, prior.casefold()) in justified:
                        continue
                issues.append(f"{where}: design {design} reused from {episode} ({prior}). "
                              "Choose a new design or give a reason.")
                break
        key = project.name, role.casefold(), design
        if key not in registered:
            additions.append([project.name, role, row["design"], row["reference"]])
            registered.add(key)
    return issues, additions


def _inspect(project, history):
    project = Path(project).resolve()
    history = Path(history) if history is not None else project.parent / "cast-history.csv"
    if not (project / "visuals.csv").exists():
        return [], [], history
    try:
        issues, additions = _check(project, history)
    except (OSError, UnicodeError) as exc:
        issues, additions = [f"Visual review failed for {project}: {exc}"], []
    return issues, additions, history


def review(project, history=None):
    """Return editorial notes. Projects predating visuals.csv remain compatible."""
    return _inspect(project, history)[0]


def remember_cast(project, history=None):
    """Append reviewed cast records once, preserving the original CSV bytes."""
    if not (Path(project) / "visuals.csv").exists():
        raise ValueError("Cannot register cast without visuals.csv")
    issues, additions, path = _inspect(project, history)
    if issues:
        raise ValueError("\n".join(issues))
    if not additions:
        return 0
    path.parent.mkdir(parents=True, exist_ok=True)
    needs_newline = False
    if path.exists():
        with path.open("rb") as current:
            current.seek(-1, 2)
            needs_newline = current.read(1) not in (b"\n", b"\r")
    with path.open("a", encoding="utf-8", newline="") as stream:
        writer = csv.writer(stream)
        if not stream.tell():
            writer.writerow(CAST)
        elif needs_newline:
            stream.write("\n")
        writer.writerows(additions)
    return len(additions)


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("project", type=Path)
    parser.add_argument("--history", type=Path, help="Channel registry, default PROJECT/../cast-history.csv")
    parser.add_argument("--remember-cast", action="store_true", help="Append reviewed ordinary and recurring roles")
    args = parser.parse_args(argv)
    try:
        if not args.project.is_dir():
            raise ValueError(f"No project directory at {args.project}")
        if args.remember_cast:
            count = remember_cast(args.project, args.history)
            print(f"Added {count} cast records.")
        elif not (args.project / "visuals.csv").exists():
            print("No visuals.csv. Skipping visual review.")
        else:
            issues = review(args.project, args.history)
            if issues:
                raise ValueError("\n".join(issues))
            print("Visual records checked. Inspect the actual frames separately.")
    except (OSError, ValueError, csv.Error) as exc:
        print(exc, file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())

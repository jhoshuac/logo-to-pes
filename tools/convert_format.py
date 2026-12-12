#!/usr/bin/env python3
"""Optional local conversion utility; never sends files to a server.

Requires pyembroidery (pip install pyembroidery). PES is still the only
normal Studio machine export. Other formats are for compatible machines.
"""
import argparse
from pathlib import Path
from pyembroidery import read, write, STITCH, END, COMMAND_MASK

FORMATS = ("dst", "jef", "exp", "vp3")
def verify(pattern):
    if pattern is None or not pattern.stitches:
        raise ValueError("Empty or unreadable embroidery")
    points = [(x,y) for x,y,c in pattern.stitches if (c & COMMAND_MASK) == STITCH]
    if not points or (pattern.stitches[-1][2] & COMMAND_MASK) != END:
        raise ValueError("No stitches or no end command")
    xs, ys = zip(*points)
    return max(xs)-min(xs), max(ys)-min(ys), len(points)

def convert(source, target):
    source, target = Path(source), Path(target)
    if source.suffix.lower() != ".pes" or target.suffix.lower()[1:] not in FORMATS:
        raise ValueError("Expected PES input and DST/JEF/EXP/VP3 output")
    if source.stat().st_size > 24*1024*1024:
        raise ValueError("Input too large")
    if target.exists():
        raise FileExistsError(target)
    original = read(str(source))
    before = verify(original)
    if before[0] > 1000 or before[1] > 1000:
        raise ValueError("Source is outside the supported 100 mm sewing field")
    try:
        write(original, str(target))
        after = verify(read(str(target)))
        if abs(before[0]-after[0])>3 or abs(before[1]-after[1])>3:
            raise ValueError("Output geometry changed unexpectedly")
        return after
    except Exception:
        target.unlink(missing_ok=True)
        raise

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    w,h,n = convert(args.input, args.output)
    print(f"Decoded output: {w/10:.1f} x {h/10:.1f} mm; {n} stitches")
    print("Review thread order and test on the target machine. Format conversion can lose metadata.")

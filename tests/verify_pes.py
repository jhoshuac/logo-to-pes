"""Independent PES decode: requires pyembroidery, not the JavaScript reader."""
from pathlib import Path
import sys
from pyembroidery import read, STITCH, END, COMMAND_MASK
files = sorted(Path(sys.argv[1]).glob("*.pes"))
assert len(files) == 50, f"expected 50 fixtures, got {len(files)}"
for file in files:
    pattern = read(str(file))
    assert pattern is not None, file
    stitches = [s for s in pattern.stitches if (s[2] & COMMAND_MASK) == STITCH]
    assert stitches, file
    xs = [s[0] for s in stitches]
    ys = [s[1] for s in stitches]
    assert max(xs)-min(xs) <= 1000 and max(ys)-min(ys) <= 1000, file
    assert (pattern.stitches[-1][2] & COMMAND_MASK) == END, file
print("50 independently decoded PES fixtures")

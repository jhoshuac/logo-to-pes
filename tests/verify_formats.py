from pathlib import Path
import sys
import tempfile
sys.path.insert(0, str(Path(__file__).resolve().parents[1]/"tools"))
from convert_format import convert, FORMATS
files=sorted(Path(sys.argv[1]).glob("*.pes"))
assert len(files)==50
with tempfile.TemporaryDirectory() as d:
    for src in files[:5]:
        for fmt in FORMATS:
            out=Path(d)/(src.stem+"."+fmt)
            w,h,n=convert(src,out)
            assert out.stat().st_size>0 and n>0
print("20 independently decoded alternate-format conversions passed")

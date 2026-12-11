"""Build the portable repository archive that the published app offers."""
from pathlib import Path
import os
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "dist/downloads/handoku-source.zip"
TOP_FILES = ["README.md", "THIRD_PARTY_NOTICES.md", "package.json", ".gitignore", ".gitattributes", "lean-toolchain"]
SOURCE_PATTERNS = [
    "dist/*.mjs", "dist/*.html", "dist/*.css", "dist/*.svg", "dist/benchmark-results.json",
    "dist/downloads/handoku-benchmark.csv", "benchmark/*.mjs", "benchmark/*.py",
    "benchmark/*.md", "benchmark/requirements.txt", "benchmark/data/*.json", "benchmark/data/*.jsonl",
    "dist/vendor/pdfjs/*.mjs", "dist/vendor/pdfjs/LICENSE",
    "dist/vendor/pdfjs/cmaps/*.bcmap", "dist/vendor/pdfjs/cmaps/LICENSE",
    "test/*.test.mjs", "scripts/*.mjs", "scripts/package_source.py",
    ".github/workflows/*.yml", "LICENSE", "LICENSE.md",
]


def files():
    for name in TOP_FILES:
        yield ROOT / name
    for pattern in SOURCE_PATTERNS:
        for path in sorted(ROOT.glob(pattern)):
            if path.is_file() and not path.is_symlink():
                yield path


def build():
    OUT.parent.mkdir(parents=True, exist_ok=True)
    temporary = OUT.with_suffix(".tmp")
    with ZipFile(temporary, "w", compression=ZIP_DEFLATED, compresslevel=9) as archive:
        for path in files():
            relative = path.relative_to(ROOT).as_posix()
            info = ZipInfo("handoku/" + relative, date_time=(2026, 1, 1, 0, 0, 0))
            info.compress_type = ZIP_DEFLATED
            info.external_attr = 0o100644 << 16
            archive.writestr(info, path.read_bytes())
    os.replace(temporary, OUT)
    print(OUT)


if __name__ == "__main__":
    build()


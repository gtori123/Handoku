"""Restore benchmark passages from the pinned Japanese Courts PDFs. Python 3.10+."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import sys
import tempfile
import time
import unicodedata
from urllib.error import URLError
from urllib.request import Request, urlopen

DIR = Path(__file__).resolve().parent
DATA = DIR / "data"
PINNED_VERSION = "1.26.6"

def load(name):
    return json.loads((DATA / name).read_text(encoding="utf-8"))

def sha(data):
    return hashlib.sha256(data).hexdigest()

def atomic_write(target, contents):
    target.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=target.parent, delete=False) as stream:
        temporary = Path(stream.name)
        try:
            stream.write(contents)
        except BaseException:
            temporary.unlink(missing_ok=True)
            raise
    try:
        os.replace(temporary, target)
    finally:
        temporary.unlink(missing_ok=True)

def get_pdf(doc, source, folder, offline):
    path = folder / (doc + ".pdf")
    if path.is_file():
        body = path.read_bytes()
    elif offline:
        raise ValueError(f"{doc}: missing cached PDF at {path}")
    else:
        url = f"https://www.courts.go.jp/assets/hanrei/hanrei-pdf-{doc}.pdf"
        if source["pdf"] != url or not doc.isdecimal():
            raise ValueError(f"{doc}: unexpected source URL")
        for attempt in range(3):
            try:
                with urlopen(Request(url, headers={"User-Agent": "Handoku-Benchmark/1.0"}), timeout=45) as response:
                    body = response.read()
                break
            except (URLError, TimeoutError):
                if attempt == 2:
                    raise
                time.sleep(1 + attempt)
    if sha(body) != source["sha256"]:
        raise ValueError(f"{doc}: PDF checksum mismatch at {path}. Check the official revision or cached file.")
    if not path.is_file():
        atomic_write(path, body)
    return body

def normalized_pages(pymupdf, body):
    result = []
    with pymupdf.open(stream=body, filetype="pdf") as document:
        for page in document:
            keep = []
            for line in page.get_text("text", sort=False).splitlines():
                line = "".join(unicodedata.normalize("NFC", line).split())
                if not re.fullmatch(r"[-−－―]?[0-9０-９]{1,3}[-−－―]?", line):
                    keep.append(line)
            result.append("".join(keep))
    return result

def extract(pages, anchor):
    first, left = anchor["from"]
    last, right = anchor["to"]
    if not (1 <= first <= last <= len(pages) and 0 <= left < len(pages[first-1])
            and 0 < right <= len(pages[last-1]) and (first != last or left < right)):
        raise ValueError(f"Invalid page coordinates in {anchor}")
    if first == last:
        text = pages[first-1][left:right]
    else:
        text = pages[first-1][left:] + "".join(pages[first:last-1]) + pages[last-1][:right]
    if sha(text.encode("utf-8")) != anchor["sha256"]:
        raise ValueError(f"{anchor['doc']}: passage checksum mismatch at {anchor['from']}")
    return text

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--pdf-dir", type=Path, default=DIR/".cache"/"pdfs")
    parser.add_argument("--out", type=Path, default=DIR/".cache"/"inputs.jsonl")
    parser.add_argument("--offline", action="store_true", help="Use previously downloaded PDFs only")
    args = parser.parse_args()
    try:
        import pymupdf
    except ImportError:
        parser.exit(1, "Install the pinned extractor with: python -m pip install -r benchmark/requirements.txt\n")
    if pymupdf.__version__ != PINNED_VERSION:
        parser.exit(1, f"Expected PyMuPDF {PINNED_VERSION}. Install benchmark/requirements.txt.\n")
    documents = {}
    for doc, source in load("sources.json").items():
        documents[doc] = normalized_pages(pymupdf, get_pdf(doc, source, args.pdf_dir, args.offline))
    inputs = []
    for item in load("passages.json"):
        inputs.append({"id": item["id"], "passages": [
            {"id": p["id"], "role": p["role"], "text": extract(documents[p["doc"]], p)}
            for p in item["passages"]]})
    refs = [r for item in load("reference.json")["items"] for r in item["reference"]]
    for anchor in refs:
        extract(documents[anchor["doc"]], anchor)
    body = "".join(json.dumps(row, ensure_ascii=False, separators=(",", ":")) + "\n" for row in inputs)
    atomic_write(args.out, body.encode("utf-8"))
    print(f"Verified {len(documents)} PDFs, {sum(len(i['passages']) for i in inputs)} input passages and "
          f"{len(refs)} reference anchors. Wrote {len(inputs)} blind inputs to {args.out}.")

if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError) as error:
        sys.exit(str(error))


#!/usr/bin/env python3
"""Inline sadu.js, weaver.js and app.js into index.html -> dist/woven-journey.html (one self-contained file)."""
import pathlib

root = pathlib.Path(__file__).parent
html = (root / "index.html").read_text()
for name in ("sadu.js", "weaver.js", "app.js"):
    tag = f'<script src="{name}"></script>'
    assert tag in html, tag
    html = html.replace(tag, "<script>\n" + (root / name).read_text() + "\n</script>")
out = root / "dist"
out.mkdir(exist_ok=True)
(out / "woven-journey.html").write_text(html)
print("wrote", out / "woven-journey.html", len(html), "bytes")

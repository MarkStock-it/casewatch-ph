#!/usr/bin/env python3
"""Build fonts.css: embed the offline font files as base64 data URIs.

The fonts are SIL Open Font License 1.1 (Instrument Sans, Instrument Serif).
They live in fonts/ as woff2 (latin subset). Data URIs keep the app working
when index.html is opened directly from disk (file://) with no server.
"""
import base64
import pathlib

root = pathlib.Path(__file__).resolve().parent

FACES = [
    ("Instrument Sans", "normal", "400 700", "InstrumentSans-latin-var.woff2"),
    ("Instrument Serif", "normal", "400", "InstrumentSerif-latin-400.woff2"),
    ("Instrument Serif", "italic", "400", "InstrumentSerif-latin-400i.woff2"),
]

out = ["/* CaseWatch PH - embedded fonts (SIL Open Font License 1.1). Built by build-fonts.py; do not edit by hand. */"]
for family, style, weight, filename in FACES:
    path = root / "fonts" / filename
    b64 = base64.b64encode(path.read_bytes()).decode("ascii")
    out.append(
        '@font-face {\n  font-family: "%s";\n  font-style: %s;\n  font-weight: %s;\n'
        '  font-display: swap;\n  src: url(data:font/woff2;base64,%s) format("woff2");\n}'
        % (family, style, weight, b64)
    )

target = root / "fonts.css"
target.write_text("\n".join(out) + "\n", encoding="utf-8")
print("Built fonts.css -", target.stat().st_size, "bytes")

"""Verify every data-i18n / CRI18n.t key has a Thai string."""
import json
import re
import sys
from pathlib import Path

root = Path(__file__).resolve().parents[1] / "site"
html = (root / "index.html").read_text(encoding="utf-8")
main = (root / "assets/js/main.js").read_text(encoding="utf-8")
th = json.loads((root / "assets/i18n/th.json").read_text(encoding="utf-8"))


def get(d, path):
    cur = d
    for part in path.split("."):
        if not isinstance(cur, dict) or part not in cur:
            return None
        cur = cur[part]
    return cur


html_keys = set(re.findall(r'data-i18n(?:-html)?="([^"]+)"', html))
for spec in re.findall(r'data-i18n-attr="([^"]+)"', html):
    for part in spec.split(";"):
        if ":" in part:
            html_keys.add(part.split(":", 1)[1].strip())

js_keys = set(re.findall(r"(?:^|[^.\w])t\('([a-z0-9.]+)'", main))
js_keys |= set(re.findall(r"'(a11y\.[A-Za-z]+)'", main))
js_keys |= set(re.findall(r"'(quickstart\.[A-Za-z]+)'", main))
all_keys = sorted(html_keys | js_keys)
missing = [k for k in all_keys if not isinstance(get(th, k), str)]

print(f"html keys: {len(html_keys)}")
print(f"js t() keys: {sorted(js_keys)}")
if missing:
    print("MISSING IN th.json:")
    for key in missing:
        print(f"  - {key}")
    sys.exit(1)
print(f"ok — {len(all_keys)} keys covered")

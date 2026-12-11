#!/usr/bin/env bash
# App Store still images: iPhone 6.9" / iPad 13" screenshot frames and the
# product page header / search results images, TR and EN.
# Needs python3 with Pillow and Google Chrome. Raw captures go in ./shots
# (or set STORE_SHOTS); output lands in ./out/images/final.
set -euo pipefail
cd "$(dirname "$0")/.."
CHROME="${REMOTION_CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
OUT=out/images
mkdir -p "$OUT/final"

shoot() { # html width height png
  "$CHROME" --headless=new --disable-gpu --hide-scrollbars --allow-file-access-from-files \
    --user-data-dir="$PWD/$OUT/.chrome" --force-device-scale-factor=1 \
    --window-size="$2,$3" --virtual-time-budget=8000 --screenshot="$4" "file://$1" >/dev/null 2>&1
}

for lang in tr en; do
  python3 scripts/screenshots.py "$lang" iphone ipad >/dev/null
  python3 scripts/header_images.py "$lang" header,search,universal | while read -r html w h; do
    shoot "$html" "$w" "$h" "${html%.html}.png"
  done
  for kind in iphone ipad; do
    read -r w h < <(python3 -c "import json;d=json.load(open('$OUT/strip-$kind-$lang.json'));print(d['total'],d['H'])")
    shoot "$PWD/$OUT/strip-$kind-$lang.html" "$w" "$h" "$OUT/strip-$kind-$lang.png"
  done
done

python3 - <<'PY'
import json
from PIL import Image
out = "out/images"
for L in ("tr", "en"):
    for kind, dev in (("iphone", "iPhone-6.9"), ("ipad", "iPad-13")):
        d = json.load(open(f"{out}/strip-{kind}-{L}.json"))
        im = Image.open(f"{out}/strip-{kind}-{L}.png").convert("RGB")
        for i, key in enumerate(d["keys"]):
            im.crop((i * d["W"], 0, (i + 1) * d["W"], d["H"])).save(
                f"{out}/final/AppStore-{L.upper()}-{dev}-{i+1:02d}-{key.split('-', 1)[1]}.png", optimize=True)
    for f, n in (("header", "Header-3840x1646"), ("search", "SearchResults-3840x2560"), ("universal", "Universal-5244x2950")):
        Image.open(f"{out}/hdr2-{f}-{L}.png").convert("RGB").save(f"{out}/final/AppStore-{L.upper()}-{n}.png", optimize=True)
print("done:", out + "/final")
PY

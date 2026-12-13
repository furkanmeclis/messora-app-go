#!/usr/bin/env python3
"""App Store header / search results art, v2: brand-led.
Sizes and art safe areas from Apple's Creative Assets template."""
import math, os, sys, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
# Raw simulator captures (ios-iphone-tr-01-inbox.png, ...); not committed. Override with STORE_SHOTS.
SHOTS = pathlib.Path(os.environ.get("STORE_SHOTS", ROOT / "shots"))
OUT = ROOT / "out" / "images"
OUT.mkdir(parents=True, exist_ok=True)
NIGHT, INDIGO, BRIGHT, MINT = "#0B1220", "#3B4CCA", "#5B6BF0", "#2DD4A7"

FORMATS = {
    "header":    (3840, 1646, (1097, 493, 1646, 661)),
    "search":    (3840, 2560, (836, 765, 2168, 1030)),
    "universal": (5244, 2950, (1921, 660, 1402, 962)),
}
TAG = {
    "tr": ("Müşteri sohbetleri", "tek kutuda."),
    "en": ("Every customer chat,", "one inbox."),
}
SIDE = {"left": ["03-campaigns", "01-inbox"], "right": ["02-chat", "06-assistant"]}

MARK = ('<svg viewBox="0 0 64 64" width="{s}" height="{s}">'
        '<path d="M14 6h36a10 10 0 0 1 10 10v24a10 10 0 0 1-10 10H26l-12 9v-9a10 10 0 0 1-10-10V16A10 10 0 0 1 14 6z" fill="' + BRIGHT + '"/>'
        '<path d="M19 39V24a5 5 0 0 1 10 0v15M29 24a5 5 0 0 1 10 0v15M39 24a5 5 0 0 1 6-4.9" fill="none" stroke="#fff" stroke-width="4.5" stroke-linecap="round"/>'
        '<circle cx="47" cy="17" r="4" fill="' + MINT + '"/></svg>')

def uri(name):
    return "file://" + str(SHOTS / name).replace(" ", "%20")

def phone(x, y, pw, rot, shot, dim):
    bez, rad = pw * 0.03, pw * 0.12
    sw_ = pw - 2 * bez
    sh_ = sw_ * 2868 / 1320
    iw, ih = sw_ * 0.285, sw_ * 0.087
    return (f'<div class="dev" style="left:{x:.0f}px;top:{y:.0f}px;width:{pw:.0f}px;height:{sh_+2*bez:.0f}px;'
            f'border-radius:{rad+bez:.0f}px;transform:rotate({rot}deg);filter:brightness({dim})">'
            f'<img src="{shot}" style="position:absolute;left:{bez:.0f}px;top:{bez:.0f}px;width:{sw_:.0f}px;height:{sh_:.0f}px;border-radius:{rad:.0f}px">'
            f'<div style="position:absolute;left:{bez+(sw_-iw)/2:.0f}px;top:{bez+sw_*0.034:.0f}px;width:{iw:.0f}px;height:{ih:.0f}px;border-radius:{ih/2:.0f}px;background:#000"></div></div>')

def build(fmt, lang, guide=False):
    W, H, (sx, sy, sw, sh) = FORMATS[fmt]
    side = sx
    pw = min(side * (0.98 if fmt == 'search' else 0.80), H * 0.92 / 2.173)
    ph = pw * 2.173
    parts = []
    # side phones: inner (bright) next to the safe area, outer (dimmer) towards the edge
    for s, keys in SIDE.items():
        sign = -1 if s == "left" else 1
        outer, inner = keys if s == "left" else keys[::-1]
        if s == "left":
            ix = sx - side * 0.06 - pw
            ox = ix - pw * 0.78
        else:
            ix = sx + sw + side * 0.06
            ox = ix + pw * 0.78
        iy = (H - ph) / 2 + ph * 0.10
        oy = (H - ph) / 2 - ph * 0.06
        parts.append(phone(ox, oy, pw, sign * -11, uri(f"ios-iphone-{lang}-{outer}.png"), 0.55))
        parts.append(phone(ix, iy, pw, sign * -6, uri(f"ios-iphone-{lang}-{inner}.png"), 1.0))
    # lockup
    m = sw * 0.78 / 4.9
    f = m * 0.92
    t = m * 0.27
    l1, l2 = TAG[lang]
    lock = f'''<div class="lock" style="left:{sx}px;top:{sy}px;width:{sw}px;height:{sh}px">
<div style="display:flex;align-items:center;gap:{m*0.26:.0f}px">{MARK.format(s=f"{m:.0f}")}
<span class="disp" style="font-size:{f:.0f}px;letter-spacing:{-f*0.035:.1f}px;color:#fff;line-height:1;margin-top:{-m*0.08:.0f}px">messora</span></div>
<div style="margin-top:{m*0.30:.0f}px;font-size:{t:.0f}px;font-weight:600;letter-spacing:{-t*0.01:.1f}px;color:#C9D0FF;white-space:nowrap">{l1} <span style="color:{MINT}">{l2}</span></div>
</div>'''
    # thin mint wave behind everything
    pts, x = [], -40
    while x <= W + 40:
        y = H * (0.74 + 0.07 * math.sin(2 * math.pi * x / (W * 0.62) + 0.8))
        pts.append(f"{x:.0f} {y:.0f}"); x += 16
    wave = (f'<svg width="{W}" height="{H}" viewBox="0 0 {W} {H}" style="position:absolute;left:0;top:0" fill="none">'
            f'<path d="M {" L ".join(pts)}" stroke="{MINT}" stroke-opacity="0.55" stroke-width="{H*0.008:.0f}" stroke-linecap="round"/></svg>')
    g = (f'<div style="position:absolute;left:{sx}px;top:{sy}px;width:{sw}px;height:{sh}px;outline:6px dashed #FF7A59;z-index:9"></div>' if guide else "")
    html = f'''<!doctype html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@600;700&family=Plus+Jakarta+Sans:wght@800&display=swap">
<style>
html,body{{margin:0}}
.f{{position:relative;width:{W}px;height:{H}px;overflow:hidden;font-family:Inter,sans-serif;
  background:radial-gradient(ellipse {sw*1.5:.0f}px {sh*1.5:.0f}px at 50% 50%, #2A3AB0 0%, #18237A 38%, {NIGHT} 78%)}}
.f>*{{position:absolute}}
.dots{{inset:0;background-image:radial-gradient(rgba(255,255,255,0.06) {H*0.0016:.1f}px, transparent {H*0.0018:.1f}px);background-size:{H*0.03:.0f}px {H*0.03:.0f}px}}
.dev{{background:#0E0F13;box-shadow:0 {H*0.03:.0f}px {H*0.07:.0f}px rgba(0,0,0,0.55), inset 0 0 0 {pw*0.004:.1f}px #33363F;overflow:hidden;z-index:2}}
.lock{{z-index:3;display:flex;flex-direction:column;align-items:center;justify-content:center}}
.disp{{font-family:'Plus Jakarta Sans',sans-serif;font-weight:800}}
</style></head><body><div class="f">
<div class="dots"></div>
{wave}
{chr(10).join(parts)}
{lock}
{g}
</div></body></html>'''
    p = OUT / f"hdr2-{fmt}-{lang}{'-g' if guide else ''}.html"
    p.write_text(html)
    return p, W, H

if __name__ == "__main__":
    guide = "--guide" in sys.argv
    for lang in sys.argv[1].split(","):
        for fmt in sys.argv[2].split(","):
            p, W, H = build(fmt, lang, guide)
            print(p, W, H)

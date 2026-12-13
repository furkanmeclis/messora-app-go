#!/usr/bin/env python3
"""Direction A (Panorama) with real screenshots.
Builds one wide HTML strip per set; headless Chrome renders it; PIL crops it
into store frames (RGB, no alpha)."""
import json, os, sys, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
# Raw simulator captures (ios-iphone-tr-01-inbox.png, ...); not committed. Override with STORE_SHOTS.
SHOTS = pathlib.Path(os.environ.get("STORE_SHOTS", ROOT / "shots"))
OUT = ROOT / "out" / "images"
OUT.mkdir(parents=True, exist_ok=True)

INDIGO, NIGHT, MINT, CORAL, FOG = "#3B4CCA", "#0B1220", "#2DD4A7", "#FF7A59", "#F4F6FB"

def uri(name):
    return "file://" + str(SHOTS / name).replace(" ", "%20")

# ---- copy (TR / EN) -------------------------------------------------------
IPHONE = {
 "tr": [
  ("01-inbox", "Gelen kutusu", "Tüm sohbetler, tek kutu."),
  ("02-chat", "Sohbet", "Teklifi sohbette ver."),
  ("03-campaigns", "Kampanyalar", "Kampanya cebinde."),
  ("04-template", "Şablonlar", "Şablon yaz, onayı izle."),
  ("05-automation", "Otomasyon", "Mesai bitse de yanıt ver."),
  ("06-assistant", "Yapay zekâ asistanı", "Haftanı özetlesin."),
  ("07-contacts", "Kişiler", "Herkes doğru etikette."),
  ("08-notifications", "Bildirimler", "Hiçbir şey kaçmaz."),
 ],
 "en": [
  ("01-inbox", "Inbox", "Every chat, one inbox."),
  ("02-chat", "Chat", "Send offers in the chat."),
  ("03-campaigns", "Campaigns", "Campaigns in your pocket."),
  ("04-template", "Templates", "Write it, track approval."),
  ("05-automation", "Automation", "Reply after hours too."),
  ("06-assistant", "AI assistant", "Your week, summed up."),
  ("07-contacts", "Contacts", "Everyone, tagged right."),
  ("08-notifications", "Notifications", "Nothing slips by."),
 ],
}
IPAD = {
 "tr": [
  ("01-inbox", "Gelen kutusu", "Tüm sohbetler, tek ekranda."),
  ("02-campaigns", "Kampanyalar", "Sonuçlar bir bakışta."),
  ("03-template-builder", "Şablonlar", "Yaz, önizlemesini gör."),
  ("04-assistant", "Yapay zekâ asistanı", "Haftanı özetlesin."),
 ],
 "en": [
  ("01-inbox", "Inbox", "Every chat, one screen."),
  ("02-campaigns", "Campaigns", "Results at a glance."),
  ("03-template-builder", "Templates", "Write it, preview it."),
  ("04-assistant", "AI assistant", "Your week, summed up."),
 ],
}
# Seam chips: (seam index k -> centred on x = k*W), text per lang, style
SEAMS = {
 "tr": {1: ("bubble", "Elif", "Siparişim nerede?"),
        2: ("card", "Kahve Başlangıç Seti", "₺1.450"),
        3: ("stat", "Kış indirimi · iletildi", "%96,6"),
        4: ("chip", "Onaylandı"),
        5: ("chip", "26 çalışma · hepsi tamam"),
        6: ("stat", "İncelenen konuşma", "142"),
        7: ("tags", ["VIP", "Yeni müşteri", "Sipariş"])},
 "en": {1: ("bubble", "Elif", "Where's my order?"),
        2: ("card", "Coffee Starter Set", "₺1,450"),
        3: ("stat", "Winter sale · delivered", "96.6%"),
        4: ("chip", "Approved"),
        5: ("chip", "26 runs · all done"),
        6: ("stat", "Chats reviewed", "142"),
        7: ("tags", ["VIP", "New customer", "Order"])},
}
IPAD_SEAMS = {
 "tr": {1: ("bubble", "Elif", "Siparişim nerede?"),
        2: ("stat", "Aralık bülteni · okundu", "%76,1"),
        3: ("chip", "Bu hafta 3 konu öne çıktı")},
 "en": {1: ("bubble", "Elif", "Where's my order?"),
        2: ("stat", "December newsletter · read", "76.1%"),
        3: ("chip", "3 topics stood out this week")},
}

def seam_html(k, W, spec, y, scale):
    x = k * W
    s = scale
    if spec[0] == "bubble":
        return f'''<div class="seam" style="left:{x}px;top:{y}px;transform:translateX(-50%) rotate(-3deg);background:#fff;border-radius:{12*s}px {46*s}px {46*s}px {46*s}px;padding:{28*s}px {40*s}px">
<div style="font-size:{30*s}px;font-weight:700;color:#B4541F">{spec[1]}</div>
<div style="font-size:{46*s}px;font-weight:600;color:{NIGHT};margin-top:{4*s}px;white-space:nowrap">{spec[2]}</div></div>'''
    if spec[0] == "card":
        return f'''<div class="seam" style="left:{x}px;top:{y}px;transform:translateX(-50%) rotate(2deg);background:#fff;border-radius:{40*s}px;padding:{30*s}px {44*s}px;display:flex;align-items:center;gap:{26*s}px">
<div style="width:{84*s}px;height:{84*s}px;border-radius:{22*s}px;background:{CORAL};flex:none"></div>
<div><div style="font-size:{30*s}px;font-weight:600;color:#5A5C65;white-space:nowrap">{spec[1]}</div>
<div class="disp" style="font-size:{72*s}px;color:{NIGHT};line-height:1.05">{spec[2]}</div></div></div>'''
    if spec[0] == "stat":
        return f'''<div class="seam" style="left:{x}px;top:{y}px;transform:translateX(-50%) rotate(-2deg);background:#fff;border-radius:{40*s}px;padding:{34*s}px {46*s}px;min-width:{520*s}px;box-sizing:border-box">
<div style="font-size:{28*s}px;font-weight:700;letter-spacing:{1.5*s}px;text-transform:uppercase;color:#5A5C65;white-space:nowrap">{spec[1]}</div>
<div class="disp" style="font-size:{124*s}px;line-height:1;letter-spacing:{-3*s}px;color:{NIGHT};margin-top:{10*s}px">{spec[2]}</div>
<div style="height:{18*s}px;border-radius:{9*s}px;background:#E9EAF0;margin-top:{22*s}px;overflow:hidden"><div style="width:78%;height:100%;background:{INDIGO}"></div></div></div>'''
    if spec[0] == "chip":
        return f'''<div class="seam" style="left:{x}px;top:{y}px;transform:translateX(-50%);display:flex;align-items:center;gap:{18*s}px;background:{NIGHT};border:{4*s}px solid {MINT};border-radius:{60*s}px;padding:{26*s}px {42*s}px {26*s}px {26*s}px">
<span style="width:{52*s}px;height:{52*s}px;border-radius:50%;background:{MINT};flex:none"></span>
<span style="font-size:{44*s}px;font-weight:600;color:#F8FAFF;white-space:nowrap">{spec[1]}</span></div>'''
    if spec[0] == "tags":
        cols = [MINT, CORAL, "#C9D0FF"]
        tags = "".join(f'<span style="background:{c};color:{NIGHT};border-radius:{40*s}px;padding:{18*s}px {34*s}px;font-size:{40*s}px;font-weight:700;white-space:nowrap;box-shadow:0 {18*s}px {40*s}px rgba(5,8,20,0.35)">{t}</span>' for t, c in zip(spec[1], cols))
        return f'<div class="seam seam-flat" style="left:{x}px;top:{y}px;transform:translateX(-50%) rotate(-3deg);display:flex;gap:{16*s}px">{tags}</div>'
    raise ValueError(spec)

def build(kind, lang):
    if kind == "iphone":
        W, H, items, seams = 1320, 2868, IPHONE[lang], SEAMS[lang]
        dev_w, dev_y, bezel, rad, shot_w, shot_h = 980, 780, 26, 150, 1320, 2868
        head_size, kick_size, seam_y = 140, 40, None
    else:
        W, H, items, seams = 2064, 2752, IPAD[lang], IPAD_SEAMS[lang]
        dev_w, dev_y, bezel, rad, shot_w, shot_h = 1700, 860, 34, 90, 2064, 2752
        head_size, kick_size, seam_y = 150, 44, None
    n = len(items)
    total = W * n
    s = W / 1320  # element scale for iPad
    s = 1.0 if kind == "iphone" else 1.35
    parts = []
    # background: indigo, turning night for the AI frame onwards
    ai_idx = next(i for i, it in enumerate(items) if "assistant" in it[0])
    a = (ai_idx * W - W * 0.35) / total * 100
    b = (ai_idx * W + W * 0.15) / total * 100
    if ai_idx == n - 1:
        bg = f"linear-gradient(90deg,{INDIGO} 0%,{INDIGO} {a:.2f}%,{NIGHT} {b:.2f}%,{NIGHT} 100%)"
    else:
        c = ((ai_idx + 1) * W - W * 0.15) / total * 100
        d = ((ai_idx + 1) * W + W * 0.35) / total * 100
        bg = (f"linear-gradient(90deg,{INDIGO} 0%,{INDIGO} {a:.2f}%,{NIGHT} {b:.2f}%,"
              f"{NIGHT} {c:.2f}%,{INDIGO} {d:.2f}%,{INDIGO} 100%)")
    # soft discs
    for i in range(n):
        cx = i * W + (W * 0.15 if i % 2 else W * 0.7)
        cy = H * (0.78 if i % 2 else 0.12)
        r = W * 0.62
        parts.append(f'<div class="disc" style="left:{cx-r/2}px;top:{cy-r/2}px;width:{r}px;height:{r}px"></div>')
    # mint path through the whole strip
    import math
    pts = []
    x = -80
    while x <= total + 80:
        y = H * (0.80 + 0.07 * math.sin(2 * math.pi * x / (W * 1.25)) + 0.02 * math.sin(2 * math.pi * x / (W * 0.45)))
        pts.append(f"{x:.0f} {y:.0f}")
        x += 20
    d = "M " + " L ".join(pts)
    parts.append(f'<svg width="{total}" height="{H}" viewBox="0 0 {total} {H}" style="position:absolute;left:0;top:0" fill="none"><path d="{d}" stroke="{MINT}" stroke-width="{18*s}" stroke-linecap="round" stroke-linejoin="round"/></svg>')
    # frames
    tilts = [-4, 3, -3, 4, -3, 3, -4, 3][:n]
    for i, (key, kicker, head) in enumerate(items):
        x0 = i * W
        dark = i == ai_idx
        kc = MINT if dark else "#C9D0FF"
        parts.append(f'''<div class="head" style="left:{x0 + 96*s}px;top:{150*s}px;width:{W - 192*s}px">
<div class="kick" style="font-size:{kick_size}px;color:{kc}">{kicker}</div>
<h1 class="disp" style="font-size:{head_size}px;letter-spacing:{-4*s}px">{head}</h1></div>''')
        shot = uri(f"ios-{kind}-tr-{key}.png" if lang == "tr" else f"ios-{kind}-en-{key}.png")
        sw = dev_w - 2 * bezel
        sh = sw * shot_h / shot_w
        dh = sh + 2 * bezel
        dx = x0 + (W - dev_w) / 2
        island = ""
        if kind == "iphone":
            iw, ih = sw * 0.285, sw * 0.087
            island = f'<div style="position:absolute;left:{bezel + (sw-iw)/2}px;top:{bezel + sw*0.034}px;width:{iw}px;height:{ih}px;border-radius:{ih/2}px;background:#000"></div>'
        parts.append(f'''<div class="dev" style="left:{dx}px;top:{dev_y}px;width:{dev_w}px;height:{dh}px;border-radius:{rad+bezel}px;transform:rotate({tilts[i]}deg)">
<img src="{shot}" style="position:absolute;left:{bezel}px;top:{bezel}px;width:{sw}px;height:{sh}px;border-radius:{rad}px">{island}</div>''')
    for k, spec in seams.items():
        y = H * (0.58 if k % 2 else 0.74)
        parts.append(seam_html(k, W, spec, y, s))
    html = f'''<!doctype html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@700;800&display=swap">
<style>
html,body{{margin:0;padding:0}}
.strip{{position:relative;width:{total}px;height:{H}px;overflow:hidden;background:{bg};font-family:Inter,system-ui,sans-serif}}
.strip>*{{position:absolute}}
.disc{{border-radius:50%;background:rgba(255,255,255,0.06)}}
.disp{{font-family:'Plus Jakarta Sans',sans-serif;font-weight:800}}
.head h1{{margin:{18*s}px 0 0;line-height:0.98;color:#fff}}
.kick{{font-weight:700;letter-spacing:{3*s}px;text-transform:uppercase}}
.dev{{background:#0E0F13;box-shadow:0 {40*s}px {90*s}px rgba(5,8,20,0.45), inset 0 0 0 {3*s}px #2A2C33;overflow:hidden}}
.seam{{box-shadow:0 {28*s}px {60*s}px rgba(5,8,20,0.35);z-index:5}}
.seam-flat{{box-shadow:none}}
</style></head><body><div class="strip">
{chr(10).join(parts)}
</div></body></html>'''
    p = OUT / f"strip-{kind}-{lang}.html"
    p.write_text(html)
    json.dump({"W": W, "H": H, "n": n, "total": total, "keys": [it[0] for it in items]}, open(OUT / f"strip-{kind}-{lang}.json", "w"))
    print(p, total, H)

if __name__ == "__main__":
    for kind in sys.argv[2:] or ["iphone", "ipad"]:
        build(kind, sys.argv[1])

"""Erzeugt die App-Icons für Plotfolio (PNG + SVG).

Aufruf:  python tools/make_icons.py
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "icons"
OUT.mkdir(exist_ok=True)

TOP = (139, 108, 255)    # #8b6cff
BOTTOM = (40, 26, 84)    # #281a54
FONT = "C:/Windows/Fonts/georgiab.ttf"


def gradient(size):
    img = Image.new("RGB", (size, size))
    px = img.load()
    for y in range(size):
        t = y / (size - 1)
        c = tuple(round(TOP[i] * (1 - t) + BOTTOM[i] * t) for i in range(3))
        for x in range(size):
            px[x, y] = c
    return img


def icon(size, scale=1.0):
    """Vollflächiges Icon (iOS/Android runden selbst ab). scale < 1 = Sicherheitszone für maskable."""
    img = gradient(size)
    d = ImageDraw.Draw(img)
    s = size * scale
    off = (size - s) / 2
    # Sprechblase (Szene) im Hintergrund
    bw, bh = s * 0.62, s * 0.46
    bx, by = off + s * 0.19, off + s * 0.2
    d.rounded_rectangle([bx, by, bx + bw, by + bh], radius=s * 0.1, fill=(255, 255, 255))
    d.polygon([(bx + bw * 0.22, by + bh - 1), (bx + bw * 0.22, by + bh + s * 0.13), (bx + bw * 0.45, by + bh - 1)],
              fill=(255, 255, 255))
    # Buchstabe P
    font = ImageFont.truetype(FONT, int(s * 0.36))
    d.text((bx + bw / 2, by + bh / 2 + s * 0.01), "P", font=font, fill=(64, 40, 140), anchor="mm")
    # drei Punkte unten rechts (offene Szenen)
    r = s * 0.035
    for i in range(3):
        cx = off + s * (0.56 + i * 0.1)
        cy = off + s * 0.8
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(255, 210, 90) if i == 0 else (255, 255, 255))
    return img


icon(512).save(OUT / "icon-512.png")
icon(192).save(OUT / "icon-192.png")
icon(180).save(OUT / "apple-touch-icon.png")
icon(512, scale=0.78).save(OUT / "icon-maskable-512.png")

(OUT / "icon.svg").write_text("""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8b6cff"/><stop offset="1" stop-color="#281a54"/></linearGradient></defs>
<rect width="100" height="100" rx="22" fill="url(#g)"/>
<rect x="19" y="20" width="62" height="46" rx="10" fill="#fff"/>
<path d="M32.6 65 v13 l14-13z" fill="#fff"/>
<text x="50" y="56" font-family="Georgia,serif" font-weight="bold" font-size="36" text-anchor="middle" fill="#40288c">P</text>
<circle cx="56" cy="80" r="3.5" fill="#ffd25a"/><circle cx="66" cy="80" r="3.5" fill="#fff"/><circle cx="76" cy="80" r="3.5" fill="#fff"/>
</svg>
""", encoding="utf-8")
print("Icons geschrieben nach", OUT)

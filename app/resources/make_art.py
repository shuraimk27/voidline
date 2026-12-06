#!/usr/bin/env python3
"""VOIDLINE app art generator.

Every icon and splash is drawn here from one mark: the player's ship from the
game (js/ui.js heroShip) — a notched delta with a cockpit core — over the
station deck it flies across. The palette and the magenta/cyan chromatic split
are the title screen's. Nothing here is a letter in a box or a stock blob.

    python3 resources/make_art.py

Masters land in resources/svg/, web icons in ../icons/, Android bitmaps in
android/app/src/main/res/ once the Android platform exists.
"""

import math
import os
import shutil
import subprocess

HERE = os.path.dirname(os.path.abspath(__file__))
APP = os.path.dirname(HERE)
ROOT = os.path.dirname(APP)

INK = "#05060C"
CYAN = "#7EE8FF"
DEEPCYAN = "#2DE5FF"
PINK = "#FF2D6E"
WHITE = "#F2FBFF"

# The ship from js/ui.js (heroShip): nose at +x, concave tail.
SHIP = [(18, 0), (-4, -9), (-11, -4), (-7, 0), (-11, 4), (-4, 9)]
COCKPIT = (1.0, 0.0)
CX = (18 - 11) / 2.0          # ship-local centre x
ANGLE = -33                   # pointing up-right


def xf(pts, cx, cy, scale, deg=ANGLE):
    r = math.radians(deg)
    cos, sin = math.cos(r), math.sin(r)
    out = []
    for x, y in pts:
        px, py = (x - CX) * scale, y * scale
        out.append((cx + px * cos - py * sin, cy + px * sin + py * cos))
    return out


def poly(pts):
    return " ".join("%.2f,%.2f" % p for p in pts)


# --------------------------------------------------------------------------
# The mark
# --------------------------------------------------------------------------
def ship(cx, cy, scale, deg=ANGLE, glow=True, split=True):
    s = []
    ang = math.radians(deg)
    pts = xf(SHIP, cx, cy, scale, deg)

    if glow:
        s.append(
            f'<g filter="url(#glow)"><polygon points="{poly(pts)}" fill="none" stroke="{CYAN}" '
            f'stroke-width="{max(2.2, scale * 0.30):.1f}" stroke-linejoin="round" opacity="0.85"/></g>'
        )
    if split:
        # the title wordmark's chromatic split, carried onto the hull
        s.append(
            f'<g style="mix-blend-mode:screen" opacity="0.6">'
            f'<polygon points="{poly(xf(SHIP, cx - 3.8, cy + 3.8, scale, deg))}" fill="none" '
            f'stroke="{PINK}" stroke-width="{max(2.4, scale * 0.24):.1f}" stroke-linejoin="round"/>'
            f'<polygon points="{poly(xf(SHIP, cx + 3.8, cy - 3.8, scale, deg))}" fill="none" '
            f'stroke="{DEEPCYAN}" stroke-width="{max(2.4, scale * 0.24):.1f}" stroke-linejoin="round"/></g>'
        )
    s.append(f'<polygon points="{poly(pts)}" fill="url(#hull)"/>')
    s.append(
        f'<polygon points="{poly(pts)}" fill="none" stroke="{CYAN}" '
        f'stroke-width="{max(2.4, scale * 0.20):.1f}" stroke-linejoin="round"/>'
    )
    # panel line just inside the hull
    s.append(
        f'<polygon points="{poly(xf(SHIP, cx, cy, scale * 0.80, deg))}" fill="none" stroke="{WHITE}" '
        f'stroke-width="{max(1, scale * 0.05):.1f}" stroke-linejoin="round" opacity="0.14"/>'
    )
    ck = xf([COCKPIT], cx, cy, scale, deg)[0]
    s.append(
        f'<circle cx="{ck[0]:.1f}" cy="{ck[1]:.1f}" r="{scale * 0.34:.1f}" fill="{WHITE}"/>'
    )
    return "\n".join(s)


# --------------------------------------------------------------------------
# Scene
# --------------------------------------------------------------------------
def defs(w, h, horizon=None):
    horizon = 0.60 * h if horizon is None else horizon
    return f'''<defs>
  <radialGradient id="haze" cx="50%" cy="{horizon / h * 100:.1f}%" r="58%">
    <stop offset="0%" stop-color="{DEEPCYAN}" stop-opacity="0.20"/>
    <stop offset="45%" stop-color="{DEEPCYAN}" stop-opacity="0.06"/>
    <stop offset="100%" stop-color="{DEEPCYAN}" stop-opacity="0"/>
  </radialGradient>
  <linearGradient id="hull" x1="0.2" y1="0" x2="0.6" y2="1">
    <stop offset="0%" stop-color="#102B3B"/>
    <stop offset="55%" stop-color="#07131C"/>
    <stop offset="100%" stop-color="#04080E"/>
  </linearGradient>
  <linearGradient id="floor" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0%" stop-color="{CYAN}" stop-opacity="0.0"/>
    <stop offset="100%" stop-color="{CYAN}" stop-opacity="0.10"/>
  </linearGradient>
  <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
    <feGaussianBlur stdDeviation="{max(2.0, w * 0.013):.1f}"/>
  </filter>
  <filter id="soft" x="-50%" y="-50%" width="200%" height="200%">
    <feGaussianBlur stdDeviation="{max(1.0, w * 0.004):.1f}"/>
  </filter>
  <radialGradient id="vig" cx="50%" cy="50%" r="60%">
    <stop offset="55%" stop-color="#000" stop-opacity="0"/>
    <stop offset="100%" stop-color="#000" stop-opacity="0.6"/>
  </radialGradient>
</defs>'''


def stars(w, h, horizon, seed=11):
    out = ['<g fill="#CFEFFF">']
    s = seed
    for i in range(16):
        s = (s * 1103515245 + 12345) % 2 ** 31
        px = (s / 2 ** 31) * w
        s = (s * 1103515245 + 12345) % 2 ** 31
        py = (s / 2 ** 31) * horizon * 0.92
        s = (s * 1103515245 + 12345) % 2 ** 31
        r = 0.9 + (s / 2 ** 31) * 2.0
        op = 0.16 + (i % 6) * 0.09
        out.append(f'<circle cx="{px:.1f}" cy="{py:.1f}" r="{r:.2f}" opacity="{op:.2f}"/>')
    out.append("</g>")
    return "\n".join(out)


def floor_grid(w, h, horizon, vx=None):
    """Perspective deck floor below the horizon, the title screen's texture."""
    vx = w * 0.5 if vx is None else vx
    out = [f'<g stroke="{CYAN}" stroke-opacity="0.07" stroke-width="{max(1, w / 1400):.2f}">']
    for i in range(-9, 10):
        x = vx + i * w * 0.14
        out.append(f'<line x1="{vx:.1f}" y1="{horizon:.1f}" x2="{x:.1f}" y2="{h}"/>')
    y = horizon
    k = 0.055
    while y < h:
        out.append(f'<line x1="0" y1="{y:.1f}" x2="{w}" y2="{y:.1f}"/>')
        k *= 1.55
        y += h * k
    out.append("</g>")
    return "\n".join(out)


def horizon_line(w, horizon):
    return (
        f'<g filter="url(#soft)">'
        f'<line x1="0" y1="{horizon:.1f}" x2="{w}" y2="{horizon:.1f}" stroke="{CYAN}" '
        f'stroke-opacity="0.55" stroke-width="{max(1.4, w * 0.0026):.1f}"/></g>'
        f'<line x1="0" y1="{horizon:.1f}" x2="{w}" y2="{horizon:.1f}" stroke="{WHITE}" '
        f'stroke-opacity="0.5" stroke-width="{max(1, w * 0.0012):.1f}"/>'
    )


def scene(w, h, ship_cy=None, ship_scale=None, horizon=None, with_ship=True):
    horizon = 0.62 * h if horizon is None else horizon
    ship_cy = h * 0.44 if ship_cy is None else ship_cy
    ship_scale = h * 0.0105 if ship_scale is None else ship_scale
    parts = [
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}">',
        defs(w, h, horizon),
        f'<rect width="{w}" height="{h}" fill="{INK}"/>',
        f'<rect width="{w}" height="{h}" fill="url(#haze)"/>',
        stars(w, h, horizon),
        floor_grid(w, h, horizon),
        horizon_line(w, horizon),
    ]
    if with_ship:
        parts.append(ship(w * 0.5, ship_cy, ship_scale))
    parts += [f'<rect width="{w}" height="{h}" fill="url(#vig)"/>', "</svg>"]
    return "\n".join(parts)


# --------------------------------------------------------------------------
# Outputs
# --------------------------------------------------------------------------
def icon_any(size=1024):
    """The complete tile: web app icons, legacy Android launcher icons."""
    return scene(size, size, ship_cy=size * 0.455, ship_scale=size * 0.0192,
                 horizon=size * 0.715)


def adaptive_bg(size=1024):
    """Adaptive icon background: the deck, no ship."""
    return scene(size, size, horizon=size * 0.715, with_ship=False)


def adaptive_fg(size=1024):
    """Adaptive icon foreground: the mark alone, inside the 66dp safe zone."""
    return "\n".join([
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{size}" height="{size}" viewBox="0 0 {size} {size}">',
        defs(size, size),
        ship(size * 0.5, size * 0.5, size * 0.0136),
        "</svg>",
    ])


def monochrome(size=1024):
    """Themed-icon layer: the silhouette, one colour, no effects."""
    s = size
    pts = xf(SHIP, s * 0.5, s * 0.5, s * 0.0136)
    ck = xf([COCKPIT], s * 0.5, s * 0.5, s * 0.0136)[0]
    return "\n".join([
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{s}" height="{s}" viewBox="0 0 {s} {s}">',
        f'<polygon points="{poly(pts)}" fill="#fff"/>',
        f'<circle cx="{ck[0]:.1f}" cy="{ck[1]:.1f}" r="{s * 0.0136 * 0.9:.1f}" fill="#000"/>',
        "</svg>",
    ])


def splash(w=2560, h=1440):
    """Launch art: the mark, the name once, and a deck rule. No loading text."""
    horizon = h * 0.79
    mark_scale = h * 0.0136
    cy = h * 0.395
    ty = cy + mark_scale * 26
    size = h * 0.076
    letter = size * 0.17
    common = (f'font-family="Inter, Helvetica, Arial, sans-serif" font-weight="800" '
              f'letter-spacing="{letter:.1f}" text-anchor="middle"')
    rule_y = ty + size * 0.85
    parts = [
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}">',
        defs(w, h, horizon),
        f'<rect width="{w}" height="{h}" fill="{INK}"/>',
        f'<rect width="{w}" height="{h}" fill="url(#haze)"/>',
        stars(w, h, horizon),
        floor_grid(w, h, horizon),
        horizon_line(w, horizon),
        ship(w * 0.5, cy, mark_scale),
        f'<text x="{w * 0.5 + size * 0.025:.1f}" y="{ty:.1f}" {common} font-size="{size:.1f}" fill="{PINK}" opacity="0.55">VOIDLINE</text>',
        f'<text x="{w * 0.5 - size * 0.025:.1f}" y="{ty:.1f}" {common} font-size="{size:.1f}" fill="{DEEPCYAN}" opacity="0.5">VOIDLINE</text>',
        f'<g filter="url(#soft)" opacity="0.35"><text x="{w * 0.5:.1f}" y="{ty:.1f}" {common} font-size="{size:.1f}" fill="{WHITE}">VOIDLINE</text></g>',
        f'<text x="{w * 0.5:.1f}" y="{ty:.1f}" {common} font-size="{size:.1f}" fill="{WHITE}">VOIDLINE</text>',
        # deck rule under the name: a line with tick marks, like a HUD ruler
        f'<line x1="{w * 0.5 - w * 0.185:.0f}" y1="{rule_y:.0f}" x2="{w * 0.5 + w * 0.185:.0f}" y2="{rule_y:.0f}" '
        f'stroke="{CYAN}" stroke-opacity="0.45" stroke-width="{max(1, h * 0.0018):.1f}"/>',
    ]
    for i in range(-5, 6):
        x = w * 0.5 + i * w * 0.185 / 5
        L = size * (0.11 if i % 5 else 0.2)
        parts.append(
            f'<line x1="{x:.1f}" y1="{rule_y - L:.1f}" x2="{x:.1f}" y2="{rule_y + L:.1f}" '
            f'stroke="{CYAN}" stroke-opacity="{0.55 if i == 0 else 0.28}" '
            f'stroke-width="{max(1, h * 0.0015):.1f}"/>'
        )
    parts.append("</svg>")
    return "\n".join(parts)


def splash_mark(size=1440):
    """Square launch art for Android's centred splash slot."""
    return "\n".join([
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{size}" height="{size}" viewBox="0 0 {size} {size}">',
        defs(size, size, size * 0.5),
        f'<rect width="{size}" height="{size}" fill="{INK}"/>',
        f'<rect width="{size}" height="{size}" fill="url(#haze)"/>',
        stars(size, size, size * 0.62),
        ship(size * 0.5, size * 0.5, size * 0.0136),
        "</svg>",
    ])


def favicon(size=64):
    s = size
    return "\n".join([
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{s}" height="{s}" viewBox="0 0 {s} {s}">',
        defs(s, s, s * 0.7),
        f'<rect width="{s}" height="{s}" rx="{s * 0.22:.1f}" fill="{INK}"/>',
        f'<rect width="{s}" height="{s}" rx="{s * 0.22:.1f}" fill="url(#haze)"/>',
        ship(s * 0.5, s * 0.455, s * 0.0192),
        "</svg>",
    ])


def splash_icon(size=512):
    """Transparent mark for Android 12's system splash (drawn on ink)."""
    return "\n".join([
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{size}" height="{size}" viewBox="0 0 {size} {size}">',
        defs(size, size),
        ship(size * 0.5, size * 0.5, size * 0.0112),
        "</svg>",
    ])


def render(svg_text, out_png, w=None, h=None):
    tmp = "/tmp/_voidline_art.svg"
    os.makedirs(os.path.dirname(out_png), exist_ok=True)
    with open(tmp, "w") as f:
        f.write(svg_text)
    cmd = ["rsvg-convert", "-o", out_png]
    if w:
        cmd += ["-w", str(w)]
    if h:
        cmd += ["-h", str(h)]
    cmd += ["--background-color", "none", tmp]
    subprocess.run(cmd, check=True)


def main():
    svg_dir = os.path.join(HERE, "svg")
    os.makedirs(svg_dir, exist_ok=True)
    masters = {
        "icon.svg": icon_any(1024),
        "icon-background.svg": adaptive_bg(1024),
        "icon-foreground.svg": adaptive_fg(1024),
        "icon-monochrome.svg": monochrome(1024),
        "splash.svg": splash(2560, 1440),
        "splash-mark.svg": splash_mark(1440),
        "favicon.svg": favicon(64),
    }
    for name, txt in masters.items():
        with open(os.path.join(svg_dir, name), "w") as f:
            f.write(txt)

    web = os.path.join(ROOT, "icons")
    for size in (192, 512):
        render(masters["icon.svg"], os.path.join(web, f"icon-{size}.png"), size, size)
    render(masters["icon-background.svg"], os.path.join(web, "maskable-512.png"), 512, 512)
    render(masters["icon.svg"], os.path.join(web, "apple-touch-icon.png"), 180, 180)
    render(masters["icon.svg"], os.path.join(web, "icon-1024.png"), 1024, 1024)
    shutil.copyfile(os.path.join(svg_dir, "favicon.svg"), os.path.join(ROOT, "favicon.svg"))
    render(masters["splash.svg"], os.path.join(web, "splash.png"), 1280, 720)

    res = os.path.join(APP, "android", "app", "src", "main", "res")
    if os.path.isdir(res):
        for d, k in {"mdpi": 1, "hdpi": 1.5, "xhdpi": 2, "xxhdpi": 3, "xxxhdpi": 4}.items():
            box = int(48 * k)
            folder = os.path.join(res, f"mipmap-{d}")
            render(masters["icon.svg"], os.path.join(folder, "ic_launcher.png"), box, box)
            render(masters["icon.svg"], os.path.join(folder, "ic_launcher_round.png"), box, box)
            render(masters["icon.svg"], os.path.join(folder, "ic_launcher_foreground.png"), box, box)
        nodpi = os.path.join(res, "drawable-nodpi")
        # adaptive layers are 108dp; 432px is xxxhdpi
        render(masters["icon-background.svg"], os.path.join(nodpi, "ic_launcher_background.png"), 432, 432)
        render(masters["icon-foreground.svg"], os.path.join(nodpi, "ic_launcher_foreground.png"), 432, 432)
        render(masters["splash.svg"], os.path.join(nodpi, "splash.png"), 2560, 1440)
        render(splash_icon(512), os.path.join(nodpi, "splash_icon.png"), 512, 512)
        print("android res written:", res)

    print("art written")


if __name__ == "__main__":
    main()

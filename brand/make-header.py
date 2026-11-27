"""Builds the X header (1500x500). Run: python3 brand/make-header.py  (needs Chrome)."""
import base64, math, pathlib, subprocess
HERE = pathlib.Path(__file__).resolve().parent
W, H = 1500, 500
OX, OXD, CREAM, GOLD, INK = "#7A1F2B", "#4E1019", "#F3EBDD", "#C9A154", "#1B1613"
seal = base64.b64encode((HERE.parent / "assets/seal-512.webp").read_bytes()).decode()
o = []
def path(pts, color, width=.8, op=1, close=False):
    d = "M" + " L".join(f"{x:.1f} {y:.1f}" for x, y in pts) + ("Z" if close else "")
    o.append(f'<path d="{d}" fill="none" stroke="{color}" stroke-width="{width}" opacity="{op}"/>')
def ring(cx, cy, r, amp, lobes, phase, color, width=.7, op=1):
    n = max(720, lobes * 24)
    path([(cx + (r + amp*math.sin(lobes*t + phase))*math.cos(t), cy + (r + amp*math.sin(lobes*t + phase))*math.sin(t))
          for t in (2*math.pi*i/n for i in range(n))], color, width, op, True)
def rosette(cx, cy, r, amp, lobes, k, color, op=1, width=.7):
    for i in range(k):
        ring(cx, cy, r, amp, lobes, 2*math.pi*i/k, color, width, op)

o.append(f'<rect width="{W}" height="{H}" fill="url(#bg)"/>')
# engraved wave field
for row in range(-4, 70):
    y0 = row*8
    path([(x, y0 + 11*math.sin(x/58 + row*.21) + 5*math.sin(x/23 - row*.13)) for x in range(-5, W+10, 5)], CREAM, .65, .13)
# big background rosettes
SX, SY = 1175, 250
rosette(SX, SY, 345, 38, 36, 9, GOLD, .22)
rosette(SX, SY, 268, 24, 48, 8, CREAM, .20)
rosette(0, 0, 150, 34, 18, 8, GOLD, .22)
rosette(0, H, 190, 30, 24, 8, GOLD, .16)
# calm patch behind the headline
o.append('<ellipse cx="480" cy="215" rx="560" ry="235" fill="url(#calm)"/>')
# family tree of coins, between headline and seal
def coin(x, y, r):
    o.append(f'<circle cx="{x}" cy="{y}" r="{r}" fill="{OX}" stroke="{GOLD}" stroke-width="2"/>'
             f'<circle cx="{x}" cy="{y}" r="{r*.62:.1f}" fill="none" stroke="{CREAM}" stroke-width="1" stroke-dasharray="2 2.4"/>')
nodes = [(815,262,15),(868,184,19),(872,340,13),(928,128,11),(936,236,14),(930,392,10)]
for a, b in [(0,1),(0,2),(1,3),(1,4),(2,5)]:
    (x1,y1,_), (x2,y2,_) = nodes[a], nodes[b]; m = (x1+x2)/2
    o.append(f'<path d="M{x1} {y1} C{m} {y1} {m} {y2} {x2} {y2}" fill="none" stroke="{GOLD}" stroke-width="1.6" opacity=".8"/>')
for n in nodes: coin(*n)
# seal medallion
o.append(f'<circle cx="{SX}" cy="{SY}" r="198" fill="{OXD}"/>')
for r, a, l, c in [(184,9,60,GOLD),(166,6,48,CREAM)]:
    rosette(SX, SY, r, a, l, 6, c, .85, .6)
o.append(f'<circle cx="{SX}" cy="{SY}" r="150" fill="{CREAM}"/>')
rosette(SX, SY, 141, 5, 40, 5, OX, .65, .6)
for r, c, w in [(198,GOLD,3),(205,GOLD,1),(150,GOLD,4)]:
    o.append(f'<circle cx="{SX}" cy="{SY}" r="{r}" fill="none" stroke="{c}" stroke-width="{w}"/>')
o.append(f'<image href="data:image/webp;base64,{seal}" x="{SX-134}" y="{SY-134}" width="268" height="268" filter="url(#drop)"/>')
# frame: bands, braid, microtext, corners
o.append(f'<path fill="{OXD}" fill-rule="evenodd" d="M0 0H{W}V{H}H0Z M34 34V{H-34}H{W-34}V34Z"/>')
for off in range(6):
    p = off*math.pi/3
    for y in (17, H-17):
        path([(x, y + 9*math.sin(x/9 + p)) for x in range(34, W-33, 2)], GOLD, .65, .8)
    for x in (17, W-17):
        path([(x + 9*math.sin(y/9 + p), y) for y in range(34, H-33, 2)], GOLD, .65, .8)
for i, w in [(5,1),(29,1.5),(34,3),(43,.8)]:
    o.append(f'<rect x="{i}" y="{i}" width="{W-2*i}" height="{H-2*i}" fill="none" stroke="{GOLD}" stroke-width="{w}"/>')
for y in (41.2, H-35.8):
    o.append(f'<text x="52" y="{y}" textLength="{W-104}" class="micro">{"EVERY COIN DIES · NAME WHO GETS WHAT’S LEFT · " * 7}</text>')
for x in (22, W-22):
    for y in (22, H-22):
        o.append(f'<circle cx="{x}" cy="{y}" r="25" fill="{OXD}" stroke="{GOLD}" stroke-width="2"/>')
        rosette(x, y, 15, 6, 12, 5, GOLD, 1, .6)
        o.append(f'<circle cx="{x}" cy="{y}" r="5" fill="{CREAM}"/>')
# type
o.append(f'''<text x="112" y="116" class="mono">HEIR&#160; ·&#160; $HEIR</text>
<path d="M392 110H760" stroke="{GOLD}" stroke-width="1.5"/><path d="M768 104l6 6-6 6-6-6Z" fill="{GOLD}"/>
<text x="106" y="208" class="h1">Every coin dies.</text>
<text x="108" y="275" class="h2">Name who gets what’s left.</text>
<path d="M112 303H774M112 309H774" stroke="{GOLD}" stroke-width=".9"/>
<text x="774" y="338" text-anchor="end" class="mono small">NAME AN HEIR&#160; ·&#160; SOLANA</text>''')
o.append(f'<rect width="{W}" height="{H}" filter="url(#grain)" opacity=".16"/>')

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">
<defs>
<radialGradient id="bg" cx="55%" cy="45%" r="75%"><stop offset="0" stop-color="#8A2532"/><stop offset="1" stop-color="#561520"/></radialGradient>
<radialGradient id="calm"><stop offset="0" stop-color="#6D1925" stop-opacity=".92"/><stop offset=".6" stop-color="#6D1925" stop-opacity=".75"/><stop offset="1" stop-color="#6D1925" stop-opacity="0"/></radialGradient>
<filter id="drop" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="6" stdDeviation="5" flood-color="{INK}" flood-opacity=".4"/></filter>
<filter id="grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="3" seed="7"/><feColorMatrix values="0 0 0 0 .95  0 0 0 0 .9  0 0 0 0 .8  0 0 0 1.8 -.75"/></filter>
</defs>{"".join(o)}</svg>'''
html = f'''<!doctype html><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,700;1,9..144,600&family=DM+Mono:wght@500&display=block" rel="stylesheet">
<style>html,body{{margin:0;overflow:hidden}}svg{{display:block}}text{{fill:{CREAM}}}
.h1{{font:700 86px Fraunces;letter-spacing:-1.5px;font-variation-settings:"opsz" 144}}
.h2{{font:italic 600 55px Fraunces;fill:#E6C375;font-variation-settings:"opsz" 144}}
.mono{{font:500 21px "DM Mono";letter-spacing:5px}}.small{{font-size:16px;fill:#E6C375}}
.micro{{font:500 6.5px "DM Mono";letter-spacing:1.5px;fill:#E6C375}}</style>{svg}'''
page = HERE / "header.html"; page.write_text(html, encoding="utf-8")
for name, scale in [("heir-x-header.png", 1), ("heir-x-header@2x.png", 2)]:
    subprocess.run(["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "--headless=new", "--hide-scrollbars",
        f"--force-device-scale-factor={scale}", f"--window-size={W},{H}", "--virtual-time-budget=8000",
        f"--screenshot={HERE/name}", page.as_uri()], check=True, capture_output=True, timeout=90)
    print(name)

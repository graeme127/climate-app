#!/usr/bin/env python3
"""Render Climometer's original, typographic C mark at favicon and app-icon sizes."""
from pathlib import Path
from math import cos, sin, radians
from PIL import Image, ImageDraw

PUBLIC = Path(__file__).resolve().parents[1] / 'public'
UNIT = 1024
BLUE = '#2863B8'
WHITE = '#FFFFFF'

def mark(size, opaque=False):
    # Oversample for clean edges, in particular at 16 pixels.
    image = Image.new('RGBA', (UNIT, UNIT), BLUE if opaque else (0, 0, 0, 0))
    d = ImageDraw.Draw(image)
    if not opaque:
        d.rounded_rectangle((20, 20, UNIT-21, UNIT-21), radius=220, fill=BLUE)
    center = UNIT / 2
    radius, stroke = 263, 125
    d.arc((center-radius, center-radius, center+radius, center+radius), 46, 314, fill=WHITE, width=stroke)
    # The round terminals keep the C legible when it is only a few pixels wide.
    for angle in (46, 314):
        r = radius - stroke/2
        x, y = center + r*cos(radians(angle)), center + r*sin(radians(angle))
        c = stroke/2
        d.ellipse((x-c, y-c, x+c, y+c), fill=WHITE)
    return image.resize((size,size), Image.Resampling.LANCZOS)

for filename, size, opaque in [('favicon-16x16.png',16,False), ('favicon-32x32.png',32,False), ('apple-touch-icon.png',180,True), ('android-chrome-192x192.png',192,False), ('android-chrome-512x512.png',512,False)]:
    mark(size, opaque).save(PUBLIC / filename, optimize=True)
mark(48).save(PUBLIC/'favicon.ico', format='ICO', sizes=[(16,16),(32,32),(48,48)], append_images=[mark(16),mark(32)])

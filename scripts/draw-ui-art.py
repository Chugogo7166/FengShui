"""Draws the small UI art that cannot be cut from the mockups because text lies over it."""
import random
from PIL import Image, ImageDraw

SCALE = 4


def hatch(width, height, seed=5):
    """A broad marker going back and forth, leaning right; overlaps get darker."""
    rng = random.Random(seed)
    out = Image.new("RGBA", (width * SCALE, height * SCALE), (72, 201, 189, 0))
    x = 16.0
    while x < width - 38:
        layer = Image.new("RGBA", out.size, (66, 200, 188, 0))
        pen = ImageDraw.Draw(layer)
        top, bottom, lean = 8 + rng.random() * 7, height - 8 - rng.random() * 7, 22 + rng.random() * 8
        radius = rng.choice([9, 10, 11, 13]) / 2
        ends = [((x + lean) * SCALE, (top + radius) * SCALE), (x * SCALE, (bottom - radius) * SCALE)]
        tint = (66 + rng.randint(-6, 8), 200 + rng.randint(-6, 6), 188 + rng.randint(-5, 5), rng.choice([105, 118, 132, 150]))
        pen.line(ends, fill=tint, width=int(radius * 2 * SCALE))
        for cx, cy in ends:
            pen.ellipse((cx - radius * SCALE, cy - radius * SCALE, cx + radius * SCALE, cy + radius * SCALE), fill=tint)
        out = Image.alpha_composite(out, layer)
        x += rng.choice([5, 6, 6.5, 7.5])
    return out.resize((width, height), Image.LANCZOS)


hatch(486, 88).save("assets/ui/marker-hatch.png", optimize=True)

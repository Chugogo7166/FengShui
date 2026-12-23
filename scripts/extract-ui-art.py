"""Split the S01–S06 mockups into interactive parts.

Surfaces hidden behind an object come from assets/generated (drawn by Codex from the
same mockups). Each one is aligned to its mockup and used only where the mockup is covered,
so everything else keeps the original pixels.
"""
from pathlib import Path

import cv2 as cv
import numpy as np

ROOT = Path("docs/design/img")
GEN = Path("assets/generated")
OUT = Path("assets/ui")
SPRITES = Path("assets/reference")
rng = np.random.default_rng(7)


def read(name):
    return cv.imread(str(ROOT / (name + ".jpg")))


def save(name, image, folder=OUT):
    folder.mkdir(parents=True, exist_ok=True)
    quality = [cv.IMWRITE_WEBP_QUALITY, 93] if name.endswith(".webp") else []
    cv.imwrite(str(folder / name), image, quality)


def generated(name, original):
    """The Codex picture warped onto its mockup."""
    h, w = original.shape[:2]
    image = cv.resize(cv.imread(str(GEN / (name + ".webp"))), (w, h), interpolation=cv.INTER_CUBIC)
    sift = cv.SIFT_create(6000)
    ka, da = sift.detectAndCompute(cv.cvtColor(image, cv.COLOR_BGR2GRAY), None)
    kb, db = sift.detectAndCompute(cv.cvtColor(original, cv.COLOR_BGR2GRAY), None)
    pairs = [m for m, n in cv.BFMatcher().knnMatch(da, db, k=2) if m.distance < .72 * n.distance]
    src = np.float32([ka[m.queryIdx].pt for m in pairs])
    dst = np.float32([kb[m.trainIdx].pt for m in pairs])
    matrix, inliers = cv.findHomography(src, dst, cv.RANSAC, 2.5)
    print(name, "aligned on", int(inliers.sum()), "points")
    return cv.warpPerspective(image, matrix, (w, h), flags=cv.INTER_CUBIC, borderMode=cv.BORDER_REPLICATE)


def blend(base, over, mask, feather=9):
    weight = cv.GaussianBlur(mask.astype(np.float32) / 255, (0, 0), feather / 2)[..., None]
    return (base * (1 - weight) + over * weight).round().astype(np.uint8)


def boxes(shape, rects):
    mask = np.zeros(shape[:2], np.uint8)
    for x0, y0, x1, y1 in rects:
        mask[y0:y1, x0:x1] = 255
    return mask


def tone(over, base, rects):
    """Match a picture's colours to the mockup, sampled in areas both show plainly."""
    out = over.astype(np.float32)
    mask = boxes(base.shape, rects) > 0
    return (out + (base[mask].mean(0) - out[mask].mean(0))).clip(0, 255).astype(np.uint8)


def paper(image, rects, donor, feather=8, source=None):
    """Cover writing with blank paper from another part of the same sheet."""
    out = image.copy()
    a, b, c, d = donor
    tile = (image if source is None else source)[b:d, a:c].astype(np.float32)
    flat = cv.GaussianBlur(tile, (0, 0), 14)
    grain = tile - flat
    for x0, y0, x1, y1 in rects:
        h, w = y1 - y0, x1 - x0
        noise = np.pad(grain, ((0, max(0, h - grain.shape[0])), (0, max(0, w - grain.shape[1])), (0, 0)), "symmetric")[:h, :w]
        # Shade runs smoothly between the clean pixels at the box edges; ink on an edge is ignored.
        shade = lambda part: np.percentile(part.reshape(-1, 3), 62, axis=0)
        left, right = shade(image[y0:y1, x0:x0+5]), shade(image[y0:y1, x1-5:x1])
        top, bottom = shade(image[y0:y0+4, x0:x1]), shade(image[y1-4:y1, x0:x1])
        u, v = np.linspace(0, 1, w)[None, :, None], np.linspace(0, 1, h)[:, None, None]
        fill = ((left * (1 - u) + right * u) + (top * (1 - v) + bottom * v)) / 2 + noise
        mask = np.zeros(image.shape[:2], np.uint8)
        mask[y0:y1, x0:x1] = 255
        layer = out.copy()
        layer[y0:y1, x0:x1] = fill.clip(0, 255)
        out = blend(out, layer, cv.erode(mask, np.ones((feather, feather), np.uint8)), feather)
    return out


def inpaint(image, rects, threshold, grow=7, radius=5):
    mask = np.zeros(image.shape[:2], np.uint8)
    gray = cv.cvtColor(image, cv.COLOR_BGR2GRAY)
    for x0, y0, x1, y1 in rects:
        mask[y0:y1, x0:x1] = np.where(gray[y0:y1, x0:x1] < threshold, 255, 0)
    mask = cv.dilate(mask, np.ones((grow, grow), np.uint8))
    return cv.inpaint(image, mask, radius, cv.INPAINT_TELEA)


def with_alpha(image, alpha):
    return np.dstack([image, alpha.astype(np.uint8)])


def outline(image, dark=120, close=5, least=400, soften=1.1, thin=0, margin=0):
    """Alpha for anything drawn with a closed ink outline."""
    gray = cv.cvtColor(image, cv.COLOR_BGR2GRAY)
    ink = np.where(gray < dark, 255, 0).astype(np.uint8)
    if margin:
        ink[:margin], ink[-margin:], ink[:, :margin], ink[:, -margin:] = 0, 0, 0, 0
    ink = cv.copyMakeBorder(ink, 20, 20, 20, 20, cv.BORDER_CONSTANT)
    shut = cv.morphologyEx(ink, cv.MORPH_CLOSE, cv.getStructuringElement(cv.MORPH_ELLIPSE, (close, close)))
    found, _ = cv.findContours(shut, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_NONE)
    alpha = np.zeros_like(shut)
    cv.drawContours(alpha, [c for c in found if cv.contourArea(c) >= least], -1, 255, -1)
    if thin:  # Drop stray lines that only touch the object.
        alpha = cv.morphologyEx(alpha, cv.MORPH_OPEN, cv.getStructuringElement(cv.MORPH_ELLIPSE, (thin, thin)))
    return cv.GaussianBlur(alpha, (0, 0), soften * .6)[20:-20, 20:-20]


def polygon(image, box, points):
    x0, y0, x1, y1 = box
    alpha = np.zeros((y1 - y0, x1 - x0), np.uint8)
    cv.fillPoly(alpha, [np.array([(x - x0, y - y0) for x, y in points], np.int32)], 255, cv.LINE_AA)
    return with_alpha(image[y0:y1, x0:x1], alpha)


def inked(image, box, strength=1.6):
    """Line art lifted off its paper: transparency follows how far a pixel is from the paper."""
    x0, y0, x1, y1 = box
    crop = image[y0:y1, x0:x1].astype(np.float32)
    ground = np.median(np.concatenate([crop[:2].reshape(-1, 3), crop[-2:].reshape(-1, 3)]), 0)
    alpha = (np.abs(crop - ground).max(2) / 255 * strength - .06).clip(0, 1)
    colour = ((crop - ground * (1 - alpha[..., None])) / np.maximum(alpha[..., None], .02)).clip(0, 255)
    return np.dstack([colour, alpha * 255]).astype(np.uint8)


# S01 ---------------------------------------------------------------------------------------
s01 = read("S01-title")
clean = generated("s01-bg", s01)
CLIPBOARD = [(1340,975),(1424,250),(1440,232),(1560,222),(1572,238),(1600,222),(1630,210),(1626,186),(1645,172),(1672,173),
    (1692,192),(1690,212),(1706,224),(1745,234),(1752,226),(1862,217),(1886,240),(1864,990),(1850,1012),(1822,1010),(1802,970)]
hidden = np.zeros(s01.shape[:2], np.uint8)
cv.fillPoly(hidden, [np.array(CLIPBOARD, np.int32)], 255)
hidden = cv.dilate(hidden, np.ones((17, 17), np.uint8))
hidden[960:, :1850] = 0
background = blend(s01, clean, hidden, 7)
background = paper(background, [(316, 105, 985, 268)], (1000, 60, 1160, 240))
save("title-background.webp", background)

rows = [(1540, 295, 1766, 352), (1438, 361, 1850, 476), (1480, 482, 1800, 568), (1520, 574, 1780, 657), (1456, 663, 1800, 743), (1456, 753, 1796, 836)]
board = paper(s01, rows, (1450, 866, 1760, 928), 10)
hsv = cv.cvtColor(board, cv.COLOR_BGR2HSV)
tint = boxes(board.shape, [(1420, 356, 1862, 492)]) & np.where((hsv[..., 0] > 60) & (hsv[..., 0] < 115) & (hsv[..., 1] > 5) & (hsv[..., 2] > 150), 255, 0).astype(np.uint8)
board = cv.inpaint(board, cv.dilate(tint, np.ones((5, 5), np.uint8)), 6, cv.INPAINT_TELEA)
save("title-clipboard.png", polygon(board, (1335, 165, 1895, 1020), [
    (1343,972),(1417,262),(1424,244),(1441,234),(1500,232),(1569,229),(1571,238),(1598,226),(1630,216),(1636,208),(1629,196),
    (1636,183),(1650,175),(1666,175),(1682,184),(1690,199),(1686,211),(1690,222),(1712,228),(1745,238),(1748,229),(1800,222),
    (1858,219),(1874,228),(1884,247),(1862,990),(1850,1010),(1830,1012),(1800,1000),(1815,985),(1780,972),(1745,968),(1700,962),(1580,970),(1500,963),(1343,975)]))

# The brush stroke behind the active entry: white where painted, so CSS can tint it.
strip = s01[370:478, 1430:1850].copy()
hsv = cv.cvtColor(strip, cv.COLOR_BGR2HSV)
stroke = np.where((hsv[..., 0] > 70) & (hsv[..., 0] < 105) & (hsv[..., 1] > 34), 255, 0).astype(np.uint8)
stroke = cv.morphologyEx(stroke, cv.MORPH_CLOSE, np.ones((13, 13), np.uint8))
ground = cv.cvtColor(strip, cv.COLOR_BGR2GRAY)
text = cv.dilate(np.where(ground < 128, 255, 0).astype(np.uint8), np.ones((5, 5), np.uint8))
strip = cv.inpaint(strip, text, 7, cv.INPAINT_TELEA)
save("marker-brush.png", with_alpha(strip, cv.GaussianBlur(stroke, (0, 0), 1)))
save("seal.png", inked(s01, (904, 126, 978, 202), 1.9))

# S02 ---------------------------------------------------------------------------------------
s02 = cv.resize(read("S02-category"), (1920, 1080), interpolation=cv.INTER_CUBIC)
clean = generated("s02-bg", s02)
save("category.webp", blend(s02, clean, boxes(s02.shape, [(66, 44, 252, 122), (728, 8, 1212, 124), (884, 436, 1046, 498), (1314, 772, 1466, 834), (542, 990, 694, 1052)]), 8))

# S03 ---------------------------------------------------------------------------------------
s03 = read("S03-level-list")
clean = generated("s03-bg", s03)
listing = blend(s03, clean, boxes(s03.shape, [(800, 60, 1850, 176)]), 7)
listing = paper(listing, [(48, 26, 228, 98), (140, 108, 625, 222), (236, 224, 542, 278)], (300, 290, 560, 360))
listing = blend(listing, clean, boxes(s03.shape, [(800, y, 1302, y + 98) for y in (205, 333, 461, 589)] + [(1340, y, 1836, y + 98) for y in (205, 333, 461, 589, 717)] + [(800, 716, 1306, 826), (808, 60, 922, 204)]), 7)
save("level-list.webp", listing)


def tab(name, box):
    """Tab paper with its number and underline taken off."""
    x0, y0, x1, y1 = box
    crop = s03[y0:y1, x0:x1].copy()
    body = crop[4:-4, 4:-4]
    blank = np.median(body.reshape(-1, 3), 0)
    grain = s03[300:300+body.shape[0], 300:300+body.shape[1]].astype(np.float32)
    crop[4:-4, 4:-4] = (blank + grain - cv.GaussianBlur(grain, (0, 0), 12)).clip(0, 255)
    save("tab-" + name + ".png", crop)


tab("teal", (817, 72, 908, 181))
tab("yellow", (916, 91, 1003, 156))
tab("pink", (1015, 83, 1102, 158))


def disc(name, cx, cy, r):
    crop = s03[cy-r-1:cy+r+1, cx-r-1:cx+r+1]
    alpha = np.zeros(crop.shape[:2], np.uint8)
    cv.circle(alpha, (r + 1, r + 1), r, 255, -1, cv.LINE_AA)
    save(name + ".png", with_alpha(crop, alpha))


disc("coin", 1170, 253, 20)
disc("coin-empty", 1170, 638, 20)
save("lock.png", inked(s03, (1726, 224, 1772, 278), 1.7))
save("back-arrow.png", inked(s03, (54, 32, 114, 92), 1.5))

# S04 ---------------------------------------------------------------------------------------
s04, s05, s06 = read("S04-level"), read("S05-notebook-index"), read("S06-pause")
raw = cv.resize(cv.imread(str(GEN / "s04-desk.webp")), (1920, 1080), interpolation=cv.INTER_CUBIC)
# The generated sheet sits a little off; stretch it so its border lands on the mockup's.
xs = np.interp(np.arange(1920), [0, 274, 1629, 1919], [0, 247, 1631, 1919]).astype(np.float32)
ys = np.interp(np.arange(1080), [0, 108, 1027, 1079], [0, 107, 1027, 1079]).astype(np.float32)
desk = cv.remap(raw, np.tile(xs, (1080, 1)), np.tile(ys[:, None], (1, 1920)), cv.INTER_CUBIC)
blank = cv.resize(raw[190:240, 390:440], (8, 8), interpolation=cv.INTER_AREA).mean((0, 1))
inner = np.zeros(desk.shape[:2], np.uint8)
inner[134:1002, 302:1600] = 255
# The grid is drawn by the game, so it can line up with every board size.
gray = cv.cvtColor(desk, cv.COLOR_BGR2GRAY).astype(np.float32)
lines = np.where((gray < cv.GaussianBlur(gray, (0, 0), 9) - 2.2) & (inner > 0), 255, 0).astype(np.uint8)
smooth = cv.GaussianBlur(cv.inpaint(desk, cv.dilate(lines, np.ones((5, 5), np.uint8)), 5, cv.INPAINT_TELEA), (0, 0), 3)
grain = listing[300:360, 300:560].astype(np.float32)
grain -= cv.GaussianBlur(grain, (0, 0), 10)
grain = np.concatenate([grain, grain[:, ::-1]], 1)
grain = np.tile(np.concatenate([grain, grain[::-1]], 0), (10, 4, 1))[:1080, :1920]
desk = blend(desk, (smooth + grain).clip(0, 255).astype(np.uint8), inner, 3)
save("desk.webp", desk)
save("tape.png", polygon(s04, (128, 28, 258, 80), [(133, 44), (251, 33), (253, 62), (136, 77)]))

tips = paper(s04, [(432, 61, 1482, 137)], (300, 290, 560, 360), 6, s03)[48:158, 418:1500]
save("board-tips.png", with_alpha(tips, outline(tips, 110, 13, 4000, thin=19)))

panel = s04[176:832, 1488:1908].copy()
sheet = paper(s04, [(1538, 272, 1753, 306), (1538, 287, 1846, 788)], (300, 290, 560, 360), 8, s03)[176:832, 1488:1908]
alpha = outline(panel, 104, 17, 5000, thin=13)
alpha[:56, :230], alpha[646:] = 0, 0
save("properties.png", with_alpha(sheet, alpha))

cover = inpaint(s04, [(44, 806, 160, 880)], 178, 7, 6)[738:1080, 0:276]
save("notebook-cover.png", polygon(cv.copyMakeBorder(cover, 738, 0, 0, 0, cv.BORDER_CONSTANT), (0, 738, 276, 1080), [
    (0,788),(20,774),(79,766),(169,750),(201,746),(220,754),(229,789),(245,794),(253,820),(246,833),(257,841),(260,869),(251,879),
    (265,888),(268,921),(255,935),(266,1044),(263,1068),(255,1080),(43,1080),(21,1010),(0,905)]))
frame = inpaint(s04, [(1662, 880, 1846, 942), (1690, 952, 1822, 984)], 200, 7, 6)[852:1034, 1536:1886]
plate = np.zeros((182, 350), np.uint8)
cv.rectangle(plate, (24, 24), (326, 158), 255, -1)
save("submit-frame.png", with_alpha(frame, cv.dilate(plate, cv.getStructuringElement(cv.MORPH_ELLIPSE, (29, 29)))))
for name, x, y in (("undo", 1720, 95), ("settings", 1833, 95)):
    crop = s04[y-46:y+46, x-46:x+46]
    disk = np.zeros(crop.shape[:2], np.uint8)
    cv.circle(disk, (46, 46), 44, 255, -1, cv.LINE_AA)
    save(name + ".png", with_alpha(crop, disk))
bubble = inpaint(s04, [(46, 470, 130, 508)], 150, 7, 5)[452:524, 6:148]
save("bubble.png", with_alpha(bubble, outline(s04[452:524, 6:148], 120, 9, 500)))


# Furniture, 136 px a cell, each cropped to its footprint so it lands where the mockup has it.
def sprite(name, rect, cells, turn=None, dark=105, close=5, least=60, extra=None, margin=11):
    x, y, w, h = rect
    crop = cv.resize(s04[y:y+h, x:x+w], (w * 2, h * 2), interpolation=cv.INTER_CUBIC)
    alpha = outline(crop, dark, close, least, 1.4, margin=margin)
    if extra is not None:
        alpha = np.maximum(alpha, extra(crop))
    put(name, with_alpha(crop, alpha), cells, turn)


def put(name, image, cells, turn=None):
    if turn is not None:
        image = cv.rotate(image, turn)
    alpha = image[..., 3:].astype(np.float32) / 255
    size = (136 * cells[0], 136 * cells[1])
    colour = cv.resize(image[..., :3].astype(np.float32) * alpha, size, interpolation=cv.INTER_CUBIC)
    small = cv.resize(image[..., 3].astype(np.float32) / 255, size, interpolation=cv.INTER_CUBIC).clip(0, 1)
    save(name + ".png", np.dstack([(colour / np.maximum(small[..., None], .01)).clip(0, 255), small * 255]).astype(np.uint8), SPRITES)


C = 68
X, Y = 518, 253
at = lambda x, y, w, h: (X + x * C, Y + y * C, w * C, h * C)
sprite("plant", at(0, 0, 1, 1), (1, 1), dark=135, close=9)
sprite("stove", at(1, 0, 2, 1), (2, 1))
sprite("prep", at(3, 0, 2, 1), (1, 2), cv.ROTATE_90_COUNTERCLOCKWISE)
sprite("sink", at(4, 1, 2, 1), (2, 1))
sprite("dresser", at(6, 1, 2, 2), (2, 2))
sprite("sofa", at(0, 5, 2, 4), (4, 2), cv.ROTATE_90_CLOCKWISE)
sprite("tv_stand", at(5, 5, 1, 4), (4, 1), cv.ROTATE_90_COUNTERCLOCKWISE)


def refrigerator(crop):
    """A solid body; the open doors are thin or dashed, so they are lifted by darkness."""
    line = inked(crop, (0, 0, crop.shape[1], crop.shape[0]), 3.4)[..., 3]
    line = np.where(line > 70, line, 0).astype(np.uint8)
    line[:, :118], line[:, 252:], line[:4], line[-4:] = 0, 0, 0, 0
    line[133:140, 160:] = 0  # floor grid
    cv.rectangle(line, (8, 9), (118, 263), 255, -1)
    cv.rectangle(line, (118, 82), (131, 180), 255, -1)
    return line


sprite("fridge", at(1, 2, 2, 2), (2, 2), cv.ROTATE_90_COUNTERCLOCKWISE, dark=0, extra=refrigerator)


def card(name, corners):
    """The picture on a tilted photo card, squared up from its four ink corners."""
    big = cv.resize(s04, None, fx=4, fy=4, interpolation=cv.INTER_CUBIC)
    matrix = cv.getPerspectiveTransform(np.float32(corners) * 4, np.float32([(14, 10), (122, 10), (122, 262), (14, 262)]))
    flat = cv.warpPerspective(big, matrix, (136, 272), flags=cv.INTER_AREA)
    alpha = np.zeros((272, 136), np.uint8)
    cv.rectangle(alpha, (20, 15), (116, 257), 255, -1)
    alpha = cv.dilate(alpha, cv.getStructuringElement(cv.MORPH_ELLIPSE, (13, 13)))
    save(name + ".png", with_alpha(flat, cv.GaussianBlur(alpha, (0, 0), .7)), SPRITES)


card("aquarium", [(178.5, 414), (251, 422.5), (230.5, 564.5), (160, 555)])
card("dining_table", [(153.5, 594), (222, 583), (242, 720), (174.5, 730.5)])

sheet = cv.imread(str(GEN / "sprites.webp"))


def keyed(image):
    b, g, r = [image[..., i].astype(np.float32) for i in range(3)]
    key = (np.minimum(r, b) - g).clip(0, 255) / 255
    alpha = 1 - ((key - .25) / .45).clip(0, 1)
    out = image.astype(np.float32)
    edge = key > .12
    out[edge] = np.minimum(out[edge], out[edge][:, 1:2] + 26)
    return np.dstack([out, cv.erode((alpha * 255).astype(np.uint8), np.ones((3, 3), np.uint8))]).astype(np.uint8)


def drawn(name, image, cells, pad=9):
    image = keyed(image)
    ys, xs = np.where(image[..., 3] > 128)
    image = image[ys.min():ys.max()+1, xs.min():xs.max()+1]
    w, h = 136 * cells[0], 136 * cells[1]
    canvas = np.zeros((h, w, 4), np.uint8)
    canvas[pad:h-pad, pad:w-pad] = cv.resize(image, (w - 2 * pad, h - 2 * pad), interpolation=cv.INTER_AREA)
    save(name + ".png", canvas, SPRITES)


drawn("desk", sheet[60:490, 650:1060], (2, 2))
drawn("shoe_cabinet", sheet[630:930, 40:600], (2, 1))
bed = cv.imread(str(GEN / "bed.webp"))
drawn("bed_double", bed, (3, 4), 12)
plan = cv.imread(str(GEN / "wardrobe.webp"))
half = plan.shape[0] // 2
drawn("wardrobe", plan[:half], (4, 1), 8)
drawn("office_screen", cv.rotate(plan[half:], cv.ROTATE_90_CLOCKWISE), (1, 3), 8)
drawn("toilet", sheet[560:980, 720:990], (1, 2), 12)

# S05 ---------------------------------------------------------------------------------------
clean = generated("s05-book", s05)
book = blend(s05, clean, boxes(s05.shape, [(352, 200, 925, 906), (985, 200, 1560, 906), (1590, 262, 1672, 926)]), 9)
save("open-book.png", polygon(book, (264, 169, 1671, 1023), [
    (281,247),(288,209),(319,192),(391,182),(522,181),(643,182),(795,179),(866,176),
    (916,181),(956,193),(992,183),(1117,176),(1262,183),(1377,185),(1494,185),
    (1558,191),(1612,186),(1630,196),(1636,220),(1634,926),(1628,948),(1604,962),(1200,963),(984,962),(971,975),(971,1019),(957,1007),
    (943,1020),(942,968),(331,963),(300,960),(285,944),(281,920)]))

# S06 ---------------------------------------------------------------------------------------
rows = [(812, 208, 1140, 292), (1156, 186, 1210, 240), (712, 303, 1206, 395), (724, 404, 1186, 488), (724, 495, 1186, 577),
        (724, 584, 1186, 667), (724, 673, 1186, 770), (724, 778, 1186, 884)]
pause = paper(s06, rows, (730, 884, 1130, 904), 6)
save("pause-board.png", polygon(pause, (655, 53, 1263, 970), [
    (673,160),(684,142),(705,134),(852,136),(880,134),(902,127),(914,115),(917,104),(916,88),(928,72),(945,64),(962,63),
    (984,70),(998,84),(1002,102),(1005,115),(1018,127),(1040,134),(1070,138),(1167,136),(1229,140),(1246,155),(1249,175),
    (1249,921),(1240,945),(1210,958),(726,958),(690,952),(674,930)]))


def pictogram(name, box, filled=True):
    x0, y0, x1, y1 = box
    crop = cv.resize(s06[y0:y1, x0:x1], None, fx=2, fy=2, interpolation=cv.INTER_CUBIC)
    shape = outline(crop, 120, 7, 160)
    hsv = cv.cvtColor(crop, cv.COLOR_BGR2HSV)
    spark = np.where((hsv[..., 0] > 14) & (hsv[..., 0] < 32) & (hsv[..., 1] > 120) & (hsv[..., 2] > 170), 255, 0).astype(np.uint8)
    lines = inked(crop, (0, 0, crop.shape[1], crop.shape[0]), 2.4)[..., 3] if filled else np.zeros_like(shape)
    save("menu-" + name + ".png", with_alpha(crop, np.maximum(np.maximum(shape, cv.GaussianBlur(spark, (0, 0), .8)), np.where(lines > 90, lines, 0))))


pictogram("resume", (764, 318, 856, 386), False)
pictogram("howto", (748, 408, 870, 486))
pictogram("settings", (752, 500, 866, 574))
pictogram("restart", (756, 588, 864, 664))
pictogram("home", (738, 678, 884, 768))
pictogram("quit", (758, 790, 868, 876))

# A tintable felt-pen scribble for highlights: opaque where drawn.
h, w = 120, 460
pen = np.zeros((h * 2, w * 2), np.float32)
for i, x in enumerate(np.arange(26, w * 2 - 70, 15.0)):
    lean = 36
    top = rng.normal(14 if 60 < x < w * 2 - 150 else 40, 7)
    bottom = h * 2 - rng.normal(14 if 60 < x < w * 2 - 150 else 40, 7)
    layer = np.zeros_like(pen)
    cv.line(layer, (int(x + lean + rng.normal(0, 3)), int(top)), (int(x - 10 + rng.normal(0, 3)), int(bottom)), 1, 17, cv.LINE_AA)
    pen = np.maximum(pen, layer * rng.uniform(.62, 1))
pen = cv.GaussianBlur(cv.resize(pen, (w, h), interpolation=cv.INTER_AREA), (0, 0), .6)
save("marker-pen.png", with_alpha(np.full((h, w, 3), 255, np.uint8), pen * 255))

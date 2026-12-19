"""Extract UI art from the supplied mockups and remove sample labels."""
from pathlib import Path

import cv2 as cv
import numpy as np

ROOT = Path("docs/design/img")
OUT = Path("assets/ui")
OUT.mkdir(parents=True, exist_ok=True)


def read(name):
    return cv.imread(str(ROOT / (name + ".jpg")))


def save(name, image):
    cv.imwrite(str(OUT / name), image, [cv.IMWRITE_WEBP_QUALITY, 94] if name.endswith(".webp") else [])


def erase(image, boxes):
    mask = np.zeros(image.shape[:2], np.uint8)
    for x0, y0, x1, y1, threshold in boxes:
        area = image[y0:y1, x0:x1]
        gray = cv.cvtColor(area, cv.COLOR_BGR2GRAY)
        mask[y0:y1, x0:x1] = np.where(gray < threshold, 255, 0).astype(np.uint8)
    mask = cv.dilate(mask, np.ones((5, 5), np.uint8))
    return cv.inpaint(image, mask, 6, cv.INPAINT_TELEA)


def patch(image, box, shift, feather=16):
    x0, y0, x1, y1 = box
    dx, dy = shift
    image = image.copy()
    dest = image[y0:y1, x0:x1]
    donor = image[y0+dy:y1+dy, x0+dx:x1+dx].copy()
    y, x = np.indices(dest.shape[:2])
    weight = np.minimum.reduce([x, y, x1-x0-1-x, y1-y0-1-y]).clip(0, feather) / feather
    dest[:] = (dest * (1-weight[..., None]) + donor * weight[..., None]).astype(np.uint8)
    return image


def polygon(image, box, points):
    x0, y0, x1, y1 = box
    crop = cv.cvtColor(image[y0:y1, x0:x1], cv.COLOR_BGR2BGRA)
    alpha = np.zeros(crop.shape[:2], np.uint8)
    cv.fillPoly(alpha, [np.array([(x-x0, y-y0) for x, y in points], np.int32)], 255, cv.LINE_AA)
    crop[:, :, 3] = alpha
    return crop


title = erase(read("S01-title"), [
    (316, 109, 981, 262, 212), (1540, 289, 1765, 352, 192),
    (1511, 392, 1803, 457, 157), (1496, 495, 1823, 552, 191),
    (1567, 583, 1744, 642, 191), (1497, 671, 1820, 735, 191),
    (1507, 762, 1786, 823, 191),
])
save("title.webp", title)

category = erase(read("S02-category"), [
    (67, 45, 249, 118, 207), (730, 19, 1213, 115, 205),
    (883, 440, 1043, 495, 158), (1316, 777, 1461, 829, 156),
    (548, 993, 685, 1050, 164),
])
save("category.webp", category)

listing = read("S03-level-list")
listing = erase(listing, [
    (47, 24, 224, 96, 180), (143, 118, 617, 199, 175), (240, 221, 535, 273, 181),
    *[(a+4, 89, b-4, 143, 190) for a,b in [(815,908),(914,1007),(1011,1105),(1111,1204),
        (1208,1304),(1346,1436),(1440,1532),(1539,1633),(1639,1732),(1737,1832)]],
    *[(813, a, 1298, b, 200) for a,b in [(222,283),(352,416),(475,542),(606,666),(725,809)]],
    *[(1355, a, 1796, b, 199) for a,b in [(222,281),(349,415),(475,542),(608,670),(738,803)]],
])
listing = patch(listing, (797, 711, 1303, 822), (0, -125), 14)
save("level-list.webp", listing)

board = read("S04-level")
save("desk.webp", board[2:43, 378:1650])
save("paper.webp", listing[318:346, 934:1204])
save("draft-tape.png", polygon(board, (1542, 73, 1652, 190), [
    (1547, 106), (1575, 78), (1649, 145), (1624, 185),
]))
canvas = board[49:155, 418:1505].copy()
pixels = canvas[14:87, 15:1072]
paper = cv.resize(listing[325:346, 810:1210], (pixels.shape[1], pixels.shape[0]))
pixels[:] = paper
save("board-tips.webp", canvas)
panel = board.copy()
blank = cv.resize(listing[291:310, 927:1237], (327, 529))
panel[262:791, 1526:1853] = blank
panel = erase(panel, [(1559, 283, 1845, 333, 174), (1531, 738, 1850, 781, 174)])
save("properties.png", polygon(panel, (1490, 175, 1911, 831), [
    (1495,282),(1530,275),(1525,251),(1562,241),(1661,244),(1739,246),(1782,244),
    (1793,205),(1810,182),(1839,181),(1861,195),(1868,213),(1858,236),(1871,243),
    (1884,245),(1892,761),(1903,787),(1885,808),(1865,814),(1543,827),(1524,804),
    (1505,800),(1496,541),
]))
cover = erase(board, [(47, 821, 158, 877, 185)])
save("notebook-cover.png", polygon(cover, (0, 739, 274, 1080), [
    (0,788),(20,774),(79,766),(169,750),(201,746),(220,754),(229,789),(245,794),
    (253,820),(246,833),(257,841),(260,869),(251,879),(265,888),(272,921),(258,935),
    (274,1044),(261,1068),(241,1079),(43,1079),(21,1010),(2,905),
]))
stamp = erase(board, [(1645, 883, 1857, 947, 196), (1683, 950, 1839, 983, 179)])
save("submit-frame.png", polygon(stamp, (1535, 852, 1884, 1034), [
    (1544,875),(1559,862),(1855,861),(1873,877),(1880,927),(1877,1004),
    (1862,1023),(1568,1026),(1548,1015),(1540,987),
]))
for name, x0, y0, x1, y1 in [
    ("undo",1673,47,1768,140), ("settings",1783,46,1881,141),
]:
    a = cv.cvtColor(board[y0:y1, x0:x1], cv.COLOR_BGR2BGRA)
    alpha = np.zeros(a.shape[:2], np.uint8)
    cv.ellipse(alpha, ((x1-x0)//2, (y1-y0)//2-1), ((x1-x0)//2-3,(y1-y0)//2-3), 0, 0, 360, 255, -1, cv.LINE_AA)
    a[:,:,3] = alpha
    save(name+".png", a)

sprites = Path("assets/reference")
sprites.mkdir(parents=True, exist_ok=True)

def sprite(name, box, points, cells, rotate=None):
    image = polygon(board, box, points)
    if rotate is not None:
        image = cv.rotate(image, rotate)
    cv.imwrite(str(sprites / (name + ".png")), cv.resize(image, (136*cells[0], 136*cells[1]), interpolation=cv.INTER_CUBIC))

sprite("bed_double", (1615, 356, 1766, 539), [
    (1618,365),(1751,357),(1761,365),(1759,390),(1755,401),(1760,519),
    (1753,532),(1630,537),(1619,530),(1618,406),(1626,382),(1618,380),
], (3,4))
sprite("aquarium", (153, 409, 251, 574), [
    (171,421),(181,413),(246,419),(244,463),(229,565),(225,570),(160,559),(155,554),
], (1,2))
sprite("fridge", (585, 387, 652, 525), [
    (588,397),(640,391),(647,395),(644,440),(645,514),(640,520),(589,516),
], (2,2), cv.ROTATE_90_COUNTERCLOCKWISE)

book = read("S05-notebook-index")

def paper_fill(image, box, donor_box, feather=22):
    x0, y0, x1, y1 = box
    a, b, c, d = donor_box
    target = image[y0:y1, x0:x1]
    donor = cv.resize(image[b:d, a:c].copy(), (x1-x0, y1-y0), interpolation=cv.INTER_CUBIC)
    y, x = np.indices(target.shape[:2])
    weight = np.minimum.reduce([x, y, x1-x0-1-x, y1-y0-1-y]).clip(0, feather) / feather
    target[:] = (target * (1-weight[..., None]) + donor * weight[..., None]).astype(np.uint8)


paper_fill(book, (363, 211, 918, 907), (408, 857, 879, 870))
paper_fill(book, (995, 210, 1553, 909), (1050, 856, 1475, 868))
book = erase(book, [(1505, 204, 1550, 249, 162),
    *[(1603,a,1643,b,160) for a,b in [(294,346),(390,449),(481,540),(573,627),
        (667,717),(754,812),(847,907)]]])
save("open-book.png", polygon(book, (264, 169, 1671, 1023), [
    (281,247),(288,209),(319,192),(391,182),(522,181),(643,182),(795,179),(866,176),
    (916,181),(956,193),(992,183),(1117,176),(1262,183),(1377,185),(1494,185),
    (1558,191),(1612,196),(1632,211),(1639,271),(1598,278),(1598,918),(1649,921),
    (1650,925),(1637,946),(1600,969),(984,968),(971,981),(975,1019),(957,1007),
    (943,1020),(938,973),(331,972),(300,967),(282,950),(271,928),
]))

page = read("S05-notebook-page")
page = erase(page, [(451, 531, 507, 563, 161)])
save("water-bad.webp", page[435:608, 406:616])
save("water-good.webp", page[433:606, 654:869])
save("beam-bad.webp", board[151:293, 31:198])
save("beam-good.webp", board[151:293, 205:371])

pause = erase(read("S06-pause"), [
    (817, 218, 1126, 279, 199),(1164, 194, 1202, 232, 180),
    (876, 321, 1134, 378, 164),(880, 415, 1147, 476, 192),
    (886, 507, 1148, 563, 190),(885, 591, 1141, 649, 190),
    (878, 688, 1152, 754, 190),(879, 780, 1169, 863, 222),
])
save("pause-board.png", polygon(pause, (655, 53, 1263, 970), [
    (675,157),(699,138),(845,130),(889,130),(911,110),(918,83),(937,65),(954,63),
    (985,66),(1002,89),(1005,116),(1029,132),(1167,134),(1229,148),(1244,171),
    (1251,921),(1236,941),(1199,958),(726,958),(697,947),(672,924),
]))

# Rebuild the desktop texture with the marker grain tilted across the viewport.
strip = cv.cvtColor(board[2:43, 378:1650], cv.COLOR_BGR2RGB)
height, width = 624, 1100
y, x = np.indices((height, width), dtype=np.float32)
diagonal = x * .91 + y * .49
rolling = y * .75 - x * .32
def mirror(values, bound):
    values = np.mod(values, 2 * bound)
    return np.minimum(values, 2 * bound - values).astype(np.float32)
grain = cv.remap(strip, mirror(diagonal, strip.shape[1]-2), mirror(rolling, strip.shape[0]-2), cv.INTER_CUBIC)
grain = cv.GaussianBlur(grain, (3, 3), .65)
save("desk.webp", cv.cvtColor(grain, cv.COLOR_RGB2BGR))

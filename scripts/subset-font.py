"""Generate the game's Chinese fonts from the OFL source: one with the game's own words, and pages with the rest.

Players type names and letters of their own. The browser loads a page only when such text needs it.
"""
import csv
import json
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont

source = Path("assets/fonts/ChenYuluoyan.ttf")
fonts = Path("public/fonts")
pages = 12


def game_text():
    records = []
    for table in sorted(Path("data/source").glob("*.tsv")):
        with table.open(encoding="utf-8-sig") as file:
            records.extend(csv.DictReader(file, delimiter="\t"))
    simplified = json.loads(Path("data/i18n/zh-Hans.json").read_text(encoding="utf8"))
    chars = "".join(row["zh-Hant"] for row in records) + "".join(simplified.values())
    return {ord(char) for char in chars + "".join(map(chr, range(32, 127))) + "↶↷⚙×→←✓▲▼━♙▦♧♨◈▧═"}


def write(target, codes):
    options = subset.Options()
    options.flavor = "woff2"
    options.name_IDs = ["*"]
    font = TTFont(source)
    for record in font["name"].names:
        if record.nameID in {1, 3, 4, 6, 16, 21}:
            record.string = "ApprenticeHandSubset" if record.nameID == 6 else "Apprentice Hand Subset"
    subsetter = subset.Subsetter(options=options)
    subsetter.populate(unicodes=codes)
    subsetter.subset(font)
    font.flavor = "woff2"
    font.save(target)
    return f"{target} {target.stat().st_size}"


if __name__ == "__main__":
    ours = game_text()
    rest = sorted(set(TTFont(source).getBestCmap()) - ours)
    size = -(-len(rest) // pages)
    jobs = [(fonts / "ApprenticeHand.woff2", ours)]
    rules = []
    for i in range(pages):
        codes, name = rest[i * size:(i + 1) * size], f"ApprenticeHand-{i + 1:02d}.woff2"
        jobs.append((fonts / name, codes))
        rules.append(f"@font-face{{font-family:Chen;src:url('/fonts/{name}') format('woff2');font-display:swap;unicode-range:U+{codes[0]:X}-{codes[-1]:X}}}\n")
    # The browser tries the last rule first, so the game's own font answers before any page is loaded.
    rules.append("@font-face{font-family:Chen;src:url('/fonts/ApprenticeHand.woff2') format('woff2');font-display:swap}\n")
    Path("src/fonts.css").write_text("/* Written by scripts/subset-font.py. */\n" + "".join(rules), encoding="utf8", newline="\n")
    with ProcessPoolExecutor(6) as pool:
        for line in pool.map(write, *zip(*jobs)):
            print(line)

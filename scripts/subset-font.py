"""Generate the game's Chinese font from the OFL source and current text table."""
from pathlib import Path
import csv

from fontTools import subset
from fontTools.ttLib import TTFont

source = Path("assets/fonts/ChenYuluoyan.ttf")
target = Path("public/fonts/ApprenticeHand.woff2")
records = []
for table in sorted(Path("data/source").glob("*.tsv")):
    with table.open(encoding="utf-8-sig") as file:
        records.extend(csv.DictReader(file, delimiter="\t"))
import json
simplified = json.loads(Path("data/i18n/zh-Hans.json").read_text(encoding="utf8"))
chars = "".join(row["zh-Hant"] for row in records) + "".join(simplified.values())
chars += "".join(chr(i) for i in range(32, 127)) + "↶↷⚙×→←✓▲▼━♙▦♧♨◈▧═"

options = subset.Options()
options.flavor = "woff2"
options.name_IDs = ["*"]
font = TTFont(source)
names = font["name"]
for record in names.names:
    if record.nameID in {1, 3, 4, 6, 16, 21}:
        record.string = "ApprenticeHandSubset" if record.nameID == 6 else "Apprentice Hand Subset"
subsetter = subset.Subsetter(options=options)
subsetter.populate(text=chars)
subsetter.subset(font)
font.flavor = "woff2"
font.save(target)
print(target, target.stat().st_size)

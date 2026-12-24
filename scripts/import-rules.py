"""Copies the rule texts of 風水規則總表.xlsx into data/source/rules.tsv.

    python scripts/import-rules.py path/to/風水規則總表.xlsx

Short labels, good names and translations live only in the table, so they are kept. A translation whose
Chinese changed is cleared; `npm run text:export` then lists it as missing. Needs openpyxl.
"""
import csv
import sys
from pathlib import Path

import openpyxl

TABLE = Path('data/source/rules.tsv')
HEAD = ['key', '位置與字數上限', 'zh-Hant', 'zh-Hans', 'en']
FIELDS = {
    '便條紙標題': 'bad', '凶圖說': 'bad_caption', '吉圖說': 'good_caption', '左頁口訣': 'tip', '凶寓意': 'bad_omen', '吉寓意': 'good_omen',
    '右頁副標': 'subtitle', '① 哪裡有問題？': 'where', '② 為什麼忌諱？': 'why', '③ 怎麼調整？': 'how', '師父說': 'master', '民俗概念': 'concept',
}


def clean(text):
    # The screens write 樑; the sheet writes 梁.
    return '|'.join(part.strip() for part in str(text).replace('梁', '樑').splitlines()).replace(' ‧ ', '・')


def main(book):
    old = {}
    if TABLE.exists():
        with TABLE.open(encoding='utf8', newline='') as file:
            old = {row[0]: row for row in list(csv.reader(file, delimiter='\t', quoting=csv.QUOTE_NONE))[1:]}
    rows = [row for row in openpyxl.load_workbook(book, read_only=True).worksheets[0].iter_rows(values_only=True) if any(row)]
    head = next(row for row in rows if row[0] == '編號')
    table = []
    for row in rows[rows.index(head) + 1:]:
        rule = 'rule.' + row[0].lower()
        table += [old.get(rule + '.' + name, [rule + '.' + name, '', '', '', '']) for name in ('label', 'good')]
        for title, value in zip(head, row):
            if title in FIELDS:
                key, text = rule + '.' + FIELDS[title], clean(value)
                kept = old.get(key)
                table.append(kept if kept and kept[2] == text else [key, 'rule', text, '', ''])
    with TABLE.open('w', encoding='utf8', newline='\n') as file:
        file.writelines('\t'.join(row) + '\n' for row in [HEAD, *table])
    print(len(table), 'texts,', sum(not row[4] for row in table), 'without English')


main(sys.argv[1])

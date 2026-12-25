# 05 資料格式

關卡、風水規則、家具全部是 JSON，程式裡不寫任何一關的內容。新增家具或關卡只改資料；只有新的判定方式才要寫程式（[06-rules-engine.md](06-rules-engine.md)）。所有顯示文字只存字串 key（[09-i18n.md](09-i18n.md)）。

## 檔案配置

```
data/
  furniture/          家具定義
  rules/              風水規則（格局）定義與筆記圖解
  levels/home/        居家關卡 home-001.json … home-100.json
  campaigns.json      類別、索引貼分頁、關卡順序與解鎖條件
  community/          製作組的示範關卡
  drawn.json          手工做的關卡，產生器不會蓋掉
  effects.json        事件 → 音效對應
  toys.json           畫面上點了會動的小東西
  source/             文字總表（TSV），在這裡改文字
  i18n/<語言>.json     由文字總表匯出，不手改
schemas/              每種資料的 JSON Schema（由 src/data/schemas.ts 的 zod 產生）
```

## 座標與方向

- 格子座標 `(x, y)`，左上為 `(0, 0)`，x 向右、y 向下。
- 方向 `N E S W`；平面圖上方為北（`north: "up"`）。
- 旋轉 `r` 為 0–3，每單位順時針 90°。

## 家具

```json
{
  "id": "bed_double",
  "name": "furniture.bed_double",
  "room": ["bedroom"],
  "cells": ["XXX", "XXX", "XXX", "XXX"],
  "element": "wood",
  "tall": false,
  "edges": {
    "head":  [[0,0,"N"],[1,0,"N"],[2,0,"N"]],
    "front": [[0,0,"N"],[1,0,"N"],[2,0,"N"]],
    "back":  [[0,3,"S"],[1,3,"S"],[2,3,"S"]]
  },
  "useSide": ["E", "W"],
  "tags": ["bed", "large"],
  "sprite": "bed_double",
  "hint": "hint.bed_double"
}
```

| 欄位 | 說明 |
| --- | --- |
| `cells` | r=0 時的佔格遮罩，一字串一列；`X` 佔用、`.` 空格。L 形沙發如 `["XXX", "X.."]`，凹進去的空格可放其他家具 |
| `edges` | 有意義的邊（靠背、床頭、正面、鏡面），每項 `[cx, cy, 方向]`；引擎隨旋轉換算 |
| `element` | 五行；第一版只顯示在屬性卡，不參與判定 |
| `tall` | 高櫃：擋視線、可當靠山 |
| `useSide` | 使用面，動線判定要走得到 |
| `tags` | 規則以 tag 指定對象，新增家具不必改規則 |
| `sprite` | 圖檔名稱，引擎旋轉同一張圖。四個方向要各畫一張時，檔名加 `_r0` 到 `_r3` |
| `layer` | 省略時是 `floor`；`overhead` 掛在上方，可以和地上的家具同格 |
| `mount` | `true` 時背面一定要貼實牆才放得下 |

## 風水規則

```json
{
  "id": "kit-01",
  "room": "kitchen",
  "order": 37,
  "check": { "type": "notAdjacent", "a": { "tag": "fire" }, "b": { "tag": "water" } },
  "example": {
    "cols": 5, "rows": 4,
    "bad":  { "items": [["stove", 0, 0, 0], ["sink", 2, 0, 0]] },
    "good": { "items": [["stove", 0, 0, 0], ["prep", 2, 0, 0], ["sink", 3, 0, 0]] }
  }
}
```

- `check.type` 對應一個判定元件，其餘欄位是參數。
- `example` 是筆記圖解的一凶一吉小盤面，每件家具寫成 `[id, x, y, r]`。
- 文案不在這個檔案，在 `data/source/rules.tsv`，key 是 `rule.<id>.<欄位>`，例如 `rule.kit-01.where`。
- 老師提點列、學徒筆記、桌面小抄、送審結果都讀同一筆規則資料。

## 關卡

```json
{
  "id": "home-002",
  "version": 1,
  "title": "level.home-002.title",
  "drawingNo": "A-02",
  "floor": "1F",
  "grid": { "cols": 13, "rows": 9 },
  "north": "up",
  "rooms": [
    { "id": "living",  "label": "room.living",  "cells": [[0,0,6,9]] },
    { "id": "bedroom", "label": "room.bedroom", "cells": [[6,0,7,6]] }
  ],
  "blocked": [[6,6,7,3]],
  "entry":   { "x": 3, "y": 8, "side": "S", "len": 2 },
  "doors":   [ { "id": "d1", "x": 6, "y": 3, "side": "W", "swing": "in", "movable": true } ],
  "windows": [ { "id": "w1", "x": 9, "y": 0, "side": "N", "len": 2, "movable": true } ],
  "beams":   [ { "x": 12, "y": 0, "w": 1, "h": 6 } ],
  "wealthSpot": "auto",
  "fixed": [ { "furniture": "stove", "x": 1, "y": 0, "r": 0 } ],
  "tray":  [ { "furniture": "bed_double", "start": { "x": 9, "y": 1, "r": 0 } },
             { "furniture": "wardrobe" },
             { "furniture": "plant", "optional": true },
             { "furniture": "shoe_tall", "choice": "ent-04" }, { "furniture": "shoe_cabinet", "choice": "ent-04" } ],
  "rules": ["bed-05", "kit-01", "kit-10", "bed-01", "liv-01", "plt-01", "bed-02", "bed-08a", "kit-07"],
  "requireAccess": true,
  "solution": { "items": [ { "furniture": "bed_double", "x": 8, "y": 1, "r": 0 } ], "openings": { "d1": [6,2] } }
}
```

| 欄位 | 說明 |
| --- | --- |
| `rooms[].cells`、`blocked` | 格子集合：`[x, y, w, h]` 矩形的聯集，或逐格遮罩字串陣列。L 形、U 形、凹凸、中空天井都可表達；牆依邊界自動產生。斜牆、弧牆只能當裝飾，判定仍按格子 |
| `doors`、`windows` | 位於格子邊上；`movable` 決定門窗模式能否移動；大門 `entry` 固定 |
| `fixed` | 不可移動的家具 |
| `tray` | 可移動的家具；有 `start` 的開局就在圖上，沒有的放家具卡；`optional: true` 的不必放入即可過關。重複家具以 `instance` 設定各自 id |
| `tray[].choice` | 同一組名的家具只能放其中一款，放下另一款時原本那款回到家具卡 |
| `rules` | 老師提點列的標籤，依顯示順序，最多 9 條。每條規則就是一個標籤 |
| `brief` | 委託信：`client` 與 `text` 都是字串 key，`text` 用 `\|` 分行。玩家關卡直接存文字 |
| `solution` | 參考解，驗證時必須能過關。`items[].furniture` 指關卡實例 id；`openings` 記錄移動後的位置。舊版陣列格式匯入時轉成 `items`。 |
| `version` | 資料格式版本；升級時由 `src/data/validation.ts` 的 `migrateLevel` 轉換舊關卡（含玩家關卡） |

## campaigns.json

```json
{
  "categories": [
    { "id": "home", "label": "category.home", "levels": ["home-001", "home-002"], "tabSize": 10, "total": 100 },
    { "id": "office", "label": "category.office", "levels": [], "tabSize": 10, "total": 1, "comingSoon": true }
  ],
  "unlock": "sequential"
}
```

## 新增與修改

1. 家具、規則：改 JSON。文案改 `data/source/` 的 TSV，再跑 `npm run text:export`（[09](09-i18n.md)）。
2. 關卡：用關卡編輯器存檔，不手改。
3. `npm run validate`：schema 檢查、所有 id 參照存在、每關參考解可過關、文字 key 都存在於 zh-Hant。建置與 CI 都要跑。
4. 開發時 Vite 熱更新，資料一改畫面即更新。

## 居家 100 關

| 要做的事 | 怎麼做 |
| --- | --- |
| 改某一關的規則、格局、家具 | 改 `scripts/levels/commissions.ts` 那一列，再跑 `npm run levels:generate -- 25-25 seconds=30` |
| 改關名、委託人、委託信 | 改 `data/source/levels.tsv`，再跑 `npm run text:export` |
| 檢查 | `npm run levels:audit`；可分片平行跑，例如 `npm run levels:audit -- 1/4`。加 `deep` 會花更久找「動兩件就過關」的擺法，一關最多約兩分鐘 |
| 一次看十關的開局與參考解 | `npm run levels:sheet -- 21-30`，圖在 `.audit/sheets/` |
| 手工改一關 | 用編輯器的「開發工具」，見 [07](07-level-editor.md)。存入時會把關號記進 `data/drawn.json`，產生器不會再蓋掉它；想交回產生器就把那一行刪掉 |

產生器先把家具隨意放好，用模擬退火排出全部規則都吉、又像真的有人住的家，當作參考解；再從那裡弄壞委託信講的規則和幾條複習規則，當作開局。

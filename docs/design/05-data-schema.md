# 05 資料格式

關卡、風水規則、家具全部是 JSON，程式裡不寫任何一關的內容。新增家具或關卡只改資料；只有新的判定方式才要寫程式（[06-rules-engine.md](06-rules-engine.md)）。所有顯示文字只存字串 key（[09-i18n.md](09-i18n.md)）。

## 檔案配置

```
data/
  furniture/          家具定義
  rules/              風水規則（格局）定義，含學徒筆記文案 key
  levels/home/        居家關卡 home-001.json … home-100.json
  levels/office/      辦公關卡
  campaigns.json      類別、索引貼分頁、關卡順序與解鎖條件
  effects.json        事件 → 特效對應
  i18n/<語言>.json     由文字總表匯出，不手改
schemas/              每種資料的 JSON Schema（由 src/data/schemas 的 zod 產生）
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
    "front": [[0,3,"S"],[1,3,"S"],[2,3,"S"]]
  },
  "useSide": ["E", "W"],
  "tags": ["bed", "rest"],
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
| `sprite` | 一個名稱（引擎旋轉同一張圖），或 `{"r0","r1","r2","r3"}` 四方向各一張；可另加動畫幀 |

## 風水規則

```json
{
  "id": "water_fire",
  "room": "kitchen",
  "bad":  { "name": "rule.water_fire.bad",  "omen": "rule.water_fire.bad_omen" },
  "good": { "name": "rule.water_fire.good", "omen": "rule.water_fire.good_omen" },
  "check": { "type": "notAdjacent", "a": { "tag": "fire" }, "b": { "tag": "water" }, "diagonalOk": true },
  "highlight": "cellsOfA",
  "notebook": {
    "page": "kitchen", "order": 11, "diagram": "notes/water_fire",
    "where": "rule.water_fire.where", "how": "rule.water_fire.how",
    "ok": "rule.water_fire.ok", "master": "rule.water_fire.master"
  }
}
```

- `check.type` 對應一個判定元件，其餘欄位是參數。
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
  "entry":   { "x": 3, "y": 9, "side": "S" },
  "doors":   [ { "id": "d1", "x": 6, "y": 3, "side": "W", "swing": "in", "movable": true } ],
  "windows": [ { "id": "w1", "x": 9, "y": 0, "side": "N", "len": 2, "movable": true } ],
  "beams":   [ { "x": 12, "y": 0, "w": 1, "h": 6 } ],
  "wealthSpot": "auto",
  "fixed": [ { "furniture": "stove", "x": 1, "y": 0, "r": 0 } ],
  "tray":  [ { "furniture": "bed_double", "start": { "x": 9, "y": 1, "r": 0 } },
             { "furniture": "wardrobe" },
             { "furniture": "plant_small", "optional": true } ],
  "rules": ["beam", "water_fire", "stove_entry", "bed_door", "sofa", "wealth", "bed_window", "mirror", "desk_backdoor"],
  "checkpoints": [
    { "id": "bed",   "label": "checkpoint.bed",   "focus": "bed_double", "rules": ["bed_window", "bed_door"] },
    { "id": "stove", "label": "checkpoint.stove", "focus": "stove",      "rules": ["stove_entry", "water_fire"] }
  ],
  "requireAccess": true,
  "coins": 100,
  "solution": { "items": [ { "furniture": "bed_double", "x": 8, "y": 1, "r": 0 } ], "openings": { "d1": [6,2] } }
}
```

| 欄位 | 說明 |
| --- | --- |
| `rooms[].cells`、`blocked` | 格子集合：`[x, y, w, h]` 矩形的聯集，或逐格遮罩字串陣列。L 形、U 形、凹凸、中空天井都可表達；牆依邊界自動產生。斜牆、弧牆只能當裝飾，判定仍按格子 |
| `doors`、`windows` | 位於格子邊上；`movable` 決定門窗模式能否移動；大門 `entry` 固定 |
| `fixed` | 不可移動的家具 |
| `tray` | 可移動的家具；有 `start` 的開局就在圖上，沒有的放家具卡；`optional: true` 的不必放入即可過關。重複家具以 `instance` 設定各自 id |
| `checkpoints` | 老師提點列的標籤：每個卡關點有短標籤、可選的焦點家具 `focus`、包含的規則（依顯示優先順序）。每條 `rules` 至少屬於一個卡關點（見 03） |
| `solution` | 參考解，驗證時必須能過關。`items[].furniture` 指關卡實例 id；`openings` 記錄移動後的位置。舊版陣列格式匯入時轉成 `items`。 |
| `version` | 資料格式版本；升級時由 `src/data/migrations` 轉換舊關卡（含玩家關卡） |

## campaigns.json

```json
{
  "categories": [
    { "id": "home", "label": "category.home", "levels": ["home-001", "home-002"], "tabSize": 10 },
    { "id": "office", "label": "category.office", "levels": [], "comingSoon": true }
  ],
  "unlock": "sequential"
}
```

## 新增與修改

1. 家具、規則文案：改 JSON，或維護試算表後用腳本匯出。
2. 關卡：用關卡編輯器存檔，不手改。
3. `npm run validate`：schema 檢查、所有 id 參照存在、每關參考解可過關、文字 key 都存在於 zh-Hant。建置與 CI 都要跑。
4. 開發時 Vite 熱更新，資料一改畫面即更新。

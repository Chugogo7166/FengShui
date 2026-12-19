# 06 風水規則引擎

規則判定 = 少數程式寫好的判定元件 + 資料裡的參數。大多數新規則只是新的參數組合，不必寫程式。引擎是純 TypeScript（`src/engine/`），不碰畫面。

## 執行流程

1. 每次盤面改變（家具落地、旋轉、門窗移動）後，從關卡資料與目前配置建 `BoardIndex`：每格佔用者、牆與門窗邊、房間歸屬、從大門出發的可走格（BFS）。
2. 對關卡 `rules` 的每一條，以 `check.type` 從判定表取函式，傳入 `BoardIndex` 與參數。
3. 每個函式回傳 `RuleResult`：

```ts
interface RuleResult {
  pass: boolean;          // true = 吉
  culprits: string[];     // 造成凶的家具／門窗 id
  cells: [number, number][]; // 要標紅的格子
}
type CheckFn = (board: BoardIndex, params: unknown) => RuleResult;
```

4. 狀態層把結果依 `checkpoints` 彙整後送到老師提點列（即時）；送審時再加擺放合法性、動線、家具卡檢查，全部通過即過關。

## 判定元件

| 元件 | 用途（對應格局） |
| --- | --- |
| `notAdjacent` | 水火相沖、廚廁同牆 |
| `notUnder` | 橫樑壓頂 |
| `backAgainstWall` | 沙發無靠、床頭無靠、爐灶靠實牆；之後可加「牆後不可是某類家具」參數（床頭靠電視牆或灶牆） |
| `notInSight` | 門沖床、開門見灶、門對門、穿堂煞、鏡子對床或門 |
| `facing` | 背門而坐、坐實朝空 |
| `placeAt` | 財位空虛（盆栽放財位） |
| `notInZone` | 廁所居中、中宮受壓 |
| `keepClear` | 雜物堵窗、鞋櫃擋門 |
| `reachable` | 動線：家具使用面走得到 |
| `allOf`、`anyOf`、`not` | 組合上列元件 |

視線判定沿用原型的投影遮擋（牆與 `tall` 家具會擋）。

## 第二關的 9 條規則

判定以原型為準（細節見 [../game-architecture.md](../game-architecture.md)）。

| 規則 id | 原型名稱 | 元件 |
| --- | --- | --- |
| `beam` | 橫樑壓頂 | `notUnder` |
| `water_fire` | 水火相沖 | `notAdjacent` |
| `stove_entry` | 開門見灶 | `notInSight` |
| `bed_door` | 門沖床 | `notInSight` |
| `sofa` | 沙發無靠 | `backAgainstWall` |
| `wealth` | 財位空虛 | `placeAt` |
| `bed_window` | 床頭無靠 | `backAgainstWall` |
| `mirror` | 鏡子照床 | `notInSight` |
| `desk_backdoor` | 背門而坐 | `facing` |

老師提點列不是一條規則一個標籤，而是「卡關點」：每個標籤（設計圖上的橫樑、水火、灶位、房門、沙發、財位、床頭、鏡子、座向）是關卡資料 `checkpoints` 裡的一組規則，可能包含多條。卡關點的凶吉 = 其規則全部通過才吉；回傳時保留每條規則的 `RuleResult`，讓點標籤時能翻到第一條犯錯的規則。第二關各標籤包含哪些規則，建資料時與企劃一起訂。

## 新增規則

| 情況 | 做法 |
| --- | --- |
| 現有元件能表達（如「書桌不在樑下」） | `data/rules/` 新增一檔，填 `check` 與文案 key、筆記圖解；關卡 `rules` 加 id。不寫程式 |
| 需要新判定方式（如光線、五行相生） | `src/engine/checks/` 新增一個 `CheckFn` 並登記；schema 加參數；補一組凶、一組吉的測試盤面 |

## 測試

- 每個判定元件都有「凶盤面」與「吉盤面」測試（Vitest）。
- 每個官方關卡的 `solution` 都是回歸測試：改引擎後有關卡變無解，建置失敗。
- 原型 `index.html` 的 `evaluate`、視線遮擋、BFS 已可運作，拆成上列元件即可，不必重寫。

# 06 風水規則引擎

規則判定 = 少數程式寫好的判定元件 + 資料裡的參數。大多數新規則只是新的參數組合，不必寫程式。引擎是純 TypeScript（`src/engine/`），不碰畫面。

## 執行流程

1. 每次盤面改變（家具落地、旋轉、門窗移動）後，從關卡資料與目前配置建 `BoardIndex`：每格佔用者、牆與門窗邊、房間歸屬、從大門出發的可走格（BFS）。
2. 對關卡 `rules` 的每一條，`evaluateCheck(board, check)` 依 `check.type` 判定。
3. 每次判定回傳 `RuleResult`：

```ts
interface RuleResult {
  pass: boolean;          // true = 吉
  culprits: string[];     // 造成凶的家具／門窗 id
  cells: [number, number][]; // 要標紅的格子
}
```

4. `tips()` 把每條規則變成一個提點：`good`（吉）、`bad`（凶）、`pending`（這條規則管的家具還沒放）。老師提點列即時顯示。
5. 送審時 `submit()` 再檢查擺放合法、每個房間走得到、家具都能使用、家具卡放完，全部通過才過關。

牆、門窗、開門範圍與財位只在門窗移動時重算（`House`），搬家具時沿用上次結果。

## 判定元件

參數以 `src/data/schemas.ts` 為準。

| 元件 | 凶的情況 | 用到的規則 |
| --- | --- | --- |
| `notAdjacent` | 兩件家具相鄰；可設定斜角、隔牆也算 | kit-01、kit-03a、bed-09b、bth-04、dec-01、din-04、liv-06、plt-02、plt-05 |
| `notUnder` | 在橫樑下，或在指定的懸掛家具下 | bed-05、bed-08b、din-01、kit-04、liv-04、stu-06、dec-03 |
| `backAgainstWall` | 背面沒有貼實牆，貼著門窗也算 | liv-01、bed-02、kit-03a、stu-04、dec-05 |
| `notBacking` | 背面隔牆是指定房間 | bed-03、stu-05 |
| `notInSight` | 從門窗直線看得到，或鏡面照到指定目標 | bed-01、bed-04、ent-05、kit-10、dec-02 等 25 條 |
| `openingsApart` | 兩個門窗相對；`shared` 另外算同一扇門同時屬於兩邊（廚廁共用一扇門） | ent-01、ent-06、bth-02、kit-02、din-03 |
| `faces` | 前方沒有指定的家具 | liv-05 |
| `touching` | 指定的一面沒有靠著目標 | plt-06 |
| `notOppositeEntry` | 朝向和大門相反 | kit-07 |
| `placeAt` | 沒有放在財位 | plt-01、liv-07 |
| `notInZone` | 在中央、正南、玄關或指定房間；中央與正南以房子的範圍算，不受圖紙大小影響 | bth-01、ent-02、kit-08、plt-03、plt-04 |
| `keepClear` | 離指定門窗太近；`beside` 另外算門旁邊靠牆的那一格 | bth-05、bed-08b、plt-02 |
| `frontClear` | 使用面前方被擋住 | bed-09a、bth-06 |
| `notSameWall` | 兩件家具長邊靠同一面牆 | dec-04 |
| `absent` | 放了不該用的款式（擇一換件，見 D38） | ent-03、ent-04、din-05b、kit-09 |
| `reachable` | 走不到使用面 | 目前只用在送審 |
| `allOf`、`anyOf`、`not` | 組合上列元件 | |

`notInSight` 的細節：

- 直線遇到牆或 `tall` 家具就停，開著的門擋不住。
- `wide` 加看斜線，`softBlocker` 指定還有哪些家具擋得住，`sameRoom` 不計穿過房門才看到的窗。

門窗也有合法位置：整段開口的兩側都只能是同一間房（或屋外），不能跨過隔間牆。玩家拖曳、編輯器和關卡產生器都用 `BoardIndex.openingValid`。滑動時牆兩側的房間都不能換，由 `BoardIndex.slides` 判斷。

文字說的是房間、判定看的是家具時，以家具為準：

- kit-08 說廚房不能在屋心或正南，判定看爐灶的位置。格局是畫死的，玩家只能移動爐灶。
- plt-02 說大盆栽不能擋路，判定看它離門幾格、有沒有貼著沙發。走道真的被堵死時，由送審的動線檢查攔下。

## 規則資料

- 居家共 67 條，來自《風水規則總表》，一條一檔放在 `data/rules/`。編號開頭是房間：`ent` 玄關、`liv` 客廳、`bed` 臥室、`kit` 廚房、`din` 餐廳、`bth` 衛浴、`stu` 書房、`plt` 植物、`dec` 擺飾。
- 名稱、提點短字與說明在 `data/source/rules.tsv`。
- `example` 是筆記本圖解用的一凶一吉小盤面。

## 新增規則

| 情況 | 做法 |
| --- | --- |
| 現有元件能表達 | 在 `data/rules/` 新增一檔，填 `check` 與 `example`，在 `rules.tsv` 補文案，再把 id 加進關卡的 `rules`。不寫程式 |
| 需要新的判定方式 | 在 `src/data/schemas.ts` 加一種 `check`，在 `src/engine/checks.ts` 的 `evaluateCheck` 補上判定 |

## 測試

- `scripts/rules.test.ts`：每條規則都要把自己的凶圖判成凶、吉圖判成吉。
- `scripts/validate.test.ts`：每個官方關卡的格局與擺放都要合法，參考解都要能過關。
- `scripts/rule-text.test.ts`：判定要和規則總表的文字一致，專收曾經不一致的例子。
- `npm run levels:audit`：檢查開局有凶、難度、重複與委託信，題目見 [18](18-lens-checklist.md)。

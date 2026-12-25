# 04 程式架構

技術：TypeScript、介面 HTML/CSS、平面圖與特效 PixiJS 8、Vite、Electron、steamworks.js（完整清單見 [../tech-stack.md](../tech-stack.md)）。

**唯一原則**：遊戲狀態與風水判定是純 TypeScript，不 import 任何畫面或平台套件。畫面只讀狀態畫圖，所以引擎能直接用在單元測試與關卡編輯器。

## 四層

| 層 | 內容 | 可以依賴 |
| --- | --- | --- |
| 呈現層 | `screens/`（HTML/CSS 畫面）、`board/`（PixiJS 平面圖）、`effects/`（特效與音效）、`editor/` | 狀態層、引擎 |
| 狀態層 | `state/`：關卡狀態（家具與門窗位置、家具卡、上一步／下一步、小抄）、玩家動作、遊戲進度、設定 | 引擎、資料層 |
| 核心引擎 | `engine/`：BoardIndex、擺放判定、判定元件、過關判定、關卡編輯 | 只依賴資料型別 |
| 資料與平台 | `data/`（載入、schema 驗證、版本轉換）、`platform/`（存檔、Steam、檔案） | — |

資料流：玩家操作 → 狀態層呼叫引擎重新判定 → 狀態改變 → 呈現層重畫。資料與平台只在載入與存檔時接觸。

## 載入與換畫面

所有資料、圖片與字型都隨遊戲打包，不連圖檔伺服器。

- 啟動：`screens/splash.ts` 顯示遊戲名稱與進度條，`screens/preload.ts` 預載全部圖片、字型與家具圖集，最多等 8 秒。寫在 CSS 裡的圖片會自動預載；在程式裡指定的圖片要加進 `main.ts` 的 `start()`。
- 換畫面：`Router.go()` 先保留舊畫面，等新畫面的圖片（關卡還包括盤面）備妥才替換；超過 0.3 秒顯示載入圖示，最多等 5 秒。
- 資料錯誤：不合格的家具、規則、關卡會略過並記在 console，`npm run validate` 仍會擋下。存檔中單一關卡或欄位損壞時，只捨棄那一項。讀不懂的草稿和作品不顯示，但存檔時原樣留著。Steam 雲端的進度要讀得懂又比較新，才會取代本機。

## `src/` 結構

```
src/
  main.ts      啟動、換畫面、開發工具入口
  engine/      board（BoardIndex、擺放）、checks（判定元件與過關）、edit（編輯器改關卡）、facing（貼牆轉向）、example（圖解小盤面）
  state/       session（一關的狀態、動作、上一步／下一步）、progress（進度與設定）、works、records、access
  data/        loader、schemas（zod）、validation（驗證與版本轉換）、plans（現成格局）
  screens/     router、menu（S01–S03、S07–S09）、level/、notebook/、community/
  board/       平面圖、家具精靈、拖曳、扔出桌面
  effects/     marks（畫面特效）、audio（合成音效）
  editor/      關卡編輯器、草稿、發布、關卡碼
  layout/      開發用的「調整版面」編輯器，以及套用版面檔
  cheats/      開發用的金手指
  i18n/        t(key, params)、字型對應
  platform/    介面、網頁版實作、steam/
desktop/       Electron 主程式與 Steam 呼叫
data/          遊戲資料 JSON（見 05-data-schema.md）
assets/raw/    美術原圖；assets/build/ 由資源管線產生（見 10-rendering-and-art.md）
```

## 事件與特效

- 狀態層（`Session`）在每個動作後發出事件：`pickedUp`、`placed`、`rotated`、`putAside`、`returnedToTray`、`openingMoved`、`ruleChanged`（含規則 id 與新凶吉）、`submitted`、`levelCleared`、`changed`。
- `data/effects.json` 的 `events` 決定每個事件播哪個音效；`rules` 列出變吉時要另外慶祝的規則（目前只有財位，會掉鈔票）。
- 換音效只改 `effects.json`；新的音效寫在 `src/effects/audio.ts`，新的畫面特效寫在 `src/effects/marks.ts`，都不改引擎。

## 平台層

`platform/` 定義介面（存檔讀寫、成就、工作坊、overlay、語言偵測），有桌面版與網頁版兩套實作，都在 `platform/index.ts`；其他層一律透過介面呼叫。不是桌面版時（開發、網頁試玩）自動用網頁版。

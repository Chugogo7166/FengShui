# 04 程式架構

技術：TypeScript、介面 HTML/CSS、平面圖與特效 PixiJS 8、Vite、Electron、steamworks.js（完整清單見 [../tech-stack.md](../tech-stack.md)）。

**唯一原則**：遊戲狀態與風水判定是純 TypeScript，不 import 任何畫面或平台套件。畫面只讀狀態畫圖，所以引擎能直接用在單元測試與關卡編輯器。

## 四層

| 層 | 內容 | 可以依賴 |
| --- | --- | --- |
| 呈現層 | `screens/`（HTML/CSS 畫面）、`board/`（PixiJS 平面圖）、`effects/`（PixiJS 特效層）、`editor/` | 狀態層、引擎的型別 |
| 狀態層 | `state/`：關卡狀態（家具與門窗位置、家具卡、上一步／下一步、小抄）、玩家動作、遊戲進度、設定 | 引擎、資料層 |
| 核心引擎 | `engine/`：BoardIndex、擺放判定、判定元件 `checks/`、過關判定 | 只依賴資料型別 |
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
  engine/      BoardIndex、placement、checks/（每個判定元件一檔）、pass 判定
  state/       levelState、actions、history（上一步／下一步）、progress、settings、events
  data/        loader、schemas（zod）、migrations
  screens/     title/ category/ levelList/ level/ notebook/ pause/ howto/ settings/ credits/
               community/ browse/ ugcDetail/ workshop/ editor/ dialogs/
  board/       平面圖、家具精靈、拖曳、標紅格、門窗模式
  effects/     特效層（訂閱 state 事件）
  editor/      關卡編輯器工具
  i18n/        t(key, params)、語言切換、字型對應
  platform/    介面 + steam/ 與 local/ 兩套實作
data/          遊戲資料 JSON（見 05-data-schema.md）
assets/raw/    美術原圖；assets/build/ 由資源管線產生（見 10-rendering-and-art.md）
```

## 事件與特效

- 狀態層在每個動作後發出事件：`pickedUp`、`placed`、`rotated`、`returnedToTray`、`ruleChanged`（含規則 id 與新凶吉）、`submitted`、`levelCleared`。
- 特效層訂閱事件，依 `data/effects.json` 決定播哪個粒子與音效（例如「財位規則變吉 → 掉鈔票＋音效」）。
- 新增特效只改 `effects.json` 與素材，不改引擎。
- 粒子用 PixiJS `ParticleContainer` 加自寫發射器；不要安裝 `@pixi/particle-emitter`（只支援到 PixiJS 7）。

## 平台層

`platform/` 定義介面（存檔讀寫、成就、工作坊、overlay、語言偵測），提供 `steam/` 與 `local/` 兩套實作；其他層一律透過介面呼叫。沒有 Steam 時（開發、網頁試玩）自動用 `local/`。

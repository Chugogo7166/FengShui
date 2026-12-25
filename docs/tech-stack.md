# 正式版技術清單

正式版用網頁技術開發，再用 Electron 打包上架 Steam。介面用 HTML/CSS，平面圖用 PixiJS 畫在 canvas 上。

| 用途 | 技術 |
|---|---|
| 程式語言 | TypeScript |
| 介面（清單、手帳、對話框、桌面上的紙張） | HTML + CSS，不用框架 |
| 平面圖與家具 | PixiJS 8（`src/board/`） |
| 動畫與特效 | CSS 動畫與 Web Animations API（`src/effects/marks.ts`） |
| 音樂與音效 | Web Audio 即時合成，沒有音檔（`src/effects/audio.ts`） |
| 圖集與壓縮 | `scripts/assets.mjs`，用 sharp 打包成 PixiJS `Spritesheet` |
| 資料驗證 | zod（`src/data/schemas.ts`） |
| 繁轉簡 | opencc-js |
| 開發與建置 | npm + Vite |
| 測試 | Vitest 測邏輯，playwright-core 測畫面 |
| 打包成執行檔 | Electron + electron-builder |
| Steam 串接 | steamworks.js；遊玩次數用 Koffi 呼叫 Steam SDK |
| 存檔 | JSON；網頁存 localStorage，桌面版由 Electron 寫檔 |

- 遊戲狀態（家具位置、規則判定、過關條件）用純 TypeScript 管理，不依賴繪圖套件，見 [design/04-architecture.md](design/04-architecture.md)。
- 畫面固定以 1920×1080 設計，外層容器用 CSS `transform: scale()` 等比縮放，見 [design/10-rendering-and-art.md](design/10-rendering-and-art.md)。

# 正式版技術清單（HTML/CSS + PixiJS）

> 正式版用網頁技術開發，再用 Electron 打包上架 Steam。介面用 HTML/CSS，房間場景和特效用 PixiJS 畫在 canvas 上。

## 技術

| 用途 | 技術 |
|---|---|
| 程式語言 | TypeScript |
| 介面（清單、手帳、對話框、屋外暫存區） | HTML + CSS（Flexbox / Grid） |
| 場景、家具、角色、特效 | PixiJS 8 |
| 精靈圖 | TexturePacker 或 Aseprite 匯出 → PixiJS `Spritesheet` / `AnimatedSprite` |
| 粒子 | PixiJS `ParticleContainer`，搭配自寫的小發射器 |
| 補間動畫 | 介面用 CSS transition，場景用 GSAP |
| 音效 | Howler.js |
| 開發與建置 | npm + Vite |
| 測試 | Vitest 測邏輯，Playwright 測畫面 |
| 打包成執行檔 | Electron + electron-builder |
| Steam 串接（成就、雲端存檔） | steamworks.js |
| 存檔 | 遊戲狀態存成 JSON，透過 Electron 寫入檔案 |

## 架構原則

遊戲狀態（家具位置、規則判定、過關條件）用純 TypeScript 管理，不依賴任何繪圖套件。HTML 和 PixiJS 都只是依照狀態把畫面畫出來。

## 注意

- `@pixi/particle-emitter` 只支援到 PixiJS 7，不要安裝。
- 畫面固定以 1920x1080 設計，外層容器用 CSS `transform: scale()` 等比縮放。

# 開發與驗收

使用 Node.js 24，執行 `npm ci` 安裝依賴。遊戲資料以 JSON 儲存在 `data/`，用 `npm run validate` 檢查格式、引用、每關參考解及多語系文字。

## 日常工作

| 工作 | 指令或做法 |
| --- | --- |
| 開發 | `npm run dev`。啟動後終端機會列出遊玩模式與介面編輯模式網址；Vite 更新畫面與資料時會重載。 |
| 引擎測試 | `npm test`。包含全部規則的凶吉圖、旋轉遮罩、碰撞、門窗、復原、存檔、社群發布及全部官方參考解。 |
| 語系 | 編輯 `data/source/` 的 TSV；`npm run text:export` 匯出，簡中以 OpenCC 補齊。見 [09](design/09-i18n.md)。 |
| 資產 | 美術原檔放入 `assets/raw/`；`npm run assets:build` 產生圖集、背景與檢查報告（統一成 1 倍）。開發時可並行執行 `npm run assets:watch`。 |
| 字型 | `python -m pip install fonttools brotli`，再執行 `npm run text:export` 與 `npm run fonts:subset`。正式名稱以 OFL 來源為準，衍生子集名稱為 Apprentice Hand Subset。 |
| 資料維護 | `npm run schemas:export` 產生 JSON Schema，`npm run catalog:export` 匯出試算表可開啟的 TSV。 |
| 居家量產 | 第 1、2 關手作，其餘由 `npm run levels:generate` 依 `scripts/levels/commissions.ts` 產生，再用 `npm run levels:audit` 檢查。見 [05](design/05-data-schema.md) 的「居家 100 關」。 |
| 編輯器 | 「社群創作 → 製作關卡」可畫格局、設定門窗與家具、勾規則，並在同一遊戲畫面試玩。送審成功才留下參考解。官方關卡用第 5 步的「開發工具」載入和存入，見 [07](design/07-level-editor.md)。 |

## 瀏覽器測試

開著 `npm run dev` 時執行 `npm run test:browser`。Windows 預設用常見安裝路徑的 Chrome，或以 `FENGSHUI_CHROME` 指向 Chrome / Chromium。其他平台也可先安裝 Playwright Chromium。可用 `FENGSHUI_TEST_URL` 指定伺服器。腳本驗證 1920×1080、2560×1440、3840×2160、1280×800 的遊戲流程及畫布實際像素，截圖存於 `dist/smoke/`。

`npm run test:play` 以滑鼠實際操作家具、屬性卡、便條與門窗，驗證拖到屋外、扔出畫面與收回，以及貼牆時自動轉向。

`npm run test:devtools` 驗證開發工具：從「調整版面」返回遊戲的對應畫面，以及金手指的解鎖與開局投影片。

`npm run test:timing` 用假的 Steam 測慢回覆、拖到一半開選單、還沒完成就離開等時序問題。

`npm run test:editor` 從空白畫一個家、試玩過關、產生關卡碼，再由另一位玩家貼上、過關並領 100 銅錢。

`npm run test:layout` 驗證「調整版面」編輯器。它會暫時改寫 `src/layout/layout.json`，不要和其他瀏覽器測試或正在存檔的人同時執行。

## Steam 驗收

1. 從 Steam 啟動桌面套件，或在開發版設定 `FENGSHUI_STEAM_APP_ID`，用實際遊戲 App ID 登入 Steam 測試帳號。
2. 在 Steamworks 後台啟用 Workshop 和 Steam Cloud，設定成就 `FIRST_COMMISSION`。雲端檔名為 `progress.json`，存檔由平台層同步進度，設定和草稿留在本機。
3. 用測試作品驗證發布、更新、下架、訂閱下載、遊玩次數、overlay 和不同機器的雲端同步。按「在 Steam 查看」應開啟該作品頁。測試時記錄 Steam 客戶端版本、是否為 Steam Deck、畫面或操作異常。
4. 用 5 位未看過設計的試玩者走完第一、二關，記錄停滯位置、提示點擊與送審次數。

平台版本使用 [steamworks.js](https://github.com/ceifa/steamworks.js) 提供的 SDK；遊玩次數呼叫 [Steam UGC 的 playtime API](https://partner.steamgames.com/doc/api/ISteamUGC#StartPlaytimeTracking)。網頁版沒有工作坊，改用關卡碼交換作品，見 [14](design/14-community-layout.md)。

# 15 Figma 交付與遊戲版面

## 大改版交付

1. 以 S01–S14 畫面編號命名 Figma 畫框，使用 1920×1080 邏輯尺寸。交付連到畫框的網址，並附上預覽調整後的遊戲截圖，方便核對已進 Git 的修改。
2. 給要獨立調整的物件穩定 ID，例如 `S01.commissionBook`、`S04.submit` 或 `result.restart`。同一元件在不同畫框沿用 ID。將標題、文案與按鈕拆成文字層，在交付註記列出字串 key、顯示條件及點擊行為。
3. 正式素材以 2× 原圖交付。背景、紙面、按鈕框及打算獨立移動的插畫各自匯出。按鈕和標題使用無字底圖，裝飾印章可保留畫中文字。合成稿留在參考畫框。
4. 每個會改變版面或操作的狀態提供代表畫框。會變動的數字與多語系文字在遊戲以真實內容驗收。清單、筆記內頁與編輯器欄位以整區調整，區內依既有 CSS 和資料排列。
5. 用「調整版面」套用既有元件的改動。新增有功能的元件由開發先把遊戲動作及 ID 接好。交付時核對 Git 差異，再用試玩和下列情境驗收。

## 日常小改

1. 執行 `npm run dev`，開啟首頁右上的「調整版面」。也可以直接開 `http://127.0.0.1:5173/?layout`。
2. 選預覽情境、比例和元件。編輯模式可從畫面點選並拖曳，或在右欄選整組元件後調 X、Y。數字是相對於程式原先位置的邏輯像素位移。寬高留空時使用既有尺寸。
3. 用「換圖」或「新增裝飾圖」選 PNG、WebP、JPEG。裝飾圖可從元件清單選取，調尺寸、層次、位置，或刪除。可用「清除這個元件的覆寫」回到預設樣式。背景已合成的插圖需使用拆開後的素材才能獨立換圖與移動。
4. 切到「試玩」，檢查按鈕、彈窗、文字換行和點擊範圍。預覽情境能直接進入門窗模式、送審未過、通過雙狀態、長英文大字級及 S01–S14 的代表畫面。預覽使用暫存資料。
5. 按「儲存至專案」。面板寫入 `src/layout/layout.json`，新引用圖片寫到 `public/layout-art/`。同事更新 Git 後即可看到修改。換圖或刪除圖層後，可在 Git 檢查並整理已無引用的素材。

## 委託完成交付範例

- [有下一關](https://www.figma.com/design/UHFlbMqOYrZFrcxbQ85vzF?node-id=1-2)
- [無下一關](https://www.figma.com/design/UHFlbMqOYrZFrcxbQ85vzF?node-id=1-22)
- [附圖與首次通關獎勵提案](https://www.figma.com/design/UHFlbMqOYrZFrcxbQ85vzF?node-id=1-39)
- [狀態與互動說明](https://www.figma.com/design/UHFlbMqOYrZFrcxbQ85vzF?node-id=1-41)

| 元件 ID | 字串 key 或素材 | 顯示與操作 |
| --- | --- | --- |
| `result.level` | `result.levelCaption`、委託名稱 key | 顯示關卡編號和真實關名 |
| `result.title` | `result.complete` | 送審通過才顯示 |
| `result.summary` | `result.pass` | 顯示全部通過 |
| `result.paper`、`result.catTop`、`result.dog`、`result.catRight`、`result.stamp` | `public/layout-art/complete-*.png` | 獨立圖層，可換圖及微調 |
| `result.mainMenu` | `pause.titleReturn` | 開啟返回主選單確認 |
| `result.restart` | `pause.reset` | 開啟重新開始確認 |
| `result.next` | `result.next` | 有下一關才顯示，按下進入該關 |
| `S04.complete.close` | `ui.close` | 關閉並返回盤面 |

開著開發伺服器時執行 `npm run test:layout`。測試會在工作區短暫寫入版面和換圖，請在沒有其他人同時儲存版面的情況下執行。測試結束會還原自身寫入的內容。截圖位於 `reports/design-review/layout/`。

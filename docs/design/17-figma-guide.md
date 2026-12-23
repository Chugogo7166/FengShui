# 17 Figma 到遊戲：介面開發操作手冊

給不熟悉 Figma 或這個專案的人，逐步照做即可。交付規格與編輯器功能的精簡版見 [15](15-figma-handoff.md)。內容依 2026-12-23 的 `feature/foundation` 整理。

## 什麼時候用 Figma，什麼時候用介面編輯器

新畫面和整頁改版先用 Figma 設計；做進遊戲以後，位置、大小、換圖這類小改都在遊戲的「調整版面」編輯器完成，不必回頭改 Figma。牽涉到新功能時，還需要開發者或 agent 寫程式。

```mermaid
flowchart TD
  q1["是全新畫面，或整頁改版？"] -->|是| a1["Figma 設計，再由開發者或 agent 做進遊戲"]
  q1 -->|不是| q2["要加新按鈕、新功能或新狀態？"]
  q2 -->|是| a2["Figma 畫出狀態，再由開發者或 agent 接功能"]
  q2 -->|不是| q3["只改文字或翻譯？"]
  q3 -->|是| a3["改文字總表 data/source/strings.tsv"]
  q3 -->|不是| q4["改字級、顏色，或圖層清單裡沒有的元件？"]
  q4 -->|是| a4["請開發者或 agent 改程式"]
  q4 -->|不是| q5["改位置、大小、角度、層次或圖片"]
  q5 --> a5["遊戲裡的「調整版面」編輯器"]
  style a5 stroke:#2a78d6,stroke-width:3px
```

| 你想做的事 | 用什麼 | 要寫程式嗎 |
| --- | --- | --- |
| 設計全新畫面、整頁換風格 | Figma，再由開發者或 agent 做進遊戲 | 要 |
| 新增有功能的按鈕、彈窗或狀態 | Figma 畫出每個狀態，開發者或 agent 接功能 | 要 |
| 移動、縮放、旋轉、對齊、改層次或透明度 | 介面編輯器 | 不用 |
| 換掉一張圖、加一張純裝飾圖 | 介面編輯器 | 不用 |
| 改畫面上的文字或翻譯 | 文字總表 `data/source/strings.tsv` | 不用，但要執行 `npm run text:export` |
| 改字級、顏色，或移動編輯器圖層清單裡沒有的東西 | 開發者或 agent 改程式 | 要 |

Figma 稿和遊戲不會自動同步。在編輯器調過的位置不會回寫到 Figma，所以下次大改版前，要先擷取目前的遊戲畫面放進 Figma 當底稿。

## 整體流程

第一次製作走完 1 到 10；之後的小改從第 7 步開始，不經過 Figma。

```mermaid
flowchart TD
  subgraph design["設計／美術（Figma）"]
    s1["1. 建立畫框與各種狀態"] --> s2["2. 分層、命名、寫註記"] --> s3["3. 匯出 PNG、交付連結"]
  end
  subgraph dev["開發者或 agent（專案）"]
    s4["4. 讀設計稿<br>agent 可透過 Figma MCP 讀"] --> s5["5. 接功能、文字和元件 ID"]
  end
  subgraph editor["調整的人（編輯器）"]
    s6["6. 疊上設計稿"] --> s7["7. 調位置、尺寸、換圖"] --> s8["8. 切換至試玩"] --> s9["9. 儲存至專案"] --> s10["10. 提交 Git、開 PR"]
  end
  s3 --> s4
  s5 --> s6
  s10 --> again{"之後還要改？"}
  again -->|位置、大小、換圖等小改| s7
  again -->|整頁改版或新功能| s1
  style s7 stroke:#2a78d6,stroke-width:3px
```

三欄可以是同一個人。每一步的細節在後面的章節：1–3 看「在 Figma 要設定的東西」，4–10 看「把設計套用到遊戲」。

## 第一次使用前的準備

只畫 Figma 的人做第 1、2 項就夠了；要把設計放進遊戲的人，全部都要做。

1. **Figma 帳號與檔案權限**：請檔案擁有者按右上角的 Share，把你加為可編輯。
2. **安裝字型**：中文用專案內的 `assets/fonts/ChenYuluoyan.ttf`（辰宇落雁體），英文用 Patrick Hand。在電腦上安裝後重開 Figma 桌面版，就能選到中文字型。
3. **安裝 Node.js 24**，並取得專案，切到開發分支：

```bash
git clone https://github.com/Chugogo7166/FengShui.git
cd FengShui
git switch feature/foundation
git pull
npm ci
```

4. **啟動遊戲**：在專案資料夾執行 `npm run dev`。終端機會列出兩個網址，使用期間不要關掉終端機。
   - 遊玩模式：`http://127.0.0.1:5173/`
   - 介面編輯模式：`http://127.0.0.1:5173/?layout`

之後每次開工只要執行 `git pull` 和 `npm run dev`。別人更新過套件時，再執行一次 `npm ci`。

編輯器只存在於開發版。打包給玩家的遊戲沒有這個按鈕。

## 在 Figma 要設定的東西

交付的標準是：1920×1080 畫框、每個元件有固定名稱、文字和圖片分開、每個狀態各一張。照下面七步做。

### 1. 建立畫框

1. 開啟設計檔，按 `F`，在畫布上拉出一個畫框（Frame，也就是一張畫面）。
2. 在右側欄把 W 設為 `1920`、H 設為 `1080`。
3. 雙擊左側圖層清單的畫框名稱，改成「畫面編號＋畫面名＋狀態」，例如 `S04 委託完成－有下一關`。畫面編號見下方對照表。

遊戲固定以 1920×1080 計算位置，2K 和 4K 螢幕會自動放大，所以不要另做其他尺寸。

### 2. 分層並命名

1. 會單獨移動、換圖或點擊的東西，各自做成一個圖層或群組。
2. 遊戲裡已有的元件，圖層名直接用它的元件 ID，例如 `S04.submit`。
3. 新元件用「畫面編號.英文名稱」，例如 `S03.filter`。只用英文、數字、點、底線和連字號，不要用斜線或空格。
4. 同一個元件出現在不同畫框時，沿用同一個 ID。

元件 ID 是 Figma 和遊戲之間的對照名稱。名稱一致，開發者、agent 和編輯器才找得到同一個東西。

| 畫面 | 遊戲現有的元件 ID |
| --- | --- |
| S01 主選單 | `S01.background`、`S01.title`、`S01.commissionBook`、`S01.start`、`S01.community`、`S01.settings`、`S01.credits`、`S01.quit` |
| S02 選擇委託 | `S02.background`、`S02.back`、`S02.title`、`S02.home`、`S02.office`、`S02.site` |
| S03 關卡列表 | `S03.back`、`S03.heading`、`S03.book`、`S03.tabs` |
| S04 關卡 | `S04.tips`、`S04.tools`、`S04.properties`、`S04.notebook`、`S04.submit`、`S04.tray` |
| S04 送審未過 | `S04.review.heading`、`S04.review.close`、`S04.review.content`、`S04.review.checks`、`S04.review.edit` |
| S04 委託完成 | `S04.complete.heading`、`S04.complete.close`、`S04.complete.content`、`result.paper`、`result.catTop`、`result.dog`、`result.catRight`、`result.level`、`result.title`、`result.stamp`、`result.summary`、`result.coins`、`result.actions`、`result.mainMenu`、`result.restart`、`result.next` |
| S05 學徒筆記 | `S05.heading`、`S05.close`、`S05.content`、`S05.pages`、`S05.tabs`、`S05.pin` |
| S06 遊戲選單 | `S06.heading`、`S06.close`、`S06.content`、`S06.resume`、`S06.howto`、`S06.settings`、`S06.restart`、`S06.mainMenu`、`S06.quit` |
| S07 說明、S08 設定、S09 製作誌 | 各有 `.heading`、`.close`、`.content` |
| S10 社群、S11 探索 | 各有 `.header`、`.content`、`.commands1`、`.commands2` |
| S12 作品詳情、S13 工坊 | 各有 `.header`、`.content` |
| S14 關卡編輯器 | `S14.header`、`S14.commands`、`S14.workspace`、`S14.tools`、`S14.preview` |

關卡中央的平面圖不在清單裡，它由程式繪製，不能在編輯器移動。清單、筆記內頁這類內容只能整區調整。

### 3. 把文字和圖片分開

1. 標題、按鈕和說明一律用文字圖層（按 `T`），不要畫進圖片。印章這類裝飾字可以留在圖裡。
2. 按鈕底圖、紙面和背景都要是沒有字的版本。
3. 字級至少 24 px，線條至少 2 px。
4. 英文常比中文長一倍以上，按鈕和標題要留空間。

### 4. 畫出每一種狀態

版面或操作會改變的情況各做一張畫框，例如有下一關、沒有下一關、送審未通過、按鈕不能按。只有數字或關名不同時不必多畫。

### 5. 寫交付註記

每個元件要寫清楚四件事：**元件 ID、文字 key、什麼時候顯示、按下去會怎樣**。例如：

> `result.next`｜文字 `result.next`｜有下一關才顯示｜按下進入下一關

付費方案的 Full 席次可以按 `Shift+T`，點選圖層後輸入[註解](https://help.figma.com/hc/en-us/articles/20774752502935-Add-measurements-and-annotate-designs)。免費方案就在畫框旁邊放一個文字框，寫同樣的內容。

### 6. 設定匯出

1. 選取要匯出的圖層，在右側欄最下方的 **Export** 按 **+**。
2. 倍率選 `1x`，格式選 `PNG`，Suffix 留空。
3. 確認背景是透明的，而且沒有選到文字圖層。
4. 按 **Export**。要一次匯出整頁設定好的圖，按 `Ctrl+Shift+E`（Mac 是 `Cmd+Shift+E`）。
5. 另外把整張 1920×1080 畫框也匯出一張 PNG，之後對稿會用到。

圖層名稱含斜線時，Figma 會[把匯出的檔案分進資料夾](https://help.figma.com/hc/en-us/articles/360040028114)，所以命名時不要用斜線。

### 7. 交付連結

1. 在畫框上按右鍵，選 **Copy link to selection**。連結裡要有 `node-id=`，才會指到那張畫框。
2. 把連結、匯出的 PNG 和整張畫框的 PNG 一起交給開發者或 agent。
3. 付費方案可以切到 Dev Mode（`Shift+D`），再按 **Mark as ready for dev**，表示這張已定稿。

專案裡的[委託完成畫框](https://www.figma.com/design/UHFlbMqOYrZFrcxbQ85vzF?node-id=1-2)和[狀態與互動說明](https://www.figma.com/design/UHFlbMqOYrZFrcxbQ85vzF?node-id=1-41)可以當範本。

## 素材規範與放置位置

圖片照遊戲裡顯示的大小輸出（1 倍），透明背景 PNG、不含文字。放的位置取決於這張圖現在由誰管理。

| 素材 | 尺寸 | 怎麼放進遊戲 |
| --- | --- | --- |
| 編輯器可直接換的圖：`S01.background`、`S01.commissionBook`、`S02.background`、`S04.tips`、`S04.properties`、`S04.notebook`、`S04.submit`、委託完成的紙面、貓狗、印章和按鈕 | 與元件目前的寬高相同 | 編輯器按「換圖」，檔名不限 |
| 沒有元件 ID 的介面圖：關卡桌面、關卡列表底圖、筆記本內頁、暫停夾板、圖示、索引貼 | 與現有檔案相同 | 用相同檔名和格式覆蓋 `assets/ui/` 裡的檔案 |
| 家具 | 每格 68×68 px，例如 3×4 格的床是 204×272 | 放進 `assets/raw/`，檔名與家具 ID 相同，例如 `bed_double.png` |
| 全新的介面圖 | 遊戲裡的顯示大小 | 交給開發者或 agent 放進 `assets/ui/` 並接到畫面 |

- 放進資料夾的檔名用英文小寫、數字和底線或連字號，照同資料夾現有的寫法。
- 編輯器接受 8 MB 以下的 PNG、WebP、JPEG。換圖後會拉伸填滿元件，所以長寬比要和元件一致。
- 家具可以交 2 倍圖，建置時會自動縮成 1 倍。執行 `npm run dev` 時，放進 `assets/raw/` 的 PNG 會自動處理；終端機會列出尺寸不符或沒有透明背景的檔案。

### 目前要留意的兩個地方

- **倍率**：`docs/design/15-figma-handoff.md` 仍寫著交付 2 倍圖，但較新的 `docs/design/10-rendering-and-art.md` 已改為 1 倍。本手冊採用 1 倍。
- **關卡桌面**：文件要求把 2600×1440 的 `bg_desk.png` 放進 `assets/raw/`，但 12 月 23 日的版本已不再讀取它。現在畫面用的是 `assets/ui/desk.webp`（1920×1080）。要用 2600×1440 的桌面，需先請開發者接回來。

## 把設計套用到遊戲

新畫面先由開發者或 agent 接好功能和元件 ID，接著任何人都能在編輯器對位、換圖和存檔。如果元件本來就在遊戲裡，直接從「在編輯器調整」開始。

### 開發者或 agent 先做的事

1. 讀 Figma 畫框，列出新元件、文字 key、顯示條件和按下後的行為。
2. 把文字加進 `data/source/strings.tsv`，執行 `npm run text:export`。用到新的中文字時，還要執行 `npm run fonts:subset`，否則遊戲字型會缺字。
3. 在 `src/screens/` 做出元件並接上功能，素材放到上一節的位置。
4. 用 `layoutItem('S03.filter', 元件)` 給它元件 ID。做完這步，它才會出現在編輯器的圖層清單。
5. 如果是新畫面或新狀態，在 `src/layout/scenarios.ts` 加入預覽情境。

### 在編輯器調整

下圖選取了 `S04.submit`，並把 X 從 1536 改成 1500。右側由上到下是位置與尺寸、換圖按鈕、儲存前檢查。

![介面編輯器：左側是遊戲預覽，選取的送審按鈕有虛線框；右側是圖層屬性、素材與覆寫、儲存前檢查和儲存至專案按鈕](img/figma-guide-editor.jpg)

1. **更新專案**：執行 `git pull`，再執行 `npm run dev`。
2. **打開編輯器**：在遊戲走到要改的畫面，按右上角的「調整版面」。也可以直接開 `http://127.0.0.1:5173/?layout`。
3. **選畫面**：在上方的「預覽情境」選擇，例如「S04 通過・有下一關」。「畫面比例」保持 1920 × 1080。
4. **疊上設計稿**：右側捲到「畫布設定」，展開「設計稿疊圖」，按「選擇設計稿」，選 Figma 匯出的整張畫框。「混合模式」選「差異（重疊處變黑）」時，越黑表示越吻合。
5. **選元件**：在畫面上點它，或在「搜尋圖層」輸入元件 ID。
6. **對位置**：在「圖層屬性」的 X、Y 填入 Figma 的座標，W、H 填入寬高。ΔX、ΔY 是相對原位的移動量，不要填 Figma 座標。
7. **微調**：可直接拖曳；方向鍵每次移動 1 px，加 `Shift` 移動 10 px。多個元件用「對齊與排列」。
8. **換圖**：展開「素材與覆寫」，按「換圖」並選檔案。純裝飾的新圖按「新增裝飾圖」，它沒有點擊功能。
9. **試按**：按「移除設計稿」，再按「切換至試玩」，確認按鈕、彈窗和文字換行正常。按「切換至編輯」可回來繼續改。
10. **檢查並存檔**：展開「儲存前檢查」，核對改了哪些元件，再按「儲存至專案」。看到「已儲存，可以在 Git 檢查變更。」才算完成。

Figma 的 X、Y 是相對於上一層畫框。元件若放在另一個畫框裡面，要把外層畫框的 X、Y 加上去，才是編輯器要填的畫布座標。

改錯時按「上一步」，或選取元件後按「清除這個元件的覆寫」，回到程式的預設樣子。

### 把修改交給其他人

按「儲存至專案」只會寫進你電腦上的專案。要讓其他人看到，還要提交到 Git：

```bash
git switch -c art/s04-complete
git add src/layout/layout.json public/layout-art
git commit -m "Adjust commission complete layout"
git push -u origin art/s04-complete
```

接著在 GitHub 開 Pull Request，目標分支選 `feature/foundation`。`art/s04-complete` 是分支名稱範例，每次換成自己的。如果另外覆蓋了 `assets/ui/` 或 `assets/raw/` 的圖，也要把它們加進 `git add`。

## 需要 MCP 或 agent 嗎

都不是必要的。日常調整只用編輯器；做新畫面時，agent 可以代替開發者寫程式，MCP 則讓 agent 直接讀到 Figma 的尺寸、文字和圖層。

- **agent**：會讀寫專案檔案的 AI，例如 Claude Code。
- **MCP**：agent 連到外部工具的標準接口。Figma 官方提供自己的 MCP 伺服器。
- 專案目前沒有 Figma MCP 設定，也沒有「從 Figma 匯入」按鈕。設計不會自動變成遊戲畫面，中間一定要有人或 agent 實作。

```mermaid
flowchart LR
  figma["Figma 畫框"] -->|MCP 讀取| agent["agent<br>例如 Claude Code"]
  agent --> code["程式、文字、素材<br>功能與預設版面"]
  editor["介面編輯器<br>由人操作"] --> layout["layout.json<br>蓋過預設版面"]
  code --> game["遊戲畫面"]
  layout --> game
```

| 情況 | agent | Figma MCP |
| --- | --- | --- |
| 在編輯器移動、縮放、換圖 | 不用 | 不用 |
| 把新畫面做進遊戲，由開發者手寫 | 不用 | 不用，看 Figma 即可 |
| 把新畫面做進遊戲，由 agent 寫 | 要 | 建議使用，尺寸和文字比看截圖準 |
| 沒有 MCP，仍想請 agent 做 | 要 | 改給整張畫框 PNG、切圖和交付註記 |

### 連接 Figma MCP（Claude Code）

1. 在終端機執行 `claude plugin install figma@claude-plugins-official`，再重新啟動 Claude Code。
2. 輸入 `/plugin`，到 **Installed** 分頁選 `figma`，按 Enter 登入。
3. 在瀏覽器按 **Allow access**。
4. 回到 Claude Code 再輸入 `/plugin`，確認 `figma` 顯示已連線。

外掛裝不起來時，改執行 `claude mcp add --transport http figma https://mcp.figma.com/mcp`，開新的工作階段後輸入 `/mcp` 完成登入。步驟以 [Figma 的 Claude 設定說明](https://help.figma.com/hc/en-us/articles/39888612464151-Claude-and-Figma-Set-up-the-MCP-server)為準。

如果用 claude.ai，則從 [Figma 連接器頁面](https://claude.com/connectors/figma)按 **Add to Claude**。

只有檢視席次的人每月約能讀取 20 次；付費的 Dev 或 Full 席次每天 200 次以上。額度可能調整，見 [Figma 的用量說明](https://developers.figma.com/docs/figma-mcp-server/rate-limits-access/)。

### 給 agent 的指令範本

把方括號換成自己的內容：

```text
請先讀 AGENTS.md、docs/design/15-figma-handoff.md 和 docs/design/10-rendering-and-art.md。
用 Figma MCP 讀這張畫框：[貼上含 node-id 的連結]
把它做進 [S03 關卡列表]，從最新的 feature/foundation 開新分支。

要求：
- 圖層名稱就是元件 ID，用 layoutItem 註冊，讓「調整版面」能選到。
- 沿用已有的元件和 ID；src/layout/layout.json 裡已有的調整不要覆蓋。
- 文字走 data/source/strings.tsv 的 key，不要寫死，也不要用含字的圖片。
- 素材用 1 倍 PNG。不要直接貼上 Figma 產生的 React 或 Tailwind 程式碼。
- 新狀態要加進編輯器的預覽情境。
- 完成後執行 npm run build 和 npm test，附上 1920×1080 截圖，再開 PR 到 feature/foundation。

顯示條件與行為：
[貼上交付註記]
```

agent 做完後，由人打開編輯器疊上設計稿檢查。agent 也能直接改 `layout.json`，但不要和開著編輯器的人同時改同一份檔案。

## 驗收清單

- [ ] 每個預覽情境都和對應的 Figma 畫框比對過
- [ ] 按鈕都能按，彈窗能開也能關
- [ ] 「S04 長英文・大字級」和英文預覽沒有文字超出
- [ ] 「1280 × 800」和「手機 2400 × 1080（20:9）」沒有重要內容被遮住
- [ ] 「儲存前檢查」只列出這次要改的元件
- [ ] `npm run build` 和 `npm test` 都通過
- [ ] Pull Request 附上 Figma 連結和遊戲截圖

## 常見問題

| 狀況 | 處理方式 |
| --- | --- |
| 看不到「調整版面」按鈕 | 確認是用 `npm run dev` 開啟；正式版沒有這個按鈕 |
| 圖層清單找不到元件 | 先確認「預覽情境」選對；仍沒有，就請開發者或 agent 加上元件 ID |
| 點不到或拖不動 | 圖層或它的子元件可能被鎖定，按清單上的鎖頭解鎖；群組要先點一下選取再拖 |
| 換圖後變形 | 選取它，在「尺寸」列按「依圖片原比例調整高度」 |
| 換圖後看到兩張圖重疊 | 舊圖畫在背景或子元件裡，要請開發者拆開 |
| 出現「版面檔已被其他人更新」 | 先記下自己的改動，重新整理頁面，再改一次 |
| 存檔了，同事卻看不到 | 還沒有提交並推送到 Git，或 Pull Request 尚未合併 |
| 改了 Figma，遊戲沒變 | 兩邊不會同步；小改請在編輯器重做，大改請重新交付 |

## 名詞

| 名詞 | 意思 |
| --- | --- |
| 畫框（Frame） | Figma 裡的一張畫面 |
| 元件 ID | 元件在 Figma 和遊戲裡共用的名稱，例如 `S04.submit` |
| 文字 key | 一段文字的代號；遊戲依語言顯示對應文字 |
| 覆寫 | 編輯器存下的調整，會蓋過程式預設的位置、大小或圖片 |
| 分支、Pull Request | 分支是一份獨立的修改；Pull Request 是請大家檢查並合併它 |

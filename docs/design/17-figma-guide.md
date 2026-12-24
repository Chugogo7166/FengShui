# 17 Figma 到遊戲：介面開發操作手冊

給不熟悉 Figma 或這個專案的人，逐步照做即可。交付規格與編輯器功能的精簡版見 [15](15-figma-handoff.md)。內容依 2026-12-24 的版本整理。想直接看一次完整過程，從[實例：S04 委託完成](#實例s04-委託完成從設計圖到遊戲)開始。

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
2. **安裝字型**：中文用專案內的 `assets/fonts/ChenYuluoyan.ttf`（辰宇落雁體），英文和 `+1` 這類數字用 `public/fonts/PatrickHand.ttf`（Patrick Hand）。在電腦上安裝後重開 Figma 桌面版，就能選到中文字型。
3. **安裝 Node.js 24**，並取得專案，切到開發分支。如果找不到本手冊提到的檔案，表示它還沒合併進 `feature/foundation`，請問開發者該切到哪個分支：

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
| S04 委託完成 | `S04.complete.heading`、`S04.complete.close`、`S04.complete.content`、`result.paper`、`result.confetti`、`result.catTop`、`result.dog`、`result.catRight`、`result.level`、`result.title`、`result.stamp`、`result.reward`、`result.charm`、`result.charmGain`、`result.charmHeld`、`result.divider`、`result.coins`、`result.coinsGain`、`result.coinsHeld`、`result.actions`、`result.mainMenu`、`result.restart`、`result.next` |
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

1. 在畫框上按右鍵，選 **Copy/Paste as** → **Copy link to selection**（部分版本叫 **Copy link**）。連結裡要有 `node-id=`，才會指到那張畫框。
2. 把連結、匯出的 PNG 和整張畫框的 PNG 一起交給開發者或 agent。
3. 付費方案可以切到 Dev Mode（`Shift+D`），再按 **Mark as ready for dev**，表示這張已定稿。

舊版的[委託完成畫框](https://www.figma.com/design/UHFlbMqOYrZFrcxbQ85vzF?node-id=1-2)和[狀態與互動說明](https://www.figma.com/design/UHFlbMqOYrZFrcxbQ85vzF?node-id=1-41)可以參考交付格式；新版設計見下一節。

## 實例：S04 委託完成，從設計圖到遊戲

這一節用「有下一關」和「無下一關」兩個畫面，示範從一張設計圖做到遊戲裡。其他畫面照同樣八步做。

![原始設計圖：紙張四周有貓狗，中間是標題、印章、獎勵和三個按鈕](img/S04-complete.jpg)

### 步驟 1：先決定哪些要拆

拿到設計圖後，把看到的每樣東西分成四類，再動手。

| 類別 | 判斷方式 | 這張圖裡有 | 怎麼處理 |
| --- | --- | --- | --- |
| 專屬圖片 | 只有這個畫面用 | 紙張、三隻寵物、印章、彩紙、吊飾、銅錢、按鈕底圖 | 去背，各存一張 PNG |
| 文字 | 會翻譯或會變 | 標題、關名、獎勵數字、按鈕字 | 圖裡全部擦掉，Figma 用文字圖層重打 |
| 別的畫面 | 其他畫面已經有 | 後方變暗的桌面、筆記本、夾板 | 不拆，見步驟 5 |
| 簡單線條 | 直線或純色 | 關名兩側短線、獎勵中間的直線 | Figma 畫矩形，遊戲用程式畫 |

每次只出現其中一個的東西一定要分開拆。寵物每次隨機出現一隻，所以三隻各一張。跟著寵物走的小東西要留在同一張：橘貓頭上的三條線、花貓上方的葉子。

### 步驟 2：拆圖

圖被文字或動物蓋住的部分需要補畫。這次用 Codex 內建的產圖功能，一次只拆一樣。Codex 是 OpenAI 的 AI 工具，要用 ChatGPT 帳號登入（[安裝說明](https://developers.openai.com/codex)）。沒有 Codex 時，用 Photoshop 等軟體去背、補畫也可以，交出的檔案相同。

1. 從設計圖裁出要拆的那一塊，四周多留一點，存成 `src.png`。
2. 在那個資料夾開啟 Codex，附上 `src.png`，貼上範本並替換方括號：

```text
用內建產圖功能編輯附圖。線條、顏色、姿勢、比例和構圖都要和原圖一樣，不要重新設計。
只保留[棕色小狗：兩隻耳朵、臉、舌頭、脖子和手掌。右側被紙張切齊的直線要保留]。
其他部分都要是真正的透明背景，不能留下紙張、桌面、陰影或白邊。
```

   拆底圖時，把第二行換成「只保留[紙張、資料夾、紅框和虛線]。移除所有文字、印章、圖示、按鈕和動物，補畫被它們蓋住的紙張和邊框」。
3. 產出的圖在 `C:\Users\你的帳號\.codex\generated_images\`。把圖放在深色背景上檢查有沒有殘邊、缺角或走樣，不行就重產。
4. 裁掉四周的透明空白。可用 Photoshop 的「影像 → 修剪 → 透明像素」，或任何能裁切的軟體。尺寸在步驟 3 對位後決定。

### 步驟 3：在 Figma 排版

1. 按 `F` 建立 1920×1080 的畫框，命名 `S04 委託完成－有銅錢`。先做內容最多的狀態，其他狀態再用刪減的。
2. 把原始設計圖拖進畫框，寬高設成 1920×1080，命名 `_ref.design`，不透明度調成 50%，按 `Ctrl+Shift+L` 鎖定。它只用來對位。
3. 把拆好的 PNG 拖進來，按住 `Shift` 縮放到和底下的設計稿重合。X、Y、W、H 都取整數。
4. 用文字圖層（`T`）重打所有文字，中文選辰宇落雁體，`+1` 和 `+100` 選 Patrick Hand。
5. 對好後，把 `_ref.design` 按眼睛隱藏。

**想直接看做好的檔案**：專案附了一個 Figma 外掛，會用遊戲現在的圖和座標建立下面五張畫框和交付註記。

1. 用 Figma 桌面版開啟有編輯權限的設計檔。
2. 選左上角 Figma 圖示 → **Plugins** → **Development** → **Import new plugin from manifest…**，選專案裡的 `tools/figma-complete/manifest.json`。
3. 再從 **Plugins** → **Development** 執行「FengShui S04 委託完成」。
4. 按選檔按鈕，全選 `public/layout-art/` 裡 `complete-` 開頭的 PNG。背景參考可再選一次檔，加入 `docs/design/img/S04-level.jpg`。
5. 按 **建立畫框**。外掛會新增一個分頁，不會改動原有內容；免費方案的分頁數用完時，會畫在目前分頁的右側。

![外掛建立的畫框預覽：有銅錢、無下一關、小狗、花貓、再次通關，右下是交付註記](img/figma-guide-complete-frames.jpg)

### 步驟 4：命名

圖層名用元件 ID，檔名用小寫英文和連字號。底圖也有元件 ID，這個畫面的底圖是 `result.paper`。

| Figma 圖層名（元件 ID） | 專案檔名（`public/layout-art/`） | 顯示大小 |
| --- | --- | --- |
| `result.paper`（底圖） | `complete-paper.png` | 1235×789 |
| `result.confetti` | `complete-confetti.png` | 887×192 |
| `result.catTop` | `complete-cat-top.png` | 613×246 |
| `result.dog` | `complete-dog.png` | 231×286 |
| `result.catRight` | `complete-cat-right.png` | 223×376 |
| `result.stamp` | `complete-stamp.png` | 138×138 |
| `result.charm` | `complete-charm.png` | 113×152 |
| `result.coins` | `complete-coins.png` | 136×148 |
| `result.reward.art` | `complete-label.png` | 255×46 |
| `result.mainMenu.art`、`result.restart.art` | `complete-button.png` | 280×90 |
| `result.next.art` | `complete-button-primary.png` | 280×90 |

命名規則：

- **純文字**直接用元件 ID，例如 `result.title`、`result.level`、`result.charmGain`、`result.charmHeld`。
- **有底圖又有文字的元件**先做成一個畫框，畫框名用元件 ID，例如 `result.next`。裡面的圖叫 `result.next.art`，文字叫 `result.next.text`。`.art` 和 `.text` 只在 Figma 使用，遊戲只認 `result.next`。
- **只供參考、不會放進遊戲的圖層**用 `_ref.` 開頭，例如 `_ref.design`。
- **由程式畫的線**用 `_line.` 開頭；會隨狀態出現的線要有元件 ID，例如 `result.divider`。

`result.` 是這個畫面沿用的舊前綴。新畫面請用「畫面編號.英文名稱」，例如底圖叫 `S03.paper`。

### 步驟 5：處理和其他介面共用的東西

| 情況 | 這張圖的例子 | Figma 裡 | 遊戲裡 |
| --- | --- | --- | --- |
| 整個背景是另一個畫面 | 變暗的 S04 關卡 | 把 `docs/design/img/S04-level.jpg` 拖進來，放到圖層清單最下面，命名 `_ref.S04`，上面蓋 `#521A00`、58% 的矩形 `_ref.shade`，兩層都鎖定、不設匯出 | 程式直接在真正的關卡畫面上加遮罩 |
| 所有彈窗共用的按鈕 | 右上角關閉鈕 | 命名「彈窗 ID.close」，這裡是 `S04.complete.close`，註記寫「共用」，不匯出 | 已經有功能，在編輯器只調位置 |
| 同一張圖用在好幾個地方 | 兩個橘色按鈕；吊飾也用在 S03 的已通關標記 | 選取後按 `Ctrl+Alt+K` 做成 Component，其他地方用複製出來的 Instance，圖層名仍各用自己的元件 ID | 共用一個檔案 |

要改共用的圖，先決定範圍：

- **每個地方都一起改**：用同檔名覆蓋 PNG。例如覆蓋 `complete-charm.png`，S03 的標記也會改變。
- **只改這一個元件**：在編輯器選取它，按「換圖」。編輯器會另存新檔，其他地方不受影響。

不確定一張圖用在哪裡，就在專案搜尋檔名（去掉 `complete-` 和 `.png`），或直接問開發者。

### 步驟 6：畫出不同狀態

先分清楚是「另一個畫面」還是「同一個畫面的變化」。

| 狀況 | 畫框名稱 | 和第一張的差別 | 編輯器的預覽情境 |
| --- | --- | --- | --- |
| 通過，有下一關，有銅錢 | `S04 委託完成－有銅錢` | 第一張，全部元件都在 | S04 通過・有銅錢 |
| 通過，有下一關，沒有銅錢 | `－小狗`、`－花貓` | 刪掉 `result.divider`、`result.coins`、`result.coinsGain`、`result.coinsHeld`；吊飾三個圖層往右 180 px；換寵物 | S04 通過・小狗、S04 通過・花貓；橘貓是「有下一關」 |
| 通過，無下一關 | `－無下一關` | 同上，再刪掉 `result.next`，剩下兩個按鈕置中；寵物用橘貓 | S04 通過・無下一關 |
| 再次通關 | `－再次通關` | 沒有銅錢；`result.reward` 改成「再次通關」，數字改 `+0` | S04 通過・再次通關 |
| 送審沒通過 | `S04 送審未過` | **這是另一個畫面**，另外設計，用 `S04.review.*` 的 ID | S04 送審未通過 |

會隨狀態移動的只有這些圖層：

| 圖層 | 有銅錢時的 X | 沒有銅錢時的 X |
| --- | --- | --- |
| `result.charm` | 545 | 725 |
| `result.charmGain` | 677 | 857 |
| `result.charmHeld` | 662 | 842 |

| 按鈕 | 三個按鈕時的 X | 兩個按鈕時的 X |
| --- | --- | --- |
| `result.mainMenu` | 498 | 659 |
| `result.restart` | 820 | 981 |
| `result.next` | 1142 | 不顯示 |

1. 先把第一張畫框完全做好，再按 `Ctrl+D` 複製。這樣相同元件的 ID 和位置會一致。
2. 改畫框名稱最後的狀態，例如 `S04 委託完成－無下一關`。
3. 只改有差別的圖層。不顯示的圖層直接刪掉，不要隱藏，看圖的人才不會誤會。

只有數字或關名不同時不必多畫。

「這關有沒有銅錢」由關卡資料決定：在 `data/levels/home/` 的關卡 JSON 加上 `"coins": 100` 就會出現，數字是給的數量。目前只有第 5 關有。

### 步驟 7：寫註記

在畫框右邊放一個文字框，名稱叫 `交付註記`。功能相同的元件可以寫在同一行，格式是「元件 ID｜文字 key｜什麼時候顯示｜按下去會怎樣」。沒有的欄位寫「無」。

```text
result.paper（底圖）、result.confetti、result.stamp、result.charm｜無｜一定顯示｜無
result.catTop、result.dog、result.catRight｜無｜每次開啟隨機顯示其中一隻｜無
result.level｜result.levelCaption｜一定顯示，類別、編號和關名由遊戲填入｜無
result.title｜result.complete｜一定顯示｜無
result.reward｜result.rewardFirst／result.rewardAgain｜第一次通關／再次通關｜無
result.charmGain、result.charmHeld｜result.gain、result.held｜一定顯示，數字由遊戲填入｜無
result.divider、result.coins｜無｜關卡資料有 coins 才顯示｜無
result.coinsGain、result.coinsHeld｜result.gain、result.held｜關卡資料有 coins 才顯示｜無
result.mainMenu｜pause.titleReturn｜一定顯示｜開啟返回主選單確認
result.restart｜pause.reset｜一定顯示｜開啟重新開始確認
result.next｜result.next｜有下一關才顯示，沒有時其他按鈕置中｜進入下一關
S04.complete.close｜ui.close｜一定顯示，共用｜關閉並回到盤面
```

文字 key 可在 `data/source/strings.tsv` 用畫面上的中文搜尋，第一欄就是 key。找不到就寫「新文字」加上中文和英文，由開發者或 agent 建立 key。

### 步驟 8：放進專案

Figma 沒有「送到遊戲」的按鈕。先匯出，再依改了什麼選一條路。

**匯出**：選取步驟 4 表格裡的圖層，在右側 **Export** 設 `1x`、`PNG`，按 **Export**。三隻寵物在不同畫框，要各匯出一次；兩個橘色按鈕是同一張，匯出一個就好。Figma 會用圖層名當檔名，所以要依表格改名，例如 `result.dog.png` 改成 `complete-dog.png`。另外把每張畫框整張匯出成 PNG，對稿用。

| 改了什麼 | 操作 |
| --- | --- |
| A. 只換圖，大小和位置不變 | 把改好名的 PNG 覆蓋到 `public/layout-art/`，重新整理遊戲頁面，再[提交到 Git](#把修改交給其他人) |
| B. 位置或大小也變了 | 先做 A，再到編輯器把 X、Y、W、H 改成 Figma 的數字，按「儲存至專案」 |
| C. 有新元件、新狀態或新文字 | 把畫框連結、PNG 和註記交給開發者或 agent，用「給 agent 的指令範本」。做好後再從 B 微調 |

B 的完整操作：

1. 執行 `npm run dev`，開啟 `http://127.0.0.1:5173/?layout`。
2. 「預覽情境」選「S04 通過・有銅錢」。
3. 在「畫布設定」→「設計稿疊圖」按「選擇設計稿」，選**同一個狀態**的整張畫框，也就是「有銅錢」那張。混合模式選「差異（重疊處變黑）」，把「疊圖不透明度」調到 100。後方關卡、持有數字和文字邊緣不會全黑，只看圖片有沒有對準。
4. 在畫面上點元件，或在右側清單點它的 ID。
   - 圖片：X、Y、W、H 都填 Figma 的數字。
   - 文字：只調 X、Y，不填 W、H。關名兩側的短線屬於 `result.level`，會跟著移動；它的範圍比 Figma 的文字寬，直接拖曳對齊，不要填 Figma 的數字。
   - 按鈕：要整排移動就選 `result.actions`，程式會自動排列裡面的按鈕。
5. 換到「無下一關」、「小狗」、「花貓」、「再次通關」檢查，每次改疊同名的畫框。寵物只能在有牠的情境調整。
6. 按「移除設計稿」→「切換至試玩」，每個按鈕按一次。按了「下一關」或關閉後，完成畫面會消失；把「預覽情境」換成別的再換回來，就能試下一個。
7. 按「儲存至專案」，看到「已儲存，可以在 Git 檢查變更。」。沒有改動時這個按鈕不能按。
8. 照[把修改交給其他人](#把修改交給其他人)提交。這個畫面用的指令是 `git add src/layout/layout.json public/layout-art`。

同一個元件 ID 在所有狀態共用同一份調整，存的是「移動了多少」。在「有銅錢」把吊飾右移 10 px，其他狀態也會右移 10 px。所以每個狀態要填它自己的 X（見步驟 6 的表），在沒有銅錢的情境填 545 會讓有銅錢的版面跑掉。

**檔名是全新的圖**放進 `public/layout-art/` 後，要在終端機按 `Ctrl+C` 停止，再執行一次 `npm run dev`，否則圖不會出現。覆蓋舊檔不必重啟。

## 素材規範與放置位置

圖片照遊戲裡顯示的大小輸出（1 倍），透明背景 PNG、不含文字。放的位置取決於這張圖現在由誰管理。

| 素材 | 尺寸 | 怎麼放進遊戲 |
| --- | --- | --- |
| 編輯器可直接換的圖：`S01.background`、`S01.commissionBook`、`S02.background`、`S04.tips`、`S04.properties`、`S04.notebook`、`S04.submit`、委託完成的紙面、彩紙、貓狗、印章、吊飾、銅錢和按鈕 | 與元件目前的寬高相同 | 編輯器按「換圖」，檔名不限 |
| 沒有元件 ID 的介面圖：關卡桌面、關卡列表底圖、筆記本內頁、暫停夾板、圖示、索引貼 | 與現有檔案相同 | 用相同檔名和格式覆蓋 `assets/ui/` 裡的檔案 |
| 家具 | 每格 68×68 px，例如 3×4 格的床是 204×272 | 放進 `assets/raw/`，檔名與家具 ID 相同，例如 `bed_double.png` |
| 全新的介面圖 | 遊戲裡的顯示大小 | 交給開發者或 agent 放進 `assets/ui/` 並接到畫面 |

- 放進資料夾的檔名用英文小寫、數字和底線或連字號，照同資料夾現有的寫法。
- 編輯器接受 8 MB 以下的 PNG、WebP、JPEG。換圖後會拉伸填滿元件，所以長寬比要和元件一致。
- 家具可以交 2 倍圖，建置時會自動縮成 1 倍。執行 `npm run dev` 時，放進 `assets/raw/` 的 PNG 會自動處理；終端機會列出尺寸不符或沒有透明背景的檔案。

### 目前要留意的地方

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
4. **疊上設計稿**：右側捲到「畫布設定」，展開「設計稿疊圖」，按「選擇設計稿」，選 Figma 匯出的整張畫框。「混合模式」選「差異（重疊處變黑）」，再把「疊圖不透明度」調到 100，越黑表示越吻合。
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
- [ ] 「S04 長英文・大字級」、「S04 通過・長英文大字級」和英文預覽沒有文字超出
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
| 放了新的 PNG，畫面卻沒有圖 | 檔名是新的就要停止並重新執行 `npm run dev`；也檢查檔名大小寫 |
| 只看得到一隻寵物 | 這是正常的，每次隨機一隻。在編輯器用「預覽情境」指定小狗或花貓 |
| 差異模式怎麼對都是灰的 | 「疊圖不透明度」要調到 100，並確認疊的畫框和預覽情境是同一個狀態 |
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

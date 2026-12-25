# 《風水學徒》文件索引

> 先讀這一頁，再依任務只讀需要的檔案。每份檔案都能單獨讀懂。
> 原始企劃書（可留言討論）：[風水遊戲 精簡企劃書與待完成清單](https://claude.ai/artifact/RTXBvH3u6xiF5whcMtJw3B)。兩邊不一致時，以本資料夾為準。

## 依任務找文件

| 要做的事 | 先讀 | 視需要再讀 |
| --- | --- | --- |
| 開始任何實作前 | [design/01-overview.md](design/01-overview.md)、[design/11-decisions.md](design/11-decisions.md) | [tech-stack.md](tech-stack.md) |
| 挑下一個任務 | [TODO.md](TODO.md) | 任務列出的參考檔 |
| 建專案骨架、資料夾結構 | [design/04-architecture.md](design/04-architecture.md) | [tech-stack.md](tech-stack.md) |
| 做畫面（S01–S14） | [design/02-screens.md](design/02-screens.md)、對應的 [design/img/](design/img/) 設計圖 | [design/16-ui-decisions.md](design/16-ui-decisions.md)、[design/12-pending-ui.md](design/12-pending-ui.md)（草稿介面）、[design/03-gameplay.md](design/03-gameplay.md)、[design/09-i18n.md](design/09-i18n.md) |
| 做關卡內操作（拖曳、上一步、送審、筆記、小抄） | [design/03-gameplay.md](design/03-gameplay.md)、[design/16-ui-decisions.md](design/16-ui-decisions.md) | [design/13-prototype-interactions.md](design/13-prototype-interactions.md)、[design/02-screens.md](design/02-screens.md) |
| 定義或修改 JSON 資料、schema | [design/05-data-schema.md](design/05-data-schema.md) | [design/06-rules-engine.md](design/06-rules-engine.md) |
| 寫或擴充風水判定 | [design/06-rules-engine.md](design/06-rules-engine.md) | [game-architecture.md](game-architecture.md)（原型的判定，只供參考） |
| 製作或重編居家關卡 | [design/18-lens-checklist.md](design/18-lens-checklist.md)、`scripts/levels/commissions.ts` | [design/06-rules-engine.md](design/06-rules-engine.md)、[design/05-data-schema.md](design/05-data-schema.md) |
| 關卡編輯器 | [design/07-level-editor.md](design/07-level-editor.md) | [design/05-data-schema.md](design/05-data-schema.md) |
| 審核畫面或關卡 | [design/18-lens-checklist.md](design/18-lens-checklist.md) | [design/19-lens-audit.md](design/19-lens-audit.md) |
| Steam 工作坊、社群 | [design/08-community.md](design/08-community.md)、[design/14-community-layout.md](design/14-community-layout.md) | [design/10-rendering-and-art.md](design/10-rendering-and-art.md)（跨平台預留） |
| 文字、字型、多語系 | [design/09-i18n.md](design/09-i18n.md) | [design/feng-shui-glossary.md](design/feng-shui-glossary.md)（英文術語） |
| 解析度、美術資源、資源管線、觸控 | [design/10-rendering-and-art.md](design/10-rendering-and-art.md) | — |
| 交付 Figma 改版、在遊戲調整版面 | [design/15-figma-handoff.md](design/15-figma-handoff.md) | [開發與驗收](development.md) |
| 第一次用 Figma 或「調整版面」，需要逐步教學 | [design/17-figma-guide.md](design/17-figma-guide.md) | [design/15-figma-handoff.md](design/15-figma-handoff.md) |

## 檔案清單

| 檔案 | 內容 |
| --- | --- |
| [design/01-overview.md](design/01-overview.md) | 遊戲一句話、核心循環、內容規模、文件優先順序 |
| [design/02-screens.md](design/02-screens.md) | 每個畫面與彈窗、路由名、關卡畫面元件配置 |
| [design/03-gameplay.md](design/03-gameplay.md) | 關卡五步流程、上一步／下一步、門窗模式、送審、學徒筆記、桌面小抄、存檔 |
| [design/04-architecture.md](design/04-architecture.md) | 四層架構、`src/` 結構、事件與特效層 |
| [design/05-data-schema.md](design/05-data-schema.md) | 家具、規則、關卡、campaigns 的 JSON 格式與修改流程 |
| [design/06-rules-engine.md](design/06-rules-engine.md) | 判定元件、執行流程、新增規則的方法、測試 |
| [design/07-level-editor.md](design/07-level-editor.md) | 編輯器步驟、發布規則、開發順序 |
| [design/08-community.md](design/08-community.md) | Steam 工作坊、遊玩次數、overlay、待補的 API 綁定 |
| [design/09-i18n.md](design/09-i18n.md) | 字串 key、文字總表、字型、版面 |
| [design/10-rendering-and-art.md](design/10-rendering-and-art.md) | 解析度、美術出圖規範、資源匯入流程、跨平台預留 |
| [design/11-decisions.md](design/11-decisions.md) | 已決定事項與待決事項（決策紀錄） |
| [design/img/](design/img/) | 介面設計圖與流程圖（縮小版），清單見 `02` |
| [design/12-pending-ui.md](design/12-pending-ui.md) | 設計圖沒畫的介面草稿：旋轉、門窗移動、送審結果、確認彈窗 |
| [design/13-prototype-interactions.md](design/13-prototype-interactions.md) | 原型的操作手感：拿放家具、旋轉、犯錯標示、門窗拖曳、小抄、講課、快捷鍵 |
| [design/14-community-layout.md](design/14-community-layout.md) | 社群創作的公佈欄與製圖桌版面 |
| [design/15-figma-handoff.md](design/15-figma-handoff.md) | Figma 交付規格、「調整版面」編輯器功能、元件 ID |
| [design/16-ui-decisions.md](design/16-ui-decisions.md) | 設計圖沒寫的介面與操作決定：屋外家具、扔出畫面、屬性卡、便條、通關獎勵 |
| [design/17-figma-guide.md](design/17-figma-guide.md) | Figma 到遊戲的操作手冊：使用時機、Figma 設定、編輯器步驟、MCP 與 agent |
| [design/18-lens-checklist.md](design/18-lens-checklist.md) | 從 Lenses 挑出的檢查題：介面、關卡、社群創作 |
| [design/19-lens-audit.md](design/19-lens-audit.md) | 最近一次用 18 審核的結果 |
| [design/feng-shui-glossary.md](design/feng-shui-glossary.md) | 風水術語的英文譯名與語意 |
| [TODO.md](TODO.md) | 待完成清單，每項附參考檔；做完的依里程碑列在後面 |
| [development.md](development.md) | 開發指令、驗收、Steam 設定 |
| [tech-stack.md](tech-stack.md) | 正式版技術清單 |
| [game-architecture.md](game-architecture.md) | 第二關原型的架構萃取，作為判定邏輯的參考 |

## 規則

- **實作依據**：以介面設計圖為準，文件補足圖上未定義的細節。已確認的機制記在 `design/11-decisions.md`；原型資料只補判定，圖文都有空缺時採當次實作決策。
  - 例：原型有星等評價、上一步 80 步、屋外暫存區；正式版改為只判通過、上一步 40 步、家具扔出畫面只留名牌。
- **文字不一致**：不影響機制的文字差異直接擇一，以設計圖為主；設計圖與已實作內容不符時，以已實作的為主。
- **新決定**寫進 `design/11-decisions.md`，再更新受影響的檔案。
- 文件使用繁體中文；程式識別名稱、檔名、資料 id 使用英文。
- 開發指令、驗收與 Steam 設定見 [開發與驗收](development.md)。

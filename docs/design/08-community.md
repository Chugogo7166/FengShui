# 08 社群功能（Steam 工作坊）

玩家自訂關卡、瀏覽他人關卡、看到自己關卡被玩的次數，都用 Steam 工作坊做，不自建伺服器。手機版延後，先不建立行動版社群後端。沒有 Steam 時改用關卡碼交換，畫面見 [14](14-community-layout.md)。

## 功能對應

| 需求 | 做法 |
| --- | --- |
| 上傳 | 關卡 JSON＋縮圖作為一個工作坊物品上傳；再發布 = 更新同一物品 |
| 瀏覽 | 遊戲內 S10 查詢工作坊物品清單（縮圖、名稱、作者、遊玩次數），可依熱門、最新、遊玩次數排序 |
| 遊玩次數 | 開始玩玩家關卡時呼叫 `StartPlaytimeTracking`，離開時停止；Steam 統計每個物品的 `numPlaytimeSessions`，顯示在佈告欄的卡片上 |
| 評分、收藏、檢舉、留言 | 工作坊內建；委託單的「在 Steam 查看」用 overlay 開該物品頁 |
| 訂閱 | 也可用 overlay 開工作坊頁訂閱，但無法從 overlay 直接開始玩；訂閱後回遊戲內「收藏」進入 |
| 下架 | 物品設為不公開或刪除；本機草稿保留 |

## 行為細節

- 編輯已發布作品後，要按「更新 Steam 作品」才更新公開版。
- 刪除草稿時，詢問是否一併下架公開版。
- 玩家關卡的名稱與說明不翻譯；關卡內的家具、規則名稱依玩家語言顯示。
- 只做「遊玩次數」。「過關次數／通關率」Steam 不提供，需另建後端，暫不做。

## steamworks.js 現況

| 功能 | 狀態 |
| --- | --- |
| 建立、更新、訂閱、取消訂閱物品 | 有（`workshop.createItem`、`updateItem`、`subscribe`…） |
| 分頁查詢、依遊玩次數排序 | 有（`getAllItems`，`UGCQueryType.RankedByLifetimePlaytimeSessions` 等） |
| 物品統計 `numPlaytimeSessions` | 有（查詢結果的 `statistics`） |
| `StartPlaytimeTracking` / `StopPlaytimeTracking` | 本專案以 Koffi 補 Steam SDK C 介面，正式 App 仍需實機測 |
| 上傳時指定語言 | 沒有 |
| overlay 開網頁 | 有（`overlay.activateToWebPage`）；Electron 需呼叫 `electronEnableSteamOverlay()`，社群回報有問題，需實測 |

所有 Steam 呼叫都放在 `src/platform/steam/`；工作坊物品 id 等 Steam 資料不寫進關卡檔。

## 參考

- [Steamworks ISteamUGC](https://partner.steamgames.com/doc/api/ISteamUGC)
- [steamworks.js](https://github.com/ceifa/steamworks.js)、[client.d.ts](https://github.com/ceifa/steamworks.js/blob/main/client.d.ts)
- [Rust steamworks ugc.rs](https://docs.rs/crate/steamworks/0.13.0/source/src/ugc.rs)

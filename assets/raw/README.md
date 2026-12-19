# 原始美術素材

將已切好的透明 PNG 放在這裡。家具檔名對應家具的 `sprite`，不同朝向可加 `_r0` ～ `_r3`。其他素材依用途使用 `board_`、`note_`、`ui_` 或 `bg_` 開頭。桌面底圖命名為 `bg_desk.png`。

`npm run assets:build` 輸出圖集、背景和清單到 `assets/build/`。開發時用 `npm run assets:watch` 監看美術檔。正式切圖尚未入庫時，遊戲使用既有設計圖的場景與程式繪製的盤面。

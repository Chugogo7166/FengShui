# 給 AI agent 的說明

這是《風水學徒》的正式版專案。`index.html` 是第二關原型，只作參考；它的操作細節已整理在 `docs/design/13-prototype-interactions.md`，判定邏輯在 `docs/game-architecture.md`。

1. 先讀 [docs/README.md](docs/README.md)，依任務只讀表格列出的檔案，不必讀完整份文件。
2. 要挑工作時讀 [docs/TODO.md](docs/TODO.md)；每項後面的括號標出要先讀的文件。
3. 衝突時以 `docs/design/11-decisions.md` 為準。
4. 引擎（`src/engine/`）必須是純 TypeScript，不可 import 畫面或平台套件。
5. 畫面文字一律用字串 key；所有操作都要有可點的按鈕。

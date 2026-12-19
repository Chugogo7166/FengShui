# 風水學徒

格子平面圖上的風水家具擺放解謎遊戲。

```sh
npm ci
npm run dev
```

第一次選「開始遊戲 → 居家 → 一室好風水」。依序解鎖下一關。遊戲會自動保存家具、門窗、通關進度和桌面小抄。「社群創作 → 製作關卡」可使用本機編輯器。

```sh
npm run validate      # JSON、參照、參考解、文字 key
npm test              # 引擎與資料回歸
npm run build         # 前端產物在 dist/
npm run desktop       # Electron 本機遊戲
npm run package:desktop  # 本平台的桌面版目錄在 release/
```

完整開發說明、驗收方式與待辦見 [文件索引](docs/README.md)、[開發與驗收](docs/development.md)、[待完成清單](docs/TODO.md)。

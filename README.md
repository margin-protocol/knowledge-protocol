# 知識協定 Knowledge Protocol

MARGIN PROTOCOL 的教育科技作品。第一個模組是 iPAS AI 應用規劃師初級。純前端，不需要後端與付費 API。

- 在這個資料夾執行 `npx serve` 就能試玩，或整包放上 GitHub Pages。
- `data/<模組>/` 放題庫：`module.json` 考試範圍、`concepts.json` 知識卡、`questions.json` 選擇題、`drills.json` 分流／抓幻覺／排序。選擇題的第一個選項固定是正解，遊戲會自己打亂。
- `lessons.json` 是主線：章節順序、開場收尾，以及每個觀念的情境、猜題、大白話。遊戲只考玩家學過的觀念。
- `js/engine.js` 遊戲規則與存檔，`js/fx.js` 粒子與音效，`js/app.js` 畫面。
- 題號（`id`）是玩家錯題紀錄的索引，改題目時不要更動。
- `js/pics.js`：每個觀念一張 SVG 圖解（320 x 180），新增觀念時同時補一張。
- `data/<模組>/papers.json`：官方考古題的答案卡。只有官方 PDF 連結、答案代號，以及每題對應的觀念（`觀念 id|這題考的小重點`），不放題目文字。知識卡上的「考了幾題」也是從這裡算的。

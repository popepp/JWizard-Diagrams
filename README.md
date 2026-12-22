# JWizard Diagrams

**從流程清單到可編輯泳道圖，再到逐頁覆核。**

JWizard Diagrams 是配合 [Next AI Draw.io](https://github.com/DayuanJiang/next-ai-draw-io) 使用的獨立工作台。用瀏覽器離線編排角色、判斷和例外路徑，把整理好的指令交給繪圖工具，再把原生圖檔帶回來檢查。

Offline swimlane planning, diagram review and AI handoff for draw.io workflows. Download the repository, extract the folder and open **`web/index.html`**. The interface and examples use Traditional Chinese.

![社區工作坊示例的分工及候補分支](examples/roles.png)

[下載三頁可編輯範例](examples/workshop.drawio) · [工作流程](docs/workflow.md) · [AI 技能](skills/jwizard-diagrams/SKILL.md) · [發布前檢查](docs/release.md)

## 三分鐘試用

1. 下載整份專案並解壓，在近期桌面版 Edge 或 Chrome 開啟 [web/index.html](web/index.html)。不需安裝套件、啟動服務或提供金鑰。
2. 試用虛構工作坊的 **L0 總覽、L1 角色交接、L2 候補例外**。按預覽中的方塊可選取對應資料列。按「新專案」開始空白流程。
3. 修改一個判斷的去向。工作台會列出目標不存在、分支未命名、未設終點、孤立步驟及回線等問題。
4. 按「生成 AI 繪圖指令」，檢查內容後貼到自己的繪圖工具，保留原生圖檔。也可直接下載目前頁 SVG、PNG，或用「全部列印」輸出橫向 PDF。
5. 到「圖檔檢查」，先載入 `examples/workshop.drawio`。試加一個私人敏感詞，然後按「重新檢查」。另有修訂版時可比較兩份檔案。

## 用哪種格式

| 目的 | 格式和使用方式 |
| --- | --- |
| 繼續編輯工作台流程清單 | 「另存專案」下載 JSON，用「開啟專案」還原全部頁面 |
| 精修原生圖形、泳道及連線 | 用 Next AI Draw.io 或相容編輯器開啟 .drawio，修改後另存 |
| 給 AI 的結構化輸入 | 複製全專案繪圖指令或目前頁 Mermaid 文字 |
| 報告或簡報 | SVG、PNG、瀏覽器列印 PDF，右下角附 JWizard 水印 |
| 覆核修改範圍 | 載入原圖後按「與修訂版比較」，核對頁序、元件和連線差異 |

工作台的原生圖匯入只讀。擷取功能重建流程清單，無法完整保留原圖座標、圖層、圖示與樣式。原生 .drawio 的建立和寫回由外部編輯器或相容的 MCP 工具完成。Mermaid 的品牌節點位置取決於渲染工具。

## 私隱與儲存

工作台沒有後端和遙測，不會自行送出圖檔或 AI 指令。輸入留在當前分頁，關閉前請另存 JSON。圖檔及專案可包含個人資料，請放在儲存庫外。自行貼到外部 AI 時須先確認資料使用範圍。敏感詞只用於本機比對，不會寫入匯出的專案或摘要。

圖檔檢查只作初篩，不能保證圖檔已匿名。公開前請查閱 [發布指南](docs/release.md)。

## 開發

工作台採用原生 HTML、CSS 及 JavaScript。測試和發布整理使用 Node.js 22 或以上，無需安裝 npm 依賴。

```sh
npm test
npm run release
npm run release -- ../diagrams-public
```

本專案獨立製作。上游程式及其品牌屬各自權利人，安裝檔、第三方服務和使用者設定不隨本專案分發。

# 待辦清單看板（Kanban Board）

以純前端 `HTML`、`CSS`、`JavaScript` 實作的輕量級待辦清單看板，無須建置工具即可在瀏覽器中直接執行。

## 線上預覽與原始碼

- **GitHub Pages 線上預覽**：[mile-cm101.github.io/AIPM_20261226](https://mile-cm101.github.io/AIPM_20261226/)
- **Cloudflare Pages 線上預覽**：[aipm-20261226.pages.dev](https://aipm-20261226.pages.dev)
- **GitHub 原始碼**：[mile-CM101/AIPM_20261226](https://github.com/mile-CM101/AIPM_20261226)

## 主要功能

- **新增與刪除任務**：可設定任務內容、分類（工作 / 生活）、優先程度（`High` / `Medium` / `Low`）與負責人（選填），並支援單筆刪除。
- **三欄看板與拖曳**：提供 `To-do`、`Process`、`Done` 三個欄位，支援 Drag and Drop 跨欄變更任務狀態。
- **自動排序**：各欄位內依優先程度（`High` → `Medium` → `Low`）排序，同優先程度依建立時間由新到舊排列。
- **分類篩選與統計**：支援切換「全部 / 工作 / 生活」檢視，並即時顯示總數與各欄位任務計數。
- **本地儲存**：透過瀏覽器 `localStorage`（鍵值 `minimal_kanban_tasks_v1`）保存任務資料，重新整理後不遺失。
- **響應式設計**：支援桌面與行動裝置螢幕尺寸。

## 檔案結構

- `index.html`：頁面結構、新增表單與三欄看板標記。
- `styles.css`：暖色調配色系統、卡片樣式與響應式版面設定。
- `app.js`：狀態管理、拖曳事件、篩選排序與 `localStorage` 存取邏輯。

## 本地執行方式

- 直接以瀏覽器開啟 `index.html`。
- 或於專案根目錄啟動任一靜態伺服器（例如使用 `VS Code Live Server` 或下列指令）：

```bash
npx serve .
```

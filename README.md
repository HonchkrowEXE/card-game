# Card Game — 本地啟動說明

簡短說明如何在本機啟動此專案（Windows / cross-platform），包含必要安裝項目與常見問題。

**Requirements:**
- **Node.js**: 建議 Node.js 14+（推薦 16+）。可用 `node -v` 檢查版本。
- **瀏覽器**: 任何支援 ES modules 的現代瀏覽器（Chrome / Edge / Firefox）。

**Quick Start — Windows（推薦）**
- 進入專案目錄（含 `index.html` 的資料夾）：

```powershell
cd path\to\card-game
```

- 直接執行啟動批次檔（會啟動本機伺服器並自動開啟瀏覽器）：

```powershell
.\start.bat
```

伺服器預設監聽 `http://localhost:4000`。

**Quick Start — cross-platform（手動）**
- 使用 Node.js 啟動內建伺服器：

```bash
cd path/to/card-game
node tools/server.cjs
# 可用環境變數改變埠：
PORT=3000 node tools/server.cjs
# PowerShell 範例：
$env:PORT=3000; node tools/server.cjs
```

- 若沒有 Node.js，也可用 Python 簡易伺服器（僅作開發測試）：

```bash
python -m http.server 8000
```

然後在瀏覽器開啟 `http://localhost:8000/index.html`。

**為何不能直接以檔案開啟（file://）？**
- 主程式 `main.js` 會檢查 `location.protocol === "file:"`，當以 `file://` 開啟時不會呼叫 `initApp()`，因此頁面上的按鈕與事件綁定不會運作（參考 `main.js`）。請務必使用 HTTP 伺服器來載入頁面。

**常見調整**
- 若埠被佔用，可在啟動前設定 `PORT` 環境變數（見上方範例）。
- 主要檔案：`index.html`（UI）、`main.js`（初始化）、`tools/server.cjs`（內建伺服器）、`start.bat`（Windows 啟動）。

**故障排除**
- 開啟網頁後若看到「請雙擊 start.bat 啟動遊戲」訊息，代表你仍以 `file://` 方式開啟，請依上述用 HTTP 伺服器啟動。 
- 若瀏覽器無法載入模組或報錯，請在開發者工具（Console）查看錯誤訊息，並確認 `node tools/server.cjs` 的伺服器在執行。

---
若要我幫你把伺服器暫時停掉或分享一個可直接打開的本地網址，告訴我你要的埠號，我可以替你啟動或修改命令。

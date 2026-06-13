@echo off
setlocal

REM 一鍵啟動本機伺服器並開啟瀏覽器
cd /d "%~dp0"

set PORT=4000

echo Starting server on http://localhost:%PORT% ...
start "" http://localhost:%PORT%/

REM 保持視窗開著（可用 Ctrl+C 停止）
set PORT=%PORT%
node "%~dp0tools\server.cjs"

endlocal


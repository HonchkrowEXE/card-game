import { initApp } from "./js/ui/screens.js";

if (location.protocol === "file:") {
  document.body.insertAdjacentHTML(
    "afterbegin",
    '<p style="padding:16px;background:#4a1a1a;color:#ffb4b4;">請雙擊 <strong>start.bat</strong> 啟動遊戲。直接開啟 HTML 檔案無法載入模組，會導致無法進入戰鬥。</p>'
  );
} else {
  try {
    initApp();
  } catch (err) {
    console.error(err);
    document.body.insertAdjacentHTML(
      "afterbegin",
      `<p style="padding:16px;background:#4a1a1a;color:#ffb4b4;">遊戲載入失敗：${err instanceof Error ? err.message : String(err)}</p>`
    );
  }
}
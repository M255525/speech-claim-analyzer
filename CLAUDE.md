# speech-claim-analyzer — 口語陳述心理分析

貼 YouTube 網址 → Gemini 產生分人物的逐字稿 → 鎖定一人 → 跟著播放逐句標記 → 輸出附文獻的報告。

網址：<https://m255525.github.io/speech-claim-analyzer/>（GitHub Actions 部署，推到 `master` 就會更新）

## 不可違反的原則
- **不輸出說謊機率、誠實分數、人格或動機判斷。** `engine.js` 的 `RULE_TXT`（提示詞）與 `noVerdict()`（過濾 AI 文字）都要保留。
- AI 標記的引文必須真的出現在原句，否則 `cleanAi()` 會丟掉。
- 沒有金鑰也要能用：規則標記、複製提示詞、貼回。

## 架構
- 純靜態：`index.html`（CSS）＋`engine.js`（`window.SCA`，node 可 require：解析、規則、統計、提示詞、範例、文獻）＋`app.js`（畫面、播放器、AI 流程）＋`ai.js`（BYOK，從 shop-monthly-checkup 複製；Gemini 模型清單與 max_tokens 有改）＋`watermark.js`＋`feedback.js`＋PWA。
- 讀影片：`geminiVideo()` 先用 `generateContent`＋`fileData.fileUri`，400／404 時改用 `interactions`。有結束時間時每 600 秒一段；回覆被截斷會從最後一句接續；`fixOffset()` 統一片段時間。
- 播放器：YouTube IFrame API；範例、file:// 或不能嵌入時改用計時播放。
- localStorage 前綴 `sca.`：`state`、`tab`、`all`、`only`、`fold`、`fsize`、`warnSeen`、`marquee`、`ai`。備份 JSON `app:'speech-claim-analyzer'`，不含金鑰。
- 整段指標門檻：12 句、250 字（自訂）。

- **即時心理指標（live bar）**：`E.live()` 取鎖定人物最近 30 秒的話，每 8 秒影響減半。情緒＝用詞（`an[id].emo`：愉快／緊張／生氣／難過／驚訝／平穩，n 1～3，引文要在原句內）；語氣強度＝逐字稿的 `p`（0～3，只有 AI 讀影片才有）。一律稱「說出口的情緒」，**不寫成內心狀態，不和說謊連結**。
- **語調、嘴巴、臉部（`av.js`，使用者 2026-12-18 要求加入）**：使用者按「開始收集」→ `getDisplayMedia`（這個分頁＋分頁音訊）→ `CropTarget` 裁到 `#screen` → MediaPipe Face Landmarker 0.10.21 blendshapes＋WebAudio 音量／音高。每 0.25 秒一組 `S.av[bin]=[vol,f0,jaw,smile,down,frown,brow]`，只在 YouTube 時間前進時記錄（廣告不記）。數值和本人基準比（`base()`／`lev()`），關聯用 Pearson（`relate()`）。**只叫「動作」，不判定情緒、不辨識身分、不存影像**。MediaPipe 1.x 會回傳使用統計，不要升級。範例用 `fake()` 模擬並標明。

- **上傳檔案**：`FILE`（記憶體，不存瀏覽器；`S.file` 只存檔名、大小、長度）。`A.decode()` 轉 16 kHz 單聲道 → `A.voice()` 一次算完整支語調；影片另用背景 4 倍速 `scanFace()` 掃臉，播放時改由主播放器即時偵測。轉文字每 300 秒切成 WAV 以 inlineData 傳 Gemini（**只傳聲音**）。`S.src='raw'`＝沒有逐字稿，依停頓切段，只出語調與臉部報告。播放器用 `PL.yt` 介面包裝 `<video>/<audio>`（`PL.mode='file'`）。
- 即時橫條：播放中用 `AV.now`（這一刻的數值），資料少於 20 筆時 `base(…, true)` 先用一般範圍，避免停在 0。

- **臉部橫條互動**：橫條、臉部圖（點眉毛／嘴巴）、曲線互相連動，狀態在 `AV.sel`；`A.peaks()` 找最明顯時刻、`A.partners()` 找常一起變化的項目。臉部基準為本人第 10～95 百分位，最小幅度 `SPAN`。
- **勾選與警語（2026-12-18 使用者決定）**：「分析音量、音高、嘴型、臉部動作」由 `avOn()` 控制；YouTube 預設關、每支影片重新勾選，上傳檔案與範例預設開。YouTube 開發者政策禁止拆開或單獨取出影音，**不要改成預設開或拿掉警語**。
- `privacy.html`（隱私權與條款，含 YouTube 服務條款與 Google 隱私權政策連結，YouTube API 政策要求）、`LICENSE`、`THIRD_PARTY_NOTICES.md`。新增外部服務或元件時要同步更新。

## 標準五件套
跑馬燈（每秒 90px、最短 10 秒）、⚙ 常用設定、首訪警語、`manual.html`（改 `tools/manual_body.html` 再組合，`{{CREATOR}}` 換成創作者區塊）、PWA＋訪客計數（`m255525.speechclaimanalyzer`）。改版要把 `service-worker.js` 的 `CACHE_NAME` 尾數 +1。

## 測試
`node tools/test_engine.mjs`；`python3 tools/e2e.py [截圖資料夾]`（Playwright，AI 與 YouTube 用假資料）。

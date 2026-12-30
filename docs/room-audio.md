# 房間音訊管理實作與驗證

## 修改檔案

- `components/LiveSessionRoom.tsx`：傳遞房型，維持既有伺服器校時流程。
- `components/SessionVideo.tsx`：串接音訊控制、參加者選單、主持人入口、個別播放。
- `components/useRoomAudio.ts`：四種狀態分開管理；重連靜音、私人通知、提醒冷卻與資源清理。
- `components/RoomAudioControls.tsx`：個人音訊播放器、聲音選單、Volume Off 圖示、全員靜音確認、通知。
- `lib/roomAudio.ts`：集中參數、滾動音量事件偵測、Local Mute 狀態處理。
- `app/api/video/mute/route.ts`：後端驗證主持人後，使用 LiveKit 關閉麥克風並傳送私人通知。
- `tests/room-audio.test.cjs`、`tests/room-audio-lifecycle.test.cjs`、`tests/room-audio-route.test.cjs`：隔離測試。

## 四項功能

1. 系統靜音：沿用伺服器校時後的 phase。每個客戶端進入 focus 時呼叫一次 `localParticipant.setMicrophoneEnabled(false)`；再次 render 不重複執行。初次進房、影音重連也保持關麥。這是各端同步執行，並非後端排程強制控制所有客戶端。
2. Local Mute：替換全室單一 RoomAudioRenderer，以官方 AudioTrack 的 `muted` 屬性針對身份控制播放與遠端 track enabled；沒有改對方的發送狀態。sessionStorage 使用場次 ID + 收聽者 ID 作 key，內容以對方身份 ID 作 key，取代 track SID。交流開始只移除 focus 範圍的設定；交流期間新增設定為 session 範圍。
3. Host Mute：POST `/api/video/mute`，驗證 Supabase bearer 使用者、既有 `get_session_room` 權限、有效場次、hosted 房型、host_id 及主持人在 LiveKit 的連線。服務端 `mutePublishedTrack(..., true)` 僅處理其他人的 microphone。沒有新增 roomAdmin 客戶端權限、取消發布權、踢人、鏡頭控制或強制開麥 API。`sendData` 用 destinationIdentities 發送私人通知，通知失敗與靜音失敗分開處理。
4. 聲音提醒：LiveKit `createAudioAnalyser` 連接既有本機音軌，再使用其 AnalyserNode 的時域 PCM 算 RMS，不使用預設頻譜音量值（預設 dB 範圍不適合這個門檻）。不新增錄音、音訊上傳、資料庫寫入、逐字稿或第二次媒體擷取。只有 focus 且本機已發布、啟用的 live 音軌才建立分析。停麥、換軌、階段切換與卸載會清理 interval、listeners、audio context。

## 參數

統一修改 `AUDIO_REMINDER`，不需到 UI 元件尋找數字。

|參數|目前值|
|---|---|
|PCM RMS 門檻|0.04，約 -28 dBFS，尚待真機校準|
|取樣間隔|100ms|
|連續聲音|5000ms|
|滾動範圍|15000ms|
|事件數|3|
|事件最短時間|500ms|
|區分兩次事件的安靜間隔|300ms|
|提醒冷卻|300000ms，從觸發時起算，切換麥克風不重設|
|提醒顯示|10000ms|

背景分頁取樣間隔過長會丟棄未完成事件，避免把暫停時間誤認為持續聲音。以上只判斷強度與時間，不能辨識狗叫、人聲或鍵盤；不得把通知當成違規判斷。

## 已驗證

執行 `node --test tests/room-audio*.test.cjs tests/video-access.test.cjs tests/video-cleanup*.test.cjs`：25 項通過。
`npx tsc --noEmit` 與 `git diff --check` 通過。

- 模擬：首次進房／專注切換／重連關麥，自行重新開麥後 render 不再關麥。
- 模擬：Local Mute 跨重連保留，交流只清除舊設定，新設定不被 timer 清除。
- 模擬：連續五秒、三次獨立聲音、短脈衝、低音量、視窗過期及背景暫停。
- 模擬：非 focus 不分析；關麥重開不重置冷卻；交流及卸載清理資源。
- 模擬：後端拒絕普通使用者、安靜房建立者、結束場次、未連線主持人及未登入者。
- 模擬：全員操作不影響主持人、已靜音者及鏡頭，失敗不送出假的成功通知。
- 實際瀏覽器 UI：獨立本機 fixture 中操作選單、Local Mute／復原、ESC 返回焦點、全員確認／取消；1440px Desktop 與 390px Mobile 排版。

## 截圖與預覽

`artifacts/room-audio/desktop-1440.png`
`artifacts/room-audio/mobile-390.png`
`artifacts/room-audio/mobile-menu.png`
`artifacts/room-audio/mobile-confirm.png`

截圖來自瀏覽器中以正式 UI 元件組合的隔離示意頁，三名參加者及音訊動作為 fixture，沒有連到 LiveKit。Desktop 1440px iframe 以 70% 顯示，Mobile iframe 為 390×844。預覽只存在 `/tmp/zashipao-audio-preview`，沒有加入正式路由，也沒有改動真實使用者資料。

## 尚未驗證／限制

- 沒有完成三個真實帳號的 LiveKit 多人收音測試，不能宣稱三方實際音訊隔離、SDK 遠端靜音、通知送達、真實換裝置及網路重連已通過。
- 狗叫、電視、鍵盤等真實環境尚未校準。不同麥克風、瀏覽器 AGC／降噪、Safari 音訊 context 行為可能需要調整。
- 瀏覽器完全暫停或離線的客戶端，系統關麥時點可能延遲至客戶端恢復；恢復連線會再關麥。
- 主持人全員靜音不是原子交易；若部分失敗，UI 提示確認實際狀態後重試。房友可以隨時自行重開，符合產品規則。
- 沒有在真實測試環境驗證參與時數、開房資格、聊天、計時器與視訊端到端迴歸。此次未修改其後端規則。
- 未推送 GitHub、未部署正式環境。

## 真機驗收建議

使用獨立測試場次和三個已授權測試帳號，在至少桌機與手機之間確認：開場開麥→專注自動關麥→自行重開；A 出聲、B Local Mute、C 仍聽得到；A 換裝置；交流自動恢復 B 的接收但不開 A 麥克風；主持人單人／全員靜音；普通帳號直接呼叫 API 被拒絕；5 秒聲音提醒、保持開啟與五分鐘冷卻、真實鍵盤聲誤報率。

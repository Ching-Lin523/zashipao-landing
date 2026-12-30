# 房友檢舉與管理員審核（2026-12-20）

本次僅實作指定 MVP 核心範圍。程式與 migration 已在本機完成；尚未套用遠端資料庫、建立真實管理員、寄送測試信、推送 GitHub 或部署正式環境。

## 修改檔案

- `supabase/migrations/202612200002_moderation.sql`：案件、處置、管理員、備註、Audit Log、同時在線證據、通知 outbox、主持場次待辦及保存設定；權限／審核 RPC；預約、進房、開房限制。
- `lib/moderation/shared.ts`：檢舉原因、預設等級、處置與輸入驗證。
- `lib/moderation/server.ts`：驗證登入及管理員 MFA；伺服器專用 Supabase／LiveKit 存取。
- `lib/moderation/email.ts`：沿用 Resend，以 outbox lease 與穩定 idempotency key 寄信。
- `lib/moderation/client.ts`：Bearer API 呼叫與繁中錯誤提示。
- `app/api/reports/route.ts`：檢舉提交與 LiveKit 同時在線查核。
- `app/api/admin/reports/route.ts`、`app/api/admin/reports/[id]/route.ts`：案件列表、詳情、人工處置、終止受限帳號連線。
- `app/api/moderation/notifications/route.ts`：受 secret 保護的 Email 重試 worker。
- `components/moderation/ReportDialog.tsx`、`SafetyDialog.tsx`：桌機 Modal、手機 Bottom Sheet、案件收件編號、保護與離房入口。
- `components/moderation/useSafetyHidden.ts`：獨立於一般靜音的本場安全隱藏狀態。
- `components/moderation/AdminReports.tsx`、`app/admin/reports/*`：簡易管理後台與驗證器 MFA。
- `components/moderation/AccountRestriction.tsx`、`RestrictionNotice.tsx`、`app/account-status/page.tsx`：公開帳號限制說明及導向。
- `components/RoomAudioControls.tsx`、`SessionVideo.tsx`：整合既有房友選單與個人播放控制，保留原主持人靜音功能。
- `app/api/video/route.ts`：受限使用者不能取得影音 token，週期確認時終止連線。
- `app/api/video/webhook/route.ts`：可信進房事件再檢查限制，移除使用舊影音 token 重進的受限帳號。
- `app/layout.tsx`、`lib/bookingErrors.ts`：帳號狀態提示。
- `tests/moderation-database.cjs`、`moderation-api.test.cjs`、`moderation-safety.test.cjs`、`video-access.test.cjs`：資料庫及模擬測試。

## 權限與資料來源

1. 檢舉人來自 Supabase 驗證的登入狀態；RPC 以 `auth.uid()` 決定。不能代他人檢舉、檢舉自己，不能傳入案件等級或審核結果。
2. 同時在線證據來自伺服器查詢 LiveKit 的單次 ACTIVE 名單，或既有已驗證 webhook 的完整進出區間。歷史區間必須在同一 LiveKit room、同一場次內真正重疊。只有預約、前端 heartbeat 或缺少離房的歷史資料都不足以證明。
3. `moderation_admins` 是獨立平台權限表，與房主／開房資格無關。每個管理 RPC 同時要求表中授權與 Supabase JWT `aal2`。不能從可修改的 user metadata 取得管理員權限。
4. 所有新資料表啟用 RLS，撤銷 anon／authenticated 的直接讀寫。一般房友只取得新案件 UUID／編號；管理員透過具權限檢查、帶稽核紀錄的 RPC 查閱。
5. 聊天僅讀取同場檢舉雙方仍存在的訊息。沿用原有場次結束後刪除聊天政策，不額外保存影音、截圖、聊天副本或私人待辦。
6. 不依檢舉數自動停權。歷史被檢舉數與已確認違規案件數分開計算，已關聯的重複案件不重複計入確認違規數。
7. 身分、角色、狀態、處置及時間以資料庫為準。`timestamptz` 保存時間，畫面以裝置當地時區顯示。

## API 與後台入口

| 路徑 | 權限與用途 |
|---|---|
| `POST /api/reports` | 已驗證使用者；requestId、sessionId、targetId、category、description |
| `GET /api/admin/reports?status=all&offset=0` | 平台管理員 + MFA；每頁 50 筆，未結案／等級／等待時間排序 |
| `GET /api/admin/reports/{id}` | 平台管理員 + MFA；記錄敏感查閱 |
| `POST /api/admin/reports/{id}` | 平台管理員 + MFA；每項操作必填內部原因 |
| `POST /api/moderation/notifications` | Worker secret；一次處理一筆，P0 優先 |
| `/admin/reports`、`/admin/reports/{id}` | 不含伺服器預嵌案件資料；API 與 RPC 雙重授權 |
| `/account-status` | 當事人自己的有效限制、公開理由、恢復時間及既有客服入口 |

管理操作支援：狀態、嚴重等級、內部備註、關聯同場同對象重複案件、保全、寄信重試、各種處置及提前解除。調查限制必填複查期限，該期限同時為自動解除期限；不算確認違規。限制／停權及終止連線有二次確認。

未來預約會釋放；原有 host fallback 會將失去主持人的場次改為安靜房。更新前先建立主持場次人工處理紀錄，後台可標示處理完成。沒有刪除帳號或私人待辦，也不修改已累積參與時間或開房資格。

## 第一批管理員：人工設定

先在隔離 Supabase 測試專案套用 migration。正式環境需由具有部署權限的人員審查 migration 後執行。

1. 管理員本人透過原登入流程建立帳號；確認 Supabase Auth 中的 UUID 與本人一致。
2. 由專案擁有者在安全的 SQL Editor 執行以下操作，將 UUID 換成已核對的帳號。不要以顯示名稱判定，也不要將授權寫入瀏覽器或 user metadata。

```sql
insert into public.moderation_admins(user_id)
values ('已核對的管理員 UUID'::uuid)
on conflict do nothing;
```

3. 在 Supabase Auth 設定啟用 TOTP MFA。本人進入 `/admin/reports`，以驗證器掃碼、輸入 OTP，取得 `aal2` 後才可查閱。
4. 每位管理員使用自己的帳號及驗證器。由本人保管復原方式，避免共用帳號。
5. 撤銷管理員只需移除該 allowlist 列；每次 API／RPC 都會重新查核，不需等待舊登入 session 到期。

本次沒有替任何真實帳號授權或設定 MFA。

## 環境變數與通知設定

沿用：

```text
NEXT_PUBLIC_SUPABASE_URL
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
SUPABASE_SERVICE_ROLE_KEY
LIVEKIT_URL
LIVEKIT_API_KEY
LIVEKIT_API_SECRET
ATTENDANCE_WEBHOOK_ENABLED=true
NEXT_PUBLIC_SITE_URL=https://你的測試或正式網站
RESEND_API_KEY
```

新增（全部非 NEXT_PUBLIC）：

```text
MODERATION_EMAIL_ENABLED=false
MODERATION_EMAIL_FROM=已驗證寄件身分
MODERATION_NOTIFICATION_EMAIL=經確認的管理員信箱
MODERATION_NOTIFICATION_SECRET=獨立隨機 Worker secret
```

先維持 `MODERATION_EMAIL_ENABLED=false`，確認測試環境及收件人後才開啟。未啟用時案件仍會進 outbox，後台顯示尚未成功通知。

- Resend 的寄件網域／寄件身分必須已驗證；不沿用寫死的個人收件地址。
- 配置受信任排程器每分鐘 POST `/api/moderation/notifications`，帶 `Authorization: Bearer <MODERATION_NOTIFICATION_SECRET>`。不要把 secret 放在 URL。
- 每次 API 建案後也嘗試送出一筆優先案件；不論寄送結果，已提交案件都保留。
- Email 僅有案件編號、等級、初始狀態與後台連結，沒有姓名、信箱、檢舉描述或聊天。
- 失敗記錄在 outbox；5 分鐘後可由 worker 重試，管理員可手動重試 failed 案件。並行 worker 使用資料庫 lease，寄件 payload 與 delivery ID 固定。
- Resend idempotency 有時效。超過 23 小時仍不確定是否成功者標記 `review`，禁止盲目重寄。需由營運人員查核供應商結果後，以受控資料庫維護處理；後台不會自行更換 key 重寄。
- 必須設定 LiveKit 的已驗證 webhook 指向 `/api/video/webhook`，並確認事件能送達。新 migration 必須先於依賴它的新版 webhook 上線。

## 安全隱藏與離房

安全隱藏以場次 + 收聽者 + 對方 UUID 保存於本機 sessionStorage。靜音與畫面各自保留狀態；只影響自己播放／顯示，沒有遠端關鏡頭或麥克風 API，也不通知對方。一般專注靜音進入交流會還原，安全隱藏不會。畫面可單獨恢復，或明確恢復影音。連線重建沿用設定；本場結束時清理。

若瀏覽器禁止 sessionStorage，會顯示無法保存設定提示；不能保證重新整理後仍維持。離開仍沿用既有房主退出及 LiveKit disconnect 流程，透過原有可信 webhook 計時。

## 保存與清除

`moderation_retention` 預設 `enabled=false`、`retention_days=null`，未建立任何正式刪除排程。正式期限需要產品／法律確認。

提供 service-role-only `redact_moderation_data(p_dry_run boolean default true)`：先 dry-run，僅對超過配置期限、已結案、未保全、無有效限制且沒有保全／未結案關聯案件的內容做清除。清除描述、備註、處置理由及 Audit Log 中的內容快照；保留最小案件／處置／稽核中繼資料與身分關聯。後者的保存及帳號資料權利請求仍須另外人工審查，不宣稱全面匿名化或完成法規合規。不得直接啟用不可逆的自動刪除。

## 驗證分類

### 實際執行（隔離 PostgreSQL）

`PGLITE_MODULE=/tmp/zashipao-moderation-tests/node_modules/@electric-sql/pglite node tests/moderation-database.cjs`

目前通過 32 組檢查，migration 在記憶體 PostgreSQL 相容 fixture 實際執行。包含：同場證據、自我／不同人拒絕、歷史重疊與非重疊、冪等、頻率限制、沒有自動停權、RLS／直接存取拒絕、主持人無管理權、管理員 MFA、案件查閱、公開限制資料、預約／進房／開房限制、到期及解除、未來名額釋放、主持場次跟進、確認違規區分、寄信 lease／失敗／重試、稽核紀錄、預設不清除及 legal hold。

此 fixture 不是完整部署資料庫備份；正式 Supabase Auth、所有歷史 migration 與真實並行交易仍需 staging 驗收。

### 模擬測試

35 項通過（包含 3 項 webhook 測試：先記錄出席、再檢查限制；正常離開與簽章失敗；服務失敗可重試）。

- `node --test tests/moderation-*.test.cjs tests/room-audio*.test.cjs tests/video-access.test.cjs tests/video-cleanup*.test.cjs`
- API 的 LiveKit、寄信與身份服務使用隔離 mock；安全隱藏 hook 使用模擬 React 排程。
- 含安全隱藏跨重建、收聽者／場次隔離、手動恢復、一般交流不清除、表單輸入、送信失敗案件保留，以及舊登入不能取得新影音 token。
- `npx tsc --noEmit`、`git diff --check`。

### 實際瀏覽器 UI（示意資料）

`/tmp/zashipao-moderation-preview`，3021 連接埠。正式元件複製至隔離頁面，API／帳號資料為 mock，未接真實資料庫或 LiveKit。

- 檢舉表單：Desktop 1440×1000、Mobile 390×844 viewport；其他管理與成功畫面使用固定尺寸 iframe。截圖工具輸出包含周邊空白，並非產品 Modal 的 padding。
- 檢舉 Modal、手機 Bottom Sheet、其他原因必填、送出 loading、收件編號、隱藏操作。
- 管理列表、未成功通知標示、案件詳情、七天停權公開理由／內部原因、二次確認、ESC 返回原按鈕。
- 圖片：`artifacts/moderation/report-desktop-1440.png`、`report-mobile-390.png`、`report-success-mobile-390.png`、`admin-desktop-1440.png`、`admin-confirm-desktop-1440.png`。

### 尚未完成的真實環境驗收

- 三個真實帳號：A 隱藏 B，而 C 繼續聽到／看到 B；跨裝置、重連及交流階段的真實 LiveKit 播放行為。
- 真實 Supabase MFA enrollment／aal2、RLS、SSO 或原登入流程整合。
- Resend 實際送達、Webhook 事件延遲、背景分頁／斷網、遠端強制斷線及高併發。
- 完整資料庫上原預約、待辦、參與時數及特殊開房資格的端到端迴歸。
- 真實手機 Safari／Android、文字放大、極短視窗。

## 上線前人工清單

1. 審查並在 staging 套用 migration；核對完整現有 schema、函式簽名與歷史權限。
2. 設定第一批平台管理員及 MFA，不得只因是房主就授權。
3. 設定測試收件人、Resend 寄件身分、網站網址、Worker secret 及排程；先用隔離測試信箱。
4. 配置 LiveKit webhook，確認舊影音 token 重進也會受限制檢查。已發出的影音 token 最長約 60 秒；真正斷線依供應商／網路到達，不是零延遲保證。
5. 以三人真實測試完成上列項目；不要將 UI fixture 當成多人媒體測試通過。
6. 確認客服信箱與人工警告／處置通知流程，處理主持場次跟進。
7. 決定保存政策前不開啟清除。先以 dry-run 審查、備份及保全例外，再由授權人員執行。
8. 完成審查後再由團隊決定推送／部署；此任務沒有操作正式資料。

## 2026-12-20 資料庫套用紀錄

使用者確認選擇目前網站連線的專案 `fzwybliiubkynnjlvsmm`，經 Supabase Dashboard SQL Editor 成功套用 `202612200001_moderation.sql`（單一交易）。已核對原 book_session/get_session_room/get_waiting_session 簽名；9 張新表 RLS=true，authenticated 無直接 SELECT；匿名 account_restriction 被拒絕，service RPC 正常。此為 Dashboard 手動 SQL 執行，尚未寫入 CLI migration history；後續 CLI 部署應先對帳，勿重複套用。管理員 bootstrap 指令已備妥，等待使用者最後確認，尚未執行。寄信與資料清除仍未啟用。

使用者明確確認後，已於同一專案完成 `stephanielin523@gmail.com` 管理員 bootstrap，查詢結果 `is_moderation_admin=true`，並寫入 `bootstrap_admin` 稽核紀錄。MFA 仍須本人設定／驗證；通知收件人本機設定為 `steph4mat@gmail.com`，寄信未啟用。

## 2026-12-20 MFA 綁定失敗修正

實際帳號檢查：兩筆 TOTP 為 unverified（00:59:25Z、01:00:31Z）。只讀取了 factor ID、狀態及建立時間，沒有讀取或輸出 seed／OTP。電腦 UTC 與 Supabase HTTPS Date 在檢查時一致；尚不能據此證明手機時鐘或實際 TOTP 正確。未修改 Supabase TOTP 時間窗口或停用 MFA。

舊 UI 只從 `listFactors().totp`（SDK 僅含 verified）取資料，所以 refresh 後漏掉 unverified，可能重新綁定另一個 secret。enroll 本來僅由按鈕觸發，並非每次 render 自動執行；原 challengeAndVerify 使用同一 factor ID，沒有找到該段參數不一致的證據。舊 UI 未保留實際 provider error，不能宣稱已重現之前每一次失敗的原因。

現改為 AdminMfa 元件：讀取 all 中的 TOTP、保留選擇、多筆時需明確選擇、禁止載入期間 enroll、操作 single-flight、讀取結果有 generation 保護。challenge／verify 固定同一 factor 與 challenge ID，驗證後確認 aal2。AuthStateChange 以延後請求避免 SDK session lock 回呼重入，後台舊請求不得覆蓋最新結果。OTP 每次操作結束清空；QR 僅存元件記憶體，沒有 localStorage／日誌持久化。

重新綁定只在使用者確認後移除所選 unverified TOTP，再 enroll；執行前重新檢查帳號與 factor 狀態，不移除 verified，也不呼叫 service-role 復原介面。不會自動清除其他 pending factors。遇到不確定網路結果需重新讀取，不會自動重試建立。

錯誤改以白名單 provider code + HTTP status 區分 mismatch、過期 challenge、IP 變更、session 失效、限流、未啟用 TOTP 等；不顯示 raw error message、secret、驗證碼或 token。

驗證：新增 tests/moderation-mfa.test.cjs 六項測試；隔離瀏覽器 /tmp/zashipao-moderation-preview 的 /mfa-proof 完成重複 pending 選擇、非 OTP 錯誤提示、重新綁定確認、保留其他 factor、驗證成功到後台。全部為 SDK mock，非真實 TOTP 驗證。真實 3002 頁面已確認兩筆 pending 顯示；最後手機碼與 Supabase 的驗證仍須本人親自完成。未修改真實帳號 factors。

### 後續簡化 MFA 流程

移除 factor 選單、ID 與建立時間。單筆 pending 自動沿用，歷史多筆 pending 只提供「重新設定驗證器」，不要求使用者挑選。確認重新設定後，重新核對登入者與最新狀態，僅清理未完成 TOTP，然後以固定唯一名稱建立一組新綁定；使用 Web Locks 避免同源多分頁同時設定。任何已驗證 TOTP 都會阻止清理流程，不做管理 API 繞過。正常登入自動使用已完成綁定，只需六位數碼。不得將多筆 pending 的舊 UI 說明繼續作為操作指南。

8 項 MFA 測試、TypeScript 與 diff 檢查通過；隔離瀏覽器已確認多筆 pending → 重新設定確認 → 單一新 QR → 模擬 aal2 成功。未代替使用者操作真實憑證或清理真實 factors；本人需在實際頁面確認重新設定並掃描。


### 2026-12-20 同步上游 migration 目錄

同步 origin/main f8269f6 後，檢舉 migration 改名為 `202612200002_moderation.sql`，避免與 attendance migration 編號重複。舊名稱已透過 Dashboard 手動執行，這次只改本機檔名，沒有重跑資料庫 SQL；CLI migration history 仍需部署前對帳。隔離測試的舊版 fixture 改讀 migrations_legacy_pre_baseline。

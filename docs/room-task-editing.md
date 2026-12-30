# 房間內安排待辦

本場待辦新增「安排本場待辦」入口。勾選既有事項、取消勾選解除關聯，亦可輸入一件新的一次性待辦；按儲存後一併生效。待辦選填且僅本人可見。新增與綁定為單一資料庫交易，取消不新增資料。

## 實作
- `components/RoomTaskEditor.tsx`：重用個人待辦讀取與既有選取清單，房內以小型 inline editor 操作，完成事項也可保留／解除關聯。
- `components/LiveSessionRoom.tsx`：局部更新 tasks；不更換 SessionVideo key，不重新進房。暫時讀取失敗不清空已載入房間，避免因此中斷影音。
- `supabase/migrations/202612300001_room_task_editing.sql`：`update_room_tasks` 限已預約、進行中、未結束參與、未被限制的本人。沿用既有重複待辦時段 trigger 與成果同步 trigger。只差異更新 booking_tasks，不變更出席或待辦完成狀態。

## 啟用
需先在選定專案套用 migration。本次尚未套用任何遠端資料庫，等待使用者決定 staging 或目前主專案。未套用前 UI 可以顯示但無法成功儲存。不要把本機測試通過視為已部署。

## 驗證（2026-12-30）
- `npx tsc --noEmit` 通過。
- `node --test tests/*.test.cjs`：117 項通過。
- `PGLITE_MODULE=/tmp/zashipao-room-task-tests/node_modules/@electric-sql/pglite node tests/room-task-editing-database.cjs`：21 項隔離 PostgreSQL 檢查通過；不使用真實帳號或資料。
- `/tmp/zashipao-room-editor-preview` 隔離 Next 測試頁使用實際編輯元件及假 SDK：瀏覽器完成空白狀態開啟、勾選既有＋新增、儲存後顯示、取消全部勾選並儲存。
- 真實 Supabase 交易及多人影音連線保持未進行實測；需 migration 啟用後在測試場次驗收。

### 完整房間預覽與循環待辦

隔離預覽已改用正式 RoomWorkspace、RoomControls、RoomGuidance、RoomTaskEditor 及全站字體／CSS，包含視訊佔位與階段計時（示意、不連線）。入口縮為「＋ 安排待辦」。既有循環待辦沿用選取清單的「重複」分頁，可選當期 occurrence；房內只新增一次性項目，不新增循環規則。循環項目顯示期間／第幾次，移除關聯保留 occurrence 和循環規則。新增有效循環項目的資料庫測試後共 24 項。

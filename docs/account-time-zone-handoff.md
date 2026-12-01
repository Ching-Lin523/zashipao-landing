# 帳號時區同步｜2026-11-17

狀態：程式與新的 migration 已準備，尚未套用資料庫，尚未完成跨裝置驗收。從 origin/main 05e020b 建立 feature/account-time-zone，與視訊 PR 分開。

## 行為
- 登入後讀取 user_preferences.time_zone；沒有紀錄或值為 null 時沿用裝置時區。
- 手動選擇成功寫入後才變更畫面；儲存失敗保留原值並顯示提示。
- 恢復裝置時區會儲存 null，各裝置使用各自的時區，而非固定同一時區。
- 未登入的手動選擇僅在當次頁面使用；不讀取或匯入舊 localStorage，登入／登出／換帳號會清除前一份選擇。
- 另一裝置重新登入或重新載入頁面時會讀取最新設定；不包含即時跨裝置推播同步。
- 不變更場次 timestamp、每週待辦週界線或既有待辦資料。

## 新增資料庫檔
supabase/migrations/202611170001_user_time_zone.sql：新表 user_preferences，user_id 主鍵及帳號刪除級聯、本人 RLS、authenticated select/insert/update 權限；trigger 驗證 PostgreSQL 支援的具名時區並更新 updated_at。拒絕 PST/PDT 類縮寫；null 允許。

不要重跑舊 migration。先在獨立測試 Supabase 執行這個新檔，然後讓 Preview 指向該測試資料庫。未套用新檔前，登入使用者會看到讀取／儲存失敗提示；因此不要先部署這批前端到正式站。

## 必要驗收（尚未執行）
1. 同一帳號在兩個瀏覽器：A 選 Asia/Taipei，B 重新載入後相同；恢復裝置時區後兩邊各沿用本機。
2. 帳號 A 與 B 快速切換，慢速回應不得覆蓋另一帳號；登出不殘留手動偏好。
3. 斷網或儲存被拒時保留原設定，不顯示已儲存。
4. 匿名不得讀寫；A 不能讀寫 B 的資料；帳號刪除後偏好一起移除。
5. 資料庫拒絕無效名稱、PST/PDT，接受 null、UTC、Asia/Taipei、America/Los_Angeles。
6. 正式時間、DST 日期與 Google Calendar 顯示一致；每週待辦仍沿用既有台灣週界線。

本機沒有可用的 psql／Docker，尚未執行資料庫整合測試。既有自動測試不能代替上述 RLS 與跨裝置驗收。

## 本次檢查結果
TypeScript `tsc --noEmit` 通過；36 項既有 Node 測試通過。新帳號同步與 migration 尚未整合測試。`next lint` 因此分支沒有 ESLint 設定而要求互動初始化，未完成；未新增或變更 lint 設定。

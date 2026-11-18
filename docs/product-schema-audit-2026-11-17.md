# Supabase 資料層盤點｜2026-11-17

## 範圍與證據

核對 origin/main 05e020b，並在既有 Supabase 專案 fzwybliiubkynnjlvsmm 的 SQL Editor 執行唯讀 SELECT。沒有執行 migration、呼叫寫入 RPC 或讀取使用者資料列。這是結構與權限盤點，不是跨帳號安全測試。

## 正式資料庫已確認

- public 有 9 張表：booking_events、booking_tasks、bookings、room_presence、session_result_tasks、session_results、sessions、tasks、weekly_goals；全部啟用 RLS。
- 沒有 profiles、user_preferences、recurring_goals；tasks 沒有 completed_at；sessions 沒有 owner_id／created_by 等擁有者欄位。tasks.priority 已存在。
- tasks 有 weekly_goal_id、occurrence_week、occurrence_number；task_weekly_occurrence 唯一索引存在。weekly_goals 有 weekly_count、active 等既有欄位，不能重跑建立表的 migration。
- ensure_weekly_tasks(date) 正式函式以 Asia/Taipei 計算週界線，只接受本週／下週；拒絕未登入者，限制 goal 與 task 為 auth.uid()，使用 advisory transaction lock 與衝突忽略。anon 無執行權、authenticated 有執行權。
- tasks 四種操作與 weekly_goals 政策均限制本人；bookings、booking_tasks、成果表為本人讀取。sessions 僅公開讀取 is_published=true；一般角色無 sessions 寫入授權。
- authenticated 可讀寫 tasks、讀／新增／修改 weekly_goals，booking 關聯只有 SELECT。booking_events、room_presence 沒有一般角色直接表授權。
- sessions 目前只有 id 主鍵索引，沒有 starts_at 索引；是否新增須配合日期查詢與實際查詢計畫。
- track_result_task 會同步未完成且未到期的成果項目，沒有移除未來 booking_tasks 的邏輯。它排除 finished_at 非空或 ends_at 已到的成果；新完成／復原流程需與此觸發器協調。
- supabase_migrations.schema_migrations 不存在。這不代表 migration 未執行，不能據此重跑；應以實際結構核對。

## 建議下一批

先獨立實作 user_preferences.time_zone（nullable，null 表示裝置時區）及本人 RLS，從最新 main 開新分支。不要自動將共用瀏覽器 localStorage 的時區寫入任何登入帳號。

再處理 completed_at、完成移除未來關聯與安全復原的完整交易流程。Recurring 遷移與場次擁有者規則分開設計。所有 migration 先在獨立測試資料庫驗證；Vercel Preview 若仍連到本專案就不算獨立環境。

## 尚未驗證

- 沒有執行任何新 migration 或變更正式資料。
- 尚未以不同登入帳號做權限攻防測試，也未完整審查每一個既有 SECURITY DEFINER RPC。
- 未確認獨立測試資料庫是否已建立。
- 現有週次資料的筆數與遷移對照尚未盤點；本次只讀系統結構，不讀私人資料內容。

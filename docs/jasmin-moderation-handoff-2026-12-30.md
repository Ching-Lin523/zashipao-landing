# 給 Jasmin：檢舉功能交接

更新：2026-12-30

## 簡單說

檢舉表單、管理後台、MFA 與處置程式已經有了，目前主要剩「管理員通知信設定」及「真實帳號完整測試」。Ching 先暫停設定，尚未啟用寄信或重試排程，也沒有在這次操作部署正式環境。

## 請 Jasmin 接手這三件事

1. **確認 Resend 寄信設定**：確認已驗證的寄件地址與有效 API Key。目前本機 Key 查詢回傳 401，原因待查；收件人已設 `steph4mat@gmail.com`。若要同時通知 Jasmin，需先確認或補上多人收件支援。
2. **設定部署環境與重試排程**：填入寄件地址、可用 HTTPS 網址及 worker secret，再設定每分鐘呼叫通知 worker。先用隔離測試案件確認收信，不要直接啟用後把歷史待寄案件全部送出。
3. **一起跑一次完整測試**：房友送出檢舉 → 管理員收到 Email → 各自用 MFA 登入後台 → 審核結案。另外驗證安全隱藏、停權與解除是否真的生效。

## 設定速查

| 設定 | 本機目前狀態 |
| --- | --- |
| `RESEND_API_KEY` | 有設定，Domains API 查詢回傳 401，待確認 |
| `MODERATION_NOTIFICATION_EMAIL` | `steph4mat@gmail.com` |
| `MODERATION_EMAIL_FROM` | 未設定 |
| `NEXT_PUBLIC_SITE_URL` | 未設定，需實際 HTTPS 網址 |
| `MODERATION_NOTIFICATION_SECRET` | 未設定，僅放伺服器端 |
| `MODERATION_EMAIL_ENABLED` | 未設定，寄信未啟用 |

這是本機狀態，不代表 Vercel 設定。通知 worker 為 `POST /api/moderation/notifications`，使用 `Authorization: Bearer <worker secret>`；secret 不可放在 URL、前端、Git 或聊天。

## 注意事項

- 先確認部署版本及目標 Supabase／LiveKit，避免混用測試與正式環境。
- 既有紀錄顯示檢舉 SQL 已手動套用至 `fzwybliiubkynnjlvsmm`；migration 現名為 `202612200002_moderation.sql`，CLI history 仍需對帳，**不要直接重跑**。
- 紀錄有 Ching 管理員授權成功；Jasmin 授權及兩人的實際 MFA 登入需重新確認。不要刪除已驗證驗證器或關閉 MFA。
- 通知信只提醒案件編號、等級、狀態與後台連結，不附個資或檢舉內容。寄信失敗不能讓案件遺失。
- 既有隔離／模擬測試不代表真實多人流程已驗收；請用測試帳號確認 LiveKit webhook、限制效果及手機操作。

## 營運提案，尚未定案

建議 Ching 主責、Jasmin 備援，每天看一次後台，一般案件以 24 小時內查看為內部目標，不承諾全天即時處理。資料保存期限仍待兩人確認並核對隱私政策，**目前不要啟用自動刪除**。

技術細節與測試入口：[docs/moderation.md](moderation.md)。檢舉程式提交為 `82282e9`；遠端合併及正式部署狀態請接手時核對。

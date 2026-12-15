# FocusFlow AI

對課程影片提問的學習系統。老師貼上 YouTube 影片連結，系統用 AI 產生逐字稿、切成片段並轉成向量；學生提問時，系統找出這門課最相關的片段，交給 AI **只根據片段**回答，並附上可以點擊跳轉的影片時間點。影片裡沒講過的問題，系統會拒答。回答後學生可以選擇做模擬題、不要，或保留到看完整支影片再出題。

## 功能

| 角色 | 功能 |
| --- | --- |
| 學生 | 註冊、登入、忘記密碼；看自己有修的課程；看影片（可點擊、拖曳的進度條）；AI 問答（每天 20 題，只有成功回答才算次數；每題 50 字內）；點時間點跳轉；模擬題（好／不要／保留到看完影片），答完按關閉，未答完 5 分鐘沒動作自動關閉 |
| 老師 | 建立、發布、刪除課程；貼 YouTube 連結加入影片並看處理狀態（失敗可重試）；用 Email 加入、移除學生；看學生的問答紀錄與模擬題結果 |

## 技術

- 前端＋後端：Next.js（React），後端 API 在 `app/api/`
- 資料庫：Supabase（PostgreSQL＋pgvector 向量搜尋＋RLS 權限）
- AI：Google Gemini（逐字稿、向量、回答、出題），所有呼叫集中在 `lib/ai.js`
- 部署：Vercel，連 GitHub 自動部署

## 系統流程

1. **影片知識化**（`lib/pipeline.js`）：YouTube 連結 → Gemini 產生帶秒數的逐字稿 → 每約 200 字或 45 秒切一段 → Gemini Embedding 轉成 768 維向量 → 存進 `segments`
2. **問答**（`app/api/ask/route.js`）：檢查登入、修課與每日額度 → 問題轉向量 → `match_segments` 找最接近的 5 段 → 相似度都低於門檻就直接拒答 → 否則交給 Gemini 只根據片段回答，並標出引用的片段 → 存進 `questions`
3. **模擬題**（`app/api/quiz/route.js`）：用該提問引用的片段請 Gemini 出 3 題四選一

## 權限設計

- 前端只能「讀」資料，而且由資料庫 RLS 限制只能讀自己有權限的：學生只看得到有修且已發布的課程，老師只看得到自己的課程。
- 所有新增、修改、刪除都經過後端 API，API 用 service role 金鑰並在程式裡再檢查一次身分與權限。
- Gemini 金鑰與 service role 金鑰只放在伺服器的環境變數，不會出現在前端或 GitHub。

## 在自己電腦上執行

需要 Node.js 20 以上。

```bash
npm install
cp .env.example .env.local   # Windows 用：copy .env.example .env.local
# 編輯 .env.local，填入 Supabase 與 Gemini 的金鑰
npm run dev
```

打開 http://localhost:3000

## 從零建立

1. 在 Supabase 建立專案，打開 SQL Editor，貼上 `supabase/schema.sql` 全部內容並執行。
2. Supabase → Authentication → Sign In / Providers → Email：測試期間可以關閉 **Confirm email**，註冊後就能直接登入。
3. 到 Google AI Studio 申請 Gemini API 金鑰。
4. 在 Vercel 匯入這個 GitHub repo，於 Settings → Environment Variables 填入 `.env.example` 裡的變數，然後部署。
5. Supabase → Authentication → URL Configuration：Site URL 填 Vercel 給的網址（忘記密碼信會用到）。
6. 建立老師帳號：先用網站正常註冊，再到 Supabase → Table Editor → `profiles`，把那個帳號的 `role` 改成 `teacher`。

## 限制

- Gemini 只能讀**公開**的 YouTube 影片。
- Vercel 免費方案的 API 最多執行約 60 秒，影片太長可能處理逾時，建議 10 分鐘以內。
- 使用 Gemini 免費方案時有每分鐘、每天的用量上限。

## 參考

本專題依課程要求參考學長姐「FocusFlow AI」系統手冊的功能需求，自行重新設計與實作，未使用其程式碼。

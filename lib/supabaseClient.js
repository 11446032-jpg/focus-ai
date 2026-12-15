'use client';
import { createClient } from '@supabase/supabase-js';

// 瀏覽器端用的 Supabase。只用公開的 anon key，能讀什麼由資料庫的 RLS 決定。
export const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
);

// 呼叫自己的後端 API，自動帶上登入憑證
export async function api(path, { method = 'GET', body } = {}) {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  const res = await fetch(path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  let json = {};
  try { json = await res.json(); } catch { /* 沒有內容 */ }
  if (!res.ok) throw new Error(json.error || `請求失敗（${res.status}）`);
  return json;
}

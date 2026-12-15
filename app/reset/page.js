'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabaseClient';

// 從重設密碼信的連結進來，設定新密碼
export default function ResetPage() {
  const router = useRouter();
  const [pw, setPw] = useState('');
  const [err, setErr] = useState('');
  const [ok, setOk] = useState('');

  async function submit(e) {
    e.preventDefault();
    setErr(''); setOk('');
    if (pw.length < 8) { setErr('密碼至少 8 個字元'); return; }
    const { error } = await supabase.auth.updateUser({ password: pw });
    if (error) { setErr('連結可能已過期，請重新申請忘記密碼'); return; }
    setOk('密碼已更新，正在帶你回去登入…');
    await supabase.auth.signOut();
    setTimeout(() => router.replace('/login'), 1500);
  }

  return (
    <div className="center">
      <h1>設定新密碼</h1>
      <form onSubmit={submit}>
        <div className="field"><label htmlFor="pw">新密碼（至少 8 個字元）</label><input id="pw" type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" required /></div>
        <div className="err">{err}</div>
        <div className="msg-ok">{ok}</div>
        <button className="pri" style={{ width: '100%' }}>更新密碼</button>
      </form>
    </div>
  );
}

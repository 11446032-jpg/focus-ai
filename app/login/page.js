'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabaseClient';
import { homeOf } from '@/lib/useProfile';

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState('login'); // login | signup | forgot
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [ok, setOk] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('mode') === 'signup') setMode('signup');
    supabase.auth.getSession().then(async ({ data }) => {
      if (data.session) goHome(data.session.user.id);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function goHome(uid) {
    const { data: p } = await supabase.from('profiles').select('role').eq('id', uid).single();
    router.replace(homeOf(p));
  }

  async function submit(e) {
    e.preventDefault();
    setErr(''); setOk(''); setBusy(true);
    try {
      const em = email.trim().toLowerCase();
      if (mode === 'login') {
        const { data, error } = await supabase.auth.signInWithPassword({ email: em, password });
        if (error) throw new Error('Email 或密碼錯誤');
        await goHome(data.user.id);
      } else if (mode === 'signup') {
        if (!name.trim()) throw new Error('請輸入姓名');
        if (password.length < 8) throw new Error('密碼至少 8 個字元');
        const { data, error } = await supabase.auth.signUp({ email: em, password, options: { data: { name: name.trim() } } });
        if (error) throw new Error(error.message.includes('registered') ? '這個 Email 已經註冊過了' : error.message);
        if (data.session) await goHome(data.user.id);
        else setOk('註冊成功！請到信箱點確認信裡的連結，再回來登入。');
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(em, { redirectTo: `${window.location.origin}/reset` });
        if (error) throw new Error(error.message);
        setOk('如果這個 Email 有註冊，重設密碼的信已經寄出了，請去信箱收信。');
      }
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setBusy(false);
    }
  }

  const title = { login: '登入', signup: '學生註冊', forgot: '忘記密碼' }[mode];
  return (
    <div className="center">
      <h1>{title}</h1>
      <p className="left" style={{ marginBottom: 20 }}>
        {mode === 'signup' ? '只開放學生註冊。註冊後請老師用你的 Email 把你加進課程。' : mode === 'forgot' ? '輸入註冊時的 Email，我們會寄重設密碼的連結給你。' : '老師和學生都從這裡登入，系統會自動帶你到對應的頁面。'}
      </p>
      <form onSubmit={submit}>
        {mode === 'signup' && (
          <div className="field"><label htmlFor="name">姓名</label><input id="name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" /></div>
        )}
        <div className="field"><label htmlFor="email">Email</label><input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required /></div>
        {mode !== 'forgot' && (
          <div className="field"><label htmlFor="pw">密碼{mode === 'signup' ? '（至少 8 個字元）' : ''}</label><input id="pw" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} required /></div>
        )}
        <div className="err">{err}</div>
        <div className="msg-ok">{ok}</div>
        <button className="pri" style={{ width: '100%' }} disabled={busy}>{busy ? '處理中…' : title}</button>
      </form>
      <div className="row-actions" style={{ marginTop: 16, justifyContent: 'center' }}>
        {mode !== 'login' && <button className="link" onClick={() => { setMode('login'); setErr(''); setOk(''); }}>回到登入</button>}
        {mode !== 'signup' && <button className="link" onClick={() => { setMode('signup'); setErr(''); setOk(''); }}>沒有帳號？學生註冊</button>}
        {mode === 'login' && <button className="link" onClick={() => { setMode('forgot'); setErr(''); setOk(''); }}>忘記密碼？</button>}
      </div>
    </div>
  );
}

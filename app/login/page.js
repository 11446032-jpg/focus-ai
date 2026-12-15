'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabaseClient';
import { homeOf } from '@/lib/useProfile';
import { Student, Teacher, useMouse } from '@/components/Mascots';
import './login.css';

export default function LoginPage() {
  const router = useRouter();
  const mouse = useMouse();
  const [mode, setMode] = useState('login'); // login | signup | forgot
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [pwFocus, setPwFocus] = useState(false);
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

  const switchMode = (m) => { setMode(m); setErr(''); setOk(''); };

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

  const title = { login: '歡迎回來', signup: '學生註冊', forgot: '忘記密碼' }[mode];
  const sub = {
    login: '老師和學生都從這裡登入，系統會自動帶你到對應的頁面。',
    signup: '只開放學生註冊。註冊後請老師用你的 Email 把你加進課程。',
    forgot: '輸入註冊時的 Email，我們會寄重設密碼的連結給你。',
  }[mode];

  return (
    <div className="auth">
      <section className="auth-left">
        <div className="auth-stage">
          <div className="auth-card">
            <h1>{title}</h1>
            <p className="auth-sub">{sub}</p>
            <form onSubmit={submit}>
              {mode === 'signup' && (
                <div className="field"><label htmlFor="name">姓名</label><input id="name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" /></div>
              )}
              <div className="field"><label htmlFor="email">Email</label><input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" placeholder="you@school.edu.tw" required /></div>
              {mode !== 'forgot' && (
                <div className="field">
                  <label htmlFor="pw">密碼{mode === 'signup' ? '（至少 8 個字元）' : ''}</label>
                  <input id="pw" type="password" value={password} onChange={(e) => setPassword(e.target.value)}
                    onFocus={() => setPwFocus(true)} onBlur={() => setPwFocus(false)}
                    autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} required />
                </div>
              )}
              <div className="err">{err}</div>
              <div className="msg-ok">{ok}</div>
              <button className="pri auth-btn" disabled={busy}>{busy ? '處理中…' : { login: '登入', signup: '註冊', forgot: '寄出重設信' }[mode]}</button>
            </form>
            <div className="auth-links">
              {mode !== 'login' && <button className="link" onClick={() => switchMode('login')}>回到登入</button>}
              {mode !== 'signup' && <button className="link" onClick={() => switchMode('signup')}>沒有帳號？學生註冊</button>}
              {mode === 'login' && <button className="link" onClick={() => switchMode('forgot')}>忘記密碼？</button>}
            </div>
          </div>
          <div className="mascot-wrap left"><Student mouse={mouse} closed={pwFocus} /><span>學生</span></div>
          <div className="mascot-wrap right"><Teacher mouse={mouse} closed={pwFocus} /><span>老師</span></div>
        </div>
      </section>

      <section className="auth-right">
        <div className="auth-intro">
          <p className="auth-kicker">FOCUSFLOW AI</p>
          <h2>讓影片<br /><span>回答你</span></h2>
          <p className="auth-lead">對老師的課程影片提問，AI 只根據影片回答，<br />再帶你跳回講解的那一段。</p>
          <div className="auth-tags">
            <span><b>AI</b>影片問答</span>
            <span><b>⏱</b>時間點跳轉</span>
            <span><b>✎</b>模擬題</span>
          </div>
        </div>
      </section>
    </div>
  );
}

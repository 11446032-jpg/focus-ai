'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabaseClient';

export default function Header() {
  const router = useRouter();
  const path = usePathname();
  const [me, setMe] = useState(null);

  useEffect(() => {
    const load = async (session) => {
      if (!session) { setMe(null); return; }
      const { data } = await supabase.from('profiles').select('name, email, role').eq('id', session.user.id).single();
      setMe(data || null);
    };
    supabase.auth.getSession().then(({ data }) => load(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => load(session));
    return () => sub.subscription.unsubscribe();
  }, []);

  const logout = async () => {
    await supabase.auth.signOut();
    router.replace('/login');
  };

  return (
    <header className="bar">
      <div className="wrap">
        <Link href={me ? (me.role === 'teacher' ? '/teacher' : '/courses') : '/login'} className="logo" style={{ color: 'inherit', textDecoration: 'none' }}>
          <i></i>FocusFlow
        </Link>
        {me ? (
          <>
            <span className="who">{me.name || me.email}（{me.role === 'teacher' ? '老師' : '學生'}）</span>
            <button onClick={logout}>登出</button>
          </>
        ) : path !== '/login' && (
          <Link href="/login" className="btnlink">登入</Link>
        )}
      </div>
    </header>
  );
}

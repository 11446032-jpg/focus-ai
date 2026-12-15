'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from './supabaseClient';

// 取得登入者資料；沒登入就導到登入頁；role 不符就導到對的首頁
export function useProfile(role) {
  const router = useRouter();
  const [profile, setProfile] = useState(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      const { data } = await supabase.auth.getSession();
      if (!data.session) { router.replace('/login'); return; }
      const { data: p } = await supabase.from('profiles').select('*').eq('id', data.session.user.id).single();
      if (!alive) return;
      if (!p) { router.replace('/login'); return; }
      if (role && p.role !== role) { router.replace(p.role === 'teacher' ? '/teacher' : '/courses'); return; }
      setProfile(p);
    })();
    return () => { alive = false; };
  }, [role, router]);

  return profile;
}

export const homeOf = (p) => (p?.role === 'teacher' ? '/teacher' : '/courses');

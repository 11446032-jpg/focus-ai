'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase, api } from '@/lib/supabaseClient';
import { useProfile } from '@/lib/useProfile';

export default function MyCourses() {
  const me = useProfile('student');
  const [courses, setCourses] = useState(null);
  const [quota, setQuota] = useState(null);

  useEffect(() => {
    if (!me) return;
    (async () => {
      // RLS 只會回傳「有修而且已發布」的課程
      const { data } = await supabase.from('courses').select('id, title, description, videos(id, status)').order('created_at');
      setCourses(data || []);
      try { setQuota(await api('/api/ask')); } catch { /* 顯示不出來沒關係 */ }
    })();
  }, [me]);

  if (!me || !courses) return <p className="loading">載入中…</p>;
  return (
    <>
      <div className="crumb">學生</div>
      <h1>我的課程</h1>
      <p className="left">
        只會列出你有修、而且老師已經發布的課程。
        {quota && <>今天還能問 <span className="num">{quota.remaining}</span> 題。</>}
      </p>
      <div className="cards">
        {courses.length ? courses.map((c) => (
          <Link key={c.id} href={`/courses/${c.id}`} className="card" style={{ color: 'inherit', textDecoration: 'none' }}>
            <h3>{c.title}</h3>
            <p>{c.description}</p>
            <p style={{ marginTop: 14 }}>{(c.videos || []).filter((v) => v.status === 'completed').length} 支影片可提問</p>
          </Link>
        )) : <p className="empty">目前沒有可看的課程。請老師用你的 Email（{me.email}）把你加進課程。</p>}
      </div>
    </>
  );
}

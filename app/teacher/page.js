'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase, api } from '@/lib/supabaseClient';
import { useProfile } from '@/lib/useProfile';

export default function TeacherHome() {
  const me = useProfile('teacher');
  const [courses, setCourses] = useState(null);
  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    const { data } = await supabase.from('courses')
      .select('id, title, description, status, videos(id), enrollments(student_id)')
      .eq('teacher_id', me.id).order('created_at');
    setCourses(data || []);
  }
  useEffect(() => { if (me) load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [me]);

  async function create(e) {
    e.preventDefault();
    setErr(''); setBusy(true);
    try {
      await api('/api/courses', { method: 'POST', body: { title, description: desc } });
      setTitle(''); setDesc('');
      await load();
    } catch (e2) { setErr(e2.message); } finally { setBusy(false); }
  }

  if (!me || !courses) return <p className="loading">載入中…</p>;
  return (
    <>
      <div className="crumb">老師</div>
      <h1>我的課程</h1>
      <div className="cards">
        {courses.map((c) => (
          <Link key={c.id} href={`/teacher/courses/${c.id}`} className="card" style={{ color: 'inherit', textDecoration: 'none' }}>
            <h3>{c.title}</h3>
            <p>{c.description}</p>
            <p style={{ marginTop: 14 }}>
              <span className={`tag ${c.status === 'published' ? 't-ok' : 't-q'}`}>{c.status === 'published' ? '已發布' : '草稿'}</span>
              {' '}· {c.videos?.length || 0} 支影片 · {c.enrollments?.length || 0} 位學生
            </p>
          </Link>
        ))}
        <form className="card" onSubmit={create}>
          <h3>新增課程</h3>
          <div className="field"><input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="課程名稱" aria-label="課程名稱" /></div>
          <div className="field"><input value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="簡短說明（選填）" aria-label="課程說明" /></div>
          <div className="err">{err}</div>
          <button className="pri" disabled={busy || !title.trim()}>{busy ? '建立中…' : '建立課程'}</button>
        </form>
      </div>
    </>
  );
}

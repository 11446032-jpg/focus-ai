'use client';
import { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabaseClient';
import { useProfile } from '@/lib/useProfile';
import VideoCard from '@/components/VideoCard';

export default function VideoLibrary() {
  const me = useProfile('student');
  const [data, setData] = useState(null);
  const [course, setCourse] = useState('all');
  const [kw, setKw] = useState('');

  useEffect(() => {
    if (!me) return;
    (async () => {
      const [{ data: courses }, { data: qs }] = await Promise.all([
        supabase.from('courses').select('id, title, videos(id, course_id, youtube_id, title, duration_sec, status, created_at)').order('created_at'),
        supabase.from('questions').select('sources').eq('student_id', me.id),
      ]);
      // 每支影片被自己的提問引用過幾次
      const asked = {};
      (qs || []).forEach((q) => new Set((q.sources || []).map((s) => s.video_id)).forEach((v) => { asked[v] = (asked[v] || 0) + 1; }));
      const videos = (courses || []).flatMap((c) => (c.videos || []).filter((v) => v.status === 'completed').map((v) => ({ ...v, course: c })));
      setData({ courses: courses || [], videos, asked });
    })();
  }, [me]);

  const list = useMemo(() => {
    if (!data) return [];
    const k = kw.trim().toLowerCase();
    return data.videos.filter((v) => (course === 'all' || v.course_id === course) && (!k || (v.title || '').toLowerCase().includes(k)));
  }, [data, course, kw]);

  if (!me || !data) return <p className="loading">載入中…</p>;
  return (
    <>
      <div className="crumb">學生 · 影片庫</div>
      <h1>影片庫</h1>
      <p className="left">你修的課程裡，所有已經可以提問的影片。點影片會回到課程頁播放。</p>

      <div className="tools">
        <input type="search" placeholder="搜尋影片標題" value={kw} onChange={(e) => setKw(e.target.value)} aria-label="搜尋影片標題" />
        <select value={course} onChange={(e) => setCourse(e.target.value)} aria-label="篩選課程">
          <option value="all">全部課程</option>
          {data.courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
        </select>
        <span className="count">共 {list.length} 支</span>
      </div>

      {list.length ? (
        <div className="vgrid">{list.map((v) => <VideoCard key={v.id} v={v} asked={data.asked[v.id]} />)}</div>
      ) : (
        <p className="empty">{data.videos.length ? '找不到符合的影片。' : '老師還沒有上傳可提問的影片。'}</p>
      )}
    </>
  );
}

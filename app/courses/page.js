'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase, api } from '@/lib/supabaseClient';
import { useProfile } from '@/lib/useProfile';
import { practiceInfo, dayLabel, timeOf } from '@/lib/studentData';
import VideoCard from '@/components/VideoCard';

function Stat({ k, v, s, c }) {
  return (
    <div className={`stat c-${c}`}>
      <div className="k">{k}</div>
      <div className="v">{v}</div>
      <div className="s">{s}</div>
    </div>
  );
}

export default function Overview() {
  const me = useProfile('student');
  const [d, setD] = useState(null);

  useEffect(() => {
    if (!me) return;
    (async () => {
      // RLS 只會回傳「有修而且已發布」的課程，以及自己的提問
      const [{ data: courses }, { data: qs }, quota] = await Promise.all([
        supabase.from('courses').select('id, title, description, videos(id, course_id, youtube_id, title, duration_sec, status)').order('created_at'),
        supabase.from('questions').select('id, course_id, question, status, practice, created_at').eq('student_id', me.id).order('created_at', { ascending: false }),
        api('/api/ask').catch(() => null),
      ]);
      setD({ courses: courses || [], qs: qs || [], quota });
    })();
  }, [me]);

  if (!me || !d) return <p className="loading">載入中…</p>;
  const { courses, qs, quota } = d;

  const done = qs.map((q) => practiceInfo(q.practice)).filter((p) => p?.kind === 'done');
  const right = done.reduce((a, p) => a + p.right, 0);
  const total = done.reduce((a, p) => a + p.total, 0);
  const rate = total ? Math.round((right / total) * 100) : null;
  const later = qs.filter((q) => q.practice === 'later');
  const videos = courses.flatMap((c) => (c.videos || []).filter((v) => v.status === 'completed').map((v) => ({ ...v, course: c })));
  const courseTitle = (id) => courses.find((c) => c.id === id)?.title || '';
  const hour = new Date().getHours();
  const hi = hour < 11 ? '早安' : hour < 18 ? '午安' : '晚安';

  return (
    <>
      <div className="crumb">學生 · 總覽</div>
      <h1>{hi}，{me.name || '同學'}</h1>
      <p className="left">回到課程繼續看影片，或查看你的提問紀錄和模擬題成績。</p>

      <div className="stats">
        <Stat c="acc" k="今天還能問" v={quota ? quota.remaining : '–'} s={quota ? `每天 ${quota.limit} 題，隔天重新計算` : ''} />
        <Stat c="teal" k="累計提問" v={qs.length} s={`${qs.filter((q) => q.status === 'answered').length} 題有找到影片片段`} />
        <Stat c="ink" k="模擬題正確率" v={rate === null ? '–' : `${rate}%`} s={done.length ? `完成 ${done.length} 回，答對 ${right} / ${total} 題` : '還沒做過模擬題'} />
        <Stat c="warn" k="保留待練" v={later.length} s="選了「先保留」的觀念" />
      </div>

      <h2 className="sec">我的課程</h2>
      {courses.length ? (
        <div className="cards">
          {courses.map((c) => {
            const n = (c.videos || []).filter((v) => v.status === 'completed').length;
            const asked = qs.filter((q) => q.course_id === c.id).length;
            return (
              <Link key={c.id} href={`/courses/${c.id}`} className="card ccard">
                <h3>{c.title}</h3>
                <p>{c.description}</p>
                <div className="cmeta"><span>{n} 支影片可提問</span><span>你問過 {asked} 題</span></div>
                <span className="go">進入課程 →</span>
              </Link>
            );
          })}
        </div>
      ) : (
        <p className="empty">目前沒有可看的課程。請老師用你的 Email（{me.email}）把你加進課程。</p>
      )}

      <div className="two">
        <section className="panel">
          <h2>最近的提問 <Link href="/courses/history">全部紀錄 →</Link></h2>
          {qs.length ? (
            <ul className="rows">
              {qs.slice(0, 5).map((q) => (
                <li key={q.id}>
                  <div className="rtext">
                    <b>{q.question}</b>
                    <small>{courseTitle(q.course_id)} · {dayLabel(q.created_at)} {timeOf(q.created_at)}</small>
                  </div>
                  <span className={`tag ${q.status === 'answered' ? 't-ok' : 't-run'}`}>{q.status === 'answered' ? '有回答' : '影片沒講到'}</span>
                </li>
              ))}
            </ul>
          ) : <p className="empty">還沒有提問。進入課程，問一題影片講過的內容試試看。</p>}
        </section>

        <section className="panel">
          <h2>待練習 <Link href="/courses/quizzes">模擬題紀錄 →</Link></h2>
          {later.length ? (
            <ul className="rows">
              {later.slice(0, 5).map((q) => (
                <li key={q.id}>
                  <div className="rtext">
                    <b>{q.question}</b>
                    <small>{courseTitle(q.course_id)} · {dayLabel(q.created_at)}</small>
                  </div>
                  <Link className="btnlink sm" href={`/courses/quizzes?open=${q.id}`}>去練習</Link>
                </li>
              ))}
            </ul>
          ) : <p className="empty">目前沒有保留的觀念。AI 回答後選「先保留」，就會出現在這裡。</p>}
        </section>
      </div>

      {videos.length > 0 && (
        <>
          <h2 className="sec">影片庫 <Link href="/courses/videos">看全部 →</Link></h2>
          <div className="vgrid">{videos.slice(0, 4).map((v) => <VideoCard key={v.id} v={v} />)}</div>
        </>
      )}
    </>
  );
}

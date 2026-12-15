'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabaseClient';
import { useProfile } from '@/lib/useProfile';
import { mmss } from '@/lib/youtube';
import { practiceInfo, dayLabel, timeOf, jumpHref, shortTitle } from '@/lib/studentData';

const FILTERS = [
  { id: 'all', label: '全部' },
  { id: 'answered', label: '有回答' },
  { id: 'no_evidence', label: '影片沒講到' },
];

export default function History() {
  const me = useProfile('student');
  const [data, setData] = useState(null);
  const [course, setCourse] = useState('all');
  const [status, setStatus] = useState('all');
  const [kw, setKw] = useState('');

  useEffect(() => {
    if (!me) return;
    (async () => {
      const [{ data: courses }, { data: qs }] = await Promise.all([
        supabase.from('courses').select('id, title').order('created_at'),
        supabase.from('questions').select('id, course_id, question, answer, status, sources, practice, created_at')
          .eq('student_id', me.id).order('created_at', { ascending: false }),
      ]);
      setData({ courses: courses || [], qs: qs || [] });
    })();
  }, [me]);

  const groups = useMemo(() => {
    if (!data) return [];
    const k = kw.trim().toLowerCase();
    const rows = data.qs.filter((q) => (course === 'all' || q.course_id === course)
      && (status === 'all' || q.status === status)
      && (!k || `${q.question} ${q.answer}`.toLowerCase().includes(k)));
    const out = [];
    rows.forEach((q) => {
      const day = dayLabel(q.created_at);
      if (!out.length || out[out.length - 1].day !== day) out.push({ day, rows: [] });
      out[out.length - 1].rows.push(q);
    });
    return out;
  }, [data, course, status, kw]);

  if (!me || !data) return <p className="loading">載入中…</p>;
  const courseTitle = (id) => data.courses.find((c) => c.id === id)?.title || '';
  const shown = groups.reduce((a, g) => a + g.rows.length, 0);

  return (
    <>
      <div className="crumb">學生 · 問答紀錄</div>
      <h1>問答紀錄</h1>
      <p className="left">你問過的每一題和 AI 的回答。點時間點會回到課程，直接播放講解的那一段。</p>

      <div className="tools">
        <input type="search" placeholder="搜尋問題或回答" value={kw} onChange={(e) => setKw(e.target.value)} aria-label="搜尋問題或回答" />
        <select value={course} onChange={(e) => setCourse(e.target.value)} aria-label="篩選課程">
          <option value="all">全部課程</option>
          {data.courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
        </select>
        <div className="chips" role="group" aria-label="篩選回答結果">
          {FILTERS.map((f) => (
            <button key={f.id} className={status === f.id ? 'on' : ''} aria-pressed={status === f.id} onClick={() => setStatus(f.id)}>{f.label}</button>
          ))}
        </div>
        <span className="count">共 {shown} 題</span>
      </div>

      {!data.qs.length && <p className="empty">還沒有提問紀錄。進入課程，問一題影片講過的內容試試看。</p>}
      {data.qs.length > 0 && !shown && <p className="empty">沒有符合條件的提問。</p>}

      {groups.map((g) => (
        <section key={g.day}>
          <div className="day">{g.day}</div>
          {g.rows.map((q) => {
            const p = practiceInfo(q.practice);
            return (
              <article key={q.id} className="hitem">
                <div className="hhead">
                  <div>
                    <div className="hq">{q.question}</div>
                    <div className="hmeta">{courseTitle(q.course_id)} · {timeOf(q.created_at)}</div>
                  </div>
                  <div className="htags">
                    <span className={`tag ${q.status === 'answered' ? 't-ok' : 't-run'}`}>{q.status === 'answered' ? '有回答' : '影片沒講到'}</span>
                    {p && <span className={`tag ${p.cls}`}>模擬題：{p.label}{p.kind === 'done' ? ` ${p.right}/${p.total}` : ''}</span>}
                  </div>
                </div>
                {q.answer && (
                  <details>
                    <summary>看 AI 的回答</summary>
                    <p className="hans">{q.answer}</p>
                  </details>
                )}
                {q.status === 'answered' && (q.sources || []).length > 0 && (
                  <div className="hsrc">
                    {(q.sources || []).map((s, i) => (
                      <Link key={i} className="src" href={jumpHref(q.course_id, s.video_id, s.start_sec)}>
                        [{i + 1}] {shortTitle(s.title)} {mmss(s.start_sec)}
                      </Link>
                    ))}
                  </div>
                )}
              </article>
            );
          })}
        </section>
      ))}
    </>
  );
}

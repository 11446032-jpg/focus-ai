'use client';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase, api } from '@/lib/supabaseClient';
import { useProfile } from '@/lib/useProfile';
import { practiceInfo, dayLabel, timeOf, jumpHref, shortTitle } from '@/lib/studentData';
import QuizCard from '@/components/QuizCard';

const TABS = [
  { id: 'all', label: '全部' },
  { id: 'done', label: '已完成' },
  { id: 'later', label: '保留中' },
  { id: 'incomplete', label: '未完成' },
];

export default function QuizRecords() {
  const me = useProfile('student');
  const router = useRouter();
  const [data, setData] = useState(null);
  const [tab, setTab] = useState('all');
  const [openId, setOpenId] = useState(null);
  const [quiz, setQuiz] = useState(null); // null = 出題中；{ items } 或 { err }
  const current = useRef(null);
  const autoOpened = useRef(false);

  useEffect(() => {
    if (!me) return;
    (async () => {
      const [{ data: courses }, { data: qs }] = await Promise.all([
        supabase.from('courses').select('id, title').order('created_at'),
        supabase.from('questions').select('id, course_id, question, practice, sources, created_at')
          .eq('student_id', me.id).not('practice', 'is', null).order('created_at', { ascending: false }),
      ]);
      const rows = (qs || []).map((q) => ({ ...q, p: practiceInfo(q.practice) })).filter((q) => q.p && q.p.kind !== 'no');
      setData({ courses: courses || [], rows });
    })();
  }, [me]);

  const list = useMemo(() => (data ? data.rows.filter((q) => tab === 'all' || q.p.kind === tab || (tab === 'incomplete' && q.p.kind === 'quiz')) : []), [data, tab]);

  // 影片 id → 標題（給「回去看」按鈕用）
  const titles = useMemo(() => {
    const m = {};
    (data?.rows || []).forEach((q) => (q.sources || []).forEach((s) => { if (s.title) m[s.video_id] = shortTitle(s.title); }));
    return m;
  }, [data]);

  // 打開或收起一筆紀錄的題目。第一次打開舊紀錄時才會請 AI 出題，之後都用存好的題目
  async function toggle(q) {
    if (current.current === q.id) { current.current = null; setOpenId(null); return; }
    current.current = q.id;
    setOpenId(q.id);
    setQuiz(null);
    try {
      const r = await api('/api/quiz', { method: 'POST', body: { questionIds: [q.id], reuse: true } });
      if (current.current === q.id) setQuiz({ items: r.items });
    } catch (e) {
      if (current.current === q.id) setQuiz({ err: e.message });
    }
  }

  // 從總覽頁的「去練習」進來：?open=提問id，直接打開那一筆
  useEffect(() => {
    if (!data || autoOpened.current) return;
    autoOpened.current = true;
    const id = new URLSearchParams(window.location.search).get('open');
    const q = id && data.rows.find((x) => x.id === id);
    if (q) toggle(q);
  }, [data]); // eslint-disable-line react-hooks/exhaustive-deps

  // 按「關閉」：有作答就更新紀錄（答完記分數，沒答完記未完成）
  async function closeQuiz(q, reason, r) {
    current.current = null;
    setOpenId(null);
    if (!r.answered) return;
    const practice = reason === 'done' ? `done ${r.right}/${r.total}` : `incomplete ${r.answered}/${r.total}`;
    setData((d) => ({ ...d, rows: d.rows.map((x) => (x.id === q.id ? { ...x, practice, p: practiceInfo(practice) } : x)) }));
    await api(`/api/questions/${q.id}`, { method: 'PATCH', body: { practice } }).catch(() => {});
  }

  if (!me || !data) return <p className="loading">載入中…</p>;
  const courseTitle = (id) => data.courses.find((c) => c.id === id)?.title || '';
  const done = data.rows.filter((q) => q.p.kind === 'done');
  const right = done.reduce((a, q) => a + q.p.right, 0);
  const total = done.reduce((a, q) => a + q.p.total, 0);
  const count = (k) => data.rows.filter((q) => q.p.kind === k).length;

  return (
    <>
      <div className="crumb">學生 · 模擬題紀錄</div>
      <h1>模擬題紀錄</h1>
      <p className="left">每一筆都可以隨時打開題目重新作答，沒有時間限制。答完按「關閉」會更新這筆的成績。</p>

      <div className="stats">
        <div className="stat c-teal"><div className="k">完成回數</div><div className="v">{done.length}</div><div className="s">全部答完的模擬題</div></div>
        <div className="stat c-ink"><div className="k">正確率</div><div className="v">{total ? `${Math.round((right / total) * 100)}%` : '–'}</div><div className="s">答對 {right} / {total} 題</div></div>
        <div className="stat c-warn"><div className="k">保留中</div><div className="v">{count('later')}</div><div className="s">之後再出題的觀念</div></div>
        <div className="stat c-acc"><div className="k">未完成</div><div className="v">{count('incomplete') + count('quiz')}</div><div className="s">還沒答完的模擬題</div></div>
      </div>

      <div className="tools">
        <div className="chips" role="group" aria-label="篩選狀態">
          {TABS.map((t) => (
            <button key={t.id} className={tab === t.id ? 'on' : ''} aria-pressed={tab === t.id} onClick={() => setTab(t.id)}>{t.label}</button>
          ))}
        </div>
        <span className="count">共 {list.length} 筆</span>
      </div>

      {list.length ? (
        <div className="qtable">
          {list.map((q) => {
            const pct = q.p.kind === 'done' ? q.p.right / q.p.total : q.p.kind === 'incomplete' ? q.p.answered / q.p.total : 0;
            const isOpen = openId === q.id;
            return (
              <Fragment key={q.id}>
                <div className={`qrow${isOpen ? ' open' : ''}`}>
                  <div className="qmain">
                    <b>{q.question}</b>
                    <small>{courseTitle(q.course_id)} · {dayLabel(q.created_at)} {timeOf(q.created_at)}</small>
                  </div>
                  <div className="score">
                    {q.p.kind === 'done' || q.p.kind === 'incomplete' ? (
                      <>
                        <div className={`b ${q.p.kind}`}><i style={{ width: `${pct * 100}%` }} /></div>
                        <b>{q.p.kind === 'done' ? `${q.p.right}/${q.p.total}` : `作答 ${q.p.answered}/${q.p.total}`}</b>
                      </>
                    ) : <span className="quiet">尚未作答</span>}
                  </div>
                  <div className="qact">
                    <span className={`tag ${q.p.cls}`}>{q.p.label}</span>
                    <button className={`sm${isOpen ? '' : ' pri'}`} aria-expanded={isOpen} onClick={() => toggle(q)}>
                      {isOpen ? '收起題目' : q.p.kind === 'done' ? '再練一次' : '打開題目'}
                    </button>
                  </div>
                </div>
                {isOpen && (
                  <div className="qopen">
                    {!quiz && <p className="loading">正在準備題目…第一次打開較舊的紀錄要請 AI 出題，大約 10 秒。</p>}
                    {quiz?.err && <p className="err">{quiz.err}</p>}
                    {quiz?.items && (
                      <QuizCard
                        key={q.id}
                        timed={false}
                        items={quiz.items}
                        titleOf={(vid) => titles[vid] || '影片'}
                        onJump={(vid, sec) => router.push(jumpHref(q.course_id, vid, sec))}
                        onClose={(reason, r) => closeQuiz(q, reason, r)}
                      />
                    )}
                  </div>
                )}
              </Fragment>
            );
          })}
        </div>
      ) : (
        <p className="empty">{data.rows.length ? '這個分類沒有紀錄。' : '還沒有模擬題紀錄。AI 回答後按「好」，就會幫你出題。'}</p>
      )}
    </>
  );
}

'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabaseClient';
import { useProfile } from '@/lib/useProfile';
import { practiceInfo, dayLabel, timeOf } from '@/lib/studentData';

const TABS = [
  { id: 'all', label: '全部' },
  { id: 'done', label: '已完成' },
  { id: 'later', label: '保留中' },
  { id: 'incomplete', label: '未完成' },
];

export default function QuizRecords() {
  const me = useProfile('student');
  const [data, setData] = useState(null);
  const [tab, setTab] = useState('all');

  useEffect(() => {
    if (!me) return;
    (async () => {
      const [{ data: courses }, { data: qs }] = await Promise.all([
        supabase.from('courses').select('id, title').order('created_at'),
        supabase.from('questions').select('id, course_id, question, practice, created_at')
          .eq('student_id', me.id).not('practice', 'is', null).order('created_at', { ascending: false }),
      ]);
      const rows = (qs || []).map((q) => ({ ...q, p: practiceInfo(q.practice) })).filter((q) => q.p && q.p.kind !== 'no');
      setData({ courses: courses || [], rows });
    })();
  }, [me]);

  const list = useMemo(() => (data ? data.rows.filter((q) => tab === 'all' || q.p.kind === tab) : []), [data, tab]);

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
      <p className="left">每次 AI 依影片片段幫你出的模擬題成績，以及先保留、還沒練習的觀念。</p>

      <div className="stats">
        <div className="stat c-teal"><div className="k">完成回數</div><div className="v">{done.length}</div><div className="s">做完並關閉的模擬題</div></div>
        <div className="stat c-ink"><div className="k">正確率</div><div className="v">{total ? `${Math.round((right / total) * 100)}%` : '–'}</div><div className="s">答對 {right} / {total} 題</div></div>
        <div className="stat c-warn"><div className="k">保留中</div><div className="v">{count('later')}</div><div className="s">之後再出題的觀念</div></div>
        <div className="stat c-acc"><div className="k">未完成</div><div className="v">{count('incomplete')}</div><div className="s">5 分鐘沒作答自動關閉</div></div>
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
        <div className="qtable" role="table" aria-label="模擬題紀錄">
          {list.map((q) => {
            const pct = q.p.kind === 'done' ? q.p.right / q.p.total : q.p.kind === 'incomplete' ? q.p.answered / q.p.total : 0;
            return (
              <div key={q.id} className="qrow" role="row">
                <div className="qmain" role="cell">
                  <b>{q.question}</b>
                  <small>{courseTitle(q.course_id)} · {dayLabel(q.created_at)} {timeOf(q.created_at)}</small>
                </div>
                <div className="score" role="cell">
                  {q.p.kind === 'done' || q.p.kind === 'incomplete' ? (
                    <>
                      <div className={`b ${q.p.kind}`}><i style={{ width: `${pct * 100}%` }} /></div>
                      <b>{q.p.kind === 'done' ? `${q.p.right}/${q.p.total}` : `作答 ${q.p.answered}/${q.p.total}`}</b>
                    </>
                  ) : <span className="quiet">尚未作答</span>}
                </div>
                <div className="qact" role="cell">
                  <span className={`tag ${q.p.cls}`}>{q.p.label}</span>
                  {q.p.kind !== 'done' && <Link className="btnlink sm" href={`/courses/${q.course_id}`}>去練習</Link>}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <p className="empty">{data.rows.length ? '這個分類沒有紀錄。' : '還沒有模擬題紀錄。AI 回答後按「好」，就會幫你出題。'}</p>
      )}
    </>
  );
}

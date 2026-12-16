'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/supabaseClient';
import { useProfile } from '@/lib/useProfile';
import { dueLabel, isPastDue, isLate, pct } from '@/lib/assignView';
import '@/components/assign.css';

const TABS = [
  { id: 'todo', label: '待繳' },
  { id: 'done', label: '已繳' },
  { id: 'all', label: '全部' },
];

// 學生：老師出的作業列表
export default function Assignments() {
  const me = useProfile('student');
  const [list, setList] = useState(null);
  const [err, setErr] = useState('');
  const [tab, setTab] = useState('todo');

  useEffect(() => {
    if (!me) return;
    api('/api/assignments').then((r) => setList(r.items)).catch((e) => setErr(e.message));
  }, [me]);

  const shown = useMemo(() => (list || []).filter((a) => tab === 'all' || (tab === 'done' ? !!a.submission : !a.submission)), [list, tab]);

  if (err) return <p className="err">{err}</p>;
  if (!me || !list) return <p className="loading">載入中…</p>;
  const done = list.filter((a) => a.submission);
  const todo = list.filter((a) => !a.submission);
  const avg = done.length ? Math.round(done.reduce((t, a) => t + pct(a.submission.score, a.submission.total), 0) / done.length) : null;

  return (
    <>
      <div className="crumb">學生 · 作業</div>
      <h1>作業</h1>
      <p className="left">老師出的作業。每份作業只能繳交一次，繳交後會馬上看到分數、正確答案和解析。</p>

      <div className="as-stats">
        <div className="as-stat" style={{ '--bar': 'var(--acc)' }}><div className="k">待繳</div><div className="v">{todo.length}</div><div className="s">{todo.filter((a) => isPastDue(a.due_at)).length} 份已經過了截止時間</div></div>
        <div className="as-stat"><div className="k">已繳</div><div className="v">{done.length}</div><div className="s">共 {list.length} 份作業</div></div>
        <div className="as-stat" style={{ '--bar': 'var(--ink)' }}><div className="k">平均分數</div><div className="v">{avg === null ? '–' : `${avg}%`}</div><div className="s">已繳作業的平均</div></div>
      </div>

      <div className="tools">
        <div className="chips" role="group" aria-label="篩選作業">
          {TABS.map((t) => <button key={t.id} className={tab === t.id ? 'on' : ''} aria-pressed={tab === t.id} onClick={() => setTab(t.id)}>{t.label}</button>)}
        </div>
        <span className="count">共 {shown.length} 份</span>
      </div>

      {shown.length ? (
        <div className="as-list">
          {shown.map((a) => {
            const s = a.submission;
            return (
              <div className="as-item" key={a.id}>
                <div>
                  <div className="t">{a.title}</div>
                  <div className="m">{a.course_title} · {a.count} 題 · {dueLabel(a.due_at)}</div>
                </div>
                <div className="r">
                  {s ? <span className="tag t-ok">已繳 {s.score}/{s.total}{isLate(s, a.due_at) ? '（遲交）' : ''}</span>
                    : isPastDue(a.due_at) ? <span className="tag t-bad">已截止，還沒繳</span>
                    : <span className="tag t-run">待繳</span>}
                  <Link className={`btnlink${s ? '' : ' pri'}`} href={`/courses/assignments/${a.id}`}>{s ? '看結果' : '開始作答'}</Link>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <p className="empty">{list.length ? (tab === 'todo' ? '作業都繳完了。' : '這個分類沒有作業。') : '老師還沒有出作業。'}</p>
      )}
    </>
  );
}

'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { api } from '@/lib/supabaseClient';
import { useProfile } from '@/lib/useProfile';
import { mmss } from '@/lib/youtube';
import { jumpHref } from '@/lib/studentData';
import { LETTERS, dueLabel, fmtTime, isPastDue, isLate, pct } from '@/lib/assignView';
import '@/components/assign.css';

// 學生寫作業：全部作答完才能繳交；繳交後顯示分數、正確答案和解析
export default function DoAssignment() {
  const { id } = useParams();
  const me = useProfile('student');
  const [d, setD] = useState(null);
  const [picked, setPicked] = useState([]);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!me) return;
    api(`/api/assignments/${id}`)
      .then((r) => { setD(r); setPicked(r.answers || r.items.map(() => null)); })
      .catch((e) => setErr(e.message));
  }, [me, id]);

  if (err && !d) return <p className="empty">{err} <Link href="/courses/assignments" className="link">回作業列表</Link></p>;
  if (!me || !d) return <p className="loading">載入中…</p>;

  const a = d.assignment;
  const sub = d.submission;
  const answered = picked.filter((x) => x !== null).length;

  async function submit() {
    if (!window.confirm('繳交後就不能修改答案，確定要繳交嗎？')) return;
    setBusy(true); setErr('');
    try {
      const r = await api(`/api/assignments/${id}/submit`, { method: 'POST', body: { answers: picked } });
      setD(r); setPicked(r.answers);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  }

  return (
    <>
      <div className="crumb"><Link href="/courses/assignments" className="link">作業</Link> / {d.course.title}</div>
      <h1>{a.title}</h1>
      <p className="left">{d.course.title} · {d.items.length} 題 · {dueLabel(a.due_at)}{a.description ? ` · ${a.description}` : ''}</p>

      {sub && (
        <div className="as-result">
          <div>
            <div className="as-big num">{sub.score} / {sub.total}</div>
            <div className="left" style={{ margin: 0 }}>答對率 {pct(sub.score, sub.total)}% · {fmtTime(sub.submitted_at)} 繳交{isLate(sub, a.due_at) ? '（遲交）' : ''}</div>
          </div>
          <Link className="btnlink" href="/courses/assignments">回作業列表</Link>
        </div>
      )}
      {!sub && isPastDue(a.due_at) && <p className="as-warn">已經過了截止時間，現在繳交會標記為「遲交」。</p>}

      <div className="as-paper">
        {d.items.map((x, k) => (
          <div className="as-q" key={k}>
            <p className="as-qt"><b>{k + 1}.</b> {x.question}</p>
            <div className="as-choices">
              {x.options.map((o, j) => {
                let cls = '';
                if (sub) { if (j === x.answer) cls = 'ok'; else if (j === picked[k]) cls = 'bad'; } else if (picked[k] === j) cls = 'sel';
                return (
                  <button key={j} type="button" className={`as-choice ${cls}`} disabled={!!sub} aria-pressed={picked[k] === j}
                    onClick={() => setPicked((p) => p.map((v, i) => (i === k ? j : v)))}>
                    <span className="as-letter">{LETTERS[j]}</span>{o}
                  </button>
                );
              })}
            </div>
            {sub && (
              <p className="as-fb">
                {picked[k] === x.answer ? '答對了。' : `答錯了，正確答案是 ${LETTERS[x.answer]}。`}{x.explanation}
                {x.video_id && <> <Link className="src" href={jumpHref(d.course.id, x.video_id, x.start_sec)}>回去看影片 {mmss(x.start_sec)}</Link></>}
              </p>
            )}
          </div>
        ))}
      </div>

      {!sub && (
        <div className="as-submitbar">
          <span className="num">已作答 {answered} / {d.items.length}{answered < d.items.length ? '，全部答完才能繳交' : ''}</span>
          {err && <span className="err">{err}</span>}
          <button className="pri" disabled={busy || answered < d.items.length} onClick={submit}>{busy ? '繳交中…' : '繳交作業'}</button>
        </div>
      )}
    </>
  );
}

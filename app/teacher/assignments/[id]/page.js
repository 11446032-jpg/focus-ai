'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { api } from '@/lib/supabaseClient';
import { useProfile } from '@/lib/useProfile';
import { LETTERS, dueLabel, fmtTime, isLate, pct } from '@/lib/assignView';
import '@/components/assign.css';

function Stat({ k, v, s, bar }) {
  return <div className="as-stat" style={bar ? { '--bar': bar } : undefined}><div className="k">{k}</div><div className="v">{v}</div><div className="s">{s}</div></div>;
}

// 老師看作業結果：繳交狀況、平均分數、每題選項比例與答對率、每位學生的成績
export default function AssignmentResult() {
  const { id } = useParams();
  const router = useRouter();
  const me = useProfile('teacher');
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!me) return;
    api(`/api/assignments/${id}`).then(setD).catch((e) => setErr(e.message));
  }, [me, id]);

  if (err) return <p className="empty">{err} <Link className="link" href="/teacher">回我的課程</Link></p>;
  if (!me || !d) return <p className="loading">載入中…</p>;

  const a = d.assignment;
  const done = d.students.filter((s) => s.sub);
  const scores = done.map((s) => pct(s.sub.score, s.sub.total));
  const avg = scores.length ? Math.round(scores.reduce((t, x) => t + x, 0) / scores.length) : null;
  const allRight = d.per.reduce((t, p) => t + p.right, 0);
  const allN = d.per.reduce((t, p) => t + p.n, 0);
  const late = done.filter((s) => isLate(s.sub, a.due_at)).length;
  const rows = [...d.students].sort((x, y) => {
    if (!!x.sub !== !!y.sub) return x.sub ? -1 : 1;
    if (x.sub && y.sub) return y.sub.score / y.sub.total - x.sub.score / x.sub.total;
    return (x.name || x.email).localeCompare(y.name || y.email);
  });

  async function del() {
    if (!window.confirm(`確定刪除「${a.title}」？學生的繳交紀錄會一起刪除，無法復原。`)) return;
    try { await api(`/api/assignments/${id}`, { method: 'DELETE' }); router.replace(`/teacher/courses/${d.course.id}`); }
    catch (e) { setErr(e.message); }
  }

  return (
    <>
      <div className="crumb">
        <Link href="/teacher" className="link">我的課程</Link> / <Link href={`/teacher/courses/${d.course.id}`} className="link">{d.course.title}</Link> / 作業
      </div>
      <div className="row-actions" style={{ justifyContent: 'space-between' }}>
        <h1>{a.title}</h1>
        <button className="danger" onClick={del}>刪除作業</button>
      </div>
      <p className="left">{a.items.length} 題 · {dueLabel(a.due_at)}{a.description ? ` · ${a.description}` : ''}</p>

      <div className="as-stats">
        <Stat k="已繳交" v={`${done.length} / ${d.students.length}`} s={d.students.length - done.length ? `還有 ${d.students.length - done.length} 人沒繳${late ? `，${late} 人遲交` : ''}` : `全班都繳了${late ? `，${late} 人遲交` : ''}`} />
        <Stat k="平均分數" v={avg === null ? '–' : `${avg}%`} s={scores.length ? `最高 ${Math.max(...scores)}%、最低 ${Math.min(...scores)}%` : '還沒有人繳交'} bar="var(--ink)" />
        <Stat k="全班答對率" v={allN ? `${pct(allRight, allN)}%` : '–'} s={allN ? `${allN} 次作答中答對 ${allRight} 次` : '還沒有人作答'} bar="var(--warn)" />
        <Stat k="最難的一題" v={allN ? `第 ${hardest(d.per) + 1} 題` : '–'} s={allN ? `答對率 ${pct(d.per[hardest(d.per)].right, d.per[hardest(d.per)].n)}%` : '有人作答後才會顯示'} bar="var(--acc)" />
      </div>

      <h2 className="as-h2">每題分析</h2>
      {a.items.map((x, k) => {
        const p = d.per[k];
        const rate = p.n ? pct(p.right, p.n) : null;
        const wrong = p.counts.map((c, j) => [c, j]).filter(([, j]) => j !== x.answer).sort((u, v) => v[0] - u[0])[0];
        return (
          <div className="box as-ana" key={k}>
            <div className="as-anahead">
              <p className="as-qt"><b>{k + 1}.</b> {x.question}</p>
              <span className={`as-rate ${rate === null ? '' : rate >= 70 ? 'hi' : rate >= 40 ? 'mid' : 'lo'}`}>{rate === null ? '尚無作答' : `答對率 ${rate}%`}</span>
            </div>
            {x.options.map((o, j) => {
              const share = p.n ? (p.counts[j] / p.n) * 100 : 0;
              return (
                <div className={`as-bar${j === x.answer ? ' right' : ''}`} key={j}>
                  <span className="as-blabel"><span className="as-letter">{LETTERS[j]}</span><span>{o}</span>{j === x.answer && <em>正確答案</em>}</span>
                  <span className="as-btrack" aria-hidden="true"><i style={{ width: `${share}%` }} /></span>
                  <span className="as-bnum num">{p.counts[j]} 人 · {Math.round(share)}%</span>
                </div>
              );
            })}
            {rate !== null && rate < 50 && wrong && wrong[0] > 0 && (
              <p className="as-hint">超過一半的學生答錯，最多人誤選 {LETTERS[wrong[1]]}，可以考慮上課再講一次這個觀念。</p>
            )}
          </div>
        );
      })}

      <h2 className="as-h2">學生成績</h2>
      <div className="box" style={{ marginBottom: 48 }}>
        {rows.length ? (
          <div className="scroll">
            <table>
              <thead><tr><th>學生</th><th>Email</th><th>分數</th><th>百分比</th><th>繳交時間</th><th>狀態</th></tr></thead>
              <tbody>
                {rows.map((s) => (
                  <tr key={s.id}>
                    <td>{s.name || '（未填姓名）'}</td>
                    <td className="num">{s.email}</td>
                    <td className="num">{s.sub ? `${s.sub.score} / ${s.sub.total}` : '—'}</td>
                    <td className="num">{s.sub ? `${pct(s.sub.score, s.sub.total)}%` : '—'}</td>
                    <td className="num">{s.sub ? fmtTime(s.sub.submitted_at) : '—'}</td>
                    <td>{!s.sub ? <span className="tag t-q">未繳</span> : isLate(s.sub, a.due_at) ? <span className="tag t-run">遲交</span> : <span className="tag t-ok">準時</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="empty">這門課還沒有學生。</p>}
      </div>
    </>
  );
}

// 答對率最低的題目（沒人作答的題目不算）
function hardest(per) {
  let best = 0;
  let rate = 2;
  per.forEach((p, k) => { if (p.n && p.right / p.n < rate) { rate = p.right / p.n; best = k; } });
  return best;
}

'use client';
import { useState } from 'react';
import { api } from '@/lib/supabaseClient';
import { LETTERS } from '@/lib/assignView';
import { mmss } from '@/lib/youtube';
import './assign.css';

const blank = () => ({ question: '', options: ['', '', '', ''], answer: null, explanation: '' });

// 預設截止時間：一週後的 23:59（datetime-local 要用當地時間字串）
function defaultDue() {
  const d = new Date();
  d.setDate(d.getDate() + 7);
  d.setHours(23, 59, 0, 0);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

// 老師出作業：自己打題目，或讓 AI 依影片先出草稿再修改
export default function AssignmentEditor({ courseId, videos, onSaved, onCancel }) {
  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');
  const [due, setDue] = useState(defaultDue);
  const [items, setItems] = useState([blank()]);
  const [vid, setVid] = useState(videos[0]?.id || '');
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');

  const edit = (k, patch) => setItems((xs) => xs.map((x, i) => (i === k ? { ...x, ...patch } : x)));
  const setOpt = (k, j, v) => setItems((xs) => xs.map((x, i) => (i === k ? { ...x, options: x.options.map((o, jj) => (jj === j ? v : o)) } : x)));
  const addOpt = (k) => setItems((xs) => xs.map((x, i) => (i === k ? { ...x, options: [...x.options, ''] } : x)));
  const rmOpt = (k, j) => setItems((xs) => xs.map((x, i) => {
    if (i !== k) return x;
    const answer = x.answer === j ? null : x.answer !== null && x.answer > j ? x.answer - 1 : x.answer;
    return { ...x, options: x.options.filter((_, jj) => jj !== j), answer };
  }));
  const isEmpty = (x) => !x.question.trim() && x.options.every((o) => !o.trim());

  async function aiDraft() {
    setErr(''); setBusy('ai');
    try {
      const r = await api(`/api/courses/${courseId}/assignments/draft`, { method: 'POST', body: { videoId: vid } });
      const drafts = r.items.map((x) => ({
        question: x.question, options: [...x.options], answer: x.answer, explanation: x.explanation || '',
        video_id: x.video_id, start_sec: x.start_sec,
      }));
      setItems((xs) => [...xs.filter((x) => !isEmpty(x)), ...drafts]);
    } catch (e) { setErr(e.message); } finally { setBusy(''); }
  }

  async function save() {
    setErr('');
    if (!title.trim()) { setErr('請輸入作業名稱'); return; }
    const list = items.filter((x) => !isEmpty(x));
    if (!list.length) { setErr('至少要有一題'); return; }
    const out = [];
    for (let k = 0; k < list.length; k += 1) {
      const x = list[k];
      // 拿掉空白選項，並把正確答案的位置一起調整
      const keep = x.options.map((o, j) => [o.trim(), j]).filter(([o]) => o);
      const answer = keep.findIndex(([, j]) => j === x.answer);
      if (!x.question.trim()) { setErr(`第 ${k + 1} 題還沒寫題目`); return; }
      if (keep.length < 2) { setErr(`第 ${k + 1} 題至少要兩個選項`); return; }
      if (answer < 0) { setErr(`第 ${k + 1} 題還沒設定正確答案（點選項左邊的字母）`); return; }
      out.push({ question: x.question.trim(), options: keep.map(([o]) => o), answer, explanation: x.explanation.trim(), video_id: x.video_id, start_sec: x.start_sec });
    }
    setBusy('save');
    try {
      await api(`/api/courses/${courseId}/assignments`, {
        method: 'POST',
        body: { title: title.trim(), description: desc.trim(), dueAt: due ? new Date(due).toISOString() : null, items: out },
      });
      onSaved();
    } catch (e) { setErr(e.message); setBusy(''); }
  }

  return (
    <div className="box as-editor">
      <h2>出新作業</h2>
      <div className="as-fields">
        <label>作業名稱<input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="例如：第 5 週 導數練習" maxLength={100} /></label>
        <label>截止時間<input type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} /></label>
        <label className="wide">說明（選填）<textarea rows={2} value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="例如：看完 5-2 影片後作答，繳交後可以看到解析" maxLength={500} /></label>
      </div>

      {videos.length > 0 && (
        <div className="as-ai">
          <span>AI 出題</span>
          <select value={vid} onChange={(e) => setVid(e.target.value)} aria-label="選擇影片">
            {videos.map((v) => <option key={v.id} value={v.id}>{v.title}</option>)}
          </select>
          <button type="button" onClick={aiDraft} disabled={!!busy || !vid}>{busy === 'ai' ? 'AI 出題中…約 10 秒' : '依這支影片出 3 題草稿'}</button>
        </div>
      )}

      {items.map((x, k) => (
        <div className="as-q" key={k}>
          <div className="as-qhead">
            <b>第 {k + 1} 題</b>
            {items.length > 1 && <button type="button" className="link-btn danger" onClick={() => setItems((xs) => xs.filter((_, i) => i !== k))}>刪除這題</button>}
          </div>
          <textarea rows={2} value={x.question} onChange={(e) => edit(k, { question: e.target.value })} placeholder="題目" aria-label={`第 ${k + 1} 題題目`} />
          <div className="as-opts">
            {x.options.map((o, j) => (
              <div className={`as-opt${x.answer === j ? ' right' : ''}`} key={j}>
                <button type="button" className="as-pick" aria-pressed={x.answer === j} title="設為正確答案" onClick={() => edit(k, { answer: j })}>
                  {x.answer === j ? '✓' : LETTERS[j]}
                </button>
                <input value={o} onChange={(e) => setOpt(k, j, e.target.value)} placeholder={`選項 ${LETTERS[j]}`} aria-label={`第 ${k + 1} 題選項 ${LETTERS[j]}`} />
                {x.options.length > 2 && <button type="button" className="as-x" aria-label={`刪除選項 ${LETTERS[j]}`} onClick={() => rmOpt(k, j)}>×</button>}
              </div>
            ))}
          </div>
          <div className="as-qfoot">
            {x.options.length < 6 && <button type="button" className="link-btn" onClick={() => addOpt(k)}>＋ 新增選項</button>}
            <span>點選項左邊的字母，設定正確答案</span>
            {x.video_id && <span className="as-src">AI 依影片 {mmss(x.start_sec)} 附近出題</span>}
          </div>
          <input value={x.explanation} onChange={(e) => edit(k, { explanation: e.target.value })} placeholder="解析（選填，學生繳交後才看得到）" aria-label={`第 ${k + 1} 題解析`} />
        </div>
      ))}
      <div><button type="button" onClick={() => setItems((xs) => [...xs, blank()])}>＋ 新增一題</button></div>

      {err && <p className="err">{err}</p>}
      <div className="row-actions as-save">
        <button type="button" onClick={onCancel} disabled={busy === 'save'}>取消</button>
        <button type="button" className="pri" onClick={save} disabled={!!busy}>{busy === 'save' ? '發布中…' : `發布作業（${items.filter((x) => !isEmpty(x)).length} 題）`}</button>
      </div>
    </div>
  );
}

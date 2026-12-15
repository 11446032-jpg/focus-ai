'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { supabase, api } from '@/lib/supabaseClient';
import { useProfile } from '@/lib/useProfile';
import { mmss } from '@/lib/youtube';
import Player from '@/components/Player';
import QuizCard from '@/components/QuizCard';

const short = (t) => (t || '').split(/[：:｜|]/)[0].slice(0, 16);
const TIPS = ['這支影片的重點是什麼', '可以舉個例子嗎'];

export default function CoursePage() {
  const { id } = useParams();
  const me = useProfile('student');
  const [course, setCourse] = useState(null);
  const [videos, setVideos] = useState([]);
  const [vid, setVid] = useState(null);
  const [segs, setSegs] = useState([]);
  const [msgs, setMsgs] = useState([]);
  const [saved, setSaved] = useState([]); // 保留的觀念（practice = later 的提問）
  const [quota, setQuota] = useState(null);
  const [q, setQ] = useState('');
  const [err, setErr] = useState('');
  const playerRef = useRef(null);
  const listRef = useRef(null);
  const pendingSeek = useRef(null);

  // 載入課程、影片、保留的觀念、今日額度
  useEffect(() => {
    if (!me) return;
    (async () => {
      const { data: c } = await supabase.from('courses').select('id, title, description').eq('id', id).maybeSingle();
      setCourse(c || false);
      if (!c) return;
      const { data: vs } = await supabase.from('videos').select('*').eq('course_id', id).eq('status', 'completed').order('created_at');
      setVideos(vs || []);
      // 從紀錄頁或影片庫進來：?v=影片&t=秒數，直接切到那支影片並跳到那一秒
      const qp = new URLSearchParams(window.location.search);
      const want = (vs || []).find((v) => v.id === qp.get('v'));
      if (want && qp.get('t')) pendingSeek.current = Number(qp.get('t')) || 0;
      setVid(want?.id || (vs || [])[0]?.id || null);
      const { data: sv } = await supabase.from('questions').select('id, sources').eq('course_id', id).eq('student_id', me.id).eq('practice', 'later');
      setSaved(sv || []);
      try { setQuota(await api('/api/ask')); } catch { /* 略過 */ }
    })();
  }, [me, id]);

  // 換影片時載入那支影片的片段（顯示「正在講」）
  useEffect(() => {
    if (!vid) return;
    supabase.from('segments').select('start_sec, end_sec, text').eq('video_id', vid).order('start_sec')
      .then(({ data }) => setSegs(data || []));
  }, [vid]);

  useEffect(() => { if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight; }, [msgs]);

  const video = videos.find((v) => v.id === vid);
  const titleOf = useCallback((videoId) => short(videos.find((v) => v.id === videoId)?.title), [videos]);
  const push = (m) => setMsgs((ms) => [...ms, { key: Math.random().toString(36).slice(2), ...m }]);
  const update = (key, patch) => setMsgs((ms) => ms.map((m) => (m.key === key ? { ...m, ...patch } : m)));
  const names = (sources) => sources.map((s) => `${short(s.title)} ${mmss(s.start_sec)}`).join('、');

  // 點時間點：同一支影片直接跳；不同影片先切換再跳
  const jump = useCallback((videoId, sec) => {
    if (videoId === vid) playerRef.current?.seek(sec);
    else { pendingSeek.current = sec; setVid(videoId); }
  }, [vid]);
  useEffect(() => {
    if (pendingSeek.current === null) return;
    const sec = pendingSeek.current;
    // 播放器還沒準備好就每 0.3 秒再試一次，最多 10 秒
    let tries = 0;
    const iv = setInterval(() => {
      tries += 1;
      if (playerRef.current?.seek(sec) || tries > 33) { clearInterval(iv); pendingSeek.current = null; }
    }, 300);
    return () => clearInterval(iv);
  }, [vid]);

  // 紅色記號：這支影片被 AI 回答引用過的位置
  const pins = useMemo(() => msgs.filter((m) => m.type === 'ai' && m.row.status === 'answered')
    .flatMap((m) => m.row.sources).filter((s) => s.video_id === vid).map((s) => s.start_sec), [msgs, vid]);

  async function ask(text) {
    const question = text.trim();
    if (!question || question.length > 50) return;
    setErr(''); setQ('');
    push({ type: 'me', text: question });
    const waitKey = Math.random().toString(36).slice(2);
    setMsgs((ms) => [...ms, { key: waitKey, type: 'wait' }]);
    try {
      const r = await api('/api/ask', { method: 'POST', body: { courseId: id, question } });
      setQuota((qq) => ({ ...(qq || { limit: 5 }), remaining: r.remaining }));
      setMsgs((ms) => {
        const rest = ms.filter((m) => m.key !== waitKey);
        const out = [...rest, { key: waitKey, type: 'ai', row: r.question, debug: r.debug, threshold: r.threshold }];
        if (r.question.status === 'answered') out.push({ key: waitKey + 'o', type: 'offer', qids: [r.question.id], label: names(r.question.sources), state: 'ask' });
        return out;
      });
    } catch (e) {
      setMsgs((ms) => ms.filter((m) => m.key !== waitKey));
      setErr(e.message);
    }
  }

  const setPractice = (qids, practice) => Promise.all(qids.map((qid) => api(`/api/questions/${qid}`, { method: 'PATCH', body: { practice } }).catch(() => {})));

  async function startQuiz(qids) {
    const key = Math.random().toString(36).slice(2);
    setMsgs((ms) => [...ms, { key, type: 'info', text: 'AI 正在根據片段出題…' }]);
    setPractice(qids, 'quiz');
    try {
      const r = await api('/api/quiz', { method: 'POST', body: { questionIds: qids } });
      update(key, { type: 'quiz', items: r.items, qids });
    } catch (e) {
      update(key, { type: 'info', text: `出題失敗：${e.message}` });
    }
  }

  async function choose(m, choice) {
    update(m.key, { state: choice });
    if (choice === 'yes') {
      if (m.type === 'endOffer') setSaved((s) => s.filter((x) => !m.qids.includes(x.id)));
      startQuiz(m.qids);
    } else if (choice === 'no') {
      setPractice(m.qids, 'no');
    } else if (choice === 'later' && m.type === 'offer') {
      await setPractice(m.qids, 'later');
      const row = msgs.find((x) => x.type === 'ai' && x.row.id === m.qids[0])?.row;
      if (row) setSaved((s) => [...s, { id: row.id, sources: row.sources }]);
    }
  }

  const closeQuiz = useCallback((m, reason, r) => {
    update(m.key, { type: 'info', text: reason === 'done'
      ? `模擬題已完成並關閉：答對 ${r.right} / ${r.total} 題。`
      : `模擬題 5 分鐘沒有作答，已自動關閉（作答 ${r.answered} / ${r.total} 題，答對 ${r.right} 題）。` });
    setPractice(m.qids, reason === 'done' ? `done ${r.right}/${r.total}` : `incomplete ${r.answered}/${r.total}`);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 影片播完：如果這支影片有保留的觀念，問要不要現在出題
  const onEnded = useCallback((videoId) => {
    const rows = saved.filter((s) => s.sources?.some((x) => x.video_id === videoId));
    if (!rows.length) return;
    setMsgs((ms) => (ms.some((m) => m.type === 'endOffer' && m.videoId === videoId && m.state === 'ask') ? ms
      : [...ms, { key: Math.random().toString(36).slice(2), type: 'endOffer', videoId, qids: rows.map((r) => r.id), label: names(rows.flatMap((r) => r.sources)), state: 'ask' }]));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saved]);

  const savedByVideo = useMemo(() => {
    const g = {};
    for (const s of saved) { const v = s.sources?.[0]?.video_id; if (v) (g[v] = g[v] || []).push(s); }
    return g;
  }, [saved]);

  if (!me || course === null) return <p className="loading">載入中…</p>;
  if (course === false) return <p className="empty">找不到這門課，或你沒有修這門課。<Link href="/courses">回我的課程</Link></p>;
  const left = quota ? quota.remaining : null;
  const outOfQuota = left === 0;

  return (
    <>
      <div className="crumb"><Link href="/courses" className="link">我的課程</Link> / {course.title}</div>
      <div className="course">
        <div>
          {video ? (
            <Player ref={playerRef} video={video} pins={pins} segments={segs} onEnded={onEnded} />
          ) : <p className="empty">老師還沒有加入處理完成的影片。</p>}
          <div className="vlist">
            {videos.map((x) => (
              <button key={x.id} className={x.id === vid ? 'on' : ''} onClick={() => setVid(x.id)}>
                <span>{x.title}</span><span className="num" style={{ color: 'var(--quiet)' }}>{mmss(x.duration_sec)}</span>
              </button>
            ))}
          </div>
          {Object.keys(savedByVideo).length > 0 && (
            <div className="saved">
              <b>保留的觀念</b>
              {Object.entries(savedByVideo).map(([v, rows]) => (
                <div key={v}>
                  <span>{titleOf(v)}：{names(rows.flatMap((r) => r.sources))}</span>
                  <button onClick={() => { setSaved((s) => s.filter((x) => !rows.includes(x))); startQuiz(rows.map((r) => r.id)); }}>現在出題</button>
                </div>
              ))}
            </div>
          )}
        </div>

        <section className="qa" aria-label="AI 問答">
          <header>
            <b>問這門課</b>
            {quota && <span className="left">今天還能問 <span className="num">{left}</span> / {quota.limit} 題</span>}
          </header>
          <div className="msgs" ref={listRef} aria-live="polite">
            {!msgs.length && (
              <div className="ai">
                <p>問我這門課影片講過的內容，我會附上影片時間點。</p>
                <div className="tips">{TIPS.map((t) => <button key={t} onClick={() => ask(t)} disabled={outOfQuota}>{t}</button>)}</div>
              </div>
            )}
            {msgs.map((m) => {
              if (m.type === 'me') return <div key={m.key} className="me">{m.text}</div>;
              if (m.type === 'wait') return <div key={m.key} className="typing">正在搜尋影片片段…</div>;
              if (m.type === 'info') return <div key={m.key} className="typing">{m.text}</div>;
              if (m.type === 'ai') return <AiMsg key={m.key} m={m} onJump={jump} />;
              if (m.type === 'quiz') return <QuizCard key={m.key} items={m.items} titleOf={titleOf} onJump={jump} onClose={(reason, r) => closeQuiz(m, reason, r)} />;
              if (m.type === 'offer' || m.type === 'endOffer') return <Offer key={m.key} m={m} titleOf={titleOf} onChoose={(c) => choose(m, c)} />;
              return null;
            })}
          </div>
          <form className="ask" onSubmit={(e) => { e.preventDefault(); ask(q); }}>
            <div className="row">
              <input value={q} onChange={(e) => setQ(e.target.value)} maxLength={80} autoComplete="off" aria-label="問題"
                placeholder={outOfQuota ? '今天的提問次數已用完' : '輸入問題，50 字以內'} disabled={outOfQuota} />
              <button className="pri" disabled={!q.trim() || q.length > 50 || outOfQuota}>送出</button>
            </div>
            <div className="cnt">
              <span className={q.length > 50 ? 'over' : ''}>{q.length} / 50 字</span>
              <span className="err" style={{ minHeight: 0 }}>{err}</span>
            </div>
          </form>
        </section>
      </div>
    </>
  );
}

function AiMsg({ m, onJump }) {
  const r = m.row;
  const why = m.debug?.length ? (
    <details>
      <summary>看系統怎麼找的</summary>
      <div className="why">
        {m.debug.map((d, i) => (
          <div key={i}>
            <span><span className="num">{mmss(d.start_sec)}</span>：{d.text}…</span>
            <span className="num">{Math.round(d.similarity * 100)}%</span>
            <div className="b" style={{ gridColumn: '1/-1' }}><i style={{ width: `${Math.max(0, d.similarity) * 100}%` }}></i><em style={{ left: `${m.threshold * 100}%` }}></em></div>
          </div>
        ))}
        <span>紅線是門檻 {Math.round(m.threshold * 100)}%，低於門檻的片段不會交給 AI。</span>
      </div>
    </details>
  ) : null;
  if (r.status !== 'answered') return <div className="ai no"><p>{r.answer}</p>{why}</div>;
  return (
    <div className="ai">
      <p>{r.answer}</p>
      <div className="srcs">
        {r.sources.map((s) => (
          <button key={s.n} className="src num" onClick={() => onJump(s.video_id, s.start_sec)}>
            ［{s.ref}］{short(s.title)} {mmss(s.start_sec)}–{mmss(s.end_sec)}
          </button>
        ))}
      </div>
      {why}
    </div>
  );
}

function Offer({ m, titleOf, onChoose }) {
  if (m.type === 'endOffer') {
    if (m.state === 'ask') return (
      <div className="ai offer">
        <p>你看完《{titleOf(m.videoId)}》了。之前保留了這些觀念：{m.label}。要現在出模擬題給你練習嗎？</p>
        <div className="opts"><button className="pri" onClick={() => onChoose('yes')}>好，出題</button><button onClick={() => onChoose('later')}>稍後再說</button></div>
      </div>
    );
    return <div className="typing">{m.state === 'yes' ? '好，題目在下面。' : '好，保留的觀念會留在影片清單下面，隨時可以按「現在出題」。'}</div>;
  }
  if (m.state === 'ask') return (
    <div className="ai offer">
      <p>要不要針對「{m.label}」出幾題模擬題給你練習？</p>
      <div className="opts">
        <button className="pri" onClick={() => onChoose('yes')}>好</button>
        <button onClick={() => onChoose('no')}>不要</button>
        <button onClick={() => onChoose('later')}>先保留，看完整支影片再出</button>
      </div>
    </div>
  );
  return <div className="typing">{m.state === 'yes' ? '好，題目在下面。' : m.state === 'no' ? '好，這次不出題。' : `已保留「${m.label}」，看完這支影片後會提醒你出題。`}</div>;
}

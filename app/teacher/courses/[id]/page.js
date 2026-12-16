'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { supabase, api } from '@/lib/supabaseClient';
import { useProfile } from '@/lib/useProfile';
import { mmss } from '@/lib/youtube';
import AssignmentEditor from '@/components/AssignmentEditor';

const STATUS = {
  queued: <span className="tag t-q">待處理</span>,
  processing: <span className="tag t-run">處理中</span>,
  completed: <span className="tag t-ok">完成</span>,
  failed: <span className="tag t-bad">失敗</span>,
};
const PRACTICE = (p) => {
  if (!p) return '—';
  if (p === 'quiz') return '做題';
  if (p === 'no') return '不要';
  if (p === 'later') return '保留';
  if (p.startsWith('done ')) return `做題 ${p.slice(5)}`;
  if (p.startsWith('incomplete ')) return `做題未完成 ${p.slice(11)}`;
  return p;
};
const fmt = (iso) => new Date(iso).toLocaleString('zh-TW', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });

export default function TeacherCourse() {
  const { id } = useParams();
  const router = useRouter();
  const me = useProfile('teacher');
  const [course, setCourse] = useState(null);
  const [videos, setVideos] = useState([]);
  const [students, setStudents] = useState([]);
  const [log, setLog] = useState([]);
  const [assigns, setAssigns] = useState([]);
  const [editing, setEditing] = useState(false);
  const [tab, setTab] = useState('videos');
  const [url, setUrl] = useState('');
  const [email, setEmail] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    const { data: c } = await supabase.from('courses').select('*').eq('id', id).maybeSingle();
    setCourse(c || false);
    if (!c) return;
    const [{ data: vs }, { data: en }, { data: qs }] = await Promise.all([
      supabase.from('videos').select('*').eq('course_id', id).order('created_at'),
      supabase.from('enrollments').select('student_id, profiles(email, name)').eq('course_id', id).order('created_at'),
      supabase.from('questions').select('*, profiles(email, name)').eq('course_id', id).order('created_at', { ascending: false }).limit(200),
    ]);
    setVideos(vs || []); setStudents(en || []); setLog(qs || []);
    api(`/api/courses/${id}/assignments`).then((r) => setAssigns(r.items)).catch(() => setAssigns([]));
  }
  useEffect(() => { if (me) load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [me, id]);

  async function run(fn) {
    setErr(''); setBusy(true);
    try { await fn(); await load(); } catch (e) { setErr(e.message); await load(); } finally { setBusy(false); }
  }

  const addVideo = (e) => {
    e.preventDefault();
    run(async () => {
      // 先在畫面上顯示處理中，處理完（最多約 1 分鐘）再重新載入
      setVideos((v) => [...v, { id: 'tmp', title: url, status: 'processing' }]);
      const r = await api('/api/videos', { method: 'POST', body: { courseId: id, url } });
      setUrl('');
      if (r.video.status === 'failed') throw new Error(`處理失敗：${r.video.error}`);
    });
  };
  const retry = (vid) => run(async () => {
    setVideos((vs) => vs.map((v) => (v.id === vid ? { ...v, status: 'processing' } : v)));
    const r = await api(`/api/videos/${vid}/retry`, { method: 'POST' });
    if (r.video.status === 'failed') throw new Error(`處理失敗：${r.video.error}`);
  });
  const delVideo = (v) => { if (window.confirm(`確定刪除「${v.title}」？它的片段會一起刪除。`)) run(() => api(`/api/videos/${v.id}`, { method: 'DELETE' })); };
  const addStudent = (e) => { e.preventDefault(); run(async () => { await api(`/api/courses/${id}/students`, { method: 'POST', body: { email } }); setEmail(''); }); };
  const rmStudent = (sid) => run(() => api(`/api/courses/${id}/students`, { method: 'DELETE', body: { studentId: sid } }));
  const togglePublish = () => run(() => api(`/api/courses/${id}`, { method: 'PATCH', body: { status: course.status === 'published' ? 'draft' : 'published' } }));
  const delCourse = () => {
    if (!window.confirm(`確定刪除「${course.title}」？影片、片段、修課名單和問答紀錄都會一起刪除，無法復原。`)) return;
    run(async () => { await api(`/api/courses/${id}`, { method: 'DELETE' }); router.replace('/teacher'); });
  };

  if (!me || course === null) return <p className="loading">載入中…</p>;
  if (course === false) return <p className="empty">找不到這門課。<Link href="/teacher">回我的課程</Link></p>;
  const noEv = log.filter((x) => x.status !== 'answered').length;

  return (
    <>
      <div className="crumb"><Link href="/teacher" className="link">我的課程</Link> / {course.title}</div>
      <div className="row-actions" style={{ justifyContent: 'space-between' }}>
        <h1>{course.title}</h1>
        <div className="row-actions">
          <span className={`tag ${course.status === 'published' ? 't-ok' : 't-q'}`}>{course.status === 'published' ? '已發布' : '草稿'}</span>
          <button onClick={togglePublish} disabled={busy}>{course.status === 'published' ? '改回草稿' : '發布課程'}</button>
        </div>
      </div>
      {course.status !== 'published' && <p className="left">草稿狀態的課程學生看不到。影片處理好、學生加好之後記得按「發布課程」。</p>}
      <div className="tabs" role="tablist">
        {[['videos', '影片'], ['students', '修課學生'], ['assign', '作業'], ['log', '問答紀錄']].map(([k, n]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => { setTab(k); setErr(''); }}>{n}</button>
        ))}
      </div>
      {err && <p className="err">{err}</p>}

      {tab === 'videos' && (
        <div className="grid2">
          <div className="box">
            <h2>影片</h2>
            <div className="rows">
              {videos.length ? videos.map((v) => (
                <div key={v.id}>
                  <span><b>{v.title}</b><br /><span className="sub">
                    {v.status === 'completed' ? <span className="num">{mmss(v.duration_sec)}</span>
                      : v.status === 'failed' ? v.error_message
                      : v.status === 'processing' ? 'Gemini 產生逐字稿、切段、轉向量中，約需 1 分鐘' : '排隊中'}
                  </span></span>
                  <span className="row-actions">
                    {STATUS[v.status]}
                    {v.id !== 'tmp' && v.status !== 'completed' && <button onClick={() => retry(v.id)} disabled={busy}>重試</button>}
                    {v.id !== 'tmp' && <button className="danger" onClick={() => delVideo(v)} disabled={busy}>刪除</button>}
                  </span>
                </div>
              )) : <p className="empty">還沒有影片。</p>}
            </div>
          </div>
          <div className="box">
            <h2>加入影片</h2>
            <form onSubmit={addVideo}>
              <div className="form"><input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="貼上 YouTube 連結" aria-label="YouTube 連結" /><button className="pri" disabled={busy || !url.trim()}>{busy ? '處理中…' : '加入'}</button></div>
            </form>
            <p className="left" style={{ margin: 0 }}>影片要設成<b>公開</b>，Gemini 才讀得到。建議 10 分鐘以內，太長可能處理逾時。按下加入後請等約 1 分鐘，不要關掉頁面。</p>
          </div>
        </div>
      )}

      {tab === 'students' && (
        <div className="grid2">
          <div className="box">
            <h2>修課學生（{students.length}）</h2>
            <div className="rows">
              {students.length ? students.map((s) => (
                <div key={s.student_id}>
                  <span>{s.profiles?.name || '（未填姓名）'}<br /><span className="sub num">{s.profiles?.email}</span></span>
                  <button onClick={() => rmStudent(s.student_id)} disabled={busy}>移除</button>
                </div>
              )) : <p className="empty">還沒有學生。</p>}
            </div>
          </div>
          <div className="box">
            <h2>加入學生</h2>
            <form onSubmit={addStudent}>
              <div className="form"><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="學生註冊用的 Email" aria-label="學生 Email" /><button className="pri" disabled={busy || !email.trim()}>加入</button></div>
            </form>
            <p className="left" style={{ margin: 0 }}>學生要先自己到網站註冊。被移除的學生就看不到這門課，也不能再提問。</p>
          </div>
        </div>
      )}

      {tab === 'assign' && (
        <div style={{ margin: '16px 0 48px' }}>
          {editing ? (
            <AssignmentEditor
              courseId={id}
              videos={videos.filter((v) => v.status === 'completed')}
              onCancel={() => setEditing(false)}
              onSaved={async () => { setEditing(false); await load(); }}
            />
          ) : (
            <div className="box">
              <div className="row-actions" style={{ justifyContent: 'space-between' }}>
                <h2 style={{ margin: 0 }}>作業（{assigns.length}）</h2>
                <button className="pri" onClick={() => setEditing(true)}>＋ 出新作業</button>
              </div>
              <p className="left">自己出選擇題，或讓 AI 依影片先出草稿再修改。學生繳交後，點「看結果」可以看到每位學生的分數、每題的選項比例和答對率。</p>
              {assigns.length ? (
                <div className="rows">
                  {assigns.map((a) => (
                    <div key={a.id}>
                      <span>
                        <Link className="link" href={`/teacher/assignments/${a.id}`}><b>{a.title}</b></Link><br />
                        <span className="sub">{a.count} 題 · {a.due_at ? `${fmt(a.due_at)} 截止` : '沒有截止時間'}</span>
                      </span>
                      <span className="row-actions">
                        <span className="sub num">繳交 {a.submitted}/{students.length}</span>
                        <span className="sub num">平均 {a.avg === null ? '–' : `${a.avg}%`}</span>
                        <Link className="btnlink" href={`/teacher/assignments/${a.id}`}>看結果</Link>
                      </span>
                    </div>
                  ))}
                </div>
              ) : <p className="empty">還沒有作業。按「出新作業」開始出題。</p>}
            </div>
          )}
        </div>
      )}

      {tab === 'log' && (
        <div className="box" style={{ margin: '16px 0 48px' }}>
          <h2>學生問了什麼</h2>
          <p className="left" style={{ margin: '0 0 8px' }}>共 {log.length} 題，其中 {noEv} 題影片裡找不到依據，可以當作補充教材的參考。</p>
          <div className="scroll">
            <table>
              <thead><tr><th>時間</th><th>學生</th><th>問題</th><th>結果</th><th>引用片段</th><th>模擬題</th></tr></thead>
              <tbody>
                {log.map((x) => (
                  <tr key={x.id}>
                    <td className="num">{fmt(x.created_at)}</td>
                    <td className="num">{x.profiles?.email}</td>
                    <td>{x.question}</td>
                    <td>{x.status === 'answered' ? <span className="tag t-ok">已回答</span> : <span className="tag t-run">找不到依據</span>}</td>
                    <td>{(x.sources || []).map((s) => `${(s.title || '').slice(0, 12)} ${mmss(s.start_sec)}`).join('、') || '—'}</td>
                    <td>{PRACTICE(x.practice)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  );
}

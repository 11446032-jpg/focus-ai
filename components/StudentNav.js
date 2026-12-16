'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { supabase, api } from '@/lib/supabaseClient';
import './assign.css';

const PATHS = {
  home: <path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" />,
  video: <><rect x="3" y="5" width="18" height="14" rx="3" /><path d="M10 9.5v5l4.5-2.5z" /></>,
  chat: <path d="M4 5h16v11H9l-5 4z" />,
  quiz: <><path d="M10 6h10M10 12h10M10 18h10" /><path d="M3.5 6l1.5 1.5L7.5 5M3.5 12l1.5 1.5L7.5 11M3.5 18l1.5 1.5L7.5 17" /></>,
  book: <path d="M5 5a2 2 0 0 1 2-2h12v15H7a2 2 0 0 0-2 2zM5 20a2 2 0 0 0 2 1h12" />,
  task: <><rect x="5" y="4" width="14" height="17" rx="2" /><path d="M9 3h6v3H9zM8.5 12l2 2 4-4M9 17h6" /></>,
};

export function Icon({ n }) {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{PATHS[n]}</svg>
  );
}

const ITEMS = [
  { href: '/courses', label: '總覽', icon: 'home' },
  { href: '/courses/videos', label: '影片庫', icon: 'video' },
  { href: '/courses/history', label: '問答紀錄', icon: 'chat' },
  { href: '/courses/quizzes', label: '模擬題紀錄', icon: 'quiz' },
  { href: '/courses/assignments', label: '作業', icon: 'task', badge: true },
];

export default function StudentNav() {
  const path = usePathname() || '';
  const inCourse = /^\/courses\/[0-9a-f-]{36}/.test(path);
  const [mini, setMini] = useState(false);
  const [open, setOpen] = useState(false);
  const [courses, setCourses] = useState([]);
  const [quota, setQuota] = useState(null);
  const [todo, setTodo] = useState(0);

  // 在課程頁預設收合，讓影片和問答有空間；其他頁照使用者上次的選擇
  useEffect(() => {
    let pref = null;
    try { pref = localStorage.getItem('ff-nav'); } catch { /* 無法存取就用預設 */ }
    setMini(inCourse || pref === 'mini');
  }, [inCourse]);

  useEffect(() => { setOpen(false); }, [path]);

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      if (!data.session) return;
      const { data: cs } = await supabase.from('courses').select('id, title').order('created_at');
      setCourses(cs || []);
    });
  }, []);

  useEffect(() => { api('/api/ask').then(setQuota).catch(() => {}); }, [path]);

  // 還沒繳、也還沒過截止時間的作業數，顯示在「作業」旁邊
  useEffect(() => {
    api('/api/assignments')
      .then((r) => setTodo(r.items.filter((a) => !a.submission && (!a.due_at || new Date(a.due_at) > new Date())).length))
      .catch(() => {});
  }, [path]);

  const toggle = () => {
    const next = !mini;
    setMini(next);
    if (!inCourse) { try { localStorage.setItem('ff-nav', next ? 'mini' : 'full'); } catch { /* 略過 */ } }
  };

  const isOn = (h) => (h === '/courses' ? path === '/courses' : path.startsWith(h));
  const used = quota ? quota.limit - quota.remaining : 0;

  return (
    <>
      <button className="nav-open" onClick={() => setOpen(true)} aria-expanded={open}>
        <span className="burger" aria-hidden="true"><i /><i /><i /></span>選單
      </button>
      {open && <div className="nav-scrim" onClick={() => setOpen(false)} />}

      <aside className={`snav${mini ? ' mini' : ''}${open ? ' open' : ''}`} aria-label="學生選單">
        <div className="snav-top">
          <span className="snav-title">學習中心</span>
          <button className="snav-toggle" onClick={toggle} aria-label={mini ? '展開選單' : '收合選單'} title={mini ? '展開選單' : '收合選單'}>
            {mini ? '»' : '«'}
          </button>
          <button className="snav-close" onClick={() => setOpen(false)} aria-label="關閉選單">×</button>
        </div>

        <nav>
          {ITEMS.map((it) => (
            <Link key={it.href} href={it.href} className={isOn(it.href) ? 'on' : ''} title={it.label}>
              <Icon n={it.icon} /><span>{it.label}</span>
              {it.badge && todo > 0 && <em className="snav-badge" aria-label={`${todo} 份待繳`}>{todo}</em>}
            </Link>
          ))}
        </nav>

        {courses.length > 0 && (
          <>
            <div className="snav-sec">我的課程</div>
            <nav>
              {courses.map((c) => (
                <Link key={c.id} href={`/courses/${c.id}`} className={path.startsWith(`/courses/${c.id}`) ? 'on' : ''} title={c.title}>
                  <Icon n="book" /><span>{c.title}</span>
                </Link>
              ))}
            </nav>
          </>
        )}

        {quota && (
          <div className="snav-quota" title={`今天還能問 ${quota.remaining} 題`}>
            <div className="q-row"><span>今日提問</span><b>{used}/{quota.limit}</b></div>
            <div className="q-bar"><i style={{ width: `${Math.min(100, (used / quota.limit) * 100)}%` }} /></div>
            <small>還能問 {quota.remaining} 題</small>
          </div>
        )}
      </aside>
    </>
  );
}

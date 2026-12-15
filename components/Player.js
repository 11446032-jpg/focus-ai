'use client';
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { mmss } from '@/lib/youtube';

// 載入 YouTube IFrame API（整個網站只載一次）
let ytPromise;
function loadYT() {
  if (typeof window === 'undefined') return Promise.reject();
  if (window.YT && window.YT.Player) return Promise.resolve(window.YT);
  if (!ytPromise) {
    ytPromise = new Promise((resolve) => {
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => { if (prev) prev(); resolve(window.YT); };
      const s = document.createElement('script');
      s.src = 'https://www.youtube.com/iframe_api';
      document.head.appendChild(s);
    });
  }
  return ytPromise;
}

// 嵌入 YouTube，再加一條自己的進度條：可點、可拖、顯示 AI 引用過的紅色記號
const Player = forwardRef(function Player({ video, pins = [], segments = [], onEnded }, ref) {
  const holder = useRef(null);
  const player = useRef(null);
  const track = useRef(null);
  const endedRef = useRef(onEnded);
  endedRef.current = onEnded;
  const [time, setTime] = useState(0);
  const [dur, setDur] = useState(video.duration_sec || 0);
  const [jumped, setJumped] = useState(null);
  const [drag, setDrag] = useState(null);
  const [hover, setHover] = useState(null);

  useEffect(() => {
    let alive = true;
    loadYT().then((YT) => {
      if (!alive || !holder.current) return;
      const el = document.createElement('div');
      holder.current.innerHTML = '';
      holder.current.appendChild(el);
      player.current = new YT.Player(el, {
        videoId: video.youtube_id,
        playerVars: { rel: 0, playsinline: 1, modestbranding: 1 },
        events: {
          onReady: (e) => { const d = e.target.getDuration(); if (d) setDur(d); },
          onStateChange: (e) => { if (e.data === YT.PlayerState.ENDED && endedRef.current) endedRef.current(video.id); },
        },
      });
    });
    const iv = setInterval(() => {
      const p = player.current;
      if (p && p.getCurrentTime) {
        setTime(p.getCurrentTime() || 0);
        const d = p.getDuration && p.getDuration();
        if (d) setDur(d);
      }
    }, 500);
    setTime(0); setJumped(null);
    return () => {
      alive = false;
      clearInterval(iv);
      try { if (player.current && player.current.destroy) player.current.destroy(); } catch { /* 已經關掉 */ }
      player.current = null;
    };
  }, [video.id, video.youtube_id]);

  function seek(sec, play) {
    const p = player.current;
    if (!p || !p.seekTo) return;
    p.seekTo(sec, true);
    if (play && p.playVideo) p.playVideo();
    setTime(sec);
    setJumped(sec);
    setTimeout(() => setJumped((j) => (j === sec ? null : j)), 2500);
  }
  useImperativeHandle(ref, () => ({ seek: (sec) => { if (!player.current || !player.current.seekTo) return false; seek(sec, true); return true; } }));

  const total = dur || 1;
  const fracAt = (e) => {
    const r = track.current.getBoundingClientRect();
    return Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
  };
  const shown = drag ?? time;
  const cur = segments.find((s) => shown >= s.start_sec && shown <= s.end_sec);

  return (
    <div className="player">
      <div className="yt" ref={holder}></div>
      <div className="screen" style={{ aspectRatio: 'auto', padding: '10px 16px 0', display: 'flex', justifyContent: 'space-between' }}>
        <span className="num" style={{ fontSize: 14, color: '#a3abb0' }}>{mmss(shown)} / {mmss(dur)}</span>
        {jumped !== null && <span className="jumped num" style={{ position: 'static' }}>已跳到 {mmss(jumped)}</span>}
      </div>
      <div
        ref={track}
        className={`track seek${drag !== null ? ' drag' : ''}`}
        role="slider" tabIndex={0}
        aria-label="影片進度，紅色記號是 AI 回答引用過的片段"
        aria-valuemin={0} aria-valuemax={Math.round(dur)} aria-valuenow={Math.round(shown)} aria-valuetext={mmss(shown)}
        onPointerDown={(e) => { if (e.button > 0) return; e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); setDrag(fracAt(e) * total); }}
        onPointerMove={(e) => { const f = fracAt(e); setHover(f); if (drag !== null) setDrag(f * total); }}
        onPointerLeave={() => setHover(null)}
        onPointerUp={() => { if (drag !== null) { seek(drag, false); setDrag(null); } }}
        onPointerCancel={() => setDrag(null)}
        onKeyDown={(e) => {
          const k = { ArrowRight: 5, ArrowLeft: -5, ArrowUp: 5, ArrowDown: -5 }[e.key];
          let s = null;
          if (k) s = time + k;
          if (e.key === 'Home') s = 0;
          if (e.key === 'End') s = total - 1;
          if (s === null) return;
          e.preventDefault();
          seek(Math.max(0, Math.min(total, s)), false);
        }}
      >
        <div className="rail"></div>
        <div className="fill" style={{ width: `${(shown / total) * 100}%` }}></div>
        {pins.map((p, i) => <div key={i} className="pin" style={{ left: `${(p / total) * 100}%` }}></div>)}
        <div className="knob" style={{ left: `${(shown / total) * 100}%` }}></div>
        {hover !== null && <div className="tip num" style={{ left: `${hover * 100}%` }}>{mmss(hover * total)}</div>}
      </div>
      <div className="ctl">
        <span className="seg">{cur ? `正在講：${cur.text}` : '這段沒有逐字稿片段'}</span>
      </div>
    </div>
  );
});

export default Player;

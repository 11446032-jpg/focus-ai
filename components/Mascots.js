'use client';
import { useEffect, useRef, useState } from 'react';

// Q 版學生與老師。眼睛會跟著滑鼠轉；closed 為 true 時閉眼（輸入密碼時不偷看）
const EYES = [[47, 66], [73, 66]];

function useLook(svgRef, mouse) {
  const [off, setOff] = useState({ x: 0, y: 0 });
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || !mouse) return;
    const ctm = svg.getScreenCTM();
    if (!ctm) return;
    const pt = svg.createSVGPoint();
    pt.x = mouse.x; pt.y = mouse.y;
    const p = pt.matrixTransform(ctm.inverse());
    const dx = p.x - 60, dy = p.y - 66;
    const d = Math.hypot(dx, dy) || 1;
    const m = Math.min(3.6, d / 14);
    setOff({ x: (dx / d) * m, y: (dy / d) * m });
  }, [mouse, svgRef]);
  return off;
}

function Eyes({ off, closed }) {
  if (closed) {
    return (
      <g stroke="#3b2a23" strokeWidth="2.4" strokeLinecap="round" fill="none">
        {EYES.map(([x, y]) => <path key={x} d={`M${x - 6} ${y} q6 5 12 0`} />)}
      </g>
    );
  }
  return (
    <g className="blink">
      {EYES.map(([x, y]) => (
        <g key={x}>
          <ellipse cx={x} cy={y} rx="7.5" ry="8.5" fill="#fff" />
          <circle cx={x + off.x} cy={y + off.y} r="4.2" fill="#2a1d18" />
          <circle cx={x + off.x + 1.6} cy={y + off.y - 1.8} r="1.4" fill="#fff" />
        </g>
      ))}
    </g>
  );
}

export function Student({ mouse, closed }) {
  const ref = useRef(null);
  const off = useLook(ref, mouse);
  return (
    <svg ref={ref} viewBox="0 0 120 170" className="mascot" role="img" aria-label="Q 版學生">
      {/* 書包背帶與身體 */}
      <ellipse cx="60" cy="164" rx="34" ry="5" fill="rgba(0,0,0,.12)" />
      <path d="M30 162 q0-40 30-44 q30 4 30 44z" fill="#2f8f86" />
      <path d="M42 124 l-4 38 M78 124 l4 38" stroke="#e8a33d" strokeWidth="6" strokeLinecap="round" />
      <path d="M52 120 q8 8 16 0" stroke="#fff" strokeWidth="3" fill="none" strokeLinecap="round" />
      {/* 抱著的書 */}
      <rect x="44" y="134" width="32" height="22" rx="3" fill="#e2461f" />
      <rect x="47" y="137" width="26" height="3" rx="1.5" fill="#fff" opacity=".7" />
      <circle cx="44" cy="146" r="6" fill="#ffd9b8" /><circle cx="76" cy="146" r="6" fill="#ffd9b8" />
      {/* 頭 */}
      <circle cx="60" cy="68" r="40" fill="#ffd9b8" />
      <path d="M20 66 q-2-44 40-46 q42 2 40 46 q-10-22-30-24 q-6 12-24 10 q-12 0-26 14z" fill="#3b2a23" />
      <path d="M58 22 q6-10 14-4" stroke="#3b2a23" strokeWidth="4" fill="none" strokeLinecap="round" />
      <ellipse cx="36" cy="82" rx="6" ry="4" fill="#ff9e9e" opacity=".6" />
      <ellipse cx="84" cy="82" rx="6" ry="4" fill="#ff9e9e" opacity=".6" />
      <Eyes off={off} closed={closed} />
      <path d="M54 88 q6 6 12 0" stroke="#3b2a23" strokeWidth="2.4" fill="none" strokeLinecap="round" />
    </svg>
  );
}

export function Teacher({ mouse, closed }) {
  const ref = useRef(null);
  const off = useLook(ref, mouse);
  return (
    <svg ref={ref} viewBox="0 0 120 170" className="mascot" role="img" aria-label="Q 版老師">
      <ellipse cx="60" cy="164" rx="34" ry="5" fill="rgba(0,0,0,.12)" />
      {/* 身體：針織外套 */}
      <path d="M28 162 q0-42 32-46 q32 4 32 46z" fill="#e2461f" />
      <path d="M60 118 v44" stroke="#b8341a" strokeWidth="2" />
      <path d="M50 118 l10 12 l10-12" fill="#fff" />
      <circle cx="56" cy="140" r="1.8" fill="#fff" /><circle cx="56" cy="150" r="1.8" fill="#fff" />
      {/* 教鞭 */}
      <path d="M90 150 l20 -46" stroke="#7a4a2a" strokeWidth="3.5" strokeLinecap="round" />
      <circle cx="110" cy="104" r="3" fill="#e8a33d" />
      <circle cx="90" cy="150" r="6" fill="#ffd9b8" />
      {/* 頭與包頭 */}
      <circle cx="60" cy="16" r="12" fill="#5a4038" />
      <circle cx="60" cy="68" r="40" fill="#ffd9b8" />
      <path d="M20 70 q-4-48 40-48 q44 0 40 48 q-4-20-18-28 q-20 8-44 4 q-14 8-18 24z" fill="#5a4038" />
      <ellipse cx="34" cy="84" rx="6" ry="4" fill="#ff9e9e" opacity=".55" />
      <ellipse cx="86" cy="84" rx="6" ry="4" fill="#ff9e9e" opacity=".55" />
      <Eyes off={off} closed={closed} />
      {/* 眼鏡 */}
      <g stroke="#2a1d18" strokeWidth="2.2" fill="none">
        <circle cx="47" cy="66" r="11" /><circle cx="73" cy="66" r="11" />
        <path d="M58 66 h4" />
      </g>
      <path d="M53 90 q7 5 14 0" stroke="#3b2a23" strokeWidth="2.4" fill="none" strokeLinecap="round" />
    </svg>
  );
}

// 追蹤滑鼠（手機上用手指點的位置）
export function useMouse() {
  const [mouse, setMouse] = useState(null);
  useEffect(() => {
    let raf = 0;
    const on = (e) => {
      const p = e.touches ? e.touches[0] : e;
      if (!p) return;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => setMouse({ x: p.clientX, y: p.clientY }));
    };
    window.addEventListener('pointermove', on);
    window.addEventListener('touchstart', on, { passive: true });
    return () => { window.removeEventListener('pointermove', on); window.removeEventListener('touchstart', on); cancelAnimationFrame(raf); };
  }, []);
  return mouse;
}

'use client';
import { useEffect, useRef, useState } from 'react';
import { mmss } from '@/lib/youtube';

const IDLE_SEC = 300; // 5 分鐘沒動作就關閉

// 模擬題卡片：答完顯示分數和「關閉」按鈕。
// timed=true（課程頁）：還沒答完時 5 分鐘沒動作自動關閉
// timed=false（模擬題紀錄頁）：不限時間，隨時可以關閉
export default function QuizCard({ items, titleOf, onJump, onClose, timed = true }) {
  const [picked, setPicked] = useState(items.map(() => null));
  const [left, setLeft] = useState(IDLE_SEC);
  const deadline = useRef(Date.now() + IDLE_SEC * 1000);
  const done = picked.every((p) => p !== null);
  const right = picked.filter((p, i) => p === items[i].answer).length;
  const answered = picked.filter((p) => p !== null).length;

  useEffect(() => {
    if (done || !timed) return undefined;
    const reset = () => { deadline.current = Date.now() + IDLE_SEC * 1000; setLeft(IDLE_SEC); };
    const evs = ['pointerdown', 'keydown', 'touchstart', 'wheel'];
    evs.forEach((ev) => document.addEventListener(ev, reset, { capture: true, passive: true }));
    const iv = setInterval(() => {
      const s = Math.ceil((deadline.current - Date.now()) / 1000);
      if (s <= 0) { clearInterval(iv); onClose('idle', { answered, right, total: items.length }); }
      else setLeft(s);
    }, 1000);
    return () => { evs.forEach((ev) => document.removeEventListener(ev, reset, { capture: true })); clearInterval(iv); };
  }, [done, timed, answered, right, items.length, onClose]);

  return (
    <div className="ai quiz">
      <p>
        <b>模擬題 {items.length} 題</b><br />
        <span className="left">
          {done ? '全部答完了，看完每題的解析再按下面的「關閉」'
            : timed ? <><span className="idle">{mmss(left)}</span> 內沒有任何動作就會自動關閉</>
            : '沒有時間限制，慢慢作答；隨時可以按下面的「關閉」收起來'}
        </span>
      </p>
      {items.map((x, k) => (
        <div className="qi" key={k}>
          <p>{k + 1}. {x.question}</p>
          <div className="ch">
            {x.options.map((op, j) => {
              const st = picked[k] === null ? '' : j === x.answer ? 'ok' : j === picked[k] ? 'bad' : '';
              return (
                <button key={j} className={st} disabled={picked[k] !== null}
                  onClick={() => setPicked((p) => p.map((v, i) => (i === k ? j : v)))}>{op}</button>
              );
            })}
          </div>
          {picked[k] !== null && (
            <p className="fb">
              {picked[k] === x.answer ? '答對了。' : '答錯了。'}{x.explanation}{' '}
              <button className="src num" onClick={() => onJump(x.video_id, x.start_sec)}>回去看 {titleOf(x.video_id)} {mmss(x.start_sec)}</button>
            </p>
          )}
        </div>
      ))}
      {(done || !timed) && (
        <div className="fin">
          <p className="score num">{done ? `答對 ${right} / ${items.length}` : `已作答 ${answered} / ${items.length}`}</p>
          <button className="pri" onClick={() => onClose(done ? 'done' : 'manual', { answered, right, total: items.length })}>關閉</button>
        </div>
      )}
    </div>
  );
}

// 學生端共用的小工具：模擬題狀態、日期顯示、影片連結

// questions.practice 的值：quiz | no | later | done 答對/總題數 | incomplete 作答/總題數
export function practiceInfo(p) {
  if (!p) return null;
  const m = /^(done|incomplete) (\d+)\/(\d+)$/.exec(p);
  if (m) {
    const n = Number(m[2]);
    const total = Number(m[3]);
    return m[1] === 'done'
      ? { kind: 'done', label: '已完成', cls: 't-ok', right: n, total }
      : { kind: 'incomplete', label: '未完成', cls: 't-run', answered: n, total };
  }
  if (p === 'later') return { kind: 'later', label: '保留中', cls: 't-run' };
  if (p === 'no') return { kind: 'no', label: '不練習', cls: 't-q' };
  if (p === 'quiz') return { kind: 'quiz', label: '作答中斷', cls: 't-q' };
  return null;
}

const sameDay = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

export function dayLabel(iso) {
  const d = new Date(iso);
  const today = new Date();
  const y = new Date(today); y.setDate(today.getDate() - 1);
  if (sameDay(d, today)) return '今天';
  if (sameDay(d, y)) return '昨天';
  return `${d.getMonth() + 1} 月 ${d.getDate()} 日`;
}

export const timeOf = (iso) => new Date(iso).toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit', hour12: false });

// 從紀錄頁跳回課程頁，並直接播到那支影片的那一秒
export const jumpHref = (courseId, videoId, sec) =>
  `/courses/${courseId}?v=${videoId}${sec != null ? `&t=${Math.floor(sec)}` : ''}`;

export const thumb = (youtubeId) => `https://i.ytimg.com/vi/${youtubeId}/mqdefault.jpg`;

export const shortTitle = (t) => (t || '').split(/[：:｜|]/)[0].slice(0, 16);

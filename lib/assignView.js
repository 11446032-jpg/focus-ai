// 作業頁面共用的小工具（前端）

export const LETTERS = 'ABCDEF';

export const fmtTime = (iso) => new Date(iso).toLocaleString('zh-TW', {
  month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false,
});

export const isPastDue = (iso) => !!iso && new Date(iso).getTime() < Date.now();

export function dueLabel(iso) {
  if (!iso) return '沒有截止時間';
  const ms = new Date(iso).getTime() - Date.now();
  if (ms < 0) return `已於 ${fmtTime(iso)} 截止`;
  const days = Math.floor(ms / 864e5);
  return `${fmtTime(iso)} 截止（${days >= 1 ? `剩 ${days} 天` : '剩不到 1 天'}）`;
}

export const isLate = (sub, dueAt) => !!dueAt && !!sub && new Date(sub.submitted_at) > new Date(dueAt);

export const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);

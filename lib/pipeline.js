// 流程 A：影片知識化。逐字稿 → 切段 → 向量 → 存資料庫
import { transcribe, embed } from './ai';
import { watchUrl } from './youtube';

// 相鄰的句子合併成片段：大約 200 字或 45 秒一段
export function chunk(lines, maxChars = 200, maxSec = 45) {
  const out = [];
  let cur = null;
  for (const l of lines) {
    if (!cur) { cur = { start: l.start, end: l.end, text: l.text }; continue; }
    const tooLong = cur.text.length + l.text.length > maxChars || l.end - cur.start > maxSec;
    if (tooLong) { out.push(cur); cur = { start: l.start, end: l.end, text: l.text }; }
    else { cur.end = Math.max(cur.end, l.end); cur.text += (/[一-鿿]$/.test(cur.text) ? '' : ' ') + l.text; }
  }
  if (cur) out.push(cur);
  return out;
}

// 用 YouTube 公開的 oEmbed 拿影片標題（不需要金鑰）
export async function fetchTitle(youtubeId) {
  try {
    const r = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(watchUrl(youtubeId))}`);
    if (!r.ok) return '';
    const j = await r.json();
    return j.title || '';
  } catch { return ''; }
}

// 從 YouTube 影片頁抓真實片長（秒），抓不到就回傳 null
export async function fetchDuration(youtubeId) {
  try {
    const r = await fetch(watchUrl(youtubeId), { headers: { 'Accept-Language': 'zh-TW,zh;q=0.9' } });
    if (!r.ok) return null;
    const html = await r.text();
    const m = html.match(/"lengthSeconds":"(\d+)"/);
    return m ? Number(m[1]) : null;
  } catch { return null; }
}

// Gemini 給的時間點常常越後面越偏。若最後時間超過真實片長，就等比例縮回片長以內
export function fitToDuration(lines, duration) {
  if (!duration || !lines.length) return lines;
  const last = Math.max(...lines.map((l) => l.end));
  if (last <= duration * 1.03) return lines;
  const k = duration / last;
  return lines.map((l) => ({ ...l, start: Math.round(l.start * k * 10) / 10, end: Math.round(l.end * k * 10) / 10 }));
}

export async function processVideo(db, video) {
  await db.from('videos').update({ status: 'processing', error_message: null }).eq('id', video.id);
  try {
    const [raw, realDuration] = await Promise.all([transcribe(watchUrl(video.youtube_id)), fetchDuration(video.youtube_id)]);
    const lines = fitToDuration(raw, realDuration);
    const parts = chunk(lines);
    const vectors = await embed(parts.map((p) => p.text), 'RETRIEVAL_DOCUMENT');
    // 重新處理時先清掉舊片段
    await db.from('segments').delete().eq('video_id', video.id);
    const rows = parts.map((p, i) => ({
      video_id: video.id,
      course_id: video.course_id,
      start_sec: p.start,
      end_sec: p.end,
      text: p.text,
      embedding: vectors[i],
    }));
    for (let i = 0; i < rows.length; i += 100) {
      const { error } = await db.from('segments').insert(rows.slice(i, i + 100));
      if (error) throw new Error('寫入片段失敗：' + error.message);
    }
    const duration = realDuration || Math.max(...lines.map((l) => l.end));
    await db.from('videos').update({ status: 'completed', duration_sec: duration, error_message: null }).eq('id', video.id);
    return { status: 'completed', segments: rows.length };
  } catch (e) {
    console.error('processVideo failed', e);
    const msg = String(e.message || e).slice(0, 200);
    await db.from('videos').update({ status: 'failed', error_message: msg }).eq('id', video.id);
    return { status: 'failed', error: msg };
  }
}

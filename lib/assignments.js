import { HttpError } from '@/lib/server';

// 老師出的作業題目：檢查格式，回傳乾淨的題目陣列
// 每題：{ question, options[], answer(正確選項索引), explanation, video_id?, start_sec? }
export function cleanItems(items) {
  if (!Array.isArray(items) || !items.length) throw new HttpError(400, '至少要有一題');
  if (items.length > 30) throw new HttpError(400, '一份作業最多 30 題');
  return items.map((x, i) => {
    const n = i + 1;
    const question = String(x?.question || '').trim();
    const options = Array.isArray(x?.options) ? x.options.map((o) => String(o || '').trim()) : [];
    const answer = Number(x?.answer);
    if (!question) throw new HttpError(400, `第 ${n} 題還沒寫題目`);
    if (options.length < 2 || options.length > 6) throw new HttpError(400, `第 ${n} 題要有 2 到 6 個選項`);
    if (options.some((o) => !o)) throw new HttpError(400, `第 ${n} 題有空白的選項`);
    if (!Number.isInteger(answer) || answer < 0 || answer >= options.length) throw new HttpError(400, `第 ${n} 題還沒設定正確答案`);
    const out = { question: question.slice(0, 500), options: options.map((o) => o.slice(0, 200)), answer, explanation: String(x?.explanation || '').trim().slice(0, 500) };
    if (x?.video_id) { out.video_id = String(x.video_id); out.start_sec = Number(x.start_sec) || 0; }
    return out;
  });
}

// 學生還沒繳交前，不能把正確答案和解析傳給前端
export const hideAnswers = (items) => items.map((x) => ({ question: x.question, options: x.options }));

// 統計每一題：每個選項幾個人選、幾人答對、幾人作答
export function perQuestion(items, subs) {
  const per = items.map((x) => ({ counts: x.options.map(() => 0), right: 0, n: 0 }));
  for (const s of subs) {
    (s.answers || []).forEach((ans, k) => {
      const p = per[k];
      if (!p || !Number.isInteger(ans) || ans < 0 || ans >= p.counts.length) return;
      p.counts[ans] += 1;
      p.n += 1;
      if (ans === items[k].answer) p.right += 1;
    });
  }
  return per;
}

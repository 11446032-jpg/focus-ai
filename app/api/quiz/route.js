import { handle, requireUser, requireEnrolled, HttpError } from '@/lib/server';
import { quizFromSegments } from '@/lib/ai';

export const maxDuration = 120;

// 根據學生自己的一則或多則提問（引用到的片段）出模擬題。不算進每日提問額度。
// 出好的題目存進 questions.quiz；reuse=true 時（模擬題紀錄頁）直接拿存好的題目，不再呼叫 AI
export const POST = handle(async (req) => {
  const { profile, db } = await requireUser(req, 'student');
  const { questionIds, reuse } = await req.json();
  if (!Array.isArray(questionIds) || !questionIds.length) throw new HttpError(400, '缺少題目來源');
  const { data: qs } = await db.from('questions').select('*').in('id', questionIds.slice(0, 10));
  if (!qs?.length) throw new HttpError(404, '找不到提問紀錄');
  if (qs.some((q) => q.student_id !== profile.id)) throw new HttpError(403, '沒有權限');
  await requireEnrolled(db, qs[0].course_id, profile.id);
  if (reuse && Array.isArray(qs[0].quiz) && qs[0].quiz.length) return Response.json({ items: qs[0].quiz, reused: true });

  // 合併引用片段，並補上同一支影片的下一段，讓題目不只考同一句
  const seen = new Set();
  const segs = [];
  for (const q of qs) for (const s of q.sources || []) {
    const k = `${s.video_id}-${s.start_sec}`;
    if (!seen.has(k)) { seen.add(k); segs.push(s); }
  }
  if (!segs.length) throw new HttpError(400, '這則提問沒有引用片段，無法出題');
  if (segs.length < 3) {
    const s0 = segs[0];
    const { data: more } = await db.from('segments').select('video_id, start_sec, end_sec, text')
      .eq('video_id', s0.video_id).gt('start_sec', s0.start_sec).order('start_sec').limit(3 - segs.length);
    for (const m of more || []) segs.push(m);
  }

  const items = await quizFromSegments(segs);
  if (!items.length) throw new HttpError(502, 'AI 這次沒有出好題目，請再試一次');
  await db.from('questions').update({ quiz: items }).in('id', qs.map((q) => q.id));
  return Response.json({ items });
});

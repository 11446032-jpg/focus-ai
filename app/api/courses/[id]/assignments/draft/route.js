import { handle, requireUser, requireOwnCourse, HttpError } from '@/lib/server';
import { quizFromSegments } from '@/lib/ai';

export const maxDuration = 120;

// 老師出作業時，讓 AI 依某支影片的逐字稿先出 3 題草稿，老師再自己修改
export const POST = handle(async (req, ctx) => {
  const { id } = await ctx.params;
  const { profile, db } = await requireUser(req, 'teacher');
  await requireOwnCourse(db, id, profile.id);
  const { videoId } = await req.json();
  const { data: v } = await db.from('videos').select('id, course_id, status').eq('id', videoId).maybeSingle();
  if (!v || v.course_id !== id) throw new HttpError(404, '找不到這支影片');
  if (v.status !== 'completed') throw new HttpError(400, '這支影片還沒處理完成');
  const { data: segs } = await db.from('segments').select('video_id, start_sec, end_sec, text').eq('video_id', videoId).order('start_sec');
  if (!segs?.length) throw new HttpError(400, '這支影片沒有逐字稿片段');
  // 從整支影片平均挑最多 8 段，讓題目涵蓋前中後段，並且每次挑的位置略有不同
  const want = Math.min(8, segs.length);
  const step = segs.length / want;
  const shift = Math.random() * step;
  const pick = [...new Set(Array.from({ length: want }, (_, i) => Math.min(segs.length - 1, Math.floor(i * step + shift))))].map((i) => segs[i]);
  const items = await quizFromSegments(pick);
  if (!items.length) throw new HttpError(502, 'AI 這次沒有出好題目，請再按一次');
  return Response.json({ items });
});

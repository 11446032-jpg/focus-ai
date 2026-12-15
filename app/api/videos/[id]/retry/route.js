import { handle, requireUser, requireOwnCourse, HttpError } from '@/lib/server';
import { processVideo } from '@/lib/pipeline';

export const maxDuration = 300;

// 重新處理失敗的影片
export const POST = handle(async (req, ctx) => {
  const { id } = await ctx.params;
  const { profile, db } = await requireUser(req, 'teacher');
  const { data: video } = await db.from('videos').select('*').eq('id', id).single();
  if (!video) throw new HttpError(404, '找不到影片');
  await requireOwnCourse(db, video.course_id, profile.id);
  // 「處理中」也允許重試：若處理途中逾時被中斷，狀態會一直停在處理中
  if (video.status === 'completed') throw new HttpError(409, '影片已經處理完成');
  const result = await processVideo(db, video);
  return Response.json({ video: { ...video, ...result } });
});

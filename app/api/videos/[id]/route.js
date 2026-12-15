import { handle, requireUser, requireOwnCourse, HttpError } from '@/lib/server';

// 刪除影片（它的片段會一起刪除；問答紀錄保留，因為存的是當時的快照）
export const DELETE = handle(async (req, ctx) => {
  const { id } = await ctx.params;
  const { profile, db } = await requireUser(req, 'teacher');
  const { data: video } = await db.from('videos').select('*').eq('id', id).single();
  if (!video) throw new HttpError(404, '找不到影片');
  await requireOwnCourse(db, video.course_id, profile.id);
  const { error } = await db.from('videos').delete().eq('id', id);
  if (error) throw new HttpError(500, error.message);
  return Response.json({ ok: true });
});

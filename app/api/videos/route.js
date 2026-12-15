import { handle, requireUser, requireOwnCourse, HttpError } from '@/lib/server';
import { parseYoutubeId } from '@/lib/youtube';
import { processVideo, fetchTitle } from '@/lib/pipeline';

export const maxDuration = 60; // 影片處理最多等 60 秒（Vercel 免費方案上限）

// 老師貼 YouTube 連結加入影片，並立刻開始處理（流程 A）
export const POST = handle(async (req) => {
  const { profile, db } = await requireUser(req, 'teacher');
  const { courseId, url } = await req.json();
  await requireOwnCourse(db, courseId, profile.id);
  const youtubeId = parseYoutubeId(url);
  if (!youtubeId) throw new HttpError(400, '這不是有效的 YouTube 連結');
  const title = (await fetchTitle(youtubeId)) || `YouTube 影片 ${youtubeId}`;
  const { data: video, error } = await db.from('videos')
    .insert({ course_id: courseId, youtube_id: youtubeId, title, status: 'queued' })
    .select().single();
  if (error) {
    if (error.code === '23505') throw new HttpError(409, '這支影片已經加過了');
    throw new HttpError(500, error.message);
  }
  const result = await processVideo(db, video);
  return Response.json({ video: { ...video, ...result } });
});

import { handle, requireUser, HttpError } from '@/lib/server';

// 老師建立課程
export const POST = handle(async (req) => {
  const { profile, db } = await requireUser(req, 'teacher');
  const { title, description } = await req.json();
  const t = String(title || '').trim();
  if (!t) throw new HttpError(400, '請輸入課程名稱');
  if (t.length > 60) throw new HttpError(400, '課程名稱最多 60 字');
  const { data, error } = await db.from('courses')
    .insert({ teacher_id: profile.id, title: t, description: String(description || '').trim().slice(0, 200) })
    .select().single();
  if (error) throw new HttpError(500, error.message);
  return Response.json({ course: data });
});

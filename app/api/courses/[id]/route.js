import { handle, requireUser, requireOwnCourse, HttpError } from '@/lib/server';

// 老師修改課程：名稱、說明、發布狀態
export const PATCH = handle(async (req, ctx) => {
  const { id } = await ctx.params;
  const { profile, db } = await requireUser(req, 'teacher');
  await requireOwnCourse(db, id, profile.id);
  const body = await req.json();
  const patch = {};
  if (body.status !== undefined) {
    if (!['draft', 'published'].includes(body.status)) throw new HttpError(400, '狀態不正確');
    patch.status = body.status;
  }
  if (body.title !== undefined) {
    const t = String(body.title).trim();
    if (!t) throw new HttpError(400, '請輸入課程名稱');
    patch.title = t.slice(0, 60);
  }
  if (body.description !== undefined) patch.description = String(body.description).trim().slice(0, 200);
  const { data, error } = await db.from('courses').update(patch).eq('id', id).select().single();
  if (error) throw new HttpError(500, error.message);
  return Response.json({ course: data });
});

// 老師刪除課程（影片、片段、修課名單、問答紀錄會一起刪除）
export const DELETE = handle(async (req, ctx) => {
  const { id } = await ctx.params;
  const { profile, db } = await requireUser(req, 'teacher');
  await requireOwnCourse(db, id, profile.id);
  const { error } = await db.from('courses').delete().eq('id', id);
  if (error) throw new HttpError(500, error.message);
  return Response.json({ ok: true });
});

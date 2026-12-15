import { handle, requireUser, requireOwnCourse, HttpError } from '@/lib/server';

// 用 Email 把學生加進課程。學生要先自己註冊過帳號。
export const POST = handle(async (req, ctx) => {
  const { id } = await ctx.params;
  const { profile, db } = await requireUser(req, 'teacher');
  await requireOwnCourse(db, id, profile.id);
  const email = String((await req.json()).email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, '請輸入正確的 Email');
  const { data: stu } = await db.from('profiles').select('id, role').eq('email', email).maybeSingle();
  if (!stu) throw new HttpError(404, '這個 Email 還沒註冊，請學生先到網站註冊');
  if (stu.role !== 'student') throw new HttpError(400, '這個帳號不是學生');
  const { error } = await db.from('enrollments').insert({ course_id: id, student_id: stu.id });
  if (error) {
    if (error.code === '23505') throw new HttpError(409, '這位學生已經在名單裡');
    throw new HttpError(500, error.message);
  }
  return Response.json({ ok: true });
});

// 移除學生
export const DELETE = handle(async (req, ctx) => {
  const { id } = await ctx.params;
  const { profile, db } = await requireUser(req, 'teacher');
  await requireOwnCourse(db, id, profile.id);
  const { studentId } = await req.json();
  const { error } = await db.from('enrollments').delete().eq('course_id', id).eq('student_id', studentId);
  if (error) throw new HttpError(500, error.message);
  return Response.json({ ok: true });
});

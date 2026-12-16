import { handle, requireUser, requireOwnCourse, requireEnrolled, HttpError } from '@/lib/server';
import { hideAnswers, perQuestion } from '@/lib/assignments';

async function load(db, id) {
  const { data: a } = await db.from('assignments').select('*').eq('id', id).maybeSingle();
  if (!a) throw new HttpError(404, '找不到這份作業');
  return a;
}

// 老師：作業內容＋每位學生的成績＋每題選項比例與答對率
// 學生：還沒繳交只看得到題目；繳交後才看得到正確答案、解析和自己的答案
export const GET = handle(async (req, ctx) => {
  const { id } = await ctx.params;
  const { profile, db } = await requireUser(req);
  const a = await load(db, id);

  if (profile.role === 'teacher') {
    const course = await requireOwnCourse(db, a.course_id, profile.id);
    const [{ data: en }, { data: subs }] = await Promise.all([
      db.from('enrollments').select('student_id, profiles(name, email)').eq('course_id', a.course_id),
      db.from('submissions').select('*').eq('assignment_id', id),
    ]);
    const students = (en || []).map((e) => ({
      id: e.student_id,
      name: e.profiles?.name || '',
      email: e.profiles?.email || '',
      sub: (subs || []).find((s) => s.student_id === e.student_id) || null,
    }));
    return Response.json({ course: { id: course.id, title: course.title }, assignment: a, students, per: perQuestion(a.items, subs || []) });
  }

  const course = await requireEnrolled(db, a.course_id, profile.id);
  const { data: sub } = await db.from('submissions').select('*').eq('assignment_id', id).eq('student_id', profile.id).maybeSingle();
  const { items, ...meta } = a;
  return Response.json({
    course: { id: course.id, title: course.title },
    assignment: meta,
    items: sub ? items : hideAnswers(items),
    submission: sub || null,
    answers: sub ? sub.answers : null,
  });
});

// 老師：刪除作業（學生的繳交紀錄會一起刪除）
export const DELETE = handle(async (req, ctx) => {
  const { id } = await ctx.params;
  const { profile, db } = await requireUser(req, 'teacher');
  const a = await load(db, id);
  await requireOwnCourse(db, a.course_id, profile.id);
  const { error } = await db.from('assignments').delete().eq('id', id);
  if (error) throw new HttpError(500, error.message);
  return Response.json({ ok: true });
});

import { handle, requireUser, requireEnrolled, HttpError } from '@/lib/server';

// 學生繳交作業：每題都要作答，繳交後自動計分，不能重交
export const POST = handle(async (req, ctx) => {
  const { id } = await ctx.params;
  const { profile, db } = await requireUser(req, 'student');
  const { data: a } = await db.from('assignments').select('*').eq('id', id).maybeSingle();
  if (!a) throw new HttpError(404, '找不到這份作業');
  const course = await requireEnrolled(db, a.course_id, profile.id);
  const { answers } = await req.json();
  const ok = Array.isArray(answers) && answers.length === a.items.length
    && answers.every((x, k) => Number.isInteger(x) && x >= 0 && x < a.items[k].options.length);
  if (!ok) throw new HttpError(400, '每一題都要作答才能繳交');
  const score = answers.filter((x, k) => x === a.items[k].answer).length;
  const { data: sub, error } = await db.from('submissions')
    .insert({ assignment_id: id, student_id: profile.id, answers, score, total: a.items.length })
    .select('*').single();
  if (error) {
    if (error.code === '23505') throw new HttpError(409, '你已經繳交過這份作業了');
    throw new HttpError(500, error.message);
  }
  const { items, ...meta } = a;
  return Response.json({ course: { id: course.id, title: course.title }, assignment: meta, items, submission: sub, answers });
});

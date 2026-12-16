import { handle, requireUser, requireOwnCourse, HttpError } from '@/lib/server';
import { cleanItems } from '@/lib/assignments';

// 老師：這門課的作業列表，附上繳交人數和平均分數
export const GET = handle(async (req, ctx) => {
  const { id } = await ctx.params;
  const { profile, db } = await requireUser(req, 'teacher');
  await requireOwnCourse(db, id, profile.id);
  const { data: as } = await db.from('assignments').select('id, title, description, due_at, items, created_at')
    .eq('course_id', id).order('created_at', { ascending: false });
  const ids = (as || []).map((a) => a.id);
  const { data: subs } = ids.length
    ? await db.from('submissions').select('assignment_id, score, total').in('assignment_id', ids)
    : { data: [] };
  const items = (as || []).map((a) => {
    const mine = (subs || []).filter((s) => s.assignment_id === a.id);
    const avg = mine.length ? Math.round((mine.reduce((t, s) => t + s.score / s.total, 0) / mine.length) * 100) : null;
    return { id: a.id, title: a.title, description: a.description, due_at: a.due_at, created_at: a.created_at, count: a.items.length, submitted: mine.length, avg };
  });
  return Response.json({ items });
});

// 老師：出新作業
export const POST = handle(async (req, ctx) => {
  const { id } = await ctx.params;
  const { profile, db } = await requireUser(req, 'teacher');
  await requireOwnCourse(db, id, profile.id);
  const body = await req.json();
  const title = String(body.title || '').trim();
  if (!title) throw new HttpError(400, '請輸入作業名稱');
  const due = body.dueAt ? new Date(body.dueAt) : null;
  if (due && Number.isNaN(due.getTime())) throw new HttpError(400, '截止時間格式不正確');
  const items = cleanItems(body.items);
  const { data, error } = await db.from('assignments').insert({
    course_id: id,
    title: title.slice(0, 100),
    description: String(body.description || '').trim().slice(0, 500),
    due_at: due ? due.toISOString() : null,
    items,
  }).select('id').single();
  if (error) throw new HttpError(500, error.message);
  return Response.json({ id: data.id });
});

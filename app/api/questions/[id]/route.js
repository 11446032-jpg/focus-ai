import { handle, requireUser, HttpError } from '@/lib/server';

// 記錄學生對模擬題的選擇：做題 / 不要 / 保留 / 做完的分數 / 未完成
export const PATCH = handle(async (req, ctx) => {
  const { id } = await ctx.params;
  const { profile, db } = await requireUser(req, 'student');
  const { practice } = await req.json();
  const p = String(practice || '');
  if (!/^(quiz|no|later|done \d+\/\d+|incomplete \d+\/\d+)$/.test(p)) throw new HttpError(400, '狀態不正確');
  const { data: q } = await db.from('questions').select('id, student_id').eq('id', id).single();
  if (!q || q.student_id !== profile.id) throw new HttpError(404, '找不到提問紀錄');
  const { error } = await db.from('questions').update({ practice: p }).eq('id', id);
  if (error) throw new HttpError(500, error.message);
  return Response.json({ ok: true });
});

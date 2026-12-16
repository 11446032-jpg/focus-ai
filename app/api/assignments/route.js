import { handle, requireUser } from '@/lib/server';

// 學生：自己有修、而且已發布的課程裡的所有作業，附上自己的繳交狀態
export const GET = handle(async (req) => {
  const { profile, db } = await requireUser(req, 'student');
  const { data: en } = await db.from('enrollments').select('course_id, courses(id, title, status)').eq('student_id', profile.id);
  const courses = (en || []).map((e) => e.courses).filter((c) => c && c.status === 'published');
  if (!courses.length) return Response.json({ items: [] });
  const { data: as } = await db.from('assignments').select('id, course_id, title, description, due_at, items, created_at')
    .in('course_id', courses.map((c) => c.id)).order('created_at', { ascending: false });
  const { data: subs } = await db.from('submissions').select('assignment_id, score, total, submitted_at').eq('student_id', profile.id);
  const items = (as || []).map((a) => ({
    id: a.id,
    course_id: a.course_id,
    course_title: courses.find((c) => c.id === a.course_id)?.title || '',
    title: a.title,
    description: a.description,
    due_at: a.due_at,
    created_at: a.created_at,
    count: a.items.length,
    submission: (subs || []).find((s) => s.assignment_id === a.id) || null,
  }));
  return Response.json({ items });
});

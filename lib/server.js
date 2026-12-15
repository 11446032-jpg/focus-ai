import { createClient } from '@supabase/supabase-js';

// 後端專用：用 service role 金鑰，可以略過 RLS，所以每個 API 都要自己檢查權限。
export function admin() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

// 從請求取出登入者；role 有給的話還會檢查角色
export async function requireUser(req, role) {
  const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!token) throw new HttpError(401, '請先登入');
  const db = admin();
  const { data, error } = await db.auth.getUser(token);
  if (error || !data?.user) throw new HttpError(401, '登入已過期，請重新登入');
  const { data: profile } = await db.from('profiles').select('*').eq('id', data.user.id).single();
  if (!profile) throw new HttpError(401, '找不到使用者資料');
  if (role && profile.role !== role) throw new HttpError(403, '沒有權限');
  return { user: data.user, profile, db };
}

// 老師只能管理自己的課程
export async function requireOwnCourse(db, courseId, teacherId) {
  const { data: course } = await db.from('courses').select('*').eq('id', courseId).single();
  if (!course) throw new HttpError(404, '找不到課程');
  if (course.teacher_id !== teacherId) throw new HttpError(403, '這不是你的課程');
  return course;
}

// 學生必須有修、而且課程已發布
export async function requireEnrolled(db, courseId, studentId) {
  const { data: course } = await db.from('courses').select('*').eq('id', courseId).single();
  if (!course || course.status !== 'published') throw new HttpError(404, '找不到課程');
  const { data: en } = await db.from('enrollments').select('course_id')
    .eq('course_id', courseId).eq('student_id', studentId).maybeSingle();
  if (!en) throw new HttpError(403, '你沒有修這門課');
  return course;
}

// 包住 API：統一把錯誤轉成 JSON，不把內部錯誤細節傳給前端
export function handle(fn) {
  return async (req, ctx) => {
    try {
      return await fn(req, ctx);
    } catch (e) {
      if (e instanceof HttpError) return Response.json({ error: e.message }, { status: e.status });
      console.error(e);
      return Response.json({ error: '伺服器發生錯誤，請稍後再試' }, { status: 500 });
    }
  };
}

// 台灣時間今天 00:00 的 ISO 字串，用來算每日提問數
export function startOfTodayTaipei() {
  const now = new Date();
  const tpe = new Date(now.getTime() + 8 * 3600 * 1000);
  const midnightUtc = Date.UTC(tpe.getUTCFullYear(), tpe.getUTCMonth(), tpe.getUTCDate()) - 8 * 3600 * 1000;
  return new Date(midnightUtc).toISOString();
}

// 每位學生每天可以「成功得到回答」的題數；失敗或影片沒講到的不算
export const DAILY_LIMIT = Number(process.env.DAILY_QUESTION_LIMIT || 20);
export const MAX_QUESTION_CHARS = 50;

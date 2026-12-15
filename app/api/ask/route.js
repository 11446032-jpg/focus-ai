import { handle, requireUser, requireEnrolled, HttpError, startOfTodayTaipei, DAILY_LIMIT, MAX_QUESTION_CHARS } from '@/lib/server';
import { embed, answerFromSegments } from '@/lib/ai';

export const maxDuration = 120;
const THRESHOLD = Number(process.env.SIMILARITY_THRESHOLD || 0.5);

// 只計算今天「成功回答」的題數；出錯、或影片沒講到而拒答的，都不扣額度
async function usedToday(db, studentId) {
  const { count } = await db.from('questions').select('id', { count: 'exact', head: true })
    .eq('student_id', studentId).eq('status', 'answered').gte('created_at', startOfTodayTaipei());
  return count || 0;
}

// 查今天還能問幾題
export const GET = handle(async (req) => {
  const { profile, db } = await requireUser(req, 'student');
  const used = await usedToday(db, profile.id);
  return Response.json({ limit: DAILY_LIMIT, remaining: Math.max(0, DAILY_LIMIT - used) });
});

// 流程 B：學生提問
export const POST = handle(async (req) => {
  const { profile, db } = await requireUser(req, 'student');
  const { courseId, question } = await req.json();
  const q = String(question || '').trim();
  if (!q) throw new HttpError(400, '請輸入問題');
  if (q.length > MAX_QUESTION_CHARS) throw new HttpError(400, `問題最多 ${MAX_QUESTION_CHARS} 字`);

  // 1. 權限與額度
  await requireEnrolled(db, courseId, profile.id);
  const used = await usedToday(db, profile.id);
  if (used >= DAILY_LIMIT) throw new HttpError(429, `今天的 ${DAILY_LIMIT} 題已經問完了，明天再來`);

  // 2. 問題轉向量，3. 找這門課最接近的片段
  const [qv] = await embed([q], 'RETRIEVAL_QUERY');
  const { data: matches, error } = await db.rpc('match_segments', { query_embedding: qv, p_course: courseId, match_count: 5 });
  if (error) throw new HttpError(500, error.message);
  const hits = (matches || []).filter((m) => m.similarity >= THRESHOLD);

  // 4. 分數都太低 → 不呼叫 AI 直接拒答；5. 否則只根據片段生成回答
  let status = 'no_evidence';
  let answer = '這門課的影片裡找不到相關內容，所以我不回答，以免給你跟課堂不一致的資訊。可以換個說法，或直接問老師。';
  let sources = [];
  if (hits.length) {
    const r = await answerFromSegments(q, hits);
    if (r.answerable) {
      const { data: vids } = await db.from('videos').select('id, title, youtube_id')
        .in('id', [...new Set(hits.map((h) => h.video_id))]);
      const vmap = Object.fromEntries((vids || []).map((v) => [v.id, v]));
      status = 'answered';
      answer = r.answer;
      sources = r.used.map((n, i) => {
        const h = hits[n - 1];
        return { n: i + 1, ref: n, video_id: h.video_id, title: vmap[h.video_id]?.title || '', youtube_id: vmap[h.video_id]?.youtube_id || '',
          start_sec: h.start_sec, end_sec: h.end_sec, text: h.text, similarity: h.similarity };
      });
    }
  }

  // 6. 存紀錄（只有 answered 會算進今天的額度）
  const { data: saved, error: e2 } = await db.from('questions')
    .insert({ student_id: profile.id, course_id: courseId, question: q, answer, status, sources })
    .select().single();
  if (e2) throw new HttpError(500, e2.message);

  return Response.json({
    question: saved,
    remaining: Math.max(0, DAILY_LIMIT - used - (status === 'answered' ? 1 : 0)),
    debug: (matches || []).slice(0, 3).map((m) => ({ text: m.text.slice(0, 40), start_sec: m.start_sec, similarity: m.similarity })),
    threshold: THRESHOLD,
  });
});

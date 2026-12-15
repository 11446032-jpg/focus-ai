// 所有 AI 呼叫都集中在這個檔案。之後想換模型或換廠商，只要改這裡。
import { GoogleGenAI } from '@google/genai';

// 主要模型忙線、逾時或不存在時，依序改用備用模型。
// full：逐字稿用，準確度優先；lite：問答與出題用，速度優先
// （Google 會下架舊模型，例如 gemini-2.5-flash 已不開放給新帳號，所以清單以 3.x 為主）
const MODELS = {
  full: [...new Set([process.env.GEMINI_MODEL, 'gemini-3.6-flash', 'gemini-flash-latest', 'gemini-3.5-flash', 'gemini-3.5-flash-lite', 'gemini-flash-lite-latest'].filter(Boolean))],
  lite: [...new Set([process.env.GEMINI_LITE_MODEL, 'gemini-3.5-flash-lite', 'gemini-flash-lite-latest', 'gemini-3.6-flash', 'gemini-flash-latest', 'gemini-3.5-flash'].filter(Boolean))],
};
const EMBED_MODEL = process.env.GEMINI_EMBED_MODEL || 'gemini-embedding-001';
export const EMBED_DIM = 768;

let client;
function ai() {
  if (!process.env.GEMINI_API_KEY) throw new Error('沒有設定 GEMINI_API_KEY');
  if (!client) client = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  return client;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const msgOf = (e) => String(e?.message || e);
const isBusy = (e) => /\b(503|429|500|504)\b|UNAVAILABLE|RESOURCE_EXHAUSTED|DEADLINE|overloaded|high demand|timed? ?out|aborted/i.test(msgOf(e));
const isMissing = (e) => /\b404\b|NOT_FOUND|not found|not supported/i.test(msgOf(e));

// 把 Gemini 的英文錯誤轉成看得懂的中文
export function friendlyAiError(e) {
  const m = msgOf(e);
  if (/API key|API_KEY|PERMISSION_DENIED|\b403\b/i.test(m)) return 'Gemini 金鑰無效或沒有權限，請檢查 GEMINI_API_KEY';
  if (/billing|free tier/i.test(m)) return '這把 Gemini 金鑰沒有免費額度，請換一把個人帳號的金鑰';
  if (isBusy(m)) return 'Gemini 目前太多人使用，請過一兩分鐘再按重試';
  if (/private|unavailable video|cannot access|fileUri/i.test(m)) return 'Gemini 讀不到這支影片，請確認影片是「公開」的';
  if (isMissing(m)) return 'AI 模型暫時無法使用，請稍後再試一次';
  return m.slice(0, 160);
}

// 要求模型回 JSON，並解析。忙線或逾時就重試，再不行換下一個模型
// 金鑰錯誤直接停；其他錯誤（忙線、模型下架、參數不支援）都換下一個模型試
async function askJson(contents, schema, { kind = 'lite', timeout = 20000, tries = 1 } = {}) {
  let res;
  let busyErr;
  let lastErr;
  for (const model of MODELS[kind]) {
    for (let attempt = 0; attempt < tries; attempt++) {
      try {
        res = await ai().models.generateContent({
          model,
          contents,
          config: { responseMimeType: 'application/json', responseSchema: schema, httpOptions: { timeout } },
        });
        break;
      } catch (e) {
        lastErr = e;
        console.warn(`[ai] ${model} 失敗：${msgOf(e).slice(0, 200)}`);
        if (/API key|API_KEY|PERMISSION_DENIED|\b403\b/i.test(msgOf(e))) throw new Error(friendlyAiError(e));
        if (isBusy(e)) { busyErr = e; await sleep(800); continue; }
        break; // 模型不存在或不支援，直接換下一個
      }
    }
    if (res) break;
  }
  // 全部失敗時，優先回報「忙線」，而不是最後一個模型的「已下架」
  if (!res) throw new Error(friendlyAiError(busyErr || lastErr));
  const text = res.text || '';
  try {
    return JSON.parse(text);
  } catch {
    const m = text.match(/[\[{][\s\S]*[\]}]/);
    if (m) return JSON.parse(m[0]);
    throw new Error('AI 回傳的格式無法解析');
  }
}

// "1:05" / "01:02:03" / 65 → 秒數
function toSec(v) {
  if (typeof v === 'number') return v;
  const parts = String(v).trim().split(':').map(Number);
  if (parts.some(Number.isNaN)) return Number(v) || 0;
  return parts.reduce((acc, n) => acc * 60 + n, 0);
}

// 1. 讀公開的 YouTube 影片，產生帶秒數的逐字稿
export async function transcribe(youtubeUrl) {
  const prompt =
    '請完整聽寫這支教學影片的講者內容，產生逐字稿。' +
    '每一句一筆，start 與 end 是該句在影片中的開始、結束秒數（數字）。' +
    '一律使用繁體中文；英文專有名詞保留英文。不要摘要、不要省略。';
  const out = await askJson(
    [{ role: 'user', parts: [{ fileData: { fileUri: youtubeUrl } }, { text: prompt }] }],
    {
      type: 'OBJECT',
      properties: {
        lines: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: { start: { type: 'NUMBER' }, end: { type: 'NUMBER' }, text: { type: 'STRING' } },
            required: ['start', 'end', 'text'],
          },
        },
      },
      required: ['lines'],
    },
    { kind: 'full', timeout: 120000, tries: 2 }
  );
  const lines = (out.lines || [])
    .map((l) => ({ start: toSec(l.start), end: toSec(l.end), text: String(l.text || '').trim() }))
    .filter((l) => l.text)
    .sort((a, b) => a.start - b.start);
  if (!lines.length) throw new Error('沒有產生任何逐字稿，請確認影片是公開的、而且有人聲');
  return lines;
}

// 2. 文字轉向量。task：存片段用 RETRIEVAL_DOCUMENT，學生問題用 RETRIEVAL_QUERY
export async function embed(texts, task = 'RETRIEVAL_DOCUMENT') {
  const out = [];
  for (let i = 0; i < texts.length; i += 50) {
    const batch = texts.slice(i, i + 50);
    let res;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        res = await ai().models.embedContent({
          model: EMBED_MODEL,
          contents: batch,
          config: { taskType: task, outputDimensionality: EMBED_DIM, httpOptions: { timeout: 20000 } },
        });
        break;
      } catch (e) {
        if (!isBusy(e) || attempt === 2) throw new Error(friendlyAiError(e));
        await sleep(1500 * (attempt + 1));
      }
    }
    for (const e of res.embeddings) out.push(e.values);
  }
  return out;
}

// 3. 只根據片段回答
export async function answerFromSegments(question, segs) {
  const ctx = segs.map((s, i) => `［${i + 1}］${s.text}`).join('\n');
  const prompt =
    '你是課程助教。只能根據下面這些課程影片片段回答學生的問題，不能使用片段以外的知識。\n' +
    '如果片段不足以回答，answerable 設為 false，answer 留空。\n' +
    '回答用繁體中文，3 句以內，在用到的句子後面標上片段編號，例如［1］。used 列出用到的片段編號。\n\n' +
    `片段：\n${ctx}\n\n學生的問題：${question}`;
  const out = await askJson([{ role: 'user', parts: [{ text: prompt }] }], {
    type: 'OBJECT',
    properties: {
      answerable: { type: 'BOOLEAN' },
      answer: { type: 'STRING' },
      used: { type: 'ARRAY', items: { type: 'INTEGER' } },
    },
    required: ['answerable', 'answer', 'used'],
  });
  const used = (out.used || []).map(Number).filter((n) => n >= 1 && n <= segs.length);
  return { answerable: !!out.answerable && used.length > 0, answer: String(out.answer || ''), used };
}

// 4. 根據片段出 3 題四選一模擬題
export async function quizFromSegments(segs) {
  const ctx = segs.map((s, i) => `［${i + 1}］${s.text}`).join('\n');
  const prompt =
    '根據下面的課程影片片段，出 3 題四選一的選擇題，幫學生複習這些觀念。\n' +
    '只能考片段裡講到的內容。answer 是正確選項的索引（0 到 3），explanation 用一句話說明為什麼，' +
    'source 是出題根據的片段編號。用繁體中文。\n\n' + `片段：\n${ctx}`;
  const out = await askJson([{ role: 'user', parts: [{ text: prompt }] }], {
    type: 'OBJECT',
    properties: {
      items: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: {
            question: { type: 'STRING' },
            options: { type: 'ARRAY', items: { type: 'STRING' } },
            answer: { type: 'INTEGER' },
            explanation: { type: 'STRING' },
            source: { type: 'INTEGER' },
          },
          required: ['question', 'options', 'answer', 'explanation', 'source'],
        },
      },
    },
    required: ['items'],
  });
  return (out.items || [])
    .filter((q) => Array.isArray(q.options) && q.options.length >= 2 && q.answer >= 0 && q.answer < q.options.length)
    .slice(0, 3)
    .map((q) => {
      const s = segs[(q.source || 1) - 1] || segs[0];
      return { ...q, video_id: s.video_id, start_sec: s.start_sec, end_sec: s.end_sec };
    });
}

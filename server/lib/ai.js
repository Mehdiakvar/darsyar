// lib/ai.js — اتصال به Gemini (Interactions API) برای تولید فلش‌کارت و گره‌های چارت از جزوهٔ جلسه
// مستندات: POST {BASE}/v1beta/interactions + هدر x-goog-api-key + Api-Revision
// خروجی ساختاریافته با response_format + schema

const BASE = (process.env.GEMINI_BASE_URL || 'https://generativelanguage.googleapis.com').replace(/\/+$/, '');
const API_VERSION = process.env.GEMINI_API_VERSION || 'v1beta';
const API_REVISION = process.env.GEMINI_API_REVISION || '2026-05-20';
export const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-3.8-flash';
const THINKING = process.env.GEMINI_THINKING || 'low';
const MAX_OUT = Number(process.env.GEMINI_MAX_OUTPUT_TOKENS || 16384);
const TIMEOUT_MS = Number(process.env.GEMINI_TIMEOUT_MS || 100000);
const KEY = process.env.GEMINI_API_KEY || '';

export const aiConfigured = () => !!KEY;

export class AiError extends Error {
  constructor(message, detail) {
    super(message);
    this.name = 'AiError';
    this.detail = detail;
  }
}

// ---------- دستور سیستمی (فارسی) ----------
const SYSTEM = `تو دستیار آموزشی «درسیار» هستی و دقیقاً دو وظیفه داری:

۱) فلش‌کارت: از متن جزوهٔ جلسهٔ داده‌شده فلش‌کارت مرور بساز.
- جلوی کارت: پرسش کوتاه، تعریف یک اصطلاح، یا یک مفهوم کلیدی.
- پشت کارت: پاسخ دقیق و کوتاه (حداکثر ۳ جمله).
- تعداد کارت‌ها باید متناسب با حجم و دشواری مطالب باشد؛ معمولاً بین ۸ تا ۲۵ کارت. جلسهٔ کم‌حجم یعنی کارت کمتر؛ جلسهٔ متراکم و دشوار یعنی کارت بیشتر.
- هر کارت فقط یک نکتهٔ مشخص و مستقل را پوشش دهد؛ از کارت‌های مبهم، تکراری یا خیلی کلی پرهیز کن.
- تعاریف، فرمول‌ها، طبقه‌بندی‌ها، مراحل، مقایسه‌ها و علائم/نشانه‌ها بهترین موضوع کارت هستند.
- به همان زبان جزوه بنویس (جزوهٔ فارسی = کارت فارسی) و اصطلاح علمی مهم غیرفارسی را داخل پرانتز نگه دار.

۲) چارت درختی: چارت درختیِ فعلیِ درس به تو داده می‌شود (اگر «(خالی)» بود یعنی درس تازه شروع شده و ساختار اولیه را باید بسازی).
- فقط بخش‌های «جدید» را برگردان؛ بخش‌های موجود را تکرار یا تغییر نده.
- به هر بخش جدید یک «کلید موقت» یکتا بده (مثل k1، k2، …).
- parent_key باید یکی از این‌ها باشد: «root» برای سطح اصلی، کلید یک بخش موجود (مثل n12 — همان عدد داخل [] در چارت)، یا کلید موقت بخش جدیدی که قبلاً در همین پاسخ برگردانده‌ای.
- ترتیب آیتم‌ها از والد به فرزند باشد (والد همیشه قبل از فرزندش بیاید).
- عنوان هر بخش کوتاه باشد (۲ تا ۶ کلمه) و note توضیح تک‌جمله‌ایِ اختیاری است.
- سرفصل‌های سطح اصلی موضوع‌های کلی درس هستند و زیربخش‌ها جزئیات همان جلسه.

پاسخ را فقط به فرمت JSON خواسته‌شده بده؛ هیچ توضیح اضافه ننویس.`;

// ---------- شِمای خروجی ----------
const RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    flashcards: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          front: { type: 'string', description: 'جلوی کارت: پرسش یا مفهوم کلیدی' },
          back: { type: 'string', description: 'پشت کارت: پاسخ کوتاه و دقیق' },
        },
        required: ['front', 'back'],
      },
    },
    chart_nodes: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          key: { type: 'string', description: 'کلید موقت این بخش جدید، مثل k1' },
          title: { type: 'string', description: 'عنوان کوتاه بخش (۲ تا ۶ کلمه)' },
          parent_key: { type: 'string', description: '«root» یا کلید بخش موجود (nعدد) یا کلید موقت بخش جدید قبلی' },
          note: { type: 'string', description: 'توضیح تک‌جمله‌ای اختیاری' },
        },
        required: ['key', 'title', 'parent_key'],
      },
    },
  },
  required: ['flashcards', 'chart_nodes'],
};

// ---------- ساخت ورودی ----------
export function buildTreeOutline(nodes) {
  // nodes: [{id, parent_id, title}] → طرح تودرتوی متنی با کلید n{id}
  if (!nodes || nodes.length === 0) return '(خالی)';
  const byParent = new Map();
  for (const n of nodes) {
    const p = n.parent_id == null ? null : Number(n.parent_id);
    if (!byParent.has(p)) byParent.set(p, []);
    byParent.get(p).push(n);
  }
  const lines = [];
  const walk = (parent, depth) => {
    const kids = (byParent.get(parent) || []).slice().sort((a, b) => (a.position || 0) - (b.position || 0) || a.id - b.id);
    for (const k of kids) {
      lines.push('  '.repeat(depth) + `[n${k.id}] ${k.title}`);
      walk(k.id, depth + 1);
    }
  };
  walk(null, 0);
  return lines.join('\n') || '(خالی)';
}

function buildInput({ courseName, sessionTitle, sessionNo, noteText, outline }) {
  return [
    `نام درس: ${courseName}`,
    `جلسهٔ شمارهٔ ${sessionNo}: ${sessionTitle}`,
    '',
    '=== چارت فعلی درس (nعدد = کلید بخش موجود؛ برای parent_key استفاده کن) ===',
    outline,
    '',
    '=== متن جزوهٔ این جلسه ===',
    noteText.trim(),
  ].join('\n');
}

// ---------- استخراج متن پاسخ (مقاوم در برابر تغییر شکل) ----------
function extractText(resp) {
  if (!resp || typeof resp !== 'object') return '';
  if (typeof resp.output_text === 'string' && resp.output_text.trim()) return resp.output_text;
  if (Array.isArray(resp.outputs)) {
    const texts = resp.outputs
      .filter((o) => o && typeof o === 'object' && (o.type === 'text' || typeof o.text === 'string'))
      .map((o) => (typeof o.text === 'string' ? o.text : ''))
      .filter(Boolean);
    if (texts.length) return texts.join('');
  }
  if (Array.isArray(resp.candidates)) {
    // سازگاری با شکل قدیمی generateContent
    const parts = (resp.candidates[0] && resp.candidates[0].content && resp.candidates[0].content.parts) || [];
    const t = parts.map((p) => (p && typeof p.text === 'string' ? p.text : '')).join('');
    if (t.trim()) return t;
  }
  // جستجوی عمیق: نخستین رشته‌ای که JSON مورد انتظار است
  const seen = new Set();
  const walk = (v) => {
    if (!v || typeof v !== 'object' || seen.has(v)) return '';
    seen.add(v);
    for (const val of Object.values(v)) {
      if (typeof val === 'string' && val.includes('flashcards') && val.trim().startsWith('{')) return val;
      if (typeof val === 'object') {
        const r = walk(val);
        if (r) return r;
      }
    }
    return '';
  };
  return walk(resp);
}

function parseJsonLoose(text) {
  let t = String(text || '').trim();
  t = t.replace(/^```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '');
  try {
    return JSON.parse(t);
  } catch {}
  const i = t.indexOf('{');
  const j = t.lastIndexOf('}');
  if (i >= 0 && j > i) {
    const slice = t.slice(i, j + 1);
    try {
      return JSON.parse(slice);
    } catch {}
    try {
      return JSON.parse(slice.replace(/,\s*([}\]])/g, '$1'));
    } catch {}
  }
  return null;
}

// ---------- پاک‌سازی و اعتبارسنجی خروجی ----------
export function sanitizeAiResult(raw) {
  const out = { flashcards: [], chart_nodes: [] };
  if (!raw || typeof raw !== 'object') return out;
  const seenFronts = new Set();
  if (Array.isArray(raw.flashcards)) {
    for (const c of raw.flashcards) {
      if (!c || typeof c !== 'object') continue;
      const front = String(c.front || '').trim().slice(0, 500);
      const back = String(c.back || '').trim().slice(0, 2000);
      if (!front || !back) continue;
      const k = front.toLowerCase();
      if (seenFronts.has(k)) continue;
      seenFronts.add(k);
      out.flashcards.push({ front, back });
      if (out.flashcards.length >= 60) break;
    }
  }
  if (Array.isArray(raw.chart_nodes)) {
    const seenKeys = new Set();
    for (const n of raw.chart_nodes) {
      if (!n || typeof n !== 'object') continue;
      const key = String(n.key || '').trim().toLowerCase().slice(0, 24);
      const title = String(n.title || '').trim().slice(0, 160);
      const parent_key = String(n.parent_key || 'root').trim().toLowerCase().slice(0, 24) || 'root';
      const note = String(n.note || '').trim().slice(0, 400);
      if (!title || !key) continue;
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
      out.chart_nodes.push({ key, title, parent_key, note });
      if (out.chart_nodes.length >= 80) break;
    }
  }
  return out;
}

// ---------- فراخوانی اصلی ----------
export async function generateSessionMaterial({ courseName, sessionTitle, sessionNo, noteText, chartNodes }) {
  const outline = buildTreeOutline(chartNodes);

  // حالت آزمایشی محلی (بدون فراخوانی واقعی)
  if (process.env.GEMINI_MOCK === '1') return mockGenerate({ noteText, chartNodes });

  if (!KEY) throw new AiError('کلید API هوش مصنوعی روی سرور تنظیم نشده است.');

  const body = {
    model: GEMINI_MODEL,
    input: buildInput({ courseName, sessionTitle, sessionNo, noteText, outline }),
    system_instruction: SYSTEM,
    store: false,
    generation_config: { thinking_level: THINKING, max_output_tokens: MAX_OUT },
    response_format: { type: 'text', mime_type: 'application/json', schema: RESPONSE_SCHEMA },
  };

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  let resp = null;
  try {
    const r = await fetch(`${BASE}/${API_VERSION}/interactions`, {
      method: 'POST',
      headers: {
        'x-goog-api-key': KEY,
        'Content-Type': 'application/json',
        'Api-Revision': API_REVISION,
      },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    let data = null;
    try {
      data = await r.json();
    } catch {}
    if (!r.ok) throw httpError(r.status, data);
    resp = data;
  } catch (e) {
    if (e instanceof AiError) throw e;
    if (e.name === 'AbortError') throw new AiError('پاسخ هوش مصنوعی بیش از حد طول کشید؛ دوباره تلاش کن.');
    throw new AiError('ارتباط با سرویس هوش مصنوعی برقرار نشد.', String(e.message || e));
  } finally {
    clearTimeout(timer);
  }

  const text = extractText(resp);
  if (!text.trim()) throw new AiError('پاسخ هوش مصنوعی خالی بود؛ دوباره تلاش کن.', JSON.stringify(resp).slice(0, 400));
  const parsed = parseJsonLoose(text);
  if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.flashcards)) {
    throw new AiError('خروجی هوش مصنوعی قابل تفسیر نبود؛ دوباره تلاش کن.', text.slice(0, 300));
  }
  return sanitizeAiResult(parsed);
}

// ---------- تست اتصال ----------
export async function pingGemini() {
  if (!KEY) throw new AiError('کلید API هوش مصنوعی روی سرور تنظیم نشده است.');
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 30000);
  try {
    const r = await fetch(`${BASE}/${API_VERSION}/interactions`, {
      method: 'POST',
      headers: {
        'x-goog-api-key': KEY,
        'Content-Type': 'application/json',
        'Api-Revision': API_REVISION,
      },
      body: JSON.stringify({
        model: GEMINI_MODEL,
        input: 'فقط یک کلمه بنویس: سلام',
        store: false,
        generation_config: { thinking_level: 'low', max_output_tokens: 256 },
      }),
      signal: ctrl.signal,
    });
    let data = null;
    try {
      data = await r.json();
    } catch {}
    if (!r.ok) throw httpError(r.status, data);
    const t = extractText(data);
    return { ok: true, model: GEMINI_MODEL, reply: String(t).slice(0, 80) };
  } catch (e) {
    if (e instanceof AiError) throw e;
    if (e.name === 'AbortError') throw new AiError('پاسخ تست بیش از حد طول کشید.');
    throw new AiError('ارتباط با سرویس هوش مصنوعی برقرار نشد.', String(e.message || e));
  } finally {
    clearTimeout(timer);
  }
}

// ---------- خطاهای HTTP ----------
function httpError(status, data) {
  const msg = String((data && data.error && data.error.message) || '');
  let fa = 'خطا در سرویس هوش مصنوعی.';
  if (status === 400 && /location/i.test(msg)) fa = 'موقعیت مکانی سرور برای این API مجاز نیست.';
  else if (status === 400 && /API key not valid|API_KEY_INVALID/i.test(msg)) fa = 'کلید API نامعتبر است.';
  else if (status === 401 || status === 403) fa = 'کلید API نامعتبر است یا دسترسی به این مدل را ندارد.';
  else if (status === 404) fa = `مدل «${GEMINI_MODEL}» پیدا نشد.`;
  else if (status === 429) fa = 'محدودیت تعداد درخواست به هوش مصنوعی؛ چند دقیقه بعد دوباره تلاش کن.';
  else if (status >= 500) fa = 'سرویس هوش مصنوعی موقتاً در دسترس نیست؛ کمی بعد دوباره تلاش کن.';
  return new AiError(fa, `HTTP ${status}: ${msg.slice(0, 300)}`);
}

// ---------- حالت آزمایشی محلی ----------
function mockGenerate({ noteText, chartNodes }) {
  const sentences = String(noteText || '')
    .split(/[.!؟?;\n؛]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 8);
  const n = Math.max(3, Math.min(10, Math.ceil(sentences.length / 2) || 3));
  const flashcards = [];
  for (let i = 0; i < n; i++) {
    const s = sentences[i % Math.max(1, sentences.length)] || `نکتهٔ ${i + 1} جزوه`;
    flashcards.push({ front: `پرسش آزمایشی ${i + 1} — ${s.slice(0, 50)}`, back: s });
  }
  const firstExisting = (chartNodes || [])[0];
  const chart_nodes = [
    { key: 'k1', title: 'موضوع اصلی (آزمایشی)', parent_key: firstExisting ? `n${firstExisting.id}` : 'root', note: 'تولیدشده در حالت آزمایشی' },
    { key: 'k2', title: 'زیربخش (آزمایشی)', parent_key: 'k1', note: '' },
  ];
  return { flashcards, chart_nodes };
}

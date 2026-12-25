import { Attachment, ChatMessage, DEFAULT_BASE_URL, ModelInfo, VideoMode } from '../types';
import { formatDuration } from './media';

export function normalizeBaseUrl(raw?: string): string {
  const trimmed = (raw || DEFAULT_BASE_URL).trim().replace(/\/+$/, '');
  if (!trimmed) return DEFAULT_BASE_URL;
  return trimmed;
}

export function inferProvider(modelId: string, ownedBy?: string): string {
  if (modelId.includes('/')) {
    return modelId.split('/')[0];
  }
  const lower = modelId.toLowerCase();
  if (lower.startsWith('gpt') || lower.startsWith('o1') || lower.startsWith('o3') || lower.startsWith('o4') || lower.includes('openai')) return 'openai';
  if (lower.includes('claude')) return 'anthropic';
  if (lower.includes('gemini') || lower.includes('gemma')) return 'google';
  if (lower.includes('deepseek')) return 'deepseek';
  if (lower.includes('llama')) return 'meta';
  if (lower.includes('qwen')) return 'qwen';
  if (lower.includes('mistral') || lower.includes('mixtral') || lower.includes('pixtral')) return 'mistral';
  if (lower.includes('grok')) return 'xai';
  if (lower.includes('kimi') || lower.includes('moonshot')) return 'moonshot';
  if (lower.includes('glm')) return 'zhipu';
  return ownedBy || 'other';
}

export function inferVisionSupport(modelId: string): boolean {
  const lower = modelId.toLowerCase();
  return (
    lower.includes('vision') ||
    lower.includes('-vl') ||
    lower.includes('gpt-4o') ||
    lower.includes('gpt-4.1') ||
    lower.includes('gpt-5') ||
    lower.includes('o3') ||
    lower.includes('o4') ||
    lower.includes('gemini') ||
    lower.includes('claude-3') ||
    lower.includes('claude-4') ||
    lower.includes('claude-sonnet') ||
    lower.includes('claude-opus') ||
    lower.includes('claude-haiku') ||
    lower.includes('pixtral') ||
    lower.includes('grok-2-vision') ||
    lower.includes('grok-4') ||
    lower.includes('multimodal') ||
    lower.includes('kimi-vl')
  );
}

export function isFreeModel(
  modelId: string,
  meta?: { pricing?: { prompt?: string | number; completion?: string | number }; is_free?: boolean; free?: boolean }
): boolean {
  const lower = modelId.toLowerCase();
  if (lower.endsWith(':free') || lower.includes(':free-') || lower.includes('/free') || lower.includes('(free)')) {
    return true;
  }
  if (meta?.is_free === true || meta?.free === true) return true;
  if (meta?.pricing) {
    const p = Number(meta.pricing.prompt);
    const c = Number(meta.pricing.completion);
    if (Number.isFinite(p) && Number.isFinite(c) && p === 0 && c === 0) return true;
  }
  return false;
}

export function isBillingErrorMessage(text: string): boolean {
  const lower = text.toLowerCase();
  return (
    lower.includes('balance is empty') ||
    lower.includes('billing') ||
    lower.includes('رصيدك') ||
    lower.includes('الرصيد غير كاف') ||
    lower.includes('add credit') ||
    lower.includes('paid model')
  );
}

function mapHttpError(status: number, bodyText: string): string {
  let detail = '';
  try {
    const parsed = JSON.parse(bodyText) as { error?: { message?: string } | string; message?: string };
    if (typeof parsed.error === 'string') detail = parsed.error;
    else if (parsed.error?.message) detail = parsed.error.message;
    else if (parsed.message) detail = parsed.message;
  } catch {
    detail = bodyText.slice(0, 260);
  }

  const suffix = detail ? `\n(${detail})` : '';

  // UnoRouter returns HTTP 403 when balance is $0 on a paid model
  if (isBillingErrorMessage(detail || bodyText)) {
    return `رصيدك في حساب UnoRouter غير كافٍ لتشغيل هذا النموذج المدفوع. يمكنك التبديل إلى نموذج مجاني (ينتهي بـ :free) من قائمة النماذج، أو شحن رصيدك في UnoRouter.${suffix}`;
  }

  switch (status) {
    case 401:
      return `مفتاح API غير صالح أو منتهي الصلاحية. تحقق من المفتاح من لوحة تحكم UnoRouter.${suffix}`;
    case 402:
      return `الرصيد غير كافٍ في حساب UnoRouter أو المفتاح وصل إلى حده الأقصى.${suffix}`;
    case 403:
      return `غير مصرح بهذا المفتاح أو بهذا النموذج.${suffix}`;
    case 404:
      return `النموذج المختار أو الرابط غير موجود. جرب اختيار نموذج آخر أو تحقق من رابط API.${suffix}`;
    case 413:
      return `حجم المرفقات أكبر من المسموح به لدى النموذج. جرب تقليل عدد الصور أو مدة/عدد إطارات الفيديو.${suffix}`;
    case 429:
      return `تم تجاوز عدد الطلبات المسموح به مؤقتاً. انتظر قليلاً ثم أعد المحاولة.${suffix}`;
    case 400:
      return `الطلب غير مقبول من النموذج (قد لا يدعم هذا النموذج الصور أو الفيديو).${suffix}`;
    default:
      if (status >= 500) {
        return `خطأ مؤقت من خادم UnoRouter (${status}). أعد المحاولة بعد قليل.${suffix}`;
      }
      return `فشل الاتصال (${status}).${suffix}`;
  }
}

export async function fetchUnoRouterModels(baseUrl: string, apiKey: string): Promise<ModelInfo[]> {
  const url = `${normalizeBaseUrl(baseUrl)}/models`;
  let res: Response;
  try {
    res = await fetch(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${apiKey.trim()}`,
      },
    });
  } catch {
    throw new Error('تعذر الوصول إلى خادم UnoRouter. تحقق من الاتصال بالإنترنت أو من رابط API.');
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(mapHttpError(res.status, errText));
  }

  const data = (await res.json()) as {
    data?: Array<{
      id: string;
      owned_by?: string;
      pricing?: { prompt?: string | number; completion?: string | number };
      is_free?: boolean;
      free?: boolean;
    }>;
  };
  const rawList = Array.isArray(data.data) ? data.data : [];

  const uniqueMap = new Map<string, ModelInfo>();
  for (const item of rawList) {
    if (!item?.id || uniqueMap.has(item.id)) continue;
    uniqueMap.set(item.id, {
      id: item.id,
      ownedBy: item.owned_by || 'unorouter',
      provider: inferProvider(item.id, item.owned_by),
      supportsVisionHint: inferVisionSupport(item.id),
      isFree: isFreeModel(item.id, item),
    });
  }

  return Array.from(uniqueMap.values()).sort((a, b) => {
    if (a.isFree !== b.isFree) return a.isFree ? -1 : 1;
    return a.id.localeCompare(b.id);
  });
}

type OpenAIContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } }
  | { type: 'video_url'; video_url: { url: string } };

function buildMessageContent(
  text: string,
  attachments: Attachment[] | undefined,
  defaultVideoMode: VideoMode
): string | OpenAIContentPart[] {
  if (!attachments || attachments.length === 0) {
    return text;
  }

  const parts: OpenAIContentPart[] = [];
  if (text.trim()) {
    parts.push({ type: 'text', text });
  }

  for (const att of attachments) {
    if (att.kind === 'image' && att.dataUrl) {
      parts.push({
        type: 'image_url',
        image_url: { url: att.dataUrl },
      });
    } else if (att.kind === 'video') {
      const mode = att.videoMode ?? defaultVideoMode;
      if (mode === 'direct' && att.dataUrl) {
        parts.push({
          type: 'text',
          text: `[مقطع فيديو مرفق: ${att.name} - المدة ${formatDuration(att.durationSec)}]`,
        });
        parts.push({
          type: 'video_url',
          video_url: { url: att.dataUrl },
        });
      } else if (att.frames && att.frames.length > 0) {
        parts.push({
          type: 'text',
          text: `[مقطع فيديو مرفق: ${att.name}، المدة الإجمالية ${formatDuration(att.durationSec)}، هذه ${att.frames.length} إطارات رئيسية مستخرجة بالترتيب الزمني لتحليل المقطع]`,
        });
        for (const frame of att.frames) {
          parts.push({
            type: 'text',
            text: `إطار عند الثانية ${formatDuration(frame.timestampSec)}:`,
          });
          parts.push({
            type: 'image_url',
            image_url: { url: frame.dataUrl },
          });
        }
      } else if (att.thumbnailUrl) {
        parts.push({
          type: 'image_url',
          image_url: { url: att.thumbnailUrl },
        });
      }
    }
  }

  if (parts.length === 0) return text || '';
  return parts;
}

export interface StreamChatOptions {
  baseUrl: string;
  apiKey: string;
  model: string;
  messages: ChatMessage[];
  systemPrompt?: string;
  temperature?: number;
  streamEnabled?: boolean;
  defaultVideoMode: VideoMode;
  signal?: AbortSignal;
  onDelta: (chunk: string) => void;
}

export async function sendChatCompletion(opts: StreamChatOptions): Promise<string> {
  const url = `${normalizeBaseUrl(opts.baseUrl)}/chat/completions`;
  const payloadMessages: Array<{ role: 'system' | 'user' | 'assistant'; content: string | OpenAIContentPart[] }> = [];

  if (opts.systemPrompt?.trim()) {
    payloadMessages.push({
      role: 'system',
      content: opts.systemPrompt.trim(),
    });
  }

  for (const msg of opts.messages) {
    if (msg.role === 'system') continue;
    if (msg.role === 'assistant' && msg.error && !msg.content.trim()) continue;
    payloadMessages.push({
      role: msg.role,
      content: buildMessageContent(msg.content, msg.attachments, opts.defaultVideoMode),
    });
  }

  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${opts.apiKey.trim()}`,
  };

  const makeRequest = (stream: boolean) =>
    fetch(url, {
      method: 'POST',
      headers,
      signal: opts.signal,
      body: JSON.stringify({
        model: opts.model,
        messages: payloadMessages,
        temperature: typeof opts.temperature === 'number' ? opts.temperature : 0.7,
        stream,
      }),
    });

  let res: Response;
  const wantStream = opts.streamEnabled !== false;

  try {
    res = await makeRequest(wantStream);
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    throw new Error('تعذر الاتصال بخادم UnoRouter. تأكد من الإنترنت أو من إعدادات رابط API.');
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(mapHttpError(res.status, errText));
  }

  const contentType = res.headers.get('content-type') || '';

  // Non-streaming JSON response (either requested or server returned JSON anyway)
  if (!wantStream || !res.body || contentType.includes('application/json')) {
    const json = (await res.json()) as {
      choices?: Array<{ message?: { content?: string | Array<{ text?: string }> }; delta?: { content?: string } }>;
    };
    const rawContent = json.choices?.[0]?.message?.content ?? json.choices?.[0]?.delta?.content ?? '';
    const text = Array.isArray(rawContent)
      ? rawContent.map((p) => p.text ?? '').join('')
      : String(rawContent ?? '');
    if (text) opts.onDelta(text);
    return text;
  }

  // SSE streaming parser
  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let fullText = '';

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith(':')) continue;
        if (!trimmed.startsWith('data:')) continue;
        const dataStr = trimmed.slice(5).trim();
        if (dataStr === '[DONE]') {
          return fullText;
        }
        try {
          const parsed = JSON.parse(dataStr) as {
            choices?: Array<{
              delta?: { content?: string; reasoning_content?: string };
              message?: { content?: string };
            }>;
            error?: { message?: string };
          };
          if (parsed.error?.message) {
            throw new Error(parsed.error.message);
          }
          const delta =
            parsed.choices?.[0]?.delta?.content ??
            parsed.choices?.[0]?.message?.content ??
            '';
          if (delta) {
            fullText += delta;
            opts.onDelta(delta);
          }
        } catch (parseErr) {
          if (parseErr instanceof Error && !parseErr.message.includes('JSON')) {
            throw parseErr;
          }
        }
      }
    }
  } finally {
    reader.releaseLock();
  }

  return fullText;
}

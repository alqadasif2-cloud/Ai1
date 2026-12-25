import { Attachment, VideoFrame, VideoMode } from '../types';

export function formatBytes(bytes: number): string {
  if (!bytes || bytes < 1024) return `${bytes || 0} بايت`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(0)} ك.ب`;
  const mb = kb / 1024;
  return `${mb.toFixed(1)} م.ب`;
}

export function formatDuration(seconds?: number): string {
  if (!seconds || !Number.isFinite(seconds)) return '0:00';
  const total = Math.max(0, Math.round(seconds));
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('تعذر قراءة الملف'));
    reader.readAsDataURL(file);
  });
}

/**
 * Compress and resize image to keep API payloads crisp and fast.
 * Preserves GIF/WebP/PNG cleanly when small, otherwise encodes to JPEG.
 */
export async function processImageFile(file: File): Promise<Attachment> {
  const rawUrl = await fileToDataUrl(file);
  const maxDim = 1600;
  const quality = 0.84;

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('تعذر فك ترميز الصورة'));
      el.src = rawUrl;
    });

    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const shouldReencode = scale < 1 || file.size > 1_200_000 || file.type === 'image/heic' || file.type === 'image/heif';

    if (!shouldReencode) {
      return {
        id: generateId(),
        kind: 'image',
        name: file.name || 'image.jpg',
        mimeType: file.type || 'image/jpeg',
        size: file.size,
        dataUrl: rawUrl,
      };
    }

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('no canvas ctx');
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    const compressedUrl = canvas.toDataURL('image/jpeg', quality);
    const approxBytes = Math.round((compressedUrl.length * 3) / 4);

    return {
      id: generateId(),
      kind: 'image',
      name: file.name || 'image.jpg',
      mimeType: 'image/jpeg',
      size: approxBytes,
      dataUrl: compressedUrl,
    };
  } catch {
    return {
      id: generateId(),
      kind: 'image',
      name: file.name || 'image.jpg',
      mimeType: file.type || 'image/jpeg',
      size: file.size,
      dataUrl: rawUrl,
    };
  }
}

function seekVideo(video: HTMLVideoElement, timeSec: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const onSeeked = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new Error('تعذر قراءة إطار الفيديو'));
    };
    const timer = window.setTimeout(() => {
      cleanup();
      resolve();
    }, 3500);

    const cleanup = () => {
      window.clearTimeout(timer);
      video.removeEventListener('seeked', onSeeked);
      video.removeEventListener('error', onError);
    };

    video.addEventListener('seeked', onSeeked, { once: true });
    video.addEventListener('error', onError, { once: true });
    video.currentTime = timeSec;
  });
}

/**
 * Processes a video clip: extracts evenly spaced keyframes so ANY vision model
 * on UnoRouter can analyze it, while also storing the clip for local playback
 * and optional direct `video_url` sending.
 */
export async function processVideoFile(
  file: File,
  frameCount: number,
  videoMode: VideoMode
): Promise<Attachment> {
  const maxDirectStoreBytes = 25 * 1024 * 1024; // 25MB local clip cap
  if (file.size > maxDirectStoreBytes) {
    throw new Error('حجم الفيديو كبير جداً (الحد الأقصى 25 ميجابايت). يرجى قص المقطع أو تقليل جودته.');
  }

  const dataUrl = await fileToDataUrl(file);
  const objectUrl = URL.createObjectURL(file);

  const frames: VideoFrame[] = [];
  let durationSec = 0;
  let thumbnailUrl = '';

  try {
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'metadata';
    video.src = objectUrl;

    await new Promise<void>((resolve, reject) => {
      const timeout = window.setTimeout(() => reject(new Error('انتهت مهلة تحميل الفيديو')), 8000);
      video.onloadedmetadata = () => {
        window.clearTimeout(timeout);
        resolve();
      };
      video.onerror = () => {
        window.clearTimeout(timeout);
        reject(new Error('صيغة الفيديو غير مدعومة في هذا المتصفح'));
      };
    });

    durationSec = Number.isFinite(video.duration) ? video.duration : 0;
    const count = Math.max(2, Math.min(10, frameCount || 6));
    const maxDim = 960;
    const vw = video.videoWidth || 640;
    const vh = video.videoHeight || 360;
    const scale = Math.min(1, maxDim / Math.max(vw, vh));

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(vw * scale));
    canvas.height = Math.max(1, Math.round(vh * scale));
    const ctx = canvas.getContext('2d');

    if (ctx && durationSec > 0) {
      for (let i = 0; i < count; i++) {
        const fraction = count === 1 ? 0.5 : (i + 0.5) / count;
        const ts = Math.min(Math.max(0.05, durationSec * fraction), Math.max(0.05, durationSec - 0.05));
        await seekVideo(video, ts);
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const frameDataUrl = canvas.toDataURL('image/jpeg', 0.72);
        frames.push({ timestampSec: ts, dataUrl: frameDataUrl });
      }
      thumbnailUrl = frames[0]?.dataUrl ?? '';
    }
  } finally {
    URL.revokeObjectURL(objectUrl);
  }

  return {
    id: generateId(),
    kind: 'video',
    name: file.name || 'video.mp4',
    mimeType: file.type || 'video/mp4',
    size: file.size,
    dataUrl,
    thumbnailUrl,
    durationSec,
    frames,
    videoMode,
  };
}

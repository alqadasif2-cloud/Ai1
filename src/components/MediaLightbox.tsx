import { X } from 'lucide-react';
import { Attachment } from '../types';
import { formatBytes, formatDuration } from '../lib/media';

interface MediaLightboxProps {
  attachment: Attachment | null;
  onClose: () => void;
}

export function MediaLightbox({ attachment, onClose }: MediaLightboxProps) {
  if (!attachment) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-black/92 p-4 pt-safe pb-safe"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div className="flex items-center justify-between gap-4 pb-3 text-white">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{attachment.name}</p>
          <p className="text-xs text-white/65 tabular-nums">
            {attachment.kind === 'video' ? `فيديو · ${formatDuration(attachment.durationSec)} · ` : 'صورة · '}
            {formatBytes(attachment.size)}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-white/10 text-white transition-colors hover:bg-white/20 shrink-0"
          aria-label="إغلاق المعاينة"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div
        className="flex flex-1 items-center justify-center overflow-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {attachment.kind === 'image' ? (
          <img
            src={attachment.dataUrl}
            alt={attachment.name}
            className="max-h-full max-w-full rounded-xl object-contain"
          />
        ) : (
          <div className="flex w-full max-w-3xl flex-col gap-4">
            {attachment.dataUrl ? (
              <video
                src={attachment.dataUrl}
                controls
                autoPlay
                playsInline
                className="max-h-[70vh] w-full rounded-xl bg-black"
              />
            ) : (
              <p className="text-center text-sm text-white/70">المقطع الأصلي غير مخزن محلياً.</p>
            )}
            {attachment.frames && attachment.frames.length > 0 && (
              <div>
                <p className="mb-2 text-xs text-white/70">
                  الإطارات المستخرجة المرسلة للنموذج ({attachment.frames.length})
                </p>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                  {attachment.frames.map((frame, i) => (
                    <div key={i} className="overflow-hidden rounded-lg bg-white/5">
                      <img
                        src={frame.dataUrl}
                        alt={`إطار ${i + 1}`}
                        className="aspect-video w-full object-cover"
                      />
                      <p className="px-1.5 py-0.5 text-center font-mono text-[10px] text-white/70 tabular-nums">
                        {formatDuration(frame.timestampSec)}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

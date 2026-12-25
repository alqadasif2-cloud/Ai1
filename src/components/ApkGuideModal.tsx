import { useState } from 'react';
import { Check, Copy, Smartphone, X } from 'lucide-react';

interface ApkGuideModalProps {
  open: boolean;
  onClose: () => void;
}

export function ApkGuideModal({ open, onClose }: ApkGuideModalProps) {
  const [copiedPath, setCopiedPath] = useState(false);

  if (!open) return null;

  const copyWorkflowPath = async () => {
    try {
      await navigator.clipboard.writeText('.github/workflows/build-apk.yml');
      setCopiedPath(true);
      window.setTimeout(() => setCopiedPath(false), 1800);
    } catch {
      // Ignore
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl border border-slate-200 bg-white dark:border-white/10 dark:bg-[#181A1F] sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-slate-300 dark:bg-white/20 sm:hidden" />

        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-white/10">
          <div className="flex items-center gap-2.5">
            <Smartphone className="h-5 w-5 text-[#10A37F]" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              بناء ملف Android APK عبر GitHub Actions
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
            aria-label="إغلاق"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="overflow-y-auto px-5 py-5 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
          <p className="mb-4">
            تم تجهيز المشروع بالكامل بإعدادات Capacitor 9 وملف أتمتة GitHub Actions جاهز لبناء ملف APK بدون أخطاء.
          </p>

          <div className="mb-5 flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 dark:border-white/10 dark:bg-[#111315]">
            <code dir="ltr" className="truncate font-mono text-xs text-slate-800 dark:text-slate-200">
              .github/workflows/build-apk.yml
            </code>
            <button
              type="button"
              onClick={copyWorkflowPath}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-[#0D8A6B] transition-colors hover:bg-[#10A37F]/10 dark:text-[#10A37F] whitespace-nowrap shrink-0"
            >
              {copiedPath ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copiedPath ? 'تم النسخ' : 'نسخ المسار'}</span>
            </button>
          </div>

          <ol className="space-y-3.5">
            <li className="border-b border-slate-100 pb-3 dark:border-white/5">
              <p className="font-semibold text-slate-900 dark:text-white">1. ارفع المشروع إلى مستودع GitHub</p>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                ادفع الملفات إلى الفرع الرئيسي <code dir="ltr" className="font-mono">main</code> أو <code dir="ltr" className="font-mono">master</code>. يبدأ البناء تلقائياً بمجرد الرفع.
              </p>
            </li>
            <li className="border-b border-slate-100 pb-3 dark:border-white/5">
              <p className="font-semibold text-slate-900 dark:text-white">2. افتح تبويب Actions</p>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                ستجد مهمة باسم <span className="font-medium">Build Android APK</span>. يمكنك أيضاً تشغيلها يدوياً من زر Run workflow.
              </p>
            </li>
            <li className="border-b border-slate-100 pb-3 dark:border-white/5">
              <p className="font-semibold text-slate-900 dark:text-white">3. بيئة بناء متوافقة تلقائياً</p>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                تستخدم المهمة Node 24 وJava 21 وAndroid SDK 37 (مع بديل تلقائي لـ API 36)، وتضيف أذونات الإنترنت والكاميرا والصور والفيديو تلقائياً داخل <code dir="ltr" className="font-mono">AndroidManifest.xml</code>.
              </p>
            </li>
            <li>
              <p className="font-semibold text-slate-900 dark:text-white">4. حمّل وثبّت ملف APK</p>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                بعد اكتمال المهمة، نزّل الملف من قسم <span className="font-medium">Artifacts</span> باسم <code dir="ltr" className="font-mono">UnoChat-debug-apk</code> ثم فك الضغط وثبّت <code dir="ltr" className="font-mono">app-debug.apk</code> على هاتفك.
              </p>
            </li>
          </ol>
        </div>

        <div className="border-t border-slate-200 px-5 py-3.5 dark:border-white/10">
          <button
            type="button"
            onClick={onClose}
            className="flex h-11 w-full items-center justify-center rounded-xl bg-[#0D8A6B] text-sm font-medium text-white transition-colors hover:bg-[#0B775C] dark:bg-[#10A37F] dark:hover:bg-[#0E9271]"
          >
            فهمت
          </button>
        </div>
      </div>
    </div>
  );
}

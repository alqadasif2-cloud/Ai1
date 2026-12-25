import { ChangeEvent, useRef, useState } from 'react';
import {
  Check,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { ApiKeyEntry, AppSettings, DEFAULT_BASE_URL, VideoMode } from '../types';
import { generateId } from '../lib/media';
import { fetchUnoRouterModels, normalizeBaseUrl } from '../lib/unorouter';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onModelsFetched: (modelsCount: number, keyId: string, baseUrl: string, apiKey: string) => Promise<void>;
  onExportBackup: () => void;
  onImportBackup: (file: File) => Promise<number>;
  onClearAllConversations: () => Promise<void>;
  conversationCount: number;
}

type SettingsTab = 'keys' | 'chat' | 'storage';

function maskKey(key: string): string {
  const trimmed = key.trim();
  if (trimmed.length <= 10) return '••••••••';
  return `${trimmed.slice(0, 6)}••••••${trimmed.slice(-4)}`;
}

export function SettingsModal({
  open,
  onClose,
  settings,
  onUpdateSettings,
  onModelsFetched,
  onExportBackup,
  onImportBackup,
  onClearAllConversations,
  conversationCount,
}: SettingsModalProps) {
  const [tab, setTab] = useState<SettingsTab>('keys');
  const [label, setLabel] = useState('');
  const [keyValue, setKeyValue] = useState('');
  const [baseUrl, setBaseUrl] = useState(DEFAULT_BASE_URL);
  const [showNewKey, setShowNewKey] = useState(false);
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [testingId, setTestingId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!open) return null;

  const handleAddKey = async () => {
    const trimmedKey = keyValue.trim();
    if (!trimmedKey) {
      setStatusMessage({ kind: 'error', text: 'يرجى لصق مفتاح API من لوحة تحكم UnoRouter أولاً.' });
      return;
    }

    const normalizedUrl = normalizeBaseUrl(baseUrl);
    const entry: ApiKeyEntry = {
      id: generateId(),
      label: label.trim() || `مفتاح ${settings.apiKeys.length + 1}`,
      key: trimmedKey,
      baseUrl: normalizedUrl,
      createdAt: Date.now(),
    };

    const nextKeys = [entry, ...settings.apiKeys];
    onUpdateSettings({
      apiKeys: nextKeys,
      activeKeyId: entry.id,
    });

    setLabel('');
    setKeyValue('');
    setStatusMessage(null);
    setTestingId(entry.id);

    try {
      const models = await fetchUnoRouterModels(normalizedUrl, trimmedKey);
      await onModelsFetched(models.length, entry.id, normalizedUrl, trimmedKey);
      setStatusMessage({
        kind: 'success',
        text: `تم حفظ المفتاح والاتصال بنجاح. تم جلب ${models.length} نموذج متاح.`,
      });
    } catch (err) {
      setStatusMessage({
        kind: 'error',
        text: `تم حفظ المفتاح محلياً، لكن تعذر جلب النماذج: ${err instanceof Error ? err.message : 'خطأ غير معروف'}`,
      });
    } finally {
      setTestingId(null);
    }
  };

  const handleTestExistingKey = async (entry: ApiKeyEntry) => {
    setTestingId(entry.id);
    setStatusMessage(null);
    try {
      const models = await fetchUnoRouterModels(entry.baseUrl, entry.key);
      await onModelsFetched(models.length, entry.id, entry.baseUrl, entry.key);
      setStatusMessage({
        kind: 'success',
        text: `المفتاح "${entry.label}" يعمل بنجاح (${models.length} نموذج متاح).`,
      });
    } catch (err) {
      setStatusMessage({
        kind: 'error',
        text: err instanceof Error ? err.message : 'فشل اختبار الاتصال',
      });
    } finally {
      setTestingId(null);
    }
  };

  const handleActivateKey = (entry: ApiKeyEntry) => {
    onUpdateSettings({ activeKeyId: entry.id });
    setStatusMessage({ kind: 'success', text: `تم تفعيل "${entry.label}".` });
    void onModelsFetched(0, entry.id, entry.baseUrl, entry.key);
  };

  const handleDeleteKey = (id: string) => {
    const remaining = settings.apiKeys.filter((k) => k.id !== id);
    const nextActive = settings.activeKeyId === id ? (remaining[0]?.id ?? null) : settings.activeKeyId;
    onUpdateSettings({ apiKeys: remaining, activeKeyId: nextActive });
    setStatusMessage(null);
  };

  const handleImportFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const count = await onImportBackup(file);
      setStatusMessage({ kind: 'success', text: `تم استيراد ${count} محادثة بنجاح.` });
    } catch (err) {
      setStatusMessage({
        kind: 'error',
        text: err instanceof Error ? err.message : 'تعذر استيراد الملف',
      });
    }
  };

  const handleClearChats = async () => {
    if (!confirmClear) {
      setConfirmClear(true);
      return;
    }
    await onClearAllConversations();
    setConfirmClear(false);
    setStatusMessage({ kind: 'success', text: 'تم مسح جميع المحادثات المحفوظة.' });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl border border-slate-200 bg-white dark:border-white/10 dark:bg-[#181A1F] sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-slate-300 dark:bg-white/20 sm:hidden" />

        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-white/10">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            الإعدادات ومفاتيح UnoRouter
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
            aria-label="إغلاق"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-1 border-b border-slate-200 px-4 py-2 dark:border-white/10">
          {(
            [
              { id: 'keys', label: 'المفاتيح والاتصال' },
              { id: 'chat', label: 'المحادثة والوسائط' },
              { id: 'storage', label: 'الحفظ والنسخ' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTab(item.id);
                setStatusMessage(null);
                setConfirmClear(false);
              }}
              className={`min-h-[38px] rounded-lg px-3.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                tab === item.id
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto px-5 py-5">
          {statusMessage && (
            <div
              className={`mb-4 rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-line ${
                statusMessage.kind === 'success'
                  ? 'border-[#10A37F]/30 bg-[#10A37F]/10 text-[#0B775C] dark:text-[#6EE7C7]'
                  : 'border-red-300 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300'
              }`}
            >
              {statusMessage.text}
            </div>
          )}

          {tab === 'keys' && (
            <div className="space-y-6">
              {/* Add new key */}
              <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-white/10 dark:bg-[#111315]">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    إضافة مفتاح UnoRouter جديد
                  </h3>
                  <a
                    href="https://unorouter.com/en/dashboard"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#0D8A6B] hover:underline dark:text-[#10A37F] whitespace-nowrap shrink-0"
                  >
                    <span>جلب مفتاح</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs text-slate-600 dark:text-slate-400">
                      اسم المفتاح (اختياري)
                    </label>
                    <input
                      type="text"
                      value={label}
                      onChange={(e) => setLabel(e.target.value)}
                      placeholder="مثال: مفتاح GPT الرئيسي"
                      className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-[#10A37F] focus:outline-none dark:border-white/10 dark:bg-[#181A1F] dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-slate-600 dark:text-slate-400">
                      رابط API الأساسي
                    </label>
                    <input
                      type="url"
                      dir="ltr"
                      value={baseUrl}
                      onChange={(e) => setBaseUrl(e.target.value)}
                      placeholder={DEFAULT_BASE_URL}
                      className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 font-mono text-xs text-slate-900 focus:border-[#10A37F] focus:outline-none dark:border-white/10 dark:bg-[#181A1F] dark:text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs text-slate-600 dark:text-slate-400">
                    مفتاح API
                  </label>
                  <div className="relative">
                    <input
                      type={showNewKey ? 'text' : 'password'}
                      dir="ltr"
                      value={keyValue}
                      onChange={(e) => setKeyValue(e.target.value)}
                      placeholder="sk-..."
                      autoComplete="off"
                      className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-11 pr-3 font-mono text-sm text-slate-900 focus:border-[#10A37F] focus:outline-none dark:border-white/10 dark:bg-[#181A1F] dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewKey((v) => !v)}
                      className="absolute left-1 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
                      aria-label={showNewKey ? 'إخفاء المفتاح' : 'إظهار المفتاح'}
                    >
                      {showNewKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleAddKey}
                  disabled={!keyValue.trim() || testingId !== null}
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#0D8A6B] text-sm font-medium text-white transition-colors hover:bg-[#0B775C] disabled:opacity-40 dark:bg-[#10A37F] dark:hover:bg-[#0E9271]"
                >
                  <Plus className="h-4 w-4" />
                  <span>{testingId ? 'جاري التحقق وجلب النماذج...' : 'حفظ وتفعيل المفتاح'}</span>
                </button>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  تُحفظ المفاتيح محلياً على جهازك فقط وتُرسل مباشرة إلى خادم UnoRouter دون أي وسيط.
                </p>
              </div>

              {/* Saved keys list */}
              <div>
                <h3 className="mb-2.5 text-sm font-semibold text-slate-900 dark:text-white">
                  المفاتيح المحفوظة ({settings.apiKeys.length})
                </h3>
                {settings.apiKeys.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-300 px-4 py-8 text-center text-xs text-slate-500 dark:border-white/15 dark:text-slate-400">
                    لا توجد مفاتيح محفوظة بعد. أضف مفتاحك بالأعلى للبدء.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 dark:divide-white/10 dark:border-white/10">
                    {settings.apiKeys.map((entry) => {
                      const isActive = entry.id === settings.activeKeyId;
                      const isRevealed = Boolean(revealedIds[entry.id]);
                      return (
                        <div key={entry.id} className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <KeyRound className={`h-4 w-4 shrink-0 ${isActive ? 'text-[#10A37F]' : 'text-slate-400'}`} />
                              <span className="truncate text-sm font-medium text-slate-900 dark:text-white">
                                {entry.label}
                              </span>
                              {isActive && (
                                <span className="text-xs font-medium text-[#0D8A6B] dark:text-[#10A37F]">
                                  · مفعّل
                                </span>
                              )}
                            </div>
                            <p dir="ltr" className="mt-1 truncate text-right font-mono text-xs text-slate-500 dark:text-slate-400">
                              {isRevealed ? entry.key : maskKey(entry.key)}
                            </p>
                            <p dir="ltr" className="mt-0.5 truncate text-right font-mono text-[11px] text-slate-400">
                              {entry.baseUrl}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            {!isActive && (
                              <button
                                type="button"
                                onClick={() => handleActivateKey(entry)}
                                className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-[#10A37F]/12 px-3 text-xs font-medium text-[#0D8A6B] hover:bg-[#10A37F]/20 dark:text-[#6EE7C7]"
                              >
                                <Check className="h-3.5 w-3.5" />
                                <span>تفعيل</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleTestExistingKey(entry)}
                              disabled={testingId === entry.id}
                              className="inline-flex min-h-[36px] items-center rounded-lg border border-slate-200 px-3 text-xs text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/10"
                            >
                              {testingId === entry.id ? 'جاري الفحص...' : 'اختبار'}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setRevealedIds((prev) => ({ ...prev, [entry.id]: !prev[entry.id] }))
                              }
                              className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-white/10"
                              aria-label={isRevealed ? 'إخفاء' : 'إظهار'}
                            >
                              {isRevealed ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteKey(entry.id)}
                              className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10"
                              aria-label="حذف المفتاح"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'chat' && (
            <div className="space-y-6">
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-900 dark:text-white">
                  التعليمات الأساسية (System Prompt)
                </label>
                <textarea
                  value={settings.systemPrompt}
                  onChange={(e) => onUpdateSettings({ systemPrompt: e.target.value })}
                  rows={4}
                  placeholder="مثال: أجب دائماً باللغة العربية الواضحة والمنظمة مع أمثلة عملية..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-900 focus:border-[#10A37F] focus:outline-none dark:border-white/10 dark:bg-[#111315] dark:text-white"
                />
              </div>

              <div className="flex items-center justify-between border-t border-slate-100 pt-4 dark:border-white/5">
                <div>
                  <p className="text-sm font-medium text-slate-900 dark:text-white">البث المباشر للرد (Streaming)</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">عرض الإجابة كلمة بكلمة فور وصولها</p>
                </div>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ streamEnabled: !settings.streamEnabled })}
                  className={`relative h-7 w-12 rounded-full transition-colors ${
                    settings.streamEnabled ? 'bg-[#10A37F]' : 'bg-slate-300 dark:bg-white/20'
                  }`}
                  role="switch"
                  aria-checked={settings.streamEnabled}
                >
                  <span
                    className={`absolute top-1 h-5 w-5 rounded-full bg-white transition-transform ${
                      settings.streamEnabled ? 'right-6' : 'right-1'
                    }`}
                  />
                </button>
              </div>

              <div className="border-t border-slate-100 pt-4 dark:border-white/5">
                <div className="mb-2 flex items-center justify-between">
                  <label className="text-sm font-medium text-slate-900 dark:text-white">
                    درجة الإبداع (Temperature)
                  </label>
                  <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {settings.temperature.toFixed(1)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={2}
                  step={0.1}
                  value={settings.temperature}
                  onChange={(e) => onUpdateSettings({ temperature: parseFloat(e.target.value) })}
                  className="w-full accent-[#10A37F]"
                />
              </div>

              <div className="space-y-3 border-t border-slate-100 pt-4 dark:border-white/5">
                <p className="text-sm font-medium text-slate-900 dark:text-white">
                  طريقة إرسال مقاطع الفيديو
                </p>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {(
                    [
                      {
                        id: 'frames',
                        title: 'إطارات رئيسية (موصى به)',
                        desc: 'يستخرج صوراً متسلسلة من المقطع ليفهمه أي نموذج يدعم الصور على UnoRouter.',
                      },
                      {
                        id: 'direct',
                        title: 'إرسال مباشر (video_url)',
                        desc: 'يرسل ملف الفيديو كاملاً للنماذج التي تقبل الفيديو مباشرة فقط.',
                      },
                    ] as Array<{ id: VideoMode; title: string; desc: string }>
                  ).map((option) => (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => onUpdateSettings({ videoMode: option.id })}
                      className={`rounded-xl border p-3.5 text-right transition-colors ${
                        settings.videoMode === option.id
                          ? 'border-[#10A37F] bg-[#10A37F]/10'
                          : 'border-slate-200 hover:bg-slate-50 dark:border-white/10 dark:hover:bg-white/5'
                      }`}
                    >
                      <p className="text-xs font-semibold text-slate-900 dark:text-white">{option.title}</p>
                      <p className="mt-1 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                        {option.desc}
                      </p>
                    </button>
                  ))}
                </div>

                {settings.videoMode === 'frames' && (
                  <div className="pt-2">
                    <div className="mb-1.5 flex items-center justify-between">
                      <label className="text-xs text-slate-600 dark:text-slate-400">
                        عدد الإطارات المستخرجة من كل مقطع
                      </label>
                      <span className="font-mono text-xs text-slate-700 dark:text-slate-200 tabular-nums">
                        {settings.videoFrameCount} إطارات
                      </span>
                    </div>
                    <input
                      type="range"
                      min={2}
                      max={10}
                      step={1}
                      value={settings.videoFrameCount}
                      onChange={(e) => onUpdateSettings({ videoFrameCount: parseInt(e.target.value, 10) })}
                      className="w-full accent-[#10A37F]"
                    />
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'storage' && (
            <div className="space-y-5">
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-white/10 dark:bg-[#111315]">
                <p className="text-sm font-medium text-slate-900 dark:text-white">
                  الحفظ المحلي التلقائي (IndexedDB)
                </p>
                <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  تُحفظ جميع المحادثات والصور ومقاطع الفيديو داخل ذاكرة التطبيق تلقائياً عند كل رسالة، وتبقى محفوظة بالكامل عند إغلاق التطبيق أو إعادة تشغيل الهاتف.
                </p>
                <p className="mt-3 text-xs text-slate-700 dark:text-slate-300 tabular-nums">
                  عدد المحادثات المحفوظة: <span className="font-semibold">{conversationCount}</span>
                </p>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={onExportBackup}
                  disabled={conversationCount === 0}
                  className="flex h-12 items-center justify-center gap-2 rounded-xl border border-slate-200 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-40 dark:border-white/10 dark:text-slate-100 dark:hover:bg-white/5"
                >
                  <Download className="h-4 w-4" />
                  <span>تصدير نسخة احتياطية</span>
                </button>

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex h-12 items-center justify-center gap-2 rounded-xl border border-slate-200 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-50 dark:border-white/10 dark:text-slate-100 dark:hover:bg-white/5"
                >
                  <Upload className="h-4 w-4" />
                  <span>استيراد نسخة احتياطية</span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json,.json"
                  onChange={handleImportFile}
                  className="hidden"
                />
              </div>

              <div className="border-t border-slate-200 pt-5 dark:border-white/10">
                <button
                  type="button"
                  onClick={handleClearChats}
                  disabled={conversationCount === 0}
                  className={`flex h-11 w-full items-center justify-center gap-2 rounded-xl text-sm font-medium transition-colors disabled:opacity-40 ${
                    confirmClear
                      ? 'bg-red-600 text-white hover:bg-red-700'
                      : 'border border-red-200 text-red-600 hover:bg-red-50 dark:border-red-500/30 dark:text-red-400 dark:hover:bg-red-500/10'
                  }`}
                >
                  <Trash2 className="h-4 w-4" />
                  <span>
                    {confirmClear ? 'اضغط مرة أخرى لتأكيد حذف جميع المحادثات' : 'مسح جميع المحادثات'}
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

import { useEffect, useMemo, useState } from 'react';
import { Check, Plus, RefreshCw, Search, Star, X } from 'lucide-react';
import { ModelInfo } from '../types';
import { inferProvider, inferVisionSupport, isFreeModel } from '../lib/unorouter';

interface ModelPickerModalProps {
  open: boolean;
  onClose: () => void;
  models: ModelInfo[];
  loading: boolean;
  error: string | null;
  activeModel: string;
  favoriteModels: string[];
  customModels: string[];
  hasApiKey: boolean;
  initialFilter?: string;
  onSelectModel: (modelId: string) => void;
  onToggleFavorite: (modelId: string) => void;
  onAddCustomModel: (modelId: string) => void;
  onRefresh: () => void;
  onOpenSettings: () => void;
}

export function ModelPickerModal({
  open,
  onClose,
  models,
  loading,
  error,
  activeModel,
  favoriteModels,
  customModels,
  hasApiKey,
  initialFilter,
  onSelectModel,
  onToggleFavorite,
  onAddCustomModel,
  onRefresh,
  onOpenSettings,
}: ModelPickerModalProps) {
  const [query, setQuery] = useState('');
  const [selectedProvider, setSelectedProvider] = useState<string>(initialFilter || 'all');
  const [customInput, setCustomInput] = useState('');

  useEffect(() => {
    if (open && initialFilter) {
      setSelectedProvider(initialFilter);
    }
  }, [open, initialFilter]);

  const allModels = useMemo(() => {
    const map = new Map<string, ModelInfo>();
    for (const cm of customModels) {
      map.set(cm, {
        id: cm,
        ownedBy: 'custom',
        provider: inferProvider(cm),
        supportsVisionHint: inferVisionSupport(cm),
        isFree: isFreeModel(cm),
        isCustom: true,
      });
    }
    for (const m of models) {
      map.set(m.id, { ...m, isCustom: customModels.includes(m.id) });
    }
    return Array.from(map.values());
  }, [models, customModels]);

  const freeCount = useMemo(() => allModels.filter((m) => m.isFree).length, [allModels]);

  const providers = useMemo(() => {
    const counts = new Map<string, number>();
    for (const m of allModels) {
      counts.set(m.provider, (counts.get(m.provider) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([name]) => name);
  }, [allModels]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allModels
      .filter((m) => {
        if (selectedProvider === 'free') {
          if (!m.isFree) return false;
        } else if (selectedProvider === 'favorites') {
          if (!favoriteModels.includes(m.id)) return false;
        } else if (selectedProvider !== 'all' && m.provider !== selectedProvider) {
          return false;
        }
        if (!q) return true;
        return m.id.toLowerCase().includes(q) || m.provider.toLowerCase().includes(q);
      })
      .sort((a, b) => {
        const aFav = favoriteModels.includes(a.id) ? 0 : 1;
        const bFav = favoriteModels.includes(b.id) ? 0 : 1;
        if (aFav !== bFav) return aFav - bFav;
        if (a.isFree !== b.isFree) return a.isFree ? -1 : 1;
        return a.id.localeCompare(b.id);
      });
  }, [allModels, query, selectedProvider, favoriteModels]);

  if (!open) return null;

  const handleAddCustom = () => {
    const trimmed = customInput.trim();
    if (!trimmed) return;
    onAddCustomModel(trimmed);
    onSelectModel(trimmed);
    setCustomInput('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl border border-slate-200 bg-white dark:border-white/10 dark:bg-[#181A1F] sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-slate-300 dark:bg-white/20 sm:hidden" />

        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5 dark:border-white/10">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">اختيار النموذج</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {allModels.length > 0 ? `${allModels.length} نموذج متاح` : 'من حسابك في UnoRouter'}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading || !hasApiKey}
              className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl text-slate-600 transition-colors hover:bg-slate-100 disabled:opacity-40 dark:text-slate-300 dark:hover:bg-white/10"
              aria-label="تحديث النماذج"
              title="تحديث قائمة النماذج"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
              aria-label="إغلاق"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Search & Custom model */}
        <div className="space-y-3 border-b border-slate-200 px-5 py-3.5 dark:border-white/10">
          <div className="relative">
            <Search className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="ابحث باسم النموذج أو المزود..."
              className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 pr-10 pl-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#10A37F] focus:outline-none dark:border-white/10 dark:bg-[#111315] dark:text-white"
            />
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              dir="ltr"
              value={customInput}
              onChange={(e) => setCustomInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleAddCustom();
              }}
              placeholder="أو اكتب معرّف نموذج مخصص مثل gpt-4o"
              className="h-10 min-w-0 flex-1 rounded-xl border border-slate-200 bg-transparent px-3 font-mono text-xs text-slate-900 placeholder:text-right placeholder:font-sans placeholder:text-slate-400 focus:border-[#10A37F] focus:outline-none dark:border-white/10 dark:text-white"
            />
            <button
              type="button"
              onClick={handleAddCustom}
              disabled={!customInput.trim()}
              className="inline-flex h-10 items-center gap-1 rounded-xl bg-slate-900 px-3.5 text-xs font-medium text-white transition-colors hover:bg-slate-800 disabled:opacity-40 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200 whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>إضافة</span>
            </button>
          </div>

          {/* Filter controls */}
          {(providers.length > 0 || favoriteModels.length > 0) && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              <button
                type="button"
                onClick={() => setSelectedProvider('all')}
                className={`min-h-[34px] rounded-lg px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  selectedProvider === 'all'
                    ? 'bg-[#0D8A6B] text-white dark:bg-[#10A37F]'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10'
                }`}
              >
                الكل
              </button>
              <button
                type="button"
                onClick={() => setSelectedProvider('free')}
                className={`min-h-[34px] rounded-lg px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                  selectedProvider === 'free'
                    ? 'bg-[#0D8A6B] text-white dark:bg-[#10A37F]'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10'
                }`}
              >
                {freeCount > 0 ? `المجانية (${freeCount})` : 'المجانية'}
              </button>
              {favoriteModels.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedProvider('favorites')}
                  className={`min-h-[34px] rounded-lg px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    selectedProvider === 'favorites'
                      ? 'bg-[#0D8A6B] text-white dark:bg-[#10A37F]'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10'
                  }`}
                >
                  المفضلة
                </button>
              )}
              {providers.map((prov) => (
                <button
                  key={prov}
                  type="button"
                  onClick={() => setSelectedProvider(prov)}
                  className={`min-h-[34px] rounded-lg px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    selectedProvider === prov
                      ? 'bg-[#0D8A6B] text-white dark:bg-[#10A37F]'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10'
                  }`}
                >
                  {prov}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* List */}
        <div className="flex-1 overflow-y-auto px-3 py-2">
          {!hasApiKey ? (
            <div className="flex flex-col items-center justify-center px-4 py-12 text-center">
              <p className="text-sm font-medium text-slate-900 dark:text-white">
                لم يتم إضافة مفتاح UnoRouter بعد
              </p>
              <p className="mt-1.5 max-w-sm text-xs text-slate-500 dark:text-slate-400">
                أضف مفتاح API من لوحة تحكم UnoRouter لجلب جميع النماذج المتاحة لحسابك تلقائياً.
              </p>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenSettings();
                }}
                className="mt-4 h-11 rounded-xl bg-[#0D8A6B] px-5 text-sm font-medium text-white transition-colors hover:bg-[#0B775C] dark:bg-[#10A37F] dark:hover:bg-[#0E9271]"
              >
                إضافة مفتاح API
              </button>
            </div>
          ) : loading && allModels.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
              جاري جلب النماذج من UnoRouter...
            </div>
          ) : error && allModels.length === 0 ? (
            <div className="mx-2 my-6 rounded-xl border border-red-200 bg-red-50 p-4 text-center text-xs text-red-700 dark:border-red-500/20 dark:bg-red-500/10 dark:text-red-300">
              <p className="whitespace-pre-line">{error}</p>
              <p className="mt-2 text-slate-600 dark:text-slate-300">
                يمكنك إعادة المحاولة أو إدخال معرّف النموذج يدوياً بالأعلى.
              </p>
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
              لا توجد نماذج مطابقة لبحثك.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-white/5">
              {filtered.map((model) => {
                const isActive = model.id === activeModel;
                const isFav = favoriteModels.includes(model.id);
                return (
                  <div
                    key={model.id}
                    className={`flex min-h-[56px] items-center justify-between gap-2 rounded-xl px-2.5 transition-colors ${
                      isActive ? 'bg-[#10A37F]/10' : 'hover:bg-slate-50 dark:hover:bg-white/5'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelectModel(model.id);
                        onClose();
                      }}
                      className="flex min-w-0 flex-1 items-center gap-3 py-2.5 text-right"
                    >
                      <div className="flex h-5 w-5 shrink-0 items-center justify-center">
                        {isActive && <Check className="h-4 w-4 text-[#0D8A6B] dark:text-[#10A37F]" />}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p
                          dir="ltr"
                          className="break-all text-right font-mono text-sm font-medium text-slate-900 dark:text-white"
                        >
                          {model.id}
                        </p>
                        <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                          <span>{model.provider}</span>
                          {model.isFree && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-medium text-[#0D8A6B] dark:text-[#10A37F]">مجاني</span>
                            </>
                          )}
                          {model.supportsVisionHint && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>يدعم الصور</span>
                            </>
                          )}
                          {model.isCustom && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>مخصص</span>
                            </>
                          )}
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => onToggleFavorite(model.id)}
                      className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-slate-100 hover:text-amber-500 dark:hover:bg-white/10"
                      aria-label={isFav ? 'إزالة من المفضلة' : 'إضافة للمفضلة'}
                    >
                      <Star className={`h-4 w-4 ${isFav ? 'fill-amber-400 text-amber-400' : ''}`} />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

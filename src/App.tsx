import {
  ChangeEvent,
  ClipboardEvent,
  KeyboardEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ArrowUp,
  Camera,
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  Image as ImageIcon,
  KeyRound,
  Loader2,
  Menu,
  MessageSquarePlus,
  Paperclip,
  Play,
  RotateCcw,
  Square,
  Video,
  X,
} from 'lucide-react';
import {
  AppSettings,
  Attachment,
  ChatMessage,
  Conversation,
  ModelInfo,
} from './types';
import {
  clearAllConversations,
  deleteConversation,
  exportConversationsJson,
  importConversationsJson,
  loadAllConversations,
  loadSettings,
  saveConversation,
  saveSettings,
} from './lib/storage';
import {
  formatDuration,
  generateId,
  processImageFile,
  processVideoFile,
} from './lib/media';
import { fetchUnoRouterModels, isBillingErrorMessage, isFreeModel, sendChatCompletion } from './lib/unorouter';
import { Sidebar } from './components/Sidebar';
import { ModelPickerModal } from './components/ModelPickerModal';
import { SettingsModal } from './components/SettingsModal';
import { ApkGuideModal } from './components/ApkGuideModal';
import { MarkdownMessage } from './components/MarkdownMessage';
import { MediaLightbox } from './components/MediaLightbox';

function formatTime(ts: number): string {
  try {
    return new Intl.DateTimeFormat('ar-EG', {
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ts));
  } catch {
    return '';
  }
}

function buildTitle(text: string, attachments: Attachment[]): string {
  const cleaned = text.trim().replace(/\s+/g, ' ');
  if (cleaned) return cleaned.length > 42 ? `${cleaned.slice(0, 42)}…` : cleaned;
  const hasVideo = attachments.some((a) => a.kind === 'video');
  const hasImage = attachments.some((a) => a.kind === 'image');
  if (hasVideo) return 'تحليل مقطع فيديو';
  if (hasImage) return 'تحليل صورة';
  return 'محادثة جديدة';
}

const STARTER_PROMPTS = [
  'اشرح لي فكرة معقدة بأسلوب بسيط مع مثال عملي',
  'اكتب لي كوداً نظيفاً ومنظماً لحل مشكلة برمجية',
  'ساعدني في صياغة رسالة احترافية ومختصرة',
  'اقترح خطة يومية عملية لرفع الإنتاجية',
];

export default function App() {
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [dbReady, setDbReady] = useState(false);

  const [models, setModels] = useState<ModelInfo[]>([]);
  const [modelsLoading, setModelsLoading] = useState(false);
  const [modelsError, setModelsError] = useState<string | null>(null);

  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : false
  );
  const [modelModalOpen, setModelModalOpen] = useState(false);
  const [modelPickerFilter, setModelPickerFilter] = useState<string>('all');
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [apkGuideOpen, setApkGuideOpen] = useState(false);
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const [lightboxAttachment, setLightboxAttachment] = useState<Attachment | null>(null);

  const [input, setInput] = useState('');
  const [pendingAttachments, setPendingAttachments] = useState<Attachment[]>([]);
  const [mediaBusy, setMediaBusy] = useState<string | null>(null);
  const [composerNotice, setComposerNotice] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const attachMenuRef = useRef<HTMLDivElement>(null);

  const activeKey = useMemo(() => {
    if (!settings.apiKeys.length) return null;
    return settings.apiKeys.find((k) => k.id === settings.activeKeyId) ?? settings.apiKeys[0];
  }, [settings.apiKeys, settings.activeKeyId]);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConversationId) ?? null,
    [conversations, activeConversationId]
  );

  // Sync theme with <html> and meta theme-color
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', settings.theme === 'dark' ? '#111315' : '#FFFFFF');
    }
    saveSettings(settings);
  }, [settings]);

  // Load persisted conversations from IndexedDB on startup
  useEffect(() => {
    let mounted = true;
    loadAllConversations()
      .then((list) => {
        if (!mounted) return;
        setConversations(list);
        if (list.length > 0) {
          setActiveConversationId(list[0].id);
        }
      })
      .finally(() => {
        if (mounted) setDbReady(true);
      });
    return () => {
      mounted = false;
    };
  }, []);

  // Fetch models from UnoRouter whenever active key changes
  const refreshModels = useCallback(
    async (baseUrl?: string, apiKey?: string) => {
      const targetUrl = baseUrl ?? activeKey?.baseUrl;
      const targetKey = apiKey ?? activeKey?.key;
      if (!targetUrl || !targetKey) {
        setModels([]);
        setModelsError(null);
        return;
      }
      setModelsLoading(true);
      setModelsError(null);
      try {
        const fetched = await fetchUnoRouterModels(targetUrl, targetKey);
        setModels(fetched);
        setSettings((prev) => {
          if (prev.activeModel || fetched.length === 0) return prev;
          const freePreferred = fetched.find((m) => m.isFree);
          const preferred =
            freePreferred?.id ??
            fetched.find((m) => /gpt-4o|claude|gemini/i.test(m.id))?.id ??
            fetched[0].id;
          return { ...prev, activeModel: preferred };
        });
      } catch (err) {
        setModelsError(err instanceof Error ? err.message : 'تعذر جلب النماذج');
      } finally {
        setModelsLoading(false);
      }
    },
    [activeKey?.baseUrl, activeKey?.key]
  );

  useEffect(() => {
    if (activeKey?.key) {
      void refreshModels(activeKey.baseUrl, activeKey.key);
    } else {
      setModels([]);
    }
  }, [activeKey?.id, activeKey?.baseUrl, activeKey?.key, refreshModels]);

  // Close attach popover on outside click
  useEffect(() => {
    if (!attachMenuOpen) return;
    const handleClick = (e: MouseEvent) => {
      if (attachMenuRef.current && !attachMenuRef.current.contains(e.target as Node)) {
        setAttachMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [attachMenuOpen]);

  // Auto-grow textarea height
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [input]);

  // Smooth scroll to bottom when new messages arrive
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: isGenerating ? 'auto' : 'smooth' });
  }, [activeConversation?.messages.length, isGenerating, activeConversation?.messages[activeConversation.messages.length - 1]?.content]);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleToggleFavorite = (modelId: string) => {
    setSettings((prev) => {
      const exists = prev.favoriteModels.includes(modelId);
      return {
        ...prev,
        favoriteModels: exists
          ? prev.favoriteModels.filter((m) => m !== modelId)
          : [modelId, ...prev.favoriteModels],
      };
    });
  };

  const handleAddCustomModel = (modelId: string) => {
    setSettings((prev) => ({
      ...prev,
      customModels: prev.customModels.includes(modelId)
        ? prev.customModels
        : [modelId, ...prev.customModels],
    }));
  };

  const handleNewChat = () => {
    abortRef.current?.abort();
    setIsGenerating(false);
    setActiveConversationId(null);
    setInput('');
    setPendingAttachments([]);
    setComposerNotice(null);
  };

  const handleRenameChat = async (id: string, title: string) => {
    let updated: Conversation | null = null;
    setConversations((prev) =>
      prev.map((c) => {
        if (c.id !== id) return c;
        updated = { ...c, title, updatedAt: Date.now() };
        return updated;
      })
    );
    if (updated) await saveConversation(updated);
  };

  const handleDeleteChat = async (id: string) => {
    await deleteConversation(id);
    setConversations((prev) => {
      const remaining = prev.filter((c) => c.id !== id);
      if (activeConversationId === id) {
        setActiveConversationId(remaining[0]?.id ?? null);
      }
      return remaining;
    });
  };

  const handleClearAllChats = async () => {
    abortRef.current?.abort();
    setIsGenerating(false);
    await clearAllConversations();
    setConversations([]);
    setActiveConversationId(null);
  };

  const handleImportBackup = async (file: File) => {
    const count = await importConversationsJson(file);
    const list = await loadAllConversations();
    setConversations(list);
    if (list.length > 0 && !activeConversationId) {
      setActiveConversationId(list[0].id);
    }
    return count;
  };

  // Media handling
  const processSelectedFiles = async (files: FileList | File[]) => {
    const list = Array.from(files);
    if (list.length === 0) return;
    setComposerNotice(null);

    for (const file of list) {
      try {
        if (file.type.startsWith('image/')) {
          setMediaBusy('جاري تجهيز الصورة...');
          const att = await processImageFile(file);
          setPendingAttachments((prev) => [...prev, att]);
        } else if (file.type.startsWith('video/')) {
          setMediaBusy(
            settings.videoMode === 'frames'
              ? `جاري استخراج ${settings.videoFrameCount} إطارات من الفيديو...`
              : 'جاري تجهيز مقطع الفيديو...'
          );
          const att = await processVideoFile(file, settings.videoFrameCount, settings.videoMode);
          setPendingAttachments((prev) => [...prev, att]);
        } else {
          setComposerNotice('يدعم التطبيق حالياً إرفاق الصور ومقاطع الفيديو فقط.');
        }
      } catch (err) {
        setComposerNotice(err instanceof Error ? err.message : 'تعذر معالجة الملف المرفق.');
      } finally {
        setMediaBusy(null);
      }
    }
  };

  const handleFileInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      void processSelectedFiles(e.target.files);
    }
    e.target.value = '';
    setAttachMenuOpen(false);
  };

  const handlePaste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    const files: File[] = [];
    for (const item of Array.from(items)) {
      if (item.kind === 'file' && (item.type.startsWith('image/') || item.type.startsWith('video/'))) {
        const f = item.getAsFile();
        if (f) files.push(f);
      }
    }
    if (files.length > 0) {
      e.preventDefault();
      void processSelectedFiles(files);
    }
  };

  const runCompletion = async (conversationSnapshot: Conversation, historyForRequest: ChatMessage[]) => {
    if (!activeKey) {
      setSettingsModalOpen(true);
      return;
    }
    const chosenModel = settings.activeModel || conversationSnapshot.model;
    if (!chosenModel) {
      setModelModalOpen(true);
      return;
    }

    const assistantMsgId = generateId();
    const assistantPlaceholder: ChatMessage = {
      id: assistantMsgId,
      role: 'assistant',
      content: '',
      model: chosenModel,
      createdAt: Date.now(),
    };

    const withPlaceholder: Conversation = {
      ...conversationSnapshot,
      model: chosenModel,
      messages: [...historyForRequest, assistantPlaceholder],
      updatedAt: Date.now(),
    };

    setConversations((prev) => {
      const exists = prev.some((c) => c.id === withPlaceholder.id);
      if (exists) {
        return [withPlaceholder, ...prev.filter((c) => c.id !== withPlaceholder.id)];
      }
      return [withPlaceholder, ...prev];
    });
    setActiveConversationId(withPlaceholder.id);
    await saveConversation(withPlaceholder);

    const controller = new AbortController();
    abortRef.current = controller;
    setIsGenerating(true);

    let accumulated = '';
    let latestConv = withPlaceholder;

    try {
      await sendChatCompletion({
        baseUrl: activeKey.baseUrl,
        apiKey: activeKey.key,
        model: chosenModel,
        messages: historyForRequest,
        systemPrompt: settings.systemPrompt,
        temperature: settings.temperature,
        streamEnabled: settings.streamEnabled,
        defaultVideoMode: settings.videoMode,
        signal: controller.signal,
        onDelta: (chunk) => {
          accumulated += chunk;
          latestConv = {
            ...latestConv,
            updatedAt: Date.now(),
            messages: latestConv.messages.map((m) =>
              m.id === assistantMsgId ? { ...m, content: accumulated } : m
            ),
          };
          setConversations((prev) =>
            prev.map((c) => (c.id === latestConv.id ? latestConv : c))
          );
        },
      });

      if (!accumulated.trim()) {
        latestConv = {
          ...latestConv,
          updatedAt: Date.now(),
          messages: latestConv.messages.map((m) =>
            m.id === assistantMsgId
              ? { ...m, error: 'لم يصل رد نصي من النموذج. جرب نموذجاً آخر أو أعد المحاولة.' }
              : m
          ),
        };
        setConversations((prev) =>
          prev.map((c) => (c.id === latestConv.id ? latestConv : c))
        );
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        if (!accumulated.trim()) {
          latestConv = {
            ...latestConv,
            messages: latestConv.messages.filter((m) => m.id !== assistantMsgId),
          };
          setConversations((prev) =>
            prev.map((c) => (c.id === latestConv.id ? latestConv : c))
          );
        }
      } else {
        const msg = err instanceof Error ? err.message : 'حدث خطأ أثناء الاتصال بالنموذج.';
        latestConv = {
          ...latestConv,
          updatedAt: Date.now(),
          messages: latestConv.messages.map((m) =>
            m.id === assistantMsgId ? { ...m, error: msg } : m
          ),
        };
        setConversations((prev) =>
          prev.map((c) => (c.id === latestConv.id ? latestConv : c))
        );
      }
    } finally {
      abortRef.current = null;
      setIsGenerating(false);
      await saveConversation(latestConv);
    }
  };

  const handleSend = async (overrideText?: string) => {
    if (isGenerating || mediaBusy) return;
    const text = (overrideText ?? input).trim();
    const attachments = overrideText ? [] : pendingAttachments;

    if (!text && attachments.length === 0) return;

    if (!activeKey) {
      setComposerNotice('أضف مفتاح UnoRouter أولاً لبدء المحادثة.');
      setSettingsModalOpen(true);
      return;
    }

    if (!settings.activeModel) {
      setComposerNotice('اختر نموذجاً أولاً ثم أرسل رسالتك.');
      setModelModalOpen(true);
      return;
    }

    const userMessage: ChatMessage = {
      id: generateId(),
      role: 'user',
      content: text,
      attachments: attachments.length > 0 ? attachments : undefined,
      createdAt: Date.now(),
    };

    const existing = activeConversation;
    const conversationSnapshot: Conversation = existing
      ? {
          ...existing,
          model: settings.activeModel,
          messages: [...existing.messages, userMessage],
          updatedAt: Date.now(),
        }
      : {
          id: generateId(),
          title: buildTitle(text, attachments),
          model: settings.activeModel,
          messages: [userMessage],
          createdAt: Date.now(),
          updatedAt: Date.now(),
        };

    setInput('');
    setPendingAttachments([]);
    setComposerNotice(null);

    await runCompletion(conversationSnapshot, conversationSnapshot.messages);
  };

  const handleRegenerate = async (overrideModel?: string) => {
    if (!activeConversation || isGenerating) return;
    const msgs = [...activeConversation.messages];
    if (msgs.length === 0) return;
    if (msgs[msgs.length - 1].role === 'assistant') {
      msgs.pop();
    }
    if (msgs.length === 0) return;
    if (overrideModel) {
      updateSettings({ activeModel: overrideModel });
    }
    await runCompletion(
      overrideModel ? { ...activeConversation, model: overrideModel } : activeConversation,
      msgs
    );
  };

  const handleStop = () => {
    abortRef.current?.abort();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      const isTouch = window.matchMedia('(pointer: coarse)').matches;
      if (!isTouch) {
        e.preventDefault();
        void handleSend();
      }
    }
  };

  const handleCopyMessage = async (msgId: string, content: string) => {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedMsgId(msgId);
      window.setTimeout(() => setCopiedMsgId(null), 1600);
    } catch {
      // Ignore
    }
  };

  const displayModelLabel = settings.activeModel
    ? settings.activeModel.split('/').pop() || settings.activeModel
    : activeKey
    ? 'اختر نموذجاً'
    : 'ربط UnoRouter';

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-white text-[#111827] dark:bg-[#111315] dark:text-[#ECEEF2]">
      {/* RTL Sidebar (Right side on desktop & mobile slide-over) */}
      <Sidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        conversations={conversations}
        activeId={activeConversationId}
        theme={settings.theme}
        hasApiKey={Boolean(activeKey)}
        onNewChat={handleNewChat}
        onSelectChat={(id) => setActiveConversationId(id)}
        onRenameChat={handleRenameChat}
        onDeleteChat={handleDeleteChat}
        onToggleTheme={() =>
          updateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })
        }
        onOpenSettings={() => setSettingsModalOpen(true)}
        onOpenApkGuide={() => setApkGuideOpen(true)}
      />

      {/* Main chat area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Compact single-row top bar */}
        <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-slate-200/80 bg-white/95 px-2.5 pt-safe backdrop-blur-md dark:border-white/8 dark:bg-[#111315]/95 sm:px-4">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setSidebarOpen((v) => !v)}
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/8 dark:hover:text-white"
              aria-label="القائمة الجانبية"
            >
              <Menu className="h-5 w-5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              if (!activeKey) setSettingsModalOpen(true);
              else setModelModalOpen(true);
            }}
            className="flex min-h-[42px] max-w-[70%] items-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-slate-900 transition-colors hover:bg-slate-100 dark:text-white dark:hover:bg-white/8"
          >
            <span dir="ltr" className="truncate font-mono text-[13px] sm:text-sm">
              {displayModelLabel}
            </span>
            <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
          </button>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleNewChat}
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/8 dark:hover:text-white"
              aria-label="محادثة جديدة"
              title="محادثة جديدة"
            >
              <MessageSquarePlus className="h-5 w-5" />
            </button>
          </div>
        </header>

        {/* Message stream */}
        <main className="flex-1 overflow-y-auto px-4 py-6">
          <div className="mx-auto flex w-full max-w-3xl flex-col">
            {!dbReady ? (
              <div className="py-20 text-center text-sm text-slate-500 dark:text-slate-400">
                جاري تحميل المحادثات...
              </div>
            ) : !activeConversation || activeConversation.messages.length === 0 ? (
              <div className="flex min-h-[58vh] flex-col items-center justify-center text-center">
                {/* Clean geometric brand mark */}
                <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#10A37F]/12 text-[#0D8A6B] dark:text-[#10A37F]">
                  <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.9">
                    <path d="M12 3a9 9 0 0 1 9 9c0 4.97-4.03 9-9 9a8.96 8.96 0 0 1-4.5-1.2L3 21l1.2-4.5A8.96 8.96 0 0 1 3 12a9 9 0 0 1 9-9Z" strokeLinejoin="round" />
                    <circle cx="9.2" cy="12" r="1.1" fill="currentColor" stroke="none" />
                    <circle cx="14.8" cy="12" r="1.1" fill="currentColor" stroke="none" />
                  </svg>
                </div>

                <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
                  كيف أساعدك اليوم؟
                </h1>

                {!activeKey ? (
                  <div className="mt-4 max-w-md space-y-4">
                    <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                      اربط التطبيق بمفتاح من حسابك في UnoRouter لاختيار أي نموذج ذكاء اصطناعي والتواصل بالنص والصور ومقاطع الفيديو مع حفظ تلقائي للمحادثات.
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                      <button
                        type="button"
                        onClick={() => setSettingsModalOpen(true)}
                        className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#0D8A6B] px-5 text-sm font-medium text-white transition-colors hover:bg-[#0B775C] dark:bg-[#10A37F] dark:hover:bg-[#0E9271] whitespace-nowrap"
                      >
                        <KeyRound className="h-4 w-4" />
                        <span>إضافة مفتاح UnoRouter</span>
                      </button>
                      <a
                        href="https://unorouter.com/en/dashboard"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-slate-200 px-4 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/5 whitespace-nowrap"
                      >
                        <span>لوحة UnoRouter</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  </div>
                ) : (
                  <div className="mt-7 grid w-full max-w-xl gap-2.5 sm:grid-cols-2">
                    {STARTER_PROMPTS.map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => void handleSend(prompt)}
                        className="rounded-2xl border border-slate-200 bg-slate-50/70 px-4 py-3.5 text-right text-sm text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-100 dark:border-white/8 dark:bg-[#181A1F] dark:text-slate-200 dark:hover:border-white/15 dark:hover:bg-[#1E2128]"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-7 pb-4">
                {activeConversation.messages.map((msg, idx) => {
                  const isLast = idx === activeConversation.messages.length - 1;
                  if (msg.role === 'user') {
                    return (
                      <div key={msg.id} className="flex flex-col items-start">
                        <div className="max-w-[90%] rounded-3xl bg-[#F0F2F5] px-4 py-3 text-[#111827] dark:bg-[#21242B] dark:text-[#ECEEF2] sm:max-w-[82%]">
                          {msg.attachments && msg.attachments.length > 0 && (
                            <div className="mb-2.5 grid grid-cols-2 gap-2 sm:grid-cols-3">
                              {msg.attachments.map((att) => (
                                <button
                                  key={att.id}
                                  type="button"
                                  onClick={() => setLightboxAttachment(att)}
                                  className="group relative overflow-hidden rounded-xl bg-black/10 text-right focus:outline-none"
                                >
                                  {att.kind === 'image' ? (
                                    att.dataUrl ? (
                                      <img
                                        src={att.dataUrl}
                                        alt={att.name}
                                        className="h-28 w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                                      />
                                    ) : (
                                      <div className="flex h-24 items-center justify-center text-xs text-slate-500">
                                        صورة
                                      </div>
                                    )
                                  ) : (
                                    <div className="relative h-28 w-full bg-slate-900">
                                      {att.thumbnailUrl ? (
                                        <img
                                          src={att.thumbnailUrl}
                                          alt={att.name}
                                          className="h-full w-full object-cover opacity-85"
                                        />
                                      ) : (
                                        <div className="flex h-full items-center justify-center text-white/60">
                                          <Video className="h-6 w-6" />
                                        </div>
                                      )}
                                      <div className="absolute inset-0 flex items-center justify-center bg-black/25">
                                        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-black/65 text-white">
                                          <Play className="h-4 w-4 fill-current" />
                                        </div>
                                      </div>
                                      <span className="absolute bottom-1.5 left-1.5 rounded bg-black/70 px-1.5 py-0.5 font-mono text-[10px] text-white tabular-nums">
                                        {formatDuration(att.durationSec)}
                                      </span>
                                    </div>
                                  )}
                                </button>
                              ))}
                            </div>
                          )}

                          {msg.content && (
                            <p className="whitespace-pre-wrap text-[15px] leading-relaxed">
                              {msg.content}
                            </p>
                          )}
                        </div>
                        <span className="mt-1 px-2 text-[11px] text-slate-400 tabular-nums">
                          {formatTime(msg.createdAt)}
                        </span>
                      </div>
                    );
                  }

                  // Assistant message
                  return (
                    <div key={msg.id} className="group flex flex-col">
                      <div className="min-w-0">
                        {msg.content ? (
                          <MarkdownMessage content={msg.content} />
                        ) : isGenerating && isLast ? (
                          <div className="flex items-center gap-2 py-1 text-sm text-slate-500 dark:text-slate-400">
                            <Loader2 className="h-4 w-4 animate-spin text-[#10A37F]" />
                            <span>جاري الكتابة...</span>
                          </div>
                        ) : null}

                        {msg.error && (
                          <div className="mt-2 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs leading-relaxed text-red-700 dark:border-red-500/25 dark:bg-red-500/10 dark:text-red-300">
                            {msg.model && (
                              <p className="mb-1.5 text-[11px] opacity-85">
                                النموذج المُرسل:{' '}
                                <code dir="ltr" className="font-mono font-semibold break-all">
                                  {msg.model}
                                </code>
                                {isFreeModel(msg.model)
                                  ? ' (ينتهي بـ :free — قد يكون الخادم حوّله لمدفوع أو يتطلب تفعيل من لوحة UnoRouter)'
                                  : ''}
                              </p>
                            )}
                            <p className="whitespace-pre-line">{msg.error}</p>
                            <div className="mt-2.5 flex flex-wrap items-center gap-2">
                              {isBillingErrorMessage(msg.error) ? (
                                <>
                                  {msg.model && !msg.model.toLowerCase().endsWith(':free') && (() => {
                                    const freeCandidate = `${msg.model}:free`;
                                    const hasCandidate = models.some((m) => m.id === freeCandidate);
                                    if (!hasCandidate) return null;
                                    return (
                                      <button
                                        type="button"
                                        onClick={() => void handleRegenerate(freeCandidate)}
                                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#0D8A6B] px-3.5 text-xs font-medium text-white hover:bg-[#0B775C] dark:bg-[#10A37F] dark:hover:bg-[#0E9271]"
                                      >
                                        <span>جرب النسخة المجانية ({freeCandidate})</span>
                                      </button>
                                    );
                                  })()}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setModelPickerFilter('free');
                                      setModelModalOpen(true);
                                    }}
                                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 text-xs font-medium text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200"
                                  >
                                    <span>اختيار نموذج مجاني</span>
                                  </button>
                                  <a
                                    href="https://unorouter.com/en/dashboard"
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-red-300 px-3 text-xs font-medium text-red-700 hover:bg-red-100 dark:border-red-500/30 dark:text-red-200 dark:hover:bg-red-500/15"
                                  >
                                    <span>لوحة UnoRouter</span>
                                    <ExternalLink className="h-3.5 w-3.5" />
                                  </a>
                                </>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => void handleRegenerate()}
                                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-red-600 px-3 text-xs font-medium text-white hover:bg-red-700"
                                  >
                                    <RotateCcw className="h-3.5 w-3.5" />
                                    <span>إعادة المحاولة</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setSettingsModalOpen(true)}
                                    className="inline-flex min-h-[34px] items-center rounded-lg border border-red-300 px-3 text-xs font-medium text-red-700 hover:bg-red-100 dark:border-red-500/30 dark:text-red-200 dark:hover:bg-red-500/15"
                                  >
                                    مراجعة المفتاح
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Quiet metadata & actions */}
                      {(!isGenerating || !isLast) && (msg.content || msg.error) && (
                        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                          {msg.content && (
                            <button
                              type="button"
                              onClick={() => void handleCopyMessage(msg.id, msg.content)}
                              className="inline-flex min-h-[32px] items-center gap-1 rounded-lg px-1.5 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-white/8 dark:hover:text-white"
                            >
                              {copiedMsgId === msg.id ? (
                                <Check className="h-3.5 w-3.5 text-[#10A37F]" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" />
                              )}
                              <span>{copiedMsgId === msg.id ? 'تم النسخ' : 'نسخ'}</span>
                            </button>
                          )}

                          {isLast && (
                            <button
                              type="button"
                              onClick={() => void handleRegenerate()}
                              className="inline-flex min-h-[32px] items-center gap-1 rounded-lg px-1.5 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-white/8 dark:hover:text-white"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              <span>إعادة التوليد</span>
                            </button>
                          )}

                          <span className="text-[11px] text-slate-400 tabular-nums">
                            {msg.model ? (
                              <>
                                <span dir="ltr" className="font-mono">
                                  {msg.model.split('/').pop()}
                                </span>
                                <span className="mx-1.5" aria-hidden="true">·</span>
                              </>
                            ) : null}
                            {formatTime(msg.createdAt)}
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
                <div ref={messagesEndRef} />
              </div>
            )}
          </div>
        </main>

        {/* Bottom sticky composer */}
        <footer className="shrink-0 bg-gradient-to-t from-white via-white to-white/90 px-3 pt-2 pb-3 pb-safe dark:from-[#111315] dark:via-[#111315] dark:to-[#111315]/90 sm:px-4 sm:pb-4">
          <div className="mx-auto w-full max-w-3xl">
            {composerNotice && (
              <div className="mb-2 flex items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs text-amber-800 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-200">
                <span>{composerNotice}</span>
                <button
                  type="button"
                  onClick={() => setComposerNotice(null)}
                  className="text-amber-600 hover:text-amber-900 dark:text-amber-300"
                  aria-label="إغلاق التنبيه"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            <div className="rounded-3xl border border-slate-200 bg-[#F4F5F7] p-2 shadow-xs transition-colors focus-within:border-slate-300 dark:border-white/10 dark:bg-[#1B1E24] dark:focus-within:border-white/20">
              {/* Pending attachments strip */}
              {(pendingAttachments.length > 0 || mediaBusy) && (
                <div className="flex items-center gap-2 overflow-x-auto px-2 pt-1 pb-2">
                  {pendingAttachments.map((att) => (
                    <div
                      key={att.id}
                      className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-900 dark:border-white/10"
                    >
                      <img
                        src={att.kind === 'video' ? att.thumbnailUrl || '' : att.dataUrl}
                        alt={att.name}
                        className="h-full w-full object-cover"
                      />
                      {att.kind === 'video' && (
                        <span className="absolute bottom-0.5 right-0.5 rounded bg-black/75 px-1 font-mono text-[9px] text-white tabular-nums">
                          {formatDuration(att.durationSec)}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setPendingAttachments((prev) => prev.filter((a) => a.id !== att.id))
                        }
                        className="absolute top-0.5 left-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-black/75 text-white hover:bg-black"
                        aria-label="إزالة المرفق"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                  {mediaBusy && (
                    <div className="flex h-16 items-center gap-2 rounded-xl bg-white/80 px-3 text-xs text-slate-600 dark:bg-white/5 dark:text-slate-300 whitespace-nowrap shrink-0">
                      <Loader2 className="h-4 w-4 animate-spin text-[#10A37F]" />
                      <span>{mediaBusy}</span>
                    </div>
                  )}
                </div>
              )}

              <div className="flex items-end gap-1.5">
                {/* Attachment trigger + menu */}
                <div ref={attachMenuRef} className="relative shrink-0">
                  <button
                    type="button"
                    onClick={() => setAttachMenuOpen((v) => !v)}
                    disabled={Boolean(mediaBusy)}
                    className="flex h-11 w-11 items-center justify-center rounded-2xl text-slate-600 transition-colors hover:bg-slate-200/80 hover:text-slate-900 disabled:opacity-40 dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white"
                    aria-label="إرفاق صورة أو فيديو"
                    title="إرفاق صورة أو فيديو"
                  >
                    <Paperclip className="h-5 w-5" />
                  </button>

                  {attachMenuOpen && (
                    <div className="absolute right-0 bottom-13 z-30 w-56 overflow-hidden rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-white/10 dark:bg-[#1E2128]">
                      <button
                        type="button"
                        onClick={() => imageInputRef.current?.click()}
                        className="flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 text-sm text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/8"
                      >
                        <ImageIcon className="h-4 w-4 text-[#10A37F] shrink-0" />
                        <span>إرسال صورة</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => cameraInputRef.current?.click()}
                        className="flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 text-sm text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/8"
                      >
                        <Camera className="h-4 w-4 text-[#10A37F] shrink-0" />
                        <span>التقاط بالكاميرا</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => videoInputRef.current?.click()}
                        className="flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 text-sm text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/8"
                      >
                        <Video className="h-4 w-4 text-[#10A37F] shrink-0" />
                        <span>إرسال مقطع فيديو</span>
                      </button>
                    </div>
                  )}

                  {/* Hidden file inputs */}
                  <input
                    ref={imageInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handleFileInputChange}
                    className="hidden"
                  />
                  <input
                    ref={cameraInputRef}
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={handleFileInputChange}
                    className="hidden"
                  />
                  <input
                    ref={videoInputRef}
                    type="file"
                    accept="video/*"
                    onChange={handleFileInputChange}
                    className="hidden"
                  />
                </div>

                {/* Textarea */}
                <textarea
                  ref={textareaRef}
                  rows={1}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={handleKeyDown}
                  onPaste={handlePaste}
                  placeholder="اكتب رسالتك هنا..."
                  className="max-h-40 min-h-[44px] flex-1 resize-none bg-transparent py-2.5 text-[15px] leading-relaxed text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-white dark:placeholder:text-slate-500"
                />

                {/* Send / Stop button */}
                {isGenerating ? (
                  <button
                    type="button"
                    onClick={handleStop}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-slate-900 text-white transition-colors hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200"
                    aria-label="إيقاف التوليد"
                  >
                    <Square className="h-4 w-4 fill-current" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleSend()}
                    disabled={(!input.trim() && pendingAttachments.length === 0) || Boolean(mediaBusy)}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#0D8A6B] text-white transition-colors hover:bg-[#0B775C] disabled:bg-slate-300 disabled:text-slate-500 dark:bg-[#10A37F] dark:hover:bg-[#0E9271] dark:disabled:bg-white/10 dark:disabled:text-slate-500"
                    aria-label="إرسال"
                  >
                    <ArrowUp className="h-5 w-5" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </footer>
      </div>

      {/* Modals */}
      <ModelPickerModal
        open={modelModalOpen}
        onClose={() => {
          setModelModalOpen(false);
          setModelPickerFilter('all');
        }}
        models={models}
        loading={modelsLoading}
        error={modelsError}
        activeModel={settings.activeModel}
        favoriteModels={settings.favoriteModels}
        customModels={settings.customModels}
        hasApiKey={Boolean(activeKey)}
        initialFilter={modelPickerFilter}
        onSelectModel={(modelId) => updateSettings({ activeModel: modelId })}
        onToggleFavorite={handleToggleFavorite}
        onAddCustomModel={handleAddCustomModel}
        onRefresh={() => void refreshModels()}
        onOpenSettings={() => setSettingsModalOpen(true)}
      />

      <SettingsModal
        open={settingsModalOpen}
        onClose={() => setSettingsModalOpen(false)}
        settings={settings}
        onUpdateSettings={updateSettings}
        onModelsFetched={async (_count, _keyId, baseUrl, apiKey) => {
          await refreshModels(baseUrl, apiKey);
        }}
        onExportBackup={() => exportConversationsJson(conversations)}
        onImportBackup={handleImportBackup}
        onClearAllConversations={handleClearAllChats}
        conversationCount={conversations.length}
      />

      <ApkGuideModal open={apkGuideOpen} onClose={() => setApkGuideOpen(false)} />

      <MediaLightbox
        attachment={lightboxAttachment}
        onClose={() => setLightboxAttachment(null)}
      />
    </div>
  );
}

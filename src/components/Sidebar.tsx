import { useMemo, useState } from 'react';
import {
  Check,
  KeyRound,
  MessageSquarePlus,
  Moon,
  Pencil,
  Search,
  Settings,
  Smartphone,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import { Conversation, ThemeMode } from '../types';

interface SidebarProps {
  open: boolean;
  onClose: () => void;
  conversations: Conversation[];
  activeId: string | null;
  theme: ThemeMode;
  hasApiKey: boolean;
  onNewChat: () => void;
  onSelectChat: (id: string) => void;
  onRenameChat: (id: string, title: string) => void;
  onDeleteChat: (id: string) => void;
  onToggleTheme: () => void;
  onOpenSettings: () => void;
  onOpenApkGuide: () => void;
}

function getBucketLabel(timestamp: number): string {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfYesterday = startOfToday - 86_400_000;
  const startOf7Days = startOfToday - 6 * 86_400_000;

  if (timestamp >= startOfToday) return 'اليوم';
  if (timestamp >= startOfYesterday) return 'أمس';
  if (timestamp >= startOf7Days) return 'آخر 7 أيام';
  return 'أقدم';
}

export function Sidebar({
  open,
  onClose,
  conversations,
  activeId,
  theme,
  hasApiKey,
  onNewChat,
  onSelectChat,
  onRenameChat,
  onDeleteChat,
  onToggleTheme,
  onOpenSettings,
  onOpenApkGuide,
}: SidebarProps) {
  const [search, setSearch] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');

  const grouped = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = q
      ? conversations.filter(
          (c) =>
            c.title.toLowerCase().includes(q) ||
            c.messages.some((m) => m.content.toLowerCase().includes(q))
        )
      : conversations;

    const order = ['اليوم', 'أمس', 'آخر 7 أيام', 'أقدم'];
    const map = new Map<string, Conversation[]>();
    for (const label of order) map.set(label, []);

    for (const conv of filtered) {
      const bucket = getBucketLabel(conv.updatedAt);
      map.get(bucket)?.push(conv);
    }

    return order
      .map((label) => ({ label, items: map.get(label) ?? [] }))
      .filter((g) => g.items.length > 0);
  }, [conversations, search]);

  const startRename = (conv: Conversation) => {
    setEditingId(conv.id);
    setEditTitle(conv.title);
  };

  const commitRename = () => {
    if (editingId && editTitle.trim()) {
      onRenameChat(editingId, editTitle.trim());
    }
    setEditingId(null);
    setEditTitle('');
  };

  return (
    <>
      {/* Mobile backdrop */}
      {open && (
        <div
          className="fixed inset-0 z-40 bg-black/50 backdrop-blur-[1px] lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 right-0 z-50 flex w-72 flex-col border-l border-slate-200 bg-[#F4F5F7] transition-transform duration-200 ease-out pt-safe pb-safe dark:border-white/8 dark:bg-[#181A1F] lg:static lg:z-auto lg:translate-x-0 ${
          open ? 'translate-x-0' : 'translate-x-full lg:hidden'
        }`}
      >
        {/* Brand + New chat */}
        <div className="flex items-center justify-between gap-2 px-3.5 pt-3.5 pb-2">
          <span className="px-1.5 text-base font-bold tracking-tight text-slate-900 dark:text-white">
            أونو شات
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                onNewChat();
                if (window.innerWidth < 1024) onClose();
              }}
              className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl text-slate-700 transition-colors hover:bg-slate-200/80 dark:text-slate-200 dark:hover:bg-white/10"
              aria-label="محادثة جديدة"
              title="محادثة جديدة"
            >
              <MessageSquarePlus className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-200/80 dark:text-slate-400 dark:hover:bg-white/10 lg:hidden"
              aria-label="إغلاق القائمة"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Search */}
        <div className="px-3.5 pb-2.5">
          <div className="relative">
            <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="بحث في المحادثات..."
              className="h-10 w-full rounded-xl border border-slate-200 bg-white pr-9 pl-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#10A37F] focus:outline-none dark:border-white/8 dark:bg-[#111315] dark:text-white"
            />
          </div>
        </div>

        {/* Conversation list */}
        <nav className="flex-1 overflow-y-auto px-2.5 py-1" aria-label="سجل المحادثات">
          {grouped.length === 0 ? (
            <div className="px-3 py-10 text-center text-xs text-slate-500 dark:text-slate-400">
              {search ? 'لا توجد نتائج مطابقة.' : 'ستظهر محادثاتك المحفوظة هنا.'}
            </div>
          ) : (
            <div className="space-y-4">
              {grouped.map((group) => (
                <div key={group.label}>
                  <p className="mb-1 px-2.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {group.label}
                  </p>
                  <div className="space-y-0.5">
                    {group.items.map((conv) => {
                      const isActive = conv.id === activeId;
                      const isEditing = editingId === conv.id;

                      if (isEditing) {
                        return (
                          <div key={conv.id} className="flex items-center gap-1 rounded-xl bg-white px-2 py-1.5 dark:bg-[#21242B]">
                            <input
                              type="text"
                              autoFocus
                              value={editTitle}
                              onChange={(e) => setEditTitle(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') commitRename();
                                if (e.key === 'Escape') setEditingId(null);
                              }}
                              className="min-w-0 flex-1 bg-transparent text-xs text-slate-900 focus:outline-none dark:text-white"
                            />
                            <button
                              type="button"
                              onClick={commitRename}
                              className="flex h-7 w-7 items-center justify-center rounded-lg text-[#10A37F] hover:bg-[#10A37F]/10"
                              aria-label="حفظ"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        );
                      }

                      return (
                        <div
                          key={conv.id}
                          className={`group flex min-h-[42px] items-center gap-1 rounded-xl px-2.5 transition-colors ${
                            isActive
                              ? 'bg-slate-200/90 text-slate-900 dark:bg-[#252932] dark:text-white'
                              : 'text-slate-700 hover:bg-slate-200/50 dark:text-slate-300 dark:hover:bg-white/5'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              onSelectChat(conv.id);
                              if (window.innerWidth < 1024) onClose();
                            }}
                            className="min-w-0 flex-1 truncate py-2 text-right text-[13px] font-medium"
                          >
                            {conv.title || 'محادثة جديدة'}
                          </button>

                          <div
                            className={`flex items-center gap-0.5 shrink-0 ${
                              isActive ? 'opacity-100' : 'opacity-100 lg:opacity-0 lg:group-hover:opacity-100'
                            } transition-opacity`}
                          >
                            <button
                              type="button"
                              onClick={() => startRename(conv)}
                              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-300/60 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
                              aria-label="إعادة تسمية"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteChat(conv.id)}
                              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-red-100 hover:text-red-600 dark:text-slate-400 dark:hover:bg-red-500/15 dark:hover:text-red-400"
                              aria-label="حذف"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </nav>

        {/* Bottom actions */}
        <div className="space-y-1 border-t border-slate-200 p-2.5 dark:border-white/8">
          <button
            type="button"
            onClick={() => {
              onOpenSettings();
              if (window.innerWidth < 1024) onClose();
            }}
            className="flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-200/70 dark:text-slate-200 dark:hover:bg-white/8"
          >
            {hasApiKey ? (
              <Settings className="h-4 w-4 text-slate-500 dark:text-slate-400 shrink-0" />
            ) : (
              <KeyRound className="h-4 w-4 text-[#0D8A6B] dark:text-[#10A37F] shrink-0" />
            )}
            <span className="truncate">{hasApiKey ? 'المفاتيح والإعدادات' : 'إضافة مفتاح UnoRouter'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onOpenApkGuide();
              if (window.innerWidth < 1024) onClose();
            }}
            className="flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-200/70 dark:text-slate-200 dark:hover:bg-white/8"
          >
            <Smartphone className="h-4 w-4 text-slate-500 dark:text-slate-400 shrink-0" />
            <span className="truncate">بناء APK عبر GitHub</span>
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            className="flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-200/70 dark:text-slate-200 dark:hover:bg-white/8"
          >
            {theme === 'dark' ? (
              <Sun className="h-4 w-4 text-slate-500 dark:text-slate-400 shrink-0" />
            ) : (
              <Moon className="h-4 w-4 text-slate-500 dark:text-slate-400 shrink-0" />
            )}
            <span className="truncate">{theme === 'dark' ? 'الوضع النهاري' : 'الوضع الليلي'}</span>
          </button>
        </div>
      </aside>
    </>
  );
}

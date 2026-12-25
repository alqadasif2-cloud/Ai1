import { AppSettings, Conversation, DEFAULT_SETTINGS } from '../types';

const SETTINGS_STORAGE_KEY = 'unochat_settings_v1';
const DB_NAME = 'unochat_db_v1';
const DB_VERSION = 1;
const STORE_CONVERSATIONS = 'conversations';

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB غير مدعوم في هذا المتصفح'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_CONVERSATIONS)) {
        const store = db.createObjectStore(STORE_CONVERSATIONS, { keyPath: 'id' });
        store.createIndex('updatedAt', 'updatedAt', { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('تعذر فتح قاعدة البيانات المحلية'));
  });
}

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      apiKeys: Array.isArray(parsed.apiKeys) ? parsed.apiKeys : [],
      favoriteModels: Array.isArray(parsed.favoriteModels) ? parsed.favoriteModels : [],
      customModels: Array.isArray(parsed.customModels) ? parsed.customModels : [],
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota issues for settings
  }
}

export async function loadAllConversations(): Promise<Conversation[]> {
  try {
    const db = await openDB();
    return await new Promise<Conversation[]>((resolve, reject) => {
      const tx = db.transaction(STORE_CONVERSATIONS, 'readonly');
      const store = tx.objectStore(STORE_CONVERSATIONS);
      const req = store.getAll();
      req.onsuccess = () => {
        const list = (req.result as Conversation[]) ?? [];
        list.sort((a, b) => b.updatedAt - a.updatedAt);
        resolve(list);
      };
      req.onerror = () => reject(req.error ?? new Error('تعذر تحميل المحادثات'));
    });
  } catch {
    // Fallback to localStorage if IndexedDB is unavailable
    try {
      const raw = localStorage.getItem('unochat_conversations_fallback');
      if (!raw) return [];
      const parsed = JSON.parse(raw) as Conversation[];
      return parsed.sort((a, b) => b.updatedAt - a.updatedAt);
    } catch {
      return [];
    }
  }
}

export async function saveConversation(conversation: Conversation): Promise<void> {
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_CONVERSATIONS, 'readwrite');
      const store = tx.objectStore(STORE_CONVERSATIONS);
      const req = store.put(conversation);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error ?? new Error('تعذر حفظ المحادثة'));
    });
  } catch {
    // Lightweight text-only fallback if IndexedDB fails
    try {
      const existing = await loadAllConversations();
      const idx = existing.findIndex((c) => c.id === conversation.id);
      const sanitized: Conversation = {
        ...conversation,
        messages: conversation.messages.map((m) => ({
          ...m,
          attachments: m.attachments?.map((a) => ({
            ...a,
            dataUrl: a.kind === 'image' && a.size < 200_000 ? a.dataUrl : '',
            frames: undefined,
          })),
        })),
      };
      if (idx >= 0) existing[idx] = sanitized;
      else existing.unshift(sanitized);
      localStorage.setItem('unochat_conversations_fallback', JSON.stringify(existing.slice(0, 40)));
    } catch {
      // Ignore fallback failure
    }
  }
}

export async function deleteConversation(id: string): Promise<void> {
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_CONVERSATIONS, 'readwrite');
      const store = tx.objectStore(STORE_CONVERSATIONS);
      const req = store.delete(id);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error ?? new Error('تعذر حذف المحادثة'));
    });
  } catch {
    // Ignore
  }
}

export async function clearAllConversations(): Promise<void> {
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_CONVERSATIONS, 'readwrite');
      const store = tx.objectStore(STORE_CONVERSATIONS);
      const req = store.clear();
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error ?? new Error('تعذر مسح المحادثات'));
    });
  } catch {
    // Ignore
  }
}

export function exportConversationsJson(conversations: Conversation[]): void {
  const payload = {
    app: 'UnoChat',
    version: 1,
    exportedAt: new Date().toISOString(),
    conversations,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `unochat-backup-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export async function importConversationsJson(file: File): Promise<number> {
  const text = await file.text();
  const parsed = JSON.parse(text) as { conversations?: Conversation[] } | Conversation[];
  const list = Array.isArray(parsed) ? parsed : parsed.conversations;
  if (!Array.isArray(list)) {
    throw new Error('ملف النسخة الاحتياطية غير صالح');
  }
  let count = 0;
  for (const conv of list) {
    if (conv && typeof conv.id === 'string' && Array.isArray(conv.messages)) {
      await saveConversation(conv);
      count++;
    }
  }
  return count;
}

export type ThemeMode = 'dark' | 'light';

export type VideoMode = 'frames' | 'direct';

export interface ApiKeyEntry {
  id: string;
  label: string;
  key: string;
  baseUrl: string;
  defaultModel?: string;
  createdAt: number;
}

export interface VideoFrame {
  timestampSec: number;
  dataUrl: string;
}

export interface Attachment {
  id: string;
  kind: 'image' | 'video';
  name: string;
  mimeType: string;
  size: number;
  /** Compressed base64 data URL (for images) or original data URL (for videos saved locally) */
  dataUrl: string;
  /** Poster thumbnail for video clips */
  thumbnailUrl?: string;
  /** Video duration in seconds */
  durationSec?: number;
  /** Extracted keyframes for universal vision model compatibility */
  frames?: VideoFrame[];
  /** How this video should be sent to the model */
  videoMode?: VideoMode;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  attachments?: Attachment[];
  model?: string;
  createdAt: number;
  error?: string;
}

export interface Conversation {
  id: string;
  title: string;
  model: string;
  messages: ChatMessage[];
  createdAt: number;
  updatedAt: number;
}

export interface ModelInfo {
  id: string;
  ownedBy: string;
  provider: string;
  supportsVisionHint: boolean;
  isFree: boolean;
  isCustom?: boolean;
}

export interface AppSettings {
  theme: ThemeMode;
  apiKeys: ApiKeyEntry[];
  activeKeyId: string | null;
  activeModel: string;
  favoriteModels: string[];
  customModels: string[];
  systemPrompt: string;
  temperature: number;
  videoMode: VideoMode;
  videoFrameCount: number;
  streamEnabled: boolean;
}

export const DEFAULT_BASE_URL = 'https://api.unorouter.com/v1';

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'dark',
  apiKeys: [],
  activeKeyId: null,
  activeModel: '',
  favoriteModels: [],
  customModels: [],
  systemPrompt: '',
  temperature: 0.7,
  videoMode: 'frames',
  videoFrameCount: 6,
  streamEnabled: true,
};

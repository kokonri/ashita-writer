export const DEFAULT_SETTINGS = {
  api: {
    provider: 'deepseek',
    baseUrl: 'https://api.deepseek.com/v1',
    model: 'deepseek-chat',
  },
  search: {
    provider: 'bing',
  },
  image: {
    provider: 'agnes',
    agnesModel: 'agnes-image-2.5-flash',
    agnesSize: '2K',
    agnesRatio: '3:4',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-image-1',
    size: '1024x1536',
    prefixPrompts: {
      anime: '日系动漫、清新、赛璐璐风格、动态模糊',
      semi: '日系半厚涂、清新、细腻笔触、动态模糊',
      ink: '国风水墨、清新、留白、动态模糊',
      cinematic: '写实电影感、电影级光影、真实材质、动态模糊',
    },
  },
  editor: {
    font: 'serif',
    fontSize: 18,
    lineHeight: 2.0,
    typewriterSound: true,
    typewriterVolume: 0.55,
  },
  reminder: {
    enabled: true,
    intervalMinutes: 30,
    lastBreakAt: null,
  },
  alarms: [],
  storage: {
    libraryDir: null,
  },
};

export const DEFAULT_SECRET_FLAGS = {
  apiKeySet: false,
  tavilyKeySet: false,
  agnesKeySet: false,
  imageKeySet: false,
  secretsPersisted: false,
};

export const AGNES_IMAGE_MODELS = [
  { id: 'agnes-image-2.5-flash', label: 'Agnes Image 2.5 Flash（推荐）' },
  { id: 'agnes-image-2.1-flash', label: 'Agnes Image 2.1 Flash' },
];

export const AGNES_IMAGE_SIZES = [
  { id: '2K', label: '2K 高清（推荐）' },
  { id: '1K', label: '1K 较快' },
];

export const AGNES_IMAGE_RATIOS = [
  { id: '3:4', label: '竖幅 3:4（推荐）' },
  { id: '2:3', label: '竖幅 2:3（更修长）' },
  { id: '9:16', label: '竖幅 9:16（手机比例）' },
  { id: '1:1', label: '方形 1:1' },
];

export const FONT_STACKS = {
  serif: '"Noto Serif SC", "Source Han Serif SC", "STSong", "SimSun", serif',
  kai: '"KaiTi", "STKaiti", "Kaiti SC", "FangSong", serif',
  sans: '"Microsoft YaHei UI", "Noto Sans SC", "PingFang SC", "Segoe UI", sans-serif',
};

export const FONT_LABELS = {
  serif: '宋体雅韵',
  kai: '楷体手记',
  sans: '清晰黑体',
};

export const API_PRESETS = [
  {
    id: 'deepseek',
    label: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    model: 'deepseek-chat',
  },
  {
    id: 'openai',
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
  },
  {
    id: 'custom',
    label: '自定义',
    baseUrl: '',
    model: '',
  },
];

export function mergeSettingsPatch(base, patch) {
  if (!patch || typeof patch !== 'object') return base;
  return {
    ...base,
    ...patch,
    api: patch.api ? { ...base.api, ...patch.api } : base.api,
    search: patch.search ? { ...base.search, ...patch.search } : base.search,
    image: patch.image ? { ...base.image, ...patch.image } : base.image,
    editor: patch.editor ? { ...base.editor, ...patch.editor } : base.editor,
    reminder: patch.reminder ? { ...base.reminder, ...patch.reminder } : base.reminder,
    alarms: Array.isArray(patch.alarms) ? patch.alarms : base.alarms,
    storage: patch.storage ? { ...base.storage, ...patch.storage } : base.storage,
  };
}

export function rememberLastBook(bookId) {
  try {
    localStorage.setItem('mojian.lastBook', bookId || '');
  } catch {
    // 本地存储不可用时仅影响上次打开书籍的记忆，不影响书库。
  }
}

export function rememberLastChapter(bookId, chapterId) {
  try {
    if (!bookId) return;
    localStorage.setItem(`mojian.chapter.${bookId}`, chapterId || '');
  } catch {
    // 忽略本地存储错误。
  }
}

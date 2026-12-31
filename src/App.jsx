import { useCallback, useEffect, useRef, useState } from 'react';
import { Binder } from './components/Binder.jsx';
import { BrandMark } from './components/Brand.jsx';
import { Rail } from './components/Rail.jsx';
import { ConfirmDialog, NameDialog, ReminderModal, ToastStack } from './components/Dialogs.jsx';
import { TitleBar } from './components/TitleBar.jsx';
import { Topbar } from './components/Topbar.jsx';
import { useReminders } from './hooks/useReminders.js';
import { friendlyError } from './lib/api.js';
import {
  allChapters,
  chineseNumber,
  chapterTitle,
  findChapter,
  nextChapterSelection,
  volumeTitle,
} from './lib/book.js';
import {
  DEFAULT_SECRET_FLAGS,
  DEFAULT_SETTINGS,
  mergeSettingsPatch,
  rememberLastBook,
  rememberLastChapter,
} from './lib/settings.js';
import { countWords, formatNumber } from './lib/text.js';
import { ArchivesView } from './views/ArchivesView.jsx';
import { ExpandView } from './views/ExpandView.jsx';
import { NamesView } from './views/NamesView.jsx';
import { ResearchView } from './views/ResearchView.jsx';
import { ReviewView } from './views/ReviewView.jsx';
import { SettingsView } from './views/SettingsView.jsx';
import { EmptyBookView, WelcomeView, WritingView } from './views/WritingView.jsx';

const api = window.mojian;

function freshWorkspace() {
  return { version: 1, archives: {}, favorites: [], review: null };
}

function Splash() {
  return (
    <div className="splash">
      <div className="splash-mark"><BrandMark size={78} /></div>
      <span className="eyebrow">ASHITA · NEXT-DAY WRITING STUDIO</span>
      <h1>次日阿茜塔</h1>
      <p className="splash-slogan">阿茜塔的明天就是未来。</p>
      <span className="splash-romaji">Ashita no ashita wa mirai.</span>
      <p className="splash-loading">正在展开书页<span className="loading-dots">…</span></p>
    </div>
  );
}

export default function App() {
  const [ready, setReady] = useState(false);
  const [books, setBooks] = useState([]);
  const [currentBookId, setCurrentBookId] = useState(null);
  const [book, setBook] = useState(null);
  const [folderName, setFolderName] = useState('');
  const [activeChapterId, setActiveChapterId] = useState(null);
  const [workspace, setWorkspace] = useState(freshWorkspace);
  const [view, setView] = useState('write');
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [settingsReady, setSettingsReady] = useState(false);
  const [secretFlags, setSecretFlags] = useState(DEFAULT_SECRET_FLAGS);
  const [appInfo, setAppInfo] = useState(null);
  const [saveState, setSaveState] = useState('saved');
  const [lastSavedAt, setLastSavedAt] = useState(null);
  const [toasts, setToasts] = useState([]);
  const [dialog, setDialog] = useState(null);
  const [bookLoading, setBookLoading] = useState(false);
  const [sampleLoading, setSampleLoading] = useState(false);
  const [neteaseOn, setNeteaseOn] = useState(false);
  const [neteaseBusy, setNeteaseBusy] = useState(false);

  const mainScrollRef = useRef(null);
  const timerRef = useRef(null);
  const pendingRef = useRef(null);
  const flushPromiseRef = useRef(null);
  const workspaceSaveChainRef = useRef(Promise.resolve());
  const currentBookIdRef = useRef(null);
  const bookRef = useRef(null);
  const activeChapterIdRef = useRef(null);
  const workspaceRef = useRef(workspace);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  currentBookIdRef.current = currentBookId;

  const toast = useCallback((message, tone = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    setToasts((previous) => [...previous.slice(-2), { id, message, tone }]);
    window.setTimeout(() => {
      setToasts((previous) => previous.filter((item) => item.id !== id));
    }, tone === 'error' ? 5200 : 3400);
  }, []);

  const refreshBooks = useCallback(async () => {
    try {
      const list = await api.library.listBooks();
      setBooks(list);
      return list;
    } catch (error) {
      toast(`读取书库失败：${friendlyError(error)}`, 'error');
      return [];
    }
  }, [toast]);

  const applyLoadedBook = useCallback((loaded, preferChapterId = null) => {
    const loadedBook = loaded.book;
    const flat = allChapters(loadedBook);
    let target = preferChapterId && flat.some((chapter) => chapter.id === preferChapterId)
      ? preferChapterId
      : null;
    if (!target) {
      const current = activeChapterIdRef.current;
      target = current && flat.some((chapter) => chapter.id === current)
        ? current
        : flat[0]?.id ?? null;
    }
    bookRef.current = loadedBook;
    activeChapterIdRef.current = target;
    currentBookIdRef.current = loadedBook.id;
    setBook(loadedBook);
    setFolderName(loaded.folderName || '');
    setCurrentBookId(loadedBook.id);
    setActiveChapterId(target);
    setSaveState('saved');
    const located = findChapter(loadedBook, target);
    setLastSavedAt(located?.chapter.updatedAt || null);
    if (target) rememberLastChapter(loadedBook.id, target);
    return target;
  }, []);

  const loadBookIntoState = useCallback(async (bookId, options = {}) => {
    setBookLoading(true);
    try {
      await workspaceSaveChainRef.current.catch(() => {});
      const [loaded, loadedWorkspace] = await Promise.all([
        api.library.loadBook(bookId),
        api.workspace.load(bookId),
      ]);
      const flat = allChapters(loaded.book);
      let remembered = null;
      try {
        remembered = localStorage.getItem(`mojian.chapter.${bookId}`);
      } catch {
        remembered = null;
      }
      const target = remembered && flat.some((chapter) => chapter.id === remembered)
        ? remembered
        : flat[0]?.id ?? null;
      pendingRef.current = null;
      workspaceRef.current = loadedWorkspace;
      setWorkspace(loadedWorkspace);
      bookRef.current = loaded.book;
      activeChapterIdRef.current = target;
      currentBookIdRef.current = loaded.book.id;
      setBook(loaded.book);
      setFolderName(loaded.folderName || '');
      setCurrentBookId(loaded.book.id);
      setActiveChapterId(target);
      setSaveState('saved');
      const located = findChapter(loaded.book, target);
      setLastSavedAt(located?.chapter.updatedAt || null);
      rememberLastBook(bookId);
      if (target) rememberLastChapter(bookId, target);
      if (options.viewWrite) setView('write');
      return loaded.book;
    } finally {
      setBookLoading(false);
      setReady(true);
    }
  }, []);

  const reloadCurrentBook = useCallback(async (preferChapterId = null) => {
    const bookId = currentBookIdRef.current;
    if (!bookId) return null;
    const loaded = await api.library.loadBook(bookId);
    applyLoadedBook(loaded, preferChapterId);
    return loaded.book;
  }, [applyLoadedBook]);

  const flushSave = useCallback(async () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (flushPromiseRef.current) {
      try {
        await flushPromiseRef.current;
      } catch {
        // 上一轮保存的错误已提示；若还有新的修改，下面继续尝试。
      }
      if (pendingRef.current) return flushSave();
      return true;
    }
    const run = (async () => {
      while (pendingRef.current) {
        const item = pendingRef.current;
        setSaveState('saving');
        let result;
        try {
          result = await api.library.saveChapter(item);
        } catch (error) {
          setSaveState('error');
          toast(`保存失败：${friendlyError(error)}`, 'error');
          throw error;
        }
        if (pendingRef.current === item) {
          pendingRef.current = null;
          setSaveState('saved');
          setLastSavedAt(result.savedAt);
        }
        rememberLastChapter(item.bookId, item.chapterId);
        setBooks((previous) => previous.map((entry) => (
          entry.id === item.bookId ? { ...entry, updatedAt: result.savedAt } : entry
        )));
      }
    })();
    flushPromiseRef.current = run;
    try {
      await run;
      return true;
    } catch {
      return false;
    } finally {
      if (flushPromiseRef.current === run) flushPromiseRef.current = null;
    }
  }, [toast]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [list, settingsResponse, info] = await Promise.all([
          api.library.listBooks(),
          api.settings.get(),
          api.app.getInfo(),
        ]);
        if (cancelled) return;
        setBooks(list);
        settingsRef.current = settingsResponse.settings;
        setSettings(settingsResponse.settings);
        setSettingsReady(true);
        setSecretFlags({
          apiKeySet: Boolean(settingsResponse.apiKeySet),
          tavilyKeySet: Boolean(settingsResponse.tavilyKeySet),
          agnesKeySet: Boolean(settingsResponse.agnesKeySet),
          imageKeySet: Boolean(settingsResponse.imageKeySet),
          secretsPersisted: Boolean(settingsResponse.secretsPersisted),
        });
        setAppInfo(info);
        let lastBookId = null;
        try {
          lastBookId = localStorage.getItem('mojian.lastBook');
        } catch {
          lastBookId = null;
        }
        const target = list.find((entry) => entry.id === lastBookId) || list[0] || null;
        if (target) await loadBookIntoState(target.id);
        else {
          setBookLoading(false);
          setReady(true);
        }
      } catch (error) {
        if (cancelled) return;
        toast(friendlyError(error), 'error');
        setSettingsReady(true);
        setReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [loadBookIntoState, toast]);

  useEffect(() => {
    const off = api.window.onRequestClose(async () => {
      await flushSave();
      await workspaceSaveChainRef.current.catch(() => {});
      try {
        await api.window.confirmClose();
      } catch {
        // 窗口可能已经被强制关闭。
      }
    });
    return () => {
      off();
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [flushSave]);

  useEffect(() => {
    const onKeyDown = (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        if (!ready || dialog) return;
        flushSave().then((ok) => {
          if (ok) toast('已保存到书库文件。', 'success');
          else toast('保存失败，请检查磁盘空间或文件权限。', 'error');
        });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [dialog, flushSave, ready, toast]);

  useEffect(() => {
    if (mainScrollRef.current) mainScrollRef.current.scrollTop = 0;
  }, [view, activeChapterId]);

  const updateSettings = useCallback(async (updater) => {
    const previous = settingsRef.current;
    const patch = typeof updater === 'function' ? updater(previous) : updater;
    const optimistic = mergeSettingsPatch(previous, patch);
    settingsRef.current = optimistic;
    setSettings(optimistic);
    try {
      const response = await api.settings.save({ settings: optimistic });
      if (response?.settings) {
        settingsRef.current = response.settings;
        setSettings(response.settings);
      }
      setSecretFlags({
        apiKeySet: Boolean(response?.apiKeySet),
        tavilyKeySet: Boolean(response?.tavilyKeySet),
        agnesKeySet: Boolean(response?.agnesKeySet),
        imageKeySet: Boolean(response?.imageKeySet),
        secretsPersisted: Boolean(response?.secretsPersisted),
      });
      return response;
    } catch (error) {
      if (settingsRef.current === optimistic) {
        settingsRef.current = previous;
        setSettings(previous);
      }
      toast(friendlyError(error), 'error');
      throw error;
    }
  }, [toast]);

  const saveSettingsForm = useCallback(async (payload) => {
    const response = await api.settings.save(payload);
    if (response?.settings) {
      settingsRef.current = response.settings;
      setSettings(response.settings);
    }
    setSecretFlags({
      apiKeySet: Boolean(response?.apiKeySet),
      tavilyKeySet: Boolean(response?.tavilyKeySet),
      agnesKeySet: Boolean(response?.agnesKeySet),
      imageKeySet: Boolean(response?.imageKeySet),
      secretsPersisted: Boolean(response?.secretsPersisted),
    });
    return response;
  }, []);

  const handleTestApi = useCallback((payload) => api.settings.testApi(payload), []);

  const handleChooseLibraryFolder = useCallback(() => api.storage.chooseLibraryDir(), []);

  const handleInspectLibraryLocation = useCallback(
    (dir) => api.storage.inspectLibraryDir(dir),
    [],
  );

  const handleChangeLibraryLocation = useCallback(async ({ newDir, mode }) => {
    const saved = await flushSave();
    if (!saved) throw new Error('当前章节尚未保存成功，请稍后再更改书库位置。');
    await workspaceSaveChainRef.current.catch(() => {});
    const result = await api.storage.changeLibraryDir({ newDir, mode });
    const info = await api.app.getInfo();
    setAppInfo(info);
    const nextSettings = {
      ...settingsRef.current,
      storage: {
        ...(settingsRef.current.storage || {}),
        libraryDir: result.storedLibraryDir ?? result.libraryDir,
      },
    };
    settingsRef.current = nextSettings;
    setSettings(nextSettings);

    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    pendingRef.current = null;
    workspaceRef.current = freshWorkspace();
    bookRef.current = null;
    activeChapterIdRef.current = null;
    currentBookIdRef.current = null;
    setWorkspace(freshWorkspace());
    setBook(null);
    setFolderName('');
    setCurrentBookId(null);
    setActiveChapterId(null);
    setSaveState('saved');
    setLastSavedAt(null);
    rememberLastBook('');

    const list = await refreshBooks();
    if (list.length > 0) await loadBookIntoState(list[0].id);
    return result;
  }, [flushSave, loadBookIntoState, refreshBooks]);

  const handleToggleNetease = useCallback(async () => {
    if (neteaseBusy) return;
    if (neteaseOn) {
      setNeteaseOn(false);
      toast('已关闭网易云音乐开关；正在播放的音乐不会因此被强制中断。', 'info');
      return;
    }
    setNeteaseBusy(true);
    try {
      const result = await api.music.launchNetease();
      if (result?.launched) {
        setNeteaseOn(true);
        toast(
          result.mode === 'web'
            ? '没有找到网易云音乐桌面客户端，已在浏览器中打开网页版。'
            : '已启动网易云音乐，让旋律陪你写下去。',
          'success',
        );
      } else {
        setNeteaseOn(false);
        toast(result?.message || '未能启动网易云音乐。', 'error');
      }
    } catch (error) {
      setNeteaseOn(false);
      toast(friendlyError(error), 'error');
    } finally {
      setNeteaseBusy(false);
    }
  }, [neteaseBusy, neteaseOn, toast]);

  const reminders = useReminders({
    settings,
    settingsReady,
    updateSettings,
    notify: (payload) => api.system.notify(payload).catch(() => {}),
  });

  const commitWorkspace = useCallback((nextWorkspace) => {
    workspaceRef.current = nextWorkspace;
    setWorkspace(nextWorkspace);
    const bookId = currentBookIdRef.current;
    if (!bookId) return;
    workspaceSaveChainRef.current = workspaceSaveChainRef.current
      .catch(() => {})
      .then(() => api.workspace.save(bookId, nextWorkspace))
      .catch((error) => toast(`档案保存失败：${friendlyError(error)}`, 'error'));
  }, [toast]);

  const saveArchive = useCallback((type, archiveEntry) => {
    const current = workspaceRef.current;
    commitWorkspace({
      ...current,
      archives: { ...current.archives, [type]: archiveEntry },
    });
  }, [commitWorkspace]);

  const saveReview = useCallback((bookId, reviewEntry) => {
    if (!bookId || bookId !== currentBookIdRef.current) return false;
    const current = workspaceRef.current;
    commitWorkspace({ ...current, review: reviewEntry });
    return true;
  }, [commitWorkspace]);

  const toggleFavorite = useCallback(async (suggestion) => {
    if (!currentBookIdRef.current) {
      toast('先在写作台创建或选择一本书，再收藏人名灵感。', 'info');
      return false;
    }
    const current = workspaceRef.current;
    const exists = current.favorites.some((item) => item.id === suggestion.id);
    const favorites = exists
      ? current.favorites.filter((item) => item.id !== suggestion.id)
      : [{ ...suggestion, savedAt: new Date().toISOString() }, ...current.favorites].slice(0, 120);
    commitWorkspace({ ...current, favorites });
    toast(exists ? '已从灵感册取消收藏。' : '已收藏到当前书籍的灵感册。', exists ? 'info' : 'success');
    return !exists;
  }, [commitWorkspace, toast]);

  const handleContentChange = useCallback((nextContent) => {
    const currentBook = bookRef.current;
    const located = findChapter(currentBook, activeChapterIdRef.current);
    if (!located) return;
    const value = String(nextContent ?? '');
    const now = new Date().toISOString();
    const nextBook = {
      ...currentBook,
      volumes: currentBook.volumes.map((volume) => (
        volume.id !== located.volume.id
          ? volume
          : {
              ...volume,
              chapters: volume.chapters.map((chapter) => (
                chapter.id !== located.chapter.id
                  ? chapter
                  : { ...chapter, content: value, wordCount: countWords(value), updatedAt: now }
              )),
            }
      )),
    };
    bookRef.current = nextBook;
    setBook(nextBook);
    pendingRef.current = {
      bookId: currentBookIdRef.current,
      volumeId: located.volume.id,
      chapterId: located.chapter.id,
      content: value,
    };
    setSaveState('dirty');
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      flushSave();
    }, 650);
  }, [flushSave]);

  function handleNavigate(nextView) {
    if (nextView === view) return;
    if (pendingRef.current) flushSave();
    setView(nextView);
  }

  async function handleSelectChapter(chapterId) {
    if (!bookRef.current) return;
    if (chapterId === activeChapterIdRef.current) {
      if (view !== 'write') setView('write');
      return;
    }
    const ok = await flushSave();
    if (!ok) return;
    activeChapterIdRef.current = chapterId;
    setActiveChapterId(chapterId);
    rememberLastChapter(currentBookIdRef.current, chapterId);
    const located = findChapter(bookRef.current, chapterId);
    setLastSavedAt(located?.chapter.updatedAt || null);
    setSaveState('saved');
    setView('write');
  }

  async function handleSwitchBook(bookId) {
    if (!bookId || bookId === currentBookIdRef.current) return;
    const ok = await flushSave();
    if (!ok) return;
    try {
      await loadBookIntoState(bookId, { viewWrite: true });
      setView('write');
      toast('已切换书籍。', 'info');
    } catch (error) {
      toast(friendlyError(error), 'error');
      await refreshBooks();
    }
  }

  async function handleOpenFolder(bookId) {
    try {
      await api.library.openFolder({ bookId: bookId || undefined });
    } catch (error) {
      toast(friendlyError(error), 'error');
    }
  }

  function requireSavedPending() {
    if (!pendingRef.current) return Promise.resolve(true);
    return flushSave();
  }

  function openCreateBook() {
    setDialog({
      kind: 'name',
      action: 'createBook',
      title: '新建一本书',
      eyebrow: 'NEW BOOK',
      description: '每本书都会在书库中拥有独立的文件夹，分卷与章节各自收纳，互不打扰。',
      label: '书名',
      placeholder: '例如：雾港守夜人',
      confirmLabel: '创建书籍',
      initialValue: '',
    });
  }

  function openRenameBook() {
    if (!bookRef.current) return;
    setDialog({
      kind: 'name',
      action: 'renameBook',
      title: '重命名书籍',
      eyebrow: 'RENAME BOOK',
      description: '书名与文件夹名称会同步更新，书稿内容与档案不受影响。',
      label: '书名',
      placeholder: '输入新的书名',
      initialValue: bookRef.current.title,
      confirmLabel: '保存书名',
    });
  }

  function openDeleteBook() {
    if (!bookRef.current) return;
    setDialog({
      kind: 'confirm',
      action: 'deleteBook',
      payload: { bookId: bookRef.current.id },
      title: `删除《${bookRef.current.title}》？`,
      eyebrow: 'DELETE BOOK',
      description: '整本书的文件夹、所有分卷与章节文件会一起移入系统回收站，之后可在回收站中恢复。',
      details: '书籍档案与灵感收藏会随书库文件夹一起被移走。此操作不会立即永久删除文件。',
      confirmLabel: '删除整本书',
    });
  }

  function openCreateVolume() {
    if (!bookRef.current) return;
    const nextNumber = bookRef.current.nextVolumeNumber || bookRef.current.volumes.length + 1;
    setDialog({
      kind: 'name',
      action: 'createVolume',
      title: '新建分卷',
      eyebrow: 'NEW VOLUME',
      description: '分卷会成为书库里的独立文件夹，用来收纳属于这一卷的章节。',
      label: '分卷名（可选）',
      placeholder: '例如：雾港来客',
      initialValue: '',
      allowEmpty: true,
      confirmLabel: '创建分卷',
      previewText: `第${chineseNumber(nextNumber)}卷`,
      note: `留空则直接显示为“第${chineseNumber(nextNumber)}卷”；卷号会自动生成。`,
    });
  }

  function openRenameVolume(volume) {
    setDialog({
      kind: 'name',
      action: 'renameVolume',
      payload: { volumeId: volume.id },
      title: '重命名分卷',
      eyebrow: 'RENAME VOLUME',
      description: '分卷文件夹会同步改名，里面的章节文件会原样保留。',
      label: '分卷名（可选）',
      placeholder: `留空则只显示“第${chineseNumber(volume.number)}卷”`,
      initialValue: volume.title || '',
      allowEmpty: true,
      confirmLabel: '保存分卷名',
      previewText: volumeTitle(volume),
    });
  }

  function openDeleteVolume(volume) {
    const count = volume.chapters.length;
    setDialog({
      kind: 'confirm',
      action: 'deleteVolume',
      payload: { volumeId: volume.id },
      title: `删除「${volumeTitle(volume)}」？`,
      eyebrow: 'DELETE VOLUME',
      description: count > 0
        ? `这一卷包含 ${count} 个章节。整个分卷文件夹会移入系统回收站，章节文件不会立即永久消失。`
        : '这个空分卷文件夹会移入系统回收站。',
      details: count > 0 ? `将一并移走：${volume.chapters.map((chapter) => chapterTitle(chapter)).join('、')}` : '',
      confirmLabel: '删除分卷',
    });
  }

  function openCreateChapter(volumeId) {
    if (!bookRef.current) return;
    const currentBook = bookRef.current;
    const located = findChapter(currentBook, activeChapterIdRef.current);
    const chosenVolume = volumeId
      || located?.volume.id
      || currentBook.volumes[currentBook.volumes.length - 1]?.id
      || '';
    const volumes = currentBook.volumes.map((volume) => ({ id: volume.id, label: volumeTitle(volume) }));
    const nextNumber = currentBook.nextChapterNumber || 1;
    setDialog({
      kind: 'name',
      action: 'createChapter',
      payload: {},
      title: '新建章节',
      eyebrow: 'NEW CHAPTER',
      description: volumes.length > 0
        ? '章节编号会自动生成，并保存到所选分卷的文件夹中。创建后可以直接开始写。'
        : '这将是全书的第一卷、第一章。卷号与章号会自动生成，并建立对应的文件夹。',
      label: '章节名（可选）',
      placeholder: '例如：雾里的渡灯',
      initialValue: '',
      allowEmpty: true,
      confirmLabel: '创建并开始写',
      previewText: `第${nextNumber}章`,
      volumes,
      initialVolumeId: chosenVolume,
      note: '留空将命名为“未命名章节”；编号会自动排在已有章节之后。',
    });
  }

  function openRenameChapter(volume, chapter) {
    setDialog({
      kind: 'name',
      action: 'renameChapter',
      payload: { volumeId: volume.id, chapterId: chapter.id },
      title: '重命名章节',
      eyebrow: 'RENAME CHAPTER',
      description: '章节编号不会改变，文件名会随标题更新，正文内容不受影响。',
      label: '章节名',
      placeholder: '输入新的章节名',
      initialValue: chapter.title || '',
      confirmLabel: '保存章节名',
      previewText: `第${chapter.number}章`,
    });
  }

  function openDeleteChapter(volume, chapter) {
    setDialog({
      kind: 'confirm',
      action: 'deleteChapter',
      payload: { volumeId: volume.id, chapterId: chapter.id },
      title: `删除「${chapterTitle(chapter)}」？`,
      eyebrow: 'DELETE CHAPTER',
      description: '这一章的正文文件会移入系统回收站，不会立即永久消失，之后可在回收站中恢复。',
      details: `所属分卷：${volumeTitle(volume)} · 当前约 ${formatNumber(chapter.wordCount || 0)} 字`,
      confirmLabel: '删除章节',
    });
  }

  async function submitPrompt(value, extra) {
    if (!dialog) return;
    const action = dialog.action;
    const bookId = currentBookIdRef.current;
    if (!(await requireSavedPending())) throw new Error('当前章节尚未保存成功，请稍后再试。');

    if (action === 'createBook') {
      const created = await api.library.createBook(value);
      await refreshBooks();
      await loadBookIntoState(created.id, { viewWrite: true });
      setView('write');
      toast('新书已创建，开始写下第一句吧。', 'success');
      return;
    }
    if (!bookId) throw new Error('当前没有打开的书籍。');

    if (action === 'renameBook') {
      await api.library.renameBook({ bookId, title: value });
      await refreshBooks();
      await reloadCurrentBook();
      toast('书名已更新。', 'success');
      return;
    }
    if (action === 'createVolume') {
      await api.library.createVolume({ bookId, title: value });
      await refreshBooks();
      await reloadCurrentBook();
      toast('分卷已创建。', 'success');
      return;
    }
    if (action === 'renameVolume') {
      await api.library.renameVolume({ bookId, volumeId: dialog.payload.volumeId, title: value });
      await refreshBooks();
      await reloadCurrentBook();
      toast('分卷名已更新。', 'success');
      return;
    }
    if (action === 'createChapter') {
      const volumeId = extra?.volumeId || dialog.initialVolumeId || null;
      const created = await api.library.createChapter({ bookId, volumeId, title: value });
      await refreshBooks();
      const loaded = await api.library.loadBook(bookId);
      applyLoadedBook(loaded, created.chapterId);
      setView('write');
      toast('章节已创建，开始写吧。', 'success');
      return;
    }
    if (action === 'renameChapter') {
      await api.library.renameChapter({
        bookId,
        volumeId: dialog.payload.volumeId,
        chapterId: dialog.payload.chapterId,
        title: value,
      });
      await refreshBooks();
      await reloadCurrentBook();
      toast('章节名已更新。', 'success');
      return;
    }
    throw new Error('未知操作');
  }

  async function submitConfirm() {
    if (!dialog) return;
    const action = dialog.action;
    const bookId = currentBookIdRef.current;
    if (!(await requireSavedPending())) throw new Error('当前章节尚未保存成功，请稍后再试。');

    if (action === 'deleteChapter') {
      if (!bookId) return;
      const neighbor = nextChapterSelection(bookRef.current, dialog.payload.chapterId);
      await api.library.deleteChapter({
        bookId,
        volumeId: dialog.payload.volumeId,
        chapterId: dialog.payload.chapterId,
      });
      await refreshBooks();
      const loaded = await api.library.loadBook(bookId);
      applyLoadedBook(loaded, neighbor?.id || null);
      toast('章节已移入系统回收站。', 'info');
      return;
    }
    if (action === 'deleteVolume') {
      if (!bookId) return;
      await api.library.deleteVolume({ bookId, volumeId: dialog.payload.volumeId });
      await refreshBooks();
      const loaded = await api.library.loadBook(bookId);
      applyLoadedBook(loaded);
      toast('分卷已移入系统回收站。', 'info');
      return;
    }
    if (action === 'deleteBook') {
      const deletingId = dialog.payload.bookId;
      await api.library.deleteBook({ bookId: deletingId });
      const list = await refreshBooks();
      if (deletingId === currentBookIdRef.current) {
        if (list.length > 0) {
          await loadBookIntoState(list[0].id, { viewWrite: true });
        } else {
          pendingRef.current = null;
          bookRef.current = null;
          activeChapterIdRef.current = null;
          currentBookIdRef.current = null;
          workspaceRef.current = freshWorkspace();
          setBook(null);
          setFolderName('');
          setCurrentBookId(null);
          setActiveChapterId(null);
          setWorkspace(freshWorkspace());
          setSaveState('saved');
          setLastSavedAt(null);
          rememberLastBook('');
        }
      }
      setView('write');
      toast('书籍已移入系统回收站。', 'info');
      return;
    }
    throw new Error('未知操作');
  }

  async function handleCreateSample() {
    if (sampleLoading) return;
    setSampleLoading(true);
    try {
      if (!(await requireSavedPending())) return;
      const created = await api.library.createSample();
      await refreshBooks();
      await loadBookIntoState(created.id, { viewWrite: true });
      setView('write');
      toast('示例书《雾港守夜人》已放入书库，可随时保留或删除。', 'success');
    } catch (error) {
      toast(friendlyError(error), 'error');
    } finally {
      setSampleLoading(false);
    }
  }

  async function handleSaveExpandedChapter(payload) {
    if (!(await requireSavedPending())) throw new Error('当前章节尚未保存成功，请稍后再保存扩写稿。');
    const bookId = currentBookIdRef.current;
    if (!bookId) throw new Error('当前没有打开的书籍。');
    const volumeId = payload?.volumeId ? String(payload.volumeId) : null;
    const content = String(payload?.content ?? '');
    if (!content.trim()) throw new Error('裁剪后的扩写稿为空，无法保存。');
    const created = await api.library.createChapter({ bookId, volumeId, title: payload?.title || '扩写稿' });
    try {
      await api.library.saveChapter({
        bookId,
        volumeId: created.volumeId,
        chapterId: created.chapterId,
        content,
      });
    } catch (error) {
      await api.library.deleteChapter({
        bookId,
        volumeId: created.volumeId,
        chapterId: created.chapterId,
      }).catch(() => {});
      throw error;
    }
    if (payload?.tempId) {
      await api.expansion.removeTemp({ id: payload.tempId }).catch(() => {});
    }
    await refreshBooks();
    const loaded = await api.library.loadBook(bookId);
    applyLoadedBook(loaded, created.chapterId);
    rememberLastChapter(bookId, created.chapterId);
    setView('write');
    toast('扩写稿已保存为新章节，原章节保持不变。', 'success');
    return created;
  }

  if (!ready) return <Splash />;

  const located = findChapter(book, activeChapterId);

  return (
    <div className="app">
      <TitleBar bookTitle={book?.title} />
      <div className="app-body">
        <Rail view={view} onNavigate={handleNavigate} />
        {view === 'write' && book ? (
          <Binder
            books={books}
            currentBookId={currentBookId}
            book={book}
            folderName={folderName}
            activeChapterId={activeChapterId}
            loading={bookLoading}
            onSelectChapter={handleSelectChapter}
            onSwitchBook={handleSwitchBook}
            onRefreshBooks={refreshBooks}
            onNewBook={openCreateBook}
            onRenameBook={openRenameBook}
            onDeleteBook={openDeleteBook}
            onNewVolume={openCreateVolume}
            onRenameVolume={openRenameVolume}
            onDeleteVolume={openDeleteVolume}
            onNewChapter={openCreateChapter}
            onRenameChapter={openRenameChapter}
            onDeleteChapter={openDeleteChapter}
            onOpenFolder={handleOpenFolder}
          />
        ) : null}
        <div className="main-column">
          <Topbar
            view={view}
            book={book}
            activeChapterId={activeChapterId}
            saveState={saveState}
            reminders={reminders}
            settings={settings}
            onUpdateSettings={updateSettings}
            onNavigate={handleNavigate}
          />
          <main className={`main-area${view === 'write' ? ' main-area-fixed' : ''}`} ref={mainScrollRef}>
            {view === 'write' ? (
              !book ? (
                <WelcomeView onNewBook={openCreateBook} onCreateSample={handleCreateSample} sampleBusy={sampleLoading} />
              ) : located ? (
                <WritingView
                  book={book}
                  activeChapterId={activeChapterId}
                  settings={settings}
                  saveState={saveState}
                  lastSavedAt={lastSavedAt}
                  onContentChange={handleContentChange}
                  onRenameChapter={openRenameChapter}
                  onDeleteChapter={openDeleteChapter}
                  onUpdateSettings={updateSettings}
                  neteaseOn={neteaseOn}
                  neteaseBusy={neteaseBusy}
onToggleNetease={handleToggleNetease}
onGoSettings={() => handleNavigate('settings')}
onToast={toast}
/>
              ) : (
                <EmptyBookView book={book} onNewChapter={openCreateChapter} onNewVolume={openCreateVolume} />
              )
            ) : null}
            {view === 'archives' ? (
              <ArchivesView
                book={book}
                activeChapterId={activeChapterId}
                workspace={workspace}
                settings={settings}
                secretFlags={secretFlags}
                canUseAI={secretFlags.apiKeySet}
                onSaveArchive={saveArchive}
                onToast={toast}
                onGoSettings={() => handleNavigate('settings')}
                onNewBook={openCreateBook}
              />
            ) : null}
            {view === 'expand' ? (
              <ExpandView
                book={book}
                activeChapterId={activeChapterId}
                canUseAI={secretFlags.apiKeySet}
                onGoSettings={() => handleNavigate('settings')}
                onSaveExpandedChapter={handleSaveExpandedChapter}
                onToast={toast}
                onNewBook={openCreateBook}
              />
            ) : null}
            {view === 'names' ? (
              <NamesView favorites={workspace.favorites || []} onToggleFavorite={toggleFavorite} onToast={toast} />
            ) : null}
            {view === 'review' ? (
              <ReviewView
                book={book}
                activeChapterId={activeChapterId}
                settings={settings}
                secretFlags={secretFlags}
                savedReview={workspace.review || null}
                onSaveReview={saveReview}
                onGoSettings={() => handleNavigate('settings')}
                onToast={toast}
                onNewBook={openCreateBook}
              />
            ) : null}
            {view === 'research' ? (
              <ResearchView
                settings={settings}
                secretFlags={secretFlags}
                onGoSettings={() => handleNavigate('settings')}
                onToast={toast}
              />
            ) : null}
            {view === 'settings' ? (
              <SettingsView
                settings={settings}
                secretFlags={secretFlags}
                appInfo={appInfo}
                onSaveSettings={saveSettingsForm}
                onTestApi={handleTestApi}
                onOpenLibraryFolder={() => handleOpenFolder(null)}
                onChooseLibraryFolder={handleChooseLibraryFolder}
                onInspectLibraryLocation={handleInspectLibraryLocation}
                onChangeLibraryLocation={handleChangeLibraryLocation}
                testBreak={reminders.testBreak}
                onToast={toast}
              />
            ) : null}
          </main>
        </div>
      </div>

      {dialog?.kind === 'name' ? (
        <NameDialog
          config={dialog}
          onClose={() => setDialog(null)}
          onConfirm={(value, extra) => submitPrompt(value, extra)}
        />
      ) : null}
      {dialog?.kind === 'confirm' ? (
        <ConfirmDialog
          config={dialog}
          onClose={() => setDialog(null)}
          onConfirm={submitConfirm}
        />
      ) : null}
      <ReminderModal
        modal={reminders.modal}
        onRest={reminders.finishBreak}
        onSnooze={reminders.snoozeBreak}
        onDismiss={reminders.dismissModal}
      />
      <ToastStack toasts={toasts} />
    </div>
  );
}

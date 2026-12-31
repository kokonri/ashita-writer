import { countWords } from './text.js';

const CN_DIGITS = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'];

export function chineseNumber(input) {
  const number = Math.max(1, Math.floor(Number(input) || 1));
  if (number < 10) return CN_DIGITS[number];
  if (number < 20) return `十${number % 10 === 0 ? '' : CN_DIGITS[number % 10]}`;
  if (number < 100) {
    return `${CN_DIGITS[Math.floor(number / 10)]}十${number % 10 === 0 ? '' : CN_DIGITS[number % 10]}`;
  }
  if (number < 1000) {
    const hundreds = Math.floor(number / 100);
    const remainder = number % 100;
    if (remainder === 0) return `${CN_DIGITS[hundreds]}百`;
    if (remainder < 10) return `${CN_DIGITS[hundreds]}百零${CN_DIGITS[remainder]}`;
    if (remainder < 20) return `${CN_DIGITS[hundreds]}百一十${remainder % 10 === 0 ? '' : CN_DIGITS[remainder % 10]}`;
    return `${CN_DIGITS[hundreds]}百${chineseNumber(remainder)}`;
  }
  return String(number);
}

export function volumeTitle(volume) {
  return `第${chineseNumber(volume.number)}卷${volume.title ? ` ${volume.title}` : ''}`;
}

export function chapterTitle(chapter) {
  return `第${chapter.number}章 ${chapter.title || '未命名章节'}`;
}

export function allChapters(book) {
  if (!book) return [];
  return book.volumes.flatMap((volume) =>
    volume.chapters.map((chapter) => ({
      ...chapter,
      volumeId: volume.id,
      volumeTitle: volumeTitle(volume),
      label: chapterTitle(chapter),
    })),
  );
}

export function findChapter(book, chapterId) {
  if (!book || !chapterId) return null;
  for (const volume of book.volumes) {
    const chapter = volume.chapters.find((item) => item.id === chapterId);
    if (chapter) return { volume, chapter };
  }
  return null;
}

export function firstChapter(book) {
  for (const volume of book.volumes) {
    if (volume.chapters.length > 0) return { volume, chapter: volume.chapters[0] };
  }
  return null;
}

export function totalWords(book) {
  if (!book) return 0;
  return book.volumes.reduce(
    (sum, volume) => sum + volume.chapters.reduce((subtotal, chapter) => subtotal + (chapter.wordCount || 0), 0),
    0,
  );
}

/**
 * 按“全书 / 当前卷 / 当前章”整理出范围内章节，供档案归纳与 AI 阅稿使用。
 */
export function scopeChapters(book, activeChapterId, scope) {
  if (!book) return { chapters: [], scopeLabel: '', volume: null, chapter: null };
  const located = findChapter(book, activeChapterId);
  const activeVolume =
    located?.volume ?? book.volumes.find((volume) => volume.chapters.length > 0) ?? book.volumes[0] ?? null;
  const activeChapter =
    located?.chapter ?? activeVolume?.chapters[0] ?? null;

  const mapVolume = (volume) =>
    volume.chapters.map((chapter) => ({
      ...chapter,
      id: chapter.id,
      volumeId: volume.id,
      number: chapter.number,
      title: chapter.title,
      label: chapterTitle(chapter),
      volumeTitle: volumeTitle(volume),
      content: chapter.content || '',
      wordCount: chapter.wordCount || 0,
    }));

  if (scope === 'chapter' && activeVolume && activeChapter) {
    return {
      chapters: mapVolume(activeVolume).filter((chapter) => chapter.id === activeChapter.id),
      scopeLabel: `${volumeTitle(activeVolume)} · ${chapterTitle(activeChapter)}`,
      volume: activeVolume,
      chapter: activeChapter,
    };
  }
  if (scope === 'volume' && activeVolume) {
    return {
      chapters: mapVolume(activeVolume),
      scopeLabel: volumeTitle(activeVolume),
      volume: activeVolume,
      chapter: activeChapter,
    };
  }
  return {
    chapters: book.volumes.flatMap((volume) => mapVolume(volume)),
    scopeLabel: `《${book.title}》全书`,
    volume: activeVolume,
    chapter: activeChapter,
  };
}

export function writtenChapters(chapters) {
  return chapters.filter((chapter) => String(chapter.content ?? '').trim().length > 0);
}

export function contentWords(chapters) {
  return chapters.reduce((sum, chapter) => sum + countWords(chapter.content || ''), 0);
}

export function nextChapterSelection(book, removedChapterId) {
  const flat = allChapters(book);
  if (flat.length === 0) return null;
  const index = flat.findIndex((chapter) => chapter.id === removedChapterId);
  if (index >= 0 && flat[index + 1]) return flat[index + 1];
  if (index > 0) return flat[index - 1];
  return flat[0];
}

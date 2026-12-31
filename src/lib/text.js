/**
 * 文字统计与自动排版。
 *
 * 字数口径：统计 Unicode 字母与数字（一个汉字、一个英文字母、一个数字各计 1），
 * 不计标点、空白和符号。工具提示与设置页会明确展示这一口径。
 */

const WORD_PATTERN = /[\p{L}\p{N}]/gu;
const HAN_PATTERN = /\p{Script=Han}/u;
const PROTECTED_PATTERN =
  /https?:\/\/[^\s]+|www\.[^\s]+|[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}|\d+(?:[.,:/\-]\d+)+(?:%|°[CF])?/g;

export function countWords(text = '') {
  const matches = String(text).match(WORD_PATTERN);
  return matches ? matches.length : 0;
}

export function isHan(char = '') {
  return HAN_PATTERN.test(char);
}

function createProtectedMask(line) {
  const mask = new Uint8Array(line.length);
  for (const match of line.matchAll(PROTECTED_PATTERN)) {
    const start = match.index ?? 0;
    for (let i = start; i < start + match[0].length; i += 1) mask[i] = 1;
  }
  return mask;
}

function prevNonSpace(line, index) {
  for (let i = index - 1; i >= 0; i -= 1) {
    if (!/\s/.test(line[i])) return { char: line[i], index: i };
  }
  return { char: '', index: -1 };
}

function nextNonSpace(line, index) {
  for (let i = index + 1; i < line.length; i += 1) {
    if (!/\s/.test(line[i])) return { char: line[i], index: i };
  }
  return { char: '', index: -1 };
}

const CHINESE_PUNCTUATION = /[，。！？；：、…—（）“”‘’《》〈〉【】「」『』]/u;

function hasChineseNeighbour(prev, next) {
  return (
    isHan(prev.char) ||
    isHan(next.char) ||
    CHINESE_PUNCTUATION.test(prev.char) ||
    CHINESE_PUNCTUATION.test(next.char)
  );
}

function toFullWidthPunctuation(line, openIndex, closeIndex) {
  const mask = createProtectedMask(line);
  const hasHan = HAN_PATTERN.test(line);
  let quoteOpen = true;
  let result = '';

  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (mask[i]) {
      result += char;
      continue;
    }
    const prev = prevNonSpace(line, i);
    const next = nextNonSpace(line, i);
    const chinese = hasChineseNeighbour(prev, next);

    if (char === '.' && line[i + 1] === '.' && line[i + 2] === '.') {
      let end = i + 3;
      while (line[end] === '.') end += 1;
      const beforeDots = prevNonSpace(line, i);
      const afterDots = { char: line[end] ?? '', index: end };
      if (hasChineseNeighbour(beforeDots, afterDots)) {
        result += '……';
        i = end - 1;
        continue;
      }
    }

    if (char === '…' && !mask[i] && line[i - 1] !== '…') {
      let end = i + 1;
      while (line[end] === '…') end += 1;
      result += '……';
      i = end - 1;
      continue;
    }

    if (char === '.' && chinese && !(/\d/.test(prev.char) && /\d/.test(next.char))) {
      result += '。';
      continue;
    }
    if (char === ',' && chinese && !(/\d/.test(prev.char) && /\d/.test(next.char))) {
      result += '，';
      continue;
    }
    if (char === '!' && chinese) {
      result += '！';
      continue;
    }
    if (char === '?' && chinese) {
      result += '？';
      continue;
    }
    if (char === ';' && chinese) {
      result += '；';
      continue;
    }
    if (char === ':' && chinese) {
      result += '：';
      continue;
    }
    if (char === '(' && (isHan(next.char) || isHan(prev.char) || next.char === '（' || prev.char === '）')) {
      result += '（';
      continue;
    }
    if (char === ')' && (isHan(prev.char) || isHan(next.char) || prev.char === '）' || next.char === '（')) {
      result += '）';
      continue;
    }
    if (char === '"' && hasHan) {
      result += quoteOpen ? '“' : '”';
      quoteOpen = !quoteOpen;
      continue;
    }
    result += char;
  }

  // 中文标点前后的半角空格会破坏排版节奏，仅在中文字符相邻时清理。
  return result
    .replace(/([\p{Script=Han}])[ \t]+([，。！？；：、）》】」』”’])/gu, '$1$2')
    .replace(/([，。！？；：、（《【「『“‘])[ \t]+([\p{Script=Han}])/gu, '$1$2')
    .replace(/([，。！？；：、]|（|《|【|「|『)[ \t]+([““‘（《【「『\p{Script=Han}])/gu, '$1$2')
    .replace(/([\p{Script=Han}])[ \t]+([（《【「『“‘])/gu, '$1$2')
    .replace(/([）》】」』”’])[ \t]+([\p{Script=Han}])/gu, '$1$2');
}

function shouldSkipIndent(line) {
  return /^#{1,6}(?:\s|$)/.test(line) || /^[\s*\-—─=_~·•◇◆※]+$/.test(line) || /^—{2,}/.test(line);
}

/**
 * 一键排版：
 * - 统一换行、清理行尾空白；
 * - 合并多余空行，段首统一为两个全角空格；
 * - 中文语境中的半角标点、直引号和省略号改为规范中文标点；
 * - URL、邮箱、数字（小数、日期、时间等）原样保留。
 */
export function autoFormat(input = '', options = {}) {
  const indent = options.indent ?? '\u3000\u3000';
  const normalized = String(input).replace(/\r\n?/g, '\n');
  const rawLines = normalized.split('\n');
  const result = [];

  for (const raw of rawLines) {
    const trimmed = raw
      .replace(/^[ \t\u00a0\u3000]+/, '')
      .replace(/[ \t\u00a0\u3000]+$/, '');
    if (!trimmed) {
      if (result.length > 0 && result[result.length - 1] !== '') result.push('');
      continue;
    }
    const line = toFullWidthPunctuation(trimmed, false, true);
    result.push(shouldSkipIndent(line) ? line : `${indent}${line}`);
  }

  while (result.length > 0 && result[0] === '') result.shift();
  while (result.length > 0 && result[result.length - 1] === '') result.pop();
  return result.join('\n');
}

export function excerpt(text = '', max = 120) {
  const clean = String(text).replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, Math.max(0, max - 1)).trimEnd()}…`;
}

export function formatNumber(value) {
  return Number(value || 0).toLocaleString('zh-CN');
}

export function formatDateTime(value, withSeconds = false) {
  if (!value) return '尚未保存';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '尚未保存';
  const now = new Date();
  const sameDay = date.toDateString() === now.toDateString();
  const time = date.toLocaleTimeString('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
    ...(withSeconds ? { second: '2-digit' } : {}),
    hour12: false,
  });
  if (sameDay) return `今天 ${time}`;
  return `${date.getMonth() + 1}月${date.getDate()}日 ${time}`;
}

export function formatRelativeTime(value) {
  if (!value) return '尚未生成';
  const date = new Date(value);
  const delta = Date.now() - date.getTime();
  if (!Number.isFinite(delta)) return '尚未生成';
  if (delta < 60_000) return '刚刚';
  if (delta < 3_600_000) return `${Math.floor(delta / 60_000)} 分钟前`;
  if (delta < 86_400_000) return `${Math.floor(delta / 3_600_000)} 小时前`;
  return `${date.getMonth() + 1}月${date.getDate()}日`;
}

import {
  CHINA_POOL,
  CENTRAL_ASIA_GROUPS,
  EUROPE_GROUPS,
  JAPAN_POOL,
  NAME_CATEGORIES,
  STEPPE_GROUPS,
} from './nameData.js';

export const GENDER_LABELS = {
  male: '男性',
  female: '女性',
  neutral: '中性',
  all: '不限',
};

const GENERATE_COUNT = 6;
const ATTEMPTS_PER_NAME = 60;

function pick(list, rng) {
  return list[Math.floor(rng() * list.length)];
}

function pickGender(available, requested, rng) {
  if (requested !== 'all' && available.includes(requested)) return requested;
  return pick(available, rng);
}

export function getCategoryMeta(categoryId) {
  return NAME_CATEGORIES.find((item) => item.id === categoryId) ?? NAME_CATEGORIES[0];
}

export function getAvailableGenders(categoryId) {
  switch (categoryId) {
    case 'china':
    case 'japan':
    case 'europe':
      return ['male', 'female', 'neutral'];
    default:
      return ['male', 'female'];
  }
}

function composeOne(categoryId, gender, rng) {
  if (categoryId === 'china') {
    const surname = pick(CHINA_POOL.surnames, rng);
    const given = pick(CHINA_POOL[gender], rng);
    return {
      name: `${surname}${given}`,
      roman: '',
      origin: '中国',
      note: '姓 + 名',
      gender,
    };
  }

  if (categoryId === 'japan') {
    const surname = pick(JAPAN_POOL.surnames, rng);
    const given = pick(JAPAN_POOL[gender], rng);
    return {
      name: `${surname} ${given}`,
      roman: '',
      origin: '日本',
      note: '日本汉字姓名',
      gender,
    };
  }

  if (categoryId === 'europe') {
    const group = pick(EUROPE_GROUPS, rng);
    const first = pick(group[gender], rng);
    const surname = pick(group.surnames, rng);
    return {
      name: `${first.zh}·${surname.zh}`,
      roman: `${first.latin} ${surname.latin}`,
      origin: group.label,
      note: '中文译名 · 名字 + 姓氏',
      gender,
    };
  }

  if (categoryId === 'central_asia') {
    const group = pick(CENTRAL_ASIA_GROUPS, rng);
    const given = pick(group[gender], rng);
    const surname = pick(group.surnames, rng)[gender];
    return {
      name: `${given.zh}·${surname.zh}`,
      roman: `${given.latin} ${surname.latin}`,
      origin: group.label,
      note: '名字 + 姓氏',
      gender,
    };
  }

  if (categoryId === 'steppe') {
    const group = pick(STEPPE_GROUPS, rng);
    const given = pick(group[gender], rng);
    const father = pick(group.fathers, rng);
    return {
      name: `${given.zh}·${father.zh}`,
      roman: `${given.latin} ${father.latin}`,
      origin: group.label,
      note: '名字 + 父名',
      gender,
    };
  }

  throw new Error(`未知的人名分类：${categoryId}`);
}

/**
 * 生成随机人名。rng 可注入，方便测试和复现。
 */
export function generateNames(categoryId, options = {}) {
  const { gender = 'all', count = GENERATE_COUNT, rng = Math.random } = options;
  if (typeof rng !== 'function') throw new TypeError('rng 必须是函数');
  const meta = NAME_CATEGORIES.find((item) => item.id === categoryId);
  if (!meta) throw new Error(`未知的人名分类：${categoryId}`);
  const available = getAvailableGenders(categoryId);
  const safeCount = Math.max(1, Math.min(12, Number.isFinite(count) ? Math.floor(count) : GENERATE_COUNT));
  const seen = new Set();
  const results = [];
  const maxAttempts = safeCount * ATTEMPTS_PER_NAME;

  for (let attempt = 0; attempt < maxAttempts && results.length < safeCount; attempt += 1) {
    const chosenGender = pickGender(available, gender, rng);
    const item = composeOne(categoryId, chosenGender, rng);
    const id = `${categoryId}:${item.name}`;
    if (seen.has(id)) continue;
    seen.add(id);
    results.push({
      ...item,
      id,
      category: categoryId,
      categoryLabel: meta.label,
    });
  }
  return results;
}

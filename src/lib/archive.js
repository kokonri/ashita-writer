/**
 * 设定档案：元信息、AI 返回结果校验与整理、取证回答校验等纯函数。
 */

export const ARCHIVE_ORDER = ['plot', 'characters', 'world', 'monsters', 'spells'];

export const ARCHIVE_TYPES = {
  plot: {
    id: 'plot',
    label: '剧情归纳',
    eyebrow: 'STORY THREAD',
    action: '归纳主要剧情',
    actionAgain: '重新归纳',
    emptyTitle: '故事走到哪里了？',
    emptyText: '从已写正文里收拢主线、章节脉络与尚未回收的伏笔。',
    unit: '段剧情',
  },
  characters: {
    id: 'characters',
    label: '角色档案',
    eyebrow: 'CHARACTERS',
    action: '生成角色档案',
    actionAgain: '重新扫描',
    emptyTitle: '让登场的人，留下清晰的侧影',
    emptyText: '按姓名、年龄、性别、种族、职业、外貌与一句话经历整理角色。',
    unit: '位角色',
  },
  world: {
    id: 'world',
    label: '世界观档案',
    eyebrow: 'WORLD BOOK',
    action: '生成世界观档案',
    actionAgain: '重新梳理',
    emptyTitle: '为故事的世界，画一张简图',
    emptyText: '提取世界名、大陆、国家与地理，汇成一段简短的世界观速写。',
    unit: '个世界',
  },
  monsters: {
    id: 'monsters',
    label: '怪物档案',
    eyebrow: 'BESTIARY',
    action: '生成怪物档案',
    actionAgain: '重新收录',
    emptyTitle: '别忘了暗处的那些眼睛',
    emptyText: '记录怪物名、所属种族与一段简明描述。',
    unit: '种怪物',
  },
  spells: {
    id: 'spells',
    label: '法术档案',
    eyebrow: 'ARCANA',
    action: '生成法术档案',
    actionAgain: '重新收录',
    emptyTitle: '把力量的规则，写得有迹可循',
    emptyText: '整理法术名、施法要求、法术效果与所需消耗。',
    unit: '种法术',
  },
};

export const CHARACTER_FIELDS = [
  { key: 'name', label: '角色名', placeholder: '例如：沈砚舟' },
  { key: 'age', label: '年龄', placeholder: '例如：24岁' },
  { key: 'gender', label: '性别', placeholder: '例如：男 / 女 / 未提及' },
  { key: 'race', label: '种族', placeholder: '例如：人类 / 妖族' },
  { key: 'occupation', label: '职业', placeholder: '例如：守夜人' },
  { key: 'appearance', label: '外表', placeholder: '外貌、衣着、神态等', multiline: true },
  { key: 'experience', label: '一句话主要经历', placeholder: '用一句话概括与角色最相关的经历', multiline: true },
];

export const WORLD_FIELDS = [
  { key: 'worldName', label: '世界名', placeholder: '例如：长夜世界' },
  { key: 'continents', label: '大陆名', placeholder: '多个名称请用顿号、逗号或换行分隔', list: true },
  { key: 'countries', label: '国家与势力', placeholder: '多个名称请用顿号、逗号或换行分隔', list: true },
  { key: 'geography', label: '地理', placeholder: '山脉、海域、森林等', list: true },
  { key: 'summary', label: '简短描述', placeholder: '用两三句话描述这个世界', multiline: true },
];

export const MONSTER_FIELDS = [
  { key: 'name', label: '怪物名', placeholder: '例如：雾魇' },
  { key: 'race', label: '种族', placeholder: '例如：妖兽 / 亡灵 / 龙族' },
  { key: 'summary', label: '简述', placeholder: '外形、习性、危险之处等', multiline: true },
];

export const SPELL_FIELDS = [
  { key: 'name', label: '法术名', placeholder: '例如：照夜诀' },
  { key: 'requirements', label: '法术要求', placeholder: '施法条件、材料或仪式', multiline: true },
  { key: 'effect', label: '法术效果', placeholder: '施法后会发生什么', multiline: true },
  { key: 'cost', label: '法术消耗', placeholder: '法力、体力、材料或代价', multiline: true },
];

const PLACEHOLDER = '未提及';

function asText(value, fallback = PLACEHOLDER) {
  if (value === null || value === undefined) return fallback;
  if (Array.isArray(value)) {
    const text = value.map((item) => String(item ?? '').trim()).filter(Boolean).join('、');
    return text || fallback;
  }
  if (typeof value === 'object') {
    const text = JSON.stringify(value);
    return text && text !== '{}' ? text : fallback;
  }
  const text = String(value).trim();
  return text || fallback;
}

export function toList(value) {
  if (value === null || value === undefined) return [];
  let items = [];
  if (Array.isArray(value)) items = value;
  else items = String(value).split(/[、,，;；\n]+/);
  const seen = new Set();
  const result = [];
  for (const raw of items) {
    const item = String(raw ?? '').replace(/^[\s·•\-–—]+/, '').trim();
    if (!item || item === PLACEHOLDER || item === '无' || item === '暂无' || item === 'unknown') continue;
    if (seen.has(item)) continue;
    seen.add(item);
    result.push(item);
  }
  return result;
}

function cleanArray(value) {
  if (!Array.isArray(value)) {
    if (typeof value === 'string' && value.trim()) return [value.trim()];
    return [];
  }
  return value
    .map((item) => {
      if (typeof item === 'string') return item.trim();
      if (item && typeof item === 'object') {
        return asText(item.name ?? item.title ?? item.text ?? item.summary ?? '', '');
      }
      return asText(item, '');
    })
    .filter((item) => item && item !== PLACEHOLDER);
}

export function emptyArchiveData(type) {
  switch (type) {
    case 'plot':
      return { overview: '', beats: [], threads: [] };
    case 'characters':
      return { characters: [] };
    case 'world':
      return { worldName: PLACEHOLDER, continents: [], countries: [], geography: [], summary: '' };
    case 'monsters':
      return { monsters: [] };
    case 'spells':
      return { spells: [] };
    default:
      throw new Error(`未知的档案类型：${type}`);
  }
}

export function createEmptyRecord(type) {
  switch (type) {
    case 'characters':
      return {
        name: '新角色', age: PLACEHOLDER, gender: PLACEHOLDER, race: PLACEHOLDER,
        occupation: PLACEHOLDER, appearance: PLACEHOLDER, experience: PLACEHOLDER, locked: false,
      };
    case 'monsters':
      return { name: '新怪物', race: PLACEHOLDER, summary: PLACEHOLDER };
    case 'spells':
      return { name: '新法术', requirements: PLACEHOLDER, effect: PLACEHOLDER, cost: PLACEHOLDER };
    default:
      throw new Error('该档案类型不支持逐条编辑');
  }
}

export function parseAIJson(content) {
  if (typeof content !== 'string') throw new Error('AI 返回内容为空');
  const fenced = content.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1] : content;
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('AI 返回的内容不是有效 JSON');
  const raw = candidate.slice(start, end + 1);
  try {
    return JSON.parse(raw);
  } catch {
    try {
      return JSON.parse(raw.replace(/,\s*([}\]])/g, '$1'));
    } catch {
      throw new Error('AI 返回的 JSON 无法解析，请重试或切换为本地快读');
    }
  }
}

export function normalizeAIArchive(type, raw) {
  if (!raw || typeof raw !== 'object') throw new Error('AI 没有返回可用的档案');
  switch (type) {
    case 'plot': {
      const source = raw.plot && typeof raw.plot === 'object' ? raw.plot : raw;
      const overview = asText(source.overview ?? source.summary ?? source.mainPlot ?? '', '');
      const rawBeats = source.beats ?? source.chapters ?? source.timeline ?? [];
      const beats = (Array.isArray(rawBeats) ? rawBeats : [])
        .map((item) => {
          if (typeof item === 'string') return { chapter: '正文', summary: item.trim() };
          if (!item || typeof item !== 'object') return null;
          const chapter = asText(item.chapter ?? item.title ?? item.name ?? item.chapterTitle ?? '', '正文');
          const summary = asText(item.summary ?? item.plot ?? item.content ?? item.description ?? '', '');
          return summary ? { chapter, summary } : null;
        })
        .filter(Boolean);
      const threads = cleanArray(source.threads ?? source.foreshadowing ?? source.unresolved ?? source.hooks);
      if (!overview && beats.length === 0) throw new Error('AI 未返回有效的剧情归纳');
      return { overview, beats, threads };
    }
    case 'characters': {
      const items = Array.isArray(raw.characters) ? raw.characters : Array.isArray(raw) ? raw : [];
      const characters = items
        .filter((item) => item && typeof item === 'object')
        .map((item) => ({
          name: asText(item.name ?? item.characterName ?? item['角色名']),
          age: asText(item.age ?? item['年龄']),
          gender: asText(item.gender ?? item['性别']),
          race: asText(item.race ?? item.species ?? item['种族']),
          occupation: asText(item.occupation ?? item.job ?? item.profession ?? item['职业']),
          appearance: asText(item.appearance ?? item.looks ?? item['外表']),
          experience: asText(item.experience ?? item.experiences ?? item.background ?? item.story ?? item['一句话主要经历']),
        }))
        .filter((item) => item.name && item.name !== PLACEHOLDER);
      return { characters };
    }
    case 'world': {
      const source = raw.world && typeof raw.world === 'object' ? raw.world : raw;
      return {
        worldName: asText(source.worldName ?? source.name ?? source['世界名'] ?? source.world_name),
        continents: toList(source.continents ?? source.continent ?? source['大陆名'] ?? source['大陆']),
        countries: toList(source.countries ?? source.country ?? source['国家'] ?? source['国家与势力']),
        geography: toList(source.geography ?? source.geographies ?? source['地理']),
        summary: asText(source.summary ?? source.description ?? source.overview ?? source['简短描述'] ?? '', ''),
      };
    }
    case 'monsters': {
      const items = Array.isArray(raw.monsters) ? raw.monsters : Array.isArray(raw.creatures) ? raw.creatures : [];
      const monsters = items
        .filter((item) => item && typeof item === 'object')
        .map((item) => ({
          name: asText(item.name ?? item.monsterName ?? item['怪物名']),
          race: asText(item.race ?? item.species ?? item.type ?? item['种族']),
          summary: asText(item.summary ?? item.description ?? item.brief ?? item['简述']),
        }))
        .filter((item) => item.name && item.name !== PLACEHOLDER);
      return { monsters };
    }
    case 'spells': {
      const items = Array.isArray(raw.spells) ? raw.spells : Array.isArray(raw.magic) ? raw.magic : [];
      const spells = items
        .filter((item) => item && typeof item === 'object')
        .map((item) => ({
          name: asText(item.name ?? item.spellName ?? item['法术名']),
          requirements: asText(item.requirements ?? item.requirement ?? item.condition ?? item['法术要求']),
          effect: asText(item.effect ?? item.effects ?? item['法术效果']),
          cost: asText(item.cost ?? item.price ?? item['法术消耗']),
        }))
        .filter((item) => item.name && item.name !== PLACEHOLDER);
      return { spells };
    }
    default:
      throw new Error(`未知的档案类型：${type}`);
  }
}

function characterNameKey(name) {
  return String(name ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
}

function hasMeaningfulCharacterField(value) {
  const text = String(value ?? '').trim();
  return Boolean(text) && text !== PLACEHOLDER;
}

/**
 * 将新扫描到的角色与已有角色合并。
 *
 * 作者手动锁定的角色必须保留：
 * - 即使这次扫描没有再次识别到该角色，也保留原记录；
 * - 对同名的新结果，只允许用有效的（非“未提及”）内容更新「职业」和「经历」；
 * - 姓名、年龄、性别、种族、外表等其余字段保持不变。
 * 未锁定角色仍遵循原来的重扫逻辑：由新结果替换、新增或移除。
 */
export function mergeCharactersWithLocks(existingCharacters, incomingCharacters) {
  const existingLocked = (Array.isArray(existingCharacters) ? existingCharacters : [])
    .filter((item) => item && typeof item === 'object' && item.locked === true);
  const existingByName = new Map();
  for (const item of Array.isArray(existingCharacters) ? existingCharacters : []) {
    if (!item || typeof item !== 'object') continue;
    const key = characterNameKey(item.name);
    if (key && !existingByName.has(key)) existingByName.set(key, item);
  }
  const incoming = (Array.isArray(incomingCharacters) ? incomingCharacters : [])
    .filter((item) => item && typeof item === 'object');

  const incomingByName = new Map();
  for (const item of incoming) {
    const key = characterNameKey(item.name);
    if (key && !incomingByName.has(key)) incomingByName.set(key, item);
  }

  const lockedNames = new Set();
  const mergedCharacters = [];
  for (const locked of existingLocked) {
    const key = characterNameKey(locked.name);
    const merged = { ...locked, locked: true };
    const update = key ? incomingByName.get(key) : null;
    if (update) {
      if (hasMeaningfulCharacterField(update.occupation)) merged.occupation = update.occupation;
      if (hasMeaningfulCharacterField(update.experience)) merged.experience = update.experience;
    }
    mergedCharacters.push(merged);
    if (key) lockedNames.add(key);
  }
  for (const item of incoming) {
    const key = characterNameKey(item.name);
    if (key && lockedNames.has(key)) continue;
    const previous = key ? existingByName.get(key) : null;
    mergedCharacters.push({
      ...item,
      locked: false,
      ...(previous?.id ? { id: previous.id } : {}),
      ...(previous?.portrait?.fileName ? { portrait: previous.portrait } : {}),
    });
  }
  return mergedCharacters;
}

export function archiveRecordCount(type, data) {
  if (!data) return 0;
  switch (type) {
    case 'plot':
      return data.beats?.length ?? 0;
    case 'characters':
      return data.characters?.length ?? 0;
    case 'world':
      return (data.worldName && data.worldName !== PLACEHOLDER) ||
        (Array.isArray(data.continents) && data.continents.length > 0) ||
        (Array.isArray(data.countries) && data.countries.length > 0) ||
        (Array.isArray(data.geography) && data.geography.length > 0) ||
        (data.summary && String(data.summary).trim())
        ? 1
        : 0;
    case 'monsters':
      return data.monsters?.length ?? 0;
    case 'spells':
      return data.spells?.length ?? 0;
    default:
      return 0;
  }
}

/**
 * 将章节列表压缩进 AI 上下文上限。按原顺序保留，截断时在末尾明确标注。
 */
export function packChaptersForAI(chapters, maxChars = 52000) {
  const included = [];
  let remaining = maxChars;
  let truncated = false;
  for (const chapter of chapters) {
    const content = String(chapter.content ?? '').trim();
    if (!content) continue;
    const headerLen = chapter.label.length + 8;
    if (remaining <= headerLen + 80) {
      truncated = true;
      break;
    }
    const footer = '\n……（本章后文因篇幅省略）';
    if (content.length > remaining - headerLen) {
      const take = Math.max(0, remaining - headerLen - footer.length);
      included.push({ ...chapter, content: `${content.slice(0, take)}${footer}` });
      truncated = true;
      remaining = 0;
      break;
    }
    included.push({ ...chapter, content });
    remaining -= headerLen + content.length;
  }
  return { chapters: included, truncated, originalCount: chapters.length };
}

export function validateGroundedAnswer(answer, sourceCount) {
  if (typeof answer !== 'string' || !answer.trim() || !Number.isFinite(sourceCount) || sourceCount <= 0) {
    return { valid: false, citations: [], invalid: [] };
  }
  const citations = [];
  let invalid = [];
  for (const match of answer.matchAll(/\[(\d+)\]/g)) {
    const number = Number(match[1]);
    if (!citations.includes(number)) citations.push(number);
    if (number < 1 || number > sourceCount) invalid.push(number);
  }
  invalid = [...new Set(invalid)];
  return { valid: citations.length > 0 && invalid.length === 0, citations, invalid };
}

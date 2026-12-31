'use strict';

const crypto = require('node:crypto');

const AGNES_ANALYSIS_MODEL = 'agnes-3.0-flash';
const MAX_ANALYSIS_CHARS = 30000;
const MAX_REFERENCE_CHARACTERS = 4;

function cleanText(value, maxLength) {
  return Array.from(String(value ?? '').replace(/\s+/g, ' ').trim()).slice(0, maxLength).join('');
}

function cleanMultiline(value, maxLength) {
  return Array.from(String(value ?? '').replace(/\r\n?/g, '\n').trim()).slice(0, maxLength).join('');
}

function portraitFileName(character) {
  const value = String(character?.portrait?.fileName || character?.portraitFileName || '').trim();
  return /^portrait-[a-zA-Z0-9_-]{8,100}\.jpg$/.test(value) ? value : '';
}

function normalizeCharacters(characters) {
  if (!Array.isArray(characters)) return [];
  return characters
    .filter((character) => character && typeof character === 'object')
    .map((character) => ({
      id: cleanText(character.id, 100) || crypto.randomUUID(),
      name: cleanText(character.name, 60),
      age: cleanText(character.age, 40),
      gender: cleanText(character.gender, 30),
      race: cleanText(character.race, 40),
      occupation: cleanText(character.occupation, 80),
      appearance: cleanText(character.appearance, 600),
      experience: cleanText(character.experience, 600),
      portraitFileName: portraitFileName(character),
    }))
    .filter((character) => character.name)
    .slice(0, 80);
}

function allowedCharacterBrief(characters) {
  return characters.map((character) => ({
    name: character.name,
    age: character.age && character.age !== '未提及' ? character.age : '',
    gender: character.gender && character.gender !== '未提及' ? character.gender : '',
    occupation: character.occupation && character.occupation !== '未提及' ? character.occupation : '',
    appearance: character.appearance && character.appearance !== '未提及' ? character.appearance : '',
    hasPortrait: Boolean(character.portraitFileName),
  }));
}

function buildSceneAnalysisMessages({ chapterTitle, content, characters }) {
  const allowed = allowedCharacterBrief(characters);
  const system = [
    '你是一位擅长把中文小说改编成单幅叙事插画的分镜编辑。',
    '你的任务不是评价文笔，而是从给定章节中找出适合画成一张横版插图的主要场景。',
    '只能从 user 提供的角色名单里选择角色姓名；不要编造名单外的姓名，也不要把未出场的角色硬塞进场景。',
    '优先选择至少包含一名 hasPortrait 为 true 的角色、人物动作与空间关系清楚、适合单幅画表现的场景。',
    '如果全章都没有名单内角色，也请返回空 scenes 数组，绝对不要虚构角色。',
    '图像场景必须忠实于章节：不改变事件、人物关系、服装与关键道具，不加入原文没有的重要转折。',
    '只输出一个严格 JSON 对象，不要 Markdown、代码围栏、解释或前后缀。',
    'JSON 形状必须是：',
    '{"scenes":[{"title":"短场景标题","summary":"这个场景在章节中发生了什么（1-3句）","characters":["只用角色名单中的精确姓名"],"imagePrompt":"适合图像生成模型的详细画面描述：地点、时间、天气、光线、背景、人物位置与动作、表情、关键道具、镜头距离；避免对白和画面内文字"}],"primary":0}',
    '最多返回 3 个不同场景，primary 是最适合插画的场景的下标。',
    'imagePrompt 尽可能具体、可视化，但不要写“画一张图”、不要要求图片内出现文字、对白、字幕、logo 或水印。',
  ].join('\n');
  const user = JSON.stringify({
    chapterTitle: cleanText(chapterTitle, 100),
    allowedCharacters: allowed,
    chapterText: cleanMultiline(content, MAX_ANALYSIS_CHARS),
  }, null, 2);
  return [
    { role: 'system', content: system },
    { role: 'user', content: user },
  ];
}

function parseJsonObject(content) {
  let text = String(content ?? '').trim();
  if (!text) throw new Error('场景分析结果为空');
  text = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('场景分析结果不是 JSON 对象');
  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch {
    throw new Error('场景分析结果无法解析');
  }
}

function namesFromValue(value) {
  if (Array.isArray(value)) return value.flatMap(namesFromValue);
  if (typeof value !== 'string') return [];
  return value.split(/[，,、;；|/]+/).map((item) => item.trim()).filter(Boolean);
}

function normalizeScenes(raw) {
  const list = Array.isArray(raw?.scenes)
    ? raw.scenes
    : Array.isArray(raw)
      ? raw
      : raw?.scene
        ? [raw.scene]
        : [];
  return list
    .filter((item) => item && typeof item === 'object')
    .map((item) => {
      const summary = cleanMultiline(item.summary || item.description || item.plot || '', 1200);
      const imagePrompt = cleanMultiline(
        item.imagePrompt || item.image_prompt || item.visualPrompt || item.visual_prompt || item.prompt || summary,
        1800,
      );
      return {
        title: cleanText(item.title || '章节主场景', 80),
        summary: summary || imagePrompt.slice(0, 1200),
        imagePrompt,
        characters: namesFromValue(item.characters || item.characterNames || item.cast),
      };
    })
    .filter((item) => item.imagePrompt);
}

function matchCharacterNames(names, characters) {
  const normalized = names.map((name) => name.replace(/\s+/g, ''));
  return characters.filter((character) => {
    const target = character.name.replace(/\s+/g, '');
    return normalized.some((name) => name === target || name.includes(target) || target.includes(name));
  });
}

function sceneText(scene) {
  return `${scene.title || ''}\n${scene.summary || ''}\n${scene.imagePrompt || ''}`;
}

function selectIllustrationScene(plan, characters, content) {
  const scenes = Array.isArray(plan?.scenes) ? plan.scenes : normalizeScenes(plan);
  if (scenes.length === 0) return null;
  const primary = Number.isInteger(plan?.primary) ? plan.primary : 0;
  const summaries = Array.isArray(plan?.scenes) ? plan.scenes : scenes;
  const landscape = content || '';
  const candidates = summaries.map((rawScene, index) => {
    const scene = normalizeScenes({ scenes: [rawScene] })[0] || normalizeScenes(rawScene)[0];
    if (!scene) return null;
    const matched = matchCharacterNames(scene.characters, characters);
    const portraitMatched = matched.filter((character) => character.portraitFileName);
    const mentioned = sceneText(scene);
    const fromText = characters.filter((character) => character.portraitFileName && mentioned.includes(character.name));
    const portraitPool = portraitMatched.length > 0 ? portraitMatched : fromText;
    const referenceCharacters = portraitPool
      .slice()
      .sort((left, right) => {
        const leftIndex = scene.characters.findIndex((name) => name.includes(left.name) || left.name.includes(name));
        const rightIndex = scene.characters.findIndex((name) => name.includes(right.name) || right.name.includes(name));
        return (leftIndex < 0 ? Number.MAX_SAFE_INTEGER : leftIndex)
          - (rightIndex < 0 ? Number.MAX_SAFE_INTEGER : rightIndex);
      })
      .slice(0, MAX_REFERENCE_CHARACTERS);
    const fromChapter = characters.filter((character) => character.portraitFileName && landscape.includes(character.name));
    const score = referenceCharacters.length * 100
      + matched.length * 8
      + fromChapter.length
      + (index === primary ? 12 : 0);
    return { scene, matched, referenceCharacters, score };
  }).filter(Boolean);
  if (candidates.length === 0) return null;
  candidates.sort((left, right) => right.score - left.score);
  const best = candidates[0];
  if (best.referenceCharacters.length === 0) return null;
  return {
    scene: {
      title: best.scene.title,
      summary: best.scene.summary,
      imagePrompt: best.scene.imagePrompt,
      characters: best.matched.map((character) => character.name),
    },
    referenceCharacters: best.referenceCharacters,
    sceneCount: candidates.length,
  };
}

function buildLocalScene(content, characters) {
  const paragraphs = String(content ?? '')
    .replace(/\r\n?/g, '\n')
    .split(/\n+/)
    .map((paragraph) => paragraph.trim())
    .filter((paragraph) => paragraph.length >= 20);
  if (paragraphs.length === 0) return null;
  const portraitCharacters = characters.filter((character) => character.portraitFileName);
  if (portraitCharacters.length === 0) return null;
  let best = null;
  paragraphs.forEach((paragraph, index) => {
    const matched = portraitCharacters.filter((character) => paragraph.includes(character.name));
    if (matched.length === 0) return;
    const mentions = matched.reduce((total, character) => total + paragraph.split(character.name).length - 1, 0);
    const visualWords = (paragraph.match(/[雾雨雪月星灯火山河海城屋门窗桥船衣裙发眉眼手剑刀马光影风烟云]/g) || []).length;
    const score = matched.length * 100 + mentions * 12 + Math.min(80, visualWords * 2) + Math.min(40, index * 2);
    if (!best || score > best.score) best = { paragraph, matched, score };
  });
  if (!best) return null;
  const prompt = best.paragraph.slice(0, 1500);
  return {
    title: '章节主场景',
    summary: best.paragraph.slice(0, 900),
    imagePrompt: prompt,
    characters: best.matched.map((character) => character.name),
    referenceCharacters: best.matched.slice(0, MAX_REFERENCE_CHARACTERS),
  };
}

function illustrationPart(value, fallback, maxLength) {
  let output = Array.from(String(value ?? '')
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[. ]+$/g, ''))
    .slice(0, maxLength)
    .join('')
    .trim();
  if (!output) output = fallback;
  if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(output)) output += '_';
  return output;
}

function illustrationChineseNumber(input) {
  const number = Math.max(1, Math.floor(Number(input) || 1));
  const digits = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
  if (number < 10) return digits[number];
  if (number < 20) return `十${number % 10 === 0 ? '' : digits[number % 10]}`;
  if (number < 100) {
    return `${digits[Math.floor(number / 10)]}十${number % 10 === 0 ? '' : digits[number % 10]}`;
  }
  if (number < 1000) {
    const hundreds = Math.floor(number / 100);
    const remainder = number % 100;
    if (remainder === 0) return `${digits[hundreds]}百`;
    if (remainder < 10) return `${digits[hundreds]}百零${digits[remainder]}`;
    if (remainder < 20) return `${digits[hundreds]}百一十${remainder % 10 === 0 ? '' : digits[remainder % 10]}`;
    return `${digits[hundreds]}百${illustrationChineseNumber(remainder)}`;
  }
  return String(number);
}

/**
 * 作者确认后，插图保存到书库内的“插图”文件夹，并按卷分子文件夹。
 * 文件名使用《书名》+ 卷号 + 章号，不使用章节 ID 或哈希。
 */
function buildIllustrationTarget({ bookTitle, volume, chapter }) {
  const book = cleanText(bookTitle, 80) || '未命名作品';
  const volumeNumber = Math.max(1, Math.floor(Number(volume?.number) || 1));
  const chapterNumber = Math.max(1, Math.floor(Number(chapter?.number) || 1));
  const volumeNumberLabel = `第${illustrationChineseNumber(volumeNumber)}卷`;
  const chapterLabel = `第${String(chapterNumber).padStart(3, '0')}章`;
  const volumeFolderName = illustrationPart(
    `${volumeNumberLabel}${cleanText(volume?.title, 60) ? ` ${cleanText(volume.title, 60)}` : ''}`,
    volumeNumberLabel,
    44,
  );
  const fileName = `${illustrationPart(
    `《${book}》${volumeNumberLabel} ${chapterLabel}`,
    '章节插图',
    120,
  )}.jpg`;
  return {
    rootName: '插图',
    volumeFolderName,
    fileName,
    relativePath: `插图/${volumeFolderName}/${fileName}`,
  };
}

module.exports = {
  AGNES_ANALYSIS_MODEL,
  MAX_ANALYSIS_CHARS,
  MAX_REFERENCE_CHARACTERS,
  cleanText,
  cleanMultiline,
  normalizeCharacters,
  buildSceneAnalysisMessages,
  parseJsonObject,
  normalizeScenes,
  selectIllustrationScene,
  buildLocalScene,
  buildIllustrationTarget,
};

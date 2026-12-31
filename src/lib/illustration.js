import { PORTRAIT_STYLES } from './portrait.js';

function cleanField(value) {
  const text = String(value ?? '').trim();
  return text && text !== '未提及' ? text : '';
}

/**
 * 用章节主场景和已被 Agnes 识别出的角色，构建横版章节插图提示词。
 * 随请求附带的参考图顺序必须与这里列出的 characters 顺序一致。
 */
export function buildChapterIllustrationPrompt({
  bookTitle,
  chapterTitle,
  scene,
  characters = [],
  styleId = 'anime',
  prefix = '',
}) {
  const style = PORTRAIT_STYLES.find((item) => item.id === styleId) || PORTRAIT_STYLES[0];
  const characterLines = characters.map((character, index) => {
    const traits = [
      cleanField(character.gender),
      cleanField(character.age),
      cleanField(character.occupation),
      cleanField(character.race),
    ].filter(Boolean).join('，');
    const appearance = cleanField(character.appearance);
    return `图${index + 1}：${character.name || '未命名角色'}${traits ? `（${traits}）` : ''}${appearance ? `；外貌：${appearance}` : ''}`;
  }).join('\n');
  const parts = [
    cleanField(prefix),
    '【章节插图创作】',
    `为小说《${cleanField(bookTitle) || '未命名作品'}》的章节《${cleanField(chapterTitle) || '未命名章节'}》绘制一张横版叙事插画。`,
    `主场景：${cleanField(scene?.title) || '章节主场景'}`,
    cleanField(scene?.imagePrompt) || cleanField(scene?.summary) || '',
    characterLines
      ? `【角色参考图｜按随附图片顺序】\n${characterLines}\n必须使用这些参考图保持角色的面部、发型、年龄气质、服饰与辨认特征；不要把角色替换成随机人物，也不要照抄参考图原有的背景、姿势或构图。让角色进入上面的主场景，按场景描述行动并互动。优先描绘这些参考角色；不要自行加入未在场景中出现的其他主要人物。`
      : '',
    `【画风】\n${style.prompt}`,
    '【画面要求】\n横版 3:2 单幅插画，叙事性构图，人物与环境互动，空间层次清楚，成年角色，衣着完整得体，画面内不要出现文字、对白、字幕、字母、logo、水印、边框或界面。',
  ].filter(Boolean);
  return Array.from(parts.join('\n\n')).slice(0, 6000).join('');
}

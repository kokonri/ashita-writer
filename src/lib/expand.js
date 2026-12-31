export const EXPAND_TARGET_MIN = 100;
export const EXPAND_TARGET_MAX = 6000;
export const EXPAND_TARGET_DEFAULT = 500;

export const EXPANSION_TENDENCIES = [
  {
    id: 'balanced',
    label: '均衡扩写',
    prompt: '在不改变原有情节、人物性格与叙事视角的前提下补足动作、神态、环境与感官细节，让场景更有画面感与情感张力。保留原文关键信息，不要引入与原文矛盾的新设定。',
  },
  {
    id: 'sensory',
    label: '环境与感官',
    prompt: '重点扩写环境、光线、声音、气味与触感，让读者身临其境；保留原文对话含义、事件顺序和人物立场。',
  },
  {
    id: 'emotion',
    label: '心理与神态',
    prompt: '重点扩写人物心理、微表情、停顿与动作细节，让情绪变化自然可见；不要直接替人物下结论，不改变原有情节走向。',
  },
  {
    id: 'dialogue',
    label: '对话张力',
    prompt: '重点丰富对话之间的动作、神态与潜台词，让对话交锋更有张力；不改变原有说话人和对话本意。',
  },
  {
    id: 'action',
    label: '动作节奏',
    prompt: '重点扩写动作过程、空间关系与节奏，让场景更清晰、更有临场感；保持原文事件结果和人物能力边界。',
  },
];

export const DEFAULT_EXPANSION_PROMPT = EXPANSION_TENDENCIES[0].prompt;

export function normalizeExpansionTarget(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return EXPAND_TARGET_DEFAULT;
  return Math.min(EXPAND_TARGET_MAX, Math.max(EXPAND_TARGET_MIN, Math.round(number)));
}

/**
 * 清理模型有时附带的代码围栏或说明性前缀，只留下可进入裁剪的正文。
 */
export function cleanExpansionDraft(raw) {
  let text = String(raw ?? '').trim();
  const fenced = text.match(/^```(?:markdown|text|md)?\s*\n([\s\S]*?)\n```\s*$/i);
  if (fenced) text = fenced[1].trim();
  text = text.replace(/^(?:扩写后的正文|扩写结果|扩写正文|扩写稿)\s*[:：]\s*/i, '');
  return text.trim();
}

/**
 * 裁剪选区。mode = 'delete' 删除选中文字；'keep' 只保留选中文字。
 * 选区为空或越界时抛出可直接展示给作者的中文错误。
 */
export function applySelectionEdit(text, start, end, mode) {
  const source = String(text ?? '');
  const from = Number(start);
  const to = Number(end);
  if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to > source.length || from >= to) {
    throw new Error('请先在完成稿中选中一段要裁剪的文字。');
  }
  if (mode === 'delete') return `${source.slice(0, from)}${source.slice(to)}`;
  if (mode === 'keep') return source.slice(from, to);
  throw new Error('未知的裁剪方式。');
}

export function targetStatus(currentWords, targetWords) {
  const current = Math.max(0, Number(currentWords) || 0);
  const target = normalizeExpansionTarget(targetWords);
  const tolerance = Math.max(25, Math.round(target * 0.08));
  if (Math.abs(current - target) <= tolerance) return `已接近目标（${target} 字）`;
  if (current < target) return `距目标还差 ${target - current} 字`;
  return `超出目标 ${current - target} 字`;
}

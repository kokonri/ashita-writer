export const PORTRAIT_STYLES = [
  {
    id: 'anime',
    label: '日系动漫插画（成熟二次元）',
    hint: '平面赛璐璐、清晰墨线、块面平涂、成熟成年角色比例；绘制目标是二次元插画，不走写实厚涂。',
    defaultPrefix: '日系动漫、清新、赛璐璐风格、动态模糊',
    prompt: 'Masterpiece 2D Japanese anime illustration for a mature seinen-style key visual, bold crisp black ink outlines, flat cel-shaded color blocks, stylized expressive adult anime eyes, simplified anime nose and mouth, mature character proportions, refined graphic composition, no photorealistic rendering, no 3D CGI, no soft photographic lighting.',
    compactPrompt: 'Masterpiece Japanese anime illustration, 2D cel-shaded anime key visual, crisp black ink outlines, flat color blocks, stylized expressive anime eyes, simplified nose and mouth, mature adult character, sophisticated seinen anime art style.',
  },
  {
    id: 'semi',
    label: '日系半厚涂',
    hint: '半写实厚涂，保留五官体积与细腻光影，更接近轻小说封面。',
    defaultPrefix: '日系半厚涂、清新、细腻笔触、动态模糊',
    prompt: 'Japanese semi-realistic anime key visual, painterly rendering, detailed facial features, delicate light and shadow, elegant character design, cinematic atmosphere.',
    compactPrompt: 'Japanese semi-realistic anime key visual, painterly character portrait.',
  },
  {
    id: 'ink',
    label: '国风水墨',
    hint: '水墨笔触、留白与淡彩，偏古风插画。',
    defaultPrefix: '国风水墨、清新、留白、动态模糊',
    prompt: 'Chinese ink-wash inspired anime character illustration, elegant brush strokes, restrained mineral colors, rice-paper texture, poetic atmosphere, refined traditional costume details.',
    compactPrompt: 'Chinese ink-wash anime character illustration, elegant brushwork, restrained mineral colors.',
  },
  {
    id: 'cinematic',
    label: '写实电影感',
    hint: '电影级光影与真实材质，偏写实人物概念图。',
    defaultPrefix: '写实电影感、电影级光影、真实材质、动态模糊',
    prompt: 'Cinematic semi-realistic East Asian fantasy character concept art, detailed fabric and material rendering, natural anatomy, dramatic filmic lighting, production design quality.',
    compactPrompt: 'Cinematic semi-realistic character concept art, natural anatomy, filmic lighting, detailed fabrics.',
  },
];

export const DEFAULT_PORTRAIT_STYLE = 'anime';

export const DEFAULT_PORTRAIT_PREFIXES = Object.fromEntries(
  PORTRAIT_STYLES.map((item) => [item.id, item.defaultPrefix]),
);

function cleanField(value) {
  const text = String(value ?? '').trim();
  return text && text !== '未提及' ? text : '';
}

/**
 * 把角色档案转成绘画提示词。只使用作者已保存的档案内容和可选的补充要求。
 */
export function buildPortraitPrompt(character, options = {}) {
  const style = PORTRAIT_STYLES.find((item) => item.id === options.style) || PORTRAIT_STYLES[0];
  const extra = String(options.extra ?? '').trim();
  const prefix = options.prefix === undefined ? style.defaultPrefix : String(options.prefix ?? '').trim();
  const profile = [
    ['年龄', character?.age],
    ['性别', character?.gender],
    ['职业', character?.occupation],
    ['外貌', character?.appearance],
    ['种族', character?.race],
    ['角色名', character?.name],
    ['经历线索', character?.experience],
  ]
    .map(([label, value]) => [label, cleanField(value)])
    .filter(([, value]) => value)
    .map(([label, value]) => `${label}：${value}`)
    .join('\n');
  const parts = [
    prefix,
    profile
      ? `【人物卡设定｜必须严格按照以下人物设定绘制同一个角色，不能替换成随机人物】\n${profile}\n以上年龄、性别、职业与外貌是硬性依据；外貌中提到的发型、发色、服饰、疤痕、配饰与体态等可见特征必须出现在画面里。`
      : '',
    style.prompt,
    'A single adult character design portrait for a fantasy novel setting bible, vertical composition, head to mid-thigh or three-quarter body, clear readable face, refined costume design.',
    'Stay faithful to the character card at the start of this prompt. Tasteful, fully clothed, non-sexualized. No other people, no text, no letters, no logo, no watermark, no border, no UI, no extra limbs.',
    extra ? `【作者补充要求】${extra}` : '',
    'Clean atmospheric dark background that keeps the character as the clear visual focus.',
  ].filter(Boolean);
  return Array.from(parts.join('\n\n')).slice(0, 5000).join('');
}

/**
 * Pollinations 免密钥接口当前固定使用 sana。它跟随中文长提示词的能力很弱，
 * 因此这里只使用由人物卡翻译而来的简短英文视觉摘要，避免混入大量中文与
 * 相互竞争的通用说明。人物卡的四个核心字段保留明确标签，便于测试与排查。
 */
export function buildPollinationsPortraitPrompt(character, options = {}, brief = {}) {
  const style = PORTRAIT_STYLES.find((item) => item.id === options.style) || PORTRAIT_STYLES[0];
  const extra = String(options.extra ?? '').trim();
  const sentence = (value) => `${String(value).replace(/[.\s]+$/u, '')}.`;
  const fields = [
    ['Age', brief.age],
    ['Gender', brief.gender],
    ['Occupation', brief.occupation],
    ['Appearance', brief.appearance],
    ['Race', brief.race],
  ]
    .map(([label, value]) => [label, cleanField(value)])
    .filter(([, value]) => value)
    .map(([label, value]) => `${label}: ${sentence(value)}`)
    .join(' ');
  if (!fields) return '';
  const styleKeywords = cleanField(brief.styleKeywords);
  const translatedExtra = cleanField(brief.extra) || extra;
  const parts = [
    style.compactPrompt,
    styleKeywords ? `Style keywords: ${sentence(styleKeywords)}` : '',
    fields,
    'Outfit: modest, conservative, fully closed, high neckline; wear only the items described in Appearance.',
    translatedExtra ? `Author's additional direction: ${sentence(translatedExtra)}` : '',
    'Flat 2D anime drawing, not a photograph, not 3D. Vertical anime illustration, modest and fully clothed, dark background, no text.',
  ].filter(Boolean);
  return Array.from(parts.join(' ')).slice(0, 1400).join('');
}

export function portraitProviderLabel(portrait) {
  if (portrait?.provider === 'agnes') {
    return portrait?.model ? `Agnes AI · ${portrait.model}` : 'Agnes AI 免费绘画';
  }
  if (portrait?.provider === 'pollinations') return 'Pollinations 公共图像接口';
  if (portrait?.provider === 'openai') return portrait?.model || 'OpenAI 兼容图像接口';
  return 'AI 绘制';
}

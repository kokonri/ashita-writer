import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_PORTRAIT_PREFIXES,
  PORTRAIT_STYLES,
  buildPollinationsPortraitPrompt,
  buildPortraitPrompt,
  portraitProviderLabel,
} from '../src/lib/portrait.js';
import { DEFAULT_SETTINGS } from '../src/lib/settings.js';

const character = {
  name: '沈砚舟',
  age: '24岁',
  gender: '男',
  race: '人类',
  occupation: '守夜人',
  appearance: '玄色长衫，左眉尾有一道旧疤',
  experience: '接过父亲的渡灯，守在长夜渡口。',
};

test('人设图提示词包含角色档案中的有效字段', () => {
  const prompt = buildPortraitPrompt(character);
  assert.equal(prompt.startsWith('日系动漫、清新、赛璐璐风格、动态模糊'), true, '默认前置提示词应位于最前面');
  for (const keyword of ['沈砚舟', '24岁', '男', '人类', '守夜人', '玄色长衫', '旧疤', '接过父亲的渡灯']) {
    assert.ok(prompt.includes(keyword), `提示词缺少：${keyword}`);
  }
});

test('人物卡的年龄、性别、职业、外貌紧跟前置词，逐项写入提示词', () => {
  const prompt = buildPortraitPrompt(character);
  for (const line of [
    '年龄：24岁',
    '性别：男',
    '职业：守夜人',
    '外貌：玄色长衫，左眉尾有一道旧疤',
    '种族：人类',
    '角色名：沈砚舟',
    '经历线索：接过父亲的渡灯，守在长夜渡口。',
  ]) {
    assert.ok(prompt.includes(line), `提示词缺少逐项标签：${line}`);
  }
  const briefStart = prompt.indexOf('【人物卡设定');
  const styleStart = prompt.indexOf('Masterpiece 2D Japanese anime illustration for a mature seinen-style key visual');
  assert.ok(briefStart > 0 && briefStart < styleStart, '人物卡字段必须排在风格与构图说明之前');
  const order = ['年龄：', '性别：', '职业：', '外貌：'].map((label) => prompt.indexOf(label));
  assert.deepEqual([...order].sort((a, b) => a - b), order, '四个核心字段应按年龄、性别、职业、外貌的顺序出现');
});

test('各画风有默认前置提示词，日系动漫默认包含用户指定的四个关键词', () => {
  assert.equal(DEFAULT_PORTRAIT_PREFIXES.anime, '日系动漫、清新、赛璐璐风格、动态模糊');
  assert.equal(DEFAULT_PORTRAIT_PREFIXES.semi, '日系半厚涂、清新、细腻笔触、动态模糊');
  assert.equal(DEFAULT_PORTRAIT_PREFIXES.ink, '国风水墨、清新、留白、动态模糊');
  assert.equal(DEFAULT_PORTRAIT_PREFIXES.cinematic, '写实电影感、电影级光影、真实材质、动态模糊');
  assert.equal(PORTRAIT_STYLES.length, 4);
  assert.deepEqual(DEFAULT_SETTINGS.image.prefixPrompts, DEFAULT_PORTRAIT_PREFIXES, '设置默认值应与绘画预设保持一致');
});

test('日系动漫画风改为成熟二次元平面插画，而不是写实厚涂', () => {
  const anime = PORTRAIT_STYLES.find((item) => item.id === 'anime');
  assert.match(anime.label, /成熟二次元/);
  for (const keyword of [
    '2D Japanese anime illustration',
    'flat cel-shaded color blocks',
    'bold crisp black ink outlines',
    'stylized expressive adult anime eyes',
    'mature character proportions',
    'no photorealistic rendering, no 3D CGI, no soft photographic lighting',
  ]) {
    assert.ok(anime.prompt.includes(keyword), `日系动漫画风缺少二次元约束：${keyword}`);
  }
  for (const keyword of ['2D cel-shaded anime key visual', 'flat color blocks', 'mature adult character', 'sophisticated seinen anime art style']) {
    assert.ok(anime.compactPrompt.includes(keyword), `免费接口的动漫风格提示缺少：${keyword}`);
  }
});

test('本次绘制可覆盖前置提示词，也可留空', () => {
  const custom = buildPortraitPrompt(character, { style: 'semi', prefix: '日系半厚涂、胶片质感、动态模糊' });
  assert.equal(custom.startsWith('日系半厚涂、胶片质感、动态模糊'), true);
  assert.ok(custom.includes('日系半厚涂、胶片质感、动态模糊'));
  const none = buildPortraitPrompt(character, { style: 'anime', prefix: '' });
  assert.equal(none.startsWith('日系动漫、清新、赛璐璐风格、动态模糊'), false, '空白前置提示词不应回落到默认值');
  assert.ok(none.startsWith('【人物卡设定'));
});

test('未提及字段不进入提示词，补充要求会附上', () => {
  const prompt = buildPortraitPrompt(
    { name: '林晚棠', age: '未提及', gender: '女', appearance: '木簪', occupation: '医师' },
    { style: 'ink', extra: '三分之二侧身站姿，深蓝背景' },
  );
  assert.equal(prompt.includes('年龄：未提及'), false);
  assert.ok(prompt.includes('女'));
  assert.ok(prompt.includes('三分之二侧身站姿，深蓝背景'));
  assert.ok(prompt.includes(PORTRAIT_STYLES.find((item) => item.id === 'ink').prompt));
  assert.equal(prompt.includes('不存在的角色'), false);
});

test('画风可以切换，未知画风回退日系动漫', () => {
  const semi = buildPortraitPrompt(character, { style: 'semi' });
  assert.ok(semi.includes(PORTRAIT_STYLES.find((item) => item.id === 'semi').prompt));
  const fallback = buildPortraitPrompt(character, { style: 'unknown' });
  assert.ok(fallback.includes(PORTRAIT_STYLES[0].prompt));
});

test('提示词最多 5000 字符，不会因超长档案无限增长', () => {
  const prompt = buildPortraitPrompt({ ...character, appearance: '很长的描述'.repeat(2000) });
  assert.ok(Array.from(prompt).length <= 5000);
});

test('免费公共绘画使用简短英文人物摘要，并逐项保留年龄、性别、职业、外貌', () => {
  const brief = {
    age: '24',
    gender: 'man',
    occupation: 'night watchman',
    appearance: 'lean build, short black hair, faded dark charcoal traditional Chinese long robe, old scar on left eyebrow',
    race: 'human',
    styleKeywords: 'Japanese anime, cel-shaded style',
    extra: 'calm expression, misty pier at night',
  };
  const prompt = buildPollinationsPortraitPrompt(character, {
    style: 'anime',
    prefix: '日系动漫、清新、赛璐璐风格、动态模糊',
    extra: '神情沉静，雾中的渡口',
  }, brief);
  for (const keyword of [
    'Masterpiece Japanese anime illustration, 2D cel-shaded anime key visual, crisp black ink outlines, flat color blocks, stylized expressive anime eyes, simplified nose and mouth, mature adult character, sophisticated seinen anime art style.',
    'Style keywords: Japanese anime, cel-shaded style',
    'Age: 24',
    'Gender: man',
    'Occupation: night watchman',
    'Appearance: lean build, short black hair, faded dark charcoal traditional Chinese long robe, old scar on left eyebrow',
    'Race: human',
    "Author's additional direction: calm expression, misty pier at night",
  ]) {
    assert.ok(prompt.includes(keyword), `免费绘画提示词缺少：${keyword}`);
  }
  assert.equal(prompt.includes('日系动漫、清新'), false, '免费接口使用英文摘要，不再混入中文长提示词');
  assert.equal(prompt.includes('年龄：'), false);
  assert.ok(prompt.includes('Outfit: modest, conservative, fully closed, high neckline; wear only the items described in Appearance.'));
  assert.ok(prompt.includes('Flat 2D anime drawing, not a photograph, not 3D.'));
  assert.ok(prompt.includes('Vertical anime illustration, modest and fully clothed, dark background, no text.'));
  assert.ok(Array.from(prompt).length < 850, '给免费 sana 模型的提示词应保持简短');
  assert.equal(/[\r\n]/.test(prompt), false, '免费接口的 GET 路径提示词必须保持单行，避免编码后的换行导致 404');
  assert.equal(prompt.includes('代替职业'), false);
});

test('免费绘画提示词按画风切换，空前置词不编造风格关键词', () => {
  const brief = {
    age: '二十二岁',
    gender: 'woman',
    occupation: 'physician',
    appearance: 'long hair tied with a wooden hairpin, gentle eyes',
  };
  const ink = buildPollinationsPortraitPrompt(character, { style: 'ink', prefix: '' }, brief);
  assert.ok(ink.includes(PORTRAIT_STYLES.find((item) => item.id === 'ink').compactPrompt));
  assert.equal(ink.includes('Style keywords:'), false);
  const cinematic = buildPollinationsPortraitPrompt(character, { style: 'cinematic' }, brief);
  assert.ok(cinematic.includes(PORTRAIT_STYLES.find((item) => item.id === 'cinematic').compactPrompt));
});

test('没有可用的英文人物摘要时不生成空泛的免费绘画提示词', () => {
  assert.equal(buildPollinationsPortraitPrompt(character, {}, {}), '');
  assert.equal(buildPollinationsPortraitPrompt(character, {}, { age: '未提及', appearance: '  ' }), '');
});

test('绘画来源标签便于在档案与预览中显示', () => {
  assert.equal(portraitProviderLabel({ provider: 'agnes', model: 'agnes-image-2.5-flash' }), 'Agnes AI · agnes-image-2.5-flash');
  assert.equal(portraitProviderLabel({ provider: 'agnes' }), 'Agnes AI 免费绘画');
  assert.equal(portraitProviderLabel({ provider: 'pollinations' }), 'Pollinations 公共图像接口');
  assert.equal(portraitProviderLabel({ provider: 'openai', model: 'gpt-image-1' }), 'gpt-image-1');
  assert.equal(portraitProviderLabel(null), 'AI 绘制');
});

test('默认免费绘画来源为 Agnes AI，专业 API 配有自己的 Base URL 与模型', () => {
  assert.equal(DEFAULT_SETTINGS.image.provider, 'agnes');
  assert.equal(DEFAULT_SETTINGS.image.agnesModel, 'agnes-image-2.5-flash');
  assert.equal(DEFAULT_SETTINGS.image.agnesSize, '2K');
  assert.equal(DEFAULT_SETTINGS.image.agnesRatio, '3:4');
  assert.equal(DEFAULT_SETTINGS.image.baseUrl, 'https://api.openai.com/v1');
  assert.equal(DEFAULT_SETTINGS.image.model, 'gpt-image-1');
});

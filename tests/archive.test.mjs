import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import {
  archiveRecordCount,
  createEmptyRecord,
  emptyArchiveData,
  mergeCharactersWithLocks,
  normalizeAIArchive,
  packChaptersForAI,
  parseAIJson,
  validateGroundedAnswer,
} from '../src/lib/archive.js';
import { extractLocal, splitSentences } from '../src/lib/localExtract.js';

const require = createRequire(import.meta.url);
const { SAMPLE_BOOK } = require('../electron/sample.cjs');

let chapterNumber = 0;
const SAMPLE_CHAPTERS = SAMPLE_BOOK.volumes.flatMap((volume) =>
  volume.chapters.map((chapter) => ({
    label: `第${++chapterNumber}章 ${chapter.title}`,
    content: chapter.content,
  })),
);

test('示例文本可以被切分为句子', () => {
  const sentences = splitSentences(SAMPLE_CHAPTERS[0].content);
  assert.ok(sentences.length > 10);
  assert.ok(sentences.every((sentence) => sentence.length > 0));
  assert.equal(sentences.some((sentence) => sentence.includes('***')), false);
});

test('本地快读可以归纳示例书的剧情', () => {
  const plot = extractLocal('plot', SAMPLE_CHAPTERS);
  assert.match(plot.overview, /关键情节/);
  assert.equal(plot.beats.length, 3);
  assert.ok(plot.beats[0].summary.includes('渡口') || plot.beats[0].summary.includes('老师'));
  assert.ok(Array.isArray(plot.threads));
  assert.ok(plot.threads.length > 0);
});

test('本地快读提取示例书的角色七字段', () => {
  const { characters } = extractLocal('characters', SAMPLE_CHAPTERS);
  assert.deepEqual(characters.map((item) => item.name).sort(), ['林晚棠', '沈砚舟'].sort());
  const shen = characters.find((item) => item.name === '沈砚舟');
  assert.equal(shen.age, '二十四岁');
  assert.equal(shen.gender, '男');
  assert.equal(shen.race, '人类');
  assert.equal(shen.occupation, '守夜人');
  assert.match(shen.appearance, /玄色长衫/);
  assert.match(shen.experience, /接过父亲留下的渡灯/);
  const lin = characters.find((item) => item.name === '林晚棠');
  assert.equal(lin.age, '二十二岁');
  assert.equal(lin.gender, '女');
  assert.equal(lin.occupation, '医师');
  assert.match(lin.appearance, /木簪/);
  assert.match(lin.experience, /查清老师失踪/);
});

test('本地快读提取示例书的世界观要素', () => {
  const world = extractLocal('world', SAMPLE_CHAPTERS);
  assert.equal(world.worldName, '长夜世界');
  assert.deepEqual(world.continents, ['苍澜大陆', '霜脊大陆']);
  assert.deepEqual(world.countries, ['雾港城邦', '辉月帝国']);
  assert.ok(world.geography.includes('星落海'));
  assert.ok(world.geography.includes('白潮河'));
  assert.ok(world.geography.includes('沉雾森林'));
  assert.ok(world.geography.includes('寂静山脉'));
  assert.match(world.summary, /故事发生在「长夜世界」/);
});

test('本地快读提取示例书的怪物与法术完整字段', () => {
  const { monsters } = extractLocal('monsters', SAMPLE_CHAPTERS);
  assert.equal(monsters.length, 1);
  assert.equal(monsters[0].name, '雾魇');
  assert.equal(monsters[0].race, '妖兽');
  assert.match(monsters[0].summary, /以迷失者的恐惧为食/);

  const { spells } = extractLocal('spells', SAMPLE_CHAPTERS);
  assert.deepEqual(spells.map((spell) => spell.name).sort(), ['引魂阵', '照夜诀'].sort());
  const zhaoye = spells.find((spell) => spell.name === '照夜诀');
  assert.match(zhaoye.requirements, /自身鲜血点亮渡灯/);
  assert.match(zhaoye.effect, /雾魇退散/);
  assert.match(zhaoye.cost, /大量心血/);
  const yinhun = spells.find((spell) => spell.name === '引魂阵');
  assert.match(yinhun.requirements, /三盏渡灯为阵眼/);
  assert.match(yinhun.effect, /召回散落在雾中的魂魄/);
  assert.match(yinhun.cost, /十年寿命/);
});

test('空文本与短文本不会让本地快读崩溃或凭空造设定', () => {
  const emptyChapters = [{ label: '第1章 空白', content: '' }];
  assert.deepEqual(extractLocal('plot', emptyChapters).beats, []);
  assert.deepEqual(extractLocal('characters', emptyChapters).characters, []);
  assert.deepEqual(extractLocal('monsters', emptyChapters).monsters, []);
  assert.deepEqual(extractLocal('spells', emptyChapters).spells, []);
  const world = extractLocal('world', emptyChapters);
  assert.equal(world.worldName, '未提及');
  assert.equal(world.continents.length, 0);
  assert.match(world.summary, /尚未形成明确的世界观描述/);
  const short = extractLocal('characters', [{ label: '第1章', content: '夜色很深。' }]);
  assert.deepEqual(short.characters, []);
});

test('AI JSON 解析支持代码块与尾随逗号', () => {
  assert.deepEqual(parseAIJson('```json\n{"a":1,}\n```'), { a: 1 });
  assert.throws(() => parseAIJson('这里没有 JSON'), /不是有效 JSON/);
});

test('AI 归纳结果会校验并补齐缺失字段', () => {
  const characters = normalizeAIArchive('characters', {
    characters: [{ name: '顾川', age: '27岁', occupation: '侦探', appearance: '风衣' }],
  });
  assert.equal(characters.characters[0].name, '顾川');
  assert.equal(characters.characters[0].gender, '未提及');
  assert.equal(characters.characters[0].experience, '未提及');

  const world = normalizeAIArchive('world', {
    worldName: '临渊世界',
    continents: '北陆、南洲',
    countries: ['大曜帝国'],
    geography: [],
    summary: '一片被长夜笼罩的大陆。',
  });
  assert.deepEqual(world.continents, ['北陆', '南洲']);
  assert.equal(archiveRecordCount('world', world), 1);

  const spells = normalizeAIArchive('spells', {
    spells: [{ name: '照夜诀', requirement: '鲜血点灯', effect: '照亮渡口', cost: '心血' }],
  });
  assert.equal(spells.spells[0].requirements, '鲜血点灯');

  const plot = normalizeAIArchive('plot', {
    overview: '一个关于守灯人的故事。',
    beats: [{ chapter: '第1章', summary: '渡灯熄灭。' }],
    threads: ['父亲的下落'],
  });
  assert.equal(plot.beats.length, 1);
  assert.throws(() => normalizeAIArchive('characters', null), /没有返回可用/);
});

test('档案空结构与手动添加模板', () => {
  assert.deepEqual(emptyArchiveData('characters'), { characters: [] });
  assert.equal(createEmptyRecord('monsters').name, '新怪物');
  assert.equal(createEmptyRecord('spells').cost, '未提及');
  assert.equal(archiveRecordCount('monsters', { monsters: [{ name: '雾魇' }] }), 1);
  assert.throws(() => createEmptyRecord('plot'), /不支持/);
});

test('锁定角色在重扫时不会被删除，且只更新职业和经历', () => {
  const existing = [
    {
      name: '沈砚舟',
      age: '24岁',
      gender: '男',
      race: '人类',
      occupation: '守夜人',
      appearance: '玄色长衫，眉尾旧疤',
      experience: '接过父亲的渡灯。',
      locked: true,
    },
    { name: '林晚棠', age: '22岁', gender: '女', race: '人类', occupation: '医师', appearance: '木簪', experience: '寻找老师。', locked: false },
  ];
  const incoming = [
    {
      name: '沈砚舟',
      age: '99岁',
      gender: '女',
      race: '神族',
      occupation: '灯塔看守人',
      appearance: '银发白衣',
      experience: '新的经历：在雾港重新点亮渡灯。',
    },
    { name: '顾川', age: '27岁', gender: '男', race: '人类', occupation: '侦探', appearance: '黑色风衣', experience: '追查失踪案。' },
  ];
  const merged = mergeCharactersWithLocks(existing, incoming);
  assert.deepEqual(merged.map((item) => item.name), ['沈砚舟', '顾川']);
  const shen = merged[0];
  assert.equal(shen.locked, true);
  assert.equal(shen.age, '24岁');
  assert.equal(shen.gender, '男');
  assert.equal(shen.race, '人类');
  assert.equal(shen.appearance, '玄色长衫，眉尾旧疤');
  assert.equal(shen.occupation, '灯塔看守人');
  assert.match(shen.experience, /重新点亮渡灯/);
  assert.equal(merged[1].locked, false);
  assert.equal(merged.some((item) => item.name === '林晚棠'), false, '未锁定角色应被新结果替换');
});

test('锁定角色即使未出现在新结果中也保留，并忽略“未提及”对已有字段的覆盖', () => {
  const existing = [
    { name: '沈砚舟', age: '24岁', gender: '男', race: '人类', occupation: '守夜人', appearance: '旧疤', experience: '守住渡口。', locked: true },
    { name: 'Elias', age: '30岁', gender: '男', race: '人类', occupation: '船长', appearance: '深色外套', experience: '远航。', locked: true },
  ];
  const merged = mergeCharactersWithLocks(existing, [
    { name: '新角色', age: '18岁', gender: '女', race: '人类', occupation: '学生', appearance: '校服', experience: '转学。', locked: false },
    { name: ' elias ', age: '50岁', gender: '未知', race: '精灵', occupation: '未提及', appearance: '银发', experience: '找到了新航线。' },
  ]);
  assert.deepEqual(merged.map((item) => item.name), ['沈砚舟', 'Elias', '新角色']);
  assert.equal(merged[0].occupation, '守夜人');
  assert.equal(merged[0].experience, '守住渡口。');
  const elias = merged[1];
  assert.equal(elias.age, '30岁');
  assert.equal(elias.race, '人类');
  assert.equal(elias.appearance, '深色外套');
  assert.equal(elias.occupation, '船长', '新结果未提及职业时不应抹掉已有内容');
  assert.equal(elias.experience, '找到了新航线。');
  assert.equal(merged[2].locked, false);
});

test('没有锁定角色时保持原来的全量替换语义', () => {
  const incoming = [{ name: '顾川', occupation: '侦探' }];
  const merged = mergeCharactersWithLocks([{ name: '沈砚舟', occupation: '守夜人' }], incoming);
  assert.deepEqual(merged, [{ name: '顾川', occupation: '侦探', locked: false }]);
});

test('重扫不会抹掉同名角色已有的人设图与编号', () => {
  const portrait = {
    fileName: 'portrait-test-character.jpg',
    provider: 'openai',
    model: 'mock',
    createdAt: '2026-12-31T00:00:00.000Z',
  };
  const existing = [
    { name: '林晚棠', occupation: '医师', id: 'portrait-test-character', portrait, locked: false },
    { name: '沈砚舟', occupation: '守夜人', id: 'portrait-test-other', portrait: { ...portrait, fileName: 'portrait-test-other.jpg' }, locked: true },
  ];
  const incoming = [
    { name: '林晚棠', occupation: '药师', appearance: '换了描述' },
    { name: '顾川', occupation: '侦探' },
  ];
  const merged = mergeCharactersWithLocks(existing, incoming);
  assert.equal(merged[0].name, '沈砚舟');
  assert.equal(merged[0].id, 'portrait-test-other');
  assert.equal(merged[0].portrait.fileName, 'portrait-test-other.jpg');
  const lin = merged.find((item) => item.name === '林晚棠');
  assert.equal(lin.id, 'portrait-test-character');
  assert.equal(lin.portrait.fileName, 'portrait-test-character.jpg');
  assert.equal(lin.occupation, '药师', '未锁定角色仍按新结果更新字段');
});

test('长文打包会按顺序截断并明确标记', () => {
  const chapters = [
    { label: '第1章 甲', content: '甲'.repeat(600) },
    { label: '第2章 乙', content: '乙'.repeat(600) },
    { label: '第3章 丙', content: '丙'.repeat(600) },
  ];
  const packed = packChaptersForAI(chapters, 1100);
  assert.equal(packed.truncated, true);
  assert.ok(packed.chapters.length >= 1);
  assert.ok(packed.chapters[0].content.startsWith('甲'));
  assert.equal(packed.originalCount, 3);
  assert.ok(packed.chapters.reduce((sum, item) => sum + item.content.length, 0) <= 1100);
});

test('AI 回答引用校验能识别有效、缺失和越界引用', () => {
  assert.equal(validateGroundedAnswer('唐代实行宵禁[1]。', 2).valid, true);
  assert.equal(validateGroundedAnswer('唐代实行宵禁，史料有载。', 2).valid, false);
  assert.equal(validateGroundedAnswer('唐代实行宵禁[3]。', 2).valid, false);
  assert.deepEqual(validateGroundedAnswer('见[2]与[1]，另见[2]。', 2).citations, [2, 1]);
});

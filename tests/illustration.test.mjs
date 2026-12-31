import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { buildChapterIllustrationPrompt } from '../src/lib/illustration.js';
import { PORTRAIT_STYLES } from '../src/lib/portrait.js';

const require = createRequire(import.meta.url);
const {
  MAX_ANALYSIS_CHARS,
  normalizeCharacters,
  buildSceneAnalysisMessages,
  parseJsonObject,
  normalizeScenes,
  selectIllustrationScene,
  buildLocalScene,
  buildIllustrationTarget,
} = require('../electron/illustration.cjs');

const characters = normalizeCharacters([
  {
    id: 'shen-id',
    name: '沈砚舟',
    age: '二十四岁',
    gender: '男',
    race: '人类',
    occupation: '守夜人',
    appearance: '身形清瘦，常穿玄色长衫，左眉尾有旧疤。',
    portrait: { fileName: 'portrait-shen-12345678.jpg' },
  },
  {
    id: 'lin-id',
    name: '林晚棠',
    age: '二十二岁',
    gender: '女',
    occupation: '医师',
    appearance: '长发常以木簪松松挽起，眉眼温润。',
    portrait: { fileName: 'portrait-lin-12345678.jpg' },
  },
  {
    id: 'zhou-id',
    name: '周药师',
    age: '未提及',
    gender: '男',
    occupation: '药师',
    appearance: '被绑在石柱上，嘴唇干裂。',
  },
]);

test('章节场景分析消息带完整章节和角色名单，并截断超长正文', () => {
  const longContent = `雾气漫过渡口，沈砚舟举起渡灯。${'灯影'.repeat(MAX_ANALYSIS_CHARS)}`;
  const messages = buildSceneAnalysisMessages({ chapterTitle: '雾里的渡灯', content: longContent, characters });
  assert.equal(messages.length, 2);
  assert.equal(messages[0].role, 'system');
  assert.match(messages[0].content, /primary/);
  assert.match(messages[0].content, /imagePrompt/);
  const user = JSON.parse(messages[1].content);
  assert.equal(user.chapterTitle, '雾里的渡灯');
  assert.deepEqual(user.allowedCharacters.map((item) => item.name), ['沈砚舟', '林晚棠', '周药师']);
  assert.equal(user.allowedCharacters[0].hasPortrait, true);
  assert.equal(user.allowedCharacters[2].hasPortrait, false);
  assert.equal(user.chapterText.length, MAX_ANALYSIS_CHARS);
  assert.ok(user.chapterText.startsWith('雾气漫过渡口'));
});

test('Agnes 场景结果解析容忍代码围栏，并保留场景与角色信息', () => {
  const raw = JSON.stringify({
    scenes: [{
      title: '雾夜渡口',
      summary: '沈砚舟举灯，林晚棠提药箱靠近。',
      characters: ['沈砚舟', '林晚棠'],
      imagePrompt: '雾夜木栈桥，渡灯发出暖光，两人隔着药箱相对。',
    }],
    primary: 0,
  });
  const parsed = parseJsonObject(`\`\`\`json\n${raw}\n\`\`\``);
  const scenes = normalizeScenes(parsed);
  assert.equal(scenes.length, 1);
  assert.equal(scenes[0].title, '雾夜渡口');
  assert.deepEqual(scenes[0].characters, ['沈砚舟', '林晚棠']);
  assert.match(scenes[0].imagePrompt, /木栈桥/);
});

test('场景选择优先使用拥有人设图的出场角色，而不是盲信 primary', () => {
  const plan = {
    scenes: [
      {
        title: '两人主场景',
        summary: '沈砚舟举灯，林晚棠靠近。',
        characters: ['沈砚舟', '林晚棠'],
        imagePrompt: '雾夜渡口，两人站在渡灯旁。',
      },
      {
        title: '沈砚舟特写',
        summary: '沈砚舟独自看灯。',
        characters: ['沈砚舟'],
        imagePrompt: '沈砚舟举着渡灯。',
      },
    ],
    primary: 1,
  };
  const selected = selectIllustrationScene(plan, characters, '沈砚舟举起渡灯，林晚棠提着药箱走近。');
  assert.equal(selected.scene.title, '两人主场景');
  assert.deepEqual(selected.referenceCharacters.map((item) => item.name), ['沈砚舟', '林晚棠']);
  assert.equal(selected.referenceCharacters.every((item) => item.portraitFileName), true);
});

test('场景里没有可参考的人设图时不强行挑选随机人物', () => {
  const plan = {
    scenes: [{ title: '无人场景', summary: '长夜渡口只剩渡灯。', characters: [], imagePrompt: '雾中的空木桥。' }],
    primary: 0,
  };
  assert.equal(selectIllustrationScene(plan, characters, '长夜渡口只有渡灯。'), null);
  assert.equal(selectIllustrationScene({ scenes: [] }, characters, '无'), null);
});

test('Agnes 场景分析失败时可从本地段落定位带人设图的主场景', () => {
  const content = [
    '夜色深了，渡口空无一人。',
    '海雾漫过木栈道，沈砚舟举起渡灯，林晚棠提着药箱靠近，灯火映出两人沉静的侧脸。',
    '不远处传来潮声。',
  ].join('\n');
  const local = buildLocalScene(content, characters);
  assert.equal(local.title, '章节主场景');
  assert.deepEqual(local.referenceCharacters.map((item) => item.name), ['沈砚舟', '林晚棠']);
  assert.match(local.imagePrompt, /渡灯/);
  assert.equal(buildLocalScene('只有空木桥和潮声。', characters), null);
});

test('章节插图提示词把角色人设图按顺序绑定到人物卡，并保留成熟二次元画风', () => {
  const prompt = buildChapterIllustrationPrompt({
    bookTitle: '雾港守夜人',
    chapterTitle: '第1章 雾里的渡灯',
    scene: {
      title: '雾夜重逢',
      summary: '沈砚舟举灯，林晚棠提药箱靠近。',
      imagePrompt: '雾夜木栈桥，玄衣守夜人举起渡灯，长发女医师提着药箱从雾中走来。',
    },
    characters,
    styleId: 'anime',
    prefix: '日系动漫、清新、赛璐璐风格、动态模糊',
  });
  for (const expected of [
    '雾港守夜人',
    '第1章 雾里的渡灯',
    '雾夜重逢',
    '图1：沈砚舟',
    '图2：林晚棠',
    '左眉尾有旧疤',
    '木簪松松挽起',
    '不要把角色替换成随机人物',
    '不要照抄参考图原有的背景、姿势或构图',
    'Masterpiece 2D Japanese anime illustration for a mature seinen-style key visual',
    '画面内不要出现文字',
  ]) {
    assert.ok(prompt.includes(expected), `章节插图提示词缺少：${expected}`);
  }
  assert.ok(prompt.includes(PORTRAIT_STYLES[0].prompt));
  assert.ok(Array.from(prompt).length <= 6000);
});

test('确认后的插图按《书名》卷章命名，并按卷归入书库的插图文件夹', () => {
  const first = buildIllustrationTarget({
    bookTitle: '雾港守夜人',
    volume: { number: 1, title: '雾港来客' },
    chapter: { number: 1, title: '雾里的渡灯' },
  });
  assert.equal(first.rootName, '插图');
  assert.equal(first.volumeFolderName, '第一卷 雾港来客');
  assert.equal(first.fileName, '《雾港守夜人》第一卷 第001章.jpg');
  assert.equal(first.relativePath, '插图/第一卷 雾港来客/《雾港守夜人》第一卷 第001章.jpg');

  const secondVolume = buildIllustrationTarget({
    bookTitle: '雾港守夜人',
    volume: { number: 2, title: '沉雾深处' },
    chapter: { number: 3, title: '没有影子的井' },
  });
  assert.equal(secondVolume.volumeFolderName, '第二卷 沉雾深处');
  assert.equal(secondVolume.fileName, '《雾港守夜人》第二卷 第003章.jpg');
  assert.notEqual(secondVolume.relativePath, first.relativePath);

  const sanitized = buildIllustrationTarget({
    bookTitle: '雾港/守夜人?',
    volume: { number: 1, title: '来客:雾*' },
    chapter: { number: 1, title: '起点' },
  });
  assert.equal(sanitized.fileName.includes('/'), false);
  assert.equal(sanitized.fileName.includes('?'), false);
  assert.match(sanitized.volumeFolderName, /^第一卷 /);
  assert.equal(sanitized.volumeFolderName.includes('*'), false);
});

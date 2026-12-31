import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  BRIEF_FIELDS,
  parsePortraitTranslation,
  compactPromptForUrl,
  cleanBriefValue,
} = require('../electron/portraitBrief.cjs');

test('英文人物摘要解析接受纯 JSON 与代码围栏，并保留七个字段', () => {
  const source = {
    age: '24',
    gender: 'man',
    occupation: 'night watchman',
    appearance: 'lean build, short hair, dark long robe, scar on left eyebrow',
    race: 'human',
    styleKeywords: 'Japanese anime, cel-shaded style',
    extra: 'calm expression, foggy pier',
  };
  const direct = parsePortraitTranslation(JSON.stringify(source));
  assert.deepEqual(direct, source);
  const fenced = parsePortraitTranslation(`下面是结果：\n\`\`\`json\n${JSON.stringify(source)}\n\`\`\``);
  assert.deepEqual(fenced, source);
  assert.deepEqual(Object.keys(direct), BRIEF_FIELDS);
});

test('英文人物摘要允许缺少未提及的字段，但拒绝无效结构与空内容', () => {
  const brief = parsePortraitTranslation(JSON.stringify({
    age: '二十二岁',
    gender: 'woman',
    occupation: '医师',
    appearance: '木簪挽发',
    race: '',
  }));
  assert.equal(brief.age, '二十二岁');
  assert.equal(brief.race, '');
  assert.equal(brief.styleKeywords, '');
  assert.throws(() => parsePortraitTranslation(''), /为空/);
  assert.throws(() => parsePortraitTranslation('不是 JSON'), /不是 JSON 对象/);
  assert.throws(() => parsePortraitTranslation('{broken'), /无法解析|不是 JSON 对象/);
  assert.throws(() => parsePortraitTranslation('{"age":"","gender":""}'), /缺少/);
});

test('英文摘要值会压缩空白并限制长度', () => {
  assert.equal(cleanBriefValue('  man\n\twith   long hair  '), 'man with long hair');
  const long = parsePortraitTranslation(JSON.stringify({
    age: '24',
    gender: 'man',
    occupation: 'night watchman',
    appearance: '很长的描述'.repeat(400),
  }));
  assert.equal(Array.from(long.appearance).length, 1000);
});

test('发送到 Pollinations 的提示词同时限制字符数与 URL 编码后的长度', () => {
  const ascii = compactPromptForUrl('a'.repeat(5000), { maxChars: 1600, maxEncodedChars: 7000 });
  assert.equal(ascii.length, 1600);
  assert.ok(encodeURIComponent(ascii).length <= 7000);
  const chinese = compactPromptForUrl('玄色长衫与木簪'.repeat(1200), { maxChars: 5000, maxEncodedChars: 7000 });
  assert.ok(encodeURIComponent(chinese).length <= 7000);
  assert.ok(Array.from(chinese).length > 600);
  assert.ok('玄色长衫与木簪'.repeat(1200).startsWith(chinese));
  const emoji = compactPromptForUrl('😀'.repeat(2000), { maxChars: 5000, maxEncodedChars: 1200 });
  assert.equal(emoji, '😀'.repeat(100));
  assert.equal(compactPromptForUrl('', {}), '');
});

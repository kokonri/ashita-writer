import test from 'node:test';
import assert from 'node:assert/strict';
import { autoFormat, countWords, formatNumber } from '../src/lib/text.js';

test('字数统计只计算字母与数字，不计标点与空白', () => {
  assert.equal(countWords('你好，世界！Hello 123。'), 12);
  assert.equal(countWords('，。！？ \n\t'), 0);
  assert.equal(countWords(''), 0);
  assert.equal(countWords('第二段，他说：“你好！”'), 7);
  assert.equal(countWords('😀★☆'), 0);
});

test('自动排版统一段首缩进、空行与中文标点，并保留数字与 URL', () => {
  const input =
    '第一段...\r\n\r\n\r\n第二段 , 他说 : "你好 !" 还有 1,234.5 和 https://example.com/a?x=1&y=2 。';
  const output = autoFormat(input);
  assert.equal(
    output,
    '　　第一段……\n\n　　第二段，他说：“你好！”还有 1,234.5 和 https://example.com/a?x=1&y=2 。',
  );
});

test('自动排版清理已有的全角空格并保留分隔符', () => {
  const input = '   　　这是  一个段落.它说,没事的!\n\n\n第二句话?好的;真的:走吧\n***\n—';
  const output = autoFormat(input);
  assert.equal(
    output,
    '　　这是  一个段落。它说，没事的！\n\n　　第二句话？好的；真的：走吧\n***\n—',
  );
});

test('自动排版不会破坏 URL 中的逗号、英文缩写或时间', () => {
  const input = '访问 https://example.com/a?x=1,2 和 3.14。\n时间 12:30.他说:"OK."';
  const output = autoFormat(input);
  assert.match(output, /https:\/\/example\.com\/a\?x=1,2/);
  assert.match(output, /3\.14/);
  assert.match(output, /12:30。/);
  assert.match(output, /“OK\.”/);
});

test('自动排版幂等：重复执行结果不变', () => {
  const first = autoFormat('他问:"你来了?"然后,又笑了...');
  assert.equal(autoFormat(first), first);
});

test('数字格式化使用中文千分位', () => {
  assert.equal(formatNumber(12345), '12,345');
  assert.equal(formatNumber(0), '0');
});

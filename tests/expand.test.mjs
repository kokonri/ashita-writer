import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EXPAND_TARGET_DEFAULT,
  applySelectionEdit,
  cleanExpansionDraft,
  normalizeExpansionTarget,
  targetStatus,
} from '../src/lib/expand.js';

test('扩写字数限制在 100–6000 字并取整', () => {
  assert.equal(normalizeExpansionTarget(10), 100);
  assert.equal(normalizeExpansionTarget(5000), 5000);
  assert.equal(normalizeExpansionTarget(6000), 6000);
  assert.equal(normalizeExpansionTarget(9000), 6000);
  assert.equal(normalizeExpansionTarget('750.6'), 751);
  assert.equal(normalizeExpansionTarget('abc'), EXPAND_TARGET_DEFAULT);
  assert.equal(normalizeExpansionTarget(NaN), EXPAND_TARGET_DEFAULT);
});

test('模型附带代码围栏或“扩写结果：”前缀时只保留正文', () => {
  assert.equal(cleanExpansionDraft('```markdown\n海雾漫过栈桥。\n```'), '海雾漫过栈桥。');
  assert.equal(cleanExpansionDraft('扩写结果：\n\n海雾漫过栈桥。'), '海雾漫过栈桥。');
  assert.equal(cleanExpansionDraft('  海雾漫过栈桥。\n\n'), '海雾漫过栈桥。');
  assert.equal(cleanExpansionDraft('扩写是一种写作方法。'), '扩写是一种写作方法。', '只移除带冒号的说明前缀，不应误删正文开头');
});

test('裁剪: 删除选中与只保留选中', () => {
  const text = '海雾起来的时候，长夜渡口的灯不能灭。';
  const start = text.indexOf('长夜渡口');
  const end = text.indexOf('。', start);
  assert.equal(applySelectionEdit(text, start, end, 'delete'), '海雾起来的时候，。');
  assert.equal(applySelectionEdit(text, 0, text.length, 'keep'), text);
  assert.equal(applySelectionEdit(text, start, end, 'keep'), '长夜渡口的灯不能灭');
});

test('裁剪: 空选区、越界或未知模式会给出中文错误', () => {
  assert.throws(() => applySelectionEdit('abc', 1, 1, 'delete'), /请先在完成稿中选中/);
  assert.throws(() => applySelectionEdit('abc', -1, 2, 'delete'), /请先在完成稿中选中/);
  assert.throws(() => applySelectionEdit('abc', 0, 99, 'keep'), /请先在完成稿中选中/);
  assert.throws(() => applySelectionEdit('abc', 0, 1, 'other'), /未知的裁剪方式/);
});

test('目标字数状态会区分接近、不足与超出', () => {
  assert.match(targetStatus(505, 500), /已接近目标/);
  assert.match(targetStatus(360, 500), /还差 140 字/);
  assert.match(targetStatus(700, 500), /超出目标 200 字/);
  assert.match(targetStatus(50, 10), /还差 50 字/, '低于下限的目标会先被规范化为 100 字');
});

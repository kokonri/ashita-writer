import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyTypewriterKey, masterGainForVolume } from '../src/lib/typewriter.js';

function keyEvent(key, extra = {}) {
  return { key, ctrlKey: false, metaKey: false, altKey: false, repeat: false, ...extra };
}

test('普通字符、中文、标点与表情都按普通键发声', () => {
  for (const key of ['a', 'W', '1', '中', '文', '，', '。', '!', '😀']) {
    assert.equal(classifyTypewriterKey(keyEvent(key)), 'key', `字符 ${key} 应发声`);
  }
});

test('空格、回车、退格各有独立音色', () => {
  assert.equal(classifyTypewriterKey(keyEvent(' ')), 'space');
  assert.equal(classifyTypewriterKey(keyEvent('Spacebar')), 'space');
  assert.equal(classifyTypewriterKey(keyEvent('Enter')), 'enter');
  assert.equal(classifyTypewriterKey(keyEvent('Backspace')), 'backspace');
});

test('中文输入法的 Process 与 Unidentified 按键也会发声', () => {
  assert.equal(classifyTypewriterKey(keyEvent('Process')), 'key');
  assert.equal(classifyTypewriterKey(keyEvent('Unidentified')), 'key');
});

test('组合键、长按重复与导航键不发声', () => {
  assert.equal(classifyTypewriterKey(keyEvent('c', { ctrlKey: true })), null);
  assert.equal(classifyTypewriterKey(keyEvent('v', { metaKey: true })), null);
  assert.equal(classifyTypewriterKey(keyEvent('a', { altKey: true })), null);
  assert.equal(classifyTypewriterKey(keyEvent('a', { repeat: true })), null);
  for (const key of ['Shift', 'Control', 'Alt', 'Meta', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Escape', 'Tab', 'Delete', 'F5', 'CapsLock', 'Dead', '']) {
    assert.equal(classifyTypewriterKey(keyEvent(key)), null, `${key || '空键名'} 不应触发打字机声`);
  }
  assert.equal(classifyTypewriterKey(null), null);
  assert.equal(classifyTypewriterKey(undefined), null);
});

test('音量映射已提高默认响度，并保留静音与最大值', () => {
  assert.equal(masterGainForVolume(0), 0);
  assert.ok(masterGainForVolume(0.55) >= 0.6, '默认 55% 的主增益应明显高于旧版 0.264');
  assert.ok(masterGainForVolume(1) > masterGainForVolume(0.55));
  assert.equal(masterGainForVolume(2), masterGainForVolume(1), '超过范围的音量会限制到 100%');
  assert.equal(masterGainForVolume(-1), 0);
});

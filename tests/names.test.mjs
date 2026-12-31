import test from 'node:test';
import assert from 'node:assert/strict';
import {
  generateNames,
  getAvailableGenders,
  getCategoryMeta,
} from '../src/lib/names.js';
import {
  CHINA_POOL,
  JAPAN_POOL,
  NAME_CATEGORIES,
} from '../src/lib/nameData.js';

function seeded(seed) {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

test('五个分类都能生成六个互不重复的中文姓名', () => {
  for (const category of NAME_CATEGORIES) {
    const names = generateNames(category.id, { rng: seeded(42), count: 6 });
    assert.equal(names.length, 6, category.id);
    assert.equal(new Set(names.map((item) => item.id)).size, 6);
    for (const item of names) {
      assert.ok(item.name && item.name.length >= 2, `${category.id} 姓名为空`);
      assert.equal(item.category, category.id);
      assert.equal(item.categoryLabel, category.label);
      assert.ok(item.origin);
      assert.ok(['male', 'female', 'neutral'].includes(item.gender));
    }
  }
});

test('各分类按照所选气质生成', () => {
  const chinaFemale = generateNames('china', { gender: 'female', count: 6, rng: seeded(7) });
  for (const item of chinaFemale) {
    assert.equal(item.gender, 'female');
    const given = item.name.slice(1);
    assert.ok(CHINA_POOL.female.includes(given), `不是女性名池：${item.name}`);
  }

  const japanNeutral = generateNames('japan', { gender: 'neutral', count: 6, rng: seeded(9) });
  for (const item of japanNeutral) {
    assert.equal(item.gender, 'neutral');
    assert.ok(JAPAN_POOL.neutral.includes(item.name.split(' ')[1]));
  }

  const centralMale = generateNames('central_asia', { gender: 'male', count: 6, rng: seeded(11) });
  for (const item of centralMale) {
    assert.equal(item.gender, 'male');
    assert.match(item.name, /·/);
    assert.ok(item.roman);
  }
});

test('欧洲姓名含译名与拉丁写法，中亚和草原姓名按文化组合', () => {
  const europe = generateNames('europe', { count: 12, rng: seeded(101) });
  for (const item of europe) {
    assert.match(item.roman, /^[A-Za-zÀ-ž' .-]+$/);
    assert.match(item.name, /·/);
  }
  const steppe = generateNames('steppe', { count: 12, rng: seeded(202) });
  for (const item of steppe) {
    assert.equal(item.note, '名字 + 父名');
    assert.ok(item.roman);
  }
});

test('分类可用气质与元信息一致', () => {
  assert.deepEqual(getAvailableGenders('china'), ['male', 'female', 'neutral']);
  assert.deepEqual(getAvailableGenders('europe'), ['male', 'female', 'neutral']);
  assert.deepEqual(getAvailableGenders('central_asia'), ['male', 'female']);
  assert.deepEqual(getAvailableGenders('steppe'), ['male', 'female']);
  assert.equal(getCategoryMeta('japan').label, '日本');
  assert.equal(getCategoryMeta('unknown').id, 'china');
});

test('未知分类与非法参数会明确报错', () => {
  assert.throws(() => generateNames('atlantis'), /未知的人名分类/);
  assert.throws(() => generateNames('china', { rng: 'x' }), /rng/);
});

test('重复生成具有足够多样性', () => {
  for (const category of NAME_CATEGORIES) {
    const seen = new Set();
    const rng = seeded(12345);
    for (let i = 0; i < 30; i += 1) {
      for (const item of generateNames(category.id, { count: 6, rng })) seen.add(item.name);
    }
    assert.ok(seen.size >= 20, `${category.id} 的名字种类过少：${seen.size}`);
  }
});

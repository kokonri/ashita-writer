import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  migrateLegacyDataFiles,
  prepareLibraryDirectory,
  directoryHasEntries,
} = require('../electron/migration.cjs');

async function makeTemp(t) {
  const root = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'ashita-migration-test-'));
  t.after(async () => {
    await fs.promises.rm(root, { recursive: true, force: true }).catch(() => {});
  });
  return root;
}

test('旧设置与密钥只补缺：已有新文件不覆盖，旧目录保留', async (t) => {
  const root = await makeTemp(t);
  const legacy = path.join(root, '旧数据');
  const current = path.join(root, '新数据');
  await fs.promises.mkdir(legacy, { recursive: true });
  await fs.promises.mkdir(current, { recursive: true });
  await fs.promises.writeFile(path.join(legacy, 'settings.json'), '{"editor":{"font":"kai"}}');
  await fs.promises.writeFile(path.join(legacy, 'secrets.json'), '{"apiKey":"legacy-only"}');
  await fs.promises.writeFile(path.join(current, 'settings.json'), '{"editor":{"font":"sans"}}');

  const copied = await migrateLegacyDataFiles(legacy, current);

  assert.deepEqual(copied, ['secrets.json']);
  assert.equal(
    await fs.promises.readFile(path.join(current, 'settings.json'), 'utf8'),
    '{"editor":{"font":"sans"}}',
    '新目录已有设置时不能被旧设置覆盖',
  );
  assert.equal(
    await fs.promises.readFile(path.join(current, 'secrets.json'), 'utf8'),
    '{"apiKey":"legacy-only"}',
    '新目录缺少密钥时应从旧目录复制',
  );
  assert.ok(fs.existsSync(path.join(legacy, 'settings.json')), '旧设置文件应保留');
  assert.ok(fs.existsSync(path.join(legacy, 'secrets.json')), '旧密钥文件应保留');

  const secondRun = await migrateLegacyDataFiles(legacy, current);
  assert.deepEqual(secondRun, [], '再次启动时不应重复复制或覆盖已有文件');
});

test('旧默认书库复制到新的空默认书库，旧书稿保留且不留下临时目录', async (t) => {
  const root = await makeTemp(t);
  const legacy = path.join(root, '旧默认书库');
  const newDefault = path.join(root, '文档', '书库');
  await fs.promises.mkdir(path.join(legacy, '雾港守夜人', '卷01'), { recursive: true });
  await fs.promises.writeFile(path.join(legacy, '雾港守夜人', 'book.json'), '{"title":"雾港守夜人"}');
  await fs.promises.writeFile(path.join(legacy, '雾港守夜人', '卷01', '第001章.md'), '海雾起来的时候');

  const result = await prepareLibraryDirectory({
    legacyDefaultDir: legacy,
    newDefaultDir: newDefault,
    configuredDir: null,
    envDir: null,
  });

  assert.equal(result.libraryDir, newDefault);
  assert.equal(result.migrated, true);
  assert.equal(result.settingShouldUpdate, false);
  assert.equal(
    await fs.promises.readFile(path.join(newDefault, '雾港守夜人', '卷01', '第001章.md'), 'utf8'),
    '海雾起来的时候',
  );
  assert.ok((await fs.promises.stat(path.join(newDefault, '雾港守夜人'))).isDirectory());
  assert.equal(
    await fs.promises.readFile(path.join(legacy, '雾港守夜人', 'book.json'), 'utf8'),
    '{"title":"雾港守夜人"}',
    '旧书库只复制、不移动',
  );
  assert.deepEqual(await fs.promises.readdir(path.dirname(newDefault)), ['书库'], '迁移临时目录必须清理或改名');
});

test('新默认书库已有内容时绝不覆盖', async (t) => {
  const root = await makeTemp(t);
  const legacy = path.join(root, '旧书库');
  const newDefault = path.join(root, '新书库');
  await fs.promises.mkdir(legacy, { recursive: true });
  await fs.promises.mkdir(newDefault, { recursive: true });
  await fs.promises.writeFile(path.join(legacy, '旧书.txt'), '旧');
  await fs.promises.writeFile(path.join(legacy, '同名.txt'), '旧内容');
  await fs.promises.writeFile(path.join(newDefault, '同名.txt'), '新内容');

  const result = await prepareLibraryDirectory({
    legacyDefaultDir: legacy,
    newDefaultDir: newDefault,
    configuredDir: null,
    envDir: null,
  });

  assert.equal(result.libraryDir, newDefault);
  assert.equal(result.migrated, false);
  assert.equal(await fs.promises.readFile(path.join(newDefault, '同名.txt'), 'utf8'), '新内容');
  assert.equal(fs.existsSync(path.join(newDefault, '旧书.txt')), false, '新书库非空时不应混入旧书');
  assert.ok(await directoryHasEntries(newDefault));
  assert.equal(await directoryHasEntries(path.join(root, '不存在')), false);
});

test('用户自定义书库位置优先于环境变量与旧默认位置', async (t) => {
  const root = await makeTemp(t);
  const legacy = path.join(root, '旧默认');
  const newDefault = path.join(root, '新默认');
  const custom = path.join(root, '我的自定义书库');
  const environment = path.join(root, '环境变量书库');
  await fs.promises.mkdir(legacy, { recursive: true });
  await fs.promises.writeFile(path.join(legacy, '旧.txt'), 'old');

  const result = await prepareLibraryDirectory({
    legacyDefaultDir: legacy,
    newDefaultDir: newDefault,
    configuredDir: custom,
    envDir: environment,
  });

  assert.equal(result.libraryDir, custom);
  assert.equal(result.migrated, false);
  assert.equal(result.settingShouldUpdate, false);
  assert.equal(fs.existsSync(newDefault), false, '使用自定义位置时不应把书稿复制到新默认位置');
});

test('没有自定义设置时环境变量书库覆盖自动迁移', async (t) => {
  const root = await makeTemp(t);
  const legacy = path.join(root, '旧默认');
  const newDefault = path.join(root, '新默认');
  const environment = path.join(root, '环境变量书库');
  await fs.promises.mkdir(legacy, { recursive: true });
  await fs.promises.writeFile(path.join(legacy, '旧.txt'), 'old');

  const result = await prepareLibraryDirectory({
    legacyDefaultDir: legacy,
    newDefaultDir: newDefault,
    configuredDir: null,
    envDir: environment,
  });

  assert.equal(result.libraryDir, environment);
  assert.equal(result.migrated, false);
  assert.equal(fs.existsSync(newDefault), false);
});

test('旧设置记录的是旧默认路径时，迁移后改为新默认路径', async (t) => {
  const root = await makeTemp(t);
  const legacy = path.join(root, '旧默认');
  const newDefault = path.join(root, '新默认');
  await fs.promises.mkdir(legacy, { recursive: true });
  await fs.promises.writeFile(path.join(legacy, '旧书.txt'), 'old');

  const result = await prepareLibraryDirectory({
    legacyDefaultDir: legacy,
    newDefaultDir: newDefault,
    configuredDir: legacy,
    envDir: null,
  });

  assert.equal(result.libraryDir, newDefault);
  assert.equal(result.migrated, true);
  assert.equal(result.settingShouldUpdate, true);
});

test('旧默认位置设置即使新书库已存在，也会改指向新默认位置', async (t) => {
  const root = await makeTemp(t);
  const legacy = path.join(root, '旧默认');
  const newDefault = path.join(root, '新默认');
  await fs.promises.mkdir(legacy, { recursive: true });
  await fs.promises.mkdir(newDefault, { recursive: true });
  await fs.promises.writeFile(path.join(legacy, '旧书.txt'), 'old');
  await fs.promises.writeFile(path.join(newDefault, '新书.txt'), 'new');

  const result = await prepareLibraryDirectory({
    legacyDefaultDir: legacy,
    newDefaultDir: newDefault,
    configuredDir: legacy,
    envDir: null,
  });

  assert.equal(result.libraryDir, newDefault);
  assert.equal(result.migrated, false);
  assert.equal(result.settingShouldUpdate, true);
  assert.equal(fs.existsSync(path.join(newDefault, '旧书.txt')), false);
});

test('复制失败时本次回退到旧默认书库，不留下半成品新书库', async (t) => {
  const root = await makeTemp(t);
  const legacy = path.join(root, '旧默认');
  const blockedParent = path.join(root, '同名文件挡住目录');
  await fs.promises.mkdir(legacy, { recursive: true });
  await fs.promises.writeFile(path.join(legacy, '旧书.txt'), 'old');
  await fs.promises.writeFile(blockedParent, 'not a directory');

  const result = await prepareLibraryDirectory({
    legacyDefaultDir: legacy,
    newDefaultDir: path.join(blockedParent, '书库'),
    configuredDir: null,
    envDir: null,
  });

  assert.equal(result.libraryDir, legacy, '复制失败时至少保证本次能打开旧书稿');
  assert.equal(result.migrated, false);
  assert.equal(result.settingShouldUpdate, false);
  assert.equal(await fs.promises.readFile(path.join(legacy, '旧书.txt'), 'utf8'), 'old');
  assert.equal(await fs.promises.readFile(blockedParent, 'utf8'), 'not a directory');
  assert.deepEqual(await fs.promises.readdir(root), ['同名文件挡住目录', '旧默认'].sort());
});

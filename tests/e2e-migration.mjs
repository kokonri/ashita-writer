import { _electron as electron } from 'playwright-core';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..');
const shotsDir = path.join(projectRoot, 'test-output');
fs.mkdirSync(shotsDir, { recursive: true });

const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'ashita-migration-e2e-'));
const userDataDir = path.join(tempRoot, 'user-data');
const legacyData = path.join(tempRoot, '旧数据');
const legacyLibrary = path.join(tempRoot, '旧默认书库');
const newData = path.join(tempRoot, '新数据');
const newDefaultLibrary = path.join(tempRoot, '新默认书库');
const logs = [];

function watch(page) {
  page.on('console', (message) => {
    if (message.type() === 'error') logs.push(`console: ${message.text()}`);
  });
  page.on('pageerror', (error) => logs.push(`pageerror: ${error.message}`));
}

function pathKey(value) {
  return String(value).replace(/\//g, '\\').replace(/\\+$/g, '').toLowerCase();
}

function findBookFolder(libraryDir, title) {
  if (!fs.existsSync(libraryDir)) return null;
  for (const entry of fs.readdirSync(libraryDir, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name.startsWith('.')) continue;
    const manifestPath = path.join(libraryDir, entry.name, 'book.json');
    if (!fs.existsSync(manifestPath)) continue;
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    if (manifest.title === title) return path.join(libraryDir, entry.name);
  }
  return null;
}

let app;
try {
  /* ---------------------------------------------------------------------- */
  /* 1. 用旧环境名启动一次，生成 1.1 风格的数据目录与默认书库                    */
  /* ---------------------------------------------------------------------- */
  fs.mkdirSync(legacyLibrary, { recursive: true });
  app = await electron.launch({
    args: ['.', `--user-data-dir=${userDataDir}`],
    cwd: projectRoot,
    timeout: 60_000,
    env: {
      ...process.env,
      MOJIAN_DATA_DIR: legacyData,
      MOJIAN_LIBRARY_DIR: legacyLibrary,
      MOJIAN_E2E: '1',
      MOJIAN_DISABLE_NOTIFICATIONS: '1',
    },
  });
  let page = await app.firstWindow({ timeout: 60_000 });
  watch(page);
  await page.waitForLoadState('domcontentloaded');
  await page.waitForSelector('text=用示例书体验', { timeout: 20_000 });
  await page.getByRole('button', { name: '用示例书体验' }).click();
  await page.waitForSelector('.editor-textarea', { timeout: 20_000 });
  await page.waitForTimeout(500);
  await app.close();
  app = null;

  // 模拟旧版设置：没有打字机字段，书库位置记录的是旧默认目录，字体是用户自定义的楷体。
  fs.mkdirSync(legacyData, { recursive: true });
  const legacySettingsFile = path.join(legacyData, 'settings.json');
  const legacySettings = fs.existsSync(legacySettingsFile)
    ? JSON.parse(fs.readFileSync(legacySettingsFile, 'utf8'))
    : {};
  legacySettings.editor = { font: 'kai', fontSize: 20, lineHeight: 2.2 };
  legacySettings.reminder = { ...(legacySettings.reminder || {}), enabled: false, intervalMinutes: 40 };
  legacySettings.storage = { libraryDir: legacyLibrary };
  fs.writeFileSync(legacySettingsFile, `${JSON.stringify(legacySettings, null, 2)}\n`, 'utf8');
  const legacySettingsBefore = fs.readFileSync(legacySettingsFile, 'utf8');
  const originalLegacyBook = findBookFolder(legacyLibrary, '雾港守夜人');
  assert.ok(originalLegacyBook, '旧书库应已有示例书');
  const originalChapter = path.join(originalLegacyBook, '卷01_第一卷 雾港来客', '第001章_雾里的渡灯.md');
  const originalChapterText = fs.readFileSync(originalChapter, 'utf8');

  /* ---------------------------------------------------------------------- */
  /* 2. 用新环境名启动：自动复制旧设置与旧默认书库，并把书库位置改到新默认目录     */
  /* ---------------------------------------------------------------------- */
  const inheritedEnv = { ...process.env };
  delete inheritedEnv.MOJIAN_DATA_DIR;
  delete inheritedEnv.MOJIAN_LIBRARY_DIR;
  delete inheritedEnv.ASHITA_DATA_DIR;
  delete inheritedEnv.ASHITA_LIBRARY_DIR;
  delete inheritedEnv.MOJIAN_LEGACY_DATA_DIR;
  delete inheritedEnv.MOJIAN_LEGACY_LIBRARY_DIR;
  delete inheritedEnv.ASHITA_DEFAULT_LIBRARY_DIR;
  app = await electron.launch({
    args: ['.', `--user-data-dir=${userDataDir}`],
    cwd: projectRoot,
    timeout: 60_000,
    env: {
      ...inheritedEnv,
      ASHITA_DATA_DIR: newData,
      ASHITA_LEGACY_DATA_DIR: legacyData,
      ASHITA_LEGACY_LIBRARY_DIR: legacyLibrary,
      ASHITA_DEFAULT_LIBRARY_DIR: newDefaultLibrary,
      ASHITA_E2E: '1',
      ASHITA_DISABLE_NOTIFICATIONS: '1',
    },
  });
  page = await app.firstWindow({ timeout: 60_000 });
  watch(page);
  await page.waitForLoadState('domcontentloaded');
  await page.waitForSelector('.editor-textarea', { timeout: 20_000 });

  const info = await page.evaluate(() => window.mojian.app.getInfo());
  assert.equal(info.version, '1.6.2');
  assert.equal(pathKey(info.libraryDir), pathKey(newDefaultLibrary), '启动后应使用新默认书库');
  assert.equal(pathKey(info.defaultLibraryDir), pathKey(newDefaultLibrary));
  assert.equal(pathKey(info.dataDir), pathKey(newData));
  assert.equal((await page.locator('.titlebar-name').innerText()).trim(), '次日阿茜塔');
  assert.equal((await page.locator('.editor-textarea').inputValue()), originalChapterText, '打开迁移后的示例书应看到原来的正文');

  const migratedBook = findBookFolder(newDefaultLibrary, '雾港守夜人');
  assert.ok(migratedBook, '旧书库应被复制到新默认书库');
  assert.ok(fs.existsSync(path.join(migratedBook, 'book.json')));
  assert.ok(fs.existsSync(path.join(migratedBook, '.mojian', 'workspace.json')));

  const newSettingsFile = path.join(newData, 'settings.json');
  const migratedSettings = JSON.parse(fs.readFileSync(newSettingsFile, 'utf8'));
  assert.equal(migratedSettings.editor.font, 'kai', '旧设置里的字体偏好应保留');
  assert.equal(migratedSettings.editor.fontSize, 20);
  assert.equal(migratedSettings.editor.lineHeight, 2.2);
  assert.equal(migratedSettings.editor.typewriterSound, true, '旧设置缺少新字段时应补上默认音效开关');
  assert.equal(migratedSettings.editor.typewriterVolume, 0.55);
  assert.equal(migratedSettings.reminder.intervalMinutes, 40);
  assert.equal(pathKey(migratedSettings.storage.libraryDir), pathKey(newDefaultLibrary), '旧默认位置设置应改指向新默认书库');

  assert.equal(fs.readFileSync(legacySettingsFile, 'utf8'), legacySettingsBefore, '旧设置文件不应被改写');
  assert.ok(fs.existsSync(originalChapter), '迁移只复制，旧书库及章节必须保留');
  assert.equal(fs.readFileSync(originalChapter, 'utf8'), originalChapterText, '旧章节内容不应被改动');
  assert.equal(pathKey(findBookFolder(legacyLibrary, '雾港守夜人')), pathKey(originalLegacyBook));

  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(shotsDir, '20-migrated-library.png') });
  assert.deepEqual(logs, [], `迁移启动时出现渲染错误：\n${logs.join('\n')}`);
  console.log('MIGRATION E2E PASS');
  console.log(`legacy settings preserved: ${fs.existsSync(legacySettingsFile)}`);
  console.log(`new library: ${newDefaultLibrary}`);
} finally {
  try {
    await app?.close();
  } catch {
    // 已关闭时忽略。
  }
  try {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  } catch {
    // Windows 短暂占用临时目录时忽略。
  }
  if (logs.length > 0) console.error(logs.join('\n'));
}

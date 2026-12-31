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

const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'mojian-location-'));
const userDataDir = path.join(tempRoot, 'user-data');
const dataDir = path.join(tempRoot, 'data');
const libA = path.join(tempRoot, '书库A');
const libB = path.join(tempRoot, '书库B');
const libC = path.join(tempRoot, '另一个位置', '墨笺书库');
fs.mkdirSync(dataDir, { recursive: true });
fs.mkdirSync(libA, { recursive: true });
const logs = [];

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

async function launch(envLibraryDir) {
  const app = await electron.launch({
    args: ['.', `--user-data-dir=${userDataDir}`],
    cwd: projectRoot,
    timeout: 60_000,
    env: {
      ...process.env,
      MOJIAN_DATA_DIR: dataDir,
      MOJIAN_LIBRARY_DIR: envLibraryDir,
      MOJIAN_E2E: '1',
      MOJIAN_DISABLE_NOTIFICATIONS: '1',
    },
  });
  const page = await app.firstWindow({ timeout: 60_000 });
  page.on('console', (message) => {
    if (message.type() === 'error') logs.push(`console: ${message.text()}`);
  });
  page.on('pageerror', (error) => logs.push(`pageerror: ${error.message}`));
  await page.waitForLoadState('domcontentloaded');
  await page.waitForSelector('.app', { timeout: 20_000 });
  return { app, page };
}

async function waitForInput(page, selector, expected) {
  await page.waitForFunction(
    ({ selector: sel, expected: value }) => {
      const node = document.querySelector(sel);
      if (!node) return false;
      const norm = (text) => String(text).replace(/\//g, '\\').replace(/\\+$/g, '').toLowerCase();
      return norm(node.value) === norm(value);
    },
    { selector, expected },
    { timeout: 15_000 },
  );
}

function pathKey(value) {
  return String(value).replace(/\//g, '\\').replace(/\\+$/g, '').toLowerCase();
}

let app;
try {
  // 启动：没有已保存的位置设置时，环境变量指定的书库 A 生效。
  let session = await launch(libA);
  app = session.app;
  let page = session.page;
  await page.getByRole('button', { name: '用示例书体验' }).click();
  await page.waitForSelector('.chapter-title', { timeout: 20_000 });
  assert.equal(pathKey((await page.evaluate(() => window.mojian.app.getInfo())).libraryDir), pathKey(libA));

  // 写一句尚未等到防抖的内容，立刻进入设置，确保切库前会落盘并被复制。
  const editor = page.locator('.editor-textarea');
  const beforeMove = await editor.inputValue();
  const pendingLine = '迁移前刚刚写下的句子，不能在切换位置时丢失。';
  await editor.fill(`${beforeMove}\n\n${pendingLine}`);
  await page.locator('.rail-btn').filter({ hasText: '设置' }).click();
  await page.waitForSelector('.settings-view');
  const locationInput = page.locator('#library-location-input');
  await waitForInput(page, '#library-location-input', libA);
  await page.waitForFunction(
    () => !document.querySelector('.toast-stack') || document.querySelector('.toast-stack').children.length === 0,
    null,
    { timeout: 7000 },
  ).catch(() => {});
  await page.locator('.storage-card').scrollIntoViewIfNeeded();
  await page.waitForTimeout(150);
  await page.screenshot({ path: path.join(shotsDir, '15-settings-location.png') });

  // 验证“使用默认位置”会把默认路径填入输入框，再回到原路径。
  const infoBefore = await page.evaluate(() => window.mojian.app.getInfo());
  await page.getByRole('button', { name: '使用默认位置' }).click();
  await waitForInput(page, '#library-location-input', infoBefore.defaultLibraryDir);
  await locationInput.fill(libA);

  // 用模拟的系统文件夹选择框驱动“浏览…”，避免自动化测试阻塞在原生对话框上。
  await app.evaluate(({ dialog }, targetPath) => {
    globalThis.__mojianOriginalOpenDialog = dialog.showOpenDialog;
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [targetPath] });
  }, libB);
  await page.getByRole('button', { name: /浏览/ }).click();
  await waitForInput(page, '#library-location-input', libB);
  await app.evaluate(({ dialog }) => {
    if (globalThis.__mojianOriginalOpenDialog) dialog.showOpenDialog = globalThis.__mojianOriginalOpenDialog;
  });

  // 选择复制迁移：目标为空文件夹，应默认选中复制并禁用直接切换的隐患？
  await page.getByRole('button', { name: '应用新位置' }).click();
  await page.waitForSelector('.location-dialog', { timeout: 15_000 });
  const dialogText = await page.locator('.location-dialog').innerText();
  assert.match(dialogText, /将书库移到新位置/);
  assert.match(dialogText, /复制现有书稿并切换/);
  const copyOption = page.getByRole('radio', { name: /复制现有书稿并切换/ });
  const switchOption = page.getByRole('radio', { name: /直接切换到新位置/ });
  assert.equal(await copyOption.getAttribute('aria-checked'), 'true');
  assert.equal(await switchOption.getAttribute('aria-checked'), 'false');
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(shotsDir, '14-change-location-dialog.png') });
  await page.getByRole('button', { name: '开始复制并切换' }).click();
  await page.waitForSelector('.location-dialog', { state: 'detached', timeout: 20_000 });
  await waitForInput(page, '#library-location-input', libB);

  // 文件确实被复制到新位置，旧位置仍然保留；新位置包含工作区内容与最新正文。
  const bookB = findBookFolder(libB, '雾港守夜人');
  const bookA = findBookFolder(libA, '雾港守夜人');
  assert.ok(bookA, '旧位置应保留书籍备份');
  assert.ok(bookB, '新位置应存在复制后的书籍');
  const manifestA = JSON.parse(fs.readFileSync(path.join(bookA, 'book.json'), 'utf8'));
  const manifestB = JSON.parse(fs.readFileSync(path.join(bookB, 'book.json'), 'utf8'));
  const volA = manifestA.volumes[0];
  const volB = manifestB.volumes[0];
  const chapA = volA.chapters[0];
  const chapB = volB.chapters[0];
  const chapterA = path.join(bookA, volA.folderName, chapA.fileName);
  const chapterB = path.join(bookB, volB.folderName, chapB.fileName);
  assert.ok(fs.existsSync(path.join(bookB, '卷02_第二卷 沉雾深处', '第003章_没有影子的井.md')));
  assert.ok(fs.existsSync(path.join(bookB, '.mojian', 'workspace.json')));
  assert.ok(fs.readFileSync(chapterA, 'utf8').includes(pendingLine), '切换前待保存的内容应先落在旧书库');
  assert.equal(fs.readFileSync(chapterA, 'utf8'), fs.readFileSync(chapterB, 'utf8'), '复制后的章节应与旧位置一致');

  // 设置文件记录新位置，主进程当前书库也切换成功。
  const savedSettings = JSON.parse(fs.readFileSync(path.join(dataDir, 'settings.json'), 'utf8'));
  assert.equal(pathKey(savedSettings.storage.libraryDir), pathKey(libB));
  const infoAfterCopy = await page.evaluate(() => window.mojian.app.getInfo());
  assert.equal(pathKey(infoAfterCopy.libraryDir), pathKey(libB));
  await page.getByRole('button', { name: '打开当前书库' }).isVisible();

  // 回到写作台：新位置中的书已成为当前书，之后编辑只写入新位置。
  await page.locator('.rail-btn').filter({ hasText: '写作台' }).click();
  await page.waitForSelector('.chapter-title', { timeout: 15_000 });
  assert.equal(await page.locator('.book-card-info strong').innerText(), '雾港守夜人');
  const loadedAfterMove = await page.locator('.editor-textarea').inputValue();
  assert.ok(loadedAfterMove.includes(pendingLine));
  const markerAfterMove = '切换后写入的新句子，只应出现在书库B。';
  await page.locator('.editor-textarea').fill(`${loadedAfterMove}\n\n${markerAfterMove}`);
  await page.waitForTimeout(1100);
  await page.waitForSelector('.save-state.save-saved', { timeout: 8000 });
  assert.ok(fs.readFileSync(chapterB, 'utf8').includes(markerAfterMove), '切换后应写入新书库');
  assert.equal(fs.readFileSync(chapterA, 'utf8').includes(markerAfterMove), false, '切换后不应改写旧位置备份');

  // 直接切换到一个“已有书库”的旧位置 A：新位置非空，复制不可用，只能直接切换。
  await page.locator('.rail-btn').filter({ hasText: '设置' }).click();
  await page.waitForSelector('.settings-view');
  await waitForInput(page, '#library-location-input', libB);
  await locationInput.fill(libA);
  await page.getByRole('button', { name: '应用新位置' }).click();
  await page.waitForSelector('.location-dialog', { timeout: 15_000 });
  const copyOption2 = page.getByRole('radio', { name: /复制现有书稿并切换/ });
  const switchOption2 = page.getByRole('radio', { name: /直接切换到新位置/ });
  assert.equal(await copyOption2.isDisabled(), true, '非空目标文件夹不应允许复制迁移');
  assert.equal(await switchOption2.getAttribute('aria-checked'), 'true');
  const dialogText2 = await page.locator('.location-dialog').innerText();
  assert.match(dialogText2, /新位置已有 1 本书/);
  await page.getByRole('button', { name: '确认切换到此位置' }).click();
  await page.waitForSelector('.location-dialog', { state: 'detached', timeout: 15_000 });
  await waitForInput(page, '#library-location-input', libA);
  const switchSettings = JSON.parse(fs.readFileSync(path.join(dataDir, 'settings.json'), 'utf8'));
  assert.equal(pathKey(switchSettings.storage.libraryDir), pathKey(libA));

  // 再次切换到 C（含中文与层级的新文件夹），并验证当前书是旧 A 中的版本。
  await locationInput.fill(libC);
  await page.getByRole('button', { name: '应用新位置' }).click();
  await page.waitForSelector('.location-dialog', { timeout: 15_000 });
  assert.equal(await page.getByRole('radio', { name: /复制现有书稿并切换/ }).getAttribute('aria-checked'), 'true');
  await page.getByRole('button', { name: '开始复制并切换' }).click();
  await page.waitForSelector('.location-dialog', { state: 'detached', timeout: 20_000 });
  await waitForInput(page, '#library-location-input', libC);
  assert.ok(findBookFolder(libC, '雾港守夜人'), '第三个位置 C 也应有复制后的书');
  await page.locator('.rail-btn').filter({ hasText: '写作台' }).click();
  await page.waitForSelector('.chapter-title', { timeout: 15_000 });
  const fromLibC = await page.locator('.editor-textarea').inputValue();
  assert.ok(fromLibC.includes(pendingLine));
  assert.equal(fromLibC.includes(markerAfterMove), false, 'C 来自旧位置 A，不应包含只写入 B 的标记');

  // 不合法位置：位于当前书库内部，应明确提示而不是更改位置。
  await page.locator('.rail-btn').filter({ hasText: '设置' }).click();
  await page.waitForSelector('.settings-view');
  await locationInput.fill(path.join(libC, '嵌套位置'));
  await page.getByRole('button', { name: '应用新位置' }).click();
  await page.waitForFunction(() => {
    const error = document.querySelector('.storage-location-editor .form-error');
    return error && error.textContent.includes('不能位于当前书库内部');
  }, null, { timeout: 8000 });
  assert.equal(await page.locator('.location-dialog').count(), 0, '嵌套位置不应打开确认对话框');
  assert.equal(pathKey((await page.evaluate(() => window.mojian.app.getInfo())).libraryDir), pathKey(libC));

  await app.close();
  app = null;

  // 重启：即使环境变量仍指向书库 B，也应优先使用设置中保存的 C。
  session = await launch(libB);
  app = session.app;
  page = session.page;
  await page.waitForSelector('.book-card-info strong', { timeout: 20_000 });
  assert.equal(await page.locator('.book-card-info strong').innerText(), '雾港守夜人');
  const infoAfterRestart = await page.evaluate(() => window.mojian.app.getInfo());
  assert.equal(pathKey(infoAfterRestart.libraryDir), pathKey(libC), '重启后应使用已保存的书库位置');
  const restartedText = await page.locator('.editor-textarea').inputValue();
  assert.ok(restartedText.includes(pendingLine));
  assert.equal(restartedText.includes(markerAfterMove), false);

  assert.deepEqual(logs, [], `渲染进程出现错误：\n${logs.join('\n')}`);
  console.log('LIBRARY LOCATION E2E PASS');
} finally {
  try {
    if (app) await app.close();
  } catch {
    // 忽略窗口已关闭时的关闭错误。
  }
  if (logs.length > 0) console.error(logs.join('\n'));
  try {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  } catch {
    // 忽略临时目录清理失败。
  }
}

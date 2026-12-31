/**
 * 可选的真实联网验证：使用 AGNES_API_KEY 调用 Agnes AI 免费图像接口，
 * 通过完整界面生成示例书的两位角色。该脚本不进入 test:all；密钥只从环境变量读取，
 * 不写入源码、日志或截图。没有密钥时会明确退出，不会退回其他厂商。
 *
 * 运行示例：
 *   $env:AGNES_API_KEY = '你的 Agnes 免费 API Key'
 *   node tests/live-agnes-check.mjs
 *   node tests/live-agnes-check.mjs "..\次日阿茜塔-1.5.0\次日阿茜塔.exe"
 */
import { _electron as electron } from 'playwright-core';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const apiKey = String(process.env.AGNES_API_KEY || '').trim();
if (!apiKey) {
  console.error('缺少 AGNES_API_KEY；请先在 Agnes AI 控制台创建免费 API Key，再通过环境变量运行本脚本。');
  process.exit(1);
}
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..');
const packagedExe = process.argv[2] ? path.resolve(process.argv[2]) : '';
const evidenceDir = path.join(projectRoot, 'docs', 'evidence');
const shotsDir = path.join(projectRoot, 'test-output');
const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'ashita-live-agnes-'));
const dataDir = path.join(tempRoot, 'data');
const libraryDir = path.join(tempRoot, 'library');
const userDataDir = path.join(tempRoot, 'user-data');
fs.mkdirSync(dataDir, { recursive: true });
fs.mkdirSync(libraryDir, { recursive: true });
fs.mkdirSync(evidenceDir, { recursive: true });
fs.mkdirSync(shotsDir, { recursive: true });

const targets = [
  { name: '沈砚舟', file: 'agnes-shen-yanzhou.jpg' },
  { name: '林晚棠', file: 'agnes-lin-wantang.jpg' },
];
const logs = [];
let app;
let page;

function readWorkspace(folder) {
  return JSON.parse(fs.readFileSync(path.join(folder, '.mojian', 'workspace.json'), 'utf8'));
}

async function waitWorkspace(folder, predicate, timeout = 12000) {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    try {
      const workspace = readWorkspace(folder);
      if (predicate(workspace)) return workspace;
    } catch {
      // 原子写入期间短暂不可读。
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error('等待工作区写入超时');
}

async function waitToastsGone() {
  await page.waitForFunction(
    () => !document.querySelector('.toast-stack') || document.querySelector('.toast-stack').children.length === 0,
    null,
    { timeout: 9000 },
  ).catch(() => {});
}

try {
  const launchOptions = {
    timeout: 60_000,
    env: {
      ...process.env,
      ASHITA_DATA_DIR: dataDir,
      ASHITA_LIBRARY_DIR: libraryDir,
      ASHITA_E2E: '1',
      ASHITA_E2E_SPLASH_HOLD_MS: '0',
      ASHITA_DISABLE_NOTIFICATIONS: '1',
    },
  };
  delete launchOptions.env.AGNES_API_KEY;
  app = await electron.launch(packagedExe
    ? { ...launchOptions, executablePath: packagedExe, args: [`--user-data-dir=${userDataDir}`] }
    : { ...launchOptions, cwd: projectRoot, args: ['.', `--user-data-dir=${userDataDir}`] });
  page = await app.firstWindow({ timeout: 60_000 });
  page.on('console', (message) => { if (message.type() === 'error') logs.push(message.text()); });
  page.on('pageerror', (error) => logs.push(error.message));
  await page.waitForLoadState('domcontentloaded');
  await page.waitForSelector('.app', { timeout: 20_000 });
  await page.waitForSelector('text=用示例书体验', { timeout: 20_000 });
  await page.getByRole('button', { name: '用示例书体验' }).click();
  await page.waitForSelector('.editor-textarea', { timeout: 20_000 });
  const bookFolder = fs.readdirSync(libraryDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
    .map((entry) => path.join(libraryDir, entry.name))
    .find((folder) => fs.existsSync(path.join(folder, 'book.json')));
  assert.ok(bookFolder, '应创建内置示例书');

  await page.locator('.rail-btn').filter({ hasText: '设置' }).click();
  await page.waitForSelector('.settings-view');
  assert.equal(await page.getByRole('radio', { name: /Agnes AI 免费绘画/ }).getAttribute('aria-checked'), 'true');
  await page.getByLabel('Agnes API 密钥').fill(apiKey);
  await page.getByRole('button', { name: '保存设置' }).click();
  await page.waitForSelector('.all-saved', { timeout: 10_000 });
  await waitToastsGone();

  await page.locator('.rail-btn').filter({ hasText: '设定档案' }).click();
  await page.waitForSelector('.archives-view');
  await page.getByRole('tab', { name: /角色档案/ }).click();
  await page.locator('.archive-run').click();
  await page.waitForFunction(() => document.querySelectorAll('.character-card').length >= 2, null, { timeout: 15_000 });
  await page.locator('.portrait-workbench-bar').getByRole('button', { name: /绘制人设图/ }).click();
  await page.waitForSelector('.portrait-studio-dialog');
  assert.match(await page.locator('.portrait-engine-copy strong').innerText(), /Agnes AI 免费绘画 · agnes-image-2\.5-flash/);
  await page.getByRole('checkbox', { name: /选择.*沈砚舟.*绘制人设图/ }).check();
  await page.getByRole('checkbox', { name: /选择.*林晚棠.*绘制人设图/ }).check();
  await page.getByRole('button', { name: /绘制所选/ }).click({ timeout: 90_000 });
  await page.waitForFunction(
    () => document.querySelectorAll('.portrait-pick-thumb.has-image').length === 2,
    null,
    { timeout: 420_000 },
  );
  await page.waitForFunction(() => !document.querySelector('.portrait-progress'), null, { timeout: 30_000 });
  await waitToastsGone();
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(shotsDir, 'live-agnes-generated.png') });

  const folder = bookFolder;
  const workspace = await waitWorkspace(
    folder,
    (current) => current.archives.characters?.data?.characters?.filter((character) => character.portrait?.fileName).length >= 2,
  );
  const book = JSON.parse(fs.readFileSync(path.join(folder, 'book.json'), 'utf8'));
  for (const target of targets) {
    const character = workspace.archives.characters.data.characters.find((item) => item.name === target.name);
    assert.ok(character?.portrait?.fileName, `${target.name} 应生成人设图`);
    assert.equal(character.portrait.provider, 'agnes');
    assert.equal(character.portrait.model, 'agnes-image-2.5-flash');
    for (const field of ['年龄：', '性别：', '职业：', '外貌：']) {
      assert.ok(character.portrait.prompt.includes(field), `${target.name} 的提示词应包含人物卡字段：${field}`);
    }
    assert.match(character.portrait.prompt, /Masterpiece 2D Japanese anime illustration/);
    const dataUrl = await page.evaluate(
      ({ id, fileName }) => window.mojian.portrait.load({ bookId: id, fileName }),
      { id: book.id, fileName: character.portrait.fileName },
    );
    assert.ok(dataUrl.startsWith('data:image/jpeg;base64,'));
    const bytes = Buffer.from(dataUrl.split(',')[1], 'base64');
    assert.deepEqual([...bytes.subarray(0, 3)], [0xff, 0xd8, 0xff]);
    fs.writeFileSync(path.join(evidenceDir, target.file), bytes);
    console.log(`${target.name}: ${character.portrait.width}×${character.portrait.height}, ${bytes.length} bytes`);
  }
  assert.deepEqual(logs, [], `渲染进程出现错误：${logs.join('\n')}`);
  console.log('LIVE AGNES PORTRAIT CHECK PASS');
} finally {
  try { await app?.close(); } catch { /* 退出清理 */ }
  try { fs.rmSync(tempRoot, { recursive: true, force: true }); } catch { /* Windows 可能暂时占用用户数据目录 */ }
}

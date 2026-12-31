import { _electron as electron } from 'playwright-core';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..');
const shotsDir = path.join(projectRoot, 'test-output');
const fixture = fs.readFileSync(path.join(__dirname, 'fixtures', 'portraits', 'shen-yanzhou.jpg')).toString('base64');
fs.mkdirSync(shotsDir, { recursive: true });

const requests = [];
const server = http.createServer(async (req, res) => {
  let raw = '';
  for await (const chunk of req) raw += chunk;
  const body = JSON.parse(raw || '{}');
  if (req.url === '/v1/images/generations') {
    requests.push({ path: req.url, headers: req.headers, body });
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({
      created: Math.floor(Date.now() / 1000),
      data: [{ b64_json: fixture }],
    }));
    return;
  }
  res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify({ error: { message: 'mock route not found' } }));
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const mockUrl = `http://127.0.0.1:${server.address().port}`;

const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'ashita-agnes-'));
const dataDir = path.join(tempRoot, 'data');
const libraryDir = path.join(tempRoot, 'library');
const userDataDir = path.join(tempRoot, 'user-data');
fs.mkdirSync(dataDir, { recursive: true });
fs.mkdirSync(libraryDir, { recursive: true });

const appEnv = {
  ...process.env,
  ASHITA_DATA_DIR: dataDir,
  ASHITA_LIBRARY_DIR: libraryDir,
  ASHITA_E2E: '1',
  ASHITA_E2E_SPLASH_HOLD_MS: '0',
  ASHITA_DISABLE_NOTIFICATIONS: '1',
  ASHITA_AGNES_IMAGE_ENDPOINT: `${mockUrl}/v1/images/generations`,
};
const logs = [];
let app;
let page;

function findBookFolder() {
  for (const entry of fs.readdirSync(libraryDir, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name.startsWith('.')) continue;
    const folder = path.join(libraryDir, entry.name);
    if (fs.existsSync(path.join(folder, 'book.json'))) return folder;
  }
  return null;
}

function readWorkspace(folder) {
  return JSON.parse(fs.readFileSync(path.join(folder, '.mojian', 'workspace.json'), 'utf8'));
}

async function waitFile(file, predicate, timeout = 8000) {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    try {
      if (predicate(JSON.parse(fs.readFileSync(file, 'utf8')))) return JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch {
      // 文件可能正在原子替换。
    }
    await new Promise((resolve) => setTimeout(resolve, 70));
  }
  throw new Error(`等待文件更新超时：${path.basename(file)}`);
}

async function waitToastsGone(timeout = 9000) {
  await page.waitForFunction(
    () => !document.querySelector('.toast-stack') || document.querySelector('.toast-stack').children.length === 0,
    null,
    { timeout },
  ).catch(() => {});
}

try {
  app = await electron.launch({
    args: ['.', `--user-data-dir=${userDataDir}`],
    cwd: projectRoot,
    timeout: 60_000,
    env: appEnv,
  });
  page = await app.firstWindow({ timeout: 60_000 });
  page.on('console', (message) => { if (message.type() === 'error') logs.push(`console: ${message.text()}`); });
  page.on('pageerror', (error) => logs.push(`pageerror: ${error.message}`));
  await page.waitForLoadState('domcontentloaded');
  await page.waitForSelector('.app', { timeout: 20_000 });
  await page.waitForSelector('text=用示例书体验', { timeout: 20_000 });
  await page.getByRole('button', { name: '用示例书体验' }).click();
  await page.waitForSelector('.editor-textarea', { timeout: 20_000 });
  const bookFolder = findBookFolder();
  assert.ok(bookFolder, '示例书应写入临时书库');
  const migrated = await page.evaluate(async () => {
    const current = await window.mojian.settings.get();
    return window.mojian.settings.save({
      settings: {
        ...current.settings,
        image: { ...current.settings.image, provider: 'pollinations' },
      },
    });
  });
  assert.equal(migrated.settings.image.provider, 'agnes', '旧 Pollinations 设置应在 1.5.0 自动迁移为 Agnes AI');

  // 默认来源必须是 Agnes AI；未保存免费 Key 时提示去设置，而不是自动改用其他厂商。
  await page.locator('.rail-btn').filter({ hasText: '设定档案' }).click();
  await page.waitForSelector('.archives-view');
  await page.getByRole('tab', { name: /角色档案/ }).click();
  await page.locator('.archive-run').click();
  await page.waitForFunction(() => document.querySelectorAll('.character-card').length >= 2, null, { timeout: 15_000 });
  await page.locator('.portrait-workbench-bar').getByRole('button', { name: /绘制人设图/ }).click();
  await page.waitForSelector('.portrait-studio-dialog');
  assert.match(await page.locator('.portrait-engine-copy strong').innerText(), /Agnes 免费绘画尚未就绪/);
  assert.equal(await page.locator('.portrait-studio-actions .btn-primary').isDisabled(), true, '缺少 Agnes Key 时不应允许绘制');
  await page.getByRole('button', { name: '关闭人设图绘制' }).click();
  await page.waitForSelector('.portrait-studio-dialog', { state: 'detached' });

  // 设置页默认选中 Agnes；保存免费 Key、模型与画幅设置。
  await page.locator('.rail-btn').filter({ hasText: '设置' }).click();
  await page.waitForSelector('.settings-view');
  assert.equal(await page.getByRole('radio', { name: /Agnes AI 免费绘画/ }).getAttribute('aria-checked'), 'true', 'Agnes AI 应是默认免费绘画来源');
  assert.equal(await page.getByRole('radio', { name: /专业图像 API/ }).getAttribute('aria-checked'), 'false');
  await page.getByLabel('Agnes 输出档位').selectOption('1K');
  await page.getByLabel('Agnes 画面比例').selectOption('2:3');
  await page.getByLabel('Agnes API 密钥').fill('feature-agnes-free-key');
  await page.getByRole('button', { name: '保存设置' }).click();
  await page.waitForSelector('.all-saved', { timeout: 10_000 });
  await page.waitForSelector('text=Agnes 免费 API Key 已保存在本机', { timeout: 5000 });
  const savedSettings = await waitFile(
    path.join(dataDir, 'settings.json'),
    (value) => value.image.provider === 'agnes' && value.image.agnesSize === '1K' && value.image.agnesRatio === '2:3',
  );
  assert.equal(savedSettings.image.agnesModel, 'agnes-image-2.5-flash');
  assert.equal(savedSettings.image.size, '1024x1536', 'Agnes 设置不应覆盖专业 API 的尺寸字段');
  const secrets = JSON.parse(fs.readFileSync(path.join(dataDir, 'secrets.json'), 'utf8'));
  assert.ok(secrets.agnesKey && secrets.agnesKey.length > 20, 'Agnes 免费密钥应加密保存');
  assert.equal(JSON.stringify(secrets).includes('feature-agnes-free-key'), false, 'Agnes 密钥不应明文落盘');
  const flagsAfterAgnes = await page.evaluate(() => window.mojian.settings.get());
  assert.equal(flagsAfterAgnes.agnesKeySet, true);
  assert.equal(flagsAfterAgnes.imageKeySet, false);
  await page.locator('.portrait-settings').scrollIntoViewIfNeeded();
  await waitToastsGone();
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(shotsDir, 'agnes-settings.png') });

  // 回到角色档案，用默认免费 Agnes 走完整绘制 IPC。
  await page.locator('.rail-btn').filter({ hasText: '设定档案' }).click();
  await page.waitForSelector('.archives-view');
  await page.getByRole('tab', { name: /角色档案/ }).click();
  await page.waitForFunction(() => document.querySelectorAll('.character-card').length >= 2, null, { timeout: 15_000 });
  await page.locator('.portrait-workbench-bar').getByRole('button', { name: /绘制人设图/ }).click();
  await page.waitForSelector('.portrait-studio-dialog');
  assert.match(await page.locator('.portrait-engine-copy strong').innerText(), /Agnes AI 免费绘画 · agnes-image-2\.5-flash/);
  await page.getByRole('checkbox', { name: /选择.*沈砚舟.*绘制人设图/ }).check();
  await waitToastsGone();
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(shotsDir, 'agnes-portrait-studio.png') });
  await page.getByRole('button', { name: /绘制所选/ }).click();
  await page.waitForFunction(
    () => [...document.querySelectorAll('.portrait-pick-row')].some((row) => (
      row.textContent.includes('沈砚舟') && row.querySelector('.portrait-pick-thumb.has-image')
    )),
    null,
    { timeout: 30_000 },
  );
  await page.waitForFunction(() => !document.querySelector('.portrait-progress'), null, { timeout: 20_000 });
  assert.equal(requests.length, 1, '应只向模拟 Agnes 接口发送一次图像请求');
  const agnesRequest = requests[0].body;
  assert.equal(agnesRequest.model, 'agnes-image-2.5-flash');
  assert.equal(agnesRequest.size, '1K');
  assert.equal(agnesRequest.ratio, '2:3');
  assert.equal(agnesRequest.return_base64, true, '应要求 Agnes 直接返回 Base64，避免二次下载');
  assert.equal(requests[0].headers.authorization, 'Bearer feature-agnes-free-key');
  assert.match(agnesRequest.prompt, /Masterpiece 2D Japanese anime illustration for a mature seinen-style key visual/);
  for (const field of ['年龄：二十四岁', '性别：男', '职业：守夜人', '外貌：他身形清瘦，常穿一件洗得发白的玄色长衫，左眉尾有一道旧疤。']) {
    assert.ok(agnesRequest.prompt.includes(field), `Agnes 请求应包含完整人物卡字段：${field}`);
  }
  const afterAgnes = await waitFile(
    path.join(bookFolder, '.mojian', 'workspace.json'),
    (workspace) => workspace.archives.characters?.data?.characters?.some((character) => character.name === '沈砚舟' && character.portrait?.fileName),
  );
  const shen = afterAgnes.archives.characters.data.characters.find((character) => character.name === '沈砚舟');
  assert.equal(shen.portrait.provider, 'agnes');
  assert.equal(shen.portrait.model, 'agnes-image-2.5-flash');
  assert.ok(shen.portrait.prompt.includes('职业：守夜人'));
  assert.ok(fs.existsSync(path.join(bookFolder, '.mojian', 'portraits', shen.portrait.fileName)), 'Agnes 人设图应落盘');
  await page.getByRole('button', { name: '关闭人设图绘制' }).click();
  await page.waitForSelector('.portrait-studio-dialog', { state: 'detached' });

  // 切换到专业 OpenAI 兼容图像 API：两套密钥互不覆盖。
  await page.locator('.rail-btn').filter({ hasText: '设置' }).click();
  await page.waitForSelector('.settings-view');
  await page.getByRole('radio', { name: /专业图像 API/ }).click();
  await page.getByLabel('绘画 Base URL').fill(`${mockUrl}/v1`);
  await page.getByLabel('绘画模型').fill('professional-mock-image');
  await page.getByLabel('绘画 API 密钥').fill('feature-professional-key');
  await page.getByRole('button', { name: '保存设置' }).click();
  await page.waitForSelector('.all-saved', { timeout: 10_000 });
  const switched = await waitFile(
    path.join(dataDir, 'settings.json'),
    (value) => value.image.provider === 'openai' && value.image.model === 'professional-mock-image',
  );
  assert.equal(switched.image.agnesSize, '1K', '切换专业 API 不应丢掉 Agnes 设置');
  assert.equal(switched.image.agnesRatio, '2:3');
  const dualSecrets = JSON.parse(fs.readFileSync(path.join(dataDir, 'secrets.json'), 'utf8'));
  assert.ok(dualSecrets.agnesKey && dualSecrets.imageKey, 'Agnes 与专业图像 API 应各保留独立密钥');
  assert.equal(JSON.stringify(dualSecrets).includes('feature-agnes-free-key'), false);
  assert.equal(JSON.stringify(dualSecrets).includes('feature-professional-key'), false);
  const flagsAfterSwitch = await page.evaluate(() => window.mojian.settings.get());
  assert.equal(flagsAfterSwitch.agnesKeySet, true);
  assert.equal(flagsAfterSwitch.imageKeySet, true);

  // 直接调用已选专业接口，确认不是只改了设置文本。
  const customPortrait = await page.evaluate(async () => {
    const [book] = await window.mojian.library.listBooks();
    return window.mojian.portrait.generate({
      bookId: book.id,
      characterId: 'professional-portrait-check',
      prompt: 'Professional API portrait check: a calm anime watchman.',
      size: '768x1152',
    });
  });
  assert.equal(customPortrait.provider, 'openai');
  assert.equal(customPortrait.model, 'professional-mock-image');
  assert.equal(requests.length, 2);
  assert.equal(requests[1].headers.authorization, 'Bearer feature-professional-key');
  assert.equal(requests[1].body.model, 'professional-mock-image');
  assert.equal(requests[1].body.size, '768x1152');

  assert.deepEqual(logs, [], `渲染进程出现错误：${logs.join('\n')}`);
  console.log('AGNES FREE + PROFESSIONAL API E2E PASS');
  console.log(`book: ${bookFolder}`);
} finally {
  try { await app?.close(); } catch { /* 退出清理 */ }
  await new Promise((resolve) => server.close(resolve));
  try { fs.rmSync(tempRoot, { recursive: true, force: true }); } catch { /* Windows 可能暂时占用用户数据目录 */ }
}

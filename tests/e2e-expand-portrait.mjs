import { _electron as electron } from 'playwright-core';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { SAMPLE_BOOK } = require('../electron/sample.cjs');
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..');
const shotsDir = path.join(projectRoot, 'test-output');
fs.mkdirSync(shotsDir, { recursive: true });

const portraitFixtures = {
  shen: fs.readFileSync(path.join(__dirname, 'fixtures', 'portraits', 'shen-yanzhou.jpg')).toString('base64'),
  lin: fs.readFileSync(path.join(__dirname, 'fixtures', 'portraits', 'lin-wantang.jpg')).toString('base64'),
};

const expansionDraft = [
  '海雾起来的时候，长夜渡口的灯不能灭。',
  '',
  '【这段是多余的扩写，应当在裁剪时删去。】',
  '',
  '沈砚舟站在栈桥尽头，指腹缓缓摩挲着旧灯的铁皮边缘。雾气一层层漫上来，像有人把夜色轻轻折起，潮声在脚边来回。',
  '',
  '林晚棠提着药箱走近，木簪上的细碎晨光一闪。她没有急着开口，只把披风拢紧了些，目光落在渡灯跳动的火苗上。',
].join('\n');

const defaultAnimePrefix = '日系动漫、清新、赛璐璐风格、动态模糊';
const defaultSemiPrefix = '日系半厚涂、清新、细腻笔触、动态模糊';
const customSemiPrefix = '日系半厚涂、清新、胶片质感、动态模糊';

const requests = [];
const server = http.createServer(async (req, res) => {
  let raw = '';
  for await (const chunk of req) raw += chunk;
  let body = {};
  try {
    body = JSON.parse(raw || '{}');
  } catch {
    body = {};
  }
  if (req.url === '/v1/images/generations') {
    const prompt = String(body.prompt || '');
    requests.push({ kind: 'image', path: req.url, body, prompt });
    const fixture = prompt.includes('沈砚舟') ? portraitFixtures.shen : portraitFixtures.lin;
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({
      created: Math.floor(Date.now() / 1000),
      model: body.model || 'mock-image',
      data: [{ b64_json: fixture }],
    }));
    return;
  }
  const system = body.messages?.find((message) => message.role === 'system')?.content || '';
  const user = body.messages?.find((message) => message.role === 'user')?.content || '';
  requests.push({ kind: 'chat', path: req.url, system, user, body });
  const content = system.includes('扩写编辑') ? expansionDraft : '连接成功';
  res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify({
    id: 'feature-mock',
    object: 'chat.completion',
    created: Math.floor(Date.now() / 1000),
    model: body.model || 'mock-model',
    choices: [{ index: 0, message: { role: 'assistant', content }, finish_reason: 'stop' }],
    usage: { prompt_tokens: 100, completion_tokens: 50, total_tokens: 150 },
  }));
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const baseUrl = `http://127.0.0.1:${server.address().port}`;

const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'ashita-features-'));
const dataDir = path.join(tempRoot, 'data');
const libraryDir = path.join(tempRoot, 'library');
const userDataDir = path.join(tempRoot, 'user-data');
const expansionTempDir = path.join(os.tmpdir(), 'AshitaWriter', 'expansion');
fs.mkdirSync(dataDir, { recursive: true });
fs.mkdirSync(libraryDir, { recursive: true });
const logs = [];

const launchEnv = {
  ...process.env,
  ASHITA_DATA_DIR: dataDir,
  ASHITA_LIBRARY_DIR: libraryDir,
  ASHITA_E2E: '1',
  ASHITA_DISABLE_NOTIFICATIONS: '1',
};

let app;
let page;
function watch(target) {
  target.on('console', (message) => {
    if (message.type() === 'error') logs.push(`console: ${message.text()}`);
  });
  target.on('pageerror', (error) => logs.push(`pageerror: ${error.message}`));
}

async function launchApp() {
  app = await electron.launch({
    args: ['.', `--user-data-dir=${userDataDir}`],
    cwd: projectRoot,
    timeout: 60_000,
    env: launchEnv,
  });
  page = await app.firstWindow({ timeout: 60_000 });
  watch(page);
  await page.waitForLoadState('domcontentloaded');
  await page.waitForSelector('.app', { timeout: 20_000 });
  await page.waitForSelector('.editor-textarea, .welcome-view', { timeout: 20_000 });
}

async function screenshot(name) {
  await page.waitForFunction(
    () => !document.querySelector('.toast-stack') || document.querySelector('.toast-stack').children.length === 0,
    null,
    { timeout: 8000 },
  ).catch(() => {});
  await page.evaluate(() => {
    const area = document.querySelector('.main-area');
    if (area) area.scrollTop = 0;
  });
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(shotsDir, name) });
}

async function waitToastsGone() {
  await page.waitForFunction(
    () => !document.querySelector('.toast-stack') || document.querySelector('.toast-stack').children.length === 0,
    null,
    { timeout: 9000 },
  ).catch(() => {});
}

function findBookFolder(title) {
  for (const entry of fs.readdirSync(libraryDir, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name.startsWith('.')) continue;
    const folder = path.join(libraryDir, entry.name);
    const manifestFile = path.join(folder, 'book.json');
    if (!fs.existsSync(manifestFile)) continue;
    if (JSON.parse(fs.readFileSync(manifestFile, 'utf8')).title === title) return folder;
  }
  return null;
}

function readWorkspace(folder) {
  return JSON.parse(fs.readFileSync(path.join(folder, '.mojian', 'workspace.json'), 'utf8'));
}

async function waitWorkspace(folder, predicate, timeout = 6000) {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    try {
      const workspaceNow = readWorkspace(folder);
      if (predicate(workspaceNow)) return workspaceNow;
    } catch {
      // 工作区文件可能正在原子替换。
    }
    await new Promise((resolve) => setTimeout(resolve, 80));
  }
  throw new Error('等待工作区写入超时');
}

async function waitUntil(predicate, timeout = 10_000, message = '等待条件超时') {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    if (await predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, 80));
  }
  throw new Error(message);
}

async function waitFileContent(file, expected, timeout = 6000) {
  await waitUntil(
    () => fs.existsSync(file) && fs.readFileSync(file, 'utf8') === expected,
    timeout,
    `等待临时稿写入超时：${path.basename(file)}`,
  );
}

async function waitFileGone(file, timeout = 6000) {
  await waitUntil(() => !fs.existsSync(file), timeout, `临时稿应在保存后删除：${path.basename(file)}`);
}

async function selectText(textarea, start, end) {
  await textarea.evaluate((element, range) => {
    element.focus();
    element.setSelectionRange(range.start, range.end);
    element.dispatchEvent(new Event('select', { bubbles: true }));
    document.dispatchEvent(new Event('selectionchange'));
  }, { start, end });
  await page.waitForTimeout(120);
}

async function waitTrimToolsEnabled() {
  await page.waitForFunction(() => {
    const buttons = [...document.querySelectorAll('.expand-tools-card .expand-tool-grid button')];
    return buttons.length >= 2 && !buttons[0].disabled && !buttons[1].disabled;
  }, null, { timeout: 4000 });
}

try {
  await launchApp();

  /* ---------------------------------------------------------------------- */
  /* 1. 配置文本 AI 与绘画接口（模拟服务）                                     */
  /* ---------------------------------------------------------------------- */
  await page.getByRole('button', { name: '用示例书体验' }).click();
  await page.waitForSelector('.editor-textarea', { timeout: 20_000 });
  const bookFolder = findBookFolder('雾港守夜人');
  assert.ok(bookFolder, '示例书文件夹应存在');
  const originalFirstChapter = SAMPLE_BOOK.volumes[0].chapters[0];
  const originalChapterFile = path.join(bookFolder, '卷01_第一卷 雾港来客', '第001章_雾里的渡灯.md');
  assert.equal(fs.readFileSync(originalChapterFile, 'utf8'), originalFirstChapter.content);

  await page.locator('.rail-btn').filter({ hasText: '设置' }).click();
  await page.waitForSelector('.settings-view');
  await page.locator('input[placeholder="https://api.example.com/v1"]').fill(`${baseUrl}/v1`);
  await page.locator('input[placeholder="例如：deepseek-chat"]').fill('mock-model');
  await page.locator('input[placeholder="粘贴你的 API 密钥"]').fill('feature-text-key');
  await page.getByRole('radio', { name: /专业图像 API/ }).click();
  await page.getByLabel('绘画 Base URL').fill(`${baseUrl}/v1`);
  await page.getByLabel('绘画模型').fill('mock-image');
  await page.getByLabel('绘画 API 密钥').fill('feature-image-key');
  await page.getByLabel('人设图尺寸').selectOption('768x1152');
  const settingsAnimePrefix = page.getByLabel('日系动漫插画（成熟二次元）前置提示词');
  const settingsSemiPrefix = page.getByLabel('日系半厚涂前置提示词');
  assert.equal(await settingsAnimePrefix.inputValue(), defaultAnimePrefix, '日系动漫前置提示词应有指定默认值');
  assert.equal(await settingsSemiPrefix.inputValue(), defaultSemiPrefix);
  await settingsSemiPrefix.fill(customSemiPrefix);
  await page.getByRole('button', { name: '保存设置' }).click();
  await page.waitForSelector('.all-saved', { timeout: 10_000 });
  await page.waitForSelector('text=绘画 API 密钥已保存在本机', { timeout: 5000 });
  const savedSettings = JSON.parse(fs.readFileSync(path.join(dataDir, 'settings.json'), 'utf8'));
  assert.equal(savedSettings.image.provider, 'openai');
  assert.equal(savedSettings.image.baseUrl, `${baseUrl}/v1`);
  assert.equal(savedSettings.image.model, 'mock-image');
  assert.equal(savedSettings.image.size, '768x1152');
  assert.equal(savedSettings.image.prefixPrompts.anime, defaultAnimePrefix);
  assert.equal(savedSettings.image.prefixPrompts.semi, customSemiPrefix);
  const secretsText = fs.readFileSync(path.join(dataDir, 'secrets.json'), 'utf8');
  assert.equal(secretsText.includes('feature-image-key'), false, '绘画密钥不能明文落盘');
  const secrets = JSON.parse(secretsText);
  assert.ok(secrets.imageKey && secrets.imageKey.length > 20, '绘画密钥应加密保存');
  assert.ok(secrets.apiKey && secrets.apiKey.length > 20, '文本密钥应加密保存');
  const portraitSettingsCard = page.locator('.portrait-settings');
  await portraitSettingsCard.scrollIntoViewIfNeeded();
  await waitToastsGone();
  await page.waitForTimeout(200);
  await portraitSettingsCard.screenshot({ path: path.join(shotsDir, '26-settings-portrait.png') });

  /* ---------------------------------------------------------------------- */
  /* 2. AI 扩写：输入 → 字数 → 提示词 → 完成 → 裁剪 → 保存到书库                  */
  /* ---------------------------------------------------------------------- */
  await page.locator('.rail-btn').filter({ hasText: 'AI 扩写' }).click();
  await page.waitForSelector('.expand-view');
  assert.equal(await page.locator('.expand-step').count(), 6, '应明确显示六个扩写步骤');
  await page.waitForFunction(
    () => document.querySelector('.expand-temp-note')?.getAttribute('data-temp-file')?.startsWith('expansion-'),
    null,
    { timeout: 6000 },
  );
  const tempFile = path.join(expansionTempDir, await page.locator('.expand-temp-note').getAttribute('data-temp-file'));
  assert.ok(fs.existsSync(tempFile), '进入 AI 扩写应先创建临时文件');
  assert.equal(fs.readFileSync(tempFile, 'utf8'), '', '临时文件初始必须为空白');
  assert.equal(await page.locator('.expand-source-input').inputValue(), '', '不应自动载入当前章节正文');
  const targetInput = page.getByRole('spinbutton', { name: '扩写字数' });
  assert.equal(await targetInput.getAttribute('max'), '6000', '扩写字数上限应为 6000');
  const quickTargetText = await page.locator('.expand-quick-targets').innerText();
  assert.match(quickTargetText, /5000/);
  assert.match(quickTargetText, /6000/);
  await waitToastsGone();
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(shotsDir, '21a-expand-blank.png') });
  const chapterSelect = page.getByLabel('选择要载入的章节');
  const chapterOptions = await chapterSelect.locator('option').allTextContents();
  const firstOption = chapterOptions.find((text) => text.includes('第1章 雾里的渡灯'));
  assert.ok(firstOption, '章节列表应包含当前书稿的章节');
  await chapterSelect.selectOption({ label: firstOption });
  await page.getByRole('button', { name: /载入所选章节/ }).click();
  assert.equal(await page.locator('.expand-source-input').inputValue(), originalFirstChapter.content, '作者选定章节后才载入原文');
  await page.locator('.expand-quick-targets').getByRole('button', { name: '500', exact: true }).click();
  assert.equal(await targetInput.inputValue(), '500');
  await page.getByLabel('扩写提示词').fill('重点扩写雨夜渡口的灯光与人物神态，不改变原有情节。');
  assert.equal(await page.locator('.expand-tendencies .target-chip.active').count(), 0, '自定义提示词后不误标为预设');
  await screenshot('21-expand-setup.png');
  await page.getByRole('button', { name: /完成扩写/ }).click();
  await page.waitForSelector('.expand-draft-input', { timeout: 20_000 });
  assert.equal(await page.locator('.expand-draft-input').inputValue(), expansionDraft);
  await waitFileContent(tempFile, expansionDraft, 8000);
  assert.match(await page.locator('.expand-step.active').innerText(), /裁剪校对/);
  const expandRequest = requests.filter((item) => item.kind === 'chat' && item.system.includes('扩写编辑')).at(-1);
  assert.ok(expandRequest, '应调用 AI 扩写接口');
  assert.ok(expandRequest.user.includes(originalFirstChapter.content), '扩写请求应包含原文');
  assert.ok(expandRequest.user.includes('约 500 字'), '扩写请求应包含目标字数');
  assert.ok(expandRequest.user.includes('重点扩写雨夜渡口的灯光与人物神态，不改变原有情节。'), '扩写请求应包含作者提示词');
  assert.ok(expandRequest.body.max_tokens >= 2048, '扩写应为目标字数预留输出额度');

  // 删除选区 → 撤销 → 只保留选区 → 手动校对。
  const junk = '【这段是多余的扩写，应当在裁剪时删去。】';
  const junkStart = expansionDraft.indexOf(junk);
  const draftInput = page.locator('.expand-draft-input');
  await selectText(draftInput, junkStart, junkStart + junk.length);
  await waitTrimToolsEnabled();
  await page.getByRole('button', { name: '删除选中' }).click();
  const afterDelete = await draftInput.inputValue();
  assert.equal(afterDelete.includes(junk), false, '删除选区后不应再有冗余片段');
  assert.ok(afterDelete.includes('沈砚舟站在栈桥尽头'));
  await page.getByRole('button', { name: '撤销裁剪' }).click();
  assert.equal(await draftInput.inputValue(), expansionDraft, '撤销裁剪应恢复上一步');

  const curatedStart = expansionDraft.indexOf('沈砚舟站在栈桥尽头');
  await selectText(draftInput, curatedStart, expansionDraft.length);
  await waitTrimToolsEnabled();
  await page.getByRole('button', { name: '只保留选中' }).click();
  const kept = await draftInput.inputValue();
  assert.equal(kept, expansionDraft.slice(curatedStart), '只保留选中应裁掉选区之外的文字');
  assert.match(await page.locator('.expand-selection-note').innerText(), /当前选区/, '裁剪后应显示选区信息');
  const curated = `${kept}\n\n作者校对补记：灯火照见两个人的影子。`;
  await draftInput.fill(curated);
  await waitFileContent(tempFile, curated, 6000);
  assert.match(await page.locator('.expand-counter-row').last().innerText(), /完成稿/);
  await screenshot('22-expand-trim.png');

  await page.locator('.expand-save-card input[type="text"]').fill('雾里的渡灯 · 扩写校对稿');
  const chapterTitle = page.locator('.chapter-title');
  await page.getByRole('button', { name: '保存到书库' }).click();
  await chapterTitle.waitFor({ timeout: 20_000 });
  await waitFileGone(tempFile, 6000);
  assert.match(await chapterTitle.innerText(), /第4章 雾里的渡灯 · 扩写校对稿/);
  await page.waitForFunction(
    (expected) => document.querySelector('.editor-textarea')?.value === expected,
    curated,
    { timeout: 15_000 },
  );
  assert.equal(fs.readFileSync(originalChapterFile, 'utf8'), originalFirstChapter.content, '保存新章节后原章节必须保持不变');
  const bookManifest = JSON.parse(fs.readFileSync(path.join(bookFolder, 'book.json'), 'utf8'));
  const newChapter = bookManifest.volumes.flatMap((volume) => volume.chapters.map((chapter) => ({ ...chapter, volume })))
    .find((chapter) => chapter.title === '雾里的渡灯 · 扩写校对稿');
  assert.ok(newChapter, '新章节应写入 book.json');
  assert.equal(newChapter.number, 4);
  const newChapterFile = path.join(bookFolder, newChapter.volume.folderName, newChapter.fileName);
  assert.equal(fs.readFileSync(newChapterFile, 'utf8'), curated, '扩写裁剪结果应真实保存到书库文件');
  assert.equal(newChapter.wordCount > 0, true);

  /* ---------------------------------------------------------------------- */
  /* 3. 角色人设图：选择角色、生成、写入工作区并显示在角色卡上                    */
  /* ---------------------------------------------------------------------- */
  await page.locator('.rail-btn').filter({ hasText: '设定档案' }).click();
  await page.waitForSelector('.archives-view');
  await page.getByRole('tab', { name: /角色档案/ }).click();
  await page.locator('.archive-run').click();
  await page.waitForFunction(() => document.querySelectorAll('.character-card').length >= 2, null, { timeout: 15_000 });
  assert.equal(await page.locator('.portrait-workbench-bar').isVisible(), true, '角色档案应有绘制人设图按钮');
  await page.locator('.portrait-workbench-bar').getByRole('button', { name: /绘制人设图/ }).click();
  await page.waitForSelector('.portrait-studio-dialog');
  assert.match(await page.locator('.portrait-engine-copy strong').innerText(), /专业图像 API · mock-image/);
  await page.getByRole('checkbox', { name: /选择.*沈砚舟.*绘制人设图/ }).check();
  await page.getByRole('checkbox', { name: /选择.*林晚棠.*绘制人设图/ }).check();
  assert.equal(await page.locator('.portrait-pick-row.selected').count(), 2);
  const dialogPrefixInput = page.getByLabel('人设图前置提示词');
  assert.equal(await dialogPrefixInput.inputValue(), defaultAnimePrefix, '绘画弹窗应带出当前画风的前置提示词');
  await page.getByLabel('人设图画风').selectOption('semi');
  assert.equal(await dialogPrefixInput.inputValue(), customSemiPrefix, '切换画风应带出该画风配置的前置提示词');
  await page.getByLabel('人设图补充要求').fill('柔和的晨光，人物居中构图');
  await page.waitForFunction(
    ({ prefix }) => {
      const preview = document.querySelector('.portrait-prompt-preview pre')?.textContent || '';
      return preview.startsWith(prefix) && preview.includes('【人物卡设定') && preview.includes('【作者补充要求】');
    },
    { prefix: customSemiPrefix },
    { timeout: 4000 },
  );
  await waitToastsGone();
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(shotsDir, '24-portrait-studio.png') });
  await page.getByRole('button', { name: /绘制所选/ }).click();
  await page.waitForFunction(
    () => document.querySelectorAll('.portrait-pick-thumb.has-image').length === 2,
    null,
    { timeout: 30_000 },
  );
  await page.waitForFunction(
    () => !document.querySelector('.portrait-progress'),
    null,
    { timeout: 15_000 },
  );
  const imageRequests = requests.filter((item) => item.kind === 'image');
  assert.equal(imageRequests.length, 2, '两位角色应各发送一次图像请求');
  for (const name of ['沈砚舟', '林晚棠']) {
    const request = imageRequests.find((item) => item.prompt.includes(name));
    assert.ok(request, `${name} 应有绘画请求`);
    assert.equal(request.body.model, 'mock-image');
    assert.equal(request.body.size, '768x1152');
    assert.ok(request.prompt.startsWith(customSemiPrefix), '配置的画风前置提示词应位于人设图提示词最前面');
    assert.ok(request.prompt.includes('柔和的晨光，人物居中构图'), '补充要求应进入绘画提示词');
    assert.ok(request.prompt.includes('semi-realistic anime'), '选择的画风应进入绘画提示词');
  }
  await screenshot('25-portrait-studio-generated.png');
  await page.getByRole('button', { name: '关闭人设图绘制' }).click();
  await page.waitForSelector('.portrait-studio-dialog', { state: 'detached' });
  await page.waitForFunction(
    () => document.querySelectorAll('.character-portrait-frame').length === 2
      && [...document.querySelectorAll('.character-portrait-frame img')].every((img) => img.complete && img.naturalWidth > 0),
    null,
    { timeout: 15_000 },
  );
  assert.equal(await page.locator('.character-card.has-portrait').count(), 2);
  await screenshot('23-characters-portraits.png');
  await page.locator('.character-grid').scrollIntoViewIfNeeded();
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(shotsDir, '23b-characters-portraits-cards.png') });

  const workspaceAfterPortraits = await waitWorkspace(
    bookFolder,
    (workspaceNow) => workspaceNow.archives.characters?.data?.characters?.every((character) => character.portrait?.fileName),
  );
  const savedCharacters = workspaceAfterPortraits.archives.characters.data.characters;
  assert.equal(savedCharacters.length, 2);
  for (const character of savedCharacters) {
    assert.ok(character.id, `${character.name} 应保存稳定编号`);
    assert.ok(character.portrait?.fileName, `${character.name} 应保存人设图引用`);
    assert.equal(character.portrait.provider, 'openai');
    assert.equal(character.portrait.model, 'mock-image');
    assert.ok(character.portrait.prompt.startsWith(customSemiPrefix));
    assert.match(character.portrait.prompt, /【人物卡设定/);
    const sentRequest = imageRequests.find((item) => item.prompt.includes(character.name));
    assert.ok(sentRequest, `${character.name} 应有对应的图像请求`);
    for (const [label, value] of [
      ['年龄', character.age],
      ['性别', character.gender],
      ['职业', character.occupation],
      ['外貌', character.appearance],
    ]) {
      assert.ok(value && value !== '未提及', `${character.name} 的人物卡字段应有效：${label}`);
      assert.ok(
        sentRequest.prompt.includes(`${label}：${value}`),
        `${character.name} 的人设图请求缺少人物卡${label}：${value}`,
      );
      assert.ok(character.portrait.prompt.includes(`${label}：${value}`));
    }
    const portraitFile = path.join(bookFolder, '.mojian', 'portraits', character.portrait.fileName);
    assert.ok(fs.existsSync(portraitFile), '人设图文件应写入书籍隐藏目录');
    const bytes = fs.readFileSync(portraitFile);
    assert.deepEqual([...bytes.subarray(0, 3)], [0xff, 0xd8, 0xff], '保存的应是 JPEG 图片');
    assert.ok(bytes.length > 5000);
  }
  assert.match(savedCharacters.find((item) => item.name === '沈砚舟').portrait.prompt, /守夜人/);
  assert.match(savedCharacters.find((item) => item.name === '林晚棠').portrait.prompt, /木簪/);

  // 查看大图并确认重绘入口。
  await page.locator('.character-portrait-frame').first().click();
  await page.waitForSelector('.portrait-lightbox');
  await page.waitForFunction(
    () => document.querySelector('.portrait-lightbox-image img')?.naturalWidth > 0,
    null,
    { timeout: 8000 },
  );
  assert.match(await page.locator('.portrait-lightbox-info').innerText(), /重绘这张人设图/);
  assert.match(await page.locator('.portrait-lightbox-meta').innerText(), /mock-image/);
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(shotsDir, '27-portrait-lightbox.png') });

  // 从大图进入修复后的“重新绘画”：预选该角色，生成第二张并覆盖同一角色的人设图。
  const redrawnName = (await page.locator('.character-card .character-name').first().innerText()).trim();
  const previousPortrait = savedCharacters.find((item) => item.name === redrawnName)?.portrait;
  assert.ok(previousPortrait?.createdAt);
  const imageRequestCountBeforeRedraw = requests.filter((item) => item.kind === 'image').length;
  await page.getByRole('button', { name: '重绘这张人设图' }).click();
  await page.waitForSelector('.portrait-studio-dialog');
  assert.equal(await page.locator('.portrait-pick-row input[type="checkbox"]:checked').count(), 1, '从大图进入重绘应预选该角色');
  assert.match(await page.locator('.portrait-studio-actions .btn-primary').innerText(), /重新绘制（1）/, '已有画像时应明确显示重新绘制');
  assert.equal(await page.getByLabel('人设图前置提示词').inputValue(), defaultAnimePrefix);
  await page.getByLabel('人设图补充要求').fill('新的重绘要求：微笑，抬手拨开雾。');
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(shotsDir, '28-portrait-redraw.png') });
  await page.getByRole('button', { name: /重新绘制/ }).click();
  await waitUntil(
    () => requests.filter((item) => item.kind === 'image').length === imageRequestCountBeforeRedraw + 1,
    20_000,
    '重绘请求未发送到绘画接口',
  );
  const redrawnWorkspace = await waitWorkspace(
    bookFolder,
    (workspaceNow) => workspaceNow.archives.characters.data.characters.some((character) => (
      character.name === redrawnName && character.portrait?.prompt.includes('新的重绘要求')
    )),
    10_000,
  );
  const redrawnCharacter = redrawnWorkspace.archives.characters.data.characters.find((character) => character.name === redrawnName);
  assert.notEqual(redrawnCharacter.portrait.createdAt, previousPortrait.createdAt, '重绘成功后应更新人设图时间');
  const redrawRequest = requests.filter((item) => item.kind === 'image').at(-1);
  assert.ok(redrawRequest.prompt.includes(redrawnName), '重绘请求应对应被重新选择的角色');
  assert.ok(redrawRequest.prompt.startsWith(defaultAnimePrefix), '重绘弹窗应使用默认日系动漫前置提示词');
  assert.ok(redrawRequest.prompt.includes('新的重绘要求：微笑，抬手拨开雾。'));
  await page.waitForFunction(() => !document.querySelector('.portrait-progress'), null, { timeout: 15_000 });
  await page.getByRole('button', { name: '关闭人设图绘制' }).click();
  await page.waitForSelector('.portrait-studio-dialog', { state: 'detached' });

  // 再次本地扫描：同名角色的人设图不被清掉。
  await page.locator('.archive-run').click();
  await page.waitForFunction(() => document.querySelector('.archive-run')?.disabled === true, null, { timeout: 5000 }).catch(() => {});
  await page.waitForFunction(() => document.querySelector('.archive-run')?.disabled === false, null, { timeout: 15_000 });
  await page.waitForFunction(
    () => document.querySelectorAll('.character-portrait-frame').length === 2,
    null,
    { timeout: 8000 },
  );
  const afterRescan = await waitWorkspace(
    bookFolder,
    (workspaceNow) => workspaceNow.archives.characters?.data?.characters?.every((character) => character.portrait?.fileName)
      && workspaceNow.archives.characters?.mode === 'local',
  );
  for (const character of afterRescan.archives.characters.data.characters) {
    assert.ok(character.portrait?.fileName, '重新扫描后应保留人设图');
  }

  /* ---------------------------------------------------------------------- */
  /* 4. 重启应用：扩写章节与人设图仍然保留                                      */
  /* ---------------------------------------------------------------------- */
  await app.close();
  app = null;
  await launchApp();
  const books = await page.evaluate(() => window.mojian.library.listBooks());
  assert.equal(books[0].chapterCount, 4, '重启后应仍有四章（原三章 + 扩写新章）');
  await page.locator('.rail-btn').filter({ hasText: '设置' }).click();
  await page.waitForSelector('.settings-view');
  assert.equal(await page.getByLabel('日系动漫插画（成熟二次元）前置提示词').inputValue(), defaultAnimePrefix, '重启后日系动漫前置提示词应保留默认值');
  assert.equal(await page.getByLabel('日系半厚涂前置提示词').inputValue(), customSemiPrefix, '重启后自定义前置提示词应保留');
  await page.locator('.rail-btn').filter({ hasText: '设定档案' }).click();
  await page.waitForSelector('.archives-view');
  await page.getByRole('tab', { name: /角色档案/ }).click();
  await page.waitForFunction(
    () => document.querySelectorAll('.character-portrait-frame img').length === 2
      && [...document.querySelectorAll('.character-portrait-frame img')].every((img) => img.complete && img.naturalWidth > 0),
    null,
    { timeout: 15_000 },
  );
  assert.equal(await page.locator('.character-card.has-portrait').count(), 2);
  assert.equal(await page.locator('.character-portrait-frame img').first().getAttribute('src').then((src) => src.startsWith('data:image/jpeg;base64,')), true);

  assert.deepEqual(logs, [], `新功能测试出现渲染错误：\n${logs.join('\n')}`);
  console.log('EXPAND & PORTRAIT E2E PASS');
  console.log(`screenshots: ${shotsDir}`);
  console.log(`book: ${bookFolder}`);
} finally {
  try {
    await app?.close();
  } catch {
    // 已关闭时忽略。
  }
  await new Promise((resolve) => server.close(resolve));
  try {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  } catch {
    // Windows 短暂占用临时目录时忽略。
  }
  if (logs.length > 0) console.error(logs.join('\n'));
}

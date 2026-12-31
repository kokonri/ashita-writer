/**
 * 打包成品冒烟测试。
 * 用法：node tests/smoke-packaged.mjs [exe 路径]
 * 默认指向工作区中的 次日阿茜塔-1.6.2\次日阿茜塔.exe。
 * 使用临时数据目录与本地模拟 AI 服务，不会碰真实书库、真实 API 密钥，
 * 也不会真正启动网易云音乐（普通启动只调用 music.neteaseStatus 检测安装路径）。
 */
import { _electron as electron } from 'playwright-core';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..');
const exePath = process.argv[2]
  ? path.resolve(process.argv[2])
  : path.resolve(projectRoot, '..', '次日阿茜塔-1.6.2', '次日阿茜塔.exe');
assert.ok(fs.existsSync(exePath), `找不到打包后的可执行文件：${exePath}`);

const shotsDir = path.join(projectRoot, 'test-output', 'packaged');
fs.rmSync(shotsDir, { recursive: true, force: true });
fs.mkdirSync(shotsDir, { recursive: true });
const portraitFixtureBase64 = fs.readFileSync(path.join(__dirname, 'fixtures', 'portraits', 'shen-yanzhou.jpg')).toString('base64');

const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'ashita-packaged-smoke-'));
const e2eUserDataDir = path.join(tempRoot, 'user-data-e2e');
const normalUserDataDir = path.join(tempRoot, 'user-data-normal');
const dataDir = path.join(tempRoot, 'data');
const libraryDir = path.join(tempRoot, 'library');
fs.mkdirSync(dataDir, { recursive: true });
fs.mkdirSync(libraryDir, { recursive: true });

const requests = [];
const server = http.createServer(async (req, res) => {
  let raw = '';
  for await (const chunk of req) raw += chunk;
  const body = JSON.parse(raw || '{}');
  if (req.url === '/v1/images/generations') {
    requests.push({ path: req.url, prompt: String(body.prompt || ''), body, headers: req.headers });
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({
      created: Math.floor(Date.now() / 1000),
      model: body.model || 'mock-image',
      data: [{ b64_json: portraitFixtureBase64 }],
    }));
    return;
  }
  const system = body.messages?.find((message) => message.role === 'system')?.content || '';
  const user = body.messages?.find((message) => message.role === 'user')?.content || '';
  requests.push({ path: req.url, system, user });
  let content = '连接成功';
  if (system.includes('扩写编辑')) {
    content = '打包版扩写标记：海雾更深了，渡灯的光在潮湿的木板上轻轻摇晃。';
  } else if (system.includes('资深小说编辑') && user.includes('审稿类型：full')) {
    content = [
      '## 总评',
      '',
      '打包版审稿标记：渡口的雾气写得沉稳，核心意象清楚。',
      '',
      '## 建议的修改顺序',
      '',
      '1. 保留长夜渡口的灯这个核心意象。',
      '2. 再收紧中段节奏。',
    ].join('\n');
  } else if (system.includes('小说设定整理编辑') && user.includes('整理类型：角色档案')) {
    content = JSON.stringify({
      characters: [
        {
          name: '沈砚舟',
          age: '99岁',
          gender: '女',
          race: '神族',
          occupation: '灯塔看守人',
          appearance: '银发白衣，手持一盏新灯。',
          experience: '重新扫描得到的守夜经历：在雾港点亮了新的渡灯。',
        },
        {
          name: '顾川',
          age: '27岁',
          gender: '男',
          race: '人类',
          occupation: '侦探',
          appearance: '黑色风衣，左手戴一块旧表。',
          experience: '曾因追查一桩失踪案而离开警队。',
        },
      ],
    });
  }
  res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify({
    id: 'packaged-mock',
    object: 'chat.completion',
    created: Math.floor(Date.now() / 1000),
    model: 'mock-model',
    choices: [{ index: 0, message: { role: 'assistant', content }, finish_reason: 'stop' }],
    usage: { prompt_tokens: 100, completion_tokens: 50, total_tokens: 150 },
  }));
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const mockUrl = `http://127.0.0.1:${server.address().port}`;

const logs = [];
function watch(page) {
  page.on('console', (message) => {
    if (message.type() === 'error') logs.push(`console: ${message.text()}`);
  });
  page.on('pageerror', (error) => logs.push(`pageerror: ${error.message}`));
}

const inheritedEnv = { ...process.env };
for (const key of [
  'ASHITA_E2E',
  'MOJIAN_E2E',
  'ASHITA_E2E_SPLASH_HOLD_MS',
  'ASHITA_LEGACY_DATA_DIR',
  'ASHITA_LEGACY_LIBRARY_DIR',
  'ASHITA_DEFAULT_LIBRARY_DIR',
  'ASHITA_AGNES_IMAGE_ENDPOINT',
]) {
  delete inheritedEnv[key];
}
const commonEnv = {
  ...inheritedEnv,
  ASHITA_DATA_DIR: dataDir,
  ASHITA_LIBRARY_DIR: libraryDir,
  ASHITA_DISABLE_NOTIFICATIONS: '1',
  ASHITA_AGNES_IMAGE_ENDPOINT: `${mockUrl}/v1/images/generations`,
};
const e2eEnv = {
  ...commonEnv,
  ASHITA_E2E: '1',
  ASHITA_E2E_SPLASH_HOLD_MS: '450',
};

async function waitSettings(predicate, timeout = 6000) {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    try {
      const settingsNow = JSON.parse(fs.readFileSync(path.join(dataDir, 'settings.json'), 'utf8'));
      if (predicate(settingsNow)) return settingsNow;
    } catch {
      // 设置文件可能正在原子替换。
    }
    await new Promise((resolve) => setTimeout(resolve, 60));
  }
  throw new Error('等待打包版设置写入超时');
}

let app;
try {
  /* ---------------------------------------------------------------------- */
  /* 1. 以 E2E 模式启动打包版：品牌、代表图、音效、音乐开关与设置               */
  /* ---------------------------------------------------------------------- */
  app = await electron.launch({ executablePath: exePath, args: [`--user-data-dir=${e2eUserDataDir}`], timeout: 60_000, env: e2eEnv });
  let page = await app.firstWindow({ timeout: 60_000 });
  watch(page);
  await page.waitForLoadState('domcontentloaded');
  const splash = await page.waitForSelector('.splash', { timeout: 3000 }).catch(() => null);
  if (splash) {
    assert.equal((await page.locator('.splash h1').innerText()).trim(), '次日阿茜塔');
    assert.equal((await page.locator('.splash-slogan').innerText()).trim(), '阿茜塔的明天就是未来。');
    await page.screenshot({ path: path.join(shotsDir, 'splash.png') });
  }
  await page.waitForSelector('text=用示例书体验', { timeout: 20_000 });
  assert.equal((await page.locator('.titlebar-name').innerText()).trim(), '次日阿茜塔');
  assert.equal((await page.locator('.titlebar-center').innerText()).trim(), '阿茜塔的明天就是未来。');
  assert.equal((await page.locator('.welcome-romaji strong').innerText()).trim(), 'Ashita no ashita wa mirai.');
  assert.equal((await page.locator('.welcome-romaji .kana').textContent()).trim(), 'あしたのあしたはみらい');
  const hero = await page.locator('.welcome-portrait img').evaluate((img) => ({
    complete: img.complete,
    width: img.naturalWidth,
    height: img.naturalHeight,
  }));
  assert.equal(hero.complete, true);
  assert.ok(hero.width >= 800 && hero.height >= 1200);
  assert.equal((await page.locator('body').innerText()).includes('墨笺'), false);
  const welcomeCredit = await page.locator('.welcome-credit').innerText();
  for (const expected of ['kokonri', 'Agnes AI、DeepSeek Harness', '444289134@qq.com']) {
    assert.ok(welcomeCredit.includes(expected), `欢迎页脚注缺少：${expected}`);
  }
  await page.screenshot({ path: path.join(shotsDir, 'welcome.png') });

  const info = await page.evaluate(() => window.mojian.app.getInfo());
  assert.equal(info.version, '1.6.2');
  assert.equal(info.isPackaged, true);
  console.log(`packaged version ${info.version}, isPackaged ${info.isPackaged}`);
  const disclaimerPath = path.join(path.dirname(exePath), '免责声明.txt');
  assert.equal(fs.existsSync(disclaimerPath), true, '成品目录应包含免责声明.txt');
  const disclaimerText = fs.readFileSync(disclaimerPath, 'utf8');
  for (const expected of ['不收费', '诈骗', '警方', 'kokonri', 'Agnes AI', 'DeepSeek Harness', '444289134@qq.com']) {
    assert.ok(disclaimerText.includes(expected), `免责声明缺少：${expected}`);
  }

  await page.getByRole('button', { name: '用示例书体验' }).click();
  await page.waitForSelector('.editor-textarea', { timeout: 20_000 });
  const originalText = await page.locator('.editor-textarea').inputValue();
  assert.equal(await page.locator('.editor-sound-btn').getAttribute('aria-pressed'), 'true');
  assert.equal(await page.locator('.editor-music-btn').getAttribute('aria-pressed'), 'false');
  assert.match(await page.locator('.editor-volume-btn').innerText(), /55%/);
  await page.locator('.editor-volume-btn').click();
  await page.waitForSelector('.sound-volume-popover');
  assert.equal(await page.locator('.sound-volume-popover input[type="range"]').inputValue(), '0.55');
  await page.keyboard.press('Escape');
  await page.waitForSelector('.sound-volume-popover', { state: 'detached' });

  await page.evaluate(() => {
    const Original = window.AudioContext;
    window.__packagedProbe = { created: 0, oscillators: 0, buffers: 0 };
    window.AudioContext = class PackagedProbeAudioContext extends Original {
      constructor(...args) {
        super(...args);
        window.__packagedProbe.created += 1;
      }
      createOscillator() {
        window.__packagedProbe.oscillators += 1;
        return super.createOscillator();
      }
      createBuffer(...args) {
        window.__packagedProbe.buffers += 1;
        return super.createBuffer(...args);
      }
    };
  });
  await page.locator('.editor-textarea').click();
  await page.keyboard.press('Control+End');
  await page.keyboard.type('x');
  const probe = await page.evaluate(() => ({ ...window.__packagedProbe }));
  assert.ok(probe.created >= 1 && probe.oscillators >= 2 && probe.buffers >= 1, '打包版按键应调度 Web Audio 发声');
  await page.locator('.editor-textarea').fill(originalText);
  await page.waitForSelector('.save-state.save-saved', { timeout: 8000 });

  const soundButton = page.locator('.editor-sound-btn');
  await soundButton.click();
  await page.waitForFunction(() => document.querySelector('.editor-sound-btn')?.getAttribute('aria-pressed') === 'false');
  const savedOff = await waitSettings((settingsNow) => settingsNow.editor?.typewriterSound === false);
  assert.equal(savedOff.editor.typewriterSound, false);
  const oscillatorsOff = await page.evaluate(() => window.__packagedProbe.oscillators);
  await page.locator('.editor-textarea').click();
  await page.keyboard.press('Control+End');
  await page.keyboard.type('y');
  assert.equal(await page.evaluate(() => window.__packagedProbe.oscillators), oscillatorsOff, '关闭后不应继续发声');
  await page.locator('.editor-textarea').fill(originalText);
  await soundButton.click();
  await page.waitForFunction(() => document.querySelector('.editor-sound-btn')?.getAttribute('aria-pressed') === 'true');
  await waitSettings((settingsNow) => settingsNow.editor?.typewriterSound === true);
  await page.waitForTimeout(200);

  const musicButton = page.locator('.editor-music-btn');
  await musicButton.click();
  await page.waitForFunction(
    () => document.querySelector('.editor-music-btn')?.getAttribute('aria-pressed') === 'true'
      && document.querySelector('.editor-music-btn')?.textContent.includes('已开启'),
  );
  assert.equal(await page.locator('.editor-music-btn .music-bars i').count(), 3);
  const mockLaunch = await page.evaluate(() => window.mojian.music.launchNetease());
  assert.equal(mockLaunch.mode, 'mock', 'E2E 模式不应真正启动网易云音乐');
  await musicButton.click();
  await page.waitForFunction(() => document.querySelector('.editor-music-btn')?.getAttribute('aria-pressed') === 'false');
  await page.waitForSelector('.save-state.save-saved', { timeout: 8000 });
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(shotsDir, 'writing.png') });

  /* ---------------------------------------------------------------------- */
  /* 2. 配置模拟 AI：档案锁定与 AI 审稿在打包版中正常工作                        */
  /* ---------------------------------------------------------------------- */
  await page.locator('.rail-btn').filter({ hasText: '设置' }).click();
  await page.waitForSelector('.settings-view');
  const settingsCredits = await page.locator('.settings-credits').innerText();
  for (const expected of ['制作人', 'kokonri', 'Agnes AI、DeepSeek Harness', '444289134@qq.com', '不收费', '诈骗', '警方']) {
    assert.ok(settingsCredits.includes(expected), `设置页制作信息/免责声明缺少：${expected}`);
  }
  await page.locator('input[placeholder="https://api.example.com/v1"]').fill(`${mockUrl}/v1`);
  await page.locator('input[placeholder="例如：deepseek-chat"]').fill('mock-model');
  await page.locator('input[placeholder="粘贴你的 API 密钥"]').fill('packaged-smoke-key');
  await page.getByRole('button', { name: '保存设置' }).click();
  await page.waitForSelector('.all-saved', { timeout: 10_000 });

  // 打包版新增 IPC：AI 扩写、绘画接口密钥与角色人设图生成/读取。
  const packagedExpand = await page.evaluate(() => window.mojian.ai.expand({
    content: '海雾起来的时候，长夜渡口的灯不能灭。',
    targetWords: 6000,
    instruction: '重点补写雾与灯光的细节。',
  }));
  assert.match(packagedExpand.content, /打包版扩写标记/, '打包版应能调用 AI 扩写');
  const packagedTempProbe = await page.evaluate(async () => {
    const info = await window.mojian.expansion.createTemp();
    await window.mojian.expansion.writeTemp({ id: info.id, content: '打包版临时空白稿探针' });
    const removed = await window.mojian.expansion.removeTemp({ id: info.id });
    return { id: info.id, path: info.path, blank: info.isBlank, removed };
  });
  assert.equal(packagedTempProbe.blank, true, '临时稿初始应为空白');
  assert.equal(packagedTempProbe.removed, true);
  assert.equal(fs.existsSync(packagedTempProbe.path), false, '临时稿删除后不应留在系统临时目录');
  const initialImageSettings = await page.evaluate(() => window.mojian.settings.get());
  assert.equal(initialImageSettings.settings.image.provider, 'agnes', '打包版默认免费绘画来源应为 Agnes AI');
  assert.equal(initialImageSettings.settings.image.agnesModel, 'agnes-image-2.5-flash');
  assert.equal(initialImageSettings.settings.image.agnesSize, '2K');
  assert.equal(initialImageSettings.settings.image.agnesRatio, '3:4');
  const imageSetup = await page.evaluate(async (base) => {
    const current = await window.mojian.settings.get();
    return window.mojian.settings.save({
      settings: {
        ...current.settings,
        image: { provider: 'openai', baseUrl: `${base}/v1`, model: 'mock-image', size: '768x1152' },
      },
      imageKey: 'packaged-image-key',
    });
  }, mockUrl);
  assert.equal(imageSetup.settings.image.provider, 'openai');
  assert.equal(imageSetup.imageKeySet, true, '打包版应安全保存绘画密钥');
  assert.equal(imageSetup.settings.image.prefixPrompts.anime, '日系动漫、清新、赛璐璐风格、动态模糊');
  assert.equal(imageSetup.settings.image.prefixPrompts.semi, '日系半厚涂、清新、细腻笔触、动态模糊');
  const packagedBook = (await page.evaluate(() => window.mojian.library.listBooks()))[0];
  const packagedPortrait = await page.evaluate(async (bookId) => {
    const generated = await window.mojian.portrait.generate({
      bookId,
      characterId: 'packaged-portrait-check',
      prompt: 'A calm adult Chinese watchman character portrait, refined Japanese anime style, fully clothed, vertical composition, no text, no watermark.',
      size: '768x1152',
    });
    const loaded = await window.mojian.portrait.load({ bookId, fileName: generated.fileName });
    return { generated, loadedPrefix: loaded.slice(0, 31) };
  }, packagedBook.id);
  assert.equal(packagedPortrait.generated.provider, 'openai');
  assert.equal(packagedPortrait.generated.model, 'mock-image');
  assert.ok(packagedPortrait.loadedPrefix.startsWith('data:image/jpeg;base64,'));
  assert.ok(requests.some((request) => request.path === '/v1/images/generations' && request.prompt.includes('watchman')));
  const packagedSecrets = JSON.parse(fs.readFileSync(path.join(dataDir, 'secrets.json'), 'utf8'));
  assert.ok(packagedSecrets.imageKey && packagedSecrets.imageKey.length > 20);
  assert.equal(JSON.stringify(packagedSecrets).includes('packaged-image-key'), false, '打包版绘画密钥不应明文落盘');

  // 保存 Agnes 免费密钥后，使用默认免费来源生成；专业 API 的密钥与设置应保持不变。
  const agnesSetup = await page.evaluate(async () => {
    const current = await window.mojian.settings.get();
    return window.mojian.settings.save({
      settings: {
        ...current.settings,
        image: {
          ...current.settings.image,
          provider: 'agnes',
          agnesModel: 'agnes-image-2.5-flash',
          agnesSize: '2K',
          agnesRatio: '3:4',
        },
      },
      agnesKey: 'packaged-agnes-free-key',
    });
  });
  assert.equal(agnesSetup.settings.image.provider, 'agnes');
  assert.equal(agnesSetup.agnesKeySet, true, '打包版应安全保存 Agnes 免费密钥');
  assert.equal(agnesSetup.imageKeySet, true, '切换 Agnes 不应清掉专业绘画密钥');
  assert.equal(agnesSetup.settings.image.model, 'mock-image', '切换 Agnes 不应丢掉专业 API 模型');
  const packagedAgnesPortrait = await page.evaluate(async (bookId) => {
    const generated = await window.mojian.portrait.generate({
      bookId,
      characterId: 'packaged-agnes-portrait-check',
      prompt: 'Agnes packaged mock portrait: a calm adult Chinese night watchman, fully clothed, vertical composition.',
      size: '768x1152',
    });
    const loaded = await window.mojian.portrait.load({ bookId, fileName: generated.fileName });
    return { generated, loadedPrefix: loaded.slice(0, 31) };
  }, packagedBook.id);
  assert.equal(packagedAgnesPortrait.generated.provider, 'agnes');
  assert.equal(packagedAgnesPortrait.generated.model, 'agnes-image-2.5-flash');
  assert.ok(packagedAgnesPortrait.loadedPrefix.startsWith('data:image/jpeg;base64,'));
  const agnesRequest = requests.filter((request) => request.path === '/v1/images/generations').at(-1);
  assert.equal(agnesRequest.body.model, 'agnes-image-2.5-flash');
  assert.equal(agnesRequest.body.size, '2K');
  assert.equal(agnesRequest.body.ratio, '3:4');
  assert.equal(agnesRequest.body.return_base64, true);
  assert.equal(agnesRequest.headers.authorization, 'Bearer packaged-agnes-free-key');
  const packagedDualSecrets = JSON.parse(fs.readFileSync(path.join(dataDir, 'secrets.json'), 'utf8'));
  assert.ok(packagedDualSecrets.agnesKey && packagedDualSecrets.imageKey, '打包版应分别保存 Agnes 与专业绘画密钥');
  assert.equal(JSON.stringify(packagedDualSecrets).includes('packaged-agnes-free-key'), false, 'Agnes 密钥不应明文落盘');
  assert.equal(
    await page.evaluate(() => ['plan', 'render', 'load', 'confirm', 'discard'].every((name) => typeof window.mojian.illustration?.[name] === 'function')),
    true,
    '打包版应暴露章节插图的场景分析、渲染与读取 IPC',
  );

  await page.locator('.rail-btn').filter({ hasText: '设定档案' }).click();
  await page.waitForSelector('.archives-view');
  await page.getByRole('tab', { name: /角色档案/ }).click();
  await page.locator('.archive-run').click();
  await page.waitForFunction(() => document.querySelectorAll('.character-card').length >= 2, null, { timeout: 15_000 });
  await page.getByRole('button', { name: '锁定角色 沈砚舟' }).click();
  await page.waitForSelector('.character-card.is-locked');
  await page.locator('.archive-tabs + .archive-controls .seg-btn').filter({ hasText: 'AI 精读' }).click();
  await page.locator('.archive-run').click();
  await page.waitForFunction(
    () => document.querySelector('.character-grid')?.textContent.includes('顾川')
      && document.querySelectorAll('.character-card').length === 2,
    null,
    { timeout: 20_000 },
  );
  const lockedText = await page.locator('.character-card.is-locked').innerText();
  for (const keyword of ['沈砚舟', '二十四岁', '男', '人类', '玄色长衫', '灯塔看守人', '重新扫描得到的守夜经历', '已锁定']) {
    assert.ok(lockedText.includes(keyword), `打包版锁定角色缺少：${keyword}`);
  }
  assert.equal(lockedText.includes('99岁'), false, '锁定角色不应被 AI 结果改写年龄');
  assert.equal(lockedText.includes('神族'), false, '锁定角色不应被 AI 结果改写种族');
  assert.match(await page.locator('.character-grid').innerText(), /顾川/);

  /* ---------------------------------------------------------------------- */
  /* 3. AI 审稿依赖打包后的主进程与渲染层，报告须跨页面与重启保留                 */
  /* ---------------------------------------------------------------------- */
  await page.locator('.rail-btn').filter({ hasText: 'AI 阅稿' }).click();
  await page.waitForSelector('.review-view');
  await page.getByRole('button', { name: '开始阅稿' }).click();
  await page.waitForSelector('.review-report .prose', { timeout: 20_000 });
  assert.match(await page.locator('.review-report .prose').innerText(), /打包版审稿标记/);
  const reviewRequests = requests.filter((request) => request.path === '/v1/chat/completions' && request.system.includes('资深小说编辑')).length;
  assert.equal(reviewRequests, 1);
  await page.locator('.rail-btn').filter({ hasText: '写作台' }).click();
  await page.waitForSelector('.editor-textarea', { timeout: 15_000 });
  await page.locator('.rail-btn').filter({ hasText: 'AI 阅稿' }).click();
  await page.waitForSelector('.review-report .prose', { timeout: 15_000 });
  assert.match(await page.locator('.review-report .prose').innerText(), /打包版审稿标记/);
  assert.equal(
    requests.filter((request) => request.path === '/v1/chat/completions' && request.system.includes('资深小说编辑')).length,
    reviewRequests,
    '切回阅稿页不应重新请求模型',
  );
  await page.waitForTimeout(400);
  await app.close();
  app = null;

  // 工作区文件应实际落盘。
  const bookFolder = fs.readdirSync(libraryDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
    .map((entry) => path.join(libraryDir, entry.name))
    .find((folder) => {
      const manifest = path.join(folder, 'book.json');
      return fs.existsSync(manifest) && JSON.parse(fs.readFileSync(manifest, 'utf8')).title === '雾港守夜人';
    });
  assert.ok(bookFolder, '打包版应创建示例书文件夹');
  const workspaceFile = path.join(bookFolder, '.mojian', 'workspace.json');
  const workspace = JSON.parse(fs.readFileSync(workspaceFile, 'utf8'));
  assert.match(workspace.review?.content || '', /打包版审稿标记/);
  const shen = workspace.archives?.characters?.data?.characters?.find((item) => item.name === '沈砚舟');
  assert.equal(shen?.locked, true);
  assert.equal(shen?.occupation, '灯塔看守人');
  assert.match(shen?.experience || '', /重新扫描得到的守夜经历/);

  /* ---------------------------------------------------------------------- */
  /* 4. 重新启动成品：角色锁定与审稿报告仍保留                                  */
  /* ---------------------------------------------------------------------- */
  app = await electron.launch({ executablePath: exePath, args: [`--user-data-dir=${e2eUserDataDir}`], timeout: 60_000, env: e2eEnv });
  page = await app.firstWindow({ timeout: 60_000 });
  watch(page);
  await page.waitForLoadState('domcontentloaded');
  await page.waitForSelector('.app', { timeout: 20_000 });
  await page.waitForSelector('.editor-textarea, .welcome-view', { timeout: 20_000 });
  if (await page.locator('.welcome-view').count()) {
    throw new Error('重启后未能打开已有示例书');
  }
  await page.locator('.rail-btn').filter({ hasText: 'AI 阅稿' }).click();
  await page.waitForSelector('.review-report .prose', { timeout: 15_000 });
  assert.match(await page.locator('.review-report .prose').innerText(), /打包版审稿标记/);
  await page.locator('.rail-btn').filter({ hasText: '设定档案' }).click();
  await page.getByRole('tab', { name: /角色档案/ }).click();
  await page.waitForSelector('.character-card.is-locked', { timeout: 15_000 });
  assert.match(await page.locator('.character-card.is-locked').innerText(), /灯塔看守人/);
  assert.equal(await page.getByRole('button', { name: '解锁角色 沈砚舟' }).count(), 1);
  await app.close();
  app = null;
  assert.deepEqual(logs, [], `打包版 E2E 启动出现渲染错误：\n${logs.join('\n')}`);

  /* ---------------------------------------------------------------------- */
  /* 5. 普通模式启动（不是 E2E）：只检测网易云安装位置，不启动客户端               */
  /* ---------------------------------------------------------------------- */
  app = await electron.launch({ executablePath: exePath, args: [`--user-data-dir=${normalUserDataDir}`], timeout: 60_000, env: commonEnv });
  page = await app.firstWindow({ timeout: 60_000 });
  watch(page);
  await page.waitForLoadState('domcontentloaded');
  await page.waitForSelector('.app', { timeout: 20_000 });
  const netease = await page.evaluate(() => window.mojian.music.neteaseStatus());
  assert.equal(netease.found, true, '普通启动应能检测到本机网易云音乐客户端');
  assert.match(path.basename(netease.executable), /^cloudmusic\.exe$/i);
  assert.ok(fs.existsSync(netease.executable), '检测到的网易云音乐可执行文件应真实存在');
  assert.equal(netease.webUrl, 'https://music.163.com/');
  console.log(`netease detected: ${netease.executable}`);
  await app.close();
  app = null;
  assert.deepEqual(logs, [], `普通模式启动出现渲染错误：\n${logs.join('\n')}`);

  console.log('PACKAGED 1.6.2 SMOKE PASS');
  console.log(`exe: ${exePath}`);
  console.log(`screenshots: ${shotsDir}`);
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

import { _electron as electron } from 'playwright-core';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { countWords, autoFormat } from '../src/lib/text.js';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { SAMPLE_BOOK } = require('../electron/sample.cjs');
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..');
const shotsDir = path.join(projectRoot, 'test-output');
fs.rmSync(shotsDir, { recursive: true, force: true });
fs.mkdirSync(shotsDir, { recursive: true });

const requests = [];

function jsonResponse(res, content, status = 200) {
  const payload = {
    id: 'mock-chatcmpl',
    object: 'chat.completion',
    created: Math.floor(Date.now() / 1000),
    model: 'mock-model',
    choices: [{ index: 0, message: { role: 'assistant', content }, finish_reason: 'stop' }],
    usage: { prompt_tokens: 100, completion_tokens: 50, total_tokens: 150 },
  };
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}

function buildExtractionReply(userText) {
  if (userText.includes('整理类型：角色档案')) {
    return JSON.stringify({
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
  if (userText.includes('整理类型：世界观档案')) {
    return JSON.stringify({
      worldName: '临渊世界',
      continents: ['北陆'],
      countries: ['大曜帝国'],
      geography: ['照夜海'],
      summary: '故事发生在临渊世界。',
    });
  }
  if (userText.includes('整理类型：怪物档案')) {
    return JSON.stringify({ monsters: [{ name: '雾魇', race: '妖兽', summary: '栖于海雾的怪物。' }] });
  }
  if (userText.includes('整理类型：法术档案')) {
    return JSON.stringify({ spells: [{ name: '照夜诀', requirements: '鲜血点灯', effect: '雾魇退散', cost: '大量心血' }] });
  }
  return JSON.stringify({
    overview: '守夜人沈砚舟与医师林晚棠追查药师失踪，并在沉雾森林发现引魂阵。',
    beats: [{ chapter: '第1章', summary: '二人于渡口相遇。' }],
    threads: ['辉月帝国的目的'],
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  let raw = '';
  for await (const chunk of req) raw += chunk;

  if (url.pathname === '/bing') {
    const query = url.searchParams.get('q') || '';
    requests.push({ path: '/bing', query });
    res.writeHead(200, { 'Content-Type': 'application/rss+xml; charset=utf-8' });
    if (query.includes('空结果测试')) {
      res.end('<?xml version="1.0" encoding="utf-8"?><rss version="2.0"><channel><title>空</title></channel></rss>');
      return;
    }
    res.end(`<?xml version="1.0" encoding="utf-8"?>
<rss version="2.0"><channel><title>模拟检索</title>
<item>
  <title>长安十二时辰：唐代长安城的宵禁制度</title>
  <link>https://example.org/city-curfew</link>
  <description>唐代长安城实行严格的坊市与宵禁制度，夜间鼓声之后，行人不得随意在街道上行走；城门与坊门的启闭都有固定时刻。</description>
</item>
<item>
  <title>唐代都城的夜禁与街鼓</title>
  <link>https://example.com/tang-night-watch</link>
  <description>唐律对犯夜者有处罚规定，长安的街鼓宣告宵禁开始与结束，特殊公务与紧急情况可以通行。</description>
</item>
</channel></rss>`);
    return;
  }

  if (url.pathname === '/v1/chat/completions' && req.method === 'POST') {
    let body = {};
    try {
      body = JSON.parse(raw);
    } catch {
      body = {};
    }
    const messages = Array.isArray(body.messages) ? body.messages : [];
    const system = messages.find((message) => message.role === 'system')?.content || '';
    const user = messages.find((message) => message.role === 'user')?.content || '';
    requests.push({ path: '/v1/chat/completions', model: body.model, system, user });

    if (system.includes('资料核查员')) {
      const question = (user.match(/问题：([^\n]+)/) || [])[1] || '';
      if (question.includes('无引用测试')) {
        jsonResponse(res, '唐代长安城夜间实行宵禁，行人不得随意上街。');
      } else if (question.includes('越界引用测试')) {
        jsonResponse(res, '唐代长安城夜间实行宵禁[8]。');
      } else {
        jsonResponse(res, '唐代长安城实行坊市与宵禁制度。夜间街鼓响后，行人不得随意在街道上行走[1]；特殊公务与紧急情况可以通行[2]。');
      }
      return;
    }
    if (system.includes('小说设定整理编辑')) {
      jsonResponse(res, buildExtractionReply(user));
      return;
    }
    if (system.includes('资深小说编辑')) {
      jsonResponse(res, [
        '## 总评',
        '',
        '文字有画面感，“海雾起来的时候，长夜渡口的灯不能灭”一句立住了全章的气氛。',
        '',
        '## 值得保留',
        '',
        '- 渡灯、海雾与雾魇形成了清晰的意象闭环。',
        '- 林晚棠出场时带着明确的行动目标。',
        '',
        '## 可以再看一眼的地方',
        '',
        '1. 沈砚舟与林晚棠的对话交替较快，可以为二人在开口前各补一个细微动作。',
        '2. 雾魇退散后的过渡略快，可补一句灯焰的颜色或气味，让代价更有重量。',
        '',
        '## 建议的修改顺序',
        '',
        '先打磨渡口相遇的对话，再调整章末的悬念落点。',
      ].join('\n'));
      return;
    }
    jsonResponse(res, '连接成功');
    return;
  }

  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('not found');
});

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const port = server.address().port;

const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'mojian-e2e-'));
const dataDir = path.join(tempRoot, 'data');
const libraryDir = path.join(tempRoot, 'library');
const userDataDir = path.join(tempRoot, 'user-data');
fs.mkdirSync(dataDir, { recursive: true });
fs.mkdirSync(libraryDir, { recursive: true });

const launchEnv = {
  ...process.env,
  MOJIAN_DATA_DIR: dataDir,
  MOJIAN_LIBRARY_DIR: libraryDir,
  MOJIAN_BING_ENDPOINT: `http://127.0.0.1:${port}/bing`,
  MOJIAN_E2E: '1',
  MOJIAN_DISABLE_NOTIFICATIONS: '1',
  // 使用隔离的 userData 首次启动时 Chromium 初始化较慢；延长仅测试环境生效的闪屏停留，保证断言稳定。
  ASHITA_E2E_SPLASH_HOLD_MS: '8000',
};
let app = await electron.launch({
  args: ['.', `--user-data-dir=${userDataDir}`],
  cwd: projectRoot,
  timeout: 60_000,
  env: launchEnv,
});

const logs = [];
let page;
function watchPage(target) {
  target.on('console', (message) => {
    if (message.type() === 'error') logs.push(`console: ${message.text()}`);
  });
  target.on('pageerror', (error) => logs.push(`pageerror: ${error.message}`));
}
try {
  page = await app.firstWindow({ timeout: 60_000 });
  watchPage(page);
  await page.waitForLoadState('domcontentloaded');
  await page.waitForFunction(
    () => document.querySelector('.splash-slogan')?.textContent?.trim() === '阿茜塔的明天就是未来。',
    null,
    { timeout: 8000 },
  );
  const splash = await page.evaluate(() => ({
    h1: document.querySelector('.splash h1')?.textContent?.trim() || '',
    eyebrow: document.querySelector('.splash .eyebrow')?.textContent?.trim() || '',
    slogan: document.querySelector('.splash-slogan')?.textContent?.trim() || '',
    romaji: document.querySelector('.splash-romaji')?.textContent?.trim() || '',
  }));
  assert.equal(splash.h1, '次日阿茜塔');
  assert.equal(splash.eyebrow, 'ASHITA · NEXT-DAY WRITING STUDIO');
  assert.equal(splash.slogan, '阿茜塔的明天就是未来。');
  assert.equal(splash.romaji, 'Ashita no ashita wa mirai.');
  await page.screenshot({ path: path.join(shotsDir, '00-splash.png') });
  await page.waitForSelector('text=用示例书体验', { timeout: 20_000 });

  // 开屏欢迎页：品牌名、精确宣传词、罗马音与形象代言图。
  assert.equal((await page.locator('.titlebar-name').innerText()).trim(), '次日阿茜塔');
  assert.equal((await page.locator('.titlebar-center').innerText()).trim(), '阿茜塔的明天就是未来。');
  assert.equal((await page.locator('.welcome-brandtext strong').innerText()).trim(), '次日阿茜塔');
  assert.equal(
    (await page.locator('.welcome-slogan').textContent()).replace(/\s+/g, ''),
    '阿茜塔的明天就是未来。',
  );
  assert.equal((await page.locator('.welcome-romaji strong').innerText()).trim(), 'Ashita no ashita wa mirai.');
  assert.equal((await page.locator('.welcome-romaji .kana').textContent()).trim(), 'あしたのあしたはみらい');
  const heroImage = page.locator('.welcome-portrait img');
  assert.ok(await heroImage.isVisible(), '形象代言图片应显示在开屏右侧');
  const heroState = await heroImage.evaluate((img) => ({
    complete: img.complete,
    naturalWidth: img.naturalWidth,
    naturalHeight: img.naturalHeight,
    alt: img.alt,
  }));
  assert.equal(heroState.complete, true, '形象代言图片应加载完成');
  assert.ok(heroState.naturalWidth >= 800 && heroState.naturalHeight >= 1200, '形象代言应使用高清竖幅原图');
  assert.match(heroState.alt, /阿茜塔.*白色希腊长袍.*动漫少女/);
  const welcomeText = await page.locator('body').innerText();
  assert.equal(welcomeText.includes('墨笺'), false, '开屏不应再出现旧品牌“墨笺”');
  assert.ok(welcomeText.includes('创建第一本书') && welcomeText.includes('用示例书体验'));
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(shotsDir, '00-welcome.png') });

  const byRole = (role, name) => page.getByRole(role, { name });
  const clickText = async (text, options = {}) => {
    await page.getByText(text, { exact: false }).first().click(options);
  };
  const waitText = async (text, timeout = 15_000) => {
    await page.getByText(text, { exact: false }).first().waitFor({ state: 'visible', timeout });
  };
  const waitCountAtLeast = async (selector, count, timeout = 15_000) => {
    const started = Date.now();
    while (Date.now() - started < timeout) {
      if ((await page.locator(selector).count()) >= count) return;
      await page.waitForTimeout(80);
    }
    throw new Error(`等待 ${selector} 至少 ${count} 个超时`);
  };
  const waitSaved = async () => {
    await page.waitForSelector('.save-state.save-saved', { timeout: 8000 });
    await page.waitForTimeout(150);
  };
  const waitSettingsFile = async (predicate, timeout = 6000) => {
    const started = Date.now();
    while (Date.now() - started < timeout) {
      try {
        const settingsNow = JSON.parse(fs.readFileSync(path.join(dataDir, 'settings.json'), 'utf8'));
        if (predicate(settingsNow)) return settingsNow;
      } catch {
        // 设置文件可能正在原子替换，下一次轮询再读。
      }
      await new Promise((resolve) => setTimeout(resolve, 60));
    }
    throw new Error('等待设置写入超时');
  };

  async function screenshot(name) {
    await page.waitForFunction(
      () => !document.querySelector('.toast-stack') || document.querySelector('.toast-stack').children.length === 0,
      null,
      { timeout: 7000 },
    ).catch(() => {});
    await page.evaluate(() => {
      const area = document.querySelector('.main-area');
      if (area) area.scrollTop = 0;
      for (const editor of document.querySelectorAll('.editor-textarea')) editor.scrollTop = 0;
    });
    await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(shotsDir, name), fullPage: false });
  }

  function findBookFolder(title) {
    const entries = fs.readdirSync(libraryDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'));
    for (const entry of entries) {
      const manifestPath = path.join(libraryDir, entry.name, 'book.json');
      if (!fs.existsSync(manifestPath)) continue;
      const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
      if (manifest.title === title) return path.join(libraryDir, entry.name);
    }
    return null;
  }

  /* ---------------------------------------------------------------------- */
  /* 1. 用示例书体验：验证独立文件夹、分卷文件夹、编号章节文件与初始展示       */
  /* ---------------------------------------------------------------------- */
  await page.getByRole('button', { name: '用示例书体验' }).click();
  await page.waitForSelector('.chapter-title', { timeout: 20_000 });
  assert.match(await page.locator('.chapter-title').innerText(), /第1章 雾里的渡灯/);
  const sampleDir = findBookFolder('雾港守夜人');
  assert.ok(sampleDir, '示例书籍文件夹未创建');
  const sampleVolumes = fs.readdirSync(sampleDir, { withFileTypes: true }).filter((entry) => entry.isDirectory() && entry.name.startsWith('卷'));
  assert.deepEqual(sampleVolumes.map((entry) => entry.name).sort(), ['卷01_第一卷 雾港来客', '卷02_第二卷 沉雾深处']);
  const sampleChapters1 = fs.readdirSync(path.join(sampleDir, '卷01_第一卷 雾港来客')).sort();
  assert.deepEqual(sampleChapters1, ['第001章_雾里的渡灯.md', '第002章_失踪的药师.md']);
  const sampleChapters2 = fs.readdirSync(path.join(sampleDir, '卷02_第二卷 沉雾深处')).sort();
  assert.deepEqual(sampleChapters2, ['第003章_没有影子的井.md']);
  assert.ok(fs.existsSync(path.join(sampleDir, '.mojian', 'workspace.json')));

  const firstChapterText = await page.locator('.editor-textarea').inputValue();
  assert.equal(firstChapterText, SAMPLE_BOOK.volumes[0].chapters[0].content);
  const expectedFirstCount = countWords(firstChapterText);
  const expectedBookCount = SAMPLE_BOOK.volumes.flatMap((volume) => volume.chapters).reduce((sum, chapter) => sum + countWords(chapter.content), 0);
  const countersText = (await page.locator('.writing-counters').innerText()).replace(/\s+/g, ' ');
  assert.ok(countersText.includes(`本章 ${expectedFirstCount.toLocaleString('zh-CN')} 字`), countersText);
  assert.ok(countersText.includes(`全书 ${expectedBookCount.toLocaleString('zh-CN')} 字`), countersText);
  await screenshot('01-writing-sample.png');

  /* ---------------------------------------------------------------------- */
  /* 1b. 打字机音效与网易云音乐开关                                            */
  /* ---------------------------------------------------------------------- */
  const soundButton = page.locator('.editor-sound-btn');
  const musicButton = page.locator('.editor-music-btn');
  assert.equal(await soundButton.getAttribute('aria-pressed'), 'true', '默认应开启打字机音效');
  assert.match(await soundButton.innerText(), /打字机音效 · 开/);
  assert.equal(await musicButton.getAttribute('aria-pressed'), 'false', '网易云开关默认关闭');
  assert.match(await musicButton.innerText(), /启动网易云音乐/);

  // 用可计数的 AudioContext 包装器确认按键确实走了 Web Audio 合成路径。
  await page.evaluate(() => {
    const OriginalAudioContext = window.AudioContext;
    window.__typewriterProbe = { created: 0, oscillators: 0, buffers: 0, gainStarts: [] };
    window.AudioContext = class TypewriterProbeAudioContext extends OriginalAudioContext {
      constructor(...args) {
        super(...args);
        window.__typewriterProbe.created += 1;
      }
      createOscillator() {
        window.__typewriterProbe.oscillators += 1;
        return super.createOscillator();
      }
      createBuffer(...args) {
        window.__typewriterProbe.buffers += 1;
        return super.createBuffer(...args);
      }
      createGain() {
        const node = super.createGain();
        const original = node.gain.setValueAtTime.bind(node.gain);
        node.gain.setValueAtTime = (value, time) => {
          window.__typewriterProbe.gainStarts.push(value);
          return original(value, time);
        };
        return node;
      }
    };
  });

  const editorArea = page.locator('.editor-textarea');
  await editorArea.click();
  await page.keyboard.press('Control+End');
  await page.keyboard.type('x');
  const probeAfterTyping = await page.evaluate(() => ({ ...window.__typewriterProbe }));
  assert.ok(probeAfterTyping.created >= 1, '按下字符应创建 Web Audio 上下文');
  assert.ok(probeAfterTyping.oscillators >= 2 && probeAfterTyping.buffers >= 1, '字符敲击应调度金属声与回弹声');
  assert.ok(probeAfterTyping.gainStarts[0] >= 0.6, '默认 55% 音量的主增益应明显高于旧版约 0.26，声音已经放大');
  assert.equal(await editorArea.inputValue(), `${firstChapterText}x`);
  await editorArea.fill(firstChapterText);
  await waitSaved();

  // 在写作台关闭音效：设置持久化，继续按键不再创建新的振荡器。
  await soundButton.click();
  await page.waitForFunction(() => document.querySelector('.editor-sound-btn')?.getAttribute('aria-pressed') === 'false');
  assert.match(await soundButton.innerText(), /打字机音效 · 关/);
  const soundOffFile = await waitSettingsFile((settingsNow) => settingsNow.editor?.typewriterSound === false);
  assert.equal(soundOffFile.editor.typewriterSound, false);
  const oscillatorsWhileOff = await page.evaluate(() => window.__typewriterProbe.oscillators);
  await editorArea.click();
  await page.keyboard.press('Control+End');
  await page.keyboard.type('y');
  assert.equal(await page.evaluate(() => window.__typewriterProbe.oscillators), oscillatorsWhileOff, '关闭后按键不应再发声');
  await editorArea.fill(firstChapterText);
  await waitSaved();

  // 再次开启：保存设置，并立即播放一次试听。
  await soundButton.click();
  await page.waitForFunction(() => document.querySelector('.editor-sound-btn')?.getAttribute('aria-pressed') === 'true');
  await waitSettingsFile((settingsNow) => settingsNow.editor?.typewriterSound === true);
  await page.waitForTimeout(150);
  assert.ok(
    (await page.evaluate(() => window.__typewriterProbe.oscillators)) > oscillatorsWhileOff,
    '开启音效时应播放试听声',
  );

  // 写作台快捷音量：打开浮层，调到 80%，设置写入磁盘并立即反映在按钮上。
  const volumeButton = page.locator('.editor-volume-btn');
  assert.match(await volumeButton.innerText(), /55%/);
  await volumeButton.click();
  await page.waitForSelector('.sound-volume-popover');
  const popoverSlider = page.locator('.sound-volume-popover input[type="range"]');
  assert.equal(await popoverSlider.inputValue(), '0.55');
  await popoverSlider.focus();
  await popoverSlider.evaluate((element) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(element, '0.8');
    element.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.waitForTimeout(80);
  await popoverSlider.evaluate((element) => element.blur());
  await waitSettingsFile((settingsNow) => Math.abs(settingsNow.editor?.typewriterVolume - 0.8) < 0.001);
  await page.waitForFunction(() => document.querySelector('.editor-volume-btn')?.textContent.includes('80%'));
  await screenshot('19-volume-popover.png');
  await page.keyboard.press('Escape');
  await page.waitForSelector('.sound-volume-popover', { state: 'detached' });

  // 网易云开关：E2E 下主进程返回 mock 启动结果；关闭只关开关，不退出音乐程序。
  await musicButton.click();
  await page.waitForFunction(
    () => document.querySelector('.editor-music-btn')?.getAttribute('aria-pressed') === 'true'
      && document.querySelector('.editor-music-btn')?.textContent.includes('已开启'),
  );
  assert.equal(await musicButton.isDisabled(), false);
  assert.equal(await page.locator('.editor-music-btn .music-bars i').count(), 3, '开启时显示均衡器动效');
  await waitText('已启动网易云音乐');
  await screenshot('19-writing-music.png');
  await musicButton.click();
  await page.waitForFunction(() => document.querySelector('.editor-music-btn')?.getAttribute('aria-pressed') === 'false');
  assert.match(await musicButton.innerText(), /启动网易云音乐/);
  await waitText('不会因此被强制中断');
  assert.equal(await page.locator('.editor-music-btn .music-bars').count(), 0);

  /* ---------------------------------------------------------------------- */
  /* 2. 自动排版 / 撤销排版 / 自动保存到磁盘                                   */
  /* ---------------------------------------------------------------------- */
  await page.getByRole('button', { name: '自动排版' }).click();
  await page.waitForSelector('.editor-textarea');
  const formatted = await page.locator('.editor-textarea').inputValue();
  assert.ok(formatted.startsWith('\u3000\u3000海雾起来的时候'), '排版后段首应有两个全角空格');
  assert.ok(await page.getByRole('button', { name: '撤销排版' }).isVisible());
  await waitSaved();
  const chapter1File = path.join(sampleDir, '卷01_第一卷 雾港来客', '第001章_雾里的渡灯.md');
  assert.equal(fs.readFileSync(chapter1File, 'utf8'), formatted, '自动保存没有写入章节文件');
  assert.equal(countWords(formatted), expectedFirstCount, '排版不应改变正文字数');
  await page.getByRole('button', { name: '撤销排版' }).click();
  assert.equal(await page.locator('.editor-textarea').inputValue(), firstChapterText);
  await waitSaved();
  await page.getByRole('button', { name: '自动排版' }).click();
  await waitSaved();

  /* ---------------------------------------------------------------------- */
  /* 3. 五类档案：本地快读、手动校订与移除                                     */
  /* ---------------------------------------------------------------------- */
  await page.locator('.rail-btn').filter({ hasText: '设定档案' }).click();
  await page.waitForSelector('.archives-view');
  await page.locator('.archive-run').click();
  await page.waitForSelector('.plot-lead', { timeout: 15_000 });
  assert.match(await page.locator('.plot-lead').innerText(), /关键情节/);
  assert.equal(await page.locator('.plot-timeline li').count(), 3);
  assert.ok(await page.locator('.thread-list li').count() >= 1);

  await page.getByRole('tab', { name: /角色档案/ }).click();
  await page.locator('.archive-run').click();
  await waitCountAtLeast('.character-card', 2);
  const characterText = await page.locator('.character-grid').innerText();
  for (const keyword of ['沈砚舟', '林晚棠', '二十四岁', '二十二岁', '守夜人', '医师', '人类', '玄色长衫', '木簪', '接过父亲留下的渡灯']) {
    assert.ok(characterText.includes(keyword), `角色档案缺少：${keyword}`);
  }

  // 锁定沈砚舟：按钮可见、状态持久，重新本地扫描不会删除锁定角色。
  await page.getByRole('button', { name: '锁定角色 沈砚舟' }).click();
  await page.waitForSelector('.character-card.is-locked');
  assert.equal(await page.getByRole('button', { name: '解锁角色 沈砚舟' }).count(), 1);
  const lockedCardText = await page.locator('.character-card.is-locked').innerText();
  assert.match(lockedCardText, /已锁定/);
  assert.match(lockedCardText, /仅更新职业与经历/);
  await screenshot('02-archives-characters.png');

  await page.locator('.archive-run').click();
  await page.waitForFunction(() => !document.querySelector('.archive-run')?.disabled, null, { timeout: 15_000 });
  await page.waitForTimeout(200);
  assert.equal(await page.locator('.character-card.is-locked').count(), 1);
  assert.match(await page.locator('.character-card.is-locked').innerText(), /沈砚舟/);

  // 手动补充一个角色，再移除，验证档案校订流程。
  await page.getByRole('button', { name: /手动添加角色/ }).click();
  await page.waitForSelector('.record-dialog');
  await page.locator('.record-dialog input.text-input').first().fill('测试角色');
  await page.getByRole('button', { name: /保存到档案/ }).click();
  await page.waitForSelector('.record-dialog', { state: 'detached' });
  await waitText('测试角色');
  await page.getByRole('button', { name: '删除测试角色的档案' }).click();
  await page.waitForSelector('.confirm-dialog');
  await page.getByRole('button', { name: '移除这条档案' }).click();
  await page.waitForSelector('.confirm-dialog', { state: 'detached' });
  await page.waitForTimeout(250);
  assert.equal((await page.locator('.character-grid').innerText()).includes('测试角色'), false);
  assert.equal(await page.locator('.character-card').count(), 2);

  await page.getByRole('tab', { name: /世界观档案/ }).click();
  await page.locator('.archive-run').click();
  await page.waitForSelector('.world-hero');
  const worldText = await page.locator('.world-layout').innerText();
  for (const keyword of ['长夜世界', '苍澜大陆', '霜脊大陆', '雾港城邦', '辉月帝国', '星落海', '白潮河', '沉雾森林', '寂静山脉']) {
    assert.ok(worldText.includes(keyword), `世界观档案缺少：${keyword}`);
  }
  await screenshot('03-archives-world.png');

  await page.getByRole('tab', { name: /怪物档案/ }).click();
  await page.locator('.archive-run').click();
  await page.waitForSelector('.bestiary-card');
  const monsterText = await page.locator('.bestiary-grid').innerText();
  assert.ok(monsterText.includes('雾魇') && monsterText.includes('妖兽') && monsterText.includes('迷失者的恐惧'));

  await page.getByRole('tab', { name: /法术档案/ }).click();
  await page.locator('.archive-run').click();
  await waitCountAtLeast('.spell-card', 2);
  const spellText = await page.locator('.spell-grid').innerText();
  for (const keyword of ['照夜诀', '引魂阵', '自身鲜血点亮渡灯', '雾魇退散', '三盏渡灯为阵眼', '十年寿命']) {
    assert.ok(spellText.includes(keyword), `法术档案缺少：${keyword}`);
  }
  await screenshot('04-archives-spells.png');

  /* ---------------------------------------------------------------------- */
  /* 4. 灵感起名：五个分类、随机、复制与收藏                                   */
  /* ---------------------------------------------------------------------- */
  await page.locator('.rail-btn').filter({ hasText: '灵感起名' }).click();
  await page.waitForSelector('.names-view');
  assert.equal(await page.locator('.name-card').count(), 6);
  const chinaNames = await page.locator('.name-main').allInnerTexts();
  assert.equal(new Set(chinaNames).size, 6);
  await page.getByRole('button', { name: '随机人名' }).click();
  const chinaNames2 = await page.locator('.name-main').allInnerTexts();
  assert.notDeepEqual(chinaNames, chinaNames2, '随机人名应刷新候选');

  for (const category of ['日本', '欧洲', '中亚', '草原民族', '中国']) {
    await page.locator('.category-card').filter({ hasText: category }).click();
    await page.waitForTimeout(100);
    assert.equal(await page.locator('.name-card').count(), 6, `${category} 应生成 6 个名字`);
  }
  await page.locator('.category-card').filter({ hasText: '欧洲' }).click();
  await page.waitForTimeout(120);
  const europeanCards = await page.locator('.name-card').allInnerTexts();
  assert.ok(europeanCards.some((text) => /[A-Za-z]/.test(text)), '欧洲姓名应包含拉丁写法');
  await page.locator('.name-card .favorite-btn').first().click();
  await page.waitForSelector('.favorite-chip');
  assert.equal(await page.locator('.favorite-chip').count(), 1);
  await page.locator('.name-card .copy-name-btn').first().click();
  await page.waitForFunction(() => document.querySelector('.name-card .copy-name-btn')?.textContent.includes('已复制'));
  await screenshot('05-names.png');

  /* ---------------------------------------------------------------------- */
  /* 5. 设置：API 连接、加密密钥、检索配置、编辑器与护眼提醒/闹钟               */
  /* ---------------------------------------------------------------------- */
  await page.locator('.rail-btn').filter({ hasText: '设置' }).click();
  await page.waitForSelector('.settings-view');
  const baseUrlInput = page.locator('input[placeholder="https://api.example.com/v1"]');
  const modelInput = page.locator('input[placeholder="例如：deepseek-chat"]');
  const apiKeyInput = page.locator('input[placeholder="粘贴你的 API 密钥"]');
  await baseUrlInput.fill(`http://127.0.0.1:${port}/v1`);
  await modelInput.fill('mock-model');
  await apiKeyInput.fill('test-key-secret');
  await page.getByRole('button', { name: '测试连接' }).click();
  await page.waitForSelector('.test-result.ok', { timeout: 15_000 });
  assert.match(await page.locator('.test-result.ok').innerText(), /连接成功/);
  await page.getByRole('button', { name: '保存设置' }).click();
  await page.waitForSelector('.all-saved', { timeout: 10_000 });
  await waitText('API 密钥已保存在本机');

  const secretsText = fs.readFileSync(path.join(dataDir, 'secrets.json'), 'utf8');
  assert.equal(secretsText.includes('test-key-secret'), false, '密钥不应以明文写入磁盘');
  assert.ok(JSON.parse(secretsText).apiKey.length > 20, '密钥应被加密保存');

  // 调整编辑器：字号与行距设置写入文件。
  await page.locator('input[aria-label="正文字号"]').focus();
  await page.keyboard.press('ArrowRight');
  await page.locator('input[aria-label="正文行距"]').focus();
  await page.keyboard.press('ArrowRight');
  const settingsSoundSwitch = page.getByRole('switch', { name: '打字机音效' });
  const settingsVolumeSlider = page.locator('input[aria-label="打字机音效音量"]');
  assert.equal(await settingsSoundSwitch.getAttribute('aria-checked'), 'true');
  assert.equal(await settingsVolumeSlider.inputValue(), '0.8');
  assert.equal(await settingsVolumeSlider.isDisabled(), false);
  await settingsSoundSwitch.click();
  assert.equal(await settingsSoundSwitch.getAttribute('aria-checked'), 'false');
  assert.equal(await settingsVolumeSlider.isDisabled(), true, '关闭音效后音量滑杆应禁用');
  await settingsSoundSwitch.click();
  assert.equal(await settingsSoundSwitch.getAttribute('aria-checked'), 'true');
  await settingsVolumeSlider.focus();
  await page.keyboard.press('ArrowRight');
  assert.equal(await settingsVolumeSlider.inputValue(), '0.85');
  const oscillatorsBeforePreview = await page.evaluate(() => window.__typewriterProbe?.oscillators ?? 0);
  await page.getByRole('button', { name: '试听' }).click();
  await page.waitForTimeout(150);
  assert.ok(
    (await page.evaluate(() => window.__typewriterProbe?.oscillators ?? 0)) > oscillatorsBeforePreview,
    '设置页的试听按钮应调用同一套打字机合成音',
  );
  await page.waitForFunction(
    () => !document.querySelector('.toast-stack') || document.querySelector('.toast-stack').children.length === 0,
    null,
    { timeout: 7000 },
  ).catch(() => {});
  const typewriterRow = page.locator('.typewriter-settings-row');
  await typewriterRow.scrollIntoViewIfNeeded();
  await page.waitForTimeout(150);
  await typewriterRow.screenshot({ path: path.join(shotsDir, '06-settings-typewriter.png') });
  await page.getByRole('button', { name: '保存设置' }).click();
  await page.waitForSelector('.all-saved', { timeout: 10_000 });
  const savedSettings = JSON.parse(fs.readFileSync(path.join(dataDir, 'settings.json'), 'utf8'));
  assert.equal(savedSettings.editor.fontSize, 19);
  assert.equal(savedSettings.editor.lineHeight, 2.1);
  assert.equal(savedSettings.editor.typewriterSound, true);
  assert.equal(savedSettings.editor.typewriterVolume, 0.85);
  assert.equal(savedSettings.api.baseUrl, `http://127.0.0.1:${port}/v1`);
  assert.equal(savedSettings.api.model, 'mock-model');
  await screenshot('06-settings.png');

  // 预览休息提醒。
  await page.getByRole('button', { name: '预览休息提醒' }).click();
  await page.waitForSelector('.reminder-modal');
  assert.match(await page.locator('.reminder-modal').innerText(), /护眼|休息/);
  await page.getByRole('button', { name: '我休息好了' }).click();
  await page.waitForSelector('.reminder-modal', { state: 'detached' });

  // 新建每天一次的闹钟。
  await page.locator('.care-pill').click();
  await page.waitForSelector('.care-popover');
  await page.getByRole('button', { name: /新建闹钟/ }).click();
  await page.locator('.alarm-form input[type="time"]').fill('23:45');
  await page.locator('.alarm-form input[type="text"]').fill('测试闹钟');
  await page.locator('.alarm-form').getByRole('button', { name: '添加' }).click();
  await page.waitForSelector('.alarm-row');
  assert.match(await page.locator('.alarm-row').innerText(), /23:45/);
  assert.match(await page.locator('.alarm-row').innerText(), /测试闹钟/);
  await page.keyboard.press('Escape');
  await page.waitForSelector('.care-popover', { state: 'detached' });
  const settingsWithAlarm = JSON.parse(fs.readFileSync(path.join(dataDir, 'settings.json'), 'utf8'));
  assert.equal(settingsWithAlarm.alarms.length, 1);
  assert.equal(settingsWithAlarm.alarms[0].time, '23:45');
  assert.equal(settingsWithAlarm.alarms[0].enabled, true);

  /* ---------------------------------------------------------------------- */
  /* 6. 档案页 AI 精读：验证结构化 JSON 与人工补订后的档案合并                 */
  /* ---------------------------------------------------------------------- */
  await page.locator('.rail-btn').filter({ hasText: '设定档案' }).click();
  await page.waitForSelector('.archives-view');
  await page.getByRole('tab', { name: /角色档案/ }).click();
  // 切换到 AI 精读，再整理一次。
  await page.locator('.archive-tabs + .archive-controls .seg-btn').filter({ hasText: 'AI 精读' }).click();
  await page.locator('.archive-run').click();
  await page.waitForFunction(
    () => document.querySelector('.character-grid')?.textContent.includes('顾川')
      && document.querySelectorAll('.character-card').length === 2,
    null,
    { timeout: 15_000 },
  );
  assert.ok(await page.locator('.result-meta .mode-badge.ai').isVisible());
  assert.match(await page.locator('.character-grid').innerText(), /顾川/);
  assert.match(await page.locator('.character-grid').innerText(), /侦探/);
  const shenCardAfterAI = page.locator('.character-card').filter({ hasText: '沈砚舟' });
  const shenTextAfterAI = await shenCardAfterAI.innerText();
  for (const kept of ['沈砚舟', '二十四岁', '男', '人类', '玄色长衫']) {
    assert.ok(shenTextAfterAI.includes(kept), `锁定角色应保留原字段：${kept}`);
  }
  for (const rejected of ['99岁', '神族', '银发白衣', '女']) {
    assert.equal(shenTextAfterAI.includes(rejected), false, `锁定角色不应被 AI 改写：${rejected}`);
  }
  assert.match(shenTextAfterAI, /灯塔看守人/, '锁定角色的职业应由 AI 新结果更新');
  assert.match(shenTextAfterAI, /重新扫描得到的守夜经历/, '锁定角色的经历应由 AI 新结果更新');
  assert.match(shenTextAfterAI, /已锁定/);
  assert.equal(await page.getByRole('button', { name: '解锁角色 沈砚舟' }).count(), 1);
  assert.equal((await page.locator('.character-grid').innerText()).includes('林晚棠'), false, '未锁定角色可按新结果移除');
  assert.ok(await page.locator('.archive-lock-hint').isVisible());
  const extractRequests = requests.filter((request) => request.path === '/v1/chat/completions' && request.system.includes('小说设定整理编辑'));
  assert.ok(extractRequests.length >= 1);
  assert.match(extractRequests.at(-1).user, /### 第1章 雾里的渡灯/);
  await screenshot('07-archives-ai-characters.png');

  /* ---------------------------------------------------------------------- */
  /* 7. AI 阅稿：真实走通配置、请求、Markdown 报告                             */
  /* ---------------------------------------------------------------------- */
  await page.locator('.rail-btn').filter({ hasText: 'AI 阅稿' }).click();
  await page.waitForSelector('.review-view');
  assert.match(await page.locator('.ai-status-card').innerText(), /已连接|已就位/);
  await page.getByRole('button', { name: '开始阅稿' }).click();
  await page.waitForSelector('.review-report .prose', { timeout: 20_000 });
  const reportText = await page.locator('.review-report .prose').innerText();
  assert.match(reportText, /总评/);
  assert.match(reportText, /长夜渡口的灯不能灭/);
  assert.match(reportText, /修改顺序/);
  const reviewRequest = requests.filter((request) => request.path === '/v1/chat/completions' && request.system.includes('资深小说编辑')).at(-1);
  assert.ok(reviewRequest);
  assert.match(reviewRequest.user, /审稿类型：full/);
  assert.match(reviewRequest.user, /第1章|海雾起来的时候/);
  await screenshot('08-ai-review.png');

  // 审稿结果必须跨页面保留；返回 AI 阅稿页时不应重新请求，也不能变回占位图。
  const reviewRequestCountBeforeLeaving = requests.filter(
    (request) => request.path === '/v1/chat/completions' && request.system.includes('资深小说编辑'),
  ).length;
  await page.locator('.rail-btn').filter({ hasText: '写作台' }).click();
  await page.waitForSelector('.editor-textarea', { timeout: 15_000 });
  await page.locator('.rail-btn').filter({ hasText: 'AI 阅稿' }).click();
  await page.waitForSelector('.review-report .prose', { timeout: 15_000 });
  const persistedReportText = await page.locator('.review-report .prose').innerText();
  assert.match(persistedReportText, /总评/);
  assert.match(persistedReportText, /长夜渡口的灯不能灭/);
  assert.match(persistedReportText, /建议的修改顺序/);
  assert.equal(
    requests.filter((request) => request.path === '/v1/chat/completions' && request.system.includes('资深小说编辑')).length,
    reviewRequestCountBeforeLeaving,
    '返回阅稿页应直接显示上次结果，不应再次请求模型',
  );
  await page.waitForTimeout(350);
  await screenshot('18-review-persisted.png');

  /* ---------------------------------------------------------------------- */
  /* 8. 资料求证：有效引用、无引用回退、越界引用回退、空结果直说不知道          */
  /* ---------------------------------------------------------------------- */
  await page.locator('.rail-btn').filter({ hasText: '资料求证' }).click();
  await page.waitForSelector('.research-view');
  const researchInput = page.locator('.research-input');
  await researchInput.fill('唐代长安城的宵禁制度');
  await page.getByRole('button', { name: '查证' }).click();
  await page.waitForSelector('.answer-card .prose', { timeout: 20_000 });
  assert.ok(await page.locator('.answer-card .mode-badge.ai').isVisible());
  assert.match(await page.locator('.answer-card .prose').innerText(), /宵禁制度/);
  await waitCountAtLeast('.source-card', 2);
  const sourcesText = await page.locator('.source-grid').innerText();
  assert.match(sourcesText, /example\.org/);
  assert.match(sourcesText, /长安十二时辰/);
  const researchRequest = requests.filter((request) => request.path === '/v1/chat/completions' && request.system.includes('资料核查员')).at(-1);
  assert.match(researchRequest.system, /不得使用资料之外的知识/);
  assert.match(researchRequest.user, /excerpt/);
  assert.match(researchRequest.user, /example\.org\/city-curfew/);
  await screenshot('09-research.png');

  // 无引用回答：必须退回原文摘录。
  await researchInput.fill('无引用测试');
  await page.getByRole('button', { name: '查证' }).click();
  await page.waitForSelector('.answer-card .fallback-note', { timeout: 20_000 });
  assert.ok(await page.locator('.answer-card .mode-badge.digest').isVisible());
  assert.match(await page.locator('.answer-card .fallback-note').innerText(), /没有提供有效来源引用/);
  assert.match(await page.locator('.answer-card .prose').innerText(), /检索资料原文摘录/);

  // 越界引用：同样必须回退。
  await researchInput.fill('越界引用测试');
  await page.getByRole('button', { name: '查证' }).click();
  await page.waitForFunction(() => document.querySelector('.answer-card .fallback-note')?.textContent.includes('不存在的来源编号'), null, { timeout: 20_000 });
  assert.ok(await page.locator('.answer-card .mode-badge.digest').isVisible());
  assert.match(await page.locator('.answer-card .prose').innerText(), /检索资料原文摘录/);

  // 空检索结果：不调用模型，直接说明不能据此回答。
  await researchInput.fill('空结果测试');
  await page.getByRole('button', { name: '查证' }).click();
  await page.waitForSelector('.answer-card .mode-badge.none', { timeout: 20_000 });
  assert.match(await page.locator('.answer-card .prose').innerText(), /没有检索到可核实的资料/);
  assert.equal(await page.locator('.source-card').count(), 0);

  /* ---------------------------------------------------------------------- */
  /* 9. 新建书籍 / 分卷 / 章节 → 目录结构、编号、自动保存、自动排版             */
  /* ---------------------------------------------------------------------- */
  await page.locator('.rail-btn').filter({ hasText: '写作台' }).click();
  await page.waitForSelector('.book-card');
  await page.locator('.book-card').click();
  await page.waitForSelector('.book-menu');
  await page.locator('.book-menu-footer').getByRole('button', { name: /新建书籍/ }).click();
  await page.waitForSelector('.name-dialog');
  await page.locator('.name-dialog input.text-input').fill('测试新书');
  await page.getByRole('button', { name: '创建书籍' }).click();
  await page.waitForFunction(() => document.querySelector('.book-card-info strong')?.textContent === '测试新书', null, { timeout: 15_000 });
  await waitText('正等着第一行字');
  const newBookDir = findBookFolder('测试新书');
  assert.ok(newBookDir, '新书应有独立文件夹');
  assert.notEqual(newBookDir, sampleDir);
  assert.match(path.basename(newBookDir), /^测试新书/);

  await page.locator('.binder-actions').getByRole('button', { name: /新建分卷/ }).click();
  await page.waitForSelector('.name-dialog');
  await page.locator('.name-dialog input.text-input').fill('星火卷');
  await page.getByRole('button', { name: '创建分卷' }).click();
  await page.waitForFunction(() => document.querySelector('.volume-title')?.textContent.includes('第一卷 星火卷'), null, { timeout: 15_000 });
  assert.ok(fs.existsSync(path.join(newBookDir, '卷01_第一卷 星火卷')) || fs.readdirSync(newBookDir).some((name) => name.startsWith('卷01_')));

  await page.locator('.binder-actions').getByRole('button', { name: /新建章节/ }).click();
  await page.waitForSelector('.name-dialog');
  await page.locator('.name-dialog input.text-input').fill('起点');
  await page.getByRole('button', { name: '创建并开始写' }).click();
  await page.waitForSelector('.chapter-title', { timeout: 15_000 });
  await page.waitForFunction(() => document.querySelector('.chapter-title')?.textContent.includes('第1章 起点'), null, { timeout: 15_000 });
  const newTextarea = page.locator('.editor-textarea');
  const rawText = '第一段,这是测试。\n\n\n"你好!" 他说,然后离开了...';
  await newTextarea.fill(rawText);
  assert.equal(await newTextarea.inputValue(), rawText);
  assert.equal(
    await page.locator('.writing-count.primary strong').innerText(),
    countWords(rawText).toLocaleString('zh-CN'),
  );
  await waitSaved();
  const newManifest = JSON.parse(fs.readFileSync(path.join(newBookDir, 'book.json'), 'utf8'));
  const newVolume = newManifest.volumes[0];
  const newChapter = newVolume.chapters[0];
  const newChapterPath = path.join(newBookDir, newVolume.folderName, newChapter.fileName);
  assert.ok(fs.existsSync(newChapterPath), '章节应保存在分卷文件夹中');
  assert.match(newChapterPath, /卷01_/);
  assert.match(path.basename(newChapterPath), /^第001章_起点\.md$/);
  assert.equal(fs.readFileSync(newChapterPath, 'utf8'), rawText, '自动保存的内容应与编辑器一致');
  assert.ok(newVolume.folderName.startsWith('卷01_'));
  assert.equal(newChapter.number, 1);
  assert.ok(fs.existsSync(path.join(newBookDir, '.mojian', 'workspace.json')));

  await page.getByRole('button', { name: '自动排版' }).click();
  const expectedFormatted = autoFormat(rawText);
  assert.equal(await newTextarea.inputValue(), expectedFormatted);
  assert.ok(expectedFormatted.startsWith('\u3000\u3000第一段，这是测试。'));
  await waitSaved();
  assert.equal(fs.readFileSync(newChapterPath, 'utf8'), expectedFormatted);
  await screenshot('10-new-book-writing.png');

  // 再次写入并等待，确认二次自动保存与全书字数同步更新。
  const appended = `${expectedFormatted}\n\n第二段补充,字数继续增加!`;
  await newTextarea.fill(appended);
  await waitSaved();
  assert.equal(fs.readFileSync(newChapterPath, 'utf8'), appended);
  assert.equal(
    await page.locator('.writing-count.primary strong').innerText(),
    countWords(appended).toLocaleString('zh-CN'),
  );
  const updatedManifest = JSON.parse(fs.readFileSync(path.join(newBookDir, 'book.json'), 'utf8'));
  assert.equal(updatedManifest.volumes[0].chapters[0].wordCount, countWords(appended));
  assert.equal(await page.locator('.book-card-info small').innerText(), `1 卷 · 1 章 · ${countWords(appended).toLocaleString('zh-CN')} 字`);

  /* ---------------------------------------------------------------------- */
  /* 10. 校验已保存的档案与偏好                                                 */
  /* ---------------------------------------------------------------------- */
  const finalWorkspace = JSON.parse(fs.readFileSync(path.join(sampleDir, '.mojian', 'workspace.json'), 'utf8'));
  for (const type of ['plot', 'characters', 'world', 'monsters', 'spells']) {
    assert.ok(finalWorkspace.archives[type]?.data, `缺少已保存的 ${type} 档案`);
  }
  assert.equal(finalWorkspace.archives.characters.mode, 'ai');
  const savedCharacters = finalWorkspace.archives.characters.data.characters;
  assert.deepEqual(savedCharacters.map((character) => character.name), ['沈砚舟', '顾川']);
  const savedShen = savedCharacters.find((character) => character.name === '沈砚舟');
  assert.equal(savedShen.locked, true);
  assert.equal(savedShen.age, '二十四岁');
  assert.equal(savedShen.gender, '男');
  assert.equal(savedShen.race, '人类');
  assert.match(savedShen.appearance, /玄色长衫/);
  assert.equal(savedShen.occupation, '灯塔看守人');
  assert.match(savedShen.experience, /重新扫描得到的守夜经历/);
  const savedGu = savedCharacters.find((character) => character.name === '顾川');
  assert.equal(savedGu.locked, false);
  assert.equal(finalWorkspace.favorites.length, 1);
  assert.ok(finalWorkspace.review && typeof finalWorkspace.review.content === 'string', 'AI 审稿结果应随书籍持久保存');
  assert.match(finalWorkspace.review.content, /总评/);
  assert.match(finalWorkspace.review.content, /长夜渡口的灯不能灭/);
  assert.equal(finalWorkspace.review.metaLabel, '全面审稿');
  const finalSettings = JSON.parse(fs.readFileSync(path.join(dataDir, 'settings.json'), 'utf8'));
  assert.equal(finalSettings.reminder.enabled, true);
  assert.equal(finalSettings.reminder.intervalMinutes, 30);
  assert.ok(typeof finalSettings.reminder.lastBreakAt === 'number');
  assert.equal(finalSettings.alarms.length, 1);
  assert.equal(finalSettings.editor.typewriterSound, true);
  assert.equal(finalSettings.editor.typewriterVolume, 0.85);
  const appInfo = await page.evaluate(() => window.mojian.app.getInfo());
  assert.equal(appInfo.version, '1.6.2');

  /* ---------------------------------------------------------------------- */
  /* 11. 重启应用：锁定角色与上次审稿报告仍应保留                               */
  /* ---------------------------------------------------------------------- */
  await app.close();
  const restartEnv = { ...launchEnv, ASHITA_E2E_SPLASH_HOLD_MS: '0' };
  app = await electron.launch({ args: ['.', `--user-data-dir=${userDataDir}`], cwd: projectRoot, timeout: 60_000, env: restartEnv });
  page = await app.firstWindow({ timeout: 60_000 });
  watchPage(page);
  await page.waitForLoadState('domcontentloaded');
  await page.waitForSelector('.book-card-info strong', { timeout: 20_000 });
  if ((await page.locator('.book-card-info strong').innerText()) !== '雾港守夜人') {
    await page.locator('.book-card').click();
    await page.waitForSelector('.book-menu');
    await page.locator('.book-menu-item').filter({ hasText: '雾港守夜人' }).click();
    await page.waitForFunction(
      () => document.querySelector('.book-card-info strong')?.textContent === '雾港守夜人',
      null,
      { timeout: 15_000 },
    );
  }
  await page.locator('.rail-btn').filter({ hasText: '写作台' }).click();
  await page.waitForSelector('.editor-sound-btn', { timeout: 15_000 });
  assert.equal(await page.locator('.editor-sound-btn').getAttribute('aria-pressed'), 'true', '重启后仍保留音效开启偏好');
  assert.equal(await page.locator('.editor-music-btn').getAttribute('aria-pressed'), 'false', '网易云开关是会话内状态，重启后回到关闭');
  await page.locator('.rail-btn').filter({ hasText: 'AI 阅稿' }).click();
  await page.waitForSelector('.review-report .prose', { timeout: 15_000 });
  const reportAfterRestart = await page.locator('.review-report .prose').innerText();
  assert.match(reportAfterRestart, /总评/);
  assert.match(reportAfterRestart, /长夜渡口的灯不能灭/);
  assert.match(reportAfterRestart, /建议的修改顺序/);
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(shotsDir, '19-review-restored-after-restart.png') });

  await page.locator('.rail-btn').filter({ hasText: '设定档案' }).click();
  await page.getByRole('tab', { name: /角色档案/ }).click();
  await page.waitForSelector('.character-card.is-locked', { timeout: 15_000 });
  const lockedAfterRestart = await page.locator('.character-card.is-locked').innerText();
  for (const keyword of ['沈砚舟', '二十四岁', '男', '人类', '玄色长衫', '灯塔看守人', '重新扫描得到的守夜经历', '已锁定']) {
    assert.ok(lockedAfterRestart.includes(keyword), `重启后锁定角色缺少：${keyword}`);
  }
  assert.equal(await page.getByRole('button', { name: '解锁角色 沈砚舟' }).count(), 1);
  assert.ok(await page.locator('.character-card').count() === 2);
  assert.match(await page.locator('.character-grid').innerText(), /顾川/);

  await page.waitForTimeout(300);
  assert.deepEqual(logs, [], `渲染进程出现错误：\n${logs.join('\n')}`);
  console.log('E2E PASS');
  console.log(`screenshots: ${shotsDir}`);
  console.log(`library: ${libraryDir}`);
} finally {
  try {
    await app.close();
  } catch {
    // Playwright 退出时若窗口已关闭，忽略。
  }
  await new Promise((resolve) => server.close(resolve));
  if (logs.length > 0) console.error(logs.join('\n'));
}

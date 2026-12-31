import { _electron as electron } from 'playwright-core';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..');
const shotsDir = path.join(projectRoot, 'test-output', 'responsive');
fs.rmSync(shotsDir, { recursive: true, force: true });
fs.mkdirSync(shotsDir, { recursive: true });

const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'ashita-visual-'));
const userDataDir = path.join(tempRoot, 'user-data');
const dataDir = path.join(tempRoot, 'data');
const libraryDir = path.join(tempRoot, 'library');
fs.mkdirSync(dataDir, { recursive: true });
fs.mkdirSync(libraryDir, { recursive: true });
const logs = [];

let app;
try {
  app = await electron.launch({
    args: ['.', `--user-data-dir=${userDataDir}`],
    cwd: projectRoot,
    timeout: 60_000,
    env: {
      ...process.env,
      ASHITA_DATA_DIR: dataDir,
      ASHITA_LIBRARY_DIR: libraryDir,
      ASHITA_E2E: '1',
      ASHITA_DISABLE_NOTIFICATIONS: '1',
    },
  });
  const page = await app.firstWindow({ timeout: 60_000 });
  page.on('console', (message) => {
    if (message.type() === 'error') logs.push(`console: ${message.text()}`);
  });
  page.on('pageerror', (error) => logs.push(`pageerror: ${error.message}`));
  await page.waitForLoadState('domcontentloaded');
  await page.waitForSelector('text=用示例书体验', { timeout: 20_000 });

  async function resize(width, height) {
    await app.evaluate(({ BrowserWindow }, size) => {
      BrowserWindow.getAllWindows()[0].setContentSize(size.width, size.height, false);
    }, { width, height });
    await page.waitForTimeout(350);
  }

  async function viewportMetrics() {
    return page.evaluate(() => ({
      width: window.innerWidth,
      height: window.innerHeight,
      docScrollWidth: document.documentElement.scrollWidth,
      bodyScrollWidth: document.body.scrollWidth,
    }));
  }

  for (const [width, height] of [[1080, 700], [1366, 768], [1440, 900]]) {
    await resize(width, height);
    const metrics = await viewportMetrics();
    if (metrics.docScrollWidth > metrics.width + 1 || metrics.bodyScrollWidth > metrics.width + 1) {
      const offenders = await page.evaluate(() => [...document.querySelectorAll('body *')]
        .map((node) => {
          const rect = node.getBoundingClientRect();
          return {
            tag: node.tagName.toLowerCase(),
            cls: typeof node.className === 'string' ? node.className : '',
            left: Math.round(rect.left),
            right: Math.round(rect.right),
            width: Math.round(rect.width),
            overflowX: getComputedStyle(node).overflowX,
          };
        })
        .filter((item) => item.width > 0 && (item.right > window.innerWidth + 1 || item.left < -1))
        .slice(0, 25));
      console.log('overflow at', width, metrics, offenders);
    }
    // 无边框窗口在不同 DPI 下可能多出 1–2 个像素，以实际视口为准。
    assert.ok(Math.abs(metrics.width - width) <= 2, `窗口内容宽度应接近 ${width}，实际 ${metrics.width}`);
    assert.ok(Math.abs(metrics.height - height) <= 2, `窗口内容高度应接近 ${height}，实际 ${metrics.height}`);
    assert.ok(metrics.docScrollWidth <= metrics.width + 1, `${width}px 下欢迎页不应出现横向溢出`);
    assert.ok(metrics.bodyScrollWidth <= metrics.width + 1, `${width}px 下欢迎页正文不应出现横向溢出`);
    const layout = await page.evaluate(() => {
      const rect = (selector) => document.querySelector(selector)?.getBoundingClientRect();
      const grid = rect('.welcome-grid');
      const portrait = rect('.welcome-portrait');
      const copy = rect('.welcome-copy');
      return {
        gridLeft: grid.left,
        gridRight: grid.right,
        portraitTop: portrait.top,
        portraitBottom: portrait.bottom,
        portraitLeft: portrait.left,
        copyRight: copy.right,
        copyHeight: copy.height,
        viewportHeight: window.innerHeight,
        imageVisible: document.querySelector('.welcome-portrait img').complete,
      };
    });
    assert.ok(layout.gridLeft >= 0 && layout.gridRight <= metrics.width + 1, `${width}px 下欢迎页两栏应位于视口内`);
    assert.ok(layout.copyRight <= layout.portraitLeft, `${width}px 下左侧文案不应压到人物画框`);
    assert.ok(layout.imageVisible, '欢迎页人物图应加载');
    await page.screenshot({ path: path.join(shotsDir, `welcome-${width}x${height}.png`) });
    console.log(
      `welcome ${width}x${height}: actual ${metrics.width}x${metrics.height}, copy height ${Math.round(layout.copyHeight)}, portrait ${Math.round(layout.portraitTop)}–${Math.round(layout.portraitBottom)} / viewport ${layout.viewportHeight}`,
    );
  }

  await resize(1080, 700);
  await page.getByRole('button', { name: '用示例书体验' }).click();
  await page.waitForSelector('.chapter-title', { timeout: 20_000 });
  assert.equal(await page.locator('.editor-topbar-right .editor-style').isVisible(), false, '1080px 下应隐藏较长的字体信息，给两个开关留出空间');
  const editorLayout = await page.evaluate(() => {
    const sound = document.querySelector('.editor-sound-btn').getBoundingClientRect();
    const volume = document.querySelector('.editor-volume-btn').getBoundingClientRect();
    const music = document.querySelector('.editor-music-btn').getBoundingClientRect();
    const topbar = document.querySelector('.editor-topbar-right').getBoundingClientRect();
    const shell = document.querySelector('.editor-shell').getBoundingClientRect();
    const textarea = document.querySelector('.editor-textarea');
    const headingText = document.querySelector('.chapter-heading-text').getBoundingClientRect();
    const chapterTools = document.querySelector('.chapter-tools').getBoundingClientRect();
    const illustration = document.querySelector('.illustration-trigger');
    const illustrationRect = illustration.getBoundingClientRect();
    return {
      viewportWidth: window.innerWidth,
      docScrollWidth: document.documentElement.scrollWidth,
      soundLeft: sound.left,
      soundRight: sound.right,
      volumeLeft: volume.left,
      volumeRight: volume.right,
      musicLeft: music.left,
      musicRight: music.right,
      topbarLeft: topbar.left,
      topbarRight: topbar.right,
      shellLeft: shell.left,
      shellRight: shell.right,
      soundVisible: sound.width > 0 && sound.height > 0,
      volumeVisible: volume.width > 0 && volume.height > 0,
      musicVisible: music.width > 0 && music.height > 0,
      soundScrollWidth: document.querySelector('.editor-sound-btn').scrollWidth,
      soundClientWidth: document.querySelector('.editor-sound-btn').clientWidth,
      volumeScrollWidth: document.querySelector('.editor-volume-btn').scrollWidth,
      volumeClientWidth: document.querySelector('.editor-volume-btn').clientWidth,
      musicScrollWidth: document.querySelector('.editor-music-btn').scrollWidth,
      musicClientWidth: document.querySelector('.editor-music-btn').clientWidth,
      textareaVisible: textarea.getBoundingClientRect().height > 200,
      headingTextRight: headingText.right,
      chapterToolsLeft: chapterTools.left,
      chapterToolsRight: chapterTools.right,
      illustrationVisible: illustrationRect.width > 0 && illustrationRect.height > 0,
      illustrationLeft: illustrationRect.left,
      illustrationRight: illustrationRect.right,
      illustrationScrollWidth: illustration.scrollWidth,
      illustrationClientWidth: illustration.clientWidth,
    };
  });
  assert.ok(editorLayout.docScrollWidth <= editorLayout.viewportWidth + 1, '写作台不应横向溢出');
  assert.ok(editorLayout.soundVisible && editorLayout.volumeVisible && editorLayout.musicVisible, '最小窗口下音效、音量与音乐三个按钮都应显示');
  assert.ok(editorLayout.soundLeft >= editorLayout.shellLeft && editorLayout.musicRight <= editorLayout.shellRight + 1, '三个按钮应位于编辑框内');
  assert.ok(editorLayout.soundRight <= editorLayout.volumeLeft && editorLayout.volumeRight <= editorLayout.musicLeft, '音效、音量与音乐按钮不应重叠');
  assert.ok(editorLayout.soundScrollWidth <= editorLayout.soundClientWidth + 1, '音效按钮文字不应被裁切');
  assert.ok(editorLayout.volumeScrollWidth <= editorLayout.volumeClientWidth + 1, '音量按钮文字不应被裁切');
  assert.ok(editorLayout.musicScrollWidth <= editorLayout.musicClientWidth + 1, '音乐按钮文字不应被裁切');
  assert.ok(editorLayout.textareaVisible, '最小窗口下正文编辑区仍应可见');
  assert.ok(editorLayout.illustrationVisible, '最小窗口下“生成章节插图”按钮应显示');
  assert.ok(
    editorLayout.chapterToolsLeft >= editorLayout.headingTextRight - 1,
    '章节插图工具栏不应与章节标题重叠',
  );
  assert.ok(
    editorLayout.illustrationLeft >= editorLayout.chapterToolsLeft - 1
      && editorLayout.illustrationRight <= editorLayout.chapterToolsRight + 1,
    '章节插图按钮应位于章节工具栏内',
  );
  assert.ok(
    editorLayout.illustrationScrollWidth <= editorLayout.illustrationClientWidth + 1,
    '章节插图按钮文字不应被裁切',
  );
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(shotsDir, 'writing-1080x700.png') });

  await page.locator('.editor-volume-btn').click();
  await page.waitForSelector('.sound-volume-popover');
  await page.waitForTimeout(300);
  const smallViewport = await page.evaluate(() => ({ width: window.innerWidth, height: window.innerHeight }));
  const volumePopoverBox = await page.locator('.sound-volume-popover').boundingBox();
  assert.ok(volumePopoverBox && volumePopoverBox.x >= 0 && volumePopoverBox.x + volumePopoverBox.width <= smallViewport.width + 1, '最小窗口下音量浮层不应超出右边界');
  assert.ok(volumePopoverBox.y >= 0 && volumePopoverBox.y + volumePopoverBox.height <= smallViewport.height + 1, '最小窗口下音量浮层不应超出下边界');
  await page.screenshot({ path: path.join(shotsDir, 'volume-popover-1080x700.png') });
  await page.keyboard.press('Escape');
  await page.waitForSelector('.sound-volume-popover', { state: 'detached' });

  // 新增的 AI 扩写页在 1080px 下不应横向溢出，六步流程均可见。
  await page.locator('.rail-btn').filter({ hasText: 'AI 扩写' }).click();
  await page.waitForSelector('.expand-view');
  assert.equal(await page.locator('.expand-step').count(), 6);
  const expandOverflow = await page.evaluate(() => ({
    main: document.querySelector('.main-area').scrollWidth - document.querySelector('.main-area').clientWidth,
    body: document.body.scrollWidth - window.innerWidth,
    setupRight: document.querySelector('.expand-setup')?.getBoundingClientRect().right,
  }));
  assert.ok(expandOverflow.main <= 1 && expandOverflow.body <= 1, 'AI 扩写页不应横向溢出');
  await page.screenshot({ path: path.join(shotsDir, 'expand-1080x700.png') });

  // 角色档案与选择人设图的弹窗在最小窗口内应可用。
  await page.locator('.rail-btn').filter({ hasText: '设定档案' }).click();
  await page.waitForSelector('.archives-view');
  await page.getByRole('tab', { name: /角色档案/ }).click();
  await page.locator('.archive-run').click();
  await page.waitForFunction(() => document.querySelectorAll('.character-card').length >= 2, null, { timeout: 15_000 });
  await page.locator('.portrait-workbench-bar').getByRole('button', { name: /绘制人设图/ }).click();
  await page.waitForSelector('.portrait-studio-dialog');
  await page.waitForTimeout(350);
  const dialogBox = await page.locator('.portrait-studio-dialog').boundingBox();
  assert.ok(dialogBox && dialogBox.x >= 0 && dialogBox.x + dialogBox.width <= smallViewport.width + 1, '1080px 下绘画弹窗不应超宽');
  assert.ok(dialogBox.y >= 0 && dialogBox.y + dialogBox.height <= smallViewport.height + 1, '1080px 下绘画弹窗不应超高');
  await page.screenshot({ path: path.join(shotsDir, 'portrait-studio-1080x700.png') });
  await page.getByRole('button', { name: '关闭人设图绘制' }).click();
  await page.waitForSelector('.portrait-studio-dialog', { state: 'detached' });

  // 设置页底部的制作信息与免责声明在最小窗口下应完整显示在视口内。
  await page.locator('.rail-btn').filter({ hasText: '设置' }).click();
  await page.waitForSelector('.settings-view');
  const credits = page.locator('.settings-credits');
  await credits.scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  const creditsText = await credits.innerText();
  for (const expected of ['制作人', 'kokonri', 'Agnes AI、DeepSeek Harness', '444289134@qq.com', '不收费', '诈骗', '警方']) {
    assert.ok(creditsText.includes(expected), `设置页脚注缺少：${expected}`);
  }
  const creditsBox = await credits.boundingBox();
  assert.ok(
    creditsBox && creditsBox.x >= 0 && creditsBox.x + creditsBox.width <= smallViewport.width + 1
      && creditsBox.y >= 0 && creditsBox.y + creditsBox.height <= smallViewport.height + 1,
    '设置页制作信息与免责声明在最小窗口下不应超出视口',
  );
  await page.screenshot({ path: path.join(shotsDir, 'settings-credits-1080x700.png') });

  const overflow = await page.evaluate(() => ({
    main: document.querySelector('.main-area').scrollWidth - document.querySelector('.main-area').clientWidth,
    body: document.body.scrollWidth - window.innerWidth,
  }));
  assert.ok(overflow.main <= 1 && overflow.body <= 1, '最小窗口下主内容不应横向溢出');
  assert.deepEqual(logs, [], `视觉检查时渲染进程出现错误：\n${logs.join('\n')}`);
  console.log('VISUAL PASS');
  console.log(`screenshots: ${shotsDir}`);
} finally {
  try {
    await app?.close();
  } catch {
    // 已关闭时忽略。
  }
  try {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  } catch {
    // Windows 短暂占用临时目录时忽略，测试结束由系统清理。
  }
  if (logs.length > 0) console.error(logs.join('\n'));
}

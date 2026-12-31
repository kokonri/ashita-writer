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

const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'mojian-reminders-'));
const userDataDir = path.join(tempRoot, 'user-data');
const logs = [];

function hhmm(date) {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

function writeSettings(dataDir, settings) {
  fs.mkdirSync(dataDir, { recursive: true });
  fs.writeFileSync(path.join(dataDir, 'settings.json'), JSON.stringify(settings, null, 2), 'utf8');
}

async function launch(dataDir, libraryDir) {
  const app = await electron.launch({
    args: ['.', `--user-data-dir=${userDataDir}`],
    cwd: projectRoot,
    timeout: 60_000,
    env: {
      ...process.env,
      MOJIAN_DATA_DIR: dataDir,
      MOJIAN_LIBRARY_DIR: libraryDir,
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

try {
  /* ---------------------------------------------------------------------- */
  /* 1. 30 分钟休息计时到点：应自动弹出护眼提醒，可稍后 5 分钟                  */
  /* ---------------------------------------------------------------------- */
  const data1 = path.join(tempRoot, 'data-break');
  const lib1 = path.join(tempRoot, 'library-break');
  fs.mkdirSync(lib1, { recursive: true });
  const intervalMinutes = 30;
  writeSettings(data1, {
    reminder: {
      enabled: true,
      intervalMinutes,
      // 给应用启动留出余量；若写入时已经过期，产品会按“尚未到点”重新计时。
      lastBreakAt: Date.now() - intervalMinutes * 60_000 + 6000,
    },
    alarms: [],
  });
  {
    const { app, page } = await launch(data1, lib1);
    await page.waitForSelector('.reminder-modal', { timeout: 15_000 });
    const text = await page.locator('.reminder-modal').innerText();
    assert.match(text, /给眼睛放个小假/);
    assert.match(text, /30 分钟/);
    assert.match(text, /20 秒/);
    await page.waitForTimeout(450);
    await page.screenshot({ path: path.join(shotsDir, '11-break-reminder.png') });

    await page.getByRole('button', { name: '5 分钟后再提醒' }).click();
    await page.waitForSelector('.reminder-modal', { state: 'detached' });
    await page.waitForTimeout(700);
    const pillText = (await page.locator('.care-pill').innerText()).replace(/\s+/g, ' ');
    const match = pillText.match(/下次休息 (\d{2}):(\d{2})/);
    assert.ok(match, `顶栏应显示倒计时，实际：${pillText}`);
    const minutesLeft = Number(match[1]);
    assert.ok(minutesLeft === 4 || (minutesLeft === 5 && Number(match[2]) === 0), `稍后提醒应为约 5 分钟，实际 ${match[0]}`);

    // 弹窗未再次出现（说明稍后提醒生效）。
    assert.equal(await page.locator('.reminder-modal').count(), 0);
    await app.close();
  }

  /* ---------------------------------------------------------------------- */
  /* 2. 每日闹钟到点：应自动弹出闹钟提醒，可确认关闭                            */
  /* ---------------------------------------------------------------------- */
  const data2 = path.join(tempRoot, 'data-alarm');
  const lib2 = path.join(tempRoot, 'library-alarm');
  fs.mkdirSync(lib2, { recursive: true });
  const now = new Date();
  if (now.getSeconds() >= 52) {
    // 避免跨越分钟边界导致写入的 HH:mm 已经过期。
    await new Promise((resolve) => setTimeout(resolve, (61 - now.getSeconds()) * 1000));
  }
  const alarmTime = hhmm(new Date());
  writeSettings(data2, {
    reminder: { enabled: false, intervalMinutes: 30, lastBreakAt: null },
    alarms: [{ id: 'test-alarm', time: alarmTime, label: '夜间收笔', enabled: true }],
  });
  {
    const { app, page } = await launch(data2, lib2);
    await page.waitForSelector('.reminder-modal', { timeout: 10_000 });
    const text = await page.locator('.reminder-modal').innerText();
    assert.match(text, /闹钟 · 夜间收笔/);
    assert.match(text, new RegExp(alarmTime.replace(':', ':')));
    assert.match(text, /知道了/);
    await page.waitForTimeout(450);
    await page.screenshot({ path: path.join(shotsDir, '12-alarm-reminder.png') });
    await page.getByRole('button', { name: '知道了' }).click();
    await page.waitForSelector('.reminder-modal', { state: 'detached' });
    await page.waitForTimeout(1300);
    assert.equal(await page.locator('.reminder-modal').count(), 0, '同一分钟内确认后的闹钟不应立刻重复弹出');
    await app.close();
  }

  /* ---------------------------------------------------------------------- */
  /* 3. 关闭窗口时立即落盘：未等到防抖的正文也不能丢                            */
  /* ---------------------------------------------------------------------- */
  const data3 = path.join(tempRoot, 'data-close');
  const lib3 = path.join(tempRoot, 'library-close');
  fs.mkdirSync(lib3, { recursive: true });
  writeSettings(data3, {
    reminder: { enabled: false, intervalMinutes: 30, lastBreakAt: null },
    alarms: [],
  });
  const unsavedText = '窗外的雨还没有停,我却要先合上这一页.但最后一个字,必须被留下!';
  let bookDir = null;
  let chapterFile = null;
  {
    const { app, page } = await launch(data3, lib3);
    await page.getByRole('button', { name: '创建第一本书' }).first().click();
    await page.waitForSelector('.name-dialog');
    await page.locator('.name-dialog input.text-input').fill('关闭测试');
    await page.getByRole('button', { name: '创建书籍' }).click();
    await page.waitForFunction(() => document.querySelector('.book-card-info strong')?.textContent === '关闭测试', null, { timeout: 15_000 });
    await page.locator('.binder-actions').getByRole('button', { name: /新建章节/ }).click();
    await page.waitForSelector('.name-dialog');
    await page.locator('.name-dialog input.text-input').fill('最后一刻');
    await page.getByRole('button', { name: '创建并开始写' }).click();
    await page.waitForSelector('.editor-textarea', { timeout: 15_000 });
    await page.locator('.editor-textarea').fill(unsavedText);
    // 不等待 650ms 防抖，直接点击窗口关闭按钮。
    await page.locator('.window-close').click();
    await app.waitForEvent('close', { timeout: 10_000 }).catch(() => {});
    await page.waitForTimeout(250).catch(() => {});
  }
  const dirs = fs.readdirSync(lib3, { withFileTypes: true }).filter((entry) => entry.isDirectory());
  bookDir = path.join(lib3, dirs[0].name);
  const manifest = JSON.parse(fs.readFileSync(path.join(bookDir, 'book.json'), 'utf8'));
  const volumeFolder = manifest.volumes[0].folderName;
  const chapterName = manifest.volumes[0].chapters[0].fileName;
  chapterFile = path.join(bookDir, volumeFolder, chapterName);
  assert.ok(fs.existsSync(chapterFile), '关闭时章节文件不存在');
  assert.equal(fs.readFileSync(chapterFile, 'utf8'), unsavedText, '关闭窗口前没有把待保存正文写入磁盘');
  {
    const { app, page } = await launch(data3, lib3);
    await page.waitForSelector('.editor-textarea', { timeout: 15_000 });
    assert.equal(await page.locator('.editor-textarea').inputValue(), unsavedText, '重新打开后应恢复最后输入的文字');
    await app.close();
  }

  assert.deepEqual(logs, [], `渲染进程出现错误：\n${logs.join('\n')}`);
  console.log('REMINDERS & CLOSE-SAVE E2E PASS');
} finally {
  if (logs.length > 0) console.error(logs.join('\n'));
  try {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  } catch {
    // 忽略临时目录清理失败。
  }
}

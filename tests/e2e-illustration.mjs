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
const fixtureShen = fs.readFileSync(path.join(__dirname, 'fixtures', 'portraits', 'shen-yanzhou.jpg')).toString('base64');
const fixtureLin = fs.readFileSync(path.join(__dirname, 'fixtures', 'portraits', 'lin-wantang.jpg')).toString('base64');
fs.mkdirSync(shotsDir, { recursive: true });

const scenePlan = {
  scenes: [
    {
      title: '雾夜渡口',
      summary: '沈砚舟在栈桥尽头举起渡灯，林晚棠提着药箱从海雾中走近，两个人在长夜渡口第一次相对。',
      characters: ['沈砚舟', '林晚棠'],
      imagePrompt: '深蓝雾夜里，木栈桥和渡口的旧灯柱立在白潮河与星落海交汇处；年轻的玄衣守夜人高举一灯，灯光在潮湿木板上投出暖色水光，长发木簪的女医师提着旧药箱从雾中走来，两人隔着灯光相对，远处是海雾、船影和木栏。',
    },
  ],
  primary: 0,
};
const chatRequests = [];
const imageRequests = [];
const server = http.createServer(async (req, res) => {
  let raw = '';
  for await (const chunk of req) raw += chunk;
  const body = JSON.parse(raw || '{}');
  const sendJson = (payload) => {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(payload));
  };
  if (req.url === '/v1/images/generations') {
    imageRequests.push({ headers: req.headers, body });
    const chapterCall = imageRequests.length - 3;
    const encoded = chapterCall < 0
      ? fixtureShen
      : chapterCall % 2 === 0
        ? fixtureShen
        : fixtureLin;
    sendJson({ created: Math.floor(Date.now() / 1000), data: [{ b64_json: encoded }] });
    return;
  }
  if (req.url === '/v1/chat/completions') {
    chatRequests.push({ headers: req.headers, body });
    const system = body.messages?.find((message) => message.role === 'system')?.content || '';
    const content = system.includes('分镜编辑') ? JSON.stringify(scenePlan) : '连接成功';
    sendJson({
      id: 'agnes-scene-mock',
      object: 'chat.completion',
      model: body.model || 'agnes-3.0-flash',
      choices: [{ index: 0, message: { role: 'assistant', content }, finish_reason: 'stop' }],
    });
    return;
  }
  res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify({ error: { message: 'mock route not found' } }));
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const mockUrl = `http://127.0.0.1:${server.address().port}`;

const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'ashita-illustration-'));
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
  ASHITA_AGNES_CHAT_ENDPOINT: `${mockUrl}/v1/chat/completions`,
};
delete appEnv.AGNES_API_KEY;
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

async function waitWorkspace(folder, predicate, timeout = 10000) {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    try {
      const workspace = JSON.parse(fs.readFileSync(path.join(folder, '.mojian', 'workspace.json'), 'utf8'));
      if (predicate(workspace)) return workspace;
    } catch {
      // 工作区文件可能正在原子替换。
    }
    await new Promise((resolve) => setTimeout(resolve, 80));
  }
  throw new Error('等待工作区写入超时');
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
  const book = JSON.parse(fs.readFileSync(path.join(bookFolder, 'book.json'), 'utf8'));
  const firstChapter = book.volumes[0].chapters[0];

  // 保存 Agnes 免费 Key；章节插图仍会走同一 Agnes Key。
  await page.locator('.rail-btn').filter({ hasText: '设置' }).click();
  await page.waitForSelector('.settings-view');
  await page.getByLabel('Agnes API 密钥').fill('feature-illustration-agnes-key');
  await page.getByRole('button', { name: '保存设置' }).click();
  await page.waitForSelector('.all-saved', { timeout: 10_000 });
  await waitToastsGone();

  // 为两位角色各生成一张人设图，供章节插图作为参考图。
  await page.locator('.rail-btn').filter({ hasText: '设定档案' }).click();
  await page.waitForSelector('.archives-view');
  await page.getByRole('tab', { name: /角色档案/ }).click();
  await page.locator('.archive-run').click();
  await page.waitForFunction(() => document.querySelectorAll('.character-card').length >= 2, null, { timeout: 15_000 });
  await page.locator('.portrait-workbench-bar').getByRole('button', { name: /绘制人设图/ }).click();
  await page.waitForSelector('.portrait-studio-dialog');
  await page.getByRole('checkbox', { name: /选择.*沈砚舟.*绘制人设图/ }).check();
  await page.getByRole('checkbox', { name: /选择.*林晚棠.*绘制人设图/ }).check();
  await page.getByRole('button', { name: /绘制所选/ }).click();
  await page.waitForFunction(
    () => document.querySelectorAll('.portrait-pick-thumb.has-image').length === 2,
    null,
    { timeout: 30_000 },
  );
  await page.waitForFunction(() => !document.querySelector('.portrait-progress'), null, { timeout: 20_000 });
  assert.equal(imageRequests.length, 2, '两张人设图应各调用一次 Agnes 图像接口');
  await waitWorkspace(bookFolder, (workspace) => (
    workspace.archives.characters?.data?.characters?.filter((character) => character.portrait?.fileName).length >= 2
  ));
  await page.getByRole('button', { name: '关闭人设图绘制' }).click();
  await page.waitForSelector('.portrait-studio-dialog', { state: 'detached' });

  // 返回写作台：进入章节、等待、切换视图都不应自动触发生成。
  await page.locator('.rail-btn').filter({ hasText: '写作台' }).click();
  await page.waitForSelector('.editor-textarea');
  await page.waitForSelector('.illustration-trigger');
  assert.match(await page.locator('.illustration-trigger').innerText(), /生成章节插图/);
  await page.waitForTimeout(900);
  assert.equal(chatRequests.length, 0, '打开章节不应自动调用场景分析');
  assert.equal(imageRequests.length, 2, '打开章节不应自动生成新插图');

  // 一键按钮：先由 Agnes 分析场景，再把两角色人设图作为参考图创作章节插图。
  await page.locator('.illustration-trigger').click();
  await page.waitForSelector('.illustration-dialog');
  await page.waitForSelector('.illustration-dialog .illustration-preview img', { timeout: 30_000 });
  await page.waitForFunction(
    () => document.querySelector('.illustration-dialog .illustration-preview img')?.complete
      && document.querySelector('.illustration-dialog .illustration-preview img')?.naturalWidth > 0,
    null,
    { timeout: 15_000 },
  );
  await page.getByRole('button', { name: '确认保存', exact: true }).waitFor({ state: 'visible' });
  await waitToastsGone();
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(shotsDir, 'chapter-illustration-dialog.png') });

  assert.equal(chatRequests.length, 1, '一次点击应触发一次 Agnes 场景分析');
  const sceneRequest = chatRequests[0];
  assert.equal(sceneRequest.body.model, 'agnes-3.0-flash');
  assert.equal(sceneRequest.headers.authorization, 'Bearer feature-illustration-agnes-key');
  assert.match(sceneRequest.body.messages[0].content, /分镜编辑/);
  const userText = sceneRequest.body.messages[1].content;
  assert.ok(userText.includes('沈砚舟') && userText.includes('林晚棠'), '场景分析应提供角色档案名单');
  assert.ok(userText.includes('长夜渡口') && userText.includes('渡灯'), '场景分析应读取章节原文');
  assert.equal(imageRequests.length, 3, '场景分析完成后应调用一次 Agnes 图像接口');
  const renderRequest = imageRequests[2];
  assert.equal(renderRequest.headers.authorization, 'Bearer feature-illustration-agnes-key');
  assert.equal(renderRequest.body.model, 'agnes-image-2.5-flash');
  assert.equal(renderRequest.body.size, '2K');
  assert.equal(renderRequest.body.ratio, '3:2');
  assert.equal(renderRequest.body.return_base64, undefined);
  assert.equal(renderRequest.body.extra_body.response_format, 'b64_json');
  assert.equal(renderRequest.body.extra_body.image.length, 2, '章节插图应附带两位角色的人设图');
  assert.ok(renderRequest.body.extra_body.image.every((item) => item.startsWith('data:image/jpeg;base64,')));
  for (const expected of ['雾夜渡口', '沈砚舟', '林晚棠', '不要把角色替换成随机人物', '不要照抄参考图原有的背景、姿势或构图', 'Masterpiece 2D Japanese anime illustration']) {
    assert.ok(renderRequest.body.prompt.includes(expected), `章节插图请求缺少：${expected}`);
  }
  assert.match(await page.locator('.illustration-scene-title').innerText(), /雾夜渡口/);
  assert.match(await page.locator('.illustration-refs').innerText(), /沈砚舟[\s\S]*林晚棠/);
  assert.equal(await page.getByRole('button', { name: '确认保存', exact: true }).isVisible(), true);
  assert.equal(await page.getByRole('button', { name: '重新绘图', exact: true }).isVisible(), true);
  assert.match(await page.locator('.illustration-status').innerText(), /待确认：尚未保存到书库/);
  assert.match(await page.locator('.illustration-target').innerText(), /《雾港守夜人》第一卷 第001章\.jpg/);
  assert.match(await page.locator('.illustration-target').innerText(), /本书 \/ 插图 \/ 第一卷 雾港来客/);

  const illustrationRoot = path.join(bookFolder, '插图');
  const draftDir = path.join(bookFolder, '.mojian', 'illustration-drafts');
  assert.equal(fs.existsSync(illustrationRoot), false, '未确认的预览不应进入正式插图文件夹');
  assert.ok(fs.existsSync(draftDir), '待确认预览应保存在隐藏草稿区');
  const pendingJpgName = fs.readdirSync(draftDir).find((name) => name.endsWith('.jpg'));
  const pendingMetaName = fs.readdirSync(draftDir).find((name) => name.endsWith('.json'));
  assert.ok(pendingJpgName && pendingMetaName, '待确认预览应有 JPEG 与元数据');
  const pendingJpgPath = path.join(draftDir, pendingJpgName);
  const pendingMeta = JSON.parse(fs.readFileSync(path.join(draftDir, pendingMetaName), 'utf8'));
  assert.equal(pendingMeta.status, 'pending');
  assert.equal(pendingMeta.chapterId, firstChapter.id);
  assert.equal(pendingMeta.provider, 'agnes');
  assert.equal(pendingMeta.analysisSource, 'agnes');
  assert.equal(pendingMeta.analysisModel, 'agnes-3.0-flash');
  assert.equal(pendingMeta.scene.title, '雾夜渡口');
  assert.deepEqual(pendingMeta.references.map((item) => item.name), ['沈砚舟', '林晚棠']);
  assert.equal(pendingMeta.relativePath, '插图/第一卷 雾港来客/《雾港守夜人》第一卷 第001章.jpg');
  const firstDraftBytes = fs.readFileSync(pendingJpgPath);
  assert.ok(firstDraftBytes.length > 1000);
  assert.deepEqual([...firstDraftBytes.subarray(0, 3)], [0xff, 0xd8, 0xff]);

  // 只关闭弹窗不会确认保存；按钮提示作者仍需确认，且不产生新请求。
  await page.getByRole('button', { name: '关闭章节插图' }).click();
  await page.waitForSelector('.illustration-dialog', { state: 'detached' });
  await page.waitForFunction(
    () => /确认本章插图/.test(document.querySelector('.illustration-trigger')?.textContent || ''),
  );
  assert.equal(fs.existsSync(illustrationRoot), false, '关闭弹窗不应自动保存待确认预览');
  assert.equal(chatRequests.length, 1);
  assert.equal(imageRequests.length, 3);

  // 再次打开仍显示待确认预览，不会重新调用 AI，也不会自动保存。
  await page.locator('.illustration-trigger').click();
  await page.waitForSelector('.illustration-dialog .illustration-preview img');
  assert.match(await page.locator('.illustration-status').innerText(), /待确认：尚未保存到书库/);
  assert.equal(chatRequests.length, 1);
  assert.equal(imageRequests.length, 3);
  assert.equal(fs.existsSync(illustrationRoot), false);

  // 作者选择“重新绘图”时才再次调用两个 Agnes 接口，正式插图仍未产生。
  const firstDraftDataUrl = await page.locator('.illustration-dialog .illustration-preview img').getAttribute('src');
  await page.getByRole('button', { name: '重新绘图', exact: true }).click();
  await page.waitForFunction(
    (oldSrc) => {
      const img = document.querySelector('.illustration-dialog .illustration-preview img');
      const confirm = [...document.querySelectorAll('.illustration-dialog button')]
        .find((button) => button.textContent.includes('确认保存'));
      return img && img.src !== oldSrc && !document.querySelector('.illustration-loading')
        && confirm && !confirm.disabled;
    },
    firstDraftDataUrl,
    { timeout: 30_000 },
  );
  await page.waitForTimeout(250);
  assert.equal(chatRequests.length, 2, '重新绘图应重新分析场景');
  assert.equal(imageRequests.length, 4, '重新绘图应再次调用 Agnes 图像模型');
  assert.equal(fs.existsSync(illustrationRoot), false, '重新绘图后仍须作者确认保存');
  const secondDraftBytes = fs.readFileSync(pendingJpgPath);
  assert.equal(secondDraftBytes.equals(firstDraftBytes), false, '重新绘图应产生新的预览文件');

  // 作者确认保存：不调用 AI，正式插图才按书名/卷/章命名并写入“插图\卷名”。
  await page.getByRole('button', { name: '确认保存', exact: true }).click();
  await page.waitForSelector('.illustration-status.is-saved', { timeout: 15_000 });
  await waitToastsGone();
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(shotsDir, 'chapter-illustration-saved.png') });
  assert.equal(chatRequests.length, 2, '确认保存不应调用 Agnes 文本模型');
  assert.equal(imageRequests.length, 4, '确认保存不应调用 Agnes 图像模型');
  const expectedName = '《雾港守夜人》第一卷 第001章.jpg';
  const firstVolumeFolder = path.join(illustrationRoot, '第一卷 雾港来客');
  const expectedFile = path.join(firstVolumeFolder, expectedName);
  assert.equal(fs.existsSync(expectedFile), true, '确认后应在书库插图文件夹按卷保存插画');
  assert.deepEqual(fs.readdirSync(illustrationRoot), ['第一卷 雾港来客']);
  assert.deepEqual(fs.readdirSync(firstVolumeFolder), [expectedName]);
  assert.equal(fs.readFileSync(expectedFile).equals(secondDraftBytes), true, '确认保存的文件应为刚确认的预览');
  assert.equal(fs.readdirSync(draftDir).length, 0, '确认后应移除隐藏草稿');
  const confirmedMetaFiles = fs.readdirSync(path.join(bookFolder, '.mojian', 'illustrations'));
  assert.equal(confirmedMetaFiles.filter((name) => name.endsWith('.json')).length, 1);
  const savedMetaName = confirmedMetaFiles.find((name) => name.endsWith('.json'));
  const savedIllustration = JSON.parse(fs.readFileSync(
    path.join(bookFolder, '.mojian', 'illustrations', savedMetaName),
    'utf8',
  ));
  assert.equal(savedIllustration.version, 2);
  assert.equal(savedIllustration.status, 'saved');
  assert.equal(savedIllustration.chapterId, firstChapter.id);
  assert.equal(savedIllustration.bookTitle, '雾港守夜人');
  assert.equal(savedIllustration.volumeTitle, '第一卷 雾港来客');
  assert.equal(savedIllustration.relativePath, '插图/第一卷 雾港来客/《雾港守夜人》第一卷 第001章.jpg');
  assert.equal(savedIllustration.fileName, expectedName);
  assert.ok(savedIllustration.confirmedAt);
  assert.match(await page.locator('.illustration-target').innerText(), /已保存为/);

  // 已保存后关闭并重新查看，只读取文件，不再调用 AI。
  await page.getByRole('button', { name: '关闭章节插图' }).click();
  await page.waitForSelector('.illustration-dialog', { state: 'detached' });
  await page.waitForFunction(
    () => /查看本章插图/.test(document.querySelector('.illustration-trigger')?.textContent || ''),
  );
  await page.locator('.illustration-trigger').click();
  await page.waitForSelector('.illustration-status.is-saved');
  assert.equal(chatRequests.length, 2, '查看已保存插图不应调用 Agnes 文本模型');
  assert.equal(imageRequests.length, 4, '查看已保存插图不应调用 Agnes 图像模型');

  // 已保存后重新绘图：新预览未确认前不能覆盖正式插图；放弃后保留原图。
  const savedBytes = fs.readFileSync(expectedFile);
  const savedDataUrl = await page.locator('.illustration-dialog .illustration-preview img').getAttribute('src');
  await page.getByRole('button', { name: '重新绘图', exact: true }).click();
  await page.waitForFunction(
    (oldSrc) => {
      const img = document.querySelector('.illustration-dialog .illustration-preview img');
      return img && img.src !== oldSrc && document.querySelector('.illustration-status.is-pending')
        && !document.querySelector('.illustration-loading');
    },
    savedDataUrl,
    { timeout: 30_000 },
  );
  assert.equal(chatRequests.length, 3);
  assert.equal(imageRequests.length, 5);
  assert.match(await page.locator('.illustration-old-note').innerText(), /原插图暂未被替换/);
  assert.deepEqual(fs.readFileSync(expectedFile), savedBytes, '新预览确认前不应覆盖已保存的插图');
  assert.equal(fs.readdirSync(draftDir).filter((name) => name.endsWith('.jpg')).length, 1);
  await page.getByRole('button', { name: '放弃待确认', exact: true }).click();
  await page.waitForSelector('.illustration-status.is-saved', { timeout: 15_000 });
  await page.waitForFunction(
    (oldSrc) => document.querySelector('.illustration-dialog .illustration-preview img')?.src === oldSrc,
    savedDataUrl,
  );
  assert.equal(chatRequests.length, 3, '放弃待确认不应调用 AI');
  assert.equal(imageRequests.length, 5);
  assert.deepEqual(fs.readFileSync(expectedFile), savedBytes);
  assert.equal(fs.readdirSync(draftDir).length, 0);

  // 第二卷的插图必须保存在同一本书的插图文件夹下，但归入第二卷自己的子文件夹。
  await page.getByRole('button', { name: '关闭章节插图' }).click();
  await page.waitForSelector('.illustration-dialog', { state: 'detached' });
  await page.locator('.chapter-select').filter({ hasText: '没有影子的井' }).click();
  await page.waitForFunction(
    () => /第3章/.test(document.querySelector('.chapter-title')?.textContent || '')
      && /生成章节插图/.test(document.querySelector('.illustration-trigger')?.textContent || '')
      && !document.querySelector('.illustration-trigger')?.disabled,
  );
  assert.equal(chatRequests.length, 3, '切换章节不应自动调用场景分析');
  assert.equal(imageRequests.length, 5, '切换章节不应自动生成插图');
  await page.locator('.illustration-trigger').click();
  await page.waitForSelector('.illustration-status.is-pending', { timeout: 30_000 });
  assert.match(await page.locator('.illustration-target').innerText(), /《雾港守夜人》第二卷 第003章\.jpg/);
  assert.match(await page.locator('.illustration-target').innerText(), /本书 \/ 插图 \/ 第二卷 沉雾深处/);
  await page.getByRole('button', { name: '确认保存', exact: true }).click();
  await page.waitForSelector('.illustration-status.is-saved', { timeout: 15_000 });
  assert.equal(chatRequests.length, 4);
  assert.equal(imageRequests.length, 6);
  const secondVolumeFolder = path.join(illustrationRoot, '第二卷 沉雾深处');
  const secondVolumeFile = path.join(secondVolumeFolder, '《雾港守夜人》第二卷 第003章.jpg');
  assert.equal(fs.existsSync(secondVolumeFile), true);
  assert.deepEqual(fs.readdirSync(illustrationRoot).sort(), ['第一卷 雾港来客', '第二卷 沉雾深处'].sort());
  assert.deepEqual(fs.readdirSync(firstVolumeFolder), [expectedName]);
  assert.deepEqual(fs.readdirSync(secondVolumeFolder), ['《雾港守夜人》第二卷 第003章.jpg']);
  assert.deepEqual(fs.readFileSync(expectedFile), savedBytes, '保存第二卷插图不应改动第一卷插图');

  // 书名更改后，已确认插图应同步到新的《书名》文件名，卷目录仍保持不变。
  await page.evaluate(
    ({ bookId, title }) => window.mojian.library.renameBook({ bookId, title }),
    { bookId: book.id, title: '雾港新志' },
  );
  const renamedFolder = findBookFolder();
  assert.notEqual(renamedFolder, bookFolder);
  assert.equal(fs.existsSync(bookFolder), false, '旧书名文件夹应已重命名');
  const renamedRoot = path.join(renamedFolder, '插图');
  const renamedFirstFolder = path.join(renamedRoot, '第一卷 雾港来客');
  const renamedSecondFolder = path.join(renamedRoot, '第二卷 沉雾深处');
  const renamedFirstFile = path.join(renamedFirstFolder, '《雾港新志》第一卷 第001章.jpg');
  const renamedSecondFile = path.join(renamedSecondFolder, '《雾港新志》第二卷 第003章.jpg');
  assert.equal(fs.existsSync(renamedFirstFile), true, '改名后第一卷插图应使用新书名');
  assert.equal(fs.existsSync(renamedSecondFile), true, '改名后第二卷插图应使用新书名');
  assert.equal(fs.readFileSync(renamedFirstFile).equals(savedBytes), true);
  assert.equal(fs.existsSync(path.join(renamedFirstFolder, expectedName)), false);
  const renamedMetaDir = path.join(renamedFolder, '.mojian', 'illustrations');
  const renamedMetas = fs.readdirSync(renamedMetaDir)
    .filter((name) => name.endsWith('.json'))
    .map((name) => JSON.parse(fs.readFileSync(path.join(renamedMetaDir, name), 'utf8')));
  assert.equal(renamedMetas.every((meta) => meta.bookTitle === '雾港新志'), true);
  assert.equal(renamedMetas.every((meta) => meta.fileName.startsWith('《雾港新志》')), true);
  assert.deepEqual(logs, [], `渲染进程出现错误：${logs.join('\n')}`);
  console.log('CHAPTER ILLUSTRATION E2E PASS');
  console.log(`book: ${bookFolder}`);
} finally {
  try { await app?.close(); } catch { /* 退出清理 */ }
  await new Promise((resolve) => server.close(resolve));
  try { fs.rmSync(tempRoot, { recursive: true, force: true }); } catch { /* Windows 可能暂时占用用户数据目录 */ }
}

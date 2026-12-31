import { _electron as electron } from 'playwright-core';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
fs.mkdirSync(path.join(root, 'build'), { recursive: true });
const pngPath = path.join(root, 'build', 'icon.png');

const app = await electron.launch({
  args: [path.join(root, 'scripts', 'icon-main.cjs')],
  cwd: root,
  timeout: 60_000,
});
const page = await app.firstWindow({ timeout: 60_000 });
await page.waitForLoadState('load');
await page.evaluate(() => document.fonts.ready);
const size = await app.evaluate(({ BrowserWindow }) => {
  const win = BrowserWindow.getAllWindows()[0];
  const bounds = win.getContentBounds();
  return { width: bounds.width, height: bounds.height };
});
if (size.width !== 512 || size.height !== 512) {
  await app.evaluate(({ BrowserWindow }) => {
    const win = BrowserWindow.getAllWindows()[0];
    win.setContentSize(512, 512, false);
  });
  await new Promise((resolve) => setTimeout(resolve, 250));
}
await page.screenshot({ path: pngPath, omitBackground: true });
await app.close();

const python = process.env.MOJIAN_PYTHON || 'python';
const script = [
  'from PIL import Image',
  `im = Image.open(r"${pngPath}").convert("RGBA")`,
  'if im.size != (512, 512): im = im.resize((512, 512), Image.LANCZOS)',
  `im.save(r"${pngPath}")`,
  `im.save(r"${path.join(root, 'build', 'icon.ico')}", sizes=[(256,256),(128,128),(64,64),(48,48),(32,32),(24,24),(16,16)])`,
  `im.resize((256,256), Image.LANCZOS).save(r"${path.join(root, 'build', 'icon-256.png')}")`,
].join('\n');
execFileSync(python, ['-c', script], { stdio: 'inherit' });
console.log('icon rendered:', pngPath);

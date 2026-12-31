export async function copyToClipboard(text) {
  const value = String(text ?? '');
  if (window.mojian?.system?.copyText) return window.mojian.system.copyText(value);
  if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(value);
  throw new Error('当前环境不支持复制到剪贴板');
}

export function friendlyError(error) {
  let message = String(error?.message || error || '发生未知错误');
  message = message.replace(/^Error invoking remote method '[^']+':\s*/i, '');
  message = message.replace(/^(?:Error|Uncaught Error):\s*/i, '');
  if (/No handler registered/i.test(message)) return '应用后台尚未就绪，请重启次日阿茜塔后再试。';
  if (/ERR_INTERNET_DISCONNECTED|ENOTFOUND|ECONNREFUSED/i.test(message)) return '网络连接失败，请检查网络后重试。';
  return message;
}

export const bridge = typeof window !== 'undefined' ? window.mojian : undefined;

import { useEffect, useState } from 'react';
import { ImageOff, LoaderCircle } from 'lucide-react';

/**
 * 从书籍隐藏目录读取人设图并显示。主进程返回 data URL，渲染层不需要开放 file:// 访问。
 */
export function CharacterPortrait({ bookId, portrait, alt = '', className = '' }) {
  const [source, setSource] = useState('');
  const [failed, setFailed] = useState(false);
  const fileName = portrait?.fileName || '';
  const version = portrait?.createdAt || '';

  useEffect(() => {
    let cancelled = false;
    setFailed(false);
    setSource('');
    if (!bookId || !fileName) return undefined;
    window.mojian.portrait.load({ bookId, fileName })
      .then((dataUrl) => {
        if (!cancelled) setSource(dataUrl);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [bookId, fileName, version]);

  if (!fileName) return null;
  if (failed) {
    return (
      <span className={`portrait-image-state portrait-image-failed ${className}`.trim()}>
        <ImageOff size={20} />
        <span>人设图读取失败</span>
      </span>
    );
  }
  if (!source) {
    return (
      <span className={`portrait-image-state ${className}`.trim()} aria-label="正在读取人设图">
        <LoaderCircle size={19} className="spin" />
      </span>
    );
  }
  return <img className={className} src={source} alt={alt} draggable="false" />;
}

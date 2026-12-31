import { useEffect, useState } from 'react';
import { Copy, Minus, Square, X } from 'lucide-react';
import { BrandMark } from './Brand.jsx';

export function TitleBar({ bookTitle }) {
  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    let mounted = true;
    window.mojian.window.isMaximized().then((value) => {
      if (mounted) setMaximized(Boolean(value));
    }).catch(() => {});
    const off = window.mojian.window.onMaximizedChange((value) => setMaximized(Boolean(value)));
    return () => {
      mounted = false;
      off();
    };
  }, []);

  const minimize = () => window.mojian.window.minimize().catch(() => {});
  const toggleMaximize = () => window.mojian.window.toggleMaximize().catch(() => {});
  const close = () => window.mojian.window.close().catch(() => {});

  return (
    <header className="titlebar" onDoubleClick={(event) => {
      if (event.target.closest('.window-control')) return;
      toggleMaximize();
    }}>
      <div className="titlebar-brand">
        <BrandMark size={23} />
        <span className="titlebar-name">次日阿茜塔</span>
        <span className="titlebar-tag">写作台</span>
      </div>
      <div className="titlebar-center" aria-hidden="true">
        {bookTitle ? `《${bookTitle}》` : '阿茜塔的明天就是未来。'}
      </div>
      <div className="window-controls">
        <button className="window-control" type="button" aria-label="最小化窗口" title="最小化" onClick={minimize}>
          <Minus size={15} strokeWidth={1.8} />
        </button>
        <button className="window-control" type="button" aria-label={maximized ? '还原窗口' : '最大化窗口'} title={maximized ? '还原' : '最大化'} onClick={toggleMaximize}>
          {maximized ? <Copy size={13} strokeWidth={1.7} /> : <Square size={12} strokeWidth={1.7} />}
        </button>
        <button className="window-control window-close" type="button" aria-label="关闭窗口" title="关闭" onClick={close}>
          <X size={16} strokeWidth={1.8} />
        </button>
      </div>
    </header>
  );
}

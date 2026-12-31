import { FilePenLine, LibraryBig, PenLine, ScanText, SearchCheck, Settings2, Sparkles, Sunrise } from 'lucide-react';

export const NAV_ITEMS = [
  { id: 'write', label: '写作台', icon: PenLine },
  { id: 'archives', label: '设定档案', icon: LibraryBig },
  { id: 'names', label: '灵感起名', icon: Sparkles },
  { id: 'review', label: 'AI 阅稿', icon: ScanText },
  { id: 'expand', label: 'AI 扩写', icon: FilePenLine },
  { id: 'research', label: '资料求证', icon: SearchCheck },
  { id: 'settings', label: '设置', icon: Settings2 },
];

export function Rail({ view, onNavigate }) {
  return (
    <nav className="rail" aria-label="主要功能">
      <div className="rail-mark" aria-hidden="true">
        <Sunrise size={18} strokeWidth={1.6} />
      </div>
      <div className="rail-nav">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            className={`rail-btn${view === id ? ' active' : ''}`}
            aria-current={view === id ? 'page' : undefined}
            title={label}
            onClick={() => onNavigate(id)}
          >
            <span className="rail-icon"><Icon size={20} strokeWidth={1.65} /></span>
            <span className="rail-label">{label}</span>
          </button>
        ))}
      </div>
      <div className="rail-foot" title="书稿优先保存在本机，AI 仅在点击后联网">
        <span className="local-dot" />
        <span>本地优先</span>
      </div>
    </nav>
  );
}

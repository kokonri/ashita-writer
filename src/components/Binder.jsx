import { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  BookPlus,
  Check,
  ChevronDown,
  ChevronRight,
  FilePlus2,
  FolderOpen,
  FolderPlus,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { chapterTitle, totalWords, volumeTitle } from '../lib/book.js';
import { formatNumber } from '../lib/text.js';

export function Binder({
  books,
  currentBookId,
  book,
  folderName,
  activeChapterId,
  loading,
  onSelectChapter,
  onSwitchBook,
  onRefreshBooks,
  onNewBook,
  onRenameBook,
  onDeleteBook,
  onNewVolume,
  onRenameVolume,
  onDeleteVolume,
  onNewChapter,
  onRenameChapter,
  onDeleteChapter,
  onOpenFolder,
}) {
  const [expanded, setExpanded] = useState({});
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    setMenuOpen(false);
    setExpanded({});
  }, [currentBookId]);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onPointerDown = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) setMenuOpen(false);
    };
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  async function toggleMenu() {
    const next = !menuOpen;
    setMenuOpen(next);
    if (next) {
      try {
        await onRefreshBooks();
      } catch {
        // 刷新失败时仍展示已有书单。
      }
    }
  }

  const volumeExpanded = (volume) => expanded[volume.id] !== false;
  const toggleVolume = (volumeId) => {
    setExpanded((previous) => ({ ...previous, [volumeId]: previous[volumeId] === false }));
  };

  const stats = book
    ? {
        volumeCount: book.volumes.length,
        chapterCount: book.volumes.reduce((sum, volume) => sum + volume.chapters.length, 0),
        wordCount: totalWords(book),
      }
    : null;

  return (
    <aside className={`binder${loading ? ' is-loading' : ''}`} aria-label="书库与目录">
      <div className="binder-head">
        <div>
          <span className="eyebrow">LIBRARY</span>
          <h2>书库</h2>
        </div>
        <button type="button" className="icon-btn" onClick={onNewBook} title="新建书籍" aria-label="新建书籍" disabled={loading}>
          <Plus size={18} />
        </button>
      </div>

      {book ? (
        <>
          <div className="book-switch-wrap" ref={menuRef}>
            <button
              type="button"
              className={`book-card${menuOpen ? ' open' : ''}`}
              onClick={toggleMenu}
              aria-expanded={menuOpen}
              aria-haspopup="listbox"
              title="切换书籍或管理当前书籍"
            >
              <span className="book-spine">{Array.from(book.title)[0] || '书'}</span>
              <span className="book-card-info">
                <strong title={book.title}>{book.title}</strong>
                <small>{stats.volumeCount} 卷 · {stats.chapterCount} 章 · {formatNumber(stats.wordCount)} 字</small>
              </span>
              <ChevronDown size={17} className={menuOpen ? 'rotated' : ''} />
            </button>

            {menuOpen ? (
              <div className="book-menu" role="listbox" aria-label="切换书籍">
                <div className="book-menu-head">选择书籍</div>
                <div className="book-menu-list">
                  {(books || []).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      role="option"
                      aria-selected={item.id === currentBookId}
                      className={`book-menu-item${item.id === currentBookId ? ' active' : ''}`}
                      onClick={() => {
                        setMenuOpen(false);
                        if (item.id !== currentBookId) onSwitchBook(item.id);
                      }}
                    >
                      <span className="book-menu-spine">{Array.from(item.title)[0] || '书'}</span>
                      <span className="book-menu-text">
                        <strong>{item.title}</strong>
                        <small>{item.volumeCount} 卷 · {item.chapterCount} 章 · {formatNumber(item.wordCount)} 字</small>
                      </span>
                      {item.id === currentBookId ? <Check size={15} /> : null}
                    </button>
                  ))}
                </div>
                <div className="book-menu-footer">
                  <button type="button" onClick={() => { setMenuOpen(false); onNewBook(); }}><Plus size={14} /> 新建书籍</button>
                  <button type="button" onClick={() => { setMenuOpen(false); onRenameBook(); }}><Pencil size={14} /> 重命名当前书</button>
                  <button type="button" onClick={() => { setMenuOpen(false); onOpenFolder(currentBookId); }}><FolderOpen size={14} /> 打开书籍文件夹</button>
                  <button type="button" className="danger-link" onClick={() => { setMenuOpen(false); onDeleteBook(); }}><Trash2 size={14} /> 删除当前书</button>
                </div>
              </div>
            ) : null}
          </div>

          <div className="binder-actions">
            <button type="button" className="btn btn-secondary btn-sm" onClick={onNewVolume} disabled={loading}>
              <FolderPlus size={16} /> 新建分卷
            </button>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => onNewChapter()} disabled={loading}>
              <FilePlus2 size={16} /> 新建章节
            </button>
          </div>

          <div className="tree-heading">
            <span>目录</span>
            <small>分卷 / 章节</small>
          </div>

          <div className="tree-scroll">
            {book.volumes.length === 0 ? (
              <div className="tree-empty">
                <div className="tree-empty-icon"><BookOpen size={24} strokeWidth={1.5} /></div>
                <strong>从第一卷开始</strong>
                <p>分卷会成为独立文件夹，新的章节会整齐地收进对应的分卷里。</p>
                <button type="button" className="btn btn-soft btn-sm" onClick={onNewVolume}><FolderPlus size={15} /> 创建第一卷</button>
              </div>
            ) : (
              book.volumes.map((volume) => {
                const open = volumeExpanded(volume);
                return (
                  <section key={volume.id} className="volume-group">
                    <div className="volume-head">
                      <button type="button" className="volume-toggle" onClick={() => toggleVolume(volume.id)} aria-expanded={open} title={volumeTitle(volume)}>
                        {open ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                        <span className="volume-title">{volumeTitle(volume)}</span>
                        <span className="volume-count">{volume.chapters.length}</span>
                      </button>
                      <div className="row-actions">
                        <button type="button" className="icon-btn icon-btn-xs" title="在此分卷新建章节" aria-label={`在${volumeTitle(volume)}新建章节`} onClick={() => onNewChapter(volume.id)} disabled={loading}>
                          <Plus size={14} />
                        </button>
                        <button type="button" className="icon-btn icon-btn-xs" title="重命名分卷" aria-label={`重命名${volumeTitle(volume)}`} onClick={() => onRenameVolume(volume)} disabled={loading}>
                          <Pencil size={13} />
                        </button>
                        <button type="button" className="icon-btn icon-btn-xs danger" title="删除分卷" aria-label={`删除${volumeTitle(volume)}`} onClick={() => onDeleteVolume(volume)} disabled={loading}>
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                    {open ? (
                      <div className="chapter-list">
                        {volume.chapters.length === 0 ? (
                          <div className="volume-empty">
                            <span>这一卷还是空白</span>
                            <button type="button" onClick={() => onNewChapter(volume.id)} disabled={loading}>写第一章</button>
                          </div>
                        ) : volume.chapters.map((chapter) => (
                          <div key={chapter.id} className={`chapter-row${chapter.id === activeChapterId ? ' active' : ''}`}>
                            <button
                              type="button"
                              className="chapter-select"
                              onClick={() => onSelectChapter(chapter.id)}
                              title={`${chapterTitle(chapter)} · ${formatNumber(chapter.wordCount || 0)} 字`}
                            >
                              <span className="chapter-number">第{chapter.number}章</span>
                              <span className="chapter-name">{chapter.title || '未命名章节'}</span>
                            </button>
                            <div className="row-actions">
                              <button type="button" className="icon-btn icon-btn-xs" title="重命名章节" aria-label={`重命名${chapterTitle(chapter)}`} onClick={() => onRenameChapter(volume, chapter)} disabled={loading}>
                                <Pencil size={13} />
                              </button>
                              <button type="button" className="icon-btn icon-btn-xs danger" title="删除章节" aria-label={`删除${chapterTitle(chapter)}`} onClick={() => onDeleteChapter(volume, chapter)} disabled={loading}>
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : null}
                  </section>
                );
              })
            )}
          </div>
        </>
      ) : (
        <div className="binder-empty">
          <div className="binder-empty-icon"><BookPlus size={28} strokeWidth={1.4} /></div>
          <strong>书库还是空的</strong>
          <p>创建一本书，它会在这里拥有一个独立的文件夹。</p>
          <button type="button" className="btn btn-primary btn-sm" onClick={onNewBook}><Plus size={15} /> 创建第一本书</button>
        </div>
      )}

      <div className="binder-foot">
        <button type="button" className="folder-link" onClick={() => onOpenFolder(currentBookId)} disabled={!book} title={folderName ? `打开“${folderName}”文件夹` : '打开书库文件夹'}>
          <FolderOpen size={15} />
          <span>{folderName || '打开书库文件夹'}</span>
        </button>
        <span className="local-badge"><span className="local-dot" /> 本地书库</span>
      </div>
      {loading ? <div className="binder-loading"><span className="spinner" /> 正在翻开书页…</div> : null}
    </aside>
  );
}

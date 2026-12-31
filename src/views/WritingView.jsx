import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowRight,
  BookOpen,
  Check,
  CircleAlert,
  Clock3,
  FilePlus2,
  FileText,
  FolderPlus,
  LoaderCircle,
  Music2,
  Pencil,
  PenLine,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
  WandSparkles,
} from 'lucide-react';
import { BrandMark } from '../components/Brand.jsx';
import { ChapterIllustrationButton } from '../components/ChapterIllustration.jsx';
import ashitaHero from '../assets/ashita-hero.png';
import { chapterTitle, findChapter, totalWords, volumeTitle } from '../lib/book.js';
import { CREDITS } from '../lib/credits.js';
import { FONT_LABELS, FONT_STACKS } from '../lib/settings.js';
import { autoFormat, countWords, formatDateTime, formatNumber } from '../lib/text.js';
import { classifyTypewriterKey, playTypewriterClick } from '../lib/typewriter.js';

export function WelcomeView({ onNewBook, onCreateSample, sampleBusy }) {
  return (
    <div className="welcome-view ashita-welcome">
      <div className="welcome-atmosphere" aria-hidden="true">
        <span className="welcome-star welcome-star-one" />
        <span className="welcome-star welcome-star-two" />
        <span className="welcome-star welcome-star-three" />
        <span className="welcome-arc" />
      </div>
      <div className="welcome-grid">
        <section className="welcome-copy">
          <div className="welcome-brandline">
            <BrandMark size={43} />
            <div className="welcome-brandtext">
              <span className="eyebrow">ASHITA · NEXT-DAY WRITING STUDIO</span>
              <strong>次日阿茜塔</strong>
            </div>
          </div>
          <h1 className="welcome-slogan"><span>阿茜塔的明天</span><span className="slogan-accent">就是未来。</span></h1>
          <div className="welcome-romaji" aria-label="罗马音：Ashita no ashita wa mirai.">
            <span className="romaji-label">ROMAJI</span>
            <strong>Ashita no ashita wa mirai.</strong>
            <span className="kana">あしたのあしたはみらい</span>
          </div>
          <p className="welcome-lead">
            白袍的少女立在晨光与夜色之间，替你守住每一个尚未写完的明天。
            把第一句话交给次日阿茜塔，让故事从今天走向未来。
          </p>
          <div className="welcome-actions">
            <button type="button" className="btn btn-primary btn-xl" onClick={onNewBook}>
              <PenLine size={19} /> 创建第一本书
            </button>
            <button type="button" className="btn btn-secondary btn-xl" onClick={onCreateSample} disabled={sampleBusy}>
              {sampleBusy ? <LoaderCircle size={18} className="spin" /> : <BookOpen size={18} />}
              {sampleBusy ? '正在装订示例…' : '用示例书体验'}
            </button>
          </div>
          <div className="welcome-highlights">
            <div className="welcome-highlight">
              <span className="feature-icon"><WandSparkles size={17} /></span>
              <div>
                <strong>一键排版，安静计数</strong>
                <p>统一段落、空行与中文标点；章节与全书字数实时可见。</p>
              </div>
            </div>
            <div className="welcome-highlight">
              <span className="feature-icon"><Sparkles size={17} /></span>
              <div>
                <strong>会记住你的设定档案</strong>
                <p>角色可锁定保护，剧情、世界观、怪物与法术从正文里收拢。</p>
              </div>
            </div>
            <div className="welcome-highlight">
              <span className="feature-icon"><ShieldCheck size={17} /></span>
              <div>
                <strong>可追溯的 AI 求证</strong>
                <p>资料查询只依据检索结果，强制标注来源，查不到就说不知道。</p>
              </div>
            </div>
          </div>
          <p className="welcome-note">书稿保存在本机“文档 / 次日阿茜塔 / 书库”，每本书、每卷、每章都有迹可循。</p>
          <p className="welcome-credit">
            制作人 {CREDITS.author} · 制作工具 {CREDITS.tools} · 联系作者 {CREDITS.email}
          </p>
        </section>
        <aside className="welcome-visual">
          <figure className="welcome-portrait">
            <img
              src={ashitaHero}
              alt="次日阿茜塔的形象代言阿茜塔：身着白色希腊长袍、头戴金桂冠的动漫少女，在晨光与海风之间回眸"
              draggable="false"
            />
            <figcaption className="portrait-caption">
              <span>ASHITA</span>
              <i>次日阿茜塔 · 形象代言</i>
            </figcaption>
          </figure>
        </aside>
      </div>
    </div>
  );
}

export function EmptyBookView({ book, onNewChapter, onNewVolume }) {
  const hasVolume = book.volumes.length > 0;
  return (
    <div className="empty-book-view">
      <div className="empty-book-card">
        <div className="empty-book-emblem">
          <BookOpen size={38} strokeWidth={1.3} />
        </div>
        <span className="eyebrow">A FRESH PAGE</span>
        <h2>《{book.title}》正等着第一行字。</h2>
        <p>
          {hasVolume
            ? '新建一个章节，它会被编号并收进当前分卷的文件夹。'
            : '还没有分卷也没关系：新建章节时会自动创建第一卷，或者你也可以先为故事分卷命名。'}
        </p>
        <div className="empty-book-actions">
          <button type="button" className="btn btn-primary btn-lg" onClick={() => onNewChapter()}>
            <FilePlus2 size={18} /> 新建章节
          </button>
          <button type="button" className="btn btn-secondary btn-lg" onClick={onNewVolume}>
            <FolderPlus size={18} /> 新建分卷
          </button>
        </div>
        <div className="empty-book-note">
          <FileText size={15} /> 章节保存为 Markdown 文件，随时可以用其他编辑器打开。
        </div>
      </div>
    </div>
  );
}

function SaveStatus({ saveState, lastSavedAt }) {
  if (saveState === 'saving') {
    return <span className="writing-save saving"><LoaderCircle size={14} className="spin" /> 正在写入书库…</span>;
  }
  if (saveState === 'dirty') {
    return <span className="writing-save dirty"><Clock3 size={14} /> 有修改，稍后自动保存</span>;
  }
  if (saveState === 'error') {
    return <span className="writing-save error"><CircleAlert size={14} /> 保存失败，请检查磁盘或稍后按 Ctrl + S</span>;
  }
  return (
    <span className="writing-save saved">
      <Check size={14} /> 已自动保存{lastSavedAt ? ` · ${formatDateTime(lastSavedAt)}` : ''}
    </span>
  );
}

export function WritingView({
  book,
  activeChapterId,
  settings,
  saveState,
  lastSavedAt,
  onContentChange,
  onRenameChapter,
  onDeleteChapter,
  onUpdateSettings,
  neteaseOn,
  neteaseBusy,
  onToggleNetease,
  onGoSettings,
  onToast,
}) {
  const located = findChapter(book, activeChapterId);
  const [formatSnapshot, setFormatSnapshot] = useState(null);
  const [volumeOpen, setVolumeOpen] = useState(false);
  const [volumeDraft, setVolumeDraft] = useState(0.55);
  const [volumePosition, setVolumePosition] = useState({ top: 96, right: 24 });
  const textareaRef = useRef(null);
  const volumeButtonRef = useRef(null);
  const volumePopoverRef = useRef(null);
  const volumeSaveTimer = useRef(null);
  const volumeDraftRef = useRef(0.55);
  const chapter = located?.chapter;
  const volume = located?.volume;
  const editor = settings?.editor || { font: 'serif', fontSize: 18, lineHeight: 2.0 };
  const typewriterOn = editor.typewriterSound !== false;
  const typewriterVolume = Number.isFinite(Number(editor.typewriterVolume)) ? Number(editor.typewriterVolume) : 0.55;

  useEffect(() => {
    setFormatSnapshot(null);
    setVolumeOpen(false);
  }, [activeChapterId]);

  useEffect(() => {
    setVolumeDraft(typewriterVolume);
    volumeDraftRef.current = typewriterVolume;
  }, [typewriterVolume]);

  useEffect(() => {
    if (!volumeOpen) return undefined;
    const onPointerDown = (event) => {
      if (volumePopoverRef.current?.contains(event.target)) return;
      if (volumeButtonRef.current?.contains(event.target)) return;
      setVolumeOpen(false);
    };
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setVolumeOpen(false);
    };
    const onResize = () => setVolumeOpen(false);
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onResize);
    };
  }, [volumeOpen]);

  useEffect(() => () => {
    if (volumeSaveTimer.current) clearTimeout(volumeSaveTimer.current);
  }, []);

  if (!located) return null;

  const content = chapter.content || '';
  const canUndoFormat = formatSnapshot && formatSnapshot.chapterId === chapter.id;
  const chapterWords = countWords(content);
  const bookWords = totalWords(book);

  function handleFormat() {
    const formatted = autoFormat(content);
    if (formatted === content) {
      onToast('正文已经符合排版规范，无需调整。', 'info');
      return;
    }
    const element = textareaRef.current;
    const start = element?.selectionStart ?? 0;
    const end = element?.selectionEnd ?? 0;
    setFormatSnapshot({ chapterId: chapter.id, previous: content });
    onContentChange(formatted);
    requestAnimationFrame(() => {
      const node = textareaRef.current;
      if (!node) return;
      node.focus();
      const max = formatted.length;
      try {
        node.setSelectionRange(Math.min(start, max), Math.min(end, max));
      } catch {
        node.setSelectionRange(max, max);
      }
    });
    onToast('已完成自动排版：统一段落缩进、空行与中文标点。', 'success');
  }

  function handleUndoFormat() {
    if (!canUndoFormat) return;
    const previous = formatSnapshot.previous;
    onContentChange(previous);
    setFormatSnapshot(null);
    onToast('已撤销本次自动排版，恢复到此前的正文。', 'info');
  }

  function handleInput(event) {
    if (formatSnapshot) setFormatSnapshot(null);
    onContentChange(event.target.value);
  }

  function handleEditorKeyDown(event) {
    if (!typewriterOn) return;
    const kind = classifyTypewriterKey(event);
    if (kind) playTypewriterClick(kind, typewriterVolume);
  }

  async function handleToggleTypewriterSound() {
    const next = !typewriterOn;
    try {
      await onUpdateSettings({ editor: { ...editor, typewriterSound: next } });
      if (next) playTypewriterClick('key', typewriterVolume);
      onToast(next ? '已开启打字机音效。' : '已关闭打字机音效。', 'info');
    } catch {
      // 设置保存失败的提示由上层统一处理。
    }
  }

  function toggleVolumePopover() {
    if (!volumeOpen && volumeButtonRef.current) {
      const rect = volumeButtonRef.current.getBoundingClientRect();
      setVolumePosition({
        top: Math.round(rect.bottom + 8),
        right: Math.max(12, Math.round(window.innerWidth - rect.right)),
      });
    }
    setVolumeOpen((value) => !value);
  }

  async function commitVolume(nextValue) {
    const next = Math.round(Math.min(1, Math.max(0, Number(nextValue) || 0)) * 100) / 100;
    setVolumeDraft(next);
    volumeDraftRef.current = next;
    if (Math.abs(next - typewriterVolume) < 0.001) return;
    try {
      await onUpdateSettings({ editor: { ...editor, typewriterVolume: next } });
      if (typewriterOn) playTypewriterClick('key', next);
    } catch {
      // 保存失败的提示由上层统一处理。
    }
  }

  function handleVolumeInput(nextValue) {
    const next = Number(nextValue);
    setVolumeDraft(next);
    volumeDraftRef.current = next;
    if (volumeSaveTimer.current) clearTimeout(volumeSaveTimer.current);
    volumeSaveTimer.current = setTimeout(() => {
      volumeSaveTimer.current = null;
      commitVolume(volumeDraftRef.current);
    }, 260);
  }

  function commitVolumeNow() {
    if (volumeSaveTimer.current) {
      clearTimeout(volumeSaveTimer.current);
      volumeSaveTimer.current = null;
    }
    commitVolume(volumeDraftRef.current);
  }

  return (
    <div className="writing-view">
      <div className="chapter-heading">
        <div className="chapter-heading-text">
          <span className="eyebrow">{volumeTitle(volume)}</span>
          <h1 className="chapter-title">{chapterTitle(chapter)}</h1>
        </div>
        <div className="chapter-tools">
          <ChapterIllustrationButton
            bookId={book.id}
            bookTitle={book.title}
            chapter={chapter}
            content={content}
            settings={settings}
            onToast={onToast}
            onGoSettings={onGoSettings}
          />
          <button type="button" className="btn btn-soft" onClick={handleFormat} title="统一段落缩进、空行与中文标点；不改动 URL 和数字">
            <WandSparkles size={16} /> 自动排版
          </button>
          {canUndoFormat ? (
            <button type="button" className="btn btn-ghost" onClick={handleUndoFormat} title="恢复本次排版前的正文">
              <RotateCcw size={15} /> 撤销排版
            </button>
          ) : null}
          <span className="chapter-tools-divider" />
          <button type="button" className="icon-btn" onClick={() => onRenameChapter(volume, chapter)} title="重命名章节" aria-label="重命名章节">
            <Pencil size={16} />
          </button>
          <button type="button" className="icon-btn danger" onClick={() => onDeleteChapter(volume, chapter)} title="删除章节" aria-label="删除章节">
            <Trash2 size={16} />
          </button>
        </div>
      </div>

      <div className="editor-shell">
        <div className="editor-topline">
          <span className="editor-mode"><span className="writing-dot" /> 书写中</span>
          <div className="editor-topbar-right">
            <span className="editor-style">{FONT_LABELS[editor.font] || '宋体雅韵'} · {editor.fontSize}px · 行距 {Number(editor.lineHeight).toFixed(1)}</span>
            <div className="editor-sound-group">
              <button
                type="button"
                className={`editor-sound-btn${typewriterOn ? ' on' : ''}`}
                onClick={handleToggleTypewriterSound}
                aria-pressed={typewriterOn}
                title="开启或关闭正文输入时的打字机音效"
              >
                {typewriterOn ? <Volume2 size={14} /> : <VolumeX size={14} />}
                <span>打字机音效 · {typewriterOn ? '开' : '关'}</span>
              </button>
              <button
                ref={volumeButtonRef}
                type="button"
                className={`editor-volume-btn${volumeOpen ? ' open' : ''}`}
                onClick={toggleVolumePopover}
                aria-label="调整打字机音量"
                aria-expanded={volumeOpen}
                aria-haspopup="dialog"
                title="调整打字机音量"
              >
                <Volume2 size={14} />
                <span>{Math.round(typewriterVolume * 100)}%</span>
              </button>
            </div>
            <button
              type="button"
              className={`editor-music-btn${neteaseOn ? ' on' : ''}`}
              onClick={onToggleNetease}
              disabled={Boolean(neteaseBusy)}
              aria-pressed={Boolean(neteaseOn)}
              title={neteaseOn ? '网易云音乐已开启；关闭开关不会强制退出音乐程序' : '启动本机的网易云音乐，让旋律陪你写作'}
            >
              {neteaseBusy ? <LoaderCircle size={14} className="spin" /> : <Music2 size={14} />}
              <span>{neteaseOn ? '网易云音乐 · 已开启' : '启动网易云音乐'}</span>
              {neteaseOn ? <span className="music-bars" aria-hidden="true"><i /><i /><i /></span> : null}
            </button>
          </div>
        </div>
        <textarea
          ref={textareaRef}
          className="editor-textarea"
          value={content}
          onChange={handleInput}
          onKeyDown={handleEditorKeyDown}
          placeholder="从这里写下第一句……"
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          aria-label={`${chapterTitle(chapter)} 正文`}
          style={{
            fontFamily: FONT_STACKS[editor.font] || FONT_STACKS.serif,
            fontSize: `${editor.fontSize}px`,
            lineHeight: editor.lineHeight,
          }}
        />
      </div>

      <footer className="writing-footer">
        <div className="writing-counters">
          <span className="writing-count primary">
            <FileText size={15} /> 本章 <strong>{formatNumber(chapterWords)}</strong> 字
          </span>
          <span className="writing-count">
            全书 <strong>{formatNumber(bookWords)}</strong> 字
          </span>
          <span className="count-rule">不含标点、空格与符号</span>
        </div>
        <div className="writing-footer-right">
          <SaveStatus saveState={saveState} lastSavedAt={lastSavedAt} />
        </div>
      </footer>

      {volumeOpen ? createPortal(
        <div
          ref={volumePopoverRef}
          className="sound-volume-popover"
          role="dialog"
          aria-label="打字机音效音量"
          style={{ top: `${volumePosition.top}px`, right: `${volumePosition.right}px` }}
        >
          <div className="sound-volume-head">
            <div>
              <span className="eyebrow">TYPEWRITER</span>
              <strong>打字机音量</strong>
            </div>
            <output>{Math.round(volumeDraft * 100)}%</output>
          </div>
          <input
            type="range"
            min="0"
            max="1"
            step="0.05"
            value={volumeDraft}
            onChange={(event) => handleVolumeInput(event.target.value)}
            onPointerUp={commitVolumeNow}
            onKeyUp={commitVolumeNow}
            onBlur={commitVolumeNow}
            aria-label="打字机音量"
          />
          <div className="sound-volume-scale"><span>静音</span><span>最大</span></div>
          <div className="sound-volume-foot">
            <span>{typewriterOn ? '拖动即可试听，松手后自动保存。' : '音效已关闭，开启后按此音量播放。'}</span>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={!typewriterOn}
              onClick={() => playTypewriterClick('key', volumeDraftRef.current)}
            >
              <Volume2 size={14} /> 试听
            </button>
          </div>
        </div>,
        document.body,
      ) : null}
    </div>
  );
}

import { useMemo, useState } from 'react';
import {
  Check,
  CircleAlert,
  CircleCheck,
  Copy,
  FileText,
  ListTree,
  LoaderCircle,
  Plus,
  ScanText,
  Settings2,
  ShieldCheck,
  SpellCheck,
  Sparkles,
  UsersRound,
} from 'lucide-react';
import { MarkdownContent } from '../components/MarkdownContent.jsx';
import { friendlyError } from '../lib/api.js';
import { contentWords, scopeChapters, writtenChapters } from '../lib/book.js';
import { copyToClipboard } from '../lib/clipboard.js';
import { packChaptersForAI } from '../lib/archive.js';
import { formatDateTime, formatNumber } from '../lib/text.js';

const REVIEW_MODES = [
  { id: 'full', label: '全面审稿', description: '总评、亮点、问题清单与修改顺序', icon: ScanText },
  { id: 'proofread', label: '文字校对', description: '错别字、病句、标点与重复', icon: SpellCheck },
  { id: 'logic', label: '逻辑与连续性', description: '时间线、动机、设定与伏笔', icon: ListTree },
  { id: 'character', label: '人物与节奏', description: '人物弧光、对话辨识度与场景张力', icon: UsersRound },
];

export function ReviewView({
  book,
  activeChapterId,
  settings,
  secretFlags,
  savedReview,
  onSaveReview,
  onGoSettings,
  onToast,
  onNewBook,
}) {
  const [scope, setScope] = useState('chapter');
  const [mode, setMode] = useState('full');
  const [instruction, setInstruction] = useState('');
  const [running, setRunning] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const result = savedReview || null;

  const scopeInfo = useMemo(() => scopeChapters(book, activeChapterId, scope), [book, activeChapterId, scope]);
  const written = useMemo(() => writtenChapters(scopeInfo.chapters), [scopeInfo.chapters]);
  const packed = useMemo(() => packChaptersForAI(written, 52000), [written]);
  const selectedWords = useMemo(() => contentWords(packed.chapters), [packed.chapters]);
  const hasContent = packed.chapters.length > 0;
  const connected = Boolean(secretFlags?.apiKeySet);
  const currentMode = REVIEW_MODES.find((item) => item.id === mode) || REVIEW_MODES[0];
  const model = settings?.api?.model || '未设置模型';

  if (!book) {
    return (
      <div className="view-shell review-view">
        <div className="view-empty-state">
          <div className="view-empty-icon"><ScanText size={36} strokeWidth={1.35} /></div>
          <h2>先写下一段故事，再请另一位读者细看。</h2>
          <p>创建一本属于你的书，写下正文并连接 AI 接口后，就可以在这里审稿与校对。</p>
          <button type="button" className="btn btn-primary btn-lg" onClick={onNewBook}><Plus size={17} /> 创建一本书</button>
        </div>
      </div>
    );
  }

  async function runReview() {
    if (!connected) {
      onGoSettings();
      return;
    }
    if (!hasContent) {
      onToast('选定范围还没有正文，先写一点再请编辑细读吧。', 'info');
      return;
    }
    const bookIdAtStart = book.id;
    setRunning(true);
    setError('');
    setCopied(false);
    try {
      const content = packed.chapters
        .map((chapter) => `### ${chapter.label}\n${chapter.content}`)
        .join('\n\n');
      const response = await window.mojian.ai.review({
        scopeLabel: scopeInfo.scopeLabel,
        mode,
        instruction: instruction.trim(),
        content,
      });
      const nextResult = {
        content: response.content,
        createdAt: response.createdAt || new Date().toISOString(),
        model: response.model || model,
        metaLabel: currentMode.label,
        scopeLabel: scopeInfo.scopeLabel,
        words: selectedWords,
        chapterCount: packed.chapters.length,
        truncated: packed.truncated,
      };
      const saved = onSaveReview(bookIdAtStart, nextResult);
      onToast(
        saved
          ? '审稿完成，意见已整理并保存；切换到其他页面或重启后仍会保留。'
          : '审稿完成，但当前书籍已经切换，报告未写入新的书籍。',
        saved ? 'success' : 'info',
      );
    } catch (reviewError) {
      setError(friendlyError(reviewError));
    } finally {
      setRunning(false);
    }
  }

  async function copyReport() {
    if (!result) return;
    try {
      await copyToClipboard(result.content);
      setCopied(true);
      onToast('审稿意见已复制。', 'success');
      setTimeout(() => setCopied(false), 1800);
    } catch (copyError) {
      onToast(friendlyError(copyError), 'error');
    }
  }

  return (
    <div className="view-shell review-view">
      <div className="review-layout">
        <section className="panel-card review-compose">
          <div className={`ai-status-card ${connected ? 'connected' : 'offline'}`}>
            <div className="ai-status-icon">
              {connected ? <CircleCheck size={19} /> : <Settings2 size={18} />}
            </div>
            <div className="ai-status-copy">
              <strong>{connected ? 'AI 编辑已就位' : '尚未连接 AI 接口'}</strong>
              <span>{connected ? `当前模型：${model}` : '连接后即可开始阅稿与校对'}</span>
            </div>
            {connected ? <span className="status-chip on">已连接</span> : (
              <button type="button" className="text-link" onClick={onGoSettings}>前往设置 →</button>
            )}
          </div>

          <div className="compose-section">
            <span className="form-label">审阅范围</span>
            <div className="select-wrap">
              <select className="select-input" value={scope} onChange={(event) => setScope(event.target.value)} disabled={running}>
                <option value="chapter">当前章节</option>
                <option value="volume">当前分卷</option>
                <option value="book">全书已写内容</option>
              </select>
            </div>
          </div>

          <div className="compose-section">
            <span className="form-label">审稿方式</span>
            <div className="mode-list" role="radiogroup" aria-label="审稿方式">
              {REVIEW_MODES.map(({ id, label, description, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={mode === id}
                  className={`mode-option${mode === id ? ' active' : ''}`}
                  onClick={() => setMode(id)}
                  disabled={running}
                >
                  <span className="mode-option-icon"><Icon size={17} /></span>
                  <span className="mode-option-text">
                    <strong>{label}</strong>
                    <small>{description}</small>
                  </span>
                  <span className="mode-radio" />
                </button>
              ))}
            </div>
          </div>

          <div className="compose-section">
            <label htmlFor="review-instruction" className="form-label">特别想让我留意的地方 <span className="optional">可选</span></label>
            <textarea
              id="review-instruction"
              className="text-input textarea-input"
              rows={2}
              value={instruction}
              onChange={(event) => setInstruction(event.target.value)}
              placeholder="例如：重点看看男女主的对话是否自然，结局的转折是否有铺垫……"
              maxLength={600}
              disabled={running}
            />
          </div>

          <div className={`compose-source${!hasContent ? ' empty' : ''}`}>
            <FileText size={16} />
            <div>
              {hasContent ? (
                <>
                  <strong>将送审 {packed.chapters.length} 章 · {formatNumber(selectedWords)} 字</strong>
                  <span>{scopeInfo.scopeLabel}</span>
                  {packed.truncated ? <em>篇幅较长，本次自动截取前面的内容；建议按卷或按章审阅。</em> : null}
                </>
              ) : (
                <>
                  <strong>所选范围还没有正文</strong>
                  <span>换一个范围，或先回到写作台写几句。</span>
                </>
              )}
            </div>
          </div>

          <button type="button" className="btn btn-primary btn-xl review-run-btn" onClick={runReview} disabled={!connected || !hasContent || running}>
            {running ? <LoaderCircle size={19} className="spin" /> : <Sparkles size={18} />}
            {running ? '正在细读…' : '开始阅稿'}
          </button>
          <p className="compose-note"><ShieldCheck size={14} /> 只发送所选范围的正文与你的要求，不会附带其他书籍的内容。</p>
        </section>

        <section className="panel-card review-result">
          <div className="review-result-head">
            <div>
              <span className="eyebrow">AI REVIEW REPORT</span>
              <h2>审稿报告</h2>
            </div>
            {result ? (
              <button type="button" className="btn btn-secondary btn-sm" onClick={copyReport}>
                {copied ? <Check size={15} /> : <Copy size={15} />}
                {copied ? '已复制' : '复制意见'}
              </button>
            ) : null}
          </div>

          {error ? (
            <div className="inline-alert error" role="alert">
              <CircleAlert size={17} /><span>{error}</span>
            </div>
          ) : null}

          {running && !result ? (
            <div className="review-loading">
              <div className="review-loader-ring"><span /><LoaderCircle size={38} strokeWidth={1.2} /></div>
              <h3>正在细读你的文字…</h3>
              <p>审阅范围：{scopeInfo.scopeLabel}</p>
              <blockquote>“读得慢一点，才看得见句子的呼吸。”</blockquote>
            </div>
          ) : result ? (
            <div className="review-report">
              {running ? (
                <div className="review-updating">
                  <LoaderCircle size={15} className="spin" />
                  <span>正在生成新的审稿报告；在它完成前，上一次结果继续保留。</span>
                </div>
              ) : null}
              <div className="review-report-meta">
                <span className="mode-badge ai"><Sparkles size={13} /> {result.metaLabel}</span>
                <span>{result.chapterCount} 章 · {formatNumber(result.words)} 字</span>
                <span className="meta-scope">{result.scopeLabel}</span>
                {result.truncated ? <span className="meta-warning">篇幅较长，仅审阅了前面的内容</span> : null}
                <span className="report-time">{formatDateTime(result.createdAt)}</span>
              </div>
              <MarkdownContent>{result.content}</MarkdownContent>
              <div className="review-disclaimer">
                <ShieldCheck size={14} /> 审稿意见由 AI 生成，仅供参考。最终如何修改，始终由你这位作者决定。
              </div>
            </div>
          ) : (
            <div className="review-placeholder">
              <div className="manuscript-art" aria-hidden="true">
                <div className="manuscript-sheet sheet-back" />
                <div className="manuscript-sheet sheet-front">
                  <span /><span /><span /><span /><span className="short" />
                  <i><ScanText size={24} /></i>
                </div>
              </div>
              <h3>把稿子交出来，先让另一位读者细读。</h3>
              <p>它不会替你决定故事该怎么写，只会指出那些值得再看一眼的地方。</p>
              <div className="review-points">
                <span><CircleCheck size={15} /> 哪些段落真正打动人</span>
                <span><CircleCheck size={15} /> 哪里节奏拖沓或逻辑松动</span>
                <span><CircleCheck size={15} /> 错别字、病句与标点疏漏</span>
                <span><CircleCheck size={15} /> 下一步最值得修改的地方</span>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

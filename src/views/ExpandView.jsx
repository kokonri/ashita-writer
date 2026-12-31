import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CircleAlert,
  FilePenLine,
  FileText,
  LoaderCircle,
  Plus,
  RotateCcw,
  Save,
  Scissors,
  Sparkles,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { allChapters, findChapter, volumeTitle } from '../lib/book.js';
import { friendlyError } from '../lib/api.js';
import {
  DEFAULT_EXPANSION_PROMPT,
  EXPANSION_TENDENCIES,
  EXPAND_TARGET_MAX,
  EXPAND_TARGET_MIN,
  applySelectionEdit,
  cleanExpansionDraft,
  normalizeExpansionTarget,
  targetStatus,
} from '../lib/expand.js';
import { countWords, formatNumber } from '../lib/text.js';

const STEPS = [
  { id: 'input', label: '输入内容' },
  { id: 'words', label: '设置字数' },
  { id: 'prompt', label: '设置提示词' },
  { id: 'expand', label: '完成扩写' },
  { id: 'trim', label: '裁剪校对' },
  { id: 'save', label: '保存书库' },
];

const QUICK_TARGETS = [500, 1500, 3000, 5000, 6000];

export function ExpandView({
  book,
  activeChapterId,
  canUseAI,
  onGoSettings,
  onSaveExpandedChapter,
  onToast,
  onNewBook,
}) {
  const located = findChapter(book, activeChapterId);
  const chapterVolume = located?.volume || null;
  const chapterOptions = useMemo(() => allChapters(book), [book]);
  const [phase, setPhase] = useState('setup');
  const [source, setSource] = useState('');
  const [chapterToLoad, setChapterToLoad] = useState('');
  const [sourceLabel, setSourceLabel] = useState('');
  const [targetWords, setTargetWords] = useState(500);
  const [tendency, setTendency] = useState('balanced');
  const [prompt, setPrompt] = useState(DEFAULT_EXPANSION_PROMPT);
  const [draft, setDraft] = useState('');
  const [generatedDraft, setGeneratedDraft] = useState('');
  const [history, setHistory] = useState([]);
  const [meta, setMeta] = useState(null);
  const [selection, setSelection] = useState({ start: 0, end: 0 });
  const [chapterName, setChapterName] = useState('扩写稿');
  const [volumeId, setVolumeId] = useState(chapterVolume?.id || '');
  const [running, setRunning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [tempInfo, setTempInfo] = useState(null);
  const [tempError, setTempError] = useState('');
  const sourceRef = useRef(null);
  const draftRef = useRef(null);
  const tempIdRef = useRef(null);
  const tempWriteTimer = useRef(null);
  const tempWriteChainRef = useRef(Promise.resolve());

  const sourceWords = useMemo(() => countWords(source), [source]);
  const draftWords = useMemo(() => countWords(draft), [draft]);
  const selectedCount = Math.max(0, selection.end - selection.start);
  const selectedWords = useMemo(() => (
    selectedCount > 0 ? countWords(draft.slice(selection.start, selection.end)) : 0
  ), [draft, selection, selectedCount]);
  const activeStep = running ? 3 : phase === 'trim' ? (saving ? 5 : 4) : 2;
  const canGenerate = Boolean(canUseAI && source.trim() && !running && tempInfo?.id);
  const canTrim = selection.end > selection.start;

  useEffect(() => {
    if (!book?.id) return undefined;
    let cancelled = false;
    tempWriteChainRef.current = Promise.resolve();
    window.mojian.expansion.createTemp().then((info) => {
      if (cancelled) {
        window.mojian.expansion.removeTemp({ id: info.id }).catch(() => {});
        return;
      }
      tempIdRef.current = info.id;
      setTempInfo(info);
      setTempError('');
    }).catch((createError) => {
      if (!cancelled) setTempError(friendlyError(createError));
    });
    return () => {
      cancelled = true;
      if (tempWriteTimer.current) {
        clearTimeout(tempWriteTimer.current);
        tempWriteTimer.current = null;
      }
      const id = tempIdRef.current;
      tempIdRef.current = null;
      if (id) {
        tempWriteChainRef.current.catch(() => {}).finally(() => {
          window.mojian.expansion.removeTemp({ id }).catch(() => {});
        });
      }
    };
  }, [book?.id]);

  useEffect(() => {
    if (!tempInfo?.id || !tempIdRef.current || phase !== 'trim' || saving || !draft) return undefined;
    if (tempWriteTimer.current) clearTimeout(tempWriteTimer.current);
    tempWriteTimer.current = setTimeout(() => {
      tempWriteTimer.current = null;
      const id = tempIdRef.current;
      if (!id) return;
      tempWriteChainRef.current = tempWriteChainRef.current
        .catch(() => {})
        .then(() => window.mojian.expansion.writeTemp({ id, content: draft }))
        .catch(() => {});
    }, 350);
    return () => {
      if (tempWriteTimer.current) {
        clearTimeout(tempWriteTimer.current);
        tempWriteTimer.current = null;
      }
    };
  }, [draft, phase, saving, tempInfo?.id]);

  if (!book) {
    return (
      <div className="view-shell expand-view">
        <div className="view-empty-state">
          <div className="view-empty-icon"><FilePenLine size={36} strokeWidth={1.35} /></div>
          <h2>先有一本书，再把一段文字写得更有画面。</h2>
          <p>AI 扩写会把你的原文保留在书库里，扩写结果经过你亲手裁剪确认后，才保存为新的章节。</p>
          <button type="button" className="btn btn-primary btn-lg" onClick={onNewBook}><Plus size={17} /> 创建一本书</button>
        </div>
      </div>
    );
  }

  function clearMessages() {
    if (error) setError('');
  }

  function loadSelectedChapter() {
    const selected = chapterOptions.find((item) => item.id === chapterToLoad);
    if (!selected) {
      setError('请先在章节列表里选择要载入的章节；也可以直接在左侧输入或粘贴原文。');
      return;
    }
    if (!String(selected.content || '').trim()) {
      setError(`「${selected.label}」还没有正文，请另选一章，或直接在左侧输入内容。`);
      return;
    }
    setSource(selected.content);
    setSourceLabel(`${selected.volumeTitle} · ${selected.label}`);
    setChapterName(`${selected.title || '扩写稿'} · 扩写`);
    setError('');
    onToast(`已由你手动载入「${selected.label}」的正文。`, 'success');
  }

  function clearSource() {
    setSource('');
    setSourceLabel('');
    setError('');
  }

  function chooseTendency(item) {
    setTendency(item.id);
    setPrompt(item.prompt);
    clearMessages();
  }

  function readSelection() {
    const element = draftRef.current;
    if (!element) return { start: 0, end: 0 };
    const next = { start: element.selectionStart, end: element.selectionEnd };
    setSelection(next);
    return next;
  }

  function applyTrim(mode) {
    const range = readSelection();
    try {
      const nextDraft = applySelectionEdit(draft, range.start, range.end, mode);
      if (!nextDraft.trim()) throw new Error('裁剪后内容为空，已保留原完成稿。');
      setHistory((previous) => [...previous.slice(-19), draft]);
      setDraft(nextDraft);
      setError('');
      const nextSelection = mode === 'delete'
        ? { start: Math.min(range.start, nextDraft.length), end: Math.min(range.start, nextDraft.length) }
        : { start: 0, end: nextDraft.length };
      setSelection(nextSelection);
      requestAnimationFrame(() => {
        const element = draftRef.current;
        if (!element) return;
        element.focus();
        try {
          element.setSelectionRange(nextSelection.start, nextSelection.end);
        } catch {
          // 选区在重绘后可能变化，忽略即可，文本本身已正确更新。
        }
      });
      onToast(mode === 'delete' ? '已删除选中文字，可在右侧撤销。' : '已只保留选中文字，可在右侧撤销。', 'info');
    } catch (trimError) {
      setError(trimError.message);
    }
  }

  function undoTrim() {
    if (history.length === 0) return;
    const previous = history[history.length - 1];
    setHistory((items) => items.slice(0, -1));
    setDraft(previous);
    setSelection({ start: 0, end: 0 });
    setError('');
    requestAnimationFrame(() => draftRef.current?.focus());
    onToast('已撤销上一步裁剪。', 'info');
  }

  function restoreGenerated() {
    if (draft === generatedDraft) return;
    setHistory((previous) => [...previous.slice(-19), draft]);
    setDraft(generatedDraft);
    setSelection({ start: 0, end: 0 });
    setError('');
    onToast('已恢复完整扩写稿，可重新裁剪。', 'info');
  }

  async function runExpansion() {
    if (!canUseAI) {
      onGoSettings();
      return;
    }
    if (!tempInfo?.id) {
      setError('临时空白稿尚未准备好，请稍候再试。');
      return;
    }
    if (!source.trim()) {
      setError('请先输入要扩写的内容，或从章节列表中选定一章并点“载入所选章节”。');
      sourceRef.current?.focus();
      return;
    }
    if (targetWords < EXPAND_TARGET_MIN || targetWords > EXPAND_TARGET_MAX) {
      setError(`扩写字数需要在 ${EXPAND_TARGET_MIN} 到 ${EXPAND_TARGET_MAX} 字之间。`);
      return;
    }
    if (!prompt.trim()) {
      setError('请填写扩写提示词，例如希望更侧重环境、心理或对话。');
      return;
    }
    setRunning(true);
    setError('');
    try {
      const response = await window.mojian.ai.expand({
        content: source.trim(),
        targetWords: normalizeExpansionTarget(targetWords),
        instruction: prompt.trim(),
      });
      const cleaned = cleanExpansionDraft(response.content);
      if (!cleaned) throw new Error('模型没有返回可裁剪的正文，请重试或调整提示词。');
      setDraft(cleaned);
      setGeneratedDraft(cleaned);
      setHistory([]);
      setSelection({ start: 0, end: 0 });
      setMeta({
        model: response.model || 'AI 模型',
        targetWords: response.targetWords || normalizeExpansionTarget(targetWords),
        createdAt: response.createdAt || new Date().toISOString(),
      });
      setVolumeId(chapterVolume?.id || book.volumes[book.volumes.length - 1]?.id || '');
      setPhase('trim');
      onToast('扩写完成，已进入裁剪与校对。请确认后再保存到书库。', 'success');
    } catch (expandError) {
      setError(friendlyError(expandError));
    } finally {
      setRunning(false);
    }
  }

  async function saveDraft() {
    if (!draft.trim()) {
      setError('完成稿为空，无法保存。');
      return;
    }
    setSaving(true);
    setError('');
    try {
      if (tempWriteTimer.current) {
        clearTimeout(tempWriteTimer.current);
        tempWriteTimer.current = null;
      }
      await tempWriteChainRef.current.catch(() => {});
      const tempId = tempIdRef.current;
      await onSaveExpandedChapter({
        volumeId: volumeId || null,
        title: chapterName.trim() || '扩写稿',
        content: draft,
        tempId: tempId || undefined,
      });
      if (tempId) {
        tempIdRef.current = null;
        setTempInfo(null);
      }
      setPhase('setup');
      setDraft('');
      setGeneratedDraft('');
      setHistory([]);
      setMeta(null);
      setSelection({ start: 0, end: 0 });
    } catch (saveError) {
      setError(friendlyError(saveError));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="view-shell expand-view">
      <div className="expand-head">
        <div>
          <span className="eyebrow">AI EXPANSION STUDIO</span>
          <h2>把一段文字，展开成更有画面的场景。</h2>
          <p>原文只作为参照，不会自动改动书稿。扩写完成后，先由你亲手裁剪、校对，再决定是否保存进书库。</p>
        </div>
        <div className="expand-ai-state">
          <span className={`status-chip ${canUseAI ? 'on' : ''}`}><span className="key-status-dot" /> {canUseAI ? 'AI 已连接' : 'AI 未连接'}</span>
          {!canUseAI ? <button type="button" className="text-link" onClick={onGoSettings}>前往设置 →</button> : null}
        </div>
      </div>

      <ol className="expand-steps" aria-label="AI 扩写流程">
        {STEPS.map((step, index) => (
          <li key={step.id} className={`expand-step${index < activeStep ? ' done' : ''}${index === activeStep ? ' active' : ''}`}>
            <span>{index < activeStep ? <Check size={13} /> : String(index + 1).padStart(2, '0')}</span>
            <strong>{step.label}</strong>
          </li>
        ))}
      </ol>

      <div
        className={`expand-temp-note${tempError ? ' error' : ''}`}
        data-temp-file={tempInfo?.fileName || ''}
      >
        <FileText size={15} />
        <div>
          <strong>{phase === 'trim' ? '临时完成稿' : '临时空白稿'}</strong>
          <code>{tempInfo?.fileName || (tempError ? '创建失败' : '正在准备临时文件…')}</code>
          <span>
            {tempError || (phase === 'trim'
              ? '当前完成稿会自动备份到这个临时文件；成功保存到书库后立即删除。'
              : '默认是一张空白稿，不会自动载入任何章节；内容由你决定。成功保存到书库或离开本页后自动删除临时文件。')}
          </span>
        </div>
      </div>

      {book.volumes.length === 0 && phase === 'trim' ? (
        <div className="inline-alert info"><CircleAlert size={17} /><span>这本书还没有分卷。保存时会自动创建第一卷，并把扩写稿作为新章节放进去。</span></div>
      ) : null}

      {error ? (
        <div className="inline-alert error" role="alert">
          <CircleAlert size={17} /><span>{error}</span>
          <button type="button" className="icon-btn icon-btn-xs" aria-label="关闭错误提示" onClick={() => setError('')}><X size={13} /></button>
        </div>
      ) : null}

      {phase === 'setup' ? (
        <div className="expand-setup">
          <section className="panel-card expand-source-card">
            <div className="expand-card-head">
              <div>
                <span className="eyebrow">STEP 01 · SOURCE</span>
                <h3><FilePenLine size={19} /> 要扩写的内容</h3>
                <p>默认是一张空白临时稿，不会自动读取任何章节。需要时先选择章节，再点“载入所选章节”；也可以直接输入或粘贴。</p>
              </div>
            </div>
            <div className="expand-source-controls">
              <div className="select-wrap expand-chapter-select">
                <select
                  className="select-input"
                  value={chapterToLoad}
                  onChange={(event) => { setChapterToLoad(event.target.value); setError(''); }}
                  aria-label="选择要载入的章节"
                  disabled={running || chapterOptions.length === 0}
                >
                  <option value="">{chapterOptions.length > 0 ? '选择章节（不自动载入）' : '这本书还没有章节'}</option>
                  {chapterOptions.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.volumeTitle} · {item.label}{item.id === activeChapterId ? ' · 当前章节' : ''}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={loadSelectedChapter}
                disabled={!chapterToLoad || running}
              >
                <BookOpen size={15} /> 载入所选章节
              </button>
              {source ? (
                <button type="button" className="btn btn-ghost btn-sm" onClick={clearSource} disabled={running}>
                  <X size={14} /> 清空原文
                </button>
              ) : null}
            </div>
            <textarea
              ref={sourceRef}
              className="text-input textarea-input expand-source-input"
              value={source}
              onChange={(event) => { setSource(event.target.value); setSourceLabel(''); clearMessages(); }}
              placeholder="在这里直接输入或粘贴需要扩写的文字；不会自动载入章节。"
              maxLength={20000}
              spellCheck={false}
              aria-label="要扩写的原文"
              disabled={running}
            />
            <div className="expand-counter-row">
              <span>原文 <strong>{formatNumber(sourceWords)}</strong> 字</span>
              <span className="expand-hint">
                {source.length > 0 ? `${sourceLabel || '手动输入 / 粘贴'} · 最多 20,000 字符` : '空白临时稿 · 最多 20,000 字符'}
              </span>
            </div>
          </section>

          <div className="expand-settings-column">
            <section className="panel-card expand-settings-card">
              <div className="expand-card-head compact">
                <div>
                  <span className="eyebrow">STEP 02 · LENGTH</span>
                  <h3>希望扩写到多少字</h3>
                  <p>字数为大致目标，按汉字、字母、数字计数，不含标点与空格。</p>
                </div>
              </div>
              <div className="expand-target-row">
                <label className="expand-target-input">
                  <input
                    className="text-input"
                    type="number"
                    min={EXPAND_TARGET_MIN}
                    max={EXPAND_TARGET_MAX}
                    step="50"
                    value={targetWords}
                    onChange={(event) => { setTargetWords(Number(event.target.value)); clearMessages(); }}
                    disabled={running}
                    aria-label="扩写字数"
                  />
                  <span>字</span>
                </label>
                <div className="expand-quick-targets" role="group" aria-label="常用扩写字数">
                  {QUICK_TARGETS.map((value) => (
                    <button
                      key={value}
                      type="button"
                      className={`target-chip${targetWords === value ? ' active' : ''}`}
                      onClick={() => { setTargetWords(value); clearMessages(); }}
                      disabled={running}
                    >
                      {value}
                    </button>
                  ))}
                </div>
              </div>
              <span className="form-hint">可设置 {EXPAND_TARGET_MIN}–{formatNumber(EXPAND_TARGET_MAX)} 字。目标只是方向，最终以你裁剪后的完成稿为准。</span>
            </section>

            <section className="panel-card expand-settings-card">
              <div className="expand-card-head compact">
                <div>
                  <span className="eyebrow">STEP 03 · DIRECTION</span>
                  <h3>扩写提示词</h3>
                  <p>告诉 AI 这次最想补足什么，也可以直接写你自己的要求。</p>
                </div>
              </div>
              <div className="expand-tendencies" role="group" aria-label="扩写倾向">
                {EXPANSION_TENDENCIES.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={`target-chip${tendency === item.id ? ' active' : ''}`}
                    onClick={() => chooseTendency(item)}
                    disabled={running}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <textarea
                className="text-input textarea-input expand-prompt-input"
                value={prompt}
                onChange={(event) => { setPrompt(event.target.value); setTendency('custom'); clearMessages(); }}
                maxLength={2000}
                placeholder="例如：重点扩写雨夜渡口的环境，以及沈砚舟点亮渡灯时的心理变化，不要改变原有情节。"
                aria-label="扩写提示词"
                disabled={running}
              />
              <div className="expand-counter-row">
                <span>{prompt.length.toLocaleString('zh-CN')} / 2,000 字符</span>
                <span className="expand-hint">不改变原意，只扩展细节</span>
              </div>
            </section>

            <div className="expand-run-row">
              {!canUseAI ? (
                <div className="expand-ai-warning">
                  <CircleAlert size={16} />
                  <span>需要先在「设置 → AI 接口」连接一个文本模型，才能扩写。</span>
                  <button type="button" className="text-link" onClick={onGoSettings}>去设置 →</button>
                </div>
              ) : null}
              <button
                type="button"
                className="btn btn-primary btn-xl expand-run-btn"
                onClick={runExpansion}
                disabled={!canGenerate}
              >
                {running ? <LoaderCircle size={19} className="spin" /> : <Sparkles size={19} />}
                {running ? '正在扩写，请稍候…' : '完成扩写'}
                {!running ? <ArrowRight size={17} /> : null}
              </button>
              {running ? <span className="expand-running-note">正在把提示词与原文交给已配置的模型；扩写不会改动书稿，完成后会进入裁剪。</span> : null}
            </div>
          </div>
        </div>
      ) : null}

      {phase === 'trim' ? (
        <div className="expand-trim">
          <div className="expand-trim-main">
            <section className="panel-card expand-draft-card">
              <div className="expand-card-head compact">
                <div>
                  <span className="eyebrow">STEP 05 · TRIM &amp; PROOF</span>
                  <h3><Scissors size={18} /> 裁剪与校对完成稿</h3>
                  <p>{meta ? `${meta.model} · 目标约 ${formatNumber(meta.targetWords)} 字` : '模型完成稿'}。直接修改正文，或选中片段后删除／只保留选中内容。</p>
                </div>
                <div className="expand-draft-meta">
                  <span className={`expand-target-state${Math.abs(draftWords - (meta?.targetWords || 0)) > Math.max(25, (meta?.targetWords || 0) * 0.08) ? ' off' : ''}`}>
                    {targetStatus(draftWords, meta?.targetWords || targetWords)}
                  </span>
                </div>
              </div>
              <textarea
                ref={draftRef}
                className="text-input textarea-input expand-draft-input"
                value={draft}
                onChange={(event) => { setDraft(event.target.value); setSelection({ start: 0, end: 0 }); clearMessages(); }}
                onSelect={(event) => setSelection({ start: event.currentTarget.selectionStart, end: event.currentTarget.selectionEnd })}
                onKeyUp={(event) => setSelection({ start: event.currentTarget.selectionStart, end: event.currentTarget.selectionEnd })}
                onMouseUp={(event) => setSelection({ start: event.currentTarget.selectionStart, end: event.currentTarget.selectionEnd })}
                maxLength={30000}
                spellCheck={false}
                aria-label="扩写完成稿"
                disabled={saving}
              />
              <div className="expand-counter-row">
                <span>完成稿 <strong>{formatNumber(draftWords)}</strong> 字</span>
                <span className="expand-hint">{selectedCount > 0 ? `已选中 ${selectedCount} 字符 · ${selectedWords} 字` : '未选中文字；可直接在正文中编辑'}</span>
              </div>
            </section>
          </div>

          <aside className="expand-trim-side">
            <section className="panel-card expand-tools-card">
              <div className="expand-card-head compact">
                <div>
                  <span className="eyebrow">TRIM TOOLS</span>
                  <h3><Scissors size={17} /> 裁剪工具</h3>
                </div>
              </div>
              <p className="expand-tool-note">先在左侧选中文字，再决定删掉它，还是只留下它。你也可以直接手动改写，或撤销每一步裁剪。</p>
              <div className="expand-tool-grid">
                <button type="button" className="btn btn-secondary" onClick={() => applyTrim('delete')} disabled={!canTrim || saving} title="删除完成稿中当前选中的文字">
                  <Trash2 size={15} /> 删除选中
                </button>
                <button type="button" className="btn btn-soft" onClick={() => applyTrim('keep')} disabled={!canTrim || saving} title="只保留当前选中的文字，其余部分裁掉">
                  <Scissors size={15} /> 只保留选中
                </button>
              </div>
              <div className="expand-tool-grid">
                <button type="button" className="btn btn-ghost" onClick={undoTrim} disabled={history.length === 0 || saving}>
                  <Undo2 size={15} /> 撤销裁剪
                </button>
                <button type="button" className="btn btn-ghost" onClick={restoreGenerated} disabled={draft === generatedDraft || saving}>
                  <RotateCcw size={15} /> 恢复完整稿
                </button>
              </div>
              <div className="expand-selection-note">
                {selectedCount > 0
                  ? <>当前选区：{selectedCount} 字符，约 {selectedWords} 字</>
                  : '还没有选区。选中一段文字后，上面的裁剪按钮才会启用。'}
              </div>
            </section>

            <section className="panel-card expand-save-card">
              <div className="expand-card-head compact">
                <div>
                  <span className="eyebrow">STEP 06 · SAVE</span>
                  <h3><Save size={17} /> 保存进书库</h3>
                  <p>会保存成一本新章节，原章节不会被覆盖。</p>
                </div>
              </div>
              <label className="form-field">
                <span className="form-label">新章节标题</span>
                <input
                  className="text-input"
                  type="text"
                  value={chapterName}
                  onChange={(event) => setChapterName(event.target.value)}
                  maxLength={60}
                  placeholder="例如：雾里的渡灯 · 扩写"
                  disabled={saving}
                />
              </label>
              <label className="form-field">
                <span className="form-label">保存到分卷</span>
                <div className="select-wrap">
                  <select
                    className="select-input"
                    value={volumeId}
                    onChange={(event) => setVolumeId(event.target.value)}
                    disabled={saving}
                    aria-label="保存到分卷"
                  >
                    {book.volumes.length === 0 ? <option value="">保存时自动创建第一卷</option> : null}
                    {book.volumes.map((volume) => <option key={volume.id} value={volume.id}>{volumeTitle(volume)}</option>)}
                  </select>
                </div>
              </label>
              <div className="expand-save-note"><Check size={14} /> 保存前请确认完成稿已经校对；保存后可在写作台继续修改。</div>
              <button type="button" className="btn btn-primary btn-lg expand-save-btn" onClick={saveDraft} disabled={saving || !draft.trim()}>
                {saving ? <LoaderCircle size={17} className="spin" /> : <Save size={17} />}
                {saving ? '正在写入书库…' : '保存到书库'}
              </button>
              <div className="expand-save-secondary">
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setPhase('setup'); setError(''); }} disabled={saving}>
                  <ArrowLeft size={14} /> 返回修改字数或提示词
                </button>
              </div>
            </section>
          </aside>
        </div>
      ) : null}
    </div>
  );
}

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  CircleAlert,
  ImagePlus,
  LoaderCircle,
  RefreshCw,
  Settings2,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { friendlyError } from '../lib/api.js';
import { buildChapterIllustrationPrompt } from '../lib/illustration.js';
import { PORTRAIT_STYLES } from '../lib/portrait.js';

const ILLUSTRATION_STYLE_ID = 'anime';

export function ChapterIllustrationButton({
  bookId,
  bookTitle,
  chapter,
  content,
  settings,
  onToast,
  onGoSettings,
}) {
  const [saved, setSaved] = useState(null);
  const [pending, setPending] = useState(null);
  const [active, setActive] = useState('none');
  const [checking, setChecking] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState('plan');
  const [error, setError] = useState('');
  const [errorSource, setErrorSource] = useState('generate');

  useEffect(() => {
    let cancelled = false;
    setChecking(true);
    setSaved(null);
    setPending(null);
    setActive('none');
    setError('');
    setDialogOpen(false);
    window.mojian.illustration.load({ bookId, chapterId: chapter.id })
      .then((result) => {
        if (cancelled) return;
        const savedResult = result?.saved || null;
        const pendingResult = result?.pending || null;
        setSaved(savedResult);
        setPending(pendingResult);
        setActive(pendingResult ? 'pending' : savedResult ? 'saved' : 'none');
      })
      .catch(() => {
        // 读取旧插图失败不应阻止作者继续写作或重新生成。
      })
      .finally(() => {
        if (!cancelled) setChecking(false);
      });
    return () => { cancelled = true; };
  }, [bookId, chapter.id]);

  const activeRecord = active === 'pending' ? pending : active === 'saved' ? saved : null;
  const isPending = active === 'pending' && Boolean(pending);
  const target = activeRecord?.illustration?.target || null;

  async function generateIllustration() {
    if (busy) return;
    setDialogOpen(true);
    setBusy(true);
    setError('');
    setStage('plan');
    try {
      const plan = await window.mojian.illustration.plan({
        bookId,
        chapterId: chapter.id,
        chapterTitle: chapter.title,
        content,
      });
      if (!plan?.referenceCharacters?.length) {
        throw new Error('没有找到带有人设图的出场角色，无法生成章节插图。');
      }
      setStage('render');
      const style = PORTRAIT_STYLES.find((item) => item.id === ILLUSTRATION_STYLE_ID) || PORTRAIT_STYLES[0];
      const prefix = settings?.image?.prefixPrompts?.[ILLUSTRATION_STYLE_ID] ?? style.defaultPrefix;
      const prompt = buildChapterIllustrationPrompt({
        bookTitle,
        chapterTitle: chapter.title,
        scene: plan.scene,
        characters: plan.referenceCharacters,
        styleId: ILLUSTRATION_STYLE_ID,
        prefix,
      });
      const result = await window.mojian.illustration.render({
        bookId,
        chapterId: chapter.id,
        chapterTitle: chapter.title,
        prompt,
        scene: plan.scene,
        references: plan.referenceCharacters.map((character) => ({
          id: character.id,
          name: character.name,
          fileName: character.portraitFileName,
        })),
        analysisSource: plan.analysisSource,
        analysisModel: plan.analysisModel,
        warning: plan.warning || '',
      });
      if (!result?.illustration || !result?.dataUrl) {
        throw new Error('Agnes 没有返回可确认的章节插图，请重试。');
      }
      setPending(result);
      setActive('pending');
      onToast('章节插图预览已生成，尚未保存。请确认保存或重新绘图。', 'info');
    } catch (illustrationError) {
      setErrorSource('generate');
      setError(friendlyError(illustrationError));
    } finally {
      setBusy(false);
    }
  }

  async function confirmIllustration() {
    if (busy || !pending) return;
    setBusy(true);
    setError('');
    setStage('save');
    try {
      const result = await window.mojian.illustration.confirm({ bookId, chapterId: chapter.id });
      setSaved(result);
      setPending(null);
      setActive('saved');
      onToast('已确认保存章节插图，可在书库的「插图」文件夹中查看。', 'success');
    } catch (confirmError) {
      setErrorSource('confirm');
      setError(friendlyError(confirmError));
    } finally {
      setBusy(false);
    }
  }

  async function discardPending() {
    if (busy || !pending) return;
    setBusy(true);
    setError('');
    setStage('discard');
    try {
      await window.mojian.illustration.discard({ bookId, chapterId: chapter.id });
      setPending(null);
      if (saved) {
        setActive('saved');
        onToast('已放弃待确认的新稿，原插图保持不变。', 'info');
      } else {
        setActive('none');
        setDialogOpen(false);
        onToast('已放弃待确认的章节插图。', 'info');
      }
    } catch (discardError) {
      setErrorSource('discard');
      setError(friendlyError(discardError));
    } finally {
      setBusy(false);
    }
  }

  function retryLastAction() {
    if (errorSource === 'confirm') confirmIllustration();
    else if (errorSource === 'discard') discardPending();
    else generateIllustration();
  }

  function handleTrigger() {
    if (checking || busy) return;
    if (pending || saved) {
      setError('');
      setDialogOpen(true);
      return;
    }
    generateIllustration();
  }

  function closeDialog() {
    if (busy) return;
    setError('');
    setDialogOpen(false);
  }

  function handleGoSettings() {
    setDialogOpen(false);
    setError('');
    onGoSettings();
  }

  const canGoSettings = /Agnes|API Key|密钥/i.test(error);
  return (
    <>
      <button
        type="button"
        className="btn btn-soft illustration-trigger"
        onClick={handleTrigger}
        disabled={checking || busy}
        title={pending ? '确认保存或重新绘图' : saved ? '查看本章已保存的插图或重新绘图' : '由 Agnes AI 查询本章场景，并调用角色人设图创作插画'}
      >
        {checking || busy ? <LoaderCircle size={16} className="spin" /> : <ImagePlus size={16} />}
        {checking ? '检查插图…' : busy ? '正在绘制插图…' : pending ? '确认本章插图' : saved ? '查看本章插图' : '生成章节插图'}
      </button>

      {dialogOpen ? createPortal(
        <div className="modal-backdrop illustration-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) closeDialog(); }}>
          <section className="modal-card illustration-dialog" role="dialog" aria-modal="true" aria-labelledby="illustration-dialog-title">
            <button type="button" className="modal-close" onClick={closeDialog} disabled={busy} aria-label="关闭章节插图">
              <X size={18} />
            </button>
            <div className="modal-eyebrow"><ImagePlus size={15} /><span>CHAPTER ILLUSTRATION</span></div>
            <h2 id="illustration-dialog-title">「{chapter.title}」的章节插图</h2>
            <p className="modal-desc">
              {isPending
                ? <>这张插图已经绘制完成，但<strong>尚未保存到书库</strong>。请核对后点 <strong>确认保存</strong>；不满意可点 <strong>重新绘图</strong>。只有确认保存后，才会写入本书的“插图”文件夹并替换正式插图。</>
                : activeRecord
                  ? <>这张插图已经确认并保存在书库的 <strong>插图</strong> 文件夹中。需要更换时点 <strong>重新绘图</strong>；新预览只有再次确认后才会替换它。</>
                  : <>点击下方按钮后，才会调用 Agnes AI 查询本章场景，并结合角色档案里已有的人设图创作插画。打开章节、写作、保存或切换章节都不会自动运行。</>}
            </p>

            {busy ? (
              <div className="illustration-loading" role="status">
                <LoaderCircle size={20} className="spin" />
                <div>
                  <strong>
                    {stage === 'plan'
                      ? '正在查询章节内的场景…'
                      : stage === 'render'
                        ? '正在调用 Agnes AI 绘制预览…'
                        : stage === 'save'
                          ? '正在确认保存到书库…'
                          : '正在处理待确认插图…'}
                  </strong>
                  <span>
                    {stage === 'plan'
                      ? 'Agnes 文本模型正在阅读当前章节、识别主场景和出现的档案角色。'
                      : stage === 'render'
                        ? '已选中主场景，正在把对应角色的人设图作为参考图发送给 Agnes 图像模型；完成后需要你确认才会保存。'
                        : '正在写入正式插图文件夹。'}
                  </span>
                </div>
              </div>
            ) : null}

            {!busy && error ? (
              <div className="inline-alert error illustration-error" role="alert">
                <CircleAlert size={17} />
                <span>{error}</span>
              </div>
            ) : null}

            {!busy && activeRecord?.illustration && activeRecord.dataUrl ? (
              <>
                  <div className="illustration-review-state">
                    <span className={`illustration-status ${isPending ? 'is-pending' : 'is-saved'}`}>
                      {isPending ? <CircleAlert size={14} /> : <Check size={14} />}
                      {isPending ? '待确认：尚未保存到书库' : '已确认保存'}
                    </span>
                    {isPending && saved ? (
                      <span className="illustration-old-note">已保存的原插图暂未被替换</span>
                    ) : null}
                  </div>

                  <div className="illustration-preview">
                    <img src={activeRecord.dataUrl} alt={`章节插图：${activeRecord.illustration.scene?.title || chapter.title}`} draggable="false" />
                  </div>

                  <div className="illustration-caption">
                    <div className="illustration-caption-head">
                      <span className="illustration-scene-title"><Sparkles size={14} /> {activeRecord.illustration.scene?.title || '章节主场景'}</span>
                      <span className="illustration-model">{activeRecord.illustration.analysisSource === 'local' ? '场景：本地定位' : `场景：${activeRecord.illustration.analysisModel || 'Agnes'}`} · 插画：{activeRecord.illustration.model}</span>
                    </div>
                    {activeRecord.illustration.scene?.summary ? <p>{activeRecord.illustration.scene.summary}</p> : null}
                    {activeRecord.illustration.references?.length ? (
                      <div className="illustration-refs">
                        <span>参考人设图</span>
                        {activeRecord.illustration.references.map((reference) => (
                          <em key={reference.fileName}>{reference.name}</em>
                        ))}
                      </div>
                    ) : null}
                    {activeRecord.illustration.warning ? <p className="illustration-warning">{activeRecord.illustration.warning}</p> : null}
                  </div>

                  {target ? (
                    <div className={`illustration-target${isPending ? ' is-pending' : ''}`}>
                      <span>{isPending ? '确认后保存为' : '已保存为'}</span>
                      <strong>{target.fileName}</strong>
                      <code>本书 / 插图 / {target.volumeFolderName}</code>
                    </div>
                  ) : null}
              </>
            ) : null}

            {!busy && !activeRecord && !error ? (
              <div className="illustration-loading">
                <Sparkles size={20} />
                <div>
                  <strong>还没有本章插图</strong>
                  <span>点击下方按钮，Agnes AI 会先识别场景，再结合角色人设图生成预览；预览需要你确认后才会保存。</span>
                </div>
              </div>
            ) : null}

            <div className="modal-actions illustration-actions">
              <div className="illustration-actions-left">
                {error && canGoSettings ? (
                  <button type="button" className="btn btn-secondary" onClick={handleGoSettings}>
                    <Settings2 size={15} /> 去设置 Agnes 密钥
                  </button>
                ) : null}
                {!error && isPending ? (
                  <button type="button" className="btn btn-ghost illustration-discard" onClick={discardPending} disabled={busy}>
                    <Trash2 size={15} /> 放弃待确认
                  </button>
                ) : null}
              </div>
              <div className="illustration-actions-main">
                <button type="button" className="btn btn-ghost" onClick={closeDialog} disabled={busy}>关闭</button>
                {error ? (
                  <button type="button" className="btn btn-primary" onClick={retryLastAction} disabled={busy}>
                    <RefreshCw size={15} /> 重试
                  </button>
                ) : null}
                {!error && isPending ? (
                  <>
                    <button type="button" className="btn btn-secondary" onClick={generateIllustration} disabled={busy}>
                      <RefreshCw size={15} /> 重新绘图
                    </button>
                    <button type="button" className="btn btn-primary" onClick={confirmIllustration} disabled={busy}>
                      <Check size={15} /> 确认保存
                    </button>
                  </>
                ) : null}
                {!error && active === 'saved' && saved ? (
                  <button type="button" className="btn btn-secondary" onClick={generateIllustration} disabled={busy}>
                    <RefreshCw size={15} /> 重新绘图
                  </button>
                ) : null}
              </div>
            </div>
          </section>
        </div>,
        document.body,
      ) : null}
    </>
  );
}

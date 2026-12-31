import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  Check,
  Coffee,
  Copy,
  FolderOpen,
  Info,
  LoaderCircle,
  X,
} from 'lucide-react';
import { friendlyError } from '../lib/api.js';

function useModalLifecycle(onClose, busy) {
  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, busy]);
}

export function NameDialog({ config, onClose, onConfirm }) {
  const {
    title,
    eyebrow = 'NEW PAGE',
    description = '',
    label = '名称',
    placeholder = '',
    confirmLabel = '确定',
    initialValue = '',
    allowEmpty = false,
    volumes = null,
    initialVolumeId = '',
    previewText = '',
    note = '',
    icon = null,
  } = config || {};
  const [value, setValue] = useState(initialValue || '');
  const [volumeId, setVolumeId] = useState(initialVolumeId || volumes?.[0]?.id || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const inputRef = useRef(null);

  useModalLifecycle(onClose, busy);
  useEffect(() => {
    const timer = setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    }, 60);
    return () => clearTimeout(timer);
  }, []);

  const close = () => {
    if (!busy) onClose();
  };

  async function submit(event) {
    event.preventDefault();
    if (!allowEmpty && !value.trim()) {
      setError(`请填写${label.replace(/（.*?）/g, '')}`);
      inputRef.current?.focus();
      return;
    }
    setBusy(true);
    setError('');
    try {
      await onConfirm(value.trim(), { volumeId });
      onClose();
    } catch (submitError) {
      setError(friendlyError(submitError));
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) close(); }}>
      <section className="modal-card name-dialog" role="dialog" aria-modal="true" aria-labelledby="name-dialog-title">
        <button className="modal-close" type="button" onClick={close} disabled={busy} aria-label="关闭对话框">
          <X size={18} />
        </button>
        <div className="modal-eyebrow">
          {icon || <span className="eyebrow-mark" />}
          <span>{eyebrow}</span>
        </div>
        <h2 id="name-dialog-title">{title}</h2>
        {description ? <p className="modal-desc">{description}</p> : null}
        <form onSubmit={submit}>
          {previewText ? <div className="dialog-preview">{previewText}</div> : null}
          {volumes && volumes.length > 0 ? (
            <label className="form-field">
              <span className="form-label">归入分卷</span>
              <select className="text-input select-input" value={volumeId} onChange={(event) => setVolumeId(event.target.value)} disabled={busy}>
                {volumes.map((volume) => (
                  <option key={volume.id} value={volume.id}>{volume.label}</option>
                ))}
              </select>
            </label>
          ) : null}
          <label className="form-field">
            <span className="form-label">{label}</span>
            <input
              ref={inputRef}
              className="text-input"
              type="text"
              value={value}
              onChange={(event) => { setValue(event.target.value); if (error) setError(''); }}
              placeholder={placeholder}
              maxLength={80}
              disabled={busy}
              autoComplete="off"
            />
            {note ? <span className="form-hint">{note}</span> : null}
          </label>
          {error ? <div className="form-error" role="alert">{error}</div> : null}
          <div className="modal-actions">
            <button className="btn btn-ghost" type="button" onClick={close} disabled={busy}>取消</button>
            <button className="btn btn-primary" type="submit" disabled={busy}>
              {busy ? <LoaderCircle size={16} className="spin" /> : null}
              {busy ? '请稍候…' : confirmLabel}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

export function ConfirmDialog({ config, onClose, onConfirm }) {
  const {
    title,
    eyebrow = 'PLEASE CONFIRM',
    description = '',
    details = '',
    confirmLabel = '确认删除',
  } = config || {};
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useModalLifecycle(onClose, busy);

  const close = () => { if (!busy) onClose(); };
  async function confirm() {
    setBusy(true);
    setError('');
    try {
      await onConfirm();
      onClose();
    } catch (confirmError) {
      setError(friendlyError(confirmError));
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) close(); }}>
      <section className="modal-card confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title">
        <button className="modal-close" type="button" onClick={close} disabled={busy} aria-label="关闭对话框"><X size={18} /></button>
        <div className="confirm-icon"><AlertTriangle size={24} strokeWidth={1.6} /></div>
        <div className="modal-eyebrow"><span>{eyebrow}</span></div>
        <h2 id="confirm-title">{title}</h2>
        {description ? <p className="modal-desc">{description}</p> : null}
        {details ? <div className="confirm-details">{details}</div> : null}
        {error ? <div className="form-error" role="alert">{error}</div> : null}
        <div className="modal-actions">
          <button className="btn btn-ghost" type="button" onClick={close} disabled={busy}>先留着</button>
          <button className="btn btn-danger" type="button" onClick={confirm} disabled={busy}>
            {busy ? <LoaderCircle size={16} className="spin" /> : null}
            {busy ? '正在移入回收站…' : confirmLabel}
          </button>
        </div>
      </section>
    </div>
  );
}

export function LibraryLocationDialog({ config, onClose, onModeChange, onConfirm }) {
  const { currentDir = '', newDir = '', inspect, mode = 'copy', busy = false, error = '' } = config || {};
  useModalLifecycle(onClose, busy);
  const copyPossible = Boolean(inspect?.writable && !inspect?.hasEntries);
  const switchPossible = Boolean(inspect?.writable);
  const canConfirm = !busy && (mode === 'copy' ? copyPossible : switchPossible);

  const close = () => {
    if (!busy) onClose();
  };

  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) close(); }}>
      <section className="modal-card location-dialog" role="dialog" aria-modal="true" aria-labelledby="location-dialog-title">
        <button className="modal-close" type="button" onClick={close} disabled={busy} aria-label="关闭对话框"><X size={18} /></button>
        <div className="modal-eyebrow"><FolderOpen size={15} /><span>MOVE LIBRARY</span></div>
        <h2 id="location-dialog-title">将书库移到新位置</h2>
        <p className="modal-desc">
          更改书库位置不会删除旧文件夹。请选择如何处理现有书稿；切换前会先把当前章节保存到磁盘。
        </p>

        <div className="location-path-view">
          <div>
            <span>当前位置</span>
            <code>{currentDir}</code>
          </div>
          <ArrowRight size={17} />
          <div>
            <span>新位置</span>
            <code>{newDir}</code>
          </div>
        </div>

        <div className="location-options" role="radiogroup" aria-label="书库迁移方式">
          <button
            type="button"
            role="radio"
            aria-checked={mode === 'copy'}
            className={`location-option${mode === 'copy' ? ' active' : ''}`}
            disabled={!copyPossible || busy}
            onClick={() => onModeChange('copy')}
          >
            <span className="location-option-icon"><Copy size={18} /></span>
            <span className="location-option-text">
              <strong>复制现有书稿并切换（推荐）</strong>
              <small>把当前书库里的书籍、分卷、章节与档案完整复制到新位置；旧位置保留作为备份。目标必须是空文件夹。</small>
            </span>
            <span className="mode-radio" />
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={mode === 'switch'}
            className={`location-option${mode === 'switch' ? ' active' : ''}`}
            disabled={!switchPossible || busy}
            onClick={() => onModeChange('switch')}
          >
            <span className="location-option-icon"><FolderOpen size={18} /></span>
            <span className="location-option-text">
              <strong>直接切换到新位置</strong>
              <small>
                {inspect?.bookCount > 0
                  ? `新位置已有 ${inspect.bookCount} 本书，切换后会直接打开这个已有书库，不复制旧书稿。`
                  : '不复制旧书稿；如果新位置是空文件夹，书库会从空白开始。旧位置的文件仍然保留在原处。'}
              </small>
            </span>
            <span className="mode-radio" />
          </button>
        </div>

        {!copyPossible && inspect?.writable ? (
          <div className="location-note">
            <Info size={15} />
            <span>新位置已有文件，无法使用“复制并切换”，请改用“直接切换到新位置”，或另选一个空文件夹。</span>
          </div>
        ) : null}
        {copyPossible && inspect?.bookCount > 0 ? (
          <div className="location-note">
            <Info size={15} />
            <span>新位置已有一个包含 {inspect.bookCount} 本书的书库。直接切换会使用其中已有的书稿。</span>
          </div>
        ) : null}
        {error ? <div className="form-error" role="alert">{error}</div> : null}

        <div className="modal-actions">
          <button className="btn btn-ghost" type="button" onClick={close} disabled={busy}>取消</button>
          <button className="btn btn-primary" type="button" onClick={onConfirm} disabled={!canConfirm}>
            {busy ? <LoaderCircle size={16} className="spin" /> : mode === 'copy' ? <Copy size={16} /> : <ArrowRight size={16} />}
            {busy ? '正在处理书库…' : mode === 'copy' ? '开始复制并切换' : '确认切换到此位置'}
          </button>
        </div>
      </section>
    </div>
  );
}

export function ReminderModal({ modal, onRest, onSnooze, onDismiss }) {
  const isBreak = modal?.kind === 'break';
  const close = isBreak ? onSnooze : onDismiss;

  useEffect(() => {
    if (!modal) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [close, modal]);

  if (!modal) return null;

  return (
    <div className="modal-backdrop reminder-backdrop">
      <section className={`modal-card reminder-modal${isBreak ? ' is-break' : ' is-alarm'}`} role="alertdialog" aria-modal="true" aria-labelledby="reminder-title">
        <div className="reminder-orb">
          {isBreak ? <Coffee size={34} strokeWidth={1.5} /> : <Bell size={32} strokeWidth={1.5} />}
          {isBreak ? (
            <>
              <span className="steam steam-one" />
              <span className="steam steam-two" />
            </>
          ) : null}
        </div>
        <div className="modal-eyebrow"><span>{isBreak ? 'A SMALL PAUSE' : 'TIME HAS COME'}</span></div>
        <h2 id="reminder-title">{modal.title}</h2>
        <p className="reminder-message">{modal.message}</p>
        {isBreak ? (
          <div className="eye-tip">
            <div className="eye-tip-title">20 · 20 · 20 护眼小提示</div>
            <p>看向约六米外的远处，慢慢眨眼 20 秒。顺手倒一杯温水或茶，不必急着回到屏幕。</p>
          </div>
        ) : (
          <div className="alarm-quote">把要做的事写下来，再决定要不要继续。停一停，也是一种完成。</div>
        )}
        <div className="modal-actions reminder-actions">
          {isBreak ? (
            <button className="btn btn-ghost" type="button" onClick={onSnooze}>5 分钟后再提醒</button>
          ) : null}
          <button className="btn btn-primary btn-lg" type="button" onClick={isBreak ? onRest : onDismiss}>
            <Check size={17} /> {isBreak ? '我休息好了' : '知道了'}
          </button>
        </div>
      </section>
    </div>
  );
}

export function ToastStack({ toasts }) {
  return (
    <div className="toast-stack" aria-live="polite" aria-atomic="false">
      {toasts.map((toast) => (
        <div key={toast.id} className={`toast toast-${toast.tone}`}>
          <span className="toast-dot" />
          <span>{toast.message}</span>
        </div>
      ))}
    </div>
  );
}

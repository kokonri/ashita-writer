import { useEffect, useRef, useState } from 'react';
import {
  Bell,
  BookOpen,
  Check,
  CircleAlert,
  CircleCheck,
  Clock3,
  Coffee,
  Eye,
  EyeOff,
  FolderOpen,
  HardDrive,
  Info,
  KeyRound,
  LoaderCircle,
  Paintbrush,
  Palette,
  SearchCheck,
  Settings2,
  ShieldCheck,
  Sparkles,
  Trash2,
  Type,
  Volume2,
  Wifi,
} from 'lucide-react';
import { LibraryLocationDialog } from '../components/Dialogs.jsx';
import { friendlyError } from '../lib/api.js';
import { CREDITS, FREE_DISCLAIMER } from '../lib/credits.js';
import { PORTRAIT_STYLES } from '../lib/portrait.js';
import { playTypewriterClick } from '../lib/typewriter.js';
import {
  AGNES_IMAGE_MODELS,
  AGNES_IMAGE_RATIOS,
  AGNES_IMAGE_SIZES,
  API_PRESETS,
  FONT_LABELS,
  FONT_STACKS,
} from '../lib/settings.js';

function makeDraft(source) {
  return {
    api: { ...source.api },
    search: { ...source.search },
    image: { ...source.image },
    editor: { ...source.editor },
    reminder: { ...source.reminder },
  };
}

const INTERVAL_OPTIONS = [15, 30, 45, 60, 90];

export function SettingsView({
  settings,
  secretFlags,
  appInfo,
  onSaveSettings,
  onTestApi,
  onOpenLibraryFolder,
  onChooseLibraryFolder,
  onInspectLibraryLocation,
  onChangeLibraryLocation,
  testBreak,
  onToast,
}) {
  const [draft, setDraft] = useState(() => makeDraft(settings));
  const [apiKey, setApiKey] = useState('');
  const [tavilyKey, setTavilyKey] = useState('');
  const [agnesKey, setAgnesKey] = useState('');
  const [imageKey, setImageKey] = useState('');
  const [showApiKey, setShowApiKey] = useState(false);
  const [showTavilyKey, setShowTavilyKey] = useState(false);
  const [showAgnesKey, setShowAgnesKey] = useState(false);
  const [showImageKey, setShowImageKey] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState(null);
  const [error, setError] = useState('');
  const [libraryPath, setLibraryPath] = useState(appInfo?.libraryDir || '');
  const [libraryError, setLibraryError] = useState('');
  const [choosingFolder, setChoosingFolder] = useState(false);
  const [locationDialog, setLocationDialog] = useState(null);
  const dirtyRef = useRef(false);

  useEffect(() => {
    if (!dirtyRef.current) setDraft(makeDraft(settings));
  }, [settings]);

  useEffect(() => {
    setLibraryPath(appInfo?.libraryDir || '');
  }, [appInfo?.libraryDir]);

  function updateDraft(updater) {
    setDraft(updater);
    dirtyRef.current = true;
    setDirty(true);
    setTestResult(null);
    if (error) setError('');
  }

  function patchSection(section, key, value) {
    updateDraft((previous) => ({ ...previous, [section]: { ...previous[section], [key]: value } }));
  }

  function patchPortraitPrefix(styleId, value) {
    updateDraft((previous) => ({
      ...previous,
      image: {
        ...previous.image,
        prefixPrompts: {
          ...(previous.image.prefixPrompts || {}),
          [styleId]: value,
        },
      },
    }));
  }

  function applyApiPreset(preset) {
    updateDraft((previous) => ({
      ...previous,
      api: {
        ...previous.api,
        provider: preset.id,
        baseUrl: preset.baseUrl || previous.api.baseUrl,
        model: preset.model || previous.api.model,
      },
    }));
  }

  function currentSettingsPayload() {
    return {
      api: draft.api,
      search: draft.search,
      image: draft.image,
      editor: draft.editor,
      reminder: {
        enabled: draft.reminder.enabled,
        intervalMinutes: draft.reminder.intervalMinutes,
      },
    };
  }

  async function saveWithPayload(payload, successMessage = '设置已保存。') {
    setSaving(true);
    setError('');
    try {
      const result = await onSaveSettings(payload);
      dirtyRef.current = false;
      setDirty(false);
      setDraft(makeDraft(result.settings));
      setTestResult(null);
      onToast(successMessage, 'success');
      return result;
    } catch (saveError) {
      setError(friendlyError(saveError));
      return null;
    } finally {
      setSaving(false);
    }
  }

  async function handleSave() {
    const payload = { settings: currentSettingsPayload() };
    if (apiKey.trim()) payload.apiKey = apiKey.trim();
    if (tavilyKey.trim()) payload.tavilyKey = tavilyKey.trim();
    if (agnesKey.trim()) payload.agnesKey = agnesKey.trim();
    if (imageKey.trim()) payload.imageKey = imageKey.trim();
    const result = await saveWithPayload(payload);
    if (result) {
      setApiKey('');
      setTavilyKey('');
      setAgnesKey('');
      setImageKey('');
    }
  }

  async function clearSecret(kind, label) {
    const result = await saveWithPayload(
      { settings: currentSettingsPayload(), [kind]: null },
      `${label}已清除。`,
    );
    if (!result) return;
    dirtyRef.current = false;
    setDirty(false);
    if (kind === 'apiKey') setApiKey('');
    else if (kind === 'tavilyKey') setTavilyKey('');
    else if (kind === 'agnesKey') setAgnesKey('');
    else setImageKey('');
  }

  async function openAgnesKeyPage() {
    try {
      await window.mojian.system.openExternal('https://platform.agnes-ai.cn');
    } catch (openError) {
      onToast(friendlyError(openError), 'error');
    }
  }

  async function handleTest() {
    setTesting(true);
    setTestResult(null);
    setError('');
    try {
      const response = await onTestApi({
        baseUrl: draft.api.baseUrl,
        model: draft.api.model,
        apiKey: apiKey.trim() || undefined,
      });
      setTestResult({ ok: true, message: `连接成功，模型回复：${response.reply}` });
    } catch (testError) {
      setTestResult({ ok: false, message: friendlyError(testError) });
    } finally {
      setTesting(false);
    }
  }

  async function handleChooseLibraryFolder() {
    setLibraryError('');
    setChoosingFolder(true);
    try {
      const result = await onChooseLibraryFolder();
      if (result?.path) setLibraryPath(result.path);
    } catch (chooseError) {
      setLibraryError(friendlyError(chooseError));
    } finally {
      setChoosingFolder(false);
    }
  }

  async function prepareLibraryLocationChange() {
    const nextPath = libraryPath.trim();
    if (!nextPath) {
      setLibraryError('请填写新的书库文件夹路径。');
      return;
    }
    setLibraryError('');
    try {
      const inspect = await onInspectLibraryLocation(nextPath);
      if (inspect?.error) {
        setLibraryError(inspect.error);
        return;
      }
      setLibraryPath(inspect.path);
      const mode = inspect.hasEntries ? 'switch' : 'copy';
      setLocationDialog({
        currentDir: appInfo?.libraryDir || '',
        newDir: inspect.path,
        inspect,
        mode,
        busy: false,
        error: '',
      });
    } catch (inspectError) {
      setLibraryError(friendlyError(inspectError));
    }
  }

  async function confirmLibraryLocationChange() {
    if (!locationDialog) return;
    const previous = locationDialog;
    setLocationDialog({ ...previous, busy: true, error: '' });
    try {
      const result = await onChangeLibraryLocation({ newDir: previous.newDir, mode: previous.mode });
      setLocationDialog(null);
      setLibraryPath(result.libraryDir);
      setLibraryError('');
      onToast(
        result.mode === 'copy'
          ? `书库已迁移并切换，旧位置文件已保留，共复制 ${result.copiedBooks} 本书。`
          : '书库位置已切换。',
        'success',
      );
    } catch (changeError) {
      setLocationDialog({ ...previous, busy: false, error: friendlyError(changeError) });
    }
  }

  const canTest = !testing && (secretFlags.apiKeySet || Boolean(apiKey.trim()));
  const previewFont = FONT_STACKS[draft.editor.font] || FONT_STACKS.serif;

  return (
    <div className="view-shell settings-view">
      <div className="settings-topline">
        <div>
          <span className="eyebrow">PREFERENCE DESK</span>
          <h2>把写作台，调成你顺手的样子。</h2>
          <p>接口密钥只保存在本机，书稿内容只在你点击 AI 功能时才会发送。</p>
        </div>
        <div className="settings-save-area">
          {dirty ? <span className="unsaved-dot"><span />有未保存的更改</span> : <span className="all-saved"><Check size={14} /> 已是最新设置</span>}
          <button type="button" className="btn btn-primary btn-lg" onClick={handleSave} disabled={saving}>
            {saving ? <LoaderCircle size={17} className="spin" /> : <Check size={17} />}
            {saving ? '正在保存…' : '保存设置'}
          </button>
        </div>
      </div>

      {error ? (
        <div className="inline-alert error" role="alert"><CircleAlert size={17} /><span>{error}</span></div>
      ) : null}

      <div className="settings-grid">
        <section className="panel-card settings-card">
          <div className="settings-card-head">
            <span className="settings-icon"><KeyRound size={20} /></span>
            <div>
              <span className="eyebrow">AI CONNECTION</span>
              <h3>AI 接口</h3>
              <p>使用任意兼容 OpenAI Chat Completions 格式的接口，用于 AI 阅稿与档案精读。</p>
            </div>
          </div>

          <div className="preset-row" role="group" aria-label="接口预设">
            {API_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className={`preset-btn${draft.api.provider === preset.id ? ' active' : ''}`}
                onClick={() => applyApiPreset(preset)}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className="two-field-row">
            <label className="form-field">
              <span className="form-label">Base URL</span>
              <input
                className="text-input"
                type="text"
                value={draft.api.baseUrl}
                onChange={(event) => {
                  patchSection('api', 'baseUrl', event.target.value);
                  setDraft((previous) => ({ ...previous, api: { ...previous.api, provider: 'custom', baseUrl: event.target.value } }));
                }}
                placeholder="https://api.example.com/v1"
                spellCheck={false}
                autoComplete="off"
              />
            </label>
            <label className="form-field">
              <span className="form-label">模型名称</span>
              <input
                className="text-input"
                type="text"
                value={draft.api.model}
                onChange={(event) => {
                  setDraft((previous) => ({ ...previous, api: { ...previous.api, provider: 'custom', model: event.target.value } }));
                  dirtyRef.current = true;
                  setDirty(true);
                  setTestResult(null);
                  if (error) setError('');
                }}
                placeholder="例如：deepseek-chat"
                spellCheck={false}
                autoComplete="off"
              />
            </label>
          </div>

          <div className="form-field">
            <span className="form-label">API Key <span className="optional">仅保存在本机</span></span>
            <div className="input-with-action">
              <input
                className="text-input"
                type={showApiKey ? 'text' : 'password'}
                value={apiKey}
                onChange={(event) => setApiKey(event.target.value)}
                placeholder={secretFlags.apiKeySet ? '已安全保存，留空则保持不变' : '粘贴你的 API 密钥'}
                autoComplete="new-password"
                spellCheck={false}
              />
              <button
                type="button"
                className="input-action"
                onClick={() => setShowApiKey((value) => !value)}
                aria-label={showApiKey ? '隐藏 API 密钥' : '显示 API 密钥'}
                title={showApiKey ? '隐藏' : '显示'}
              >
                {showApiKey ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
            <span className="form-hint">
              密钥经 Windows 系统加密后保存在本机；界面不会再次显示已保存的密钥。
              {secretFlags.apiKeySet && !secretFlags.secretsPersisted ? ' 当前系统加密存储不可用，密钥只在本次运行期间有效。' : ''}
            </span>
          </div>

          <div className="key-status-row">
            <div className={`key-status ${secretFlags.apiKeySet ? 'ok' : ''}`}>
              <span className="key-status-dot" />
              <span>{secretFlags.apiKeySet ? 'API 密钥已保存在本机' : '尚未保存 API 密钥'}</span>
            </div>
            {secretFlags.apiKeySet ? (
              <button type="button" className="text-link danger-link" onClick={() => clearSecret('apiKey', 'API 密钥')} disabled={saving}>
                <Trash2 size={13} /> 清除密钥
              </button>
            ) : null}
          </div>

          <div className="api-test-row">
            <button type="button" className="btn btn-secondary" onClick={handleTest} disabled={!canTest} title={canTest ? '使用当前填写的地址、模型与密钥测试连接' : '请先填写 API 密钥'}>
              {testing ? <LoaderCircle size={16} className="spin" /> : <Wifi size={16} />}
              {testing ? '正在测试…' : '测试连接'}
            </button>
            <span className="api-test-note">测试使用当前填写的地址、模型与密钥；记得点击“保存设置”后才会用于阅稿。</span>
          </div>
          {testResult ? (
            <div className={`test-result ${testResult.ok ? 'ok' : 'fail'}`}>
              {testResult.ok ? <CircleCheck size={17} /> : <CircleAlert size={17} />}
              <span>{testResult.message}</span>
            </div>
          ) : null}
        </section>

        <div className="settings-right-column">
          <section className="panel-card settings-card">
            <div className="settings-card-head">
              <span className="settings-icon"><SearchCheck size={20} /></span>
              <div>
                <span className="eyebrow">RESEARCH SOURCE</span>
                <h3>资料求证</h3>
                <p>先检索，再让 AI 只依据检索到的资料作答并标注来源。</p>
              </div>
            </div>
            <div className="choice-row" role="radiogroup" aria-label="检索服务">
              <button
                type="button"
                role="radio"
                aria-checked={draft.search.provider === 'bing'}
                className={`choice-card${draft.search.provider === 'bing' ? ' active' : ''}`}
                onClick={() => patchSection('search', 'provider', 'bing')}
              >
                <span className="choice-icon"><Sparkles size={18} /></span>
                <span><strong>必应网页检索</strong><small>免密钥，返回标题、摘要与链接</small></span>
                <span className="mode-radio" />
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={draft.search.provider === 'tavily'}
                className={`choice-card${draft.search.provider === 'tavily' ? ' active' : ''}`}
                onClick={() => patchSection('search', 'provider', 'tavily')}
              >
                <span className="choice-icon"><SearchCheck size={18} /></span>
                <span><strong>Tavily</strong><small>需要 API 密钥，资料正文更完整</small></span>
                <span className="mode-radio" />
              </button>
            </div>
            {draft.search.provider === 'tavily' || secretFlags.tavilyKeySet ? (
              <div className="form-field tavily-key-field">
                <span className="form-label">Tavily API Key <span className="optional">可选</span></span>
                <div className="input-with-action">
                  <input
                    className="text-input"
                    type={showTavilyKey ? 'text' : 'password'}
                    value={tavilyKey}
                    onChange={(event) => setTavilyKey(event.target.value)}
                    placeholder={secretFlags.tavilyKeySet ? '已安全保存，留空则保持不变' : 'tvly-...'}
                    autoComplete="new-password"
                    spellCheck={false}
                  />
                  <button type="button" className="input-action" onClick={() => setShowTavilyKey((value) => !value)} aria-label={showTavilyKey ? '隐藏 Tavily 密钥' : '显示 Tavily 密钥'}>
                    {showTavilyKey ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
                {secretFlags.tavilyKeySet ? (
                  <div className="key-status-row compact">
                    <div className="key-status ok"><span className="key-status-dot" /><span>已保存 Tavily 密钥</span></div>
                    <button type="button" className="text-link danger-link" onClick={() => clearSecret('tavilyKey', 'Tavily 密钥')} disabled={saving}>
                      <Trash2 size={13} /> 清除
                    </button>
                  </div>
                ) : null}
              </div>
            ) : null}
            <p className="settings-note"><Info size={14} /> 必应检索不需要密钥；选择 Tavily 时必须配置密钥，否则求证会提示尚未配置。</p>
          </section>

          <section className="panel-card settings-card">
            <div className="settings-card-head">
              <span className="settings-icon"><Type size={20} /></span>
              <div>
                <span className="eyebrow">WRITING COMFORT</span>
                <h3>编辑器</h3>
                <p>调整正文的字体、字号与行距，保存后立即应用到写作台。</p>
              </div>
            </div>
            <div className="editor-settings-row">
              <label className="form-field font-field">
                <span className="form-label">正文字体</span>
                <div className="select-wrap">
                  <select className="select-input" value={draft.editor.font} onChange={(event) => patchSection('editor', 'font', event.target.value)}>
                    <option value="serif">{FONT_LABELS.serif}（推荐）</option>
                    <option value="kai">{FONT_LABELS.kai}</option>
                    <option value="sans">{FONT_LABELS.sans}</option>
                  </select>
                </div>
              </label>
              <div className="slider-field">
                <div className="slider-head"><span className="form-label">字号</span><output>{draft.editor.fontSize}px</output></div>
                <input type="range" min="15" max="24" step="1" value={draft.editor.fontSize} onChange={(event) => patchSection('editor', 'fontSize', Number(event.target.value))} aria-label="正文字号" />
              </div>
              <div className="slider-field">
                <div className="slider-head"><span className="form-label">行距</span><output>{Number(draft.editor.lineHeight).toFixed(1)}</output></div>
                <input type="range" min="1.6" max="2.4" step="0.1" value={draft.editor.lineHeight} onChange={(event) => patchSection('editor', 'lineHeight', Number(event.target.value))} aria-label="正文行距" />
              </div>
            </div>
            <div className="typewriter-settings-row">
              <div className="setting-toggle-row">
                <div>
                  <strong>打字机音效</strong>
                  <span>在写作台正文输入时播放现场合成的老式打字机敲击声，也可在写作台随时开关。</span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={draft.editor.typewriterSound !== false}
                  aria-label="打字机音效"
                  className={`switch large${draft.editor.typewriterSound !== false ? ' on' : ''}`}
                  onClick={() => patchSection('editor', 'typewriterSound', draft.editor.typewriterSound === false)}
                >
                  <span />
                </button>
              </div>
              <div className="typewriter-volume-box">
                <div className="slider-head">
                  <span className="form-label">音效音量</span>
                  <output>{Math.round((draft.editor.typewriterVolume ?? 0.55) * 100)}%</output>
                </div>
                <div className="typewriter-volume-row">
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.05"
                    value={draft.editor.typewriterVolume ?? 0.55}
                    disabled={draft.editor.typewriterSound === false}
                    onChange={(event) => patchSection('editor', 'typewriterVolume', Number(event.target.value))}
                    aria-label="打字机音效音量"
                  />
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={draft.editor.typewriterSound === false}
                    onClick={() => playTypewriterClick('key', draft.editor.typewriterVolume ?? 0.55)}
                  >
                    <Volume2 size={14} /> 试听
                  </button>
                </div>
              </div>
            </div>
            <div className="editor-preview">
              <span className="eyebrow">PREVIEW</span>
              <p style={{ fontFamily: previewFont, fontSize: `${draft.editor.fontSize}px`, lineHeight: draft.editor.lineHeight }}>
                夜色落在纸上，故事便有了形状。
              </p>
            </div>
          </section>
        </div>

        <section className="panel-card settings-card reminder-settings">
          <div className="settings-card-head">
            <span className="settings-icon"><Clock3 size={20} /></span>
            <div>
              <span className="eyebrow">EYES &amp; REST</span>
              <h3>护眼与休息提醒</h3>
              <p>默认每 30 分钟提醒一次：起身喝口茶，望向远处 20 秒。</p>
            </div>
          </div>
          <div className="reminder-setting-grid">
            <div className="setting-toggle-row">
              <div>
                <strong>开启定时休息提醒</strong>
                <span>到点后弹出护眼卡片与系统通知；可稍后再提醒 5 分钟。</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={draft.reminder.enabled}
                aria-label="开启定时休息提醒"
                className={`switch large${draft.reminder.enabled ? ' on' : ''}`}
                onClick={() => patchSection('reminder', 'enabled', !draft.reminder.enabled)}
              >
                <span />
              </button>
            </div>
            <div className="reminder-interval-row">
              <label className="form-field">
                <span className="form-label">提醒间隔</span>
                <div className="select-wrap">
                  <select
                    className="select-input"
                    value={draft.reminder.intervalMinutes}
                    onChange={(event) => patchSection('reminder', 'intervalMinutes', Number(event.target.value))}
                    disabled={!draft.reminder.enabled}
                  >
                    {INTERVAL_OPTIONS.map((minutes) => <option key={minutes} value={minutes}>每 {minutes} 分钟</option>)}
                  </select>
                </div>
              </label>
              <button type="button" className="btn btn-secondary" onClick={testBreak}><Coffee size={16} /> 预览休息提醒</button>
            </div>
          </div>
          <p className="settings-note"><Bell size={14} /> 顶部时间按钮里还可以新建每天定时响起的闹钟；闹钟与休息提醒彼此独立。</p>
        </section>

        <section className="panel-card settings-card portrait-settings">
          <div className="settings-card-head">
            <span className="settings-icon"><Paintbrush size={20} /></span>
            <div>
              <span className="eyebrow">CHARACTER PORTRAITS</span>
              <h3>角色人设图</h3>
              <p>在「设定档案 → 角色档案」里勾选角色，用 AI 为该角色画出人设图并保存到当前书籍。</p>
            </div>
          </div>
          <div className="choice-row portrait-provider-row" role="radiogroup" aria-label="绘画接口">
            <button
              type="button"
              role="radio"
              aria-checked={draft.image.provider === 'agnes'}
              className={`choice-card${draft.image.provider === 'agnes' ? ' active' : ''}`}
              onClick={() => patchSection('image', 'provider', 'agnes')}
            >
              <span className="choice-icon"><Palette size={18} /></span>
              <span><strong>Agnes AI 免费绘画</strong><small>默认免费来源 · 免费注册获取 API Key · 支持批量</small></span>
              <span className="mode-radio" />
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={draft.image.provider === 'openai'}
              className={`choice-card${draft.image.provider === 'openai' ? ' active' : ''}`}
              onClick={() => patchSection('image', 'provider', 'openai')}
            >
              <span className="choice-icon"><Paintbrush size={18} /></span>
              <span><strong>专业图像 API（可选）</strong><small>OpenAI 兼容图像接口 · 自备 API Key、模型与 Base URL</small></span>
              <span className="mode-radio" />
            </button>
          </div>

          {draft.image.provider === 'agnes' ? (
            <>
              <p className="settings-note portrait-provider-note">
                <Info size={14} /> 未选择专业图像 API 时，默认使用 Agnes AI 免费绘画。Agnes 官方要求注册账号并创建免费 API Key（不是免密钥接口）；免费额度与可用模型以 Agnes 官方页面为准。每一步绘制都会把所选角色档案、画风和补充要求发送给 Agnes AI。
              </p>
              <div className="two-field-row portrait-settings-row">
                <label className="form-field">
                  <span className="form-label">Agnes 绘画模型</span>
                  <div className="select-wrap">
                    <select
                      className="select-input"
                      value={draft.image.agnesModel}
                      onChange={(event) => patchSection('image', 'agnesModel', event.target.value)}
                      aria-label="Agnes 绘画模型"
                    >
                      {AGNES_IMAGE_MODELS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
                    </select>
                  </div>
                </label>
                <label className="form-field">
                  <span className="form-label">输出清晰度</span>
                  <div className="select-wrap">
                    <select
                      className="select-input"
                      value={draft.image.agnesSize}
                      onChange={(event) => patchSection('image', 'agnesSize', event.target.value)}
                      aria-label="Agnes 输出档位"
                    >
                      {AGNES_IMAGE_SIZES.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
                    </select>
                  </div>
                </label>
              </div>
              <div className="two-field-row portrait-settings-row">
                <label className="form-field">
                  <span className="form-label">画面比例</span>
                  <div className="select-wrap">
                    <select
                      className="select-input"
                      value={draft.image.agnesRatio}
                      onChange={(event) => patchSection('image', 'agnesRatio', event.target.value)}
                      aria-label="Agnes 画面比例"
                    >
                      {AGNES_IMAGE_RATIOS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
                    </select>
                  </div>
                </label>
                <div className="form-field">
                  <span className="form-label">Agnes 免费 API Key <span className="optional">仅保存在本机</span></span>
                  <div className="input-with-action">
                    <input
                      className="text-input"
                      type={showAgnesKey ? 'text' : 'password'}
                      value={agnesKey}
                      onChange={(event) => setAgnesKey(event.target.value)}
                      placeholder={secretFlags.agnesKeySet ? '已安全保存，留空则保持不变' : '粘贴 Agnes 免费 API Key'}
                      aria-label="Agnes API 密钥"
                      autoComplete="new-password"
                      spellCheck={false}
                    />
                    <button
                      type="button"
                      className="input-action"
                      onClick={() => setShowAgnesKey((value) => !value)}
                      aria-label={showAgnesKey ? '隐藏 Agnes 密钥' : '显示 Agnes 密钥'}
                    >
                      {showAgnesKey ? <EyeOff size={17} /> : <Eye size={17} />}
                    </button>
                  </div>
                </div>
              </div>
              <div className="key-status-row">
                <div className={`key-status ${secretFlags.agnesKeySet ? 'ok' : ''}`}>
                  <span className="key-status-dot" />
                  <span>{secretFlags.agnesKeySet ? 'Agnes 免费 API Key 已保存在本机' : '尚未保存 Agnes API Key；没有它无法使用默认免费绘画'}</span>
                </div>
                {secretFlags.agnesKeySet ? (
                  <button type="button" className="text-link danger-link" onClick={() => clearSecret('agnesKey', 'Agnes API 密钥')} disabled={saving}>
                    <Trash2 size={13} /> 清除 Agnes 密钥
                  </button>
                ) : null}
              </div>
              <p className="settings-note">
                <Info size={14} /> <button type="button" className="text-link" onClick={openAgnesKeyPage}>打开 Agnes AI 控制台</button> 注册或登录后，在 API Key 管理页创建密钥并粘贴到上方。接口固定为 <code>https://api.agnes-ai.cn/v1/images/generations</code>；密钥只由本机主进程使用。需要先点“保存设置”。
              </p>
            </>
          ) : (
            <>
              <div className="two-field-row portrait-settings-row">
                <label className="form-field">
                  <span className="form-label">Base URL <span className="optional">需支持 Images API</span></span>
                  <input
                    className="text-input"
                    type="text"
                    value={draft.image.baseUrl}
                    onChange={(event) => patchSection('image', 'baseUrl', event.target.value)}
                    placeholder="https://api.openai.com/v1"
                    aria-label="绘画 Base URL"
                    spellCheck={false}
                    autoComplete="off"
                  />
                </label>
                <label className="form-field">
                  <span className="form-label">绘画模型</span>
                  <input
                    className="text-input"
                    type="text"
                    value={draft.image.model}
                    onChange={(event) => patchSection('image', 'model', event.target.value)}
                    placeholder="例如：gpt-image-1"
                    aria-label="绘画模型"
                    spellCheck={false}
                    autoComplete="off"
                  />
                </label>
              </div>
              <div className="two-field-row portrait-settings-row">
                <label className="form-field">
                  <span className="form-label">人设图尺寸</span>
                  <div className="select-wrap">
                    <select
                      className="select-input"
                      value={draft.image.size}
                      onChange={(event) => patchSection('image', 'size', event.target.value)}
                      aria-label="人设图尺寸"
                    >
                      <option value="1024x1536">竖幅 1024×1536（gpt-image-1）</option>
                      <option value="1024x1792">竖幅加长 1024×1792（DALL·E 3）</option>
                      <option value="768x1152">竖幅 768×1152（视模型支持）</option>
                      <option value="1024x1024">方形 1024×1024</option>
                    </select>
                  </div>
                </label>
                <div className="form-field">
                  <span className="form-label">绘画 API Key <span className="optional">仅保存在本机</span></span>
                  <div className="input-with-action">
                    <input
                      className="text-input"
                      type={showImageKey ? 'text' : 'password'}
                      value={imageKey}
                      onChange={(event) => setImageKey(event.target.value)}
                      placeholder={secretFlags.imageKeySet ? '已安全保存，留空则保持不变' : 'sk-...'}
                      aria-label="绘画 API 密钥"
                      autoComplete="new-password"
                      spellCheck={false}
                    />
                    <button
                      type="button"
                      className="input-action"
                      onClick={() => setShowImageKey((value) => !value)}
                      aria-label={showImageKey ? '隐藏绘画密钥' : '显示绘画密钥'}
                    >
                      {showImageKey ? <EyeOff size={17} /> : <Eye size={17} />}
                    </button>
                  </div>
                </div>
              </div>
              <div className="key-status-row">
                <div className={`key-status ${secretFlags.imageKeySet ? 'ok' : ''}`}>
                  <span className="key-status-dot" />
                  <span>{secretFlags.imageKeySet ? '绘画 API 密钥已保存在本机' : '尚未保存绘画 API 密钥；配置后才能使用 OpenAI 兼容接口'}</span>
                </div>
                {secretFlags.imageKeySet ? (
                  <button type="button" className="text-link danger-link" onClick={() => clearSecret('imageKey', '绘画 API 密钥')} disabled={saving}>
                    <Trash2 size={13} /> 清除绘画密钥
                  </button>
                ) : null}
              </div>
              <p className="settings-note"><Info size={14} /> 会向 <code>{draft.image.baseUrl || 'https://api.openai.com/v1'}/images/generations</code> 发送角色档案、绘画提示词与模型名称；密钥只由本机主进程使用。需要先点“保存设置”。</p>
            </>
          )}
          <div className="portrait-prefix-settings">
            <div className="portrait-prefix-head">
              <strong>画风前置提示词</strong>
              <span>这些文字会自动放在每次人设图提示词的最前面，随所选画风生效。可改为自己的风格要求，留空则不添加。</span>
            </div>
            <div className="portrait-prefix-grid">
              {PORTRAIT_STYLES.map((item) => (
                <label key={item.id} className="form-field">
                  <span className="form-label">{item.label} <span className="optional">前置提示词</span></span>
                  <textarea
                    className="text-input textarea-input portrait-prefix-input"
                    rows={2}
                    value={draft.image.prefixPrompts?.[item.id] ?? item.defaultPrefix}
                    onChange={(event) => patchPortraitPrefix(item.id, event.target.value)}
                    maxLength={300}
                    placeholder={item.defaultPrefix}
                    aria-label={`${item.label}前置提示词`}
                  />
                </label>
              ))}
            </div>
          </div>
        </section>

        <section className="panel-card settings-card storage-card">
          <div className="settings-card-head">
            <span className="settings-icon"><HardDrive size={20} /></span>
            <div>
              <span className="eyebrow">LOCAL ARCHIVE</span>
              <h3>书库与本地数据</h3>
              <p>你的书稿始终以普通文件保存在本机，不依赖云端账户。</p>
            </div>
          </div>
          <div className="storage-layout">
            <div className="storage-path-box storage-location-editor">
              <label className="eyebrow" htmlFor="library-location-input">LIBRARY FOLDER</label>
              <div className="location-input-row">
                <input
                  id="library-location-input"
                  className="text-input"
                  type="text"
                  value={libraryPath}
                  onChange={(event) => { setLibraryPath(event.target.value); if (libraryError) setLibraryError(''); }}
                  placeholder="例如：D:\次日阿茜塔书库"
                  aria-label="书库文件夹位置"
                  spellCheck={false}
                  autoComplete="off"
                  disabled={Boolean(locationDialog?.busy)}
                />
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={handleChooseLibraryFolder}
                  disabled={choosingFolder || Boolean(locationDialog?.busy)}
                >
                  {choosingFolder ? <LoaderCircle size={15} className="spin" /> : <FolderOpen size={15} />}
                  {choosingFolder ? '正在打开…' : '浏览…'}
                </button>
              </div>
              {libraryError ? <div className="form-error" role="alert">{libraryError}</div> : null}
              <div className="location-actions-row">
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={prepareLibraryLocationChange}
                  disabled={Boolean(locationDialog?.busy)}
                >
                  <Check size={15} /> 应用新位置
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => { setLibraryPath(appInfo?.defaultLibraryDir || ''); setLibraryError(''); }}
                  disabled={Boolean(locationDialog?.busy)}
                >
                  使用默认位置
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => onOpenLibraryFolder()}
                  disabled={Boolean(locationDialog?.busy)}
                >
                  <FolderOpen size={15} /> 打开当前书库
                </button>
              </div>
              <span className="form-hint">
                可直接填写路径，或点“浏览…”选择文件夹。点“应用新位置”后，可选择复制现有书稿并保留旧位置备份，或直接切换到已有书库。
              </span>
            </div>
            <div className="storage-tree">
              <div className="storage-tree-title"><BookOpen size={16} /> 文件是这样收纳的</div>
              <pre>{`书库/
└─ 书名/
   ├─ book.json
   ├─ .mojian/workspace.json   （档案、收藏与审稿报告）
   ├─ .mojian/portraits/       （角色人设图，按需生成）
   ├─ 卷01_第一卷 卷名/
   │  ├─ 第001章_章节名.md
   │  └─ 第002章_章节名.md
   └─ 卷02_第二卷 卷名/`}</pre>
            </div>
          </div>
          <div className="storage-notes">
            <span><ShieldCheck size={15} /> 章节自动保存为 Markdown 文件，可直接用其他编辑器打开。</span>
            <span><ShieldCheck size={15} /> 删除书籍、分卷或章节时会先移入系统回收站，便于恢复。</span>
            <span><ShieldCheck size={15} /> 更改书库位置不会删除旧文件；复制迁移时旧位置保留为备份。</span>
            <span><ShieldCheck size={15} /> 文本、检索与绘画密钥只保存在本机加密存储中，不会写入书稿文件。</span>
          </div>
          <div className="settings-version">
            <span>次日阿茜塔 v{appInfo?.version || '1.6.2'}</span>
            <span>Ctrl + S 立即保存当前章节</span>
            <span>{appInfo?.isPackaged ? '桌面安装版' : '开发预览版'}</span>
          </div>
        </section>
      </div>
      <footer className="settings-credits" aria-label="制作信息与免责声明">
        <div className="settings-credits-head">
          <span className="eyebrow">ABOUT THIS APP</span>
          <h3>制作与免责声明</h3>
        </div>
        <div className="settings-credits-grid">
          <div>
            <span>制作人</span>
            <strong>{CREDITS.author}</strong>
          </div>
          <div>
            <span>制作工具</span>
            <strong>{CREDITS.tools}</strong>
          </div>
          <div>
            <span>联系作者</span>
            <strong>{CREDITS.email}</strong>
          </div>
        </div>
        <p className="settings-credits-disclaimer">{FREE_DISCLAIMER}</p>
      </footer>
      {locationDialog ? (
        <LibraryLocationDialog
          config={locationDialog}
          onClose={() => { if (!locationDialog.busy) setLocationDialog(null); }}
          onModeChange={(mode) => setLocationDialog((previous) => (previous ? { ...previous, mode, error: '' } : previous))}
          onConfirm={confirmLibraryLocationChange}
        />
      ) : null}
    </div>
  );
}

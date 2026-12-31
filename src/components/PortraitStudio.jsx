import { useMemo, useState } from 'react';
import {
  Check,
  CircleAlert,
  Image as ImageIcon,
  LoaderCircle,
  Paintbrush,
  Settings2,
  Sparkles,
  UsersRound,
  X,
} from 'lucide-react';
import { CharacterPortrait } from './PortraitImage.jsx';
import { friendlyError } from '../lib/api.js';
import {
  DEFAULT_PORTRAIT_STYLE,
  PORTRAIT_STYLES,
  buildPortraitPrompt,
} from '../lib/portrait.js';
import { excerpt } from '../lib/text.js';

function characterKey(character, index) {
  return `${character?.id || character?.name || 'character'}-${index}`;
}

function characterSubtitle(character) {
  const identity = [
    cleanField(character?.gender),
    cleanField(character?.age),
    cleanField(character?.occupation),
  ].filter(Boolean).join(' · ');
  const appearance = String(character?.appearance || '').trim();
  const appearanceText = appearance && appearance !== '未提及' ? excerpt(appearance, 64) : '';
  if (identity || appearanceText) return [identity, appearanceText].filter(Boolean).join('；');
  return '尚未填写外表描述，会更多依据姓名、职业与经历来绘画。';
}

function cleanField(value) {
  const text = String(value ?? '').trim();
  return text && text !== '未提及' ? text : '';
}

export function PortraitStudio({
  bookId,
  characters,
  settings,
  agnesKeySet,
  imageKeySet,
  initialSelection = [],
  onClose,
  onApplyPortrait,
  onGoSettings,
  onToast,
}) {
  const [selected, setSelected] = useState(() => [...new Set(initialSelection)].filter((index) => characters[index]));
  const [style, setStyle] = useState(DEFAULT_PORTRAIT_STYLE);
  const [prefix, setPrefix] = useState(() => (
    settings?.image?.prefixPrompts?.[DEFAULT_PORTRAIT_STYLE] ?? PORTRAIT_STYLES[0].defaultPrefix
  ));
  const [extra, setExtra] = useState('');
  const [running, setRunning] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [error, setError] = useState('');
  const imageConfig = settings?.image || {};
  const provider = imageConfig.provider === 'openai' ? 'openai' : 'agnes';
  const isAgnes = provider === 'agnes';
  const needsKey = isAgnes ? !agnesKeySet : !imageKeySet;
  const selectedCount = selected.length;
  const chosenStyle = PORTRAIT_STYLES.find((item) => item.id === style) || PORTRAIT_STYLES[0];
  const allSelectedHavePortrait = selected.length > 0 && selected.every((index) => characters[index]?.portrait?.fileName);
  const previewCharacter = characters.find((_, index) => selected.includes(index)) || characters[0];
  const examplePrompt = useMemo(() => {
    return previewCharacter ? buildPortraitPrompt(previewCharacter, { style, extra, prefix }) : '';
  }, [extra, prefix, previewCharacter, style]);

  function handleStyleChange(nextStyleId) {
    setStyle(nextStyleId);
    const nextStyle = PORTRAIT_STYLES.find((item) => item.id === nextStyleId) || PORTRAIT_STYLES[0];
    setPrefix(settings?.image?.prefixPrompts?.[nextStyleId] ?? nextStyle.defaultPrefix);
  }

  function toggleCharacter(index) {
    if (running) return;
    setError('');
    if (selected.includes(index)) {
      setSelected(selected.filter((item) => item !== index));
      return;
    }
    setSelected([...selected, index].sort((a, b) => a - b));
  }

  async function renderSelected() {
    if (running) return;
    if (needsKey) {
      setError(
        isAgnes
          ? '当前使用 Agnes AI 免费绘画，还没有保存 Agnes 免费 API Key。请先前往设置填写并保存。'
          : '当前使用专业图像 API，还没有保存绘画 API 密钥。请先前往设置填写并保存。',
      );
      return;
    }
    if (selected.length === 0) {
      setError('请至少勾选一位要绘制人设图的角色。');
      return;
    }
    setRunning(true);
    setError('');
    let completed = 0;
    let failedName = '';
    try {
      for (const index of selected) {
        const character = characters[index];
        if (!character) continue;
        setActiveIndex(index);
        const characterId = character.id || crypto.randomUUID();
        try {
          const prompt = buildPortraitPrompt(character, { style, extra, prefix });
          const response = await window.mojian.portrait.generate({
            bookId,
            characterId,
            prompt,
            size: imageConfig.size || '1024x1536',
          });
          onApplyPortrait(index, characterId, {
            fileName: response.fileName,
            mime: response.mime,
            width: response.width,
            height: response.height,
            prompt: response.prompt,
            provider: response.provider,
            model: response.model,
            createdAt: response.createdAt,
          });
          completed += 1;
        } catch (renderError) {
          failedName = character.name || '未命名角色';
          const message = friendlyError(renderError);
          setError(`「${failedName}」绘制失败：${message}`);
          break;
        }
      }
      if (completed > 0 && !failedName) {
        onToast(
          completed === 1
            ? `已为「${characters[selected[0]]?.name || '角色'}」生成人设图并保存到档案。`
            : `已生成 ${completed} 张人设图并保存到档案。`,
          'success',
        );
      }
    } finally {
      setActiveIndex(-1);
      setRunning(false);
    }
  }

  const noCharacters = characters.length === 0;
  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !running) onClose(); }}>
      <section className="modal-card portrait-studio-dialog" role="dialog" aria-modal="true" aria-labelledby="portrait-studio-title">
        <button className="modal-close" type="button" onClick={onClose} disabled={running} aria-label="关闭人设图绘制"><X size={18} /></button>
        <div className="modal-eyebrow"><Paintbrush size={15} /><span>CHARACTER ART STUDIO</span></div>
        <h2 id="portrait-studio-title">给角色画一张人设图</h2>
        <p className="modal-desc">
          勾选需要绘画的角色。应用会把年龄、性别、职业、外貌、种族、角色名与经历线索逐项写入提示词。未选择专业图像 API 时自动使用 Agnes AI 免费绘画；也可以在设置中接入更专业的 OpenAI 兼容图像 API。生成后保存在当前书籍里，不会改动正文。
        </p>
        <div className="portrait-card-rule">
          <strong>人物卡优先</strong>
          <span>所选角色的年龄、性别、职业与外貌紧接在画风前置词之后，作为硬性设定。Agnes AI 免费绘画和专业图像 API 都会收到这份完整提示词；画风只决定表现方式，不能替换人物卡内容。</span>
        </div>

        <div className={`portrait-engine-bar${needsKey ? ' needs-key' : ''}`}>
          <div className="portrait-engine-copy">
            {needsKey ? <CircleAlert size={17} /> : isAgnes ? <Sparkles size={17} /> : <Paintbrush size={17} />}
            <div>
              <strong>
                {needsKey
                  ? (isAgnes ? 'Agnes 免费绘画尚未就绪' : '专业图像 API 尚未就绪')
                  : (isAgnes
                    ? `Agnes AI 免费绘画 · ${imageConfig.agnesModel || 'agnes-image-2.5-flash'}`
                    : `专业图像 API · ${imageConfig.model || 'gpt-image-1'}`)}
              </strong>
              <span>
                {needsKey
                  ? (isAgnes
                    ? '还没有保存 Agnes 免费 API Key。请先在设置中填写；Agnes 官方需要注册后取得的免费密钥。'
                    : '还没有保存专业绘画 API 密钥。')
                  : isAgnes
                    ? `默认免费来源 · ${imageConfig.agnesSize || '2K'} ${imageConfig.agnesRatio || '3:4'} · 支持批量按角色逐张生成。`
                    : `批量绘制将以 ${imageConfig.size || '1024x1536'} 逐位生成。`}
              </span>
            </div>
          </div>
          {needsKey ? (
            <button type="button" className="btn btn-secondary btn-sm" onClick={onGoSettings}><Settings2 size={14} /> 去设置</button>
          ) : null}
        </div>

        {noCharacters ? (
          <div className="portrait-studio-empty">
            <UsersRound size={30} strokeWidth={1.35} />
            <strong>还没有可选择的角色</strong>
            <span>先在角色档案中生成或手动添加角色，再回来绘制人设图。</span>
          </div>
        ) : (
          <>
            <div className="portrait-picker-head">
              <span><UsersRound size={15} /> 选择角色 <small>已选 {selectedCount} / {characters.length}</small></span>
              <div>
                {characters.length > 1 ? (
                  <button type="button" className="text-link" onClick={() => { setSelected(characters.map((_, index) => index)); setError(''); }} disabled={running}>
                    全选
                  </button>
                ) : null}
                {selected.length > 0 ? (
                  <button type="button" className="text-link" onClick={() => { setSelected([]); setError(''); }} disabled={running}>
                    清空选择
                  </button>
                ) : null}
              </div>
            </div>
            <div className="portrait-picker">
              {characters.map((character, index) => {
                const isSelected = selected.includes(index);
                const isActive = activeIndex === index;
                const existing = Boolean(character.portrait?.fileName);
                return (
                  <label
                    key={characterKey(character, index)}
                    className={`portrait-pick-row${isSelected ? ' selected' : ''}${isActive ? ' running' : ''}`}
                  >
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => toggleCharacter(index)}
                      disabled={running}
                      aria-label={`选择 ${character.name || '未命名角色'} 绘制人设图`}
                    />
                    <span className={`portrait-pick-thumb${existing ? ' has-image' : ''}`}>
                      {existing ? (
                        <CharacterPortrait
                          bookId={bookId}
                          portrait={character.portrait}
                          alt={`${character.name || '角色'}的人设图`}
                        />
                      ) : (
                        <span>{Array.from(character.name || '角')[0]}</span>
                      )}
                    </span>
                    <span className="portrait-pick-copy">
                      <strong>{character.name || '未命名角色'}</strong>
                      <small>{characterSubtitle(character)}</small>
                      <em>{existing ? '已有人设图 · 勾选可重绘' : '尚未绘制'}</em>
                    </span>
                    <span className="portrait-pick-state" aria-hidden="true">
                      {isActive ? <LoaderCircle size={17} className="spin" /> : isSelected ? <Check size={15} /> : null}
                    </span>
                  </label>
                );
              })}
            </div>

            <div className="portrait-style-grid">
              <label className="form-field">
                <span className="form-label">画风</span>
                <div className="select-wrap">
                  <select className="select-input" value={style} onChange={(event) => handleStyleChange(event.target.value)} disabled={running} aria-label="人设图画风">
                    {PORTRAIT_STYLES.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
                  </select>
                </div>
                <span className="form-hint portrait-style-hint">{chosenStyle.hint}</span>
              </label>
              <label className="form-field">
                <span className="form-label">补充要求 <span className="optional">可选</span></span>
                <input
                  className="text-input"
                  type="text"
                  value={extra}
                  onChange={(event) => setExtra(event.target.value)}
                  placeholder="例如：三分之二侧身站姿，素色深蓝背景，表情沉静"
                  maxLength={500}
                  disabled={running}
                  aria-label="人设图补充要求"
                />
              </label>
            </div>
            <label className="form-field portrait-dialog-prefix">
              <span className="form-label">前置提示词 <span className="optional">会放在提示词最前面</span></span>
              <textarea
                className="text-input textarea-input"
                rows={2}
                value={prefix}
                onChange={(event) => setPrefix(event.target.value)}
                placeholder={chosenStyle.defaultPrefix}
                maxLength={300}
                disabled={running}
                aria-label="人设图前置提示词"
              />
              <span className="form-hint">默认取自「设置 → 角色人设图 → 画风前置提示词」；这里的修改只影响本次绘制。</span>
            </label>
            <details className="portrait-prompt-preview">
              <summary>查看将发送给绘画接口的提示词预览</summary>
              <pre>{examplePrompt}</pre>
            </details>
          </>
        )}

        {running ? (
          <div className="portrait-progress" role="status">
            <LoaderCircle size={16} className="spin" />
            <span>正在绘制第 {Math.max(1, activeIndex + 1)} 位角色… 生成期间请不要关闭窗口。</span>
          </div>
        ) : null}
        {error ? <div className="inline-alert error portrait-studio-error" role="alert"><CircleAlert size={16} /><span>{error}</span></div> : null}
        <div className="modal-actions portrait-studio-actions">
          <span className="portrait-style-caption"><ImageIcon size={14} /> {chosenStyle.label} · 成图会压缩为竖幅 JPEG 保存</span>
          <div>
            <button type="button" className="btn btn-ghost" onClick={onClose} disabled={running}>取消</button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={renderSelected}
              disabled={running || selectedCount === 0 || needsKey || noCharacters}
            >
              {running ? <LoaderCircle size={16} className="spin" /> : <Sparkles size={16} />}
              {running
                ? '正在绘制…'
                : allSelectedHavePortrait
                  ? `重新绘制（${selectedCount}）`
                  : `绘制所选${selectedCount > 0 ? `（${selectedCount}）` : ''}`}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

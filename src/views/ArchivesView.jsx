import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CircleAlert,
  CircleCheck,
  Clock3,
  Globe2,
  Info,
  LoaderCircle,
  Paintbrush,
  Lock,
  LockKeyhole,
  LockOpen,
  Pencil,
  Plus,
  Quote,
  RefreshCw,
  ScrollText,
  Skull,
  Sparkles,
  Trash2,
  UsersRound,
  WandSparkles,
  X,
} from 'lucide-react';
import { ConfirmDialog } from '../components/Dialogs.jsx';
import { CharacterPortrait } from '../components/PortraitImage.jsx';
import { PortraitStudio } from '../components/PortraitStudio.jsx';
import {
  ARCHIVE_ORDER,
  ARCHIVE_TYPES,
  CHARACTER_FIELDS,
  MONSTER_FIELDS,
  SPELL_FIELDS,
  WORLD_FIELDS,
  archiveRecordCount,
  emptyArchiveData,
  createEmptyRecord,
  mergeCharactersWithLocks,
  normalizeAIArchive,
  packChaptersForAI,
  parseAIJson,
  toList,
} from '../lib/archive.js';
import { contentWords, scopeChapters, writtenChapters } from '../lib/book.js';
import { friendlyError } from '../lib/api.js';
import { extractLocal } from '../lib/localExtract.js';
import { excerpt, formatDateTime, formatNumber, formatRelativeTime } from '../lib/text.js';
import { portraitProviderLabel } from '../lib/portrait.js';

const TAB_ICONS = {
  plot: ScrollText,
  characters: UsersRound,
  world: Globe2,
  monsters: Skull,
  spells: WandSparkles,
};

const COLLECTION_KEYS = {
  characters: 'characters',
  monsters: 'monsters',
  spells: 'spells',
};

const FIELD_SETS = {
  characters: CHARACTER_FIELDS,
  world: WORLD_FIELDS,
  monsters: MONSTER_FIELDS,
  spells: SPELL_FIELDS,
};

function modeLabel(mode) {
  if (mode === 'ai') return 'AI 精读';
  if (mode === 'manual') return '手动整理';
  return '本地快读';
}

function missing(value) {
  return !value || value === '未提及';
}

function FieldText({ value, className = '' }) {
  const text = value || '未提及';
  return <span className={`${missing(value) ? 'is-missing' : ''} ${className}`.trim()}>{text}</span>;
}

function WorkbenchEmpty({ icon: Icon, meta, canManual, onExtract, onManual, hasContent, running }) {
  return (
    <div className="archive-empty">
      <div className="archive-empty-icon"><Icon size={34} strokeWidth={1.35} /></div>
      <h2>{meta.emptyTitle}</h2>
      <p>{meta.emptyText}</p>
      <div className="archive-empty-actions">
        <button type="button" className="btn btn-primary" onClick={onExtract} disabled={!hasContent || Boolean(running)}>
          {running ? <LoaderCircle size={16} className="spin" /> : <Sparkles size={16} />}
          {running ? '正在整理…' : meta.action}
        </button>
        {canManual ? (
          <button type="button" className="btn btn-ghost" onClick={onManual}>
            <Plus size={16} /> 手动添加
          </button>
        ) : null}
      </div>
      {!hasContent ? <div className="archive-empty-hint"><Info size={14} /> 选定范围内还没有正文。先写一点，再回来归纳。</div> : null}
    </div>
  );
}

function PlotResult({ data }) {
  const overview = data?.overview || '还没有可展示的主线概括，可以重新归纳一次。';
  const beats = Array.isArray(data?.beats) ? data.beats : [];
  const threads = Array.isArray(data?.threads) ? data.threads.filter(Boolean) : [];
  return (
    <div className="plot-layout">
      <section className="paper-card plot-overview">
        <div className="card-kicker"><Quote size={16} /> 故事主线</div>
        <p className="plot-lead">{overview}</p>
      </section>
      <div className="plot-grid">
        <section className="paper-card">
          <div className="card-heading">
            <div><span className="eyebrow">CHAPTER BEATS</span><h3>章节脉络</h3></div>
            <span className="soft-count">{beats.length} 个节点</span>
          </div>
          {beats.length > 0 ? (
            <ol className="plot-timeline">
              {beats.map((beat, index) => (
                <li key={`${beat.chapter || 'beat'}-${index}`}>
                  <span className="timeline-dot">{String(index + 1).padStart(2, '0')}</span>
                  <div>
                    <strong>{beat.chapter || `第 ${index + 1} 段`}</strong>
                    <p>{beat.summary || '尚未概括。'}</p>
                  </div>
                </li>
              ))}
            </ol>
          ) : (
            <p className="muted-paragraph">正文还没有形成清楚的章节脉络。</p>
          )}
        </section>
        <section className="paper-card">
          <div className="card-heading">
            <div><span className="eyebrow">OPEN THREADS</span><h3>伏笔与未收的线</h3></div>
            <span className="soft-count">{threads.length} 条</span>
          </div>
          {threads.length > 0 ? (
            <ul className="thread-list">
              {threads.map((thread, index) => (
                <li key={`thread-${index}`}><span className="thread-mark" /><span>{thread}</span></li>
              ))}
            </ul>
          ) : (
            <p className="muted-paragraph">暂时没有发现明显未回收的线索，或正文尚未埋下伏笔。</p>
          )}
        </section>
      </div>
    </div>
  );
}

function CharactersResult({
  bookId,
  characters,
  onEdit,
  onDelete,
  onToggleLock,
  onOpenPortraitStudio,
  onPreviewPortrait,
}) {
  return (
    <div className="character-grid">
      {characters.map((character, index) => {
        const hasPortrait = Boolean(character.portrait?.fileName);
        return (
        <article key={`${character.id || character.name}-${index}`} className={`paper-card character-card${character.locked ? ' is-locked' : ''}${hasPortrait ? ' has-portrait' : ''}`}>
          {hasPortrait ? (
            <button
              type="button"
              className="character-portrait-frame"
              onClick={() => onPreviewPortrait(index, character)}
              aria-label={`查看${character.name || '角色'}的人设图`}
              title="点击查看人设图大图"
            >
              <CharacterPortrait
                bookId={bookId}
                portrait={character.portrait}
                alt={`${character.name || '角色'}的人设图`}
              />
              <span className="portrait-frame-caption">AI 人设图 <small>点击查看大图</small></span>
            </button>
          ) : (
            <div className={`character-avatar tone-${index % 4}`}>{Array.from(character.name || '角')[0]}</div>
          )}
          <div className="record-actions character-actions">
            <button
              type="button"
              className="icon-btn icon-btn-xs"
              title="绘制或重绘人设图"
              aria-label={`为${character.name || '角色'}绘制人设图`}
              onClick={() => onOpenPortraitStudio(index)}
            ><Paintbrush size={14} /></button>
            <button
              type="button"
              className={`lock-toggle${character.locked ? ' locked' : ''}`}
              aria-label={character.locked ? `解锁角色 ${character.name || '角色'}` : `锁定角色 ${character.name || '角色'}`}
              aria-pressed={Boolean(character.locked)}
              title={character.locked ? '已锁定：重新扫描时保留此角色，只更新职业与经历' : '锁定此角色：重新扫描时保留，只允许补充或修改职业与经历'}
              onClick={() => onToggleLock(index, character)}
            >
              {character.locked ? <Lock size={13} /> : <LockOpen size={13} />}
              <span>{character.locked ? '已锁定' : '锁定'}</span>
            </button>
            <button type="button" className="icon-btn icon-btn-xs" title="编辑角色档案" aria-label={`编辑${character.name || '角色'}的档案`} onClick={() => onEdit(index, character)}><Pencil size={14} /></button>
            <button type="button" className="icon-btn icon-btn-xs danger" title="删除角色档案" aria-label={`删除${character.name || '角色'}的档案`} onClick={() => onDelete(index, character.name || '角色')}><Trash2 size={14} /></button>
          </div>
          <h3 className="character-name">{character.name || '未命名角色'}</h3>
          <div className="character-meta">
            <span><FieldText value={character.gender} /></span>
            <span><FieldText value={character.age} /></span>
            <span><FieldText value={character.race} /></span>
          </div>
          <div className="character-job"><span>职业</span><strong><FieldText value={character.occupation} /></strong></div>
          <div className="record-field">
            <span className="record-label">外表</span>
            <p><FieldText value={character.appearance} /></p>
          </div>
          <div className="record-field record-experience">
            <span className="record-label">一句话主要经历</span>
            <p><FieldText value={character.experience} /></p>
          </div>
          {character.locked ? (
            <div className="locked-caption"><LockKeyhole size={12} /> 重扫时保留其余字段，仅更新职业与经历</div>
          ) : null}
        </article>
        );
      })}
    </div>
  );
}

function WorldResult({ data }) {
  const worldName = data?.worldName && data.worldName !== '未提及' ? data.worldName : '尚未命名的世界';
  const continents = Array.isArray(data?.continents) ? data.continents : [];
  const countries = Array.isArray(data?.countries) ? data.countries : [];
  const geography = Array.isArray(data?.geography) ? data.geography : [];
  const summary = data?.summary || '还没有简短的描述，可以重新生成或手动补充。';
  const columns = [
    { title: '大陆', eyebrow: 'CONTINENTS', items: continents, icon: Globe2 },
    { title: '国家与势力', eyebrow: 'REALMS', items: countries, icon: Quote },
    { title: '地理', eyebrow: 'GEOGRAPHY', items: geography, icon: Sparkles },
  ];
  return (
    <div className="world-layout">
      <section className="paper-card world-hero">
        <div className="world-hero-copy">
          <span className="eyebrow">THE WORLD CALLED</span>
          <h2>{worldName}</h2>
          <p>{summary}</p>
        </div>
        <div className="world-compass" aria-hidden="true"><Globe2 size={66} strokeWidth={1.05} /><span>世界</span></div>
      </section>
      <div className="world-columns">
        {columns.map(({ title, eyebrow, items, icon: Icon }) => (
          <section key={title} className="paper-card world-column">
            <div className="world-column-head">
              <span className="world-column-icon"><Icon size={17} /></span>
              <div><span className="eyebrow">{eyebrow}</span><h3>{title}</h3></div>
            </div>
            {items.length > 0 ? (
              <ul className="place-list">
                {items.map((item, index) => <li key={`${item}-${index}`}><span />{item}</li>)}
              </ul>
            ) : (
              <p className="muted-paragraph">正文尚未提及。</p>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}

function MonstersResult({ monsters, onEdit, onDelete }) {
  return (
    <div className="bestiary-grid">
      {monsters.map((monster, index) => (
        <article key={`${monster.name}-${index}`} className="paper-card bestiary-card">
          <div className="record-actions">
            <button type="button" className="icon-btn icon-btn-xs" title="编辑怪物档案" aria-label={`编辑${monster.name || '怪物'}的档案`} onClick={() => onEdit(index, monster)}><Pencil size={14} /></button>
            <button type="button" className="icon-btn icon-btn-xs danger" title="删除怪物档案" aria-label={`删除${monster.name || '怪物'}的档案`} onClick={() => onDelete(index, monster.name || '怪物')}><Trash2 size={14} /></button>
          </div>
          <div className="bestiary-crest"><Skull size={31} strokeWidth={1.35} /></div>
          <div className="bestiary-copy">
            <div className="bestiary-title-row">
              <h3>{monster.name || '未命名怪物'}</h3>
              <span className="race-tag"><FieldText value={monster.race} /></span>
            </div>
            <p><FieldText value={monster.summary} /></p>
          </div>
        </article>
      ))}
    </div>
  );
}

function SpellsResult({ spells, onEdit, onDelete }) {
  return (
    <div className="spell-grid">
      {spells.map((spell, index) => (
        <article key={`${spell.name}-${index}`} className="paper-card spell-card">
          <div className="record-actions">
            <button type="button" className="icon-btn icon-btn-xs" title="编辑法术档案" aria-label={`编辑${spell.name || '法术'}的档案`} onClick={() => onEdit(index, spell)}><Pencil size={14} /></button>
            <button type="button" className="icon-btn icon-btn-xs danger" title="删除法术档案" aria-label={`删除${spell.name || '法术'}的档案`} onClick={() => onDelete(index, spell.name || '法术')}><Trash2 size={14} /></button>
          </div>
          <div className="spell-heading">
            <div className="spell-sigil"><WandSparkles size={22} strokeWidth={1.45} /></div>
            <div>
              <span className="eyebrow">ARCANE FORM</span>
              <h3>{spell.name || '未命名法术'}</h3>
            </div>
          </div>
          <dl className="spell-fields">
            <div><dt>施法要求</dt><dd><FieldText value={spell.requirements} /></dd></div>
            <div><dt>法术效果</dt><dd><FieldText value={spell.effect} /></dd></div>
            <div className="spell-cost"><dt>法术消耗</dt><dd><FieldText value={spell.cost} /></dd></div>
          </dl>
        </article>
      ))}
    </div>
  );
}

function RecordDialog({ type, initialRecord, isNew, onClose, onSave }) {
  const fields = FIELD_SETS[type];
  const [values, setValues] = useState(() => {
    const initial = {};
    for (const field of fields) {
      const source = initialRecord?.[field.key];
      initial[field.key] = field.list ? (Array.isArray(source) ? source.join('、') : String(source || '')) : String(source ?? '');
    }
    return initial;
  });
  const [error, setError] = useState('');

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  function submit(event) {
    event.preventDefault();
    const record = {};
    for (const field of fields) {
      if (field.list) {
        record[field.key] = toList(values[field.key]);
      } else {
        const value = values[field.key].trim();
        record[field.key] = field.key === 'summary' && type === 'world' ? value : value || '未提及';
      }
    }
    if (type !== 'world' && (!record.name || record.name === '未提及')) {
      setError('请填写名称，不能留空或填“未提及”。');
      return;
    }
    onSave(record);
  }

  const isWorld = type === 'world';
  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="modal-card record-dialog" role="dialog" aria-modal="true" aria-labelledby="record-dialog-title">
        <button className="modal-close" type="button" onClick={onClose} aria-label="关闭对话框"><X size={18} /></button>
        <div className="modal-eyebrow"><Pencil size={15} /><span>{isNew ? 'ADD RECORD' : 'EDIT RECORD'}</span></div>
        <h2 id="record-dialog-title">{isNew ? '手动添加' : '编辑'} · {ARCHIVE_TYPES[type].label.replace('档案', '').replace('归纳', '').replace('世界观', '世界观')}</h2>
        <p className="modal-desc">{isWorld ? '填写你确认的世界设定；没有内容的项目可以留空。' : '不必每个字段都填满，不确定的内容可以写成“未提及”。'}</p>
        <form onSubmit={submit}>
          <div className="record-form-grid">
            {fields.map((field) => (
              <label key={field.key} className={`form-field${field.multiline || field.list ? ' span-two' : ''}`}>
                <span className="form-label">{field.label}</span>
                {field.multiline || field.list ? (
                  <textarea
                    className="text-input textarea-input"
                    rows={field.list ? 2 : type === 'characters' && field.key === 'experience' ? 2 : 3}
                    value={values[field.key]}
                    onChange={(event) => { setValues((previous) => ({ ...previous, [field.key]: event.target.value })); setError(''); }}
                    placeholder={field.placeholder}
                    maxLength={field.list ? 600 : 1200}
                  />
                ) : (
                  <input
                    className="text-input"
                    type="text"
                    value={values[field.key]}
                    onChange={(event) => { setValues((previous) => ({ ...previous, [field.key]: event.target.value })); setError(''); }}
                    placeholder={field.placeholder}
                    maxLength={240}
                  />
                )}
              </label>
            ))}
          </div>
          {error ? <div className="form-error" role="alert">{error}</div> : null}
          <div className="modal-actions">
            <button type="button" className="btn btn-ghost" onClick={onClose}>取消</button>
            <button type="submit" className="btn btn-primary"><CircleCheck size={16} /> 保存到档案</button>
          </div>
        </form>
      </section>
    </div>
  );
}

export function ArchivesView({
  book,
  activeChapterId,
  workspace,
  settings,
  secretFlags,
  canUseAI,
  onSaveArchive,
  onToast,
  onGoSettings,
  onNewBook,
}) {
  const [activeType, setActiveType] = useState('plot');
  const [scope, setScope] = useState('book');
  const [mode, setMode] = useState('local');
  const [running, setRunning] = useState(null);
  const [error, setError] = useState('');
  const [editor, setEditor] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [portraitStudio, setPortraitStudio] = useState(null);
  const [portraitPreview, setPortraitPreview] = useState(null);
  const latestWorkspaceRef = useRef(workspace);
  latestWorkspaceRef.current = workspace;

  const meta = ARCHIVE_TYPES[activeType];
  const TabIcon = TAB_ICONS[activeType];
  const scopeInfo = useMemo(() => scopeChapters(book, activeChapterId, scope), [book, activeChapterId, scope]);
  const written = useMemo(() => writtenChapters(scopeInfo.chapters), [scopeInfo.chapters]);
  const sourceWords = useMemo(() => contentWords(written), [written]);
  const archive = workspace?.archives?.[activeType] || null;
  const data = archive?.data || null;
  const effectiveMode = mode === 'ai' && canUseAI ? 'ai' : 'local';
  const hasContent = written.length > 0;
  const busy = Boolean(running);

  useEffect(() => {
    if (!canUseAI && mode === 'ai') setMode('local');
  }, [canUseAI, mode]);

  if (!book) {
    return (
      <div className="view-shell archives-view">
        <div className="view-empty-state">
          <div className="view-empty-icon"><ScrollText size={36} strokeWidth={1.35} /></div>
          <h2>先有一本书，再让故事留下档案。</h2>
          <p>创建书籍并写下正文后，角色、世界观、怪物、法术与主线都会从这里被整理出来。</p>
          <button type="button" className="btn btn-primary btn-lg" onClick={onNewBook}><Plus size={17} /> 创建一本书</button>
        </div>
      </div>
    );
  }

  async function runExtraction() {
    if (!hasContent) {
      onToast('选定范围内还没有正文，先去写一点吧。', 'info');
      return;
    }
    setError('');
    const typeAtStart = activeType;
    const scopeCodeAtStart = scope;
    const scopeAtStart = scopeInfo;
    const writtenAtStart = written;
    const existingCharactersAtStart = Array.isArray(workspace?.archives?.characters?.data?.characters)
      ? workspace.archives.characters.data.characters
      : [];
    setRunning(typeAtStart);
    try {
      let nextData;
      let truncated = false;
      let submittedChapters = writtenAtStart.length;
      let model = null;
      if (effectiveMode === 'ai') {
        const packed = packChaptersForAI(writtenAtStart, 52000);
        if (packed.chapters.length === 0) throw new Error('没有可提交的正文');
        const response = await window.mojian.ai.extract({
          type: typeAtStart,
          bookTitle: book.title,
          chapters: packed.chapters.map((chapter) => ({ label: chapter.label, content: chapter.content })),
        });
        const parsed = parseAIJson(response.content);
        nextData = normalizeAIArchive(typeAtStart, parsed);
        truncated = packed.truncated;
        submittedChapters = packed.chapters.length;
        model = response.model || null;
      } else {
        await new Promise((resolve) => setTimeout(resolve, 180));
        nextData = extractLocal(typeAtStart, writtenAtStart);
      }
      if (typeAtStart === 'characters') {
        nextData = {
          ...(nextData || {}),
          characters: mergeCharactersWithLocks(
            existingCharactersAtStart,
            Array.isArray(nextData?.characters) ? nextData.characters : [],
          ),
        };
      }
      const nextArchive = {
        data: nextData,
        mode: effectiveMode,
        updatedAt: new Date().toISOString(),
        scope: scopeCodeAtStart,
        scopeLabel: scopeAtStart.scopeLabel,
        sourceChapters: writtenAtStart.length,
        submittedChapters,
        sourceWords: contentWords(writtenAtStart),
        truncated,
        model,
      };
      onSaveArchive(typeAtStart, nextArchive);
      const count = typeAtStart === 'world' ? 1 : archiveRecordCount(typeAtStart, nextData);
      if (count === 0 && effectiveMode === 'local') {
        onToast('本地快读没有识别到可归纳的内容，可切换 AI 精读再试，或手动添加。', 'info');
      } else {
        const preservedLocked = typeAtStart === 'characters'
          && nextData.characters.some((character) => character.locked);
        onToast(
          `${effectiveMode === 'ai' ? 'AI 精读完成，已写入档案。' : '本地快读完成，已写入档案。'}${preservedLocked ? ' 已保留锁定角色，只更新其职业与经历。' : ''}`,
          'success',
        );
      }
    } catch (extractError) {
      setError(friendlyError(extractError));
    } finally {
      setRunning(null);
    }
  }

  function openAddEditor() {
    if (activeType === 'plot') return;
    const base = data || emptyArchiveData(activeType);
    const initial = activeType === 'world'
      ? { ...emptyArchiveData('world'), ...base }
      : createEmptyRecord(activeType);
    setEditor({ type: activeType, index: -1, record: initial, isNew: activeType === 'world' ? !data : true });
  }

  function openEditEditor(index, record) {
    setEditor({ type: activeType, index, record, isNew: false });
  }

  function saveRecord(record) {
    if (!editor) return;
    const type = editor.type;
    const baseArchive = workspace?.archives?.[type] || null;
    const now = new Date().toISOString();
    let nextData;
    if (type === 'world') {
      nextData = { ...emptyArchiveData('world'), ...(baseArchive?.data || {}), ...record };
    } else {
      const collectionKey = COLLECTION_KEYS[type];
      const items = Array.isArray(baseArchive?.data?.[collectionKey])
        ? [...baseArchive.data[collectionKey]]
        : [];
      const existing = editor.index >= 0 ? items[editor.index] : null;
      const nextRecord = type === 'characters'
        ? {
            ...record,
            locked: existing ? Boolean(existing.locked) : false,
            ...(existing?.id ? { id: existing.id } : {}),
            ...(existing?.portrait?.fileName ? { portrait: existing.portrait } : {}),
          }
        : record;
      if (editor.index >= 0) items[editor.index] = nextRecord;
      else items.push(nextRecord);
      nextData = { ...(baseArchive?.data || {}), [collectionKey]: items };
    }
    const nextArchive = {
      ...(baseArchive || {
        mode: 'manual',
        updatedAt: null,
        scope: 'book',
        scopeLabel: '手动整理',
        sourceChapters: 0,
        submittedChapters: 0,
        sourceWords: 0,
        truncated: false,
      }),
      data: nextData,
      editedAt: now,
    };
    onSaveArchive(type, nextArchive);
    setEditor(null);
    onToast(type === 'world' ? '世界观档案已更新。' : '档案已更新。', 'success');
  }

  function toggleCharacterLock(index, character) {
    const baseArchive = workspace?.archives?.characters;
    if (!baseArchive) return;
    const items = Array.isArray(baseArchive.data?.characters) ? [...baseArchive.data.characters] : [];
    if (!items[index]) return;
    const nextLocked = !items[index].locked;
    items[index] = { ...items[index], locked: nextLocked };
    onSaveArchive('characters', {
      ...baseArchive,
      data: { ...baseArchive.data, characters: items },
    });
    const name = items[index].name || '角色';
    onToast(
      nextLocked
        ? `已锁定「${name}」。重新扫描时会保留该角色，只更新职业与经历。`
        : `已解除「${name}」的锁定。下次重新扫描可按新结果更新角色档案。`,
      nextLocked ? 'success' : 'info',
    );
  }

  async function confirmDeleteRecord() {
    if (!deleteTarget) return;
    const { type, index } = deleteTarget;
    const baseArchive = workspace?.archives?.[type];
    const collectionKey = COLLECTION_KEYS[type];
    if (!baseArchive || !collectionKey) return;
    const items = Array.isArray(baseArchive.data?.[collectionKey]) ? [...baseArchive.data[collectionKey]] : [];
    const removed = items[index];
    items.splice(index, 1);
    onSaveArchive(type, {
      ...baseArchive,
      data: { ...baseArchive.data, [collectionKey]: items },
      editedAt: new Date().toISOString(),
    });
    if (type === 'characters' && removed?.portrait?.fileName && book?.id) {
      window.mojian.portrait.remove({ bookId: book.id, fileName: removed.portrait.fileName }).catch(() => {});
    }
    onToast('已从档案中移除。', 'info');
  }

  function applyPortrait(index, characterId, portrait) {
    const latest = latestWorkspaceRef.current;
    const baseArchive = latest?.archives?.characters;
    if (!baseArchive) return;
    const items = Array.isArray(baseArchive.data?.characters) ? [...baseArchive.data.characters] : [];
    if (!items[index]) return;
    items[index] = { ...items[index], id: characterId, portrait };
    const nextArchive = {
      ...baseArchive,
      data: { ...baseArchive.data, characters: items },
    };
    const nextWorkspace = {
      ...latest,
      archives: { ...latest.archives, characters: nextArchive },
    };
    // 批量绘制时，下一次回调在 React 重绘前就能看到最新一张图。
    latestWorkspaceRef.current = nextWorkspace;
    onSaveArchive('characters', nextArchive);
  }

  const emptyType = archiveRecordCount(activeType, data) === 0 && !(activeType === 'plot' && data?.overview);
  const emptyMeta = { ...meta };
  let emptyTitle = meta.emptyTitle;
  let emptyText = meta.emptyText;
  if (archive && emptyType) {
    if (activeType === 'characters') {
      emptyTitle = '没有识别出明确的角色';
      emptyText = '本地快读只收录有说话或称呼标记的姓名。可以切换到 AI 精读，或手动添加一位角色。';
    } else if (activeType === 'world') {
      emptyTitle = '还没有形成清楚的世界观';
      emptyText = '正文中尚未出现可辨认的世界、大陆、国家或地理名称。可以手动填写，或补充正文后再试。';
    } else if (activeType === 'monsters') {
      emptyTitle = '没有识别出怪物';
      emptyText = '正文里还没有可明确指认的怪物名称。可以切换到 AI 精读，或手动添加。';
    } else if (activeType === 'spells') {
      emptyTitle = '没有识别出法术';
      emptyText = '正文里还没有可明确指认的法术名称。可以切换到 AI 精读，或手动添加。';
    }
  }
  emptyMeta.emptyTitle = emptyTitle;
  emptyMeta.emptyText = emptyText;

  const canManual = activeType !== 'plot';

  return (
    <div className="view-shell archives-view">
      <section className="archive-workbench panel-card">
        <div className="archive-tabs" role="tablist" aria-label="档案类型">
          {ARCHIVE_ORDER.map((type) => {
            const Icon = TAB_ICONS[type];
            const entry = workspace?.archives?.[type];
            const count = entry?.data ? (type === 'world' ? 1 : archiveRecordCount(type, entry.data)) : null;
            return (
              <button
                key={type}
                type="button"
                role="tab"
                aria-selected={activeType === type}
                className={`archive-tab${activeType === type ? ' active' : ''}`}
                onClick={() => { setActiveType(type); setError(''); }}
              >
                <span className="archive-tab-icon"><Icon size={18} /></span>
                <span className="archive-tab-text">
                  <strong>{ARCHIVE_TYPES[type].label}</strong>
                  <small>{ARCHIVE_TYPES[type].eyebrow}</small>
                </span>
                {count !== null ? <span className="tab-count">{count}</span> : null}
              </button>
            );
          })}
        </div>

        <div className="archive-controls">
          <div className="archive-control-group scope-control">
            <label htmlFor="archive-scope" className="control-label">归纳范围</label>
            <div className="select-wrap">
              <select id="archive-scope" className="select-input" value={scope} onChange={(event) => setScope(event.target.value)} disabled={busy}>
                <option value="book">全书已写内容</option>
                <option value="volume">当前分卷</option>
                <option value="chapter">当前章节</option>
              </select>
            </div>
          </div>
          <div className="archive-source-meta">
            <span className="source-dot" />
            {hasContent ? (
              <>将读取 <strong>{written.length}</strong> 章 · <strong>{formatNumber(sourceWords)}</strong> 字</>
            ) : (
              <>所选范围暂无正文</>
            )}
          </div>
          <div className="archive-control-spacer" />
          <div className="archive-control-group">
            <span className="control-label">整理方式</span>
            <div className="mode-switch" role="group" aria-label="整理方式">
              <button type="button" className={`seg-btn${mode === 'local' ? ' active' : ''}`} onClick={() => setMode('local')} disabled={busy} title="离线抽取，不上传书稿">
                本地快读
              </button>
              <button
                type="button"
                className={`seg-btn${mode === 'ai' && canUseAI ? ' active' : ''}`}
                onClick={() => { if (canUseAI) setMode('ai'); else onGoSettings(); }}
                disabled={!canUseAI || busy}
                title={canUseAI ? '调用已配置的 AI 接口整理' : '请先在设置中连接 AI 接口'}
              >
                <Sparkles size={13} /> AI 精读
              </button>
            </div>
          </div>
          <button type="button" className="btn btn-primary btn-lg archive-run" onClick={runExtraction} disabled={!hasContent || busy}>
            {busy ? <LoaderCircle size={17} className="spin" /> : <Sparkles size={17} />}
            {busy ? (effectiveMode === 'ai' ? 'AI 正在精读…' : '正在快读…') : archive ? meta.actionAgain : meta.action}
          </button>
        </div>
        <div className="archive-mode-line">
          <span className={`mode-hint ${effectiveMode === 'ai' ? 'ai' : ''}`}>
            {effectiveMode === 'ai'
              ? 'AI 精读会把所选正文发送到已配置的模型，请留意作品隐私；内容较长时会自动截取，并在结果上方标注。'
              : '本地快读完全离线，只做关键句与人名的抽取，可能遗漏或误识；配置 AI 后可获得更连贯的整理。'}
          </span>
          {!canUseAI ? (
            <button type="button" className="text-link" onClick={onGoSettings}>连接 AI 接口 <span>→</span></button>
          ) : null}
        </div>
      </section>

      {error ? (
        <div className="inline-alert error" role="alert">
          <CircleAlert size={17} />
          <span>{error}</span>
          <button type="button" className="icon-btn icon-btn-xs" aria-label="关闭错误提示" onClick={() => setError('')}><X size={14} /></button>
        </div>
      ) : null}

      {archive ? (
        <div className="archive-result">
          <div className="result-meta">
            <span className={`mode-badge ${archive.mode === 'ai' ? 'ai' : archive.mode === 'manual' ? 'manual' : 'local'}`}>
              {archive.mode === 'ai' ? <Sparkles size={13} /> : archive.mode === 'manual' ? <Pencil size={12} /> : <CircleCheck size={13} />}
              {modeLabel(archive.mode)}
            </span>
            {archive.sourceChapters > 0 ? (
              <span><Clock3 size={13} /> {formatRelativeTime(archive.updatedAt)}整理 · 基于 {archive.sourceChapters} 章 · {formatNumber(archive.sourceWords || 0)} 字</span>
            ) : (
              <span><Clock3 size={13} /> 手动添加到当前书籍</span>
            )}
            {archive.scopeLabel && archive.sourceChapters > 0 ? <span className="meta-scope">{archive.scopeLabel}</span> : null}
            {archive.editedAt ? <span className="meta-edited">已手动修订</span> : null}
            {archive.truncated ? <span className="meta-warning">篇幅较长，本次仅整理前 {archive.submittedChapters} 章</span> : null}
          </div>

          {emptyType ? (
            <div className="paper-card archive-result-empty">
              <div className="archive-empty small">
                <div className="archive-empty-icon"><TabIcon size={30} strokeWidth={1.35} /></div>
                <h2>{emptyMeta.emptyTitle}</h2>
                <p>{emptyMeta.emptyText}</p>
                <div className="archive-empty-actions">
                  <button type="button" className="btn btn-soft" onClick={runExtraction} disabled={!hasContent || busy}>
                    <RefreshCw size={15} /> 重新整理
                  </button>
                  {canManual ? (
                    <button type="button" className="btn btn-primary" onClick={openAddEditor}><Plus size={16} /> 手动添加</button>
                  ) : null}
                </div>
              </div>
            </div>
          ) : (
            <>
              {activeType === 'plot' ? <PlotResult data={data} /> : null}
              {activeType === 'characters' ? (
                <>
                  {Array.isArray(data?.characters) && data.characters.length > 0 ? (
                    <div className="portrait-workbench-bar">
                      <div className="portrait-workbench-copy">
                        <span className="portrait-workbench-icon"><Paintbrush size={16} /></span>
                        <div>
                          <strong>角色人设图</strong>
                          <span>勾选想看见的角色，让 AI 依据档案画出人设图。</span>
                        </div>
                      </div>
                      <button type="button" className="btn btn-soft btn-sm" onClick={() => setPortraitStudio({ initialSelection: [] })}>
                        <Paintbrush size={15} /> 绘制人设图
                      </button>
                    </div>
                  ) : null}
                  {Array.isArray(data?.characters) && data.characters.length > 0 ? (
                    <div className="archive-lock-hint">
                      <LockKeyhole size={14} />
                      <span>锁定角色后，重新扫描或 AI 精读都不会删除该角色；姓名、年龄、性别、种族与外表保持原样，只允许用新结果补充或修改“职业”和“一句话主要经历”。</span>
                    </div>
                  ) : null}
                  <CharactersResult
                    bookId={book.id}
                    characters={Array.isArray(data?.characters) ? data.characters : []}
                    onEdit={openEditEditor}
                    onDelete={(index, name) => setDeleteTarget({ type: 'characters', index, name })}
                    onToggleLock={toggleCharacterLock}
                    onOpenPortraitStudio={(index) => setPortraitStudio({ initialSelection: [index] })}
                    onPreviewPortrait={(index, character) => setPortraitPreview({ index, character })}
                  />
                </>
              ) : null}
              {activeType === 'world' ? (
                <>
                  <WorldResult data={data} />
                  <div className="result-actions-row">
                    <button type="button" className="btn btn-ghost btn-sm" onClick={openAddEditor}><Pencil size={14} /> 编辑世界观档案</button>
                  </div>
                </>
              ) : null}
              {activeType === 'monsters' ? (
                <MonstersResult
                  monsters={Array.isArray(data?.monsters) ? data.monsters : []}
                  onEdit={openEditEditor}
                  onDelete={(index, name) => setDeleteTarget({ type: 'monsters', index, name })}
                />
              ) : null}
              {activeType === 'spells' ? (
                <SpellsResult
                  spells={Array.isArray(data?.spells) ? data.spells : []}
                  onEdit={openEditEditor}
                  onDelete={(index, name) => setDeleteTarget({ type: 'spells', index, name })}
                />
              ) : null}
              {canManual && activeType !== 'world' ? (
                <div className="result-actions-row">
                  <button type="button" className="btn btn-ghost btn-sm" onClick={openAddEditor}><Plus size={15} /> 手动添加{activeType === 'characters' ? '角色' : activeType === 'monsters' ? '怪物' : '法术'}</button>
                </div>
              ) : null}
              {archive.mode === 'local' && activeType === 'plot' ? (
                <p className="result-footnote"><Info size={14} /> 本地快读以正文关键句串起主线，适合快速回忆；它不是连贯改写，完整复述请使用 AI 精读。</p>
              ) : null}
            </>
          )}
        </div>
      ) : (
        <div className="paper-card archive-result-empty">
          <WorkbenchEmpty
            icon={TabIcon}
            meta={emptyMeta}
            canManual={canManual}
            onExtract={runExtraction}
            onManual={openAddEditor}
            hasContent={hasContent}
            running={busy ? running : null}
          />
        </div>
      )}

      {editor ? (
        <RecordDialog
          key={`${editor.type}-${editor.index}-${editor.isNew}`}
          type={editor.type}
          initialRecord={editor.record}
          isNew={editor.isNew}
          onClose={() => setEditor(null)}
          onSave={saveRecord}
        />
      ) : null}
      {deleteTarget ? (
        <ConfirmDialog
          config={{
            title: `从档案中移除「${deleteTarget.name}」？`,
            description: '这只影响次日阿茜塔中的档案记录，不会修改你的章节正文，也不会从书稿里删去这个角色或设定。',
            confirmLabel: '移除这条档案',
          }}
          onClose={() => setDeleteTarget(null)}
          onConfirm={async () => {
            await confirmDeleteRecord();
            setDeleteTarget(null);
          }}
        />
      ) : null}
      {portraitStudio ? (
        <PortraitStudio
          bookId={book.id}
          characters={Array.isArray(data?.characters) ? data.characters : []}
          settings={settings}
          agnesKeySet={Boolean(secretFlags?.agnesKeySet)}
          imageKeySet={Boolean(secretFlags?.imageKeySet)}
          initialSelection={portraitStudio.initialSelection}
          onClose={() => setPortraitStudio(null)}
          onApplyPortrait={applyPortrait}
          onGoSettings={() => { setPortraitStudio(null); onGoSettings(); }}
          onToast={onToast}
        />
      ) : null}
      {portraitPreview ? (
        <div
          className="modal-backdrop portrait-lightbox-backdrop"
          onMouseDown={(event) => { if (event.target === event.currentTarget) setPortraitPreview(null); }}
        >
          <section className="portrait-lightbox" role="dialog" aria-modal="true" aria-label={`${portraitPreview.character.name || '角色'}的人设图`}>
            <button type="button" className="modal-close" onClick={() => setPortraitPreview(null)} aria-label="关闭人设图大图"><X size={18} /></button>
            <div className="portrait-lightbox-image">
              <CharacterPortrait
                bookId={book.id}
                portrait={portraitPreview.character.portrait}
                alt={`${portraitPreview.character.name || '角色'}的人设图`}
              />
            </div>
            <div className="portrait-lightbox-info">
              <span className="eyebrow">CHARACTER PORTRAIT</span>
              <h2>{portraitPreview.character.name || '未命名角色'}</h2>
              <p>{excerpt(portraitPreview.character.appearance || '尚未填写外表描述。', 180)}</p>
              <div className="portrait-lightbox-meta">
                <span><Paintbrush size={13} /> {portraitProviderLabel(portraitPreview.character.portrait)}</span>
                <span>{portraitPreview.character.portrait?.createdAt ? formatDateTime(portraitPreview.character.portrait.createdAt) : '已绘制'}</span>
              </div>
              <details className="portrait-prompt-preview lightbox-prompt">
                <summary>查看这张人设图的绘画提示词</summary>
                <pre>{portraitPreview.character.portrait?.prompt || '没有记录提示词。'}</pre>
              </details>
              <div className="modal-actions">
                <button type="button" className="btn btn-ghost" onClick={() => setPortraitPreview(null)}>关闭</button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    const atIndex = portraitPreview.index;
                    setPortraitPreview(null);
                    setPortraitStudio({ initialSelection: [atIndex] });
                  }}
                >
                  <Paintbrush size={15} /> 重绘这张人设图
                </button>
              </div>
            </div>
          </section>
        </div>
      ) : null}
    </div>
  );
}

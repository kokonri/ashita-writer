import { useState } from 'react';
import { Check, Copy, Heart, Shuffle, Sparkles, X } from 'lucide-react';
import { copyToClipboard } from '../lib/clipboard.js';
import {
  GENDER_LABELS,
  generateNames,
  getAvailableGenders,
  getCategoryMeta,
} from '../lib/names.js';
import { NAME_CATEGORIES } from '../lib/nameData.js';
import { friendlyError } from '../lib/api.js';

export function NamesView({ favorites = [], onToggleFavorite, onToast }) {
  const [category, setCategory] = useState('china');
  const [gender, setGender] = useState('all');
  const [names, setNames] = useState(() => generateNames('china', { gender: 'all', count: 6 }));
  const [batchKey, setBatchKey] = useState(0);
  const [copiedId, setCopiedId] = useState(null);
  const meta = getCategoryMeta(category);
  const availableGenders = ['all', ...getAvailableGenders(category)];
  const favoriteIds = new Set(favorites.map((item) => item.id));

  function produce(categoryId, genderValue) {
    setNames(generateNames(categoryId, { gender: genderValue, count: 6 }));
    setBatchKey((value) => value + 1);
  }

  function chooseCategory(categoryId) {
    const nextAvailable = getAvailableGenders(categoryId);
    const nextGender = gender === 'all' || nextAvailable.includes(gender) ? gender : 'all';
    setCategory(categoryId);
    setGender(nextGender);
    produce(categoryId, nextGender);
  }

  function chooseGender(nextGender) {
    setGender(nextGender);
    produce(category, nextGender);
  }

  function randomize() {
    produce(category, gender);
  }

  async function copyName(value, id) {
    try {
      await copyToClipboard(value);
      setCopiedId(id);
      setTimeout(() => setCopiedId((current) => (current === id ? null : current)), 1600);
    } catch (error) {
      onToast(friendlyError(error), 'error');
    }
  }

  async function toggleFavorite(suggestion) {
    try {
      await onToggleFavorite(suggestion);
    } catch {
      // 收藏失败提示由上层统一处理。
    }
  }

  return (
    <div className="view-shell names-view">
      <section className="names-hero">
        <div className="names-hero-copy">
          <span className="eyebrow">NAME ATELIER · 灵感起名</span>
          <h2>为角色，找一个<br /><em>念起来就对的名字。</em></h2>
          <p>
            从五种文化土壤里随机取材，为你的主角生成一组候选姓名。
            遇到合适的，就收进当前书籍的灵感册。
          </p>
        </div>
        <div className="names-hero-glyph" aria-hidden="true">
          <span>名</span>
          <i>NAMES</i>
        </div>
      </section>

      <div className="category-strip" role="tablist" aria-label="人名分类">
        {NAME_CATEGORIES.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={category === item.id}
            className={`category-card${category === item.id ? ' active' : ''}`}
            style={{ '--cat-accent': item.accent }}
            onClick={() => chooseCategory(item.id)}
          >
            <span className="category-glyph">{item.glyph}</span>
            <span className="category-text">
              <strong>{item.label}</strong>
              <small>{item.tagline}</small>
            </span>
          </button>
        ))}
      </div>

      <section className="names-workbench panel-card" style={{ '--cat-accent': meta.accent }}>
        <div className="names-workbench-head">
          <div>
            <span className="eyebrow">{meta.label} · NAME POOL</span>
            <h3>{meta.tagline}</h3>
            <p>{meta.description}</p>
          </div>
          <div className="names-controls">
            <div className="segmented gender-segmented" role="group" aria-label="名字气质">
              {availableGenders.map((value) => (
                <button
                  key={value}
                  type="button"
                  className={`seg-btn${gender === value ? ' active' : ''}`}
                  onClick={() => chooseGender(value)}
                >
                  {GENDER_LABELS[value]}
                </button>
              ))}
            </div>
            <button type="button" className="btn btn-primary btn-lg randomize-btn" onClick={randomize}>
              <Shuffle size={18} /> 随机人名
            </button>
          </div>
        </div>

        <div className="name-grid" key={`${category}-${gender}-${batchKey}`}>
          {names.map((suggestion, index) => {
            const isFavorite = favoriteIds.has(suggestion.id);
            const isCopied = copiedId === suggestion.id;
            return (
              <article key={suggestion.id} className="name-card" style={{ '--delay': `${index * 45}ms` }}>
                <div className="name-card-top">
                  <span className="name-origin">{suggestion.categoryLabel} · {suggestion.origin}</span>
                  <button
                    type="button"
                    className={`favorite-btn${isFavorite ? ' active' : ''}`}
                    onClick={() => toggleFavorite(suggestion)}
                    aria-label={isFavorite ? `取消收藏 ${suggestion.name}` : `收藏 ${suggestion.name}`}
                    aria-pressed={isFavorite}
                    title={isFavorite ? '从当前书籍的灵感册移除' : '收藏到当前书籍的灵感册'}
                  >
                    <Heart size={17} fill={isFavorite ? 'currentColor' : 'none'} />
                  </button>
                </div>
                <h4 className="name-main">{suggestion.name}</h4>
                <p className={`name-roman${suggestion.roman ? '' : ' phonetic-muted'}`}>
                  {suggestion.roman || `${GENDER_LABELS[suggestion.gender]}名 · ${suggestion.note}`}
                </p>
                <div className="name-card-foot">
                  <span>{suggestion.roman ? `${GENDER_LABELS[suggestion.gender]} · ${suggestion.note}` : suggestion.origin}</span>
                  <button
                    type="button"
                    className={`copy-name-btn${isCopied ? ' copied' : ''}`}
                    onClick={() => copyName(suggestion.name, suggestion.id)}
                    title="复制姓名"
                    aria-label={`复制姓名 ${suggestion.name}`}
                  >
                    {isCopied ? <Check size={14} /> : <Copy size={14} />}
                    {isCopied ? '已复制' : '复制'}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
        <div className="names-footnote">
          <Sparkles size={14} /> 名字由本地素材随机组合，仅作创作灵感，不指向任何现实人物；如用于特定历史文化背景，请再做考据。
        </div>
      </section>

      <section className="favorites-section panel-card">
        <div className="favorites-head">
          <div>
            <span className="eyebrow">SAVED NAMES</span>
            <h3><Heart size={17} /> 灵感收藏 <span>{favorites.length}</span></h3>
          </div>
          <p>收藏会跟随当前书籍保存，方便写到一半时回来挑选。</p>
        </div>
        {favorites.length > 0 ? (
          <div className="favorite-list">
            {favorites.map((item) => (
              <div key={item.id} className="favorite-chip">
                <button type="button" className="favorite-chip-copy" onClick={() => copyName(item.name, item.id)} title="点击复制姓名">
                  <strong>{item.name}</strong>
                  <small>{[item.origin, item.roman].filter(Boolean).join(' · ')}</small>
                </button>
                <button
                  type="button"
                  className="favorite-chip-remove"
                  onClick={() => toggleFavorite(item)}
                  aria-label={`取消收藏 ${item.name}`}
                  title="取消收藏"
                >
                  <X size={13} />
                </button>
              </div>
            ))}
          </div>
        ) : (
          <div className="favorites-empty">
            <span className="favorites-empty-mark"><Heart size={20} strokeWidth={1.4} /></span>
            <span>还没有收藏。点一下名字卡片右上角的爱心，它就会留在这里。</span>
          </div>
        )}
      </section>
    </div>
  );
}

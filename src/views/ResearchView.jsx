import { useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  CircleAlert,
  CircleCheck,
  Copy,
  ExternalLink,
  Info,
  LoaderCircle,
  Search,
  SearchCheck,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { MarkdownContent } from '../components/MarkdownContent.jsx';
import { friendlyError } from '../lib/api.js';
import { copyToClipboard } from '../lib/clipboard.js';
import { formatDateTime } from '../lib/text.js';

const SUGGESTIONS = [
  '唐代长安城的宵禁制度',
  '中世纪欧洲的大学是如何诞生的',
  '蒙古族那达慕大会的由来',
  '古代丝绸之路上的粟特商人',
];

const PRINCIPLES = [
  {
    icon: SearchCheck,
    title: '只依据检索结果',
    text: '回答只使用本次查到、并展示在页面下方的资料。',
  },
  {
    icon: ShieldCheck,
    title: '强制标注来源',
    text: '每处结论都要对应资料编号；引用校验不过，就退回原文摘录。',
  },
  {
    icon: CircleAlert,
    title: '查不到就直说',
    text: '检索为空时明确回答无法确认，不让模型凭记忆补全。',
  },
];

export function ResearchView({ settings, secretFlags, onGoSettings, onToast }) {
  const [query, setQuery] = useState('');
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const inputRef = useRef(null);
  const provider = settings?.search?.provider === 'tavily' ? 'tavily' : 'bing';
  const providerLabel = provider === 'tavily' ? 'Tavily 检索' : '必应网页检索（免密钥）';
  const needsTavilyKey = provider === 'tavily' && !secretFlags?.tavilyKeySet;

  async function runVerification(event) {
    if (event) event.preventDefault();
    const question = query.trim();
    if (question.length < 2) {
      setError('请输入至少两个字的问题。');
      inputRef.current?.focus();
      return;
    }
    if (needsTavilyKey) {
      setError('当前选择了 Tavily 检索，但还没有填写 API 密钥。请前往设置填写，或把检索服务切换为必应。');
      return;
    }
    setRunning(true);
    setError('');
    setResult(null);
    setCopied(false);
    try {
      const response = await window.mojian.research.verify(question);
      setResult(response);
    } catch (researchError) {
      setError(friendlyError(researchError));
    } finally {
      setRunning(false);
    }
  }

  function useSuggestion(text) {
    setQuery(text);
    setError('');
    inputRef.current?.focus();
  }

  async function copyAnswer() {
    if (!result) return;
    try {
      await copyToClipboard(result.answer);
      setCopied(true);
      onToast('求证内容已复制，请连同来源一起核对。', 'success');
      setTimeout(() => setCopied(false), 1800);
    } catch (copyError) {
      onToast(friendlyError(copyError), 'error');
    }
  }

  const answerBadge = result
    ? result.mode === 'ai'
      ? { tone: 'ai', text: `AI 综合 · 已校验 ${result.citations.length} 处引用`, icon: Sparkles }
      : result.mode === 'digest'
        ? { tone: 'digest', text: '资料摘录 · 未经 AI 改写', icon: BookOpen }
        : { tone: 'none', text: '未找到可核实资料', icon: CircleAlert }
    : null;

  return (
    <div className="view-shell research-view">
      <section className="research-principles panel-card">
        <div className="principles-intro">
          <span className="eyebrow">GROUNDED RESEARCH</span>
          <h2>先查证，再落笔。</h2>
          <p>写作需要想象力，查资料不需要。次日阿茜塔把“不确定”留在明面上。</p>
        </div>
        <div className="principles-list">
          {PRINCIPLES.map(({ icon: Icon, title, text }) => (
            <div key={title} className="principle-item">
              <span className="principle-icon"><Icon size={18} /></span>
              <div><strong>{title}</strong><p>{text}</p></div>
            </div>
          ))}
        </div>
      </section>

      <section className="research-shell">
        <form className="research-search-row" onSubmit={runVerification}>
          <div className="research-input-wrap">
            <Search size={20} strokeWidth={1.7} />
            <input
              ref={inputRef}
              type="text"
              className="research-input"
              value={query}
              onChange={(event) => { setQuery(event.target.value); if (error) setError(''); }}
              placeholder="想查证什么资料？例如：唐代长安城的宵禁制度"
              maxLength={300}
              aria-label="要查证的资料问题"
              disabled={running}
              autoComplete="off"
            />
            {query ? <span className="research-char-count">{Array.from(query).length}/300</span> : null}
          </div>
          <button type="submit" className="btn btn-primary btn-xl research-submit" disabled={running || query.trim().length < 2}>
            {running ? <LoaderCircle size={19} className="spin" /> : <SearchCheck size={19} />}
            {running ? '正在求证…' : '查证'}
          </button>
        </form>

        <div className="research-meta-row">
          <div className="research-suggestions">
            <span>试试：</span>
            {SUGGESTIONS.map((suggestion) => (
              <button key={suggestion} type="button" onClick={() => useSuggestion(suggestion)} disabled={running}>
                {suggestion}
              </button>
            ))}
          </div>
          <div className="research-provider">
            检索服务：{providerLabel}
            <button type="button" className="text-link" onClick={onGoSettings}>切换</button>
          </div>
        </div>

        {needsTavilyKey ? (
          <div className="inline-alert warning">
            <Info size={17} />
            <span>已选择 Tavily 检索，但尚未配置 API 密钥。你可以前往设置填写，或改用免密钥的必应检索。</span>
            <button type="button" className="text-link" onClick={onGoSettings}>前往设置 →</button>
          </div>
        ) : null}
        {error ? (
          <div className="inline-alert error" role="alert">
            <CircleAlert size={17} /><span>{error}</span>
          </div>
        ) : null}

        {running ? (
          <div className="panel-card research-loading">
            <div className="research-radar"><span /><span /><span /><SearchCheck size={28} /></div>
            <h3>正在检索并核对来源…</h3>
            <p>先找到可引用的原文，再让 AI 在资料范围内综合回答；如果没有足够的资料，它会直接说不知道。</p>
          </div>
        ) : result ? (
          <div className="research-results">
            <section className="panel-card answer-card">
              <div className="answer-head">
                <div>
                  <span className="eyebrow">VERIFIED NOTE</span>
                  <h2>求证结论</h2>
                </div>
                <div className="answer-head-right">
                  {answerBadge ? (
                    <span className={`mode-badge ${answerBadge.tone}`}>
                      <answerBadge.icon size={14} /> {answerBadge.text}
                    </span>
                  ) : null}
                  <button type="button" className="btn btn-secondary btn-sm" onClick={copyAnswer}>
                    {copied ? <Check size={15} /> : <Copy size={15} />} {copied ? '已复制' : '复制'}
                  </button>
                </div>
              </div>
              <div className="answer-question"><span>问题</span><strong>{result.question}</strong></div>
              {result.fallbackReason ? (
                <div className="fallback-note">
                  <Info size={16} /><span>{result.fallbackReason}</span>
                </div>
              ) : null}
              <MarkdownContent>{result.answer}</MarkdownContent>
              <div className="answer-foot">
                <span><CircleCheck size={14} /> 检索于 {formatDateTime(result.checkedAt)}</span>
                <span>共 {result.sources.length} 条来源</span>
                {result.aiUsed ? <span>回答已通过引用编号校验</span> : <span>请直接核对下方原文摘录</span>}
              </div>
            </section>

            {result.sources.length > 0 ? (
              <section className="source-section">
                <div className="section-heading">
                  <div>
                    <span className="eyebrow">SOURCES</span>
                    <h2>参考来源</h2>
                  </div>
                  <p>所有资料均来自本次检索。点击可到原网页核实上下文。</p>
                </div>
                <div className="source-grid">
                  {result.sources.map((source, index) => (
                    <article key={`${source.url}-${index}`} className="source-card panel-card">
                      <div className="source-top">
                        <span className="source-index">[{index + 1}]</span>
                        <span className="source-domain">{source.domain || '网页资料'}</span>
                      </div>
                      <h3>{source.title}</h3>
                      <p>{source.snippet}</p>
                      <div className="source-foot">
                        <span className="source-url">{source.url}</span>
                        <button
                          type="button"
                          className="source-open"
                          onClick={() => window.mojian.system.openExternal(source.url).catch((openError) => onToast(friendlyError(openError), 'error'))}
                        >
                          查看原文 <ExternalLink size={14} />
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            ) : null}
            <p className="research-disclaimer">
              <ShieldCheck size={14} /> 次日阿茜塔会强制回答标注来源并在校验失败时退回资料摘录，但模型仍可能误解原文；请以链接中的原始资料为准，不要把 AI 回答直接当作定论。
            </p>
          </div>
        ) : (
          <div className="panel-card research-empty">
            <div className="research-empty-icon"><SearchCheck size={36} strokeWidth={1.3} /></div>
            <h3>把疑问交给阿茜塔，把出处留给自己。</h3>
            <p>输入一个需要核实的知识点，次日阿茜塔会先检索公开资料，再让 AI 只在资料范围内综合回答。</p>
            <div className="research-steps">
              <span><i>01</i> 检索公开资料</span>
              <span><i>02</i> 只阅读命中内容</span>
              <span><i>03</i> 每条结论标注来源</span>
              <span><i>04</i> 附上原文供你核对</span>
            </div>
            <div className="research-empty-note">
              <Info size={14} /> 若未配置 AI 接口，仍可使用检索功能；页面会直接展示资料原文摘录，不会假装成 AI 回答。
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

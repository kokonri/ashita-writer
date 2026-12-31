import { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Check,
  CircleAlert,
  Clock3,
  Coffee,
  LoaderCircle,
  Plus,
  Trash2,
} from 'lucide-react';
import { chapterTitle, findChapter, volumeTitle } from '../lib/book.js';
import { friendlyError } from '../lib/api.js';

const VIEW_COPY = {
  archives: ['剧情与设定档案', '从已写正文里，整理故事的全貌'],
  names: ['灵感起名', '为故事里最重要的人，找到恰好的名字'],
  review: ['AI 阅稿室', '让另一位读者，先替你细读一遍'],
  expand: ['AI 扩写工坊', '把一段文字，展开成更有画面的场景'],
  research: ['资料求证', '有据可查，才落笔'],
  settings: ['设置', 'AI 接口、绘画、编辑器与护眼提醒'],
};

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

function two(value) {
  return String(value).padStart(2, '0');
}

function formatCountdown(ms) {
  if (ms === null || ms === undefined) return '已暂停';
  const total = Math.max(0, Math.ceil(ms / 1000));
  return `${two(Math.floor(total / 60))}:${two(total % 60)}`;
}

function clockTime(date) {
  return `${two(date.getHours())}:${two(date.getMinutes())}`;
}

export function Topbar({
  view,
  book,
  activeChapterId,
  saveState,
  reminders,
  settings,
  onUpdateSettings,
  onNavigate,
}) {
  const [open, setOpen] = useState(false);
  const [showAlarmForm, setShowAlarmForm] = useState(false);
  const [alarmTime, setAlarmTime] = useState('22:00');
  const [alarmLabel, setAlarmLabel] = useState('');
  const [alarmError, setAlarmError] = useState('');
  const popoverRef = useRef(null);
  const { now, remainingMs } = reminders;

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event) => {
      if (popoverRef.current && !popoverRef.current.contains(event.target)) setOpen(false);
    };
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  let title = '写作台';
  let subtitle = '在静夜里，把故事写完';
  let eyebrow = 'WRITING DESK';
  if (VIEW_COPY[view]) {
    [title, subtitle] = VIEW_COPY[view];
    eyebrow = { archives: 'STORY ARCHIVE', names: 'NAME ATELIER', review: 'AI REVIEW', expand: 'AI EXPANSION', research: 'FACT CHECK', settings: 'PREFERENCES' }[view];
  } else if (view === 'write') {
    const located = findChapter(book, activeChapterId);
    if (located) {
      title = chapterTitle(located.chapter);
      subtitle = `《${book.title}》 · ${volumeTitle(located.volume)}`;
    } else if (book) {
      title = book.title;
      subtitle = '这本书还没有章节';
    }
  }

  const saveMeta = {
    saved: { text: '已保存', icon: Check },
    saving: { text: '保存中…', icon: LoaderCircle },
    dirty: { text: '待保存', icon: Clock3 },
    error: { text: '保存失败', icon: CircleAlert },
  }[saveState] || { text: '已保存', icon: Check };

  const reminderEnabled = Boolean(settings?.reminder?.enabled);
  const intervalMinutes = settings?.reminder?.intervalMinutes || 30;
  const intervalMs = intervalMinutes * 60_000;
  const progress = reminderEnabled && remainingMs !== null ? Math.min(1, Math.max(0, 1 - remainingMs / intervalMs)) : 0;
  const alarms = Array.isArray(settings?.alarms) ? settings.alarms : [];
  const timeText = clockTime(now);
  const dateText = `${now.getMonth() + 1}月${now.getDate()}日 ${WEEKDAYS[now.getDay()]}`;

  async function mutateAlarms(updater) {
    try {
      await onUpdateSettings((previous) => ({ ...previous, alarms: updater(previous.alarms || []) }));
      return true;
    } catch {
      return false;
    }
  }

  async function addAlarm(event) {
    event.preventDefault();
    if (!/^\d{2}:\d{2}$/.test(alarmTime)) {
      setAlarmError('请选择有效的时间');
      return;
    }
    if (alarms.length >= 24) {
      setAlarmError('最多可以设置 24 个闹钟');
      return;
    }
    const newAlarm = {
      id: crypto.randomUUID(),
      time: alarmTime,
      label: alarmLabel.trim() || '提醒',
      enabled: true,
    };
    const ok = await mutateAlarms((list) => [...list, newAlarm]);
    if (ok) {
      setAlarmLabel('');
      setAlarmError('');
      setShowAlarmForm(false);
    }
  }

  return (
    <header className="topbar">
      <div className="topbar-inner" ref={popoverRef}>
        <div className="topbar-title">
          <span className="eyebrow">{eyebrow}</span>
          <h1 title={title}>{title}</h1>
          <p title={subtitle}>{subtitle}</p>
        </div>
        <div className="topbar-tools">
          {view === 'write' && book ? (
            <div className={`save-state save-${saveState}`} title="章节修改会在短暂停顿后自动保存到书库文件">
              <saveMeta.icon size={14} className={saveState === 'saving' ? 'spin' : ''} />
              <span>{saveMeta.text}</span>
            </div>
          ) : null}
          <button
            type="button"
            className={`care-pill${open ? ' active' : ''}`}
            onClick={() => setOpen((value) => !value)}
            aria-expanded={open}
            aria-haspopup="dialog"
            title="查看时间、休息倒计时与闹钟"
          >
            <span className="care-time">
              <Clock3 size={15} />
              <strong>{timeText}</strong>
              <small>{dateText}</small>
            </span>
            <span className="care-divider" />
            <span className="care-next">
              <Coffee size={15} />
              <span>{reminderEnabled ? `下次休息 ${formatCountdown(remainingMs)}` : '休息提醒已关闭'}</span>
            </span>
          </button>
          <button
            type="button"
            className={`bell-btn${open ? ' active' : ''}`}
            onClick={() => setOpen((value) => !value)}
            aria-label="打开闹钟与休息提醒"
            title="闹钟与休息提醒"
          >
            <Bell size={18} />
            {alarms.some((alarm) => alarm.enabled) ? <span className="bell-dot" /> : null}
          </button>
        </div>

        {open ? (
          <aside className="care-popover" role="dialog" aria-label="时间、休息提醒与闹钟">
            <div className="care-popover-head">
              <div>
                <span className="eyebrow">TIME &amp; REST</span>
                <div className="care-big-time">{two(now.getHours())}:{two(now.getMinutes())}<span>:{two(now.getSeconds())}</span></div>
                <div className="care-date">{now.getFullYear()}年{now.getMonth() + 1}月{now.getDate()}日 · {WEEKDAYS[now.getDay()]}</div>
              </div>
              <div className="care-moon" aria-hidden="true"><Coffee size={22} /></div>
            </div>

            <section className="care-section rest-section">
              <div className="care-section-head">
                <div>
                  <h3>护眼休息</h3>
                  <p>{reminderEnabled ? `每 ${intervalMinutes} 分钟，提醒你喝茶或眺望远处` : '在设置中开启后，会按间隔自动提醒'}</p>
                </div>
                <span className={`status-chip ${reminderEnabled ? 'on' : ''}`}>{reminderEnabled ? '已开启' : '已关闭'}</span>
              </div>
              {reminderEnabled ? (
                <>
                  <div className="rest-countdown-row">
                    <span>距离下一次休息</span>
                    <strong>{formatCountdown(remainingMs)}</strong>
                  </div>
                  <div className="rest-progress"><span style={{ width: `${Math.round(progress * 100)}%` }} /></div>
                  <div className="rest-actions">
                    <button
                      type="button"
                      className="btn btn-soft btn-sm"
                      onClick={() => { reminders.testBreak(); setOpen(false); }}
                    >
                      <Coffee size={15} /> 现在休息一下
                    </button>
                    <button type="button" className="text-link" onClick={() => { onNavigate('settings'); setOpen(false); }}>调整间隔</button>
                  </div>
                </>
              ) : (
                <button type="button" className="btn btn-soft btn-sm" onClick={() => { onNavigate('settings'); setOpen(false); }}>
                  去设置中开启
                </button>
              )}
            </section>

            <section className="care-section alarm-section">
              <div className="care-section-head">
                <div>
                  <h3>闹钟</h3>
                  <p>每天到点提醒，帮你守住收笔与休息的时间。</p>
                </div>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setShowAlarmForm((value) => !value); setAlarmError(''); }}>
                  <Plus size={15} /> 新建闹钟
                </button>
              </div>

              {showAlarmForm ? (
                <form className="alarm-form" onSubmit={addAlarm}>
                  <div className="alarm-form-row">
                    <input
                      className="text-input time-input"
                      type="time"
                      value={alarmTime}
                      onChange={(event) => setAlarmTime(event.target.value)}
                      aria-label="闹钟时间"
                    />
                    <input
                      className="text-input"
                      type="text"
                      value={alarmLabel}
                      onChange={(event) => setAlarmLabel(event.target.value)}
                      placeholder="提醒内容，如：收笔休息"
                      maxLength={24}
                      aria-label="闹钟名称"
                    />
                    <button className="btn btn-primary btn-sm" type="submit">添加</button>
                  </div>
                  {alarmError ? <div className="form-error">{alarmError}</div> : null}
                </form>
              ) : null}

              <div className="alarm-list">
                {alarms.length === 0 ? (
                  <div className="alarm-empty">还没有闹钟。添一个提醒自己喝水、活动肩颈或准时收笔的时间吧。</div>
                ) : alarms.map((alarm) => (
                  <div key={alarm.id} className={`alarm-row${alarm.enabled ? '' : ' is-off'}`}>
                    <div className="alarm-time">{alarm.time}</div>
                    <div className="alarm-info">
                      <strong>{alarm.label || '提醒'}</strong>
                      <span>每天 · {alarm.enabled ? '开启' : '关闭'}</span>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={alarm.enabled}
                      aria-label={`${alarm.enabled ? '关闭' : '开启'}闹钟 ${alarm.time}`}
                      className={`switch${alarm.enabled ? ' on' : ''}`}
                      onClick={() => mutateAlarms((list) => list.map((item) => (item.id === alarm.id ? { ...item, enabled: !item.enabled } : item)))}
                    >
                      <span />
                    </button>
                    <button
                      type="button"
                      className="icon-btn icon-btn-sm"
                      aria-label={`删除闹钟 ${alarm.time}`}
                      title="删除闹钟"
                      onClick={() => mutateAlarms((list) => list.filter((item) => item.id !== alarm.id))}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                ))}
              </div>
            </section>
          </aside>
        ) : null}
      </div>
    </header>
  );
}

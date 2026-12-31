import { useCallback, useEffect, useRef, useState } from 'react';

function clockText(date) {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

function dateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function useReminders({ settings, settingsReady, updateSettings, notify }) {
  const [now, setNow] = useState(() => new Date());
  const [nextBreakAt, setNextBreakAt] = useState(null);
  const [modal, setModal] = useState(null);
  const initializedRef = useRef(false);
  const triggeredRef = useRef(new Set());
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const updateRef = useRef(updateSettings);
  updateRef.current = updateSettings;
  const notifyRef = useRef(notify);
  notifyRef.current = notify;
  const nextBreakRef = useRef(nextBreakAt);
  nextBreakRef.current = nextBreakAt;
  const modalRef = useRef(modal);
  modalRef.current = modal;

  const enabled = Boolean(settings?.reminder?.enabled);
  const interval = Number(settings?.reminder?.intervalMinutes) || 30;

  useEffect(() => {
    if (!settingsReady) return;
    if (!enabled) {
      setNextBreakAt(null);
      return;
    }
    const intervalMs = interval * 60_000;
    if (!initializedRef.current) {
      initializedRef.current = true;
      const last = Number(settingsRef.current?.reminder?.lastBreakAt);
      if (Number.isFinite(last) && last > 0 && Date.now() < last + intervalMs) {
        setNextBreakAt(last + intervalMs);
      } else {
        setNextBreakAt(Date.now() + intervalMs);
      }
    } else {
      setNextBreakAt(Date.now() + intervalMs);
    }
  }, [settingsReady, enabled, interval]);

  useEffect(() => {
    const present = (nextModal) => {
      modalRef.current = nextModal;
      setModal(nextModal);
    };
    const tick = () => {
      const current = new Date();
      const nowMs = current.getTime();
      setNow(current);
      const currentSettings = settingsRef.current;

      if (
        currentSettings?.reminder?.enabled &&
        nextBreakRef.current &&
        nowMs >= nextBreakRef.current &&
        !modalRef.current
      ) {
        nextBreakRef.current = null;
        setNextBreakAt(null);
        const minutes = currentSettings.reminder.intervalMinutes || 30;
        present({
          kind: 'break',
          intervalMinutes: minutes,
          title: '给眼睛放个小假',
          message: `已经专注于文字 ${minutes} 分钟。起身喝口茶，望向远处 20 秒，让眼睛休息一下吧。`,
        });
        notifyRef.current({
          title: '次日阿茜塔 · 该休息了',
          body: `已专注 ${minutes} 分钟。喝口茶，看看远处，让眼睛休息 20 秒。`,
        });
      }

      if (modalRef.current) return;
      const currentTime = clockText(current);
      const keyDate = dateKey(current);
      for (const alarm of Array.isArray(currentSettings.alarms) ? currentSettings.alarms : []) {
        if (!alarm?.enabled || alarm.time !== currentTime) continue;
        const key = `${alarm.id}|${keyDate}|${alarm.time}`;
        if (triggeredRef.current.has(key)) continue;
        triggeredRef.current.add(key);
        present({
          kind: 'alarm',
          alarm,
          title: `闹钟 · ${alarm.label || '提醒'}`,
          message: `现在是 ${alarm.time}，该停一停了。`,
        });
        notifyRef.current({
          title: `次日阿茜塔闹钟 · ${alarm.label || '提醒'}`,
          body: `现在是 ${alarm.time}。`,
        });
        break;
      }
      // 清理过旧的触发记录，避免长期运行时集合无限增长。
      if (triggeredRef.current.size > 200) {
        const keep = [...triggeredRef.current].slice(-80);
        triggeredRef.current = new Set(keep);
      }
    };
    tick();
    const timer = setInterval(tick, 500);
    return () => clearInterval(timer);
  }, []);

  const finishBreak = useCallback(() => {
    const stamp = Date.now();
    modalRef.current = null;
    setModal(null);
    const current = settingsRef.current;
    const minutes = Number(current?.reminder?.intervalMinutes) || 30;
    setNextBreakAt(stamp + minutes * 60_000);
    updateRef.current({ reminder: { ...current.reminder, lastBreakAt: stamp } });
  }, []);

  const snoozeBreak = useCallback(() => {
    modalRef.current = null;
    setModal(null);
    setNextBreakAt(Date.now() + 5 * 60_000);
  }, []);

  const dismissModal = useCallback(() => {
    modalRef.current = null;
    setModal(null);
  }, []);

  const testBreak = useCallback(() => {
    const current = settingsRef.current;
    const minutes = Number(current?.reminder?.intervalMinutes) || 30;
    const nextModal = {
      kind: 'break',
      intervalMinutes: minutes,
      test: true,
      title: '休息提醒预览',
      message: '到休息时间了。起身喝口茶，望向远处 20 秒，让眼睛休息一下吧。',
    };
    modalRef.current = nextModal;
    setModal(nextModal);
    notifyRef.current({ title: '次日阿茜塔 · 休息提醒', body: '喝口茶，看看远处，让眼睛休息 20 秒。' });
  }, []);

  const remainingMs = nextBreakAt ? Math.max(0, nextBreakAt - now.getTime()) : null;
  return { now, nextBreakAt, remainingMs, modal, finishBreak, snoozeBreak, dismissModal, testBreak };
}

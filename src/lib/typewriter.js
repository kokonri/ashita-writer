/**
 * 打字机音效：使用 Web Audio 现场合成，不依赖外部音频文件。
 * 只有写作台正文的键盘输入才会调用。
 */

let audioContext = null;
let noiseBuffer = null;

function clampVolume(value) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.min(1, Math.max(0, number)) : 0.55;
}

/**
 * 音量到主增益的映射。旧版在 55% 时实际只有约 0.26 的主增益，听起来过轻；
 * 现在采用带压缩保护的非线性映射，默认 55% 约为 0.65，并保留 0% 完全静音。
 */
export function masterGainForVolume(volume = 0.55) {
  const level = clampVolume(volume);
  return level <= 0 ? 0 : 0.98 * (level ** 0.7);
}

function getAudioContext() {
  if (typeof window === 'undefined') return null;
  const Context = window.AudioContext || window.webkitAudioContext;
  if (!Context) return null;
  if (!audioContext) {
    try {
      audioContext = new Context({ latencyHint: 'interactive' });
    } catch {
      audioContext = new Context();
    }
  }
  if (audioContext.state === 'suspended') audioContext.resume().catch(() => {});
  return audioContext;
}

function getNoiseBuffer(context) {
  if (noiseBuffer && noiseBuffer.sampleRate === context.sampleRate) return noiseBuffer;
  const length = Math.max(1, Math.floor(context.sampleRate * 0.08));
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
  noiseBuffer = buffer;
  return buffer;
}

/**
 * 判断一次键盘事件是否应该发出打字机声以及用哪种声音。
 * 返回值：key / space / enter / backspace，或 null（不发声）。
 */
export function classifyTypewriterKey(event) {
  if (!event || event.ctrlKey || event.metaKey || event.altKey || event.repeat) return null;
  const key = event.key;
  if (key === ' ' || key === 'Spacebar') return 'space';
  if (key === 'Enter') return 'enter';
  if (key === 'Backspace') return 'backspace';
  // 中文输入法组合期间，浏览器通常把按键报告为 Process / Unidentified。
  if (key === 'Process' || key === 'Unidentified') return 'key';
  if (typeof key === 'string' && Array.from(key).length === 1) return 'key';
  return null;
}

function scheduleNoise(context, master, at, duration, frequency, q, gainPeak) {
  const source = context.createBufferSource();
  source.buffer = getNoiseBuffer(context);
  const filter = context.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(frequency, at);
  filter.Q.setValueAtTime(q, at);
  const gain = context.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, gainPeak), at + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
  source.connect(filter).connect(gain).connect(master);
  source.start(at);
  source.stop(at + duration + 0.02);
}

function scheduleTone(context, master, at, options) {
  const {
    type = 'sine',
    frequency,
    endFrequency = frequency,
    duration,
    gainPeak,
    startDelay = 0,
  } = options;
  const oscillator = context.createOscillator();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, at + startDelay);
  if (endFrequency !== frequency) {
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, endFrequency), at + startDelay + duration);
  }
  const gain = context.createGain();
  const start = at + startDelay;
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, gainPeak), start + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  oscillator.connect(gain).connect(master);
  oscillator.start(start);
  oscillator.stop(start + duration + 0.03);
}

/**
 * 播放一次打字机声音。kind: key / space / enter / backspace。
 * 返回 true 表示已调度播放。
 */
export function playTypewriterClick(kind = 'key', volume = 0.55) {
  const level = clampVolume(volume);
  if (level <= 0) return false;
  const context = getAudioContext();
  if (!context) return false;

  const now = context.currentTime + 0.005;
  const master = context.createGain();
  master.gain.setValueAtTime(masterGainForVolume(level), now);
  // 多层次的敲击在同时叠加时可能超过满刻度；这里只做接近满刻度时的峰值限幅，
  // 不压低整体响度（阈值 -2dB、20:1），避免把用户想要的敲击声又压回去。
  const compressor = context.createDynamicsCompressor();
  compressor.threshold.value = -2;
  compressor.knee.value = 4;
  compressor.ratio.value = 20;
  compressor.attack.value = 0.001;
  compressor.release.value = 0.08;
  master.connect(compressor);
  compressor.connect(context.destination);
  const pitch = 0.94 + Math.random() * 0.12;

  if (kind === 'space') {
    scheduleNoise(context, master, now, 0.055, 1350 * pitch, 1.2, 0.75);
    scheduleTone(context, master, now, { type: 'triangle', frequency: 118 * pitch, endFrequency: 76, duration: 0.075, gainPeak: 0.78 });
    return true;
  }

  if (kind === 'backspace') {
    scheduleNoise(context, master, now, 0.04, 1450 * pitch, 1.5, 0.58);
    scheduleTone(context, master, now, { type: 'triangle', frequency: 142 * pitch, endFrequency: 88, duration: 0.05, gainPeak: 0.55 });
    return true;
  }

  // 普通字母/汉字/标点：金属拨杆的清脆敲击 + 下方木质回弹。
  scheduleNoise(context, master, now, 0.042, 2350 * pitch, 1.9, 0.8);
  scheduleTone(context, master, now, { type: 'triangle', frequency: 185 * pitch, endFrequency: 112, duration: 0.05, gainPeak: 0.72 });
  scheduleTone(context, master, now, { type: 'sine', frequency: 3250 * pitch, duration: 0.026, gainPeak: 0.16 });

  if (kind === 'enter') {
    // 回车：滑动架子声 + 一声温柔的打字机铃。
    scheduleNoise(context, master, now + 0.02, 0.09, 900 * pitch, 0.9, 0.26);
    scheduleTone(context, master, now + 0.035, { type: 'sine', frequency: 1760, duration: 0.24, gainPeak: 0.2 });
    scheduleTone(context, master, now + 0.035, { type: 'sine', frequency: 2637, duration: 0.19, gainPeak: 0.12 });
  }
  return true;
}

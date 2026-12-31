/**
 * 本地“快读”归纳：不调用任何外部服务，直接在正文中做抽取式整理。
 * 它的优点是零成本、离线可用、结果可回查；局限是无法像大模型那样跨段复述与补全。
 */

import { excerpt } from './text.js';

const HAN = '\\p{Script=Han}';
const NOT_MENTIONED = '未提及';

function normalize(text) {
  return String(text ?? '').replace(/\r\n?/g, '\n');
}

export function splitSentences(text) {
  const sentences = [];
  for (const block of normalize(text).split(/\n+/)) {
    const cleaned = block.replace(/^[\s\u3000]+/, '').trim();
    if (!cleaned) continue;
    const matches = cleaned.match(/[^。！？!?…]+(?:[。！？!?…]+[”’」』"]*|$)/g) ?? [];
    for (const raw of matches) {
      const sentence = raw.trim();
      if (sentence && /[\p{L}\p{N}]/u.test(sentence)) sentences.push(sentence);
    }
  }
  return sentences;
}

function countOccurrences(text, needle) {
  if (!needle) return 0;
  return text.split(needle).length - 1;
}

function uniqueBy(list, keyFn) {
  const seen = new Set();
  const result = [];
  for (const item of list) {
    const key = keyFn(item);
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(item);
  }
  return result;
}

/* -------------------------------------------------------------------------- */
/*                                  剧情归纳                                  */
/* -------------------------------------------------------------------------- */

const PLOT_CUES =
  /却|但|忽然|突然|发现|得知|决定|终于|原来|真相|秘密|必须|将要|即将|出现|离开|抵达|遇见|遇到|死去|死了|杀|消失|失踪|背叛|约定|誓言|追|逃|战|爆|崩塌|觉醒|选择|拒绝|答应|告诉|揭开|逼近|降临|燃烧|熄灭|醒来|想起|记起|明白|意识到/g;
const THREAD_CUES = /似乎|好像|不知|究竟|到底|为什么|秘密|谜|伏笔|预示|还未|尚未|失踪|下落不明|未曾|隐隐|仿佛|仍未|无人知晓|没有人知道/;

function scorePlotSentence(sentence, index, total, bonusNames = []) {
  let score = 0;
  const length = Array.from(sentence).length;
  if (length >= 12 && length <= 80) score += 1.5;
  else if (length > 130) score -= 1.5;
  const cues = sentence.match(PLOT_CUES);
  if (cues) score += Math.min(4, cues.length) * 1.2;
  for (const name of bonusNames) if (sentence.includes(name)) score += 0.8;
  if (index === 0) score += 0.5;
  if (index === total - 1) score += 0.6;
  if (THREAD_CUES.test(sentence)) score += 0.8;
  return score;
}

function topPlotSentences(sentences, count, bonusNames = []) {
  const indexed = sentences.map((sentence, index) => ({
    sentence,
    index,
    score: scorePlotSentence(sentence, index, sentences.length, bonusNames),
  }));
  return indexed
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, count)
    .sort((a, b) => a.index - b.index);
}

function localPlot(chapters, allText) {
  const sections = chapters
    .filter((chapter) => String(chapter.content ?? '').trim())
    .map((chapter) => {
      const sentences = splitSentences(chapter.content);
      return { label: chapter.label, sentences };
    });
  const beats = sections.map(({ label, sentences }) => {
    const top = topPlotSentences(sentences, 2);
    const summary = top.length
      ? top.map((item) => excerpt(item.sentence, 95)).join(' ')
      : excerpt(sentences[0] ?? '', 150) || '本章尚未展开具体情节。';
    return { chapter: label, summary };
  });

  const allSentences = sections.flatMap((section) => section.sentences);
  const lead = topPlotSentences(allSentences, 4)
    .map((item) => excerpt(item.sentence, 82))
    .join('；');
  const overview = beats.length
    ? `从已写下的 ${beats.length} 章来看，关键情节依次落在这些句子上：${lead || '正文尚短，暂未形成清晰主线。'}`
    : '';

  const threadCandidates = allSentences
    .filter((sentence) => THREAD_CUES.test(sentence) || /[？?]$/.test(sentence))
    .sort((a, b) => {
      const aScore = (THREAD_CUES.test(a) ? 2 : 0) + (a.includes('失踪') || a.includes('秘密') ? 1 : 0);
      const bScore = (THREAD_CUES.test(b) ? 2 : 0) + (b.includes('失踪') || b.includes('秘密') ? 1 : 0);
      return bScore - aScore;
    });
  const threads = uniqueBy(threadCandidates, (s) => s)
    .slice(0, 5)
    .map((sentence) => excerpt(sentence, 96));

  return { overview, beats, threads };
}

/* -------------------------------------------------------------------------- */
/*                                  角色档案                                  */
/* -------------------------------------------------------------------------- */

const GENERIC_PEOPLE = new Set([
  '他们', '她们', '我们', '你们', '众人', '有人', '那人', '这人', '对方', '自己', '大家',
  '少年', '少女', '男人', '女人', '老人', '老者', '青年', '孩子', '男孩', '女孩', '先生',
  '小姐', '夫人', '姑娘', '公子', '掌柜', '老板', '医生', '老师', '师父', '师兄', '师姐',
  '师弟', '师妹', '陛下', '殿下', '将军', '大人', '父亲', '母亲', '哥哥', '姐姐', '弟弟',
  '妹妹', '一个', '一名', '一位', '两人', '三人', '来人', '旁人', '听众', '观众', '黑影',
  '声音', '这位', '那位', '几位', '二人', '三人', '此人', '那人', '有人', '无人', '什么人',
  '守夜人', '摆渡人', '医师', '药师', '学徒', '侍女', '侍卫', '士兵', '船长', '船夫', '水手',
  '国王', '女王', '皇帝', '皇后', '王子', '公主', '骑士', '剑士', '法师', '巫师', '猎人',
  '刺客', '盗贼', '商人', '铁匠', '农民', '渔夫', '书生', '道士', '和尚', '修士', '祭司',
  '族长', '城主', '领主', '侦探', '警察', '学生', '教师', '教授', '律师', '记者', '作家',
]);

const NAME_SUFFIX_BLOCK = /(?:的人|的的|们|者|员|师|人|家|客|们)$/;
const LATIN_STOP = new Set([
  'The', 'This', 'That', 'They', 'There', 'These', 'Those', 'When', 'Where', 'What', 'Why',
  'How', 'She', 'Her', 'His', 'Him', 'And', 'But', 'For', 'Not', 'Was', 'Were', 'Are', 'Had',
  'Has', 'Have', 'You', 'Your', 'Chapter', 'Part', 'Book', 'Then', 'With', 'From', 'Into',
]);

function cleanPersonCandidate(raw) {
  let name = String(raw ?? '').trim();
  while (/[的地得]$/.test(name)) name = name.slice(0, -1);
  return name;
}

function looksLikePersonName(name) {
  if (!name) return false;
  if (/^\p{Script=Han}+$/u.test(name)) {
    const length = Array.from(name).length;
    if (length < 2 || length > 4) return false;
    if (GENERIC_PEOPLE.has(name)) return false;
    if (NAME_SUFFIX_BLOCK.test(name)) return false;
    if (/[的了着过说问道答喊叫笑叹们的没已有还也就又却把将被向对给正不很太最更再只才刚在是这那哪谁什么怎遍种张条头群些个位名为会经曾来信]/.test(name)) {
      return false;
    }
    if (/^[一两三四五六七八九十百千万每各某众诸任何其该此几]/.test(name)) return false;
    return true;
  }
  if (/^[A-Z][a-z]{2,}(?: [A-Z][a-z]{2,})?$/.test(name)) {
    if (LATIN_STOP.has(name)) return false;
    return true;
  }
  return false;
}

function discoverCharacterNames(text) {
  const stats = new Map();
  const add = (raw, kind, index) => {
    const name = cleanPersonCandidate(raw);
    if (!looksLikePersonName(name)) return;
    if (!stats.has(name)) {
      stats.set(name, { name, speakers: 0, explicit: 0, honorific: 0, latin: 0, firstIndex: index });
    }
    const item = stats.get(name);
    if (kind === 'speaker') item.speakers += 1;
    if (kind === 'explicit') item.explicit += 1;
    if (kind === 'honorific') item.honorific += 1;
    if (kind === 'latin') item.latin += 1;
  };

  const speech =
    new RegExp(
      `(${HAN}{2,4})(?:低声|轻声|冷冷地|淡淡地|缓缓|忽然|突然|笑着|沉声|怒声|开口|回答|嘀咕|嘟囔|皱眉|挑眉)?(?:说道|问道|答道|叫道|喊道|喝道|笑道|回答|说|道|问|答|喊|叫|叹|笑)`,
      'gu',
    );
  for (const match of text.matchAll(speech)) add(match[1], 'speaker', match.index ?? 0);

  const explicit = new RegExp(
    `(?:名叫|叫做|名字是|名字叫|名为|化名|自称)(${HAN}{2,4})`,
    'gu',
  );
  for (const match of text.matchAll(explicit)) add(match[1], 'explicit', match.index ?? 0);

  const honorific = new RegExp(
    `(${HAN}{2,4})(?:大人|殿下|先生|小姐|将军|陛下|师父|师兄|师姐|掌柜|医生|教授|队长|团长|船长)`,
    'gu',
  );
  for (const match of text.matchAll(honorific)) add(match[1], 'honorific', match.index ?? 0);

  const latinSpeech = /\b([A-Z][a-z]{2,})\s+(?:said|asked|replied|whispered|shouted|called|murmured)\b/gu;
  for (const match of text.matchAll(latinSpeech)) add(match[1], 'speaker', match.index ?? 0);

  const latin =
    /\b([A-Z][a-z]{2,}(?:\s+[A-Z][a-z]{2,})?)\b/gu;
  for (const match of text.matchAll(latin)) add(match[1], 'latin', match.index ?? 0);

  const candidates = [];
  for (const item of stats.values()) {
    const total = countOccurrences(text, item.name);
    if (total === 0) continue;
    // 本地模式只收录能确认在“说话/被称呼”的姓名；仅凭“名为”容易把怪物、法术误当人物。
    const qualified =
      item.speakers > 0 ||
      item.honorific > 0 ||
      (item.latin > 0 && total >= 2 && /^[A-Z]/.test(item.name));
    if (!qualified) continue;
    candidates.push({
      ...item,
      total,
      score: item.speakers * 3 + item.honorific * 3 + item.explicit * 2 + item.latin * 1.2 + Math.min(total, 8) * 0.45,
    });
  }

  const sorted = candidates.sort((a, b) => b.score - a.score || a.firstIndex - b.firstIndex);
  const pruned = sorted.filter(
    (item) =>
      !sorted.some(
        (other) =>
          other !== item &&
          other.name.length > item.name.length &&
          other.name.includes(item.name) &&
          other.score >= item.score,
      ),
  );
  return pruned.slice(0, 8).map((item) => item.name);
}

function contextAroundName(sentences, name) {
  const ownIndices = [];
  sentences.forEach((sentence, index) => {
    if (sentence.includes(name)) ownIndices.push(index);
  });
  const own = ownIndices.map((index) => sentences[index]);
  const contextIndices = new Set();
  ownIndices.slice(0, 28).forEach((index, order) => {
    if (order === 0 && index > 0) contextIndices.add(index - 1);
    contextIndices.add(index);
    if (index + 1 < sentences.length) contextIndices.add(index + 1);
  });
  ownIndices.slice(0, 28).forEach((index) => {
    if (index + 2 < sentences.length) contextIndices.add(index + 2);
  });
  const context = [...contextIndices].sort((a, b) => a - b).map((index) => sentences[index]);
  return { own, context };
}

function findInOrder(lists, regexes, transform = (match) => match[1]) {
  for (const list of lists) {
    for (const sentence of list) {
      for (const regex of regexes) {
        const match = sentence.match(regex);
        if (match) return transform(match);
      }
    }
  }
  return null;
}

const AGE_WORD = '[0-9]{1,3}|[零〇一二两三四五六七八九十百]+';
const AGE_PATTERNS = [
  new RegExp(`(?:年龄|年纪)[：:是为]?\\s*(${AGE_WORD})\\s*岁?`, 'u'),
  new RegExp(`(${AGE_WORD})\\s*岁`, 'u'),
];

const RACE_TERMS = [
  ['半精灵', /半精灵/], ['半兽人', /半兽人/], ['半妖', /半妖/], ['半神', /半神/],
  ['吸血鬼', /吸血鬼/], ['狼人', /狼人/], ['鲛人', /鲛人/], ['亡灵', /亡灵|不死族|尸族/],
  ['精灵', /精灵/], ['矮人', /矮人/], ['兽人', /兽人/], ['龙族', /龙族/], ['人族', /人族/],
  ['妖族', /妖族|妖精/], ['魔族', /魔族/], ['神族', /神族|神裔/], ['鬼族', /鬼族/],
  ['灵族', /灵族|灯灵|器灵/], ['血族', /血族/], ['羽族', /羽族|羽人/], ['人类', /人类/],
];

const OCCUPATIONS = [
  '赏金猎人', '炼金术士', '驯兽师', '占星师', '守夜人', '摆渡人', '渡口巡守', '巡守', '捕快', '衙役',
  '医师', '药师', '大夫', '医者', '船夫', '水手', '船长', '守卫', '侍卫', '骑士', '将军', '士兵',
  '剑士', '剑客', '刺客', '盗贼', '猎人', '佣兵', '冒险者', '魔法师', '法师', '巫师', '女巫', '祭司',
  '神官', '修女', '修士', '道士', '和尚', '僧人', '学生', '教师', '老师', '教授', '医生', '护士', '侦探',
  '警察', '律师', '记者', '作家', '画家', '工程师', '研究员', '商人', '掌柜', '老板', '铁匠', '农民', '渔夫',
  '侍女', '仆人', '厨师', '公主', '王子', '国王', '女王', '皇帝', '皇后', '贵族', '领主', '城主', '村长',
  '族长', '符师', '阵法师', '丹师', '灵厨', '机关师', '守墓人', '图书管理员',
].sort((a, b) => b.length - a.length);

function inferAge(own, context) {
  const value = findInOrder([own, context], AGE_PATTERNS, (match) => match[1]);
  if (!value) return NOT_MENTIONED;
  return /岁$/.test(value) ? value : `${value}岁`;
}

function inferGender(own, context) {
  const explicit = findInOrder([own, context], [/性别[：:是为]?\s*(男|女)/u]);
  if (explicit) return explicit;
  const maleNouns = /少年|男子|男人|男孩|青年|公子|先生|父亲|兄长|哥哥|弟弟|儿子|男童|少年郎/g;
  const femaleNouns = /少女|女子|女人|女孩|姑娘|小姐|公主|母亲|姐姐|妹妹|女儿|女童|老妇/g;
  const malePronouns = /(?<![其吉非])他(?!人|们|乡|处)/g;
  const femalePronouns = /她(?!们)/g;
  let male = 0;
  let female = 0;
  for (const sentence of own) {
    male += (sentence.match(maleNouns)?.length ?? 0) * 2 + (sentence.match(malePronouns)?.length ?? 0);
    female += (sentence.match(femaleNouns)?.length ?? 0) * 2 + (sentence.match(femalePronouns)?.length ?? 0);
  }
  if (male === female) {
    for (const sentence of context) {
      male += (sentence.match(maleNouns)?.length ?? 0) * 2 + (sentence.match(malePronouns)?.length ?? 0) * 0.5;
      female += (sentence.match(femaleNouns)?.length ?? 0) * 2 + (sentence.match(femalePronouns)?.length ?? 0) * 0.5;
    }
  }
  if (male > female) return '男';
  if (female > male) return '女';
  return NOT_MENTIONED;
}

function inferRace(own, context) {
  const explicit = findInOrder([own, context], [new RegExp(`(?:种族|族属)[：:是为]?\\s*(${HAN}{2,6})`, 'u')]);
  if (explicit) return explicit.replace(/族$/, '族');
  const joined = [...own, ...context].join(' ');
  let best = null;
  let bestIndex = Number.POSITIVE_INFINITY;
  for (const [label, pattern] of RACE_TERMS) {
    const match = pattern.exec(joined);
    if (match && match.index < bestIndex) {
      best = label === '人族' ? '人类' : label;
      bestIndex = match.index;
    }
    pattern.lastIndex = 0;
  }
  return best ?? NOT_MENTIONED;
}

function inferOccupation(own, context) {
  for (const list of [own, context]) {
    for (const sentence of list) {
      let earliest = null;
      let earliestIndex = Number.POSITIVE_INFINITY;
      for (const occupation of OCCUPATIONS) {
        const index = sentence.indexOf(occupation);
        if (index >= 0 && index < earliestIndex) {
          earliest = occupation;
          earliestIndex = index;
        }
      }
      if (earliest) return earliest;
    }
  }
  return NOT_MENTIONED;
}

const VISUAL_CUES =
  /眼眸|眼睛|眸子|瞳孔|发梢|长发|短发|银发|黑发|白发|皮肤|面容|脸庞|眉眼|眉头|眉尾|嘴唇|唇角|嘴角|身材|高挑|瘦削|清瘦|苍白|长衫|白袍|黑袍|白衣|玄衣|裙|戴着|披着|穿着|身形|肩膀|指尖|薄茧|疤痕|旧疤|泪痣/g;
const ACTION_CUES =
  /成为|接过|接下|继承|离开|来到|抵达|遇见|遇到|发现|决定|加入|背叛|救下|救了|杀死|死去|失去|寻找|追查|调查|保护|守护|逃|击败|立誓|承诺|来自|曾是|曾经|为了|查清|查明|独自|踏上|启程|返回|回到/g;

function visualScore(sentence) {
  return sentence.match(VISUAL_CUES)?.length ?? 0;
}

function actionScore(sentence) {
  return sentence.match(ACTION_CUES)?.length ?? 0;
}

function sentenceBelongsToCharacter(sentence, name, gender, allNames) {
  if (allNames.some((other) => other !== name && sentence.includes(other))) return false;
  if (gender === '男') return sentence.includes('他') && !sentence.includes('她');
  if (gender === '女') return sentence.includes('她') && !sentence.includes('他');
  return false;
}

function inferAppearance(own, context, gender, name, allNames) {
  let best = null;
  let bestScore = 0;
  for (const sentence of own) {
    const visuals = visualScore(sentence);
    if (visuals === 0) continue;
    const subject = sentence.indexOf(name) >= 0 && sentence.indexOf(name) <= 8;
    const pronounOwner = sentenceBelongsToCharacter(sentence, name, gender, allNames);
    if (!subject && !pronounOwner) continue;
    const score = visuals + (subject ? 1.5 : 0) + (pronounOwner && gender !== '未提及' ? 1 : 0);
    if (score > bestScore) {
      best = sentence;
      bestScore = score;
    }
  }
  if (best) return excerpt(best, 108);
  for (const sentence of context) {
    const visuals = visualScore(sentence);
    if (visuals === 0) continue;
    if (!sentenceBelongsToCharacter(sentence, name, gender, allNames)) continue;
    const score = visuals + (gender !== '未提及' ? 1 : 0);
    if (score > bestScore) {
      best = sentence;
      bestScore = score;
    }
  }
  return best ? excerpt(best, 108) : NOT_MENTIONED;
}

function inferExperience(own, context, appearanceSentence, gender, name, allNames) {
  let best = null;
  let bestScore = -1;
  const candidates = [
    ...own.map((sentence) => ({ sentence, own: true })),
    ...context
      .filter((sentence) => sentenceBelongsToCharacter(sentence, name, gender, allNames))
      .map((sentence) => ({ sentence, own: false })),
  ];
  for (const { sentence, own: fromOwn } of candidates) {
    const cues = actionScore(sentence);
    if (cues === 0) continue;
    let score = cues * 2 + (sentence.length >= 14 && sentence.length <= 110 ? 1 : 0) + (fromOwn ? 0.6 : 0);
    if (excerpt(sentence, 108) === appearanceSentence) score -= 2.5;
    if (score > bestScore) {
      best = sentence;
      bestScore = score;
    }
  }
  return best ? excerpt(best, 86) : NOT_MENTIONED;
}

function localCharacters(text) {
  const sentences = splitSentences(text);
  const names = discoverCharacterNames(text);
  const characters = names.map((name) => {
    const { own, context } = contextAroundName(sentences, name);
    const gender = inferGender(own, context);
    const appearance = inferAppearance(own, context, gender, name, names);
    return {
      name,
      age: inferAge(own, context),
      gender,
      race: inferRace(own, context),
      occupation: inferOccupation(own, context),
      appearance,
      experience: inferExperience(own, context, appearance, gender, name, names),
    };
  });
  return { characters };
}

/* -------------------------------------------------------------------------- */
/*                                  世界观档案                                 */
/* -------------------------------------------------------------------------- */

const LEADING_CONTEXT_TOKENS = [
  '他们来到了', '她们来到了', '我们来到了', '他们抵达了', '她们抵达了', '人们来到', '众人来到',
  '坐落着', '坐落于', '坐落在', '诞生于', '建立于', '兴起于', '覆盖着', '延伸至', '一直到',
  '连接着', '毗邻', '邻近', '紧邻', '背靠', '面向', '环绕着', '环绕', '流向', '注入', '汇入',
  '流入', '地处', '处在', '不像', '好像', '如同', '仿佛', '犹如', '像是', '生于', '缩进',
  '沿着', '顺着', '经过', '靠近', '临近', '横贯', '横穿', '直达', '通向', '流经', '通向',
  '逃往', '奔向', '来自', '位于', '存在于', '抵达了', '抵达', '来到了', '来到', '到达',
  '离开了', '离开', '进入了', '进入', '穿过了', '穿过', '越过了', '越过', '统治着', '俯瞰着',
  '统治', '俯瞰', '望向', '望着', '传说中', '传说', '据说', '传闻', '古老', '遥远', '神秘',
  '辽阔', '无垠', '无尽', '茫茫', '绵延', '横跨', '贯穿', '连接', '包括', '拥有', '出现',
  '记载', '听说', '整个', '所有', '这片', '那片', '这座', '那座', '这个', '那个', '一个',
  '一条', '一座', '一片', '一种', '一道', '一种', '北方', '南方', '东方', '西方', '中央',
  '北部', '南部', '东部', '西部', '中部', '新', '旧', '异', '这片', '那片', '附近', '远处',
  '他们', '她们', '我们', '你们', '众人', '一行人', '主角', '少年', '少女', '男人', '女人',
  '老人', '船队', '车队', '军队', '商队', '世间', '世上', '天下', '如今', '当时', '曾经',
  '还有', '以及', '其中', '此外', '只见', '不是', '就是', '而是', '便是', '则是', '这是',
  '又是', '成了', '成为',
  '建立了', '建立', '形成了', '形成', '称作', '称为', '叫做', '叫作', '名为', '名叫',
  '被', '将', '把', '在', '到', '从', '向', '往', '是', '有', '这', '那', '一', '个', '片',
  '座', '条', '又', '还', '也', '都', '和', '与', '及', '对', '之', '其', '由', '为', '于',
].sort((a, b) => b.length - a.length);

const GENERIC_PLACE_BASES = new Set([
  '这', '那', '该', '此', '本', '各', '全', '某', '一', '每', '这片', '那片', '整个', '所有',
  '未知', '神秘', '古老', '遥远', '辽阔', '无垠', '无尽', '新', '旧', '异', '现实', '虚拟',
  '美丽', '美丽新', '更大', '另外', '不同于', '这样的', '那样的', '所谓的', '另一个', '他国',
  '本国', '邻国', '敌国', '大国', '小国', '诸国', '万国', '全国', '我国', '帝国', '王国',
  '公国', '联邦', '共和国', '汗国', '城邦', '王朝', '王国里', '世界', '位面', '界域',
  '寻常', '普通', '巨大', '小小', '远处', '近处', '眼前', '四周', '周围', '任何', '其他',
  '别的', '不同', '许多', '很多', '几个', '一座', '一条', '一片',
]);

function cleanPlaceBase(raw) {
  let base = String(raw ?? '').trim();
  let changed = true;
  let guard = 0;
  while (changed && guard < 10) {
    changed = false;
    guard += 1;
    if (base.includes('的')) {
      const tail = base.split('的').pop();
      if (tail && Array.from(tail).length >= 2) {
        base = tail;
        changed = true;
        continue;
      }
    }
    for (const token of LEADING_CONTEXT_TOKENS) {
      const remaining = Array.from(base).length - Array.from(token).length;
      const canStrip = Array.from(token).length >= 2 ? remaining >= 0 : remaining >= 2;
      if (base.startsWith(token) && canStrip) {
        base = base.slice(token.length);
        changed = true;
        break;
      }
    }
  }
  return base;
}

function collectPlaces(text, suffixes, limit = 7) {
  const sortedSuffixes = [...suffixes].sort((a, b) => b.length - a.length);
  const pattern = new RegExp(`(${HAN}{2,8}?)(${sortedSuffixes.join('|')})`, 'gu');
  const map = new Map();
  for (const match of text.matchAll(pattern)) {
    const suffix = match[2];
    const raw = match[1];
    const base = cleanPlaceBase(raw);
    const baseLength = Array.from(base).length;
    if (baseLength < 2 || baseLength > 5) continue;
    if (GENERIC_PLACE_BASES.has(base) || GENERIC_PLACE_BASES.has(base + suffix)) continue;
    if (!/^\p{Script=Han}+$/u.test(base)) continue;
    if (/[的了是在到有和与及这那哪谁什么比像似于就连也都还很更最太才又将被向从而却但因所以沿着经]/.test(base)) continue;
    const name = `${base}${suffix}`;
    if (!map.has(name)) {
      const approxStart = (match.index ?? 0) + raw.length - base.length;
      map.set(name, { name, count: 0, firstIndex: approxStart });
    }
    map.get(name).count += 1;
  }
  return [...map.values()]
    .sort((a, b) => b.count - a.count || a.firstIndex - b.firstIndex)
    .slice(0, limit)
    .sort((a, b) => a.firstIndex - b.firstIndex)
    .map((item) => item.name);
}

function findWorldName(text) {
  const direct = text.match(
    /(?:世界|位面)(?:的)?(?:名称|名字|名)(?:是|为|叫)[：:\s]*[“"「《]?([\p{Script=Han}A-Za-z]{2,8})|(?:世界|位面)(?:名为|叫做|叫作|称为)[：:\s]*[“"「《]?([\p{Script=Han}A-Za-z]{2,8})/u,
  );
  if (direct) {
    const raw = direct[1] ?? direct[2] ?? '';
    const base = cleanPlaceBase(raw).replace(/(?:世界|位面|界域)$/u, '');
    if (Array.from(base).length >= 2 && !GENERIC_PLACE_BASES.has(base)) return `${base}世界`;
  }
  const namedWorld = text.match(new RegExp(`名为[“"「《]?(${HAN}{2,6})[”"」》]?的(?:世界|位面)`, 'u'));
  if (namedWorld) {
    const base = cleanPlaceBase(namedWorld[1]);
    if (Array.from(base).length >= 2 && !GENERIC_PLACE_BASES.has(base)) return `${base}世界`;
  }
  const places = collectPlaces(text, ['世界', '位面', '界域'], 3);
  return places.length > 0 ? places[0] : NOT_MENTIONED;
}

function localWorld(text) {
  const worldName = findWorldName(text);
  const continents = collectPlaces(text, ['大陆', '洲'], 6);
  const countries = collectPlaces(
    text,
    ['帝国', '王国', '公国', '联邦', '共和国', '汗国', '城邦', '王朝', '国'],
    7,
  );
  const geography = collectPlaces(
    text,
    [
      '山脉', '雪原', '荒原', '平原', '高原', '草原', '盆地', '峡谷', '裂谷', '森林', '沙漠',
      '沼泽', '湿地', '群岛', '半岛', '海域', '海', '洋', '湾', '河', '江', '湖', '城', '镇',
      '村', '关', '隘', '渡口', '山', '峰', '岭', '岛',
    ],
    8,
  ).filter(
    (name) =>
      !continents.includes(name) &&
      !countries.some(
        (country) =>
          country !== name &&
          country.startsWith(name) &&
          Array.from(country).length <= Array.from(name).length + 2,
      ),
  );

  const hasWorldName = Boolean(worldName) && worldName !== NOT_MENTIONED;
  if (!hasWorldName && continents.length === 0 && countries.length === 0 && geography.length === 0) {
    return { worldName: NOT_MENTIONED, continents, countries, geography, summary: '正文中尚未形成明确的世界观描述。' };
  }
  const parts = [];
  parts.push(hasWorldName ? `故事发生在「${worldName}」` : '故事发生在一个尚未点名的世界');
  if (continents.length) parts.push(`已提及的大陆有${continents.join('、')}`);
  if (countries.length) parts.push(`国家与势力包括${countries.join('、')}`);
  if (geography.length) parts.push(`主要地理环境有${geography.join('、')}`);
  return {
    worldName,
    continents,
    countries,
    geography,
    summary: `${parts.join('；')}。`,
  };
}

/* -------------------------------------------------------------------------- */
/*                                怪物与法术档案                               */
/* -------------------------------------------------------------------------- */

function passageAroundName(sentences, name, after = 3) {
  const first = sentences.findIndex((sentence) => sentence.includes(name));
  if (first < 0) return sentences.slice(0, Math.min(3, sentences.length));
  const slice = sentences.slice(first, Math.min(sentences.length, first + after + 1));
  return uniqueBy(slice, (sentence) => sentence);
}

const MONSTER_GENERICS = new Set([
  '怪物', '妖兽', '魔兽', '凶兽', '异兽', '魔物', '妖怪', '灵兽', '鬼物', '邪祟', '妖物',
  '野兽', '猛兽', '虫兽', '精怪', '鬼怪', '妖魔', '恶魔', '魔头', '妖精', '山精', '水怪',
  '龙族', '妖族', '魔族', '兽族', '鬼族', '灵族', '神兽', '仙兽', '圣兽', '巨兽', '异种',
  '这种怪物', '那种怪物', '一种怪物', '海中巨兽', '深海巨兽', '无名怪物',
]);

const MONSTER_CLEAN_TOKENS = [
  '一只', '一头', '一条', '一群', '这种', '那种', '一种', '那只', '这只',
  '巨大的', '庞大的', '可怕的', '恐怖的', '传说中的', '古老的', '黑色的', '白色的', '成年的',
  '幼年的', '名为', '叫做', '叫作', '被称为', '称作', '发现', '看见', '遇到', '出现', '有',
  '的', '了', '在', '是', '这', '那', '一',
].sort((a, b) => b.length - a.length);

function cleanMonsterBase(raw) {
  let base = String(raw ?? '').trim();
  if (base.includes('的')) {
    const tail = base.split('的').pop();
    if (tail) base = tail;
  }
  let changed = true;
  let guard = 0;
  while (changed && guard < 6) {
    changed = false;
    guard += 1;
    for (const token of MONSTER_CLEAN_TOKENS) {
      if (base.startsWith(token) && Array.from(base).length - Array.from(token).length >= 1) {
        base = base.slice(token.length);
        changed = true;
        break;
      }
    }
  }
  return base;
}

function isValidMonsterName(name) {
  const length = Array.from(name).length;
  if (length < 2 || length > 5) return false;
  if (MONSTER_GENERICS.has(name)) return false;
  if (/(?:怪物|妖兽|魔兽|凶兽|异兽|魔物|妖怪|灵兽|鬼物|邪祟|异种)$/.test(name) && !['雾魇', '妖魇'].includes(name)) {
    if (/的/.test(name) || Array.from(name).length >= 4) return false;
  }
  if (/^(这|那|哪|一|每|各|某|任|何|其|该|此|什么|怎么|所有|一种|这种|那种)/.test(name)) return false;
  if (/^(种|只|条|头|群|些|个|位|名|坐|来|去|看|听|有|无|不|没)/.test(name)) return false;
  if (/[的了是在有和与及名为叫作叫作]/.test(name)) return false;
  if (/[的了着是在有和与及]$/.test(name)) return false;
  return /^\p{Script=Han}+$/u.test(name);
}

function discoverMonsterNames(text) {
  const map = new Map();
  const add = (rawName, kind, index) => {
    const name = String(rawName ?? '').trim();
    if (!isValidMonsterName(name)) return;
    if (!map.has(name)) map.set(name, { name, explicit: 0, suffix: 0, firstIndex: index });
    const item = map.get(name);
    if (kind === 'explicit') item.explicit += 1;
    else item.suffix += 1;
  };

  const descriptors = '怪物|妖兽|魔兽|凶兽|异兽|魔物|妖怪|灵兽|鬼物|邪祟|异种';
  const explicit = new RegExp(
    `(?:${descriptors})(?:的)?(?:名字|名)?(?:名为|叫做|叫作|被称为|称作|叫)[：:\\s]*[“"「《]?(${HAN}{2,4}?)[”"」》]?(?=[，。！？；：、\\s]|的|属于|是|乃|为|生|栖|盘|居|常|以|会|能|有|一种|这类|$)` ,
    'gu',
  );
  for (const match of text.matchAll(explicit)) add(match[1], 'explicit', match.index ?? 0);

  const namedOf = new RegExp(
    `(?:名为|叫做|叫作|被称为|称作)[“"「《]?(${HAN}{2,4}?)[”"」》]?的(?:${descriptors})`,
    'gu',
  );
  for (const match of text.matchAll(namedOf)) add(match[1], 'explicit', match.index ?? 0);

  const suffixPattern = new RegExp(`(${HAN}{2,6})(兽|妖|魔|怪|龙|鬼|精|魇|鲛|魅|魈|狐|鸟|虫)`, 'gu');
  for (const match of text.matchAll(suffixPattern)) {
    const base = cleanMonsterBase(match[1]);
    if (Array.from(base).length < 1 || Array.from(base).length > 4) continue;
    const name = `${base}${match[2]}`;
    add(name, 'suffix', match.index ?? 0);
  }

  return [...map.values()]
    .filter((item) => item.explicit > 0 || item.suffix > 0)
    .sort(
      (a, b) =>
        b.explicit * 3 + b.suffix - (a.explicit * 3 + a.suffix) ||
        a.firstIndex - b.firstIndex,
    )
    .slice(0, 8)
    .map((item) => item.name)
    .sort((a, b) => text.indexOf(a) - text.indexOf(b));
}

function inferMonsterRace(name, passage) {
  const joined = passage.join(' ');
  const explicit = joined.match(new RegExp(`(?:种族|族属|类别|种类)[：:是为]?\\s*(${HAN}{2,6})`, 'u'));
  if (explicit) return explicit[1];
  const terms = [
    ['亡灵', /亡灵|僵尸|尸妖|幽魂|鬼魂|怨灵/],
    ['鲛人', /鲛人/],
    ['龙族', /龙族|巨龙|真龙/],
    ['妖兽', /妖兽/],
    ['魔兽', /魔兽/],
    ['灵兽', /灵兽/],
    ['妖族', /妖族|妖精|妖怪/],
    ['魔族', /魔族|恶魔/],
    ['鬼族', /鬼族|鬼物/],
    ['虫族', /虫族|蛊虫/],
    ['兽类', /野兽|猛兽|异兽|巨兽|凶兽/],
    ['精怪', /精怪|山精/],
  ];
  for (const [label, pattern] of terms) if (pattern.test(joined)) return label;
  if (/鬼|尸|魂/.test(name)) return '亡灵';
  if (/鲛/.test(name)) return '鲛人';
  if (/龙/.test(name)) return '龙族';
  if (/狐|妖|魅/.test(name)) return '妖族';
  if (/兽|魇|怪|虫|精/.test(name)) return '兽类';
  return NOT_MENTIONED;
}

function localMonsters(text) {
  const sentences = splitSentences(text);
  const names = discoverMonsterNames(text);
  const monsters = names.map((name) => {
    const passage = passageAroundName(sentences, name, 2);
    const baseSentence = passage.find((sentence) => sentence.includes(name)) ?? passage[0] ?? '';
    const details = baseSentence.length < 24 && passage[1] ? `${baseSentence}${passage[1]}` : baseSentence;
    return {
      name,
      race: inferMonsterRace(name, passage),
      summary: details ? excerpt(details, 112) : NOT_MENTIONED,
    };
  });
  return { monsters };
}

const SPELL_STOP = new Set([
  '法术', '魔法', '咒语', '咒术', '术法', '秘术', '神术', '巫术', '禁术', '阵法', '符咒', '办法',
  '方法', '想法', '说法', '做法', '用法', '写法', '算法', '语法', '书法', '技术', '艺术', '医术',
  '战术', '魔术', '魔术法', '心法', '古法', '道法', '佛法', '魔法阵', '法术阵', '法阵', '灵阵',
  '剑阵', '杀阵', '困阵', '幻阵', '聚灵阵', '攻击法', '防御法', '精神法', '魔法术', '诅咒术',
]);

const SPELL_CLEAN_TOKENS = [
  '这门法术名为', '那门法术名为', '这门法术叫做', '这门法术名叫', '一种法术名为', '这种法术名为',
  '法术名为', '法术名叫', '法术叫做', '魔法名为', '咒语名为', '咒术名为', '术法名为', '秘术名为',
  '这门', '那门', '这道', '那道', '一种', '这种', '那种', '另一种', '古老', '强大', '神秘',
  '禁忌', '失传', '传说中', '所谓', '施展出', '施展', '施放出', '施放', '催动出', '催动', '发动',
  '吟唱', '祭出', '使出了', '用出了', '打出', '学会', '掌握', '使用', '释放出', '释放', '念动',
].sort((a, b) => b.length - a.length);

const SPELL_BAD_BASE_CHARS =
  /[的了是在有和与及这那哪谁什么怎如因为所以但可就会也还很太只才已曾没消耗每次发施使用催唱]/;
const SPELL_BAD_BASE_WORDS =
  /无法|没有|不能|可以|需要|必须|老人|船夫|商船|已经|曾经|都会|消耗|发动|施展|使用|催动|吟唱|古老|强大|神秘|繁复|普通|寻常|不会|不是|就是|还是|也是/;

function cleanSpellBase(raw) {
  let base = String(raw ?? '').trim();
  let changed = true;
  let guard = 0;
  while (changed && guard < 8) {
    changed = false;
    guard += 1;
    if (base.includes('的')) {
      const tail = base.split('的').pop();
      if (tail && Array.from(tail).length >= 2) {
        base = tail;
        changed = true;
        continue;
      }
    }
    for (const token of SPELL_CLEAN_TOKENS) {
      if (!token) continue;
      if (base.startsWith(token) && Array.from(base).length - Array.from(token).length >= 2) {
        base = base.slice(token.length);
        changed = true;
        break;
      }
    }
  }
  return base;
}

function isValidSpellName(name) {
  const length = Array.from(name).length;
  if (length < 2 || length > 6) return false;
  if (SPELL_STOP.has(name)) return false;
  if (/(?:法术|魔法|咒语|术法|秘术|神术|巫术|禁术|阵法|符咒)$/.test(name)) return false;
  if (/^(这|那|哪|一|每|各|某|任|何|其|该|此|什么|怎么|这种|那种|一种|任何|所有|没有|无法|如何)/.test(name)) return false;
  if (/^[的了是在有和与及]/.test(name)) return false;
  if (/[的了着是在有和与及]$/.test(name)) return false;
  return /^\p{Script=Han}+$/u.test(name);
}

function discoverSpellNames(text) {
  const map = new Map();
  const add = (rawName, kind, index) => {
    const name = String(rawName ?? '').trim();
    if (!isValidSpellName(name)) return;
    if (!map.has(name)) map.set(name, { name, explicit: 0, suffix: 0, firstIndex: index });
    const item = map.get(name);
    if (kind === 'explicit') item.explicit += 1;
    else item.suffix += 1;
  };

  const descriptors = '法术|魔法|咒语|咒术|术法|秘术|神术|巫术|禁术|阵法|符咒';
  const explicit = new RegExp(
    `(?:${descriptors})(?:的)?(?:名字|名)?(?:名为|叫做|叫作|叫|称为|是)[：:\\s]*[“"「《]?(${HAN}{2,5}?)[”"」》]?(?=[，。！？；：、\\s]|的|属于|是|乃|为|以|可|能|会|需|须|要|$)` ,
    'gu',
  );
  for (const match of text.matchAll(explicit)) add(match[1], 'explicit', match.index ?? 0);

  const cast = new RegExp(
    `(?:施展出?|施放出?|催动出?|发动了?|吟唱出?|使出了?|用出了?|祭出了?|结成了?)(${HAN}{2,5}(?:术|咒|诀|阵|印|法))`,
    'gu',
  );
  for (const match of text.matchAll(cast)) {
    if (SPELL_BAD_BASE_CHARS.test(match[1]) || SPELL_BAD_BASE_WORDS.test(match[1])) continue;
    add(match[1], 'explicit', match.index ?? 0);
  }

  const suffixPattern = new RegExp(`(${HAN}{2,6})(术|咒|诀|阵|印|法|典)`, 'gu');
  for (const match of text.matchAll(suffixPattern)) {
    const base = cleanSpellBase(match[1]);
    if (Array.from(base).length < 2 || Array.from(base).length > 5) continue;
    if (SPELL_BAD_BASE_CHARS.test(base) || SPELL_BAD_BASE_WORDS.test(base)) continue;
    add(`${base}${match[2]}`, 'suffix', match.index ?? 0);
  }

  return [...map.values()]
    .filter((item) => item.explicit > 0 || item.suffix > 0)
    .sort(
      (a, b) =>
        b.explicit * 3 + b.suffix - (a.explicit * 3 + a.suffix) ||
        a.firstIndex - b.firstIndex,
    )
    .slice(0, 8)
    .map((item) => item.name)
    .sort((a, b) => text.indexOf(a) - text.indexOf(b));
}

const REQUIREMENT_CUES =
  /须|必须|需要|要求|前提|条件|施术者|施法者|吟唱|献祭|咒语|法阵|媒介|以[^。！？]{0,18}为(?:引|媒|介|祭品|钥|凭)|方可|只有[^。！？]{1,20}才/;
const COST_CUES =
  /消耗|代价|耗费|折寿|寿命|心血|精血|精神力|体力|法力|灵力|魔力|副作用|反噬|昏厥|昏迷|三日之内难以|一段时间内无法/;
const EFFECT_CUES =
  /造成|产生|召唤|冻结|点燃|治愈|恢复|摧毁|防御|攻击|伤害|效果|化作|变成|能够|可以|使得|使|令|让|退散|看见|困住|封住|斩|烧|照亮|显现|开启|关闭|阻挡|护住|击退|迷惑|隐匿|传送|降临|熄灭|重生|复活|消失|碎裂|移动/;

function cleanFieldLabel(sentence, labels) {
  let output = sentence.trim();
  for (const label of labels) {
    output = output.replace(new RegExp(`^(?:${label})[：:，,\\s]+`), '');
  }
  return output;
}

function localSpells(text) {
  const sentences = splitSentences(text);
  const names = discoverSpellNames(text);
  const spells = names.map((name) => {
    const passage = passageAroundName(sentences, name, 4);
    const reqSentence = passage.find((sentence) => REQUIREMENT_CUES.test(sentence) && !COST_CUES.test(sentence))
      ?? passage.find((sentence) => REQUIREMENT_CUES.test(sentence));
    const costSentence = passage.find((sentence) => COST_CUES.test(sentence));
    const used = new Set([reqSentence, costSentence].filter(Boolean));
    const effectSentence =
      passage.find((sentence) => sentence !== reqSentence && sentence !== costSentence && EFFECT_CUES.test(sentence)) ??
      passage.find((sentence) => sentence !== reqSentence && sentence !== costSentence && sentence.includes(name) && sentence.length > name.length + 6) ??
      passage.find((sentence) => sentence !== reqSentence && sentence !== costSentence && !sentence.includes(name));
    const requirements = reqSentence
      ? excerpt(cleanFieldLabel(reqSentence, ['法术要求', '施法要求', '要求', '前提', '条件']), 112)
      : NOT_MENTIONED;
    const effect = effectSentence
      ? excerpt(cleanFieldLabel(effectSentence, ['法术效果', '施法效果', '效果']), 112)
      : NOT_MENTIONED;
    const cost = costSentence
      ? excerpt(cleanFieldLabel(costSentence, ['法术消耗', '施法消耗', '消耗', '代价']), 112)
      : NOT_MENTIONED;
    return { name, requirements, effect, cost };
  });
  return { spells };
}

/* -------------------------------------------------------------------------- */
/*                                   统一入口                                  */
/* -------------------------------------------------------------------------- */

function collectText(chapters) {
  return chapters
    .map((chapter) => String(chapter.content ?? '').trim())
    .filter(Boolean)
    .join('\n\n');
}

export function extractLocal(type, chapters) {
  const allText = collectText(chapters);
  switch (type) {
    case 'plot':
      return localPlot(chapters, allText);
    case 'characters':
      return localCharacters(allText);
    case 'world':
      return localWorld(allText);
    case 'monsters':
      return localMonsters(allText);
    case 'spells':
      return localSpells(allText);
    default:
      throw new Error(`未知的档案类型：${type}`);
  }
}

export const __test__ = {
  discoverCharacterNames,
  discoverMonsterNames,
  discoverSpellNames,
  collectPlaces,
  findWorldName,
  cleanPlaceBase,
};

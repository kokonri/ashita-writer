/**
 * 人名灵感库。
 * 每组素材均可独立扩充；生成器只负责组合，不会联网，也不会指向任何现实人物。
 */

export const NAME_CATEGORIES = [
  {
    id: 'china',
    label: '中国',
    glyph: '华',
    accent: '#D8AA6C',
    tagline: '诗词风骨，人间烟火',
    description: '从古典意象与当代审美中取材，适合古言、现言、仙侠与悬疑。',
  },
  {
    id: 'japan',
    label: '日本',
    glyph: '和',
    accent: '#D98F86',
    tagline: '清冷与温柔并存的音节',
    description: '日式汉字姓名的组合灵感，兼顾校园、都市、奇幻等题材。',
  },
  {
    id: 'europe',
    label: '欧洲',
    glyph: '欧',
    accent: '#8EA9D4',
    tagline: '五个文化圈，五种名字的回声',
    description: '覆盖不列颠、法兰西、日耳曼、南欧与北欧，同时给出中文译名与拉丁字母写法。',
  },
  {
    id: 'central_asia',
    label: '中亚',
    glyph: '亚',
    accent: '#C8A36B',
    tagline: '绿洲、商路与古老的诗',
    description: '乌兹别克、哈萨克与塔吉克风格的名字，为丝路与草原题材提供灵感。',
  },
  {
    id: 'steppe',
    label: '草原民族',
    glyph: '原',
    accent: '#93B896',
    tagline: '风从草浪尽头来',
    description: '蒙古与突厥文化传统的名字组合，采用“名字 + 父名”的展示方式。',
  },
];

export const CHINA_POOL = {
  surnames: [
    '沈', '顾', '林', '苏', '江', '陆', '谢', '温', '裴', '宋',
    '姜', '晏', '商', '楚', '宁', '穆', '许', '白', '叶', '傅',
    '祁', '萧', '贺', '容', '闻', '岑', '祝', '唐', '程', '季',
  ],
  male: [
    '砚舟', '景行', '长缨', '知行', '临川', '见微', '既明', '望舒', '青崖', '少衡',
    '允之', '承晏', '云峥', '照野', '清和', '鹤归', '闻溪', '拂衣', '观棋', '叙白',
    '枕流', '春深', '知非', '明烛', '怀信', '子衿', '行止', '归远',
  ],
  female: [
    '知夏', '晚棠', '清辞', '听雪', '南枝', '疏影', '锦书', '清欢', '落微', '见月',
    '语宁', '昭昭', '归荑', '时雨', '芷兰', '星阑', '扶光', '朝颜', '云岫', '书意',
    '念慈', '青梧', '怀瑾', '折玉', '听澜', '照微', '令仪', '雁回',
  ],
  neutral: [
    '予安', '一川', '知遥', '观澜', '景和', '云舒', '见山', '明夷', '朝暮', '无咎',
    '长安', '时安', '不染', '青时', '未晚', '之遥', '行舟', '听澜', '岁安', '云起',
    '景明', '星回', '知白', '同尘',
  ],
};

export const JAPAN_POOL = {
  surnames: [
    '藤原', '神崎', '九条', '冬月', '白石', '水無瀬', '一ノ瀬', '霧島', '綾小路', '月城',
    '七瀬', '黒羽', '浅倉', '遠山', '雨宮', '有栖川', '西園寺', '桐生', '榊原', '朝比奈',
    '東雲', '星野', '雪村', '久遠',
  ],
  male: [
    '朔夜', '凛', '隼人', '蓮', '蒼真', '悠真', '時緒', '宗介', '景虎', '一樹',
    '秋人', '冬吾', '晴臣', '奏多', '煌', '柊', '真尋', '千景', '朝陽', '颯太',
  ],
  female: [
    '凛音', '雪乃', '千夏', '葵', '紗夜', '詩織', '真白', '澪', '栞', '灯里',
    '羽奈', '美咲', '咲良', '雫', '結衣', '咲希', '紫苑', '小春', '透子', '菜々',
  ],
  neutral: [
    '遥', '響', '凪', '朔', '灯', '黎', '司', '瑞希', '千尋', '真琴',
    '北斗', '夜', '湊', '澄', 'ひかり', '陽向',
  ],
};

export const EUROPE_GROUPS = [
  {
    id: 'britain',
    label: '不列颠',
    male: [
      { zh: '埃利亚斯', latin: 'Elias' }, { zh: '亚瑟', latin: 'Arthur' }, { zh: '塞德里克', latin: 'Cedric' },
      { zh: '奥利弗', latin: 'Oliver' }, { zh: '亨利', latin: 'Henry' }, { zh: '爱德华', latin: 'Edward' },
      { zh: '阿拉斯泰尔', latin: 'Alastair' }, { zh: '西奥多', latin: 'Theodore' },
    ],
    female: [
      { zh: '伊芙琳', latin: 'Evelyn' }, { zh: '埃莉诺', latin: 'Eleanor' }, { zh: '罗莎琳德', latin: 'Rosalind' },
      { zh: '艾米莉亚', latin: 'Amelia' }, { zh: '玛格丽特', latin: 'Margaret' }, { zh: '薇奥拉', latin: 'Viola' },
      { zh: '比阿特丽斯', latin: 'Beatrice' }, { zh: '弗洛伦丝', latin: 'Florence' },
    ],
    neutral: [
      { zh: '埃弗里', latin: 'Avery' }, { zh: '罗文', latin: 'Rowan' }, { zh: '摩根', latin: 'Morgan' },
      { zh: '雷恩', latin: 'Wren' }, { zh: '塞奇', latin: 'Sage' },
    ],
    surnames: [
      { zh: '阿什福德', latin: 'Ashford' }, { zh: '温特伯恩', latin: 'Winterbourne' },
      { zh: '布莱克伍德', latin: 'Blackwood' }, { zh: '霍桑', latin: 'Hawthorne' },
      { zh: '彭德尔顿', latin: 'Pendleton' }, { zh: '马洛', latin: 'Marlowe' },
      { zh: '惠特莫尔', latin: 'Whitmore' }, { zh: '格雷夫斯', latin: 'Graves' },
    ],
  },
  {
    id: 'france',
    label: '法兰西',
    male: [
      { zh: '朱利安', latin: 'Julien' }, { zh: '卢西安', latin: 'Lucien' }, { zh: '艾蒂安', latin: 'Étienne' },
      { zh: '加斯帕尔', latin: 'Gaspard' }, { zh: '西尔万', latin: 'Sylvain' }, { zh: '泰奥', latin: 'Théo' },
      { zh: '马塞尔', latin: 'Marcel' }, { zh: '安托万', latin: 'Antoine' },
    ],
    female: [
      { zh: '埃洛迪', latin: 'Élodie' }, { zh: '玛戈', latin: 'Margot' }, { zh: '塞琳', latin: 'Céline' },
      { zh: '奥蕾莉', latin: 'Aurélie' }, { zh: '科莱特', latin: 'Colette' }, { zh: '伊莎贝尔', latin: 'Isabelle' },
      { zh: '克莱芒丝', latin: 'Clémence' }, { zh: '阿黛尔', latin: 'Adèle' },
    ],
    neutral: [
      { zh: '卡米耶', latin: 'Camille' }, { zh: '萨沙', latin: 'Sacha' }, { zh: '阿利克斯', latin: 'Alix' },
      { zh: '克洛德', latin: 'Claude' },
    ],
    surnames: [
      { zh: '德·蒙塔涅', latin: 'de Montagne' }, { zh: '勒费弗尔', latin: 'Lefèvre' },
      { zh: '杜瓦尔', latin: 'Duval' }, { zh: '博蒙', latin: 'Beaumont' },
      { zh: '拉维尔', latin: 'Laville' }, { zh: '马尔尚', latin: 'Marchand' },
      { zh: '德·拉图尔', latin: 'de la Tour' }, { zh: '雷诺', latin: 'Renault' },
    ],
  },
  {
    id: 'germany',
    label: '日耳曼',
    male: [
      { zh: '赖因哈特', latin: 'Reinhardt' }, { zh: '康拉德', latin: 'Konrad' }, { zh: '阿尔布雷希特', latin: 'Albrecht' },
      { zh: '弗里德里希', latin: 'Friedrich' }, { zh: '埃米尔', latin: 'Emil' }, { zh: '卢卡斯', latin: 'Lukas' },
      { zh: '马蒂亚斯', latin: 'Matthias' }, { zh: '海因里希', latin: 'Heinrich' },
    ],
    female: [
      { zh: '阿德尔海德', latin: 'Adelheid' }, { zh: '伊尔莎', latin: 'Ilse' }, { zh: '玛琳', latin: 'Marlene' },
      { zh: '卡塔琳娜', latin: 'Katharina' }, { zh: '埃尔克', latin: 'Elke' }, { zh: '安娜莉泽', latin: 'Anneliese' },
      { zh: '黑尔佳', latin: 'Helga' }, { zh: '格蕾特', latin: 'Grete' },
    ],
    neutral: [
      { zh: '米卡', latin: 'Mika' }, { zh: '约纳', latin: 'Jona' }, { zh: '卢卡', latin: 'Luca' },
      { zh: '罗宾', latin: 'Robin' },
    ],
    surnames: [
      { zh: '冯·艾森贝格', latin: 'von Eisenberg' }, { zh: '瓦格纳', latin: 'Wagner' },
      { zh: '霍恩海姆', latin: 'Hohenheim' }, { zh: '莱希曼', latin: 'Reichmann' },
      { zh: '施特劳斯', latin: 'Strauss' }, { zh: '凯勒', latin: 'Keller' },
      { zh: '冯·法尔肯贝格', latin: 'von Falkenberg' }, { zh: '布兰特', latin: 'Brandt' },
    ],
  },
  {
    id: 'south',
    label: '南欧',
    male: [
      { zh: '洛伦佐', latin: 'Lorenzo' }, { zh: '马泰奥', latin: 'Matteo' }, { zh: '塞巴斯蒂亚诺', latin: 'Sebastiano' },
      { zh: '迭戈', latin: 'Diego' }, { zh: '亚历杭德罗', latin: 'Alejandro' }, { zh: '拉斐尔', latin: 'Rafael' },
      { zh: '吉安卢卡', latin: 'Gianluca' }, { zh: '哈维尔', latin: 'Javier' },
    ],
    female: [
      { zh: '比安卡', latin: 'Bianca' }, { zh: '伊莎贝拉', latin: 'Isabella' }, { zh: '索菲亚', latin: 'Sofía' },
      { zh: '卡门', latin: 'Carmen' }, { zh: '卢西亚', latin: 'Lucía' }, { zh: '瓦伦蒂娜', latin: 'Valentina' },
      { zh: '基娅拉', latin: 'Chiara' }, { zh: '帕洛玛', latin: 'Paloma' },
    ],
    neutral: [
      { zh: '安德烈亚', latin: 'Andrea' }, { zh: '卢卡', latin: 'Luca' }, { zh: '诺亚', latin: 'Noa' },
      { zh: '索尔', latin: 'Sol' },
    ],
    surnames: [
      { zh: '维斯孔蒂', latin: 'Visconti' }, { zh: '莫雷诺', latin: 'Moreno' },
      { zh: '瓦伦西亚', latin: 'Valencia' }, { zh: '孔蒂', latin: 'Conti' },
      { zh: '里维拉', latin: 'Rivera' }, { zh: '卡斯特利亚诺', latin: 'Castellano' },
      { zh: '贝利尼', latin: 'Bellini' }, { zh: '萨拉查', latin: 'Salazar' },
    ],
  },
  {
    id: 'nordic',
    label: '北欧',
    male: [
      { zh: '埃里克', latin: 'Erik' }, { zh: '拉斯穆斯', latin: 'Rasmus' }, { zh: '马格努斯', latin: 'Magnus' },
      { zh: '奥拉夫', latin: 'Olaf' }, { zh: '安德斯', latin: 'Anders' }, { zh: '索伦', latin: 'Soren' },
      { zh: '芬恩', latin: 'Finn' }, { zh: '比约恩', latin: 'Björn' },
    ],
    female: [
      { zh: '阿斯特丽德', latin: 'Astrid' }, { zh: '英格丽德', latin: 'Ingrid' }, { zh: '西格丽德', latin: 'Sigrid' },
      { zh: '弗里达', latin: 'Frida' }, { zh: '玛雅', latin: 'Maja' }, { zh: '索尔维格', latin: 'Solveig' },
      { zh: '西格妮', latin: 'Signe' }, { zh: '希尔达', latin: 'Hilda' },
    ],
    neutral: [
      { zh: '金', latin: 'Kim' }, { zh: '亚历克斯', latin: 'Alex' }, { zh: '查理', latin: 'Charlie' },
      { zh: '博', latin: 'Bo' },
    ],
    surnames: [
      { zh: '林德奎斯特', latin: 'Lindqvist' }, { zh: '阿尔格伦', latin: 'Ahlgren' },
      { zh: '贝里斯特伦', latin: 'Bergström' }, { zh: '哈尔沃森', latin: 'Halvorsen' },
      { zh: '诺德斯特兰德', latin: 'Nordstrand' }, { zh: '索尔海姆', latin: 'Solheim' },
      { zh: '斯文松', latin: 'Svensson' }, { zh: '达尔', latin: 'Dahl' },
    ],
  },
];

export const CENTRAL_ASIA_GROUPS = [
  {
    id: 'uzbek',
    label: '乌兹别克',
    male: [
      { zh: '阿齐兹', latin: 'Aziz' }, { zh: '贾苏尔', latin: 'Jasur' }, { zh: '奥伊别克', latin: 'Oybek' },
      { zh: '铁木尔', latin: 'Temur' }, { zh: '萨尔多尔', latin: 'Sardor' }, { zh: '乌鲁格别克', latin: 'Ulugbek' },
      { zh: '肖赫鲁赫', latin: 'Shohruh' }, { zh: '阿利舍尔', latin: 'Alisher' },
    ],
    female: [
      { zh: '迪尔诺扎', latin: 'Dilnoza' }, { zh: '古丽诺扎', latin: 'Gulnoza' }, { zh: '马尔哈巴', latin: 'Marhabo' },
      { zh: '赛义达', latin: 'Saida' }, { zh: '扎米拉', latin: 'Zamira' }, { zh: '尼戈拉', latin: 'Nigora' },
      { zh: '沙赫诺扎', latin: 'Shahnoza' }, { zh: '穆尼萨', latin: 'Munisa' },
    ],
    surnames: [
      { male: { zh: '拉希莫夫', latin: 'Rahimov' }, female: { zh: '拉希莫娃', latin: 'Rahimova' } },
      { male: { zh: '尤素波夫', latin: 'Yusupov' }, female: { zh: '尤素波娃', latin: 'Yusupova' } },
      { male: { zh: '伊斯梅洛夫', latin: 'Ismailov' }, female: { zh: '伊斯梅洛娃', latin: 'Ismailova' } },
      { male: { zh: '阿卜杜拉耶夫', latin: 'Abdullayev' }, female: { zh: '阿卜杜拉耶娃', latin: 'Abdullayeva' } },
      { male: { zh: '图拉耶夫', latin: 'Turaev' }, female: { zh: '图拉耶娃', latin: 'Turaeva' } },
      { male: { zh: '哈米多夫', latin: 'Hamidov' }, female: { zh: '哈米多娃', latin: 'Hamidova' } },
    ],
  },
  {
    id: 'kazakh',
    label: '哈萨克',
    male: [
      { zh: '努尔兰', latin: 'Nurlan' }, { zh: '叶尔兰', latin: 'Yerlan' }, { zh: '达尼亚尔', latin: 'Daniyar' },
      { zh: '阿利别克', latin: 'Alibek' }, { zh: '萨帕尔', latin: 'Sapar' }, { zh: '叶尔博尔', latin: 'Yerbol' },
      { zh: '阿斯卡特', latin: 'Askat' }, { zh: '叶尔梅克', latin: 'Yermek' },
    ],
    female: [
      { zh: '阿依格丽姆', latin: 'Aigerim' }, { zh: '迪娜拉', latin: 'Dinara' }, { zh: '阿丽娅', latin: 'Aliya' },
      { zh: '扎丽娜', latin: 'Zarina' }, { zh: '古丽米拉', latin: 'Gulmira' }, { zh: '阿依努尔', latin: 'Ainur' },
      { zh: '卡米拉', latin: 'Kamila' }, { zh: '达丽达', latin: 'Dariga' },
    ],
    surnames: [
      { male: { zh: '萨德科夫', latin: 'Sadykov' }, female: { zh: '萨德科娃', latin: 'Sadykova' } },
      { male: { zh: '库尔曼诺夫', latin: 'Kurmanov' }, female: { zh: '库尔曼诺娃', latin: 'Kurmanova' } },
      { male: { zh: '阿塔别科夫', latin: 'Atabekov' }, female: { zh: '阿塔别科娃', latin: 'Atabekova' } },
      { male: { zh: '努尔别科夫', latin: 'Nurbekov' }, female: { zh: '努尔别科娃', latin: 'Nurbekova' } },
      { male: { zh: '朱马巴耶夫', latin: 'Zhumabayev' }, female: { zh: '朱马巴耶娃', latin: 'Zhumabayeva' } },
      { male: { zh: '别克图罗夫', latin: 'Bekturov' }, female: { zh: '别克图罗娃', latin: 'Bekturova' } },
    ],
  },
  {
    id: 'tajik',
    label: '塔吉克',
    male: [
      { zh: '鲁斯塔姆', latin: 'Rustam' }, { zh: '费尔达乌斯', latin: 'Firdavs' }, { zh: '巴赫蒂亚尔', latin: 'Bakhtiyor' },
      { zh: '帕尔维兹', latin: 'Parviz' }, { zh: '法尔哈德', latin: 'Farhod' }, { zh: '伊斯坎达尔', latin: 'Iskandar' },
      { zh: '多尼约尔', latin: 'Donyor' }, { zh: '舍尔佐德', latin: 'Sherzod' },
    ],
    female: [
      { zh: '帕里黛', latin: 'Pariday' }, { zh: '希琳', latin: 'Shirin' }, { zh: '马迪娜', latin: 'Madina' },
      { zh: '古尔诺兹', latin: 'Gulnoz' }, { zh: '萨布丽娜', latin: 'Sabrina' }, { zh: '尼卢法尔', latin: 'Nilufar' },
      { zh: '梅赫朗吉兹', latin: 'Mehrangez' }, { zh: '塔赫米娜', latin: 'Tahmina' },
    ],
    surnames: [
      { male: { zh: '米尔佐耶夫', latin: 'Mirzoyev' }, female: { zh: '米尔佐耶娃', latin: 'Mirzoyeva' } },
      { male: { zh: '萨迪科夫', latin: 'Sodiqov' }, female: { zh: '萨迪科娃', latin: 'Sodiqova' } },
      { male: { zh: '哈桑诺夫', latin: 'Hasanov' }, female: { zh: '哈桑诺娃', latin: 'Hasanova' } },
      { male: { zh: '拉赫马托夫', latin: 'Rahmatov' }, female: { zh: '拉赫马托娃', latin: 'Rahmatova' } },
      { male: { zh: '纳扎罗夫', latin: 'Nazarov' }, female: { zh: '纳扎罗娃', latin: 'Nazarova' } },
      { male: { zh: '卡里莫夫', latin: 'Karimov' }, female: { zh: '卡里莫娃', latin: 'Karimova' } },
    ],
  },
];

export const STEPPE_GROUPS = [
  {
    id: 'mongol',
    label: '蒙古',
    male: [
      { zh: '巴特尔', latin: 'Baatar' },
      { zh: '铁木尔', latin: 'Tömör' },
      { zh: '呼日勒', latin: 'Khürel' },
      { zh: '巴尔斯', latin: 'Bars' },
      { zh: '察干', latin: 'Tsagaan' },
      { zh: '阿古拉', latin: 'Agula' },
    ],
    female: [
      { zh: '其其格', latin: 'Tsetseg' },
      { zh: '高娃', latin: 'Gaowa' },
      { zh: '格日勒', latin: 'Gerel' },
      { zh: '诺敏', latin: 'Nomin' },
      { zh: '巴德玛', latin: 'Badma' },
      { zh: '萨兰', latin: 'Saran' },
    ],
    fathers: [
      { zh: '孟克', latin: 'Mönkh' },
      { zh: '那仁', latin: 'Naran' },
      { zh: '额尔德尼', latin: 'Erdene' },
      { zh: '巴雅尔', latin: 'Bayar' },
      { zh: '乌云', latin: 'Oyun' },
      { zh: '其木格', latin: 'Tsetseg' },
      { zh: '敖其尔', latin: 'Ochir' },
      { zh: '阿拉坦', latin: 'Altan' },
    ],
  },
  {
    id: 'turkic',
    label: '突厥',
    male: [
      { zh: '阿尔斯兰', latin: 'Arslan' },
      { zh: '巴尔斯', latin: 'Bars' },
      { zh: '铁木尔', latin: 'Temir' },
      { zh: '库尔特', latin: 'Kurt' },
      { zh: '阿勒普', latin: 'Alp' },
      { zh: '阿克索伊', latin: 'Aksoy' },
    ],
    female: [
      { zh: '阿依古丽', latin: 'Aigul' },
      { zh: '阿丽娅', latin: 'Aliya' },
      { zh: '古丽米拉', latin: 'Gulmira' },
      { zh: '阿依努尔', latin: 'Ainur' },
      { zh: '巴努', latin: 'Banu' },
      { zh: '阿尔滕', latin: 'Altun' },
    ],
    fathers: [
      { zh: '阿尔斯兰', latin: 'Arslan' },
      { zh: '巴尔斯', latin: 'Bars' },
      { zh: '铁木尔', latin: 'Temir' },
      { zh: '库尔特', latin: 'Kurt' },
      { zh: '阿勒普', latin: 'Alp' },
      { zh: '贝格', latin: 'Beg' },
      { zh: '托合托', latin: 'Toqto' },
      { zh: '萨帕尔', latin: 'Sapar' },
    ],
  },
];

export type MandarinTestStageId = "warmup" | "words" | "sentences" | "story" | "gkh";
export type MandarinTestItemKind = "syllable" | "word" | "sentence" | "chapter";
export type MandarinFocusId = "lips" | "middle" | "front" | "retroflex" | "palatal" | "gkh";
export type MandarinGkhStepId = "contrast" | "words" | "sentences";
export type MandarinGkhContrastCard = { initial: "g" | "k" | "h"; hanzi: string; pinyin: string; translation?: MandarinTranslation };

export type MandarinTestItem = {
  id: string;
  kind: MandarinTestItemKind;
  hanzi: string;
  // Syllables and words use lowercase pinyin; complete sentences start with one capital.
  // Complete sentence pinyin uses ASCII punctuation while Hanzi keeps its source punctuation.
  pinyin?: string;
  group?: MandarinFocusId;
  translation?: MandarinTranslation;
  pronunciation?: MandarinPronunciationPhrase[];
  contrastCards?: MandarinGkhContrastCard[];
};

export type MandarinPronunciationUnit = { hanzi: string; pinyin: string };
export type MandarinPronunciationWord = { units: MandarinPronunciationUnit[] };
export type MandarinPronunciationPhrase = { words: MandarinPronunciationWord[] };

export type MandarinLocale = "en" | "ko" | "ja" | "es" | "fr";
export type MandarinTranslation = Record<MandarinLocale, string>;

export type MandarinTestStage = {
  id: MandarinTestStageId;
  optional?: boolean;
  quickCount: number;
  items: MandarinTestItem[];
};

// Translation is supplementary classroom context. Pinyin and Chinese stay unchanged.
const translations: Record<string, MandarinTranslation> = {
  "八": { en: "eight", ko: "여덟", ja: "八", es: "ocho", fr: "huit" },
  "爬": { en: "climb", ko: "기어오르다", ja: "登る", es: "trepar", fr: "grimper" },
  "妈": { en: "mum", ko: "엄마", ja: "お母さん", es: "mamá", fr: "maman" },
  "发": { en: "send", ko: "보내다", ja: "送る", es: "enviar", fr: "envoyer" },
  "大": { en: "big", ko: "크다", ja: "大きい", es: "grande", fr: "grand" },
  "他": { en: "he", ko: "그", ja: "彼", es: "él", fr: "il" },
  "那": { en: "that", ko: "저것", ja: "あれ", es: "eso", fr: "cela" },
  "拉": { en: "pull", ko: "당기다", ja: "引く", es: "tirar", fr: "tirer" },
  "走": { en: "walk", ko: "걷다", ja: "歩く", es: "caminar", fr: "marcher" },
  "擦": { en: "wipe", ko: "닦다", ja: "拭く", es: "limpiar", fr: "essuyer" },
  "三": { en: "three", ko: "셋", ja: "三", es: "tres", fr: "trois" },
  "知": { en: "know", ko: "알다", ja: "知る", es: "saber", fr: "savoir" },
  "吃": { en: "eat", ko: "먹다", ja: "食べる", es: "comer", fr: "manger" },
  "诗": { en: "poem", ko: "시", ja: "詩", es: "poema", fr: "poème" },
  "热": { en: "hot", ko: "뜨겁다", ja: "熱い", es: "caliente", fr: "chaud" },
  "鸡": { en: "chicken", ko: "닭", ja: "にわとり", es: "gallina", fr: "poule" },
  "七": { en: "seven", ko: "일곱", ja: "七", es: "siete", fr: "sept" },
  "西": { en: "west", ko: "서쪽", ja: "西", es: "oeste", fr: "ouest" },
  "皮包": { en: "handbag", ko: "핸드백", ja: "ハンドバッグ", es: "bolso", fr: "sac à main" },
  "泡泡": { en: "bubbles", ko: "거품", ja: "あわ", es: "burbujas", fr: "bulles" },
  "米饭": { en: "rice", ko: "밥", ja: "ご飯", es: "arroz", fr: "riz" },
  "方法": { en: "method", ko: "방법", ja: "方法", es: "método", fr: "méthode" },
  "地铁": { en: "subway", ko: "지하철", ja: "地下鉄", es: "metro", fr: "métro" },
  "泥土": { en: "soil", ko: "흙", ja: "土", es: "tierra", fr: "terre" },
  "轮到": { en: "it is one's turn", ko: "차례가 되다", ja: "順番が来る", es: "ser el turno de alguien", fr: "c'est le tour de quelqu'un" },
  "蓝天": { en: "blue sky", ko: "푸른 하늘", ja: "青空", es: "cielo azul", fr: "ciel bleu" },
  "早茶": { en: "morning tea", ko: "아침 차", ja: "朝茶", es: "té matutino", fr: "thé du matin" },
  "纸伞": { en: "paper umbrella", ko: "종이 우산", ja: "紙傘", es: "paraguas de papel", fr: "parapluie en papier" },
  "出错": { en: "make a mistake", ko: "실수하다", ja: "間違える", es: "cometer un error", fr: "faire une erreur" },
  "热身": { en: "warm up", ko: "몸을 풀다", ja: "ウォームアップする", es: "calentar", fr: "s'échauffer" },
  "请进": { en: "please come in", ko: "들어오세요", ja: "どうぞお入りください", es: "por favor, entre", fr: "entrez, s'il vous plaît" },
  "小区": { en: "residential community", ko: "주거 단지", ja: "住宅団地", es: "urbanización residencial", fr: "résidence" },
  "姐姐": { en: "older sister", ko: "언니", ja: "お姉さん", es: "hermana mayor", fr: "grande sœur" },
  "新鲜": { en: "fresh", ko: "신선하다", ja: "新鮮", es: "fresco", fr: "frais" },
  "我把皮包放在旁边，再去买米饭。": { en: "I put the handbag beside me, then went to buy rice.", ko: "나는 핸드백을 옆에 두고 밥을 사러 갔다.", ja: "私はハンドバッグをそばに置いてから、ご飯を買いに行った。", es: "Dejé el bolso a mi lado y luego fui a comprar arroz.", fr: "J'ai posé le sac à main à côté de moi, puis je suis allée acheter du riz." },
  "轮到你拿地图了，先找到那条路。": { en: "It is your turn to take the map. Find that road first.", ko: "네가 지도를 들 차례야. 먼저 그 길을 찾아.", ja: "あなたが地図を持つ番です。まずその道を探して。", es: "Te toca llevar el mapa. Primero encuentra ese camino.", fr: "C'est ton tour de prendre la carte. Trouve d'abord ce chemin." },
  "蓝天下，一只小鸟落在泥土上。": { en: "Under the blue sky, a little bird lands on the soil.", ko: "푸른 하늘 아래, 작은 새 한 마리가 흙 위에 내려앉는다.", ja: "青空の下、小鳥が土の上に降りる。", es: "Bajo el cielo azul, un pajarito aterriza sobre la tierra.", fr: "Sous le ciel bleu, un petit oiseau se pose sur la terre." },
  "早茶店门口放着一把纸伞。": { en: "A paper umbrella stands at the entrance of the morning-tea shop.", ko: "아침 찻집 입구에 종이 우산 한 자루가 놓여 있다.", ja: "朝茶店の入り口に紙傘が一本置いてある。", es: "Hay un paraguas de papel en la entrada de la casa de té.", fr: "Un parapluie en papier est posé à l'entrée du salon de thé." },
  "出错了别着急，先热身，再试一次。": { en: "Do not panic if you make a mistake. Warm up, then try again.", ko: "실수해도 급해하지 말고, 먼저 몸을 푼 뒤 다시 해 보세요.", ja: "間違えても慌てず、まずウォームアップして、もう一度やってみよう。", es: "No te pongas nervioso si te equivocas. Calienta y vuelve a intentarlo.", fr: "Ne t'inquiète pas si tu fais une erreur. Échauffe-toi, puis réessaie." },
  "姐姐说：“请进！这个小区的水果很新鲜。”": { en: "Older sister says: “Please come in! The fruit in this community is very fresh.”", ko: "언니가 말했다. “들어오세요! 이 주거 단지의 과일은 아주 신선해요.”", ja: "お姉さんは言った。「どうぞお入りください！この住宅団地の果物はとても新鮮です。」", es: "La hermana mayor dice: «¡Por favor, entre! La fruta de esta urbanización está muy fresca».", fr: "La grande sœur dit : « Entrez, s'il vous plaît ! Les fruits de cette résidence sont très frais. »" },
  "歌": { en: "song", ko: "노래", ja: "歌", es: "canción", fr: "chanson" },
  "科": { en: "subject", ko: "과목", ja: "科目", es: "asignatura", fr: "matière" },
  "喝": { en: "drink", ko: "마시다", ja: "飲む", es: "beber", fr: "boire" },
  "古": { en: "ancient", ko: "옛", ja: "古い", es: "antiguo", fr: "ancien" },
  "苦": { en: "bitter", ko: "쓰다", ja: "苦い", es: "amargo", fr: "amer" },
  "虎": { en: "tiger", ko: "호랑이", ja: "虎", es: "tigre", fr: "tigre" },
  "哥哥": { en: "older brother", ko: "오빠", ja: "お兄さん", es: "hermano mayor", fr: "grand frère" },
  "高兴": { en: "happy", ko: "기쁘다", ja: "うれしい", es: "feliz", fr: "heureux" },
  "开口": { en: "speak", ko: "입을 열다", ja: "口を開く", es: "hablar", fr: "prendre la parole" },
  "口渴": { en: "thirsty", ko: "목마르다", ja: "のどが渇く", es: "tener sed", fr: "avoir soif" },
  "喝水": { en: "drink water", ko: "물을 마시다", ja: "水を飲む", es: "beber agua", fr: "boire de l'eau" },
  "红花": { en: "red flower", ko: "빨간 꽃", ja: "赤い花", es: "flor roja", fr: "fleur rouge" },
  "哥哥口渴了，喝口水吧。": { en: "Older brother is thirsty. Have some water.", ko: "오빠가 목말라요. 물을 좀 마셔요.", ja: "お兄さんはのどが渇いた。水を飲もう。", es: "El hermano mayor tiene sed. Bebe un poco de agua.", fr: "Le grand frère a soif. Bois un peu d'eau." },
  "看看这朵红花，哥哥说很好看。": { en: "Look at this red flower. Older brother says it is very pretty.", ko: "이 빨간 꽃을 봐. 오빠가 아주 예쁘다고 말한다.", ja: "この赤い花を見て。お兄さんはとてもきれいだと言う。", es: "Mira esta flor roja. El hermano mayor dice que es muy bonita.", fr: "Regarde cette fleur rouge. Le grand frère dit qu'elle est très jolie." },
  "公园": { en: "park", ko: "공원", ja: "公園", es: "parque", fr: "parc" },
  "广告": { en: "advertisement", ko: "광고", ja: "広告", es: "anuncio", fr: "publicité" },
  "高楼": { en: "tall building", ko: "고층 건물", ja: "高層ビル", es: "edificio alto", fr: "immeuble de grande hauteur" },
  "开课": { en: "begin classes", ko: "수업을 시작하다", ja: "授業を始める", es: "comenzar las clases", fr: "commencer les cours" },
  "看看": { en: "look", ko: "보다", ja: "見てみる", es: "mirar", fr: "regarder" },
  "科学": { en: "science", ko: "과학", ja: "科学", es: "ciencia", fr: "science" },
  "荷花": { en: "lotus", ko: "연꽃", ja: "ハスの花", es: "flor de loto", fr: "lotus" },
  "海风": { en: "sea breeze", ko: "바닷바람", ja: "海風", es: "brisa marina", fr: "brise marine" },
  "好喝": { en: "tasty to drink", ko: "맛있다", ja: "おいしい", es: "sabroso", fr: "bon à boire" },
  "赶快": { en: "hurry up", ko: "얼른", ja: "急いで", es: "date prisa", fr: "dépêche-toi" },
  "开会": { en: "have a meeting", ko: "회의를 열다", ja: "会議を開く", es: "celebrar una reunión", fr: "tenir une réunion" },
  "过河": { en: "cross the river", ko: "강을 건너다", ja: "川を渡る", es: "cruzar el río", fr: "traverser la rivière" },
  "公园门口开了一家花店。": { en: "A flower shop has opened at the park entrance.", ko: "공원 입구에 꽃집이 하나 문을 열었다.", ja: "公園の入り口に花屋が一軒オープンしました。", es: "Ha abierto una floristería en la entrada del parque.", fr: "Un fleuriste a ouvert à l'entrée du parc." },
  "花店刚开门，客人就来了。": { en: "The flower shop has just opened and customers have already arrived.", ko: "꽃집이 막 문을 열자 손님들이 왔다.", ja: "花屋が開店したばかりなのに、お客さんがもう来ました。", es: "La floristería acaba de abrir y ya han llegado clientes.", fr: "La boutique de fleurs vient d'ouvrir et des clients sont déjà arrivés." },
  "赶快看看，这朵花多好看！": { en: "Hurry and see how beautiful this flower is!", ko: "얼른 봐, 이 꽃이 얼마나 예쁜지!", ja: "急いで見て、この花がどんなにきれいか！", es: "¡Mira rápido qué bonita es esta flor!", fr: "Regarde vite comme cette fleur est belle !" },
};

// These display-only groups are intentionally authored with the reviewed
// source strings. They keep each pinyin syllable bound to its Hanzi while
// allowing whole words and meaning groups to wrap together.
const unit = (hanzi: string, pinyin: string): MandarinPronunciationUnit => ({ hanzi, pinyin });
const word = (...units: MandarinPronunciationUnit[]): MandarinPronunciationWord => ({ units });
const phrase = (...words: MandarinPronunciationWord[]): MandarinPronunciationPhrase => ({ words });
const readingWords = {
  pibao: word(unit("皮", "pí"), unit("包", "bāo")), paopao: word(unit("泡", "pào"), unit("泡", "pao")), mifan: word(unit("米", "mǐ"), unit("饭", "fàn")), fangfa: word(unit("方", "fāng"), unit("法", "fǎ")),
  ditie: word(unit("地", "dì"), unit("铁", "tiě")), nitu: word(unit("泥", "ní"), unit("土", "tǔ")), lundao: word(unit("轮", "lún"), unit("到", "dào")), lantian: word(unit("蓝", "lán"), unit("天", "tiān")),
  zaocha: word(unit("早", "zǎo"), unit("茶", "chá")), zhisan: word(unit("纸", "zhǐ"), unit("伞", "sǎn")), chucuo: word(unit("出", "chū"), unit("错", "cuò")), reshen: word(unit("热", "rè"), unit("身", "shēn")),
  qingjin: word(unit("请", "qǐng"), unit("进", "jìn")), xiaoqu: word(unit("小", "xiǎo"), unit("区", "qū")), jiejie: word(unit("姐", "jiě"), unit("姐", "jie")), xinxian: word(unit("新", "xīn"), unit("鲜", "xiān")),
  gege: word(unit("哥", "gē"), unit("哥", "ge")), gaoxing: word(unit("高", "gāo"), unit("兴", "xìng")), kaikou: word(unit("开", "kāi"), unit("口", "kǒu")), kouke: word(unit("口", "kǒu"), unit("渴", "kě")), heshui: word(unit("喝", "hē"), unit("水", "shuǐ")), honghua: word(unit("红", "hóng"), unit("花", "huā")),
};

const pronunciationLayouts: Record<string, MandarinPronunciationPhrase[]> = {
  "皮包": [phrase(readingWords.pibao)], "泡泡": [phrase(readingWords.paopao)], "米饭": [phrase(readingWords.mifan)], "方法": [phrase(readingWords.fangfa)],
  "地铁": [phrase(readingWords.ditie)], "泥土": [phrase(readingWords.nitu)], "轮到": [phrase(readingWords.lundao)], "蓝天": [phrase(readingWords.lantian)],
  "早茶": [phrase(readingWords.zaocha)], "纸伞": [phrase(readingWords.zhisan)], "出错": [phrase(readingWords.chucuo)], "热身": [phrase(readingWords.reshen)],
  "请进": [phrase(readingWords.qingjin)], "小区": [phrase(readingWords.xiaoqu)], "姐姐": [phrase(readingWords.jiejie)], "新鲜": [phrase(readingWords.xinxian)],
  "哥哥": [phrase(readingWords.gege)], "高兴": [phrase(readingWords.gaoxing)], "开口": [phrase(readingWords.kaikou)], "口渴": [phrase(readingWords.kouke)], "喝水": [phrase(readingWords.heshui)], "红花": [phrase(readingWords.honghua)],
  "我把皮包放在旁边，再去买米饭。": [
    phrase(word(unit("我", "Wǒ")), word(unit("把", "bǎ")), readingWords.pibao, word(unit("放", "fàng")), word(unit("在", "zài")), word(unit("旁", "páng"), unit("边，", "biān，"))),
    phrase(word(unit("再", "zài")), word(unit("去", "qù")), word(unit("买", "mǎi")), readingWords.mifan),
  ],
  "轮到你拿地图了，先找到那条路。": [
    phrase(readingWords.lundao, word(unit("你", "nǐ")), word(unit("拿", "ná")), word(unit("地", "dì"), unit("图", "tú")), word(unit("了，", "le，"))),
    phrase(word(unit("先", "xiān")), word(unit("找", "zhǎo"), unit("到", "dào")), word(unit("那", "nà")), word(unit("条", "tiáo")), word(unit("路。", "lù。"))),
  ],
  "蓝天下，一只小鸟落在泥土上。": [
    phrase(readingWords.lantian, word(unit("下，", "xià，")), word(unit("一", "yì")), word(unit("只", "zhī")), word(unit("小", "xiǎo"), unit("鸟", "niǎo")), word(unit("落", "luò")), word(unit("在", "zài")), readingWords.nitu, word(unit("上。", "shàng。"))),
  ],
  "早茶店门口放着一把纸伞。": [
    phrase(readingWords.zaocha, word(unit("店", "diàn")), word(unit("门", "mén"), unit("口", "kǒu")), word(unit("放", "fàng"), unit("着", "zhe")), word(unit("一", "yì"), unit("把", "bǎ")), readingWords.zhisan),
  ],
  "出错了别着急，先热身，再试一次。": [
    phrase(readingWords.chucuo, word(unit("了", "le")), word(unit("别", "bié")), word(unit("着", "zháo"), unit("急，", "jí，"))),
    phrase(word(unit("先", "xiān")), readingWords.reshen, word(unit("再", "zài")), word(unit("试", "shì")), word(unit("一", "yí"), unit("次。", "cì。"))),
  ],
  "姐姐说：“请进！这个小区的水果很新鲜。”": [
    phrase(readingWords.jiejie, word(unit("说：", "shuō：")), word(unit("“请", "Qǐng"), unit("进！", "jìn！"))),
    phrase(word(unit("这", "Zhè"), unit("个", "ge")), readingWords.xiaoqu, word(unit("的", "de")), word(unit("水", "shuǐ"), unit("果", "guǒ")), word(unit("很", "hěn")), word(unit("新", "xīn"), unit("鲜。”", "xiān。”"))),
  ],
  "星期天，姐姐坐地铁去小区的早茶店。": [
    phrase(word(unit("星", "Xīng"), unit("期", "qī"), unit("天，", "tiān，")), readingWords.jiejie, word(unit("坐", "zuò")), readingWords.ditie, word(unit("去", "qù")), readingWords.xiaoqu, word(unit("的", "de")), readingWords.zaocha, word(unit("店。", "diàn。"))),
  ],
  "门前摆着一把纸伞，服务员笑着说：\n“请进，请坐！”": [
    phrase(word(unit("门", "Mén"), unit("前", "qián")), word(unit("摆", "bǎi"), unit("着", "zhe")), word(unit("一", "yì"), unit("把", "bǎ")), readingWords.zhisan, word(unit("服", "fú"), unit("务", "wù"), unit("员", "yuán")), word(unit("笑", "xiào"), unit("着", "zhe")), word(unit("说：", "shuō："))),
    phrase(word(unit("“请", "Qǐng"), unit("进，", "jìn，")), word(unit("请", "qǐng"), unit("坐！”", "zuò！”"))),
  ],
  "姐姐点了一杯奶茶、两份点心。": [
    phrase(readingWords.jiejie, word(unit("点", "diǎn"), unit("了", "le")), word(unit("一", "yì"), unit("杯", "bēi")), word(unit("奶", "nǎi"), unit("茶、", "chá、")), word(unit("两", "liǎng"), unit("份", "fèn")), word(unit("点", "diǎn"), unit("心。", "xin。"))),
  ],
  "准备走时，她突然发现皮包不见了，\n急得四处找。": [
    phrase(word(unit("准", "Zhǔn"), unit("备", "bèi")), word(unit("走", "zǒu")), word(unit("时，", "shí，")), word(unit("她", "tā")), word(unit("突", "tū"), unit("然", "rán")), word(unit("发", "fā"), unit("现", "xiàn")), readingWords.pibao, word(unit("不", "bú"), unit("见", "jiàn"), unit("了，", "le，"))),
    phrase(word(unit("急", "jí"), unit("得", "de")), word(unit("四", "sì"), unit("处", "chù")), word(unit("找。", "zhǎo。"))),
  ],
  "服务员指着椅子下面说：\n“在这儿呢！”": [
    phrase(word(unit("服", "Fú"), unit("务", "wù"), unit("员", "yuán")), word(unit("指", "zhǐ"), unit("着", "zhe")), word(unit("椅", "yǐ"), unit("子", "zi")), word(unit("下", "xià"), unit("面", "miàn")), word(unit("说：", "shuō："))),
    phrase(word(unit("“在", "Zài")), word(unit("这儿", "zhèr")), word(unit("呢！”", "ne！”"))),
  ],
  "姐姐连忙道谢，\n自己也忍不住笑了。": [
    phrase(readingWords.jiejie, word(unit("连", "lián"), unit("忙", "máng")), word(unit("道", "dào"), unit("谢，", "xiè，"))),
    phrase(word(unit("自", "zì"), unit("己", "jǐ")), word(unit("也", "yě")), word(unit("忍", "rěn"), unit("不", "bú"), unit("住", "zhù")), word(unit("笑", "xiào"), unit("了。", "le。"))),
  ],
  "哥哥口渴了，喝口水吧。": [phrase(readingWords.gege, readingWords.kouke, word(unit("了，", "le，")), word(unit("喝", "hē"), unit("口", "kǒu")), word(unit("水", "shuǐ"), unit("吧。", "ba。")))],
  "看看这朵红花，哥哥说很好看。": [phrase(word(unit("看", "Kàn"), unit("看", "kan")), word(unit("这", "zhè")), word(unit("朵", "duǒ")), readingWords.honghua, readingWords.gege, word(unit("说", "shuō")), word(unit("很", "hěn")), word(unit("好", "hǎo"), unit("看。", "kàn。")))],
};

function formatSentencePinyin(value: string) {
  return value
    .replaceAll("，", ",")
    .replaceAll("、", ",")
    .replaceAll("。", ".")
    .replaceAll("！", "!")
    .replaceAll("？", "?")
    .replaceAll("：", ":")
    .replace(/([,:!?])(?=[^\s”’])/gu, "$1 ");
}

function formatSentencePronunciation(pronunciation: MandarinPronunciationPhrase[]) {
  return pronunciation.map((line) => ({
    words: line.words.map((readingWord) => ({
      units: readingWord.units.map((readingUnit) => ({
        ...readingUnit,
        pinyin: formatSentencePinyin(readingUnit.pinyin),
      })),
    })),
  }));
}

function addTranslation(item: MandarinTestItem): MandarinTestItem {
  const pronunciation = item.pronunciation ?? pronunciationLayouts[item.hanzi] ?? (item.pinyin ? [phrase(word(unit(item.hanzi, item.pinyin)))] : undefined);
  const isSentence = item.kind === "sentence";
  return {
    ...item,
    pinyin: isSentence && item.pinyin ? formatSentencePinyin(item.pinyin) : item.pinyin,
    translation: item.translation ?? translations[item.hanzi],
    pronunciation: pronunciation && isSentence ? formatSentencePronunciation(pronunciation) : pronunciation,
  };
}

const warmup: MandarinTestItem[] = [
  ["b", "b", "八", "bā", "lips"], ["p", "p", "爬", "pá", "lips"], ["m", "m", "妈", "mā", "lips"], ["f", "f", "发", "fā", "lips"],
  ["d", "d", "大", "dà", "middle"], ["t", "t", "他", "tā", "middle"], ["n", "n", "那", "nà", "middle"], ["l", "l", "拉", "lā", "middle"],
  ["z", "z", "走", "zǒu", "front"], ["c", "c", "擦", "cā", "front"], ["s", "s", "三", "sān", "front"],
  ["zh", "zh", "知", "zhī", "retroflex"], ["ch", "ch", "吃", "chī", "retroflex"], ["sh", "sh", "诗", "shī", "retroflex"], ["r", "r", "热", "rè", "retroflex"],
  ["j", "j", "鸡", "jī", "palatal"], ["q", "q", "七", "qī", "palatal"], ["x", "x", "西", "xī", "palatal"],
].map(([id, , hanzi, pinyin, group]) => addTranslation({ id: `warmup-${id}`, kind: "syllable" as const, hanzi, pinyin, group: group as MandarinFocusId }));

const words: MandarinTestItem[] = [
  ["pibao", "皮包", "píbāo", "lips"], ["paopao", "泡泡", "pàopao", "lips"], ["mifan", "米饭", "mǐfàn", "lips"], ["fangfa", "方法", "fāngfǎ", "lips"],
  ["ditie", "地铁", "dìtiě", "middle"], ["nitu", "泥土", "nítǔ", "middle"], ["lundao", "轮到", "lúndào", "middle"], ["lantian", "蓝天", "lántiān", "middle"],
  ["zaocha", "早茶", "zǎochá", "front"], ["zhisan", "纸伞", "zhǐsǎn", "retroflex"], ["chucuo", "出错", "chūcuò", "retroflex"], ["reshen", "热身", "rèshēn", "retroflex"],
  ["qingjin", "请进", "qǐngjìn", "palatal"], ["xiaoqu", "小区", "xiǎoqū", "palatal"], ["jiejie", "姐姐", "jiějie", "palatal"], ["xinxian", "新鲜", "xīnxiān", "palatal"],
].map(([id, hanzi, pinyin, group]) => addTranslation({ id: `word-${id}`, kind: "word" as const, hanzi, pinyin, group: group as MandarinFocusId }));

const sentences: MandarinTestItem[] = [
  ["1", "我把皮包放在旁边，再去买米饭。", "Wǒ bǎ píbāo fàng zài pángbiān，zài qù mǎi mǐfàn。"],
  ["2", "轮到你拿地图了，先找到那条路。", "Lúndào nǐ ná dìtú le，xiān zhǎodào nà tiáo lù。"],
  ["3", "蓝天下，一只小鸟落在泥土上。", "Lántiān xià，yì zhī xiǎoniǎo luò zài nítǔ shàng。"],
  ["4", "早茶店门口放着一把纸伞。", "Zǎochá diàn ménkǒu fàng zhe yì bǎ zhǐsǎn。"],
  ["5", "出错了别着急，先热身，再试一次。", "Chūcuò le bié zháojí，xiān rèshēn，zài shì yí cì。"],
  ["6", "姐姐说：“请进！这个小区的水果很新鲜。”", "Jiějie shuō：“Qǐng jìn！Zhège xiǎoqū de shuǐguǒ hěn xīnxiān。”"],
].map(([id, hanzi, pinyin]) => addTranslation({ id: `sentence-${id}`, kind: "sentence" as const, hanzi, pinyin }));

const story: MandarinTestItem[] = [
  addTranslation({ id: "story-1", kind: "sentence", hanzi: "星期天，姐姐坐地铁去小区的早茶店。", pinyin: "Xīngqītiān，jiějie zuò dìtiě qù xiǎoqū de zǎochá diàn。", translation: { en: "On Sunday, older sister took the subway to a morning-tea shop in the neighborhood.", ko: "일요일에 언니는 지하철을 타고 주거 단지의 아침 찻집에 갔다.", ja: "日曜日、お姉さんは地下鉄に乗って住宅団地の朝茶店へ行きました。", es: "El domingo, la hermana mayor tomó el metro hasta una casa de té matutino de la urbanización.", fr: "Dimanche, la grande sœur a pris le métro pour aller dans un salon de thé du matin, dans la résidence." } }),
  addTranslation({ id: "story-2", kind: "sentence", hanzi: "门前摆着一把纸伞，服务员笑着说：\n“请进，请坐！”", pinyin: "Mén qián bǎi zhe yì bǎ zhǐsǎn，fúwùyuán xiào zhe shuō：\n“Qǐng jìn，qǐng zuò！”", translation: { en: "A paper umbrella stood at the entrance. The server smiled and said: “Please come in, please sit down!”", ko: "입구에는 종이 우산 한 자루가 놓여 있었고, 직원은 웃으며 말했다. “들어오세요, 앉으세요!”", ja: "入り口には紙傘が置いてあり、店員は笑って言いました。「どうぞお入りください。お座りください！」", es: "Había un paraguas de papel en la entrada y el camarero sonrió: «¡Pase, siéntese!»", fr: "Un parapluie en papier était posé à l'entrée et le serveur a souri : « Entrez, asseyez-vous ! »" } }),
  addTranslation({ id: "story-3", kind: "sentence", hanzi: "姐姐点了一杯奶茶、两份点心。", pinyin: "Jiějie diǎn le yì bēi nǎichá、liǎng fèn diǎnxin。", translation: { en: "Older sister ordered a milk tea and two servings of dim sum.", ko: "언니는 밀크티 한 잔과 딤섬 두 접시를 주문했다.", ja: "お姉さんはミルクティーを一杯と点心を二人前注文しました。", es: "La hermana mayor pidió un té con leche y dos porciones de dim sum.", fr: "La grande sœur a commandé un thé au lait et deux portions de dim sum." } }),
  addTranslation({ id: "story-4", kind: "sentence", hanzi: "准备走时，她突然发现皮包不见了，\n急得四处找。", pinyin: "Zhǔnbèi zǒu shí，tā tūrán fāxiàn píbāo bú jiàn le，\njí de sìchù zhǎo。", translation: { en: "As she was about to leave, she suddenly found that her handbag was missing and anxiously looked everywhere.", ko: "떠나려던 때에 언니는 핸드백이 없어진 것을 발견하고 급히 여기저기 찾았다.", ja: "帰ろうとしたとき、ハンドバッグがなくなったことに気づき、あわててあちこち探しました。", es: "Cuando iba a irse, descubrió de repente que su bolso no estaba y buscó por todas partes con ansiedad.", fr: "Alors qu'elle allait partir, elle a soudain découvert que son sac à main avait disparu et a cherché partout avec anxiété." } }),
  addTranslation({ id: "story-5", kind: "sentence", hanzi: "服务员指着椅子下面说：\n“在这儿呢！”", pinyin: "Fúwùyuán zhǐ zhe yǐzi xiàmiàn shuō：\n“Zài zhèr ne！”", translation: { en: "The server pointed under a chair and said: “It is here!”", ko: "직원은 의자 아래를 가리키며 말했다. “여기 있어요!”", ja: "店員は椅子の下を指して言いました。「ここにありますよ！」", es: "El camarero señaló debajo de una silla y dijo: «¡Está aquí!»", fr: "Le serveur a montré le dessous d'une chaise et a dit : « Il est ici ! »" } }),
  addTranslation({ id: "story-6", kind: "sentence", hanzi: "姐姐连忙道谢，\n自己也忍不住笑了。", pinyin: "Jiějie liánmáng dàoxiè，\nzìjǐ yě rěn bú zhù xiào le。", translation: { en: "Older sister quickly thanked the server and could not help smiling too.", ko: "언니는 얼른 고맙다고 말하고 자신도 모르게 웃었다.", ja: "お姉さんは急いでお礼を言い、自分でも思わず笑ってしまいました。", es: "La hermana mayor le dio las gracias enseguida y no pudo evitar sonreír también.", fr: "La grande sœur l'a remercié aussitôt et n'a pas pu s'empêcher de sourire elle aussi." } }),
];

export const mandarinGkhSteps: Record<MandarinGkhStepId, MandarinTestItem[]> = {
  contrast: [
    { id: "gkh-contrast-1", kind: "word", hanzi: "歌 / 科 / 喝", contrastCards: [{ initial: "g", hanzi: "歌", pinyin: "gē", translation: translations["歌"] }, { initial: "k", hanzi: "科", pinyin: "kē", translation: translations["科"] }, { initial: "h", hanzi: "喝", pinyin: "hē", translation: translations["喝"] }] },
    { id: "gkh-contrast-2", kind: "word", hanzi: "古 / 苦 / 虎", contrastCards: [{ initial: "g", hanzi: "古", pinyin: "gǔ", translation: translations["古"] }, { initial: "k", hanzi: "苦", pinyin: "kǔ", translation: translations["苦"] }, { initial: "h", hanzi: "虎", pinyin: "hǔ", translation: translations["虎"] }] },
  ],
  words: [
    ["gkh-word-gongyuan", "公园", "gōngyuán"], ["gkh-word-guanggao", "广告", "guǎnggào"], ["gkh-word-gaolou", "高楼", "gāolóu"],
    ["gkh-word-kaike", "开课", "kāikè"], ["gkh-word-kankan", "看看", "kànkan"], ["gkh-word-kexue", "科学", "kēxué"],
    ["gkh-word-hehua", "荷花", "héhuā"], ["gkh-word-haifeng", "海风", "hǎifēng"], ["gkh-word-haohe", "好喝", "hǎohē"],
    ["gkh-word-gankuai", "赶快", "gǎnkuài"], ["gkh-word-kaihui", "开会", "kāihuì"], ["gkh-word-guohe", "过河", "guòhé"],
  ].map(([id, hanzi, pinyin]) => addTranslation({ id, kind: "word", hanzi, pinyin, group: "gkh" })),
  sentences: [
    addTranslation({ id: "gkh-sentence-1", kind: "sentence", group: "gkh", hanzi: "公园门口开了一家花店。", pinyin: "Gōngyuán ménkǒu kāi le yì jiā huādiàn.", pronunciation: [phrase(word(unit("公", "Gōng"), unit("园", "yuán")), word(unit("门", "mén"), unit("口", "kǒu")), word(unit("开", "kāi"), unit("了", "le")), word(unit("一", "yì"), unit("家", "jiā")), word(unit("花", "huā"), unit("店。", "diàn.")))] }),
    addTranslation({ id: "gkh-sentence-2", kind: "sentence", group: "gkh", hanzi: "花店刚开门，客人就来了。", pinyin: "Huādiàn gāng kāimén, kèrén jiù lái le.", pronunciation: [phrase(word(unit("花", "Huā"), unit("店", "diàn")), word(unit("刚", "gāng")), word(unit("开", "kāi"), unit("门，", "mén,")), word(unit("客", "kè"), unit("人", "rén")), word(unit("就", "jiù")), word(unit("来", "lái"), unit("了。", "le.")))] }),
    addTranslation({ id: "gkh-sentence-3", kind: "sentence", group: "gkh", hanzi: "赶快看看，这朵花多好看！", pinyin: "Gǎnkuài kànkan, zhè duǒ huā duō hǎokàn!", pronunciation: [phrase(word(unit("赶", "Gǎn"), unit("快", "kuài")), word(unit("看", "kàn"), unit("看，", "kan,")), word(unit("这", "zhè")), word(unit("朵", "duǒ")), word(unit("花", "huā")), word(unit("多", "duō")), word(unit("好", "hǎo"), unit("看！", "kàn!")))] }),
  ],
};

export const mandarinGkhWordGroups = {
  g: ["gkh-word-gongyuan", "gkh-word-guanggao", "gkh-word-gaolou"],
  k: ["gkh-word-kaike", "gkh-word-kankan", "gkh-word-kexue"],
  h: ["gkh-word-hehua", "gkh-word-haifeng", "gkh-word-haohe"],
  mixed: ["gkh-word-gankuai", "gkh-word-kaihui", "gkh-word-guohe"],
} as const;

export const mandarinGkhItems = Object.values(mandarinGkhSteps).flat();

export const mandarinTestStages: MandarinTestStage[] = [
  { id: "warmup", quickCount: 5, items: warmup },
  { id: "words", quickCount: 8, items: words },
  { id: "sentences", quickCount: 3, items: sentences },
  { id: "story", quickCount: 6, items: story },
  { id: "gkh", optional: true, quickCount: 3, items: mandarinGkhItems },
];

export const mandarinTestStory = story;

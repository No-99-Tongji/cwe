export const syllableInitials = "b p m f d t n l g k h j q x zh ch sh r z c s y w".split(" ");

export type SyllableGroupKey = "single" | "compound" | "frontNasal" | "backNasal" | "triple";

export type SyllableRow = {
  final: string;
  group: SyllableGroupKey;
  cells: Record<string, string>;
};

function syllableRow(group: SyllableGroupKey, final: string, items: string[]): SyllableRow {
  return {
    group,
    final,
    cells: Object.fromEntries(items.map((item) => {
      const [initial, syllable] = item.split(":");
      return [initial, syllable];
    })),
  };
}

// This is the course's reviewed spelling matrix. Keep it as the shared source
// of truth for the course table and the classroom whiteboard.
export const syllableRows: SyllableRow[] = [
  syllableRow("single", "a", ["b:ba", "p:pa", "m:ma", "f:fa", "d:da", "t:ta", "n:na", "l:la", "g:ga", "k:ka", "h:ha", "zh:zha", "ch:cha", "sh:sha", "z:za", "c:ca", "s:sa", "y:ya", "w:wa"]),
  syllableRow("single", "o", ["b:bo", "p:po", "m:mo", "f:fo", "l:lo", "y:yo", "w:wo"]),
  syllableRow("single", "e", ["m:me", "d:de", "t:te", "n:ne", "l:le", "g:ge", "k:ke", "h:he", "zh:zhe", "ch:che", "sh:she", "r:re", "z:ze", "c:ce", "s:se", "y:ye"]),
  syllableRow("single", "i", ["b:bi", "p:pi", "m:mi", "d:di", "t:ti", "n:ni", "l:li", "j:ji", "q:qi", "x:xi", "zh:zhi", "ch:chi", "sh:shi", "r:ri", "z:zi", "c:ci", "s:si", "y:yi"]),
  syllableRow("single", "u", ["b:bu", "p:pu", "m:mu", "f:fu", "d:du", "t:tu", "n:nu", "l:lu", "g:gu", "k:ku", "h:hu", "zh:zhu", "ch:chu", "sh:shu", "r:ru", "z:zu", "c:cu", "s:su", "w:wu"]),
  syllableRow("single", "ü", ["n:nü", "l:lü", "j:ju", "q:qu", "x:xu", "y:yu"]),
  syllableRow("compound", "ai", ["b:bai", "p:pai", "m:mai", "d:dai", "t:tai", "n:nai", "l:lai", "g:gai", "k:kai", "h:hai", "zh:zhai", "ch:chai", "sh:shai", "z:zai", "c:cai", "s:sai", "w:wai"]),
  syllableRow("compound", "ei", ["b:bei", "p:pei", "m:mei", "f:fei", "d:dei", "n:nei", "l:lei", "g:gei", "k:kei", "h:hei", "zh:zhei", "sh:shei", "z:zei", "w:wei"]),
  syllableRow("compound", "ui", ["d:dui", "t:tui", "g:gui", "k:kui", "h:hui", "zh:zhui", "ch:chui", "sh:shui", "r:rui", "z:zui", "c:cui", "s:sui"]),
  syllableRow("compound", "ao", ["b:bao", "p:pao", "m:mao", "d:dao", "t:tao", "n:nao", "l:lao", "g:gao", "k:kao", "h:hao", "zh:zhao", "ch:chao", "sh:shao", "r:rao", "z:zao", "c:cao", "s:sao", "y:yao"]),
  syllableRow("compound", "ou", ["p:pou", "m:mou", "f:fou", "d:dou", "t:tou", "n:nou", "l:lou", "g:gou", "k:kou", "h:hou", "zh:zhou", "ch:chou", "sh:shou", "r:rou", "z:zou", "c:cou", "s:sou", "y:you"]),
  syllableRow("compound", "iu", ["m:miu", "d:diu", "n:niu", "l:liu", "j:jiu", "q:qiu", "x:xiu"]),
  syllableRow("compound", "ie", ["b:bie", "p:pie", "m:mie", "d:die", "t:tie", "n:nie", "l:lie", "j:jie", "q:qie", "x:xie", "y:ye"]),
  syllableRow("compound", "üe", ["n:nüe", "l:lüe", "j:jue", "q:que", "x:xue", "y:yue"]),
  syllableRow("compound", "er", []),
  syllableRow("frontNasal", "an", ["b:ban", "p:pan", "m:man", "f:fan", "d:dan", "t:tan", "n:nan", "l:lan", "g:gan", "k:kan", "h:han", "zh:zhan", "ch:chan", "sh:shan", "r:ran", "z:zan", "c:can", "s:san", "y:yan", "w:wan"]),
  syllableRow("frontNasal", "en", ["b:ben", "p:pen", "m:men", "f:fen", "d:den", "n:nen", "g:gen", "k:ken", "h:hen", "zh:zhen", "ch:chen", "sh:shen", "r:ren", "z:zen", "c:cen", "s:sen", "w:wen"]),
  syllableRow("frontNasal", "in", ["b:bin", "p:pin", "m:min", "n:nin", "l:lin", "j:jin", "q:qin", "x:xin", "y:yin"]),
  syllableRow("frontNasal", "un", ["d:dun", "t:tun", "l:lun", "g:gun", "k:kun", "h:hun", "zh:zhun", "ch:chun", "sh:shun", "r:run", "z:zun", "c:cun", "s:sun"]),
  syllableRow("frontNasal", "ün", ["j:jun", "q:qun", "x:xun", "y:yun"]),
  syllableRow("backNasal", "ang", ["b:bang", "p:pang", "m:mang", "f:fang", "d:dang", "t:tang", "n:nang", "l:lang", "g:gang", "k:kang", "h:hang", "zh:zhang", "ch:chang", "sh:shang", "r:rang", "z:zang", "c:cang", "s:sang", "y:yang", "w:wang"]),
  syllableRow("backNasal", "eng", ["b:beng", "p:peng", "m:meng", "f:feng", "d:deng", "t:teng", "n:neng", "l:leng", "g:geng", "k:keng", "h:heng", "zh:zheng", "ch:cheng", "sh:sheng", "r:reng", "z:zeng", "c:ceng", "s:seng", "w:weng"]),
  syllableRow("backNasal", "ing", ["b:bing", "p:ping", "m:ming", "d:ding", "t:ting", "n:ning", "l:ling", "j:jing", "q:qing", "x:xing", "y:ying"]),
  syllableRow("backNasal", "ong", ["d:dong", "t:tong", "n:nong", "l:long", "g:gong", "k:kong", "h:hong", "zh:zhong", "ch:chong", "r:rong", "z:zong", "c:cong", "s:song", "y:yong"]),
  syllableRow("triple", "ia", ["d:dia", "l:lia", "j:jia", "q:qia", "x:xia"]),
  syllableRow("triple", "ian", ["b:bian", "p:pian", "m:mian", "d:dian", "t:tian", "n:nian", "l:lian", "j:jian", "q:qian", "x:xian"]),
  syllableRow("triple", "iang", ["n:niang", "l:liang", "j:jiang", "q:qiang", "x:xiang"]),
  syllableRow("triple", "iao", ["b:biao", "p:piao", "m:miao", "d:diao", "t:tiao", "n:niao", "l:liao", "j:jiao", "q:qiao", "x:xiao"]),
  syllableRow("triple", "iong", ["j:jiong", "q:qiong", "x:xiong"]),
  syllableRow("triple", "ua", ["g:gua", "k:kua", "h:hua", "zh:zhua", "ch:chua", "sh:shua", "r:rua"]),
  syllableRow("triple", "uai", ["g:guai", "k:kuai", "h:huai", "zh:zhuai", "ch:chuai", "sh:shuai"]),
  syllableRow("triple", "uan", ["d:duan", "t:tuan", "n:nuan", "l:luan", "g:guan", "k:kuan", "h:huan", "zh:zhuan", "ch:chuan", "sh:shuan", "r:ruan", "z:zuan", "c:cuan", "s:suan"]),
  syllableRow("triple", "uang", ["g:guang", "k:kuang", "h:huang", "zh:zhuang", "ch:chuang", "sh:shuang"]),
  syllableRow("triple", "uo", ["d:duo", "t:tuo", "n:nuo", "l:luo", "g:guo", "k:kuo", "h:huo", "zh:zhuo", "ch:chuo", "sh:shuo", "r:ruo", "z:zuo", "c:cuo", "s:suo"]),
  syllableRow("triple", "üan", ["j:juan", "q:quan", "x:xuan", "y:yuan"]),
];

export const courseFinalGroups = syllableRows.reduce<Record<SyllableGroupKey, string[]>>((groups, row) => {
  groups[row.group].push(row.final);
  return groups;
}, { single: [], compound: [], frontNasal: [], backNasal: [], triple: [] });

const zeroInitialSpellings: Record<string, string> = {
  a: "a", o: "o", e: "e", er: "er",
  i: "yi", ia: "ya", ie: "ye", iao: "yao", iu: "you", ian: "yan", iang: "yang", in: "yin", ing: "ying", iong: "yong",
  u: "wu", ua: "wa", uo: "wo", uai: "wai", ui: "wei", uan: "wan", un: "wen",
  ü: "yu", üe: "yue", üan: "yuan", ün: "yun",
};

export function resolveCourseSyllable(initial: string, final: string): string | null {
  if (!initial) return zeroInitialSpellings[final] || null;
  return syllableRows.find((row) => row.final === final)?.cells[initial] || null;
}

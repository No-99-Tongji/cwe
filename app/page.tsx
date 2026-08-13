"use client";

import { useEffect, useMemo, useState } from "react";

type Language = "zh" | "ko" | "en";
type Section = "learn" | "practice" | "progress";
type LessonKind = "initials" | "finals" | "tones" | "rules";
type GridMode = "pinyin" | "number" | "mixed";

const SUPABASE_URL = "https://afqefjnmkhscmenuqvqb.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_ZGSigYCZdMwpD0wqTm70kQ_5U7hP9sW";

const copy = {
  zh: {
    appName: "汉语拼音在线学习",
    brand: "Chinesewithease",
    learn: "拼音学习",
    practice: "拼音练习",
    progress: "学习进度",
    signIn: "登录",
    signOut: "退出",
    heroTitle: "从发音点读到拼音游戏，系统学习普通话拼音",
    heroText:
      "第一版原型已支持中文、韩语、英语界面，包含拼音卡片、AI 语音、数字挑战、本机成绩和 Supabase 登录入口。",
    startLesson: "开始学习",
    startGame: "开始练习",
    speak: "播放发音",
    learned: "标记已学",
    completed: "已学",
    initials: "声母",
    finals: "韵母",
    tones: "声调",
    rules: "拼音规则",
    overallProgress: "总体学习进度",
    cardsLearned: "已学习卡片",
    gameHistory: "历史成绩",
    leaderboard: "排行榜",
    localBoard: "本机榜",
    databaseReady: "Supabase 已配置，建表后可同步账号、进度和排行榜。",
    toneChallenge: "音译名声调挑战",
    numberChallenge: "数字挑战",
    typingGame: "拼音打字",
    listeningGame: "辨音练习",
    tongueTwister: "绕口令",
    conversation: "对话",
    checkAnswer: "检查答案",
    nextQuestion: "下一题",
    correct: "答对了",
    wrong: "再试一次",
    time: "用时",
    errors: "错误",
    accuracy: "正确率",
    gridSize: "方格",
    mode: "模式",
    loginTitle: "连接学习账号",
    email: "邮箱",
    password: "密码",
    createAccount: "注册",
    loginAction: "登录",
    guest: "游客模式",
    accountHint: "登录后可以为后续云端进度同步做准备。",
    aiVoiceHint: "当前使用浏览器 AI 语音尝试普通话发音；后续可替换真人录音。",
  },
  ko: {
    appName: "중국어 병음 온라인 학습",
    brand: "Chinesewithease",
    learn: "병음 학습",
    practice: "병음 연습",
    progress: "학습 진도",
    signIn: "로그인",
    signOut: "로그아웃",
    heroTitle: "발음 듣기부터 병음 게임까지, 표준 중국어 병음을 체계적으로 학습합니다",
    heroText:
      "첫 번째 프로토타입은 중국어, 한국어, 영어 UI, 병음 카드, AI 음성, 숫자 게임, 로컬 기록, Supabase 로그인 입구를 포함합니다.",
    startLesson: "학습 시작",
    startGame: "연습 시작",
    speak: "발음 듣기",
    learned: "학습 완료 표시",
    completed: "완료",
    initials: "성모",
    finals: "운모",
    tones: "성조",
    rules: "병음 규칙",
    overallProgress: "전체 학습 진도",
    cardsLearned: "학습한 카드",
    gameHistory: "기록",
    leaderboard: "순위표",
    localBoard: "기기 내 순위",
    databaseReady: "Supabase가 연결되었습니다. 테이블 생성 후 계정, 진도, 순위를 동기화할 수 있습니다.",
    toneChallenge: "음역어 성조 챌린지",
    numberChallenge: "숫자 챌린지",
    typingGame: "병음 타이핑",
    listeningGame: "발음 구별",
    tongueTwister: "잰말놀이",
    conversation: "대화",
    checkAnswer: "정답 확인",
    nextQuestion: "다음 문제",
    correct: "정답",
    wrong: "다시 시도",
    time: "시간",
    errors: "오답",
    accuracy: "정확도",
    gridSize: "격자",
    mode: "모드",
    loginTitle: "학습 계정 연결",
    email: "이메일",
    password: "비밀번호",
    createAccount: "가입",
    loginAction: "로그인",
    guest: "게스트 모드",
    accountHint: "로그인하면 이후 클라우드 학습 진도 동기화를 준비할 수 있습니다.",
    aiVoiceHint: "현재는 브라우저 AI 음성으로 표준 중국어 발음을 시도합니다. 이후 실제 녹음으로 교체할 수 있습니다.",
  },
  en: {
    appName: "Chinese Pinyin Online",
    brand: "Chinesewithease",
    learn: "Learn Pinyin",
    practice: "Practice",
    progress: "Progress",
    signIn: "Sign in",
    signOut: "Sign out",
    heroTitle: "Learn Mandarin pinyin through sound cards and focused games",
    heroText:
      "This first prototype includes Chinese, Korean, and English UI, pinyin cards, AI voice playback, number challenges, local scores, and a Supabase sign-in entry.",
    startLesson: "Start lesson",
    startGame: "Start practice",
    speak: "Play sound",
    learned: "Mark learned",
    completed: "Learned",
    initials: "Initials",
    finals: "Finals",
    tones: "Tones",
    rules: "Rules",
    overallProgress: "Overall progress",
    cardsLearned: "Cards learned",
    gameHistory: "History",
    leaderboard: "Leaderboard",
    localBoard: "Local board",
    databaseReady: "Supabase is configured. Accounts, progress, and leaderboards can sync after tables are created.",
    toneChallenge: "Loanword tone challenge",
    numberChallenge: "Number challenge",
    typingGame: "Pinyin typing",
    listeningGame: "Listening pairs",
    tongueTwister: "Tongue twisters",
    conversation: "Dialogues",
    checkAnswer: "Check",
    nextQuestion: "Next",
    correct: "Correct",
    wrong: "Try again",
    time: "Time",
    errors: "Errors",
    accuracy: "Accuracy",
    gridSize: "Grid",
    mode: "Mode",
    loginTitle: "Connect learning account",
    email: "Email",
    password: "Password",
    createAccount: "Create account",
    loginAction: "Sign in",
    guest: "Guest mode",
    accountHint: "Sign in prepares the app for cloud progress sync later.",
    aiVoiceHint: "The prototype uses browser AI speech for Mandarin playback. Real recordings can replace it later.",
  },
};

const initials = [
  ["b", "玻"], ["p", "坡"], ["m", "摸"], ["f", "佛"], ["d", "得"], ["t", "特"],
  ["n", "讷"], ["l", "勒"], ["g", "歌"], ["k", "科"], ["h", "喝"], ["j", "基"],
  ["q", "欺"], ["x", "希"], ["zh", "知"], ["ch", "蚩"], ["sh", "诗"], ["r", "日"],
  ["z", "资"], ["c", "雌"], ["s", "思"], ["y", "衣"], ["w", "乌"],
];

const finals = [
  ["a", "啊", "single"], ["o", "喔", "single"], ["e", "鹅", "single"], ["i", "衣", "single"],
  ["u", "乌", "single"], ["ü", "迂", "single"], ["ai", "哀", "compound"], ["ei", "诶", "compound"],
  ["ui", "威", "compound"], ["ao", "熬", "compound"], ["ou", "欧", "compound"], ["iu", "优", "compound"],
  ["ie", "耶", "compound"], ["üe", "约", "compound"], ["er", "耳", "special"], ["an", "安", "nasal"],
  ["en", "恩", "nasal"], ["in", "因", "nasal"], ["un", "温", "nasal"], ["ün", "晕", "nasal"],
  ["ang", "昂", "nasal"], ["eng", "亨", "nasal"], ["ing", "英", "nasal"], ["ong", "翁", "nasal"],
];

const rules = [
  { title: "ü 的书写", body: "j、q、x、y 后面的 ü 去掉两点，例如 ju、qu、xu、yu。" },
  { title: "标调规则", body: "有 a 先标 a，没有 a 找 o、e；i、u 并列标在后，轻声不标调。" },
  { title: "三声连读", body: "两个三声相连时，前一个三声通常读成接近二声，例如 nǐ hǎo。" },
  { title: "“一”的变调", body: "“一”在四声前读二声，在一、二、三声前读四声，单念或序数时读一声。" },
  { title: "“不”的变调", body: "“不”在四声前读二声，其他情况一般读四声。" },
  { title: "正词法", body: "普通话拼写以词为基本单位，常见双音节整体概念连写，例如 péngyou、duìbuqǐ。" },
];

const loanQuestions = [
  { plain: "Maidanglao", answer: "Màidāngláo", zh: "麦当劳", en: "McDonald's", ko: "맥도날드" },
  { plain: "Hanbaobao", answer: "Hànbǎobāo", zh: "汉堡包", en: "hamburger", ko: "햄버거" },
  { plain: "Beikehanmu", answer: "Bèikèhànmǔ", zh: "贝克汉姆", en: "Beckham", ko: "베컴" },
];

const numberWords = [
  ["1", "一", "yī"], ["2", "二", "èr"], ["3", "三", "sān"], ["4", "四", "sì"], ["5", "五", "wǔ"],
  ["6", "六", "liù"], ["7", "七", "qī"], ["8", "八", "bā"], ["9", "九", "jiǔ"], ["10", "十", "shí"],
  ["11", "十一", "shíyī"], ["12", "十二", "shíèr"], ["13", "十三", "shísān"], ["14", "十四", "shísì"],
  ["15", "十五", "shíwǔ"], ["16", "十六", "shíliù"], ["17", "十七", "shíqī"], ["18", "十八", "shíbā"],
  ["19", "十九", "shíjiǔ"], ["20", "二十", "èrshí"], ["21", "二十一", "èrshíyī"], ["22", "二十二", "èrshíèr"],
  ["23", "二十三", "èrshísān"], ["24", "二十四", "èrshísì"], ["25", "二十五", "èrshíwǔ"],
];

const twisters = [
  ["1", "吃葡萄不吐葡萄皮。", "p / t"],
  ["3", "八百标兵奔北坡。", "b / p"],
  ["5", "四是四，十是十。十四是十四，四十是四十。", "s / sh"],
  ["8", "牛郎恋刘娘，刘娘念牛郎。", "l / n"],
];

const learnMenu = [
  { label: "声母和韵母", kind: "group" },
  { label: "声母", kind: "item", lesson: "initials" },
  { label: "韵母", kind: "item", lesson: "finals" },
  { label: "拼读全表", kind: "group" },
  { label: "单韵母", kind: "item", lesson: "finals" },
  { label: "复韵母", kind: "item", lesson: "finals" },
  { label: "整体认读", kind: "item", lesson: "tones" },
  { label: "拼音规则", kind: "group" },
  { label: "i        →y", kind: "item", lesson: "rules" },
  { label: "u       →w", kind: "item", lesson: "rules" },
  { label: "ü", kind: "item", lesson: "rules" },
  { label: "声调标记规则", kind: "item", lesson: "rules" },
  { label: "三声连读", kind: "item", lesson: "rules" },
  { label: "“一”的变调", kind: "item", lesson: "rules" },
  { label: "“不”的变调", kind: "item", lesson: "rules" },
] as const;

const practiceMenu = [
  { label: "词", kind: "group" },
  { label: "音译名挑战", kind: "item" },
  { label: "数字挑战", kind: "item" },
  { label: "句 - 绕口令", kind: "group" },
  { label: "对话", kind: "group" },
  { label: "日常用语", kind: "item" },
  { label: "自我介绍", kind: "item" },
] as const;

function shuffle<T>(items: T[]) {
  return [...items].sort(() => Math.random() - 0.5);
}

function speak(text: string) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "zh-CN";
  utterance.rate = 0.78;
  window.speechSynthesis.speak(utterance);
}

export default function Home() {
  const [language, setLanguage] = useState<Language>("zh");
  const [section, setSection] = useState<Section>("learn");
  const [lesson, setLesson] = useState<LessonKind>("initials");
  const [learned, setLearned] = useState<string[]>([]);
  const [selectedCard, setSelectedCard] = useState("b");
  const [tonePick, setTonePick] = useState("Màidāngláo");
  const [toneResult, setToneResult] = useState("");
  const [gridSize, setGridSize] = useState(3);
  const [gridMode, setGridMode] = useState<GridMode>("mixed");
  const [cells, setCells] = useState<number[]>([]);
  const [nextNumber, setNextNumber] = useState(1);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [errors, setErrors] = useState(0);
  const [history, setHistory] = useState<Array<{ size: number; seconds: number; errors: number; accuracy: number; date: string }>>([]);
  const [account, setAccount] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authMessage, setAuthMessage] = useState("");

  const t = copy[language];
  const lessonCards = lesson === "initials" ? initials : finals.map(([p, h]) => [p, h]);
  const totalCards = initials.length + finals.length + rules.length + 5;
  const progressPct = Math.round((learned.length / totalCards) * 100);

  useEffect(() => {
    const savedLang = window.localStorage.getItem("pinyin-lang") as Language | null;
    const savedLearned = window.localStorage.getItem("pinyin-learned");
    const savedHistory = window.localStorage.getItem("pinyin-history");
    const savedAccount = window.localStorage.getItem("pinyin-account");
    if (savedLang) setLanguage(savedLang);
    if (savedLearned) setLearned(JSON.parse(savedLearned));
    if (savedHistory) setHistory(JSON.parse(savedHistory));
    if (savedAccount) setAccount(savedAccount);
    resetGrid(3);
  }, []);

  useEffect(() => {
    window.localStorage.setItem("pinyin-lang", language);
  }, [language]);

  useEffect(() => {
    window.localStorage.setItem("pinyin-learned", JSON.stringify(learned));
  }, [learned]);

  useEffect(() => {
    window.localStorage.setItem("pinyin-history", JSON.stringify(history));
  }, [history]);

  useEffect(() => {
    if (!startedAt) return;
    const timer = window.setInterval(() => {
      setElapsed((Date.now() - startedAt) / 1000);
    }, 120);
    return () => window.clearInterval(timer);
  }, [startedAt]);

  function markLearned(id: string) {
    setLearned((prev) => (prev.includes(id) ? prev : [...prev, id]));
  }

  function resetGrid(size = gridSize) {
    setGridSize(size);
    setCells(shuffle(Array.from({ length: size * size }, (_, i) => i + 1)));
    setNextNumber(1);
    setStartedAt(null);
    setElapsed(0);
    setErrors(0);
  }

  function cellLabel(num: number) {
    const data = numberWords[num - 1];
    if (!data) return String(num);
    if (gridMode === "pinyin") return data[2];
    if (gridMode === "number") return `${data[0]} ${data[1]}`;
    return shuffle([data[0], data[1], data[2]])[0];
  }

  function clickCell(num: number) {
    if (!startedAt) {
      setStartedAt(Date.now());
      speak(numberWords[0][1]);
    }
    if (num !== nextNumber) {
      setErrors((value) => value + 1);
      if (navigator.vibrate) navigator.vibrate(80);
      speak(numberWords[nextNumber - 1]?.[1] ?? String(nextNumber));
      return;
    }
    const next = nextNumber + 1;
    setNextNumber(next);
    if (next > gridSize * gridSize) {
      const seconds = startedAt ? (Date.now() - startedAt) / 1000 : elapsed;
      const accuracy = Math.round(((gridSize * gridSize) / (gridSize * gridSize + errors)) * 100);
      const record = { size: gridSize, seconds: Number(seconds.toFixed(2)), errors, accuracy, date: new Date().toLocaleString() };
      setHistory((prev) => [record, ...prev].slice(0, 12));
      setStartedAt(null);
      setElapsed(seconds);
      return;
    }
    speak(numberWords[next - 1]?.[1] ?? String(next));
  }

  async function auth(action: "signup" | "signin") {
    setAuthMessage("");
    if (!email || !password) {
      setAuthMessage("Please enter email and password.");
      return;
    }
    const endpoint =
      action === "signup"
        ? `${SUPABASE_URL}/auth/v1/signup`
        : `${SUPABASE_URL}/auth/v1/token?grant_type=password`;
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          apikey: SUPABASE_PUBLISHABLE_KEY,
          Authorization: `Bearer ${SUPABASE_PUBLISHABLE_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ email, password }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.msg || data.error_description || "Auth failed");
      const label = data.user?.email || email;
      setAccount(label);
      window.localStorage.setItem("pinyin-account", label);
      setAuthMessage(action === "signup" ? "Account created. Check email if confirmation is required." : "Signed in.");
    } catch (error) {
      setAuthMessage(error instanceof Error ? error.message : "Auth failed");
    }
  }

  const bestScores = useMemo(
    () => [...history].sort((a, b) => a.seconds - b.seconds || a.errors - b.errors).slice(0, 5),
    [history],
  );

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand-lockup">
          <div className="logo-mark">汉</div>
          <div>
            <strong>{t.appName}</strong>
            <span>{t.brand}</span>
          </div>
        </div>
        <nav className="main-tabs" aria-label="Primary">
          {(["learn", "practice", "progress"] as Section[]).map((item) => (
            <button key={item} className={section === item ? "active" : ""} onClick={() => setSection(item)}>
              {t[item]}
            </button>
          ))}
        </nav>
        <div className="top-actions">
          <select value={language} onChange={(event) => setLanguage(event.target.value as Language)} aria-label="Language">
            <option value="zh">中文</option>
            <option value="ko">한국어</option>
            <option value="en">English</option>
          </select>
          <button
            className="ghost-button"
            onClick={() => {
              if (account) {
                setAccount("");
                window.localStorage.removeItem("pinyin-account");
              } else {
                setSection("progress");
              }
            }}
          >
            {account ? t.signOut : t.signIn}
          </button>
        </div>
      </header>

      <section className="ppt-stage">
        <div className="ppt-main">
          {section === "learn" && (
            <div className="lesson-area">
              <div className="home-placeholder">
                <p>{t.heroTitle}</p>
                <span>{t.heroText}</span>
              </div>
            {lesson !== "rules" && lesson !== "tones" && (
              <>
                <div className="section-heading">
                  <h2>{lesson === "initials" ? t.initials : t.finals}</h2>
                  <span>{lessonCards.length} cards</span>
                </div>
                <div className="card-grid">
                  {lessonCards.map(([pinyin, hanzi]) => (
                    <button
                      key={pinyin}
                      className={selectedCard === pinyin ? "pinyin-card selected" : "pinyin-card"}
                      onClick={() => {
                        setSelectedCard(pinyin);
                        speak(String(hanzi));
                      }}
                    >
                      <strong>{pinyin}</strong>
                      <span>{hanzi}</span>
                    </button>
                  ))}
                </div>
                <article className="detail-card">
                  <div>
                    <span className="micro-label">{lesson === "initials" ? t.initials : t.finals}</span>
                    <h3>{selectedCard}</h3>
                    <p>
                      {selectedCard} · {lesson === "initials" ? "声母发音卡" : "四声练习卡"} · Mandarin pinyin
                    </p>
                  </div>
                  <div className="detail-actions">
                    <button onClick={() => speak(selectedCard)}>{t.speak}</button>
                    <button className="secondary" onClick={() => markLearned(`${lesson}-${selectedCard}`)}>
                      {learned.includes(`${lesson}-${selectedCard}`) ? t.completed : t.learned}
                    </button>
                  </div>
                </article>
              </>
            )}

            {lesson === "tones" && (
              <div className="tone-layout">
                {["ā", "á", "ǎ", "à", "a"].map((tone, index) => (
                  <button key={tone} onClick={() => speak(tone)} className="tone-card">
                    <strong>{tone}</strong>
                    <span>{["一声", "二声", "三声", "四声", "轻声"][index]}</span>
                  </button>
                ))}
              </div>
            )}

            {lesson === "rules" && (
              <div className="rule-list">
                {rules.map((rule) => (
                  <article key={rule.title}>
                    <h3>{rule.title}</h3>
                    <p>{rule.body}</p>
                    <button onClick={() => markLearned(`rule-${rule.title}`)}>{t.learned}</button>
                  </article>
                ))}
              </div>
            )}
            </div>
          )}

          {section === "practice" && (
            <section className="practice-grid">
          <article className="practice-card tone-challenge">
            <div className="section-heading">
              <h2>{t.toneChallenge}</h2>
              <span>Level 1</span>
            </div>
            <p className="plain-pinyin">{loanQuestions[0].plain}</p>
            <div className="tone-buttons">
              {["Màidāngláo", "Máidǎnglāo", "Maidānglǎo"].map((option) => (
                <button key={option} className={tonePick === option ? "active" : ""} onClick={() => setTonePick(option)}>
                  {option}
                </button>
              ))}
            </div>
            <button onClick={() => setToneResult(tonePick === loanQuestions[0].answer ? t.correct : t.wrong)}>{t.checkAnswer}</button>
            {toneResult && (
              <div className="answer-strip">
                <strong>{toneResult}</strong>
                <span>{loanQuestions[0].zh} · {loanQuestions[0].en} · {loanQuestions[0].ko}</span>
              </div>
            )}
          </article>

          <article className="practice-card schulte-card">
            <div className="section-heading">
              <h2>{t.numberChallenge}</h2>
              <span>{t.time}: {elapsed.toFixed(1)}s</span>
            </div>
            <div className="game-toolbar">
              <label>
                {t.gridSize}
                <select value={gridSize} onChange={(event) => resetGrid(Number(event.target.value))}>
                  {[2, 3, 4, 5].map((size) => <option key={size} value={size}>{size}×{size}</option>)}
                </select>
              </label>
              <label>
                {t.mode}
                <select value={gridMode} onChange={(event) => setGridMode(event.target.value as GridMode)}>
                  <option value="mixed">Mixed</option>
                  <option value="number">数字</option>
                  <option value="pinyin">Pinyin</option>
                </select>
              </label>
              <button onClick={() => resetGrid()}>Restart</button>
            </div>
            <div className="target-row">
              <span>Next: {nextNumber <= gridSize * gridSize ? numberWords[nextNumber - 1]?.[2] : "Done"}</span>
              <button onClick={() => speak(numberWords[Math.min(nextNumber, gridSize * gridSize) - 1]?.[1])}>{t.speak}</button>
            </div>
            <div className="number-grid" style={{ gridTemplateColumns: `repeat(${gridSize}, 1fr)` }}>
              {cells.map((num) => (
                <button key={num} className={num < nextNumber ? "done" : ""} onClick={() => clickCell(num)}>
                  {num < nextNumber ? `${num} ${numberWords[num - 1]?.[1]}` : cellLabel(num)}
                </button>
              ))}
            </div>
            <div className="stats-row">
              <span>{t.errors}: {errors}</span>
              <span>{t.accuracy}: {Math.round(((Math.max(nextNumber - 1, 0)) / Math.max(nextNumber - 1 + errors, 1)) * 100)}%</span>
            </div>
          </article>

          <article className="practice-card compact-list">
            <h2>{t.typingGame}</h2>
            <p>han4bao3bao1 → hànbǎobāo</p>
            <h2>{t.listeningGame}</h2>
            <p>学习 vs 休息 · 买书 vs 卖书 · 睡觉 vs 水饺</p>
            <h2>{t.conversation}</h2>
            <p>对不起 / 没关系 · 谢谢 / 不客气 · 我叫...</p>
          </article>

          <article className="practice-card twister-card">
            <h2>{t.tongueTwister}</h2>
            {twisters.map(([level, text, focus]) => (
              <button key={level} onClick={() => speak(text)}>
                <span>Lv.{level}</span>
                <strong>{text}</strong>
                <em>{focus}</em>
              </button>
            ))}
          </article>
            </section>
          )}

          {section === "progress" && (
            <section className="progress-layout">
          <article className="progress-card">
            <h2>{t.overallProgress}</h2>
            <div className="progress-ring" style={{ "--progress": `${progressPct}%` } as React.CSSProperties}>
              <span>{progressPct}%</span>
            </div>
            <p>{t.cardsLearned}: {learned.length} / {totalCards}</p>
            <p>{t.databaseReady}</p>
          </article>

          <article className="progress-card account-card">
            <h2>{t.loginTitle}</h2>
            {account ? (
              <>
                <p>{account}</p>
                <button onClick={() => {
                  setAccount("");
                  window.localStorage.removeItem("pinyin-account");
                }}>{t.signOut}</button>
              </>
            ) : (
              <>
                <input value={email} onChange={(event) => setEmail(event.target.value)} placeholder={t.email} type="email" />
                <input value={password} onChange={(event) => setPassword(event.target.value)} placeholder={t.password} type="password" />
                <div className="split-actions">
                  <button onClick={() => auth("signin")}>{t.loginAction}</button>
                  <button className="secondary" onClick={() => auth("signup")}>{t.createAccount}</button>
                </div>
                <p>{t.accountHint}</p>
                {authMessage && <strong className="auth-message">{authMessage}</strong>}
              </>
            )}
          </article>

          <article className="progress-card">
            <h2>{t.localBoard}</h2>
            <div className="score-list">
              {bestScores.length === 0 && <p>{t.guest}</p>}
              {bestScores.map((score, index) => (
                <div key={`${score.date}-${index}`}>
                  <strong>#{index + 1} · {score.size}×{score.size}</strong>
                  <span>{score.seconds}s · {score.errors} {t.errors} · {score.accuracy}%</span>
                </div>
              ))}
            </div>
          </article>
            </section>
          )}
        </div>

        <aside className="ppt-menu">
          {section === "learn" && learnMenu.map((item, index) => (
            <button
              key={`${item.label}-${index}`}
              className={`${item.kind === "group" ? "menu-group" : "menu-item"} ${"lesson" in item && item.lesson === lesson ? "active" : ""}`}
              onClick={() => {
                if ("lesson" in item) setLesson(item.lesson);
              }}
            >
              {item.kind === "group" ? "▼ " : ""}
              {item.label}
            </button>
          ))}
          {section === "practice" && practiceMenu.map((item, index) => (
            <button key={`${item.label}-${index}`} className={item.kind === "group" ? "menu-group" : "menu-item"}>
              {item.kind === "group" ? "▼ " : ""}
              {item.label}
            </button>
          ))}
          {section === "progress" && (
            <>
              <button className="menu-group">▼ {t.progress}</button>
              <button className="menu-item">{t.overallProgress}</button>
              <button className="menu-item">{t.loginTitle}</button>
              <button className="menu-item">{t.localBoard}</button>
            </>
          )}
          <div className="ppt-menu-note">
            {section === "learn" ? t.aiVoiceHint : t.databaseReady}
          </div>
        </aside>
      </section>
    </main>
  );
}

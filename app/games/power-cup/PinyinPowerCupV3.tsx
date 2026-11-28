"use client";

import "./power-cup-v3.css";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CartoonArrowButton } from "../../components/CartoonArrowButton";
import { PowerCupScene } from "./PowerCupScene";
import {
  allPowerCupModules,
  applyPowerCupTile,
  canSwap,
  canTrip,
  canChickenFollow,
  createTurnSnapshot,
  createQuestionDeck,
  recycleQuestionDeck,
  followDistance,
  isCorrectTonePlacement,
  movePowerCupPlayer,
  powerCupAthletes,
  powerCupTileMarker,
  powerCupTrack,
  resolveTrip,
  recordTurnPositionChange,
  rollPowerCupDie,
  scoreRace,
  shuffled,
  type PowerCupAthleteId,
  type PowerCupDifficulty,
  type PowerCupMode,
  type PowerCupModule,
  type PowerCupPlayer,
  type PowerCupQuestion,
  type PowerCupTurnSnapshot,
} from "./power-cup-engine";
import { getPowerCupQuestionText, getPowerCupToneName } from "./question-i18n";

type UiLocale = "zh" | "en" | "ko" | "ja" | "es" | "fr";
type GamePhase = "setup" | "teamHandoff" | "teamPick" | "athleteHandoff" | "athletePick" | "question" | "retry" | "recovery" | "teacherCheck" | "feedback" | "roll" | "reroll" | "skill" | "awards" | "final";
type Feedback = { correct: boolean; correction?: string; message: string } | null;
type MoveSnapshot = PowerCupTurnSnapshot | null;
type BoardNotice = {
  icon: string;
  text: string;
  kind: "dice" | "star" | "move" | "trip" | "shield" | "skill" | "recover";
  athlete?: PowerCupAthleteId;
} | null;

const athleteOrder: PowerCupAthleteId[] = ["rabbit", "chicken", "pony", "cow", "grayPointedEar", "fox"];
const playerColors = ["#f05c65", "#438ee8", "#61b65b", "#9165cd"];

// These are fixed ZIZIZOO character names, not translated animal descriptions.
const athleteDisplayNames: Record<UiLocale, Record<PowerCupAthleteId, string>> = {
  zh: { rabbit: "兔牙牙", chicken: "鸡早早", pony: "马粉粉", cow: "牛花花", grayPointedEar: "狼酷酷", fox: "狐聪聪" },
  en: { rabbit: "兔牙牙", chicken: "鸡早早", pony: "马粉粉", cow: "牛花花", grayPointedEar: "狼酷酷", fox: "狐聪聪" },
  ko: { rabbit: "兔牙牙", chicken: "鸡早早", pony: "马粉粉", cow: "牛花花", grayPointedEar: "狼酷酷", fox: "狐聪聪" },
  ja: { rabbit: "兔牙牙", chicken: "鸡早早", pony: "马粉粉", cow: "牛花花", grayPointedEar: "狼酷酷", fox: "狐聪聪" },
  es: { rabbit: "兔牙牙", chicken: "鸡早早", pony: "马粉粉", cow: "牛花花", grayPointedEar: "狼酷酷", fox: "狐聪聪" },
  fr: { rabbit: "兔牙牙", chicken: "鸡早早", pony: "马粉粉", cow: "牛花花", grayPointedEar: "狼酷酷", fox: "狐聪聪" },
};

const resetViewCopy: Record<UiLocale, string> = {
  zh: "回到默认视角", en: "Reset view", ko: "기본 시점", ja: "視点を戻す", es: "Restablecer vista", fr: "Réinitialiser la vue",
};

type PowerCupNoticeCopy = {
  leap: string;
  follow: (steps: number) => string;
  reroll: string;
  block: string;
  trip: (target: string) => string;
  swap: (target: string) => string;
  star: string;
  boost: (steps: string) => string;
  back: (steps: string) => string;
  tripped: string;
  recover: string;
  shield: string;
};

const boardNoticeCopy: Record<UiLocale, PowerCupNoticeCopy> = {
  zh: { leap: "飞跃 +2格！", follow: (steps) => `跟跑 +${steps}格！`, reroll: "再掷一次！", block: "挡住了！", trip: (target) => `绊倒 ${target}！`, swap: (target) => `和 ${target} 换位！`, star: "+1", boost: (steps) => `+${steps}`, back: (steps) => `−${steps}`, tripped: "绊倒！", recover: "起身！", shield: "挡住！" },
  en: { leap: "Leap +2!", follow: (steps) => `Follow +${steps}!`, reroll: "Roll again!", block: "Blocked!", trip: (target) => `Trip ${target}!`, swap: (target) => `Swap with ${target}!`, star: "+1", boost: (steps) => `+${steps}`, back: (steps) => `−${steps}`, tripped: "Tripped!", recover: "Up again!", shield: "Blocked!" },
  ko: { leap: "점프 +2칸!", follow: (steps) => `따라가기 +${steps}칸!`, reroll: "한 번 더 굴리기!", block: "막았어요!", trip: (target) => `${target}을 넘어뜨렸어요!`, swap: (target) => `${target}과 자리 바꾸기!`, star: "+1", boost: (steps) => `+${steps}`, back: (steps) => `−${steps}`, tripped: "넘어졌어요!", recover: "일어섰어요!", shield: "막았어요!" },
  ja: { leap: "ジャンプ +2マス！", follow: (steps) => `追走 +${steps}マス！`, reroll: "もう一度振る！", block: "防いだ！", trip: (target) => `${target}を転ばせた！`, swap: (target) => `${target}と交換！`, star: "+1", boost: (steps) => `+${steps}`, back: (steps) => `−${steps}`, tripped: "転んだ！", recover: "立ち上がった！", shield: "防いだ！" },
  es: { leap: "¡Salta +2!", follow: (steps) => `¡Sigue +${steps}!`, reroll: "¡Tira otra vez!", block: "¡Bloqueado!", trip: (target) => `¡Haz tropezar a ${target}!`, swap: (target) => `¡Cambia con ${target}!`, star: "+1", boost: (steps) => `+${steps}`, back: (steps) => `−${steps}`, tripped: "¡Tropiezo!", recover: "¡De pie!", shield: "¡Bloqueado!" },
  fr: { leap: "Bond +2 !", follow: (steps) => `Suit +${steps} !`, reroll: "Relance !", block: "Bloqué !", trip: (target) => `Fais tomber ${target} !`, swap: (target) => `Échange avec ${target} !`, star: "+1", boost: (steps) => `+${steps}`, back: (steps) => `−${steps}`, tripped: "Chute !", recover: "Debout !", shield: "Bloqué !" },
};

const teacherReadingCopy: Record<UiLocale, { pass: string; retry: string }> = {
  zh: { pass: "教师确认通过", retry: "请再读一次" },
  en: { pass: "Teacher: pass", retry: "Read again" },
  ko: { pass: "교사 확인: 통과", retry: "다시 읽기" },
  ja: { pass: "教師が合格を確認", retry: "もう一度読む" },
  es: { pass: "Docente: aprobado", retry: "Leer otra vez" },
  fr: { pass: "Enseignant : validé", retry: "Lire encore" },
};

const boardLegendCopy: Record<UiLocale, { star: string; boost: string; back: string; trip: string }> = {
  zh: { star: "星星 +1", boost: "前进", back: "后退", trip: "绊倒" },
  en: { star: "Star +1", boost: "Move forward", back: "Move back", trip: "Trip" },
  ko: { star: "별 +1", boost: "전진", back: "후진", trip: "넘어짐" },
  ja: { star: "星 +1", boost: "前進", back: "後退", trip: "転倒" },
  es: { star: "Estrella +1", boost: "Avanzar", back: "Retroceder", trip: "Tropiezo" },
  fr: { star: "Étoile +1", boost: "Avancer", back: "Reculer", trip: "Chute" },
};

const copy: Record<UiLocale, Record<string, string>> = {
  zh: {
    title: "拼音超能杯", subtitle: "Pinyin Power Cup", back: "返回游戏列表", rules: "规则", close: "关闭", start: "开始超能杯", mode: "参与方式", ai: "AI 对战", classroom: "课堂轮流", players: "玩家人数", difficulty: "难度", modules: "题目模块", chooseThree: "选择 3 名动物运动员", confirmTeam: "确认队伍", quickTeam: "随机组队", passDevice: "请把设备交给", showSelection: "查看我的选择", selectAthlete: "秘密选择本场运动员", race: "第 {race} 场 / 共 3 场", score: "积分", stars: "星星", turn: "轮到", answer: "回答挑战", retry: "再试一次", correction: "正确答案", correct: "答对了！", incorrect: "再想一想", roll: "掷骰子", rolling: "掷骰中…", reroll: "幸运重掷", keepRoll: "保留点数", useSkill: "使用技能", skipSkill: "结束回合", recovering: "倒地恢复", recoveryInfo: "完成这题后起身，本回合不移动。", awards: "本场颁奖", nextRace: "下一场", finish: "三场比赛完成！", champion: "总冠军", sharedChampion: "并列总冠军", playAgain: "再玩一次", setup: "返回设置", review: "待复习", reviewQuestion: "复习题库", noReview: "本局没有待复习题。", webglFallback: "3D 渲染不可用，已切换为平面棋盘。", safe: "安全格", finished: "已到终点", aiThinking: "AI 正在行动…", phaseWarmup: "热身", phaseChallenge: "挑战", phaseSprint: "冲刺", starGain: "获得 1 颗星星", trip: "被绊倒，下回合先复习", blockCow: "奶牛挡住了绊倒", blockShield: "保护状态挡住了绊倒", change: "换位", follow: "小鸡跟随前进", skillLeap: "兔子跳跃 +2", skillTrip: "尖耳角色绊倒", skillSwap: "狐狸换位", skillReroll: "小马幸运重掷", skillCow: "奶牛防绊", moduleInitialFinal: "声母 / 韵母", moduleToneRecognition: "声调识别", moduleTonePlacement: "声调位置", moduleNeutralTone: "轻声", moduleSandhi: "变调", moduleSpellingRules: "拼写规则", easy: "Easy", normal: "Normal", hard: "Hard", athleteRabbit: "黄兔", athleteChicken: "白鸡", athletePony: "粉色小马", athleteCow: "奶牛", athleteGrayPointedEar: "灰色尖耳", athleteFox: "狐狸", detailRabbit: "答对并掷骰移动后，若越过对手可跳跃 +2。", detailChicken: "同格起步时，行动结束后跟随前进，最多 3 格。", detailPony: "首次掷到 1 或 2，可选择重掷一次。", detailCow: "第一次被绊倒时自动挡住并消耗技能。", detailGrayPointedEar: "答对后可绊倒同格或前方 1 格的对手。", detailFox: "答对后可与前方 1–3 格的对手换位。", readingOnly: "本轮使用拼音认读、文字规则辨认和标调操作。", chooseTarget: "选择目标", rules1: "每位玩家组建 3 名动物队伍；三场比赛中每名运动员只能出场一次。", rules2: "轮到你时先完成一道拼音挑战，再掷六面骰移动。", rules3: "落到格子只结算当前格一次：星星、推进、后退或绊倒不会连锁。", rules4: "倒地后下一回合先做一题复习，显示纠正后起身，该回合不移动。", rules5: "每场必须等所有玩家到达终点才颁奖：第一名 3 分、第二名 2 分，星星每颗 1 分。", rules6: "兔跳、鸡跟随、小马重掷、奶牛防绊、尖耳绊倒、狐狸换位每场最多一次。",
  },
  en: {
    title: "Pinyin Power Cup", subtitle: "A three-race pinyin board game", back: "Back to games", rules: "Rules", close: "Close", start: "Start Power Cup", mode: "Play mode", ai: "Play with AI", classroom: "Classroom turns", players: "Players", difficulty: "Difficulty", modules: "Question modules", chooseThree: "Choose 3 animal athletes", confirmTeam: "Confirm team", quickTeam: "Random team", passDevice: "Pass the device to", showSelection: "Show my selection", selectAthlete: "Secretly choose this race's athlete", race: "Race {race} of 3", score: "Score", stars: "Stars", turn: "Turn", answer: "Answer the challenge", retry: "Try once more", correction: "Correct answer", correct: "Correct!", incorrect: "Think again", roll: "Roll the die", rolling: "Rolling…", reroll: "Lucky reroll", keepRoll: "Keep this roll", useSkill: "Use skill", skipSkill: "End turn", recovering: "Stand up round", recoveryInfo: "Answer once to stand up. You do not move this turn.", awards: "Race awards", nextRace: "Next race", finish: "All three races are complete!", champion: "Grand champion", sharedChampion: "Shared champions", playAgain: "Play again", setup: "Back to setup", review: "Review", reviewQuestion: "Review questions", noReview: "No review items in this match.", webglFallback: "3D rendering is unavailable. A flat board is shown instead.", safe: "Safe tile", finished: "Finished", aiThinking: "AI is taking a turn…", phaseWarmup: "Warm-up", phaseChallenge: "Challenge", phaseSprint: "Sprint", starGain: "Collected 1 star", trip: "Tripped. Review on your next turn.", blockCow: "The cow blocked the trip", blockShield: "Protection blocked the trip", change: "Swapped places", follow: "The chicken followed", skillLeap: "Rabbit leap +2", skillTrip: "Pointed-ear trip", skillSwap: "Fox swap", skillReroll: "Pony lucky reroll", skillCow: "Cow anti-trip", moduleInitialFinal: "Initials / finals", moduleToneRecognition: "Tone recognition", moduleTonePlacement: "Tone placement", moduleNeutralTone: "Neutral tone", moduleSandhi: "Tone sandhi", moduleSpellingRules: "Spelling rules", easy: "Easy", normal: "Normal", hard: "Hard", athleteRabbit: "Yellow Rabbit", athleteChicken: "White Chicken", athletePony: "Pink Pony", athleteCow: "Cow", athleteGrayPointedEar: "Gray Pointed Ear", athleteFox: "Fox", detailRabbit: "After a correct answer and die move, leap +2 if you passed an opponent.", detailChicken: "If it began on the mover's tile, follow after the turn, up to 3 spaces.", detailPony: "After a first roll of 1 or 2, choose one reroll.", detailCow: "Automatically blocks its first real trip each race.", detailGrayPointedEar: "After a correct answer, trip an upright opponent on your tile or 1 ahead.", detailFox: "After a correct answer, swap with an upright opponent 1–3 ahead.", readingOnly: "This match uses pinyin reading, written-rule checks, and tone placement.", chooseTarget: "Choose a target", rules1: "Build a team of 3 animal athletes. Each athlete races only once across three races.", rules2: "Answer one pinyin challenge, then roll a real six-sided die to move.", rules3: "Only the tile you land on resolves once: stars, boosts, set-backs, and trips never chain.", rules4: "A tripped athlete reviews one question on the next turn, stands up after correction, and does not move that turn.", rules5: "Every player must finish before awards: 3 points for first, 2 for second, plus 1 per star.", rules6: "Leap, follow, reroll, anti-trip, trip, and swap can each be used once per race.",
  },
  ko: { title: "병음 파워 컵", subtitle: "세 번의 레이스로 진행하는 병음 보드게임", back: "게임 목록", rules: "규칙", close: "닫기", start: "파워 컵 시작", mode: "참여 방식", ai: "AI 대결", classroom: "교실 순서", players: "플레이어", difficulty: "난이도", modules: "문제 모듈", chooseThree: "동물 선수 3명 선택", confirmTeam: "팀 확정", quickTeam: "랜덤 팀", passDevice: "기기를 다음 사람에게 건네세요", showSelection: "내 선택 보기", selectAthlete: "이번 레이스 선수를 비밀로 고르세요", race: "{race}번째 레이스 / 3", score: "점수", stars: "별", turn: "차례", answer: "문제 풀기", retry: "한 번 더", correction: "정답", correct: "정답!", incorrect: "다시 생각해 보세요", roll: "주사위 굴리기", rolling: "굴리는 중…", reroll: "행운 재굴림", keepRoll: "현재 눈 유지", useSkill: "스킬 사용", skipSkill: "턴 끝내기", recovering: "일어서기", recoveryInfo: "한 문제를 풀고 일어납니다. 이번 턴에는 이동하지 않습니다.", awards: "레이스 시상", nextRace: "다음 레이스", finish: "세 레이스가 끝났어요!", champion: "종합 우승", sharedChampion: "공동 우승", playAgain: "다시 하기", setup: "설정으로", review: "복습", reviewQuestion: "복습 문제", noReview: "복습 항목이 없습니다.", webglFallback: "3D 렌더링을 사용할 수 없어 평면 보드를 표시합니다.", safe: "안전 칸", finished: "도착", aiThinking: "AI가 행동 중이에요…", phaseWarmup: "준비", phaseChallenge: "도전", phaseSprint: "스퍼트", starGain: "별 1개 획득", trip: "넘어졌어요. 다음 차례에 복습합니다.", blockCow: "소가 넘어짐을 막았어요", blockShield: "보호 상태가 넘어짐을 막았어요", change: "자리 바꿈", follow: "닭이 따라왔어요", skillLeap: "토끼 점프 +2", skillTrip: "뾰족귀 넘어뜨리기", skillSwap: "여우 자리 바꿈", skillReroll: "조랑말 재굴림", skillCow: "소 넘어짐 방어", moduleInitialFinal: "성모 / 운모", moduleToneRecognition: "성조 인식", moduleTonePlacement: "성조 위치", moduleNeutralTone: "경성", moduleSandhi: "변조", moduleSpellingRules: "철자 규칙", easy: "Easy", normal: "Normal", hard: "Hard", athleteRabbit: "노란 토끼", athleteChicken: "하얀 닭", athletePony: "분홍 조랑말", athleteCow: "소", athleteGrayPointedEar: "회색 뾰족귀", athleteFox: "여우", detailRabbit: "정답 후 상대를 지나쳤다면 +2칸 점프합니다.", detailChicken: "출발 때 같은 칸이면 턴 뒤 최대 3칸 따라갑니다.", detailPony: "첫 굴림이 1 또는 2이면 한 번 다시 굴립니다.", detailCow: "레이스 중 첫 실제 넘어짐을 자동으로 막습니다.", detailGrayPointedEar: "정답 뒤 같은 칸 또는 앞 1칸의 상대를 넘어뜨립니다.", detailFox: "정답 뒤 앞 1–3칸의 상대와 자리를 바꿉니다.", readingOnly: "이 게임은 병음 읽기, 문자 규칙 판단, 성조 표기 조작을 사용합니다.", chooseTarget: "대상 선택", rules1: "동물 선수 3명을 고르고 세 레이스에 한 번씩만 출전시킵니다.", rules2: "병음 문제를 풀고 실제 6면 주사위를 굴려 이동합니다.", rules3: "도착한 칸만 한 번 처리하며 연쇄 효과는 없습니다.", rules4: "넘어진 선수는 다음 턴에 한 문제를 복습하고 일어서며 그 턴에는 이동하지 않습니다.", rules5: "모든 선수가 도착한 후 시상합니다. 1위 3점, 2위 2점, 별은 1점입니다.", rules6: "각 능력은 레이스마다 한 번만 사용할 수 있습니다." },
  ja: { title: "ピンイン・パワーカップ", subtitle: "3レースで遊ぶピンインボードゲーム", back: "ゲーム一覧", rules: "ルール", close: "閉じる", start: "パワーカップ開始", mode: "参加方法", ai: "AI 対戦", classroom: "授業の順番", players: "人数", difficulty: "難易度", modules: "問題モジュール", chooseThree: "動物選手を3人選ぶ", confirmTeam: "チーム決定", quickTeam: "ランダムチーム", passDevice: "端末を次の人に渡してください", showSelection: "自分の選択を見る", selectAthlete: "このレースの選手を秘密に選ぶ", race: "レース {race} / 3", score: "得点", stars: "星", turn: "ターン", answer: "問題に答える", retry: "もう一度", correction: "正解", correct: "正解！", incorrect: "もう一度考えよう", roll: "サイコロを振る", rolling: "サイコロ中…", reroll: "幸運の振り直し", keepRoll: "この目にする", useSkill: "スキル使用", skipSkill: "ターン終了", recovering: "立ち上がる番", recoveryInfo: "一問解いて立ち上がります。このターンは動きません。", awards: "レース表彰", nextRace: "次のレース", finish: "3レースが終わりました！", champion: "総合優勝", sharedChampion: "共同優勝", playAgain: "もう一度遊ぶ", setup: "設定へ", review: "復習", reviewQuestion: "復習問題", noReview: "復習項目はありません。", webglFallback: "3D描画が使えないため平面ボードを表示しています。", safe: "安全マス", finished: "ゴール", aiThinking: "AIが行動中…", phaseWarmup: "ウォームアップ", phaseChallenge: "チャレンジ", phaseSprint: "スプリント", starGain: "星を1個獲得", trip: "転びました。次の番に復習します。", blockCow: "ウシが転倒を防ぎました", blockShield: "保護状態が転倒を防ぎました", change: "位置を交換", follow: "ニワトリがついてきた", skillLeap: "ウサギジャンプ +2", skillTrip: "とがり耳の転倒", skillSwap: "キツネの交換", skillReroll: "ポニーの振り直し", skillCow: "ウシの転倒防止", moduleInitialFinal: "声母 / 韻母", moduleToneRecognition: "声調識別", moduleTonePlacement: "声調位置", moduleNeutralTone: "軽声", moduleSandhi: "変調", moduleSpellingRules: "つづり規則", easy: "Easy", normal: "Normal", hard: "Hard", athleteRabbit: "黄色いウサギ", athleteChicken: "白いニワトリ", athletePony: "ピンクのポニー", athleteCow: "ウシ", athleteGrayPointedEar: "灰色のとがり耳", athleteFox: "キツネ", detailRabbit: "正解後に相手を追い越したら+2マス。", detailChicken: "同じマスから始めたら、ターン後に最大3マス追従。", detailPony: "最初の目が1か2なら一度だけ振り直せます。", detailCow: "各レースで最初の実際の転倒を自動で防ぎます。", detailGrayPointedEar: "正解後に同じマスか前1マスの相手を転ばせます。", detailFox: "正解後に前方1–3マスの相手と交換します。", readingOnly: "このゲームではピンイン認読、文字規則の判定、声調の配置を使います。", chooseTarget: "相手を選ぶ", rules1: "動物選手を3人選び、3レースで一度ずつ出走させます。", rules2: "ピンイン問題に答え、実際の6面サイコロを振って進みます。", rules3: "止まったマスだけを一度処理し、連鎖はしません。", rules4: "転倒した選手は次の番に一問復習して立ち上がり、その番は移動しません。", rules5: "全員がゴールしてから表彰します。1位3点、2位2点、星1個は1点です。", rules6: "各スキルはレースごとに一度だけ使えます。" },
  es: { title: "Copa Superpinyin", subtitle: "Juego de tablero de pinyin en tres carreras", back: "Volver a juegos", rules: "Reglas", close: "Cerrar", start: "Empezar la copa", mode: "Modo", ai: "Contra IA", classroom: "Turnos de clase", players: "Jugadores", difficulty: "Dificultad", modules: "Módulos", chooseThree: "Elige 3 atletas animales", confirmTeam: "Confirmar equipo", quickTeam: "Equipo al azar", passDevice: "Pasa el dispositivo a", showSelection: "Ver mi selección", selectAthlete: "Elige en secreto al atleta de esta carrera", race: "Carrera {race} de 3", score: "Puntos", stars: "Estrellas", turn: "Turno", answer: "Responder", retry: "Intentar otra vez", correction: "Respuesta correcta", correct: "¡Correcto!", incorrect: "Piénsalo otra vez", roll: "Tirar el dado", rolling: "Tirando…", reroll: "Repetir tiro", keepRoll: "Conservar tiro", useSkill: "Usar habilidad", skipSkill: "Terminar turno", recovering: "Turno de levantarse", recoveryInfo: "Responde una vez para levantarte. No te mueves este turno.", awards: "Premios", nextRace: "Siguiente carrera", finish: "¡Las tres carreras terminaron!", champion: "Campeón", sharedChampion: "Campeones compartidos", playAgain: "Jugar de nuevo", setup: "Configuración", review: "Repaso", reviewQuestion: "Preguntas de repaso", noReview: "No hay elementos de repaso.", webglFallback: "No hay renderizado 3D; se muestra un tablero plano.", safe: "Casilla segura", finished: "Meta", aiThinking: "La IA está jugando…", phaseWarmup: "Calentamiento", phaseChallenge: "Reto", phaseSprint: "Sprint", starGain: "1 estrella conseguida", trip: "Tropezó. Repasa en el próximo turno.", blockCow: "La vaca bloqueó el tropiezo", blockShield: "La protección bloqueó el tropiezo", change: "Posiciones cambiadas", follow: "La gallina siguió", skillLeap: "Salto del conejo +2", skillTrip: "Tropiezo de orejas puntiagudas", skillSwap: "Cambio del zorro", skillReroll: "Repetir del poni", skillCow: "Antitropiezo de la vaca", moduleInitialFinal: "Iniciales / finales", moduleToneRecognition: "Reconocer tonos", moduleTonePlacement: "Posición del tono", moduleNeutralTone: "Tono neutro", moduleSandhi: "Cambio tonal", moduleSpellingRules: "Reglas de escritura", easy: "Easy", normal: "Normal", hard: "Hard", athleteRabbit: "Conejo amarillo", athleteChicken: "Gallina blanca", athletePony: "Poni rosa", athleteCow: "Vaca", athleteGrayPointedEar: "Orejas puntiagudas grises", athleteFox: "Zorro", detailRabbit: "Tras acertar y adelantar a alguien, salta +2.", detailChicken: "Si empezó en la casilla del jugador, sigue hasta 3 tras el turno.", detailPony: "Con un primer 1 o 2, puede repetir una vez.", detailCow: "Bloquea automáticamente su primer tropiezo real de cada carrera.", detailGrayPointedEar: "Tras acertar, tropieza a un rival en tu casilla o una delante.", detailFox: "Tras acertar, cambia con un rival 1–3 casillas delante.", readingOnly: "Esta partida usa lectura de pinyin, reglas escritas y colocación de tonos.", chooseTarget: "Elegir objetivo", rules1: "Elige 3 atletas animales. Cada uno corre una sola vez en tres carreras.", rules2: "Responde un reto de pinyin y tira un dado real de seis caras para avanzar.", rules3: "Solo se resuelve una vez la casilla donde aterrizas; no hay cadenas.", rules4: "Quien tropieza repasa una pregunta en su siguiente turno, se levanta tras la corrección y no se mueve.", rules5: "Todos deben llegar antes de los premios: 3 puntos al primero, 2 al segundo y 1 por estrella.", rules6: "Cada habilidad se usa como máximo una vez por carrera." },
  fr: { title: "Coupe Super Pinyin", subtitle: "Jeu de plateau de pinyin en trois courses", back: "Retour aux jeux", rules: "Règles", close: "Fermer", start: "Lancer la coupe", mode: "Mode", ai: "Contre IA", classroom: "Tours de classe", players: "Joueurs", difficulty: "Difficulté", modules: "Modules", chooseThree: "Choisissez 3 athlètes animaux", confirmTeam: "Confirmer l'équipe", quickTeam: "Équipe aléatoire", passDevice: "Passez l'appareil à", showSelection: "Voir mon choix", selectAthlete: "Choisissez secrètement l'athlète de cette course", race: "Course {race} sur 3", score: "Points", stars: "Étoiles", turn: "Tour", answer: "Répondre", retry: "Réessayer", correction: "Bonne réponse", correct: "Correct !", incorrect: "Réfléchissez encore", roll: "Lancer le dé", rolling: "Lancer…", reroll: "Relancer", keepRoll: "Garder ce lancer", useSkill: "Utiliser la compétence", skipSkill: "Fin du tour", recovering: "Tour pour se relever", recoveryInfo: "Répondez une fois pour vous relever. Pas de déplacement ce tour.", awards: "Récompenses", nextRace: "Course suivante", finish: "Les trois courses sont terminées !", champion: "Grand champion", sharedChampion: "Champions ex aequo", playAgain: "Rejouer", setup: "Réglages", review: "Révision", reviewQuestion: "Questions à revoir", noReview: "Aucun élément à revoir.", webglFallback: "Le rendu 3D est indisponible ; un plateau plat est affiché.", safe: "Case sûre", finished: "Arrivé", aiThinking: "L'IA joue…", phaseWarmup: "Échauffement", phaseChallenge: "Défi", phaseSprint: "Sprint", starGain: "1 étoile gagnée", trip: "Chute. Révision au prochain tour.", blockCow: "La vache a bloqué la chute", blockShield: "La protection a bloqué la chute", change: "Places échangées", follow: "La poule a suivi", skillLeap: "Bond du lapin +2", skillTrip: "Piège des oreilles pointues", skillSwap: "Échange du renard", skillReroll: "Relance du poney", skillCow: "Antichute de la vache", moduleInitialFinal: "Initiales / finales", moduleToneRecognition: "Reconnaissance des tons", moduleTonePlacement: "Position du ton", moduleNeutralTone: "Ton neutre", moduleSandhi: "Changement tonal", moduleSpellingRules: "Règles d'orthographe", easy: "Easy", normal: "Normal", hard: "Hard", athleteRabbit: "Lapin jaune", athleteChicken: "Poulet blanc", athletePony: "Poney rose", athleteCow: "Vache", athleteGrayPointedEar: "Oreilles pointues grises", athleteFox: "Renard", detailRabbit: "Après une bonne réponse et un dépassement, bondissez de +2.", detailChicken: "S'il a commencé sur la case du joueur, il suit jusqu'à 3 cases après le tour.", detailPony: "Après un premier 1 ou 2, relancez une fois.", detailCow: "Bloque automatiquement sa première chute réelle de chaque course.", detailGrayPointedEar: "Après une bonne réponse, faites tomber un rival sur votre case ou une case devant.", detailFox: "Après une bonne réponse, échangez avec un rival 1–3 cases devant.", readingOnly: "Cette partie utilise la lecture du pinyin, des règles écrites et le placement des tons.", chooseTarget: "Choisir une cible", rules1: "Choisissez 3 athlètes animaux. Chacun ne court qu'une fois sur trois courses.", rules2: "Répondez à un défi de pinyin, puis lancez un vrai dé à six faces.", rules3: "Seule la case d'arrivée est résolue une fois : jamais de chaîne.", rules4: "Un athlète tombé révise une question au tour suivant, se relève après correction et ne se déplace pas.", rules5: "Tous doivent finir avant les récompenses : 3 points au premier, 2 au deuxième et 1 par étoile.", rules6: "Chaque compétence peut être utilisée une fois par course." },
};

function athleteName(locale: UiLocale, id: PowerCupAthleteId) {
  return athleteDisplayNames[locale][id];
}
function athleteFullName(locale: UiLocale, id: PowerCupAthleteId) {
  return `${athleteName(locale, id)} · ${powerCupAthletes[id].englishName}`;
}
function detailKey(id: PowerCupAthleteId) {
  return `detail${id[0].toUpperCase()}${id.slice(1)}`;
}
function text(template: string, values: Record<string, string | number>) {
  return template.replace(/\{(\w+)\}/g, (_, key) => String(values[key] ?? ""));
}
function raceStage(race: number) { return race === 0 ? "phaseWarmup" : race === 1 ? "phaseChallenge" : "phaseSprint"; }
function createPlayers(mode: PowerCupMode, count: number): PowerCupPlayer[] {
  return Array.from({ length: count }, (_, index) => ({ id: `p${index + 1}`, name: `P${index + 1}`, isAi: mode === "ai" && index > 0, color: playerColors[index], team: [], used: [], position: 0, score: 0, stars: 0, collectedStarTiles: [], correctCount: 0, downed: false, protectionTurns: 0, skillsUsed: [] }));
}
function nextUnfinished(players: readonly PowerCupPlayer[], current: number) {
  for (let offset = 1; offset <= players.length; offset += 1) {
    const candidate = (current + offset) % players.length;
    if (players[candidate].finishedAt === undefined) return candidate;
  }
  return current;
}

function FlatBoard({ players, locale }: { players: readonly PowerCupPlayer[]; locale: UiLocale }) {
  return <div className="power-cup-flat-board" aria-label="Pinyin Power Cup board fallback">
    {powerCupTrack.map((tile) => <div className={`power-cup-flat-tile ${tile.color} ${tile.effect}`} key={tile.tileId} title={tile.effect}>
      <span className="power-cup-flat-marker">{powerCupTileMarker(tile.effect)}</span>
      {players.filter((player) => player.position === tile.order && player.activeAthlete && player.finishedAt === undefined).map((player, index) => <span className={`power-cup-flat-token token-${index}`} key={player.id}><img src={powerCupAthletes[player.activeAthlete!].image} alt="" /></span>)}
    </div>)}
  </div>;
}

function BoardLegend({ locale }: { locale: UiLocale }) {
  const legend = boardLegendCopy[locale];
  return <aside className="power-cup-v3-board-legend" aria-label="Board tile legend">
    <span><b>★</b>{legend.star}</span><span><b>+1</b>{legend.boost}</span><span><b>−2</b>{legend.back}</span><span><b>⚠</b>{legend.trip}</span>
  </aside>;
}

function RulesModal({ locale, onClose }: { locale: UiLocale; onClose: () => void }) {
  const c = copy[locale];
  const names = athleteDisplayNames[locale];
  const notices = boardNoticeCopy[locale];
  const skillRule = [
    `${names.rabbit}: ${notices.leap}`,
    `${names.chicken}: ${notices.follow(3)}`,
    `${names.pony}: ${notices.reroll}`,
    `${names.cow}: ${notices.block}`,
    `${names.grayPointedEar}: ${notices.trip("…")}`,
    `${names.fox}: ${notices.swap("…")}`,
  ].join(" · ");
  return <div className="power-cup-modal-backdrop" role="dialog" aria-modal="true" aria-label={`${c.title} ${c.rules}`}><section className="power-cup-rules-modal">
    <header><div><h2>{c.rules}</h2><p>{c.title}</p></div><button onClick={onClose} aria-label={c.close}>×</button></header>
    <ol>{["rules1", "rules2", "rules3", "rules4", "rules5"].map((key) => <li key={key}>{c[key]}</li>)}<li>{skillRule}</li></ol>
    <p className="power-cup-rules-note">{c.readingOnly}</p>
  </section></div>;
}

export function PinyinPowerCupV3({ uiLocale, onExit, isPresenting }: { uiLocale: UiLocale; onExit: () => void; isPresenting: boolean }) {
  const c = copy[uiLocale];
  const notices = boardNoticeCopy[uiLocale];
  const athleteLabel = (id: PowerCupAthleteId) => athleteName(uiLocale, id);
  const athleteFullLabel = (id: PowerCupAthleteId) => athleteFullName(uiLocale, id);
  const [mode, setMode] = useState<PowerCupMode>(isPresenting ? "classroom" : "ai");
  const [playerCount, setPlayerCount] = useState(2);
  const [difficulty, setDifficulty] = useState<PowerCupDifficulty>("normal");
  const [modules, setModules] = useState<PowerCupModule[]>([...allPowerCupModules]);
  const [phase, setPhase] = useState<GamePhase>("setup");
  const [players, setPlayers] = useState<PowerCupPlayer[]>([]);
  const [race, setRace] = useState(0);
  const [teamIndex, setTeamIndex] = useState(0);
  const [athleteIndex, setAthleteIndex] = useState(0);
  const [selection, setSelection] = useState<PowerCupAthleteId[]>([]);
  const [turnIndex, setTurnIndex] = useState(0);
  const [deck, setDeck] = useState<PowerCupQuestion[]>([]);
  const [deckIndex, setDeckIndex] = useState(0);
  const [lastQuestionId, setLastQuestionId] = useState<string | null>(null);
  const [recentQuestionIds, setRecentQuestionIds] = useState<string[]>([]);
  const [question, setQuestion] = useState<PowerCupQuestion | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [toneLetter, setToneLetter] = useState<string | null>(null);
  const [toneChoice, setToneChoice] = useState<1 | 2 | 3 | 4 | null>(null);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [diceValue, setDiceValue] = useState(1);
  const [diceRolling, setDiceRolling] = useState(false);
  const [moveSnapshot, setMoveSnapshot] = useState<MoveSnapshot>(null);
  const [finishOrder, setFinishOrder] = useState<string[]>([]);
  const [activity, setActivity] = useState("");
  const [boardNotice, setBoardNotice] = useState<BoardNotice>(null);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [fallbackBoard, setFallbackBoard] = useState(false);
  const [showDevDice, setShowDevDice] = useState(false);
  const [recoveryTurn, setRecoveryTurn] = useState(false);
  const [recoveryReady, setRecoveryReady] = useState(false);
  const timerRef = useRef<number | null>(null);
  const noticeTimerRef = useRef<number | null>(null);
  const showFallbackBoard = useCallback(() => setFallbackBoard(true), []);

  const activePlayer = players[turnIndex];
  const currentAthlete = activePlayer?.activeAthlete;
  const currentSkill = currentAthlete ? powerCupAthletes[currentAthlete].skill : null;
  const questionPhase = phase === "question" || phase === "retry" || phase === "recovery";
  const teacherReadingPhase = phase === "teacherCheck" || (questionPhase && Boolean(question?.requiresTeacher));
  const questionText = question ? getPowerCupQuestionText(question, uiLocale) : null;
  const teacherReading = teacherReadingCopy[uiLocale];
  const scoreboard = useMemo(() => [...players].sort((a, b) => b.score - a.score || b.stars - a.stars), [players]);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = null;
  }, []);
  const showBoardNotice = useCallback((notice: NonNullable<BoardNotice>) => {
    if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
    setBoardNotice(notice);
    noticeTimerRef.current = window.setTimeout(() => {
      setBoardNotice(null);
      noticeTimerRef.current = null;
    }, notice.kind === "skill" ? 1600 : 1050);
  }, []);
  useEffect(() => () => clearTimer(), [clearTimer]);
  useEffect(() => () => { if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current); }, []);
  useEffect(() => setShowDevDice(window.location.hostname === "127.0.0.1" || window.location.hostname === "localhost"), []);

  const toggleModule = (module: PowerCupModule) => setModules((value) => value.includes(module) ? value.filter((item) => item !== module) : [...value, module]);
  const startSetup = () => {
    const initial = createPlayers(mode, playerCount);
    setPlayers(initial);
    setDeck(createQuestionDeck(modules, difficulty)); setDeckIndex(0); setLastQuestionId(null); setRecentQuestionIds([]);
    setRace(0); setTeamIndex(0); setAthleteIndex(0); setSelection([]); setFinishOrder([]); setActivity(""); setBoardNotice(null); setFallbackBoard(false); setToneLetter(null); setToneChoice(null); setRecoveryTurn(false); setRecoveryReady(false);
    setPhase(initial[0].isAi ? "teamPick" : mode === "classroom" ? "teamHandoff" : "teamPick");
  };
  const chooseRandomTeam = () => setSelection(shuffled(athleteOrder).slice(0, 3));
  const advanceTeam = (nextPlayers: PowerCupPlayer[], completedIndex: number) => {
    const next = completedIndex + 1;
    setPlayers(nextPlayers);
    setSelection([]);
    if (next >= nextPlayers.length) { setAthleteIndex(0); setPhase(nextPlayers[0].isAi ? "athletePick" : mode === "classroom" ? "athleteHandoff" : "athletePick"); return; }
    setTeamIndex(next);
    const player = nextPlayers[next];
    setPhase(player.isAi || mode === "ai" ? "teamPick" : "teamHandoff");
  };
  const confirmTeam = () => {
    const player = players[teamIndex];
    if (!player || selection.length !== 3) return;
    advanceTeam(players.map((item, index) => index === teamIndex ? { ...item, team: selection } : item), teamIndex);
  };
  const chooseAthlete = (athlete: PowerCupAthleteId) => {
    const player = players[athleteIndex];
    if (!player || player.used.includes(athlete) || !player.team.includes(athlete)) return;
    const nextPlayers = players.map((item, index) => index === athleteIndex ? { ...item, activeAthlete: athlete, used: [...item.used, athlete] } : item);
    const next = athleteIndex + 1;
    setPlayers(nextPlayers);
    if (next >= nextPlayers.length) {
      setQuestion(null); setTurnIndex(0); setPhase("question"); setActivity(""); return;
    }
    setAthleteIndex(next);
    setPhase(nextPlayers[next].isAi || mode === "ai" ? "athletePick" : "athleteHandoff");
  };

  const openTurnQuestion = useCallback((playerIndex: number, availableDeck = deck, availableIndex = deckIndex) => {
    const player = players[playerIndex];
    if (!player) return;
    const recycled = availableDeck.length === 0 || availableIndex >= availableDeck.length;
    const nextDeck = recycled ? recycleQuestionDeck(modules, difficulty, lastQuestionId, Math.random, recentQuestionIds) : availableDeck;
    const nextIndex = recycled ? 0 : availableIndex;
    const nextQuestion = nextDeck[nextIndex] ?? null;
    if (recycled) { setDeck(nextDeck); setDeckIndex(nextIndex); }
    setLastQuestionId(nextQuestion?.id ?? null);
    if (nextQuestion) setRecentQuestionIds((ids) => [...ids, nextQuestion.id].slice(-10));
    const needsRecovery = player.downed;
    setQuestion(nextQuestion); setAttempt(0); setToneLetter(null); setToneChoice(null); setFeedback(null); setMoveSnapshot(null); setActivity(""); setRecoveryTurn(needsRecovery); setRecoveryReady(false);
    setPhase(needsRecovery ? "recovery" : nextQuestion?.requiresTeacher ? "teacherCheck" : "question");
  }, [deck, deckIndex, difficulty, lastQuestionId, modules, players, recentQuestionIds]);

  useEffect(() => {
    if (!(phase === "question" || phase === "retry" || phase === "recovery") || !activePlayer || !question) return;
    if (!activePlayer.isAi) return;
    clearTimer();
    timerRef.current = window.setTimeout(() => {
      const accuracy = phase === "retry" ? 0.86 : 0.72;
      const answer = Math.random() < accuracy ? question.correct : question.options.find((option) => option !== question.correct) ?? question.correct;
      submitAnswer(answer);
    }, 700);
    return clearTimer;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, activePlayer?.id, question?.id]);

  useEffect(() => {
    if (phase !== "teacherCheck" || !activePlayer?.isAi || !question) return;
    clearTimer();
    timerRef.current = window.setTimeout(() => {
      if (question.requiresTeacher) submitAnswer(question.correct, true);
      else setPhase("roll");
    }, 700);
    return clearTimer;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, activePlayer?.id, question?.id]);

  useEffect(() => {
    if (phase !== "roll" || !activePlayer?.isAi) return;
    clearTimer();
    timerRef.current = window.setTimeout(() => rollDie(), 620);
    return clearTimer;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, activePlayer?.id]);

  useEffect(() => {
    if (phase !== "skill" || !activePlayer?.isAi) return;
    clearTimer();
    timerRef.current = window.setTimeout(() => endTurn(), 620);
    return clearTimer;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, activePlayer?.id]);

  useEffect(() => {
    if (phase !== "reroll" || !activePlayer?.isAi) return;
    clearTimer();
    timerRef.current = window.setTimeout(() => chooseReroll(true), 520);
    return clearTimer;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, activePlayer?.id]);

  useEffect(() => {
    if (phase !== "feedback" || !activePlayer?.isAi) return;
    clearTimer();
    timerRef.current = window.setTimeout(() => endTurn(), 520);
    return clearTimer;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, activePlayer?.id]);

  useEffect(() => {
    if (phase !== "teamPick") return;
    const player = players[teamIndex];
    if (!player?.isAi) return;
    const nextTeam = shuffled(athleteOrder).slice(0, 3);
    advanceTeam(players.map((item, index) => index === teamIndex ? { ...item, team: nextTeam } : item), teamIndex);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, teamIndex]);

  useEffect(() => {
    if (phase !== "athletePick") return;
    const player = players[athleteIndex];
    if (!player?.isAi) return;
    const nextAthlete = player.team.find((item) => !player.used.includes(item));
    if (nextAthlete) chooseAthlete(nextAthlete);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, athleteIndex]);

  useEffect(() => {
    if (phase === "question" && activePlayer && !question) openTurnQuestion(turnIndex);
  }, [phase, activePlayer, question, openTurnQuestion, turnIndex]);

  const submitAnswer = (answer: string, teacherConfirmed = false) => {
    if (!activePlayer || !question) return;
    const right = answer === question.correct;
    if (recoveryTurn) {
      // A fallen athlete remains down through a first retry. After a correct answer,
      // or after the correction has been shown, the rest turn can complete and stand up.
      if (!right && attempt === 0) {
        setAttempt(1); setFeedback({ correct: false, message: c.incorrect }); setPhase("retry");
        return;
      }
      setRecoveryReady(true);
      setFeedback({ correct: right, correction: right ? undefined : question.correct, message: right ? c.correct : c.correction });
      setPhase("feedback");
      return;
    }
    if (right) {
      setPlayers((value) => value.map((player, index) => index === turnIndex ? { ...player, correctCount: player.correctCount + 1 } : player));
      setFeedback({ correct: true, message: c.correct });
      setPhase(mode === "classroom" && !activePlayer.isAi && !teacherConfirmed ? "teacherCheck" : "roll");
    } else if (attempt === 0) {
      setAttempt(1); setFeedback({ correct: false, message: c.incorrect }); setPhase("retry");
    } else {
      setFeedback({ correct: false, correction: question.correct, message: c.correction }); setPhase("feedback");
    }
  };

  const submitToneAnswer = () => {
    if (!question?.toneTask) return;
    submitAnswer(isCorrectTonePlacement(question, toneLetter, toneChoice) ? question.correct : "__incorrect_tone__");
  };

  const beginMove = (value: number) => {
    if (!activePlayer) return;
    const move = movePowerCupPlayer(activePlayer.position, value);
    let snapshot = createTurnSnapshot(players, activePlayer.id, move);
    let landed = { ...activePlayer, position: move.to };
    const landedTile = powerCupTrack[move.to];
    let tileResult = applyPowerCupTile(landed, landedTile);
    const cowAvailable = landedTile.effect === "trip" && landed.activeAthlete === "cow" && !landed.skillsUsed.includes("cow");
    const tripResult = landedTile.effect === "trip" ? resolveTrip(landed, cowAvailable) : null;
    if (tripResult?.blockedBy === "cow") {
      landed = { ...landed, skillsUsed: [...landed.skillsUsed, "cow"] };
      tileResult = { ...tileResult, downed: false, message: c.blockCow };
    } else if (tripResult?.blockedBy === "protection") {
      tileResult = { ...tileResult, downed: false, message: c.blockShield };
    } else landed = {
      ...landed,
      position: tileResult.position,
      stars: landed.stars + tileResult.stars,
      collectedStarTiles: tileResult.collectedStarTile === undefined ? landed.collectedStarTiles : [...landed.collectedStarTiles, tileResult.collectedStarTile],
      downed: tileResult.downed,
    };
    const finished = landed.position === powerCupTrack.length - 1;
    const nextFinishOrder = finished && !finishOrder.includes(landed.id) ? [...finishOrder, landed.id] : finishOrder;
    if (finished) landed = { ...landed, finishedAt: nextFinishOrder.length };
    setPlayers((value) => value.map((player, index) => index === turnIndex ? landed : player));
    setFinishOrder(nextFinishOrder);
    snapshot = recordTurnPositionChange(snapshot, activePlayer.id);
    setMoveSnapshot(snapshot);
    setActivity(tileResult.message || (finished ? c.finished : ""));
    if (tripResult?.blockedBy === "cow") showBoardNotice({ icon: "🛡", text: notices.block, kind: "shield", athlete: "cow" });
    else if (tripResult?.blockedBy === "protection") showBoardNotice({ icon: "🛡", text: notices.shield, kind: "shield" });
    else if (tileResult.downed) showBoardNotice({ icon: "💫", text: notices.tripped, kind: "trip" });
    else if (tileResult.stars) showBoardNotice({ icon: "⭐", text: notices.star, kind: "star" });
    else if (landedTile.effect.startsWith("boost")) showBoardNotice({ icon: "🚀", text: notices.boost(landedTile.effect.replace("boost", "")), kind: "move" });
    else if (landedTile.effect.startsWith("back")) showBoardNotice({ icon: "↩", text: notices.back(landedTile.effect.replace("back", "")), kind: "move" });
    else if (finished) showBoardNotice({ icon: "🏁", text: c.finished, kind: "move" });
    setPhase("skill");
  };

  const rollDie = (forcedValue?: number) => {
    if (!activePlayer || diceRolling) return;
    const value = forcedValue ?? rollPowerCupDie();
    setDiceRolling(true); setActivity(c.rolling);
    clearTimer();
    timerRef.current = window.setTimeout(() => {
      setDiceRolling(false); setDiceValue(value);
      showBoardNotice({ icon: "🎲", text: String(value), kind: "dice" });
      timerRef.current = window.setTimeout(() => {
        const isPony = activePlayer.activeAthlete === "pony" && !activePlayer.skillsUsed.includes("pony");
        if (isPony && value <= 2) { setActivity(c.skillReroll); setPhase("reroll"); } else beginMove(value);
      }, 520);
    }, 780);
  };

  const chooseReroll = (again: boolean) => {
    if (!activePlayer) return;
    if (again) {
      setPlayers((value) => value.map((player, index) => index === turnIndex ? { ...player, skillsUsed: [...player.skillsUsed, "pony"] } : player));
      setActivity(notices.reroll);
      showBoardNotice({ icon: "🎲", text: notices.reroll, kind: "skill", athlete: "pony" });
      rollDie();
      return;
    }
    beginMove(diceValue);
  };

  const endTurn = () => {
    if (!activePlayer) return;
    const completesRecovery = recoveryTurn && recoveryReady;
    let nextPlayers = players.map((player, index) => {
      if (index !== turnIndex) return player;
      // Stand only as the recovery rest turn ends. The protection then lasts through
      // this athlete's following normal turn, where it is consumed below.
      if (completesRecovery) return { ...player, downed: false, protectionTurns: 1 };
      if (player.protectionTurns > 0 && !recoveryTurn) return { ...player, protectionTurns: player.protectionTurns - 1 };
      return player;
    });
    let nextFinishOrder = finishOrder;
    const snapshot = moveSnapshot;
    if (snapshot) {
      const distance = followDistance(snapshot.actual);
      nextPlayers = nextPlayers.map((player) => {
        const shouldFollow = canChickenFollow(player, snapshot) && distance > 0;
        if (!shouldFollow) return player;
        const followed = movePowerCupPlayer(player.position, distance).to;
        if (followed === powerCupTrack.length - 1 && !nextFinishOrder.includes(player.id)) {
          nextFinishOrder = [...nextFinishOrder, player.id];
          return { ...player, position: followed, finishedAt: nextFinishOrder.length };
        }
        return { ...player, position: followed };
      });
      const followingChicken = nextPlayers.find((player) => canChickenFollow(player, snapshot) && distance > 0);
      if (followingChicken) {
        setActivity(c.follow);
        showBoardNotice({ icon: "🐤", text: notices.follow(distance), kind: "skill", athlete: "chicken" });
      }
    }
    const allFinished = nextPlayers.every((player) => player.finishedAt !== undefined);
    setPlayers(nextPlayers); setQuestion(null); setFeedback(null); setMoveSnapshot(null); setDeckIndex((index) => index + 1); setRecoveryTurn(false); setRecoveryReady(false);
    setFinishOrder(nextFinishOrder);
    if (allFinished) { setPhase("awards"); return; }
    const next = nextUnfinished(nextPlayers, turnIndex);
    setTurnIndex(next); setPhase("question");
  };

  const useRabbitLeap = () => {
    if (!activePlayer || !moveSnapshot || !moveSnapshot.passedIds.length) return;
    const move = movePowerCupPlayer(activePlayer.position, 2);
    const finished = move.to === powerCupTrack.length - 1;
    const nextFinishOrder = finished && !finishOrder.includes(activePlayer.id) ? [...finishOrder, activePlayer.id] : finishOrder;
    setPlayers((value) => value.map((player, index) => index === turnIndex ? { ...player, position: move.to, skillsUsed: [...player.skillsUsed, "rabbit"], finishedAt: finished ? nextFinishOrder.length : player.finishedAt } : player));
    setFinishOrder(nextFinishOrder); setActivity(c.skillLeap); showBoardNotice({ icon: "🐰", text: notices.leap, kind: "skill", athlete: "rabbit" });
  };
  const useTrip = (targetId: string) => {
    if (!activePlayer) return;
    const target = players.find((player) => player.id === targetId);
    if (!target || !canTrip(activePlayer, target)) return;
    const cowAvailable = target.activeAthlete === "cow" && !target.skillsUsed.includes("cow");
    const result = resolveTrip(target, cowAvailable);
    setMoveSnapshot((snapshot) => snapshot ? recordTurnPositionChange(recordTurnPositionChange(snapshot, activePlayer.id), target.id) : snapshot);
    setPlayers((value) => value.map((player) => {
      if (player.id === activePlayer.id) return { ...player, skillsUsed: [...player.skillsUsed, "grayPointedEar"] };
      if (player.id !== targetId) return player;
      if (result.applied) return { ...player, downed: true };
      if (result.blockedBy === "cow") return { ...player, skillsUsed: [...player.skillsUsed, "cow"] };
      return player;
    }));
    const targetLabel = target.activeAthlete ? athleteLabel(target.activeAthlete) : target.name;
    const message = result.applied ? c.trip : result.blockedBy === "cow" ? c.blockCow : c.blockShield;
    setActivity(message);
    if (result.applied) showBoardNotice({ icon: "💫", text: notices.trip(targetLabel), kind: "trip", athlete: "grayPointedEar" });
    else if (result.blockedBy === "cow") showBoardNotice({ icon: "🛡", text: notices.block, kind: "shield", athlete: "cow" });
    else showBoardNotice({ icon: "🛡", text: notices.shield, kind: "shield" });
  };
  const useFoxSwap = (targetId: string) => {
    if (!activePlayer) return;
    const target = players.find((player) => player.id === targetId);
    if (!target || !canSwap(activePlayer, target)) return;
    setPlayers((value) => value.map((player) => {
      if (player.id === activePlayer.id) return { ...player, position: target.position, skillsUsed: [...player.skillsUsed, "fox"] };
      if (player.id === target.id) return { ...player, position: activePlayer.position };
      return player;
    }));
    const targetLabel = target.activeAthlete ? athleteLabel(target.activeAthlete) : target.name;
    setActivity(c.change); showBoardNotice({ icon: "🔄", text: notices.swap(targetLabel), kind: "skill", athlete: "fox" });
  };

  const beginNextRace = () => {
    const nextRace = race + 1;
    const reset = players.map((player) => ({ ...player, position: 0, stars: 0, collectedStarTiles: [], downed: false, protectionTurns: 0, skillsUsed: [], activeAthlete: undefined, finishedAt: undefined }));
    if (nextRace >= 3) { setPlayers(reset); setPhase("final"); return; }
    setPlayers(reset); setRace(nextRace); setAthleteIndex(0); setFinishOrder([]); setQuestion(null); setActivity("");
    setPhase(reset[0].isAi || mode === "ai" ? "athletePick" : "athleteHandoff");
  };
  const applyAwards = () => {
    const additions = scoreRace(players, finishOrder);
    setPlayers((value) => value.map((player) => ({ ...player, score: player.score + (additions.find((item) => item.id === player.id)?.total ?? 0) })));
  };
  useEffect(() => { if (phase === "awards") applyAwards(); }, [phase]);

  const skillTargets = currentSkill === "trip" ? players.filter((player) => activePlayer && player.id !== activePlayer.id && canTrip(activePlayer, player)) : currentSkill === "swap" ? players.filter((player) => activePlayer && player.id !== activePlayer.id && canSwap(activePlayer, player)) : [];
  const skillAvailable = Boolean(activePlayer && currentAthlete && !activePlayer.skillsUsed.includes(currentAthlete));
  const winners = scoreboard.filter((player) => player.score === (scoreboard[0]?.score ?? 0));

  return <section className={`pinyin-power-cup-v3 ${isPresenting ? "power-cup-present" : ""}`}>
    <header className="power-cup-v3-toolbar"><CartoonArrowButton direction="back" label={c.back} onClick={onExit} className="power-cup-v3-back" /><div><h1>{c.title}</h1><p>{c.subtitle}</p></div><button className="power-cup-v3-rules" onClick={() => setRulesOpen(true)}>{c.rules}</button></header>
    {rulesOpen && <RulesModal locale={uiLocale} onClose={() => setRulesOpen(false)} />}
    {phase === "setup" && <section className="power-cup-v3-panel power-cup-v3-setup">
      <div className="power-cup-v3-setting"><h2>{c.mode}</h2><div className="power-cup-v3-segment"><button className={mode === "ai" ? "selected" : ""} onClick={() => setMode("ai")}>{c.ai}</button><button className={mode === "classroom" ? "selected" : ""} onClick={() => setMode("classroom")}>{c.classroom}</button></div></div>
      <div className="power-cup-v3-setting"><h2>{c.players}</h2><div className="power-cup-v3-segment">{[2, 3, 4].map((count) => <button key={count} className={playerCount === count ? "selected" : ""} onClick={() => setPlayerCount(count)}>{count}</button>)}</div></div>
      <div className="power-cup-v3-setting"><h2>{c.difficulty}</h2><div className="power-cup-v3-segment">{(["easy", "normal", "hard"] as PowerCupDifficulty[]).map((level) => <button key={level} className={difficulty === level ? "selected" : ""} onClick={() => setDifficulty(level)}>{c[level]}</button>)}</div></div>
      <div className="power-cup-v3-setting"><h2>{c.modules}</h2><div className="power-cup-v3-module-grid">{allPowerCupModules.map((module) => <label key={module}><input type="checkbox" checked={modules.includes(module)} onChange={() => toggleModule(module)} /> <span>{c[`module${module[0].toUpperCase()}${module.slice(1)}`]}</span></label>)}</div></div>
      <p className="power-cup-v3-text-note">{c.readingOnly}</p><button className="power-cup-v3-primary" disabled={!modules.length} onClick={startSetup}>{c.start}</button>
    </section>}
    {phase === "teamHandoff" && <section className="power-cup-v3-handoff"><p>{c.passDevice}</p><h2>{players[teamIndex]?.name}</h2><button className="power-cup-v3-primary" onClick={() => setPhase("teamPick")}>{c.showSelection}</button></section>}
    {phase === "teamPick" && <section className="power-cup-v3-panel power-cup-v3-select"><h2>{c.chooseThree} · {players[teamIndex]?.name}</h2><div className="power-cup-v3-athletes">{athleteOrder.map((athlete) => <button key={athlete} className={selection.includes(athlete) ? "selected" : ""} onClick={() => setSelection((value) => value.includes(athlete) ? value.filter((item) => item !== athlete) : value.length < 3 ? [...value, athlete] : value)}><img src={powerCupAthletes[athlete].image} alt="" /><strong>{athleteLabel(athlete)}</strong><em>{powerCupAthletes[athlete].englishName}</em><small>{c[detailKey(athlete)]}</small></button>)}</div><footer><button onClick={chooseRandomTeam}>{c.quickTeam}</button><button className="power-cup-v3-primary" disabled={selection.length !== 3} onClick={confirmTeam}>{c.confirmTeam}</button></footer></section>}
    {phase === "athleteHandoff" && <section className="power-cup-v3-handoff"><p>{c.passDevice}</p><h2>{players[athleteIndex]?.name}</h2><p>{text(c.race, { race: race + 1 })}</p><button className="power-cup-v3-primary" onClick={() => setPhase("athletePick")}>{c.showSelection}</button></section>}
    {phase === "athletePick" && <section className="power-cup-v3-panel power-cup-v3-select"><h2>{c.selectAthlete} · {players[athleteIndex]?.name}</h2><div className="power-cup-v3-athletes compact">{players[athleteIndex]?.team.map((athlete) => <button key={athlete} disabled={players[athleteIndex]?.used.includes(athlete)} className={players[athleteIndex]?.used.includes(athlete) ? "used" : ""} onClick={() => chooseAthlete(athlete)}><img src={powerCupAthletes[athlete].image} alt="" /><strong>{athleteLabel(athlete)}</strong><em>{powerCupAthletes[athlete].englishName}</em><small>{c[detailKey(athlete)]}</small></button>)}</div></section>}
    {!["setup", "teamHandoff", "teamPick", "athleteHandoff", "athletePick", "final"].includes(phase) && <section className="power-cup-v3-game">
      <div className="power-cup-v3-scorebar"><strong>{text(c.race, { race: race + 1 })} · {c[raceStage(race)]}</strong><div className="power-cup-v3-turn-status"><span className="current" style={{ "--cup-player": activePlayer?.color ?? "#7456bd" } as React.CSSProperties}>{activePlayer?.name} {currentAthlete ? `· ${athleteLabel(currentAthlete)}` : ""}</span></div><div>{players.map((player) => <span style={{ "--cup-player": player.color } as React.CSSProperties} className={player.id === activePlayer?.id ? "active" : ""} key={player.id}>{player.name}<b>{c.score} {player.score}</b><em>★{player.stars}</em></span>)}</div></div>
      <div className="power-cup-v3-board-wrap">{fallbackBoard ? <FlatBoard players={players} locale={uiLocale} /> : <PowerCupScene players={players} diceValue={diceValue} diceRolling={diceRolling} resetLabel={resetViewCopy[uiLocale]} onFallback={showFallbackBoard} />}{boardNotice && <div className={`power-cup-v3-board-notice ${boardNotice.kind}`} role="status">{boardNotice.athlete ? <img src={powerCupAthletes[boardNotice.athlete].image} alt="" /> : <b>{boardNotice.icon}</b>}<div>{boardNotice.athlete && <strong><span>{athleteLabel(boardNotice.athlete)}</span><em>{powerCupAthletes[boardNotice.athlete].englishName}</em></strong>}<span>{boardNotice.text}</span></div></div>}{fallbackBoard && <p>{c.webglFallback}</p>}</div>
      <BoardLegend locale={uiLocale} />
      {questionPhase && question && !question.requiresTeacher && <section className="power-cup-v3-challenge"><header><span>{recoveryTurn ? c.recovering : `${c.turn} · ${activePlayer?.name}`}</span><small>{recoveryTurn ? c.recoveryInfo : c.answer}</small></header><h2>{questionText?.prompt}</h2>{question.toneTask ? <div className="power-cup-v3-tone-task" onKeyDown={(event) => {
        if (/^[1-4]$/.test(event.key)) setToneChoice(Number(event.key) as 1 | 2 | 3 | 4);
        if (event.key === "Enter") submitToneAnswer();
      }}>
        <div className="power-cup-v3-tone-word" aria-label={question.toneTask.base}>{question.toneTask.letters.map((letter) => <button key={letter} className={toneLetter === letter ? "selected" : ""} onClick={() => setToneLetter(letter)}>{letter}</button>)}</div>
        <div className="power-cup-v3-tone-choices" aria-label={questionText?.toneChoices}>{([1, 2, 3, 4] as const).map((tone) => <button key={tone} aria-label={getPowerCupToneName(uiLocale, tone)} className={toneChoice === tone ? "selected" : ""} onClick={() => setToneChoice(tone)}>{tone}</button>)}</div>
        <button className="power-cup-v3-primary" disabled={!toneLetter || !toneChoice} onClick={submitToneAnswer}>{questionText?.submit}</button>
      </div> : <div className="power-cup-v3-options">{question.options.map((option) => <button key={option} onClick={() => submitAnswer(option)}>{option}</button>)}</div>}{phase === "retry" && <p>{c.retry}</p>}</section>}
      {teacherReadingPhase && question && <section className="power-cup-v3-challenge power-cup-v3-teacher-check">
        <p className={`power-cup-v3-card-prompt${question.kind === "read" ? " reading-card" : ""}`}>
          {question.kind === "read" ? question.display : questionText?.prompt}
        </p>
        <div className="power-cup-v3-teacher-actions">
          <button
            className="power-cup-v3-icon-action retry"
            aria-label={teacherReading.retry}
            onClick={() => {
              setActivity("");
              if (question.requiresTeacher) submitAnswer("__teacher_retry__", true);
            }}
          >🔁</button>
          <button
            className="power-cup-v3-icon-action pass"
            aria-label={teacherReading.pass}
            onClick={() => {
              setActivity("");
              if (question.requiresTeacher) submitAnswer(question.correct, true);
              else setPhase("roll");
            }}
          >✅</button>
        </div>
      </section>}
      {phase === "feedback" && <section className="power-cup-v3-feedback"><h2>{feedback?.message}</h2>{feedback?.correction && <p>{c.correction}: <b>{feedback.correction}</b></p>}<button className="power-cup-v3-primary" onClick={endTurn}>{c.skipSkill}</button></section>}
      {phase === "roll" && <section className="power-cup-v3-action"><h2>{c.turn} · {activePlayer?.name}</h2><button className="power-cup-v3-primary" onClick={() => rollDie()}>{c.roll}</button>{showDevDice && <div className="power-cup-v3-dev-dice" aria-label="Development die controls">{[1, 2, 3, 4, 5, 6].map((value) => <button key={value} onClick={() => rollDie(value)}>{value}</button>)}</div>}</section>}
      {phase === "reroll" && <section className="power-cup-v3-action"><h2>{athleteLabel("pony")} · {notices.reroll}: {diceValue}</h2><div><button onClick={() => chooseReroll(false)}>{c.keepRoll}</button><button className="power-cup-v3-primary" onClick={() => chooseReroll(true)}>{c.reroll}</button></div></section>}
      {phase === "skill" && <section className="power-cup-v3-skill"><h2>{c.turn} · {activePlayer?.name}</h2>{currentSkill === "leap" && skillAvailable && moveSnapshot?.passedIds.length ? <button className="power-cup-v3-primary" onClick={useRabbitLeap}>{athleteLabel("rabbit")} · {notices.leap}</button> : null}{currentSkill === "trip" && skillAvailable && skillTargets.length ? <div><p>{c.chooseTarget}</p>{skillTargets.map((player) => <button key={player.id} onClick={() => useTrip(player.id)}>{athleteLabel("grayPointedEar")} · {player.activeAthlete ? athleteLabel(player.activeAthlete) : player.name}</button>)}</div> : null}{currentSkill === "swap" && skillAvailable && skillTargets.length ? <div><p>{c.chooseTarget}</p>{skillTargets.map((player) => <button key={player.id} onClick={() => useFoxSwap(player.id)}>{athleteLabel("fox")} · {player.activeAthlete ? athleteLabel(player.activeAthlete) : player.name}</button>)}</div> : null}<button onClick={endTurn}>{c.skipSkill}</button></section>}
      {phase === "awards" && <section className="power-cup-v3-awards"><h2>{c.awards}</h2><div>{finishOrder.map((id, index) => { const player = players.find((item) => item.id === id); return player ? <article key={id}><span>#{index + 1}</span><img src={player.activeAthlete ? powerCupAthletes[player.activeAthlete].image : ""} alt="" /><strong>{player.name}{player.activeAthlete ? ` · ${athleteFullLabel(player.activeAthlete)}` : ""}</strong><small>{index === 0 ? "+3" : index === 1 ? "+2" : "+0"} + ★{player.stars}</small></article> : null; })}</div><button className="power-cup-v3-primary" onClick={beginNextRace}>{race === 2 ? c.finish : c.nextRace}</button></section>}
    </section>}
    {phase === "final" && <section className="power-cup-v3-panel power-cup-v3-final"><h2>{winners.length > 1 ? c.sharedChampion : c.champion}</h2><div className="power-cup-v3-winners">{winners.map((player) => <article key={player.id}><span>🏆</span><strong>{player.name}{player.activeAthlete ? ` · ${athleteFullLabel(player.activeAthlete)}` : ""}</strong><b>{player.score}</b></article>)}</div><div className="power-cup-v3-leaderboard">{scoreboard.map((player, index) => <span key={player.id}><b>{index + 1}</b><i>{player.name}{player.activeAthlete ? ` · ${athleteFullLabel(player.activeAthlete)}` : ""}</i><strong>{player.score}</strong></span>)}</div><footer><button onClick={() => setPhase("setup")}>{c.setup}</button><button className="power-cup-v3-primary" onClick={startSetup}>{c.playAgain}</button></footer></section>}
  </section>;
}

"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from "react";
import { createPortal } from "react-dom";
import { addToneMark } from "./lib/pinyin-tone";
import { courseFinalGroups, resolveCourseSyllable, syllableInitials } from "./lib/pinyin-syllables";

import { ClassroomCelebration, ClassroomRoom, useClassroomChampion, type RaceSettings } from "./classroom/ClassroomRoom";
import { classroomCopy } from "./classroom/copy";
import { useClassroom } from "./classroom/useClassroom";
import type { ClassroomLocale, RaceBankItem } from "./classroom/protocol";

export type { ClassroomLocale } from "./classroom/protocol";

type Point = { x: number; y: number };
type StrokeObject = { id: string; kind: "stroke"; points: Point[]; color: string; width: number; highlighter?: boolean; x: number; y: number };
type TextObject = { id: string; kind: "text"; text: string; color: string; size: number; x: number; y: number };
type PinyinCardType = "initialCard" | "finalCard" | "toneCard" | "syllableCard";
type PinyinObject = { id: string; kind: "pinyin"; text: string; value?: string; cardType?: PinyinCardType; x: number; y: number; tone?: number; width?: number; height?: number; fontSize?: number; fontFamily?: string; color?: string; zIndex?: number };
type ShapeObject = { id: string; kind: "shape"; shape: "line" | "arrow" | "rect" | "ellipse"; x: number; y: number; x2: number; y2: number; color: string; width: number };
type BoardObject = StrokeObject | TextObject | PinyinObject | ShapeObject;
type BoardPage = { id: string; name: string; background: "blank" | "four" | "five"; objects: BoardObject[] };
type Tool = "pan" | "select" | "pen" | "highlighter" | "eraser" | "text" | "shape";
type Tab = "board" | "tools" | "score" | "live";
type ToolView = "home" | "timer" | "stopwatch" | "dice";
type FloatingMode = "collapsed" | "floating" | "expanded";
type TimerState = { duration: number; remaining: number; endAt: number | null; running: boolean; completed: boolean };
type StopwatchState = { elapsed: number; startedAt: number | null; running: boolean };
type ScoreEntry = { id: string; name: string; color: string; score: number };
type ScoreHistory = { entries: ScoreEntry[] };
type ScoreboardState = { kind: "groups" | "students"; entries: ScoreEntry[]; step: number; history: ScoreHistory[] };
type PanelSelection = { cardType: PinyinCardType; value: string };
type PaletteDrag = PanelSelection & { pointerId: number; startX: number; startY: number; clientX: number; clientY: number; moved: boolean };
type DragSession = { pointerId: number; objectId: string; startPointer: Point; startObject: BoardObject; original: BoardObject[]; moved: boolean };
type PersistedState = {
  version: 1 | 2 | 3;
  pages: BoardPage[];
  activePageId: string;
  mode: FloatingMode;
  activeTab: Tab;
  rect: { x: number; y: number; width: number; height: number };
  canvasViewport: Point;
  timer: TimerState;
  stopwatch: StopwatchState;
  diceCount: number;
  diceValues: number[];
  scoreboard: ScoreboardState;
  raceAwards?: string[];
};

const STORAGE_KEY = "cwe-classroom-whiteboard-v1";
const CANVAS = { width: 1280, height: 720 };
const colors = ["#326ed0", "#ef6c69", "#27a777", "#8b5bd6", "#f2a23a", "#253b5f"];
const initialRows = [
  syllableInitials.slice(0, 4), syllableInitials.slice(4, 8), syllableInitials.slice(8, 11),
  syllableInitials.slice(11, 14), syllableInitials.slice(14, 18), syllableInitials.slice(18), [""],
];
const finalGroups = courseFinalGroups;
const toneSymbols: Record<number, string> = { 0: "·", 1: "¯", 2: "ˊ", 3: "ˇ", 4: "ˋ" };
const eraserRadii = [8, 16, 28] as const;

const toolUi: Record<ClassroomLocale, { home: string; back: string; zoom: string; pan: string; resetCanvas: string; stroke: string; textSize: string; thin: string; medium: string; thick: string; invalidCombo: string; diceCount: string; panelHint: string; singleInsert: string; eraserSize: string; eraserSmall: string; eraserMedium: string; eraserLarge: string }> = {
  zh: { home: "课堂工具", back: "返回课堂工具", zoom: "缩放", pan: "拖动画布", resetCanvas: "重置画布位置", stroke: "笔触粗细", textSize: "文字大小", thin: "细", medium: "中", thick: "粗", invalidCombo: "不是合法的拼音组合", diceCount: "骰子个数", panelHint: "单击组合 · 双击插入 · 拖到白板", singleInsert: "单独插入", eraserSize: "橡皮擦大小", eraserSmall: "小", eraserMedium: "中", eraserLarge: "大" },
  en: { home: "Class tools", back: "Back to tools", zoom: "Zoom", pan: "Pan canvas", resetCanvas: "Reset canvas position", stroke: "Stroke width", textSize: "Text size", thin: "Thin", medium: "Medium", thick: "Thick", invalidCombo: "This is not a valid pinyin combination", diceCount: "Number of Dice", panelHint: "Click to build · Double-click to insert · Drag to board", singleInsert: "Insert single", eraserSize: "Eraser size", eraserSmall: "Small", eraserMedium: "Medium", eraserLarge: "Large" },
  ko: { home: "수업 도구", back: "수업 도구로 돌아가기", zoom: "확대/축소", pan: "캔버스 이동", resetCanvas: "캔버스 위치 재설정", stroke: "선 굵기", textSize: "글자 크기", thin: "가는", medium: "중간", thick: "굵은", invalidCombo: "올바른 병음 조합이 아닙니다", diceCount: "주사위 개수", panelHint: "한 번 눌러 조합 · 두 번 눌러 삽입 · 보드로 끌기", singleInsert: "단독 삽입", eraserSize: "지우개 크기", eraserSmall: "작게", eraserMedium: "중간", eraserLarge: "크게" },
  ja: { home: "授業ツール", back: "授業ツールに戻る", zoom: "ズーム", pan: "キャンバスを移動", resetCanvas: "キャンバスの位置をリセット", stroke: "線の太さ", textSize: "文字サイズ", thin: "細い", medium: "中", thick: "太い", invalidCombo: "有効なピンインの組み合わせではありません", diceCount: "サイコロの数", panelHint: "クリックで組合せ · ダブルクリックで挿入 · ボードへドラッグ", singleInsert: "単独で挿入", eraserSize: "消しゴムの大きさ", eraserSmall: "小", eraserMedium: "中", eraserLarge: "大" },
  es: { home: "Herramientas", back: "Volver a herramientas", zoom: "Zoom", pan: "Mover lienzo", resetCanvas: "Restablecer posición", stroke: "Grosor", textSize: "Tamaño del texto", thin: "Fino", medium: "Medio", thick: "Grueso", invalidCombo: "No es una combinación de pinyin válida", diceCount: "Número de dados", panelHint: "Clic para combinar · Doble clic para insertar · Arrastra al tablero", singleInsert: "Insertar solo", eraserSize: "Tamaño del borrador", eraserSmall: "Pequeño", eraserMedium: "Mediano", eraserLarge: "Grande" },
  fr: { home: "Outils", back: "Retour aux outils", zoom: "Zoom", pan: "Déplacer le tableau", resetCanvas: "Réinitialiser la position", stroke: "Épaisseur", textSize: "Taille du texte", thin: "Fin", medium: "Moyen", thick: "Épais", invalidCombo: "Cette combinaison de pinyin n'est pas valide", diceCount: "Nombre de dés", panelHint: "Cliquer pour combiner · Double-cliquer pour insérer · Glisser vers le tableau", singleInsert: "Insérer seul", eraserSize: "Taille de la gomme", eraserSmall: "Petit", eraserMedium: "Moyen", eraserLarge: "Grand" },
};

const copy = {
  zh: { launcher: "白板", title: "课堂白板", saved: "已保存", saving: "保存中", local: "本机草稿", board: "白板", tools: "课堂工具", score: "计分板", collapse: "收起", expand: "放大", restore: "还原", select: "选择", pen: "画笔", highlighter: "荧光笔", eraser: "橡皮", text: "文字", shape: "图形", undo: "撤销", redo: "重做", clear: "清空", newPage: "新建页", page: "第 {n} 页", previous: "上一页", next: "下一页", background: "背景", blank: "空白", four: "四线三格", five: "五度声调图", initials: "声母", finals: "韵母", tone: "声调", combine: "拼读组合", add: "加入白板", invalid: "这个组合不在当前教学音节表中", zero: "零声母", timer: "倒计时", stopwatch: "秒表", dice: "骰子", start: "开始", pause: "暂停", resume: "继续", reset: "重置", minutes: "分钟", seconds: "秒", custom: "自定义", roll: "掷骰", total: "总和", groups: "分组", students: "学生", group: "第 {n} 组", student: "学生 {n}", addGroup: "添加", removeGroup: "删除", points: "分", step: "步长", undoScore: "撤销计分", resetRound: "本轮清零", ranking: "结算", allowNegative: "允许负分", confirm: "确定", cancel: "取消", resetConfirm: "清零本轮分数？", removeConfirm: "删除这个分组？", close: "关闭", copied: "已复制", delete: "删除", fit: "适应画面", small: "缩小" },
  en: { launcher: "Whiteboard", title: "Classroom Whiteboard", saved: "Saved", saving: "Saving", local: "Local draft", board: "Whiteboard", tools: "Class tools", score: "Scoreboard", collapse: "Collapse", expand: "Expand", restore: "Restore", select: "Select", pen: "Pen", highlighter: "Highlight", eraser: "Eraser", text: "Text", shape: "Shape", undo: "Undo", redo: "Redo", clear: "Clear", newPage: "New page", page: "Page {n}", previous: "Previous", next: "Next", background: "Background", blank: "Blank", four: "Four-line grid", five: "Tone grid", initials: "Initials", finals: "Finals", tone: "Tones", combine: "Build a syllable", add: "Add to board", invalid: "This combination is not in the current syllable table", zero: "No initial", timer: "Timer", stopwatch: "Stopwatch", dice: "Dice", start: "Start", pause: "Pause", resume: "Resume", reset: "Reset", minutes: "minutes", seconds: "seconds", custom: "Custom", roll: "Roll", total: "Total", groups: "Groups", students: "Students", group: "Group {n}", student: "Student {n}", addGroup: "Add", removeGroup: "Remove", points: "pts", step: "Step", undoScore: "Undo score", resetRound: "Reset round", ranking: "Results", allowNegative: "Allow negative scores", confirm: "Confirm", cancel: "Cancel", resetConfirm: "Reset scores for this round?", removeConfirm: "Remove this group?", close: "Close", copied: "Copied", delete: "Delete", fit: "Fit canvas", small: "Minimize" },
  ko: { launcher: "화이트보드", title: "수업 화이트보드", saved: "저장됨", saving: "저장 중", local: "로컬 초안", board: "화이트보드", tools: "수업 도구", score: "점수판", collapse: "접기", expand: "확대", restore: "복원", select: "선택", pen: "펜", highlighter: "형광펜", eraser: "지우개", text: "텍스트", shape: "도형", undo: "실행 취소", redo: "다시 실행", clear: "지우기", newPage: "새 페이지", page: "{n}쪽", previous: "이전", next: "다음", background: "배경", blank: "빈 화면", four: "사선 삼격", five: "성조선", initials: "성모", finals: "운모", tone: "성조", combine: "음절 조합", add: "화이트보드에 추가", invalid: "현재 음절표에 없는 조합입니다", zero: "무성모", timer: "타이머", stopwatch: "스톱워치", dice: "주사위", start: "시작", pause: "일시정지", resume: "계속", reset: "초기화", minutes: "분", seconds: "초", custom: "직접 설정", roll: "굴리기", total: "합계", groups: "모둠", students: "학생", group: "{n}모둠", student: "학생 {n}", addGroup: "추가", removeGroup: "삭제", points: "점", step: "단계", undoScore: "점수 취소", resetRound: "이번 라운드 초기화", ranking: "결과", allowNegative: "음수 허용", confirm: "확인", cancel: "취소", resetConfirm: "이번 라운드 점수를 초기화할까요?", removeConfirm: "이 모둠을 삭제할까요?", close: "닫기", copied: "복사됨", delete: "삭제", fit: "화면 맞춤", small: "최소화" },
  ja: { launcher: "ホワイトボード", title: "授業ホワイトボード", saved: "保存済み", saving: "保存中", local: "ローカル下書き", board: "ホワイトボード", tools: "授業ツール", score: "スコア", collapse: "閉じる", expand: "拡大", restore: "戻す", select: "選択", pen: "ペン", highlighter: "蛍光ペン", eraser: "消しゴム", text: "文字", shape: "図形", undo: "元に戻す", redo: "やり直す", clear: "消去", newPage: "新しいページ", page: "{n}ページ", previous: "前へ", next: "次へ", background: "背景", blank: "白紙", four: "四線三格", five: "声調線", initials: "声母", finals: "韻母", tone: "声調", combine: "音節を作る", add: "ボードに追加", invalid: "現在の音節表にない組み合わせです", zero: "ゼロ声母", timer: "タイマー", stopwatch: "ストップウォッチ", dice: "サイコロ", start: "開始", pause: "一時停止", resume: "再開", reset: "リセット", minutes: "分", seconds: "秒", custom: "カスタム", roll: "振る", total: "合計", groups: "グループ", students: "生徒", group: "グループ {n}", student: "生徒 {n}", addGroup: "追加", removeGroup: "削除", points: "点", step: "刻み", undoScore: "得点を戻す", resetRound: "今回をリセット", ranking: "結果", allowNegative: "マイナスを許可", confirm: "確認", cancel: "キャンセル", resetConfirm: "今回の点数をリセットしますか？", removeConfirm: "このグループを削除しますか？", close: "閉じる", copied: "コピー済み", delete: "削除", fit: "全体表示", small: "最小化" },
  es: { launcher: "Pizarra", title: "Pizarra de clase", saved: "Guardado", saving: "Guardando", local: "Borrador local", board: "Pizarra", tools: "Herramientas", score: "Marcador", collapse: "Contraer", expand: "Ampliar", restore: "Restaurar", select: "Seleccionar", pen: "Lápiz", highlighter: "Resaltar", eraser: "Borrador", text: "Texto", shape: "Forma", undo: "Deshacer", redo: "Rehacer", clear: "Limpiar", newPage: "Nueva página", page: "Página {n}", previous: "Anterior", next: "Siguiente", background: "Fondo", blank: "Blanco", four: "Cuadrícula", five: "Líneas de tono", initials: "Iniciales", finals: "Finales", tone: "Tono", combine: "Crear sílaba", add: "Añadir", invalid: "Esta combinación no está en la tabla actual", zero: "Sin inicial", timer: "Temporizador", stopwatch: "Cronómetro", dice: "Dados", start: "Iniciar", pause: "Pausa", resume: "Continuar", reset: "Reiniciar", minutes: "minutos", seconds: "segundos", custom: "Personalizado", roll: "Tirar", total: "Total", groups: "Grupos", students: "Estudiantes", group: "Grupo {n}", student: "Estudiante {n}", addGroup: "Añadir", removeGroup: "Eliminar", points: "pts", step: "Paso", undoScore: "Deshacer puntos", resetRound: "Reiniciar ronda", ranking: "Resultados", allowNegative: "Permitir negativos", confirm: "Confirmar", cancel: "Cancelar", resetConfirm: "¿Reiniciar las puntuaciones?", removeConfirm: "¿Eliminar este grupo?", close: "Cerrar", copied: "Copiado", delete: "Eliminar", fit: "Ajustar", small: "Minimizar" },
  fr: { launcher: "Tableau", title: "Tableau de classe", saved: "Enregistré", saving: "Enregistrement", local: "Brouillon local", board: "Tableau", tools: "Outils", score: "Scores", collapse: "Réduire", expand: "Agrandir", restore: "Restaurer", select: "Sélectionner", pen: "Stylo", highlighter: "Surligneur", eraser: "Gomme", text: "Texte", shape: "Forme", undo: "Annuler", redo: "Rétablir", clear: "Effacer", newPage: "Nouvelle page", page: "Page {n}", previous: "Précédent", next: "Suivant", background: "Fond", blank: "Blanc", four: "Lignes d'écriture", five: "Lignes de tons", initials: "Initiales", finals: "Finales", tone: "Ton", combine: "Créer une syllabe", add: "Ajouter", invalid: "Cette combinaison n'est pas dans le tableau actuel", zero: "Sans initiale", timer: "Minuteur", stopwatch: "Chronomètre", dice: "Dés", start: "Démarrer", pause: "Pause", resume: "Reprendre", reset: "Réinitialiser", minutes: "minutes", seconds: "secondes", custom: "Personnalisé", roll: "Lancer", total: "Total", groups: "Groupes", students: "Élèves", group: "Groupe {n}", student: "Élève {n}", addGroup: "Ajouter", removeGroup: "Supprimer", points: "pts", step: "Pas", undoScore: "Annuler le score", resetRound: "Réinitialiser", ranking: "Résultats", allowNegative: "Autoriser les négatifs", confirm: "Confirmer", cancel: "Annuler", resetConfirm: "Réinitialiser les scores ?", removeConfirm: "Supprimer ce groupe ?", close: "Fermer", copied: "Copié", delete: "Supprimer", fit: "Ajuster", small: "Réduire" },
} as const;

function uid(prefix: string) { return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`; }
function newPage(index: number): BoardPage { return { id: uid("page"), name: String(index), background: "blank", objects: [] }; }
function defaultEntries(kind: "groups" | "students", count = 2): ScoreEntry[] {
  return Array.from({ length: count }, (_, index) => ({ id: uid("team"), name: kind === "groups" ? `Group ${index + 1}` : `Student ${index + 1}`, color: colors[index % colors.length], score: 0 }));
}
function initialState(): PersistedState {
  const page = newPage(1);
  return { version: 3, pages: [page], activePageId: page.id, mode: "collapsed", activeTab: "board", rect: { x: 110, y: 90, width: 1320, height: 780 }, canvasViewport: { x: 0, y: 0 }, timer: { duration: 60, remaining: 60, endAt: null, running: false, completed: false }, stopwatch: { elapsed: 0, startedAt: null, running: false }, diceCount: 1, diceValues: [1], scoreboard: { kind: "groups", entries: defaultEntries("groups"), step: 1, history: [] } };
}
function cloneObjects(objects: BoardObject[]) { return objects.map((object) => ({ ...object, ...(object.kind === "stroke" ? { points: object.points.map((point) => ({ ...point })) } : {}) })); }
function formatTime(milliseconds: number) { const seconds = Math.max(0, Math.ceil(milliseconds / 1000)); return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`; }
function pinyinCardMetrics(text: string, cardType: PinyinCardType = "syllableCard") {
  const glyphCount = Array.from(text.normalize("NFC")).length;
  if (cardType === "toneCard") return { width: 94, height: 104 };
  if (cardType === "initialCard" || cardType === "finalCard") return { width: Math.max(118, glyphCount * 54 + 50), height: 110 };
  return { width: Math.max(164, glyphCount * 54 + 64), height: 118 };
}

function pinyinCardVisual(cardType: PinyinCardType) {
  if (cardType === "initialCard") return { fill: "#fff7e9", stroke: "#e8bf85", color: "#765229" };
  if (cardType === "finalCard") return { fill: "#f3f6f9", stroke: "#c3cfdb", color: "#536779" };
  if (cardType === "toneCard") return { fill: "#ebf5ff", stroke: "#a6c8eb", color: "#3776b5" };
  return { fill: "#f4f8ff", stroke: "#c8d8ed", color: "#254d85" };
}

function normalizeBoardPages(pages: BoardPage[]): BoardPage[] {
  return pages.map((page) => {
    const objectIds = new Set<string>();
    return {
      ...page,
      objects: page.objects.map((object) => {
        // Saved drafts from early whiteboard versions can contain duplicate IDs.
        // Keep every object, but give later duplicates their own stable identity.
        const id = object.id && !objectIds.has(object.id) ? object.id : uid(object.kind);
        objectIds.add(id);
        if (object.kind !== "pinyin") return { ...object, id };
        const text = object.text.normalize("NFC");
        const cardType = object.cardType || "syllableCard";
        const metrics = pinyinCardMetrics(text, cardType);
        const width = object.width || metrics.width;
        const height = object.height || metrics.height;
        return {
          ...object,
          id,
          text,
          value: object.value || text,
          cardType,
          fontSize: object.fontSize || (cardType === "toneCard" ? 60 : 54),
          fontFamily: object.fontFamily || "var(--font-hand)",
          color: object.color || pinyinCardVisual(cardType).color,
          width,
          height,
          x: Math.max(width / 2 + 16, Math.min(CANVAS.width - width / 2 - 16, object.x)),
          y: Math.max(height * .7 + 16, Math.min(CANVAS.height - height * .3 - 16, object.y)),
        };
      }),
    };
  });
}

function ToolButton({ active, label, icon, tone, onClick }: { active?: boolean; label: string; icon: string; tone?: string; onClick: () => void }) {
  return <button type="button" className={`classroom-tool-button ${active ? "active" : ""}`} onClick={onClick} aria-label={label} title={label} aria-pressed={active}>
    <span className={`classroom-tool-glyph ${tone ?? ""}`} aria-hidden="true">{icon}</span><small>{label}</small>
  </button>;
}

function DicePips({ value }: { value: number }) {
  const active = new Set({ 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] }[value] || []);
  return <span className="dice-pips" aria-label={String(value)}>{Array.from({ length: 9 }, (_, index) => <i key={index} className={active.has(index + 1) ? "on" : ""} />)}</span>;
}

export function ClassroomToolsOverlay({ locale, presentationActive, raceBank, raceSettings }: {
  locale: ClassroomLocale; presentationActive: boolean; raceBank: RaceBankItem[]; raceSettings?: RaceSettings;
}) {
  const t = copy[locale];
  const liveCopy = classroomCopy[locale];
  const connection = useClassroom("teacher");
  const champion = useClassroomChampion(connection, "teacher");
  const [paletteOpen, setPaletteOpen] = useState(true);
  const [paletteTab, setPaletteTab] = useState<"initials" | "finals" | "tone">("initials");
  const [moreOpen, setMoreOpen] = useState(false);
  const [state, setState] = useState<PersistedState>(initialState);
  const [hydrated, setHydrated] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null);
  const [saveState, setSaveState] = useState<"saved" | "saving" | "error">("saved");
  const [tool, setTool] = useState<Tool>("select");
  const [lastDrawingTool, setLastDrawingTool] = useState<"pen" | "highlighter">("pen");
  const [toolView, setToolView] = useState<ToolView>("home");
  const [shape, setShape] = useState<ShapeObject["shape"]>("rect");
  const [ink, setInk] = useState("#326ed0");
  const [width, setWidth] = useState(7);
  const [canvasZoom, setCanvasZoom] = useState(100);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draftStroke, setDraftStroke] = useState<StrokeObject | null>(null);
  const [draftShape, setDraftShape] = useState<ShapeObject | null>(null);
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [history, setHistory] = useState<Record<string, BoardObject[][]>>({});
  const [future, setFuture] = useState<Record<string, BoardObject[][]>>({});
  const [combo, setCombo] = useState({ initial: "h", final: "ao", tone: 3 });
  const [canvasPan, setCanvasPan] = useState<{ startX: number; startY: number; viewport: Point } | null>(null);
  const [eraserSize, setEraserSize] = useState<(typeof eraserRadii)[number]>(16);
  const [eraserCursor, setEraserCursor] = useState<Point | null>(null);
  const [lastPanelSelection, setLastPanelSelection] = useState<PanelSelection | null>(null);
  const [paletteDrag, setPaletteDrag] = useState<PaletteDrag | null>(null);
  const [panelDrag, setPanelDrag] = useState<{ startX: number; startY: number; x: number; y: number } | null>(null);
  const [rolling, setRolling] = useState(false);
  const [rollingValues, setRollingValues] = useState<number[] | null>(null);
  const [now, setNow] = useState(Date.now());
  const [confirmAction, setConfirmAction] = useState<null | "clear" | "deletePage" | "resetScore" | { remove: string; count?: number }>(null);
  const [allowNegative, setAllowNegative] = useState(false);
  const svgRef = useRef<SVGSVGElement>(null);
  const canvasWrapRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const latestState = useRef(state);
  const diceRollInterval = useRef<number | null>(null);
  const diceRollTimeout = useRef<number | null>(null);
  const panelClickTimer = useRef<number | null>(null);
  const suppressPanelClick = useRef(false);
  const erasing = useRef(false);
  const eraseChanged = useRef(false);
  const eraseOriginal = useRef<BoardObject[] | null>(null);
  const dragSession = useRef<DragSession | null>(null);
  const textEditorRef = useRef<HTMLTextAreaElement>(null);
  const textEditOriginal = useRef<{ pageId: string; objects: BoardObject[] } | null>(null);
  const textIsComposing = useRef(false);
  latestState.current = state;

  useEffect(() => {
    setMounted(true);
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw) as Partial<PersistedState>;
        if ((saved.version === 1 || saved.version === 2 || saved.version === 3) && Array.isArray(saved.pages) && saved.pages.length) {
          const timer = saved.timer || initialState().timer;
          const stopwatch = saved.stopwatch || initialState().stopwatch;
          setState({ ...initialState(), ...saved, pages: normalizeBoardPages(saved.pages), version: 3, canvasViewport: saved.canvasViewport || { x: 0, y: 0 }, mode: saved.mode || "collapsed", timer: { ...timer, running: false, endAt: null, remaining: timer.running && timer.endAt ? Math.max(0, Math.ceil((timer.endAt - Date.now()) / 1000)) : timer.remaining }, stopwatch: { ...stopwatch, running: false, startedAt: null }, scoreboard: { ...initialState().scoreboard, ...saved.scoreboard, history: saved.scoreboard?.history || [] } });
        }
      }
    } catch { setSaveState("error"); }
    setHydrated(true);
  }, []);

  useEffect(() => () => {
    if (panelClickTimer.current) window.clearTimeout(panelClickTimer.current);
  }, []);

  useEffect(() => {
    setPortalTarget(presentationActive ? document.getElementById("classroom-presentation-root") || document.body : document.body);
  }, [presentationActive]);

  useEffect(() => {
    if (!hydrated) return;
    setSaveState("saving");
    const persist = () => {
      try {
        const { scoreboard, ...rest } = latestState.current;
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...rest, scoreboard: { ...scoreboard, history: scoreboard.history.slice(-30) } }));
        setSaveState("saved");
      } catch { setSaveState("error"); }
    };
    const timerId = window.setTimeout(persist, 350);
    window.addEventListener("pagehide", persist);
    return () => {
      window.clearTimeout(timerId);
      window.removeEventListener("pagehide", persist);
    };
  }, [state, hydrated]);

  useEffect(() => {
    if (!state.timer.running && !state.stopwatch.running) return;
    const interval = window.setInterval(() => {
      const timestamp = Date.now();
      setNow(timestamp);
      setState((current) => {
        if (!current.timer.running || !current.timer.endAt || current.timer.endAt > timestamp) return current;
        return { ...current, timer: { ...current.timer, remaining: 0, running: false, endAt: null, completed: true } };
      });
    }, 250);
    return () => window.clearInterval(interval);
  }, [state.timer.running, state.stopwatch.running]);

  useEffect(() => () => {
    if (diceRollInterval.current) window.clearInterval(diceRollInterval.current);
    if (diceRollTimeout.current) window.clearTimeout(diceRollTimeout.current);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target?.closest("[data-classroom-tools]")) return;
      if (editingTextId || target?.matches("input, textarea, [contenteditable='true']")) return;
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "z") {
        event.preventDefault();
        if (event.shiftKey) redo(); else undo();
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "c" && selectedId) {
        const selected = page.objects.find((item) => item.id === selectedId);
        if (selected) {
          event.preventDefault();
          const duplicate = { ...selected, id: uid("copy"), x: selected.x + 26, y: selected.y + 26 } as BoardObject;
          if (duplicate.kind === "shape") { duplicate.x2 += 26; duplicate.y2 += 26; }
          if (duplicate.kind === "stroke") duplicate.points = duplicate.points.map((point) => ({ x: point.x + 26, y: point.y + 26 }));
          updatePage([...page.objects, duplicate]);
          setSelectedId(duplicate.id);
        }
      }
      if (event.key === "Delete" || event.key === "Backspace") { event.preventDefault(); deleteSelected(); }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const focusTextEditor = () => {
    window.requestAnimationFrame(() => {
      const editor = textEditorRef.current;
      if (!editor) return;
      editor.focus();
      editor.setSelectionRange(editor.value.length, editor.value.length);
    });
  };

  useEffect(() => {
    if (editingTextId) focusTextEditor();
  }, [editingTextId]);

  useEffect(() => {
    if (!panelRef.current || typeof ResizeObserver === "undefined") return;
    const panel = panelRef.current;
    const observer = new ResizeObserver(([entry]) => {
      if (state.mode !== "floating" || window.innerWidth <= 760) return;
      const size = entry.borderBoxSize?.[0];
      if (!size) return;
      const { inlineSize, blockSize } = size;
      const inlineStyle = panel.style;
      // CSS fits the floating panel to the window without overwriting its saved size.
      if (inlineSize < parseFloat(inlineStyle.width) || blockSize < parseFloat(inlineStyle.height)) return;
      setState((current) => Math.abs(current.rect.width - inlineSize) < 3 && Math.abs(current.rect.height - blockSize) < 3
        ? current : { ...current, rect: { ...current.rect, width: Math.round(inlineSize), height: Math.round(blockSize) } });
    });
    observer.observe(panel);
    return () => observer.disconnect();
  }, [state.mode, portalTarget]);

  useEffect(() => {
    if (raceSettings && hydrated) {
      setState((current) => ({ ...current, activeTab: "live", mode: current.mode === "collapsed" ? "floating" : current.mode }));
    }
  }, [raceSettings, hydrated]);

  const room = connection.room;
  useEffect(() => {
    if (!hydrated || !room?.awards.length) return;
    setState((current) => {
      const claimed = new Set(current.raceAwards);
      const awards = room.awards.filter((award) => !claimed.has(`${room.code}:${award.roundId}`));
      if (!awards.length) return current;
      const entries = [...current.scoreboard.entries];
      for (const award of awards) {
        const id = `race-${award.memberId}`;
        const index = entries.findIndex((entry) => entry.id === id);
        if (index < 0) entries.push({ id, name: award.name, score: 1, color: colors[entries.length % colors.length] });
        else entries[index] = { ...entries[index], score: entries[index].score + 1 };
      }
      return {
        ...current,
        raceAwards: [...claimed, ...awards.map((award) => `${room.code}:${award.roundId}`)],
        scoreboard: { ...current.scoreboard, entries, history: [...current.scoreboard.history.slice(-39), { entries: current.scoreboard.entries }] },
      };
    });
  }, [hydrated, room?.code, room?.awards]);

  const page = state.pages.find((item) => item.id === state.activePageId) || state.pages[0];
  const timerRemaining = state.timer.running && state.timer.endAt ? Math.max(0, state.timer.endAt - now) : state.timer.remaining * 1000;
  const stopwatchElapsed = state.stopwatch.running && state.stopwatch.startedAt ? state.stopwatch.elapsed + (now - state.stopwatch.startedAt) : state.stopwatch.elapsed;
  const composedBase = resolveCourseSyllable(combo.initial, combo.final);
  const composed = composedBase ? addToneMark(composedBase, combo.tone).normalize("NFC") : "";
  const comboKnown = Boolean(composedBase);
  const visibleDiceValues = rollingValues || state.diceValues;

  const pointFromClient = (clientX: number, clientY: number) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return { x: Math.max(0, Math.min(CANVAS.width, (clientX - rect.left) / rect.width * CANVAS.width)), y: Math.max(0, Math.min(CANVAS.height, (clientY - rect.top) / rect.height * CANVAS.height)) };
  };
  const pointAt = (event: ReactPointerEvent<SVGSVGElement | SVGGElement>) => pointFromClient(event.clientX, event.clientY);
  const visibleCanvasPoint = () => {
    const rect = svgRef.current?.getBoundingClientRect();
    return rect ? pointFromClient(rect.left + rect.width / 2, rect.top + rect.height / 2) : { x: CANVAS.width / 2, y: CANVAS.height / 2 };
  };
  const isOverCanvas = (clientX: number, clientY: number) => {
    const rect = canvasWrapRef.current?.getBoundingClientRect();
    return Boolean(rect && clientX >= rect.left && clientX <= rect.right && clientY >= rect.top && clientY <= rect.bottom);
  };
  const record = (previous: BoardObject[]) => {
    setHistory((current) => ({ ...current, [page.id]: [...(current[page.id] || []), cloneObjects(previous)].slice(-50) }));
    setFuture((current) => ({ ...current, [page.id]: [] }));
  };
  const updatePage = (objects: BoardObject[], shouldRecord = true) => {
    if (shouldRecord) record(page.objects);
    setState((current) => ({ ...current, pages: current.pages.map((item) => item.id === page.id ? { ...item, objects } : item) }));
  };
  const undo = () => {
    const snapshots = history[page.id] || [];
    const snapshot = snapshots.at(-1);
    if (!snapshot) return;
    setHistory((current) => ({ ...current, [page.id]: (current[page.id] || []).slice(0, -1) }));
    setFuture((current) => ({ ...current, [page.id]: [...(current[page.id] || []), cloneObjects(page.objects)].slice(-50) }));
    updatePage(cloneObjects(snapshot), false);
  };
  const redo = () => {
    const snapshots = future[page.id] || [];
    const snapshot = snapshots.at(-1);
    if (!snapshot) return;
    setFuture((current) => ({ ...current, [page.id]: (current[page.id] || []).slice(0, -1) }));
    setHistory((current) => ({ ...current, [page.id]: [...(current[page.id] || []), cloneObjects(page.objects)].slice(-50) }));
    updatePage(cloneObjects(snapshot), false);
  };
  const deleteSelected = () => { if (selectedId) { updatePage(page.objects.filter((item) => item.id !== selectedId)); setSelectedId(null); } };
  const addPinyin = (text: string, tone?: number, cardType: PinyinCardType = "syllableCard", point = visibleCanvasPoint()) => {
    const count = page.objects.filter((item) => item.kind === "pinyin").length;
    const offset = (count % 6) * 26;
    const normalized = text.normalize("NFC");
    const metrics = pinyinCardMetrics(normalized, cardType);
    const x = Math.max(metrics.width / 2 + 16, Math.min(CANVAS.width - metrics.width / 2 - 16, point.x + offset));
    const y = Math.max(metrics.height * .7 + 16, Math.min(CANVAS.height - metrics.height * .3 - 16, point.y + offset));
    const object: PinyinObject = { id: uid("pinyin"), kind: "pinyin", text: normalized, value: normalized, cardType, tone, x, y, ...metrics, fontSize: cardType === "toneCard" ? 60 : 54, fontFamily: "var(--font-hand)", color: pinyinCardVisual(cardType).color, zIndex: page.objects.length + 1 };
    updatePage([...page.objects, object]);
    setSelectedId(object.id);
    activateTool("select");
  };
  const activateTool = (next: Tool) => {
    setTool(next);
    setCanvasPan(null);
    dragSession.current = null;
    setEraserCursor(null);
    eraseOriginal.current = null;
    eraseChanged.current = false;
    if (next === "pen" || next === "highlighter") setLastDrawingTool(next);
  };
  const chooseInk = (color: string) => {
    setInk(color);
    const selected = page.objects.find((item) => item.id === selectedId);
    if (selected?.kind === "text") {
      updateSelectedText({ color });
      return;
    }
    activateTool(lastDrawingTool);
  };
  const addText = (at: Point) => {
    const object: TextObject = {
      id: uid("text"),
      kind: "text",
      text: "",
      color: ink,
      size: 40,
      x: Math.max(24, Math.min(CANVAS.width - 220, at.x)),
      y: Math.max(52, Math.min(CANVAS.height - 24, at.y)),
    };
    textEditOriginal.current = null;
    updatePage([...page.objects, object]);
    setSelectedId(object.id);
    setEditingTextId(object.id);
  };
  const updateText = (id: string, text: string) => {
    setState((current) => ({
      ...current,
      pages: current.pages.map((item) => item.id === current.activePageId
        ? { ...item, objects: item.objects.map((object) => object.id === id && object.kind === "text" ? { ...object, text } : object) }
        : item),
    }));
  };
  const beginTextEdit = (id: string) => {
    const activePage = latestState.current.pages.find((item) => item.id === latestState.current.activePageId);
    if (!activePage) return;
    const object = activePage.objects.find((item) => item.id === id);
    if (object?.kind !== "text") return;
    textEditOriginal.current = { pageId: activePage.id, objects: cloneObjects(activePage.objects) };
    setSelectedId(id);
    setEditingTextId(id);
  };
  const endTextEdit = (id: string) => {
    const activePage = latestState.current.pages.find((item) => item.id === latestState.current.activePageId);
    const found = activePage?.objects.find((item) => item.id === id);
    const previous = textEditOriginal.current;
    if (activePage && found?.kind === "text" && !found.text.trim()) {
      setState((current) => ({ ...current, pages: current.pages.map((item) => item.id === activePage.id ? { ...item, objects: item.objects.filter((object) => object.id !== id) } : item) }));
    } else if (activePage && previous?.pageId === activePage.id) {
      const before = previous.objects.find((item) => item.id === id);
      if (before?.kind === "text" && found?.kind === "text" && before.text !== found.text) {
        setHistory((current) => ({ ...current, [activePage.id]: [...(current[activePage.id] || []), previous.objects].slice(-50) }));
        setFuture((current) => ({ ...current, [activePage.id]: [] }));
      }
    }
    textEditOriginal.current = null;
    setEditingTextId((current) => current === id ? null : current);
  };
  const moveEmptyText = (id: string, at: Point) => {
    setState((current) => ({
      ...current,
      pages: current.pages.map((item) => item.id === current.activePageId
        ? { ...item, objects: item.objects.map((object) => object.id === id && object.kind === "text" ? { ...object, x: Math.max(24, Math.min(CANVAS.width - 220, at.x)), y: Math.max(52, Math.min(CANVAS.height - 24, at.y)) } : object) }
        : item),
    }));
    focusTextEditor();
  };
  const updateSelectedText = (changes: Partial<Pick<TextObject, "color" | "size">>) => {
    if (!selectedId) return;
    const selected = page.objects.find((item) => item.id === selectedId);
    if (selected?.kind !== "text") return;
    updatePage(page.objects.map((item) => item.id === selected.id && item.kind === "text" ? { ...item, ...changes } : item));
  };
  const activateTextTool = () => {
    const currentId = editingTextId;
    activateTool("text");
    if (currentId) {
      endTextEdit(currentId);
      window.requestAnimationFrame(() => addText(visibleCanvasPoint()));
      return;
    }
    addText(visibleCanvasPoint());
  };
  const updateComboFromPanel = (selection: PanelSelection) => {
    setLastPanelSelection(selection);
    if (selection.cardType === "initialCard") setCombo((current) => ({ ...current, initial: selection.value }));
    if (selection.cardType === "finalCard") setCombo((current) => ({ ...current, final: selection.value }));
    if (selection.cardType === "toneCard") setCombo((current) => ({ ...current, tone: Number(selection.value) }));
  };
  const schedulePanelSelection = (selection: PanelSelection) => {
    if (suppressPanelClick.current) return;
    if (panelClickTimer.current) window.clearTimeout(panelClickTimer.current);
    panelClickTimer.current = window.setTimeout(() => { updateComboFromPanel(selection); panelClickTimer.current = null; }, 190);
  };
  const panelText = (selection: PanelSelection) => selection.cardType === "toneCard" ? toneSymbols[Number(selection.value)] : selection.value;
  const insertPanelCard = (selection: PanelSelection, point?: Point) => {
    if (panelClickTimer.current) window.clearTimeout(panelClickTimer.current);
    panelClickTimer.current = null;
    addPinyin(panelText(selection), selection.cardType === "toneCard" ? Number(selection.value) : undefined, selection.cardType, point);
  };
  const startPaletteDrag = (event: ReactPointerEvent<HTMLButtonElement>, selection: PanelSelection) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    setPaletteDrag({ ...selection, pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, clientX: event.clientX, clientY: event.clientY, moved: false });
  };
  const movePaletteDrag = (event: ReactPointerEvent<HTMLButtonElement>) => {
    setPaletteDrag((current) => current?.pointerId === event.pointerId ? { ...current, clientX: event.clientX, clientY: event.clientY, moved: current.moved || Math.hypot(event.clientX - current.startX, event.clientY - current.startY) > 7 } : current);
  };
  const endPaletteDrag = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const current = paletteDrag;
    if (!current || current.pointerId !== event.pointerId) return;
    if (current.moved) {
      suppressPanelClick.current = true;
      window.setTimeout(() => { suppressPanelClick.current = false; }, 0);
      if (isOverCanvas(event.clientX, event.clientY)) insertPanelCard(current, pointFromClient(event.clientX, event.clientY));
    }
    setPaletteDrag(null);
  };
  const paletteHandlers = (selection: PanelSelection) => ({
    onPointerDown: (event: ReactPointerEvent<HTMLButtonElement>) => startPaletteDrag(event, selection),
    onPointerMove: movePaletteDrag,
    onPointerUp: endPaletteDrag,
    onPointerCancel: () => setPaletteDrag(null),
    onClick: () => schedulePanelSelection(selection),
    onDoubleClick: (event: ReactMouseEvent<HTMLButtonElement>) => {
      event.preventDefault();
      suppressPanelClick.current = true;
      window.setTimeout(() => { suppressPanelClick.current = false; }, 0);
      insertPanelCard(selection);
    },
  });
  const distanceToSegment = (point: Point, from: Point, to: Point) => {
    const dx = to.x - from.x, dy = to.y - from.y;
    if (!dx && !dy) return Math.hypot(point.x - from.x, point.y - from.y);
    const progress = Math.max(0, Math.min(1, ((point.x - from.x) * dx + (point.y - from.y) * dy) / (dx * dx + dy * dy)));
    return Math.hypot(point.x - (from.x + progress * dx), point.y - (from.y + progress * dy));
  };
  const eraserHits = (object: BoardObject, point: Point) => {
    if (object.kind === "stroke") return object.points.some((item, index) => distanceToSegment(point, item, object.points[index + 1] || item) <= eraserSize + object.width / 2);
    if (object.kind === "pinyin") {
      const metrics = pinyinCardMetrics(object.text, object.cardType || "syllableCard");
      const width = object.width || metrics.width, height = object.height || metrics.height;
      return point.x >= object.x - width / 2 - eraserSize && point.x <= object.x + width / 2 + eraserSize && point.y >= object.y - height * .7 - eraserSize && point.y <= object.y + height * .3 + eraserSize;
    }
    if (object.kind === "text") return point.x >= object.x - eraserSize && point.x <= object.x + Math.max(90, object.text.length * object.size * .62) + eraserSize && point.y >= object.y - object.size - eraserSize && point.y <= object.y + eraserSize;
    const left = Math.min(object.x, object.x2) - eraserSize, right = Math.max(object.x, object.x2) + eraserSize, top = Math.min(object.y, object.y2) - eraserSize, bottom = Math.max(object.y, object.y2) + eraserSize;
    return point.x >= left && point.x <= right && point.y >= top && point.y <= bottom;
  };
  const eraseAt = (point: Point) => setState((current) => {
    const activePage = current.pages.find((item) => item.id === current.activePageId);
    if (!activePage) return current;
    const objects = activePage.objects.filter((object) => !eraserHits(object, point));
    if (objects.length === activePage.objects.length) return current;
    eraseChanged.current = true;
    setSelectedId((selected) => objects.some((object) => object.id === selected) ? selected : null);
    return { ...current, pages: current.pages.map((item) => item.id === activePage.id ? { ...item, objects } : item) };
  });
  const startErasing = (event: ReactPointerEvent<SVGSVGElement | SVGGElement>, point: Point) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    if (!eraseOriginal.current) eraseOriginal.current = cloneObjects(page.objects);
    erasing.current = true;
    eraseChanged.current = false;
    setEraserCursor(point);
    eraseAt(point);
  };
  const onCanvasDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (tool === "pan") {
      event.currentTarget.setPointerCapture(event.pointerId);
      setCanvasPan({ startX: event.clientX, startY: event.clientY, viewport: state.canvasViewport });
      return;
    }
    const at = pointAt(event);
    if (tool === "eraser") { startErasing(event, at); return; }
    if (tool === "text") {
      const currentId = editingTextId;
      const editing = currentId ? latestState.current.pages.find((item) => item.id === latestState.current.activePageId)?.objects.find((item) => item.id === currentId) : null;
      if (editing?.kind === "text") {
        if (!editing.text.trim()) moveEmptyText(editing.id, at);
        else endTextEdit(editing.id);
        return;
      }
      addText(at);
      return;
    }
    if (tool === "pen" || tool === "highlighter") { event.currentTarget.setPointerCapture(event.pointerId); setDraftStroke({ id: uid("stroke"), kind: "stroke", points: [at], color: ink, width, highlighter: tool === "highlighter", x: 0, y: 0 }); return; }
    if (tool === "shape") { event.currentTarget.setPointerCapture(event.pointerId); setDraftShape({ id: uid("shape"), kind: "shape", shape, x: at.x, y: at.y, x2: at.x, y2: at.y, color: ink, width }); return; }
    if (tool === "select") setSelectedId(null);
  };
  const onCanvasMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (canvasPan) {
      setState((current) => ({ ...current, canvasViewport: { x: canvasPan.viewport.x + event.clientX - canvasPan.startX, y: canvasPan.viewport.y + event.clientY - canvasPan.startY } }));
      return;
    }
    const at = pointAt(event);
    if (tool === "eraser") { setEraserCursor(at); if (erasing.current) eraseAt(at); return; }
    if (draftStroke) { setDraftStroke({ ...draftStroke, points: [...draftStroke.points, at] }); return; }
    if (draftShape) { setDraftShape({ ...draftShape, x2: at.x, y2: at.y }); return; }
    const activeDrag = dragSession.current;
    if (activeDrag?.pointerId === event.pointerId) {
      const dx = at.x - activeDrag.startPointer.x;
      const dy = at.y - activeDrag.startPointer.y;
      activeDrag.moved ||= dx !== 0 || dy !== 0;
      setState((current) => ({
        ...current,
        pages: current.pages.map((item) => {
          if (item.id !== current.activePageId) return item;
          return {
            ...item,
            objects: item.objects.map((object) => {
              if (object.id !== activeDrag.objectId) return object;
              const source = activeDrag.startObject;
              if (source.kind === "shape" && object.kind === "shape") return { ...object, x: source.x + dx, y: source.y + dy, x2: source.x2 + dx, y2: source.y2 + dy };
              if (source.kind === "stroke" && object.kind === "stroke") return { ...object, points: source.points.map((point) => ({ x: point.x + dx, y: point.y + dy })) };
              if ("x" in source) return { ...object, x: source.x + dx, y: source.y + dy };
              return object;
            }),
          };
        }),
      }));
    }
  };
  const onCanvasUp = (event?: ReactPointerEvent<SVGSVGElement>) => {
    setCanvasPan(null);
    if (draftStroke) { updatePage([...page.objects, draftStroke]); setDraftStroke(null); }
    if (draftShape) { updatePage([...page.objects, draftShape]); setDraftShape(null); }
    const activeDrag = dragSession.current;
    if (activeDrag && (!event || activeDrag.pointerId === event.pointerId)) {
      if (activeDrag.moved) record(activeDrag.original);
      dragSession.current = null;
    }
    if (eraseOriginal.current && eraseChanged.current) record(eraseOriginal.current);
    eraseOriginal.current = null;
    erasing.current = false;
    eraseChanged.current = false;
  };
  const objectDown = (event: ReactPointerEvent<SVGGElement>, id: string) => {
    if (tool === "pan") return;
    event.stopPropagation();
    if (tool === "eraser") { startErasing(event, pointAt(event)); return; }
    if (tool !== "select") return;
    const object = page.objects.find((item) => item.id === id);
    if (!object) return;
    const at = pointAt(event);
    const startObject = cloneObjects([object])[0];
    if (!startObject) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragSession.current = { pointerId: event.pointerId, objectId: id, startPointer: at, startObject, original: cloneObjects(page.objects), moved: false };
    setSelectedId(id);
  };
  const textDoubleClick = (event: ReactMouseEvent<SVGGElement>, id: string) => {
    event.stopPropagation();
    const object = page.objects.find((item) => item.id === id);
    if (object?.kind !== "text") return;
    if (editingTextId && editingTextId !== id) endTextEdit(editingTextId);
    activateTool("select");
    beginTextEdit(id);
  };
  const changeBackground = (background: BoardPage["background"]) => setState((current) => ({ ...current, pages: current.pages.map((item) => item.id === page.id ? { ...item, background } : item) }));
  const makePage = () => { if (state.pages.length >= 20) return; const next = newPage(state.pages.length + 1); setState((current) => ({ ...current, pages: [...current.pages, next], activePageId: next.id })); setSelectedId(null); };
  const clearPage = () => { updatePage([]); setSelectedId(null); setConfirmAction(null); };

  const setTimerDuration = (seconds: number) => setState((current) => ({ ...current, timer: { duration: seconds, remaining: seconds, endAt: null, running: false, completed: false } }));
  const toggleTimer = () => setState((current) => { const timer = current.timer; if (timer.running) return { ...current, timer: { ...timer, remaining: Math.ceil(Math.max(0, (timer.endAt || Date.now()) - Date.now()) / 1000), endAt: null, running: false } }; const seconds = timer.remaining || timer.duration; return { ...current, timer: { ...timer, remaining: seconds, endAt: Date.now() + seconds * 1000, running: true, completed: false } }; });
  const toggleStopwatch = () => setState((current) => { const stopwatch = current.stopwatch; return stopwatch.running ? { ...current, stopwatch: { ...stopwatch, elapsed: stopwatch.elapsed + (Date.now() - (stopwatch.startedAt || Date.now())), startedAt: null, running: false } } : { ...current, stopwatch: { ...stopwatch, startedAt: Date.now(), running: true } }; });
  const rollDice = () => {
    if (rolling) return;
    const finalValues = Array.from({ length: state.diceCount }, () => Math.floor(Math.random() * 6) + 1);
    setRolling(true);
    setRollingValues(Array.from({ length: state.diceCount }, () => Math.floor(Math.random() * 6) + 1));
    diceRollInterval.current = window.setInterval(() => {
      setRollingValues(Array.from({ length: state.diceCount }, () => Math.floor(Math.random() * 6) + 1));
    }, 105);
    diceRollTimeout.current = window.setTimeout(() => {
      if (diceRollInterval.current) window.clearInterval(diceRollInterval.current);
      diceRollInterval.current = null;
      setRollingValues(null);
      setState((current) => ({ ...current, diceValues: finalValues }));
      setRolling(false);
      diceRollTimeout.current = null;
    }, 760);
  };
  const updateScores = (entries: ScoreEntry[], saveHistory = true) => setState((current) => ({ ...current, scoreboard: { ...current.scoreboard, entries, history: saveHistory ? [...current.scoreboard.history, { entries: current.scoreboard.entries.map((entry) => ({ ...entry })) }].slice(-60) : current.scoreboard.history } }));
  const score = (id: string, delta: number) => updateScores(state.scoreboard.entries.map((entry) => entry.id === id ? { ...entry, score: allowNegative ? entry.score + delta : Math.max(0, entry.score + delta) } : entry));
  const setScoreCount = (count: number) => {
    if (count < state.scoreboard.entries.length) { setConfirmAction({ remove: "__count__", count }); return; }
    if (count === state.scoreboard.entries.length) return;
    const extras = Array.from({ length: count - state.scoreboard.entries.length }, (_, index) => ({ id: uid("team"), name: (state.scoreboard.kind === "groups" ? t.group : t.student).replace("{n}", String(state.scoreboard.entries.length + index + 1)), color: colors[(state.scoreboard.entries.length + index) % colors.length], score: 0 }));
    updateScores([...state.scoreboard.entries, ...extras]);
  };
  const setScoreKind = (kind: ScoreboardState["kind"]) => setState((current) => ({ ...current, scoreboard: { ...current.scoreboard, kind, entries: current.scoreboard.entries.map((entry, index) => ({ ...entry, name: (kind === "groups" ? t.group : t.student).replace("{n}", String(index + 1)) })) } }));
  const doConfirm = () => {
    if (confirmAction === "clear") clearPage();
    if (confirmAction === "deletePage") {
      const currentIndex = state.pages.findIndex((item) => item.id === page.id);
      const nextPages = state.pages.filter((item) => item.id !== page.id);
      setState((current) => ({ ...current, pages: nextPages, activePageId: nextPages[Math.max(0, currentIndex - 1)].id }));
    }
    if (confirmAction === "resetScore") updateScores(state.scoreboard.entries.map((entry) => ({ ...entry, score: 0 })));
    if (confirmAction && typeof confirmAction === "object") { const keep = confirmAction.remove === "__count__" ? state.scoreboard.entries.slice(0, Math.max(1, confirmAction.count || 1)) : state.scoreboard.entries.filter((entry) => entry.id !== confirmAction.remove); updateScores(keep); }
    setConfirmAction(null);
  };
  const startPanelDrag = (event: ReactPointerEvent<HTMLElement>) => { if (state.mode !== "floating" || (event.target as HTMLElement).closest("button")) return; event.currentTarget.setPointerCapture(event.pointerId); setPanelDrag({ startX: event.clientX, startY: event.clientY, x: panelRef.current?.offsetLeft ?? state.rect.x, y: panelRef.current?.offsetTop ?? state.rect.y }); };
  const movePanel = (event: ReactPointerEvent<HTMLElement>) => { if (!panelDrag) return; const maxX = Math.max(12, window.innerWidth - state.rect.width - 12); const maxY = Math.max(12, window.innerHeight - 120); setState((current) => ({ ...current, rect: { ...current.rect, x: Math.max(12, Math.min(maxX, panelDrag.x + event.clientX - panelDrag.startX)), y: Math.max(12, Math.min(maxY, panelDrag.y + event.clientY - panelDrag.startY)) } })); };

  const path = (points: Point[]) => points.map((point, index) => `${index ? "L" : "M"}${point.x.toFixed(1)} ${point.y.toFixed(1)}`).join(" ");
  const boardObjects = useMemo(() => [...page.objects, ...(draftStroke ? [draftStroke] : []), ...(draftShape ? [draftShape] : [])], [page.objects, draftStroke, draftShape]);

  if (!hydrated || !mounted || !portalTarget) return null;
  const overlay = <div className={`classroom-tools-root mode-${state.mode}`} data-classroom-tools onPointerMove={movePanel} onPointerUp={() => setPanelDrag(null)}>
    {state.mode === "collapsed" && <button type="button" className="classroom-launcher" onClick={() => setState((current) => ({ ...current, mode: "floating" }))} aria-label={t.launcher} title={t.launcher}><span aria-hidden="true">🗒️</span><strong>{t.launcher}</strong></button>}
    {state.mode !== "collapsed" && <section ref={panelRef} className="classroom-panel" aria-label={t.title} lang={locale} style={state.mode === "floating" ? {
      "--board-left": `${state.rect.x}px`, "--board-top": `${state.rect.y}px`,
      "--board-stored-width": `${state.rect.width}px`, "--board-stored-height": `${state.rect.height}px`,
      width: state.rect.width, height: state.rect.height,
    } as CSSProperties : undefined}>
      <header className="classroom-panel-header" onPointerDown={startPanelDrag}>
        <div><span className="classroom-panel-icon" aria-hidden="true">ᴗ</span><strong>{t.title}</strong><small className={saveState}>{saveState === "saving" ? t.saving : saveState === "error" ? t.local : t.saved}</small></div>
        <div className="classroom-panel-actions">
          <button type="button" onClick={() => setState((current) => ({ ...current, mode: "collapsed" }))} aria-label={t.collapse} title={t.collapse}>−</button>
          <button type="button" onClick={() => setState((current) => ({ ...current, mode: state.mode === "expanded" ? "floating" : "expanded" }))} aria-label={state.mode === "expanded" ? t.restore : t.expand} title={state.mode === "expanded" ? t.restore : t.expand}>{state.mode === "expanded" ? "↙" : "⤢"}</button>
        </div>
      </header>
      <nav className="classroom-panel-tabs" aria-label={t.title}>{([
        ["board", "🗓️", t.board], ["tools", "⏰", t.tools], ["score", "🏆", t.score], ["live", "💬", liveCopy.live],
      ] as const).map(([tab, icon, label]) => <button type="button" key={tab} className={state.activeTab === tab ? "active" : ""} aria-pressed={state.activeTab === tab} onClick={() => setState((current) => ({ ...current, activeTab: tab }))}>
        <span aria-hidden="true">{icon}</span><strong>{label}</strong>
      </button>)}</nav>
      <div className="classroom-panel-content">
        {state.activeTab === "board" && <div className="classroom-board-view">
          <div className="classroom-board-workspace" data-palette-open={paletteOpen}>
            <div className="classroom-board-surface" data-background={page.background}>
              <div className="classroom-floating-controls">
                <div className="classroom-board-toolbar">
                  <div className="classroom-board-core-tools">
                    <ToolButton active={tool === "pan"} label={liveCopy.move} icon="🖐️" onClick={() => activateTool("pan")} />
                    <ToolButton active={tool === "select"} label={t.select} icon="➤" tone="purple classroom-cursor-glyph" onClick={() => activateTool("select")} />
                    <ToolButton active={tool === "pen"} label={t.pen} icon="🖊️" tone="classroom-pen-glyph" onClick={() => activateTool("pen")} />
                    <ToolButton active={tool === "highlighter"} label={t.highlighter} icon="🖍️" tone="classroom-marker-glyph" onClick={() => activateTool("highlighter")} />
                    <ToolButton active={tool === "eraser"} label={t.eraser} icon="▰" tone="pink classroom-eraser-glyph" onClick={() => activateTool("eraser")} />
                    <ToolButton active={tool === "text"} label={t.text} icon="Aa" tone="purple classroom-text-glyph" onClick={activateTextTool} />
                    <ToolButton active={tool === "shape"} label={t.shape} icon="🔶" onClick={() => activateTool("shape")} />
                  </div>
                  <div className="classroom-board-tools">
                    <ToolButton label={t.undo} icon="↶" tone="neutral" onClick={undo} />
                    <ToolButton label={t.redo} icon="↷" tone="neutral" onClick={redo} />
                    <ToolButton active={moreOpen} label={liveCopy.more} icon="•••" tone="neutral classroom-more-glyph" onClick={() => setMoreOpen((open) => !open)} />
                  </div>
                </div>
                {(moreOpen || tool === "shape" || tool === "eraser" || page.objects.find((item) => item.id === selectedId)?.kind === "text") &&
                  <div className="classroom-board-options">
            <span className="classroom-colors">{colors.map((color) => <button type="button" key={color} aria-label={color} className={ink === color ? "active" : ""} style={{ "--ink": color } as CSSProperties} onClick={() => chooseInk(color)}><span /></button>)}</span>
            <button type="button" className={`classroom-eraser-option ${tool === "eraser" ? "active" : ""}`} onClick={() => activateTool("eraser")} aria-label={t.eraser} title={t.eraser}>⌫</button>
            {tool === "eraser" && <div className="classroom-eraser-sizes" role="group" aria-label={toolUi[locale].eraserSize}><span>{toolUi[locale].eraserSize}</span>{eraserRadii.map((radius, index) => <button type="button" key={radius} className={eraserSize === radius ? "active" : ""} onClick={() => setEraserSize(radius)} aria-pressed={eraserSize === radius}>{[toolUi[locale].eraserSmall, toolUi[locale].eraserMedium, toolUi[locale].eraserLarge][index]}</button>)}</div>}
            {page.objects.find((item) => item.id === selectedId)?.kind === "text" && <label>{toolUi[locale].textSize}<select value={(page.objects.find((item) => item.id === selectedId) as TextObject).size} onChange={(event) => updateSelectedText({ size: Number(event.target.value) })} aria-label={toolUi[locale].textSize}><option value="28">28</option><option value="40">40</option><option value="56">56</option></select></label>}
            <label>{toolUi[locale].stroke}<select value={width} onChange={(event) => setWidth(Number(event.target.value))} aria-label={toolUi[locale].stroke}><option value="4">{toolUi[locale].thin}</option><option value="7">{toolUi[locale].medium}</option><option value="12">{toolUi[locale].thick}</option></select></label>
            {tool === "shape" && <select value={shape} onChange={(event) => setShape(event.target.value as ShapeObject["shape"])} aria-label={t.shape}><option value="line">／</option><option value="arrow">→</option><option value="rect">□</option><option value="ellipse">○</option></select>}
                    <button type="button" onClick={deleteSelected} disabled={!selectedId}>{t.delete}</button>
                    <button type="button" onClick={() => setConfirmAction("clear")}>{t.clear}</button>
                  </div>}
              </div>
            <div ref={canvasWrapRef} className={`classroom-board-canvas-wrap ${tool === "pan" ? "tool-pan" : ""} ${tool === "eraser" ? "tool-eraser" : ""} ${canvasPan ? "is-panning" : ""}`}>
              <div className="classroom-board-canvas-stage" style={{ transform: `translate(calc(-50% + ${state.canvasViewport.x}px), calc(-50% + ${state.canvasViewport.y}px)) scale(${canvasZoom / 100})` }}>
              <svg ref={svgRef} viewBox={`0 0 ${CANVAS.width} ${CANVAS.height}`} className={`classroom-board-canvas background-${page.background}`} onPointerDown={onCanvasDown} onPointerMove={onCanvasMove} onPointerUp={onCanvasUp} onPointerCancel={onCanvasUp} onLostPointerCapture={onCanvasUp}>
                <defs><pattern id="four-lines" width="100" height="100" patternUnits="userSpaceOnUse"><path d="M0 20H100M0 45H100M0 70H100M0 90H100" stroke="#9fbbe1" strokeWidth="2" opacity=".65" /></pattern><pattern id="five-lines" width="100" height="120" patternUnits="userSpaceOnUse"><path d="M0 18H100M0 36H100M0 54H100M0 72H100M0 90H100" stroke="#b5c7db" strokeWidth="2" opacity=".72" /></pattern><marker id="classroom-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill={ink} /></marker></defs>
                {page.background !== "blank" && <rect width={CANVAS.width} height={CANVAS.height} fill={`url(#${page.background === "four" ? "four-lines" : "five-lines"})`} />}
                {boardObjects.map((object) => {
                  const selected = object.id === selectedId;
                  if (object.kind === "stroke") return <g key={object.id} onPointerDown={(event) => object.id === draftStroke?.id ? undefined : objectDown(event, object.id)}><path d={path(object.points)} fill="none" stroke={object.color} strokeWidth={object.width} strokeLinecap="round" strokeLinejoin="round" opacity={object.highlighter ? .35 : 1} pointerEvents="stroke" />{selected && <path d={path(object.points)} fill="none" stroke="#4e8dea" strokeWidth={object.width + 10} strokeLinecap="round" strokeLinejoin="round" opacity=".18" pointerEvents="none" />}</g>;
                  if (object.kind === "text") return <g key={object.id} onPointerDown={(event) => objectDown(event, object.id)} onDoubleClick={(event) => textDoubleClick(event, object.id)}>{editingTextId !== object.id && <text x={object.x} y={object.y} fill={object.color} fontSize={object.size} fontFamily="var(--font-hand)" fontWeight="700">{object.text.split("\n").map((line, index) => <tspan key={index} x={object.x} dy={index ? object.size * 1.22 : 0}>{line || " "}</tspan>)}</text>}{selected && <rect x={object.x - 8} y={object.y - object.size} width={Math.max(90, object.text.length * object.size * .62)} height={object.size * 1.35} fill="none" stroke="#4e8dea" strokeWidth="2" strokeDasharray="8 5" pointerEvents="none" />}</g>;
                  if (object.kind === "pinyin") {
                    const cardType = object.cardType || "syllableCard";
                    const defaultMetrics = pinyinCardMetrics(object.text, cardType);
                    const metrics = { width: object.width || defaultMetrics.width, height: object.height || defaultMetrics.height };
                    const visual = pinyinCardVisual(cardType);
                    return <g key={object.id} data-board-object-id={object.id} data-board-object-kind="pinyin" onPointerDown={(event) => objectDown(event, object.id)}>
                      <rect x={object.x - metrics.width / 2} y={object.y - metrics.height * .7} rx="16" width={metrics.width} height={metrics.height} fill={visual.fill} stroke={selected ? "#4e8dea" : visual.stroke} strokeWidth={selected ? "4" : "2"} />
                      <text x={object.x} y={object.y} textAnchor="middle" fill={object.color || visual.color} fontSize={object.fontSize || (cardType === "toneCard" ? 60 : 54)} fontFamily={object.fontFamily || "var(--font-hand)"} fontWeight="700">{object.text.normalize("NFC")}</text>
                    </g>;
                  }
                  const left = Math.min(object.x, object.x2), top = Math.min(object.y, object.y2), objectWidth = Math.abs(object.x2 - object.x), objectHeight = Math.abs(object.y2 - object.y);
                  return <g key={object.id} onPointerDown={(event) => object.id === draftShape?.id ? undefined : objectDown(event, object.id)}>{object.shape === "line" || object.shape === "arrow" ? <line x1={object.x} y1={object.y} x2={object.x2} y2={object.y2} stroke={object.color} strokeWidth={object.width} strokeLinecap="round" markerEnd={object.shape === "arrow" ? "url(#classroom-arrow)" : undefined} /> : object.shape === "rect" ? <rect x={left} y={top} width={objectWidth} height={objectHeight} fill="none" stroke={object.color} strokeWidth={object.width} rx="8" /> : <ellipse cx={(object.x + object.x2) / 2} cy={(object.y + object.y2) / 2} rx={objectWidth / 2} ry={objectHeight / 2} fill="none" stroke={object.color} strokeWidth={object.width} />}{selected && <rect x={left - 8} y={top - 8} width={Math.max(18, objectWidth + 16)} height={Math.max(18, objectHeight + 16)} fill="none" stroke="#4e8dea" strokeWidth="2" strokeDasharray="8 5" pointerEvents="none" />}</g>;
                })}
                {tool === "eraser" && eraserCursor && <circle className="classroom-eraser-cursor" cx={eraserCursor.x} cy={eraserCursor.y} r={eraserSize} pointerEvents="none" />}
              </svg>
              {editingTextId && (() => {
                const object = page.objects.find((item) => item.id === editingTextId);
                return object?.kind === "text" ? <textarea
                  ref={textEditorRef}
                  value={object.text}
                  onChange={(event) => updateText(object.id, event.target.value)}
                  onCompositionStart={() => { textIsComposing.current = true; }}
                  onCompositionEnd={() => { textIsComposing.current = false; }}
                  onPointerDown={(event) => event.stopPropagation()}
                  onKeyDown={(event) => {
                    event.stopPropagation();
                    if (event.key === "Escape" && !textIsComposing.current) {
                      event.preventDefault();
                      endTextEdit(object.id);
                    }
                  }}
                  onBlur={() => {
                    window.setTimeout(() => {
                      if (!textIsComposing.current && document.activeElement !== textEditorRef.current) endTextEdit(object.id);
                    }, 0);
                  }}
                  className="classroom-text-editor"
                  aria-label={t.text}
                  style={{ left: `${object.x / CANVAS.width * 100}%`, top: `${(object.y - object.size) / CANVAS.height * 100}%`, color: object.color, fontSize: `${object.size / CANVAS.height * 100}%` }}
                /> : null;
              })()}
              </div>
            </div>
          <footer className="classroom-page-strip">
              <div className="classroom-view-options">
            <label>{toolUi[locale].zoom}<select value={canvasZoom} onChange={(event) => setCanvasZoom(Number(event.target.value))}>{[75, 100, 125, 150].map((zoom) => <option key={zoom} value={zoom}>{zoom}%</option>)}</select></label>
            <button type="button" className="classroom-reset-canvas" onClick={() => setState((current) => ({ ...current, canvasViewport: { x: 0, y: 0 } }))} aria-label={toolUi[locale].resetCanvas} title={toolUi[locale].resetCanvas}>⌖</button>
            <label>{t.background}<select value={page.background} onChange={(event) => changeBackground(event.target.value as BoardPage["background"])}><option value="blank">{t.blank}</option><option value="four">{t.four}</option><option value="five">{t.five}</option></select></label>
              </div>
              <div className="classroom-page-actions"><button type="button" onClick={() => setState((current) => ({ ...current, activePageId: current.pages[Math.max(0, current.pages.findIndex((item) => item.id === page.id) - 1)].id }))} disabled={state.pages[0].id === page.id} aria-label={t.previous}>‹</button><strong>{t.page.replace("{n}", String(state.pages.findIndex((item) => item.id === page.id) + 1))} / {state.pages.length}</strong><button type="button" onClick={() => setState((current) => ({ ...current, activePageId: current.pages[Math.min(current.pages.length - 1, current.pages.findIndex((item) => item.id === page.id) + 1)].id }))} disabled={state.pages.at(-1)?.id === page.id} aria-label={t.next}>›</button><button type="button" onClick={makePage}>＋ {t.newPage}</button><button type="button" onClick={() => setConfirmAction("deletePage")} disabled={state.pages.length === 1}>{t.delete}</button></div>
            </footer>
            </div>
            <aside className="classroom-pinyin-palette">
              <button type="button" className="classroom-palette-toggle" aria-expanded={paletteOpen} onClick={() => setPaletteOpen((open) => !open)} title={liveCopy.pinyinTools}>
                <span aria-hidden="true">📘</span><strong>{liveCopy.pinyinTools}</strong><span aria-hidden="true">{paletteOpen ? "⌄" : "‹"}</span>
              </button>
              {paletteOpen && <div className="classroom-palette-body">
                <div className="classroom-palette-tabs" aria-label={liveCopy.pinyinTools}>{(["initials", "finals", "tone"] as const).map((part) =>
                  <button type="button" key={part} className={paletteTab === part ? "active" : ""} aria-pressed={paletteTab === part} onClick={() => setPaletteTab(part)}>{t[part]}</button>
                )}</div>
              <div className="classroom-palette-keys">
              {paletteTab === "initials" && initialRows.map((items) => <div className="pinyin-chip-grid" data-five={items.length === 5} key={items[0] || "zero"}>
                {items.map((item) => {
                  const selection = { cardType: "initialCard" as const, value: item };
                  return <button type="button" aria-label={item || t.zero} className={combo.initial === item ? "active initial" : "initial"} key={item || "zero"} {...paletteHandlers(selection)}>{item || "∅"}</button>;
                })}
              </div>)}
              {paletteTab === "finals" && Object.values(finalGroups).map((items, index) => <div className="pinyin-chip-grid" key={index}>{items.map((item) => {
                const selection = { cardType: "finalCard" as const, value: item };
                return <button type="button" className={combo.final === item ? "active final" : "final"} key={item} {...paletteHandlers(selection)}>{item}</button>;
              })}</div>)}
              {paletteTab === "tone" && <div className="pinyin-tone-buttons">{[1, 2, 3, 4, 0].map((tone) => {
                const selection = { cardType: "toneCard" as const, value: String(tone) };
                return <button type="button" className={combo.tone === tone ? "active" : ""} key={tone} {...paletteHandlers(selection)}>{tone || "·"}</button>;
              })}</div>}
              </div>
              <div className="pinyin-combo-preview">
                <button type="button" className="pinyin-combo-main" disabled={!comboKnown} onDoubleClick={(event) => { event.preventDefault(); if (comboKnown) addPinyin(composed, combo.tone, "syllableCard"); }}><b>{composed || "-"}</b></button>
                {!comboKnown && <em>{toolUi[locale].invalidCombo}</em>}
                <button type="button" onClick={() => addPinyin(composed, combo.tone, "syllableCard")} disabled={!comboKnown}>＋ {t.add}</button>
                <button type="button" className="pinyin-single-insert" disabled={!lastPanelSelection} onClick={() => lastPanelSelection && insertPanelCard(lastPanelSelection)}>{toolUi[locale].singleInsert}</button>
              </div>
              <p className="pinyin-panel-hint">{toolUi[locale].panelHint}</p>
              </div>}
            </aside>
          </div>

        </div>}
        {state.activeTab === "tools" && <div className="classroom-tools-view">
          {toolView === "home" && <div className="classroom-tools-grid">
            <button type="button" className="classroom-tool-card" onClick={() => setToolView("timer")}><span aria-hidden="true">⏳</span><strong>{t.timer}</strong></button>
            <button type="button" className="classroom-tool-card" onClick={() => setToolView("stopwatch")}><span aria-hidden="true">⏱</span><strong>{t.stopwatch}</strong></button>
            <button type="button" className="classroom-tool-card" onClick={() => setToolView("dice")}><span aria-hidden="true">🎲</span><strong>{t.dice}</strong></button>
          </div>}
          {toolView !== "home" && <section className={`classroom-widget classroom-widget-${toolView}`}>
            <header><button type="button" className="classroom-tool-back" onClick={() => setToolView("home")} aria-label={toolUi[locale].back} title={toolUi[locale].back}>←</button><span aria-hidden="true">{toolView === "timer" ? "⏳" : toolView === "stopwatch" ? "⏱️" : "🎲"}</span><strong>{toolView === "timer" ? t.timer : toolView === "stopwatch" ? t.stopwatch : t.dice}</strong></header>
            {toolView === "timer" && <><output>{formatTime(timerRemaining)}</output><div className="classroom-preset-row">{[30, 60, 120, 180, 300].map((seconds) => <button type="button" key={seconds} onClick={() => setTimerDuration(seconds)}>{seconds < 60 ? `${seconds}s` : `${seconds / 60}m`}</button>)}</div><div className="classroom-custom-timer"><input type="number" min="0" max="60" value={Math.floor(state.timer.duration / 60)} onChange={(event) => setTimerDuration(Math.max(1, Number(event.target.value || 0) * 60 + state.timer.duration % 60))} aria-label={t.minutes} /><span>{t.minutes}</span><input type="number" min="0" max="59" value={state.timer.duration % 60} onChange={(event) => setTimerDuration(Math.max(1, Math.floor(state.timer.duration / 60) * 60 + Number(event.target.value || 0)))} aria-label={t.seconds} /><span>{t.seconds}</span></div><div className="classroom-widget-actions"><button type="button" onClick={toggleTimer}>{state.timer.running ? t.pause : state.timer.remaining !== state.timer.duration ? t.resume : t.start}</button><button type="button" onClick={() => setTimerDuration(state.timer.duration)}>{t.reset}</button></div></>}
            {toolView === "stopwatch" && <><output>{formatTime(stopwatchElapsed)}</output><div className="classroom-widget-actions"><button type="button" onClick={toggleStopwatch}>{state.stopwatch.running ? t.pause : state.stopwatch.elapsed ? t.resume : t.start}</button><button type="button" onClick={() => setState((current) => ({ ...current, stopwatch: { elapsed: 0, startedAt: null, running: false } }))}>{t.reset}</button></div></>}
            {toolView === "dice" && <>
              <div className={`classroom-dice-row ${rolling ? "rolling" : ""}`}>{visibleDiceValues.slice(0, state.diceCount).map((value, index) => <span className="dice-face" key={index}><DicePips value={value} /></span>)}</div>
              <div className="classroom-dice-count-picker" role="group" aria-label={toolUi[locale].diceCount}>
                <strong>{toolUi[locale].diceCount}</strong>
                <div>{[1, 2, 3, 4, 5, 6].map((count) => <button type="button" className={state.diceCount === count ? "active" : ""} key={count} onClick={() => setState((current) => ({ ...current, diceCount: count }))} aria-pressed={state.diceCount === count}>{count}</button>)}</div>
              </div>
              <strong className="dice-total">{t.total}: {visibleDiceValues.slice(0, state.diceCount).reduce((sum, value) => sum + value, 0)}</strong>
              <button type="button" onClick={rollDice} disabled={rolling}>{t.roll}</button>
            </>}
          </section>}
        </div>}
        <div className="classroom-live-pane" hidden={state.activeTab !== "live"}>
          <ClassroomRoom connection={connection} locale={locale} role="teacher" bank={raceBank} settings={raceSettings} />
        </div>
        {state.activeTab === "score" && <div className="classroom-scoreboard"><div className="scoreboard-toolbar"><div><button type="button" className={state.scoreboard.kind === "groups" ? "active" : ""} onClick={() => setScoreKind("groups")}>{t.groups}</button><button type="button" className={state.scoreboard.kind === "students" ? "active" : ""} onClick={() => setScoreKind("students")}>{t.students}</button></div><label>{t.step}<select value={state.scoreboard.step} onChange={(event) => setState((current) => ({ ...current, scoreboard: { ...current.scoreboard, step: Number(event.target.value) } }))}>{[1, 2, 5].map((step) => <option key={step} value={step}>{step}</option>)}</select><input type="number" min="1" max="999" value={state.scoreboard.step} onChange={(event) => setState((current) => ({ ...current, scoreboard: { ...current.scoreboard, step: Math.max(1, Math.floor(Number(event.target.value || 1))) } }))} aria-label={t.custom} /></label><label className="score-negative"><input type="checkbox" checked={allowNegative} onChange={(event) => setAllowNegative(event.target.checked)} />{t.allowNegative}</label><button type="button" onClick={() => setState((current) => { const snapshot = current.scoreboard.history.at(-1); return snapshot ? { ...current, scoreboard: { ...current.scoreboard, entries: snapshot.entries, history: current.scoreboard.history.slice(0, -1) } } : current; })} disabled={!state.scoreboard.history.length}>{t.undoScore}</button><button type="button" onClick={() => setConfirmAction("resetScore")}>{t.resetRound}</button></div><div className="score-counts">{[1, 2, 3, 4, 5, 6, 7, 8].map((count) => <button type="button" className={state.scoreboard.entries.length === count ? "active" : ""} key={count} onClick={() => setScoreCount(count)}>{count}</button>)}</div><div className="score-entry-grid">{state.scoreboard.entries.map((entry) => <article key={entry.id} className="score-entry" style={{ "--team-color": entry.color } as CSSProperties}><input className="score-name" value={entry.name} onChange={(event) => updateScores(state.scoreboard.entries.map((item) => item.id === entry.id ? { ...item, name: event.target.value } : item), false)} aria-label={entry.name} /><button type="button" className="score-remove" onClick={() => setConfirmAction({ remove: entry.id })} aria-label={t.removeGroup}>×</button><div className="score-main"><button type="button" onClick={() => score(entry.id, -state.scoreboard.step)} disabled={!allowNegative && entry.score === 0}>−{state.scoreboard.step}</button><input type="number" value={entry.score} onChange={(event) => updateScores(state.scoreboard.entries.map((item) => item.id === entry.id ? { ...item, score: allowNegative ? Number(event.target.value || 0) : Math.max(0, Number(event.target.value || 0)) } : item))} aria-label={`${entry.name} ${t.points}`} /><button type="button" onClick={() => score(entry.id, state.scoreboard.step)}>+{state.scoreboard.step}</button></div><div className="score-quick"><button type="button" onClick={() => score(entry.id, -1)} disabled={!allowNegative && entry.score === 0}>−1</button><button type="button" onClick={() => score(entry.id, 1)}>+1</button><button type="button" onClick={() => score(entry.id, 2)}>+2</button><button type="button" onClick={() => score(entry.id, 5)}>+5</button></div></article>)}</div><section className="score-results"><strong>{t.ranking}</strong>{[...state.scoreboard.entries].sort((a, b) => b.score - a.score).map((entry, index) => <span key={entry.id}><b>{index + 1}</b>{entry.name}<em>{entry.score} {t.points}</em></span>)}</section></div>}
      </div>
      {confirmAction && <div className="classroom-confirm" role="dialog" aria-modal="true"><div><strong>{confirmAction === "clear" ? t.clear : confirmAction === "deletePage" ? `${t.delete} ${t.page.replace("{n}", String(state.pages.findIndex((item) => item.id === page.id) + 1))}?` : confirmAction === "resetScore" ? t.resetConfirm : t.removeConfirm}</strong><footer><button type="button" onClick={() => setConfirmAction(null)}>{t.cancel}</button><button type="button" onClick={doConfirm}>{t.confirm}</button></footer></div></div>}
    </section>}
    <ClassroomCelebration locale={locale} event={champion} />
  </div>;
  return createPortal(overlay, portalTarget);
}

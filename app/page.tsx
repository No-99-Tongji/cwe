"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal, flushSync } from "react-dom";
import { pinyin } from "pinyin-pro";
import { pinyinAudioManifest } from "./pinyin-audio-manifest";
import { manualAudioEntryForText } from "./manual-audio-manifest";
import { initialExampleWordAudioByInitial } from "./initial-example-word-audio";
import { pinyinRhythmReference } from "./pinyin-rhythm-reference-cues";
import { addToneMark } from "./lib/pinyin-tone";
import { syllableInitials, syllableRows, type SyllableGroupKey, type SyllableRow } from "./lib/pinyin-syllables";
import { formatPinyinSpellingExample, isPinyinSpellingRuleId, pinyinSpellingRules, type PinyinSpellingRuleId } from "./lib/pinyin-spelling-rules";
import { getPinyinAudioOverride, getPinyinAudioUrl, refreshPinyinAudioOverrides, subscribeToPinyinAudioOverrides } from "./lib/pinyin-audio-resolver";
import { UnoRoomService, type UnoRoomSnapshot } from "./lib/uno-room-service";
import { PinyinPowerCupV3 } from "./games/power-cup/PinyinPowerCupV3";
import { MandarinPronunciationChallenge } from "./MandarinPronunciationChallenge";
import { ClassroomToolsOverlay } from "./ClassroomToolsOverlay";
import { classroomCopy } from "./classroom/copy";
import type { RaceSettings } from "./classroom/ClassroomRoom";
import type { RaceBankItem } from "./classroom/protocol";
import { CartoonArrowButton } from "./components/CartoonArrowButton";
import { TeacherSessionControl, TeacherSessionOnly, TeacherSessionProvider } from "./TeacherSession";
import { TeacherFeedback } from "./TeacherFeedback";
import { awardCompletedChapter, chapterProgress, totalChapterCoins, updateChapterWallet, type ChapterWallet } from "./lib/chapter-rewards";

// Course content is authored in these three languages.  The interface can be
// shown in more locales without changing the Chinese target content or pinyin.
type Language = "zh" | "ko" | "en";
type UiLocale = Language | "ja" | "es" | "fr";
const uiLocaleToContentLanguage = (locale: UiLocale): Language => locale === "zh" || locale === "ko" ? locale : "en";
const supportedUiLocales: UiLocale[] = ["zh", "en", "ko", "ja", "es", "fr"];
const isUiLocale = (value: string | null): value is UiLocale => Boolean(value && supportedUiLocales.includes(value as UiLocale));

const pinyinStructureFinal = "ao";
const pinyinStructureFinalDisplay = addToneMark(pinyinStructureFinal, 3);
const [pinyinStructureToneLetter, ...pinyinStructureRemainingLetters] = Array.from(pinyinStructureFinalDisplay);

const learnerTranslationOverrides: Record<"ja" | "es" | "fr", Record<string, string>> = {
  ja: {
    "apple": "りんご", "swimming": "水泳", "dad": "お父さん", "mom": "お母さん", "Chinese person": "中国人", "to like": "好き", "coffee": "コーヒー", "teacher": "先生", "student": "学生", "friend": "友だち", "hello": "こんにちは", "thank you": "ありがとう", "goodbye": "さようなら", "fruit": "果物", "watermelon": "すいか", "banana": "バナナ", "panda": "パンダ", "travel": "旅行", "music": "音楽", "I love you.": "あなたが好きです。", "I like apples.": "私はりんごが好きです。", "I am Chinese.": "私は中国人です。", "I like drinking coffee.": "私はコーヒーを飲むのが好きです。", "The teacher says hello.": "先生はこんにちはと言います。", "I like listening to music.": "私は音楽を聴くのが好きです。", "run": "走る", "rice": "ご飯", "younger brother": "弟", "she / he": "彼女 / 彼", "tired": "疲れた", "older brother": "兄", "thirsty": "のどが渇いた", "good": "良い", "chicken": "鶏", "seven": "七", "China": "中国", "eat": "食べる", "ten": "十", "hot": "暑い", "character": "文字", "dish / vegetable": "料理 / 野菜", "four": "四", "one": "一", "five": "五",
  },
  es: {
    "apple": "manzana", "swimming": "natación", "dad": "papá", "mom": "mamá", "Chinese person": "persona china", "to like": "gustar", "coffee": "café", "teacher": "profesor/a", "student": "estudiante", "friend": "amigo/a", "hello": "hola", "thank you": "gracias", "goodbye": "adiós", "fruit": "fruta", "watermelon": "sandía", "banana": "plátano", "panda": "panda", "travel": "viaje", "music": "música", "I love you.": "Te quiero.", "I like apples.": "Me gustan las manzanas.", "I am Chinese.": "Soy chino/a.", "I like drinking coffee.": "Me gusta beber café.", "The teacher says hello.": "La profesora dice hola.", "I like listening to music.": "Me gusta escuchar música.", "run": "correr", "rice": "arroz", "younger brother": "hermano menor", "she / he": "ella / él", "tired": "cansado/a", "older brother": "hermano mayor", "thirsty": "tener sed", "good": "bueno", "chicken": "pollo", "seven": "siete", "China": "China", "eat": "comer", "ten": "diez", "hot": "caluroso", "character": "carácter", "dish / vegetable": "plato / verdura", "four": "cuatro", "one": "uno", "five": "cinco",
  },
  fr: {
    "apple": "pomme", "swimming": "natation", "dad": "papa", "mom": "maman", "Chinese person": "personne chinoise", "to like": "aimer", "coffee": "café", "teacher": "professeur", "student": "élève", "friend": "ami(e)", "hello": "bonjour", "thank you": "merci", "goodbye": "au revoir", "fruit": "fruit", "watermelon": "pastèque", "banana": "banane", "panda": "panda", "travel": "voyage", "music": "musique", "I love you.": "Je t'aime.", "I like apples.": "J'aime les pommes.", "I am Chinese.": "Je suis chinois/chinoise.", "I like drinking coffee.": "J'aime boire du café.", "The teacher says hello.": "Le professeur dit bonjour.", "I like listening to music.": "J'aime écouter de la musique.", "run": "courir", "rice": "riz", "younger brother": "petit frère", "she / he": "elle / il", "tired": "fatigué(e)", "older brother": "grand frère", "thirsty": "avoir soif", "good": "bon", "chicken": "poulet", "seven": "sept", "China": "Chine", "eat": "manger", "ten": "dix", "hot": "chaud", "character": "caractère", "dish / vegetable": "plat / légume", "four": "quatre", "one": "un", "five": "cinq",
  },
};

const missingLearnerTranslations = new Set<string>();
function learnerText(value: Record<Language, string>, locale: UiLocale, key: string) {
  if (locale === "zh" || locale === "en" || locale === "ko") return value[locale];
  const translated = learnerTranslationOverrides[locale][value.en];
  if (translated) return translated;
  const missingKey = `${locale}.${key}`;
  if (process.env.NODE_ENV !== "production" && !missingLearnerTranslations.has(missingKey)) {
    missingLearnerTranslations.add(missingKey);
    console.warn(`Missing translation key: ${missingKey}`);
  }
  return value.en;
}

// UI locale is intentionally independent from the authored course locale.
// Legacy lesson tables still keep zh/ko/en entries; this reader lets new UI
// locales use the same shape while every unreviewed string is reported during
// development instead of being silently lost in a component-level fallback.
const uiTextOverrides: Record<"ja" | "es" | "fr", Record<string, string>> = {
  ja: {
    "Previous": "前へ", "Next": "次へ", "Progress": "進捗", "Present": "授業表示", "Exit presentation": "表示を終了", "Zoom in": "拡大", "Zoom out": "縮小", "Presentation controls": "授業表示コントロール", "Back to parent": "上の階層へ戻る", "Home": "ホーム", "Section": "項目", "Presentation navigation": "授業表示ナビゲーション", "Page": "ページ", "Leaving this game may discard unsaved progress. Continue?": "このゲームを離れると、保存されていない進行状況が失われることがあります。続けますか？",
    "Vocabulary": "語彙", "Pattern": "文型", "Say it": "話してみよう", "Speak Out": "話してみよう", "Everyday topics": "日常のテーマ", "View all": "すべて見る", "Single card": "カード表示", "Back to topics": "テーマへ戻る", "Completed": "完了", "Mark complete": "完了にする", "My recording": "自分の録音", "Stop recording": "録音を停止", "Hear word": "単語を聞く", "Hear sentence": "文を聞く", "Say word": "単語を言う", "Say sentence": "文を言う", "Pronunciation score": "発音スコア", "Clarity": "明瞭さ", "Tones": "声調", "Fluency": "流暢さ",
    "Listen": "聞く", "Choose an answer": "答えを選ぶ", "Next": "次へ", "Focus sounds": "注目する音", "Meaning": "意味", "Practice phrase": "練習文", "Type pinyin": "ピンインを入力", "Hint": "ヒント", "Game in progress": "ゲーム準備中", "Choose a game to begin.": "ゲームを選んで始めましょう。", "Read each highlighted pinyin tile on the beat.": "ハイライトされたピンインを拍に合わせて読みます。", "Read the pinyin and take turns avoiding hidden poison.": "ピンインを読み、交代で隠された毒薬を避けます。", "Pinyin Road Trip": "ピンイン・ロードレース", "Follow the car, read the pinyin where it stops, and race to the finish.": "車を追い、止まったマスのピンインを読んでゴールを目指します。",
    "Kids": "子ども", "Adults": "大人", "Level Challenge": "レベルチャレンジ", "All 12": "12語すべて", "Easy": "初級", "Medium": "中級", "Hard": "上級", "Listen, then choose the pinyin": "聞いてからピンインを選びます", "Play audio": "音声を再生", "Pause audio": "音声を一時停止", "Listen again": "もう一度聞く", "Playing": "再生中", "Shuffle again": "もう一度シャッフル", "Question": "問題", "Correct": "正解", "You found it! Now read it aloud": "見つけました。声に出して読みましょう", "Listen again and take another look": "もう一度聞いて選び直しましょう", "Hear the Mandarin name and repeat": "標準発音を聞いて繰り返しましょう", "Answer": "答え",
  },
  es: {
    "Previous": "Anterior", "Next": "Siguiente", "Progress": "Progreso", "Present": "Presentar", "Exit presentation": "Salir de la presentación", "Zoom in": "Acercar", "Zoom out": "Alejar", "Presentation controls": "Controles de presentación", "Back to parent": "Volver al nivel anterior", "Home": "Inicio", "Section": "Sección", "Presentation navigation": "Navegación de la presentación", "Page": "Página", "Leaving this game may discard unsaved progress. Continue?": "Salir de este juego puede descartar el progreso no guardado. ¿Continuar?",
    "Vocabulary": "Vocabulario", "Pattern": "Estructura", "Say it": "Dilo", "Speak Out": "Habla", "Everyday topics": "Temas cotidianos", "View all": "Ver todo", "Single card": "Tarjeta individual", "Back to topics": "Volver a los temas", "Completed": "Completado", "Mark complete": "Marcar como completado", "My recording": "Mi grabación", "Stop recording": "Detener grabación", "Hear word": "Escuchar palabra", "Hear sentence": "Escuchar frase", "Say word": "Decir palabra", "Say sentence": "Decir frase", "Pronunciation score": "Puntuación de pronunciación", "Clarity": "Claridad", "Tones": "Tonos", "Fluency": "Fluidez",
    "Listen": "Escuchar", "Choose an answer": "Elegir una respuesta", "Focus sounds": "Sonidos clave", "Meaning": "Significado", "Practice phrase": "Frase de práctica", "Type pinyin": "Escribir pinyin", "Hint": "Pista", "Game in progress": "Juego en preparación", "Choose a game to begin.": "Elige un juego para empezar.", "Read each highlighted pinyin tile on the beat.": "Lee cada ficha de pinyin resaltada al ritmo.", "Read the pinyin and take turns avoiding hidden poison.": "Lee el pinyin y evita por turnos el veneno oculto.", "Pinyin Road Trip": "Carrera de pinyin", "Follow the car, read the pinyin where it stops, and race to the finish.": "Sigue el coche, lee el pinyin donde se detenga y llega a la meta.",
    "Kids": "Niños", "Adults": "Adultos", "Level Challenge": "Reto por niveles", "All 12": "Los 12", "Easy": "Fácil", "Medium": "Medio", "Hard": "Difícil", "Listen, then choose the pinyin": "Escucha y elige el pinyin", "Play audio": "Reproducir audio", "Pause audio": "Pausar audio", "Listen again": "Escuchar de nuevo", "Playing": "Reproduciendo", "Shuffle again": "Mezclar de nuevo", "Question": "Pregunta", "Correct": "Correcto", "You found it! Now read it aloud": "¡Lo encontraste! Léelo en voz alta", "Listen again and take another look": "Escucha otra vez y vuelve a intentarlo", "Hear the Mandarin name and repeat": "Escucha el nombre en mandarín y repite", "Answer": "Respuesta",
  },
  fr: {
    "Previous": "Précédent", "Next": "Suivant", "Progress": "Progression", "Present": "Présenter", "Exit presentation": "Quitter la présentation", "Zoom in": "Agrandir", "Zoom out": "Réduire", "Presentation controls": "Commandes de présentation", "Back to parent": "Retour au niveau parent", "Home": "Accueil", "Section": "Rubrique", "Presentation navigation": "Navigation de la présentation", "Page": "Page", "Leaving this game may discard unsaved progress. Continue?": "Quitter ce jeu peut supprimer la progression non enregistrée. Continuer ?",
    "Vocabulary": "Vocabulaire", "Pattern": "Structure", "Say it": "Dites-le", "Speak Out": "Parler", "Everyday topics": "Thèmes du quotidien", "View all": "Tout voir", "Single card": "Carte unique", "Back to topics": "Retour aux thèmes", "Completed": "Terminé", "Mark complete": "Marquer comme terminé", "My recording": "Mon enregistrement", "Stop recording": "Arrêter l'enregistrement", "Hear word": "Écouter le mot", "Hear sentence": "Écouter la phrase", "Say word": "Dire le mot", "Say sentence": "Dire la phrase", "Pronunciation score": "Score de prononciation", "Clarity": "Clarté", "Tones": "Tons", "Fluency": "Fluidité",
    "Listen": "Écouter", "Choose an answer": "Choisir une réponse", "Focus sounds": "Sons clés", "Meaning": "Sens", "Practice phrase": "Phrase d'exercice", "Type pinyin": "Saisir le pinyin", "Hint": "Indice", "Game in progress": "Jeu en préparation", "Choose a game to begin.": "Choisissez un jeu pour commencer.", "Read each highlighted pinyin tile on the beat.": "Lisez chaque carte de pinyin mise en évidence en rythme.", "Read the pinyin and take turns avoiding hidden poison.": "Lisez le pinyin et évitez le poison caché à tour de rôle.", "Pinyin Road Trip": "Course de pinyin", "Follow the car, read the pinyin where it stops, and race to the finish.": "Suivez la voiture, lisez le pinyin où elle s'arrête et atteignez l'arrivée.",
    "Kids": "Enfants", "Adults": "Adultes", "Level Challenge": "Défi par niveaux", "All 12": "Les 12", "Easy": "Facile", "Medium": "Moyen", "Hard": "Difficile", "Listen, then choose the pinyin": "Écoutez puis choisissez le pinyin", "Play audio": "Lire l'audio", "Pause audio": "Mettre l'audio en pause", "Listen again": "Réécouter", "Playing": "Lecture en cours", "Shuffle again": "Mélanger à nouveau", "Question": "Question", "Correct": "Correct", "You found it! Now read it aloud": "Vous l'avez trouvé. Lisez-le à voix haute", "Listen again and take another look": "Réécoutez et recommencez", "Hear the Mandarin name and repeat": "Écoutez le nom en mandarin et répétez", "Answer": "Réponse",
  },
};

// Game setup tables still use the original English-keyed data shape. Keep their
// translations here so `uiTable` can localize every field without changing the
// synchronized content, timing, or board data models.
const gameUiOverrides: Record<"ja" | "es" | "fr", Record<string, string>> = {
  ja: {
    "Pinyin Beat Challenge": "ピンイン・リズムチャレンジ", "Classroom": "授業モード", "Solo": "ひとりモード", "Initials": "声母", "Simple finals": "単韻母", "Compound finals": "複韻母", "Front nasal": "前鼻韻母", "Back nasal": "後鼻韻母", "Tripartite finals": "三拼音節韻母", "Whole syllables": "整体認読音節", "Tones": "声調", "Mixed": "総合", "Mixed content": "総合コンテンツ", "Initials / finals": "声母・韻母", "Syllables": "音節", "Toned syllables": "声調付き音節", "Initial group": "声母グループ", "Mixed challenge": "総合チャレンジ", "Round preview": "このラウンドのプレビュー", "Reshuffle": "シャッフル", "Start": "開始", "Pause": "一時停止", "Resume": "再開", "Replay": "もう一度", "Speed": "速度", "Round recording saved": "ラウンド録音を保存しました", "Playback": "再生", "Record": "録音", "Stop recording": "録音を停止", "Complete": "完了", "Next round": "次のラウンド", "Round": "ラウンド", "Stop": "停止", "Back to games": "ゲーム一覧へ", "Back to setup": "設定に戻る",
    "Pinyin Poison": "魔女のピンイン毒薬", "Read each pinyin item and take turns. Avoid the poison your opponent hid.": "各ピンインを読んで交代で選び、相手が隠した毒薬を避けましょう。", "Versus": "対戦モード", "Random": "ランダムモード", "Set up board": "ボードを準備", "Board content": "ボードの内容", "Board size": "ボードの大きさ", "Players": "プレイヤー数", "Player": "プレイヤー", "Poison count": "毒薬の数", "Reveal on click": "クリックで公開", "Teacher": "先生", "Secretly choose your poison": "毒薬をこっそり選ぶ", "Confirm poison": "毒薬を決定", "Your turn": "あなたの番", "Waiting": "待機中", "You selected:": "選んだもの：", "Eat it": "食べる", "Safe!": "安全！", "Next turn": "次の番", "Poisoned!": "毒に当たりました！", "See result": "結果を見る", "Play again": "もう一度遊ぶ", "End this game?": "このゲームを終了しますか？", "Continue": "続ける", "End and return": "終了して戻る", "Draw!": "引き分け！", "wins": "の勝ち", "Set up again": "もう一度設定", "Sound on": "音声オン", "Sound off": "音声オフ", "Finals": "韻母", "Initial + final": "声母・韻母", "Pinyin syllables": "ピンイン音節", "Tone challenge": "声調チャレンジ", "Small 4 × 4": "小 4 × 4", "Standard 6 × 5": "標準 6 × 5", "Large 8 × 6": "大 8 × 6",
  },
  es: {
    "Pinyin Beat Challenge": "Desafío de ritmo de pinyin", "Classroom": "Modo de clase", "Solo": "Modo individual", "Initials": "Iniciales", "Simple finals": "Finales simples", "Compound finals": "Finales compuestas", "Front nasal": "Nasales anteriores", "Back nasal": "Nasales posteriores", "Tripartite finals": "Finales de tres partes", "Whole syllables": "Sílabas de reconocimiento", "Tones": "Tonos", "Mixed": "Combinado", "Mixed content": "Contenido combinado", "Initials / finals": "Iniciales / finales", "Syllables": "Sílabas", "Toned syllables": "Sílabas con tono", "Initial group": "Grupo de iniciales", "Mixed challenge": "Reto combinado", "Round preview": "Vista previa de la ronda", "Reshuffle": "Barajar", "Start": "Empezar", "Pause": "Pausar", "Resume": "Continuar", "Replay": "Repetir", "Speed": "Velocidad", "Round recording saved": "Grabación de la ronda guardada", "Playback": "Escuchar", "Record": "Grabar", "Stop recording": "Detener grabación", "Complete": "Completar", "Next round": "Siguiente ronda", "Round": "Ronda", "Stop": "Detener", "Back to games": "Volver a juegos", "Back to setup": "Volver a configuración",
    "Pinyin Poison": "Veneno de pinyin", "Read each pinyin item and take turns. Avoid the poison your opponent hid.": "Lee cada elemento de pinyin por turnos. Evita el veneno que escondió tu rival.", "Versus": "Contra", "Random": "Aleatorio", "Set up board": "Preparar tablero", "Board content": "Contenido del tablero", "Board size": "Tamaño del tablero", "Players": "Jugadores", "Player": "Jugador", "Poison count": "Cantidad de veneno", "Reveal on click": "Revelar al pulsar", "Teacher": "Profesor/a", "Secretly choose your poison": "Elige tu veneno en secreto", "Confirm poison": "Confirmar veneno", "Your turn": "Tu turno", "Waiting": "Esperando", "You selected:": "Has elegido:", "Eat it": "Comer", "Safe!": "¡Seguro!", "Next turn": "Siguiente turno", "Poisoned!": "¡Envenenado!", "See result": "Ver resultado", "Play again": "Jugar de nuevo", "End this game?": "¿Terminar esta partida?", "Continue": "Continuar", "End and return": "Terminar y volver", "Draw!": "¡Empate!", "wins": "gana", "Set up again": "Configurar de nuevo", "Sound on": "Sonido activado", "Sound off": "Sonido desactivado", "Finals": "Finales", "Initial + final": "Inicial + final", "Pinyin syllables": "Sílabas de pinyin", "Tone challenge": "Reto de tonos", "Small 4 × 4": "Pequeño 4 × 4", "Standard 6 × 5": "Estándar 6 × 5", "Large 8 × 6": "Grande 8 × 6",
  },
  fr: {
    "Pinyin Beat Challenge": "Défi rythmique du pinyin", "Classroom": "Mode classe", "Solo": "Mode individuel", "Initials": "Initiales", "Simple finals": "Finales simples", "Compound finals": "Finales composées", "Front nasal": "Nasales antérieures", "Back nasal": "Nasales postérieures", "Tripartite finals": "Finales à trois parties", "Whole syllables": "Syllabes globales", "Tones": "Tons", "Mixed": "Mixte", "Mixed content": "Contenu mixte", "Initials / finals": "Initiales / finales", "Syllables": "Syllabes", "Toned syllables": "Syllabes avec ton", "Initial group": "Groupe d'initiales", "Mixed challenge": "Défi mixte", "Round preview": "Aperçu du tour", "Reshuffle": "Mélanger", "Start": "Commencer", "Pause": "Pause", "Resume": "Reprendre", "Replay": "Rejouer", "Speed": "Vitesse", "Round recording saved": "Enregistrement du tour sauvegardé", "Playback": "Réécouter", "Record": "Enregistrer", "Stop recording": "Arrêter l'enregistrement", "Complete": "Terminer", "Next round": "Tour suivant", "Round": "Tour", "Stop": "Arrêter", "Back to games": "Retour aux jeux", "Back to setup": "Retour aux réglages",
    "Pinyin Poison": "Poison du pinyin", "Read each pinyin item and take turns. Avoid the poison your opponent hid.": "Lisez chaque élément de pinyin à tour de rôle et évitez le poison caché par votre adversaire.", "Versus": "Duel", "Random": "Aléatoire", "Set up board": "Préparer le plateau", "Board content": "Contenu du plateau", "Board size": "Taille du plateau", "Players": "Joueurs", "Player": "Joueur", "Poison count": "Nombre de poisons", "Reveal on click": "Révéler au clic", "Teacher": "Professeur", "Secretly choose your poison": "Choisissez votre poison en secret", "Confirm poison": "Confirmer le poison", "Your turn": "À vous", "Waiting": "En attente", "You selected:": "Vous avez choisi :", "Eat it": "Manger", "Safe!": "Sans danger !", "Next turn": "Tour suivant", "Poisoned!": "Empoisonné !", "See result": "Voir le résultat", "Play again": "Rejouer", "End this game?": "Terminer cette partie ?", "Continue": "Continuer", "End and return": "Terminer et revenir", "Draw!": "Égalité !", "wins": "gagne", "Set up again": "Configurer à nouveau", "Sound on": "Son activé", "Sound off": "Son désactivé", "Finals": "Finales", "Initial + final": "Initiale + finale", "Pinyin syllables": "Syllabes de pinyin", "Tone challenge": "Défi des tons", "Small 4 × 4": "Petit 4 × 4", "Standard 6 × 5": "Standard 6 × 5", "Large 8 × 6": "Grand 8 × 6",
  },
};

const practiceUiOverrides: Record<"ja" | "es" | "fr", Record<string, string>> = {
  ja: {
    "Pinyin Power Cup": "ピンイン・パワーカップ",
    "Choose animal athletes, complete pinyin challenges, and roll toward the cup.": "動物選手を選び、ピンイン問題を解いて、サイコロでカップを目指します。",
    "Loanword Challenge": "音訳語チャレンジ", "Tongue Twisters": "早口言葉", "Daily Phrases": "日常表現", "Self Introduction": "自己紹介", "Mandarin Pronunciation Challenge": "中国語発音チャレンジ", "Typing Practice": "タイピング練習", "Games": "ゲーム", "Pinyin Bingo": "ピンイン・ビンゴ", "Hear the theme, find its Chinese pinyin, then read it aloud.": "音声を聞き、中国語のピンインを見つけて声に出して読みます。", "Choose a level and speed, then finish the tongue twister before time runs out.": "難易度と速度を選び、時間内に早口言葉を読み切りましょう。", "Listen and repeat one useful phrase at a time.": "役立つ表現を一つずつ聞いて繰り返します。", "Practise a complete Chinese self-introduction in order.": "中国語の自己紹介を順番に練習します。", "Do not force every sound from your throat!": "喉だけに力を入れて発音しないで！", "Type the complete pinyin with tone marks for each word.": "各単語の声調付きピンインを入力します。", "Choose a game to begin.": "ゲームを選んで始めましょう。", "Listen or look, stamp the matching pinyin tile, then verify the line.": "聞くか見て、対応するピンインのマスを押し、列を確認します。", "Familiar, shorter names": "なじみのある短い名前", "Multi-syllable names": "複数音節の名前", "Long words and complex finals": "長い語と複雑な韻母",
  },
  es: {
    "Pinyin Power Cup": "Copa Superpinyin",
    "Choose animal athletes, complete pinyin challenges, and roll toward the cup.": "Elige atletas animales, completa retos de pinyin y tira hacia la copa.",
    "Loanword Challenge": "Reto de palabras prestadas", "Tongue Twisters": "Trabalenguas", "Daily Phrases": "Frases diarias", "Self Introduction": "Presentación personal", "Mandarin Pronunciation Challenge": "Desafío de pronunciación mandarín", "Typing Practice": "Práctica de escritura", "Games": "Juegos", "Pinyin Bingo": "Bingo de Pinyin", "Hear the theme, find its Chinese pinyin, then read it aloud.": "Escucha el tema, encuentra su pinyin chino y léelo en voz alta.", "Choose a level and speed, then finish the tongue twister before time runs out.": "Elige nivel y velocidad, y termina el trabalenguas antes de que se acabe el tiempo.", "Listen and repeat one useful phrase at a time.": "Escucha y repite una frase útil cada vez.", "Practise a complete Chinese self-introduction in order.": "Practica una presentación personal completa en chino paso a paso.", "Do not force every sound from your throat!": "¡No fuerces todos los sonidos desde la garganta!", "Type the complete pinyin with tone marks for each word.": "Escribe el pinyin completo con tonos de cada palabra.", "Choose a game to begin.": "Elige un juego para empezar.", "Listen or look, stamp the matching pinyin tile, then verify the line.": "Escucha o mira, sella la ficha de pinyin y verifica la línea.", "Familiar, shorter names": "Nombres conocidos y cortos", "Multi-syllable names": "Nombres de varias sílabas", "Long words and complex finals": "Palabras largas y finales complejas",
  },
  fr: {
    "Pinyin Power Cup": "Coupe Super Pinyin",
    "Choose animal athletes, complete pinyin challenges, and roll toward the cup.": "Choisissez des athlètes animaux, relevez les défis de pinyin et lancez vers la coupe.",
    "Loanword Challenge": "Défi des mots empruntés", "Tongue Twisters": "Virelangues", "Daily Phrases": "Phrases quotidiennes", "Self Introduction": "Présentation personnelle", "Mandarin Pronunciation Challenge": "Défi de prononciation du mandarin", "Typing Practice": "Exercice de saisie", "Games": "Jeux", "Pinyin Bingo": "Bingo Pinyin", "Hear the theme, find its Chinese pinyin, then read it aloud.": "Écoutez le thème, trouvez son pinyin chinois et lisez-le à voix haute.", "Choose a level and speed, then finish the tongue twister before time runs out.": "Choisissez un niveau et une vitesse, puis terminez le virelangue avant la fin du temps.", "Listen and repeat one useful phrase at a time.": "Écoutez et répétez une expression utile à la fois.", "Practise a complete Chinese self-introduction in order.": "Entraînez-vous à une présentation complète en chinois, étape par étape.", "Do not force every sound from your throat!": "Ne forcez pas tous les sons avec la gorge !", "Type the complete pinyin with tone marks for each word.": "Saisissez le pinyin complet avec les tons pour chaque mot.", "Choose a game to begin.": "Choisissez un jeu pour commencer.", "Listen or look, stamp the matching pinyin tile, then verify the line.": "Écoutez ou regardez, tamponnez la case de pinyin puis vérifiez la ligne.", "Familiar, shorter names": "Noms connus et courts", "Multi-syllable names": "Noms à plusieurs syllabes", "Long words and complex finals": "Mots longs et finales complexes",
  },
};

const missingUiTranslations = new Set<string>();
function uiText(value: string, locale: UiLocale, key: string) {
  if (locale === "zh" || locale === "en" || locale === "ko") return value;
  const translated = uiTextOverrides[locale][value] ?? gameUiOverrides[locale][value] ?? practiceUiOverrides[locale][value];
  if (translated) return translated;
  const missingKey = `${locale}.${key}`;
  if (process.env.NODE_ENV !== "production" && !missingUiTranslations.has(missingKey)) {
    missingUiTranslations.add(missingKey);
    console.warn(`Missing translation key: ${missingKey}`);
  }
  return value;
}

function uiTable<T>(table: Record<Language, T>, locale: UiLocale, scope: string): T {
  const source = table[uiLocaleToContentLanguage(locale)];
  if (locale === "zh" || locale === "en" || locale === "ko") return source;
  const visit = (value: unknown, path: string): unknown => {
    if (typeof value === "string") return uiText(value, locale, `${scope}.${path}`);
    if (Array.isArray(value)) return value.map((entry, index) => visit(entry, `${path}.${index}`));
    if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, visit(entry, `${path}.${key}`)]));
    return value;
  };
  return visit(source, "") as T;
}

function localeRecord<T extends Record<string, string>>(source: T, locale: UiLocale, scope: string): T {
  return Object.fromEntries(Object.entries(source).map(([key, value]) => [key, uiText(value, locale, `${scope}.${key}`)])) as T;
}

const runtimeUiCopy: Record<UiLocale, {
  audioUnavailable: string;
  recordingSaved: string;
  praise: string;
  retrySpeaking: string;
  frontNasal: string;
  backNasal: string;
  tripleFinals: string;
  close: string;
  backToPractice: string;
  viewAll: string;
  allDailyPhrases: string;
  listenAndChoose: string;
  lookAndChoose: string;
  chooseResponse: string;
  listenDialogue: string;
  stop: string;
  repeat: string;
  practiceProgress: string;
  previousPage: string;
  nextPage: string;
  pageZoom: string;
}> = {
  zh: { audioUnavailable: "录音暂未提供", recordingSaved: "录音已保存；此浏览器未提供语音转写。", praise: "很棒！", retrySpeaking: "再听一次，慢慢说。", frontNasal: "前鼻韵母", backNasal: "后鼻韵母", tripleFinals: "三拼音节韵母", close: "关闭", backToPractice: "返回练习", viewAll: "查看全部", allDailyPhrases: "日常用语总览", listenAndChoose: "听一听", lookAndChoose: "看一看", chooseResponse: "选择回应", listenDialogue: "听标准对话", stop: "停止录音", repeat: "跟读", practiceProgress: "练习进度", previousPage: "上一页", nextPage: "下一页", pageZoom: "页面缩放" },
  en: { audioUnavailable: "Audio unavailable", recordingSaved: "Recording saved. Speech recognition is unavailable in this browser.", praise: "Great job!", retrySpeaking: "Listen once more and speak slowly.", frontNasal: "Front Nasal Finals", backNasal: "Back Nasal Finals", tripleFinals: "Three-Part Finals", close: "Close", backToPractice: "Back to practice", viewAll: "View all", allDailyPhrases: "All daily phrases", listenAndChoose: "Listen and choose", lookAndChoose: "Look and choose", chooseResponse: "Choose a response", listenDialogue: "Listen", stop: "Stop", repeat: "Repeat", practiceProgress: "Practice progress", previousPage: "Previous page", nextPage: "Next page", pageZoom: "Page zoom" },
  ko: { audioUnavailable: "녹음이 아직 없어요", recordingSaved: "녹음이 저장되었습니다. 이 브라우저에서는 음성 인식을 사용할 수 없습니다.", praise: "아주 좋아요!", retrySpeaking: "한 번 더 천천히 말해 보세요.", frontNasal: "전비음 운모", backNasal: "후비음 운모", tripleFinals: "삼중 결합 운모", close: "닫기", backToPractice: "연습으로", viewAll: "전체 보기", allDailyPhrases: "일상 표현 전체", listenAndChoose: "듣고 고르기", lookAndChoose: "보고 고르기", chooseResponse: "응답 선택", listenDialogue: "표준 대화 듣기", stop: "녹음 중지", repeat: "따라 말하기", practiceProgress: "연습 진행", previousPage: "이전 페이지", nextPage: "다음 페이지", pageZoom: "페이지 확대/축소" },
  ja: { audioUnavailable: "録音はまだありません", recordingSaved: "録音を保存しました。このブラウザでは音声認識を利用できません。", praise: "すばらしい！", retrySpeaking: "もう一度聞いて、ゆっくり話しましょう。", frontNasal: "前鼻韻母", backNasal: "後鼻韻母", tripleFinals: "三拼音節韻母", close: "閉じる", backToPractice: "練習に戻る", viewAll: "すべて見る", allDailyPhrases: "日常表現一覧", listenAndChoose: "聞いて選ぶ", lookAndChoose: "見て選ぶ", chooseResponse: "返答を選ぶ", listenDialogue: "標準会話を聞く", stop: "録音を停止", repeat: "続けて発音", practiceProgress: "練習の進捗", previousPage: "前のページ", nextPage: "次のページ", pageZoom: "ページの拡大縮小" },
  es: { audioUnavailable: "Audio no disponible", recordingSaved: "Grabación guardada. Este navegador no ofrece reconocimiento de voz.", praise: "¡Muy bien!", retrySpeaking: "Escucha otra vez y habla despacio.", frontNasal: "Finales nasales anteriores", backNasal: "Finales nasales posteriores", tripleFinals: "Finales de tres partes", close: "Cerrar", backToPractice: "Volver a la práctica", viewAll: "Ver todo", allDailyPhrases: "Todas las frases diarias", listenAndChoose: "Escucha y elige", lookAndChoose: "Mira y elige", chooseResponse: "Elige una respuesta", listenDialogue: "Escuchar diálogo estándar", stop: "Detener grabación", repeat: "Repetir", practiceProgress: "Progreso de práctica", previousPage: "Página anterior", nextPage: "Página siguiente", pageZoom: "Zoom de página" },
  fr: { audioUnavailable: "Audio indisponible", recordingSaved: "Enregistrement sauvegardé. La reconnaissance vocale n'est pas disponible dans ce navigateur.", praise: "Très bien !", retrySpeaking: "Réécoutez et parlez lentement.", frontNasal: "Finales nasales antérieures", backNasal: "Finales nasales postérieures", tripleFinals: "Finales à trois parties", close: "Fermer", backToPractice: "Retour à l'exercice", viewAll: "Tout voir", allDailyPhrases: "Toutes les expressions quotidiennes", listenAndChoose: "Écoutez et choisissez", lookAndChoose: "Regardez et choisissez", chooseResponse: "Choisissez une réponse", listenDialogue: "Écouter le dialogue modèle", stop: "Arrêter l'enregistrement", repeat: "Répéter", practiceProgress: "Progression de l'exercice", previousPage: "Page précédente", nextPage: "Page suivante", pageZoom: "Zoom de la page" },
};

const syllableAudioUnavailableCopy: Record<UiLocale, string> = {
  zh: "暂无对应录音",
  en: "No recording is available",
  ko: "해당 음원이 아직 없어요",
  ja: "対応する録音はまだありません",
  es: "No hay una grabación disponible",
  fr: "Aucun enregistrement correspondant",
};

type Section = "learn" | "practice" | "progress";
type LessonKind =
  | "knowIntro"
  | "toneIntro"
  | "neutralTone"
  | "toneSandhi"
  | "initials"
  | "finals"
  | "overall"
  | "spellingSingle"
  | "spellingCompound"
  | "spellLab"
  | "speak"
  | "syllableChart"
  | "rules";
type PracticeKind =
  | "loanwordListening"
  | "tongueTwisterReading"
  | "dailySpeaking"
  | "selfIntroSpeaking"
  | "mandarinPronunciation"
  | "typingWriting"
  | "playGameList"
  | "playComingSoon"
  | "playBeatChallenge"
  | "playRoadTrip"
  | "playBingo"
  | "playUno"
  | "playPowerCup";
type GameCategoryId = "quick" | "party" | "strategy";
type GamePracticeKind = Extract<PracticeKind, "playComingSoon" | "playBeatChallenge" | "playRoadTrip" | "playBingo" | "playUno" | "playPowerCup">;
type PresentationSection = Extract<Section, "learn" | "practice">;
type PresentationMenuGroupId =
  | "learn:know"
  | "learn:read"
  | "learn:spell"
  | "learn:speak"
  | "learn:rules"
  | "learn:syllableTable"
  | "practice:listen"
  | "practice:read"
  | "practice:speak"
  | "practice:write"
  | "practice:play:quick"
  | "practice:play:party"
  | "practice:play:strategy";
type PresentationNavigationItem = {
  id: string;
  section: PresentationSection;
  lesson?: LessonKind;
  practice?: PracticeKind;
  menuGroupId: PresentationMenuGroupId;
  parentId?: string;
};
type PresentationNavigationGroup = {
  id: PresentationMenuGroupId;
  section: PresentationSection;
  labelKey: GroupKey | "gameQuick" | "gameParty" | "gameStrategy";
};
type GameCover = "poison" | "beat" | "roadTrip" | "bingo" | "uno" | "powerCup";
type GameRegistryItem = {
  id: string;
  categoryId: GameCategoryId;
  titleKey: GamePracticeKind;
  route: GamePracticeKind;
  cover: GameCover;
  cardClass: string;
};
type LoanwordLevel = 1 | 2 | 3;
type LoanwordMode = "levels" | "all";
type LoanwordAudience = "kids" | "adult";
type TwisterDifficulty = "easy" | "medium" | "hard" | "expert";
type TwisterSpeed = "slow" | "normal" | "fast";
type TwisterTimerStatus = "idle" | "running" | "paused" | "done";
type TypingMode = "beginner" | "intermediate" | "advanced";
type TypingTimerLevel = "easy" | "normal" | "challenge";
type TypingResult = "" | "correct" | "wrong" | "timeout";
type TypingRoundSize = 10 | 20 | "all";
type TypingPracticeType = "word" | "sentence";
type TypingSyllable = {
  hanzi: string;
  base: string;
  tone: number;
};
type TypingExercise = {
  id: string;
  zh: string;
  icon: string;
  syllables: TypingSyllable[];
  source: "word" | "sentence";
  meaning: Record<Language, string>;
  sentenceGroups?: string[][];
};
type GridMode = "pinyin" | "number" | "mixed";
type GroupKey =
  | "know"
  | "read"
  | "readSound"
  | "spell"
  | "speak"
  | "rules"
  | "syllableTable"
  | "practiceListen"
  | "practiceRead"
  | "practiceSpeak"
  | "practiceWrite"
  | "practicePlay";
type PronunciationMode = "ko" | "en" | null;
type NeutralToneStage = "meaning" | "pattern" | "practice";
type ToneSandhiTopic = "third" | "bu" | "yi";
type ToneSandhiStage = "learn" | "practice";
type FinalCategoryKey = "simple" | "compound" | "special" | "frontNasal" | "backNasal" | "triple";
type KnowPart = "initial" | "final" | "tone";
type SpeakTopicKey = "numbers" | "countries" | "family" | "animals" | "fruit" | "drinks" | "hobbies" | "verbs" | "daily";
type SpeakRecordingTarget = "word" | "sentence";
type PotionMode = "versus" | "classroom" | "random";
type PotionContentCategory = "initials" | "finals" | "pairs" | "syllables" | "tones";
type PotionBoardSize = "small" | "standard" | "large";
type PotionGameStatus = "setup" | "poisonSetup" | "play" | "selected" | "safe" | "poison" | "result";
type PotionPlayer = number;
type PotionPlayerState = {
  id: PotionPlayer;
  status: "active" | "eliminated";
};
const potionPlayerThemes = ["potion-player-1", "potion-player-2", "potion-player-3", "potion-player-4"] as const;
const getPotionPlayerThemeClass = (player: PotionPlayer, playerCount: number) => playerCount > 4
  ? "potion-player-5"
  : potionPlayerThemes[player] ?? "potion-player-5";
type BeatContentCategory = "initials" | "simpleFinals" | "compoundFinals" | "frontNasal" | "backNasal" | "tripleFinals" | "overall" | "tones" | "mixed";
type BeatMixedContent = "initialsFinals" | "syllables" | "tonedSyllables";
type BeatDifficulty = "easy" | "normal" | "hard";
type BeatMode = "classroom" | "solo";
type BeatGameStatus = "setup" | "ready" | "running" | "paused" | "done";
type BeatDeckBucket = "initials" | "simpleFinals" | "compoundFinals" | "nasalFinals" | "tripleFinals" | "overall" | "tones";
type RoadTripMode = "solo" | "classroom";
type RoadTripCategory = "initials" | "finals" | "tonedSyllables" | "mixed";
type RoadTripDifficulty = "easy" | "normal" | "hard";
type RoadTripReadPhase = "ready" | "driving" | "slowing" | "landed";
type RoadTripStage = "warmup" | "challenge" | "sprint";
type RoadTripQuestion = {
  id: string;
  correct: string;
  category: RoadTripCategory;
  stage: RoadTripStage;
};
type RoadTripReadRound = {
  question: RoadTripQuestion;
  cells: Array<{ id: string; value: string; audioKey: string; row: number; column: number }>;
  rows: number;
  columns: number;
  route: number[];
  stoppedCell: number;
  stepDurations: number[];
};

type BingoMode = "solo" | "classroom";
type PinyinBingoMode = "ai" | "classroom";
type BingoCategory = "initials" | "finals" | "mixed";
type LegacyBingoCategory = "initials" | "finals" | "syllables" | "tonedSyllables" | "mixed";
type LegacyBingoPhase = "setup" | "prompt" | "choosing" | "verifyLine" | "finished";
type BingoDifficulty = "easy" | "normal" | "hard";
type BingoPhase = "setup" | "select" | "read" | "confirm" | "ai" | "aiWin" | "verifyLine" | "finished";
type BingoPromptType = "audio" | "hanzi" | "image";
type BingoCell = {
  id: string;
  value: string;
  category: Exclude<BingoCategory, "mixed">;
  completed?: boolean;
  ownerId?: number;
};
type LegacyBingoCell = Omit<BingoCell, "category"> & {
  category: Exclude<LegacyBingoCategory, "mixed">;
};
type BingoLine = number[];
type BingoTrophy = "gold" | "silver" | "bronze" | "none";
type UnoTone = 1 | 2 | 3 | 4;
type UnoColor = "blue" | "green" | "yellow" | "red";
type PinyinUnoCard = {
  id: string;
  type: "pinyin" | "skip" | "reverse" | "draw2" | "wild" | "wild4";
  tone?: UnoTone;
  color?: UnoColor;
  baseSyllable?: string;
  pinyin?: string;
};
type PinyinUnoDifficulty = "beginner" | "intermediate" | "advanced";
type PinyinUnoMode = "solo" | "classroom" | "online";
type PinyinUnoPhase = "setup" | "shuffling" | "dealing" | "handoff" | "playing" | "choosingWild" | "unoWindow" | "finalReading" | "finished";
type PotionBoardCell = {
  id: string;
  label: string;
  audioText?: string;
};
type PinyinZoomState = {
  display: string;
  speech: string;
  tones?: string[];
  audio?: string;
  speakWhenAudioMissing?: boolean;
};
type InitialExample = {
  pinyin: string;
  word: string;
  meaning: Record<Language, string>;
  image?: string;
};

type NeutralPracticeItem = {
  id: string;
  word: string;
  pinyin: string;
  neutral: boolean;
  tts: string;
  meaning: Record<Language, string>;
  sentencePrefix?: string;
};

type SpeakingItem = {
  word: string;
  pinyin: string;
  pinyinSyllables?: string[];
  audioPinyin?: string;
  icon: string;
  meaning: Record<Language, string>;
  group?: "intro" | "class";
  dialogueGroup?: "greeting" | "goodbye" | "thanks" | "sorry";
  sentence: {
    zh: string;
    pinyin: string;
    audioPinyin?: string;
    meaning: Record<Language, string>;
  };
};

type DailyDialoguePhrase = {
  id: string;
  zh: string;
  pinyin: string;
  audioPinyin?: string;
};

type DailyDialoguePair = {
  id: string;
  promptId: string;
  responseIds: string[];
  listenOptionIds: string[];
  reverseOptionIds: string[];
};

type SpeakingPattern = {
  zh: string;
  pinyin: string;
  meaning: Record<Language, string>;
  audioPinyin?: string;
  displayLines?: {
    zh: string[];
    pinyin: string[];
  };
  preservePunctuation?: boolean;
  slot?: {
    id: string;
    kind: "age" | "item" | "familyMembers" | "familyMember" | "name" | "identity" | "verbReduplication";
    token: string;
    label: string;
    pinyinLabel: string;
    useSelectedWord?: boolean;
    allowedItemIds?: number[];
  };
};

type SpeakPatternResult = {
  hanzi: string;
  writtenPinyin: string;
  displayPinyin: string;
  translation: string;
  audioPinyin?: string;
  validationState: "empty" | "invalid" | "complete";
};

type SpeakFamilyMember = {
  id: string;
  word: string;
  pinyin: string;
  meaning: Record<Language, string>;
};

type SpeakingTopic = {
  key: SpeakTopicKey;
  icon: string;
  label: Record<Language, string>;
  items: SpeakingItem[];
  patterns: SpeakingPattern[];
};

type SpeakTab = "vocabulary" | "pattern" | "say";

type SpeakingScore = {
  total: number | null;
  clarity?: number;
  tones?: number;
  fluency?: number;
  message: string;
};

const toneVowels = ["ā", "á", "ǎ", "à"];
const pinyinZoomUi: Record<Language, { play: string; close: string }> = {
  zh: { play: "播放发音", close: "关闭" },
  ko: { play: "발음 듣기", close: "닫기" },
  en: { play: "Play pronunciation", close: "Close" },
};
const syllableToneUi: Record<Language, { title: string; hint: string }> = {
  zh: { title: "音节四声", hint: "点击声调卡播放发音" },
  ko: { title: "음절의 네 성조", hint: "성조 카드를 눌러 발음을 들어 보세요" },
  en: { title: "Four tones", hint: "Select a tone card to hear it" },
};
const toneDurations = [3400, 1900, 2700, 1200];
const tonePathData = [
  "M160 82 L606 82",
  "M160 250 L606 82",
  "M160 334 C270 392 335 440 390 418 C468 385 530 250 606 166",
  "M160 82 L606 418",
];

const umlautToneGlyphs = {
  "ǖ": { canonical: "ǖ", tone: 1 },
  "ǘ": { canonical: "ǘ", tone: 2 },
  "ǚ": { canonical: "ǚ", tone: 3 },
  "ǜ": { canonical: "ǜ", tone: 4 },
} as const;

const vowelToneGlyphs = {
  "ā": { base: "a", tone: 1 }, "á": { base: "a", tone: 2 }, "ǎ": { base: "a", tone: 3 }, "à": { base: "a", tone: 4 },
  "ē": { base: "e", tone: 1 }, "é": { base: "e", tone: 2 }, "ě": { base: "e", tone: 3 }, "è": { base: "e", tone: 4 },
  "ī": { base: "i", tone: 1 }, "í": { base: "i", tone: 2 }, "ǐ": { base: "i", tone: 3 }, "ì": { base: "i", tone: 4 },
  "ō": { base: "o", tone: 1 }, "ó": { base: "o", tone: 2 }, "ǒ": { base: "o", tone: 3 }, "ò": { base: "o", tone: 4 },
  "ū": { base: "u", tone: 1 }, "ú": { base: "u", tone: 2 }, "ǔ": { base: "u", tone: 3 }, "ù": { base: "u", tone: 4 },
} as const;

function ToneMark({ tone }: { tone: 1 | 2 | 3 | 4 }) {
  const paths = {
    1: "M4 10 L36 10",
    2: "M5 16 L35 4",
    3: "M4 4 L20 16 L36 4",
    4: "M5 4 L35 16",
  } as const;
  return <span className="pinyin-tone-mark" aria-hidden="true"><svg viewBox="0 0 40 20" focusable="false"><path d={paths[tone]} /></svg></span>;
}

function PinyinToneGlyph({ tone, ariaLabel }: { tone: 1 | 2 | 3 | 4; ariaLabel: string }) {
  return <span className="pinyin-tone-glyph" aria-label={ariaLabel}>
    <span className="pinyin-tone-glyph__vowel">ü<ToneMark tone={tone} /></span>
  </span>;
}

function PinyinCapitalFourthToneA() {
  return (
    <span className="pinyin-capital-fourth-tone" aria-label="À">
      <span className="pinyin-capital-fourth-tone__letter" aria-hidden="true">A</span>
      <svg className="pinyin-capital-fourth-tone__mark" viewBox="0 0 24 16" aria-hidden="true" focusable="false">
        <path d="M6 2 L18 14" />
      </svg>
    </span>
  );
}

function renderPinyinText(text: string) {
  const normalized = text.normalize("NFC");
  const characters = Array.from(normalized);
  return (
    <span className="pinyin-token">
      {characters.map((character, index) => {
        if (character in umlautToneGlyphs) {
          const glyph = character as keyof typeof umlautToneGlyphs;
          return <PinyinToneGlyph key={`${character}-${index}`} ariaLabel={umlautToneGlyphs[glyph].canonical} tone={umlautToneGlyphs[glyph].tone} />;
        }
        // In standard orthography, forms such as üé encode the tone on the
        // following vowel. Keep that canonical source string intact, but draw
        // its teaching mark above ü so every ü-family card has one reliable
        // visual system, independent of the font's ǘ/ǜ glyph support.
        if (character === "ü" && characters[index + 1] in vowelToneGlyphs) {
          const next = characters[index + 1] as keyof typeof vowelToneGlyphs;
          const markedVowel = vowelToneGlyphs[next];
          return <span key={`${character}-${index}`}><PinyinToneGlyph ariaLabel={`ü${next}`} tone={markedVowel.tone} />{markedVowel.base}</span>;
        }
        if (index > 0 && characters[index - 1] === "ü" && character in vowelToneGlyphs) return null;
        if (character === "À") return <PinyinCapitalFourthToneA key={`${character}-${index}`} />;
        if (/[ĀÁǍĒÉĚÈĪÍǏÌŌÓǑÒŪÚǓÙǕǗǙǛ]/u.test(character)) return <span className="pinyin-capital-diacritic" key={`${character}-${index}`}>{character}</span>;
        if (character === "ü") return <span className="pinyin-umlaut-glyph" key={`${character}-${index}`}>{character}</span>;
        return character;
      })}
    </span>
  );
}

function withTerminalPunctuation(text: string, punctuation: string) {
  const trimmed = text.trim();
  return /[。！？.!?]$/u.test(trimmed) ? trimmed : `${trimmed}${punctuation}`;
}

function renderPinyinPhraseGroups(text: string, phraseGroups?: readonly string[]) {
  const groups: string[] = phraseGroups ? [...phraseGroups] : [];
  let currentGroup = "";

  if (phraseGroups) {
    return groups.map((group, index) => (
      <span className="pinyin-phrase-group" key={`${group}-${index}`}>{renderPinyinText(group)}</span>
    ));
  }

  text.split(/(\n|[,.!?，。！？；;]\s*)/gu).forEach((part) => {
    if (!part) return;
    if (part === "\n") {
      if (currentGroup.trim()) groups.push(currentGroup.trim());
      currentGroup = "";
      return;
    }

    currentGroup += part;
    if (/^[,.!?，。！？；;]/u.test(part)) {
      groups.push(currentGroup.trim());
      currentGroup = "";
    }
  });

  if (currentGroup.trim()) groups.push(currentGroup.trim());

  return groups.map((group, index) => (
    <span className="pinyin-phrase-group" key={`${group}-${index}`}>{renderPinyinText(group)}</span>
  ));
}

function renderPinyinLines(lines: readonly string[]) {
  return lines.map((line, index) => (
    <span className="pinyin-phrase-group pinyin-line" key={`${line}-${index}`}>{renderPinyinText(line)}</span>
  ));
}

function renderHanziLines(lines: readonly string[]) {
  return lines.map((line, index) => (
    <span className="twister-hanzi-line" key={`${line}-${index}`}>{line}</span>
  ));
}

const assetManifest = {
  arrowBack: "/icons/arrow-back.png",
  arrowNext: "/icons/arrow-next.png",
  listen: "/icons/listen.png",
  check: "/icons/check.png",
  cross: "/assets/feedback/wrong.png",
  trophy: "/assets/games/pinyin-poison/trophy.png",
  witch: "/assets/games/pinyin-poison/witch-pig.png",
  poisonPot: "/assets/games/pinyin-poison/poison-cauldron.png",
  poisonBottle: "/assets/games/pinyin-poison/poison-bottle.png",
  poisonCloud: "/assets/games/pinyin-poison/poison-cloud.png",
  poisonSkull: "/assets/games/pinyin-poison/poison-skull.png",
  roadTripCar: "/assets/games/pinyin-road-trip/car.png",
  powerCupBoard: "/assets/games/pinyin-power-cup/board.png",
  powerCupTiger: "/assets/games/pinyin-power-cup/tiger-camera.png",
  powerCupRabbit: "/assets/games/pinyin-power-cup/rabbit-sprint.png",
  powerCupDeer: "/assets/games/pinyin-power-cup/deer-retry.png",
  powerCupBee: "/assets/games/pinyin-power-cup/bee-comeback.png",
  powerCupNurse: "/assets/games/pinyin-power-cup/nurse-swap.png",
  powerCupDriver: "/assets/games/pinyin-power-cup/driver-reroll.png",
  bingoNinja: "/assets/games/pinyin-bingo/ninja-snake.png",
  unoTemplates: "/assets/games/pinyin-uno/card-templates.png",
} as const;

function resolveAssetSource(src: string) {
  const resolved = (assetManifest as Record<string, string>)[src] ?? src;
  // Initial examples are displayed in compact lesson cards. Use the matching
  // derivative to keep navigation responsive without changing the artwork.
  return resolved.startsWith("/assets/initials/") && !resolved.startsWith("/assets/initials/cards/")
    ? resolved.replace("/assets/initials/", "/assets/initials/cards/")
    : resolved;
}

function warmImageSources(sources: readonly string[], warmed: Set<string>, fetchPriority: "auto" | "high" | "low" = "auto") {
  if (typeof window === "undefined") return;

  sources.forEach((source) => {
    const resolvedSource = resolveAssetSource(source);
    const key = `image:${resolvedSource}`;
    if (warmed.has(key)) return;

    warmed.add(key);
    const image = new Image();
    image.decoding = "async";
    image.setAttribute("fetchpriority", fetchPriority);
    image.src = resolvedSource;
  });
}

function AppImage({
  src,
  alt,
  className = "",
  loading = "eager",
  priority = false,
  aspectRatio,
}: {
  src: string;
  alt: string;
  className?: string;
  loading?: "eager" | "lazy";
  priority?: boolean;
  aspectRatio?: string | number;
}) {
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  const source = failed ? "/icons/book.png" : resolveAssetSource(src);

  useEffect(() => {
    setAttempt(0);
    setFailed(false);
  }, [src]);

  return (
    <img
      key={attempt}
      className={`${className} course-image ${failed ? "course-image-fallback" : ""}`.trim()}
      src={source}
      alt={alt}
      loading={priority ? "eager" : loading}
      fetchPriority={priority ? "high" : "auto"}
      decoding="async"
      style={aspectRatio ? { aspectRatio } : undefined}
      title={failed ? "图片加载失败，点击重试" : undefined}
      onClick={() => {
        if (!failed) return;
        setAttempt((value) => value + 1);
        setFailed(false);
      }}
      onError={() => setFailed(true)}
    />
  );
}

const CourseImage = AppImage;

function AutoFitText({
  children,
  className = "",
  contentKey,
  maxSize,
  minSize,
  allowWrap = true,
  widthFit = true,
  fitHeight = false,
}: {
  children: React.ReactNode;
  className?: string;
  contentKey: string;
  maxSize: number;
  minSize: number;
  allowWrap?: boolean;
  widthFit?: boolean;
  fitHeight?: boolean;
}) {
  const textRef = useRef<HTMLSpanElement | null>(null);
  const [fit, setFit] = useState({ fontSize: maxSize, wraps: false });

  useEffect(() => {
    const text = textRef.current;
    const container = text?.parentElement;
    if (!text || !container) return;

    const measure = () => {
      const containerStyle = window.getComputedStyle(container);
      const availableWidth = container.clientWidth
        - Number.parseFloat(containerStyle.paddingLeft || "0")
        - Number.parseFloat(containerStyle.paddingRight || "0");
      if (!availableWidth) return;
      const availableHeight = fitHeight
        ? container.clientHeight
          - Number.parseFloat(containerStyle.paddingTop || "0")
          - Number.parseFloat(containerStyle.paddingBottom || "0")
        : Number.POSITIVE_INFINITY;

      let fontSize = maxSize;
      text.style.width = "max-content";
      text.style.fontSize = `${fontSize}px`;
      text.style.whiteSpace = "nowrap";
      const overflows = () => (widthFit && text.scrollWidth > availableWidth) || (fitHeight && text.scrollHeight > availableHeight);
      while (fontSize > minSize && overflows()) {
        fontSize -= 1;
        text.style.fontSize = `${fontSize}px`;
      }
      const wraps = allowWrap && widthFit && text.scrollWidth > availableWidth;
      if (wraps) {
        text.style.width = `${availableWidth}px`;
        text.style.whiteSpace = "normal";
        // A label which reaches the minimum single-line size may need a natural
        // second line. Fit the resulting block to the available card-face height.
        while (fontSize > minSize && fitHeight && text.scrollHeight > availableHeight) {
          fontSize -= 1;
          text.style.fontSize = `${fontSize}px`;
        }
      } else {
        text.style.width = "";
        text.style.whiteSpace = "nowrap";
      }
      setFit((current) => current.fontSize === fontSize && current.wraps === wraps ? current : { fontSize, wraps });
    };

    let cancelled = false;
    const frame = requestAnimationFrame(measure);
    void document.fonts?.ready?.then(() => {
      if (!cancelled) measure();
    });
    window.addEventListener("resize", measure);
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    observer?.observe(container);
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", measure);
      observer?.disconnect();
    };
  }, [allowWrap, contentKey, fitHeight, maxSize, minSize, widthFit]);

  return (
    <span
      ref={textRef}
      className={`auto-fit-text ${fit.wraps && allowWrap ? "auto-fit-text-wrap" : ""} ${allowWrap ? "" : "auto-fit-text-nowrap"} ${className}`.trim()}
      style={{ fontSize: `${fit.fontSize}px` }}
    >
      {children}
    </span>
  );
}

function SafePinyinText({
  text,
  className = "",
  maxFontSize,
  minFontSize,
  widthFit = true,
  heightFit = true,
  toneSafe = true,
}: {
  text: string;
  className?: string;
  maxFontSize: number;
  minFontSize: number;
  widthFit?: boolean;
  heightFit?: boolean;
  toneSafe?: boolean;
}) {
  const normalizedText = text.normalize("NFC");
  return (
    <AutoFitText
      className={`safe-pinyin-text ${toneSafe ? "safe-pinyin-text--tone-safe" : ""} ${className}`.trim()}
      contentKey={normalizedText}
      maxSize={maxFontSize}
      minSize={minFontSize}
      allowWrap={false}
      widthFit={widthFit}
      fitHeight={heightFit}
    >
      {renderPinyinText(normalizedText)}
    </AutoFitText>
  );
}

function ToneCardContent({
  toneText,
  toneNumber,
  maxSize = 66,
  minSize = 48,
}: {
  toneText: string;
  toneNumber: React.ReactNode;
  maxSize?: number;
  minSize?: number;
}) {
  const normalizedTone = toneText.normalize("NFC");
  return (
    <>
      <span className="tone-card__glyph-zone">
        <SafePinyinText
          className="tone-card__pinyin"
          text={normalizedTone}
          maxFontSize={maxSize}
          minFontSize={minSize}
        />
      </span>
      <span className="tone-card__number">{toneNumber}</span>
    </>
  );
}

function FitCardTitle({ children, contentKey }: { children: React.ReactNode; contentKey: string }) {
  return (
    <span className="final-category-title-area">
      <AutoFitText className="final-category-title" contentKey={contentKey} maxSize={28} minSize={20}>
        {children}
      </AutoFitText>
    </span>
  );
}

type TonePoint = { x: number; y: number };

function linePoint(start: TonePoint, end: TonePoint, progress: number): TonePoint {
  return {
    x: start.x + (end.x - start.x) * progress,
    y: start.y + (end.y - start.y) * progress,
  };
}

function cubicPoint(start: TonePoint, controlA: TonePoint, controlB: TonePoint, end: TonePoint, progress: number): TonePoint {
  const remaining = 1 - progress;
  return {
    x: remaining ** 3 * start.x
      + 3 * remaining ** 2 * progress * controlA.x
      + 3 * remaining * progress ** 2 * controlB.x
      + progress ** 3 * end.x,
    y: remaining ** 3 * start.y
      + 3 * remaining ** 2 * progress * controlA.y
      + 3 * remaining * progress ** 2 * controlB.y
      + progress ** 3 * end.y,
  };
}

function tonePointAt(tone: number, progress: number): TonePoint {
  const clamped = Math.max(0, Math.min(1, progress));
  if (tone === 1) return linePoint({ x: 160, y: 82 }, { x: 606, y: 82 }, clamped);
  if (tone === 2) return linePoint({ x: 160, y: 250 }, { x: 606, y: 82 }, clamped);
  if (tone === 4) return linePoint({ x: 160, y: 82 }, { x: 606, y: 418 }, clamped);

  const firstShare = 0.52;
  if (clamped <= firstShare) {
    return cubicPoint(
      { x: 160, y: 334 },
      { x: 270, y: 392 },
      { x: 335, y: 440 },
      { x: 390, y: 418 },
      clamped / firstShare,
    );
  }
  return cubicPoint(
    { x: 390, y: 418 },
    { x: 468, y: 385 },
    { x: 530, y: 250 },
    { x: 606, y: 166 },
    (clamped - firstShare) / (1 - firstShare),
  );
}

const toneLessonCopy: Record<Language, {
  levels: string[];
  names: string[];
  descriptions: string[];
  hints: string[];
  methods: string[];
  playSequence: string;
  playing: string;
}> = {
  zh: {
    levels: ["高音", "中高音", "中音", "中低音", "低音"],
    names: ["第一声", "第二声", "第三声", "第四声"],
    descriptions: ["高而平", "从中到高，往上扬", "先低下去，再往上", "从高到低，快速下降"],
    hints: ["", "", "", ""],
    methods: ["", "", "", ""],
    playSequence: "顺序播放",
    playing: "播放中",
  },
  ko: {
    levels: ["고음", "중고음", "중음", "중저음", "저음"],
    names: ["1성", "2성", "3성", "4성"],
    descriptions: ["높고 평평하게", "중간에서 높게 올려요", "먼저 내려갔다가 다시 올라가요", "높은 곳에서 낮게 빠르게 내려가요"],
    hints: ["야호~", "뭐?", "어…? / 음…?", "야! / 아니!"],
    methods: [
      "높은 음을 조금 길게 내요.",
      "의문문처럼 끝을 올려요.",
      "내려갔다가 다시 올라가는 느낌으로 내요.",
      "짧고 빠르게 아래로 내려요.",
    ],
    playSequence: "차례로 보기",
    playing: "재생 중",
  },
  en: {
    levels: ["High", "Mid-high", "Mid", "Mid-low", "Low"],
    names: ["1st tone", "2nd tone", "3rd tone", "4th tone"],
    descriptions: ["High and level", "Rise from mid to high", "Dip first, then rise", "Drop quickly from high to low"],
    hints: ["ahhh……", "What?", "Well……", "No!"],
    methods: [
      "Hold it high and a little longer.",
      "Raise your voice like a question.",
      "Let it fall, then rise.",
      "Keep it short and drop quickly.",
    ],
    playSequence: "Play in order",
    playing: "Playing",
  },
};

const SUPABASE_URL = "https://afqefjnmkhscmenuqvqb.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_ZGSigYCZdMwpD0wqTm70kQ_5U7hP9sW";

const copy = {
  zh: {
    appName: "汉语拼音在线学习",
    brand: "Chinese PINYIN with ease",
    learn: "拼音学习",
    practice: "拼音练习",
    progress: "总体学习进度",
    signIn: "登录",
    signOut: "退出",
    learnedLabel: "已学习 / 总数量",
    speak: "播放发音",
    learned: "标记已学",
    completed: "已学",
    initials: "声母",
    finals: "韵母",
    overall: "整体认读",
    spellingSingle: "单韵母",
    spellingCompound: "复韵母",
    rules: "拼音规则",
    knowIntro: "拼音构成",
    toneIntro: "声调!!!",
    chineseSyllables: "汉语音节",
    toneMatter: "Tones matter!",
    helloMeaning: "打招呼用语",
    tapHao: "点击“好”看看拼音怎么组成",
    pinyinParts: "拼音由三个部分组成",
    initialPart: "声母",
    finalPart: "韵母",
    tonePart: "声调",
    combineParts: "合起来",
    back: "返回",
    replay: "再看一次",
    pinyinWhole: "拼音",
    completePinyin: "声母 + 韵母 + 声调，合在一起才是完整的拼音。",
    spellLab: "拼读实验台",
    spellHint: "选择一个声母和一个韵母，合成音节，再练习四个声调。",
    chooseInitial: "选声母",
    chooseFinal: "选韵母",
    validSyllable: "可以拼读",
    invalidSyllable: "这个组合不成普通话音节",
    spellPending: "请选择一个声母和一个韵母",
    spellRare: "非常用音节",
    spellRareHint: "这个组合不在基础拼读练习中。",
    spellCorrection: "试试正确的韵母",
    spellAudioUnavailable: "暂未收录录音",
    syllableTable: "拼音音节表",
    syllableAxis: "韵母 / 声母",
    finalCategories: "韵母",
    specialFinals: "特殊韵母",
    nasalFinals: "鼻韵母",
    spellingHint: "点击一个韵母，出现四个声调的拼音图卡和对应音频。",
    chooseFinalCategory: "请选择一个类别",
    account: "学习账号",
    email: "邮箱",
    password: "密码",
    createAccount: "注册",
    loginAction: "登录",
    localBoard: "本机榜",
    databaseReady: "Supabase 已配置，建表后可同步账号、进度和排行榜。",
    toneChallenge: "音译名声调挑战",
    numberChallenge: "数字挑战",
    typingGame: "拼音打字",
    listeningGame: "辨音练习",
    tongueTwister: "绕口令",
    conversation: "对话",
    checkAnswer: "检查答案",
    correct: "答对了",
    wrong: "再试一次",
    time: "用时",
    errors: "错误",
    accuracy: "正确率",
    gridSize: "方格",
    mode: "模式",
    guest: "游客模式",
  },
  ko: {
    appName: "중국어 병음 온라인 학습",
    brand: "Chinese PINYIN with ease",
    learn: "병음 학습",
    practice: "병음 연습",
    progress: "전체 학습 진도",
    signIn: "로그인",
    signOut: "로그아웃",
    learnedLabel: "학습 완료 / 전체",
    speak: "발음 듣기",
    learned: "학습 완료 표시",
    completed: "완료",
    initials: "성모",
    finals: "운모",
    overall: "전체 인식 음절",
    spellingSingle: "단운모",
    spellingCompound: "복운모",
    rules: "병음 규칙",
    knowIntro: "병음의 구성",
    toneIntro: "성조!!!",
    chineseSyllables: "중국어 음절",
    toneMatter: "Tones matter!",
    helloMeaning: "안녕하세요",
    tapHao: "“好”를 눌러 병음 구성을 살펴보세요",
    pinyinParts: "병음은 세 부분으로 이루어져요",
    initialPart: "성모",
    finalPart: "운모",
    tonePart: "성조",
    combineParts: "합치기",
    back: "돌아가기",
    replay: "다시 보기",
    pinyinWhole: "병음",
    completePinyin: "성모 + 운모 + 성조가 합쳐져야 완전한 병음이 됩니다.",
    spellLab: "병음 조합 연습",
    spellHint: "성모와 운모를 선택해 음절을 만들고 네 성조를 연습합니다.",
    chooseInitial: "성모 선택",
    chooseFinal: "운모 선택",
    validSyllable: "읽을 수 있는 음절",
    invalidSyllable: "표준 중국어 음절 조합이 아닙니다",
    spellPending: "성모와 운모를 하나씩 선택하세요",
    spellRare: "드문 음절",
    spellRareHint: "기초 병음 연습에서는 다루지 않습니다.",
    spellCorrection: "알맞은 운모를 골라 보세요",
    spellAudioUnavailable: "녹음이 아직 없습니다",
    syllableTable: "병음 음절표",
    syllableAxis: "운모 / 성모",
    finalCategories: "운모",
    specialFinals: "특수 운모",
    nasalFinals: "비운모",
    spellingHint: "운모를 클릭하면 네 성조의 병음 카드와 해당 음성이 표시됩니다.",
    chooseFinalCategory: "분류를 선택하세요",
    account: "학습 계정",
    email: "이메일",
    password: "비밀번호",
    createAccount: "가입",
    loginAction: "로그인",
    localBoard: "기기 내 순위",
    databaseReady: "Supabase가 연결되었습니다. 테이블 생성 후 계정, 진도, 순위를 동기화할 수 있습니다.",
    toneChallenge: "음역어 성조 챌린지",
    numberChallenge: "숫자 챌린지",
    typingGame: "병음 타이핑",
    listeningGame: "발음 구별",
    tongueTwister: "잰말놀이",
    conversation: "대화",
    checkAnswer: "정답 확인",
    correct: "정답",
    wrong: "다시 시도",
    time: "시간",
    errors: "오답",
    accuracy: "정확도",
    gridSize: "격자",
    mode: "모드",
    guest: "게스트 모드",
  },
  en: {
    appName: "Chinese Pinyin Online",
    brand: "Chinese PINYIN with ease",
    learn: "Pinyin Learning",
    practice: "Pinyin Practice",
    progress: "Overall Progress",
    signIn: "Sign in",
    signOut: "Sign out",
    learnedLabel: "Learned / total",
    speak: "Play sound",
    learned: "Mark learned",
    completed: "Learned",
    initials: "Initials",
    finals: "Finals",
    overall: "Overall Recognition Syllables",
    spellingSingle: "Simple Finals",
    spellingCompound: "Compound Finals",
    rules: "Pinyin Rules",
    knowIntro: "Pinyin Structure",
    toneIntro: "Tones!!!",
    chineseSyllables: "Chinese Syllables",
    toneMatter: "Tones matter!",
    helloMeaning: "Hello",
    tapHao: "Tap “好” to see how pinyin is built",
    pinyinParts: "Pinyin has three parts",
    initialPart: "Initial",
    finalPart: "Final",
    tonePart: "Tone",
    combineParts: "Combine",
    back: "Back",
    replay: "Replay",
    pinyinWhole: "Pinyin",
    completePinyin: "Initial + final + tone work together to make a complete pinyin syllable.",
    spellLab: "Pinyin Builder",
    spellHint: "Choose an initial and a final, build a syllable, then practice the four tones.",
    chooseInitial: "Choose Initial",
    chooseFinal: "Choose Final",
    validSyllable: "Valid syllable",
    invalidSyllable: "Not a Mandarin syllable",
    spellPending: "Choose an initial and a final",
    spellRare: "Rare syllable",
    spellRareHint: "This combination is outside the core practice set.",
    spellCorrection: "Try the correct final",
    spellAudioUnavailable: "Recording unavailable",
    syllableTable: "Pinyin Syllable Table",
    syllableAxis: "Final / Initial",
    finalCategories: "Finals",
    specialFinals: "Special Finals",
    nasalFinals: "Nasal Finals",
    spellingHint: "Click a final to show four tone cards with matching audio.",
    chooseFinalCategory: "Choose a category",
    account: "Learning Account",
    email: "Email",
    password: "Password",
    createAccount: "Create account",
    loginAction: "Sign in",
    localBoard: "Local board",
    databaseReady: "Supabase is configured. Accounts, progress, and leaderboards can sync after tables are created.",
    toneChallenge: "Loanword tone challenge",
    numberChallenge: "Number challenge",
    typingGame: "Pinyin typing",
    listeningGame: "Listening pairs",
    tongueTwister: "Tongue twisters",
    conversation: "Dialogues",
    checkAnswer: "Check",
    correct: "Correct",
    wrong: "Try again",
    time: "Time",
    errors: "Errors",
    accuracy: "Accuracy",
    gridSize: "Grid",
    mode: "Mode",
    guest: "Guest mode",
  },
};

const initialRows = [
  ["b", "p", "m", "f", "d", "t", "n", "l"],
  ["g", "k", "h", "j", "q", "x"],
  ["zh", "ch", "sh", "r", "z", "c", "s"],
];
const initialSideRows = [["y"], ["w"]];
const initials = [...initialRows.flat(), ...initialSideRows.flat()];

const initialPronunciation: Record<string, { en?: string; ko?: string; note?: string }> = {
  b: { en: 'as in "buddy"', ko: "뽀어" },
  p: { en: 'as in "pun" or "pop"', ko: "포어", note: "use a strong puff of breath" },
  m: { en: 'as in "man"', ko: "모어" },
  f: { en: 'as in "from"' },
  d: { en: 'as in "dung"', ko: "뜨어", note: "no puff of breath" },
  t: { en: 'as in "top"', ko: "트어", note: "use a strong puff of breath" },
  n: { en: 'as in "no"', ko: "느어" },
  l: { en: 'as in "letter"', ko: "르어" },
  g: { en: 'as in "good"', ko: "끄어", note: "no puff of breath" },
  k: { en: 'as in "cop"', ko: "크어", note: "use a strong puff of breath" },
  h: { en: 'as in "hot"', ko: "흐어", note: "slightly more aspirated than in English" },
  j: { ko: "지", note: "no puff of breath" },
  q: { ko: "치" },
  x: { ko: "시", note: "slightly more aspirated than in English" },
  zh: { en: 'as in "judge"' },
  ch: { en: 'as in "church"', note: "use a strong puff of breath" },
  sh: { en: 'as in "shirt"' },
  r: { en: 'as in "run"' },
  z: { en: 'as in "friends"', ko: "쯔" },
  c: { en: 'as in "bits"', ko: "츠" },
  s: { en: 'almost the same as English "s"', ko: "쓰" },
  y: { en: 'as in "yes"', ko: "이" },
  w: { en: 'as in "we"', ko: "우" },
};

const initialExamples: Record<string, InitialExample> = {
  b: { pinyin: "bà ba", word: "爸爸", meaning: { zh: "爸爸", ko: "아빠", en: "dad" }, image: "/assets/initials/b-father.png" },
  p: { pinyin: "pǎo bù", word: "跑步", meaning: { zh: "跑步", ko: "달리기", en: "run" }, image: "/assets/initials/p-run.png" },
  m: { pinyin: "mā ma", word: "妈妈", meaning: { zh: "妈妈", ko: "엄마", en: "mom" }, image: "/assets/initials/m-mother.png" },
  f: { pinyin: "mǐ fàn", word: "米饭", meaning: { zh: "米饭", ko: "밥", en: "rice" }, image: "/assets/initials/f-rice.png" },
  d: { pinyin: "dì di", word: "弟弟", meaning: { zh: "弟弟", ko: "남동생", en: "younger brother" }, image: "/assets/initials/d-younger-brother.png" },
  t: { pinyin: "tā", word: "她 / 他", meaning: { zh: "她 / 他", ko: "그녀 / 그", en: "she / he" }, image: "/assets/initials/t-she-he.png" },
  n: { pinyin: "nǐ hǎo", word: "你好", meaning: { zh: "你好", ko: "안녕하세요", en: "hello" }, image: "/assets/initials/n-hello.png" },
  l: { pinyin: "lèi", word: "累", meaning: { zh: "累", ko: "피곤하다", en: "tired" }, image: "/assets/initials/l-tired.png" },
  g: { pinyin: "gē ge", word: "哥哥", meaning: { zh: "哥哥", ko: "오빠 / 형", en: "older brother" }, image: "/assets/initials/g-older-brother.png" },
  k: { pinyin: "kě", word: "渴", meaning: { zh: "渴", ko: "목마르다", en: "thirsty" }, image: "/assets/initials/k-thirsty.png" },
  h: { pinyin: "hǎo", word: "好", meaning: { zh: "好", ko: "좋다", en: "good" }, image: "/assets/initials/h-good.png" },
  j: { pinyin: "jī", word: "鸡", meaning: { zh: "鸡", ko: "닭", en: "chicken" }, image: "/assets/initials/j-chicken.png" },
  q: { pinyin: "qī", word: "七", meaning: { zh: "七", ko: "칠", en: "seven" }, image: "/assets/initials/q-seven.png" },
  x: { pinyin: "xiè xie", word: "谢谢", meaning: { zh: "谢谢", ko: "고마워요", en: "thanks" }, image: "/assets/initials/x-thanks.png" },
  zh: { pinyin: "zhōng guó", word: "中国", meaning: { zh: "中国", ko: "중국", en: "China" }, image: "/assets/initials/zh-china.png" },
  ch: { pinyin: "chī", word: "吃", meaning: { zh: "吃", ko: "먹다", en: "eat" }, image: "/assets/initials/ch-eat.png" },
  sh: { pinyin: "shí", word: "十", meaning: { zh: "十", ko: "십", en: "ten" }, image: "/assets/initials/sh-ten.png" },
  r: { pinyin: "rè", word: "热", meaning: { zh: "热", ko: "덥다", en: "hot" }, image: "/assets/initials/r-hot.png" },
  z: { pinyin: "zì", word: "字", meaning: { zh: "字", ko: "글자", en: "character" }, image: "/assets/initials/z-character.png" },
  c: { pinyin: "cài", word: "菜", meaning: { zh: "菜", ko: "요리 / 채소", en: "dish / vegetable" }, image: "/assets/initials/c-dish.png" },
  s: { pinyin: "sì", word: "四", meaning: { zh: "四", ko: "사", en: "four" }, image: "/assets/initials/s-four.png" },
  y: { pinyin: "yī", word: "一", meaning: { zh: "一", ko: "일", en: "one" }, image: "/assets/initials/y-one.png" },
  w: { pinyin: "wǔ", word: "五", meaning: { zh: "五", ko: "오", en: "five" }, image: "/assets/initials/w-five.png" },
};

const initialMnemonicArt: Partial<Record<string, { src: string; alt: string; position: string }>> = {
  p: { src: "/assets/initial-memory/sheet-2.png", alt: "跑步图像提示", position: "33% 17%" },
  f: { src: "/assets/initial-memory/sheet-2.png", alt: "米饭图像提示", position: "46% 83%" },
  q: { src: "/assets/initial-memory/sheet-3.png", alt: "七图像提示", position: "3% 86%" },
  x: { src: "/assets/initial-memory/sheet-3.png", alt: "谢谢图像提示", position: "37% 75%" },
  zh: { src: "/assets/initial-memory/sheet-3.png", alt: "中国图像提示", position: "60% 79%" },
  sh: { src: "/assets/initial-memory/sheet-4.png", alt: "十图像提示", position: "11% 17%" },
  s: { src: "/assets/initial-memory/sheet-4.png", alt: "四图像提示", position: "51% 80%" },
  y: { src: "/assets/initial-memory/sheet-4.png", alt: "一图像提示", position: "91% 17%" },
  w: { src: "/assets/initial-memory/sheet-4.png", alt: "五图像提示", position: "88% 80%" },
};
const languagePack = {
  initials: {
    rows: initialRows,
    sideRows: initialSideRows,
    items: initials,
    pronunciation: initialPronunciation,
    examples: initialExamples,
  },
  finals: {
    simple: ["a", "o", "e", "i", "u", "ü"],
    compound: ["ai", "ei", "ui", "ao", "ou", "iu", "ie", "üe"],
    special: ["er"],
    frontNasal: ["an", "en", "in", "un", "ün"],
    backNasal: ["ang", "eng", "ing", "ong"],
    triple: ["ia", "iao", "ian", "iang", "iong", "ua", "uo", "uai", "uan", "uang", "üe", "üan"],
  },
  specialReadings: ["zhi", "chi", "shi", "ri", "zi", "ci", "si", "yi", "wu", "yu", "ye", "yue", "yuan", "yin", "yun", "ying"],
} as const;

const simpleFinals = [...languagePack.finals.simple];
const compoundFinals = [...languagePack.finals.compound];
const specialFinals = [...languagePack.finals.special];
const frontNasalFinals = [...languagePack.finals.frontNasal];
const backNasalFinals = [...languagePack.finals.backNasal];
const tripleFinals = [...languagePack.finals.triple];
const nasalFinals = [...frontNasalFinals, ...backNasalFinals];
const overallSyllables = [...languagePack.specialReadings];
const overallGroups = [
  {
    key: "tongue",
    rows: ["zhi chi shi ri".split(" "), "zi ci si".split(" ")],
  },
  {
    key: "yiwu",
    rows: ["yi wu yu".split(" "), "ye yue yuan".split(" "), "yin yun ying".split(" ")],
  },
];

const finalCategoryData: Record<FinalCategoryKey, string[]> = {
  simple: simpleFinals,
  compound: compoundFinals,
  special: specialFinals,
  frontNasal: frontNasalFinals,
  backNasal: backNasalFinals,
  triple: tripleFinals,
};

const finalOverviewRows: Record<FinalCategoryKey, readonly (readonly string[])[]> = {
  simple: [["a", "o", "e", "i", "u", "ü"]],
  compound: [["ai", "ei", "ui", "ao"], ["ou", "iu", "ie", "üe"]],
  special: [["er"]],
  frontNasal: [["an", "en", "in"], ["un", "ün"]],
  backNasal: [["ang", "eng"], ["ing", "ong"]],
  triple: [["ia", "iao", "ian", "iang", "iong"], ["ua", "uo", "uai", "uan", "uang"], ["üe", "üan"]],
};

const toneForms: Record<string, string[]> = {
  a: ["ā", "á", "ǎ", "à"],
  o: ["ō", "ó", "ǒ", "ò"],
  e: ["ē", "é", "ě", "è"],
  i: ["ī", "í", "ǐ", "ì"],
  u: ["ū", "ú", "ǔ", "ù"],
  ü: ["ǖ", "ǘ", "ǚ", "ǜ"],
  ai: ["āi", "ái", "ǎi", "ài"],
  ei: ["ēi", "éi", "ěi", "èi"],
  ui: ["uī", "uí", "uǐ", "uì"],
  ao: ["āo", "áo", "ǎo", "ào"],
  ou: ["ōu", "óu", "ǒu", "òu"],
  iu: ["iū", "iú", "iǔ", "iù"],
  ie: ["iē", "ié", "iě", "iè"],
  üe: ["üē", "üé", "üě", "üè"],
  er: ["ēr", "ér", "ěr", "èr"],
  an: ["ān", "án", "ǎn", "àn"],
  en: ["ēn", "én", "ěn", "èn"],
  in: ["īn", "ín", "ǐn", "ìn"],
  un: ["ūn", "ún", "ǔn", "ùn"],
  ün: ["ǖn", "ǘn", "ǚn", "ǜn"],
  ang: ["āng", "áng", "ǎng", "àng"],
  eng: ["ēng", "éng", "ěng", "èng"],
  ing: ["īng", "íng", "ǐng", "ìng"],
  ong: ["ōng", "óng", "ǒng", "òng"],
  zhi: ["zhī", "zhí", "zhǐ", "zhì"],
  chi: ["chī", "chí", "chǐ", "chì"],
  shi: ["shī", "shí", "shǐ", "shì"],
  ri: ["rī", "rí", "rǐ", "rì"],
  zi: ["zī", "zí", "zǐ", "zì"],
  ci: ["cī", "cí", "cǐ", "cì"],
  si: ["sī", "sí", "sǐ", "sì"],
  yi: ["yī", "yí", "yǐ", "yì"],
  wu: ["wū", "wú", "wǔ", "wù"],
  yu: ["yū", "yú", "yǔ", "yù"],
  ye: ["yē", "yé", "yě", "yè"],
  yue: ["yuē", "yué", "yuě", "yuè"],
  yuan: ["yuān", "yuán", "yuǎn", "yuàn"],
  yin: ["yīn", "yín", "yǐn", "yìn"],
  yun: ["yūn", "yún", "yǔn", "yùn"],
  ying: ["yīng", "yíng", "yǐng", "yìng"],
};


const spellFinals = syllableRows.map((row) => ({ final: row.final, group: row.group }));
type SpellSyllableStatus = "common" | "rare";
type SpellSyllable = { syllable: string; status: SpellSyllableStatus };
type SpellResultStatus = "pending" | SpellSyllableStatus | "invalid";

const rareSpellCombinations = new Set(["zh+ei", "ch+ua", "r+ua"]);
const spellFinalCorrections: Record<string, string> = {
  "j+ong": "iong",
  "q+ong": "iong",
  "x+ong": "iong",
};

// This is the course's static pronunciation matrix. Every visible result is a listed entry.
const initialFinalMatrix: Record<string, Record<string, SpellSyllable>> = Object.fromEntries(
  syllableInitials.map((initial) => [
    initial,
    Object.fromEntries(
      syllableRows.flatMap((row) => {
        const syllable = row.cells[initial];
        if (!syllable) return [];
        const key = `${initial}+${row.final}`;
        return [[row.final, { syllable, status: rareSpellCombinations.has(key) ? "rare" : "common" }]];
      }),
    ),
  ]),
);

function getSpellSyllable(initial: string, final: string) {
  return initialFinalMatrix[initial]?.[final];
}

function getSpellResultStatus(initial: string, final: string): SpellResultStatus {
  if (!initial || !final) return "pending";
  return getSpellSyllable(initial, final)?.status ?? "invalid";
}

const syllableGroupLabels: Record<Language, Record<SyllableGroupKey, string>> = {
  zh: {
    single: "单韵母",
    compound: "复韵母",
    frontNasal: "前鼻韵母",
    backNasal: "后鼻韵母",
    triple: "三拼音节韵母",
  },
  ko: {
    single: "단운모",
    compound: "복운모",
    frontNasal: "전비음 운모",
    backNasal: "후비음 운모",
    triple: "삼중 결합 운모",
  },
  en: {
    single: "Simple Finals",
    compound: "Compound Finals",
    frontNasal: "Front Nasal Finals",
    backNasal: "Back Nasal Finals",
    triple: "Three-Part Finals",
  },
};

type RuleDetail = {
  id: "i-y" | "u-w" | "umlaut" | "tone-mark" | "third-tone";
  title: string;
  body: string;
  examples?: string[];
};

type RuleId = RuleDetail["id"];
type RuleCheck = {
  id: string;
  prompt: Record<Language, string>;
  options: string[];
  correct: string;
  correctFeedback?: Record<Language, string>;
};
type RuleCheckResult = { answer: string; correct: boolean };

const ruleCopy: Record<Language, RuleDetail[]> = {
  zh: [
    { id: "i-y", title: "i → y", body: "i 开头的韵母前没有声母时，根据拼音规则改写为 y 开头。" },
    { id: "u-w", title: "u → w", body: "u 开头的韵母前没有声母时，改写为 w 开头。" },
    { id: "umlaut", title: "ü", body: "ü 单独成音节时写作 yu；和 j、q、x、y 相拼时，ü 上两点省略。" },
    { id: "tone-mark", title: "声调标记", body: "有 a 标 a；没有 a 找 o / e；i、u 并列时标在后一个韵母；轻声不标调。", examples: ["duō", "yào", "shuǐ", "liù"] },
    { id: "third-tone", title: "三声连读", body: "两个三声相连时，前一个三声通常读成接近二声。", examples: ["nǐ hǎo", "→ ní hǎo"] },
  ],
  ko: [
    { id: "i-y", title: "i → y", body: "성모 없이 i로 시작하는 운모는 y로 시작하도록 씁니다." },
    { id: "u-w", title: "u → w", body: "성모 없이 u로 시작하는 운모는 w로 시작하도록 씁니다." },
    { id: "umlaut", title: "ü", body: "ü가 단독 음절이면 yu로 쓰며, j·q·x·y 뒤에서는 ü의 점을 생략합니다." },
    { id: "tone-mark", title: "성조 표기", body: "a에 먼저 표기하고, a가 없으면 o/e에 씁니다. i와 u는 뒤 모음에 표기하며 경성은 표시하지 않습니다.", examples: ["duō", "yào", "shuǐ", "liù"] },
    { id: "third-tone", title: "3성 연속", body: "3성이 두 개 이어지면 앞의 3성은 보통 2성에 가깝게 읽습니다.", examples: ["nǐ hǎo", "→ ní hǎo"] },
  ],
  en: [
    { id: "i-y", title: "i → y", body: "With no initial before an i final, write it with y at the start." },
    { id: "u-w", title: "u → w", body: "With no initial before a u final, write it with w at the start." },
    { id: "umlaut", title: "ü", body: "Write ü as yu alone. After j, q, x, or y, omit the two dots." },
    { id: "tone-mark", title: "Tone marks", body: "Mark a first; without a, mark o/e. With i and u together, mark the later vowel. Neutral tone has no mark.", examples: ["duō", "yào", "shuǐ", "liù"] },
    { id: "third-tone", title: "Two third tones", body: "With two third tones together, the first is usually pronounced close to Tone 2.", examples: ["nǐ hǎo", "→ ní hǎo"] },
  ],
};

function spellingRuleChecks(ruleId: PinyinSpellingRuleId): RuleCheck[] {
  return pinyinSpellingRules[ruleId].quizItems.map((item) => ({
    id: item.id,
    prompt: localized(`${item.input} → ?`, `${item.input} → ?`, `${item.input} → ?`),
    options: [...item.options],
    correct: item.correct,
  }));
}

function ruleExamples(rule: RuleDetail): string[] {
  if (isPinyinSpellingRuleId(rule.id)) {
    return pinyinSpellingRules[rule.id].examples.map(formatPinyinSpellingExample);
  }
  return rule.examples ?? [];
}

const ruleChecks: Record<RuleId, RuleCheck[]> = {
  "i-y": spellingRuleChecks("i-y"),
  "u-w": spellingRuleChecks("u-w"),
  umlaut: spellingRuleChecks("umlaut"),
  "tone-mark": [
    { id: "tone-mark-shui", prompt: localized("shui + 3声 → ?", "shui + 3성 → ?", "shui + Tone 3 → ?"), options: ["shuǐ", "shǔi", "shùi"], correct: "shuǐ" },
    { id: "tone-mark-liu", prompt: localized("liu + 4声 → ?", "liu + 4성 → ?", "liu + Tone 4 → ?"), options: ["liù", "lìu", "lǐu"], correct: "liù" },
    { id: "tone-mark-duo", prompt: localized("duo + 1声 → ?", "duo + 1성 → ?", "duo + Tone 1 → ?"), options: ["duō", "dúo", "dūo"], correct: "duō" },
  ],
  "third-tone": [
    {
      id: "third-tone-ni-hao",
      prompt: localized("nǐ hǎo 实际读音更接近哪一个？", "nǐ hǎo 실제 발음은 어느 것에 더 가까울까요?", "Which pronunciation is nǐ hǎo closer to?"),
      options: ["ní hǎo", "nǐ hǎo", "nì hǎo"],
      correct: "ní hǎo",
      correctFeedback: localized("两个三声相连时，前一个三声通常读得接近二声。", "두 3성이 이어지면 앞의 3성은 보통 2성에 가깝게 읽습니다.", "With two third tones, the first is usually pronounced close to Tone 2."),
    },
  ],
};

const miniRuleCheckUi: Record<Language, { title: string; correct: string; wrong: string; another: string }> = {
  zh: { title: "快速检查", correct: "✓ 答对了！", wrong: "再想一想", another: "换一题 →" },
  ko: { title: "간단 연습", correct: "✓ 정답!", wrong: "다시 생각해 보세요", another: "다른 문제 →" },
  en: { title: "Quick check", correct: "✓ Correct!", wrong: "Try again", another: "Another question →" },
};

const loanwordItems: Array<{
  id: string;
  zh: string;
  pinyin: string;
  audio: string;
  image: string;
  levels: Partial<Record<LoanwordAudience, LoanwordLevel>>;
  meaning: Record<Language, string>;
}> = [
  { id: "pikachu", zh: "皮卡丘", pinyin: "Píkǎqiū", audio: "/audio/loanwords/pikachu.mp3", image: "/assets/loanwords/cutouts/pikachu.png", levels: { kids: 1 }, meaning: localized("皮卡丘", "피카츄", "Pikachu") },
  { id: "mario", zh: "马里奥", pinyin: "Mǎlǐ'ào", audio: "/audio/loanwords/mario.mp3", image: "/assets/loanwords/cutouts/mario.png", levels: { kids: 2, adult: 1 }, meaning: localized("马里奥", "마리오", "Mario") },
  { id: "conan", zh: "柯南", pinyin: "Kē'nán", audio: "/audio/loanwords/conan-bgm.mp3", image: "/assets/loanwords/cutouts/conan.png", levels: { kids: 1, adult: 1 }, meaning: localized("柯南", "코난", "Conan") },
  { id: "elsa", zh: "艾莎公主", pinyin: "Àishā Gōngzhǔ", audio: "/audio/loanwords/elsa-princess.mp3", image: "/assets/loanwords/cutouts/elsa.png", levels: { kids: 1 }, meaning: localized("艾莎公主", "엘사 공주", "Princess Elsa") },
  { id: "disney", zh: "迪士尼", pinyin: "Díshìní", audio: "/audio/loanwords/disney-intro.mp3", image: "/assets/loanwords/cutouts/disney.png", levels: { kids: 2, adult: 1 }, meaning: localized("迪士尼", "디즈니", "Disney") },
  { id: "doraemon", zh: "哆啦A梦", pinyin: "Duōlā A Mèng", audio: "/audio/loanwords/doraemon.mp3", image: "/assets/loanwords/cutouts/doraemon.png", levels: { kids: 2 }, meaning: localized("哆啦A梦", "도라에몽", "Doraemon") },
  { id: "harry-potter", zh: "哈利·波特", pinyin: "Hālì Bōtè", audio: "/audio/loanwords/harry-potter.mp3", image: "/assets/loanwords/cutouts/harry-potter.png", levels: { kids: 3, adult: 2 }, meaning: localized("哈利·波特", "해리 포터", "Harry Potter") },
  { id: "judy-nick", zh: "朱迪 & 尼克", pinyin: "Zhūdí & Níkè", audio: "/audio/loanwords/judy-nick.mp3", image: "/assets/loanwords/cutouts/judy-nick.png", levels: { kids: 3 }, meaning: localized("朱迪 & 尼克", "주디 & 닉", "Judy & Nick") },
  { id: "mgm", zh: "米高梅", pinyin: "Mǐgāoméi", audio: "/audio/loanwords/mgm-lion-intro.mp3", image: "/assets/loanwords/cutouts/mgm.png", levels: { adult: 3 }, meaning: localized("米高梅", "MGM", "MGM") },
  { id: "fox", zh: "福克斯", pinyin: "Fúkèsī", audio: "/audio/loanwords/fox-intro.mp3", image: "/assets/loanwords/cutouts/fox.png", levels: { adult: 3 }, meaning: localized("福克斯", "폭스", "Fox") },
  { id: "titanic", zh: "泰坦尼克号", pinyin: "Tàitǎnníkèhào", audio: "/audio/loanwords/titanic.mp3", image: "/assets/loanwords/cutouts/titanic.png", levels: { adult: 3 }, meaning: localized("泰坦尼克号", "타이타닉", "Titanic") },
  { id: "jurassic-park", zh: "侏罗纪公园", pinyin: "Zhūluójì Gōngyuán", audio: "/audio/loanwords/jurassic-park.mp3", image: "/assets/loanwords/cutouts/jurassic-park.png", levels: { adult: 2 }, meaning: localized("侏罗纪公园", "쥬라기 공원", "Jurassic Park") },
];

const loanwordPinyinLines: Partial<Record<(typeof loanwordItems)[number]["id"], string[]>> = {
  titanic: ["Tàitǎnní", "kèhào"],
  "jurassic-park": ["Zhūluójì", "Gōngyuán"],
  "judy-nick": ["Zhūdí & Níkè"],
};

const numberWords = [
  ["1", "一", "yī"], ["2", "二", "èr"], ["3", "三", "sān"], ["4", "四", "sì"], ["5", "五", "wǔ"],
  ["6", "六", "liù"], ["7", "七", "qī"], ["8", "八", "bā"], ["9", "九", "jiǔ"], ["10", "十", "shí"],
  ["11", "十一", "shíyī"], ["12", "十二", "shíèr"], ["13", "十三", "shísān"], ["14", "十四", "shísì"],
  ["15", "十五", "shíwǔ"], ["16", "十六", "shíliù"], ["17", "十七", "shíqī"], ["18", "十八", "shíbā"],
  ["19", "十九", "shíjiǔ"], ["20", "二十", "èrshí"], ["21", "二十一", "èrshíyī"], ["22", "二十二", "èrshíèr"],
  ["23", "二十三", "èrshísān"], ["24", "二十四", "èrshísì"], ["25", "二十五", "èrshíwǔ"],
];

function localized(zh: string, ko: string, en: string): Record<Language, string> {
  return { zh, ko, en };
}

function ruleExampleSound(example: string): string {
  return example.includes("→") ? example.split("→").pop()?.trim() || example : example;
}

function ruleExampleSpeech(example: string): string {
  const sound = ruleExampleSound(example);
  return sound === "nǐ hǎo" || sound === "ní hǎo" ? "你好" : sound;
}

function ruleExampleAudio(example: string): string | undefined {
  const source = example.includes("→") ? example.split("→")[0]?.trim() : undefined;
  if (source === "ie") return finalRecordingPath(source);

  const speech = ruleExampleSpeech(example);
  return manualRecordingPath(speech) ?? pinyinRecordingPath(ruleExampleSound(example));
}

function speakingItem(
  word: string,
  pinyin: string,
  icon: string,
  meaningKo: string,
  meaningEn: string,
  sentenceZh: string,
  sentencePinyin: string,
  sentenceKo: string,
  sentenceEn: string,
  options: Pick<SpeakingItem, "group" | "dialogueGroup" | "audioPinyin" | "pinyinSyllables"> = {},
): SpeakingItem {
  const sentenceWithStop = /[。！？]$/.test(sentenceZh) ? sentenceZh : `${sentenceZh}。`;
  const pinyinWithStop = /[.!?]$/.test(sentencePinyin) ? sentencePinyin : `${sentencePinyin}.`;
  return {
    word,
    pinyin,
    icon,
    meaning: localized(word, meaningKo, meaningEn),
    ...options,
    audioPinyin: options.audioPinyin ?? pinyin,
    sentence: {
      zh: sentenceWithStop,
      pinyin: pinyinWithStop,
      audioPinyin: options.audioPinyin ?? sentencePinyin,
      meaning: localized(sentenceWithStop, sentenceKo, sentenceEn),
    },
  };
}

function renderSpeakingPinyin(item: SpeakingItem) {
  if (!item.pinyinSyllables?.length) return renderPinyinText(item.pinyin);

  return (
    <span className="speaking-pinyin-syllables">
      {item.pinyinSyllables.map((syllable, index) => {
        const isCapitalFourthToneA = index === 0 && syllable.startsWith("à");
        return (
          <span className="speaking-pinyin-syllable" key={`${syllable}-${index}`}>
            {isCapitalFourthToneA ? (
              <>
                <PinyinCapitalFourthToneA />
                {renderPinyinText(syllable.slice(1))}
              </>
            ) : renderPinyinText(syllable)}
          </span>
        );
      })}
    </span>
  );
}

const speakingNumberData = [
  ["1", "一", "yī", "하나", "one", "一", "Wǒ yí suì le"],
  ["2", "二", "èr", "둘", "two", "两", "Wǒ liǎng suì le"],
  ["3", "三", "sān", "셋", "three", "三", "Wǒ sān suì le"],
  ["4", "四", "sì", "넷", "four", "四", "Wǒ sì suì le"],
  ["5", "五", "wǔ", "다섯", "five", "五", "Wǒ wǔ suì le"],
  ["6", "六", "liù", "여섯", "six", "六", "Wǒ liù suì le"],
  ["7", "七", "qī", "일곱", "seven", "七", "Wǒ qī suì le"],
  ["8", "八", "bā", "여덟", "eight", "八", "Wǒ bā suì le"],
  ["9", "九", "jiǔ", "아홉", "nine", "九", "Wǒ jiǔ suì le"],
  ["10", "十", "shí", "열", "ten", "十", "Wǒ shí suì le"],
  ["11", "十一", "shíyī", "열하나", "eleven", "十一", "Wǒ shíyī suì le"],
  ["20", "二十", "èrshí", "스물", "twenty", "二十", "Wǒ èrshí suì le"],
  ["30", "三十", "sānshí", "서른", "thirty", "三十", "Wǒ sānshí suì le"],
  ["23", "二十三", "èrshísān", "스물셋", "twenty-three", "二十三", "Wǒ èrshísān suì le"],
  ["34", "三十四", "sānshísì", "서른넷", "thirty-four", "三十四", "Wǒ sānshísì suì le"],
  ["45", "四十五", "sìshíwǔ", "마흔다섯", "forty-five", "四十五", "Wǒ sìshíwǔ suì le"],
  ["56", "五十六", "wǔshíliù", "쉰여섯", "fifty-six", "五十六", "Wǒ wǔshíliù suì le"],
  ["67", "六十七", "liùshíqī", "예순일곱", "sixty-seven", "六十七", "Wǒ liùshíqī suì le"],
  ["78", "七十八", "qīshíbā", "일흔여덟", "seventy-eight", "七十八", "Wǒ qīshíbā suì le"],
  ["89", "八十九", "bāshíjiǔ", "여든아홉", "eighty-nine", "八十九", "Wǒ bāshíjiǔ suì le"],
] as const;

const speakingNumberItems: SpeakingItem[] = speakingNumberData.map(([number, word, pinyin, meaningKo, meaningEn, ageWord, agePinyin]) => ({
  word,
  pinyin,
  icon: number,
  meaning: localized(word, meaningKo, meaningEn),
  sentence: {
    zh: `我${ageWord}岁了。`,
    pinyin: `${agePinyin}.`,
    meaning: localized(`我${ageWord}岁了。`, `저는 ${number}살이에요.`, `I am ${number} years old.`),
  },
}));

const speakingTopics: SpeakingTopic[] = [
  {
    key: "numbers",
    icon: "123",
    label: localized("数字", "숫자", "Numbers"),
    items: speakingNumberItems,
    patterns: [
      { zh: "我 {{slot}} 岁了。", pinyin: "Wǒ {{slot}} suì le.", meaning: localized("我[年龄]岁了。", "저는 [나이]살이에요.", "I am [age] years old."), slot: { id: "age", kind: "age", token: "{{slot}}", label: "年龄", pinyinLabel: "niánlíng" } },
    ],
  },
  {
    key: "countries",
    icon: "🌏",
    label: localized("国家", "나라", "Countries"),
    items: [
      speakingItem("中国", "Zhōngguó", "🇨🇳", "중국", "China", "我是中国人。", "Wǒ shì Zhōngguó rén.", "저는 중국 사람이에요.", "I am Chinese."),
      speakingItem("韩国", "Hánguó", "🇰🇷", "한국", "Korea", "我是韩国人。", "Wǒ shì Hánguó rén.", "저는 한국 사람이에요.", "I am Korean."),
      speakingItem("日本", "Rìběn", "🇯🇵", "일본", "Japan", "我是日本人。", "Wǒ shì Rìběn rén.", "저는 일본 사람이에요.", "I am Japanese."),
      speakingItem("美国", "Měiguó", "🇺🇸", "미국", "the United States", "我是美国人。", "Wǒ shì Měiguó rén.", "저는 미국 사람이에요.", "I am American."),
      speakingItem("法国", "Fǎguó", "🇫🇷", "프랑스", "France", "我是法国人。", "Wǒ shì Fǎguó rén.", "저는 프랑스 사람이에요.", "I am French."),
      speakingItem("德国", "Déguó", "🇩🇪", "독일", "Germany", "我是德国人。", "Wǒ shì Déguó rén.", "저는 독일 사람이에요.", "I am German."),
      speakingItem("意大利", "Yìdàlì", "🇮🇹", "이탈리아", "Italy", "我是意大利人。", "Wǒ shì Yìdàlì rén.", "저는 이탈리아 사람이에요.", "I am Italian."),
      speakingItem("泰国", "Tàiguó", "🇹🇭", "태국", "Thailand", "我是泰国人。", "Wǒ shì Tàiguó rén.", "저는 태국 사람이에요.", "I am Thai."),
      speakingItem("越南", "Yuènán", "🇻🇳", "베트남", "Vietnam", "我是越南人。", "Wǒ shì Yuènán rén.", "저는 베트남 사람이에요.", "I am Vietnamese."),
      speakingItem("澳大利亚", "Àodàlìyà", "🇦🇺", "호주", "Australia", "我是澳大利亚人。", "Wǒ shì Àodàlìyà rén.", "저는 호주 사람이에요.", "I am Australian.", { pinyinSyllables: ["ào", "dà", "lì", "yà"] }),
    ],
    patterns: [
      { zh: "我是{{slot}}人。", pinyin: "Wǒ shì {{slot}} rén.", meaning: localized("我是[国家]人。", "저는 [나라] 사람이에요.", "I am [country]ian."), slot: { id: "country", kind: "item", token: "{{slot}}", label: "国家", pinyinLabel: "guójiā" } },
    ],
  },
  {
    key: "family",
    icon: "👨‍👩‍👧‍👦",
    label: localized("家人", "가족", "Family"),
    items: [
      speakingItem("爸爸", "bàba", "👨", "아빠", "father", "这是我的爸爸。", "Zhè shì wǒ de bàba.", "이분은 우리 아빠예요.", "This is my father."),
      speakingItem("妈妈", "māma", "👩", "엄마", "mother", "这是我的妈妈。", "Zhè shì wǒ de māma.", "이분은 우리 엄마예요.", "This is my mother."),
      speakingItem("哥哥", "gēge", "👦", "오빠 / 형", "older brother", "这是我的哥哥。", "Zhè shì wǒ de gēge.", "이 사람은 제 오빠/형이에요.", "This is my older brother."),
      speakingItem("姐姐", "jiějie", "👧", "언니 / 누나", "older sister", "这是我的姐姐。", "Zhè shì wǒ de jiějie.", "이 사람은 제 언니/누나예요.", "This is my older sister."),
      speakingItem("弟弟", "dìdi", "🧒", "남동생", "younger brother", "这是我的弟弟。", "Zhè shì wǒ de dìdi.", "이 아이는 제 남동생이에요.", "This is my younger brother."),
      speakingItem("妹妹", "mèimei", "👧", "여동생", "younger sister", "这是我的妹妹。", "Zhè shì wǒ de mèimei.", "이 아이는 제 여동생이에요.", "This is my younger sister."),
      speakingItem("爷爷", "yéye", "👴", "할아버지", "grandfather", "这是我的爷爷。", "Zhè shì wǒ de yéye.", "이분은 제 할아버지예요.", "This is my grandfather."),
      speakingItem("奶奶", "nǎinai", "👵", "할머니", "grandmother", "这是我的奶奶。", "Zhè shì wǒ de nǎinai.", "이분은 제 할머니예요.", "This is my grandmother."),
      speakingItem("姥姥", "lǎolao", "👵", "외할머니", "maternal grandmother", "这是我的姥姥。", "Zhè shì wǒ de lǎolao.", "이분은 제 외할머니예요.", "This is my maternal grandmother."),
      speakingItem("姥爷", "lǎoye", "👴", "외할아버지", "maternal grandfather", "这是我的姥爷。", "Zhè shì wǒ de lǎoye.", "이분은 제 외할아버지예요.", "This is my maternal grandfather."),
    ],
    patterns: [
      { zh: "我家有{{slot}}口人。", pinyin: "Wǒ jiā yǒu {{slot}} kǒu rén.", meaning: localized("我家有[人数]口人。", "우리 가족은 [인원]명이에요.", "There are [count] people in my family."), slot: { id: "family-members", kind: "familyMembers", token: "{{slot}}", label: "人数", pinyinLabel: "rénshù" } },
      { zh: "这是我的{{slot}}。", pinyin: "Zhè shì wǒ de {{slot}}.", meaning: localized("这是我的[家人]。", "이분은 제 [가족]이에요.", "This is my [family member]."), slot: { id: "family-member", kind: "familyMember", token: "{{slot}}", label: "家人", pinyinLabel: "jiārén" } },
    ],
  },
  {
    key: "animals",
    icon: "🐼",
    label: localized("动物", "동물", "Animals"),
    items: [
      speakingItem("狗", "gǒu", "🐶", "개", "dog", "我喜欢狗。", "Wǒ xǐhuan gǒu.", "저는 개를 좋아해요.", "I like dogs."),
      speakingItem("猫", "māo", "🐱", "고양이", "cat", "我喜欢猫。", "Wǒ xǐhuan māo.", "저는 고양이를 좋아해요.", "I like cats."),
      speakingItem("熊猫", "xióngmāo", "🐼", "판다", "panda", "我喜欢熊猫。", "Wǒ xǐhuan xióngmāo.", "저는 판다를 좋아해요.", "I like pandas."),
      speakingItem("老虎", "lǎohǔ", "🐯", "호랑이", "tiger", "我喜欢老虎。", "Wǒ xǐhuan lǎohǔ.", "저는 호랑이를 좋아해요.", "I like tigers."),
      speakingItem("狮子", "shīzi", "🦁", "사자", "lion", "我喜欢狮子。", "Wǒ xǐhuan shīzi.", "저는 사자를 좋아해요.", "I like lions."),
      speakingItem("兔子", "tùzi", "🐰", "토끼", "rabbit", "我喜欢兔子。", "Wǒ xǐhuan tùzi.", "저는 토끼를 좋아해요.", "I like rabbits."),
      speakingItem("鸟", "niǎo", "🐦", "새", "bird", "我喜欢鸟。", "Wǒ xǐhuan niǎo.", "저는 새를 좋아해요.", "I like birds."),
      speakingItem("鱼", "yú", "🐟", "물고기", "fish", "我喜欢鱼。", "Wǒ xǐhuan yú.", "저는 물고기를 좋아해요.", "I like fish."),
      speakingItem("马", "mǎ", "🐴", "말", "horse", "我喜欢马。", "Wǒ xǐhuan mǎ.", "저는 말을 좋아해요.", "I like horses."),
      speakingItem("猴子", "hóuzi", "🐒", "원숭이", "monkey", "我喜欢猴子。", "Wǒ xǐhuan hóuzi.", "저는 원숭이를 좋아해요.", "I like monkeys."),
    ],
    patterns: [
      { zh: "我喜欢{{slot}}。", pinyin: "Wǒ xǐhuan {{slot}}.", meaning: localized("我喜欢[动物]。", "저는 [동물]을/를 좋아해요.", "I like [animal]."), slot: { id: "animal-like", kind: "item", token: "{{slot}}", label: "动物", pinyinLabel: "dòngwù" } },
      { zh: "我不喜欢{{slot}}。", pinyin: "Wǒ bù xǐhuan {{slot}}.", meaning: localized("我不喜欢[动物]。", "저는 [동물]을/를 좋아하지 않아요.", "I do not like [animal]."), slot: { id: "animal-dislike", kind: "item", token: "{{slot}}", label: "动物", pinyinLabel: "dòngwù" } },
    ],
  },
  {
    key: "fruit",
    icon: "🍎",
    label: localized("水果", "과일", "Fruit"),
    items: [
      speakingItem("苹果", "píngguǒ", "🍎", "사과", "apple", "我喜欢吃苹果。", "Wǒ xǐhuan chī píngguǒ.", "저는 사과 먹는 것을 좋아해요.", "I like eating apples."),
      speakingItem("香蕉", "xiāngjiāo", "🍌", "바나나", "banana", "我喜欢吃香蕉。", "Wǒ xǐhuan chī xiāngjiāo.", "저는 바나나 먹는 것을 좋아해요.", "I like eating bananas."),
      speakingItem("西瓜", "xīguā", "🍉", "수박", "watermelon", "我喜欢吃西瓜。", "Wǒ xǐhuan chī xīguā.", "저는 수박 먹는 것을 좋아해요.", "I like eating watermelon."),
      speakingItem("草莓", "cǎoméi", "🍓", "딸기", "strawberry", "我喜欢吃草莓。", "Wǒ xǐhuan chī cǎoméi.", "저는 딸기 먹는 것을 좋아해요.", "I like eating strawberries."),
      speakingItem("葡萄", "pútao", "🍇", "포도", "grape", "我喜欢吃葡萄。", "Wǒ xǐhuan chī pútao.", "저는 포도 먹는 것을 좋아해요.", "I like eating grapes."),
      speakingItem("橙子", "chéngzi", "🍊", "오렌지", "orange", "我喜欢吃橙子。", "Wǒ xǐhuan chī chéngzi.", "저는 오렌지 먹는 것을 좋아해요.", "I like eating oranges."),
      speakingItem("梨", "lí", "🍐", "배", "pear", "我喜欢吃梨。", "Wǒ xǐhuan chī lí.", "저는 배 먹는 것을 좋아해요.", "I like eating pears."),
      speakingItem("桃子", "táozi", "🍑", "복숭아", "peach", "我喜欢吃桃子。", "Wǒ xǐhuan chī táozi.", "저는 복숭아 먹는 것을 좋아해요.", "I like eating peaches."),
      speakingItem("芒果", "mángguǒ", "🥭", "망고", "mango", "我喜欢吃芒果。", "Wǒ xǐhuan chī mángguǒ.", "저는 망고 먹는 것을 좋아해요.", "I like eating mangoes."),
      speakingItem("菠萝", "bōluó", "🍍", "파인애플", "pineapple", "我喜欢吃菠萝。", "Wǒ xǐhuan chī bōluó.", "저는 파인애플 먹는 것을 좋아해요.", "I like eating pineapple."),
    ],
    patterns: [
      { zh: "我喜欢吃{{slot}}。", pinyin: "Wǒ xǐhuan chī {{slot}}.", meaning: localized("我喜欢吃[水果]。", "저는 [과일] 먹는 것을 좋아해요.", "I like eating [fruit]."), slot: { id: "fruit-like", kind: "item", token: "{{slot}}", label: "水果", pinyinLabel: "shuǐguǒ" } },
      { zh: "我不喜欢吃{{slot}}。", pinyin: "Wǒ bù xǐhuan chī {{slot}}.", meaning: localized("我不喜欢吃[水果]。", "저는 [과일] 먹는 것을 좋아하지 않아요.", "I do not like eating [fruit]."), slot: { id: "fruit-dislike", kind: "item", token: "{{slot}}", label: "水果", pinyinLabel: "shuǐguǒ" } },
    ],
  },
  {
    key: "drinks",
    icon: "🥤",
    label: localized("饮料", "음료", "Drinks"),
    items: [
      speakingItem("水", "shuǐ", "💧", "물", "water", "我喜欢喝水。", "Wǒ xǐhuan hē shuǐ.", "저는 물 마시는 것을 좋아해요.", "I like drinking water."),
      speakingItem("咖啡", "kāfēi", "☕", "커피", "coffee", "我喜欢喝咖啡。", "Wǒ xǐhuan hē kāfēi.", "저는 커피 마시는 것을 좋아해요.", "I like drinking coffee."),
      speakingItem("牛奶", "niúnǎi", "🥛", "우유", "milk", "我喜欢喝牛奶。", "Wǒ xǐhuan hē niúnǎi.", "저는 우유 마시는 것을 좋아해요.", "I like drinking milk."),
      speakingItem("茶", "chá", "🍵", "차", "tea", "我喜欢喝茶。", "Wǒ xǐhuan hē chá.", "저는 차 마시는 것을 좋아해요.", "I like drinking tea."),
      speakingItem("果汁", "guǒzhī", "🧃", "주스", "juice", "我喜欢喝果汁。", "Wǒ xǐhuan hē guǒzhī.", "저는 주스 마시는 것을 좋아해요.", "I like drinking juice."),
      speakingItem("可乐", "kělè", "🥤", "콜라", "cola", "我喜欢喝可乐。", "Wǒ xǐhuan hē kělè.", "저는 콜라 마시는 것을 좋아해요.", "I like drinking cola."),
      speakingItem("豆浆", "dòujiāng", "🥛", "두유", "soy milk", "我喜欢喝豆浆。", "Wǒ xǐhuan hē dòujiāng.", "저는 두유 마시는 것을 좋아해요.", "I like drinking soy milk."),
      speakingItem("酸奶", "suānnǎi", "🥣", "요구르트", "yogurt", "我喜欢喝酸奶。", "Wǒ xǐhuan hē suānnǎi.", "저는 요구르트 마시는 것을 좋아해요.", "I like drinking yogurt."),
      speakingItem("红茶", "hóngchá", "🫖", "홍차", "black tea", "我喜欢喝红茶。", "Wǒ xǐhuan hē hóngchá.", "저는 홍차 마시는 것을 좋아해요.", "I like drinking black tea."),
      speakingItem("绿茶", "lǜchá", "🍵", "녹차", "green tea", "我喜欢喝绿茶。", "Wǒ xǐhuan hē lǜchá.", "저는 녹차 마시는 것을 좋아해요.", "I like drinking green tea."),
    ],
    patterns: [
      { zh: "我喜欢喝{{slot}}。", pinyin: "Wǒ xǐhuan hē {{slot}}.", meaning: localized("我喜欢喝[饮料]。", "저는 [음료] 마시는 것을 좋아해요.", "I like drinking [drink]."), slot: { id: "drink-like", kind: "item", token: "{{slot}}", label: "饮料", pinyinLabel: "yǐnliào" } },
      { zh: "我不喜欢喝{{slot}}。", pinyin: "Wǒ bù xǐhuan hē {{slot}}.", meaning: localized("我不喜欢喝[饮料]。", "저는 [음료] 마시는 것을 좋아하지 않아요.", "I do not like drinking [drink]."), slot: { id: "drink-dislike", kind: "item", token: "{{slot}}", label: "饮料", pinyinLabel: "yǐnliào" } },
    ],
  },
  {
    key: "hobbies",
    icon: "🎧",
    label: localized("爱好", "취미", "Hobbies"),
    items: [
      speakingItem("运动", "yùndòng", "🏃", "운동", "exercise", "我喜欢运动。", "Wǒ xǐhuan yùndòng.", "저는 운동을 좋아해요.", "I like exercising."),
      speakingItem("游泳", "yóuyǒng", "🏊", "수영", "swimming", "我喜欢游泳。", "Wǒ xǐhuan yóuyǒng.", "저는 수영을 좋아해요.", "I like swimming."),
      speakingItem("跑步", "pǎobù", "🏃", "달리기", "running", "我喜欢跑步。", "Wǒ xǐhuan pǎobù.", "저는 달리기를 좋아해요.", "I like running."),
      speakingItem("唱歌", "chànggē", "🎤", "노래", "singing", "我喜欢唱歌。", "Wǒ xǐhuan chànggē.", "저는 노래하는 것을 좋아해요.", "I like singing."),
      speakingItem("跳舞", "tiàowǔ", "💃", "춤", "dancing", "我喜欢跳舞。", "Wǒ xǐhuan tiàowǔ.", "저는 춤추는 것을 좋아해요.", "I like dancing."),
      speakingItem("听音乐", "tīng yīnyuè", "🎧", "음악 듣기", "listening to music", "我喜欢听音乐。", "Wǒ xǐhuan tīng yīnyuè.", "저는 음악 듣는 것을 좋아해요.", "I like listening to music."),
      speakingItem("看书", "kàn shū", "📖", "독서", "reading", "我喜欢看书。", "Wǒ xǐhuan kàn shū.", "저는 책 읽는 것을 좋아해요.", "I like reading."),
      speakingItem("看电影", "kàn diànyǐng", "🎬", "영화 보기", "watching films", "我喜欢看电影。", "Wǒ xǐhuan kàn diànyǐng.", "저는 영화 보는 것을 좋아해요.", "I like watching films."),
      speakingItem("旅游", "lǚyóu", "✈️", "여행", "traveling", "我喜欢旅游。", "Wǒ xǐhuan lǚyóu.", "저는 여행을 좋아해요.", "I like traveling."),
      speakingItem("打游戏", "dǎ yóuxì", "🎮", "게임", "playing games", "我喜欢打游戏。", "Wǒ xǐhuan dǎ yóuxì.", "저는 게임하는 것을 좋아해요.", "I like playing games."),
    ],
    patterns: [
      { zh: "我喜欢{{slot}}。", pinyin: "Wǒ xǐhuan {{slot}}.", meaning: localized("我喜欢[爱好]。", "저는 [취미]을/를 좋아해요.", "I like [hobby]."), slot: { id: "hobby-like", kind: "item", token: "{{slot}}", label: "爱好", pinyinLabel: "àihào" } },
      { zh: "我不喜欢{{slot}}。", pinyin: "Wǒ bù xǐhuan {{slot}}.", meaning: localized("我不喜欢[爱好]。", "저는 [취미]을/를 좋아하지 않아요.", "I do not like [hobby]."), slot: { id: "hobby-dislike", kind: "item", token: "{{slot}}", label: "爱好", pinyinLabel: "àihào" } },
    ],
  },
  {
    key: "verbs",
    icon: "🏃",
    label: localized("动词", "동사", "Verbs"),
    items: [
      speakingItem("叫", "jiào", "🙋", "~라고 하다", "to be called", "我叫王明。", "Wǒ jiào Wáng Míng.", "제 이름은 왕밍이에요.", "My name is Wang Ming.", { group: "intro" }),
      speakingItem("是", "shì", "🧩", "이다", "to be", "我是中国人。", "Wǒ shì Zhōngguó rén.", "저는 중국 사람이에요.", "I am Chinese.", { group: "intro" }),
      speakingItem("喜欢", "xǐhuan", "❤️", "좋아하다", "to like", "我喜欢狗。", "Wǒ xǐhuan gǒu.", "저는 개를 좋아해요.", "I like dogs.", { group: "intro" }),
      speakingItem("吃", "chī", "🥢", "먹다", "to eat", "我喜欢吃苹果。", "Wǒ xǐhuan chī píngguǒ.", "저는 사과 먹는 것을 좋아해요.", "I like eating apples.", { group: "intro" }),
      speakingItem("喝", "hē", "🥤", "마시다", "to drink", "我喜欢喝水。", "Wǒ xǐhuan hē shuǐ.", "저는 물 마시는 것을 좋아해요.", "I like drinking water.", { group: "intro" }),
      speakingItem("玩儿", "wánr", "🎮", "놀다", "to play", "我喜欢玩儿游戏。", "Wǒ xǐhuan wánr yóuxì.", "저는 게임하는 것을 좋아해요.", "I like playing games.", { group: "intro" }),
      speakingItem("看", "kàn", "👀", "보다", "to look", "看一看。", "Kàn yí kàn.", "한번 보세요.", "Take a look.", { group: "class" }),
      speakingItem("说", "shuō", "💬", "말하다", "to say", "说一说。", "Shuō yì shuō.", "말해 보세요.", "Say it.", { group: "class" }),
      speakingItem("读", "dú", "📖", "읽다", "to read", "读一读。", "Dú yì dú.", "읽어 보세요.", "Read it.", { group: "class" }),
      speakingItem("听", "tīng", "🎧", "듣다", "to listen", "听一听。", "Tīng yì tīng.", "들어 보세요.", "Listen.", { group: "class" }),
    ],
    patterns: [
      { zh: "我叫{{slot}}。", pinyin: "Wǒ jiào {{slot}}.", meaning: localized("我叫[名字]。", "제 이름은 [이름]이에요.", "My name is [name]."), slot: { id: "verb-name", kind: "name", token: "{{slot}}", label: "名字", pinyinLabel: "míngzi" } },
      { zh: "我是{{slot}}。", pinyin: "Wǒ shì {{slot}}.", meaning: localized("我是[身份]。", "저는 [신분]이에요.", "I am [identity]."), slot: { id: "verb-identity", kind: "identity", token: "{{slot}}", label: "身份", pinyinLabel: "shēnfèn" } },
      { zh: "我喜欢……", pinyin: "Wǒ xǐhuan ...", meaning: localized("我喜欢……", "저는 …을/를 좋아해요.", "I like ..."), preservePunctuation: true },
      { zh: "V 一 V", pinyin: "V yī V", meaning: localized("V 一 V", "동사를 가볍게 반복하는 표현", "Verb reduplication"), preservePunctuation: true, slot: { id: "verb-reduplication", kind: "verbReduplication", token: "V", label: "动词", pinyinLabel: "dòngcí", allowedItemIds: [6, 7, 8, 9] } },
    ],
  },
  {
    key: "daily",
    icon: "💬",
    label: localized("日常用语", "일상 표현", "Daily Phrases"),
    items: [
      speakingItem("你好！", "Nǐ hǎo!", "👋", "안녕하세요!", "Hello!", "你好！", "Nǐ hǎo!", "안녕하세요!", "Hello!", { dialogueGroup: "greeting" }),
      speakingItem("您好！", "Nín hǎo!", "👋", "안녕하세요!", "Hello!", "您好！", "Nín hǎo!", "안녕하세요!", "Hello!", { dialogueGroup: "greeting" }),
      speakingItem("大家好！", "Dàjiā hǎo!", "👋", "여러분, 안녕하세요!", "Hello, everyone!", "大家好！", "Dàjiā hǎo!", "여러분, 안녕하세요!", "Hello, everyone!", { dialogueGroup: "greeting" }),
      speakingItem("你们好！", "Nǐmen hǎo!", "👋", "여러분, 안녕하세요!", "Hello, everyone!", "你们好！", "Nǐmen hǎo!", "여러분, 안녕하세요!", "Hello, everyone!", { dialogueGroup: "greeting", audioPinyin: "Nǐ men hǎo" }),
      speakingItem("再见！", "Zàijiàn!", "👋", "안녕히 가세요!", "Goodbye!", "再见！", "Zàijiàn!", "안녕히 가세요!", "Goodbye!", { dialogueGroup: "goodbye" }),
      speakingItem("明天见！", "Míngtiān jiàn!", "👋", "내일 봐요!", "See you tomorrow!", "明天见！", "Míngtiān jiàn!", "내일 봐요!", "See you tomorrow!", { dialogueGroup: "goodbye" }),
      speakingItem("谢谢！", "Xièxie!", "🙏", "감사합니다!", "Thank you!", "谢谢！", "Xièxie!", "감사합니다!", "Thank you!", { dialogueGroup: "thanks" }),
      speakingItem("不客气。", "Bú kèqi.", "😊", "천만에요.", "You're welcome.", "不客气。", "Bú kèqi.", "천만에요.", "You're welcome.", { dialogueGroup: "thanks" }),
      speakingItem("对不起。", "Duìbuqǐ.", "🙇", "미안합니다.", "I'm sorry.", "对不起。", "Duìbuqǐ.", "미안합니다.", "I'm sorry.", { dialogueGroup: "sorry" }),
      speakingItem("不好意思。", "Bù hǎoyìsi.", "🙇", "미안합니다.", "Excuse me.", "不好意思。", "Bù hǎoyìsi.", "미안합니다.", "Excuse me.", { dialogueGroup: "sorry" }),
      speakingItem("没关系。", "Méi guānxi.", "🙂", "괜찮아요.", "It's okay.", "没关系。", "Méi guānxi.", "괜찮아요.", "It's okay.", { dialogueGroup: "sorry" }),
      speakingItem("没事儿。", "Méi shìr.", "🙂", "괜찮아요.", "No problem.", "没事儿。", "Méi shìr.", "괜찮아요.", "No problem.", { dialogueGroup: "sorry" }),
      speakingItem("很高兴认识你。", "Hěn gāoxìng rènshi nǐ.", "🤝", "만나서 반가워요.", "Nice to meet you.", "很高兴认识你。", "Hěn gāoxìng rènshi nǐ.", "만나서 반가워요.", "Nice to meet you.", { dialogueGroup: "greeting", audioPinyin: "Hěn gāoxìng rèn shi nǐ" }),
    ],
    patterns: [
      { zh: "很高兴认识你。", pinyin: "Hěn gāoxìng rènshi nǐ.", audioPinyin: "Hěn gāoxìng rèn shi nǐ", meaning: localized("很高兴认识你。", "만나서 반가워요.", "Nice to meet you.") },
      { zh: "你好！ / 您好！ / 大家好！ / 你们好！", pinyin: "Nǐ hǎo! / Nín hǎo! / Dàjiā hǎo! / Nǐmen hǎo!", meaning: localized("你好！ / 您好！ / 大家好！ / 你们好！", "안녕하세요!", "Hello!") },
      { zh: "再见！ / 明天见！", pinyin: "Zàijiàn! / Míngtiān jiàn!", meaning: localized("再见！ / 明天见！", "안녕! / 내일 봐요!", "Goodbye! / See you tomorrow!") },
      { zh: "A：谢谢！  B：不客气。", pinyin: "A: Xièxie!  B: Bú kèqi.", meaning: localized("A：谢谢！  B：不客气。", "A: 감사합니다!  B: 천만에요.", "A: Thank you! B: You're welcome.") },
      { zh: "A：对不起。  B：没关系。 / 没事儿。", pinyin: "A: Duìbuqǐ.  B: Méi guānxi. / Méi shìr.", meaning: localized("A：对不起。  B：没关系。 / 没事儿。", "A: 미안해요. B: 괜찮아요. / 문제없어요.", "A: Sorry. B: It's okay. / No problem.") },
    ],
  },
];

const dailyDialoguePhrases: Record<string, DailyDialoguePhrase> = {
  hello: { id: "hello", zh: "你好！", pinyin: "Nǐ hǎo!", audioPinyin: "Nǐ hǎo" },
  politeHello: { id: "politeHello", zh: "您好！", pinyin: "Nín hǎo!", audioPinyin: "Nín hǎo" },
  groupHello: { id: "groupHello", zh: "大家好！", pinyin: "Dàjiā hǎo!", audioPinyin: "Dà jiā hǎo" },
  youAllHello: { id: "youAllHello", zh: "你们好！", pinyin: "Nǐmen hǎo!", audioPinyin: "Nǐ men hǎo" },
  niceToMeet: { id: "niceToMeet", zh: "很高兴认识你。", pinyin: "Hěn gāoxìng rènshi nǐ.", audioPinyin: "Hěn gāo xìng rèn shi nǐ" },
  goodbye: { id: "goodbye", zh: "再见！", pinyin: "Zàijiàn!", audioPinyin: "Zài jiàn" },
  tomorrow: { id: "tomorrow", zh: "明天见！", pinyin: "Míngtiān jiàn!", audioPinyin: "Míng tiān jiàn" },
  thanks: { id: "thanks", zh: "谢谢！", pinyin: "Xièxie!", audioPinyin: "Xiè xie" },
  welcome: { id: "welcome", zh: "不客气。", pinyin: "Bú kèqi.", audioPinyin: "Bú kè qi" },
  sorry: { id: "sorry", zh: "对不起。", pinyin: "Duìbuqǐ.", audioPinyin: "Duì bu qǐ" },
  excuseMe: { id: "excuseMe", zh: "不好意思。", pinyin: "Bù hǎoyìsi.", audioPinyin: "Bù hǎo yì si" },
  okay: { id: "okay", zh: "没关系。", pinyin: "Méi guānxi.", audioPinyin: "Méi guān xi" },
  noProblem: { id: "noProblem", zh: "没事儿。", pinyin: "Méi shìr." },
};

const dailyDialoguePairs: DailyDialoguePair[] = [
  { id: "hello", promptId: "hello", responseIds: ["hello"], listenOptionIds: ["politeHello", "hello", "goodbye"], reverseOptionIds: ["hello", "thanks", "goodbye"] },
  { id: "polite-hello", promptId: "politeHello", responseIds: ["politeHello"], listenOptionIds: ["hello", "politeHello", "goodbye"], reverseOptionIds: ["politeHello", "thanks", "goodbye"] },
  { id: "group-hello", promptId: "groupHello", responseIds: ["groupHello"], listenOptionIds: ["groupHello", "hello", "goodbye"], reverseOptionIds: ["groupHello", "thanks", "goodbye"] },
  { id: "you-all-hello", promptId: "youAllHello", responseIds: ["youAllHello"], listenOptionIds: ["youAllHello", "hello", "goodbye"], reverseOptionIds: ["youAllHello", "thanks", "goodbye"] },
  { id: "nice-to-meet", promptId: "niceToMeet", responseIds: ["niceToMeet"], listenOptionIds: ["niceToMeet", "hello", "goodbye"], reverseOptionIds: ["niceToMeet", "thanks", "goodbye"] },
  { id: "goodbye", promptId: "goodbye", responseIds: ["goodbye"], listenOptionIds: ["hello", "goodbye", "thanks"], reverseOptionIds: ["goodbye", "hello", "thanks"] },
  { id: "tomorrow", promptId: "tomorrow", responseIds: ["tomorrow"], listenOptionIds: ["tomorrow", "goodbye", "thanks"], reverseOptionIds: ["tomorrow", "hello", "thanks"] },
  { id: "thanks", promptId: "thanks", responseIds: ["welcome"], listenOptionIds: ["welcome", "okay", "goodbye"], reverseOptionIds: ["thanks", "sorry", "goodbye"] },
  { id: "sorry", promptId: "sorry", responseIds: ["okay", "noProblem"], listenOptionIds: ["thanks", "okay", "noProblem"], reverseOptionIds: ["sorry", "thanks", "goodbye"] },
];

const dailyPhraseReviewGroups = [
  { id: "greeting", label: localized("问候", "인사", "Greetings"), phraseIds: ["hello", "politeHello", "groupHello", "youAllHello", "niceToMeet"] },
  { id: "goodbye", label: localized("告别", "작별", "Farewells"), phraseIds: ["goodbye", "tomorrow"] },
  { id: "thanks", label: localized("感谢", "감사", "Thanks"), phraseIds: ["thanks", "welcome"] },
  { id: "sorry", label: localized("道歉", "사과", "Apologies"), phraseIds: ["sorry", "excuseMe", "okay", "noProblem"] },
] as const;

const chineseNumberDigits = ["", "一", "二", "三", "四", "五", "六", "七", "八", "九"];
const chineseNumberPinyin = ["", "yī", "èr", "sān", "sì", "wǔ", "liù", "qī", "bā", "jiǔ"];

function toChineseNumber(value: number, useLiangForTwo = false) {
  if (!Number.isInteger(value) || value < 1 || value > 120) return null;
  if (value === 2 && useLiangForTwo) return { hanzi: "两", pinyin: "liǎng" };
  if (value < 10) return { hanzi: chineseNumberDigits[value], pinyin: chineseNumberPinyin[value] };
  if (value < 20) {
    const unit = value % 10;
    return { hanzi: `十${unit ? chineseNumberDigits[unit] : ""}`, pinyin: `shí${unit ? chineseNumberPinyin[unit] : ""}` };
  }
  if (value < 100) {
    const tens = Math.floor(value / 10);
    const unit = value % 10;
    return { hanzi: `${chineseNumberDigits[tens]}十${unit ? chineseNumberDigits[unit] : ""}`, pinyin: `${chineseNumberPinyin[tens]}shí${unit ? chineseNumberPinyin[unit] : ""}` };
  }
  const remainder = value % 100;
  if (!remainder) return { hanzi: "一百", pinyin: "yìbǎi" };
  if (remainder < 10) {
    return { hanzi: `一百零${chineseNumberDigits[remainder]}`, pinyin: `yìbǎilíng${chineseNumberPinyin[remainder]}` };
  }
  const tens = Math.floor(remainder / 10);
  const unit = remainder % 10;
  return {
    hanzi: `一百${chineseNumberDigits[tens]}十${unit ? chineseNumberDigits[unit] : ""}`,
    pinyin: `yìbǎi${chineseNumberPinyin[tens]}shí${unit ? chineseNumberPinyin[unit] : ""}`,
  };
}

function replacePatternSlot(value: string, pattern: SpeakingPattern, replacement: string) {
  return pattern.slot ? value.replace(pattern.slot.token, replacement) : value;
}

function joinFamilyMembers(members: SpeakFamilyMember[], field: "word" | "pinyin" | "meaning", language?: Language) {
  const values = members.map((member) => field === "meaning" ? member.meaning[language ?? "zh"] : member[field]);
  if (values.length < 2) return values[0] ?? "";
  const conjunction = field === "pinyin" ? "hé" : field === "meaning" && language === "en" ? "and" : field === "meaning" && language === "ko" ? "그리고" : "和";
  const separator = field === "pinyin" ? ", " : field === "meaning" && language === "en" ? ", " : "、";
  const joiner = field === "word" ? "" : " ";
  if (values.length === 2) return `${values[0]}${joiner}${conjunction}${joiner}${values[1]}`;
  return `${values.slice(0, -1).join(separator)}${joiner}${conjunction}${joiner}${values.at(-1)}`;
}

const compoundChineseSurnames = new Set(["欧阳", "司马", "上官", "诸葛", "东方", "皇甫", "尉迟", "公孙", "慕容", "司徒", "司空", "夏侯"]);

function formatChineseNamePinyin(name: string) {
  const characters = [...name.trim()].filter((character) => /[\u3400-\u9fff]/u.test(character));
  if (!characters.length) return "";

  const syllables = pinyin(characters.join(""), { toneType: "symbol", type: "array" });
  const surnameLength = compoundChineseSurnames.has(characters.slice(0, 2).join("")) ? 2 : 1;
  const formatPart = (part: string[]) => {
    const joined = part.join("");
    return `${joined.charAt(0).toLocaleUpperCase("en-US")}${joined.slice(1)}`;
  };
  const surname = formatPart(syllables.slice(0, surnameLength));
  const givenName = formatPart(syllables.slice(surnameLength));
  return [surname, givenName].filter(Boolean).join(" ");
}

type ResolvedIdentity = {
  hanzi: string;
  pinyin: string;
  en: string;
  koSentence: string;
  jaSentence: string;
  esSentence: string;
  frSentence: string;
};

const identityLexicon: Record<string, Omit<ResolvedIdentity, "hanzi">> = {
  "中国人": { pinyin: "Zhōngguó rén", en: "Chinese", koSentence: "저는 중국인이에요.", jaSentence: "私は中国人です。", esSentence: "Soy chino/a.", frSentence: "Je suis chinois/chinoise." },
  "韩国人": { pinyin: "Hánguó rén", en: "Korean", koSentence: "저는 한국인이에요.", jaSentence: "私は韓国人です。", esSentence: "Soy coreano/a.", frSentence: "Je suis coréen/coréenne." },
  "日本人": { pinyin: "Rìběn rén", en: "Japanese", koSentence: "저는 일본인이에요.", jaSentence: "私は日本人です。", esSentence: "Soy japonés/japonesa.", frSentence: "Je suis japonais/japonaise." },
  "老师": { pinyin: "lǎoshī", en: "a teacher", koSentence: "저는 선생님이에요.", jaSentence: "私は先生です。", esSentence: "Soy profesor/a.", frSentence: "Je suis professeur(e)." },
  "学生": { pinyin: "xuésheng", en: "a student", koSentence: "저는 학생이에요.", jaSentence: "私は学生です。", esSentence: "Soy estudiante.", frSentence: "Je suis élève." },
  "医生": { pinyin: "yīshēng", en: "a doctor", koSentence: "저는 의사예요.", jaSentence: "私は医者です。", esSentence: "Soy médico/a.", frSentence: "Je suis médecin." },
  "厨师": { pinyin: "chúshī", en: "a chef", koSentence: "저는 요리사예요.", jaSentence: "私は料理人です。", esSentence: "Soy chef.", frSentence: "Je suis chef cuisinier/cuisinière." },
  "司机": { pinyin: "sījī", en: "a driver", koSentence: "저는 운전기사예요.", jaSentence: "私は運転手です。", esSentence: "Soy conductor/a.", frSentence: "Je suis conducteur/conductrice." },
  "警察": { pinyin: "jǐngchá", en: "a police officer", koSentence: "저는 경찰이에요.", jaSentence: "私は警察官です。", esSentence: "Soy agente de policía.", frSentence: "Je suis policier/policière." },
  "大学老师": { pinyin: "dàxué lǎoshī", en: "a university teacher", koSentence: "저는 대학교 선생님이에요.", jaSentence: "私は大学の先生です。", esSentence: "Soy profesor/a universitario/a.", frSentence: "Je suis professeur(e) d'université." },
  "中文老师": { pinyin: "Zhōngwén lǎoshī", en: "a Chinese teacher", koSentence: "저는 중국어 선생님이에요.", jaSentence: "私は中国語の先生です。", esSentence: "Soy profesor/a de chino.", frSentence: "Je suis professeur(e) de chinois." },
};

function resolveIdentity(value: string): ResolvedIdentity | null {
  const hanzi = value.trim().replace(/\s+/gu, "");
  if (!hanzi) return null;
  const knownIdentity = identityLexicon[hanzi];
  if (knownIdentity) return { hanzi, ...knownIdentity };

  const syllables = pinyin(hanzi, { toneType: "symbol", type: "array" });
  return {
    hanzi,
    pinyin: syllables.join(""),
    en: "…",
    koSentence: "저는 …예요.",
    jaSentence: "私は……です。",
    esSentence: "Soy ….",
    frSentence: "Je suis ….",
  };
}

function buildSpeakingPatternResult(
  topic: SpeakingTopic,
  pattern: SpeakingPattern,
  slotValues: Record<string, string>,
  familyMembers: SpeakFamilyMember[],
  locale: UiLocale,
): SpeakPatternResult {
  const language = uiLocaleToContentLanguage(locale);
  const base = {
    hanzi: pattern.zh,
    writtenPinyin: pattern.pinyin,
    displayPinyin: pattern.pinyin,
    translation: learnerText(pattern.meaning, locale, `speak.pattern.${pattern.id}`),
    validationState: "empty" as const,
  };
  const slot = pattern.slot;
  if (!slot) {
    return { ...base, audioPinyin: pattern.audioPinyin, validationState: "complete" };
  }

  const slotValue = slotValues[slot.id]?.trim() ?? "";
  if (slot.kind === "age") {
    if (!slotValue) return base;
    if (!/^(?:[1-9]\d?|1[01]\d|120)$/u.test(slotValue)) return { ...base, validationState: "invalid" };
    const age = Number(slotValue);
    const number = toChineseNumber(age, age === 2);
    if (!Number.isInteger(age) || age < 1 || age > 120 || !number) return { ...base, validationState: "invalid" };
    const agePinyin = age === 1 ? "yí" : number.pinyin;
    return {
      hanzi: `我${number.hanzi}岁了。`,
      writtenPinyin: `Wǒ ${agePinyin} suì le.`,
      displayPinyin: `Wǒ ${agePinyin} suì le.`,
      translation: locale === "ja" ? `私は${age}歳です。` : locale === "es" ? `Tengo ${age} ${age === 1 ? "año" : "años"}.` : locale === "fr" ? `J'ai ${age} ${age === 1 ? "an" : "ans"}.` : language === "en" ? `I am ${age} ${age === 1 ? "year" : "years"} old.` : language === "ko" ? `저는 ${age}살이에요.` : `我${number.hanzi}岁了。`,
      validationState: "complete",
    };
  }

  if (slot.kind === "familyMembers") {
    if (!familyMembers.length && slotValue && !/^(?:[1-9]\d?|1[01]\d|120)$/u.test(slotValue)) return { ...base, validationState: "invalid" };
    const count = familyMembers.length || Number(slotValue);
    const number = toChineseNumber(count, count === 2);
    if (!count || !number || !Number.isInteger(count) || count < 1 || count > 120) {
      return slotValue ? { ...base, validationState: "invalid" } : base;
    }
    const hasMembers = familyMembers.length > 0;
    const membersZh = joinFamilyMembers(familyMembers, "word");
    const membersPinyin = joinFamilyMembers(familyMembers, "pinyin");
    const membersTranslation = familyMembers.map((member) => learnerText(member.meaning, locale, `speak.family.${member.word}`)).join(locale === "ja" ? "、" : ", ");
    const suffix = hasMembers ? `，${membersZh}。` : "。";
    const pinyinSuffix = hasMembers ? `, ${membersPinyin}.` : ".";
    const translation = locale === "ja"
      ? (hasMembers ? `私の家族は${count}人です：${membersTranslation}。` : `私の家族は${count}人です。`)
      : locale === "es"
        ? (hasMembers ? `En mi familia hay ${count} personas: ${membersTranslation}.` : `En mi familia hay ${count} personas.`)
        : locale === "fr"
          ? (hasMembers ? `Il y a ${count} personnes dans ma famille : ${membersTranslation}.` : `Il y a ${count} personnes dans ma famille.`)
      : language === "en"
      ? (hasMembers ? `There are ${count} people in my family: ${membersTranslation}.` : `There are ${count} people in my family.`)
      : language === "ko"
        ? (hasMembers ? `우리 가족은 ${count}명이에요: ${membersTranslation}.` : `우리 가족은 ${count}명이에요.`)
        : `我家有${number.hanzi}口人${suffix}`;
    return {
      hanzi: `我家有${number.hanzi}口人${suffix}`,
      writtenPinyin: `Wǒ jiā yǒu ${number.pinyin} kǒu rén${pinyinSuffix}`,
      displayPinyin: `Wǒ jiā yǒu ${number.pinyin} kǒu rén${pinyinSuffix}`,
      translation,
      validationState: "complete",
    };
  }

  if (slot.kind === "name") {
    if (!slotValue) return base;
    const prefix = "我叫";
    const prefixPinyin = "Wǒ jiào";
    const namePinyin = formatChineseNamePinyin(slotValue);
    return {
      hanzi: `${prefix}${slotValue}。`,
      writtenPinyin: `${prefixPinyin}${namePinyin ? ` ${namePinyin}` : ""}.`,
      displayPinyin: `${prefixPinyin}${namePinyin ? ` ${namePinyin}` : ""}.`,
      translation: locale === "ja" ? `私の名前は${slotValue}です。` : locale === "es" ? `Me llamo ${slotValue}.` : locale === "fr" ? `Je m'appelle ${slotValue}.` : language === "en" ? `My name is ${slotValue}.` : language === "ko" ? `제 이름은 ${slotValue}이에요.` : `${prefix}${slotValue}。`,
      validationState: "complete",
    };
  }

  if (slot.kind === "identity") {
    const identity = resolveIdentity(slotValue);
    if (!identity) return base;
    return {
      hanzi: `我是${identity.hanzi}。`,
      writtenPinyin: `Wǒ shì ${identity.pinyin}.`,
      displayPinyin: `Wǒ shì ${identity.pinyin}.`,
      translation: locale === "ja" ? identity.jaSentence : locale === "es" ? identity.esSentence : locale === "fr" ? identity.frSentence : language === "en" ? `I am ${identity.en}.` : language === "ko" ? identity.koSentence : `我是${identity.hanzi}。`,
      validationState: "complete",
    };
  }

  const itemIndex = Number(slotValue);
  const item = topic.items[itemIndex];
  if (!slotValue) return base;
  if (!Number.isInteger(itemIndex) || !item || (slot.allowedItemIds && !slot.allowedItemIds.includes(itemIndex))) {
    return { ...base, validationState: "invalid" };
  }

  if (slot.kind === "verbReduplication") {
    return {
      hanzi: item.sentence.zh,
      writtenPinyin: item.sentence.pinyin,
      displayPinyin: item.sentence.pinyin,
      translation: learnerText(item.sentence.meaning, locale, `speak.${topic.key}.${item.word}.example`),
      audioPinyin: item.sentence.audioPinyin,
      validationState: "complete",
    };
  }

  const isNegative = pattern.zh.includes("不喜欢");
  const hanzi = replacePatternSlot(pattern.zh, pattern, item.word);
  const pinyin = replacePatternSlot(pattern.pinyin, pattern, item.pinyin);
  const translation = isNegative
    ? locale === "ja"
      ? `${learnerText(item.meaning, locale, `speak.${topic.key}.${item.word}`)}は好きではありません。`
      : locale === "es"
        ? topic.key === "fruit" ? `No me gusta comer ${learnerText(item.meaning, locale, `speak.${topic.key}.${item.word}`)}.` : topic.key === "drinks" ? `No me gusta beber ${learnerText(item.meaning, locale, `speak.${topic.key}.${item.word}`)}.` : `No me gusta ${learnerText(item.meaning, locale, `speak.${topic.key}.${item.word}`)}.`
        : locale === "fr"
          ? topic.key === "fruit" ? `Je n'aime pas manger ${learnerText(item.meaning, locale, `speak.${topic.key}.${item.word}`)}.` : topic.key === "drinks" ? `Je n'aime pas boire ${learnerText(item.meaning, locale, `speak.${topic.key}.${item.word}`)}.` : `Je n'aime pas ${learnerText(item.meaning, locale, `speak.${topic.key}.${item.word}`)}.`
      : language === "en"
      ? topic.key === "fruit" ? `I do not like eating ${item.meaning.en}.` : topic.key === "drinks" ? `I do not like drinking ${item.meaning.en}.` : `I do not like ${item.meaning.en}.`
      : language === "ko"
        ? `저는 ${item.meaning.ko}을/를 좋아하지 않아요.`
        : hanzi
    : learnerText(item.sentence.meaning, locale, `speak.${topic.key}.${item.word}.example`);
  return { hanzi, writtenPinyin: pinyin, displayPinyin: pinyin, translation, validationState: "complete" };
}

function typingExercise(
  id: string,
  zh: string,
  icon: string,
  source: TypingExercise["source"],
  meaning: Record<Language, string>,
  syllables: TypingSyllable[],
  sentenceGroups?: string[][],
): TypingExercise {
  return { id, zh, icon, source, meaning, syllables, sentenceGroups };
}

// Typing draws only from the same beginner vocabulary and sentences used in lessons.
const learnedVocabulary: TypingExercise[] = [
  typingExercise("word-swimming", "游泳", "🏊", "word", localized("swimming", "수영", "swimming"), [{ hanzi: "游", base: "you", tone: 2 }, { hanzi: "泳", base: "yong", tone: 3 }]),
  typingExercise("word-apple", "苹果", "🍎", "word", localized("apple", "사과", "apple"), [{ hanzi: "苹", base: "ping", tone: 2 }, { hanzi: "果", base: "guo", tone: 3 }]),
  typingExercise("word-dad", "爸爸", "👨", "word", localized("dad", "아빠", "dad"), [{ hanzi: "爸", base: "ba", tone: 4 }, { hanzi: "爸", base: "ba", tone: 5 }]),
  typingExercise("word-chinese-person", "中国人", "🌏", "word", localized("Chinese person", "중국 사람", "Chinese person"), [{ hanzi: "中", base: "zhong", tone: 1 }, { hanzi: "国", base: "guo", tone: 2 }, { hanzi: "人", base: "ren", tone: 2 }]),
  typingExercise("word-like", "喜欢", "❤️", "word", localized("to like", "좋아하다", "to like"), [{ hanzi: "喜", base: "xi", tone: 3 }, { hanzi: "欢", base: "huan", tone: 5 }]),
  typingExercise("word-coffee", "咖啡", "☕", "word", localized("coffee", "커피", "coffee"), [{ hanzi: "咖", base: "ka", tone: 1 }, { hanzi: "啡", base: "fei", tone: 1 }]),
  typingExercise("word-mom", "妈妈", "👩", "word", localized("mom", "엄마", "mom"), [{ hanzi: "妈", base: "ma", tone: 1 }, { hanzi: "妈", base: "ma", tone: 5 }]),
  typingExercise("word-teacher", "老师", "👩‍🏫", "word", localized("teacher", "선생님", "teacher"), [{ hanzi: "老", base: "lao", tone: 3 }, { hanzi: "师", base: "shi", tone: 1 }]),
  typingExercise("word-student", "学生", "🧑‍🎓", "word", localized("student", "학생", "student"), [{ hanzi: "学", base: "xue", tone: 2 }, { hanzi: "生", base: "sheng", tone: 1 }]),
  typingExercise("word-friend", "朋友", "🧑‍🤝‍🧑", "word", localized("friend", "친구", "friend"), [{ hanzi: "朋", base: "peng", tone: 2 }, { hanzi: "友", base: "you", tone: 5 }]),
  typingExercise("word-hello", "你好", "👋", "word", localized("hello", "안녕하세요", "hello"), [{ hanzi: "你", base: "ni", tone: 3 }, { hanzi: "好", base: "hao", tone: 3 }]),
  typingExercise("word-thanks", "谢谢", "🙏", "word", localized("thank you", "감사합니다", "thank you"), [{ hanzi: "谢", base: "xie", tone: 4 }, { hanzi: "谢", base: "xie", tone: 5 }]),
  typingExercise("word-goodbye", "再见", "👋", "word", localized("goodbye", "안녕히 가세요", "goodbye"), [{ hanzi: "再", base: "zai", tone: 4 }, { hanzi: "见", base: "jian", tone: 4 }]),
  typingExercise("word-fruit", "水果", "🍐", "word", localized("fruit", "과일", "fruit"), [{ hanzi: "水", base: "shui", tone: 3 }, { hanzi: "果", base: "guo", tone: 3 }]),
  typingExercise("word-watermelon", "西瓜", "🍉", "word", localized("watermelon", "수박", "watermelon"), [{ hanzi: "西", base: "xi", tone: 1 }, { hanzi: "瓜", base: "gua", tone: 1 }]),
  typingExercise("word-banana", "香蕉", "🍌", "word", localized("banana", "바나나", "banana"), [{ hanzi: "香", base: "xiang", tone: 1 }, { hanzi: "蕉", base: "jiao", tone: 1 }]),
  typingExercise("word-panda", "熊猫", "🐼", "word", localized("panda", "판다", "panda"), [{ hanzi: "熊", base: "xiong", tone: 2 }, { hanzi: "猫", base: "mao", tone: 1 }]),
  typingExercise("word-travel", "旅行", "✈️", "word", localized("travel", "여행", "travel"), [{ hanzi: "旅", base: "lü", tone: 3 }, { hanzi: "行", base: "xing", tone: 2 }]),
  typingExercise("word-music", "音乐", "🎵", "word", localized("music", "음악", "music"), [{ hanzi: "音", base: "yin", tone: 1 }, { hanzi: "乐", base: "yue", tone: 4 }]),
];

const learnedSentences: TypingExercise[] = [
  typingExercise("sentence-love-you", "我爱你。", "💛", "sentence", localized("I love you.", "나는 너를 사랑해.", "I love you."), [{ hanzi: "我", base: "wo", tone: 3 }, { hanzi: "爱", base: "ai", tone: 4 }, { hanzi: "你", base: "ni", tone: 3 }], [["我", "爱", "你"]]),
  typingExercise("sentence-like-apples", "我喜欢苹果。", "🍎", "sentence", localized("I like apples.", "저는 사과를 좋아해요.", "I like apples."), [{ hanzi: "我", base: "wo", tone: 3 }, { hanzi: "喜", base: "xi", tone: 3 }, { hanzi: "欢", base: "huan", tone: 5 }, { hanzi: "苹", base: "ping", tone: 2 }, { hanzi: "果", base: "guo", tone: 3 }], [["我", "喜", "欢"], ["苹", "果"]]),
  typingExercise("sentence-chinese-person", "我是中国人。", "🌏", "sentence", localized("I am Chinese.", "저는 중국 사람이에요.", "I am Chinese."), [{ hanzi: "我", base: "wo", tone: 3 }, { hanzi: "是", base: "shi", tone: 4 }, { hanzi: "中", base: "zhong", tone: 1 }, { hanzi: "国", base: "guo", tone: 2 }, { hanzi: "人", base: "ren", tone: 2 }], [["我", "是"], ["中", "国", "人"]]),
  typingExercise("sentence-like-coffee", "我喜欢喝咖啡。", "☕", "sentence", localized("I like drinking coffee.", "저는 커피 마시는 것을 좋아해요.", "I like drinking coffee."), [{ hanzi: "我", base: "wo", tone: 3 }, { hanzi: "喜", base: "xi", tone: 3 }, { hanzi: "欢", base: "huan", tone: 5 }, { hanzi: "喝", base: "he", tone: 1 }, { hanzi: "咖", base: "ka", tone: 1 }, { hanzi: "啡", base: "fei", tone: 1 }], [["我", "喜", "欢"], ["喝", "咖", "啡"]]),
  typingExercise("sentence-teacher-hello", "老师说你好。", "👩‍🏫", "sentence", localized("The teacher says hello.", "선생님이 안녕하세요라고 말해요.", "The teacher says hello."), [{ hanzi: "老", base: "lao", tone: 3 }, { hanzi: "师", base: "shi", tone: 1 }, { hanzi: "说", base: "shuo", tone: 1 }, { hanzi: "你", base: "ni", tone: 3 }, { hanzi: "好", base: "hao", tone: 3 }], [["老", "师", "说"], ["你", "好"]]),
  typingExercise("sentence-listen-music", "我喜欢听音乐。", "🎵", "sentence", localized("I like listening to music.", "저는 음악 듣는 것을 좋아해요.", "I like listening to music."), [{ hanzi: "我", base: "wo", tone: 3 }, { hanzi: "喜", base: "xi", tone: 3 }, { hanzi: "欢", base: "huan", tone: 5 }, { hanzi: "听", base: "ting", tone: 1 }, { hanzi: "音", base: "yin", tone: 1 }, { hanzi: "乐", base: "yue", tone: 4 }], [["我", "喜", "欢"], ["听", "音", "乐"]]),
];

const typingPool: TypingExercise[] = [...learnedVocabulary, ...learnedSentences];
const typingTimerSeconds: Record<TypingTimerLevel, number> = { easy: 30, normal: 20, challenge: 10 };

const speakingUi: Record<Language, {
  title: string;
  subtitle: string;
  progress: string;
  vocabulary: string;
  pattern: string;
  sayIt: string;
  selfIntro: string;
  selfIntroHint: string;
  startSelfIntro: string;
  sentence: string;
  listenWord: string;
  listenSentence: string;
  recordWord: string;
  recordSentence: string;
  stop: string;
  yourRecording: string;
  markComplete: string;
  completed: string;
  previous: string;
  next: string;
  back: string;
  viewPattern: string;
  hidePattern: string;
  viewAll: string;
  singleCard: string;
  pronunciationScore: string;
  clarity: string;
  tones: string;
  fluency: string;
  micUnavailable: string;
  micDenied: string;
}> = {
  zh: {
    title: "说一说",
    subtitle: "主题口语",
    progress: "学习进度",
    vocabulary: "词语",
    pattern: "句型",
    sayIt: "说一说",
    selfIntro: "我的自我介绍",
    selfIntroHint: "把学过的词语组合成自己的介绍",
    startSelfIntro: "开始自我介绍",
    sentence: "放进句子",
    listenWord: "听词语",
    listenSentence: "听句子",
    recordWord: "说词语",
    recordSentence: "说句子",
    stop: "停止录音",
    yourRecording: "我的录音",
    markComplete: "标记完成",
    completed: "已完成",
    previous: "上一个",
    next: "下一个",
    back: "返回主题",
    viewPattern: "句型",
    hidePattern: "收起句型",
    viewAll: "查看全部",
    singleCard: "单卡片模式",
    pronunciationScore: "发音评分",
    clarity: "清晰度",
    tones: "声调",
    fluency: "流利度",
    micUnavailable: "当前浏览器不支持录音。",
    micDenied: "无法使用麦克风，请检查浏览器权限。",
  },
  ko: {
    title: "말해 봐요",
    subtitle: "주제별 말하기",
    progress: "학습 진도",
    vocabulary: "단어",
    pattern: "문장 패턴",
    sayIt: "말해 봐요",
    selfIntro: "나의 자기소개",
    selfIntroHint: "배운 단어를 나만의 소개로 연결해 보세요",
    startSelfIntro: "자기소개 시작",
    sentence: "문장으로 말하기",
    listenWord: "단어 듣기",
    listenSentence: "문장 듣기",
    recordWord: "단어 말하기",
    recordSentence: "문장 말하기",
    stop: "녹음 중지",
    yourRecording: "내 녹음",
    markComplete: "학습 완료",
    completed: "완료",
    previous: "이전",
    next: "다음",
    back: "주제로 돌아가기",
    viewPattern: "문형",
    hidePattern: "문형 접기",
    viewAll: "전체 보기",
    singleCard: "한 장씩 보기",
    pronunciationScore: "발음 점수",
    clarity: "명확도",
    tones: "성조",
    fluency: "유창성",
    micUnavailable: "현재 브라우저에서는 녹음할 수 없습니다.",
    micDenied: "마이크를 사용할 수 없습니다. 브라우저 권한을 확인해 주세요.",
  },
  en: {
    title: "Speak Out",
    subtitle: "Everyday topics",
    progress: "Progress",
    vocabulary: "Vocabulary",
    pattern: "Pattern",
    sayIt: "Say it",
    selfIntro: "My Self Introduction",
    selfIntroHint: "Build your own introduction with the words you have learned",
    startSelfIntro: "Start my introduction",
    sentence: "Use it in a sentence",
    listenWord: "Hear word",
    listenSentence: "Hear sentence",
    recordWord: "Say word",
    recordSentence: "Say sentence",
    stop: "Stop recording",
    yourRecording: "My recording",
    markComplete: "Mark complete",
    completed: "Completed",
    previous: "Previous",
    next: "Next",
    back: "Back to topics",
    viewPattern: "Pattern",
    hidePattern: "Hide pattern",
    viewAll: "View all",
    singleCard: "Single card",
    pronunciationScore: "Pronunciation score",
    clarity: "Clarity",
    tones: "Tones",
    fluency: "Fluency",
    micUnavailable: "Recording is not supported in this browser.",
    micDenied: "The microphone is unavailable. Check your browser permission.",
  },
};

const twisters = [
  {
    id: 1,
    difficulty: "easy",
    zh: "吃葡萄不吐葡萄皮。",
    pinyin: "Chī pútao bù tǔ pútao pí.",
    translation: {
      en: "Eat grapes without spitting out the grape skins.",
      ko: "포도를 먹되 포도 껍질은 뱉지 마세요.",
      ja: "ブドウを食べても、皮は吐き出さない。",
      es: "Come uvas sin escupir la piel de las uvas.",
      fr: "Mangez des raisins sans recracher leur peau.",
    },
    focus: "p / t",
    seconds: { slow: 6, normal: 4, fast: 3 },
  },
  {
    id: 2,
    difficulty: "easy",
    zh: "妈妈骑马，马慢，妈妈骂马。",
    pinyin: "Māma qí mǎ, mǎ màn, māma mà mǎ.",
    translation: {
      en: "Mom rides a horse. The horse is slow, so Mom scolds it.",
      ko: "엄마가 말을 타는데 말이 느려서 엄마가 말을 꾸짖어요.",
      ja: "お母さんが馬に乗り、馬が遅いので、お母さんは馬をしかります。",
      es: "Mamá monta a caballo; el caballo es lento, así que mamá lo regaña.",
      fr: "Maman monte à cheval ; le cheval est lent, alors maman le gronde.",
    },
    focus: "m / mā / mǎ / mà",
    seconds: { slow: 7, normal: 5, fast: 4 },
  },
  {
    id: 3,
    difficulty: "easy",
    zh: "八百标兵奔北坡。",
    pinyin: "Bā bǎi biāobīng bēn běipō.",
    translation: {
      en: "Eight hundred standard-bearers run toward the northern slope.",
      ko: "팔백 명의 기수들이 북쪽 비탈로 달려간다.",
      ja: "八百人の旗手が北の坂へ駆けていく。",
      es: "Ochocientos abanderados corren hacia la ladera norte.",
      fr: "Huit cents porte-drapeaux courent vers la pente nord.",
    },
    focus: "b / p",
    seconds: { slow: 5, normal: 4, fast: 3 },
  },
  {
    id: 4,
    difficulty: "easy",
    zh: "红鲤鱼与绿鲤鱼与驴。",
    pinyin: "Hóng lǐyú yǔ lǜ lǐyú yǔ lǘ.",
    translation: {
      en: "Red carp, green carp, and a donkey.",
      ko: "빨간 잉어, 초록 잉어, 그리고 당나귀.",
      ja: "赤いコイ、緑のコイ、そしてロバ。",
      es: "Carpas rojas, carpas verdes y un burro.",
      fr: "Des carpes rouges, des carpes vertes et un âne.",
    },
    focus: "lǐ / lǜ / lǘ",
    seconds: { slow: 6, normal: 5, fast: 4 },
  },
  {
    id: 5,
    difficulty: "medium",
    zh: "四是四，十是十。十四是十四，四十是四十。",
    pinyin: "Sì shì sì, shí shì shí. Shísì shì shísì, sìshí shì sìshí.",
    pinyinLines: ["Sì shì sì, shí shì shí.", "Shísì shì shísì, sìshí shì sìshí."],
    hanziLines: ["四是四，十是十。", "十四是十四，四十是四十。"],
    translation: {
      en: "Four is four, ten is ten. Fourteen is fourteen, forty is forty.",
      ko: "넷은 넷이고, 열은 열이다. 열넷은 열넷이고, 마흔은 마흔이다.",
      ja: "四は四、十は十。十四は十四、四十は四十。",
      es: "Cuatro es cuatro; diez es diez. Catorce es catorce; cuarenta es cuarenta.",
      fr: "Quatre, c'est quatre ; dix, c'est dix. Quatorze, c'est quatorze ; quarante, c'est quarante.",
    },
    translationLines: {
      en: ["Four is four, ten is ten.", "Fourteen is fourteen, forty is forty."],
    } as Partial<Record<Exclude<UiLocale, "zh">, readonly string[]>>,
    focus: "s / sh",
    seconds: { slow: 11, normal: 8, fast: 6 },
  },
  {
    id: 6,
    difficulty: "medium",
    zh: "红凤凰，粉凤凰，红粉凤凰花凤凰。",
    pinyin: "Hóng fènghuáng, fěn fènghuáng, hóng fěn fènghuáng huā fènghuáng.",
    translation: {
      en: "Red phoenixes, pink phoenixes, and red-and-pink phoenix-flower phoenixes.",
      ko: "붉은 봉황, 분홍 봉황, 붉고 분홍인 봉황꽃 봉황.",
      ja: "赤い鳳凰、ピンクの鳳凰、赤とピンクの鳳凰花の鳳凰。",
      es: "Fénix rojos, fénix rosados y fénix de flores de fénix rojas y rosadas.",
      fr: "Des phénix rouges, des phénix roses et des phénix-fleurs rouges et roses.",
    },
    focus: "h / f",
    seconds: { slow: 10, normal: 7, fast: 5 },
  },
  {
    id: 7,
    difficulty: "medium",
    zh: "扁担长，板凳宽，扁担没有板凳宽，板凳没有扁担长。",
    pinyin: "Biǎndan cháng, bǎndèng kuān, biǎndan méiyǒu bǎndèng kuān, bǎndèng méiyǒu biǎndan cháng.",
    hanziLines: ["扁担长，板凳宽，", "扁担没有板凳宽，", "板凳没有扁担长。"],
    translation: {
      en: "The carrying pole is long and the bench is wide. The pole is not as wide as the bench, and the bench is not as long as the pole.",
      ko: "멜대는 길고 벤치는 넓다. 멜대는 벤치만큼 넓지 않고, 벤치는 멜대만큼 길지 않다.",
      ja: "担ぎ棒は長く、ベンチは広い。担ぎ棒はベンチほど広くなく、ベンチは担ぎ棒ほど長くない。",
      es: "La pértiga es larga y el banco es ancho. La pértiga no es tan ancha como el banco, y el banco no es tan largo como la pértiga.",
      fr: "La palanche est longue et le banc est large. La palanche n'est pas aussi large que le banc, et le banc n'est pas aussi long que la palanche.",
    },
    focus: "b / d / ch / k",
    seconds: { slow: 14, normal: 10, fast: 8 },
  },
  {
    id: 8,
    difficulty: "hard",
    zh: "牛郎恋刘娘，刘娘念牛郎。\n牛郎连连恋刘娘，刘娘连连恋牛郎。\n牛郎年年念刘娘，刘娘年年念牛郎。",
    pinyinLines: [
      "Niúláng liàn Liúniáng, Liúniáng niàn Niúláng.",
      "Niúláng liánlián liàn Liúniáng, Liúniáng liánlián liàn Niúláng.",
      "Niúláng niánnián niàn Liúniáng, Liúniáng niánnián niàn Niúláng.",
    ],
    hanziLines: [
      "牛郎恋刘娘，刘娘念牛郎。",
      "牛郎连连恋刘娘，刘娘连连恋牛郎。",
      "牛郎年年念刘娘，刘娘年年念牛郎。",
    ],
    translation: {
      en: "Cowherd loves Miss Liu, and Miss Liu thinks of Cowherd. Cowherd repeatedly loves Miss Liu, and Miss Liu repeatedly loves Cowherd. Every year Cowherd thinks of Miss Liu, and every year Miss Liu thinks of Cowherd.",
      ko: "견우는 유낭을 사랑하고, 유낭은 견우를 생각한다. 견우는 거듭 유낭을 사랑하고, 유낭은 거듭 견우를 사랑한다. 견우는 해마다 유낭을 생각하고, 유낭은 해마다 견우를 생각한다.",
      ja: "牛郎は劉娘に恋をし、劉娘は牛郎を思う。牛郎は何度も劉娘に恋をし、劉娘は何度も牛郎に恋をする。牛郎は毎年劉娘を思い、劉娘は毎年牛郎を思う。",
      es: "El Vaquero ama a la señorita Liu, y la señorita Liu piensa en el Vaquero. El Vaquero ama una y otra vez a la señorita Liu, y ella ama una y otra vez al Vaquero. Cada año el Vaquero piensa en la señorita Liu, y cada año ella piensa en el Vaquero.",
      fr: "Le Bouvier aime Mademoiselle Liu, et Mademoiselle Liu pense au Bouvier. Le Bouvier aime sans cesse Mademoiselle Liu, et elle aime sans cesse le Bouvier. Chaque année, le Bouvier pense à Mademoiselle Liu, et chaque année, elle pense au Bouvier.",
    },
    focus: "n / l",
    seconds: { slow: 29, normal: 22, fast: 17 },
  },
  {
    id: 9,
    difficulty: "hard",
    zh: "石狮寺前有四十四只石狮子，寺前树上有四十四只涩柿子。",
    pinyin: "Shíshī Sì qián yǒu sìshísì zhī shí shīzi, Sì qián shù shàng yǒu sìshísì zhī sè shìzi.",
    hanziLines: ["石狮寺前有四十四只石狮子，", "寺前树上有四十四只涩柿子。"],
    translation: {
      en: "In front of Stone Lion Temple stand forty-four stone lions; on the tree in front of the temple hang forty-four astringent persimmons.",
      ko: "석사자 절 앞에는 돌사자 마흔네 마리가 있고, 절 앞 나무에는 떫은 감 마흔네 개가 있다.",
      ja: "石獅寺の前には四十四頭の石の獅子がいて、寺前の木には四十四個の渋柿がある。",
      es: "Frente al Templo de los Leones de Piedra hay cuarenta y cuatro leones de piedra; en el árbol frente al templo hay cuarenta y cuatro caquis astringentes.",
      fr: "Devant le temple des Lions de pierre se trouvent quarante-quatre lions de pierre ; sur l'arbre devant le temple, il y a quarante-quatre kakis astringents.",
    },
    focus: "sh / s",
    seconds: { slow: 16, normal: 12, fast: 9 },
  },
  {
    id: 10,
    difficulty: "expert",
    zh: "七巷一个漆匠，西巷一个锡匠，七巷漆匠偷了西巷锡匠的锡，西巷锡匠拿了七巷漆匠的漆，七巷漆匠气西巷锡匠偷了漆，西巷锡匠讥七巷漆匠拿了锡。请问锡匠和漆匠，谁拿谁的锡？谁偷谁的漆？",
    pinyinLines: [
      "Qī Xiàng yī gè qījiàng, Xī Xiàng yī gè xījiàng.",
      "Qī Xiàng qījiàng tōule Xī Xiàng xījiàng de xī,",
      "Xī Xiàng xījiàng nále Qī Xiàng qījiàng de qī.",
      "Qī Xiàng qījiàng qì Xī Xiàng xījiàng tōule qī,",
      "Xī Xiàng xījiàng jī Qī Xiàng qījiàng nále xī.",
      "Qǐngwèn xījiàng hé qījiàng, shéi ná shéi de xī? Shéi tōu shéi de qī?",
    ],
    hanziLines: [
      "七巷一个漆匠，西巷一个锡匠。",
      "七巷漆匠偷了西巷锡匠的锡，西巷锡匠拿了七巷漆匠的漆。",
      "七巷漆匠气西巷锡匠偷了漆，西巷锡匠讥七巷漆匠拿了锡。",
      "请问锡匠和漆匠，谁拿谁的锡？谁偷谁的漆？",
    ],
    translation: {
      en: "In Seventh Alley there is a lacquerer; in West Alley there is a tinsmith. The lacquerer from Seventh Alley stole the tinsmith's tin, and the tinsmith from West Alley took the lacquerer's lacquer. The lacquerer is angry that the tinsmith stole lacquer, and the tinsmith mocks the lacquerer for taking tin. Who took whose tin? Who stole whose lacquer?",
      ko: "칠 골목에는 옻칠장이가 있고, 서쪽 골목에는 주석장이가 있다. 칠 골목의 옻칠장이는 서쪽 골목 주석장이의 주석을 훔쳤고, 서쪽 골목 주석장이는 칠 골목 옻칠장이의 옻을 가져갔다. 옻칠장이는 주석장이가 옻을 훔쳤다고 화내고, 주석장이는 옻칠장이가 주석을 가져갔다고 비웃는다. 누가 누구의 주석을 가져갔고, 누가 누구의 옻을 훔쳤을까?",
      ja: "七番路地には漆職人がいて、西の路地には錫職人がいる。七番路地の漆職人は西の路地の錫職人の錫を盗み、西の路地の錫職人は七番路地の漆職人の漆を持ち去った。漆職人は錫職人が漆を盗んだと怒り、錫職人は漆職人が錫を取ったとあざける。誰が誰の錫を取り、誰が誰の漆を盗んだのか。",
      es: "En el Callejón Siete hay un lacador; en el Callejón Oeste hay un hojalatero. El lacador del Callejón Siete robó el estaño del hojalatero, y el hojalatero del Callejón Oeste se llevó la laca del lacador. El lacador se enfada porque el hojalatero robó la laca, y el hojalatero se burla del lacador por llevarse el estaño. ¿Quién tomó el estaño de quién? ¿Quién robó la laca de quién?",
      fr: "Dans la septième ruelle, il y a un laqueur ; dans la ruelle de l'Ouest, un étameur. Le laqueur de la septième ruelle a volé l'étain de l'étameur, et l'étameur de la ruelle de l'Ouest a pris la laque du laqueur. Le laqueur est fâché que l'étameur ait volé la laque, et l'étameur se moque du laqueur d'avoir pris l'étain. Qui a pris l'étain de qui ? Qui a volé la laque de qui ?",
    },
    translationLines: {
      en: [
        "In Seventh Alley there is a lacquerer; in West Alley there is a tinsmith.",
        "The lacquerer from Seventh Alley stole the tinsmith's tin; the tinsmith from West Alley took the lacquerer's lacquer.",
        "The lacquerer is angry that the tinsmith stole lacquer; the tinsmith mocks the lacquerer for taking tin.",
        "Who took whose tin? Who stole whose lacquer?",
      ],
    } as Partial<Record<Exclude<UiLocale, "zh">, readonly string[]>>,
    focus: "q / x / j",
    seconds: { slow: 42, normal: 32, fast: 25 },
  },
] as const satisfies ReadonlyArray<{
  id: number;
  difficulty: TwisterDifficulty;
  zh: string;
  pinyin?: string;
  pinyinLines?: readonly string[];
  hanziLines?: readonly string[];
  translation: Record<Exclude<UiLocale, "zh">, string>;
  translationLines?: Partial<Record<Exclude<UiLocale, "zh">, readonly string[]>>;
  focus: string;
  seconds: Record<TwisterSpeed, number>;
}>;

const twisterPinyinGroups: Partial<Record<number, readonly string[]>> = {
  7: [
    "Biǎndan cháng,", "bǎndèng kuān,",
    "biǎndan méiyǒu bǎndèng kuān,", "bǎndèng méiyǒu biǎndan cháng.",
  ],
  9: [
    "Shíshī Sì qián yǒu", "sìshísì zhī shí shīzi,",
    "Sì qián shù shàng yǒu", "sìshísì zhī sè shìzi.",
  ],
};

function getTwisterTranslationLines(
  twister: (typeof twisters)[number],
  locale: Exclude<UiLocale, "zh">,
) {
  const explicitLines = "translationLines" in twister
    ? twister.translationLines[locale]
    : undefined;

  return explicitLines ?? (
    twister.translation[locale].match(/[^.!?;]+(?:[.!?;]+|$)/gu) ?? [twister.translation[locale]]
  ).map((line) => line.trim()).filter(Boolean);
}

const twisterDifficultyOrder: TwisterDifficulty[] = ["easy", "medium", "hard", "expert"];

const twisterUi: Record<Language, {
  difficulties: Record<TwisterDifficulty, string>;
  speeds: Record<TwisterSpeed, string>;
  start: string;
  pause: string;
  resume: string;
  restart: string;
  tryAgain: string;
  timeUp: string;
  endingSoon: string;
  remaining: string;
  seconds: string;
  exercise: string;
  meaning: string;
}> = {
  zh: {
    difficulties: { easy: "简单", medium: "中等", hard: "高级", expert: "骨灰级" },
    speeds: { slow: "慢速", normal: "常速", fast: "快速" },
    start: "开始挑战",
    pause: "暂停",
    resume: "继续",
    restart: "重新挑战",
    tryAgain: "再试一次",
    timeUp: "时间到",
    endingSoon: "快结束了",
    remaining: "剩余",
    seconds: "秒",
    exercise: "第",
    meaning: "释义",
  },
  ko: {
    difficulties: { easy: "쉬움", medium: "보통", hard: "어려움", expert: "최상급" },
    speeds: { slow: "천천히", normal: "보통", fast: "빠르게" },
    start: "도전 시작",
    pause: "일시 정지",
    resume: "계속",
    restart: "다시 도전",
    tryAgain: "한 번 더",
    timeUp: "시간 종료",
    endingSoon: "곧 끝나요",
    remaining: "남은 시간",
    seconds: "초",
    exercise: "문제",
    meaning: "뜻",
  },
  en: {
    difficulties: { easy: "Easy", medium: "Medium", hard: "Hard", expert: "Expert" },
    speeds: { slow: "Slow", normal: "Normal", fast: "Fast" },
    start: "Start challenge",
    pause: "Pause",
    resume: "Continue",
    restart: "Restart challenge",
    tryAgain: "Try again",
    timeUp: "Time's up",
    endingSoon: "Almost done",
    remaining: "Remaining",
    seconds: "sec",
    exercise: "No.",
    meaning: "Meaning",
  },
};

const learnMenu = [
  {
    key: "know",
    label: "识",
    items: [
      { label: "音节", lesson: "knowIntro" },
      { label: "声调!!!", lesson: "toneIntro" },
    ],
  },
  {
    key: "read",
    label: "读",
    items: [
      { label: "声母", lesson: "initials" },
      { label: "韵母", lesson: "finals" },
      { label: "整体认读", lesson: "overall" },
      { label: "轻声", lesson: "neutralTone" },
      { label: "变调", lesson: "toneSandhi" },
    ],
  },
  {
    key: "spell",
    label: "拼",
    lesson: "spellLab",
    items: [],
  },
  {
    key: "speak",
    label: "说",
    lesson: "speak",
    items: [],
  },
  {
    key: "rules",
    label: "规则",
    items: [
      { label: "拼音规则", lesson: "rules" },
    ],
  },
  {
    key: "syllableTable",
    label: "音节表",
    lesson: "syllableChart",
    items: [],
  },
] as const;

const practiceMenu = [
  { key: "practiceListen", items: [{ practice: "loanwordListening" }] },
  { key: "practiceRead", items: [{ practice: "tongueTwisterReading" }] },
  { key: "practiceSpeak", items: [{ practice: "dailySpeaking" }, { practice: "selfIntroSpeaking" }, { practice: "mandarinPronunciation" }] },
  { key: "practiceWrite", items: [{ practice: "typingWriting" }] },
  { key: "practicePlay", items: [{ practice: "playGameList" }] },
] as const satisfies ReadonlyArray<{
  key: GroupKey;
  items: ReadonlyArray<{ practice: PracticeKind }>;
}>;

const GAME_CATEGORIES: ReadonlyArray<{
  id: GameCategoryId;
  icon: string;
  labelKey: "gameQuick" | "gameParty" | "gameStrategy";
}> = [
  { id: "quick", icon: "⚡", labelKey: "gameQuick" },
  { id: "party", icon: "👥", labelKey: "gameParty" },
  { id: "strategy", icon: "🎲", labelKey: "gameStrategy" },
];

// This is the single source of truth for the Games sidebar and its overview.
// New games only need a registry entry, category, translations, and a valid route.
const GAME_REGISTRY: ReadonlyArray<GameRegistryItem> = [
  { id: "road-trip", categoryId: "quick", titleKey: "playRoadTrip", route: "playRoadTrip", cover: "roadTrip", cardClass: "road-trip-game-list-card" },
  { id: "bingo", categoryId: "quick", titleKey: "playBingo", route: "playBingo", cover: "bingo", cardClass: "bingo-game-list-card" },
  { id: "beat", categoryId: "party", titleKey: "playBeatChallenge", route: "playBeatChallenge", cover: "beat", cardClass: "beat-game-list-card" },
  { id: "poison", categoryId: "party", titleKey: "playComingSoon", route: "playComingSoon", cover: "poison", cardClass: "" },
  { id: "uno", categoryId: "strategy", titleKey: "playUno", route: "playUno", cover: "uno", cardClass: "uno-game-list-card" },
  { id: "power-cup", categoryId: "strategy", titleKey: "playPowerCup", route: "playPowerCup", cover: "powerCup", cardClass: "power-cup-game-list-card" },
];

// Presentation navigation is derived from the same lesson, practice, and game
// routes used by the sidebar. IDs remain stable across locale changes.
const presentationNavigationRegistry: ReadonlyArray<PresentationNavigationItem> = [
  { id: "learn:knowIntro", section: "learn", lesson: "knowIntro", menuGroupId: "learn:know" },
  { id: "learn:toneIntro", section: "learn", lesson: "toneIntro", menuGroupId: "learn:know", parentId: "learn:knowIntro" },
  { id: "learn:initials", section: "learn", lesson: "initials", menuGroupId: "learn:read" },
  { id: "learn:finals", section: "learn", lesson: "finals", menuGroupId: "learn:read" },
  { id: "learn:overall", section: "learn", lesson: "overall", menuGroupId: "learn:read" },
  { id: "learn:neutralTone", section: "learn", lesson: "neutralTone", menuGroupId: "learn:read" },
  { id: "learn:toneSandhi", section: "learn", lesson: "toneSandhi", menuGroupId: "learn:read" },
  { id: "learn:spellLab", section: "learn", lesson: "spellLab", menuGroupId: "learn:spell" },
  { id: "learn:speak", section: "learn", lesson: "speak", menuGroupId: "learn:speak" },
  { id: "learn:rules", section: "learn", lesson: "rules", menuGroupId: "learn:rules" },
  { id: "learn:syllableChart", section: "learn", lesson: "syllableChart", menuGroupId: "learn:syllableTable" },
  { id: "practice:loanwordListening", section: "practice", practice: "loanwordListening", menuGroupId: "practice:listen" },
  { id: "practice:tongueTwisterReading", section: "practice", practice: "tongueTwisterReading", menuGroupId: "practice:read" },
  { id: "practice:dailySpeaking", section: "practice", practice: "dailySpeaking", menuGroupId: "practice:speak" },
  { id: "practice:selfIntroSpeaking", section: "practice", practice: "selfIntroSpeaking", menuGroupId: "practice:speak" },
  { id: "practice:mandarinPronunciation", section: "practice", practice: "mandarinPronunciation", menuGroupId: "practice:speak" },
  { id: "practice:typingWriting", section: "practice", practice: "typingWriting", menuGroupId: "practice:write" },
  { id: "practice:playGameList", section: "practice", practice: "playGameList", menuGroupId: "practice:play:quick" },
  ...GAME_REGISTRY.map((game) => ({
    id: `practice:${game.route}`,
    section: "practice" as const,
    practice: game.route,
    menuGroupId: `practice:play:${game.categoryId}` as PresentationMenuGroupId,
    parentId: "practice:playGameList",
  })),
];

const presentationNavigationGroups: ReadonlyArray<PresentationNavigationGroup> = [
  { id: "learn:know", section: "learn", labelKey: "know" },
  { id: "learn:read", section: "learn", labelKey: "read" },
  { id: "learn:spell", section: "learn", labelKey: "spell" },
  { id: "learn:speak", section: "learn", labelKey: "speak" },
  { id: "learn:rules", section: "learn", labelKey: "rules" },
  { id: "learn:syllableTable", section: "learn", labelKey: "syllableTable" },
  { id: "practice:listen", section: "practice", labelKey: "practiceListen" },
  { id: "practice:read", section: "practice", labelKey: "practiceRead" },
  { id: "practice:speak", section: "practice", labelKey: "practiceSpeak" },
  { id: "practice:write", section: "practice", labelKey: "practiceWrite" },
  { id: "practice:play:quick", section: "practice", labelKey: "gameQuick" },
  { id: "practice:play:party", section: "practice", labelKey: "gameParty" },
  { id: "practice:play:strategy", section: "practice", labelKey: "gameStrategy" },
];

const navText = {
  zh: {
    learn: "学习",
    practice: "练习",
    know: "识",
    knowIntro: "音节",
    toneIntro: "声调!!!",
    read: "读",
    readSound: "声母和韵母",
    spell: "拼",
    speak: "说",
    rules: "规则",
    syllableTable: "音节表",
    initials: "声母",
    finals: "韵母",
    overall: "整体认读",
    neutralTone: "轻声",
    toneSandhi: "变调",
    spellingSingle: "单韵母",
    spellingCompound: "复韵母",
    practiceListen: "听",
    practiceRead: "读",
    practiceSpeak: "说",
    practiceWrite: "写",
    practicePlay: "玩",
    gameQuick: "快速挑战",
    gameParty: "课堂互动",
    gameStrategy: "策略桌游",
    loanword: "音译词挑战",
    tongueTwister: "绕口令",
    daily: "日常用语",
    intro: "自我介绍",
    typing: "打字练习",
    comingSoon: "待定",
    league: "学习联盟",
    quests: "每日任务",
    viewAll: "查看全部",
    rank: "你现在排名 #9",
    moved: "你上升了 2 名",
    studyTime: "学习时间",
    minutes: "15 分钟",
  },
  ko: {
    learn: "학습",
    practice: "연습",
    know: "알기",
    knowIntro: "음절",
    toneIntro: "성조!!!",
    read: "읽기",
    readSound: "성모와 운모",
    spell: "조합",
    speak: "말하기",
    rules: "규칙",
    syllableTable: "음절표",
    initials: "성모",
    finals: "운모",
    overall: "전체 인식",
    neutralTone: "경성",
    toneSandhi: "성조 변화",
    spellingSingle: "단운모",
    spellingCompound: "복운모",
    practiceListen: "듣기",
    practiceRead: "읽기",
    practiceSpeak: "말하기",
    practiceWrite: "쓰기",
    practicePlay: "놀이",
    gameQuick: "빠른 도전",
    gameParty: "교실 활동",
    gameStrategy: "전략 보드게임",
    loanword: "음역어 챌린지",
    tongueTwister: "잰말놀이",
    daily: "일상 표현",
    intro: "자기소개",
    typing: "타이핑 연습",
    comingSoon: "준비 중",
    league: "학습 리그",
    quests: "오늘의 미션",
    viewAll: "전체 보기",
    rank: "현재 순위 #9",
    moved: "2단계 상승",
    studyTime: "학습 시간",
    minutes: "15분",
  },
  en: {
    learn: "Learn",
    practice: "Practice",
    know: "To Know",
    knowIntro: "Syllables",
    toneIntro: "Tones!!!",
    read: "Read",
    readSound: "Initials & Finals",
    spell: "Spell",
    speak: "Speak",
    rules: "Rules",
    syllableTable: "Syllable Table",
    initials: "Initials",
    finals: "Finals",
    overall: "Recognition Syllables",
    neutralTone: "Neutral Tone",
    toneSandhi: "Tone Sandhi",
    spellingSingle: "Simple Finals",
    spellingCompound: "Compound Finals",
    practiceListen: "Listen",
    practiceRead: "Read",
    practiceSpeak: "Speak",
    practiceWrite: "Write",
    practicePlay: "Play",
    gameQuick: "Quick Play",
    gameParty: "Party Play",
    gameStrategy: "Strategy Games",
    loanword: "Loanword Challenge",
    tongueTwister: "Tongue Twisters",
    daily: "Daily Phrases",
    intro: "Self Introduction",
    typing: "Typing Practice",
    comingSoon: "Coming Soon",
    league: "Learning League",
    quests: "Daily Quests",
    viewAll: "View all",
    rank: "You're ranked #9",
    moved: "You moved up 2 ranks",
    studyTime: "Study time",
    minutes: "15 minutes",
  },
};

// UI strings are intentionally separate from the language of the Chinese
// material. Existing lesson records continue to carry Chinese/Korean/English
// learning translations; the interface can switch independently.
const uiCopy: Record<UiLocale, typeof copy.en> = {
  zh: copy.zh,
  en: copy.en,
  ko: copy.ko,
  ja: { ...localeRecord(copy.en, "ja", "common"), appName: "中国語ピンインオンライン学習", learn: "学ぶ", practice: "練習", progress: "学習の進捗", signIn: "ログイン", signOut: "ログアウト", back: "戻る", replay: "もう一度見る", rules: "ルール", knowIntro: "ピンインの構成", toneIntro: "声調", toneMatter: "声調は大切です！", spellLab: "ピンイン組み合わせ練習", syllableTable: "ピンイン音節表", speak: "音声を再生", learned: "学習済みにする", completed: "学習済み", checkAnswer: "答えを確認", correct: "正解", wrong: "もう一度", time: "時間", errors: "間違い", accuracy: "正確さ", mode: "モード", guest: "ゲストモード" },
  es: { ...localeRecord(copy.en, "es", "common"), appName: "Aprendizaje de pinyin chino", learn: "Aprender", practice: "Practicar", progress: "Progreso general", signIn: "Iniciar sesión", signOut: "Cerrar sesión", back: "Volver", replay: "Repetir", rules: "Reglas", knowIntro: "Estructura del pinyin", toneIntro: "Tonos", toneMatter: "¡Los tonos importan!", spellLab: "Laboratorio de sílabas", syllableTable: "Tabla de sílabas de pinyin", speak: "Reproducir audio", learned: "Marcar como aprendido", completed: "Aprendido", checkAnswer: "Comprobar", correct: "Correcto", wrong: "Inténtalo de nuevo", time: "Tiempo", errors: "Errores", accuracy: "Precisión", mode: "Modo", guest: "Modo invitado" },
  fr: { ...localeRecord(copy.en, "fr", "common"), appName: "Apprendre le pinyin chinois", learn: "Apprendre", practice: "S'entraîner", progress: "Progression globale", signIn: "Se connecter", signOut: "Se déconnecter", back: "Retour", replay: "Rejouer", rules: "Règles", knowIntro: "Structure du pinyin", toneIntro: "Tons", toneMatter: "Les tons sont importants !", spellLab: "Atelier des syllabes", syllableTable: "Table des syllabes du pinyin", speak: "Lire l'audio", learned: "Marquer comme appris", completed: "Appris", checkAnswer: "Vérifier", correct: "Correct", wrong: "Réessayer", time: "Temps", errors: "Erreurs", accuracy: "Précision", mode: "Mode", guest: "Mode invité" },
};

const uiNavText: Record<UiLocale, typeof navText.en> = {
  zh: navText.zh,
  en: navText.en,
  ko: navText.ko,
  ja: { ...localeRecord(navText.en, "ja", "nav"), learn: "学ぶ", practice: "練習", know: "知る", knowIntro: "音節", toneIntro: "声調", read: "読む", readSound: "声母と韻母", spell: "つづる", speak: "話す", rules: "ルール", syllableTable: "音節表", initials: "声母", finals: "韻母", overall: "整体認読音節", neutralTone: "軽声", toneSandhi: "声調変化", spellingSingle: "単韻母", spellingCompound: "複韻母", practiceListen: "聞く", practiceRead: "読む", practiceSpeak: "話す", practiceWrite: "書く", practicePlay: "遊ぶ", gameQuick: "クイックプレイ", gameParty: "みんなで遊ぶ", gameStrategy: "戦略ボードゲーム", loanword: "音訳語チャレンジ", tongueTwister: "早口言葉", daily: "日常表現", intro: "自己紹介", typing: "タイピング練習", quests: "デイリークエスト", viewAll: "すべて見る" },
  es: { ...localeRecord(navText.en, "es", "nav"), learn: "Aprender", practice: "Practicar", know: "Conocer", knowIntro: "Sílabas", toneIntro: "Tonos", read: "Leer", readSound: "Iniciales y finales", spell: "Deletrear", speak: "Hablar", rules: "Reglas", syllableTable: "Tabla de sílabas", initials: "Iniciales", finals: "Finales", overall: "Sílabas de reconocimiento", neutralTone: "Tono neutro", toneSandhi: "Cambios tonales", spellingSingle: "Finales simples", spellingCompound: "Finales compuestas", practiceListen: "Escuchar", practiceRead: "Leer", practiceSpeak: "Hablar", practiceWrite: "Escribir", practicePlay: "Jugar", gameQuick: "Partida rápida", gameParty: "Juego en grupo", gameStrategy: "Juegos de estrategia", loanword: "Reto de préstamos", tongueTwister: "Trabalenguas", daily: "Frases diarias", intro: "Presentación", typing: "Práctica de escritura", quests: "Misiones diarias", viewAll: "Ver todo" },
  fr: { ...localeRecord(navText.en, "fr", "nav"), learn: "Apprendre", practice: "S'entraîner", know: "Découvrir", knowIntro: "Syllabes", toneIntro: "Tons", read: "Lire", readSound: "Initiales et finales", spell: "Épeler", speak: "Parler", rules: "Règles", syllableTable: "Table des syllabes", initials: "Initiales", finals: "Finales", overall: "Syllabes globales", neutralTone: "Ton neutre", toneSandhi: "Changement tonal", spellingSingle: "Finales simples", spellingCompound: "Finales composées", practiceListen: "Écouter", practiceRead: "Lire", practiceSpeak: "Parler", practiceWrite: "Écrire", practicePlay: "Jouer", gameQuick: "Jeu rapide", gameParty: "Jeu collectif", gameStrategy: "Jeux de stratégie", loanword: "Défi des mots empruntés", tongueTwister: "Virelangues", daily: "Phrases quotidiennes", intro: "Présentation", typing: "Exercice de saisie", quests: "Défis quotidiens", viewAll: "Tout voir" },
};

const localeNativeNames: Record<UiLocale, string> = { zh: "中文", en: "English", ko: "한국어", ja: "日本語", es: "Español", fr: "Français" };
const curriculumLabels: Record<UiLocale, string> = { zh: "目录", en: "Contents", ko: "목차", ja: "目次", es: "Índice", fr: "Sommaire" };
const presentationLocaleShortNames: Record<UiLocale, string> = { zh: "中", en: "EN", ko: "한", ja: "日", es: "ES", fr: "FR" };

const presentationUi: Record<Language, {
  enter: string;
  exit: string;
  zoomIn: string;
  zoomOut: string;
  toolbar: string;
  back: string;
  home: string;
  section: string;
  navigation: string;
  page: string;
  leaveGame: string;
}> = {
  zh: {
    enter: "课堂放映",
    exit: "退出放映",
    zoomIn: "放大",
    zoomOut: "缩小",
    toolbar: "课堂放映控制",
    back: "返回上一级",
    home: "返回首页",
    section: "栏目",
    navigation: "课堂导航",
    page: "页",
    leaveGame: "离开当前游戏可能丢失未保存的进度，是否继续？",
  },
  ko: {
    enter: "수업 화면",
    exit: "수업 화면 종료",
    zoomIn: "확대",
    zoomOut: "축소",
    toolbar: "수업 화면 제어",
    back: "상위로 돌아가기",
    home: "홈으로",
    section: "섹션",
    navigation: "수업 탐색",
    page: "페이지",
    leaveGame: "현재 게임을 나가면 저장되지 않은 진행이 사라질 수 있습니다. 계속할까요?",
  },
  en: {
    enter: "Present",
    exit: "Exit presentation",
    zoomIn: "Zoom in",
    zoomOut: "Zoom out",
    toolbar: "Presentation controls",
    back: "Back to parent",
    home: "Home",
    section: "Section",
    navigation: "Presentation navigation",
    page: "Page",
    leaveGame: "Leaving this game may discard unsaved progress. Continue?",
  },
};

const lessonSlideUi: Record<Language, {
  previous: string;
  next: string;
  progress: string;
}> = {
  zh: { previous: "上一张", next: "下一张", progress: "进度" },
  ko: { previous: "이전", next: "다음", progress: "진행" },
  en: { previous: "Previous", next: "Next", progress: "Progress" },
};

const neutralToneUi: Record<Language, {
  title: string;
  subtitle: string;
  stages: [string, string, string];
  importanceTitle: string;
  importanceBody: string;
  eastWest: string;
  thing: string;
  fullTone: string;
  neutral: string;
  patternTitle: string;
  patternBody: string;
  pitchLabels: [string, string, string, string];
  pitchNotes: [string, string, string, string];
  practiceTitle: string;
  practiceBody: string;
  listen: string;
  hasNeutral: string;
  noNeutral: string;
  correct: string;
  tryAgain: string;
  score: string;
}> = {
  zh: {
    title: "轻声",
    subtitle: "轻而短，也会改变词义",
    stages: ["声调的重要性", "轻声如何发音", "辨音练习"],
    importanceTitle: "同样的汉字，不同的读音",
    importanceBody: "“东西”的第二个音节是否读轻声，会直接改变词义。",
    eastWest: "方位：东和西",
    thing: "物品、事物",
    fullTone: "完整声调",
    neutral: "轻声",
    patternTitle: "轻声没有固定的音高",
    patternBody: "它跟随前一个声调，从不同高度轻、短地落下。虚线表示轻声。",
    pitchLabels: ["一声 + 轻声", "二声 + 轻声", "三声 + 轻声", "四声 + 轻声"],
    pitchNotes: ["高音后，轻声落到低处", "上扬后，轻声落在中间", "低音后，轻声短促地升高", "下降后，轻声停在最低处"],
    practiceTitle: "听一听：有没有轻声？",
    practiceBody: "先听词语，再判断第二个音节是不是轻声。回答后才显示拼音。",
    listen: "听词语",
    hasNeutral: "有轻声",
    noNeutral: "没有轻声",
    correct: "判断正确",
    tryAgain: "再听一次",
    score: "答对",
  },
  ko: {
    title: "경성",
    subtitle: "짧고 가볍지만 뜻을 바꿀 수 있어요",
    stages: ["성조의 중요성", "경성 발음", "듣기 구별 연습"],
    importanceTitle: "같은 한자, 다른 발음",
    importanceBody: "‘东西’의 두 번째 음절을 경성으로 읽는지에 따라 뜻이 달라져요.",
    eastWest: "방향: 동쪽과 서쪽",
    thing: "물건, 사물",
    fullTone: "본래 성조",
    neutral: "경성",
    patternTitle: "경성의 높이는 고정되어 있지 않아요",
    patternBody: "앞 성조에 따라 다른 높이에서 짧고 가볍게 이어집니다. 점선이 경성이에요.",
    pitchLabels: ["1성 + 경성", "2성 + 경성", "3성 + 경성", "4성 + 경성"],
    pitchNotes: ["높은 음 뒤에서 낮게", "상승 뒤에서 중간 높이로", "낮은 음 뒤에서 짧게 높이", "하강 뒤에서 가장 낮게"],
    practiceTitle: "들어 보세요: 경성이 있나요?",
    practiceBody: "단어를 먼저 듣고 두 번째 음절이 경성인지 판단하세요. 답한 뒤 병음이 나타납니다.",
    listen: "단어 듣기",
    hasNeutral: "경성 있음",
    noNeutral: "경성 없음",
    correct: "정답",
    tryAgain: "다시 들어 보세요",
    score: "정답",
  },
  en: {
    title: "Neutral Tone",
    subtitle: "Light and short, but meaning can change",
    stages: ["Why tone matters", "How it sounds", "Listening check"],
    importanceTitle: "The same characters can sound different",
    importanceBody: "Whether the second syllable of 东西 keeps its full tone or becomes neutral changes the meaning.",
    eastWest: "direction: east and west",
    thing: "an object or thing",
    fullTone: "full tone",
    neutral: "neutral tone",
    patternTitle: "The neutral tone has no fixed pitch",
    patternBody: "Its short, light pitch depends on the tone before it. The dotted line shows the neutral tone.",
    pitchLabels: ["Tone 1 + neutral", "Tone 2 + neutral", "Tone 3 + neutral", "Tone 4 + neutral"],
    pitchNotes: ["low after a high tone", "mid after a rising tone", "briefly high after a low tone", "lowest after a falling tone"],
    practiceTitle: "Listen: is there a neutral tone?",
    practiceBody: "Listen first and decide whether the second syllable is neutral. Pinyin appears after your answer.",
    listen: "Hear word",
    hasNeutral: "Neutral tone",
    noNeutral: "No neutral tone",
    correct: "Correct",
    tryAgain: "Listen again",
    score: "Correct",
  },
};

const toneSandhiUi: Record<Language, {
  title: string;
  subtitle: string;
  topics: [string, string, string];
  learn: string;
  practice: string;
  thirdTitle: string;
  thirdBody: string;
  writtenForm: string;
  actualSound: string;
  spellingNote: string;
  twoThirds: string;
  twoThirdsRule: string;
  halfThird: string;
  halfThirdRule: string;
  tryIt: string;
  chooseReading: string;
  listen: string;
  correct: string;
  tryAgain: string;
  score: string;
  buTitle: string;
  buBody: string;
  buBase: string;
  buChange: string;
  buKeep: string;
  yiTitle: string;
  yiBody: string;
  yiBaseTone: string;
  yiBeforeFourth: string;
  yiBeforeOthers: string;
  yiBase: string;
  yiTip: string;
  ruleZone: string;
  exampleZone: string;
  playGroup: string;
  practiceHint: string;
}> = {
  zh: {
    title: "变调",
    subtitle: "写法不变，连读时声调会更自然",
    topics: ["三声变调", "“不”的变调", "“一”的变调"],
    learn: "识",
    practice: "练",
    thirdTitle: "两个三声相遇，前一个读得像二声",
    thirdBody: "声调符号仍按原来的三声标写；变化发生在实际连读中。",
    writtenForm: "拼音标写",
    actualSound: "实际读音",
    spellingNote: "注意：正式拼音仍写作 nǐ hǎo，不改成 ní hǎo。",
    twoThirds: "三声 + 三声",
    twoThirdsRule: "前一个三声上扬，读成二声；后一个保持三声。",
    halfThird: "三声 + 一 / 二 / 四声 / 轻声",
    halfThirdRule: "前一个三声只下降，不再升回来，这叫“半三声”。",
    tryIt: "听一听，再选出自然的实际读音",
    chooseReading: "应该怎样读？",
    listen: "播放词语",
    correct: "读对了",
    tryAgain: "再想一想",
    score: "答对",
    buTitle: "“不”会避开连续的两个四声",
    buBody: "“不”的本调是四声 bù；后面接四声时，前面的“不”变成二声 bú。",
    buBase: "“不”本调是第四声 bù",
    buChange: "四声前：bú",
    buKeep: "一、二、三声前：bù",
    yiTitle: "“一”会根据后面的声调改变",
    yiBody: "“一”的本调是一声 yī。连读时，先看后一个音节的声调。",
    yiBaseTone: "“一”本调是第一声 yī",
    yiBeforeFourth: "四声（及相关轻声）前：yí",
    yiBeforeOthers: "一、二、三声前：yì",
    yiBase: "单念、序数、数列中：yī",
    yiTip: "单独念或数数时，仍读第一声 yī。",
    ruleZone: "规则",
    exampleZone: "示例",
    playGroup: "播放这一组",
    practiceHint: "选出自然的实际读音",
  },
  ko: {
    title: "성조 변화",
    subtitle: "표기는 그대로지만 이어 읽을 때 성조가 자연스럽게 바뀌어요",
    topics: ["3성 변화", "‘不’의 성조 변화", "‘一’의 성조 변화"],
    learn: "알기",
    practice: "연습",
    thirdTitle: "3성이 두 번 이어지면 앞의 3성을 2성처럼 읽어요",
    thirdBody: "성조 표기는 원래 3성 그대로 두고, 실제로 이어 읽을 때만 소리가 바뀝니다.",
    writtenForm: "병음 표기",
    actualSound: "실제 발음",
    spellingNote: "주의: 정식 병음은 ní hǎo가 아니라 nǐ hǎo로 씁니다.",
    twoThirds: "3성 + 3성",
    twoThirdsRule: "앞의 3성은 올라가는 2성으로, 뒤의 3성은 그대로 읽어요.",
    halfThird: "3성 + 1 · 2 · 4성 · 경성",
    halfThirdRule: "앞의 3성은 낮게 내려가기만 하고 다시 올리지 않아요. 이를 반3성이라고 해요.",
    tryIt: "먼저 듣고 자연스러운 실제 발음을 고르세요",
    chooseReading: "어떻게 읽을까요?",
    listen: "단어 듣기",
    correct: "정답",
    tryAgain: "다시 생각해 보세요",
    score: "정답",
    buTitle: "‘不’는 4성이 연속되는 것을 피해요",
    buBody: "‘不’의 본래 성조는 4성 bù입니다. 뒤에 4성이 오면 2성 bú로 바뀝니다.",
    buBase: "‘不’의 본래 성조는 4성 bù",
    buChange: "4성 앞: bú",
    buKeep: "1·2·3성 앞: bù",
    yiTitle: "‘一’는 뒤 음절의 성조에 따라 바뀌어요",
    yiBody: "‘一’의 본래 성조는 1성 yī입니다. 이어 읽을 때 뒤 음절의 성조를 먼저 보세요.",
    yiBaseTone: "‘一’의 본래 성조는 1성 yī",
    yiBeforeFourth: "4성(및 관련 경성) 앞: yí",
    yiBeforeOthers: "1·2·3성 앞: yì",
    yiBase: "단독·서수·숫자열: yī",
    yiTip: "단독으로 읽거나 숫자를 셀 때는 1성 yī로 읽어요.",
    ruleZone: "규칙",
    exampleZone: "예시",
    playGroup: "이 묶음 듣기",
    practiceHint: "자연스러운 실제 발음을 고르세요",
  },
  en: {
    title: "Tone Sandhi",
    subtitle: "The spelling stays the same while connected speech becomes natural",
    topics: ["Third-tone sandhi", "Tone change of 不", "Tone change of 一"],
    learn: "Learn",
    practice: "Practice",
    thirdTitle: "When two third tones meet, the first sounds like Tone 2",
    thirdBody: "Keep the original third-tone marks in written pinyin. The change happens only in connected speech.",
    writtenForm: "Pinyin spelling",
    actualSound: "Actual sound",
    spellingNote: "Official pinyin remains nǐ hǎo; do not respell it as ní hǎo.",
    twoThirds: "Tone 3 + Tone 3",
    twoThirdsRule: "The first third tone rises like Tone 2; the second remains Tone 3.",
    halfThird: "Tone 3 + Tone 1 / 2 / 4 / neutral",
    halfThirdRule: "The first third tone stays low and does not rise again. This is the half-third tone.",
    tryIt: "Listen, then choose the natural spoken form",
    chooseReading: "How should it sound?",
    listen: "Hear word",
    correct: "Correct",
    tryAgain: "Try again",
    score: "Correct",
    buTitle: "不 avoids two falling tones in a row",
    buBody: "The base tone of 不 is Tone 4, bù. Before another Tone 4, it changes to Tone 2, bú.",
    buBase: "The base tone of 不 is Tone 4, bù",
    buChange: "Before Tone 4: bú",
    buKeep: "Before Tones 1, 2, or 3: bù",
    yiTitle: "一 changes according to the tone after it",
    yiBody: "The base tone of 一 is Tone 1, yī. In connected speech, look at the next syllable.",
    yiBaseTone: "The base tone of 一 is Tone 1, yī",
    yiBeforeFourth: "Before Tone 4 (and related neutral tone): yí",
    yiBeforeOthers: "Before Tones 1, 2, or 3: yì",
    yiBase: "Alone, in ordinals, and number sequences: yī",
    yiTip: "When read alone or while counting, it stays Tone 1, yī.",
    ruleZone: "Rule",
    exampleZone: "Examples",
    playGroup: "Play this group",
    practiceHint: "Choose the natural spoken reading",
  },
};

const thirdTonePracticeItems = [
  { id: "nihao", word: "你好", written: "nǐ hǎo", choices: ["ní hǎo", "nǐ hǎo"], correct: 0, meaning: localized("你好", "안녕하세요", "hello") },
  { id: "henhao", word: "很好", written: "hěn hǎo", choices: ["hěn hǎo", "hén hǎo"], correct: 1, meaning: localized("很好", "아주 좋아요", "very good") },
  { id: "xiangni", word: "想你", written: "xiǎng nǐ", choices: ["xiáng nǐ", "xiǎng nǐ"], correct: 0, meaning: localized("想你", "네가 보고 싶어요", "miss you") },
  { id: "shuiguo", word: "水果", written: "shuǐ guǒ", choices: ["shuǐ guǒ", "shuí guǒ"], correct: 1, meaning: localized("水果", "과일", "fruit") },
  { id: "laohu", word: "老虎", written: "lǎo hǔ", choices: ["lǎo hǔ", "láo hǔ"], correct: 1, meaning: localized("老虎", "호랑이", "tiger") },
] as const;

const halfThirdExamples = [
  { word: "老师", pinyin: "lǎoshī" },
  { word: "可能", pinyin: "kěnéng" },
  { word: "很大", pinyin: "hěn dà" },
  { word: "姐姐", pinyin: "jiějie" },
] as const;

const buSandhiExamples = [
  { word: "不是", written: "bù shì", spoken: "bú shì", change: true, meaning: localized("不是", "아니다", "is not") },
  { word: "不对", written: "bù duì", spoken: "bú duì", change: true, meaning: localized("不对", "맞지 않다", "not correct") },
  { word: "不要", written: "bù yào", spoken: "bú yào", change: true, meaning: localized("不要", "하지 마세요", "do not") },
  { word: "不去", written: "bù qù", spoken: "bú qù", change: true, meaning: localized("不去", "가지 않다", "not go") },
  { word: "不高", written: "bù gāo", spoken: "bù gāo", change: false, meaning: localized("不高", "높지 않다", "not tall") },
  { word: "不忙", written: "bù máng", spoken: "bù máng", change: false, meaning: localized("不忙", "바쁘지 않다", "not busy") },
  { word: "不好", written: "bù hǎo", spoken: "bù hǎo", change: false, meaning: localized("不好", "좋지 않다", "not good") },
] as const;

const buSandhiVisualUi: Record<UiLocale, {
  title: string;
  intro: string;
  fourthTitle: string;
  fourthBody: string;
  otherTitle: string;
  otherBody: string;
  fourthExamples: string;
  otherExamples: string;
  collapse: string;
  toneLabels: [string, string, string, string];
}> = {
  zh: {
    title: "“不”在第四声前会变调",
    intro: "“不”本来读 bù\n后面是第四声时，前面的“不”读成 bú",
    fourthTitle: "第四声前",
    fourthBody: "后面是第四声，“不”变成二声 bú",
    otherTitle: "一、二、三声前",
    otherBody: "后面是一、二、三声，“不”还是读 bù",
    fourthExamples: "第四声例子 4个",
    otherExamples: "一、二、三声例子 3个",
    collapse: "收起例子",
    toneLabels: ["高平", "上扬", "先降后升", "下降"],
  },
  ko: {
    title: "‘不’는 4성 앞에서 성조가 바뀌어요",
    intro: "‘不’는 원래 bù로 읽어요.\n뒤에 4성이 오면 앞의 ‘不’는 bú로 읽어요.",
    fourthTitle: "4성 앞",
    fourthBody: "뒤가 4성이면 ‘不’는 2성 bú로 바뀌어요.",
    otherTitle: "1·2·3성 앞",
    otherBody: "뒤가 1·2·3성이면 ‘不’는 bù로 읽어요.",
    fourthExamples: "4성 예시 4개",
    otherExamples: "1·2·3성 예시 3개",
    collapse: "예시 접기",
    toneLabels: ["높고 평평", "상승", "내렸다 상승", "하강"],
  },
  en: {
    title: "不 changes before Tone 4",
    intro: "不 is normally read bù.\nBefore Tone 4, the first 不 is read bú.",
    fourthTitle: "Before Tone 4",
    fourthBody: "Before Tone 4, 不 changes to Tone 2: bú.",
    otherTitle: "Before Tones 1, 2, and 3",
    otherBody: "Before Tones 1, 2, and 3, 不 stays bù.",
    fourthExamples: "4 Tone-4 examples",
    otherExamples: "3 other-tone examples",
    collapse: "Hide examples",
    toneLabels: ["level", "rising", "dip then rise", "falling"],
  },
  ja: {
    title: "不は第4声の前で変調します",
    intro: "不は通常 bù と読みます。\n第4声の前では、前の不を bú と読みます。",
    fourthTitle: "第4声の前",
    fourthBody: "第4声の前では、不は第2声の bú に変わります。",
    otherTitle: "第1・2・3声の前",
    otherBody: "第1・2・3声の前では、不は bù のままです。",
    fourthExamples: "第4声の例 4つ",
    otherExamples: "ほかの声調の例 3つ",
    collapse: "例を閉じる",
    toneLabels: ["高く平ら", "上がる", "下がって上がる", "下がる"],
  },
  es: {
    title: "不 cambia antes del cuarto tono",
    intro: "不 normalmente se lee bù.\nAntes del cuarto tono, el primer 不 se lee bú.",
    fourthTitle: "Antes del cuarto tono",
    fourthBody: "Antes del cuarto tono, 不 cambia al segundo tono: bú.",
    otherTitle: "Antes de los tonos 1, 2 y 3",
    otherBody: "Antes de los tonos 1, 2 y 3, 不 se mantiene como bù.",
    fourthExamples: "4 ejemplos con cuarto tono",
    otherExamples: "3 ejemplos con otros tonos",
    collapse: "Ocultar ejemplos",
    toneLabels: ["alto y plano", "ascendente", "baja y sube", "descendente"],
  },
  fr: {
    title: "不 change devant le quatrième ton",
    intro: "不 se lit normalement bù.\nDevant le quatrième ton, le premier 不 se lit bú.",
    fourthTitle: "Devant le quatrième ton",
    fourthBody: "Devant le quatrième ton, 不 devient le deuxième ton : bú.",
    otherTitle: "Devant les tons 1, 2 et 3",
    otherBody: "Devant les tons 1, 2 et 3, 不 reste bù.",
    fourthExamples: "4 exemples au quatrième ton",
    otherExamples: "3 exemples avec les autres tons",
    collapse: "Masquer les exemples",
    toneLabels: ["haut et plat", "montant", "descend puis remonte", "descendant"],
  },
};

const yiSandhiVisualUi: Record<UiLocale, {
  title: string;
  intro: string;
  changedTitle: string;
  changedBody: string;
  stableTitle: string;
  stableBody: string;
  changedExamples: string;
  stableExamples: string;
  collapse: string;
  playGroup: string;
  tip: string;
  toneLabels: [string, string, string, string];
  neutralLabel: string;
}> = {
  zh: {
    title: "“一”在连读时会根据后面的声调变调",
    intro: "“一”本来读 yī\n后面音节不同，读音会变成 yí 或 yì",
    changedTitle: "第四声 / 轻声前",
    changedBody: "后面是第四声或轻声，“一”读成二声 yí",
    stableTitle: "一、二、三声前",
    stableBody: "后面是一、二、三声，“一”读成四声 yì",
    changedExamples: "第四声 / 轻声前",
    stableExamples: "一、二、三声前",
    collapse: "收起例子",
    playGroup: "播放这一组",
    tip: "单独读 / 数数 / 序数：yī",
    toneLabels: ["高平", "上扬", "先降后升", "下降"],
    neutralLabel: "轻声",
  },
  ko: {
    title: "‘一’는 뒤 음절의 성조에 따라 바뀌어요",
    intro: "‘一’는 원래 yī로 읽어요.\n뒤 음절에 따라 yí 또는 yì로 바뀌어요.",
    changedTitle: "4성 / 경성 앞",
    changedBody: "뒤가 4성 또는 경성이면 ‘一’는 2성 yí로 읽어요.",
    stableTitle: "1·2·3성 앞",
    stableBody: "뒤가 1·2·3성이면 ‘一’는 4성 yì로 읽어요.",
    changedExamples: "4성 / 경성 앞",
    stableExamples: "1·2·3성 앞",
    collapse: "예시 접기",
    playGroup: "이 그룹 듣기",
    tip: "단독 읽기 / 숫자 세기 / 서수: yī",
    toneLabels: ["높고 평평", "상승", "내렸다 상승", "하강"],
    neutralLabel: "경성",
  },
  en: {
    title: "一 changes with the tone that follows",
    intro: "一 is normally read yī.\nIn connected speech, it becomes yí or yì.",
    changedTitle: "Before Tone 4 / neutral tone",
    changedBody: "Before Tone 4 or a neutral tone, 一 is read yí.",
    stableTitle: "Before Tones 1, 2, and 3",
    stableBody: "Before Tones 1, 2, and 3, 一 is read yì.",
    changedExamples: "Before Tone 4 / neutral tone",
    stableExamples: "Before Tones 1, 2, and 3",
    collapse: "Hide examples",
    playGroup: "Play this group",
    tip: "Alone / counting / ordinals: yī",
    toneLabels: ["level", "rising", "dip then rise", "falling"],
    neutralLabel: "neutral tone",
  },
  ja: {
    title: "一は後ろの声調によって変わります",
    intro: "一は通常 yī と読みます。\n続けて読むと yí または yì になります。",
    changedTitle: "第4声・軽声の前",
    changedBody: "第4声または軽声の前では、一は yí と読みます。",
    stableTitle: "第1・2・3声の前",
    stableBody: "第1・2・3声の前では、一は yì と読みます。",
    changedExamples: "第4声・軽声の前",
    stableExamples: "第1・2・3声の前",
    collapse: "例を閉じる",
    playGroup: "このグループを再生",
    tip: "単独・数えるとき・序数では：yī",
    toneLabels: ["高く平ら", "上がる", "下がって上がる", "下がる"],
    neutralLabel: "軽声",
  },
  es: {
    title: "一 cambia según el tono que sigue",
    intro: "一 normalmente se lee yī.\nEn el habla continua pasa a yí o yì.",
    changedTitle: "Antes del cuarto tono o tono neutro",
    changedBody: "Antes del cuarto tono o tono neutro, 一 se lee yí.",
    stableTitle: "Antes de los tonos 1, 2 y 3",
    stableBody: "Antes de los tonos 1, 2 y 3, 一 se lee yì.",
    changedExamples: "Antes del cuarto tono o tono neutro",
    stableExamples: "Antes de los tonos 1, 2 y 3",
    collapse: "Ocultar ejemplos",
    playGroup: "Reproducir este grupo",
    tip: "Solo, al contar y en ordinales: yī",
    toneLabels: ["alto y plano", "ascendente", "baja y sube", "descendente"],
    neutralLabel: "tono neutro",
  },
  fr: {
    title: "一 change selon le ton qui suit",
    intro: "一 se lit normalement yī.\nDans la parole continue, il devient yí ou yì.",
    changedTitle: "Devant le quatrième ton ou le ton neutre",
    changedBody: "Devant le quatrième ton ou le ton neutre, 一 se lit yí.",
    stableTitle: "Devant les tons 1, 2 et 3",
    stableBody: "Devant les tons 1, 2 et 3, 一 se lit yì.",
    changedExamples: "Devant le quatrième ton ou le ton neutre",
    stableExamples: "Devant les tons 1, 2 et 3",
    collapse: "Masquer les exemples",
    playGroup: "Lire ce groupe",
    tip: "Seul, pour compter et dans les ordinaux : yī",
    toneLabels: ["haut et plat", "montant", "descend puis remonte", "descendant"],
    neutralLabel: "ton neutre",
  },
};

const thirdTonePageCopy: Record<UiLocale, {
  twoThirdsNote: string;
  fullThirdTitle: string;
  fullThirdGraph: string;
  halfThirdTitle: string;
  halfThirdGraph: string;
  halfThirdLabel: string;
  halfThirdNote: string;
  chooseFirstTone: string;
  written: string;
}> = {
  zh: { twoThirdsNote: "两个三声连在一起时，前一个三声读成二声。", fullThirdTitle: "完整三声", fullThirdGraph: "完整三声曲线", halfThirdTitle: "半三声", halfThirdGraph: "半三声曲线", halfThirdLabel: "半三声", halfThirdNote: "三声后面如果接一声、二声、四声或轻声，前面的三声通常读成半三声（只降不升）。", chooseFirstTone: "判断第一个音节的声调", written: "书写" },
  en: { twoThirdsNote: "When two third tones occur together, the first one is pronounced as Tone 2.", fullThirdTitle: "Full third tone", fullThirdGraph: "Full third-tone curve", halfThirdTitle: "Half-third", halfThirdGraph: "Half-third curve", halfThirdLabel: "Half-third", halfThirdNote: "Before Tone 1, 2, 4, or a neutral tone, the first third tone is usually pronounced as a half-third tone (it falls but does not rise again).", chooseFirstTone: "Decide the first syllable tone", written: "Written form" },
  ko: { twoThirdsNote: "3성이 두 개 이어지면 앞의 3성은 2성으로 읽어요.", fullThirdTitle: "완전한 3성", fullThirdGraph: "완전한 3성 곡선", halfThirdTitle: "반3성", halfThirdGraph: "반3성 곡선", halfThirdLabel: "반3성", halfThirdNote: "3성 뒤에 1성, 2성, 4성 또는 경성이 오면 앞의 3성은 보통 반3성으로 읽어요.", chooseFirstTone: "첫 음절의 성조를 고르세요", written: "표기" },
  ja: { twoThirdsNote: "第3声が二つ続くとき、前の第3声は第2声として発音します。", fullThirdTitle: "完全な第3声", fullThirdGraph: "完全な第3声の曲線", halfThirdTitle: "半第3声", halfThirdGraph: "半第3声の曲線", halfThirdLabel: "半第3声", halfThirdNote: "第3声の後に第1・2・4声または軽声が続くとき、前の第3声は通常、半第3声として発音します。", chooseFirstTone: "最初の音節の声調を選びましょう", written: "表記" },
  es: { twoThirdsNote: "Cuando dos terceros tonos van juntos, el primero se pronuncia como segundo tono.", fullThirdTitle: "Tercer tono completo", fullThirdGraph: "Curva del tercer tono completo", halfThirdTitle: "Medio tercer tono", halfThirdGraph: "Curva del medio tercer tono", halfThirdLabel: "Medio tercer tono", halfThirdNote: "Antes del tono 1, 2, 4 o neutro, el primer tercer tono suele pronunciarse como medio tercer tono.", chooseFirstTone: "Decide el tono de la primera sílaba", written: "Forma escrita" },
  fr: { twoThirdsNote: "Lorsque deux troisièmes tons se suivent, le premier se prononce comme un deuxième ton.", fullThirdTitle: "Troisième ton complet", fullThirdGraph: "Courbe du troisième ton complet", halfThirdTitle: "Demi-troisième ton", halfThirdGraph: "Courbe du demi-troisième ton", halfThirdLabel: "Demi-troisième ton", halfThirdNote: "Devant le ton 1, 2, 4 ou neutre, le premier troisième ton se prononce généralement comme un demi-troisième ton.", chooseFirstTone: "Choisissez le ton de la première syllabe", written: "Forme écrite" },
};

const yiSandhiExamples = [
  { word: "一个", written: "yī gè", spoken: "yí gè", kind: "beforeFourth", meaning: localized("一个", "한 개", "one item") },
  { word: "一月", written: "yī yuè", spoken: "yí yuè", kind: "beforeFourth", meaning: localized("一月", "1월", "January") },
  { word: "一样", written: "yī yàng", spoken: "yí yàng", kind: "beforeFourth", meaning: localized("一样", "같다", "the same") },
  { word: "一半", written: "yī bàn", spoken: "yí bàn", kind: "beforeFourth", meaning: localized("一半", "절반", "half") },
  { word: "一天", written: "yī tiān", spoken: "yì tiān", kind: "beforeOthers", meaning: localized("一天", "하루", "one day") },
  { word: "一年", written: "yī nián", spoken: "yì nián", kind: "beforeOthers", meaning: localized("一年", "일 년", "one year") },
  { word: "一起", written: "yī qǐ", spoken: "yì qǐ", kind: "beforeOthers", meaning: localized("一起", "함께", "together") },
  { word: "一条", written: "yī tiáo", spoken: "yì tiáo", kind: "beforeOthers", meaning: localized("一条", "한 개/마리", "one (measure word)") },
] as const;

const wordSandhiPractice = {
  bu: [
    { id: "bu-hao", word: "不好", written: "bù hǎo", spoken: "bù hǎo", audioText: "不好", targetSyllableIndex: 0, choices: ["bù hǎo", "bú hǎo"], correct: 0 },
    { id: "bu-dui", word: "不对", written: "bù duì", spoken: "bú duì", audioText: "不对", targetSyllableIndex: 0, choices: ["bù duì", "bú duì"], correct: 1 },
    { id: "bu-gao", word: "不高", written: "bù gāo", spoken: "bù gāo", audioText: "不高", targetSyllableIndex: 0, choices: ["bù gāo", "bú gāo"], correct: 0 },
    { id: "bu-mang", word: "不忙", written: "bù máng", spoken: "bù máng", audioText: "不忙", targetSyllableIndex: 0, choices: ["bù máng", "bú máng"], correct: 0 },
    { id: "bu-shi", word: "不是", written: "bù shì", spoken: "bú shì", audioText: "不是", targetSyllableIndex: 0, choices: ["bù shì", "bú shì"], correct: 1 },
  ],
  yi: [
    { id: "yi-ban", word: "一半", written: "yī bàn", spoken: "yí bàn", audioText: "一半", targetSyllableIndex: 0, choices: ["yí bàn", "yì bàn"], correct: 0 },
    { id: "yi-tian", word: "一天", written: "yī tiān", spoken: "yì tiān", audioText: "一天", targetSyllableIndex: 0, choices: ["yí tiān", "yì tiān"], correct: 1 },
    { id: "yi-nian", word: "一年", written: "yī nián", spoken: "yì nián", audioText: "一年", targetSyllableIndex: 0, choices: ["yí nián", "yì nián"], correct: 1 },
    { id: "yi-qi", word: "一起", written: "yī qǐ", spoken: "yì qǐ", audioText: "一起", targetSyllableIndex: 0, choices: ["yí qǐ", "yì qǐ"], correct: 1 },
    { id: "yi-ge", word: "一个", written: "yī gè", spoken: "yí gè", audioText: "一个", targetSyllableIndex: 0, choices: ["yí gè", "yì gè"], correct: 0 },
  ],
} as const;

function stripDisplayTone(syllable: string) {
  return syllable.normalize("NFD").replace(/[\u0300\u0301\u0304\u030c]/g, "").normalize("NFC");
}

const neutralDongxiExamples = {
  fullTone: {
    audioKey: "neutral:dongxi_full",
    audioSrc: "/audio/pinyin/dongxi-direction.mp3",
    imageSrc: "/assets/neutral/dongxi-direction.png",
  },
  neutralTone: {
    audioKey: "neutral:dongxi_neutral",
    audioSrc: "/audio/pinyin/dongxi-object.mp3",
    imageSrc: "/assets/neutral/dongxi-object.png",
  },
} as const;

const neutralTonePatterns = [
  {
    tone: 1,
    word: "妈妈",
    pinyin: "māma",
    meaning: localized("妈妈", "엄마", "mom"),
    tonePath: "M18 22 L112 22",
    neutralPath: "M112 22 L122 112",
    neutralY: 112,
  },
  {
    tone: 2,
    word: "爷爷",
    pinyin: "yéye",
    meaning: localized("爷爷", "할아버지", "grandpa"),
    tonePath: "M18 82 L112 22",
    neutralPath: "M112 22 L122 82",
    neutralY: 82,
  },
  {
    tone: 3,
    word: "奶奶",
    pinyin: "nǎinai",
    meaning: localized("奶奶", "할머니", "grandma"),
    tonePath: "M18 112 C48 140 76 143 96 138",
    neutralPath: "M96 138 Q110 76 122 52",
    neutralY: 52,
  },
  {
    tone: 4,
    word: "爸爸",
    pinyin: "bàba",
    meaning: localized("爸爸", "아빠", "dad"),
    tonePath: "M18 22 L112 138",
    neutralPath: "M112 138 L122 138",
    neutralY: 138,
  },
];

const neutralPracticePairs: NeutralPracticeItem[][] = [
  [
    { id: "erzi", word: "儿子", pinyin: "érzi", neutral: true, tts: "儿子", meaning: localized("儿子", "아들", "son") },
    { id: "caizi", word: "才子", pinyin: "cáizǐ", neutral: false, tts: "才子", meaning: localized("才子", "재능 있는 사람", "talented person") },
  ],
  [
    { id: "zouba", word: "走吧", pinyin: "zǒuba", neutral: true, tts: "走吧", meaning: localized("走吧", "가자", "let's go") },
    { id: "haoba", word: "好吧", pinyin: "hǎoba", neutral: true, tts: "好吧", meaning: localized("好吧", "좋아", "okay") },
  ],
  [
    { id: "tade", word: "他的", pinyin: "tāde", neutral: true, tts: "他的", meaning: localized("他的", "그의", "his") },
    { id: "daode", word: "道德", pinyin: "dàodé", neutral: false, tts: "道德", meaning: localized("道德", "도덕", "morality") },
  ],
  [
    { id: "toufa", word: "头发", pinyin: "tóufa", neutral: true, tts: "头发", meaning: localized("头发", "머리카락", "hair") },
    { id: "shitou", word: "石头", pinyin: "shítou", neutral: true, tts: "石头", meaning: localized("石头", "돌", "stone") },
  ],
  [
    { id: "didao-authentic", word: "地道", sentencePrefix: "味道很", pinyin: "Wèidào hěn dìdao", neutral: true, tts: "味道很地道", meaning: localized("正宗", "본고장의", "authentic") },
    { id: "didao-tunnel", word: "地道", sentencePrefix: "地下的", pinyin: "Dìxià de dìdào", neutral: false, tts: "地下的地道", meaning: localized("地下通道", "지하도", "tunnel") },
  ],
];

const pinyinPotionArtwork: Record<PotionGameStatus, string> = {
  setup: "/assets/games/pinyin-poison/witch-pig.png",
  poisonSetup: "/assets/games/pinyin-poison/witch-pig.png",
  play: "/assets/games/pinyin-poison/witch-pig.png",
  selected: "/assets/games/pinyin-poison/witch-pig.png",
  safe: "/assets/games/pinyin-poison/witch-pig.png",
  poison: "/assets/games/pinyin-poison/poison-skull.png",
  result: "/assets/games/pinyin-poison/witch-pig.png",
};

const potionBoardCounts: Record<PotionBoardSize, number> = { small: 16, standard: 30, large: 48 };

function potionBoardPool(category: PotionContentCategory): PotionBoardCell[] {
  const pairs = syllableRows.flatMap((row) => Object.entries(row.cells).map(([initial, syllable]) => ({
    id: `pair-${initial}-${row.final}`,
    label: `${initial} + ${row.final}`,
    audioText: syllable,
  })));
  const syllables = pairs.map((item) => ({
    ...item,
    id: item.id.replace("pair-", "syllable-"),
    label: item.audioText ?? item.label,
  }));

  if (category === "initials") return languagePack.initials.items.map((initial) => ({ id: `initial-${initial}`, label: initial, audioText: initial }));
  if (category === "finals") return Object.values(languagePack.finals).flat().map((final) => ({ id: `final-${final}`, label: final, audioText: final }));
  if (category === "pairs") return pairs;
  if (category === "tones") return syllables.map((item, index) => {
    const tone = ((index % 4) + 1) as 1 | 2 | 3 | 4;
    const marked = applyToneMark(item.audioText ?? "", tone);
    return { ...item, id: `${item.id}-tone-${tone}`, label: marked, audioText: marked };
  });
  return syllables;
}

function createPotionBoard(category: PotionContentCategory, size: PotionBoardSize) {
  const pool = shuffle(potionBoardPool(category));
  const count = potionBoardCounts[size];
  return Array.from({ length: count }, (_, index) => {
    const item = pool[index % pool.length];
    return { ...item, id: `${item.id}-${index}` };
  });
}

const practiceUi: Record<Language, {
  labels: Record<PracticeKind, string>;
  subtitles: Record<PracticeKind, string>;
  listen: string;
  choose: string;
  next: string;
  focus: string;
  phrase: string;
  pinyinPrompt: string;
  placeholder: string;
  typingHint: string;
  comingSoonTitle: string;
  comingSoonBody: string;
}> = {
  zh: {
    labels: {
      loanwordListening: "音译词挑战",
      tongueTwisterReading: "绕口令",
      dailySpeaking: "日常用语",
      selfIntroSpeaking: "自我介绍",
      mandarinPronunciation: "普通话发音闯关",
      typingWriting: "打字练习",
      playGameList: "游戏区",
      playComingSoon: "女巫的拼音毒药",
      playBeatChallenge: "拼音节奏挑战",
      playRoadTrip: "拼音飙车赛",
      playBingo: "拼音 BINGO",
      playUno: "拼音UNO",
      playPowerCup: "拼音超能杯",
    },
    subtitles: {
      loanwordListening: "听主题音乐，寻找对应的中文拼音，再大声读出来。",
      tongueTwisterReading: "选择难度和速度，在倒计时结束前完成整段绕口令。",
      dailySpeaking: "听一句、跟读一句，把表达用于真实对话。",
      selfIntroSpeaking: "按顺序练习一段完整的中文自我介绍。",
      mandarinPronunciation: "别总使劲儿用喉咙发音！",
      typingWriting: "根据汉字输入带声调的完整拼音。",
      playGameList: "选择一个游戏开始。",
      playComingSoon: "读出拼音，轮流避开对方藏起来的毒药。",
      playBeatChallenge: "跟着节拍读出高亮的拼音格。",
      playRoadTrip: "跟着小车读出停靠格的拼音，冲向终点。",
      playBingo: "自己选格，先读出来，再连成一线。",
      playUno: "按声调颜色或基础音节接牌，先读出来再出牌。",
      playPowerCup: "选出动物运动员，完成拼音挑战，掷骰冲向冠军。",
    },
    listen: "听发音",
    choose: "选择答案",
    next: "下一题",
    focus: "重点音",
    phrase: "练习句",
    pinyinPrompt: "输入拼音",
    placeholder: "例如：hànbǎobāo",
    typingHint: "提示",
    comingSoonTitle: "游戏区正在设计",
    comingSoonBody: "这里先保留为“玩”。后续会加入规则明确、可以记录成绩的拼音游戏。",
  },
  ko: {
    labels: {
      loanwordListening: "음역어 챌린지",
      tongueTwisterReading: "잰말놀이",
      dailySpeaking: "일상 표현",
      selfIntroSpeaking: "자기소개",
      mandarinPronunciation: "표준 중국어 발음 챌린지",
      typingWriting: "타이핑 연습",
      playGameList: "게임 목록",
      playComingSoon: "마녀의 병음 독약",
      playBeatChallenge: "병음 리듬 챌린지",
      playRoadTrip: "병음 레이싱",
      playBingo: "병음 빙고",
      playUno: "병음 UNO",
      playPowerCup: "병음 파워 컵",
    },
    subtitles: {
      loanwordListening: "테마 음악을 듣고 알맞은 중국어 병음을 찾은 뒤 소리 내어 읽어 보세요.",
      tongueTwisterReading: "난이도와 속도를 고르고 제한 시간 안에 잰말놀이를 끝까지 읽어 보세요.",
      dailySpeaking: "한 문장씩 듣고 따라 말하며 실제 대화에 활용해 보세요.",
      selfIntroSpeaking: "완전한 중국어 자기소개를 순서대로 연습해 보세요.",
      mandarinPronunciation: "목에 힘을 주어 소리 내지 마세요!",
      typingWriting: "한자를 보고 성조가 있는 병음을 입력하세요.",
      playGameList: "게임을 선택하세요.",
      playComingSoon: "병음을 읽고 번갈아 독약을 피해 보세요.",
      playBeatChallenge: "박자에 맞춰 강조된 병음을 읽어 보세요.",
      playRoadTrip: "작은 차를 따라 멈춘 칸의 병음을 읽고 결승선까지 달려가요.",
      playBingo: "칸을 고르고 먼저 읽은 뒤 한 줄을 만드세요.",
      playUno: "성조 색 또는 기본 음절을 맞춰 먼저 읽고 카드를 내세요.",
      playPowerCup: "동물 선수를 고르고 병음 도전을 완성해 주사위로 우승을 향해 달려요.",
    },
    listen: "발음 듣기",
    choose: "정답 선택",
    next: "다음 문제",
    focus: "집중 발음",
    phrase: "연습 문장",
    pinyinPrompt: "병음 입력",
    placeholder: "예: hànbǎobāo",
    typingHint: "힌트",
    comingSoonTitle: "게임을 준비하고 있어요",
    comingSoonBody: "지금은 ‘놀이’ 자리만 마련했습니다. 이후 점수를 기록할 수 있는 병음 게임을 추가합니다.",
  },
  en: {
    labels: {
      loanwordListening: "Loanword Challenge",
      tongueTwisterReading: "Tongue Twisters",
      dailySpeaking: "Daily Phrases",
      selfIntroSpeaking: "Self Introduction",
      mandarinPronunciation: "Mandarin Pronunciation Challenge",
      typingWriting: "Typing Practice",
      playGameList: "Games",
      playComingSoon: "Pinyin Poison",
      playBeatChallenge: "Pinyin Beat Challenge",
      playRoadTrip: "Pinyin Road Trip",
      playBingo: "Pinyin Bingo",
      playUno: "Pinyin UNO",
      playPowerCup: "Pinyin Power Cup",
    },
    subtitles: {
      loanwordListening: "Hear the theme, find its Chinese pinyin, then read it aloud.",
      tongueTwisterReading: "Choose a level and speed, then finish the tongue twister before time runs out.",
      dailySpeaking: "Listen and repeat one useful phrase at a time.",
      selfIntroSpeaking: "Practise a complete Chinese self-introduction in order.",
      mandarinPronunciation: "Do not force every sound from your throat!",
      typingWriting: "Type the complete pinyin with tone marks for each word.",
      playGameList: "Choose a game to begin.",
      playComingSoon: "Read the pinyin and take turns avoiding hidden poison.",
      playBeatChallenge: "Read each highlighted pinyin tile on the beat.",
      playRoadTrip: "Follow the car, read the pinyin where it stops, and race to the finish.",
      playBingo: "Choose a tile, read it first, then make a line.",
      playUno: "Match tone colors or base syllables, then read before you play.",
      playPowerCup: "Choose animal athletes, complete pinyin challenges, and roll toward the cup.",
    },
    listen: "Listen",
    choose: "Choose an answer",
    next: "Next",
    focus: "Focus sounds",
    phrase: "Practice phrase",
    pinyinPrompt: "Type pinyin",
    placeholder: "e.g. hànbǎobāo",
    typingHint: "Hint",
    comingSoonTitle: "Game in progress",
    comingSoonBody: "This space is reserved for Play. A rule-based pinyin game with score tracking will be added later.",
  },
};

const loanwordUi: Record<Language, {
  audiences: [string, string];
  levelMode: string;
  allMode: string;
  levels: string[];
  levelDescriptions: string[];
  instruction: string;
  playAudio: string;
  pauseAudio: string;
  replayAudio: string;
  playing: string;
  shuffle: string;
  question: string;
  score: string;
  correct: string;
  tryAgain: string;
  readAloud: string;
  next: string;
  revealLabel: string;
  allHint: string;
}> = {
  zh: {
    audiences: ["儿童版", "大人版"],
    levelMode: "分级闯关",
    allMode: "12词混排",
    levels: ["初级", "中级", "高级"],
    levelDescriptions: ["熟悉、较短的名称", "多音节名称", "长词与复杂韵母"],
    instruction: "只听声音，找拼音",
    playAudio: "播放录音",
    pauseAudio: "暂停录音",
    replayAudio: "再听一次",
    playing: "播放中",
    shuffle: "重新打乱",
    question: "题目",
    score: "答对",
    correct: "找到了！现在大声读出来",
    tryAgain: "再听一次，重新找找看",
    readAloud: "听标准读音并跟读",
    next: "下一题",
    revealLabel: "答案",
    allHint: "12个拼音全部打乱，每段录音只对应其中一张卡片。",
  },
  ko: {
    audiences: ["어린이판", "성인판"],
    levelMode: "단계별 도전",
    allMode: "12개 전체 도전",
    levels: ["초급", "중급", "고급"],
    levelDescriptions: ["익숙하고 짧은 이름", "여러 음절로 된 이름", "긴 단어와 복잡한 운모"],
    instruction: "들어 보고 병음을 고르세요",
    playAudio: "음원 재생",
    pauseAudio: "음원 일시 정지",
    replayAudio: "다시 듣기",
    playing: "재생 중",
    shuffle: "다시 섞기",
    question: "문제",
    score: "정답",
    correct: "찾았어요! 이제 큰 소리로 읽어 보세요",
    tryAgain: "다시 듣고 한 번 더 찾아보세요",
    readAloud: "표준 발음을 듣고 따라 읽기",
    next: "다음 문제",
    revealLabel: "정답",
    allHint: "12개의 병음이 모두 섞여 있으며, 각 음원은 그중 한 카드와 연결됩니다.",
  },
  en: {
    audiences: ["Kids", "Adults"],
    levelMode: "Level Challenge",
    allMode: "All 12",
    levels: ["Easy", "Medium", "Hard"],
    levelDescriptions: ["Familiar, shorter names", "Multi-syllable names", "Long words and complex finals"],
    instruction: "Listen, then choose the pinyin",
    playAudio: "Play audio",
    pauseAudio: "Pause audio",
    replayAudio: "Listen again",
    playing: "Playing",
    shuffle: "Shuffle again",
    question: "Question",
    score: "Correct",
    correct: "You found it! Now read it aloud",
    tryAgain: "Listen again and take another look",
    readAloud: "Hear the Mandarin name and repeat",
    next: "Next",
    revealLabel: "Answer",
    allHint: "All 12 pinyin cards are shuffled. Each audio clip matches one card.",
  },
};

const selfIntroductionLines = [
  {
    zh: "你好！",
    pinyin: "Nǐ hǎo!",
    meaning: localized("你好！", "안녕하세요!", "Hello!"),
  },
  {
    zh: "我叫____。",
    pinyin: "Wǒ jiào ____.",
    meaning: localized("我叫____。", "제 이름은 ____이에요.", "My name is ____."),
  },
  {
    zh: "我是[国家]人。",
    pinyin: "Wǒ shì [guójiā] rén.",
    meaning: localized("我是[国家]人。", "저는 [나라] 사람이에요.", "I am from [country]."),
  },
  {
    zh: "我____岁了。",
    pinyin: "Wǒ ____ suì le.",
    meaning: localized("我____岁了。", "저는 ____살이에요.", "I am ____ years old."),
  },
  {
    zh: "我家有____口人。",
    pinyin: "Wǒ jiā yǒu ____ kǒu rén.",
    meaning: localized("我家有____口人。", "우리 가족은 ____명이에요.", "There are ____ people in my family."),
  },
  {
    zh: "我喜欢____。",
    pinyin: "Wǒ xǐhuan ____.",
    meaning: localized("我喜欢____。", "저는 ____을/를 좋아해요.", "I like ____."),
  },
  {
    zh: "我喜欢吃____。",
    pinyin: "Wǒ xǐhuan chī ____.",
    meaning: localized("我喜欢吃____。", "저는 ____ 먹는 것을 좋아해요.", "I like eating ____."),
  },
  {
    zh: "我喜欢喝____。",
    pinyin: "Wǒ xǐhuan hē ____.",
    meaning: localized("我喜欢喝____。", "저는 ____ 마시는 것을 좋아해요.", "I like drinking ____."),
  },
  {
    zh: "很高兴认识你！",
    pinyin: "Hěn gāoxìng rènshi nǐ!",
    meaning: localized("很高兴认识你！", "만나서 반가워요!", "Nice to meet you!"),
  },
];

function shuffle<T>(items: T[]) {
  return [...items].sort(() => Math.random() - 0.5);
}

const initialTtsText: Record<string, string> = {
  b: "玻", p: "坡", m: "摸", f: "佛", d: "得", t: "特", n: "讷", l: "勒",
  g: "哥", k: "科", h: "喝", j: "基", q: "欺", x: "希", zh: "知", ch: "吃",
  sh: "诗", r: "日", z: "资", c: "雌", s: "思", y: "衣", w: "乌",
};

let speechRequestId = 0;
let manualSpeechAudio: HTMLAudioElement | null = null;

function manualRecordingPath(text: string) {
  const entry = manualAudioEntryForText(text);
  return entry ? getPinyinAudioUrl(`manual:${entry.text}`, entry.path) : undefined;
}

function recordingPathForAudioKey(audioKey: string) {
  if (audioKey.startsWith("manual:")) {
    return manualRecordingPath(audioKey.slice("manual:".length));
  }
  if (audioKey.startsWith("pinyin:")) {
    const key = audioKey.slice("pinyin:".length);
    return getPinyinAudioUrl(audioKey, pinyinAudioManifest[key]);
  }
  return undefined;
}

function initialExampleRecordingSources(initial: string) {
  const entry = initialExampleWordAudioByInitial[initial];
  if (!entry) return [];

  // A teacher-uploaded complete word always takes priority over bundled audio.
  const remoteWordRecording = getPinyinAudioOverride(entry.wordAudioKey)?.remoteUrl;
  if (remoteWordRecording) return [remoteWordRecording];

  const directStaticRecording = recordingPathForAudioKey(entry.wordAudioKey);
  if (directStaticRecording) return [directStaticRecording];

  return entry.fallbackAudioKeys
    .map(recordingPathForAudioKey)
    .filter((recording): recording is string => Boolean(recording));
}

function scoreMandarinVoice(voice: SpeechSynthesisVoice) {
  const lang = voice.lang.toLowerCase().replace("_", "-");
  const name = voice.name.toLowerCase();
  if (!lang.startsWith("zh") && !lang.startsWith("cmn")) return -1;

  let score = lang === "zh-cn" || lang === "cmn-cn" ? 120 : 45;
  if (/xiaoxiao|yunxi|yunyang|xiaoyi/.test(name)) score += 100;
  if (/ting-ting|tingting|普通话|mandarin/.test(name)) score += 75;
  if (/natural|neural|online/.test(name)) score += 60;
  if (/cantonese|hong kong|taiwan|sin-ji|mei-jia/.test(name)) score -= 70;
  return score;
}

function naturalMandarinVoice() {
  return window.speechSynthesis
    .getVoices()
    .map((voice) => ({ voice, score: scoreMandarinVoice(voice) }))
    .filter(({ score }) => score >= 0)
    .sort((a, b) => b.score - a.score)[0]?.voice ?? null;
}

function prepareTtsText(text: string) {
  const normalized = sanitizeSpeechText(text).replace(/v/g, "ü");
  if (initialTtsText[normalized]) return initialTtsText[normalized];
  if (/^[a-zü]+$/i.test(normalized) && !/[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/i.test(normalized)) {
    return applyToneMark(normalized.toLowerCase(), 1);
  }
  return normalized;
}

function sanitizeSpeechText(text: string) {
  return text
    .replace(/[_＿]{2,}/gu, "")
    .replace(/\s+([，。！？,.!?])/gu, "$1")
    .replace(/\s{2,}/gu, " ")
    .trim();
}

function speakWhenReady(text: string, requestId: number, attempt = 0) {
  if (requestId !== speechRequestId) return;
  const synth = window.speechSynthesis;
  const voices = synth.getVoices();
  if (!voices.length && attempt < 5) {
    window.setTimeout(() => speakWhenReady(text, requestId, attempt + 1), 120);
    return;
  }

  const preparedText = prepareTtsText(text);
  const utterance = new SpeechSynthesisUtterance(preparedText);
  const voice = naturalMandarinVoice();
  if (voice) utterance.voice = voice;
  utterance.lang = voice?.lang ?? "zh-CN";
  utterance.rate = initialTtsText[text.trim()] ? 0.82 : preparedText.length <= 2 ? 0.86 : 0.92;
  utterance.pitch = 1;
  utterance.volume = 1;
  synth.speak(utterance);
}

function speak(text: string) {
  if (typeof window === "undefined") return;
  const speechText = sanitizeSpeechText(text);
  if (!speechText) return;
  const manualRecording = manualRecordingPath(speechText);
  if (manualRecording) {
    window.speechSynthesis?.cancel();
    manualSpeechAudio?.pause();
    manualSpeechAudio = new Audio(manualRecording);
    manualSpeechAudio.preload = "auto";
    manualSpeechAudio.currentTime = 0;
    void manualSpeechAudio.play().catch(() => undefined);
    return;
  }
  if (!("speechSynthesis" in window)) return;
  const requestId = ++speechRequestId;
  window.speechSynthesis.cancel();
  window.setTimeout(() => speakWhenReady(speechText, requestId), 40);
}

function openCoinAudioContext() {
  if (typeof window === "undefined") return null;
  const AudioContextClass = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioContextClass) return null;
  try {
    const context = new AudioContextClass();
    void context.resume().catch(() => undefined);
    return context;
  } catch {
    return null;
  }
}

function playCoinSound(sharedContext?: AudioContext | null) {
  const context = sharedContext ?? openCoinAudioContext();
  if (!context) return;
  if (context.state === "suspended") void context.resume().catch(() => undefined);
  const gain = context.createGain();
  gain.connect(context.destination);
  gain.gain.setValueAtTime(0.0001, context.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.10, context.currentTime + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.32);
  [880, 1320].forEach((frequency, index) => {
    const oscillator = context.createOscillator();
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(frequency, context.currentTime + index * 0.08);
    oscillator.connect(gain);
    oscillator.start(context.currentTime + index * 0.08);
    oscillator.stop(context.currentTime + 0.28 + index * 0.08);
    if (index === 1) {
      oscillator.onended = () => {
        gain.disconnect();
        if (!sharedContext) void context.close().catch(() => undefined);
      };
    }
  });
}

function toneCards(finalName: string) {
  return [1, 2, 3, 4].map((tone) => applyToneMark(finalName, tone));
};

const finalAudioAliases: Record<string, string> = {
  i: "yi",
  u: "wu",
  v: "yu",
  ia: "ya",
  iao: "yao",
  ian: "yan",
  iang: "yang",
  iong: "yong",
  ua: "wa",
  uo: "wo",
  uai: "wai",
  uan: "wan",
  uang: "wang",
  ve: "ve",
  van: "yuan",
  vn: "yun",
};

// Teaching-final recordings are distinct from zero-initial spelling forms.
// `ie` therefore resolves to its own human recording, never `ye`.
const directFinalAudioKeys: Partial<Record<string, string>> = {
  ie: "ie",
};

const finalAudioIds = new Set([...Object.values(finalCategoryData).flat(), "v", "ve", "van", "vn"]);

function pinyinAudioKey(value: string) {
  const normalized = value.trim().toLowerCase().normalize("NFC");
  const decomposed = normalized.normalize("NFD");
  const toneMark = decomposed.match(/[\u0304\u0301\u030c\u0300]/u)?.[0];
  const tone = toneMark ? ({ "\u0304": 1, "\u0301": 2, "\u030c": 3, "\u0300": 4 } as const)[toneMark as "\u0304" | "\u0301" | "\u030c" | "\u0300"] : undefined;
  const plain = decomposed
    .replace(/u\u0308/gu, "v")
    .replace(/[\u0300-\u036f]/gu, "")
    .replace(/[^a-zv]/gu, "");
  return { plain, tone };
}

function pinyinRecordingPath(value: string) {
  const { plain, tone } = pinyinAudioKey(value);
  const key = `${plain}${tone ? `-${tone}` : ""}`;
  return getPinyinAudioUrl(`pinyin:${key}`, pinyinAudioManifest[key]);
}

function finalRecordingPath(value: string) {
  const { plain, tone } = pinyinAudioKey(value);
  if (!finalAudioIds.has(plain)) return pinyinRecordingPath(value);
  const manifestKey = directFinalAudioKeys[plain] ?? finalAudioAliases[plain] ?? plain;
  const key = `${manifestKey}${tone ? `-${tone}` : ""}`;
  const fallback = pinyinAudioManifest[key] ?? `/audio/pinyin/${plain}${tone ? `-${tone}` : ""}.mp3`;
  return getPinyinAudioUrl(`pinyin:${key}`, fallback);
}

function initialRecordingPath(initial: string) {
  // These clips contain the isolated initial sound, rather than a spelling
  // syllable (for example b, not bo).
  return getPinyinAudioUrl(`initial:${initial}`, `/audio/initials-v2/${initial}.m4a`);
}

function toneRecordingPath(tone: string) {
  const recordedPath = pinyinRecordingPath(tone);
  if (recordedPath) return recordedPath;
  const { tone: toneNumber } = pinyinAudioKey(tone);
  return toneNumber ? `/audio/pinyin/a-${toneNumber}.mp3` : undefined;
}

const simpleFinalMouthImages: Record<string, string> = {
  a: "/assets/finals/mouths/a.png",
  o: "/assets/finals/mouths/o.png",
  e: "/assets/finals/mouths/e.png",
  i: "/assets/finals/mouths/i.png",
  u: "/assets/finals/mouths/u.png",
  ü: "/assets/finals/mouths/v.png",
};

const simpleFinalPronunciationHints = {
  a: { en: 'as in "father"', ko: "아" },
  o: { en: 'like "aw"', ko: "오어" },
  e: { en: 'sounds like "uh"', ko: "으어" },
  i: { en: 'like a long "ee"', ko: "이" },
  u: { en: 'like the "oo" in "loop"', ko: "우" },
  ü: { en: 'say "ee", then round your lips', ko: "이 → 입술을 둥글게 = 위" },
} as const;

function SimpleFinalPronunciationHint({
  finalKey,
  mode,
  onModeChange,
}: {
  finalKey: string;
  mode: PronunciationMode;
  onModeChange: (mode: PronunciationMode) => void;
}) {
  const hint = simpleFinalPronunciationHints[finalKey as keyof typeof simpleFinalPronunciationHints];
  if (!hint) return null;
  const referenceText = mode ? hint[mode] : "";

  return (
    <div className="simple-final-hint" aria-label="Pronunciation hint">
      <div className={`simple-final-hint__result ${mode ? `mode-${mode}` : "empty"}`} lang={mode === "ko" ? "ko" : undefined}>
        {referenceText}
      </div>
      <div className="simple-final-hint__switcher">
        <button
          className={mode === "ko" ? "active" : ""}
          onClick={() => onModeChange(mode === "ko" ? null : "ko")}
          aria-label="Korean pronunciation reference"
        >
          한
        </button>
        <button
          className={mode === "en" ? "active" : ""}
          onClick={() => onModeChange(mode === "en" ? null : "en")}
          aria-label="English pronunciation reference"
        >
          ENG
        </button>
      </div>
    </div>
  );
}

type LearnMarkState = "none" | "done" | "hard";

function normalizeLearnMarks(value: unknown): Record<string, Exclude<LearnMarkState, "none">> {
  if (Array.isArray(value)) {
    return Object.fromEntries(value.filter((id): id is string => typeof id === "string").map((id) => [id, "done"]));
  }
  if (!value || typeof value !== "object") return {};
  return Object.fromEntries(
    Object.entries(value).filter((entry): entry is [string, "done" | "hard"] => entry[1] === "done" || entry[1] === "hard"),
  );
}

function syllableToneCards(syllable: string) {
  if (!syllable) return [];
  return [1, 2, 3, 4].map((tone) => applyToneMark(syllable, tone));
}

function applyToneMark(syllable: string, tone: number) {
  return addToneMark(syllable, tone);
}

function typingAnswer(exercise: TypingExercise) {
  return exercise.syllables.map((syllable) => applyToneMark(syllable.base, syllable.tone)).join("");
}

function typingNumericAnswer(exercise: TypingExercise) {
  return exercise.syllables.map((syllable) => `${syllable.base}${syllable.tone === 5 ? 0 : syllable.tone}`).join("");
}

const classroomRaceBank: RaceBankItem[] = typingPool.map((exercise) => ({
  id: exercise.id,
  hanzi: exercise.zh,
  pinyin: typingAnswer(exercise),
  numeric: typingNumericAnswer(exercise),
  source: exercise.source,
  audio: manualAudioEntryForText(exercise.zh)?.path,
}));

function normalizeTypingInput(value: string) {
  return value.toLowerCase().replace(/[\s'’]/g, "");
}

function spellFinalLabel(finalName: string) {
  return finalName;
}

function splitPinyinForInitial(pinyin: string, initial: string) {
  const start = pinyin.toLowerCase().indexOf(initial.toLowerCase());
  if (start === -1) return { before: "", focus: "", after: pinyin };
  return {
    before: pinyin.slice(0, start),
    focus: pinyin.slice(start, start + initial.length),
    after: pinyin.slice(start + initial.length),
  };
}

function LessonSlideNav({
  index,
  total,
  copy,
  onChange,
}: {
  index: number;
  total: number;
  copy: (typeof lessonSlideUi)[Language];
  onChange: (next: number) => void;
}) {
  return (
    <div className="lesson-slide-nav">
      <CartoonArrowButton direction="back" label={copy.previous} onClick={() => onChange(Math.max(0, index - 1))} disabled={index === 0} />
      <span>{index + 1} / {total}</span>
      <CartoonArrowButton direction="next" label={copy.next} onClick={() => onChange(Math.min(total - 1, index + 1))} disabled={index === total - 1} />
    </div>
  );
}

function ToneShapeIcon({
  tone,
  label,
  className = "",
}: {
  tone: 1 | 2 | 3 | 4;
  label?: string;
  className?: string;
}) {
  const shapes = {
    1: { path: "M10 17 H86", arrow: "82,12 88,17 82,22" },
    2: { path: "M10 37 L82 11", arrow: "76,10 84,10 81,18" },
    3: { path: "M10 14 C28 38 48 42 62 29 C70 22 77 15 84 10", arrow: "77,11 85,9 83,18" },
    4: { path: "M10 10 L82 36", arrow: "77,29 84,38 74,38" },
  } as const;
  const shape = shapes[tone];

  return (
    <span className={`tone-shape-icon tone-shape-icon-${tone} ${className}`.trim()} aria-label={label}>
      <svg viewBox="0 0 96 48" aria-hidden="true" focusable="false">
        <path d={shape.path} />
        <polyline points={shape.arrow} />
      </svg>
      {label && <small>{label}</small>}
    </span>
  );
}

type ToneValue = 55 | 35 | 214 | 51 | 21;
type TonePitch = 1 | 2 | 3 | 4 | 5;

type TonePath = {
  solid: string;
  dashed?: string;
};

const toneGraphTop = 24;
const toneGraphBottom = 144;
const toneGraphScale: TonePitch[] = [5, 4, 3, 2, 1];

function toneGraphY(pitch: TonePitch) {
  return toneGraphBottom - ((pitch - 1) / 4) * (toneGraphBottom - toneGraphTop);
}

function toneGraphSlot(slot: number, mode: "single" | "pair") {
  if (mode === "pair") {
    const start = slot === 0 ? 22 : 170;
    const end = slot === 0 ? 151 : 299;
    return { start, end, middle: (start + end) / 2 };
  }

  return { start: 24, end: 296, middle: 160 };
}

function getTonePath(tone: ToneValue, slot = 0, mode: "single" | "pair" = "single"): TonePath {
  const { start, end, middle } = toneGraphSlot(slot, mode);
  const descent = `M${start} ${toneGraphY(2)} C${start + (middle - start) * 0.34} ${toneGraphY(2) + 16} ${start + (middle - start) * 0.7} ${toneGraphY(1)} ${middle} ${toneGraphY(1)}`;
  const rise = `M${middle} ${toneGraphY(1)} C${middle + (end - middle) * 0.32} ${toneGraphY(1)} ${middle + (end - middle) * 0.7} ${toneGraphY(4)} ${end} ${toneGraphY(4)}`;

  switch (tone) {
    case 55:
      return { solid: `M${start} ${toneGraphY(5)} H${end}` };
    case 35:
      return { solid: `M${start} ${toneGraphY(3)} Q${middle} ${toneGraphY(4)} ${end} ${toneGraphY(5)}` };
    case 214:
      return { solid: `${descent} ${rise.replace(/^M[^ ]+ [^ ]+ /, "")}` };
    case 21:
      return { solid: descent, dashed: rise };
    case 51:
      return { solid: `M${start} ${toneGraphY(5)} L${end} ${toneGraphY(1)}` };
  }
}

function ToneGraph({
  tones,
  mode = "single",
  labels = [],
  ariaLabel,
}: {
  tones: ToneValue[];
  mode?: "single" | "pair";
  labels?: string[];
  ariaLabel: string;
}) {
  return (
    <svg className={`tone-graph tone-graph-${mode}`} viewBox="0 0 320 170" role="img" aria-label={ariaLabel}>
      {toneGraphScale.map((pitch) => (
        <g key={pitch} className="tone-graph-gridline">
          {(() => {
            const y = toneGraphY(pitch);
            return <><line x1="12" y1={y} x2="308" y2={y} /><text x="304" y={y - 5} textAnchor="end">{pitch}</text></>;
          })()}
        </g>
      ))}
      {tones.map((tone, index) => {
        const path = getTonePath(tone, index, mode);
        const className = `tone-graph-curve tone-graph-${tone}`;
        return (
          <g key={`${tone}-${index}`}>
            <path className={className} d={path.solid} />
            {path.dashed && <path className={`${className} tone-graph-half-third-dashed`} d={path.dashed} />}
          </g>
        );
      })}
      {labels.map((label, index) => <text key={`${label}-${index}`} className={`tone-graph-label tone-graph-label-${tones[index] ?? tones[0]}`} x={mode === "pair" ? (index === 0 ? 88 : 235) : 160} y="164" textAnchor="middle">{label}</text>)}
    </svg>
  );
}

function ToneComparisonCard({
  title,
  pinyin,
  graph,
  accent = "written",
  onPlay,
  listenLabel,
}: {
  title: string;
  pinyin: React.ReactNode;
  graph: React.ReactNode;
  accent?: "written" | "spoken";
  onPlay: () => void;
  listenLabel: string;
}) {
  return (
    <article className={`tone-comparison-card tone-comparison-card-${accent}`}>
      <header className="tone-comparison-header">
        <span>{title}</span>
        <strong>{pinyin}</strong>
      </header>
      <div className="tone-comparison-graph">{graph}</div>
      <footer className="tone-comparison-footer">
        <button onClick={onPlay} aria-label={listenLabel}>
          <img src="/icons/listen.png" alt="" />
        </button>
      </footer>
    </article>
  );
}

function SandhiFormulaArrow() {
  return (
    <svg className="bu-sandhi-formula-arrow" viewBox="0 0 50 28" aria-hidden="true" focusable="false">
      <path d="M3 14 H42" />
      <polyline points="32,5 42,14 32,23" />
    </svg>
  );
}

function BuSandhiLearnModule({
  locale,
  copy,
  onSpeak,
}: {
  locale: UiLocale;
  copy: (typeof toneSandhiUi)[Language];
  onSpeak: (text: string) => void;
}) {
  const visualCopy = buSandhiVisualUi[locale];
  const [expandedGroup, setExpandedGroup] = useState<"fourth" | "other" | null>(null);
  const exampleGroups = [
    {
      key: "fourth" as const,
      title: visualCopy.fourthExamples,
      items: buSandhiExamples.filter((example) => example.change),
      changed: true,
    },
    {
      key: "other" as const,
      title: visualCopy.otherExamples,
      items: buSandhiExamples.filter((example) => !example.change),
      changed: false,
    },
  ];

  return (
    <section className="sandhi-word-topic bu-sandhi-visual-topic">
      <section className="bu-sandhi-rule-pair" aria-label={copy.ruleZone}>
        <article className="bu-sandhi-rule-card bu-sandhi-rule-change">
          <h4>{visualCopy.fourthTitle}</h4>
          <div className="bu-sandhi-primary-formula">
            <span className="bu-sandhi-pinyin bu-sandhi-base" data-pinyin-zoom="bù" data-pinyin-speech="不" role="button" tabIndex={0}>bù</span>
            <span className="bu-sandhi-operator">+</span>
            <ToneShapeIcon tone={4} label={visualCopy.toneLabels[3]} />
            <SandhiFormulaArrow />
            <span className="bu-sandhi-pinyin bu-sandhi-changed" data-pinyin-zoom="bú" data-pinyin-speech="不" data-pinyin-interaction="zoom" role="button" tabIndex={0}>bú</span>
            <span className="bu-sandhi-operator">+</span>
            <ToneShapeIcon tone={4} label={visualCopy.toneLabels[3]} />
          </div>
        </article>

        <article className="bu-sandhi-rule-card bu-sandhi-rule-stable">
          <h4>{visualCopy.otherTitle}</h4>
          <div className="bu-sandhi-stable-formulas">
            {([1, 2, 3] as const).map((tone) => (
              <div key={tone}>
                <span className="bu-sandhi-pinyin bu-sandhi-base" data-pinyin-zoom="bù" data-pinyin-speech="不" role="button" tabIndex={0}>bù</span>
                <span className="bu-sandhi-operator">+</span>
                <ToneShapeIcon tone={tone} label={visualCopy.toneLabels[tone - 1]} />
                <SandhiFormulaArrow />
                <span className="bu-sandhi-pinyin bu-sandhi-base" data-pinyin-zoom="bù" data-pinyin-speech="不" role="button" tabIndex={0}>bù</span>
              </div>
            ))}
          </div>
        </article>
      </section>

      <section className="bu-sandhi-example-overview" aria-label={copy.exampleZone}>
        <div className="bu-sandhi-example-toggles">
          {exampleGroups.map((group) => {
            const expanded = expandedGroup === group.key;
            return (
              <button
                key={group.key}
                className={group.changed ? "changed" : "stable"}
                onClick={() => setExpandedGroup(expanded ? null : group.key)}
                aria-expanded={expanded}
              >
                {expanded ? visualCopy.collapse : group.title}
              </button>
            );
          })}
        </div>

        {exampleGroups.map((group) => expandedGroup === group.key && (
          <div key={group.key} className={`bu-sandhi-example-list ${group.changed ? "changed" : "stable"}`}>
            {group.items.map((example) => {
              const [changedSyllable, ...remainingSyllables] = example.spoken.split(" ");
              return (
                <article key={example.word}>
                  <button onClick={() => onSpeak(example.word)} aria-label={`${copy.listen} ${example.word}`}>
                    <img src="/icons/listen.png" alt="" />
                  </button>
                  <h5>{example.word}</h5>
                  <p>
                    <span data-pinyin-zoom={example.written} data-pinyin-speech={example.word} role="button" tabIndex={0}>{example.written}</span>
                    <b>→</b>
                    <strong data-pinyin-zoom={example.spoken} data-pinyin-speech={example.word} data-pinyin-interaction="zoom" data-pinyin-speak-when-audio-missing="true" role="button" tabIndex={0}>
                      <em>{changedSyllable}</em>{remainingSyllables.length ? ` ${remainingSyllables.join(" ")}` : ""}
                    </strong>
                  </p>
                </article>
              );
            })}
          </div>
        ))}
      </section>
    </section>
  );
}

function NeutralToneIcon({ label }: { label: string }) {
  return (
    <span className="neutral-tone-icon" aria-label={label}>
      <svg viewBox="0 0 48 48" aria-hidden="true" focusable="false">
        <circle cx="24" cy="24" r="8" />
        <circle cx="24" cy="24" r="16" />
      </svg>
      <small>{label}</small>
    </span>
  );
}

function YiSandhiLearnModule({
  locale,
  copy,
  onPlayPinyinSequence,
}: {
  locale: UiLocale;
  copy: (typeof toneSandhiUi)[Language];
  onPlayPinyinSequence: (pinyin: string) => void;
}) {
  const visualCopy = yiSandhiVisualUi[locale];
  const [expandedGroup, setExpandedGroup] = useState<"changed" | "stable" | null>(null);
  const exampleGroups = [
    {
      key: "changed" as const,
      title: visualCopy.changedExamples,
      items: yiSandhiExamples.filter((example) => example.kind === "beforeFourth"),
      changed: true,
    },
    {
      key: "stable" as const,
      title: visualCopy.stableExamples,
      items: yiSandhiExamples.filter((example) => example.kind === "beforeOthers"),
      changed: false,
    },
  ];

  return (
    <section className="sandhi-word-topic bu-sandhi-visual-topic yi-sandhi-visual-topic">
      <section className="bu-sandhi-rule-pair" aria-label={copy.ruleZone}>
        <article className="bu-sandhi-rule-card yi-sandhi-rule-change">
          <h4>{visualCopy.changedTitle}</h4>
          <div className="bu-sandhi-stable-formulas yi-sandhi-change-formulas">
            <div>
              <span className="bu-sandhi-pinyin yi-sandhi-base" data-pinyin-zoom="yī" data-pinyin-speech="一" role="button" tabIndex={0}>yī</span>
              <span className="bu-sandhi-operator">+</span>
              <ToneShapeIcon tone={4} label={visualCopy.toneLabels[3]} />
              <SandhiFormulaArrow />
              <span className="bu-sandhi-pinyin yi-sandhi-second" data-pinyin-zoom="yí" data-pinyin-speech="一" data-pinyin-interaction="zoom" role="button" tabIndex={0}>yí</span>
            </div>
            <div>
              <span className="bu-sandhi-pinyin yi-sandhi-base" data-pinyin-zoom="yī" data-pinyin-speech="一" role="button" tabIndex={0}>yī</span>
              <span className="bu-sandhi-operator">+</span>
              <NeutralToneIcon label={visualCopy.neutralLabel} />
              <SandhiFormulaArrow />
              <span className="bu-sandhi-pinyin yi-sandhi-second" data-pinyin-zoom="yí" data-pinyin-speech="一" data-pinyin-interaction="zoom" role="button" tabIndex={0}>yí</span>
            </div>
          </div>
        </article>

        <article className="bu-sandhi-rule-card yi-sandhi-rule-stable">
          <h4>{visualCopy.stableTitle}</h4>
          <div className="bu-sandhi-stable-formulas">
            {([1, 2, 3] as const).map((tone) => (
              <div key={tone}>
                <span className="bu-sandhi-pinyin yi-sandhi-base" data-pinyin-zoom="yī" data-pinyin-speech="一" role="button" tabIndex={0}>yī</span>
                <span className="bu-sandhi-operator">+</span>
                <ToneShapeIcon tone={tone} label={visualCopy.toneLabels[tone - 1]} />
                <SandhiFormulaArrow />
                <span className="bu-sandhi-pinyin yi-sandhi-fourth" data-pinyin-zoom="yì" data-pinyin-speech="一" data-pinyin-interaction="zoom" role="button" tabIndex={0}>yì</span>
              </div>
            ))}
          </div>
        </article>
      </section>

      <p className="yi-sandhi-tip">{visualCopy.tip}</p>

      <section className="bu-sandhi-example-overview yi-sandhi-example-overview" aria-label={copy.exampleZone}>
        <div className="bu-sandhi-example-toggles">
          {exampleGroups.map((group) => {
            const expanded = expandedGroup === group.key;
            return (
              <button
                key={group.key}
                className={group.changed ? "changed" : "stable"}
                onClick={() => setExpandedGroup(expanded ? null : group.key)}
                aria-expanded={expanded}
              >
                {expanded ? visualCopy.collapse : group.title}
              </button>
            );
          })}
        </div>

        {exampleGroups.map((group) => expandedGroup === group.key && (
          <div key={group.key} className={`bu-sandhi-example-list yi-sandhi-example-list ${group.changed ? "changed" : "stable"}`}>
            <div className="yi-sandhi-example-actions">
              <button onClick={() => onPlayPinyinSequence(group.items.map((example) => example.spoken).join(" "))}>
                <img src="/icons/listen.png" alt="" />
                {visualCopy.playGroup}
              </button>
            </div>
            {group.items.map((example) => {
              const [changedSyllable, ...remainingSyllables] = example.spoken.split(" ");
              return (
                <article key={example.word}>
                  <button onClick={() => onPlayPinyinSequence(example.spoken)} aria-label={`${copy.listen} ${example.word}`}>
                    <img src="/icons/listen.png" alt="" />
                  </button>
                  <h5>{example.word}</h5>
                  <p>
                    <span data-pinyin-zoom={example.written} data-pinyin-speech={example.word} role="button" tabIndex={0}>{example.written}</span>
                    <b>→</b>
                    <strong data-pinyin-zoom={example.spoken} data-pinyin-speech={example.word} data-pinyin-interaction="zoom" role="button" tabIndex={0}>
                      <em>{changedSyllable}</em>{remainingSyllables.length ? ` ${remainingSyllables.join(" ")}` : ""}
                    </strong>
                  </p>
                </article>
              );
            })}
          </div>
        ))}
      </section>
    </section>
  );
}

type PotionSound = "uiClick" | "uiHover" | "poisonSelect" | "poisonConfirm" | "cellSelect" | "cellSafe" | "turnSwitch" | "poisonHit" | "winJingle" | "drawSoft" | "losePoof" | "bubble";

function usePotionSounds(status: PotionGameStatus) {
  const audioContextRef = useRef<AudioContext | null>(null);
  const bubbleLoopRef = useRef<number | null>(null);
  const hoverAtRef = useRef(0);
  const [muted, setMuted] = useState(false);

  function getContext() {
    if (typeof window === "undefined") return null;
    if (!audioContextRef.current) audioContextRef.current = new AudioContext();
    void audioContextRef.current.resume().catch(() => undefined);
    return audioContextRef.current;
  }

  function tone(frequency: number, duration: number, volume: number, type: OscillatorType = "sine", delay = 0) {
    if (muted) return;
    const context = getContext();
    if (!context) return;
    const gain = context.createGain();
    const oscillator = context.createOscillator();
    const start = context.currentTime + delay;
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.02);
  }

  function play(sound: PotionSound) {
    if (sound === "uiClick") tone(620, 0.05, 0.035);
    if (sound === "uiHover") tone(820, 0.025, 0.012);
    if (sound === "poisonSelect") { tone(330, 0.08, 0.04, "triangle"); tone(495, 0.1, 0.028, "sine", 0.055); }
    if (sound === "poisonConfirm") { tone(420, 0.08, 0.045, "triangle"); tone(630, 0.13, 0.038, "sine", 0.07); }
    if (sound === "cellSelect") tone(510, 0.05, 0.035, "sine");
    if (sound === "cellSafe") { tone(520, 0.08, 0.04, "sine"); tone(730, 0.11, 0.035, "sine", 0.07); }
    if (sound === "turnSwitch") { tone(390, 0.07, 0.03, "triangle"); tone(510, 0.08, 0.025, "triangle", 0.08); }
    if (sound === "poisonHit") { tone(180, 0.14, 0.06, "square"); tone(90, 0.18, 0.025, "sawtooth", 0.05); }
    if (sound === "winJingle") { tone(523, 0.09, 0.04); tone(659, 0.1, 0.04, "sine", 0.1); tone(784, 0.15, 0.045, "sine", 0.2); }
    if (sound === "drawSoft") { tone(420, 0.1, 0.026, "sine"); tone(350, 0.15, 0.02, "sine", 0.1); }
    if (sound === "losePoof") { tone(260, 0.13, 0.035, "triangle"); tone(170, 0.15, 0.025, "sine", 0.08); }
    if (sound === "bubble") tone(150, 0.07, 0.018, "sine");
  }

  function stopBubbles() {
    if (bubbleLoopRef.current !== null && typeof window !== "undefined") window.clearInterval(bubbleLoopRef.current);
    bubbleLoopRef.current = null;
  }

  function startBubbles() {
    if (muted || typeof window === "undefined" || bubbleLoopRef.current !== null) return;
    play("bubble");
    bubbleLoopRef.current = window.setInterval(() => play("bubble"), 2400);
  }

  function playHover() {
    if (typeof window === "undefined" || window.matchMedia("(hover: hover)").matches === false) return;
    if (Date.now() - hoverAtRef.current < 90) return;
    hoverAtRef.current = Date.now();
    play("uiHover");
  }

  useEffect(() => {
    if (typeof window === "undefined") return;
    setMuted(window.sessionStorage.getItem("pinyin-poison-muted") === "true");
  }, []);

  useEffect(() => {
    if (typeof window !== "undefined") window.sessionStorage.setItem("pinyin-poison-muted", String(muted));
    if (muted) stopBubbles();
  }, [muted]);

  useEffect(() => {
    if (status === "play" || status === "selected" || status === "safe") startBubbles();
    else stopBubbles();
    return stopBubbles;
  }, [status, muted]);

  return { muted, setMuted, play, playHover, stopBubbles };
}

const beatInitialGroups = [
  ["b", "p", "m", "f"],
  ["d", "t", "n", "l"],
  ["g", "k", "h"],
  ["j", "q", "x"],
  ["zh", "ch", "sh", "r"],
  ["z", "c", "s"],
] as const;

function beatPool(category: BeatContentCategory, initialGroup: number) {
  if (category === "initials") return initialGroup === beatInitialGroups.length ? initials : [...beatInitialGroups[initialGroup]];
  if (category === "simpleFinals") return [...languagePack.finals.simple];
  if (category === "compoundFinals") return [...languagePack.finals.compound];
  if (category === "frontNasal") return [...languagePack.finals.frontNasal];
  if (category === "backNasal") return [...languagePack.finals.backNasal];
  if (category === "tripleFinals") return [...languagePack.finals.triple];
  if (category === "overall") return [...languagePack.specialReadings];
  if (category === "tones") return Object.values(toneForms).flat();
  return Object.values(beatBucketPools()).flat();
}

function beatBucketPools(): Record<BeatDeckBucket, string[]> {
  return {
    initials: [...initials],
    simpleFinals: [...languagePack.finals.simple],
    compoundFinals: [...languagePack.finals.compound],
    nasalFinals: [...languagePack.finals.frontNasal, ...languagePack.finals.backNasal],
    tripleFinals: [...languagePack.finals.triple],
    overall: [...languagePack.specialReadings],
    tones: Object.values(toneForms).flat(),
  };
}

type BeatVisualCategory = "initials" | "simple-finals" | "compound-finals" | "front-nasal" | "back-nasal" | "triple-final" | "overall" | "tones";

const beatEasyInitials = new Set(["b", "p", "m", "f", "d", "t", "n", "l", "g", "k", "h", "y", "w"]);

function beatSyllableEntry(syllable: string) {
  return syllableRows.flatMap((row) => Object.entries(row.cells).map(([initial, value]) => ({ initial, row, value }))).find((entry) => entry.value === syllable);
}

function isBeatSyllableAllowed(syllable: string, difficulty: BeatDifficulty) {
  if (syllable === "er") return difficulty !== "easy";
  const entry = beatSyllableEntry(syllable);
  if (!entry) return false;
  if (difficulty === "hard") return true;
  if (difficulty === "normal") return entry.row.group !== "triple";
  return (entry.row.group === "single" || entry.row.group === "compound") && beatEasyInitials.has(entry.initial);
}

function legalBeatSyllables(difficulty: BeatDifficulty) {
  return syllableRows.flatMap((row) => Object.entries(row.cells).flatMap(([initial, syllable]) => {
    const key = `${initial}+${row.final}`;
    return !rareSpellCombinations.has(key) && isBeatSyllableAllowed(syllable, difficulty) ? [syllable] : [];
  }));
}

type RhythmPoolSource = "lesson-inventory" | "learning-vocabulary";
type RhythmSyllableFamily = "simple" | "compound-final" | "front-nasal" | "back-nasal" | "retroflex" | "tripartite" | "umlaut" | "zero-initial";
type RhythmPoolItem = {
  id: string;
  label: string;
  syllableCount: 1;
  source: RhythmPoolSource;
  initial?: string;
  final?: string;
  sourceWord: string;
  sourcePinyin: string;
  sourceVocabularyId?: string;
};

type RhythmPoolBuild = {
  items: RhythmPoolItem[];
  source: RhythmPoolSource;
  count: number;
};

type RhythmPoolConfig = {
  category: BeatContentCategory;
  initialGroup: number;
  comprehensiveMode: BeatMixedContent;
  difficulty: BeatDifficulty;
};

const pinyinBaseCharacters: Record<string, string> = {
  "ā": "a", "á": "a", "ǎ": "a", "à": "a", "Ā": "a", "Á": "a", "Ǎ": "a", "À": "a",
  "ē": "e", "é": "e", "ě": "e", "è": "e", "Ē": "e", "É": "e", "Ě": "e", "È": "e",
  "ī": "i", "í": "i", "ǐ": "i", "ì": "i", "Ī": "i", "Í": "i", "Ǐ": "i", "Ì": "i",
  "ō": "o", "ó": "o", "ǒ": "o", "ò": "o", "Ō": "o", "Ó": "o", "Ǒ": "o", "Ò": "o",
  "ū": "u", "ú": "u", "ǔ": "u", "ù": "u", "Ū": "u", "Ú": "u", "Ǔ": "u", "Ù": "u",
  "ü": "ü", "ǖ": "ü", "ǘ": "ü", "ǚ": "ü", "ǜ": "ü", "Ü": "ü", "Ǖ": "ü", "Ǘ": "ü", "Ǚ": "ü", "Ǜ": "ü",
};

function pinyinBaseCharacter(character: string) {
  return pinyinBaseCharacters[character] ?? character.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("en-US");
}

function rhythmSyllableInventory() {
  return syllableRows.flatMap((row) => {
    const cells = Object.entries(row.cells).flatMap(([initial, syllable]) => {
      const key = `${initial}+${row.final}`;
      return rareSpellCombinations.has(key) ? [] : [{ initial, final: row.final, syllable }];
    });
    return row.final === "er" ? [...cells, { initial: "", final: "er", syllable: "er" }] : cells;
  });
}

// The formal rhythm game only ever draws one legal pinyin syllable per tile.
// Keep this separate from the fixed b/p/m/f rule-demo board below.
const FULL_VALID_SINGLE_SYLLABLES = rhythmSyllableInventory();
const rhythmSyllableBases = [...new Set(FULL_VALID_SINGLE_SYLLABLES.map((item) => item.syllable))].sort((left, right) => right.length - left.length);

function isSingleRhythmSyllable(label: string) {
  const base = Array.from(label.normalize("NFC")).map(pinyinBaseCharacter).join("");
  return rhythmSyllableBases.includes(base)
    || (base.endsWith("r") && rhythmSyllableBases.includes(base.slice(0, -1)));
}

function splitLearningPinyin(sourcePinyin: string) {
  const tokens = sourcePinyin.normalize("NFC").match(/[A-Za-züÜĀÁǍÀāáǎàĒÉĚÈēéěèĪÍǏÌīíǐìŌÓǑÒōóǒòŪÚǓÙūúǔùǕǗǙǛǖǘǚǜ]+/gu) ?? [];
  return tokens.flatMap((token) => {
    const characters = Array.from(token);
    const base = characters.map(pinyinBaseCharacter).join("");
    const memo = new Map<number, Array<{ start: number; end: number }> | null>();
    const findParts = (offset: number): Array<{ start: number; end: number }> | null => {
      if (offset === base.length) return [[]];
      if (memo.has(offset)) return memo.get(offset) ?? null;
      for (const candidate of rhythmSyllableBases) {
        if (!base.startsWith(candidate, offset)) continue;
        const tail = findParts(offset + candidate.length);
        if (tail) {
          const result = [{ start: offset, end: offset + candidate.length }, ...tail];
          memo.set(offset, result);
          return result;
        }
      }
      memo.set(offset, null);
      return null;
    };
    const parts = findParts(0);
    if (parts) return parts.map(({ start, end }) => characters.slice(start, end).join(""));
    // Erhua such as wánr is still one spoken syllable. Any other unmatched
    // token is intentionally omitted instead of becoming a multi-syllable tile.
    return isSingleRhythmSyllable(token) ? [token] : [];
  });
}

function getLearnedNeutralToneBeatSyllables() {
  const items = new Map<string, RhythmPoolItem>();
  const addWord = (sourceWord: string, sourcePinyin: string, sourceVocabularyId: string) => {
    splitLearningPinyin(sourcePinyin).forEach((syllable, index) => {
      const label = syllable.normalize("NFC").toLocaleLowerCase("en-US");
      if (!isSingleRhythmSyllable(label)) return;
      // Only retain genuine unmarked syllables from authored vocabulary. These
      // are the optional neutral-tone cards, never synthetic "tone 0" forms.
      if (/[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/u.test(label)) return;
      if (!items.has(label)) {
        items.set(label, {
          id: `learning:${sourceVocabularyId}:${index}:${label}`,
          label,
          syllableCount: 1,
          source: "learning-vocabulary",
          sourceWord,
          sourcePinyin,
          sourceVocabularyId,
        });
      }
    });
  };

  speakingTopics.forEach((topic) => topic.items.forEach((item, index) => addWord(item.word, item.pinyin, `speak:${topic.key}:${index}`)));
  learnedVocabulary.forEach((item) => addWord(item.zh, typingAnswer(item), `typing:${item.id}`));
  return [...items.values()];
}

const rhythmSyllableFamilies: readonly RhythmSyllableFamily[] = [
  "simple",
  "compound-final",
  "front-nasal",
  "back-nasal",
  "retroflex",
  "tripartite",
  "umlaut",
  "zero-initial",
] as const;

function rhythmSyllableFamily(item: Pick<RhythmPoolItem, "label" | "initial" | "final">): RhythmSyllableFamily {
  const matrixEntry = item.initial === undefined || item.final === undefined ? beatSyllableEntry(item.label) : undefined;
  const initial = item.initial ?? matrixEntry?.initial ?? "";
  const final = item.final ?? matrixEntry?.row.final ?? "";

  // y/w are taught as zero-initial forms in this mode, including yue/yuan/yun.
  if (initial === "y" || initial === "w") return "zero-initial";
  if (/^(zh|ch|sh|r)$/u.test(initial)) return "retroflex";
  if (final.includes("ü") || (["j", "q", "x"].includes(initial) && ["ü", "üe", "üan", "ün"].includes(final))) return "umlaut";
  if (matrixEntry?.row.group === "triple") return "tripartite";
  if (matrixEntry?.row.group === "frontNasal") return "front-nasal";
  if (matrixEntry?.row.group === "backNasal") return "back-nasal";
  if (matrixEntry?.row.group === "compound") return "compound-final";
  if (["ia", "ian", "iang", "iao", "iong", "ua", "uai", "uan", "uang", "uo", "üan"].includes(final)) return "tripartite";
  if (["an", "en", "in", "un", "ün"].includes(final)) return "front-nasal";
  if (["ang", "eng", "ing", "ong"].includes(final)) return "back-nasal";
  if (["ai", "ei", "ui", "ao", "ou", "iu", "ie", "üe"].includes(final)) return "compound-final";
  return "simple";
}

function isTonedBeatSyllableAllowed(item: RhythmPoolItem, difficulty: BeatDifficulty) {
  const family = rhythmSyllableFamily(item);
  if (difficulty === "hard") return true;
  if (difficulty === "normal") return family !== "tripartite";
  return family === "simple" || family === "compound-final" || family === "zero-initial";
}

function getTonedBeatSyllableBases(difficulty: BeatDifficulty) {
  const items = new Map<string, RhythmPoolItem>();
  FULL_VALID_SINGLE_SYLLABLES.forEach((entry) => {
    const label = entry.syllable.normalize("NFC").toLocaleLowerCase("en-US");
    const item: RhythmPoolItem = {
      id: `toned-base:${label}`,
      label,
      syllableCount: 1,
      source: "lesson-inventory",
      initial: entry.initial,
      final: entry.final,
      sourceWord: label,
      sourcePinyin: label,
    };
    if (isTonedBeatSyllableAllowed(item, difficulty)) items.set(label, item);
  });
  return [...items.values()];
}

function buildRhythmPool(config: RhythmPoolConfig): RhythmPoolBuild {
  if (config.category === "mixed" && config.comprehensiveMode === "syllables") {
    const items = FULL_VALID_SINGLE_SYLLABLES
      .filter((item) => isBeatSyllableAllowed(item.syllable, config.difficulty))
      .map((item) => ({
        id: `syllable:${item.syllable}`,
        label: item.syllable,
        syllableCount: 1 as const,
        source: "lesson-inventory" as const,
        initial: item.initial,
        final: item.final,
        sourceWord: item.syllable,
        sourcePinyin: item.syllable,
      }));
    return { items, source: "lesson-inventory", count: items.length };
  }

  if (config.category === "mixed" && config.comprehensiveMode === "tonedSyllables") {
    const items = getTonedBeatSyllableBases(config.difficulty);
    return { items, source: "lesson-inventory", count: items.length };
  }

  const labels = config.category === "mixed" && config.comprehensiveMode === "initialsFinals"
    ? [...initials, ...Object.values(finalCategoryData).flat()]
    : beatPool(config.category, config.initialGroup);
  const items = uniqueBeatItems(labels).map((label) => ({
    id: `lesson:${label}`,
    label,
    syllableCount: 1 as const,
    source: "lesson-inventory" as const,
    sourceWord: label,
    sourcePinyin: label,
  }));
  return { items, source: "lesson-inventory", count: items.length };
}

function assertRhythmSingleSyllablePool(items: RhythmPoolItem[], source: RhythmPoolSource) {
  if (process.env.NODE_ENV === "production") return;
  const invalid = items.find((item) => item.syllableCount !== 1 || !isSingleRhythmSyllable(item.label));
  if (invalid) throw new Error(`Pinyin rhythm ${source} pool contains a non-single-syllable tile: ${invalid.label}`);
}

function shuffleBeatItems<T>(items: T[]) {
  const shuffled = [...items];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
  }
  return shuffled;
}

type BeatCoverageState = {
  remainingIds: string[];
  usedIds: string[];
  cycleNumber: number;
  poolVersion: string;
};

type BeatCoverageSnapshot = {
  poolSize: number;
  remainingCount: number;
  usedCount: number;
  cycleNumber: number;
  familyDistribution?: Partial<Record<RhythmSyllableFamily, number>>;
  toneDistribution?: Partial<Record<1 | 2 | 3 | 4, number>>;
};

const beatCoverageSlots = 5 * 8;

function usesBeatCoverage(content: BeatMixedContent) {
  return content === "syllables" || content === "tonedSyllables";
}

function beatCoverageStorageKey(content: BeatMixedContent, difficulty: BeatDifficulty) {
  return `cwe-pinyin-beat-coverage:${content}:${difficulty}`;
}

function uniqueBeatItems(items: string[]) {
  return [...new Set(items)];
}

function getBeatCoverageState(content: BeatMixedContent, difficulty: BeatDifficulty, pool: string[]) {
  const ids = new Set(pool);
  const poolVersion = `${content}:${difficulty}:${pool.join("|")}`;
  const initialState: BeatCoverageState = {
    remainingIds: shuffleBeatItems(pool),
    usedIds: [],
    cycleNumber: 1,
    poolVersion,
  };

  if (typeof window === "undefined") return initialState;

  try {
    const rawState = window.sessionStorage.getItem(beatCoverageStorageKey(content, difficulty));
    if (!rawState) return initialState;
    const stored = JSON.parse(rawState) as BeatCoverageState;
    if (!stored || stored.poolVersion !== poolVersion || !Array.isArray(stored.remainingIds) || !Array.isArray(stored.usedIds)) return initialState;

    const usedIds = stored.usedIds.filter((item) => ids.has(item));
    const remainingIds = stored.remainingIds.filter((item) => ids.has(item));
    const knownIds = new Set([...usedIds, ...remainingIds]);
    const newlyAvailable = pool.filter((item) => !knownIds.has(item));

    return {
      remainingIds: [...remainingIds, ...shuffleBeatItems(newlyAvailable)],
      usedIds,
      cycleNumber: Math.max(1, stored.cycleNumber || 1),
      poolVersion,
    };
  } catch {
    return initialState;
  }
}

function saveBeatCoverageState(content: BeatMixedContent, difficulty: BeatDifficulty, state: BeatCoverageState) {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(beatCoverageStorageKey(content, difficulty), JSON.stringify(state));
  } catch {
    // Coverage remains available for the current session even if browser storage is unavailable.
  }
}

function chunkBeatRounds(items: string[]) {
  return Array.from({ length: 5 }, (_, roundIndex) => items.slice(roundIndex * 8, (roundIndex + 1) * 8));
}

function refillBeatCoverageDeck(pool: string[], state: BeatCoverageState, avoidIds: Set<string>) {
  const nextCycle = shuffleBeatItems(pool);
  // Finish the current round with unseen cards whenever a new coverage cycle begins mid-session.
  state.remainingIds = pool.length >= beatCoverageSlots
    ? [...nextCycle.filter((item) => !avoidIds.has(item)), ...nextCycle.filter((item) => avoidIds.has(item))]
    : nextCycle;
  state.usedIds = [];
  state.cycleNumber += 1;
}

function drawBalancedTonedBeatBases(poolItems: RhythmPoolItem[], state: BeatCoverageState) {
  const byId = new Map(poolItems.map((item) => [item.label, item]));
  const selected: string[] = [];
  const take = (family?: RhythmSyllableFamily) => {
    if (!state.remainingIds.length) refillBeatCoverageDeck(poolItems.map((item) => item.label), state, new Set(selected));
    const index = family
      ? state.remainingIds.findIndex((id) => rhythmSyllableFamily(byId.get(id) ?? { label: id }) === family)
      : 0;
    const [next] = state.remainingIds.splice(index >= 0 ? index : 0, 1);
    if (!next) return;
    selected.push(next);
    state.usedIds.push(next);
  };

  // The requested families are shuffled so their board positions vary, while
  // still ensuring a single round covers the complete structure set when it can.
  shuffleBeatItems([...rhythmSyllableFamilies]).forEach((family) => take(family));
  return selected;
}

function createTonedBeatSessionDeck(difficulty: BeatDifficulty) {
  const poolBuild = buildRhythmPool({ category: "mixed", initialGroup: 0, comprehensiveMode: "tonedSyllables", difficulty });
  assertRhythmSingleSyllablePool(poolBuild.items, poolBuild.source);
  const pool = uniqueBeatItems(poolBuild.items.map((item) => item.label));
  const state = getBeatCoverageState("tonedSyllables", difficulty, pool);
  const baseRounds = Array.from({ length: 5 }, () => drawBalancedTonedBeatBases(poolBuild.items, state));
  const tones = [1, 1, 2, 2, 3, 3, 4, 4] as const;
  const rounds = baseRounds.map((bases) => {
    const toneOrder = shuffleBeatItems([...tones]);
    return shuffleBeatItems(bases.map((base, index) => applyToneMark(base, toneOrder[index])).map((item) => item.toLocaleLowerCase("en-US")));
  });

  if (process.env.NODE_ENV !== "production" && pool.length >= beatCoverageSlots && new Set(baseRounds.flat()).size !== beatCoverageSlots) {
    throw new Error("Pinyin rhythm toned deck repeated a base syllable before 40 slots were filled.");
  }

  const familyDistribution = Object.fromEntries(rhythmSyllableFamilies.map((family) => [family, baseRounds.flat().filter((base) => rhythmSyllableFamily(poolBuild.items.find((item) => item.label === base) ?? { label: base }) === family).length])) as Partial<Record<RhythmSyllableFamily, number>>;
  const toneDistribution = Object.fromEntries(([1, 2, 3, 4] as const).map((tone) => [tone, rounds.flat().filter((item) => pinyinAudioKey(item).tone === tone).length])) as Partial<Record<1 | 2 | 3 | 4, number>>;

  return {
    rounds,
    coverage: {
      poolSize: pool.length,
      remainingCount: state.remainingIds.length,
      usedCount: state.usedIds.length,
      cycleNumber: state.cycleNumber,
      familyDistribution,
      toneDistribution,
    } satisfies BeatCoverageSnapshot,
    state,
  };
}

function createCoveredBeatSessionDeck(content: Extract<BeatMixedContent, "syllables" | "tonedSyllables">, difficulty: BeatDifficulty) {
  if (content === "tonedSyllables") return createTonedBeatSessionDeck(difficulty);
  const poolBuild = buildRhythmPool({ category: "mixed", initialGroup: 0, comprehensiveMode: content, difficulty });
  assertRhythmSingleSyllablePool(poolBuild.items, poolBuild.source);
  const pool = uniqueBeatItems(poolBuild.items.map((item) => item.label));
  const state = getBeatCoverageState(content, difficulty, pool);
  const sessionItems: string[] = [];

  while (sessionItems.length < beatCoverageSlots && pool.length) {
    if (!state.remainingIds.length) {
      refillBeatCoverageDeck(pool, state, new Set(sessionItems));
    }

    const item = state.remainingIds.shift();
    if (!item) break;
    sessionItems.push(item);
    state.usedIds.push(item);
  }

  if (process.env.NODE_ENV !== "production" && pool.length >= beatCoverageSlots && new Set(sessionItems).size !== beatCoverageSlots) {
    throw new Error("Pinyin rhythm coverage deck repeated a full-pool item before 40 slots were filled.");
  }

  return {
    rounds: chunkBeatRounds(sessionItems),
    coverage: {
      poolSize: pool.length,
      remainingCount: state.remainingIds.length,
      usedCount: state.usedIds.length,
      cycleNumber: state.cycleNumber,
    } satisfies BeatCoverageSnapshot,
    state,
  };
}

function createBalancedBeatSessionDeck(primaryPool: string[], secondaryPool: string[]) {
  const primary = createBeatDeckDrawer(primaryPool);
  const secondary = createBeatDeckDrawer(secondaryPool);
  return Array.from({ length: 5 }, () => shuffleBeatItems([...primary.draw(4), ...secondary.draw(4)]));
}

function createMixedBeatSessionDeck(content: BeatMixedContent, difficulty: BeatDifficulty) {
  const poolBuild = buildRhythmPool({ category: "mixed", initialGroup: 0, comprehensiveMode: content, difficulty });
  if (content === "syllables" || content === "tonedSyllables") assertRhythmSingleSyllablePool(poolBuild.items, poolBuild.source);
  if (content === "initialsFinals") {
    const initialsPool = poolBuild.items.filter((item) => initials.includes(item.label)).map((item) => item.label);
    const finalsPool = poolBuild.items.filter((item) => !initials.includes(item.label)).map((item) => item.label);
    return createBalancedBeatSessionDeck(initialsPool, finalsPool);
  }
  const drawer = createBeatDeckDrawer(poolBuild.items.map((item) => item.label));
  return Array.from({ length: 5 }, () => drawer.draw(8));
}

function beatVisualCategory(item: string): BeatVisualCategory {
  if (initials.includes(item)) return "initials";
  if (languagePack.finals.simple.includes(item)) return "simple-finals";
  if (languagePack.finals.compound.includes(item)) return "compound-finals";
  if (languagePack.finals.frontNasal.includes(item)) return "front-nasal";
  if (languagePack.finals.backNasal.includes(item)) return "back-nasal";
  if (languagePack.finals.triple.includes(item)) return "triple-final";
  const syllable = beatSyllableEntry(item);
  if (syllable?.row.group === "single") return "simple-finals";
  if (syllable?.row.group === "compound") return "compound-finals";
  if (syllable?.row.group === "frontNasal") return "front-nasal";
  if (syllable?.row.group === "backNasal") return "back-nasal";
  if (syllable?.row.group === "triple") return "triple-final";
  if (languagePack.specialReadings.includes(item)) return "overall";
  return "tones";
}

function createBeatDeckDrawer(sessionPool: string[]) {
  let deck = shuffleBeatItems(sessionPool);
  let cursor = 0;
  let lastDrawn = "";

  const refill = () => {
    deck = shuffleBeatItems(sessionPool);
    if (deck.length > 1 && deck[0] === lastDrawn) {
      const swapIndex = deck.findIndex((item) => item !== lastDrawn);
      if (swapIndex > 0) [deck[0], deck[swapIndex]] = [deck[swapIndex], deck[0]];
    }
    cursor = 0;
  };

  return {
    draw(count: number) {
      const items: string[] = [];
      while (items.length < count && sessionPool.length) {
        if (cursor >= deck.length) refill();
        const next = deck[cursor++];
        items.push(next);
        lastDrawn = next;
      }
      return items;
    },
  };
}

function createBeatSessionDeck(category: BeatContentCategory, initialGroup: number, difficulty: BeatDifficulty, mixedContent: BeatMixedContent) {
  if (category === "mixed") return createMixedBeatSessionDeck(mixedContent, difficulty);
  const poolBuild = buildRhythmPool({ category, initialGroup, comprehensiveMode: mixedContent, difficulty });
  const sessionPool = poolBuild.items.map((item) => item.label);
  const drawer = createBeatDeckDrawer(sessionPool);
  return Array.from({ length: 5 }, () => drawer.draw(8));
}

type RuleDemoType = "typing" | "beat" | "potion";
// The rules modal intentionally uses a fixed teaching sequence. Formal rounds only use buildRhythmPool().
const RHYTHM_RULES_DEMO_ITEMS = ["b", "p", "m", "f", "d", "t", "n", "l"] as const;

function RuleDemo({ type, step }: { type: RuleDemoType; step: number }) {
  if (type === "typing") {
    return <span className="rule-demo rule-demo-typing" data-step={step} aria-hidden="true"><b>图</b><i>1</i><i>2</i><i>3</i><em>✓</em></span>;
  }
  if (type === "beat") {
    return <span className="rule-demo rule-demo-beat" data-step={step} aria-hidden="true"><i /><i /><i /><i /><em>✓</em></span>;
  }
  return <span className="rule-demo rule-demo-potion" data-step={step} aria-hidden="true"><i>✦</i><b /><strong>✓</strong></span>;
}

function GameRulesDemoStage({ demo, step, detail, replayKey }: { demo: RuleDemoType; step: number; detail: string; replayKey: number }) {
  return <div className="game-rules-demo-stage" key={replayKey}><RuleDemo type={demo} step={step + 1} /><strong>{detail}</strong></div>;
}

const rhythmRulesDemoCopy: Record<UiLocale, { complete: string; preview: string; remember: string; read: string; blocked: string }> = {
  zh: { complete: "完成一轮", preview: "先看一轮节奏提示", remember: "记住格子的位置和顺序", read: "跟着高亮格子读拼音", blocked: "请点击重播演示以播放节奏音轨。" },
  en: { complete: "Round complete", preview: "Watch one beat preview", remember: "Remember the tile order", read: "Read the highlighted pinyin tile", blocked: "Select Replay demo to start the rhythm track." },
  ko: { complete: "한 라운드 완료", preview: "먼저 한 번의 박자 안내를 봐요", remember: "칸의 위치와 순서를 기억해요", read: "강조된 칸을 따라 병음을 읽어요", blocked: "데모 다시 보기를 눌러 리듬 음원을 재생하세요." },
  ja: { complete: "1ラウンド完了", preview: "まずリズムの見本を見ます", remember: "マスの位置と順序を覚えます", read: "ハイライトされたピンインを読みます", blocked: "リズム音源を再生するには、デモをもう一度見てください。" },
  es: { complete: "Ronda completada", preview: "Mira una muestra del ritmo", remember: "Recuerda el orden de las fichas", read: "Lee la ficha de pinyin resaltada", blocked: "Selecciona Repetir demostración para iniciar la pista de ritmo." },
  fr: { complete: "Tour terminé", preview: "Regardez un aperçu du rythme", remember: "Mémorisez l'ordre des cartes", read: "Lisez la carte de pinyin mise en évidence", blocked: "Sélectionnez Rejouer la démonstration pour lancer la piste rythmique." },
};

const rhythmStartFeedback: Record<UiLocale, { unavailable: string; audioBlocked: string }> = {
  zh: { unavailable: "当前设置没有可用题目，请重新选择游戏类别。", audioBlocked: "无法启动音频，请检查浏览器声音权限后重试。" },
  en: { unavailable: "No items are available for these settings. Choose another category.", audioBlocked: "Audio could not start. Check browser sound permissions and try again." },
  ko: { unavailable: "현재 설정에서 사용할 문제가 없습니다. 다른 카테고리를 선택하세요.", audioBlocked: "오디오를 시작할 수 없습니다. 브라우저 소리 권한을 확인한 뒤 다시 시도하세요." },
  ja: { unavailable: "この設定で使える問題がありません。別のカテゴリを選んでください。", audioBlocked: "音声を開始できません。ブラウザの音声権限を確認して、もう一度試してください。" },
  es: { unavailable: "No hay ejercicios disponibles con esta configuración. Elige otra categoría.", audioBlocked: "No se pudo iniciar el audio. Revisa los permisos de sonido del navegador e inténtalo de nuevo." },
  fr: { unavailable: "Aucun exercice n'est disponible avec ces réglages. Choisissez une autre catégorie.", audioBlocked: "Impossible de démarrer l'audio. Vérifiez les autorisations audio du navigateur, puis réessayez." },
};

function RhythmRulesDemo({ locale, replayKey, muted }: { locale: UiLocale; replayKey: number; muted: boolean }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const frameRef = useRef<number | null>(null);
  const [mediaTime, setMediaTime] = useState(0);
  const [playbackBlocked, setPlaybackBlocked] = useState(false);
  const demoRound = pinyinRhythmReference.rounds[0];
  const demoEndSeconds = demoRound.reading.endSeconds;

  const stopClock = () => {
    if (frameRef.current !== null) window.cancelAnimationFrame(frameRef.current);
    frameRef.current = null;
  };

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    stopClock();
    audio.pause();
    audio.currentTime = 0;
    audio.playbackRate = 1;
    audio.muted = muted;
    setMediaTime(0);
    setPlaybackBlocked(false);

    const readClock = () => {
      const nextTime = Math.min(audio.currentTime, demoEndSeconds);
      setMediaTime(nextTime);
      if (audio.currentTime >= demoEndSeconds) {
        audio.pause();
        audio.currentTime = demoEndSeconds;
        frameRef.current = null;
        return;
      }
      frameRef.current = window.requestAnimationFrame(readClock);
    };

    void audio.play().then(() => {
      frameRef.current = window.requestAnimationFrame(readClock);
    }).catch(() => {
      setPlaybackBlocked(true);
    });

    return () => {
      stopClock();
      audio.pause();
      audio.currentTime = 0;
    };
  }, [muted, replayKey]);

  const cue = demoRound.reading.cues.find((item) => mediaTime >= item.onSeconds && mediaTime < item.offSeconds);
  const isIntro = mediaTime < pinyinRhythmReference.intro.endSeconds;
  const isPreview = !isIntro && mediaTime < demoRound.reading.startSeconds;
  const isFinished = mediaTime >= demoEndSeconds;
  const copy = rhythmRulesDemoCopy[locale];
  const message = isFinished ? copy.complete : isIntro ? copy.preview : isPreview ? copy.remember : copy.read;

  return (
    <div className="game-rules-demo-stage beat-rules-demo-stage" data-phase={isIntro ? "intro" : isPreview ? "preview" : isFinished ? "complete" : "reading"}>
      <audio ref={audioRef} src="/audio/games/pinyin-beat-bpmf-reference.m4a" preload="auto" />
      <div className="beat-rules-demo-grid" aria-label={message}>
        {RHYTHM_RULES_DEMO_ITEMS.map((tile, index) => <span key={`${tile}-${index}`} className={cue?.cellIndex === index ? "active" : ""}>{renderPinyinText(tile)}</span>)}
      </div>
      <strong>{message}</strong>
      {playbackBlocked && !muted && <small>{copy.blocked}</small>}
    </div>
  );
}

function GameRules({ title, summary, steps, demo, locale, startLabel, closeLabel, demoLabel, replayLabel, onStart, onClose }: { title: string; summary?: string; steps: string[]; demo: RuleDemoType; locale: UiLocale; startLabel: string; closeLabel?: string; demoLabel?: string; replayLabel?: string; onStart: () => void; onClose: () => void }) {
  const [replayKey, setReplayKey] = useState(0);
  const [demoMuted, setDemoMuted] = useState(false);
  const ui = gameRulesCopy[locale];
  const replay = () => setReplayKey((value) => value + 1);
  return (
    <div className="game-rules-overlay" role="dialog" aria-modal="true" aria-label={`${title} ${uiCopy[locale].rules}`}>
      <section className="game-rules-card game-rules-standard">
        <header className="game-rules-header">
          <div><h3>{title}</h3>{summary && <p className="game-rules-summary">{summary}</p>}</div>
          <button className="game-rules-close" onClick={onClose} aria-label={closeLabel}>×</button>
        </header>
        <main className="game-rules-main">
          <section className="game-rules-steps" aria-label={ui.steps}>
            {steps.map((item, index) => <article className="game-rules-step" key={item}><i>{index + 1}</i><span>{item}</span></article>)}
          </section>
          <section className="game-rules-preview">
            <div className="game-rules-preview-heading"><h4>{demoLabel ?? ui.demo}</h4><div><button className="game-rules-sound-toggle" onClick={() => setDemoMuted((value) => !value)} aria-label={demoMuted ? ui.soundOn : ui.soundOff}>{demoMuted ? "🔇" : "🔊"}</button><button onClick={replay}>↻ {replayLabel ?? ui.replay}</button></div></div>
            {demo === "beat"
              ? <RhythmRulesDemo locale={locale} replayKey={replayKey} muted={demoMuted} />
              : <GameRulesDemoStage demo={demo} step={0} detail={steps[0] ?? ""} replayKey={replayKey} />}
          </section>
        </main>
        <footer className="game-rules-footer"><button className="game-rules-start" onClick={onStart}>{startLabel}</button><button className="game-rules-cancel" onClick={onClose}>{closeLabel ?? ui.close}</button></footer>
      </section>
    </div>
  );
}

type TypingRulesModeCopy = {
  label: string;
  title: string;
  subtitle: string;
  steps: Array<{ title: string; detail: string }>;
};

const typingRulesEnglish: Record<TypingMode, TypingRulesModeCopy> = {
  beginner: {
    label: "Beginner",
    title: "Beginner",
    subtitle: "See the picture or hear the audio, then complete the pinyin with tones.",
    steps: [
      { title: "Look and listen", detail: "See a picture or hear the audio clue." },
      { title: "Choose tones", detail: "The base pinyin is provided. Choose the correct tone for each syllable." },
      { title: "Finish the answer", detail: "Complete the full pinyin, check the answer, and continue." },
    ],
  },
  intermediate: {
    label: "Intermediate",
    title: "Intermediate",
    subtitle: "Use the picture or audio clue to type the full pinyin by yourself.",
    steps: [
      { title: "Read the clue", detail: "See a picture and/or hear the audio." },
      { title: "Type full pinyin", detail: "Enter the complete pinyin without pre-filled syllables." },
      { title: "Submit and check", detail: "Check your spelling, then move to the next item." },
    ],
  },
  advanced: {
    label: "Advanced",
    title: "Advanced",
    subtitle: "Listen only and type the pinyin within the time limit.",
    steps: [
      { title: "Listen only", detail: "No picture support. Listen carefully to the audio." },
      { title: "Type under time pressure", detail: "Enter the full pinyin while the timer is running." },
      { title: "Accuracy + speed", detail: "Correct and fast answers help you finish the round." },
    ],
  },
};

const typingRulesCopy: Record<UiLocale, {
  title: string;
  demo: string;
  replay: string;
  close: string;
  start: string;
  level: string;
  chooseTone: string;
  correct: string;
  playDemoAudio: string;
  toneInput: string;
  toneLegend: string;
  umlautInput: string;
  joinedSyllables: string;
  enterAction: string;
  modes: Record<TypingMode, TypingRulesModeCopy>;
}> = {
  en: { title: "Typing Practice", demo: "Demo", replay: "Replay demo", close: "Close", start: "Start", level: "Practice level", chooseTone: "Choose tones", correct: "Correct", playDemoAudio: "Play demo audio", toneInput: "Tone input", toneLegend: "1 = first tone · 2 = second tone · 3 = third tone · 4 = fourth tone · 0 = neutral tone", umlautInput: "Type v for ü.", joinedSyllables: "Write multiple syllables together: zhong1guo2ren2 → zhōngguórén", enterAction: "Use the check button to submit. Enter keeps the current input.", modes: typingRulesEnglish },
  zh: { title: "打字练习", demo: "演示", replay: "重播演示", close: "关闭", start: "开始", level: "练习级别", chooseTone: "选择声调", correct: "正确", playDemoAudio: "播放演示音频", toneInput: "声调输入", toneLegend: "1 = 一声 · 2 = 二声 · 3 = 三声 · 4 = 四声 · 0 = 轻声", umlautInput: "ü 输入为 v。", joinedSyllables: "多音节连写：zhong1guo2ren2 → zhōngguórén", enterAction: "使用检查按钮提交；Enter 只保留当前输入。", modes: {
    beginner: { label: "初级", title: "初级", subtitle: "看图或听音后，完成拼音声调。", steps: [{ title: "看图或听音", detail: "通过图片或音频确认词语。" }, { title: "选择声调", detail: "为每个音节选择正确声调。" }, { title: "完成答案", detail: "完成整词拼音并查看结果。" }] },
    intermediate: { label: "中级", title: "中级", subtitle: "看图或听音后，自己输入完整拼音。", steps: [{ title: "查看线索", detail: "看图片和/或听音频。" }, { title: "输入完整拼音", detail: "不提供预填音节，自己输入完整拼音。" }, { title: "提交并检查", detail: "检查拼写后进入下一题。" }] },
    advanced: { label: "高级", title: "高级", subtitle: "只听音频，在限时内输入拼音。", steps: [{ title: "只听音", detail: "没有图片提示，请仔细听音频。" }, { title: "限时输入", detail: "在倒计时内输入完整拼音。" }, { title: "检查准确与速度", detail: "又快又准地完成练习。" }] },
  } },
  ko: { title: "타이핑 연습", demo: "데모", replay: "데모 다시 보기", close: "닫기", start: "시작", level: "연습 단계", chooseTone: "성조를 선택하세요", correct: "정답", playDemoAudio: "데모 음성 재생", toneInput: "성조 입력", toneLegend: "1 = 1성 · 2 = 2성 · 3 = 3성 · 4 = 4성 · 0 = 경성", umlautInput: "ü는 v로 입력합니다.", joinedSyllables: "여러 음절은 붙여 씁니다: zhong1guo2ren2 → zhōngguórén", enterAction: "확인 버튼으로 제출합니다. Enter는 현재 입력을 유지합니다.", modes: {
    beginner: { label: "초급", title: "초급", subtitle: "그림이나 음성을 확인하고 성조를 완성하세요.", steps: [{ title: "보고 듣기", detail: "그림을 보거나 음성을 들어 단어를 확인하세요." }, { title: "성조 선택하기", detail: "각 음절에 맞는 성조를 선택하세요." }, { title: "정답 완성하기", detail: "전체 병음을 완성하고 정답을 확인하세요." }] },
    intermediate: { label: "중급", title: "중급", subtitle: "그림이나 음성을 확인한 후 완전한 병음을 직접 입력하세요.", steps: [{ title: "단서 확인하기", detail: "그림을 보거나 음성을 들어 내용을 판단하세요." }, { title: "전체 병음 입력하기", detail: "제시된 병음 없이 직접 완전한 병음을 입력하세요." }, { title: "제출하고 확인하기", detail: "철자를 확인한 후 다음 문제로 이동하세요." }] },
    advanced: { label: "고급", title: "고급", subtitle: "음성만 듣고 제한 시간 안에 병음을 입력하세요.", steps: [{ title: "음성만 듣기", detail: "그림 없이 음성만 듣습니다." }, { title: "제한 시간 안에 입력하기", detail: "시간 안에 완전한 병음을 입력하세요." }, { title: "정확도와 속도 확인하기", detail: "정확하고 빠르게 문제를 완성하세요." }] },
  } },
  ja: { title: "タイピング練習", demo: "デモ", replay: "デモをもう一度見る", close: "閉じる", start: "スタート", level: "練習レベル", chooseTone: "声調を選ぶ", correct: "正解", playDemoAudio: "デモ音声を再生", toneInput: "声調入力", toneLegend: "1 = 第1声 · 2 = 第2声 · 3 = 第3声 · 4 = 第4声 · 0 = 軽声", umlautInput: "ü は v で入力します。", joinedSyllables: "複数音節は続けて入力します: zhong1guo2ren2 → zhōngguórén", enterAction: "確認ボタンで送信します。Enter は現在の入力を保持します。", modes: {
    beginner: { label: "初級", title: "初級", subtitle: "絵や音声を確認して、声調を完成させましょう。", steps: [{ title: "見る・聞く", detail: "絵を見るか音声を聞いて単語を確認します。" }, { title: "声調を選ぶ", detail: "各音節に正しい声調を選びます。" }, { title: "答えを完成", detail: "完全なピンインを作り、答えを確認します。" }] },
    intermediate: { label: "中級", title: "中級", subtitle: "絵や音声を確認し、完全なピンインを入力します。", steps: [{ title: "手がかりを確認", detail: "絵や音声で内容を確認します。" }, { title: "完全なピンインを入力", detail: "表示された音節なしで入力します。" }, { title: "提出して確認", detail: "つづりを確認して次へ進みます。" }] },
    advanced: { label: "上級", title: "上級", subtitle: "音声だけを聞き、制限時間内にピンインを入力します。", steps: [{ title: "音声だけを聞く", detail: "絵の助けなしで注意して聞きます。" }, { title: "制限時間内に入力", detail: "時間内に完全なピンインを入力します。" }, { title: "正確さと速さ", detail: "正確かつ速く練習を終えます。" }] },
  } },
  es: { title: "Práctica de escritura", demo: "Demostración", replay: "Repetir demostración", close: "Cerrar", start: "Empezar", level: "Nivel de práctica", chooseTone: "Elige los tonos", correct: "Correcto", playDemoAudio: "Reproducir audio de demostración", toneInput: "Entrada de tonos", toneLegend: "1 = primer tono · 2 = segundo tono · 3 = tercer tono · 4 = cuarto tono · 0 = tono neutro", umlautInput: "Escribe v para ü.", joinedSyllables: "Escribe las sílabas juntas: zhong1guo2ren2 → zhōngguórén", enterAction: "Usa el botón de comprobar para enviar. Enter conserva el texto actual.", modes: {
    beginner: { label: "Inicial", title: "Inicial", subtitle: "Mira la imagen o escucha el audio y completa los tonos.", steps: [{ title: "Mira y escucha", detail: "Usa la imagen o el audio para reconocer la palabra." }, { title: "Elige los tonos", detail: "Elige el tono correcto para cada sílaba." }, { title: "Completa la respuesta", detail: "Completa el pinyin y comprueba la respuesta." }] },
    intermediate: { label: "Intermedio", title: "Intermedio", subtitle: "Usa la imagen o el audio para escribir el pinyin completo.", steps: [{ title: "Revisa la pista", detail: "Mira una imagen y/o escucha el audio." }, { title: "Escribe el pinyin completo", detail: "Introduce todo el pinyin sin sílabas ya escritas." }, { title: "Envía y comprueba", detail: "Revisa la ortografía y pasa al siguiente ejercicio." }] },
    advanced: { label: "Avanzado", title: "Avanzado", subtitle: "Escucha solo el audio y escribe pinyin antes de que termine el tiempo.", steps: [{ title: "Solo escucha", detail: "No hay imagen: escucha atentamente el audio." }, { title: "Escribe con tiempo limitado", detail: "Introduce el pinyin completo mientras corre el temporizador." }, { title: "Precisión y velocidad", detail: "Completa la ronda con precisión y rapidez." }] },
  } },
  fr: { title: "Exercice de saisie", demo: "Démonstration", replay: "Rejouer la démonstration", close: "Fermer", start: "Commencer", level: "Niveau d'exercice", chooseTone: "Choisir les tons", correct: "Correct", playDemoAudio: "Lire l'audio de démonstration", toneInput: "Saisie des tons", toneLegend: "1 = premier ton · 2 = deuxième ton · 3 = troisième ton · 4 = quatrième ton · 0 = ton neutre", umlautInput: "Tapez v pour ü.", joinedSyllables: "Saisissez les syllabes sans espace : zhong1guo2ren2 → zhōngguórén", enterAction: "Utilisez le bouton de vérification pour envoyer. Entrée conserve la saisie actuelle.", modes: {
    beginner: { label: "Débutant", title: "Débutant", subtitle: "Regardez l'image ou écoutez l'audio, puis complétez les tons.", steps: [{ title: "Regarder et écouter", detail: "Utilisez l'image ou l'audio pour identifier le mot." }, { title: "Choisir les tons", detail: "Choisissez le ton correct pour chaque syllabe." }, { title: "Terminer la réponse", detail: "Complétez le pinyin et vérifiez la réponse." }] },
    intermediate: { label: "Intermédiaire", title: "Intermédiaire", subtitle: "Utilisez l'image ou l'audio pour saisir le pinyin complet.", steps: [{ title: "Observer l'indice", detail: "Regardez une image et/ou écoutez l'audio." }, { title: "Saisir le pinyin complet", detail: "Saisissez tout le pinyin sans syllabes préremplies." }, { title: "Envoyer et vérifier", detail: "Vérifiez l'orthographe, puis passez à la question suivante." }] },
    advanced: { label: "Avancé", title: "Avancé", subtitle: "Écoutez uniquement l'audio et saisissez le pinyin dans le temps imparti.", steps: [{ title: "Écouter seulement", detail: "Sans image, écoutez attentivement l'audio." }, { title: "Saisir dans le temps", detail: "Entrez le pinyin complet avant la fin du temps." }, { title: "Précision et vitesse", detail: "Terminez avec précision et rapidité." }] },
  } },
};

const gameRulesCopy: Record<UiLocale, {
  close: string; demo: string; replay: string; start: string; steps: string; soundOn: string; soundOff: string;
  rhythm: { title: string; summary: string; steps: string[] };
  poison: { title: string; summary: string; steps: Array<[string, string]> };
}> = {
  zh: { close: "关闭", demo: "演示", replay: "重播演示", start: "开始", steps: "步骤", soundOn: "打开声音", soundOff: "关闭声音", rhythm: { title: "拼音节奏挑战", summary: "跟着高亮格子的顺序读拼音。", steps: ["先看一轮节奏提示", "记住格子的位置和顺序", "跟着节拍完成一轮"] }, poison: { title: "女巫的拼音毒药", summary: "轮流选拼音，小心毒药。", steps: [["① 藏毒药", "系统偷偷藏好毒药"], ["② 轮流选择", "读出拼音，再选择一格"], ["③ 踩中毒药", "踩中毒药的玩家淘汰"], ["④ 获胜", "最后留下的玩家获胜"]] } },
  en: { close: "Close", demo: "Demo", replay: "Replay demo", start: "Start", steps: "Steps", soundOn: "Sound on", soundOff: "Sound off", rhythm: { title: "Pinyin Beat Challenge", summary: "Read each pinyin tile in the highlighted order.", steps: ["Watch one beat preview", "Remember the tile order", "Complete one round to the beat"] }, poison: { title: "Pinyin Poison", summary: "Choose carefully. Avoid the poison.", steps: [["① Hide the poison", "The system secretly hides the poison."], ["② Take turns", "Read a pinyin tile and choose it."], ["③ Poison = eliminated", "Choose a poison tile and you are out."], ["④ Last player wins", "The last player remaining wins."]] } },
  ko: { close: "닫기", demo: "데모", replay: "데모 다시 보기", start: "시작", steps: "단계", soundOn: "소리 켜기", soundOff: "소리 끄기", rhythm: { title: "병음 리듬 챌린지", summary: "강조된 칸의 순서에 맞춰 병음을 읽어요.", steps: ["먼저 한 번의 박자 안내를 봐요", "칸의 위치와 순서를 기억해요", "박자에 맞춰 한 라운드를 완성해요"] }, poison: { title: "마녀의 병음 독약", summary: "번갈아 병음을 고르고 독약을 피하세요.", steps: [["① 독약 숨기기", "시스템이 몰래 독약을 숨겨요"], ["② 차례대로 고르기", "병음을 읽고 한 칸을 골라요"], ["③ 독약을 고르면 탈락", "독약 칸을 고르면 탈락해요"], ["④ 마지막 플레이어가 승리", "마지막까지 남은 플레이어가 이겨요"]] } },
  ja: { close: "閉じる", demo: "デモ", replay: "デモをもう一度見る", start: "スタート", steps: "手順", soundOn: "音声オン", soundOff: "音声オフ", rhythm: { title: "ピンイン・リズムチャレンジ", summary: "ハイライトされた順にピンインを読みます。", steps: ["まずリズムの見本を見ます", "マスの位置と順序を覚えます", "拍に合わせて1ラウンドを完成します"] }, poison: { title: "魔女のピンイン毒薬", summary: "順番にピンインを選び、毒薬を避けましょう。", steps: [["① 毒薬を隠す", "システムが毒薬をこっそり隠します。"], ["② 順番に選ぶ", "ピンインを読んでマスを選びます。"], ["③ 毒薬を選ぶ", "毒薬のマスを選ぶと脱落します。"], ["④ 勝利", "最後まで残った人が勝ちます。"]] } },
  es: { close: "Cerrar", demo: "Demostración", replay: "Repetir demostración", start: "Empezar", steps: "Pasos", soundOn: "Activar sonido", soundOff: "Silenciar", rhythm: { title: "Reto de ritmo de pinyin", summary: "Lee cada ficha de pinyin en el orden resaltado.", steps: ["Mira una muestra del ritmo", "Recuerda la posición y el orden", "Completa una ronda al ritmo"] }, poison: { title: "Veneno de pinyin", summary: "Elige con cuidado. Evita el veneno.", steps: [["① Esconde el veneno", "El sistema esconde el veneno en secreto."], ["② Turnos", "Lee una ficha de pinyin y elige una."], ["③ Veneno = eliminado", "Si eliges veneno, quedas eliminado."], ["④ Gana el último", "Gana la última persona que queda."]] } },
  fr: { close: "Fermer", demo: "Démonstration", replay: "Rejouer la démonstration", start: "Commencer", steps: "Étapes", soundOn: "Activer le son", soundOff: "Couper le son", rhythm: { title: "Défi de rythme du pinyin", summary: "Lisez chaque carte de pinyin dans l'ordre mis en évidence.", steps: ["Regardez un aperçu du rythme", "Mémorisez la position et l'ordre", "Terminez un tour en rythme"] }, poison: { title: "Poison du pinyin", summary: "Choisissez avec soin. Évitez le poison.", steps: [["① Cacher le poison", "Le système cache le poison en secret."], ["② Jouer à tour de rôle", "Lisez une case de pinyin et choisissez-la."], ["③ Poison = éliminé", "Choisir une case empoisonnée vous élimine."], ["④ Le dernier gagne", "La dernière personne restante gagne."]] } },
};

const typingDemoAudio: Record<TypingMode, string> = {
  beginner: "mǎ",
  intermediate: "píng guǒ",
  advanced: "zhōng guó rén",
};

function TypingRulesDemo({ locale, level, step, onPlayAudio }: { locale: UiLocale; level: TypingMode; step: number; onPlayAudio: () => void }) {
  const copy = typingRulesCopy[locale];
  const isBeginner = level === "beginner";
  const isIntermediate = level === "intermediate";
  const typedText = isIntermediate ? "ping2guo3" : "zhong1guo2ren2";
  const answer = isBeginner ? "mǎ" : isIntermediate ? "píngguǒ" : "zhōngguórén";
  return (
    <div className={`typing-rules-demo typing-rules-demo-${level}`} data-step={step} aria-label={`${copy.modes[level].label} ${copy.demo}`}>
      <div className="typing-demo-screen">
        <div className="typing-demo-topline">
          <span className="typing-demo-level">{copy.modes[level].label}</span>
          {level === "advanced" && <span className="typing-demo-timer"><i /> 12s</span>}
        </div>
        <div className="typing-demo-body">
          {level !== "advanced" && <span className="typing-demo-clue">{isBeginner ? "🔤" : "🍎"}</span>}
          <button className="typing-demo-audio" type="button" onClick={onPlayAudio} aria-label={copy.playDemoAudio}>🔊</button>
          {isBeginner && <div className="typing-demo-tone-word"><b>ma</b><span>{copy.chooseTone}</span><div><i>1</i><i>2</i><i className="selected">3</i><i>4</i><i>0</i></div></div>}
          {isIntermediate && <div className="typing-demo-input"><span>{typedText}</span><i /></div>}
          {level === "advanced" && <div className="typing-demo-input"><span>{typedText}</span><i /></div>}
        </div>
        <div className="typing-demo-result"><span>{answer}</span><b>✓ {copy.correct}</b></div>
      </div>
    </div>
  );
}

function TypingRulesModal({ locale, level, onLevelChange, onPlayDemo, onStart, onClose }: {
  locale: UiLocale;
  level: TypingMode;
  onLevelChange: (level: TypingMode) => void;
  onPlayDemo: (pinyin: string) => void;
  onStart: (level: TypingMode) => void;
  onClose: () => void;
}) {
  const [step, setStep] = useState(0);
  const [replayKey, setReplayKey] = useState(0);
  const copy = typingRulesCopy[locale];
  const config = copy.modes[level];
  const replay = () => {
    setStep(0);
    setReplayKey((value) => value + 1);
    onPlayDemo(typingDemoAudio[level]);
  };

  useEffect(() => {
    setStep(0);
    const timers = [
      window.setTimeout(() => setStep(1), 1450),
      window.setTimeout(() => setStep(2), 2900),
      window.setTimeout(() => setStep(0), 4350),
    ];
    return () => timers.forEach(window.clearTimeout);
  }, [level, replayKey]);

  return (
    <div className="typing-rules-overlay" role="dialog" aria-modal="true" aria-label={`${copy.title} ${uiCopy[locale].rules}`}>
      <section className="typing-rules-modal">
        <header>
          <div><h3>{copy.title}</h3><p>{config.subtitle}</p></div>
          <button className="typing-rules-close" onClick={onClose} aria-label={copy.close}>×</button>
        </header>
        <div className="typing-rules-tabs" role="tablist" aria-label={copy.level}>
          {(Object.keys(typingRulesEnglish) as TypingMode[]).map((item) => <button key={item} className={item === level ? "active" : ""} onClick={() => onLevelChange(item)} role="tab" aria-selected={item === level}>{copy.modes[item].label}</button>)}
        </div>
        <div className="typing-rules-main">
          <section className="typing-rules-copy">
            <h4>{config.title}</h4>
            <div className="typing-rules-steps">
              {config.steps.map((item, index) => <button key={item.title} className={step === index ? "active" : ""} onClick={() => setStep(index)}>
                <i>{index + 1}</i><span><strong>{item.title}</strong><small>{item.detail}</small></span>
              </button>)}
            </div>
            <section className="typing-tone-input-rule" aria-label={copy.toneInput}>
              <strong>{copy.toneInput}</strong>
              <p>{copy.toneLegend}</p>
              <p>{copy.umlautInput}</p>
              <small>ma1 → mā　ma3 → mǎ　ma0 → ma　nv3 → nǚ</small>
              <small>{copy.joinedSyllables}</small>
              <small>{copy.enterAction}</small>
            </section>
          </section>
          <section className="typing-rules-preview">
            <div className="typing-rules-preview-heading"><h4>{copy.demo}</h4><button onClick={replay}>↻ {copy.replay}</button></div>
            <TypingRulesDemo locale={locale} level={level} step={step} onPlayAudio={() => onPlayDemo(typingDemoAudio[level])} />
          </section>
        </div>
        <footer><button className="typing-rules-start" onClick={() => onStart(level)}>{copy.start} {config.label}</button><button className="typing-rules-cancel" onClick={onClose}>{copy.close}</button></footer>
      </section>
    </div>
  );
}

function PotionRulesModal({ uiLocale, onStart, onClose }: { uiLocale: UiLocale; onStart: () => void; onClose: () => void }) {
  const [demoPhase, setDemoPhase] = useState(0);
  const timers = useRef<number[]>([]);
  const clearTimers = () => { timers.current.forEach(window.clearTimeout); timers.current = []; };
  const runFullDemo = () => {
    clearTimers();
    setDemoPhase(0);
    [1600, 3400, 5600, 8200, 12000].forEach((delay, index) => timers.current.push(window.setTimeout(() => setDemoPhase(index + 1), delay)));
  };
  useEffect(() => {
    runFullDemo();
    return clearTimers;
  }, []);
  const ui = gameRulesCopy[uiLocale];
  const content = ui.poison;
  const language = uiLocaleToContentLanguage(uiLocale);
  return (
    <div className="game-rules-overlay potion-rules-overlay" role="dialog" aria-modal="true" aria-label={`${content.title} ${uiCopy[uiLocale].rules}`}>
      <section className="potion-rules-card">
        <header className="potion-rules-header"><div><h3>{content.title}</h3><p>{content.summary}</p></div><div className="potion-rules-header-actions"><button className="game-rules-close" onClick={onClose} aria-label={ui.close}>×</button></div></header>
        <main className="potion-rules-layout">
          <div className="potion-rules-step-list">
            {content.steps.map(([heading, detail]) => <article key={heading}><div><strong>{heading}</strong><p>{detail}</p></div></article>)}
          </div>
          <section className="potion-rules-preview">
            <div className="potion-rules-preview-heading"><h4>{ui.demo}</h4><button onClick={runFullDemo}>↻ {ui.replay}</button></div>
            <PotionRulesDemo step={4} phase={demoPhase} locale={uiLocale} />
          </section>
        </main>
        <footer className="potion-rules-footer"><button className="game-rules-start" onClick={onStart}>{ui.start}</button><button className="game-rules-cancel" onClick={onClose}>{ui.close}</button></footer>
      </section>
    </div>
  );
}

const potionRulesDemoCopy: Record<UiLocale, Record<"hide" | "hidden" | "p1m" | "p2turn" | "p2poison" | "p2out" | "start" | "p1safe" | "refill" | "p1poison" | "p3wins" | "player", string>> = {
  zh: { hide: "毒药藏入格子", hidden: "毒药藏好了！", p1m: "玩家 1 选择 m", p2turn: "轮到玩家 2", p2poison: "玩家 2 选择毒药格", p2out: "玩家 2 淘汰，剩余玩家继续", start: "玩家 1、玩家 2、玩家 3 开始游戏", p1safe: "玩家 1 选择安全格", refill: "毒药用完，重新投毒", p1poison: "玩家 1 中毒淘汰", p3wins: "🏆 玩家 3 获胜", player: "玩家" },
  en: { hide: "The poison goes into a tile", hidden: "Poison hidden!", p1m: "Player 1 chooses m", p2turn: "Player 2's turn", p2poison: "Player 2 chooses poison", p2out: "Player 2 is out. The others keep playing.", start: "Players 1, 2, and 3 start playing.", p1safe: "Player 1 chooses a safe tile.", refill: "No poison left. Hide new poison.", p1poison: "Player 1 finds poison and is out.", p3wins: "🏆 Player 3 wins", player: "Player" },
  ko: { hide: "독약을 칸에 숨겨요", hidden: "독약을 숨겼어요!", p1m: "플레이어 1이 m을 선택해요", p2turn: "플레이어 2 차례", p2poison: "플레이어 2가 독약 칸을 골라요", p2out: "플레이어 2가 탈락하고 남은 플레이어가 계속해요", start: "플레이어 1, 2, 3이 게임을 시작해요", p1safe: "플레이어 1이 안전한 칸을 골라요", refill: "독약이 없어서 다시 숨겨요", p1poison: "플레이어 1이 독약을 골라 탈락해요", p3wins: "🏆 플레이어 3 승리", player: "플레이어" },
  ja: { hide: "毒薬をマスに隠します", hidden: "毒薬を隠しました！", p1m: "プレイヤー1が m を選びます", p2turn: "プレイヤー2の番", p2poison: "プレイヤー2が毒薬を選びます", p2out: "プレイヤー2は脱落。残りの人が続けます。", start: "プレイヤー1、2、3がゲームを始めます", p1safe: "プレイヤー1が安全なマスを選びます", refill: "毒薬がなくなりました。もう一度隠します。", p1poison: "プレイヤー1が毒薬を選んで脱落", p3wins: "🏆 プレイヤー3の勝ち", player: "プレイヤー" },
  es: { hide: "El veneno se oculta en una ficha", hidden: "¡Veneno oculto!", p1m: "El jugador 1 elige m", p2turn: "Turno del jugador 2", p2poison: "El jugador 2 elige veneno", p2out: "El jugador 2 queda eliminado. Los demás continúan.", start: "Los jugadores 1, 2 y 3 empiezan a jugar.", p1safe: "El jugador 1 elige una ficha segura.", refill: "No queda veneno. Se esconde veneno nuevo.", p1poison: "El jugador 1 encuentra veneno y queda eliminado.", p3wins: "🏆 Gana el jugador 3", player: "Jugador" },
  fr: { hide: "Le poison est caché dans une case", hidden: "Poison caché !", p1m: "Le joueur 1 choisit m", p2turn: "Au tour du joueur 2", p2poison: "Le joueur 2 choisit le poison", p2out: "Le joueur 2 est éliminé. Les autres continuent.", start: "Les joueurs 1, 2 et 3 commencent à jouer.", p1safe: "Le joueur 1 choisit une case sûre.", refill: "Il n'y a plus de poison. On le cache à nouveau.", p1poison: "Le joueur 1 trouve le poison et est éliminé.", p3wins: "🏆 Le joueur 3 gagne", player: "Joueur" },
};

function PotionRulesDemo({ step, phase, locale }: { step: 1 | 2 | 3 | 4; phase: number; locale: UiLocale }) {
  const tiles = ["b", "p", "m", "f"];
  const copy = potionRulesDemoCopy[locale];
  const status = step === 1
    ? (phase < 2 ? copy.hide : copy.hidden)
    : step === 2
      ? (phase < 2 ? copy.p1m : copy.p2turn)
      : step === 3
        ? (phase < 2 ? copy.p2poison : copy.p2out)
        : phase < 1
          ? copy.start
          : phase < 2
            ? copy.p1safe
            : phase < 3
              ? copy.p2out
              : phase < 4
                ? copy.refill
                : phase < 5
                  ? copy.p1poison
                  : copy.p3wins;
  const p2Out = (step === 3 && phase > 1) || (step === 4 && phase >= 2);
  const p1Out = step === 4 && phase >= 4;
  return <div className={`potion-rules-demo-stage potion-rules-demo-step-${step}`} data-phase={phase}>
    <div className="potion-demo-players"><span className={`potion-player-1 ${p1Out ? "out" : ""}`}>{copy.player} 1</span><span className={`potion-player-2 ${p2Out ? "out" : ""}`}>{copy.player} 2</span>{step >= 3 && <span className={`potion-player-3 ${step === 4 && phase >= 5 ? "winner" : ""}`}>{copy.player} 3</span>}</div>
    <div className="potion-demo-board">{tiles.map((tile, index) => {
      const hiding = step === 1 && index === 2 && phase > 0;
      const p1Safe = (step === 2 && index === 2 && phase > 0) || (step === 4 && index === 2 && phase >= 1);
      const p2Poison = (step === 3 && index === 1 && phase > 0) || (step === 4 && index === 1 && phase >= 2);
      const p1Poison = step === 4 && index === 0 && phase >= 4;
      return <div key={tile} className={`potion-demo-tile ${(hiding || p2Poison || p1Poison) ? "poison" : ""} ${p1Safe ? "selected potion-player-1" : ""}`}>{tile}{hiding && <CourseImage src="/assets/games/pinyin-poison/poison-bottle.png" alt="" />}{p1Safe && <i>✓</i>}{(p2Poison || p1Poison) && <i>☠</i>}</div>;
    })}</div>
    <strong>{status}</strong>
  </div>;
}

const roadTripHanziPrompts: Record<string, string> = {
  ba: "八", ma: "妈", mi: "米", ni: "你", hao: "好", hu: "湖", shu: "书", shui: "水",
  hua: "花", guo: "果", yu: "鱼", zhong: "中", ren: "人", dian: "电", ying: "影",
  mao: "猫", gou: "狗", bing: "冰", qing: "青", xue: "雪", yue: "月",
};

function roadTripToneSyllable(base: string, tone: 1 | 2 | 3 | 4) {
  return addToneMark(base, tone);
}

function roadTripBasePool(category: RoadTripCategory, difficulty: RoadTripDifficulty) {
  const easyInitials = new Set(["b", "p", "m", "f", "d", "t", "n", "l", "g", "k", "h", "y", "w"]);
  const normalInitials = new Set([...easyInitials, "j", "q", "x", "z", "c", "s"]);
  const selectedInitials = initials.filter((item) => difficulty === "hard" || (difficulty === "normal" ? normalInitials : easyInitials).has(item));
  const selectedFinals = difficulty === "easy"
    ? [...simpleFinals, ...compoundFinals]
    : difficulty === "normal"
      ? [...simpleFinals, ...compoundFinals, ...frontNasalFinals, ...backNasalFinals]
      : Object.values(finalCategoryData).flat();
  const syllables = legalBeatSyllables(difficulty);
  if (category === "initials") return selectedInitials;
  if (category === "finals") return selectedFinals;
  if (category === "tonedSyllables") return syllables.flatMap((item) => ([1, 2, 3, 4] as const).map((tone) => roadTripToneSyllable(item, tone)));
  return [...selectedInitials, ...selectedFinals, ...syllables];
}

const roadTripStagePlan: Record<RoadTripDifficulty, Array<{ stage: RoadTripStage; count: number }>> = {
  easy: [{ stage: "warmup", count: 2 }, { stage: "challenge", count: 2 }, { stage: "sprint", count: 1 }],
  normal: [{ stage: "warmup", count: 2 }, { stage: "challenge", count: 2 }, { stage: "sprint", count: 1 }],
  hard: [{ stage: "warmup", count: 2 }, { stage: "challenge", count: 2 }, { stage: "sprint", count: 1 }],
};

function roadTripStageDifficulty(difficulty: RoadTripDifficulty, stage: RoadTripStage): RoadTripDifficulty {
  if (difficulty === "easy") return stage === "sprint" ? "normal" : "easy";
  if (difficulty === "normal") return stage === "warmup" ? "easy" : stage === "challenge" ? "normal" : "hard";
  return stage === "warmup" ? "normal" : "hard";
}

function hasRoadTripRecording(value: string) {
  const { plain, tone } = pinyinAudioKey(value);
  if (initials.includes(value)) return true;
  const audioBase = finalAudioIds.has(plain) ? (directFinalAudioKeys[plain] ?? finalAudioAliases[plain] ?? plain) : plain;
  const key = `${audioBase}${tone ? `-${tone}` : ""}`;
  return Boolean(pinyinAudioManifest[key]);
}

function roadTripQuestionPool(category: RoadTripCategory, difficulty: RoadTripDifficulty, stage: RoadTripStage) {
  return [...new Set(roadTripBasePool(category, roadTripStageDifficulty(difficulty, stage))
    .map((item) => item.normalize("NFC"))
    .filter(hasRoadTripRecording))];
}

function roadTripGridPool(category: RoadTripCategory, difficulty: RoadTripDifficulty) {
  return [...new Set(roadTripStagePlan[difficulty].flatMap(({ stage }) => roadTripQuestionPool(category, difficulty, stage)))];
}

const roadTripShuffleBags = new Map<string, string[]>();

function drawRoadTripBag(category: RoadTripCategory, difficulty: RoadTripDifficulty, stage: RoadTripStage, pool: readonly string[], count: number, used: ReadonlySet<string>) {
  const key = `${category}:${difficulty}:${stage}`;
  const allowed = new Set(pool);
  let bag = (roadTripShuffleBags.get(key) ?? []).filter((item) => allowed.has(item) && !used.has(item));
  const drawn: string[] = [];
  while (drawn.length < count) {
    if (!bag.length) {
      const refill = shuffleBeatItems(pool.filter((item) => !used.has(item) && !drawn.includes(item)));
      if (!refill.length) break;
      bag = refill;
    }
    const next = bag.shift();
    if (next && !used.has(next) && !drawn.includes(next)) drawn.push(next);
  }
  roadTripShuffleBags.set(key, bag);
  return drawn;
}

function createRoadTripQuestions(category: RoadTripCategory, difficulty: RoadTripDifficulty): RoadTripQuestion[] {
  const plan = roadTripStagePlan[difficulty];
  const allPlayable = [...new Set(plan.flatMap(({ stage }) => roadTripQuestionPool(category, difficulty, stage)))];
  const used = new Set<string>();
  const questions: RoadTripQuestion[] = [];

  plan.forEach(({ stage, count }) => {
    const staged = drawRoadTripBag(category, difficulty, stage, roadTripQuestionPool(category, difficulty, stage), count, used);
    const fallback = shuffleBeatItems(allPlayable.filter((item) => !used.has(item) && !staged.includes(item)));
    [...staged, ...fallback].slice(0, count).forEach((correct) => {
      used.add(correct);
      questions.push({
        id: `road-trip-${category}-${difficulty}-${stage}-${questions.length}-${correct}`,
        correct,
        category,
        stage,
      });
    });
  });

  return questions;
}

function createRoadTripReadRounds(
  category: RoadTripCategory,
  difficulty: RoadTripDifficulty,
  questions = createRoadTripQuestions(category, difficulty),
): RoadTripReadRound[] {
  const sourcePool = [...new Set([
    ...roadTripGridPool(category, difficulty),
    ...questions.map((question) => question.correct),
  ].map((item) => item.normalize("NFC")))];
  return questions.map((question) => createRoadTripGridRound(question, sourcePool, difficulty));
}

function roadTripGridShape(difficulty: RoadTripDifficulty, available: number) {
  if (difficulty === "easy") {
    const useSix = available >= 6 && Math.random() < .5;
    if (useSix) return { columns: 3, rows: 2, cellCount: 6 };
    if (available >= 4) return { columns: 2, rows: 2, cellCount: 4 };
    const cellCount = Math.max(1, available);
    return { columns: cellCount, rows: 1, cellCount };
  }
  const preferred = difficulty === "normal" ? 3 : 4;
  const preferredCount = preferred * preferred;
  if (available >= preferredCount) return { columns: preferred, rows: preferred, cellCount: preferredCount };
  const cellCount = Math.max(1, available);
  const columns = Math.max(1, Math.min(preferred, Math.floor(Math.sqrt(cellCount))));
  const rows = Math.ceil(cellCount / columns);
  return { columns, rows, cellCount: rows * columns === cellCount ? cellCount : Math.max(1, Math.floor(cellCount / columns) * columns) };
}

function roadTripNeighbors(cell: number, rows: number, columns: number, cellCount: number) {
  const row = Math.floor(cell / columns);
  const column = cell % columns;
  return [
    row > 0 ? cell - columns : -1,
    row < rows - 1 && cell + columns < cellCount ? cell + columns : -1,
    column > 0 ? cell - 1 : -1,
    column < columns - 1 && cell + 1 < cellCount ? cell + 1 : -1,
  ].filter((value) => value >= 0 && value < cellCount);
}

function chooseRoadTripStep(candidates: number[], recent: number[], previous: number | undefined) {
  const weighted = candidates.map((candidate) => ({
    candidate,
    weight: (candidate === previous ? .22 : 1) * (recent.includes(candidate) ? .4 : 1),
  }));
  const total = weighted.reduce((sum, entry) => sum + entry.weight, 0);
  let choice = Math.random() * total;
  for (const entry of weighted) {
    choice -= entry.weight;
    if (choice <= 0) return entry.candidate;
  }
  return weighted[weighted.length - 1]?.candidate ?? candidates[0];
}

function createRoadTripPath(stop: number, rows: number, columns: number, cellCount: number, difficulty: RoadTripDifficulty) {
  // Route length counts visible stations; it keeps the whole motion below two seconds.
  const [minimum, maximum] = difficulty === "easy" ? [4, 7] : difficulty === "normal" ? [6, 10] : [8, 13];
  const visibleStations = minimum + Math.floor(Math.random() * (maximum - minimum + 1));
  const backwards = [stop];
  let current = stop;
  let previous: number | undefined;
  for (let step = 0; step < visibleStations - 1; step += 1) {
    const neighbors = roadTripNeighbors(current, rows, columns, cellCount);
    if (!neighbors.length) break;
    const next = chooseRoadTripStep(neighbors, backwards.slice(-3), previous);
    backwards.push(next);
    previous = current;
    current = next;
  }
  return backwards.reverse();
}

function createRoadTripStepDurations(routeLength: number, difficulty: RoadTripDifficulty) {
  const moveCount = Math.max(routeLength - 1, 0);
  const [minimum, maximum] = difficulty === "easy" ? [260, 380] : difficulty === "normal" ? [180, 300] : [140, 250];
  const fakeSlowStep = difficulty === "hard" && moveCount > 5 ? 1 + Math.floor(Math.random() * Math.max(moveCount - 4, 1)) : -1;
  const durations = Array.from({ length: moveCount }, (_, index) => {
    const remaining = moveCount - index;
    const base = Math.round(minimum + Math.random() * (maximum - minimum));
    const braking = remaining <= 2 ? 70 + (2 - remaining) * 80 : 0;
    return base + braking + (index === fakeSlowStep ? 120 : 0);
  });
  const targetTotal = difficulty === "easy" ? 1600 : difficulty === "normal" ? 1700 : 1700;
  const total = durations.reduce((sum, duration) => sum + duration, 0);
  if (total <= targetTotal || !total) return durations;
  const ratio = targetTotal / total;
  return durations.map((duration) => Math.max(difficulty === "hard" ? 115 : 145, Math.round(duration * ratio)));
}

function createRoadTripGridRound(question: RoadTripQuestion, pool: readonly string[], difficulty: RoadTripDifficulty): RoadTripReadRound {
  const target = question.correct.normalize("NFC");
  const usablePool = [...new Set(pool.map((item) => item.normalize("NFC")))];
  const { columns, rows, cellCount } = roadTripGridShape(difficulty, usablePool.length);
  const values = shuffleBeatItems([target, ...shuffleBeatItems(usablePool.filter((item) => item !== target)).slice(0, cellCount - 1)]);
  const cells = values.map((value, index) => ({
    id: `${question.id}-cell-${index}`,
    value,
    audioKey: value,
    row: Math.floor(index / columns),
    column: index % columns,
  }));
  const stoppedCell = Math.max(0, cells.findIndex((cell) => cell.value === target));
  const route = createRoadTripPath(stoppedCell, rows, columns, cells.length, difficulty);
  return { question, cells, rows, columns, route, stoppedCell, stepDurations: createRoadTripStepDurations(route.length, difficulty) };
}

function createRoadTripDemoRound() {
  const question: RoadTripQuestion = {
    id: "road-trip-demo-ma3",
    correct: "mǎ",
    category: "tonedSyllables",
    stage: "warmup",
  };
  return createRoadTripGridRound(question, ["mā", "má", "mǎ", "mà", "bā", "pā", "fā", "nǐ", "hǎo"], "normal");
}

type RoadTripCopy = {
  title: string; subtitle: string; solo: string; classroom: string; mode: string; content: string; difficulty: string;
  readHint: string; readNow: string; nextStop: string;
  initials: string; finals: string; toned: string; mixed: string; easy: string; normal: string; hard: string;
  rules: string; start: string; close: string; back: string; progress: string;
  replayAudio: string; pause: string; resume: string; correct: string; finish: string;
  stopsPracticed: string; again: string; setup: string;
  warmup: string; challenge: string; sprint: string;
  markForReview: string; markedForReview: string; reviewMarked: string; reviewList: string; noReviewItems: string; reviewComplete: string;
  steps: [string, string, string]; demo: string; yourTurn: string;
};

const roadTripCopy: Record<UiLocale, RoadTripCopy> = {
  zh: { title: "拼音飙车赛", subtitle: "Pinyin Road Trip", solo: "单人模式", classroom: "课堂模式", mode: "参与方式", readHint: "汽车停到哪里，就读出哪里的拼音。", readNow: "读一读", nextStop: "下一站", content: "内容", difficulty: "难度", initials: "声母", finals: "韵母", toned: "带声调音节", mixed: "综合", easy: "Easy", normal: "Normal", hard: "Hard", rules: "规则", start: "开始", close: "关闭", back: "返回游戏列表", progress: "进度", replayAudio: "重播音频", pause: "暂停", resume: "继续", correct: "完成！", finish: "到达终点", stopsPracticed: "已练习站数", again: "再玩一次", setup: "返回设置", warmup: "热身", challenge: "挑战", sprint: "冲刺", markForReview: "标记待复习", markedForReview: "已标记待复习", reviewMarked: "复习错点", reviewList: "待复习拼音", noReviewItems: "本局没有标记待复习的拼音。", reviewComplete: "复习完成", steps: ["看好小车，它会在拼音之间乱跑。", "看它停在哪儿，停车前你不会知道答案。", "马上读出来，5 轮看看你能答对几次。"], demo: "自动演示", yourTurn: "你的回合" },
  en: { title: "Pinyin Road Trip", subtitle: "Pinyin Road Trip", solo: "Solo", classroom: "Classroom", mode: "Players", readHint: "Read the pinyin where the car stops.", readNow: "Read now", nextStop: "Next stop", content: "Content", difficulty: "Difficulty", initials: "Initials", finals: "Finals", toned: "Toned syllables", mixed: "Mixed", easy: "Easy", normal: "Normal", hard: "Hard", rules: "Rules", start: "Start", close: "Close", back: "Back to games", progress: "Progress", replayAudio: "Replay audio", pause: "Pause", resume: "Resume", correct: "Complete!", finish: "Finish line", stopsPracticed: "Stops practiced", again: "Play again", setup: "Back to setup", warmup: "Warm-up", challenge: "Challenge", sprint: "Sprint", markForReview: "Mark for review", markedForReview: "Marked for review", reviewMarked: "Review marked", reviewList: "Pinyin to review", noReviewItems: "No pinyin was marked for review this round.", reviewComplete: "Review complete", steps: ["Watch the car. It races between the pinyin tiles.", "See where it stops. You will not know the answer before it stops.", "Read it right away. See how many of 5 rounds you get right."], demo: "Live demo", yourTurn: "Your turn" },
  ko: { title: "병음 레이싱", subtitle: "Pinyin Road Trip", solo: "개인 모드", classroom: "수업 모드", mode: "참여 방식", readHint: "차가 멈춘 곳의 병음을 읽어요.", readNow: "읽어 보세요", nextStop: "다음 정류장", content: "내용", difficulty: "난이도", initials: "성모", finals: "운모", toned: "성조 음절", mixed: "종합", easy: "Easy", normal: "Normal", hard: "Hard", rules: "규칙", start: "시작", close: "닫기", back: "게임 목록으로", progress: "진행", replayAudio: "음원 다시 듣기", pause: "일시정지", resume: "계속", correct: "완료!", finish: "결승선", stopsPracticed: "연습한 정류장", again: "다시 하기", setup: "설정으로", warmup: "워밍업", challenge: "도전", sprint: "스퍼트", markForReview: "복습 표시", markedForReview: "복습 표시됨", reviewMarked: "표시한 항목 복습", reviewList: "복습할 병음", noReviewItems: "이번 게임에 복습 표시한 병음이 없어요.", reviewComplete: "복습 완료", steps: ["차가 병음 칸 사이를 달리는 모습을 봐요.", "어디에 멈추는지 보세요. 멈추기 전에는 답을 알 수 없어요.", "바로 읽어 보세요. 5라운드에서 몇 개를 맞힐까요?"], demo: "자동 데모", yourTurn: "당신의 차례" },
  ja: { title: "ピンイン・ロードレース", subtitle: "Pinyin Road Trip", solo: "ひとり", classroom: "教室", mode: "参加方法", readHint: "車が止まったピンインを読みます。", readNow: "読んでみよう", nextStop: "次の地点", content: "内容", difficulty: "難易度", initials: "声母", finals: "韻母", toned: "声調つき音節", mixed: "総合", easy: "Easy", normal: "Normal", hard: "Hard", rules: "ルール", start: "開始", close: "閉じる", back: "ゲーム一覧へ", progress: "進行", replayAudio: "音声をもう一度聞く", pause: "一時停止", resume: "続ける", correct: "完了！", finish: "ゴール", stopsPracticed: "練習した地点", again: "もう一度", setup: "設定へ", warmup: "ウォームアップ", challenge: "チャレンジ", sprint: "スパート", markForReview: "復習に追加", markedForReview: "復習に追加済み", reviewMarked: "復習する", reviewList: "復習するピンイン", noReviewItems: "今回、復習に追加したピンインはありません。", reviewComplete: "復習完了", steps: ["車がピンインの間を走るのを見ます。", "どこで止まるか見ます。止まるまで答えは分かりません。", "すぐに読みます。5ラウンドでいくつ正解できるかな。"], demo: "自動デモ", yourTurn: "あなたの番" },
  es: { title: "Carrera de pinyin", subtitle: "Pinyin Road Trip", solo: "Individual", classroom: "Clase", mode: "Participantes", readHint: "Lee el pinyin donde se detenga el coche.", readNow: "Lee ahora", nextStop: "Siguiente parada", content: "Contenido", difficulty: "Dificultad", initials: "Iniciales", finals: "Finales", toned: "Sílabas con tono", mixed: "Mixto", easy: "Easy", normal: "Normal", hard: "Hard", rules: "Reglas", start: "Empezar", close: "Cerrar", back: "Volver a juegos", progress: "Progreso", replayAudio: "Repetir audio", pause: "Pausa", resume: "Continuar", correct: "¡Completado!", finish: "Meta", stopsPracticed: "Paradas practicadas", again: "Jugar de nuevo", setup: "Volver a ajustes", warmup: "Calentamiento", challenge: "Desafío", sprint: "Sprint", markForReview: "Marcar para repasar", markedForReview: "Marcado para repasar", reviewMarked: "Repasar marcados", reviewList: "Pinyin para repasar", noReviewItems: "No marcaste pinyin para repasar en esta partida.", reviewComplete: "Repaso completado", steps: ["Mira el coche mientras corre entre los pinyin.", "Mira dónde se detiene. No sabrás la respuesta antes de que pare.", "Léelo de inmediato. Mira cuántas de 5 rondas aciertas."], demo: "Demo automática", yourTurn: "Tu turno" },
  fr: { title: "Course de pinyin", subtitle: "Pinyin Road Trip", solo: "Solo", classroom: "Classe", mode: "Participants", readHint: "Lisez le pinyin où la voiture s'arrête.", readNow: "À lire", nextStop: "Prochaine étape", content: "Contenu", difficulty: "Difficulté", initials: "Initiales", finals: "Finales", toned: "Syllabes tonées", mixed: "Mixte", easy: "Easy", normal: "Normal", hard: "Hard", rules: "Règles", start: "Commencer", close: "Fermer", back: "Retour aux jeux", progress: "Progression", replayAudio: "Réécouter", pause: "Pause", resume: "Reprendre", correct: "Terminé !", finish: "Arrivée", stopsPracticed: "Arrêts travaillés", again: "Rejouer", setup: "Retour aux réglages", warmup: "Échauffement", challenge: "Défi", sprint: "Sprint", markForReview: "À revoir", markedForReview: "À revoir", reviewMarked: "Réviser les éléments marqués", reviewList: "Pinyin à revoir", noReviewItems: "Aucun pinyin n'a été marqué à revoir.", reviewComplete: "Révision terminée", steps: ["Regardez la voiture circuler entre les pinyin.", "Voyez où elle s'arrête. La réponse est inconnue avant l'arrêt.", "Lisez tout de suite. Voyez combien de 5 manches vous réussissez."], demo: "Démo automatique", yourTurn: "Votre tour" },
};

const roadTripReadPhaseCopy: Record<UiLocale, {
  ready: string;
  watchCar: string;
  slowing: string;
  readDone: string;
  classroomRead: string;
}> = {
  zh: { ready: "准备好", watchCar: "看好小车，停到哪里就读哪里", slowing: "快要停车了…", readDone: "我读完了", classroomRead: "一起读 / 抢答" },
  en: { ready: "Get ready", watchCar: "Watch the car and read where it stops", slowing: "Almost there…", readDone: "I finished reading", classroomRead: "Read together / Quick answer" },
  ko: { ready: "준비", watchCar: "차가 멈춘 곳의 병음을 읽어 보세요", slowing: "곧 멈춰요…", readDone: "다 읽었어요", classroomRead: "함께 읽기 / 빠르게 답하기" },
  ja: { ready: "準備", watchCar: "車が止まった場所のピンインを読みましょう", slowing: "もうすぐ止まります…", readDone: "読み終わった", classroomRead: "一緒に読む / 早押し" },
  es: { ready: "Prepárate", watchCar: "Mira el coche y lee donde se detenga", slowing: "Casi se detiene…", readDone: "He terminado", classroomRead: "Leer juntos / Respuesta rápida" },
  fr: { ready: "Préparez-vous", watchCar: "Regardez la voiture et lisez là où elle s'arrête", slowing: "Elle va s'arrêter…", readDone: "J'ai fini de lire", classroomRead: "Lire ensemble / Réponse rapide" },
};

const roadTripRoundCopy: Record<UiLocale, { score: string; streak: string; correctRead: string; readAgain: string; turbo: string }> = {
  zh: { score: "得分", streak: "连击", correctRead: "✓ 读对了", readAgain: "↻ 再读一次", turbo: "TURBO" },
  en: { score: "Score", streak: "Streak", correctRead: "✓ Read correctly", readAgain: "↻ Read again", turbo: "TURBO" },
  ko: { score: "점수", streak: "연속", correctRead: "✓ 맞게 읽었어요", readAgain: "↻ 다시 읽기", turbo: "TURBO" },
  ja: { score: "スコア", streak: "連続", correctRead: "✓ 正しく読めた", readAgain: "↻ もう一度読む", turbo: "TURBO" },
  es: { score: "Puntos", streak: "Racha", correctRead: "✓ Leído correctamente", readAgain: "↻ Leer otra vez", turbo: "TURBO" },
  fr: { score: "Score", streak: "Série", correctRead: "✓ Bien lu", readAgain: "↻ Relire", turbo: "TURBO" },
};

function RoadTripRulesModal({ copy, onStart, onClose, onPlayAudio }: { copy: RoadTripCopy; onStart: () => void; onClose: () => void; onPlayAudio: (value: string) => void }) {
  const [step, setStep] = useState(0);
  const [finished, setFinished] = useState(false);
  const [replayKey, setReplayKey] = useState(0);
  const demoRound = useMemo(() => createRoadTripDemoRound(), [replayKey]);
  const demoCell = demoRound.cells[demoRound.route[Math.min(step, demoRound.route.length - 1)]];
  useEffect(() => {
    setStep(0);
    setFinished(false);
    let elapsed = 400;
    const timers = demoRound.stepDurations.map((duration, index) => {
      elapsed += duration;
      return window.setTimeout(() => setStep(index + 1), elapsed);
    });
    timers.push(window.setTimeout(() => {
      setFinished(true);
      onPlayAudio(demoRound.cells[demoRound.stoppedCell].audioKey);
    }, elapsed + 260));
    return () => timers.forEach(window.clearTimeout);
  }, [demoRound, onPlayAudio]);
  const replay = () => setReplayKey((value) => value + 1);
  return <div className="game-rules-overlay" role="dialog" aria-modal="true" aria-label={`${copy.title} ${copy.rules}`}>
    <section className="game-rules-card game-rules-standard road-trip-rules-card">
      <header className="game-rules-header"><div><h3>{copy.title}</h3><p>{copy.subtitle}</p></div><button className="game-rules-close" onClick={onClose} aria-label={copy.close}>×</button></header>
      <main className="game-rules-main">
        <section className="game-rules-steps">{copy.steps.map((step, index) => <article className="game-rules-step" key={step}><i>{index + 1}</i><span>{step}</span></article>)}</section>
        <section className="game-rules-preview road-trip-rules-preview">
          <div className="game-rules-preview-heading"><h4>{copy.demo}</h4><button onClick={replay}>↻</button></div>
          <div className="road-trip-demo" key={replayKey}>
            <div className="road-trip-demo-grid" style={{ gridTemplateColumns: `repeat(${demoRound.columns}, minmax(0, 1fr))` }}>
              {demoRound.cells.map((cell, index) => <b key={cell.id} className={finished && index === demoRound.stoppedCell ? "selected" : ""}><SafePinyinText text={cell.value} maxFontSize={24} minFontSize={14} /></b>)}
              {demoCell && <span className="road-trip-demo-car" style={{ left: `${((demoCell.column + .5) / demoRound.columns) * 100}%`, top: `${((demoCell.row + .5) / demoRound.rows) * 100}%`, transitionDuration: `${demoRound.stepDurations[Math.min(step, demoRound.stepDurations.length - 1)] ?? 250}ms` }}><CourseImage className="transparent-asset" src={assetManifest.roadTripCar} alt="" /></span>}
            </div>
            <strong>{finished ? copy.correct : copy.steps[Math.min(2, step ? 1 : 0)]}</strong>
          </div>
        </section>
      </main>
      <footer className="game-rules-footer"><button className="game-rules-start" onClick={onStart}>{copy.start}</button><button className="game-rules-cancel" onClick={onClose}>{copy.close}</button></footer>
    </section>
  </div>;
}

function PinyinRoadTrip({ uiLocale, onExit, onPlayAudio }: {
  uiLocale: UiLocale;
  onExit: () => void;
  onPlayAudio: (value: string) => void;
}) {
  const copy = roadTripCopy[uiLocale];
  const readPhaseCopy = roadTripReadPhaseCopy[uiLocale];
  const roundCopy = roadTripRoundCopy[uiLocale];
  const [mode, setMode] = useState<RoadTripMode>("solo");
  const [category, setCategory] = useState<RoadTripCategory>("initials");
  const [difficulty, setDifficulty] = useState<RoadTripDifficulty>("easy");
  const [readRounds, setReadRounds] = useState<RoadTripReadRound[]>(() => createRoadTripReadRounds("initials", "easy"));
  const [readPhase, setReadPhase] = useState<RoadTripReadPhase>("ready");
  const [status, setStatus] = useState<"setup" | "playing" | "result">("setup");
  const [questionIndex, setQuestionIndex] = useState(0);
  const [practicedCount, setPracticedCount] = useState(0);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [maxStreak, setMaxStreak] = useState(0);
  const [roundFeedback, setRoundFeedback] = useState(false);
  const [reviewQuestionIds, setReviewQuestionIds] = useState<string[]>([]);
  const [isReviewing, setIsReviewing] = useState(false);
  const [routeStep, setRouteStep] = useState(0);
  const [rulesOpen, setRulesOpen] = useState(false);
  const readAlongTimer = useRef<number | null>(null);
  const roundTransitionTimer = useRef<number | null>(null);
  const reviewRounds = useMemo(() => readRounds.filter((round) => reviewQuestionIds.includes(round.question.id)), [readRounds, reviewQuestionIds]);
  const activeReadRounds = isReviewing ? reviewRounds : readRounds;
  const currentReadRound = activeReadRounds[questionIndex];
  const currentQuestion = currentReadRound?.question;

  useEffect(() => () => {
    if (readAlongTimer.current !== null) window.clearTimeout(readAlongTimer.current);
    if (roundTransitionTimer.current !== null) window.clearTimeout(roundTransitionTimer.current);
  }, []);

  const startGame = () => {
    const nextQuestions = createRoadTripQuestions(category, difficulty);
    const nextReadRounds = createRoadTripReadRounds(category, difficulty, nextQuestions);
    setReadRounds(nextReadRounds);
    setReadPhase("ready");
    setQuestionIndex(0);
    setPracticedCount(0);
    setScore(0);
    setStreak(0);
    setMaxStreak(0);
    setRoundFeedback(false);
    setReviewQuestionIds([]);
    setIsReviewing(false);
    setRouteStep(0);
    setStatus(nextReadRounds.length ? "playing" : "setup");
  };

  const startReview = () => {
    if (!reviewRounds.length) return;
    setIsReviewing(true);
    setReadPhase("ready");
    setQuestionIndex(0);
    setPracticedCount(0);
    setScore(0);
    setStreak(0);
    setMaxStreak(0);
    setRoundFeedback(false);
    setRouteStep(0);
    setStatus("playing");
  };

  useEffect(() => {
    if (status !== "playing" || !currentReadRound || roundFeedback) return;
    if (readPhase === "landed") return;
    const isAtStop = routeStep >= currentReadRound.route.length - 1;
    const delay = readPhase === "ready"
      ? 180
      : isAtStop
        ? 80
        : currentReadRound.stepDurations[routeStep] ?? 300;
    readAlongTimer.current = window.setTimeout(() => {
      if (readPhase === "ready") {
        setReadPhase("driving");
      } else if (isAtStop) {
        setReadPhase("landed");
      } else {
        const nextStep = routeStep + 1;
        setRouteStep(nextStep);
        if (nextStep >= currentReadRound.route.length - 3) setReadPhase("slowing");
      }
    }, delay);
    return () => {
      if (readAlongTimer.current !== null) window.clearTimeout(readAlongTimer.current);
    };
  }, [currentReadRound, readPhase, routeStep, roundFeedback, status]);

  const confirmCorrectRead = () => {
    if (status !== "playing" || readPhase !== "landed" || !currentReadRound || roundFeedback) return;
    const nextIndex = questionIndex + 1;
    const completedCount = questionIndex + 1;
    const nextScore = score + 1;
    const nextStreak = streak + 1;
    setPracticedCount(completedCount);
    setScore(nextScore);
    setStreak(nextStreak);
    setMaxStreak((value) => Math.max(value, nextStreak));
    setRoundFeedback(true);
    playCoinSound();
    roundTransitionTimer.current = window.setTimeout(() => {
      setRoundFeedback(false);
      if (nextIndex >= activeReadRounds.length) {
        setStatus("result");
        return;
      }
      setQuestionIndex(nextIndex);
      setRouteStep(0);
      setReadPhase("ready");
    }, 380);
  };

  const toggleReview = () => {
    if (!currentReadRound) return;
    const id = currentReadRound.question.id;
    setReviewQuestionIds((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  };

  const currentRoadCell = currentReadRound?.cells[currentReadRound.route[Math.min(routeStep, currentReadRound.route.length - 1)]];

  return <section className="pinyin-road-trip">
    <header className="road-trip-toolbar"><CartoonArrowButton direction="back" label={status === "setup" ? copy.back : copy.setup} onClick={() => status === "setup" ? onExit() : setStatus("setup")} className="road-trip-back" /><div><h3>{copy.title}</h3><small>{copy.subtitle}</small></div><button className="game-rules-trigger" onClick={() => setRulesOpen(true)}>？ {copy.rules}</button></header>
    {rulesOpen && <RoadTripRulesModal copy={copy} onClose={() => setRulesOpen(false)} onStart={() => { setRulesOpen(false); startGame(); }} onPlayAudio={onPlayAudio} />}
    {status === "setup" && <div className="road-trip-setup">
      <section><strong>{copy.mode}</strong><div className="road-trip-segment"><button className={mode === "solo" ? "active" : ""} onClick={() => setMode("solo")}>{copy.solo}</button><button className={mode === "classroom" ? "active" : ""} onClick={() => setMode("classroom")}>{copy.classroom}</button></div></section>
      <section><strong>{copy.content}</strong><div className="road-trip-choice-grid">{(["initials", "finals", "tonedSyllables", "mixed"] as RoadTripCategory[]).map((item) => <button key={item} className={category === item ? "active" : ""} onClick={() => setCategory(item)}>{copy[item === "tonedSyllables" ? "toned" : item]}</button>)}</div></section>
      <section><strong>{copy.difficulty}</strong><div className="road-trip-segment">{(["easy", "normal", "hard"] as RoadTripDifficulty[]).map((item) => <button key={item} className={difficulty === item ? "active" : ""} onClick={() => setDifficulty(item)}>{copy[item]}</button>)}</div></section>
      <button className="road-trip-start" onClick={startGame}>{copy.start}</button>
    </div>}
    {status === "playing" && currentQuestion && <div className="road-trip-play">
      <div className="road-trip-scorebar">
        <div className="road-trip-progress"><span className="road-trip-progress-label"><b>{copy.progress} {questionIndex + 1} / {activeReadRounds.length}</b><em data-stage={currentQuestion.stage}>{copy[currentQuestion.stage]}</em><span>{roundCopy.score} {score} / {activeReadRounds.length}</span><span>{roundCopy.streak} × {streak}{streak >= 3 ? ` · ${roundCopy.turbo}` : ""}</span></span><i><b style={{ width: `${((questionIndex + (readPhase === "landed" ? 1 : 0)) / Math.max(activeReadRounds.length, 1)) * 100}%` }} /></i></div>
      </div>
      {currentReadRound && <div className={`road-trip-stage phase-${readPhase} ${streak >= 3 && readPhase === "ready" ? "turbo" : ""}`}>
        <div className="road-trip-grid" style={{ gridTemplateColumns: `repeat(${currentReadRound.columns}, minmax(0, 1fr))` }}>
          {currentReadRound.cells.map((cell, index) => {
            const isTarget = index === currentReadRound.stoppedCell;
            return <button key={cell.id} type="button" disabled className={`${readPhase === "landed" && isTarget ? "landed" : ""} ${readPhase === "landed" && !isTarget ? "dimmed" : ""}`}><SafePinyinText text={cell.value} maxFontSize={42} minFontSize={16} /></button>;
          })}
          {currentRoadCell && <span className="road-trip-grid-car" style={{ left: `${((currentRoadCell.column + .68) / currentReadRound.columns) * 100}%`, top: `${((currentRoadCell.row + .68) / currentReadRound.rows) * 100}%`, transitionDuration: `${currentReadRound.stepDurations[Math.min(routeStep, currentReadRound.stepDurations.length - 1)] ?? 180}ms` }}><CourseImage className="transparent-asset" src={assetManifest.roadTripCar} alt="" /></span>}
        </div>
      </div>}
      <div className={`road-trip-read-callout ${readPhase}`}>
        {readPhase === "landed" ? <><small>{roundFeedback ? copy.correct : copy.readNow}</small><strong><SafePinyinText text={currentQuestion.correct} maxFontSize={72} minFontSize={34} /></strong><span>{mode === "classroom" ? readPhaseCopy.classroomRead : copy.readHint}</span></> : <><small>{readPhase === "ready" ? readPhaseCopy.ready : readPhase === "slowing" ? readPhaseCopy.slowing : copy.yourTurn}</small><p>{readPhaseCopy.watchCar}</p><span>{mode === "classroom" ? readPhaseCopy.classroomRead : copy.readHint}</span></>}
      </div>
      <footer className="road-trip-controls">
        {readPhase === "landed" && <button onClick={() => onPlayAudio(currentReadRound?.cells[currentReadRound.stoppedCell].audioKey ?? currentQuestion.correct)}>🔊 {copy.replayAudio}</button>}
        {readPhase === "landed" && <button className={`road-trip-review-toggle ${reviewQuestionIds.includes(currentQuestion.id) ? "marked" : ""}`} onClick={toggleReview}>☆ {reviewQuestionIds.includes(currentQuestion.id) ? copy.markedForReview : copy.markForReview}</button>}
        {readPhase === "landed" && <button disabled={roundFeedback} onClick={() => setRoundFeedback(false)}>↻ {roundCopy.readAgain}</button>}
        {readPhase === "landed" && <button className="road-trip-next" disabled={roundFeedback} onClick={confirmCorrectRead}>{roundCopy.correctRead}</button>}
      </footer>
    </div>}
    {status === "result" && <div className="road-trip-result"><CourseImage className="road-trip-result-car transparent-asset" src={assetManifest.roadTripCar} alt="" priority /><h3>{isReviewing ? copy.reviewComplete : copy.finish}</h3><div className="road-trip-result-stats"><span><b>{practicedCount}</b>{copy.stopsPracticed}</span><span><b>{score} / {activeReadRounds.length}</b>{roundCopy.score}</span><span><b>{maxStreak}</b>{roundCopy.streak}</span></div>{reviewRounds.length ? <section className="road-trip-review-list"><h4>{copy.reviewList}</h4><div>{reviewRounds.map((round) => <button key={round.question.id} onClick={() => onPlayAudio(round.cells[round.stoppedCell].audioKey)}><SafePinyinText text={round.question.correct} maxFontSize={30} minFontSize={18} /></button>)}</div></section> : <p className="road-trip-no-review">{copy.noReviewItems}</p>}<div><button className="road-trip-review-start" disabled={!reviewRounds.length} onClick={startReview}>{copy.reviewMarked}</button><button className="road-trip-start" onClick={startGame}>{copy.again}</button><button onClick={() => setStatus("setup")}>{copy.setup}</button></div></div>}
  </section>;
}

type PowerCupMode = "ai" | "classroom";
type PowerCupDifficulty = "easy" | "normal" | "hard";
type PowerCupCategory = "initials" | "finals" | "syllables" | "mixed";
type PowerCupPhase = "setup" | "team" | "handoff" | "athlete" | "reveal" | "challenge" | "retry" | "dice" | "moving" | "awards" | "final";
type PowerCupSkill = "leap" | "sprint" | "retry" | "comeback" | "swap" | "reroll";
type PowerCupAthleteId = "tiger" | "rabbit" | "deer" | "bee" | "nurse" | "driver";
type PowerCupPlayer = {
  id: string;
  name: string;
  isAi: boolean;
  team: PowerCupAthleteId[];
  used: PowerCupAthleteId[];
  active?: PowerCupAthleteId;
  position: number;
  score: number;
  correctCount: number;
  skillUsed: boolean;
};
type PowerCupChallenge = {
  id: string;
  kind: "reading" | "spelling" | "listening";
  value: string;
  options: string[];
  audioValue?: string;
};

const powerCupAthletes: Record<PowerCupAthleteId, { skill: PowerCupSkill; asset: keyof typeof assetManifest }> = {
  tiger: { skill: "leap", asset: "powerCupTiger" },
  rabbit: { skill: "sprint", asset: "powerCupRabbit" },
  deer: { skill: "retry", asset: "powerCupDeer" },
  bee: { skill: "comeback", asset: "powerCupBee" },
  nurse: { skill: "swap", asset: "powerCupNurse" },
  driver: { skill: "reroll", asset: "powerCupDriver" },
};

const powerCupTrackPoints = [
  [10.5, 26], [20.2, 26], [29.2, 26], [38.2, 26], [47.2, 26], [56.2, 26], [65.2, 26], [74.2, 26], [83.2, 26], [92.2, 26],
  [92.2, 37.2], [92.2, 48.5], [92.2, 59.8], [92.2, 70.4], [83.2, 70.4], [74.2, 70.4], [65.2, 70.4], [56.2, 70.4], [47.2, 70.4], [38.2, 70.4], [29.2, 70.4], [20.2, 70.4], [10.5, 70.4], [6.1, 62], [6.1, 51.5], [6.1, 40.8],
] as const;

const powerCupCopy: Record<UiLocale, {
  title: string; subtitle: string; back: string; mode: string; ai: string; classroom: string; players: string; content: string; difficulty: string;
  initials: string; finals: string; syllables: string; mixed: string; easy: string; normal: string; hard: string; start: string; rules: string; close: string;
  buildTeam: string; fastTeam: string; confirmTeam: string; chooseAthlete: string; handoff: string; showAthletes: string; race: string; raceOf: string; score: string; athlete: string;
  reading: string; spelling: string; listening: string; replay: string; selfCorrect: string; teacherCorrect: string; tryAgain: string; roll: string; rolling: string; move: string; skill: string;
  awards: string; first: string; second: string; nextRace: string; champion: string; sharedChampion: string; playAgain: string; setup: string; finished: string; rulesSteps: string[];
  athletes: Record<PowerCupAthleteId, { name: string; skill: string; detail: string }>;
}> = {
  zh: { title: "拼音超能杯", subtitle: "Pinyin Power Cup", back: "返回游戏列表", mode: "模式", ai: "AI 对战", classroom: "课堂轮流", players: "玩家人数", content: "内容", difficulty: "难度", initials: "声母", finals: "韵母", syllables: "带声调音节", mixed: "综合", easy: "Easy", normal: "Normal", hard: "Hard", start: "开始超能杯", rules: "规则", close: "关闭", buildTeam: "选择 3 名运动员", fastTeam: "快速组队", confirmTeam: "确认队伍", chooseAthlete: "秘密选择本场运动员", handoff: "请把设备交给", showAthletes: "查看我的运动员", race: "第", raceOf: "场 / 共 3 场", score: "积分", athlete: "本场运动员", reading: "大声读出这个拼音", spelling: "选择正确的带声调拼音", listening: "听一听，选择正确拼音", replay: "再听一次", selfCorrect: "我读对了", teacherCorrect: "读对了", tryAgain: "再试一次", roll: "掷骰前进", rolling: "掷骰中…", move: "前进", skill: "技能发动", awards: "本场颁奖", first: "第一名", second: "第二名", nextRace: "下一场", champion: "总冠军", sharedChampion: "并列总冠军", playAgain: "再玩一次", setup: "返回设置", finished: "三场比赛完成！", rulesSteps: ["每人选 3 名动物运动员，每场只能派出 1 名。", "完成一道拼音挑战，才可以掷骰前进。", "不同动物拥有一次专属超能力。", "三场前两名得分，累计最高者夺冠。"], athletes: { tiger: { name: "相机虎", skill: "连跳", detail: "掷到偶数后，再前进 1 格。" }, rabbit: { name: "冲刺兔", skill: "冲刺", detail: "答对后额外前进 2 格。" }, deer: { name: "眼镜鹿", skill: "再试一次", detail: "答错后可免费再答一次。" }, bee: { name: "睡睡蜂", skill: "后发制人", detail: "落后时答对，额外前进 2 格。" }, nurse: { name: "护士小将", skill: "换位", detail: "移动后可与前方两格内对手换位。" }, driver: { name: "赛车手", skill: "幸运重掷", detail: "掷到 1 或 2 时可重掷一次。" } } },
  en: { title: "Pinyin Power Cup", subtitle: "Pinyin Power Cup", back: "Back to games", mode: "Mode", ai: "AI battle", classroom: "Classroom turns", players: "Players", content: "Content", difficulty: "Difficulty", initials: "Initials", finals: "Finals", syllables: "Toned syllables", mixed: "Mixed", easy: "Easy", normal: "Normal", hard: "Hard", start: "Start Power Cup", rules: "Rules", close: "Close", buildTeam: "Choose 3 athletes", fastTeam: "Quick team", confirmTeam: "Confirm team", chooseAthlete: "Secretly choose this race's athlete", handoff: "Pass the device to", showAthletes: "Show my athletes", race: "Race", raceOf: "of 3", score: "Score", athlete: "Athlete", reading: "Read this pinyin aloud", spelling: "Choose the correctly toned pinyin", listening: "Listen and choose the pinyin", replay: "Listen again", selfCorrect: "I read it", teacherCorrect: "Correct", tryAgain: "Try again", roll: "Roll to move", rolling: "Rolling…", move: "Move", skill: "Skill activated", awards: "Race awards", first: "First", second: "Second", nextRace: "Next race", champion: "Grand champion", sharedChampion: "Shared champions", playAgain: "Play again", setup: "Back to setup", finished: "All three races are complete!", rulesSteps: ["Choose 3 animal athletes. Each can race once.", "Complete one pinyin challenge to roll and move.", "Every animal has one special skill.", "The first two finishers score in each of three races."], athletes: { tiger: { name: "Camera Tiger", skill: "Leap", detail: "After an even roll, move 1 extra space." }, rabbit: { name: "Sprint Rabbit", skill: "Sprint", detail: "After a correct answer, move 2 extra spaces." }, deer: { name: "Reader Deer", skill: "Retry", detail: "Get one free retry after a wrong answer." }, bee: { name: "Sleepy Bee", skill: "Comeback", detail: "When last and correct, move 2 extra spaces." }, nurse: { name: "Nurse", skill: "Swap", detail: "After moving, swap with an opponent up to 2 ahead." }, driver: { name: "Driver", skill: "Lucky reroll", detail: "Reroll a 1 or 2 once." } } },
  ko: { title: "병음 파워 컵", subtitle: "Pinyin Power Cup", back: "게임 목록으로", mode: "모드", ai: "AI 대결", classroom: "교실 차례", players: "플레이어", content: "내용", difficulty: "난이도", initials: "성모", finals: "운모", syllables: "성조 음절", mixed: "종합", easy: "Easy", normal: "Normal", hard: "Hard", start: "파워 컵 시작", rules: "규칙", close: "닫기", buildTeam: "선수 3명 선택", fastTeam: "빠른 팀", confirmTeam: "팀 확정", chooseAthlete: "이번 경기의 선수를 비밀로 선택", handoff: "기기를 다음 사람에게 전달하세요", showAthletes: "내 선수 보기", race: "경기", raceOf: "/ 3", score: "점수", athlete: "선수", reading: "이 병음을 소리 내어 읽으세요", spelling: "올바른 성조 병음을 고르세요", listening: "듣고 병음을 고르세요", replay: "다시 듣기", selfCorrect: "읽었어요", teacherCorrect: "정답", tryAgain: "다시", roll: "주사위 굴리기", rolling: "굴리는 중…", move: "전진", skill: "스킬 발동", awards: "경기 시상", first: "1위", second: "2위", nextRace: "다음 경기", champion: "종합 우승", sharedChampion: "공동 우승", playAgain: "다시 하기", setup: "설정으로", finished: "세 경기가 끝났어요!", rulesSteps: ["동물 선수 3명을 고르고 각 선수는 한 번만 출전합니다.", "병음 도전을 마치면 주사위를 굴려 전진합니다.", "동물마다 한 번 쓸 수 있는 특별한 능력이 있습니다.", "세 경기의 상위 두 명이 점수를 얻어 우승을 겨룹니다."], athletes: { tiger: { name: "카메라 호랑이", skill: "연속 점프", detail: "짝수 주사위 뒤 한 칸 더 갑니다." }, rabbit: { name: "질주 토끼", skill: "스퍼트", detail: "정답 뒤 두 칸 더 갑니다." }, deer: { name: "안경 사슴", skill: "다시 도전", detail: "오답 뒤 한 번 무료로 다시 답합니다." }, bee: { name: "꾸벅 벌", skill: "역전", detail: "마지막일 때 정답이면 두 칸 더 갑니다." }, nurse: { name: "간호사", skill: "자리 바꾸기", detail: "이동 뒤 앞 두 칸 안의 상대와 자리를 바꿉니다." }, driver: { name: "레이서", skill: "행운 재굴림", detail: "1 또는 2면 한 번 다시 굴립니다." } } },
  ja: { title: "ピンイン・パワーカップ", subtitle: "Pinyin Power Cup", back: "ゲーム一覧へ", mode: "モード", ai: "AI 対戦", classroom: "授業の順番", players: "人数", content: "内容", difficulty: "難易度", initials: "声母", finals: "韻母", syllables: "声調つき音節", mixed: "総合", easy: "Easy", normal: "Normal", hard: "Hard", start: "パワーカップ開始", rules: "ルール", close: "閉じる", buildTeam: "選手を3人選ぶ", fastTeam: "おまかせ", confirmTeam: "チーム決定", chooseAthlete: "このレースの選手を秘密に選ぶ", handoff: "端末を渡してください", showAthletes: "自分の選手を見る", race: "レース", raceOf: "/ 3", score: "得点", athlete: "選手", reading: "このピンインを声に出して読む", spelling: "正しい声調のピンインを選ぶ", listening: "聞いてピンインを選ぶ", replay: "もう一度聞く", selfCorrect: "読めた", teacherCorrect: "正解", tryAgain: "もう一度", roll: "サイコロを振る", rolling: "サイコロ中…", move: "進む", skill: "スキル発動", awards: "レース表彰", first: "1位", second: "2位", nextRace: "次のレース", champion: "総合優勝", sharedChampion: "共同優勝", playAgain: "もう一度遊ぶ", setup: "設定へ", finished: "3レースが終わりました！", rulesSteps: ["動物選手を3人選び、各選手は1回だけ出走します。", "ピンイン問題を終えるとサイコロを振れます。", "動物ごとに1度使える特別なスキルがあります。", "3レースの上位2人が得点し、合計最高が優勝です。"], athletes: { tiger: { name: "カメラトラ", skill: "連続ジャンプ", detail: "偶数ならさらに1マス進みます。" }, rabbit: { name: "ダッシュうさぎ", skill: "ダッシュ", detail: "正解後にさらに2マス進みます。" }, deer: { name: "メガネジカ", skill: "再挑戦", detail: "不正解後に無料で1回再挑戦できます。" }, bee: { name: "ねむりバチ", skill: "逆転", detail: "最後で正解ならさらに2マス進みます。" }, nurse: { name: "ナース", skill: "入れ替え", detail: "移動後、前方2マス以内の相手と入れ替えます。" }, driver: { name: "ドライバー", skill: "幸運の振り直し", detail: "1か2なら1回振り直せます。" } } },
  es: { title: "Copa Superpinyin", subtitle: "Pinyin Power Cup", back: "Volver a juegos", mode: "Modo", ai: "Contra IA", classroom: "Turnos de clase", players: "Jugadores", content: "Contenido", difficulty: "Dificultad", initials: "Iniciales", finals: "Finales", syllables: "Sílabas con tono", mixed: "Mixto", easy: "Easy", normal: "Normal", hard: "Hard", start: "Empezar la copa", rules: "Reglas", close: "Cerrar", buildTeam: "Elige 3 atletas", fastTeam: "Equipo rápido", confirmTeam: "Confirmar equipo", chooseAthlete: "Elige en secreto al atleta de esta carrera", handoff: "Pasa el dispositivo a", showAthletes: "Ver mis atletas", race: "Carrera", raceOf: "de 3", score: "Puntos", athlete: "Atleta", reading: "Lee este pinyin en voz alta", spelling: "Elige el pinyin con el tono correcto", listening: "Escucha y elige el pinyin", replay: "Escuchar de nuevo", selfCorrect: "Ya lo leí", teacherCorrect: "Correcto", tryAgain: "Otra vez", roll: "Tirar para avanzar", rolling: "Tirando…", move: "Avanzar", skill: "Habilidad activada", awards: "Premios de carrera", first: "Primero", second: "Segundo", nextRace: "Siguiente carrera", champion: "Campeón", sharedChampion: "Campeones compartidos", playAgain: "Jugar otra vez", setup: "Configuración", finished: "¡Las tres carreras están completas!", rulesSteps: ["Elige 3 atletas animales. Cada uno corre una vez.", "Completa un reto de pinyin para tirar y avanzar.", "Cada animal tiene una habilidad especial.", "Los dos primeros puntúan en cada una de tres carreras."], athletes: { tiger: { name: "Tigre cámara", skill: "Salto", detail: "Con un número par, avanza 1 espacio más." }, rabbit: { name: "Conejo veloz", skill: "Sprint", detail: "Tras acertar, avanza 2 espacios más." }, deer: { name: "Ciervo lector", skill: "Reintento", detail: "Un reintento gratis tras un error." }, bee: { name: "Abeja dormida", skill: "Remontada", detail: "Si va última y acierta, avanza 2 más." }, nurse: { name: "Enfermera", skill: "Cambio", detail: "Tras mover, cambia con rival hasta 2 delante." }, driver: { name: "Piloto", skill: "Repetir tiro", detail: "Puede repetir una vez un 1 o un 2." } } },
  fr: { title: "Coupe Super Pinyin", subtitle: "Pinyin Power Cup", back: "Retour aux jeux", mode: "Mode", ai: "Contre IA", classroom: "Tours de classe", players: "Joueurs", content: "Contenu", difficulty: "Difficulté", initials: "Initiales", finals: "Finales", syllables: "Syllabes tonées", mixed: "Mixte", easy: "Easy", normal: "Normal", hard: "Hard", start: "Lancer la coupe", rules: "Règles", close: "Fermer", buildTeam: "Choisissez 3 athlètes", fastTeam: "Équipe rapide", confirmTeam: "Confirmer l'équipe", chooseAthlete: "Choisissez secrètement l'athlète de cette course", handoff: "Passez l'appareil à", showAthletes: "Voir mes athlètes", race: "Course", raceOf: "sur 3", score: "Points", athlete: "Athlète", reading: "Lisez ce pinyin à voix haute", spelling: "Choisissez le pinyin correctement toné", listening: "Écoutez et choisissez le pinyin", replay: "Réécouter", selfCorrect: "J'ai lu", teacherCorrect: "Correct", tryAgain: "Réessayer", roll: "Lancer pour avancer", rolling: "Lancer…", move: "Avancer", skill: "Compétence activée", awards: "Résultats de la course", first: "Premier", second: "Deuxième", nextRace: "Course suivante", champion: "Grand champion", sharedChampion: "Champions ex aequo", playAgain: "Rejouer", setup: "Réglages", finished: "Les trois courses sont terminées !", rulesSteps: ["Choisissez 3 athlètes animaux. Chacun court une fois.", "Terminez un défi de pinyin pour lancer le dé et avancer.", "Chaque animal a une compétence spéciale.", "Les deux premiers marquent lors de chacune des trois courses."], athletes: { tiger: { name: "Tigre caméra", skill: "Bond", detail: "Après un lancer pair, avancez d'une case." }, rabbit: { name: "Lapin sprint", skill: "Sprint", detail: "Après une bonne réponse, avancez de 2 cases." }, deer: { name: "Cerf lecteur", skill: "Nouvel essai", detail: "Un essai gratuit après une erreur." }, bee: { name: "Abeille endormie", skill: "Remontée", detail: "Dernière et correcte : avancez de 2 cases." }, nurse: { name: "Infirmière", skill: "Échange", detail: "Après le mouvement, échangez avec un rival jusqu'à 2 cases devant." }, driver: { name: "Pilote", skill: "Relancer", detail: "Relancez une fois un 1 ou un 2." } } },
};

function powerCupPool(category: PowerCupCategory, difficulty: PowerCupDifficulty, toned = false) {
  const roadCategory: RoadTripCategory = toned ? "tonedSyllables" : category === "syllables" ? "tonedSyllables" : category;
  return roadTripQuestionPool(roadCategory, difficulty, "challenge");
}

function createPowerCupChallenge(category: PowerCupCategory, difficulty: PowerCupDifficulty, turn: number): PowerCupChallenge {
  const kind = (["reading", "spelling", "listening"] as const)[turn % 3];
  const primaryPool = powerCupPool(category, difficulty, kind === "spelling");
  const fallbackPool = powerCupPool("mixed", difficulty, kind === "spelling");
  const pool = primaryPool.length ? primaryPool : fallbackPool;
  const value = pool[Math.floor(Math.random() * Math.max(pool.length, 1))] ?? "mā";
  if (kind === "reading") return { id: `reading-${turn}-${value}`, kind, value, options: [] };
  if (kind === "spelling") {
    const { plain, tone } = pinyinAudioKey(value);
    const base = plain || "ma";
    const correctTone = tone ?? 1;
    const otherTones = shuffle(([1, 2, 3, 4] as const).filter((item) => item !== correctTone)).slice(0, 2);
    return { id: `spelling-${turn}-${value}`, kind, value: addToneMark(base, correctTone), options: shuffle([addToneMark(base, correctTone), ...otherTones.map((item) => addToneMark(base, item))]) };
  }
  const options = shuffle([value, ...shuffle(pool.filter((item) => item !== value)).slice(0, 2)]);
  return { id: `listening-${turn}-${value}`, kind, value, options, audioValue: value };
}

function PowerCupBoard({ players, copy, compact = false }: { players: PowerCupPlayer[]; copy: typeof powerCupCopy["en"]; compact?: boolean }) {
  const tokenGroups = new Map<number, PowerCupPlayer[]>();
  players.forEach((player) => {
    if (!player.active) return;
    tokenGroups.set(player.position, [...(tokenGroups.get(player.position) ?? []), player]);
  });
  return <div className={`power-cup-board ${compact ? "compact" : ""}`}>
    <CourseImage className="power-cup-board-art" src={assetManifest.powerCupBoard} alt={copy.title} priority />
    <div className="power-cup-token-layer" aria-hidden="true">
      {[...tokenGroups.entries()].flatMap(([position, group]) => group.map((player, index) => {
        const athlete = player.active ? powerCupAthletes[player.active] : null;
        const point = powerCupTrackPoints[Math.min(position, powerCupTrackPoints.length - 1)];
        if (!athlete || !point) return null;
        const offset = group.length === 1 ? [0, 0] : [[-14, -9], [14, -9], [-14, 11], [14, 11]][index] ?? [0, 0];
        return <span className={`power-cup-token power-cup-player-${players.indexOf(player) + 1}`} key={`${player.id}-${player.active}`} style={{ left: `${point[0]}%`, top: `${point[1]}%`, "--token-x": `${offset[0]}px`, "--token-y": `${offset[1]}px` } as React.CSSProperties} title={`${player.name}: ${copy.athletes[player.active!].name}`}>
          <CourseImage src={assetManifest[athlete.asset]} alt="" />
        </span>;
      }))}
    </div>
  </div>;
}

function PowerCupRulesModal({ copy, onClose, onStart }: { copy: typeof powerCupCopy["en"]; onClose: () => void; onStart: () => void }) {
  const [phase, setPhase] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => setPhase((value) => (value + 1) % 6), 1100);
    return () => window.clearInterval(timer);
  }, []);
  const demoPlayers: PowerCupPlayer[] = [{ id: "demo", name: "P1", isAi: false, team: ["rabbit"], used: [], active: "rabbit", position: Math.min(phase * 4, powerCupTrackPoints.length - 1), score: 0, correctCount: 0, skillUsed: phase > 3 }];
  return <div className="game-rules-overlay" role="dialog" aria-modal="true" aria-label={`${copy.title} ${copy.rules}`}><section className="game-rules-card game-rules-standard power-cup-rules-card"><header className="game-rules-header"><div><h3>{copy.title}</h3><p>{copy.subtitle}</p></div><button className="game-rules-close" onClick={onClose} aria-label={copy.close}>×</button></header><main className="game-rules-main"><section className="game-rules-steps">{copy.rulesSteps.map((step, index) => <article className="game-rules-step" key={step}><i>{index + 1}</i><span>{step}</span></article>)}</section><section className="game-rules-preview power-cup-rules-preview"><PowerCupBoard players={demoPlayers} copy={copy} compact /><strong>{phase < 1 ? copy.chooseAthlete : phase < 2 ? copy.reading : phase < 3 ? copy.roll : phase < 5 ? copy.move : copy.skill}</strong></section></main><footer className="game-rules-footer"><button className="game-rules-start" onClick={onStart}>{copy.start}</button><button className="game-rules-cancel" onClick={onClose}>{copy.close}</button></footer></section></div>;
}

function PinyinPowerCup({ uiLocale, onExit, onPlayAudio, isPresenting }: { uiLocale: UiLocale; onExit: () => void; onPlayAudio: (value: string) => void; isPresenting: boolean }) {
  const copy = powerCupCopy[uiLocale];
  const [mode, setMode] = useState<PowerCupMode>("ai");
  const [playerCount, setPlayerCount] = useState(2);
  const [category, setCategory] = useState<PowerCupCategory>("mixed");
  const [difficulty, setDifficulty] = useState<PowerCupDifficulty>("normal");
  const [phase, setPhase] = useState<PowerCupPhase>("setup");
  const [players, setPlayers] = useState<PowerCupPlayer[]>([]);
  const [pickerIndex, setPickerIndex] = useState(0);
  const [raceIndex, setRaceIndex] = useState(0);
  const [finishers, setFinishers] = useState<string[]>([]);
  const [currentPlayerIndex, setCurrentPlayerIndex] = useState(0);
  const [challenge, setChallenge] = useState<PowerCupChallenge | null>(null);
  const [attempts, setAttempts] = useState(0);
  const [dice, setDice] = useState<number | null>(null);
  const [diceRolling, setDiceRolling] = useState(false);
  const [skillNote, setSkillNote] = useState("");
  const [rulesOpen, setRulesOpen] = useState(false);
  const currentPlayer = players[currentPlayerIndex];
  const playerColors = ["#e84d5b", "#278bd4", "#54a936", "#8451bd"];

  const makePlayers = () => Array.from({ length: playerCount }, (_, index): PowerCupPlayer => ({ id: `p${index + 1}`, name: `P${index + 1}`, isAi: mode === "ai" && index > 0, team: [], used: [], position: 0, score: 0, correctCount: 0, skillUsed: false }));
  const startSetup = () => { setPlayers(makePlayers()); setPickerIndex(0); setRaceIndex(0); setFinishers([]); setCurrentPlayerIndex(0); setChallenge(null); setSkillNote(""); setPhase("team"); };
  const updatePlayer = (id: string, update: (player: PowerCupPlayer) => PowerCupPlayer) => setPlayers((current) => current.map((player) => player.id === id ? update(player) : player));
  const nextTeam = (team: PowerCupAthleteId[]) => {
    const player = players[pickerIndex];
    if (!player || team.length !== 3) return;
    updatePlayer(player.id, (item) => ({ ...item, team }));
    if (pickerIndex + 1 < players.length) setPickerIndex((value) => value + 1);
    else { setPickerIndex(0); setPhase(mode === "classroom" ? "handoff" : "athlete"); }
  };
  const beginRace = (index: number) => {
    setRaceIndex(index); setFinishers([]); setPickerIndex(0); setCurrentPlayerIndex(0); setChallenge(null); setDice(null); setAttempts(0); setSkillNote("");
    setPlayers((current) => current.map((player) => ({ ...player, active: undefined, position: 0, skillUsed: false })));
    setPhase(mode === "classroom" ? "handoff" : "athlete");
  };
  const chooseAthlete = (athlete: PowerCupAthleteId) => {
    const player = players[pickerIndex];
    if (!player || player.used.includes(athlete)) return;
    updatePlayer(player.id, (item) => ({ ...item, active: athlete, used: [...item.used, athlete] }));
    if (pickerIndex + 1 < players.length) setPickerIndex((value) => value + 1);
    else setPhase("reveal");
  };
  const startTurn = (index: number) => {
    const next = players[index];
    if (!next) return;
    setCurrentPlayerIndex(index); setAttempts(0); setDice(null); setSkillNote(""); setChallenge(createPowerCupChallenge(category, difficulty, raceIndex * 30 + index + next.correctCount)); setPhase("challenge");
  };
  const nextTurn = (playerId: string) => {
    const startingAt = players.findIndex((player) => player.id === playerId);
    for (let offset = 1; offset <= players.length; offset += 1) {
      const index = (startingAt + offset) % players.length;
      if (!finishers.includes(players[index].id)) { startTurn(index); return; }
    }
  };
  const resolveAfterMove = (updatedPlayers: PowerCupPlayer[], playerId: string, reachedFinish: boolean) => {
    const nextFinishers = reachedFinish && !finishers.includes(playerId) ? [...finishers, playerId] : finishers;
    if (nextFinishers.length !== finishers.length) setFinishers(nextFinishers);
    if (nextFinishers.length >= Math.min(2, updatedPlayers.length)) {
      const points = raceIndex === 0 ? [3, 1] : raceIndex === 1 ? [4, 2] : [5, 3];
      setPlayers(updatedPlayers.map((player) => {
        const rank = nextFinishers.indexOf(player.id);
        return rank >= 0 ? { ...player, score: player.score + (points[rank] ?? 0) } : player;
      }));
      setPhase("awards");
      return;
    }
    nextTurn(playerId);
  };
  const moveCurrentPlayer = (rolled: number) => {
    const player = players[currentPlayerIndex];
    if (!player || !player.active) return;
    let bonus = 0;
    let usedSkill = player.skillUsed;
    const skill = powerCupAthletes[player.active].skill;
    const isLast = players.every((item) => item.id === player.id || item.position >= player.position);
    if (!usedSkill && skill === "leap" && rolled % 2 === 0) { bonus = 1; usedSkill = true; }
    if (!usedSkill && skill === "sprint" && attempts === 0) { bonus = 2; usedSkill = true; }
    if (!usedSkill && skill === "comeback" && isLast && attempts === 0) { bonus = 2; usedSkill = true; }
    const nextPosition = Math.min(powerCupTrackPoints.length - 1, player.position + rolled + bonus);
    let updatedPlayers = players.map((item) => item.id === player.id ? { ...item, position: nextPosition, skillUsed: usedSkill, correctCount: item.correctCount + (attempts === 0 ? 1 : 0) } : item);
    let appliedSkillNote = bonus ? `${copy.skill}: +${bonus}` : "";
    // The nurse swaps only with the closest valid opponent; character art and
    // player color remain untouched because only normalized board positions move.
    if (!usedSkill && skill === "swap") {
      const target = updatedPlayers
        .filter((item) => item.id !== player.id && item.position > nextPosition && item.position <= nextPosition + 2)
        .sort((a, b) => a.position - b.position)[0];
      if (target) {
        updatedPlayers = updatedPlayers.map((item) => item.id === player.id
          ? { ...item, position: target.position, skillUsed: true }
          : item.id === target.id ? { ...item, position: nextPosition }
            : item);
        appliedSkillNote = `${copy.skill}: ${copy.athletes.nurse.skill}`;
      }
    }
    const finalPosition = updatedPlayers.find((item) => item.id === player.id)?.position ?? nextPosition;
    setPlayers(updatedPlayers); setSkillNote(appliedSkillNote); setPhase("moving");
    window.setTimeout(() => resolveAfterMove(updatedPlayers, player.id, finalPosition >= powerCupTrackPoints.length - 1), 940);
  };
  const rollDice = () => {
    if (!currentPlayer || diceRolling) return;
    let result = Math.floor(Math.random() * 6) + 1;
    const canReroll = currentPlayer.active && powerCupAthletes[currentPlayer.active].skill === "reroll" && !currentPlayer.skillUsed && result <= 2;
    if (canReroll) {
      result = Math.floor(Math.random() * 6) + 1;
      updatePlayer(currentPlayer.id, (player) => ({ ...player, skillUsed: true }));
      setSkillNote(`${copy.skill}: ${copy.athletes.driver.skill}`);
    }
    setDice(result); setDiceRolling(true); setPhase("dice");
    window.setTimeout(() => { setDiceRolling(false); moveCurrentPlayer(result); }, 720);
  };
  const answerChallenge = (correct: boolean) => {
    if (!currentPlayer) return;
    if (correct) { playCoinSound(); setPhase("dice"); return; }
    const canRetry = attempts === 0;
    const usesDeerRetry = currentPlayer.active && powerCupAthletes[currentPlayer.active].skill === "retry" && !currentPlayer.skillUsed;
    if (canRetry) {
      setAttempts(1); setSkillNote(usesDeerRetry ? `${copy.skill}: ${copy.athletes.deer.skill}` : copy.tryAgain);
      if (usesDeerRetry) updatePlayer(currentPlayer.id, (item) => ({ ...item, skillUsed: true }));
      setPhase("retry");
    } else { setSkillNote(copy.tryAgain); setPhase("dice"); window.setTimeout(() => moveCurrentPlayer(1), 550); }
  };

  useEffect(() => {
    if (phase !== "team" || !players[pickerIndex]?.isAi) return;
    const timer = window.setTimeout(() => nextTeam(shuffle(Object.keys(powerCupAthletes) as PowerCupAthleteId[]).slice(0, 3)), 280);
    return () => window.clearTimeout(timer);
  }, [phase, pickerIndex, players]);
  useEffect(() => {
    if (phase !== "athlete" || !players[pickerIndex]?.isAi) return;
    const player = players[pickerIndex];
    const available = player.team.filter((athlete) => !player.used.includes(athlete));
    const timer = window.setTimeout(() => chooseAthlete(available[0]), 480);
    return () => window.clearTimeout(timer);
  }, [phase, pickerIndex, players]);
  useEffect(() => {
    if (phase !== "reveal") return;
    const timer = window.setTimeout(() => startTurn(0), 1100);
    return () => window.clearTimeout(timer);
  }, [phase, players]);
  useEffect(() => {
    if (phase !== "challenge" || !currentPlayer?.isAi) return;
    const timer = window.setTimeout(() => answerChallenge(Math.random() < .82), 600);
    return () => window.clearTimeout(timer);
  }, [phase, currentPlayer]);
  useEffect(() => {
    if (phase !== "retry" || !currentPlayer?.isAi) return;
    const timer = window.setTimeout(() => answerChallenge(Math.random() < .65), 550);
    return () => window.clearTimeout(timer);
  }, [phase, currentPlayer]);
  useEffect(() => {
    if (phase !== "dice" || !currentPlayer?.isAi || diceRolling) return;
    const timer = window.setTimeout(rollDice, 420);
    return () => window.clearTimeout(timer);
  }, [phase, currentPlayer, diceRolling]);

  const activePicker = players[pickerIndex];
  const racePoints = raceIndex === 0 ? [3, 1] : raceIndex === 1 ? [4, 2] : [5, 3];
  const leaders = players.length ? players.filter((player) => player.score === Math.max(...players.map((item) => item.score))) : [];
  return <section className={`pinyin-power-cup ${isPresenting ? "power-cup-present" : ""}`}>
    <header className="power-cup-toolbar"><CartoonArrowButton direction="back" label={phase === "setup" ? copy.back : copy.setup} onClick={() => phase === "setup" ? onExit() : setPhase("setup")} /><div><h3>{copy.title}</h3><small>{copy.subtitle}</small></div><button className="game-rules-trigger" onClick={() => setRulesOpen(true)}>？ {copy.rules}</button></header>
    {rulesOpen && <PowerCupRulesModal copy={copy} onClose={() => setRulesOpen(false)} onStart={() => { setRulesOpen(false); startSetup(); }} />}
    {phase === "setup" && <div className="power-cup-setup"><section><strong>{copy.mode}</strong><div className="power-cup-segment"><button className={mode === "ai" ? "active" : ""} onClick={() => setMode("ai")}>{copy.ai}</button><button className={mode === "classroom" ? "active" : ""} onClick={() => setMode("classroom")}>{copy.classroom}</button></div></section><section><strong>{copy.players}</strong><div className="power-cup-segment">{[2, 3, 4].map((count) => <button key={count} className={playerCount === count ? "active" : ""} onClick={() => setPlayerCount(count)}>{count}</button>)}</div></section><section><strong>{copy.content}</strong><div className="power-cup-choices">{(["initials", "finals", "syllables", "mixed"] as PowerCupCategory[]).map((item) => <button key={item} className={category === item ? "active" : ""} onClick={() => setCategory(item)}>{copy[item]}</button>)}</div></section><section><strong>{copy.difficulty}</strong><div className="power-cup-segment">{(["easy", "normal", "hard"] as PowerCupDifficulty[]).map((item) => <button key={item} className={difficulty === item ? "active" : ""} onClick={() => setDifficulty(item)}>{copy[item]}</button>)}</div></section><button className="power-cup-primary" onClick={startSetup}>{copy.start}</button></div>}
    {phase === "team" && activePicker && <div className="power-cup-team"><div className="power-cup-stage-heading"><span style={{ background: playerColors[pickerIndex] }} /> <strong>{activePicker.name}</strong><small>{copy.buildTeam} · {activePicker.team.length} / 3</small></div><div className="power-cup-athlete-grid">{(Object.keys(powerCupAthletes) as PowerCupAthleteId[]).map((id) => { const chosen = activePicker.team.includes(id); const athlete = powerCupAthletes[id]; return <button className={`power-cup-athlete-card ${chosen ? "selected" : ""}`} key={id} onClick={() => updatePlayer(activePicker.id, (item) => chosen ? { ...item, team: item.team.filter((entry) => entry !== id) } : item.team.length >= 3 ? item : { ...item, team: [...item.team, id] })}><CourseImage src={assetManifest[athlete.asset]} alt="" /><strong>{copy.athletes[id].name}</strong><b>{copy.athletes[id].skill}</b><small>{copy.athletes[id].detail}</small></button>; })}</div><footer><button onClick={() => updatePlayer(activePicker.id, (item) => ({ ...item, team: shuffle(Object.keys(powerCupAthletes) as PowerCupAthleteId[]).slice(0, 3) }))}>{copy.fastTeam}</button><button className="power-cup-primary" disabled={activePicker.team.length !== 3} onClick={() => nextTeam(activePicker.team)}>{copy.confirmTeam}</button></footer></div>}
    {phase === "handoff" && activePicker && <div className="power-cup-handoff"><span style={{ background: playerColors[pickerIndex] }} /><h2>{copy.handoff} {activePicker.name}</h2><p>{copy.chooseAthlete}</p><button className="power-cup-primary" onClick={() => setPhase("athlete")}>{copy.showAthletes}</button></div>}
    {phase === "athlete" && activePicker && <div className="power-cup-athlete-pick"><div className="power-cup-stage-heading"><span style={{ background: playerColors[pickerIndex] }} /><strong>{activePicker.name}</strong><small>{copy.chooseAthlete}</small></div><div className="power-cup-athlete-grid compact">{activePicker.team.map((id) => { const athlete = powerCupAthletes[id]; const unavailable = activePicker.used.includes(id); return <button key={id} disabled={unavailable} className={unavailable ? "used" : ""} onClick={() => chooseAthlete(id)}><CourseImage src={assetManifest[athlete.asset]} alt="" /><strong>{copy.athletes[id].name}</strong><b>{copy.athletes[id].skill}</b></button>; })}</div></div>}
    {(phase === "reveal" || phase === "challenge" || phase === "retry" || phase === "dice" || phase === "moving") && <div className="power-cup-play"><div className="power-cup-scorebar"><strong>{copy.race} {raceIndex + 1} {copy.raceOf}</strong><div>{players.map((player, index) => <span key={player.id} className={currentPlayer?.id === player.id ? "active" : ""} style={{ "--player": playerColors[index] } as React.CSSProperties}>{player.name} <b>{player.score}</b></span>)}</div></div><PowerCupBoard players={players} copy={copy} />{phase === "reveal" && <div className="power-cup-reveal"><strong>3 · 2 · 1</strong><span>{players.map((player) => player.active && copy.athletes[player.active].name).join(" · ")}</span></div>}{phase !== "reveal" && currentPlayer && <section className="power-cup-challenge"><div className="power-cup-turn"><span style={{ background: playerColors[currentPlayerIndex] }} /><strong>{currentPlayer.name}</strong>{currentPlayer.active && <small>{copy.athlete}: {copy.athletes[currentPlayer.active].name}</small>}</div>{challenge && <><p>{challenge.kind === "reading" ? copy.reading : challenge.kind === "spelling" ? copy.spelling : copy.listening}</p>{challenge.kind === "listening" && <button className="power-cup-listen" onClick={() => challenge.audioValue && onPlayAudio(challenge.audioValue)}>🔊 {copy.replay}</button>}{challenge.kind === "reading" ? <SafePinyinText className="power-cup-prompt" text={challenge.value} maxFontSize={80} minFontSize={36} /> : <div className="power-cup-answer-row">{challenge.options.map((option) => <button key={option} onClick={() => answerChallenge(option === challenge.value)}><SafePinyinText text={option} maxFontSize={38} minFontSize={20} /></button>)}</div>}{challenge.kind === "reading" && <div className="power-cup-reading-actions"><button className="power-cup-primary" onClick={() => answerChallenge(true)}>{mode === "classroom" ? copy.teacherCorrect : copy.selfCorrect}</button><button onClick={() => answerChallenge(false)}>{copy.tryAgain}</button></div>}</>}{phase === "dice" && <div className="power-cup-dice-area"><b className={diceRolling ? "rolling" : ""}>{dice ?? "?"}</b>{!currentPlayer.isAi && !diceRolling && <button className="power-cup-primary" onClick={rollDice}>{copy.roll}</button>}{diceRolling && <span>{copy.rolling}</span>}</div>}{phase === "moving" && <div className="power-cup-moving"><strong>{skillNote || `${copy.move} ${dice ?? 0}`}</strong></div>}</section>}</div>}
    {phase === "awards" && <div className="power-cup-awards"><PowerCupBoard players={players} copy={copy} compact /><h2>{copy.awards}</h2><div>{finishers.map((id, index) => { const player = players.find((item) => item.id === id); const athlete = player?.active ? powerCupAthletes[player.active] : null; return player && athlete ? <article key={id}><CourseImage src={assetManifest[athlete.asset]} alt="" /><strong>{index === 0 ? copy.first : copy.second}</strong><span>{player.name} +{racePoints[index]}</span></article> : null; })}</div><button className="power-cup-primary" onClick={() => raceIndex === 2 ? setPhase("final") : beginRace(raceIndex + 1)}>{raceIndex === 2 ? copy.champion : copy.nextRace}</button></div>}
    {phase === "final" && <div className="power-cup-final"><h2>🏆 {leaders.length > 1 ? copy.sharedChampion : copy.champion}</h2><p>{copy.finished}</p><div className="power-cup-leaderboard">{[...players].sort((a, b) => b.score - a.score || b.correctCount - a.correctCount).map((player, index) => <span key={player.id}><b>{index + 1}</b>{player.name}<strong>{player.score}</strong></span>)}</div><footer><button className="power-cup-primary" onClick={startSetup}>{copy.playAgain}</button><button onClick={() => setPhase("setup")}>{copy.setup}</button></footer></div>}
  </section>;
}

const bingoPlayerThemes = ["bingo-player-1", "bingo-player-2", "bingo-player-3", "bingo-player-4"] as const;
const bingoBoardSizes: Record<BingoDifficulty, number> = { easy: 3, normal: 4, hard: 5 };

const bingoCopy: Record<UiLocale, Record<string, string | string[]>> = {
  zh: { title: "拼音 BINGO", subtitle: "听一听，盖一格，连一线，再验一验。", mode: "模式", solo: "单人模式", classroom: "课堂模式", players: "玩家人数", content: "内容", initials: "声母", finals: "韵母", syllables: "音节", tonedSyllables: "带声调音节", mixed: "综合", difficulty: "难度", easy: "Easy", normal: "Normal", hard: "Hard", rules: "规则", shuffle: "重新洗牌", start: "开始", back: "返回游戏列表", promptAudio: "听一听", promptHanzi: "看汉字", promptImage: "看图片", replay: "再听一次", yourTurn: "请选择对应拼音", tryAgain: "再试一次", correct: "正确", verify: "验线", verifySolo: "再听一听，找出这一条中的正确拼音。", verifyClass: "请把这一条全部读出来！", pass: "✓ 通过", retry: "再试一次", bingo: "BINGO!", winner: "获胜", result: "结果", accuracy: "正确率", mistakes: "错误次数", time: "完成用时", again: "再玩一次", setup: "重新设置", player: "玩家", steps: ["① 听一听", "② 找一找", "③ 连一线", "④ 验一验"], stepDetail: ["听忍者给出的拼音。", "在棋盘中找到对应的一格。", "横、竖或斜线连满。", "再读或再认这一条，通过以后才算 BINGO！"], demo: "自动演示", close: "关闭", gold: "金杯", silver: "银杯", bronze: "铜杯" },
  en: { title: "Pinyin Bingo", subtitle: "Listen, stamp a tile, make a line, then verify it.", mode: "Mode", solo: "Solo", classroom: "Classroom", players: "Players", content: "Content", initials: "Initials", finals: "Finals", syllables: "Syllables", tonedSyllables: "Toned syllables", mixed: "Mixed", difficulty: "Difficulty", easy: "Easy", normal: "Normal", hard: "Hard", rules: "Rules", shuffle: "Reshuffle", start: "Start", back: "Back to games", promptAudio: "Listen", promptHanzi: "Look at the character", promptImage: "Look at the picture", replay: "Listen again", yourTurn: "Choose the matching pinyin", tryAgain: "Try again", correct: "Correct", verify: "Verify line", verifySolo: "Listen again and find the matching pinyin on this line.", verifyClass: "Read this whole line aloud!", pass: "✓ Pass", retry: "Try again", bingo: "BINGO!", winner: "wins", result: "Result", accuracy: "Accuracy", mistakes: "Mistakes", time: "Time", again: "Play again", setup: "Set up again", player: "Player", steps: ["① Listen", "② Find", "③ Make a line", "④ Verify"], stepDetail: ["Hear the pinyin from the ninja.", "Find its matching tile on the board.", "Fill a row, column, or diagonal.", "Read or recognize the line once more to make BINGO official."], demo: "Auto demo", close: "Close", gold: "Gold", silver: "Silver", bronze: "Bronze" },
  ko: { title: "병음 빙고", subtitle: "듣고, 칸을 찍고, 줄을 만든 뒤 확인해요.", mode: "모드", solo: "개인 모드", classroom: "수업 모드", players: "플레이어 수", content: "내용", initials: "성모", finals: "운모", syllables: "음절", tonedSyllables: "성조 음절", mixed: "혼합", difficulty: "난이도", easy: "Easy", normal: "Normal", hard: "Hard", rules: "규칙", shuffle: "다시 섞기", start: "시작", back: "게임 목록으로", promptAudio: "듣기", promptHanzi: "한자 보기", promptImage: "그림 보기", replay: "다시 듣기", yourTurn: "맞는 병음을 고르세요", tryAgain: "다시 해 보세요", correct: "정답", verify: "줄 확인", verifySolo: "다시 듣고 이 줄에서 맞는 병음을 찾으세요.", verifyClass: "이 줄을 모두 읽어 보세요!", pass: "✓ 통과", retry: "다시 시도", bingo: "BINGO!", winner: "승리", result: "결과", accuracy: "정확도", mistakes: "오답", time: "시간", again: "다시 하기", setup: "다시 설정", player: "플레이어", steps: ["① 듣기", "② 찾기", "③ 한 줄 만들기", "④ 확인"], stepDetail: ["닌자가 제시한 병음을 들어요.", "보드에서 맞는 칸을 찾아요.", "가로, 세로 또는 대각선을 채워요.", "한 번 더 읽거나 확인해야 BINGO예요."], demo: "자동 데모", close: "닫기", gold: "금", silver: "은", bronze: "동" },
  ja: { title: "ピンイン・ビンゴ", subtitle: "聞いて、マスを押して、一列そろえ、もう一度確かめます。", mode: "モード", solo: "ひとりモード", classroom: "授業モード", players: "人数", content: "内容", initials: "声母", finals: "韻母", syllables: "音節", tonedSyllables: "声調付き音節", mixed: "総合", difficulty: "難易度", easy: "Easy", normal: "Normal", hard: "Hard", rules: "ルール", shuffle: "シャッフル", start: "開始", back: "ゲーム一覧へ", promptAudio: "聞く", promptHanzi: "漢字を見る", promptImage: "絵を見る", replay: "もう一度聞く", yourTurn: "対応するピンインを選びます", tryAgain: "もう一度", correct: "正解", verify: "列を確認", verifySolo: "もう一度聞いて、この列の正しいピンインを見つけます。", verifyClass: "この列をすべて読んでください！", pass: "✓ 合格", retry: "もう一度", bingo: "BINGO!", winner: "の勝ち", result: "結果", accuracy: "正答率", mistakes: "ミス", time: "時間", again: "もう一度遊ぶ", setup: "設定へ", player: "プレイヤー", steps: ["① 聞く", "② 探す", "③ 一列そろえる", "④ 確かめる"], stepDetail: ["忍者が出すピンインを聞きます。", "ボードから対応するマスを探します。", "横・縦・斜めをそろえます。", "もう一度読んで、BINGOを確定します。"], demo: "自動デモ", close: "閉じる", gold: "金", silver: "銀", bronze: "銅" },
  es: { title: "Bingo de Pinyin", subtitle: "Escucha, sella una ficha, completa una línea y verifícala.", mode: "Modo", solo: "Individual", classroom: "Clase", players: "Jugadores", content: "Contenido", initials: "Iniciales", finals: "Finales", syllables: "Sílabas", tonedSyllables: "Sílabas con tono", mixed: "Mixto", difficulty: "Dificultad", easy: "Easy", normal: "Normal", hard: "Hard", rules: "Reglas", shuffle: "Barajar", start: "Empezar", back: "Volver a juegos", promptAudio: "Escucha", promptHanzi: "Mira el carácter", promptImage: "Mira la imagen", replay: "Escuchar otra vez", yourTurn: "Elige el pinyin correspondiente", tryAgain: "Inténtalo de nuevo", correct: "Correcto", verify: "Verificar línea", verifySolo: "Escucha de nuevo y encuentra el pinyin correcto en esta línea.", verifyClass: "¡Lee toda esta línea!", pass: "✓ Aprobar", retry: "Otra vez", bingo: "BINGO!", winner: "gana", result: "Resultado", accuracy: "Precisión", mistakes: "Errores", time: "Tiempo", again: "Jugar de nuevo", setup: "Configurar", player: "Jugador", steps: ["① Escucha", "② Busca", "③ Haz una línea", "④ Verifica"], stepDetail: ["Escucha el pinyin del ninja.", "Encuentra la ficha correspondiente.", "Completa una fila, columna o diagonal.", "Lee o reconoce la línea otra vez para confirmar el BINGO."], demo: "Demo automática", close: "Cerrar", gold: "Oro", silver: "Plata", bronze: "Bronce" },
  fr: { title: "Bingo Pinyin", subtitle: "Écoutez, tamponnez une case, formez une ligne, puis vérifiez-la.", mode: "Mode", solo: "Solo", classroom: "Classe", players: "Joueurs", content: "Contenu", initials: "Initiales", finals: "Finales", syllables: "Syllabes", tonedSyllables: "Syllabes avec ton", mixed: "Mixte", difficulty: "Difficulté", easy: "Easy", normal: "Normal", hard: "Hard", rules: "Règles", shuffle: "Mélanger", start: "Commencer", back: "Retour aux jeux", promptAudio: "Écouter", promptHanzi: "Voir le caractère", promptImage: "Voir l'image", replay: "Réécouter", yourTurn: "Choisissez le pinyin correspondant", tryAgain: "Réessayez", correct: "Correct", verify: "Vérifier la ligne", verifySolo: "Réécoutez et trouvez le bon pinyin sur cette ligne.", verifyClass: "Lisez toute cette ligne !", pass: "✓ Valider", retry: "Réessayer", bingo: "BINGO!", winner: "gagne", result: "Résultat", accuracy: "Précision", mistakes: "Erreurs", time: "Temps", again: "Rejouer", setup: "Réglages", player: "Joueur", steps: ["① Écouter", "② Trouver", "③ Former une ligne", "④ Vérifier"], stepDetail: ["Écoutez le pinyin du ninja.", "Trouvez la case correspondante.", "Complétez une ligne, colonne ou diagonale.", "Relisez ou reconnaissez la ligne pour valider le BINGO."], demo: "Démo automatique", close: "Fermer", gold: "Or", silver: "Argent", bronze: "Bronze" },
};

function getBingoLearnedTonedSyllables(difficulty: BingoDifficulty) {
  const items = new Map<string, RhythmPoolItem>();
  typingPool.forEach((word) => word.syllables.forEach((syllable, index) => {
    const entry = beatSyllableEntry(syllable.base);
    const item: RhythmPoolItem = {
      id: `bingo-learning:${word.id}:${index}`,
      label: syllable.base,
      syllableCount: 1,
      source: "learning-vocabulary",
      initial: entry?.initial,
      final: entry?.row.final,
      sourceWord: word.zh,
      sourcePinyin: typingAnswer(word),
    };
    if (!isSingleRhythmSyllable(item.label) || !isTonedBeatSyllableAllowed(item, difficulty)) return;
    // This pool preserves the authored tone, including genuine neutral tone,
    // rather than adding a synthetic random tone to a legal syllable.
    const label = addToneMark(syllable.base, syllable.tone).normalize("NFC").toLocaleLowerCase("en-US");
    if (!items.has(label)) items.set(label, { ...item, label });
  }));
  return [...items.values()].map((item) => item.label);
}

function bingoPool(category: LegacyBingoCategory, difficulty: BingoDifficulty) {
  const finals = Object.values(finalCategoryData).flat();
  const easyFinals = [...simpleFinals, ...compoundFinals];
  const syllables = FULL_VALID_SINGLE_SYLLABLES.filter((item) => isBeatSyllableAllowed(item.syllable, difficulty)).map((item) => item.syllable);
  const toned = getBingoLearnedTonedSyllables(difficulty);
  const make = (values: string[], itemCategory: Exclude<LegacyBingoCategory, "mixed">) => values.map((value) => ({ value, category: itemCategory }));
  if (category === "initials") return make(initials, "initials");
  if (category === "finals") return make(difficulty === "easy" ? easyFinals : finals, "finals");
  if (category === "syllables") return make(syllables, "syllables");
  if (category === "tonedSyllables") return make(toned, "tonedSyllables");
  const groups = [make(initials, "initials"), make(difficulty === "easy" ? easyFinals : finals, "finals"), make(syllables, "syllables"), make(toned, "tonedSyllables")];
  const total = bingoBoardSizes[difficulty] ** 2;
  const drawn = groups.flatMap((group, index) => shuffleBeatItems(group).slice(0, Math.floor(total / groups.length) + (index < total % groups.length ? 1 : 0)));
  return shuffleBeatItems(drawn);
}

function bingoBoardHasCapacity(category: LegacyBingoCategory, difficulty: BingoDifficulty) {
  const capacity = new Set(bingoPool(category, difficulty).map((item) => item.value)).size;
  return capacity >= bingoBoardSizes[difficulty] ** 2;
}

function createBingoBoard(category: LegacyBingoCategory, difficulty: BingoDifficulty) {
  const count = bingoBoardSizes[difficulty] ** 2;
  const pool = shuffleBeatItems(bingoPool(category, difficulty));
  const unique = [...new Map(pool.map((item) => [item.value, item])).values()];
  if (unique.length < count) throw new Error(`Bingo board requires ${count} unique items; received ${unique.length}.`);
  return unique.slice(0, count).map((item, index) => {
    return { id: `bingo-${item.category}-${item.value}-${index}`, ...item, completed: false } satisfies LegacyBingoCell;
  });
}

function bingoLines(size: number) {
  const lines: BingoLine[] = Array.from({ length: size }, (_, row) => Array.from({ length: size }, (_, column) => row * size + column));
  lines.push(...Array.from({ length: size }, (_, column) => Array.from({ length: size }, (_, row) => row * size + column)));
  lines.push(Array.from({ length: size }, (_, index) => index * size + index));
  lines.push(Array.from({ length: size }, (_, index) => index * size + (size - index - 1)));
  return lines;
}

function BingoMascot({ mood }: { mood: "ready" | "stamp" | "wrong" | "bingo" }) {
  return <div className={`bingo-mascot bingo-mascot-${mood}`} aria-label="Ninja snake">
    <span className="bingo-mascot-head">🥷</span><i>〰</i><b>{mood === "stamp" ? "✓" : mood === "wrong" ? "?" : mood === "bingo" ? "✨" : "✎"}</b>
  </div>;
}

function PinyinBingoRulesModal({ copy, onStart, onClose, onPlayAudio }: { copy: Record<string, string | string[]>; onStart: () => void; onClose: () => void; onPlayAudio: (value: string) => void }) {
  const [phase, setPhase] = useState(0);
  const [replayKey, setReplayKey] = useState(0);
  useEffect(() => {
    onPlayAudio("mǎ");
    const steps = [900, 1700, 2500, 3400, 4300];
    const timers = steps.map((delay, index) => window.setTimeout(() => setPhase(index + 1), delay));
    return () => timers.forEach(window.clearTimeout);
  }, [onPlayAudio, replayKey]);
  const replay = () => { setPhase(0); setReplayKey((value) => value + 1); };
  const steps = copy.steps as string[];
  const detail = copy.stepDetail as string[];
  return <div className="game-rules-overlay" role="dialog" aria-modal="true" aria-label={`${copy.title} ${copy.rules}`}>
    <section className="game-rules-card game-rules-standard bingo-rules-card">
      <header className="game-rules-header"><div><h3>{copy.title}</h3><p>{copy.subtitle}</p></div><button className="game-rules-close" onClick={onClose} aria-label={copy.close as string}>×</button></header>
      <main className="game-rules-main"><section className="game-rules-steps">{steps.map((step, index) => <article className="game-rules-step" key={step}><i>{index + 1}</i><span className="game-rules-step-copy"><strong>{step.replace(/^[①②③④]\s*/, "")}</strong><small>{detail[index]}</small></span></article>)}</section>
        <section className="game-rules-preview bingo-rules-preview"><div className="game-rules-preview-heading"><h4>{copy.demo}</h4><button onClick={replay}>↻</button></div><div className="bingo-rules-demo" data-phase={phase} key={replayKey}><BingoMascot mood={phase >= 4 ? "bingo" : phase >= 2 ? "stamp" : "ready"} /><button>mǎ</button><div>{["mā", "mǎ", "mà"].map((item, index) => <b className={phase >= index + 2 ? "stamped" : ""} key={item}>{item}{phase >= index + 2 && <i>✓</i>}</b>)}</div><strong>{phase >= 5 ? `🏆 ${copy.bingo}` : phase >= 4 ? copy.verify : copy.promptAudio}</strong></div></section>
      </main><footer className="game-rules-footer"><button className="game-rules-start" onClick={onStart}>{copy.start}</button><button className="game-rules-cancel" onClick={onClose}>{copy.close}</button></footer>
    </section>
  </div>;
}

function LegacyPinyinBingo({ uiLocale, onExit, onPlayAudio, onCorrect, onComplete }: { uiLocale: UiLocale; onExit: () => void; onPlayAudio: (value: string) => void; onCorrect: (id: string) => void; onComplete: (result: { correctCount: number; trophy: BingoTrophy }) => void }) {
  const copy = bingoCopy[uiLocale];
  const [mode, setMode] = useState<PinyinUnoMode>("solo");
  const [category, setCategory] = useState<LegacyBingoCategory>("initials");
  const [difficulty, setDifficulty] = useState<BingoDifficulty>("easy");
  const [playerCount, setPlayerCount] = useState(2);
  const [phase, setPhase] = useState<LegacyBingoPhase>("setup");
  const [cells, setCells] = useState<LegacyBingoCell[]>(() => createBingoBoard("initials", "easy"));
  const [targetId, setTargetId] = useState("");
  const [currentPlayer, setCurrentPlayer] = useState(0);
  const [line, setLine] = useState<BingoLine>([]);
  const [verifyIndex, setVerifyIndex] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [startedAt, setStartedAt] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [feedback, setFeedback] = useState<"" | "correct" | "wrong">("");
  const [rulesOpen, setRulesOpen] = useState(false);
  const timerRef = useRef<number | null>(null);
  const size = bingoBoardSizes[difficulty];
  const hasBoardCapacity = bingoBoardHasCapacity(category, difficulty);
  const target = cells.find((cell) => cell.id === targetId);
  const promptType: BingoPromptType = target ? (target.category === "initials" && initialExamples[pinyinAudioKey(target.value).plain]?.image ? "image" : correctCount % 3 === 1 && roadTripHanziPrompts[pinyinAudioKey(target.value).plain] ? "hanzi" : "audio") : "audio";

  useEffect(() => () => { if (timerRef.current !== null) window.clearInterval(timerRef.current); }, []);
  useEffect(() => {
    if (phase !== "prompt" || !target || promptType !== "audio") return;
    const timer = window.setTimeout(() => onPlayAudio(target.value), 140);
    return () => window.clearTimeout(timer);
  }, [onPlayAudio, phase, promptType, target]);
  useEffect(() => {
    if (phase !== "choosing" || !startedAt) return;
    timerRef.current = window.setInterval(() => setElapsed(Math.floor((Date.now() - startedAt) / 1000)), 1000);
    return () => { if (timerRef.current !== null) window.clearInterval(timerRef.current); };
  }, [phase, startedAt]);

  const reshuffle = () => { if (!hasBoardCapacity) return; const next = createBingoBoard(category, difficulty); setCells(next); setTargetId(next[0]?.id ?? ""); setLine([]); setFeedback(""); };
  const start = () => { if (!hasBoardCapacity) return; const next = createBingoBoard(category, difficulty); setCells(next); setTargetId(next[0]?.id ?? ""); setCurrentPlayer(0); setLine([]); setVerifyIndex(0); setMistakes(0); setCorrectCount(0); setElapsed(0); setStartedAt(Date.now()); setPhase("prompt"); window.setTimeout(() => setPhase("choosing"), 560); };
  const nextTarget = (nextCells: LegacyBingoCell[]) => { const next = shuffleBeatItems(nextCells.filter((cell) => !cell.completed))[0]; if (next) setTargetId(next.id); else setPhase("finished"); };
  const finish = (won = true) => { const attempts = Math.max(correctCount + mistakes, 1); const accuracy = correctCount / attempts; const trophy: BingoTrophy = accuracy >= .9 ? "gold" : accuracy >= .75 ? "silver" : accuracy >= .6 ? "bronze" : "none"; setPhase("finished"); if (won) onComplete({ correctCount, trophy }); };
  const chooseCell = (cell: LegacyBingoCell) => {
    if (phase !== "choosing" || !target || cell.completed) return;
    if (cell.id !== target.id) { setMistakes((value) => value + 1); setFeedback("wrong"); window.setTimeout(() => setFeedback(""), 520); return; }
    const ownerId = mode === "classroom" ? currentPlayer + 1 : 1;
    const nextCells = cells.map((item) => item.id === cell.id ? { ...item, completed: true, ownerId } : item);
    const winningLine = bingoLines(size).find((candidate) => candidate.every((index) => nextCells[index]?.completed && (mode === "solo" || nextCells[index]?.ownerId === ownerId)));
    setCells(nextCells); setCorrectCount((value) => value + 1); onCorrect(cell.id); setFeedback("correct");
    window.setTimeout(() => { setFeedback(""); if (winningLine) { setLine(winningLine); setVerifyIndex(0); setPhase("verifyLine"); } else { if (mode === "classroom") setCurrentPlayer((value) => (value + 1) % playerCount); nextTarget(nextCells); } }, 430);
  };
  const verifyCell = (cell: LegacyBingoCell) => {
    const expected = cells[line[verifyIndex]];
    if (!expected || cell.id !== expected.id) { setFeedback("wrong"); setMistakes((value) => value + 1); window.setTimeout(() => setFeedback(""), 500); return; }
    if (verifyIndex + 1 >= line.length) finish(); else { setVerifyIndex((value) => value + 1); onPlayAudio(cells[line[verifyIndex + 1]]?.value ?? expected.value); }
  };
  const verifyTarget = cells[line[verifyIndex]];
  const trophy: BingoTrophy = correctCount / Math.max(correctCount + mistakes, 1) >= .9 ? "gold" : correctCount / Math.max(correctCount + mistakes, 1) >= .75 ? "silver" : correctCount / Math.max(correctCount + mistakes, 1) >= .6 ? "bronze" : "none";

  return <section className="pinyin-bingo-game">
    <header className="bingo-toolbar"><CartoonArrowButton direction="back" label={phase === "setup" ? copy.back as string : copy.setup as string} onClick={() => phase === "setup" ? onExit() : setPhase("setup")} /><div><h3>{copy.title}</h3><small>{copy.subtitle}</small></div><button className="game-rules-trigger" onClick={() => setRulesOpen(true)}>？ {copy.rules}</button></header>
    {rulesOpen && <PinyinBingoRulesModal copy={copy} onClose={() => setRulesOpen(false)} onStart={() => { setRulesOpen(false); start(); }} onPlayAudio={onPlayAudio} />}
    {phase === "setup" && <div className="bingo-setup"><section><strong>{copy.mode}</strong><div className="bingo-segment"><button className={mode === "solo" ? "active" : ""} onClick={() => setMode("solo")}>{copy.solo}</button><button className={mode === "classroom" ? "active" : ""} onClick={() => setMode("classroom")}>{copy.classroom}</button></div></section>{mode === "classroom" && <section><strong>{copy.players}</strong><div className="bingo-segment">{[2, 3, 4].map((count) => <button key={count} className={playerCount === count ? "active" : ""} onClick={() => setPlayerCount(count)}>{count}</button>)}</div></section>}<section><strong>{copy.content}</strong><div className="bingo-choice-grid">{(["initials", "finals", "syllables", "tonedSyllables", "mixed"] as BingoCategory[]).map((item) => <button key={item} className={category === item ? "active" : ""} onClick={() => setCategory(item)}>{copy[item]}</button>)}</div></section><section><strong>{copy.difficulty}</strong><div className="bingo-segment">{(["easy", "normal", "hard"] as BingoDifficulty[]).map((item) => <button key={item} className={difficulty === item ? "active" : ""} disabled={!bingoBoardHasCapacity(category, item)} title={!bingoBoardHasCapacity(category, item) ? "Not enough unique items for this board" : undefined} onClick={() => setDifficulty(item)}>{copy[item]} · {bingoBoardSizes[item]}×{bingoBoardSizes[item]}</button>)}</div></section><div className="bingo-setup-actions"><button disabled={!hasBoardCapacity} onClick={reshuffle}>{copy.shuffle}</button><button className="bingo-start" disabled={!hasBoardCapacity} onClick={start}>{copy.start}</button></div><BingoMascot mood="ready" /></div>}
    {(phase === "prompt" || phase === "choosing") && target && <div className={`bingo-play ${feedback}`}><div className="bingo-status"><span>{copy.player} {mode === "classroom" ? currentPlayer + 1 : ""}</span><span>{correctCount} ✓</span><span>{elapsed}s</span></div>{mode === "classroom" && <div className="bingo-players">{Array.from({ length: playerCount }, (_, index) => <b key={index} className={`${bingoPlayerThemes[index]} ${index === currentPlayer ? "current" : ""}`}>{copy.player} {index + 1}</b>)}</div>}<div className="bingo-prompt"><BingoMascot mood={feedback === "correct" ? "stamp" : feedback === "wrong" ? "wrong" : "ready"} /><div>{promptType === "audio" && <><small>{copy.promptAudio}</small><button onClick={() => onPlayAudio(target.value)}>🔊 {copy.replay}</button></>}{promptType === "hanzi" && <><small>{copy.promptHanzi}</small><strong>{roadTripHanziPrompts[pinyinAudioKey(target.value).plain]}</strong><button onClick={() => onPlayAudio(target.value)}>🔊</button></>}{promptType === "image" && <><small>{copy.promptImage}</small><img src={resolveAssetSource(initialExamples[pinyinAudioKey(target.value).plain]?.image ?? "")} alt="" /><button onClick={() => onPlayAudio(target.value)}>🔊</button></>}<p>{feedback === "wrong" ? copy.tryAgain : copy.yourTurn}</p></div></div><div className="bingo-board" style={{ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))` }}>{cells.map((cell) => <button key={cell.id} className={`bingo-tile ${cell.completed ? `stamped ${bingoPlayerThemes[(cell.ownerId ?? 1) - 1]}` : ""}`} onClick={() => chooseCell(cell)} disabled={cell.completed || phase !== "choosing"}><SafePinyinText text={cell.value} maxFontSize={size === 5 ? 34 : 48} minFontSize={16} />{cell.completed && <i>✓</i>}</button>)}</div></div>}
    {phase === "verifyLine" && <div className="bingo-verify"><BingoMascot mood="bingo" /><h3>{copy.bingo}</h3><p>{mode === "classroom" ? copy.verifyClass : copy.verifySolo}</p><div className="bingo-line">{line.map((index) => <button key={cells[index].id} onClick={() => mode === "solo" && verifyCell(cells[index])}><SafePinyinText text={cells[index].value} maxFontSize={44} minFontSize={18} /></button>)}</div>{mode === "solo" ? <button className="bingo-replay" onClick={() => verifyTarget && onPlayAudio(verifyTarget.value)}>🔊 {copy.replay}</button> : <div className="bingo-verify-actions"><button className="bingo-start" onClick={() => finish()}>{copy.pass}</button><button onClick={() => setPhase("choosing")}>{copy.retry}</button></div>}</div>}
    {phase === "finished" && <div className="bingo-result"><BingoMascot mood="bingo" /><h2>{copy.bingo}</h2><p>{mode === "classroom" ? `${copy.player} ${currentPlayer + 1} ${copy.winner}` : copy.result}</p><div><span><b>{Math.round((correctCount / Math.max(correctCount + mistakes, 1)) * 100)}%</b>{copy.accuracy}</span><span><b>{mistakes}</b>{copy.mistakes}</span><span><b>{elapsed}s</b>{copy.time}</span></div>{trophy !== "none" && <strong className={`bingo-trophy ${trophy}`}>🏆 {copy[trophy]}</strong>}<footer><button className="bingo-start" onClick={start}>{copy.again}</button><button onClick={() => setPhase("setup")}>{copy.setup}</button></footer></div>}
  </section>;
}

const bingoV2Copy: Record<UiLocale, Record<string, string | string[]>> = {
  zh: { title: "拼音 BINGO", subtitle: "自己选格，先读出来，再连成一线。", mode: "模式", solo: "单人", classroom: "课堂", players: "玩家", content: "题库", initials: "声母", finals: "韵母", mixed: "声母 + 韵母", board: "棋盘大小", rows: "行", columns: "列", cells: "格", horizontal: "横向", vertical: "纵向", diagonal: "斜线", rules: "规则", shuffle: "重新洗牌", start: "开始", back: "返回游戏列表", player: "玩家", choose: "请选择一格，并读出来。", read: "请读出来", readDone: "我读完了", teacherConfirm: "老师确认", listen: "听标准音", correct: "✓ 读对了", selfCorrect: "✓ 我读对了", retry: "↻ 再读一次", verify: "验线", verifyLine: "请按顺序把这一条全部读出来。", pass: "✓ 通过", bingo: "BINGO!", winner: "获胜", result: "完成", again: "再玩一次", setup: "重新设置", capacity: "当前题库最多支持", steps: ["① 选一格", "② 读出来", "③ 读对就占格", "④ 连成一线"], stepDetail: ["选择一个还没有被占领的声母或韵母。", "先自己读，不要先听答案。", "老师确认后，这格变成你的颜色。", "横线、竖线连满；正方形还可以斜线。"], demo: "自动演示", close: "关闭" },
  en: { title: "Pinyin Bingo", subtitle: "Choose a tile, read it first, then make a line.", mode: "Mode", solo: "Solo", classroom: "Classroom", players: "Players", content: "Content", initials: "Initials", finals: "Finals", mixed: "Initials + finals", board: "Board size", rows: "Rows", columns: "Columns", cells: "tiles", horizontal: "across", vertical: "down", diagonal: "diagonals", rules: "Rules", shuffle: "Reshuffle", start: "Start", back: "Back to games", player: "Player", choose: "Choose a tile and read it aloud.", read: "Read it aloud", readDone: "I have read it", teacherConfirm: "Teacher confirm", listen: "Listen to the standard sound", correct: "✓ Correct", selfCorrect: "✓ I read it correctly", retry: "↻ Read again", verify: "Verify line", verifyLine: "Read this whole line aloud in order.", pass: "✓ Pass", bingo: "BINGO!", winner: "wins", result: "Complete", again: "Play again", setup: "Set up again", capacity: "This pool supports up to", steps: ["① Choose a tile", "② Read it", "③ Claim the tile", "④ Make a line"], stepDetail: ["Choose an unclaimed initial or final.", "Read it yourself before hearing an answer.", "After confirmation, the tile becomes your color.", "Fill a row or column; squares also allow diagonals."], demo: "Auto demo", close: "Close" },
  ko: { title: "병음 빙고", subtitle: "칸을 고르고 먼저 읽은 뒤 한 줄을 만드세요.", mode: "모드", solo: "개인", classroom: "수업", players: "플레이어", content: "내용", initials: "성모", finals: "운모", mixed: "성모 + 운모", board: "보드 크기", rows: "행", columns: "열", cells: "칸", horizontal: "가로", vertical: "세로", diagonal: "대각선", rules: "규칙", shuffle: "다시 섞기", start: "시작", back: "게임 목록으로", player: "플레이어", choose: "한 칸을 고르고 읽어 보세요.", read: "읽어 보세요", readDone: "다 읽었어요", teacherConfirm: "선생님 확인", listen: "표준 발음 듣기", correct: "✓ 맞았어요", selfCorrect: "✓ 잘 읽었어요", retry: "↻ 다시 읽기", verify: "줄 확인", verifyLine: "이 줄을 순서대로 모두 읽어 보세요.", pass: "✓ 통과", bingo: "BINGO!", winner: "승리", result: "완료", again: "다시 하기", setup: "다시 설정", capacity: "현재 풀은 최대", steps: ["① 칸 고르기", "② 읽기", "③ 맞으면 차지", "④ 한 줄 만들기"], stepDetail: ["아직 차지하지 않은 성모나 운모를 고릅니다.", "정답을 듣기 전에 먼저 읽습니다.", "확인 후 내 색으로 바뀝니다.", "가로와 세로를 채우고 정사각형에서는 대각선도 만듭니다."], demo: "자동 데모", close: "닫기" },
  ja: { title: "ピンイン・ビンゴ", subtitle: "マスを選び、先に読んで、一列そろえます。", mode: "モード", solo: "ひとり", classroom: "授業", players: "人数", content: "内容", initials: "声母", finals: "韻母", mixed: "声母 + 韻母", board: "ボードサイズ", rows: "行", columns: "列", cells: "マス", horizontal: "横", vertical: "縦", diagonal: "斜め", rules: "ルール", shuffle: "シャッフル", start: "開始", back: "ゲーム一覧へ", player: "プレイヤー", choose: "マスを一つ選んで読んでください。", read: "読んでください", readDone: "読みました", teacherConfirm: "先生が確認", listen: "標準音を聞く", correct: "✓ 正しく読めた", selfCorrect: "✓ 正しく読めた", retry: "↻ もう一度読む", verify: "列を確認", verifyLine: "この列を順番に全部読んでください。", pass: "✓ 合格", bingo: "BINGO!", winner: "の勝ち", result: "完了", again: "もう一度遊ぶ", setup: "設定へ", capacity: "このプールは最大", steps: ["① マスを選ぶ", "② 読む", "③ 正しければ取る", "④ 一列そろえる"], stepDetail: ["まだ取られていない声母か韻母を選びます。", "答えを聞く前に自分で読みます。", "確認後、マスが自分の色になります。", "横か縦をそろえ、正方形では斜めも使えます。"], demo: "自動デモ", close: "閉じる" },
  es: { title: "Bingo de Pinyin", subtitle: "Elige una ficha, léela primero y completa una línea.", mode: "Modo", solo: "Individual", classroom: "Clase", players: "Jugadores", content: "Contenido", initials: "Iniciales", finals: "Finales", mixed: "Iniciales + finales", board: "Tamaño del tablero", rows: "Filas", columns: "Columnas", cells: "casillas", horizontal: "horizontal", vertical: "vertical", diagonal: "diagonales", rules: "Reglas", shuffle: "Barajar", start: "Empezar", back: "Volver a juegos", player: "Jugador", choose: "Elige una casilla y léela en voz alta.", read: "Léela en voz alta", readDone: "Ya leí", teacherConfirm: "Confirmación docente", listen: "Escuchar el sonido estándar", correct: "✓ Correcto", selfCorrect: "✓ Lo leí bien", retry: "↻ Leer otra vez", verify: "Verificar línea", verifyLine: "Lee toda esta línea en orden.", pass: "✓ Aprobar", bingo: "BINGO!", winner: "gana", result: "Completado", again: "Jugar otra vez", setup: "Configurar", capacity: "Este grupo admite hasta", steps: ["① Elige una ficha", "② Léela", "③ Ocupa la ficha", "④ Completa una línea"], stepDetail: ["Elige una inicial o final sin ocupar.", "Léela antes de escuchar la respuesta.", "Tras confirmar, la ficha toma tu color.", "Completa una fila o columna; los cuadrados también permiten diagonales."], demo: "Demo automática", close: "Cerrar" },
  fr: { title: "Bingo Pinyin", subtitle: "Choisissez une case, lisez-la, puis formez une ligne.", mode: "Mode", solo: "Solo", classroom: "Classe", players: "Joueurs", content: "Contenu", initials: "Initiales", finals: "Finales", mixed: "Initiales + finales", board: "Taille du plateau", rows: "Lignes", columns: "Colonnes", cells: "cases", horizontal: "horizontale", vertical: "verticale", diagonal: "diagonales", rules: "Règles", shuffle: "Mélanger", start: "Commencer", back: "Retour aux jeux", player: "Joueur", choose: "Choisissez une case et lisez-la à voix haute.", read: "Lisez-la à voix haute", readDone: "J'ai lu", teacherConfirm: "Confirmation professeur", listen: "Écouter le son modèle", correct: "✓ Correct", selfCorrect: "✓ J'ai bien lu", retry: "↻ Relire", verify: "Vérifier la ligne", verifyLine: "Lisez toute cette ligne dans l'ordre.", pass: "✓ Valider", bingo: "BINGO!", winner: "gagne", result: "Terminé", again: "Rejouer", setup: "Réglages", capacity: "Ce groupe accepte jusqu'à", steps: ["① Choisir une case", "② La lire", "③ Prendre la case", "④ Former une ligne"], stepDetail: ["Choisissez une initiale ou finale libre.", "Lisez avant d'écouter la réponse.", "Après confirmation, la case devient votre couleur.", "Complétez une ligne ou colonne; les carrés autorisent aussi les diagonales."], demo: "Démo automatique", close: "Fermer" },
};

const bingoV2AiCopy: Record<UiLocale, Record<string, string>> = {
  zh: { ai: "与AI对战", aiPlayer: "AI", playerTurn: "轮到玩家 1", aiTurn: "AI 正在选择…", reshuffleConfirm: "重新洗牌将开始新的一局，确定继续吗？", cancel: "取消", restart: "重新开始", draw: "平局", aiWins: "AI 获胜", aiRule: "你和 AI 轮流选择拼音，先读出来，读对后占领格子。率先连成指定数量的一条线即可获得 BINGO！", classroomRule: "玩家轮流选择拼音并朗读，确认后占领格子。率先连成指定数量的一条线即可获得 BINGO！" },
  en: { ai: "Play vs AI", aiPlayer: "AI", playerTurn: "Player 1's turn", aiTurn: "AI is choosing…", reshuffleConfirm: "Reshuffling starts a new game. Continue?", cancel: "Cancel", restart: "Restart", draw: "Draw", aiWins: "AI wins", aiRule: "You and the AI take turns choosing pinyin. Read it first, then claim the tile after it is correct. Make the required line first to get BINGO!", classroomRule: "Players take turns choosing and reading pinyin. Claim a tile after confirmation and make the required line first to get BINGO!" },
  ko: { ai: "AI와 대결", aiPlayer: "AI", playerTurn: "플레이어 1 차례", aiTurn: "AI가 고르는 중…", reshuffleConfirm: "다시 섞으면 새 게임이 시작됩니다. 계속할까요?", cancel: "취소", restart: "새로 시작", draw: "무승부", aiWins: "AI 승리", aiRule: "AI와 번갈아 병음을 고릅니다. 먼저 읽고 맞으면 칸을 차지하세요. 먼저 정해진 줄을 만들면 BINGO입니다!", classroomRule: "플레이어가 번갈아 병음을 고르고 읽습니다. 확인 후 칸을 차지하고 먼저 정해진 줄을 만들면 BINGO입니다!" },
  ja: { ai: "AIと対戦", aiPlayer: "AI", playerTurn: "プレイヤー1の番", aiTurn: "AI が選んでいます…", reshuffleConfirm: "シャッフルすると新しいゲームを始めます。続けますか？", cancel: "キャンセル", restart: "新しく始める", draw: "引き分け", aiWins: "AI の勝ち", aiRule: "AIと交代でピンインを選びます。先に読み、正しければマスを取ります。指定の列を先にそろえるとBINGOです！", classroomRule: "プレイヤーが交代でピンインを選んで読みます。確認後にマスを取り、指定の列を先にそろえるとBINGOです！" },
  es: { ai: "Jugar contra IA", aiPlayer: "IA", playerTurn: "Turno del jugador 1", aiTurn: "La IA está eligiendo…", reshuffleConfirm: "Barajar inicia una partida nueva. ¿Continuar?", cancel: "Cancelar", restart: "Reiniciar", draw: "Empate", aiWins: "Gana la IA", aiRule: "Tú y la IA elegís pinyin por turnos. Léelo primero y ocupa la ficha al acertar. ¡La primera línea requerida consigue BINGO!", classroomRule: "Los jugadores eligen y leen pinyin por turnos. Tras confirmar, ocupan una ficha; la primera línea requerida consigue BINGO." },
  fr: { ai: "Jouer contre l'IA", aiPlayer: "IA", playerTurn: "Tour du joueur 1", aiTurn: "L'IA choisit…", reshuffleConfirm: "Mélanger commence une nouvelle partie. Continuer ?", cancel: "Annuler", restart: "Recommencer", draw: "Égalité", aiWins: "L'IA gagne", aiRule: "Vous et l'IA choisissez le pinyin à tour de rôle. Lisez-le d'abord, puis prenez la case si la lecture est correcte. Formez la ligne demandée pour obtenir BINGO !", classroomRule: "Les joueurs choisissent et lisent le pinyin à tour de rôle. Après confirmation, ils prennent une case ; la première ligne demandée obtient BINGO !" },
};

function bingoV2Pool(category: BingoCategory) {
  const make = (values: string[], itemCategory: Exclude<BingoCategory, "mixed">) => values.map((value) => ({ value, category: itemCategory }));
  const finals = [...new Set(Object.values(finalCategoryData).flat())];
  if (category === "initials") return make(initials, "initials");
  if (category === "finals") return make(finals, "finals");
  return { initials: make(initials, "initials"), finals: make(finals, "finals") };
}

function bingoV2HasCapacity(category: BingoCategory, rows: number, columns: number) {
  const count = rows * columns;
  const pool = bingoV2Pool(category);
  if (Array.isArray(pool)) return new Set(pool.map((item) => item.value)).size >= count;
  const initialCount = Math.floor(count / 2) + (count % 2);
  const finalCount = count - initialCount;
  return pool.initials.length >= initialCount && pool.finals.length >= finalCount;
}

function createBingoV2Board(category: BingoCategory, rows: number, columns: number) {
  const count = rows * columns;
  const pool = bingoV2Pool(category);
  const items = Array.isArray(pool)
    ? shuffleBeatItems(pool).slice(0, count)
    : shuffleBeatItems([
      ...shuffleBeatItems(pool.initials).slice(0, Math.floor(count / 2) + (count % 2)),
      ...shuffleBeatItems(pool.finals).slice(0, Math.floor(count / 2)),
    ]);
  return items.map((item, index) => ({ id: `bingo-v2-${item.category}-${item.value}-${index}`, ...item } satisfies BingoCell));
}

function bingoV2Lines(rows: number, columns: number) {
  const lines: BingoLine[] = Array.from({ length: rows }, (_, row) => Array.from({ length: columns }, (_, column) => row * columns + column));
  lines.push(...Array.from({ length: columns }, (_, column) => Array.from({ length: rows }, (_, row) => row * columns + column)));
  if (rows === columns) {
    lines.push(Array.from({ length: rows }, (_, index) => index * columns + index));
    lines.push(Array.from({ length: rows }, (_, index) => index * columns + (columns - index - 1)));
  }
  return lines;
}

function findBingoWinningLine(cells: BingoCell[], rows: number, columns: number, ownerId: number) {
  return bingoV2Lines(rows, columns).find((candidate) => candidate.every((index) => cells[index]?.ownerId === ownerId)) ?? [];
}

function chooseBingoAiCell(cells: BingoCell[], rows: number, columns: number) {
  const available = cells.filter((cell) => !cell.ownerId);
  if (!available.length) return undefined;
  const tryClaim = (cell: BingoCell, ownerId: number) => {
    const next = cells.map((item) => item.id === cell.id ? { ...item, ownerId } : item);
    return Boolean(findBingoWinningLine(next, rows, columns, ownerId).length);
  };
  const pickRandom = (items: BingoCell[]) => items[Math.floor(Math.random() * items.length)];
  const winning = available.filter((cell) => tryClaim(cell, 2));
  if (winning.length) return pickRandom(winning);
  const blocks = available.filter((cell) => tryClaim(cell, 1));
  if (blocks.length) return pickRandom(blocks);
  const lines = bingoV2Lines(rows, columns);
  const scored = available.map((cell) => ({
    cell,
    score: lines.reduce((best, line) => {
      if (!line.includes(cells.indexOf(cell))) return best;
      const owners = line.map((index) => cells[index]?.ownerId);
      if (owners.includes(1)) return best;
      return Math.max(best, owners.filter((owner) => owner === 2).length + Math.random() * 0.25);
    }, 0),
  }));
  const bestScore = Math.max(...scored.map((item) => item.score));
  return pickRandom(scored.filter((item) => item.score >= bestScore - 0.1).map((item) => item.cell));
}

function BingoNinja({ mood }: { mood: "ready" | "select" | "stamp" | "wrong" | "bingo" }) {
  return <CourseImage className={`bingo-ninja transparent-asset bingo-ninja-${mood}`} src={assetManifest.bingoNinja} alt="" priority />;
}

function PinyinBingoV2RulesModal({ copy, mode, ruleCopy, onStart, onClose }: { copy: Record<string, string | string[]>; mode: PinyinBingoMode; ruleCopy: string; onStart: () => void; onClose: () => void }) {
  const [phase, setPhase] = useState(0);
  const [replayKey, setReplayKey] = useState(0);
  useEffect(() => {
    const timers = [800, 1600, 2400, 3200, 4100].map((delay, index) => window.setTimeout(() => setPhase(index + 1), delay));
    return () => timers.forEach(window.clearTimeout);
  }, [replayKey]);
  const steps = copy.steps as string[];
  const detail = copy.stepDetail as string[];
  return <div className="game-rules-overlay" role="dialog" aria-modal="true" aria-label={`${copy.title} ${copy.rules}`}><section className="game-rules-card game-rules-standard bingo-rules-card"><header className="game-rules-header"><div><h3>{copy.title}</h3><p>{ruleCopy}</p></div><button className="game-rules-close" onClick={onClose} aria-label={copy.close as string}>×</button></header><main className="game-rules-main"><section className="game-rules-steps">{steps.map((step, index) => <article className="game-rules-step" key={step}><i>{index + 1}</i><span className="game-rules-step-copy"><strong>{step.replace(/^[①②③④]\s*/, "")}</strong><small>{detail[index]}</small></span></article>)}</section><section className="game-rules-preview bingo-rules-preview"><div className="game-rules-preview-heading"><h4>{copy.demo}</h4><button onClick={() => { setPhase(0); setReplayKey((value) => value + 1); }}>↻</button></div><div className="bingo-v2-rules-demo" data-phase={phase} key={replayKey}><BingoNinja mood={phase >= 5 ? "bingo" : phase >= 3 ? "stamp" : "ready"} /><strong>zh</strong><small>{phase < 2 ? copy.choose : phase < 3 ? copy.read : phase < 4 ? copy.correct : phase < 5 ? copy.verify : copy.bingo}</small><div>{["zh", "an", "b"].map((item, index) => <b key={item} className={phase >= index + 3 ? `stamped bingo-player-${mode === "ai" && index === 1 ? 2 : 1}` : ""}>{item}{phase >= index + 3 && <i>✓</i>}</b>)}</div></div></section></main><footer className="game-rules-footer"><button className="game-rules-start" onClick={onStart}>{copy.start}</button><button className="game-rules-cancel" onClick={onClose}>{copy.close}</button></footer></section></div>;
}

function playBingoShuffleSound() {
  if (typeof window === "undefined" || window.sessionStorage.getItem("pinyin-muted") === "true" || window.sessionStorage.getItem("pinyin-poison-muted") === "true") return;
  const AudioContextClass = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioContextClass) return;
  const context = new AudioContextClass();
  const gain = context.createGain();
  gain.gain.setValueAtTime(0.0001, context.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.045, context.currentTime + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.19);
  gain.connect(context.destination);
  [330, 390, 450].forEach((frequency, index) => {
    const oscillator = context.createOscillator();
    oscillator.type = "triangle";
    oscillator.frequency.setValueAtTime(frequency, context.currentTime + index * 0.055);
    oscillator.connect(gain);
    oscillator.start(context.currentTime + index * 0.055);
    oscillator.stop(context.currentTime + 0.15 + index * 0.055);
  });
}

function BingoWinningLine({ line, rows, columns }: { line: BingoLine; rows: number; columns: number }) {
  if (line.length < 2) return null;
  const first = line[0];
  const last = line[line.length - 1];
  const x = (index: number) => ((index % columns) + 0.5) / columns * 100;
  const y = (index: number) => (Math.floor(index / columns) + 0.5) / rows * 100;
  return <svg className="bingo-winning-line" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><line x1={x(first)} y1={y(first)} x2={x(last)} y2={y(last)} /></svg>;
}

function PinyinBingo({ uiLocale, onExit, onPlayAudio }: { uiLocale: UiLocale; onExit: () => void; onPlayAudio: (value: string) => void }) {
  const copy = bingoV2Copy[uiLocale];
  const aiCopy = bingoV2AiCopy[uiLocale];
  const [mode, setMode] = useState<PinyinBingoMode>("ai");
  const [category, setCategory] = useState<BingoCategory>("initials");
  const [rows, setRows] = useState(3);
  const [columns, setColumns] = useState(3);
  const [playerCount, setPlayerCount] = useState(2);
  const [phase, setPhase] = useState<BingoPhase>("setup");
  const [cells, setCells] = useState<BingoCell[]>(() => createBingoV2Board("initials", 3, 3));
  const [selectedCellId, setSelectedCellId] = useState<string | null>(null);
  const [currentPlayer, setCurrentPlayer] = useState(0);
  const [line, setLine] = useState<BingoLine>([]);
  const [winnerId, setWinnerId] = useState<number | null>(null);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [shuffleConfirmOpen, setShuffleConfirmOpen] = useState(false);
  const [isShuffling, setIsShuffling] = useState(false);
  const [aiPreviewCellId, setAiPreviewCellId] = useState<string | null>(null);
  const [gameId, setGameId] = useState(0);
  const timerRefs = useRef<number[]>([]);
  const roundIdRef = useRef(0);
  const selectedCell = cells.find((cell) => cell.id === selectedCellId);
  const hasCapacity = bingoV2HasCapacity(category, rows, columns);
  const playerId = mode === "classroom" ? currentPlayer + 1 : 1;
  const lineRule = String(copy.horizontal) + " " + columns + " " + String(copy.cells) + " / " + String(copy.vertical) + " " + rows + " " + String(copy.cells) + (rows === columns ? " / " + String(copy.diagonal) : "");
  const playerTheme = (id: number) => bingoPlayerThemes[id - 1] ?? bingoPlayerThemes[0];

  const clearRoundTimers = () => {
    timerRefs.current.forEach((timer) => window.clearTimeout(timer));
    timerRefs.current = [];
  };
  const scheduleForRound = (callback: () => void, delay: number, roundId = roundIdRef.current) => {
    const timer = window.setTimeout(() => {
      timerRefs.current = timerRefs.current.filter((item) => item !== timer);
      if (roundId === roundIdRef.current) callback();
    }, delay);
    timerRefs.current.push(timer);
  };
  useEffect(() => () => clearRoundTimers(), []);

  const resetRound = (animated: boolean) => {
    roundIdRef.current += 1;
    clearRoundTimers();
    setGameId((value) => value + 1);
    setSelectedCellId(null);
    setAiPreviewCellId(null);
    setLine([]);
    setWinnerId(null);
    setCurrentPlayer(0);
    if (!animated) {
      setIsShuffling(false);
      setCells(createBingoV2Board(category, rows, columns));
      return;
    }
    setCells((previous) => previous.map((cell) => ({ ...cell, ownerId: undefined })));
    setIsShuffling(true);
    playBingoShuffleSound();
    scheduleForRound(() => {
      setCells(createBingoV2Board(category, rows, columns));
      setIsShuffling(false);
    }, 650);
  };
  const start = () => {
    if (!hasCapacity) return;
    resetRound(false);
    setPhase("select");
  };
  const finish = (winner: number | null) => {
    clearRoundTimers();
    setAiPreviewCellId(null);
    setWinnerId(winner);
    setPhase("finished");

  };
  const resolveClaim = (cell: BingoCell, ownerId: number, roundId = roundIdRef.current) => {
    if (roundId !== roundIdRef.current || cell.ownerId) return;
    const nextCells = cells.map((item) => item.id === cell.id ? { ...item, ownerId } : item);
    const winningLine = findBingoWinningLine(nextCells, rows, columns, ownerId);
    setCells(nextCells);
    setSelectedCellId(null);
    setAiPreviewCellId(null);
    if (ownerId === 1) {

    }
    if (winningLine.length) {
      setLine(winningLine);
      setWinnerId(ownerId);
      if (ownerId === 2) {
        setPhase("aiWin");
        scheduleForRound(() => finish(2), 620, roundId);
      } else {
        setPhase("verifyLine");
      }
      return;
    }
    if (nextCells.every((item) => item.ownerId)) {
      finish(null);
      return;
    }
    if (mode === "ai" && ownerId === 1) {
      setPhase("ai");
      return;
    }
    if (mode === "classroom") setCurrentPlayer((value) => (value + 1) % playerCount);
    setPhase("select");
  };
  const selectCell = (cell: BingoCell) => {
    if (phase !== "select" || cell.ownerId || isShuffling || (mode === "ai" && currentPlayer !== 0)) return;
    setSelectedCellId(cell.id);
    setPhase("read");
  };
  const retry = () => {
    setSelectedCellId(null);
    setPhase("select");
  };
  const claimSelected = () => {
    if (selectedCell) resolveClaim(selectedCell, playerId);
  };
  const requestReshuffle = () => {
    if (isShuffling) return;
    if (cells.some((cell) => cell.ownerId)) {
      setShuffleConfirmOpen(true);
    } else {
      resetRound(true);
      setPhase("select");
    }
  };
  const returnToSetup = () => {
    roundIdRef.current += 1;
    clearRoundTimers();
    setAiPreviewCellId(null);
    setSelectedCellId(null);
    setPhase("setup");
  };

  useEffect(() => {
    if (phase !== "ai" || mode !== "ai") return;
    const roundId = roundIdRef.current;
    const aiCell = chooseBingoAiCell(cells, rows, columns);
    if (!aiCell) {
      finish(null);
      return;
    }
    scheduleForRound(() => {
      setAiPreviewCellId(aiCell.id);
      onPlayAudio(aiCell.value);
    }, 540, roundId);
    scheduleForRound(() => resolveClaim(aiCell, 2, roundId), 850, roundId);
  }, [phase, mode, cells, rows, columns]);

  const activePlayers = mode === "ai" ? 2 : playerCount;
  const statusText = phase === "ai" ? aiCopy.aiTurn : phase === "aiWin" ? aiCopy.aiWins : phase === "select" ? String(copy.choose) : String(copy.read);
  const winnerLabel = winnerId === null ? aiCopy.draw : winnerId === 2 && mode === "ai" ? aiCopy.aiWins : String(copy.player) + " " + winnerId + " " + String(copy.winner);

  return <section className="pinyin-bingo-game bingo-v2" data-game-id={gameId}>
    <header className="bingo-toolbar">
      <CartoonArrowButton direction="back" label={phase === "setup" ? copy.back as string : copy.setup as string} onClick={() => phase === "setup" ? onExit() : returnToSetup()} />
      <div><h3>{copy.title}</h3><small>{copy.subtitle}</small></div>
      <div className="bingo-toolbar-actions"><button className="bingo-toolbar-shuffle" onClick={requestReshuffle} disabled={isShuffling}>↻ {copy.shuffle}</button><button className="game-rules-trigger" onClick={() => setRulesOpen(true)}>？ {copy.rules}</button></div>
    </header>
    {rulesOpen && <PinyinBingoV2RulesModal copy={copy} mode={mode} ruleCopy={aiCopy[mode === "ai" ? "aiRule" : "classroomRule"]} onClose={() => setRulesOpen(false)} onStart={() => { setRulesOpen(false); start(); }} />}
    {shuffleConfirmOpen && <div className="bingo-shuffle-overlay" role="dialog" aria-modal="true" aria-label={aiCopy.reshuffleConfirm}><section><p>{aiCopy.reshuffleConfirm}</p><footer><button onClick={() => setShuffleConfirmOpen(false)}>{aiCopy.cancel}</button><button className="bingo-start" onClick={() => { setShuffleConfirmOpen(false); resetRound(true); setPhase("select"); }}>{aiCopy.restart}</button></footer></section></div>}
    {phase === "setup" && <div className="bingo-setup bingo-v2-setup">
      <section><strong>{copy.mode}</strong><div className="bingo-segment"><button className={mode === "ai" ? "active" : ""} onClick={() => setMode("ai")}>{aiCopy.ai}</button><button className={mode === "classroom" ? "active" : ""} onClick={() => setMode("classroom")}>{copy.classroom}</button></div></section>
      {mode === "classroom" && <section><strong>{copy.players}</strong><div className="bingo-segment">{[2, 3, 4].map((count) => <button key={count} className={playerCount === count ? "active" : ""} onClick={() => setPlayerCount(count)}>{count}</button>)}</div></section>}
      <section><strong>{copy.content}</strong><div className="bingo-choice-grid bingo-v2-categories">{(["initials", "finals", "mixed"] as BingoCategory[]).map((item) => <button key={item} className={category === item ? "active" : ""} onClick={() => setCategory(item)}>{copy[item]}</button>)}</div></section>
      <section><strong>{copy.board}</strong><div className="bingo-board-settings"><span>{copy.rows}</span><div className="bingo-segment">{[3, 4, 5].map((value) => <button key={value} className={rows === value ? "active" : ""} disabled={!bingoV2HasCapacity(category, value, columns)} onClick={() => setRows(value)}>{value}</button>)}</div><span>{copy.columns}</span><div className="bingo-segment">{[3, 4, 5].map((value) => <button key={value} className={columns === value ? "active" : ""} disabled={!bingoV2HasCapacity(category, rows, value)} onClick={() => setColumns(value)}>{value}</button>)}</div></div><small className="bingo-board-summary">{rows} × {columns} · {rows * columns} {copy.cells}<br />BINGO: {lineRule}</small>{!hasCapacity && <small className="bingo-capacity">{copy.capacity} {Array.isArray(bingoV2Pool(category)) ? bingoV2Pool(category).length : initials.length + [...new Set(Object.values(finalCategoryData).flat())].length} {copy.cells}</small>}</section>
      <div className="bingo-setup-actions"><button className="bingo-start" disabled={!hasCapacity} onClick={start}>{copy.start}</button></div><BingoNinja mood="ready" />
    </div>}
    {(phase === "select" || phase === "read" || phase === "confirm" || phase === "ai" || phase === "aiWin") && <div className="bingo-v2-play">
      <div className="bingo-v2-status"><div className="bingo-players">{Array.from({ length: activePlayers }, (_, index) => <b key={index} className={playerTheme(index + 1) + ((mode === "ai" ? (phase === "ai" ? index === 1 : index === 0) : index === currentPlayer) ? " current" : "")}>{mode === "ai" && index === 1 ? aiCopy.aiPlayer : String(copy.player) + " " + (index + 1)}</b>)}</div><strong>{mode === "ai" && phase === "ai" ? aiCopy.aiPlayer : mode === "ai" ? aiCopy.playerTurn : String(copy.player) + " " + (currentPlayer + 1)}</strong><span>{statusText}</span></div>
      <div className="bingo-v2-stage"><div className={"bingo-board" + (isShuffling ? " is-shuffling" : "")} style={{ gridTemplateColumns: "repeat(" + columns + ", minmax(0, 1fr))" }}><BingoWinningLine line={line} rows={rows} columns={columns} />{cells.map((cell) => <button key={cell.id} className={["bingo-tile", cell.ownerId ? "stamped " + playerTheme(cell.ownerId) : "", cell.id === selectedCellId ? "selected" : "", cell.id === aiPreviewCellId ? "ai-preview" : ""].filter(Boolean).join(" ")} onClick={() => selectCell(cell)} disabled={Boolean(cell.ownerId) || phase !== "select" || isShuffling}><SafePinyinText text={cell.value} maxFontSize={rows * columns >= 20 ? 34 : 48} minFontSize={16} />{cell.ownerId && <i>✓</i>}</button>)}</div><BingoNinja mood={phase === "confirm" || phase === "ai" || phase === "aiWin" ? "stamp" : "ready"} /></div>
      {selectedCell && <div className="bingo-v2-action"><strong><SafePinyinText text={selectedCell.value} maxFontSize={58} minFontSize={28} /></strong><span>{phase === "read" ? copy.read : mode === "classroom" ? copy.teacherConfirm : copy.correct}</span>{phase === "read" && <button className="bingo-start" onClick={() => setPhase("confirm")}>{mode === "classroom" ? copy.teacherConfirm : copy.readDone}</button>}{phase === "confirm" && <div><button className="bingo-start" onClick={claimSelected}>{copy.correct}</button><button onClick={retry}>{copy.retry}</button></div>}</div>}
    </div>}
    {phase === "verifyLine" && <div className="bingo-verify"><BingoNinja mood="bingo" /><h3>{copy.verify}</h3><p>{copy.verifyLine}</p><div className="bingo-board bingo-board--winning" style={{ gridTemplateColumns: "repeat(" + columns + ", minmax(0, 1fr))" }}><BingoWinningLine line={line} rows={rows} columns={columns} />{cells.map((cell) => <div key={cell.id} className={["bingo-tile", cell.ownerId ? "stamped " + playerTheme(cell.ownerId) : ""].filter(Boolean).join(" ")}><SafePinyinText text={cell.value} maxFontSize={rows * columns >= 20 ? 34 : 48} minFontSize={16} />{cell.ownerId && <i>✓</i>}</div>)}</div><div className="bingo-verify-actions"><button className="bingo-start" onClick={() => finish(winnerId)}>{copy.pass}</button><button onClick={() => { setLine([]); setWinnerId(null); setPhase("select"); }}>{copy.retry}</button></div></div>}
    {phase === "finished" && <div className="bingo-result"><BingoNinja mood="bingo" /><h2>{winnerId === null ? aiCopy.draw : copy.bingo}</h2><p>{winnerLabel}</p><footer><button className="bingo-start" onClick={start}>{copy.again}</button><button onClick={returnToSetup}>{copy.setup}</button></footer></div>}
  </section>;
}

const unoColors: Record<UnoTone, UnoColor> = { 1: "blue", 2: "green", 3: "yellow", 4: "red" };

const unoCopy: Record<UiLocale, Record<string, string | string[]>> = {
  zh: { title: "拼音UNO", subtitle: "按声调颜色或基础音节接牌，读出来再出牌。", mode: "模式", solo: "单人", classroom: "课堂", players: "人数", aiPlayers: "AI 对手", difficulty: "难度", beginner: "初级", intermediate: "中级", advanced: "高级", start: "开始游戏", back: "返回游戏列表", rules: "规则", shuffle: "洗牌", dealing: "发牌中", skipAnimation: "跳过动画", turn: "轮到玩家", choose: "请选择一张合法手牌。", readFirst: "先读出来", play: "出牌", draw: "摸一张", listen: "读完后听标准音", playNow: "立即出牌", endTurn: "结束回合", currentTone: "当前声调", direction: "方向", deck: "摸牌堆", discard: "弃牌堆", cards: "张", skip: "跳过", reverse: "反转", drawTwo: "+2", wild: "变色", wildFour: "变色 +4", chooseTone: "选择下一声调", uno: "UNO!", unoHint: "还剩一张牌，快喊 UNO！", missedUno: "忘记喊 UNO！摸两张。", finalReading: "最后挑战", finalHint: "把这三张拼音再读一次。", pass: "✓ 通过", complete: "完成", winner: "获胜！", again: "再玩一次", setup: "重新设置", stepTitles: ["① 每人七张", "② 看声调和音节", "③ 没牌就摸", "④ 功能牌", "⑤ UNO!", "⑥ 先出完获胜"], stepDetails: ["洗牌后，每位玩家拿七张手牌。", "同声调颜色或同基础音节可以接牌。", "没有合法牌时摸一张；能出可立即出。", "跳过、反转、+2、变色和+4会改变回合。", "剩一张牌时，在两秒内点 UNO。", "手牌出完后，再读三张拼音完成挑战。"], demo: "自动演示", close: "关闭" },
  en: { title: "Pinyin UNO", subtitle: "Match a tone color or base syllable, then read before you play.", mode: "Mode", solo: "Solo", classroom: "Classroom", players: "Players", aiPlayers: "AI opponents", difficulty: "Difficulty", beginner: "Beginner", intermediate: "Intermediate", advanced: "Advanced", start: "Start game", back: "Back to games", rules: "Rules", shuffle: "Shuffling", dealing: "Dealing", skipAnimation: "Skip animation", turn: "Player", choose: "Choose a legal card.", readFirst: "Read it aloud first", play: "Play card", draw: "Draw one", listen: "Listen after reading", playNow: "Play now", endTurn: "End turn", currentTone: "Current tone", direction: "Direction", deck: "Draw pile", discard: "Discard pile", cards: "cards", skip: "Skip", reverse: "Reverse", drawTwo: "+2", wild: "Wild", wildFour: "Wild +4", chooseTone: "Choose the next tone", uno: "UNO!", unoHint: "One card left. Call UNO!", missedUno: "UNO missed. Draw two.", finalReading: "Final reading", finalHint: "Read these three pinyin cards once more.", pass: "✓ Pass", complete: "Complete", winner: "wins!", again: "Play again", setup: "Set up again", stepTitles: ["① Seven cards each", "② Match tone or syllable", "③ Draw if needed", "④ Action cards", "⑤ UNO!", "⑥ Finish to win"], stepDetails: ["After shuffling, every player receives seven cards.", "Match the tone color or the base syllable.", "If no card works, draw one and play it if possible.", "Skip, Reverse, +2, Wild and +4 change the turn.", "When one card remains, press UNO within two seconds.", "After your hand is empty, read three pinyin cards to finish."], demo: "Auto demo", close: "Close" },
  ko: { title: "병음 UNO", subtitle: "성조 색 또는 기본 음절을 맞춰 먼저 읽고 카드를 내세요.", mode: "모드", solo: "개인", classroom: "수업", players: "플레이어", aiPlayers: "AI 상대", difficulty: "난이도", beginner: "초급", intermediate: "중급", advanced: "고급", start: "게임 시작", back: "게임 목록으로", rules: "규칙", shuffle: "섞는 중", dealing: "카드 나누는 중", skipAnimation: "애니메이션 건너뛰기", turn: "플레이어", choose: "낼 수 있는 카드를 고르세요.", readFirst: "먼저 읽어 보세요", play: "카드 내기", draw: "한 장 뽑기", listen: "읽은 뒤 표준 발음 듣기", playNow: "지금 내기", endTurn: "턴 끝내기", currentTone: "현재 성조", direction: "방향", deck: "뽑기 더미", discard: "버린 더미", cards: "장", skip: "건너뛰기", reverse: "반전", drawTwo: "+2", wild: "색 바꾸기", wildFour: "색 바꾸기 +4", chooseTone: "다음 성조를 고르세요", uno: "UNO!", unoHint: "카드가 한 장 남았어요. UNO를 누르세요!", missedUno: "UNO를 놓쳤어요. 두 장을 뽑습니다.", finalReading: "마지막 읽기", finalHint: "이 세 병음을 다시 읽어 보세요.", pass: "✓ 통과", complete: "완료", winner: "승리!", again: "다시 하기", setup: "다시 설정", stepTitles: ["① 일곱 장씩", "② 성조 또는 음절", "③ 없으면 뽑기", "④ 기능 카드", "⑤ UNO!", "⑥ 먼저 비우면 승리"], stepDetails: ["섞은 뒤 각 플레이어가 일곱 장을 받습니다.", "성조 색이나 기본 음절을 맞춥니다.", "낼 카드가 없으면 한 장을 뽑고 가능하면 바로 냅니다.", "건너뛰기, 반전, +2, 색 바꾸기, +4가 턴을 바꿉니다.", "한 장이 남으면 2초 안에 UNO를 누릅니다.", "손패를 비운 뒤 세 병음을 읽으면 끝납니다."], demo: "자동 데모", close: "닫기" },
  ja: { title: "ピンイン UNO", subtitle: "声調の色または基本音節を合わせ、読んでから出します。", mode: "モード", solo: "ひとり", classroom: "授業", players: "人数", aiPlayers: "AI 対戦相手", difficulty: "難易度", beginner: "初級", intermediate: "中級", advanced: "上級", start: "ゲーム開始", back: "ゲーム一覧へ", rules: "ルール", shuffle: "シャッフル中", dealing: "配る中", skipAnimation: "アニメーションをスキップ", turn: "プレイヤー", choose: "出せるカードを選んでください。", readFirst: "先に読んでください", play: "出す", draw: "1枚引く", listen: "読んだ後で標準音を聞く", playNow: "すぐ出す", endTurn: "ターン終了", currentTone: "現在の声調", direction: "方向", deck: "山札", discard: "捨て札", cards: "枚", skip: "スキップ", reverse: "リバース", drawTwo: "+2", wild: "ワイルド", wildFour: "ワイルド +4", chooseTone: "次の声調を選ぶ", uno: "UNO!", unoHint: "残り1枚。UNOを押してください！", missedUno: "UNOを忘れました。2枚引きます。", finalReading: "最後の読み", finalHint: "この3枚のピンインをもう一度読んでください。", pass: "✓ 合格", complete: "完了", winner: "の勝ち！", again: "もう一度遊ぶ", setup: "設定へ", stepTitles: ["① 7枚ずつ", "② 声調か音節", "③ なければ引く", "④ アクションカード", "⑤ UNO!", "⑥ 先に出し切る"], stepDetails: ["シャッフル後、各プレイヤーに7枚配ります。", "声調の色か基本音節を合わせます。", "出せなければ1枚引き、出せるならすぐ出します。", "スキップ、リバース、+2、ワイルド、+4がターンを変えます。", "1枚なら2秒以内にUNOを押します。", "手札を出し切ったら3つのピンインを読んで終わりです。"], demo: "自動デモ", close: "閉じる" },
  es: { title: "Pinyin UNO", subtitle: "Combina el color del tono o la sílaba base y lee antes de jugar.", mode: "Modo", solo: "Individual", classroom: "Clase", players: "Jugadores", aiPlayers: "Rivales IA", difficulty: "Dificultad", beginner: "Inicial", intermediate: "Intermedio", advanced: "Avanzado", start: "Empezar", back: "Volver a juegos", rules: "Reglas", shuffle: "Barajando", dealing: "Repartiendo", skipAnimation: "Saltar animación", turn: "Jugador", choose: "Elige una carta válida.", readFirst: "Léela primero", play: "Jugar carta", draw: "Robar una", listen: "Escucha después de leer", playNow: "Jugar ahora", endTurn: "Terminar turno", currentTone: "Tono actual", direction: "Dirección", deck: "Mazo", discard: "Descarte", cards: "cartas", skip: "Saltar", reverse: "Invertir", drawTwo: "+2", wild: "Comodín", wildFour: "Comodín +4", chooseTone: "Elige el siguiente tono", uno: "UNO!", unoHint: "Queda una carta. ¡Pulsa UNO!", missedUno: "Olvidaste UNO. Roba dos.", finalReading: "Lectura final", finalHint: "Lee estas tres cartas de pinyin otra vez.", pass: "✓ Aprobar", complete: "Completar", winner: "gana!", again: "Jugar otra vez", setup: "Configurar", stepTitles: ["① Siete cartas", "② Tono o sílaba", "③ Roba si hace falta", "④ Cartas de acción", "⑤ UNO!", "⑥ Vacía tu mano"], stepDetails: ["Tras barajar, cada jugador recibe siete cartas.", "Combina color de tono o sílaba base.", "Si no puedes jugar, roba una y juégala si es posible.", "Saltar, invertir, +2, comodín y +4 cambian el turno.", "Con una carta, pulsa UNO en dos segundos.", "Al vaciar tu mano, lee tres tarjetas para terminar."], demo: "Demo automática", close: "Cerrar" },
  fr: { title: "Pinyin UNO", subtitle: "Associez la couleur du ton ou la syllabe de base, puis lisez avant de jouer.", mode: "Mode", solo: "Solo", classroom: "Classe", players: "Joueurs", aiPlayers: "Adversaires IA", difficulty: "Difficulté", beginner: "Débutant", intermediate: "Intermédiaire", advanced: "Avancé", start: "Commencer", back: "Retour aux jeux", rules: "Règles", shuffle: "Mélange", dealing: "Distribution", skipAnimation: "Passer l'animation", turn: "Joueur", choose: "Choisissez une carte jouable.", readFirst: "Lisez-la d'abord", play: "Jouer", draw: "Piocher une", listen: "Écouter après la lecture", playNow: "Jouer maintenant", endTurn: "Fin du tour", currentTone: "Ton actuel", direction: "Sens", deck: "Pioche", discard: "Défausse", cards: "cartes", skip: "Passer", reverse: "Inverser", drawTwo: "+2", wild: "Joker", wildFour: "Joker +4", chooseTone: "Choisissez le ton suivant", uno: "UNO!", unoHint: "Il reste une carte. Appuyez sur UNO !", missedUno: "UNO oublié. Piochez deux cartes.", finalReading: "Lecture finale", finalHint: "Relisez ces trois cartes de pinyin.", pass: "✓ Valider", complete: "Terminer", winner: "gagne !", again: "Rejouer", setup: "Réglages", stepTitles: ["① Sept cartes", "② Ton ou syllabe", "③ Piochez si besoin", "④ Cartes action", "⑤ UNO!", "⑥ Videz votre main"], stepDetails: ["Après le mélange, chaque joueur reçoit sept cartes.", "Associez la couleur du ton ou la syllabe de base.", "Sans carte jouable, piochez-en une et jouez-la si possible.", "Passer, inverser, +2, joker et +4 changent le tour.", "Avec une carte, appuyez sur UNO sous deux secondes.", "Une fois la main vide, lisez trois cartes pour finir."], demo: "Démo automatique", close: "Fermer" },
};

const unoSimpleRuleSteps: Record<UiLocale, readonly string[]> = {
  zh: [
    "每位玩家先拿 7 张牌。",
    "按颜色或拼音出牌。",
    "出牌前先把拼音读出来。",
    "如果不能出牌，就摸 1 张。",
    "先出完手牌的人获胜。",
  ],
  en: [
    "Each player gets 7 cards.",
    "Match the color or the pinyin.",
    "Read the card before you play it.",
    "If you cannot play, draw 1 card.",
    "The first player with no cards wins.",
  ],
  ko: [
    "각 플레이어는 카드 7장을 받습니다.",
    "색이나 병음을 맞춰 카드를 냅니다.",
    "카드를 내기 전에 병음을 읽습니다.",
    "낼 수 없으면 카드 1장을 뽑습니다.",
    "손패를 먼저 모두 낸 플레이어가 이깁니다.",
  ],
  ja: [
    "各プレイヤーはカードを7枚受け取ります。",
    "色かピンインを合わせて出します。",
    "出す前にカードのピンインを読みます。",
    "出せないときは1枚引きます。",
    "最初に手札を出し切った人の勝ちです。",
  ],
  es: [
    "Cada jugador recibe 7 cartas.",
    "Combina el color o el pinyin.",
    "Lee la carta antes de jugarla.",
    "Si no puedes jugar, roba 1 carta.",
    "Gana quien se queda sin cartas primero.",
  ],
  fr: [
    "Chaque joueur reçoit 7 cartes.",
    "Associez la couleur ou le pinyin.",
    "Lisez la carte avant de la jouer.",
    "Si vous ne pouvez pas jouer, piochez 1 carte.",
    "Le premier joueur sans carte gagne.",
  ],
};

function unoRuleStepsFor(copy: Record<string, string | string[]>) {
  const locale = (Object.keys(unoCopy) as UiLocale[]).find((candidate) => unoCopy[candidate] === copy) ?? "en";
  return unoSimpleRuleSteps[locale];
}

function unoColorForTone(tone: UnoTone): UnoColor { return unoColors[tone]; }
const LEGAL_PINYIN_SYLLABLES = new Set(FULL_VALID_SINGLE_SYLLABLES.map((entry) => entry.syllable.normalize("NFC")));

function unoActiveTone(top: PinyinUnoCard | undefined, selectedColor?: UnoColor): UnoTone {
  if (top?.tone) return top.tone;
  return ([1, 2, 3, 4] as UnoTone[]).find((tone) => unoColorForTone(tone) === selectedColor) ?? 1;
}

function pinyinUnoCard(baseSyllable: string, tone: UnoTone): PinyinUnoCard {
  const normalized = baseSyllable.normalize("NFC");
  if (!LEGAL_PINYIN_SYLLABLES.has(normalized)) {
    throw new Error(`Illegal Pinyin UNO syllable: ${baseSyllable}`);
  }
  return {
    id: `uno-${normalized}-${tone}-${crypto.randomUUID()}`,
    type: "pinyin",
    tone,
    color: unoColorForTone(tone),
    baseSyllable: normalized,
    pinyin: applyToneMark(normalized, tone).normalize("NFC"),
  };
}

function unoCardColor(card: PinyinUnoCard): UnoColor | "wild" {
  return card.type === "pinyin" && card.tone ? unoColorForTone(card.tone) : card.color ?? "wild";
}

function unoCardLabel(card: PinyinUnoCard, copy: Record<string, string | string[]>) {
  if (card.type === "pinyin") return card.pinyin ?? "";
  return copy[card.type === "draw2" ? "drawTwo" : card.type === "wild4" ? "wildFour" : card.type] as string;
}
function unoDeckForDifficulty(difficulty: PinyinUnoDifficulty) {
  const allowed = FULL_VALID_SINGLE_SYLLABLES.filter((entry) => {
    if (difficulty === "advanced") return true;
    if (difficulty === "intermediate") return entry.final !== "üan" && entry.final !== "iong";
    return entry.final.length <= 2 && !["zh", "ch", "sh"].includes(entry.initial);
  });
  const bases = shuffleBeatItems([...new Set(allowed.map((entry) => entry.syllable))]).slice(0, difficulty === "beginner" ? 10 : difficulty === "intermediate" ? 12 : 15);
  const pinyinCards = bases.flatMap((base) => ([1, 2, 3, 4] as UnoTone[]).map((tone) => pinyinUnoCard(base, tone)));
  const actionCards = ([1, 2, 3, 4] as UnoTone[]).flatMap((tone) => (["skip", "reverse", "draw2"] as const).map((type) => ({ id: `uno-${type}-${tone}-${crypto.randomUUID()}`, type, tone, color: unoColorForTone(tone) })));
  const wildCards = Array.from({ length: 4 }, (_, index) => ({ id: `uno-wild-${index}-${crypto.randomUUID()}`, type: "wild" as const })).concat(Array.from({ length: 4 }, (_, index) => ({ id: `uno-wild4-${index}-${crypto.randomUUID()}`, type: "wild4" as const })));
  return shuffleBeatItems([...pinyinCards, ...actionCards, ...wildCards]);
}
function unoTake(deck: PinyinUnoCard[], discard: PinyinUnoCard[], count: number) {
  let nextDeck = [...deck];
  let nextDiscard = [...discard];
  if (nextDeck.length < count && nextDiscard.length > 1) {
    const top = nextDiscard.pop()!;
    nextDeck = shuffleBeatItems([...nextDeck, ...nextDiscard]);
    nextDiscard = [top];
  }
  return { deck: nextDeck.slice(count), discard: nextDiscard, cards: nextDeck.slice(0, count) };
}
function unoNext(player: number, direction: 1 | -1, total: number, steps = 1) { return (player + direction * steps + total * 4) % total; }

function PinyinUnoCardView({ card, copy, selected, legal, hidden, onClick }: { card: PinyinUnoCard; copy: Record<string, string | string[]>; selected?: boolean; legal?: boolean; hidden?: boolean; onClick?: () => void }) {
  if (hidden) return <PinyinUnoCardBack />;
  const color = unoCardColor(card);
  const label = unoCardLabel(card, copy);
  const faceKind = card.type === "pinyin" ? "pinyin" : "action";
  const actionMaxSize = card.type === "wild" ? 24 : card.type === "wild4" ? 20 : 30;
  return <button className={`uno-card uno-card-${color} ${selected ? "selected" : ""} ${legal === false ? "illegal" : ""}`} disabled={!onClick || legal === false} onClick={onClick} aria-label={label}>
    <span className="uno-card-corner uno-card-tone-badge">{card.tone ?? "★"}</span>
    <span className={`uno-card-face uno-card-face--${faceKind} uno-card-face--${card.type}`}>
      {card.type === "pinyin"
        ? <SafePinyinText text={card.pinyin ?? ""} maxFontSize={42} minFontSize={14} />
        : <AutoFitText className="uno-card-face-text" contentKey={`${card.type}:${label}`} maxSize={actionMaxSize} minSize={13} fitHeight>{label}</AutoFitText>}
    </span>
    <span className="uno-card-corner uno-card-tone-badge bottom">{card.tone ?? "★"}</span>
  </button>;
}

function PinyinUnoCardBack({ compact = false }: { compact?: boolean }) {
  return <div className={`uno-card uno-card-back-only ${compact ? "compact" : ""}`} aria-hidden="true" />;
}

function PinyinUnoOnlinePlayerSummary({ player, current, hostLabel }: { player: UnoRoomSnapshot["players"][number]; current?: boolean; hostLabel: string }) {
  // Online snapshots deliberately expose only hand_count for every player. Card faces
  // are rendered exclusively from snapshot.self.hand in the private hand area below.
  return <div className={current ? "current" : ""}>
    <b>{player.display_name}{player.is_host ? ` · ${hostLabel}` : ""}</b>
    <span className="uno-private-hand-count"><PinyinUnoCardBack compact /><em>× {player.hand_count}</em></span>
  </div>;
}

const unoPrivacyCopy: Record<UiLocale, { handoff: string; viewHand: string; privateNotice: string; publicNotice: string }> = {
  zh: { handoff: "把设备交给", viewHand: "查看我的手牌", privateNotice: "请仅当前玩家查看屏幕", publicNotice: "课堂放映中：手牌保持私密" },
  en: { handoff: "Pass the device to", viewHand: "View my hand", privateNotice: "Only the current player should view the screen", publicNotice: "Presentation mode keeps every hand private" },
  ko: { handoff: "기기를 전달하세요", viewHand: "내 카드 보기", privateNotice: "현재 플레이어만 화면을 보세요", publicNotice: "수업 화면에서는 모든 손패가 비공개입니다" },
  ja: { handoff: "端末を渡してください", viewHand: "自分の手札を見る", privateNotice: "今のプレイヤーだけが画面を見てください", publicNotice: "授業表示では全員の手札を非公開にします" },
  es: { handoff: "Pasa el dispositivo a", viewHand: "Ver mi mano", privateNotice: "Solo el jugador actual debe ver la pantalla", publicNotice: "El modo de presentación mantiene todas las manos privadas" },
  fr: { handoff: "Passez l'appareil à", viewHand: "Voir ma main", privateNotice: "Seul le joueur actuel doit regarder l'écran", publicNotice: "Le mode présentation garde toutes les mains privées" },
};

const unoOnlineCopy: Record<UiLocale, Record<string, string>> = {
  zh: { online: "在线房间", create: "创建房间", join: "加入房间", nickname: "昵称", roomCode: "邀请码", createHint: "创建一个两小时有效的私人房间。", joinHint: "输入朋友的邀请码加入牌局。", waiting: "等待玩家加入", shareCode: "把邀请码发给同学", host: "房主", startWhenReady: "至少两位玩家后可开始", startOnline: "开始在线牌局", leave: "离开房间", reconnect: "正在恢复房间", onlineTurn: "轮到你", waitingTurn: "等待其他玩家", roomFinished: "本局结束", error: "在线房间暂时不可用", codeRequired: "请输入邀请码", nameRequired: "请输入昵称", roomPlayers: "房间玩家", publicScreen: "课堂放映中，所有手牌保持私密", refresh: "刷新状态" },
  en: { online: "Online room", create: "Create room", join: "Join room", nickname: "Nickname", roomCode: "Invite code", createHint: "Create a private room that expires in two hours.", joinHint: "Enter a friend's invite code to join.", waiting: "Waiting for players", shareCode: "Share this invite code", host: "Host", startWhenReady: "At least two players are needed to start", startOnline: "Start online game", leave: "Leave room", reconnect: "Restoring room", onlineTurn: "Your turn", waitingTurn: "Waiting for another player", roomFinished: "Game finished", error: "Online rooms are temporarily unavailable", codeRequired: "Enter an invite code", nameRequired: "Enter a nickname", roomPlayers: "Room players", publicScreen: "Presentation mode keeps every hand private", refresh: "Refresh status" },
  ko: { online: "온라인 방", create: "방 만들기", join: "방 참가", nickname: "닉네임", roomCode: "초대 코드", createHint: "두 시간 동안 유효한 비공개 방을 만듭니다.", joinHint: "친구의 초대 코드를 입력해 참가하세요.", waiting: "플레이어를 기다리는 중", shareCode: "이 초대 코드를 친구에게 보내세요", host: "방장", startWhenReady: "최소 두 명이 있어야 시작할 수 있어요", startOnline: "온라인 게임 시작", leave: "방 나가기", reconnect: "방을 복원하는 중", onlineTurn: "내 차례", waitingTurn: "다른 플레이어를 기다리는 중", roomFinished: "게임 종료", error: "온라인 방을 지금 사용할 수 없어요", codeRequired: "초대 코드를 입력하세요", nameRequired: "닉네임을 입력하세요", roomPlayers: "방 플레이어", publicScreen: "수업 화면에서는 모든 손패를 비공개로 유지합니다", refresh: "상태 새로고침" },
  ja: { online: "オンラインルーム", create: "ルームを作成", join: "ルームに参加", nickname: "ニックネーム", roomCode: "招待コード", createHint: "2時間有効の非公開ルームを作成します。", joinHint: "友だちの招待コードを入力して参加します。", waiting: "参加者を待っています", shareCode: "この招待コードを共有", host: "ホスト", startWhenReady: "開始には2人以上必要です", startOnline: "オンラインゲームを開始", leave: "ルームを退出", reconnect: "ルームを復元中", onlineTurn: "あなたの番です", waitingTurn: "ほかのプレイヤーを待っています", roomFinished: "ゲーム終了", error: "オンラインルームは一時的に利用できません", codeRequired: "招待コードを入力してください", nameRequired: "ニックネームを入力してください", roomPlayers: "ルームのプレイヤー", publicScreen: "授業表示ではすべての手札を非公開にします", refresh: "状態を更新" },
  es: { online: "Sala en línea", create: "Crear sala", join: "Unirse a una sala", nickname: "Apodo", roomCode: "Código de invitación", createHint: "Crea una sala privada que caduca en dos horas.", joinHint: "Introduce el código de invitación de un amigo.", waiting: "Esperando jugadores", shareCode: "Comparte este código de invitación", host: "Anfitrión", startWhenReady: "Se necesitan al menos dos jugadores", startOnline: "Iniciar partida en línea", leave: "Salir de la sala", reconnect: "Restaurando sala", onlineTurn: "Tu turno", waitingTurn: "Esperando a otro jugador", roomFinished: "Partida terminada", error: "Las salas en línea no están disponibles ahora", codeRequired: "Introduce un código de invitación", nameRequired: "Introduce un apodo", roomPlayers: "Jugadores de la sala", publicScreen: "El modo de presentación mantiene todas las manos privadas", refresh: "Actualizar estado" },
  fr: { online: "Salon en ligne", create: "Créer un salon", join: "Rejoindre un salon", nickname: "Pseudo", roomCode: "Code d'invitation", createHint: "Créez un salon privé qui expire dans deux heures.", joinHint: "Saisissez le code d'invitation d'un ami.", waiting: "En attente de joueurs", shareCode: "Partagez ce code d'invitation", host: "Hôte", startWhenReady: "Au moins deux joueurs sont nécessaires", startOnline: "Démarrer la partie en ligne", leave: "Quitter le salon", reconnect: "Restauration du salon", onlineTurn: "Votre tour", waitingTurn: "En attente d'un autre joueur", roomFinished: "Partie terminée", error: "Les salons en ligne sont temporairement indisponibles", codeRequired: "Saisissez un code d'invitation", nameRequired: "Saisissez un pseudo", roomPlayers: "Joueurs du salon", publicScreen: "Le mode présentation garde toutes les mains privées", refresh: "Actualiser l'état" },
};

const unoRoomService = new UnoRoomService(`${SUPABASE_URL}/functions/v1/uno-room`, SUPABASE_PUBLISHABLE_KEY);

function PinyinUnoOnlineRoom({ copy, online, difficulty, playerCount, publicPresentationMode, onBack, onPlayerCountChange, onPlayAudio }: { copy: Record<string, string | string[]>; online: Record<string, string>; difficulty: PinyinUnoDifficulty; playerCount: number; publicPresentationMode: boolean; onBack: () => void; onPlayerCountChange: (count: number) => void; onPlayAudio: (value: string) => void }) {
  const [displayName, setDisplayName] = useState("");
  const [roomCode, setRoomCode] = useState("");
  const [snapshot, setSnapshot] = useState<UnoRoomSnapshot | null>(null);
  const [sessionToken, setSessionToken] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [wildCardId, setWildCardId] = useState<string | null>(null);
  const storageKey = "cwe-pinyin-uno-room-session";
  const top = snapshot?.room.public_state.top_card as PinyinUnoCard | undefined;
  const currentPlayerId = snapshot?.room.public_state.current_player_id;
  const currentColor = snapshot?.room.public_state.current_color ?? top?.color ?? "blue";
  const activeTone = unoActiveTone(top, currentColor);
  const isMyTurn = Boolean(snapshot && snapshot.room.status === "playing" && snapshot.self.player_id === currentPlayerId);
  const myHand = (snapshot?.self.hand ?? []) as PinyinUnoCard[];
  const selected = myHand.find((card) => card.id === selectedId) ?? null;
  const isHost = snapshot?.players.some((player) => player.id === snapshot.self.player_id && player.is_host) ?? false;
  const winner = snapshot?.players.find((player) => player.id === snapshot.room.public_state.winner_id) ?? null;

  const persist = (next: UnoRoomSnapshot) => {
    setSnapshot(next);
    if (next.session_token) {
      setSessionToken(next.session_token);
      window.sessionStorage.setItem(storageKey, JSON.stringify({ sessionToken: next.session_token }));
    }
  };
  const request = async (operation: () => Promise<UnoRoomSnapshot>) => {
    setLoading(true); setError("");
    try { persist(await operation()); }
    catch (reason) { setError(reason instanceof Error ? reason.message : online.error); }
    finally { setLoading(false); }
  };
  const refreshRoom = async () => {
    if (!sessionToken) return;
    try { persist(await unoRoomService.viewRoom(sessionToken)); }
    // Polling is intentionally quiet: an intermittent refresh must not lock game controls.
    catch { /* The next scheduled refresh will retry without replacing the current game state. */ }
  };
  const isLegal = (card: PinyinUnoCard) => {
    if (card.type === "wild") return true;
    if (card.type === "wild4") return !myHand.some((item) => item.type === "pinyin" && item.tone === activeTone);
    if (card.tone === activeTone) return true;
    if (card.type !== "pinyin" && top?.type === card.type) return true;
    return card.type === "pinyin" && top?.type === "pinyin" && card.baseSyllable === top.baseSyllable;
  };
  const leaveRoom = async () => {
    if (sessionToken) await unoRoomService.leaveRoom(sessionToken).catch(() => undefined);
    window.sessionStorage.removeItem(storageKey); setSnapshot(null); setSessionToken(""); setSelectedId(null); setWildCardId(null); setError("");
  };
  const playCard = (card: PinyinUnoCard, color?: UnoColor) => {
    if (!sessionToken || !snapshot || !isLegal(card)) return;
    if ((card.type === "wild" || card.type === "wild4") && !color) { setWildCardId(card.id); return; }
    request(async () => {
      const next = await unoRoomService.playCard(sessionToken, card.id, color, snapshot.room.public_state.version);
      setSelectedId(null); setWildCardId(null); return next;
    });
  };

  useEffect(() => {
    const saved = window.sessionStorage.getItem(storageKey);
    if (!saved) return;
    try {
      const parsed = JSON.parse(saved) as { sessionToken?: string };
      if (parsed.sessionToken) { setSessionToken(parsed.sessionToken); request(() => unoRoomService.viewRoom(parsed.sessionToken)); }
    } catch { window.sessionStorage.removeItem(storageKey); }
  }, []);
  useEffect(() => {
    if (!sessionToken || !snapshot || snapshot.room.status === "finished") return;
    const poll = window.setInterval(refreshRoom, 1100);
    return () => window.clearInterval(poll);
  }, [sessionToken, snapshot?.room.id, snapshot?.room.status]);

  if (!snapshot) return <div className="uno-online-setup">
    <section><strong>{online.online}</strong><p>{online.createHint}</p><label>{online.nickname}<input value={displayName} maxLength={24} onChange={(event) => setDisplayName(event.target.value)} /></label><div className="uno-segment">{[2, 3, 4].map((count) => <button key={count} className={playerCount === count ? "active" : ""} onClick={() => onPlayerCountChange(count)}>{count}</button>)}</div><button className="uno-start" disabled={loading} onClick={() => { if (!displayName.trim()) { setError(online.nameRequired); return; } request(() => unoRoomService.createRoom(displayName, playerCount, difficulty)); }}>{online.create}</button></section>
    <section><strong>{online.join}</strong><p>{online.joinHint}</p><label>{online.roomCode}<input value={roomCode} maxLength={6} onChange={(event) => setRoomCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))} /></label><button disabled={loading} onClick={() => { if (!displayName.trim()) { setError(online.nameRequired); return; } if (!roomCode) { setError(online.codeRequired); return; } request(() => unoRoomService.joinRoom(roomCode, displayName)); }}>{online.join}</button></section>
    {error && <p className="uno-online-error" role="alert">{error}</p>}<button className="uno-online-back" onClick={onBack}>{copy.setup as string}</button>
  </div>;

  if (snapshot.room.status === "waiting") {
    const studentLink = typeof window === "undefined" ? `/uno/join?code=${snapshot.room.code}` : `${window.location.origin}/uno/join?code=${snapshot.room.code}`;
    return <div className="uno-online-lobby"><strong>{online.waiting}</strong><p>{online.shareCode}: <b>{snapshot.room.code}</b></p>{isHost && <div className="uno-student-link"><small>学生参与链接</small><code>{studentLink}</code><button onClick={() => navigator.clipboard.writeText(studentLink).catch(() => undefined)}>复制链接</button></div>}<div className="uno-opponents">{snapshot.players.map((player) => <PinyinUnoOnlinePlayerSummary key={player.id} player={player} hostLabel={online.host} />)}</div><small>{online.startWhenReady}</small>{isHost && <button className="uno-start" disabled={loading || snapshot.players.filter((player) => player.is_connected).length < 2} onClick={() => request(() => unoRoomService.startGame(sessionToken))}>{online.startOnline}</button>}<button onClick={leaveRoom}>{online.leave}</button>{error && <p className="uno-online-error" role="alert">{error}</p>}</div>;
  }

  if (snapshot.room.status === "finished") return <div className="uno-result"><CourseImage className="transparent-asset uno-trophy" src={assetManifest.trophy} alt="" /><h2>{winner ? `${winner.display_name} ${copy.winner}` : online.roomFinished}</h2><button className="uno-start" onClick={leaveRoom}>{copy.setup}</button></div>;

  return <div className="uno-play uno-online-play">
    <div className="uno-opponents">{snapshot.players.map((player) => <PinyinUnoOnlinePlayerSummary key={player.id} player={player} current={player.id === currentPlayerId} hostLabel={online.host} />)}</div>
    <div className="uno-status"><strong>{isMyTurn ? online.onlineTurn : online.waitingTurn}</strong><span>{publicPresentationMode ? online.publicScreen : copy.choose}</span><i className={`uno-tone ${unoColorForTone(activeTone)}`}>{copy.currentTone} · {activeTone}</i></div>
    <div className="uno-table"><button className="uno-draw-pile" disabled={!isMyTurn || loading} onClick={() => request(() => unoRoomService.drawCard(sessionToken, snapshot.room.public_state.version))}><PinyinUnoCardBack /><small>{copy.draw}</small></button>{top && <div className="uno-discard"><PinyinUnoCardView card={top} copy={copy} /><small>{copy.discard}</small></div>}{wildCardId && <div className="uno-wild-picker"><strong>{copy.chooseTone}</strong>{([1, 2, 3, 4] as UnoTone[]).map((tone) => <button className={unoColorForTone(tone)} key={tone} onClick={() => { const card = myHand.find((item) => item.id === wildCardId); if (card) playCard(card, unoColorForTone(tone)); }}>{tone}</button>)}</div>}</div>
    {!publicPresentationMode && selected && isMyTurn && <div className="uno-read-panel"><strong>{selected.type === "pinyin" ? <SafePinyinText text={selected.pinyin ?? ""} maxFontSize={52} minFontSize={24} /> : unoCardLabel(selected, copy)}</strong>{selected.type === "pinyin" && <button onClick={() => onPlayAudio(selected.pinyin ?? "")}>🔊 {copy.listen}</button>}<button className="uno-start" disabled={loading} onClick={() => playCard(selected)}>{copy.play}</button></div>}
    {!publicPresentationMode && <div className="uno-hand" aria-label={online.online}>{myHand.map((card) => <PinyinUnoCardView key={card.id} card={card} copy={copy} selected={selectedId === card.id} legal={isMyTurn ? isLegal(card) : undefined} onClick={isMyTurn && isLegal(card) ? () => setSelectedId(card.id) : undefined} />)}</div>}
    <footer className="uno-online-footer"><button onClick={() => request(() => unoRoomService.viewRoom(sessionToken))}>{online.refresh}</button><button onClick={leaveRoom}>{online.leave}</button></footer>{error && <p className="uno-online-error" role="alert">{error}</p>}
  </div>;
}

function PinyinUnoRulesModal({ copy, onClose, onStart }: { copy: Record<string, string | string[]>; onClose: () => void; onStart: () => void }) {
  const [step, setStep] = useState(0);
  const titles = unoRuleStepsFor(copy);
  useEffect(() => {
    const timer = window.setInterval(() => setStep((value) => (value + 1) % titles.length), 900);
    return () => window.clearInterval(timer);
  }, [titles.length]);
  return <div className="game-rules-overlay" role="dialog" aria-modal="true" aria-label={`${copy.title} ${copy.rules}`}><section className="game-rules-card game-rules-standard uno-rules-card"><header className="game-rules-header"><div><h3>{copy.title}</h3><p>{copy.subtitle}</p></div><button className="game-rules-close" onClick={onClose} aria-label={copy.close as string}>×</button></header><main className="game-rules-main"><section className="game-rules-steps">{titles.map((title, index) => <article className={`game-rules-step ${step === index ? "active" : ""}`} key={title}><i>{index + 1}</i><span className="game-rules-step-copy"><strong>{title}</strong></span></article>)}</section><section className="game-rules-preview uno-rules-preview"><div className="game-rules-preview-heading"><h4>{copy.demo}</h4><button onClick={() => setStep(0)} aria-label={copy.demo as string}>↻</button></div><div className={`uno-rules-demo phase-${step}`}><div className="uno-rules-demo-deck" aria-hidden="true">{Array.from({ length: 4 }, (_, index) => <span key={index}><PinyinUnoCardBack compact /></span>)}</div><div className="uno-rules-demo-current"><PinyinUnoCardView card={{ id: "demo", type: step === 1 ? "wild" : "pinyin", tone: 3, color: "yellow", baseSyllable: "ma", pinyin: "mǎ" }} copy={copy} /></div><strong>{step === 3 ? copy.draw : step === 4 ? `🏆 ${copy.winner}` : copy.play}</strong></div></section></main><footer className="game-rules-footer"><button className="game-rules-start" onClick={onStart}>{copy.start}</button><button className="game-rules-cancel" onClick={onClose}>{copy.close}</button></footer></section></div>;
}

function PinyinUno({ uiLocale, onExit, onPlayAudio, publicPresentationMode }: { uiLocale: UiLocale; onExit: () => void; onPlayAudio: (value: string) => void; publicPresentationMode: boolean }) {
  const copy = unoCopy[uiLocale];
  const privacy = unoPrivacyCopy[uiLocale];
  const [mode, setMode] = useState<BingoMode>("solo");
  const [playerCount, setPlayerCount] = useState(2);
  const [difficulty, setDifficulty] = useState<PinyinUnoDifficulty>("beginner");
  const [phase, setPhase] = useState<PinyinUnoPhase>("setup");
  const [deck, setDeck] = useState<PinyinUnoCard[]>([]);
  const [discard, setDiscard] = useState<PinyinUnoCard[]>([]);
  const [hands, setHands] = useState<PinyinUnoCard[][]>([]);
  const [currentPlayer, setCurrentPlayer] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [currentColor, setCurrentColor] = useState<UnoColor>("blue");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [pendingWild, setPendingWild] = useState<PinyinUnoCard | null>(null);
  const [lastPlayed, setLastPlayed] = useState<PinyinUnoCard | null>(null);
  const [drawnCardId, setDrawnCardId] = useState<string | null>(null);
  const [unoCalled, setUnoCalled] = useState(false);
  const [winner, setWinner] = useState<number | null>(null);
  const [finalCards, setFinalCards] = useState<PinyinUnoCard[]>([]);
  const [playedPinyin, setPlayedPinyin] = useState<PinyinUnoCard[][]>([]);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [handVisible, setHandVisible] = useState(false);
  const total = playerCount;
  const top = discard.at(-1);
  const activeTone = unoActiveTone(top, currentColor);
  const hand = hands[currentPlayer] ?? [];
  const isAi = mode === "solo" && currentPlayer > 0;
  const canRevealHand = !publicPresentationMode && (mode === "solo" ? currentPlayer === 0 : handVisible);
  const visibleHand = canRevealHand ? hand : [];
  const selected = hand.find((card) => card.id === selectedId) ?? null;

  const isLegal = (card: PinyinUnoCard, sourceHand = hand) => {
    if (card.type === "wild") return true;
    if (card.type === "wild4") return !sourceHand.some((item) => item.type === "pinyin" && item.tone === activeTone);
    if (card.tone === activeTone) return true;
    if (card.type !== "pinyin" && top?.type === card.type) return true;
    return card.type === "pinyin" && top?.type === "pinyin" && card.baseSyllable === top.baseSyllable;
  };
  const advanceToNextPlayer = (steps = 1, nextDirection = direction) => {
    setCurrentPlayer(unoNext(currentPlayer, nextDirection, total, steps));
    setSelectedId(null);
    setDrawnCardId(null);
    setHandVisible(false);
    setPhase(mode === "classroom" ? "handoff" : "playing");
  };
  const startGame = () => {
    const nextDeck = unoDeckForDifficulty(difficulty);
    setPhase("shuffling"); setDeck(nextDeck); setDiscard([]); setHands([]); setCurrentPlayer(0); setDirection(1); setSelectedId(null); setWinner(null); setDrawnCardId(null); setUnoCalled(false); setHandVisible(false); setPlayedPinyin(Array.from({ length: total }, () => []));
    window.setTimeout(() => {
      const localDeck = [...nextDeck];
      const dealt = Array.from({ length: total }, () => Array.from({ length: 7 }, () => localDeck.shift()!));
      const initial = localDeck.splice(Math.max(0, localDeck.findIndex((card) => card.type === "pinyin")), 1)[0] ?? localDeck.shift()!;
      setHands(dealt); setDeck(localDeck); setDiscard([initial]); setCurrentColor(unoColorForTone(initial.tone ?? 1)); setPhase("dealing");
      window.setTimeout(() => setPhase(mode === "classroom" ? "handoff" : "playing"), 1280);
    }, 520);
  };
  const addCards = (player: number, count: number, sourceDeck = deck, sourceDiscard = discard, sourceHands = hands) => {
    const taken = unoTake(sourceDeck, sourceDiscard, count);
    const nextHands = sourceHands.map((items, index) => index === player ? [...items, ...taken.cards] : items);
    return { ...taken, hands: nextHands };
  };
  const completeTurn = (card: PinyinUnoCard, chosenColor?: UnoColor, source = { deck, discard, hands }) => {
    let nextDeck = [...source.deck];
    let nextDiscard = [...source.discard];
    let nextHands = source.hands.map((items) => [...items]);
    let nextDirection = direction;
    let steps = 1;
    if (card.type === "reverse") { nextDirection = direction === 1 ? -1 : 1; }
    const target = unoNext(currentPlayer, nextDirection, total);
    if (card.type === "skip") steps = 2;
    if (card.type === "draw2" || card.type === "wild4") {
      const drawn = addCards(target, card.type === "draw2" ? 2 : 4, nextDeck, nextDiscard, nextHands);
      nextDeck = drawn.deck; nextDiscard = drawn.discard; nextHands = drawn.hands; steps = 2;
    }
    setDeck(nextDeck); setDiscard(nextDiscard); setHands(nextHands); setDirection(nextDirection); setCurrentColor(chosenColor ?? card.color ?? currentColor); setDrawnCardId(null); setLastPlayed(null); setSelectedId(null); setHandVisible(false); setCurrentPlayer(unoNext(currentPlayer, nextDirection, total, steps)); setPhase(mode === "classroom" ? "handoff" : "playing");
  };
  const playCard = (card: PinyinUnoCard, chosenColor?: UnoColor) => {
    if (!isLegal(card) || (phase !== "playing" && phase !== "choosingWild")) return;
    if ((card.type === "wild" || card.type === "wild4") && !chosenColor) { setPendingWild(card); setPhase("choosingWild"); return; }
    const nextHands = hands.map((items, index) => index === currentPlayer ? items.filter((item) => item.id !== card.id) : items);
    const nextDiscard = [...discard, card];
    const playedState = { deck: [...deck], discard: nextDiscard, hands: nextHands };
    setHands(nextHands); setDiscard(nextDiscard); setSelectedId(null); setLastPlayed(card);
    if (card.type === "pinyin") setPlayedPinyin((history) => history.map((items, index) => index === currentPlayer ? [...items, card] : items));
    if (nextHands[currentPlayer].length === 0) {
      const readingPool = [...playedPinyin[currentPlayer], card].filter((item) => item.type === "pinyin");
      setFinalCards(shuffleBeatItems(readingPool).slice(0, 3)); setWinner(currentPlayer); setCurrentColor(chosenColor ?? card.color ?? currentColor); setPhase("finalReading"); return;
    }
    setCurrentColor(chosenColor ?? card.color ?? currentColor);
    if (nextHands[currentPlayer].length === 1) { setPhase("unoWindow"); setUnoCalled(false); return; }
    completeTurn(card, chosenColor, playedState);
  };
  const resolveUno = (called: boolean) => {
    if (!lastPlayed) return;
    const source = called ? { deck, discard, hands } : addCards(currentPlayer, 2);
    setUnoCalled(called); completeTurn(lastPlayed, undefined, source);
  };
  const drawOne = () => {
    const drawn = addCards(currentPlayer, 1);
    setDeck(drawn.deck); setDiscard(drawn.discard); setHands(drawn.hands);
    const newCard = drawn.cards[0];
    if (newCard && isLegal(newCard, drawn.hands[currentPlayer])) { setDrawnCardId(newCard.id); return; }
    advanceToNextPlayer();
  };
  useEffect(() => {
    if (phase !== "unoWindow") return;
    const timeout = window.setTimeout(() => resolveUno(false), 2000);
    return () => window.clearTimeout(timeout);
  }, [phase, lastPlayed]);
  useEffect(() => {
    if (!isAi || phase !== "playing" || !top) return;
    const timer = window.setTimeout(() => {
      const aiHand = hands[currentPlayer] ?? [];
      const candidate = aiHand.find((card) => card.type === "pinyin" && isLegal(card, aiHand)) ?? aiHand.find((card) => isLegal(card, aiHand));
      if (candidate) playCard(candidate, candidate.type === "wild" || candidate.type === "wild4" ? (["blue", "green", "yellow", "red"] as UnoColor[]).find((color) => aiHand.filter((item) => item.color === color).length >= 1) ?? "blue" : undefined);
      else drawOne();
    }, 720);
    return () => window.clearTimeout(timer);
  }, [isAi, phase, currentPlayer, hands, top?.id]);
  const humanCanAct = phase === "playing" && !isAi && canRevealHand;
  const playerTitle = (index: number) => `${copy.turn} ${index + 1}`;
  const nextTurn = advanceToNextPlayer;
  const isBoardPhase = phase === "handoff" || phase === "playing" || phase === "choosingWild" || phase === "unoWindow";
  return (
    <section className="pinyin-uno-game">
      <header className="uno-toolbar">
        <CartoonArrowButton direction="back" label={phase === "setup" ? copy.back as string : copy.setup as string} onClick={() => phase === "setup" ? onExit() : setPhase("setup")} />
        <div><h3>{copy.title}</h3><small>{copy.subtitle}</small></div>
        <button className="game-rules-trigger" onClick={() => setRulesOpen(true)}>？ {copy.rules}</button>
      </header>
      {rulesOpen && <PinyinUnoRulesModal copy={copy} onClose={() => setRulesOpen(false)} onStart={() => { setRulesOpen(false); if (mode !== "online") startGame(); }} />}
      {phase === "setup" && <div className="uno-setup">
        <section><strong>{copy.mode}</strong><div className="uno-segment"><button className={mode === "solo" ? "active" : ""} onClick={() => setMode("solo")}>{copy.solo}</button><button className={mode === "classroom" ? "active" : ""} onClick={() => setMode("classroom")}>{copy.classroom}</button><button className={mode === "online" ? "active" : ""} onClick={() => setMode("online")}>{unoOnlineCopy[uiLocale].online}</button></div></section>
        <section><strong>{copy.difficulty}</strong><div className="uno-segment">{(["beginner", "intermediate", "advanced"] as PinyinUnoDifficulty[]).map((item) => <button className={difficulty === item ? "active" : ""} key={item} onClick={() => setDifficulty(item)}>{copy[item]}</button>)}</div></section>
        {mode === "online" ? <PinyinUnoOnlineRoom copy={copy} online={unoOnlineCopy[uiLocale]} difficulty={difficulty} playerCount={playerCount} publicPresentationMode={publicPresentationMode} onBack={() => setMode("solo")} onPlayerCountChange={setPlayerCount} onPlayAudio={onPlayAudio} /> : <><section><strong>{mode === "solo" ? copy.aiPlayers : copy.players}</strong><div className="uno-segment">{[2, 3, 4].map((count) => <button className={playerCount === count ? "active" : ""} key={count} onClick={() => setPlayerCount(count)}>{count}</button>)}</div></section>
        <button className="uno-start" onClick={startGame}>{copy.start}</button></>}
      </div>}
      {(phase === "shuffling" || phase === "dealing") && <div className={`uno-dealing ${phase}`}><PinyinUnoCardBack /><strong>{phase === "shuffling" ? copy.shuffle : copy.dealing}</strong><div className="uno-deal-targets">{Array.from({ length: total }, (_, index) => <span key={index}>{playerTitle(index)} · 7</span>)}</div><button onClick={() => setPhase(mode === "classroom" ? "handoff" : "playing")}>{copy.skipAnimation}</button></div>}
      {isBoardPhase && top && <div className="uno-play">
        <div className="uno-opponents">{Array.from({ length: total }, (_, index) => <div className={index === currentPlayer ? "current" : ""} key={index}><b>{playerTitle(index)}</b><span className="uno-private-hand-count"><PinyinUnoCardBack compact /><em>× {hands[index]?.length ?? 0}</em></span></div>)}</div>
        <div className="uno-status"><strong>{isAi ? `${playerTitle(currentPlayer)} · AI` : playerTitle(currentPlayer)}</strong><span>{phase === "handoff" ? privacy.handoff : phase === "unoWindow" ? copy.unoHint : isAi ? "…" : copy.choose}</span><i className={`uno-tone ${unoColorForTone(activeTone)}`}>{copy.currentTone} · {activeTone}</i><i className={direction === 1 ? "forward" : "reverse"}>{copy.direction} {direction === 1 ? "→" : "←"}</i></div>
        {phase === "handoff" && <div className="uno-handoff"><strong>{privacy.handoff} {playerTitle(currentPlayer)}</strong><span>{publicPresentationMode ? privacy.publicNotice : privacy.privateNotice}</span>{!publicPresentationMode && <button className="uno-start" onClick={() => { setHandVisible(true); setPhase("playing"); }}>{privacy.viewHand}</button>}</div>}
        <div className="uno-table"><button className="uno-draw-pile" disabled={!humanCanAct} onClick={drawOne}><PinyinUnoCardBack /><small>{copy.draw}</small><i>{deck.length}</i></button><div className="uno-discard"><PinyinUnoCardView card={top} copy={copy} /><small>{copy.discard}</small></div>{phase === "choosingWild" && <div className="uno-wild-picker"><strong>{copy.chooseTone}</strong>{([1, 2, 3, 4] as UnoTone[]).map((tone) => <button className={unoColorForTone(tone)} key={tone} onClick={() => { const card = pendingWild; setPendingWild(null); setPhase("playing"); if (card) playCard(card, unoColorForTone(tone)); }}>{tone}</button>)}</div>}</div>
        {phase === "unoWindow" && canRevealHand && <button className="uno-call" onClick={() => resolveUno(true)}>{copy.uno}</button>}
        {canRevealHand && selected && phase === "playing" && <div className="uno-read-panel"><strong>{selected.type === "pinyin" ? <SafePinyinText text={selected.pinyin ?? ""} maxFontSize={52} minFontSize={24} /> : unoCardLabel(selected, copy)}</strong><span>{copy.readFirst}</span>{selected.type === "pinyin" && <button onClick={() => onPlayAudio(selected.pinyin ?? "")}>🔊 {copy.listen}</button>}<button className="uno-start" onClick={() => playCard(selected)}>{copy.play}</button></div>}
        {canRevealHand && drawnCardId && <div className="uno-drawn-panel"><span>{copy.draw}</span><button className="uno-start" onClick={() => { const card = hand.find((item) => item.id === drawnCardId); if (card) playCard(card); }}>{copy.playNow}</button><button onClick={advanceToNextPlayer}>{copy.endTurn}</button></div>}
        {canRevealHand && <div className="uno-hand" aria-label={playerTitle(currentPlayer)}>{visibleHand.map((card) => <PinyinUnoCardView key={card.id} card={card} copy={copy} selected={selectedId === card.id} legal={humanCanAct ? isLegal(card) : undefined} onClick={humanCanAct && isLegal(card) ? () => setSelectedId(card.id) : undefined} />)}</div>}
      </div>}
      {phase === "finalReading" && <div className="uno-final"><h3>{copy.finalReading}</h3><p>{copy.finalHint}</p><div>{finalCards.map((card) => <PinyinUnoCardView key={card.id} card={card} copy={copy} />)}</div><button className="uno-start" onClick={() => { setPhase("finished"); }}>{mode === "classroom" ? copy.pass : copy.complete}</button></div>}
      {phase === "finished" && <div className="uno-result"><CourseImage className="transparent-asset uno-trophy" src={assetManifest.trophy} alt="" /><h2>{winner !== null ? `${playerTitle(winner)} ${copy.winner}` : copy.winner}</h2><button className="uno-start" onClick={startGame}>{copy.again}</button><button onClick={() => setPhase("setup")}>{copy.setup}</button></div>}
    </section>
  );
  return <section className="pinyin-uno-game"><header className="uno-toolbar"><CartoonArrowButton direction="back" label={phase === "setup" ? copy.back as string : copy.setup as string} onClick={() => phase === "setup" ? onExit() : setPhase("setup")} /><div><h3>{copy.title}</h3><small>{copy.subtitle}</small></div><button className="game-rules-trigger" onClick={() => setRulesOpen(true)}>？ {copy.rules}</button></header>{rulesOpen && <PinyinUnoRulesModal copy={copy} onClose={() => setRulesOpen(false)} onStart={() => { setRulesOpen(false); startGame(); }} />}{phase === "setup" && <div className="uno-setup"><section><strong>{copy.mode}</strong><div className="uno-segment"><button className={mode === "solo" ? "active" : ""} onClick={() => setMode("solo")}>{copy.solo}</button><button className={mode === "classroom" ? "active" : ""} onClick={() => setMode("classroom")}>{copy.classroom}</button></div></section><section><strong>{mode === "solo" ? copy.aiPlayers : copy.players}</strong><div className="uno-segment">{[2, 3, 4].map((count) => <button className={playerCount === count ? "active" : ""} key={count} onClick={() => setPlayerCount(count)}>{count}</button>)}</div></section><section><strong>{copy.difficulty}</strong><div className="uno-segment">{(["beginner", "intermediate", "advanced"] as PinyinUnoDifficulty[]).map((item) => <button className={difficulty === item ? "active" : ""} key={item} onClick={() => setDifficulty(item)}>{copy[item]}</button>)}</div></section><button className="uno-start" onClick={startGame}>{copy.start}</button></div>}{(phase === "shuffling" || phase === "dealing") && <div className={`uno-dealing ${phase}`}><div className="uno-draw-pile">UNO</div><strong>{phase === "shuffling" ? copy.shuffle : copy.dealing}</strong><div className="uno-deal-targets">{Array.from({ length: total }, (_, index) => <span key={index}>{playerTitle(index)} · 7</span>)}</div><button onClick={() => setPhase("playing")}>{copy.skipAnimation}</button></div>}{(phase === "playing" || phase === "choosingWild" || phase === "unoWindow") && top && <div className="uno-play"><div className="uno-opponents">{Array.from({ length: total - 1 }, (_, offset) => { const index = (currentPlayer + offset + 1) % total; return <div className={index === currentPlayer ? "current" : ""} key={index}><b>{playerTitle(index)}</b><span>🂠 × {hands[index]?.length ?? 0}</span></div>; })}</div><div className="uno-status"><strong>{isAi ? `${playerTitle(currentPlayer)} · AI` : playerTitle(currentPlayer)}</strong><span>{phase === "unoWindow" ? copy.unoHint : isAi ? "…" : copy.choose}</span><i className={`uno-tone ${currentColor}`}>{copy.currentTone} · {top.tone ?? "★"}</i><i className={direction === 1 ? "forward" : "reverse"}>{copy.direction} {direction === 1 ? "→" : "←"}</i></div><div className="uno-table"><button className="uno-draw-pile" disabled={!humanCanAct} onClick={drawOne}><b>UNO</b><small>{copy.draw}</small><i>{deck.length}</i></button><div className="uno-discard"><PinyinUnoCardView card={top} copy={copy} /><small>{copy.discard}</small></div>{phase === "choosingWild" && <div className="uno-wild-picker"><strong>{copy.chooseTone}</strong>{([1, 2, 3, 4] as UnoTone[]).map((tone) => <button className={unoColorForTone(tone)} key={tone} onClick={() => { const card = pendingWild; setPendingWild(null); setPhase("playing"); if (card) playCard(card, unoColorForTone(tone)); }}>{tone}</button>)}</div>}</div>{phase === "unoWindow" && <button className="uno-call" onClick={() => resolveUno(true)}>{copy.uno}</button>}{selected && phase === "playing" && <div className="uno-read-panel"><strong>{selected.type === "pinyin" ? <SafePinyinText text={selected.pinyin ?? ""} maxFontSize={52} minFontSize={24} /> : unoCardLabel(selected, copy)}</strong><span>{copy.readFirst}</span>{selected.type === "pinyin" && <button onClick={() => onPlayAudio(selected.pinyin ?? "")}>🔊 {copy.listen}</button>}<button className="uno-start" onClick={() => playCard(selected)}>{copy.play}</button></div>}{drawnCardId && <div className="uno-drawn-panel"><span>{copy.draw}</span><button className="uno-start" onClick={() => { const card = hand.find((item) => item.id === drawnCardId); if (card) playCard(card); }}>{copy.playNow}</button><button onClick={() => { setDrawnCardId(null); nextTurn(); }}>{copy.endTurn}</button></div>}<div className="uno-hand" aria-label={playerTitle(currentPlayer)}>{hand.map((card) => <PinyinUnoCardView key={card.id} card={card} copy={copy} selected={selectedId === card.id} legal={humanCanAct ? isLegal(card) : undefined} onClick={humanCanAct && isLegal(card) ? () => setSelectedId(card.id) : undefined} />)}</div></div>}{phase === "finalReading" && <div className="uno-final"><h3>{copy.finalReading}</h3><p>{copy.finalHint}</p><div>{finalCards.map((card) => <PinyinUnoCardView key={card.id} card={card} copy={copy} />)}</div><button className="uno-start" onClick={() => { setPhase("finished"); }}>{mode === "classroom" ? copy.pass : copy.complete}</button></div>}{phase === "finished" && <div className="uno-result"><CourseImage className="transparent-asset uno-trophy" src={assetManifest.trophy} alt="" /><h2>{winner !== null ? `${playerTitle(winner)} ${copy.winner}` : copy.winner}</h2><button className="uno-start" onClick={startGame}>{copy.again}</button><button onClick={() => setPhase("setup")}>{copy.setup}</button></div>}</section>;
}

function PinyinBeatChallenge({ language, uiLocale, onExit }: { language: Language; uiLocale: UiLocale; onExit: () => void }) {
  const copy = uiTable({
    zh: {
      title: "拼音节奏挑战", mode: ["课堂模式", "单人模式"], categories: ["声母", "单韵母", "复韵母", "前鼻韵母", "后鼻韵母", "三拼音节韵母", "整体认读", "声调", "综合"], mixedLabel: "综合内容", mixedContent: { initialsFinals: "声母 / 韵母", syllables: "音节", tonedSyllables: "带声调音节" },
      group: "声母分组", mixed: "混合挑战", preview: "本轮预览", reshuffle: "重新洗牌", start: "开始", pause: "暂停", resume: "继续", replay: "重播", speed: "速度", recorded: "本轮录音已保存", playback: "回听", record: "录音", stop: "停止录音", complete: "完成", next: "下一轮",
      difficulties: ["Easy", "Normal", "Hard"], round: "Round", bpm: "BPM", stop: "停", back: "返回游戏列表", backToSetup: "返回设置",
    },
    ko: {
      title: "병음 리듬 챌린지", mode: ["수업 모드", "개인 모드"], categories: ["성모", "단운모", "복운모", "앞비음", "뒤비음", "삼합 운모", "전체 인식", "성조", "혼합"], mixedLabel: "혼합 내용", mixedContent: { initialsFinals: "성모 / 운모", syllables: "음절", tonedSyllables: "성조 음절" },
      group: "성모 그룹", mixed: "혼합 도전", preview: "이번 라운드", reshuffle: "다시 섞기", start: "시작", pause: "일시정지", resume: "계속", replay: "다시", speed: "속도", recorded: "이번 라운드 녹음이 저장되었어요", playback: "다시 듣기", record: "녹음", stop: "녹음 종료", complete: "완료", next: "다음 라운드",
      difficulties: ["Easy", "Normal", "Hard"], round: "Round", bpm: "BPM", stop: "멈춤", back: "게임 목록으로", backToSetup: "설정으로 돌아가기",
    },
    en: {
      title: "Pinyin Beat Challenge", mode: ["Classroom", "Solo"], categories: ["Initials", "Simple finals", "Compound finals", "Front nasal", "Back nasal", "Tripartite finals", "Whole syllables", "Tones", "Mixed"], mixedLabel: "Mixed content", mixedContent: { initialsFinals: "Initials / finals", syllables: "Syllables", tonedSyllables: "Toned syllables" },
      group: "Initial group", mixed: "Mixed challenge", preview: "Round preview", reshuffle: "Reshuffle", start: "Start", pause: "Pause", resume: "Resume", replay: "Replay", speed: "Speed", recorded: "Round recording saved", playback: "Playback", record: "Record", stop: "Stop recording", complete: "Complete", next: "Next round",
      difficulties: ["Easy", "Normal", "Hard"], round: "Round", bpm: "BPM", stop: "Stop", back: "Back to games", backToSetup: "Back to setup",
    },
  }, uiLocale, "rhythm");
  const bpmByDifficulty: Record<BeatDifficulty, number> = { easy: 96, normal: 126, hard: 152 };
  const referenceBpm = 96;
  const categoryKeys: BeatContentCategory[] = ["initials", "simpleFinals", "compoundFinals", "frontNasal", "backNasal", "tripleFinals", "overall", "tones", "mixed"];
  const [mode, setMode] = useState<BeatMode>("classroom");
  const [category, setCategory] = useState<BeatContentCategory>("initials");
  const [mixedContent, setMixedContent] = useState<BeatMixedContent>("initialsFinals");
  const [initialGroup, setInitialGroup] = useState(0);
  const [difficulty, setDifficulty] = useState<BeatDifficulty>("easy");
  const [status, setStatus] = useState<BeatGameStatus>("setup");
  const [speedOffset, setSpeedOffset] = useState(0);
  const [sessionDeck, setSessionDeck] = useState<string[][]>(() => createBeatSessionDeck("initials", 0, "easy", "initialsFinals"));
  const [sessionDeckConfig, setSessionDeckConfig] = useState("initials:0:easy:initialsFinals");
  const [sessionSeed, setSessionSeed] = useState(0);
  const [coverageSnapshot, setCoverageSnapshot] = useState<BeatCoverageSnapshot | null>(null);
  const [mediaTime, setMediaTime] = useState(0);
  const [showDebug, setShowDebug] = useState(() => typeof window !== "undefined" && new URLSearchParams(window.location.search).has("rhythmDebug"));
  const [recording, setRecording] = useState(false);
  const [recorded, setRecorded] = useState(false);
  const [recordingUrl, setRecordingUrl] = useState("");
  const [rulesOpen, setRulesOpen] = useState(false);
  const [startError, setStartError] = useState("");
  const trackRef = useRef<HTMLAudioElement | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recordingChunksRef = useRef<Blob[]>([]);
  const recordingUrlRef = useRef("");
  const previousRoundSignatureRef = useRef({ config: "", signature: "" });

  const bpm = Math.max(75, bpmByDifficulty[difficulty] + speedOffset);
  const roundBpm = bpm;
  const difficultyIndex = (["easy", "normal", "hard"] as BeatDifficulty[]).indexOf(difficulty);
  const timeline = useMemo(() => {
    if (mediaTime < pinyinRhythmReference.intro.endSeconds) return { phase: "intro" as const, round: 1, activeCue: null, roundData: pinyinRhythmReference.rounds[0] };
    const roundData = pinyinRhythmReference.rounds.find((item) => mediaTime >= item.preparation.startSeconds && mediaTime < item.reading.endSeconds);
    if (!roundData) return { phase: "complete" as const, round: 5, activeCue: null, roundData: pinyinRhythmReference.rounds[4] };
    if (mediaTime < roundData.preparation.endSeconds) return { phase: "preview" as const, round: roundData.round, activeCue: null, roundData };
    return {
      phase: "reading" as const,
      round: roundData.round,
      activeCue: roundData.reading.cues.find((cue) => mediaTime >= cue.onSeconds && mediaTime < cue.offSeconds) ?? null,
      roundData,
    };
  }, [mediaTime]);
  const activeTileIndex = timeline.activeCue?.cellIndex ?? -1;
  const activeCellId = timeline.activeCue?.cellId ?? "none";
  const displayTiles = sessionDeck[timeline.round - 1] ?? [];
  const mixedContentLabel = `${copy.mixed} · ${copy.mixedContent[mixedContent]}`;
  const currentSessionConfig = `${category}:${initialGroup}:${difficulty}:${mixedContent}`;
  const currentPool = buildRhythmPool({ category, initialGroup, comprehensiveMode: mixedContent, difficulty });
  const hasCurrentSessionDeck = sessionDeckConfig === currentSessionConfig && sessionDeck.length === 5;
  const previewItems = hasCurrentSessionDeck ? (sessionDeck[0] ?? []).slice(0, 6) : [];
  const visibleTileCount = timeline.phase === "preview" && timeline.roundData.preparation.kind === "sequential"
    ? Math.max(0, Math.min(8, Math.ceil(((mediaTime - timeline.roundData.preparation.startSeconds) / (timeline.roundData.preparation.endSeconds - timeline.roundData.preparation.startSeconds)) * 8)))
    : 8;

  function clearBeatClock() {
    if (animationFrameRef.current !== null) window.cancelAnimationFrame(animationFrameRef.current);
    animationFrameRef.current = null;
  }

  function stopRecording() {
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setRecording(false);
  }

  function runAudioClock() {
    clearBeatClock();
    const syncFromAudio = () => {
      const track = trackRef.current;
      if (!track || track.paused) return;
      const nextTime = Math.min(track.currentTime, pinyinRhythmReference.durationSeconds);
      setMediaTime(nextTime);
      if (track.ended || nextTime >= pinyinRhythmReference.rounds[4].reading.endSeconds) {
        clearBeatClock();
        track.pause();
        stopRecording();
        setStatus("done");
        return;
      }
      animationFrameRef.current = window.requestAnimationFrame(syncFromAudio);
    };
    animationFrameRef.current = window.requestAnimationFrame(syncFromAudio);
  }

  async function startReferencePlayback(fromBeginning = true) {
    const track = trackRef.current;
    if (!track) {
      setStartError(rhythmStartFeedback[uiLocale].audioBlocked);
      return false;
    }
    if (fromBeginning) {
      clearBeatClock();
      track.currentTime = 0;
      setMediaTime(0);
      setRecorded(false);
    }
    track.playbackRate = roundBpm / referenceBpm;
    try {
      await track.play();
      setStatus("running");
      runAudioClock();
      return true;
    } catch {
      setStatus("ready");
      setStartError(rhythmStartFeedback[uiLocale].audioBlocked);
      return false;
    }
  }

  function pauseRound() {
    clearBeatClock();
    trackRef.current?.pause();
    setStatus("paused");
  }

  function exitBeatChallenge() {
    if (status === "setup") {
      onExit();
      return;
    }
    clearBeatClock();
    trackRef.current?.pause();
    stopRecording();
    setMediaTime(0);
    setStatus("setup");
  }

  async function toggleRecording() {
    if (recording) {
      stopRecording();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      if (recordingUrlRef.current) URL.revokeObjectURL(recordingUrlRef.current);
      recordingUrlRef.current = "";
      setRecordingUrl("");
      recordingChunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size) recordingChunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(recordingChunksRef.current, { type: recorder.mimeType || "audio/webm" });
        const nextUrl = URL.createObjectURL(blob);
        recordingUrlRef.current = nextUrl;
        setRecordingUrl(nextUrl);
        setRecorded(true);
      };
      streamRef.current = stream;
      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setRecording(false);
    }
  }

  useEffect(() => () => {
    clearBeatClock();
    trackRef.current?.pause();
    stopRecording();
    if (recordingUrlRef.current) URL.revokeObjectURL(recordingUrlRef.current);
  }, []);

  useEffect(() => {
    const track = trackRef.current;
    if (track) track.playbackRate = roundBpm / referenceBpm;
  }, [roundBpm]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.shiftKey && event.key.toLowerCase() === "d") setShowDebug((current) => !current);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  function logBeatSession(
    nextDeck: string[][],
    nextCoverage: BeatCoverageSnapshot | null,
    config: RhythmPoolConfig = { category, initialGroup, comprehensiveMode: mixedContent, difficulty },
  ) {
    if (process.env.NODE_ENV === "production") return;
    const bucketPools = beatBucketPools();
    const distribution = Object.fromEntries(Object.entries(bucketPools).map(([key, pool]) => [key, nextDeck.flat().filter((item) => pool.includes(item)).length]));
    const sessionPool = buildRhythmPool(config);
    console.info("Pinyin rhythm session", {
      sessionPoolLength: sessionPool.count,
      source: sessionPool.source,
      roundItems: nextDeck,
      usedIds: [...new Set(nextDeck.flat())],
      distribution,
      coverage: nextCoverage,
      familyDistribution: nextCoverage?.familyDistribution,
      toneDistribution: nextCoverage?.toneDistribution,
    });
  }

  function replaceSetupSession(config: RhythmPoolConfig) {
    const configKey = `${config.category}:${config.initialGroup}:${config.difficulty}:${config.comprehensiveMode}`;
    const preservesCoverage = config.category === "mixed" && usesBeatCoverage(config.comprehensiveMode);
    let nextDeck: string[][];
    let nextCoverage: BeatCoverageSnapshot | null = null;

    if (preservesCoverage) {
      const coveredSession = createCoveredBeatSessionDeck(config.comprehensiveMode, config.difficulty);
      nextDeck = coveredSession.rounds;
      nextCoverage = coveredSession.coverage;
      saveBeatCoverageState(config.comprehensiveMode, config.difficulty, coveredSession.state);
    } else {
      nextDeck = createBeatSessionDeck(config.category, config.initialGroup, config.difficulty, config.comprehensiveMode);
    }

    previousRoundSignatureRef.current = { config: configKey, signature: (nextDeck[0] ?? []).join("|") };
    setSessionDeck(nextDeck);
    setSessionDeckConfig(configKey);
    setSessionSeed((value) => value + 1);
    setCoverageSnapshot(nextCoverage);
    logBeatSession(nextDeck, nextCoverage, config);
  }

  function updateSetupConfig(overrides: Partial<RhythmPoolConfig>) {
    const config = {
      category,
      initialGroup,
      comprehensiveMode: mixedContent,
      difficulty,
      ...overrides,
    } satisfies RhythmPoolConfig;
    setCategory(config.category);
    setInitialGroup(config.initialGroup);
    setMixedContent(config.comprehensiveMode);
    setDifficulty(config.difficulty);
    replaceSetupSession(config);
  }

  function reshuffleSession(compareRoundIndex = 0) {
    const previousSignature = sessionDeckConfig === currentSessionConfig
      ? (sessionDeck[compareRoundIndex] ?? []).join("|")
      : previousRoundSignatureRef.current.config === currentSessionConfig
        ? previousRoundSignatureRef.current.signature
        : "";
    const preservesCoverage = category === "mixed" && usesBeatCoverage(mixedContent);
    let nextCoverage: BeatCoverageSnapshot | null = null;
    let nextCoverageState: BeatCoverageState | null = null;
    let nextDeck: string[][];

    if (preservesCoverage) {
      const coveredSession = createCoveredBeatSessionDeck(mixedContent, difficulty);
      nextDeck = coveredSession.rounds;
      nextCoverage = coveredSession.coverage;
      nextCoverageState = coveredSession.state;
    } else {
      nextDeck = createBeatSessionDeck(category, initialGroup, difficulty, mixedContent);
    }

    let nextSignature = (nextDeck[compareRoundIndex] ?? []).join("|");

    for (let attempt = 0; attempt < 5 && previousSignature && nextSignature === previousSignature; attempt += 1) {
      if (preservesCoverage) {
        const coveredSession = createCoveredBeatSessionDeck(mixedContent, difficulty);
        nextDeck = coveredSession.rounds;
        nextCoverage = coveredSession.coverage;
        nextCoverageState = coveredSession.state;
      } else {
        nextDeck = createBeatSessionDeck(category, initialGroup, difficulty, mixedContent);
      }
      nextSignature = (nextDeck[compareRoundIndex] ?? []).join("|");
    }

    if (nextCoverageState) saveBeatCoverageState(mixedContent, difficulty, nextCoverageState);
    previousRoundSignatureRef.current = { config: currentSessionConfig, signature: nextSignature };
    setSessionDeck(nextDeck);
    setSessionDeckConfig(currentSessionConfig);
    setSessionSeed((value) => value + 1);
    setCoverageSnapshot(nextCoverage);
    logBeatSession(nextDeck, nextCoverage);
    return nextDeck;
  }

  function reshuffleCurrentRound() {
    const currentRoundIndex = Math.max(0, timeline.round - 1);
    reshuffleSession(currentRoundIndex);
    clearBeatClock();
    const track = trackRef.current;
    track?.pause();
    const roundStart = status === "ready" ? 0 : pinyinRhythmReference.rounds[currentRoundIndex].preparation.startSeconds;
    if (track) track.currentTime = roundStart;
    setMediaTime(roundStart);
    setStatus(status === "ready" ? "ready" : "paused");
  }

  const beginSetup = () => {
    const nextDeck = hasCurrentSessionDeck ? sessionDeck : reshuffleSession();
    if (nextDeck.length !== 5 || nextDeck.some((round) => round.length !== 8)) {
      setStartError(rhythmStartFeedback[uiLocale].unavailable);
      return;
    }
    setStartError("");
    setStatus("ready");
    void startReferencePlayback(true);
  };

  return (
    <section className="pinyin-beat-game">
      <audio ref={trackRef} src="/audio/games/pinyin-beat-bpmf-reference.m4a" preload="auto" />
      <header className="beat-game-toolbar">
        <CartoonArrowButton direction="back" label={status === "setup" ? copy.back : copy.backToSetup} onClick={exitBeatChallenge} className="beat-back-button" />
        <div className="beat-toolbar-copy"><h3>{copy.title}</h3><span className="beat-round-badge">{copy.round} {timeline.round} / 5</span>{category === "mixed" && status !== "setup" && <span className="beat-content-badge">{mixedContentLabel}</span>}</div>
        <button className="game-rules-trigger" onClick={() => setRulesOpen(true)}>？ {uiCopy[uiLocale].rules}</button>
        <strong>{copy.difficulties[difficultyIndex]} · {roundBpm} {copy.bpm}</strong>
      </header>
      {rulesOpen && <GameRules title={gameRulesCopy[uiLocale].rhythm.title} summary={gameRulesCopy[uiLocale].rhythm.summary} steps={gameRulesCopy[uiLocale].rhythm.steps} demo="beat" locale={uiLocale} startLabel={gameRulesCopy[uiLocale].start} closeLabel={gameRulesCopy[uiLocale].close} demoLabel={gameRulesCopy[uiLocale].demo} replayLabel={gameRulesCopy[uiLocale].replay} onClose={() => setRulesOpen(false)} onStart={() => { setRulesOpen(false); if (status === "setup") beginSetup(); }} />}

      {status === "setup" && <div className="beat-setup">
        <div className="beat-segment" role="group" aria-label={copy.title}>{(["classroom", "solo"] as BeatMode[]).map((item, index) => <button key={item} className={mode === item ? "active" : ""} onClick={() => setMode(item)}>{copy.mode[index]}</button>)}</div>
        <div className="beat-choice-grid" role="group" aria-label={copy.title}>{categoryKeys.map((item, index) => <button key={item} className={`beat-category-${item} ${category === item ? "active" : ""}`} onClick={() => updateSetupConfig({ category: item })}>{copy.categories[index]}</button>)}</div>
        {category === "mixed" && <div className="beat-mixed-options"><strong>{copy.mixedLabel}</strong><div className="beat-segment" role="group" aria-label={copy.mixedLabel}>{(["initialsFinals", "syllables", "tonedSyllables"] as BeatMixedContent[]).map((item) => <button key={item} className={mixedContent === item ? "active" : ""} onClick={() => updateSetupConfig({ comprehensiveMode: item })}>{copy.mixedContent[item]}</button>)}</div></div>}
        {category === "initials" && <label className="beat-select-label">{copy.group}<select value={initialGroup} onChange={(event) => updateSetupConfig({ initialGroup: Number(event.target.value) })}>{beatInitialGroups.map((group, index) => <option value={index} key={group.join("-")}>{group.join(" ")}</option>)}<option value={beatInitialGroups.length}>{copy.mixed}</option></select></label>}
        <div className="beat-segment" role="group" aria-label={copy.title}>{(["easy", "normal", "hard"] as BeatDifficulty[]).map((item, index) => <button key={item} className={difficulty === item ? "active" : ""} onClick={() => updateSetupConfig({ difficulty: item })}>{copy.difficulties[index]}<small>{bpmByDifficulty[item]} BPM</small></button>)}</div>
        <div className="beat-preview" key={sessionSeed}><small>{copy.preview}</small><span>{previewItems.length ? previewItems.join(" · ") : "—"}</span></div>
        <div className="beat-setup-actions"><button className="beat-reshuffle-button" onClick={() => { setStartError(""); reshuffleSession(); }}>🔀 {copy.reshuffle}</button><button className="beat-start-button" onClick={beginSetup}>{copy.start}</button></div>
        {startError && <p className="beat-start-error" role="alert">{startError}</p>}
      </div>}

      {status !== "setup" && <>
        <div className="beat-cue-counter" aria-label={`${copy.round} ${timeline.round} / 5`}>{timeline.round} / 5</div>
        <div className={`beat-board-frame beat-phase-${timeline.phase}`}>
          <div className="beat-grid" role="grid" aria-label={copy.title}>
            {timeline.phase !== "intro" && displayTiles.map((tile, index) => <div key={`cell-${index}`} role="gridcell" data-cell-id={timeline.roundData.reading.cues[index].cellId} className={`beat-tile beat-category-${beatVisualCategory(tile)} ${index < visibleTileCount ? "revealed" : "pending"} ${activeTileIndex === index ? "active" : ""}`}>{activeTileIndex === index && <span className="beat-cue-ring" key={`cue-${activeCellId}`} aria-hidden="true" />}{renderPinyinText(tile)}</div>)}
          </div>
        </div>
        {showDebug && <aside className="beat-debug" aria-live="polite">t {mediaTime.toFixed(3)} | {timeline.phase} | r{timeline.round} | {timeline.activeCue ? timeline.activeCue.cellIndex + 1 : "-"} | {currentPool.source}{coverageSnapshot && <> | pool {coverageSnapshot.poolSize} | remaining {coverageSnapshot.remainingCount} | used {coverageSnapshot.usedCount} | cycle {coverageSnapshot.cycleNumber}{coverageSnapshot.familyDistribution && <> | families {Object.entries(coverageSnapshot.familyDistribution).map(([family, count]) => `${family}:${count}`).join(" ")}</>}{coverageSnapshot.toneDistribution && <> | tones {Object.entries(coverageSnapshot.toneDistribution).map(([tone, count]) => `${tone}:${count}`).join(" ")}</>}</>}</aside>}
        <footer className="beat-controls">
          {status === "ready" && <button className="beat-start-button" onClick={() => startReferencePlayback(true)}>{copy.start}</button>}
          {status === "running" && <button onClick={pauseRound}>{copy.pause}</button>}
          {status === "paused" && <button className="beat-start-button" onClick={() => startReferencePlayback(false)}>{copy.resume}</button>}
          {(status === "ready" || status === "paused") && <button className="beat-reshuffle-button" onClick={reshuffleCurrentRound} aria-label={copy.reshuffle} title={copy.reshuffle}>🔀</button>}
          <button onClick={() => startReferencePlayback(true)}>{copy.replay}</button>
          <span>{copy.speed}</span><button onClick={() => setSpeedOffset((value) => Math.max(-15, value - 5))} aria-label={`${copy.speed} -`}>−</button><strong className="beat-speed-readout">{roundBpm} {copy.bpm}</strong><button onClick={() => setSpeedOffset((value) => Math.min(15, value + 5))} aria-label={`${copy.speed} +`}>+</button>
          {mode === "solo" && <button onClick={toggleRecording}>{recording ? copy.stop : copy.record}</button>}
          {recorded && <small className="beat-recorded">✓ {copy.recorded}</small>}
          {recordingUrl && <label className="beat-playback">{copy.playback}<audio controls src={recordingUrl} /></label>}
          {status === "done" && <><strong className="beat-finish">✓ {copy.complete}</strong><button className="beat-start-button" onClick={() => startReferencePlayback(true)}>{copy.start}</button></>}
        </footer>
      </>}
    </section>
  );
}

const potionRuntimeCopy: Record<UiLocale, { lastSurvivor: string; eliminated: string; allSafe: string; out: string }> = {
  zh: { lastSurvivor: "最后的幸存者", eliminated: "淘汰：", allSafe: "所有拼音都安全地被吃掉了。", out: "淘汰" },
  en: { lastSurvivor: "Last player standing", eliminated: "Eliminated: ", allSafe: "Every pinyin tile was safely eaten.", out: "Out" },
  ko: { lastSurvivor: "마지막 생존자", eliminated: "탈락: ", allSafe: "모든 병음 타일을 안전하게 먹었어요.", out: "탈락" },
  ja: { lastSurvivor: "最後まで残ったプレイヤー", eliminated: "脱落：", allSafe: "すべてのピンインタイルを安全に食べました。", out: "脱落" },
  es: { lastSurvivor: "Último jugador en pie", eliminated: "Eliminados: ", allSafe: "Todas las fichas de pinyin se comieron sin peligro.", out: "Eliminado" },
  fr: { lastSurvivor: "Dernier joueur restant", eliminated: "Éliminés : ", allSafe: "Toutes les cartes de pinyin ont été mangées sans danger.", out: "Éliminé" },
};

function PinyinPotionGame({ language, uiLocale, onPlayPinyin, onExit }: { language: Language; uiLocale: UiLocale; onPlayPinyin: (pinyin: string) => void; onExit: () => void }) {
  const copy = uiTable({
    zh: {
      title: "女巫的拼音毒药", subtitle: "Pinyin Poison", instruction: "读出格子里的拼音，轮流选择；别吃到对方藏起来的毒药。",
      versus: "对战模式", classroom: "课堂模式", random: "随机模式", start: "开始布置", category: "棋盘内容", boardSize: "棋盘大小", players: "玩家人数", player: "玩家", poisons: "毒药数量", reveal: "点击后立刻揭晓", teacher: "教师", choosePoison: "偷偷选择你的毒药", confirmPoison: "确认毒药", playerA: "玩家 A", playerB: "玩家 B", turn: "你的回合", waiting: "等待中", selected: "你选了：", listen: "听一听", eat: "吃掉", safe: "安全！", nextTurn: "轮到下一位", poisoned: "中毒了！", viewResult: "查看结果", replay: "再玩一次", back: "返回游戏区", exit: "返回游戏列表", exitPrompt: "确定结束本局游戏吗？", continueGame: "继续游戏", endAndReturn: "结束并返回", draw: "平局！", winner: "获胜", backToSetup: "重新设置", soundOn: "声音开", soundOff: "声音关",
      categories: ["声母", "韵母", "声母 + 韵母", "拼音音节", "声调挑战"], sizes: ["小型 4 × 4", "标准 6 × 5", "大型 8 × 6"],
    },
    ko: {
      title: "마녀의 병음 독약", subtitle: "Pinyin Poison", instruction: "병음을 읽고 번갈아 고르세요. 상대가 숨긴 독약은 피해야 합니다.",
      versus: "대결 모드", classroom: "수업 모드", random: "랜덤 모드", start: "배치 시작", category: "보드 내용", boardSize: "보드 크기", players: "플레이어 수", player: "플레이어", poisons: "독약 수", reveal: "클릭하면 바로 공개", teacher: "선생님", choosePoison: "독약을 몰래 고르세요", confirmPoison: "독약 확인", playerA: "플레이어 A", playerB: "플레이어 B", turn: "내 차례", waiting: "대기 중", selected: "선택한 것:", listen: "듣기", eat: "먹기", safe: "안전!", nextTurn: "다음 사람 차례", poisoned: "독에 걸렸어요!", viewResult: "결과 보기", replay: "다시 하기", back: "게임으로 돌아가기", exit: "게임 목록으로", exitPrompt: "이번 게임을 끝낼까요?", continueGame: "계속하기", endAndReturn: "끝내고 돌아가기", draw: "무승부!", winner: "승리", backToSetup: "다시 설정", soundOn: "소리 켜짐", soundOff: "소리 꺼짐",
      categories: ["성모", "운모", "성모 + 운모", "병음 음절", "성조 도전"], sizes: ["소형 4 × 4", "표준 6 × 5", "대형 8 × 6"],
    },
    en: {
      title: "Pinyin Poison", subtitle: "Pinyin Poison", instruction: "Read each pinyin item and take turns. Avoid the poison your opponent hid.",
      versus: "Versus", classroom: "Classroom", random: "Random", start: "Set up board", category: "Board content", boardSize: "Board size", players: "Players", player: "Player", poisons: "Poison count", reveal: "Reveal on click", teacher: "Teacher", choosePoison: "Secretly choose your poison", confirmPoison: "Confirm poison", playerA: "Player A", playerB: "Player B", turn: "Your turn", waiting: "Waiting", selected: "You selected:", listen: "Listen", eat: "Eat it", safe: "Safe!", nextTurn: "Next turn", poisoned: "Poisoned!", viewResult: "See result", replay: "Play again", back: "Back to game area", exit: "Back to games", exitPrompt: "End this game?", continueGame: "Continue", endAndReturn: "End and return", draw: "Draw!", winner: "wins", backToSetup: "Set up again", soundOn: "Sound on", soundOff: "Sound off",
      categories: ["Initials", "Finals", "Initial + final", "Pinyin syllables", "Tone challenge"], sizes: ["Small 4 × 4", "Standard 6 × 5", "Large 8 × 6"],
    },
  }, uiLocale, "poison");
  const runtimeCopy = potionRuntimeCopy[uiLocale];
  const [mode, setMode] = useState<PotionMode>("random");
  const [category, setCategory] = useState<PotionContentCategory>("syllables");
  const [boardSize, setBoardSize] = useState<PotionBoardSize>("standard");
  const [playerCount, setPlayerCount] = useState(2);
  const [poisonCount, setPoisonCount] = useState(1);
  const [instantReveal, setInstantReveal] = useState(false);
  const [status, setStatus] = useState<PotionGameStatus>("setup");
  const [board, setBoard] = useState<PotionBoardCell[]>([]);
  const [poisons, setPoisons] = useState<Record<string, string[]>>({ teacher: [] });
  const [draftPoisons, setDraftPoisons] = useState<string[]>([]);
  const [setupPlayer, setSetupPlayer] = useState<PotionPlayer | "teacher">("teacher");
  const [currentPlayer, setCurrentPlayer] = useState<PotionPlayer>(0);
  const [usedCells, setUsedCells] = useState<string[]>([]);
  const [usedCellOwners, setUsedCellOwners] = useState<Record<string, PotionPlayer>>({});
  const [eliminatedCellIds, setEliminatedCellIds] = useState<string[]>([]);
  const [selectedCellId, setSelectedCellId] = useState<string | null>(null);
  const [lastSafeCellId, setLastSafeCellId] = useState<string | null>(null);
  const [loser, setLoser] = useState<PotionPlayer | null>(null);
  const [winner, setWinner] = useState<PotionPlayer | null>(null);
  const [players, setPlayers] = useState<PotionPlayerState[]>(() => Array.from({ length: 2 }, (_, id) => ({ id, status: "active" })));
  const [poisonSetupQueue, setPoisonSetupQueue] = useState<Array<PotionPlayer | "teacher">>([]);
  const [exitConfirm, setExitConfirm] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const sound = usePotionSounds(status);
  const resultSoundRef = useRef<string | null>(null);

  const labels: Record<PotionContentCategory, string> = {
    initials: copy.categories[0], finals: copy.categories[1], pairs: copy.categories[2], syllables: copy.categories[3], tones: copy.categories[4],
  };
  const sizeLabels: Record<PotionBoardSize, string> = { small: copy.sizes[0], standard: copy.sizes[1], large: copy.sizes[2] };
  const currentName = `${copy.player} ${currentPlayer + 1}`;
  const alivePlayers = players.filter((player) => player.status === "active");
  const selectedCell = board.find((cell) => cell.id === selectedCellId);
  const playerName = (player: PotionPlayer) => `${copy.player} ${player + 1}`;
  const gameSoundProps = {
    onClickCapture: (event: React.MouseEvent<HTMLElement>) => {
      const target = event.target as Element;
      if (target.closest("button") && !target.closest(".potion-board-cell")) sound.play("uiClick");
    },
    onMouseOverCapture: (event: React.MouseEvent<HTMLElement>) => {
      const target = event.target as Element;
      const button = target.closest("button");
      const previous = event.relatedTarget as Element | null;
      if (button && !button.classList.contains("potion-board-cell") && previous?.closest("button") !== button) sound.playHover();
    },
  };

  useEffect(() => {
    if (status !== "result") {
      resultSoundRef.current = null;
      return;
    }
    const resultKey = winner !== null ? "winner" : "draw";
    if (resultSoundRef.current === resultKey) return;
    resultSoundRef.current = resultKey;
    sound.play(winner !== null ? "winJingle" : "drawSoft");
  }, [status, winner, sound.muted]);

  function activePlayerStates(count = playerCount) {
    return Array.from({ length: count }, (_, id) => ({ id, status: "active" as const }));
  }

  function getNextAlivePlayer(fromPlayer: PotionPlayer, states = players) {
    for (let offset = 1; offset <= states.length; offset += 1) {
      const candidate = states[(fromPlayer + offset) % states.length];
      if (candidate?.status === "active") return candidate.id;
    }
    return fromPlayer;
  }

  function beginPoisonSetup(activeStates = players) {
    const queue: Array<PotionPlayer | "teacher"> = mode === "versus"
      ? activeStates.filter((player) => player.status === "active").map((player) => player.id)
      : ["teacher"];
    setPoisons({ teacher: [] });
    setDraftPoisons([]);
    setPoisonSetupQueue(queue);
    setSetupPlayer(queue[0] ?? "teacher");
    setStatus("poisonSetup");
  }

  function startGame() {
    const nextBoard = createPotionBoard(category, boardSize);
    setBoard(nextBoard);
    setPoisons({ teacher: [] });
    setDraftPoisons([]);
    setUsedCells([]);
    setUsedCellOwners({});
    setEliminatedCellIds([]);
    setSelectedCellId(null);
    setLastSafeCellId(null);
    setLoser(null);
    setWinner(null);
    const nextPlayers = activePlayerStates();
    setPlayers(nextPlayers);
    setCurrentPlayer(0);
    if (mode === "random") {
      setPoisons((current) => ({ ...current, teacher: shuffle(nextBoard.map((cell) => cell.id)).slice(0, poisonCount) }));
      setStatus("play");
      return;
    }
    beginPoisonSetup(nextPlayers);
  }

  function toggleDraftPoison(cellId: string) {
    sound.play("poisonSelect");
    setDraftPoisons((current) => current.includes(cellId)
      ? current.filter((id) => id !== cellId)
      : current.length >= poisonCount ? current : [...current, cellId]);
  }

  function confirmPoisons() {
    if (!draftPoisons.length) return;
    sound.play("poisonConfirm");
    setPoisons((current) => ({ ...current, [setupPlayer]: draftPoisons }));
    const queueIndex = poisonSetupQueue.indexOf(setupPlayer);
    const nextSetupPlayer = poisonSetupQueue[queueIndex + 1];
    if (nextSetupPlayer !== undefined) {
      setSetupPlayer(nextSetupPlayer);
      setDraftPoisons([]);
      return;
    }
    setDraftPoisons([]);
    setStatus("play");
  }

  function chooseCell(cellId: string) {
    if (status !== "play" || usedCells.includes(cellId)) return;
    sound.play("cellSelect");
    if (mode === "classroom" && !instantReveal) {
      setSelectedCellId(cellId);
      setStatus("selected");
      return;
    }
    consumeCell(cellId);
  }

  function consumeCell(cellId: string) {
    const poisonList = mode === "versus"
      ? Object.entries(poisons).filter(([owner]) => owner !== String(currentPlayer)).flatMap(([, cells]) => cells)
      : poisons.teacher;
    if (poisonList.includes(cellId)) {
      const nextPlayers = players.map((player) => player.id === currentPlayer ? { ...player, status: "eliminated" as const } : player);
      const nextAlivePlayers = nextPlayers.filter((player) => player.status === "active");
      setSelectedCellId(cellId);
      setLoser(currentPlayer);
      setPlayers(nextPlayers);
      setEliminatedCellIds((cells) => [...cells, cellId]);
      setPoisons((current) => Object.fromEntries(Object.entries(current).map(([owner, cells]) => [owner, cells.filter((id) => id !== cellId)])));
      setWinner(nextAlivePlayers.length === 1 ? nextAlivePlayers[0].id : null);
      sound.stopBubbles();
      sound.play("poisonHit");
      sound.play("losePoof");
      setStatus("poison");
      return;
    }
    sound.play("cellSafe");
    setSelectedCellId(null);
    const nextUsed = [...usedCells, cellId];
    setUsedCells(nextUsed);
    setUsedCellOwners((current) => ({ ...current, [cellId]: currentPlayer }));
    setLastSafeCellId(cellId);
    if (nextUsed.length === board.length) {
      setStatus("result");
      return;
    }
    setStatus("safe");
  }

  function switchTurn() {
    sound.play("turnSwitch");
    setCurrentPlayer((player) => getNextAlivePlayer(player));
    setLastSafeCellId(null);
    setStatus("play");
  }

  function continueAfterPoison() {
    if (winner !== null) {
      setStatus("result");
      return;
    }
    const remainingPoisonCount = Object.values(poisons).flat().length;
    if (remainingPoisonCount === 0 && alivePlayers.length > 1) {
      beginPoisonSetup(players);
      return;
    }
    sound.play("turnSwitch");
    setCurrentPlayer(getNextAlivePlayer(currentPlayer));
    setSelectedCellId(null);
    setStatus("play");
  }

  function renderSoundToggle() {
    return <button className="potion-sound-toggle" onClick={() => sound.setMuted((value) => !value)} aria-label={sound.muted ? copy.soundOff : copy.soundOn} title={sound.muted ? copy.soundOff : copy.soundOn}>{sound.muted ? "🔇" : "🔊"}</button>;
  }

  function returnToSetup() {
    setExitConfirm(false);
    setRulesOpen(false);
    setStatus("setup");
  }

  function handleBackNavigation() {
    if (status === "setup") {
      onExit();
      return;
    }
    if (status === "result") {
      returnToSetup();
      return;
    }
    setExitConfirm(true);
  }

  function renderExitControl() {
    return <>
      <div className="potion-game-toolbar">
        <CartoonArrowButton direction="back" label={copy.exit} onClick={handleBackNavigation} className="potion-exit-button potion-icon-button" />
        <div className="potion-game-tools">
          <button className="game-rules-trigger" onClick={() => setRulesOpen(true)}>？ {uiCopy[uiLocale].rules}</button>
          {renderSoundToggle()}
        </div>
      </div>
      {rulesOpen && <PotionRulesModal uiLocale={uiLocale} onClose={() => setRulesOpen(false)} onStart={() => { setRulesOpen(false); if (status === "setup") startGame(); }} />}
      {exitConfirm && (
        <div className="potion-exit-confirm" role="dialog" aria-modal="true" aria-label={copy.exitPrompt}>
          <p>{copy.exitPrompt}</p>
          <div><button className="potion-secondary-button" onClick={() => setExitConfirm(false)}>{copy.continueGame}</button><button className="potion-start-button" onClick={returnToSetup}>{copy.endAndReturn}</button></div>
        </div>
      )}
    </>;
  }

  function renderBoard(setup = false) {
    return (
      <div className={`potion-board potion-board-${boardSize}`} role="grid" aria-label={labels[category]}>
        {board.map((cell) => {
          const used = usedCells.includes(cell.id);
          const eliminated = eliminatedCellIds.includes(cell.id);
          const draft = draftPoisons.includes(cell.id);
          const selected = selectedCellId === cell.id;
          const hit = status === "poison" && selectedCellId === cell.id;
          const owner = usedCellOwners[cell.id];
          const ownerTheme = owner === undefined ? "" : getPotionPlayerThemeClass(owner, playerCount);
          const unavailablePoisonCells = Object.entries(poisons).some(([ownerKey, cells]) => ownerKey !== String(setupPlayer) && cells.includes(cell.id));
          return (
            <button
              key={cell.id}
              role="gridcell"
              className={`potion-board-cell ${used ? "safe" : ""} ${used && playerCount > 4 ? "potion-cell-mixed" : ""} ${ownerTheme} ${draft ? "draft-poison" : ""} ${selected ? "selected" : ""} ${hit ? "poison" : ""} ${eliminated ? "eliminated" : ""}`}
              disabled={setup ? unavailablePoisonCells : used || eliminated || status !== "play"}
              onClick={() => setup ? toggleDraftPoison(cell.id) : chooseCell(cell.id)}
              onMouseEnter={() => sound.playHover()}
            >
              <span>{renderPinyinText(cell.label)}</span>
              {setup && draft && <CourseImage className="potion-cell-poison-indicator" src="/assets/games/pinyin-poison/poison-skull.png" alt="" />}
              {used && <i aria-label="safe">✓</i>}
              {(hit || eliminated) && <i aria-label="poison">☠</i>}
            </button>
          );
        })}
      </div>
    );
  }

  if (status === "setup") {
    return (
      <section className="pinyin-potion-game potion-setup" {...gameSoundProps}>
        {renderExitControl()}
        <div className="potion-setup-controls">
          <h3>{copy.title}</h3>
          <p className="potion-intro">{copy.instruction}</p>
          <div className="potion-segment" role="group" aria-label={copy.title}>
            {(["versus", "classroom", "random"] as PotionMode[]).map((item) => <button key={item} className={mode === item ? "active" : ""} onClick={() => { setMode(item); setInstantReveal(item === "random"); }}>{copy[item]}</button>)}
          </div>
          <label className="potion-control-label">{copy.category}<select value={category} onChange={(event) => setCategory(event.target.value as PotionContentCategory)}>{(Object.keys(labels) as PotionContentCategory[]).map((item) => <option key={item} value={item}>{labels[item]}</option>)}</select></label>
          <label className="potion-control-label">{copy.boardSize}<select value={boardSize} onChange={(event) => setBoardSize(event.target.value as PotionBoardSize)}>{(Object.keys(sizeLabels) as PotionBoardSize[]).map((item) => <option key={item} value={item}>{sizeLabels[item]}</option>)}</select></label>
          <div className="potion-count-row potion-player-count"><span>{copy.players}</span>{[2, 3, 4, 5].map((value) => <button key={value} className={playerCount === value ? "active" : ""} onClick={() => setPlayerCount(value)}>{value === 5 ? "5+" : value}</button>)}</div>
          {mode !== "versus" && <div className="potion-count-row"><span>{copy.poisons}</span>{[1, 2, 3].map((value) => <button key={value} className={poisonCount === value ? "active" : ""} onClick={() => setPoisonCount(value)}>{value}</button>)}</div>}
          {mode === "classroom" && <label className="potion-reveal-toggle"><input type="checkbox" checked={instantReveal} onChange={(event) => setInstantReveal(event.target.checked)} />{copy.reveal}</label>}
          <button className="potion-start-button" onClick={startGame}>{copy.start}</button>
        </div>
        <div className="potion-setup-art"><PotionCharacter status="setup" alt={copy.title} /><CourseImage className="potion-setup-cauldron" src="/assets/games/pinyin-poison/poison-cauldron.png" alt="" priority /></div>
      </section>
    );
  }

  if (status === "poisonSetup") {
    const setupLabel = setupPlayer === "teacher" ? copy.teacher : playerName(setupPlayer);
    return (
      <section className="pinyin-potion-game potion-board-game potion-poison-setup" {...gameSoundProps}>
        {renderExitControl()}
        <header className="potion-game-header"><div><span>{copy.title}</span><strong>{labels[category]}</strong></div><PotionCharacter status="poisonSetup" alt={copy.title} className="potion-poison-setup-witch" /></header>
        <div className="potion-board-instruction"><p><b>{setupLabel}</b> · {copy.choosePoison}</p><span>{draftPoisons.length} / {poisonCount}</span></div>
        {renderBoard(true)}
        <footer className="potion-action-row"><button className="potion-start-button potion-confirm-button" disabled={!draftPoisons.length} onClick={confirmPoisons}><CourseImage src="/assets/games/pinyin-poison/poison-bottle.png" alt="" />{copy.confirmPoison}</button></footer>
      </section>
    );
  }

  if (status === "result") {
    return (
      <section className={`pinyin-potion-game potion-result ${winner !== null ? "potion-result-poisoned" : "potion-result-draw"}`} {...gameSoundProps}>
        {renderExitControl()}
        <div className="potion-result-copy">
          {winner !== null && <CourseImage className="potion-result-trophy transparent-asset" src="/assets/games/pinyin-poison/trophy.png" alt="" priority />}
          <h3>{winner !== null ? `${playerName(winner)} ${copy.winner}` : copy.draw}</h3>
          <p>{winner !== null ? runtimeCopy.lastSurvivor : runtimeCopy.allSafe}</p>
          {winner !== null && loser !== null && <small>{runtimeCopy.eliminated}{players.filter((player) => player.status === "eliminated").map((player) => playerName(player.id)).join(" · ")}</small>}
          <div><button className="potion-start-button" onClick={startGame}>{copy.replay}</button><button className="potion-secondary-button" onClick={returnToSetup}>{copy.backToSetup}</button></div>
        </div>
        <div className="potion-result-art">
          {winner !== null && <CourseImage className="potion-result-cloud transparent-asset" src="/assets/games/pinyin-poison/poison-cloud.png" alt="" priority />}
          <PotionCharacter status="result" alt={copy.title} className={winner !== null ? "potion-result-witch-small" : ""} />
          <CourseImage className="potion-result-cauldron transparent-asset" src="/assets/games/pinyin-poison/poison-cauldron.png" alt="" priority />
          {!winner && <CourseImage className="potion-result-bottle transparent-asset" src="/assets/games/pinyin-poison/poison-bottle.png" alt="" />}
        </div>
      </section>
    );
  }

  return (
    <section className={`pinyin-potion-game potion-board-game potion-status-${status}`} {...gameSoundProps}>
      {renderExitControl()}
      <header className="potion-player-header">
        <div className="potion-player-list" data-player-count={playerCount}>
          {players.map((player) => <div key={player.id} className={`potion-player-badge ${getPotionPlayerThemeClass(player.id, playerCount)} ${currentPlayer === player.id ? "current" : ""} ${player.status === "eliminated" ? "eliminated" : ""}`}><i /><small>{playerName(player.id)}</small><strong>{player.status === "eliminated" ? runtimeCopy.out : currentPlayer === player.id ? copy.turn : copy.waiting}</strong></div>)}
        </div>
        <div className={`potion-turn-title ${getPotionPlayerThemeClass(currentPlayer, playerCount)}`}><span>{copy.title}</span><b>{currentName} · {copy.turn}</b></div>
      </header>
      <div className="potion-play-area">
        {renderBoard()}
        <aside className="potion-play-art"><PotionCharacter status="play" alt={copy.title} className="potion-play-witch" /><CourseImage className="potion-play-cauldron" src="/assets/games/pinyin-poison/poison-cauldron.png" alt="" /></aside>
        {status === "poison" && <div className="potion-poison-overlay" role="status"><CourseImage className="potion-poison-cloud" src="/assets/games/pinyin-poison/poison-cloud.png" alt="" priority /><CourseImage className="potion-poison-skull" src="/assets/games/pinyin-poison/poison-skull.png" alt="" priority /><strong>☠ {copy.poisoned}</strong></div>}
      </div>
      <footer className="potion-action-row">
        {status === "selected" && selectedCell && <><strong>{copy.selected} <b>{renderPinyinText(selectedCell.label)}</b></strong><button className="potion-secondary-button" onClick={() => selectedCell.audioText && onPlayPinyin(selectedCell.audioText)}>{copy.listen}</button><button className="potion-start-button" onClick={() => consumeCell(selectedCell.id)}>{copy.eat}</button></>}
        {status === "safe" && <><strong className="safe">{copy.safe}</strong><button className="potion-start-button" onClick={switchTurn}>{copy.nextTurn}</button></>}
        {status === "poison" && <><strong className="poison">☠ {playerName(loser ?? currentPlayer)} {copy.poisoned}</strong><button className="potion-start-button" onClick={continueAfterPoison}>{winner !== null ? copy.viewResult : copy.nextTurn}</button></>}
        {status === "play" && <span className="potion-board-hint">{labels[category]} · {usedCells.length} / {board.length}</span>}
      </footer>
    </section>
  );
}

function PotionCharacter({ status, alt, className = "" }: { status: PotionGameStatus; alt: string; className?: string }) {
  return (
    <CourseImage
      className={`potion-character potion-character-${status} transparent-asset ${className}`}
      src={pinyinPotionArtwork[status]}
      alt={alt}
      priority={status === "setup" || status === "result"}
    />
  );
}

function WordSandhiModule({
  type,
  language,
  locale,
  copy,
  slideCopy,
  stage,
  practiceIndex,
  answers,
  onPracticeIndexChange,
  onAnswer,
  onSpeak,
  onPlayPinyinSequence,
  onPlayTextAudio,
}: {
  type: "bu" | "yi";
  language: Language;
  locale: UiLocale;
  copy: (typeof toneSandhiUi)[Language];
  slideCopy: (typeof lessonSlideUi)[Language];
  stage: ToneSandhiStage;
  practiceIndex: number;
  answers: Record<string, number>;
  onPracticeIndexChange: (index: number) => void;
  onAnswer: (id: string, answer: number) => void;
  onSpeak: (text: string) => void;
  onPlayPinyinSequence: (pinyin: string) => void;
  onPlayTextAudio: (text: string) => void;
}) {
  if (type === "bu" && stage === "learn") {
    return (
      <BuSandhiLearnModule
        locale={locale}
        copy={copy}
        onSpeak={onSpeak}
      />
    );
  }

  if (type === "yi" && stage === "learn") {
    return (
      <YiSandhiLearnModule
        locale={locale}
        copy={copy}
        onPlayPinyinSequence={onPlayPinyinSequence}
      />
    );
  }

  const practiceItems = wordSandhiPractice[type];
  const activePractice = practiceItems[Math.min(practiceIndex, practiceItems.length - 1)];
  const selectedAnswer = answers[activePractice.id];
  const answered = selectedAnswer !== undefined;
  const correct = selectedAnswer === activePractice.correct;
  const writtenSyllables = activePractice.written.split(" ");
  const practiceAudioPath = manualRecordingPath(activePractice.audioText);

  return (
    <section className={`sandhi-word-topic sandhi-${type}-topic`}>
      {stage === "practice" && (
        <section className={`sandhi-word-practice ${answered ? (correct ? "correct" : "wrong") : ""}`}>
          <span>{practiceIndex + 1}/{practiceItems.length}</span>
          <div className="sandhi-practice-word">
            <strong>{activePractice.word}</strong>
            <span className="sandhi-practice-pinyin" data-pinyin-zoom={activePractice.written} data-pinyin-speech={activePractice.word} data-pinyin-audio={practiceAudioPath} role="button" tabIndex={0}>
              {writtenSyllables.map((syllable, index) => <span key={`${activePractice.id}-${syllable}`} className={index === activePractice.targetSyllableIndex ? "tone-to-judge" : ""}>{index === activePractice.targetSyllableIndex ? stripDisplayTone(syllable) : syllable}</span>)}
            </span>
            <button onClick={() => onPlayTextAudio(activePractice.audioText)} aria-label={`${copy.listen} ${activePractice.word}`}><img src="/icons/listen.png" alt="" /></button>
          </div>
          <div className="sandhi-word-choice-row">
            {activePractice.choices.map((choice, index) => {
              const choiceState = answered && selectedAnswer === index ? (correct ? "correct" : "wrong") : "";
              return <button key={choice} className={choiceState} onClick={() => onAnswer(activePractice.id, index)}>{choice}</button>;
            })}
          </div>
          <div className="sandhi-word-feedback sandhi-pronunciation-note" aria-live="polite">
            {answered ? (
              correct ? (
                <>
                  <strong>✓ {copy.actualSound}: {activePractice.choices[activePractice.correct]}</strong>
                  <small>{thirdTonePageCopy[locale].written}: {activePractice.written}</small>
                </>
              ) : copy.tryAgain
            ) : ""}
          </div>
          <LessonSlideNav index={practiceIndex} total={practiceItems.length} copy={slideCopy} onChange={onPracticeIndexChange} />
        </section>
      )}
    </section>
  );
}

const rewardChapterItems = {
  knowIntro: ["structure"],
  toneIntro: toneVowels.map((_, index) => String(index + 1)),
  neutralTone: neutralPracticePairs.flat().map((item) => item.id),
  toneSandhi: [
    ...thirdTonePracticeItems.map((item) => `third-${item.id}`),
    ...wordSandhiPractice.bu.map((item) => `bu-${item.id}`),
    ...wordSandhiPractice.yi.map((item) => `yi-${item.id}`),
  ],
  initials: initials.map((item) => `initial-${item}`),
  finals: [...new Set(Object.values(finalCategoryData).flat())].map((item) => `final-${item}`),
  overall: overallSyllables.map((item) => `overall-${item}`),
  spellLab: ["valid-syllable"],
  speak: speakingTopics.map((topic) => topic.key),
  rules: Object.keys(ruleChecks).map((id) => `rule-${id}`),
  loanwordListening: loanwordItems.map((item) => item.id),
  tongueTwisterReading: twisters.map((item) => String(item.id)),
  dailySpeaking: dailyDialoguePairs.flatMap((pair) => [`${pair.id}-listen`, `${pair.id}-reverse`]),
  selfIntroSpeaking: selfIntroductionLines.map((line) => line.zh),
  typingWriting: typingPool.map((item) => item.id),
} satisfies Partial<Record<LessonKind | PracticeKind, readonly string[]>>;

type RewardChapter = keyof typeof rewardChapterItems;

const legacyRewardChapters = ["initials", "finals", "overall", "rules"] as const;

const chapterRewardCopy = {
  zh: { total: "累计金币", progress: "章节进度", earned: "章节完成", saveError: "当前浏览器无法保存金币进度" },
  en: { total: "Total coins", progress: "Chapter progress", earned: "Chapter complete", saveError: "Coin progress could not be saved in this browser" },
  ko: { total: "누적 코인", progress: "단원 진행", earned: "단원 완료", saveError: "이 브라우저에서 코인 진행 상황을 저장할 수 없어요" },
  ja: { total: "累計コイン", progress: "単元の進捗", earned: "単元完了", saveError: "このブラウザーではコインの進捗を保存できません" },
  es: { total: "Monedas totales", progress: "Progreso del capítulo", earned: "Capítulo completado", saveError: "Este navegador no pudo guardar el progreso de las monedas" },
  fr: { total: "Total des pièces", progress: "Progression du chapitre", earned: "Chapitre terminé", saveError: "Ce navigateur n’a pas pu enregistrer la progression des pièces" },
} satisfies Record<UiLocale, Record<string, string>>;

export default function Home() {
  const [uiLocale, setUiLocale] = useState<UiLocale>("zh");
  const language = uiLocaleToContentLanguage(uiLocale);
  const runtimeCopy = runtimeUiCopy[uiLocale];
  const [section, setSection] = useState<Section>("learn");
  const [tabletCurriculumOpen, setTabletCurriculumOpen] = useState(false);
  const tabletCurriculumToggleRef = useRef<HTMLButtonElement | null>(null);
  const [pinyinZoom, setPinyinZoom] = useState<PinyinZoomState | null>(null);
  const [selectedRuleId, setSelectedRuleId] = useState<RuleDetail["id"]>("i-y");
  const [ruleQuestionIndexes, setRuleQuestionIndexes] = useState<Partial<Record<RuleId, number>>>({});
  const [ruleCheckResults, setRuleCheckResults] = useState<Partial<Record<RuleId, RuleCheckResult>>>({});
  const [focusedSyllable, setFocusedSyllable] = useState("ba");
  const [activeComparisonPinyin, setActiveComparisonPinyin] = useState("");
  const [isPresenting, setIsPresenting] = useState(false);
  const [presentationScale, setPresentationScale] = useState(100);
  const presentationRootRef = useRef<HTMLElement | null>(null);
  const [presentationLanguageMenuOpen, setPresentationLanguageMenuOpen] = useState(false);
  const presentationLanguageMenuRef = useRef<HTMLDivElement | null>(null);
  const [presentationNavigationMenuOpen, setPresentationNavigationMenuOpen] = useState(false);
  const presentationNavigationMenuRef = useRef<HTMLElement | null>(null);
  const [lesson, setLesson] = useState<LessonKind>("knowIntro");
  const [selectedCard, setSelectedCard] = useState("b");
  const [pronunciationMode, setPronunciationMode] = useState<PronunciationMode>(null);
  const [simpleFinalPronunciationMode, setSimpleFinalPronunciationMode] = useState<PronunciationMode>(null);
  const [selectedFinal, setSelectedFinal] = useState("a");
  const [selectedFinalCategory, setSelectedFinalCategory] = useState<FinalCategoryKey | null>(null);
  const [selectedOverall, setSelectedOverall] = useState("zhi");
  const [knowStep, setKnowStep] = useState<"hello" | "parts" | "combine">("hello");
  const [revealedKnowParts, setRevealedKnowParts] = useState<KnowPart[]>([]);
  const [activeKnowPart, setActiveKnowPart] = useState<KnowPart | null>(null);
  const [activeKnowAudioPart, setActiveKnowAudioPart] = useState<KnowPart | null>(null);
  const pinyinStructureStageRef = useRef<HTMLDivElement | null>(null);
  const pinyinStructureToneAnchorRef = useRef<HTMLSpanElement | null>(null);
  const [pinyinStructureToneAnchorX, setPinyinStructureToneAnchorX] = useState<number | null>(null);
  const [toneLesson, setToneLesson] = useState(1);
  const [toneAnimationKey, setToneAnimationKey] = useState(0);
  const [toneSequenceRunning, setToneSequenceRunning] = useState(false);
  const [neutralToneStage, setNeutralToneStage] = useState<NeutralToneStage>("meaning");
  const [neutralPracticeIndex, setNeutralPracticeIndex] = useState(0);
  const [neutralPracticeAnswers, setNeutralPracticeAnswers] = useState<Record<string, boolean>>({});
  const [toneSandhiTopic, setToneSandhiTopic] = useState<ToneSandhiTopic>("third");
  const [toneSandhiStage, setToneSandhiStage] = useState<ToneSandhiStage>("learn");
  const [thirdToneLearnIndex, setThirdToneLearnIndex] = useState(0);
  const [toneSandhiPracticeIndex, setToneSandhiPracticeIndex] = useState(0);
  const [toneSandhiAnswers, setToneSandhiAnswers] = useState<Record<string, number>>({});
  const toneSequenceTimers = useRef<number[]>([]);
  const toneMascotRef = useRef<SVGGElement | null>(null);
  const toneAnimationFrame = useRef<number | null>(null);
  const [selectedSpellInitial, setSelectedSpellInitial] = useState("");
  const [selectedSpellFinal, setSelectedSpellFinal] = useState("");
  const [selectedSpeakTopic, setSelectedSpeakTopic] = useState<SpeakTopicKey | null>(null);
  const [activeSpeakTab, setActiveSpeakTab] = useState<SpeakTab>("vocabulary");
  const [selectedSpeakWordIndices, setSelectedSpeakWordIndices] = useState<Partial<Record<SpeakTopicKey, number>>>({});
  const [selectedSpeakPatternIndices, setSelectedSpeakPatternIndices] = useState<Partial<Record<SpeakTopicKey, number>>>({});
  const [sayItPatternIndices, setSayItPatternIndices] = useState<Partial<Record<SpeakTopicKey, number>>>({});
  const [selectedSpeakSentenceIndices, setSelectedSpeakSentenceIndices] = useState<Partial<Record<SpeakTopicKey, number>>>({});
  const [activeSpeakSlotId, setActiveSpeakSlotId] = useState<string | null>(null);
  const [speakSlotValues, setSpeakSlotValues] = useState<Partial<Record<SpeakTopicKey, Record<string, string>>>>({});
  const [sayItSlotValues, setSayItSlotValues] = useState<Partial<Record<SpeakTopicKey, Record<string, string>>>>({});
  const [speakFamilyMembers, setSpeakFamilyMembers] = useState<SpeakFamilyMember[]>([]);
  const [sayItFamilyMembers, setSayItFamilyMembers] = useState<SpeakFamilyMember[]>([]);
  const [speakInputComposing, setSpeakInputComposing] = useState(false);
  const [speakAudioStatus, setSpeakAudioStatus] = useState("");
  const [speakCompleted, setSpeakCompleted] = useState<string[]>([]);
  const [recordingTarget, setRecordingTarget] = useState<SpeakRecordingTarget | null>(null);
  const [recordingUrl, setRecordingUrl] = useState("");
  const [recordingError, setRecordingError] = useState("");
  const [speakingScore, setSpeakingScore] = useState<SpeakingScore | null>(null);
  const [selfIntroIndex, setSelfIntroIndex] = useState(0);
  const [showSelfIntroAll, setShowSelfIntroAll] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);
  const recordingStreamRef = useRef<MediaStream | null>(null);
  const recordingChunksRef = useRef<Blob[]>([]);
  const recordingUrlRef = useRef("");
  const initialAudioRef = useRef<HTMLAudioElement | null>(null);
  const audioPlaybackRequestRef = useRef(0);
  const [audioUnavailablePinyin, setAudioUnavailablePinyin] = useState("");
  const mediaAudioCacheRef = useRef<Map<string, HTMLAudioElement>>(new Map());
  const mediaPreloadRef = useRef<Set<string>>(new Set());
  const [audioRetrySource, setAudioRetrySource] = useState("");
  const [, setAudioOverrideRevision] = useState(0);
  const [learnMarks, setLearnMarks] = useState<Record<string, Exclude<LearnMarkState, "none">>>({});
  const [chapterWallet, setChapterWallet] = useState<ChapterWallet>({});
  const [chapterAward, setChapterAward] = useState<{ chapter: RewardChapter; coins: number } | null>(null);
  const [chapterSaveError, setChapterSaveError] = useState(false);
  const chapterAwardTimer = useRef<number | null>(null);
  const chapterAudioContext = useRef<AudioContext | null>(null);
  const [expanded, setExpanded] = useState<Record<GroupKey, boolean>>({
    know: true,
    read: true,
    readSound: true,
    spell: true,
    speak: true,
    rules: true,
    syllableTable: true,
    practiceListen: true,
    practiceRead: true,
    practiceSpeak: true,
    practiceWrite: true,
    practicePlay: false,
  });
  const [practiceLesson, setPracticeLesson] = useState<PracticeKind>("loanwordListening");
  const [gameCategoryFilter, setGameCategoryFilter] = useState<GameCategoryId | "all">("all");
  const [openGameCategories, setOpenGameCategories] = useState<GameCategoryId[]>([]);
  const activeGame = GAME_REGISTRY.find((game) => game.route === practiceLesson);
  const [loanwordAudience, setLoanwordAudience] = useState<LoanwordAudience>("kids");
  const [loanwordMode, setLoanwordMode] = useState<LoanwordMode>("levels");
  const [loanwordLevel, setLoanwordLevel] = useState<LoanwordLevel>(1);
  const [loanwordQuestionOrder, setLoanwordQuestionOrder] = useState<string[]>(() => (
    shuffle(loanwordItems.filter((item) => item.levels.kids === 1).map((item) => item.id))
  ));
  const [loanwordOptionOrder, setLoanwordOptionOrder] = useState<string[]>(() => (
    shuffle(loanwordItems.filter((item) => item.levels.kids).map((item) => item.id)).slice(0, 4)
  ));
  const [loanwordQuestionIndex, setLoanwordQuestionIndex] = useState(0);
  const [loanwordSelectedId, setLoanwordSelectedId] = useState("");
  const [loanwordAnswered, setLoanwordAnswered] = useState(false);
  const [loanwordResultOpen, setLoanwordResultOpen] = useState(false);
  const [loanwordWrongAttempts, setLoanwordWrongAttempts] = useState(0);
  const [loanwordWrongFeedback, setLoanwordWrongFeedback] = useState(false);
  const [loanwordScore, setLoanwordScore] = useState(0);
  const [loanwordPlaying, setLoanwordPlaying] = useState(false);
  const [loanwordProgress, setLoanwordProgress] = useState(0);
  const loanwordAudioRef = useRef<HTMLAudioElement | null>(null);
  const [dailyPracticeIndex, setDailyPracticeIndex] = useState(0);
  const [dailyPracticePhase, setDailyPracticePhase] = useState<"listen" | "reverse">("listen");
  const [dailyPracticeSelectedId, setDailyPracticeSelectedId] = useState<string | null>(null);
  const [dailyPracticeCorrect, setDailyPracticeCorrect] = useState(false);
  const [dailyPracticeWrongId, setDailyPracticeWrongId] = useState<string | null>(null);
  const [dailyPracticeAudioStatus, setDailyPracticeAudioStatus] = useState("");
  const [showDailyPhrasesAll, setShowDailyPhrasesAll] = useState(false);
  const [twisterDifficulty, setTwisterDifficulty] = useState<TwisterDifficulty>("easy");
  const [selectedTwisterId, setSelectedTwisterId] = useState(1);
  const [twisterSpeed, setTwisterSpeed] = useState<TwisterSpeed>("slow");
  const [twisterTimerStatus, setTwisterTimerStatus] = useState<TwisterTimerStatus>("idle");
  const [twisterRemainingMs, setTwisterRemainingMs] = useState(0);
  const twisterTimerRef = useRef<number | null>(null);
  const twisterWarningSecondRef = useRef<number | null>(null);
  const twisterAudioContextRef = useRef<AudioContext | null>(null);
  const [typingPracticeType, setTypingPracticeType] = useState<TypingPracticeType>("word");
  const [typingWordIndex, setTypingWordIndex] = useState(0);
  const [typingSentenceIndex, setTypingSentenceIndex] = useState(0);
  const [typingMode, setTypingMode] = useState<TypingMode>("beginner");
  const [raceSettings, setRaceSettings] = useState<RaceSettings>();
  function openClassroomRace() {
    setRaceSettings((current) => ({
      nonce: (current?.nonce ?? 0) + 1,
      difficulty: typingMode,
      duration: typingTimerSeconds[typingTimerLevel],
      source: typingPracticeType,
    }));
  }
  const [typingStarted, setTypingStarted] = useState(false);
  const [typingRoundSize, setTypingRoundSize] = useState<TypingRoundSize>(10);
  const [typingRoundSeed, setTypingRoundSeed] = useState(0);
  const [typingTimerLevel, setTypingTimerLevel] = useState<TypingTimerLevel>("normal");
  const [typingToneSelections, setTypingToneSelections] = useState<Record<string, Record<number, number>>>({});
  const [typingSecondsLeft, setTypingSecondsLeft] = useState(typingTimerSeconds.normal);
  const [typingTimerRunning, setTypingTimerRunning] = useState(false);
  const [typingInput, setTypingInput] = useState("");
  const [typingResult, setTypingResult] = useState<TypingResult>("");
  const [typingRulesOpen, setTypingRulesOpen] = useState(false);
  const [typingRulesPreview, setTypingRulesPreview] = useState<TypingMode>("beginner");
  const [gridSize, setGridSize] = useState(3);
  const [gridMode, setGridMode] = useState<GridMode>("mixed");
  const [cells, setCells] = useState<number[]>([]);
  const [nextNumber, setNextNumber] = useState(1);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [errors, setErrors] = useState(0);
  const [history, setHistory] = useState<Array<{ size: number; seconds: number; errors: number; accuracy: number; date: string }>>([]);

  const t = uiCopy[uiLocale];
  const n = uiNavText[uiLocale];
  const totalCards = languagePack.initials.items.length + Object.values(languagePack.finals).reduce((sum, finals) => sum + finals.length, 0) + languagePack.specialReadings.length;
  const learnedIds = useMemo(() => Object.keys(learnMarks), [learnMarks]);
  const progressPct = Math.round((learnedIds.length / totalCards) * 100);
  const bestScores = useMemo(
    () => [...history].sort((a, b) => a.seconds - b.seconds || a.errors - b.errors).slice(0, 5),
    [history],
  );

  useEffect(() => {
    if (!activeGame) return;
    setExpanded((current) => current.practicePlay ? current : { ...current, practicePlay: true });
    setOpenGameCategories((current) => current.includes(activeGame.categoryId)
      ? current
      : [activeGame.categoryId]);
  }, [activeGame?.categoryId]);

  useLayoutEffect(() => {
    if (knowStep !== "parts") {
      setPinyinStructureToneAnchorX(null);
      return;
    }

    const stage = pinyinStructureStageRef.current;
    const anchor = pinyinStructureToneAnchorRef.current;
    if (!stage || !anchor) return;

    let frameId = 0;
    const updateToneAnchor = () => {
      window.cancelAnimationFrame(frameId);
      frameId = window.requestAnimationFrame(() => {
        const stageRect = stage.getBoundingClientRect();
        const anchorRect = anchor.getBoundingClientRect();
        if (stageRect.width === 0) return;

        // Use a ratio so the anchor remains correct when Presentation scales the page.
        const centerRatio = (anchorRect.left - stageRect.left + anchorRect.width / 2) / stageRect.width;
        setPinyinStructureToneAnchorX(stage.clientWidth * centerRatio);
      });
    };

    updateToneAnchor();
    const observer = new ResizeObserver(updateToneAnchor);
    observer.observe(stage);
    observer.observe(anchor);
    window.addEventListener("resize", updateToneAnchor);
    return () => {
      window.cancelAnimationFrame(frameId);
      observer.disconnect();
      window.removeEventListener("resize", updateToneAnchor);
    };
  }, [knowStep, isPresenting, presentationScale]);

  useEffect(() => {
    const profileLocale = window.localStorage.getItem("profile-preferred-locale");
    const savedLocale = window.localStorage.getItem("preferredLocale") ?? window.localStorage.getItem("pinyin-lang");
    const browserLocale = navigator.language.split("-")[0];
    const savedLearned = window.localStorage.getItem("pinyin-learned");
    const savedHistory = window.localStorage.getItem("pinyin-history");
    const savedSpeakCompleted = window.localStorage.getItem("pinyin-speak-completed");
    // A signed-in profile can populate profile-preferred-locale; until the
    // profile backend stores it, this keeps the priority deterministic.
    if (isUiLocale(profileLocale)) setUiLocale(profileLocale);
    else if (isUiLocale(savedLocale)) setUiLocale(savedLocale);
    else if (isUiLocale(browserLocale)) setUiLocale(browserLocale);
    else setUiLocale("en");
    if (savedLearned) {
      try { setLearnMarks(normalizeLearnMarks(JSON.parse(savedLearned))); } catch { setLearnMarks({}); }
    }
    if (savedHistory) setHistory(JSON.parse(savedHistory));
    if (savedSpeakCompleted) setSpeakCompleted(JSON.parse(savedSpeakCompleted));
    resetGrid(3);
    // Keep the first listening prompt and its choices generated from the same round.
    resetLoanwordChallenge("levels", "kids", 1);

  }, []);

  useEffect(() => {
    if (!pinyinZoom) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPinyinZoom(null);
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [pinyinZoom]);

  useEffect(() => {
    if (section === "practice" && practiceLesson === "tongueTwisterReading") return;
    if (twisterTimerRef.current !== null) {
      window.clearInterval(twisterTimerRef.current);
      twisterTimerRef.current = null;
    }
    setTwisterTimerStatus("idle");
    setTwisterRemainingMs(0);
  }, [section, practiceLesson]);

  useEffect(() => () => {
    if (twisterTimerRef.current !== null) window.clearInterval(twisterTimerRef.current);
    void twisterAudioContextRef.current?.close();
  }, []);

  useEffect(() => {
    window.localStorage.setItem("preferredLocale", uiLocale);
    // Preserve the legacy key for existing installs while migrating to the
    // locale name shared by the profile preference.
    window.localStorage.setItem("pinyin-lang", uiLocale);
  }, [uiLocale]);
  useEffect(() => {
    let active = true;
    let completed: string[] = [];
    try {
      completed = Object.keys(normalizeLearnMarks(JSON.parse(window.localStorage.getItem("pinyin-learned") ?? "{}")));
    } catch { /* A malformed or unavailable legacy preference does not affect the new wallet. */ }
    void updateChapterWallet((wallet) => ({
      wallet: legacyRewardChapters.reduce(
        (current, chapter) => awardCompletedChapter(current, chapter, rewardChapterItems[chapter], completed).wallet,
        wallet,
      ),
    })).then(({ wallet }) => {
      if (active) setChapterWallet(wallet);
    }).catch(() => {
      if (active) setChapterSaveError(true);
    });
    return () => {
      active = false;
      if (chapterAwardTimer.current !== null) window.clearTimeout(chapterAwardTimer.current);
      void chapterAudioContext.current?.close().catch(() => undefined);
      chapterAudioContext.current = null;
    };
  }, []);

  useEffect(() => window.localStorage.setItem("pinyin-learned", JSON.stringify(learnMarks)), [learnMarks]);
  useEffect(() => window.localStorage.setItem("pinyin-history", JSON.stringify(history)), [history]);
  useEffect(() => window.localStorage.setItem("pinyin-speak-completed", JSON.stringify(speakCompleted)), [speakCompleted]);

  useEffect(() => {
    const unsubscribe = subscribeToPinyinAudioOverrides(() => setAudioOverrideRevision((revision) => revision + 1));
    void refreshPinyinAudioOverrides();
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (lesson !== "spellLab") return;
    const entry = getSpellSyllable(selectedSpellInitial, selectedSpellFinal);
    if (entry?.status !== "common") return;
    const audioElements = syllableToneCards(entry.syllable)
      .map((tone) => pinyinRecordingPath(tone))
      .filter((source): source is string => Boolean(source))
      .map((source) => {
        const audio = new Audio(source);
        audio.preload = "auto";
        return audio;
      });

    return () => {
      audioElements.forEach((audio) => {
        audio.removeAttribute("src");
        audio.load();
      });
    };
  }, [lesson, selectedSpellInitial, selectedSpellFinal]);

  useEffect(() => {
    const selectedInitialIndex = languagePack.initials.items.indexOf(selectedCard);
    const nextInitial = languagePack.initials.items[(selectedInitialIndex + 1) % languagePack.initials.items.length];
    const imageSources = [
      ...(lesson === "toneIntro" ? ["/know/tone-eagle.png", "/know/tone-bird.png"] : []),
      lesson === "initials" ? (languagePack.initials.examples[nextInitial] ?? languagePack.initials.examples.b).image : undefined,
      ...(section === "practice" && practiceLesson === "loanwordListening"
        ? [0, 1, 2].map((offset) => {
          const id = loanwordQuestionOrder[(loanwordQuestionIndex + offset) % Math.max(loanwordQuestionOrder.length, 1)];
          return loanwordItems.find((item) => item.id === id)?.image;
        })
        : []),
    ].filter((source): source is string => Boolean(source));
    const audioSources = [
      lesson === "initials" ? initialRecordingPath(selectedCard) : undefined,
      ...(lesson === "toneIntro" ? toneVowels.map(toneRecordingPath) : []),
      ...(lesson === "finals" || lesson === "spellingSingle" || lesson === "spellingCompound"
        ? toneCards(selectedFinal).map(pinyinRecordingPath)
        : []),
      ...(section === "practice" && practiceLesson === "loanwordListening"
        ? [0, 1, 2].map((offset) => {
          const id = loanwordQuestionOrder[(loanwordQuestionIndex + offset) % Math.max(loanwordQuestionOrder.length, 1)];
          return loanwordItems.find((item) => item.id === id)?.audio;
        })
        : []),
    ].filter((source): source is string => Boolean(source));

    const timer = window.setTimeout(() => warmImageSources(imageSources, mediaPreloadRef.current, "low"), 180);
    audioSources.forEach((source) => {
      const key = `audio:${source}`;
      if (mediaPreloadRef.current.has(key)) return;
      mediaPreloadRef.current.add(key);
      const audio = new Audio(source);
      audio.preload = "auto";
      mediaAudioCacheRef.current.set(source, audio);
    });
    return () => window.clearTimeout(timer);
  }, [lesson, loanwordQuestionIndex, loanwordQuestionOrder, practiceLesson, section, selectedCard, selectedFinal]);

  useEffect(() => {
    const handleFullscreenChange = () => {
      if (!document.fullscreenElement) setIsPresenting(false);
    };
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
    };
  }, []);

  useEffect(() => {
    document.body.classList.toggle("presentation-open", isPresenting);
    if (!isPresenting) {
      setPresentationLanguageMenuOpen(false);
      setPresentationNavigationMenuOpen(false);
    }
    return () => document.body.classList.remove("presentation-open");
  }, [isPresenting]);

  useEffect(() => {
    if (!isPresenting) return;
    const handlePresentationEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      if (presentationNavigationMenuOpen) {
        setPresentationNavigationMenuOpen(false);
        return;
      }
      if (presentationLanguageMenuOpen) {
        setPresentationLanguageMenuOpen(false);
        return;
      }
      if (document.fullscreenElement) {
        void document.exitFullscreen().catch(() => setIsPresenting(false));
      } else {
        setIsPresenting(false);
      }
    };
    const closePresentationLanguageMenu = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!presentationLanguageMenuRef.current?.contains(target)) setPresentationLanguageMenuOpen(false);
      const navigationTarget = target instanceof Element
        && target.closest(".classroom-presentation-section-menu, .classroom-presentation-navigation-drawer");
      if (!navigationTarget) setPresentationNavigationMenuOpen(false);
    };
    window.addEventListener("keydown", handlePresentationEscape, true);
    window.addEventListener("pointerdown", closePresentationLanguageMenu);
    return () => {
      window.removeEventListener("keydown", handlePresentationEscape, true);
      window.removeEventListener("pointerdown", closePresentationLanguageMenu);
    };
  }, [isPresenting, presentationLanguageMenuOpen, presentationNavigationMenuOpen]);

  async function togglePresentation() {
    if (isPresenting) {
      if (document.fullscreenElement) {
        await document.exitFullscreen().catch(() => setIsPresenting(false));
      } else {
        setIsPresenting(false);
      }
      return;
    }

    flushSync(() => {
      setPresentationScale(100);
      setIsPresenting(true);
    });
    const root = presentationRootRef.current;
    if (!root) return;

    try {
      await root.requestFullscreen?.();
    } catch {
      // The portal remains a full-window classroom layout when the browser blocks fullscreen.
    }
  }

  function adjustPresentationScale(delta: -10 | 10) {
    setPresentationScale((current) => Math.min(130, Math.max(90, current + delta)));
  }

  function presentationNavigationNeedsLeaveConfirmation(next?: PresentationNavigationItem | PresentationSection) {
    if (section !== "practice" || !activeGame) return false;
    if (typeof next === "string") return next !== "practice";
    return next?.section !== "practice" || next.practice !== practiceLesson;
  }

  function confirmPresentationNavigation(next?: PresentationNavigationItem | PresentationSection) {
    return !presentationNavigationNeedsLeaveConfirmation(next)
      || window.confirm(presentationLabels.leaveGame);
  }

  function switchPresentationSection(nextSection: PresentationSection) {
    if (nextSection === section) return;
    if (!confirmPresentationNavigation(nextSection)) return;
    stopRecordedAudio();
    setPresentationNavigationMenuOpen(false);
    setSection(nextSection);
  }

  function selectPresentationNavigationItem(item: PresentationNavigationItem) {
    if (item.section === section
      && (item.section === "learn" ? item.lesson === lesson : item.practice === practiceLesson)) {
      setPresentationNavigationMenuOpen(false);
      return;
    }
    if (!confirmPresentationNavigation(item)) return;
    stopRecordedAudio();
    setPresentationNavigationMenuOpen(false);
    if (item.section !== section) setSection(item.section);
    if (item.lesson) chooseLesson(item.lesson);
    if (item.practice) choosePractice(item.practice);
  }

  function returnPresentationToParent() {
    if (section === "learn" && lesson === "knowIntro" && knowStep !== "hello") {
      setKnowStep("hello");
      setRevealedKnowParts([]);
      return;
    }
    if (section === "learn" && lesson === "finals" && selectedFinalCategory) {
      setSelectedFinalCategory(null);
      return;
    }
    if (section === "learn" && lesson === "speak" && selectedSpeakTopic) {
      stopSpeakingRecording();
      clearSpeakingRecording();
      setSelectedSpeakTopic(null);
      return;
    }

    const current = presentationNavigationRegistry.find((item) => (
      item.section === section && (item.lesson === lesson || item.practice === practiceLesson)
    ));
    if (!current?.parentId) return;
    const parent = presentationNavigationRegistry.find((item) => item.id === current.parentId);
    if (parent) selectPresentationNavigationItem(parent);
  }

  function returnPresentationHome() {
    setPresentationNavigationMenuOpen(false);
    if (section === "learn" && lesson === "knowIntro" && knowStep === "hello") return;
    const home = presentationNavigationRegistry.find((item) => item.id === "learn:knowIntro");
    if (!home || !confirmPresentationNavigation(home)) return;
    stopRecordedAudio();
    setSection("learn");
    chooseLesson("knowIntro");
  }

  function changePresentationContent(direction: -1 | 1) {
    const current = presentationNavigationRegistry.find((item) => (
      item.section === section && (item.lesson === lesson || item.practice === practiceLesson)
    ));
    if (!current) return;
    const sequence = presentationNavigationRegistry.filter((item) => (
      item.section === current.section && item.menuGroupId === current.menuGroupId
    ));
    const currentIndex = sequence.findIndex((item) => item.id === current.id);
    const nextIndex = currentIndex + direction;
    if (nextIndex < 0 || nextIndex >= sequence.length) return;
    selectPresentationNavigationItem(sequence[nextIndex]);
  }

  function openPinyinZoom(display: string, speech = display, showTones = false, audio?: string, speakWhenAudioMissing = false) {
    const normalizedDisplay = display.trim();
    if (!normalizedDisplay) return;
    setPinyinZoom({
      display: normalizedDisplay,
      speech: speech.trim() || normalizedDisplay,
      tones: showTones ? syllableToneCards(normalizedDisplay) : undefined,
      audio: audio ?? pinyinRecordingPath(normalizedDisplay),
      speakWhenAudioMissing,
    });
  }

  function playPinyinInteraction(display: string, speech = display, audio?: string, isComparison = false) {
    const normalizedDisplay = display.trim();
    if (!normalizedDisplay) return;
    if (isComparison) setActiveComparisonPinyin(normalizedDisplay);
    if (audio) {
      playRecordedAudio(audio);
      return;
    }
    playPinyinAudio(normalizedDisplay, speech.trim() || normalizedDisplay);
  }

  function selectInitialCard(initial: string) {
    warmImageSources([(languagePack.initials.examples[initial] ?? languagePack.initials.examples.b).image], mediaPreloadRef.current, "high");
    setSelectedCard(initial);
    setPronunciationMode(null);
  }

  function selectFinalForStudy(final: string) {
    setSelectedFinal(final);
    setSimpleFinalPronunciationMode(null);
  }

  function playFinalAudio(final: string) {
    const source = finalRecordingPath(final);
    setAudioRetrySource(source ? "" : final);
    if (source) playRecordedAudio(source);
  }

  function selectOverallSyllable(syllable: string) {
    setSelectedOverall(syllable);
  }

  function focusSyllableInTable(syllable: string) {
    setFocusedSyllable(syllable);
    playSyllableTableAudio(syllable);
  }

  function playSyllableTableAudio(syllable: string) {
    setAudioUnavailablePinyin("");
    if (!playPinyinAudio(syllable)) setAudioUnavailablePinyin(syllable);
  }

  function stopRecordedAudio() {
    audioPlaybackRequestRef.current += 1;
    if (!initialAudioRef.current) return;
    initialAudioRef.current.pause();
    initialAudioRef.current.currentTime = 0;
  }

  function playRecordedAudio(source: string) {
    if (typeof window === "undefined") return;
    const requestId = audioPlaybackRequestRef.current + 1;
    audioPlaybackRequestRef.current = requestId;
    if (initialAudioRef.current) {
      initialAudioRef.current.pause();
      initialAudioRef.current.currentTime = 0;
    }
    const audio = mediaAudioCacheRef.current.get(source) ?? new Audio(source);
    audio.preload = "auto";
    mediaAudioCacheRef.current.set(source, audio);
    audio.onerror = () => {
      if (audioPlaybackRequestRef.current === requestId && initialAudioRef.current === audio) setAudioRetrySource(source);
    };
    audio.oncanplay = () => {
      if (audioPlaybackRequestRef.current === requestId && initialAudioRef.current === audio) setAudioRetrySource("");
    };
    initialAudioRef.current = audio;
    audio.currentTime = 0;
    void audio.play().catch(() => undefined);
  }

  function playRecordedSequence(sources: string[]) {
    if (!sources.length || typeof window === "undefined") return false;

    let index = 0;
    const playNext = () => {
      const source = sources[index];
      const audio = mediaAudioCacheRef.current.get(source) ?? new Audio(source);
      audio.preload = "auto";
      mediaAudioCacheRef.current.set(source, audio);
      audio.onerror = () => setAudioRetrySource(source);
      initialAudioRef.current = audio;
      audio.addEventListener("ended", () => {
        index += 1;
        if (index < sources.length) playNext();
      }, { once: true });
      void audio.play().catch(() => undefined);
    };
    initialAudioRef.current?.pause();
    playNext();
    return true;
  }

  function recordingSourcesForText(text: string, pinyin = "") {
    const directRecording = manualRecordingPath(text);
    if (directRecording) return [directRecording];
    const syllables = pinyin.split(/\s+/u).filter(Boolean);
    const sources = syllables
      .map((syllable) => pinyinRecordingPath(syllable) ?? finalRecordingPath(syllable))
      .filter((source): source is string => Boolean(source));
    return sources.length === syllables.length ? sources : [];
  }

  function playTextAudio(text: string, pinyin = "") {
    return playRecordedSequence(recordingSourcesForText(text, pinyin));
  }

  function playPinyinSequence(pinyin: string) {
    return playRecordedSequence(recordingSourcesForText("", pinyin));
  }

  function playInitialAudio(initial: string) {
    const source = initialRecordingPath(initial);
    setAudioRetrySource(source ? "" : initial);
    if (source) playRecordedAudio(source);
  }

  function playInitialExampleAudio(initial: string) {
    const sources = initialExampleRecordingSources(initial);
    const example = initialExamples[initial];
    setAudioRetrySource(sources.length ? "" : example?.word ?? initial);
    if (sources.length) playRecordedSequence(sources);
  }

  function playPinyinAudio(pinyin: string, _fallbackSpeech = pinyin) {
    const recording = pinyinRecordingPath(pinyin);
    if (recording) {
      setAudioRetrySource("");
      playRecordedAudio(recording);
      return true;
    }
    console.warn(`[pinyin-audio] Missing recording for ${pinyin}`);
    return false;
  }

  function neutralDongxiAudioSource(kind: keyof typeof neutralDongxiExamples) {
    const example = neutralDongxiExamples[kind];
    return getPinyinAudioUrl(example.audioKey, example.audioSrc);
  }

  function playNeutralDongxiAudio(kind: keyof typeof neutralDongxiExamples) {
    const source = neutralDongxiAudioSource(kind);
    setAudioRetrySource(source ? "" : neutralDongxiExamples[kind].audioKey);
    if (source) playRecordedAudio(source);
  }

  function playRoadTripAudio(value: string) {
    const source = initials.includes(value)
      ? initialRecordingPath(value)
      : pinyinRecordingPath(value) ?? finalRecordingPath(value);
    setAudioRetrySource(source ? "" : value);
    if (source) playRecordedAudio(source);
  }

  function playPinyinTone(tone: string) {
    const recording = toneRecordingPath(tone);
    if (recording) {
      playRecordedAudio(recording);
      return;
    }
    console.warn(`[pinyin-audio] Missing recording for ${tone}`);
  }

  function playPinyinZoomAudio() {
    if (pinyinZoom?.audio) {
      playRecordedAudio(pinyinZoom.audio);
      return;
    }
    if (pinyinZoom?.speakWhenAudioMissing) {
      speak(pinyinZoom.speech);
      return;
    }
    if (pinyinZoom) console.warn(`[pinyin-audio] Missing recording for ${pinyinZoom.display}`);
  }

  function clearTwisterTimer() {
    if (twisterTimerRef.current !== null) {
      window.clearInterval(twisterTimerRef.current);
      twisterTimerRef.current = null;
    }
  }

  function resetTwisterTimer() {
    clearTwisterTimer();
    twisterWarningSecondRef.current = null;
    setTwisterTimerStatus("idle");
    setTwisterRemainingMs(0);
  }

  function prepareTwisterAudio() {
    const AudioContextClass = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return null;
    if (!twisterAudioContextRef.current) twisterAudioContextRef.current = new AudioContextClass();
    if (twisterAudioContextRef.current.state === "suspended") void twisterAudioContextRef.current.resume();
    return twisterAudioContextRef.current;
  }

  function playTwisterBeep(frequency: number, duration = 0.13, volume = 0.13) {
    const context = prepareTwisterAudio();
    if (!context) return;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(frequency, context.currentTime);
    gain.gain.setValueAtTime(0.0001, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(volume, context.currentTime + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + duration);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start();
    oscillator.stop(context.currentTime + duration + 0.02);
  }

  function playTwisterWarning(second: number) {
    playTwisterBeep(760 + (3 - second) * 130);
  }

  function playTwisterFinishSound() {
    const context = prepareTwisterAudio();
    if (!context) return;
    [880, 660].forEach((frequency, index) => {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const startsAt = context.currentTime + index * 0.16;
      oscillator.type = "triangle";
      oscillator.frequency.setValueAtTime(frequency, startsAt);
      gain.gain.setValueAtTime(0.0001, startsAt);
      gain.gain.exponentialRampToValueAtTime(0.16, startsAt + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, startsAt + 0.32);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start(startsAt);
      oscillator.stop(startsAt + 0.35);
    });
  }

  function chooseTwisterDifficulty(difficulty: TwisterDifficulty) {
    const firstItem = twisters.find((item) => item.difficulty === difficulty) ?? twisters[0];
    resetTwisterTimer();
    setTwisterDifficulty(difficulty);
    setSelectedTwisterId(firstItem.id);
  }

  function chooseTwister(id: number) {
    resetTwisterTimer();
    setSelectedTwisterId(id);
  }

  function chooseTwisterSpeed(speed: TwisterSpeed) {
    resetTwisterTimer();
    setTwisterSpeed(speed);
  }

  function runTwisterTimer(durationMs: number, resetWarning = true) {
    const endsAt = Date.now() + durationMs;
    clearTwisterTimer();
    prepareTwisterAudio();
    if (resetWarning) twisterWarningSecondRef.current = null;
    setTwisterRemainingMs(durationMs);
    setTwisterTimerStatus("running");
    prepareChapterSound();
    twisterTimerRef.current = window.setInterval(() => {
      const remaining = Math.max(0, endsAt - Date.now());
      const warningSecond = Math.ceil(remaining / 1000);
      setTwisterRemainingMs(remaining);
      if (warningSecond > 0 && warningSecond <= 3 && twisterWarningSecondRef.current !== warningSecond) {
        twisterWarningSecondRef.current = warningSecond;
        playTwisterWarning(warningSecond);
      }
      if (remaining === 0) {
        clearTwisterTimer();
        setTwisterTimerStatus("done");
        playTwisterFinishSound();
        completeChapterItem("tongueTwisterReading", String(selectedTwisterId));
      }
    }, 100);
  }

  function toggleTwisterTimer() {
    if (twisterTimerStatus === "running") {
      clearTwisterTimer();
      setTwisterTimerStatus("paused");
      return;
    }
    if (twisterTimerStatus === "paused") {
      runTwisterTimer(twisterRemainingMs, false);
      return;
    }
    const item = twisters.find((entry) => entry.id === selectedTwisterId) ?? twisters[0];
    runTwisterTimer(item.seconds[twisterSpeed] * 1000);
  }

  function restartTwisterTimer() {
    const item = twisters.find((entry) => entry.id === selectedTwisterId) ?? twisters[0];
    runTwisterTimer(item.seconds[twisterSpeed] * 1000);
  }

  function handlePinyinClick(event: React.MouseEvent<HTMLElement>) {
    const trigger = (event.target as Element).closest<HTMLElement>("[data-pinyin-zoom]");
    if (!trigger || !event.currentTarget.contains(trigger)) return;
    const parentButton = trigger.closest("button");
    if (parentButton && parentButton !== trigger && !parentButton.hasAttribute("data-pinyin-zoom")) return;
    const display = trigger.dataset.pinyinZoom || trigger.textContent || "";
    const speech = trigger.dataset.pinyinSpeech || trigger.dataset.pinyinZoom || trigger.textContent || "";
    if (trigger.dataset.pinyinInteraction === "zoom") {
      openPinyinZoom(
        display,
        speech,
        trigger.dataset.pinyinTones === "true",
        trigger.dataset.pinyinAudio,
        trigger.dataset.pinyinSpeakWhenAudioMissing === "true",
      );
      return;
    }
    playPinyinInteraction(display, speech, trigger.dataset.pinyinAudio, trigger.dataset.pinyinInteraction === "compare");
  }

  function handlePinyinKeyDown(event: React.KeyboardEvent<HTMLElement>) {
    if (event.key !== "Enter" && event.key !== " ") return;
    const trigger = (event.target as Element).closest<HTMLElement>("[data-pinyin-zoom]");
    if (!trigger || !event.currentTarget.contains(trigger)) return;
    const parentButton = trigger.closest("button");
    if (parentButton && parentButton !== trigger && !parentButton.hasAttribute("data-pinyin-zoom")) return;
    event.preventDefault();
    const display = trigger.dataset.pinyinZoom || trigger.textContent || "";
    const speech = trigger.dataset.pinyinSpeech || trigger.dataset.pinyinZoom || trigger.textContent || "";
    if (trigger.dataset.pinyinInteraction === "zoom") {
      openPinyinZoom(
        display,
        speech,
        trigger.dataset.pinyinTones === "true",
        trigger.dataset.pinyinAudio,
        trigger.dataset.pinyinSpeakWhenAudioMissing === "true",
      );
      return;
    }
    playPinyinInteraction(display, speech, trigger.dataset.pinyinAudio, trigger.dataset.pinyinInteraction === "compare");
  }

  useEffect(() => () => {
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
    recordingStreamRef.current?.getTracks().forEach((track) => track.stop());
    if (recordingUrlRef.current) URL.revokeObjectURL(recordingUrlRef.current);
    initialAudioRef.current?.pause();
  }, []);

  useEffect(() => {
    if (!startedAt) return;
    const timer = window.setInterval(() => setElapsed((Date.now() - startedAt) / 1000), 120);
    return () => window.clearInterval(timer);
  }, [startedAt]);

  useEffect(() => {
    if (lesson !== "knowIntro" || knowStep !== "parts") return;
    setRevealedKnowParts([]);
    const sequence: Array<[number, KnowPart[]]> = [
      [320, ["initial"]],
      [1040, ["initial", "final"]],
      [1760, ["initial", "final", "tone"]],
    ];
    const timers = sequence.map(([delay, parts]) => (
      window.setTimeout(() => {
        setRevealedKnowParts(parts);
      }, delay)
    ));
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [lesson, knowStep]);

  useEffect(() => () => {
    toneSequenceTimers.current.forEach((timer) => window.clearTimeout(timer));
  }, []);

  useEffect(() => {
    if (lesson !== "toneIntro") return;
    if (toneAnimationFrame.current !== null) window.cancelAnimationFrame(toneAnimationFrame.current);

    const duration = toneDurations[toneLesson - 1];
    const startedAt = window.performance.now();
    const drawFrame = (now: number) => {
      const progress = Math.min(1, (now - startedAt) / duration);
      const position = tonePointAt(toneLesson, progress);
      const nextPosition = tonePointAt(toneLesson, Math.min(1, progress + 0.002));
      const angle = Math.atan2(nextPosition.y - position.y, nextPosition.x - position.x) * 180 / Math.PI;
      toneMascotRef.current?.setAttribute(
        "transform",
        `translate(${position.x.toFixed(2)} ${position.y.toFixed(2)}) rotate(${angle.toFixed(2)})`,
      );
      if (progress < 1) toneAnimationFrame.current = window.requestAnimationFrame(drawFrame);
    };

    toneAnimationFrame.current = window.requestAnimationFrame(drawFrame);
    return () => {
      if (toneAnimationFrame.current !== null) window.cancelAnimationFrame(toneAnimationFrame.current);
    };
  }, [lesson, toneLesson, toneAnimationKey]);

  function stopToneSequence() {
    toneSequenceTimers.current.forEach((timer) => window.clearTimeout(timer));
    toneSequenceTimers.current = [];
    setToneSequenceRunning(false);
  }

  function selectTone(nextTone: number) {
    stopToneSequence();
    setToneLesson(nextTone);
    setToneAnimationKey((value) => value + 1);
    playPinyinTone(toneVowels[nextTone - 1]);
    completeChapterItem("toneIntro", String(nextTone));
  }

  function playToneSequence() {
    stopToneSequence();
    setToneSequenceRunning(true);
    prepareChapterSound();
    let delay = 0;
    toneDurations.forEach((duration, index) => {
      const timer = window.setTimeout(() => {
        setToneLesson(index + 1);
        setToneAnimationKey((value) => value + 1);
        playPinyinTone(toneVowels[index]);
      }, delay);
      toneSequenceTimers.current.push(timer);
      delay += duration + 420;
    });
    const finishTimer = window.setTimeout(() => {
      toneSequenceTimers.current = [];
      setToneSequenceRunning(false);
      completeChapterItems("toneIntro", rewardChapterItems.toneIntro);
    }, delay);
    toneSequenceTimers.current.push(finishTimer);
  }

  function toggleGroup(key: GroupKey) {
    setExpanded((value) => ({ ...value, [key]: !value[key] }));
  }

  function closeTabletCurriculum() {
    if (!tabletCurriculumOpen) return;
    setTabletCurriculumOpen(false);
    tabletCurriculumToggleRef.current?.focus({ preventScroll: true });
  }

  function chooseGameOverview(category: GameCategoryId | "all" = "all") {
    setGameCategoryFilter(category);
    setPracticeLesson("playGameList");
    setExpanded((value) => ({ ...value, practicePlay: true }));
  }

  function toggleGamesMenu() {
    const opensGames = !expanded.practicePlay;
    setExpanded((value) => ({ ...value, practicePlay: !value.practicePlay }));
    if (opensGames && !activeGame) chooseGameOverview("all");
  }

  function toggleGameCategory(category: GameCategoryId) {
    setGameCategoryFilter(category);
    setOpenGameCategories((current) => current.includes(category)
      ? current.filter((item) => item !== category)
      : [...current, category]);
  }

  function chooseGame(game: GameRegistryItem) {
    setGameCategoryFilter(game.categoryId);
    setExpanded((value) => ({ ...value, practicePlay: true }));
    setOpenGameCategories([game.categoryId]);
    choosePractice(game.route);
  }

  function returnToDefaultHome() {
    setSection("learn");
    chooseLesson("knowIntro");
  }

  function getLearnMarkState(id: string): LearnMarkState {
    return learnMarks[id] ?? "none";
  }

  function renderLearnMarkButton(id: string) {
    const markState = getLearnMarkState(id);
    return (
      <button
        type="button"
        className={`icon-action learned-action mark-${markState}`}
        onClick={() => markLearned(id)}
        aria-label={markState === "none" ? t.learned : t.completed}
        title={markState === "hard" ? t.completed : t.learned}
      >
        <img src="/icons/check.png" alt="" />
      </button>
    );
  }

  function markLearned(id: string) {
    const currentState = getLearnMarkState(id);
    const nextState: LearnMarkState = currentState === "none" ? "done" : currentState === "done" ? "hard" : "none";
    setLearnMarks((prev) => {
      if (nextState === "none") {
        const { [id]: _, ...remaining } = prev;
        return remaining;
      }
      return { ...prev, [id]: nextState };
    });
    if (nextState !== "none") {
      if (id.startsWith("initial-")) completeChapterItem("initials", id);
      if (id.startsWith("final-")) completeChapterItem("finals", id);
      if (id.startsWith("overall-")) completeChapterItem("overall", id);
    }
  }

  function prepareChapterSound() {
    // Unlock audio while the learner's click is active, before the storage transaction settles.
    chapterAudioContext.current ??= openCoinAudioContext();
  }

  function completeChapterItems(chapter: RewardChapter, items: readonly string[]) {
    prepareChapterSound();
    void updateChapterWallet((wallet) => awardCompletedChapter(wallet, chapter, rewardChapterItems[chapter], items))
      .then(({ wallet, coins }) => {
        setChapterWallet(wallet);
        setChapterSaveError(false);
        if (coins === 0) return;
        setChapterAward({ chapter, coins });
        if (chapterAwardTimer.current !== null) window.clearTimeout(chapterAwardTimer.current);
        chapterAwardTimer.current = window.setTimeout(() => setChapterAward(null), 1800);
        playCoinSound(chapterAudioContext.current);
      })
      .catch(() => setChapterSaveError(true));
  }

  function completeChapterItem(chapter: RewardChapter, item: string) {
    completeChapterItems(chapter, [item]);
  }

  function renderChapterItemButton(chapter: RewardChapter, item: string) {
    const completed = chapterWallet[chapter]?.completed.includes(item) ?? false;
    return (
      <button type="button" className="chapter-item-complete" disabled={completed} onClick={() => completeChapterItem(chapter, item)}>
        {completed ? t.completed : t.learned}
      </button>
    );
  }

  function answerWordSandhi(type: "bu" | "yi", id: string, answer: number) {
    setToneSandhiAnswers((answers) => ({ ...answers, [id]: answer }));
    const item = wordSandhiPractice[type].find((candidate) => candidate.id === id);
    if (item?.correct === answer) completeChapterItem("toneSandhi", `${type}-${id}`);
  }

  function activateRule(ruleId: RuleId) {
    setSelectedRuleId(ruleId);
    setRuleQuestionIndexes((previous) => (
      previous[ruleId] === undefined
        ? { ...previous, [ruleId]: Math.floor(Math.random() * ruleChecks[ruleId].length) }
        : previous
    ));
  }

  function answerRuleCheck(ruleId: RuleId, answer: string) {
    const questionIndex = ruleQuestionIndexes[ruleId] ?? 0;
    const question = ruleChecks[ruleId][questionIndex];
    const correct = question.correct === answer;
    setRuleCheckResults((previous) => ({ ...previous, [ruleId]: { answer, correct } }));

    if (!correct) return;
    if (getLearnMarkState(`rule-${ruleId}`) === "none") markLearned(`rule-${ruleId}`);
    completeChapterItem("rules", `rule-${ruleId}`);
    const recording = pinyinRecordingPath(question.correct);
    if (recording) playRecordedAudio(recording);
  }

  function showAnotherRuleQuestion(ruleId: RuleId) {
    const questionCount = ruleChecks[ruleId].length;
    setRuleQuestionIndexes((previous) => {
      const current = previous[ruleId] ?? 0;
      const next = questionCount <= 1 ? current : (current + 1 + Math.floor(Math.random() * (questionCount - 1))) % questionCount;
      return { ...previous, [ruleId]: next };
    });
    setRuleCheckResults((previous) => {
      const { [ruleId]: _cleared, ...remaining } = previous;
      return remaining;
    });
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
      setHistory((prev) => [{ size: gridSize, seconds: Number(seconds.toFixed(2)), errors, accuracy, date: new Date().toLocaleString() }, ...prev].slice(0, 12));
      setStartedAt(null);
      setElapsed(seconds);
      return;
    }
    speak(numberWords[next - 1]?.[1] ?? String(next));
  }

  function lessonMenuText(lessonName: string, fallback: string) {
    const labels: Record<string, string> = {
      initials: n.initials,
      finals: n.finals,
      overall: n.overall,
      neutralTone: n.neutralTone,
      toneSandhi: n.toneSandhi,
      spellingSingle: n.spellingSingle,
      spellingCompound: n.spellingCompound,
      syllableChart: t.syllableTable,
      knowIntro: n.knowIntro,
      toneIntro: n.toneIntro,
      rules: t.rules,
    };
    return labels[lessonName] ?? fallback;
  }

  function practiceItemText(item: PracticeKind) {
    return uiTable(practiceUi, uiLocale, "practice").labels[item];
  }

  function resetDailyPractice(index = 0, phase: "listen" | "reverse" = "listen") {
    setDailyPracticeIndex(index);
    setDailyPracticePhase(phase);
    setDailyPracticeSelectedId(null);
    setDailyPracticeCorrect(false);
    setDailyPracticeWrongId(null);
    setDailyPracticeAudioStatus("");
    stopSpeakingRecording();
    clearSpeakingRecording();
  }

  function playDailyDialogueAudio(phrases: DailyDialoguePhrase[]) {
    const sources = phrases.flatMap((phrase) => recordingSourcesForText(phrase.zh, phrase.audioPinyin));
    if (!sources.length) {
      setDailyPracticeAudioStatus(runtimeCopy.audioUnavailable);
      return;
    }
    setDailyPracticeAudioStatus("");
    playRecordedSequence(sources);
  }

  function chooseDailyPracticeAnswer(pair: DailyDialoguePair, phraseId: string) {
    if (dailyPracticeCorrect) return;
    const validIds = dailyPracticePhase === "listen" ? pair.responseIds : [pair.promptId];
    setDailyPracticeSelectedId(phraseId);
    if (validIds.includes(phraseId)) {
      setDailyPracticeCorrect(true);
      setDailyPracticeWrongId(null);
      completeChapterItem("dailySpeaking", `${pair.id}-${dailyPracticePhase}`);
      return;
    }
    setDailyPracticeWrongId(phraseId);
  }

  function moveDailyPractice(direction: -1 | 1) {
    const lastIndex = dailyDialoguePairs.length - 1;
    if (direction === 1 && dailyPracticeIndex === lastIndex && dailyPracticePhase === "listen") {
      resetDailyPractice(0, "reverse");
      return;
    }
    if (direction === -1 && dailyPracticeIndex === 0 && dailyPracticePhase === "reverse") {
      resetDailyPractice(lastIndex, "listen");
      return;
    }
    const nextIndex = Math.max(0, Math.min(lastIndex, dailyPracticeIndex + direction));
    if (nextIndex !== dailyPracticeIndex) resetDailyPractice(nextIndex, dailyPracticePhase);
  }

  function choosePractice(nextPractice: PracticeKind) {
    closeTabletCurriculum();
    setPracticeLesson(nextPractice);
    setTypingResult("");
    if (nextPractice === "dailySpeaking") {
      setShowDailyPhrasesAll(false);
      resetDailyPractice();
    }
    if (nextPractice === "typingWriting") setTypingStarted(false);
  }

  function loanwordPool(mode = loanwordMode, audience = loanwordAudience, level = loanwordLevel) {
    return mode === "all" ? loanwordItems : loanwordItems.filter((item) => item.levels[audience] === level);
  }

  function loanwordOptions(answerId: string, mode = loanwordMode, audience = loanwordAudience) {
    if (mode === "all") return shuffle(loanwordItems.map((item) => item.id));
    const source = loanwordItems.filter((item) => item.levels[audience]);
    return shuffle([answerId, ...shuffle(source.filter((item) => item.id !== answerId).map((item) => item.id)).slice(0, 3)]);
  }

  function renderLoanwordPinyin(item: (typeof loanwordItems)[number]) {
    const lines = loanwordPinyinLines[item.id] ?? [item.pinyin];
    return lines.map((line, index) => <span key={`${item.id}-${line}-${index}`}>{line}</span>);
  }

  function resetLoanwordChallenge(mode = loanwordMode, audience = loanwordAudience, level = loanwordLevel) {
    const ids = shuffle(loanwordPool(mode, audience, level).map((item) => item.id));
    setLoanwordQuestionOrder(ids);
    setLoanwordOptionOrder(loanwordOptions(ids[0] ?? loanwordItems[0].id, mode, audience));
    setLoanwordQuestionIndex(0);
    setLoanwordSelectedId("");
    setLoanwordAnswered(false);
    setLoanwordResultOpen(false);
    setLoanwordWrongAttempts(0);
    setLoanwordWrongFeedback(false);
    setLoanwordScore(0);
    setLoanwordPlaying(false);
    setLoanwordProgress(0);
    if (loanwordAudioRef.current) {
      loanwordAudioRef.current.pause();
      loanwordAudioRef.current.currentTime = 0;
    }
  }

  function chooseLoanwordAudience(audience: LoanwordAudience) {
    setLoanwordAudience(audience);
    resetLoanwordChallenge(loanwordMode, audience, loanwordLevel);
  }

  function chooseLoanwordMode(mode: LoanwordMode) {
    setLoanwordMode(mode);
    resetLoanwordChallenge(mode, loanwordAudience, loanwordLevel);
  }

  function chooseLoanwordLevel(level: LoanwordLevel) {
    setLoanwordLevel(level);
    resetLoanwordChallenge("levels", loanwordAudience, level);
  }

  function toggleLoanwordAudio() {
    const audio = loanwordAudioRef.current;
    if (!audio) return;
    if (!audio.paused) {
      audio.pause();
      return;
    }
    void audio.play().catch(() => setLoanwordPlaying(false));
  }

  function replayLoanwordAudio() {
    const audio = loanwordAudioRef.current;
    if (!audio) return;
    audio.currentTime = 0;
    setLoanwordProgress(0);
    void audio.play().catch(() => setLoanwordPlaying(false));
  }

  function selectLoanwordAnswer(id: string, answerId: string) {
    if (loanwordResultOpen || loanwordAnswered) return;
    setLoanwordSelectedId(id);
    if (id === answerId) {
      setLoanwordAnswered(true);
      setLoanwordResultOpen(true);
      setLoanwordScore((value) => value + 1);
      completeChapterItem("loanwordListening", answerId);
      return;
    }
    setLoanwordWrongAttempts((attempts) => attempts + 1);
    setLoanwordWrongFeedback(true);
  }

  function nextLoanwordQuestion() {
    const nextIndex = (loanwordQuestionIndex + 1) % loanwordQuestionOrder.length;
    const nextId = loanwordQuestionOrder[nextIndex] ?? loanwordItems[0].id;
    setLoanwordQuestionIndex(nextIndex);
    setLoanwordOptionOrder(loanwordOptions(nextId));
    setLoanwordSelectedId("");
    setLoanwordAnswered(false);
    setLoanwordResultOpen(false);
    setLoanwordWrongAttempts(0);
    setLoanwordWrongFeedback(false);
    setLoanwordPlaying(false);
    setLoanwordProgress(0);
    if (loanwordAudioRef.current) {
      loanwordAudioRef.current.pause();
      loanwordAudioRef.current.currentTime = 0;
    }
  }

  function closeLoanwordResult() {
    setLoanwordResultOpen(false);
    if (!loanwordAnswered) setLoanwordSelectedId("");
  }

  useEffect(() => {
    if (!loanwordResultOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeLoanwordResult();
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [loanwordResultOpen, loanwordAnswered]);

  const typingRound = useMemo(() => {
    const words = shuffle(typingPool.filter((exercise) => exercise.source === "word"));
    const sentences = shuffle(typingPool.filter((exercise) => exercise.source === "sentence"));
    const wordCount = typingRoundSize === "all" ? words.length : Math.min(typingRoundSize, words.length);
    const sentenceCount = typingRoundSize === "all"
      ? sentences.length
      : Math.min(Math.max(3, Math.ceil(wordCount / 2)), sentences.length);
    const wordRound = words.slice(0, wordCount);
    const sentenceRound = sentences.slice(0, sentenceCount);
    return { words: wordRound, sentences: sentenceRound };
  }, [typingRoundSeed, typingRoundSize]);
  const typingExercises = typingPracticeType === "word" ? typingRound.words : typingRound.sentences;
  const typingExerciseIndex = typingPracticeType === "word" ? typingWordIndex : typingSentenceIndex;
  const typingExercise = typingExercises[typingExerciseIndex % typingExercises.length] ?? typingPool[0];
  const typingBeginnerComplete = typingMode !== "beginner" || typingExercise.syllables.every((_, index) => Number.isInteger(typingToneSelections[typingExercise.id]?.[index]));
  const typingWordsComplete = typingWordIndex >= typingRound.words.length - 1 && typingResult === "correct";

  function resetTypingAttempt(mode = typingMode) {
    setTypingInput("");
    setTypingResult("");
    setTypingToneSelections({});
    setTypingSecondsLeft(typingTimerSeconds[typingTimerLevel]);
    setTypingTimerRunning(typingStarted && mode === "advanced");
  }

  function nextTypingExercise() {
    if (typingResult !== "correct") return;
    if (typingPracticeType === "word") {
      if (typingWordIndex + 1 < typingRound.words.length) {
        setTypingWordIndex((index) => index + 1);
      } else {
        setTypingPracticeType("sentence");
        setTypingSentenceIndex(0);
      }
    } else {
      setTypingSentenceIndex((index) => (index + 1) % typingRound.sentences.length);
    }
    resetTypingAttempt();
  }

  function chooseTypingPracticeType(type: TypingPracticeType) {
    if (type === "sentence" && !typingWordsComplete) return;
    setTypingPracticeType(type);
    resetTypingAttempt();
  }

  function shouldShowTypingRules(mode: TypingMode) {
    if (mode === "beginner" || typeof window === "undefined") return false;
    const key = `cwe-typing-rules-seen-${mode}`;
    if (window.sessionStorage.getItem(key)) return false;
    window.sessionStorage.setItem(key, "1");
    return true;
  }

  function maybeShowTypingRules(mode: TypingMode) {
    if (!shouldShowTypingRules(mode)) return false;
    setTypingRulesPreview(mode);
    setTypingRulesOpen(true);
    return true;
  }

  function chooseTypingMode(mode: TypingMode) {
    setTypingMode(mode);
    setTypingInput("");
    setTypingResult("");
    setTypingToneSelections({});
    setTypingSecondsLeft(typingTimerSeconds[typingTimerLevel]);
    setTypingTimerRunning(typingStarted && mode === "advanced");
    maybeShowTypingRules(mode);
  }

  function openTypingRules() {
    setTypingRulesPreview(typingMode);
    setTypingRulesOpen(true);
  }

  function chooseTypingTimer(level: TypingTimerLevel) {
    setTypingTimerLevel(level);
    setTypingSecondsLeft(typingTimerSeconds[level]);
    setTypingResult("");
    setTypingInput("");
    setTypingTimerRunning(typingStarted && typingMode === "advanced");
  }

  function startTypingPractice(mode = typingMode, skipRules = false) {
    if (!skipRules && maybeShowTypingRules(mode)) return;
    setTypingMode(mode);
    setTypingPracticeType("word");
    setTypingWordIndex(0);
    setTypingSentenceIndex(0);
    setTypingRoundSeed((seed) => seed + 1);
    setTypingStarted(true);
    setTypingInput("");
    setTypingResult("");
    setTypingToneSelections({});
    setTypingSecondsLeft(typingTimerSeconds[typingTimerLevel]);
    setTypingTimerRunning(mode === "advanced");
  }

  function submitTypingExercise() {
    if (typingMode === "beginner" && !typingBeginnerComplete) return;
    const correct = typingMode === "beginner"
      ? typingExercise.syllables.every((syllable, index) => typingToneSelections[typingExercise.id]?.[index] === syllable.tone)
      : normalizeTypingInput(typingInput) === typingNumericAnswer(typingExercise);
    setTypingTimerRunning(false);
    setTypingResult(correct ? "correct" : "wrong");
    if (correct) completeChapterItem("typingWriting", typingExercise.id);
  }

  useEffect(() => {
    if (practiceLesson !== "typingWriting" || !typingStarted || typingMode !== "advanced" || !typingTimerRunning || typingResult) return;
    if (typingSecondsLeft <= 0) {
      setTypingTimerRunning(false);
      setTypingResult("timeout");
      return;
    }
    const timer = window.setTimeout(() => setTypingSecondsLeft((seconds) => seconds - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [practiceLesson, typingMode, typingTimerRunning, typingSecondsLeft, typingResult]);

  useEffect(() => {
    if (practiceLesson !== "typingWriting" || !typingStarted || !typingResult) return;
    const goToNextExercise = (event: KeyboardEvent) => {
      if (event.key !== "ArrowRight" || event.repeat) return;
      event.preventDefault();
      nextTypingExercise();
    };
    window.addEventListener("keydown", goToNextExercise);
    return () => window.removeEventListener("keydown", goToNextExercise);
  }, [practiceLesson, typingStarted, typingResult, typingPracticeType, typingWordIndex, typingSentenceIndex, typingRound.words.length, typingRound.sentences.length]);

  function finalCategoryTitle(key: FinalCategoryKey) {
    const labels: Record<FinalCategoryKey, string> = {
      simple: t.spellingSingle,
      compound: t.spellingCompound,
      special: t.specialFinals,
      frontNasal: runtimeCopy.frontNasal,
      backNasal: runtimeCopy.backNasal,
      triple: runtimeCopy.tripleFinals,
    };
    return labels[key];
  }

  function openFinalCategory(key: FinalCategoryKey) {
    const finals = finalCategoryData[key];
    if (!finals?.length) {
      setSelectedFinalCategory(null);
      setSelectedFinal(simpleFinals[0] ?? "a");
      return;
    }
    setSelectedFinalCategory(key);
    setSelectedFinal(finals[0]);
  }

  function revealKnowPart(part: KnowPart) {
    setRevealedKnowParts((parts) => parts.includes(part) ? parts : [...parts, part]);
  }

  function playKnowPartAudio(part: KnowPart) {
    const source = part === "initial"
      ? initialRecordingPath("h")
      : part === "final"
        ? finalRecordingPath(pinyinStructureFinal)
        : pinyinRecordingPath("hǎo");

    if (!source) return;
    setAudioRetrySource("");
    setActiveKnowAudioPart(part);
    playRecordedAudio(source);

    const audio = mediaAudioCacheRef.current.get(source);
    if (!audio) return;
    const clearActivePart = () => {
      setActiveKnowAudioPart((current) => current === part ? null : current);
    };
    audio.addEventListener("ended", clearActivePart, { once: true });
    audio.addEventListener("error", clearActivePart, { once: true });
  }

  function handleKnowPartClick(part: KnowPart) {
    setActiveKnowPart(part);
    revealKnowPart(part);
    playKnowPartAudio(part);
  }

  function clearSpeakingRecording() {
    if (recordingUrlRef.current) URL.revokeObjectURL(recordingUrlRef.current);
    recordingUrlRef.current = "";
    setRecordingUrl("");
    setRecordingError("");
    setSpeakingScore(null);
  }

  function stopSpeakingRecording() {
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      recorder.stop();
      return;
    }
    recordingStreamRef.current?.getTracks().forEach((track) => track.stop());
    recordingStreamRef.current = null;
    recognitionRef.current?.stop();
    recognitionRef.current = null;
    setRecordingTarget(null);
  }

  function scoreSpeakingTranscript(transcript: string, expected: string): SpeakingScore {
    const spoken = transcript.replace(/[^\u3400-\u9fff]/g, "");
    const target = expected.replace(/[^\u3400-\u9fff]/g, "");
    if (!spoken) {
      return { total: null, message: runtimeCopy.recordingSaved };
    }
    const matching = [...target].filter((character, index) => spoken[index] === character).length;
    const accuracy = target ? matching / target.length : 0;
    const total = Math.max(58, Math.min(98, Math.round(62 + accuracy * 34)));
    return {
      total,
      clarity: Math.min(99, total + 2),
      tones: Math.max(55, total - 3),
      fluency: Math.min(98, total + 1),
      message: total >= 90
        ? runtimeCopy.praise
        : runtimeCopy.retrySpeaking,
    };
  }

  async function startSpeakingRecording(target: SpeakRecordingTarget, expected = "", completionId?: string) {
    const ui = uiTable(speakingUi, uiLocale, "speak");
    setRecordingError("");
    setSpeakingScore(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setRecordingError(ui.micUnavailable);
      return;
    }

    try {
      clearSpeakingRecording();
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recordingStreamRef.current = stream;
      recordingChunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      recorderRef.current = recorder;
      let transcript = "";
      const Recognition = (window as unknown as {
        SpeechRecognition?: new () => { lang: string; continuous: boolean; interimResults: boolean; start: () => void; stop: () => void; onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onerror: (() => void) | null; };
        webkitSpeechRecognition?: new () => { lang: string; continuous: boolean; interimResults: boolean; start: () => void; stop: () => void; onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onerror: (() => void) | null; };
      }).SpeechRecognition ?? (window as unknown as { webkitSpeechRecognition?: new () => { lang: string; continuous: boolean; interimResults: boolean; start: () => void; stop: () => void; onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onerror: (() => void) | null; } }).webkitSpeechRecognition;
      if (Recognition) {
        const recognition = new Recognition();
        recognition.lang = "zh-CN";
        recognition.continuous = false;
        recognition.interimResults = false;
        recognition.onresult = (event) => {
          transcript = Array.from(event.results).map((result) => result[0]?.transcript ?? "").join("");
        };
        recognition.onerror = () => undefined;
        recognitionRef.current = recognition;
        try { recognition.start(); } catch { recognitionRef.current = null; }
      }
      recorder.ondataavailable = (event) => {
        if (event.data.size) recordingChunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(recordingChunksRef.current, { type: recorder.mimeType || "audio/webm" });
        if (blob.size) {
          const nextUrl = URL.createObjectURL(blob);
          recordingUrlRef.current = nextUrl;
          setRecordingUrl(nextUrl);
        }
        stream.getTracks().forEach((track) => track.stop());
        recordingStreamRef.current = null;
        recorderRef.current = null;
        setRecordingTarget(null);
        recognitionRef.current?.stop();
        recognitionRef.current = null;
        if (target === "sentence" && completionId) {
          setSpeakCompleted((items) => items.includes(completionId) ? items : [...items, completionId]);
        }
        window.setTimeout(() => setSpeakingScore(scoreSpeakingTranscript(transcript, expected)), 160);
      };
      recorder.onerror = () => {
        stream.getTracks().forEach((track) => track.stop());
        recordingStreamRef.current = null;
        recorderRef.current = null;
        setRecordingTarget(null);
        setRecordingError(ui.micDenied);
      };
      recorder.start();
      setRecordingTarget(target);
    } catch {
      recordingStreamRef.current?.getTracks().forEach((track) => track.stop());
      recordingStreamRef.current = null;
      recorderRef.current = null;
      setRecordingTarget(null);
      setRecordingError(ui.micDenied);
    }
  }

  function toggleSpeakingRecording(target: SpeakRecordingTarget, expected = "", completionId?: string) {
    if (recordingTarget) {
      stopSpeakingRecording();
      return;
    }
    void startSpeakingRecording(target, expected, completionId);
  }

  function openSpeakingTopic(key: SpeakTopicKey) {
    stopSpeakingRecording();
    clearSpeakingRecording();
    setSelectedSpeakTopic(key);
    setActiveSpeakTab("vocabulary");
    setActiveSpeakSlotId(null);
    setSpeakAudioStatus("");
  }

  function setSpeakingSlotValue(topic: SpeakTopicKey, slotId: string, value: string) {
    setSpeakSlotValues((values) => ({
      ...values,
      [topic]: { ...values[topic], [slotId]: value },
    }));
    setSpeakAudioStatus("");
  }

  function appendSpeakingFamilyMember(member: Omit<SpeakFamilyMember, "id">) {
    setSpeakFamilyMembers((members) => [...members, { ...member, id: `${member.word}-${Date.now()}-${Math.random().toString(36).slice(2)}` }]);
    setSpeakAudioStatus("");
  }

  function setSayItSlotValue(topic: SpeakTopicKey, slotId: string, value: string) {
    setSayItSlotValues((values) => ({
      ...values,
      [topic]: { ...values[topic], [slotId]: value },
    }));
    setSpeakAudioStatus("");
  }

  function appendSayItFamilyMember(member: Omit<SpeakFamilyMember, "id">) {
    setSayItFamilyMembers((members) => [...members, { ...member, id: `${member.word}-${Date.now()}-${Math.random().toString(36).slice(2)}` }]);
    setSpeakAudioStatus("");
  }

  function beginSayIt(topic: SpeakTopicKey) {
    if (topic === "verbs") {
      setActiveSpeakTab("say");
      setSpeakAudioStatus("");
      return;
    }
    const selectedTopic = speakingTopics.find((item) => item.key === topic);
    const selectedPatternIndex = selectedSpeakPatternIndices[topic] ?? 0;
    const familyMemberPatternIndex = topic === "family" ? selectedTopic?.patterns.findIndex((pattern) => pattern.slot?.kind === "familyMember") ?? -1 : -1;
    const patternIndex = familyMemberPatternIndex >= 0 ? familyMemberPatternIndex : selectedPatternIndex;
    const selectedWordIndex = selectedSpeakWordIndices[topic] ?? 0;
    const patternValues = { ...(speakSlotValues[topic] ?? {}) };
    const nextValues = topic === "family"
      ? { "family-member": patternValues["family-member"] ?? String(selectedWordIndex) }
      : patternValues;
    setSayItPatternIndices((items) => ({ ...items, [topic]: patternIndex }));
    setSayItSlotValues((values) => ({ ...values, [topic]: nextValues }));
    setSayItFamilyMembers(topic === "family" ? [] : speakFamilyMembers.map((member) => ({ ...member })));
    setActiveSpeakTab("say");
    setSpeakAudioStatus("");
  }

  function selectSpeakingWord(topic: SpeakTopicKey, index: number) {
    stopSpeakingRecording();
    clearSpeakingRecording();
    setSelectedSpeakWordIndices((items) => ({ ...items, [topic]: index }));
    if (topic === "verbs" && activeSpeakTab === "say") return;
    if ((activeSpeakTab !== "pattern" && activeSpeakTab !== "say") || selectedSpeakTopic !== topic) return;

    const selectedTopic = speakingTopics.find((item) => item.key === topic);
    const patternIndex = activeSpeakTab === "say" ? sayItPatternIndices[topic] ?? selectedSpeakPatternIndices[topic] ?? 0 : selectedSpeakPatternIndices[topic] ?? 0;
    const activePattern = selectedTopic?.patterns[patternIndex];
    const slot = activePattern?.slot;
    const item = selectedTopic?.items[index];
    if (!slot || !item || (activeSpeakTab === "pattern" && slot.id !== activeSpeakSlotId)) return;

    const setSlotValue = activeSpeakTab === "say" ? setSayItSlotValue : setSpeakingSlotValue;
    const appendFamilyMember = activeSpeakTab === "say" ? appendSayItFamilyMember : appendSpeakingFamilyMember;

    if (slot.kind === "age") {
      const value = Number(item.icon);
      if (Number.isInteger(value) && value >= 1 && value <= 120) setSlotValue(topic, slot.id, String(value));
      return;
    }
    if (slot.kind === "familyMembers") {
      appendFamilyMember({ word: item.word, pinyin: item.pinyin, meaning: item.meaning });
      return;
    }
    if ((slot.kind === "item" || slot.kind === "familyMember" || slot.kind === "verbReduplication") && (!slot.allowedItemIds || slot.allowedItemIds.includes(index))) {
      setSlotValue(topic, slot.id, String(index));
    }
  }

  function selectSpeakingSentence(topic: SpeakTopicKey, index: number) {
    stopSpeakingRecording();
    clearSpeakingRecording();
    setSelectedSpeakSentenceIndices((items) => ({ ...items, [topic]: index }));
  }

  function preloadLessonImages(nextLesson: LessonKind) {
    if (nextLesson === "initials") {
      const source = (languagePack.initials.examples[selectedCard] ?? languagePack.initials.examples.b).image;
      warmImageSources([source], mediaPreloadRef.current, "high");
      return;
    }

    if (nextLesson === "spellingSingle") {
      warmImageSources([simpleFinalMouthImages.a], mediaPreloadRef.current, "high");
      return;
    }

    if (nextLesson === "toneIntro") {
      warmImageSources(["/know/tone-eagle.png", "/know/tone-bird.png"], mediaPreloadRef.current, "high");
    }
  }

  function chooseLesson(nextLesson: LessonKind) {
    closeTabletCurriculum();
    stopToneSequence();
    stopSpeakingRecording();
    if (lesson === "syllableChart" && nextLesson !== "syllableChart") {
      stopRecordedAudio();
      setAudioUnavailablePinyin("");
    }
    preloadLessonImages(nextLesson);
    setLesson(nextLesson);
    if (nextLesson === "knowIntro") {
      setKnowStep("hello");
      setRevealedKnowParts([]);
    }
    if (nextLesson === "finals") setSelectedFinalCategory(null);
    if (nextLesson === "toneIntro") {
      setToneLesson(1);
      setToneAnimationKey((value) => value + 1);
    }
    if (nextLesson === "neutralTone") {
      setNeutralToneStage("meaning");
      setNeutralPracticeIndex(0);
      setNeutralPracticeAnswers({});
    }
    if (nextLesson === "toneSandhi") {
      setToneSandhiTopic("third");
      setToneSandhiStage("learn");
      setToneSandhiPracticeIndex(0);
      setToneSandhiAnswers({});
    }
    if (nextLesson === "spellingSingle") setSelectedFinal(languagePack.finals.simple[0]);
    if (nextLesson === "spellingCompound") setSelectedFinal(languagePack.finals.compound[0]);
    if (nextLesson === "overall") setSelectedOverall(languagePack.specialReadings[0]);
    if (nextLesson === "rules") activateRule("i-y");
    if (nextLesson === "syllableChart") setFocusedSyllable("ba");
    if (nextLesson === "spellLab") {
      setSelectedSpellInitial("");
      setSelectedSpellFinal("");
    }
    if (nextLesson === "speak") {
      setSelectedSpeakTopic(null);
      setActiveSpeakTab("vocabulary");
      clearSpeakingRecording();
    }
  }

  function renderFinalStudy(category: FinalCategoryKey) {
    const finals = finalCategoryData[category] ?? [];
    const fallbackFinal = simpleFinals[0] ?? "a";
    const activeFinal = finals.includes(selectedFinal) ? selectedFinal : finals[0] ?? fallbackFinal;
    const activeFinalMark = getLearnMarkState(`final-${activeFinal}`);
    const activeMouthImage = category === "simple" ? simpleFinalMouthImages[activeFinal] : undefined;
    const renderFinalButton = (item: string) => (
      <button key={item} className={activeFinal === item ? "active" : ""} onClick={() => selectFinalForStudy(item)}>
        {renderPinyinText(item)}
      </button>
    );
    const tripleMainFinals = ["ia", "iao", "ian", "iang", "iong", "ua", "uo", "uai", "uan", "uang"];
    const tripleUmlautFinals = ["üe", "üan"];
    return (
      <>
        <div className="section-heading final-detail-heading">
          <CartoonArrowButton direction="back" label={t.back} onClick={() => setSelectedFinalCategory(null)} className="back-chip" />
          <h2>{finalCategoryTitle(category)}</h2>
          <span>{finals.length}</span>
        </div>
        {category === "triple" ? (
          <div className="tripartite-finals-layout">
            <div className="main-finals-group">
              {tripleMainFinals.map(renderFinalButton)}
            </div>
            <div className="umlaut-finals-group">
              {tripleUmlautFinals.map(renderFinalButton)}
            </div>
          </div>
        ) : (
          <div className={`final-selector final-study-selector final-study-selector-${category}`}>
            {finals.map(renderFinalButton)}
          </div>
        )}
        <article className={`final-study-card final-study-${category}`}>
          <div className={`final-letter-panel final-letter-panel-${category}`}>
            <div className={activeMouthImage ? "final-simple-visual" : "final-letter-visual"}>
              {activeMouthImage && <img className="final-mouth-image" src={activeMouthImage} alt={`${activeFinal} mouth shape`} />}
              <h3 className={activeFinal.length >= 3 ? "final-letter long" : activeFinal.length === 2 ? "final-letter medium" : "final-letter"} data-pinyin-zoom={activeFinal} data-pinyin-speech={activeFinal}>{renderPinyinText(activeFinal)}</h3>
            </div>
            <div className="detail-actions">
              <button className="icon-action listen-action" onClick={() => playFinalAudio(activeFinal)} aria-label={t.speak} title={t.speak}>
                <img src="/icons/listen.png" alt="" />
              </button>
              <button className={`icon-action learned-action mark-${activeFinalMark}`} onClick={() => markLearned(`final-${activeFinal}`)} aria-label={activeFinalMark === "none" ? t.learned : t.completed}>
                <img src="/icons/check.png" alt="" />
              </button>
            </div>
          </div>
          <div className={`final-tone-section ${category === "simple" ? "has-simple-final-hint" : ""}`}>
            {category === "simple" && (
              <SimpleFinalPronunciationHint
                finalKey={activeFinal}
                mode={simpleFinalPronunciationMode}
                onModeChange={setSimpleFinalPronunciationMode}
              />
            )}
            <div className="tone-layout tone-drill final-tone-grid">
              {toneCards(activeFinal).map((tone, index) => (
                <button key={tone} className={`tone-card final-tone-card ${activeComparisonPinyin === tone ? "active" : ""}`} data-pinyin-zoom={tone} data-pinyin-speech={tone} data-pinyin-audio={finalRecordingPath(tone)} data-pinyin-interaction="compare">
                  <ToneCardContent toneText={tone} toneNumber={index + 1} />
                </button>
              ))}
            </div>
          </div>
        </article>
      </>
    );
  }

  function renderPracticePanel() {
    const ui = uiTable(practiceUi, uiLocale, "practice");
    const panelHeading = (
      <div className="section-heading practice-page-heading">
        <h2>{ui.labels[practiceLesson]}</h2>
        {practiceLesson !== "typingWriting" && <span>{ui.subtitles[practiceLesson]}</span>}
      </div>
    );

    if (practiceLesson === "mandarinPronunciation") {
      return <MandarinPronunciationChallenge locale={uiLocale} onBack={() => choosePractice("dailySpeaking")} />;
    }

    const renderGameCover = (game: GameRegistryItem) => {
      switch (game.cover) {
        case "poison":
          return <CourseImage src="/assets/games/pinyin-poison/witch-pig.png" alt="" priority />;
        case "beat":
          return <span className="beat-game-list-icon" aria-hidden="true">♫</span>;
        case "roadTrip":
          return <CourseImage className="road-trip-game-list-image transparent-asset" src={assetManifest.roadTripCar} alt="" priority />;
        case "bingo":
          return <BingoNinja mood="ready" />;
        case "uno":
          return <span className="uno-game-list-icon" aria-hidden="true">UNO</span>;
        case "powerCup":
          return <CourseImage className="power-cup-game-list-image transparent-asset" src={assetManifest.powerCupTiger} alt="" priority />;
      }
    };

    if (practiceLesson === "loanwordListening") {
      const challengeUi = uiTable(loanwordUi, uiLocale, "loanword");
      const fallbackItem = loanwordPool()[0] ?? loanwordItems[0];
      const currentItem = loanwordItems.find((item) => item.id === loanwordQuestionOrder[loanwordQuestionIndex]) ?? fallbackItem;
      const optionItems = loanwordOptionOrder
        .map((id) => loanwordItems.find((item) => item.id === id))
        .filter((item): item is (typeof loanwordItems)[number] => Boolean(item));
      return (
        <>
          <div className="section-heading practice-page-heading">
            <h2>{ui.labels.loanwordListening}</h2>
            <span>{challengeUi.instruction}</span>
          </div>
          <div className="loanword-audience-switch" role="group" aria-label={ui.labels.loanwordListening}>
            {(["kids", "adult"] as LoanwordAudience[]).map((audience, index) => <button key={audience} className={loanwordAudience === audience ? "active" : ""} onClick={() => chooseLoanwordAudience(audience)}>{challengeUi.audiences[index]}</button>)}
          </div>
          <div className="loanword-mode-switch" role="group" aria-label={ui.labels.loanwordListening}>
            <button className={loanwordMode === "levels" ? "active" : ""} onClick={() => chooseLoanwordMode("levels")}>{challengeUi.levelMode}</button>
            <button className={loanwordMode === "all" ? "active" : ""} onClick={() => chooseLoanwordMode("all")}>{challengeUi.allMode}</button>
          </div>

          {loanwordMode === "levels" && (
            <div className="loanword-level-picker">
              {([1, 2, 3] as LoanwordLevel[]).map((level, index) => (
                <button key={level} className={loanwordLevel === level ? "active" : ""} onClick={() => chooseLoanwordLevel(level)}>
                  <span>{level}</span>
                  <strong>{challengeUi.levels[index]}</strong>
                  <small>{challengeUi.levelDescriptions[index]}</small>
                </button>
              ))}
            </div>
          )}

          <article className="loanword-audio-stage">
            <div className="loanword-round-meta">
              <span>{challengeUi.question} {loanwordQuestionIndex + 1} / {loanwordQuestionOrder.length}</span>
              <strong>{challengeUi.score} {loanwordScore}</strong>
            </div>
            <p>{challengeUi.instruction}</p>
            {loanwordMode === "all" && <small>{challengeUi.allHint}</small>}
            <audio
              ref={loanwordAudioRef}
              key={currentItem.audio}
              src={currentItem.audio}
              preload="metadata"
              onPlay={() => setLoanwordPlaying(true)}
              onPause={() => setLoanwordPlaying(false)}
              onEnded={() => { setLoanwordPlaying(false); setLoanwordProgress(100); }}
              onLoadedMetadata={(event) => setLoanwordProgress(event.currentTarget.duration ? event.currentTarget.currentTime / event.currentTarget.duration * 100 : 0)}
              onTimeUpdate={(event) => setLoanwordProgress(event.currentTarget.duration ? event.currentTarget.currentTime / event.currentTarget.duration * 100 : 0)}
            />
            <div className="loanword-audio-controls">
              <button className={`loanword-audio-button ${loanwordPlaying ? "playing" : ""}`} onClick={toggleLoanwordAudio} aria-label={loanwordPlaying ? challengeUi.pauseAudio : challengeUi.playAudio}>
                <span className="loanword-audio-icon" aria-hidden="true">{loanwordPlaying ? "Ⅱ" : "▶"}</span>
                <span>{loanwordPlaying ? challengeUi.pauseAudio : challengeUi.playAudio}</span>
                <i aria-hidden="true"><b /><b /><b /><b /><b /></i>
              </button>
              {loanwordWrongAttempts >= 2 && <button className="loanword-replay-button" onClick={replayLoanwordAudio} aria-label={challengeUi.replayAudio} title={challengeUi.replayAudio}>↺</button>}
            </div>
            <div className="loanword-audio-progress" aria-hidden="true"><span style={{ width: `${loanwordProgress}%` }} /></div>
            {loanwordWrongFeedback && <div className="loanword-wrong-feedback" aria-live="polite"><CourseImage src="/assets/feedback/wrong.png" alt="" loading="eager" priority /></div>}
          </article>

          <div className={`loanword-choice-grid ${loanwordMode === "all" ? "all-words" : "level-words"}`}>
            {optionItems.map((item, index) => {
              const isCorrect = loanwordAnswered && item.id === currentItem.id;
              const isWrong = !loanwordAnswered && loanwordSelectedId === item.id && item.id !== currentItem.id;
              return (
                <button
                  key={item.id}
                  className={`${isCorrect ? "correct" : ""} ${isWrong ? "wrong" : ""} ${item.pinyin.length > 18 ? "loanword-choice-long" : ""}`}
                  onClick={() => selectLoanwordAnswer(item.id, currentItem.id)}
                  disabled={loanwordAnswered}
                >
                  <span className="loanword-choice-number">{String(index + 1).padStart(2, "0")}</span>
                  <strong>{renderLoanwordPinyin(item)}</strong>
                </button>
              );
            })}
          </div>

          {loanwordResultOpen && loanwordAnswered && loanwordSelectedId && (
            <div className="loanword-result-modal" role="dialog" aria-modal="true" aria-labelledby="loanword-result-title" onPointerDown={(event) => { if (event.target === event.currentTarget) closeLoanwordResult(); }}>
              <article className="loanword-result-dialog correct">
                <header className="loanword-result-toolbar">
                  <CartoonArrowButton direction="back" label={runtimeCopy.close} onClick={() => { setLoanwordResultOpen(false); setLoanwordSelectedId(""); }} className="loanword-modal-close potion-icon-button" />
                </header>
                <CourseImage className="loanword-result-image" src={currentItem.image} alt={currentItem.zh} loading="eager" priority />
                <div className="loanword-result-copy">
                  <CourseImage className="loanword-correct-feedback" src="/assets/feedback/correct.png" alt="" loading="eager" priority />
                  <p id="loanword-result-title" data-pinyin-zoom={currentItem.pinyin} data-pinyin-speech={currentItem.zh} role="button" tabIndex={0}>{renderLoanwordPinyin(currentItem)}</p>
                  <h3>{currentItem.zh}</h3>
                  {uiLocale !== "zh" && <small>{learnerText(currentItem.meaning, uiLocale, `loanword.${currentItem.id}`)}</small>}
                </div>
                <div className="loanword-result-actions">
                  <button className="loanword-listen-button" onClick={() => speak(currentItem.zh)} aria-label={challengeUi.readAloud} title={challengeUi.readAloud}>
                    <img src="/icons/listen.png" alt="" />
                  </button>
                  <CartoonArrowButton direction="next" label={challengeUi.next} onClick={nextLoanwordQuestion} className="loanword-next-button potion-icon-button" />
                </div>
              </article>
            </div>
          )}

          <button className="loanword-shuffle-button" onClick={() => resetLoanwordChallenge()}>{challengeUi.shuffle}</button>
        </>
      );
    }

    if (practiceLesson === "tongueTwisterReading") {
      const timerUi = uiTable(twisterUi, uiLocale, "twister");
      const difficultyItems = twisters.filter((item) => item.difficulty === twisterDifficulty);
      const activeTwister = twisters.find((item) => item.id === selectedTwisterId) ?? difficultyItems[0] ?? twisters[0];
      const durationSeconds = activeTwister.seconds[twisterSpeed];
      const remainingPercent = twisterTimerStatus === "idle"
        ? 100
        : Math.max(0, Math.min(100, (twisterRemainingMs / (durationSeconds * 1000)) * 100));
      const rawSeconds = twisterTimerStatus === "idle"
        ? durationSeconds
        : Math.ceil(twisterRemainingMs / 100) / 10;
      const timerValue = Number.isInteger(rawSeconds) ? String(rawSeconds) : rawSeconds.toFixed(1);
      const timerWarning = twisterTimerStatus === "running" && twisterRemainingMs > 0 && twisterRemainingMs <= 3000;
      const activeTwisterPinyin = activeTwister.pinyinLines?.join("\n") ?? activeTwister.pinyin ?? "";
      const pinyinLengthClass = activeTwisterPinyin.length > 230
        ? "very-long"
        : activeTwisterPinyin.length > 95
          ? "long"
          : "";
      return (
        <>
          {panelHeading}
          <div className="twister-curriculum">
            <div className="twister-difficulty-tabs" role="tablist" aria-label={ui.labels.tongueTwisterReading}>
              {twisterDifficultyOrder.map((difficulty) => {
                const items = twisters.filter((item) => item.difficulty === difficulty);
                const range = items.length > 1 ? `${items[0].id}–${items[items.length - 1].id}` : String(items[0].id);
                return (
                  <button
                    key={difficulty}
                    className={`difficulty-${difficulty} ${twisterDifficulty === difficulty ? "active" : ""}`}
                    onClick={() => chooseTwisterDifficulty(difficulty)}
                    role="tab"
                    aria-selected={twisterDifficulty === difficulty}
                  >
                    <strong>{timerUi.difficulties[difficulty]}</strong>
                    <span>{range}</span>
                  </button>
                );
              })}
            </div>

            <div className="twister-number-picker" aria-label={timerUi.exercise}>
              {difficultyItems.map((item) => (
                <button
                  key={item.id}
                  className={selectedTwisterId === item.id ? "active" : ""}
                  onClick={() => chooseTwister(item.id)}
                  aria-label={`${timerUi.exercise} ${item.id}`}
                >
                  {item.id}
                </button>
              ))}
            </div>

            <article
              className={`twister-challenge-card difficulty-${activeTwister.difficulty} timer-${twisterTimerStatus} ${timerWarning ? "timer-warning" : ""}`}
              style={{ "--twister-remaining": `${remainingPercent}%` } as React.CSSProperties}
            >
              <div className="twister-countdown-wash" aria-hidden="true" />
              <header className="twister-challenge-header">
                <span>{String(activeTwister.id).padStart(2, "0")}</span>
                <strong>{timerUi.difficulties[activeTwister.difficulty]}</strong>
                <button onClick={() => playTextAudio(activeTwister.zh, activeTwisterPinyin)} aria-label={ui.listen} title={ui.listen}>
                  <img src="/icons/listen.png" alt="" />
                </button>
              </header>

              <div className="twister-reading-copy">
                <p
                  className={activeTwister.pinyinLines
                    ? `twister-pinyin-lines twister-pinyin-lines-${activeTwister.id}`
                    : pinyinLengthClass}
                  data-pinyin-zoom={activeTwisterPinyin}
                  data-pinyin-speech={activeTwister.zh}
                  role="button"
                  tabIndex={0}
                >
                  {activeTwister.pinyinLines
                    ? renderPinyinLines(activeTwister.pinyinLines)
                    : renderPinyinPhraseGroups(activeTwisterPinyin, twisterPinyinGroups[activeTwister.id])}
                </p>
                {activeTwister.hanziLines
                  ? <h3 className={`twister-hanzi-lines twister-hanzi-lines-${activeTwister.id}`}>{renderHanziLines(activeTwister.hanziLines)}</h3>
                  : <h3>{activeTwister.zh}</h3>}
                {uiLocale !== "zh" && (
                  <div className={`twister-translation ${activeTwister.id === 5 && uiLocale === "en" ? "twister-translation--fixed-lines" : ""} ${"hanziLines" in activeTwister && "translationLines" in activeTwister && activeTwister.translationLines?.[uiLocale] ? "twister-translation--aligned-lines" : ""}`} lang={uiLocale}>
                    <strong>{timerUi.meaning}</strong>
                    <div className="twister-translation-lines">
                      {getTwisterTranslationLines(activeTwister, uiLocale)
                        .map((line, index) => <span key={`${index}-${line}`}>{line}</span>)}
                    </div>
                  </div>
                )}
                <small>{ui.focus}: {activeTwister.focus}</small>
              </div>

              <div className="twister-speed-controls" role="group" aria-label={timerUi.remaining}>
                {(["slow", "normal", "fast"] as TwisterSpeed[]).map((speed) => (
                  <button
                    key={speed}
                    className={twisterSpeed === speed ? "active" : ""}
                    onClick={() => chooseTwisterSpeed(speed)}
                  >
                    <strong>{timerUi.speeds[speed]}</strong>
                    <span>{activeTwister.seconds[speed]} {timerUi.seconds}</span>
                  </button>
                ))}
              </div>

              <div className="twister-timer-row">
                <div className={`twister-timer-display ${twisterTimerStatus} ${timerWarning ? "warning" : ""}`} aria-live="polite">
                  <span>{twisterTimerStatus === "done" ? timerUi.timeUp : timerWarning ? timerUi.endingSoon : timerUi.remaining}</span>
                  <strong>{timerValue}</strong>
                  <small>{timerUi.seconds}</small>
                </div>
                <button className="twister-start-button" onClick={toggleTwisterTimer}>
                  <span aria-hidden="true">{twisterTimerStatus === "running" ? "Ⅱ" : "▶"}</span>
                  {twisterTimerStatus === "idle"
                    ? timerUi.start
                    : twisterTimerStatus === "running"
                      ? timerUi.pause
                      : twisterTimerStatus === "paused"
                        ? timerUi.resume
                        : timerUi.tryAgain}
                </button>
                {(twisterTimerStatus === "running" || twisterTimerStatus === "paused") && (
                  <button className="twister-restart-button" onClick={restartTwisterTimer}>{timerUi.restart}</button>
                )}
              </div>
            </article>
          </div>
        </>
      );
    }

    if (practiceLesson === "dailySpeaking") {
      const pair = dailyDialoguePairs[dailyPracticeIndex] ?? dailyDialoguePairs[0];
      const dailyTopic = speakingTopics.find((topic) => topic.key === "daily");
      const phraseOrdinal = (phraseId: string) => Object.keys(dailyDialoguePhrases).indexOf(phraseId) + 1;
      const prompt = dailyDialoguePhrases[pair.promptId];
      const visiblePrompt = dailyPracticePhase === "listen" ? prompt : dailyDialoguePhrases[pair.responseIds[0]];
      const optionIds = dailyPracticePhase === "listen" ? pair.listenOptionIds : pair.reverseOptionIds;
      const expectedId = dailyPracticePhase === "listen" ? pair.responseIds[0] : pair.promptId;
      const expected = dailyDialoguePhrases[expectedId];
      const dialoguePhrases = dailyPracticePhase === "listen"
        ? [prompt, dailyDialoguePhrases[dailyPracticeSelectedId && pair.responseIds.includes(dailyPracticeSelectedId) ? dailyPracticeSelectedId : pair.responseIds[0]]]
        : [visiblePrompt, prompt];
      const recordTarget = dailyPracticePhase === "listen" ? expected : prompt;
      const atFirstQuestion = dailyPracticePhase === "listen" && dailyPracticeIndex === 0;
      const atLastQuestion = dailyPracticePhase === "reverse" && dailyPracticeIndex === dailyDialoguePairs.length - 1;
      return (
        <>
          <div className="daily-practice-heading-row">
            {panelHeading}
            <button className="daily-phrases-all-toggle" onClick={() => setShowDailyPhrasesAll((visible) => !visible)}>
              {showDailyPhrasesAll ? runtimeCopy.backToPractice : runtimeCopy.viewAll}
            </button>
          </div>
          {showDailyPhrasesAll ? (
            <section className="daily-phrases-all-view" aria-label={runtimeCopy.allDailyPhrases}>
              {dailyPhraseReviewGroups.map((group) => (
                <section className="daily-phrase-review-group" key={group.id}>
                  <h3>{learnerText(group.label, uiLocale, `daily.group.${group.label.en}`)}</h3>
                  <div className="daily-phrase-review-grid">
                    {group.phraseIds.map((phraseId) => {
                      const phrase = dailyDialoguePhrases[phraseId];
                      const meaning = dailyTopic?.items.find((item) => item.word === phrase.zh)?.meaning;
                      const translation = meaning ? learnerText(meaning, uiLocale, `daily.${phrase.zh}`) : "";
                      return (
                        <article className="daily-phrase-review-card" key={phraseId}>
                          <span className="daily-phrase-review-number">{String(phraseOrdinal(phraseId)).padStart(2, "0")}</span>
                          <div>
                            <p>{renderPinyinText(phrase.pinyin)}</p>
                            <h4>{phrase.zh}</h4>
                            {language !== "zh" && translation && <small>{translation}</small>}
                          </div>
                          <button
                            className="daily-phrase-review-audio"
                            onClick={() => playDailyDialogueAudio([phrase])}
                            aria-label={ui.listen}
                            title={ui.listen}
                          >
                            <img src="/icons/listen.png" alt="" />
                          </button>
                        </article>
                      );
                    })}
                  </div>
                </section>
              ))}
              {dailyPracticeAudioStatus && <small className="daily-dialogue-audio-status">{dailyPracticeAudioStatus}</small>}
            </section>
          ) : <>
            <section className={`daily-dialogue-practice ${dailyPracticeCorrect ? "answered" : ""}`} aria-live="polite">
            <header>
              <span>{dailyPracticeIndex + 1} / {dailyDialoguePairs.length}</span>
              <small>{dailyPracticePhase === "listen" ? runtimeCopy.listenAndChoose : runtimeCopy.lookAndChoose}</small>
            </header>

            <div className="daily-dialogue-prompt">
              {dailyPracticePhase === "listen" && !dailyPracticeCorrect ? (
                <button className="daily-dialogue-listen" onClick={() => playDailyDialogueAudio([prompt])} aria-label={ui.listen} title={ui.listen}>
                  <img src="/icons/listen.png" alt="" />
                </button>
              ) : (
                <div className="daily-dialogue-phrase">
                  <p data-pinyin-zoom={visiblePrompt.pinyin} data-pinyin-speech={visiblePrompt.zh} role="button" tabIndex={0}>{renderPinyinText(visiblePrompt.pinyin)}</p>
                  <h3>{visiblePrompt.zh}</h3>
                </div>
              )}
            </div>

            <div className="daily-dialogue-options" role="group" aria-label={runtimeCopy.chooseResponse}>
              {optionIds.map((phraseId) => {
                const phrase = dailyDialoguePhrases[phraseId];
                const isCorrectOption = dailyPracticeCorrect && (dailyPracticePhase === "listen" ? pair.responseIds.includes(phraseId) : phraseId === pair.promptId);
                const isWrongOption = !dailyPracticeCorrect && dailyPracticeWrongId === phraseId;
                return (
                  <button
                    key={phraseId}
                    className={`${dailyPracticeSelectedId === phraseId ? "selected " : ""}${isCorrectOption ? "correct " : ""}${isWrongOption ? "wrong" : ""}`.trim()}
                    onClick={() => chooseDailyPracticeAnswer(pair, phraseId)}
                    disabled={dailyPracticeCorrect}
                  >
                    {phrase.zh}
                  </button>
                );
              })}
            </div>

            {dailyPracticeCorrect && (
              <div className="daily-dialogue-reveal">
                <div className="daily-dialogue-phrase">
                  <p>{renderPinyinText(dailyPracticePhase === "listen" ? prompt.pinyin : visiblePrompt.pinyin)}</p>
                  <h3>{dailyPracticePhase === "listen" ? prompt.zh : visiblePrompt.zh}</h3>
                </div>
                <span aria-hidden="true">→</span>
                <div className="daily-dialogue-phrase">
                  <p>{renderPinyinText(dailyPracticePhase === "listen" ? pair.responseIds.map((id) => dailyDialoguePhrases[id].pinyin).join(" / ") : prompt.pinyin)}</p>
                  <h3>{dailyPracticePhase === "listen" ? pair.responseIds.map((id) => dailyDialoguePhrases[id].zh).join(" / ") : prompt.zh}</h3>
                </div>
                <div className="daily-dialogue-actions">
                  <button onClick={() => playDailyDialogueAudio(dialoguePhrases)}>
                    <img src="/icons/listen.png" alt="" />
                    <span>{runtimeCopy.listenDialogue}</span>
                  </button>
                  <button onClick={() => toggleSpeakingRecording("sentence", recordTarget.zh, `daily-${pair.id}`)} className={recordingTarget === "sentence" ? "recording" : ""}>
                    <span aria-hidden="true">🎤</span>
                    <span>{recordingTarget === "sentence" ? runtimeCopy.stop : runtimeCopy.repeat}</span>
                  </button>
                </div>
                {dailyPracticeAudioStatus && <small className="daily-dialogue-audio-status">{dailyPracticeAudioStatus}</small>}
                {recordingUrl && <audio className="daily-dialogue-recording" controls src={recordingUrl} />}
              </div>
            )}
            {!dailyPracticeCorrect && dailyPracticeAudioStatus && <small className="daily-dialogue-audio-status">{dailyPracticeAudioStatus}</small>}
            </section>
            <div className="daily-dialogue-nav">
              <CartoonArrowButton direction="back" label={uiTable(lessonSlideUi, uiLocale, "slides").previous} onClick={() => moveDailyPractice(-1)} disabled={atFirstQuestion} />
              <span>{dailyPracticeIndex + 1} / {dailyDialoguePairs.length}</span>
              <CartoonArrowButton direction="next" label={uiTable(lessonSlideUi, uiLocale, "slides").next} onClick={() => moveDailyPractice(1)} disabled={atLastQuestion} />
            </div>
          </>}
        </>
      );
    }

    if (practiceLesson === "selfIntroSpeaking") {
      const activeLine = selfIntroductionLines[selfIntroIndex] ?? selfIntroductionLines[0];
      return (
        <>
          {panelHeading}
          <div className="intro-practice-mode-row">
            <span>{selfIntroIndex + 1} / {selfIntroductionLines.length}</span>
            <button className="secondary" onClick={() => setShowSelfIntroAll((value) => !value)}>{showSelfIntroAll ? uiTable(speakingUi, uiLocale, "speak").singleCard : uiTable(speakingUi, uiLocale, "speak").viewAll}</button>
          </div>
          {showSelfIntroAll ? (
            <article className="intro-practice-card">
              <div className="intro-practice-script">
                {selfIntroductionLines.map((line, index) => (
                  <button key={line.zh} onClick={() => { setSelfIntroIndex(index); setShowSelfIntroAll(false); }}>
                    <span>{String(index + 1).padStart(2, "0")}</span>
                    <div>
                      <p data-pinyin-zoom={line.pinyin} data-pinyin-speech={line.zh} role="button" tabIndex={0}>{renderPinyinText(line.pinyin)}</p>
                      <h3>{line.zh}</h3>
                    </div>
                    <img src="/icons/listen.png" alt="" />
                  </button>
                ))}
              </div>
            </article>
          ) : (
            <article className="intro-practice-card intro-single-card">
              <span className="intro-single-index">{String(selfIntroIndex + 1).padStart(2, "0")}</span>
              <button className="intro-single-audio" onClick={() => speak(activeLine.zh)} aria-label={ui.listenSentence} title={ui.listenSentence}><img src="/icons/listen.png" alt="" /></button>
              <p data-pinyin-zoom={activeLine.pinyin} data-pinyin-speech={activeLine.zh} role="button" tabIndex={0}><AutoFitText contentKey={activeLine.pinyin} maxSize={54} minSize={28}>{renderPinyinText(activeLine.pinyin)}</AutoFitText></p>
              <h3><AutoFitText contentKey={activeLine.zh} maxSize={60} minSize={32}>{activeLine.zh}</AutoFitText></h3>
              {uiLocale !== "zh" && <small>{learnerText(activeLine.meaning, uiLocale, `selfIntro.${activeLine.zh}`)}</small>}
              {renderChapterItemButton("selfIntroSpeaking", activeLine.zh)}
            </article>
          )}
          {!showSelfIntroAll && <div className="intro-single-pager">
            <CartoonArrowButton
              direction="back"
              label={uiTable(speakingUi, uiLocale, "speak").previous}
              onClick={() => setSelfIntroIndex((value) => Math.max(0, value - 1))}
              disabled={selfIntroIndex === 0}
            />
            <CartoonArrowButton
              direction="next"
              label={uiTable(speakingUi, uiLocale, "speak").next}
              onClick={() => setSelfIntroIndex((value) => Math.min(selfIntroductionLines.length - 1, value + 1))}
              disabled={selfIntroIndex === selfIntroductionLines.length - 1}
            />
          </div>}
          {!showSelfIntroAll && (recordingUrl || recordingError || speakingScore) && (
            <div className="speak-recording-strip intro-recording-strip" aria-live="polite">
              {recordingUrl && <audio controls src={recordingUrl} />}
              {recordingError && <span>{recordingError}</span>}
              {speakingScore && <div className="speaking-score-card">
                <span>{uiTable(speakingUi, uiLocale, "speak").pronunciationScore}</span>
                {speakingScore.total === null ? <strong>{speakingScore.message}</strong> : <>
                  <strong>{speakingScore.total}</strong>
                  <small>{uiTable(speakingUi, uiLocale, "speak").clarity} {speakingScore.clarity} · {uiTable(speakingUi, uiLocale, "speak").tones} {speakingScore.tones} · {uiTable(speakingUi, uiLocale, "speak").fluency} {speakingScore.fluency}</small>
                  <em>{speakingScore.message}</em>
                </>}
              </div>}
            </div>
          )}
        </>
      );
    }

    if (practiceLesson === "typingWriting") {
      const typingRulesModal = typingRulesOpen && <TypingRulesModal
        locale={uiLocale}
        level={typingRulesPreview}
        onLevelChange={setTypingRulesPreview}
        onPlayDemo={playPinyinSequence}
        onClose={() => setTypingRulesOpen(false)}
        onStart={(mode) => {
          setTypingRulesOpen(false);
          if (typingStarted) chooseTypingMode(mode);
          else startTypingPractice(mode);
        }}
      />;
      if (!typingStarted) {
        const typingCopy = typingRulesCopy[uiLocale];
        const modeLabels = (["beginner", "intermediate", "advanced"] as TypingMode[]).map((mode) => typingCopy.modes[mode].label);
        const descriptions = (["beginner", "intermediate", "advanced"] as TypingMode[]).map((mode) => typingCopy.modes[mode].subtitle);
        return (
          <>
            {panelHeading}
            <article className="typing-practice-home">
              <button className="game-rules-trigger typing-rules-trigger" onClick={openTypingRules}>？ {uiCopy[uiLocale].rules}</button>
              <div className="typing-home-modes" role="tablist" aria-label={ui.labels.typingWriting}>
                {(["beginner", "intermediate", "advanced"] as TypingMode[]).map((mode, index) => (
                  <button key={mode} className={typingMode === mode ? "active" : ""} onClick={() => chooseTypingMode(mode)} role="tab" aria-selected={typingMode === mode}>
                    <strong>{modeLabels[index]}</strong>
                    <span>{descriptions[index]}</span>
                  </button>
                ))}
              </div>
              <div className="typing-round-size" role="group" aria-label={uiLocale === "zh" ? "练习数量" : uiLocale === "ko" ? "문제 수" : uiLocale === "ja" ? "問題数" : uiLocale === "es" ? "Cantidad de ejercicios" : uiLocale === "fr" ? "Nombre d'exercices" : "Round size"}>
                {([10, 20, "all"] as TypingRoundSize[]).map((size) => (
                  <button key={size} className={typingRoundSize === size ? "active" : ""} onClick={() => setTypingRoundSize(size)}>{size === "all" ? (uiLocale === "zh" ? "全部" : uiLocale === "ko" ? "전체" : uiLocale === "ja" ? "すべて" : uiLocale === "es" ? "Todo" : uiLocale === "fr" ? "Tout" : "All") : size}</button>
                ))}
              </div>
              <div className="typing-home-actions">
                <button className="typing-start-button" onClick={() => startTypingPractice()}>{typingCopy.start}</button>
                <button className="typing-classroom-button" type="button" onClick={openClassroomRace}>🏁 {classroomCopy[uiLocale].race}</button>
              </div>
            </article>
            {typingRulesModal}
          </>
        );
      }
      const answer = typingAnswer(typingExercise);
      const showResult = Boolean(typingResult);
      const isCorrect = typingResult === "correct";
      const isWordStage = typingPracticeType === "word";
      const wordProgress = Math.min(typingWordIndex + 1, typingRound.words.length);
      const sentenceProgress = Math.min(typingSentenceIndex + 1, typingRound.sentences.length);
      let syllableOffset = 0;
      const typingSyllableGroups = (typingExercise.sentenceGroups ?? [typingExercise.syllables.map((syllable) => syllable.hanzi)])
        .map((group) => group.map(() => {
          const index = syllableOffset;
          syllableOffset += 1;
          return { syllable: typingExercise.syllables[index], index };
        }));
      const stageLabels = uiLocale === "zh"
        ? { words: "词语", sentences: "句子" }
        : uiLocale === "ko"
          ? { words: "단어", sentences: "문장" }
          : uiLocale === "ja"
            ? { words: "単語", sentences: "文" }
            : uiLocale === "es"
              ? { words: "Palabras", sentences: "Oraciones" }
              : uiLocale === "fr"
                ? { words: "Mots", sentences: "Phrases" }
                : { words: "Words", sentences: "Sentences" };
      return (
        <>
          <div className="typing-practice-toolbar">
            <CartoonArrowButton
              direction="back"
              className="typing-return-button"
              onClick={() => { setTypingStarted(false); setTypingTimerRunning(false); setTypingResult(""); }}
              label={uiLocale === "zh" ? "返回打字练习首页" : uiLocale === "ko" ? "타자 연습 홈으로" : uiLocale === "ja" ? "タイピング練習へ戻る" : uiLocale === "es" ? "Volver a práctica de escritura" : uiLocale === "fr" ? "Retour à l'exercice de saisie" : "Back to typing practice"}
            />
            <h2>{ui.labels.typingWriting}</h2>
            <button className="game-rules-trigger" onClick={openTypingRules}>？ {uiCopy[uiLocale].rules}</button>
          </div>
          {typingRulesModal}
          <article className="typing-practice-card">
            <div className="typing-mode-tabs" role="tablist" aria-label={ui.pinyinPrompt}>
              {(["beginner", "intermediate", "advanced"] as TypingMode[]).map((mode, index) => (
                <button
                  key={mode}
                  className={typingMode === mode ? "active" : ""}
                  onClick={() => chooseTypingMode(mode)}
                  role="tab"
                  aria-selected={typingMode === mode}
                >
                  {typingRulesCopy[uiLocale].modes[mode].label}
                </button>
              ))}
            </div>
            <button className="typing-rules-inline" onClick={openTypingRules}>？ {uiCopy[uiLocale].rules}</button>
            <div className="typing-stage-progress" aria-label={runtimeCopy.practiceProgress}>
              <button className={isWordStage ? "active" : ""} onClick={() => chooseTypingPracticeType("word")} aria-pressed={isWordStage}>{stageLabels.words} {wordProgress}/{typingRound.words.length}</button>
              <i>→</i>
              <button className={!isWordStage ? "active" : ""} onClick={() => chooseTypingPracticeType("sentence")} aria-pressed={!isWordStage} disabled={isWordStage && !typingWordsComplete}>{stageLabels.sentences} {sentenceProgress}/{typingRound.sentences.length}</button>
            </div>
            <div className={`typing-workspace ${typingMode === "advanced" ? "advanced" : ""}`}>
              <aside className="typing-media-rail">
                {typingMode !== "advanced" && <div className="typing-visual">{typingExercise.icon}</div>}
                <button className="typing-listen-button" onClick={() => speak(typingExercise.zh)} aria-label={ui.listen} title={ui.listen}>
                  <img src="/icons/listen.png" alt="" />
                </button>
                {typingMode === "advanced" && (
                  <div className="typing-timer" aria-label={`${typingSecondsLeft}s`}>
                    <div className="typing-timer-tabs" role="group" aria-label="Timer">
                      {(["easy", "normal", "challenge"] as TypingTimerLevel[]).map((level) => (
                        <button key={level} className={typingTimerLevel === level ? "active" : ""} onClick={() => chooseTypingTimer(level)}>{typingTimerSeconds[level]}</button>
                      ))}
                    </div>
                    <strong>{typingSecondsLeft}</strong>
                  </div>
                )}
              </aside>
              <div className="typing-response-panel">
                <div className="typing-exercise-number">{String(typingExerciseIndex + 1).padStart(2, "0")}</div>
                {typingMode === "beginner" && (
                  <div className="typing-tone-editor">
                    <div className="typing-syllables">
                      {typingSyllableGroups.map((group, groupIndex) => (
                        <div key={`${typingExercise.id}-group-${groupIndex}`} className="typing-syllable-group">
                          {group.map(({ syllable, index }) => syllable && (
                            <div key={`${typingExercise.id}-${index}`} className="typing-syllable-choice">
                              <strong>{syllable.hanzi}</strong>
                              <span>{syllable.base}</span>
                              <div role="group" aria-label={syllable.base}>
                                {[1, 2, 3, 4, 5].map((tone) => (
                                  <button
                                    key={tone}
                                    className={typingToneSelections[typingExercise.id]?.[index] === tone ? "active" : ""}
                                    onClick={() => {
                                      setTypingToneSelections((current) => ({
                                        ...current,
                                        [typingExercise.id]: {
                                          ...(current[typingExercise.id] ?? {}),
                                          [index]: tone,
                                        },
                                      }));
                                      setTypingResult("");
                                    }}
                                    aria-label={`${syllable.base} ${tone === 5 ? "轻声" : tone}`}
                                  >
                                    {tone === 5 ? "0" : tone}
                                  </button>
                                ))}
                              </div>
                            </div>
                          ))}
                          {groupIndex === typingSyllableGroups.length - 1 && typingExercise.source === "sentence" && /[。！？]$/.test(typingExercise.zh) && (
                            <span className="typing-sentence-stop" aria-hidden="true">{typingExercise.zh.at(-1)}</span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                {typingMode !== "beginner" && (
                  <input
                    id="pinyin-typing-input"
                    value={typingInput}
                    onChange={(event) => { setTypingInput(event.target.value); setTypingResult(""); }}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        event.preventDefault();
                        event.stopPropagation();
                      }
                    }}
                    placeholder="pinyin"
                    autoComplete="off"
                    spellCheck={false}
                    aria-label="Pinyin"
                  />
                )}
              </div>
            </div>

            <div className="typing-action-row">
              <button className="typing-icon-action" onClick={submitTypingExercise} disabled={!typingBeginnerComplete} aria-label={t.checkAnswer} title={t.checkAnswer}>✓</button>
              <CartoonArrowButton direction="next" label={ui.next} onClick={nextTypingExercise} disabled={!isCorrect} className="typing-next-action" />
            </div>
            <div className={`typing-result-bar ${showResult ? (isCorrect ? "correct" : "wrong") : ""}`} aria-live="polite">
              {showResult && <>
                <strong>{isCorrect ? "✓" : "×"}</strong>
                <span className="typing-result-icon" aria-hidden="true">{typingExercise.icon}</span>
                <span className="typing-result-word">{typingExercise.zh}</span>
                <span className="typing-result-pinyin" data-pinyin-zoom={answer} data-pinyin-speech={typingExercise.zh} role="button" tabIndex={0}>{answer}</span>
                <small className="typing-result-meaning">{learnerText(typingExercise.meaning, uiLocale, `typing.${typingExercise.id}`)}</small>
              </>}
            </div>
          </article>
        </>
      );
    }

    if (practiceLesson === "playGameList") {
      const visibleGames = gameCategoryFilter === "all"
        ? GAME_REGISTRY
        : GAME_REGISTRY.filter((game) => game.categoryId === gameCategoryFilter);
      return (
        <>
          {panelHeading}
          <div className="game-list-grid">
            {visibleGames.map((game) => (
              <button key={game.id} className={`game-list-card ${game.cardClass}`.trim()} onClick={() => chooseGame(game)}>
                {renderGameCover(game)}
                <span className="game-list-copy"><strong>{ui.labels[game.titleKey]}</strong><small>{ui.subtitles[game.titleKey]}</small></span>
              </button>
            ))}
          </div>
        </>
      );
    }

    if (practiceLesson === "playBeatChallenge") {
      return <PinyinBeatChallenge language={language} uiLocale={uiLocale} onExit={() => setPracticeLesson("playGameList")} />;
    }

    if (practiceLesson === "playRoadTrip") {
      return <PinyinRoadTrip uiLocale={uiLocale} onExit={() => setPracticeLesson("playGameList")} onPlayAudio={playRoadTripAudio} />;
    }

    if (practiceLesson === "playBingo") {
      return <PinyinBingo uiLocale={uiLocale} onExit={() => setPracticeLesson("playGameList")} onPlayAudio={playRoadTripAudio} />;
    }

    if (practiceLesson === "playUno") {
      return <PinyinUno uiLocale={uiLocale} publicPresentationMode={isPresenting} onExit={() => setPracticeLesson("playGameList")} onPlayAudio={playRoadTripAudio} />;
    }

    if (practiceLesson === "playPowerCup") {
      return <PinyinPowerCupV3 uiLocale={uiLocale} isPresenting={isPresenting} onExit={() => setPracticeLesson("playGameList")} />;
    }

    return <PinyinPotionGame language={language} uiLocale={uiLocale} onPlayPinyin={playPinyinSequence} onExit={() => setPracticeLesson("playGameList")} />;
  }

  function renderLearningPanel() {
    if (lesson === "toneIntro") {
      const toneCopy = uiTable(toneLessonCopy, uiLocale, "toneLesson");
      const activeToneIndex = toneLesson - 1;
      return (
        <>
          <div className="section-heading">
            <h2>{t.toneIntro}</h2>
            <div className="section-heading-actions">
              <span>{t.toneMatter}</span>
              {renderLearnMarkButton("tone-intro")}
            </div>
          </div>
          <article className={`know-stage tone-flight-stage tone-flight-theme-${toneLesson}`}>
            <svg className="tone-flight-chart" viewBox="0 0 720 520" role="img" aria-labelledby="tone-flight-title">
              <title id="tone-flight-title">{t.toneIntro}</title>
              <defs>
                <linearGradient id="tone-flight-field" x1="0" x2="1" y1="0" y2="1">
                  <stop offset="0%" stopColor="#f2faff" />
                  <stop offset="100%" stopColor="#fffdf2" />
                </linearGradient>
              </defs>

              <rect className="tone-flight-field" x="96" y="50" width="548" height="392" rx="26" fill="url(#tone-flight-field)" />

              <g className="tone-flight-direct-labels">
                {toneCopy.names.map((name, index) => (
                  <text
                    key={name}
                    className={`tone-flight-direct-label tone-flight-color-${index + 1} ${toneLesson === index + 1 ? "active" : ""}`}
                    x={200 + index * 135}
                    y="34"
                    textAnchor="middle"
                  >
                    {name}
                  </text>
                ))}
              </g>

              <g className="tone-flight-grid">
                {[82, 166, 250, 334, 418].map((y, index) => (
                  <g key={y}>
                    <line x1="140" y1={y} x2="626" y2={y} />
                    <text x="74" y={y + 8} textAnchor="end">{toneCopy.levels[index]}</text>
                    <text className="tone-flight-level-number" x="650" y={y + 9}>{5 - index}</text>
                  </g>
                ))}
              </g>

              {tonePathData.map((pathData, index) => (
                <path
                  key={`tone-path-${index + 1}-${toneLesson === index + 1 ? toneAnimationKey : 0}`}
                  id={`tone-flight-path-${index + 1}`}
                  className={`tone-flight-path tone-flight-color-${index + 1} ${toneLesson === index + 1 ? "active" : ""}`}
                  d={pathData}
                  pathLength={1}
                  style={{ animationDuration: `${toneDurations[index]}ms` }}
                />
              ))}

              <g
                key={`tone-mascot-${toneLesson}-${toneAnimationKey}`}
                ref={toneMascotRef}
                className="tone-flight-mascot"
                transform={`translate(${tonePointAt(toneLesson, 0).x} ${tonePointAt(toneLesson, 0).y})`}
              >
                <image
                  href={toneLesson <= 2 ? "/know/tone-eagle.png" : "/know/tone-bird.png"}
                  x={toneLesson <= 2 ? -50 : -31}
                  y={toneLesson <= 2 ? -38 : -31}
                  width={toneLesson <= 2 ? 100 : 62}
                  height={toneLesson <= 2 ? 70 : 62}
                  preserveAspectRatio="xMidYMid meet"
                />
              </g>

              <text
                className={`tone-flight-vowel tone-flight-color-${toneLesson}`}
                x={language === "zh" ? 360 : 145}
                y="500"
                textAnchor="middle"
                data-pinyin-zoom={toneVowels[activeToneIndex]}
                data-pinyin-speech={toneVowels[activeToneIndex]}
                data-pinyin-audio={toneRecordingPath(toneVowels[activeToneIndex])}
              >
                {toneVowels[activeToneIndex]}
              </text>

              {language !== "zh" && (
                <g className="tone-flight-cue">
                  <rect x="190" y="448" width="420" height="64" rx="18" />
                  <text className="tone-flight-hint" x="400" y="474" textAnchor="middle">
                    {toneCopy.hints[activeToneIndex]}
                  </text>
                  <text className="tone-flight-method" x="400" y="499" textAnchor="middle">
                    {toneCopy.methods[activeToneIndex]}
                  </text>
                </g>
              )}
            </svg>

            <div className="tone-flight-controls" aria-label={t.toneIntro}>
              {toneVowels.map((vowel, index) => (
                <button
                  key={vowel}
                  className={`tone-flight-tone-button ${toneLesson === index + 1 ? "active" : ""}`}
                  onClick={() => selectTone(index + 1)}
                  aria-pressed={toneLesson === index + 1}
                >
                  <strong>{vowel}</strong>
                  <small>{toneCopy.names[index]}</small>
                </button>
              ))}
              <button className="tone-flight-sequence" onClick={playToneSequence} disabled={toneSequenceRunning}>
                <span aria-hidden="true">▶</span>
                {toneSequenceRunning ? toneCopy.playing : toneCopy.playSequence}
              </button>
            </div>

            <div className="tone-flight-current" aria-live="polite">
              <strong>{toneCopy.names[activeToneIndex]}</strong>
              <span>{toneCopy.descriptions[activeToneIndex]}</span>
            </div>
          </article>
        </>
      );
    }

    if (lesson === "neutralTone") {
      const neutralCopy = uiTable(neutralToneUi, uiLocale, "neutralTone");
      const slideCopy = uiTable(lessonSlideUi, uiLocale, "slides");
      const stageOrder: NeutralToneStage[] = ["meaning", "pattern", "practice"];
      const neutralPracticeItems = neutralPracticePairs.flat();
      const neutralPracticeItem = neutralPracticeItems[Math.min(neutralPracticeIndex, neutralPracticeItems.length - 1)];
      const selectedNeutralAnswer = neutralPracticeAnswers[neutralPracticeItem.id];
      const neutralQuestionAnswered = selectedNeutralAnswer !== undefined;
      const neutralQuestionCorrect = neutralQuestionAnswered && selectedNeutralAnswer === neutralPracticeItem.neutral;
      const fullToneDongxiAudio = neutralDongxiAudioSource("fullTone");
      const neutralToneDongxiAudio = neutralDongxiAudioSource("neutralTone");
      const score = neutralPracticePairs
        .flat()
        .filter((item) => neutralPracticeAnswers[item.id] === item.neutral)
        .length;

      return (
        <>
          <div className="section-heading neutral-page-heading">
            <h2>{neutralCopy.title}</h2>
            <div className="section-heading-actions">
              <span>{neutralCopy.subtitle}</span>
              {renderLearnMarkButton("neutral-tone")}
            </div>
          </div>

          <div className="neutral-stage-switch" role="tablist" aria-label={neutralCopy.title}>
            {stageOrder.map((stage, index) => (
              <button
                key={stage}
                className={neutralToneStage === stage ? "active" : ""}
                onClick={() => {
                  setNeutralToneStage(stage);
                  if (stage === "practice") setNeutralPracticeIndex(0);
                }}
                role="tab"
                aria-selected={neutralToneStage === stage}
              >
                <span>{index + 1}</span>
                <strong>{neutralCopy.stages[index]}</strong>
              </button>
            ))}
          </div>

          {neutralToneStage === "meaning" && (
            <section className="neutral-meaning-stage">
              <div className="neutral-stage-heading">
                <h3>{neutralCopy.importanceTitle}</h3>
                <p>{neutralCopy.importanceBody}</p>
              </div>
              <div className="neutral-meaning-comparison">
                <article className="neutral-meaning-card full-tone">
                  <span className="neutral-card-tag">{neutralCopy.fullTone}</span>
                  <p className="neutral-word-pinyin" data-pinyin-zoom="dōngxī" data-pinyin-speech="东西方向" data-pinyin-audio={fullToneDongxiAudio} role="button" tabIndex={0}>dōng<span>xī</span></p>
                  <h4>东 西</h4>
                  <CourseImage className="neutral-meaning-illustration" src={neutralDongxiExamples.fullTone.imageSrc} alt="West and east direction compass" />
                  <small>{neutralCopy.eastWest}</small>
                  <button onClick={() => playNeutralDongxiAudio("fullTone")} aria-label={`${neutralCopy.listen} dōngxī`}>
                    <img src="/icons/listen.png" alt="" />
                  </button>
                </article>
                <span className="neutral-not-equal" aria-hidden="true">≠</span>
                <article className="neutral-meaning-card neutral-reading">
                  <span className="neutral-card-tag">{neutralCopy.neutral}</span>
                  <p className="neutral-word-pinyin" data-pinyin-zoom="dōngxi" data-pinyin-speech="这个东西" data-pinyin-audio={neutralToneDongxiAudio} role="button" tabIndex={0}>dōng<span>xi</span></p>
                  <h4>东 西</h4>
                  <CourseImage className="neutral-meaning-illustration" src={neutralDongxiExamples.neutralTone.imageSrc} alt="A box, shopping bag, and cup" />
                  <small>{neutralCopy.thing}</small>
                  <button onClick={() => playNeutralDongxiAudio("neutralTone")} aria-label={`${neutralCopy.listen} dōngxi`}>
                    <img src="/icons/listen.png" alt="" />
                  </button>
                </article>
              </div>
            </section>
          )}

          {neutralToneStage === "pattern" && (
            <section className="neutral-pattern-stage">
              <div className="neutral-stage-heading">
                <h3>{neutralCopy.patternTitle}</h3>
                <p>{neutralCopy.patternBody}</p>
              </div>
              <div className="neutral-pattern-grid">
                {neutralTonePatterns.map((pattern, index) => (
                  <article key={pattern.tone} className={`neutral-pattern-card tone-${pattern.tone}`}>
                    <header>
                      <span>{pattern.tone}</span>
                      <strong>{neutralCopy.pitchLabels[index]}</strong>
                    </header>
                    <svg viewBox="0 0 150 160" role="img" aria-label={neutralCopy.pitchLabels[index]}>
                      {[22, 52, 82, 112, 138].map((y, levelIndex) => (
                        <g key={y} className="neutral-chart-line">
                          <line x1="10" y1={y} x2="140" y2={y} />
                          <text x="146" y={y + 4} textAnchor="end">{5 - levelIndex}</text>
                        </g>
                      ))}
                      <path className="neutral-full-path" d={pattern.tonePath} />
                      <path className="neutral-light-path" d={pattern.neutralPath} />
                      <circle className="neutral-light-dot" cx="122" cy={pattern.neutralY} r="5" />
                    </svg>
                    <p>{neutralCopy.pitchNotes[index]}</p>
                    <footer>
                      <button onClick={() => speak(pattern.word)} aria-label={`${neutralCopy.listen} ${pattern.word}`}>
                        <img src="/icons/listen.png" alt="" />
                      </button>
                      <div>
                        <strong>{pattern.word}</strong>
                        <span data-pinyin-zoom={pattern.pinyin} data-pinyin-speech={pattern.word} role="button" tabIndex={0}>{pattern.pinyin}</span>
                  {uiLocale !== "zh" && <small>{learnerText(pattern.meaning, uiLocale, `neutralPattern.${pattern.word}`)}</small>}
                      </div>
                    </footer>
                  </article>
                ))}
              </div>
            </section>
          )}

          {neutralToneStage === "practice" && (
            <section className="neutral-practice-stage">
              <div className="neutral-stage-heading neutral-practice-heading">
                <div>
                  <h3>{neutralCopy.practiceTitle}</h3>
                  <p>{neutralCopy.practiceBody}</p>
                </div>
                <strong>{neutralCopy.score} {score} / {neutralPracticeItems.length}</strong>
              </div>
              <div className="neutral-practice-single">
                <span className="lesson-slide-eyebrow">{slideCopy.progress} {neutralPracticeIndex + 1} / {neutralPracticeItems.length}</span>
                <article className={`neutral-listen-card ${neutralQuestionAnswered ? (neutralQuestionCorrect ? "correct" : "wrong") : ""}`}>
                  <div className="neutral-listen-prompt">
                    <h4 className={neutralPracticeItem.sentencePrefix ? "neutral-contrast-sentence" : ""}>
                      {neutralPracticeItem.sentencePrefix && <span>{neutralPracticeItem.sentencePrefix}</span>}
                      <strong>{neutralPracticeItem.word}</strong>
                    </h4>
                    <button onClick={() => speak(neutralPracticeItem.tts)} aria-label={`${neutralCopy.listen} ${neutralPracticeItem.word}`}>
                      <img src="/icons/listen.png" alt="" />
                    </button>
                  </div>
                  {neutralPracticeItem.sentencePrefix && (
                    <div className="neutral-contrast-details">
                      <strong data-pinyin-zoom={neutralPracticeItem.pinyin} data-pinyin-speech={neutralPracticeItem.tts} role="button" tabIndex={0}>{neutralPracticeItem.pinyin}</strong>
                      <span>{neutralPracticeItem.neutral ? neutralCopy.hasNeutral : neutralCopy.noNeutral}</span>
                    </div>
                  )}
                  <div className="neutral-answer-buttons">
                    {[true, false].map((answer) => (
                      <button
                        key={String(answer)}
                        className={neutralQuestionAnswered && selectedNeutralAnswer === answer ? (answer === neutralPracticeItem.neutral ? "correct" : "wrong") : ""}
                        onClick={() => {
                          setNeutralPracticeAnswers((answers) => ({ ...answers, [neutralPracticeItem.id]: answer }));
                          if (answer === neutralPracticeItem.neutral) completeChapterItem("neutralTone", neutralPracticeItem.id);
                        }}
                      >
                        {answer ? neutralCopy.hasNeutral : neutralCopy.noNeutral}
                      </button>
                    ))}
                  </div>
                  {neutralQuestionAnswered && (
                    <div className="neutral-answer-reveal" aria-live="polite">
                      <div>
                        {!neutralPracticeItem.sentencePrefix && <strong data-pinyin-zoom={neutralPracticeItem.pinyin} data-pinyin-speech={neutralPracticeItem.tts} role="button" tabIndex={0}>{neutralPracticeItem.pinyin}</strong>}
                        {uiLocale !== "zh" && <small>{learnerText(neutralPracticeItem.meaning, uiLocale, `neutralPractice.${neutralPracticeItem.id}`)}</small>}
                      </div>
                      <span>{neutralQuestionCorrect ? neutralCopy.correct : neutralCopy.tryAgain}</span>
                    </div>
                  )}
                </article>
              </div>
              <LessonSlideNav
                index={neutralPracticeIndex}
                total={neutralPracticeItems.length}
                copy={slideCopy}
                onChange={setNeutralPracticeIndex}
              />
            </section>
          )}
        </>
      );
    }

    if (lesson === "toneSandhi") {
      const sandhiCopy = uiTable(toneSandhiUi, uiLocale, "toneSandhi");
      const slideCopy = uiTable(lessonSlideUi, uiLocale, "slides");
      const toneSandhiTopicIndex: Record<ToneSandhiTopic, 0 | 1 | 2> = { third: 0, bu: 1, yi: 2 };
      const activeToneSandhiTitle = sandhiCopy.topics[toneSandhiTopicIndex[toneSandhiTopic]];
      const thirdPracticeItem = thirdTonePracticeItems[Math.min(toneSandhiPracticeIndex, thirdTonePracticeItems.length - 1)];
      const thirdPracticeAnswer = toneSandhiAnswers[thirdPracticeItem.id];
      const thirdPracticeAnswered = thirdPracticeAnswer !== undefined;
      const thirdPracticeCorrect = thirdPracticeAnswered && thirdPracticeAnswer === thirdPracticeItem.correct;
      return (
        <>
          <div className="section-heading sandhi-page-heading">
            <h2>{activeToneSandhiTitle}</h2>
            <div className="section-heading-actions">
              {renderLearnMarkButton(`tone-sandhi-${toneSandhiTopic}`)}
            </div>
          </div>

          <div className="sandhi-topic-tabs" role="tablist" aria-label={sandhiCopy.title}>
            {(["third", "bu", "yi"] as ToneSandhiTopic[]).map((topic, index) => (
              <button
                key={topic}
                className={toneSandhiTopic === topic ? "active" : ""}
                onClick={() => {
                  setToneSandhiTopic(topic);
                  setToneSandhiStage("learn");
                  setThirdToneLearnIndex(0);
                  setToneSandhiPracticeIndex(0);
                }}
                role="tab"
                aria-selected={toneSandhiTopic === topic}
              >
                <strong>{sandhiCopy.topics[index]}</strong>
              </button>
            ))}
          </div>

          <div className="sandhi-learn-practice-switch" role="tablist" aria-label={sandhiCopy.title}>
            <button
              className={toneSandhiStage === "learn" ? "active" : ""}
              onClick={() => {
                setToneSandhiStage("learn");
                setThirdToneLearnIndex(0);
              }}
              role="tab"
              aria-selected={toneSandhiStage === "learn"}
            >
              {sandhiCopy.learn}
            </button>
            <button
              className={toneSandhiStage === "practice" ? "active" : ""}
              onClick={() => {
                setToneSandhiStage("practice");
                setToneSandhiPracticeIndex(0);
              }}
              role="tab"
              aria-selected={toneSandhiStage === "practice"}
            >
              {sandhiCopy.practice}
            </button>
          </div>

          {toneSandhiTopic === "third" && (
            <section className="sandhi-third-section">
              {(() => {
                const thirdCopy = thirdTonePageCopy[uiLocale];
                return <>
              {toneSandhiStage === "learn" && (
                <div className="sandhi-third-learn">
                  {thirdToneLearnIndex === 0 ? (
                    <>
                  <div className="sandhi-third-main tone-comparison-page">
                    <div className="sandhi-demo-grid">
                      <ToneComparisonCard
                        title={sandhiCopy.writtenForm}
                        pinyin={<span data-pinyin-zoom="nǐ hǎo" data-pinyin-speech="你好" data-pinyin-audio={manualRecordingPath("你好")} role="button" tabIndex={0}>nǐ hǎo</span>}
                        graph={<ToneGraph tones={[214, 214]} mode="pair" labels={["nǐ", "hǎo"]} ariaLabel={`${sandhiCopy.writtenForm}: nǐ hǎo`} />}
                        onPlay={() => playTextAudio("你好", "Ní hǎo")}
                        listenLabel={`${sandhiCopy.listen} 你好`}
                      />
                      <div className="sandhi-change-arrow" aria-hidden="true"><span>→</span></div>
                      <ToneComparisonCard
                        title={sandhiCopy.actualSound}
                        pinyin={<span data-pinyin-zoom="ní hǎo" data-pinyin-speech="你好" data-pinyin-audio={manualRecordingPath("你好")} role="button" tabIndex={0}><em>ní</em> hǎo</span>}
                        graph={<ToneGraph tones={[35, 214]} mode="pair" labels={["ní", "hǎo"]} ariaLabel={`${sandhiCopy.actualSound}: ní hǎo`} />}
                        accent="spoken"
                        onPlay={() => playTextAudio("你好", "Ní hǎo")}
                        listenLabel={`${sandhiCopy.listen} 你好`}
                      />
                    </div>
                  </div>

                  <div className="sandhi-third-formula" aria-label={sandhiCopy.twoThirds}>
                    <span>3</span><b>+</b><span>3</span><b>→</b><em>2</em><b>+</b><span>3</span>
                  </div>
                  <div className="sandhi-third-page-example">
                    <button onClick={() => playTextAudio("你好", "Ní hǎo")} aria-label={`${sandhiCopy.listen} 你好`}><img src="/icons/listen.png" alt="" /></button>
                    <span data-pinyin-zoom="nǐ hǎo" data-pinyin-speech="你好" data-pinyin-audio={manualRecordingPath("你好")} role="button" tabIndex={0}>nǐ hǎo</span>
                    <b>→</b>
                    <strong data-pinyin-zoom="ní hǎo" data-pinyin-speech="你好" data-pinyin-audio={manualRecordingPath("你好")} role="button" tabIndex={0}>ní hǎo</strong>
                  </div>
                  <p className="sandhi-third-page-note">{thirdCopy.twoThirdsNote}</p>
                    </>
                  ) : (
                    <>
                      <div className="sandhi-half-third-page tone-comparison-page">
                        <div className="sandhi-demo-grid">
                          <ToneComparisonCard
                            title={thirdCopy.fullThirdTitle}
                            pinyin="hěn"
                            graph={<ToneGraph tones={[214]} labels={["hěn"]} ariaLabel={thirdCopy.fullThirdGraph} />}
                            onPlay={() => speak("很")}
                            listenLabel={`${sandhiCopy.listen} 很`}
                          />
                          <div className="sandhi-change-arrow" aria-hidden="true"><span>→</span></div>
                          <ToneComparisonCard
                            title={thirdCopy.halfThirdTitle}
                            pinyin={<em>hěn</em>}
                            graph={<ToneGraph tones={[21]} labels={["hěn"]} ariaLabel={thirdCopy.halfThirdGraph} />}
                            accent="spoken"
                            onPlay={() => speak("很")}
                            listenLabel={`${sandhiCopy.listen} 很`}
                          />
                        </div>
                      </div>
                      <div className="sandhi-third-formula sandhi-half-third-formula" aria-label={sandhiCopy.halfThird}>
                        <span>{sandhiCopy.halfThird}</span><b>→</b><em>{thirdCopy.halfThirdLabel}</em>
                      </div>
                      <div className="sandhi-half-third-examples">
                        {halfThirdExamples.map((example) => (
                          <article key={example.word}>
                            <button onClick={() => speak(example.word)} aria-label={`${sandhiCopy.listen} ${example.word}`}><img src="/icons/listen.png" alt="" /></button>
                            <strong data-pinyin-zoom={example.pinyin} data-pinyin-speech={example.word} role="button" tabIndex={0}>{renderPinyinText(example.pinyin)}</strong>
                            <small>{example.word}</small>
                          </article>
                        ))}
                      </div>
                      <p className="sandhi-third-page-note">{thirdCopy.halfThirdNote}</p>
                    </>
                  )}
                  <LessonSlideNav index={thirdToneLearnIndex} total={2} copy={slideCopy} onChange={setThirdToneLearnIndex} />
                </div>
              )}

              {toneSandhiStage === "practice" && (
                <div className="sandhi-third-practice">
                  <div className="sandhi-practice-grid lesson-single-question">
                    <article className={`sandhi-practice-card ${thirdPracticeAnswered ? (thirdPracticeCorrect ? "correct" : "wrong") : ""}`}>
                      <span className="sandhi-question-number">{String(toneSandhiPracticeIndex + 1).padStart(2, "0")}</span>
                      <div className="sandhi-word-line">
                        <div>
                          <h4>{thirdPracticeItem.word}</h4>
                        </div>
                        <button onClick={() => speak(thirdPracticeItem.word)} aria-label={`${sandhiCopy.listen} ${thirdPracticeItem.word}`}>
                          <img src="/icons/listen.png" alt="" />
                        </button>
                      </div>
                      <p className="sandhi-practice-pinyin" aria-label={thirdCopy.chooseFirstTone}>
                        {thirdPracticeItem.written.split(/\s+/u).map((syllable, index) => (
                          <span key={`${thirdPracticeItem.id}-${syllable}`} className={index === 0 ? "tone-to-judge" : ""}>
                            {renderPinyinText(index === 0 ? stripDisplayTone(syllable) : syllable)}
                          </span>
                        ))}
                      </p>
                      <div className="sandhi-choice-row">
                        {thirdPracticeItem.choices.map((choice, choiceIndex) => (
                          <button
                            key={choice}
                            className={thirdPracticeAnswered && thirdPracticeAnswer === choiceIndex ? (choiceIndex === thirdPracticeItem.correct ? "correct" : "wrong") : ""}
                            onClick={() => {
                              setToneSandhiAnswers((answers) => ({ ...answers, [thirdPracticeItem.id]: choiceIndex }));
                              if (choiceIndex === thirdPracticeItem.correct) completeChapterItem("toneSandhi", `third-${thirdPracticeItem.id}`);
                            }}
                          >
                            <span>{choice}</span>
                          </button>
                        ))}
                      </div>
                      <div className="sandhi-answer-feedback sandhi-pronunciation-note" aria-live="polite">
                        {thirdPracticeAnswered ? (
                          thirdPracticeCorrect ? (
                            <>
                              <strong>✓ {sandhiCopy.actualSound}: {thirdPracticeItem.choices[thirdPracticeItem.correct]}</strong>
                              <small>{thirdCopy.written}: {thirdPracticeItem.written}</small>
                            </>
                          ) : sandhiCopy.tryAgain
                        ) : ""}
                      </div>
                    </article>
                  </div>
                  <LessonSlideNav
                    index={toneSandhiPracticeIndex}
                    total={thirdTonePracticeItems.length}
                    copy={slideCopy}
                    onChange={setToneSandhiPracticeIndex}
                  />
                </div>
              )}
                </>;
              })()}
            </section>
          )}

          {toneSandhiTopic === "bu" && (
            <WordSandhiModule
              type="bu"
              language={language}
              locale={uiLocale}
              copy={sandhiCopy}
              slideCopy={slideCopy}
              stage={toneSandhiStage}
              practiceIndex={toneSandhiPracticeIndex}
              answers={toneSandhiAnswers}
              onPracticeIndexChange={setToneSandhiPracticeIndex}
              onAnswer={(id, answer) => answerWordSandhi("bu", id, answer)}
              onSpeak={speak}
              onPlayPinyinSequence={playPinyinSequence}
              onPlayTextAudio={playTextAudio}
            />
          )}

          {toneSandhiTopic === "yi" && (
            <WordSandhiModule
              type="yi"
              language={language}
              locale={uiLocale}
              copy={sandhiCopy}
              slideCopy={slideCopy}
              stage={toneSandhiStage}
              practiceIndex={toneSandhiPracticeIndex}
              answers={toneSandhiAnswers}
              onPracticeIndexChange={setToneSandhiPracticeIndex}
              onAnswer={(id, answer) => answerWordSandhi("yi", id, answer)}
              onSpeak={speak}
              onPlayPinyinSequence={playPinyinSequence}
              onPlayTextAudio={playTextAudio}
            />
          )}
        </>
      );
    }

    if (lesson === "knowIntro") {
      const allPartsRevealed = ["initial", "final", "tone"].every((part) => revealedKnowParts.includes(part as KnowPart));
      return (
        <>
          <div className="section-heading">
            <h2>{t.knowIntro}</h2>
            <span>{knowStep === "hello" ? t.chineseSyllables : t.pinyinParts}</span>
          </div>
          <article className={`know-stage know-stage-${knowStep}`}>
            {knowStep === "hello" && (
              <div className="know-hello">
                <div className="know-hello-art">
                  <img className="know-giraffe" src="/examples/nihao.png" alt="" />
                </div>
                <div className="know-speech">
                  <button className="know-hanzi-button" onClick={() => setKnowStep("parts")} aria-label={t.tapHao}>
                    <span className="know-syllable-pair">
                      <span className="know-pinyin-syllable">Nǐ</span>
                      <span className="know-hanzi-char">你</span>
                    </span>
                    <span className="know-syllable-pair hao">
                      <span className="know-pinyin-syllable">hǎo</span>
                      <strong className="know-hanzi-char">好</strong>
                    </span>
                  </button>
                  {language !== "zh" && <small>{t.helloMeaning}</small>}
                  <em>{t.tapHao}</em>
                  <button className="know-listen-button" onClick={() => playTextAudio("你好", "Ní hǎo")} aria-label={t.speak}>
                    <img src="/icons/listen.png" alt="" />
                  </button>
                </div>
              </div>
            )}

            {knowStep === "parts" && (
              <div className="know-parts pinyin-compose-stage">
                <div className="know-core pinyin-compose-canvas" ref={pinyinStructureStageRef}>
                  <div className="know-composition-row">
                    <div className="know-side-module initial">
                      <div className="know-zone-label initial"><strong>{t.initialPart}</strong><small>Initial</small></div>
                      <button className={`know-part mascot initial ${revealedKnowParts.includes("initial") ? "bumped" : ""}`} onClick={() => handleKnowPartClick("initial")} aria-label={t.initialPart}>
                        <img src="/know/initial-baby.png" alt="" />
                      </button>
                    </div>
                    <div className="know-syllable-column">
                      <div className="know-hao">
                        <button
                          className={`initial part-${activeKnowPart === "initial" ? "active" : revealedKnowParts.includes("initial") ? "done" : "idle"}${activeKnowAudioPart === "initial" ? " is-playing" : ""}`}
                          onClick={() => handleKnowPartClick("initial")}
                          aria-label={`${t.initialPart}: h`}
                        >
                          h
                        </button>
                        <span className={`final-group pinyin-final-box part-${activeKnowPart === "final" ? "active" : revealedKnowParts.includes("final") ? "done" : "idle"}${activeKnowAudioPart === "final" ? " is-playing" : ""}`}>
                          <span
                            className="final-word final-word--ao"
                            role="button"
                            tabIndex={0}
                            onClick={() => handleKnowPartClick("final")}
                            onKeyDown={(event) => {
                              if (event.key === "Enter" || event.key === " ") {
                                event.preventDefault();
                                handleKnowPartClick("final");
                              }
                            }}
                            aria-label={`${t.finalPart}: ${pinyinStructureFinal}`}
                          >
                            <span className="final-letter tone-target" ref={pinyinStructureToneAnchorRef} data-tone-anchor>
                              {pinyinStructureToneLetter}
                              <button
                                className={`tone-hit-area${activeKnowAudioPart === "tone" ? " is-playing" : ""}`}
                                onClick={(event) => {
                                  event.stopPropagation();
                                  handleKnowPartClick("tone");
                                }}
                                aria-label={`${t.tonePart}: hǎo`}
                              />
                            </span>
                            {pinyinStructureRemainingLetters.map((letter, index) => (
                              <span className={`final-letter final-letter--${letter}`} key={`${letter}-${index}`}>{letter}</span>
                            ))}
                          </span>
                        </span>
                      </div>
                    </div>
                    <div className="know-side-module final">
                      <div className="know-zone-label final"><strong>{t.finalPart}</strong><small>Final</small></div>
                      <button className={`know-part mascot final ${revealedKnowParts.includes("final") ? "bumped" : ""}`} onClick={() => handleKnowPartClick("final")} aria-label={t.finalPart}>
                        <img src="/know/final-baby.png" alt="" />
                      </button>
                    </div>
                  </div>
                  <div className="know-tone-group" style={pinyinStructureToneAnchorX === null ? undefined : { left: pinyinStructureToneAnchorX }}>
                    <div className="know-zone-label tone"><strong>{t.tonePart}</strong><small>Tone</small></div>
                    <button className={`know-part shell tone ${revealedKnowParts.includes("tone") ? "bumped" : ""}`} onClick={() => handleKnowPartClick("tone")} aria-label={t.tonePart}>
                      <img src="/know/tone-shell.png" alt="" />
                    </button>
                    <span className="know-structure-arrow" aria-hidden="true">↓</span>
                  </div>
                </div>
                <div className="know-parts-actions">
                  <button className="know-back-button" onClick={() => { setKnowStep("hello"); setRevealedKnowParts([]); setActiveKnowPart(null); }}>
                    {t.back}
                  </button>
                  <button className="know-combine-button" disabled={!allPartsRevealed} onClick={() => { playKnowPartAudio("tone"); setKnowStep("combine"); completeChapterItem("knowIntro", "structure"); }}>
                    {t.combineParts}
                  </button>
                </div>
              </div>
            )}

            {knowStep === "combine" && (
              <div className="know-combine">
                <div className="know-complete-scene">
                  <div className="know-complete-syllable" data-pinyin-zoom="hǎo" data-pinyin-speech="好" role="button" tabIndex={0}>
                    <span className="complete-initial">h</span>
                    <span className="complete-final complete-vowel-anchor">
                      <span>a</span>
                      <span className="complete-tone-shape" aria-label={t.tonePart}>
                        <svg viewBox="0 0 92 52" aria-hidden="true">
                          <path d="M12 15 C31 34 40 38 46 38 C52 38 61 34 80 15" />
                        </svg>
                      </span>
                    </span>
                    <span className="complete-final">o</span>
                  </div>
                  <img className="complete-otters" src="/know/initial-final.png" alt="" />
                  <img className="complete-shell" src="/know/tone-shell.png" alt="" />
                </div>
                <div className="know-summary-formula">
                  <span className="formula-initial">{t.initialPart}</span>
                  <b>+</b>
                  <span className="formula-final-tone">
                    <span className="formula-final">{t.finalPart}</span>
                    <b>+</b>
                    <span className="formula-tone">{t.tonePart}</span>
                  </span>
                  <b>=</b>
                  <strong>{t.pinyinWhole}</strong>
                </div>
                <p className="know-complete-caption">{t.completePinyin}</p>
                <button className="know-replay" onClick={() => { setKnowStep("hello"); setRevealedKnowParts([]); }}>{t.replay}</button>
              </div>
            )}
          </article>
        </>
      );
    }

    if (lesson === "initials") {
      const pronunciation = languagePack.initials.pronunciation[selectedCard] ?? {};
      const example = languagePack.initials.examples[selectedCard] ?? languagePack.initials.examples.b;
      const pinyinParts = splitPinyinForInitial(example.pinyin, selectedCard);
      const referenceText = pronunciationMode ? pronunciation[pronunciationMode] ?? (pronunciationMode === "en" ? "No exact sound" : "같은 발음 없음") : "";
      const pinyinClassName = example.pinyin.length > 7 ? "example-pinyin long" : "example-pinyin";
      const wordClassName = example.word.length > 3 ? "example-word long" : "example-word";
      const resolvedExampleMeaning = learnerText(example.meaning, uiLocale, `tone.example.${example.word}`);
      const exampleMeaning = resolvedExampleMeaning === example.word ? learnerText(example.meaning, "en", `tone.example.${example.word}`) : resolvedExampleMeaning;
      const exampleAudioSources = initialExampleRecordingSources(selectedCard);
      const exampleAudio = exampleAudioSources[0];
      const mnemonicArt = initialMnemonicArt[selectedCard];
      return (
        <>
          <div className="section-heading"><h2>{t.initials}</h2><span>23</span></div>
          <div className="initial-picker">
            <div className="initial-row-grid">
              {languagePack.initials.rows.map((row, rowIndex) => (
                <div key={row.join("-")} className={`initial-row initial-row-${rowIndex + 1}`}>
                  {row.map((item) => (
                    <button key={item} className={selectedCard === item ? "pinyin-card selected" : "pinyin-card"} onClick={() => selectInitialCard(item)}>
                      <strong>{item}</strong>
                    </button>
                  ))}
                </div>
              ))}
            </div>
            <div className="initial-side-grid">
              {languagePack.initials.sideRows.map((row) => (
                <div key={row.join("-")} className="initial-side-row">
                  {row.map((item) => (
                    <button key={item} className={selectedCard === item ? "pinyin-card selected" : "pinyin-card"} onClick={() => selectInitialCard(item)}>
                      <strong>{item}</strong>
                    </button>
                  ))}
                </div>
              ))}
            </div>
          </div>
          <article className="detail-card initial-detail-card">
            <div className="initial-letter-panel">
              <h3
                className={`initial-letter initial-letter-${selectedCard}`}
                data-pinyin-zoom={selectedCard}
                data-pinyin-speech={selectedCard}
                data-pinyin-audio={initialRecordingPath(selectedCard)}
              >
                {selectedCard}
              </h3>
              <div className="detail-actions">
                <button className="icon-action listen-action" onClick={() => playInitialAudio(selectedCard)} aria-label={t.speak} title={t.speak}>
                  <img src="/icons/listen.png" alt="" />
                </button>
                <button className={`icon-action learned-action mark-${getLearnMarkState(`initial-${selectedCard}`)}`} onClick={() => markLearned(`initial-${selectedCard}`)} aria-label={getLearnMarkState(`initial-${selectedCard}`) === "none" ? t.learned : t.completed}>
                  <img src="/icons/check.png" alt="" />
                </button>
              </div>
            </div>
            <div className="pronunciation-panel">
              <div className="reference-switcher reference-row">
                <button className={pronunciationMode === "ko" ? "active" : ""} onClick={() => setPronunciationMode(pronunciationMode === "ko" ? null : "ko")}>한</button>
                <div className={`reference-result ${pronunciationMode ? `reference-result-${pronunciationMode}` : "empty"}`}>
                  {referenceText}
                </div>
                <button className={pronunciationMode === "en" ? "active" : ""} onClick={() => setPronunciationMode(pronunciationMode === "en" ? null : "en")}>ENG</button>
              </div>
              <div className="initial-card-bottom">
                <div className="example-image-card" aria-label={`${selectedCard} 示例图片`}>
                  {example.image ? (
                    <CourseImage
                      className="uploaded-initial-image"
                      src={example.image}
                      alt={`${example.word} 插图`}
                      loading="eager"
                      priority
                    />
                  ) : mnemonicArt ? (
                    <div
                      className="initial-mnemonic-art"
                      role="img"
                      aria-label={mnemonicArt.alt}
                      style={{ backgroundImage: `url(${mnemonicArt.src})`, backgroundPosition: mnemonicArt.position }}
                    />
                  ) : (
                    <div className="picture-placeholder" aria-hidden="true"><div className="art-bubble">🖼</div></div>
                  )}
                </div>
                <div className="hanzi-word-card">
                  <p className={pinyinClassName} data-pinyin-zoom={example.pinyin} data-pinyin-speech={example.word} data-pinyin-audio={exampleAudio} role="button" tabIndex={0} onClick={(event) => { event.stopPropagation(); playInitialExampleAudio(selectedCard); }} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); event.stopPropagation(); playInitialExampleAudio(selectedCard); } }}>{pinyinParts.before}<span>{pinyinParts.focus}</span>{pinyinParts.after}</p>
                  <p className={wordClassName}>{example.word}</p>
                  <small>{exampleMeaning}</small>
                </div>
              </div>
            </div>
          </article>
        </>
      );
    }

    if (lesson === "overall") {
      return (
        <>
          <div className="section-heading"><h2>{t.overall}</h2><span>16</span></div>
          <div className="overall-picker">
            {overallGroups.map((group) => (
              <div key={group.key} className={`overall-group overall-group-${group.key}`}>
                {group.rows.map((row) => (
                  <div key={row.join("-")} className="overall-row">
                    {row.map((item) => (
                      <button
                        key={item}
                        className={selectedOverall === item ? "overall-chip selected" : "overall-chip"}
                        onClick={() => selectOverallSyllable(item)}
                      >
                        {item}
                      </button>
                    ))}
                  </div>
                ))}
              </div>
            ))}
          </div>
          <article className="overall-study-card">
            <div className="overall-letter-panel">
            <h3 className={selectedOverall.length >= 4 ? "overall-letter long" : selectedOverall.length === 3 ? "overall-letter medium" : "overall-letter"} data-pinyin-zoom={selectedOverall} data-pinyin-speech={selectedOverall}>{selectedOverall}</h3>
            <div className="detail-actions">
                <button className="icon-action listen-action" onClick={() => playPinyinAudio(selectedOverall)} aria-label={t.speak} title={t.speak}>
                  <img src="/icons/listen.png" alt="" />
                </button>
                <button className={`icon-action learned-action mark-${getLearnMarkState(`overall-${selectedOverall}`)}`} onClick={() => markLearned(`overall-${selectedOverall}`)} aria-label={getLearnMarkState(`overall-${selectedOverall}`) === "none" ? t.learned : t.completed}>
                  <img src="/icons/check.png" alt="" />
                </button>
              </div>
            </div>
            <div className="tone-layout tone-drill overall-tone-grid">
              {toneCards(selectedOverall).map((tone, index) => (
              <button key={tone} className={`tone-card overall-tone-card ${activeComparisonPinyin === tone ? "active" : ""}`} data-pinyin-zoom={tone} data-pinyin-speech={tone} data-pinyin-audio={pinyinRecordingPath(tone)} data-pinyin-interaction="compare">
                  <ToneCardContent toneText={tone} toneNumber={index + 1} maxSize={58} minSize={36} />
                </button>
              ))}
            </div>
          </article>
        </>
      );
    }

    if (lesson === "spellingSingle" || lesson === "spellingCompound") {
      const category = lesson === "spellingSingle" ? "simple" : "compound";
      const finals = finalCategoryData[category];
      const activeFinal = finals.includes(selectedFinal) ? selectedFinal : finals[0];
      return (
        <>
          <div className="section-heading">
            <h2>{lesson === "spellingSingle" ? t.spellingSingle : t.spellingCompound}</h2>
            <div className="section-heading-actions"><span>{t.spellingHint}</span>{renderLearnMarkButton(`final-${activeFinal}`)}</div>
          </div>
          <div className="final-selector">
            {finals.map((item) => (
              <button key={item} className={activeFinal === item ? "active" : ""} onClick={() => selectFinalForStudy(item)}>{item}</button>
            ))}
          </div>
          <div className="tone-layout tone-drill">
            {toneCards(activeFinal).map((tone, index) => (
              <button key={tone} className={`tone-card ${activeComparisonPinyin === tone ? "active" : ""}`} data-pinyin-zoom={tone} data-pinyin-speech={tone} data-pinyin-audio={finalRecordingPath(tone)} data-pinyin-interaction="compare">
                <ToneCardContent toneText={tone} toneNumber={["一声", "二声", "三声", "四声"][index]} />
              </button>
            ))}
          </div>
        </>
      );
    }

    if (lesson === "spellLab") {
      const spellEntry = getSpellSyllable(selectedSpellInitial, selectedSpellFinal);
      const spellStatus = getSpellResultStatus(selectedSpellInitial, selectedSpellFinal);
      const combinedSyllable = spellEntry?.syllable ?? "";
      const tones = syllableToneCards(combinedSyllable);
      const hasSyllableRecording = Boolean(pinyinRecordingPath(combinedSyllable));
      const correctionFinal = spellFinalCorrections[`${selectedSpellInitial}+${selectedSpellFinal}`];
      const syllableLengthClass = combinedSyllable.length >= 6
        ? "extra-long"
        : combinedSyllable.length === 5
          ? "long"
          : combinedSyllable.length === 4
            ? "medium"
            : "short";
      return (
        <>
          <div className="section-heading">
            <h2>{t.spellLab}</h2>
            <span>{t.spellHint}</span>
          </div>
          <article className="spell-lab">
            <section className="spell-bank spell-initial-bank">
              <h3>{t.chooseInitial}</h3>
              <div className="spell-chip-grid spell-initial-grid">
                {initials.map((item) => (
                  <button
                    key={item}
                    className={selectedSpellInitial === item ? "active" : ""}
                    onClick={() => setSelectedSpellInitial(item)}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </section>
            <section className={`spell-result ${spellStatus}`}>
              <div className="spell-formula">
                <span {...(selectedSpellInitial ? {
                  "data-pinyin-zoom": selectedSpellInitial,
                  "data-pinyin-speech": selectedSpellInitial,
                  role: "button",
                  tabIndex: 0,
                } : {})}>{selectedSpellInitial || "—"}</span>
                <b>+</b>
                <span {...(selectedSpellFinal ? {
                  "data-pinyin-zoom": spellFinalLabel(selectedSpellFinal),
                  "data-pinyin-speech": spellFinalLabel(selectedSpellFinal),
                  role: "button",
                  tabIndex: 0,
                } : {})}>{spellFinalLabel(selectedSpellFinal) || "—"}</span>
              </div>
              <div className={`spell-syllable ${syllableLengthClass}`} {...(combinedSyllable ? {
                "data-pinyin-zoom": combinedSyllable,
                "data-pinyin-speech": combinedSyllable,
                role: "button",
                tabIndex: 0,
              } : {})}><SafePinyinText text={combinedSyllable || "—"} maxFontSize={132} minFontSize={22} heightFit={false} /></div>
              <div className="spell-result-copy">
                <p>{spellStatus === "pending"
                  ? t.spellPending
                  : spellStatus === "common"
                    ? t.validSyllable
                    : spellStatus === "rare"
                      ? t.spellRare
                      : t.invalidSyllable}</p>
                {spellStatus === "rare" && <small>{t.spellRareHint}</small>}
                {spellStatus === "invalid" && correctionFinal && (
                  <button className="spell-correction" onClick={() => setSelectedSpellFinal(correctionFinal)}>
                    {t.spellCorrection}: {spellFinalLabel(correctionFinal)}
                  </button>
                )}
              </div>
              {spellStatus === "common" && (
                <button
                  className="spell-main-listen"
                  onClick={() => { if (playPinyinAudio(combinedSyllable)) completeChapterItem("spellLab", "valid-syllable"); }}
                  disabled={!hasSyllableRecording}
                  aria-label={hasSyllableRecording ? t.speak : t.spellAudioUnavailable}
                  title={hasSyllableRecording ? t.speak : t.spellAudioUnavailable}
                >
                  <img src="/icons/listen.png" alt="" />
                </button>
              )}
            </section>
            <section className="spell-bank spell-final-bank">
              <h3>{t.chooseFinal}</h3>
              <div className="spell-final-groups">
                {(Object.keys(syllableGroupLabels[language]) as SyllableGroupKey[]).map((groupKey) => (
                  <div key={groupKey} className={`spell-final-group spell-final-group-${groupKey}`}>
                    <span>{uiText(syllableGroupLabels[language][groupKey], uiLocale, `spell.groups.${groupKey}`)}</span>
                    <div className="spell-chip-grid">
                      {spellFinals.filter((item) => item.group === groupKey).map((item) => (
                        (() => {
                          const finalStatus = getSpellResultStatus(selectedSpellInitial, item.final);
                          const isSelected = selectedSpellFinal === item.final;
                          const isAvailable = !selectedSpellInitial || finalStatus === "common";
                          return (
                            <button
                              key={item.final}
                              className={`${isSelected ? "active" : ""} ${selectedSpellInitial ? `status-${finalStatus}` : ""}`}
                              onClick={() => setSelectedSpellFinal(item.final)}
                              disabled={!isAvailable && !isSelected}
                              title={finalStatus === "rare" ? t.spellRare : finalStatus === "invalid" ? t.invalidSyllable : undefined}
                            >
                              {spellFinalLabel(item.final)}
                            </button>
                          );
                        })()
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </article>
          <div className="spell-tone-grid">
            {spellStatus === "common" ? tones.map((tone, index) => {
              const audio = pinyinRecordingPath(tone);
              return (
                <button
                  key={tone}
                  className={`spell-tone-card ${syllableLengthClass} ${activeComparisonPinyin === tone ? "active" : ""} ${audio ? "" : "disabled"}`}
                  disabled={!audio}
                  {...(audio ? {
                    "data-pinyin-zoom": tone,
                    "data-pinyin-speech": tone,
                    "data-pinyin-audio": audio,
                    "data-pinyin-interaction": "compare",
                  } : {})}
                  onClick={() => completeChapterItem("spellLab", "valid-syllable")}
                  title={audio ? tone : t.spellAudioUnavailable}
                >
                  <ToneCardContent toneText={tone} toneNumber={index + 1} maxSize={52} minSize={18} />
                </button>
              );
            }) : [1, 2, 3, 4].map((tone) => (
              <button key={tone} className="spell-tone-card disabled" disabled>
                <ToneCardContent toneText="—" toneNumber={tone} maxSize={52} minSize={18} />
              </button>
            ))}
          </div>
        </>
      );
    }

    if (lesson === "speak") {
      const ui = uiTable(speakingUi, uiLocale, "speak");
      if (!selectedSpeakTopic) {
        return (
          <>
            <div className="section-heading speak-home-heading">
              <h2>{ui.title}</h2>
              <span>{ui.subtitle}</span>
            </div>
            <div className="speak-topic-grid">
              {speakingTopics.map((topic) => {
                const completedCount = topic.items.filter((_, index) => speakCompleted.includes(`${topic.key}-${index}`)).length;
                const progress = Math.round((completedCount / topic.items.length) * 100);
                return (
                  <button
                    key={topic.key}
                    className={`speak-topic-card speak-topic-${topic.key}`}
                    onClick={() => openSpeakingTopic(topic.key)}
                  >
                    <span className="speak-topic-count">{topic.items.length}</span>
                    <span className="speak-topic-icon" aria-hidden="true">{topic.icon}</span>
                    <strong>{learnerText(topic.label, uiLocale, `speak.topic.${topic.key}`)}</strong>
                    <small>{topic.items.slice(0, 4).map((item) => item.word).join(" · ")}</small>
                    <span className="speak-topic-progress" aria-label={`${ui.progress} ${completedCount} / ${topic.items.length}`}>
                      <span style={{ width: `${progress}%` }} />
                    </span>
                    <em>{completedCount} / {topic.items.length}</em>
                  </button>
                );
              })}
            </div>
            <button
              className="speak-self-intro-cta"
              onClick={() => {
                setSection("practice");
                choosePractice("selfIntroSpeaking");
              }}
            >
              <span>✦</span>
              <div>
                <strong>{ui.selfIntro}</strong>
                <small>{ui.selfIntroHint}</small>
              </div>
              <b>{ui.startSelfIntro} →</b>
            </button>
          </>
        );
      }

      const topic = speakingTopics.find((item) => item.key === selectedSpeakTopic) ?? speakingTopics[0];
      const wordIndex = Math.min(selectedSpeakWordIndices[topic.key] ?? 0, topic.items.length - 1);
      const activeWord = topic.items[wordIndex];
      const patternIndex = Math.min(selectedSpeakPatternIndices[topic.key] ?? 0, topic.patterns.length - 1);
      const activePattern = topic.patterns[patternIndex];
      const topicSlotValues = speakSlotValues[topic.key] ?? {};
      const rawPatternResult = buildSpeakingPatternResult(topic, activePattern, topicSlotValues, speakFamilyMembers, uiLocale);
      const activePatternResult = speakInputComposing
        ? { ...rawPatternResult, hanzi: activePattern.zh, writtenPinyin: activePattern.pinyin, displayPinyin: activePattern.pinyin, validationState: "empty" as const, audioPinyin: undefined }
        : rawPatternResult;
      const isVerbTopic = topic.key === "verbs";
      const familySayItPatternIndex = topic.key === "family" ? topic.patterns.findIndex((pattern) => pattern.slot?.kind === "familyMember") : -1;
      const sayItPatternIndex = isVerbTopic
        ? 0
        : familySayItPatternIndex >= 0
          ? familySayItPatternIndex
          : Math.min(sayItPatternIndices[topic.key] ?? patternIndex, topic.patterns.length - 1);
      const sayItPattern = topic.patterns[sayItPatternIndex];
      const sayItTopicSlotValues = sayItSlotValues[topic.key] ?? {};
      const rawSayItResult = isVerbTopic ? null : buildSpeakingPatternResult(topic, sayItPattern, sayItTopicSlotValues, sayItFamilyMembers, uiLocale);
      const sayItItemIndex = isVerbTopic ? wordIndex : Number(sayItTopicSlotValues[sayItPattern.slot?.id ?? ""] ?? wordIndex);
      const sayItItem = topic.items[sayItItemIndex] ?? activeWord;
      const sayResult: SpeakPatternResult = topic.key === "daily"
        ? {
          hanzi: activeWord.sentence.zh,
          writtenPinyin: activeWord.sentence.pinyin,
          displayPinyin: activeWord.sentence.pinyin,
          translation: learnerText(activeWord.sentence.meaning, uiLocale, `speak.${topic.key}.${activeWord.word}.example`),
          audioPinyin: activeWord.sentence.audioPinyin,
          validationState: "complete",
        }
        : isVerbTopic
          ? {
            hanzi: activeWord.sentence.zh,
            writtenPinyin: activeWord.sentence.pinyin,
            displayPinyin: activeWord.sentence.pinyin,
            translation: learnerText(activeWord.sentence.meaning, uiLocale, `speak.${topic.key}.${activeWord.word}.example`),
            audioPinyin: activeWord.sentence.audioPinyin,
            validationState: "complete",
          }
        : topic.key === "family" && rawSayItResult?.validationState === "complete"
          ? { ...rawSayItResult!, audioPinyin: sayItItem.sentence.audioPinyin }
          : rawSayItResult ?? {
            hanzi: sayItPattern.zh,
            writtenPinyin: sayItPattern.pinyin,
            displayPinyin: sayItPattern.pinyin,
            translation: learnerText(sayItPattern.meaning, uiLocale, `speak.pattern.${sayItPattern.id}`),
            validationState: "empty" as const,
          };
      const currentResult = activeSpeakTab === "say" ? sayResult : activeSpeakTab === "pattern" ? activePatternResult : null;
      const currentAudioPinyin = currentResult?.validationState === "complete"
        ? currentResult.audioPinyin ?? currentResult.writtenPinyin
        : activeSpeakTab === "vocabulary"
          ? activeWord.audioPinyin ?? activeWord.pinyin
          : undefined;
      const currentAudioText = currentResult?.validationState === "complete" ? currentResult.hanzi : activeSpeakTab === "vocabulary" ? activeWord.word : "";
      const playCurrentSpeakingAudio = () => {
        if (!currentAudioPinyin) {
          setSpeakAudioStatus("录音暂未提供");
          return;
        }
        if (!playTextAudio(currentAudioText, currentAudioPinyin)) {
          setSpeakAudioStatus("录音暂未提供");
          return;
        }
        setSpeakAudioStatus("");
      };
      const emptyPatternResult = (pattern: SpeakingPattern) => ({
        hanzi: pattern.slot ? replacePatternSlot(pattern.zh, pattern, "[____]") : pattern.zh,
        pinyin: pattern.slot ? replacePatternSlot(pattern.pinyin, pattern, "____") : pattern.pinyin,
      });
      const selectPattern = (index: number) => {
        const pattern = topic.patterns[index];
        setSelectedSpeakPatternIndices((items) => ({ ...items, [topic.key]: index }));
        setActiveSpeakSlotId(pattern.slot?.id ?? null);
        setSpeakAudioStatus("");
      };

      return (
        <>
          <div className="section-heading speak-detail-heading">
            <div>
              <CartoonArrowButton direction="back" label={ui.back} onClick={() => { stopSpeakingRecording(); clearSpeakingRecording(); setSelectedSpeakTopic(null); }} className="back-chip" />
          <h2>{learnerText(topic.label, uiLocale, `speak.topic.${topic.key}`)}</h2>
            </div>
            {!(activeSpeakTab === "say" && (topic.key === "family" || topic.key === "verbs")) && <div className="speak-audio-control">
              <button className="speak-global-audio" onClick={playCurrentSpeakingAudio} aria-label={t.speak} title={t.speak}>
                <img src="/icons/listen.png" alt="" />
              </button>
              {speakAudioStatus && <span role="status">{speakAudioStatus}</span>}
            </div>}
          </div>

          <div className="speak-view-tabs" role="tablist" aria-label={learnerText(topic.label, uiLocale, `speak.topic.${topic.key}`)}>
            <button className={activeSpeakTab === "vocabulary" ? "active" : ""} onClick={() => { setActiveSpeakTab("vocabulary"); setActiveSpeakSlotId(null); }} role="tab" aria-selected={activeSpeakTab === "vocabulary"}>{ui.vocabulary}</button>
            <button className={activeSpeakTab === "pattern" ? "active" : ""} onClick={() => { setActiveSpeakTab("pattern"); setActiveSpeakSlotId(activePattern.slot?.id ?? null); }} role="tab" aria-selected={activeSpeakTab === "pattern"}>{ui.pattern}</button>
            <button className={activeSpeakTab === "say" ? "active" : ""} onClick={() => beginSayIt(topic.key)} role="tab" aria-selected={activeSpeakTab === "say"}>{ui.sayIt}</button>
          </div>

          <div className={`speak-topic-layout speak-stage-${topic.key}`}>
            <aside className="speak-vocabulary-panel" aria-label={ui.vocabulary}>
              <div className={`speak-vocabulary-grid ${topic.items.length > 10 && topic.key !== "daily" ? "dense" : ""} ${topic.key === "daily" ? "daily" : ""}`}>
                {topic.items.map((item, index) => (
                  <button
                    key={`${item.word}-${index}`}
                    className={wordIndex === index ? "active" : ""}
                    onClick={() => selectSpeakingWord(topic.key, index)}
                    aria-label={`${item.word} ${item.pinyin}`}
                  >
                    <span className={`speak-vocabulary-icon ${topic.key === "numbers" ? "is-number" : ""}`} aria-hidden="true">{item.icon}</span>
                    <small data-pinyin-zoom={item.pinyin} data-pinyin-speech={item.word}>{renderSpeakingPinyin(item)}</small>
                    <strong>{item.word}</strong>
                    {uiLocale !== "zh" && <em>{learnerText(item.meaning, uiLocale, `speak.${topic.key}.${item.word}`)}</em>}
                  </button>
                ))}
              </div>
            </aside>

            <section className="speak-main-panel">
              {activeSpeakTab === "vocabulary" && (
                <article className="speak-word-focus">
                  <div className={`speak-word-visual ${topic.key === "numbers" ? "is-number" : ""}`} aria-hidden="true">{activeWord.icon}</div>
                  <p className={activeWord.pinyin.length > 18 ? "long-pinyin" : ""} data-pinyin-zoom={activeWord.pinyin} data-pinyin-speech={activeWord.word} role="button" tabIndex={0}><AutoFitText contentKey={activeWord.pinyin} maxSize={48} minSize={24}>{renderSpeakingPinyin(activeWord)}</AutoFitText></p>
                  <h3><AutoFitText contentKey={activeWord.word} maxSize={58} minSize={30}>{activeWord.word}</AutoFitText></h3>
                  {uiLocale !== "zh" && <strong>{learnerText(activeWord.meaning, uiLocale, `speak.active.${activeWord.word}`)}</strong>}
                </article>
              )}

              {activeSpeakTab === "pattern" && (
                <article className="speak-pattern-card speak-pattern-focus" aria-label={ui.pattern}>
                  <div className="speak-pattern-list">
                    {topic.patterns.map((pattern, index) => {
                      const isActive = patternIndex === index;
                      const rawResult = buildSpeakingPatternResult(topic, pattern, topicSlotValues, speakFamilyMembers, uiLocale);
                      const result = isActive && speakInputComposing
                        ? { ...rawResult, hanzi: pattern.zh, writtenPinyin: pattern.pinyin, displayPinyin: pattern.pinyin, validationState: "empty" as const, audioPinyin: undefined }
                        : rawResult;
                      const visible = result.validationState === "complete"
                        ? { hanzi: result.hanzi, pinyin: result.displayPinyin, translation: result.translation }
                        : emptyPatternResult(pattern);
                      const slotValue = pattern.slot ? topicSlotValues[pattern.slot.id] ?? "" : "";
                      return (
                        <div
                          key={pattern.zh}
                          className={`speak-edit-pattern ${pattern.slot?.kind === "familyMembers" ? "family-members " : ""}${visible.pinyin.length > 34 ? "long " : ""}${isActive ? "active " : ""}${result.validationState === "invalid" ? "invalid" : ""}`.trim()}
                          onClick={() => selectPattern(index)}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(event) => {
                            if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) {
                              event.preventDefault();
                              selectPattern(index);
                            }
                          }}
                        >
                          <strong data-pinyin-speech={visible.hanzi}>{visible.hanzi}</strong>
                          <small data-pinyin-zoom={visible.pinyin} data-pinyin-speech={visible.hanzi}>{renderPinyinText(visible.pinyin)}</small>
                          {language !== "zh" && <em>{visible.translation}</em>}
                          {isActive && pattern.slot && (
                            <div className="speak-slot-editor" onClick={(event) => event.stopPropagation()}>
                              {pattern.slot.kind === "age" && (
                                <label>
                                  <span>{pattern.slot.label}</span>
                                  <input
                                    inputMode="numeric"
                                    aria-label={pattern.slot.label}
                                    value={slotValue}
                                    onCompositionStart={() => setSpeakInputComposing(true)}
                                    onCompositionEnd={(event) => { setSpeakInputComposing(false); setSpeakingSlotValue(topic.key, pattern.slot!.id, event.currentTarget.value); }}
                                    onChange={(event) => setSpeakingSlotValue(topic.key, pattern.slot!.id, event.target.value)}
                                    onKeyDown={(event) => { if (event.key === "Enter") event.preventDefault(); }}
                                    placeholder="1–120"
                                  />
                                </label>
                              )}
                              {pattern.slot.kind === "familyMembers" && (
                                <>
                                  <label>
                                    <span>{pattern.slot.label}{speakFamilyMembers.length ? " · 自动" : ""}</span>
                                    <input
                                      inputMode="numeric"
                                      aria-label={pattern.slot.label}
                                      value={speakFamilyMembers.length ? String(speakFamilyMembers.length) : slotValue}
                                      readOnly={speakFamilyMembers.length > 0}
                                      onChange={(event) => setSpeakingSlotValue(topic.key, pattern.slot!.id, event.target.value)}
                                      onKeyDown={(event) => { if (event.key === "Enter") event.preventDefault(); }}
                                      placeholder="1–120"
                                    />
                                  </label>
                                  <div className="speak-member-chips">
                                    {speakFamilyMembers.map((member) => <button key={member.id} onClick={() => setSpeakFamilyMembers((members) => members.filter((item) => item.id !== member.id))}>{member.word}<span aria-hidden="true">×</span></button>)}
                                    <button className="speak-add-self" onClick={() => appendSpeakingFamilyMember({ word: "我", pinyin: "wǒ", meaning: localized("我", "나", "me") })}>+ 我</button>
                                  </div>
                                </>
                              )}
                              {(pattern.slot.kind === "name" || pattern.slot.kind === "identity") && (
                                <label>
                                  <span>{pattern.slot.label}</span>
                                  <input
                                    aria-label={pattern.slot.label}
                                    value={slotValue}
                                    onCompositionStart={() => setSpeakInputComposing(true)}
                                    onCompositionEnd={(event) => { setSpeakInputComposing(false); setSpeakingSlotValue(topic.key, pattern.slot!.id, event.currentTarget.value); }}
                                    onChange={(event) => setSpeakingSlotValue(topic.key, pattern.slot!.id, event.target.value)}
                                    onKeyDown={(event) => { if (event.key === "Enter") event.preventDefault(); }}
                                    placeholder={pattern.slot.label}
                                  />
                                </label>
                              )}
                              {result.validationState === "invalid" && <span className="speak-slot-error">请填写有效内容</span>}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </article>
              )}

              {activeSpeakTab === "say" && (
                <article className={`speak-sentence-card speak-sentence-focus say-it-result-card ${topic.key === "family" ? "family-say-it-result" : ""} ${topic.key === "verbs" ? "verb-say-it-result" : ""}`}>
                  {(topic.key === "family" || topic.key === "verbs") && <button className="say-it-audio-button" onClick={playCurrentSpeakingAudio} disabled={!currentAudioPinyin} aria-label={t.speak} title={currentAudioPinyin ? t.speak : "录音暂未提供"}><img src="/icons/listen.png" alt="" /></button>}
                  {(topic.key === "family" || topic.key === "verbs") && speakAudioStatus && <span className="say-it-audio-status" role="status">{speakAudioStatus}</span>}
                  {sayResult.validationState === "complete" ? (
                    <>
                      {renderChapterItemButton("speak", topic.key)}
                      <p data-pinyin-zoom={sayResult.displayPinyin} data-pinyin-speech={sayResult.hanzi} role="button" tabIndex={0}><AutoFitText contentKey={sayResult.displayPinyin} maxSize={48} minSize={24}>{renderPinyinText(sayResult.displayPinyin)}</AutoFitText></p>
                      <h3><AutoFitText contentKey={sayResult.hanzi} maxSize={58} minSize={30}>{sayResult.hanzi}</AutoFitText></h3>
                      {language !== "zh" && <strong>{sayResult.translation}</strong>}
                    </>
                  ) : (
                    <>
                      <p><AutoFitText contentKey={emptyPatternResult(sayItPattern).pinyin} maxSize={48} minSize={24}>{renderPinyinText(emptyPatternResult(sayItPattern).pinyin)}</AutoFitText></p>
                      <h3><AutoFitText contentKey={emptyPatternResult(sayItPattern).hanzi} maxSize={58} minSize={30}>{emptyPatternResult(sayItPattern).hanzi}</AutoFitText></h3>
                    </>
                  )}
                </article>
              )}
            </section>
          </div>
        </>
      );
    }

    if (lesson === "syllableChart") {
      const groupLabels = Object.fromEntries(Object.entries(syllableGroupLabels[language]).map(([key, value]) => [key, uiText(value, uiLocale, `syllable.groups.${key}`)])) as typeof syllableGroupLabels.en;
      const syllableCount = syllableRows.reduce((sum, row) => sum + Object.keys(row.cells).length, 0);
      return (
        <>
          <div className="section-heading">
            <h2>{t.syllableTable}</h2>
            <span>{syllableCount}</span>
          </div>
          <div className="syllable-legend">
            {(Object.keys(groupLabels) as SyllableGroupKey[]).map((key) => (
              <span key={key} className={`syllable-legend-item syllable-legend-${key}`}>{groupLabels[key]}</span>
            ))}
          </div>
          <article className="syllable-focus-area">
            <div className="syllable-focus-current">
              <span>{uiLocale === "zh" ? "当前音节" : uiLocale === "ko" ? "현재 음절" : uiLocale === "ja" ? "現在の音節" : uiLocale === "es" ? "Sílaba actual" : uiLocale === "fr" ? "Syllabe actuelle" : "Current syllable"}</span>
              <button data-pinyin-zoom={focusedSyllable} data-pinyin-speech={focusedSyllable} aria-label={`${focusedSyllable} · ${t.speak}`}>{renderPinyinText(focusedSyllable)}</button>
            </div>
            <button className="syllable-focus-listen" onClick={() => playSyllableTableAudio(focusedSyllable)} aria-label={t.speak}>
              <img src="/icons/listen.png" alt="" />
            </button>
          </article>
          {audioUnavailablePinyin && (
            <p className="syllable-audio-unavailable" role="status">
              {syllableAudioUnavailableCopy[uiLocale]}: {renderPinyinText(audioUnavailablePinyin)}
            </p>
          )}
          <div className="syllable-table-shell" aria-label={t.syllableTable}>
            <table className="syllable-table">
              <thead>
                <tr>
                  <th className="syllable-corner">{t.syllableAxis}</th>
                  {syllableInitials.map((initial) => (
                    <th key={initial}>{initial}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {syllableRows.map((row) => (
                  <tr key={`${row.group}-${row.final}`} className={`syllable-row syllable-row-${row.group}`}>
                    <th>
                      <span>{row.final}</span>
                    </th>
                    {syllableInitials.map((initial) => {
                      const syllable = row.cells[initial];
                      return (
                        <td key={`${row.final}-${initial}`} className={syllable ? "has-syllable" : ""}>
                          {syllable ? (
                            <button
                              className={focusedSyllable === syllable ? "active" : ""}
                              onClick={() => focusSyllableInTable(syllable)}
                              aria-label={`${syllable} · ${uiTable(syllableToneUi, uiLocale, "syllableTone").title}`}
                            >
                              {renderPinyinText(syllable)}
                            </button>
                          ) : null}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      );
    }

    if (lesson === "rules") {
      const rules = uiTable(ruleCopy, uiLocale, "rules");
      const activeRule = rules.find((rule) => rule.id === selectedRuleId) ?? rules[0];
      const activeQuestionIndex = ruleQuestionIndexes[activeRule.id] ?? 0;
      const activeQuestion = ruleChecks[activeRule.id][activeQuestionIndex];
      const activeResult = ruleCheckResults[activeRule.id];
      const miniCheck = uiTable(miniRuleCheckUi, uiLocale, "rulesCheck");
      return (
        <section className="rule-workspace">
          <div className="section-heading rule-page-heading"><h2>{t.rules}</h2></div>
          <div className="rule-button-row" role="tablist" aria-label={t.rules}>
            {rules.map((rule) => {
              const ruleMark = getLearnMarkState(`rule-${rule.id}`);
              return (
                <button
                  key={rule.id}
                  className={selectedRuleId === rule.id ? "active" : ""}
                  onClick={() => activateRule(rule.id)}
                  role="tab"
                  aria-selected={selectedRuleId === rule.id}
                >
                  {ruleMark !== "none" && <span className={ruleMark === "hard" && rule.id !== "i-y" ? "rule-mark-hard" : ""} aria-hidden="true">✓</span>}
                  {rule.title}
                </button>
              );
            })}
          </div>
          <article className="rule-detail-panel">
            <div className="rule-teaching-area">
              <header>
                <h3>{activeRule.title}</h3>
                <p>{activeRule.body}</p>
              </header>
              <div className="rule-example-chips">
                {ruleExamples(activeRule).map((example) => (
                  <button
                    key={example}
                    data-pinyin-zoom={ruleExampleSound(example)}
                    data-pinyin-speech={ruleExampleSpeech(example)}
                    data-pinyin-audio={ruleExampleAudio(example)}
                    data-pinyin-interaction="play"
                  >
                    {example}
                  </button>
                ))}
              </div>
            </div>
            <section className="mini-rule-check" aria-labelledby={`mini-rule-check-${activeRule.id}`}>
              <div className="mini-rule-check-heading">
                <h4 id={`mini-rule-check-${activeRule.id}`}>{miniCheck.title}</h4>
                {activeResult?.correct && (
                  <button className="another-rule-question" onClick={() => showAnotherRuleQuestion(activeRule.id)}>
                    {miniCheck.another}
                  </button>
                )}
              </div>
              <p className="mini-rule-question">{learnerText(activeQuestion.prompt, uiLocale, `rules.question.${activeQuestion.id}`)}</p>
              <div className="mini-rule-options" role="group" aria-label={learnerText(activeQuestion.prompt, uiLocale, `rules.question.${activeQuestion.id}`)}>
                {activeQuestion.options.map((option) => {
                  const isSelected = activeResult?.answer === option;
                  const stateClass = isSelected ? (activeResult?.correct ? "correct" : "wrong") : "";
                  return (
                    <button
                      key={option}
                      className={stateClass}
                      onClick={() => answerRuleCheck(activeRule.id, option)}
                      disabled={activeResult?.correct}
                    >
                      {renderPinyinText(option)}
                    </button>
                  );
                })}
              </div>
              <p className={`mini-rule-feedback ${activeResult ? (activeResult.correct ? "correct" : "wrong") : ""}`} aria-live="polite">
                {activeResult?.correct ? (activeQuestion.correctFeedback ? learnerText(activeQuestion.correctFeedback, uiLocale, `rules.feedback.${activeQuestion.id}`) : miniCheck.correct) : activeResult ? miniCheck.wrong : "\u00a0"}
              </p>
            </section>
          </article>
        </section>
      );
    }

    return (
      <>
        {selectedFinalCategory ? renderFinalStudy(selectedFinalCategory) : (
          <>
            <div className="section-heading"><h2>{t.finalCategories}</h2><span>{Object.values(finalCategoryData).reduce((sum, finals) => sum + finals.length, 0)}</span></div>
            <p className="final-category-prompt">{t.chooseFinalCategory}</p>
            <div className="final-category-list final-category-cards">
              {(Object.keys(finalCategoryData) as FinalCategoryKey[]).map((key) => {
                const items = finalCategoryData[key];
                return (
                  <button key={key} className={`final-category-card final-category-${key}`} onClick={() => openFinalCategory(key)}>
                    <span className="final-category-card-header">
                      <FitCardTitle contentKey={key}>{finalCategoryTitle(key)}</FitCardTitle>
                      <span className="final-count">{items.length}</span>
                    </span>
                    <span className={`final-items final-items-${key}`}>
                      {finalOverviewRows[key].map((row, rowIndex) => (
                        <span className="final-items-row" key={`${key}-row-${rowIndex}`}>
                          {row.map((item) => <span key={item}>{renderPinyinText(item)}</span>)}
                        </span>
                      ))}
                    </span>
                  </button>
                );
              })}
            </div>
          </>
        )}
      </>
    );
  }

  const presentationLabels = uiTable(presentationUi, uiLocale, "presentation");
  const presentationLessonLabels: Record<LessonKind, string> = {
    knowIntro: n.knowIntro,
    toneIntro: n.toneIntro,
    neutralTone: n.neutralTone,
    toneSandhi: n.toneSandhi,
    initials: n.initials,
    finals: n.finals,
    overall: n.overall,
    spellingSingle: n.spellingSingle,
    spellingCompound: n.spellingCompound,
    spellLab: language === "zh" ? "拼读" : language === "ko" ? "병음 조합" : "Syllable Lab",
    speak: n.speak,
    syllableChart: t.syllableTable,
    rules: n.rules,
  };
  const presentationNavigationItemLabel = (item: PresentationNavigationItem) => (
    item.lesson ? presentationLessonLabels[item.lesson] : item.practice ? practiceItemText(item.practice) : t.progress
  );
  const presentationCurrentItem = presentationNavigationRegistry.find((item) => (
    item.section === section && (item.lesson === lesson || item.practice === practiceLesson)
  ));
  const presentationCurrentGroup = presentationNavigationGroups.find((group) => group.id === presentationCurrentItem?.menuGroupId);
  const presentationCurrentLabel = presentationCurrentItem
    ? presentationNavigationItemLabel(presentationCurrentItem)
    : section === "learn" ? presentationLessonLabels[lesson] : section === "practice" ? practiceItemText(practiceLesson) : t.progress;
  const presentationSequence = presentationCurrentItem
    ? presentationNavigationRegistry.filter((item) => item.section === presentationCurrentItem.section && item.menuGroupId === presentationCurrentItem.menuGroupId)
    : [];
  const presentationPageIndex = presentationCurrentItem
    ? presentationSequence.findIndex((item) => item.id === presentationCurrentItem.id)
    : -1;
  const presentationHasParent = Boolean(
    (section === "learn" && lesson === "knowIntro" && knowStep !== "hello")
    || (section === "learn" && lesson === "finals" && selectedFinalCategory)
    || (section === "learn" && lesson === "speak" && selectedSpeakTopic)
    || presentationCurrentItem?.parentId
  );
  const rewardCopy = chapterRewardCopy[uiLocale];
  const selectedRewardChapter = section === "learn" ? lesson : section === "practice" ? practiceLesson : "";
  const currentRewardChapter = Object.hasOwn(rewardChapterItems, selectedRewardChapter) ? selectedRewardChapter as RewardChapter : null;
  const currentChapterProgress = currentRewardChapter
    ? chapterProgress(chapterWallet, currentRewardChapter, rewardChapterItems[currentRewardChapter])
    : null;
  const rewardNotice = chapterAward && (
    <div key={chapterAward.chapter} className="chapter-reward-toast" role="status">
      <span className="chapter-coin" aria-hidden="true">★</span>
      <strong>+{chapterAward.coins}</strong>
      <span>{rewardCopy.earned}</span>
    </div>
  );
  const classroomContent = (
    <>
      <div className="chapter-reward-bar">
        <div className="chapter-coin-balance">
          <span className="chapter-coin" aria-hidden="true">★</span>
          <span>{rewardCopy.total}</span>
          <strong>{totalChapterCoins(chapterWallet)}</strong>
        </div>
        {currentChapterProgress && (
          <div className="chapter-progress">
            <span>{rewardCopy.progress}</span>
            <progress aria-label={rewardCopy.progress} value={currentChapterProgress.complete} max={currentChapterProgress.total} />
            <strong>{currentChapterProgress.complete} / {currentChapterProgress.total}</strong>
          </div>
        )}
        {chapterSaveError && <span className="chapter-save-error" role="status">{rewardCopy.saveError}</span>}
      </div>
      {audioRetrySource && (
        <button className="media-retry-banner" onClick={() => playRecordedAudio(audioRetrySource)}>
          {language === "zh"
            ? "音频加载失败，点击重试"
            : language === "ko"
              ? "오디오를 불러오지 못했습니다. 다시 시도하세요."
              : "Audio could not load. Click to retry."}
        </button>
      )}
      <div className="presentation-stage">
        <div className="presentation-content">
          {section === "learn" && <div className="lesson-area">{renderLearningPanel()}</div>}
          {section === "practice" && <div className="lesson-area practice-area">{renderPracticePanel()}</div>}
          {section === "progress" && (
            <section className="progress-layout">
              <article className="progress-card"><h2>{t.progress}</h2><div className="progress-ring" style={{ "--progress": `${progressPct}%` } as React.CSSProperties}><span>{progressPct}%</span></div><p>{t.learnedLabel}: {learnedIds.length} / {totalCards}</p><p>{t.databaseReady}</p></article>
            </section>
          )}
        </div>
      </div>
    </>
  );

  return (
    <TeacherSessionProvider>
    <main
      className="app-shell custom-shell"
      lang={uiLocale}
      onClickCapture={handlePinyinClick}
      onKeyDownCapture={handlePinyinKeyDown}
    >
      <header className="custom-header">
        <button className="brand-lockup brand-home-button" type="button" onClick={returnToDefaultHome}>
          <img className="logo-image" src="/cwe-logo.jpeg" alt="CWE logo" />
          <div>
            <strong>{t.appName}</strong>
            <span lang="en">{t.brand}</span>
          </div>
        </button>
        <nav className="header-tabs" aria-label="Primary">
          <button className={section === "learn" ? "active" : ""} onClick={() => { setSection("learn"); setTabletCurriculumOpen(false); }}>
            <img src="/icons/book.png" alt="" />
            <span>{n.learn}</span>
          </button>
          <button className={section === "practice" ? "active" : ""} onClick={() => { setSection("practice"); setTabletCurriculumOpen(false); }}>
            <img src="/icons/trophy.png" alt="" />
            <span>{n.practice}</span>
          </button>
          <button
            ref={tabletCurriculumToggleRef}
            className="tablet-curriculum-toggle"
            type="button"
            aria-controls="course-sidebar"
            aria-expanded={tabletCurriculumOpen}
            onClick={() => setTabletCurriculumOpen((open) => !open)}
          >
            {curriculumLabels[uiLocale]}
          </button>
        </nav>
        <div className="top-actions">
          <select value={uiLocale} onChange={(event) => setUiLocale(event.target.value as UiLocale)} aria-label="Language">
            {supportedUiLocales.map((locale) => <option key={locale} value={locale}>{localeNativeNames[locale]}</option>)}
          </select>
          {section !== "progress" && (
            <button className="presentation-toggle" type="button" onClick={togglePresentation} title={presentationLabels.enter}>
              <span aria-hidden="true">⛶</span>
              <strong>{presentationLabels.enter}</strong>
            </button>
          )}
          <TeacherSessionControl label={t.signOut} />
        </div>
      </header>

      <section className="custom-layout">
        <aside
          id="course-sidebar"
          className={`custom-sidebar${tabletCurriculumOpen ? " is-open" : ""}`}
          onKeyDown={(event) => { if (event.key === "Escape") closeTabletCurriculum(); }}
        >
          <nav className="ppt-menu side-curriculum" aria-label="Curriculum">
            {section === "learn" && learnMenu.map((group) => (
              <div key={group.key} className="menu-block">
                <button
                  className={`menu-group ${"lesson" in group && lesson === group.lesson ? "active" : ""}`}
                  onClick={() => {
                    if ("lesson" in group) chooseLesson(group.lesson);
                    if (group.items.length) toggleGroup(group.key);
                  }}
                >
                  <img src="/icons/star.png" alt="" />
                  <span>{group.items.length ? (expanded[group.key] ? "▼" : "›") : ""} {n[group.key]}</span>
                </button>
                {expanded[group.key] && group.items.map((item, index) => (
                  "children" in item ? (
                    <div key={item.key} className="menu-nested">
                      <button className="menu-item menu-subgroup" onClick={() => toggleGroup(item.key)}>
                        <img src="/icons/heart.png" alt="" />
                        <span>{expanded[item.key] ? "▼" : "›"} {n[item.key]}</span>
                      </button>
                      {expanded[item.key] && item.children.map((child) => (
                        <button key={child.lesson} className={`menu-item menu-leaf ${lesson === child.lesson ? "active" : ""}`} onClick={() => chooseLesson(child.lesson)}>
                          <img src="/icons/heart.png" alt="" />
                          <span>{lessonMenuText(child.lesson, child.label)}</span>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <button key={`${item.label}-${index}`} className={`menu-item ${lesson === item.lesson ? "active" : ""}`} onClick={() => chooseLesson(item.lesson)}>
                      <img src="/icons/heart.png" alt="" />
                      <span>{lessonMenuText(item.lesson, item.label)}</span>
                    </button>
                  )
                ))}
              </div>
            ))}
            {section === "practice" && practiceMenu.map((group) => {
              if (group.key === "practicePlay") {
                const isGamesActive = practiceLesson === "playGameList" || Boolean(activeGame);
                return (
                  <div key={group.key} className="menu-block game-menu-block">
                    <button
                      className={`menu-group ${isGamesActive ? "active" : ""}`}
                      aria-expanded={expanded.practicePlay}
                      onClick={toggleGamesMenu}
                    >
                      <img src="/icons/star.png" alt="" />
                      <span>{expanded.practicePlay ? "▼" : "›"} {n.practicePlay}</span>
                    </button>
                    <div className={`game-category-collapsible ${expanded.practicePlay ? "is-open" : ""}`} aria-hidden={!expanded.practicePlay} inert={!expanded.practicePlay}>
                      <div className="game-category-list">
                        {GAME_CATEGORIES.map((category) => {
                          const games = GAME_REGISTRY.filter((game) => game.categoryId === category.id);
                          const isOpen = openGameCategories.includes(category.id);
                          const hasActiveGame = activeGame?.categoryId === category.id;
                          return (
                            <div key={category.id} className={`game-category ${hasActiveGame ? "active" : ""}`}>
                              <button
                                type="button"
                                className="menu-item game-category-toggle"
                                aria-expanded={isOpen}
                                onClick={() => toggleGameCategory(category.id)}
                              >
                                <span className="game-category-icon" aria-hidden="true">{category.icon}</span>
                                <span className="game-category-label">{n[category.labelKey]}</span>
                                <small className="game-category-count">{games.length}</small>
                                <span className="game-category-chevron" aria-hidden="true">{isOpen ? "⌄" : "›"}</span>
                              </button>
                              {isOpen && games.map((game) => (
                                <button
                                  key={game.id}
                                  type="button"
                                  className={`menu-item menu-leaf game-menu-leaf ${practiceLesson === game.route ? "active" : ""}`}
                                  onClick={() => chooseGame(game)}
                                >
                                  <img src="/icons/heart.png" alt="" />
                                  <span>{practiceItemText(game.titleKey)}</span>
                                </button>
                              ))}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                );
              }

              return (
                <div key={group.key} className="menu-block">
                  <button
                    className={`menu-group ${group.items.some((item) => item.practice === practiceLesson) ? "active" : ""}`}
                    onClick={() => toggleGroup(group.key)}
                  >
                    <img src="/icons/star.png" alt="" />
                    <span>{expanded[group.key] ? "▼" : "›"} {n[group.key]}</span>
                  </button>
                  {expanded[group.key] && group.items.map((item) => (
                    <button
                      key={item.practice}
                      className={`menu-item ${practiceLesson === item.practice ? "active" : ""}`}
                      onClick={() => choosePractice(item.practice)}
                    >
                      <img src="/icons/heart.png" alt="" />
                      <span>{practiceItemText(item.practice)}</span>
                    </button>
                  ))}
                </div>
              );
            })}
            {section === "progress" && (
              <div className="menu-block">
                <button className="menu-group">
                  <img src="/icons/star.png" alt="" />
                  <span>▼ {t.progress}</span>
                </button>
                <button className="menu-item active">
                  <img src="/icons/heart.png" alt="" />
                  <span>{t.progress}</span>
                </button>
              </div>
            )}
          </nav>

        </aside>

        {!isPresenting && <section className="custom-main-card">{classroomContent}</section>}
      </section>

      {isPresenting && createPortal(
        <section id="classroom-presentation-root" ref={presentationRootRef} className="classroom-presentation-root" lang={uiLocale}>
          {rewardNotice}
          <div className="classroom-presentation-toolbar" role="toolbar" aria-label={presentationLabels.toolbar}>
            <div className="classroom-presentation-section-switch" role="tablist" aria-label={presentationLabels.section}>
              <button type="button" className={section === "learn" ? "active" : ""} onClick={() => switchPresentationSection("learn")} role="tab" aria-selected={section === "learn"}>{n.learn}</button>
              <button type="button" className={section === "practice" ? "active" : ""} onClick={() => switchPresentationSection("practice")} role="tab" aria-selected={section === "practice"}>{n.practice}</button>
            </div>
            <div className="classroom-presentation-language" ref={presentationLanguageMenuRef}>
              <button
                type="button"
                className="classroom-presentation-language-trigger"
                aria-haspopup="menu"
                aria-expanded={presentationLanguageMenuOpen}
                aria-label={localeNativeNames[uiLocale]}
                onClick={() => setPresentationLanguageMenuOpen((open) => !open)}
              >
                <span aria-hidden="true">🌐</span>
                <span className="classroom-presentation-language-name">{localeNativeNames[uiLocale]}</span>
                <span className="classroom-presentation-language-short" aria-hidden="true">{presentationLocaleShortNames[uiLocale]}</span>
                <span aria-hidden="true">⌄</span>
              </button>
              {presentationLanguageMenuOpen && (
                <div className="classroom-presentation-language-menu" role="menu" aria-label={localeNativeNames[uiLocale]}>
                  {supportedUiLocales.map((locale) => (
                    <button
                      key={locale}
                      type="button"
                      role="menuitemradio"
                      aria-checked={uiLocale === locale}
                      className={uiLocale === locale ? "active" : ""}
                      onClick={() => {
                        setUiLocale(locale);
                        setPresentationLanguageMenuOpen(false);
                      }}
                    >
                      {localeNativeNames[locale]}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="classroom-presentation-zoom-controls" aria-label={runtimeCopy.pageZoom}>
              <button type="button" onClick={() => adjustPresentationScale(-10)} disabled={presentationScale === 90} aria-label={presentationLabels.zoomOut}>−</button>
              <output>{presentationScale}%</output>
              <button type="button" onClick={() => adjustPresentationScale(10)} disabled={presentationScale === 130} aria-label={presentationLabels.zoomIn}>+</button>
            </div>
            <button type="button" className="classroom-presentation-exit" onClick={togglePresentation} aria-label={presentationLabels.exit} title={presentationLabels.exit}>
              <span aria-hidden="true">×</span>
            </button>
          </div>
          <div className="classroom-presentation-viewport">
            <div
              className="classroom-presentation-canvas custom-main-card"
              style={{ "--presentation-zoom": presentationScale / 100 } as React.CSSProperties}
            >
              {classroomContent}
            </div>
          </div>
          {presentationNavigationMenuOpen && (
            <aside className="classroom-presentation-navigation-drawer" role="menu" aria-label={presentationLabels.navigation} ref={presentationNavigationMenuRef}>
              <div className="classroom-presentation-navigation-drawer-header">
                <strong>{presentationLabels.navigation}</strong>
                <button type="button" onClick={() => setPresentationNavigationMenuOpen(false)} aria-label={presentationLabels.navigation}>×</button>
              </div>
              <div className="classroom-presentation-navigation-drawer-groups">
                {presentationNavigationGroups
                  .filter((group) => group.section === section)
                  .map((group) => {
                    const items = presentationNavigationRegistry.filter((item) => item.menuGroupId === group.id);
                    return (
                      <section key={group.id} className="classroom-presentation-section-menu-group">
                        <strong>{n[group.labelKey]}</strong>
                        {items.map((item) => {
                          const isCurrent = item.id === presentationCurrentItem?.id;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              role="menuitemradio"
                              aria-checked={isCurrent}
                              className={isCurrent ? "active" : ""}
                              onClick={() => selectPresentationNavigationItem(item)}
                            >
                              {presentationNavigationItemLabel(item)}
                            </button>
                          );
                        })}
                      </section>
                    );
                  })}
              </div>
            </aside>
          )}
          <nav className="classroom-presentation-bottom-navigation" aria-label={presentationLabels.navigation}>
            <div className="classroom-presentation-bottom-actions">
              <CartoonArrowButton
                direction="back"
                label={presentationLabels.back}
                onClick={returnPresentationToParent}
                disabled={!presentationHasParent}
              />
              <button
                type="button"
                className="classroom-presentation-home-button"
                onClick={returnPresentationHome}
                aria-label={presentationLabels.home}
                title={presentationLabels.home}
              >
                <img src="/cwe-logo.jpeg" alt="" />
              </button>
            </div>
            <div className="classroom-presentation-section-menu">
              <button
                type="button"
                className="classroom-presentation-section-trigger"
                aria-haspopup="menu"
                aria-expanded={presentationNavigationMenuOpen}
                onClick={() => setPresentationNavigationMenuOpen((open) => !open)}
              >
                <span>{presentationLabels.section}</span>
                <strong>{presentationCurrentGroup ? n[presentationCurrentGroup.labelKey] : presentationCurrentLabel}</strong>
                <small>{presentationCurrentLabel}</small>
                <b aria-hidden="true">{presentationNavigationMenuOpen ? "⌃" : "⌄"}</b>
              </button>
            </div>
            {presentationSequence.length > 1 && (
              <div className="classroom-presentation-pager" aria-label={presentationLabels.page}>
                <CartoonArrowButton
                  direction="back"
                  label={runtimeCopy.previousPage}
                  onClick={() => changePresentationContent(-1)}
                  disabled={presentationPageIndex <= 0}
                />
                <output aria-live="polite">{presentationPageIndex + 1} / {presentationSequence.length}</output>
                <CartoonArrowButton
                  direction="next"
                  label={runtimeCopy.nextPage}
                  onClick={() => changePresentationContent(1)}
                  disabled={presentationPageIndex >= presentationSequence.length - 1}
                />
              </div>
            )}
          </nav>
        </section>,
        document.body,
      )}

      <ClassroomToolsOverlay locale={uiLocale} presentationActive={isPresenting} raceBank={classroomRaceBank} raceSettings={raceSettings} />
      <TeacherSessionOnly>
        <TeacherFeedback locale={uiLocale} />
      </TeacherSessionOnly>

      {!isPresenting && rewardNotice}

      {pinyinZoom && (
        <div className="pinyin-zoom-backdrop" onMouseDown={() => setPinyinZoom(null)}>
          <section
            className={`pinyin-zoom-dialog ${pinyinZoom.tones ? "syllable-tone-dialog" : ""}`}
            role="dialog"
            aria-modal="true"
            aria-label={pinyinZoom.display}
            onMouseDown={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              className="pinyin-zoom-close"
              onClick={() => setPinyinZoom(null)}
              aria-label={uiTable(pinyinZoomUi, uiLocale, "pinyinZoom").close}
              title={uiTable(pinyinZoomUi, uiLocale, "pinyinZoom").close}
            >
              ×
            </button>
            {pinyinZoom.tones ? (
              <>
                <header className="syllable-tone-dialog-heading">
                  <span>{uiTable(syllableToneUi, uiLocale, "syllableTone").title}</span>
                  <strong>{renderPinyinText(pinyinZoom.display)}</strong>
                  <small>{uiTable(syllableToneUi, uiLocale, "syllableTone").hint}</small>
                </header>
                <div className="syllable-tone-dialog-grid">
                  {pinyinZoom.tones.map((tone, index) => (
                    <button
                      type="button"
                      key={tone}
                      onClick={() => playPinyinTone(tone)}
                      aria-label={`${index + 1} · ${tone} · ${uiTable(pinyinZoomUi, uiLocale, "pinyinZoom").play}`}
                      title={uiTable(pinyinZoomUi, uiLocale, "pinyinZoom").play}
                    >
                      <small>{index + 1}</small>
                      <strong>{renderPinyinText(tone)}</strong>
                      <img src="/icons/listen.png" alt="" />
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <>
                <div className={`pinyin-zoom-display ${pinyinZoom.display.length > 28 ? "long" : pinyinZoom.display.length > 12 ? "medium" : ""}`}>
                  <SafePinyinText text={pinyinZoom.display} maxFontSize={142} minFontSize={30} />
                </div>
                <button
                  type="button"
                  className="pinyin-zoom-play"
                  onClick={playPinyinZoomAudio}
                  aria-label={uiTable(pinyinZoomUi, uiLocale, "pinyinZoom").play}
                  title={uiTable(pinyinZoomUi, uiLocale, "pinyinZoom").play}
                >
                  <img src="/icons/listen.png" alt="" />
                </button>
              </>
            )}
          </section>
        </div>
      )}
    </main>
    </TeacherSessionProvider>
  );
}

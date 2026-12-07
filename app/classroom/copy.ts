import type { ClassroomLocale } from './protocol';

export const classroomLanguages: Record<ClassroomLocale, string> = {
  zh: '简体中文', en: 'English', ko: '한국어', ja: '日本語', es: 'Español', fr: 'Français',
};

// Each row follows the locale order below.
const phrases = {
  live: ["Live Classroom", "课堂互动室", "실시간 교실", "ライブ教室", "Aula en directo", "Classe en direct"],
  nickname: ["Nickname", "昵称", "닉네임", "ニックネーム", "Apodo", "Pseudo"],
  create: ["Create room", "创建房间", "교실 만들기", "教室を作成", "Crear aula", "Créer une salle"],
  join: ["Join room", "加入房间", "교실 참가", "教室に参加", "Entrar al aula", "Rejoindre la salle"],
  copy: ["Copy student link", "复制学生链接", "학생 링크 복사", "生徒用リンクをコピー", "Copiar enlace para alumnos", "Copier le lien élève"],
  copied: ["Link copied", "链接已复制", "링크 복사됨", "リンクをコピーしました", "Enlace copiado", "Lien copié"],
  qr: ["Join QR code", "入室二维码", "참가 QR 코드", "参加用 QR コード", "Código QR de acceso", "Code QR de la salle"],
  clear: ["Clear chat", "清空聊天", "채팅 지우기", "チャットを消去", "Borrar chat", "Effacer le chat"],
  remove: ["Remove", "移出", "내보내기", "退出させる", "Expulsar", "Exclure"],
  end: ["End classroom", "结束课堂", "수업 종료", "授業を終了", "Terminar clase", "Terminer le cours"],
  leave: ["Leave room", "离开房间", "나가기", "退出", "Salir del aula", "Quitter la salle"],
  confirm: ["Confirm", "确认", "확인", "確定", "Confirmar", "Confirmer"],
  cancel: ["Cancel", "取消", "취소", "キャンセル", "Cancelar", "Annuler"],
  chat: ["Chat", "聊天", "채팅", "チャット", "Chat", "Chat"],
  message: ["Write a message", "输入消息", "메시지 입력", "メッセージを入力", "Escribe un mensaje", "Écrivez un message"],
  send: ["Send", "发送", "보내기", "送信", "Enviar", "Envoyer"],
  ended: ["Classroom ended", "课堂已结束", "수업이 끝났습니다", "授業が終了しました", "La clase terminó", "Le cours est terminé"],
  connecting: ["Reconnecting…", "正在重新连接…", "다시 연결 중…", "再接続中…", "Reconectando…", "Reconnexion…"],
  retry: ["Try again", "重试", "다시 시도", "再試行", "Reintentar", "Réessayer"],
  nameTaken: [
    "That nickname is already in use.",
    "这个昵称已有人使用。",
    "이미 사용 중인 닉네임입니다.",
    "このニックネームは使用中です。",
    "Ese apodo ya está en uso.",
    "Ce pseudo est déjà pris.",
  ],
  roomMissing: [
    "This room is unavailable or has expired.",
    "房间不存在或已过期。",
    "교실이 없거나 만료되었습니다.",
    "教室が見つからないか、期限が切れています。",
    "El aula no existe o ha caducado.",
    "La salle est introuvable ou a expiré.",
  ],
  sessionInvalid: [
    "Your classroom session has ended.",
    "你的课堂连接已结束。",
    "교실 연결이 종료되었습니다.",
    "教室への接続が終了しました。",
    "Tu sesión en el aula ha terminado.",
    "Votre session de classe est terminée.",
  ],
  more: ["More", "更多", "더 보기", "その他", "Más", "Plus"],
  pinyinTools: ["Pinyin tools", "拼音工具", "병음 도구", "ピンインツール", "Herramientas de pinyin", "Outils de pinyin"],
  move: ["Move", "移动", "이동", "移動", "Mover", "Déplacer"],
  correct: ["Correct", "正确", "정답", "正解", "Correcta", "Correct"],
  invalidRequest: [
    "Check the fields and try again.",
    "请检查填写的内容。",
    "입력 내용을 확인해 주세요.",
    "入力内容を確認してください。",
    "Revisa los campos e inténtalo de nuevo.",
    "Vérifiez les champs et réessayez.",
  ],
  roomFull: ["This classroom is full.", "房间人数已满。", "교실이 가득 찼습니다.", "教室の定員に達しました。", "El aula está llena.", "La salle est complète."],
  language: ["Language", "语言", "언어", "言語", "Idioma", "Langue"],
  online: ["Online", "在线成员", "접속 중", "オンライン", "En línea", "En ligne"],
  offline: ["Offline", "离线", "오프라인", "オフライン", "Desconectado", "Hors ligne"],
  noMessages: ["No messages yet", "还没有消息", "아직 메시지가 없습니다", "まだメッセージはありません", "Aún no hay mensajes", "Aucun message pour le moment"],
  round: ["Round {n}", "第 {n} 轮", "{n}라운드", "第 {n} ラウンド", "Ronda {n}", "Manche {n}"],
  newRound: ["New round", "开启新一轮", "새 라운드", "新しいラウンド", "Nueva ronda", "Nouvelle manche"],
  endRound: ["End round", "本轮结束", "이번 라운드 종료", "ラウンドを終了", "Cerrar ronda", "Terminer la manche"],
  submissionsPaused: [
    "This round has ended. Wait for the next round.",
    "本轮已结束，请等待老师开启新一轮。",
    "이번 라운드가 끝났습니다. 다음 라운드를 기다려 주세요.",
    "このラウンドは終了しました。次のラウンドをお待ちください。",
    "La ronda ha terminado. Espera a la siguiente.",
    "La manche est terminée. Attendez la suivante.",
  ],
  roundStillOpen: [
    "End the current round before starting a new one.",
    "请先结束本轮，再开启新一轮。",
    "이번 라운드를 종료한 후 새 라운드를 시작해 주세요.",
    "現在のラウンドを終了してから次を開始してください。",
    "Cierra la ronda actual antes de iniciar otra.",
    "Terminez la manche en cours avant d’en lancer une autre.",
  ],
  roundResults: ["Round {n} results", "第 {n} 轮排行榜", "{n}라운드 결과", "第 {n} ラウンドの結果", "Resultados de la ronda {n}", "Résultats de la manche {n}"],
  noCorrectAnswers: [
    "No answers were marked correct.",
    "本轮没有标记正确的答案。",
    "정답으로 표시된 답변이 없습니다.",
    "正解と判定された回答はありません。",
    "No se marcó ninguna respuesta como correcta.",
    "Aucune réponse n’a été marquée comme correcte.",
  ],
  reactions: ["Reactions", "表情回应", "반응", "リアクション", "Reacciones", "Réactions"],
  reactionCount: ["{emoji}, {n} reactions", "{emoji}，{n} 人回应", "{emoji}, 반응 {n}개", "{emoji}、{n} 件のリアクション", "{emoji}, {n} reacciones", "{emoji}, {n} réactions"],
  project: ["Project chat", "投影聊天", "채팅 크게 보기", "チャットを投影", "Proyectar chat", "Projeter le chat"],
  exitProjection: ["Exit chat projection", "退出聊天投影", "채팅 확대 닫기", "チャット投影を終了", "Salir de la proyección", "Quitter la projection"],
  messageActions: ["Message actions", "消息操作", "메시지 옵션", "メッセージ操作", "Opciones del mensaje", "Actions du message"],
  markCorrect: ["Mark correct", "标记正确", "정답으로 표시", "正解にする", "Marcar como correcta", "Marquer comme correcte"],
  unmarkCorrect: ["Remove correct mark", "取消正确标记", "정답 표시 해제", "正解マークを外す", "Quitar marca de correcta", "Retirer la marque correcte"],
  first: ["First place", "第一名", "1등", "1位", "Primer puesto", "Première place"],
  markFirst: ["Mark first place", "标为第一名", "1등으로 표시", "1位にする", "Marcar primer puesto", "Marquer la première place"],
  unmarkFirst: ["Remove first place", "取消第一名", "1등 표시 해제", "1位マークを外す", "Quitar primer puesto", "Retirer la première place"],
  roundChanged: [
    "The current round has changed.",
    "当前轮次已更新。",
    "현재 라운드가 바뀌었습니다.",
    "現在のラウンドが変わりました。",
    "La ronda actual ha cambiado.",
    "La manche en cours a changé.",
  ],
  messageMissing: [
    "This message is no longer available.",
    "这条消息已不可用。",
    "이 메시지는 더 이상 사용할 수 없습니다.",
    "このメッセージは利用できません。",
    "Este mensaje ya no está disponible.",
    "Ce message n’est plus disponible.",
  ],
} satisfies Record<string, Translation>;

const locales = ["en", "zh", "ko", "ja", "es", "fr"] as const;
type Translation = readonly [en: string, zh: string, ko: string, ja: string, es: string, fr: string];
type Key = keyof typeof phrases;
type Copy = Record<Key, string>;

export const classroomCopy = Object.fromEntries(locales.map((locale, index) => [
  locale,
  Object.fromEntries(Object.entries(phrases).map(([key, values]) => [key, values[index]])),
])) as Record<ClassroomLocale, Copy>;

export function classroomError(error: string, locale: ClassroomLocale) {
  const key: Key = ({
    name_taken: 'nameTaken', room_missing: 'roomMissing', room_expired: 'roomMissing',
    session_invalid: 'sessionInvalid', student_missing: 'sessionInvalid', room_ended: 'ended',
    invalid_request: 'invalidRequest', room_full: 'roomFull',
    message_missing: 'messageMissing', round_changed: 'roundChanged',
    round_closed: 'submissionsPaused', round_still_open: 'roundStillOpen',
  } satisfies Record<string, Key> as Record<string, Key>)[error] ?? 'retry';
  return classroomCopy[locale][key];
}

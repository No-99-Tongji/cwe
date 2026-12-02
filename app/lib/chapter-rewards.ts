export type ChapterWallet = Record<string, { completed: string[]; awarded: string[] }>;

export function chapterProgress(wallet: ChapterWallet, chapter: string, items: readonly string[]) {
  const required = [...new Set(items)];
  const completed = new Set(wallet[chapter]?.completed);
  return { complete: required.filter((item) => completed.has(item)).length, total: required.length };
}

export function totalChapterCoins(wallet: ChapterWallet) {
  return Object.values(wallet).reduce((total, chapter) => total + chapter.awarded.length, 0);
}

export function awardCompletedChapter(
  wallet: ChapterWallet,
  chapter: string,
  items: readonly string[],
  completedItems: readonly string[],
) {
  const required = new Set(items);
  const previous = wallet[chapter] ?? { completed: [], awarded: [] };
  const completed = new Set(previous.completed);
  completedItems.forEach((id) => {
    if (required.has(id)) completed.add(id);
  });
  if (completed.size === previous.completed.length) return { wallet, coins: 0 };

  const fullyCompleted = [...required].every((id) => completed.has(id));
  const earned = fullyCompleted ? [...required].filter((id) => !previous.awarded.includes(id)) : [];
  return {
    wallet: { ...wallet, [chapter]: { completed: [...completed], awarded: [...previous.awarded, ...earned] } },
    coins: earned.length,
  };
}

let database: Promise<IDBDatabase> | undefined;

function openWallet() {
  if (database) return database;
  database = new Promise<IDBDatabase>((resolve, reject) => {
    const request = window.indexedDB.open("cwe-pinyin-chapter-rewards", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("wallet");
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const connection = request.result;
      connection.onversionchange = () => {
        connection.close();
        database = undefined;
      };
      resolve(connection);
    };
  }).catch((error) => {
    database = undefined;
    throw error;
  });
  return database;
}

export async function updateChapterWallet<T extends { wallet: ChapterWallet }>(update: (wallet: ChapterWallet) => T) {
  const connection = await openWallet();
  return new Promise<T>((resolve, reject) => {
    // All tabs share a single read/write transaction queue. Store completion and award together.
    const transaction = connection.transaction("wallet", "readwrite");
    const store = transaction.objectStore("wallet");
    const request = store.get("chapters");
    let result: T;
    request.onsuccess = () => {
      const previous = (request.result as ChapterWallet | undefined) ?? {};
      result = update(previous);
      if (result.wallet !== previous) store.put(result.wallet, "chapters");
    };
    transaction.oncomplete = () => resolve(result);
    transaction.onabort = () => reject(transaction.error);
  });
}

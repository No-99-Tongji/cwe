export type PinyinRhythmCue = {
  cellId: string;
  cellIndex: number;
  label: string;
  onSeconds: number;
  offSeconds: number;
};

export type PinyinRhythmRound = {
  round: number;
  cells: readonly string[];
  preparation: {
    startSeconds: number;
    endSeconds: number;
    kind: "sequential" | "static";
  };
  reading: {
    startSeconds: number;
    endSeconds: number;
    cues: readonly PinyinRhythmCue[];
  };
};

// Timings transcribed from pinyin_rhythm_reference_cues.json.  Audio time is
// the source of truth; components must never infer a beat from BPM intervals.
export const pinyinRhythmReference = {
  durationSeconds: 36.176689,
  intro: { startSeconds: 0, endSeconds: 3.4 },
  rounds: [
    {
      round: 1,
      cells: ["b", "b", "p", "p", "m", "m", "f", "f"],
      preparation: { startSeconds: 3.4, endSeconds: 6.666688, kind: "sequential" },
      reading: {
        startSeconds: 6.666688,
        endSeconds: 9.966688,
        cues: [
          { cellId: "r1-c1", cellIndex: 0, label: "b", onSeconds: 6.666688, offSeconds: 7.1 },
          { cellId: "r1-c2", cellIndex: 1, label: "b", onSeconds: 7.1, offSeconds: 7.5 },
          { cellId: "r1-c3", cellIndex: 2, label: "p", onSeconds: 7.5, offSeconds: 7.9 },
          { cellId: "r1-c4", cellIndex: 3, label: "p", onSeconds: 7.9, offSeconds: 8.3 },
          { cellId: "r1-c5", cellIndex: 4, label: "m", onSeconds: 8.3, offSeconds: 8.733313 },
          { cellId: "r1-c6", cellIndex: 5, label: "m", onSeconds: 8.733313, offSeconds: 9.133313 },
          { cellId: "r1-c7", cellIndex: 6, label: "f", onSeconds: 9.133313, offSeconds: 9.566688 },
          { cellId: "r1-c8", cellIndex: 7, label: "f", onSeconds: 9.566688, offSeconds: 9.966688 },
        ],
      },
    },
    {
      round: 2,
      cells: ["b", "b", "m", "m", "f", "f", "p", "p"],
      preparation: { startSeconds: 9.966688, endSeconds: 13.233313, kind: "static" },
      reading: {
        startSeconds: 13.233313,
        endSeconds: 16.5,
        cues: [
          { cellId: "r2-c1", cellIndex: 0, label: "b", onSeconds: 13.233313, offSeconds: 13.633313 },
          { cellId: "r2-c2", cellIndex: 1, label: "b", onSeconds: 13.633313, offSeconds: 14.066688 },
          { cellId: "r2-c3", cellIndex: 2, label: "m", onSeconds: 14.066688, offSeconds: 14.433312 },
          { cellId: "r2-c4", cellIndex: 3, label: "m", onSeconds: 14.433312, offSeconds: 14.833312 },
          { cellId: "r2-c5", cellIndex: 4, label: "f", onSeconds: 14.833312, offSeconds: 15.266687 },
          { cellId: "r2-c6", cellIndex: 5, label: "f", onSeconds: 15.266687, offSeconds: 15.666688 },
          { cellId: "r2-c7", cellIndex: 6, label: "p", onSeconds: 15.666688, offSeconds: 16.1 },
          { cellId: "r2-c8", cellIndex: 7, label: "p", onSeconds: 16.1, offSeconds: 16.5 },
        ],
      },
    },
    {
      round: 3,
      cells: ["m", "m", "b", "b", "f", "f", "p", "p"],
      preparation: { startSeconds: 16.5, endSeconds: 19.766687, kind: "static" },
      reading: {
        startSeconds: 19.766687,
        endSeconds: 23.066688,
        cues: [
          { cellId: "r3-c1", cellIndex: 0, label: "m", onSeconds: 19.766687, offSeconds: 20.166688 },
          { cellId: "r3-c2", cellIndex: 1, label: "m", onSeconds: 20.166688, offSeconds: 20.6 },
          { cellId: "r3-c3", cellIndex: 2, label: "b", onSeconds: 20.6, offSeconds: 20.966687 },
          { cellId: "r3-c4", cellIndex: 3, label: "b", onSeconds: 20.966687, offSeconds: 21.4 },
          { cellId: "r3-c5", cellIndex: 4, label: "f", onSeconds: 21.4, offSeconds: 21.8 },
          { cellId: "r3-c6", cellIndex: 5, label: "f", onSeconds: 21.8, offSeconds: 22.233313 },
          { cellId: "r3-c7", cellIndex: 6, label: "p", onSeconds: 22.233313, offSeconds: 22.633312 },
          { cellId: "r3-c8", cellIndex: 7, label: "p", onSeconds: 22.633312, offSeconds: 23.066688 },
        ],
      },
    },
    {
      round: 4,
      cells: ["b", "b", "m", "m", "f", "f", "p", "p"],
      preparation: { startSeconds: 23.066688, endSeconds: 26.4, kind: "static" },
      reading: {
        startSeconds: 26.4,
        endSeconds: 29.633312,
        cues: [
          { cellId: "r4-c1", cellIndex: 0, label: "b", onSeconds: 26.4, offSeconds: 26.8 },
          { cellId: "r4-c2", cellIndex: 1, label: "b", onSeconds: 26.8, offSeconds: 27.233313 },
          { cellId: "r4-c3", cellIndex: 2, label: "m", onSeconds: 27.233313, offSeconds: 27.6 },
          { cellId: "r4-c4", cellIndex: 3, label: "m", onSeconds: 27.6, offSeconds: 28 },
          { cellId: "r4-c5", cellIndex: 4, label: "f", onSeconds: 28, offSeconds: 28.433312 },
          { cellId: "r4-c6", cellIndex: 5, label: "f", onSeconds: 28.433312, offSeconds: 28.833313 },
          { cellId: "r4-c7", cellIndex: 6, label: "p", onSeconds: 28.833313, offSeconds: 29.266687 },
          { cellId: "r4-c8", cellIndex: 7, label: "p", onSeconds: 29.266687, offSeconds: 29.633312 },
        ],
      },
    },
    {
      round: 5,
      cells: ["f", "f", "p", "p", "m", "m", "b", "b"],
      preparation: { startSeconds: 29.633312, endSeconds: 32.9, kind: "static" },
      reading: {
        startSeconds: 32.9,
        endSeconds: 36.133313,
        cues: [
          { cellId: "r5-c1", cellIndex: 0, label: "f", onSeconds: 32.9, offSeconds: 33.3 },
          { cellId: "r5-c2", cellIndex: 1, label: "f", onSeconds: 33.3, offSeconds: 33.733313 },
          { cellId: "r5-c3", cellIndex: 2, label: "p", onSeconds: 33.733313, offSeconds: 34.1 },
          { cellId: "r5-c4", cellIndex: 3, label: "p", onSeconds: 34.1, offSeconds: 34.5 },
          { cellId: "r5-c5", cellIndex: 4, label: "m", onSeconds: 34.5, offSeconds: 34.933312 },
          { cellId: "r5-c6", cellIndex: 5, label: "m", onSeconds: 34.933312, offSeconds: 35.333312 },
          { cellId: "r5-c7", cellIndex: 6, label: "b", onSeconds: 35.333312, offSeconds: 35.766688 },
          { cellId: "r5-c8", cellIndex: 7, label: "b", onSeconds: 35.766688, offSeconds: 36.133313 },
        ],
      },
    },
  ] satisfies readonly PinyinRhythmRound[],
} as const;

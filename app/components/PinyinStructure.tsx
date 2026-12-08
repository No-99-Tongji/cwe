"use client";

import { useEffect, useRef, type MouseEvent } from "react";
import "./pinyin-structure.css";

export type StructureStep = "hello" | "parts" | "combine";
export type StructurePart = "initial" | "final" | "tone";
export const structureCombineMs = 420;

type Copy = {
  helloMeaning: string;
  tapHao: string;
  speak: string;
  initialPart: string;
  finalPart: string;
  tonePart: string;
  combineParts: string;
  back: string;
  completed: string;
  structureStartOver: string;
};

type Props = {
  copy: Copy;
  step: StructureStep;
  heard: readonly StructurePart[];
  merging: boolean;
  onOpen: () => void;
  onListen: (target: StructurePart | "hello" | "result") => void;
  onCombine: () => void;
  onReset: () => void;
};

function useStructureHint(step: StructureStep) {
  const hand = useRef<HTMLSpanElement>(null);
  const shown = useRef(false);

  useEffect(() => {
    if (step !== "hello" || !hand.current || shown.current) return;
    shown.current = true;
    try {
      const key = "cwe-structure-first-tap";
      if (localStorage.getItem(key)) return;
      localStorage.setItem(key, "1");
    } catch { /* The hint still works when storage is unavailable. */ }
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    hand.current.animate([
      { transform: "none" },
      { transform: "translate(-4px, -5px) scale(.91)", offset: .52 },
      { transform: "none" },
    ], { duration: 400, easing: "ease-in-out" });
  }, [step]);

  return hand;
}

export function PinyinStructure({ copy, step, heard, merging, onOpen, onListen, onCombine, onReset }: Props) {
  const hand = useStructureHint(step);
  const firstControl = useRef<HTMLButtonElement>(null);
  const previousStep = useRef(step);
  const finished = step === "combine";
  const interactiveParts = step === "parts" && !merging;
  const allHeard = heard.length === 3;

  useEffect(() => {
    if (previousStep.current !== step) {
      previousStep.current = step;
      firstControl.current?.focus({ preventScroll: true });
    }
  }, [step]);

  function partLabel(part: StructurePart, label: string, value: string) {
    return `${label}: ${value}${heard.includes(part) ? ` · ${copy.completed}` : ""}`;
  }

  function tapPart(part: StructurePart, event: MouseEvent<HTMLButtonElement>) {
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const control = part === "tone" ? event.currentTarget : event.currentTarget.parentElement;
      control?.animate([
        { transform: "scale(1)" },
        { transform: "scale(.966)", offset: .3 },
        { transform: "scale(1.022)", offset: .7 },
        { transform: "scale(1)" },
      ], { duration: 230, easing: "ease-out" });
    }
    onListen(part);
  }

  const check = (part: StructurePart) => heard.includes(part) && <span className="structure-part-check" aria-hidden="true">✓</span>;

  return <article className="know-stage structure-stage" data-step={step} data-merging={merging}>
    <div className="structure-scene">
      {step === "hello" ? <div className="structure-greeting">
        <img className="know-giraffe" src="/examples/nihao.png" alt="" />
        <div className="know-speech structure-bubble">
          <div className="structure-greeting-text">
            <span className="know-syllable-pair structure-greeting-ni">
              <span className="know-pinyin-syllable">Nǐ</span>
              <span className="know-hanzi-char">你</span>
            </span>
            <button ref={firstControl} type="button" className="know-syllable-pair structure-greeting-hao" aria-label={copy.tapHao} onClick={onOpen}>
              <span className="know-pinyin-syllable">hǎo</span>
              <span className="know-hanzi-char">好</span>
              <span className="structure-hint-hand" ref={hand} aria-hidden="true"><i /></span>
            </button>
            <span className="structure-punctuation">！</span>
          </div>
          <small>{copy.helloMeaning}</small>
          <button type="button" className="know-listen-button" aria-label={copy.speak} onClick={() => onListen("hello")}>
            <img src="/icons/listen.png" alt="" />
          </button>
        </div>
      </div> : <div className="structure-construction">
        <div className="structure-word">
          <div className="structure-token structure-initial">
            {interactiveParts && <button ref={firstControl} type="button" className="structure-part-button" data-part="initial" data-heard={heard.includes("initial")}
              aria-label={partLabel("initial", copy.initialPart, "h")} onClick={(event) => tapPart("initial", event)}>
              <span>{copy.initialPart}</span>{check("initial")}
            </button>}
            <span aria-hidden="true">h</span>
          </div>
          <div className="structure-token structure-final">
            {interactiveParts && <button type="button" className="structure-part-button" data-part="final" data-heard={heard.includes("final")}
              aria-label={partLabel("final", copy.finalPart, "ao")} onClick={(event) => tapPart("final", event)}>
              <span>{copy.finalPart}</span>{check("final")}
            </button>}
            <span className="structure-vowel" data-tone-anchor>
              <span aria-hidden="true">a</span>
              <span className="structure-tone-symbol" aria-hidden="true">ˇ</span>
              {interactiveParts && <button type="button" className="structure-tone-button" data-part="tone" data-heard={heard.includes("tone")}
                aria-label={partLabel("tone", copy.tonePart, "ǎ")} onClick={(event) => tapPart("tone", event)}>
                <img src="/know/tone-shell.png" alt="" />
                <span>{copy.tonePart}</span>{check("tone")}
              </button>}
            </span>
            <span aria-hidden="true">o</span>
          </div>
          {finished && <button ref={firstControl} type="button" className="structure-result-button" aria-label={`hǎo · ${copy.speak}`} onClick={() => onListen("result")} />}
        </div>
        {!finished && <div className="structure-separated-otters" aria-hidden="true">
          <img src="/know/initial-baby.png" alt="" />
          <img src="/know/final-baby.png" alt="" />
        </div>}
        {(finished || merging) && <div className="structure-meeting" aria-hidden="true">
          <div className="structure-meeting-otter structure-meeting-brown">
            <img className="structure-pair-art" src="/know/initial-final.png" alt="" />
          </div>
          <div className="structure-meeting-otter structure-meeting-gray">
            <img className="structure-pair-art" src="/know/initial-final.png" alt="" />
            <img className="structure-held-shell" src="/know/tone-shell.png" alt="" />
          </div>
        </div>}
      </div>}
    </div>
    <div className="structure-footer">
      {step === "parts" && <>
        <button type="button" className="structure-back" onClick={onReset}>{copy.back}</button>
        <button type="button" className="structure-combine" disabled={!allHeard || merging} onClick={onCombine}>{copy.combineParts}</button>
      </>}
      {finished && <>
        <div className="structure-formula">
          <span className="structure-formula-initial">{copy.initialPart}</span><span>+</span>
          <span className="structure-formula-final">{copy.finalPart}</span><span>+</span>
          <span className="structure-formula-tone">{copy.tonePart}</span><span>→</span>
          <strong>hǎo</strong>
        </div>
        <button type="button" className="structure-back" onClick={onReset}>{copy.structureStartOver}</button>
      </>}
    </div>
  </article>;
}

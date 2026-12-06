// ============================================================
// Deteksi FILLER WORDS (deterministik, tanpa LLM → akurat & cepat)
// ============================================================
import type { FillerStat, Language } from '@/lib/types';

// Pola dicocokkan per kata/frasa (case-insensitive, batas kata).
const FILLERS: Record<Language, { label: string; re: RegExp }[]> = {
  id: [
    { label: 'eh/em', re: /\b(e+h+|e+m+|u+m+|h+m+|e+r+m*)\b/gi },
    { label: 'anu', re: /\banu\b/gi },
    { label: 'apa ya', re: /\bapa (ya|namanya)\b/gi },
    { label: 'kayak', re: /\b(kayak|kaya)\b/gi },
    { label: 'gitu', re: /\b(gitu|begitu lah|gituh)\b/gi },
    { label: 'jadi gini', re: /\bjadi (gini|begini)\b/gi },
    { label: 'sebenarnya', re: /\b(sebenarnya|sebenernya|sebetulnya)\b/gi },
    { label: 'ya kan / kan', re: /\b(ya kan|kan ya)\b/gi },
    { label: 'nah', re: /\bnah\b/gi },
    { label: 'pokoknya', re: /\bpokoknya\b/gi },
    { label: 'semacam', re: /\b(semacam|sejenis)\b/gi },
  ],
  en: [
    { label: 'um/uh', re: /\b(u+m+|u+h+|e+r+m*|a+h+|h+m+)\b/gi },
    { label: 'like', re: /\blike\b(?! to\b| a\b| the\b| this\b| that\b)/gi },
    { label: 'you know', re: /\byou know\b/gi },
    { label: 'I mean', re: /\bi mean\b/gi },
    { label: 'basically', re: /\bbasically\b/gi },
    { label: 'actually', re: /\bactually\b/gi },
    { label: 'literally', re: /\bliterally\b/gi },
    { label: 'kind of / sort of', re: /\b(kind of|sort of|kinda|sorta)\b/gi },
    { label: 'so yeah', re: /\bso yeah\b/gi },
    { label: 'right?', re: /\bright\?/gi },
  ],
};

// Kata ragu-ragu (hedging) → dipakai untuk skor "confidence".
const HEDGES: Record<Language, RegExp> = {
  id: /\b(mungkin|sepertinya|kurang tahu|nggak tahu|gak tahu|tidak yakin|kira-kira|agak|lumayan|saya rasa|kayaknya)\b/gi,
  en: /\b(maybe|perhaps|i guess|i think|probably|not sure|i don't know|somewhat|kind of)\b/gi,
};

export function countWords(text: string): number {
  return (text.trim().match(/\S+/g) ?? []).length;
}

export function detectFillers(text: string, lang: Language, durationSec = 0): FillerStat {
  const breakdown: Record<string, number> = {};
  let total = 0;
  for (const { label, re } of FILLERS[lang]) {
    const n = (text.match(re) ?? []).length;
    if (n) {
      breakdown[label] = n;
      total += n;
    }
  }
  const words = countWords(text);
  return {
    total,
    breakdown,
    ratio: words ? total / words : 0,
    perMinute: durationSec > 0 ? (total / durationSec) * 60 : 0,
  };
}

export function countHedges(text: string, lang: Language): number {
  return (text.match(HEDGES[lang]) ?? []).length;
}

export function mergeFillers(stats: FillerStat[], totalWords: number, totalSec: number): FillerStat {
  const breakdown: Record<string, number> = {};
  let total = 0;
  for (const s of stats) {
    total += s.total;
    for (const [k, v] of Object.entries(s.breakdown)) breakdown[k] = (breakdown[k] ?? 0) + v;
  }
  return { total, breakdown, ratio: totalWords ? total / totalWords : 0, perMinute: totalSec ? (total / totalSec) * 60 : 0 };
}

/** Memecah teks menjadi segmen {text, filler} untuk ditandai (highlight) di UI. */
export function splitByFillers(text: string, lang: Language): { text: string; filler: boolean }[] {
  const source = FILLERS[lang].map((f) => `(?:${f.re.source})`).join('|');
  const re = new RegExp(source, 'gi');
  const out: { text: string; filler: boolean }[] = [];
  let last = 0;
  for (const m of text.matchAll(re)) {
    if (!m[0]) continue;
    const i = m.index ?? 0;
    if (i > last) out.push({ text: text.slice(last, i), filler: false });
    out.push({ text: m[0], filler: true });
    last = i + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last), filler: false });
  return out;
}

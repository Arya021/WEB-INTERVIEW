// ============================================================
// INDIKATOR WAWANCARA LANJUTAN (deterministik)
// ------------------------------------------------------------
// STAR hanya cocok untuk pertanyaan behavioral. Modul ini:
//  1. Mengklasifikasi jenis pertanyaan (perkenalan, behavioral, situasional,
//     teknis, motivasi, umum) lalu memilih kerangka jawaban yang tepat:
//       • behavioral   → STAR-L (STAR + Learning, setara CARL)
//       • situasional  → Situational Interview (Latham): klarifikasi–langkah–alasan–ukuran
//       • teknis       → Konsep–Contoh–Trade-off
//       • motivasi/umum→ PREP (Point–Reason–Example–Point)
//       • perkenalan   → Present–Past–Future
//  2. Menghitung indikator yang dipakai di Behavioral Event Interview (BEI)
//     dan structured interview: kepemilikan peran (I vs we), spesifisitas/bukti,
//     relevansi, refleksi/pembelajaran, keringkasan, kejelasan (answer-first),
//     dan konsistensi antar jawaban.
//  3. Memetakan skor ke level BARS 1–5 dan sinyal rekrutmen.
// Semua heuristik berbasis teks → konsisten, cepat, dan tidak bisa dihalusinasikan.
// LLM (bila ada) hanya memperhalus relevansi & STAR.
// ============================================================

import type {
  AnswerIndicators,
  FrameworkCheck,
  FrameworkId,
  HiringSignal,
  IndicatorSummary,
  Language,
  QuestionType,
  StarCoverage,
} from '@/lib/types';

type L = Language;
const pick = (lang: L, id: string, en: string) => (lang === 'id' ? id : en);
const clamp = (n: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, Math.round(n)));
const count = (text: string, re: RegExp) => (text.match(re) ?? []).length;

// ------------------------------------------------------------
// 1. Klasifikasi jenis pertanyaan
// ------------------------------------------------------------
const Q_PATTERNS: Record<L, [QuestionType, RegExp][]> = {
  id: [
    ['introduction', /perkenalkan diri|memperkenalkan diri|ceritakan (sedikit |singkat )?tentang (diri|dirimu|latar belakang)|siapa (anda|kamu)\b/i],
    ['behavioral', /ceritakan (saat|ketika|waktu|pengalaman|sebuah|satu|tentang (saat|waktu|pengalaman|kegagalan|konflik))|pernah(kah)? (anda|kamu)|contoh (nyata|konkret|situasi|pengalaman)|pengalaman (anda|kamu) (saat|ketika|menghadapi|dalam)|situasi (di mana|ketika)|kegagalan|konflik dengan/i],
    ['situational', /apa yang akan (anda|kamu) lakukan|bagaimana (anda|kamu) akan|(seandainya|andaikan|misalkan|bayangkan|jika|kalau) (anda|kamu|ada|terjadi|klien|atasan|tim)|skenario/i],
    ['motivational', /(mengapa|kenapa) (anda|kamu|tertarik|memilih|ingin|melamar|harus)|motivasi|apa yang (anda|kamu) ketahui tentang|di mana (anda|kamu) melihat diri|rencana (karier|karir)|ekspektasi|harapan (anda|kamu)|kelebihan (anda|kamu)|kekurangan|kelemahan (anda|kamu)|pertanyaan untuk (kami|saya)|nilai (apa|yang)/i],
    ['technical', /jelaskan|apa (itu|perbedaan|bedanya)|bagaimana cara (kerja|anda)|cara kerja|arsitektur|algoritma|optimasi|debug|desain sistem|struktur data|query|framework|metrik|rumus|analisis|strategi (apa|yang)/i],
  ],
  en: [
    ['introduction', /introduce yourself|tell me (a bit |a little )?about yourself|walk me through your (background|resume|cv)|who are you/i],
    ['behavioral', /tell me about a time|describe a (time|situation)|give (me )?an example|have you ever|share an experience|walk me through a time|a time when|failure|conflict with/i],
    ['situational', /what would you do|how would you|imagine|suppose|if you were|hypothetical|let'?s say|scenario/i],
    ['motivational', /why (do|did|are|should|this)|motivat|where do you see yourself|career (goal|plan)|strength|weakness|what do you know about|expectation|questions? for (us|me)/i],
    ['technical', /explain|what is the difference|how does .* work|design an?\b|architecture|algorithm|optimi[sz]e|debug|data structure|query|framework|metric|trade-?off|complexity|strategy/i],
  ],
};

export function classifyQuestion(question: string, lang: L, index?: number, total?: number): QuestionType {
  for (const [type, re] of Q_PATTERNS[lang]) if (re.test(question)) return type;
  if (index === 0) return 'introduction';
  if (total !== undefined && index === total - 1) return 'motivational';
  return 'general';
}

export const QUESTION_TYPE_LABEL: Record<QuestionType, { id: string; en: string }> = {
  introduction: { id: 'Perkenalan', en: 'Introduction' },
  behavioral: { id: 'Behavioral', en: 'Behavioral' },
  situational: { id: 'Situasional', en: 'Situational' },
  technical: { id: 'Teknis / Kompetensi', en: 'Technical / Competency' },
  motivational: { id: 'Motivasi', en: 'Motivation' },
  general: { id: 'Umum', en: 'General' },
};

// ------------------------------------------------------------
// 2. Kerangka jawaban per jenis pertanyaan
// ------------------------------------------------------------
export const STAR_PATTERNS: Record<L, Record<keyof StarCoverage, RegExp>> = {
  id: {
    situation: /\b(saat|ketika|waktu itu|dulu|di perusahaan|di kantor|pada proyek|semester|tahun lalu|situasinya|kondisinya|latar belakangnya)\b/i,
    task: /\b(tugas|tanggung jawab|target|tujuan|bertanggung jawab|diminta|ditugaskan|peran saya|tantangannya|masalahnya)\b/i,
    action: /\b(saya (membuat|melakukan|memutuskan|memimpin|mengembangkan|menganalisis|mengusulkan|menghubungi|membangun|mengatur|menerapkan|merancang|mengajak|menyusun|mengidentifikasi)|langkah|pertama|kemudian|lalu saya|setelah itu)\b/i,
    result: /(\d+\s?(%|persen)|\b(hasilnya|berhasil|meningkat|naik|turun|menurun|menghemat|tercapai|dampaknya|akhirnya|sehingga))\b/i,
  },
  en: {
    situation: /\b(when|at my|while working|during|last year|in my previous|the situation|the context)\b/i,
    task: /\b(task|responsib|goal|target|my role|i was asked|challenge was|problem was)\b/i,
    action: /\b(i (built|led|created|decided|implemented|designed|analy[sz]ed|proposed|reached out|organized|identified|wrote)|first|then i|next|after that)\b/i,
    result: /(\d+\s?%|\b(result|as a result|increased|reduced|decreased|saved|achieved|improved|impact|so that))\b/i,
  },
};

const LEARNING: Record<L, RegExp> = {
  id: /\b(saya belajar|pelajaran|yang saya pelajari|belajar bahwa|ke depannya|ke depan|sejak saat itu|sekarang saya|jika terulang|kalau terulang|evaluasi diri|refleksi|menyadari)\b/i,
  en: /\b(i learned|lesson|learnt|takeaway|going forward|since then|now i|next time|in hindsight|i realized|reflect)\b/i,
};

const REASON: Record<L, RegExp> = {
  id: /\b(karena|sebab|alasannya|oleh karena itu|dengan pertimbangan|supaya|agar)\b/i,
  en: /\b(because|since|the reason|due to|so that|therefore)\b/i,
};
const EXAMPLE: Record<L, RegExp> = {
  id: /\b(misalnya|contohnya|sebagai contoh|seperti saat|contoh(nya)?|pengalaman saya|di proyek|waktu saya)\b/i,
  en: /\b(for example|for instance|such as|e\.g\.|when i|in my (last|previous)|at my)\b/i,
};
const CONCLUDE: Record<L, RegExp> = {
  id: /\b(jadi|oleh karena itu|itulah|singkatnya|intinya|dengan demikian|karena itu saya)\b/i,
  en: /\b(so|that'?s why|in short|therefore|overall|to sum up|which is why)\b/i,
};

const PPF: Record<L, { present: RegExp; past: RegExp; future: RegExp }> = {
  id: {
    present: /\b(saat ini|sekarang|saya (adalah|seorang|bekerja|sedang)|nama saya|mahasiswa|lulusan)\b/i,
    past: /\b(sebelumnya|pernah|berpengalaman|pengalaman|selama \d+|tahun|lulus|kuliah|magang|proyek)\b/i,
    future: /\b(tertarik|ingin|berharap|tujuan|melamar|ke depan|berkembang|berkontribusi|posisi ini)\b/i,
  },
  en: {
    present: /\b(currently|right now|i am|i'm|my name|i work)\b/i,
    past: /\b(previously|before|experience|years?|graduated|studied|intern|project)\b/i,
    future: /\b(interested|want to|hope|goal|apply|applying|looking to|grow|contribute|this role|this position)\b/i,
  },
};

const SITUATIONAL: Record<L, { clarify: RegExp; steps: RegExp; rationale: RegExp; measure: RegExp }> = {
  id: {
    clarify: /\b(pertama saya (akan )?(cari tahu|memahami|menganalisis|bertanya|mengumpulkan|mengidentifikasi|klarifikasi)|memahami (dulu|masalah|akar)|akar masalah|mengumpulkan (data|informasi)|klarifikasi|identifikasi)\b/i,
    steps: /\b(langkah|pertama|kedua|ketiga|kemudian|lalu|setelah itu|selanjutnya|saya akan)\b/i,
    rationale: /\b(karena|alasannya|pertimbangan|risiko|prioritas|trade-?off|dampak|supaya|agar)\b/i,
    measure: /\b(mengukur|indikator|metrik|target|evaluasi|memantau|berhasil jika|keberhasilan|kpi|follow up|tindak lanjut)\b/i,
  },
  en: {
    clarify: /\b(first i would (try to )?(understand|clarify|ask|gather|analy[sz]e|identify)|root cause|gather (data|information)|clarify|understand the)\b/i,
    steps: /\b(step|first|second|third|then|next|after that|i would)\b/i,
    rationale: /\b(because|reason|consider|risk|priorit|trade-?off|impact|so that)\b/i,
    measure: /\b(measure|metric|kpi|target|evaluate|monitor|success would|follow up|track)\b/i,
  },
};

const TECHNICAL: Record<L, { concept: RegExp; example: RegExp; tradeoff: RegExp }> = {
  id: {
    concept: /\b(adalah|merupakan|yaitu|artinya|berfungsi|cara kerjanya|konsepnya|prinsipnya|definisi)\b/i,
    example: /\b(misalnya|contohnya|di proyek|pernah saya|saya pernah|saya gunakan|saya pakai|menerapkan|implementasi)\b/i,
    tradeoff: /\b(kelebihan|kekurangan|kelemahan|trade-?off|tergantung|namun|tetapi|risiko|keterbatasan|dibanding|lebih (cepat|lambat|mahal|murah|aman))\b/i,
  },
  en: {
    concept: /\b(is a|refers to|means|works by|the idea is|in essence|definition)\b/i,
    example: /\b(for example|for instance|in my project|i used|i have used|i implemented|in practice)\b/i,
    tradeoff: /\b(pros?|cons?|downside|drawback|trade-?off|depends|however|but|risk|limitation|compared to|faster|slower|cheaper)\b/i,
  },
};

export const FRAMEWORK_NAME: Record<FrameworkId, { id: string; en: string; source: string }> = {
  STARL: { id: 'STAR-L (Situation–Task–Action–Result–Learning)', en: 'STAR-L (Situation–Task–Action–Result–Learning)', source: 'Behavioral Event Interview / CARL' },
  SITUATIONAL: { id: 'Situasional: Klarifikasi–Langkah–Alasan–Ukuran', en: 'Situational: Clarify–Steps–Rationale–Measure', source: 'Situational Interview (Latham)' },
  TECHNICAL: { id: 'Teknis: Konsep–Contoh–Trade-off', en: 'Technical: Concept–Example–Trade-off', source: 'Competency-based technical interview' },
  PREP: { id: 'PREP (Point–Reason–Example–Point)', en: 'PREP (Point–Reason–Example–Point)', source: 'PREP / BLUF' },
  PPF: { id: 'Present–Past–Future', en: 'Present–Past–Future', source: 'Self-introduction formula' },
};

export function frameworkFor(type: QuestionType): FrameworkId {
  switch (type) {
    case 'behavioral':
      return 'STARL';
    case 'situational':
      return 'SITUATIONAL';
    case 'technical':
      return 'TECHNICAL';
    case 'introduction':
      return 'PPF';
    default:
      return 'PREP';
  }
}

export function heuristicStar(answer: string, lang: L): StarCoverage {
  const p = STAR_PATTERNS[lang];
  return { situation: p.situation.test(answer), task: p.task.test(answer), action: p.action.test(answer), result: p.result.test(answer) };
}

export function hasLearning(answer: string, lang: L): boolean {
  return LEARNING[lang].test(answer);
}

function sentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Cek kerangka sesuai jenis pertanyaan. `star` (dari LLM bila ada) dipakai untuk STAR-L. */
export function checkFramework(type: QuestionType, question: string, answer: string, lang: L, star?: StarCoverage): FrameworkCheck {
  const id = frameworkFor(type);
  const t = (a: string, b: string) => pick(lang, a, b);
  let items: FrameworkCheck['items'];
  switch (id) {
    case 'STARL': {
      const s = star ?? heuristicStar(answer, lang);
      items = [
        { key: 'situation', label: 'Situation', ok: s.situation },
        { key: 'task', label: 'Task', ok: s.task },
        { key: 'action', label: 'Action', ok: s.action },
        { key: 'result', label: 'Result', ok: s.result },
        { key: 'learning', label: 'Learning', ok: hasLearning(answer, lang) },
      ];
      break;
    }
    case 'SITUATIONAL': {
      const p = SITUATIONAL[lang];
      items = [
        { key: 'clarify', label: t('Klarifikasi masalah', 'Clarify problem'), ok: p.clarify.test(answer) },
        { key: 'steps', label: t('Langkah konkret', 'Concrete steps'), ok: count(answer, new RegExp(p.steps.source, 'gi')) >= 2 },
        { key: 'rationale', label: t('Alasan / trade-off', 'Rationale / trade-off'), ok: p.rationale.test(answer) },
        { key: 'measure', label: t('Ukuran keberhasilan', 'Success measure'), ok: p.measure.test(answer) },
      ];
      break;
    }
    case 'TECHNICAL': {
      const p = TECHNICAL[lang];
      items = [
        { key: 'concept', label: t('Konsep jelas', 'Clear concept'), ok: p.concept.test(answer) },
        { key: 'example', label: t('Contoh penerapan', 'Applied example'), ok: p.example.test(answer) || /\d/.test(answer) },
        { key: 'tradeoff', label: 'Trade-off', ok: p.tradeoff.test(answer) },
      ];
      break;
    }
    case 'PPF': {
      const p = PPF[lang];
      items = [
        { key: 'present', label: 'Present', ok: p.present.test(answer) },
        { key: 'past', label: 'Past', ok: p.past.test(answer) },
        { key: 'future', label: 'Future', ok: p.future.test(answer) },
      ];
      break;
    }
    default: {
      const ss = sentences(answer);
      const last = ss.length > 1 ? ss[ss.length - 1] : '';
      items = [
        { key: 'point', label: 'Point', ok: answerFirst(question, answer, lang) },
        { key: 'reason', label: 'Reason', ok: REASON[lang].test(answer) },
        { key: 'example', label: 'Example', ok: EXAMPLE[lang].test(answer) },
        { key: 'point2', label: t('Point (penegasan)', 'Point (wrap-up)'), ok: !!last && CONCLUDE[lang].test(last) },
      ];
    }
  }
  const coverage = items.filter((i) => i.ok).length / items.length;
  return { id, items, coverage };
}

// ------------------------------------------------------------
// 3. Indikator per jawaban
// ------------------------------------------------------------
const STOPWORDS: Record<L, Set<string>> = {
  id: new Set(
    'yang dan di ke dari untuk dengan pada ini itu anda kamu saya apa bagaimana mengapa kenapa ada adalah dalam akan bisa sudah atau juga tidak tentang seperti satu ceritakan jelaskan sebutkan tersebut kita kami mereka lebih paling sangat oleh agar serta karena jika kalau saat ketika maka pernah boleh coba silakan baik terima kasih'.split(
      ' ',
    ),
  ),
  en: new Set(
    'the a an and or of to in on for with at by from this that these those you your i me my we our they is are was were be been have has had do does did what how why when where which who would could should can will about tell describe explain give example please thank thanks'.split(
      ' ',
    ),
  ),
};

const tokens = (text: string) => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
const stem = (w: string) => w.slice(0, 5);

function contentStems(text: string, lang: L): Set<string> {
  return new Set(
    tokens(text)
      .filter((w) => w.length >= 4 && !STOPWORDS[lang].has(w))
      .map(stem),
  );
}

/** Kalimat pertama langsung menjawab (BLUF / "Point" di PREP). */
export function answerFirst(question: string, answer: string, lang: L): boolean {
  const first = sentences(answer)[0] ?? '';
  const words = tokens(first).length;
  if (!words || words > 35) return false;
  const cue =
    lang === 'id'
      ? /^(ya|tidak|menurut saya|saya (memilih|akan|tertarik|adalah|percaya|yakin)|jawabannya|singkatnya|intinya|alasan (utama )?saya|kelebihan saya|nama saya)/i
      : /^(yes|no|i (would|am|believe|chose|think)|my (answer|approach|main|name)|in short|the short answer|the main reason)/i;
  if (cue.test(first.trim())) return true;
  const q = contentStems(question, lang);
  return [...contentStems(first, lang)].some((s) => q.has(s));
}

const FIRST_SINGULAR: Record<L, RegExp> = { id: /\b(saya|aku|gue|gw)\b/gi, en: /\b(i|i'm|i've|i'd|i'll|my|me|myself)\b/gi };
const FIRST_PLURAL: Record<L, RegExp> = { id: /\b(kami|kita|tim kami|tim saya)\b/gi, en: /\b(we|we're|we've|our|us|ourselves|the team)\b/gi };
const TIME_REF: Record<L, RegExp> = {
  id: /\b(\d+\s?(hari|minggu|bulan|tahun|jam)|(19|20)\d{2}|kuartal|semester|q[1-4])\b/gi,
  en: /\b(\d+\s?(days?|weeks?|months?|years?|hours?)|(19|20)\d{2}|quarter|q[1-4])\b/gi,
};
const NUMBER_WORDS: Record<L, RegExp> = {
  id: /\b(dua|tiga|empat|lima|enam|tujuh|delapan|sembilan|sepuluh|puluh|ratus|ribu|juta|miliar|setengah|persen)\b/gi,
  en: /\b(two|three|four|five|six|seven|eight|nine|ten|twenty|hundred|thousand|million|billion|half|percent)\b/gi,
};

/** Rentang panjang jawaban (kata) yang ideal per jenis pertanyaan. */
const IDEAL_WORDS: Record<QuestionType, [number, number]> = {
  introduction: [60, 180],
  behavioral: [90, 260],
  situational: [70, 230],
  technical: [60, 230],
  motivational: [40, 170],
  general: [50, 200],
};

/** Moving-average type-token ratio — keragaman kosakata yang tidak bias panjang teks. */
export function mattr(text: string, window = 25): number {
  const w = tokens(text);
  if (w.length <= window) return w.length ? new Set(w).size / w.length : 0;
  let sum = 0;
  let n = 0;
  for (let i = 0; i + window <= w.length; i++, n++) sum += new Set(w.slice(i, i + window)).size / window;
  return sum / n;
}

export function computeAnswerIndicators(question: string, answer: string, lang: L, type: QuestionType, frameworkCoverage?: number): AnswerIndicators {
  const words = tokens(answer).length;

  // Ownership (BEI): peran pribadi vs "kami".
  const iCount = count(answer, FIRST_SINGULAR[lang]);
  const weCount = count(answer, FIRST_PLURAL[lang]);
  const ratio = iCount + weCount ? iCount / (iCount + weCount) : 0;
  let ownership = iCount + weCount === 0 ? 35 : 30 + 70 * Math.min(1, ratio / 0.6);
  if (words < 12) ownership = Math.min(ownership, 30);

  // Spesifisitas / bukti konkret.
  const numbers = count(answer, /\d+([.,]\d+)?\s?(%|persen|k|rb|jt|x)?/gi) + count(answer, NUMBER_WORDS[lang]);
  const timeRefs = count(answer, TIME_REF[lang]);
  const properNouns = count(answer.replace(/(^|[.!?]\s+)\p{Lu}/gu, '$1'), /\b\p{Lu}[\p{L}\d+#.]{1,}/gu);
  const examples = count(answer, new RegExp(EXAMPLE[lang].source, 'gi'));
  const evidenceCount = numbers * 2 + timeRefs + properNouns * 0.5 + examples;
  const specificity = words < 8 ? 5 : clamp(20 + (evidenceCount / words) * 100 * 12, 5, 100);

  // Relevansi leksikal terhadap pertanyaan (diperhalus LLM bila tersedia).
  const q = contentStems(question, lang);
  const a = contentStems(answer, lang);
  const overlap = q.size ? [...q].filter((s) => a.has(s)).length / q.size : 0.5;
  // Kata kunci saja kurang adil (cerita "deadline" bisa tanpa kata "deadline"), jadi jawaban
  // yang strukturnya cocok dengan jenis pertanyaan juga dianggap lebih relevan.
  let relevance = clamp(40 + overlap * 70 + (frameworkCoverage ?? 0.5) * 25, 0, 100);
  if (words < 8) relevance = Math.min(relevance, 30);

  // Keringkasan: di dalam rentang ideal = 100, plus penalti pengulangan kosakata.
  const [lo, hi] = IDEAL_WORDS[type];
  let conciseness = words >= lo && words <= hi ? 100 : words < lo ? 100 - ((lo - words) / lo) * 90 : 100 - Math.min(60, ((words - hi) / hi) * 100);
  const diversity = mattr(answer);
  if (words >= 30 && diversity < 0.6) conciseness -= (0.6 - diversity) * 120;

  // Cerita behavioral memang dibuka dengan situasi (S pada STAR) — itu juga "langsung ke inti".
  const opensWithContext = type === 'behavioral' && STAR_PATTERNS[lang].situation.test(sentences(answer)[0] ?? '');
  const clarity = answerFirst(question, answer, lang) || opensWithContext ? 100 : words < 8 ? 10 : 45;

  return {
    ownership: clamp(ownership),
    specificity: clamp(specificity),
    relevance,
    conciseness: clamp(conciseness, 5, 100),
    clarity,
    reflection: hasLearning(answer, lang),
    iCount,
    weCount,
    evidenceCount: Math.round(evidenceCount * 10) / 10,
    lexicalDiversity: Math.round(diversity * 100) / 100,
  };
}

// ------------------------------------------------------------
// 4. Agregasi, BARS, sinyal rekrutmen
// ------------------------------------------------------------
const avg = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0);

export function summarizeIndicators(items: { indicators: AnswerIndicators; type: QuestionType; score: number }[]): IndicatorSummary {
  // Ownership & refleksi paling bermakna untuk pertanyaan berbasis pengalaman.
  const exp = items.filter((i) => i.type === 'behavioral' || i.type === 'situational');
  const forOwnership = exp.length ? exp : items;
  const behavioral = items.filter((i) => i.type === 'behavioral');
  const scores = items.map((i) => i.score);
  const mean = avg(scores);
  const sd = Math.sqrt(avg(scores.map((s) => (s - mean) ** 2)));
  return {
    ownership: clamp(avg(forOwnership.map((i) => i.indicators.ownership))),
    specificity: clamp(avg(items.map((i) => i.indicators.specificity))),
    relevance: clamp(avg(items.map((i) => i.indicators.relevance))),
    // Tanpa pertanyaan behavioral, refleksi kurang relevan → nilai netral + bonus bila tetap muncul.
    reflection: behavioral.length
      ? clamp((behavioral.filter((i) => i.indicators.reflection).length / behavioral.length) * 100)
      : clamp(60 + (items.filter((i) => i.indicators.reflection).length / Math.max(1, items.length)) * 40),
    conciseness: clamp(avg(items.map((i) => i.indicators.conciseness))),
    clarity: clamp(avg(items.map((i) => i.indicators.clarity))),
    consistency: items.length < 2 ? 70 : clamp(100 - sd * 2.2),
  };
}

/** Skor gabungan indikator untuk skor keseluruhan (bobot mengikuti validitas prediktif relatif). */
export function indicatorComposite(s: IndicatorSummary): number {
  return clamp(s.relevance * 0.22 + s.specificity * 0.2 + s.ownership * 0.18 + s.clarity * 0.14 + s.conciseness * 0.1 + s.reflection * 0.08 + s.consistency * 0.08);
}

/** Behaviourally Anchored Rating Scale 1–5. */
export function barsLevel(score: number): 1 | 2 | 3 | 4 | 5 {
  return score >= 85 ? 5 : score >= 70 ? 4 : score >= 55 ? 3 : score >= 40 ? 2 : 1;
}

export const BARS_LABEL: Record<number, { id: string; en: string }> = {
  1: { id: 'Tidak memadai', en: 'Unsatisfactory' },
  2: { id: 'Di bawah harapan', en: 'Below expectations' },
  3: { id: 'Memenuhi harapan', en: 'Meets expectations' },
  4: { id: 'Di atas harapan', en: 'Exceeds expectations' },
  5: { id: 'Luar biasa', en: 'Outstanding' },
};

export function hiringSignal(overall: number, s: IndicatorSummary): HiringSignal {
  // Relevansi sangat rendah atau sangat tidak konsisten menurunkan satu tingkat.
  const penalty = s.relevance < 45 || s.consistency < 40 ? 6 : 0;
  const x = overall - penalty;
  return x >= 82 ? 'strong-yes' : x >= 70 ? 'yes' : x >= 58 ? 'lean' : x >= 45 ? 'no' : 'strong-no';
}

export const HIRING_SIGNAL_LABEL: Record<HiringSignal, { id: string; en: string }> = {
  'strong-yes': { id: 'Sangat direkomendasikan', en: 'Strong hire' },
  yes: { id: 'Direkomendasikan', en: 'Hire' },
  lean: { id: 'Borderline — perlu bukti tambahan', en: 'Borderline — needs more evidence' },
  no: { id: 'Belum direkomendasikan', en: 'No hire (yet)' },
  'strong-no': { id: 'Tidak direkomendasikan', en: 'Strong no hire' },
};

export const INDICATOR_INFO: Record<keyof IndicatorSummary, { id: string; en: string; desc: string; method: string }> = {
  relevance: { id: 'Relevansi', en: 'Relevance', desc: 'Seberapa langsung jawaban menjawab pertanyaan yang diajukan.', method: 'Structured interview' },
  specificity: { id: 'Spesifisitas & Bukti', en: 'Specificity & Evidence', desc: 'Angka, rentang waktu, nama alat/proyek, dan contoh konkret per 100 kata.', method: 'BEI — evidence-based' },
  ownership: { id: 'Kepemilikan Peran', en: 'Ownership', desc: 'Kontribusi pribadi ("saya") dibanding kolektif ("kami") pada cerita pengalaman.', method: 'Behavioral Event Interview' },
  clarity: { id: 'Langsung ke Inti', en: 'Answer-first Clarity', desc: 'Kalimat pertama langsung menjawab (Point/BLUF), bukan berputar-putar.', method: 'PREP / BLUF' },
  conciseness: { id: 'Ringkas & Fokus', en: 'Conciseness', desc: 'Panjang sesuai jenis pertanyaan dan minim pengulangan kosakata (MATTR).', method: 'Delivery analysis' },
  reflection: { id: 'Refleksi & Pembelajaran', en: 'Reflection & Learning', desc: 'Menyebut pelajaran / apa yang dilakukan berbeda ke depan.', method: 'STAR-L / CARL' },
  consistency: { id: 'Konsistensi', en: 'Consistency', desc: 'Stabilitas kualitas jawaban antar pertanyaan (rendahnya simpangan skor).', method: 'Structured interview / BARS' },
};

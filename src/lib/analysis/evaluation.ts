// ============================================================
// EVALUATION ENGINE (hybrid)
// ------------------------------------------------------------
//  • Metrik delivery (filler words, tempo bicara, hedging, panjang jawaban)
//    dihitung DETERMINISTIK → konsisten & tidak bisa "dihalusinasikan".
//  • Setiap pertanyaan diklasifikasi (behavioral/situasional/teknis/motivasi/
//    perkenalan) dan dinilai dengan kerangka yang SESUAI — bukan STAR untuk
//    semua pertanyaan (lihat indicators.ts & docs/INTERVIEW_METHODS.md).
//  • Indikator lanjutan: relevansi, spesifisitas, kepemilikan peran, kejelasan,
//    keringkasan, refleksi, konsistensi + level BARS dan sinyal rekrutmen.
//  • Kualitas isi (kekuatan, kelemahan, contoh jawaban, skor) dinilai LLM
//    lokal per jawaban dengan output JSON, lalu diringkas.
//  • Jika LLM gagal / output rusak, setiap bagian punya fallback heuristik
//    sehingga laporan SELALU jadi.
// ============================================================

import type { LocalLLM } from '@/lib/llm/engine';
import { parseLooseJSON } from '@/lib/llm/engine';
import { buildAnswerEvalMessages, buildSummaryMessages } from '@/lib/llm/prompts';
import type { AnswerEvaluation, EvaluationReport, FrameworkCheck, FrameworkId, IndicatorSummary, InterviewConfig, QAItem, QuestionType, ScoreBreakdown, StarCoverage, Turn } from '@/lib/types';
import { countHedges, countWords, detectFillers, mergeFillers } from './fillers';
import {
  barsLevel,
  checkFramework,
  classifyQuestion,
  computeAnswerIndicators,
  FRAMEWORK_NAME,
  heuristicStar,
  hiringSignal,
  indicatorComposite,
  INDICATOR_INFO,
  QUESTION_TYPE_LABEL,
  summarizeIndicators,
} from './indicators';

const clamp = (n: number, lo = 1, hi = 100) => Math.max(lo, Math.min(hi, Math.round(n)));
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

// ------------------------------------------------------------
// Transcript → pasangan Q&A
// ------------------------------------------------------------
export function buildQA(transcript: Turn[], cfg: InterviewConfig): QAItem[] {
  const items: QAItem[] = [];
  for (let i = 0; i < transcript.length; i++) {
    const t = transcript[i];
    if (t.role !== 'interviewer') continue;
    // Gabungkan semua jawaban kandidat sampai giliran interviewer berikutnya.
    const answers: Turn[] = [];
    for (let j = i + 1; j < transcript.length && transcript[j].role === 'candidate'; j++) answers.push(transcript[j]);
    if (!answers.length) continue;
    const answer = answers.map((a) => a.text).join(' ').trim();
    const durationSec = answers.reduce((s, a) => s + (a.durationSec ?? 0), 0);
    const wordCount = countWords(answer);
    items.push({
      question: t.text,
      answer,
      durationSec,
      wordCount,
      wpm: durationSec > 3 ? Math.round((wordCount / durationSec) * 60) : 0,
      fillers: detectFillers(answer, cfg.language, durationSec),
    });
  }
  return items;
}

// ------------------------------------------------------------
// Evaluasi heuristik per jawaban
// ------------------------------------------------------------
interface Ctx {
  type: QuestionType;
  index: number;
}

function heuristicAnswerScore(qa: QAItem, framework: FrameworkCheck, specificity: number, relevance: number): number {
  const w = qa.wordCount;
  const lengthScore = w < 8 ? 10 : w < 20 ? 30 : w < 50 ? 45 : w <= 260 ? 58 : 48;
  const evidence = specificity >= 50 ? 8 : specificity >= 35 ? 4 : 0;
  const offTopic = relevance < 45 ? -10 : 0;
  return clamp(lengthScore + framework.coverage * 32 + evidence + offTopic, 1, 95);
}

const MISSING_TIPS: Record<string, { id: string; en: string }> = {
  situation: { id: 'Konteks/situasi belum dijelaskan.', en: 'The situation/context is missing.' },
  task: { id: 'Target atau tanggung jawab Anda belum jelas.', en: 'Your goal or responsibility is unclear.' },
  action: { id: 'Tindakan pribadi Anda kurang jelas.', en: 'Your personal actions are unclear.' },
  result: { id: 'Belum menyebutkan hasil yang terukur.', en: 'No measurable result mentioned.' },
  learning: { id: 'Belum menyebut pelajaran yang Anda ambil (L pada STAR-L).', en: 'No lesson learned mentioned (the L in STAR-L).' },
  clarify: { id: 'Belum mengklarifikasi/menganalisis masalah sebelum bertindak.', en: 'You did not clarify/analyse the problem before acting.' },
  steps: { id: 'Langkah penyelesaian belum runtut (pertama, kedua, …).', en: 'Steps are not laid out in order (first, second, …).' },
  rationale: { id: 'Alasan di balik keputusan / trade-off belum dijelaskan.', en: 'The reasoning / trade-offs are not explained.' },
  measure: { id: 'Belum menyebut cara mengukur keberhasilan.', en: 'No way to measure success mentioned.' },
  concept: { id: 'Konsep inti belum dijelaskan dengan jelas.', en: 'The core concept is not clearly explained.' },
  example: { id: 'Belum ada contoh penerapan nyata.', en: 'No real applied example.' },
  tradeoff: { id: 'Belum membahas kelebihan/kekurangan (trade-off).', en: 'No pros/cons (trade-offs) discussed.' },
  present: { id: 'Belum menyebut peran/status Anda saat ini.', en: 'Your current role/status is missing.' },
  past: { id: 'Pengalaman relevan sebelumnya belum disebut.', en: 'Relevant past experience is missing.' },
  future: { id: 'Belum menjelaskan mengapa posisi ini langkah berikutnya bagi Anda.', en: 'You did not explain why this role is your next step.' },
  point: { id: 'Kalimat pertama belum langsung menjawab pertanyaan.', en: 'Your first sentence does not answer the question directly.' },
  reason: { id: 'Alasan ("karena …") belum disampaikan.', en: 'No reason ("because …") given.' },
  point2: { id: 'Tutup dengan kalimat yang menegaskan kembali poin utama.', en: 'Close by restating your main point.' },
};

const IMPROVED_TEMPLATE: Record<FrameworkId, { id: string; en: string }> = {
  STARL: {
    id: 'Gunakan STAR-L: (S) konteks singkat, (T) target/tanggung jawab Anda, (A) 2–3 langkah konkret yang ANDA lakukan, (R) hasil terukur, mis. "waktu proses turun 30% dalam 2 bulan", (L) satu pelajaran yang kini Anda terapkan.',
    en: 'Use STAR-L: (S) brief context, (T) your goal, (A) 2–3 concrete steps YOU took, (R) a measurable result, e.g. "cut processing time by 30% in 2 months", (L) one lesson you now apply.',
  },
  SITUATIONAL: {
    id: 'Jawab situasional dengan: (1) klarifikasi & cari akar masalah, (2) langkah berurutan yang akan Anda ambil, (3) alasan/trade-off tiap keputusan, (4) cara mengukur keberhasilan dan tindak lanjut.',
    en: 'For situational questions: (1) clarify and find the root cause, (2) ordered steps you would take, (3) the reasoning/trade-offs, (4) how you would measure success and follow up.',
  },
  TECHNICAL: {
    id: 'Jawab teknis dengan: definisi/konsep singkat → contoh nyata dari proyek Anda (angka bila ada) → kelebihan, kekurangan, dan kapan Anda memilih alternatif lain.',
    en: 'For technical questions: short definition → a real example from your work (with numbers) → pros, cons, and when you would choose an alternative.',
  },
  PREP: {
    id: 'Gunakan PREP: (P) jawab langsung di kalimat pertama, (R) alasan utama, (E) satu contoh/pengalaman pendukung, (P) tutup dengan menegaskan poin dan kaitannya dengan posisi.',
    en: 'Use PREP: (P) answer directly in the first sentence, (R) main reason, (E) one supporting example, (P) close by restating the point and linking it to the role.',
  },
  PPF: {
    id: 'Gunakan Present–Past–Future: peran/status Anda saat ini → 1–2 pengalaman relevan beserta pencapaian → mengapa posisi ini langkah berikutnya yang tepat.',
    en: 'Use Present–Past–Future: your current role → 1–2 relevant experiences with achievements → why this role is the right next step.',
  },
};

function heuristicAnswerEval(qa: QAItem, cfg: InterviewConfig, ctx: Ctx, starOverride?: StarCoverage): AnswerEvaluation {
  const lang = cfg.language;
  const id = lang === 'id';
  const star = starOverride ?? heuristicStar(qa.answer, lang);
  const framework = checkFramework(ctx.type, qa.question, qa.answer, lang, star);
  const indicators = computeAnswerIndicators(qa.question, qa.answer, lang, ctx.type, framework.coverage);
  const score = heuristicAnswerScore(qa, framework, indicators.specificity, indicators.relevance);

  const strengths: string[] = [];
  const weaknesses: string[] = [];
  if (framework.coverage >= 0.75) strengths.push(id ? `Struktur jawaban sudah sesuai kerangka ${FRAMEWORK_NAME[framework.id].id.split(' ')[0]}.` : `Answer follows the ${FRAMEWORK_NAME[framework.id].en.split(' ')[0]} structure.`);
  if (indicators.specificity >= 55) strengths.push(id ? 'Menyertakan bukti konkret (angka, waktu, atau nama proyek/alat).' : 'Includes concrete evidence (numbers, timeframes, tools/projects).');
  if (qa.wordCount >= 50 && indicators.relevance >= 60) strengths.push(id ? 'Jawaban lengkap dan relevan dengan pertanyaan.' : 'Complete and relevant answer.');
  if (indicators.reflection) strengths.push(id ? 'Menunjukkan refleksi dan pembelajaran.' : 'Shows reflection and learning.');

  if (qa.wordCount < 25) weaknesses.push(id ? 'Jawaban terlalu singkat; kurang bukti dan konteks.' : 'Answer is too short; lacks evidence and context.');
  if (indicators.relevance < 50 && qa.wordCount >= 8) weaknesses.push(id ? 'Jawaban kurang menjawab inti pertanyaan.' : 'The answer drifts from the actual question.');
  for (const item of framework.items) if (!item.ok && MISSING_TIPS[item.key]) weaknesses.push(MISSING_TIPS[item.key][lang]);
  if ((ctx.type === 'behavioral' || ctx.type === 'situational') && indicators.ownership < 50 && qa.wordCount >= 25)
    weaknesses.push(id ? 'Peran pribadi kurang terlihat — terlalu banyak "kami", sedikit "saya".' : 'Personal contribution is unclear — lots of "we", little "I".');

  return {
    question: qa.question,
    answer: qa.answer,
    score,
    strengths: strengths.slice(0, 2),
    weaknesses: weaknesses.slice(0, 3),
    improvedAnswer: IMPROVED_TEMPLATE[framework.id][lang],
    star,
    source: 'heuristic',
    questionType: ctx.type,
    framework,
    indicators,
    bars: barsLevel(score),
  };
}

// ------------------------------------------------------------
// Evaluasi per jawaban oleh LLM
// ------------------------------------------------------------
interface LlmAnswerJson {
  score?: number;
  relevance?: number;
  strengths?: string[];
  weaknesses?: string[];
  improved_answer?: string;
  star?: Partial<StarCoverage>;
}

async function llmAnswerEval(llm: LocalLLM, cfg: InterviewConfig, qa: QAItem, ctx: Ctx): Promise<AnswerEvaluation> {
  const fallback = heuristicAnswerEval(qa, cfg, ctx);
  if (qa.wordCount < 3) return { ...fallback, score: Math.min(fallback.score, 10), bars: 1 };
  try {
    const raw = await llm.generate(buildAnswerEvalMessages(cfg, qa, ctx.type, FRAMEWORK_NAME[fallback.framework!.id][cfg.language]), {
      temperature: 0.2,
      maxTokens: 460,
      json: true,
    });
    const j = parseLooseJSON<LlmAnswerJson>(raw);
    const llmScore = typeof j?.score === 'number' ? j.score : Number(j?.score);
    if (!j || !Number.isFinite(llmScore)) return fallback;
    const star: StarCoverage = {
      situation: !!(j.star?.situation ?? fallback.star.situation),
      task: !!(j.star?.task ?? fallback.star.task),
      action: !!(j.star?.action ?? fallback.star.action),
      result: !!(j.star?.result ?? fallback.star.result),
    };
    // Kerangka & indikator dihitung ulang dengan STAR dari LLM (lebih paham konteks).
    const base = heuristicAnswerEval(qa, cfg, ctx, star);
    const indicators = { ...base.indicators! };
    const rel = Number(j.relevance);
    if (Number.isFinite(rel) && rel >= 1 && rel <= 5) indicators.relevance = clamp(indicators.relevance * 0.4 + ((rel - 1) / 4) * 100 * 0.6, 0);

    // Kalibrasi: model kecil cenderung terlalu murah hati → blend dengan heuristik.
    const blended = clamp(clamp(llmScore) * 0.75 + base.score * 0.25);
    const score = qa.wordCount < 15 ? Math.min(blended, 35) : blended;
    return {
      ...base,
      score,
      strengths: cleanList(j.strengths, base.strengths, 3),
      weaknesses: cleanList(j.weaknesses, base.weaknesses, 3),
      improvedAnswer: typeof j.improved_answer === 'string' && j.improved_answer.length > 20 ? j.improved_answer.trim() : base.improvedAnswer,
      source: 'llm',
      indicators,
      bars: barsLevel(score),
    };
  } catch {
    return fallback;
  }
}

function cleanList(xs: unknown, fallback: string[], max: number): string[] {
  if (!Array.isArray(xs)) return fallback;
  const out = xs.filter((x): x is string => typeof x === 'string' && x.trim().length > 3).map((x) => x.trim());
  return out.length ? out.slice(0, max) : fallback;
}

// ------------------------------------------------------------
// Skor delivery
// ------------------------------------------------------------
function communicationScore(qa: QAItem[], fillerRatio: number, avgWpm: number): number {
  let s = 92;
  s -= Math.min(35, fillerRatio * 450); // 4% filler ≈ -18
  if (avgWpm) {
    if (avgWpm < 100) s -= Math.min(20, (100 - avgWpm) / 2);
    if (avgWpm > 170) s -= Math.min(20, (avgWpm - 170) / 2);
  }
  const veryShort = qa.filter((q) => q.wordCount < 15).length;
  s -= veryShort * 6;
  return clamp(s);
}

function confidenceScore(qa: QAItem[], lang: 'id' | 'en'): number {
  const words = qa.reduce((a, q) => a + q.wordCount, 0);
  const hedges = qa.reduce((a, q) => a + countHedges(q.answer, lang), 0);
  let s = 88 - Math.min(35, (words ? hedges / words : 0) * 900);
  s -= qa.filter((q) => q.wordCount < 12).length * 8;
  return clamp(s);
}

// ------------------------------------------------------------
// ORKESTRASI LAPORAN
// ------------------------------------------------------------
export type EvalProgress = (done: number, total: number, label: string) => void;

export async function generateReport(llm: LocalLLM | null, cfg: InterviewConfig, qa: QAItem[], onProgress?: EvalProgress): Promise<EvaluationReport> {
  if (llm?.backend === 'mock') llm = null; // mode demo → evaluasi heuristik murni
  const lang = cfg.language;
  const id = lang === 'id';
  const total = qa.length + 1;
  const perAnswer: AnswerEvaluation[] = [];

  for (let i = 0; i < qa.length; i++) {
    onProgress?.(i, total, id ? `Menilai jawaban ${i + 1} dari ${qa.length}…` : `Scoring answer ${i + 1} of ${qa.length}…`);
    const ctx: Ctx = { type: classifyQuestion(qa[i].question, lang, i, cfg.questionCount), index: i };
    perAnswer.push(llm ? await llmAnswerEval(llm, cfg, qa[i], ctx) : heuristicAnswerEval(qa[i], cfg, ctx));
  }

  const totalWords = qa.reduce((a, q) => a + q.wordCount, 0);
  const totalSec = qa.reduce((a, q) => a + q.durationSec, 0);
  const fillers = mergeFillers(qa.map((q) => q.fillers), totalWords, totalSec);
  const timed = qa.filter((q) => q.wpm > 0);
  const avgWpm = Math.round(avg(timed.map((q) => q.wpm)));

  const content = clamp(avg(perAnswer.map((p) => p.score)) || 1);
  // Struktur = kecocokan dengan kerangka yang SESUAI jenis pertanyaan (bukan STAR untuk semua).
  const structure = clamp(avg(perAnswer.map((p) => (p.framework?.coverage ?? 0) * 100)) * 0.7 + content * 0.3);
  const communication = communicationScore(qa, fillers.ratio, avgWpm);
  const confidence = confidenceScore(qa, lang);
  const indicators: IndicatorSummary | undefined = perAnswer.length
    ? summarizeIndicators(perAnswer.map((p) => ({ indicators: p.indicators!, type: p.questionType!, score: p.score })))
    : undefined;

  // Ringkasan akhir oleh LLM
  onProgress?.(qa.length, total, id ? 'Menyusun ringkasan & rekomendasi…' : 'Writing summary & recommendations…');
  const digest = perAnswer
    .map(
      (p, i) =>
        `Q${i + 1} [${QUESTION_TYPE_LABEL[p.questionType ?? 'general'][lang]}] (${p.score}/100): ${p.question}\n- ${id ? 'Kekuatan' : 'Strengths'}: ${p.strengths.join('; ')}\n- ${id ? 'Kelemahan' : 'Weaknesses'}: ${p.weaknesses.join('; ')}`,
    )
    .join('\n')
    .concat(`\n${id ? 'Filler words' : 'Filler words'}: ${fillers.total} (${(fillers.ratio * 100).toFixed(1)}%)${avgWpm ? `, ${id ? 'tempo' : 'pace'} ${avgWpm} wpm` : ''}`)
    .concat(
      indicators
        ? `\n${id ? 'Indikator' : 'Indicators'}: ${(Object.keys(indicators) as (keyof IndicatorSummary)[]).map((k) => `${INDICATOR_INFO[k][lang]} ${indicators[k]}`).join(', ')}`
        : '',
    );

  let summary = '';
  let strengths: string[] = [];
  let weaknesses: string[] = [];
  let recommendations: string[] = [];
  let roleFit = clamp(content * 0.6 + structure * 0.2 + confidence * 0.2);
  let usedLLM = perAnswer.some((p) => p.source === 'llm');

  if (llm && qa.length) {
    try {
      const raw = await llm.generate(buildSummaryMessages(cfg, digest), { temperature: 0.3, maxTokens: 600, json: true });
      const j = parseLooseJSON<{ summary?: string; strengths?: string[]; weaknesses?: string[]; recommendations?: string[]; role_fit?: number }>(raw);
      if (j) {
        summary = typeof j.summary === 'string' ? j.summary.trim() : '';
        strengths = cleanList(j.strengths, [], 4);
        weaknesses = cleanList(j.weaknesses, [], 4);
        recommendations = cleanList(j.recommendations, [], 5);
        const rf = Number(j.role_fit);
        if (Number.isFinite(rf)) roleFit = clamp(clamp(rf) * 0.5 + roleFit * 0.5);
        usedLLM = true;
      }
    } catch {
      /* fallback di bawah */
    }
  }

  // Fallback heuristik untuk bagian yang kosong
  if (!strengths.length) strengths = uniq(perAnswer.flatMap((p) => p.strengths)).slice(0, 3);
  if (!weaknesses.length) weaknesses = uniq(perAnswer.flatMap((p) => p.weaknesses)).slice(0, 3);
  if (!recommendations.length) recommendations = defaultRecommendations(cfg, fillers.ratio, avgWpm, structure, indicators);
  if (fillers.ratio > 0.03) {
    const top = Object.entries(fillers.breakdown).sort((a, b) => b[1] - a[1])[0]?.[0];
    const tip = id
      ? `Kurangi filler words${top ? ` (paling sering: "${top}")` : ''}: ganti dengan jeda diam 1 detik sebelum menjawab.`
      : `Reduce filler words${top ? ` (most frequent: "${top}")` : ''}: replace them with a 1-second silent pause.`;
    if (!recommendations.some((r) => /filler/i.test(r))) recommendations.unshift(tip);
  }

  const scores: ScoreBreakdown = { content, structure, communication, confidence, roleFit };
  const composite = indicators ? indicatorComposite(indicators) : content;
  const overallScore = clamp(content * 0.3 + structure * 0.15 + communication * 0.15 + confidence * 0.1 + roleFit * 0.1 + composite * 0.2);
  if (!summary) summary = defaultSummary(cfg, overallScore);

  onProgress?.(total, total, id ? 'Selesai.' : 'Done.');

  return {
    overallScore,
    scores,
    summary,
    strengths,
    weaknesses,
    recommendations: recommendations.slice(0, 6),
    fillers,
    avgWpm,
    perAnswer,
    generatedBy: usedLLM ? 'hybrid' : 'heuristic',
    modelId: llm?.modelId ?? 'heuristic',
    indicators,
    hiringSignal: indicators ? hiringSignal(overallScore, indicators) : undefined,
  };
}

const uniq = (xs: string[]) => [...new Set(xs)];

function defaultRecommendations(cfg: InterviewConfig, fillerRatio: number, wpm: number, structure: number, ind?: IndicatorSummary): string[] {
  const id = cfg.language === 'id';
  const r: string[] = [];
  if (ind && ind.relevance < 55) r.push(id ? 'Jawab inti pertanyaan di kalimat pertama, lalu baru beri konteks. Ulangi kata kunci pertanyaan agar fokus.' : 'Answer the core question in your first sentence, then add context. Echo the question keywords to stay on target.');
  if (structure < 70) r.push(id ? 'Pakai kerangka sesuai jenis pertanyaan: STAR-L untuk pengalaman, langkah–alasan–ukuran untuk situasi hipotetis, PREP untuk motivasi/opini.' : 'Use the framework that fits the question: STAR-L for past experience, steps–rationale–measure for hypotheticals, PREP for motivation/opinion.');
  if (ind && ind.specificity < 50) r.push(id ? 'Tambahkan bukti: angka (%, Rp, jumlah pengguna), rentang waktu, dan nama proyek/alat di setiap cerita.' : 'Add evidence: numbers (%, revenue, users), timeframes, and project/tool names in every story.');
  if (ind && ind.ownership < 55) r.push(id ? 'Tonjolkan kontribusi pribadi: ganti "kami melakukan" dengan "saya bertanggung jawab atas … dan saya …".' : 'Highlight your own contribution: replace "we did" with "I was responsible for … and I …".');
  if (ind && ind.reflection < 50) r.push(id ? 'Akhiri cerita pengalaman dengan satu pelajaran: "Dari situ saya belajar …, dan sekarang saya selalu …".' : 'End experience stories with a lesson: "I learned …, and now I always …".');
  if (ind && ind.consistency < 50) r.push(id ? 'Kualitas jawaban naik-turun antar pertanyaan: siapkan bank cerita untuk tiap jenis pertanyaan (pengalaman, situasi, teknis, motivasi) agar tidak ada jawaban yang "kosong".' : 'Answer quality varies a lot between questions: prepare a story bank for each question type (experience, situational, technical, motivation).');
  if (ind && ind.conciseness < 55) r.push(id ? 'Atur panjang jawaban: 1–2 menit (±100–250 kata) untuk cerita pengalaman, lebih singkat untuk pertanyaan motivasi.' : 'Calibrate length: 1–2 minutes (~100–250 words) for experience stories, shorter for motivation questions.');
  if (ind && ind.clarity < 55) r.push(id ? 'Latih pola PREP: Point–Reason–Example–Point agar jawaban langsung ke inti.' : 'Practice PREP: Point–Reason–Example–Point to get to the point fast.');
  if (wpm && wpm > 170) r.push(id ? 'Tempo bicara terlalu cepat; tarik napas dan beri jeda di akhir setiap poin.' : 'You speak too fast; breathe and pause at the end of each point.');
  if (wpm && wpm < 100) r.push(id ? 'Tempo bicara cukup lambat; latih jawaban inti 60–90 detik agar lebih lancar.' : 'Your pace is slow; rehearse 60–90 second core answers for fluency.');
  if (fillerRatio > 0.02) r.push(id ? 'Rekam diri Anda menjawab 3 pertanyaan per hari dan hitung filler words untuk melatih kesadaran.' : 'Record yourself answering 3 questions daily and count filler words to build awareness.');
  r.push(id ? `Riset perusahaan & posisi ${cfg.roleTitle}, lalu hubungkan setiap jawaban dengan kebutuhan posisi tersebut.` : `Research the company and the ${cfg.roleTitle} role, then link every answer to its needs.`);
  return r;
}

function defaultSummary(cfg: InterviewConfig, score: number): string {
  const id = cfg.language === 'id';
  if (score >= 80) return id ? 'Performa sangat baik: jawaban relevan, terstruktur, dan meyakinkan.' : 'Strong performance: relevant, structured, and convincing answers.';
  if (score >= 60) return id ? 'Performa cukup baik dengan fondasi yang solid, namun beberapa jawaban masih perlu bukti konkret dan struktur yang lebih rapi.' : 'Decent performance with a solid base, but several answers need more concrete evidence and structure.';
  return id ? 'Masih banyak ruang perbaikan: fokus pada jawaban yang lebih spesifik, terstruktur sesuai jenis pertanyaan, dan disampaikan dengan percaya diri.' : 'Significant room to improve: focus on specific, well-structured, confidently delivered answers.';
}

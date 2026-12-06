// ============================================================
// Tipe data inti aplikasi
// ============================================================

export type InterviewStyle = 'formal' | 'informal' | 'pressure';
export type Language = 'id' | 'en';
export type Seniority = 'intern' | 'junior' | 'mid' | 'senior' | 'lead';
export type SttEngine = 'whisper' | 'webspeech';
export type WhisperSize = 'base' | 'small';
export type LlmBackend = 'webllm' | 'transformers' | 'mock';

export interface InterviewConfig {
  candidateName: string;
  roleCategory: string; // id dari ROLE_PRESETS
  roleTitle: string; // contoh: "Frontend Engineer"
  seniority: Seniority;
  style: InterviewStyle;
  language: Language;
  questionCount: number; // jumlah pertanyaan utama
  cvText: string; // teks hasil ekstraksi CV (boleh kosong)
  cvFileName?: string;
  modelId: string;
  sttEngine: SttEngine;
  whisperSize?: WhisperSize; // opsional: sesi lama belum punya field ini
  record: boolean;
}

export interface Turn {
  role: 'interviewer' | 'candidate';
  text: string;
  ts: number; // epoch ms
  durationSec?: number; // durasi jawaban (khusus kandidat)
}

export interface FillerStat {
  total: number;
  perMinute: number;
  ratio: number; // filler / total kata (0..1)
  breakdown: Record<string, number>;
}

/** Satu pasangan pertanyaan–jawaban + metrik delivery yang dihitung deterministik */
export interface QAItem {
  question: string;
  answer: string;
  durationSec: number;
  wordCount: number;
  wpm: number;
  fillers: FillerStat;
}

export interface StarCoverage {
  situation: boolean;
  task: boolean;
  action: boolean;
  result: boolean;
}

/** Jenis pertanyaan → menentukan kerangka jawaban yang dinilai. */
export type QuestionType = 'introduction' | 'behavioral' | 'situational' | 'technical' | 'motivational' | 'general';

/** STAR-L (behavioral), SITUATIONAL (Latham), TECHNICAL, PREP, PPF (Present–Past–Future). */
export type FrameworkId = 'STARL' | 'SITUATIONAL' | 'TECHNICAL' | 'PREP' | 'PPF';

export interface FrameworkCheck {
  id: FrameworkId;
  items: { key: string; label: string; ok: boolean }[];
  coverage: number; // 0..1
}

/** Indikator deterministik per jawaban (0–100 kecuali disebut lain). */
export interface AnswerIndicators {
  ownership: number; // peran pribadi "saya" vs "kami" (BEI)
  specificity: number; // angka, waktu, nama alat/proyek, contoh
  relevance: number; // menjawab pertanyaan yang diajukan
  conciseness: number; // panjang sesuai jenis pertanyaan & minim pengulangan
  clarity: number; // answer-first (PREP/BLUF)
  reflection: boolean; // menyebut pelajaran (L pada STAR-L / CARL)
  iCount: number;
  weCount: number;
  evidenceCount: number;
  lexicalDiversity: number; // MATTR 0..1
}

export interface IndicatorSummary {
  relevance: number;
  specificity: number;
  ownership: number;
  clarity: number;
  conciseness: number;
  reflection: number;
  consistency: number;
}

export type HiringSignal = 'strong-yes' | 'yes' | 'lean' | 'no' | 'strong-no';

export interface AnswerEvaluation {
  question: string;
  answer: string;
  score: number; // 1–100
  strengths: string[];
  weaknesses: string[];
  improvedAnswer: string;
  star: StarCoverage;
  source: 'llm' | 'heuristic';
  // Opsional: sesi lama (sebelum indikator lanjutan) tidak memiliki field ini.
  questionType?: QuestionType;
  framework?: FrameworkCheck;
  indicators?: AnswerIndicators;
  bars?: 1 | 2 | 3 | 4 | 5;
}

export interface ScoreBreakdown {
  content: number; // relevansi & kedalaman isi
  structure: number; // struktur / STAR
  communication: number; // kejelasan, tempo, filler
  confidence: number; // ketegasan, panjang jawaban, minim hedging
  roleFit: number; // kecocokan dengan posisi
}

export interface EvaluationReport {
  overallScore: number; // 1–100
  scores: ScoreBreakdown;
  summary: string;
  strengths: string[];
  weaknesses: string[];
  recommendations: string[];
  fillers: FillerStat;
  avgWpm: number;
  perAnswer: AnswerEvaluation[];
  generatedBy: 'hybrid' | 'heuristic';
  modelId: string;
  indicators?: IndicatorSummary;
  hiringSignal?: HiringSignal;
}

export interface SessionRecord {
  id: string;
  createdAt: number;
  config: InterviewConfig;
  transcript: Turn[];
  qa: QAItem[];
  report?: EvaluationReport;
  durationSec: number;
  hasRecording: boolean;
  recordingMime?: string;
  recordingSize?: number;
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface LoadProgress {
  progress: number; // 0..1
  text: string;
}

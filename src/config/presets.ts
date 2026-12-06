import type { InterviewStyle, LlmBackend, Seniority, WhisperSize } from '@/lib/types';

// ============================================================
// Model LLM lokal yang didukung
// ============================================================
export interface ModelOption {
  id: string;
  label: string;
  backend: LlmBackend;
  downloadMB: number; // perkiraan ukuran unduhan pertama (setelah itu di-cache browser)
  vramMB: number;
  note: string;
  recommended?: boolean;
}

/**
 * ID model WebLLM memakai suffix `q4f16_1` (butuh fitur WebGPU `shader-f16`).
 * Jika GPU tidak mendukung f16, engine otomatis mengganti ke varian `q4f32_1`.
 */
export const MODEL_OPTIONS: ModelOption[] = [
  {
    id: 'Qwen2.5-1.5B-Instruct-q4f16_1-MLC',
    label: 'Qwen2.5 1.5B Instruct',
    backend: 'webllm',
    downloadMB: 1000,
    vramMB: 1700,
    note: 'Seimbang: cepat, bahasa Indonesia baik. Cocok untuk laptop dengan iGPU modern.',
    recommended: true,
  },
  {
    id: 'Qwen2.5-3B-Instruct-q4f16_1-MLC',
    label: 'Qwen2.5 3B Instruct',
    backend: 'webllm',
    downloadMB: 1800,
    vramMB: 2600,
    note: 'Kualitas pertanyaan & evaluasi lebih tajam. Butuh GPU ≥ 4 GB.',
  },
  {
    id: 'Llama-3.2-3B-Instruct-q4f16_1-MLC',
    label: 'Llama 3.2 3B Instruct',
    backend: 'webllm',
    downloadMB: 1800,
    vramMB: 2300,
    note: 'Sangat baik untuk wawancara berbahasa Inggris.',
  },
  {
    id: 'Qwen2.5-0.5B-Instruct-q4f16_1-MLC',
    label: 'Qwen2.5 0.5B Instruct (ringan)',
    backend: 'webllm',
    downloadMB: 400,
    vramMB: 950,
    note: 'Paling ringan untuk perangkat lemah. Kualitas evaluasi terbatas.',
  },
  {
    id: 'onnx-community/Qwen2.5-0.5B-Instruct',
    label: 'Qwen2.5 0.5B (CPU / tanpa WebGPU)',
    backend: 'transformers',
    downloadMB: 480,
    vramMB: 0,
    note: 'Fallback Transformers.js + WebAssembly untuk browser tanpa WebGPU. Lambat.',
  },
  {
    id: 'demo-mock',
    label: 'Mode Demo (tanpa model)',
    backend: 'mock',
    downloadMB: 0,
    vramMB: 0,
    note: 'Pertanyaan skrip + evaluasi heuristik. Untuk mencoba UI, kamera, rekaman & laporan tanpa mengunduh apa pun.',
  },
];

export const DEFAULT_MODEL_ID = MODEL_OPTIONS[0].id;
export const CPU_FALLBACK_MODEL_ID = 'onnx-community/Qwen2.5-0.5B-Instruct';

export function getModelOption(id: string): ModelOption {
  return MODEL_OPTIONS.find((m) => m.id === id) ?? MODEL_OPTIONS[0];
}

/** Model Whisper untuk STT lokal (Transformers.js). Multibahasa, termasuk Indonesia. */
export interface WhisperModelOption {
  size: WhisperSize;
  id: string;
  label: string;
  note: string;
}

export const WHISPER_MODELS: Record<WhisperSize, WhisperModelOption> = {
  small: {
    size: 'small',
    id: 'onnx-community/whisper-small',
    label: 'Whisper Small',
    note: '~250–590 MB. Akurasi Bahasa Indonesia jauh lebih baik. Disarankan.',
  },
  base: {
    size: 'base',
    id: 'onnx-community/whisper-base',
    label: 'Whisper Base',
    note: '~80–210 MB. Lebih cepat & ringan, tetapi lebih sering salah dengar untuk Bahasa Indonesia.',
  },
};

export function getWhisperModel(size: WhisperSize | undefined): WhisperModelOption {
  return WHISPER_MODELS[size ?? 'small'] ?? WHISPER_MODELS.small;
}

// ============================================================
// Role / posisi
// ============================================================
export interface RolePreset {
  id: string;
  label: string;
  titles: string[];
  focus: string; // kompetensi yang digali interviewer
}

export const ROLE_PRESETS: RolePreset[] = [
  {
    id: 'tech',
    label: 'Teknologi',
    titles: ['Frontend Engineer', 'Backend Engineer', 'Full-Stack Developer', 'Data Analyst', 'Data Scientist', 'Mobile Developer', 'DevOps Engineer', 'QA Engineer'],
    focus: 'pemecahan masalah teknis, arsitektur & trade-off, kualitas kode, debugging, kolaborasi tim engineering, pembelajaran teknologi baru',
  },
  {
    id: 'marketing',
    label: 'Marketing',
    titles: ['Digital Marketing Specialist', 'Content Strategist', 'Brand Manager', 'Performance Marketer', 'Social Media Specialist'],
    focus: 'strategi kampanye, metrik (CAC, ROAS, CTR, retensi), pemahaman audiens, kreativitas berbasis data, eksperimen A/B',
  },
  {
    id: 'business',
    label: 'Bisnis',
    titles: ['Business Analyst', 'Business Development', 'Account Manager', 'Product Manager', 'Management Trainee'],
    focus: 'analisis bisnis, negosiasi, prioritisasi, pengambilan keputusan berbasis data, manajemen stakeholder',
  },
  {
    id: 'design',
    label: 'Desain',
    titles: ['UI/UX Designer', 'Product Designer', 'Graphic Designer', 'UX Researcher'],
    focus: 'proses desain, riset pengguna, menerima kritik, kolaborasi dengan engineer & PM, portofolio',
  },
  {
    id: 'finance',
    label: 'Keuangan',
    titles: ['Financial Analyst', 'Accountant', 'Auditor', 'Finance Officer'],
    focus: 'ketelitian, analisis laporan keuangan, kepatuhan & regulasi, pemodelan, integritas',
  },
  {
    id: 'hr',
    label: 'HR & Operasional',
    titles: ['HR Generalist', 'Talent Acquisition', 'Operations Specialist', 'Customer Success'],
    focus: 'komunikasi interpersonal, penyelesaian konflik, proses & SOP, empati, orientasi layanan',
  },
  {
    id: 'custom',
    label: 'Lainnya (ketik sendiri)',
    titles: [],
    focus: 'kompetensi inti posisi tersebut, motivasi, pengalaman relevan, dan soft skill',
  },
];

export function getRolePreset(id: string): RolePreset {
  return ROLE_PRESETS.find((r) => r.id === id) ?? ROLE_PRESETS[ROLE_PRESETS.length - 1];
}

export const SENIORITY_LABEL: Record<Seniority, string> = {
  intern: 'Intern / Magang',
  junior: 'Junior (0–2 thn)',
  mid: 'Mid-level (2–5 thn)',
  senior: 'Senior (5+ thn)',
  lead: 'Lead / Manager',
};

// ============================================================
// Gaya wawancara
// ============================================================
export interface StylePreset {
  id: InterviewStyle;
  label: string;
  tagline: string;
  interviewerName: string;
  interviewerTitle: string;
  ttsRate: number;
  ttsPitch: number;
  temperature: number;
}

export const STYLE_PRESETS: Record<InterviewStyle, StylePreset> = {
  formal: {
    id: 'formal',
    label: 'Formal',
    tagline: 'Gaya korporat: terstruktur, sopan, dan ketat.',
    interviewerName: 'Ibu Ratna',
    interviewerTitle: 'Senior HR Manager',
    ttsRate: 0.98,
    ttsPitch: 1.0,
    temperature: 0.5,
  },
  informal: {
    id: 'informal',
    label: 'Informal',
    tagline: 'Gaya startup: santai, ngobrol, tapi tetap menggali.',
    interviewerName: 'Dimas',
    interviewerTitle: 'Head of Engineering',
    ttsRate: 1.05,
    ttsPitch: 1.05,
    temperature: 0.75,
  },
  pressure: {
    id: 'pressure',
    label: 'Pressure Test',
    tagline: 'Stress interview: menyela, skeptis, menguji ketenangan.',
    interviewerName: 'Pak Hendra',
    interviewerTitle: 'VP of Operations',
    ttsRate: 1.08,
    ttsPitch: 0.9,
    temperature: 0.6,
  },
};

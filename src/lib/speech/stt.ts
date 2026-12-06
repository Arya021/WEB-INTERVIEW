// ============================================================
// SPEECH-TO-TEXT
// ------------------------------------------------------------
// Dua mesin dengan antarmuka yang sama:
//  • WhisperSTT   → 100% lokal (Transformers.js). Rekam per jawaban,
//                   lalu transkripsi saat kandidat selesai bicara.
//  • WebSpeechSTT → cepat & ada teks real-time, TETAPI di Chrome/Edge
//                   audio diproses di server Google/Microsoft.
//
// Robustness:
//  • Audio di-decode lewat OfflineAudioContext (tidak butuh gesture, tidak
//    menghabiskan kuota AudioContext) lalu dianalisis: hening total tidak
//    dikirim ke Whisper (mencegah halusinasi "Terima kasih."), bagian hening
//    di awal/akhir dipotong, dan volume rendah dinormalisasi.
//  • Output Whisper dibersihkan dari halusinasi umum & pengulangan berulang.
//  • Worker crash / timeout tidak membuat UI menggantung selamanya.
//  • `lastIssue` memberi tahu UI *mengapa* transkrip kosong.
// ============================================================

import { getWhisperModel } from '@/config/presets';
import type { Language, LoadProgress, WhisperSize } from '@/lib/types';

export type SttIssue = 'silent' | 'muted' | 'too-short' | 'no-mic' | 'engine-error' | 'network' | 'not-allowed' | null;

export interface SpeechToText {
  readonly kind: 'whisper' | 'webspeech';
  readonly realtime: boolean;
  /** Alasan transkrip terakhir kosong/gagal (untuk pesan ke pengguna). */
  readonly lastIssue: SttIssue;
  /** Mulai mendengarkan satu jawaban. */
  start(onInterim?: (text: string) => void): void;
  /** Berhenti dan kembalikan transkrip final jawaban. */
  stop(): Promise<string>;
  dispose(): void;
}

const SAMPLE_RATE = 16000;

// ------------------------------------------------------------
// Whisper (lokal)
// ------------------------------------------------------------
let whisperWorker: Worker | null = null;
let whisperReady: Promise<void> | null = null;
let whisperModelId: string | null = null;

function resetWhisper() {
  whisperWorker?.terminate();
  whisperWorker = null;
  whisperReady = null;
}

export function preloadWhisper(size: WhisperSize = 'small', onProgress?: (p: LoadProgress) => void): Promise<void> {
  const modelId = getWhisperModel(size).id;
  if (whisperReady && whisperModelId === modelId) return whisperReady;
  resetWhisper();
  whisperModelId = modelId;

  const w = new Worker(new URL('./whisper.worker.ts', import.meta.url), { type: 'module' });
  whisperWorker = w;
  const ready = new Promise<void>((resolve, reject) => {
    const cleanup = () => {
      w.removeEventListener('message', onMsg);
      w.removeEventListener('error', onErr);
    };
    const onMsg = (e: MessageEvent) => {
      if (e.data.type === 'progress') onProgress?.({ progress: e.data.progress, text: e.data.text });
      else if (e.data.type === 'ready') {
        cleanup();
        resolve();
      } else if (e.data.type === 'error' && e.data.id === undefined) {
        cleanup();
        reject(new Error(e.data.error));
      }
    };
    // Tanpa ini, kegagalan memuat skrip worker membuat promise menggantung selamanya.
    const onErr = (e: ErrorEvent) => {
      cleanup();
      reject(new Error(e.message || 'Worker Whisper gagal dimuat'));
    };
    w.addEventListener('message', onMsg);
    w.addEventListener('error', onErr);
    w.postMessage({ type: 'load', modelId });
  }).catch((err) => {
    if (whisperWorker === w) resetWhisper();
    throw err;
  });
  whisperReady = ready;
  return ready;
}

/** Decode blob audio (webm/opus/mp4) → Float32Array mono 16 kHz, format input Whisper. */
async function decodeToMono16k(blob: Blob): Promise<Float32Array> {
  const buf = await blob.arrayBuffer();
  let audio: AudioBuffer;
  try {
    // decodeAudioData me-resample ke sample rate context → langsung 16 kHz.
    audio = await new OfflineAudioContext(1, 1, SAMPLE_RATE).decodeAudioData(buf.slice(0));
  } catch {
    const ctx = new AudioContext({ sampleRate: SAMPLE_RATE });
    try {
      audio = await ctx.decodeAudioData(buf.slice(0));
    } finally {
      ctx.close().catch(() => undefined);
    }
  }
  const n = audio.numberOfChannels;
  if (n === 1) return new Float32Array(audio.getChannelData(0)); // salin agar bisa di-transfer ke worker
  const mono = new Float32Array(audio.length);
  for (let c = 0; c < n; c++) {
    const ch = audio.getChannelData(c);
    for (let i = 0; i < ch.length; i++) mono[i] += ch[i] / n;
  }
  return mono;
}

export interface PreparedAudio {
  audio: Float32Array;
  /** Perkiraan durasi bagian yang berisi suara (detik). */
  speechSec: number;
  peak: number;
  silent: boolean;
}

/**
 * Deteksi aktivitas suara sederhana berbasis energi + trim + normalisasi.
 * Ambang dibuat longgar: hanya rekaman yang benar-benar hening yang dibuang,
 * agar suara pelan tetap ditranskripsi.
 */
export function prepareAudio(pcm: Float32Array, sr = SAMPLE_RATE): PreparedAudio {
  const frame = Math.round(sr * 0.03);
  const frames = Math.floor(pcm.length / frame);
  if (frames < 3) return { audio: pcm, speechSec: 0, peak: 0, silent: true };

  const rms = new Float32Array(frames);
  let peak = 0;
  for (let f = 0; f < frames; f++) {
    let sum = 0;
    for (let i = f * frame; i < (f + 1) * frame; i++) {
      const v = pcm[i];
      sum += v * v;
      const a = v < 0 ? -v : v;
      if (a > peak) peak = a;
    }
    rms[f] = Math.sqrt(sum / frame);
  }
  const sorted = Array.from(rms).sort((a, b) => a - b);
  const noiseFloor = sorted[Math.floor(frames * 0.1)];
  const threshold = Math.min(0.02, Math.max(0.004, noiseFloor * 2.5));

  let first = -1;
  let last = -1;
  let speechFrames = 0;
  for (let f = 0; f < frames; f++) {
    if (rms[f] >= threshold) {
      speechFrames++;
      if (first < 0) first = f;
      last = f;
    }
  }
  const speechSec = speechFrames * 0.03;
  // Digital silence (mic di-mute / perangkat salah) atau hampir tidak ada suara.
  if (peak < 0.003 || first < 0 || speechSec < 0.2) return { audio: pcm, speechSec, peak, silent: true };

  const start = Math.max(0, (first - Math.round(0.3 / 0.03)) * frame);
  const end = Math.min(pcm.length, (last + 1 + Math.round(0.4 / 0.03)) * frame);
  const audio = pcm.slice(start, end);

  // Normalisasi volume rendah (maks. +26 dB) tanpa membuat clipping.
  const gain = Math.min(20, 0.9 / peak);
  if (gain > 1.3) for (let i = 0; i < audio.length; i++) audio[i] *= gain;

  return { audio, speechSec, peak, silent: false };
}

// Frasa yang sering "dihalusinasikan" Whisper saat audio hening/berisik (dari data subtitle YouTube).
const HALLUCINATION_WHOLE = /^(terima kasih( banyak)?( (sudah|telah) menonton)?|sampai jumpa( lagi)?|selamat menonton|thank you( (so much|very much))?|thanks( for watching)?|thank you for watching|bye|you|okay|ok)[.!\s]*$/i;
const HALLUCINATION_INLINE = [
  /\[[^\]]{1,40}\]/g, // [MUSIK], [Music], [tertawa]
  /\((musik|music|tertawa|laughs?|applause|tepuk tangan|silence|hening)[^)]*\)/gi,
  /[♪♫]+/g,
  /\b(terima kasih (sudah|telah) menonton|jangan lupa (like|subscribe)[^.]*|thanks? for watching|please subscribe[^.]*|subtitles? (by|oleh)[^.]*|terjemahan (oleh|by)[^.]*|amara\.org[^.]*)\.?/gi,
];

const norm = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

/** Ringkas pengulangan n-gram (≥ 4× berturut-turut) — pola khas Whisper yang "macet". */
export function collapseRepeats(text: string, minReps = 4): string {
  let words = text.split(/\s+/).filter(Boolean);
  for (let n = 1; n <= 8; n++) {
    const out: string[] = [];
    let i = 0;
    while (i < words.length) {
      let reps = 1;
      const same = (a: number, b: number) => {
        for (let k = 0; k < n; k++) if (norm(words[a + k] ?? '') !== norm(words[b + k] ?? '')) return false;
        return true;
      };
      while (i + (reps + 1) * n <= words.length && same(i, i + reps * n)) reps++;
      if (reps >= minReps) {
        out.push(...words.slice(i, i + n));
        i += reps * n;
      } else {
        out.push(words[i]);
        i++;
      }
    }
    words = out;
  }
  return words.join(' ');
}

export function cleanTranscript(raw: string, speechSec = 99): string {
  let t = raw;
  for (const re of HALLUCINATION_INLINE) t = t.replace(re, ' ');
  t = collapseRepeats(t.replace(/\s+/g, ' ').trim());
  t = t.replace(/\s+([,.!?])/g, '$1').replace(/^[,.\s]+/, '').trim();
  // Jawaban yang isinya hanya frasa halusinasi & suaranya sangat singkat → dianggap hening.
  if (HALLUCINATION_WHOLE.test(t) && speechSec < 2.5) return '';
  if (!/[\p{L}\p{N}]/u.test(t)) return '';
  return t;
}

let reqSeq = 0;
function transcribe(audio: Float32Array, language: Language): Promise<string> {
  const w = whisperWorker;
  if (!w) return Promise.reject(new Error('Whisper belum dimuat'));
  const id = ++reqSeq;
  // Batas waktu longgar (CPU lambat), tetapi tidak menggantung selamanya.
  const timeoutMs = 60_000 + (audio.length / SAMPLE_RATE) * 5_000;
  return new Promise((resolve, reject) => {
    const done = () => {
      clearTimeout(timer);
      w.removeEventListener('message', onMsg);
      w.removeEventListener('error', onErr);
    };
    const onMsg = (e: MessageEvent) => {
      if (e.data.id !== id) return;
      done();
      if (e.data.type === 'result') resolve(e.data.text);
      else reject(new Error(e.data.error));
    };
    const onErr = (e: ErrorEvent) => {
      done();
      resetWhisper(); // worker rusak → muat ulang (dari cache) di transkripsi berikutnya
      reject(new Error(e.message || 'Worker Whisper berhenti'));
    };
    const timer = setTimeout(() => {
      done();
      resetWhisper();
      reject(new Error('Transkripsi melebihi batas waktu'));
    }, timeoutMs);
    w.addEventListener('message', onMsg);
    w.addEventListener('error', onErr);
    w.postMessage({ type: 'transcribe', id, audio, language }, [audio.buffer]);
  });
}

const AUDIO_MIME = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'];
function pickAudioMime(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  return AUDIO_MIME.find((m) => MediaRecorder.isTypeSupported(m)) ?? '';
}

export class WhisperSTT implements SpeechToText {
  readonly kind = 'whisper' as const;
  readonly realtime = false;
  lastIssue: SttIssue = null;
  private recorder?: MediaRecorder;
  private chunks: Blob[] = [];
  private startedAt = 0;

  constructor(
    private micStream: MediaStream,
    private language: Language,
    private size: WhisperSize,
  ) {}

  start(onInterim?: (text: string) => void) {
    this.dispose();
    this.lastIssue = null;
    const tracks = this.micStream.getAudioTracks().filter((t) => t.readyState === 'live');
    if (!tracks.length) {
      this.lastIssue = 'no-mic';
      return;
    }
    const chunks: Blob[] = [];
    this.chunks = chunks; // array per-rekaman: recorder lama tidak bisa mencemari jawaban baru
    const mimeType = pickAudioMime();
    const rec = new MediaRecorder(new MediaStream(tracks), mimeType ? { mimeType, audioBitsPerSecond: 64_000 } : undefined);
    rec.ondataavailable = (e) => {
      if (e.data.size) chunks.push(e.data);
    };
    rec.start(250);
    this.recorder = rec;
    this.startedAt = performance.now();
    onInterim?.(this.language === 'id' ? '🎙️ Mendengarkan… (teks muncul setelah Anda selesai)' : '🎙️ Listening… (text appears when you finish)');
  }

  async stop(): Promise<string> {
    const rec = this.recorder;
    this.recorder = undefined;
    if (!rec) return '';
    if (rec.state !== 'inactive') {
      await new Promise<void>((r) => {
        rec.onstop = () => r();
        try {
          rec.stop();
        } catch {
          r();
        }
      });
    }
    const tracks = this.micStream.getAudioTracks();
    const muted = !tracks.length || tracks.every((t) => !t.enabled || t.muted || t.readyState === 'ended');
    const blob = new Blob(this.chunks, { type: rec.mimeType || 'audio/webm' });
    if ((performance.now() - this.startedAt) / 1000 < 0.6 || blob.size < 1000) {
      this.lastIssue = muted ? 'muted' : 'too-short';
      return '';
    }
    try {
      await preloadWhisper(this.size);
      const prep = prepareAudio(await decodeToMono16k(blob));
      if (prep.silent) {
        this.lastIssue = muted ? 'muted' : 'silent';
        return '';
      }
      const text = cleanTranscript(await transcribe(prep.audio, this.language), prep.speechSec);
      if (!text) this.lastIssue = 'silent';
      return text;
    } catch (e) {
      this.lastIssue = 'engine-error';
      throw e;
    }
  }

  dispose() {
    const rec = this.recorder;
    this.recorder = undefined;
    if (rec && rec.state !== 'inactive') {
      rec.ondataavailable = null;
      try {
        rec.stop();
      } catch {
        /* noop */
      }
    }
  }
}

// ------------------------------------------------------------
// Web Speech API (real-time, tergantung browser)
// ------------------------------------------------------------
/* eslint-disable @typescript-eslint/no-explicit-any */
type AnyRecognition = any;

export function isWebSpeechSupported(): boolean {
  return typeof window !== 'undefined' && !!((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);
}

export class WebSpeechSTT implements SpeechToText {
  readonly kind = 'webspeech' as const;
  readonly realtime = true;
  lastIssue: SttIssue = null;
  private rec: AnyRecognition;
  private finalText = '';
  private interim = '';
  private active = false;
  private running = false;
  private errorStreak = 0;
  private restartTimer?: ReturnType<typeof setTimeout>;
  private onInterim?: (t: string) => void;
  private endResolver?: () => void;

  constructor(private language: Language) {
    const Ctor = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    this.rec = new Ctor();
    this.rec.lang = language === 'id' ? 'id-ID' : 'en-US';
    this.rec.continuous = true;
    this.rec.interimResults = true;
    this.rec.maxAlternatives = 1;
    this.rec.onstart = () => {
      this.running = true;
    };
    this.rec.onresult = (ev: any) => {
      this.errorStreak = 0;
      let interim = '';
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const r = ev.results[i];
        if (r.isFinal) this.finalText += r[0].transcript.trim() + ' ';
        else interim += r[0].transcript;
      }
      this.interim = interim.trim();
      this.onInterim?.(this.current());
    };
    // Chrome menghentikan sesi setelah hening beberapa detik → mulai ulang selama masih aktif.
    this.rec.onend = () => {
      this.running = false;
      // Hasil interim yang belum sempat final akan hilang saat sesi berakhir → simpan.
      this.commitInterim();
      if (this.active) {
        if (this.errorStreak >= 5) {
          this.active = false;
          this.endResolver?.();
          return;
        }
        // Jeda kecil: start() langsung setelah onend kadang melempar InvalidStateError.
        clearTimeout(this.restartTimer);
        this.restartTimer = setTimeout(() => this.safeStart(), 150 + this.errorStreak * 300);
      } else {
        this.endResolver?.();
      }
    };
    this.rec.onerror = (e: any) => {
      switch (e.error) {
        case 'no-speech':
          break; // normal saat kandidat diam → sesi dimulai ulang
        case 'aborted':
          break;
        case 'not-allowed':
        case 'service-not-allowed':
          this.lastIssue = 'not-allowed';
          this.active = false;
          break;
        case 'audio-capture':
          this.lastIssue = 'no-mic';
          this.errorStreak++;
          break;
        case 'network':
          this.lastIssue = 'network';
          this.errorStreak++;
          break;
        default:
          this.errorStreak++;
      }
    };
  }

  private current() {
    return `${this.finalText}${this.interim}`.trim();
  }

  private commitInterim() {
    if (this.interim) {
      this.finalText += this.interim + ' ';
      this.interim = '';
    }
  }

  private safeStart() {
    if (!this.active || this.running) return;
    try {
      this.rec.start();
    } catch {
      /* sudah berjalan */
    }
  }

  start(onInterim?: (text: string) => void) {
    clearTimeout(this.restartTimer);
    this.finalText = '';
    this.interim = '';
    this.lastIssue = null;
    this.errorStreak = 0;
    this.onInterim = onInterim;
    this.active = true;
    if (this.running) {
      // Sesi lama masih hidup → hentikan; onend akan memulai sesi baru yang bersih.
      try {
        this.rec.abort();
      } catch {
        /* noop */
      }
      return;
    }
    this.safeStart();
  }

  async stop(): Promise<string> {
    clearTimeout(this.restartTimer);
    if (this.active && this.running) {
      this.active = false;
      await new Promise<void>((resolve) => {
        this.endResolver = resolve;
        try {
          this.rec.stop(); // hasil interim terakhir biasanya difinalkan sebelum onend
        } catch {
          resolve();
        }
        setTimeout(resolve, 1500); // pengaman bila onend tidak terpanggil
      });
    }
    this.active = false;
    this.endResolver = undefined;
    this.commitInterim();
    const text = this.finalText.trim();
    if (!text && !this.lastIssue) this.lastIssue = 'silent';
    return text;
  }

  dispose() {
    clearTimeout(this.restartTimer);
    this.active = false;
    this.interim = '';
    try {
      this.rec.abort();
    } catch {
      /* noop */
    }
  }
}
/* eslint-enable @typescript-eslint/no-explicit-any */

export function createSTT(kind: 'whisper' | 'webspeech', micStream: MediaStream, language: Language, whisperSize: WhisperSize = 'small'): SpeechToText {
  if (kind === 'webspeech' && isWebSpeechSupported()) return new WebSpeechSTT(language);
  return new WhisperSTT(micStream, language, whisperSize);
}

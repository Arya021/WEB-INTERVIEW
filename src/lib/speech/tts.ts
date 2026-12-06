// ============================================================
// TEXT-TO-SPEECH lokal (Web Speech API → speechSynthesis)
// ------------------------------------------------------------
// Suara diproses oleh mesin TTS sistem operasi (Windows/macOS/Android/iOS).
// Kami memprioritaskan voice dengan `localService === true` agar tidak ada
// teks yang dikirim ke server. Event `boundary` dipakai untuk lip-sync avatar.
// ============================================================

import type { Language } from '@/lib/types';

export interface SpeakCallbacks {
  onStart?: () => void;
  onWord?: (charIndex: number, charLength: number) => void;
  onEnd?: () => void;
}

const LANG_TAG: Record<Language, string> = { id: 'id-ID', en: 'en-US' };

export function isTTSSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

/** Menunggu daftar voice termuat (Chrome memuatnya secara async). */
export function loadVoices(timeoutMs = 2000): Promise<SpeechSynthesisVoice[]> {
  if (!isTTSSupported()) return Promise.resolve([]);
  const existing = speechSynthesis.getVoices();
  if (existing.length) return Promise.resolve(existing);
  return new Promise((resolve) => {
    const done = () => resolve(speechSynthesis.getVoices());
    speechSynthesis.addEventListener('voiceschanged', done, { once: true });
    setTimeout(done, timeoutMs);
  });
}

export function pickVoice(voices: SpeechSynthesisVoice[], lang: Language, preferFemale?: boolean): SpeechSynthesisVoice | undefined {
  const tag = LANG_TAG[lang].toLowerCase();
  const base = tag.split('-')[0];
  const matches = voices.filter((v) => v.lang.toLowerCase().replace('_', '-').startsWith(base));
  if (!matches.length) return undefined;
  const genderHint = (v: SpeechSynthesisVoice) => {
    const n = v.name.toLowerCase();
    const female = /female|wanita|gadis|damayanti|zira|samantha|ava|allison|susan|ardi?ana|gadis/.test(n);
    const male = /male|pria|ardi\b|david|mark|daniel|alex|fred/.test(n);
    if (preferFemale === undefined) return 0;
    return preferFemale ? (female ? 1 : male ? -1 : 0) : male ? 1 : female ? -1 : 0;
  };
  return [...matches].sort((a, b) => {
    const score = (v: SpeechSynthesisVoice) =>
      (v.localService ? 4 : 0) + (v.lang.toLowerCase().replace('_', '-') === tag ? 2 : 0) + genderHint(v);
    return score(b) - score(a);
  })[0];
}

export class LocalTTS {
  private voice?: SpeechSynthesisVoice;
  private generation = 0;

  constructor(
    private lang: Language,
    private rate = 1,
    private pitch = 1,
    private preferFemale?: boolean,
  ) {}

  async init() {
    const voices = await loadVoices();
    this.voice = pickVoice(voices, this.lang, this.preferFemale);
    return this.voice;
  }

  get voiceName() {
    return this.voice ? `${this.voice.name}${this.voice.localService ? '' : ' (online)'}` : 'Default sistem';
  }

  /**
   * "Membuka kunci" speechSynthesis. HARUS dipanggil langsung di dalam handler
   * klik: Chrome menolak speak() tanpa user activation, dan aktivasi itu sudah
   * kedaluwarsa setelah menunggu LLM beberapa detik.
   */
  unlock() {
    if (!isTTSSupported()) return;
    const u = new SpeechSynthesisUtterance(' ');
    u.volume = 0;
    u.lang = LANG_TAG[this.lang];
    speechSynthesis.speak(u);
  }

  /** Mengucapkan teks; resolve saat selesai. Teks panjang dipecah per kalimat (bug Chrome ~15 detik). */
  speak(text: string, cb: SpeakCallbacks = {}): Promise<void> {
    if (!isTTSSupported() || !text.trim()) {
      cb.onEnd?.();
      return Promise.resolve();
    }
    this.cancel();
    const gen = ++this.generation;
    const sentences = text.match(/[^.!?]+[.!?]*\s*/g) ?? [text];
    let started = false;

    return new Promise((resolve) => {
      let i = 0;
      let finished = false;
      let keepAlive: ReturnType<typeof setInterval> | undefined;
      // Pengaman: bila onend/onerror tidak pernah terpanggil (bug driver TTS), jangan
      // biarkan interview macet di fase "Berbicara".
      const words = text.split(/\s+/).length;
      const watchdog = setTimeout(() => {
        if (gen === this.generation) this.cancel();
        finish();
      }, 8000 + (words / Math.max(0.5, this.rate)) * 650);
      const finish = () => {
        clearTimeout(watchdog);
        clearInterval(keepAlive);
        if (finished) return;
        finished = true;
        cb.onEnd?.();
        resolve();
      };
      const next = () => {
        if (i >= sentences.length || gen !== this.generation) {
          finish();
          return;
        }
        const u = new SpeechSynthesisUtterance(sentences[i++].trim());
        u.lang = LANG_TAG[this.lang];
        if (this.voice) u.voice = this.voice;
        u.rate = this.rate;
        u.pitch = this.pitch;
        u.onstart = () => {
          if (!started) {
            started = true;
            cb.onStart?.();
          }
        };
        u.onboundary = (ev) => cb.onWord?.(ev.charIndex, ev.charLength ?? 4);
        u.onend = next;
        u.onerror = next;
        speechSynthesis.speak(u);
      };
      // Workaround Chrome: voice online (Google) berhenti setelah ~15 detik bila tidak
      // di-resume berkala. Untuk voice lokal trik ini justru bisa menghilangkan onend.
      if (this.voice && !this.voice.localService) {
        keepAlive = setInterval(() => {
          if (speechSynthesis.speaking) {
            speechSynthesis.pause();
            speechSynthesis.resume();
          }
        }, 10000);
      }
      next();
    });
  }

  cancel() {
    this.generation++;
    if (isTTSSupported()) speechSynthesis.cancel();
  }
}

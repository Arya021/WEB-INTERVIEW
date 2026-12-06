// ============================================================
// LOCAL LLM ENGINE
// ------------------------------------------------------------
// Satu antarmuka (`LocalLLM`) untuk dua backend:
//   • WebLLM  (WebGPU, cepat)          → model MLC terkuantisasi 4-bit
//   • Transformers.js (WASM, fallback) → untuk browser tanpa WebGPU
// Engine disimpan sebagai singleton tingkat modul sehingga tidak
// dimuat ulang saat berpindah halaman (setup → interview → evaluasi).
// Bobot model di-cache otomatis oleh browser (Cache Storage),
// jadi hanya diunduh sekali.
// ============================================================

import type { WebWorkerMLCEngine } from '@mlc-ai/web-llm';
import { CPU_FALLBACK_MODEL_ID, getModelOption } from '@/config/presets';
import type { ChatMessage, LoadProgress } from '@/lib/types';

export interface GenerateOptions {
  temperature?: number;
  maxTokens?: number;
  json?: boolean;
  onToken?: (delta: string, full: string) => void;
}

export interface LocalLLM {
  readonly modelId: string;
  readonly backend: 'webllm' | 'transformers' | 'mock';
  generate(messages: ChatMessage[], opts?: GenerateOptions): Promise<string>;
  interrupt(): void;
  unload(): Promise<void>;
}

// ------------------------------------------------------------
// Deteksi kemampuan perangkat
// ------------------------------------------------------------
export interface GpuInfo {
  webgpu: boolean;
  shaderF16: boolean;
  adapterName?: string;
  reason?: string;
}

export async function detectWebGPU(): Promise<GpuInfo> {
  if (typeof navigator === 'undefined' || !('gpu' in navigator)) {
    return { webgpu: false, shaderF16: false, reason: 'Browser tidak mendukung WebGPU (gunakan Chrome/Edge 113+).' };
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const gpu = (navigator as any).gpu;
    const adapter = await gpu.requestAdapter({ powerPreference: 'high-performance' });
    if (!adapter) return { webgpu: false, shaderF16: false, reason: 'Tidak ada GPU adapter yang tersedia.' };
    const info = adapter.info ?? {};
    return {
      webgpu: true,
      shaderF16: adapter.features.has('shader-f16'),
      adapterName: [info.vendor, info.architecture, info.description].filter(Boolean).join(' ') || undefined,
    };
  } catch (e) {
    return { webgpu: false, shaderF16: false, reason: String(e) };
  }
}

/** Ganti ke varian f32 bila GPU tidak mendukung shader-f16. */
function resolveWebLLMModelId(id: string, gpu: GpuInfo): string {
  return gpu.shaderF16 ? id : id.replace('q4f16_1', 'q4f32_1');
}

// ------------------------------------------------------------
// Backend 1: WebLLM (WebGPU)
// ------------------------------------------------------------
class WebLLMBackend implements LocalLLM {
  readonly backend = 'webllm' as const;
  constructor(
    readonly modelId: string,
    private engine: WebWorkerMLCEngine,
  ) {}

  async generate(messages: ChatMessage[], opts: GenerateOptions = {}): Promise<string> {
    const isQwen3 = /qwen3/i.test(this.modelId);
    const request = {
      messages,
      stream: true as const,
      temperature: opts.temperature ?? 0.7,
      max_tokens: opts.maxTokens ?? 256,
      ...(opts.json ? { response_format: { type: 'json_object' as const } } : {}),
      ...(isQwen3 ? { extra_body: { enable_thinking: false } } : {}),
    };
    let full = '';
    try {
      const chunks = await this.engine.chat.completions.create(request);
      for await (const chunk of chunks) {
        const delta = chunk.choices[0]?.delta?.content ?? '';
        if (delta) {
          full += delta;
          opts.onToken?.(delta, full);
        }
      }
    } catch (err) {
      // Beberapa model tidak mendukung grammar JSON → ulangi tanpa response_format.
      if (opts.json && !full) return this.generate(messages, { ...opts, json: false });
      throw err;
    }
    return full.trim();
  }

  interrupt() {
    this.engine.interruptGenerate();
  }

  async unload() {
    await this.engine.unload();
  }
}

// ------------------------------------------------------------
// Backend 2: Transformers.js (WASM / CPU)
// ------------------------------------------------------------
class TransformersBackend implements LocalLLM {
  readonly backend = 'transformers' as const;
  private seq = 0;
  private pending = new Map<number, { resolve: (s: string) => void; reject: (e: Error) => void; onToken?: GenerateOptions['onToken']; full: string }>();

  constructor(
    readonly modelId: string,
    private worker: Worker,
  ) {
    worker.addEventListener('message', (e: MessageEvent) => {
      const d = e.data;
      const p = this.pending.get(d.id);
      if (!p) return;
      if (d.type === 'token') {
        p.full += d.text;
        p.onToken?.(d.text, p.full);
      } else if (d.type === 'done') {
        this.pending.delete(d.id);
        p.resolve(String(d.text ?? p.full).trim());
      } else if (d.type === 'error') {
        this.pending.delete(d.id);
        p.reject(new Error(d.error));
      }
    });
  }

  generate(messages: ChatMessage[], opts: GenerateOptions = {}): Promise<string> {
    const id = ++this.seq;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject, onToken: opts.onToken, full: '' });
      this.worker.postMessage({ type: 'generate', id, messages, temperature: opts.temperature, maxTokens: opts.maxTokens });
    });
  }

  interrupt() {
    this.worker.postMessage({ type: 'interrupt' });
  }

  async unload() {
    this.worker.terminate();
  }
}

// ------------------------------------------------------------
// Backend 3: Mock (mode demo, tanpa model)
// ------------------------------------------------------------
const DEMO_QUESTIONS_EN = [
  'Hi, thanks for joining. Please briefly introduce yourself.',
  'Tell me about one project or work experience most relevant to this role. What was your specific role?',
  'How do you solve a hard problem you have never faced before? Give a real example.',
  'Tell me about a time you disagreed with a colleague or manager. What did you do and what was the outcome?',
  'Tell me about a failure and what you learned from it.',
  'Where do you see yourself in two years, and why does this role fit that?',
];
const DEMO_QUESTIONS = [
  'Halo, terima kasih sudah bergabung. Silakan perkenalkan diri Anda secara singkat.',
  'Ceritakan satu proyek atau pengalaman kerja yang paling relevan dengan posisi ini. Apa peran spesifik Anda?',
  'Bagaimana Anda menyelesaikan masalah sulit yang belum pernah Anda hadapi sebelumnya? Beri contoh nyata.',
  'Ceritakan saat Anda berbeda pendapat dengan rekan kerja atau atasan. Apa yang Anda lakukan dan bagaimana hasilnya?',
  'Ceritakan sebuah kegagalan dan apa yang Anda pelajari darinya.',
  'Di mana Anda melihat diri Anda dua tahun ke depan, dan kenapa posisi ini cocok untuk itu?',
];
class MockBackend implements LocalLLM {
  readonly backend = 'mock' as const;
  readonly modelId = 'demo-mock';
  private n = 0;
  async generate(messages: ChatMessage[], opts: GenerateOptions = {}): Promise<string> {
    await new Promise((r) => setTimeout(r, 700));
    if (opts.json || messages[0]?.content.includes('HR assistant')) return ''; // → evaluasi heuristik
    const list = messages[0]?.content.includes('Speak only English') ? DEMO_QUESTIONS_EN : DEMO_QUESTIONS;
    const text = list[this.n++ % list.length];
    opts.onToken?.(text, text);
    return text;
  }
  interrupt() {}
  async unload() {}
}

// ------------------------------------------------------------
// Inisialisasi (singleton)
// ------------------------------------------------------------
let current: LocalLLM | null = null;
let currentRequestedId: string | null = null;
let loading: Promise<LocalLLM> | null = null;
let loadingId: string | null = null;

export function getLoadedLLM(): LocalLLM | null {
  return current;
}

/**
 * Inisialisasi LLM lokal. Aman dipanggil berkali-kali: model yang sama
 * tidak akan dimuat ulang. Jika WebGPU tidak tersedia, otomatis fallback ke CPU.
 */
export async function initLocalLLM(requestedId: string, onProgress?: (p: LoadProgress) => void): Promise<LocalLLM> {
  if (current && currentRequestedId === requestedId) return current;
  if (loading && loadingId === requestedId) return loading;

  loadingId = requestedId;
  loading = (async () => {
    if (current) {
      await current.unload().catch(() => undefined);
      current = null;
      currentRequestedId = null;
    }

    const option = getModelOption(requestedId);
    if (option.backend === 'mock') {
      onProgress?.({ progress: 1, text: 'Mode demo siap.' });
      current = new MockBackend();
      currentRequestedId = requestedId;
      return current;
    }
    const gpu = await detectWebGPU();

    if (option.backend === 'webllm' && gpu.webgpu) {
      const { CreateWebWorkerMLCEngine } = await import('@mlc-ai/web-llm');
      const modelId = resolveWebLLMModelId(requestedId, gpu);
      const worker = new Worker(new URL('./webllm.worker.ts', import.meta.url), { type: 'module' });
      const engine = await CreateWebWorkerMLCEngine(
        worker,
        modelId,
        { initProgressCallback: (r) => onProgress?.({ progress: r.progress, text: r.text }) },
        { context_window_size: 4096 },
      );
      current = new WebLLMBackend(modelId, engine);
      currentRequestedId = requestedId;
      return current;
    }

    // Fallback CPU
    const modelId = option.backend === 'transformers' ? option.id : CPU_FALLBACK_MODEL_ID;
    if (option.backend === 'webllm') {
      onProgress?.({ progress: 0, text: `WebGPU tidak tersedia (${gpu.reason ?? 'unknown'}). Beralih ke mode CPU…` });
    }
    const worker = new Worker(new URL('./transformers.worker.ts', import.meta.url), { type: 'module' });
    await new Promise<void>((resolve, reject) => {
      const onMsg = (e: MessageEvent) => {
        if (e.data.type === 'progress') onProgress?.({ progress: e.data.progress, text: e.data.text });
        else if (e.data.type === 'ready') {
          worker.removeEventListener('message', onMsg);
          resolve();
        } else if (e.data.type === 'error') reject(new Error(e.data.error));
      };
      worker.addEventListener('message', onMsg);
      worker.postMessage({ type: 'load', modelId });
    });
    onProgress?.({ progress: 1, text: 'Model siap (mode CPU).' });
    current = new TransformersBackend(modelId, worker);
    currentRequestedId = requestedId;
    return current;
  })();

  try {
    return await loading;
  } finally {
    loading = null;
    loadingId = null;
  }
}

// ------------------------------------------------------------
// Utilitas: parsing JSON yang toleran terhadap output model kecil
// ------------------------------------------------------------
export function parseLooseJSON<T = unknown>(raw: string): T | null {
  const cleaned = raw.replace(/```(?:json)?/gi, '').replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start === -1 || end <= start) return null;
  const body = cleaned.slice(start, end + 1);
  const attempts = [
    body,
    body.replace(/,\s*([}\]])/g, '$1'), // trailing comma
    body.replace(/,\s*([}\]])/g, '$1').replace(/[“”]/g, '"').replace(/\n/g, ' '),
  ];
  for (const a of attempts) {
    try {
      return JSON.parse(a) as T;
    } catch {
      /* coba berikutnya */
    }
  }
  return null;
}

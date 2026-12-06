// Whisper (Speech-to-Text) 100% lokal via Transformers.js.
// Memakai WebGPU bila tersedia, jika tidak memakai WASM.
//  • Permintaan transkripsi diantrekan (satu sesi ONNX tidak boleh dipakai paralel).
//  • Bila WebGPU gagal saat inferensi atau menghasilkan teks rusak (sebagian GPU
//    menghasilkan "!!!!"), worker pindah permanen ke WASM dan mengulang.
import { pipeline, env } from '@huggingface/transformers';

env.allowLocalModels = false;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let asr: any = null;
let device: 'webgpu' | 'wasm' = 'wasm';
let modelId = '';
let queue: Promise<unknown> = Promise.resolve();
const post = (d: unknown) => (self as unknown as Worker).postMessage(d);

async function hasWebGPU(): Promise<boolean> {
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const gpu = (navigator as any).gpu;
    return !!gpu && !!(await gpu.requestAdapter());
  } catch {
    return false;
  }
}

async function load(id: string, forceWasm = false) {
  modelId = id;
  const files: Record<string, { loaded: number; total: number }> = {};
  const progress_callback = (p: { status: string; file?: string; loaded?: number; total?: number }) => {
    if (p.status === 'progress' && p.file) {
      files[p.file] = { loaded: p.loaded ?? 0, total: p.total ?? 1 };
      const loaded = Object.values(files).reduce((a, f) => a + f.loaded, 0);
      const total = Object.values(files).reduce((a, f) => a + f.total, 0);
      post({ type: 'progress', progress: total ? loaded / total : 0, text: `Whisper: ${p.file}` });
    }
  };
  try {
    await asr?.dispose?.();
  } catch {
    /* noop */
  }
  asr = null;
  if (!forceWasm && (await hasWebGPU())) {
    try {
      asr = await pipeline('automatic-speech-recognition', id, {
        device: 'webgpu',
        dtype: { encoder_model: 'fp32', decoder_model_merged: 'q4' },
        progress_callback,
      });
      device = 'webgpu';
      return;
    } catch {
      /* Beberapa GPU gagal menjalankan encoder di WebGPU → ulangi di WASM. */
    }
  }
  asr = await pipeline('automatic-speech-recognition', id, { device: 'wasm', dtype: 'q8', progress_callback });
  device = 'wasm';
}

/** Output GPU yang rusak biasanya hampir tanpa huruf, mis. "!!!!!!!!". */
function looksBroken(text: string): boolean {
  const t = text.replace(/\s/g, '');
  if (t.length < 6) return false;
  const letters = (t.match(/\p{L}/gu) ?? []).length;
  return letters / t.length < 0.4;
}

async function run(audio: Float32Array, language: string): Promise<string> {
  const out = await asr(audio, {
    language: language === 'id' ? 'indonesian' : 'english',
    task: 'transcribe',
    chunk_length_s: 30,
    stride_length_s: 5,
    no_repeat_ngram_size: 6, // cegah decoder "macet" mengulang frasa yang sama
  });
  return String((Array.isArray(out) ? out[0]?.text : out?.text) ?? '').trim();
}

async function transcribe(audio: Float32Array, language: string): Promise<string> {
  // Salinan cadangan: tensor bisa saja dimodifikasi saat retry.
  const backup = device === 'webgpu' ? audio.slice() : audio;
  try {
    const text = await run(audio, language);
    if (device === 'webgpu' && looksBroken(text)) throw new Error('broken-gpu-output');
    return text;
  } catch (err) {
    if (device !== 'webgpu') throw err;
    post({ type: 'progress', progress: 0, text: 'WebGPU bermasalah untuk Whisper → beralih ke CPU (WASM)…' });
    await load(modelId, true);
    return run(backup, language);
  }
}

self.onmessage = (e: MessageEvent) => {
  const { type, id } = e.data;
  const job = async () => {
    try {
      if (type === 'load') {
        await load(e.data.modelId);
        post({ type: 'ready', device });
      } else if (type === 'transcribe') {
        if (!asr) throw new Error('Model Whisper belum dimuat');
        const text = await transcribe(e.data.audio as Float32Array, e.data.language);
        post({ type: 'result', id, text });
      }
    } catch (err) {
      post({ type: 'error', id, error: String((err as Error)?.message ?? err) });
    }
  };
  queue = queue.then(job, job);
};

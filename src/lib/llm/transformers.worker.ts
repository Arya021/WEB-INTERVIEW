// Fallback tanpa WebGPU: LLM kecil via Transformers.js (ONNX Runtime Web / WASM).
// Protokol sederhana: {type:'load'|'generate'|'interrupt'} ⇄ {type:'progress'|'ready'|'token'|'done'|'error'}
import { pipeline, TextStreamer, InterruptableStoppingCriteria, env } from '@huggingface/transformers';

env.allowLocalModels = false;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let generator: any = null;
const stopper = new InterruptableStoppingCriteria();

const post = (data: unknown) => (self as unknown as Worker).postMessage(data);

self.onmessage = async (e: MessageEvent) => {
  const { type } = e.data;
  try {
    if (type === 'load') {
      const files: Record<string, { loaded: number; total: number }> = {};
      generator = await pipeline('text-generation', e.data.modelId, {
        dtype: 'q4',
        device: 'wasm',
        progress_callback: (p: { status: string; file?: string; loaded?: number; total?: number }) => {
          if (p.status === 'progress' && p.file) {
            files[p.file] = { loaded: p.loaded ?? 0, total: p.total ?? 1 };
            const loaded = Object.values(files).reduce((a, f) => a + f.loaded, 0);
            const total = Object.values(files).reduce((a, f) => a + f.total, 0);
            post({ type: 'progress', progress: total ? loaded / total : 0, text: `Mengunduh ${p.file}` });
          }
        },
      });
      post({ type: 'ready' });
    } else if (type === 'generate') {
      const { id, messages, temperature, maxTokens } = e.data;
      stopper.reset();
      const streamer = new TextStreamer(generator.tokenizer, {
        skip_prompt: true,
        skip_special_tokens: true,
        callback_function: (text: string) => post({ type: 'token', id, text }),
      });
      const out = await generator(messages, {
        max_new_tokens: maxTokens ?? 256,
        temperature: temperature ?? 0.7,
        do_sample: (temperature ?? 0.7) > 0,
        streamer,
        stopping_criteria: stopper,
      });
      const conv = out[0].generated_text;
      const text = Array.isArray(conv) ? conv[conv.length - 1].content : String(conv);
      post({ type: 'done', id, text });
    } else if (type === 'interrupt') {
      stopper.interrupt();
    }
  } catch (err) {
    post({ type: 'error', id: e.data.id, error: String((err as Error)?.message ?? err) });
  }
};

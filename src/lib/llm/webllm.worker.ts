// Web Worker untuk WebLLM: inferensi berjalan di thread terpisah
// sehingga UI (video call, animasi avatar) tetap mulus 60fps.
import { WebWorkerMLCEngineHandler } from '@mlc-ai/web-llm';

const handler = new WebWorkerMLCEngineHandler();
self.onmessage = (msg: MessageEvent) => {
  handler.onmessage(msg);
};

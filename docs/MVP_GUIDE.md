# Panduan Membangun MVP — Langkah demi Langkah

Folder ini **sudah berisi MVP yang berfungsi**. Panduan ini menjelaskan urutan membangunnya (agar Anda paham setiap bagian), cara menguji tiap tahap, dan langkah lanjutan setelah MVP.

---

## Tahap 0 — Jalankan apa yang sudah ada (5 menit)

```bash
npm install
npm run dev
```
Buka `http://localhost:3000` di Chrome/Edge. Pilih **Mode Demo** → masuk interview → jawab 3–5 pertanyaan (boleh diketik) → lihat laporan & dashboard. Ini memastikan kamera, rekaman, IndexedDB, dan UI berjalan sebelum mengunduh model.

Lalu kembali ke halaman awal, pilih **Qwen2.5 1.5B** dan ulangi dengan model sungguhan.

---

## Tahap 1 — Fondasi proyek
**File:** `package.json`, `next.config.mjs`, `tsconfig.json`

1. `npx create-next-app@15` (TypeScript, App Router, tanpa Tailwind).
2. Set `output: 'export'` → aplikasi murni statis.
3. Alias webpack `sharp$` dan `onnxruntime-node$` ke `false` agar Transformers.js tidak menarik kode Node ke bundle browser.
4. Install: `@mlc-ai/web-llm @huggingface/transformers pdfjs-dist mammoth idb zustand`.

✅ **Uji:** `npm run build` sukses dan menghasilkan folder `out/`.

---

## Tahap 2 — LLM lokal berjalan
**File:** `src/lib/llm/engine.ts`, `src/lib/llm/webllm.worker.ts`

Inti inisialisasinya:
```ts
import { CreateWebWorkerMLCEngine } from '@mlc-ai/web-llm';

const worker = new Worker(new URL('./webllm.worker.ts', import.meta.url), { type: 'module' });
const engine = await CreateWebWorkerMLCEngine(worker, 'Qwen2.5-1.5B-Instruct-q4f16_1-MLC', {
  initProgressCallback: (r) => console.log(r.progress, r.text),
});

const stream = await engine.chat.completions.create({
  messages: [{ role: 'system', content: '...' }, { role: 'user', content: 'Halo' }],
  stream: true,
  temperature: 0.6,
  max_tokens: 140,
});
for await (const chunk of stream) console.log(chunk.choices[0]?.delta?.content);
```
Di proyek ini semuanya dibungkus `initLocalLLM(modelId, onProgress)` yang otomatis memilih WebGPU / CPU / demo.

✅ **Uji:** di lobby interview, progress bar model mencapai 100% dan status hijau.

---

## Tahap 3 — System prompt interviewer
**File:** `src/lib/llm/prompts.ts`

1. `buildInterviewerSystemPrompt(config, cvProfile)` — persona + gaya + aturan keras.
2. `buildTurnInstruction()` — director note per giliran (fase wawancara).
3. `buildInterviewMessages()` — gabungkan system + 8 giliran terakhir + director note.
4. `sanitizeSpokenText()` — bersihkan output sebelum diucapkan.

Tips tuning:
- Pertanyaan terlalu panjang → turunkan `maxTokens` (140) atau perketat aturan #1.
- Model menjawab sendiri → sudah ditangani `sanitizeSpokenText`; pertimbangkan model 3B.
- Pressure Test kurang menekan → naikkan `temperature` di `STYLE_PRESETS.pressure`.

✅ **Uji:** 3 gaya menghasilkan nada berbeda untuk posisi & CV yang sama.

---

## Tahap 4 — Suara: TTS + STT
**File:** `src/lib/speech/tts.ts`, `stt.ts`, `whisper.worker.ts`

- **TTS**: `LocalTTS.speak(text, { onWord })` — memecah per kalimat (menghindari bug Chrome ~15 detik) dan memilih voice `localService`.
- **STT Whisper**: rekam jawaban dengan `MediaRecorder` → decode ke PCM 16 kHz mono (OfflineAudioContext) → deteksi hening, trim & normalisasi volume → kirim ke worker → `pipeline('automatic-speech-recognition', 'onnx-community/whisper-small')` (atau `whisper-base` untuk perangkat lemah) → bersihkan halusinasi & pengulangan.
- **STT Web Speech**: `continuous + interimResults`, auto-restart saat Chrome menghentikan sesi karena hening.

✅ **Uji:** ucapkan kalimat → transkrip muncul di panel kanan.

---

## Tahap 5 — Avatar & UI video call
**File:** `src/components/Avatar.tsx`, `src/app/interview/page.tsx`, `globals.css`

- Avatar digambar di `<canvas>` setiap frame; `pulse()` dipanggil dari event `boundary` TTS → mulut terbuka; osilasi suku kata sintetis sebagai fallback.
- Layout: tile AI + tile webcam (mirror) + panel transkrip + subtitle + control bar (mic, kamera, ketik jawaban, lewati, CC, transkrip, akhiri). Shortcut **Spasi** = selesai menjawab.

✅ **Uji:** mulut avatar bergerak sinkron saat AI bicara; badge “Mendengarkan” saat giliran Anda.

---

## Tahap 6 — Perekaman
**File:** `src/lib/recording/recorder.ts`

Versi paling sederhana (sudah disediakan sebagai `recordStream`):
```ts
const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
const rec = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp9,opus' });
const chunks: Blob[] = [];
rec.ondataavailable = (e) => chunks.push(e.data);
rec.start(1000);
// ... saat selesai
rec.onstop = () => downloadBlob(new Blob(chunks, { type: rec.mimeType }), 'interview.webm');
rec.stop();
```
Versi MVP (`InterviewRecorder`) merekam **komposit canvas** (avatar + webcam + subtitle) sehingga videonya terlihat seperti rekaman Zoom.

✅ **Uji:** di laporan, video bisa diputar dan diunduh.

---

## Tahap 7 — Evaluasi & laporan
**File:** `src/lib/analysis/fillers.ts`, `evaluation.ts`, `src/app/report/page.tsx`

1. `buildQA()` memasangkan pertanyaan–jawaban + durasi → WPM.
2. `detectFillers()` (regex ID/EN) → total, per menit, rasio, rincian; ditandai `<mark>` di laporan.
3. Per jawaban: LLM mengembalikan JSON `{score, strengths, weaknesses, star, improved_answer}`.
4. Ringkasan akhir: `{summary, strengths, weaknesses, recommendations, role_fit}`.
5. Skor akhir = bobot 5 dimensi (lihat ARCHITECTURE.md §3.4).

✅ **Uji:** jawaban asal-asalan → skor < 40; jawaban STAR lengkap dengan angka → skor > 75.

---

## Tahap 8 — Dashboard & penyimpanan
**File:** `src/lib/storage/db.ts`, `src/app/dashboard/page.tsx`

IndexedDB dengan dua store (`sessions`, `recordings`), grafik tren skor (SVG), unduh/hapus sesi, estimasi kuota.

✅ **Uji:** refresh browser — histori tetap ada.

---

## Tahap 9 — Deploy

```bash
npm run build
```
- **Vercel / Netlify / Cloudflare Pages**: deploy folder `out/` (HTTPS otomatis).
- **GitHub Pages** di sub-path: tambahkan `basePath: '/nama-repo'` di `next.config.mjs` dan env `NEXT_PUBLIC_BASE_PATH=/nama-repo` (dipakai untuk path worker PDF).

---

## Checklist kualitas sebelum rilis

- [ ] Uji di Chrome & Edge (Windows, macOS), Chrome Android (model 0.5B).
- [ ] Uji perangkat tanpa WebGPU → fallback CPU berjalan.
- [ ] Uji tolak izin kamera → masih bisa menjawab dengan mengetik.
- [ ] Uji "Akhiri" di tengah jawaban → jawaban parsial ikut dinilai.
- [ ] Uji sesi panjang (10 pertanyaan) → tidak ada kebocoran memori / context overflow.

---

## Roadmap setelah MVP

| Prioritas | Fitur | Petunjuk implementasi |
|---|---|---|
| ⭐⭐⭐ | **Voice Activity Detection** (auto-submit saat diam 2 dtk) | Silero VAD ONNX via `@ricky0123/vad-web`, panggil `submitAnswer()` di `onSpeechEnd` |
| ⭐⭐⭐ | **TTS neural lokal** (suara natural + ikut terekam) | Kokoro-82M / Piper via ONNX di worker; putar via `AudioContext` lalu `connect()` ke mixer recorder |
| ⭐⭐ | **Avatar 3D** | Three.js + model VRM/Ready Player Me; petakan amplitudo/viseme ke blendshape `jawOpen`, `mouthFunnel` |
| ⭐⭐ | **Analisis non-verbal** | MediaPipe Face Landmarker: kontak mata, senyum, gerak kepala → skor “Presence” |
| ⭐⭐ | **Bank pertanyaan per role** | JSON per industri sebagai “anchor” agar model kecil lebih konsisten |
| ⭐⭐ | **PWA / offline penuh** | Service worker untuk aset app (bobot model sudah di-cache WebLLM) |
| ⭐ | **Backend Ollama** (versi desktop) | Tambah kelas `OllamaBackend implements LocalLLM` yang `fetch('http://localhost:11434/api/chat', { stream: true })` |
| ⭐ | **Export laporan PDF** | Sudah ada via Cetak → Save as PDF; bisa diganti `jspdf` |
| ⭐ | **Ekspor/impor histori** | Zip JSON + video via `fflate` untuk pindah perangkat |

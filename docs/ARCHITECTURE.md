# Arsitektur Sistem & Tech Stack

## 1. Gambaran besar

```
┌──────────────────────────────── BROWSER (satu-satunya "server") ────────────────────────────────┐
│                                                                                                  │
│  UI Thread (React / Next.js static export)                                                       │
│  ┌──────────────┐  ┌───────────────────────────┐  ┌──────────────┐  ┌─────────────────────────┐ │
│  │ Setup + CV   │→ │ Interview State Machine   │→ │ Evaluation   │→ │ Report / Dashboard      │ │
│  │ (pdf.js,     │  │ lobby→ai-thinking→        │  │ Engine       │  │ (IndexedDB)             │ │
│  │  mammoth)    │  │ ai-speaking→user-answering│  │ (hybrid)     │  │                         │ │
│  └──────────────┘  │ →transcribing→…→closing   │  └──────┬───────┘  └─────────────────────────┘ │
│                    └──┬─────────┬─────────┬────┘         │                                       │
│        getUserMedia   │         │         │              │                                       │
│   ┌─────────────┐     │   ┌─────▼────┐ ┌──▼──────────┐   │                                       │
│   │ Webcam+Mic  │─────┼──►│ STT      │ │ TTS         │   │                                       │
│   └─────┬───────┘     │   │ Whisper  │ │ speechSynth │──►│ Avatar canvas (lip-sync via boundary) │
│         │             │   └────┬─────┘ └─────────────┘   │                                       │
│   ┌─────▼──────────────────────┴────────────┐            │                                       │
│   │ InterviewRecorder: canvas composite +   │            │                                       │
│   │ MediaRecorder → Blob (.webm)            │────────────┼──► IndexedDB "recordings"             │
│   └─────────────────────────────────────────┘            │                                       │
│                                                          │                                       │
│  Web Workers (thread terpisah → UI tetap 60fps)          │                                       │
│  ┌───────────────────────┐ ┌──────────────────────────┐ │                                        │
│  │ webllm.worker         │ │ whisper.worker           │◄┘                                        │
│  │ WebGPU · Qwen2.5 MLC  │ │ ONNX Runtime Web (GPU/   │                                          │
│  │ (fallback: transformers│ │ WASM) · whisper-small    │                                         │
│  │  .worker → WASM CPU)  │ └──────────────────────────┘                                          │
│  └───────────────────────┘                                                                       │
│  Cache Storage: bobot model (unduh sekali)                                                       │
└──────────────────────────────────────────────────────────────────────────────────────────────────┘
            ▲ hanya saat unduhan pertama: huggingface.co (bobot model)
```

Tidak ada backend. Hasil `next build` adalah file statis (`out/`).

## 2. Rekomendasi Tech Stack & alasannya

| Lapisan | Pilihan | Alasan | Alternatif |
|---|---|---|---|
| Framework | **Next.js 15 (App Router, `output: 'export'`)** + React 19 + TypeScript | Routing & bundling Web Worker siap pakai; hasil static bisa di-host gratis | Vite + React (lebih ringan), SvelteKit |
| LLM inference | **WebLLM (`@mlc-ai/web-llm`)** | Tercepat di browser: kernel WebGPU terkompilasi (TVM), API mirip OpenAI, streaming, `response_format: json_object`, cache otomatis | Transformers.js v3/v4 (WebGPU/ONNX), wllama (GGUF via WASM), **Ollama** bila dijadikan desktop app (Tauri/Electron) |
| Model default | **Qwen2.5-1.5B-Instruct q4f16** (~1 GB) | Bahasa Indonesia paling baik di kelas ukurannya, JSON patuh, VRAM ~1.7 GB | Qwen2.5-3B (lebih pintar), Llama-3.2-3B (Inggris), Qwen2.5-0.5B (perangkat lemah) |
| Fallback CPU | **Transformers.js** + Qwen2.5-0.5B ONNX q4 | Jalan tanpa WebGPU (Firefox, Safari lama) | — |
| STT | **Whisper base** via Transformers.js (WebGPU → fallback WASM) | 100% lokal, multibahasa, jujur menangkap filler | Web Speech API (real-time, tapi cloud di Chrome), whisper.cpp WASM, Moonshine |
| TTS | **Web Speech `speechSynthesis`** | Nol unduhan, voice OS lokal, event `boundary` untuk lip-sync | Piper/Kokoro TTS via ONNX (suara lebih natural, +80–300 MB) |
| Avatar | **Canvas 2D prosedural** | Tanpa aset, ringan, bisa langsung di-`drawImage` ke rekaman | Three.js + Ready Player Me/VRM (viseme blendshapes), TalkingHead.js |
| Rekaman | **MediaRecorder + canvas.captureStream** | Native, tanpa library | RecordRTC |
| Penyimpanan | **IndexedDB (`idb`)** | Menyimpan Blob video besar; kuota GB | OPFS untuk file sangat besar |
| State | **Zustand** + `persist` | Ringan, cukup untuk config | Redux Toolkit |
| CV parsing | **pdf.js** + **mammoth** | Murni JS di browser | — |

### Kenapa WebLLM, bukan Transformers.js untuk LLM utama?
WebLLM memakai kernel WebGPU yang dikompilasi khusus per model sehingga throughput decoding biasanya beberapa kali lebih tinggi daripada ONNX Runtime Web untuk model chat ukuran sama. Untuk percakapan real-time (target < 3 detik per pertanyaan), ini krusial. Transformers.js tetap dipakai untuk Whisper dan fallback CPU.

### Kenapa bukan Ollama?
Ollama butuh instalasi native & server lokal (`localhost:11434`) — bagus untuk versi desktop, tapi melanggar target "buka website langsung jalan". Arsitektur `LocalLLM` di `engine.ts` sengaja berupa interface sehingga backend Ollama bisa ditambahkan dengan ~30 baris (lihat MVP_GUIDE → Roadmap).

## 3. Komponen inti

### 3.1 Local LLM engine (`src/lib/llm/engine.ts`)
- Interface tunggal `LocalLLM { generate(), interrupt(), unload() }` dengan tiga backend: WebLLM, Transformers.js, Mock (demo).
- **Deteksi perangkat**: `navigator.gpu.requestAdapter()`; jika GPU tidak punya `shader-f16`, ID model otomatis diganti `q4f16_1 → q4f32_1`.
- Inferensi di **Web Worker** (`CreateWebWorkerMLCEngine`) sehingga avatar & video tidak patah-patah.
- **Singleton**: model tidak dimuat ulang saat navigasi.
- `context_window_size: 4096` + sliding window 8 giliran terakhir + ringkasan CV → hemat VRAM.
- `parseLooseJSON()` memperbaiki JSON khas model kecil (code fence, trailing comma, smart quotes).

### 3.2 Prompt engineering (`src/lib/llm/prompts.ts`)
Model 0.5–3B mudah "lupa" instruksi. Strategi yang dipakai:
1. **System prompt** ringkas & bernomor: persona, konteks posisi, ringkasan CV, aturan gaya, aturan keras (satu pertanyaan, ≤ 2 kalimat, tanpa markdown karena diucapkan TTS, tidak membocorkan skor, tetap in-character).
2. **Director note** di pesan *terakhir*: "Pertanyaan ke-3 dari 5. Fokus: behavioral STAR…". Instruksi di akhir konteks paling dipatuhi model kecil.
3. **Fase wawancara** otomatis: pembukaan → deep-dive CV → kompetensi posisi → behavioral (STAR) → penutup.
4. **Sanitasi output** (`sanitizeSpokenText`): hapus markdown, "Nama:", stage direction, dan potong jika model mulai menulis jawaban kandidat.
5. Prompt evaluasi meminta **JSON dengan rubrik eksplisit** + `temperature 0.2`.

### 3.3 State machine interview (`src/app/interview/page.tsx`)
```
lobby ──join──► ai-thinking ──LLM──► ai-speaking ──TTS selesai──► user-answering
   ▲                ▲                                                  │ Spasi/klik
   │                └──────────── (pertanyaan berikutnya) ◄── transcribing
   │                                                                   │ n == N
   └─ unduh model, izin kamera                         closing ──► evaluating ──► /report
```
Semua transisi memakai `phaseRef` + `endingRef` untuk mencegah race condition (mis. menekan "Akhiri" saat LLM sedang generate → `interrupt()`).

### 3.4 Evaluasi hybrid (`src/lib/analysis/`)
| Metrik | Sumber | Bobot skor akhir |
|---|---|---|
| Isi & relevansi | LLM per jawaban (dikalibrasi 75% LLM + 25% heuristik) | 35% |
| Struktur STAR | LLM flag S/T/A/R + regex heuristik | 20% |
| Komunikasi | **Deterministik**: rasio filler words, WPM (ideal 110–160), jawaban terlalu pendek | 20% |
| Kepercayaan diri | **Deterministik**: kata ragu-ragu ("mungkin", "kayaknya", "I guess") | 10% |
| Kecocokan posisi | LLM ringkasan + turunan skor | 15% |

Metrik delivery sengaja tidak diserahkan ke LLM agar tidak dihalusinasikan dan konsisten antar sesi. Jika LLM gagal, setiap bagian punya fallback heuristik → laporan selalu jadi.

### 3.5 Rekaman (`src/lib/recording/recorder.ts`)
Canvas 1280×720 digambar 30 fps (`setInterval`, tetap jalan saat tab tidak aktif): tile avatar + tile webcam (mirror) + subtitle + badge REC. `canvas.captureStream()` + audio mic (lewat `AudioContext` mixer) → `MediaRecorder` (VP9/VP8/Opus, fallback MP4 di Safari) dengan `timeslice` 1 detik.
Keterbatasan: audio `speechSynthesis` tidak dapat ditangkap browser, sehingga pertanyaan AI muncul sebagai subtitle. Jika memakai TTS ONNX (Piper/Kokoro), audionya bisa dimix ke rekaman.

### 3.6 Penyimpanan (`src/lib/storage/db.ts`)
- `sessions` (metadata, transkrip, laporan) dan `recordings` (Blob) dipisah agar dashboard cepat.
- `navigator.storage.persist()` diminta agar browser tidak menghapus data saat ruang penyimpanan menipis.

## 4. Anggaran performa (perkiraan, laptop iGPU modern)

| Langkah | Qwen2.5-1.5B | Qwen2.5-3B |
|---|---|---|
| Unduhan pertama | ~1 GB | ~1.8 GB |
| Load dari cache | 5–15 dtk | 10–25 dtk |
| Generate 1 pertanyaan (~40 token) | 1–3 dtk | 2–5 dtk |
| Whisper base, jawaban 60 dtk | 2–6 dtk (WebGPU) | — |
| Evaluasi 5 jawaban | 30–90 dtk | 60–150 dtk |

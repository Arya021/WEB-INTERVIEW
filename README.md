# YAKIN — Latihan Berani, Interview Lebih Yakin

Aplikasi latihan interview kerja berbasis AI untuk fresh graduate dan pencari kerja di Indonesia. **AI interviewer-nya berjalan sepenuhnya di browser**.
LLM, speech-to-text, text-to-speech, perekaman, evaluasi, dan database — semua di perangkat pengguna.
**Tanpa API key, tanpa biaya token, tanpa backend.**

| Fitur | Implementasi |
|---|---|
| LLM lokal | **WebLLM** (WebGPU, Qwen2.5 / Llama 3.2) + fallback **Transformers.js** (WASM/CPU) |
| Speech-to-Text | **Whisper** lokal (Transformers.js) atau Web Speech API |
| Text-to-Speech | `speechSynthesis` (voice OS lokal) + lip-sync |
| Avatar | Avatar 2D Canvas prosedural: lip-sync, kedip, ekspresi per gaya |
| Gaya interview | Formal · Informal · Pressure Test |
| CV context-aware | Ekstraksi PDF (pdf.js) / DOCX (mammoth) / TXT di browser → diringkas LLM |
| Rekaman | `MediaRecorder` — komposit webcam + avatar + subtitle + audio → `.webm` |
| Evaluasi | Hybrid: LLM (JSON per jawaban) + metrik deterministik. Kerangka sesuai jenis pertanyaan (STAR-L, PREP, Situasional, Teknis, Present–Past–Future) + indikator BEI/BARS — lihat [docs/INTERVIEW_METHODS.md](docs/INTERVIEW_METHODS.md) |
| Desain | Sistem warna YAKIN (navy + gradien AI), light/dark mode, WCAG 2.1 AA — lihat [docs/COLOR_SYSTEM.md](docs/COLOR_SYSTEM.md) |
| Dashboard | IndexedDB: histori skor, grafik progres, badge pencapaian, unduh/hapus rekaman |
| Mode Demo | Coba seluruh alur tanpa mengunduh model |

---

## 🚀 Mulai cepat (3 perintah)

```bash
npm install
npm run dev
# buka http://localhost:3000 di Chrome / Edge terbaru
```

1. Isi posisi, pilih gaya, (opsional) upload CV → **Masuk ruang interview**.
2. Izinkan kamera & mikrofon, tunggu model terunduh (sekali saja, lalu di-cache).
3. **Gabung sekarang** → jawab dengan suara, tekan **Spasi / "Selesai menjawab"**.
4. Setelah pertanyaan terakhir, laporan evaluasi otomatis dibuat dan tersimpan di **Dashboard**.

> 💡 Ingin mencoba UI dulu tanpa unduhan ~1 GB? Pilih **Mode Demo (tanpa model)** di langkah 4.

### Build produksi (static, bisa di-host di mana saja)

```bash
npm run build      # menghasilkan folder out/
npm run preview    # menyajikan out/ di http://localhost:3000
```

Folder `out/` bisa langsung di-deploy ke Vercel, Netlify, Cloudflare Pages, GitHub Pages, atau Nginx.
Wajib **HTTPS** (atau `localhost`) karena kamera, mikrofon, dan WebGPU hanya aktif di secure context.

---

## 💻 Kebutuhan

| | Minimum | Disarankan |
|---|---|---|
| Browser | Chrome / Edge 113+ (WebGPU) | Chrome / Edge terbaru |
| GPU | iGPU modern, ~1 GB VRAM bebas (model 0.5B) | ≥ 4 GB VRAM (model 3B) |
| RAM | 8 GB | 16 GB |
| Node.js (untuk dev) | 18.18+ | 20 / 22 LTS |

Tanpa WebGPU (Firefox/Safari lama), aplikasi otomatis memakai model CPU (lebih lambat).

---

## 📁 Struktur folder

```
ai-interview-simulator/
├── docs/
│   ├── ARCHITECTURE.md          # arsitektur & alasan pemilihan tech stack
│   └── MVP_GUIDE.md             # panduan langkah demi langkah + roadmap
├── public/                      # pdf.worker.min.mjs disalin otomatis saat npm install
├── scripts/copy-assets.mjs
├── src/
│   ├── app/                     # Next.js App Router (semua halaman client-side)
│   │   ├── page.tsx             # Setup: posisi, gaya, CV, pilihan model
│   │   ├── interview/page.tsx   # Ruang video call + state machine interview
│   │   ├── report/page.tsx      # Evaluation report
│   │   ├── dashboard/page.tsx   # Histori, grafik skor, rekaman
│   │   ├── layout.tsx
│   │   └── globals.css
│   ├── components/
│   │   ├── Avatar.tsx           # Avatar 2D canvas + lip-sync
│   │   ├── Icon.tsx
│   │   └── ui.tsx               # ScoreRing, ProgressBar, hooks (mic level, timer)
│   ├── config/presets.ts        # Model, role, gaya interview
│   ├── lib/
│   │   ├── llm/
│   │   │   ├── engine.ts        # ⭐ Inisialisasi Local LLM (WebLLM / Transformers.js / demo)
│   │   │   ├── prompts.ts       # ⭐ System prompt interviewer & prompt evaluasi
│   │   │   ├── webllm.worker.ts
│   │   │   └── transformers.worker.ts
│   │   ├── speech/
│   │   │   ├── stt.ts           # Whisper lokal & Web Speech
│   │   │   ├── whisper.worker.ts
│   │   │   └── tts.ts           # speechSynthesis + event lip-sync
│   │   ├── recording/recorder.ts# ⭐ MediaRecorder (komposit video call)
│   │   ├── cv/parser.ts         # PDF/DOCX/TXT → teks
│   │   ├── analysis/
│   │   │   ├── fillers.ts       # Deteksi filler words & hedging
│   │   │   └── evaluation.ts    # Scoring hybrid + laporan
│   │   ├── storage/db.ts        # IndexedDB
│   │   └── types.ts
│   └── store/setup.ts           # Zustand (config tersimpan di localStorage)
├── next.config.mjs              # output: 'export' + alias webpack untuk Transformers.js
├── package.json
└── tsconfig.json
```

---

## 🔒 Privasi

- CV, audio, video, transkrip, dan laporan **tidak pernah meninggalkan perangkat**.
- Koneksi internet hanya dipakai **sekali** untuk mengunduh bobot model dari Hugging Face (lalu di-cache browser).
- ⚠️ Pengecualian yang ditandai di UI: **Web Speech API** di Chrome/Edge mengirim audio ke server Google/Microsoft. Pilih **Whisper lokal** (default) untuk privasi penuh. Beberapa voice TTS bertanda “(online)” juga diproses di cloud; aplikasi memprioritaskan voice lokal.

## 🧰 Troubleshooting

| Masalah | Solusi |
|---|---|
| `npm install` lama di `onnxruntime-node` | Itu dependensi opsional Transformers.js (versi Node). Tunggu sampai selesai; tidak dipakai di browser. |
| “WebGPU tidak tersedia” | Update Chrome/Edge. Di Linux aktifkan `chrome://flags/#enable-unsafe-webgpu`. |
| Model gagal dimuat / tab crash | Pilih model lebih kecil (0.5B), tutup tab lain yang memakai GPU. |
| Suara AI tidak keluar | Pastikan ada voice Bahasa Indonesia di OS (Windows: Settings → Time & Language → Speech). |
| Kamera tidak muncul | Buka lewat `localhost` atau HTTPS, dan izinkan kamera di ikon gembok address bar. |
| Hapus cache model | DevTools → Application → Storage → *Clear site data*. |

Lihat **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)** dan **[docs/MVP_GUIDE.md](docs/MVP_GUIDE.md)** untuk penjelasan mendalam.

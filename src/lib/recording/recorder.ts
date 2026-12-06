// ============================================================
// PEREKAMAN INTERVIEW (MediaRecorder API)
// ------------------------------------------------------------
// Alih-alih hanya merekam webcam, kami membuat "rekaman video call":
// webcam kandidat + avatar AI + subtitle digabung ke satu <canvas>,
// lalu canvas.captureStream() + audio mikrofon direkam MediaRecorder.
// Semua di memori browser → Blob → disimpan ke IndexedDB / diunduh.
//
// Catatan: suara TTS (speechSynthesis) tidak bisa ditangkap oleh
// Web Audio, sehingga pertanyaan AI tampil sebagai subtitle di video.
// ============================================================

export interface CompositeSources {
  userVideo: HTMLVideoElement; // <video> self-view (srcObject = webcam stream)
  avatarCanvas: HTMLCanvasElement; // canvas avatar AI
  micStream: MediaStream; // stream mikrofon
  getCaption: () => { speaker: string; text: string } | null;
  interviewerLabel: string;
  candidateLabel: string;
}

const MIME_CANDIDATES = [
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm',
  'video/mp4;codecs=avc1,mp4a.40.2',
  'video/mp4',
];

export function pickSupportedMime(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  return MIME_CANDIDATES.find((m) => MediaRecorder.isTypeSupported(m)) ?? '';
}

/** Contoh paling sederhana: rekam langsung stream webcam + mic. */
export function recordStream(stream: MediaStream): { stop: () => Promise<Blob> } {
  const mimeType = pickSupportedMime();
  const chunks: Blob[] = [];
  const rec = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  rec.start(1000); // potong per 1 detik agar data aman bila tab crash
  return {
    stop: () =>
      new Promise((resolve) => {
        rec.onstop = () => resolve(new Blob(chunks, { type: rec.mimeType }));
        rec.stop();
      }),
  };
}

/** Perekam komposit "video call" (webcam + avatar + subtitle + audio mic). */
export class InterviewRecorder {
  private canvas = document.createElement('canvas');
  private ctx = this.canvas.getContext('2d')!;
  private recorder?: MediaRecorder;
  private chunks: Blob[] = [];
  private timer?: ReturnType<typeof setInterval>;
  private audioCtx?: AudioContext;
  private startedAt = 0;
  readonly mimeType = pickSupportedMime();

  constructor(
    private src: CompositeSources,
    private width = 1280,
    private height = 720,
    private fps = 30,
  ) {
    this.canvas.width = width;
    this.canvas.height = height;
  }

  start() {
    // Mixer audio: memastikan track audio konsisten walau mic di-mute/unmute.
    this.audioCtx = new AudioContext();
    // Bila dibuat setelah await (gesture kedaluwarsa), context bisa "suspended"
    // → rekaman tanpa suara. Paksa resume.
    if (this.audioCtx.state === 'suspended') this.audioCtx.resume().catch(() => undefined);
    const dest = this.audioCtx.createMediaStreamDestination();
    if (this.src.micStream.getAudioTracks().length) {
      this.audioCtx.createMediaStreamSource(this.src.micStream).connect(dest);
    }

    const videoStream = this.canvas.captureStream(this.fps);
    const mixed = new MediaStream([...videoStream.getVideoTracks(), ...dest.stream.getAudioTracks()]);

    this.chunks = [];
    this.recorder = new MediaRecorder(mixed, {
      ...(this.mimeType ? { mimeType: this.mimeType } : {}),
      videoBitsPerSecond: 2_500_000,
    });
    this.recorder.ondataavailable = (e) => e.data.size && this.chunks.push(e.data);
    this.recorder.start(1000);
    this.startedAt = performance.now();

    // setInterval (bukan rAF) agar tetap merekam saat tab tidak aktif.
    this.timer = setInterval(() => this.drawFrame(), 1000 / this.fps);
  }

  get isRecording() {
    return this.recorder?.state === 'recording';
  }

  /** Pastikan mixer audio berjalan (panggil dari handler klik bila perlu). */
  resumeAudio() {
    if (this.audioCtx?.state === 'suspended') this.audioCtx.resume().catch(() => undefined);
  }

  stop(): Promise<Blob> {
    clearInterval(this.timer);
    const rec = this.recorder;
    if (!rec || rec.state === 'inactive') {
      this.audioCtx?.close().catch(() => undefined);
      this.audioCtx = undefined;
      return Promise.resolve(new Blob(this.chunks, { type: this.mimeType }));
    }
    return new Promise((resolve) => {
      rec.onstop = () => {
        this.audioCtx?.close().catch(() => undefined);
        this.audioCtx = undefined;
        resolve(new Blob(this.chunks, { type: rec.mimeType || this.mimeType }));
      };
      try {
        rec.stop();
      } catch {
        rec.onstop?.(new Event('stop'));
      }
    });
  }

  // ----------------------------------------------------------
  private drawFrame() {
    const { ctx, width: W, height: H } = this;
    ctx.fillStyle = '#030F32'; // navy-950 (palet YAKIN)
    ctx.fillRect(0, 0, W, H);

    const gap = 16;
    const tileW = (W - gap * 3) / 2;
    const tileH = H - gap * 2 - 90;

    this.drawTile(this.src.avatarCanvas, gap, gap, tileW, tileH, this.src.interviewerLabel, false);
    this.drawTile(this.src.userVideo, gap * 2 + tileW, gap, tileW, tileH, this.src.candidateLabel, true);

    // Subtitle
    const cap = this.src.getCaption();
    if (cap?.text) {
      ctx.fillStyle = 'rgba(11,30,74,0.88)';
      roundRect(ctx, gap, H - 90, W - gap * 2, 74, 12);
      ctx.fill();
      ctx.fillStyle = '#99C4FD';
      ctx.font = '600 18px system-ui, sans-serif';
      ctx.fillText(cap.speaker, gap + 18, H - 62);
      ctx.fillStyle = '#ffffff';
      ctx.font = '20px system-ui, sans-serif';
      ctx.fillText(truncate(ctx, cap.text, W - gap * 2 - 36), gap + 18, H - 32);
    }

    // Indikator REC + timer
    const secs = Math.floor((performance.now() - this.startedAt) / 1000);
    const label = `REC ${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`;
    ctx.fillStyle = 'rgba(3,15,50,0.72)';
    roundRect(ctx, W - 150, 28, 124, 34, 17);
    ctx.fill();
    ctx.fillStyle = secs % 2 ? '#FDA5AC' : '#8F2E3F';
    ctx.beginPath();
    ctx.arc(W - 130, 45, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = '600 16px ui-monospace, monospace';
    ctx.fillText(label, W - 116, 51);
  }

  private drawTile(source: CanvasImageSource & { videoWidth?: number; width?: number }, x: number, y: number, w: number, h: number, label: string, mirror: boolean) {
    const { ctx } = this;
    ctx.save();
    roundRect(ctx, x, y, w, h, 14);
    ctx.clip();
    ctx.fillStyle = '#0B1E4A';
    ctx.fillRect(x, y, w, h);
    const sw = (source as HTMLVideoElement).videoWidth || (source as HTMLCanvasElement).width || 0;
    const sh = (source as HTMLVideoElement).videoHeight || (source as HTMLCanvasElement).height || 0;
    if (sw && sh) {
      // object-fit: cover
      const scale = Math.max(w / sw, h / sh);
      const dw = sw * scale;
      const dh = sh * scale;
      const dx = x + (w - dw) / 2;
      const dy = y + (h - dh) / 2;
      if (mirror) {
        ctx.translate(x * 2 + w, 0);
        ctx.scale(-1, 1);
      }
      try {
        ctx.drawImage(source, dx, dy, dw, dh);
      } catch {
        /* frame belum siap */
      }
    }
    ctx.restore();
    ctx.fillStyle = 'rgba(3,15,50,0.72)';
    const tw = ctx.measureText(label).width;
    roundRect(ctx, x + 12, y + h - 44, Math.max(120, tw + 28), 32, 8);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = '600 16px system-ui, sans-serif';
    ctx.fillText(label, x + 26, y + h - 22);
  }
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function truncate(ctx: CanvasRenderingContext2D, text: string, maxW: number): string {
  // Tampilkan bagian akhir teks (seperti live caption) bila terlalu panjang.
  if (ctx.measureText(text).width <= maxW) return text;
  let t = text;
  while (t.length > 4 && ctx.measureText('…' + t).width > maxW) t = t.slice(Math.ceil(t.length * 0.05));
  return '…' + t;
}

/** Unduh blob sebagai file. */
export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export function extForMime(mime: string): string {
  return mime.includes('mp4') ? 'mp4' : 'webm';
}

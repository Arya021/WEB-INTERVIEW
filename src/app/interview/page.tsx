'use client';

// ============================================================
// RUANG INTERVIEW (video call)
// Alur: lobby (unduh model + izin kamera) → AI bertanya (LLM → TTS + lip-sync)
//       → kandidat menjawab (STT) → ulangi → penutup → evaluasi → simpan → laporan
// ============================================================

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import Avatar, { type AvatarHandle } from '@/components/Avatar';
import Icon from '@/components/Icon';
import { fmtTime, Logo, ProgressBar, useElapsed, useMicLevel } from '@/components/ui';
import { getModelOption, SENIORITY_LABEL, STYLE_PRESETS } from '@/config/presets';
import { buildQA, generateReport } from '@/lib/analysis/evaluation';
import { initLocalLLM, type LocalLLM } from '@/lib/llm/engine';
import { buildCvSummaryMessages, buildInterviewMessages, sanitizeSpokenText } from '@/lib/llm/prompts';
import { InterviewRecorder } from '@/lib/recording/recorder';
import { createSTT, preloadWhisper, type SpeechToText, type SttIssue } from '@/lib/speech/stt';
import { LocalTTS } from '@/lib/speech/tts';
import { newId, saveSession } from '@/lib/storage/db';
import type { LoadProgress, SessionRecord, Turn } from '@/lib/types';
import { useSetupStore } from '@/store/setup';

type Phase = 'lobby' | 'joining' | 'ai-thinking' | 'ai-speaking' | 'user-answering' | 'transcribing' | 'closing' | 'evaluating';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const FALLBACK_Q = {
  id: ['Bisa ceritakan pengalaman yang paling Anda banggakan?', 'Apa tantangan terbesar yang pernah Anda hadapi dan bagaimana Anda mengatasinya?', 'Mengapa Anda tertarik dengan posisi ini?'],
  en: ['Could you tell me about the achievement you are most proud of?', 'What is the biggest challenge you have faced and how did you handle it?', 'Why are you interested in this position?'],
};

export default function InterviewPage() {
  const router = useRouter();
  const config = useSetupStore((s) => s.config);
  const style = STYLE_PRESETS[config.style];
  const lang = config.language;
  const T = (id: string, en: string) => (lang === 'id' ? id : en);

  const [mounted, setMounted] = useState(false);
  const [phase, setPhase] = useState<Phase>('lobby');
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [llmProg, setLlmProg] = useState<LoadProgress>({ progress: 0, text: T('Menyiapkan…', 'Preparing…') });
  const [llmReady, setLlmReady] = useState(false);
  const [llmError, setLlmError] = useState<string | null>(null);
  const [whisperProg, setWhisperProg] = useState<LoadProgress>({ progress: 0, text: '' });
  const [whisperReady, setWhisperReady] = useState(config.sttEngine !== 'whisper');
  const [whisperFailed, setWhisperFailed] = useState(false);
  const [voiceName, setVoiceName] = useState('…');
  const [transcript, setTranscript] = useState<Turn[]>([]);
  const [caption, setCaption] = useState<{ speaker: string; text: string } | null>(null);
  const [qIndex, setQIndex] = useState(0);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [showCC, setShowCC] = useState(true);
  const [showPanel, setShowPanel] = useState(true);
  const [typing, setTyping] = useState(false);
  const [typed, setTyped] = useState('');
  const [evalProg, setEvalProg] = useState({ done: 0, total: 1, label: '' });
  const [error, setError] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const avatarRef = useRef<AvatarHandle>(null);
  const llmRef = useRef<LocalLLM | null>(null);
  const ttsRef = useRef<LocalTTS | null>(null);
  const sttRef = useRef<SpeechToText | null>(null);
  const recorderRef = useRef<InterviewRecorder | null>(null);
  const transcriptRef = useRef<Turn[]>([]);
  const qIndexRef = useRef(0);
  const cvProfileRef = useRef('');
  const answerStartRef = useRef(0);
  const startedAtRef = useRef(0);
  const endingRef = useRef(false);
  const phaseRef = useRef<Phase>('lobby');
  const captionRef = useRef<{ speaker: string; text: string } | null>(null);
  const transcriptEndRef = useRef<HTMLDivElement>(null);
  const pendingAnswerRef = useRef<Promise<void> | null>(null);
  const failStreakRef = useRef(0);
  const micOnRef = useRef(true);

  const inCall = !['lobby', 'joining', 'evaluating'].includes(phase);
  const elapsed = useElapsed(inCall || phase === 'evaluating');
  const micLevel = useMicLevel(stream, micOn);

  const go = (p: Phase) => {
    phaseRef.current = p;
    setPhase(p);
  };
  const showCaption = (c: { speaker: string; text: string } | null) => {
    captionRef.current = c;
    setCaption(c);
  };
  const addTurn = (t: Turn) => {
    transcriptRef.current = [...transcriptRef.current, t];
    setTranscript(transcriptRef.current);
  };

  // ------------------------------------------------------------
  // 1. LOBBY: izin media + unduh/inisialisasi model (paralel)
  // ------------------------------------------------------------
  // Tunggu state (localStorage) ter-hydrate sebelum memuat model.
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    if (useSetupStore.persist.hasHydrated()) setHydrated(true);
    else return useSetupStore.persist.onFinishHydration(() => setHydrated(true));
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    const config = useSetupStore.getState().config;
    setMounted(true);
    if (!config.roleTitle) {
      router.replace('/');
      return;
    }
    let cancelled = false;
    let localStream: MediaStream | null = null;

    (async () => {
      try {
        localStream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        });
      } catch {
        try {
          localStream = await navigator.mediaDevices.getUserMedia({ audio: true });
          setMediaError(T('Kamera tidak tersedia — lanjut dengan audio saja.', 'Camera unavailable — continuing with audio only.'));
        } catch (e) {
          setMediaError(T(`Izin kamera/mikrofon ditolak (${(e as Error).name}). Anda tetap bisa menjawab dengan mengetik.`, `Camera/mic permission denied (${(e as Error).name}). You can still type your answers.`));
        }
      }
      if (cancelled) {
        localStream?.getTracks().forEach((t) => t.stop());
        return;
      }
      // Mic dicabut / headset Bluetooth berganti → track berakhir dan tidak ada suara lagi.
      localStream?.getAudioTracks().forEach((t) =>
        t.addEventListener('ended', () => {
          if (endingRef.current) return;
          setMediaError(T('Mikrofon terputus. Sambungkan kembali lalu muat ulang halaman, atau ketik jawaban Anda.', 'Microphone disconnected. Reconnect it and reload, or type your answers.'));
          setTyping(true);
        }),
      );
      setStream(localStream);
    })();

    initLocalLLM(config.modelId, (p) => !cancelled && setLlmProg(p))
      .then((llm) => {
        if (cancelled) return;
        llmRef.current = llm;
        setLlmReady(true);
        setLlmProg({ progress: 1, text: llm.backend === 'mock' ? T('Mode demo — tanpa model', 'Demo mode — no model') : `${llm.modelId} (${llm.backend === 'webllm' ? 'WebGPU' : 'CPU/WASM'})` });
      })
      .catch((e) => {
        if (cancelled) return;
        const msg = String(e?.message ?? e);
        setLlmError(
          /fetch|network|load failed/i.test(msg)
            ? T(`Gagal mengunduh model (${msg}). Unduhan pertama butuh internet ke huggingface.co; setelah ter-cache, aplikasi bisa offline.`, `Model download failed (${msg}). The first download needs internet access to huggingface.co; afterwards it works offline.`)
            : msg,
        );
      });

    setWhisperReady(config.sttEngine !== 'whisper');
    if (config.sttEngine === 'whisper') {
      preloadWhisper(config.whisperSize, (p) => !cancelled && setWhisperProg(p))
        .then(() => !cancelled && setWhisperReady(true))
        .catch((e) => {
          if (cancelled) return;
          setWhisperProg({ progress: 0, text: `Gagal memuat Whisper: ${e?.message ?? e}` });
          setWhisperFailed(true);
          setWhisperReady(true); // tetap bisa lanjut dengan mengetik
        });
    }

    const st = STYLE_PRESETS[config.style];
    const tts = new LocalTTS(config.language, st.ttsRate, st.ttsPitch, config.style === 'formal');
    ttsRef.current = tts;
    tts.init().then(() => !cancelled && setVoiceName(tts.voiceName));

    return () => {
      cancelled = true;
      tts.cancel();
      sttRef.current?.dispose();
      llmRef.current?.interrupt();
      // Meninggalkan halaman tanpa "Akhiri" → hentikan timer gambar & AudioContext perekam.
      recorderRef.current?.stop().catch(() => undefined);
      localStream?.getTracks().forEach((t) => t.stop());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated]);

  useEffect(() => {
    if (videoRef.current && stream) videoRef.current.srcObject = stream;
  }, [stream, mounted]);

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [transcript, caption]);

  // ------------------------------------------------------------
  // 2. AI berbicara (TTS + lip-sync)
  // ------------------------------------------------------------
  const speak = useCallback(
    async (text: string) => {
      go('ai-speaking');
      showCaption({ speaker: style.interviewerName, text });
      await ttsRef.current?.speak(text, { onWord: () => avatarRef.current?.pulse() });
    },
    [style.interviewerName],
  );

  // ------------------------------------------------------------
  // 3. Kandidat menjawab (STT)
  // ------------------------------------------------------------
  const startAnswer = useCallback(() => {
    go('user-answering');
    answerStartRef.current = Date.now();
    showCaption({ speaker: T('Anda', 'You'), text: '' });
    const stt = sttRef.current;
    if (!stt) {
      setTyping(true);
      return;
    }
    stt.start((t) => showCaption({ speaker: T('Anda', 'You'), text: t }));
    if (stt.lastIssue === 'no-mic') {
      showCaption({ speaker: 'Sistem', text: issueMessage('no-mic') });
      setTyping(true);
    } else if (!micOnRef.current) {
      showCaption({ speaker: 'Sistem', text: issueMessage('muted') });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang]);

  function issueMessage(issue: SttIssue, detail?: string): string {
    switch (issue) {
      case 'muted':
        return T('Mikrofon Anda sedang dimatikan (🔇). Nyalakan mikrofon lalu jawab, atau ketik jawaban Anda.', 'Your microphone is muted (🔇). Unmute and answer, or type your answer.');
      case 'no-mic':
        return T('Mikrofon tidak terdeteksi atau terputus. Periksa perangkat, atau ketik jawaban Anda.', 'No microphone detected or it was disconnected. Check your device, or type your answer.');
      case 'too-short':
        return T('Rekaman terlalu singkat. Tekan "Selesai menjawab" setelah Anda selesai berbicara.', 'Recording too short. Press "Done answering" after you finish speaking.');
      case 'network':
        return T('Web Speech butuh internet dan koneksinya gagal. Pilih Whisper lokal di pengaturan, atau ketik jawaban.', 'Web Speech needs internet and the connection failed. Choose local Whisper in settings, or type your answer.');
      case 'not-allowed':
        return T('Browser menolak akses mikrofon untuk pengenalan suara. Izinkan mikrofon, atau ketik jawaban.', 'The browser blocked microphone access for speech recognition. Allow the mic, or type your answer.');
      case 'engine-error':
        return T(`Transkripsi gagal${detail ? ` (${detail})` : ''}. Silakan ulangi, atau ketik jawaban Anda.`, `Transcription failed${detail ? ` (${detail})` : ''}. Please try again, or type your answer.`);
      default:
        return T('Suara tidak terdengar. Bicara lebih dekat ke mikrofon (indikator level di pojok video harus bergerak), atau ketik jawaban.', 'No speech detected. Speak closer to the mic (the level meter on your tile should move), or type your answer.');
    }
  }

  // ------------------------------------------------------------
  // 4. Penutup + evaluasi + simpan
  // ------------------------------------------------------------
  const finish = useCallback(
    async (early: boolean) => {
      if (endingRef.current) return;
      endingRef.current = true;
      llmRef.current?.interrupt();
      ttsRef.current?.cancel();

      // Jawaban yang sedang ditranskripsi jangan sampai hilang.
      if (pendingAnswerRef.current) await pendingAnswerRef.current.catch(() => undefined);
      // Jika diakhiri saat kandidat sedang menjawab, simpan jawaban parsial.
      if (phaseRef.current === 'user-answering' && sttRef.current) {
        const dur = (Date.now() - answerStartRef.current) / 1000;
        const partial = await sttRef.current.stop().catch(() => '');
        if (partial.trim()) addTurn({ role: 'candidate', text: partial, ts: Date.now(), durationSec: dur });
      }
      sttRef.current?.dispose();

      if (!early) {
        go('closing');
        const name = config.candidateName || '';
        await speak(
          T(
            `Terima kasih${name ? `, ${name}` : ''}. Sesi wawancara kita cukup sampai di sini. Laporan evaluasi Anda sedang saya siapkan.`,
            `Thank you${name ? `, ${name}` : ''}. That concludes our interview. I'm preparing your evaluation report now.`,
          ),
        );
      }

      go('evaluating');
      showCaption(null);
      setEvalProg({ done: 0, total: 1, label: T('Menghentikan rekaman…', 'Stopping recording…') });
      const blob = recorderRef.current ? await recorderRef.current.stop() : undefined;
      stream?.getTracks().forEach((t) => t.stop());

      const qa = buildQA(transcriptRef.current, config);
      const report = await generateReport(llmRef.current, config, qa, (done, total, label) => setEvalProg({ done, total, label }));

      const session: SessionRecord = {
        id: newId(),
        createdAt: startedAtRef.current || Date.now(),
        config: { ...config, cvText: config.cvText.slice(0, 20000) },
        transcript: transcriptRef.current,
        qa,
        report,
        durationSec: Math.round((Date.now() - startedAtRef.current) / 1000),
        hasRecording: !!blob?.size,
        recordingMime: blob?.type,
        recordingSize: blob?.size,
      };
      try {
        await saveSession(session, blob);
      } catch (e) {
        setError(T(`Gagal menyimpan ke IndexedDB: ${(e as Error).message}`, `Failed to save to IndexedDB: ${(e as Error).message}`));
        return;
      }
      router.push(`/report?id=${session.id}`);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [config, speak, stream],
  );

  // ------------------------------------------------------------
  // 5. AI menyusun pertanyaan berikutnya (LLM lokal)
  // ------------------------------------------------------------
  const askNext = useCallback(async () => {
    if (endingRef.current) return;
    const idx = qIndexRef.current;
    if (idx >= config.questionCount) return finish(false);

    go('ai-thinking');
    showCaption(null);
    let text = '';
    try {
      const messages = buildInterviewMessages(config, cvProfileRef.current, transcriptRef.current, idx);
      const raw = await llmRef.current!.generate(messages, { temperature: style.temperature, maxTokens: 140 });
      text = sanitizeSpokenText(raw);
    } catch (e) {
      console.error(e);
    }
    if (endingRef.current) return;
    if (text.length < 8) text = FALLBACK_Q[lang][idx % FALLBACK_Q[lang].length];

    addTurn({ role: 'interviewer', text, ts: Date.now() });
    qIndexRef.current = idx + 1;
    setQIndex(idx + 1);

    await speak(text);
    // Jeda singkat: ekor suara TTS dari speaker jangan ikut terekam sebagai jawaban.
    await sleep(350);
    if (endingRef.current) return;
    startAnswer();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config, finish, speak, startAnswer, style.temperature]);

  const submitAnswer = useCallback(
    async (typedText?: string) => {
      if (phaseRef.current !== 'user-answering') return;
      const dur = (Date.now() - answerStartRef.current) / 1000;
      go('transcribing');
      showCaption({ speaker: T('Anda', 'You'), text: T('Memproses jawaban…', 'Processing answer…') });
      let text = '';
      let errDetail: string | undefined;
      const durationSec = typedText !== undefined ? 0 : dur; // jawaban diketik → tempo bicara tidak dihitung
      const work = (async () => {
        try {
          if (typedText !== undefined) {
            sttRef.current?.dispose(); // buang audio, tidak perlu ditranskripsi
            text = typedText;
          } else text = (await sttRef.current?.stop()) ?? '';
        } catch (e) {
          console.error(e);
          errDetail = String((e as Error)?.message ?? e).slice(0, 80);
        }
        // Interview diakhiri saat transkripsi berjalan → tetap simpan (finish menunggu promise ini).
        if (text.trim() && endingRef.current) addTurn({ role: 'candidate', text: text.trim(), ts: Date.now(), durationSec });
      })();
      pendingAnswerRef.current = work;
      await work;
      pendingAnswerRef.current = null;
      if (endingRef.current) return;

      if (!text.trim()) {
        failStreakRef.current++;
        const issue: SttIssue = errDetail ? 'engine-error' : !sttRef.current ? 'no-mic' : (sttRef.current.lastIssue ?? 'silent');
        showCaption({ speaker: 'Sistem', text: issueMessage(issue, errDetail) });
        // Gagal berulang → buka kotak ketik sebagai jalan keluar.
        if (failStreakRef.current >= 2 || issue === 'no-mic' || issue === 'not-allowed') setTyping(true);
        setTimeout(() => !endingRef.current && phaseRef.current === 'transcribing' && startAnswer(), 2600);
        return;
      }
      failStreakRef.current = 0;
      addTurn({ role: 'candidate', text: text.trim(), ts: Date.now(), durationSec });
      showCaption({ speaker: T('Anda', 'You'), text: text.trim() });
      setTyped('');
      // Tanpa STT (mic tidak ada/ditolak) mengetik adalah satu-satunya cara menjawab → biarkan terbuka.
      if (sttRef.current && sttRef.current.lastIssue !== 'no-mic') setTyping(false);
      askNext();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [askNext, startAnswer],
  );

  // ------------------------------------------------------------
  // 6. Gabung ke call
  // ------------------------------------------------------------
  async function join() {
    if (!llmRef.current) return;
    go('joining');
    try {
      // "Membuka kunci" speechSynthesis dengan gesture pengguna (harus sebelum await pertama).
      ttsRef.current?.unlock();
      const hasMic = !!stream?.getAudioTracks().some((t) => t.readyState === 'live');
      sttRef.current = hasMic && stream ? createSTT(config.sttEngine, stream, lang, config.whisperSize) : null;
      // Tanpa mic, atau Whisper gagal dimuat → kotak ketik langsung terbuka.
      if (!sttRef.current || (config.sttEngine === 'whisper' && whisperFailed)) setTyping(true);

      // Ringkas CV panjang → hemat context window model kecil.
      const cv = config.cvText.trim();
      if (cv.length > 1500) {
        setLlmProg({ progress: 1, text: T('Membaca CV Anda…', 'Reading your CV…') });
        const sum = await llmRef.current.generate(buildCvSummaryMessages(cv, lang), { temperature: 0.2, maxTokens: 320 }).catch(() => '');
        cvProfileRef.current = sum.trim().length > 40 ? sum.trim() : cv.slice(0, 1500);
      } else cvProfileRef.current = cv;

      if (config.record && stream && videoRef.current && avatarRef.current?.canvas) {
        recorderRef.current = new InterviewRecorder({
          userVideo: videoRef.current,
          avatarCanvas: avatarRef.current.canvas,
          micStream: stream,
          getCaption: () => captionRef.current,
          interviewerLabel: `${style.interviewerName} · AI`,
          candidateLabel: config.candidateName || T('Kandidat', 'Candidate'),
        });
        recorderRef.current.start();
      }
      startedAtRef.current = Date.now();
      askNext();
    } catch (e) {
      setError(String((e as Error).message ?? e));
    }
  }

  // Shortcut keyboard: Spasi = selesai menjawab
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'TEXTAREA' || tag === 'INPUT') return;
      if (e.code === 'Space' && phaseRef.current === 'user-answering') {
        e.preventDefault();
        submitAnswer();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [submitAnswer]);

  function toggleMic() {
    const on = !micOn;
    stream?.getAudioTracks().forEach((t) => (t.enabled = on));
    micOnRef.current = on;
    setMicOn(on);
    recorderRef.current?.resumeAudio();
  }
  function toggleCam() {
    stream?.getVideoTracks().forEach((t) => (t.enabled = !camOn));
    setCamOn(!camOn);
  }

  if (!mounted) return <main className="call" data-theme="dark" />;

  const hasVideo = !!stream?.getVideoTracks().length && camOn;
  const statusLabel: Partial<Record<Phase, string>> = {
    'ai-thinking': T('Sedang berpikir', 'Thinking'),
    'ai-speaking': T('Berbicara', 'Speaking'),
    'user-answering': T('Mendengarkan', 'Listening'),
    transcribing: T('Memproses jawaban', 'Processing'),
    closing: T('Menutup sesi', 'Closing'),
  };
  const canJoin = llmReady && whisperReady && phase === 'lobby';

  return (
    <main className={`call style-${config.style}`} data-theme="dark">
      {/* ---------- Top bar ---------- */}
      <header className="call-top">
        <div className="call-title">
          <Logo size={18} />
          <div>
            <strong>{config.roleTitle}</strong>
            <span>
              {SENIORITY_LABEL[config.seniority]} · {style.label}
            </span>
          </div>
        </div>
        <div className="call-meta">
          {recorderRef.current?.isRecording && (
            <span className="rec">
              <i /> REC
            </span>
          )}
          {inCall && (
            <span className="pill mono">
              {T('Pertanyaan', 'Question')} {Math.min(qIndex, config.questionCount)}/{config.questionCount}
            </span>
          )}
          <span className="pill mono">{fmtTime(elapsed)}</span>
          <span className="pill local">✦ AI lokal</span>
        </div>
      </header>

      {/* ---------- Stage ---------- */}
      <div className={`stage ${showPanel && inCall ? 'with-panel' : ''}`}>
        <div className="tiles">
          <div className={`tile tile-ai ${phase === 'ai-speaking' || phase === 'closing' ? 'speaking' : ''}`}>
            <Avatar
              ref={avatarRef}
              style={config.style}
              speaking={phase === 'ai-speaking' || phase === 'closing'}
              thinking={phase === 'ai-thinking' || phase === 'transcribing'}
              listening={phase === 'user-answering'}
            />
            <div className="tile-label">
              {style.interviewerName} <span>· {style.interviewerTitle}</span>
            </div>
            {statusLabel[phase] && (
              <div className={`tile-status ${phase}`}>
                {statusLabel[phase]}
                {(phase === 'ai-thinking' || phase === 'transcribing') && <span className="dots" />}
              </div>
            )}
          </div>

          <div className={`tile tile-self ${phase === 'user-answering' && micLevel > 0.12 ? 'speaking' : ''}`}>
            <video ref={videoRef} autoPlay muted playsInline className={hasVideo ? '' : 'hidden'} />
            {!hasVideo && <div className="tile-placeholder">{(config.candidateName || 'A').slice(0, 1).toUpperCase()}</div>}
            <div className="tile-label">
              {config.candidateName || T('Anda', 'You')}
              {!micOn && <span className="muted-badge">🔇</span>}
            </div>
            <div className="mic-meter">
              <i style={{ transform: `scaleY(${0.15 + micLevel})` }} />
              <i style={{ transform: `scaleY(${0.15 + micLevel * 0.7})` }} />
              <i style={{ transform: `scaleY(${0.15 + micLevel * 0.45})` }} />
            </div>
          </div>
        </div>

        {showPanel && inCall && (
          <aside className="panel">
            <h3>{T('Transkrip', 'Transcript')}</h3>
            <div className="panel-body">
              {transcript.map((t, i) => (
                <div key={i} className={`msg ${t.role}`}>
                  <b>{t.role === 'interviewer' ? style.interviewerName : config.candidateName || T('Anda', 'You')}</b>
                  <p>{t.text}</p>
                </div>
              ))}
              {phase === 'user-answering' && caption?.text && (
                <div className="msg candidate interim">
                  <b>{config.candidateName || T('Anda', 'You')}</b>
                  <p>{caption.text}</p>
                </div>
              )}
              <div ref={transcriptEndRef} />
            </div>
            <p className="panel-foot">
              {config.sttEngine === 'whisper' ? 'STT: Whisper (lokal)' : 'STT: Web Speech'} · TTS: {voiceName}
            </p>
          </aside>
        )}
      </div>

      {/* ---------- Caption ---------- */}
      {showCC && caption?.text && inCall && (
        <div className="caption">
          <b>{caption.speaker}</b> {caption.text}
        </div>
      )}

      {/* ---------- Typing box ---------- */}
      {typing && inCall && (
        <form
          className="typebox"
          onSubmit={(e) => {
            e.preventDefault();
            if (typed.trim()) submitAnswer(typed.trim());
          }}
        >
          <textarea
            autoFocus
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            placeholder={T('Ketik jawaban Anda… (Ctrl+Enter untuk kirim)', 'Type your answer… (Ctrl+Enter to send)')}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                if (typed.trim()) submitAnswer(typed.trim());
              }
            }}
          />
          <button className="btn primary" disabled={phase !== 'user-answering' || !typed.trim()}>
            <Icon name="send" size={18} /> {T('Kirim', 'Send')}
          </button>
        </form>
      )}

      {/* ---------- Controls ---------- */}
      {inCall && (
        <footer className="controls">
          <div className="controls-group">
            <button className={`ctl ${micOn ? '' : 'off'}`} onClick={toggleMic} title="Mic">
              <Icon name={micOn ? 'mic' : 'micOff'} />
            </button>
            <button className={`ctl ${camOn ? '' : 'off'}`} onClick={toggleCam} title="Kamera" disabled={!stream?.getVideoTracks().length}>
              <Icon name={camOn ? 'cam' : 'camOff'} />
            </button>
          </div>

          <div className="controls-group center">
            {phase === 'user-answering' ? (
              <button className="btn answer" onClick={() => submitAnswer()}>
                <Icon name="check" /> {T('Selesai menjawab', 'Done answering')} <kbd>Space</kbd>
              </button>
            ) : (
              <button className="btn answer waiting" disabled>
                {statusLabel[phase] ?? '…'}
              </button>
            )}
            <button className={`ctl ${typing ? 'on' : ''}`} onClick={() => setTyping(!typing)} title={T('Ketik jawaban', 'Type answer')}>
              <Icon name="keyboard" />
            </button>
            <button className="ctl" onClick={() => submitAnswer(T('(Kandidat melewati pertanyaan ini.)', '(Candidate skipped this question.)'))} disabled={phase !== 'user-answering'} title={T('Lewati', 'Skip')}>
              <Icon name="skip" />
            </button>
          </div>

          <div className="controls-group">
            <button className={`ctl ${showCC ? 'on' : ''}`} onClick={() => setShowCC(!showCC)} title="Subtitle">
              <Icon name="cc" />
            </button>
            <button className={`ctl ${showPanel ? 'on' : ''}`} onClick={() => setShowPanel(!showPanel)} title={T('Transkrip', 'Transcript')}>
              <Icon name="list" />
            </button>
            <button
              className="ctl end"
              onClick={() => {
                if (confirm(T('Akhiri interview sekarang dan buat laporan?', 'End the interview now and generate the report?'))) finish(true);
              }}
              title={T('Akhiri', 'End')}
            >
              <Icon name="phone" />
            </button>
          </div>
        </footer>
      )}

      {/* ---------- Lobby overlay ---------- */}
      {(phase === 'lobby' || phase === 'joining') && (
        <div className="overlay">
          <div className="lobby card">
            <h2>{T('Siap bergabung?', 'Ready to join?')}</h2>
            <p className="muted">
              {style.interviewerName} ({style.interviewerTitle}) {T('akan mewawancarai Anda untuk posisi', 'will interview you for')} <b>{config.roleTitle}</b>.
            </p>
            <p className="hint">
              <span className="ai-mark">✦</span>{' '}
              {T('Tarik napas sejenak — ini ruang latihan. Salah itu wajar, dan setiap jawaban membuat Anda lebih yakin.', "Take a breath — this is a practice room. Mistakes are fine, and every answer builds your confidence.")}
            </p>

            <ul className="checklist">
              <li className={stream ? 'ok' : mediaError ? 'warn' : ''}>
                <span>{T('Kamera & mikrofon', 'Camera & microphone')}</span>
                <small>{stream ? (mediaError ?? T('Terhubung', 'Connected')) : (mediaError ?? T('Meminta izin…', 'Requesting permission…'))}</small>
                {!!stream?.getAudioTracks().length && (
                  <div className="mic-test" title={T('Tes mikrofon', 'Mic test')}>
                    <span>{T('Tes mic: bicaralah — bar harus bergerak', 'Mic test: speak — the bar should move')}</span>
                    <div className="bar">
                      <i style={{ width: `${Math.round(micLevel * 100)}%`, background: micLevel > 0.12 ? 'var(--cyan-400)' : 'var(--color-border-strong)' }} />
                    </div>
                  </div>
                )}
              </li>
              <li className={llmReady ? 'ok' : llmError ? 'err' : ''}>
                <span>
                  LLM · {getModelOption(config.modelId).label}
                </span>
                {llmError ? (
                  <small className="err-text">
                    {llmError}
                    <br />
                    {T('Coba model yang lebih kecil di halaman awal, atau tutup tab lain yang memakai GPU.', 'Try a smaller model on the setup page, or close other GPU-heavy tabs.')}
                  </small>
                ) : llmReady ? (
                  <small>{llmProg.text}</small>
                ) : (
                  <ProgressBar value={llmProg.progress} label={T('Memuat model', 'Loading model')} sub={llmProg.text} />
                )}
              </li>
              {config.sttEngine === 'whisper' && (
                <li className={whisperReady ? 'ok' : ''}>
                  <span>Whisper STT</span>
                  {whisperReady ? <small>{whisperProg.text.startsWith('Gagal') ? whisperProg.text : T('Siap', 'Ready')}</small> : <ProgressBar value={whisperProg.progress} label={T('Memuat Whisper', 'Loading Whisper')} sub={whisperProg.text} />}
                </li>
              )}
              <li className="ok">
                <span>{T('Suara interviewer', 'Interviewer voice')}</span>
                <small>{voiceName}</small>
              </li>
            </ul>

            <p className="hint">
              {T(
                'Unduhan pertama bisa memakan waktu beberapa menit. Setelah itu model tersimpan di cache browser dan dimuat dalam hitungan detik.',
                'The first download may take a few minutes. After that, models load from the browser cache in seconds.',
              )}
            </p>

            <div className="lobby-actions">
              <button className="btn ghost" onClick={() => router.push('/')}>
                ← {T('Ubah pengaturan', 'Change settings')}
              </button>
              <button className="btn cta lg" disabled={!canJoin} onClick={join}>
                {phase === 'joining' ? T('Menghubungkan…', 'Connecting…') : T('Gabung sekarang', 'Join now')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ---------- Evaluating overlay ---------- */}
      {phase === 'evaluating' && (
        <div className="overlay">
          <div className="lobby card">
            <h2>{T('Menyusun laporan evaluasi', 'Generating your evaluation report')}</h2>
            <p className="muted">{T('AI lokal sedang menilai setiap jawaban Anda. Jangan tutup tab ini.', 'The local AI is scoring each answer. Please keep this tab open.')}</p>
            <ProgressBar value={evalProg.total ? evalProg.done / evalProg.total : 0} label={evalProg.label} />
            {error && <p className="hint warn">{error}</p>}
          </div>
        </div>
      )}

      {error && phase !== 'evaluating' && (
        <div className="toast" onClick={() => setError(null)}>
          {error}
        </div>
      )}
    </main>
  );
}

'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { MODEL_OPTIONS, ROLE_PRESETS, SENIORITY_LABEL, STYLE_PRESETS, WHISPER_MODELS, getModelOption, getRolePreset, getWhisperModel } from '@/config/presets';
import { ACCEPTED_CV, extractCvText } from '@/lib/cv/parser';
import { detectWebGPU, type GpuInfo } from '@/lib/llm/engine';
import { isWebSpeechSupported } from '@/lib/speech/stt';
import type { InterviewStyle, Seniority, WhisperSize } from '@/lib/types';
import { useSetupStore } from '@/store/setup';

export default function SetupPage() {
  const router = useRouter();
  const { config, update } = useSetupStore();
  const [hydrated, setHydrated] = useState(false);
  const [gpu, setGpu] = useState<GpuInfo | null>(null);
  const [cvBusy, setCvBusy] = useState(false);
  const [cvMsg, setCvMsg] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const role = getRolePreset(config.roleCategory);
  const model = getModelOption(config.modelId);

  useEffect(() => {
    setHydrated(true);
    detectWebGPU().then((g) => {
      setGpu(g);
      // Tanpa WebGPU → arahkan otomatis ke model CPU.
      if (!g.webgpu && getModelOption(useSetupStore.getState().config.modelId).backend === 'webllm') {
        update({ modelId: MODEL_OPTIONS.find((m) => m.backend === 'transformers')!.id });
      }
    });
  }, [update]);

  async function handleFile(file?: File | null) {
    if (!file) return;
    setCvBusy(true);
    setCvMsg(null);
    try {
      const res = await extractCvText(file);
      update({ cvText: res.text, cvFileName: file.name });
      setCvMsg(res.warning ?? `✓ ${res.text.length.toLocaleString('id-ID')} karakter diekstrak${res.pages ? ` dari ${res.pages} halaman` : ''}. Silakan periksa/edit di bawah.`);
    } catch (e) {
      setCvMsg(`✗ ${(e as Error).message}`);
    } finally {
      setCvBusy(false);
    }
  }

  const canStart = config.roleTitle.trim().length > 1;

  if (!hydrated) return <main className="page" />;

  return (
    <main className="page setup">
      <section className="hero">
        <div>
          <p className="eyebrow">✦ Latihan interview kerja dengan AI</p>
          <h1>
            Latihan berani, interview lebih <em className="grad-text">yakin.</em>
          </h1>
          <p className="lead">
            Simulasi wawancara layaknya video call sungguhan untuk fresh graduate dan pencari kerja. Dapatkan umpan balik yang jujur namun suportif —
            dan semuanya berjalan di perangkat Anda sendiri.
          </p>
          <ul className="hero-points">
            <li>Tanpa akun &amp; tanpa biaya</li>
            <li>Data tidak dikirim ke server</li>
            <li>Bahasa Indonesia &amp; Inggris</li>
          </ul>
        </div>
        <ul className="device-check">
          <li className={gpu?.webgpu ? 'ok' : gpu ? 'warn' : ''}>
            <span>WebGPU</span>
            <b>{!gpu ? 'Memeriksa…' : gpu.webgpu ? `Aktif${gpu.shaderF16 ? ' · f16' : ' · f32'}` : 'Tidak tersedia → mode CPU'}</b>
          </li>
          <li className="ok">
            <span>LLM</span>
            <b>{model.label}</b>
          </li>
          <li className={config.sttEngine === 'whisper' ? 'ok' : 'warn'}>
            <span>Speech-to-Text</span>
            <b>{config.sttEngine === 'whisper' ? `${getWhisperModel(config.whisperSize).label} lokal` : 'Web Speech (via browser)'}</b>
          </li>
          <li className="ok">
            <span>Penyimpanan</span>
            <b>IndexedDB lokal</b>
          </li>
        </ul>
      </section>

      <div className="setup-grid">
        {/* ---------------- Posisi ---------------- */}
        <section className="card">
          <h2>
            <span className="step">1</span> Posisi yang dilamar
          </h2>
          <label className="field">
            <span>Nama Anda</span>
            <input value={config.candidateName} onChange={(e) => update({ candidateName: e.target.value })} placeholder="mis. Arya" />
          </label>
          <div className="field">
            <span>Bidang</span>
            <div className="chips">
              {ROLE_PRESETS.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  className={`chip ${config.roleCategory === r.id ? 'on' : ''}`}
                  onClick={() => update({ roleCategory: r.id, roleTitle: r.titles[0] ?? '' })}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </div>
          <label className="field">
            <span>Jabatan</span>
            <input list="role-titles" value={config.roleTitle} onChange={(e) => update({ roleTitle: e.target.value })} placeholder="Ketik atau pilih jabatan" />
            <datalist id="role-titles">
              {role.titles.map((t) => (
                <option key={t} value={t} />
              ))}
            </datalist>
          </label>
          <label className="field">
            <span>Level</span>
            <select value={config.seniority} onChange={(e) => update({ seniority: e.target.value as Seniority })}>
              {Object.entries(SENIORITY_LABEL).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
        </section>

        {/* ---------------- Gaya ---------------- */}
        <section className="card">
          <h2>
            <span className="step">2</span> Gaya interview
          </h2>
          <div className="style-cards">
            {(Object.keys(STYLE_PRESETS) as InterviewStyle[]).map((k) => {
              const s = STYLE_PRESETS[k];
              return (
                <button key={k} type="button" className={`style-card style-${k} ${config.style === k ? 'on' : ''}`} onClick={() => update({ style: k })}>
                  <strong>{s.label}</strong>
                  <span>{s.tagline}</span>
                  <em>
                    {s.interviewerName} · {s.interviewerTitle}
                  </em>
                </button>
              );
            })}
          </div>
          <div className="row2">
            <label className="field">
              <span>Bahasa</span>
              <select value={config.language} onChange={(e) => update({ language: e.target.value as 'id' | 'en' })}>
                <option value="id">Bahasa Indonesia</option>
                <option value="en">English</option>
              </select>
            </label>
            <label className="field">
              <span>
                Jumlah pertanyaan: <b>{config.questionCount}</b>
              </span>
              <input type="range" min={3} max={10} value={config.questionCount} onChange={(e) => update({ questionCount: Number(e.target.value) })} />
            </label>
          </div>
        </section>

        {/* ---------------- CV ---------------- */}
        <section className="card span2">
          <h2>
            <span className="step">3</span> CV <small>(opsional, membuat pertanyaan context-aware)</small>
          </h2>
          <div
            className={`dropzone ${dragOver ? 'over' : ''}`}
            onClick={() => fileRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              handleFile(e.dataTransfer.files[0]);
            }}
          >
            <input ref={fileRef} type="file" accept={ACCEPTED_CV} hidden onChange={(e) => handleFile(e.target.files?.[0])} />
            {cvBusy ? (
              <span>Mengekstrak teks secara lokal…</span>
            ) : (
              <>
                <strong>{config.cvFileName ?? 'Tarik & lepas CV di sini, atau klik untuk memilih'}</strong>
                <span>PDF, DOCX, atau TXT · diproses di browser, tidak diunggah ke mana pun</span>
              </>
            )}
          </div>
          {cvMsg && <p className={`hint ${cvMsg.startsWith('✗') || cvMsg.includes('scan') ? 'warn' : ''}`}>{cvMsg}</p>}
          <textarea
            className="cv-text"
            rows={config.cvText ? 8 : 3}
            value={config.cvText}
            onChange={(e) => update({ cvText: e.target.value })}
            placeholder="…atau tempel isi CV / ringkasan pengalaman Anda di sini."
          />
          {config.cvText && (
            <button type="button" className="btn ghost sm" onClick={() => update({ cvText: '', cvFileName: undefined })}>
              Hapus CV
            </button>
          )}
        </section>

        {/* ---------------- AI ---------------- */}
        <section className="card span2">
          <h2>
            <span className="step">4</span> Mesin AI lokal
          </h2>
          <div className="model-list">
            {MODEL_OPTIONS.map((m) => {
              const disabled = m.backend === 'webllm' && gpu !== null && !gpu.webgpu;
              return (
                <label key={m.id} className={`model ${config.modelId === m.id ? 'on' : ''} ${disabled ? 'disabled' : ''}`}>
                  <input type="radio" name="model" checked={config.modelId === m.id} disabled={disabled} onChange={() => update({ modelId: m.id })} />
                  <div>
                    <strong>
                      {m.label} {m.recommended && <span className="badge">Disarankan</span>}
                    </strong>
                    <span>{m.note}</span>
                  </div>
                  <code>
                    ~{m.downloadMB >= 1000 ? `${(m.downloadMB / 1000).toFixed(1)} GB` : `${m.downloadMB} MB`}
                    {m.vramMB ? ` · VRAM ${(m.vramMB / 1000).toFixed(1)} GB` : ' · CPU'}
                  </code>
                </label>
              );
            })}
          </div>
          <p className="hint">Unduhan model hanya terjadi sekali, lalu di-cache oleh browser. Interview berikutnya langsung siap (bahkan offline).</p>

          <div className="row2">
            <div className="field">
              <span>Speech-to-Text</span>
              <div className="seg">
                <button type="button" className={config.sttEngine === 'whisper' ? 'on' : ''} onClick={() => update({ sttEngine: 'whisper' })}>
                  Whisper lokal (privat)
                </button>
                <button
                  type="button"
                  className={config.sttEngine === 'webspeech' ? 'on' : ''}
                  disabled={!isWebSpeechSupported()}
                  onClick={() => update({ sttEngine: 'webspeech' })}
                >
                  Web Speech (real-time)
                </button>
              </div>
              {config.sttEngine === 'whisper' && (
                <div className="seg">
                  {(Object.keys(WHISPER_MODELS) as WhisperSize[]).map((k) => (
                    <button key={k} type="button" className={getWhisperModel(config.whisperSize).size === k ? 'on' : ''} onClick={() => update({ whisperSize: k })}>
                      {WHISPER_MODELS[k].label}
                    </button>
                  ))}
                </div>
              )}
              <small className="muted">
                {config.sttEngine === 'whisper'
                  ? `${getWhisperModel(config.whisperSize).note} Berjalan di perangkat; teks muncul setelah Anda selesai menjawab.`
                  : '⚠ Di Chrome/Edge audio dikirim ke server Google/Microsoft untuk dikenali dan butuh internet. Pilih Whisper untuk privasi penuh.'}
              </small>
            </div>
            <label className="field toggle">
              <input type="checkbox" checked={config.record} onChange={(e) => update({ record: e.target.checked })} />
              <span>
                Rekam sesi (webcam + mic + avatar + subtitle)
                <small className="muted">Disimpan di IndexedDB, bisa diunduh sebagai .webm</small>
              </span>
            </label>
          </div>
        </section>
      </div>

      <div className="start-bar">
        <div>
          <strong>{config.roleTitle || '—'}</strong> · {SENIORITY_LABEL[config.seniority]} · {STYLE_PRESETS[config.style].label} · {config.questionCount} pertanyaan
          {config.cvText ? ' · dengan CV' : ''}
        </div>
        <button className="btn cta lg" disabled={!canStart} onClick={() => router.push('/interview')}>
          Mulai latihan →
        </button>
      </div>
    </main>
  );
}

'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import Icon from '@/components/Icon';
import { fmtBytes, fmtDate, fmtTime, SCORE_BAND_LABEL, scoreBand, ScorePill, ScoreRing, scoreColor } from '@/components/ui';
import { SENIORITY_LABEL, STYLE_PRESETS } from '@/config/presets';
import { splitByFillers } from '@/lib/analysis/fillers';
import { BARS_LABEL, FRAMEWORK_NAME, HIRING_SIGNAL_LABEL, INDICATOR_INFO, QUESTION_TYPE_LABEL } from '@/lib/analysis/indicators';
import { downloadBlob, extForMime } from '@/lib/recording/recorder';
import { getRecording, getSession } from '@/lib/storage/db';
import type { HiringSignal, IndicatorSummary, SessionRecord } from '@/lib/types';

export default function ReportPage() {
  return (
    <Suspense fallback={<main className="page" />}>
      <Report />
    </Suspense>
  );
}

const SCORE_LABELS: Record<string, string> = {
  content: 'Isi & Relevansi',
  structure: 'Struktur (kerangka)',
  communication: 'Komunikasi',
  confidence: 'Kepercayaan Diri',
  roleFit: 'Kecocokan Posisi',
};

// Sinyal rendah memakai amber/rose lembut — ini latihan, bukan vonis.
const SIGNAL_TONE: Record<HiringSignal, string> = {
  'strong-yes': 'tone-good',
  yes: 'tone-good',
  lean: 'tone-ok',
  no: 'tone-warn',
  'strong-no': 'tone-low',
};

// Judul hasil yang suportif: selalu menyebut langkah berikutnya, tidak menghakimi.
function verdict(score: number) {
  if (score >= 85) return 'Anda siap untuk interview sungguhan';
  if (score >= 70) return 'Sudah baik — tinggal dipoles sedikit';
  if (score >= 55) return 'Anda sudah di jalur yang tepat';
  if (score >= 40) return 'Fondasinya ada, ayo asah bersama';
  return 'Awal yang berani — ayo latihan lagi';
}

function Report() {
  const id = useSearchParams().get('id');
  const [session, setSession] = useState<SessionRecord | null | undefined>(undefined);
  const [video, setVideo] = useState<{ url: string; blob: Blob } | null>(null);
  const [open, setOpen] = useState<number | null>(0);

  useEffect(() => {
    if (!id) return setSession(null);
    let url: string | null = null;
    getSession(id).then((s) => setSession(s ?? null));
    getRecording(id).then((b) => {
      if (b?.size) {
        url = URL.createObjectURL(b);
        setVideo({ url, blob: b });
      }
    });
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [id]);

  if (session === undefined) return <main className="page center muted">Memuat laporan…</main>;
  if (!session || !session.report)
    return (
      <main className="page center">
        <p>Laporan tidak ditemukan di perangkat ini.</p>
        <Link className="btn primary" href="/dashboard">
          Ke Dashboard
        </Link>
      </main>
    );

  const r = session.report;
  const c = session.config;
  const lang = c.language;
  const fillersSorted = Object.entries(r.fillers.breakdown).sort((a, b) => b[1] - a[1]);
  const starAvg = r.perAnswer.length
    ? Math.round((r.perAnswer.reduce((a, p) => a + Object.values(p.star).filter(Boolean).length, 0) / (r.perAnswer.length * 4)) * 100)
    : 0;
  // Sesi lama belum punya kerangka per jenis pertanyaan -> tampilkan cakupan STAR.
  const hasFramework = r.perAnswer.some((p) => p.framework);
  const frameworkAvg = hasFramework ? Math.round((r.perAnswer.reduce((a, p) => a + (p.framework?.coverage ?? 0), 0) / r.perAnswer.length) * 100) : starAvg;

  function exportJson() {
    const blob = new Blob([JSON.stringify({ ...session, config: { ...session!.config, cvText: undefined } }, null, 2)], { type: 'application/json' });
    downloadBlob(blob, `interview-report-${new Date(session!.createdAt).toISOString().slice(0, 10)}.json`);
  }

  return (
    <main className="page report">
      <header className="report-head">
        <div>
          <p className="eyebrow">Hasil latihan · {fmtDate(session.createdAt)}</p>
          <h1>{c.roleTitle}</h1>
          <p className="muted">
            {SENIORITY_LABEL[c.seniority]} · {STYLE_PRESETS[c.style].label} · {fmtTime(session.durationSec)} · {r.perAnswer.length} jawaban dinilai · model{' '}
            <code>{r.modelId}</code>
          </p>
        </div>
        <div className="head-actions no-print">
          {video && (
            <button className="btn ghost" onClick={() => downloadBlob(video.blob, `interview-${c.roleTitle.replace(/\W+/g, '-')}-${session.id.slice(0, 6)}.${extForMime(video.blob.type)}`)}>
              <Icon name="download" size={16} /> Unduh video
            </button>
          )}
          <button className="btn ghost" onClick={exportJson}>
            Export JSON
          </button>
          <button className="btn ghost" onClick={() => window.print()}>
            Cetak / PDF
          </button>
          <Link className="btn cta" href="/">
            Latihan lagi
          </Link>
        </div>
      </header>

      {/* ---------- Skor ---------- */}
      <section className="card score-hero">
        <div className="score-main">
          <ScoreRing score={r.overallScore} size={176} />
          <div>
            <span className={`band tone-${scoreBand(r.overallScore)}`}>{SCORE_BAND_LABEL[scoreBand(r.overallScore)]}</span>
            <h2>{verdict(r.overallScore)}</h2>
            <p>{r.summary}</p>
            {r.hiringSignal && (
              <p className="signal" style={{ marginTop: 12 }}>
                Sinyal rekrutmen (simulasi):{' '}
                <span className={`band ${SIGNAL_TONE[r.hiringSignal]}`}>{HIRING_SIGNAL_LABEL[r.hiringSignal][lang]}</span>
              </p>
            )}
            {r.generatedBy === 'heuristic' && <p className="hint">Dinilai dengan heuristik karena model AI tidak tersedia saat evaluasi.</p>}
          </div>
        </div>
        <div className="subscores">
          {Object.entries(r.scores).map(([k, v]) => (
            <div key={k} className="subscore">
              <div>
                <span>{SCORE_LABELS[k] ?? k}</span>
                <b className="mono">{v}</b>
              </div>
              <div className="bar">
                <i style={{ width: `${v}%`, background: scoreColor(v) }} />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* ---------- Delivery ---------- */}
      <section className="stats">
        <div className="card stat">
          <span>Filler words</span>
          <b>{r.fillers.total}</b>
          <small>
            {(r.fillers.ratio * 100).toFixed(1)}% dari kata{r.fillers.perMinute ? ` · ${r.fillers.perMinute.toFixed(1)}/menit` : ''}
          </small>
          <div className="chips small">
            {fillersSorted.length ? fillersSorted.map(([k, v]) => <span key={k} className="chip on">{`"${k}" ×${v}`}</span>) : <span className="muted">Bersih 👏</span>}
          </div>
        </div>
        <div className="card stat">
          <span>Tempo bicara</span>
          <b>{r.avgWpm || '—'}</b>
          <small>{r.avgWpm ? `kata/menit · ideal 110–160 ${r.avgWpm < 110 ? '(terlalu lambat)' : r.avgWpm > 165 ? '(terlalu cepat)' : '✓'}` : 'jawaban diketik'}</small>
        </div>
        <div className="card stat">
          <span>{hasFramework ? 'Kecocokan kerangka' : 'Cakupan STAR'}</span>
          <b>{frameworkAvg}%</b>
          <small>{hasFramework ? 'STAR-L · PREP · Situasional · Teknis · Present–Past–Future' : 'Situation · Task · Action · Result'}</small>
        </div>
        <div className="card stat">
          <span>Rata-rata panjang jawaban</span>
          <b>{session.qa.length ? Math.round(session.qa.reduce((a, q) => a + q.wordCount, 0) / session.qa.length) : 0}</b>
          <small>kata · ideal 80–250</small>
        </div>
      </section>
      <p className="hint">
        Catatan: mesin STT (terutama Web Speech) kadang membuang kata seperti “eh/em”, sehingga jumlah filler words bisa lebih rendah dari aslinya. Whisper lebih
        jujur menangkap filler.
      </p>

      {/* ---------- Indikator lanjutan ---------- */}
      {r.indicators && (
        <section className="card indicators">
          <h3>Indikator wawancara lanjutan</h3>
          <p className="hint">
            Melengkapi STAR dengan indikator dari Behavioral Event Interview, structured interview (BARS), PREP, dan Situational Interview. Lihat{' '}
            <code>docs/INTERVIEW_METHODS.md</code> untuk penjelasan metode.
          </p>
          <div className="indicator-grid">
            {(Object.keys(INDICATOR_INFO) as (keyof IndicatorSummary)[]).map((k) => {
              const v = r.indicators![k];
              return (
                <div key={k} className="indicator">
                  <div className="indicator-head">
                    <span>{INDICATOR_INFO[k][lang]}</span>
                    <b className="mono">
                      {v}
                    </b>
                  </div>
                  <div className="bar">
                    <i style={{ width: `${v}%`, background: scoreColor(v) }} />
                  </div>
                  <small>
                    {INDICATOR_INFO[k].desc} <em>· {INDICATOR_INFO[k].method}</em>
                  </small>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* ---------- Kekuatan & kelemahan ---------- */}
      <section className="two-col">
        <div className="card list good">
          <h3>Kekuatan Anda</h3>
          <ul>
            {r.strengths.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        </div>
        <div className="card list bad">
          <h3>Yang bisa diasah</h3>
          <ul>
            {r.weaknesses.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        </div>
      </section>

      <section className="card list reco">
        <h3>Langkah latihan berikutnya</h3>
        <ol>
          {r.recommendations.map((s, i) => (
            <li key={i}>{s}</li>
          ))}
        </ol>
      </section>

      {/* ---------- Video ---------- */}
      {video && (
        <section className="card no-print">
          <h3>
            Rekaman sesi <small className="muted">({fmtBytes(video.blob.size)})</small>
          </h3>
          <video className="playback" src={video.url} controls playsInline />
          <p className="hint">Suara interviewer (TTS sistem operasi) tidak ikut terekam; pertanyaannya tampil sebagai subtitle di video.</p>
        </section>
      )}

      {/* ---------- Per pertanyaan ---------- */}
      <section>
        <h3 className="section-title">Analisis per pertanyaan</h3>
        {r.perAnswer.length === 0 && <p className="muted">Tidak ada jawaban yang terekam pada sesi ini.</p>}
        {r.perAnswer.map((p, i) => {
          const qa = session.qa[i];
          const isOpen = open === i;
          return (
            <div key={i} className={`card qa ${isOpen ? 'open' : ''}`}>
              <button className="qa-head" onClick={() => setOpen(isOpen ? null : i)}>
                <span className="qa-num">Q{i + 1}</span>
                <span className="qa-q">
                  {p.questionType && <span className="tag qtype">{QUESTION_TYPE_LABEL[p.questionType][lang]}</span>} {p.question}
                </span>
                <ScorePill score={p.score} className="qa-score" />
              </button>
              {isOpen && (
                <div className="qa-body">
                  <div className="qa-answer">
                    <small className="muted">
                      Jawaban Anda{qa ? ` · ${qa.wordCount} kata${qa.wpm ? ` · ${qa.wpm} wpm` : ''}${qa.fillers.total ? ` · ${qa.fillers.total} filler` : ''}` : ''}
                    </small>
                    <p>
                      {splitByFillers(p.answer, lang).map((seg, k) =>
                        seg.filler ? (
                          <mark key={k} title="filler word">
                            {seg.text}
                          </mark>
                        ) : (
                          <span key={k}>{seg.text}</span>
                        ),
                      )}
                    </p>
                  </div>
                  <div className="star-row">
                    {p.framework ? (
                      <>
                        <span className="muted small">{FRAMEWORK_NAME[p.framework.id][lang]}:</span>
                        {p.framework.items.map((it) => (
                          <span key={it.key} className={`star ${it.ok ? 'on' : ''}`}>
                            {it.ok ? '✓' : '✗'} {it.label}
                          </span>
                        ))}
                      </>
                    ) : (
                      (['situation', 'task', 'action', 'result'] as const).map((k) => (
                        <span key={k} className={`star ${p.star[k] ? 'on' : ''}`}>
                          {p.star[k] ? '✓' : '✗'} {k[0].toUpperCase() + k.slice(1)}
                        </span>
                      ))
                    )}
                    <span className="muted small">{p.source === 'llm' ? 'dinilai LLM lokal' : 'dinilai heuristik'}</span>
                  </div>
                  {p.indicators && (
                    <div className="mini-indicators">
                      {p.bars && (
                        <span className="chip on">
                          BARS {p.bars}/5 · {BARS_LABEL[p.bars][lang]}
                        </span>
                      )}
                      <span className="chip">Relevansi {p.indicators.relevance}</span>
                      <span className="chip">Spesifisitas {p.indicators.specificity}</span>
                      <span className="chip" title={`"saya" ×${p.indicators.iCount} · "kami" ×${p.indicators.weCount}`}>
                        Kepemilikan {p.indicators.ownership}
                      </span>
                      <span className="chip">{p.indicators.clarity >= 100 ? '✓ Langsung ke inti' : '✗ Belum langsung ke inti'}</span>
                      <span className="chip">{p.indicators.reflection ? '✓ Ada refleksi' : '✗ Tanpa refleksi'}</span>
                    </div>
                  )}
                  <div className="two-col tight">
                    <div className="list good">
                      <h4>Yang sudah baik</h4>
                      <ul>
                        {p.strengths.length ? p.strengths.map((s, k) => <li key={k}>{s}</li>) : <li className="muted">Belum terlihat — coba tambahkan contoh konkret di latihan berikutnya.</li>}
                      </ul>
                    </div>
                    <div className="list bad">
                      <h4>Yang bisa diasah</h4>
                      <ul>
                        {p.weaknesses.map((s, k) => (
                          <li key={k}>{s}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                  <div className="improved">
                    <h4>Contoh jawaban yang lebih baik ({p.framework ? FRAMEWORK_NAME[p.framework.id][lang].split(' (')[0].split(':')[0] : 'STAR'})</h4>
                    <p>{p.improvedAnswer}</p>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </section>
    </main>
  );
}

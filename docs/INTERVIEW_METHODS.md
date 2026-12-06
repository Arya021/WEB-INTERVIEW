# Analisis Metode Wawancara & Indikator Penilaian

Dokumen ini menjelaskan **mengapa** evaluasi tidak lagi hanya memakai STAR, metode apa yang ditambahkan, dan bagaimana setiap indikator dihitung di kode (`src/lib/analysis/indicators.ts`, `src/lib/analysis/evaluation.ts`).

## 1. Masalah pada versi sebelumnya

Versi lama menilai **struktur** setiap jawaban dengan STAR (Situation–Task–Action–Result), termasuk untuk pertanyaan seperti *"Silakan perkenalkan diri Anda"* atau *"Mengapa Anda tertarik dengan posisi ini?"*. Jawaban yang bagus untuk pertanyaan itu memang tidak punya Situation/Task/Result, sehingga:

- skor *Struktur* turun secara tidak adil pada pertanyaan non-behavioral;
- contoh "jawaban yang lebih baik" selalu berbentuk STAR walau pertanyaannya tentang motivasi atau konsep teknis;
- tidak ada ukuran untuk hal yang paling dicari pewawancara terlatih: **relevansi**, **bukti konkret**, dan **peran pribadi**.

## 2. Perbandingan metode wawancara

| Metode | Dipakai untuk | Inti penilaian | Diterapkan sebagai |
|---|---|---|---|
| **STAR** | Pertanyaan behavioral ("ceritakan saat…") | Situasi, tugas, aksi, hasil | Bagian dari STAR-L |
| **STAR-L / CARL** (Context–Action–Result–Learning) | Behavioral, terutama level junior–mid | STAR + **refleksi/pembelajaran** | Kerangka `STARL` + indikator *Refleksi* |
| **Behavioral Event Interview (BEI)**, McClelland | Kompetensi berbasis pengalaman nyata | Bukti spesifik, **"saya" bukan "kami"**, detail perilaku | Indikator *Kepemilikan Peran* & *Spesifisitas* |
| **Situational Interview (SI)**, Latham | Pertanyaan hipotetis ("apa yang akan Anda lakukan jika…") | Analisis masalah, langkah, alasan, ukuran keberhasilan | Kerangka `SITUATIONAL` |
| **Competency/technical interview** | Pertanyaan konsep & teknis | Konsep benar, contoh penerapan, trade-off | Kerangka `TECHNICAL` |
| **PREP** (Point–Reason–Example–Point) / BLUF | Motivasi, opini, pertanyaan umum | Jawab dulu, lalu alasan & contoh | Kerangka `PREP` + indikator *Langsung ke Inti* |
| **Present–Past–Future** | "Ceritakan tentang diri Anda" | Posisi sekarang → pengalaman → tujuan | Kerangka `PPF` |
| **Structured interview + BARS** | Seluruh sesi | Skala berjangkar perilaku 1–5, konsistensi penilaian | Level BARS per jawaban, indikator *Konsistensi*, sinyal rekrutmen |

Riset seleksi personel (mis. meta-analisis Schmidt & Hunter, 1998; Sackett dkk., 2022) konsisten menunjukkan **structured interview** dengan rubrik berjangkar memiliki validitas prediktif tertinggi di antara metode wawancara. Karena itu, simulator kini meniru pola structured interview: jenis pertanyaan → kerangka yang sesuai → rubrik BARS.

## 3. Alur penilaian baru

```
Pertanyaan ──► classifyQuestion() ──► jenis: perkenalan | behavioral | situasional | teknis | motivasi | umum
                                        │
                                        ▼
                               frameworkFor(jenis): PPF | STARL | SITUATIONAL | TECHNICAL | PREP
                                        │
Jawaban ──► checkFramework() ──► cakupan kerangka (0–1) ──► skor Struktur
        └─► computeAnswerIndicators() ──► 6 indikator per jawaban
        └─► (opsional) LLM lokal: skor isi, relevansi 1–5, STAR, contoh jawaban sesuai kerangka
                                        │
                                        ▼
            summarizeIndicators() + konsistensi ──► indicatorComposite() ──► skor keseluruhan
                                        │
                                        ▼
                     barsLevel() per jawaban, hiringSignal() untuk sesi
```

Klasifikasi memakai pola kata kunci bahasa Indonesia & Inggris. Bila tidak ada yang cocok: pertanyaan pertama = perkenalan, terakhir = motivasi, lainnya = umum (PREP).

## 4. Kerangka per jenis pertanyaan

| Jenis | Kerangka | Komponen yang dicek |
|---|---|---|
| Behavioral | STAR-L | Situation, Task, Action, Result, **Learning** |
| Situasional | Klarifikasi–Langkah–Alasan–Ukuran | Klarifikasi/akar masalah, ≥ 2 langkah berurutan, alasan/trade-off, ukuran keberhasilan |
| Teknis | Konsep–Contoh–Trade-off | Definisi/konsep, contoh penerapan (atau angka), kelebihan/kekurangan |
| Motivasi / umum | PREP | Point di kalimat pertama, Reason ("karena"), Example, Point penutup |
| Perkenalan | Present–Past–Future | Status sekarang, pengalaman relevan, alasan melamar/tujuan |

## 5. Indikator baru

Semua indikator bernilai 0–100, dihitung **deterministik** (konsisten, tidak bisa dihalusinasikan model kecil). LLM hanya memperhalus *Relevansi* (60% bobot skor LLM 1–5) dan deteksi STAR.

| Indikator | Sumber metode | Cara hitung (ringkas) |
|---|---|---|
| **Relevansi** | Structured interview | Irisan kata kunci pertanyaan–jawaban + kecocokan kerangka; jawaban < 8 kata maks. 30 |
| **Spesifisitas & Bukti** | BEI | (angka×2 + rentang waktu + nama diri/alat×0,5 + penanda contoh) per 100 kata |
| **Kepemilikan Peran** | BEI | Rasio "saya/aku" vs "kami/kita/tim"; ≥ 60% "saya" = 100. Dirata-rata hanya dari pertanyaan behavioral/situasional |
| **Langsung ke Inti** | PREP / BLUF | Kalimat pertama ≤ 35 kata dan menjawab (kata kunci pertanyaan atau frasa jawaban langsung). Untuk behavioral, membuka dengan situasi juga dihitung |
| **Ringkas & Fokus** | Analisis delivery | Panjang sesuai rentang ideal per jenis (mis. behavioral 90–260 kata) − penalti kosakata berulang (MATTR < 0,6) |
| **Refleksi & Pembelajaran** | STAR-L / CARL | % jawaban behavioral yang menyebut pelajaran ("saya belajar", "ke depannya", …) |
| **Konsistensi** | Structured interview / BARS | 100 − 2,2 × simpangan baku skor antar jawaban |

### Skor keseluruhan

```
overall = isi 30% + struktur 15% + komunikasi 15% + kepercayaan diri 10% + kecocokan posisi 10% + komposit indikator 20%
komposit = relevansi 22% + spesifisitas 20% + kepemilikan 18% + kejelasan 14% + keringkasan 10% + refleksi 8% + konsistensi 8%
```

### BARS (per jawaban)

| Level | Skor | Label |
|---|---|---|
| 5 | ≥ 85 | Luar biasa |
| 4 | 70–84 | Di atas harapan |
| 3 | 55–69 | Memenuhi harapan |
| 2 | 40–54 | Di bawah harapan |
| 1 | < 40 | Tidak memadai |

### Sinyal rekrutmen (simulasi)

Dari skor keseluruhan (dikurangi 6 poin bila relevansi < 45 atau konsistensi < 40): ≥ 82 *Sangat direkomendasikan*, ≥ 70 *Direkomendasikan*, ≥ 58 *Borderline*, ≥ 45 *Belum direkomendasikan*, sisanya *Tidak direkomendasikan*. Ini latihan, **bukan** keputusan rekrutmen sungguhan.

## 6. Keterbatasan

- Heuristik berbasis kata kunci bisa keliru pada kalimat tidak baku atau transkrip yang salah dengar; karena itu STT kini memakai Whisper Small dan pembersih halusinasi.
- Web Speech sering menghapus huruf kapital, sehingga hitungan nama alat/proyek (bagian dari *Spesifisitas*) bisa lebih rendah.
- Relevansi leksikal tidak memahami sinonim; bila LLM lokal aktif, nilainya diperhalus dengan penilaian LLM.

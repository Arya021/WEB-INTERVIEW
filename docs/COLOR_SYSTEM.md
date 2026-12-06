# YAKIN — Sistem Warna UI

> **"Latihan Berani, Interview Lebih Yakin."**
> Karakter: percaya diri · suportif (bukan menghakimi) · modern · ramah · menenangkan rasa gugup.

Token siap pakai: [`src/styles/tokens.css`](../src/styles/tokens.css). Semua skala dibuat di ruang warna **OKLCH**, sehingga langkah terang–gelapnya rata secara persepsi. Warna logo diletakkan tepat di langkah yang lightness-nya paling dekat. Semua rasio kontras di dokumen ini **dihitung** dengan rumus WCAG 2.1, bukan diperkirakan.

---

## 1. Design tokens

### 1.1 Warna inti dari logo

| Peran | Token | Hex | Catatan |
|---|---|---|---|
| Primary dark (brand) | `--navy-900` | `#0B1E4A` | Wordmark. Dipakai untuk teks utama, header, dan latar dark mode |
| Gradien AI 1 | `--cyan-400` | `#25B9FA` | Awal gradien |
| Gradien AI 2 | `--blue-500` | `#338BF8` | |
| Gradien AI 3 | `--indigo-500` | `#5469F7` | |
| Gradien AI 4 | `--purple-500` | `#A06BF9` | Akhir gradien |
| Aksen bintang AI | `--violet-500` | `#7271F8` | Ikon/penanda "ini AI" |
| Background | `--color-bg` | `#FEFEFE` | |

### 1.2 Token semantik (yang dipakai komponen)

| Token | Light | Dark | Fungsi |
|---|---|---|---|
| `--color-bg` | `#FEFEFE` | `#030F32` (navy-950) | Latar halaman |
| `--color-surface` | `#FFFFFF` | `#0B1E4A` (navy-900) | Kartu, panel |
| `--color-surface-subtle` | `#F3F7FF` (navy-50) | `#1A2E59` (navy-800) | Section, input, track |
| `--color-surface-raised` | `#FFFFFF` | `#1A2E59` | Modal, popover |
| `--color-surface-ai` | `#F5F6FF` (violet-50) | `#192A62` | Latar konten dari AI |
| `--color-surface-inverse` | `#0B1E4A` | `#F3F7FF` | Tooltip, toast |
| `--color-border-subtle` | `#E4EDFF` | `#1A2E59` | Pemisah halus |
| `--color-border` | `#CED9EF` | `#283C65` | Garis kartu (dekoratif) |
| `--color-border-strong` | `#8292B2` | `#5C6F93` | Input, tombol outline (≥ 3:1) |
| `--color-text` | `#0B1E4A` | `#F3F7FF` | Teks utama |
| `--color-text-secondary` | `#3F5279` | `#AEBBD5` | Deskripsi, label |
| `--color-text-tertiary` | `#5C6F93` | `#8D9CBB`² | Caption, metadata (min. 4.5:1 di semua surface) |
| `--color-text-disabled` | `#AEBBD5` | `#3F5279` | Elemen nonaktif |
| `--color-primary` | `#1B6CCD` (blue-600) | `#63A6FE` (blue-400) | Aksi utama solid |
| `--color-primary-hover` | `#0152A7` | `#99C4FD` | |
| `--color-primary-subtle` | `#F2F7FF` | `#112F66` | Hover ghost, chip terpilih |
| `--color-primary-text` | `#0152A7` | `#99C4FD` | Link |
| `--color-secondary` | `#0B1E4A` | `#F3F7FF` | Tombol sekunder, teks tegas |
| `--color-accent` | `#7271F8` | `#9399FD` | Ikon/sparkle AI |
| `--color-accent-text` | `#4742AE` | `#B4BBFD` | Label teks bernuansa AI |
| `--color-focus-ring` | `#338BF8` | `#99C4FD` | Outline fokus keyboard |

² Bukan navy-400 `#8292B2`: nilai itu lulus di atas surface (5.16:1) tetapi hanya 4.25:1 di atas surface-subtle `#1A2E59`. Ini ditemukan lewat audit otomatis di halaman Hasil.

> **Primary ≠ #338BF8.** Biru logo hanya mencapai **3.39:1** dengan teks putih. Karena itu tombol solid memakai **blue-600 `#1B6CCD` (5.16:1)**, sedangkan #338BF8 dipakai untuk fokus, ikon, dan gradien.

### 1.3 Skala tint–shade 50–900

★ = warna asli logo.

| Step | Navy | Blue | Violet (bintang) | Purple |
|---|---|---|---|---|
| 50 | `#F3F7FF` | `#F2F7FF` | `#F5F6FF` | `#F8F5FF` |
| 100 | `#E4EDFF` | `#E2EEFF` | `#E9EBFE` | `#EFE9FF` |
| 200 | `#CED9EF` | `#C4DDFE` | `#D3D8FE` | `#DFD3FE` |
| 300 | `#AEBBD5` | `#99C4FD` | `#B4BBFD` | `#C9B2FE` |
| 400 | `#8292B2` | `#63A6FE` | `#9399FD` | `#B28AFF` |
| 500 | `#5C6F93` | ★`#338BF8` | ★`#7271F8` | ★`#A06BF9` |
| 600 | `#3F5279` | `#1B6CCD` | `#5D5BD4` | `#7E4DCA` |
| 700 | `#283C65` | `#0152A7` | `#4742AE` | `#6336A5` |
| 800 | `#1A2E59` | `#023E7F` | `#342D8C` | `#4C2185` |
| 900 | ★`#0B1E4A` | `#00295B` | `#23186C` | `#360A67` |
| 950 | `#030F32` | — | — | — |

Skala pendukung, lengkapnya ada di `tokens.css`:
- **Cyan**: ★400 `#25B9FA`, 300 `#71CDFF`, 600 `#0178A6`
- **Indigo**: ★500 `#5469F7`, 400 `#869EFC`, 600 `#4A5CE1`

Aturan baca skala:
- **50–100** untuk latar lembut.
- **200–300** untuk border dan dekorasi.
- **400–500** untuk ikon dan isian.
- **600–900** untuk teks dan aksi di latar terang.

---

## 2. Warna semantik

Hue dipilih agar satu keluarga dengan palet dingin brand:
- **Success** condong ke teal, dekat dengan cyan.
- **Error** memakai **rose/coral lembut**, bukan merah alarm.

| Semantik | Ikon/isian | Teks | Latar lembut | Border | Solid (teks putih) |
|---|---|---|---|---|---|
| **Success** | `#0F8265` (600) | `#06654D` (700) | `#ECFBF5` | `#BDE5D6` | `#0F8265` |
| **Warning** | `#B97A05` (500)¹ | `#754B01` (700) | `#FFF5E9` | `#FDD39D` | `#F2A93B` + teks navy |
| **Error (lembut)** | `#E8697A` (400) | `#8F2E3F` (700) | `#FFF4F4` | `#FFCCCF` | `#B14555` (hanya aksi hapus) |
| **Info** | `#338BF8` (500) | `#0152A7` (700) | `#F2F7FF` | `#C4DDFE` | `#1B6CCD` |

¹ Ikon warning **tidak boleh** memakai `#F2A93B` di atas putih karena kontrasnya hanya 2.00:1. Gunakan `--color-warning-icon`.

### Error yang tidak menambah cemas

Ini latihan, bukan ujian. Aturannya:

- **Jangan** pakai latar merah penuh untuk feedback jawaban. Gunakan latar `error-subtle #FFF4F4`, border `#FFCCCF`, dan ikon `#E8697A`.
- Feedback jawaban yang lemah ditampilkan dengan **warning/amber** ("Perlu diasah"), bukan error. **Error dipakai untuk kegagalan sistem** (mic terputus, gagal menyimpan) dan **tidak pernah untuk menilai orang**.
- Skala warna skor:

  | Skor | Warna | Label |
  |---|---|---|
  | ≥ 80 | success | "Sangat baik" |
  | 60–79 | blue | "Sudah baik" |
  | 40–59 | warning | "Perlu diasah" |
  | < 40 | error-lembut | "Ayo latihan lagi" |

- Selalu pasangkan warna dengan ikon dan teks, sehingga informasi tidak hanya bergantung pada warna (WCAG 1.4.1).

---

## 3. Aturan gradien

Tiga varian:

| Token | Isi | Dipakai untuk |
|---|---|---|
| `--gradient-brand` | `#25B9FA → #338BF8 → #5469F7 → #A06BF9`, 170° | Logo, ilustrasi, avatar AI, angka skor besar **di dark mode**, progress dark |
| `--gradient-cta` | `#1B6CCD → #4A5CE1 → #7E4DCA` | CTA utama & teks gradien **di latar terang**. Teks putih ≥ **5.16:1** di setiap titik |
| `--gradient-cta-dark` | `#71CDFF → #63A6FE → #869EFC → #B28AFF` | CTA di dark mode. Teks **navy-950** ≥ **7.13:1** |

### ✅ Kapan dipakai (maksimal **1 elemen gradien dominan per layar**)
1. **CTA utama**: satu tombol per layar, misalnya "Mulai Interview" atau "Latihan Lagi".
2. **Elemen AI**: avatar interviewer, ikon sparkle ✦, border tipis 2px pada pesan/kartu AI, glow saat AI berbicara.
3. **Skor & progress**: angka skor keseluruhan (teks gradien) dan fill progress bar.
4. **Momen pencapaian**: badge yang baru terbuka, konfeti, dan skor tertinggi baru.

### ❌ Kapan TIDAK dipakai
- Teks paragraf, label, atau teks kecil di bawah 24px. Selalu pakai warna solid.
- Tombol sekunder/ghost, link, dan elemen navigasi.
- Latar halaman penuh atau latar kartu berisi banyak teks. Gunakan `--gradient-ai-soft` bila perlu nuansa AI.
- Status semantik (success/warning/error). Gradien tidak membawa arti status.
- Lebih dari satu CTA bergradien di satu layar, karena hierarki aksi jadi hilang.
- **`--gradient-brand` dengan teks putih**, di mode mana pun (gagal kontras, lihat §6).

---

## 4. Pemetaan ke komponen

| Komponen | Light | Dark |
|---|---|---|
| **Tombol primary (CTA)** | bg `--gradient-cta`, teks `#FFFFFF`, hover: brightness 1.08 + shadow violet-100 | bg `--gradient-cta-dark`, teks `#030F32` |
| **Tombol primary (solid, non-hero)** | bg `#1B6CCD`, hover `#0152A7`, teks putih | bg `#63A6FE`, hover `#99C4FD`, teks `#030F32` |
| **Tombol secondary** | bg `#FFFFFF`, border `#8292B2`, teks `#0B1E4A`; hover bg `#F3F7FF` | bg transparan, border `#5C6F93`, teks `#F3F7FF`; hover bg `#1A2E59` |
| **Tombol ghost** | teks `#0152A7`, hover bg `#F2F7FF` | teks `#99C4FD`, hover bg `#112F66` |
| **Kartu pertanyaan interview** | bg `#FFFFFF`, border `#CED9EF`, **aksen kiri 4px `--gradient-brand`** (dekoratif), meta "Pertanyaan 2/5 · Behavioral" `#4742AE`, teks pertanyaan `#0B1E4A` 20–24px | bg `#0B1E4A`, border `#283C65`, meta `#B4BBFD`, teks `#F3F7FF` |
| **Indikator rekaman** | titik `#D45C6D` berdenyut + label "REC 02:14" putih di pill navy-900 (overlay video) | titik `#FDA5AC`, pill `#0B1E4A` |
| **Mic sedang mendengar** | ring `#25B9FA` pada tile kandidat; bar level cyan-400 → blue-500 | sama (cyan 8.4:1 vs navy-950) |
| **AI sedang berbicara** | glow `--shadow-glow-ai` + border `--gradient-brand` pada tile avatar | sama |
| **Kartu skor keseluruhan** | bg `--gradient-ai-soft`, angka skor 56px teks `--gradient-cta`, label band (mis. "Sudah baik") pakai warna semantik | bg `#0B1E4A`, angka `--gradient-brand` |
| **Kartu feedback AI** | bg `#F5F6FF`, border-left 3px `#7271F8`, ikon ✦ `#7271F8`, judul `#0B1E4A`; "Yang sudah baik" → success-subtle; "Yang bisa diasah" → **warning-subtle** (bukan error) | bg `#192A62`, ikon `#9399FD`, teks `#F3F7FF` |
| **Progress bar** | track `#E4EDFF`, fill `--gradient-cta` (4.38–4.70:1 vs track), label % `#3F5279` | track `#1A2E59`, fill `--gradient-brand` |
| **Chat bubble AI** | bg `#F5F6FF`, teks `#0B1E4A`, avatar bulat `--gradient-brand` dengan ✦ putih | bg `#192A62`, teks `#F3F7FF` |
| **Chat bubble user** | bg `#0B1E4A`, teks `#FFFFFF` (16.17:1) | bg `#63A6FE`, teks `#030F32` (7.53:1) |
| **Badge pencapaian, terbuka** | lingkaran `--gradient-brand` + ikon putih ≥ 24px (grafis), nama badge `#0B1E4A` di bawah | sama, nama `#F3F7FF` |
| **Badge pencapaian, terkunci** | bg `#F3F7FF`, ikon `#AEBBD5`, teks `#5C6F93` | bg `#1A2E59`, ikon `#3F5279` |
| **Chip/tag kecil** (mis. "Behavioral") | bg `#F8F5FF`, teks `#6336A5` (7.49:1) | bg `#192A62`, teks `#B4BBFD` |
| **Empty state** | ilustrasi garis navy-300 + satu sparkle `#7271F8`, judul `#0B1E4A`, deskripsi `#3F5279`, satu CTA solid primary | ilustrasi navy-600 + sparkle `#9399FD` |
| **Input** | bg `#FFFFFF`, border `#8292B2`, fokus ring 3px `#338BF8` | bg `#1A2E59`, border `#5C6F93`, fokus `#99C4FD` |

---

## 5. Dark mode

Dasar surface **navy `#0B1E4A`**. Latar halaman satu tingkat lebih gelap (**navy-950 `#030F32`**) sehingga kartu "mengambang" tanpa perlu bayangan berat.

Penyesuaian dari light mode:
- **Elevasi dengan warna, bukan bayangan**: bg `#030F32` → surface `#0B1E4A` → raised `#1A2E59`.
- **Primary naik ke langkah terang**: blue-400 `#63A6FE` dengan teks gelap `#030F32`. Teks putih di atas biru terang akan gagal kontras.
- **Gradien CTA diganti `--gradient-cta-dark`** (cyan-300 → purple-400) dengan teks navy-950.
- **`--gradient-brand` boleh tampil apa adanya** untuk grafis dan angka besar. Seluruh stop ≥ 3:1 terhadap navy-900 (cyan 7.24, blue 4.77, indigo 3.65, purple 4.59).
- **Latar semantik lembut** = warna semantik 14–16% di atas navy-900. Teksnya memakai step 200–300.
- **Error tetap lembut**: ikon `#FDA5AC`, teks `#FFCCCF`.
- **Teks**: putih kebiruan `#F3F7FF`, bukan putih murni, untuk mengurangi silau.
- Halaman **Sesi Interview** sebaiknya **selalu gelap** (nuansa studio/video call), apa pun preferensi tema.

---

## 6. Audit kontras WCAG 2.1 AA

Ambang yang dipakai:
- **4.5:1** untuk teks normal.
- **3:1** untuk teks besar (≥ 24px, atau ≥ 18.66px bold).
- **3:1** untuk komponen UI dan grafis (1.4.11).
- Elemen nonaktif dan border dekoratif dikecualikan oleh WCAG.

### Light mode

| Kombinasi | Rasio | Status |
|---|---|---|
| Teks utama `#0B1E4A` / bg `#FEFEFE` | 16.03 | ✅ |
| Teks utama / surface-subtle `#F3F7FF` | 15.06 | ✅ |
| Teks sekunder `#3F5279` / bg | 7.73 | ✅ |
| Teks tersier `#5C6F93` / putih · surface-subtle · surface-ai | 5.06 · 4.71 · 4.70 | ✅ |
| Link `#0152A7` / putih | 7.59 | ✅ |
| Putih / primary `#1B6CCD` | 5.16 | ✅ |
| Putih / primary hover `#0152A7` | 7.59 | ✅ |
| Label ghost `#0152A7` / hover `#F2F7FF` | 7.06 | ✅ |
| Border input `#8292B2` / putih | 3.13 | ✅ (UI) |
| Focus ring `#338BF8` / putih | 3.39 | ✅ (UI) |
| Label AI `#4742AE` / `#F5F6FF` | 7.34 | ✅ |
| Ikon AI `#7271F8` / putih | 3.87 | ✅ (UI) |
| Success `#06654D` / `#ECFBF5` | 6.61 | ✅ |
| Warning `#754B01` / `#FFF5E9` | 7.05 | ✅ |
| Error `#8F2E3F` / `#FFF4F4` | 7.41 | ✅ |
| Info `#0152A7` / `#F2F7FF` | 7.06 | ✅ |
| Ikon success `#0F8265` / putih | 4.77 | ✅ (UI) |
| Ikon error `#E8697A` / putih | 3.12 | ✅ (UI, tipis) |
| Putih / tombol hapus `#B14555` | 5.45 | ✅ |
| Navy / warning solid `#F2A93B` | 8.09 | ✅ |
| Putih / bubble user `#0B1E4A` | 16.17 | ✅ |
| Progress fill `#1B6CCD` / track `#E4EDFF` | 4.38 | ✅ (UI) |
| Titik REC `#D45C6D` / overlay navy | 4.27 | ✅ (UI) |
| Putih / gradien CTA (blue-600 · indigo-600 · purple-600) | 5.16 · 5.37 · 5.52 | ✅ |
| Chip `#6336A5` / `#F8F5FF` | 7.49 | ✅ |
| Teks disabled `#AEBBD5` / putih | 1.93 | ➖ dikecualikan |
| Border kartu `#CED9EF` / putih | 1.42 | ➖ dekoratif |
| **Ikon warning `#F2A93B` / putih** | **2.00** | ❌ → pakai **`#B97A05` (3.59)**. Untuk teks pakai `#966200` (5.19) / `#754B01` (7.05) |
| **Putih / cyan `#25B9FA`** | **2.23** | ❌ → pakai `--gradient-cta`, atau teks navy (7.24) |
| **Putih / blue `#338BF8`** | **3.39** | ❌ untuk teks normal → `#1B6CCD` (5.16) |
| **Putih / indigo `#5469F7`** | **4.43** | ❌ (tipis) → `#4A5CE1` (5.37) |
| **Putih / purple `#A06BF9`** | **3.52** | ❌ → `#7E4DCA` (5.52) |
| **Teks gradien brand / putih**, bagian cyan | **2.23** | ❌ bahkan untuk teks besar → pakai `--gradient-cta` |
| Gradien brand (blue/indigo/purple) sebagai teks besar / putih | 3.39 / 4.43 / 3.52 | ✅ hanya ≥ 24px |

### Dark mode

| Kombinasi | Rasio | Status |
|---|---|---|
| Teks `#F3F7FF` / bg `#030F32` | 17.49 | ✅ |
| Teks / surface `#0B1E4A` | 15.06 | ✅ |
| Teks / raised `#1A2E59` | 12.39 | ✅ |
| Sekunder `#AEBBD5` / raised | 6.88 | ✅ |
| Tersier `#8D9CBB` / surface · surface-subtle · surface-ai | 5.86 · 4.82 · 4.91 | ✅ |
| Link `#99C4FD` / surface | 8.98 | ✅ |
| `#030F32` / primary `#63A6FE` | 7.53 | ✅ |
| Border input `#5C6F93` / surface | 3.20 | ✅ (UI) |
| Label AI `#B4BBFD` / `#192A62` | 7.40 | ✅ |
| Success / warning / error / info teks pada latar lembut | 7.45 / 9.16 / 9.43 / 7.19 | ✅ |
| `#030F32` / tombol hapus `#E8697A` | 6.02 | ✅ |
| `#030F32` / gradien CTA dark (4 stop) | 10.62 · 7.53 · 7.43 · 7.13 | ✅ |
| Gradien brand sebagai teks besar / navy-900 | 7.24 · 4.77 · 3.65 · 4.59 | ✅ (besar saja) |
| Progress cyan `#25B9FA` / track `#1A2E59` | 5.95 | ✅ (UI) |
| Teks disabled `#3F5279` / surface | 2.07 | ➖ dikecualikan |
| **Putih / gradien brand** (cyan · blue · indigo · purple) | **2.23 · 3.39 · 4.43 · 3.52** | ❌ → `--gradient-cta-dark` + teks `#030F32` |

**Ringkasan:** semua token semantik lulus AA. Yang gagal hanya pemakaian **langsung** warna logo sebagai latar teks putih, sebagai teks kecil, atau ikon warning terang di atas putih. Ketiganya sudah punya pengganti di token.

---

## 7. Rasio penggunaan warna

Rasio dasar **60 – 30 – 10 (+ maks. 5% semantik)**:

| Porsi | Warna | Contoh |
|---|---|---|
| **60%** netral terang | `#FEFEFE`, `#FFFFFF`, navy-50 | Latar, kartu, ruang kosong yang menenangkan |
| **30%** navy | navy-900/600/200 | Teks, heading, navbar, border, tombol sekunder |
| **10%** brand | blue-600, gradien, violet | 1 CTA, elemen AI, skor, progress |
| **≤ 5%** semantik | success/warning/error | Hanya di area feedback |

### Home
- **60%**: latar `#FEFEFE`, hero putih dengan blob `--gradient-ai-soft` di pojok, kartu fitur putih ber-border `#CED9EF`.
- **30%**: headline navy-900 "Latihan Berani, Interview Lebih Yakin.", sub-teks navy-600, navbar navy, kartu riwayat dengan teks navy.
- **10%**: **satu** tombol "Mulai Latihan" `--gradient-cta`, sparkle ✦ violet di headline, progress mingguan bergradien.
- Semantik: hanya chip skor riwayat ("78 · Sudah baik" warna blue).

### Sesi Interview (selalu dark)
- **60%** navy gelap: stage `#030F32`, tile video & avatar `#0B1E4A`.
- **30%** netral/navy terang: caption `#F3F7FF` di atas pill navy, panel transkrip `#1A2E59`, kontrol bulat navy-800.
- **10%** brand: glow gradien saat AI bicara, ring cyan saat mendengar, tombol "Selesai menjawab" `--gradient-cta-dark`, progress "Pertanyaan 2/5".
- Semantik: titik REC rose `#FDA5AC`, tombol akhiri `#E8697A` dengan teks navy.

### Hasil / Feedback
- **60%**: latar `#FEFEFE`, kartu putih per pertanyaan.
- **30%**: teks navy, header ringkasan, tabel indikator.
- **10%**: kartu skor dengan angka `--gradient-cta` dan latar `--gradient-ai-soft`, badge pencapaian bergradien bila ada, CTA "Latihan Lagi".
- **≤ 5%** semantik: kartu "Yang sudah baik" (success-subtle) dan "Yang bisa diasah" (warning-subtle). Error-subtle hanya untuk pesan sistem. Urutkan **kekuatan dulu, baru perbaikan**, agar nadanya suportif.

---

## 8. Verifikasi di aplikasi

Selain tabel di atas, setiap layar diaudit otomatis di browser. Setiap elemen teks yang terlihat dicek terhadap latar efektifnya (termasuk lapisan semi-transparan) dengan ambang 4.5:1, atau 3:1 untuk teks besar.

| Layar | Light | Dark |
|---|---|---|
| Home | 76 teks, 0 gagal | 79 teks, 0 gagal¹ |
| Lobby & Sesi Interview (selalu gelap) | — | 21 + 22 teks, 0 gagal |
| Hasil | 107 teks, 0 gagal | 122 teks, 0 gagal¹ |
| Progres (dashboard + badge) | 43 teks, 0 gagal · empty state 8, 0 gagal | 43 teks, 0 gagal |

¹ Setelah dua perbaikan:
- Teks di kartu gaya terpilih dinaikkan ke text-secondary.
- Token `text-tertiary` gelap diganti `#8D9CBB`.

Teks di atas `--gradient-ai-soft` dihitung terhadap stop terburuknya: teks tersier minimal 4.70:1.

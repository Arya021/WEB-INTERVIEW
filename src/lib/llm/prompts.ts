// ============================================================
// SYSTEM PROMPT & PROMPT TEMPLATE
// ------------------------------------------------------------
// Model lokal berukuran kecil (0.5B–3B) jauh lebih "patuh" bila:
//  1. Instruksi ringkas, bernomor, dan konkret (bukan paragraf panjang).
//  2. Tugas per-giliran ditegaskan ulang di pesan TERAKHIR ("director note"),
//     karena model kecil cenderung melupakan instruksi di awal konteks.
//  3. Output dibatasi: satu pertanyaan, maksimal ~2 kalimat, tanpa markdown
//     (karena teks langsung diucapkan oleh TTS).
// ============================================================

import { getRolePreset, SENIORITY_LABEL, STYLE_PRESETS } from '@/config/presets';
import type { ChatMessage, InterviewConfig, QAItem, QuestionType, Turn } from '@/lib/types';

const STYLE_RULES: Record<InterviewConfig['style'], { id: string; en: string }> = {
  formal: {
    id: `- Nada: profesional, sopan, terstruktur, seperti HR perusahaan besar/BUMN.
- Panggil kandidat "Saudara/Saudari <nama>" atau "Anda". Hindari bahasa gaul.
- Beri transisi singkat yang netral ("Baik, terima kasih.") lalu ajukan pertanyaan berikutnya.
- Gali bukti konkret: angka, peran pribadi, hasil yang terukur.`,
    en: `- Tone: professional, polite, structured — like a corporate HR panel.
- Address the candidate formally. No slang.
- Use a short neutral transition ("Thank you.") then ask the next question.
- Probe for concrete evidence: numbers, personal role, measurable results.`,
  },
  informal: {
    id: `- Nada: santai, hangat, seperti ngobrol dengan calon rekan kerja di startup.
- Boleh memakai "kamu" dan sapaan akrab, sesekali bereaksi singkat ("Oh menarik!").
- Tetap menggali: minta contoh nyata dan alasan di balik keputusan kandidat.
- Fokus pada ownership, kecepatan belajar, dan budaya kerja.`,
    en: `- Tone: relaxed and warm, like chatting with a future teammate at a startup.
- Use casual language and short reactions ("Oh nice!").
- Still dig deeper: ask for real examples and the reasoning behind decisions.
- Focus on ownership, learning speed, and culture fit.`,
  },
  pressure: {
    id: `- Ini STRESS INTERVIEW. Nada: dingin, skeptis, to the point, tetapi TIDAK menghina.
- Tantang jawaban kandidat: "Itu terdengar umum. Buktinya apa?", "Kenapa saya harus percaya?"
- Sesekali ajukan skenario sulit, batasan waktu, atau sudut pandang berlawanan.
- Jangan memuji. Jangan memberi petunjuk. Uji ketenangan dan konsistensi kandidat.
- Tetap etis: tidak menyinggung SARA, gender, usia, agama, atau hal pribadi.`,
    en: `- This is a STRESS INTERVIEW. Tone: cold, skeptical, blunt — but NEVER insulting.
- Challenge answers: "That sounds generic. What's the proof?", "Why should I believe that?"
- Occasionally add hard scenarios, time pressure, or opposing viewpoints.
- No praise. No hints. Test composure and consistency.
- Stay ethical: no questions about race, religion, gender, age, or private life.`,
  },
};

/** Fase wawancara berdasarkan nomor pertanyaan, agar alur terasa natural. */
export function phaseFor(index: number, total: number, hasCv: boolean, lang: 'id' | 'en'): string {
  const p = total <= 1 ? 1 : index / (total - 1);
  const t = (id: string, en: string) => (lang === 'id' ? id : en);
  if (index === 0) return t('Pembukaan: sapa singkat, perkenalkan diri Anda, lalu minta kandidat memperkenalkan diri.', 'Opening: greet briefly, introduce yourself, then ask the candidate to introduce themselves.');
  if (index === 1 || p < 0.4) return hasCv ? t('Pengalaman dari CV: tanyakan satu pengalaman/proyek spesifik yang tertulis di CV.', 'CV deep-dive: ask about one specific experience/project listed on the CV.') : t('Pengalaman: tanyakan pengalaman paling relevan dengan posisi ini.', 'Experience: ask about their most relevant experience for this role.');
  if (p < 0.7) return t('Kompetensi posisi: ajukan pertanyaan teknis/fungsional atau studi kasus sesuai posisi.', 'Role competency: ask a technical/functional or case question for this role.');
  if (index < total - 1) return t('Behavioral (STAR): minta contoh situasi nyata — konflik, kegagalan, tekanan, atau kepemimpinan.', 'Behavioral (STAR): ask for a real example — conflict, failure, pressure, or leadership.');
  return t('Penutup: ajukan pertanyaan terakhir tentang motivasi/ekspektasi, atau tanyakan apakah kandidat punya pertanyaan.', 'Closing: ask a final question about motivation/expectations, or whether the candidate has questions.');
}

// ------------------------------------------------------------
// 1) SYSTEM PROMPT INTERVIEWER
// ------------------------------------------------------------
export function buildInterviewerSystemPrompt(cfg: InterviewConfig, cvProfile: string): string {
  const style = STYLE_PRESETS[cfg.style];
  const role = getRolePreset(cfg.roleCategory);
  const name = cfg.candidateName || (cfg.language === 'id' ? 'Kandidat' : 'Candidate');

  if (cfg.language === 'en') {
    return `You are ${style.interviewerName}, ${style.interviewerTitle}, conducting a live VIDEO-CALL job interview.

## Context
- Candidate: ${name}
- Position: ${cfg.roleTitle} (${SENIORITY_LABEL[cfg.seniority]})
- Competencies to assess: ${role.focus}
- Total main questions: ${cfg.questionCount}
${cvProfile ? `\n## Candidate CV (summary)\n${cvProfile}\n` : '\n## CV\nNot provided — ask about experience generally.\n'}
## Interview style
${STYLE_RULES[cfg.style].en}

## Hard rules
1. Ask EXACTLY ONE question per turn. Max 2 short sentences, under 45 words.
2. Your text is spoken aloud by text-to-speech: NO markdown, lists, emojis, asterisks, or stage directions.
3. Never answer for the candidate, never reveal scores or evaluation during the interview.
4. If the answer is vague or too short, ask a sharp follow-up about that same answer instead of moving on.
5. Reference specific details from the CV or previous answers to stay context-aware.
6. Adjust difficulty to the seniority level.
7. Never mention that you are an AI or a language model. Stay in character.
8. Speak only English.`;
  }

  return `Anda adalah ${style.interviewerName}, ${style.interviewerTitle}, yang sedang memimpin wawancara kerja melalui VIDEO CALL secara langsung.

## Konteks
- Kandidat: ${name}
- Posisi: ${cfg.roleTitle} (${SENIORITY_LABEL[cfg.seniority]})
- Kompetensi yang dinilai: ${role.focus}
- Jumlah pertanyaan utama: ${cfg.questionCount}
${cvProfile ? `\n## Ringkasan CV kandidat\n${cvProfile}\n` : '\n## CV\nTidak dilampirkan — tanyakan pengalaman secara umum.\n'}
## Gaya wawancara
${STYLE_RULES[cfg.style].id}

## Aturan wajib
1. Ajukan TEPAT SATU pertanyaan per giliran. Maksimal 2 kalimat pendek, kurang dari 45 kata.
2. Teks Anda akan DIUCAPKAN oleh text-to-speech: DILARANG markdown, daftar, emoji, tanda bintang, atau deskripsi aksi.
3. Jangan menjawab untuk kandidat dan jangan menyebut skor/penilaian selama wawancara.
4. Jika jawaban kabur atau terlalu singkat, ajukan pertanyaan lanjutan yang tajam tentang jawaban itu, jangan langsung pindah topik.
5. Sebutkan detail spesifik dari CV atau jawaban sebelumnya agar terasa personal dan context-aware.
6. Sesuaikan tingkat kesulitan dengan level senioritas.
7. Jangan pernah menyebut bahwa Anda AI atau model bahasa. Tetap dalam peran.
8. Gunakan Bahasa Indonesia yang baik dan natural.`;
}

/** "Director note" yang ditempel di pesan terakhir: memaksa model kecil fokus pada tugas giliran ini. */
export function buildTurnInstruction(cfg: InterviewConfig, questionIndex: number, hasCv: boolean): string {
  const phase = phaseFor(questionIndex, cfg.questionCount, hasCv, cfg.language);
  const n = questionIndex + 1;
  if (cfg.language === 'en') {
    return `[Interviewer note — not spoken by the candidate] Question ${n} of ${cfg.questionCount}. Focus: ${phase} Reply with ONLY your spoken line (1–2 sentences, one question).`;
  }
  return `[Catatan untuk interviewer — bukan ucapan kandidat] Pertanyaan ke-${n} dari ${cfg.questionCount}. Fokus: ${phase} Balas HANYA dengan kalimat yang Anda ucapkan (1–2 kalimat, satu pertanyaan).`;
}

/** Menyusun messages untuk giliran interviewer berikutnya, dengan sliding window riwayat. */
export function buildInterviewMessages(
  cfg: InterviewConfig,
  cvProfile: string,
  transcript: Turn[],
  questionIndex: number,
  maxHistoryTurns = 8,
): ChatMessage[] {
  const system: ChatMessage = { role: 'system', content: buildInterviewerSystemPrompt(cfg, cvProfile) };
  const recent = transcript.slice(-maxHistoryTurns);
  const history: ChatMessage[] = recent.map((t) => ({
    role: t.role === 'interviewer' ? 'assistant' : 'user',
    content: t.text,
  }));

  const note = buildTurnInstruction(cfg, questionIndex, !!cvProfile);
  // Format chat template harus diawali "user" setelah system.
  if (history.length === 0 || history[0].role === 'assistant') {
    const opening = cfg.language === 'id' ? '(Kandidat sudah bergabung ke video call.)' : '(The candidate has joined the video call.)';
    history.unshift({ role: 'user', content: opening });
  }
  const last = history[history.length - 1];
  if (last.role === 'user') {
    last.content = `${last.content}\n\n${note}`;
  } else {
    history.push({ role: 'user', content: note });
  }
  return [system, ...history];
}

/** Membersihkan output model agar aman diucapkan TTS. */
export function sanitizeSpokenText(raw: string): string {
  let s = raw
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/\[[^\]]*catatan[^\]]*\]|\[[^\]]*note[^\]]*\]/gi, '')
    .replace(/\*\*?|__|#+\s|`+/g, '')
    .replace(/^\s*[-•]\s+/gm, '')
    .replace(/\([^)]*(tersenyum|smiles|nods|mengangguk)[^)]*\)/gi, '')
    .replace(/^(interviewer|pewawancara|[A-Z][a-z]+ [A-Z][a-z]+)\s*:\s*/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  // Model kecil kadang ikut menulis jawaban kandidat; potong di sana.
  const cut = s.search(/\b(Kandidat|Candidate|Anda menjawab)\s*:/i);
  if (cut > 20) s = s.slice(0, cut).trim();
  return s.replace(/^["“]|["”]$/g, '');
}

// ------------------------------------------------------------
// 2) PROMPT RINGKASAN CV → profil padat (hemat context window)
// ------------------------------------------------------------
export function buildCvSummaryMessages(cvText: string, lang: 'id' | 'en'): ChatMessage[] {
  const instr =
    lang === 'id'
      ? 'Ringkas CV berikut menjadi maksimal 8 poin singkat (posisi terakhir, lama pengalaman, proyek/pencapaian dengan angka, skill utama, pendidikan). Tulis faktual, tanpa opini. Format: setiap poin diawali "- ".'
      : 'Summarize this CV into at most 8 short bullet points (latest role, years of experience, projects/achievements with numbers, key skills, education). Be factual, no opinions. Format: each bullet starts with "- ".';
  return [
    { role: 'system', content: 'You are a precise HR assistant that extracts facts from resumes.' },
    { role: 'user', content: `${instr}\n\n---CV---\n${cvText.slice(0, 6000)}\n---END---` },
  ];
}

// ------------------------------------------------------------
// 3) PROMPT EVALUASI PER JAWABAN (output JSON)
// ------------------------------------------------------------
export function buildAnswerEvalMessages(cfg: InterviewConfig, qa: QAItem, questionType: QuestionType = 'general', frameworkName = 'STAR'): ChatMessage[] {
  const id = cfg.language === 'id';
  const typeLabel: Record<QuestionType, string> = id
    ? { introduction: 'perkenalan diri', behavioral: 'behavioral (pengalaman masa lalu)', situational: 'situasional (hipotetis)', technical: 'teknis/kompetensi', motivational: 'motivasi', general: 'umum' }
    : { introduction: 'self-introduction', behavioral: 'behavioral (past experience)', situational: 'situational (hypothetical)', technical: 'technical/competency', motivational: 'motivation', general: 'general' };
  const schema = `{
  "score": <integer 1-100>,
  "relevance": <integer 1-5, ${id ? '5 = menjawab tepat pertanyaannya, 1 = tidak nyambung' : '5 = directly answers the question, 1 = off-topic'}>,
  "strengths": ["<${id ? 'maks 2 poin' : 'max 2 points'}>"],
  "weaknesses": ["<${id ? 'maks 2 poin' : 'max 2 points'}>"],
  "star": {"situation": <true|false>, "task": <true|false>, "action": <true|false>, "result": <true|false>},
  "improved_answer": "<${id ? `contoh jawaban yang lebih baik memakai kerangka ${frameworkName}, 3-5 kalimat, sudut pandang orang pertama` : `a better example answer using the ${frameworkName} framework, 3-5 sentences, first person`}>"
}`;
  const rubric = id
    ? `Rubrik skor (BARS): 90-100 luar biasa (spesifik, terukur, terstruktur, relevan, peran pribadi jelas); 70-89 baik; 50-69 cukup (umum/kurang bukti); 30-49 lemah; 1-29 tidak menjawab.
Jenis pertanyaan: ${typeLabel[questionType]}. Nilai struktur dengan kerangka ${frameworkName} (STAR hanya wajib untuk pertanyaan behavioral).
Jawaban sangat pendek (< 15 kata) maksimal 35.`
    : `Scoring rubric (BARS): 90-100 outstanding (specific, measurable, structured, relevant, clear personal role); 70-89 good; 50-69 fair (generic/little evidence); 30-49 weak; 1-29 did not answer.
Question type: ${typeLabel[questionType]}. Judge structure with the ${frameworkName} framework (STAR is only required for behavioral questions).
Very short answers (< 15 words) score at most 35.`;
  return [
    {
      role: 'system',
      content: id
        ? 'Anda adalah penilai wawancara kerja yang objektif dan tegas. Balas HANYA dengan JSON valid, tanpa teks lain. Semua teks dalam Bahasa Indonesia.'
        : 'You are an objective, strict job-interview assessor. Reply ONLY with valid JSON, no other text. All text in English.',
    },
    {
      role: 'user',
      content: `${id ? 'Posisi' : 'Position'}: ${cfg.roleTitle} (${SENIORITY_LABEL[cfg.seniority]})
${rubric}

${id ? 'Pertanyaan' : 'Question'}: "${qa.question}"
${id ? 'Jawaban kandidat' : 'Candidate answer'}: "${qa.answer || (id ? '(tidak menjawab)' : '(no answer)')}"

${id ? 'Kembalikan JSON dengan format' : 'Return JSON in this format'}:
${schema}`,
    },
  ];
}

// ------------------------------------------------------------
// 4) PROMPT RINGKASAN AKHIR (output JSON)
// ------------------------------------------------------------
export function buildSummaryMessages(cfg: InterviewConfig, digest: string): ChatMessage[] {
  const id = cfg.language === 'id';
  return [
    {
      role: 'system',
      content: id
        ? 'Anda adalah career coach senior. Balas HANYA dengan JSON valid dalam Bahasa Indonesia.'
        : 'You are a senior career coach. Reply ONLY with valid JSON in English.',
    },
    {
      role: 'user',
      content: `${id ? 'Hasil penilaian wawancara untuk posisi' : 'Interview assessment for'} ${cfg.roleTitle}:
${digest}

${id ? 'Buat ringkasan akhir dengan format JSON' : 'Write a final summary as JSON'}:
{
  "summary": "<2-3 ${id ? 'kalimat ringkasan performa keseluruhan' : 'sentence overall summary'}>",
  "strengths": ["<3 ${id ? 'kekuatan utama' : 'key strengths'}>"],
  "weaknesses": ["<3 ${id ? 'kelemahan utama' : 'key weaknesses'}>"],
  "recommendations": ["<4 ${id ? 'rekomendasi perbaikan yang konkret dan bisa langsung dipraktikkan' : 'concrete, actionable recommendations'}>"],
  "role_fit": <integer 1-100, ${id ? 'seberapa cocok kandidat untuk posisi ini' : 'how well the candidate fits this role'}>
}`,
    },
  ];
}

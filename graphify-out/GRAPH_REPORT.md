# Graph Report - WEB-INTERVIEW  (2026-12-20)

## Corpus Check
- Corpus is ~38,148 words - fits in a single context window. You may not need a graph.

## Summary
- 538 nodes · 1187 edges · 15 communities
- Extraction: 94% EXTRACTED · 6% INFERRED · 0% AMBIGUOUS · INFERRED: 66 edges (avg confidence: 0.86)
- Token cost: 377,142 input · 0 output

## Community Hubs (Navigation)
- Dashboard, Report & Storage UI
- LLM Engine & Presets
- Answer Evaluation & Prompts
- Interview Methods & Indicators
- Dependencies & CV Parsing
- Architecture & Roadmap
- Static Export & Deploy
- Speech-to-Text (Whisper/WebSpeech)
- Interview Session & TTS
- Color System & Design Tokens
- TypeScript Config
- Transformers.js Workers
- Root Layout & Navigation
- Session Video Recorder
- App Icon Brand Mark

## God Nodes (most connected - your core abstractions)
1. `InterviewPage()` - 33 edges
2. `MVP Build Guide (step-by-step stages 0–9)` - 24 edges
3. `System Architecture & Tech Stack` - 22 edges
4. `generateReport()` - 21 edges
5. `YAKIN — AI Interview Practice App` - 19 edges
6. `DashboardPage()` - 18 edges
7. `Report()` - 17 edges
8. `compilerOptions` - 16 edges
9. `Local LLM engine design (LocalLLM interface, 3 backends, singleton)` - 15 edges
10. `Question-type-aware scoring pipeline (classify → framework → indicators → composite → BARS / hiring signal)` - 15 edges

## Surprising Connections (you probably didn't know these)
- `Transformers.js (CPU/WASM fallback + Whisper runtime)` --references--> `@huggingface/transformers`  [INFERRED]
  docs/ARCHITECTURE.md → package.json
- `Interview state machine (lobby → ai-thinking → ai-speaking → user-answering → transcribing → closing → evaluating)` --references--> `Phase`  [INFERRED]
  docs/ARCHITECTURE.md → src/app/interview/page.tsx
- `Qwen2.5-1.5B-Instruct q4f16 (default model)` --conceptually_related_to--> `DEFAULT_MODEL_ID`  [INFERRED]
  docs/ARCHITECTURE.md → src/config/presets.ts
- `Transformers.js (CPU/WASM fallback + Whisper runtime)` --conceptually_related_to--> `CPU_FALLBACK_MODEL_ID`  [INFERRED]
  docs/ARCHITECTURE.md → src/config/presets.ts
- `Local LLM engine design (LocalLLM interface, 3 backends, singleton)` --references--> `detectWebGPU()`  [INFERRED]
  docs/ARCHITECTURE.md → src/lib/llm/engine.ts

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Interview turn loop: LLM question → TTS + avatar lip-sync → STT transcription** — docs_architecture_interview_state_machine, docs_architecture_local_llm_engine, docs_architecture_speech_synthesis_tts, docs_architecture_canvas_avatar, docs_architecture_whisper_stt [EXTRACTED 1.00]
- **Question type → answer framework mapping (frameworkFor)** — src_lib_analysis_indicators_classifyquestion, src_lib_analysis_indicators_frameworkfor, docs_interview_methods_star_l, docs_interview_methods_situational_interview, docs_interview_methods_technical_framework, docs_interview_methods_prep, docs_interview_methods_present_past_future [EXTRACTED 1.00]
- **Interviewer prompt construction for small models** — src_lib_llm_prompts_buildinterviewersystemprompt, src_lib_llm_prompts_buildturninstruction, src_lib_llm_prompts_buildinterviewmessages, src_lib_llm_prompts_sanitizespokentext, docs_architecture_director_note [EXTRACTED 1.00]
- **App Icon Brand Mark Composition** — src_app_icon_navy_background, src_app_icon_y_lettermark, src_app_icon_sparkle_star, src_app_icon_accent_dot [EXTRACTED 1.00]

## Communities (15 total, 0 thin omitted)

### Community 0 - "Dashboard, Report & Storage UI"
Cohesion: 0.08
Nodes (56): next, react, Achievements(), ACHV_ICON, DashboardPage(), download(), refresh(), remove() (+48 more)

### Community 1 - "LLM Engine & Presets"
Cohesion: 0.05
Nodes (44): Zustand + persist (config state), OllamaBackend implements LocalLLM (desktop version), @mlc-ai/web-llm@~0.2.86, zustand@~5.0.15, Demo Mode (no model download), Interview styles: Formal · Informal · Pressure Test, @mlc-ai/web-llm, zustand (+36 more)

### Community 2 - "Answer Evaluation & Prompts"
Cohesion: 0.07
Nodes (53): Automatic interview phases (opening → CV deep-dive → role competencies → behavioral STAR → closing), STAR (Situation–Task–Action–Result), Per-answer LLM JSON {score, strengths, weaknesses, star, improved_answer} + final summary JSON, MVP Build Guide (step-by-step stages 0–9), avg(), buildQA(), clamp(), cleanList() (+45 more)

### Community 3 - "Interview Methods & Indicators"
Cohesion: 0.06
Nodes (58): BARS levels 1–5 per answer (≥85 Luar biasa … <40 Tidak memadai), Behavioral Event Interview (BEI), McClelland, Simulated hiring signal bands (Sangat direkomendasikan … Tidak direkomendasikan), Indicator composite (relevance 22%, specificity 20%, ownership 18%, clarity 14%, conciseness 10%, reflection 8%, consistency 8%), Concise & Focused indicator (ideal length range − MATTR repetition penalty), Consistency indicator (100 − 2.2 × SD of answer scores), Straight-to-the-Point indicator (Langsung ke Inti), Reflection & Learning indicator (+50 more)

### Community 4 - "Dependencies & CV Parsing"
Cohesion: 0.05
Nodes (44): CV parsing (pdf.js + mammoth), dependencies, idb@~8.0.3, mammoth@~1.13.0, next@15.5.29, pdfjs-dist@~5.4.296, react@~19.3.0, react-dom@~19.3.0 (+36 more)

### Community 5 - "Architecture & Roadmap"
Cohesion: 0.09
Nodes (39): Cache Storage for model weights (download once), Procedural Canvas 2D avatar (lip-sync, blinking, per-style expression), Context budget: 4096-token window + last-8-turn sliding window + CV summary, IndexedDB storage (idb; 'sessions' and 'recordings' stores), Interview state machine (lobby → ai-thinking → ai-speaking → user-answering → transcribing → closing → evaluating), Local LLM engine design (LocalLLM interface, 3 backends, singleton), Ollama (rejected for the web version), Performance budget (Qwen2.5-1.5B vs 3B on a modern iGPU laptop) (+31 more)

### Community 6 - "Static Export & Deploy"
Cohesion: 0.05
Nodes (40): Next.js 15 static export (App Router, output: 'export') + React 19 + TypeScript, Stage 9: Deploy (out/ to Vercel/Netlify/Cloudflare; GitHub Pages basePath + NEXT_PUBLIC_BASE_PATH), Stage 1: Project foundation (create-next-app, output: 'export', webpack aliases), runs-on, steps, concurrency, cancel-in-progress, group (+32 more)

### Community 7 - "Speech-to-Text (Whisper/WebSpeech)"
Cohesion: 0.09
Nodes (23): Web Speech API (real-time STT, cloud-backed in Chrome), Whisper local speech-to-text, Stage 4: Voice (TTS + STT), Whisper STT pipeline (16 kHz mono PCM, silence trim, normalize, whisper-small, hallucination cleanup), Web Speech API privacy exception (audio sent to Google/Microsoft), AnyRecognition, AUDIO_MIME, cleanTranscript() (+15 more)

### Community 8 - "Interview Session & TTS"
Cohesion: 0.11
Nodes (15): InterviewPage(), go(), join(), T(), sleep(), buildCvSummaryMessages(), createSTT(), isTTSSupported() (+7 more)

### Community 9 - "Color System & Design Tokens"
Cohesion: 0.17
Nodes (16): AI gradient logo colors (cyan #25B9FA → blue #338BF8 → indigo #5469F7 → purple #A06BF9; violet star #7271F8), Component color mapping (buttons, question card, REC indicator, mic/AI-speaking states, score card, badges, inputs), --gradient-ai-soft (subtle AI background), --gradient-brand (cyan → blue → indigo → purple, 170°), --gradient-cta (light-mode CTA: blue-600 → indigo-600 → purple-600), --gradient-cta-dark (dark-mode CTA with navy-950 text), Automated in-browser contrast verification per screen, Navy-900 #0B1E4A (brand primary dark) (+8 more)

### Community 10 - "TypeScript Config"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 11 - "Transformers.js Workers"
Cohesion: 0.21
Nodes (11): @huggingface/transformers@~4.3.1, @huggingface/transformers, stopper, hasWebGPU(), load(), progress_callback(), looksBroken(), post() (+3 more)

### Community 12 - "Root Layout & Navigation"
Cohesion: 0.18
Nodes (7): @fontsource-variable/plus-jakarta-sans@^5.3.0, @fontsource-variable/plus-jakarta-sans, metadata, RootLayout(), viewport, NavBar(), ThemeToggle()

### Community 13 - "Session Video Recorder"
Cohesion: 0.27
Nodes (3): InterviewRecorder, roundRect(), truncate()

### Community 14 - "App Icon Brand Mark"
Cohesion: 0.53
Nodes (6): App Icon (icon.svg), Gradient Accent Dot, Brand Gradient g (cyan to purple), Navy Rounded-Square Background, Four-Point Sparkle Star, Y Lettermark

## Knowledge Gaps
- **7 isolated node(s):** `HTTPS / secure-context requirement`, `--gradient-ai-soft (subtle AI background)`, `Schmidt & Hunter (1998) meta-analysis`, `Sackett et al. (2022)`, `Concise & Focused indicator (ideal length range − MATTR repetition penalty)` (+2 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 146 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `MVP Build Guide (step-by-step stages 0–9)` connect `Answer Evaluation & Prompts` to `Dashboard, Report & Storage UI`, `LLM Engine & Presets`, `Architecture & Roadmap`, `Static Export & Deploy`, `Speech-to-Text (Whisper/WebSpeech)`, `Color System & Design Tokens`, `Session Video Recorder`?**
  _High betweenness centrality (0.179) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `InterviewPage()` (e.g. with `.cancel()` and `.init()`) actually correct?**
  _`InterviewPage()` has 2 INFERRED edges - model-reasoned connections that need verification._
- **What connects `HTTPS / secure-context requirement`, `--gradient-ai-soft (subtle AI background)`, `Schmidt & Hunter (1998) meta-analysis` to the rest of the system?**
  _7 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Dashboard, Report & Storage UI` be split into smaller, more focused modules?**
  _Cohesion score 0.075990675990676 - nodes in this community are weakly interconnected._
- **Why does `Stage 9: Deploy (out/ to Vercel/Netlify/Cloudflare; GitHub Pages basePath + NEXT_PUBLIC_BASE_PATH)` connect `Static Export & Deploy` to `Answer Evaluation & Prompts`?**
  _High betweenness centrality (0.122) - this node is a cross-community bridge._
- **Should `LLM Engine & Presets` be split into smaller, more focused modules?**
  _Cohesion score 0.053075396825396824 - nodes in this community are weakly interconnected._
- **Should `Answer Evaluation & Prompts` be split into smaller, more focused modules?**
  _Cohesion score 0.07297726070861978 - nodes in this community are weakly interconnected._
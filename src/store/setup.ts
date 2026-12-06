// State konfigurasi interview (zustand + localStorage) agar bertahan saat refresh.
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { DEFAULT_MODEL_ID } from '@/config/presets';
import type { InterviewConfig } from '@/lib/types';

export const DEFAULT_CONFIG: InterviewConfig = {
  candidateName: '',
  roleCategory: 'tech',
  roleTitle: 'Frontend Engineer',
  seniority: 'junior',
  style: 'formal',
  language: 'id',
  questionCount: 5,
  cvText: '',
  modelId: DEFAULT_MODEL_ID,
  sttEngine: 'whisper',
  whisperSize: 'small',
  record: true,
};

interface SetupState {
  config: InterviewConfig;
  update: (patch: Partial<InterviewConfig>) => void;
  reset: () => void;
}

export const useSetupStore = create<SetupState>()(
  persist(
    (set) => ({
      config: DEFAULT_CONFIG,
      update: (patch) => set((s) => ({ config: { ...s.config, ...patch } })),
      reset: () => set({ config: DEFAULT_CONFIG }),
    }),
    {
      name: 'ais-setup',
      storage: createJSONStorage(() => localStorage),
      version: 1,
      // Gabungkan dengan default agar field baru tetap terisi untuk pengguna lama.
      merge: (persisted, current) => ({
        ...current,
        config: { ...DEFAULT_CONFIG, ...((persisted as Partial<SetupState> | undefined)?.config ?? {}) },
      }),
    },
  ),
);

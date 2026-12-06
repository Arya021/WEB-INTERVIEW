// ============================================================
// PENYIMPANAN LOKAL (IndexedDB via `idb`)
// ------------------------------------------------------------
//  • store "sessions"   → metadata, transkrip, laporan (ringan)
//  • store "recordings" → Blob video (berat, dipisah agar list cepat)
// Tidak ada backend. Data hanya ada di browser pengguna.
// ============================================================

import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { SessionRecord } from '@/lib/types';

interface InterviewDB extends DBSchema {
  sessions: { key: string; value: SessionRecord; indexes: { 'by-date': number } };
  recordings: { key: string; value: { id: string; blob: Blob } };
}

let dbPromise: Promise<IDBPDatabase<InterviewDB>> | null = null;

function db() {
  if (!dbPromise) {
    dbPromise = openDB<InterviewDB>('ai-interview-simulator', 1, {
      upgrade(d) {
        const s = d.createObjectStore('sessions', { keyPath: 'id' });
        s.createIndex('by-date', 'createdAt');
        d.createObjectStore('recordings', { keyPath: 'id' });
      },
    });
    // Minta penyimpanan persisten agar rekaman tidak dihapus otomatis oleh browser.
    navigator.storage?.persist?.().catch(() => undefined);
  }
  return dbPromise;
}

export async function saveSession(session: SessionRecord, recording?: Blob): Promise<void> {
  const d = await db();
  const tx = d.transaction(['sessions', 'recordings'], 'readwrite');
  await tx.objectStore('sessions').put(session);
  if (recording && recording.size) await tx.objectStore('recordings').put({ id: session.id, blob: recording });
  await tx.done;
}

export async function getSession(id: string): Promise<SessionRecord | undefined> {
  return (await db()).get('sessions', id);
}

export async function listSessions(): Promise<SessionRecord[]> {
  const all = await (await db()).getAllFromIndex('sessions', 'by-date');
  return all.reverse(); // terbaru dulu
}

export async function getRecording(id: string): Promise<Blob | undefined> {
  return (await (await db()).get('recordings', id))?.blob;
}

export async function deleteSession(id: string): Promise<void> {
  const d = await db();
  const tx = d.transaction(['sessions', 'recordings'], 'readwrite');
  await Promise.all([tx.objectStore('sessions').delete(id), tx.objectStore('recordings').delete(id), tx.done]);
}

export async function clearAll(): Promise<void> {
  const d = await db();
  const tx = d.transaction(['sessions', 'recordings'], 'readwrite');
  await Promise.all([tx.objectStore('sessions').clear(), tx.objectStore('recordings').clear(), tx.done]);
}

export async function storageEstimate(): Promise<{ usage: number; quota: number } | null> {
  if (!navigator.storage?.estimate) return null;
  const { usage = 0, quota = 0 } = await navigator.storage.estimate();
  return { usage, quota };
}

export function newId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

'use client';

import { useEffect, useRef, useCallback, useState } from 'react';

export interface DraftData {
  title: string;
  content: string;
  privacyType: string;
  accessKey: string;
  visibleTo: string[];
  selectedTags: number[];
  selectedBoardId: number | null;
  reviewerId: string;
}

const DRAFT_TTL = 7 * 24 * 60 * 60 * 1000; // 7 days

function loadDraft(key: string): DraftData | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const { data, timestamp } = JSON.parse(raw);
    if (Date.now() - timestamp > DRAFT_TTL) {
      localStorage.removeItem(key);
      return null;
    }
    return data as DraftData;
  } catch {
    return null;
  }
}

function saveDraft(key: string, data: DraftData) {
  try {
    localStorage.setItem(key, JSON.stringify({ data, timestamp: Date.now() }));
  } catch {
    // storage full — silently drop
  }
}

function deleteDraft(key: string) {
  try {
    localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

/**
 * Auto-save draft to localStorage (debounced 2s).
 * On mount, checks for existing draft and returns it via `restoredDraft`.
 * The page component should watch `restoredDraft`, show a confirm dialog, and restore state.
 * Warns on beforeunload when there's unsaved content.
 * Returns `clearDraft` — call after successful submit/save.
 */
export function useDraft(draftKey: string, values: DraftData) {
  const valuesRef = useRef(values);
  valuesRef.current = values;

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [restoredDraft, setRestoredDraft] = useState<DraftData | null>(null);
  const processedRef = useRef(false);

  // Check for existing draft on mount
  useEffect(() => {
    if (processedRef.current) return;
    processedRef.current = true;

    const data = loadDraft(draftKey);
    if (!data) return;
    if (!data.title.trim() && !data.content.trim()) {
      deleteDraft(draftKey);
      return;
    }
    setRestoredDraft(data);
  }, [draftKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Debounced auto-save (2s after last change)
  useEffect(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      saveDraft(draftKey, valuesRef.current);
    }, 2000);
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [draftKey, ...Object.values(values)]); // eslint-disable-line react-hooks/exhaustive-deps

  // beforeunload warning
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      const v = valuesRef.current;
      if (v.title.trim() || v.content.trim()) {
        e.preventDefault();
      }
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const clearDraft = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    deleteDraft(draftKey);
  }, [draftKey]);

  return { clearDraft, restoredDraft };
}

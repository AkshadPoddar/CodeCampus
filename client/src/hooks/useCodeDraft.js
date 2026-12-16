import { useEffect, useRef, useState } from 'react';

export const draftStorageKey = (userId, problemId, revision) => `codecampus.draft:${userId}:${problemId}:java:${revision}`;

export function readDraft(storage, key, starter) {
  try {
    return storage().getItem(key) ?? starter;
  } catch {
    return starter;
  }
}

export function writeDraft(storage, key, source, starter) {
  try {
    if (source === starter) storage().removeItem(key);
    else storage().setItem(key, source);
  } catch {
    // The current editor session still works with storage disabled or full.
  }
}

const browserStorage = () => window.localStorage;

export function useCodeDraft(key, starter) {
  const [code, setCode] = useState(() => readDraft(browserStorage, key, starter));
  const save = useRef(null);
  useEffect(() => {
    if (!save.current) return undefined;
    const timer = window.setTimeout(() => writeDraft(browserStorage, key, code, starter), 450);
    return () => window.clearTimeout(timer);
  }, [code, key, starter]);
  useEffect(() => {
    const flush = () => {
      if (save.current) writeDraft(browserStorage, key, save.current.code, starter);
    };
    window.addEventListener('pagehide', flush);
    return () => {
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, [key, starter]);

  function changeCode(value) {
    save.current = { code: value };
    setCode(value);
  }

  function replaceCode(value) {
    if (value === code) return true;
    if (code !== starter && !window.confirm('Replace your current Java draft?')) return false;
    changeCode(value);
    return true;
  }

  return { code, changeCode, replaceCode };
}

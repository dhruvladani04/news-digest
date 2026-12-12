"use client";
/* Stories the reader has opened, kept in this browser only. */
import { useCallback, useEffect, useState } from "react";

const KEY = "landscape-read";

export function useRead() {
  const [read, setRead] = useState<Set<string>>(() => new Set());
  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage is only readable after mount
      setRead(new Set(JSON.parse(localStorage.getItem(KEY) ?? "[]")));
    } catch {}
  }, []);
  const markRead = useCallback((url: string) => {
    setRead((prev) => {
      if (prev.has(url)) return prev;
      const next = new Set(prev).add(url);
      try { localStorage.setItem(KEY, JSON.stringify([...next])); } catch {}
      return next;
    });
  }, []);
  return { read, markRead };
}

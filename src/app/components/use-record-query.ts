"use client";
import { useEffect, useMemo, useSyncExternalStore } from "react";
import { RecordQuery } from "./record-query-state";

/** Failed or superseded reads must never leave actionable records on screen. */
export function useRecordQuery<T>(path: string | null) {
  const query = useMemo(() => new RecordQuery<T>(path), [path]);
  const state = useSyncExternalStore(query.subscribe, query.getSnapshot, query.getSnapshot);
  useEffect(() => {
    void query.refresh();
    return query.invalidate;
  }, [query]);
  return { ...state, refresh: query.refresh };
}

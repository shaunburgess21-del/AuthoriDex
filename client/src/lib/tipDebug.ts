/**
 * Opt-in trace for the vote-feed swipe tip.
 * Off unless `localStorage['vdx:tipDebug']==='1'` or the URL has `?tipDebug=1`.
 * `?tipDebug=0` clears the stored flag.
 */

export const TIP_DEBUG_STORAGE_KEY = "vdx:tipDebug";
export const TIP_DEBUG_QUERY_PARAM = "tipDebug";

export interface TipDebugStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function readTipDebugEnabled(
  storage: TipDebugStorage | null | undefined,
  search: string,
): boolean {
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  const query = params.get(TIP_DEBUG_QUERY_PARAM);
  if (query === "1") {
    try {
      storage?.setItem(TIP_DEBUG_STORAGE_KEY, "1");
    } catch {
      /* private mode */
    }
    return true;
  }
  if (query === "0") {
    try {
      storage?.removeItem(TIP_DEBUG_STORAGE_KEY);
    } catch {
      /* private mode */
    }
    return false;
  }
  try {
    return storage?.getItem(TIP_DEBUG_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export function isTipDebugEnabled(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return readTipDebugEnabled(window.localStorage, window.location.search);
  } catch {
    return false;
  }
}

/** Log one tip decision. No-op unless the flag is on. Includes a short stack. */
export function tipDebug(event: string, detail?: Record<string, unknown>): void {
  if (!isTipDebugEnabled()) return;
  const stack = new Error("tipDebug").stack?.split("\n").slice(2, 6).join("\n") ?? "";
  console.log("[vdx:tip]", event, { ...(detail ?? {}), stack });
}

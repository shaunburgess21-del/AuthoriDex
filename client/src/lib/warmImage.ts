import { useEffect } from "react";

const decoded = new Set<string>();
const inflight = new Map<string, Promise<void>>();
const listeners = new Set<() => void>();

function notifyDecoded(): void {
  listeners.forEach((listener) => listener());
}

/** True once this URL's bitmap has been decoded. Safe to call twice. */
export function isImageDecoded(src: string | null | undefined): boolean {
  return !!src && decoded.has(src);
}

export function markImageDecoded(src: string | null | undefined): void {
  if (!src || decoded.has(src)) return;
  decoded.add(src);
  notifyDecoded();
}

export function subscribeImageDecoded(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Fetch and decode a card photo before a swipe paints it.
 * A second call for the same URL joins the first. The visible <img>
 * can then skip the dark placeholder instead of waiting on its own load.
 */
export function warmDecodedImage(src: string | null | undefined): void {
  if (!src || decoded.has(src) || inflight.has(src) || typeof Image === "undefined") return;
  const img = new Image();
  img.decoding = "async";
  img.fetchPriority = "high";
  let settled = false;
  const finish = (ok: boolean) => {
    if (settled) return;
    settled = true;
    inflight.delete(src);
    if (ok && img.naturalWidth > 0) markImageDecoded(src);
  };
  const task = new Promise<void>((resolve) => {
    const done = (ok: boolean) => {
      finish(ok);
      resolve();
    };
    img.onload = () => {
      const pending = img.decode?.();
      if (pending) pending.then(() => done(true)).catch(() => done(img.naturalWidth > 0));
      else done(img.naturalWidth > 0);
    };
    img.onerror = () => done(false);
  });
  inflight.set(src, task);
  img.src = src;
  if (img.complete) finish(img.naturalWidth > 0);
}

export function useWarmImage(src: string | null | undefined, enabled: boolean): void {
  useEffect(() => {
    if (!enabled) return;
    warmDecodedImage(src);
  }, [enabled, src]);
}

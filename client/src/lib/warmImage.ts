import { useEffect } from "react";

const warmed = new Set<string>();

/** Fetch and decode a card photo before a swipe paints it. Safe to call twice. */
export function warmDecodedImage(src: string | null | undefined): void {
  if (!src || warmed.has(src) || typeof Image === "undefined") return;
  warmed.add(src);
  const img = new Image();
  img.decoding = "async";
  img.src = src;
  img.decode?.().catch(() => {
    /* a failed decode still leaves the network cache for the visible img */
  });
}

export function useWarmImage(src: string | null | undefined, enabled: boolean): void {
  useEffect(() => {
    if (!enabled) return;
    warmDecodedImage(src);
  }, [enabled, src]);
}

import { useState } from "react";
import { useSearch } from "wouter";
import { readSwipeTrialOverride } from "@/lib/swipeTrial";

/**
 * Legacy preview alias for the mixed-feed pager.
 * `?swipeTrial=1` stores `voxdex_swipe_trial` and `=0` clears it.
 * The phone All feed no longer reads this: web and the installed PWA
 * page below 768px without the param. Callers still pass it for telemetry.
 */
export function useSwipeTrialOverride(): boolean {
  const search = useSearch();
  const [enabled, setEnabled] = useState(() => {
    if (typeof window === "undefined") return false;
    return readSwipeTrialOverride(window.localStorage, window.location.search);
  });

  const [seenSearch, setSeenSearch] = useState(search);
  if (search !== seenSearch) {
    setSeenSearch(search);
    if (typeof window !== "undefined") {
      setEnabled(readSwipeTrialOverride(window.localStorage, search));
    }
  }

  return enabled;
}

/**
 * Predict-page virtual-currency disclosure.
 *
 * Dismissal is stored in localStorage for every visitor. Signed-in
 * persistence would need a new profile column or a free-form settings
 * bag: `PATCH /api/profile/me` only writes a fixed field list, and
 * `PATCH /api/me/notification-preferences` is a strict Zod object of
 * notification booleans. Neither can hold an arbitrary flag without a
 * server or schema change, so the account is not written.
 */

/** Existing Predict banner copy. */
export const VOX_DISCLOSURE_BANNER_TEXT =
  "Vox is a virtual currency. It has no cash value.";

/** Header popover and stake confirmation. Keep this sentence exact. */
export const VOX_NO_CASH_VALUE_TEXT =
  "Vox is a virtual currency with no cash value.";

export const VOX_DISCLOSURE_DISMISSED_KEY = "voxdex.voxDisclosureDismissed";

const DISMISSED_VALUE = "1";

export function readVoxDisclosureDismissed(
  storage: Pick<Storage, "getItem"> | null | undefined,
): boolean {
  if (!storage) return false;
  try {
    return storage.getItem(VOX_DISCLOSURE_DISMISSED_KEY) === DISMISSED_VALUE;
  } catch {
    return false;
  }
}

export function persistVoxDisclosureDismissed(
  storage: Pick<Storage, "setItem"> | null | undefined,
): void {
  if (!storage) return;
  try {
    storage.setItem(VOX_DISCLOSURE_DISMISSED_KEY, DISMISSED_VALUE);
  } catch {
    /* Private mode or a full quota still hides the banner for this view. */
  }
}

export function browserLocalStorage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

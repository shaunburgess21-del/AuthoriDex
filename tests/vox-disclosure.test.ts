import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
  VOX_DISCLOSURE_BANNER_TEXT,
  VOX_DISCLOSURE_DISMISSED_KEY,
  VOX_NO_CASH_VALUE_TEXT,
  persistVoxDisclosureDismissed,
  readVoxDisclosureDismissed,
} from "../client/src/lib/voxDisclosure";

function memoryStorage(initial?: Record<string, string>) {
  const data = new Map(Object.entries(initial ?? {}));
  return {
    getItem(key: string) {
      return data.has(key) ? data.get(key)! : null;
    },
    setItem(key: string, value: string) {
      data.set(key, value);
    },
  };
}

test("disclosure copy stays on the review sentences", () => {
  assert.equal(
    VOX_DISCLOSURE_BANNER_TEXT,
    "Vox is a virtual currency. It has no cash value.",
  );
  assert.equal(
    VOX_NO_CASH_VALUE_TEXT,
    "Vox is a virtual currency with no cash value.",
  );
  assert.equal(VOX_DISCLOSURE_DISMISSED_KEY, "voxdex.voxDisclosureDismissed");
});

test("dismissal is read synchronously and only the stored flag counts", () => {
  assert.equal(readVoxDisclosureDismissed(null), false);
  assert.equal(readVoxDisclosureDismissed(memoryStorage()), false);
  assert.equal(
    readVoxDisclosureDismissed(memoryStorage({ [VOX_DISCLOSURE_DISMISSED_KEY]: "0" })),
    false,
  );
  assert.equal(
    readVoxDisclosureDismissed(memoryStorage({ [VOX_DISCLOSURE_DISMISSED_KEY]: "1" })),
    true,
  );

  const throwing = {
    getItem() {
      throw new Error("blocked");
    },
  };
  assert.equal(readVoxDisclosureDismissed(throwing), false);
});

test("persisting the dismissal writes the localStorage flag and ignores quota errors", () => {
  const storage = memoryStorage();
  persistVoxDisclosureDismissed(storage);
  assert.equal(storage.getItem(VOX_DISCLOSURE_DISMISSED_KEY), "1");
  assert.equal(readVoxDisclosureDismissed(storage), true);

  persistVoxDisclosureDismissed(null);
  persistVoxDisclosureDismissed({
    setItem() {
      throw new Error("quota");
    },
  });
});

test("banner, header hint, and stake sheet use the disclosure without an account write", () => {
  const banner = readFileSync(
    new URL("../client/src/components/predict/VoxDisclosureBanner.tsx", import.meta.url),
    "utf8",
  );
  const hint = readFileSync(
    new URL("../client/src/components/VoxCurrencyHint.tsx", import.meta.url),
    "utf8",
  );
  const pill = readFileSync(
    new URL("../client/src/components/predict/PredictWalletPill.tsx", import.meta.url),
    "utf8",
  );
  const stake = readFileSync(
    new URL("../client/src/components/StakeModal.tsx", import.meta.url),
    "utf8",
  );
  const page = readFileSync(
    new URL("../client/src/pages/PredictPage.tsx", import.meta.url),
    "utf8",
  );

  assert.match(banner, /aria-label="Dismiss virtual currency notice"/);
  assert.match(banner, /h-11 w-11/);
  assert.match(banner, /readVoxDisclosureDismissed\(browserLocalStorage\(\)\)/);
  assert.match(banner, /VOX_DISCLOSURE_BANNER_TEXT/);
  assert.equal(banner.includes("/api/"), false);

  assert.match(hint, /Popover/);
  assert.match(hint, /VOX_NO_CASH_VALUE_TEXT/);
  assert.match(hint, /aria-label=\{VOX_NO_CASH_VALUE_TEXT\}/);
  assert.equal(hint.includes("Tooltip"), false);
  assert.equal(hint.includes("/api/"), false);

  assert.match(pill, /placement="header"|placement: "header"/);
  assert.match(pill, /VoxCurrencyHint/);
  assert.match(page, /placement="header"/);
  assert.match(page, /placement="bar"/);
  assert.match(page, /<VoxDisclosureBanner/);

  assert.match(stake, /VOX_NO_CASH_VALUE_TEXT/);
  assert.match(stake, /data-testid="stake-vox-disclosure"/);
  assert.equal(stake.includes("Vox is VoxDex"), false);
});

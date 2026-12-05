import test from "node:test";
import assert from "node:assert/strict";

import {
  SENTIMENT_POLL_OG_IMAGE_VERSION,
  sentimentDocumentDescription,
  sentimentPollOgImagePath,
} from "@shared/sentiment-poll-og";
import { sentimentPollOgDescription } from "../server/services/sentiment-poll-og-meta";
import {
  resolveSentimentPollImageUrl,
  sentimentPollConventionImageUrl,
} from "../server/services/sentiment-poll-images";
import {
  buildSentimentPollOverlaySvg,
  getSentimentPollOverlayLabels,
  getSentimentPollPillLabels,
  getSentimentPollVotePillLayout,
  renderSentimentPollOgImage,
  renderSentimentPollOgImageJpeg,
} from "../server/services/sentiment-poll-og-image";
import {
  getSentimentPollChoiceColor,
  SENTIMENT_POLL_NEUTRAL_ON_DARK,
} from "@shared/lib/sentiment-poll-choice";
import { injectOgDocument, shareImageMetaHtml, shareImageMetaTags } from "@shared/og-document";
import { documentShareImageTags } from "../client/src/hooks/useDocumentMeta";
import { assertOgPathFontsLoaded, measureOutlinedTextWidth } from "../server/services/og-svg-text-paths";

test("sentimentPollOgImagePath uses shared cache version v6 png", () => {
  assert.equal(SENTIMENT_POLL_OG_IMAGE_VERSION, "6");
  assert.equal(
    sentimentPollOgImagePath("elon-musk-ai"),
    "/api/og/vote/polls/elon-musk-ai.png?v=6",
  );
});

test("og:image, twitter:image, and og:image:secure_url share the v6 url", () => {
  const path = sentimentPollOgImagePath("the-book-is-usually-better-than-the-movie");
  const absolute = `https://voxdex.com${path}`;
  const tags = shareImageMetaTags(absolute);
  const contents = tags.map((tag) => tag.content);
  assert.deepEqual(
    tags.map((tag) => tag.key),
    ["og:image", "twitter:image", "og:image:secure_url"],
  );
  assert.equal(new Set(contents).size, 1);
  assert.equal(contents[0], absolute);
  assert.equal(absolute.includes("?v=5"), false);

  const html = shareImageMetaHtml(absolute);
  for (const tag of tags) {
    assert.ok(
      html.includes(`${tag.attr}="${tag.key}" content="${tag.content}"`),
      html,
    );
  }
  assert.equal(html.includes("?v=5"), false);

  const previewUrl = `https://preview.example${path}`;
  const clientTags = documentShareImageTags(path, "https://preview.example");
  assert.deepEqual(clientTags.map((tag) => tag.content), [
    previewUrl,
    previewUrl,
    previewUrl,
  ]);

  const local = documentShareImageTags(path, "http://localhost:5000");
  assert.equal(local.some((tag) => tag.key === "og:image:secure_url"), false);
  assert.ok(local.every((tag) => tag.content.includes("?v=6")));

  const stale = `<html><head>
    <meta property="og:image" content="https://voxdex.com${path.replace("v=6", "v=5")}" />
    <meta property="og:image:secure_url" content="https://voxdex.com${path.replace("v=6", "v=5")}" />
    <meta name="twitter:image" content="https://voxdex.com${path.replace("v=6", "v=5")}" />
  </head><body></body></html>`;
  const injected = injectOgDocument(stale, {
    title: "Is the book usually better than the movie? | VoxDex",
    description: "Yes 61% · Not sure 9% · No 30%.",
    canonicalUrl: "https://voxdex.com/polls/the-book-is-usually-better-than-the-movie",
    imageUrl: absolute,
    imageType: "image/png",
  });
  assert.equal((injected.match(/og:image:secure_url/g) ?? []).length, 1);
  assert.equal((injected.match(/property="og:image" content=/g) ?? []).length, 1);
  assert.equal((injected.match(/name="twitter:image"/g) ?? []).length, 1);
  assert.equal(injected.includes("?v=5"), false);
  assert.ok(injected.includes(`property="og:image:secure_url" content="${absolute}"`));
  assert.ok(injected.includes(`property="og:image" content="${absolute}"`));
  assert.ok(injected.includes(`name="twitter:image" content="${absolute}"`));
});

test("sentimentPollOgDescription prefers subjectText", () => {
  assert.equal(
    sentimentPollOgDescription({
      slug: "test",
      headline: "Headline",
      subjectText: "Do you support this policy?",
      description: "Longer description",
      category: "politics",
      imageUrl: null,
    }),
    "Do you support this policy?",
  );
});

test("resolveSentimentPollImageUrl uses convention when stored empty", () => {
  const prev = process.env.SUPABASE_URL;
  process.env.SUPABASE_URL = "https://example.supabase.co";
  const url = resolveSentimentPollImageUrl(null, "my-poll-slug");
  process.env.SUPABASE_URL = prev;
  assert.equal(
    url,
    "https://example.supabase.co/storage/v1/object/public/sentiment-polls/my-poll-slug/1.webp",
  );
});

test("sentimentPollConventionImageUrl shape", () => {
  const prev = process.env.SUPABASE_URL;
  process.env.SUPABASE_URL = "https://example.supabase.co";
  const url = sentimentPollConventionImageUrl("climate-policy");
  process.env.SUPABASE_URL = prev;
  assert.match(url!, /\/sentiment-polls\/climate-policy\/1\.webp$/);
});

const PLACEHOLDER_CTX = {
  slug: "climate-policy",
  headline: "Should governments invest more in renewable energy?",
  subjectText: "Share your view on national climate policy.",
  description: null,
  category: "Politics",
  imageUrl: null,
};

test("sentiment poll pills show Yes / Not sure / No with the live split", () => {
  assert.deepEqual(getSentimentPollPillLabels(PLACEHOLDER_CTX), [
    "Yes",
    "Not sure",
    "No",
  ]);
  assert.deepEqual(
    getSentimentPollPillLabels({
      ...PLACEHOLDER_CTX,
      results: { agreePercent: 61, neutralPercent: 9, disagreePercent: 30 },
    }),
    ["Yes 61%", "Not sure 9%", "No 30%"],
  );
});

test("sentimentPollOgDescription uses the shared Yes / Not sure / No split", () => {
  assert.equal(
    sentimentPollOgDescription({
      ...PLACEHOLDER_CTX,
      visibleCountries: [],
      results: { agreePercent: 61, neutralPercent: 9, disagreePercent: 30 },
    }),
    "Share your view on national climate policy. Yes 61% · Not sure 9% · No 30%.",
  );
  assert.equal(
    sentimentDocumentDescription({
      subjectText: "Share your view on national climate policy.",
      agreePercent: 61,
      neutralPercent: 9,
      disagreePercent: 30,
      totalVotes: 40,
    }),
    "Share your view on national climate policy. Yes 61% · Not sure 9% · No 30%.",
  );
});

test("Not sure percent label fits inside the vote pill", () => {
  const { pillW } = getSentimentPollVotePillLayout();
  const label = "Not sure 100%";
  const at28 = measureOutlinedTextWidth(label, 28, 600);
  const fontSize = at28 > pillW - 20 ? 22 : 28;
  const width = measureOutlinedTextWidth(label, fontSize, 600);
  assert.ok(
    width <= pillW - 20,
    `${label} is ${width.toFixed(1)}px in a ${pillW.toFixed(1)}px pill`,
  );
});

test("opentype path fonts load for sentiment poll OG", () => {
  assert.ok(assertOgPathFontsLoaded());
});

test("buildSentimentPollOverlaySvg uses path outlines only", () => {
  const svg = buildSentimentPollOverlaySvg(PLACEHOLDER_CTX);
  const labels = getSentimentPollOverlayLabels(PLACEHOLDER_CTX);

  assert.ok(!svg.includes("<text"));
  assert.ok(!svg.includes("font-family"));
  assert.equal(labels.headline, PLACEHOLDER_CTX.headline);
  assert.ok(svg.includes(`fill="${getSentimentPollChoiceColor("agree")}"`));
  assert.ok(svg.includes(`fill="${SENTIMENT_POLL_NEUTRAL_ON_DARK}"`));
  assert.equal(svg.includes("hsl(var(--sentiment-choice-neutral))"), false);
  assert.ok(svg.includes(`fill="${getSentimentPollChoiceColor("disagree")}"`));
  assert.equal(svg.includes("Agree"), false);
  assert.equal(svg.includes("Neutral"), false);
  assert.equal(svg.includes("Disagree"), false);
  const pathCount = (svg.match(/<path/g) ?? []).length;
  assert.ok(pathCount >= 6, `expected >=6 path elements, got ${pathCount}`);

  const layout = getSentimentPollVotePillLayout();
  assert.ok(layout.VOTE_PILL_H > 70, `pill height ${layout.VOTE_PILL_H} expected >70`);
  const expectedH = Math.round(layout.VOTE_PILL_H);
  assert.ok(
    svg.includes(`height="${expectedH}"`),
    `SVG should include tall pill height ${expectedH}`,
  );
});

test("renderSentimentPollOgImageJpeg returns 1200x630 JPEG under 600KB", async () => {
  const jpeg = await renderSentimentPollOgImageJpeg(PLACEHOLDER_CTX);
  assert.ok(jpeg.length > 1000);
  const meta = await import("sharp").then((m) =>
    m.default(jpeg).metadata(),
  );
  assert.equal(meta.width, 1200);
  assert.equal(meta.height, 630);
  assert.ok(jpeg.length < 600_000);
});

test("renderSentimentPollOgImage returns 1200x630 PNG without remote images", async () => {
  const png = await renderSentimentPollOgImage(PLACEHOLDER_CTX);
  const meta = await import("sharp").then((m) =>
    m.default(png).metadata(),
  );
  assert.equal(meta.width, 1200);
  assert.equal(meta.height, 630);
});

async function nearWhiteFraction(
  jpeg: Buffer,
  region: { left: number; top: number; width: number; height: number },
): Promise<number> {
  const sharp = (await import("sharp")).default;
  const { data, info } = await sharp(jpeg)
    .extract(region)
    .raw()
    .toBuffer({ resolveWithObject: true });
  const channels = info.channels ?? 3;
  const pixels = info.width * info.height;
  let nearWhite = 0;
  for (let i = 0; i < pixels; i++) {
    const idx = i * channels;
    const r = data[idx]!;
    const g = data[idx + 1] ?? r;
    const b = data[idx + 2] ?? r;
    if (r > 200 && g > 200 && b > 200) nearWhite++;
  }
  return nearWhite / pixels;
}

async function redAccentFraction(
  jpeg: Buffer,
  region: { left: number; top: number; width: number; height: number },
): Promise<number> {
  const sharp = (await import("sharp")).default;
  const { data, info } = await sharp(jpeg)
    .extract(region)
    .raw()
    .toBuffer({ resolveWithObject: true });
  const channels = info.channels ?? 3;
  const pixels = info.width * info.height;
  let red = 0;
  for (let i = 0; i < pixels; i++) {
    const idx = i * channels;
    const r = data[idx]!;
    const g = data[idx + 1] ?? r;
    const b = data[idx + 2] ?? r;
    if (r > 140 && r > g + 40 && r > b + 40) red++;
  }
  return red / pixels;
}

async function greenAccentFraction(
  jpeg: Buffer,
  region: { left: number; top: number; width: number; height: number },
): Promise<number> {
  const sharp = (await import("sharp")).default;
  const { data, info } = await sharp(jpeg)
    .extract(region)
    .raw()
    .toBuffer({ resolveWithObject: true });
  const channels = info.channels ?? 3;
  const pixels = info.width * info.height;
  let green = 0;
  for (let i = 0; i < pixels; i++) {
    const idx = i * channels;
    const r = data[idx]!;
    const g = data[idx + 1] ?? r;
    const b = data[idx + 2] ?? r;
    if (g > 140 && g > r + 40 && g > b + 40) green++;
  }
  return green / pixels;
}

test("renderSentimentPollOgImageJpeg headline band has visible text", async () => {
  const jpeg = await renderSentimentPollOgImageJpeg(PLACEHOLDER_CTX);
  const frac = await nearWhiteFraction(jpeg, {
    left: 40,
    top: 450,
    width: 700,
    height: 80,
  });
  assert.ok(
    frac > 0.005,
    `headline near-white ${frac.toFixed(3)} too low`,
  );
});

test("renderSentimentPollOgImageJpeg vote pills stay green, white, and red", async () => {
  const jpeg = await renderSentimentPollOgImageJpeg({
    ...PLACEHOLDER_CTX,
    results: { agreePercent: 61, neutralPercent: 9, disagreePercent: 30 },
  });
  const band = { top: 510, height: 110 } as const;
  const greenFrac = await greenAccentFraction(jpeg, { left: 48, width: 340, ...band });
  const whiteFrac = await nearWhiteFraction(jpeg, { left: 430, width: 340, ...band });
  const redFrac = await redAccentFraction(jpeg, { left: 810, width: 340, ...band });
  assert.ok(greenFrac > 0.003, `Yes pill green ${greenFrac.toFixed(3)} too low`);
  assert.ok(whiteFrac > 0.003, `Not sure pill white ${whiteFrac.toFixed(3)} too low`);
  assert.ok(redFrac > 0.003, `No pill red ${redFrac.toFixed(3)} too low`);
});

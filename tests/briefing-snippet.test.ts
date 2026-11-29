import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import {
  BRIEFING_EXPAND_MS,
  BRIEFING_RELAXED_LINE_HEIGHT,
  briefingExpandLabel,
  briefingLineHeightPx,
  briefingSnippetMaxHeightPx,
  isBriefingTextTruncated,
  shouldOfferBriefingExpand,
  shouldShowBriefingVisitLink,
} from "../client/src/components/insights/briefingSnippet.ts";

const overview = readFileSync(
  new URL("../client/src/components/insights/OverviewTab.tsx", import.meta.url),
  "utf8",
);
const story = readFileSync(
  new URL("../server/services/insights/story.ts", import.meta.url),
  "utf8",
);
const briefing = readFileSync(
  new URL("../server/services/insights/story-briefing.ts", import.meta.url),
  "utf8",
);
const whyTrendingCard = readFileSync(
  new URL("../client/src/components/WhyTrendingCard.tsx", import.meta.url),
  "utf8",
);

function sliceBetween(source: string, start: string, end: string): string {
  const from = source.indexOf(start);
  const to = source.indexOf(end, from + start.length);
  assert.ok(from !== -1 && to !== -1, `missing slice ${start} … ${end}`);
  return source.slice(from, to);
}

const beat = sliceBetween(overview, "function BriefingBeat", "function BriefingBody");

describe("briefing snippet measurement", () => {
  it("reads a used pixel line-height and falls back to leading-relaxed", () => {
    assert.equal(briefingLineHeightPx("22.75px", 14), 22.75);
    assert.equal(briefingLineHeightPx("1.625", 14), 22.75);
    assert.equal(briefingLineHeightPx("normal", 14), 14 * BRIEFING_RELAXED_LINE_HEIGHT);
    assert.equal(briefingLineHeightPx("normal", Number.NaN), 14 * BRIEFING_RELAXED_LINE_HEIGHT);
  });

  it("collapses to three lines and ignores a beat that already fits", () => {
    assert.equal(briefingSnippetMaxHeightPx(22.4), Math.ceil(22.4 * 3));
    const collapsed = briefingSnippetMaxHeightPx(22);
    assert.equal(isBriefingTextTruncated(collapsed, 22), false);
    assert.equal(isBriefingTextTruncated(collapsed + 1, 22), false);
    assert.equal(isBriefingTextTruncated(collapsed + 2, 22), true);
    assert.equal(isBriefingTextTruncated(0, 22), false);
    assert.equal(isBriefingTextTruncated(80, 0), false);
  });

  it("offers expand only after a truncated measure, and visit-profile for short copy", () => {
    assert.equal(shouldOfferBriefingExpand(false, true), false);
    assert.equal(shouldOfferBriefingExpand(true, false), false);
    assert.equal(shouldOfferBriefingExpand(true, true), true);

    assert.equal(shouldShowBriefingVisitLink(false, true, false, false), false);
    assert.equal(shouldShowBriefingVisitLink(true, false, false, false), false);
    assert.equal(shouldShowBriefingVisitLink(true, true, false, false), true);
    assert.equal(shouldShowBriefingVisitLink(true, true, true, false), false);
    assert.equal(shouldShowBriefingVisitLink(true, true, true, true), true);
  });

  it("names the expand control after the person", () => {
    assert.equal(
      briefingExpandLabel(false, "Alice"),
      "Show the rest of why Alice is trending",
    );
    assert.equal(
      briefingExpandLabel(true, " Alice "),
      "Collapse why Alice is trending",
    );
    assert.equal(briefingExpandLabel(false, "  "), "Show the rest of this briefing");
    assert.equal(briefingExpandLabel(true, null), "Collapse this briefing");
  });
});

describe("Today's Briefing expand row", () => {
  it("reuses the profile why-trending summary instead of inventing copy", () => {
    assert.match(story, /whyTrending = payload\.summary/);
    assert.match(briefing, /if \(person\.whyTrending\) return person\.whyTrending/);
    assert.match(whyTrendingCard, /\{data\.summary\}/);
    assert.equal(overview.includes("/api/why-trending"), false);
    assert.match(beat, /linkifyBriefingText\(paragraph, people\)/);
  });

  it("expands the clamped beat with a button and keeps profile links", () => {
    assert.match(beat, /type="button"/);
    assert.match(beat, /aria-expanded=\{expanded\}/);
    assert.match(beat, /aria-controls=\{textId\}/);
    assert.match(beat, /line-clamp-3/);
    assert.equal(beat.includes("md:line-clamp-none"), false);
    assert.match(beat, /transition-\[max-height\] ease-out motion-reduce:transition-none/);
    assert.match(beat, /transitionDuration: `\$\{BRIEFING_EXPAND_MS\}ms`/);
    assert.equal(BRIEFING_EXPAND_MS, 300);
    assert.match(beat, /Visit profile/);
    assert.match(beat, /BRIEFING_VISIT_LINK_CLASS/);
    assert.match(
      overview,
      /BRIEFING_VISIT_LINK_CLASS =\s*"pointer-events-auto relative z-10 whitespace-nowrap text-sm text-blue-600 dark:text-blue-400 hover:underline"/,
    );
    assert.match(overview, /href=\{`\/person\/\$\{best\.person\.id\}`\}/);
    assert.match(overview, /href=\{`\/person\/\$\{lead\.id\}`\}/);
    assert.match(beat, /items-start/);
    assert.equal(beat.includes("md:items-center"), false);
  });
});

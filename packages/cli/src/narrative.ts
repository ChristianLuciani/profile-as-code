/**
 * #583: narrative coverage — the advisory half of "a brand that stops at facts
 * has a profile it cannot publish". Every CLAIMED handle on a targeted PASTE
 * CHANNEL must have a `bios[]` row in the resolved lang: a handle you can log
 * into but cannot fill is the exact state the dogfood shipped (green pipeline,
 * zero publishable text).
 *
 * Scope (review passes 1-2, operator decision): paste channels only — a
 * git/api-deploy surface (github-org, github-readme) deploys itself and its
 * render may not read narrative rows at all, so advising rows there would
 * silence the signal without substance. And bios[] in the resolved lang only —
 * every paste channel's render consumes bios[] (the shared paste core
 * publishes exactly one bio row; substack and the monetization renderers read
 * bios[] too), and compile() filters by EXACT platform+lang, so a bio declared
 * only in another lang cannot clear the advisory. ONE home for both decisions:
 * `isPasteChannel` / `hasNarrativeText` in publication.ts.
 *
 * Advisory like `text/same-across-platforms`: WARN-only, one finding per
 * platform, never fails the command (D12: facts warn, schema fails). The rule
 * reads the same targeted-surface set `fact-present` and `build` read (ONE
 * home: `targetedSurfaces` in publication.ts).
 */

import type { Lang, LoadedProfile } from "@profile-as-code/core";
import { hasNarrativeText, isPasteChannel, targetedSurfaces } from "./publication.js";

export interface NarrativeCoverageFinding {
  code: "check/narrative-coverage";
  severity: "warn";
  message: string;
  path: string;
}

/** The finding path for a platform — ONE home for the `socialHandles:<p>`
 *  format: the advisory writes it here and `check`'s platform filter reads it
 *  (check.ts), so a format change cannot silently empty the filtered section. */
export function narrativeFindingPath(platform: string): string {
  return `socialHandles:${platform}`;
}

export function narrativeCoverageFindings(
  profile: LoadedProfile,
  lang: Lang,
): NarrativeCoverageFinding[] {
  const claimed = (profile.socialHandles ?? []).filter((handle) => handle.status === "claimed");
  if (claimed.length === 0) return [];
  const targeted = new Set(targetedSurfaces(profile));

  const byPlatform = new Map<string, string[]>();
  for (const handle of claimed) {
    const handles = byPlatform.get(handle.platform) ?? [];
    handles.push(`@${handle.handle}`);
    byPlatform.set(handle.platform, handles);
  }

  const findings: NarrativeCoverageFinding[] = [];
  for (const [platform, handles] of [...byPlatform].sort(([a], [b]) => a.localeCompare(b))) {
    if (!targeted.has(platform) || !isPasteChannel(platform)) continue;
    if (hasNarrativeText(profile, platform, lang)) continue;
    findings.push({
      code: "check/narrative-coverage",
      severity: "warn",
      message: `${platform}: claimed ${handles.join(", ")} has no bio to paste in lang ${lang} — declare bios[] with platform: ${platform} and lang: ${lang} (a handle you can log into but cannot fill)`,
      path: narrativeFindingPath(platform),
    });
  }
  return findings;
}

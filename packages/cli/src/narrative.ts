/**
 * #583: narrative coverage — the advisory half of "a brand that stops at facts
 * has a profile it cannot publish". Every CLAIMED handle whose platform the
 * workspace targets must have at least one `bios[]` or `headlines[]` row: a
 * handle you can log into but cannot fill is the exact state the dogfood
 * shipped (green pipeline, zero publishable text).
 *
 * Advisory like `text/same-across-platforms`: WARN-only, one finding per
 * platform, never fails the command (D12: facts warn, schema fails). The rule
 * reads the same targeted-surface set `fact-present` and `build` read (ONE
 * home: `targetedSurfaces` in publication.ts).
 */

import type { LoadedProfile } from "@profile-as-code/core";
import { targetedSurfaces } from "./publication.js";

export interface NarrativeCoverageFinding {
  code: "check/narrative-coverage";
  severity: "warn";
  message: string;
  path: string;
}

export function narrativeCoverageFindings(profile: LoadedProfile): NarrativeCoverageFinding[] {
  const claimed = (profile.socialHandles ?? []).filter((handle) => handle.status === "claimed");
  if (claimed.length === 0) return [];
  const targeted = new Set(targetedSurfaces(profile));
  const withText = new Set<string>();
  for (const bio of profile.bios ?? []) withText.add(bio.platform);
  for (const headline of profile.headlines ?? []) withText.add(headline.platform);

  const byPlatform = new Map<string, string[]>();
  for (const handle of claimed) {
    const handles = byPlatform.get(handle.platform) ?? [];
    handles.push(`@${handle.handle}`);
    byPlatform.set(handle.platform, handles);
  }

  const findings: NarrativeCoverageFinding[] = [];
  for (const [platform, handles] of [...byPlatform].sort(([a], [b]) => a.localeCompare(b))) {
    if (!targeted.has(platform) || withText.has(platform)) continue;
    findings.push({
      code: "check/narrative-coverage",
      severity: "warn",
      message: `${platform}: claimed ${handles.join(", ")} has no bio or headline to paste — declare bios[] with platform: ${platform} or headlines[] with platform: ${platform} (a handle you can log into but cannot fill)`,
      path: `socialHandles:${platform}`,
    });
  }
  return findings;
}

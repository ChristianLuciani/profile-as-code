import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { linkIconFindings, load, PLATFORM_ICONS, PLATFORMS } from "../src/index.js";

const fixture = (name: string) => fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url));

/** A profile slice carrying only what the rule reads. */
const withLinks = (links: { platform?: string; url: string }[]) => ({
  identity: { name: "Elena Vasquez", links },
});

describe("PLATFORM_ICONS — the registry projection (#511)", () => {
  it("projects the icon block of the badgeable rows", () => {
    // The eight platforms the retired renderer table carried, plus the row whose
    // body this engine renders. Values are the moved ones, not new claims.
    expect(PLATFORM_ICONS.github).toEqual({ slug: "github", color: "181717", label: "GitHub" });
    expect(PLATFORM_ICONS.substack).toEqual({
      slug: "substack",
      color: "FF6719",
      label: "Substack",
    });
    expect(PLATFORM_ICONS.website).toEqual({ slug: "github", color: "111111", label: "Website" });
  });

  it("pins every moved value, including the three the README golden does not exercise", () => {
    // The golden fixture links only github/linkedin/x/orcid/substack; these three
    // moved too, so a wrong hex or slug in their rows would have passed every
    // gate (fresh review of #512, F7). `researchgate`/`scholar` are pinned to the
    // Simple Icons data their rows cite; `orcid` too. `linkedin` and `website` are
    // [MI] rows — Simple Icons ships no LinkedIn entry — so for those the pin is
    // byte-parity with the retired table, not a source claim.
    expect(PLATFORM_ICONS.researchgate).toEqual({
      slug: "researchgate",
      color: "00CCBB",
      label: "ResearchGate",
    });
    expect(PLATFORM_ICONS.scholar).toEqual({
      slug: "googlescholar",
      color: "4285F4",
      label: "Scholar",
    });
    expect(PLATFORM_ICONS.orcid).toEqual({ slug: "orcid", color: "A6CE39", label: "ORCID" });
    expect(PLATFORM_ICONS.linkedin).toEqual({
      slug: "linkedin",
      color: "0A66C2",
      label: "LinkedIn",
    });
    expect(PLATFORM_ICONS.x).toEqual({ slug: "X", color: "000000", label: "X" });
  });

  it("never carries a '#' in a color (the badge URL interpolates the value)", () => {
    for (const [platform, icon] of Object.entries(PLATFORM_ICONS)) {
      expect(icon.color, platform).toMatch(/^[0-9A-Fa-f]{6}$/);
    }
  });
});

describe("linkIconFindings(profile) — icon coverage (#511)", () => {
  it("stays quiet when every declared link platform has icon metadata", () => {
    const profile = load(fixture("minimal"));
    expect(linkIconFindings(profile)).toEqual([]);
  });

  it("warns, naming the platform and the link path, when a platform has none", () => {
    const findings = linkIconFindings(
      withLinks([
        { platform: "github", url: "https://github.com/e" },
        { platform: "myspace", url: "https://myspace.com/e" },
      ]),
    );
    expect(findings).toHaveLength(1);
    const [finding] = findings;
    expect(finding?.code).toBe("check/link-platform-icon");
    expect(finding?.severity).toBe("warn");
    expect(finding?.message).toContain('"myspace"');
    expect(finding?.path).toBe("identity.links[1].platform");
  });

  it("reports a platform once, however many links name it", () => {
    const findings = linkIconFindings(
      withLinks([
        { platform: "myspace", url: "https://myspace.com/e" },
        { platform: "myspace", url: "https://myspace.com/other" },
      ]),
    );
    expect(findings).toHaveLength(1);
    expect(findings[0]?.path).toBe("identity.links[0].platform");
  });

  it("ignores a link with no platform (a URL-only row is not a badge subject)", () => {
    expect(linkIconFindings(withLinks([{ url: "https://example.com/cv" }]))).toEqual([]);
  });
});

describe("icon coverage of the member rows (#575)", () => {
  /**
   * The member rows whose badge draws NO mark because no accessible source
   * carries one: Simple Icons never shipped them (checked 5.0.0 through
   * 16.40.0) and their brand pages are not machine-readable. RECORDED, not
   * silent — the assertion below pins this exact set, so a member row that
   * arrives without an icon fails instead of joining a growing gap.
   */
  const NO_SOURCED_MARK: readonly string[] = ["hotmart", "moltbook", "nostr", "skool", "whop"];

  it("covers every member row except the rows recorded as having no source", () => {
    const uncovered = PLATFORMS.filter((platform) => PLATFORM_ICONS[platform] === undefined);
    expect([...uncovered].sort()).toEqual([...NO_SOURCED_MARK].sort());
  });

  it("badges a backlog link target too — the registry row decides, not the schema enum", () => {
    // The rule's scope is `PLATFORM_ICONS`, and that projection carries the four
    // `identity` backlog rows as well (evidence F1 of the #575 review): `orcid`
    // is not a member whose BODY this engine renders, and it still draws a badge.
    expect(PLATFORM_ICONS.orcid).toBeDefined();
    const profile = withLinks([
      { platform: "orcid", url: "https://orcid.org/0000-0001-2345-6789" },
    ]);
    expect(linkIconFindings(profile)).toEqual([]);
  });

  it("warns for a registry row that carries no icon — a backlog row, not just an unknown name", () => {
    // The other half of the same evidence: the warn set is NOT closed at the
    // recorded member rows. `gofundme` is a real backlog row with no mark, and
    // the rule has to name it exactly as it names `myspace`.
    const findings = linkIconFindings(
      withLinks([{ platform: "gofundme", url: "https://gofundme.com/f/x" }]),
    );
    expect(findings).toHaveLength(1);
    expect(findings[0]?.message).toContain('"gofundme"');
    expect(findings[0]?.path).toBe("identity.links[0].platform");
  });

  it("stays quiet for the channel the engine actually renders (github-org)", () => {
    // The dogfood's honest declaration: `github-org` is the member whose body
    // this engine renders, so THIS is the name that must not warn (#575).
    const profile = withLinks([{ platform: "github-org", url: "https://github.com/acme" }]);
    expect(linkIconFindings(profile)).toEqual([]);
    expect(PLATFORM_ICONS["github-org"]).toEqual({
      slug: "github",
      color: "181717",
      label: "GitHub",
    });
  });
});

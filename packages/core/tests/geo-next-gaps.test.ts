/**
 * nextGaps (#577, SPEC §8): the report projects its three highest-weight
 * unmet gaps — data already computed, never a new metric and never a second
 * score. Score arithmetic is untouched; cite.test.ts's pinned numbers guard
 * that (they must pass unchanged).
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { geoCheck, projectNextGaps } from "../src/geo.js";
import type { GeoCheck } from "../src/index.js";
import { load } from "../src/index.js";

function makeWorkspace(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), "pasco-next-gaps-"));
  const facts = join(dir, "facts");
  mkdirSync(facts, { recursive: true });
  for (const [name, body] of Object.entries(files)) {
    writeFileSync(join(facts, name), body, "utf8");
  }
  return dir;
}

const clean = (dir: string) => rmSync(dir, { recursive: true, force: true });

const check = (overrides: Partial<GeoCheck> & { code: string }): GeoCheck => ({
  label: "x",
  score: 1,
  weight: 0.1,
  detail: "d",
  ...overrides,
});

describe("projectNextGaps (#577)", () => {
  it("orders by weight descending, ties by score ascending then code", () => {
    const gaps = projectNextGaps([
      check({ code: "geo/a", weight: 0.12, score: 0.5 }),
      check({ code: "geo/b", weight: 0.12, score: 0 }),
      check({ code: "geo/c", weight: 0.06, score: 0 }),
      check({ code: "geo/d", weight: 0.2, score: 1 }), // met — excluded
      check({ code: "geo/e", weight: 0.3, score: 0, applicable: false }), // N/A — excluded
    ]);
    expect(gaps.map((g) => g.code)).toEqual(["geo/b", "geo/a", "geo/c"]);
    expect(gaps[0]).toEqual({ code: "geo/b", weight: 0.12, detail: "d" });
  });

  it("takes at most three and carries the check's own detail", () => {
    const gaps = projectNextGaps([
      check({ code: "geo/a", weight: 0.4, score: 0, detail: "da" }),
      check({ code: "geo/b", weight: 0.3, score: 0, detail: "db" }),
      check({ code: "geo/c", weight: 0.2, score: 0, detail: "dc" }),
      check({ code: "geo/d", weight: 0.1, score: 0, detail: "dd" }),
    ]);
    expect(gaps.map((g) => g.code)).toEqual(["geo/a", "geo/b", "geo/c"]);
    expect(gaps.map((g) => g.detail)).toEqual(["da", "db", "dc"]);
  });

  it("returns an empty list when every applicable check is met", () => {
    expect(
      projectNextGaps([
        check({ code: "geo/a" }),
        check({ code: "geo/b", applicable: false, score: 0 }),
      ]),
    ).toEqual([]);
  });
});

describe("geoCheck projects nextGaps from its own checks (#577)", () => {
  it("pins the identity-only workspace's three gaps exactly", () => {
    const dir = makeWorkspace({ "identity.yaml": "name: Someone\n" });
    try {
      const report = geoCheck(load(dir));
      // weight 0.12 tie (both score 0) breaks by code; the 0.06 tie between
      // canonical-definition and faq-coverage breaks the same way.
      expect(report.nextGaps.map((g) => g.code)).toEqual([
        "geo/sameas-links",
        "geo/semantic-anchors",
        "geo/canonical-definition",
      ]);
      expect(report.nextGaps.map((g) => g.weight)).toEqual([0.12, 0.12, 0.06]);
      // every entry projects its own check — same weight, same detail
      for (const gap of report.nextGaps) {
        const source = report.checks.find((c) => c.code === gap.code);
        expect(source?.applicable).not.toBe(false);
        expect(source?.score).toBeLessThan(1);
        expect(gap.weight).toBe(source?.weight);
        expect(gap.detail).toBe(source?.detail);
      }
      // and the projection always matches a recomputation over report.checks
      expect(report.nextGaps).toEqual(projectNextGaps(report.checks));
    } finally {
      clean(dir);
    }
  });

  it("carries nextGaps for a brand workspace too (wording branches, math does not)", () => {
    const dir = makeWorkspace({
      "flavor.yaml": "brand\n",
      "identity.yaml": "name: Topia Press\n",
    });
    try {
      const report = geoCheck(load(dir));
      expect(report.nextGaps.length).toBeGreaterThan(0);
      expect(report.nextGaps.length).toBeLessThanOrEqual(3);
      expect(report.nextGaps).toEqual(projectNextGaps(report.checks));
    } finally {
      clean(dir);
    }
  });
});

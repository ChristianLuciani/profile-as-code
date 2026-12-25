/**
 * #583: the narrative axis — a brand that stops at facts has a profile it
 * cannot publish, and no surface may read that as success.
 *
 *  - the brand scaffold names bios[]/headlines[] with commented rows;
 *  - build's zero-text line names the consequence and the field per TARGETED
 *    PASTE CHANNEL and lang ("no bio to paste — declare bios[] with platform:
 *    X and lang: Y"); a targeted git-deploy surface keeps the #396 facts note
 *    WITHOUT a declare-advice (its render may not read narrative rows at all);
 *    untargeted platforms keep the generic parenthetical;
 *  - status exposes the narrative axis per targeted paste channel in the
 *    resolved lang (no-text / text / published), in text and --json;
 *  - check gains the advisory check/narrative-coverage row (warn-only), scoped
 *    to paste channels and the resolved lang, with the path format in ONE home.
 *
 * Scope verified against the render paths (review passes 1-2, operator
 * decision): every paste channel's render consumes bios[] only (the shared
 * paste core publishes exactly one bio row; substack and the monetization
 * renderers read bios[] too), and compile filters by exact platform+lang — so
 * the predicate is a bios[] row for the platform in the resolved lang, and a
 * git/api surface (github-org, github-readme) is outside the axis entirely.
 *
 * The dogfood end state (green pipeline, zero texts) is reproduced here and
 * reported as a gap, not as success. Offline: dist CLI + temp workspaces.
 */

import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";

const __dirname = dirname(fileURLToPath(import.meta.url));
const CLI = join(__dirname, "..", "dist", "index.js");

const roots: string[] = [];
function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "pasco-narrative-"));
  roots.push(dir);
  return dir;
}
afterAll(() => {
  for (const dir of roots) rmSync(dir, { recursive: true, force: true });
});

function run(args: string[]): { code: number; stdout: string; stderr: string } {
  const res = spawnSync(process.execPath, [CLI, ...args], { encoding: "utf8", timeout: 15_000 });
  if (res.error !== undefined) throw res.error;
  return { code: res.status ?? -1, stdout: res.stdout ?? "", stderr: res.stderr ?? "" };
}

/** The dogfood end state: a brand workspace with a CLAIMED paste channel and
 *  zero narrative rows — green pipeline, nothing to paste. */
function dogfoodWorkspace(): string {
  const dir = join(tempDir(), "ws");
  const init = run(["init", "--flavor", "brand", dir]);
  expect(init.code, init.stderr).toBe(0);
  writeFileSync(
    join(dir, "facts", "socialHandles.yaml"),
    "- platform: facebook\n  handle: yourbrand\n  status: claimed\n  url: https://facebook.com/yourbrand\n",
    "utf8",
  );
  return dir;
}

function declareBio(ws: string, lang = "en"): void {
  writeFileSync(
    join(ws, "facts", "bios.yaml"),
    `- platform: facebook\n  lang: ${lang}\n  length: short\n  text: Your Brand on Facebook\n`,
    "utf8",
  );
}

interface NarrativeEntry {
  surface: string;
  state: string;
}

function statusJson(ws: string): { narrative?: NarrativeEntry[] } {
  const res = run(["status", "--json", "--workspace", ws]);
  expect(res.code, res.stderr).toBe(0);
  return (JSON.parse(res.stdout) as { data: { narrative?: NarrativeEntry[] } }).data;
}

function checkNarrative(
  ws: string,
  platform?: string,
): { code: string; message: string; path: string }[] {
  const args = platform === undefined ? ["check", "--json"] : ["check", platform, "--json"];
  const c = run([...args, "--workspace", ws]);
  expect(c.code, c.stderr).toBe(0);
  const data = (
    JSON.parse(c.stdout) as {
      data: { narrativeCoverage?: { code: string; message: string; path: string }[] };
    }
  ).data;
  return (data.narrativeCoverage ?? []).filter((f) => f.code === "check/narrative-coverage");
}

describe("narrative axis (#583)", () => {
  it("the brand scaffold names bios[] and headlines[] with commented rows", () => {
    const dir = join(tempDir(), "ws");
    expect(run(["init", "--flavor", "brand", dir]).code).toBe(0);
    const bios = readFileSync(join(dir, "facts", "bios.yaml"), "utf8");
    expect(bios).toContain("short | medium | long");
    expect(bios).toContain("platform:");
    expect(bios).toContain("lang:");
    const headlines = readFileSync(join(dir, "facts", "headlines.yaml"), "utf8");
    expect(headlines).toContain("platform:");
    expect(headlines).toContain("lang:");
  });

  it("build on a targeted paste channel says 'no bio to paste' + the field and lang, exit 0", () => {
    const ws = dogfoodWorkspace();
    const b = run(["build", "facebook", "--workspace", ws]);
    expect(b.code, b.stderr).toBe(0);
    expect(b.stdout).toContain(
      "no bio to paste — declare bios[] with platform: facebook and lang: en",
    );
  });

  it("build on a targeted git-deploy surface keeps the facts note WITHOUT a declare-advice", () => {
    const ws = dogfoodWorkspace();
    writeFileSync(
      join(ws, "facts", "socialHandles.yaml"),
      "- platform: github-org\n  handle: yourbrand\n  status: claimed\n  url: https://github.com/yourbrand\n",
      "utf8",
    );
    const b = run(["build", "github-org", "--workspace", ws]);
    expect(b.code, b.stderr).toBe(0);
    expect(b.stdout).toContain("the artifact is still written from the declared facts");
    // The github-org render reads no narrative rows: advising bios[] there
    // would silence the axis without changing the artifact.
    expect(b.stdout).not.toContain("declare bios[] with platform: github-org");
    expect(b.stdout).toContain("deploys automatically");
  });

  it("build on an untargeted platform keeps the generic parenthetical", () => {
    const ws = dogfoodWorkspace();
    const b = run(["build", "mastodon", "--workspace", ws]);
    expect(b.code, b.stderr).toBe(0);
    expect(b.stdout).toContain("(0 base texts — bios/headlines");
    expect(b.stdout).not.toContain("no bio to paste");
  });

  it("status reports the dogfood end state as a gap: facebook no-text", () => {
    const ws = dogfoodWorkspace();
    const data = statusJson(ws);
    expect(data.narrative?.find((n) => n.surface === "facebook")?.state).toBe("no-text");
    const text = run(["status", "--workspace", ws]);
    expect(text.stdout).toContain("facebook: no-text");
  });

  it("status distinguishes text (declared, no record) from published (record exists)", () => {
    const ws = dogfoodWorkspace();
    declareBio(ws);
    // Declared but no ledger record → "text".
    expect(statusJson(ws).narrative?.find((n) => n.surface === "facebook")?.state).toBe("text");
    // A ledger record on the surface → "published". The sync axis separately
    // reports stale/in-sync; the narrative axis only asks whether a text
    // exists and a record exists.
    writeFileSync(
      join(ws, "facts", "deployments.yaml"),
      [
        "identity:",
        "  facebook:",
        "    deployedAt: 2026-12-08T10:00:00Z",
        `    contentHash: ${"a".repeat(64)}`,
        "    source: manual",
        "",
      ].join("\n"),
      "utf8",
    );
    expect(statusJson(ws).narrative?.find((n) => n.surface === "facebook")?.state).toBe(
      "published",
    );
  });

  it("a git-deploy surface stays OUT of the axis and the advisory (nothing to paste)", () => {
    const ws = dogfoodWorkspace();
    writeFileSync(
      join(ws, "facts", "socialHandles.yaml"),
      "- platform: github-org\n  handle: yourbrand\n  status: claimed\n  url: https://github.com/yourbrand\n",
      "utf8",
    );
    // status: github-org is targeted (claimed handle) but not a paste channel.
    const data = statusJson(ws);
    expect(data.narrative?.find((n) => n.surface === "github-org")).toBeUndefined();
    // check: no advisory for github-org either.
    expect(checkNarrative(ws).map((f) => f.path)).not.toContain("socialHandles:github-org");
  });

  it("a bio declared only in another lang cannot read as success (resolved lang)", () => {
    const ws = dogfoodWorkspace();
    declareBio(ws, "es"); // bio exists, but only in es — the resolved lang is en
    // status: still no-text in the resolved lang.
    expect(statusJson(ws).narrative?.find((n) => n.surface === "facebook")?.state).toBe("no-text");
    // check: the advisory fires and names the missing lang.
    const findings = checkNarrative(ws);
    expect(findings).toHaveLength(1);
    expect(findings[0]?.message).toContain("no bio to paste in lang en");
    expect(findings[0]?.message).toContain("declare bios[] with platform: facebook and lang: en");
    // build: the advice names the lang too.
    const b = run(["build", "facebook", "--workspace", ws]);
    expect(b.stdout).toContain("declare bios[] with platform: facebook and lang: en");
    // With the workspace default switched to es, the same bio clears all three.
    writeFileSync(join(ws, ".pascorc"), '{"workspace": ".", "defaults": {"lang": "es"}}\n', "utf8");
    expect(statusJson(ws).narrative?.find((n) => n.surface === "facebook")?.state).toBe("text");
    expect(checkNarrative(ws)).toHaveLength(0);
  });

  it("check gains the advisory row: claimed handle with no text → one warn, exit 0", () => {
    const ws = dogfoodWorkspace();
    const findings = checkNarrative(ws);
    expect(findings).toHaveLength(1);
    expect(findings[0]?.message).toContain("declare bios[] with platform: facebook and lang: en");
    expect(findings[0]?.path).toBe("socialHandles:facebook");
    // With a bio declared, the advisory clears.
    declareBio(ws);
    expect(checkNarrative(ws)).toHaveLength(0);
  });

  it("the platform-filtered check keeps the advisory with the ONE-home path format", () => {
    const ws = dogfoodWorkspace();
    // Filtered branch with a REAL finding on the addressed platform: the path
    // format is written by narrative.ts and read by check.ts (ONE home), so
    // the filter must match.
    const findings = checkNarrative(ws, "facebook");
    expect(findings).toHaveLength(1);
    expect(findings[0]?.path).toBe("socialHandles:facebook");
    // A filter on a platform with no claimed handle finds nothing.
    expect(checkNarrative(ws, "mastodon")).toHaveLength(0);
  });
});

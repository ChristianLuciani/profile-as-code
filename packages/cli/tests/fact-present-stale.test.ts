/**
 * #578: the fact-present text finding distinguishes the cause — an artifact
 * that predates the current facts/ says "run pasco build first" BEFORE
 * suggesting hand-editing; an artifact no facts file is newer than says the
 * difference is hand-editing. Both branches get a fixture with explicit
 * mtimes (filesystem metadata, never a clock), plus the no-artifact branch
 * (not run, never OK).
 *
 * Offline: dist CLI + temp workspaces, same pattern as not-buildable.test.ts.
 */

import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { NON_RENDER_ROOTS, RENDER_FEEDING_ROOTS } from "../src/fact-present.js";
import { artifactPath } from "../src/publication.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const CLI = join(__dirname, "..", "dist", "index.js");
const SCHEMA = join(__dirname, "..", "..", "..", "schema", "profile.schema.json");

const created: string[] = [];
afterAll(() => {
  for (const dir of created) rmSync(dir, { recursive: true, force: true });
});

function run(args: string[]): { code: number; stdout: string } {
  const res = spawnSync(process.execPath, [CLI, ...args], { encoding: "utf8", timeout: 15_000 });
  if (res.error !== undefined) throw res.error;
  return { code: res.status ?? -1, stdout: res.stdout ?? "" };
}

/** A workspace whose catalog declares the fact-present premise for every
 *  surface, with one mastodon bio (a manual-paste surface). */
function workspace(bioText: string): string {
  const dir = mkdtempSync(join(tmpdir(), "pasco-fact-stale-"));
  created.push(dir);
  mkdirSync(join(dir, "content"), { recursive: true });
  writeFileSync(join(dir, "content", "identity.yaml"), "name: Elena Vasquez\n", "utf8");
  writeFileSync(
    join(dir, "content", "bios.yaml"),
    `- platform: mastodon\n  lang: en\n  length: short\n  text: ${bioText}\n`,
    "utf8",
  );
  writeFileSync(
    join(dir, "content", "checks.yaml"),
    "- platform: all\n  rule: fact-present\n  value: true\n",
    "utf8",
  );
  return dir;
}

interface Finding {
  code: string;
  message: string;
}

interface FactPresentData {
  findings: Finding[];
  notRun: string[];
  checked: string[];
}

function factPresent(ws: string): FactPresentData {
  const res = run(["check", "mastodon", "--json", "--workspace", ws]);
  expect(res.code).toBe(0);
  return (JSON.parse(res.stdout) as { data: { factPresent: FactPresentData } }).data.factPresent;
}

/** Pin mtimes: every SSOT file at `factsAt`, the artifact at `artifactAt`
 *  (epoch ms). Called AFTER all writes so nothing re-stamps them. */
function pinMtimes(ws: string, factsAt: number, artifactAt: number): void {
  const when = (ms: number) => new Date(ms);
  for (const f of ["identity.yaml", "bios.yaml", "checks.yaml"]) {
    utimesSync(join(ws, "content", f), when(factsAt), when(factsAt));
  }
  utimesSync(artifactPath(ws, "mastodon"), when(artifactAt), when(artifactAt));
}

describe("fact-present text finding — stale vs hand-edited (#578)", () => {
  it("artifact older than the facts → 'run pasco build first' before hand-editing", () => {
    const ws = workspace("Elena builds software");
    expect(run(["build", "mastodon", "--workspace", ws]).code).toBe(0);
    // Edit the facts AFTER the build — prose only, no URL/date/number tokens,
    // so only the whole-file question can catch the difference.
    writeFileSync(
      join(ws, "content", "bios.yaml"),
      "- platform: mastodon\n  lang: en\n  length: short\n  text: Elena builds tools\n",
      "utf8",
    );
    pinMtimes(ws, 2_000_000, 1_000_000); // facts newer than the artifact
    const findings = factPresent(ws).findings.filter(
      (f) => f.code === "fact-present/text-not-in-ssot",
    );
    expect(findings).toHaveLength(1);
    expect(findings[0]?.message).toContain("run pasco build first");
    expect(findings[0]?.message).toContain("predates");
  });

  it("artifact newer than every facts file → the difference is hand-editing", () => {
    const ws = workspace("Elena builds software");
    expect(run(["build", "mastodon", "--workspace", ws]).code).toBe(0);
    // Hand-edit the artifact (prose only), then pin it NEWER than the facts.
    writeFileSync(artifactPath(ws, "mastodon"), "Elena builds rockets\n", "utf8");
    pinMtimes(ws, 1_000_000, 2_000_000); // artifact newer than the facts
    const findings = factPresent(ws).findings.filter(
      (f) => f.code === "fact-present/text-not-in-ssot",
    );
    expect(findings).toHaveLength(1);
    expect(findings[0]?.message).toContain("hand-editing");
    expect(findings[0]?.message).not.toContain("predates");
  });

  it("no artifact on disk → the rule reports not run, never OK", () => {
    const ws = workspace("Elena builds software");
    const data = factPresent(ws);
    expect(data.notRun).toContain("mastodon");
    expect(data.checked).not.toContain("mastodon");
    expect(data.findings).toEqual([]);
  });

  it("a newer deployments ledger never reads as 'the artifact predates the facts'", () => {
    const ws = workspace("Elena builds software");
    expect(run(["build", "mastodon", "--workspace", ws]).code).toBe(0);
    // Hand-edit the artifact (prose only) — the difference is hand-editing.
    writeFileSync(artifactPath(ws, "mastodon"), "Elena builds rockets\n", "utf8");
    // The deploy ledger lives in the same directory but never feeds a render.
    writeFileSync(
      join(ws, "content", "deployments.yaml"),
      [
        "identity:",
        "  mastodon:",
        "    deployedAt: 2026-01-01T00:00:00Z",
        `    contentHash: ${"a".repeat(64)}`,
        "    source: manual",
        "",
      ].join("\n"),
      "utf8",
    );
    // Pin: facts oldest, artifact newer, the ledger NEWEST of all — it must
    // not flip the branch, because only a file the render reads counts.
    const when = (ms: number) => new Date(ms);
    for (const f of ["identity.yaml", "bios.yaml", "checks.yaml"]) {
      utimesSync(join(ws, "content", f), when(1_000_000), when(1_000_000));
    }
    utimesSync(artifactPath(ws, "mastodon"), when(2_000_000), when(2_000_000));
    utimesSync(join(ws, "content", "deployments.yaml"), when(3_000_000), when(3_000_000));
    const findings = factPresent(ws).findings.filter(
      (f) => f.code === "fact-present/text-not-in-ssot",
    );
    expect(findings).toHaveLength(1);
    expect(findings[0]?.message).toContain("hand-editing");
    expect(findings[0]?.message).not.toContain("predates");
    expect(findings[0]?.message).not.toContain("run pasco build first");
  });
});

describe("newestFactsMtime root classification — the mechanical guard", () => {
  it("every schema root is classified exactly once — a new root fails CI until classified", () => {
    const schema = JSON.parse(readFileSync(SCHEMA, "utf8")) as {
      properties: Record<string, unknown>;
    };
    const roots = Object.keys(schema.properties).sort();
    const feeding = [...RENDER_FEEDING_ROOTS].sort();
    const nonRender = [...NON_RENDER_ROOTS].sort();
    // Disjoint: no root is both counted and excluded.
    expect(feeding.filter((r) => nonRender.includes(r))).toEqual([]);
    // The union covers the schema exactly: an unclassified new root fails here.
    expect([...feeding, ...nonRender].sort()).toEqual(roots);
  });

  it("the excluded roots are the verified non-render ones (ledger, catalog, log)", () => {
    // credentials/artifacts/skills are NOT excluded: the github-readme renderer
    // reads them (index.ts:286,323,343-356), so editing them CAN stale that
    // artifact and must keep flipping the branch to "run pasco build first".
    expect(NON_RENDER_ROOTS).toEqual([
      "deployments",
      "releases",
      "checks",
      "languages",
      "education",
      "achievements",
    ]);
    expect(RENDER_FEEDING_ROOTS).toContain("credentials");
    expect(RENDER_FEEDING_ROOTS).toContain("artifacts");
    expect(RENDER_FEEDING_ROOTS).toContain("skills");
  });
});

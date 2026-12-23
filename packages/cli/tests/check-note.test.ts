/**
 * check.note provenance (v2.1, #581) — the CLI half.
 *
 * The issue's dogfood failure: an agent wrote cap rows from memory — no source,
 * no tier, an explicit claim of verification that never happened — and they
 * passed `validate` silently, then policed the user's real text via
 * `pasco check`. The schema now refuses a note without a tier token and a full
 * date (D12 fail-on-schema), and the failure message quotes the rule and the
 * one-line fix.
 *
 * Two halves here: the SHIPPED catalog must comply (a test pins it so the
 * pattern cannot be loosened by example — issue Expected 3), and the command
 * surface must quote the rule at the failure site (Expected 1).
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { parse } from "yaml";
import { DEFAULT_CHECKS_YAML } from "../src/default-checks.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const CLI = join(__dirname, "..", "dist", "index.js");

/** The contract pattern, mirrored from schema/profile.schema.json $defs/check.note
 *  (v2.1, #581; calendar-shaped date tightened per PR #601 review F5): a tier token
 *  AND a calendar-shaped date (month 01-12, day 01-31, not flanked by digits), in any
 *  order. Residual declared: the regex is not a calendar — 2026-02-30 passes. */
const TIER_AND_DATE =
  /^(?=[\s\S]*\[(OFICIAL|WEB|MI|INF|\?)\])(?=[\s\S]*(?<!\d)\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])(?!\d))/;

const tempDirs: string[] = [];
afterAll(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

interface RunResult {
  code: number;
  stdout: string;
  stderr: string;
}

function run(args: string[]): RunResult {
  const res = spawnSync(process.execPath, [CLI, ...args], {
    encoding: "utf8",
    timeout: 30_000,
  });
  if (res.error !== undefined) throw res.error;
  return { code: res.status ?? -1, stdout: res.stdout ?? "", stderr: res.stderr ?? "" };
}

function workspaceWithNote(note: string): string {
  const dir = mkdtempSync(join(tmpdir(), "pasco-check-note-"));
  tempDirs.push(dir);
  mkdirSync(join(dir, "facts"), { recursive: true });
  writeFileSync(join(dir, "facts", "identity.yaml"), "name: Example\n", "utf8");
  writeFileSync(
    join(dir, "facts", "checks.yaml"),
    `- id: cap\n  platform: github-readme\n  rule: max-chars\n  value: 100\n  note: "${note}"\n`,
    "utf8",
  );
  return dir;
}

describe("the shipped DEFAULT_CHECKS_YAML complies with the check.note pattern (#581)", () => {
  it("every shipped row carries a tier token and a full date", () => {
    const rows = parse(DEFAULT_CHECKS_YAML) as { id?: string; note?: string }[];
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      expect(row.note, `row ${row.id ?? "?"} carries no note`).toBeDefined();
      expect(
        TIER_AND_DATE.test(row.note as string),
        `non-compliant shipped note on ${row.id ?? "?"}: ${row.note}`,
      ).toBe(true);
    }
  });
});

describe("pasco validate quotes the rule at the failure site (#581)", () => {
  it("a provenance without source fails validate (exit 1) with the rule and the fix", () => {
    const ws = workspaceWithNote(
      "Platform hard limit for WhatsApp Business About/Status line (verified 2026-12-08).",
    );
    const res = run(["validate", "--workspace", ws]);
    expect(res.code).toBe(1);
    const out = res.stdout + res.stderr;
    expect(out).toContain("checks.0.note");
    expect(out).toContain("[OFICIAL]/[WEB]/[MI]/[INF]/[?]");
    expect(out).toContain("YYYY-MM-DD");
    expect(out).toContain('"verified" is not a tier');
  });

  it("a compliant note passes validate (exit 0)", () => {
    const ws = workspaceWithNote(
      "[?] curated cap (2026-12-22) — confirm against the platform docs.",
    );
    const res = run(["validate", "--workspace", ws]);
    expect(res.code, res.stderr).toBe(0);
    expect(res.stdout).toContain("valid — profile conforms to profile.schema.json");
  });

  it("a date that is only shape-shaped fails: non-calendar month/day and digit-flanked substrings (PR #601 review F5)", () => {
    for (const note of [
      "[?] curated cap (9999-99-99)",
      "[?] curated cap (2026-13-01)",
      "[?] curated cap (2026-12-32)",
      "[?] curated cap (12026-12-22)",
      "[?] curated cap (2026-1-5)",
    ]) {
      const res = run(["validate", "--workspace", workspaceWithNote(note)]);
      expect(res.code, note).toBe(1);
    }
  });

  it("a calendar-shaped date in any position passes; the regex is not a calendar (2026-02-30 passes, declared)", () => {
    for (const note of [
      "2026-12-22 [MI] measured cap",
      "[?] curated cap (2026-02-30)",
      "[INF] inference — limit read 2026-12-22.",
    ]) {
      const res = run(["validate", "--workspace", workspaceWithNote(note)]);
      expect(res.code, note).toBe(0);
    }
  });
});

describe("ONE source for the tier vocabulary (PR #601 review F2)", () => {
  // The schema pattern is the contract (D3). limits.ts, load.ts and this
  // file's TIER_AND_DATE mirror are hand-maintained copies; this guard fails
  // when any of them drifts from the schema — the D16 enum-dedup precedent
  // applied to the note vocabulary. The copies are read as text on purpose:
  // the guard compares literals, so a drift in any copy fails CI here.
  const repoRoot = join(__dirname, "../../..");
  const norm = (s: string) => s.replace(/\\/g, "");
  const alternationTokens = (src: string): string[] => {
    const m = /\((OFICIAL(?:\|[^|)]+)*)\)/.exec(norm(src));
    const alternation = m?.[1];
    if (alternation === undefined) throw new Error("no tier alternation found in source");
    return alternation.split("|").sort();
  };
  const schemaPattern = (): string => {
    const schema = JSON.parse(readFileSync(join(repoRoot, "schema/profile.schema.json"), "utf8"));
    return schema.$defs.check.properties.note.pattern as string;
  };

  it("the TIER_AND_DATE mirror is byte-identical to the schema pattern", () => {
    expect(TIER_AND_DATE.source).toBe(schemaPattern());
  });

  it("limits.ts and load.ts carry the schema's exact token set", () => {
    const schema = alternationTokens(schemaPattern());
    const limitsSrc = readFileSync(join(repoRoot, "packages/cli/src/limits.ts"), "utf8");
    expect(alternationTokens(limitsSrc)).toEqual(schema);
    const loadSrc = norm(readFileSync(join(repoRoot, "packages/core/src/load.ts"), "utf8"));
    const msg = /\((\[OFICIAL\](?:\/\[[A-Z?]+\])+)\)/.exec(loadSrc);
    expect(msg).not.toBeNull();
    const listed = [...(msg?.[1] ?? "").matchAll(/\[([A-Z?]+)\]/g)].map((m) => m[1] ?? "").sort();
    expect(listed).toEqual(schema);
  });
});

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
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { parse } from "yaml";
import { DEFAULT_CHECKS_YAML } from "../src/default-checks.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const CLI = join(__dirname, "..", "dist", "index.js");

/** The contract pattern, mirrored from schema/profile.schema.json $defs/check.note
 *  (v2.1, #581): a tier token AND a full date, in any order. */
const TIER_AND_DATE = /^(?=[\s\S]*\[(OFICIAL|WEB|MI|INF|\?)\])(?=[\s\S]*\d{4}-\d{2}-\d{2})/;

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
});

/**
 * nextGaps on the `pasco validate` surface (#577, SPEC §8): the human report
 * ends with one `next:` line naming the three highest-weight unmet gaps, and
 * `--json` carries the same list as `geo.nextGaps[]` ({ code, weight, detail }).
 */

import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";

const __dirname = dirname(fileURLToPath(import.meta.url));
const CLI = join(__dirname, "..", "dist", "index.js");

const tempDirs: string[] = [];
afterAll(() => {
  for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true });
});

function workspace(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), "pasco-next-gaps-cli-"));
  tempDirs.push(dir);
  const facts = join(dir, "facts");
  mkdirSync(facts, { recursive: true });
  for (const [name, body] of Object.entries(files)) {
    writeFileSync(join(facts, name), body, "utf8");
  }
  return dir;
}

interface RunResult {
  code: number;
  stdout: string;
  stderr: string;
}

function run(args: string[]): RunResult {
  const res = spawnSync(process.execPath, [CLI, ...args], { encoding: "utf8", timeout: 15_000 });
  if (res.error !== undefined) throw res.error;
  return { code: res.status ?? -1, stdout: res.stdout ?? "", stderr: res.stderr ?? "" };
}

describe("pasco validate projects nextGaps (#577)", () => {
  it("ends the human report with the next: line, pinned verbatim", () => {
    const dir = workspace({ "identity.yaml": "name: Someone\n" });
    const res = run(["validate", "--workspace", dir]);
    expect(res.code).toBe(0);
    const lines = res.stdout.trimEnd().split("\n");
    expect(lines[lines.length - 1]).toBe(
      "  next: [geo/sameas-links] (0.12) · [geo/semantic-anchors] (0.12) · [geo/canonical-definition] (0.06)",
    );
  });

  it("carries the same list as geo.nextGaps[] in --json", () => {
    const dir = workspace({ "identity.yaml": "name: Someone\n" });
    const res = run(["validate", "--json", "--workspace", dir]);
    expect(res.code).toBe(0);
    const envelope = JSON.parse(res.stdout) as {
      data: { geo: { nextGaps: { code: string; weight: number; detail: string }[] } };
    };
    const nextGaps = envelope.data.geo.nextGaps;
    expect(nextGaps.map((g) => g.code)).toEqual([
      "geo/sameas-links",
      "geo/semantic-anchors",
      "geo/canonical-definition",
    ]);
    expect(nextGaps.map((g) => g.weight)).toEqual([0.12, 0.12, 0.06]);
    for (const gap of nextGaps) {
      expect(typeof gap.detail).toBe("string");
      expect(gap.detail.length).toBeGreaterThan(0);
    }
  });
});

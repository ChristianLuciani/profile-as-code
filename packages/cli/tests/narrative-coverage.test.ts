/**
 * #583: the narrative axis — a brand that stops at facts has a profile it
 * cannot publish, and no surface may read that as success.
 *
 *  - the brand scaffold names bios[]/headlines[] with commented rows;
 *  - build's zero-text line names the consequence and the field per TARGETED
 *    surface (paste: "no bio to paste — declare bios[]…"; renderer: the
 *    artifact is still written from facts AND the field is named), and keeps
 *    the generic parenthetical for untargeted platforms;
 *  - status exposes the narrative axis per targeted surface
 *    (no-text / text / published), in text and --json;
 *  - check gains the advisory check/narrative-coverage row (warn-only).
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

function declareBio(ws: string): void {
  writeFileSync(
    join(ws, "facts", "bios.yaml"),
    "- platform: facebook\n  lang: en\n  length: short\n  text: Your Brand on Facebook\n",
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

  it("build on a targeted paste surface says 'no bio to paste' + the field, exit 0", () => {
    const ws = dogfoodWorkspace();
    const b = run(["build", "facebook", "--workspace", ws]);
    expect(b.code, b.stderr).toBe(0);
    expect(b.stdout).toContain("no bio to paste — declare bios[] with platform: facebook");
  });

  it("build on a targeted renderer surface keeps the facts note AND names the field", () => {
    const ws = dogfoodWorkspace();
    writeFileSync(
      join(ws, "facts", "socialHandles.yaml"),
      "- platform: github-org\n  handle: yourbrand\n  status: claimed\n  url: https://github.com/yourbrand\n",
      "utf8",
    );
    const b = run(["build", "github-org", "--workspace", ws]);
    expect(b.code, b.stderr).toBe(0);
    expect(b.stdout).toContain("the artifact is still written from the declared facts");
    expect(b.stdout).toContain("declare bios[] with platform: github-org");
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

  it("check gains the advisory row: claimed handle with no text → one warn, exit 0", () => {
    const ws = dogfoodWorkspace();
    const c = run(["check", "--json", "--workspace", ws]);
    expect(c.code, c.stderr).toBe(0);
    const data = (
      JSON.parse(c.stdout) as {
        data: { narrativeCoverage?: { code: string; message: string }[] };
      }
    ).data;
    const findings = (data.narrativeCoverage ?? []).filter(
      (f) => f.code === "check/narrative-coverage",
    );
    expect(findings).toHaveLength(1);
    expect(findings[0]?.message).toContain("declare bios[] with platform: facebook");
    // With a bio declared, the advisory clears.
    declareBio(ws);
    const c2 = run(["check", "--json", "--workspace", ws]);
    expect(c2.code, c2.stderr).toBe(0);
    const data2 = (
      JSON.parse(c2.stdout) as {
        data: { narrativeCoverage?: { code: string }[] };
      }
    ).data;
    expect(
      (data2.narrativeCoverage ?? []).filter((f) => f.code === "check/narrative-coverage"),
    ).toHaveLength(0);
  });
});

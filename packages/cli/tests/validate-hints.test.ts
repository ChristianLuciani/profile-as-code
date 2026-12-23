/**
 * The refusal contract on the `pasco validate` surface (#569, SPEC §7.13):
 * human lines render `  <path>: <message> — <hint>` and `--json` carries
 * `{ path, message, hint?, expected?, actual? }` so a consumer never parses
 * prose. The violation lines are pinned VERBATIM.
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
  const dir = mkdtempSync(join(tmpdir(), "pasco-validate-hints-"));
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

const LONG_DEFINITION = `definition:\n  en: "${"a".repeat(179)}"\n`;

describe("pasco validate renders the refusal contract (#569)", () => {
  it("pins the three human lines verbatim in a brand workspace", () => {
    const dir = workspace({
      "flavor.yaml": "brand\n",
      "identity.yaml": `name: X\n${LONG_DEFINITION}links:\n  - url: "mailto:x@example.com"\n`,
      "socialHandles.yaml": "- platform: github\n  handle: h\n  status: claimed\n",
    });
    const res = run(["validate", "--workspace", dir]);
    expect(res.code).toBe(1);
    expect(res.stderr.startsWith("pasco validate: schema validation failed")).toBe(true);
    expect(res.stderr).toContain(
      '  socialHandles.0.platform: Invalid option: "github" is not one of the declared values — use "github-org" (a brand workspace declares the org/page surface)\n',
    );
    expect(res.stderr).toContain(
      "  identity.links.0.url: Invalid string: must match pattern /^https?:\\/\\// — use identity.email (a contact address is a field, not a link)\n",
    );
    expect(res.stderr).toContain("  identity.definition.en: Too big: 179 > 160 characters\n");
    // one print per refusal (#598 pass 4 F3): each violation line appears once
    expect(res.stderr.match(/socialHandles\.0\.platform:/g) ?? []).toHaveLength(1);
    expect(res.stderr.match(/identity\.links\.0\.url:/g) ?? []).toHaveLength(1);
  });

  it("carries hint/expected/actual in --json so a consumer never parses prose", () => {
    const dir = workspace({
      "identity.yaml": `name: X\n${LONG_DEFINITION}`,
      "socialHandles.yaml": "- platform: github\n  handle: h\n  status: claimed\n",
    });
    const res = run(["validate", "--json", "--workspace", dir]);
    expect(res.code).toBe(1);
    const envelope = JSON.parse(res.stdout) as {
      ok: boolean;
      error: {
        kind: string;
        violations: {
          path: string;
          message: string;
          hint?: string;
          expected?: unknown;
          actual?: unknown;
        }[];
      };
    };
    expect(envelope.ok).toBe(false);
    expect(envelope.error.kind).toBe("schema");
    const platform = envelope.error.violations.find((v) => v.path === "socialHandles.0.platform");
    expect(platform?.message).toBe('Invalid option: "github" is not one of the declared values');
    // default (person) flavor: the path + flavor remedy row, never a brand surface
    expect(platform?.hint).toBe(
      "use identity.links[] (socialHandles is the brand handle matrix — a person's own presence is a link row, not a handle)",
    );
    expect(platform?.actual).toBe("github");
    expect(Array.isArray(platform?.expected)).toBe(true);
    expect(platform?.expected).toContain("github-org");
    // the prose never carries the suggestion — the consumer reads `hint`
    expect(platform?.message).not.toContain("did you mean");
    const definition = envelope.error.violations.find((v) => v.path === "identity.definition.en");
    expect(definition?.message).toBe("Too big: 179 > 160 characters");
    expect(definition?.expected).toBe(160);
    expect(definition?.actual).toBe(179);
  });

  it("renders the person-flavor path hint for the table's values — never a brand surface", () => {
    const github = workspace({
      "identity.yaml": "name: X\n",
      "socialHandles.yaml": "- platform: github\n  handle: h\n  status: claimed\n",
    });
    const res = run(["validate", "--workspace", github]);
    expect(res.code).toBe(1);
    expect(res.stderr).toContain(
      '  socialHandles.0.platform: Invalid option: "github" is not one of the declared values — use identity.links[] (socialHandles is the brand handle matrix — a person\'s own presence is a link row, not a handle)\n',
    );

    // an unrelated value outside the table (myspace — stable; whatsapp joins
    // the enum in #574): no remedy row, no nearest — bare refusal, list in --json
    const myspace = workspace({
      "identity.yaml": "name: X\n",
      "socialHandles.yaml": "- platform: myspace\n  handle: h\n  status: claimed\n",
    });
    const res2 = run(["validate", "--workspace", myspace]);
    expect(res2.code).toBe(1);
    expect(res2.stderr).toContain(
      '  socialHandles.0.platform: Invalid option: "myspace" is not one of the declared values\n',
    );
    expect(res2.stderr).not.toContain("did you mean");

    // a typo of a VALID value keeps its did-you-mean (#598 pass 3 F3): the
    // person row keys on the table's values only
    const linkedn = workspace({
      "identity.yaml": "name: X\n",
      "socialHandles.yaml": "- platform: linkedn\n  handle: h\n  status: claimed\n",
    });
    const res3 = run(["validate", "--workspace", linkedn]);
    expect(res3.code).toBe(1);
    expect(res3.stderr).toContain(
      '  socialHandles.0.platform: Invalid option: "linkedn" is not one of the declared values — did you mean "linkedin"?\n',
    );
  });
});

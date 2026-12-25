/**
 * #570: `pasco init` writes an AGENTS.md in the workspace root — the file an
 * agent harness opens by convention. This test pins its contract:
 *
 *  - both flavors get one, ≤ 60 lines, pointer-level: no decision numbers,
 *    no internal IDs (#580), no platform playbooks;
 *  - the cycle order edit → validate → build → check is declared, with
 *    `check` LAST (it compares the artifact against the SSOT) and
 *    `pasco status` named as the in-sync question;
 *  - the `pasco edit --set` / never-rewrite-wholesale rule and the
 *    `pasco skills:export` pointer are present;
 *  - the brand file carries the handle-matrix flow (pending → claimed with
 *    its url + the same URL in identity.links);
 *  - EVERY field the file names exists in the schema — a rename fails CI
 *    instead of shipping a stale map (the derivation half of #570).
 */

import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";

const __dirname = dirname(fileURLToPath(import.meta.url));
const CLI = join(__dirname, "..", "dist", "index.js");
const REPO_ROOT = join(__dirname, "..", "..", "..");
const SCHEMA = JSON.parse(readFileSync(join(REPO_ROOT, "schema", "profile.schema.json"), "utf8"));

const roots: string[] = [];
function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "pasco-agents-md-"));
  roots.push(dir);
  return dir;
}
afterAll(() => {
  for (const dir of roots) rmSync(dir, { recursive: true, force: true });
});

function scaffold(flavor?: "brand"): { workspace: string; agentsMd: string } {
  const dir = join(tempDir(), "ws");
  const args = flavor === undefined ? ["init", dir] : ["init", "--flavor", flavor, dir];
  const res = spawnSync(process.execPath, [CLI, ...args], { encoding: "utf8", timeout: 15_000 });
  if (res.error !== undefined) throw res.error;
  expect(res.status, res.stderr).toBe(0);
  return { workspace: dir, agentsMd: readFileSync(join(dir, "AGENTS.md"), "utf8") };
}

/** Resolve a `#/$defs/...` pointer against the schema document. */
function resolveRef(ref: string): unknown {
  let node: unknown = SCHEMA;
  for (const part of ref.replace(/^#\/?/, "").split("/")) {
    node = (node as Record<string, unknown>)?.[part];
  }
  return node;
}

/**
 * Does `path` (e.g. `identity.links[].role`, `bios[]`) exist in the schema?
 * Walks root properties → `$ref` targets → `items` for `[]` segments.
 */
function fieldExists(path: string): boolean {
  let node: unknown = SCHEMA;
  for (const rawSeg of path.split(".")) {
    const isArray = rawSeg.endsWith("[]");
    const seg = isArray ? rawSeg.slice(0, -2) : rawSeg;
    while ((node as { $ref?: string })?.$ref !== undefined) {
      node = resolveRef((node as { $ref: string }).$ref);
    }
    const props = (node as { properties?: Record<string, unknown> })?.properties;
    if (props === undefined || !(seg in props)) return false;
    node = props[seg];
    if (isArray) {
      while ((node as { $ref?: string })?.$ref !== undefined) {
        node = resolveRef((node as { $ref: string }).$ref);
      }
      node = (node as { items?: unknown })?.items;
      if (node === undefined) return false;
    }
  }
  while ((node as { $ref?: string })?.$ref !== undefined) {
    node = resolveRef((node as { $ref: string }).$ref);
  }
  return node !== undefined && node !== null;
}

/**
 * Every backticked token that looks like a field path (letters, dots, `[]`;
 * must contain a dot or end in `[]` so command words like `pasco` are not
 * candidates) — each one must resolve against the schema.
 */
function namedFieldTokens(text: string): string[] {
  const out: string[] = [];
  for (const match of text.matchAll(/`([^`]+)`/g)) {
    const token = (match[1] as string).trim();
    if (!/^[a-z][a-zA-Z.[\]]*$/.test(token)) continue;
    if (!token.includes(".") && !token.endsWith("[]")) continue;
    out.push(token);
  }
  return [...new Set(out)];
}

/** The contract facts #570 requires the file to name, per flavor. */
const COMMON_FIELDS = [
  "identity",
  "identity.email",
  "identity.definition",
  "identity.links[].role",
];
const PERSON_FIELDS = ["bios[]", "headlines[]", "experience[]"];
const BRAND_FIELDS = [
  "socialHandles[]",
  "newsletter",
  "podcast",
  "press[]",
  "audiences",
  "positioning.statement",
  "positioning.geo.semanticAssociations",
  "faq[]",
  "bios[]",
  "headlines[]",
];

describe("generated AGENTS.md (#570)", () => {
  it("both flavors get one, ≤ 60 lines, with no internal IDs (#580)", () => {
    for (const flavor of [undefined, "brand"] as const) {
      const { agentsMd } = scaffold(flavor);
      const lines = agentsMd.split("\n").filter((l) => l !== "");
      expect(lines.length, `flavor ${flavor ?? "person"}: line budget`).toBeLessThanOrEqual(60);
      expect(agentsMd).not.toMatch(/\bD\d+\b/);
      expect(agentsMd).not.toMatch(/§\d/);
      expect(agentsMd).not.toMatch(/#\d+/);
    }
  });

  it("declares the cycle order edit → validate → build → check, check LAST, and status", () => {
    for (const flavor of [undefined, "brand"] as const) {
      const { agentsMd } = scaffold(flavor);
      const validate = agentsMd.indexOf("pasco validate");
      const build = agentsMd.indexOf("pasco build");
      const check = agentsMd.indexOf("pasco check");
      expect(validate).toBeGreaterThan(-1);
      expect(build).toBeGreaterThan(validate);
      expect(check).toBeGreaterThan(build);
      expect(agentsMd).toContain("LAST");
      expect(agentsMd).toContain("pasco status");
      expect(agentsMd).toContain("edit facts/*.yaml");
    }
  });

  it("carries the edit --set rule and the skills:export pointer", () => {
    for (const flavor of [undefined, "brand"] as const) {
      const { agentsMd } = scaffold(flavor);
      expect(agentsMd).toContain("pasco edit --set");
      expect(agentsMd).toContain("never rewrite");
      expect(agentsMd).toContain("pasco skills:export");
    }
  });

  it("the brand file carries the handle-matrix flow (pending → claimed + identity.links)", () => {
    const { agentsMd } = scaffold("brand");
    expect(agentsMd).toContain("pending");
    expect(agentsMd).toContain("claimed");
    expect(agentsMd).toContain("identity.links");
    expect(agentsMd).toContain("socialHandles[]");
  });

  it("every field named in the file exists in the schema (rename fails CI)", () => {
    for (const flavor of [undefined, "brand"] as const) {
      const { agentsMd } = scaffold(flavor);
      // Generic half: every path-shaped backticked token resolves.
      const tokens = namedFieldTokens(agentsMd);
      expect(tokens.length).toBeGreaterThan(0);
      for (const token of tokens) {
        expect(
          fieldExists(token),
          `flavor ${flavor ?? "person"}: \`${token}\` must exist in the schema`,
        ).toBe(true);
      }
      // Contract half: the fields #570 requires are named AND resolve.
      const required = [...COMMON_FIELDS, ...(flavor === "brand" ? BRAND_FIELDS : PERSON_FIELDS)];
      for (const field of required) {
        expect(fieldExists(field), `\`${field}\` must exist in the schema`).toBe(true);
        expect(agentsMd).toContain(`\`${field}\``);
      }
    }
  });

  it("the resolver catches a field that does not exist (a test that cannot fail is not a signal)", () => {
    expect(fieldExists("identity.email")).toBe(true);
    expect(fieldExists("identity.noSuchField")).toBe(false);
    expect(fieldExists("noSuchRoot[]")).toBe(false);
    expect(fieldExists("positioning.geo.semanticAssociations")).toBe(true);
    expect(fieldExists("positioning.geo.noSuchAnchor")).toBe(false);
  });
});

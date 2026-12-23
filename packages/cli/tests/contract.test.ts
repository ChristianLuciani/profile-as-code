/**
 * `pasco contract [<dot.path>] [--json]` — the CLI contract (issue #568,
 * epic #562, SPEC §7).
 *
 * The command is exercised through the BUILT binary (the cli.test.ts
 * pattern) for the envelope, the exit matrix and the determinism; the
 * PARITY assertions run in-process against `readContract` so the whole
 * enumerated surface is compared, not a sample.
 *
 * **Parity strategy (rule 2 — derived, never hand-written).** The test
 * navigates `schema/profile.schema.json` with its OWN resolver (written
 * here, against the repo file — not shared with the reader), walks every
 * path the reader enumerates, and asserts the printed enum, limits and
 * required flag equal the schema node at the same path. A schema bump the
 * projection does not follow fails `pnpm test` — the #165 lesson applied to
 * the contract reader. The platform enum parity the issue names is asserted
 * twice: through the spawned CLI and through the walk.
 */

import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { ContractView } from "@profile-as-code/core";
import { contractPaths, readContract } from "@profile-as-code/core";
import { describe, expect, it } from "vitest";

const __dirname = dirname(fileURLToPath(import.meta.url));
const CLI = join(__dirname, "..", "dist", "index.js");
const REPO_ROOT = join(__dirname, "..", "..", "..");

/** The JSON Schema subset the test-side navigation reads — structural,
 *  owned by this test (deliberately not imported from the reader). */
interface SchemaNode {
  $ref?: string;
  type?: string;
  properties?: Record<string, SchemaNode>;
  required?: string[];
  additionalProperties?: boolean | SchemaNode;
  items?: SchemaNode;
  enum?: unknown[];
  const?: unknown;
  pattern?: string;
  format?: string;
  minLength?: number;
  maxLength?: number;
  minItems?: number;
  maxItems?: number;
  propertyNames?: SchemaNode;
  oneOf?: SchemaNode[];
  anyOf?: SchemaNode[];
}

interface SchemaFile extends SchemaNode {
  properties: Record<string, SchemaNode>;
  $defs: Record<string, SchemaNode>;
}

const SCHEMA = JSON.parse(
  readFileSync(join(REPO_ROOT, "schema", "profile.schema.json"), "utf8"),
) as SchemaFile;

interface RunResult {
  code: number;
  stdout: string;
  stderr: string;
}

interface Envelope {
  command: string;
  ok: boolean;
  exitCode: number;
  data?: ContractView;
  error?: { kind: string; message: string };
}

function run(args: string[]): RunResult {
  const res = spawnSync(process.execPath, [CLI, ...args], { encoding: "utf8", timeout: 15_000 });
  if (res.error !== undefined) throw res.error;
  return { code: res.status ?? -1, stdout: res.stdout ?? "", stderr: res.stderr ?? "" };
}

function json(result: RunResult): Envelope {
  return JSON.parse(result.stdout) as Envelope;
}

/** The data payload of a successful run — throws with the raw output when the
 *  envelope carries none, so a broken command fails loudly in the test. */
function dataOf(result: RunResult): ContractView {
  const envelope = json(result);
  if (envelope.data === undefined) {
    throw new Error(`no data in envelope (exit ${result.code}): ${result.stdout.slice(0, 300)}`);
  }
  return envelope.data;
}

// ---------------------------------------------------------------------------
// Test-side schema navigation — independent of the reader under test
// ---------------------------------------------------------------------------

function resolveRef(node: SchemaNode): SchemaNode {
  if (typeof node.$ref !== "string") return node;
  const match = /^#\/\$defs\/(.+)$/.exec(node.$ref);
  if (match === null) return node;
  const def = SCHEMA.$defs[match[1] as string];
  if (def === undefined) return node;
  const { $ref: _dropped, ...site } = node;
  void _dropped;
  return resolveRef({ ...def, ...site });
}

function isLangMapShape(node: SchemaNode): boolean {
  const resolved = resolveRef(node);
  return (
    resolved.type === "object" &&
    resolved.propertyNames !== undefined &&
    typeof resolved.additionalProperties === "object" &&
    resolved.additionalProperties !== null &&
    (resolved.required ?? []).includes("en")
  );
}

function isRequiredOnlyAlternative(node: SchemaNode): boolean {
  const keys = Object.keys(resolveRef(node));
  return keys.length > 0 && keys.every((key) => key === "required");
}

function contentAlternatives(node: SchemaNode): SchemaNode[] {
  const resolved = resolveRef(node);
  const alternatives = resolved.oneOf ?? resolved.anyOf;
  if (!Array.isArray(alternatives)) return [];
  return alternatives.filter((alt) => !isRequiredOnlyAlternative(alt));
}

function extractEnum(node: SchemaNode): string[] | null {
  const resolved = resolveRef(node);
  if (resolved.const !== undefined) return [String(resolved.const)];
  if (Array.isArray(resolved.enum)) {
    return resolved.enum.filter((v): v is string => typeof v === "string");
  }
  if (resolved.type === "array" && resolved.items !== undefined) {
    const items = resolveRef(resolved.items);
    if (Array.isArray(items.enum)) {
      return items.enum.filter((v): v is string => typeof v === "string");
    }
  }
  return null;
}

function extractLimits(node: SchemaNode): Record<string, number | string | null> {
  const resolved = resolveRef(node);
  const value = resolved.additionalProperties;
  const source =
    isLangMapShape(resolved) && typeof value === "object" && value !== null
      ? resolveRef(value)
      : resolved;
  return {
    minLength: typeof source.minLength === "number" ? source.minLength : null,
    maxLength: typeof source.maxLength === "number" ? source.maxLength : null,
    minItems: typeof source.minItems === "number" ? source.minItems : null,
    maxItems: typeof source.maxItems === "number" ? source.maxItems : null,
    pattern: typeof source.pattern === "string" ? source.pattern : null,
    format: typeof source.format === "string" ? source.format : null,
  };
}

/** Every (path, node, required) the schema enumerates under the reader's path
 *  grammar: properties, array items (auto-descend, same prefix), lang-map
 *  keys, propertyNames-ENUM map keys. Pattern-keyed and unconstrained maps
 *  contribute their own path only (their key space is not enumerable). */
function walkSchema(): { path: string; node: SchemaNode; required: boolean }[] {
  const out: { path: string; node: SchemaNode; required: boolean }[] = [];
  const visit = (node: SchemaNode, prefix: string, required: boolean, skipSelf: boolean): void => {
    const resolved = resolveRef(node);
    if (!skipSelf) out.push({ path: prefix, node: resolved, required });
    const content = contentAlternatives(resolved);
    if (content.length > 0 && resolved.type === undefined && resolved.properties === undefined) {
      const first = content[0];
      if (first !== undefined) visit(first, prefix, required, true);
      return;
    }
    if (resolved.type === "array" && resolved.items !== undefined) {
      visit(resolved.items, prefix, required, true);
      return;
    }
    if (isLangMapShape(resolved)) {
      const value = resolved.additionalProperties;
      if (typeof value !== "object" || value === null) return;
      const propertyNames = resolved.propertyNames;
      const langEnum =
        propertyNames === undefined ? ["en"] : (resolveRef(propertyNames).enum ?? ["en"]);
      for (const key of langEnum) {
        const name = String(key);
        const path = prefix === "" ? name : `${prefix}.${name}`;
        visit(value, path, name === "en", false);
      }
      return;
    }
    if (resolved.properties !== undefined) {
      const requiredList = resolved.required ?? [];
      for (const [name, prop] of Object.entries(resolved.properties)) {
        const path = prefix === "" ? name : `${prefix}.${name}`;
        visit(prop, path, requiredList.includes(name), false);
      }
      return;
    }
    const value = resolved.additionalProperties;
    if (typeof value === "object" && value !== null) {
      const propertyNames = resolved.propertyNames;
      const nameEnum = propertyNames === undefined ? undefined : resolveRef(propertyNames).enum;
      if (Array.isArray(nameEnum)) {
        for (const key of nameEnum) {
          const name = String(key);
          const path = prefix === "" ? name : `${prefix}.${name}`;
          visit(value, path, false, false);
        }
      }
    }
  };
  const rootRequired = SCHEMA.required ?? [];
  for (const [name, prop] of Object.entries(SCHEMA.properties)) {
    visit(prop, name, rootRequired.includes(name), false);
  }
  return out;
}

/** Direct schema pointers for the pin assertions — no navigation shared with
 *  the reader. */
function def(name: string): SchemaNode {
  const node = SCHEMA.$defs[name];
  if (node === undefined) throw new Error(`schema has no $defs.${name}`);
  return node;
}

function enumOf(node: SchemaNode): string[] {
  return (node.enum ?? []).filter((v): v is string => typeof v === "string");
}

function valueSchemaOf(node: SchemaNode): SchemaNode {
  const value = node.additionalProperties;
  if (typeof value !== "object" || value === null) {
    throw new Error("node has no additionalProperties schema");
  }
  return value;
}

// ---------------------------------------------------------------------------

describe("parity with schema/profile.schema.json (rule 2)", () => {
  it("the printed platform enum equals $defs/platform.enum (via the CLI)", () => {
    const result = run(["contract", "socialHandles", "--json"]);
    expect(result.code).toBe(0);
    const data = dataOf(result);
    const platform = data.properties.find((row) => row.path === "socialHandles.platform");
    expect(platform?.enum).toEqual(enumOf(def("platform")));
    // The checks.catalog rule: check.platform == ["all", ...platform].
    const checks = dataOf(run(["contract", "checks", "--json"]));
    const checkPlatform = checks.properties.find((row) => row.path === "checks.platform");
    expect(checkPlatform?.enum).toEqual(["all", ...enumOf(def("platform"))]);
  });

  it("every enumerated path prints the schema's own enum, limits and required flag", () => {
    const walked = walkSchema();
    expect(walked.length).toBeGreaterThan(100);
    // The reader enumerates exactly the paths the test-side walk finds.
    expect([...contractPaths()].sort()).toEqual(walked.map((entry) => entry.path).sort());
    for (const { path, node, required } of walked) {
      const row = readContract(path).node;
      expect(row, `row at ${path}`).not.toBeNull();
      expect(row?.enum, `enum at ${path}`).toEqual(extractEnum(node));
      expect(row?.limits, `limits at ${path}`).toEqual(extractLimits(node));
      expect(row?.required, `required at ${path}`).toBe(required);
    }
  });

  it("pins the key limits the dogfood needed, read straight from the schema", () => {
    // Direct pointers — no navigation shared with the reader.
    expect(readContract("identity.definition").node?.limits.maxLength).toBe(
      valueSchemaOf(def("definition")).maxLength,
    );
    expect(readContract("faq").node?.limits.minItems).toBe(SCHEMA.properties["faq"]?.minItems);
    expect(readContract("faq").node?.limits.maxItems).toBe(SCHEMA.properties["faq"]?.maxItems);
    const faqEntry = def("faqEntry");
    expect(readContract("faq.q").node?.limits.maxLength).toBe(
      valueSchemaOf(faqEntry.properties?.["q"] ?? {}).maxLength,
    );
    expect(readContract("faq.a").node?.limits.maxLength).toBe(
      valueSchemaOf(faqEntry.properties?.["a"] ?? {}).maxLength,
    );
    expect(readContract("identity.links.url").node?.limits.pattern).toBe(def("url").pattern);
    expect(readContract("identity.email").node?.limits.pattern).toBe(
      def("identity").properties?.["email"]?.pattern,
    );
  });
});

describe("the five dogfood questions (epic #562 acceptance)", () => {
  it("which platforms exist — github-org yes, github no, whatsapp yes (D35, v2.1)", () => {
    const data = dataOf(run(["contract", "socialHandles", "--json"]));
    const platform = data.properties.find((row) => row.path === "socialHandles.platform");
    expect(platform?.enum).toContain("github-org");
    expect(platform?.enum).not.toContain("github");
    // D35 (v2.1, #571/#563 verdict 2026-12-22): whatsapp joined the ONE shared
    // platform enum, so the dogfood answer on this branch is yes. Main's
    // original expectation ("whatsapp no") predates D35 — merge-integration
    // update for PR #601.
    expect(platform?.enum).toContain("whatsapp");
  });

  it("is a mailto: legal in links[] — the url pattern says http(s) only", () => {
    const data = dataOf(run(["contract", "identity.links.url", "--json"]));
    expect(data.node?.limits.pattern).toBe("^https?://");
  });

  it("what is the max length of identity.definition — 160 chars per value", () => {
    const data = dataOf(run(["contract", "identity.definition", "--json"]));
    expect(data.node?.limits.maxLength).toBe(160);
  });

  it("identity.email exists as a field", () => {
    const data = dataOf(run(["contract", "identity", "--json"]));
    expect(data.properties.map((row) => row.path)).toContain("identity.email");
  });

  it("the link role enum", () => {
    const data = dataOf(run(["contract", "identity.links", "--json"]));
    const role = data.properties.find((row) => row.path === "identity.links.role");
    expect(role?.enum).toEqual(["identity", "realization", "aggregator"]);
  });
});

describe("--json — the frozen shape", () => {
  it("pins the envelope, payload and row key sets", () => {
    const envelope = json(run(["contract", "--json"]));
    expect(Object.keys(envelope).sort()).toEqual(["command", "data", "exitCode", "ok"]);
    expect(envelope.command).toBe("contract");
    expect(envelope.ok).toBe(true);
    expect(envelope.exitCode).toBe(0);
    const data = dataOf(run(["contract", "--json"]));
    expect(Object.keys(data).sort()).toEqual([
      "contract",
      "node",
      "path",
      "properties",
      "schemaVersion",
    ]);
    expect(data.schemaVersion).toBe("1");
    expect(data.path).toBeNull();
    expect(data.node).toBeNull();
    expect(data.properties.length).toBeGreaterThan(0);
    for (const row of data.properties) {
      expect(Object.keys(row).sort()).toEqual([
        "enum",
        "example",
        "flavors",
        "limits",
        "path",
        "required",
        "type",
      ]);
      expect(Object.keys(row.limits).sort()).toEqual([
        "format",
        "maxItems",
        "maxLength",
        "minItems",
        "minLength",
        "pattern",
      ]);
    }
  });

  it("a scoped query carries the node itself plus its children rows", () => {
    const data = dataOf(run(["contract", "identity.links", "--json"]));
    expect(data.path).toBe("identity.links");
    expect(data.node?.path).toBe("identity.links");
    expect(data.node?.type).toBe("array<object>");
    expect(data.properties.map((row) => row.path)).toEqual([
      "identity.links.platform",
      "identity.links.label",
      "identity.links.role",
      "identity.links.url",
      // D34 (v2.1, #586): links[] rows gained optional visibility — the v2.1
      // shape lists it (merge-integration fix for main's frozen-shape test,
      // PR #601).
      "identity.links.visibility",
    ]);
  });
});

describe("exit matrix", () => {
  it("0 on the root listing and on a scoped query", () => {
    expect(run(["contract"]).code).toBe(0);
    expect(run(["contract", "identity.links"]).code).toBe(0);
    expect(run(["contract", "--help"]).code).toBe(0);
  });

  it("2 on an unknown path, naming the nearest existing path", () => {
    const result = run(["contract", "identity.link"]);
    expect(result.code).toBe(2);
    expect(result.stderr).toContain('unknown path "identity.link"');
    expect(result.stderr).toContain('did you mean "identity.links"?');
  });

  it("2 on an unknown path in --json, as the standard error envelope", () => {
    const result = run(["contract", "identity.link", "--json"]);
    expect(result.code).toBe(2);
    const envelope = json(result);
    expect(envelope.ok).toBe(false);
    expect(envelope.exitCode).toBe(2);
    expect(envelope.error?.kind).toBe("usage");
    expect(envelope.error?.message).toContain('did you mean "identity.links"?');
  });

  it("2 on usage errors: extra positional, --workspace, empty path", () => {
    expect(run(["contract", "a", "b"]).code).toBe(2);
    expect(run(["contract", "--workspace", "/tmp/x"]).code).toBe(2);
    expect(run(["contract", ""]).code).toBe(2);
  });
});

describe("determinism (D19)", () => {
  it("two runs are byte-identical, text and json", () => {
    const textA = run(["contract"]);
    const textB = run(["contract"]);
    expect(textA.stdout).toBe(textB.stdout);
    const jsonA = run(["contract", "--json"]);
    const jsonB = run(["contract", "--json"]);
    expect(jsonA.stdout).toBe(jsonB.stdout);
    const scopedA = run(["contract", "identity"]);
    const scopedB = run(["contract", "identity"]);
    expect(scopedA.stdout).toBe(scopedB.stdout);
  });

  it("reads no workspace — the same output from any cwd", () => {
    const res = spawnSync(process.execPath, [CLI, "contract", "--json"], {
      encoding: "utf8",
      timeout: 15_000,
      cwd: "/tmp",
    });
    expect(res.status).toBe(0);
    expect(res.stdout).toBe(run(["contract", "--json"]).stdout);
  });
});

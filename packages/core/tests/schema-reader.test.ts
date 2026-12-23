/**
 * Tests for the contract reader (issue #568, SPEC §7 `pasco contract`).
 *
 * The reader is the one derivation behind `pasco contract`; these tests pin
 * its mechanics (path grammar, flavor markers, examples) and — critically —
 * its fidelity to the contract file: the generated `PROFILE_SCHEMA_RAW` must
 * deep-equal `schema/profile.schema.json` (a schema edit without
 * `pnpm gen:zod` fails here, the same D3 freshness discipline as the Zod),
 * and every emitted root example must pass the FULL `load()` gate — the
 * generated Zod schema plus the four post-Zod checkers `load()` runs (D12
 * fail class) — so an example an agent copies into a workspace cannot fail
 * `pasco validate`.
 */

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { checkAchievementIntegrity, checkExperienceHighlightRefs } from "../src/achievements.js";
import {
  PROFILE_SCHEMA_RAW,
  PROFILE_SCHEMA_VERSION,
  profileSchema,
} from "../src/generated/schema.zod.js";
import { checkLedgerIntegrity } from "../src/ledger.js";
import { checkRegistryIntegrity } from "../src/registry.js";
import { contractPaths, readContract, UnknownContractPathError } from "../src/schema-reader.js";

const REPO_SCHEMA = JSON.parse(
  readFileSync(
    fileURLToPath(new URL("../../../schema/profile.schema.json", import.meta.url)),
    "utf8",
  ),
) as unknown;

/** The four post-Zod checkers `load()` runs, in `load()`'s order — the same
 *  oracle the reader repairs its root examples against. */
function loadGateIssues(profile: Parameters<typeof checkLedgerIntegrity>[0]): string[] {
  return [
    ...checkLedgerIntegrity(profile),
    ...checkRegistryIntegrity(profile),
    ...checkAchievementIntegrity(profile),
    ...checkExperienceHighlightRefs(profile),
  ].map((issue) => `${issue.path}: ${issue.message}`);
}

describe("PROFILE_SCHEMA_RAW — the generated raw copy (D3 freshness)", () => {
  it("deep-equals the repo schema file (a schema edit without pnpm gen:zod fails here)", () => {
    expect(JSON.stringify(PROFILE_SCHEMA_RAW)).toBe(JSON.stringify(REPO_SCHEMA));
  });

  it("derives the same contract version as PROFILE_SCHEMA_VERSION", () => {
    expect(readContract().contract).toBe(PROFILE_SCHEMA_VERSION);
  });

  it("pins the $id version grammar byte-identical across its three production copies", () => {
    // The `$id` → version grammar is hand-copied in three production homes
    // that must never disagree: this reader, the codegen (`gen-zod`, whose
    // output PROFILE_SCHEMA_VERSION the test above pins behaviorally) and the
    // consumer-contract gate. Identical regex text means identical behavior on
    // EVERY $id, not only today's — a grammar edit in one copy fails here
    // until all three are consciously updated. (Test-local re-derivations are
    // deliberately NOT pinned: parity independence.)
    const grammar = String.raw`/^https:\/\/profile-as-code\.dev\/schema\/v(\d+\.\d+)\/profile\.schema\.json$/`;
    const homes = [
      new URL("../src/schema-reader.ts", import.meta.url),
      new URL("../scripts/gen-zod.ts", import.meta.url),
      new URL("../../../scripts/schema-contract/check.mjs", import.meta.url),
    ];
    for (const home of homes) {
      const text = readFileSync(fileURLToPath(home), "utf8");
      expect(text, `grammar drift in ${fileURLToPath(home)}`).toContain(grammar);
    }
  });
});

describe("readContract — the root listing", () => {
  const view = readContract();

  it("carries the frozen payload shape", () => {
    expect(view.schemaVersion).toBe("1");
    expect(view.path).toBeNull();
    expect(view.node).toBeNull();
    expect(Object.keys(view).sort()).toEqual([
      "contract",
      "node",
      "path",
      "properties",
      "schemaVersion",
    ]);
  });

  it("lists every root property of the schema, in schema order", () => {
    const schema = REPO_SCHEMA as { properties: Record<string, unknown> };
    expect(view.properties.map((row) => row.path)).toEqual(Object.keys(schema.properties));
  });

  it("marks identity required and the rest optional (the schema's root required)", () => {
    const byPath = new Map(view.properties.map((row) => [row.path, row]));
    expect(byPath.get("identity")?.required).toBe(true);
    expect(byPath.get("flavor")?.required).toBe(false);
    expect(byPath.get("faq")?.required).toBe(false);
  });

  it("gives every row the frozen row key set", () => {
    for (const row of view.properties) {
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
});

describe("readContract — flavor applicability (the narration marker)", () => {
  it("pins the brand-only root set to the schema's (additive, brand) markers", () => {
    const brandRoots = readContract()
      .properties.filter((row) => row.flavors.join("+") === "brand")
      .map((row) => row.path);
    // The pin: a schema lane that adds or removes an (additive, brand) marker
    // fails here until the expectation is consciously updated.
    expect(brandRoots).toEqual(["socialHandles", "press", "audiences"]);
  });

  it("pins the brand-only identity fields and inherits the marker to children", () => {
    const identity = readContract("identity");
    const brandFields = identity.properties
      .filter((row) => row.flavors.join("+") === "brand")
      .map((row) => row.path);
    expect(brandFields).toEqual([
      "identity.orgName",
      "identity.logo",
      "identity.brandVoice",
      "identity.mission",
      "identity.tagline",
      "identity.established",
    ]);
    // Inheritance: everything under a brand-only root is brand-only.
    const socialHandles = readContract("socialHandles");
    for (const row of socialHandles.properties) {
      expect(row.flavors).toEqual(["brand"]);
    }
  });

  it("keeps flavor-neutral blocks on both flavors (newsletter/podcast, #481)", () => {
    const byPath = new Map(readContract().properties.map((row) => [row.path, row]));
    expect(byPath.get("newsletter")?.flavors).toEqual(["person", "brand"]);
    expect(byPath.get("podcast")?.flavors).toEqual(["person", "brand"]);
  });
});

describe("readContract — the dot-path grammar", () => {
  it("scopes to a subtree and lists its children", () => {
    const view = readContract("identity.links");
    expect(view.path).toBe("identity.links");
    expect(view.node?.type).toBe("array<object>");
    expect(view.properties.map((row) => row.path)).toEqual([
      "identity.links.platform",
      "identity.links.label",
      "identity.links.role",
      "identity.links.url",
      // D34 (v2.1, #586): links[] rows gained optional `visibility` — this
      // branch carries it, so the v2.1 shape lists it (merge-integration fix
      // for main's schema-reader test, PR #601).
      "identity.links.visibility",
    ]);
  });

  it("auto-descends through array items (no [] notation)", () => {
    const view = readContract("identity.links.url");
    expect(view.node?.type).toBe("string");
    expect(view.node?.required).toBe(true);
    expect(view.node?.limits.pattern).toBe("^https?://");
  });

  it("resolves lang-map keys to the value schema, EN required", () => {
    const en = readContract("identity.definition.en");
    expect(en.node?.required).toBe(true);
    expect(en.node?.limits.maxLength).toBe(160);
    const es = readContract("identity.definition.es");
    expect(es.node?.required).toBe(false);
  });

  it("lists the lang keys as children of a langMap node", () => {
    const view = readContract("identity.definition");
    expect(view.node?.type).toBe("langMap");
    expect(view.properties.map((row) => row.path)).toEqual([
      "identity.definition.en",
      "identity.definition.es",
      "identity.definition.fr",
    ]);
  });

  it("resolves map keys the schema constrains (propertyNames enum and pattern)", () => {
    // deploymentSurfaces keys are the platform enum.
    expect(readContract("deployments.identity.github-readme").node?.type).toBe("object");
    // deployments keys are a propertyNames PATTERN.
    expect(readContract("deployments.identity").node?.type).toBe("map");
    // active has no propertyNames — any key resolves.
    expect(readContract("active.github-readme").node?.type).toBe("object");
  });

  it("refuses an unknown path with the nearest existing path", () => {
    try {
      readContract("identity.link");
      expect.unreachable("identity.link must not resolve");
    } catch (err) {
      expect(err).toBeInstanceOf(UnknownContractPathError);
      const error = err as UnknownContractPathError;
      expect(error.path).toBe("identity.link");
      expect(error.nearest).toBe("identity.links");
    }
  });

  it("refuses a lang key outside the enum, suggesting a real key", () => {
    try {
      readContract("identity.definition.de");
      expect.unreachable("de must not resolve");
    } catch (err) {
      const error = err as UnknownContractPathError;
      expect(error.nearest).toBe("identity.definition.en");
    }
  });

  it("suggests the nearest enum key inside a map the enumeration cannot list", () => {
    // `deployments.identity.github-readme` resolves (pinned above) but is not
    // enumerated — its parent key space is a propertyNames PATTERN, hence
    // infinite. A typo there must still name the nearest real path: the
    // suggestion candidates include the typed path's resolving prefixes and
    // their finite (enum-keyed) map keys, not only the enumerated paths.
    try {
      readContract("deployments.identity.github-readmee");
      expect.unreachable("github-readmee must not resolve");
    } catch (err) {
      const error = err as UnknownContractPathError;
      expect(error.path).toBe("deployments.identity.github-readmee");
      expect(error.nearest).toBe("deployments.identity.github-readme");
    }
  });
});

describe("contractPaths — enumeration round-trip", () => {
  it("every enumerated path re-resolves through readContract", () => {
    const paths = contractPaths();
    expect(paths.length).toBeGreaterThan(100);
    expect(paths).toContain("identity");
    expect(paths).toContain("identity.links.url");
    expect(paths).toContain("socialHandles.platform");
    expect(paths).toContain("faq");
    for (const path of paths) {
      expect(() => readContract(path)).not.toThrow();
    }
  });
});

describe("examples — minimal, valid, deterministic", () => {
  it("assembles a full profile from the root examples that the FULL load gate accepts", () => {
    // Every root example in one object, validated by the SAME gate the engine
    // validates workspaces with: the generated Zod schema PLUS the four
    // post-Zod checkers `load()` runs (D12 fail class). An example an agent
    // copies from the printed rows into a workspace must pass `pasco
    // validate`, not fail it — a Zod-only check here would stay green while
    // the engine rejects the example.
    const profile: Record<string, unknown> = {};
    for (const row of readContract().properties) {
      profile[row.path] = row.example;
    }
    const result = profileSchema.safeParse(profile);
    if (!result.success) {
      console.error(JSON.stringify(result.error.issues, null, 2));
    }
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(loadGateIssues(result.data)).toEqual([]);
  });

  it("repairs a conditionally-required block the schema cannot express (kind↔metric)", () => {
    // The schema uses no `if/then`: `kind: metric` requires its `metric`
    // block, and that rule lives in core's post-Zod checkers. The printed
    // root example must carry the block — and the scoped surface must print
    // the SAME repaired example (one example, every surface).
    const root = readContract().properties.find((row) => row.path === "achievements");
    const rows = root?.example as { kind: string; metric?: unknown }[];
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      if (row.kind === "metric") expect(row.metric).toBeDefined();
      if (row.kind === "milestone") expect(row.metric).toBeUndefined();
    }
    expect(readContract("achievements").node?.example).toEqual(root?.example);
  });

  it("produces distinct rows for a minItems > 1 array (faq)", () => {
    const faq = readContract("faq");
    const example = faq.node?.example as { id: string }[];
    expect(example).toHaveLength(3);
    expect(new Set(example.map((row) => row.id)).size).toBe(3);
  });

  it("is deterministic — two reads are deep-equal", () => {
    expect(readContract("identity")).toEqual(readContract("identity"));
    expect(readContract()).toEqual(readContract());
  });

  it("labels content alternatives with the keyword the schema declares", () => {
    // `oneOf` asserts exactly-one; `anyOf` does not — the label must not
    // upgrade an anyOf site to oneOf semantics. Pinned so a regression fails
    // here instead of mis-teaching every reader of the type column.
    expect(readContract("experience.role").node?.type).toMatch(/^anyOf\(/);
    expect(readContract("experience.end").node?.type).toMatch(/^anyOf\(/);
    expect(readContract("checks.value").node?.type).toMatch(/^oneOf\(/);
  });

  it("derives enum examples from the first enum value", () => {
    expect(readContract("flavor").node?.example).toBe("person");
    expect(readContract("identity.links.role").node?.example).toBe("identity");
  });

  it("derives pattern examples that satisfy the pattern", () => {
    expect(readContract("identity.links.url").node?.example).toBe("https://example.com/");
    expect(readContract("identity.email").node?.example).toBe("user@example.com");
    expect(readContract("identity.nationality").node?.example).toBe("US");
  });
});

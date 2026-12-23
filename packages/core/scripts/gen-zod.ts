#!/usr/bin/env node
/**
 * gen-zod.ts — regenerate `src/generated/schema.zod.ts` from `schema/profile.schema.json`.
 *
 * Contract source (D3): the JSON Schema in `schema/` is the single source of truth.
 * Zod is GENERATED from it and committed — never hand-written in parallel.
 *
 * Run (from packages/core):  pnpm gen:zod
 *
 * Why this script does more than a bare json-schema-to-zod call:
 *  - zod 4 is installed (dependabot bump): `zodVersion: 4` so records emit
 *    `z.record(z.string(), …)` — zod 4 dropped the 1-arg form (build regression
 *    when the zod bump landed without regenerating).
 *  - `json-schema-to-zod@2.8.1` does NOT resolve `$defs`/`$ref` (it emits `z.any()`
 *    for them), so we inline `#/$defs/*` references first.
 *  - It ignores `propertyNames`, so the langMap key restriction (en/es/fr only) and
 *    the required `en` key would be lost. We materialize `en` as a real property
 *    (keeps `required: ['en']` → `z.object({en}).catchall(...)`) and wrap every
 *    langMap occurrence with a `langMapKeys` superRefine that enforces the key enum.
 *  - It renders `oneOf` of disjoint primitives as a bloated `z.any().superRefine(...)`;
 *    for our only such node (`check.value`) `anyOf` is semantically equivalent and
 *    generates a clean `z.union([...])`, so we rewrite `oneOf` → `anyOf` when it is
 *    the sole keyword.
 *
 * The script fails loudly (non-zero exit) if any safety assertion fails, so a schema
 * change that breaks generation is caught in CI, not silently.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { jsonSchemaToZod } from "json-schema-to-zod";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, "../../..");
const SCHEMA_PATH = resolve(REPO_ROOT, "schema/profile.schema.json");
const OUT_DIR = resolve(HERE, "../src/generated");
const OUT_PATH = resolve(OUT_DIR, "schema.zod.ts");

type JsonNode = Record<string, unknown>;

/** Deep clone (defs are reused across refs; we must not mutate shared bodies). */
function clone<T>(value: T): T {
  return value === undefined ? value : (JSON.parse(JSON.stringify(value)) as T);
}

/**
 * Recursively resolve `$ref: "#/$defs/<name>"` by inlining a clone of the def.
 * Fails on unknown defs or circular references (the schema has none, by contract).
 */
function inlineDefs(
  node: unknown,
  defs: Record<string, unknown>,
  seen: Set<string> = new Set(),
): unknown {
  if (Array.isArray(node)) {
    return node.map((item) => inlineDefs(item, defs, seen));
  }
  if (node !== null && typeof node === "object") {
    const obj = node as JsonNode;
    if (typeof obj.$ref === "string") {
      const match = /^#\/\$defs\/(.+)$/.exec(obj.$ref);
      if (!match)
        throw new Error(`gen-zod: unsupported $ref "${obj.$ref}" (only #/$defs/<name> is allowed)`);
      const name = match[1] as string;
      if (!(name in defs))
        throw new Error(`gen-zod: unknown $def "${name}" referenced by ${obj.$ref}`);
      if (seen.has(name))
        throw new Error(`gen-zod: circular $def "${name}" — inlining is not safe`);
      seen.add(name);
      const resolved = inlineDefs(clone(defs[name]), defs, seen);
      seen.delete(name);
      return resolved;
    }
    // `oneOf` of required-only alternatives ({ required: [..] } with no other
    // keyword) — a JSON Schema XOR over sibling properties. zod cannot express
    // "required without property" (renders z.any(), caught by the safety net
    // below), so the oneOf is dropped for the Zod shape and the XOR is re-checked
    // by core post-Zod (same fail-class precedent as the ledger's dropped
    // propertyNames: D12). The JSON Schema itself keeps the oneOf.
    if (
      "oneOf" in obj &&
      Array.isArray(obj.oneOf) &&
      (obj.oneOf as JsonNode[]).every(
        (alt) =>
          typeof alt === "object" &&
          alt !== null &&
          Object.keys(alt).length > 0 &&
          Object.keys(alt).every((k) => k === "required"),
      )
    ) {
      const { oneOf, ...rest } = obj;
      void oneOf;
      droppedRequiredOnlyOneOf += 1; // never silent — surfaced in the summary line. NOTE: counted per VISIT — the same def body is walked once directly in $defs and once per ref-site inlining, so the count can exceed the number of distinct oneOfs.
      return inlineDefs(rest, defs, seen);
    }
    // `oneOf` with no sibling keywords → `anyOf` (identical semantics for disjoint
    // primitive types; json-schema-to-zod emits a clean z.union for anyOf).
    if ("oneOf" in obj && !("anyOf" in obj) && Object.keys(obj).length === 1) {
      return inlineDefs({ anyOf: obj.oneOf }, defs, seen);
    }
    const out: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(obj)) {
      out[key] = inlineDefs(value, defs, seen);
    }
    return out;
  }
  return node;
}

/**
 * Shape for a langMap node that json-schema-to-zod renders as
 * `z.object({ "en": z.string() }).catchall(z.string())` — the `en` key then stays
 * REQUIRED (contract §11) and extra keys are strings. The key enum (en/es/fr) is
 * re-attached by the `langMapKeys` wrapper during post-processing.
 */
function toLangMapShape(): JsonNode {
  return {
    type: "object",
    properties: { en: { type: "string" } },
    required: ["en"],
    additionalProperties: { type: "string" },
  };
}

/** Same idea for langMapList (v1.1): values are string arrays instead of strings. */
function toLangMapListShape(): JsonNode {
  return {
    type: "object",
    properties: { en: { type: "array", items: { type: "string" } } },
    required: ["en"],
    additionalProperties: { type: "array", items: { type: "string" } },
  };
}

// ---------------------------------------------------------------------------

/** v1.10 (#288): langMap-by-signature nodes with CAPPED values (definition <=160,
 *  faq q <=90, a <=320): normalize like the bare langMap — EN via properties.en,
 *  caps intact, propertyNames dropped (the key enum re-attaches by the same
 *  langMapKeys guard post-gen). Without it a capped shape renders as a bare
 *  z.record and the Zod loses the EN requirement (D12 fail class).
 */
function isCappedLangMap(node: unknown): boolean {
  const n = node as Record<string, unknown> | undefined;
  const ap = n?.additionalProperties as Record<string, unknown> | undefined;
  return (
    n?.type === "object" &&
    Array.isArray(n.required) &&
    (n.required as string[]).includes("en") &&
    JSON.stringify(n.propertyNames) === JSON.stringify({ $ref: "#/$defs/lang" }) &&
    ap?.type === "string" &&
    ("minLength" in ap || "maxLength" in ap)
  );
}

function normalizeCappedLangMaps(node: JsonNode, capped: JsonNode[]): JsonNode {
  if (Array.isArray(node))
    return node.map((n) => normalizeCappedLangMaps(n as JsonNode, capped)) as unknown as JsonNode;
  if (typeof node !== "object" || node === null) return node;
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
    const v = value as JsonNode & {
      required: string[];
      additionalProperties: JsonNode;
      [extra: string]: unknown;
    };
    if (!isCappedLangMap(v)) {
      out[key] = normalizeCappedLangMaps(v, capped);
      continue;
    }
    const val = v.additionalProperties;
    if (!capped.some((c) => JSON.stringify(c) === JSON.stringify(val))) capped.push(val);
    const { propertyNames: _drop, ...rest } = v as unknown as Record<string, unknown>;
    const strays = Object.entries(rest).filter(
      ([k]) => k !== "required" && k !== "additionalProperties",
    );
    out[key] = {
      type: "object",
      properties: { en: val },
      required: v.required,
      additionalProperties: val,
      ...Object.fromEntries(strays),
    };
  }
  return out;
}

// ---------------------------------------------------------------------------

// Issue #568 (D19): the RAW schema bytes are emitted into the generated module
// below (`PROFILE_SCHEMA_RAW`) so `pasco contract` can read the contract offline
// in a published install — the package ships no `schema/` directory. The bytes
// must be the PRISTINE file: the generation flow below mutates `raw.$defs`
// (langMap normalization), so the source text is captured once here and parsed
// again for the emitted block.
const SCHEMA_SOURCE = readFileSync(SCHEMA_PATH, "utf8");
const raw = JSON.parse(SCHEMA_SOURCE) as JsonNode & {
  $defs?: Record<string, unknown>;
};

const defs = raw.$defs ?? {};
if (!defs.langMap) throw new Error("gen-zod: $defs.langMap missing from schema");
defs.langMap = toLangMapShape();
if (!defs.langMapList) throw new Error("gen-zod: $defs.langMapList missing from schema (v1.1)");
defs.langMapList = toLangMapListShape();

// v1.10 (#288): normalize the CAPPED langMap shapes (see isCappedLangMap) before
// generation — EN required via `properties`, value caps intact, key enum is
// re-attached post-generation by the same `langMapKeys` guard. The normalized
// tree REPLACES the raw one for the whole generation flow (the rewritten nodes
// are copies; the walk is pure).
const cappedShapes: JsonNode[] = [];
const normalizedRoot = normalizeCappedLangMaps(raw, cappedShapes) as JsonNode & {
  $defs?: Record<string, unknown>;
};
const normalizedDefs = normalizedRoot.$defs ?? {};
if (cappedShapes.length === 0) {
  throw new Error(
    "gen-zod: no capped langMap shape normalized — the v1.10 definition/faq nodes are missing from the schema?",
  );
}

// The platform list is codegen-owned as a VALUE too (issue #152): the generated
// module exports the ids as a const tuple so `types.ts` derives `Platform` /
// `PLATFORMS` from it instead of mirroring the enum by hand. It is read from the
// SAME `$defs.platform` the Zod enum is generated from — the JSON Schema stays
// the single hand-authored home; every other list is generated or derived.
const platformDef = normalizedDefs.platform as JsonNode | undefined;
if (!platformDef || !Array.isArray(platformDef.enum) || platformDef.enum.length === 0) {
  throw new Error("gen-zod: $defs.platform.enum missing (or empty) from schema");
}
const platformValues = (platformDef.enum as unknown[]).map((value) => {
  if (typeof value !== "string") {
    throw new Error(
      `gen-zod: $defs.platform.enum has a non-string entry: ${JSON.stringify(value)}`,
    );
  }
  return value;
});

// The profile-contract version is codegen-owned as a VALUE too (issue #348):
// `pasco doctor` must report the schema the CLI was built against, and the
// published package ships no `schema/` directory — so the version is derived
// from the schema's own `$id` (`.../schema/v1.14/profile.schema.json`) into the
// generated module. The `$id` stays the single hand-authored home; the gate is
// `pnpm gen:zod` freshness (CI), never a hand-kept constant.
const schemaId = typeof raw.$id === "string" ? raw.$id : "";
// Same grammar as `scripts/schema-contract/check.mjs` (the consumer-contract
// gate): anchored origin + schema path. Two parsers that disagree would let the
// generated `PROFILE_SCHEMA_VERSION` and the published manifest name different
// contracts; keeping the regex identical makes them provably equivalent.
const schemaVersionMatch =
  /^https:\/\/profile-as-code\.dev\/schema\/v(\d+\.\d+)\/profile\.schema\.json$/.exec(schemaId);
if (schemaVersionMatch === null) {
  throw new Error(
    `gen-zod: cannot derive the schema version from $id ${JSON.stringify(schemaId)} (expected https://profile-as-code.dev/schema/v<MAJOR.MINOR>/profile.schema.json)`,
  );
}
const schemaVersion = schemaVersionMatch[1] as string;

let droppedRequiredOnlyOneOf = 0;
const inlined = inlineDefs(normalizedRoot, normalizedDefs) as JsonNode;
const generated = jsonSchemaToZod(inlined, { module: "esm", name: "profileSchema", zodVersion: 4 });

// Safety nets — a schema change that silently breaks generation must fail CI.
if (generated.includes("z.any()")) {
  throw new Error(
    "gen-zod: generated output contains z.any() — a $ref or keyword was not resolved",
  );
}

const LANG_MAP_EXPR = 'z.object({ "en": z.string() }).catchall(z.string())';
const langMapCount = generated.split(LANG_MAP_EXPR).length - 1;
if (langMapCount === 0) {
  throw new Error(
    `gen-zod: no langMap expression found — expected at least one "${LANG_MAP_EXPR}"`,
  );
}
const LANG_MAP_LIST_EXPR = 'z.object({ "en": z.array(z.string()) }).catchall(z.array(z.string()))';
const langMapListCount = generated.split(LANG_MAP_LIST_EXPR).length - 1;
if (langMapListCount === 0) {
  throw new Error(
    `gen-zod: no langMapList expression found — expected at least one "${LANG_MAP_LIST_EXPR}" (v1.1)`,
  );
}
// v1.10 (#288): the CAPPED langMap occurrences render as the same object shape
// with a constrained value — wrap each distinct rendered expression with the
// same langMapKeys guard (key enum + EN-required object shape + value caps).
// The count comes from the schema walk (cappedShapes), never from prose.
const cappedGuarded = (() => {
  // F2 del pase fresco (#317): the modifier groups are REQUIRED (≥1 of min|max)
  // — an all-optional regex also matched the BARE langMap expression and wrapped
  // every occurrence twice (`langMapKeys(langMapKeys(...))`, 0→21 over-matched).
  const cappedExprRx =
    /z\.object\(\{ "en": (z\.string(?:\(\))?(?:\.min\(\d+\)|\.max\(\d+\)){1,2}(?:\.max\(\d+\)|\.min\(\d+\))?) \}\)\.catchall\(\1\)/g;
  const found = generated.match(new RegExp(cappedExprRx.source, "g")) ?? [];
  const distinct = [...new Set(found)];
  if (distinct.length < cappedShapes.length) {
    throw new Error(
      `gen-zod: expected ≥${cappedShapes.length} capped langMap expression(s), generated ${distinct.length}`,
    );
  }
  let guarded = generated;
  for (const expr of distinct) {
    guarded = guarded.split(expr).join(`langMapKeys(${expr})`);
  }
  // The over-matched double-wrap must be IMPOSSIBLE: the regex above can only
  // match a value with its own constraint, and the two wrap chains (bare and
  // capped) wrap mutually exclusive expressions.
  if (/langMapKeys\(langMapKeys\(/.test(guarded)) {
    throw new Error(
      "gen-zod: a langMap occurrence got wrapped twice (over-match between the bare and the capped guard) — no Zod output ships like that",
    );
  }
  // An unconstrained leftover means a capped shape rendered as a bare z.record
  // and was never guarded en-required (D12 fail class — the JSON Schema keeps it).
  if (/z\.record\(z\.string\(\), z\.string\(\)\.min\(1\)/.test(guarded)) {
    throw new Error(
      "gen-zod: a capped langMap rendered as a bare z.record and was not key-guarded (en-required lost — D12 fail class)",
    );
  }
  return guarded;
})();

const withKeyGuard = cappedGuarded
  .split(LANG_MAP_EXPR)
  .join(`langMapKeys(${LANG_MAP_EXPR})`)
  .split(LANG_MAP_LIST_EXPR)
  .join(`langMapKeys(${LANG_MAP_LIST_EXPR})`);

const FOOTER = `
/* ---------------------------------------------------------------------------
 * Generated helper — contract fidelity (D3).
 * JSON Schema \`propertyNames: { enum: [en, es, fr] }\` has no Zod equivalent, so
 * every langMap occurrence is wrapped with a superRefine enforcing the key enum.
 * ------------------------------------------------------------------------- */
const LANG_KEYS = ['en', 'es', 'fr'] as const;

function langMapKeys<S extends z.ZodTypeAny>(schema: S) {
  return schema.superRefine((value, ctx) => {
    if (typeof value !== 'object' || value === null) return;
    for (const key of Object.keys(value)) {
      if (!(LANG_KEYS as readonly string[]).includes(key)) {
        ctx.addIssue({
          code: 'custom',
          path: [key],
          message: \`unsupported language key '\${key}' (allowed: en, es, fr)\`,
        });
      }
    }
  });
}
`;

const BANNER = `/**
 * AUTO-GENERATED from schema/profile.schema.json — DO NOT EDIT BY HAND.
 * Contract source (D3): JSON Schema 2020-12 -> Zod.
 * Regenerate with: pnpm gen:zod (packages/core/scripts/gen-zod.ts).
 */

`;

/** Platform ids as a value (issue #152): `types.ts` derives `Platform`/`PLATFORMS`
 *  from this const, so the enum has exactly one hand-authored home (the schema). */
const PLATFORM_VALUES_BLOCK = `
/** Platform ids in schema order — generated from \`$defs.platform.enum\` (D3/D16). */
export const PLATFORM_VALUES = [${platformValues.map((value) => JSON.stringify(value)).join(", ")}] as const;

/** The profile-contract version this build validates — generated from the schema
 *  \`$id\` (issue #348). \`pasco doctor\` reports it; the published package ships no
 *  \`schema/\` directory, so this constant is the runtime's copy of the contract
 *  label. Never hand-edit: regenerate with \`pnpm gen:zod\`. */
export const PROFILE_SCHEMA_VERSION = ${JSON.stringify(schemaVersion)};
`;

mkdirSync(OUT_DIR, { recursive: true });

/** Issue #568 (D19): the pristine contract bytes as a runtime value. `pasco
 *  contract` reads them offline — the published package ships no `schema/`
 *  directory, so the reader needs the bytes embedded. Emitted into THIS file
 *  (not a sibling) so the existing D3 freshness gate (`git diff --exit-code
 *  packages/core/src/generated/schema.zod.ts`) covers the raw copy exactly
 *  like the Zod above. Never hand-edit: regenerate with `pnpm gen:zod`. */
const RAW_SCHEMA_BLOCK = `
/* ---------------------------------------------------------------------------
 * The raw contract (issue #568, D19) — generated from schema/profile.schema.json.
 * Deep-equal to the file (parsed and re-serialized: same data, key order
 * preserved; NOT byte-identical — whitespace and inline-array layout differ).
 * \`pasco contract\` reads the contract offline from this copy. Never hand-edit:
 * regenerate with \`pnpm gen:zod\`.
 * ------------------------------------------------------------------------- */
export const PROFILE_SCHEMA_RAW: unknown = ${JSON.stringify(JSON.parse(SCHEMA_SOURCE), null, 2)};
`;

writeFileSync(
  OUT_PATH,
  `${BANNER}${withKeyGuard}${PLATFORM_VALUES_BLOCK}${FOOTER}${RAW_SCHEMA_BLOCK}`,
  "utf8",
);
console.log(
  `gen-zod: wrote ${OUT_PATH} (${langMapCount} langMap key-guards applied, ` +
    `${platformValues.length} platform values exported, schema v${schemaVersion})` +
    (droppedRequiredOnlyOneOf > 0
      ? ` — ${droppedRequiredOnlyOneOf} required-only oneOf occurrence(s) dropped from Zod (the XOR must be re-checked in core post-Zod — D12 fail class; the JSON Schema keeps it)`
      : ""),
);

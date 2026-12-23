/**
 * schema-reader.ts — the contract reader (issue #568, epic #562, SPEC §7
 * `pasco contract`).
 *
 * The engine already holds every contract answer in memory; what was missing
 * is a READER. This module reads `schema/profile.schema.json` — embedded in
 * the published package as the generated `PROFILE_SCHEMA_RAW` (`pnpm gen:zod`
 * emits the pristine bytes into `generated/schema.zod.ts`, the same file the
 * D3 freshness gate diffs, so the copy cannot drift silently) — and projects
 * it into rows a command can print: type · required/optional · flavor
 * applicability · enum values · limits · one minimal valid example.
 *
 * **Derived, never hand-written (rule 2).** Every row comes from the schema
 * tree; the parity tests (`packages/cli/tests/contract.test.ts`) assert the
 * projection against the repo's `schema/profile.schema.json`, so a schema
 * bump the projection does not follow fails `pnpm test`.
 *
 * **Flavor applicability** is the one dimension JSON Schema cannot express
 * (SPEC §6 — no flavor-conditional). The schema narrates it instead: a
 * leading `vX.Y (additive, brand)` description tag marks a brand-only node,
 * inherited by its children; everything else applies to both flavors (a
 * `flavor: brand` workspace may declare any field and it validates). The
 * marker grammar is mechanical and pinned by the parity test.
 *
 * **Path grammar.** Dot segments name properties; arrays auto-descend into
 * their items (`identity.links.url`); lang-map keys (`en`/`es`/`fr`) resolve
 * to the value schema (`identity.definition.en`); map keys constrained by
 * `propertyNames` resolve when the key satisfies the declared enum or
 * pattern. `oneOf`/`anyOf` descend into the FIRST alternative — the same one
 * the example is built from, so what the example shows is what a query
 * reaches (a v1 limit, declared here).
 *
 * **Example validity (D12 fail class).** `exampleOf` derives from the schema
 * alone, but the schema cannot express every invariant — `if/then` is not
 * used, so rules like `kind: metric` requiring its `metric` block live in
 * core's post-Zod checkers, not in JSON Schema. A schema-derived example can
 * therefore be Zod-valid yet fail `load()`. The ROOT examples are repaired
 * against the engine's own oracle: the per-root examples are assembled into
 * one profile and checked with the same four post-Zod checkers `load()` runs;
 * an issue naming a property MISSING from an example (`root[index].prop`) is
 * repaired by deriving that property from the schema, bounded. Root-listing
 * rows and a scope that is exactly a root property print the repaired example
 * (one example, every surface); deeper scoped rows print schema-derived
 * fragments, whose engine validity is defined only on the assembled profile —
 * `pasco validate` remains the authority. Issues that adding a property
 * cannot fix stop the repair and fail the example-validity test at PR time
 * rather than the command printing a silently engine-invalid example.
 *
 * Offline and deterministic (D19): no network, no clock, no workspace. The
 * example generator and the oracle are pure functions of the schema and of
 * core's own checkers.
 */

import { checkAchievementIntegrity, checkExperienceHighlightRefs } from "./achievements.js";
import { PROFILE_SCHEMA_RAW, profileSchema } from "./generated/schema.zod.js";
import { checkLedgerIntegrity } from "./ledger.js";
import { checkRegistryIntegrity } from "./registry.js";
import type { Flavor, Profile } from "./types.js";

/** The JSON Schema subset this contract uses (draft 2020-12, D3). Structural
 *  — the generated raw copy is typed `unknown` at the boundary and cast here. */
interface SchemaNode {
  $ref?: string;
  $id?: string;
  $defs?: Record<string, SchemaNode>;
  type?: string | string[];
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
  minProperties?: number;
  minimum?: number;
  maximum?: number;
  propertyNames?: SchemaNode;
  oneOf?: SchemaNode[];
  anyOf?: SchemaNode[];
  uniqueItems?: boolean;
  description?: string;
}

/** The frozen limits block of a contract row (`null` = the schema declares
 *  no such limit on this node). */
export interface ContractLimits {
  minLength: number | null;
  maxLength: number | null;
  minItems: number | null;
  maxItems: number | null;
  pattern: string | null;
  format: string | null;
}

/** One row of the contract projection — the unit both the text and the
 *  `--json` surfaces render (one derivation, never two). */
export interface ContractRow {
  /** Dot path; array items auto-descend (no `[]` notation), so every printed
   *  path is directly re-queryable. */
  path: string;
  /** Rendered type: `object` · `map` · `array<object>` · `string` · `langMap`
   *  · `oneOf(string | number)` · … */
  type: string;
  /** Required by the parent node. */
  required: boolean;
  /** Flavor applicability, derived from the schema's narration marker. */
  flavors: readonly Flavor[];
  /** Enum values when the node (or its items) is an enum; `const` renders as
   *  a one-value enum. `null` when not an enum. */
  enum: readonly string[] | null;
  limits: ContractLimits;
  /** One minimal valid example value, derived from the node. Root rows — and
   *  a scope that is exactly a root property — carry the engine-repaired
   *  example (valid against the full `load()` gate, not only Zod); deeper
   *  scoped rows carry schema-derived fragments. */
  example: unknown;
}

/** The frozen `--json` payload (`data` of the standard envelope). */
export interface ContractView {
  /** Payload version — a consumer refuses a version it does not know (D22
   *  convention). Distinct from `contract`, the profile-contract version. */
  schemaVersion: "1";
  /** The profile-contract version described, derived from the schema `$id`. */
  contract: string;
  /** The scope: `null` at root, else the queried dot path. */
  path: string | null;
  /** The scoped node itself (`null` at root — the root listing has no single
   *  node). */
  node: ContractRow | null;
  /** The children rows of the scope (root properties at root). */
  properties: ContractRow[];
}

/** Thrown when a dot path does not resolve. `nearest` is the closest existing
 *  path (Levenshtein over the enumerated paths plus the typed path's resolving
 *  prefixes and their finite keys, schema order on ties), or `null` when
 *  nothing is close enough to suggest. */
export class UnknownContractPathError extends Error {
  readonly path: string;
  readonly nearest: string | null;

  constructor(path: string, nearest: string | null) {
    super(`unknown contract path "${path}"`);
    this.name = "UnknownContractPathError";
    this.path = path;
    this.nearest = nearest;
  }
}

// ---------------------------------------------------------------------------
// Schema access
// ---------------------------------------------------------------------------

const ROOT = PROFILE_SCHEMA_RAW as SchemaNode;

/** Resolve `#/$defs/<name>` references, MERGEING site siblings over the def
 *  (draft 2020-12 processes `$ref` siblings; this contract uses them for
 *  per-site `description`). Returns a fresh object — never mutates the
 *  generated raw copy. */
function resolve(node: SchemaNode, seen: ReadonlySet<string> = new Set()): SchemaNode {
  if (typeof node.$ref !== "string") return node;
  const match = /^#\/\$defs\/(.+)$/.exec(node.$ref);
  if (match === null) return node;
  const name = match[1] as string;
  if (seen.has(name)) return node; // circular — the contract has none (gen-zod asserts it)
  const def = ROOT.$defs?.[name];
  if (def === undefined) return node;
  const { $ref: _dropped, ...site } = node;
  void _dropped;
  return resolve({ ...def, ...site }, new Set([...seen, name]));
}

/** The profile-contract version, derived from the schema `$id` (the same
 *  grammar `gen-zod` uses for `PROFILE_SCHEMA_VERSION`). */
function contractVersion(): string {
  const id = typeof ROOT.$id === "string" ? ROOT.$id : "";
  const match = /^https:\/\/profile-as-code\.dev\/schema\/v(\d+\.\d+)\/profile\.schema\.json$/.exec(
    id,
  );
  if (match === null) {
    throw new Error(
      `schema-reader: cannot derive the contract version from $id ${JSON.stringify(id)}`,
    );
  }
  return match[1] as string;
}

// ---------------------------------------------------------------------------
// Node classification
// ---------------------------------------------------------------------------

/** A langMap node: `propertyNames` + schema `additionalProperties` + `en`
 *  required (the D8/§11 rule). Capped langMaps (definition, faq q/a) share
 *  the shape with value limits on `additionalProperties`. */
function isLangMap(node: SchemaNode): boolean {
  const resolved = resolve(node);
  return (
    resolved.type === "object" &&
    resolved.propertyNames !== undefined &&
    typeof resolved.additionalProperties === "object" &&
    (resolved.required ?? []).includes("en")
  );
}

function isLangMapList(node: SchemaNode): boolean {
  if (!isLangMap(node)) return false;
  const value = resolve(node).additionalProperties as SchemaNode;
  return resolve(value).type === "array";
}

/** A map node: object whose values share one schema (`additionalProperties`
 *  is a schema) and which is not a langMap. Keys may be constrained by
 *  `propertyNames` (enum or pattern). */
function isMap(node: SchemaNode): boolean {
  const resolved = resolve(node);
  return (
    resolved.type === "object" &&
    resolved.properties === undefined &&
    typeof resolved.additionalProperties === "object" &&
    !isLangMap(resolved)
  );
}

/** The oneOf/anyOf alternatives that carry CONTENT. Required-only
 *  alternatives (`{ required: [...] }` — the locator XOR pattern) constrain
 *  the PARENT's own properties instead; gen-zod drops them for Zod and core
 *  re-checks the XOR post-Zod (D12), so the reader must not mistake them for
 *  content alternatives. */
function contentAlternatives(node: SchemaNode): SchemaNode[] {
  const resolved = resolve(node);
  const alternatives = resolved.oneOf ?? resolved.anyOf;
  if (!Array.isArray(alternatives)) return [];
  return alternatives.filter((alt) => {
    const keys = Object.keys(resolve(alt));
    return !(keys.length > 0 && keys.every((key) => key === "required"));
  });
}

/** The required lists of the required-only XOR alternatives (locator
 *  pattern), in declaration order. */
function requiredOnlyLists(node: SchemaNode): string[][] {
  const resolved = resolve(node);
  const alternatives = resolved.oneOf ?? resolved.anyOf;
  if (!Array.isArray(alternatives)) return [];
  const out: string[][] = [];
  for (const alt of alternatives) {
    const resolvedAlt = resolve(alt);
    const keys = Object.keys(resolvedAlt);
    if (
      keys.length > 0 &&
      keys.every((key) => key === "required") &&
      Array.isArray(resolvedAlt.required)
    ) {
      out.push(resolvedAlt.required.filter((r): r is string => typeof r === "string"));
    }
  }
  return out;
}

/** True when the node's oneOf/anyOf IS its content (no own type or
 *  properties) — as opposed to an XOR constraint over its own properties. */
function hasContentAlternatives(node: SchemaNode): boolean {
  const resolved = resolve(node);
  return (
    resolved.type === undefined &&
    resolved.properties === undefined &&
    contentAlternatives(resolved).length > 0
  );
}

/** The key enum of a `propertyNames` constraint, when it is one (finite key
 *  space — lang maps and platform-keyed maps). */
function propertyNameEnum(node: SchemaNode): readonly string[] | null {
  const pn = resolve(node).propertyNames;
  if (pn === undefined) return null;
  const resolved = resolve(pn);
  if (!Array.isArray(resolved.enum)) return null;
  return resolved.enum.filter((v): v is string => typeof v === "string");
}

/** The key pattern of a `propertyNames` constraint, when it is one. */
function propertyNamePattern(node: SchemaNode): string | null {
  const pn = resolve(node).propertyNames;
  if (pn === undefined) return null;
  const resolved = resolve(pn);
  return typeof resolved.pattern === "string" ? resolved.pattern : null;
}

// ---------------------------------------------------------------------------
// Flavor applicability (the narration marker)
// ---------------------------------------------------------------------------

const BOTH_FLAVORS: readonly Flavor[] = ["person", "brand"];

/** The flavor marker of a node's own description: a leading
 *  `vX.Y (additive, brand)` tag marks brand-only; `flavor-neutral` and every
 *  other tag leave applicability unchanged (inherited). JSON Schema has no
 *  flavor-conditional (SPEC §6), so this narration is the machine-readable
 *  signal — mechanical, and pinned by the parity test. */
function ownFlavorMarker(node: SchemaNode): readonly Flavor[] | null {
  const description = resolve(node).description;
  if (typeof description !== "string") return null;
  const tag = /^v\d+\.\d+ \(([^)]*)\)/.exec(description);
  if (tag === null) return null;
  const label = tag[1] as string;
  if (/\bbrand\b/.test(label) && !/flavor-neutral/.test(label)) return ["brand"];
  return null;
}

// ---------------------------------------------------------------------------
// Type rendering
// ---------------------------------------------------------------------------

/** Shallow type label of a node (used inside `array<…>` and `oneOf(…)`). */
/** The keyword a node's content alternatives are declared with — the label
 *  must say what the schema says (`oneOf` asserts exactly-one; `anyOf` does
 *  not). */
function alternativesKeyword(node: SchemaNode): "oneOf" | "anyOf" {
  const resolved = resolve(node);
  return Array.isArray(resolved.oneOf) ? "oneOf" : "anyOf";
}

function shallowType(node: SchemaNode): string {
  const resolved = resolve(node);
  if (resolved.const !== undefined) return typeof resolved.const;
  if (hasContentAlternatives(resolved)) return alternativesKeyword(resolved);
  if (isLangMapList(resolved)) return "langMapList";
  if (isLangMap(resolved)) return "langMap";
  const type = resolved.type;
  if (Array.isArray(type)) return type.join(" | ");
  if (typeof type === "string") {
    if (type === "object") return isMap(resolved) ? "map" : "object";
    return type;
  }
  if (Array.isArray(resolved.enum)) return typeof resolved.enum[0];
  if (resolved.properties !== undefined) return "object";
  return "any";
}

/** The row's type label. */
function renderType(node: SchemaNode): string {
  const resolved = resolve(node);
  if (hasContentAlternatives(resolved)) {
    const inner = [...new Set(contentAlternatives(resolved).map((alt) => shallowType(alt)))].join(
      " | ",
    );
    return `${alternativesKeyword(resolved)}(${inner})`;
  }
  if (isLangMapList(resolved)) return "langMapList";
  if (isLangMap(resolved)) return "langMap";
  const type = resolved.type;
  if (type === "array") {
    const items = resolved.items;
    return `array<${items === undefined ? "any" : shallowType(items)}>`;
  }
  if (typeof type === "string") {
    if (type === "object") return isMap(resolved) ? "map" : "object";
    return type;
  }
  if (Array.isArray(type)) return type.join(" | ");
  return shallowType(resolved);
}

// ---------------------------------------------------------------------------
// Row construction
// ---------------------------------------------------------------------------

/** The enum of a node: its own, else its items' (an array of enum strings
 *  renders the item enum), else a `const` as a one-value enum. */
function extractEnum(node: SchemaNode): readonly string[] | null {
  const resolved = resolve(node);
  if (resolved.const !== undefined) return [String(resolved.const)];
  if (Array.isArray(resolved.enum)) {
    return resolved.enum.filter((v): v is string => typeof v === "string");
  }
  if (resolved.type === "array" && resolved.items !== undefined) {
    const items = resolve(resolved.items);
    if (Array.isArray(items.enum)) {
      return items.enum.filter((v): v is string => typeof v === "string");
    }
  }
  return null;
}

/** The limits of a node. A langMap row carries its VALUE schema's limits
 *  (what a reader asks: "how long can a definition value be"); a map row
 *  carries none (the value schema is reachable by scoping into a key).
 *  Declared scope: the block projects exactly
 *  minLength/maxLength/minItems/maxItems/pattern/format. Numeric
 *  minimum/maximum, minProperties, uniqueItems and limits living inside
 *  oneOf/anyOf alternatives are NOT projected (the example still respects
 *  them) — declared in the SPEC §7 row and the command help so two readers
 *  cannot disagree about what an all-null block means. */
function extractLimits(node: SchemaNode): ContractLimits {
  const resolved = resolve(node);
  const source = isLangMap(resolved)
    ? resolve(resolved.additionalProperties as SchemaNode)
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

function buildRow(
  path: string,
  node: SchemaNode,
  required: boolean,
  inheritedFlavors: readonly Flavor[],
  example?: unknown,
): ContractRow {
  const flavors = ownFlavorMarker(node) ?? inheritedFlavors;
  return {
    path,
    type: renderType(node),
    required,
    flavors,
    enum: extractEnum(node),
    limits: extractLimits(node),
    example: example === undefined ? exampleOf(node) : example,
  };
}

// ---------------------------------------------------------------------------
// The minimal valid example (pure function of the node)
// ---------------------------------------------------------------------------

/** Candidate string values, most generic first, tried in order against a
 *  node's `pattern` + length limits. Every pattern this contract declares is
 *  covered by some candidate (pinned by the example-validity test). */
const STRING_CANDIDATES: readonly string[] = [
  "example",
  "https://example.com/",
  "user@example.com",
  "US",
  "identity",
  "experience:example",
  "10.0000/example",
  "0.0.0",
  "2000-01-01",
  "2000-01-01T00:00:00Z",
  "0000-0000-0000-0000",
  "http-500",
  `sha256:${"0".repeat(64)}`,
  "0".repeat(64),
  "a",
];

/** Fit a candidate into the node's length limits (pad by repetition, slice
 *  down) — deterministic, and validity is re-checked by the caller. */
function fitLength(candidate: string, min: number | null, max: number | null): string {
  let value = candidate;
  if (min !== null && value.length < min) {
    value = candidate.repeat(Math.ceil(min / Math.max(candidate.length, 1))).slice(0, min);
  }
  if (max !== null && value.length > max) value = value.slice(0, Math.max(max, 0));
  return value;
}

function stringExample(node: SchemaNode, salt = 0): string {
  const resolved = resolve(node);
  const min = typeof resolved.minLength === "number" ? resolved.minLength : null;
  const max = typeof resolved.maxLength === "number" ? resolved.maxLength : null;
  const pattern = typeof resolved.pattern === "string" ? resolved.pattern : null;
  let regex: RegExp | null = null;
  if (pattern !== null) {
    try {
      regex = new RegExp(pattern);
    } catch {
      regex = null; // an unparseable pattern falls through to the generic fit
    }
  }
  const fits = (value: string): boolean =>
    (min === null || value.length >= min) &&
    (max === null || value.length <= max) &&
    (regex === null || regex.test(value));
  let base: string;
  if (resolved.format === "date") base = fitLength("2000-01-01", min, max);
  else if (resolved.format === "date-time") base = fitLength("2000-01-01T00:00:00Z", min, max);
  else if (regex !== null) {
    base = fitLength("example", min, max);
    for (const candidate of STRING_CANDIDATES) {
      const fitted = fitLength(candidate, min, max);
      if (regex.test(fitted)) {
        base = fitted;
        break;
      }
    }
  } else base = fitLength("example", min, max);
  // Array items after the first carry an index salt so a minItems > 1 example
  // shows DISTINCT rows (duplicate ids would misread as a bug) — kept only
  // when the suffixed value still satisfies every constraint, else the base.
  if (salt > 0) {
    const suffixed = `${base}-${salt}`;
    if (fits(suffixed)) return suffixed;
  }
  return base;
}

/** Key candidates for map keys whose `propertyNames` is a pattern (finite
 *  enumeration is impossible); the first match wins. A map with NO
 *  `propertyNames` constraint takes the generic "example" key. */
const MAP_KEY_CANDIDATES: readonly string[] = ["identity", "experience:example", "example"];

function mapKeyExamples(node: SchemaNode, count: number): string[] {
  const resolved = resolve(node);
  const keys: string[] = [];
  const enumKeys = propertyNameEnum(resolved);
  const pattern = propertyNamePattern(resolved);
  if (enumKeys !== null) {
    for (const key of enumKeys) {
      if (keys.length >= count) break;
      keys.push(key);
    }
  } else if (pattern !== null) {
    let regex: RegExp | null = null;
    try {
      regex = new RegExp(pattern);
    } catch {
      regex = null;
    }
    for (const candidate of MAP_KEY_CANDIDATES) {
      if (keys.length >= count) break;
      if (regex === null || regex.test(candidate)) keys.push(candidate);
    }
  } else {
    keys.push("example");
  }
  while (keys.length < count) keys.push(`example-${keys.length}`);
  return keys;
}

const MAX_EXAMPLE_DEPTH = 32;

/** One minimal valid example value for a node: required properties only
 *  (an all-optional object shows every property — its minimal valid value,
 *  {}, would teach no shape), `minItems` items (at least one, so the item
 *  shape is visible — always valid because `minItems` absent means no lower
 *  bound), first enum value, first `oneOf` alternative. Pure and
 *  deterministic (D19). `salt` is the array-item index, threaded so repeated
 *  items differ (see stringExample). */
function exampleOf(node: SchemaNode, depth = 0, salt = 0): unknown {
  if (depth > MAX_EXAMPLE_DEPTH) return null;
  const resolved = resolve(node);
  if (resolved.const !== undefined) return resolved.const;
  if (Array.isArray(resolved.enum) && resolved.enum.length > 0) return resolved.enum[0];
  if (hasContentAlternatives(resolved)) {
    return exampleOf(contentAlternatives(resolved)[0] as SchemaNode, depth + 1, salt);
  }
  if (isLangMap(resolved)) {
    const value = resolved.additionalProperties as SchemaNode;
    const count = Math.max(
      typeof resolved.minProperties === "number" ? resolved.minProperties : 1,
      1,
    );
    const keys = mapKeyExamples(resolved, count);
    const out: Record<string, unknown> = {};
    for (const key of keys) out[key] = exampleOf(value, depth + 1, salt);
    return out;
  }
  const type = resolved.type;
  if (type === "object" || (type === undefined && resolved.properties !== undefined)) {
    if (isMap(resolved)) {
      const value = resolved.additionalProperties as SchemaNode;
      const count = Math.max(
        typeof resolved.minProperties === "number" ? resolved.minProperties : 1,
        1,
      );
      const out: Record<string, unknown> = {};
      for (const key of mapKeyExamples(resolved, count))
        out[key] = exampleOf(value, depth + 1, salt);
      return out;
    }
    const properties = resolved.properties ?? {};
    // A required-only oneOf (the locator XOR) constrains the node's OWN
    // properties: the first alternative's required names join the required
    // set, so the example satisfies the XOR branch it displays.
    const xorRequired = requiredOnlyLists(resolved)[0] ?? [];
    const required = [...new Set([...(resolved.required ?? []), ...xorRequired])];
    const out: Record<string, unknown> = {};
    for (const name of required) {
      const prop = properties[name];
      if (prop !== undefined) out[name] = exampleOf(prop, depth + 1, salt);
    }
    // An all-optional object shows EVERY property: its minimal valid value
    // ({}) would show no shape at all, and the example exists to teach the
    // shape. Required-bearing objects stay minimal (required only).
    if (Object.keys(out).length === 0 && Object.keys(properties).length > 0) {
      for (const [name, prop] of Object.entries(properties)) {
        out[name] = exampleOf(prop, depth + 1, salt);
      }
    }
    // minProperties above the required count: add optional properties in
    // declaration order until the minimum is met.
    const minProperties = typeof resolved.minProperties === "number" ? resolved.minProperties : 0;
    if (Object.keys(out).length < minProperties) {
      for (const [name, prop] of Object.entries(properties)) {
        if (Object.keys(out).length >= minProperties) break;
        if (!(name in out)) out[name] = exampleOf(prop, depth + 1, salt);
      }
    }
    return out;
  }
  if (type === "array") {
    const items = resolved.items ?? {};
    // uniqueItems only ever appears without minItems in this contract, so the
    // single-item example satisfies it trivially.
    const count = Math.max(typeof resolved.minItems === "number" ? resolved.minItems : 0, 1);
    const out: unknown[] = [];
    for (let i = 0; i < count; i += 1) out.push(exampleOf(items, depth + 1, i));
    return out;
  }
  if (type === "string" || type === undefined) return stringExample(resolved, salt);
  if (type === "number" || type === "integer") {
    let value = typeof resolved.minimum === "number" ? resolved.minimum : 0;
    if (typeof resolved.maximum === "number" && value > resolved.maximum) value = resolved.maximum;
    return type === "integer" ? Math.round(value) : value;
  }
  if (type === "boolean") return true;
  if (Array.isArray(type)) return exampleOf({ ...resolved, type: type[0] }, depth + 1, salt);
  return null;
}

// ---------------------------------------------------------------------------
// Engine-valid root examples (the post-Zod oracle)
// ---------------------------------------------------------------------------

/** The post-Zod checkers `load()` runs, in `load()`'s order (D12 fail class).
 *  The schema cannot express these invariants (`if/then` is not used), so they
 *  live in core — which means a schema-derived example can be Zod-valid yet
 *  fail `load()`. */
function engineIssues(profile: Profile): { path: string; message: string }[] {
  return [
    ...checkLedgerIntegrity(profile),
    ...checkRegistryIntegrity(profile),
    ...checkAchievementIntegrity(profile),
    ...checkExperienceHighlightRefs(profile),
  ];
}

/** The issue-path shape a repair can fix: a property MISSING from an array
 *  item of a root example (`achievements[0].metric` — the conditionally
 *  required block class). Anything else (dangling refs, duplicate ids,
 *  visibility leaks, map-key issues) is not repairable by adding a property. */
const REPAIRABLE_ISSUE_PATH = /^([A-Za-z][A-Za-z0-9]*)\[(\d+)\]\.([A-Za-z][A-Za-z0-9]*)$/;

const MAX_REPAIR_ROUNDS = 8;

/** The root examples, repaired against the engine's own post-Zod checkers.
 *
 *  The per-root examples are assembled into one profile and checked with the
 *  same four checkers `load()` runs. A repairable issue is fixed by deriving
 *  the missing property's example from the schema and re-checking, bounded;
 *  when no issue is repairable the loop stops and the examples stay
 *  schema-derived — the example-validity test then fails at PR time instead of
 *  the command printing a silently engine-invalid example. Offline and
 *  deterministic (D19): the oracle is core's own pure checkers. */
function rootExamples(): Map<string, unknown> {
  const children = childSpace(ROOT).children;
  const examples = new Map<string, unknown>();
  for (const child of children) examples.set(child.name, exampleOf(child.node));
  for (let round = 0; round < MAX_REPAIR_ROUNDS; round += 1) {
    const parsed = profileSchema.safeParse(Object.fromEntries(examples));
    if (!parsed.success) return examples; // schema-invalid: the validity test catches it
    const issues = engineIssues(parsed.data);
    if (issues.length === 0) return examples;
    let repaired = false;
    for (const issue of issues) {
      const match = REPAIRABLE_ISSUE_PATH.exec(issue.path);
      if (match === null) continue;
      const root = match[1] as string;
      const example = examples.get(root);
      if (!Array.isArray(example)) continue;
      const row: unknown = example[Number(match[2])];
      if (typeof row !== "object" || row === null || Array.isArray(row)) continue;
      const prop = match[3] as string;
      if (prop in row) continue; // present but invalid — not repairable by adding
      const child = children.find((c) => c.name === root);
      const items = child === undefined ? undefined : resolve(child.node).items;
      const propNode = items === undefined ? undefined : resolve(items).properties?.[prop];
      if (propNode === undefined) continue;
      (row as Record<string, unknown>)[prop] = exampleOf(propNode);
      repaired = true;
    }
    if (!repaired) return examples;
  }
  return examples;
}

// ---------------------------------------------------------------------------
// Child space — one accessor for rows, walking and enumeration
// ---------------------------------------------------------------------------

interface Child {
  name: string;
  node: SchemaNode;
  required: boolean;
}

interface ChildSpace {
  /** The rows a listing shows (fixed properties, array items, lang keys). */
  children: Child[];
  /** Segment resolution for the path walk (also accepts map keys). */
  resolve(segment: string): Child | null;
}

/** The child space of a node. Arrays auto-descend into their items; lang maps
 *  expose their lang keys; maps resolve keys constrained by `propertyNames`
 *  but list no rows (the key space is dynamic or large); `oneOf`/`anyOf`
 *  delegate to the first alternative that resolves — the same one the
 *  example is built from. */
function childSpace(node: SchemaNode): ChildSpace {
  const resolved = resolve(node);
  if (hasContentAlternatives(resolved)) {
    // The FIRST content alternative only — the same one `exampleOf` builds
    // from, so what the example shows is what a query reaches (a union would
    // show fields the example never produces). Required-only XOR alternatives
    // (locator) are NOT content: the node's own properties below serve them.
    return childSpace(contentAlternatives(resolved)[0] as SchemaNode);
  }
  if (resolved.type === "array") {
    const items = resolved.items;
    if (items === undefined) return { children: [], resolve: () => null };
    return childSpace(items);
  }
  if (isLangMap(resolved)) {
    const value = resolved.additionalProperties as SchemaNode;
    const keys = propertyNameEnum(resolved) ?? ["en"];
    const children: Child[] = keys.map((key) => ({
      name: key,
      node: value,
      required: key === "en",
    }));
    return {
      children,
      resolve: (segment) =>
        keys.includes(segment) ? { name: segment, node: value, required: segment === "en" } : null,
    };
  }
  if (isMap(resolved)) {
    const value = resolved.additionalProperties as SchemaNode;
    const enumKeys = propertyNameEnum(resolved);
    const pattern = propertyNamePattern(resolved);
    let regex: RegExp | null = null;
    if (pattern !== null) {
      try {
        regex = new RegExp(pattern);
      } catch {
        regex = null;
      }
    }
    return {
      children: [],
      resolve: (segment) => {
        if (enumKeys !== null) {
          return enumKeys.includes(segment)
            ? { name: segment, node: value, required: false }
            : null;
        }
        if (regex !== null) {
          return regex.test(segment) ? { name: segment, node: value, required: false } : null;
        }
        return { name: segment, node: value, required: false };
      },
    };
  }
  const properties = resolved.properties;
  if (properties !== undefined) {
    const required = resolved.required ?? [];
    const children: Child[] = Object.entries(properties).map(([name, prop]) => ({
      name,
      node: prop,
      required: required.includes(name),
    }));
    return {
      children,
      resolve: (segment) => {
        const prop = properties[segment];
        return prop === undefined
          ? null
          : { name: segment, node: prop, required: required.includes(segment) };
      },
    };
  }
  return { children: [], resolve: () => null };
}

// ---------------------------------------------------------------------------
// Path walking, enumeration, nearest suggestion
// ---------------------------------------------------------------------------

interface WalkStep {
  node: SchemaNode;
  required: boolean;
  flavors: readonly Flavor[];
}

interface WalkResult {
  /** The final node when every segment resolved, else `null`. */
  step: WalkStep | null;
  /** Every resolving prefix, shortest first, with the node it reaches. Map
   *  keys constrained by `propertyNames` RESOLVE by query but are not
   *  enumerated by `contractPaths()` (a pattern key space is infinite), so a
   *  typo inside one falls outside the enumerated candidate space — these
   *  prefixes restore it for the nearest-path suggestion. */
  prefixes: { prefix: string; node: SchemaNode }[];
}

/** Walk a dot path from the root, collecting the resolving prefixes on the
 *  way. Returns the final node with its required flag and inherited flavors
 *  when every segment resolves, else `step: null`. */
function walk(path: string): WalkResult {
  const segments = path.split(".");
  let current: WalkStep = { node: ROOT, required: false, flavors: BOTH_FLAVORS };
  const prefixes: { prefix: string; node: SchemaNode }[] = [];
  let prefix = "";
  for (const segment of segments) {
    const space = childSpace(current.node);
    const child = space.resolve(segment);
    if (child === null) return { step: null, prefixes };
    prefix = prefix === "" ? segment : `${prefix}.${segment}`;
    current = {
      node: child.node,
      required: child.required,
      flavors: ownFlavorMarker(child.node) ?? current.flavors,
    };
    prefixes.push({ prefix, node: current.node });
  }
  return { step: current, prefixes };
}

/** Every ENUMERABLE dot path, in schema order. Declared limit:
 *  a map whose keys are constrained by a propertyNames PATTERN
 *  contributes its own path only — its keys are infinite — so the keys of maps
 *  nested under it (e.g. the platform keys of `deployments.identity`, whose
 *  value is the enum-keyed `deploymentSurfaces`) RESOLVE by query through
 *  `readContract` but are NOT enumerated here; the nearest-path suggestion
 *  reaches them through the typed path's resolving prefixes instead
 *  (`nearestPath`). Used for the suggestion and pinned by the parity test. */
export function contractPaths(): string[] {
  const paths: string[] = [];
  const visit = (node: SchemaNode, prefix: string, depth: number): void => {
    if (depth > MAX_EXAMPLE_DEPTH) return;
    const space = childSpace(node);
    for (const child of space.children) {
      const path = prefix === "" ? child.name : `${prefix}.${child.name}`;
      paths.push(path);
      visit(child.node, path, depth + 1);
    }
  };
  visit(ROOT, "", 0);
  return paths;
}

/** Levenshtein distance — the nearest-path suggestion metric (deterministic,
 *  no dependencies). */
function editDistance(a: string, b: string): number {
  const previous: number[] = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    let diagonal = previous[0] as number;
    previous[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const above = previous[j] as number;
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      previous[j] = Math.min(
        (previous[j] as number) + 1,
        (previous[j - 1] as number) + 1,
        diagonal + cost,
      );
      diagonal = above;
    }
  }
  return previous[b.length] as number;
}

/** The finite key set of a node, when its keys are enumerable: a
 *  `propertyNames` enum, or a langMap's lang keys (the same set `childSpace`
 *  lists). `null` when the key space is open — a pattern or no constraint —
 *  where enumeration is impossible. */
function finiteKeys(node: SchemaNode): readonly string[] | null {
  const resolved = resolve(node);
  return propertyNameEnum(resolved) ?? (isLangMap(resolved) ? ["en"] : null);
}

/** The closest existing path to `path` (schema order on ties), or `null`
 *  when the best distance is more than half the path length — a suggestion
 *  that far off would mislead rather than remediate. The candidate space is
 *  the enumerated paths PLUS the typed path's resolving prefixes and their
 *  finite keys: a typo inside a map key space the enumeration cannot list
 *  (`deployments.identity.github-readmee`) still names the nearest real path
 *  (`deployments.identity.github-readme`). An open key space (no
 *  `propertyNames`, or pattern keys) contributes only its prefix. */
function nearestPath(
  path: string,
  prefixes: { prefix: string; node: SchemaNode }[],
): string | null {
  const candidates = new Set<string>(contractPaths());
  for (const { prefix, node } of prefixes) {
    if (prefix !== path) candidates.add(prefix);
    const keys = finiteKeys(node);
    if (keys !== null) {
      for (const key of keys) candidates.add(`${prefix}.${key}`);
    }
  }
  let best: string | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const candidate of candidates) {
    if (candidate === path) continue;
    const distance = editDistance(path, candidate);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = candidate;
    }
  }
  if (best === null || bestDistance > Math.floor(path.length / 2)) return null;
  return best;
}

// ---------------------------------------------------------------------------
// The public reader
// ---------------------------------------------------------------------------

/** Read the contract: the root listing (no path) or the scoped subtree.
 *  Throws `UnknownContractPathError` (with the nearest existing path) when
 *  the dot path does not resolve. Offline, deterministic, no workspace. */
export function readContract(path?: string): ContractView {
  const contract = contractVersion();
  const examples = rootExamples();
  if (path === undefined) {
    const space = childSpace(ROOT);
    return {
      schemaVersion: "1",
      contract,
      path: null,
      node: null,
      properties: space.children.map((child) =>
        buildRow(child.name, child.node, child.required, BOTH_FLAVORS, examples.get(child.name)),
      ),
    };
  }
  const result = walk(path);
  if (result.step === null) {
    throw new UnknownContractPathError(path, nearestPath(path, result.prefixes));
  }
  const step = result.step;
  const space = childSpace(step.node);
  // A scope that is exactly a root property prints the SAME engine-repaired
  // example the root listing prints — one example, every surface. Deeper
  // scopes print schema-derived fragments (their engine validity is defined
  // only on the assembled profile).
  const rootExample = path.split(".").length === 1 ? examples.get(path) : undefined;
  return {
    schemaVersion: "1",
    contract,
    path,
    node: buildRow(path, step.node, step.required, step.flavors, rootExample),
    properties: space.children.map((child) =>
      buildRow(`${path}.${child.name}`, child.node, child.required, step.flavors),
    ),
  };
}

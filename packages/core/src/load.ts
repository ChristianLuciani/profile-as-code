/**
 * load(workspace) — parse the facts files (`facts/*.yaml`, legacy `content/*.yaml`
 * — D30) of a profile-data workspace, merge
 * into one Profile, validate against the generated Zod schema (fail on schema,
 * D12) and normalize.
 *
 * File → root property mapping (schema/README.md): the file NAME is the root
 * property — `identity.yaml` contributes `identity`, `bios.yaml` contributes
 * `bios[]`, `active.yaml` contributes `active`, … Files are optional except that
 * the merged profile must satisfy the schema (`identity` is required at profile
 * level). Unknown top-level properties fail validation — `additionalProperties:
 * false` (that IS the fail-on-schema side of D12). Unknown *files* therefore also
 * fail, via their root key.
 */

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { parse as parseToml } from "@iarna/toml";
import { parseDocument } from "yaml";
import type { z } from "zod";
import { checkAchievementIntegrity, checkExperienceHighlightRefs } from "./achievements.js";
import { profileSchema } from "./generated/schema.zod.js";
import { checkLedgerIntegrity } from "./ledger.js";
import { checkRegistryIntegrity } from "./registry.js";
import type { LoadedProfile, Profile } from "./types.js";

/** Workspace-level failure: missing/unreadable facts dir, bad YAML, config error. */
export class LoadError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "LoadError";
  }
}

/**
 * One schema violation — the refusal contract (SPEC §7.13, #569). `path` is
 * stable; `message` is human prose; `hint` is optional additive guidance;
 * `expected`/`actual` carry the structural data a `--json` consumer reads
 * instead of parsing prose.
 */
export interface SchemaIssue {
  path: string;
  message: string;
  hint?: string;
  expected?: string | number | readonly string[];
  actual?: string | number;
}

/** Enums larger than this never dump their value list inline (#569): a list a
 *  reader can hold in their head stays inline; a 49-value dump never does. The
 *  full list travels in `--json` `expected` (and, once #568 lands, a hint may
 *  point at `pasco contract <path>`). */
export const INLINE_ENUM_LIMIT = 8;

/** Case-insensitive Levenshtein distance — the deterministic, offline edit
 *  distance the enum suggestion gate reads (#569). */
function editDistance(a: string, b: string): number {
  let previous = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const current: number[] = [i];
    for (let j = 1; j <= b.length; j++) {
      current[j] = Math.min(
        (previous[j] ?? 0) + 1,
        (current[j - 1] ?? 0) + 1,
        (previous[j - 1] ?? 0) + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    previous = current;
  }
  return previous[b.length] ?? 0;
}

/**
 * The ONE nearest enum value a refusal may name (#569) — deterministic,
 * offline, case-insensitive, and only when the typed value is genuinely close:
 * a case-insensitive PREFIX of the candidate (a truncated slug — `github` →
 * `github-org`) or within edit distance 2 when the TYPED value itself has at
 * least 4 characters (the typo zone — `linkedn` → `linkedin`; the guard sits
 * on the typed value, so a shorter typing gets no distance-based suggestion
 * even when a candidate is within distance 2). The PREFIX rule carries no
 * length guard: a short typing that is a prefix still suggests (`g` → `gmb`).
 * A value that is neither a prefix of any candidate nor inside the typo zone
 * gets NO suggestion (`myspace`, `fb`). Ties break by enum order — the first
 * candidate at the minimal distance wins. Exported so
 * the gate is pinned by a test.
 */
export function nearestEnumValue(typed: string, values: readonly string[]): string | null {
  const value = typed.toLowerCase();
  if (value.length === 0) return null;
  // Ties break by enum order because the loop walks values in order and the
  // first candidate at the minimal distance wins (#598 pass 4 F4: the old
  // `index < best.index` clause was unreachable — indices only increase).
  let best: { candidate: string; distance: number } | null = null;
  for (const candidate of values) {
    const lowered = candidate.toLowerCase();
    const distance = editDistance(value, lowered);
    const close = lowered.startsWith(value) || (distance <= 2 && value.length >= 4);
    if (!close) continue;
    if (best === null || distance < best.distance) {
      best = { candidate, distance };
    }
  }
  return best === null ? null : best.candidate;
}

/**
 * The bounded remedy table (#569): the `socialHandles[].platform` values a
 * brand workspace means when it types the person slug. The platform enum is
 * shared across flavors (D16), so `linkedin`/`instagram` validate today and
 * these rows arm only when a violation actually carries the value — which
 * today only `github` does (the other two are valid enum values, so no refusal
 * fires for them; the rows stay declared for the day the enum or the
 * validation changes).
 */
export const BRAND_PLATFORM_REMEDY: Readonly<Record<string, string>> = {
  github: "github-org",
  linkedin: "linkedin-page",
  instagram: "instagram-standalone",
};

/**
 * The remedy a violation can name (#569), or null — a bounded table, no
 * guessing: every row keys on the violation path plus the actual value (or on
 * the path plus the flavor when the path is flavor-scoped, like
 * `socialHandles[].platform`) and names a field the contract already declares.
 * Exported so the table is pinned by a test.
 */
export function remedyHint(path: string, actual: unknown, flavor: unknown): string | null {
  if (typeof actual !== "string") return null;
  const value = actual.toLowerCase();
  if (/^identity\.links\.\d+\.url$/.test(path) && value.startsWith("mailto:")) {
    return "use identity.email (a contact address is a field, not a link)";
  }
  if (/^socialHandles\.\d+\.platform$/.test(path)) {
    if (flavor === "brand") {
      const remedy = BRAND_PLATFORM_REMEDY[value];
      if (remedy !== undefined) {
        return `use "${remedy}" (a brand workspace declares the org/page surface)`;
      }
      return null;
    }
    // Non-brand flavor: this path is the brand handle matrix (§17.1). Name the
    // person's own home ONLY for the values the table names (the person-slugs
    // with a brand counterpart — today only `github` can violate); any other
    // value keeps the nearest-value suggestion, so a typo of a valid value
    // (`linkedn`) still gets its did-you-mean (#598 pass 3 F3).
    if (BRAND_PLATFORM_REMEDY[value] !== undefined) {
      return "use identity.links[] (socialHandles is the brand handle matrix — a person's own presence is a link row, not a handle)";
    }
    return null;
  }
  return null;
}

/** The source value at a Zod issue path (array indices included). */
function valueAtPath(source: unknown, path: readonly PropertyKey[]): unknown {
  let node = source;
  for (const segment of path) {
    if (node === null || typeof node !== "object") return undefined;
    node = (node as Record<PropertyKey, unknown>)[segment];
  }
  return node;
}

/**
 * Map one Zod issue to the refusal contract (#569). The verdict is untouched —
 * same issues, same paths, same order — only the message gains the remedy:
 * enum refusals name one nearest value instead of dumping a long list, length
 * refusals name both numbers, and the bounded remedy table attaches a `hint`
 * when a known better field exists.
 */
function mapIssue(issue: z.core.$ZodIssue, source: unknown, flavor: unknown): SchemaIssue {
  const path = issue.path.length ? issue.path.join(".") : "<root>";
  const actual = valueAtPath(source, issue.path);
  const remedy = remedyHint(path, actual, flavor);
  const withRemedy = (base: SchemaIssue): SchemaIssue =>
    remedy === null ? base : { ...base, hint: remedy };

  if (issue.code === "invalid_value") {
    const values = issue.values.map((v) => String(v));
    if (typeof actual !== "string") {
      // A non-string actual still draws zod's raw message, which embeds the
      // whole list — the same inline dump the string branch caps. The no-dump
      // rule is about the enum's size, not the value's type, so cap it here too.
      // JSON.stringify throws on cyclic values and bigints — the refusal path
      // must still raise SchemaValidationError, never a TypeError (#598 pass 4 F5)
      let rendered: string;
      try {
        rendered = JSON.stringify(actual) ?? String(actual);
      } catch {
        rendered = String(actual);
      }
      return withRemedy({
        path,
        message:
          values.length > INLINE_ENUM_LIMIT
            ? `Invalid option: ${rendered} is not one of the declared values`
            : issue.message,
        expected: values,
        // the typed value travels structurally too, when its type allows it
        // (#598 pass 5 F3: with platform: 42 the 42 must not live only in prose)
        ...(typeof actual === "number" ? { actual } : {}),
      });
    }
    const nearest = nearestEnumValue(actual, values);
    const hint = remedy ?? (nearest === null ? null : `did you mean ${JSON.stringify(nearest)}?`);
    return {
      path,
      message:
        values.length > INLINE_ENUM_LIMIT
          ? `Invalid option: ${JSON.stringify(actual)} is not one of the declared values`
          : issue.message,
      ...(hint === null ? {} : { hint }),
      expected: values,
      actual,
    };
  }

  if (issue.code === "too_big" || issue.code === "too_small") {
    const raw = issue.code === "too_big" ? issue.maximum : issue.minimum;
    const limit = typeof raw === "bigint" ? Number(raw) : raw;
    const measured =
      typeof actual === "string"
        ? actual.length
        : Array.isArray(actual)
          ? actual.length
          : undefined;
    if (issue.origin === "string" && measured !== undefined) {
      return withRemedy({
        path,
        message:
          issue.code === "too_big"
            ? `Too big: ${measured} > ${limit} characters`
            : `Too small: ${measured} < ${limit} characters`,
        expected: limit,
        actual: measured,
      });
    }
    return withRemedy({
      path,
      message: issue.message,
      expected: limit,
      ...(measured === undefined ? {} : { actual: measured }),
    });
  }

  if (issue.code === "invalid_format" && typeof issue.pattern === "string") {
    return withRemedy({
      path,
      message: issue.message,
      expected: issue.pattern,
      ...(typeof actual === "string" ? { actual } : {}),
    });
  }

  if (issue.code === "invalid_type") {
    // The expected type travels structurally too (#598 pass 5 F3): a --json
    // consumer reads `expected` instead of parsing "expected string, received …"
    return withRemedy({
      path,
      message: issue.message,
      ...(typeof issue.expected === "string" ? { expected: issue.expected } : {}),
    });
  }

  return withRemedy({ path, message: issue.message });
}

/**
 * The ONE owner of the refusal header (#598 pass 4 F2):
 * `schema validation failed (D12 fail-on-schema) — N violation(s)`. Every
 * command prints it through this helper and `SchemaValidationError.message`
 * opens with it — one header string, not one literal per command.
 */
export function schemaRefusalHeader(violationCount: number): string {
  return `schema validation failed (D12 fail-on-schema) — ${violationCount} violation(s)`;
}

/**
 * The ONE owner of the refusal line shape (#569; review #598 pass 3 F1):
 * `  <path>: <message> — <hint>`. `SchemaValidationError.message` assembles
 * with it and the CLI's report() renders `violations[]` with it — two
 * consumers, one implementation, so a refusal can never print two divergent
 * texts. Exported so the shape is pinned by a test.
 */
export function refusalLine(issue: SchemaIssue): string {
  return `  ${issue.path || "<root>"}: ${issue.message}${issue.hint === undefined ? "" : ` — ${issue.hint}`}`;
}

/**
 * The profile violates the contract schema → FAIL (D12). Carries every violation.
 * The message assembles its lines with `refusalLine` — the same owner the CLI
 * render uses.
 */
export class SchemaValidationError extends LoadError {
  readonly issues: readonly SchemaIssue[];

  constructor(issues: readonly SchemaIssue[]) {
    super(
      `${schemaRefusalHeader(issues.length)}:\n` + issues.map((i) => refusalLine(i)).join("\n"),
    );
    this.name = "SchemaValidationError";
    this.issues = issues;
  }
}

/** Validate an arbitrary merged object against the generated Zod schema. Throws SchemaValidationError. */
export function validateProfile(value: unknown): Profile {
  const result = profileSchema.safeParse(value);
  if (!result.success) {
    const flavor =
      value !== null && typeof value === "object"
        ? (value as Record<string, unknown>).flavor
        : undefined;
    const issues = result.error.issues.map((issue) => mapIssue(issue, value, flavor));
    throw new SchemaValidationError(issues);
  }
  return result.data;
}

/**
 * Normalize a validated profile: the contract makes most root collections optional,
 * but consumers (drift/geo/compile) should never null-check. Returns the same data
 * with array properties defaulted to empty arrays and `flavor` defaulted to `person`
 * (D15: absent flavor = person — every v1 workspace stays valid).
 */
export function normalizeProfile(profile: Profile): LoadedProfile {
  return {
    ...profile,
    flavor: profile.flavor ?? "person",
    bios: profile.bios ?? [],
    headlines: profile.headlines ?? [],
    skills: profile.skills ?? [],
    experience: profile.experience ?? [],
    projects: profile.projects ?? [],
    publications: profile.publications ?? [],
    checks: profile.checks ?? [],
    socialHandles: profile.socialHandles ?? [],
    press: profile.press ?? [],
    education: profile.education ?? [],
    languages: profile.languages ?? [],
    deployments: profile.deployments ?? {},
    credentials: profile.credentials ?? [],
    artifacts: profile.artifacts ?? [],
    // #348: `faq[]` is the one list root added after `normalizeProfile` was
    // written; leaving it undefined made the loaded shape depend on whether the
    // workspace declares answers. Every list root defaults here, so the one
    // assembler (`load()`, §15.4) returns a shape a consumer reads without a
    // per-root null check.
    faq: profile.faq ?? [],
    // v1.15 (D23): the release events a workspace declares. Optional and additive
    // — an old workspace without it reads the same, now with an empty list.
    releases: profile.releases ?? [],
    // v1.16 (D24, #446): the career impact log. Same rule — the loaded shape never
    // depends on whether the workspace declares results.
    achievements: profile.achievements ?? [],
  };
}

/** The facts directory (D30): new workspaces use `facts/`; `content/` is the
 *  pre-D30 name, still read so every existing workspace keeps loading. */
export const FACTS_DIR = "facts";
export const LEGACY_FACTS_DIR = "content";

/**
 * The workspace's facts directory: `facts/` when it exists, else the legacy
 * `content/` (D30). Having BOTH is ambiguous — the ledger, the active-variant
 * skin and every write path would have to guess which one is the SSOT — so it
 * is a LoadError, never a silent pick (D12). A candidate name that exists but
 * is not a directory is the same defect class — readdir would die on a raw
 * ENOTDIR — so the boundary names the actual problem instead (D12).
 *
 * @param workspace path to the workspace root
 * @returns the directory NAME (`facts` or `content`), not a path
 * @throws LoadError — both directories exist, or a candidate name is not a directory
 */
export function factsDir(workspace: string): string {
  const factsPath = join(workspace, FACTS_DIR);
  const legacyPath = join(workspace, LEGACY_FACTS_DIR);
  for (const [name, path] of [
    [FACTS_DIR, factsPath],
    [LEGACY_FACTS_DIR, legacyPath],
  ] as const) {
    if (existsSync(path) && !statSync(path).isDirectory()) {
      throw new LoadError(
        `workspace has a file named ${name}/ — expected a directory (D30): rename or remove it`,
      );
    }
  }
  const hasFacts = existsSync(factsPath);
  const hasLegacy = existsSync(legacyPath);
  if (hasFacts && hasLegacy) {
    throw new LoadError(
      `workspace has both ${FACTS_DIR}/ and ${LEGACY_FACTS_DIR}/ — ambiguous (D30): keep exactly one (run pasco migrate, or remove the leftover directory)`,
    );
  }
  return hasFacts ? FACTS_DIR : LEGACY_FACTS_DIR;
}

/** The ONE "is a fact file" predicate, shared by `load()` and the sync utilities
 *  (toml-sync.ts) so enumeration can never diverge: case-insensitive on purpose
 *  (`identity.Yml`, `identity.TOML` are fact files) and dotfiles excluded.
 *  Never re-express this as a glob brace pattern (`*.{toml,TOML}`) — braces only
 *  cover all-lower/all-upper and silently miss mixed case, and glob's `nocase`
 *  option is platform-dependent. */
export const FACT_FILE_RE = /\.(ya?ml|toml)$/i;
export function isFactFileName(name: string): boolean {
  return FACT_FILE_RE.test(name) && !name.startsWith(".");
}

/** Read and merge every `<factsDir>/*.yaml`, `*.yml`, or `*.toml` of a workspace.
 *  File name = root property: `bios.yaml` contributes `{ bios: <list> }`,
 *  `identity.yaml` contributes `{ identity: <object> }`, … (schema/README.md
 *  mapping table). An empty file contributes nothing.
 *  TOML files are supported for user editing convenience (parsed via @iarna/toml). */
function readFactsFiles(workspace: string): Record<string, unknown> {
  const dirName = factsDir(workspace);
  const dir = join(workspace, dirName);
  if (!existsSync(dir)) {
    throw new LoadError(
      `workspace has no ${dirName}/ directory: ${dir} (expected ${dirName}/*.{yaml,yml,toml} per schema/README.md)`,
    );
  }

  const files = readdirSync(dir).filter(isFactFileName).sort();

  // Priority order for file extensions: .yaml > .yml > .toml
  // This ensures backward compatibility while allowing TOML as an input format
  const extensionPriority = (file: string): number => {
    const lower = file.toLowerCase();
    if (lower.endsWith(".yaml")) return 3;
    if (lower.endsWith(".yml")) return 2;
    if (lower.endsWith(".toml")) return 1;
    return 0;
  };

  const merged: Record<string, unknown> = {};
  const loadedRoots = new Map<string, { file: string; priority: number }>();
  const seenByFormat = new Map<string, { yaml?: string; toml?: string }>();

  for (const file of files) {
    const rootKey = file.replace(/\.(ya?ml|toml)$/i, "");
    const fullPath = join(dir, file);
    const fileLower = file.toLowerCase();
    const priority = extensionPriority(file);

    // Parse FIRST: an empty file contributes nothing and must not claim the root
    // at all (no duplicate error, no precedence warning) — the precedence signal
    // has to match the actual data flow.
    let node: unknown;
    if (fileLower.endsWith(".toml")) {
      try {
        node = parseToml(readFileSync(fullPath, "utf8"));
      } catch (err) {
        throw new LoadError(
          `${dirName}/${file}: invalid TOML — ${err instanceof Error ? err.message : String(err)}`,
        );
      }
      // An empty TOML document parses to {} — like an empty YAML file (null),
      // it contributes nothing instead of injecting an empty root.
      if (
        node !== null &&
        typeof node === "object" &&
        !Array.isArray(node) &&
        Object.keys(node).length === 0
      ) {
        continue;
      }
    } else {
      const doc = parseDocument(readFileSync(fullPath, "utf8"));
      if (doc.errors.length > 0) {
        throw new LoadError(
          `${dirName}/${file}: invalid YAML — ${doc.errors[0]?.message ?? "parse error"}`,
        );
      }
      node = doc.toJS({ maxAliasCount: 100 });
    }
    if (node === null || node === undefined) continue; // empty file → no contribution

    const isYaml = fileLower.endsWith(".yaml") || fileLower.endsWith(".yml");
    const seen = seenByFormat.get(rootKey) ?? {};
    // Same-format clash (.yaml + .yml, or .toml + .TOML — even when a file of
    // the other format sorts between them): each root property belongs to at
    // most one file per format — a hard error, never a silent skip.
    if ((isYaml && seen.yaml !== undefined) || (!isYaml && seen.toml !== undefined)) {
      throw new LoadError(
        `${dirName}/${file}: duplicate root property "${rootKey}" (already provided by another content file) — each root property belongs to exactly one file`,
      );
    }
    if (isYaml) {
      seen.yaml = file;
    } else {
      seen.toml = file;
    }
    seenByFormat.set(rootKey, seen);

    // Check if we already loaded this root key (cross-format precedence)
    const existing = loadedRoots.get(rootKey);
    if (existing) {
      // If we already have a YAML file and this is TOML, skip the TOML file
      if (existing.priority >= priority) {
        // Skip this file - we already have a higher or equal priority version
        // Warn if we're skipping a TOML file in favor of YAML
        if (
          !isYaml &&
          (existing.file.toLowerCase().endsWith(".yaml") ||
            existing.file.toLowerCase().endsWith(".yml"))
        ) {
          console.warn(
            `Warning: ${dirName}/${file} is ignored because ${existing.file} already provides root property "${rootKey}" (YAML takes precedence); use \`pasco sync\` to keep files in sync`,
          );
        }
        continue;
      }
      // A higher-priority file replaces a lower-priority one: when a YAML file
      // wins over a TOML root, say so — the mirror of the skip warning above.
      if (isYaml && existing.file.toLowerCase().endsWith(".toml")) {
        console.warn(
          `Warning: ${dirName}/${existing.file} is ignored because ${file} also provides root property "${rootKey}" (YAML takes precedence); use \`pasco sync\` to keep files in sync`,
        );
      }
    }

    // Store the loaded root with its priority
    loadedRoots.set(rootKey, { file, priority });
    merged[rootKey] = node;
  }
  return merged;
}

/**
 * Load a profile-data workspace into a normalized, schema-valid Profile.
 *
 * @param workspace path to the workspace root (must contain the facts dir — D30)
 * @throws LoadError — workspace problems (missing facts dir, YAML errors, duplicate root keys)
 * @throws SchemaValidationError — merged profile violates the contract (D12: fail on schema),
 *   including the post-Zod ledger integrity checks (D18 §19: duplicate ids, ambiguous
 *   composite keys when addressed, ledger key pattern, surface enum — gen-zod drops
 *   `propertyNames`, so they cannot live in the generated schema) and the registry
 *   integrity checks (D17 §18: duplicate ids, dangling cross-refs, locator XOR).
 */
export function load(workspace: string): LoadedProfile {
  const merged = readFactsFiles(workspace);
  const profile = validateProfile(merged);
  const ledgerIssues = checkLedgerIntegrity(profile);
  if (ledgerIssues.length > 0) {
    throw new SchemaValidationError(ledgerIssues);
  }
  const registryIssues = checkRegistryIntegrity(profile);
  if (registryIssues.length > 0) {
    throw new SchemaValidationError(registryIssues);
  }
  const achievementIssues = checkAchievementIntegrity(profile);
  if (achievementIssues.length > 0) {
    throw new SchemaValidationError(achievementIssues);
  }
  const highlightRefIssues = checkExperienceHighlightRefs(profile);
  if (highlightRefIssues.length > 0) {
    throw new SchemaValidationError(highlightRefIssues);
  }
  return normalizeProfile(profile);
}

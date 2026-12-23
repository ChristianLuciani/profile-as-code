/**
 * `pasco contract [<dot.path>] [--json]` — the contract on screen, offline
 * (issue #568, epic #562, SPEC §7).
 *
 * Answers what the CLI's own contract says with no network and no workspace:
 * per root property — type · required/optional · flavor applicability · enum
 * values · limits · one minimal valid example — and scoped to a field or
 * subtree by dot path (`pasco contract identity.links`). Root examples are
 * valid against the full `load()` gate (the schema layer plus the engine's
 * post-Zod checkers), repaired by the reader against core's own checkers;
 * deeper scoped examples are schema-derived fragments.
 *
 * **Derived, never hand-written (rule 2).** Every row comes from core's
 * schema reader (`readContract`), which projects the generated raw copy of
 * `schema/profile.schema.json`; the parity tests assert the projection
 * against the repo schema, so a schema bump the projection does not follow
 * fails `pnpm test`. This command adds no table of its own.
 *
 * **One derivation, two surfaces.** The text mode and `--json` render the
 * SAME `ContractView` — the text renderer only formats rows, it never
 * re-derives them, so the two surfaces cannot drift apart.
 *
 * Exit matrix: `0` ok · `2` usage — including an unknown dot path, which
 * names the nearest existing path (searched over the enumerated schema paths
 * plus the typed path's resolving prefixes and their finite enum keys;
 * machine-readable in `--json` through the standard error envelope). No exit
 * `1` path exists: the command reads no workspace and touches no network or
 * clock (D19).
 */

import {
  type ContractLimits,
  type ContractRow,
  type ContractView,
  readContract,
  UnknownContractPathError,
} from "@profile-as-code/core";
import { EXIT } from "../exit.js";
import { isJsonMode, line, report } from "../output.js";

export interface ContractArgs {
  /** The dot-path scope; absent = the root listing. */
  path?: string;
}

const WRAP_WIDTH = 100;

/** Word-wrap at `WRAP_WIDTH`; continuation lines carry `indent`. Deterministic
 *  — a pure function of the text. */
function wrap(text: string, indent: string): string[] {
  const words = text.split(" ");
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current === "" ? word : `${current} ${word}`;
    if (candidate.length > WRAP_WIDTH && current !== "") {
      lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }
  if (current !== "") lines.push(current);
  return lines.map((l, i) => (i === 0 ? l : indent + l));
}

/** The limits block as text — only the limits the schema declares. */
function limitsText(limits: ContractLimits): string {
  const chars = (n: number): string => `${n} ${n === 1 ? "char" : "chars"}`;
  const items = (n: number): string => `${n} ${n === 1 ? "item" : "items"}`;
  const parts: string[] = [];
  if (limits.minLength !== null) parts.push(`min ${chars(limits.minLength)}`);
  if (limits.maxLength !== null) parts.push(`max ${chars(limits.maxLength)}`);
  if (limits.minItems !== null && limits.maxItems !== null) {
    parts.push(`${limits.minItems}–${limits.maxItems} items`);
  } else if (limits.minItems !== null) {
    parts.push(`min ${items(limits.minItems)}`);
  } else if (limits.maxItems !== null) {
    parts.push(`max ${items(limits.maxItems)}`);
  }
  if (limits.pattern !== null) parts.push(`pattern: ${limits.pattern}`);
  if (limits.format !== null) parts.push(`format: ${limits.format}`);
  return parts.join(" · ");
}

/** One row as text lines: the header (path · type · required · flavors ·
 *  enum · limits, wrapped) and the example on its own line(s). */
function renderRow(row: ContractRow, pathWidth: number): string[] {
  const head = `${row.path.padEnd(pathWidth)}  ${row.type} · ${
    row.required ? "required" : "optional"
  } · ${row.flavors.join("+")}`;
  const attrs: string[] = [];
  if (row.enum !== null) attrs.push(`enum: ${row.enum.join(" | ")}`);
  const limits = limitsText(row.limits);
  if (limits !== "") attrs.push(limits);
  const full = attrs.length > 0 ? `${head} · ${attrs.join(" · ")}` : head;
  const lines = wrap(full, "    ");
  const compact = JSON.stringify(row.example) ?? "null";
  if (compact.length <= WRAP_WIDTH - 12) {
    lines.push(`  example  ${compact}`);
  } else {
    lines.push("  example");
    for (const pretty of (JSON.stringify(row.example, null, 2) ?? "null").split("\n")) {
      lines.push(`    ${pretty}`);
    }
  }
  return lines;
}

/** The human rendering of the view — formatting only, no derivation. */
function printHuman(view: ContractView): void {
  line(
    `profile contract v${view.contract} · offline · derived from the schema, never hand-written (D3)`,
  );
  const rows = view.node === null ? view.properties : [view.node, ...view.properties];
  const pathWidth = rows.reduce((max, row) => Math.max(max, row.path.length), 0);
  for (const row of rows) {
    for (const text of renderRow(row, pathWidth)) line(text);
  }
  if (view.path !== null && view.properties.length === 0) {
    line("  (no sub-fields — scope deeper only through map keys the schema constrains)");
  }
}

export function runContract(args: ContractArgs): number {
  let view: ContractView;
  try {
    view = readContract(args.path);
  } catch (err) {
    if (err instanceof UnknownContractPathError) {
      const message =
        err.nearest === null
          ? `unknown path "${err.path}" — run \`pasco contract\` to list the root properties`
          : `unknown path "${err.path}" — did you mean "${err.nearest}"?`;
      return report("contract", false, EXIT.USAGE, { error: { kind: "usage", message } });
    }
    throw err;
  }
  if (isJsonMode()) {
    return report("contract", true, EXIT.OK, { data: view });
  }
  printHuman(view);
  return EXIT.OK;
}

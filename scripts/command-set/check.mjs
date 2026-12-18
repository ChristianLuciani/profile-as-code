#!/usr/bin/env node
/**
 * CLI command-set gate — both directions.
 *
 * A command is a contract, not an implementation detail: the release ships it,
 * the page advertises it, and two on-ramps teach it (`README.md`,
 * `docs/USER-GUIDE.md`). The invariant lived inside `scripts/release-rehearsal`
 * (issue #531 pass 4, when `pasco log` shipped in 0.6.0 undocumented) and had
 * three holes, all measured (issue #596):
 *
 *   1. IT ONLY RAN ON RELEASE-SHAPED PRs. `release-rehearsal.yml` triggers on
 *      manifests and the lockfile, not on `packages/cli/src/**` — so adding
 *      `src/commands/<name>.ts` ran nothing, and no test read that directory
 *      either. The command shipped undocumented with a green `ci`, and the gate
 *      only spoke up in the release PR, where the bump happens to touch
 *      `package.json`. The gate now runs in `ci.yml`, before `pnpm install`.
 *   2. IT CHECKED ONE DIRECTION. A SHIPPED command missing from a surface was
 *      refused; a surface naming a command that no longer ships was not. A
 *      rename left the old invocation in all three surfaces, green forever.
 *   3. THE RULE HAD NO SELF-TEST OF ITS OWN. It was covered by four cases inside
 *      the rehearsal suite, which cannot run before `pnpm install`; the release
 *      gate was therefore the only thing that could fail, at the worst moment.
 *
 *   R1 — shipped → documented. Every command in `packages/cli/src/commands/`
 *        (filename = command, with the two declared display aliases) appears as
 *        a token on EVERY surface: the landing page's `<code>` tokens,
 *        `README.md` and `docs/USER-GUIDE.md`. A workspace with no `packages/cli`
 *        (the rehearsal's minimal fixture) skips rather than inventing a rule.
 *   R2 — documented → shipped. An INVOCATION on a surface — inline code, a
 *        `<code>` element, or a fence line that starts with `pasco` — must name
 *        a shipped command or a declared display alias. Prose is out of scope by
 *        construction: `which -a pasco  # every pasco on PATH` is not a command,
 *        and the extractor never sees it (measured: the three surfaces today
 *        yield 22 distinct verbs, all shipped, so the rule ships with an empty
 *        exception list rather than a guess).
 *
 * The scope is the surfaces, not the corpus: a doc that mentions `pasco migrate`
 * in passing is documentation, not the command set. Both rules judge the SAME
 * three surfaces, so neither can be satisfied by editing the other's extent.
 *
 * Zero dependencies, `node >=22` — runs on a fresh checkout before any install.
 * An unreadable surface is an explicit failure (`E-GATE`), never a silent pass.
 *
 * Usage: node scripts/command-set/check.mjs [--root <dir>]
 */
import { existsSync, readdirSync, readFileSync, realpathSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath, pathToFileURL } from "node:url";

const REPO_ROOT = fileURLToPath(new URL("../../", import.meta.url));

/** Configuration/shape error: the gate cannot verify what it was asked to verify. */
export class GateError extends Error {}

const RULES = {
  missing: "E-COMMAND-SET",
  unknown: "E-COMMAND-SET-UNKNOWN",
  gate: "E-GATE",
};

/** Command file name → the form the surfaces spell. Two, both historical. */
const COMMAND_DISPLAY_ALIAS = {
  "skills-export": "skills:export",
  "export-profile": "export profile",
};

/**
 * `robots` is not a standalone user command: it is the robots.txt artifact of
 * `pasco export ai-policy`, covered by that surface token. Declared, never
 * implied — an exemption that lives in code is reviewable.
 */
const PAGE_EXEMPT_COMMANDS = new Set(["robots"]);

/** The surfaces, and how each spells a command token. */
const COMMAND_SURFACES = [
  { file: "site/index.html", kind: "code" }, // landing page: <code> tokens
  { file: "README.md", kind: "md" }, // command section + tree: `code` spans
  { file: "docs/USER-GUIDE.md", kind: "md" }, // --help command list
];

const escapeRe = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Every command the CLI ships, in the form the surfaces spell it. */
function shippedCommands(root) {
  const manifest = path.join(root, "packages", "cli", "package.json");
  // A minimal fixture without the CLI package has no command set to judge.
  if (!existsSync(manifest)) return null;
  const commandsDir = path.join(root, "packages", "cli", "src", "commands");
  let files;
  try {
    files = readdirSync(commandsDir).filter((file) => file.endsWith(".ts"));
  } catch (error) {
    throw new GateError(`${RULES.gate}: unreadable ${commandsDir}: ${error.message}`);
  }
  return files
    .map((file) => file.replace(/\.ts$/, ""))
    .filter((name) => !PAGE_EXEMPT_COMMANDS.has(name))
    .map((name) => COMMAND_DISPLAY_ALIAS[name] ?? name);
}

/** The tokens a surface carries, by the spelling that surface uses. */
function surfaceTokens(text, kind) {
  const pattern = kind === "code" ? /<code>([^<]+)<\/code>/g : /`([^`\n]+)`/g;
  return [...text.matchAll(pattern)].map((match) => match[1].trim());
}

/**
 * The invocations a reader can RUN. `pasco` followed by a flag (`--help`) or a
 * placeholder (`<name>`) is not one, and a fenced shell COMMENT is not one
 * either — which is why a fence line must START with the binary.
 */
function surfaceInvocations(text) {
  const found = [];
  let fence = false;
  for (const [index, line] of text.split("\n").entries()) {
    if (/^ {0,3}(?:```|~~~)/.test(line)) {
      fence = !fence;
      continue;
    }
    const seen = new Set();
    const record = (verb) => {
      if (seen.has(verb)) return;
      seen.add(verb);
      found.push({ verb, line: index + 1 });
    };
    for (const match of line.matchAll(/`pasco ([a-z][a-z:-]*)/g)) record(match[1]);
    for (const match of line.matchAll(/<code>(?:\$\s*)?pasco ([a-z][a-z:-]*)/g)) record(match[1]);
    if (!fence) continue;
    const invocation = /^\s*(?:\$\s*)?pasco ([a-z][a-z:-]*)/.exec(line);
    if (invocation) record(invocation[1]);
  }
  return found;
}

function readSurface(root, file) {
  try {
    return readFileSync(path.join(root, file), "utf8");
  } catch (error) {
    throw new GateError(`${RULES.gate}: unreadable ${file}: ${error.message}`);
  }
}

/**
 * Both rules over a workspace root. Returns one message per violation, empty
 * when the command set and the surfaces agree.
 */
export function commandSetViolations(root) {
  const commands = shippedCommands(root);
  if (commands === null) return [];
  const aliasForms = new Set(Object.values(COMMAND_DISPLAY_ALIAS));
  const violations = [];
  for (const surface of COMMAND_SURFACES) {
    const text = readSurface(root, surface.file);
    const tokens = surfaceTokens(text, surface.kind);
    const missing = commands.filter(
      (display) =>
        !tokens.some((token) => {
          if (token === display || token.startsWith(`${display} `)) return true;
          return new RegExp(`\\b${escapeRe(display)}\\b`).test(token);
        }),
    );
    if (missing.length > 0) {
      violations.push(
        `${RULES.missing}: ${surface.file} command set is missing shipped CLI commands: ${missing.join(", ")} ` +
          "— add them in the SAME commit that ships them (#531 pass 5: the runbook promises this gate covers the page AND the docs)",
      );
    }
    for (const { verb, line } of surfaceInvocations(text)) {
      if (commands.includes(verb) || aliasForms.has(verb)) continue;
      violations.push(
        `${RULES.unknown}: ${surface.file}:${line} invokes \`pasco ${verb}\`, but no shipped command is named ` +
          `\`${verb}\` — remove the invocation from the surface, or ship the command`,
      );
    }
  }
  return violations;
}

/**
 * The historical name, kept because `scripts/release-rehearsal` calls it and its
 * self-test imports it: one home, two callers.
 */
export const pageCommandSetViolations = commandSetViolations;

function parseArgs(argv) {
  let root = REPO_ROOT;
  for (let index = 0; index < argv.length; index += 1) {
    const flag = argv[index];
    if (flag !== "--root") {
      throw new GateError(
        `unknown argument ${JSON.stringify(flag)} (usage: check.mjs [--root <dir>])`,
      );
    }
    const value = argv[index + 1];
    if (value === undefined || value.startsWith("--")) {
      throw new GateError(`${flag} needs a value`);
    }
    root = path.resolve(value);
    index += 1;
  }
  return { root };
}

function main() {
  let root;
  try {
    root = parseArgs(process.argv.slice(2)).root;
    const violations = commandSetViolations(root);
    if (violations.length > 0) {
      for (const violation of violations) console.error(violation);
      console.error(`command-set: FAIL — ${violations.length} violation(s)`);
      process.exit(1);
    }
    const commands = shippedCommands(root);
    if (commands === null) {
      console.log("command-set: SKIP — no packages/cli in this workspace");
      process.exit(0);
    }
    console.log(
      `command-set: PASS — ${commands.length} command(s) documented on ${COMMAND_SURFACES.length} surface(s), every invocation resolves`,
    );
  } catch (error) {
    if (error instanceof GateError) {
      const message = error.message.startsWith("E-")
        ? error.message
        : `${RULES.gate}: ${error.message}`;
      console.error(message);
      process.exit(1);
    }
    throw error;
  }
}

/**
 * Direct-execution guard. `import.meta.url` is the REALPATH of this module;
 * `process.argv[1]` is whatever path invoked it — comparing the two as-is never
 * matches across a symlink (/tmp is one on macOS), and the CLI would no-op.
 */
function isMain() {
  const entry = process.argv[1];
  if (!entry) return false;
  let resolved = entry;
  try {
    resolved = realpathSync(entry);
  } catch {
    // unresolvable path — compare as-is rather than fail closed on a probe
  }
  return import.meta.url === pathToFileURL(resolved).href;
}

if (isMain()) {
  main();
}

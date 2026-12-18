#!/usr/bin/env node
/**
 * Self-test for the CLI command-set gate.
 *
 * The invariant is a contract — a command the release ships must be on the page
 * and on both on-ramps, and no surface may advertise a command nobody ships — so
 * the gate proves every refusal before it judges a PR, the mould its sibling
 * gates (`link-check`, `agnostic-check`, `doc-claims`) already follow. Each case
 * builds a throwaway workspace and, where the CLI path matters, runs the REAL
 * entry point so argument parsing and the exit code are exercised too.
 *
 * What the cases prove, one refusal each:
 *   - a command shipped and documented on all three surfaces passes, including
 *     its declared display alias (`pass-clean`, `pass-alias`);
 *   - a shipped command missing from ONE surface is refused and named
 *     (`fail-missing-one`), and from every surface it is refused three times
 *     (`fail-missing-all`);
 *   - the page advertising a command the docs omit is refused on the docs
 *     (`fail-page-ahead-of-docs`) — the two on-ramps move together;
 *   - a surface INVOKING a command nobody ships is refused with its line
 *     (`fail-stale-invocation`) — the direction that was missing entirely, and
 *     the one a rename leaves behind;
 *   - prose that merely mentions the binary is NOT an invocation: a fenced shell
 *     comment (`# every pasco on PATH`) and a flag (`pasco --help`) pass, while a
 *     fenced `$ pasco ghost` is still refused (`pass-prose-is-not-an-invocation`)
 *     — which is why the rule ships with an empty exception list, not a guess;
 *   - an exempt artifact (`robots`) needs no surface token (`pass-exempt`);
 *   - a workspace with no `packages/cli` skips instead of inventing a rule
 *     (`pass-no-cli`), while a CLI package whose commands directory cannot be
 *     read is an explicit `E-GATE`, never a silent pass (`fail-unreadable`).
 *
 * The last case runs the gate against THIS repository, so an accidental
 * exemption or a broken extractor cannot pass in a temp directory while the real
 * corpus is on fire.
 *
 * Zero dependencies, `node scripts/command-set/test.mjs`.
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { commandSetViolations } from "./check.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CHECK = path.join(HERE, "check.mjs");
const REPO_ROOT = path.resolve(HERE, "..", "..");

/** The three surfaces, in the spelling each one uses for a command token. */
const surfaces = (page, readme, guide) => ({
  "site/index.html": `<p>${page.map((token) => `<code>${token}</code>`).join(", ")}</p>`,
  "README.md": readme.map((token) => `\`${token}\``).join(", "),
  "docs/USER-GUIDE.md": guide.map((token) => `\`${token}\``).join(", "),
});

/** A throwaway workspace: the commands it ships and the text on each surface. */
function fixture({ commands, page, readme, guide, cli = true }) {
  const root = mkdtempSync(path.join(tmpdir(), "command-set-"));
  if (cli) {
    mkdirSync(path.join(root, "packages", "cli", "src", "commands"), { recursive: true });
    writeFileSync(
      path.join(root, "packages", "cli", "package.json"),
      JSON.stringify({ name: "@profile-as-code/cli", version: "0.6.0" }),
    );
    for (const command of commands) {
      writeFileSync(path.join(root, "packages", "cli", "src", "commands", `${command}.ts`), "");
    }
  }
  for (const [file, text] of Object.entries(surfaces(page, readme, guide))) {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), text);
  }
  return root;
}

const assert = (condition, message) => {
  if (!condition) throw new Error(message);
};

let failed = 0;
function test(name, body) {
  try {
    body();
    console.log(`ok   ${name}`);
  } catch (error) {
    failed += 1;
    console.error(`FAIL ${name}: ${error.message}`);
  }
}

function withFixture(options, body) {
  const root = fixture(options);
  try {
    body(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

test("pass-clean", () =>
  withFixture(
    {
      commands: ["audit", "log"],
      page: ["audit", "log"],
      readme: ["audit", "log"],
      guide: ["audit", "log"],
    },
    (root) => {
      const violations = commandSetViolations(root);
      assert(violations.length === 0, `expected no violation, got ${JSON.stringify(violations)}`);
      const run = spawnSync(process.execPath, [CHECK, "--root", root], { encoding: "utf8" });
      assert(run.status === 0, `CLI exited ${run.status}: ${run.stderr}`);
      assert(
        `${run.stdout}`.includes("command-set: PASS — 2 command(s) documented on 3 surface(s)"),
        `unexpected summary: ${run.stdout}`,
      );
    },
  ),
);

test("pass-alias", () =>
  withFixture(
    {
      commands: ["skills-export"],
      page: ["skills:export"],
      readme: ["skills:export"],
      guide: ["skills:export"],
    },
    (root) => {
      const violations = commandSetViolations(root);
      assert(violations.length === 0, `the declared alias was not honoured: ${violations.join(" ")}`);
    },
  ),
);

test("fail-missing-one", () =>
  withFixture(
    {
      commands: ["audit", "log"],
      page: ["audit", "log"],
      readme: ["audit", "log"],
      guide: ["audit"],
    },
    (root) => {
      const violations = commandSetViolations(root);
      assert(violations.length === 1, `expected 1 violation, got ${violations.length}`);
      assert(/docs\/USER-GUIDE\.md/.test(violations[0]), "the missing surface was not named");
      assert(/missing shipped CLI commands: log/.test(violations[0]), "the missing command was not named");
      const run = spawnSync(process.execPath, [CHECK, "--root", root], { encoding: "utf8" });
      assert(run.status === 1, `CLI exited ${run.status}, expected 1`);
      assert(
        `${run.stderr}`.includes("command-set: FAIL — 1 violation(s)"),
        "the CLI did not summarise the failure",
      );
    },
  ),
);

test("fail-missing-all", () =>
  withFixture(
    { commands: ["audit", "log"], page: ["audit"], readme: ["audit"], guide: ["audit"] },
    (root) => {
      const violations = commandSetViolations(root);
      assert(violations.length === 3, `expected 3 violations, got ${violations.length}`);
      for (const file of ["site/index.html", "README.md", "docs/USER-GUIDE.md"]) {
        assert(
          violations.some((violation) => violation.includes(file)),
          `${file} was not named among the violations`,
        );
      }
    },
  ),
);

test("fail-page-ahead-of-docs", () =>
  withFixture(
    { commands: ["audit", "log"], page: ["audit", "log"], readme: ["audit"], guide: ["audit"] },
    (root) => {
      const violations = commandSetViolations(root);
      assert(violations.length === 2, `expected 2 violations, got ${violations.length}`);
      assert(
        violations.every((violation) => /README\.md|USER-GUIDE\.md/.test(violation)),
        "a page-ahead-of-docs drift must be reported on the docs, not the page",
      );
    },
  ),
);

test("fail-stale-invocation", () =>
  withFixture({ commands: ["audit"], page: ["audit"], readme: ["audit"], guide: ["audit"] }, (root) => {
    // The rename case: the command is gone, the docs still teach it.
    writeFileSync(path.join(root, "README.md"), "corré `pasco refine --choose` y listo, o `audit`\n");
    const violations = commandSetViolations(root);
    assert(violations.length === 1, `expected 1 violation, got ${JSON.stringify(violations)}`);
    assert(/E-COMMAND-SET-UNKNOWN/.test(violations[0]), "the inverse rule did not fire");
    assert(/README\.md:1/.test(violations[0]), "the line was not reported");
    assert(/pasco refine/.test(violations[0]), "the stale invocation was not quoted");
  }),
);

test("pass-prose-is-not-an-invocation", () =>
  withFixture({ commands: ["audit"], page: ["audit"], readme: ["audit"], guide: ["audit"] }, (root) => {
    const guide = path.join(root, "docs/USER-GUIDE.md");
    writeFileSync(
      guide,
      [
        "```sh",
        "which -a pasco   # every pasco on PATH, in resolution order",
        "```",
        "",
        "Mirá `pasco --help` y después `audit`.",
        "",
      ].join("\n"),
    );
    const violations = commandSetViolations(root);
    assert(
      violations.length === 0,
      `a shell comment or a flag was read as a command: ${violations.join(" ")}`,
    );
    // ...while a fenced invocation on the next turn is still seen, with its line.
    writeFileSync(guide, ["```sh", "$ pasco ghost --json", "```", "", "`audit`", ""].join("\n"));
    const stale = commandSetViolations(root);
    assert(stale.length === 1, `expected the fenced invocation to be refused, got ${JSON.stringify(stale)}`);
    assert(/USER-GUIDE\.md:2/.test(stale[0]), `the fenced line was not reported: ${stale[0]}`);
    assert(/ghost/.test(stale[0]), "the invented command was not quoted");
  }),
);

test("pass-exempt", () =>
  withFixture(
    { commands: ["audit", "robots"], page: ["audit"], readme: ["audit"], guide: ["audit"] },
    (root) => {
      const violations = commandSetViolations(root);
      assert(violations.length === 0, `the declared exemption was not honoured: ${violations.join(" ")}`);
    },
  ),
);

test("pass-no-cli", () =>
  withFixture({ commands: [], page: ["audit"], readme: [], guide: [], cli: false }, (root) => {
    const violations = commandSetViolations(root);
    assert(violations.length === 0, `a workspace without packages/cli must skip: ${violations.join(" ")}`);
    const run = spawnSync(process.execPath, [CHECK, "--root", root], { encoding: "utf8" });
    assert(run.status === 0, `CLI exited ${run.status}, expected 0`);
    assert(`${run.stdout}`.includes("command-set: SKIP"), `expected an explicit skip: ${run.stdout}`);
  }),
);

test("fail-unreadable", () =>
  withFixture({ commands: [], page: [], readme: [], guide: [] }, (root) => {
    // The manifest is there, the commands directory is not: refuse, never pass.
    rmSync(path.join(root, "packages", "cli", "src", "commands"), { recursive: true, force: true });
    const run = spawnSync(process.execPath, [CHECK, "--root", root], { encoding: "utf8" });
    assert(run.status === 1, `CLI exited ${run.status}, expected 1`);
    assert(`${run.stderr}`.includes("E-GATE"), `expected an explicit E-GATE: ${run.stderr}`);
  }),
);

test("production corpus", () => {
  const violations = commandSetViolations(REPO_ROOT);
  assert(
    violations.length === 0,
    `this repository violates its own command-set rule: ${violations.join(" ")}`,
  );
});

if (failed > 0) {
  console.error(`command-set self-test: FAIL — ${failed} case(s)`);
  process.exit(1);
}
console.log("command-set self-test: PASS — 10 case(s) + the production corpus");

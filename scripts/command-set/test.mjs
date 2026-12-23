#!/usr/bin/env node
/**
 * Self-test for the CLI command-set gate.
 *
 * The invariant is a contract — a command the release ships must be on the page
 * and on both on-ramps, and no surface may advertise a `pasco <verb>` invocation
 * of a command nobody ships (pass 2, F2: the invariant holds for the
 * `pasco`-prefixed spelling only — bare tokens are R1 documentation and are
 * invisible to R2, a declared residual in the gate header) — so the gate proves
 * every refusal before it judges a PR, the mould its sibling gates
 * (`link-check`, `agnostic-check`, `doc-claims`) already follow. Each case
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
 *   - a dead declared alias or multi-word form is refused (`fail-stale-alias`,
 *     `fail-stale-multiword`) — a spelling dies with its file;
 *   - a token is element-exact, never a substring (`fail-substring-token`), and
 *     the LONGEST shipped form wins (`pass-longest-form-wins`, pass 2 F1:
 *     `export ai-policy` documents itself, not `export`);
 *   - a dispatcher form without its own file resolves while its file ships and
 *     dies with it (`pass-dispatcher-form`, `fail-dispatcher-form-stale`,
 *     pass 2 F1: `release plan` lives in presence.ts);
 *   - prose that merely mentions the binary is NOT an invocation: a fenced shell
 *     comment (`# every pasco on PATH`) and a flag (`pasco --help`) pass, while a
 *     fenced `$ pasco ghost` is still refused (`pass-prose-is-not-an-invocation`)
 *     — which is why the rule ships with an empty exception list, not a guess;
 *   - list separators split one span into several commands (`pass-separator-list`);
 *   - an exempt artifact (`robots`) needs no surface token (`pass-exempt`);
 *   - a workspace with no `packages/cli` skips instead of inventing a rule
 *     (`pass-no-cli`), while a CLI package whose commands directory cannot be
 *     read is an explicit `E-COMMAND-SET`, never a silent pass (`fail-unreadable`);
 *   - a malformed argument is a usage error — exit 1 with the message on
 *     stderr, never a silent pass and never an uncaught exception
 *     (`fail-arg-unknown`, `fail-arg-root-missing`, `fail-arg-root-flag`,
 *     pass 4 F3: the refusal paths the list-level cases never exercised).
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
let cases = 0;

function test(name, body) {
  cases += 1;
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

test("pass-clean", () => {
  withFixture(
    {
      commands: ["audit", "log"],
      page: ["audit", "log"],
      readme: ["audit", "log"],
      guide: ["audit", "log"],
    },
    (root) => {
      const violations = commandSetViolations(root);
      assert(violations.length === 0, `expected no violation: ${JSON.stringify(violations)}`);
      const run = spawnSync(process.execPath, [CHECK, "--root", root], { encoding: "utf8" });
      assert(run.status === 0, `CLI exited ${run.status}: ${run.stderr}`);
      assert(`${run.stdout}`.includes("command-set: PASS — 2 command(s)"), "no PASS summary");
    },
  );
});

test("pass-alias", () => {
  withFixture(
    {
      commands: ["skills-export"],
      page: ["skills:export"],
      readme: ["skills:export"],
      guide: ["skills:export"],
    },
    (root) => {
      const page = path.join(root, "site/index.html");
      writeFileSync(page, "<code>skills:export</code> <code>pasco skills:export</code>");
      const violations = commandSetViolations(root);
      assert(violations.length === 0, `live alias refused: ${violations.join(" ")}`);
    },
  );
});

test("fail-stale-alias", () => {
  withFixture(
    { commands: ["audit"], page: ["audit"], readme: ["audit"], guide: ["audit"] },
    (root) => {
      // #597 F1: the alias is a SPELLING, not an allowance — with the command
      // gone, the declaration must stop vouching for the invocation.
      writeFileSync(path.join(root, "README.md"), "`audit`, y `pasco skills:export`\n");
      const violations = commandSetViolations(root);
      assert(violations.length === 1, `expected 1 violation: ${JSON.stringify(violations)}`);
      assert(/E-COMMAND-SET-UNKNOWN/.test(violations[0]), "the dead alias was not refused");
      assert(/skills:export/.test(violations[0]), "the dead alias was not quoted");
      assert(/README\.md:1/.test(violations[0]), "the line was not reported");
    },
  );
});

test("fail-stale-multiword", () => {
  withFixture(
    { commands: ["audit", "export"], page: ["audit", "export ai-policy"], readme: [], guide: [] },
    (root) => {
      // #597 F2 (model updated pass 2 F1): `pasco export profile` is ONE
      // command, not `export` + an argument — with `export-profile` gone, the
      // invocation must be refused. The `export` file ships `export ai-policy`
      // (standalone `export` is a usage error, index.ts:1606-1624), so the
      // surfaces document that form and stay clean on R1.
      const text = "`audit`, `export ai-policy`, y `pasco export profile`\n";
      for (const file of ["README.md", "docs/USER-GUIDE.md"]) {
        writeFileSync(path.join(root, file), text);
      }
      const violations = commandSetViolations(root);
      assert(violations.length === 2, `expected 2 violations: ${JSON.stringify(violations)}`);
      assert(
        violations.every((violation) => /export profile/.test(violation)),
        "the multi-word form was not the one refused",
      );
    },
  );
});

test("pass-longest-form-wins", () => {
  withFixture(
    {
      commands: ["audit", "export"],
      page: ["audit", "export ai-policy"],
      readme: ["audit", "export ai-policy"],
      guide: ["audit", "export ai-policy"],
    },
    (root) => {
      // Pass 2, F1: the token `export ai-policy` documents `export ai-policy`,
      // never its first word — standalone `export` is not even a shipped form
      // (usage error alone), so no surface may lean on it. Green here means
      // R1 found every shipped form documented AND no phantom `export`.
      const violations = commandSetViolations(root);
      assert(violations.length === 0, `expected no violation: ${JSON.stringify(violations)}`);
      // and the inverse: a surface carrying ONLY the first word is refused
      writeFileSync(path.join(root, "README.md"), "`audit`, `export`\n");
      const after = commandSetViolations(root);
      assert(
        after.some(
          (violation) => /export ai-policy/.test(violation) && /README\.md/.test(violation),
        ),
        `the first word did not stop documenting the form: ${JSON.stringify(after)}`,
      );
    },
  );
});

test("pass-dispatcher-form", () => {
  withFixture(
    {
      commands: ["audit", "presence"],
      page: ["audit", "presence", "release plan"],
      readme: ["audit", "presence", "release plan"],
      guide: ["audit", "presence", "release plan"],
    },
    (root) => {
      // Pass 2, F1: presence.ts dispatches BOTH `presence` and `release plan`
      // (index.ts:1453) — the landmine case: a surface invoking
      // `pasco release plan --json` must resolve, not be refused as UNKNOWN.
      writeFileSync(
        path.join(root, "README.md"),
        "`audit`, `presence`, `release plan`, y `pasco release plan --json`\n",
      );
      const violations = commandSetViolations(root);
      assert(violations.length === 0, `expected no violation: ${JSON.stringify(violations)}`);
    },
  );
});

test("fail-dispatcher-form-stale", () => {
  withFixture(
    {
      commands: ["audit"],
      page: ["audit"],
      readme: ["audit"],
      guide: ["audit"],
    },
    (root) => {
      // Pass 2, F1: with presence.ts gone, `release plan` is not shipped — the
      // invocation is refused (the form dies with its file, like the aliases).
      writeFileSync(path.join(root, "README.md"), "`audit`, y `pasco release plan`\n");
      const violations = commandSetViolations(root);
      assert(violations.length === 1, `expected 1 violation: ${JSON.stringify(violations)}`);
      assert(/E-COMMAND-SET-UNKNOWN/.test(violations[0]), "the dead form was not refused");
      assert(/release plan/.test(violations[0]), "the dead form was not quoted");
    },
  );
});

test("fail-substring-token", () => {
  withFixture(
    {
      commands: ["audit"],
      page: ["security-audit"],
      readme: ["security-audit"],
      guide: ["security-audit"],
    },
    (root) => {
      // #597 F3: a compound word is not documentation of the command it contains.
      const violations = commandSetViolations(root);
      assert(violations.length === 3, `expected 3 violations: ${JSON.stringify(violations)}`);
      assert(
        violations.every((violation) => /missing shipped CLI commands: audit/.test(violation)),
        "the undocumented command was not named",
      );
    },
  );
});

test("pass-separator-list", () => {
  withFixture(
    {
      commands: ["init", "build", "audit"],
      page: ["init·build·audit"],
      readme: ["init·build·audit"],
      guide: ["init·build·audit"],
    },
    (root) => {
      // The strict rule still reads a list: one span naming three commands.
      const violations = commandSetViolations(root);
      assert(violations.length === 0, `a separator list was not read: ${violations.join(" ")}`);
    },
  );
});

test("fail-missing-one", () => {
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
      assert(/missing shipped CLI commands: log/.test(violations[0]), "not named: log");
      const run = spawnSync(process.execPath, [CHECK, "--root", root], { encoding: "utf8" });
      assert(run.status === 1, `CLI exited ${run.status}, expected 1`);
      assert(`${run.stderr}`.includes("command-set: FAIL — 1 violation(s)"), "no FAIL summary");
    },
  );
});

test("fail-missing-all", () => {
  withFixture(
    { commands: ["audit", "log"], page: ["audit"], readme: ["audit"], guide: ["audit"] },
    (root) => {
      const violations = commandSetViolations(root);
      assert(violations.length === 3, `expected 3 violations, got ${violations.length}`);
      for (const file of ["site/index.html", "README.md", "docs/USER-GUIDE.md"]) {
        const named = violations.some((violation) => violation.includes(file));
        assert(named, `${file} was not named`);
      }
    },
  );
});

test("fail-page-ahead-of-docs", () => {
  withFixture(
    { commands: ["audit", "log"], page: ["audit", "log"], readme: ["audit"], guide: ["audit"] },
    (root) => {
      const violations = commandSetViolations(root);
      assert(violations.length === 2, `expected 2 violations, got ${violations.length}`);
      assert(
        violations.every((v) => /README\.md|USER-GUIDE\.md/.test(v)),
        "the drift must be reported on the docs",
      );
    },
  );
});

test("fail-stale-invocation", () => {
  withFixture(
    { commands: ["audit"], page: ["audit"], readme: ["audit"], guide: ["audit"] },
    (root) => {
      // The rename case: the command is gone, the docs still teach it.
      writeFileSync(path.join(root, "README.md"), "corré `pasco refine --choose`, o `audit`\n");
      const violations = commandSetViolations(root);
      assert(violations.length === 1, `expected 1 violation: ${JSON.stringify(violations)}`);
      assert(/E-COMMAND-SET-UNKNOWN/.test(violations[0]), "the inverse rule did not fire");
      assert(/README\.md:1/.test(violations[0]), "the line was not reported");
      assert(/pasco refine/.test(violations[0]), "the stale invocation was not quoted");
    },
  );
});

test("pass-prose-is-not-an-invocation", () => {
  withFixture(
    { commands: ["audit"], page: ["audit"], readme: ["audit"], guide: ["audit"] },
    (root) => {
      const guide = path.join(root, "docs/USER-GUIDE.md");
      const prose = [
        "```sh",
        "which -a pasco   # every pasco on PATH, in order",
        "```",
        "",
        "Mirá `pasco --help` y después `audit`.",
        "",
      ].join("\n");
      writeFileSync(guide, prose);
      const violations = commandSetViolations(root);
      assert(violations.length === 0, `prose was read as a command: ${violations.join(" ")}`);
      const fenced = ["```sh", "$ pasco ghost --json", "```", "", "`audit`", ""].join("\n");
      writeFileSync(guide, fenced);
      const stale = commandSetViolations(root);
      assert(stale.length === 1, `the fenced invocation was not refused: ${JSON.stringify(stale)}`);
      assert(/USER-GUIDE\.md:2/.test(stale[0]), `the fenced line was not reported: ${stale[0]}`);
      assert(/ghost/.test(stale[0]), "the invented command was not quoted");
    },
  );
});

test("pass-exempt", () => {
  withFixture(
    { commands: ["audit", "robots"], page: ["audit"], readme: ["audit"], guide: ["audit"] },
    (root) => {
      const violations = commandSetViolations(root);
      assert(violations.length === 0, `exemption not honoured: ${violations.join(" ")}`);
    },
  );
});

test("pass-no-cli", () => {
  withFixture({ commands: [], page: ["audit"], readme: [], guide: [], cli: false }, (root) => {
    const violations = commandSetViolations(root);
    assert(violations.length === 0, "a workspace without packages/cli must skip");
    const run = spawnSync(process.execPath, [CHECK, "--root", root], { encoding: "utf8" });
    assert(run.status === 0, `CLI exited ${run.status}, expected 0`);
    assert(`${run.stdout}`.includes("command-set: SKIP"), "no SKIP summary");
  });
});

test("fail-unreadable", () => {
  withFixture({ commands: [], page: [], readme: [], guide: [] }, (root) => {
    // The manifest is there, the commands directory is not: refuse, never pass.
    rmSync(path.join(root, "packages", "cli", "src", "commands"), { recursive: true });
    const run = spawnSync(process.execPath, [CHECK, "--root", root], { encoding: "utf8" });
    assert(run.status === 1, `CLI exited ${run.status}, expected 1`);
    assert(`${run.stderr}`.includes("E-COMMAND-SET"), `expected a violation: ${run.stderr}`);
    // and it is a VIOLATION, not a throw: the caller gets a list, never an exception
    const violations = commandSetViolations(root);
    assert(violations.length === 1, `expected one violation, got ${violations.length}`);
    assert(violations[0].startsWith("E-COMMAND-SET"), `unexpected code: ${violations[0]}`);
  });
});

test("fail-arg-unknown", () => {
  // Pass 4, F3: parseArgs' refusal paths were never exercised — a malformed
  // argument is a usage error (exit 1, message on stderr), never a silent pass
  // and never an uncaught exception. No fixture needed: parsing fails first.
  const run = spawnSync(process.execPath, [CHECK, "--bogus"], { encoding: "utf8" });
  assert(run.status === 1, `CLI exited ${run.status}, expected 1`);
  assert(
    `${run.stderr}`.includes("E-COMMAND-SET: unknown argument"),
    `expected the usage error: ${run.stderr}`,
  );
});

test("fail-arg-root-missing", () => {
  const run = spawnSync(process.execPath, [CHECK, "--root"], { encoding: "utf8" });
  assert(run.status === 1, `CLI exited ${run.status}, expected 1`);
  assert(
    `${run.stderr}`.includes("E-COMMAND-SET: --root needs a value"),
    `expected the usage error: ${run.stderr}`,
  );
});

test("fail-arg-root-flag", () => {
  // `--root` followed by another flag must not swallow the flag as its value.
  const run = spawnSync(process.execPath, [CHECK, "--root", "--bogus"], { encoding: "utf8" });
  assert(run.status === 1, `CLI exited ${run.status}, expected 1`);
  assert(
    `${run.stderr}`.includes("E-COMMAND-SET: --root needs a value"),
    `expected the usage error: ${run.stderr}`,
  );
});

test("production corpus", () => {
  const violations = commandSetViolations(REPO_ROOT);
  assert(violations.length === 0, `this repo violates its own rule: ${violations.join(" ")}`);
});

if (failed > 0) {
  console.error(`command-set self-test: FAIL — ${failed} case(s)`);
  process.exit(1);
}
// Pass 4, F1: the last test() call IS the production corpus, so `cases`
// already counts it — print the fixture cases and the corpus separately
// instead of double-counting (the ok lines must not read as "N + 1").
console.log(`command-set self-test: PASS — ${cases - 1} case(s) + the production corpus`);

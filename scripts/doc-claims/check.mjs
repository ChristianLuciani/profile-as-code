#!/usr/bin/env node
/**
 * Live documentation version-claim gate.
 *
 * The release runbook ships a version to npm, a GitHub Release and the project
 * page, and every surface that STATES that version is a claim the release must
 * keep true (`docs/ci-cd.md` §Preparing a release). Two classes of that claim
 * escaped the existing gates:
 *
 *   - `README.md` states the CLI version — three times — in forms no gate
 *     parsed (`la \`0.6.0\``, `(v0.6.0)` twice). The preparation swept it BY
 *     HAND, and the runbook says so out loud: the README sits outside the
 *     version barrier's `DOCS`/`LANDINGS` list, "so the gate cannot catch it"
 *     (#505 and #531 are the same defect twice).
 *   - a canonical claim (`@profile-as-code/<pkg>@X.Y.Z`) in any other live
 *     document was checked only by the site barrier, which reads the documents
 *     PROJECTED into the page. A live document outside that projection was
 *     unchecked, and the classification "this claim is history" lived in prose.
 *
 * The site barrier (`scripts/site-check/version-check.mjs`) keeps its own job:
 * the surfaces the page PUBLISHES from the released commit. It cannot do this
 * one — it runs after the workspace is installed and built, while this gate is
 * a zero-dependency step that runs BEFORE `pnpm install`, on every pull
 * request. The two are defense-in-depth, not duplicates, on the same reasoning
 * `docs/ci-cd.md` already gives for the schema self-test and the node gate.
 *
 *   R1 — a canonical claim must match the manifest it names. Corpus-wide over
 *        the live documentation areas (the `scripts/link-check` scope), so a
 *        claim added anywhere is enforced by default. A claim naming a package
 *        the workspace does not carry is `E-DOC-CLAIM-UNKNOWN` — fail closed,
 *        because a claim nobody can resolve is a claim without a source. The
 *        claim is read WHOLE (pass 7, F2): a canonical-shaped token the gate
 *        cannot read whole — a dotted quad (`@…@0.6.0.1`), two components
 *        (`@…@0.6`), attached garbage (`@…@0.6.0beta`) — is refused as
 *        `E-DOC-CLAIM-MALFORMED`, never prefix-verified and never silent.
 *        Dist-tags (`@latest`) stay out of scope: they resolve at install time
 *        and can never go stale.
 *   R2 — a declared ON-RAMP surface must not state a version that is not the
 *        one shipping. This is the rule that closes the README hole: a bare
 *        `0.4.0`/`v0.4.0` there is invisible to R1 and would ship stale. A
 *        bare version that EQUALS the current one is tolerated — the gate
 *        locks the present, it does not demand a prose rewrite of a
 *        user-facing on-ramp — and the failure message teaches the canonical
 *        form to write instead. `registry.json` is the ratchet: a surface
 *        enters it when it starts stating the version and leaves it when the
 *        claim leaves the surface — and an entry whose surface states no
 *        version the gate can see warns (`W-REGISTRY-UNUSED`), so the
 *        canonical list cannot rot silently either (pass 5, F1: the hits
 *        counter now covers all three lists). Declared residual (pass 7, F4):
 *        R2 scans ONLY declared surfaces — a live document outside the
 *        registry that states the current version in bare form goes stale at
 *        the next release with no rule firing (live instance at `8134b81`:
 *        docs/USER-GUIDE.md:164 `expect 0.6.0`; measured with the gate's own
 *        BARE literal: 30 bare tokens in docs/USER-GUIDE.md, 88 in
 *        docs/ci-cd.md). The discovery instrument (a warn per corpus document
 *        carrying a bare token) would fire on those historical citations, so
 *        the acceptance is declared here and traced in the PR body; the
 *        mechanical escapes are writing the claim in canonical form (R1 is
 *        corpus-wide) or declaring the surface, one at a time.
 *
 * The BOUNDARY of what R2 counts as a version is declared here, not left as a
 * regex side effect (PR #595 review F1, pass 3 F2): a bare `X.Y.Z`/`vX.Y.Z`
 * standing alone IS a claim — including at the END of a sentence, the most
 * common prose position, and including the `@`-attached install form
 * (`pasco@0.5.0`, `profile-as-code/cli@0.5.0`: a version a reader copies into
 * a command is a claim, the #505/#531 class) — while a dotted quad (`1.2.3.4`),
 * a path segment or a §-prefixed section number (`§2.2.1`) is not. Declared
 * residual (pass 6, F3): a §-less dotted triple in prose (`section 2.2.1`) or
 * one carrying a file extension (`0.6.0.tgz`) still matches — fail-closed,
 * and the surface's `allow` form is the declared escape. Declared residual
 * (pass 7, F1): a HYPHEN-attached dotted triple (`pasco-0.5.0.tgz`,
 * `section-2.2.1`) is NOT read as a version — the lookbehind keeps `-` out
 * because the two shapes are lexically indistinguishable, and widening the
 * regex would read section references as versions. Measured at `8134b81`:
 * zero instances on declared surfaces; the only corpus instances are a URL
 * segment (docs/TOML-SUPPORT.md:536) and a SPEC table cell
 * (docs/SPEC.md:1254), both on surfaces R2 does not scan. The npm tarball
 * form (`pkg-X.Y.Z.tgz`) therefore stays unread on declared surfaces — the
 * acceptance is declared here and traced in the PR body; closing it means
 * widening the boundary with the `allow` form as the collision escape, a
 * decision for the registry's owner, not a silent regex edit. The fully-scoped
 * canonical claim `@profile-as-code/<pkg>@X.Y.Z` is R1's, stripped before this
 * scan, so it is never reported twice. A bare version that is legitimately NOT
 * the CLI's (a Node engine requirement, a third-party example) is not silently
 * exempt either: the surface's registry entry declares the form in `allow`
 * with a reason and a removal trigger, one FORM at a time, never by phrase —
 * and an `allow` entry that matches no bare version warns
 * (`W-REGISTRY-UNUSED`) so the escape cannot rot silently.
 *
 * Precedence, declared (pass 13, F1 — the contract did not fix this decision):
 * the current-version tolerance is evaluated BEFORE the `allow` lookup, so an
 * `allow` form equal to the shipping version is REDUNDANT — it never
 * accumulates hits and `W-REGISTRY-UNUSED` warns every run (read that warn as
 * "redundant with the tolerance", not "matches nothing"). When the version
 * bumps, the same entry becomes a real exemption for the now-stale version —
 * re-declare it then, with a reason that is true at that time. Whether a
 * redundant form should be REJECTED at registry validation instead of warned
 * is an open decision (PR body, pass-13 section); the behavior above is the
 * contract until then.
 *
 * R2 reads FENCED content too, on purpose: a version inside a code block is
 * still a version a reader executes or copies. The README's tree diagram is a
 * fence and its comment is exactly where the claim went stale (#594), so a rule
 * that skipped fences would have missed the defect it was written for.
 *
 * Out of scope BY CLASS: `CHANGELOG.md` and `docs/research/` are dated
 * records — history is not rewritten, so a version there is evidence, not a
 * live pointer. Homes cited, not re-declared (pass 10, F4): the class LIST
 * lives in ONE home, the `DATED_RECORD` const below (pinned by the
 * self-test's dated-class pin); AGENTS.md rules 8/9 are the home of the
 * DOCTRINE — why dated records are out of scope — cited here, not
 * re-declared. `docs/build/` is NOT a class: the repo's contract assigns the dated
 * build-session records to the per-FILE instrument (docs/ci-cd.md §CI, "one
 * FILE at a time so a new file cannot inherit an old exemption"), which inside
 * the corpus is a `registry.json` `records` entry — see below. Inside the
 * corpus, a document whose claims are dated BY NATURE is declared in
 * `registry.json` `records` with a reason and a removal TRIGGER, one FILE at a
 * time — never by phrase, never by directory prefix — and an entry that
 * suppresses nothing warns (`W-REGISTRY-UNUSED`) so the registry cannot rot
 * silently. That registry is the point of the gate: it turns the implicit "we
 * know those are history" into reviewable data, and a reviewer can challenge an
 * entry. Declared residual (pass 6, F4): the records exemption is FILE-wide by
 * design — the entry's reason + trigger is the reviewable control over what may
 * live in the file, and a live current-version claim added to a records file is
 * suppressed until the entry is removed (the warn fires only while the entry
 * suppresses nothing).
 *
 * Zero dependencies, `node >=22` — runs on a fresh checkout before any install.
 * A file or a registry shape the gate cannot read is an explicit failure
 * (`E-GATE`), never a silent pass. Output is one line per finding:
 *
 *   E-DOC-CLAIM-STALE  docs/example.md:12  claims @profile-as-code/cli@0.4.0, packages/cli/package.json says 0.6.0
 *
 * Usage:
 *   node scripts/doc-claims/check.mjs [--root <dir>] [--registry <file>] [--walk]
 *
 * `--registry` defaults to the registry anchored NEXT TO THIS SCRIPT (this
 * repo's), never to `<dir>` — so `--root` without `--registry` is refused
 * (pass 8, F5): scanning a foreign tree against this repo's exemptions would
 * be silent. Pass `--registry` explicitly for any foreign tree.
 *
 * The enumeration is the git index by default (the census is a function of the
 * commit, `scripts/link-check` #442); `--walk` forces the filesystem walk, and
 * the walk is also the fallback when there is no index to read OR the index
 * answers an empty list (an empty enumeration verifies nothing — PR #595 review
 * pass 3, F3). Hidden segments are filtered on BOTH paths, so the two
 * enumerations and `scripts/link-check` agree on the corpus (pass 3, F4); that
 * agreement with link-check is pinned mechanically by the self-test's drift
 * guard, which imports its exported `listMarkdown` and compares the two corpora
 * on both enumerations (pass 4, F1). A
 * fixture tree is untracked until the commit that lands it, so an index read
 * there would verify NOTHING and pass in void (the ghost fixture
 * `scripts/agnostic-check/test.mjs` guards against) — the self-test therefore
 * passes `--walk` for the fixtures, and also runs trees WITHOUT it — one copy
 * outside any repository, one untracked copy INSIDE a repository — to exercise
 * (pass 12, F3: historical premise — since pass 3 F3 an EMPTY index falls back
 * to the walk, so the void-pass threat is gone; the `--walk` fixture runs now
 * pin the walk path itself, and the untracked-inside-a-repository copy pins
 * the fallback)
 * the fallback a review caught skipping the class filter (PR #595 F2) and the
 * void pass (pass 3, F3).
 */
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = fileURLToPath(new URL("../../", import.meta.url));
const DEFAULT_REGISTRY = path.join(HERE, "registry.json");

/** Configuration/shape error: the gate cannot verify what it was asked to verify. */
export class GateError extends Error {}

const RULES = {
  stale: "E-DOC-CLAIM-STALE",
  form: "E-DOC-CLAIM-FORM",
  unknown: "E-DOC-CLAIM-UNKNOWN",
  malformed: "E-DOC-CLAIM-MALFORMED",
  registryInvalid: "E-REGISTRY-INVALID",
  registryUnused: "W-REGISTRY-UNUSED",
  gate: "E-GATE",
};

/** The package an on-ramp describes: R2's reference version. */
const CLAIM_PACKAGE = "@profile-as-code/cli";

/**
 * The live-document corpus, mirroring `scripts/link-check` SCOPE (#149): the
 * two gates must agree on what "a live document" is, or a surface one of them
 * enforces reads as out of scope to the other. The agreement is pinned
 * mechanically, not by this prose — the self-test's drift guard imports
 * link-check's exported `listMarkdown` and asserts both gates enumerate the
 * same corpus, minus the dated classes below, on BOTH enumerations
 * (PR #595 review pass 4, F1).
 */
const SCOPE = [
  /^[^/]+\.md$/, // root: README, CONTRIBUTING, AGENTS, GOVERNANCE, SECURITY, CODE_OF_CONDUCT, CHANGELOG
  /^docs\/.+\.md$/,
  /^schema\/.+\.md$/,
  /^skills\/.+\.md$/,
  /^templates\/.+\.md$/,
  /^packages\/[^/]+\/README\.md$/,
  /^packages\/renderers\/[^/]+\/README\.md$/,
];

/** The dated-record classes, out of scope by class. The LIST lives in ONE
 *  home — this const, pinned by the self-test's dated-class pin; the header
 *  prose, docs/ci-cd.md and ci.yml cite it. AGENTS.md rules 8/9 are the home
 *  of the DOCTRINE (why dated records are out of scope), not of the list;
 *  `docs/build/` is per-FILE, never by class (PR #595 review pass 4, F4;
 *  pass 10, F4). */
export const DATED_RECORD = [/^CHANGELOG\.md$/, /^docs\/research\//];

/** Directories never descended into: VCS, installs, build output, worktrees. */
const SKIP_DIRS = new Set([".git", ".worktrees", "node_modules", "dist", "coverage", ".turbo"]);

/** A canonical claim: the one form the gate can resolve to a manifest. The
 *  right boundary mirrors BARE's (pass 7, F2): `(?![\w-])(?!\.\d)` — the gate
 *  verifies only a version it reads WHOLE, never a prefix, so a dotted quad
 *  (`@…@0.6.0.1`) or attached garbage (`@…@0.6.0beta`) is not parsed as the
 *  `0.6.0` claim and verified against the wrong version. What remains is
 *  caught by MALFORMED below, fail-closed. Pass 8, F1: an optional `v`
 *  prefix is part of the claim (`@…@v0.5.0` — this repo's own tag form,
 *  README:36) and is stripped by the capture group, so the comparison uses
 *  the bare version; without it the v-form was invisible corpus-wide. Pass 8,
 *  F2: the prerelease/build suffix may not END in a dot — the old class
 *  swallowed a sentence-final period (`0.6.0-beta.` captured with the dot
 *  and compared wrong); the suffix now ends alphanumeric-or-hyphen. Pass 10,
 *  F1: the package-name class covers the common npm grammar (dots,
 *  underscores and tildes are valid in names); the narrower `[a-z0-9-]+` let a
 *  canonical-shaped token whose name fell outside it match NEITHER CLAIM
 *  nor MALFORMED — silent corpus-wide, against the fail-closed promise.
 *  Pass 11, F4: the class also admits UPPERCASE (legacy npm names carry
 *  it) — an uppercase-named token now matches CLAIM and fails UNKNOWN
 *  (fail-closed) instead of matching neither regex silently; npm forbids
 *  uppercase in NEW names, so the live risk was ~0, but the boundary is now
 *  declared here rather than ambiguous. Pass 14, F1: CLAIM's class defines
 *  what the gate can RESOLVE to a manifest — it is not claimed to enumerate
 *  npm's full grammar; MALFORMED's `[^@\s]+` net (below) catches every
 *  canonical-shaped token CLAIM cannot read whole, so no absolute
 *  completeness claim is made here. */
const CLAIM =
  /@profile-as-code\/([a-zA-Z0-9._~-]+)@v?(\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]*[0-9A-Za-z-])?)(?![\w-])(?!\.\d)/g;

/** A canonical-shaped token that starts like a dotted version but is not a
 *  well-formed claim (pass 7, F2; pass 8, F1 anchor): optional `v`, digits,
 *  then a DOT — so dist-tags stay out of scope twice over (`@latest` has no
 *  digit; `@2fa` has no dot after the digits) while `v0.5.0.1`, `0.6` and
 *  `0.6.0beta` are all caught. Runs on the line AFTER well-formed claims
 *  were stripped, so it sees only what CLAIM could not read whole. Pass 14,
 *  F1: the name net is `[^@\s]+` — ANY canonical-shaped token CLAIM cannot
 *  read whole (a name carrying `!`, `*`, `'`, `(`, `)`, … — characters
 *  validate-npm-package-name's URL-friendly check leaves unescaped) falls
 *  into at least one net, so the fail-closed promise holds absolutely; dist-
 *  tags stay out twice over (they require `@v?\d+\.`). CLAIM's narrower
 *  class defines what the gate can RESOLVE to a manifest; everything else
 *  canonical-shaped is refused here, never silent. */
const MALFORMED = /@profile-as-code\/[^@\s]+@v?\d+\.[^\s`]*/g;

/**
 * A version a reader would read as a release: `X.Y.Z` or `vX.Y.Z`, standing
 * alone or attached to a name with `@` (`pasco@0.5.0` — an install form a
 * reader copies, PR #595 review pass 3 F2). Anchored on both sides so a path
 * segment, a dotted quad or a §-prefixed section number (`§2.2.1`) is not
 * mistaken for one (a §-less dotted triple or an extension-carrying form still
 * matches — declared residual, pass 6 F3; see the header). The right boundary is `(?![\w-])(?!\.\d)` and not `(?![\w.-])`: a
 * sentence-final period is prose punctuation, not part of the version, so
 * `... is 0.5.0.` MUST match (PR #595 review F1 — the old class silently
 * passed the most common prose position), while a dotted quad (`1.2.3.4`)
 * still does not: the digit after the dot is what excludes it. The lookbehind
 * keeps `.`/`/`/`§`/`-` out (path segments, section numbers) but no longer
 * excludes `@`: the fully-scoped canonical claim is stripped before this scan,
 * so what remains behind an `@` is exactly the non-canonical install form R2
 * exists to catch. Pass 7, F1: `-` stays out on purpose — a hyphen-attached
 * dotted triple (`pasco-0.5.0.tgz`) is lexically indistinguishable from a
 * hyphenated section reference (`section-2.2.1`); declared residual, see the
 * header.
 */
const BARE = /(?<![\w./§-])v?(\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]*[0-9A-Za-z-])?)(?![\w-])(?!\.\d)/g;

/** Registry keys per list: anything else is a typo the gate refuses to read past. */
const ENTRY_KEYS = {
  canonicalSurfaces: new Set(["path", "reason", "trigger", "allow"]),
  records: new Set(["path", "reason", "trigger"]),
};

/** Keys an `allow` registry entry may carry; the form itself is validated by
 *  ALLOW_FORM below. */
const ALLOW_KEYS = new Set(["form", "reason", "trigger"]);
/** An `allow` form declares a bare version that is not a CLI claim. Pass 9,
 *  F2: the suffix class mirrors CLAIM/BARE (pass 8, F2) — it may not end in
 *  a dot, or the registry would validate a form no capture can ever match
 *  (permanent W-REGISTRY-UNUSED plus the bare version keeps failing FORM). */
const ALLOW_FORM = /^v?\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]*[0-9A-Za-z-])?$/;

function readJson(file, what) {
  let text;
  try {
    text = readFileSync(file, "utf8");
  } catch (error) {
    throw new GateError(`${RULES.gate}: cannot read ${what} at ${file}: ${error.message}`);
  }
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new GateError(`${RULES.gate}: ${what} at ${file} is not JSON: ${error.message}`);
  }
}

const isString = (value) => typeof value === "string" && value.trim() !== "";

/**
 * The registry: `canonicalSurfaces` (R2) and `records` (the dated-by-nature
 * files R1 does not enforce). Every entry carries a reason AND a removal
 * trigger, exactly like `scripts/link-check/allowlist.json` and
 * `scripts/agnostic-check/allowlist.json`: an exemption without a stated exit
 * cannot be reviewed, only obeyed. A canonical surface may also declare
 * `allow` forms — bare versions that are legitimately not CLI claims (a Node
 * engine requirement) — each with its own reason and trigger, one FORM at a
 * time; an entry or a form that suppresses nothing warns
 * (`W-REGISTRY-UNUSED`) so the registry cannot rot silently.
 */
function loadRegistry(file) {
  const data = readJson(file, "the claim registry");
  if (data === null || typeof data !== "object" || Array.isArray(data)) {
    throw new GateError(`${RULES.registryInvalid}: ${file} must be a JSON object`);
  }
  for (const key of Object.keys(data)) {
    if (key !== "canonicalSurfaces" && key !== "records") {
      throw new GateError(
        `${RULES.registryInvalid}: unknown registry key ${JSON.stringify(key)} (expected "canonicalSurfaces" or "records")`,
      );
    }
  }
  const lists = { canonicalSurfaces: [], records: [] };
  for (const key of Object.keys(lists)) {
    const entries = data[key] ?? [];
    if (!Array.isArray(entries)) {
      throw new GateError(`${RULES.registryInvalid}: "${key}" must be an array`);
    }
    for (const entry of entries) {
      if (entry === null || typeof entry !== "object" || Array.isArray(entry)) {
        throw new GateError(`${RULES.registryInvalid}: "${key}" carries a non-object entry`);
      }
      for (const entryKey of Object.keys(entry)) {
        if (!ENTRY_KEYS[key].has(entryKey)) {
          throw new GateError(
            `${RULES.registryInvalid}: "${key}" entry carries unknown key ${JSON.stringify(entryKey)} (expected ${[...ENTRY_KEYS[key]].join(", ")})`,
          );
        }
      }
      for (const required of ["path", "reason", "trigger"]) {
        if (!isString(entry[required])) {
          throw new GateError(
            `${RULES.registryInvalid}: "${key}" entry ${JSON.stringify(entry.path ?? "")} needs a non-empty "${required}"`,
          );
        }
      }
      if (path.isAbsolute(entry.path) || entry.path.split("/").includes("..")) {
        throw new GateError(
          `${RULES.registryInvalid}: "${key}" path ${JSON.stringify(entry.path)} must be repo-relative and stay inside the repo`,
        );
      }
      const allow = [];
      if (entry.allow !== undefined) {
        if (key !== "canonicalSurfaces") {
          throw new GateError(
            `${RULES.registryInvalid}: "${key}" entry ${JSON.stringify(entry.path)} carries "allow" — only a canonical surface declares exempt bare forms`,
          );
        }
        if (!Array.isArray(entry.allow)) {
          throw new GateError(
            `${RULES.registryInvalid}: "allow" on ${JSON.stringify(entry.path)} must be an array`,
          );
        }
        for (const form of entry.allow) {
          if (form === null || typeof form !== "object" || Array.isArray(form)) {
            throw new GateError(
              `${RULES.registryInvalid}: "allow" on ${JSON.stringify(entry.path)} carries a non-object entry`,
            );
          }
          for (const formKey of Object.keys(form)) {
            if (!ALLOW_KEYS.has(formKey)) {
              throw new GateError(
                `${RULES.registryInvalid}: "allow" entry on ${JSON.stringify(entry.path)} carries unknown key ${JSON.stringify(formKey)} (expected form, reason, trigger)`,
              );
            }
          }
          for (const required of ["form", "reason", "trigger"]) {
            if (!isString(form[required])) {
              throw new GateError(
                `${RULES.registryInvalid}: "allow" entry on ${JSON.stringify(entry.path)} needs a non-empty "${required}"`,
              );
            }
          }
          if (!ALLOW_FORM.test(form.form)) {
            throw new GateError(
              `${RULES.registryInvalid}: "allow" form ${JSON.stringify(form.form)} on ${JSON.stringify(entry.path)} is not a bare version (X.Y.Z or vX.Y.Z)`,
            );
          }
          allow.push({
            form: form.form.replace(/^v/, ""),
            reason: form.reason,
            trigger: form.trigger,
            hits: 0,
          });
        }
      }
      lists[key].push({
        path: entry.path,
        reason: entry.reason,
        trigger: entry.trigger,
        hits: 0,
        allow,
      });
    }
  }
  const seen = new Set();
  for (const key of Object.keys(lists)) {
    for (const entry of lists[key]) {
      if (seen.has(entry.path)) {
        throw new GateError(
          `${RULES.registryInvalid}: ${JSON.stringify(entry.path)} is declared twice — a path is either a canonical surface or a dated record, never both`,
        );
      }
      seen.add(entry.path);
    }
  }
  return lists;
}

/**
 * Every workspace manifest that declares a claimable package. Read from the
 * manifests, not from a typed table: a version the gate compares against must
 * come from the same file the publish reads.
 */
function manifestVersions(root) {
  const versions = new Map();
  for (const base of [path.join(root, "packages"), path.join(root, "packages", "renderers")]) {
    if (!existsSync(base)) continue;
    for (const entry of readdirSync(base, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const manifest = path.join(base, entry.name, "package.json");
      if (!existsSync(manifest)) continue;
      const pkg = readJson(manifest, "a package manifest");
      if (!isString(pkg.name) || !isString(pkg.version)) continue;
      if (!pkg.name.startsWith("@profile-as-code/")) continue;
      const file = path.relative(root, manifest).split(path.sep).join("/");
      versions.set(pkg.name, { version: pkg.version, file });
    }
  }
  return versions;
}

/**
 * Every Markdown file the git index carries: the census is a function of the
 * commit, not of the machine (the `scripts/link-check` reasoning, #442).
 *
 * `null` means there is no index to read — not a checkout, or no `git` on this
 * machine — and the walk is then the only enumeration available. Every OTHER
 * failure is an explicit `E-GATE`: an enumeration that quietly returned an
 * empty list would pass in void, which is the one thing this file promises
 * never to do.
 */
function trackedMarkdown(root) {
  try {
    const out = execFileSync("git", ["-C", root, "ls-files", "-z", "--", "*.md"], {
      encoding: "utf8",
      // The pair convention (`scripts/link-check` indexMarkdown, PR #595 review
      // F3): a bounded buffer and a bounded wait, so an overflow or a hang
      // fails as itself instead of surfacing as a generic enumeration error —
      // and the locale is pinned because the "not a git repository" branch
      // below reads git's message.
      maxBuffer: 64 * 1024 * 1024,
      timeout: 30_000,
      env: { ...process.env, LC_ALL: "C", LANG: "C" },
      stdio: ["ignore", "pipe", "pipe"],
    });
    return out.split("\0").filter(Boolean);
  } catch (error) {
    const stderr = typeof error.stderr === "string" ? error.stderr : "";
    if (error.code === "ENOENT" || /not a git repository|not a git dir/i.test(stderr)) {
      return null;
    }
    throw new GateError(
      `${RULES.gate}: cannot enumerate ${root} through the git index: ${error.message.trim()}`,
    );
  }
}

/**
 * Every Markdown file under `root`, sorted: the walk for a tree outside version control.
 * Directories are entered by REALPATH once (PR #595 review F4): without the
 * visited set a symlink cycle recursed without bound until the stack blew —
 * the set stays as defense-in-depth. Pass 10, F3: a symlink whose realpath
 * ESCAPES the root is not followed — it is not part of the tree being
 * verified, and following it would read documents outside the repo under a
 * lexically in-scope path. Pass 11, F2: a symlinked DIRECTORY is not
 * descended into at all — git tracks the link, never through it, so the
 * index enumeration cannot see such content and following it made the two
 * enumerations disagree (lexically order-dependent, via the visited set).
 * Symlinked FILES still count (git tracks them; the index sees them), and a
 * contained link to a directory (the cycle fixture `docs/loop -> ..`) is
 * simply skipped, which terminates the cycle by construction.
 */
function walkMarkdown(dir, root, acc = [], visited = new Set()) {
  let real;
  try {
    real = realpathSync(dir);
  } catch {
    real = dir;
  }
  if (visited.has(real)) return acc;
  visited.add(real);
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch (error) {
    throw new GateError(`${RULES.gate}: cannot read directory ${dir}: ${error.message}`);
  }
  entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  for (const entry of entries) {
    if (entry.name.startsWith(".") || SKIP_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isSymbolicLink()) {
      let target = null;
      try {
        target = realpathSync(full);
      } catch {
        target = null; // broken link: the existing handling below applies
      }
      if (target !== null) {
        let base;
        try {
          base = realpathSync(root);
        } catch {
          base = path.resolve(root);
        }
        // Pass 10, F3: a link whose realpath escapes the root is not part of
        // the tree being verified.
        if (target !== base && !target.startsWith(base + path.sep)) continue;
        // Pass 11, F2: a symlinked DIRECTORY is not descended into. Git
        // tracks the link, never through it, so the index enumeration cannot
        // see such content — following it made the two enumerations disagree
        // (and lexically order-dependent: the visited realpath set let an
        // alias sorting before its target swallow the target's own path).
        // Symlinked FILES still count: git tracks them and the index sees
        // them, so both enumerations agree on them.
        let isDirTarget = false;
        try {
          isDirTarget = statSync(full).isDirectory();
        } catch {
          isDirTarget = false;
        }
        if (isDirTarget) continue;
      }
    }
    const isDir = entry.isDirectory();
    if (isDir) walkMarkdown(full, root, acc, visited);
    else if (entry.name.endsWith(".md")) {
      acc.push(path.relative(root, full).split(path.sep).join("/"));
    }
  }
  return acc;
}

const inScope = (rel) => SCOPE.some((pattern) => pattern.test(rel));
/** Exported for the self-test's drift guard (PR #595 review pass 4, F1). */
export const isDatedRecord = (rel) => DATED_RECORD.some((pattern) => pattern.test(rel));

/**
 * A path whose every segment is non-hidden and outside the skipped dirs —
 * byte-identical in intent to `scripts/link-check`'s `isVisible`, so the two
 * gates agree on what a live document is on BOTH enumerations (PR #595 review
 * pass 3, F4: the walk skipped dotfiles while the index path + SCOPE included
 * them, and the two enumerations disagreed on the verdict).
 */
const isVisible = (rel) =>
  !rel.split("/").some((segment) => segment.startsWith(".") || SKIP_DIRS.has(segment));

/**
 * The corpus: visible, in scope, and not a dated record by class. BOTH
 * enumerations run the SAME predicates — a fallback that skipped the class
 * filter turned `CHANGELOG.md` and the dated records back into live documents
 * (80 documents instead of 73, PR #595 review F2), so the shape that allowed
 * it is gone: the enumeration only picks files, the predicates classify them.
 * An EMPTY index enumeration verifies nothing, so it is treated as no index
 * and the walk answers instead (PR #595 review pass 3, F3: `[] ?? walk` read
 * the empty list as present and passed in void).
 *
 * Exported for the self-test's drift guard (PR #595 review pass 4, F1), which
 * compares this corpus against `scripts/link-check`'s exported `listMarkdown`
 * on this repository, on both enumerations.
 */
export function corpus(root, walk) {
  const enumerated = walk ? null : trackedMarkdown(root);
  const files =
    enumerated !== null && enumerated.length > 0 ? enumerated : walkMarkdown(root, root);
  // Pass 11, F1: the index enumeration lists LEXICAL paths, so a committed
  // symlink (`docs/leak.md -> /fuera/secret.md`) reached readDocument with no
  // containment — its target outside the root was read and judged (CI runs
  // this path; the walk already skipped such links, pass 10 F3, so the two
  // enumerations disagreed on the same tree and the verdict depended on the
  // machine, not the commit). BOTH enumerations now run the same containment
  // predicate: a file whose realpath escapes the root is not part of the
  // tree being verified. Unreadable paths stay in (readDocument's GateError
  // keeps the read fail-closed).
  let base = null;
  const readableFile = (rel) => {
    try {
      if (base === null) base = realpathSync(root);
      const prefix = base.endsWith(path.sep) ? base : base + path.sep;
      const real = realpathSync(path.join(root, rel));
      // Pass 12, F1: a `.md`-named symlink to a DIRECTORY inside the root
      // passed containment but readFileSync throws EISDIR on the index path
      // (the walk skips it, pass 11 F2) — both enumerations now exclude it.
      return real.startsWith(prefix) && !statSync(real).isDirectory();
    } catch {
      return true;
    }
  };
  return files
    .filter((rel) => isVisible(rel) && inScope(rel) && !isDatedRecord(rel) && readableFile(rel))
    .sort();
}

function readDocument(root, rel) {
  try {
    return readFileSync(path.join(root, rel), "utf8");
  } catch (error) {
    throw new GateError(`${RULES.gate}: cannot read ${rel}: ${error.message}`);
  }
}

/**
 * Both rules over one document. `lines` keep the 1-based number the reader
 * sees, so a finding points at the sentence to fix.
 */
function inspect({ rel, text, versions, cliVersion, canonical, allow, record, findings }) {
  const lines = text.split("\n");
  const counts = { claims: 0, suppressed: 0, bare: 0 };
  for (const [index, line] of lines.entries()) {
    // Pass 9, F1: strip ALL well-formed claims with ONE regex replace, not a
    // per-match string replace — string replace cuts the FIRST occurrence,
    // which can be a prefix of a malformed token earlier on the line
    // (`@…@0.6.0.1` contains `@…@0.6.0`), so the finding accused the
    // well-formed claim and absolved the malformed one.
    const stripped = line.replace(CLAIM, " ");
    for (const match of line.matchAll(CLAIM)) {
      const [, name, version] = match;
      const packageName = `@profile-as-code/${name}`;
      if (record) {
        counts.suppressed += 1;
        continue;
      }
      const expected = versions.get(packageName);
      if (expected === undefined) {
        findings.push({
          code: RULES.unknown,
          file: rel,
          line: index + 1,
          message: `claims ${match[0]}, but no workspace manifest declares ${packageName} — a claim nobody can resolve is a claim without a source`,
        });
        continue;
      }
      counts.claims += 1;
      if (version !== expected.version) {
        findings.push({
          code: RULES.stale,
          file: rel,
          line: index + 1,
          // Pass 7, F3: the remedy must work on the surface it is taught on —
          // "state a historical version without the package prefix" is legal
          // ONLY on a surface R2 does not scan; on a declared on-ramp the bare
          // form is itself a FORM finding, so the message teaches the remedies
          // that work there instead.
          message: canonical
            ? `claims ${match[0]}, but ${expected.file} says ${expected.version} — bump the claim, or move the historical version to a dated record (a bare version on a declared on-ramp is itself a FORM finding)`
            : `claims ${match[0]}, but ${expected.file} says ${expected.version} — bump the claim, or state a historical version without the package prefix`,
        });
      }
    }
    // Pass 7, F2: a canonical-shaped token CLAIM could not read whole is
    // refused, never prefix-verified and never silent — the gate verifies only
    // a version it reads whole. Records stay suppressed (history is not
    // rewritten), exactly like the CLAIM loop above.
    for (const match of stripped.matchAll(MALFORMED)) {
      if (record) {
        counts.suppressed += 1;
        continue;
      }
      findings.push({
        code: RULES.malformed,
        file: rel,
        line: index + 1,
        message: `states ${match[0]}, which is not a well-formed canonical claim — write \`@profile-as-code/<pkg>@X.Y.Z\` with exactly three components; the gate verifies only a version it reads whole, never a prefix`,
      });
    }
    if (!canonical) continue;
    for (const match of stripped.matchAll(BARE)) {
      // A stated version is a hit for the surface whatever its verdict —
      // tolerated, exempt or stale (pass 5, F1: the hits counter feeds the
      // canonicalSurfaces anti-rot warn).
      counts.bare += 1;
      if (match[1] === cliVersion) continue;
      const exempt = allow.find((entry) => entry.form === match[1]);
      if (exempt !== undefined) {
        exempt.hits += 1;
        continue;
      }
      findings.push({
        code: RULES.form,
        file: rel,
        line: index + 1,
        message: `states ${match[0]}, but ${CLAIM_PACKAGE} is ${cliVersion} — write \`${CLAIM_PACKAGE}@${cliVersion}\`, move the older version to a dated record, or declare the form in the surface's registry "allow" list if it is not a CLI claim`,
      });
    }
  }
  return counts;
}

export function check(options = {}) {
  const root = path.resolve(options.root ?? REPO_ROOT);
  const registry = loadRegistry(options.registryPath ?? DEFAULT_REGISTRY);
  const versions = manifestVersions(root);
  const cliVersion = versions.get(CLAIM_PACKAGE)?.version;
  if (cliVersion === undefined) {
    throw new GateError(
      `${RULES.gate}: no manifest for ${CLAIM_PACKAGE} under ${path.join(root, "packages")}/ — the on-ramp rule has no reference version`,
    );
  }

  const files = corpus(root, options.walk === true);
  const messages = [];
  const warnings = [];
  const findings = [];
  const counters = { claims: 0, suppressed: 0 };

  const recordPaths = new Set(registry.records.map((entry) => entry.path));

  for (const entry of [...registry.canonicalSurfaces, ...registry.records]) {
    const list = recordPaths.has(entry.path) ? "records" : "canonicalSurfaces";
    if (!files.includes(entry.path)) {
      throw new GateError(
        `${RULES.registryInvalid}: "${list}" entry ${JSON.stringify(entry.path)} is not a live document in this corpus (a dated record by class needs no entry) — the gate would verify nothing`,
      );
    }
  }

  for (const rel of files) {
    const record = registry.records.find((candidate) => candidate.path === rel);
    const surface = registry.canonicalSurfaces.find((candidate) => candidate.path === rel);
    const counts = inspect({
      rel,
      text: readDocument(root, rel),
      versions,
      cliVersion,
      canonical: surface !== undefined,
      allow: surface?.allow ?? [],
      record: record !== undefined,
      findings,
    });
    counters.claims += counts.claims;
    counters.suppressed += counts.suppressed;
    if (record !== undefined) record.hits += counts.suppressed;
    if (surface !== undefined) surface.hits += counts.claims + counts.bare;
  }

  for (const entry of registry.records) {
    if (entry.hits === 0) {
      const warning = `${RULES.registryUnused}: "records" entry ${JSON.stringify(entry.path)} suppresses no claim — remove it or fix its path`;
      warnings.push(warning);
      messages.push(warning);
    }
  }
  for (const entry of registry.canonicalSurfaces) {
    if (entry.hits === 0) {
      const warning = `${RULES.registryUnused}: "canonicalSurfaces" entry ${JSON.stringify(entry.path)} states no version the gate can see — remove it or fix its path`;
      warnings.push(warning);
      messages.push(warning);
    }
    for (const form of entry.allow) {
      if (form.hits === 0) {
        const warning = `${RULES.registryUnused}: "allow" form ${JSON.stringify(form.form)} on ${JSON.stringify(entry.path)} matches no bare version — remove it or fix the form`;
        warnings.push(warning);
        messages.push(warning);
      }
    }
  }

  findings.sort((a, b) => {
    if (a.file !== b.file) return a.file < b.file ? -1 : 1;
    if (a.line !== b.line) return a.line - b.line;
    return a.code.localeCompare(b.code);
  });
  for (const finding of findings) {
    messages.push(`${finding.code}  ${finding.file}:${finding.line}  ${finding.message}`);
  }

  const status = findings.length === 0 ? "pass" : "fail";
  // Composed without a conditional expression: the summary is one of the few
  // places a formatter rewrite can silently change the output the fixtures pin.
  const surfaces = [`${registry.canonicalSurfaces.length} canonical surface(s)`];
  if (registry.records.length > 0) surfaces.push(`${registry.records.length} dated record(s)`);
  const surfacesNote = surfaces.join(", ");
  if (status === "pass") {
    messages.push(
      `doc-claims: PASS — ${counters.claims} claim(s) match their manifests in ${files.length} live document(s) (${surfacesNote}; ${counters.suppressed} suppressed)`,
    );
  } else {
    const hitFiles = new Set(findings.map((finding) => finding.file)).size;
    messages.push(
      `doc-claims: FAIL — ${findings.length} finding(s) in ${hitFiles} file(s) (${surfacesNote}; ${counters.suppressed} suppressed)`,
    );
  }
  return {
    status,
    messages,
    findings,
    warnings,
    claims: counters.claims,
    suppressed: counters.suppressed,
  };
}

function parseArgs(argv) {
  const options = { root: undefined, registryPath: DEFAULT_REGISTRY, walk: false };
  let rootSeen = false;
  let registrySeen = false;
  const flags = new Map([
    ["--root", "root"],
    ["--registry", "registryPath"],
  ]);
  for (let index = 0; index < argv.length; index += 1) {
    const flag = argv[index];
    if (flag === "--walk") {
      options.walk = true;
      continue;
    }
    const key = flags.get(flag);
    if (!key) {
      throw new GateError(
        `unknown argument ${JSON.stringify(flag)} (usage: check.mjs [--root <dir>] [--registry <file>] [--walk])`,
      );
    }
    const value = argv[index + 1];
    if (value === undefined || value.startsWith("--")) {
      throw new GateError(`${flag} needs a value`);
    }
    options[key] = value;
    if (key === "root") rootSeen = true;
    if (key === "registryPath") registrySeen = true;
    index += 1;
  }
  // Pass 8, F5: --root without --registry would scan <dir> against THIS
  // repo's registry (DEFAULT_REGISTRY is anchored next to the script, not in
  // <dir>) — on a foreign tree that happens to contain the same paths, this
  // repo's exemptions would apply silently. Refuse it; the usage line
  // declares the anchor.
  if (rootSeen && !registrySeen) {
    throw new GateError(
      "--root without --registry would scan that tree against this repo's registry (anchored next to the script, not in <dir>) — pass --registry explicitly (usage: check.mjs [--root <dir>] [--registry <file>] [--walk])",
    );
  }
  return options;
}

function main() {
  let result;
  try {
    result = check(parseArgs(process.argv.slice(2)));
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
  for (const message of result.messages) console.log(message);
  process.exit(result.status === "pass" ? 0 : 1);
}

/**
 * Direct-execution guard. `import.meta.url` is the REALPATH of this module;
 * `process.argv[1]` is whatever path invoked it — on a machine where the
 * invocation path crosses a symlink (/tmp is one on macOS), comparing the two
 * as-is never matches and the CLI silently no-ops (a fail-open).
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

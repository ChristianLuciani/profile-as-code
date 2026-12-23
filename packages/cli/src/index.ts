#!/usr/bin/env node
/**
 * pasco — the profile-as-code CLI. Full command reference: packages/cli/README.md
 * (refine/check are partial and each one says what still owns the
 * rest).
 *
 * Consumes @profile-as-code/core (load/driftCheck/geoCheck/compile); never
 * re-implements them. Exit codes: 0 ok · 1 schema/workspace failure, an unmet
 * `.pascorc` engine requirement (validate · build · export profile · preview), or a data
 * finding that blocks the command (edit · audit · entity · export ai-policy ·
 * a malformed export profile --now) · 2 usage.
 * Human output EN by default (D8/§11); `--json` machine-readable on every
 * command that reports data.
 */

import { parseArgs } from "node:util";
import { PROFILE_SCHEMA_VERSION } from "@profile-as-code/core";
import { runAchievements } from "./commands/achievements.js";
import { runAudit } from "./commands/audit.js";
import { runBuild } from "./commands/build.js";
import { runCheck } from "./commands/check.js";
import { runCiteCheck } from "./commands/cite-check.js";
import { runContract } from "./commands/contract.js";
import { runDiff } from "./commands/diff.js";
import { runDiscover } from "./commands/discover.js";
import { runDoctor } from "./commands/doctor.js";
import { runEdit } from "./commands/edit.js";
import { runEntity } from "./commands/entity.js";
import { runAiPolicyCheck, runAiPolicyExport, runAiPolicyFileCheck } from "./commands/export.js";
import { resolveNow, runExportProfile } from "./commands/export-profile.js";
import { runInit } from "./commands/init.js";
import { runLog } from "./commands/log.js";
import { runMigrate } from "./commands/migrate.js";
import { runPost } from "./commands/post.js";
import { runPresence, runReleasePlan } from "./commands/presence.js";
import { runPreview } from "./commands/preview.js";
import { runRefine } from "./commands/refine.js";
import { runSkillsExport } from "./commands/skills-export.js";
import { runStatus } from "./commands/status.js";
import { runSync } from "./commands/sync.js";
import { runValidate } from "./commands/validate.js";
import type { EditListBlock } from "./contract.js";
import {
  parseEditAddress,
  parseEditListBlock,
  parseFlavor,
  parseLang,
  UsageError,
} from "./contract.js";
import { evaluateContractFloor } from "./contract-history.js";
import { parseCreateRoot, SEEDABLE_ROOTS, type SeedableRoot } from "./edit-seed.js";
import type { EngineConfigSource } from "./engine-gate.js";
import { engineGateError, evaluateEngineRequirements } from "./engine-gate.js";
import { EXIT } from "./exit.js";
import { httpFetchText } from "./fetch-http.js";
import { report, setJsonMode } from "./output.js";
import { CLI_VERSION } from "./version.js";
import {
  ConfigError,
  defaultsLang,
  readEnginePascorcSources,
  readWorkspacePascorc,
  resolveWorkspace,
  WORKSPACE_NAME,
} from "./workspace.js";

/** One home for the installed version (#434): `version.ts`, shared with `init`. */
const VERSION = CLI_VERSION;

const GLOBAL_HELP = `pasco — profile-as-code CLI v${VERSION}

The cycle:
  pasco init <dir>        scaffold a workspace (facts/, README.md, .pascorc, AGENTS.md);
                          two flavors: person (default, an individual) and brand
                          (an organisation, handle matrix + github-org) — --flavor brand
  edit facts/*.yaml       the single source of truth — edit these, not profiles/
  pasco validate          schema + drift + geo (warnings)
  pasco build [platform]  write the per-platform artifacts
  pasco check [platform]  the artifact vs the SSOT — runs LAST, after build
  pasco status            is the artifact in sync?

Each command's tag says where it sits in the cycle: [write] · [read] · [check]. The
tag is about the RECORD (facts/ and the rendered profiles/ output): preview and
export profile write only the engine's local .pasco/ state (preview's page, the D28
egress audit line), so they stay [read]; build is [write] because it owns profiles/.
The rules behind it (fact-present, build's order, char caps): README.md in the installed package.

Commands:
  init [dir]                    [write] Scaffold a ${WORKSPACE_NAME} workspace (facts/, README.md, .pascorc)
  validate [--json]             [check] Schema (FAIL, exit 1) + drift/geo (WARN, exit 0) — D12
  doctor [--json]               [check] Engine · schema · workspace on one line (SPEC §7.6, #348):
                                installed version, the profile contract it validates,
                                and whether the workspace loads; also reports the
                                .pascorc engine requirement (unmet ⇒ exit 1)
          [--contract-delta]    what the schema minors BETWEEN the workspace contract
                                floor and the installed one added, what it buys, and
                                the rows still missing visibility (migration)
  contract [<dot.path>] [--json] [read] The contract on screen, offline (D19, #568): per root
                                property — type · required/optional · flavor applicability ·
                                enum values · limits · one minimal valid example — derived
                                from the schema, never hand-written. <dot.path> scopes to a
                                field or subtree (identity.links, identity.definition); an
                                unknown path is usage (exit 2) and names the nearest path
  migrate [--json]              [write] Schema v2.0 (D27): write \`visibility: public\` on rows that
                                predate the private default; idempotent, comments and layout preserved
          [--facts-dir]         also rename the legacy content/ directory to facts/ (D30)
  build [platform] [--lang]     [write] Deterministic base texts per platform+lang
  preview [--out <dir>]         [read]  ONE self-contained HTML page of the rendered surfaces
          [--no-open] [--lang <l>]  (inline CSS, no JS, no external asset) written to
                                <workspace>/.pasco/preview and opened locally; --out writes
                                elsewhere and never opens (the CI-artifact transport). Warns when
                                the destination sits in a repo without an ignore entry.
                                Not a publication
  edit <contract-path>          [write] Resolve one contract field; --set writes it (comment-preserving,
          [--set <text> [--check]]  validated, atomic) and --set --check previews the published lines
  edit --list [<block>]         [read]  Every addressable contract path of the workspace, one per line
  diff [--json]                 [read]  Changes since the last release tag (git-based → CHANGELOG hint)
  refine <platform> [--lang]    [write] PARTIAL: emit agent task template; --choose <id> records the
          [--variants N]        chosen variant in facts/active.yaml (agent-driven, D11/D13;
                                full variant flow M3)
  check [platform]              [check] Executes offline rules: brand handle matrix (M6/§17,
                                brand flavor), registry checks (M7/§18.8) and
                                media-transport rules (M8/§18.6) and max-chars/min-chars
                                over headlines/bios (offline, #240) and fact-present
                                (the built surface's facts vs the SSOT, #283);
                                remaining rows M3/M4
  audit [--json] [--public]     [check] Offline diagnostic projection: findings only (no score,
                                no prioritisation) in three fixed classes — dangling-ref,
                                contradiction, unsourced-claim; stricter than
                                validate/check on those classes; exit 1 iff any FAIL;
                                --public audits the D27 publishable view
  discover <url>... [--json]    [read]  Provisional profile from public surfaces: reads each
          [--observations <file>]
                                surface's schema.org Person/Organization JSON-LD + links
                                (a GitHub profile has no such node), writes nothing and
                                marks every fact unattested; reports the audit classes
                                (dangling-ref · contradiction · unsourced-claim). A
                                surface the machine cannot read gets a hand-read row
                                via --observations (YAML: surface, field, value, url,
                                retrieved_at) — no request, same audit
  entity [--json] [--jsonld]    [read]  The schema.org entity projection: facts, @id, sameAs,
          [--out <file> [--force]] [--bare] [--lang <l>]
                                readiness gaps and the FAQPage node as JSON, or the
                                paste-ready JSON-LD blocks (entity + FAQPage when faq[]
                                is declared) for surfaces the engine does not render.
                                Exit 1 when @id is absent (no declared home)
  cite-check [<answers.ndjson>] [check] Match the workspace's entity against saved answer-engine
          [--json]              answers (NDJSON; stdin when no path). Offline, no model,
                                no clock: per answer it reports cited · confidence · spans
                                · reasons, never a rate; exit 2 on malformed NDJSON
  post <subcommand>             [write] MVP (week-1 experiment): seed → task bundle → choose →
                                check → optional Postiz draft payload. No LLM call.
                                Subcommands: seed · task · choose · check · export · import · list
  status [platform] [--verify]  [read]  Per-entry deploy report — origin · surfaces · in-sync/stale/never
                                 + certification (D18/§19.5); --verify runs the opt-in C1
                                 live check (the engine's ONE network path, §19.5)
  presence [--json]             [read]  The presence board (D23/§22): every surface a release
                                has addressed, at its newest release, with the
                                ledger-derived state (in-sync/stale/never)
  release plan [id] [--json]    [read]  One release's ordered fan-out (repo-meta → profile →
                                distribution), each surface's state and the per-kind
                                factual spine; the copy lives in the shipped skills
  log --statement <text>        [write] Capture ONE achievement (D25/§23.6): --kind and --basis
      --kind metric|milestone            are required; --visibility defaults to private (D27); on
      --basis <basis>                    a metric only --unit is required (target-only = a planned
                                         goal, value-only = a measurement); --date is optional and
                                         absent means undated (no clock is read)
  achievements [--targets]      [read]  The career impact log (D24/§23): every row's DERIVED
          [--since <date>]        status (planned · measured · achieved · partial), the
          [--until <date>]        formatted metric and how the result is known (basis);
          [--json]                --targets prints only the planned goals; --since/--until
                                  filter date with inclusive bounds and declare undated rows
  export ai-policy              [write] Write the AI-policy artifacts (SPEC §7.3, M9): robots.txt
          [--out <dir> | --check] (two named groups — listed retrieval crawlers allowed, listed
          [--lang <l>]           training crawlers disallowed, no wildcard) + llms.txt (the
          [--file <robots.txt>]  workspace index) + AI-POLICY.md, into <dir>; --check (exit 1)
                                 fails an unsourced, stale or incomplete entry; --check --file
                                 verifies a committed robots.txt against the registry's
                                 agent↔group map — offline, no workspace
  export profile [--json]       [read]  The normalized profile for programmatic consumers (SPEC §7.5,
          [--now <iso8601>]     #348): { schemaVersion, engine, source: { commit, generatedAt },
                                profile } — every root the workspace declares, plus every list
                                root defaulted to [], from the same load() the other commands
                                use. No clock enters the payload: generatedAt is null
                                unless --now pins it (the egress audit timestamp goes to
                                .pasco/egress/, never into the payload). Offline;
                                byte-identical across runs
  skills:export <dir>           [write] Copy the skill channels this package ships into <dir>
          [--force] [--list]     (--force overlays; --list shows them); no harness paths
  sync [--to-yaml] [--to-toml]  [write] Dual-format fact registration: humans may edit
          [--watch] [--overwrite | -f]  fact files as TOML while the engine keeps
          [--json]                reading YAML (load() also reads .toml directly; across
                                  formats YAML wins a root clash, the same format twice
                                  is a hard error). --watch auto-syncs both ways

Common flags (after the command):
  --workspace <path>  Workspace path (resolution: --workspace > .pascorc > cwd, D14)
  --json              Machine-readable output
  --help, -h          Command help

Exit codes: 0 ok · 1 schema/workspace failure, a .pascorc engine requirement that
the installed CLI does not meet (validate · build · export profile · preview), an
egress refusal (build · export profile · post export without the matching
--confirm, D28/SPEC §7.11), or a data finding that blocks the
command (edit: the address is not one row or the edit does not change the
published artifact; audit: at least one FAIL finding; entity: no canonical @id;
export ai-policy: an unsourced or stale UA list, a robots.txt whose agent↔group
map disagrees with the registry (--file), or a refused write;
cite-check: the input file cannot be read; log: an id collision, an integrity
failure, or a file the append cannot preserve; sync: a missing facts dir or
conversion errors) · 2 usage error (cite-check:
malformed NDJSON, never a silent skip; contract: an unknown dot path — the
nearest existing path is named; log/achievements: an invalid input or a
range whose since is after its until; sync: no direction flag
(--to-yaml/--to-toml/--watch)). Drift warnings exit 0 (D12: facts warn,
schema fails).

pasco is free (MIT). Consider a tip ;)
  https://ko-fi.com/christianluciani · https://github.com/sponsors/ChristianLuciani

See README.md in the installed package, or
https://github.com/ChristianLuciani/profile-as-code for details.
`;

interface FlagOptions {
  workspace?: string;
  json?: boolean;
  help?: boolean;
  lang?: string;
  variants?: string;
  choose?: string;
  flavor?: string;
  mark?: string;
  set?: string;
  check?: boolean;
  at?: string;
  "write-checklist"?: boolean;
  "contract-delta"?: boolean;
  completeness?: boolean;
  selection?: boolean;
  view?: string;
  verify?: boolean;
  targets?: boolean;
  channel?: string;
  variant?: string;
  text?: string;
  target?: string;
  out?: string;
  file?: string;
  type?: string;
  date?: string;
  format?: string;
  from?: string;
  list?: boolean;
  create?: string;
  force?: boolean;
  jsonld?: boolean;
  bare?: boolean;
  now?: string;
  /** D27 (§7.5): `export profile` view selector + `audit --public`. */
  all?: boolean;
  public?: boolean;
  /** D28/§7.11: the egress receipt — the operator's echo of the manifest digest. */
  confirm?: string;
  "no-open"?: boolean;
  "allow-host"?: string;
  observations?: string;
  // `pasco log` (#496) — the capture path's flags.
  statement?: string;
  kind?: string;
  basis?: string;
  unit?: string;
  value?: string;
  baseline?: string;
  direction?: string;
  ref?: string | string[];
  source?: string;
  artifactId?: string;
  credentialId?: string;
  visibility?: string;
  id?: string;
  // `pasco achievements --since/--until` (#497).
  since?: string;
  until?: string;
  // D30: `pasco migrate --facts-dir` — the opt-in content/ → facts/ rename.
  "facts-dir"?: boolean;
  // `pasco sync` command flags
  "to-yaml"?: boolean;
  "to-toml"?: boolean;
  watch?: boolean;
  overwrite?: boolean;
  f?: boolean;
}

function parseCommandFlags(
  args: string[],
  extra: Record<string, { type: "string" | "boolean"; multiple?: boolean }> = {},
): {
  flags: FlagOptions;
  positionals: string[];
} {
  let values: FlagOptions;
  let positionals: string[];
  try {
    const parsed = parseArgs({
      args,
      options: {
        workspace: { type: "string" },
        json: { type: "boolean" },
        help: { type: "boolean", short: "h" },
        ...extra,
      },
      allowPositionals: true,
      strict: true,
    });
    values = parsed.values as FlagOptions;
    positionals = parsed.positionals;
  } catch (err) {
    // strict:true throws on unknown options / bad values → usage error (exit 2)
    throw new UsageError((err as Error).message);
  }
  return { flags: values, positionals };
}

const COMMAND_HELP: Record<string, string> = {
  migrate: `pasco migrate [--workspace <path>] [--json] [--facts-dir]
Schema v2.0 (D27, issue #498): since v2.0 an entry that omits visibility is
PRIVATE. This command writes \`visibility: public\` on every credentials,
artifacts, projects and experience row that lacks the field, so an existing
workspace keeps publishing exactly what it published before. A row that already
declares any visibility value is left alone, so a second run is a no-op.
achievements keeps visibility REQUIRED (pasco log writes private) and is never
touched. The write is a source splice: comments, alignment and every existing
byte survive; the whole migrated facts/ is validated by load() before the
atomic replace. On success with rows migrated it also writes contract "2.0"
into the workspace .pascorc (creating it if absent), so new rows stay private.
\`pasco doctor --contract-delta\` reports the rows still missing the field.
--facts-dir (D30): rename the legacy content/ directory to facts/ first. The
engine reads both names (facts/ preferred), so this step is optional and
idempotent; a workspace with BOTH directories is refused as ambiguous.
Exit 0 migrated or already current - 1 a load/write failure, or a
>=2.0/INVALID contract floor while rows would be rewritten (nothing written)
- 2 usage.`,
  discover: `pasco discover <url>... [--json] [--allow-host <hosts>] [--observations <file>]
Read public surfaces and build a PROVISIONAL profile so the audit's checks can
run for a prospect who has no workspace. Every populated fact carries its
source (surface, URL, retrieval time) and attested:false; fields that could not
be discovered are listed as absent, never defaulted. Facts come only from the
surfaces' schema.org JSON-LD and their links - never prose mining. A surface
QUALIFIES only when it declares a schema.org Person or Organization node: a
GitHub profile carries none, and neither does a product/application page
(SoftwareApplication), so point discover at a personal site or page that does.
An unsourced quantitative sentence is reported only when it is ABOUT the entity
(it names it or its handle, or is first-person) - a badge counter or a nameless
footer is not a claim about the person. Identical sentences are reported once.
A surface the machine cannot read (a wall: http-999/403; no Person node) is a
job for a human: --observations takes a YAML sequence of rows the operator read
by hand, each with surface, field (name | link | experience), value, url and
retrieved_at. Those rows make NO request - their URL is a provenance label - and
they enter the same provisional profile, so the same classes run over them.
Two surfaces that declare different names, or experience rows that disagree,
are reported as a contradiction; what the machine-read surfaces cannot supply
(a page text for unsourced-claim) is simply not part of a manual row.
Requests are sequential, never retried, credential-free and confined to a
closed host allowlist: the platform hosts the engine ships, plus --allow-host
(comma-separated). A URL outside it is reported as
host-not-allowed with NO request made. Nothing is written: no facts/, no
ledger, no artifact.
  --json        machine-readable report: surfaces (with via: fetch|manual),
                unchecked URLs, the provisional profile, its per-fact provenance
                and the findings
  --allow-host  extra hostnames the operator declares, comma-separated
  --observations  YAML rows read by hand (no request made); refused with the row
                number when a row is malformed
Exit 1 iff a FAIL finding exists (dangling-ref or contradiction).`,
  init: `pasco init [dir] [--flavor person|brand] [--lang <l>]
Scaffold a ${WORKSPACE_NAME} workspace skeleton (SPEC §9): facts/identity.yaml,
README.md, AGENTS.md, .pascorc. Minimal but pasco validate-clean. Refuses to overwrite.
  --flavor person|brand   workspace flavor (D15/§17); brand scaffolds the org
                          identity variant + socialHandles/newsletter/podcast/
                          press/audiences blocks. Default: person.
  --lang <l>              the default language written to .pascorc defaults.lang
                          at birth (en | es | fr; default: en) — announced on
                          success, never silent; override later in .pascorc or
                          per command with --lang
  dir   target directory (default: current directory)`,
  validate: `pasco validate [--json] [--workspace <path>]
Load + validate the workspace (D12): schema violations FAIL (exit 1); drift and
GEO are warnings (exit 0). See
https://github.com/ChristianLuciani/profile-as-code/blob/main/schema/README.md
"Validation semantics".
A .pascorc "engine" requirement is enforced BEFORE the load: an installed engine
older than the declared minimum fails with the installed version, the required
version and the upgrade command (SPEC §7.6).`,
  contract: `pasco contract [<dot.path>] [--json]
The contract on screen, offline (SPEC §7, issue #568, epic #562): what the
CLI's own contract says, with no network and no workspace read. Derived from
the profile schema (D3) — never a hand-written table; a parity test fails
when the projection and the schema disagree.

Bare pasco contract prints one row per root property:
  type · required/optional · flavor applicability · enum values (when an
  enum) · limits (minLength/maxLength/minItems/maxItems/pattern/format) ·
  one minimal valid example — valid against the full load gate (the schema
  layer plus the engine's post-Zod checkers), so a row copied into a
  workspace passes pasco validate; deeper scoped examples are
  schema-derived fragments (pasco validate on the real workspace remains
  the authority).
The limits block projects exactly those six kinds: numeric
minimum/maximum, minProperties, uniqueItems and limits living inside
oneOf/anyOf alternatives are NOT projected (the example still respects
them) — an all-null limits block means none of the six is declared on
the node, not that the node is unconstrained.

<dot.path> scopes to a field or subtree:
  pasco contract identity.links          the links array + its item fields
  pasco contract identity.links.url      auto-descends through the array items
  pasco contract identity.definition     the langMap + its per-lang value rows
  pasco contract identity.definition.en  a lang key resolves to the value schema
Map keys constrained by propertyNames resolve when the key satisfies the
declared enum or pattern (deployments.identity); a map WITHOUT propertyNames
(active) accepts any key. oneOf/anyOf nodes descend
into their first alternative — the one the example is built from.

Flavor applicability is derived from the schema's own narration: a leading
"vX.Y (additive, brand)" description tag marks a brand-only node, inherited
by its children; JSON Schema has no flavor-conditional, so the tag is the
machine-readable signal.

--json emits the frozen payload inside the standard envelope:
  { schemaVersion: "1", contract, path, node, properties: [{ path, type,
    required, flavors, enum, limits: { minLength, maxLength, minItems,
    maxItems, pattern, format }, example }] }
node is the scoped node itself (null at root); properties are its children
rows. Same data as the text mode, no prose.

Exit: 0 ok · 2 usage — including an unknown path, which names the nearest
existing path (unknown path "identity.link" — did you mean "identity.links"?).
The suggestion searches the enumerated schema paths plus the typed path's
resolving prefixes and their finite enum keys (deployments.identity.github-
readmee → deployments.identity.github-readme); an open map key space (no
propertyNames, or pattern keys) contributes only its resolving prefix.
Offline and deterministic: no network, no clock, no workspace.`,
  doctor: `pasco doctor [--json] [--workspace <path>] [--contract-delta]
Engine · schema · workspace on one line (SPEC §7.6, #348):
  engine    the installed pasco version
  schema    the profile contract version this build validates (from the schema $id)
  workspace the resolved path, whether it loads, and the effective .pascorc
            engine requirement (the strictest declaration in every config the
            resolution consulted · absent when none declares one · met / NOT
            MET / INVALID, with the declaring file and the upgrade command)
It writes nothing, reads no clock and touches no network. Exit: 0 healthy
(workspace loads and any declared engine requirement is met) · 1 unhealthy (the
workspace fails to load, or the requirement is unmet/malformed) · 2 usage. It
reports the same truth the gate enforces; it does not replace the gate.

--contract-delta (#439) adds the answer to "so what changed?": the .pascorc
contract floor the workspace was written against ("contract": "1.16", written at
birth by pasco init) is diffed against the contract this build validates, and
every minor in between is printed with the fields it added and the surface that
reads them. --json carries the rows under "contractDelta". The floor is a
reader, not an enforcement gate: validate/build/preview/export never refuse work
because of it. The one exception is \`pasco migrate\`, which refuses to rewrite an
absent \`visibility\` when the floor is >=2.0 or INVALID (intentional private /
unclassifiable). When the workspace loads, --contract-delta ALSO carries the
"migration" block: the rows still missing visibility, or why none are due. The
flag does not change doctor's exit code: a missing floor prints "no delta" with
the remedy, an equal floor prints "no delta (workspace floor = installed
contract)", and a malformed one prints "contract floor INVALID" without claiming
a pass.`,
  preview: `pasco preview [--out <dir>] [--no-open] [--lang <l>] [--now <iso8601>] [--json] [--workspace <path>]
Render every surface ONCE into a single self-contained HTML file (SPEC §7.9, #282):
inline CSS, no <script>, no external asset, no HTTP server. Open it with a
browser; nothing is published.
  default          <workspace>/.pasco/preview/index.html, then opened in the browser
  --out <dir>      write <dir>/index.html and open nothing (the CI-artifact transport)
  --no-open        write the default location without opening anything
  --lang <l>       the language rendered (default: .pascorc defaults.lang or en)
  --now <iso8601>  pin the "generated <date>" stamp instead of reading the clock
The text per platform is the SAME artifact pasco build writes (active variant
-> renderer -> paste source), and the check state is the same report pasco check
prints. A privacy gate refuses the write (exit 1) when the document would carry
an absolute machine path, a credential, an external asset, active content, or a
source outside the workspace. Media outside the workspace (evidence-root bytes)
is left out of the page and listed (never inlined); a remote image becomes a text note instead of a fetch.`,
  build: `pasco build [platform] [--view <name>] [--lang <l>] [--confirm <sha256:…>] [--json] [--workspace <path>]
Deterministic base texts per platform+lang (compile() slices). No platform =
all platforms. lang defaults to .pascorc defaults.lang or 'en'.
The artifact path carries no lang: one path per surface, so building another
lang OVERWRITES the artifact the previous build wrote (one README per repo on
GitHub; for the paste surfaces, re-build before pasting the other language).
A .pascorc "engine" requirement is enforced before any render (SPEC §7.6).
--view resolves a declared view (D22/§21): its rule may carry the platform, the
lang and the fact selection, so the surface shows a SUBSET of the SSOT. Every
omission is reported as a warning; an addressed key that resolves to nothing is
an error. No selection policy = byte-identical output.
Egress (D28, SPEC §7.11): build writes the deploy artifacts, so a unit that
moved PRIVATE -> PUBLIC since the last recorded egress is a privileged act. The
command then refuses (exit 1), prints the manifest digest and writes nothing;
re-run with --confirm <that digest> to authorize exactly that manifest. Every
egress appends one line to .pasco/egress/audit.log (operation, digest, keyId
null — no keys until S503b — and timestamp). Refusing is not a bypass: a
refused run records nothing, so the next run detects the same transition.`,
  edit: `pasco edit <contract-path> [--set <text> [--check]] [--json] [--workspace <path>]
       pasco edit --list [<block>] [--json] [--workspace <path>]
       pasco edit --create <root> [--check] [--json] [--workspace <path>]
Resolve ONE contract field (epic #247, S1–S5 — read · preview · write · surface impact · cap pre-flight · agent contract):
  positioning.statement.<lang>
  headlines[platform=<p>,lang=<l>].text
  bios[platform=<p>,lang=<l>,length=<len>].text
  identity.definition.<lang>
  faq[id=<slug>,lang=<l>].q | .a
  faq[id=<slug>].source
  identity.links[platform=<p>,label=<l>].url     (read-only; label optional)
--list is the read-only discovery surface (#411): it prints every addressable row
of this workspace, one per line, built by the same constructors resolution uses —
no second grammar. <block> scopes it to positioning | headlines | bios |
identity.definition | identity.links | faq; an unknown block, --set, --check,
--create or an address next to it is usage (exit 2). A link row whose platform
cannot be expressed as a selector is a warning; a label the grammar cannot
express is dropped and the row is listed by its platform when that resolves to
one row (the warning says so). Any address that resolves to more than one row
(a duplicate headline/bio, a repeated faq id, a label-less link sharing its
platform) is a warning too — never printed as a path the command would reject.
It never locates a CST node, takes the edit lock or writes; an empty workspace
prints the header alone (exit 0). --json payload { addresses: [{ address, kind,
readOnly }], warnings }.
--create <root> seeds a root the workspace does NOT declare yet — a DIFFERENT
operation from the splice: the splice never invents bytes and --create never
overwrites one. It writes a schema-valid template (--create faq, or the file form
--create facts/faq.yaml), refuses when the root already exists under any
extension case (idempotent: nothing is written), and runs the same validation
(load()+schema over a temp copy) and cap pre-flight as --set. --check previews
the seed: it validates it and writes nothing. Seedable roots:
${SEEDABLE_ROOTS.join(", ")} (3 placeholder pairs, the schema minimum) — replace every <placeholder> with the owner's own
facts, never invented copy. --json payload { mode, root, file, created, preview,
seed, limits, warnings }.
Without --set it prints the current value. With --set it WRITES the value — a
byte-range splice over the original text (the CST locates, it never
re-serializes), so comments, layout and CRLF survive and the diff is one line;
the result is validated by load()+schema over a temp copy and only then replaces
the file atomically. Block scalars (|, >), multi-line scalars and anchored or
aliased scalars are refused in v1 (they would move the line count or silently
change every alias); re-setting an identical value is a noop (exit 0, nothing
written). Concurrent pasco edit writers on one workspace serialize on
facts/.pasco-edit.lock (a second waits 2 s, then refuses; a crash-left lock is
broken after 30 s). The PREVIEW applies the same addressed-shape checks (scalar
kind, anchor, staleness, a read-only file); a read-only directory or a validation
failure is only detected by the write.
With --set --check it PREVIEWS instead: it renders the surface the way
\`pasco build\` does — active variant (#238) → renderer → shared paste source,
current vs proposed — and prints the artifact lines the edit changes, saying so
(with the reason) when the edit does not reach the artifact. A faq[] value has no
pasco build artifact: its published surface is the FAQPage node of
\`pasco entity --jsonld\` (#360), and --check previews that node's bytes.
identity.definition reaches the entity JSON-LD that github-readme/github-org
embed, so its preview is the artifact's JSON-LD block.
Every run against a resolved, writable address also prints the edited unit's
SURFACE IMPACT from the §19 ledger: each
recorded surface prints stale (the edit changed the hash) or in-sync (it still
matches), and a unit with no record rolls up to never — derived, never stored.
faq[] has no §19 unit, so it prints no surface-impact block (rather than naming a
fabricated one). The block also carries the measured drift count.
A headline/bio value is pre-flighted against the catalog's own max-chars cap (the
workspace's checks.yaml, else the sourced caps shipped with pasco) and prints the
cap, its cited source and tier; over-cap is a WARNING (D12), never a block, and a platform
with no sourced cap reads \`cap unknown\`. identity.definition and faq[].q|.a are
pre-flighted against the contract's own caps (160 / 90 / 320 chars per value,
#288): over one is a schema failure (D12), so the pre-flight warns and the write
is refused by validation.
An active variant (#238) on the addressed platform is NAMED (edit never chooses the
live variant — that is refine --choose).
\`--json\` payload { address, current, proposed, rendered, ok, noop, written,
warnings, stale, state, drift, limit, over, variant, reason } inside the usual
envelope
(command · ok · exitCode);
warnings carries a non-blocking finding the write proceeded through.
Exit: 0 a read / written / noop / the preview changes the artifact / the seed was
written (or previewed) · 1 the address did not resolve to exactly one row, the
target is read-only or changed under the command (stale — nothing was written),
--create found the root already present (nothing was written), the validation
refused the result, or (preview) the artifact does not change · 2 usage
(malformed address, unknown platform or language, read-only field, block or
multi-line scalar, anchored/aliased scalar, a value with a line break, an empty
--set, --check without --set, --create with no seedable root or next to --set /
--list / an address).`,
  diff: `pasco diff [--json] [--workspace <path>]
Git-based: what changed since the last tag matching release-* (.pascorc
diff.tagPattern) — commits + changed content files → CHANGELOG hint.`,
  refine: `pasco refine <platform> [--lang <l>] [--variants N] [--choose <variantId>] [--json] [--workspace <path>]
PARTIAL (agent-driven, D11/D13): without --choose, emits the task template the
executing agent works from. With --choose, records the chosen variant in
facts/active.yaml. No LLM call, no hub. Full variant flow: M3.`,
  check: `pasco check [platform] [--json] [--workspace <path>]
Executes the offline rules that exist today: the brand handle matrix (brand
flavor, D15/§17), registry checks (M7/§18.8) and media-transport rules
(M8/§18.6), max-chars/min-chars over the headline/bio rows that exist
(offline, #240; optional surface selector), and fact-present (#283) — only for
the surfaces whose catalog declares it (facts/checks.yaml + the shipped
skills/<platform>/checks.yaml): the artifact pasco build last wrote and the
SSOT render are compared in BOTH directions (a URL/date/number either side
carries and the other does not, a URL the surface adds, prose no token
explains), else WARN (D12). A declared surface with no artifact reports the
rule as not run, never OK; declared: [] says no catalog declares the premise.
Advisory rules also run here, WARN-only (D12): \`text/same-across-platforms\`
(a byte-identical headline, or a bio in the same length band, on two
different platforms), \`check/link-platform-icon\` (a links[] platform with no
registry icon) and \`check/narrative-coverage\` (a claimed handle whose
targeted platform declares no bio or headline to paste).
Remaining rows in facts/checks.yaml ship with the skills checks.yaml union
(M3) and the full pasco check (M4).`,
  audit: `pasco audit [--json] [--public] [--workspace <path>]
The offline diagnostic projection over the identity (SPEC §7.1, issue #283):
findings only — no score, no prioritisation, no branding (those belong to the
consuming layer). Three fixed classes, each with a fixed severity:
  dangling-ref     a pointer that does not resolve in the current view   FAIL
  contradiction    two surfaces assert incompatible values for one datum  FAIL
  unsourced-claim  a quantitative claim with no evidence                 WARN
It is deliberately STRICTER than validate/check on these classes: D12 governs
validity (facts warn), the audit's contract is publishability, so a drift fact
in a FAIL class exits 1 here and 0 there (declared in SPEC §7.1). Two inputs are
declared no-class rules and are NOT findings: drift/url-not-in-identity (the
URL resolves — canonicalization, which validate warns about) and geoCheck's
coverage codes.
D27: the default view is the SSOT — a private row is part of the LOCAL
diagnostic. --public restricts the audit to the publishable view (the D27 public
projection): driftCheck and geoCheck compose over that projection, so a private
row never becomes a public finding and a finding that only a private row could
raise disappears.
Composes load (schema), driftCheck with validate's #238 variant-store
reconciliation, geoCheck (the faq-coverage premise gate only), the
completeness evidence premise, the achievements evidence posture (a public
measured/attested row with no pointer is unsourced-claim, SPEC §23.3) and
fact-present (the built surface's facts vs the SSOT render, symmetric; it runs
only where the catalog declares it).
Touches no network, and no finding derives from facts/deployments.yaml.
--json emits { schemaVersion: "2", view: "all" | "public", scope: { catalog, declared, checked, notRun, notBuildable },
findings: [ { class, severity, path, detail } ] }. view names the visibility
scope the findings were computed over; scope is the artifact side:
catalog = shipped | not-shipped (a package without its skills tree cannot declare
anything, and says so); notBuildable = the notRun subset the build can never
produce (no body or renderer), so "run pasco build" would be false; declared =
targeted surfaces whose catalog
declares fact-present (workspace checks + the shipped skills checks.yaml),
checked = declared surfaces compared, notRun = declared but no artifact —
declared: [] or checked: [] means nothing was measured, never "clean". path is a factRef (row id in place
of the index when the grammar block declares one) or the artifact path for a
surface finding. Exit: 0 no FAIL finding (WARN-only included) · 1 at least one
FAIL, or a schema/load failure · 2 usage error.`,
  entity: `pasco entity [--json | --jsonld [--out <file> [--force]] [--bare]] [--lang <l>] [--workspace <path>]
The entity projection for a surface this engine does not render (SPEC §7.2, #287):
the schema.org entity the renderers embed, exposed as an artifact.
  --json     the frozen view { schemaVersion: "1", lang, entity: { id, type, name, sameAs,
             email }, gaps: [{ code, detail }], jsonld: null, faqJsonLd }. entity.id
             is null when no link declares role: identity — the engine never invents
             an @id. gaps are the structured-data geoCheck codes that scored below 1,
             verbatim. faqJsonLd is the FAQPage node when faq[] is declared, else null.
  --jsonld   the SAME assembler output the renderers embed (the engine's single
             assembler, one home — never a second emitter), serialized as paste-ready
             <script type="application/ld+json"> block(s): the entity block, plus the
             FAQPage block when faq[] is declared (never an empty FAQPage, no invented
             @id; faq[].source travels as acceptedAnswer.citation).
    --bare   emit raw JSON instead of the <script> blocks: the entity object when it
             is the only node, otherwise a JSON array of the emitted nodes in order.
    --out <file>  write the block(s) to <file> instead of stdout; an existing file
                  is refused (nothing is truncated) unless --force is passed.
  --lang <l> the assembler language for BOTH modes (default: .pascorc
             defaults.lang, else 'en'). The readiness gaps are measured in it.
Exit: 0 when @id is present · 1 when it is absent (the entity has no declared home;
the JSON-LD is still emitted, without @id) · 2 usage error. Offline and
deterministic: no network, no clock, no AI.`,
  "cite-check": `pasco cite-check [<answers.ndjson>] [--json] [--workspace <path>]
Match the workspace's declared entity against SAVED answer-engine answers
(SPEC §7.4, issue #291). The input is the runner's NDJSON, one object per line
— the engine produces none of it:
  { "engine": "chatgpt", "askedAt": "<iso>", "question": "…", "answer": "…",
    "citations": [ { "url": "https://…", "title": "…" } ] }
"answer" and "citations" are required; "citations": [] declares "no sources".
Read from the path, or from stdin when no path is given (or "-"). Blank lines
are ignored; ANY other malformed line aborts the read with the 1-based line and
the field — never a silent skip.
The match ladder is fixed (SPEC §7.4), one rung per kind:
  citation-url  a citation of the entity's own page or a sameAs target:   HIGH
                host equal/subdomain, and — when the declared URL carries a
                path — that path or a descendant (a declared root URL claims
                the whole host, so github.com/<you> != github.com/someone)
  exact-name    the full name, word-bounded, case/accent-normalized         HIGH
  alias         identity.orgName                                           MEDIUM
  handle        a declared handle (identity.handle, claimed socialHandles)  MEDIUM
  partial       any contiguous multi-token prefix (>= 2 tokens, shorter
                than the name); a term a higher rung already claims is
                not repeated                                                     LOW
Matching is accent-insensitive (Domínguez = Dominguez) and word-bounded, so
"pasco" does not match inside "pascoño". confidence "low" is NEVER a citation
in a downstream report; the engine may say cited: true with low, and the
consumer must refuse it.
It refuses to guess: a one-word name whose sentence has no declared
disambiguator (ambiguous-term:<term> + no-qualifier; the longer capitalised
reading the text carries is then quoted as competing:<phrase>), a mention after
a contrast marker (contrast-context) and a term contained in a longer declared
term (longer-name:<term>) are all quoted in reasons[] as NOT citations. A
declared qualifier or an adjacent capital never disqualifies a hit by itself. A
citation URL the parser rejects (a missing scheme is the common case) is named as
url-invalid:<url>: never repaired, never dropped — a dropped citation would read
as a clean "not cited" and change the rate.
--json emits the frozen contract { schemaVersion: "1", entity: { name, aliases,
handles, partials, hosts }, answers: [ { line, engine, askedAt, question, cited,
confidence, spans, reasons } ] } inside the usual envelope — one row per input
line, in input order, NEVER aggregated (no rate, no score, no total).
Exit: 0 a successful read, whatever the matches (a non-citation is data) ·
1 the workspace cannot load, or the input path cannot be read · 2 usage, or
malformed NDJSON. Offline and deterministic: no network, no model, no clock.`,
  export: `pasco export ai-policy [--out <dir> | --check [--file <robots.txt>]] [--lang <l>]
                      [--json] [--workspace <path>]
pasco export profile [--json] [--now <iso8601>] [--public | --all] [--confirm <sha256:…>] [--workspace <path>]

--- export ai-policy -----------------------------------------------------------------
The §12 M9 stance as an artifact. Two modes, deliberately separate (one
writes, one verifies):
  --out <dir>   write robots.txt + llms.txt + AI-POLICY.md into <dir>.
                robots.txt carries TWO named groups and NO wildcard: the crawlers
                listed under ai-retrieval are allowed (Allow: /) and the ones
                listed under ai-training are disallowed (Disallow: /), each
                User-agent line commented with its registry entry, operator,
                source and date. The list is EXPLICIT: a crawler that is not
                listed is not restricted by the file — that limit is declared in
                the file and in AI-POLICY.md, never papered over with a wildcard
                that would also block the search engines it does not name.
                llms.txt is the workspace index — name, definition, canonical
                identity URL, faq[] and publications[] — and the builder ASSERTS
                that every document it claims to index appears in the text.
                AI-POLICY.md is the statement a client can be sent: what is
                allowed, what is blocked, who can change it, the date, quoting
                the M9 floor verbatim.
                An existing file is replaced only when pasco generated it; any
                other is refused unless --force is passed.
  --check       validate the list and write nothing: exit 1 when an entry has no
                source or no operator, a malformed as_of, an as_of older than
                180 days or in the future, a duplicate token (case-insensitive,
                RFC 9309), when either group would be empty, or when
                ai.policy.as_of itself is malformed, stale, future-dated or older
                than the newest crawler row it seals.
                --check reads no workspace (the list is registry data).
                --check --file <robots.txt> verifies a COMMITTED file instead of
                the list: parses it by group (RFC 9309 §2.2) and compares the
                agent↔group map with ai-retrieval / ai-training, one finding per
                crawler that is absent from every group, present in two groups
                (RFC merges them, so the posture is no longer one family's) or
                whose EFFECTIVE access to "/" contradicts its family (RFC: no
                matching rule means allowed, so an unrestricted retrieval
                crawler is right and an unrestricted training crawler is not);
                plus a \`User-agent: *\` group and any rule no group owns. This is
                what catches the two lists SWAPPED — a structurally valid file
                that states the exact opposite policy. It loads no workspace, no
                network and no clock: the same file yields the same findings on
                any day, which is what a consumer's CI gate needs.
The crawler list is derived, never hardcoded here: it is projected from the
\`ai:\` block of the platform registry by \`pnpm gen:platforms\`.
--lang        the language of the llms.txt text (default: .pascorc defaults.lang,
              else 'en').
Exit: 0 ok · 1 a --check problem (including a --file finding or a --file that
cannot be read), a schema/load failure or a write failure ·
2 usage (no ai-policy subcommand, --out with --check, --file without --check,
--force without --out).
Offline; --out reads no clock and two runs produce byte-identical files, and
--check --file reads no clock either.

--- export profile ------------------------------------------------------------------
The normalized profile for programmatic consumers (SPEC §7.5, #348; v2/D27 by
#498). One payload, the same for a script, a site build or a service:
  { schemaVersion, engine, source: { commit, generatedAt }, scope, profile }
  --json        emit the payload inside the standard envelope (command · ok ·
                exitCode · data). Human mode prints a summary of the same object.
  --public      the D27 public projection — the DEFAULT (same bytes when named).
  --all         the full SSOT, the pre-D27 payload, for backup and consumers
                that apply their own filter. Mutually exclusive with --public.
  --now <iso>   pin source.generatedAt to this ISO 8601 date-time, verbatim, after a
                real-calendar check (2026-02-31 and T24:00:00 are refused). Without
                it no clock enters the PAYLOAD: generatedAt is null, so two runs
                over one workspace produce byte-identical output. The one clock read
                on this path is the egress audit timestamp (below), written to
                .pasco/egress/ and never into the payload.
  --confirm <sha256:…>
                the D28 egress receipt (SPEC §7.11). --all is privileged on every
                run and a private -> public transition is privileged whenever the
                last recorded egress did not see the unit as public: without the
                matching digest the command refuses (exit 1), prints the manifest
                digest and writes nothing. The digest covers the disclosed profile
                view ({version, scope, profile} — the public projection, or the SSOT
                for --all), not the envelope (schemaVersion/engine/source): a commit
                that moves no data keeps it valid.
                Every egress appends one line to .pasco/egress/audit.log
                (operation, digest, keyId null until S503b, timestamp).

scope is "public" or "all" and names which view profile is. schemaVersion "2" is
the frozen contract version: a consumer refuses a version it does not know.
The default/--public profile is core's publicProjection(): every root the
workspace DECLARES, plus every LIST root defaulted to [] (never absent), with
every private/unlisted entry removed from credentials, artifacts, projects,
experience and achievements, and deployments/releases records that address only
those units dropped with them. --all returns exactly what load() returns —
schema-validated and normalized, unfiltered. An optional object root (newsletter,
podcast, audiences, active) appears only when declared, because the contract has
no valid empty value for it. It is NOT a platform slice: compile(profile,
platform) produces that other object, and this command never calls it.
artifactRefs stay ids (a consumer joins them to profile.artifacts[] by id; load()
already refuses a dangling ref), publications[].url is exactly as declared.
source.commit is the workspace's git HEAD; null means the workspace is not inside
a git repository.
Exit: 0 ok · 1 the workspace fails to load (schema/ledger/registry — D12), --now
is malformed, or the D28 egress gate refused the manifest (--all, or a private ->
public transition, without the matching --confirm) · 2 usage (unknown export
subcommand, --all with --public, --confirm on ai-policy, --out/--check/--force/--lang).
Offline and deterministic: no network, and no clock enters the payload (--now pins
generatedAt; the egress audit timestamp of SPEC §7.11 goes to .pasco/egress/ and
never into the payload).`,
  "skills:export": `pasco skills:export <dir> [--force] [--json]
pasco skills:export --list [--json]
Copies the skill channels this package ships (SPEC §16) into a directory you
name. --list shows them; an existing non-empty directory needs --force (files are
overlaid, nothing is deleted). No harness-specific destination is invented.`,
  sync: `pasco sync (--to-yaml | --to-toml | --watch) [--overwrite | -f] [--json] [--workspace <path>]
Synchronize TOML and YAML fact files. Enables human-friendly TOML editing
while maintaining YAML compatibility with the engine.

Options:
  --to-yaml    Convert TOML files to YAML
  --to-toml    Convert YAML files to TOML
  --watch      Watch for changes and sync automatically (implies both --to-yaml and --to-toml)
  --overwrite, -f  Overwrite existing files in a one-shot sync (default: skip if
                   file exists). With both --to-yaml and --to-toml, a pair
                   already in sync is skipped; a pair whose two sides differ is
                   reported as a conflict and neither file is overwritten.
                   --watch never overwrites on start, it only mirrors each edit
                   to the counterpart
  --json       Machine-readable output

Examples:
  pasco sync --to-yaml           # Convert all TOML files to YAML
  pasco sync --to-toml           # Convert all YAML files to TOML
  pasco sync --watch             # Auto-sync on changes
  pasco sync --to-yaml --overwrite  # Force overwrite existing YAML files

Note: When using --watch, both TOML and YAML files are kept in sync.
In --watch, conversion errors are reported per event and the watcher keeps
running; on Ctrl-C the exit code is 1 if any sync batch failed, else 0.
TOML files are recommended for human editing (less indentation errors).`,
  post: `pasco post <seed|task|choose|check|export|import|list> [...] [--json] [--confirm <sha256:…>] [--workspace <path>]
MVP (week-1 experiment): a post is a PROJECTION of a seed, not an identity fact.
Two seed formats (#266): short (distribution) and longform (the essay/newsletter).
Short rules ship for: linkedin, x
Long-form rules ship for: devto, ghost, hashnode, listmonk, medium, substack, wordpress
(long-form needs --format longform; short is the default. A channel in neither
list has no post rule — the usage error names the rule file it wanted.)
Long-form access (free|free-subscribers|paid|founding) is a generic field
declared per channel in its longform.yaml: optional with default free, or
required when the contract lists it in fields.required (then the task says so
and a missing value is a check error). Only paste channels should declare it;
task/check/export honour it, and an API Postiz payload never carries it.
  seed <id> --text <file> [--format short|longform]
                                   create posts/<id>/seed.md + post.yaml
  task <id> --channel <c1,c2> [--variants N] [--format short|longform]
                                   emit posts/<id>/<channel>/task.md (agent task:
                                   seed + facts + skill + channel rules); no LLM call
       task <id> --format short --from <essay-id> --channel <c1,c2>
                                   derive the short family from a long-form seed
                                   (each child records derivedFrom: <essay-id>)
  choose <id> --channel <c> --variant <v> [--text <file>]
                                   record the chosen variant in post.yaml
  check <id>                       short: max-chars, URLs only from the SSOT,
                                   {{fact:...}} refs resolve, claims warn;
                                   longform: title/dek, access level
                                   (free|free-subscribers|paid|founding),
                                   word count, SSOT URLs (canonical included),
                                   refs, claims
  export <id> [--target postiz] [--out <file>] [--type draft|schedule|now] [--date <iso>]
              [--confirm <sha256:…>]
                                   API channels → Postiz POST /posts payload
                                   (integration IDs from postiz.yaml; REPLACE_ME
                                   when missing); paste channels → paste-checklist.md.
                                   This is an egress of the workspace facts (D28,
                                   SPEC §7.11): a unit that moved private -> public
                                   since the last recorded egress refuses (exit 1)
                                   until re-run with the printed manifest digest.
  import <dir> --channel linkedin|x  import historical .md posts as seeds (a
                                   short-rule channel); each is recorded
                                   published by assumption (certification:
                                   unverifiable, url: null; no URL-recording
                                   command yet)
  list                             list seeds, formats, derivedFrom and chosen variants`,
  log: `pasco log --statement <text> --kind metric|milestone --basis <basis> [flags] [--workspace <path>]
Capture ONE row of the impact log (D25, SPEC §23.6, issue #496) into
facts/achievements.yaml, validating before anything reaches disk.
  --statement <text>     required, one line (becomes statement.en)
  --kind <kind>          required: metric | milestone
  --basis <basis>        required: measured | estimated | reported | attested
  --unit <unit>          required for kind: metric — the ONLY required metric field
  --value/--target/--baseline <number>   optional: target-only = a planned goal,
                         value-only = a measurement, both = achieved/partial
  --direction <d>        increase | decrease | maintain (absent = increase)
  --date <YYYY-MM-DD>    optional; NO clock is read — absent means the row is undated
  --ref <block:id>       repeatable; the units the result belongs to
  --source <url>         optional http(s) pointer
  --artifactId/--credentialId <id>       optional pointers, resolved by load()
  --visibility <v>       public | unlisted | private (default: private — D27)
  --id <id>              optional; otherwise deterministic from statement + date
Any metric flag with --kind milestone is exit 2 (a point event has no progress).
An id collision — declared or derived — is exit 1 with nothing written.
The write is atomic: a temp copy of facts/ goes through the same load() gate,
then the file is replaced by rename under facts/.pasco-edit.lock. A missing
file is created with a header; an existing block-sequence file keeps all its
bytes (comments and layout survive; an empty []/null root is the only token
replaced). --json emits the row with its derived status and the
visibility actually written.
Exit: 0 written · 1 load/integrity failure, collision, or a file the append
cannot preserve (flow-style root, document-end marker) · 2 usage or an invalid
input. Offline, no clock, no LLM.`,

  achievements: `pasco achievements [--targets] [--since <YYYY-MM-DD>] [--until <YYYY-MM-DD>] [--json] [--workspace <path>]
The career impact log (D24, SPEC §23, issue #446): one row per RESULT — a metric
or a milestone — with the units it belongs to (refs), how the result is known
(basis: measured | estimated | reported | attested) and its required visibility.
The status is DERIVED from the numbers, never stored: planned (a target with no
value) · measured (a value with no goal) · achieved (the direction is met) ·
partial (both numbers, goal missed). A milestone has no status. Rows are grouped
by their first ref; Unattached collects the rest.
--targets prints only the planned rows (the goal view).
--since/--until filter the fact DATE with inclusive bounds (D25/S3, #497); each
bound may be declared alone; the two filters are ANDed (status selects the set,
undated is counted on it, then the range keeps the dated rows inside it). A row
without a date is never dropped: scope.undated counts it — the log view withholds
it from the range and says so, the goal view returns it (a goal is date-less by
nature). Private
rows ARE part of this local retrieval (D27); the public projection is
\`pasco export profile\`. An invalid date or since > until is exit 2.
--json emits { schemaVersion: "1", scope, achievements: [...] } where each row
carries its derived status (null for a milestone) and scope counts the rows this
view returned plus the additive undated counter — an empty scope reads as
"nothing declared here", never as a fabricated zero.
Exit: 0 a successful read · 1 the workspace does not load (a dangling refs[]
entry fails load, the same class as a dangling artifactRefs) · 2 an invalid range.`,

  status: `pasco status [platform] [--mark <ledgerKey> <platform>] [--at <iso8601>] [--verify] [--write-checklist] [--completeness] [--json] [--workspace <path>]
Per-entry deploy-status report (D18, §19): ledger key · origin (template/user) ·
surfaces published · sync state (in-sync / stale / never) · certification
(verified / attested / unverifiable / out-of-band-drift, §19.5) — plus untracked
rows (add an id to track) and removed keys (ledger keeps the audit trail).
It ends with the DERIVED publication truth per surface (SPEC §20.1, #242):
  <surface>: <sync> · artifact: <matches-SSOT|diverges|absent> · limits: <ok|over(cap)>
— the artifact on disk vs what the SSOT renders TODAY (offline; offline cap
warnings carry their source). Derived, never stored: nothing here writes.
  --mark <ledgerKey> <platform>  confirm a manual paste: records deployedAt + the
        CURRENT contentHash in facts/deployments.yaml (only pasco writes it,
        D14) plus certification.state attested — and the artifactHash ANCHOR when
        the surface can produce one. --at overrides the timestamp. The anchor is
        the digest of profiles/<platform>/README.md (what \`pasco build\` wrote, so
        \`--lang\` is honoured); with no build artifact on disk it renders at
        .pascorc defaults.lang instead.
  --verify [platform]           §19.5 C1: the opt-in live check — the engine's ONE
        network-touching path. Resolves each recorded surface's artifact URL from
        the URL SSOT, validates its host against the surface's declared allowlist
        BEFORE any request, fetches sequentially without retries (one request per
        surface), and updates certification in place. v1: GitHub raw only; an
        unavailable check is unverifiable WITH the honest reason, never an error.
        A record with no anchor reads unverifiable: unattributed (anchors are
        forward-only in v1 — re-confirm with --mark to record one).
  --write-checklist             regenerate CHECKLIST.md from the ledger + the
        completeness line (AUTO-GENERATED view — do not edit by hand). Each
        surface carries its certification token.
  --completeness                profile-completeness checklist + percentage
        (issue #102). Policy (target/weights/langs) from .pascorc "completeness";
        the percentage is DERIVED — only the policy is ever stored. Carries the
        publication-coverage line (SPEC §20.1): coverage, never a new score.
  --selection [--view <name>]   the resolved VIEW (D22/§21): what the surface
        emits, every entry it omits and WHY, and the narrative order the view's
        orderKeys pins (#458). Read-only. Policy from .pascorc
        "selection". Subset-only by design — the report exists so an omission is
        never silent.`,
  presence: `pasco presence [--json] [--workspace <path>]
The presence board (D23, SPEC §22, issue #262): every surface the workspace's
releases have addressed, at its NEWEST release, with the ledger-derived state —
in-sync / stale / never (§19 vocabulary, never a second state model). One row
per surface: kind (repo-meta · profile · distribution), surface slug, state, the
release that addressed it and its notPublishableUnits (D27: changed units whose
entry is private/unlisted — never a never surface). Derived from releases[] +
facts/deployments.yaml and stored nowhere; offline and deterministic (D19).
--json emits { schemaVersion: "1", releases, latest, counts, surfaces } inside
the usual envelope.
Exit: 0 a successful read (a workspace with no releases[] renders an EMPTY
board — absence is not an error) · 1 the workspace does not load, or a release
names a surface the registry does not know · 2 usage.`,
  release: `pasco release plan [<release-id>] [--json] [--workspace <path>]
One release's ordered fan-out (D23, SPEC §22, issue #262). Order is kind rank —
repo-meta (the artifact's metadata) → profile (the identity bodies) →
distribution (the announcements) — then slug. Each surface reports the
ledger-derived state for the release's changedUnits (in-sync/stale/never), and
the command prints the per-kind FACTUAL SPINE derived from the release row
(version · date · summary). The announcement copy per channel lives in the
shipped per-platform skills, never in the engine (rule 7).
<release-id> selects a release; absent = the newest by date (then id).
--json emits { schemaVersion: "1", release, notPublishableUnits, surfaces, baseText }
inside the usual envelope; every surfaces[] row carries its 1-based \`order\`, the
same number the human ORDER column prints (issue #421). D27: a changed unit whose
entry is private/unlisted is listed under notPublishableUnits — never a \`never\`
surface — and a release that changed only those units has no public fan-out
(\`surfaces: []\`).
Exit: 0 a successful read · 1 the workspace does not load, declares no
releases[], the id is not declared, or a surface is not in the registry ·
2 usage (a subcommand other than plan).`,
};

/**
 * Issue #348 — the `.pascorc` engine gate (SPEC §7.6). Returns the exit code to
 * use when the workspace's declared minimum engine is not satisfied (or a
 * declaration is malformed), or `null` when the command may proceed. `sources`
 * is every `.pascorc` the resolution consulted (the cwd pointer AND the
 * workspace's own file), so resolution cannot drop a declaration. The report
 * goes through the standard envelope, so `--json` gets
 * `{ error: { kind, message } }` with the same three facts the human line carries.
 */
function enforceEngineRequirement(
  command: string,
  sources: readonly EngineConfigSource[],
): number | null {
  const requirement = evaluateEngineRequirements(sources, VERSION);
  const error = engineGateError(requirement, VERSION);
  if (error === null) return null;
  return report(command, false, EXIT.FAIL, { error });
}

async function runMain(): Promise<number> {
  const argv = process.argv.slice(2);
  if (argv.length === 0) {
    process.stderr.write(`${GLOBAL_HELP}\n`);
    return EXIT.USAGE;
  }

  const command = argv[0];
  const rest = argv.slice(1);

  switch (command) {
    case "--help":
    case "-h":
    case "help":
      process.stdout.write(`${GLOBAL_HELP}\n`);
      return EXIT.OK;
    case "--version":
    case "-v":
    case "version":
      process.stdout.write(`pasco ${VERSION}\n`);
      return EXIT.OK;
    case "init": {
      const { flags, positionals } = parseCommandFlags(rest, {
        flavor: { type: "string" },
        lang: { type: "string" },
      });
      if (flags.help === true) {
        process.stdout.write(`${COMMAND_HELP.init}\n`);
        return EXIT.OK;
      }
      if (positionals.length > 1)
        throw new UsageError("usage: pasco init [dir] [--flavor person|brand] [--lang <l>]");
      setJsonMode(flags.json === true);
      return runInit({
        cwd: process.cwd(),
        dir: positionals[0],
        ...(flags.flavor !== undefined ? { flavor: parseFlavor(flags.flavor) } : {}),
        ...(flags.lang !== undefined ? { lang: flags.lang } : {}),
      });
    }
    case "validate": {
      const { flags, positionals } = parseCommandFlags(rest);
      if (flags.help === true) {
        process.stdout.write(`${COMMAND_HELP.validate}\n`);
        return EXIT.OK;
      }
      if (positionals.length > 0)
        throw new UsageError("usage: pasco validate [--json] [--workspace <path>]");
      setJsonMode(flags.json === true);
      const workspace = resolveWorkspace(process.cwd(), flags.workspace);
      // Issue #348: the `.pascorc` engine gate runs BEFORE the command does any
      // work, so a workspace written for a newer contract fails with the three
      // facts (installed · required · upgrade) instead of a confusing load error.
      // Every config the resolution consulted is read (cwd pointer + workspace),
      // so a declaration cannot disappear with the pointer file (fresh review F1).
      const engineSources = readEnginePascorcSources(process.cwd(), flags.workspace, workspace);
      const engineGate = enforceEngineRequirement("validate", engineSources);
      if (engineGate !== null) return engineGate;
      // #434: the schema-failure hint needs the SAME premise the gate read —
      // "is a floor declared?" — not a guess from the workspace alone.
      const requirement = evaluateEngineRequirements(engineSources, VERSION);
      return runValidate({
        workspace,
        floor: { declared: requirement.declared, met: requirement.met },
      });
    }
    case "doctor": {
      const { flags, positionals } = parseCommandFlags(rest, {
        "contract-delta": { type: "boolean" },
      });
      if (flags.help === true) {
        process.stdout.write(`${COMMAND_HELP.doctor}\n`);
        return EXIT.OK;
      }
      if (positionals.length > 0) {
        throw new UsageError(
          "usage: pasco doctor [--json] [--workspace <path>] [--contract-delta]",
        );
      }
      setJsonMode(flags.json === true);
      const workspace = resolveWorkspace(process.cwd(), flags.workspace);
      return runDoctor({
        workspace,
        engineVersion: VERSION,
        schemaVersion: PROFILE_SCHEMA_VERSION,
        engineSources: readEnginePascorcSources(process.cwd(), flags.workspace, workspace),
        pascorc: readWorkspacePascorc(workspace),
        contractDelta: flags["contract-delta"] === true,
      });
    }
    case "contract": {
      const { flags, positionals } = parseCommandFlags(rest);
      if (flags.help === true) {
        process.stdout.write(`${COMMAND_HELP.contract}\n`);
        return EXIT.OK;
      }
      if (positionals.length > 1) {
        throw new UsageError("usage: pasco contract [<dot.path>] [--json]");
      }
      // The command reads the CLI's OWN contract, not a workspace: --workspace
      // would be a silently ignored argument, so it is refused (the export
      // profile precedent for inapplicable flags).
      if (flags.workspace !== undefined) {
        throw new UsageError(
          "usage: --workspace does not apply to pasco contract — it reads the CLI's own contract, not a workspace",
        );
      }
      const path = positionals[0];
      if (path !== undefined && path.trim() === "") {
        throw new UsageError("usage: pasco contract [<dot.path>] [--json] — the path is empty");
      }
      setJsonMode(flags.json === true);
      return runContract(path === undefined ? {} : { path });
    }
    case "migrate": {
      const { flags, positionals } = parseCommandFlags(rest, {
        "facts-dir": { type: "boolean" },
      });
      if (flags.help === true) {
        process.stdout.write(`${COMMAND_HELP.migrate}\n`);
        return EXIT.OK;
      }
      if (positionals.length > 0) {
        throw new UsageError("usage: pasco migrate [--workspace <path>] [--json] [--facts-dir]");
      }
      setJsonMode(flags.json === true);
      const workspace = resolveWorkspace(process.cwd(), flags.workspace);
      const engineSources = readEnginePascorcSources(process.cwd(), flags.workspace, workspace);
      return runMigrate({
        workspace,
        contractFloor: evaluateContractFloor(engineSources, "highest"),
        factsDir: flags["facts-dir"] === true,
      });
    }
    case "build": {
      const { flags, positionals } = parseCommandFlags(rest, {
        lang: { type: "string" },
        view: { type: "string" },
        confirm: { type: "string" },
      });
      if (flags.help === true) {
        process.stdout.write(`${COMMAND_HELP.build}\n`);
        return EXIT.OK;
      }
      if (positionals.length > 1)
        throw new UsageError(
          "usage: pasco build [platform] [--view <name>] [--lang <l>] [--confirm <sha256:…>] [--json]",
        );
      setJsonMode(flags.json === true);
      const workspace = resolveWorkspace(process.cwd(), flags.workspace);
      const pascorc = readWorkspacePascorc(workspace);
      const engineSources = readEnginePascorcSources(process.cwd(), flags.workspace, workspace);
      const engineGate = enforceEngineRequirement("build", engineSources);
      if (engineGate !== null) return engineGate;
      return runBuild({
        workspace,
        platformArg: positionals[0],
        viewArg: flags.view,
        langArg: flags.lang,
        pascorc,
        contractFloor: evaluateContractFloor(engineSources, "highest"),
        ...(flags.confirm !== undefined ? { confirmArg: flags.confirm } : {}),
      });
    }
    case "preview": {
      const { flags, positionals } = parseCommandFlags(rest, {
        out: { type: "string" },
        "no-open": { type: "boolean" },
        lang: { type: "string" },
        now: { type: "string" },
      });
      if (flags.help === true) {
        process.stdout.write(`${COMMAND_HELP.preview}\n`);
        return EXIT.OK;
      }
      if (positionals.length > 0) {
        throw new UsageError(
          "usage: pasco preview [--out <dir>] [--no-open] [--lang <l>] [--now <iso8601>] [--json]",
        );
      }
      if (flags.now !== undefined && !resolveNow(flags.now).ok) {
        // A malformed flag is USAGE (exit 2), tested by the SAME calendar-strict
        // resolver `export profile` uses: `Date.parse` alone normalizes
        // `2026-02-30` and `T24:00:00` into a different instant (fresh reviews
        // of #354, F4 then F3).
        throw new UsageError(
          "usage: --now takes a real ISO 8601 instant (e.g. 2026-10-29T12:00:00Z)",
        );
      }
      setJsonMode(flags.json === true);
      const workspace = resolveWorkspace(process.cwd(), flags.workspace);
      const pascorc = readWorkspacePascorc(workspace);
      const engineSources = readEnginePascorcSources(process.cwd(), flags.workspace, workspace);
      const engineGate = enforceEngineRequirement("preview", engineSources);
      if (engineGate !== null) return engineGate;
      return runPreview({
        workspace,
        pascorc,
        contractFloor: evaluateContractFloor(engineSources, "highest"),
        outArg: flags.out,
        noOpen: flags["no-open"] === true,
        langArg: flags.lang,
        nowArg: flags.now,
      });
    }
    case "edit": {
      const { flags, positionals } = parseCommandFlags(rest, {
        set: { type: "string" },
        check: { type: "boolean" },
        list: { type: "boolean" },
        create: { type: "string" },
      });
      if (flags.help === true) {
        process.stdout.write(`${COMMAND_HELP.edit}\n`);
        return EXIT.OK;
      }
      // #411: `--list [<block>]` is a read-only discovery mode, never a second
      // invocation form — a write, a preview or an address next to it is usage
      // (the `skills:export --list` precedent), never a silently ignored flag.
      // Usage is decided BEFORE the workspace/config is read: an unreadable
      // .pascorc must not turn a usage error into exit 1 (review round 3 F1,
      // extended to the <block> positional in round 4 F2).
      let listBlock: EditListBlock | undefined;
      let createRoot: SeedableRoot | undefined;
      if (flags.list === true) {
        if (flags.set !== undefined || flags.check === true || flags.create !== undefined) {
          throw new UsageError(
            "--list is read-only: it cannot be combined with --set, --check or --create",
          );
        }
        if (positionals.length > 1) {
          throw new UsageError("pasco edit --list [<block>]");
        }
        if (positionals.length === 1) {
          const value = positionals[0] as string;
          try {
            listBlock = parseEditListBlock(value);
          } catch (err) {
            // A valid address next to --list is the documented usage error; say
            // so instead of reporting a valid address as an unknown block.
            try {
              parseEditAddress(value);
            } catch {
              throw err;
            }
            throw new UsageError(
              `--list takes a block, not an address: run \`pasco edit --list\` to list the addresses, or \`pasco edit '${value}'\` to read one`,
            );
          }
        }
      } else if (flags.create !== undefined) {
        // #435: `--create <root>` is its own invocation form — an address, a
        // --set write or a --list scope next to it is usage. `--check` is the
        // seed's preview, so it IS allowed here.
        if (flags.set !== undefined) {
          throw new UsageError(
            "--create seeds a missing root: it cannot be combined with --set (use --create <root> --check to preview the seed)",
          );
        }
        if (positionals.length > 0) {
          throw new UsageError("pasco edit --create <root> takes no address");
        }
        // Pure parse, decided before the workspace/config is read.
        createRoot = parseCreateRoot(flags.create);
      } else if (positionals.length !== 1) {
        throw new UsageError("pasco edit <contract-path> [--set <text> [--check]]");
      }
      setJsonMode(flags.json === true);
      const workspace = resolveWorkspace(process.cwd(), flags.workspace);
      const pascorc = readWorkspacePascorc(workspace);
      if (flags.list === true) {
        return runEdit({
          workspace,
          list: true,
          check: false,
          ...(listBlock === undefined ? {} : { listBlock }),
          pascorc,
        });
      }
      if (createRoot !== undefined) {
        return runEdit({
          workspace,
          createRoot,
          check: flags.check === true,
          pascorc,
        });
      }
      return runEdit({
        workspace,
        addressArg: positionals[0],
        setArg: flags.set,
        check: flags.check === true,
        pascorc,
      });
    }
    case "diff": {
      const { flags, positionals } = parseCommandFlags(rest);
      if (flags.help === true) {
        process.stdout.write(`${COMMAND_HELP.diff}\n`);
        return EXIT.OK;
      }
      if (positionals.length > 0)
        throw new UsageError("usage: pasco diff [--json] [--workspace <path>]");
      setJsonMode(flags.json === true);
      const workspace = resolveWorkspace(process.cwd(), flags.workspace);
      const pascorc = readWorkspacePascorc(workspace);
      return runDiff({ workspace, pascorc });
    }
    case "refine": {
      const { flags, positionals } = parseCommandFlags(rest, {
        lang: { type: "string" },
        variants: { type: "string" },
        choose: { type: "string" },
      });
      if (flags.help === true) {
        process.stdout.write(`${COMMAND_HELP.refine}\n`);
        return EXIT.OK;
      }
      if (positionals.length > 1)
        throw new UsageError(
          "usage: pasco refine <platform> [--lang <l>] [--variants N] [--choose <id>]",
        );
      setJsonMode(flags.json === true);
      const workspace = resolveWorkspace(process.cwd(), flags.workspace);
      const pascorc = readWorkspacePascorc(workspace);
      return runRefine({
        workspace,
        platformArg: positionals[0],
        langArg: flags.lang,
        variantsArg: flags.variants,
        choose: flags.choose,
        pascorc,
      });
    }
    case "check": {
      const { flags, positionals } = parseCommandFlags(rest);
      if (flags.help === true) {
        process.stdout.write(`${COMMAND_HELP.check}\n`);
        return EXIT.OK;
      }
      if (positionals.length > 1)
        throw new UsageError("usage: pasco check [platform] [--json] [--workspace <path>]");
      setJsonMode(flags.json === true);
      const workspace = resolveWorkspace(process.cwd(), flags.workspace);
      return runCheck({
        workspace,
        platformArg: positionals[0],
        pascorc: readWorkspacePascorc(workspace),
      });
    }
    case "discover": {
      const { flags, positionals } = parseCommandFlags(rest, {
        "allow-host": { type: "string" },
        observations: { type: "string" },
      });
      if (flags.help === true) {
        process.stdout.write(`${COMMAND_HELP.discover}\n`);
        return EXIT.OK;
      }
      const observationsPath =
        typeof flags.observations === "string" ? flags.observations : undefined;
      if (positionals.length === 0 && observationsPath === undefined)
        throw new UsageError(
          "usage: pasco discover <url>... [--observations <file>] [--json] [--allow-host <hosts>]",
        );
      setJsonMode(flags.json === true);
      const allowHosts =
        typeof flags["allow-host"] === "string"
          ? flags["allow-host"]
              .split(",")
              .map((host) => host.trim())
              .filter((host) => host !== "")
          : undefined;
      return await runDiscover({
        urls: positionals,
        ...(allowHosts !== undefined ? { allowHosts } : {}),
        ...(observationsPath !== undefined ? { observationsPath } : {}),
      });
    }
    case "audit": {
      const { flags, positionals } = parseCommandFlags(rest, { public: { type: "boolean" } });
      if (flags.help === true) {
        process.stdout.write(`${COMMAND_HELP.audit}\n`);
        return EXIT.OK;
      }
      if (positionals.length > 0) {
        throw new UsageError("usage: pasco audit [--json] [--public] [--workspace <path>]");
      }
      setJsonMode(flags.json === true);
      const workspace = resolveWorkspace(process.cwd(), flags.workspace);
      const pascorc = readWorkspacePascorc(workspace);
      return runAudit({
        workspace,
        pascorc,
        ...(flags.public === true ? { public: true } : {}),
      });
    }
    case "cite-check": {
      const { flags, positionals } = parseCommandFlags(rest);
      if (flags.help === true) {
        process.stdout.write(`${COMMAND_HELP["cite-check"]}\n`);
        return EXIT.OK;
      }
      if (positionals.length > 1) {
        throw new UsageError(
          "usage: pasco cite-check [<answers.ndjson>] [--json] [--workspace <path>]",
        );
      }
      setJsonMode(flags.json === true);
      const workspace = resolveWorkspace(process.cwd(), flags.workspace);
      return runCiteCheck({ workspace, input: positionals[0] });
    }
    case "entity": {
      const { flags, positionals } = parseCommandFlags(rest, {
        jsonld: { type: "boolean" },
        bare: { type: "boolean" },
        out: { type: "string" },
        force: { type: "boolean" },
        lang: { type: "string" },
      });
      if (flags.help === true) {
        process.stdout.write(`${COMMAND_HELP.entity}\n`);
        return EXIT.OK;
      }
      if (positionals.length > 0) {
        throw new UsageError(
          "usage: pasco entity [--json | --jsonld [--out <file>] [--bare]] [--lang <l>]",
        );
      }
      // Two output contracts and one artifact: mixing them would make a consumer
      // guess whether stdout is an envelope or a paste-ready block (§7.2).
      if (flags.json === true && flags.jsonld === true) {
        throw new UsageError(
          "usage: --json (the view) and --jsonld (the artifact) are separate modes — run them separately",
        );
      }
      if (flags.bare === true && flags.jsonld !== true) {
        throw new UsageError("usage: --bare only applies to --jsonld");
      }
      if (flags.out !== undefined && flags.jsonld !== true) {
        throw new UsageError("usage: --out only applies to --jsonld");
      }
      if (flags.force === true && (flags.jsonld !== true || flags.out === undefined)) {
        throw new UsageError("usage: --force only applies to --jsonld --out <file>");
      }
      setJsonMode(flags.json === true);
      const workspace = resolveWorkspace(process.cwd(), flags.workspace);
      const pascorc = readWorkspacePascorc(workspace);
      return runEntity({
        workspace,
        pascorc,
        jsonld: flags.jsonld === true,
        bare: flags.bare === true,
        ...(flags.out !== undefined ? { out: flags.out } : {}),
        force: flags.force === true,
        lang: flags.lang !== undefined ? parseLang(flags.lang) : defaultsLang(pascorc),
      });
    }
    case "post": {
      const { flags, positionals } = parseCommandFlags(rest, {
        channel: { type: "string" },
        variants: { type: "string" },
        variant: { type: "string" },
        text: { type: "string" },
        target: { type: "string" },
        out: { type: "string" },
        type: { type: "string" },
        date: { type: "string" },
        format: { type: "string" },
        from: { type: "string" },
        confirm: { type: "string" },
      });
      if (flags.help === true) {
        process.stdout.write(`${COMMAND_HELP.post}\n`);
        return EXIT.OK;
      }
      // `--confirm` is `post export`'s egress receipt (D28/§7.11): the other
      // subcommands write nothing to a channel, so accepting it would be an
      // ignored argument.
      if (flags.confirm !== undefined && positionals[0] !== "export") {
        throw new UsageError("usage: --confirm only applies to post export (D28 egress gate)");
      }
      if (positionals.length < 1 || positionals.length > 2) {
        throw new UsageError(
          "usage: pasco post <seed|task|choose|check|export|import|list> [<seed-id|dir>] [flags]",
        );
      }
      setJsonMode(flags.json === true);
      const workspace = resolveWorkspace(process.cwd(), flags.workspace);
      const pascorc = readWorkspacePascorc(workspace);
      return runPost({
        workspace,
        subcommand: positionals[0],
        ...(positionals[1] !== undefined ? { seedArg: positionals[1] } : {}),
        channelArg: flags.channel,
        variantsArg: flags.variants,
        variantArg: flags.variant,
        textArg: flags.text,
        targetArg: flags.target,
        outArg: flags.out,
        typeArg: flags.type,
        dateArg: flags.date,
        formatArg: flags.format,
        fromArg: flags.from,
        ...(flags.confirm !== undefined ? { confirmArg: flags.confirm } : {}),
        pascorc,
      });
    }
    case "presence": {
      const { flags, positionals } = parseCommandFlags(rest);
      if (flags.help === true) {
        process.stdout.write(`${COMMAND_HELP.presence}\n`);
        return EXIT.OK;
      }
      if (positionals.length > 0) {
        throw new UsageError("usage: pasco presence [--json] [--workspace <path>]");
      }
      setJsonMode(flags.json === true);
      const workspace = resolveWorkspace(process.cwd(), flags.workspace);
      return runPresence({ workspace });
    }
    case "release": {
      const { flags, positionals } = parseCommandFlags(rest);
      if (flags.help === true) {
        process.stdout.write(`${COMMAND_HELP.release}\n`);
        return EXIT.OK;
      }
      // `release` has exactly one view today: the plan (D23 item 3). Anything
      // else is a usage error, never a silently different command.
      if (positionals[0] !== "plan" || positionals.length > 2) {
        throw new UsageError(
          "usage: pasco release plan [<release-id>] [--json] [--workspace <path>]",
        );
      }
      setJsonMode(flags.json === true);
      const workspace = resolveWorkspace(process.cwd(), flags.workspace);
      return runReleasePlan({ workspace, releaseArg: positionals[1] });
    }
    case "log": {
      const { flags, positionals } = parseCommandFlags(rest, {
        statement: { type: "string" },
        kind: { type: "string" },
        basis: { type: "string" },
        unit: { type: "string" },
        value: { type: "string" },
        target: { type: "string" },
        baseline: { type: "string" },
        direction: { type: "string" },
        date: { type: "string" },
        ref: { type: "string", multiple: true },
        source: { type: "string" },
        artifactId: { type: "string" },
        credentialId: { type: "string" },
        visibility: { type: "string" },
        id: { type: "string" },
      });
      if (flags.help === true) {
        process.stdout.write(`${COMMAND_HELP.log}\n`);
        return EXIT.OK;
      }
      if (positionals.length > 0) {
        throw new UsageError(
          "usage: pasco log --statement <text> --kind metric|milestone --basis <basis> [flags]",
        );
      }
      setJsonMode(flags.json === true);
      const workspace = resolveWorkspace(process.cwd(), flags.workspace);
      const refs =
        flags.ref === undefined ? [] : Array.isArray(flags.ref) ? flags.ref : [flags.ref];
      return runLog({
        workspace,
        statement: flags.statement,
        kind: flags.kind,
        basis: flags.basis,
        unit: flags.unit,
        value: flags.value,
        target: flags.target,
        baseline: flags.baseline,
        direction: flags.direction,
        date: flags.date,
        refs,
        source: flags.source,
        artifactId: flags.artifactId,
        credentialId: flags.credentialId,
        visibility: flags.visibility,
        id: flags.id,
      });
    }
    case "achievements": {
      const { flags, positionals } = parseCommandFlags(rest, {
        targets: { type: "boolean" },
        since: { type: "string" },
        until: { type: "string" },
      });
      if (flags.help === true) {
        process.stdout.write(`${COMMAND_HELP.achievements}\n`);
        return EXIT.OK;
      }
      if (positionals.length > 0) {
        throw new UsageError(
          "usage: pasco achievements [--targets] [--since <YYYY-MM-DD>] [--until <YYYY-MM-DD>] [--json] [--workspace <path>]",
        );
      }
      setJsonMode(flags.json === true);
      const workspace = resolveWorkspace(process.cwd(), flags.workspace);
      return runAchievements({
        workspace,
        ...(flags.targets === true ? { targets: true } : {}),
        ...(flags.since !== undefined ? { since: flags.since } : {}),
        ...(flags.until !== undefined ? { until: flags.until } : {}),
      });
    }
    case "status": {
      const { flags, positionals } = parseCommandFlags(rest, {
        mark: { type: "string" },
        at: { type: "string" },
        "write-checklist": { type: "boolean" },
        completeness: { type: "boolean" },
        selection: { type: "boolean" },
        view: { type: "string" },
        verify: { type: "boolean" },
      });
      if (flags.help === true) {
        process.stdout.write(`${COMMAND_HELP.status}\n`);
        return EXIT.OK;
      }
      if (flags.mark !== undefined && positionals.length !== 1) {
        throw new UsageError("usage: pasco status --mark <ledgerKey> <platform> [--at <iso8601>]");
      }
      if (flags.mark === undefined && positionals.length > 1) {
        throw new UsageError(
          "usage: pasco status [platform] [--write-checklist | --completeness] [--json]",
        );
      }
      if (flags.verify === true && flags.mark !== undefined) {
        throw new UsageError(
          "usage: --verify and --mark are both ledger write paths — run them separately",
        );
      }
      if (flags.verify === true && flags["write-checklist"] === true) {
        throw new UsageError(
          "usage: --verify writes the ledger and --write-checklist writes CHECKLIST.md — run them separately",
        );
      }
      if (flags.verify === true && flags.completeness === true) {
        throw new UsageError(
          "usage: --verify is a live check and --completeness is a read-only report — run them separately",
        );
      }
      setJsonMode(flags.json === true);
      const workspace = resolveWorkspace(process.cwd(), flags.workspace);
      const pascorc = readWorkspacePascorc(workspace);
      return await runStatus({
        workspace,
        platformArg: positionals[0],
        markKey: flags.mark,
        markAt: flags.at,
        writeChecklist: flags["write-checklist"],
        completeness: flags.completeness,
        selection: flags.selection,
        viewArg: flags.view,
        verify: flags.verify,
        completenessPolicy: pascorc.completeness,
        selectionPolicy: pascorc.selection,
        // §19.5: the `--mark` anchor renders at the same lang `pasco build` wrote,
        // so the digest is of the pasted artifact, not an approximation.
        lang: defaultsLang(pascorc),
        // §19.5: the HTTP driver is the production dep; the surface capabilities
        // are resolved PER WORKSPACE from the loaded profile (`verify.ts`), not
        // passed here — `artifactUrl` reads this workspace's URL SSOT. Tests
        // inject both through `deps`.
        deps: { fetchText: httpFetchText },
      });
    }
    case "export": {
      const { flags, positionals } = parseCommandFlags(rest, {
        out: { type: "string" },
        check: { type: "boolean" },
        file: { type: "string" },
        force: { type: "boolean" },
        lang: { type: "string" },
        now: { type: "string" },
        all: { type: "boolean" },
        public: { type: "boolean" },
        confirm: { type: "string" },
      });
      if (flags.help === true) {
        process.stdout.write(`${COMMAND_HELP.export}\n`);
        return EXIT.OK;
      }
      const subcommand = positionals[0];
      if (positionals.length !== 1 || (subcommand !== "ai-policy" && subcommand !== "profile")) {
        throw new UsageError(
          "usage: pasco export <ai-policy | profile> — ai-policy: --out <dir> | --check [--file <robots.txt>]; profile: [--json] [--now <iso8601>] [--public | --all] [--confirm <sha256:…>]",
        );
      }
      // `export profile` is a read-only projection: the writer/verifier flags of
      // `ai-policy` would be a request it cannot honour, so they are refused
      // instead of ignored.
      if (subcommand === "profile") {
        if (
          flags.out !== undefined ||
          flags.check === true ||
          flags.file !== undefined ||
          flags.force === true ||
          flags.lang !== undefined
        ) {
          throw new UsageError(
            "usage: pasco export profile [--json] [--now <iso8601>] [--public | --all] [--confirm <sha256:…>] — --out/--check/--file/--force/--lang do not apply",
          );
        }
        // `--public` NAMES the default projection; `--all` is the other view.
        // Asking for both is a contradiction, never a silent winner (§7.5).
        if (flags.public === true && flags.all === true) {
          throw new UsageError(
            "usage: --public (the default projection) and --all (the full SSOT) are mutually exclusive",
          );
        }
        setJsonMode(flags.json === true);
        const workspace = resolveWorkspace(process.cwd(), flags.workspace);
        const engineSources = readEnginePascorcSources(process.cwd(), flags.workspace, workspace);
        const engineGate = enforceEngineRequirement("export profile", engineSources);
        if (engineGate !== null) return engineGate;
        return runExportProfile({
          workspace,
          engineVersion: VERSION,
          ...(flags.now !== undefined ? { nowArg: flags.now } : {}),
          ...(flags.all === true ? { all: true } : {}),
          ...(flags.confirm !== undefined ? { confirmArg: flags.confirm } : {}),
        });
      }
      // The view flags are `export profile`'s only: ai-policy has no projection
      // to name, so accepting them silently would be an ignored argument.
      if (flags.all === true || flags.public === true) {
        throw new UsageError("usage: --all/--public only apply to export profile");
      }
      if (flags.confirm !== undefined) {
        throw new UsageError("usage: --confirm only applies to export profile (D28 egress gate)");
      }
      if (flags.out === undefined && flags.check !== true) {
        throw new UsageError(
          "usage: pasco export ai-policy needs --out <dir> (write) or --check (verify)",
        );
      }
      if (flags.now !== undefined) {
        throw new UsageError(
          "usage: --now only applies to export profile (ai-policy reads its own dates)",
        );
      }
      // One mode writes and one verifies: combining them would make a failing
      // check silently produce files, which is the rot this command exists to stop.
      if (flags.out !== undefined && flags.check === true) {
        throw new UsageError("usage: --out writes and --check verifies — run them separately");
      }
      if (flags.force === true && flags.out === undefined) {
        throw new UsageError("usage: --force only applies to --out <dir>");
      }
      if (flags.lang !== undefined && flags.out === undefined) {
        throw new UsageError(
          "usage: --lang only applies to --out <dir> (--check loads no workspace)",
        );
      }
      // `--file` extends `--check` to a committed file (#477); on its own it
      // would be an argument with no mode to honour, so it is refused.
      if (flags.file !== undefined && flags.check !== true) {
        throw new UsageError(
          "usage: --file only applies to --check (pasco export ai-policy --check --file <robots.txt>)",
        );
      }
      setJsonMode(flags.json === true);
      if (flags.out === undefined) {
        if (flags.file !== undefined) return runAiPolicyFileCheck({ file: flags.file });
        return runAiPolicyCheck({ now: new Date() });
      }
      const workspace = resolveWorkspace(process.cwd(), flags.workspace);
      const pascorc = readWorkspacePascorc(workspace);
      return runAiPolicyExport({
        workspace,
        out: flags.out,
        force: flags.force === true,
        lang: flags.lang !== undefined ? parseLang(flags.lang) : defaultsLang(pascorc),
        pascorc,
        now: new Date(),
      });
    }
    case "skills:export": {
      const { flags, positionals } = parseCommandFlags(rest, {
        list: { type: "boolean" },
        force: { type: "boolean" },
      });
      if (flags.help === true) {
        process.stdout.write(`${COMMAND_HELP["skills:export"]}\n`);
        return EXIT.OK;
      }
      if (positionals.length > 1) {
        throw new UsageError(
          "usage: pasco skills:export <dir> [--force] | pasco skills:export --list",
        );
      }
      setJsonMode(flags.json === true);
      return runSkillsExport({
        dir: positionals[0],
        list: flags.list === true,
        force: flags.force === true,
      });
    }
    case "sync": {
      const { flags, positionals: _positionals } = parseCommandFlags(rest, {
        "to-yaml": { type: "boolean" },
        "to-toml": { type: "boolean" },
        watch: { type: "boolean" },
        overwrite: { type: "boolean" },
        f: { type: "boolean" },
      });
      if (flags.help === true) {
        process.stdout.write(`${COMMAND_HELP.sync}
`);
        return EXIT.OK;
      }
      setJsonMode(flags.json === true);
      return runSync({
        workspace: process.cwd(),
        workspaceFlag: flags.workspace,
        toYaml: flags["to-yaml"] === true,
        toToml: flags["to-toml"] === true,
        watch: flags.watch === true,
        overwrite: flags.overwrite === true || flags.f === true,
        json: flags.json === true,
      });
    }
    default:
      throw new UsageError(
        `unknown command "${command}" — run "pasco --help" for the command list`,
      );
  }
}

let exitCode: number;
try {
  exitCode = await runMain();
} catch (err) {
  if (err instanceof UsageError) {
    // ONE home for the `usage: ` label (issue #416): most UsageError messages
    // already start with it (`usage: pasco skills:export …`), and adding a
    // second one produced `usage: usage: …`. Stripping here — rather than
    // editing ~40 message sites — keeps the label next to the exit code that
    // carries it and leaves messages that state a constraint (`usage: --list
    // takes no destination …`) untouched.
    process.stderr.write(`usage: ${err.message.replace(/^usage: */, "")}\n`);
    exitCode = EXIT.USAGE;
  } else if (err instanceof ConfigError) {
    process.stderr.write(`config error: ${err.message}\n`);
    exitCode = EXIT.FAIL;
  } else {
    process.stderr.write(`error: ${(err as Error).message}\n`);
    exitCode = EXIT.FAIL;
  }
}
process.exitCode = exitCode;

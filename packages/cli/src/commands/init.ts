/**
 * pasco init [dir] [--flavor person|brand] — scaffold a workspace skeleton
 * (SPEC §9): facts/ YAML files, README.md, .pascorc. Minimal but
 * `pasco validate`-clean (exit 0).
 *
 * Two flavors (D15/§17):
 *   - person (default): individual professional identity (identity.yaml + a
 *     couple of optional blocks).
 *   - brand: commercial/brand identity — org identity variant + the brand
 *     blocks (socialHandles matrix, newsletter, podcast, press, audiences)
 *     seeded from the operator's brand-handles matrix pattern.
 */

import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import type { Flavor, Lang } from "@profile-as-code/core";
import { FACTS_DIR, LEGACY_FACTS_DIR, PROFILE_SCHEMA_VERSION } from "@profile-as-code/core";
import { parseLang } from "../contract.js";
import { DEFAULT_CHECKS_YAML } from "../default-checks.js";
import { engineFloorFor } from "../engine-gate.js";
import { EXIT } from "../exit.js";
import { line, report, section } from "../output.js";
import { CLI_VERSION } from "../version.js";
import { WORKSPACE_NAME } from "../workspace.js";

const FLAVOR_BRAND_TEMPLATE = `# ${WORKSPACE_NAME} brand workspace — facts/ flavor
# The file value IS the root value: a bare scalar (file name = root property).
brand
`;

const IDENTITY_TEMPLATE = `# ${WORKSPACE_NAME} workspace — facts/ identity
# Only "name" is required. Comments are examples — uncomment and adapt.
name: Your Name
# location: City, Country
# photo: https://example.com/you.jpg
# links:            # canonical URLs — renderers read URLs ONLY from here (drift rule)
#   - platform: github
#     label: GitHub
#     url: https://github.com/you
#   - platform: linkedin
#     label: LinkedIn
#     url: https://linkedin.com/in/you
`;

const BRAND_IDENTITY_TEMPLATE = `# ${WORKSPACE_NAME} brand workspace — facts/ identity
# Edit this file: uncomment and adapt the examples — the comments are the contract.
# name is the display name; orgName is the legal name when it differs.
name: Your Brand
# orgName: Your Brand Legal
# logo: https://brand.example/logo.png
#   square icon for structured data (>= 112 px); the README header image is a
#   renderer concern, not this field
# established: 2026-01-01
# definition:     # the one quotable sentence — <= 160 chars per language.
#   en: Your Brand is a …        # EN required in every langMap: answer engines
#   es: Your Brand es un …       # triangulate in English, so an ES-only workspace
#                                # is invisible to international queries it could win.
# mission:
#   en: What the brand does and why it matters.
# tagline:
#   en: One-line promise.
# email: hello@brand.example
#   a contact address is email: — never a mailto: row in links[] (links are https URLs)
# location: City, Country
#   the disambiguating qualifier the geo name-collision check reads
# brandVoice:
#   tone:
#     en: editorial, rigorous
#   values: [clarity, evidence]
#   avoid: [hype, doom-scrolling]
# links:            # canonical URLs — renderers read URLs ONLY from here
#   - platform: website
#     label: Website
#     url: https://brand.example
#     role: identity      # identity | realization | aggregator — role: identity declares
#                         # the canonical home and unlocks the entity @id
#   - platform: linkedin-page
#     label: LinkedIn
#     url: https://linkedin.com/company/yourbrand
`;

const BRAND_SOCIAL_HANDLES_TEMPLATE = `# ${WORKSPACE_NAME} brand workspace — facts/ socialHandles (the handle matrix)
# Edit this file: uncomment and adapt. One row per platform: handle + claim status.
# When you claim a handle, flip status: pending → claimed WITH its url, add the
# same URL to identity.links, then re-run pasco validate.
# - platform: github-org
#   handle: yourbrand
#   status: claimed
#   url: https://github.com/yourbrand
# - platform: linkedin-page
#   handle: yourbrand
#   status: pending
`;

const BRAND_NEWSLETTER_TEMPLATE = `# ${WORKSPACE_NAME} brand workspace — facts/ newsletter
# Edit this file: uncomment and adapt. platform: substack | ghost. url is required.
# platform: substack
# url: https://yourbrand.substack.com
# name:
#   en: Your Brand
# cadence: monthly
`;

const BRAND_PODCAST_TEMPLATE = `# ${WORKSPACE_NAME} brand workspace — facts/ podcast
# Edit this file: uncomment and adapt. title is a langMap and required; status: planned | live.
# title:
#   en: Your Brand Radio
# status: planned
`;

const BRAND_PRESS_TEMPLATE = `# ${WORKSPACE_NAME} brand workspace — facts/ press
# Edit this file: uncomment and adapt. Media mentions: outlet, headline (langMap),
# resolvable URL, date.
# - outlet: Example Gazette
#   title:
#     en: Your Brand launches
#   url: https://example.com/your-brand-launch
#   date: 2026-01-01
`;

const BRAND_AUDIENCES_TEMPLATE = `# ${WORKSPACE_NAME} brand workspace — facts/ audiences
# Edit this file: uncomment and adapt. Who the brand serves — clients and
# customers: audience name → per-lang angle.
# smb-owners:
#   en: Small-business owners who want frictionless operations.
`;

const BRAND_POSITIONING_TEMPLATE = `# ${WORKSPACE_NAME} brand workspace — facts/ positioning
# Edit this file: uncomment and adapt. The file name IS the root property.
# statement:         # the brand's one-sentence position (langMap, EN required)
#   en: …
# geo:
#   semanticAssociations:   # 3-5 anchors an answer engine should associate
#     - …                   # with the brand (the geo semantic-anchors check reads these)
`;

const BRAND_FAQ_TEMPLATE = `# ${WORKSPACE_NAME} brand workspace — facts/ faq
# Edit this file: uncomment and adapt. 3-20 question/answer pairs — the citable
# answer surface (below 3 there is no surface). Each row needs id, q, a (langMaps).
# - id: faq-1
#   q:
#     en: …
#   a:
#     en: …
`;

const BRAND_BIOS_TEMPLATE = `# ${WORKSPACE_NAME} brand workspace — facts/ bios
# Edit this file: uncomment and adapt. One row per platform+lang+length — the
# text a manual-paste channel receives (Facebook, Instagram, LinkedIn…).
# length: short | medium | long.
# - platform: linkedin-page
#   lang: en
#   length: short
#   text: …
`;

const BRAND_HEADLINES_TEMPLATE = `# ${WORKSPACE_NAME} brand workspace — facts/ headlines
# Edit this file: uncomment and adapt. One row per platform+lang.
# - platform: facebook
#   lang: en
#   text: …
`;

/**
 * #570: the AGENTS.md every scaffold writes — the file an agent harness opens
 * by convention. Pointer-level, not a second SPEC: no decision numbers, no
 * internal IDs, no platform playbooks (those are the skills). Every field
 * named here is asserted against the schema in CI (tests/agents-md.test.ts),
 * so a rename fails the build instead of shipping a stale map.
 */
const AGENTS_MD_CYCLE = `## The cycle — run it in this order

    edit facts/*.yaml  →  pasco validate  →  pasco build [platform]  →  pasco check

- \`pasco validate\` — schema (fails) + drift/geo (warns).
- \`pasco build\` — writes the per-platform artifacts into \`profiles/\`.
- \`pasco check\` — compares the artifact on disk against the SSOT. It runs
  LAST, after build: a check before a build reads the previous artifact.
- \`pasco status\` — "is the artifact in sync?" Run it any time.
`;

const AGENTS_MD_RULES = `## Rules that cost the most to re-learn

- Edit facts with \`pasco edit --set <path>\`; never rewrite a \`facts/*.yaml\`
  wholesale — the comments in these files are the contract.
- \`identity.email\` is a field, never a \`mailto:\` row in \`identity.links[]\`
  (links are https URLs only).
- \`identity.links[].role\` is \`identity | realization | aggregator\`;
  \`role: identity\` declares the canonical home and unlocks the entity \`@id\`.
- \`identity.definition\` is one quotable sentence per language, ≤ 160 chars.
- Every langMap requires \`en\`: answer engines triangulate in English, so an
  ES-only workspace is invisible to international queries it could win.
`;

const AGENTS_MD_GUIDANCE = `## Guidance

- Per-platform playbooks: \`pasco skills:export .pasco-skills\` copies them into
  this workspace (disposable; re-running needs \`--force\`).
- Full docs: https://github.com/ChristianLuciani/profile-as-code
`;

const AGENTS_MD_TEMPLATE = `# AGENTS.md — working in this workspace

This is a **person** workspace of
[profile-as-code](https://github.com/ChristianLuciani/profile-as-code): facts
live in \`facts/*.yaml\` as text-first YAML, and the file name IS the root
property — \`facts/identity.yaml\` holds \`identity\`.

${AGENTS_MD_CYCLE}
${AGENTS_MD_RULES}
## Where things live

- \`facts/identity.yaml\` — \`identity\` (name, definition, email, location, links)
- \`facts/bios.yaml\` — \`bios[]\`, one row per platform+lang+length
- \`facts/headlines.yaml\` — \`headlines[]\`, one row per platform+lang
- \`facts/experience.yaml\` — \`experience[]\`
- \`profiles/\` — generated output; never edit by hand
- \`.pascorc\` — workspace config (defaults)

Create a file when you declare its root; the scaffold ships the minimal set.

${AGENTS_MD_GUIDANCE}`;

const BRAND_AGENTS_MD_TEMPLATE = `# AGENTS.md — working in this workspace

This is a **brand** workspace of
[profile-as-code](https://github.com/ChristianLuciani/profile-as-code): facts
live in \`facts/*.yaml\` as text-first YAML, and the file name IS the root
property — \`facts/identity.yaml\` holds \`identity\`.

${AGENTS_MD_CYCLE}
${AGENTS_MD_RULES}- \`socialHandles[]\` is the handle matrix: when you claim a handle,
  flip \`status: pending\` → \`claimed\` WITH its \`url\`, add the same URL to
  \`identity.links\`, then re-run \`pasco validate\`.

## Where things live

- \`facts/identity.yaml\` — \`identity\` (name, definition, email, location, links)
- \`facts/socialHandles.yaml\` — \`socialHandles[]\`, the handle matrix
- \`facts/newsletter.yaml\` — \`newsletter\`; \`facts/podcast.yaml\` — \`podcast\`
- \`facts/press.yaml\` — \`press[]\`; \`facts/audiences.yaml\` — \`audiences\`
- \`facts/positioning.yaml\` — \`positioning.statement\` +
  \`positioning.geo.semanticAssociations\` (3-5 anchors)
- \`facts/faq.yaml\` — \`faq[]\` (3-20 question/answer pairs)
- \`facts/bios.yaml\` — \`bios[]\`; \`facts/headlines.yaml\` — \`headlines[]\`
- \`profiles/\` — generated output; never edit by hand
- \`.pascorc\` — workspace config (defaults)

Create a file when you declare its root; the scaffold ships the minimal set.

${AGENTS_MD_GUIDANCE}`;

const README_TEMPLATE = `# ${WORKSPACE_NAME}

This is a **person** workspace — an individual's professional facts.
The other flavor is a **brand** workspace (an organisation):
\`pasco init --flavor brand\`. Public docs:
https://github.com/ChristianLuciani/profile-as-code

Your facts live here as text-first YAML; the engine validates, checks drift and
renders per-platform texts. Facts are your own — this workspace is private by
default and never leaves your control.

## The cycle

\`\`\`sh
pasco init <dir>        scaffold a workspace (facts/, README.md, .pascorc, AGENTS.md);
                        two flavors: person (default, an individual) and brand
                        (an organisation, handle matrix + github-org) — --flavor brand
edit facts/*.yaml       the single source of truth — edit these, not profiles/
pasco validate          schema + drift + geo (warnings)
pasco build [platform]  write the per-platform artifacts
pasco check [platform]  the artifact vs the SSOT — runs LAST, after build
pasco status            is the artifact in sync?
\`\`\`

\`check\` compares the artifact on disk against the SSOT, so it runs last — after
\`build\`. \`pasco status\` answers "is the artifact in sync?" at any time.

## Files

Three grains, one per area — nothing nests one inside another:
\`facts/\` is identity, \`profiles/\` is generated output (its \`variants/\` subdir is input),
\`posts/\` is the stream.

- \`facts/*.yaml\` — identity facts, the SSOT (file name = root property; the contract is described in the [schema documentation](https://github.com/ChristianLuciani/profile-as-code/blob/main/schema/README.md))
- \`profiles/\` — generated outputs (created by pasco build; committed: they ARE the deploy artifacts)
- \`profiles/<platform>/variants/\` — chosen variant bodies (INPUT; preserved by build)
- \`posts/\` — the stream, created by \`pasco post\`: seeds + per-channel projections; never identity facts
- \`.pascorc\` — workspace config (defaults)

## Nested in a larger repo?

The default home is \`profile-data-<handle>\` — a folder you own; a git repo is
the recommended home. If this workspace lives inside a larger repo (e.g.
\`<repo>/presence/\`), write \`<repo>/.pascorc\` = \`{"workspace": "presence"}\` so
every command runs from the repo root with no \`--workspace\` flag.

## Skills

The platform playbooks ship with \`pasco\`, outside this workspace. Run this from
the workspace root when you need to know what to write for a channel:
\`pasco skills:export .pasco-skills\` copies them in; each channel lands under
\`.pasco-skills/<platform>/\`, where you can read its guidance.
The copy is disposable: add it to .gitignore if you do not want it committed
(re-running needs \`--force\`).

## Workflow

\`\`\`sh
pasco validate          # schema (fail) + drift/geo (warn)
pasco build github-readme --lang en   # write the artifact
pasco check             # compare it against the SSOT — runs LAST, after build
pasco status            # is the artifact in sync?
pasco refine github-readme --variants 3   # agent-driven variants (template + --choose)
\`\`\`

See the [CLI reference](https://github.com/ChristianLuciani/profile-as-code/tree/main/packages/cli#readme) for the full command reference, including what \`check\` compares against \`facts/\`, the order \`build\` chooses an artifact, and where the per-platform character caps come from.
`;

const BRAND_README_TEMPLATE = `# ${WORKSPACE_NAME}

This is a **brand** workspace — an organisation's facts: identity, the handle
matrix, and the brand blocks. The other flavor is a **person** workspace (an
individual): \`pasco init <dir>\` (the default flavor). Public docs:
https://github.com/ChristianLuciani/profile-as-code

The brand's facts live here as text-first YAML; the engine validates, checks
drift and renders brand surfaces. Private by default.

## The cycle

\`\`\`sh
pasco init <dir>        scaffold a workspace (facts/, README.md, .pascorc, AGENTS.md);
                        two flavors: person (default, an individual) and brand
                        (an organisation, handle matrix + github-org) — --flavor brand
edit facts/*.yaml       the single source of truth — edit these, not profiles/
pasco validate          schema + drift + geo (warnings)
pasco build [platform]  write the per-platform artifacts
pasco check [platform]  the artifact vs the SSOT — runs LAST, after build
pasco status            is the artifact in sync?
\`\`\`

\`check\` compares the artifact on disk against the SSOT, so it runs last — after
\`build\`. \`pasco status\` answers "is the artifact in sync?" at any time.

## Files

Three grains, one per area — nothing nests one inside another:
\`facts/\` is identity, \`profiles/\` is generated output (its \`variants/\` subdir is input),
\`posts/\` is the stream.

- \`facts/*.yaml\` — the brand profile, identity facts (file name = root property; the contract is described in the [schema documentation](https://github.com/ChristianLuciani/profile-as-code/blob/main/schema/README.md))
- \`profiles/\` — generated outputs (github-org README is the first deploy artifact; pasco build also writes manual-paste files)
- \`profiles/<platform>/variants/\` — chosen variant bodies (INPUT; preserved by build)
- \`posts/\` — the stream, created by \`pasco post\`: seeds + per-channel projections; never identity facts
- \`.pascorc\` — workspace config (defaults)

## Nested in a larger repo?

The default home is \`profile-data-<brand-slug>\` — one workspace per identity; a
git repo is the recommended home. If this workspace lives inside a larger repo
(e.g. \`<repo>/presence/\`), write \`<repo>/.pascorc\` = \`{"workspace": "presence"}\`
so every command runs from the repo root with no \`--workspace\` flag.

## Skills

The platform playbooks ship with \`pasco\`, outside this workspace. Run this from
the workspace root when you need to know what to write for a channel:
\`pasco skills:export .pasco-skills\` copies them in; each channel lands under
\`.pasco-skills/<platform>/\`, where you can read its guidance.
The copy is disposable: add it to .gitignore if you do not want it committed
(re-running needs \`--force\`).

## Workflow

\`\`\`sh
pasco validate                # schema (fail) + drift/geo (warn)
pasco build github-org --lang en   # write the org README (git deploy)
pasco check                   # the artifact vs the SSOT + handle matrix — runs LAST, after build
pasco status                  # is the artifact in sync?
\`\`\`

See the [CLI reference](https://github.com/ChristianLuciani/profile-as-code/tree/main/packages/cli#readme) for the full command reference, including what \`check\` compares against \`facts/\`, the order \`build\` chooses an artifact, and where the per-platform character caps come from.
`;

/**
 * The scaffolded `.pascorc` — JSON, not YAML. Two floors are written at BIRTH:
 *  - `engine` (#434) equals the installed CLI version, so "absent" is
 *    unreachable for a workspace born from this scaffold. A hand-written floor
 *    can be forgotten, typed wrong, or left behind by the upgrade that changed
 *    the contract; a birth-time declaration cannot.
 *  - `contract` (#439) equals the profile contract this build validates. It is
 *    what `pasco doctor --contract-delta` diffs against after an upgrade, so the
 *    workspace can say WHICH minors it has not adopted; without it that question
 *    has no floor and the delta is unanswerable (doctor reports `absent`).
 *    Always written: the schema version is exact even for a pre-release build.
 */
export function pascorcTemplate(
  engineVersion: string,
  contractVersion: string,
  lang: Lang = "en",
): string {
  const floor = engineFloorFor(engineVersion);
  // A pre-release build declares no ENGINE floor (see `engineFloorFor`): the
  // scaffold must never pin a version the published engine cannot satisfy.
  const engine = floor === null ? "" : `  "engine": "${floor}",\n`;
  return `{
  "workspace": ".",
${engine}  "contract": "${contractVersion}",
  "defaults": { "lang": "${lang}", "variants": 3 },
  "diff": { "tagPattern": "release-*" }
}
`;
}

export interface InitArgs {
  cwd: string;
  dir?: string;
  flavor?: Flavor;
  /** `--lang <l>` (#579): the default language written to `.pascorc`
   *  `defaults.lang` at birth. Absent = `en`. A flag, never a locale inference. */
  lang?: string;
}

const BRAND_FILES: Record<string, string> = {
  "identity.yaml": BRAND_IDENTITY_TEMPLATE,
  "socialHandles.yaml": BRAND_SOCIAL_HANDLES_TEMPLATE,
  "newsletter.yaml": BRAND_NEWSLETTER_TEMPLATE,
  "podcast.yaml": BRAND_PODCAST_TEMPLATE,
  "press.yaml": BRAND_PRESS_TEMPLATE,
  "audiences.yaml": BRAND_AUDIENCES_TEMPLATE,
  "positioning.yaml": BRAND_POSITIONING_TEMPLATE,
  "faq.yaml": BRAND_FAQ_TEMPLATE,
  "bios.yaml": BRAND_BIOS_TEMPLATE,
  "headlines.yaml": BRAND_HEADLINES_TEMPLATE,
  "flavor.yaml": FLAVOR_BRAND_TEMPLATE,
};

/** The nearest enclosing git repository root at or above `dir` (`.git` may be a
 *  directory or a worktree pointer file), or null. Bounded by the filesystem root. */
function findGitRoot(dir: string): string | null {
  let current = resolve(dir);
  for (;;) {
    if (existsSync(join(current, ".git"))) return current;
    const parent = dirname(current);
    if (parent === current) return null;
    current = parent;
  }
}

/** `pasco init [dir] [--flavor person|brand] [--lang <l>]` — scaffold into <dir> (default: cwd). Refuses to overwrite. */
export function runInit(args: InitArgs): number {
  const dir = resolve(args.cwd, args.dir ?? ".");
  const factsDirPath = join(dir, FACTS_DIR);
  const legacyDir = join(dir, LEGACY_FACTS_DIR);
  const brand = args.flavor === "brand";
  // #579: the birth lang is a FLAG, never a shell-locale inference (which would
  // change generated bytes invisibly) — and it is announced on success.
  const lang: Lang = args.lang === undefined ? "en" : parseLang(args.lang);

  if (existsSync(factsDirPath)) {
    return report("init", false, EXIT.FAIL, {
      error: { kind: "exists", message: `refusing to scaffold: ${factsDirPath} already exists` },
    });
  }
  if (existsSync(legacyDir)) {
    // D30: scaffolding facts/ next to a legacy content/ would produce a
    // workspace that fails to load on every command (both directories is a
    // LoadError). The existing workspace needs the rename, not a scaffold.
    return report("init", false, EXIT.FAIL, {
      error: {
        kind: "exists",
        message: `refusing to scaffold: ${legacyDir} already exists (D30) — this is an existing workspace: run pasco migrate --facts-dir instead of init`,
      },
    });
  }

  const files = brand
    ? { ...BRAND_FILES, "checks.yaml": DEFAULT_CHECKS_YAML }
    : { "identity.yaml": IDENTITY_TEMPLATE, "checks.yaml": DEFAULT_CHECKS_YAML };

  const targets: { path: string; content: string }[] = [
    ...Object.entries(files).map(([name, content]) => ({
      path: join(factsDirPath, name),
      content,
    })),
    { path: join(dir, "README.md"), content: brand ? BRAND_README_TEMPLATE : README_TEMPLATE },
    {
      path: join(dir, "AGENTS.md"),
      content: brand ? BRAND_AGENTS_MD_TEMPLATE : AGENTS_MD_TEMPLATE,
    },
    {
      path: join(dir, ".pascorc"),
      content: pascorcTemplate(CLI_VERSION, PROFILE_SCHEMA_VERSION, lang),
    },
  ];
  for (const t of targets) {
    if (existsSync(t.path)) {
      return report("init", false, EXIT.FAIL, {
        error: { kind: "exists", message: `refusing to overwrite existing file: ${t.path}` },
      });
    }
  }

  mkdirSync(factsDirPath, { recursive: true });
  for (const t of targets) writeFileSync(t.path, t.content);

  section(`scaffolded ${WORKSPACE_NAME} workspace (flavor: ${brand ? "brand" : "person"})`);
  // #565: the flavor is announced — the one written AND the command for the other.
  line(
    brand
      ? "  flavor: brand — a person workspace (the default) is: pasco init <dir>"
      : "  flavor: person (the default) — a brand/org workspace is: pasco init --flavor brand <dir>",
  );
  // #566: the one-line default answer to "where do I put it and what do I call it".
  line(
    brand
      ? "  default home: profile-data-<brand-slug> — one workspace per identity; a git repo is the recommended home"
      : "  default home: profile-data-<handle> — a folder you own; a git repo is the recommended home",
  );
  for (const t of targets) line(`  created ${t.path}`);
  // #566: a workspace nested inside an existing repo gets the two-line pointer
  // setup — printed, never written outside the scaffolded directory (D14).
  const gitRoot = findGitRoot(dir);
  if (gitRoot !== null && gitRoot !== dir) {
    const subdir = relative(gitRoot, dir).split(sep).join("/");
    const pointer = join(gitRoot, ".pascorc");
    if (existsSync(pointer)) {
      line(
        `  nested in repo ${gitRoot}: ${pointer} already exists — point its "workspace" at "${subdir}" to run from the repo root`,
      );
    } else {
      line(`  repo setup 1/2: this workspace lives at ${gitRoot}/${subdir} (already created)`);
      line(
        `  repo setup 2/2: write ${pointer} = {"workspace": "${subdir}"} — then every command runs from the repo root with no --workspace flag`,
      );
    }
  }
  // #579: the default lang is announced, never silent — with the one-line override.
  line(
    args.lang === undefined
      ? `  default lang: ${lang} (written to .pascorc) — override: edit .pascorc "defaults.lang" or pass --lang <l> to any command`
      : `  default lang: ${lang} (from --lang ${lang}, written to .pascorc) — override: edit .pascorc "defaults.lang" or pass --lang <l> to any command`,
  );
  line(
    brand
      ? `  next: pasco validate && pasco build github-org --lang ${lang} && pasco check && pasco status`
      : `  next: pasco validate && pasco build github-readme --lang ${lang} && pasco check && pasco status`,
  );

  return report("init", true, EXIT.OK, {
    data: {
      workspace: dir,
      flavor: brand ? "brand" : "person",
      lang,
      created: targets.map((t) => t.path),
    },
  });
}

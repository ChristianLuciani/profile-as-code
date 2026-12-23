# profile-as-code — User Guide

From zero to a maintained, versioned professional profile: install the engine,
create your data workspace, load your facts for the first time, keep entries
updated, and stay in sync as the engine evolves.

> New here? [START-HERE.md](START-HERE.md) picks the route by who you are; this
> guide is the reference those routes read.
>
> Audience: a **user** of the engine (not an engine contributor). Contributor
> docs live in [CONTRIBUTING.md](../CONTRIBUTING.md); the product contract is
> [SPEC.md](SPEC.md). This guide tracks `pasco` at `@profile-as-code/cli@0.6.0`
> — release `v0.6.0` (cut with the `v0.6.0` tag; the npm publish of that release is the runbook's
> irreversible step — `docs/ci-cd.md` §Releasing; #113, #207).
> Keep that claim in its canonical form: the release barrier
> (`scripts/site-check/version-check.mjs`) fails the publish when it disagrees
> with `packages/cli/package.json`.
> The [CLI's command/status table](../packages/cli/README.md) is authoritative
> on which commands are still partial; SPEC §12 holds the milestone roadmap.

> **Before you start — what you actually need.** Only two things are non-negotiable:
> a terminal and **Node.js ≥ 22**. Everything else depends on the on-ramp you take.
> Your workspace is **a folder** — a repo is the **recommended** place to keep it, not a
> requirement ([SPEC §9](SPEC.md)). Pick the on-ramp that fits what you have:
>
> | On-ramp | What it sets up | Automation + history | Account + repo |
> |---|---|---|---|
> | **A — template repo** *(recommended)* | the complete example workspace (§3 Option A) | yes — GitHub Actions + hosted history | **required** |
> | **B — local, `pasco init`** | a minimal, validating folder in seconds (§3 Option B) | **no** — nothing runs on a change and nothing versions it for you | **none** |
> | **C — bring your own storage** | the same `pasco init` scaffold, at a path you choose — disk, a synced folder, another git host (§3 Option C) | same as B | **none** |
>
> B and C are **peers** and keep the whole `pasco` command set except `diff`
> (which needs a git history); what they lose is the template's automation and its
> history. The npm package `@profile-as-code/cli` is **public**, so B and C need
> **no repo access at all** — that is the path this guide documents for a reader
> who has, or wants, no GitHub repo. The template repo is **public** (verified
> 2026-10-23), so on-ramp A resolves for a stranger ([STANDARDS](STANDARDS.md),
> community item 10). The **hosted** path — a profile published by us, reached
> with no account and no terminal — is a declared **v1 non-goal**: none of these
> on-ramps reaches it, and its reopening trigger lives in [SPEC §2](SPEC.md).
> M5 is a consumption renderer, not a hosted onboarding (SPEC §12).

---

## 0. Mental model (30 seconds)

One product, one workspace folder. You never put your data in the product.

| Thing | What it is | Who owns it | You touch it? |
|---|---|---|---|
| `profile-as-code` (this repo) | The **engine**: schema, core, CLI `pasco`, renderers, platform skills | Product (public) | Install it, update it — never put your data here |
| `profile-data-<username>` | **Your** workspace: facts as YAML, generated outputs, changelog — a **folder**; a repo is the recommended place to keep it, not a requirement | You (private by default) | Yes — this is where you edit everything |

Core principles (SPEC §5 decisions, abbreviated):

- **Facts vs storytelling.** Dates, roles, DOIs, projects are deterministic data
  (schema + drift-check). Prose (bios, headlines) is generated per platform, in
  variants **you** choose.
- **The schema is the contract.** `schema/profile.schema.json` — every
  `facts/*.yaml` file must satisfy it. `pasco validate` is the judge.
- **The engine never owns your data.** It reads your workspace by configured
  path (D14) and never edits your `facts/*.yaml` facts — the only file it
  writes there is the variant you pick with `pasco refine --choose`
  (→ `facts/active.yaml`). Generated outputs are separate: `profiles/` (§5),
  the `facts/deployments.yaml` ledger and `CHECKLIST.md` (§7).
- **GEO is consistency.** An LLM that reads your LinkedIn and your GitHub must
  find identical facts — contradictions get you filtered out. That is why the
  engine checks drift across platforms.
- **Agent-first & harness-ready.** Built from the ground up for execution by AI agents
  and harnesses (Claude Code, Pi, DeepSeek Harness, Cursor, Windsurf). Structured `--json`
  payloads across all inspection commands, deterministic exit codes, and comment-preserving
  atomic edits (`pasco edit`) ensure agents never corrupt YAML files or hallucinate schema structures.
- **Codified platform intelligence (Skills).** 14 bundled platform skills (`skills/`)
  encode official character constraints, ranking algorithms, and SEO/GEO nuances, ready to
  export into agent harnesses via `pasco skills:export`.

### What this costs you

Every model above trades something for something. This is that trade in plain terms — the price
is part of the design, not a defect list, and each row names the decision that sets it:

| You get | You pay | Decided in |
|---|---|---|
| **One source, many surfaces** — you edit YAML once and every platform text derives from it | You cannot hand-tune a surface, and a platform's shorter cap wins over your prose (it is enforced while you write, §6) | D11 · D22 · §6 |
| **The schema fails before the world does** | A typo blocks `build`, not only `validate`; a closed vocabulary has no `other`, so an uncommon value means fitting the known set or waiting for a release; and some violations still do not say how to fix themselves (#569) | D12 · `schema/` |
| **Nothing publishes by omission** | Every `visibility`-bearing row starts `private`; you decide per row, and the first `private → public` flip is refused once with a digest you must supply again | D27 · D28 |
| **Offline and deterministic** — same input, same bytes, no account | The engine never verifies what it cannot see: no link liveness, no address deliverability, no "did the platform actually publish it?" — that is your step 6 | D19 |
| **No cross-identity drift** | One identity per workspace: a second identity — or a second legal entity — is a second workspace, and facts are not shared between them | D14 · SPEC §17.2 |
| **The engine never owns your data** | You run the commands. On-ramps B and C have no automation: nothing validates on a change and nothing versions it for you | D14 · SPEC §9 |

**Not in the contract yet, so not in your workspace:** a company's outward-facing role mailboxes
(`legal@`, `billing@`, `support@`) have a single field — `identity.email` — so that map currently
lives outside the workspace. The reasoning, the options and the price of modelling it are in the
[contact-points decision record](contact-points.md) (a proposal, not ratified); the tracker, not this
guide, owns its status.

## 0.5 The full cycle of one change

Every change walks seven steps, and the sections below grew up around them rather
than stating them: editing, validating and publishing lived in three places that
never named the seam between step 3 and step 4 — where a green `validate` stops
meaning "published".

| # | Step | Command | The question it answers |
|---|---|---|---|
| 1 | **Edit** one file, one root property | `nano facts/<block>.yaml` | what do I actually want to say? ([§4.4](#44-your-first-edit-without-an-editor)) |
| 2 | **Validate** the source of truth | `pasco validate` | is this schema-valid, and does it drift from my other platforms? ([§5](#5-validate--build)) |
| 3 | **Build** the artifact | `pasco build <platform>` | what exact bytes go to the platform? ([§5](#5-validate--build)) |
| 4 | **Publish** it | paste, or PR the artifact into `<you>/<you>` | is the platform showing the new text? ([§7](#7-deploy)) |
| 5 | **Mark** the deploy | `pasco status --mark <ledgerKey> <platform>` | which artifact is live, and is it stale? ([§7](#7-deploy)) |
| 6 | **Verify** (opt-in) | `pasco status --verify` | is this surface *certified* — did a live check actually see it? ([§7](#7-deploy)) |
| 7 | **Tag** the release | `git tag release-<date> && git push --tags` | what is the baseline for the next `pasco diff`? ([§6](#6-add-entries--update-content)) |

Steps 4–6 repeat **per surface**: you publish to LinkedIn, then to the GitHub
profile, and each one gets its own mark. `pasco status` is the per-surface answer;
`pasco status --json` adds the derived view per surface in `data.publication[]`
(`sync`, `artifact`, `limits`, `units`) — does the built artifact still match the
SSOT, and does a platform truncate the text.

---

## 1. Prerequisites

Scope the tools to the on-ramp you are taking — only the first row is needed by
**every** on-ramp:

| Tool | Version | Check | Needed for |
|---|---|---|---|
| Node.js | >= 22 | `node -v` | **every on-ramp** |
| git | any recent | `git --version` | §2 Option B (source install) · §3 Option A (clone your workspace) · `pasco diff` · §7 git/API deploys |
| pnpm | >= 9 | `pnpm -v` | §2 Option B (source install) only |
| GitHub CLI (`gh`) | any recent, authenticated | `gh auth status` | §3 Option A only — creating the workspace from the template |

`pasco` is a Node CLI built from TypeScript — no database, no server, no
accounts. §3 Option A uses `gh` to create the workspace from the template and
`git` to clone it, with SSH or HTTPS credentials configured for your account.
§3 Option B (`pasco init`) needs neither `gh` nor a GitHub account, and **§3
Option C needs nothing beyond Node ≥ 22** — it is the same `pasco init`
scaffold, written into the storage you already use.

Repo access is a prerequisite of the source and template paths, not of npm: §2
Option B clones the engine repo and §3 Option A clones the template, so both need
a git remote and, to push your own copy, an account. The **template is public**
(verified 2026-10-23), so Option A no longer fails for a reader without access
(STANDARDS item 10; see the table under "Before you start"); the engine repo's
own visibility statements are reconciled separately (#293). §2 Option A installs
from the public npm registry, and **§3 Options B/C work end-to-end from it**: no
repo, no account, nothing to clone.

---

## 2. Install the `pasco` CLI

Two paths. **Option A is the intended path for users** (published on npm);
**Option B builds from source** (contributors, or pinning an unreleased commit).

### Option A — Install from npm registry (the user path)

The `@profile-as-code/cli` package is published on the **npm registry** and can be installed with any compatible package manager.

```sh
# Recommended (npm comes with Node.js):
npm i -g @profile-as-code/cli    # the package
pasco --version                  # the bin — expect 0.6.0
```

> **Tip:** You can also use pnpm or yarn if you prefer:
> ```sh
> pnpm add -g @profile-as-code/cli
> # or
> yarn global add @profile-as-code/cli
> ```

One global install: no clone, no build, nothing written outside the package manager prefix.
`@profile-as-code/cli` is the **package**; `pasco` is the **bin** it provides.

> **Status**: `@profile-as-code/cli@0.6.0` is **published** and tagged `latest`
> (published 2026-11-18T17:02:01Z; `npm view @profile-as-code/cli version` → `0.6.0`,
> checked 2026-11-18; the `v0.6.0` tag push is the publish, §Releasing)
> [OFICIAL] [WEB: registry.npmjs.org]. Earlier publications stay dated records: `0.4.0`
> (2026-11-04), `0.3.7` (2026-10-31), `0.3.6` (2026-10-27), `0.3.5` (2026-10-24; tag
> `v0.3.5` → `c69e6b7`), `0.3.0` (2026-10-11; tag `v0.3.0` → `21e4cde`).
> Caveat, closing (#293): the engine repo is **public** (measured 2026-10-24) — `repository.url`
> resolves for any reader now. The 0.3.0 tarball was published over OIDC while the source
> repository was private; provenance attestations require a public source repo, so it carries
> **none** (registry `dist.attestations` absent when checked 2026-10-24) and stays a permanent
> record. The 0.3.5 release, published after the repo went public, carries npm-publish
> attestations + SLSA provenance v1 (STANDARDS §Order ratified 2026-10-03)
> [OFICIAL] [WEB: registry.npmjs.org, checked 2026-10-26]. The key migration itself is **done**
> ([#80](https://github.com/ChristianLuciani/profile-as-code/issues/80) closed; token deleted
> in npm and GitHub).
>

### Updating pasco (upgrade)

```sh
npm i -g @profile-as-code/cli@latest     # npm (or: pnpm add -g @profile-as-code/cli@latest)
pasco --version                          # must match `npm view @profile-as-code/cli version`
```

After the upgrade, in the workspace:

```sh
pasco doctor     # engine · schema · workspace on one line; flags contract drift
pasco migrate    # if the release moved the contract (schema v2.0: visibility) — idempotent
pasco validate   # schema + drift + geo
pasco audit      # findings only (D31 highlightRefs grading included since 0.6.0)
pasco build      # rebuild the profiles
```

#### Troubleshooting: `pasco --version` still shows the old version after upgrading

Two global installs can coexist — npm's prefix (`npm prefix -g`, e.g. `~/.local`) and
pnpm's `PNPM_HOME` (e.g. `~/Library/pnpm`) — and `PATH` silently picks the older bin.
Diagnose and fix (case measured 2026-11-18, macOS: pnpm global added over an npm global):

```sh
which -a pasco                        # every pasco on PATH, in resolution order
readlink -f "$(which pasco)"          # which installed package the winning bin points at
npm rm -g @profile-as-code/cli        # remove the stale npm global (sudo if it was global-root)
hash -r && source ~/.zshrc            # drop the shell's command-path cache, reload PATH
pasco --version                       # now the upgraded version
```

If you cannot (or do not want to) fix the globals, pin per invocation — this always runs
the published version regardless of PATH:

```sh
npx -y @profile-as-code/cli@latest --version
pnpm dlx @profile-as-code/cli@latest --version
```

Caveat right after a publish: `npm view` can serve a stale CDN cache for a short while;
if the version looks wrong, read the registry document directly:

```sh
node -e "fetch('https://registry.npmjs.org/@profile-as-code%2fcli').then(r=>r.json()).then(d=>console.log(d['dist-tags']))"
```
>
> Why the names (the names were checked 2026-09-30): the bin was renamed `pac` → `pasco`
> (issue #38) because an unrelated npm package named `pac` already ships a `pac`
> binary (`pac@1.0.0`, published 2015-04-26, still latest), while `pasco` itself
> was unclaimed (`404` at the time) — so there is no global-install bin conflict.
> `pasco` is now claimed by the real `v0.3.0` publish (2026-10-11), so no
> placeholder reservation is needed.

### Option B — from source

```sh
# 1. Clone the engine (the product repo — public, #293 measured 2026-10-24:
#    cloning needs no access; pushing needs write)
git clone https://github.com/ChristianLuciani/profile-as-code.git
cd profile-as-code

# 2. Install workspace dependencies (pnpm monorepo)
pnpm install

# 3. Build the CLI (also builds core — the CLI consumes it, never re-implements it)
pnpm --filter @profile-as-code/cli build
# → packages/cli/dist/index.js
```

Make `pasco` callable from anywhere (pick one):

```sh
# symlink into a PATH dir (recommended)
mkdir -p ~/.local/bin
ln -s "$(realpath packages/cli/dist/index.js)" ~/.local/bin/pasco
# make sure ~/.local/bin is in your PATH (add to ~/.zshrc if needed)

# alias
alias pasco='node /absolute/path/to/profile-as-code/packages/cli/dist/index.js'
```

### Verify

```sh
pasco --version   # what you installed — must match `npm view @profile-as-code/cli version`
pasco --help      # command list + exit-code contract
```

`--help` prints `init`, `validate`, `doctor`, `migrate`, `build`, `preview`, `edit`, `diff`, `refine`,
`check`, `audit`, `discover`, `entity`, `cite-check`, `post`, `status`, `presence`,
`release plan`, `log`, `achievements`, `export profile`, `export ai-policy` and
`skills:export`, `sync`, plus the exit-code contract: `0` ok · `1` schema or
workspace failure (or a data finding that blocks the command — `pasco edit` exits
`1` when the address is not exactly one row, the target is read-only or stale, the
validation refuses the write, or the preview does not change the published
artifact, `pasco audit` exits `1` on a `FAIL` finding, `pasco entity` exits `1`
when the entity has no declared `@id`, `pasco export ai-policy` exits `1` on an
unsourced or stale crawler list, on a `--check --file <robots.txt>` whose
agent↔group map disagrees with the registry (one finding per crawler) or whose file
cannot be read, or on a refused write, and `pasco cite-check` exits
`1` when the workspace or its input path cannot be read) · `2` usage error (for
`pasco cite-check`, malformed NDJSON is `2` too — a silent skip would change the
rate it exists to measure). `pasco status --help` covers the deploy
ledger and its opt-in live check (`--mark`, `--verify`, `--write-checklist`,
`--completeness`). Which of those commands are still partial is stated in the
[CLI's command table](../packages/cli/README.md).

> Updating the engine later? See [§8.2](#82-update-the-engine).

---

## 3. Create your workspace (`profile-data-<username>`)

You need a place for your facts. It is **a folder** — a repo is the recommended
place to keep it, not a requirement (SPEC §9). Three on-ramps, three capability
profiles:

| On-ramp | Sets up | Automation + history | Account + repo |
|---|---|---|---|
| **A — template repo** *(recommended)* | the full example workspace | yes — GitHub Actions + hosted history | **required** |
| **B — `pasco init`** | a minimal validating folder in seconds | **no** — nothing runs on a change; nothing versions it | **none** |
| **C — bring your own storage** | nothing — the folder lives where you already work | same as B | **none** |

### Option A — the template repo (recommended)

This is the on-ramp with the complete package: full commented example, operational
docs, licence, and repo automation. It requires a GitHub account and a repo — if you
have neither and do not want one, skip to Option B or C.

[`ChristianLuciani/profile-data-template`](https://github.com/ChristianLuciani/profile-data-template)
is a GitHub template repository with a complete, documented example (a fictional
person) plus `CHANGELOG.md` and `CHECKLIST.md` already wired for the workflow.

1. Create your workspace from the template — CLI (recommended):

   ```sh
   gh repo create profile-data-<username> \
     --template https://github.com/ChristianLuciani/profile-data-template \
     --private
   ```

   Or on GitHub: **Use this template**, then rename the result to
   **`profile-data-<username>`** and make it **private**:

   ```sh
   gh repo edit <you>/profile-data-<username> --visibility private \
     --accept-visibility-change-consequences
   # (or Settings → General → Danger Zone → Change visibility)
   ```

   Your data is yours — private by default.
2. Clone it locally (SSH needs a configured key; if port 22 is blocked, use
   the HTTPS URL — `git clone https://github.com/<you>/profile-data-<username>.git`):

   ```sh
   git clone git@github.com:<you>/profile-data-<username>.git
   cd profile-data-<username>
   ```

The template ships every content file as a commented example — replace the
fiction with your own facts (see §4).

### Option B — `pasco init` (minimal local scaffold, no account)

```sh
pasco init ~/profile-data-<username>              # person flavor (default)
pasco init ~/profile-data-<username> --flavor brand   # commercial/brand identity (D15)
```

`pasco init` scaffolds a minimal, `pasco validate`-clean skeleton and **refuses to
overwrite** anything that exists:

| Flavor | What it creates |
|---|---|
| `person` (default) | `facts/identity.yaml` + `facts/checks.yaml` + `README.md` + `.pascorc` |
| `brand` | `facts/{identity,socialHandles,newsletter,podcast,press,audiences,flavor,checks}.yaml` + `README.md` + `.pascorc` |

`newsletter` and `podcast` are **flavor-neutral** (#481): the brand scaffold
creates them by default, and a `person` workspace may declare them too — a writer
with a newsletter does not need `--flavor brand`.

From inside the workspace, copy the channel skills and posting guidance in with
`pasco skills:export .pasco-skills`; they are what an agent reads to know what
to write for each platform.

Option B starts you nearly empty — you add the other blocks yourself as you
need them (they are optional; see §4). It is **minimal on purpose** (SPEC §9.2):
the complete package — licence, operational docs, automation — lives in the
template repo (Option A). The trade-off is explicit: **no automation and no
history** come with this on-ramp; everything else works the same. If you want
history, `git init` in the folder yourself; nothing sets it up for you.

### Option C — bring your own storage

The workspace is just files, so it can live wherever you already work: a local
folder, a synced cloud folder, or a git host other than GitHub. There is no
separate mechanism — you run the same scaffold at your own path:

```sh
pasco init /path/to/where-you-already-work/profile-data
```

Point `pasco init` at the folder you want (it refuses to overwrite an existing
`facts/`), or move a folder you already have to its new home. **Same
capabilities as Option B by construction** (validate / build / refine / check),
same absence of automation and history unless your storage provides them.

> **Which later sections assume a repo?** §7 (git/API deploys) and §8 (update loop)
> assume on-ramp A: they commit, tag and push. On on-ramps B/C the same loop works
> with the git steps replaced by your storage's own versioning — or dropped.
> The whole `pasco` command set is unaffected except `diff`, the one command that
> needs a git history of its own.

### Configure `.pascorc` (optional but useful)

`.pascorc` is JSON at the workspace root:

```json
{
  "workspace": ".",
  "engine": "0.4.0",
  "contract": "1.16",
  "defaults": { "lang": "en", "variants": 3 },
  "diff": { "tagPattern": "release-*" }
}
```

- `defaults.lang` — language used when `--lang` is not passed.
- `defaults.variants` — default for `pasco refine --variants N`.
- `diff.tagPattern` — the git tag pattern that marks a release (used by `pasco diff`).
- `engine` — **optional**: the minimum `pasco` version this workspace requires,
  written as exactly `MAJOR.MINOR.PATCH` (no `v`, `^`, `~`, `>=` or `*` — a
  lower bound only, not a semver range). `validate`, `build`, `preview` and
  `export profile` check it **before doing any work**: an older installed CLI
  exits `1` with the required version, the installed version and the upgrade
  command; a malformed value exits `1` naming the accepted syntax. **A new
  workspace declares this floor at birth**: `pasco init` writes `"engine"` with
  the installed CLI version itself, so the field is never added, typed or
  maintained by hand. Absent is reachable on a workspace born before that
  behavior, on one whose scaffold was hand-edited, and on a scaffold written by a
  pre-release build (which declares nothing rather than pinning an unreleased
  version) — it means no requirement, and
  `pasco doctor` names it `absent` instead of looking like a pass. The one-time
  fix for such a workspace is [§8.2.1](#821-upgrading-a-workspace-born-on-an-older-engine)
  step 3. When you invoke `pasco` from a directory whose `.pascorc`
  resolves your workspace (`"workspace": "sub"`), both that file and the
  workspace's own `.pascorc` are read and the **stricter** declaration wins; an
  explicit `--workspace` uses only the workspace's file. `pasco doctor` reports
  the same effective requirement in one line (and the file it came from); it
  does not replace the gate and exits `1` when unhealthy:

  ```sh
  pasco doctor
  # engine 0.3.7 · schema v1.15 · workspace /home/me/profile-data (valid) · requires engine >= 0.4.0 (NOT MET — upgrade: npm i -g @profile-as-code/cli@latest, declared in /home/me/profile-data/.pascorc)
  ```

  Contract: SPEC §7.6.
- `contract` — **written at birth, not by hand**: the profile-contract version
  your workspace was written against, as `MAJOR.MINOR` (e.g. `"1.16"`), set by
  `pasco init` from the contract the installed engine validates. It is the floor
  `pasco doctor --contract-delta` diffs against: after an upgrade that command
  prints every minor in between, the fields each added and the surface that reads
  them — the answer to "so what can I adopt now?". `build`/`preview` read it
  only to emit the migration notice (never to refuse); `validate` and
  `export profile` never read it. The one enforcement point is `pasco migrate`:
  a `>= 2.0` or malformed floor refuses to rewrite an absent `visibility` (the
  intentional private default), while an absent or `< 2.0` floor is legacy and
  migration is allowed. `doctor` reports an absent, malformed or ahead-of-engine
  floor as a state instead of guessing.
- **Schema v2.0 migration (D27)**: a row that omits `visibility` is **private**
  since v2.0. If your workspace predates that rule, run `pasco migrate` once —
  it writes `visibility: public` on the existing `credentials`, `artifacts`,
  `projects` and `experience` rows (comments and layout preserved; a second run
  is a no-op), so your published output does not change. On success it also
  writes `contract: "2.0"` into the workspace `.pascorc` (creating it if absent),
  so new rows stay private. Run it only on a legacy workspace: a `.pascorc` floor
  `>= 2.0` (or an invalid floor) makes `pasco migrate` refuse, because those rows
  are intentionally private — set `visibility: public` explicitly on the ones you
  want to publish. `pasco doctor --contract-delta` reports the rows still missing
  the field.

Workspace resolution order (D14): `--workspace <path>` flag → `.pascorc` →
current directory. With `workspace: "."`, run `pasco` from the workspace root and
you never need flags.

---

## 4. First data load

### 4.1 The golden rule: one file = one root property

Every file in `facts/` maps to one root property of the schema — the file
holds the value **directly**, with no wrapper key. `bios.yaml` contains the
`bios[]` array itself; `identity.yaml` contains the `identity` object itself.

| File | Root property | What goes in |
|---|---|---|
| `identity.yaml` | `identity` | name, location, photo, **`links[]`** — the canonical URL list; optional `nationality`; optional `definition` (v1.10 — the sentence an answer engine quotes, ≤ 160 chars) |
| `positioning.yaml` | `positioning` | statement, audiences, `geo` (semantic anchors, citations goal) |
| `bios.yaml` | `bios` | one entry per platform+lang+length: short/medium/long text |
| `headlines.yaml` | `headlines` | per platform + lang headline |
| `skills.yaml` | `skills` | name, level, keywords, `geoKeywords`, `platformWeights{}` |
| `experience.yaml` | `experience` | role, org, start/end, highlights (per lang) |
| `projects.yaml` | `projects` | name, status, description, links, keywords, `evidence[]` |
| `publications.yaml` | `publications` | title, venue, year, doi / url / authors, optional `kind` |
| `keywords.yaml` | `keywords` | `seo{platform:[]}` and `geo{associations, claims}` |
| `education.yaml` *(v1.1)* | `education` | formal education (degree, field, institution) |
| `languages.yaml` *(v1.1)* | `languages` | spoken languages + level |
| `faq.yaml` *(v1.10)* | `faq` | the citable answer surface: 3–20 Q&A pairs (`q` ≤ 90, `a` ≤ 320); a row without `source` is a claim |
| `releases.yaml` *(v1.15)* | `releases` | release events — version, date, the ledger units and surfaces each one changed |

**Give each canonical URL its role.** `links[].role` (`identity` | `realization` |
`aggregator`, v1.6/#103) is what structured data reads: `identity` marks the URLs that
*are* you (site, GitHub, LinkedIn), `realization` a thing you made, `aggregator` a
profile host. The `identity` role is worth real points — the 2026-10-19/20 dogfood run
moved structured-data from 80 to 100 with that one line (#260).

Brand flavor (D15) adds: `socialHandles` (handle matrix with claim status),
`newsletter`, `podcast`, `press`, `audiences`, and org-identity fields in
`identity.yaml` (`orgName`, `logo`, `mission`, `tagline`, `brandVoice`,
`established`). Every workspace declares its flavor in `facts/flavor.yaml`
(default `person`).

**Nationality is a code, not a country name.** `identity.nationality` (v1.13/#334) takes
the ISO 3166-1 **alpha-2** code in uppercase — `VE`, never `ve`, `Venezuela` or `VEN`
(the schema rejects all three). Keep residence in `location`; nationality is the
citizenship fact. It maps to schema.org `Person.nationality` (a `Country` node) on the
generated JSON-LD — Person-only: a brand workspace validates it but the Organization
node carries no `nationality`. It is optional and does not change your GEO score when
absent:

```yaml
# facts/identity.yaml
name: Elena Vasquez
location: Madrid, Spain   # where you live
nationality: VE           # ISO 3166-1 alpha-2 (citizenship)
```

### 4.2 Rules that save you pain

1. **Every text field is a language map.** EN is required; ES/FR optional.

   ```yaml
   statement:
     en: I build spec-driven AI systems that ship.
     es: Construyo sistemas de IA spec-driven que se entregan.
   ```

2. **Proper nouns are never translated.** Organizations, institutions, venues
   and people names are plain strings — identical in every language. Translating
   a name changes the fact (SPEC §11) and breaks GEO consistency.

   ```yaml
   # correct
   org: Universidad de Buenos Aires
   # wrong — schema rejects a langMap here
   # org: { en: University of Buenos Aires }
   ```

3. **`identity.links` is the single source of URLs.** Renderers never emit a
   URL that is not listed there (the drift rule). Add every platform once:

   ```yaml
   links:
     - platform: github
       label: GitHub
       url: https://github.com/you
     - platform: linkedin
       label: LinkedIn
       url: https://linkedin.com/in/you
   ```

4. **Facts are byte-exact.** Dates, DOIs, years, counts must be identical
   everywhere — that consistency *is* your citability by LLMs (GEO, SPEC §8).
5. **Verifiable claims carry evidence.** Projects may include `evidence[]`
   (sources/links backing a claim). Unverifiable claims get dropped by
   cite-aware systems.

### 4.3 The loop: edit → validate → repeat

Start minimal (identity + positioning is enough to begin), then add blocks:

```sh
pasco validate    # run this after EVERY edit
```

Two kinds of results (D12):

- **Schema violations → FAIL (exit 1).** Fix the YAML: the message names the root
  property — which is the file that carries it, 1:1 — and the offending value. The contract is non-negotiable — this is what
  makes everything downstream deterministic.
- **Drift / GEO findings → WARN (exit 0).** Facts that contradict across
  platforms or GEO gaps. These do not block you, but fix them: contradictions
  are exactly what gets a profile discounted by LLMs reading it.

Beyond shape, the contract guarantees: URLs are http(s)-only (a `javascript:`
value fails validation and never reaches a published profile), unknown
files/keys fail instead of being silently ignored, and `load()` refuses
duplicate entry ids and dangling cross-references.

`pasco validate` also prints a GEO **index** (0–100), one line per
section, and one line per code that has something to report (score `0` or
`n/a`). Before the number it prints its basis — *heuristic index over the
declared fields, not a measurement of citations* — and that is literal: nothing
in the engine observes what an answer engine cites. The number is a fixed
weighting of the fields you declare, so **it moves when you add data, not when
you get cited**; two workspaces are comparable, two different index versions
are not (the `basis` in `--json`, e.g. `geo-heuristic-v2`, is the version of the
weights that produced the number). It is a readiness reading, not a gate. A code
with nothing to measure is
**`n/a`** and carries no weight in the average — for example, `geo/evidence-claims`
is N/A until some project declares `evidence[]`, so adding a project without
evidence does not lower the index (evidence coverage is `pasco status
--completeness`). The number is still an average over what the workspace
declares, not a count of effort: adding a fact can move it either way when it
changes a ratio a code measures.

### 4.4 Your first edit, without an editor

You do not need an editor setup to start — `nano` is enough, and the only thing
that matters is **which file** you open. The block → file map is
[§4.1](#41-the-golden-rule-one-file--one-root-property); keep it visible for the
first few edits.

```sh
cd ~/profile-data-<username>
nano facts/identity.yaml     # name, location, links[] — the GEO anchor
# Ctrl-O, Enter, Ctrl-X
pasco validate
```

Three habits that prevent almost every first-run error:

1. **A block goes in its own file.** A `bios:` list pasted into `identity.yaml`
   fails with a schema error that names the root property (`identity`) and the
   unexpected key — one file carries exactly one root, so that root is your file.
   It is not a bug, it is the file. Paste it in `facts/bios.yaml`.
2. **One value, one line.** Multi-line YAML block scalars (`|`, `>`) are legal
   YAML, but `pasco edit` (epic #247) writes single-line scalars only: it refuses
   a block or multi-line value (and a `--set` containing a line break) — and an
   anchored/aliased scalar, which would silently change every alias — leaving the
   file untouched. Keep scalars single-line and the editor can always rewrite
   them with a one-line diff.
3. **Validate after each edit, not after five.** A schema failure names the root
   property and the value; five edits later, the message still names the root but you no
   longer remember which change caused it.

**Prove the write landed — the receipt.** An edit is not done when the command exits
`0`; it is done when you can read the value back. The cheap habit is a **receipt**:
the command plus one line that proves the effect. For `pasco edit` that line is the
command without `--set`, which prints the current value of the address:

```sh
pasco edit 'positioning.statement.en' --set '<the text you adopted>'
pasco edit 'positioning.statement.en'          # receipt: the text you wrote
grep -n '<the text you adopted>' facts/positioning.yaml   # receipt: the line in the file
pasco validate
```

With `nano` the receipt is the `grep`: no tool wrote the line, so the file has to
show it.

```sh
nano facts/identity.yaml
grep -n 'definition' facts/identity.yaml     # receipt: the line you added
pasco validate
```

Why this is not paranoia: a pasted shell block can lose a command and the run still
looks green (`zsh: command not found: #` from a comment, a `parse error near ')'`),
and the exit code of the *next* command says nothing about the edit. The engine
never sees what the shell dropped — the read-back is the only witness (#440).

**What `pasco edit` can address.** Seven fields. One is read-only, and the rest
of the contract is reached with an editor:

| Address | Field | Write |
|---|---|---|
| `positioning.statement.<lang>` | the positioning sentence, per language | yes |
| `headlines[platform=<p>,lang=<l>].text` | one headline row | yes |
| `bios[platform=<p>,lang=<l>,length=<len>].text` | one bio row (`short`/`medium`/`long`) | yes |
| `identity.definition.<lang>` | the canonical one-sentence definition, per language | yes |
| `faq[id=<slug>,lang=<l>].q` / `.a` | one answer row's question/answer, in one language | yes |
| `faq[id=<slug>].source` | the optional http(s) pointer backing that answer | yes |
| `identity.links[platform=<p>,label=<l>].url` | one link URL (`label` disambiguates two links on one platform) | **read-only** |

`faq[]` rows are selected by their stable `id`, never by array index; a repeated
`id` is ambiguous and the command refuses to choose. `q` and `a` are per-language
maps, so their `lang` selector is required, and an optional value the row does not
carry yet (`source`, or `q.es`) is a 0-row address: `edit` changes values, it
never creates them.

A **root the workspace does not declare yet** needs `pasco edit --create <root>`
first — the write is a byte-range splice over existing bytes, so it cannot create
`facts/faq.yaml` on its own (#435). `pasco edit --create faq` writes a three-pair
placeholder template (the schema floor), refuses when the root already exists
(idempotent), and `--create faq --check` previews it without writing. Replace every
`<placeholder>`: the engine never invents facts.

Those answer-engine fields are also the ones with published caps: `definition`
≤ 160 characters, `faq[]` 3–20 pairs with `q` ≤ 90 and `a` ≤ 320 — all enforced by
the schema and pre-flighted by `pasco edit` (an over-cap value is refused by
validation, not warned about like a platform's soft cap). Three
answer-surface rules are **not** schema: `q` must be unique per workspace, a
`definition` must contain the entity name, and `geoCheck` wants a `source` on
every `faq[]` row — JSON Schema cannot express any of the three, so `pasco
validate` still exits `0` on a duplicate `q` and the answer surface can score
`0` while validation passes. `pasco audit` is narrower: it reports a row as
`unsourced-claim` only when the row is *quantitative* (a number that carries a
unit, currency or percent marker) and `geo/faq-coverage` already scores `0`.

If the profile is live and your edit does not show up, you skipped step 4 of
[the cycle](#05-the-full-cycle-of-one-change) — `validate` never publishes.

---

## 5. Validate & build

```sh
pasco validate [--json]              # schema (FAIL, exit 1) + drift/geo (WARN, exit 0)
pasco build [platform] [--lang]      # deterministic base texts per platform+lang
pasco preview [--out <dir>] [--no-open]  # ONE self-contained HTML page, opened locally (#282)
pasco edit <contract-path> [--set <text> [--check]]  # read / preview / write one field (epic #247)
pasco edit --list [<block>]          # every contract path this workspace has, read-only (#411)
pasco contract [<dot.path>] [--json] # the contract on screen, offline (#568)
pasco diff [--json]                  # what changed since the last release tag
```

- `pasco build` without an argument renders **all** platforms; with
  `--lang` you pick the language slice (defaults to `.pascorc → defaults.lang`).
- **Publication is an authorized act (D28, [SPEC §7.11](SPEC.md)).** The first
  time a unit moves `private → public` since the last recorded egress, `pasco
  build` (and `export profile --all`) refuses once — exit `1`, nothing written —
  and prints the manifest digest; re-run the command with `--confirm <digest>`
  to authorize exactly that publication. A refusal writes nothing, so re-running
  is never a bypass.

  ```sh
  pasco build github-readme                       # exit 1 on a private → public flip; prints sha256:…
  pasco build github-readme --confirm sha256:…    # authorizes that exact publication once
  pasco export profile --all --confirm sha256:…   # same loop for a full SSOT export
  ```
- **The artifact is a function of the last `build`, and its path carries no
  language.** One path per surface (`profiles/<platform>/README.md` or
  `profiles/<platform>.md`) is written for the `lang` you built, so building
  another language **overwrites** it — the `es` artifact does not survive a
  later `en` build. That is right for GitHub (one README per repo); for the
  paste surfaces it means re-build before pasting the other language (#420).
- Platforms with a **renderer** write deploy artifacts into your workspace:
  `profiles/<platform>/README.md`. There are nine today (github-readme,
  github-org for brand, and the seven paste/monetization adapters). A renderer
  writes only when its slice carries a body: with none it renders `""` and the
  platform is **unbuilt** (no file left behind).
- Renderer-less **manual surfaces with a bio row** write one file,
  `profiles/<platform>.md`, ready to paste (#239). A surface with only a
  headline still prints its slice in the terminal.
- **`profiles/` are committed** — they ARE the deploy artifacts — and are
  regenerated by `pasco build`. Never edit them by hand; your edits get overwritten.
- The rendered `github-readme` artifact ends with a **derived** completeness line,
  `Profile completeness: <pct>% — <satisfied>/<total>`, then the engine marker.
  `<satisfied>/<total>` counts catalog items **fully satisfied** — an item's own
  score is 0..1, so partial credit shows only in the weighted `%`; `0/5` next to a
  non-zero percentage is therefore normal, not a contradiction. The line ships
  **inside the artifact**, so readers of your GitHub profile see it — which is why
  it prints the **public** number (D27): the completeness of what a visitor can
  actually see, never of private rows they cannot.
  `pasco status --completeness` prints both (workspace and public) and expands the
  same items into the full checklist; change the policy in `.pascorc`
  `completeness`, never the generated line.
  `pasco build` reporting `0 base texts` means no bios/headlines for that
  platform+lang, not that no artifact was produced: a renderer still writes one
  from the declared facts.
- `pasco diff` compares the **committed** history of your workspace against the
  latest git tag matching `.pascorc → diff.tagPattern` (default `release-*`) and
  hints what belongs in `CHANGELOG.md`; when no tag matches the pattern it falls
  back to the first commit. Uncommitted edits do not appear — commit first.
  **Verified 2026-10-12:** the engine repo's release tag is `v0.3.0`, which does
  **not** match the default `release-*` pattern (`git tag -l 'release-*'` →
  empty; `packages/cli/src/commands/diff.ts`), so with the default config
  `pasco diff` still diffs against the first commit there — set
  `diff.tagPattern` to the tag convention your workspace uses.

All commands accept `--json` for machine-readable output, and `--workspace <path>`
to target a workspace other than the one in `.pascorc` — except `pasco contract`,
which reads the CLI's own contract and refuses `--workspace` (there is no
workspace to target).

---

### Read the contract itself (`pasco contract`, #568)

Before you break a rule to learn it, ask the engine. `pasco contract` prints
what the CLI's own contract says — offline, no workspace, no network — derived
from the profile schema, never a hand-written table (a parity test fails when
the projection and the schema disagree):

```sh
pasco contract                      # every root property: type · required/optional ·
                                    # flavor applicability · enum values · limits ·
                                    # one minimal valid example
pasco contract identity.links       # scope to a field or subtree
pasco contract identity.links.url   # arrays auto-descend into their items
pasco contract identity.definition  # a langMap + its per-lang value rows
pasco contract --json               # the same data, frozen shape, no prose
```

Each row answers the questions that otherwise cost a failed `validate`: which
platforms exist (`pasco contract socialHandles` prints the platform enum),
whether a `mailto:` is legal in `links[]` (`pasco contract identity.links.url`
prints the `^https?://` pattern), the max length of `identity.definition`
(160 chars per value), whether `identity.email` exists (it does —
`pasco contract identity` lists it), and the link `role` enum. The examples
are valid against the full `load()` gate — the schema layer plus the engine's
post-Zod checks — so a root row copied into your workspace passes
`pasco validate` (deeper scoped examples are schema-derived fragments;
`pasco validate` on the real workspace remains the authority). An unknown path
is a usage error (exit 2) that names the nearest existing path — including
inside map keys the root listing cannot enumerate
(`deployments.identity.github-readmee` suggests
`deployments.identity.github-readme`). Flavor
applicability comes from the schema's own narration: a leading
`(additive, brand)` description tag marks a brand-only block, inherited by its
children — JSON Schema has no flavor-conditional, so the tag is the
machine-readable signal.

### See it without publishing it (`pasco preview`, #282)

Your workspace is private, and Pages is not the answer: on personal plans the
published site is public, so a fork with Pages on publishes your data. What you
want is to **look** at the result, not to host it:

```sh
pasco preview                 # writes .pasco/preview/index.html and opens it
pasco preview --no-open       # writes it, opens nothing
pasco preview --out ./dist    # writes ./dist/index.html, opens nothing
```

It produces **one** self-contained HTML file — inline CSS, no `<script>`, no
external asset, no server — so it opens straight from disk with the network
unplugged, and nothing leaves your machine. The page has one section per surface
(`#github-readme`, `#linkedin`, …), each showing the text exactly as `pasco
build` would publish it (same variant → renderer → paste decision), the surfaces
your language does **not** publish (named with the reason), and the offline check
state. The header says when it was generated and from how many facts, so you can
tell a stale preview from a fresh one.

A **privacy gate** runs before the file is written and refuses the write (exit 1,
no file left behind) if the document would carry an absolute path from your
machine, a token or private key, an external asset, executable content, or a file
from outside your workspace. Media inside your workspace is embedded in the
file; media that lives outside it is never embedded.

`--out` is how CI produces the same file without publishing: the workflow
upload is **opt-in** (`workflow_dispatch`), uses no Pages, and the resulting
artifact is readable by anyone with access to the repository. Delete it if the
repository ever becomes public.

### The same words on two surfaces (`pasco check`, #462)

`pasco check` warns with `text/same-across-platforms` when two **different**
platforms carry the same `headline`, or a `bio` in the same `length` band. It is
the machine's only way to see the one mistake it can see here: a narrative copied
from one surface to another "for consistency". **Facts** (dates, numbers, URLs,
DOIs, your name and definition) are one and identical everywhere — a contradiction
there is a defect. **Narrative** (the reader, the emphasis, the order, the subset
a view keeps, the variant body) is written per surface: it may differ and it must
not be aligned. The rule is normative in SPEC §21.8; the shared statement every
skill cites is
[`skills/FACTS-VS-NARRATIVE.md`](https://github.com/ChristianLuciani/profile-as-code/blob/main/skills/FACTS-VS-NARRATIVE.md).

The finding is **advisory**: it names both platforms and the text kind, exits
`0` and never blocks a build — rewriting the copy for that surface's reader is a
judgment call the engine cannot make. `pasco check --json` exposes it as
`data.sameText`; the same platform across langs and `identity.definition` are
exempt. `pasco refine` names the same rule in its task template, pointing at the
target platform's skill for its reader and angle.

### A link with no badge (`pasco check`, #511)

A badge is drawn for a link whose `platform` names a registry row that carries icon metadata. That
set is wider than the schema's platform list: the `identity` link targets are registry rows too
(`github`, `orcid`, `scholar`, `website` badge like any member row). The icon — the badge's `logo`
identifier (usually a Simple Icons name), the brand color and the badge's label — is **engine data**, declared on the
platform's registry row, so it is not yours to set in the workspace (and no binary asset
is downloaded or shipped). `pasco check` reports `check/link-platform-icon` for any other value — a
name with no registry row at all (`myspace`), or a row that carries no icon (a backlog row, or a
member row no accessible source ships a mark for) — as a **warn** naming the platform and the link:
the badge is skipped, the link still renders as text, and nothing fails. `pasco check --json` exposes
it as `data.linkIcons`. `platform` is a free string, so this warn is never a workspace error to
silence by renaming the link to a platform that happens to draw a badge — a row without a mark is an
engine gap, and the rows the engine has no mark for are recorded by its coverage test, which fails if
a member row joins them unnoticed.

---

## 6. Add entries & update content

The routine never changes:

```sh
# 1. Edit facts/<file>.yaml
# 2. Validate
pasco validate
# 3. Build (regenerate outputs)
pasco build            # or a single platform: pasco build github-readme --lang en
# 4. Record the change
$EDITOR CHANGELOG.md # date + what changed + which platforms need re-paste
git add -A && git commit -m "feat: add <what>"
```

### Examples

> Match the file's existing list indentation when appending: the template
> indents list items by two spaces (`publications.yaml`, `projects.yaml`,
> `skills.yaml`, …) — `experience.yaml` is the exception (top-level items).
> The ledger row blocks (experience/projects/publications, plus education/press)
> take an optional `id` — the template's rows carry one, and a row without it
> shows as *untracked* in `pasco status` (§7). `skills.yaml` rows take no `id`.

**Add an experience entry** (`experience.yaml`):

```yaml
- id: exp-acme                     # optional: the ledger address in `pasco status` (§7)
  role:
    en: Senior AI Engineer
    es: Ingeniero de IA Senior
  org: Example Corp                 # proper noun — plain string, never a langMap
  start: "2024-03-01"               # ISO date, YYYY-MM-DD (not YYYY-MM)
  end: "present"                    # a date, or the string "present"
  highlights:
    en:
      - Shipped the spec-driven engine used by X teams.
      - Led migration to schema-first contracts.
```

**Add a publication** (`publications.yaml`) — DOI is the GEO anchor when you
have one; otherwise use `url` (with `authors`, a single string):

```yaml
  - id: pub-harness-readiness
    title: Agentic OSS Harness Readiness
    venue: arXiv
    year: 2026
    kind: preprint                    # journal-article | preprint | conference-abstract
    doi: 10.48550/arXiv.2608.xxxxx  # or: url: https://arxiv.org/abs/...
    authors: "Luciani, C."           # single string, not an array
```

**Classify the output, do not store "peer reviewed"** (v1.14/#349). `kind` is the
structured answer to *what kind of output is this*: `journal-article` (peer-reviewed /
arbitrated), `preprint` (not yet peer-reviewed), `conference-abstract` (extended
abstract). There is no `peerReviewed` boolean — it is **derived** from
`kind == journal-article`, the same derive-never-store rule the engine applies to
published-vs-in-development; if you ever need an exception, the SPEC documents it
before a field exists. The field is optional: a publication without `kind` still
validates and renders exactly as before, and a new venue never fails a check — only a
consumer that needs counts (for example "5 arbitrated, 2 preprints, 1 abstract")
requires the field explicitly instead of guessing from `venue`.

**Add a project** (`projects.yaml`) — description per lang, links from
`identity.links` values, evidence for verifiable claims:

```yaml
  - id: proj-profile-as-code
    name: profile-as-code
    status: active
    description:
      en: Spec-driven engine that renders one versioned profile to every platform.
    links: [https://github.com/you/profile-as-code]   # must also be in identity.links
    keywords: [profile, ssot, schema, geo]            # plain array, not a langMap
    evidence: []                    # claims that can be verified, with sources
```

**Add a skill** (`skills.yaml`) — `platformWeights` orders what each platform
shows first; each weight is **0..1** (a fraction, not a 0–10 score):

```yaml
  - name: TypeScript
    level: expert
    keywords: [node, vitest, monorepo]
    geoKeywords: [type-safe tooling]
    platformWeights: { github-readme: 1.0, linkedin: 0.8, upwork: 0.9 }
```

**Brand only — claim a handle** (`socialHandles.yaml`): one row per platform,
`status: claimed|pending`; a claimed handle should carry its URL (or match
`identity.links`) so the handle-consistency rules hold.

### AI-refined texts (`pasco refine`)

Bios and headlines exist in two layers: the deterministic `pasco build` base
texts, and per-platform **variants** produced by an executing agent (AionUi,
Claude Code, Cursor, pi… — the CLI never calls an LLM itself, D10/D13):

```sh
pasco refine linkedin --variants 3    # emits the agent task: facts + platform skill
pasco refine linkedin --choose linkedin-en-2   # id convention: <platform>-<lang>-<n>
```

The full variant generation flow lands with M3; `--choose` already works and
writes only `facts/active.yaml` — the §5/§7 outputs are generated separately.

### Posts (`pasco post`, experimental)

`pasco post` is an experimental stream outside the schema: a seed at
`posts/<seed>/` becomes a per-channel projection, and `pasco validate` never
reads it. `pasco post import <dir> --channel linkedin|x` turns historical `.md`
files into `imported-*` seeds and records each **published by assumption** —
`status: published`, `channel.sync: published`,
`channel.certification: unverifiable`, `channel.url: null`. The engine cannot
prove a historical post was published and stores no URL; no command records one
yet (re-choosing a variant marks the channel `local-only`), so the field stays
open until it is filled in `post.yaml` by hand. The short rules ship for
`linkedin` and `x`; the long-form rules ship for `devto`, `ghost`, `hashnode`,
`listmonk`, `medium`, `substack`, `wordpress`, and they need `--format longform`
(short is the default). `task` on a channel in neither set exits `2` naming the
rule file it expected. The walkthrough lives in [the tutorial](TUTORIAL.md) (M20).

### 6.4 The Agent-First & Harness Workflow

`profile-as-code` is architected as an **agent-first engine**. Managing eight distinct
platform profiles with strict character limits, SEO/GEO requirements, and cross-platform
consistency is an ideal task for autonomous LLM agents operating within an agent harness
(such as Claude Code, Pi, DeepSeek Harness, Cursor, or Windsurf).

Instead of forcing agents to guess YAML schemas or run fragile string substitutions, `pasco`
supplies a complete machine-readable interface:

#### 1. Machine-readable inspection & diagnosis

Every diagnostic command supports `--json` and emits structured payloads with deterministic
exit codes (`0` for success or actionable warnings; `1` for schema errors or failing audit findings):

```sh
pasco doctor --json       # environment and engine health, schema status, migration deltas
pasco validate --json     # schema conformance (exit 1 on error) + drift/geo warnings (exit 0)
pasco audit [--json]      # deep diagnostic projection: dangling-ref, contradiction, unsourced-claim
pasco audit --public --json # strict audit of what is publishable (D27 public projection)
pasco check --json        # platform caps, handle matrix, media transport, fact presence
pasco status --json       # publication truth per surface: sync · artifact · limits
```

#### 2. Safe, comment-preserving atomic edits

Agents must never overwrite YAML files wholesale with blind string concatenation, which strips
user comments and easily produces malformed YAML. The `edit` command provides atomic,
comment-preserving splices:

```sh
# Discover addressable paths
pasco edit --list

# Read an existing contract value
pasco edit 'positioning.statement.en'

# Update a value with schema pre-checking
pasco edit 'positioning.statement.en' --set 'Senior Systems Engineer specializing in distributed architectures.' --check

# Seed a missing optional root file (e.g. facts/faq.yaml)
pasco edit --create faq --check
```

#### 3. Bundled SOTA platform skills

Agents do not need to scrape or hallucinate platform character limits, ranking algorithms,
or profile conventions. The CLI packages 14 living SOTA platform skills directly within
`@profile-as-code/cli`:

```sh
# List bundled platform skills
pasco skills:export --list

# Export skills into your agent workspace or harness skill directory
pasco skills:export .agent-skills
```

Exported skills include platform-specific guides for GitHub (profile & organization), LinkedIn,
Upwork, Substack, Ko-fi, X, and more. When an agent crafts a headline or bio, it consults
the corresponding skill to satisfy exact constraints (e.g., LinkedIn headline 220 chars,
GitHub bio 160 chars) and optimize for discovery.

#### 4. GEO, Answer Engines & AI Policy

Language models and answer engines (Perplexity, ChatGPT, Claude, Gemini) actively index
public profiles. `pasco` provides dedicated tools to ensure your profile is accurately cited
while protecting your intellectual property:

```sh
# Generate copy-paste Schema.org Person/Organization JSON-LD
pasco entity --jsonld

# Deterministically verify that saved answer-engine responses accurately cite declared facts
pasco cite-check

# Export crawler policies: allows retrieval by search engines while blocking training scrapers
pasco export ai-policy
```

#### 5. Local preview before publishing

Before any change is published to a live platform, the agent (or user) can generate a
self-contained local HTML preview:

```sh
pasco preview --no-open   # writes .pasco/preview/index.html
```

---

### Keep `CHANGELOG.md` and tags honest

Every workspace change gets a CHANGELOG line (date + what changed + which
platforms need re-pasting). Tag meaningful points so `pasco diff` has a baseline:

```sh
git tag release-2026-09 && git push --tags
```

`pasco diff` then tells you exactly which files changed since that release —
your re-paste list.

### Platform caps at edit time

A platform will truncate a text that is too long, and **`pasco validate` will not
warn you** — caps are not schema, they are per-surface limits (D12: facts warn,
schema fails). The catalogue is the workspace's `facts/checks.yaml`; `pasco init`
copies the engine defaults into it, and **if the file declares any check it replaces
the defaults** (`profile.checks` wins whole, it is not merged row by row): the rows
you keep still apply, but a row you delete no longer falls back to the engine's copy.

```sh
pasco check            # every measured text against its surface's cap
pasco check --json     # envelope: data.limits[] = {severity, code, message, path, ...}

# the same cap, before the paste — while you are writing the value
pasco edit 'headlines[platform=upwork,lang=en].text' --set "…" --check
# limits: 80 chars vs cap 50 (upwork-title-max) — OVER — [?] third-party guidance …
pasco edit 'headlines[platform=upwork,lang=en].text' --set "…" --json
# data.limit = {cap, source, tier} · data.over = true · data.warnings = [...]
```

**Verify an edit before and after the paste.** The editor is the one command that
answers "what will be published?" without opening YAML:

```sh
pasco edit --list                                         # the paths this workspace has, one per line
pasco edit 'positioning.statement.en' --set "…" --check   # the published lines this edit changes
pasco edit 'positioning.statement.en' --set "…"           # write it (one line, comments intact)
pasco edit 'positioning.statement.en'                     # read it back — did it take?
```

`--list [<block>]` is read-only discovery (#411): every addressable row, built by
the same constructors resolution uses, scoped to `positioning`/`headlines`/`bios`/
`identity.links`; link rows print `(read-only)`. A label the grammar cannot
express is dropped and the row is listed by its platform when that resolves to
one row; an address that resolves to more than one row (a duplicate
headline/bio, a label-less link sharing its platform) is a warning — the list
only carries paths `edit` accepts. `--json` carries
`{ addresses: [{ address, kind, readOnly }], warnings }`. `--list` with `--set`,
`--check` or an address is usage (exit `2`).

`--json` is the machine contract (`address · current · proposed · rendered · ok ·
noop · written · warnings · stale · state · drift · limit · over · variant · reason`)
and the exit codes are `0` a read/write/noop/preview-that-changes · `1` not one
row/stale/read-only/preview-without-a-change/validation · `2` usage — one test per
row in `packages/cli/tests/edit.test.ts` (the write-path rows at the writer seam).

`pasco edit` pre-flights **the value you are about to write** against the same
catalogue and prints the cap with its cited source and tier; over-cap is a
**warning, never a block** (the write still happens, because a fact that warns must
not block — D12). A platform with **no sourced cap** prints `cap unknown` instead
of a guessed number. The `--check` render carries the same warning, so `edit` and
`check` never disagree about a cap.

Where the caps come from matters, because the defaults are honest about not knowing:
most of them are `[?]` (third-party guidance or an editorial soft cap), not a
platform's published limit. Two rules when you touch the catalogue: **declare a cap
with its source and date** (the platform's own documentation when it exists) rather
than guessing, and when no source exists leave it `[?]` — an invented cap is worse
than an absent one, because it makes you cut good text for a limit nobody can
point to. `pasco check` echoes a check's `note` when the catalogue carries one; it
cannot invent a source for a row that has none.

### Audit your presence (`pasco audit`, #283)

`pasco check` measures one document against its rules. `pasco audit` asks the
whole identity one question — *do my published surfaces still say what my SSOT
says?* — and reports **findings only**: no score, no ranking, no branding. The
engine reports; the consumer ranks (that split is the contract, not a stage).

```sh
pasco audit          # a human list, one block per finding
pasco audit --json   # { schemaVersion: "2", view: "all" | "public", scope: { catalog, declared, checked, notRun, notBuildable }, findings: [...] }
pasco audit --public # the publishable view: private rows can never raise a finding
```

The default view is your SSOT — a private row is part of the local diagnostic.
`--public` computes the same rules over the public projection (D27): a
contradiction that only a private row raises disappears, because a visitor can
never see it.

| Class | What it means | Severity |
|---|---|---|
| `dangling-ref` | a pointer does not resolve in the current view | `FAIL` → exit `1` |
| `contradiction` | two surfaces assert incompatible values for one datum | `FAIL` → exit `1` |
| `unsourced-claim` | a quantitative claim carries no evidence | `WARN` · exit `0` |

All of it is offline and deterministic:

- **schema/load** — an invalid workspace is an error (exit `1`), never a finding;
- **drift** — a project link that is not in `identity.links`, a claimed handle
  with no resolvable URL, the same publication with two years/venues, one role
  written with two date ranges, …
- **claims** — a project whose description states a number and whose `evidence[]`
  carries no `source`; an `faq[]` answer with a number and no `source`;
- **the built surface** (`fact-present`, after `pasco build`, and only for the
  surfaces whose catalog declares the premise) — the artifact is compared against
  the SSOT render **in both directions**: a URL, date or number the surface adds
  or omits, and a text difference no fact token explains. `pasco check` runs the
  same rule and reports it as a warning; the audit grades it. The catalog is the
  workspace's `facts/checks.yaml` plus the shipped
  `skills/<platform>/checks.yaml`; `link-in-identity` stays a separate premise.

`path` is a fact address (`projects[hub].links[0]`, `publications[routing]`,
`faq[1].a`) — the row `id` replaces the array index for the blocks the grammar
addresses; `faq` is outside it, so it keeps the index and names the field that
carries the claim. A
finding about a built surface addresses the artifact instead
(`profiles/github-readme/README.md`), because a fact the SSOT does not carry has
no fact address by definition. `check --json` exposes the same rule under
`data.factPresent` (`catalog` / `declared` / `checked` / `notRun` /
`notBuildable` / `findings`). A declared surface with no artifact reads **not
run**; its `notBuildable` subset names the ones no body or renderer can ever
produce, so the fix is adding content, not running the build. `declared: []` says
the catalog declares no such premise — nothing was measured, never silently OK.
`scope` in the audit payload carries the same keys (all but `findings`),
including `catalog` (`shipped` | `not-shipped` — a package without its
skills tree says so instead of "nothing declared"), because an audit with an
empty scope is not a clean audit.

The audit is deliberately **stricter than `validate`/`check`** on the two FAIL
classes: D12 makes drift facts warn for *validity*, while the audit's unit is
*publishability*; the class severities are frozen by the issue, so a drift fact in a
FAIL class exits `1` here and `0` there. The difference is declared, not incidental.

`geo` coverage scores are deliberately **not** findings: a short canonical
definition is a citability signal, not a pointer or a contradiction
(`docs/SPEC.md` §7.1). `pasco audit` touches no network and works on a workspace
with no `facts/deployments.yaml` and nothing built; `pasco status --verify` is
still the way to compare with the LIVE page.

### Emit the entity (`pasco entity`, #287)

The audit is the diagnosis; `entity` is the fix. Every GEO engagement starts with
markup pasted into a site this engine does not render (WordPress, Webflow, Next, a
landing page), so the schema.org entity the renderers embed is exposed as an
artifact:

```sh
pasco entity --json                     # the frozen view: facts, @id, sameAs, gaps, faqJsonLd
pasco entity --jsonld                   # paste-ready <script type="application/ld+json">
pasco entity --jsonld --bare            # the bare JSON (entity, or an array with the FAQPage)
pasco entity --jsonld --out entity.html # write the block(s) to a file
```

The `--json` view carries `entity { id, type, name, sameAs, email }` — `id` is the
URL of the `role: identity` link, or `null`; the engine **never invents an `@id`**
— plus `gaps`, the structured-data `geoCheck` codes that are not satisfied, with
their code and detail verbatim (no new vocabulary), `jsonld: null`, and
`faqJsonLd`, the assembler's `FAQPage` node (or `null` when the workspace declares
no `faq[]`, #360). The `--jsonld` output is the **same assembler output** the
renderers use (`core/src/structured-data.ts`, SPEC §7.2): parsing it yields exactly
`structuredData()`'s object, never a second emitter's guess. When `faq[]` is
declared it emits a **second block** after the entity — the separate `FAQPage`
node, never folded into the entity, never empty, with no invented `@id` and each
declared `faq[].source` carried as `acceptedAnswer.citation`. Paste both blocks
into the page, or run the exported block through Google Rich Results as a release
check (that validation is not part of CI; #132).

Exit `0` when `@id` is present, `1` when it is absent — the entity has no declared
home, and the block is still emitted without `@id` — or the `--out` write failed,
and `2` for usage. It is offline and deterministic; `--lang` picks the language for
**both** modes (default `.pascorc` `defaults.lang`), so the reported gaps and the
emitted JSON-LD can never disagree about a brand `slogan`/`description`. `--out`
refuses to overwrite an existing file unless `--force` is passed (the write is
atomic), so a mistyped path cannot truncate your workspace.

---

## 7. Deploy

Two deploy classes (D9):

| Class | Platforms | How |
|---|---|---|
| **manual** | LinkedIn, Upwork, X, ResearchGate, Substack, Patreon… | copy the generated/curated text → paste into the platform → verify → `pasco status --mark <ledgerKey> <platform>` (`pasco status` prints each row's key) |
| **git/API** | GitHub profile README, (web, M5) | the artifact is a file: `profiles/github-readme/README.md` → PR/commit it into your GitHub profile repo (e.g. `<you>/<you>`) — the human merges |

Non-negotiables:

- Never hand-edit a deployed surface. If it's wrong, fix `facts/`, rebuild,
  redeploy — the SSOT is the only place edits happen.
- After pasting, verify facts — cross-platform factual consistency is the whole
  point (GEO). Then confirm the deploy in the ledger:
  `pasco status --mark <ledgerKey> <platform>` records `deployedAt` + the current
  `contentHash` — a `<ledgerKey>` is the key `pasco status` prints for the row: a
  block name (`identity`) or `<block>:<id>` (`experience:exp-acme`). Only `pasco`
  writes `facts/deployments.yaml` (D14). It also
  records the **certification** of the deploy (`attested`: *you* said so).
- `pasco status` is the per-entry answer to "what is published where, and what's
  out of date": every unit shows `in-sync` / `stale` / `never` per surface, plus
  template-origin flags and untracked rows (add an `id` to track them).
- **Certification is a second, independent dimension** (§19.5, v1.10). Staleness
  answers *"did my source change after the deploy?"*; certification answers *"how
  was the deploy confirmed, and does the live page still carry it?"* — a
  `stale` + `verified` pair is normal and meaningful:

  | Certification | Means |
  |---|---|
  | `verified` | a live check fetched the page and it still matches the anchor |
  | `attested` | the human `--mark` said so; never actually fetched |
  | `unverifiable` | no check was possible or it did not complete (`no-extractor`, `no-artifact-url`, `http-403`, `network-error`, `host-not-allowed`, `unattributed`…) |
  | `out-of-band-drift` | a live check ran and the page no longer matches — never green |

  Only `verified` and `attested` are *confirmation strengths* — a surface is
  "fully certified" only when every one of its surfaces is one of those two.
- **`pasco status --verify`** (opt-in) runs that live check: it derives each
  recorded surface's artifact URL from your `identity.links` URL SSOT, refuses
  any host outside the surface's declared allowlist **before** making a request,
  then fetches once per surface, sequentially, with no retries — the engine's only
  network path, and never implicit in `status`, `build`, `validate` or `check`.
  A non-2xx or a network failure is reported honestly (`unverifiable` + the
  reason) and never breaks the report; `--verify` records that evidence in the
  ledger, and committing that file is yours (D2).
- **Declared vs. recorded.** A reason that comes from a *declaration* — the
  platform has no extractor (`no-extractor`), no derivable URL
  (`no-artifact-url`), or is walled (`walled`, `walled-con-api`) — is *stated* by
  the `--verify` run and never written: a declaration is not an event, so a walled
  platform needs no ledger row. A reason that comes from an *attempt*
  (`http-403`, `network-error`) **is** recorded with its evidence and read back
  as-is — that evidence is the audit trail, and a later `status` shows it. A
  record with no certification block at all reads `attested`: never machine-checked,
  only confirmed by you. A **failed live check is still an attempt**: `--verify`
  records `unverifiable` (`http-404`, `network-error`, …) and that record
  **replaces** the `attested` state, so running a check can lower
  `certification: <n>/<m>` without any fact changing. That is the
  declared-vs-recorded rule working as designed — a human attestation is a claim,
  and a probe that completed and found the page missing is stronger evidence than
  the claim.
- **v1 limit — anchors are forward-only.** A record with no anchor cannot be
  judged: a live check *observes* the page and records
  `unverifiable: unattributed` — never a quietly-green `in-sync`. (With no
  extractor available yet, that check cannot run at all and the surface is
  reported `no-extractor` instead.) Re-run `pasco status --mark …` once an anchor
  can be recorded to close the gap.
- `CHECKLIST.md` is a **generated view** of the ledger:
  `pasco status --write-checklist` regenerates it — do not edit it by hand. Each
  surface carries its certification token (e.g. `linkedin (in-sync/attested)`), so
  a surface that is not machine-checked is never presented as a bare `in-sync`.
- Deploy steps and post-deploy verification for `manual` platforms live in the platform
  skill's `playbook.md` where it ships one (`skills/<platform>/`); a shared `templates/playbooks/`
  directory is planned for M4/M5 (SPEC §12).

### Deploy by PR

For the git/API class, "publish" is a pull request into your **profile** repo
(`<you>/<you>`) — not into your data workspace — and the human merges. Build in the
workspace, publish from a checkout of the profile repo:

```sh
# 1. build in the workspace (where facts/ and .pascorc live)
cd ~/profile-data-<username>
pasco build github-readme            # -> profiles/github-readme/README.md

# 2. publish from the profile repo
gh repo clone <you>/<you> ../profile-readme
cd ../profile-readme
git switch -c deploy/<date>
cp ~/profile-data-<username>/profiles/github-readme/README.md README.md
git add README.md && git commit -s -m "deploy: refresh my GitHub profile"
git push -u origin deploy/<date>
gh pr create --fill
```

**The trap:** `pasco` discovers `.pascorc` in the directory you run it **from**, and
a `"workspace": "."` field resolves relative to that file's directory (D14:
`--workspace` → `.pascorc` → cwd). Run `pasco build` from inside `../profile-readme`
— or from a parent of the workspace — and the run stops with
`workspace has no facts/` (or builds a different workspace than the one you mean),
while the file you commit stays the old one. Run it from the workspace root, or pass
`--workspace <path>` explicitly; the flag wins.

Two rules that keep this honest: never push to the profile repo's `main` (the PR is
the review), and after the merge come back to step 5 of
[the cycle](#05-the-full-cycle-of-one-change) — `pasco status --mark` — so the ledger
records what is actually live.

---

## 8. Keep it updated

### 8.1 Update your data (the routine you will actually run)

Any life event — new role, new paper, new project, changed positioning — is the
same loop:

```sh
cd ~/profile-data-<username>
$EDITOR facts/<file>.yaml
pasco validate                       # fix schema; read drift warnings
pasco build                          # regenerate outputs
$EDITOR CHANGELOG.md               # what changed → which platforms to re-paste
git add -A && git commit -m "feat: <what>"
git push
# deploy (paste / PR per §7) → pasco status --mark <ledgerKey> <platform>
pasco status                         # what's stale per surface (D18 deploy ledger)
pasco status --verify                # optional: does the live page still match? (§19.5)
pasco status --write-checklist       # regenerate CHECKLIST.md from the ledger
git add -A && git commit -m "chore: deploy ledger + checklist view"
git tag release-YYYY-MM && git push --tags   # baseline for the next pasco diff
```

`pasco diff` between releases is your **re-paste list**: it names the changed
facts so you know which platforms need attention. `pasco status` is the
**per-entry follow-through**: it tells you which of those re-pastes are done
(`in-sync`) and which are still owed (`stale` / `never`) — see §7.

`pasco status` ends with the **publication truth** line for each surface you have
built or confirmed (SPEC §20.1):

```
github-readme: in-sync · artifact: matches-SSOT · limits: ok
```

It answers the three questions a "score" cannot: is the artifact on disk the one
your SSOT produces **today** (`artifact`), does the ledger still agree
(`sync`), and does any text exceed the platform's declared cap (`limits`)? It is
derived on every run and stored nowhere. A `diverges` with reason
`local-mismatch` is repaired by `pasco build`; a `live-drift` means the live page
no longer matches what was deployed — re-publish it and re-confirm, a rebuild
cannot fix the remote side. The cap warning always names its source.

### 8.2 Update the engine

Match the line to how you installed it in [§2](#2-install-the-pasco-cli):

```sh
# Option A — npm
npm i -g @profile-as-code/cli@latest
pasco --version                  # receipt: the version you meant to install

# Option B — from source
cd /path/to/profile-as-code
git pull && pnpm install
pnpm --filter @profile-as-code/cli build   # rebuild core + cli
node packages/cli/dist/index.js --version  # receipt: the rebuilt version
```

#### 8.2.1 Upgrading a workspace born on an older engine

The schema is additive, so an old workspace keeps validating — which is why an
upgrade can look finished while the workspace still misses every field and check the
new engine knows. This path targets the engine this guide tracks,
`@profile-as-code/cli@0.6.0`; the release barrier fails the publish when that claim
and `packages/cli/package.json` disagree. It is the order that worked on a real
0.3.0 → 0.3.7 upgrade (#440). Every step ends with a **receipt**: the command plus
the read-back that proves the effect landed
([§4.4](#44-your-first-edit-without-an-editor)). The exit code alone is not a
receipt — four of the six failures in that run were the shell dropping or mangling a
command, not the engine refusing one.

1. **Install** — the block above. Receipt: `pasco --version` prints the version you
   meant to install.
2. **Read the pair** — `pasco doctor` prints engine · schema · workspace on one
   line. Then `pasco doctor --contract-delta` names **what changed** between your
   workspace's contract floor and the installed one: one row per minor with the
   fields it added and what they buy. Receipt: exit `0` and `(valid)`; on `1`, the
   line names the failing leg. A workspace born before the `contract` floor existed
   prints `no delta — no .pascorc declares a contract floor`: add `"contract"`
   with the version you are coming **from** (the schema your old engine
   validated — `1.9` for the 0.3.0 → 0.4.0 jump), and re-run.
3. **Declare the floor — only if your workspace was born before it** — a new
   workspace gets the floor at birth: `pasco init` writes the installed version
   itself, so you never add, type or bump the field by hand. On a workspace born
   on an older engine, add `"engine": "0.4.0"` to `.pascorc` once (which is JSON:
   no comments). The value is exactly `MAJOR.MINOR.PATCH` — no `^`, `~`, `>=`, `v`
   or `*`. Receipt: `grep -n '"engine"' .pascorc` prints the line **and**
   `pasco doctor` reads the requirement as `met`. The floor is a minimum, not a pin:
   `validate`, `build`, `export profile` and `preview` refuse before doing work when
   the installed CLI is older and name the upgrade command. No floor is not a pass —
   `doctor` says `absent`. On an `Unrecognized key` schema failure `pasco
   validate` adds one hint naming the upgrade (also when the declared floor is
   met, i.e. the data is newer than the engine); `build`, `preview` and `export
   profile` keep the gate's own line, which names the upgrade only when the
   installed CLI is older than the floor.
4. **Adopt fields** — additive means opt-in, and step 2's delta is the shopping
   list. `pasco edit --list` prints every
   addressable row your workspace has; the addresses (and the roots that need
   `--create` first) are the table in [§4.4](#44-your-first-edit-without-an-editor).
   Receipt: `pasco edit '<address>'` without `--set` prints the value you wrote (or
   the `grep` of a hand-edited file) **and** `pasco validate` stays green.
5. **Rebuild** — `pasco build`. Receipt: `git diff --stat profiles/` names the
   artifacts the new engine rewrote, and `grep -rn '<the text you adopted>'
   profiles/` finds it in the artifact. A byte diff here is the release doing its
   job: commit the regenerated `profiles/`.
6. **Audit** — `pasco audit; echo "exit $?"`. Receipt: `0`, or the FAIL finding that
   names its path. `audit` is stricter than `validate` on its three classes
   (`dangling-ref`, `contradiction`, `unsourced-claim`).
7. **Preview** — `pasco preview --no-open` writes `.pasco/preview/index.html`.
   Receipt: `grep -n '<a distinctive fragment>' .pasco/preview/index.html` prints
   the matched line. Search a fragment, not the whole sentence — the page
   HTML-escapes punctuation.
8. **CI** — commit, push, open the PR. Receipt: the workspace's CI run is green
   (`gh pr checks`). It re-runs `validate` and `build` on a clean checkout, which is
   the whole-run receipt. No CI on your on-ramp? The receipt is step 4's `validate`
   and step 5's `git diff` on the committed tree.

`START-HERE.md` carries the same eight steps as a one-page route
([Route 4](START-HERE.md#route-4--my-workspace-is-behind)).

- Schema releases are **additive** (semver minor) — an existing workspace keeps
  validating; new fields are opt-in. See `schema/README.md` in the engine for
  what changed and the engine's `CHANGELOG.md`/README for milestone notes.
- If `pasco build` output changes (byte-diff in `profiles/`), commit the
  regenerated files — `profiles/` are pure functions of your content, so any
  byte change is either your data or an engine release doing its job.
- If a *new* renderer/platform lands, nothing to migrate: `pasco build` picks it
  up; add data only when you want that surface.

### 8.3 Multiple identities (person + brand, multi-workspace)

One workspace per identity, same engine (D14/D15):

- Naming family: the `profile-data-` prefix wins and every workspace repo names
  its owner — `profile-data-<username>` (you, e.g. `profile-data-maria`),
  `profile-data-topia` (a brand), never `topia-data`.
- Each identity lives in its own repo; scaffold a brand with
  `pasco init --flavor brand`.
- Switch workspaces with `pasco --workspace <path> <cmd>`, or keep one `.pascorc`
  per working directory (its `workspace` field points where you want).

---

## 9. Troubleshooting

| Symptom | Cause & fix |
|---|---|
| `pasco: command not found` | Not on `$PATH`. Source install: redo the symlink/alias step in §2 Option B. npm install: the global bin dir must be on `$PATH` (`npm prefix -g`, then its `bin/`). |
| Exit `2` on a command | Usage error: unknown command/platform/lang. Run `pasco <cmd> --help`. |
| Exit `1` on `validate` | Schema violation — read the message (file + value). Most common: a langMap where a plain string is required (proper nouns!), a missing `en`, or a bad date format. |
| Exit `1` on `diff` | Not a git repo (or no git history) — `pasco diff` needs your workspace to be a git repository. |
| Drift warnings but exit `0` | Expected (D12): facts warn, schema fails. Fix contradictions — they are citability leaks, not blockers. |
| `profiles/<platform>/` missing after `build` | That platform has no renderer. If it has a bio row, the artifact is the flat `profiles/<platform>.md` (#239); a headline-only surface prints in the terminal. `github-org` requires flavor `brand`. |
| `refusing to scaffold` on `pasco init` | A workspace already exists in the target dir — `init` never overwrites. |
| Workspace not found | Resolution is `--workspace` → `.pascorc` → cwd. Run from the workspace root or pass `--workspace`. |

---

## 10. Where everything lives

| Surface | Location | Role |
|---|---|---|
| Schema (the contract) | this repo, `schema/profile.schema.json` + `schema/README.md` | what data must look like |
| Core engine | this repo, `packages/core` | load · drift · geo · compile |
| CLI | this repo, `packages/cli` (`pasco`) | everything above, as commands |
| Renderers | this repo, `packages/renderers` | deterministic per-platform artifacts |
| Platform skills (SOTA knowledge) | this repo, `skills/<platform>/` | applied by your agent during `pasco refine` (M3) |
| Deploy playbooks | per-platform skills, `skills/<platform>/playbook.md` where shipped (shared `templates/playbooks/` planned, M4/M5) | copy-paste + verification steps |
| Your facts | `profile-data-<username>` (private), `facts/*.yaml` | the SSOT — the only thing you edit |
| Generated outputs | your workspace, `profiles/` | committed deploy artifacts — never hand-edited |
| Posts (the stream) | your workspace, `posts/` | seeds + per-channel projections (`pasco post`, experimental #264) — never identity facts, and never read by `pasco validate` |
| Chosen variants | your workspace, `facts/active.yaml` | what is live per platform/lang |
| Re-paste ledger | your workspace, `CHANGELOG.md` + `CHECKLIST.md` | what changed and what was verified |

---

## Command cheat sheet

```sh
pasco init [dir] [--flavor person|brand]   # scaffold a workspace (never overwrites)
pasco doctor [--json]                      # environment, schema & engine health
pasco validate [--json]                    # schema FAIL + drift/geo WARN (D12)
pasco build [platform] [--lang] [--json]   # base texts; renderers write profiles/
pasco preview [--out <dir>] [--no-open]    # one self-contained HTML page, opened locally (#282)
pasco edit <contract-path> [--set <text> [--check]]  # read / preview / write one contract field (#247)
pasco edit --list [<block>]                # every contract path this workspace has (#411)
pasco edit --create <root> [--check]       # seed missing root file (e.g. facts/faq.yaml)
pasco diff [--json]                        # changes since last release-* tag
pasco status [--mark] [--verify] [--json]  # deploy ledger, live verification & publication truth
pasco refine <platform> [--lang] [--variants N]   # emit the agent task template (full flow M3)
pasco refine <platform> --choose <id>      # record chosen variant in facts/active.yaml
pasco check [platform]                     # offline rules + checks catalog + fact-present (rest M4)
pasco audit [--json] [--public]            # diagnostic findings: dangling-ref · contradiction · unsourced-claim
pasco discover <url>... [--json]           # bootstrap provisional profile from public JSON-LD & metadata
pasco entity [--json | --jsonld]           # schema.org entity view / paste-ready JSON-LD block (#287)
pasco cite-check [--answers <file>]        # offline citation verification across answer-engine responses
pasco export ai-policy [--out <dir>]       # generate robots.txt + llms.txt + AI-POLICY.md
pasco export profile --json [--now <iso>] [--public | --all]  # normalized profile object for scripts/sites (#348)
pasco skills:export --list                 # platform skills shipped with this package
pasco skills:export <dir> [--force]        # copy 14 SOTA platform skills to dir; --force overlays
pasco migrate [--json]                     # upgrade schema v1 workspace to v2.0 preserving comments
pasco --workspace <path> <cmd>             # target a workspace explicitly
pasco --json <cmd>                         # machine-readable output
```

Exit codes: `0` ok (drift warnings still 0; audit WARN-only included) · `1` schema/workspace failure, or an `audit` FAIL finding · `2` usage error.
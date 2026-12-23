# AGENTS.md — profile-as-code

Instructions for AI agents working in this repository. Humans: see `CONTRIBUTING.md`.

## What this is

Spec-driven engine monorepo (pnpm). `docs/SPEC.md` is the contract — goals,
decisions (the §5 register), data model, interfaces, roadmap. No code without SPEC alignment;
behavior changes update the SPEC first, then the code.

**Multi-tenant model (SPEC §9):** this repo is the engine. User data lives in a
per-user private repo (`profile-data`), scaffolded from the template
(`profile-data-template`). Never put real user data here, and never modify a real
`profile-data` repo from this one.

## Map

| Where | What | Notes |
|---|---|---|
| `docs/SPEC.md` | The contract — read first | §5 decisions, §7 interfaces, §12 roadmap |
| `schema/profile.schema.json` | Contract source (D3) | additive + reviewed; never hand-write Zod |
| `platforms/registry.yaml` | Platform METADATA — one home (#154) | family · deploy · hosts · status · icon · sources, plus the `ai:` crawler policy (#290); generates the derived surfaces |
| `packages/core/` | Engine: load · drift · geo · compile | vitest; fixtures in `packages/core/tests/fixtures/` |
| `packages/cli/` | `pasco` CLI | consumes core; never re-implements it |
| `packages/markdown/` | CommonMark escaping (`mdHref` destinations · `mdText` labels) | shared by every markdown renderer — never re-implement in an adapter |
| `packages/paste/` | Shared paste-renderer core (`pasteSource`) + conformance body | one home for the paste invariant — every paste adapter delegates, never re-implements (#150/#157) |
| `packages/artifact/` | Shared §19.5 artifact projection (`createArtifactExtractor`) + conformance body | one home for the bound + transport normalization — every verifying adapter delegates, never re-implements (#216) |
| `packages/github/` | Shared GitHub owner resolution (`createGithubOwnerResolver`) + conformance body | one home for the owner rule — every GitHub adapter delegates, never re-implements (#224) |
| `packages/renderers/` | One adapter per platform | the contribution seam |
| `skills/<platform>/` | Living knowledge per platform (D5) | follows `skills/README.md` |
| `docs/research/` | Prior-art + SOTA, sourced + dated | |
| `site/` | Static project page (#201) → GitHub Pages, deployed from the released commit (#277) | no runtime; `site/docs/`, `404.html`, `sitemap.xml`, `robots.txt`, `llms.txt`, `AGENTS.md` are generated and gitignored — never edit them; keep the on-ramps synced with SPEC §9.2 |
| `scripts/schema-check/` | Contract self-test (CI) | |
| `scripts/site-docs/` | Projects the reading docs + the site-root artifacts (404, sitemap, robots, llms.txt, AGENTS.md) into gitignored files | issues #277/#279 · Markdown is the only copy; add a doc = one entry in `site-config.mjs` |
| `scripts/site-check/` | Page gates (CI + pre-publish): ids, anchors, local paths, no scripts (JSON-LD is the only exception) — on every page; version claim vs the CLI manifest | issues #201/#277/#279 |
| `scripts/dep-gate/` | D20 scope self-test (CI): server→core only, core never reaches server | issue #98 |
| `scripts/agnostic-check/` | Public-surface gate (CI): no tracked file names a private path/repo/tool a reader cannot open; dated records are out of scope by class, other historical copies/fixtures exempt by file or by the declared names (`names`) | issue #274 · #369 · rule 9 · offline; self-tested |
| `scripts/release-rehearsal/` | Pre-publish rehearsal of the seam cohort: publish order, packed manifests, `workspace:*` rewrite — packs, publishes nothing | issue #313 · offline; runs on manifest PRs and as a barrier inside `release.yml` |
| `scripts/release/` | Maintainer front desk for cutting a release: preconditions (`check`, fetches origin; `--offline` skips), tag + push (`cut`, refuses without `--yes`), the Pages override (`pages`), post-publish verification (`verify`) | publishes nothing — the tag run does; self-tested without network |

## Rules for agents (in addition to CONTRIBUTING.md)

1. **SPEC first.** Read the relevant SPEC section before touching code. Schema/core
   changes: open an issue first and get the direction blessed — the contract is
   deliberately designed (§7).
2. **Zod is generated (D3).** Change `schema/profile.schema.json`, run `pnpm gen:zod`,
   commit both. Never edit `packages/core/src/generated/schema.zod.ts` by hand.
   The renderer map is generated the same way (#165): change a renderer's `pasco`
   block, run `pnpm gen:renderers`, commit both — never hand-edit
   `packages/cli/src/generated/renderers.gen.ts`. **Platform metadata** (#154): add
   or edit an entry in `platforms/registry.yaml`, then run `pnpm gen:platforms` —
   it projects the core host maps + slug list, the SPEC §6 family table/counts and
   the README status counts; never hand-edit those projections. The schema enum
   stays hand-authored (the reviewed contract).
3. **Evidence rule.** Quantitative claims need source + date
   (`[OFICIAL]`/`[EXPERTO]`/`[BENCHMARK]`/`[?]`). Use epistemic notation
   `[MI]`/`[WEB]`/`[INF]`/`[?]` for inference vs. source.
4. **Docs in English (D8).** Code comments too.
5. **Tests with behavior.** New core behavior → vitest, fixtures committed.
6. **Never push to main.** Branch + PR; the human merges. Agent-harness branch
   names (`aionui/pi/…`) are the author's convention, not a project one.
7. **Scope.** The engine stays an engine: platform-specific behavior lives in
   skills/renderers, not core. (Cited by rule number from beyond this file —
   `docs/SPEC.md` §15, every shared package README — so it stays 7.)
8. **Runtime figures are cited, never typed (#226).** The companion to rule 2, for
   the figures whose source is the **runtime** instead of a committed file. A number
   derived from the runtime (test counts, corpus size) moves with every commit, so it
   cannot be asserted as current state — it is a **reading of one run**: quote it as
   `command` at `<sha>` (`<date>`) → reading, or read it from its generated block.
   The documentation link census lives in the `<!-- gen:doc-links -->` block of
   `docs/ci-cd.md` (`pnpm gen:doc-links`; `node scripts/link-check/check.mjs --check`
   asserts it in CI) — cite that block instead of re-typing the number. The package
   inventory in the Map above is derived from the `pnpm-workspace.yaml` globs, and
   `pnpm gen:packages` (`node scripts/gen-packages/gen.mjs --check` in CI) fails
   when the Map omits a workspace package or lists one that does not exist — add the
   row, never let the inventory drift. A **dated citation of a past run is correct
   forever**: leave historical records alone. A run-citation a status row rests on
   carries its anchor inline — `<!-- evidence: <type> as_of=<sha> kind=record|current -->`
   — and `node scripts/evidence-gate/check.mjs` (CI, needs full history) makes its
   staleness computable: `stale` only WARNS (re-measure, or mark it `kind=record`
   if it is history), `unreachable` FAILS (a rebased-away sha is a claim without a
   source).
9. **A published surface may only reference what its reader can open (#254).**
   `--help`, command output, the package README/description and error messages are
   read by a stranger: they may not name a path, repo or tool that stranger cannot
   open. The CLI reads the skills it ships — `packages/cli/skills/` is a
   **generated** copy of `<repo>/skills/` (produced by `scripts/bundle-skills.mjs`
   on `build`/`prepack`, listed in the package's `files`); never edit the copy.
   The only other roots are an explicit `PASCO_SKILLS_DIR` (the user points at a
   tree) and, for developers only, the marked workspace checkout
   (`<repo>/pnpm-workspace.yaml` next to `<repo>/skills/`); a published install
   must never depend on either fallback. Dated records (CHANGELOG history, sourced
   research, issue/PR bodies) are exempt — rule 8. The rule binds every scanned
   surface, not only the CLI: `node scripts/agnostic-check/check.mjs` fails CI when
   a doc, workflow or script names a private path, repo or tool (names match
   case-insensitively, and a private repo is caught in every clone form). Dated
   records are **out of scope by class** (`CHANGELOG.md`, `docs/research/` — rule
   8), except the corpus's live runbook and research prompt, which stay scanned; a
   historical copy outside those classes and a synthesized test fixture are
   exempt in `scripts/agnostic-check/allowlist.json` by FILE, or by the private
   NAMES an entry declares (`names`, values from the inventory's `privateNames`)
   — the file stays scanned for every other name — never by phrase (#274/#369).

10. **State is cited, never asserted (#534).** A doc may not claim that something
    is open/closed/merged/pending unless the line (or the one above it) carries one
    of three legal forms, defined here and enforced by `scripts/state-claims`: an
    `evidence:` anchor with its sha, a `gen:` block that re-derives the figure, or
    a pointer to the claim's home (issue, path, or the command that produced the
    reading — `pasco` included; the command form is a closed declared vocabulary
    of eleven names — grep, ls, gh, npm, node, pnpm, curl, git, python3, jq,
    pasco — each with at least one argument character; widening the list is a
    decision, not a default, pass 17 F2). Cita con fecha + sha o genera; no parafrasees el
    tracker. The enforcement's exact semantics are part of this rule and live in
    the gate (`scripts/state-claims/check.mjs` — its header plus the code
    comments that carry each mechanism): fenced code blocks are
    examples, not claims; a `>` paragraph cites its own lines; a citation may wrap
    across a line pair — inside a `>` paragraph the `>` markers stay attached to
    both lines, so a wrapped path or issue-ref token breaks and does not clear,
    while a wrapped command reading survives the line ending (CommonMark renders
    it as a space) and clears; the in-quote wrap behavior is declared per token
    class (pass 12, F1); a table header row is not a claim; the enforced vocabulary
    is the corpus's Spanish status prose plus the ✅/⚠️/🚧 emoji (enforced only
    in a status context — a table row or a pipe-led line; a feature bullet like
    `✅ **\`pasco validate\`**` is not a claim — pass 11, F4) plus the
    command-reading form (`npm view … →`) — **declared blind spots** (pass 10,
    F2): ⏳/✗/❌ are not enforced, nor are status stems outside the enforced
    ones (e.g. «deferida», «no empezado»); every live ⏳/✗ row in ROADMAP
    clears legally by its own citations today, so the gap is a future-row risk
    (❌ was already declared absent pending the comparison-table decision) —
    English status words are not
    enforced, and widening the vocabulary is a decision, not a default. The
    blind-spots list is mirrored in the gate's header — the two surfaces agree
    today, and a mechanical drift guard between them is an open declared
    trade-off (pass 11, F4; the PR body carries it). The gate
    is `node scripts/state-claims/check.mjs --check` (CI); `--report` prints what
    the rest of the corpus still owes.

## Commands

```bash
pnpm install && pnpm test && pnpm build && pnpm typecheck && pnpm lint
pnpm gen:zod                      # after schema changes
pnpm gen:renderers                # after changing a renderer's pasco block
pnpm gen:platforms                # after editing platforms/registry.yaml
pnpm gen:doc-links                # after the doc corpus changes (link census block)
pnpm gen:packages                 # list/verify the workspace package inventory
node scripts/gen-platforms/gen.mjs --check   # assert the projections are fresh
node scripts/gen-packages/gen.mjs --check    # assert the Map covers every package
node scripts/spec-drefs/check.mjs --check    # assert every D-ref resolves to a SPEC §5 row
node scripts/agnostic-check/check.mjs        # assert no surface names a private target (#274)
node scripts/state-claims/check.mjs --check  # assert no doc asserts state without citing it (#534)
node scripts/evidence-gate/check.mjs         # assert run-citations are anchored reachably
pnpm rehearse:release                        # pack the seam cohort + assert order/manifests, publishes nothing
pnpm release:check                           # release preconditions — fetches origin (version · CHANGELOG · tip · unused tag)
pnpm release:cut -- --yes                    # tag + push the checked commit (human-run; the tag run publishes)
pnpm release:pages -- --ref <sha> --release vX   # re-deploy the site from a commit (runbook step 3)
pnpm release:verify                          # registry + Release + live page agree with the tag
pnpm site                                    # project the docs into site/docs/ + gate every page
                                             # + assert every published version claim matches the CLI manifest
python3 -m venv /tmp/schema-venv && /tmp/schema-venv/bin/pip install jsonschema pyyaml
/tmp/schema-venv/bin/python scripts/schema-check/check.py
```

## Context discipline

This repo exceeds ~1/3 of a typical agent context window. Don't read it whole:
start from SPEC (the map), then read only `packages/<pkg>/src` for the module you
touch. Targeted reads beat full scans.

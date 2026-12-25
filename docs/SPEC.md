# SPEC — profile-as-code engine

> Status: draft v0.3 (M2 detail) · Lang: EN (docs convention; data supports any language)
> Owner: Christian Luciani · Method: spec-driven · Related: `docs/research/01-prior-art.md`

## 1. Context

A professional identity lives across 8+ platforms (LinkedIn, Upwork, GitHub, X, ResearchGate, Substack, Patreon…)
with different rules, limits, audiences and languages. Profiles drift out of sync, facts contradict each
other across networks, and there is no way to *version* one's professional presence or to make it
consistent without copy-pasting.

Prior art shows the gap (see `01-prior-art.md`): JSON Resume/yamlresume cover CV→PDF/web, not social
profiles; `zhiweio/resume-as-code` proves the YAML + agent-skills pattern for job-application resumes;
nobody combines **SSOT versioning + multi-platform renderers + intent-driven AI optimization + per-platform
skills + deploy playbooks**.

**The product is presence, not the profile** (D23, §22). A profile is one kind of
surface among several: the repo's own metadata, the npm page, the project site and
the channels where a release is announced are presence surfaces too, and they have
no profile body to render. The unit that makes presence happen is the **release**:
an event with a changed set and a fan-out. Asking "which surfaces does this
publication still owe, and in what order?" is the question the engine answers —
not only "is my profile consistent?".

**The record is the asset; profiles are views** (D25, §5; operator-ratified
decision `bADR-014`, 2026-10-26). The typed SSOT (`facts/*.yaml` under the
schema) is the durable asset; every profile, CV, page or bio is a projection of
it. The founding failure is upstream: facts accumulate faster than they are
filed, and the CV is then reconstructed from memory. The engine therefore owes a
**capture path** and a **retrieval**, never another renderer. D23 is not
reopened: `release` remains the public fan-out over the record, and private
scoped disclosure (`curate`) is a downstream act, recorded separately as its own
epic (#501) and ratified there as **D29**; this row does not decide it.
`record-as-code` is the working name of this contract layer, not a product
rename.

Publication is **opt-in** (D27): an entry that carries `visibility` is `private`
unless it declares `public`, so the public surfaces, the default export and a
release see only the public projection. The record stays complete and private;
publishing is a deliberate act.

## 2. Goals / Non-goals

### Goals

1. **SSOT**: a versionable, diffable, validated source of professional facts (YAML, text-first).
2. **Consistency**: the same fact never contradicts itself across platforms (drift-check).
3. **Intent-driven texts**: per-platform *angles*, AI-generated as **N variants the user chooses** —
   never mechanical placeholder output. Facts stay identical; storytelling adapts.
4. **Per-platform skills**: SOTA knowledge (limits, ranking/SEO+GEO, audience angles, pitfalls,
   executable checks), projected to agent skill studios.
5. **GEO as first-class**: generative-engine optimization — profiles must be citable by LLMs
   (consistent cross-platform facts, structured data, semantic associations).
6. **i18n**: content per language (EN essential, ES native, FR desirable); docs in EN.
7. **CLI-first**, TypeScript, zero infra. Data always owned by the user (private repo / local).
8. **Presence over profile** (D23, §22): a release is a first-class event, every
   surface carries a `kind` (`profile` · `repo-meta` · `distribution`, plus the
   registry-only `identity` for link targets — §22.1, #511), and the
   engine can say which surfaces a publication still owes — deterministically and
   without a second state model.

### Non-goals (v1)

- No SaaS/multi-tenant backend (may become `identikit` microSaaS later, on top of the engine).
- **No hosted on-ramp in v1** (issue #122). None of §9.2's three on-ramps reaches a visitor who has
  **neither an account nor a terminal** — a profile hosted by us — and the SPEC has no milestone for
  the service it would need: that is a **multi-tenant service** (accounts, storage, secrets, privacy,
  cost) and it inverts the model the product is built on — the user *has* a folder where their data
  lives, which the engine reads by configured path (§9, D14). **M5 is a consumption renderer, not a
  hosted onboarding** (§12 M5). **Reopening trigger, on the *first* of either:** the **first hosted
  use case** (a real user who cannot take on-ramp A, B or C), or **M5 + web consumption live** (the
  web renderer exists and generated profiles are consumed on the web). Reopening means scoping a
  **milestone of its own** — auth, storage, secrets, privacy, cost — not extending M5. A
  private, local-first GUI that edits the workspace (§9.1 `profile-ui`) is likewise not a
  hosted on-ramp — no server, no account, no hosted use case; the trigger is touched only
  by a venture-operated hosted component.
- **No CV/PDF renderer in-engine.** Layout, pagination and file format are not contract
  concerns. A CV is a **view consumed outside this repo** (D26, D25): it reads
  `pasco export profile --json` — the public projection by default (D27) — and the
  pipeline is a **consumer**, never a renderer, pinned to the export's `source.commit`.
  The engine owes it the export contract (#348) and the honesty findings (`audit`,
  `basis`, `visibility`), never the page.
- **No ATS gate in-engine.** A document gate measures a rendered artifact; the CV
  pipeline owns it. The engine supplies the facts and their `basis`.
- No scrapers — we never read platforms **to source data**; we write (or paste). The single
  read-back is the opt-in live-drift check of the engine's **own** deployed artifact (§19.5,
  v1.10) — never a platform's account data, and never by defeating anti-bot defences.
- No auto-publishing to LinkedIn/Upwork (no API exists); GitHub/web are git/API-driven.

## 3. Success criteria (v1)

- `pasco build` renders all platforms from one YAML workspace; `pasco validate` rejects schema violations,
  warns on drift/geo (facts); `pasco check` runs the rules SPEC §7 `check` row owns.
- `pasco refine <platform> [--lang] [--variants N]` produces N text variants, **agent-driven and
  model-agnostic** (the executing agent's model — AionUi, OpenHands, Claude Code, Cursor…). The chosen
  variant is committed and marked as active. A dedicated model router stays a user choice: the engine
  neither requires one nor prefers it (D13).
- GitHub profile README + web are fully git/API-driven (dogfood: Christian's real profile).
- Every quantitative claim in every skill has a dated source (the evidence rule).
- A fresh user can reach a validating workspace in under 10 minutes through **any** on-ramp:
  on-ramp A (template repo), on-ramp B (`pasco init`, seconds), or on-ramp C (their own
  storage) — see §9.2.

## 4. Architecture

```
        ┌──────────────────────────── REPO PUBLIC (product) ────────────────────────────┐
        │  schema/          packages/core       packages/renderers/<platform>           │
        │  (JSON Schema) →  validate ·          (adapters: github-readme, linkedin,     │
        │  the contract       normalize ·         upwork, x, researchgate, substack)    │
        │                     drift-check ·     packages/cli  (pasco)                   │
        │                     geo-check         skills/<platform>/  (SKILL.md, research,│
        │  CI: validate · tests · links · drift  playbook, checks.yaml)                 │
        └───────────────▲───────────────────────────────────────────┬──────────────────┘
                        │ data (per user)                           │ outputs ready
        ┌───────────────┴───────────────┐        ┌──────────────────┴─────────────────┐
        │  profile-data (private)    │        │  deploy: paste (LinkedIn, Upwork…)  │
        │  facts/*.yaml · profiles/   │        │  deploy: git/API (GitHub, web)      │
        │  CHANGELOG.md · CHECKLIST.md  │        │  verify: skill checks + checklist   │
        └───────────────────────────────┘        └─────────────────────────────────────┘
```

- **Public repo** = product: schema, core, renderers, CLI, skills, templates, docs, examples (fictional person).
- **profile-data** = per-user private workspace (a folder; or local-only, no repo at all). Never
  in the public repo. Provided as a **GitHub template repo / forkable skeleton** (on-ramp A) and
  scaffoldable locally with `pasco init` (on-ramp B) — see §9.

## 5. Decisions (ADR-lite)

| # | Decision | Rationale |
|---|---|---|
| D1 | TypeScript only (no Rust in v1) | User decision; schema shared via JSON Schema, Zod generated. |
| D2 | Text-first YAML, not DB/Sheets | Diffable, contributable, $0 infra. UCVE's mistake was infra-first. |
| D3 | JSON Schema as the contract source (not Zod) | Language-agnostic; Zod generated from it. |
| D4 | Facts vs storytelling separated | Facts deterministic (schema+checks); texts are AI variants the user picks. |
| D5 | Renderer = deterministic code; Skill = living knowledge | Testable consistency + current judgment; both PR-contributable. |
| D6 | Skills are **per platform** (not per task) | Each platform has own rules/angles; differs from zhiweio (per-task). |
| D7 | GEO is a cross-cutting layer | LLMs read/cite profiles today; consistency IS citability. Enforced in core, skills, renderers. |
| D8 | Docs in EN, content multilingual (EN/ES/FR) | Open-source convention + international recruiters; user's native ES. |
| D9 | Deploy via checklist for no-API platforms; git/API for GitHub/web | Reality of platform APIs (verified in prior art). |
| D10 | `pasco refine` is **model-agnostic** (executing agent's model); no routing layer is bundled, required or preferred | User decision; revisit only if routing becomes runnable by every user without extra setup. |
| D11 | Refinement is **agnostic agent-driven** (AionUi, OpenHands, Claude Code, Cursor…) | Skills drive, `pasco` executes; user picks variant. No closed CLI picker. |
| D12 | Drift-check: **warn on facts, fail on schema** | Users may have different intents per platform; integrity vs flexibility. |
| D13 | Model-agnostic default; a user may bring a router, the engine never depends on one | Revisit only if routing becomes available without extra setup (Q3→RESOLVED). |
| D14 | User data in a **separate workspace** `profile-data` (a folder; a repo is the recommended home, not a requirement — §9; wording amended by #200, originally "separate repo"), integrated by configured path, no symlink in normal flow | Symlink mount only as advanced CI option (Q4→RESOLVED). |
| D15 | **Brand flavor** (`flavor: brand`): the same engine models commercial/brand identities — org schema, `socialHandles` matrix, brand surfaces. Workspace flavor is a **contract field**, not a separate product | The Topia brand needs the same SSOT→validate→refine→check→deploy machinery; one engine, one schema, one CLI — flavor only changes which blocks/checks apply (Q8→RESOLVED). |
| D16 | **Platform set = Postiz parity + operator extras** (union, 49 — v1.9 adds `hotmart` (operator extra #15, issue #137 — storefront + memberships for the Spanish/Portuguese-speaking markets, EC payout `[?]` carried per the #133 precedent) to the `creator-monetization` family; v1.8 added `buymeacoffee`, `liberapay`, `gumroad`, `payhip` as operator extras #11–#14, issue #133; v1.7 added `kofi` as #10, issue #130; issue #138 declares the remaining families docs-first — `freelance` covers the pre-existing v1 `upwork`, `job-boards` stays backlog-only — no enum change): ONE shared enum for person + brand flavors; new slugs Postiz verbatim (`linkedin-page`, `instagram-standalone`, `devto`, `gmb`, `warpcast`, `moltbook`, `mewe`, `tumblr`); single-source discipline enforced by contract self-tests (schema-check asserts `check.platform == ['all', ...platform]`; vitest asserts core `PLATFORMS` == schema enum) | The operator's surfaces must cover every network a cross-posting tool can reach (Postiz's 34 — [OFICIAL] docs.postiz.com llms.txt, fetched 2026-09-02; the API intro page's own "32" header undercounts its tables); `ghost` is an operator extra Postiz lacks; the family completes the creator monetization platforms slice (canonical industry term — see the issue #133 naming note): memberships, tips, donations, storefronts; the v1.8 members and `hotmart` are paste platforms (D9) and the family is declared docs-first, not as a hard schema field; issue #138 adds the families `freelance` (covers the v1 `upwork`, retroactive) and backlog-only `job-boards` under the same docs-first discipline. Schema parity ≠ skill coverage — per-platform skills are separate follow-ups (issue #30). |
| D17 | **Evidence registry is pointer-first** (§18): two typed root blocks — `credentials[]` (third-party attestations) and `artifacts[]` (works/media) — with a **locator-capability matrix**; in-workspace `media/` reaches public surfaces only via renderer `assets/` output; external paths resolve via per-machine `PASCO_EVIDENCE_ROOT` (env/gitignored override, never committed); symlink/stow = documented power-user convenience only | A claim is not an artifact, and neither duplicates `publications[]`/`press[]` (naming discipline §9.1/§18.1); a private workspace is not a public media host (D14) — the capability matrix protects byte-stability (§15.1) and the URL SSOT (§15.4/§18.4). Direction ratified by the operator (issue #48) |
| D18 | **Per-entry deploy ledger as data** (schema-additive v1.3): `deployments` map (`facts/deployments.yaml`) + optional stable entry `id`s + `origin: template` provenance flag + `pasco status`; deploy state is `pasco`-owned data and `CHECKLIST.md` becomes a generated view (issue #37, §19) | The per-entry question — *mine vs template? published where? in-sync or stale?* — is unanswerable from platform-granularity state (`active`, D11, answers *which variant is live* only); staleness = `contentHash` compare, exact and release-tag-independent (`pasco diff` stays the CHANGELOG hint); only `pasco` mutates the ledger — same write rule as `refine --choose` (D14). **v1.10 (issue #132) adds a second, orthogonal dimension — certification strength (`verified` \| `attested` \| `unverifiable`) over the live artifact, with `out-of-band-drift` as its negative outcome (§19.5); staleness and the `contentHash` basis are untouched** |
| D19 | **The deploy bundle is one `assets/` dir per platform output** (M8; Q9 resolved): `profiles/<platform>/assets/`, not a shared content-addressed store. `profiles/<platform>/variants/` is the exception — the chosen-variant INPUT (#238), preserved by build, never generated; targets are deploy-relative and human-reviewable (`assets/<id>/<basename>` — `artifactAssetTarget`, the single derivation); `assets/manifest.json` records the compile-time sha256 per asset | Deploy surfaces are separate repos (D9/D14), so a shared store has no home; each renderer output is self-contained — README + its assets travel and verify together; byte-parity (§15.1) is a function of deterministic per-output bundling, and the checksummed manifest is what makes a deployed asset verifiable (§18.3 verify column, §18.6). This row is the register entry of the Q9 answer (see the Q-answers section below), not a new decision |
| D20 | **`pasco serve` is a minimal reference adapter over `Core`** (§7), exposed as a **local HTTP contract**. It is minimal **by construction**: no access control, no multi-tenancy, no billing, no persistent storage, no hosting orchestration. Dependency rule: `server` depends on `core`, and only the CLI's `serve` subcommand depends on `server` | Keeps the published surface **small, auditable and dependency-light** — the engine's job is the contract, not the deployment. The **contract is the integration point**, so any consumer (a UI, an editor, a script, a service) may implement its own adapter against it instead of adopting ours. Alternatives: a **feature-rich bundled server** (rejected — bloats the published package and couples the engine to deployment concerns it does not own); **no server at all** (rejected — leaves the engine drivable only from the CLI, so every consumer re-invents the boundary, and there is no reference implementation to test the contract against) |
| D21 | **Contributions are accepted under the Developer's Certificate of Origin 1.1 — no CLA** (issue #95, 2026-10-03): every non-bot, non-merge commit in a PR must carry a `Signed-off-by:` trailer whose email matches the commit author; the canonical text is the root `DCO` file, and the gate is `scripts/dco-check/` (self-test first, `dep-gate` shape) wired as the `dco` workflow | The licence stays **MIT** (`packages/*/package.json`), and with a permissive licence there is nothing left to relicense — so a CLA's only real value (an express sublicense/relicensing grant) would buy permanent contributor friction, a third-party signature-collection app and a legal document to maintain, in exchange for optionality the project has decided not to exercise. The DCO certifies *provenance* of the contribution at zero infrastructure and zero data beyond the git trailer. Alternatives: **CLA** (rejected — friction and upkeep for optionality we don't want); **DCO + relicensing grant** (deferred — cheaper than a CLA and keeps the option open, but a sign-off is weaker evidence of assent than a signature; revisit only if the licence question reopens, and never retroactively for an already-published version). Bot authors are exempt by design: Dependabot cannot sign off, and blocking it would block every dependency PR |
| D22 | **Fact selection is a workspace policy, and it is subset-only** (issue #235, 2026-10-19): a named **view** selects which SSOT entries a rendered profile emits — `.pascorc` → `selection.views` (`mode: all\|tags`, `tags`, `excludeTags`, `excludeKeys`, `orderKeys`); **exclusion always wins**; **no policy ⇒ byte-identical output**. A view **removes entries and never edits one**, so the GEO invariant (Goal 2/3, §15.4) is untouched: it constrains what a fact *says* when it appears, not that it appear everywhere, and `geo.ts:21` already scores absence as neutral. **Every view that omits entries WARNS** (operator's G1 amendment, §21.4) and `pasco status --selection` names each omission and its reason | Selection is the one per-surface adaptation the engine was missing beside `lang` (text) and `refine` (storytelling); §18.9 had already *declared* tag selection with no implementation. One identity, several faces — without duplicating facts. Alternatives: **per-entry `platforms[]` in the SSOT** (rejected — couples the platform-agnostic data to the platform enum, turns it into an N×M matrix, and forces every new platform to edit every entry); **renderer-side filtering** (rejected — every adapter re-implements it, and `check`/`status` would see a different slice than `build`, against the `markdown`/`paste`/`artifact` one-home rule); **overlay files** (rejected — a second source of truth for the same fact, so drift becomes "which overlay won?"); **a workspace per audience** (correct for *separate identities* — §18.9/D15 keeps that — wrong for subsets of one identity, where it recreates cross-repo drift) |
| D23 | **The unit of first class is the presence surface, not the profile** (issue #262, 2026-10-23; restated 2026-10-28 as option B): `surface.kind: profile \| repo-meta \| distribution` (plus the registry-only `identity`, #511/§22.1) is an **additive** dimension on `platforms/registry.yaml` (absent = `profile`; the 49-slug profile enum is untouched), and `releases[]` is the **event** — `{id, version, date, summary, changedUnits[], surfaces[]}` — whose fan-out **reuses** the §19 ledger vocabulary (`in-sync`/`stale`/`never`), derived at read time and stored nowhere. `pasco presence` is the daily board; `pasco release plan` is the launch view (`--json`), ordering surfaces `repo-meta → profile → distribution` and emitting a per-kind factual spine; the announcement copy per channel lives in `skills/` (rule 7 + D9) | A published artifact could appear on **none** of its own operator's surfaces with no representation: no event, no distribution surfaces, no way to ask "which surfaces still owe this publication?". Alternatives: **keep the profile as the unit** (rejected — that question stays unanswerable and every non-rendered surface is unmodeled); **a second state model for releases** (rejected — staleness is already exact and release-tag-independent in §19); **`release` as a top-level command** (rejected by the operator on 2026-10-28: `presence` is the daily board, the plan hangs off it as a view) |
| D24 | **The impact log is a root block and its status is DERIVED** (issue #446, 2026-11-02; direction blessed by the operator): root `achievements[]` (v1.16, §23) records what **changed** — `{id, statement{lang}, kind: metric\|milestone, metric?, refs[], source?, artifactId?, credentialId?, basis, date?, visibility}`. ONE root log, never per-row `outcomes[]`: `refs` (`block:id`) point at the units a result belongs to, so the same result is never duplicated across rows, and `metric` is structured (`value`/`target`/`baseline`/`unit`/`direction`) instead of prose. `basis` (`measured`\|`estimated`\|`reported`\|`attested`) is the honesty field, **not a gate** — `reported` is first class, because the log is useful before the proof exists; `visibility` is **required** so an internal outcome never becomes public by omission. The status (`planned`\|`measured`\|`achieved`\|`partial`) is derived at read time by one core function, never stored; a `target` without a `value` is a plan. `pasco achievements [--targets] [--json]` is the read-only log view | The contract modeled **what a person did** (`highlights`, free text: no value, unit, baseline, target or link) and **what can be proven** (`evidence[]`, project-scoped and requiring a `source`, so an internal outcome cannot be recorded at all), but not **what changed** — so the effect is not captured when it happens and cannot be reconstructed later; a CV from the workspace reads as a list of duties. Alternatives: **per-row `outcomes[]`** (rejected — duplicates one result across the rows it belongs to and leaves no single place to ask "what changed?"); **free text only** (rejected — no baseline/target, so no goal and no derivable status); **store the status** (rejected — it can silently disagree with the numbers it describes, against §20.1's derived-never-stored rule); **make `basis` a gate** (rejected — it would re-create the gap: an outcome with no public artifact becomes unreportable); **`confidence` instead of `basis`** (rejected — `basis` names HOW the number is known, not how sure the author feels) |
| D25 | **The record is the asset; profiles are views** (issue #495, 2026-11-07; imports operator-ratified `bADR-014`, 2026-10-26): the typed SSOT (`facts/*.yaml` under the schema) is the durable asset, and every profile, CV, page, bio or dossier is a projection. The engine owes a **capture path** (`pasco log`, #496) and a **retrieval** (`pasco achievements --since/--until`, #497); it never owes another renderer. `release` (D23) stays the public fan-out; private scoped disclosure (`curate`) is downstream of this frame and is not decided here. `record-as-code` names the contract layer, not a product rename | The founding failure is upstream: a fact accumulates faster than it is filed, and the CV is reconstructed from memory; D23 asks *"which surfaces does this publication still owe?"* but presumes the SSOT is already complete. Alternatives: **presence-first as the whole product** (the current frame — rejected because it presumes a complete SSOT and keeps every claim publication-shaped; D23 remains the public fan-out); **archive as a second truth** (rejected — the inbox is a buffer and the disclosure ledger is an audit record, neither is rendered); **rename the product now** (deferred — brand, npm and `TRADEMARK.md` cost; `bADR-014` §7) |
| D26 | **The CV is a view consumed outside this repo; the pipeline is a consumer, not a renderer** (issue #491, 2026-11-07; operator verdict in session `69e4f277-1172-4ce7-8a11-e8eafe04aded`): a CV/PDF artifact reads `pasco export profile --json` — the public projection by default (D27) — and lives outside this repo, pinned to the export's `source.commit`. The engine owes the **export contract** (#348), the contract gate `doctor` reports and the **honesty findings** (`audit`, `basis`, `visibility`) — never layout, pagination or an ATS check. `export` v2 (`schemaVersion "2"`, `scope`) is the contract a consumer pins, shipped by the #498 umbrella (S4b); private data reaches a specific surface (the CV first) only through `curate` (#501), never by flipping `visibility` (D27) | Why: JSON Resume/yamlresume already own CV→PDF (2026-08-07 prior-art: the gap was SSOT + multi-platform + GEO, not a renderer), and the external pipeline measured three drift classes the engine cannot see (#348) plus a false claim the gates let through (#493) — the defect is in the record, not the page. D25 makes the SSOT the asset and every profile a view; D26 names the one view that is consumed outside, so the engine owes the payload and its defensibility, never the document. Alternatives: **in-engine renderer** (rejected — owns pagination/fonts/DOCX for no contract gain); **delegate to yamlresume** (rejected — its schema has no `achievements`/`basis`/`visibility`, so delegating drops the honesty layer); **no declared surface** (rejected — the CV already exists as a real consumer and drifts unseen, so the engine would owe it no versioned payload) |
| D27 | **Privacy by default: visibility is opt-in** (issues #494/#498/#501, 2026-11-07; operator verdict): every entry that carries `visibility` (`credentials`, `artifacts`, `achievements`, `projects`, `experience`) is **`private` when the field is absent**; `achievements` keeps the field required and `pasco log` writes `private`. `identity`, `bios` and `headlines` carry no field and remain public. `unlisted` stays an explicit state that no renderer emits. Publication is an explicit act: only `visibility: public` entries reach renderers, JSON-LD, `release`/presence and the **default export**. Existing workspaces migrate with `pasco migrate` (schema v2.0), which writes `visibility: public` on every existing entry to preserve today's output; new workspaces and new rows default private. `pasco export profile` defaults to the **public projection** (`--public` names it); `--all` returns the full SSOT. `completeness` reports workspace and public numbers; `geoCheck`/`driftCheck` read the public projection; `validate`/`audit` read the SSOT (`audit --public` for the publishable view). Private data reaches a specific surface (the CV first) only through `curate` (#501), never by flipping visibility | The current rule publishes by omission: absent visibility meant public (§18.5), so a user cannot register internal work without risking a renderer, and a forgotten field is a leak. Making private the default turns publication into a deliberate act and keeps the record usable as a private asset. The cost is a breaking schema major plus a migration; accepted because public-by-default is the leak the operator is closing. Alternatives: **keep absent=public** (rejected — the exact leak); **CLI-only default private** (rejected — hand-authored rows would still publish); **visibility required with no default** (rejected — every existing row fails until migrated and the value still has to be chosen; the migration is the explicit step); **a global `includePrivate` flag** (rejected — a bypass of per-entry visibility; scoped disclosure is `curate`) |
| D28 | **Publishing and exporting are authorized acts, not file edits** (issue #503, 2026-11-07; operator verdict; implementation tracked by #503): a `private → public` transition and a full `--all` export are privileged operations; the engine must refuse them at egress without an explicit authorization receipt over the exact manifest. The receipt is verified offline (hardware key/WebAuthn with user presence; 2FA is a fallback), the operation is appended to an audit log, and an agent environment is read-only and keyless. D27 (#502) makes private the default and the export public; this row adds the authorization layer. `curate` (#501) decides *what* is disclosed; D28 decides *who authorizes* it. The vault at-rest is not an engine deliverable: recommend an existing OSS layer and contribute upstream only for a real gap | D27 reduces accidental publication but does not authorize it: a field edit or `--all` still publishes, and an agent with write access can execute it. A warning is not a control; a signed receipt over the exact diff is. The engine keeps the contract (detect, verify, refuse, log) and the wrapper holds keys/2FA/encryption, preserving D2/D14/D20. Alternatives: **warning only** (rejected — agents ignore or bypass it); **TOTP in the same environment** (rejected — relayable by the agent); **build a vault in-engine** (rejected — at-rest encryption is not egress control and key management is out of scope); **block only the edit** (rejected — hand edits and agent writes still reach publication; gate at egress). **Shipped so far (S503a, §7.11):** the gate over `build`/`export profile`/`post export` — the manifest digest, the private → public comparison against the last recorded egress, the `--confirm` refusal and the append-only `.pasco/egress/audit.log` with `keyId: null`; the signed receipt and the keyless agent are S503b |
| D29 | **`curate` is scoped disclosure: a named, time-boxed bundle over the record** (issue #501, 2026-11-07; operator verdict — ratifies the contract; implementation is its own slice and this row alone changes no behavior): private data reaches a specific surface by an explicit grant, never by editing `visibility` (D27) and never by widening the public projection. A **curation** is `{id, surface, recipient: {label, token}, purpose, expires, view?, include: [<block>:<id>], created}` — `surface` is the consumer it is handed to (the CV first, D26), the optional `view` narrows it through the existing D22 selection (subset-only, never an edit), and `include` names individual `private`/`unlisted` rows by their stable `id`. There is deliberately **no `exclude` field**: narrowing is the `view`'s job (a view rule already carries `excludeKeys`/`excludeTags`, §21.2, applied to the rows the surface receives), so a curation-level deny would only restate it while inviting the reading that a grant can subtract a row. A curation is **additive and scoped**: it only ADDS rows the surface does not already receive, never removes or edits a row, and never flips an entry's `visibility`, so one grant cannot become the new default. Grants are **portable and irrevocable by construction**: a consumer keeps the bytes it was given (the export's `source.commit` pins them), so `expires` bounds *new* materializations and **not** the delivered artifact — said out loud, because an expiring grant that can be re-read is not a revocation, and this decision does not pretend to be one. The **ledger is data** (`facts/curations.yaml`, the D18 pattern: diffable, `pasco`-owned, append-with-supersede, never rendered and never part of any projection, `export profile` included), holding an opaque `recipientToken` and nothing that identifies a person beyond the operator's own `label` — no email, no handle, no address (D27's privacy rule binds the ledger itself); revoking sets `revoked` and keeps the record. v1 is deliberately bare: `public` rows plus the explicitly curated ones, a `private` row never enters by default, and there is **no reader** — no hosted reading room, no auth server, no engine-served per-recipient URL | D26 gives the CV the export contract and D27 makes publication deliberate, but neither answers *"how does ONE private row reach ONE consumer without becoming public?"* — the only alternatives today are flipping `visibility` (the leak D27 closes) or `--all` (the full SSOT, gated by D28 for good reason). A granted, expiring, auditable bundle is the smallest answer that keeps the record private while letting a real consumer see it. Alternatives: **per-recipient profiles** (rejected — a second truth, and §9 already owns where data lives); **flip `visibility` for the handoff** (rejected — publication by edit is exactly what D27/D28 close); **a hosted viewer** (rejected — an access-control service is a product, and an offline engine cannot be the authorization point for it); **read-time keys** (rejected — a consumer outside the engine cannot hold one, and it would make the bundle non-portable); **delete-on-revoke** (rejected — the consumer's copy is already out, so deletion would be a false promise and a lost audit trail) |
| D30 | **The SSOT directory is `facts/` — `content/` was a naming accident, retired by alias** (operator verdict, session `1a6de89b-534a-489a-ab16-9bfd9ce1c75e`, 2026-11; no issue — raised directly): the workspace directory that holds the typed record is **`facts/`** (`facts/*.yaml`). The name `content/` predates the post stream (#264, #267): it was chosen when no `posts/` grain existed, and once the three grains were named (identity SSOT · generated `profiles/` · the `posts/` stream) `content` sat ambiguously between "the record" and "content to publish" — the exact confusion `posts/` was carved out to end. **`facts/` says what the grain is**: deterministic, schema-checked facts (D4), the thing every profile is a view of (D25). **The alias is dual-read, never dual-write:** `load()` resolves the SSOT directory as `facts/` when it exists, else falls back to `content/` (legacy workspaces keep loading, byte-for-byte); a workspace holding **both** is a load error (D12 — ambiguity is a defect, not a default). `pasco init` scaffolds `facts/` for new workspaces; existing workspaces rename **opt-in** with `pasco migrate --facts-dir` (never automatic — a surprise rename in a user's repo is the failure mode D14 guards against). Docs, templates, skills and error messages name `facts/`; the string `content/` survives only here, in the alias, and in the migrate report (`renamed content/ -> facts/ (D30)`) | Why now: zero users today means the rename's blast radius is one workspace (`profile-data`) and this repo's docs — the same rename after onboarding users would break every workspace README, script and muscle memory at once. The alias makes the migration two commands (`pasco migrate --facts-dir`, commit) instead of a coordinated breaking release, so deferring buys nothing and accrues naming debt in every new doc. Alternatives: **keep `content/` forever** (rejected — the operator's confusion is the product's future users' confusion, cheapest to fix now); **`profile/profile/`** (rejected — the workspace is already the profile, §9.1; the double name reads as a bug); **auto-rename on first load** (rejected — the engine writing to the user's repo uninvited violates the workspace-as-user-data posture, D14); **support both indefinitely with no error** (rejected — two SSOT directories is two truths; ambiguity must fail loudly, D12) |
| D31 | **`experience[].highlightRefs` — the highlights channel gains an explicit `block:id` pointer** (issue #529, ratifying option A of #493, operator verdict 2026-11-12): `highlights` values stay strings; the new OPTIONAL `highlightRefs[]` field on the experience row lists the `block:id` units that back its bullets — one flat list per row — using exactly the `achievements[].refs` grammar (same pattern, `uniqueItems`, core-resolved: a dangling ref fails `load`, same class as `artifactRefs`; a public row pointing at a private entry is the §18.5 leak). `pasco audit` grades PUBLIC rows' pointers: `claim-against-unbuilt` when a `projects:<id>` target is not in a delivery state (`active`/`maintained`/`archived`; `planning` is not; an ABSENT `status` is not a finding either — it asserts nothing), `claim-without-proof` when the target has no `evidence[]` row with a `source` — both WARN under the `unsourced-claim` class, never FAIL, and v1 grades only `projects:` refs because `projects` is the only block that carries `evidence[]`. A private experience row never emits findings (D27). Option **B** (posture inside the highlight, `{text, basis?, refs?, source?}`) is NOT ratified: it needs an explicit operator blessing plus a schema major, and is recorded here as direction only — this row must not be read as B being silently skipped | #493 measured the defect: a false highlight ("SaaS architecture for clinical management (see CLAPPS.AI)") passed every gate and published on the CV because the highlights channel carried no pointer and no rule asked for one. A `block:id` pointer is deterministic — no prose matching, no language heuristic; grading it against the cited block's `status`/`evidence[]` catches exactly that case. Alternatives: **B (posture in the highlight)** — rejected for now: closes the channel structurally but costs a migration of existing rows and of the renderers that consume `highlights`; revisit with A's evidence in use; **C (derive CV bullets from `achievements[]` filtered by `refs`)** — rejected for now: consumer policy, not an engine rule, and premature before A; **D (nothing in the engine)** — rejected: it is the state that produced #493 |
| D32 | **`credentials[].verifyMode` — the STRENGTH of the verification pointer** (issue #556; operator OK 2026-12-01, from a fresh-pass finding on a private workspace): `verifyUrl` keeps its meaning (§18.4: the credential's one URL SSOT member) and gains a separate OPTIONAL strength: `direct` (a page that IS the proof — a DOI, Credly, the issuer's own record) \| `lookup` (a public register consulted by name, not the title's own record) \| `request` (a verification request to the issuer). Absent = `direct`, so a workspace that never declares it keeps byte-identical JSON-LD `url` and renderer `[verify]` links. `lookup`/`request` withhold BOTH assertions: `credentialLdEntries()` emits no `url` (§18.9) and the renderer emits no `[verify]` label — the engine stops claiming that a channel is the credential's own proof. resolution stays a requirement — `live-link` (§18.8, M3/M4) — but **no offline check reads a `verifyUrl` today in any mode**, so withholding it adds no verification and loses none. `pasco check` gains `check/verify-url-document-host` (WARN) for a document host declared, or defaulted to, `direct` | The measured case is real: a national register's consult form and a scanned PDF both ended up as the title's own `url` and as a `[verify]` link. Both are legitimate things to point at; neither is a proof. The SSOT had no way to say so, so the only honest options were dropping the official link or publishing a false claim. Why an enum and not prose: the SSOT stores facts, not free text, and a rendered label must be deterministic — the exact precedent is `achievements[].basis` (D24). Why a flat field and not `verification: { mode, url }`: §18.4 defines the URL SSOT as a union of FLAT fields, and a nested object would give the same URL two homes (§18.1). Why default `direct`: `lookup` as default would rewrite every existing workspace's bytes (§15.1). Alternatives: **enum with no default** (rejected — every row fails until migrated, and the migration still has to choose); **reinterpreting `verifyUrl` as a channel** (rejected — changes every workspace's JSON-LD and makes the normal case inexpressible); **free-text `note`/`howToVerify`** (rejected — unvalidatable prose, no deterministic rendering); **document-host finding as ERROR** (rejected — heuristic with plausible false positives; promotion stays a measured decision under #283's severity freeze) |
| D33 | **Messaging channels enter as publishable surfaces, not as a flag** (issue #571, parent epic #563; operator verdict 2026-12-08): a messaging channel is a surface like every other one — a member of the ONE shared platform set (D16) under the registry's existing invariant (`kind: profile`, `deploy: manual`, D9) — and **never** a boolean or attribute flag on `identity`. `whatsapp` (WhatsApp Business) is the first member whose channel is the owner's **own phone number**: `discord`, `slack` and `telegram` are already `member` rows (since v1.2, same `deploy: manual` posture) and model the audience's gathering place — a server, a workspace, a channel — none of them addressed by the owner's number, so #574 adds the messaging family beside them instead of overloading them. Where the claim model runs is already decided, and this row does not widen it: `socialHandles` stays brand-facing (§17.1; the core contract says so) and `pasco check` runs the handle rules only for `flavor: brand` (`implemented.handleMatrix`), so a person workspace's exposure — and whether it gets the channel at all — is #574's to decide; the codes it reuses are the existing `drift/handle-claimed-not-linked` and `drift/handle-host-mismatch` (`pending` \| `claimed`). The surface's own copy and caps (business catalog, opening hours, category) are knowledge — `skills/whatsapp` (#572) — and reach **no** contract field: the only schema surface this direction needs is the enum value itself (#571), and `pasco entity`/`structuredData()` is untouched, so `sameAs` vs. `contactPoint` for a phone number stays #563 decision 2. No flavor is a gate here: D16's enum is shared, §17.2's flavor is data and a block is not a flavor difference (#481) — so this row adds no registry `flavors` field and no flavor check — and D12's split stands untouched: a declared fact drifts with a WARN, only the schema fails. Relaxing `member` → `profile` for a channel that is not a profile body is deferred to #574. `whatsapp-personal` is **deferred, not refused**: a personal number is an identifier git cannot unpublish, so it waits for the visibility model (#545, D27) to give it a private-by-default treatment instead of a plain field — and this deferral is **schema scope, not a disclosure control**: `identity.links[]` is free-form and already publishes a `wa.me` URL into `sameAs` with no gate, so no reader may take the deferral for a guarantee (#586). This row classifies and does nothing else: it changes no behavior, `platforms/registry.yaml` is untouched, and §6 is generated from it by `pnpm gen:platforms` (rule 2) | The surface a user maintains has to be representable: the first dogfood brand qualifies, quotes and closes on WhatsApp while the contract had no word for it, so the agent's only way to pass `validate` was to **delete its main channel from its own SSOT** (#563); the caps of the channels that survived were invented, provenance included (#572, #581). A flag would repeat that failure at a higher price, and the repo already recorded the crack (`docs/ROADMAP.md`, contact channels: no agreed taxonomy, `identity.email` was already a patch over it). Alternatives: **a flag/attribute on `identity`** (rejected — no claim model, no icon, no cap, and it publishes by mere presence); **`wa.me` as a generic `identity.links` row** (rejected — exactly what the dogfood did, and it loses the claim rules, the icon and the cap, the three properties that make a channel maintainable); **overloading `discord`/`slack`/`telegram`** (rejected — those are communities/listeners surfaces, and #574 keeps them as they are); **a per-surface `flavors` field in `platforms/registry.yaml`** (rejected — the enum is shared by both flavors, D16, and #481 already settled that flavor is not the boundary of what a workspace may declare); **a flavor-crossing WARN right now** (deferred to #574 — no file declares which surface belongs to which flavor, so norming the crossing would ship a rule over data that does not exist); **ship `whatsapp-personal` alongside** (deferred — irreversible PII in git, #563 decision 3, D27/#545); **one row for both** (rejected — the `instagram`/`instagram-standalone` precedent, #563 decision 1) |

> **Decision note — the release path (2026-10-24, issue #307).** The release path is the **tag
> run** (guard → build/tests → cohort + CLI over OIDC → GitHub Release → pages deploy);
> `workflow_dispatch` stays the documented override/retry (a `409` duplicate after a published
> tag). Ratified as **camino (c)** in
> [#307](https://github.com/ChristianLuciani/profile-as-code/issues/307#issuecomment-6386416707);
> option (b) — dropping `push: tags` — discarded. **The precondition landed on 2026-10-26:**
> `github-pages` carries `tag v*` beside `branch main`/`gh-pages` (measured), so the deploy leg is
> expected to work from the next tag; the exit criterion — a measured cycle that does not confirm
> it returns to option (b) — and that first measurement live in #327. No new `D` row; #262 owns
> the next.

### D20 — the `serve` scope rule (binding)

`serve` exists so the engine is **drivable from outside the CLI**. That is its whole job.
Anything a **deployment** needs — authentication, authorization, multi-tenancy, quotas,
persistence, billing, scheduling, orchestration — is **out of scope for this repository**
and belongs to whichever consumer or deployment needs it.

Enforcement lives in CI (`scripts/dep-gate/check.mjs`, issue #98), following the
existing **`D3` drift-check precedent** — assert a structural property of the
workspace and fail on drift. The gate runs on every CI invocation: it fails if
`packages/server` (once it exists) declares any runtime dependency other than
`core` — `dependencies`, `peerDependencies`, `optionalDependencies`,
`bundledDependencies` (dev dependencies are not runtime) — and it fails if
anything in `core`'s dependency graph, transitively across all dependency
classes, reaches `server`. Ranges are checked for masquerade (the name-keyed
rules cannot see through them): a dependency key naming a workspace package
must use the `workspace:` protocol, and a `file:`/`link:`/`portal:` range
resolving inside a workspace package's directory is refused. Until
`packages/server` exists, both checks are vacuous (the gate passes and says
so) and the rule rests on review; the checks arm themselves the moment the
package appears.

- `packages/server` may depend on `core` **only**; a new runtime dependency there is a
  reviewable decision, not a routine commit.
- Nothing in `core` may depend on `server` (the arrow is one-directional, which is also
  what keeps the adapter movable).
- The contract is versioned, and a shared conformance corpus **is owed** so that the
  reference adapter and any independent implementation are tested against the same
  cases. It does not exist yet: there are no golden files and no snapshots in this
  repository today, so this is a commitment, not a present property.

If a deployment needs a richer server, it ships **its own** — importing `core`, targeting
the same contract. This repository will not grow one.


## 6. Data model (schema v1)

The executable contract lives in **`schema/profile.schema.json`** (JSON Schema, draft 2020-12 — D3;
Zod generated from it in core, never hand-written). See `schema/README.md` for file mapping and
validation semantics. The sketch below is the illustrative overview:

All textual fields support `{ lang: value }` maps (EN required; ES, FR optional per field).
Facts (dates, DOIs, URLs) are language-independent — **the GEO anchor**.

**Brand flavor (D15, §17 — additive, v1.1):** `flavor: person | brand` at root; brand
workspaces add `socialHandles[]` (handle matrix, `status: claimed|pending`), `press[]`,
`audiences`, and the org identity variant (`orgName`, `logo`, `brandVoice`, `mission`,
`tagline`, `established`). The publication blocks `newsletter` and `podcast` are
**flavor-neutral** (#481): a person workspace may declare them — the writer with a
newsletter is the common case. Person-only root blocks (`experience`, `publications`) stay
optional and keep their meaning (essays/issues for a brand).

**URL scheme boundary (issue #53):** every URL field validates `^https?://` at the single
source (`$defs/url`, additive constraint on top of `format: uri`) — `format: uri` alone
admits non-http schemes (`javascript:`, `data:`) that renderers would emit verbatim
(§15.4/§18.4). The SSOT validates the scheme; renderers need zero per-emit filtering.
Negative fixture in `scripts/schema-check/fixtures/` (invalid-bad-url-scheme).

**Contact email (issue #71 — additive, v1.5):** `identity.email` is the contact email as a
**fact** (like name/location), validated by pattern (`^[^@\s]+@[^@\s]+\.[^@\s]+$`), NOT a
link. v1.4's scheme boundary had no home for an email: workspaces modeled it as a
`mailto:` row in `identity.links[]`, which `^https?://` rejects — breaking
`profile-data-template` (every new workspace failed `pasco validate` on day one) and the
operator's workspace. Decision (blessed by the operator, 2026-09-14): a dedicated fact
field — `mailto:` stays rejected in `links[]` (the #53 boundary holds on every URL field),
renderers emit the email as a **mailto: href** in the Links section (output-only) and as
the schema.org `email` property on `Person`/`Organization` JSON-LD; `sameAs` stays
page-URLs-only (a `mailto:` URI is not a reference page).

**Answer-engine surface (issue #288 — additive, v1.10):** `identity.definition` and root
`faq[]` are the two things an answer engine can quote — the half the data model lacked.
`definition` is one sentence of the form "X is a …" per language (EN required), ≤ 160
chars per value and it must contain the entity name — the length cap is schema-enforced;
the name check is a `geoCheck` rule (geoCheck v2, #289). `faq[]` carries the questions
THIS entity answers, as **facts with langMaps, never invented copy** (same curation rule
as `bios[]`, D11/D14 — an answer `refine` invents is a claim with no source and gets
dropped by cite-aware systems, §8): `q` ≤ 90 chars per value and unique per workspace
(JSON Schema cannot express it — duplicates collapse into one answer surface), `a` ≤ 320
chars (beyond that it is prose, not an answer), optional `source` = the `$defs/url`
scheme boundary (an answer with no pointer is a claim), 3–20 entries (below 3 there is no
surface; above 20 it is a page, not a profile). Consumers: `structuredData()` exposes
`description` from `definition` on the Person branch (emitted **only** when declared,
never invented; EN fallback, §11) and as the canonical description on the brand branch,
where it **wins over `mission`** — a brand without a definition keeps the v1.9 mission
fallback byte-identical (same slot, same key order). The answer surface is a separate
`FAQPage` JSON-LD node (`StructuredDataReadiness.faqJsonLd`), emitted only when `faq[]`
exists — never an empty one; it is its own field, never folded into `jsonLd` (a different
schema.org `@type`), and it carries no `@id` (the engine never invents an anchor, §15.4).
`description` joins the Person `considered` list, whose denominator is now **fixed at 8**;
it counts as *populated* only when declared, so a person declaring the seven pre-v1.10
fields and no definition moves from 1.0 to 7/8 — the declared, honestly-accounted delta
(same class as the v1.6 entity-id move), not a shrink of what the workspace declares.
The node has a consumer: `pasco entity --jsonld` emits it as its own `<script>`
block after the entity block and `pasco entity --json` exposes it as `faqJsonLd`
(#360, §7.2). A *published page* still has no producer — the renderers embed
`jsonLd` only — and that surface remains the M5 web renderer's job (`surface.kind`,
D23), declared here, not closed.
The competitive split measured
2026-10-23 (`[WEB]`, #288 evidence: a GEO competitor ships 12 question-shaped H2s and
zero structured answers) is engine-ownable: the SSOT, not the renderers, is the surface.

**Nationality (issue #334 — additive, v1.13):** `identity.nationality` is the ISO 3166-1
alpha-2 **code** (uppercase, e.g. `VE`) — a citable fact distinct from `identity.location`
(residence). The JSON Schema pattern `^[A-Z]{2}$` asserts the code's FORM, so `ve`,
`Venezuela` and `VEN` fail at the boundary (D12 fail class); membership in the published
code list is not enforced — an `enum` would go stale and reject valid or newly assigned
codes. Consumers: `structuredData()` emits the schema.org `nationality` property as
`{ "@type": "Country", identifier: "<code>" }` on the **Person** entity JSON-LD — a Person
property; the Organization (brand) branch never emits it (a brand has no nationality; its
origin fact is `established`, and an origin location would be `foundingLocation`, not
modeled). Optional and outside the `ready` gate **and the completeness ratio**: a workspace
that omits it validates, emits, and scores exactly as before (no behavior change, §15.4).
**Decision (operator, 2026-10-26):** Person-only is the contract — a `flavor: brand`
workspace may declare `nationality` (identity is shared and JSON Schema has no
flavor-conditional), the value validates, and the Organization branch emits no node.
Surfacing that drop as a runtime finding is **not** part of v1.13; it would be new
drift/geoCheck behavior, reopened only with a concrete consumer.

**Publication classification (issue #349 — additive, v1.14):** `publications[].kind` is
the **structured** answer to *what kind of output is this* — a closed enum
`journal-article` | `preprint` | `conference-abstract` (the minimum set that covers the
real workspace; extensible in a future minor). It exists because classification was
living outside the contract as per-consumer `venue`-string heuristics ("Carbon Trends" →
peer-reviewed, "SSRN Electronic Journal" → preprint, "… (abstract)" → abstract), the
exact drift the engine exists to prevent: a new venue must never fail a consumer's check
nor be classified by prose. **`peerReviewed` is derived, never stored:** it is exactly
`kind == journal-article`, the same derive-never-store discipline as
published-vs-in-development (§15.3/§20.1); a real exception is documented here *before*
a boolean is added. **Additive:** `kind` is optional — a row without it validates and
renders byte-identically to a pre-v1.14 workspace, and the existing row fields keep
their meaning. Consumers that need counts (arbitrated / preprints / abstracts, a year
window, co-authorship) MUST require the field explicitly instead of inferring it; the
engine does not guess. `publications.counts` on the compiled profile is deliberately
**not** part of this minor — it is #348's follow-up.

**Platform set (D16 — additive, v1.2):** ONE shared enum for both flavors — the union of
Postiz's 34 supported networks ([OFICIAL] docs.postiz.com llms.txt, fetched 2026-09-02) plus
**15 operator extras**: the six v1 non-Postiz surfaces (`github-readme`, `upwork`,
`researchgate`, `substack`, `patreon`, `github-org`) + `ghost`, `spotify`, `soundcloud`
(v1.1, brand §17) + `kofi` (v1.7, issue #130) + — v1.8 (issue #133) — the creator
monetization platforms' new members `buymeacoffee`, `liberapay`, `gumroad`, `payhip` +
`hotmart` (v1.9, issue #137 — storefront + memberships for the Spanish/Portuguese-speaking
markets, EC payout carried `[?]` per the #133 precedent).
The count arithmetic is generated from `platforms/registry.yaml` below.
New slugs are Postiz verbatim (`linkedin-page`, `instagram-standalone`, `devto`, `gmb`,
`warpcast`, `moltbook`, `mewe`, `tumblr`); v1 person surfaces keep their names. The enum is
also the `socialHandles` key space.

**Family declaration — `creator-monetization` (v1.8, issue #133, docs-first):** the repo-internal
family label for the **creator monetization platforms** (the canonical industry term; renamed
from the provisional `creator-support` wording of #130/#133 — the rename is recorded in the
CHANGELOG). Its slices: **membership/subscription** — `patreon`, `substack`; **tip jar /
one-off support** — `kofi`, `buymeacoffee`; **recurrent donations** — `liberapay`; **creator
storefronts** — `whop` (Postiz parity, v1.2), `gumroad`, `payhip`, `hotmart` (v1.9,
issue #137). `twitch`/`youtube` keep
their native monetization programs inside their own slugs — no new entries. The family is
declared in this paragraph and in each platform's schema description line only — never as a
hard schema `family` field (zero consumer breakage; a hard field would be a separate SPEC
proposal). Paste deploy per D9 for the v1.8 members and `hotmart` (no management API for
the profile body — developers.hotmart.com covers sales/products [?], issue #137).

**Platform families (post-v1.8, issue #138, docs-first):** the D16 platform set is grouped
into declared families — prose labels + purpose + members + backlog only, never a hard
schema `family` field (same reserve clause as `creator-monetization` above). Backlog
members are NOT enum entries: each lands through the #133 member chain per slug
(schema → core → CLI → renderer → SPEC slice → skill with its own sourced research) only
on real operator demand, and every backlog surface must verify its **official eligibility
page before any claim** is made about it (evidence rule). Descriptors below are operator
research notes ([MI] issue #138, 2026-10-05).

<!-- gen:platform-families -->
<!-- GENERATED by scripts/gen-platforms/gen.mjs from platforms/registry.yaml — do not edit by hand. -->
6 + 3 + 1 + 4 + 1 = 15 extras; 34 + 15 = **49**.

| Family (label) | Display | Purpose | Members (enum) | Backlog (not enum — eligibility page before any claim) |
|---|---|---|---|---|
| `creator-monetization` | Creator monetization platforms | audience pays for content, memberships or works (declared v1.8, #133) | `patreon`, `kofi`, `buymeacoffee`, `liberapay`, `gumroad`, `payhip`, `hotmart` (v1.9, #137 — EC payout `[?]` carried per the #133 precedent), `substack`, `whop` (Postiz parity) | `gofundme` (deferred — no EC organizer payout, #133) |
| `freelance` | Freelance marketplaces | client-facing surfaces — the product is the operator's professional time | `upwork` (v1, retroactive) | `freelancer` (freelancer.com, global), `workana` (Brazil-founded, LatAm-wide ES/PT — EC-priority candidate), `fiverr` (boundary: gig **storefronts** of services — filed here with that note) |
| `presence-repo` | Repository presence surfaces | the metadata of the code artifact itself — repo description/topics/social preview, release notes, the npm package page and the project site (D23) | — (no enum entries) | `github-repo-meta` (repo description, topics and social preview — the GitHub artifact's own metadata), `release-notes` (the GitHub Release body for a tag — the canonical record of what shipped), `npm` (the published package page (README + package.json derived) — not a profile body), `site` (the project page under site/ (generated at deploy, #277) — HTML, never an enum slug) |
| `presence-distribution` | Presence distribution channels | where a release is announced, not where an identity body lives (D23) — the copy per channel lives in skills/, never in the engine | — (no enum entries) | `hacker-news` (Show HN / launch thread — one announcement per release, judged by the community), `reddit-post` (subreddit post (r/opensource, niche subs) — distinct from the reddit PROFILE slug), `x-post` (launch thread/post — distinct from the x PROFILE slug), `linkedin-post` (feed post — distinct from the linkedin PROFILE slug), `devto-post` (cross-posted article — distinct from the devto PROFILE slug), `awesome-lists` (curated-list inclusion (awesome-*) — a distribution surface with its own contribution rules) |
| `job-boards` | Recruiting surfaces | recruiter-facing CV surfaces — the buyer is a recruiter and the native content is the structured CV the SSOT already models (`experience[]` / `education[]` / `skills[]`); GEO hook = name-reputation in search results only | — (no enum entries) | `infojobs` (Spain + LatAm), `computrabajo` (Ecuador-founded + LatAm-wide — `[MI] — verify` the whole descriptor; in-session corroboration inconclusive, PR #140 review F1), `indeed` (aggregator) |
| `identity` | Identity link targets | an identity profile that lives on another site and has NO renderable body in this engine — declared so `identity.links[].platform` is the registry's key space, not a second vocabulary (#511) | — (no enum entries) | `github` (the GitHub profile the link points at — this row is the LINK TARGET, not the member whose body the engine renders), `orcid` (the ORCID researcher profile — an identity link, never a rendered body), `scholar` (Google Scholar citations profile — an identity link, never a rendered body), `website` (the profile owner's own site (the CV) — `slug: github` is the mark the README already drew for this link) |
<!-- /gen -->

Boundary notes (issue #138):

- `linkedin` stays **un-bucketed** — hybrid social + recruiting network and a v1 enum
  member; noted here as hybrid for clarity, a member of neither family.
- The `fiverr` boundary (gig storefronts of services) is a docs note, not a family of its
  own.
- Explicit reject candidate: `toptal` — invite-only talent network, not a self-serve
  surface for a one-person brand (`[MI]`; verify at any future consideration).
- Un-declared stays un-declared (YAGNI — a concrete consumer first): `github-readme` /
  `github-org` (portfolio/README surfaces) and `researchgate` (partially academic /
  publishing) belong to no family; `substack` keeps its v1.8 `creator-monetization`
  membership while its publishing aspect remains un-declared.

**Platform icon metadata (presentation, #511):** a registry row may declare
`icon: { slug, color, label }` — the badge service's `logo` identifier (normally the Simple
Icons name, but not always: Simple Icons ships no LinkedIn entry, so that badge draws no mark
and the row declares it), the brand hex without `#`, and the text the surface prints. It is **presentation metadata, not an asset**:
the engine vendors no SVG, ships no icon binary and never fetches one; a consumer (each
renderer, and a view living outside this repo such as the CV) resolves
`identity.links[].platform` → this block. `pnpm gen:platforms` projects it as
`PLATFORM_ICONS`, and the badge surfaces read that projection instead of keeping a table of
their own. (`github-org` still keeps a curated table of its own — #511 reported that
gap and did not migrate it. The reason is no longer missing data: every member row carries
an icon except a recorded set whose mark no accessible source ships — its single home is the
coverage test (`packages/core/tests/platform-icons.test.ts`, #575), not this paragraph. But four of that table's
values disagree with the registry's sourced ones, so migrating it changes rendered bytes,
and #428 settled that trade the other way (operator verdict 2026-11-02: the curated set
stays declared and pinned, and a generic fallback is deliberately not implemented). #575
closing the data gap does not reopen it.)
A link platform with no icon is a `check/link-platform-icon` **warn** in
`pasco check`: the link still renders as text, so the gap is reported and never fatal. The
`identity` family above is that key space — an identity profile on another site with no
renderable body here — and its rows carry `kind: identity` (§22.1), not `profile`. Two
contracts keep the block honest: `label` is ONE badge token (a space would segment the
shields path, so the badge prints a short mark, not the brand's full name), and the row's
`sources` must carry the evidence for the hex — naming where the platform was verified is
not evidence for a color.

Single-source discipline is enforced, not trusted:
`check.platform` MUST equal `["all", ...platform]` (schema-check self-test) and core
`PLATFORMS` MUST mirror the schema enum (vitest contract test). Schema parity ≠ skill
coverage — per-platform skills are separate follow-ups.

```yaml
identity:      { name, email?, definition?, nationality?, location, photo, links[] }   # definition = the canonical "X is a …" sentence (v1.10, #288); nationality = ISO 3166-1 alpha-2 code (v1.13, #334)
positioning:   { statement: {lang}, audiences: {lang: angle}, geo: { semanticAssociations[], citationsGoal } }
bios:          [ { platform, lang, length: short|medium|long, text } ]   # generated + curated
headlines:     [ { platform, lang, text } ]                   # per-platform, per-lang
skills:        [ { name, level, keywords[], geoKeywords[], platformWeights{} } ]
experience:    [ { id?, origin?, role, org, start, end, highlights{lang}, visibility? } ]   # id/origin — D18 §19; visibility — v2.0, D27 (absent = private)
projects:      [ { id?, origin?, name, status, description{lang}, links, keywords{}, evidence[], artifactRefs[]?, visibility? } ]   # artifactRefs — v1.12, #333; visibility — v2.0, D27 (absent = private)
publications:  [ { id?, origin?, title, venue, year, kind?, doi, orcidId, artifactRefs[]? } ]   # kind — v1.14, #349
credentials:   [ { id, kind, title, issuer, credentialId?, verifyUrl, verifyMode?, issued, expires?, visibility? } ]   # verifyMode — v2.0, D32 (direct|lookup|request, absent = direct); visibility — v2.0, D27 (absent = private)
artifacts:     [ { id, kind, title, description{lang}?, locator, checksum?, license?, tags[], visibility? } ]   # visibility — v2.0, D27 (absent = private)
keywords:      { seo: { platform: [] }, geo: { associations: [], claims: [] } }
checks:        [ { platform, rule, value, surface? } ]         # declarative; surface = headline|bio|both (#240)
active:        { platform: { lang, variantId, chosenAt } }    # which variant is live
deployments:   { <ledgerKey>: { <surface>: { deployedAt, contentHash, source } } }   # per-entry deploy ledger (D18, §19)
faq:           [ { id, q{lang ≤90, unique}, a{lang ≤320}, source? } ]   # the citable answer surface, 3–20 entries (v1.10, #288)
releases:      [ { id, version, date, summary{lang}?, changedUnits[], surfaces[] } ]   # the release event and its fan-out (v1.15, D23 §22)
achievements:  [ { id, statement{lang}, kind: metric|milestone, metric?, refs[], source?, artifactId?, credentialId?, basis, date?, visibility } ]   # the impact log (v1.16, D24 §23)
```

**Evidence registry (D17, §18 — additive, v1.4):** `credentials[]` and `artifacts[]` are
the proof layer — pointer-first, visibility-scoped. `projects[].evidence[]` keeps its
claim semantics and may reference registry ids (`credentialId`/`artifactId`); canonical
blocks (`publications[]`, `press[]`, and `projects[]` since v1.12/#333) keep their domains and
gain `artifactRefs` instead of becoming registry kinds. Naming discipline: the word
"evidence" stays claims-only (§18.1).

**Deploy ledger (D18 — additive, v1.3):** `deployments` records, per *trackable unit*
(row entries with a stable `id`, composite `bios`/`headlines` keys, root fact blocks),
which **surface** the unit was confirmed deployed to, when (`deployedAt`), and its
`contentHash` at deploy time. `pasco status` derives the sync state (`in-sync` / `stale` /
`never`) from that hash, and `origin: template` (shipped by the template's fictional
examples) marks template-provenance entries — absent means user-authored. Detail: §19.

**Impact log (D24, §23 — additive, v1.16):** `achievements[]` records what **changed** — a
metric (`metric`: value/target/baseline/unit/direction) or a milestone — where
`experience[].highlights` records what was done and `projects[].evidence[]` records what can
be proven. One root log, never per-row `outcomes[]`: `refs[]` (`block:id`) point at the units
a result belongs to, so one result is not duplicated. `basis` (`measured` / `estimated` /
`reported` / `attested`) declares HOW the number is known — capture first, prove later — and
`visibility` is **required** (internal outcomes are common and must not become public by
omission). The status (`planned` / `measured` / `achieved` / `partial`) is **derived at read
time**, never stored; a target with no value is a plan.

## 7. Core interfaces (deep module)

```ts
interface Profile { /* normalized model compiled from facts/*.yaml */ }

interface Core {
  load(workspace): Profile          // parse + validate (Zod from schema) + normalize
  driftCheck(profile): Issue[]      // fact contradictions across platforms (also GEO blocklist)
  geoCheck(profile, lang?): GeoReport // consistency score, structured-data readiness, semantic anchors
                                    // lang (default 'en') is the language the assembler reads;
                                    // `pasco entity` passes its resolved --lang so gaps and JSON-LD agree
  completeness(profile, policy?): CompletenessReport   // weighted checklist + % (§20, issue #102)
  compile(profile, platform): PlatformProfile   // language-aware slice for a renderer
}

interface Renderer {
  id: 'github-readme' | 'linkedin' | 'upwork' | 'x' | 'researchgate' | 'substack';
  render(p: PlatformProfile, opts): { text: string; assets?: string[] };
  deploySpec: 'git' | 'api' | 'manual';   // manual → playbook + checks
                                          // must equal pasco.deploySpec (CI-asserted, #165)
}

interface SkillChecks {  // from skills/<platform>/checks.yaml — the PREMISE catalog
  run(p: PlatformProfile): CheckResult[]; // the premises it declares (fact-present, …); char caps are
                                          // the workspace catalog or the package defaults (SPEC §7 `check`)
}
```

**One declared home for `id` + `deploySpec` + asset consumption (issue #165).** The
manifest is the source: `"pasco": { "platform": "<id>", "deploySpec": "<spec>" }`, plus
`"assets": true` on the renderer that consumes the media bundle (§18.6). The module keeps a
typed copy of the two capabilities (`export const deploySpec`, `export const consumesAssets`)
because the render seam is code, not data — so the pair has one *declared* home and one
*gate-checked* projection, not two hand-kept lists: `renderer-map.test.ts` asserts each module
copy agrees with the manifest. `pnpm gen:renderers` projects the manifest into the CLI's
`RENDERERS` map (`packages/cli/src/generated/renderers.gen.ts`, committed, never hand-edited);
CI asserts the projection is fresh, that every declared platform is in `$defs.platform.enum`
(the contract), that the association is one-to-one, and that the module copies agree — a
renderer without a resolvable platform fails the gate loudly, it is never skipped. The
machine-readable registry (#154) adds the reverse assertion (every platform in the enum has a
declared renderer or an explicit "not implemented yet").

`pasco` (CLI) commands — v1:

| Command | Purpose |
|---|---|
| `pasco init` | scaffold a profile-data workspace from the template |
| `pasco validate` | schema (fail) + drift/geo checks (facts warn). Text mode renders one line per GEO code that scored 0, prefixed by its severity tier — `warn: [code] …` is a warning, `info: [geo/freshness]`-style lines are NOTES, never warnings (v1.10 tiers, #322); a code that scored above 0 renders no finding line, and `absent` tier = `warn`. A code with nothing to measure renders one `n/a: [code] …` line instead (§8/#399): it is not a finding — its `score` is not consumed by the overall, so it is neither a warning nor a note. A section in which no code can contribute weight prints `n/a` instead of `0/100`. `--json` carries every check (with its `severity` and `detail`, plus `applicable: false` on an N/A code or section) — a check whose detail holds an anomaly note (future-dated freshness) is always fully visible there. The human report prints the index's basis before the number — `basis: heuristic index over the declared fields (geo-heuristic-v2) — not a measurement of citations` (#433) — and `--json` carries `geo.basis` plus `geo.measured: false` on the report, so no consumer can quote the number as measured citability (§8). A schema refusal prints one line per violation — `  <path>: <message> — <hint>` when a hint exists — and `--json` carries each violation as `{ path, message, hint?, expected?, actual? }` (the refusal contract, §7.13). The GEO section ends with one `next:` line naming the three highest-weight unmet gaps (`  next: [geo/sameas-links] (0.12) · …`), and `--json` carries the same list as `geo.nextGaps[]` (`{ code, weight, detail }` entries, §8). Contract: §7.13 |
| `pasco doctor [--json]` | the **engine · schema · workspace** reading on ONE line (issue #348): the installed CLI version, the profile-contract version this build validates (derived from the schema `$id` by `pnpm gen:zod`, never a literal), the resolved workspace path and whether it loads, plus the `.pascorc` engine requirement, whose state is named in one token: `absent` (nothing was declared — not a pass, even though a requirement-less workspace stays healthy) · `met` · `NOT MET` with the upgrade command · `INVALID` with the syntax problem. Chosen over overloading `--version` because `--version` describes the binary and must work with no workspace, while `doctor` describes the pair. `--json` emits `{ engine: { name, version }, schema: { version }, workspace: { path, valid, error? }, requirement: { declared, met, state, problem?, source? } }` in the standard envelope, `state` being `absent` | `met` | `NOT MET` | `INVALID`. Exit `0` healthy · `1` unhealthy (workspace fails to load, requirement unmet or malformed) · `2` usage. Offline, no clock, no writes. `--contract-delta` (#439) adds the minors between the workspace's declared `contract` floor and the installed contract, each with the fields it added and the surface that reads them (`--json` → `data.contractDelta`, present only with the flag); it reports and never changes the exit code. Contract: §7.6 |
| `pasco migrate [--json]` | the **schema v2.0 visibility migration** (D27, issue #498): writes `visibility: public` on every `credentials`, `artifacts`, `projects` and `experience` row that lacks the field, so a workspace written under the pre-v2.0 `absent = public` rule keeps its published output. A row that already declares any value is untouched ⇒ idempotent. The write is a **CST insertion** (never a re-serialization): comments, alignment and every existing byte survive; the whole migrated `facts/` goes through the same `load()` gate before the atomic replace under `facts/.pasco-edit.lock`. `achievements` keeps its required field and is never touched. On success with rows migrated it also writes `contract: "2.0"` into the workspace `.pascorc` (creating it if absent), so new rows stay private and a second run cannot republish them. `--json` emits `{ schemaVersion, migrated: [{ file, rows }], rows, missing: [{ block, index, id? }] }`, where `missing` is the post-run residual (empty on success). Exit `0` migrated or already current · `1` load/write failure, or a `>= 2.0`/INVALID contract floor while rows would be rewritten (nothing written) · `2` usage. Contract: §7.6/§18.5 |
| `pasco build [platform] [--view <name>] [--lang]` | render deterministic base texts. **The artifact source is resolved in ONE fixed order** (`renderArtifact`): an active variant body (#238, written verbatim as the platform artifact) → the platform renderer from the generated renderer map → the shared paste source (#239, a manual-paste surface writes `profiles/<platform>.md`). First match wins; `preview` and `edit --check` read the same tree. `--view` resolves a declared view's platform/lang + fact selection (D22, §21). **Egress (D28, §7.11):** `build` is a publication surface, so a unit that moved `private → public` since the last recorded egress (`@profile-as-code/core`'s `egressManifest` comparison) is a privileged act: the command refuses (exit `1`), prints the exact manifest digest and writes nothing; `--confirm <digest>` authorizes exactly that manifest. Every authorized egress appends one line to `.pasco/egress/audit.log` (operation · digest · `keyId: null` until S503b · timestamp) |
| `pasco preview [--out <dir>] [--no-open] [--lang <l>] [--now <iso8601>] [--json]` | the **local view** of the data without publishing it (issue #282): **one** self-contained HTML file — inline CSS, no `<script>`, no external asset, no HTTP server — whose sections are the surfaces `pasco build` would write (`#github-readme`, `#linkedin`, …), each with the check state, plus every surface this language does **not** publish (named with its reason, never dropped). Default `<workspace>/.pasco/preview/index.html`, then opened in the browser; `--out <dir>` writes `<dir>/index.html` and opens **nothing** (the CI-artifact transport, uploaded by the workspace template's opt-in workflow). The text is `renderArtifact`'s — the same active-variant → renderer → paste-source tree `build` writes, selection gate included — and the check state is the same report `pasco check` prints: no second renderer, no second rule engine. A **privacy gate** refuses the write (exit 1) on an absolute machine path, a credential shape, an external asset, active content, or a source outside the workspace (evidence-root media is never inlined; a remote image becomes a note, not a fetch). `--now` pins the freshness stamp — the document is the one declared clock read, and pinning it makes two runs byte-identical. Contract: §7.9 |
| `pasco refine [platform] [--lang] [--variants N]` | AI variants — **agent-driven, model-agnostic**; user picks; commit active |
| `pasco edit <contract-path> [--set <text> [--check]]` · `pasco edit --list [<block>]` | read **or write** **one contract field** by contract path — `positioning.statement.<lang>`, `headlines[platform=<p>,lang=<l>].text`, `bios[platform=<p>,lang=<l>,length=<len>].text`, `identity.definition.<lang>`, `faq[id=<slug>,lang=<l>].q|.a`, `faq[id=<slug>].source`, `identity.links[platform=<p>,label=<l>].url` (read-only, `label` optional) — the last three shipped in #435, with the same resolution rules (exactly one row, `--check` preview, cap pre-flight); `faq[]` is selected by its stable `id` (a repeated id is ambiguous and refused, never index-addressed) and `q`/`a` are langMaps, so their `lang` selector is required. `--set` writes it: **byte-range splice over the original text** (the CST locates; it never re-serializes, so comments/layout survive and the diff is one line), block, multi-line and anchored/aliased scalars **refused** in v1, the file's node must still match the resolved value (staleness → exit 1, never a silent wrong-row write), no-op = 0 + `noop`, temp file + `load()`/schema over a temp copy + **atomic rename** (an invalid edit never reaches disk), concurrent writers serialized by an advisory `facts/.pasco-edit.lock` plus a re-read immediately before the rename (an external editor is the residual window). `--set --check` previews instead: it renders the surface the way `pasco build` does (active variant → renderer → shared paste source, current vs proposed) and prints **the published lines the edit changes**, reporting an edit that does not reach the artifact with its reason instead of asserting it; `identity.definition` is previewed through the entity JSON-LD the renderers embed, and `faq[]` — which has no `pasco build` artifact — through the `FAQPage` node `pasco entity --jsonld` emits (#360/#435). It also reports the edited unit's **surface impact** from the §19 ledger — every recorded surface prints `stale` after an edit that changes the unit hash (or `in-sync` when the record still matches), and a unit with no record rolls up to `never` — derived on every run and stored nowhere (§20). A headline/bio value is pre-flighted against the catalog's own `max-chars` cap — the workspace's `facts/checks.yaml` when it declares checks, else the caps shipped with pasco (#240) with its cited source and tier — over-cap is a WARN, never a block (D12), and a platform with no sourced cap reads `cap unknown` in text mode (`limit: null` in `--json`); `identity.definition`/`faq[].q|.a` are pre-flighted the same way against the contract's own schema caps (160/90/320 chars per value, v1.10 #288), where over-cap is a schema FAILURE the write cannot pass (D12); `--json` carries `{ address, current, proposed, rendered, ok, noop, written, warnings, stale, state, drift, limit, over, variant, reason }` inside the standard envelope (a D22/§21 selection error the write proceeds through is a warning, not a block: the SSOT write is valid even when `build` refuses); a read-only target or a file that changes under the command is exit 1 (`refused` / `stale`, nothing written); its machine contract is frozen for agents (S5, #252): the `--json` field set and the 0/1/2 exit matrix are documented in the CLI README, one test per exit row; `edit` never chooses the live variant (#238 non-goal). `--list` is the read-only discovery surface (#411): every addressable row of the loaded workspace, one per line, built by the same constructors resolution uses (no second grammar), scoped to `positioning`/`headlines`/`bios`/`identity.definition`/`identity.links`/`faq`; link rows are marked `(read-only)` and a link row whose platform cannot be expressed is reported as a warning, a label that cannot be expressed is dropped so the row is listed by its platform when that resolves to one row, and any address that resolves to more than one row (a duplicate headline/bio, a label-less link sharing its platform) is a warning too — never printed as a path `edit` would reject; `--json` carries `{ addresses: [{ address, kind, readOnly }], warnings }`; it never locates a CST node, takes the edit lock or writes (an empty workspace prints the header alone; exit 0 on a readable listing, 1 when the workspace does not load — the same load failure any read reports — and 2 on usage), and combining it with `--set`/`--check`/`--create`/an address is usage (exit 2). `--create <root> [--check]` (#435) is a SEPARATE operation for a root the workspace does not declare yet — the splice never invents bytes, and creation never overwrites one: it writes a schema-valid seed template (`faq`, or its file form `facts/faq.yaml`: 3 placeholder pairs, the schema minimum — placeholders, never invented facts), refuses an existing root under any extension case (idempotent, exit 1, nothing written), takes the same write lock, validates through the same `load()` gate over a temp copy before the write, creates the file with an exclusive open (`O_EXCL`/`wx`, so a root that appeared in the window is refused rather than replaced), and runs the same cap pre-flight; `--check` previews the seed (validates, writes nothing); epic #247, S1–S5 + #435 |
| `pasco check [platform]` | run skill-declared checks before deploy; char limits accept an optional `surface` (`headline`/`bio`/`both`) so a title cap does not flag the bio (#240). The **limit executor** measures the workspace's `facts/checks.yaml` when it declares checks, else the caps shipped with the package (#240); the `max-chars` rows the shipped `skills/<platform>/checks.yaml` declare are **declared and not executed** — no skill row reaches that executor. **`fact-present`** is executed here (issue #283), **for the surfaces whose catalog declares the premise** (the workspace's `facts/checks.yaml` ∪ the shipped `skills/<platform>/checks.yaml`; `link-in-identity` stays a separate premise): the artifact `pasco build` last wrote is compared **symmetrically** against the SSOT render — a URL the surface adds (dangling pointer) or omits (`contradiction`), a date or number either side carries and the other does not (`contradiction`), and a text difference no fact token explains (`contradiction`) are all findings. All are WARN (D12: facts warn), and a targeted surface with no artifact on disk reports the rule as **not run**, never as OK. **The text-difference finding distinguishes the cause** (#578): when the artifact predates the newest `facts/` file **that feeds the render** (the ledger `deployments` and the catalog `checks` are excluded — only a file the render reads can make an artifact stale), the message says **run `pasco build` first** (a difference that survives a build means the artifact was hand-edited); when no facts file is newer, it says the difference is hand-editing. The comparison reads filesystem mtimes, never a clock. **`text/same-across-platforms`** (issue #462, the advisory half of §21.8) is executed here: two *different* platforms carrying a byte-identical `headline` (or a `bio` in the same `length` band) emit a **warn** naming both platforms and the text kind — a heuristic, so it never fails the command and never blocks a build; the same platform across langs and `identity.definition` are exempt. **`check/link-platform-icon`** (#511) is executed here too: a `platform` in `identity.links[]` with no `icon` in its registry row emits a **warn** naming the platform and the link path — the badge is skipped and the link still renders, so the gap is reported, never fatal; `--json` exposes it as `data.linkIcons`. **`check/narrative-coverage`** (#583) is executed here as well: every *claimed* handle on a targeted **paste channel** must have a `bios[]` row **in the resolved lang** — a handle you can log into but cannot fill. Scope, both verified against the render paths: paste channels only (deploy `manual` per the renderer `pasco.deploySpec` data home — a git/api surface deploys itself and its render may not read narrative rows at all, github-org reads neither `bios[]` nor `headlines[]`, so advising rows there would flip the axis without changing the artifact), and `bios[]` in the resolved lang only (`.pascorc defaults.lang`, else `en` — every paste channel's render consumes `bios[]` only, and compile filters by exact platform+lang, so a bio declared in another lang cannot clear the advisory). Emitted as one advisory **warn** per platform that never fails the command; `--json` exposes it as `data.narrativeCoverage` |
| `pasco audit [--json] [--public]` | the **offline diagnostic projection** over the identity: findings only — no score, no prioritisation, no branding (issue #283). `--json` emits `{ schemaVersion: "2", view: "all" \| "public", scope: { catalog, declared, checked, notRun, notBuildable }, findings: [{ class, severity, path, detail, code? }] }` — `scope` makes "measured nothing" distinguishable from "clean" — with three fixed classes (`dangling-ref` FAIL · `contradiction` FAIL · `unsourced-claim` WARN); `code` is present when the class carries rule codes (D31 adds `claim-against-unbuilt` / `claim-without-proof` under `unsourced-claim`); exit 1 iff any FAIL. `view` is the visibility scope (D27, additive): the default `all` is the SSOT — a private row is part of the local diagnostic — while `--public` computes every rule over the public projection, so `driftCheck`/`geoCheck` read the publishable view and a private row never becomes a public finding. Every `path` resolves in the workspace: a drift address is mapped back from the view by row reference (then id), and the one case that cannot be mapped (a stripped clone with no id) is addressed in the view instead — never against the SSOT with a view index. Composes `load` (schema), `reconciledDrift` (drift + the #238 variant reconciliation), `geoCheck` (its `faq-coverage` premise gates the claim rows), the completeness `evidence` premise, the `achievements[]` evidence posture (§23.3), and `fact-present`; it is **deliberately stricter** than `validate`/`check` on the FAIL classes (declared in §7.1) |
| `pasco discover <url>... [--json] [--allow-host <hosts>] [--observations <file>]` | the **provisional Profile** from public surfaces, for a prospect who has no workspace yet (issue #329, §7.10): reads only what a surface itself declares (schema.org JSON-LD + its links), attaches per-fact provenance (`surface` · `url` · `retrieved` · `attested: false`) and lists the fields it did not find as `absent` (never defaulted); runs `driftCheck` over the result plus the two classes discovery owns (`dangling-ref` on a same-host link the pass could not resolve, `unsourced-claim` on surface text). Closed host allowlist checked **before** any request; sequential, no retries, no credentials, redirects refused. `--observations <file>` adds rows the operator read by hand — `surface`, `field` (`name` · `link` · `experience`), `value`, `url`, `retrieved_at` — for the surfaces the machine cannot read (#412, §7.10); those rows make NO request (the URL is a provenance label) and are assembled first, so a declared name beats a machine-read one. Writes NOTHING — no `facts/`, no ledger — and the provisional shape is not the persisted contract. Exit `0` when at least one surface was read or one observation row was given (a surface it could not read is reported per surface, never silently dropped) · `1` when **none** could be read or the observation file is unreadable/malformed (the message names the row) — a host outside the allowlist is refused before any request, and the envelope carries `kind: discovery` rather than an empty profile · `2` usage |
| `pasco entity [--json \| --jsonld [--out <file> [--force]] [--bare]] [--lang <l>]` | the **entity projection** for surfaces this engine does not render (issue #287): the schema.org entity assembled by `structuredData()` — `@id`, `sameAs`, type and fields — plus the readiness `gaps` (geoCheck codes, verbatim). `--json` emits `{ schemaVersion: "1", lang, entity: { id, type, name, sameAs, email }, gaps: [{ code, detail }], jsonld: null, faqJsonLd }` — `faqJsonLd` is the assembler's `FAQPage` node, or `null` when `faq[]` is undeclared (#360); `--jsonld` emits the **same assembler output** the renderers embed as a paste-ready `<script type="application/ld+json">` block, plus the `FAQPage` block after it when the workspace declares `faq[]` (never an empty FAQPage, no invented `@id`, `faq[].source` as `acceptedAnswer.citation`); `--bare` = raw JSON (the entity object alone, or a JSON array of the emitted nodes in block order when the FAQPage is present); `--out <file>` writes the bytes atomically and refuses an existing file without `--force`. **Both modes resolve one `lang`** (`--lang`, else `.pascorc defaults.lang`) so a gap and the emitted field cannot disagree. **One assembler, no CLI-local builder**: the projection never invents `@id` and never re-derives the entity or the FAQPage (§15.4). Exit `1` when `@id` is absent (the entity has no declared home) or the `--out` write fails; `0` otherwise; `2` is usage. Offline and deterministic (D19). Contract: §7.2 |
| `pasco export ai-policy [--out <dir> \| --check [--file <robots.txt>]] [--json] [--lang <l>]` | the §12 M9 stance as an artifact (issue #290): `--out` writes `robots.txt` (**two named groups, no wildcard** — the listed `ai-retrieval` crawlers allowed, the listed `ai-training` crawlers disallowed; the file declares that an unlisted crawler is not restricted, each UA commented with its registry entry/operator/source/date), `llms.txt` (the workspace index, with a coverage assertion over every document it claims) and `AI-POLICY.md` (allowed · blocked · the explicit-list limit · who can change it · the date, quoting the M9 floor verbatim); `--check` exits `1` on an incomplete or unsourced entry, a duplicate token, an `as_of` that is malformed/future/older than 180 days, or a `policy.as_of` that is stale or predates its rows; `--check --file` verifies a **committed** `robots.txt` against the registry instead of the list (#477) — parsing it by group (RFC 9309 §2.2) and exiting `1` with one finding per fact (`missing` · `duplicate` · `wrong-group` · `wildcard` · `orphan-rule`), which catches the two lists swapped — a structurally valid file that states the opposite policy; that mode reads no workspace and no clock. `--out` refuses to write an unsourced or stale list. The crawler list is projected from `platforms/registry.yaml` (`ai:`) by `pnpm gen:platforms` — never a hardcoded UA list in the CLI. Offline; `--check` alone is the declared clock-reading path. Contract: §7.3 |
| `pasco cite-check [<answers.ndjson>] [--json]` | the **citation matcher** over saved answers (issue #291): reads the runner's NDJSON (stdin when no path), matches the workspace's declared entity against each answer and emits, per answer and **never aggregated**, `{ cited, confidence, spans, reasons }`. Fixed ladder — `citation-url` (a citation on the entity's own page or its `sameAs`/claimed-handle set — host, and the declared path or a descendant) and `exact-name` (word-bounded, case- and accent-normalized) are **high**; `alias` (`identity.orgName`) and `handle` (a declared handle) are **medium**; `partial` (any contiguous multi-token prefix of the name, ≥ 2 tokens) is **low**, and `low` is never a citation downstream. The matcher **refuses to guess**: a one-word name hit whose sentence carries no declared disambiguator is ambiguous (`cited: false`, with the longer capitalised reading quoted as `competing:<phrase>`), a mention inside a contrast clause is not a citation, and a declared qualifier or an adjacent capital never disqualifies a hit by itself. Offline, no model, no clock (D19). Exit `0` on a successful read (a non-citation is data, not a failure) · `1` the workspace cannot load, or the input path cannot be read · `2` usage or **malformed NDJSON** (never a silent skip). Contract: §7.4 |
| `pasco curate <id> [--json] [--now <iso8601>]` · `pasco curate --list [--json]` | the **scoped disclosure** of a named bundle over the record (D29, issue #501; **contract only — not implemented**, §7.12): `<id>` materializes one curation from `facts/curations.yaml` for the surface it names — the D22 view derivation plus the explicitly `include`d `private`/`unlisted` rows — and never for anything else. Additive only: it adds named rows to what the surface already receives, never removes or edits one and **never flips an entry's `visibility`** (D27), so the output is strictly narrower than the public projection. `--list` prints the ledger as data (id · surface · `expires` · `revoked`), refuses to render it nowhere else, and `export profile` never carries it. A curation without `expires` is refused at load (absence never decides); an expired one is listed and refused. Materializing is an egress act over the exact manifest, so it carries the D28 receipt obligation like a public export, and every curated row is named in both the artifact and the receipt (`curated:<id>`). There is **no reader and no retrieval endpoint** (§7.12). Exit `0` materialized or listed · `1` a load/schema failure (D12), a malformed `--now`, or a curation refused by name — unknown `id`, missing `expires`, `expires` already past, or revoked · `2` usage (no `id` without `--list`, `--list` with an `id`). `--list` never exits `1` for an expired or revoked grant: it lists them WITH their state and exits `0` — refusing to *materialize* is the `1`, listing is not (the ordinary/default distinction §7.12 draws). Contract: §7.12 |
| `pasco export profile [--json] [--now <iso8601>] [--all\|--public]` | the **normalized profile** for programmatic consumers (issue #348): `{ schemaVersion, engine, source: { commit, generatedAt }, scope, profile }`. **Default: the public projection** (D27); `--public` names it, `--all` returns the full SSOT. In `--all`, `profile` is exactly what `core.load()` returns — **every root the workspace declares, plus every *list* root defaulted to `[]`; an optional *object* root (`newsletter`, `podcast`, `audiences`, `active`) appears only when declared** (no valid empty value exists — §7.5); in the public projection the same roots are present with visibility filtered (private/unlisted entries and their ledger records omitted). `artifactRefs` stay ids a consumer joins to `profile.artifacts[]` (`load()` already refuses a dangling ref), `publications[].url` as declared, `deployments` included in `--all`; the public projection carries only records for public units — never a CLI-local rebuild and never `compile(profile, platform)`'s platform slice (§15.4). `schemaVersion` (`"2"`) is the frozen payload version a consumer refuses if it does not know (§7.5); `scope` is `"public"` or `"all"`; `source.commit` is the workspace git `HEAD` (`null` outside a git repository); **no clock enters the payload** — `generatedAt` is `null` unless `--now` pins it verbatim after a real-calendar check, so two runs over one workspace produce byte-identical PAYLOADS (the run itself appends an audit line, §7.11; the egress audit timestamp is the one clock read on this path and never enters the payload). Exit `1` on a load/schema failure (D12), a malformed `--now`, or an egress refusal (below) · `2` usage (including `--all` with `--public`). **Egress (D28, §7.11):** `--all` is privileged on every run and a `private → public` transition is privileged against the last recorded egress; both require `--confirm <digest>` (refusal: exit `1`, `data.egress`, nothing emitted, nothing recorded — the refusal prints the reason and the manifest digest; the one-line-per-unit transition list appears only when a transition is being authorized) and every authorized egress appends one line to `.pasco/egress/audit.log`. Contract: §7.5 |
| `pasco diff` | what changed since last release (→ CHANGELOG hint) |
| `pasco status [platform] [--mark <ledgerKey> <surface>] [--verify] [--write-checklist] [--completeness] [--selection]` | per-entry deploy report — origin · published surfaces · in-sync/stale/never (D18, §19); `--mark` confirms a manual paste and records the artifact anchor; `--verify` runs the opt-in C1 live check (§19.5, v1.10 — the only network-touching path, and `pasco`'s second ledger write trigger); `--completeness` reports the profile-completeness checklist + `%` (§20, issue #102); `--write-checklist` folds both dimensions into the generated `CHECKLIST.md`; `--selection` (boolean; name it with `--view`) prints the resolved view — every entry emitted, every omission with its reason (§21, D22). **The read report also ends with the derived publication truth per surface (§20.1, #242): ledger · artifact-vs-SSOT · declared cap — computed on every read, stored nowhere** |
| `pasco log --statement <text> --kind metric\|milestone --basis <basis> [flags]` | the **capture path** of the impact log (D25/S2, §23.6, #496): writes ONE schema-valid row to `facts/achievements.yaml` and prints its derived status. `--basis` required (`measured` \| `estimated` \| `reported` \| `attested`); `--visibility` defaults to `private` (D27) and is printed; on `metric` only `--unit` is required — `--target` alone is a `planned` goal and `--value` alone a `measured` result, with `--baseline`/`--direction` optional; any metric flag on a `milestone` is exit 2; `--date` is optional and absent means the row is `undated` (no clock is read, D19), a malformed date is exit 2; `--ref` is repeatable; `--id` is optional and otherwise derived deterministically from the statement + date, a collision is exit 1 with nothing written. The write is atomic (temp copy → the same `load()` gate → rename under `facts/.pasco-edit.lock`), a missing file is created with a header, and appending to a block-sequence file preserves every existing byte (comments/layout; an empty `[]`/null root is the only token replaced). `--json` emits the standard envelope with `{ file, created, row, id, visibility }`. Exit `0` written · `1` load/integrity failure, collision, or a file that cannot be appended (flow-style root, document-end marker) · `2` usage or an invalid input. Offline, no clock, no LLM. Contract: §23.6 |
| `pasco achievements [--targets] [--since <date>] [--until <date>] [--json]` | the **impact log** (D24, §23): one row per result with its DERIVED status (`planned` · `measured` · `achieved` · `partial`), the formatted metric (`72 h → 4 h`), the `basis` and the pointer, grouped by the first `ref`. `--targets` prints only the planned goals. `--since`/`--until` (D25/S3, #497) filter `date` with inclusive boundaries, each bound optional; the two filters are ANDed (status selects the set, `undated` is counted on it, then the range keeps the dated rows inside it); an invalid date or `since > until` is exit 2. A date-less row is never lost: `scope.undated` counts it — not returned by a range in the log view (and the text says so), returned under `--targets` (a goal is date-less by nature). Private rows are part of this local retrieval (D27). `--json` emits `{ schemaVersion: "1", scope: { total, planned, measured, achieved, partial, undated }, achievements: [{ …row, status }] }` with `scope` counting the rows the view returned, so an empty scope is "nothing declared here" rather than a fabricated zero. Read-only, offline; exit `0` on a successful read · `1` the workspace fails to load · `2` an invalid range |
| `pasco skills:export <dir> [--force] \| --list` | copy the skill channels **this package ships** into a directory the user names; `--force` overlays an existing non-empty directory (nothing is deleted), `--list` shows the channels. The two modes are **separate invocations**: a destination and `--list` are mutually exclusive, and passing both is usage (exit `2`), never a silently ignored argument. No per-agent destination is invented. Skill lookup reads only the package's own `skills/`, an explicit `PASCO_SKILLS_DIR`, or the marked workspace checkout (developers) — #253/#254 |
| `pasco sync (--to-yaml \| --to-toml \| --watch) [--overwrite \| -f] [--json]` | **dual-format fact registration** over the `facts/` SSOT (#551): `load()` reads `facts/*.toml` directly through ONE case-insensitive extension predicate shared with the sync utilities (`FACT_FILE_RE`, dotfiles excluded) — across formats YAML wins a root clash (with a warning), the same format claiming one root twice (e.g. `.yaml` + `.yml`, or two casings of `.toml`) is a hard error (`LoadError`), and an empty file contributes nothing. Mirror resolution reuses an existing same-root sibling (`.yaml`/`.yml` or `.toml`, any case) when present, else `<root>.yaml` / `<root>.toml`; `--to-toml` rejects explicit YAML `null` values, and empty files mirror as empty files in both directions. One-shot sync (`--to-yaml`, `--to-toml`, or both) operates on the TOP LEVEL of the facts dir only (matching `load()`'s flat read), lists both directions BEFORE any write, skips existing mirrors unless `--overwrite`/`-f`, and with both directions plus `--overwrite`/`-f` skips pairs whose parsed data is already in sync while reporting differing pairs as a `conflict` without clobbering either side; missing or non-directory facts dirs exit `1`. `--watch` implies bidirectional sync and never overwrites existing mirrors on start (creates missing mirrors only); each edit overwrites only its own mirror, the watcher's own writes are recognized by content and never converted back (hand-authored `.toml` comments survive, and an external edit clears the tracked echo), file deletions do nothing, and a file+mirror pair changed in the same 100 ms debounce window is reported as a `conflict`. **`--json` (declared exception to the standard envelope)**: sync batches (one-shot and per `--watch` event) emit bare `{ converted, skipped, errors }` (one JSON line per batch), whereas a missing direction flag (exit `2`) and pre-sync operational failures caught by `runSync` — missing/non-directory facts dir, `facts/`+`content/` ambiguity, or invalid `.pascorc` (exit `1`) — emit the standard CLI error envelope `{ command, ok, exitCode, error }` (unknown CLI flags exit `2` on `stderr` during flag parsing before dispatch, like sibling commands). Exit `0` ok · `1` conversion errors or missing/non-directory facts dir (in `--watch`, the process stays alive, errors print per event, and `SIGINT`/Ctrl-C exits `1` if any sync batch failed, else `0`) · `2` usage. `pasco edit` stays YAML-only (no CST splice for TOML) and points at `sync` |
| `pasco contract [<dot.path>] [--json]` | the **contract on screen**, offline (D19, issue #568, epic #562): what the CLI's own contract says, with no network and no workspace read. **Derived from `schema/profile.schema.json` — never a hand-written table (rule 2):** the schema bytes ship inside the published package as the generated `PROFILE_SCHEMA_RAW` (`pnpm gen:zod` emits them into `packages/core/src/generated/schema.zod.ts` — the same file the D3 freshness gate already diffs, so the raw copy cannot drift silently), and core's schema reader projects them; a vitest parity test asserts the printed platform enum equals `$defs/platform.enum` and every printed limit equals the schema's, so a schema bump the projection does not follow fails `pnpm test`. Bare `pasco contract` prints one row per root property — type · required/optional · flavor applicability · enum values when an enum · limits (`minLength`/`maxLength`/`minItems`/`maxItems`/`pattern`/`format` — the block projects exactly those six kinds: numeric `minimum`/`maximum`, `minProperties`, `uniqueItems` and limits living inside `oneOf`/`anyOf` alternatives are out of scope, though the example still respects them, so an all-null block means none of the six is declared on the node) · one minimal valid example — valid against the full `load()` gate (the generated Zod plus the four post-Zod checkers `load()` runs, D12 fail class), not only the schema layer: the root examples are assembled into one profile and repaired against core's own checkers when the engine demands a conditionally-required block the schema cannot express (no `if/then` — e.g. `kind: metric` requiring its `metric` block), and a vitest test asserts the assembled examples pass that whole gate, so a row copied into a workspace cannot fail `pasco validate`; deeper scoped examples are schema-derived fragments whose engine validity is defined only on the assembled profile (`pasco validate` remains the authority). `<dot.path>` scopes to a field or subtree (`pasco contract identity.links`, `pasco contract identity.definition`): segments name properties, arrays auto-descend into their items, lang-map keys (`en`/`es`/`fr`) resolve to the value schema, and map keys constrained by `propertyNames` resolve when the key satisfies the declared enum or pattern. Flavor applicability is derived from the schema's own narration marker — a leading `vX.Y (additive, brand)` description tag marks a brand-only node, inherited by its children; JSON Schema has no flavor-conditional (§6), so the marker is the machine-readable signal and the parity test pins the marked set. `--json` emits the frozen `{ schemaVersion: "1", contract, path, node, properties: [{ path, type, required, flavors, enum, limits: { minLength, maxLength, minItems, maxItems, pattern, format }, example }] }` inside the standard envelope — `node` is the scoped node itself (`null` at root), `properties` its children rows; same data, no prose. Exit `0` ok · `2` usage, including an unknown path, which names the nearest existing path — searched over the enumerated schema paths plus the typed path's resolving prefixes and their finite enum keys (a typo inside an open map key space — no `propertyNames`, or pattern keys — names the nearest resolving prefix when one is close enough, else points at the root listing). Offline and deterministic: no network, no clock, no workspace |
| `pasco serve` | run the **minimal reference adapter** (D20) — exposes `Core` over a **local HTTP contract** so any consumer (UI, editor, script, service) drives the engine without re-implementing it. Minimal **by construction**; a deployment that needs more ships its own server against the same contract |

### 7.1 `pasco audit` — the fixed diagnostic contract (issue #283)

`audit` is an **offline JSON projection over existing checks**, not a new analysis
engine and not a service endpoint (the ledger's `PROP-017 §Scope` P1 asks for the
engine-side contract; scoring, prioritisation and branding belong to the consuming
layer). It is a *per-identity aggregate*; `check` stays per-document and exits on
content validity — different unit of work, different exit semantics, so folding one
into the other was rejected.

**Output (v2, frozen).** `pasco audit --json` emits the usual CLI envelope whose
`data` is `{ "schemaVersion": "2", "scope": { "catalog": "shipped" | "not-shipped",
"declared": [...], "checked": [...], "notRun": [...], "notBuildable": [...] },
"findings": [...] }` — findings only, plus the scope they were measured over. The
string `"2"` is the contract version: a consumer refuses a version it does not know
rather than guessing. v2 (#483/#490) adds `notBuildable`, the subset of `notRun`
with no renderer output, no paste source and no variant body: the build can never
produce that artifact, so the actionable "run pasco build" advice would be false.

`scope` is the artifact side (the SSOT-side rules always run): `catalog` carries the
package-level state — `not-shipped` means this install has no skills tree, so the
catalog CANNOT declare the premise (a broken bundle, distinct from "declares
nothing"); `declared` are the
targeted surfaces whose catalog declares the `fact-present` premise, `checked` the
declared surfaces whose built artifact was compared, `notRun` the declared ones with
no artifact on disk or no renderer for the flavor, and `notBuildable` the subset of
`notRun` for which the same `renderArtifact` decision tree `build` executes
produces `""` at every contract lang (a curated handle or keyword with no bio,
`github-org` on a person, a renderer that returns empty). The emptiness rule is
the build's own: `text === ""` unbuilds, so a schema-legal whitespace-only body
writes bytes and is **buildable**, never `notBuildable`. `declared: []` means the premise
is not declared anywhere (nothing to measure by contract); `checked: []` means a
declared premise measured nothing. Either way **nothing was measured** — it is the
field that makes an empty audit distinguishable from a clean one, and the human
output says so (`an empty scope is not a clean audit`).
Each finding is `{ class, severity, path, detail, code? }` — `code` names the rule when the class carries codes:

| Class | Code | Fires when | Severity |
|---|---|---|---|
| `dangling-ref` | — | a pointer does not resolve in the current view | **FAIL** |
| `contradiction` | — | two surfaces assert incompatible values for one datum | **FAIL** |
| `unsourced-claim` | *(the quantitative-claim rule)* | a quantitative claim carries no evidence | **WARN** |
| `unsourced-claim` | `claim-against-unbuilt` | a PUBLIC `experience[].highlightRefs` pointer targets a `projects:<id>` whose `status` is explicitly not a delivery state (`planning`; an absent `status` asserts nothing and is not a finding) — D31, #529 | **WARN** |
| `unsourced-claim` | `claim-without-proof` | a PUBLIC `experience[].highlightRefs` pointer targets a `projects:<id>` with no `evidence[]` row that carries a `source` — D31, #529 | **WARN** |

**What counts as "quantitative" (direction (a), #437).** One predicate,
`isQuantitativeClaim` (`packages/cli/src/claims.ts`), answers this for `audit`,
`post check` and `discover`: a number is a claim only when it **carries** a
quantity marker — a currency or percent sign adjacent to it (`$2M`, `40%`,
`₹500`), a trailing `+` or magnitude suffix (`800+`, `1.5k`, `3bn`), or a unit
word right after it (`36 tutors`, `195 jurisdictions`, `100ms`). A bare run of
digits is not a claim, so prose years (`Aug 2024`) and ages (`76`) stop being
warnings: the only honest clear for a private fact would be deleting its truth
or inventing a source. The year exception is narrow by design — a four-digit
calendar year followed by a function word or preceded by a month name is a date,
while `2000 users` is a count. The predicate is deliberately conservative
(a missed WARN is cheaper than a false one) and its boundary is pinned by a
table in `packages/cli/tests/claims.test.ts`.

Exit `1` if any `FAIL` finding exists, `0` otherwise (WARN-only included); `2` is a
usage error and a schema/load failure is the standard error envelope at exit `1`.
No score, no percentage, no ordering-by-importance is emitted: an `[INF]` score in
the engine would breach the module boundary.

**Stricter than `validate`/`check` on these classes — by contract, not by accident.**
D12 governs *validity*: drift facts warn, so a workspace may legitimately carry two
intents on two platforms and `validate` exits `0`. The audit's unit is
*publishability*, and the issue freezes the class severities (`dangling-ref` and
`contradiction` FAIL). A drift fact that falls in a FAIL class therefore exits `1`
here and `0` there. The difference is pinned by a test so it cannot drift into an
accident of composition, and `--help` states it. It applies to the codes that have a
class; the rules the next block excludes never reach it.

**Declared no-class rules (not forced into a class they do not fit).** Two inputs are
deliberately NOT audit findings:

- **`drift/url-not-in-identity`** — the URL *resolves*; the rule asks that a
  platform-host link be mirrored in `identity.links`, a canonicalization rule that
  `validate` warns about (D12). It is not "a pointer that does not resolve", so it
  has no class here and the audit does not report it. (This is the same reasoning
  that keeps `geoCheck`'s coverage codes out of the classes.)
- **`geoCheck`** — its codes are citability coverage signals; only its
  `faq-coverage` premise gates the claim rows (see the table).

**`path` grammar.** Findings address facts with the `factRef` grammar declared in
the ledger (`PROP-017 §Scope`: `identity.links[n].url`, `projects[id].…`,
`experience[id].…`, `publications[id].doi|title|year`,
`credentials[id].verifyUrl|expires`, `artifacts[id].locator.url`) — block index
becomes the row `id` when the row declares one. The grammar is **cited, never
re-invented**: a block outside it (`socialHandles`, `active`) keeps its own address,
and a finding about a *surface* artifact addresses the artifact path
(`profiles/<surface>/README.md`), because a fact the SSOT does not carry has no
`factRef` by definition. A D31 highlight finding addresses `experience[id].highlights`
(row + field — `highlightRefs` is one flat list per row, not per bullet or per
lang), and its `detail` names the `block:id` ref that failed the rule.

**What it composes** (one home each; `audit` re-implements none):

| Source | Class mapping |
|---|---|
| `load()` / schema | a workspace that fails the schema is the error envelope at exit 1 — never a fabricated finding |
| `reconciledDrift` (one home, `drift-reconcile.ts`) | `driftCheck` **plus the #238 variant-store reconciliation `validate` applies** — an `active-variant-missing` already backed by a chosen body is not a finding. Pointer codes (`handle-claimed-not-linked`, `active-platform-unknown`, `active-variant-missing`) → `dangling-ref`; **`url-not-in-identity` gets NO class and is not reported** (declared above); the contradiction/duplicate families (`publication-conflict`, `orcid-conflict`, `date-range-inverted`, `duplicate-*`, `skill-conflict`, `handle-host-mismatch`) → `contradiction` |
| `geoCheck` | **no class of its own; one premise gate.** Its codes are citability coverage signals (a missing/short `definition` is not a pointer; a claimed handle outside `sameAs` is the legitimate `@id` exclusion). The one class-mappable premise is the answer surface: `geo/faq-coverage` (score 0) owns the ≥3-row / duplicate-`q` / unsourced-row rules, and the audit reports only the deficient ROWS that assert a number with no `source` (`unsourced-claim`). No threshold is re-derived |
| completeness `evidence` premise | a project whose claim-bearing text is quantitative and has no evidence row with a `source` → `unsourced-claim` (the item's weight `0` in the workspace policy opts the rule out) |
| `achievements[]` evidence posture (§23.3) | a **public** `measured`/`attested` row with no pointer (`source`, `artifactId` or `credentialId`) → `unsourced-claim`; `reported`/`estimated` rows and non-public rows are never findings — the class comes from the row's own `basis` (capture first, prove later), no threshold re-derived |
| `experience[].highlightRefs` (D31, #529) | a PUBLIC row's `projects:` pointer graded against the target block: `status` explicitly not a delivery state (`active`/`maintained`/`archived`; absent `status` asserts nothing → not a finding) → `claim-against-unbuilt`; no `evidence[]` row with a `source` → `claim-without-proof` (both `unsourced-claim` WARN, never `contradiction` — an absence of proof is not two surfaces disagreeing). v1 grades only `projects:` refs (`projects` is the only block with `evidence[]`); other blocks' refs resolve at `load` but are not graded; private rows are never findings (D27); dangling refs already failed `load`. Option B (posture inside the highlight) is NOT ratified — D31 records it as direction only |
| `fact-present` (§7 `check`) | runs only for the surfaces whose catalog declares the premise (workspace `facts/checks.yaml` ∪ the shipped `skills/<platform>/checks.yaml` — the catalog note and the code say the same thing, #283/F6). **Symmetric**: a URL the surface adds → `dangling-ref`; a URL it omits, a date or number either side carries and the other does not, or a projected text difference with no token to attribute → `contradiction`. `unsourced-claim` is never emitted here — a number is a fact, and "no evidence" is a question about `evidence[]`/`source` |

**Declared v1 limits.** Artifacts are read from disk (what `pasco build` last wrote);
no network is touched (D19), so a live page that differs is §19.5's
`out-of-band-drift`, not an audit finding. The audit is **view-blind**: it judges the
implicit per-platform view, so an artifact written by `pasco build --view <name>` is
compared against that implicit view and reads as a contradiction — the same declared
consequence §20.1's artifact axis carries, because neither command may guess which
view produced the bytes. A workspace with no `facts/deployments.yaml` and no
`profiles/` still audits: the SSOT-internal classes run and `fact-present` reports
the declared surfaces in `scope.notRun` (never silently green), with the
`scope.notBuildable` subset naming the ones the build can never produce; a workspace whose
catalog declares no `fact-present` premise at all carries `scope.declared: []`, which
the contract reads as "nothing measured", not as clean — and a package that ships no
skills tree says so (`scope.catalog: "not-shipped"`), never "nothing declared".
`faq` is outside the `factRef` grammar, so a claim finding addresses the row and the
FIELD that carries the claim with the index (`faq[1].a`), never a row id — the
audit's addressing. `pasco edit` addresses the same rows by their stable `id`
(`faq[id=<slug>,lang=<l>].a`, §7): two surfaces, two spellings, each stated; the
index is never accepted as an edit path (exit 2).

**D23 is ratified and normative (§5, §22).** `surface.kind`, `releases[]`,
`pasco presence` and `pasco release plan` ship against it (issue #262). `audit`
stays the workspace-identity diagnostic: the presence layer does not add audit
classes, it composes the same §19 state and prints a plan.

### 7.2 `pasco entity` — the entity projection (issue #287)

`audit` is the diagnostic surface and `entity` is the fix surface: the same
schema.org entity the renderers embed, exposed as an artifact for a surface this
engine does not render (WordPress, Webflow, a landing page). The projection is a
**view** (D22), never a stored artifact, and it has exactly **one assembler** —
`core/src/structured-data.ts` (§15.4). The CLI composes it; a CLI-local builder
would recreate the two-emitters drift class the module exists to prevent.

**`--json` (v1, frozen).** The usual CLI envelope carries this `data`:

```json
{
  "schemaVersion": "1",
  "lang": "en",
  "entity": { "id": "https://…", "type": "Person", "name": "…", "sameAs": ["…"], "email": "…" },
  "gaps": [ { "code": "geo/entity-id", "detail": "…" } ],
  "jsonld": null,
  "faqJsonLd": null
}
```

- `lang` (additive within v1, #579) is the resolved language BOTH modes used, so a
  machine consumer reads the same resolution the human header announces.

- `entity.id` is the `@id` — the URL of the `role: identity` link — or `null` when
  none exists. It is **never invented** (#103): the field and `gaps` say the same
  thing. `type` is the `structuredData()` `entityType` (`Person` / `Organization`);
  `name` and `sameAs` are the assembler's own values; `email` is `null` when the
  workspace declares none.
- `gaps` are the `geoCheck` checks of its **structured-data section** that scored
  below 1, with `code` and `detail` **verbatim** — no new vocabulary, no threshold
  re-derived. The section is the entity's readiness contract (`geo/entity-id`,
  `geo/sameas-links`, `geo/structured-person`); other GEO codes belong to their own
  surfaces.
- `jsonld` is always `null` in `--json`: the artifact has its own mode, so a
  consumer that wants the view does not also parse an embedded copy. The string
  `"1"` is the contract version, as in §7.1.
- `faqJsonLd` is the assembler's independent `FAQPage` node (root `faq[]`
  declared), or `null` when it is not (#360, additive within v1). It is a reading
  of `structuredData()` like the rest of the view: never an empty FAQPage, never
  folded into `jsonLd`, and no invented `@id`; `faq[].source` travels as
  `acceptedAnswer.citation`.
- **One language resolution for both modes.** `lang` is `--lang`, else `.pascorc`
  `defaults.lang`, else `en`. `--json` passes it to `geoCheck(profile, lang)`, so
  the readiness `gaps` are measured in the same language `--jsonld` assembles: a
  brand whose only populated `mission`/`tagline` value is `es` cannot report
  `description`/`slogan` as missing while the block emits it. The resolution is
  **announced, never silent** (#579): the human view prints it in the section
  header, `--jsonld` prints it on stderr (the stdout artifact stays paste-ready
  bytes) and in the `--out` confirmation line.

**`--jsonld`.** Emits `structuredData(profile, lang).jsonLd` — the exact object the
renderers embed — as a paste-ready block and, when the assembler also produced
`faqJsonLd` (root `faq[]` exists), that node as a **second block after it**
(#360). Both come from the one assembler; the command adds no node, reorders
nothing and never folds the FAQPage into the entity node:

```html
<script type="application/ld+json">
{ … the entity … }
</script>

<script type="application/ld+json">
{ … the FAQPage … }
</script>
```

`--bare` emits raw JSON: the entity object alone when there is no FAQPage
(byte-identical to the pre-#360 artifact — the additive rule), otherwise a JSON
array of the emitted nodes in block order, because JSON has no second top-level
object; consumers branch on `Array.isArray`. `--out <file>` writes the same
bytes to a file. `lang` resolves exactly as in `--json` above; the brand branch's
`slogan`/`description` and each FAQ row's question/answer slice are lang-aware,
and the shared default keeps the projection consistent with `pasco build`.
`--out` writes a temp file and renames it into place (atomic), **refuses to
overwrite an existing file unless `--force` is passed** (a mistyped path must not
truncate the SSOT), and a write failure is the standard error envelope at exit
`1`, never an uncaught stack. The round-trip is the acceptance: parsing the
emitted block(s) yields exactly `structuredData()`'s `jsonLd` (and its
`faqJsonLd` when present), asserted by a test. A block is a pure serialization —
no HTML escaping beyond `<` → `\u003c`, which JSON parsers decode identically and
which prevents a URL from terminating the `<script>` early. **The emitted entity
node carries `inLanguage` matching the resolved language** (#579) — additive and
schema.org-native, so a consumer can tell which language it received; the
`FAQPage` node is unchanged. `inLanguage` belongs to the emitted node only: it
never joins the readiness `fields`/`considered` set, so no completeness score
moves.

**Exit matrix.** `0` when `@id` is present · `1` when it is absent (the entity has
no declared home — the same class as the `check` matrix, #252 §S5) · `2` usage. A
schema/load failure is the standard error envelope at exit `1` (D12), and so is a
failed `--out` write (existing file without `--force`, ENOENT, EACCES). The exit
code is the same under `--json`, `--jsonld` and human output; a missing `jsonLd`
cannot occur for a schema-valid workspace (`identity.name` is required).

**Non-goals in v1.** No CMS plugin, no hosted page, no web renderer (M5), no
scoring, no HTML page. `Person` and `Organization` only (whichever the flavor
assembles), together with the §18.9 `hasCredential` / `CreativeWork` entries
`structured-data.ts` already builds. `Service` / `BreadcrumbList` are not emitted
(they arrive with their own schema issue). Embedding the `FAQPage` in a published
page belongs to the M5 web renderer (`surface.kind`, D23), not to this command:
the artifact is for surfaces the engine does not render. Offline, no clock, no AI
(D19).

### 7.3 `pasco export ai-policy` — retrieval allowed, training blocked (issue #290)

The §12 M9 floor (private-first: published surfaces block AI-training crawlers)
had no artifact, and the opposite half — allowing the retrieval/answer crawlers,
which is what makes a profile citable — had no expression either. This command
ships both as three generated files plus the stated position.

```bash
pasco export ai-policy --out ./public   # robots.txt + llms.txt + AI-POLICY.md
pasco export ai-policy --check          # exit 1 when the UA list is stale or unsourced
```

**Derived data, never a committed workspace artifact** (the ADR-lite of #290). A
committed `robots.txt` rots silently; a generator with a staleness gate turns rot
into a failing command — the same reason `CHECKLIST.md` is a view (§19.3) and the
site root is generated (#279). The command writes into a directory the caller
names; it never touches the workspace itself.

**The registry is the one home.** `platforms/registry.yaml` gains an `ai:` block —
`policy` (version · as_of · stance) and `crawlers` (slug → `ua` · `family` ·
`operator` · `source` · `as_of`). `pnpm gen:platforms` projects it into
`packages/core/src/generated/ai-policy.gen.ts` and the table below; the CLI reads
the projection and never keeps its own UA list. `gen.mjs` refuses an entry with no
`source`, no `operator`, an unknown `family`, a duplicate `ua` (compared
**case-insensitively** — RFC 9309 §2.2.1 matches a product token without regard to
case, so `GPTBot` and `gptbot` are one crawler), an `as_of` that is not a **real**
date, a `policy.as_of` older than the newest row it seals, a policy with only one
family, or a `policy.stance` that is not present verbatim in this SPEC — so the
position the artifact states cannot drift from the M9 floor it claims.

<!-- gen:ai-policy -->
<!-- GENERATED by scripts/gen-platforms/gen.mjs from platforms/registry.yaml — do not edit by hand. -->
ai-policy v1 · as of 2026-10-27 · 7 retrieval (allowed) + 4 training (blocked) = **11** crawler(s).

| Registry entry | User-agent | Family | Operator | Source | As of |
|---|---|---|---|---|---|
| `googlebot` | `Googlebot` | retrieval | Google | [source](https://developers.google.com/crawling/docs/crawlers-fetchers/google-common-crawlers) | 2026-10-27 |
| `oai-searchbot` | `OAI-SearchBot` | retrieval | OpenAI | [source](https://developers.openai.com/api/docs/bots) | 2026-10-27 |
| `chatgpt-user` | `ChatGPT-User` | retrieval | OpenAI | [source](https://developers.openai.com/api/docs/bots) | 2026-10-27 |
| `perplexitybot` | `PerplexityBot` | retrieval | Perplexity | [source](https://docs.perplexity.ai/docs/resources/perplexity-crawlers) | 2026-10-27 |
| `perplexity-user` | `Perplexity-User` | retrieval | Perplexity | [source](https://docs.perplexity.ai/docs/resources/perplexity-crawlers) | 2026-10-27 |
| `claude-searchbot` | `Claude-SearchBot` | retrieval | Anthropic | [source](https://privacy.claude.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler) | 2026-10-27 |
| `claude-user` | `Claude-User` | retrieval | Anthropic | [source](https://privacy.claude.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler) | 2026-10-27 |
| `gptbot` | `GPTBot` | training | OpenAI | [source](https://developers.openai.com/api/docs/bots) | 2026-10-27 |
| `claudebot` | `ClaudeBot` | training | Anthropic | [source](https://privacy.claude.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler) | 2026-10-27 |
| `google-extended` | `Google-Extended` | training | Google | [source](https://developers.google.com/crawling/docs/crawlers-fetchers/google-common-crawlers) | 2026-10-27 |
| `ccbot` | `CCBot` | training | Common Crawl | [source](https://commoncrawl.org/ccbot) | 2026-10-27 |
<!-- /gen -->

**`robots.txt` — two named groups, never one wildcard.** `ai-retrieval` is
`Allow: /` (search/answer indexing and user-initiated fetches); `ai-training` is
`Disallow: /` (the foundation-model corpus crawlers this policy names). Each
`User-agent` line is preceded by a comment naming its registry entry, operator,
source and `as_of`, so a reader can tell why a crawler is in a group.

**The file is an EXPLICIT LIST and says so.** No `User-agent: *` group is emitted,
and under RFC 9309 §2.2.1 a crawler whose token matches no group is **not
restricted by this file** — so the artifact declares exactly that, in `robots.txt`
and in `AI-POLICY.md`, instead of claiming a default it does not implement. The
choice is deliberate: a wildcard `Disallow` would also block every search engine
the list does not name, and a wildcard `Allow` would contradict the training
entries. The engine states a policy over the crawlers whose classification it has
verified against the operator's own documentation; it makes no claim about the
rest of the web.

**The project page derives the same policy.** `scripts/site-docs/gen.mjs` builds
`site/robots.txt` from this same `ai:` block (it reads the registry; there is no
second list), so the engine's own published surface cannot state the opposite
policy from the one it ships.

**`llms.txt` — the workspace index, with a coverage assertion.** Built in the
shape `scripts/site-docs/gen.mjs` already uses for the project page (title,
one-line definition, link list), from the **workspace**: the entity name, the
canonical `role: identity` URL, the citable `faq[]`, the `publications[]` and a
dated stamp. The builder assembles the document list first and then **asserts that
every document it claims to index appears in the emitted text** — a document
missing from `llms.txt` is a silent hole, not a cosmetic bug, and the assertion is
exported so a test can prove it fails when a section is dropped. The stamp is the
`ai.policy.as_of` registry date, never the wall clock (D19); the identity line is
omitted, with a WARNING, when no link declares `role: identity` — the engine never
invents a canonical URL (§7.2).

**`AI-POLICY.md` — the human-readable statement.** What is allowed, what is
blocked, who can change it, and the date. It quotes `ai.policy.stance` verbatim —
the registry's copy of the §12 M9 floor, gate-checked against this SPEC — and
carries the per-crawler table with each operator's own source URL, so the document
that answers "what is your AI policy?" is auditable line by line.

**`--check`.** Fails (exit `1`) when any entry has no `source` (or a source that is
not `http(s)`), no `family`/`operator`, an `as_of` that is not a real calendar
date, is **future-dated** or is **older than 180 days**, when a `ua` is duplicated
(case-insensitively), or when either group would be empty (a robots.txt with no
training entry blocks nothing). It also gates **`ai.policy.as_of` itself** — the
date the artifacts print as their effective date: it must be a real date, inside
the same 180-day window, not in the future, and **not older than the newest
crawler row it seals** (a stamp that predates its own data is a leftover, not a
review date). It loads no workspace: the list is registry data, which is what
makes the gate runnable in CI. `--out` runs the same check first and **refuses to write** a stale
or unsourced list; the write path is therefore deterministic (registry dates only)
while `--check` is the engine's declared clock-reading path, alongside
`status --verify` (§19.5).

**`--check --file <robots.txt>` — verify a committed file against the registry
(#477).** `--out` emits the posture and a consumer commits the result; what that
consumer cannot check on its own is the **agent↔group map**. Its structural gate is
still worth having — two groups, no mixed group, no `User-agent: *` — but structure
is not stance: a file with the two lists swapped is structurally valid, passes such
a gate green, and states the exact opposite policy. Keeping a copy of the
classification in the consumer's repo would be a second source, so the engine reads
the file back instead. The command parses it by group (RFC 9309 §2.2: `#` starts a
comment, a `User-agent` line after a group's rules opens a new group and before them
joins the group being declared, an unknown record such as `Sitemap` does not
terminate a group, and a rule that precedes the first `User-agent` belongs to no
group and is ignored by crawlers — §2.2.2) and compares the map with
`ai-retrieval`/`ai-training`. A group's rule for the root path is evaluated as a
pattern, not as the literal text `/` (§2.2.2/§2.2.3: a prefix match where `*`
matches zero or more characters and `$` anchors the end), so `Disallow: /*` and
`Disallow: /$` are a root block; the **longest matching pattern governs**, and only
equivalent patterns resolve to `allow` — so `Allow: /` beside `Disallow: /*` is a
block, not an allow. An empty pattern (`Allow:` with no path) restricts nothing and
is not read as a root rule.

It exits `1` with **one finding per fact**, never a generic "robots.txt invalid":
`missing` (a registry crawler is in no group), `duplicate` (the same token in two
groups — the emitted file carries one group per family, and RFC 9309 §2.2.1 merges
the matching groups, so the posture can no longer be read off a single family),
`wrong-group` (the crawler's **effective access** to `/` contradicts its family: a
retrieval crawler that is blocked, or a training crawler that is allowed or
unrestricted — the swapped-lists case produces one per crawler), `wildcard` (a
`User-agent: *` group, which makes every crawler the explicit list does not name a
subject of the file) and `orphan-rule` (a rule no group owns). Findings are ordered: the
registry's crawler order first, then the structural ones in file order.

The comparison is on **effective access, not on the rule text**: under §2.2.2 a URI
with no matching rule is allowed, so a group that states nothing for `/` leaves its
crawler unrestricted — which is what the registry asks of a retrieval crawler (no
finding) and not what it asks of a training crawler (a finding). A gate that
compared tokens instead would reject a file that grants exactly the access the
registry wants.

It reads **no workspace, no network and no clock** — unlike `--check` alone, the
180-day window does not apply to this mode — so the same file yields byte-identical
findings on any day, which is what a consumer's CI gate needs. The registry's own
freshness stays `--check` without `--file`; a consumer runs both.

**`--json` contract (v1, frozen).** `data` is `{ "schemaVersion": "1", "policy":
{ "version", "asOf", "stance", "maxAgeDays" }, "groups": { "retrieval": [...],
"training": [...] }, "problems": [...], "files": [...] }` where each crawler row is
`{ slug, ua, operator, source, asOf, ageDays }`, a problem is `{ kind, entry,
detail }` (`incomplete` · `unsourced` · `stale` · `future-dated` · `policy-date` ·
`unknown-family` · `duplicate-ua` · `empty-group`), and `files` (`{ name, path, bytes }`) is present only under
`--out`. The string `"1"` is the contract version, as in §7.1/§7.2.

The `--file` mode has a **different body under the same version**, so it carries an
explicit discriminator and is **not** additive: `{ "mode": "file", "schemaVersion":
"1", "file", "policy": { "version", "asOf" }, "groups": [{ "line", "agents": [],
"rules": [{ "line", "key", "path" }] }], "orphanRules": [...], "findings":
[{ "kind", "entry", "detail" }] }`. The list-check body omits `mode`; a consumer
MUST read `mode` before it reads `data`, because the shapes are not interchangeable
(`groups` is an array here and an object there; there is no `problems`, `stance` or
`maxAgeDays`). A consumer that does not know `mode` refuses the payload — the
version string alone cannot tell the two apart.

**Exit matrix.** `0` ok (a clean `--check`, a successful write) · `1` a `--check`
problem, a `--file` finding, an unreadable `--file`, a schema/load failure (D12) or
a write failure · `2` usage (no
`ai-policy` subcommand, `--out` and `--check` together, `--file` without `--check`,
`--force` without `--out`).
`--out` validates all three targets before writing any, writes each atomically
(temp file + rename), and **refuses to replace a file it did not generate** unless `--force` is passed: an
existing foreign `robots.txt` is the user's, and a typo in `--out` must not eat it.

**Non-goals in v1.** No hosting, no deploy, no DNS, no CMS plugin, and no claim
about how any engine actually behaves — that belongs to the measurement module.
The command states a position and ships it; it does not audit the world.

### 7.4 `pasco cite-check` — the citation matcher over saved answers (issue #291)

The measurement module records what an answer engine said; this module answers the
one question about that record the engine can own: **did this saved answer cite
this entity?** The question is a pure function over the SSOT, so it belongs here
and not in the runner (PROP-017's module boundary). It reads **no network, no
model and no clock** (D19): the input is a file the runner produced, and the same
input bytes must produce the same output bytes.

```bash
pasco cite-check answers.ndjson        # a path, or stdin when omitted (or "-")
pasco cite-check answers.ndjson --json
```

**Input — the runner's contract, never produced here.** One JSON object per line:

```json
{ "engine": "chatgpt", "askedAt": "2026-10-23T15:00:00Z",
  "question": "¿qué agencia GEO hay en Ecuador?",
  "answer": "…",
  "citations": [ { "url": "https://…", "title": "…" } ] }
```

`answer` (string) and `citations[]` (objects with a string `url`) are required;
`engine`, `askedAt` and `question` are carried through verbatim. Blank lines are
ignored. **Anything else is malformed**: the command names the 1-based line and
the field, writes no results, and exits `2` — a skipped line would silently change
a rate, which is the failure class this command exists to prevent.

**The match ladder is fixed before the code — one rung per `kind`.** The vocabulary
is the workspace's **declared** data only: the canonical `identity.name`; the one
declared alternate name the schema has, `identity.orgName`, as an **alias**;
declared **handles** (`identity.handle` — its final token, `@` stripped — plus every
`socialHandles[]` row with `status: claimed`); and the **hosts** of the entity's own
URL (`role: identity`) and of its `sameAs` set (`role: realization` links +
claimed-handle URLs, the `structuredData()` set, never a second derivation).

| Rung | Fires when | `kind` | Confidence |
|---|---|---|---|
| `citation-url` | a citation's host is a declared host (equal, or a subdomain of it, with a leading `www.` stripped) **and** — when the declared URL carries a path — the cited path is that path or a descendant (`github.com/elenavasquez` does not match `github.com/someone-else`) | `citation-url` | **high** |
| `exact-name` | the full name occurs word-bounded | `name` | **high** |
| `alias` | `identity.orgName` occurs word-bounded | `alias` | **medium** |
| `handle` | a declared handle occurs word-bounded | `handle` | **medium** |
| `partial` | **any** contiguous multi-token **prefix** of the name (≥ 2 tokens, shorter than the name) occurs word-bounded — `DA SEO` and `DA SEO Digital` for `DA SEO Digital Studio` (a term already claimed by a higher rung is not repeated) | `partial` | **low** |

Matching goes through the matcher's normalizer (`core/src/normalize.ts`; `geoCheck`
keeps its own case-only comparison — see §8): case- and accent-insensitive
(`Domínguez` = `Dominguez`) and
**word-bounded** — `pasco` does not match inside `pascoño`. A citation has no
character span in the answer, so its span is `{ start: 0, end: 0, kind:
"citation-url", url }`; every text span is an offset pair into the **original**
answer (`start` inclusive, `end` exclusive), mapped back from the normalized text.

**Containment.** A shorter declared term inside a longer one is not a second hit:
the longer occurrence wins and the shorter is reported as `longer-name:<term>`
(`DA SEO` inside `DA SEO Digital`).

**The matcher refuses to guess.** Three guards make a text hit **not a citation**
(`cited: false`, the span and its rung still reported, the reason named):

1. `longer-name` — the occurrence is a declared term contained in another declared
   term that also matched there.
2. `ambiguous-term:<term>` + `no-qualifier` — the hit's term is a **single word**
   (the same one-word collision risk `geoCheck`'s `geo/name-collision` reports) and
   its sentence carries none of the declared disambiguators: `identity.location`,
   an `experience[].role` title (the list `geoCheck` already reads, matched as a
   declared phrase) or another declared vocabulary term. A one-word name in a
   sentence that names no other declared fact is ambiguous by construction —
   `Pasco` the CLI is not `Pasco`, Washington, and no engine tells them apart
   offline. `competing:<phrase>` is **not** a guard of its own: only once this rule
   fires, the longer capitalised phrase the text carries (`Pasco County School
   District`) — if it is not a declared term — is quoted as the competing reading,
   so the refusal is explicit instead of unexplained. The expansion stops at
   punctuation, so `Pasco, WA` does not expand. **An adjacent capital never
   disqualifies a hit by itself**, and a declared qualifier in the sentence
   (`In Ecuador Pasco is a CLI`, `DA SEO Digital Studio Founder Ana ships
   profiles`) must leave the hit cited.
3. `contrast-context` — the hit's sentence carries a contrast marker **before** it:
   a closed EN/ES/PT list (`unlike` · `contrary to` · `as opposed to` · `rather
   than` · `instead of` · `versus`/`vs` · `compared to` · `a diferencia de` · `en
   contraste con` · `en lugar de` · `em vez de` · `ao contrário de`). A mention in
   a comparison is not an assertion about the entity.

`cited` is true iff at least one surviving hit or citation exists; `confidence` is
the best surviving rung, and **`low` alone** (a `partial` hit) is never a citation
downstream. `cited` may still be true with `confidence: "low"` — the consumer MUST
treat it as not-cited, and the field exists so that refusal is explicit rather
than a substring accident. A report consisting only of guarded hits is
`confidence: "low"`, `cited: false`. `reasons[]` is a **set in a fixed order**
(the rung reasons, then the guard reasons): `citation-url` · `identity-domain` ·
`sameAs-domain` · `url-invalid:<url>` · `exact-name` · `alias` · `handle` · `partial` · `longer-name:<t>`
· `competing:<phrase>` · `ambiguous-term:<t>` · `no-qualifier` ·
`contrast-context`. **Two axes, never one**: a citation span answers "was there a
link?", a name span answers "was the entity named?" — `named without citing` is
`exact-name` with no `citation-url` span, and `cited without naming` is the
opposite. A consumer that needs the strict reading counts the `citation-url` spans.

**`--json` (v1, frozen).** The usual envelope's `data` is:

```json
{ "schemaVersion": "1",
  "entity": { "name": "…", "aliases": ["…"], "handles": ["…"],
              "partials": ["…"], "hosts": ["…"] },
  "answers": [ { "line": 1, "engine": "chatgpt", "askedAt": "…", "question": "…",
                 "cited": true, "confidence": "high",
                 "spans": [ { "start": 0, "end": 0, "kind": "citation-url", "url": "https://…" },
                            { "start": 412, "end": 430, "kind": "name" } ],
                 "reasons": ["citation-url", "sameAs-domain", "exact-name"] } ] }
```

`entity` is the vocabulary the matcher resolved, so a report can say **what** it
matched without re-reading the workspace. `answers` has one row per input line, in
input order and **never aggregated** — no rate, no score, no total. `line` is the
1-based source line; `engine`/`askedAt`/`question` are `null` when omitted by the
input. `spans` are ordered: citations first (in citation order), then text spans by
`start`. The string `"1"` is the contract version, as in §7.1–§7.3.

**Exit matrix.** `0` a successful read, whatever the matches — a measurement, not
a gate, so a `cited: false` answer is data, never a failure · `1` the workspace
cannot load (schema/load, D12), or the **input path cannot be read** · `2` usage,
or **malformed NDJSON** (the input is not the declared contract; never a silent
skip). Text mode prints one block per answer plus the number of answers read; it
prints no citation rate.

**Declared limits.** The engine knows only declared facts. (a) A world homonym the
text does not disambiguate is reported, never resolved: `Pasco, WA` is a qualified
mention only when a declared qualifier appears in its sentence — the matcher
carries no gazetteer. (b) Host comparison is by **host** (a leading `www.`
stripped; a subdomain belongs to its parent), not eTLD+1: the engine ships no
public-suffix list, so `a.example.co.uk` and `b.example.co.uk` are different hosts
and that is all the contract claims. A declared URL's **path** narrows the match
to that path and its descendants, because a shared host alone (`github.com`, `x.com`)
would overreport exactly the way substring matching does; a declared root URL
claims the whole host. Paths compare **case-sensitively** (RFC 3986 puts that on
the server); `www.`/trailing slashes are normalized, query strings ignored. (c) The contrast guard is a closed lexicon,
not comprehension. (d) The alias rung reads the one alternate name the schema
declares; a general per-language alias list would be an **additive schema change**,
not a v1 feature. (e) `partial` reads **every** contiguous multi-token prefix of
the name, but never a single-token one — a single-token prefix of a multi-token
name is a common word and would overreport, which is the exact failure this
command exists to prevent. (f) A `citations[].url` the URL parser rejects — a
missing scheme (`github.com/pascocli`) is the common case — is **never repaired
or guessed**: the row is reported with `url-invalid:<url>` in `reasons[]`, so a
dropped citation cannot read as a clean `cited: false`. A URL that parses but is
not a declared target is a legitimate "cited elsewhere" and adds no reason.

**Non-goals in v1.** No engine calls, no browser automation, no scheduling, no
leaderboard, no score, no storage, no report and no aggregation (the runner's and
the report module's). "Am I visible?" is not this command: it answers "was I
cited?" over bytes already saved.

### 7.5 `pasco export profile` — the normalized profile (issue #348)

The engine exposed `build <platform>` (deterministic text slices per surface) and
`validate`, but no object a consumer could read without re-implementing `load()` +
`normalize()`. Two real consumers paid for that: each kept a private copy of the
pipeline and drifted from the contract — one read 9 of 14 roots (`education`,
`languages`, `credentials` and `artifacts` hardcoded to `[]`), dropped an explicit
`publications[].url` in favour of a derived DOI link, and treated the invariant
`experience[].org` as a langMap. This command is the contract that removes the
copy:

```bash
pasco export profile --json          # the public projection (default), inside the envelope
pasco export profile --public --json # the same projection, named explicitly
pasco export profile --all --json    # the full SSOT (the pre-D27 payload)
```

**`--json` (v2, frozen; D27).** The usual CLI envelope carries this `data`:

```json
{
  "schemaVersion": "2",
  "engine": { "name": "@profile-as-code/cli", "version": "<cli version>" },
  "source": { "commit": "…40-hex sha or null…", "generatedAt": null },
  "scope": "public",
  "profile": { "identity": {}, "…": "the public projection (--all: the full normalized profile)" }
}
```

- **`schemaVersion`** is the frozen contract version of THIS payload — literally
  the same key and the same precedent as §7.1/§7.2/§7.3: a consumer **refuses a
  version it does not know rather than guessing**. It is bumped when the payload's
  shape changes; the `profile` object's own shape is the contract schema
  (`schema/profile.schema.json`), so a major schema change bumps `schemaVersion`
  with it.
- **`engine`** names what produced the bytes (`name` + `version` of the CLI), so a
  consumer can explain a difference instead of re-deriving it.
- **`source.commit`** is the workspace's git `HEAD` (`git -C <workspace> rev-parse
  HEAD`), i.e. the commit a consumer pins for freshness; **`null`** when the
  workspace is not inside a git repository (or git is unavailable) — the payload
  never invents a source it does not have. The command does not inspect the
  working tree: a dirty workspace is the caller's state, and re-reading the
  workspace is what tells a consumer the bytes moved.
- **`source.generatedAt`** is the caller-pinned timestamp, emitted **verbatim**:
  `--now <iso8601>`, else `null`. There is no other clock path **into the payload**:
  the only clock read on this command is the egress audit timestamp (§7.11), which
  is written to `.pasco/egress/audit.log` and never to the payload — so the
  command touches no network and two runs over one workspace still produce
  **byte-identical output** (§15.1 byte-parity). A malformed `--now` is refused
  (exit `1`) instead of silently becoming `null` or "now" — and the check is
  **calendar-strict**, because `Date.parse` normalizes an impossible date
  (`2026-02-31T00:00:00Z`, `T24:00:00Z`): those are refused, not blessed.

**Default: the public projection (D27).** Without `--all`, `profile` is the
public projection: every root that carries no visibility field (`identity`,
`positioning`, `bios`/`headlines`, `faq`, `keywords`, `socialHandles`, `checks`, …)
plus every entry whose `visibility` is `public`. `private`/`unlisted` entries,
their references (a surviving row's `artifactRefs` and
`evidence[].credentialId`/`artifactId` pointing at a removed entry are dropped,
so every emitted id still resolves), and the `deployments`/`releases` records that
address only them are omitted; a release whose changed set has no public unit is omitted, and a
release's `changedUnits` is filtered to public units. The roots stay present; only
the entries are filtered. `--public` names this projection explicitly (same bytes
as the default); `--all` returns the full SSOT — the pre-D27 payload — for backup
and consumers that apply their own filter. A consumer that emits publicly uses the
default/`--public`, never `--all`. `scope` is `"public"` or `"all"` for both
modes.

**One assembler, never a CLI-local builder (§15.4).** In `--all`, `profile` is
exactly the normalized object `core.load()` returns — schema-validated (D12), not
filtered, re-derived or re-ordered by the CLI. In the default/`--public`, it is
the same object with the D27 visibility filter applied by core, never rebuilt by
the CLI. **The precise promise** (for `--all`; this is the single
statement; every other surface repeats it): the object carries **every root the
workspace declares, plus every *list* root defaulted to `[]`**; an optional
**object** root (`newsletter`, `podcast`, `audiences`, `active`) appears **only
when the workspace declares it**, because the contract has no valid empty value
for it (`$defs` require `platform`+`url`, `title`, `lang`+`variantId`+`chosenAt`),
and inventing `{}` would fail D12. `compile(profile, platform)` is deliberately
NOT reused: it is the per-platform `PlatformProfile` slice, a different object for
a different job — the reason this command is described as the *normalized* profile,
never the "compiled" one.

**What the object guarantees, and what it does not.**

- **Declared roots.** Every root the workspace declares is present
  (`education`, `languages`, `credentials`, `artifacts`, `faq`, `press`,
  `socialHandles`, `checks`, …).
- **List roots are arrays even when undeclared** — `normalizeProfile` defaults
  every list root (this PR adds `faq[]`), so the shape does not depend on whether
  a workspace declares answers.
- **Optional object roots are absent when undeclared** (`newsletter`, `podcast`,
  `audiences`, `active`). A consumer that needs one applies its own default; the
  payload does not invent a half-valid block.
- **`artifactRefs` stay ids**, which is what the contract declares: the referenced
  object is present in `profile.artifacts[]`, so a consumer joins by `id` and
  never re-derives. A dangling ref is already a load failure (D17 §18), so every
  emitted id resolves.
- **`publications[].url` is emitted as declared** — never replaced by a DOI-derived
  link; both fields travel and the consumer chooses.
- **`deployments` is included in `--all`** (not declared out of scope): it is a
  schema root, `load()` normalizes it, and a consumer that does not need the
  ledger ignores it. The public projection carries only the records that address a
  public unit.
- **Visibility is filtered by default (D27).** The default/`--public` payload is
  the public projection; `--all` is the SSOT and is not filtered. `visibility`
  (§18.5) is the owner's per-entry rule; a consumer that emits publicly uses the
  default, never `--all`.

**Validator parity — `validate` and `build` resolve one schema (issue #348).**
Both commands load through `core.load()`, so they resolve the same generated Zod
(hence the same `schema/profile.schema.json`, including its
`additionalProperties: false` policy) and cannot diverge on a field a newer schema
added. The witness is `projects[].artifactRefs` (#333/v1.12): a workspace carrying
it must be accepted by both, and a workspace carrying an unknown row field must be
refused by both **with identical violations** (and, for `export`/`preview`, the
same `{ kind, violations }` payload; `validate` may add the #434 `error.hint`
after them — an additive, validate-only line that never changes a violation). A
CLI test pins both directions —
the artifactRefs fixture plus an injected unknown key, asserting equal error
payloads across `validate`, `build`, `export profile` and `preview` — so a second schema or a
different policy cannot be introduced on one command without failing CI. The new
command's own schema-failure row (`kind: "schema"` + `violations`, e.g. a dangling
`artifactRefs` target) is tested separately, because it shares the same load path
and therefore the same promise.

**Exit matrix.** `0` ok · `1` the workspace fails to load (schema/ledger/registry —
D12) or `--now` is malformed · `2` usage (unknown `export` subcommand, `--all`
with `--public`, or the `ai-policy`-only `--out`/`--check`/`--file`/`--force`/`--lang` flags). Human mode prints a
summary of the same object; `--json` is the contract.

**Not here.** The `.pascorc` engine-version gate and `pasco doctor` are §7.6; the
publishable schema URL+hash for consumers without the engine is §7.7 — the
`schemaVersion` string above gates THIS payload, and those two are separate
contracts. No renderer; visibility filtering is the default projection, not a
renderer; no platform slice; no writes.

### 7.6 The engine gate and `pasco doctor` — a declared minimum engine (issue #348)

A workspace written for a newer contract must fail with the facts a user needs,
not with a confusing parse/load error. `.pascorc` declares the **minimum engine**
the workspace requires; `validate`, `build`, `export profile` and `preview` check it
**before doing any work**:

```json
{ "workspace": ".", "engine": "0.4.0" }
```

- **The field is optional and additive.** Absent = no requirement, so every
  pre-#348 workspace keeps working. A present value is a **minimum**, never an
  exact pin: the question a workspace asks is "does this engine know my
  contract?", and a patch/minor upgrade within the same major must not refuse.
- **A new workspace declares the floor at birth (#434).** `pasco init` writes
  `"engine"` with the installed CLI version, in the accepted grammar above. A
  build whose version carries a pre-release suffix declares **no** floor at all:
  reducing `0.4.0-rc.1` to `0.4.0` would pin the scaffold to a version `@latest`
  may not satisfy, and emitting the raw string would violate the grammar. The
  declaration is the engine's, not the user's: it is never added or maintained by
  hand, so "absent" is reachable for workspaces born before this behavior and for
  pre-release builds. On an `Unrecognized key` schema failure, `pasco validate`
  adds **one additive hint line** naming the likely cause (data newer than the
  engine) and the remedy (`npm i -g @profile-as-code/cli@latest`, then `pasco
  doctor`) — unless the engine gate already explained the mismatch (installed
  older than the declared floor), in which case that message already names the
  upgrade. The verdict stays `1` and the violations are untouched; the hint is a
  `validate` surface, not a promise about `build`/`preview`/`export profile`,
  which print the gate's line when the floor is unmet.
- **The CONTRACT floor is the second birth-time declaration (#439).** `pasco init`
  also writes `"contract": "<MAJOR.MINOR>"` from the schema `$id` this build
  validates (e.g. `"1.16"`). It is the floor `doctor --contract-delta` diffs
  against after an upgrade; absent means the floor is **unknown**, which doctor
  reports as `absent` rather than as "nothing changed". **A reader for the
  migration, not an enforcement gate:** `validate` and `export profile` never
  read it; `build`/`preview` read it only to decide whether an absent
  `visibility` is legacy (a NOTICE, never a refusal); `pasco migrate` refuses to
  rewrite an absent field when the floor is `>= 2.0` or malformed. A contract
  floor ahead of the installed engine does not refuse work **for being ahead** —
  the migration policy below is independent of the installed engine. The floor
  policy is the SAME on every surface (D27/S4a); the notice/refusal applies only
  when rows lack `visibility` (with no pending rows, `build` and `migrate` are
  no-ops):

  | `.pascorc` contract | `build`/`preview` | `pasco migrate` | `doctor --contract-delta` |
  |---|---|---|---|
  | absent (pre-0.5.0) | notice when rows lack it + "declare 2.0 if intentional" | allowed (legacy) | rows + caveat |
  | `< 2.0` | notice when rows lack it | allowed | rows + notice |
  | `>= 2.0` | no notice | refuses while rows would be rewritten | "no migration is due" |
  | `INVALID` | fix-floor notice when rows lack it | refuses while rows would be rewritten | floor INVALID; rows not measured |
- **Accepted syntax: exactly `MAJOR.MINOR.PATCH`** — three dot-separated ASCII
  decimal components, no `v` prefix, no range operator (`^`, `~`, `>=`), no
  `*`, no pre-release/build suffix. This is the whole grammar, deliberately: the
  repo is dependency-light and a full semver range implementation buys nothing
  for a lower bound. A future upper bound is an additive field, not a
  reinterpretation of this one.
- **The comparison is numeric on the three components** (`0.4.0 > 0.3.6`,
  `0.4.0 == 0.4.0`). The installed engine is the CLI package's own version; a
  pre-release suffix on the installed version is ignored (the engine has no
  pre-release channel), while the **required** value must match the grammar
  exactly.
- **Failure modes.** An installed engine older than the requirement exits `1`
  with the three facts, no guessing: the **required** version, the **installed**
  version, and the exact upgrade command `npm i -g @profile-as-code/cli@latest`
  (the documented update path, USER-GUIDE §8.2). A malformed value exits `1` as
  a configuration error that names the field, the offending value and the
  accepted syntax — it is never coerced, dropped, or read as "no requirement".
  The JSON envelope carries the same refusal as `error: { kind: "engine" | "config",
  message }`; `2` remains usage.
- **Scope of the gate is exact:** `validate`, `build`, `export profile` and `preview`.
  Other commands keep their own semantics; `.pascorc` is not re-read as a global
  policy engine.
- **Every consulted `.pascorc` counts (fresh-review F1).** With no `--workspace`
  flag, `resolveWorkspace` reads the cwd `.pascorc` to resolve a
  `"workspace": "sub"` pointer, and the commands read the resolved workspace's
  own `.pascorc` for defaults. The gate reads BOTH, deduped by path: a
  declaration in the pointer file the user invoked cannot disappear. When both
  declare one, the **stricter (higher minimum) wins**; a malformed declaration in
  either file is refused. An explicit `--workspace` bypasses the cwd config (D14),
  exactly as resolution does, so only that workspace's file applies.
- **Offline and deterministic** (D19): the check reads two versions (the package
  manifest and the `.pascorc` chain), no clock, no network.

**`pasco doctor`** is the reading surface, chosen over overloading `--version`
because `--version` describes the **binary** and is expected to work with no
workspace at all; `doctor` describes the **pair** (engine + workspace) and must
therefore resolve one. It prints **one line**:

```
engine 0.3.6 · schema v1.15 · workspace /path/to/workspace (valid) · requires engine >= 0.4.0 (NOT MET — upgrade: npm i -g @profile-as-code/cli@latest)
```

- **engine** — the installed CLI version; **schema** — the profile-contract
  version the CLI was built against, derived at generation time from the
  schema's own `$id` (`PROFILE_SCHEMA_VERSION`, `pnpm gen:zod`), never a
  hand-kept literal and never the plugin/export payload's `schemaVersion`;
  **workspace** — the resolved path and whether `load()` succeeds.
- It also reports the declared requirement as one explicit state: `absent`
  (nothing was declared — the line says so instead of looking like a pass),
  `met`, `NOT MET` with the upgrade command, or `INVALID` with the syntax
  problem. The state names the premise; the exit code keeps its own meaning.
- **`--json`** emits the same facts inside the standard envelope as
  `{ engine: { name, version }, schema: { version }, workspace: { path, valid,
  error? }, requirement: { declared, met, state, problem?, source? } }`; `state`
  is `absent` | `met` | `NOT MET` | `INVALID`, `source` names the `.pascorc`
  that produced the effective (strictest) declaration, and `error` is present
  only when the workspace cannot load. `contractDelta` is added **only** with
  `--contract-delta`, so the shape above stays frozen for every other consumer;
  its `migration` block (schema v2.0, D27/#498) is present only when the
  workspace loaded.
- **`--contract-delta` (#439)** answers the question the one line raises: after
  an upgrade the workspace learns **which versions** it is between, never **which
  fields** it could adopt. The flag prints, under the line, one entry per
  contract minor newer than the workspace's declared `contract` floor and no
  newer than the installed contract — the installed minor IS included, so a
  floor at 1.9 lists the v1.16 row: the fields it added and the surface that
  reads them ("what it buys"). The table is a **projection of the schema's own narration** —
  `schema/profile.schema.json`'s `description` narrates every minor and its `$id`
  carries the installed version — pinned by
  `packages/cli/tests/consumer-contract.test.ts`: a schema bump that forgets a
  row, a row that invents a minor, a row that claims a field its minor never
  narrated, and a row that OMITS a field its minor narrates (unless the row
  declares it in `notFields` — a pre-existing field, a `$defs` reference or a
  projection name) all fail `pnpm test`. The classification of a `notFields`
  entry is a REVIEW judgement, not a mechanical one: the test can prove an
  omission is never silent, not that a label is honest. The floor is read from **every** consulted
  `.pascorc` with the **lowest** declaration winning (the delta answers "what did
  I miss", so the most inclusive reading is the honest one — the mirror of the
  engine gate's strictest-wins). The **migration notice/refusal is the opposite**:
  it uses the **strictest** declaration, so an explicit `>= 2.0` anywhere is never
  outvoted by a legacy parent pointer. Five states are printed and carried:
  `delta` · `none` (`no delta (workspace floor = installed contract)`) ·
  `absent` (with the remedy: add `"contract"` naming the version the workspace
  was written against — never the installed one, which would answer "no delta";
  `pasco init` is not a remedy, it refuses a directory that already has
  `facts/`) ·
  `INVALID` (the grammar, never coerced) · `ahead` (the workspace declares a
  newer contract than this engine validates — reported, not enforced).
  `--json` adds `data.contractDelta = { floor, installed, state, problem?,
  source?, rows: [{ version, fields, buys }] }`. When the workspace **loads**,
  the block also carries `migration: { rows: [{ block, index, id? }], total }`
  — the schema v2.0 rows still missing `visibility` (D27, #498), which
  `pasco migrate` resolves, or a `note` when the floor makes them intentionally
  private/INVALID. An invalid workspace omits `migration` (the report never
  fabricates a zero). The flag does **not** change **doctor's** exit matrix: the
  floor is a reader for the delta, and its one enforcement point (`pasco migrate`
  refuses a `>= 2.0`/INVALID floor while rows would be rewritten) belongs to that
  command, so doctor does not invent a verdict the gate does not back.
- **Exit matrix:** `0` healthy (workspace loads and any declared requirement is
  met) · `1` unhealthy (workspace fails to load, requirement unmet or malformed)
  · `2` usage. `doctor` **reports** the three facts but does not replace the
  gate: it fails the same run with exit `1` because the workspace is unhealthy,
  while the three commands refuse before doing work.
- Offline, no clock, no writes.

### 7.7 The published schema contract for consumers without the engine (issue #348)

A consumer that only needs to **validate a profile** must not install the CLI or
clone this repository to use the *released* contract. The contract is published as
an immutable artifact identified by **URL + sha256**, recorded in
[`schema/consumer-contract.json`](../schema/consumer-contract.json):

| | Artifact | Identity |
|---|---|---|
| **Released** | `schema/profile.schema.json` at a published release tag | tag-pinned raw URL + sha256 + `$id` version (today `v0.5.0`, schema v1.16) |
| **Current** | the committed `schema/profile.schema.json` on this branch | `$id` version + sha256, plus its own publication truth (`published` + `artifact`) — **not necessarily the tagged bytes** (today v2.0, `published: false`: the next release publishes it; `v0.5.0` carries v1.16) |

- **Tag-pinned, public repo only.** The released URL is exactly
  `https://raw.githubusercontent.com/ChristianLuciani/profile-as-code/<tag>/schema/profile.schema.json`.
  A tag is immutable, so the bytes a consumer downloads never change under them;
  a floating ref (`main`) or a private repo/path is refused by the gate and may
  never appear on this published surface (AGENTS.md rule 9).
- **The current block declares its own publication truth (fresh-review F2).**
  The manifest's `current` object carries `published` plus `artifact`: when
  `published` is `false`, `artifact` MUST be `null` and the `note` MUST say where
  the bytes can be obtained (a repository checkout, not a URL). The manifest
  cannot claim a joinable artifact it does not have, and every shipped surface
  repeats that exact state. **The released v0.5.0 artifact is schema v1.16**, so
  `achievements[]`, `publication.kind` and `releases[]` all validate against the
  tag-pinned copy. Current `main` carries schema v2.0 (D27), which is not
  published yet: a consumer that needs it uses the checkout until the next
  release, and a v1.x workspace stays valid against both.
  Earlier artifacts stay correct forever for a consumer that pins them (`v0.3.7`
  is schema v1.15; `v0.3.6` is v1.13). The reading guide says so where it
  tells a consumer how to validate.
- **No network in the gate (D19).** `node scripts/schema-contract/check.mjs
  --check` recomputes the sha256 of the committed file, reads the immutable copy
  at the released tag from **local git**, and refuses: a `current` hash/version
  that disagrees with the committed schema (a schema edit that forgot to
  regenerate the manifest), a `current` publication claim it cannot join, a moved
  tag copy, a malformed tag or hash, or a URL that is not the exact public
  tag-pinned raw URL. The generator side is the same script with `--write [--tag
  <tag>]`: it recomputes both hashes locally, enforces the SAME tag existence and
  reachability as `--check`, and derives publication rather than inventing it (a
  tag carrying the current bytes yields `published: true` + the tag URL;
  otherwise the block stays unpublished with a note). The self-test
  (`scripts/schema-contract/test.mjs`) proves each refusal, including the CLI
  rows end-to-end against a synthesized git repository; both run in CI. A release
  pin that is no longer the newest reachable tag only **warns** — the release prep
  moves it, and a dated published artifact stays correct forever (#226 rule 8).
- **What it does NOT cover.** This is **structural** validation only. It is not
  `load()`: the cross-file invariants core re-checks after Zod (unique entry
  ids, the `locator` XOR, dangling `artifactRefs`, ledger key/surface rules,
  duplicate composite keys) and the engine's behavior (`driftCheck`, `geoCheck`,
  `audit`, `completeness`, renderers) are outside the JSON Schema. It does not
  describe `.pascorc`/the engine gate (§7.6), the `export profile` envelope or
  its `schemaVersion` (§7.5), or the D27 public projection. Consumers that need
  those need the engine.
- The reading page for consumers is [`docs/SCHEMA-CONTRACT.md`](SCHEMA-CONTRACT.md);
  the manifest is the machine-readable copy of the same facts.

### 7.8 `pasco presence` and `pasco release plan` — the presence contract (D23, issue #262)

`presence` is the daily board and `release plan` is the launch view (operator
decision 2026-10-28, option B). Both are **derived reads** over `releases[]` and
the §19 ledger; neither writes, fetches or reads a clock.

```jsonc
// pasco release plan <id> --json  (envelope data; schemaVersion "1")
{
  "release": { "id": "v0-3-0", "version": "0.3.0", "date": "2026-10-28",
               "summary": "…", "changedUnits": ["identity"] },
  "notPublishableUnits": [],
  "surfaces": [ { "order": 1, "surface": "github-repo-meta", "kind": "repo-meta",
                  "state": "never", "missingUnits": [], "unknownUnits": [] } ],
  "baseText": [ { "kind": "repo-meta", "text": "What shipped: v0.3.0 (…)" } ]
}
```

- **State is the ledger's**: for each changed unit on the surface, a missing
  record → `never`; any record whose `contentHash` differs from the unit's
  current hash → `stale`; otherwise `in-sync` (the §19.3 rollup, reused).
- **Two causes, two fields (#408)**: a changed unit that resolves to no SSOT
  unit at all is a defect in the RELEASE ROW and is listed in `unknownUnits`; a
  unit that exists but has no ledger record on this surface is a pending
  fan-out and is listed in `missingUnits`. Either list non-empty makes the
  surface `never`, and the human plan names each cause as what it is — it never
  tells the operator to fix a row that is correct.
- **D27 — private units are not publishable.** Both commands read the public
  projection. A changed unit whose entry is `private`/`unlisted` is listed under
  `notPublishableUnits` — never `never` (missing) and never `in-sync` — and a
  release that changed only private units has no public fan-out.
- **Order** is kind rank `repo-meta` → `profile` → `distribution`, then slug. The
  artifact's metadata precedes the identity bodies, which precede the
  announcements. Each row carries that position as a 1-based additive `order`
  field (#421): the same number the human plan prints in its ORDER column, so a
  consumer reads it instead of counting array indices. The array order is
  unchanged — `order` names it, it does not replace it.
- **`baseText`** is the per-kind FACTUAL SPINE (`version · date · summary`) — not
  announcement copy. The copy per channel lives in `skills/` (rule 7 + D9).
- **Refusals (`release plan`)**: a workspace with no `releases[]`, an unknown
  release id, a duplicate release id, a duplicate surface or a surface absent
  from `platforms/registry.yaml` is exit 1 with the exact reason (a typo never
  silently builds a plan). A subcommand other than `plan` is exit 2.
- **`presence` with no `releases[]`** renders an EMPTY board and exits 0
  (`latest: null`, no rows, zero counts): absence of releases is not an error on
  the daily board. It still refuses the same malformed/unknown-surface cases.

`presence` lists one row per surface at the NEWEST release that declares it, with
`{ kind, state, releaseId, version, notPublishableUnits }` and the
`in-sync`/`stale`/`never` counts. D27: `notPublishableUnits` names the changed
units of that release whose entry is private/unlisted — they are not `never`
(missing) and not `in-sync`; a release that changed only those units is omitted
from the board, because it has no public fan-out.

### 7.9 `pasco preview` — one file, two transports (issue #282)

**The contract is the artifact, not the hosting.** A `profile-data` fork is
private because its data is personal; the missing capability was never hosting
but a **view**. Pages cannot supply it: on personal Free/Pro plans the published
site is public (there is no access control), so a private fork with Pages on
publishes the data by default. `pasco preview` renders the same surfaces
`pasco build` writes into a single file the operator opens locally — or uploads
as a CI artifact — and nothing is published.

**Why one file.** A single self-contained document has no base URL to resolve,
so the class of bug #279 hit (a page served at an arbitrary depth breaking every
relative URL) cannot occur, and there is nothing to compress before moving it.
The consequence is deliberate: **no separate pages** per platform or language —
one page with sections and anchors. The rejected alternative (a folder with one
page per surface) is more "browsable" and reintroduces the base problem.

**Contract.**

| | |
|---|---|
| input | the workspace `build` reads (`.pascorc` + `facts/`), same `load()` |
| output | one file, stable name `index.html`, no external dependency (no font, no CDN) |
| default | `<workspace>/.pasco/preview/index.html`, then opened with the platform opener — outside the versioned tree when the workspace ignores `.pasco/`, and a warning when the destination sits in a git work tree that does not |
| `--out <dir>` | writes `<dir>/index.html` and opens nothing (transport B: CI artifact) |
| `--no-open` | writes the default location, opens nothing |
| `--lang <l>` | the language rendered (default `.pascorc → defaults.lang`, else `en`) |
| `--now <iso8601>` | pins the `generated <date>` stamp instead of reading the clock |
| header | `generated <date> from <N> facts` — freshness, not a version (`N` = the non-empty scalar leaves of the normalized profile, derived on every run) |
| no server | `file://` is enough for one file and leaves no port listening |
| no JS | raw HTML in the data is **escaped** by the renderer, not emitted; the gate proves it |

**The privacy gate is the preview's own, and the site does not need it.** The
public site publishes public entries the ledger already vetted; the preview
carries the operator's own working data, so it refuses rather than filters — a
refused preview writes **no file** (there is nothing left on disk to clean up):

| rule | what it refuses |
|---|---|
| `absolute-path` | a machine path (`/Users/…`, `C:\…`, `file:///…`) printed in the document — the trigger is real: `check`'s media/registry findings embed absolute source paths, so the assembler relativizes them |
| `credential` | a pasted token/private key (token shapes + `secret: <16+ non-space>` assignments; narrow on purpose — see below) |
| `external-asset` | a `<link>`, a remote `src`, a remote `url(…)`, a stylesheet import: the "no network" invariant as a check |
| `active-content` | a `<script>`, an `on*=` handler, an `<iframe>`, a `javascript:` URL |
| `source-outside-declared-roots` | a file the preview read that resolves outside the workspace (a symlink escape) |
| `source-missing` · `credential-file` | a declared source that is gone; a dotfile/credential-shaped asset (`.env`, `.netrc`, `id_rsa`, `*.pem`) |

Media policy: workspace media inside the workspace is inlined as `data:` URIs
(per-file and total budgets); **evidence-root** media (`origin: "external"`) is
left out of the page and listed in it, so it never reaches the gate at all (D14:
a per-machine path never reaches a render); a remote image (a shields.io badge)
becomes a text note — a preview that fetched it would stop being offline and
would tell a third party the operator opened their own data.

**Exit matrix:** `0` written (warnings do not block) · `1` the workspace fails to
load, the `.pascorc` engine requirement is unmet (§7.6 — `preview` is in the
gate's scope), a selection error makes `build` refuse the surface, the privacy
gate refused, or the write failed · `2` usage. Offline; the only clock read is the
document's own stamp, and `--now` removes it.

**What it does not do.** Transport B's workflow lives in the workspace template
(`profile-data-template`), not in the engine (multi-tenant rule §9); it is
`workflow_dispatch` only, uploads the artifact, uses no Pages, and states that
the artifact is readable by anyone with repository access. The preview does not
edit (it is a read), does not encrypt (that breaks the no-JS invariant and the
passphrase is the weak link), and does not judge: the check state is reported,
not enforced — `pasco check` remains the gate.

### 7.10 `pasco discover` — the provisional profile (issue #329)

`pasco audit` scores a `Profile`; a prospect has none. Discovery produces a
**provisional** one from the surfaces the prospect already publishes, so the
existing checks run unchanged — and says, per fact, where it came from.

**Input / transport.** `<url>...` plus an optional `--allow-host` list. The
host allowlist is the platform hosts projected from `platforms/registry.yaml`
(one metadata home, #154) plus what the operator declares; it is checked
**before any request**, and a URL outside it is `host-not-allowed` with no
request made (the same rule and the same reason as §19.5: an unvalidated fetch
of untrusted input is an SSRF primitive). Requests are sequential and never
retried, credential-free, cookieless, browser-automation-free; redirects are
refused so the final hop cannot leave the allowlist. The driver is
`httpFetchText`, the engine's one HTTP discipline — discovery does not grow a
second one. Its request budget is DECLARED, not implied: **one page request per
surface, plus at most five same-host link probes** on that surface (only to
grade a pointer, never to crawl). §19.5's no-amplification rule governs the
verification pass; discovery states the bound it needs instead of borrowing a
budget it does not have.

**What is read.** Only facts a surface itself declares: schema.org JSON-LD
(`Person`/`Organization`: `name`, `jobTitle`, `worksFor`/`startDate`/`endDate`,
`sameAs`) and the page's `<a href>` links. Only those two node types qualify: a
generic `SoftwareApplication`/`WebSite` node is not the person or brand the
command promises to profile, so it is not widened into one. A GitHub profile
carries no such node, and neither does a product/application page, so both end
in the declared-name refusal; the message names the requirement and a qualifying
surface (a personal site/page that declares `Person` or `Organization`) instead
of leaving the first-run URL a dead end (#418). No prose mining — free-text year
extraction is the same fragility drift refuses, so a
surface without JSON-LD yields links and claims, not invented identity — a page
`<title>` is not a declared name, and when no surface declares `name` the
command refuses (exit 1) rather than guessing. A
surface that cannot be read (`http-<code>`, `network-error`, `host-not-allowed`,
`invalid-url`) is REPORTED in `unchecked`; it is not an empty profile.

**Output.** A profile-shaped object that validates against the contract schema
(`normalizeProfile(validateProfile(...))`) so `driftCheck` runs unchanged, plus
`provenance: { <factRef>: { surface, url, retrieved, attested: false } }` and
`absent[]`. One experience row per (surface, org) is kept on purpose: a prospect
who wrote 2020 on one surface and 2019 on another must surface as
`drift/duplicate-experience` (`contradiction`, FAIL), and deduplicating across
surfaces would erase the only evidence of the disagreement. Discovery's own
classes are `dangling-ref` (a same-host link, at most five per surface, that did
not resolve) and `unsourced-claim` (a sentence that passes
`isQuantitativeClaim` with no `source:`/`evidence:`/URL on it AND is about the
entity). The subject filter is discovery's: a quantitative sentence counts only
when it names the entity (the declared `identity.name`, its words, or the
operator-passed surface's handle) or is first-person (`I`, `my`); a sentence that
does neither — a badge counter, a nameless copyright footer — is not a claim
about the person (#419). A path segment in a small DECLARED navigation list
(`/about`, `/blog`, `/team`, `/docs`, …) is not a handle; a segment outside the
list is treated as one. Tokens of four characters or fewer match
case-sensitively (a short name or handle is also an ordinary lowercase word).
A name word is not a token when it is a lowercase particle: a lowercase word
shorter than three characters, or a lowercase spelling from a closed list
(`van`, `von`, `dos`, `der`, …). The whole declared name is always a token, so a
capitalized `Al` and a short single-word name (`Li`) stay addressable.
Sentence boundaries are the
HTML block boundaries, never the source's line wrapping. The rule is subject,
not region: chrome that DOES name
the entity is still a claim. Identical sentences
are reported once. `isQuantitativeClaim` stays the one shared predicate with
`post`/`audit`, which ask about the author's own text and need no subject filter.
Names and
severities are §7.1's (`dangling-ref` FAIL · `contradiction` FAIL ·
`unsourced-claim` WARN) and the ordering is §7.1's, but the PREDICATES are
discovery's own, stated here rather than implied: `dangling-ref` is a live
pointer answered 404/410 (not the audit's offline referential check — a
`network-error` or a `429` is a probe that did not complete and is never
graded), and `unsourced-claim` is a sentence on a surface with no source on it
(not the audit's SSOT row without an evidence pointer). Those two classes address
the SURFACE corpus, not the factRef space: `links[<surface>][<n>]` is the n-th
same-host probe and `surface[<surface>].text[<n>]` the n-th sentence, so two dead
links (or two claims) on one surface are two distinguishable addresses. A
factRef-shaped path is always a provenance key; a surface-corpus path never is,
and both are declared here so a consumer can join without guessing. A consumer
that needs one meaning must not read the two reports as interchangeable.

**Manual observations (`--observations <file>`, #412).** `discover` reads only
what a surface DECLARES, which stops at exactly the surfaces a prospect has not
built: LinkedIn answers `http-999`, ResearchGate `http-403`, and ORCID/X/Instagram
carry no `Person` node, so 0 of 5 were usable. The operator supplies what the
machine cannot — a YAML sequence of rows, one fact each: `surface` (label),
`field`, `value`, `url`, `retrieved_at`. The field vocabulary is CLOSED to what
the provisional profile can hold — `name` (string), `link` (absolute http(s) URL)
and `experience` (a map with `role`, `org`, `start`, optional `end`; `YYYY`,
`YYYY-MM` or `YYYY-MM-DD`, and `present` is the absence of an end) — so a row
cannot declare a fact the audit would not read. An unknown or missing key, a
non-http URL, an impossible calendar date at the written precision (`2026-02-31`,
`2020-13`, `2026-02-00`), a `retrieved_at` **date-time** with no explicit zone
(a date-only `2026-11-01` is accepted, normalized to `T00:00:00.000Z`), or a
second `experience` row for the same (surface, org) KEY is refused with the row
NUMBER; an unreadable, empty or non-sequence file is refused the same way (exit
`1`, `kind: discovery`) — nothing is guessed from a partial file. The employment
key is the assembly's own (`experienceId(surface, org)`, one home, and injective:
two distinct employers that slug alike stay distinct), and it holds ONE row, so a
second manual row for that (surface, org) is refused naming both rows rather than
dropped — which also means two roles at one org are not representable, and a
manual row colliding with a machine-read row of the same surface yields the
manual one: supply one or the other. Each row becomes the SAME
`SurfaceObservation` the transport produces (a schema.org node the extractor
already understands), so there is ONE assembly path and ONE findings path.
Manual rows enter first, so the operator's declared `identity.name` is the one the
profile carries, and a machine-read surface that disagrees is reported, never
silently reconciled. They make NO request — a row's `url` is a provenance pointer
a reader can open, not a fetch target — so §19.5's allowlist and request budget
govern only the transport. `--json` marks every surface `via: "fetch"` or
`via: "manual"`, and a manual surface's `status` is `null`: no request was made,
and a fabricated `200` would be a claim. Manual rows carry no page `text` and no
links, so `unsourced-claim` and `dangling-ref` remain properties of a machine-read
surface — the report never pretends a hand-read row was verified. A NAME declared
differently on two surfaces is a `contradiction` at `identity.name`, citing both
declarations and their sources: the profile holds one name, and dropping the
second in silence would hide the disagreement the audit exists to find.
Casing/whitespace variants are the same name; the comparison is normalized and
the declarations are reported verbatim.

**Write rule.** Nothing is written: no `facts/`, no ledger, no artifact; the
report carries `wrote: false` and a test snapshots a working tree's directory
listing before/after a run and asserts it is unchanged (the flag alone would be
a claim, not a check).
The provisional shape is **not** the persisted contract: it borrows the Profile
geometry to reuse the checks, and it never enters a workspace or a schema
version (§6/D3 untouched by design — promoting it would be its own decision).

**Exit matrix:** `0` report produced with no FAIL finding · `1` a FAIL finding
(`dangling-ref`/`contradiction`), no surface readable, or no surface declared a
name (never invented) · `2` usage. `--json` is the envelope of §7.1 with
`schemaVersion: "2"`, `surfaces` (each with `via` and a nullable `status`),
`unchecked`, `provisional`, `findings`. **v2** is #412: the per-surface shape
changed (`via` added, `status` nullable for a manual row), and §7.5's rule —
the payload version moves when the shape does — applies to this envelope too.

### 7.11 Egress authorization — publishing and exporting are authorized acts (D28, issue #503)

**S503a ships the gate without signatures.** D27 (§5) made `private` the default
and the export public; this section is the authorization layer over the three
surfaces that produce published bytes: `pasco build` (the deploy artifacts,
§15.5), `pasco export profile` (§7.5) and `pasco post export` (the Postiz payload
carrying the workspace's facts; review of this slice found it reading a four-block
local filter and letting a `private` achievement reach the payload, so it now
reads the same `publicProjection()` and goes through the same gate).
`pasco preview` is deliberately NOT gated — §7.9 defines it as the local view
"without publishing it" and gives it its own privacy gate. `export ai-policy` and
`skills:export` carry registry/code data, not the profile's visibility-gated
rows, and are out of scope (declared, not silent).

**The manifest.** Core (`egressManifest`) derives, for the view that leaves:
- `units` — every row of the five gated blocks (`credentials`, `artifacts`,
  `projects`, `experience`, `achievements`) that the scope discloses, addressed
  on the SSOT: `block:id` when the row declares an `id`, `block[index]` at its
  SSOT position otherwise — never at its position in the filtered projection,
  because filtering shifts indices and every surviving row would look new;
- `digest` — `sha256:` over the canonical serialization of the exact PROFILE
  VIEW that leaves (the public projection, or the SSOT for `--all`) under the
  manifest version and the scope. Two things are excluded: the run metadata
  (`source.commit`, `generatedAt`) and a surface's own formatting/announcement
  bytes (a Postiz payload's text, `date` and integration ids; a rendered
  artifact's prose). The authorization is over the disclosed FACTS — so a commit
  that moves nothing, or a re-render of the same facts, keeps the digest valid.

**Privileged acts.** `--all` is privileged on every run (a break-glass export of
the SSOT, private rows included). A `private → public` transition is privileged
when a unit is public now and was not public in the last recorded egress
(`.pasco/egress/baseline.json`: the public unit keys plus the public digest). The
rule is a TRANSITION against that record, never a state test — a row that was
already public never re-confirms.

**Confirmation.** A privileged run without `--confirm <digest>` is refused: exit
`1`, the exact digest printed, one line per transitioning unit, a payload under
`data.egress` (`refused`, `code`, `scope`, `digest`, `units`, `reasons`,
`transitions`, `keyId: null`, `audit`) and — the part that matters — **nothing
written**: no artifact, no payload, no audit line, no baseline move, so a re-run
re-detects the same transition (a refusal is not a bypass). A `--confirm` whose
digest does not match the current manifest is refused the same way
(`code: "confirm-mismatch"`): the workspace changed between reading and
confirming. An **unreadable** baseline is a third privileged reason
(`baseline-unreadable`): the transition check cannot run, and a run that cannot
compare must not publish as if it had — the whole manifest has to be authorized
(or the file repaired) instead of the check being skipped.

`--confirm` is read ONLY when the run is privileged: on an unprivileged run it is
ignored (a digest copied from a previous run must not block an egress that needs
no authorization), and the line records `method: "none"`.

**Where the receipt lives.** Text mode prints it for `build`/`export profile`;
`post export` prints the payload it wrote and records the gate line in the audit
log (it has no receipt line of its own). `build --json` carries it
(additive `egress`: scope, units, digest, reasons, baseline, audit). The
`export profile` success payload is the frozen v2 contract and gains no `egress`
block — a REFUSAL carries the fact in `data.egress`, and a CONFIRMED run carries
it in the audit line (`baseline: "unreadable"`); neither reaches the success
JSON. Declared, not silent: the asymmetry is between a frozen consumer payload
and an operational receipt, and the log owns the durable record either way.

**The audit log.** Every authorized egress — privileged or not — appends ONE line
to `.pasco/egress/audit.log`: `{ version, at, operation, scope, digest, units,
keyId, method, reasons, baseline, prev, baselineHash, hash }`. It is JSONL opened with `O_APPEND` (an
earlier line is never rewritten) and it is never rendered. `operation` is `build`,
`export-profile` or `post-export`; `digest` is the confirmed manifest; **`keyId` is `null` and
`method` is `digest-confirm` or `none`** — S503a has no key, and the record says
so instead of fabricating an id. `baseline` states what the gate compared against
(`recorded`, `absent`, `unreadable`). The line is written BEFORE the egress and a
write failure refuses it: an operation the engine cannot record is not
authorized. The two writes are distinguished because they fail differently: if
the APPEND fails nothing was recorded (`code: "audit-failed"`); if it succeeds and
the BASELINE cannot move, the line stays — it records the authorization, not the
bytes — and the run is still refused (`code: "baseline-failed"`), so the next
attempt re-detects instead of assuming a baseline that was never written. The line
states the AUTHORIZATION of a manifest, not proof that the
bytes were written: a failure AFTER the gate (a `post export` whose fact ref
dangles) leaves its authorized line, while a failure BEFORE it (build's fact
selection, which returns before the gate) leaves none — the line is written at
the authorization point, which is what it records. `at` is the gate's ONE clock read — it never enters a rendered
artifact or the `export profile` payload, so §15.1 byte parity is untouched. The
line carries no private row: `units` is a COUNT, `digest` is one-way, and nothing
a secret could be read from. There is no rotation in S503a — the file grows by one
line per egress, and a rotation policy (which must not rewrite an existing line)
is S503b's decision, not a silent truncation here.

**The memory model (issue #520): ONE memory, ONE scope — the log is evidence,
never state.** The gate keeps exactly one comparison memory,
`.pasco/egress/baseline.json`, and it always records the PUBLIC manifest
(`egressBaselineOf` refuses any other scope: the baseline answers "what was
public at the last recorded egress", and `--all` publishes nothing even though
it discloses everything). An `--all` egress writes no memory of its own — the
SSOT digest it authorizes lives only in its audit line, history and not state —
and it still moves the public baseline, because it disclosed the public view as
part of the whole: a later public export of the same state is not a new
transition. The design REJECTS a second, `--all`-scope memory: with two
memories in one structure the verification compares the cache's public set
against a line that recorded the SSOT, and the honest sequence `export profile
--all --confirm` → `export profile` (public) broke with exit 1
`baseline-unreadable` (measured, issue #520 comment of 2026-11-12). The rule
that prevents the class: **the log is never a comparison source** — the gate
decides from `baseline.json` alone and reads the log only to verify that the
evidence is intact.

**The integrity chain (issue #520).** Every audit line carries `prev` (the
previous line's `hash`; `null` on a chain's first line), `baselineHash` and
`hash`. The two hash rules are exact: `hash` is `sha256:` over the canonical
serialization of the line EXCLUDING `hash` and `baselineHash`; `baselineHash`
is `sha256:` over the canonical serialization of the baseline state the line
produced EXCLUDING `logTail`. The baseline gains `logTail` — the `hash` of the
line it sits at; a legitimately written baseline always has one (the append
precedes the write), so an absent or null `logTail` is itself a failed binding.
The manifest version moves 1 → 2 because the record shape grew (a reader
refuses a version it does not know): a pre-chain v1 log or baseline reads as
`unreadable`, which is the safe direction — one `--confirm` re-arms the
workspace, a declared one-time cost.

**Verification reads, never repairs (issue #520).** Every gate run re-walks the
current chain segment (the lines after the last `prev: null` genesis; a log
with NO genesis is `unreadable` — every segment must start with `prev: null`)
and checks both bindings: each line's `hash`
recomputes, each `prev` links, the baseline's `logTail` equals the tail's
`hash`, and the baseline's content minus `logTail` hashes to the tail's
`baselineHash`. Any failure — a malformed line, a broken `prev`, a stale
`logTail`, a baseline whose content does not match the tail's `baselineHash` —
makes the state `unreadable` with the exact problem: the run is privileged
(`baseline-unreadable`), nothing is repaired. A CONFIRMED run over an
unreadable state re-arms: its line starts a NEW chain segment (`prev: null`)
and records `baseline: "unreadable"`, so the break and the re-arm are both on
the record; the previous segment stays as unverifiable history. Closed by this
model, each a contract test: editing a line (its `hash` no longer recomputes),
re-signing the chain after an edit (the tail moves, `logTail` no longer
matches), re-accommodating the cache without the tail's `baselineHash`,
truncating the log, and deleting the log while keeping the cache (the binding
points at a tail that is not there). One file without the other is
`unreadable`, never `absent`: a baseline without its log carries a `logTail`
that binds to nothing, and a log without its baseline leaves the tail's memory
missing — either way the run is privileged, so editing or deleting
`baseline.json` cannot convert a flip into a clean egress (the issue's own
expectation). Only when BOTH files are missing is the state `absent` — the
declared fresh-clone limit, where the first egress becomes the baseline.

**Declared limits (S503a).** No signature, no key: the digest proves the operator
SAW the manifest, not WHO they are. An agent that can write the workspace can also
re-run the command with the digest, edit `.pasco/egress/`, or work from a fresh
clone (no baseline ⇒ no transition detectable; the first egress becomes the
baseline and is recorded as `baseline: "absent"`). An unreadable baseline is not
treated as clean: it makes the run privileged (`baseline-unreadable`) and the line
records `baseline: "unreadable"`. An **id-less** row is addressed by its SSOT
index, which is only as stable as the block's order: inserting or removing a row
before it renames its key (a false positive — a prompt), but a delete followed by
an insert at the same position reuses the key, and that flip is NOT detected (a
stable `id` removes the class; §19.2 reports such a row as untracked, with the
same advice — give it an `id`).
`.pasco/` is local state under the workspace (the same home as `preview`'s
document, §7.9); it is never rendered, and a workspace that does not ignore it
sees it as untracked state. The log is tamper-EVIDENT (the chain, issue #520),
not tamper-PROOF. TWO classes are undetectable without a key, and the contract
tests pin both as witnesses, not fixes: (a) a fully coherent rewrite — chain,
cache and content recomputed together, within what the workspace publishes;
(b) a **forged history** — the current segment re-signed (every line's `hash`
recomputed, every `prev` relinked) with the baseline's `logTail` updated to the
new tail: the baseline's content stays intact, the state reads `recorded`, and
audit lines can be falsified or erased at will (the `logTail` exclusion from
the content binding is what makes the baseline survive it). What the chain
guarantees is that `baseline.json` cannot move without the log moving with it
and vice versa — the headline attack (edit or delete the baseline to publish a
flip without `--confirm`) is closed; what it does NOT guarantee is the
AUTHENTICITY of the history, that these lines record what really ran. That is
S503b's job: a receipt signed over this same digest (hardware key/WebAuthn with
user presence; 2FA fallback), a break-glass `--all` and a keyless read-only
agent — the record shape is already the one it will use: `keyId` becomes a
field value, not a new record.

**Exit matrix.** `build`: `0` written · `1` a schema/load/selection failure, or
the egress was refused (`error.kind: "egress"`) · `2` usage. `export profile`: `0`
payload · `1` a load/`--now` failure or an egress refusal · `2` usage (including
`--confirm` on `ai-policy`). `post export`: the same refusal on exit `1`, and
`--confirm` on any other `post` subcommand is usage (`2`). Offline: no network.
The GATE's only clock read is the audit timestamp (`at`); a surface may keep its
own declared clock read, which the gate neither adds nor removes (`post export`'s
`--date` defaults to now — docs/post-mvp.md; `preview`'s freshness stamp, §7.9).

### 7.12 `curate` — the scoped-disclosure contract (D29, issue #501)

**Not implemented yet.** This section fixes the contract D29 ratifies; a slice of
its own ships it. Nothing below changes behavior today, and nothing below
reopens D27 (privacy by default) or D28 (egress authorization).

**The object.** A *curation* is one named grant of named rows to one consumer:

```yaml
curations:
  - id: cv-2026-acme                     # stable, unique, the handle audit and receipts use
    surface: cv                          # the consumer it is handed to (D26: the CV first)
    recipient: { label: Acme hiring, token: rt_7f3c… }   # operator's label + an OPAQUE token
    purpose: application for the staff engineer role
    expires: 2026-12-31                  # REQUIRED — an open-ended grant is refused (see below)
    view: cv                             # optional: narrows via D22 selection, never widens
    include: [experience:exp-consultant-independent, projects:p-clapps]
    created: 2026-11-07
```

**Derivation, not a second record.** A curation is a *view derivation* like
D22's `selection.views`, plus an explicit list of rows the surface would not
otherwise receive. Three places make up the D22 path, none of them
interchangeable: the shared **resolver** that turns a view name into its rule
(`resolveView` in `packages/core/src/selection.ts`), the **subset-only
application** that applies it to the record (`selectFacts`, same module, and its
only caller), and the **sanitizer** the CLI's own callers run before handing the
policy over (`sanitizeSelectionPolicy` in `packages/cli/src/workspace.ts`, four
call sites: `build`, `status`, `publication` and `artifact-render`); `compile`
takes the policy as given, so the sanitizing is a CLI floor, not a core
guarantee. The commands do not call the resolver: `build` and `status` each
re-derive the rule inline as `views?.[name] ?? default` (`build.ts:101`,
`status.ts:485`), and both resolve it a second time inside `selectFacts`, which
does call `resolveView`. Only one of them treats an undeclared `--view` as an
error (`build.ts:102-106`; `status` falls back silently).

It is never a copy of the data: the rows keep their home in
`facts/*.yaml`, and a curated row that is later edited shows its new text —
the grant names a row, it does not freeze it.

**Additive and scoped.** A curation can only **ADD** rows to what the surface is
already entitled to receive; it can never remove or edit one, and it **never
flips an entry's `visibility`**. `visibility` stays the tool the user decides
with; a grant is strictly narrower than the public projection, so it is not a
second visibility model and cannot become the new default by accumulation.
`include` names rows by their stable `id` — a `private` or `unlisted` row,
never a block wildcard, so a grant always says out loud which rows it
exposes.

**Narrowing is the `view`'s job, so there is no `exclude` field.** A curation
carries no deny list: the optional `view` already reaches a D22 view rule, which
owns `excludeKeys`/`excludeTags` (§21.2). That rule runs over the
**unfiltered** record — every row, whatever its `visibility` — and
visibility is applied to the **selected** result afterwards (`compile`:
selection, then `isPublicEntry`). So the order is: the view narrows the whole
record, visibility narrows what the view kept, and a curated `include` lands
**after** both — the view never sees those rows, so it can neither select nor
exclude them.

That order is the engine's, and it is not the order §18.5 states. §18.5 puts
the filter in four places, but only two of them can observe the order.
`compile()` is the only one that runs it after selection. `structuredData()`
is called on the slice `compile()` already filtered (`compile.ts:201`,
`structured-data.ts:116`), so its own filter is a second pass over an array
that is already public. `publicProjection()` and `pasco post` read the SSOT
and never see a selected record. The contract does not rank the two
statements, and this section does not either: what follows is what the code
does, with its call sites.

The rule is **subset-only**: it removes entries and never edits, renames or
re-derives one (D22, §5) — which is why a `view` narrows a curation without
ever softening the additive guarantee above, and why §21.4 makes every
omission WARN.

The accounting differs by surface, and this contract states the difference
rather than leaving it to be discovered. `selectFacts` applies no visibility
filter at all: its `selected` counts the rows the view kept, non-public ones
included (`selection.ts:391-395`). `compile` then filters the selected profile
and recomputes `selected` over the rows the artifact actually emits
(`compile.ts:132-155`). `status --selection` prints the first of the two
(`status.ts:495-515`), so its counts include `private` rows — and §21's
preamble promise that it "reports the public/private counts"
(`SPEC.md:3379-3383`) is **not implemented**. Only `compile`'s count is a fact
about a surface.

The order a surface emits is recomputed from the rows that survive that filter.
`report.ordered` stays the view's declared order over the *pre-visibility*
survivors, so it can name a row the artifact no longer emits;
`orderedForSurface` re-pins `orderKeys` over the array the renderer is handed,
and that array is already visibility-filtered **because the renderer filtered
it** — `github-readme` passes `p.projects.filter(isPublicEntry)`
(`index.ts:274`), so a pinned key whose row is private has no slot to pin. That
guard is the renderer's, not the engine's: a renderer that skipped it would pin
a row it must not emit. The emitted set is the same either way, since each
filter is per-entry; the pinned head is not.

`skills` is the exception the same rule requires: it carries no `visibility`
field (§18.5), so `github-readme` hands it to `orderedForSurface` unfiltered
(`index.ts:315-320`) and that is correct, not a missing guard.

A view's `excludeKeys` may still name a row that is now `private` — that is
the pre-v2.0 hiding workaround (`compile.ts:122-124`), not an error — and
hiding a row is never a *view* omission: §21.4 says so in as many words
("Visibility is not a selection omission"), reporting a `private` entry as a
count and never as `selection/omits-facts`.

**A curation is a grant, never a filter.** A curation-level `exclude` would
restate that mechanism while inviting the one reading this contract must not
permit — that a grant can *subtract* a row the surface was entitled to.
Adding a row is the grant; removing one is `visibility` (D27) or the view, and
never a curation.

**One decision per curation.** There is no chain: a curation cannot build on
another curation. Composition would hide what was promised to whom, and the
ledger could no longer answer *"what did this recipient get?"* for a single row.

**No silent rows.** A curated row passes the same publish filters as a public one
(the §19.5 artifact bound and the renderer honesty rules apply unchanged), and it
is **named explicitly in the artifact and in the authorization receipt** (D28).
It never enters the default public projection, never enters another curation, and
never reaches a renderer by omission.

**Recipients are opaque tokens.** The ledger stores `recipientToken` and the
operator's own `label`, and **nothing that identifies a person** — no email, no
handle, no address. This is also the only identifier a consumer outside the
engine may be given: it kills "make the recipient a fact", which would put a third
party's contact data inside the record the engine publishes.

**The ledger is data** (the D18 pattern): `facts/curations.yaml`, schema-additive,
diffable, `pasco`-owned, append-with-supersede. It is never rendered and never
part of any projection — `export profile` included. Revoking records a fact
(`revoked: <date>`) and **keeps the row**; it never deletes, because the audit
trail is the point.

**Versioning follows the workspace, not a payload.** `curations.yaml` carries **no
`schemaVersion` field** — exactly like the D18 ledger (`deployments`, §19.1): the
file is workspace data, and workspace data is versioned by the **contract schema**
(`schema/profile.schema.json`), whose own changelog-in-`description` is the single
version record ("additive since v1 (semver minor)"). A change to this shape
therefore **adds a contract minor and appends one sentence to that description**;
it never bumps a version inside the file and never needs a migration, because an
earlier workspace with no `curations.yaml` (or an older one) still validates. The
`schemaVersion` string a consumer pins belongs to **payloads the CLI emits**
(`export profile`, §7.5), not to files the workspace stores — the two axes are
separate, and conflating them is what this paragraph forbids. A breaking change to
the ledger shape is not available under a minor: it would reopen D29 rather than
edit this file.

**Expiry bounds new materializations, not delivered artifacts.** A grant is
portable and irrevocable by construction: once materialized, the consumer keeps
the bytes (the export's `source.commit` pins them). `expires` therefore stops the
*next* bundle cut and invalidates the *receipt* — an expired receipt is
unverifiable, so the act needs reauthorization — but it is **not** revocation of
an artifact already delivered. Delivery is like sending an email; the honest way
to revoke is to revoke the authorization, and the contract says so rather than
promising a deletion it cannot perform.

**Absence never decides.** A curation without `expires` is **refused** at load
(missing ≠ never expires). An expired curation is listed and refused by name.
Nothing is inferred about the past: a consumer that received a bundle does not
become a fact, and an expired grant is not silently "renewed". A curation that a
re-cut no longer needs is superseded by a new `id`, not edited.

**No reader.** There is no hosted reading room, no retrieval endpoint and no auth
server: an offline engine cannot be the authorization point for a reader it does
not operate, and an access-control service is a separate product (D29). v1 is
**public plus explicitly curated rows**; a `private` row never enters by default.

**Audit.** Rows exposed by a curation are reported by their curation
(`curated:<id>`) and authorized exactly like public rows under D28 — being
curated does not make an egress act less privileged. A row the operator wanted
*and* granted, which the surface still does not receive, is a finding
`curation-unreachable` at the existing WARN severity (no fourth level is added to
the §7.1 envelope): without it the operator cannot tell "did not want" from
"wanted and never got".

**Bounds (§7.5).** Fields appear in the artifact shape; scope and `expires` are
evaluated at run time against `--now`. There is no "validating" or "pending"
state: the artifact either carries the rows or does not.

**Alternatives rejected** — per-recipient profiles (a second truth, §9); flipping
`visibility` for the handoff (publication by edit, the leak D27 closes); a hosted
viewer (an access-control product the offline engine cannot authorize); read-time
keys (a consumer outside the engine cannot hold one; it would make the bundle
non-portable); delete-on-revoke (the consumer's copy is already out).

### 7.13 `pasco validate` — the refusal contract (issue #569)

A schema refusal is a contract surface: it names the remedy, not only the
violation. Every violation carries `{ path, message, hint?, expected?, actual? }`
— stable `path`, human `message`, optional additive `hint`, and the structural
`expected`/`actual` a `--json` consumer reads instead of parsing prose,
carried whenever the issue code exposes them structurally (`invalid_value`,
`too_big`/`too_small`, `invalid_format`, and `invalid_type`'s expected type);
a code that exposes none keeps prose-only `message` — declared, not silent. The
human line renders `  <path>: <message> — <hint>` when a hint exists. The line
shape has ONE owner — core's `refusalLine(issue)`, used by
`SchemaValidationError.message` and the CLI render alike — and a command prints
a refusal once: the header from core's `schemaRefusalHeader(count)`
(`schema validation failed (D12 fail-on-schema) — N violation(s)`, also the
opening of `SchemaValidationError.message`) plus the violation lines, never the
multi-line message next to the violations array. A schema refusal carries
`error.kind: "schema"` on every command surface. The
verdict is unchanged: all violations in one run, stable `path` keys, exit `1`
(D12).

- **Enum refusals name ONE nearest value; above the 8-value inline limit, never the list.** The suggestion is
  deterministic, offline and case-insensitive: it fires only when the typed
  value is a case-insensitive prefix of a candidate (a truncated slug —
  `github` → `github-org`) or within edit distance 2 when the typed value
  itself has at least 4 characters (the typo zone — `linkedn` → `linkedin`;
  the guard sits on the TYPED value, so a 3-character typing like `cot` gets
  no distance-based suggestion even when a 4-character candidate (`cats`) is
  within distance 2); ties break by enum order. A value that is neither a
  case-insensitive prefix of any candidate nor inside the typo zone gets no
  nearest-value suggestion (`myspace`, `fb`) — a remedy-row hint is separate
  and may still ride along (table below); the prefix rule carries no length
  guard, so a short typing that IS a prefix still suggests (`git` →
  `github-org`, `g` → `gmb`). Enums above 8 values never dump inline —
  the full list travels in `--json` `expected` and, once #568 lands, a hint
  may point at `pasco contract <path>` (one pointer, not a paragraph); smaller
  enums keep their inline list. **Declared trade-off:** when no nearest value
  and no remedy row fire on a long enum, the human line names neither the list
  nor a pointer — the categorical no-dump rule wins over a per-case pointer,
  and the reader's recourse is `--json` `expected` (or `pasco contract <path>`
  once #568 lands).
  Pinned message: `Invalid option: "github" is not one of the declared
  values`. The hint that rides with it depends on the flavor — the remedy
  table below names a brand workspace its org/page surface and a non-brand
  workspace its own home (`identity.links[]`), never a brand surface.
- **Length refusals on strings name both numbers**: `Too big: 179 > 160 characters`
  (`expected` = the limit, `actual` = the measured length); array/number origins
  keep zod's raw message — declared scope (the contract case is the string cap).
- **A bounded remedy table — no guessing.** Every row keys on the violation
  path plus the actual value — or on the path plus the flavor when the path's
  meaning is flavor-scoped — and names a field the contract already declares:
  `identity.links[].url` with a `mailto:` scheme → hint
  `use identity.email (a contact address is a field, not a link)`;
  `socialHandles[].platform` in a `brand` workspace carrying
  `github`/`linkedin`/`instagram` → hint
  `use "github-org" (a brand workspace declares the org/page surface)` (and the
  linkedin-page/instagram-standalone rows). The platform enum is shared across
  flavors (D16) and `linkedin`/`instagram` are VALID enum values, so no refusal
  ever fires for them — **today only the `github` row can arm from a refusal**;
  the brand/person distinction for valid handle values belongs to a cross-field
  check (a declared limit, not a refusal row). The same path in a **non-brand**
  workspace carries that hint ONLY for the table's values (the person-slugs
  with a brand counterpart — today only `github` can violate): that path is
  the brand handle matrix (§17.1) and a person's own presence is declared in
  `identity.links[]` (free-form platform), so the remedy row never names a
  brand surface for a person. The did-you-mean channel suggests over the
  shared enum (D16) and can name brand-scoped values (a typo like `github-og`
  → `did you mean "github-org"?`) — a declared limit of the bounded table,
  not a silent one. Any OTHER value on the path keeps the nearest-value
  suggestion — a typo of a valid value (`linkedn`) still gets its
  `did you mean "linkedin"?` — and on the table's values the remedy row takes
  precedence over did-you-mean.
- Tests pin the messages verbatim: they are the contract of a refusal, so a
  wording change is a deliberate SPEC edit, never a side effect.

## 8. GEO as a cross-cutting layer

**Epistemic status of the number (#433).** `geoCheck` returns an **index**, not a
measurement: a fixed weighting over the fields the workspace declares, computed
offline, with no observation of what any answer engine cites. The report carries
that status (`basis: "geo-heuristic-v2"`, `measured: false`) and `pasco validate`
prints the qualifier before the number. The discipline is the repo's own
evidence rule: a quantitative claim travels with its source and tier — here the
tier is `[INF]` (inference from declared criteria), never `[OFICIAL]`. A
workspace may quote the index; a workspace may not quote it as measured
citability. Bump `basis` when a weight or a predicate changes, so two indices are
never compared as one.

GEO is not a renderer — it is enforced in four places:

1. **Schema**: `positioning.geo`, `keywords.geo`, `geoKeywords`, `evidence[]` (verifiable claims).
2. **Core**: `geoCheck` — cross-platform fact consistency (an LLM triangulating LinkedIn vs GitHub
   must find the same dates/roles/papers), structured-data readiness (schema.org `Person` JSON-LD
   for the web renderer), semantic association anchors (what an LLM should associate the person with).
3. **Skills**: each platform's research includes a GEO section (how that platform is read/cited by LLMs,
   e.g. LinkedIn/`loop` agent, X via tweet citations, GitHub README as agent context, Substack via RSS).
4. **Renderers**: web/github outputs may embed machine-readable metadata (JSON-LD, clean headers).

Anti-patterns to forbid: keyword stuffing (LLMs discount it), contradictions (auto-filtered),
unverifiable claims (no source → dropped by cite-aware systems).

**v1.10 inputs (#288), landed as geoCheck v2 (#289):** the answer-engine facts
`identity.definition` and `faq[]` feed the five citability codes below — the
CONTRACT, with their weights; the nine pre-v1.10 checks dilute ×0.8 to free the
0.20 of weight they now carry (documented, never silent). Severity is the
reporting tier only: `info` NEVER changes the pass story — a dormant profile is
not a bad profile.

| Code | Fails when | Severity | Weight |
|---|---|---|---|
| `geo/canonical-definition` | `identity.definition` absent, a value > 160 chars, or a value not containing the entity name | WARN | 0.06 |
| `geo/faq-coverage` | `faq[]` absent, < 3 rows, a duplicate `q` (collapses into one answer surface), or a row without `source` | WARN | 0.06 |
| `geo/freshness` | no `dateModified`-bearing fact in the last 12 months — calendar window; future-dated facts cannot evidence freshness and are reported as an anomaly. A fact is read at its own precision: a **day-precision** datum (`press[].date`, `credentials[].issued`, both schema `date`) is future-dated after `now`, compared at the UTC midnight its date names — a reader east of UTC can therefore see "today" as future until UTC midnight, declared rather than hidden; an **instant** datum (`deployments[].deployedAt`, schema `date-time`) is compared at its exact instant; a bare `publications[].year` carries YEAR precision and cannot be future-dated before Jan 1 of the following year, and is reported by its year, never its synthetic December edge. One clock read (`now`, UTC) serves the whole report (newest `deployments[].deployedAt`, `press[].date`, `credentials[].issued`, newest `publications[].year`). The freshness readings collapse to the newest datum per kind, so a future-dated fact still fails the signal even when a current-year publication exists — the anomaly is reported by name, never hidden behind the fresh one | INFO | 0.03 |
| `geo/sameas-coverage` | a `claimed` handle resolving to a URL that is NOT in the emitted `sameAs` set (e.g. its URL is the `@id`, excluded by the assembler), or fewer than 3 `role: realization` links | WARN | 0.04 |
| `geo/name-collision` | a one-word entity name whose `definition` carries no disambiguating qualifier (`location` or an `experience[].role` title — matched case-insensitively, like the name containment above) — homonyms cannot be detected offline: the code reports the risk it can observe, marks the unobservable as `[?]`, and never claims a collision it did not see. **The qualifier list is declared fields only (#576): definition prose never counts** — a definition that mentions the country is not a qualifier (offline determinism: no prose parsing, no model, no network; extending the predicate to read prose was rejected as an unbounded heuristic that would let a copywriter's sentence decide a data question). The unmet message names the fields the predicate reads — `declare identity.location (or an experience[].role) and name it in the definition` — for EVERY flavor (the predicate reads both for every flavor; §17.1 keeps `experience[]` meaningful for a brand), so the remedy and the predicate cannot disagree | INFO | 0.01 |

**`geo/evidence-claims` is N/A, not a weighted sentinel (#399).** The pre-v1.10
check `geo/evidence-claims` (weight 0.08) has nothing to measure while **no
project declares any `evidence[]`**: it is reported `applicable: false` and
EXCLUDED from the weighted mean (and from its section score), rather than letting
a sentinel participate in the mean. A sentinel of 1 is not neutral inside a
weighted mean, and scoring `0/1` made *adding* the first project lower the
overall — a workspace that has not opted into evidence must not lose points for
adding a fact. Evidence is **opt-in**: once at least one project declares an
evidence row, the code scores the ratio of projects carrying evidence again. The
**coverage** question — how much of the profile carries sources — is §20's
completeness `evidence` item, so absence is not subtracted twice and §20 is the
declared home of that signal. The machine reading is additive: `checks[].applicable`
is `false` only for a code with nothing to measure, the declared `weight` stays
visible, and every other code keeps its declared weight: the mean **renormalizes**
over the applicable weights, so the denominator drops by the excluded 0.08.

An N/A code also keeps `score: 1`, and that is deliberate, not a contradiction:
no mean consults the score while `applicable` is false; the retained 1 is a
**placeholder** so a consumer that predates the field does not subtract, not a
claim about the workspace. Recomputing an overall from `checks[]` requires
honoring `applicable` — the field is the contract, the score is not.

A **section** carries the same token (`sections.<name>.applicable`): it is
`false` when no code in it can contribute weight — every code is N/A, or every
applicable code declares weight `0` — in which case `score` is the placeholder
`0` (not a measurement) and the section contributes nothing to the overall;
`pasco validate` prints `n/a` for it instead of `0/100`. No shipped section is
N/A today: every section keeps at least one always-applicable code, and the
state is not reachable through a profile. It is still covered by a unit test
over the one builder (`geoSection` in `core/src/geo.ts`, module-level so the test
can call it), plus an **arithmetic guard**: rebuilding each shipped section from
the parts `geoCheck` returned reproduces its `score` and `applicable`. That guard
proves the arithmetic, not the call routing — the builder is the only producer by
structure, and no profile can exercise the unreachable all-N/A path.

**cite-check's fold is its own (#291).** `core/src/normalize.ts` is the case- and
accent-folding used by `pasco cite-check` (§7.4), which matches the declared
vocabularies offline. `geoCheck` keeps its own case-only comparisons **by
decision**: its published score and findings (`geo/canonical-definition`,
`geo/name-collision`, the semantic anchors) are a separate contract, and this PR
does not move them — the regression test pins `Sofía Domínguez` + an unaccented
definition at the pre-PR reading, so an accent-insensitive GEO check would be its
own SPEC change. The two sides may therefore disagree about a folded name, and
that is declared rather than hidden. `cite-check` scores nothing: it reads the
answers the runner saved and reports, per answer, whether the entity was cited —
the GEO codes above stay the profile-side readiness signals.

**The report projects its own gaps (#577).** `geoCheck` also returns
`nextGaps[]` — the three highest-weight UNMET applicable checks (`score < 1`;
a partially met check is still a gap — `sameAs` at 1/5 is one — and an N/A
code carries no weight, so it is excluded), ordered by weight descending,
ties by score ascending (the larger gap first) then code ascending — by
DECLARED weight, never by recoverable points: a heavy check nearly met still
outranks a light one unmet, and that ordering is the #577 contract (the three
highest-weight unmet gaps), declared rather than measured. Each
entry is `{ code, weight, detail }` — a projection of data already computed,
never a new metric and never a second score. `pasco validate` prints them as
one `next:` line at the end of the GEO section
(`  next: [geo/sameas-links] (0.12) · …`); `--json` carries the same list as
`geo.nextGaps[]`. Score arithmetic is unchanged: this is wording +
projection only, and the pinned scores in `cite.test.ts` guard it.

**GEO wording is flavor-aware (§17, #577).** Section details and check
labels/details branch on `flavor` — the wording #577 adds is strings only,
never predicates or weights; score predicates that already branched on flavor
before this change (the `geo/structured-person` field set) are pre-existing
and untouched. The check IDs are frozen machine keys — `geo/structured-person`
keeps its person-era id so `--json` consumers never break; the flavor
vocabulary lives in `label`/`detail`, never in the id. A brand workspace never reads person vocabulary: "the person"
becomes "this identity", "dates/roles/papers" becomes the facts a brand
declares (dates, handles, claims), and the DOI/ORCID line names what a brand
has (`press[]`, `credentials[]`, `artifacts[]`). A brand that declares
`publications[]` (schema-allowed for any flavor, §17.1) still gets the
factual `doi`/`orcidId` reading — the predicate reads those fields, so the
wording names the fields, not the academic framing.

## 9. the profile-data workspace (folder-first; a repo is recommended)

The workspace is **a folder** on disk. The engine consumes `facts/*.yaml` plus the policy
file `.pascorc` by configured path, and `pasco build` writes the generated `profiles/` into
the same folder. The SSOT directory was named `content/` before the post stream existed;
it is **`facts/` since D30** — `load()` still reads a legacy `content/` directory (alias),
`pasco migrate --facts-dir` renames it, and a workspace holding both is refused (D12).
The workspace holds three grains that never nest: `facts/` is the typed SSOT the operator
edits, `profiles/` is generated output (the deploy artifacts), and `posts/` is the stream
(#264, #267) — naming them apart is the point of D30. Every on-ramp also ships a workspace `README.md`; only on-ramp A (the
template) ships `CHANGELOG.md` and `CHECKLIST.md` — `pasco init` creates the minimal set and
stops there (§9.2).

**`pasco init` also writes an `AGENTS.md`** (#570) — the file an agent harness opens by
convention: the cycle order (`edit → validate → build → check`, with `check` last because it
compares the artifact against the SSOT, and `pasco status` as the in-sync question), which
root property lives in which file, the rules that cost the most to re-learn (`email` is a
field never a `links[]` row; `role: identity|realization|aggregator`; `definition` ≤ 160 with
EN required in every langMap; `pasco edit --set`, never a wholesale rewrite), the brand
handle-matrix flow (`pending → claimed` with its url + the same URL in `identity.links`), and
the pointer to `pasco skills:export`. Pointer-level, not a second SPEC: no decision numbers,
no internal IDs (#580), no platform playbooks (those are the skills). Every field it names is
asserted against the schema in CI, so a rename fails the build instead of shipping a stale map.
It does **not** have to be a git repository, and it does **not** have to live on GitHub.
The folder can live on GitHub, on another git host, on plain disk, or in synced storage;
storing it in a **repo** is the **recommended** option, because it buys history and lets
automation run over the data. The engine does
not see the difference — it reads the workspace by **configured path**
(`.pascorc → workspace`, D14).

**Hard requirement (the only one):** a folder `pasco` can read by configured path whose
`facts/*.yaml` (legacy `content/*.yaml`, D30 alias) satisfies `schema/profile.schema.json`. Where that folder lives and how
it is versioned are recommendations, not conditions of use.

### 9.1 Terminology — the profile-* family (single source of naming)

"profile" is always the FIRST word — alphabetical grouping and one mental model.
This table is the canonical terminology; docs and code reference it, never invent names:

| Surface | Name | Visibility | Role |
|---|---|---|---|
| Engine | `profile-as-code` | public (product) | schema, core, CLI `pasco`, renderers |
| Template | `profile-data-template` | public | on-ramp **A** skeleton (example workspace + instructions) |
| Workspace (per user) | `profile-data-<username>` | private by default | the user's facts (SSOT) — what they edit; a folder first, stored in a repo by recommendation |
| GUI (private product) | `profile-ui` | private | the editing (SoR) surface over the engine — consumes it only through its frozen contracts (§7); **not** the M5 consumption renderer and not a hosted on-ramp (the §2 trigger does not fire) |
| Deploy surfaces | e.g. `ChristianLuciani/ChristianLuciani`, CV site | public | rendered output (never edited by hand) |

Future workspaces follow the same family: individual identities today, **commercial/brand
identities** now (multi-workspace: one workspace per identity, same engine) — the naming
stays `profile-data`-first regardless of the identity's nature, so a brand workspace is
`profile-data-topia`, not `topia-data` (the family prefix wins; D15).

**The GUI product (2026-11-11):** `profile-ui` is a **private** commercial surface in this
family — a local-first GUI that *edits* the workspace (the SoR surface) and consumes the
engine only through its frozen contracts (§7). It is **not** the M5 web renderer (§12: M5
renders profiles that already live in a workspace for *consumption*; the GUI *edits* the
facts) and it does **not** fire the §2 hosted-onboarding trigger (no server, no account,
no hosted use case — only a venture-operated hosted component would). Naming the private
repo here is deliberate: the NAME is family-public; everything inside the repo stays
private.

**Per-user naming (2026-09-07):** every workspace repo carries its owner —
`profile-data-<username>` (e.g. `profile-data-christianluciani`). The operator's first
workspace (`profile-data`, no suffix) predates the convention and keeps its name.

**Workspace flavor (D15):** every workspace declares its flavor in `facts/flavor.yaml`
(`flavor: person | brand`, default `person`). The flavor is a contract field, not a separate
product: it only changes which blocks/checks apply (brand adds `socialHandles`, `press`,
`audiences` and org identity fields; GEO emits `schema.org/Organization` instead of
`Person`). `newsletter`/`podcast` are flavor-neutral (#481). See §17.

**The flavor is announced, never discovered by accident** (#565): `--help`'s cycle block
names both flavors in plain words, `pasco init` prints the flavor it wrote and the command
for the other one, each generated README opens with its flavor and points at the other
on-ramp by public URL, and `pasco doctor` reports the flavor it loaded. Generated surfaces
carry no internal decision numbers or issue IDs (#580) — the flavor is said in the
reader's words, not in the register's.

### 9.2 On-ramps — three peers, capability differences said up front

The **recommended** on-ramp is delivered as a **GitHub template repository**
(`ChristianLuciani/profile-data-template`): a new user clicks `Use this template` (or forks),
renames the result to `profile-data-<username>` and makes it private. The folder
`templates/profile-data/` in the engine repo is a **pointer** to it (no duplication → no
drift). That is on-ramp **A**; the two on-ramps that need no account and no repo are **B**
(local, `pasco init`) and **C** (bring your own storage). They are **peers**: the same folder
contract, the same engine, the same `pasco` commands. Each one states its own difference of
capabilities up front, and each is discovered on a surface that does not assume the reader is
standing in this repository.

| On-ramp | Discovered at | What it sets up | Automation | History | Account + repo |
|---|---|---|---|---|---|
| **A — template repo** *(recommended)* | the template repo's own `README`; this repo's README + quickstart; GitHub **Use this template** | the full commented example, operational docs, licence, a ready `.pascorc` | yes, in your repo — GitHub Actions on push/PR (offline YAML + link checks; the `pasco` build workflow landed in the satellite, `profile-data-template#11`, closed 2026-10-12) | yes — hosted git history from the first commit | **required** (account + repo) |
| **B — local, `pasco init`** | the npm package page (`@profile-as-code/cli`); `pasco --help`; [`USER-GUIDE.md`](USER-GUIDE.md) §3 | a minimal, `pasco validate`-clean folder in seconds | **no** — nothing runs on a change and no workflow is created | **no** — no repo is created; `git init` is yours to run | **none** |
| **C — bring your own storage** | the npm package page (`@profile-as-code/cli`); this section; [`USER-GUIDE.md`](USER-GUIDE.md) §3 | the same `pasco init` scaffold, written at a path you choose (local disk, a synced folder, another git host) | same as B | same as B, plus whatever your storage provides | **none** |

Capability differences, said plainly:

- **Common to all three** (the engine's capabilities, not the on-ramp's): the whole `pasco`
  command set except `pasco diff`, which needs a git history — plus deploy by pasting the
  generated texts.
- **B loses automation and history.** There is no repo and no workflow, so nothing runs on a
  change and nothing versions the folder for you. It keeps every other capability.
- **C has the same capabilities as B.** The only difference is where the folder lives: the same
  `pasco init` scaffold is written at the path you give it, so the workspace sits in storage
  you already use. No account, no repo, no host.
- **A adds content and plumbing, not capability:** the full example, `CHANGELOG.md` /
  `CHECKLIST.md` wired for the workflow, the licence, and repo automation. `pasco init` stays
  **minimal by design** — the complete package lives in the template, and content parity
  between the on-ramps is explicitly not a goal (issue #200).
- **The cycle order is declared on every scaffolded surface** (#578): both generated READMEs,
  the generated `AGENTS.md` and `--help`'s cycle block state `edit → validate → build → check`
  in that order and say why (`check` compares the artifact against the SSOT, so it runs last),
  with `pasco status` named as the in-sync question. `init` writes no `package.json` scripts
  (#566 item 5) — the declaration, not a script, is the default path.
- **Discoverability today:** all three surfaces resolve for a stranger. A's (the satellite
  repo) is **public** (verified 2026-10-23: `gh repo view ChristianLuciani/profile-data-template
  --json visibility` → `PUBLIC`, HTTP 200), so `Use this template` is reachable — A still
  requires an account and a repo, as the table above says; B and C are reachable from the
  public npm package, with no repo access at all.
- **`pasco init` behavior does not change with this section** — what it scaffolds today *is*
  the local on-ramp.

```
profile-data/
├── README.md            # instructions: pick your on-ramp, install pasco, first build
├── facts/             # identity.yaml, positioning.yaml, bios.yaml, skills.yaml,
│                        # experience.yaml, projects.yaml, publications.yaml, keywords.yaml
├── profiles/            # generated outputs (committed: they ARE the deploy artifacts) +
│                        # <platform>/variants/ — chosen variant bodies (INPUT, #238)
├── posts/               # the STREAM: seeds + per-channel projections (#264, #267) — never
│                        # read as identity facts; not part of profile.schema.json; created by
│                        # `pasco post`, not by `pasco init`
├── CHANGELOG.md         # every change: date + which platforms need re-paste
├── CHECKLIST.md         # per-platform verification after pasting
└── .pascorc             # workspace path, defaults (D11, D12, D13, D14)
```

**Integration (Q4→D14):** the engine never copies or owns user data — it reads the workspace by
**configured path** (`.pascorc → workspace`). No symlink in the normal flow. A **symlink mount**
(`workspaces/<user>/` → external repo) is an advanced option so engine-CI can validate user data
without copying it. The engine only writes to the workspace when the user runs `pasco refine`
and picks a variant.

**Naming and nesting are printed, not guessed** (#566): `pasco init` prints the default home per
flavor — `profile-data-<handle>` (person) · `profile-data-<brand-slug>` (brand), the §9.1 family —
and, when the target sits inside an existing git repository, the two-line pointer setup
(`<repo>/.pascorc` = `{"workspace": "<subdir>"}`). **Decision (#566, item 4): `resolveWorkspace`
does NOT walk up from cwd to the nearest `.pascorc`** — the pointer file is the mechanism (the
minimal fix, already working: the pointer resolves relative to the file's directory); an upward
search would change D14's configured-path model, so it is explicitly not done. `init` prints the
pointer and never writes outside the scaffolded directory. **Decision (#566, item 5): `init`
writes no `package.json` scripts** — the command cycle is declared in the generated README,
AGENTS.md and `--help` instead.

Private by default (GitHub private repo or local git). Never part of the public product repo.

## 10. templates/ in the product repo — clarification

Two different "templates" (previous confusion):

- `templates/playbooks/` — per-platform **deploy playbooks** (copy-paste steps, verification) that the
  product ships; referenced by `manual` renderers.
- `templates/profile-data/` — **pointer** to the per-user workspace skeleton repo (§9). It is
  on-ramp A (template), not built-in; the local on-ramp B is `pasco init`.

## 11. i18n strategy

- **Repo docs/README/SPEC**: EN (open-source lingua franca). User-facing summaries may be ES/FR.
- **CLI output**: EN with `--lang` for generated texts.
- **The resolved language is announced, never silent** (#579): `pasco init` writes
  `.pascorc` `defaults.lang` (`en` unless `--lang <l>` is passed — a flag, never a
  shell-locale inference, which would change generated bytes invisibly) and prints
  the default it wrote together with the one-line override (`.pascorc`
  `defaults.lang` or `--lang`); every lang-taking command (`entity`, `build`,
  `preview`) prints the resolved language in its output header, the emitted entity
  JSON-LD carries `inLanguage` matching it (§7.2), and `pasco doctor` reports the
  workspace's default lang.
- **Project page**: the landing is EN with a Spanish mirror at `/es/` (decision #280-B, issue #308) —
  reciprocal `hreflang` (`en` · `es` · `x-default`) and the same alternates in `sitemap.xml`. The
  mirror carries **no version claim**: the release claim lives on the EN landing and in the projected
  docs, and repeating it on a second page is a second place to forget every release
  (`scripts/site-check/version-check.mjs` enforces the claim-free surface for the two canonical claim
  forms — the `@<pkg>@<version>` string and JSON-LD `softwareVersion` — not for free prose). Docs stay
  EN except `docs/ROADMAP.md`, the declared Spanish document (`lang: "es"` in
  `scripts/site-docs/site-config.mjs`); a full ES corpus would need its own parity gate and is not shipped.
- **Content**: every text field is `{ lang: value }`; EN required (recruiters), ES native, FR optional.
- **Proper nouns are invariant**: organization/institution names (`org`, `institution`), venue names
  and people names are **never a langMap** — they are plain strings, identical in every language.
  Only descriptive text (role, degree, field, statement, bios, highlights) is localizable.
  Rationale: a name is a fact (D4) — translating it changes the fact and breaks GEO consistency (D7).
- **Per-platform language policy**: e.g. Upwork overview EN-first (international clients), LinkedIn
  per-target-market; the skill for each platform documents the language policy.
- **Validation**: a schema rule requires at least one `lang` per text block; `pasco validate` enforces.

## 12. Roadmap

1. **M1 (now)**: spec + profile-data template (done) + schema v1 ✅ (`schema/profile.schema.json`) + core (validate/drift/geo) + CLI skeleton ✅.
2. **M2**: renderer `github-readme` + CI + dogfood (Christian's real GitHub README) — detailed in §15.
3. **M3**: SOTA research per platform (GitHub→LinkedIn→Upwork→X→ResearchGate→Substack) → skills v1 + `pasco refine`.
4. **M4 (presence surfaces — profile bodies)**: renderers linkedin/upwork/x/researchgate/substack + playbooks + `pasco check` + checks.yaml per skill + per-entry deploy ledger (D18 — `deployments` + `pasco status`: deploy state becomes data, CHECKLIST becomes a generated view) + profile-completeness checklist and `%` (§20, issue #102 — `completeness()` in core, `pasco status --completeness`, the `github-readme` progress line).
5. **M5 (presence consumption — web renderer)**: web renderer (cv-cluciani consumes generated profiles), template release, CONTRIBUTING. **Scope boundary:** M5 is a **consumption** renderer — it renders profiles that already live in a workspace (§9); it is **not** a hosted onboarding. The hosted on-ramp stays a **v1 non-goal** with an explicit reopening trigger (§2, issue #122). The private GUI product `profile-ui` (§9.1, 2026-11-11) is an *editing* (SoR) surface over the engine's frozen contracts — it is not M5 and does not fire the §2 trigger.
6. **M6 (brand flavor)**: schema v1.1 brand additions (§17) + `pasco init --flavor brand` + renderer `github-org` + handle-matrix checks + `skills/github-org/` + dogfood `profile-data-topia` (private).
7. **M7 (evidence core)**: schema v1.4 — `credentials[]`/`artifacts[]` + cross-refs (§18) · `pasco check`: `credential-expiry`, registry live-links, `no-private-in-public-output` · JSON-LD `hasCredential` · compact registry section in `github-readme` · template: `media/` scaffold + `docs/evidence-packs.md` + power-user symlink/stow doc (issue #48).
8. **M8 (media pipeline)**: full `assets/` renderer-output definition (byte-stable, checksummed bundling — Q9 resolved as D19: one `assets/` dir per platform output) · deploy playbooks publish media to the public surface · git-lfs guidance · portfolio-site consumption lands **with M5** (the web renderer does not exist yet — engine-side contract ships first).
9. **M9 (training-time corpus presence — deferred, Q10)**: outputs are designed not only for inference-time citation (GEO, layer 2) but — for owners who explicitly consent — for entry into future model training corpora (layer 3). Inputs + documented levers: `docs/research/03-training-time-visibility.md` (sourced + dated). Floor regardless of the Q10 resolution — **private-first default**: `robots.txt` on published surfaces **blocks** AI-training crawlers (CCBot / vendor AI crawlers) and user data ships **without** an open license; entering corpora or open-licensing data requires the profile owner's explicit opt-in (consent field — schema work deferred with Q10). The operator's own profiles may opt in: that consent is theirs to give. The floor has an artifact as of
2026-10-27: `pasco export ai-policy` (§7.3, issue #290) generates `robots.txt` + `llms.txt` +
`AI-POLICY.md` from the `ai:` block of the platform registry, and refuses a UA list that is unsourced or
older than 180 days. As of 2026-11-05 a consumer can also verify a **committed** file against that same
registry: `pasco export ai-policy --check --file <robots.txt>` compares its agent↔group map, so a gate
without the workspace catches the two lists swapped — a structurally valid file that states the opposite
policy — instead of keeping a second copy of the classification (#477). Decision (Q10): a `huggingface-dataset` renderer/exporter vs contributing to existing open datasets vs both — decided when the M3 platform SOTA research closes.
10. **M10 (fact selection, D22/§21 — issue #235)**: `.pascorc` → `selection.views` + `selectFacts()` in core + `build --view` + `status --selection` + the five selection findings; Phase 1 is **schema-free** (selection by §19.2 key, and `artifacts[].tags` finally read as §18.9 declared). Phase 2 adds optional `tags[]` to six entry blocks (not `skills`); **Phase 3** (several views per platform, `profiles/<view>/`) needs a D19 amendment and stays out of scope until asked for.
11. **Answer-engine surface (schema v1.10 — issues #288 → #289 → #287)**: `identity.definition` + `faq[]` (the citable facts, #288) · the `structuredData()` projection **of `definition`/`faq[]`** ✅ shipped (#316: `description` from `definition` + a separate `FAQPage` JSON-LD node, only when the fields exist) · geoCheck v2 citability codes (#289 — ✅ shipped, freshness INFO, honest name-collision) · `pasco entity --json/--jsonld` (#287 — ✅ shipped, §7.2), the entity projection for surfaces the engine does not render: it emits `structuredData()`'s own output, never a second assembler — and since #360 its `--jsonld` carries the `FAQPage` block (plus `faqJsonLd` in `--json`), leaving the published-page embedding to M5 (`surface.kind`, D23).
12. **M11 (presence audit — issue #283)**: `pasco audit --json` (§7.1) — the offline findings projection (three fixed classes, exit 1 on FAIL) over `load`/schema, `reconciledDrift`, `geoCheck`'s `faq-coverage` premise, the completeness `evidence` premise and the `fact-present` rule; `fact-present` executes in `pasco check` and compares the artifact `pasco build` last wrote against the SSOT render symmetrically. Scoring/prioritisation/branding stay in the consuming layer; the presence unit itself is **D23 (§5, §22, #262)** — every surface carries a `kind`, `releases[]` is the event, and `pasco presence` / `pasco release plan` derive the fan-out from the §19 ledger.
13. **M12 (egress authorization — D28, issue #503)**: publishing and exporting are **authorized acts**, not file edits. D27 (#502) makes private the default and the export public; this milestone adds the gate: detect `private → public` and `--all` at egress, require a receipt over the exact manifest (S503a: the manifest digest echoed by `--confirm`; S503b: the signature — hardware key/WebAuthn with user presence, 2FA fallback), append the disclosure to an audit log, and keep agents read-only and keyless. `--all` is a break-glass path, never the default. The **vault at-rest is not an engine deliverable**: recommend/evaluate an existing OSS layer (e.g. SOPS+age, git-crypt, Cryptomator) and contribute upstream only for a real gap. `curate` (#501) remains the separate “what is disclosed” axis: its contract is ratified as **D29** (a named, expiring, additive bundle over the record, ledgered in `facts/curations.yaml`, with no reader of its own, §7.12); the gate here decides *who authorizes* it, and an implementation of either is its own slice. Implementation is tracked by #503; the contract is D28. **S503a (shipped, §7.11):** the detection compares the public projection against the **last recorded egress** (`.pasco/egress/baseline.json`); that SUPERSEDES the “against the §19 ledger” wording this row carried before — the ledger stores the content hash of units that were DEPLOYED, so a private row has no record and cannot answer “what was public before”. The signed receipt over the same digest, the break-glass `--all` and the keyless agent are S503b; no signatures ship in S503a.

## 13. Resolved decisions (former open questions)

- **Q1 → D11 (RESOLVED):** refinement is **agnostic agent-driven** — works with any agent
  (AionUi, OpenHands, Claude Code, Cursor…). No closed CLI picker; the agent (running `pasco refine` or
  the platform skill) produces variants, the user picks, the chosen variant is committed.
- **Q2 → D12 (RESOLVED):** drift-check **warns on facts, fails on schema** — users may legitimately
  have different intents per platform; facts warn (visibility), schema violations fail (integrity).
- **Q3 → D13 (RESOLVED):** model-agnostic by default — uses the executing agent's model. A dedicated
  model router is optional infrastructure a user may bring, never a dependency or the default path:
  revisit only if routing becomes something every user can run without extra setup.
- **Q4 → D14 (RESOLVED):** **separate workspace** `profile-data` (a folder; a repo is the
  recommended home, not a requirement — §9, amended by #200); integration by **configured path**
  (`.pascorc → workspace`), no symlink in the normal flow; symlink mount only as engine-CI option.
- **Q9 → D19 (RESOLVED, M8):** the deploy bundle is **one `assets/` dir per platform output**
  (`profiles/<platform>/assets/`), not a shared content-addressed store. The
  `profiles/<platform>/variants/` subtree is the exception: it is the chosen-variant
  INPUT (#238), preserved by build, never generated. Deploy surfaces are
  separate repos (D9/D14) — a shared store has no home; each renderer output is self-contained
  (README + its assets travel and verify together); targets are human-reviewable in deploy diffs
  (`assets/<id>/<basename>`); `assets/manifest.json` records the compile-time sha256 per asset.
- **Q11 → D22 (RESOLVED, 2026-10-19, issue #235):** **fact selection per rendered profile** — the
  operator ratified **subset-only** with a mandatory **warn on every omission** (G1, as amended);
  G2–G6 at their recommended values: policy in `.pascorc`, vocabulary `views`, Phase-2 tags on six
  entry blocks, Phase 3 deferred, unknown key/view = error. Contract: §21. Trace: the issue comment.

## 14. Open questions (remaining)

- Q5 (**resolved 2026-11-05, #481**): Substack adds a *content* surface (newsletter) beyond
  profile fields. The `newsletter` block is **flavor-neutral** — a person workspace may declare
  it; the person-flavor *issue* surface is the `pasco post` long-form path (#266), not a schema
  block. Brand still adds the org variant and the handle/press/audiences blocks (§17.1).
- Q6: CI-as-a-service for user workspaces (symlink mount) — worth it in v1 or later?
- Q7 (**idea, not a decision**): `profile-me` — a command/skill/experience layer that APPLIES the
  engine to the user's `profile-data` to produce results (today: `pasco build`/`pasco refine`);
  productized as a single user-facing flow. Name reserved in the profile-* family.
- Q10 (**idea, decision deferred**): training-time corpus presence — publish compiled profiles as an
  open Hugging Face dataset (renderer/exporter) vs contribute to existing open datasets vs both.
  Levers + evidence: `docs/research/03-training-time-visibility.md`; decide when the M3 platform
  SOTA research closes. **Consent-first**: any corpus publication or open-license grant is an
  explicit owner opt-in (private-first default — M9 floor).

(Q10 — training-time corpus presence — OPEN, deferred post-M3; the §12 M9 private-first floor
applies regardless of the resolution.)


(Q9 — deploy-bundle format — RESOLVED as D19, §13: one `assets/` dir per platform output.)

## 15. M2 — `github-readme` renderer (detail)

M2 delivers the **first deterministic, deployable artifact** of the engine: the GitHub profile
README, rendered from the SSOT and deployable via git (D9 — `deploySpec: 'git'`). It is also the
dogfood: Christian's real profile README (`ChristianLuciani/ChristianLuciani`) becomes generated
output, not hand-maintained prose.

### 15.1 Goals

1. A deterministic renderer `github-readme` — `compile()` slice → `README.md` (plus optional
   `assets/`), pure function of the workspace (same input → same bytes, byte-stable).
2. Deploy via git: renderer writes `profiles/github-readme/README.md`; a script/CI copies it to the
   profile repo and commits (deploy = git push; the maintainer merges).
3. GEO by construction: `schema.org/Person` JSON-LD embedded (LD+JSON), canonical links as
   `sameAs` (SPEC §8/geoCheck structured-data readiness), facts verbatim from the SSOT.
4. Dogfood acceptance: Christian's real workspace (private `profile-data`) renders a README
   that contains every fact from the CV SSOT with zero drift warnings.

### 15.2 Interface (deep module)

```ts
interface Renderer {
  id: 'github-readme';
  render(p: PlatformProfile, opts?: { lang?: Lang; assets?: readonly MediaAsset[] }): { text: string; assets?: string[] };
  deploySpec: 'git';               // D9: output lands in a git-tracked file
}
```

`render()` is a **pure function**: no network, no AI, no randomness. It consumes the
`PlatformProfile` slice produced by `compile()` (SPEC §7) — facts pass through untouched
**except the four migration blocks the slice carries** (`experience`, `projects`,
`credentials`, `artifacts`, filtered by `isPublicEntry()` per D27); texts are the
platform+lang slice. `achievements` carries the field too (it is required there) but the
slice does not expose it, so this paragraph never counts it — the five-block set is the
§19 address filter's, not the renderer's (§18.5).
`PlatformProfile` accepts hand-built slices (its type doc declares the seam), so a
renderer that emits one of those blocks re-applies `isPublicEntry()` where it emits —
a second line, never a second rule: `github-readme` guards `projects`, `credentials`
and `artifacts` (§18.5).

**The `assets?: string[]` slot (M8/D19).** The renderer declares the deploy-relative asset
targets its text references (`assets/<id>/<basename>` — `artifactAssetTarget`, the single
derivation). The build owns the I/O: it collects the media bundle (`collectMedia` — public
`path` locators only, sha256 + bytes recorded at compile), copies exactly the referenced
targets into `profiles/<platform>/assets/`, and writes `assets/manifest.json`. The renderer
receives the bundle via `opts.assets` and links ONLY bundled targets — absent → path locators
stay link-free (byte-identical to the pre-M8 output). Renderers never touch the filesystem
and never emit a workspace-internal path (D14). Markdown hrefs are percent-encoded
(spaces/parens break CommonMark destinations) and link text backslash-escapes `\`, `[`
and `]` — the backslash first, because it is the escape character and must survive the
round-trip (a raw bracket closes the label early); the manifest and the declared target
keep the raw filesystem-relative path.

### 15.3 Output spec (`README.md`)

Ordered, deterministic sections (all text from the SSOT; nothing invented by the renderer):

1. **Header**: name (H1) + platform headline (`headlines[]`, github-readme, lang) + canonical link
   badges (`identity.links` — ORCID, Zenodo, SSRN, scholar, … as shield.io badges).
2. **Statement**: `positioning.statement` (lang) — the one-line root.
3. **Featured projects** (top 6 — issue #257 reconciled the slice: the renderer cuts at 6, all if fewer;
   status-led — decision recorded 2026-10-21, `main@647c510`; measured on the dogfood corpus
   `profile-data@d9d2278` (2026-10-24): 10/10 carry `status`, none `archived` — the rank's tail is
   contract-declared and test-covered): the `status` RANK leads (`active` > `maintained` > `experimental` >
   `planning` > `archived`; absent ranks last — an un-graded project cannot outrank a graded one), the
   `skills[].platformWeights[github-readme]` weight is the tiebreak, the name closes in UTF-16 code-UNIT
   order (JS `a < b` — deterministic, ICU-free; not codepoint order on the astral edge; a localeCompare would
   be ICU-dependent — D19; since #305 the name-tied comparisons live in ONE home, core's `byteOrder`
   (every sort the engine writes with a comparator delegates there; the remaining sorts are JS's default,
   already UTF-16 code-unit order by the language): name, status, description (lang), links, evidence (verified claims).
   A view's `orderKeys` for `projects:` (#458) pins those entries FIRST, in declared
   order, before this comparator; the rest keep the status-led order. Ordering is
   narrative, so it lives in the view and never in the SSOT (§21.2).
4. **Publications** (citable): title, venue, year, DOI link. DOI-only entries (the GEO anchor).
5. **Skills** (ordered by weight; the name tie closes in core's `byteOrder` UTF-16 code-unit order, #305; a view's `orderKeys` for `skills:` pins its head first, #458):
   `name` + keywords, from the SSOT. No invented prose.
6. **Links**: `identity.email` first (a contact fact leads, channels follow — `- [Email](mailto:…)`),
   then **every** `identity.links` entry as the visible link list (humans want all channels), then
   the JSON-LD `Person` assembled by core (v1.6/§15.4: `@id` from the `role: identity` link,
   `sameAs` = the `role: realization` links + claimed handles — page-URLs-only, never the email;
   the email surfaces as the JSON-LD `email` property, v1.5/#71).
7. **Completeness** (issue #102): one deterministic line
   `Profile completeness: <pct>% — <satisfied>/<total>` from the report `compile()`
   attached to the slice — the renderer emits it verbatim and never recomputes it
   (§20; absent report → no line, byte-identical to the pre-#102 output).
8. **Footer**: generated marker `<!-- generated by profile-as-code pasco build github-readme -->` +
   fact-count (deterministic, for diff/CI assertions).

**Project publication truth is derived, never stored** (v1.12, issue #333). A project row may
name the work behind it (`projects[].artifactRefs` → `artifacts[].id`), and publication is then
computed from the registry: *a project is published ⟺ it has a ref to an artifact with
`visibility: public` AND `locator.url`*. There is no `published: true`, no `stage` enum and no
new `status` value — `status` is lifecycle activity (D11) while publication is a property of the
referenced artifact (§18.1/§18.5), and a stored flag would drift the moment the artifact moves
(§20.1's derived-never-stored rule). The engine stores the edge; the consumer derives the badge.

The `visibility: public` conjunct is **enforced, not merely observed**: §18.5 makes a ref to an
`unlisted`/`private` artifact fail `check`, so a row that is in development carries no ref (its
work is not yet publishable). The gate and the derivation agree, and the predicate stays total
for a consumer. **"Published" has two owners on purpose:** §19/§20.1 answer the *deploy* question
(is the published artifact the one the SSOT produces today?), this rule answers the *registry*
question (is there a public artifact behind this project?). Different axes, different owners —
neither is a score.

**Facts vs narrative (§21.8).** Every value the list above takes from the SSOT —
names, dates, roles, numbers, DOIs, URLs, publications — is a **fact** and is
identical on every surface. What the renderer composes *around* those facts — the
platform headline text it prints (a `headlines[]` row), the order the sections
take, the subset a view keeps, the variant body — is **narrative**: per surface,
deliberately different, never propagated "for consistency". §21.8 states the rule,
its homes per axis and the advisory check that makes a copied narrative visible.

### 15.4 Drift/GEO contract

- The renderer NEVER outputs a URL outside the **URL SSOT**: `identity.links` plus the proof
  layer's pointer fields — `credentials[].verifyUrl`, `artifacts[].locator.url`,
  `publications[].doi`, `press[].url` (the drift rule; extended by D17/§18.4) — plus the
  contact email's **output-only** `mailto:` href (v1.5/#71: a derived fact href emitted
  from `identity.email`, §15.2 — not a URL SSOT source; `sameAs` never carries it).
- **Link roles (v1.6 / #103).** `identity.links[]` items carry an optional `role`,
  because `schema.org` distinguishes what a link *is* from what it merely *indicates*:

  | `role` | maps to | authority | eligible for `@id` |
  |---|---|---|---|
  | `identity` | `schema.org:url` — "the page is in some sense 'his'" | strong | **yes** |
  | `realization` (**default**) | `schema.org:sameAs` — "indirectly indicates" | weak | no |
  | `aggregator` | `schema.org:mainEntityOfPage` — aggregates references | medium | no |

  `role` is a **translation layer** of this engine — never presented as standard
  vocabulary. **Scope note:** the `aggregator` →
  `mainEntityOfPage` mapping is *declarative only* in v1.6 — the role makes such a link
  ineligible for `@id` and excludes it from `sameAs`, but no renderer emits a
  `mainEntityOfPage` property yet (the web renderer, M5, is its consumer). Do not read the
  table as "this ships in the JSON-LD today".

  Absent `role` = `realization`, so **no workspace needs
  editing** to keep validating (additive). **It is NOT output-neutral**, and
  the honest accounting is three declared changes: (a) the `github-readme` JSON-LD gains
  `jobTitle`/`worksFor`, which the renderer never emitted although `geoCheck` computed them
  (the most-recent role: `start` descending in core's `byteOrder` order — dates are digits, so
  it is also locale-stable; #305);
  (b) both renderers' `sameAs` now excludes `role: identity`/`role: aggregator` links, and the
  shared `sameAs` builder adds claimed `socialHandles[].url` (a growth for person workspaces that
  declare handles); (c) `geoCheck` adds `geo/entity-id`, so a workspace declaring no
  `role: identity` loses up to 5 points — a *reported gap*, not a regression: it names an anchor
  that was never emitted.

- The JSON-LD `sameAs` set = the `role: realization` links (+ claimed handles) — **never** the
  `role: identity` or `role: aggregator` ones, whose membership in `sameAs` would blur the
  hierarchy the standard defines. The contact email (v1.5/#71) is **not** in `sameAs` — it maps
  to the `email` property (a `mailto:` URI is not a reference page); its only rendered form is
  the Links row.
- **Nationality (v1.13 / #334).** When `identity.nationality` is declared, the Person entity
  JSON-LD gains `nationality: { "@type": "Country", identifier: "<code>" }` — the alpha-2
  **code** is the fact, not a country name. Person-only by schema.org's model: the
  Organization (brand) branch never emits it. It is optional and sits outside both the
  `ready` gate and the completeness ratio, so a workspace without it emits and scores
  exactly as before.
- `@id` = the URL of the `role: identity` link. When several carry it, the **first one wins**
  (declaration order): the user marks which link is their entity, and the engine does not
  second-guess that with a hostname heuristic (an earlier draft ranked "own domain over social
  network" and was deleted — it meant carrying a second, hand-maintained platform list beside
  `PLATFORMS`, and making a product judgement inside a regex). When none does, `@id` is
  **omitted — but the JSON-LD is still emitted** for an entity with a name. Suppressing the
  block would strip structured data from every pre-v1.6 workspace (which declares no `role`),
  i.e. the feature would remove signal that already worked: the `@id` is the improvement, not
  a precondition for emitting the entity. `geoCheck` reports the missing anchor as
  `geo/entity-id`, naming the actual situation — a declared-but-ineligible aggregator/
  realization is reported as such, never as "nothing declared". **Note the two rules are not
  in tension:** "missing data is neutral" (§8) governs *fact* checks (a sparse profile is not
  penalized for what it does not claim); `geo/entity-id` is a *readiness* check, so it does
  score 0 when the anchor is absent — which is why upgrading costs up to 5 points (delta (c)).
- **Answer-engine surface (v1.10 / #288, consumer half #316).** `structuredData()` emits
  `description` from `identity.definition` — Person: only when declared (never invented),
  brand: `definition` wins over `mission` in the same emission slot (a definition-less brand
  keeps the v1.9 mission output byte-identical). It also assembles the separate
  `FAQPage` node (`StructuredDataReadiness.faqJsonLd`) iff root `faq[]` exists — never an
  empty FAQPage, and **no `@id`** (the engine never invents an anchor, the same rule the
  entity node follows; a fragment convention is not a declared decision). The node is a
  different schema.org `@type`, so it is never folded into `jsonLd`; a row's declared
  `faq[].source` travels as `Answer.citation` (the pointer stays with the answer it
  backs). Person `description` joins the `considered` list — **fixed denominator 8** —
  and is populated only when declared (the honest 7→8 delta, same class as the v1.6
  entity-id move: upgrading CAN move the number). **Consumer (#360):**
  `pasco entity --jsonld` emits the node as its own `<script>` block after the
  entity block, and `pasco entity --json` exposes it as `faqJsonLd` (§7.2).
  Renderers still embed `jsonLd` only: embedding the FAQPage in a *published
  page* remains the M5 web renderer's job (`surface.kind`, D23). External
  validation (Google Rich Results) runs over the emitted block as a **release
  step**, not a CI gate (#132: no network in CI).
- Entity assembly lives in **one** place: `core/src/structured-data.ts` — the single source for
  `@id`, `sameAs` and the entity fields, consumed by `geoCheck`, every renderer and
  `pasco entity` (§7.2). Renderers and the CLI never re-derive structured-data identity (the
  §18.9 `credentialLdEntries` precedent, applied).
- Facts (dates, DOIs, roles, counts) appear byte-identical to the SSOT — that is citability (§8).

### 15.5 CI + dogfood acceptance

- Engine CI: renderer unit tests (fixtures, byte-stable output) + a CI check that builds the README
  from the minimal fixture and diffs it.
- Dogfood: `profile-data` (private) → `pasco build github-readme` → PR to
  `ChristianLuciani/ChristianLuciani` (human merges). Drift check on the real workspace must
  report 0 fact-contradiction warnings.
- First-render acceptance: Christian reviews the generated README vs the CV site — every fact
  present in both surfaces, byte-consistent where overlapping.

### 15.6 v1.1 schema notes (RESOLVED — schema v1.1, 2026-08-16)

The v1 gaps are closed additively in `schema/profile.schema.json` v1.1 (semver minor —
every v1 workspace still validates):

- `publication.authors` + `publication.url` (preprints/abstracts without DOI are representable).
- `identity.handle` + `identity.timezone`.
- `experience.role` as langMap (bilingual titles) — v1 strings remain valid (`anyOf`);
  `experience.org` stays a plain string: **proper nouns (org, institution, venue) are
  invariant across languages** — never a langMap (names are not translated, §11).
- `experience.highlights` as string[] per lang (langMapList) — v1 separator-delimited
  strings remain valid (`anyOf`).
- Root `education[]` (formal education, `education.yaml`) and `languages[]`
  (`languages.yaml`) — v1 workspaces keep education inside `experience[]`.
  `education.institution` is a plain string (proper noun); `degree`/`field` are
  localizable descriptors (`anyOf` string|langMap).
- `patreon` added to the checks platform enum (consistency with the platform set).

Regenerate the Zod contract with `pnpm gen:zod` (packages/core — generated, never hand-written).

## 16. M3 — platform skills + `pasco refine` (detail)

M3 delivers the **communicative layer** (D4/D5): skills per platform that an executing
agent applies to the SSOT data to produce prose variants the user chooses. The deterministic
renderer (M2) stays as the ground-truth layer; the skill is the judgment layer.

### 16.1 Skill structure (per platform)

```
skills/<platform>/
├── SKILL.md            # frontmatter (model needed, projection) + communicative strategy
├── research/           # SOTA-<year>.md — dated, evidence-tagged sources
├── playbook.md         # deploy steps + post-deploy verification
└── checks.yaml         # machine-readable criteria for `pasco check` (rule catalog)
```

First platform: **`github-readme`** — the only 100% git/API-deployable surface.

### 16.2 Refine flow (D10/D11/D13 — agnostic agent-driven)

1. `pasco refine <platform> [--lang] [--variants N]` emits the agent task: the facts
   (compile slice) + a pointer to `skills/<platform>/SKILL.md`. The CLI never calls an
   LLM and never wires a model router (D13). The skills **ship inside the npm package**
   (`files: ["dist","skills"]`) and resolve from the package root; a repo checkout is
   only the second probe, so an install never depends on the engine repo (#253).
2. The executing agent (AionUi, OpenHands, Claude Code, Cursor, pi…) reads the skill
   and produces N variants in prose — the human picks one.
3. `pasco refine <platform> --choose <variantId>` records the choice in `facts/active.yaml`
   (the LIVE variant per platform, D11). The chosen body lives at
   `profiles/<platform>/variants/<variantId>.md` as a **complete platform artifact**
   (for github-readme, a full README). `pasco build` writes it verbatim as the
   platform artifact for that lang, records the variant in the build report, and
   falls back to the deterministic render with a warning when the file is missing,
   empty or for another lang (#238).
4. **Composing a variant body from the render (#458, #476).** The engine has **no
   composition model**: it offers the ordered render as the *base*, and composing
   the body — chrome, hidden JSON-LD, the editorial layer — is the job of the
   executing agent following `skills/<platform>/SKILL.md` (the same judgment layer
   steps 1–2 use). The mechanical sequence is:
   1. remove **that platform's entry** from `facts/active.yaml` — the file is one
      for all platforms, so never delete the file: the other platforms' entries stay
      untouched;
   2. `pasco build <platform> --view <name> --lang <l>` with the view whose
      `orderKeys` must reach the body, and take the rendered
      `profiles/<platform>/README.md` (or `<platform>.md` for a paste surface) as
      the base;
   3. compose the body from that base per the platform skill (chrome/JSON-LD are
      that layer's editorial decisions, not an engine-declared set) and write it to
      `profiles/<platform>/variants/<variantId>.md`;
   4. re-record the choice with `pasco refine <platform> --choose <variantId>
      --lang <l>` — the lang is part of the entry and must match step 1's, and
      `recordVariant` preserves the other platforms' entries.

   `build` then writes the body verbatim (§21.3 rule 11), and the resolved order
   travels with the render the body was composed from — the hand-ordering step
   disappears.

### 16.3 github-readme skill — strategy (summary)

- **Pattern**: OSS Maintainer / minimalist-senior (stewardship signal, not CV dump).
- **Structure**: header (name + one-liner + canonical badges) → hook (who + why, prose)
  → what I'm building NOW (2–3 projects with evidence) → stewardship evidence
  (upstream PRs, papers) → stack as signal (4–6 techs) → ONE CTA → visual footer.
- **Aesthetic**: dark-first, restraint (one stats widget max, no typing animations),
  `<details>` accordions for secondary material, centered header, no decorative emoji.
- **Integrity**: facts byte-identical to the SSOT; URLs only from `identity.links`;
  GEO anchors woven naturally (no stuffing).
- **Sources**: `skills/github-readme/research/SOTA-2026.md` (dated, evidence-tagged).

### 16.4 Dogfood acceptance (M3)

Christian's profile README becomes a **curated prose variant** (chosen by him) recorded
as active — the deterministic build stays as the verification snapshot. The generated
README no longer ships as the final page; the skill-produced variant does.

## 17. Brand flavor (`flavor: brand`) — M6 detail

D15 resolves Q8: `profile-brand` is not a separate product — it is the **brand flavor** of
this engine. First brand workspace: **Topia** (`profile-data-topia`, private; editorial
newsletter/press "de la distopía a la utopía", `@topiapress` on X/Bluesky, `topia.press`).
The brand tracks its handle matrix today by hand in docs — the exact drift problem the
engine solves (issue #25).

### 17.1 What changes vs the person flavor

1. **Schema (v1.1, additive — every v1 workspace still validates):**
   - `flavor: person | brand` at root (default `person`).
   - `identity` org variant: `orgName`, `logo`, `brandVoice` (tone matrix), `mission`,
     `tagline`, `established` — all optional; person-only fields (`experience`,
     `publications`…) stay optional and map naturally (essays/issues, not CV items).
   - Publication blocks — **not** a flavor difference (#481): `newsletter`
     (Substack/Ghost) and `podcast` (Spotify/RSS) — any flavor may declare them;
     a person writing a newsletter does not need `flavor: brand`.
   - Brand blocks: `socialHandles` (platform → handle + `status: claimed|pending`),
     `press` (media mentions), `audiences` (reader profile, not recruiter).
   - Proof layer (v1.4, D17/§18) applies to brands verbatim: `credentials[]` (ISO
     certifications, awards, patents) and `artifacts[]` (logo kits, product galleries) —
     `schema.org/hasCredential` is defined for `Organization` as well as `Person`.
   - Checks catalog gains `handle-claimed` and `handle-consistent`.
2. **GEO:** brand workspaces emit `schema.org/Organization` JSON-LD with
   `sameAs` = the `role: realization` links + claimed `socialHandles[].url` (v1.6/§15.4; before
   v1.6 this was every `identity.links` entry); `logo`/`foundingDate`/
   `slogan`/`description` map to `identity.logo`/`established`/`tagline`/`mission`; the
   contact email (v1.5/#71) maps to `identity.email` → Organization `email` (same as
   Person — parity).
3. **CLI:** `pasco init --flavor brand` scaffolds the brand skeleton; `pasco check` runs the
   handle-matrix rules (offline, deterministic); `pasco build github-org` renders the org
   README (deploySpec `git`). The scaffold's comments name the fields a brand actually needs
   — `identity.definition` (≤ 160, EN required, with the why), `identity.email` (a field,
   never a `mailto:` row in `links[]`), `identity.location`, `links[].role`
   (`identity|realization|aggregator`), `positioning.geo.semanticAssociations` (3-5) and
   `faq[]` (3-20) — each as a commented example with its limit or enum inline (#567).
   Generated comments carry no internal decision numbers or issue IDs (#580). The scaffold
   also names the **narrative roots** — `bios[]` (short|medium|long per platform+lang),
   `headlines[]` (per platform+lang), `positioning.statement`, `faq[]` — because a brand
   that stops at facts has a profile it cannot publish (#583), and `pasco build`'s zero-text
   line names the consequence and the field to declare, per targeted paste channel and lang (info, never a failure,
   D12).
4. **Skills:** `skills/github-org/` — brand voice ≠ personal voice, handle-consistency
   checks, trademark/impersonation considerations (e.g. `topia.com` is an unrelated live
   company; the brand always signs as "Topia Press").

### 17.2 Multi-workspace by design

`.pascorc → workspace` (D14) already gives each identity its own repo: a brand workspace
lives in its own private repo (`profile-data-topia`), scaffolded with
`pasco init --flavor brand`, and is never mixed with the personal workspace. The engine
is agnostic — flavor is just data.

### 17.3 Dogfood acceptance (Topia)

First brand workspace = Topia (private), seeded from the operator's brand-handles matrix
(availability sweep verified 2026-08-18). Acceptance: `pasco validate` reports **zero drift
warnings** on the handle matrix, `pasco build github-org` renders the org README with every
claimed surface, and `pasco check` confirms `handle-claimed`/`handle-consistent` across the
matrix.

## 18. Evidence registry — credentials & artifacts (M7/M8 detail)

Profiles are believed when they are proven. D17 adds the **proof layer** (issue #48): a
pointer-first registry of typed entries living in the workspace (SSOT), consumed by
renderers under a fixed capability matrix. Design rule: **the workspace declares pointers;
the engine never owns the binaries** — D14 applied to media.

### 18.1 Concept: claim ≠ credential ≠ artifact (naming discipline)

The word **evidence stays claims-only** (§9.1 single-source naming):
`projects[].evidence[]` is a textual assertion + source URL (unchanged). The new blocks
are never called "evidence":

| Concept | Block | What it is | Example |
|---|---|---|---|
| Claim | `projects[].evidence[]` (existing) | textual assertion + source | "raised $2M seed" → TechCrunch link |
| Credential | `credentials[]` (new) | third-party attestation | AWS certificate, university degree, award, patent |
| Artifact | `artifacts[]` (new) | a work or media item | portfolio, photo gallery, showreel, dataset |

Canonical blocks keep their domains — **no duplication**: `publications[]` (papers, DOI),
`press[]` (D15) and `projects[]` are NOT registry kinds; they reference registry ids
(`artifactRefs`). The registry is the home of what had none. The third site is `projects[]`
(v1.12, issue #333): a project row names the work behind it, which is what lets a consumer
derive published-vs-in-development from `artifacts[]` (§15.3) instead of storing a flag.

### 18.2 Schema (additive, v1.4)

Root additions — both optional, `additionalProperties: false` preserved, Zod regenerated
(D3). Illustrative sketch:

```yaml
credentials:
  - id: cert-aws-ml                    # referenced by evidence items / renderers
    kind: certificate                  # certificate | title | award | patent
    title: "AWS Certified ML - Specialty"   # proper noun → plain string, invariant (§11)
    issuer: "Amazon Web Services"      # invariant (§11)
    credentialId: "ML-S-1234"          # optional
    verifyUrl: "https://aws.amazon.com/verification?..."   # THE verification pointer
    verifyMode: direct                 # optional, D32: direct | lookup | request (absent = direct)
    issued: 2024-05-01                 # YYYY-MM-DD; month precision allowed (§6 date)
    expires: 2027-05-01                # optional → `credential-expiry` check warns when past
    visibility: public                 # public | unlisted | private (§18.5)

artifacts:
  - id: reel-2025
    kind: showreel                    # portfolio | gallery | showreel | dataset | document | code
    title: "Reel 2025"                 # proper noun → invariant
    description: { en: "…", es: "…" }  # langMap, EN required (§11)
    locator: { url: "https://vimeo.com/…" }   # §18.3
    checksum: "sha256:…"              # immutable artifacts only (§18.6)
    license: "CC-BY-4.0"              # optional — third-party media usage rights
    tags: [film]                       # multi-area selection (§18.9)
    visibility: public
```

`visibility` is explicit in this example because D27 makes publication opt-in:
an entry without the field is `private`; these sample rows are public on purpose.

Cross-refs (additive, all optional): `evidenceItem` gains `credentialId`/`artifactId`;
`publications[]` and `press[]` gain `artifactRefs: [id]` (v1.4); `projects[]` gains
`artifactRefs: [id]` (v1.12, issue #333). Every site resolves against the same registry:
a dangling id fails `load()` and a non-public target fails `check` (§18.5).

### 18.3 Locators — the capability matrix

`locator` is `{ url }` or `{ path }`. Engine actions are **fixed per locator type** — this
is what protects byte-stability (§15.1) and the URL SSOT (§15.4/§18.4):

| Locator | Emit in render | Copy to renderer `assets/` | Verify |
|---|---|---|---|
| `url` (remote) | yes — URL verbatim if in the URL SSOT | n/a | live-link check (`pasco check`, M3/M4) |
| `path` in-workspace | never an absolute/raw URL; a **bundled** path locator links its deploy-relative target `assets/<id>/<basename>` (resolves on the public deploy surface, M8/D19); unbundled → no link (§15.2) | yes — sha256 recorded at compile, byte-stable | `media-missing-workspace` (error), declared-checksum verify |
| `path` external (`PASCO_EVIDENCE_ROOT`) | never an absolute URL | local-only — bundles when the file is on the machine; CI-degradable without a checksummed mirror (§18.3 note below) | existence + checksum (local, warn-class) |

Media in a public render travels through the renderer `assets/` output to the deploy
surface (§18.6) — never a private raw URL. A deploy-relative `assets/…` link is NOT a
private-repo URL: it resolves only after the deploy playbook commits the platform output
to the public surface.

### 18.4 URL SSOT (extends the drift rule, §15.4)

**Emitted URLs ⊆ `identity.links` ∪ `credentials[].verifyUrl` ∪ `artifacts[].locator.url`
∪ `publications[].doi` ∪ `press[].url`.** Registry URLs are SSOT members: they feed
badges and structured data verbatim; the renderer never invents or reformats them.

Membership is about WHERE a URL lives, never about what it proves. `verifyUrl` (the
`direct` mode, D32) is the credential's own proof and is emitted as such; a
`lookup`/`request` pointer is still an SSOT member — the `live-link` requirement
(§18.8, M3/M4) still binds it — but it is not emitted, because a consultation
channel is not the title's record.

Said plainly, because the distinction is load-bearing: **no offline check reads a
`verifyUrl` today, in any mode.** `pasco check` executes no network rule (§18.8
`live-link`, M3/M4, unshipped). So D32 withholds an assertion; it does not add
verification, and a workspace that switches a row to `lookup`/`request` does not
lose a check it had.

### 18.5 Visibility & privacy

`visibility: public | unlisted | private` on every entry block that carries it
(`credentials`, `artifacts`, `projects`, `experience`, `achievements`). **The
default is `private` (D27, #498; shipped in schema v2.0): an
absent field on an entry is private, not public.** Renderers, JSON-LD and the default export emit only
`public`; `unlisted` is an explicit state shared on request (no renderer emits
it), and `private` never leaves the workspace. `identity`, `bios` and `headlines`
carry no visibility field and remain public — a profile with no public entries
publishes that text but no facts.

`pasco check` rule `no-private-in-public-output` fails the build on a leak — it
covers every reference site (evidence claims, `publications[].artifactRefs`,
`press[].artifactRefs`, `projects[].artifactRefs`, and the `achievements[]`
dedicated fields plus `refs[]`), so adding a site cannot silently bypass it. A
public entry that points at a `private`/`unlisted` target is the same leak and
fails. Rationale: credentials carry PII (full legal name, IDs) — not every proof is
for the open web.

**Migration (schema v2.0).** A workspace written under the old rule (`absent =
public`) must run `pasco migrate` once: it writes `visibility: public` on every
entry that lacks the field, preserving today's output, and is idempotent. New
workspaces and new entries are private unless they declare `public`; `pasco
doctor --contract-delta` reports any entry still missing the field, and the
`.pascorc` floor decides the advice (§7.6): an absent or `< 2.0` floor is
legacy, while a `>= 2.0` floor means the absent field is the intentional private
default and `pasco migrate` refuses to rewrite it. `unlisted` is
not a publication state: it is never emitted, and manual sharing is `curate`
(D27/#501), not a renderer.

**Where the filter lives (§498/S4c).** One rule, four call sites, because the
consumers do not all pass through `compile()`: `compile()` drops the four
visibility blocks before a renderer sees the slice (and re-counts a view's
`selected` on what the artifact emits); `structuredData()` filters the blocks it
reads itself (`experience` → the `jobTitle`/`worksFor` pair of the one
`currentRole()` pick, `credentials` → `hasCredential`), because `pasco entity
--jsonld` calls it directly; `publicProjection()` (§7.5) does the same for
`export profile`, `audit --public` and dual completeness — and its §19 address
filter (`notPublishableKeys`) reads the FIVE blocks that carry the field, the
four migration blocks **plus `achievements`**, so a `releases[]`/`deployments`
record that addresses a private unit is dropped even though `achievements` is
never migrated; and `pasco post` reads that same projection before resolving a
`{{fact:<pointer>}}`, whose grammar
walks the profile by path and would otherwise read any block the filter missed.
That pointer addresses the **filtered** array: removed rows are compacted, so an
index written against the SSOT can address a different public row — or dangle —
after a removal. The stable selector is the `block[id]` form (`resolveFact`
resolves an id selector when the row declares one). The fixture's pointers are
written against the WORKSPACE on purpose: the test asserts they stop resolving.
`github-readme` re-guards `projects`/`credentials`/`artifacts` at the seam
(§15.3). The proof is per SURFACE, not per helper:
`packages/cli/tests/visibility-leak.test.ts` renders every registered renderer
(nine, over the 49-platform set), the JSON-LD,
`entity`, `export profile` (default vs `--all` as the positive control), the
projection, `preview`, `audit --public` and the post pointers over one fixture in
which every non-public unit carries a marker from a declared scan set — the
`PRIVATE-`/`UNLISTED-`/`ABSENT-` text, the row ids, the private unit's ledger key
and the two values with no room for a prefix
(`packages/core/tests/fixtures/leak-matrix/`).

### 18.6 Media transport (M8)

- **Optional `media/` folder** in the workspace (template scaffolds it empty + rules):
  per-domain subfolders (`certificates/`, `photos/`, `press/`). For the small and
  versionable; size guidance: warn > 50 MB, GitHub hard limit 100 MB → git-lfs or
  external hosting + `url` locator.
- **Private workspace ⇒ no hot-linking**: the pipeline is workspace `media/` → renderer
  `assets/` output (checksummed at compile — this defines the `assets?: string[]` slot
  of the renderer interface, §15.2) → deploy playbook copies to the public surface.
  Same pattern as `profiles/`: generated outputs, committed to the deploy repo.
- **Bundle contract (D19, Q9 resolved)**: one `assets/` dir per platform output. Targets
  are `assets/<id>/<basename>` (per-artifact dirs — ids are core-checked unique, so
  targets are collision-free and reviewable). `collectMedia(profile, workspace)` is the
  single bundler: public `path`-locator artifacts only, sha256 + bytes computed and
  verified against a declared `checksum` (mismatch = error), deterministic order (sorted
  by id). The build rebuilds `assets/` clean each run — the output dir stays a pure
  function of the workspace (§15.1). `assets/manifest.json` records what was bundled
  (version, platform, lang, per-asset id/target/sha256/bytes/origin) — the compile-time
  checksum record, byte-stable.
- **Locator resolution**: a `media/…` path is workspace-relative (the SSOT; missing or
  unsafe file = error — `pasco check` fails); any other path resolves under
  `PASCO_EVIDENCE_ROOT` (env) or the **gitignored** `.pasco/local.toml` override —
  per-machine state, never committed (the D14 lesson applied to config). Resolved paths
  must stay inside their base (containment guard — error). External missing root/file =
  warn (local-only, CI-degradable). Engine-side detail: `docs/media-pipeline.md`.
- **Deploy playbook (media)**: `pasco build github-readme` writes `README.md` + `assets/`
  under `profiles/github-readme/`; the deploy repo commit includes BOTH — post-deploy
  verification confirms the assets resolve on the public surface (same playbook as
  profiles/, one extra step: `git lfs` files are pointer-checked, see git-lfs guidance).

### 18.7 Symlink / stow — power-user convenience, not the mechanism

Git stores a symlink as its target text: absolute external targets break on CI and fresh
clones. Stowing an external media dir into `media/` is allowed as a local convenience,
documented with this tradeoff. It is never the canonical mechanism (D14 demoted symlink
mounts for the workspace; the same stance holds for media). `pasco check` WARNs when
a locator resolves through a symlink outside the workspace without a checksum
(`media-symlink-external` — the media rules live with the §18.8 check execution,
not `pasco validate`).

### 18.8 Checks (M7)

`pasco check` additions — offline, deterministic given the machine date (credential-expiry is a time-keyed warn — reproducible per-day, not across days), skill-declared (`checks[]` rule
strings; no schema change):
- `credential-expiry` — `expires` in the past → warn.
- `verify-url-document-host` — `verifyUrl` points at a document host (`drive.google.com`,
  `docs.google.com`, `dropbox.com`, `1drv.ms`, `wetransfer.com`, `mega.nz`) while the row
  declares — or defaults to — `verifyMode: direct` (D32): a file is `artifacts[]`, a
  channel is `lookup`/`request` → warn, static list, offline.
- `live-link` — registry URLs join the existing live-link checks (§3, M3/M4).
  **Unshipped**: `pasco check` executes no network rule today, so no `verifyUrl` is
  resolved in any `verifyMode`; the requirement is stated so that the check, when it
  lands, covers all three modes — including a pointer D32 withholds from the output.
- `no-private-in-public-output` — §18.5.
- **Media transport (M8/§18.6, executed by `collectMedia`)**: `media-missing-workspace`
  (error — in-workspace file absent) · `media-path-unsafe` (error — resolved path escapes
  workspace/evidence root) · `media-checksum-mismatch` (error — declared sha256 ≠ bytes) ·
  `media-external-missing` (warn — no evidence root or file on this machine) ·
  `media-symlink-external` (warn — workspace symlink escaping the workspace without a
  declared checksum, §18.7) · `media-oversize` (warn — > 50 MB, §18.6) ·
  `media-unbundled-no-id` (warn — path-locator artifact without id cannot get a stable
  target).

### 18.9 GEO & multi-area

- JSON-LD: `Person.hasCredential` → `EducationalOccupationalCredential` (`issuer`,
  `validFrom`/`validThrough` from `issued`/`expires`). `url` travels only for
  `verifyMode: direct` (absent included) — `lookup`/`request` emit no `url` (D32), which is
  what keeps the structured data from asserting a channel as the record. Term status: schema.org "new"
  area, adoption-feedback stage — dated source in the platform skill research ([WEB]
  schema.org V30.0, fetched 2026-09-08). Brand flavor: `hasCredential` applies to
  `Organization` too (§17.1) — ISO certifications, awards.
- Artifacts surface as structured links per platform (`CreativeWork`, `ImageGallery`,
  `VideoObject`, `Dataset`) — emitted by the renderer from SSOT fields, curated by the
  platform skill (D5).
- **Multi-area** (one person, several fields — the operator's case): `tags[]` on
  artifacts; a **view** selects by platform + lang + tags — contract in §21 (D22).
  One workspace, many areas; separate identities remain separate workspaces (D15).

### 18.10 Domain packs — knowledge, not engine code

The template ships `docs/evidence-packs.md`: per-domain checklists of what proof looks
like — designer (portfolio cases, shots), filmmaker (showreel, filmography, festival
laurels, press), scientist (DOI, ORCID, datasets, talks), engineer (repos, demos,
certs) — each mapped to registry kinds and their expected metadata. Per-platform
rendering guidance lives in `skills/<platform>/` (D5). **The engine learns no domains**
(AGENTS.md rule 7).

### 18.11 Milestones

- **M7 (evidence core)**: schema v1.4 (§18.2) + cross-refs · `pasco validate/check`
  (§18.8) · JSON-LD `hasCredential` · compact registry section in `github-readme` ·
  template `media/` scaffold + `docs/evidence-packs.md` + symlink/stow doc · dogfood:
  a workspace renders one credential + one artifact with zero drift warnings.
- **M8 (media pipeline)**: full `assets/` renderer-output definition (byte-stable,
  checksummed bundling — Q9 resolved as D19, §13: one `assets/` dir per platform output,
  `assets/<id>/<basename>` targets + `assets/manifest.json`) · deploy playbooks publish
  media · git-lfs guidance · portfolio-site consumption **with M5** (deferred — the web
  renderer does not exist yet; the §15.2/§18.6 contract above is its consumption seam).
## 19. D18 — per-entry deploy-status ledger (detail)

Raised by issue #37 while writing the user guide (`docs/USER-GUIDE.md`): the deploy loop
tracks status at **platform granularity** only — `active` (D11) records the chosen
*variant*, `pasco diff` reports changed *files* since the last release, and
`CHANGELOG.md` + `CHECKLIST.md` are hand-maintained prose. Nothing answers the operator's
actual question (2026-09-07):

> For **each piece of data**: is this mine (vs template)? Is it published or not yet?
> In which profile is it published and in sync — and which ones are out of date?

D18 makes deploy state **data** (schema-additive, v1.3) with a single owner — `pasco` —
instead of hand-maintained prose the operator must remember to update.

### 19.1 The ledger (`deployments`)

New optional root property in `facts/deployments.yaml` (file name = root property, §6):

```yaml
deployments:
  <ledgerKey>:
    <surface>:
      deployedAt: 2026-09-08T10:00:00Z   # ISO 8601 — when the deploy was confirmed
      contentHash: <sha256-hex>          # hash of the trackable unit AT deploy time
      source: manual | git | api        # how it landed (paste confirm vs deploy script)
      certification:                     # v1.10 ADDITIVE (§19.5) — absent = attested
        state: verified | attested | unverifiable | out-of-band-drift
        reason: <string>                 # required for unverifiable / out-of-band-drift
        artifactHash: <sha256-hex>       # v1.10 — THE ANCHOR: artifact digest at confirm time
        method: fetch                    # only when a live check ran (v1: fetch)
        fetchedAt: 2026-10-12T10:00:00Z  # only when a live check ran
        liveHash: <sha256-hex>           # only when a live check produced a digest
        evidenceUrl: <url>               # only when a live check ran — what was fetched
```

- **ledgerKey** — stable, prefixed identity of a *trackable unit* (§19.2).
- **surface** — a platform slug from the ONE enum (D16); schema-validated via
  `propertyNames`.
- **contentHash** — SHA-256 over a canonical serialization (sorted keys) of the **parsed**
  unit — YAML formatting and comments don't affect it, so cosmetic edits never go stale.
  Ledger metadata (`id`, `origin`) is **stripped before hashing**: it is provenance/identity,
  not content — adding an `id` to an already-deployed entry must not flip it `stale`.
  Since v2.0, `visibility` on `experience`/`projects` is hashed by its **effective**
  state: an explicit `public` normalizes to the pre-v2.0 hash (so `pasco migrate`
  keeps a deployed row `in-sync`), while absent means `private` and hashes
  differently (an unpublish transition flips `stale`).
  Staleness is therefore **exact and release-tag-independent**: `stale` iff current hash ≠
  recorded hash, with no intersection with `pasco diff` (the diff delta is file- and
  release-tag-scoped; gating staleness on it would hide true staleness whenever release
  tags lag behind real deploys — the common solo case). `pasco diff` stays what it is —
  the release/CHANGELOG view.
- **certification** — the second, ADDITIVE dimension (v1.10, §19.5, issue #132): *how the
  deploy was confirmed* — a deterministic live check (`verified`), the human `--mark`
  (`attested`), or an honest `unverifiable` / `out-of-band-drift`. It is optional so every
  pre-v1.10 workspace keeps validating; a record without it reads as `attested`, which is
  exactly what every record written before v1.10 was (the only ledger writer today is
  `--mark`). When the block is present, `state` is required; the other fields are required by
  state. `artifactHash` is the **anchor** the C1 check compares against, recorded by the write
  that confirms the deploy (v1: `--mark`); without it a fetch can observe but not judge
  (§19.5). Semantics, evidence fields and the rollup live in §19.5 — this block fixes the shape.
  **Schema status — shipped.** The property landed at `d172dffc` under the **v1.9**
  URI (v1.10 completed its version label). `$defs.deploymentRecord` carries the optional
  `certification` property; the `valid-certification*.json` fixtures pass, and a record
  without it reads as `attested`. The contract was stated first on purpose (SPEC-first, D3).
- The ledger is **append/update-only state**: removing a row from `facts/` does not
  remove its ledger key (audit trail); `pasco status` reports the dangling key as
  `removed`.
- Exactly **one record per `(ledgerKey, surface)` pair** — the ledger holds *current
  deploy state*. Deploy **history** is not a growing in-file event log: it is the
  workspace's own git history (`--mark` writes the ledger file; the operator commits it in
  the workspace's repo, D2 text-first) — no duplicated event store to drift.

### 19.2 Entry identity (`id`) and provenance (`origin`)

Trackable units and their ledger keys:

| Unit | Ledger key | Identity |
|---|---|---|
| `experience[]` / `projects[]` / `publications[]` / `education[]` / `press[]` rows | `<block>:<id>` | new **optional** `id` (slug pattern, unique per block — uniqueness is core-checked and fails validation; JSON Schema cannot express it) |
| `bios[]` | `bios:<platform>:<lang>:<length>` | natural composite key |
| `headlines[]` | `headlines:<platform>:<lang>` | natural composite key |
| `skills[]` | `skills:<name>` | `name` is the natural key |
| `socialHandles[]` (brand, D15) | `socialHandles:<platform>` | the platform key (D16 enum) |
| `identity` / `positioning` / `keywords` | the block name | the block itself |

Rows **without** an `id` are listed by `pasco status` as *untracked* (add an `id` to track
them). `id` stays optional so every existing workspace validates (additive, semver minor).

Keys are unique **by validation, not by hope** — the ledger must never be ambiguously
addressable (JSON Schema cannot express either check; core runs them post-Zod):
- duplicate **`id` within a block** → always a validation failure (the field is new — no
  pre-v1.3 workspace can carry one, so this can never break a legacy workspace);
- duplicate **composite key** (`bios:*`, `headlines:*`, `skills:*`, `socialHandles:*`) →
  fails **only when the key is addressed by `deployments`** — a legacy workspace may
  legitimately carry two rows with the same natural key today; ambiguity is only a defect
  when something tries to address it (additivity preserved: old workspaces still validate).

**origin**: optional `origin: template` flag on content items. The `profile-data-template`
ships its fictional examples **with** the flag; user-authored entries simply don't have it
(absent = user). `pasco status` flags template-origin entries automatically; editing a
copied template example keeps the provenance (still true — it *is* template-derived).

### 19.3 `pasco status [platform]`

| Invocation | Behavior |
|---|---|
| `pasco status [platform]` | per-unit report: ledger key · origin (template/user) · surfaces published · sync state per surface: `in-sync` \| `stale` (hash mismatch) \| `never` · **certification per surface** (§19.5: `verified` \| `attested` \| `unverifiable` \| `out-of-band-drift`, with the reason), plus the **derived publication truth per surface** (§20.1) and the **narrative axis per targeted paste channel, in the resolved lang** (`no-text` · `text` · `published` — does a bio exist to paste in the lang `pasco build` publishes by default, #583; derived, never stored). Offline and deterministic — the report never fetches |
| `pasco status --mark <ledgerKey> <surface> [--at <iso8601>]` | confirm a (manual) paste — records `deployedAt` + the **current** `contentHash`, `source: manual`, `certification.state: attested`, and — where the surface has a canonical extractor — the **anchor** `certification.artifactHash` (the extractor's digest of the locally rendered artifact at this moment, i.e. what is being attested), so a later `--verify` can judge rather than only observe (v1.10, §19.5); **`pasco` is the one writer** (same rule as `refine --choose`, D14) with **two triggers**: `--mark` and `--verify` |
| `pasco status --verify [platform]` | v1.10 (§19.5): the C1 live check — resolves each fetchable surface's artifact URL, **validates its host against the surface's declared fetch allowlist**, fetches sequentially and without retries, records the evidence, and updates `certification` in place by comparing the live digest against the stored `artifactHash`. **The one network-touching path in the engine, opt-in by construction** (never implicit in `status`/`build`, §15.1) |
| `pasco status --write-checklist` | regenerates `CHECKLIST.md` from the ledger (AUTO-GENERATED header) — the checklist becomes a *view*, not a second source of truth; each surface carries its **certification token**, so an `attested` surface is never rendered as a bare `in-sync` (§19.5) |
| `--json` | machine-readable report, consistent with the other commands; `units[].surfaces` (staleness) is unchanged, and `units[].certification` (per-surface + rollup) is ADDITIVE (§19.5 — existing consumers keep working); `narrative` (the #583 axis per targeted paste channel in the resolved lang) is always present — an empty array when no paste channel is targeted or the platform filter matches none |

Fresh-workspace guarantee: an empty ledger reports `never` everywhere and `stale`
nowhere — zero false positives (acceptance, issue #37).

Variant selection (`refine --choose`) **never** writes the ledger: choosing a variant is
not deploying it — the surface keeps the old text until the paste is confirmed with
`--mark` (or a future deploy command writes it on real deploy).

### 19.4 Alternatives considered (why not extend `active`, D11)

**Option B — fold per-entry status maps into `active`** was rejected. `active` answers
*which variant is live* — the contract of `refine --choose`, keyed by platform, with its own
lifecycle (re-refinement). Deploy state answers *where facts/texts landed and when* —
keyed by entry, spanning surfaces, with its own lifecycle (paste/verify/confirm). Mixing
them entangles two write paths and two concepts under one platform-keyed map, and makes the
operator's entry-centric question ("where is this experience row published and stale?")
second-class. A separate additive ledger keeps D11 untouched, and lets CHECKLIST/CHANGELOG
remain *views* of state `pasco` owns.

CHANGELOG.md stays hand-written (the dated *narrative* of what changed); CHECKLIST.md
becomes generated (the *state* of what is deployed) — one less thing to maintain by hand,
one less chance of prose drifting from truth.

### 19.5 Dual certification — deterministic verify + human attestation (v1.10, issue #132)

§19.1's `contentHash` compares the SSOT **to itself**: it answers "did the source move after
the deploy", never "does the live surface still carry what was deployed". `--mark` records a
human assertion — `in-sync` has always meant *the operator said so*, never *the machine
checked* — so an out-of-band edit on a live account is invisible today. §19.5 adds that
dimension without touching the existing one, and the ko-fi measurement below proves
fetchability is not uniform across platforms.

**Two dimensions, orthogonal by construction.**

| Dimension | Question | Values | Basis |
|---|---|---|---|
| **staleness** (§19.1, UNCHANGED) | did the SSOT move after the deploy was confirmed? | `in-sync` \| `stale` \| `never` | `contentHash` vs the current unit hash — offline, deterministic |
| **certification** (new) | how was the deploy confirmed, and does the live surface still match? | `verified` \| `attested` \| `unverifiable` \| `out-of-band-drift` | a C1 fetch pass, the C2 `--mark`, or the surface's declared fetch capability |

`stale` + `verified` is a legal, meaningful pair — the deployed artifact was confirmed live
*and* the SSOT has since moved. The dimensions compose; neither overrides the other.

**Certification states — three confirmation strengths, plus the one negative outcome.**
The ratified decision names three *strengths of confirmation*. The SPEC adds a fourth value
because a completed check that finds a contradiction is not a strength: it is positive
contrary evidence, and folding it into any of the three would make the report lie.

- **`verified`** (C1) — a deterministic pass fetched the live artifact, applied the surface's
  canonical extractor, and the comparison succeeded (the two-hash conjunction below).
- **`attested`** (C2) — the human `--mark`. Certified, but explicitly by assertion: the text
  report and CHECKLIST always print the token `attested`, never a bare `in-sync`.
- **`unverifiable`** — no deterministic check is possible, or one was attempted and did not
  complete. Always carries a `reason`: `walled` · `walled-con-api` · `http-403` ·
  `http-<code>` · `network-error` · `no-artifact-url` · `no-extractor`.
- **`out-of-band-drift`** — a C1 check COMPLETED and contradicts the ledger: the live artifact
  differs from what the engine deployed or last verified (`reason: live-mismatch`). Never
  rendered as `in-sync`, never counted as certified.

**Rollup.** *Fully certified* ⇔ every recorded surface of the unit is `verified` or
`attested`. Per unit: `verified` when every surface is `verified`; otherwise `attested` when
all surfaces are in {`verified`, `attested`} with at least one `attested`; otherwise the most
severe non-confirmed state present, ordered `out-of-band-drift` before `unverifiable`. A unit
with no ledger record has no certification (`null`) — absence is not `never`, which belongs
to staleness.

**Relevant machine surface (`pasco status --json`), additive.** Staleness keeps its exact
shape and keys, so existing consumers are untouched; certification is a new sibling:

```jsonc
units: [{
  // …key, kind, block, label, origin, hash — unchanged…
  "surfaces":   { "<surface>": "in-sync" | "stale" },          // UNCHANGED (staleness)
  "state":      "never" | "in-sync" | "stale",                 // UNCHANGED (rollup)
  "certification": null | {                                    // NEW — null ⇔ no ledger record
    "state":    "verified" | "attested" | "unverifiable" | "out-of-band-drift",
    "surfaces": { "<surface>": { "state": "…", "reason": "…", "artifactHash": "…",
                                 "method": "fetch", "fetchedAt": "…", "liveHash": "…",
                                 "evidenceUrl": "…" } }
  }
}]
```

**Recorded vs derived `unverifiable`.** An `unverifiable` produced by an *attempt* (the pass
fetched and got a non-2xx, the transport failed, or the record carries no anchor) is
**recorded** with `fetchedAt`, `evidenceUrl` and `reason` — the honest degradation is durable
evidence, not a transient print. An `unverifiable` produced by a *declaration* (`walled`,
`walled-con-api`, `no-extractor`, `no-artifact-url`) is **derived at read time from the
surface's declared capability**, so a workspace never needs a ledger row per walled platform,
and the verdict cannot be lost by a stale write.

**Three digests, one comparison.** Three SHA-256 values, each with exactly one meaning, so the
two dimensions never borrow each other's evidence:

- `contentHash` (STORED) — the SSOT revision of the unit at confirmation. Drives **staleness**
  only (§19.1).
- `artifactHash` (STORED, **the anchor**) — the canonical extractor's digest of the surface's
  artifact **as confirmed at deploy time**. It is written by the confirming write (§19.3
  `--mark`; a future deploy command writes it too), because that is the only moment the engine
  can render the artifact it is attesting to. Drives **certification** only.
- `liveHash` (STORED, fetch evidence) — the same extractor's digest of the **LIVE** artifact,
  observed at `fetchedAt` and recorded with `evidenceUrl` and `method: fetch`.

The C1 comparison is `liveHash` ↔ `artifactHash` — **never against a freshly re-rendered
artifact**. That is deliberate: re-rendering the *current* SSOT mixes two questions into one
number ("did the live page change?" and "did the source move?"), which is precisely the
conflation §19.5 exists to remove. Anchoring at confirmation also **removes** the earlier
draft's `expectedHash` entirely — there is no derived value to recompute and no per-record
attribution problem: every record on a surface compares the same live artifact against the
same anchor, and a difference can only mean the live page no longer carries what was deployed.

The extractor is **artifact-scoped, canonical and offline-testable**: it maps published text
to the artifact projection the engine owns, with platform chrome stripped. v1 deliberately
does NOT build a per-unit reverse renderer — that would be a second renderer beside
`github-readme`, and the one-home rule (D5, AGENTS.md rule 7) forbids two renderers for one
artifact. The declared consequence: C1 certifies the **artifact the surface publishes**. The
extractor ships with the surface's renderer adapter — the artifact's producer owns both
directions of it. **The record semantics, the anchor and the staleness hash live in `core`,
offline and platform-agnostic; the fetch and the verdict are CLI orchestration** over those
primitives plus the renderer's extractor, and the fetch is **not** part of `Core` — so
`pasco serve` (D20) does not acquire a network capability.

**The verdict — a total function of (fetch outcome, anchor presence, comparison), per
`(ledgerKey, surface)` record.** Every combination lands somewhere explicit; nothing is
silently inherited:

| Fetch | `record.artifactHash` | `liveHash` vs `artifactHash` | Verdict |
|---|---|---|---|
| fails / non-2xx | — | not computed | **`unverifiable`** + reason (`http-403` · `http-429` · `http-<code>` · `network-error`), **recorded** with `fetchedAt` + `evidenceUrl` |
| not fetchable (declared) | — | — | **`unverifiable`** with the declared reason (`walled` · `walled-con-api` · `no-artifact-url` · `no-extractor`), derived at read time |
| ok | present | equal | **`verified`** — refresh `fetchedAt` / `evidenceUrl`; the anchor is left unchanged (it is the deploy's digest, not a moving cache) |
| ok | present | different | **`out-of-band-drift`** (`reason: live-mismatch`) — independent of staleness |
| ok | absent | not judged | **`unverifiable`** (`reason: unattributed`), recorded with the fetch evidence — an anchor-less record (pre-v1.10, or a confirmation that could not render the artifact); re-confirm with `--mark` to record the anchor, after which `--verify` judges |

Row 4 is the point of the anchor: it fires whether or not the SSOT also moved, so `stale` +
`verified` **and** `stale` + `out-of-band-drift` are both expressible, and neither dimension is
read off the other's comparison. Row 5 is the honest alternative to guessing: an anchor-less
record is *observable but not judgeable*, and the contract says so instead of inferring a
verdict from a render it cannot trust.

**Declared v1 limit — anchors are forward-only.** A record confirmed **before** v1.10 (or on a
surface whose artifact the engine cannot render) carries no `artifactHash`, so row 5 applies:
the pass observes the live digest and **cannot judge** it, and the record reads `unverifiable`
— never `attested`-and-quietly-green. Closing the gap for an existing ledger is one `--mark`
per record, which records the anchor. So the failure mode this dimension exists to close (an
out-of-band edit that staleness cannot see) is covered for **every record confirmed with an
anchor**, and for an anchor-less one it is *reported as unknown* rather than assumed clean —
which is the honest reading, not a silent pass.

Promotion `attested → verified` **updates the same `(ledgerKey, surface)` record in place**,
leaving `deployedAt`, `contentHash`, `source` and `artifactHash` untouched — the staleness
basis **and** the deploy anchor are preserved byte-for-byte, which is what "a mechanical pass
lifts the same key from attested to verified without touching staleness" means concretely.

**Fetch policy and the honest ladder (v1).** The engine never reads a platform to *source*
data — §2's "no scrapers" non-goal is about that direction. C1 reads back the engine's **own
deployed artifact** to verify it landed, which is why it can be honest and bounded:

1. **fetchable (C1 runs) — GitHub raw only.** The artifact URL is *derived* from the
   workspace's **URL SSOT** (§15.4/§18.4 — `identity.links` / declared handles, plus the
   surface), never a new hand-maintained field, and the exact URL fetched is recorded as
   `evidenceUrl` so the claim is auditable. `github-readme` is the first surface;
   `github-org` is the same class.
   **The derived URL is validated against the surface's declared fetch host(s)** (v1:
   `raw.githubusercontent.com`) **before any request**; a URL outside them is refused with
   `unverifiable` + reason `host-not-allowed`, with no request made. This is not ceremony: the
   workspace is untrusted input (templates are cloned from strangers), so without the allowlist
   a crafted `identity.links` entry could aim an opt-in `--verify` at an arbitrary or internal
   host. The allowlist is a declared capability of the surface, beside its extractor — one
   home, not a second platform list.
2. **walled-con-API** — a platform whose raw page is not fetchable but that exposes a
   management API. v1 declares the rung and reports `unverifiable` with reason
   `walled-con-api`; a future pass that uses an API records `method: api`. Not implemented.
3. **unverifiable (walled)** — no honest machine check: reason `walled`. The engine must not
   pretend; `unverifiable` is a first-class, reportable outcome, not an error.

**Rate limits and request discipline.** One request per surface per pass, sequential, with no
retries and no backoff games: `--verify` is a verification, not a crawler, and the pass must
never amplify into traffic a platform can read as abuse. A rate-limited or transient failure
is recorded as the honest reason (`http-429`, `network-error`) and the pass moves on;
re-running `--verify` is the retry, and it is the operator's decision.

Fetchability is **not uniform, and that is measured rather than assumed**: the live fetch of
`https://ko-fi.com/christianluciani` returned **HTTP 403** (Cloudflare challenge) from outside
— `[MI]` measurement in the operator session, 2026-10, carried by issue #130, `[BENCHMARK]`
tier (a measured datum: one observation, one surface). Re-measured from the engine session on
**2026-10-12** in one run, so both rungs are dated against the same instant:
`curl -o /dev/null -w '%{http_code}' https://ko-fi.com/christianluciani` → **403**, while
`curl -o /dev/null -w '%{http_code}' https://raw.githubusercontent.com/ChristianLuciani/ChristianLuciani/main/README.md`
→ **200**. Non-goals enforced by this ladder: no
Cloudflare/TOS circumvention, no browser automation, no credentials or cookies, no
user-agent games, no retry through a bypass. A non-2xx is recorded as the honest reason and
the pass moves on.

**Determinism.** The pass is opt-in (`pasco status --verify [platform]`) and never runs
inside `pasco build`, `pasco validate`, `pasco check` or a plain `pasco status`: byte-parity
(§15.1) and offline determinism (§20's `completeness()`) must not acquire a network
dependency. The **view** is deterministic — reading the ledger never fetches. Tests never
touch the network: fetch is injected/mocked, and a committed `403` fixture pins the honest
degradation (issue #132's acceptance criterion). Network failures are data (`unverifiable` +
reason), never exceptions that break the report. A report of the surface is not a
reachability check: `pasco check`'s planned `url-live` rule asks "does the link resolve",
C1 asks "does the live artifact match the ledger" — different questions, different owners.

**What does NOT change.** Staleness (`in-sync`/`stale`/`never`) and its `contentHash` basis;
the `pasco`-only write rule (the C1 pass IS `pasco`); exactly one record per
`(ledgerKey, surface)`; `deployments.yaml` stays *current state*, with history in the
workspace's own git (the pass writes the ledger file; **committing it is the operator's**, the
same division of labour as `--mark` — D2). §20's completeness is untouched
— its `deployment` item stays **coverage-only**, so certification must never move the `%`
(letting a walled platform lower a score would penalize a fact outside the user's control).
No new required schema field: the addition is optional and semver-minor.

**Alternatives considered.** (a) A **ledger sidecar** — rejected in the issue's ADR-lite: two
homes for one deploy's state guarantees drift. (b) **Overloading `contentHash`** to mean the
live hash — rejected: it would destroy staleness's exactness by conflating two orthogonal
facts on one field. (c) A **separate top-level `pasco verify` command** — rejected in favour
of `status --verify`: it would duplicate the reporting surface and split the one write path
across two commands (the §19.4 one-owner rationale). (d) **Comparing against a freshly
re-rendered artifact** (an earlier draft's `expectedHash`) — rejected: it conflates "the live
page changed" with "the source moved", and it lets an unrelated unit's staleness decide this
record's verdict (an in-sync record on a surface where a *different* unit is stale would be
reported as `out-of-band-drift` — a false accusation). Recording the anchor at confirmation
deletes that branch instead of guarding it. (e) **Per-unit reverse renderers** — rejected
above: two renderers for one artifact.

## 20. Profile completeness — checklist + percentage (issue #102)

Completing a profile is intensive and open-ended, and the schema is deliberately
permissive: `identity` is the ONLY required block (§6). A workspace at 5% and one at
95% therefore produce the same green `pasco validate` — a passing check with no
direction. This section assigns the surface the gap was missing.

The rule is **compute in the engine, store only the policy, render the number as a
generated view** — four layers, each with one owner:

```
policy (config, workspace)   →  completeness(profile, policy) in core  →  artefact (CHECKLIST.md)  →  renderer (github-readme)
        .pascorc "completeness"        pure, deterministic, offline            AUTO-GENERATED, never edited        byte-stable line
```

1. **Computation → `packages/core`.** `completeness(profile, policy)` sits beside
   `geoCheck` (§7) with the same contract: deterministic, offline, no network. It
   returns one result per catalog item (score 0..1, weight, detail) plus a weighted
   `%`. It needs schema/core knowledge (which blocks exist, langMap coverage,
   GEO/drift signals, ledger state) — exactly why it lives in core, not the template.
2. **The template carries no logic.** `profile-data-template` is *data*: it ships the
   policy and the generated view, never the computation. Logic in the template would
   duplicate the engine and drift from it (AGENTS.md rule 7; D3).
3. **Render → a generated artifact in the workspace.** `pasco status --completeness`
   prints the checklist + `%`; `--write-checklist` folds the number into the existing
   `CHECKLIST.md` generated view (D18/§19). The user never edits it — the engine writes it.
4. **Publish → the renderer.** `github-readme` emits one deterministic line,
   `Profile completeness: <pct>% — <satisfied>/<total>`, from the report `compile()`
   attached to the slice. **No external badge service** — that would make the output
   non-deterministic/network-dependent and break byte-parity (D19/§15.1).

**Workspace vs public completeness (D27).** `completeness()` returns two numbers:
the **workspace** number (all entries; the existing `%`) and the **public** number
(the D27 public projection). `pasco status --completeness` prints both; the
rendered `Profile completeness` line — and any artifact a visitor can see — uses
the **public** number. A workspace can be 90% complete and 0% public; the two
numbers make the gap explicit. The workspace number keeps reading the unfiltered
SSOT (§21.5); the public number reads the public projection, and both use the same
policy and catalog. `deployment` counts ledger records for all units in the
workspace number and only public units in the public number.

**Never store the percentage** — it is derived and would drift; only the policy
(target, weights, langs) is stored. The policy is parameterized:
a user says "my target is the GitHub milestone set, not everything" by dropping an
item (weight 0), never through a code path.

**The item catalog (v1, ratified 2026-10-07).** Each item draws on a signal already in
the engine; the shipped default weights are the ones `COMPLETENESS_CATALOG` declares:

| Item | Weight | Source already in the engine |
|---|---|---|
| `presence` | 0.30 | `flavor` + the expected top-level blocks (brand expects `socialHandles`, person expects `education`); a block counts only when it **carries content** — `positioning: {}` / `keywords: {}` are valid but not "present" |
| `langCoverage` | 0.15 | coverage of every langMap over the langs the policy declares (`.pascorc` `completeness.langs`, default `en`/`es`/`fr`) — the label is derived from that policy (#436) |
| `geoAnchors` | 0.15 | `positioning.geo.semanticAssociations` reinforced in `keywords`/skills/projects; the score is the reinforced **share squared** — an association anchored in only some surfaces is worth less than proportionally, since the point is convergence on the same 3–5 anchors |
| `evidence` | 0.15 | `projects[].evidence[]` claims carrying a `source` + registry entries (`evidenceItem`); no projects and an empty registry score 0 |
| `deployment` | 0.25 | share of trackable units with a ledger record (`ledger`, §19) — **coverage only**; freshness (`stale`) is §19's report, not this item's |

**The one declared `langCoverage` exception is `releases[].summary` (v1.15, D23):** it is
langMap-SHAPED but it belongs to a release EVENT, not to the workspace's text, and
completeness measures the workspace — so the walk does not score it. The drift guard in
`packages/core/tests/completeness.test.ts` counts it separately and asserts the exclusion,
so a future langMap still cannot escape the walk unnoticed.

**`evidence` is the home of the evidence-coverage reading (#399).** §8's
`geo/evidence-claims` is N/A while no project declares evidence; this item keeps
the signal — sourced projects plus the registry — because here the question is
"how complete is the profile", not GEO citability. It is not a duplicate of §8:
with no evidence declared only this item measures coverage, and once evidence
exists §8 scores citability while this item scores coverage — two different
questions over the same rows.

Weights are configuration, not constants: `.pascorc` `"completeness": { target, langs,
items: [{ id, weight }] }` overrides them per workspace and weight 0 removes an item
from the denominator. Without a policy the documented `DEFAULT_COMPLETENESS_POLICY`
applies; `pasco build` compiles with the workspace policy, so the rendered artifact and
`pasco status --completeness` report the same number.

**The `langCoverage` label is derived from the policy (#436).** The catalog owns
the base label (`Language coverage`); the report appends the langs the policy
actually declared, so a workspace with `langs: ["en","es"]` reads
`Language coverage (en/es)` and never a hardcoded `(en/es/fr)` the policy did not
measure. The detail names the same list, so label and detail cannot disagree with
the policy or with each other.

**Non-goals (v1).** No gamification or streaks; no remote scoring; **no new required
schema fields** — completeness is advisory and must never turn optional blocks into
validation failures (D12: schema = structure, product signals = advisory). Relations:
D18 (the generated-view pattern) · D19 (byte-parity) · §12 M4/M5.

### 20.1 Publication truth — the invariant "optimized" was missing (#242)

Coverage (`§20`'s five items) scores **whether the profile has content**, never **whether
the thing the user publishes is the thing the SSOT produces**. The 2026-10-19 dogfood found
every gate green over a profile a user had not verified: a green score over an unpublished
artifact, a green `check` over a field the platform truncates, and a declared-but-ignored
variant. Completeness therefore gained its missing companion as a **derived line per
surface**, three orthogonal axes, each with one owner:

```
<surface>: <in-sync|stale|never> · artifact: <matches-SSOT|diverges|absent> · limits: <ok|over(cap)> · units: <n> recorded
```

Unit rows read in staleness order — `stale` · `never` · `in-sync` — and the key tie closes in
core's `byteOrder` UTF-16 code-unit order (issue #305): the home the engine's name-tied sorts delegate to,
with every other sort staying at JS default — code-unit order by the language itself (D19).

The trailing `units` count is the coverage behind `sync` — the human line must not overstate
it either, so it says how many units are recorded on that surface rather than letting one
confirmation speak for the whole surface.

| Axis | Question | Owner / source |
|---|---|---|
| `sync` | did any unit **confirmed on this surface** move after its deploy? | §19 staleness — the ledger, unchanged. A rollup over the units **recorded** on that surface (any stale → `stale`); a surface with no record at all is `never`. Units with no record are NOT `in-sync`: the unit table above lists them `never`, the completeness `deployment` item counts them, and the `--json` payload carries `units.recorded` so coverage is read, never inferred. |
| `artifact` | is the artifact on disk the one the SSOT produces **today**? | the bytes `pasco build` wrote vs a render of the current SSOT (variant body → renderer/paste source), at the workspace lang first then the rest of the §11 language enum; `absent` when nothing is on disk; a §19.5 `out-of-band-drift` record forces `diverges` **and wins over `absent`** (live contrary evidence is the stronger fact). `artifactReason` names which source produced a non-match — `local-mismatch` · `live-drift` · `no-artifact` — so one token never conflates the two comparisons. |
| `limits` | does any text on this surface **exceed** a declared maximum? | §18.8/#240 offline `max-chars` over headlines/bios, one executor (`packages/cli/src/limits.ts`). The token is literal: `min-chars` is a **floor**, not a cap, so it stays `pasco check`'s finding and does not feed this axis. A `max-chars` row whose declared value is not a number (the schema admits a string) produces a **catalog warning in `findings`** — the axis reads `ok` about the TEXT, but the un-evaluable cap is never silent. |

**Derived, never stored** (§20's own rule): the line is recomputed on every read and writes
nothing. It is **coverage of publication, not a score**: `percent` stays exactly what §20
defines — a function of the profile and the policy, whose `deployment` item is ledger
coverage. This derivation never moves it, and §19.5's invariant (certification never moves
the `%`) is preserved. The non-goal of #242 ("the number must be able to go down when the
surface drifts") is therefore met by the **axis**, not by the percentage: `artifact` goes from
`matches-SSOT` to `diverges` the moment the published artifact stops being the SSOT's output.
Surfaces "in play" are the ones with a ledger record or an artifact on disk; a workspace with
neither says so instead of printing twenty empty platforms.

**Machine surface (`pasco status --json`, additive).** The unit-level keys (`units`,
`units[].surfaces`, `units[].state`, `units[].certification`) are untouched; publication truth
is a new top-level sibling:

```jsonc
"publication": [{
  "surface": "github-readme",
  "sync": "in-sync" | "stale" | "never",
  "artifact": "matches-SSOT" | "diverges" | "absent",
  "artifactReason": "local-mismatch" | "live-drift" | "no-artifact",  // present iff not matches-SSOT
  "limits": "ok" | "over(cap)",
  "units": { "recorded": 1, "stale": 0 },   // the rollup behind `sync`
  "findings": [{ "severity": "warn", "code": "max-chars", "message": "…", "path": "…" }]
}]
```

`pasco status --completeness` carries the same array and prints
`publication coverage — <matching>/<total> surfaces match the SSOT · <n> over cap`;
`--write-checklist` folds that phrase into the generated `CHECKLIST.md` (D18) — from the
**unfiltered** derivation, because the checklist is a whole-workspace view even when the
command was called with a platform argument.

**Declared v1 limits** (each an honest absence, not a silent pass):

- the comparison is **offline**: live drift is only known when §19.5's `--verify` has
  recorded it, and the opt-in pass is the only fetch (D20). A live mismatch nobody checked
  reads `matches-SSOT` if the local bytes match — the axis compares what is on disk against
  the SSOT, never against the internet;
- the artifact is compared at the workspace lang first, then every lang the contract allows
  (§11: `en`/`es`/`fr`) — `--lang` is validated against the same enum, so an artifact built
  for another legal lang still matches. **Equality with ANY legal render is accepted on
  purpose**: byte-identical bytes cannot carry a stale fact, and `status` was never told which
  lang was intended; the axis answers "is this an artifact the SSOT produces today?", not
  "did the operator build the lang they meant". A build made with `--view <name>` reads
  `diverges` (the comparison resolves the implicit per-platform view);
- the comparison ignores the one generated token whose input is the ledger itself —
  `Profile completeness: <pct> — <n>/<m>` (§20: a derived view). Otherwise recording a
  confirmation would change the embedded number and every confirmed surface would read
  `diverges` forever: noise about a label, not drift of a fact. Consequence: a stale
  displayed percentage alone is not reported as divergence;
- **the media bundle is out of scope**: the comparison covers the primary artifact file
  (`profiles/<s>/README.md`, or the paste source `profiles/<s>.md` for a manual surface),
  not `profiles/<s>/assets/`. Media transport is `pasco check`'s M8 surface (§18.6), and
  reconstructing the expected bundle would need the render's own asset references —
  deferred, declared, and never silently green in `check`.

**Non-goals (v1).** No new schema field, no new required block (`pasco validate` is
unchanged), no gamification, no remote score, and no promise that a higher number is a
better profile. Relations: §19/§19.5 (the ledger and certification this reads) · §20 (the
pattern) · D12 (advisory, never a validation failure) · D18 (generated view).

## 21. Fact selection per rendered profile (D22 detail, issue #235)

The engine adapts three things per surface, and they are orthogonal: `lang` adapts
**text**, `refine` adapts **storytelling**, and a **view** selects **which facts**.
The first two never change what a fact says; selection must not either. That single
constraint is the whole contract. What the three axes mean *in practice* — the
facts/narrative split they all obey, and why a narrative is never propagated
"for consistency" — is §21.8.

A **view** is a shared mechanism, not a renderer: the same D22 selection serves a
rendered profile, a CV and (later) a scoped disclosure; a renderer consumes the
selected slice and never re-implements selection (D22, D25).

Visibility is a **separate filter** (D27/§18.5), not a view rule: the public
projection removes non-public entries before selection. A private entry omitted by
visibility is not a `selection/omits-facts` warning — it is the owner's visibility
policy — but `pasco status --selection` reports the public/private counts so the
omission is visible.

**Why selection is admissible.** Goal 2/3 and §15.4 constrain what a fact *says* when
it appears, not that it must appear on every surface. A rendered profile is a
**sub-conjunction** of the SSOT's facts, and removing a conjunct cannot introduce a
contradiction between the ones that remain. The engine already scores absence as
neutral (`geo.ts:21`), so selection is the policy expression of a stance the GEO
scorer holds. What it costs is **coverage**, never consistency — and that cost is
reported, not hidden (§21.4).

### 21.1 Why a policy and not a field

The decision lives in **workspace config** (`.pascorc`), never in the SSOT data. The
SSOT stays platform-agnostic (§9/D14) and a new platform never forces an edit to every
entry. This is §20's pattern applied to a second axis: *compute in the engine, store
only the policy*.

### 21.2 A view and its rule

A **view** is a named projection: a target platform, a language, and a selection.
`pasco build linkedin` is the implicit view named `linkedin`; a declared view may
override platform/lang so `--view <name>` alone is enough.

```jsonc
{
  "selection": {
    "default": { "mode": "all" },              // rule for any view not named below
    "views": {
      "linkedin": { "excludeKeys": ["projects:acme-internal"], "excludeTags": ["nda"] },
      "film": { "platform": "github-readme", "lang": "en", "mode": "tags", "tags": ["film"] }
    }
  }
}
```

A **view rule** has these fields:

| Field | Type | Default | Meaning |
|---|---|---|---|
| `mode` | `"all"` \| `"tags"` | `"all"` | the *basis*: every entry, or only those carrying one of `tags` |
| `tags` | `string[]` | `[]` | allowlist; meaningful with `mode: "tags"` |
| `excludeTags` | `string[]` | `[]` | deny by tag, applied in **every** mode |
| `excludeKeys` | `string[]` | `[]` | deny by §19.2 key (`experience:<id>`, `projects:<id>`, …) |
| `orderKeys` | `string[]` | `[]` | per-view narrative order by §19.2 key (#458): named entries first, in declared order, **within each block**; the rest keep the renderer's comparator |
| `platform` / `lang` | `string` | — | optional target, so `--view` alone resolves |

`selection.default` is a **sibling of `views`**, not a field: it is the rule applied to
any view that `views` does not name (including the implicit view of a positional
`pasco build <platform>`). Absent ⇒ `{}` ⇒ no filtering.

**Order is narrative, not a fact (#458).** `orderKeys` exists because *which project
opens the list* is an editorial decision that legitimately differs per surface — the
same shape as a headline. It never enters the SSOT (no `projects[].order`, no
`featured: boolean`) and it never adds, removes or rewrites an entry: it only
re-sequences entries the view already emits. A **non-array** `orderKeys` and a
non-string **entry** are a **config error** in `.pascorc` (the same discipline as a
`platform` typo); the pure core seam never throws, so a direct caller gets the same
signal as a `selection/order-key-unknown` warn instead of a silent skip. A string that
addresses nothing is that **warn**, never a silent no-op. An explicit `orderKeys: []`
is a declared no-op, not an
undeclared view.

### 21.3 Resolution rules

1. **View resolution order**: `views[<name>]` → `selection.default` → `{}`.
2. **An unknown view is an error**: if `--view <name>` names neither a `views` entry
   nor is covered by `default`, the build fails (`selection/unknown-view`, exit 1). A
   typo must not silently build a different surface.
3. **Precedence, stated once**: a positional `[platform]` that conflicts with the
   view's `platform` is an **error** (never a silent winner); a view with no
   `platform` and no positional platform is an **error**; `--lang` (CLI) wins over the
   view's `lang`, which wins over `.pascorc.defaults.lang`, which wins over `en`.
4. **Exclusion wins** over inclusion, in every mode.
5. **No policy ⇒ no filtering ⇒ byte-identical output**, asserted by a golden test
   (§15.1/D19).
6. **Only these eight entry arrays participate**: `experience`, `projects`,
   `publications`, `education`, `press`, `credentials`, `artifacts`, `skills`.
   Singleton blocks (`identity`, `positioning`, `keywords`) and the text-bearing
   `bios`/`headlines`/`socialHandles` are **never** selectable — text adapts through
   `lang`/`refine`, not through selection.
7. **Tags apply only to tag-capable blocks.** `tags` exists on `artifacts` today
   (schema:913) and Phase 2 adds it to `experience`, `projects`, `publications`,
   `education`, `press`, `credentials` — **not** to `skills`, which is addressed by its
   natural key. Consequence: in Phase 1 `mode: "tags"` filters `artifacts` only; the
   other seven blocks pass through and are addressed by `excludeKeys`.
8. **`mode: "tags"` is an explicit allowlist for tag-capable blocks**: an untagged
   artifact is not selected.
9. **Iteration order is SSOT declaration order**, never a map's order.
10. **`orderKeys` orders only what the view already emits, per block (#458).** The
    listed keys come first, in declared order; the remaining entries keep the
    renderer's own comparator (a renderer that does not sort therefore keeps SSOT
    order). There is **no global sequence across blocks** — `projects:` keys never
    move an `experience` entry. The pinning rule — first slot per key, declared
    order — lives once in core (`pinnedRanks`): `selectFacts` applies it to the
    slice and `orderedForSurface` to a renderer's comparator. Without
    `orderKeys` the output is byte-identical (§21.3 rule 5), the diagnostic report
    included (no `ordered` key is added).
11. **The active variant is a separate layer (#458).** `orderKeys` orders the
    compile slice and the renderer output; an active
    `profiles/<platform>/variants/<id>.md` body is a complete artifact written
    verbatim (§7 `renderArtifact`), so the field does **not** rewrite it. The
    engine does not stay silent about that: when the active variant wins and the
    slice carries a resolved order, **`build` warns** naming the variant. That note
    is **permanent and informational** — it states the layer (the body is
    authoritative; the order applied to the render), not a staleness verdict, and it
    has no clear condition while the variant serves the surface. To carry the
    resolved order into a body, compose it as **§16.2 step 4** describes (remove
    that platform's `active.yaml` entry, build the ordered render, compose and write
    the body, re-record the choice). Hand-declaring a different order inside the
    body is a divergence the engine **cannot detect** in v1: an editorial rule, not
    a gate.

### 21.4 Every omission WARNS (operator's G1 amendment)

A view that omits one or more entries emits `selection/omits-facts` — a **warn**
naming each omission and its reason — and `pasco status --selection` prints the full
resolved report. Silent omission is the one failure mode this feature must not have:
a public surface's direction is to publish what the owner marked public, so anything
the view removes owes the user a statement. Visibility is not a selection omission:
a `private` entry is the owner's policy, reported as a count, never as
`selection/omits-facts`.

### 21.5 Engine seam and checks

`selectFacts(profile, view, platform, lang, policy?)` lives in
`packages/core/src/selection.ts` beside `completeness()` and `geoCheck()` — pure,
deterministic, offline. `compile()`'s parameter becomes a **new alias**,
`CompilePolicy = CompletenessPolicy & { selection?: SelectionPolicy; view?: string }`;
every field it adds is optional, so existing callers (including `packages/paste`) keep
compiling unchanged.

The split that keeps the feature honest:

- **`structuredData` is built from the filtered profile** — selection + D27
  visibility; the JSON-LD cannot claim entities the render never shows.
- **`completeness` is built from the unfiltered profile for the workspace number**
  — §20 scores the *workspace*, not a view. Hiding half the SSOT must not lower
  that number. The **public** number is built from the public projection (D27) and
  is the one a public artifact publishes.

Codes follow the `<ns>/<slug>` convention of `drift/*`, `geo/*`, `check/*`:

| Check | Class | Why |
|---|---|---|
| `selection/unknown-key` | **error** | an addressed key that resolves to nothing is an unsatisfied instruction (§19.2: addressed ⇒ resolvable) |
| `selection/unknown-tag` | warn | a tag matching no entry — likely a typo |
| `selection/empty-facts` | warn | a view selected nothing while the SSOT had candidates |
| `selection/anchor-omitted` | warn | a `positioning.geo.semanticAssociations` anchor is reinforced only by omitted entries |
| `selection/omits-facts` | **warn** | **any** omission, named with its reason (§21.4) |
| `selection/order-key-unknown` | warn | an `orderKeys` entry this view does not emit (typo, excluded, or not tagged), or a malformed `orderKeys` at the pure core seam (non-array value, non-string entry) — a silent no-op would make the order untrustworthy (#458) |

`selection/unknown-view` is the seventh code but **not** a finding: it fires before the
profile is read, as a config error (exit 1).

### 21.6 CLI

`pasco build [platform] [--view <name>] [--lang]` ·
`pasco status [platform] --selection [--view <name>]`. `--selection` is a
**boolean** and the view is named with `--view`, so it can never be confused with the
`[platform]` positional. The positional platform remains the implicit view of the same
name, so a workspace with no policy behaves exactly as before. `--selection` prints the
resolved `orderKeys` per block (`order projects: projects:a → projects:b`); the `--json`
report carries the same map as `ordered`, so a consumer reads the applied order instead
of re-deriving the policy. `status --selection` does **not** inspect the active variant:
it prints the same `order …` lines either way. The variant interaction is reported by
the writer instead — `build` warns when an active body wins and the slice carries a
resolved order (§21.3 rule 11) — because the body is written verbatim and the order
applied to the render. That note is **permanent and informational** while the variant
serves the surface (the body is authoritative), not a staleness signal. Composing the
order into a body is **§16.2 step 4** (remove that platform's `active.yaml` entry,
build the ordered render, compose and write the body, re-record the choice); v1 has no
`--no-variant` flag, and `build`/`preview`/`edit --check` all resolve the active variant
first (§7 `renderArtifact`).

### 21.7 Scope boundary

Phase 1 is **schema-free**: selection covers the eight entry arrays by §19.2 key, and
`artifacts[].tags` — declared in §18.9 and unimplemented until now — is finally read.
Phase 2 adds optional `tags[]` to six entry blocks (additive; `pnpm gen:zod`).
**Phase 3** (several views on one platform, `profiles/<view>/`) needs a D19 amendment
and is **not** implied by this section. View-aware `geoCheck`/`driftCheck` scoring is
out of scope: both keep reading the SSOT.

### 21.8 Facts are unique, narrative is per surface (#462)

**Normative.** The whole contract in one sentence: **facts are one and identical
across surfaces; narrative is per surface, and a narrative is never propagated
"for consistency".** Goal 2/3 and §15.4 already constrain what a fact *says* when
it appears; this subsection says which axis a change belongs to, so a surface that
reads differently is not mistaken for an inconsistency to be fixed.

**Facts.** Every **fact** in `facts/*.yaml` — the entry arrays and the root
blocks — is ONE value, identical on every surface: names, dates, roles, numbers,
DOIs, URLs (`identity.links` is the URL SSOT, §15.4), and `identity.definition`. A
contradiction in a fact between two surfaces is a **defect** — an LLM
triangulating the surfaces finds two people (§8) — never an adaptation. Fix it at
the SSOT, once, for every surface. The per-platform texts (`headlines`, `bios`) are
**not** facts in this sense even though they live in `facts/`: they are the
narrative rows the next paragraph describes.

**Narrative.** Per surface, deliberately: the **reader**, the emphasis, the
**order**, the **subset** and the **composition**. It **may** differ and **must
not** be aligned across surfaces. Its homes — one axis each, with subset and order
sharing the view and reader/angle pairing with the skill:

| Narrative axis | Home |
|---|---|
| text (the words, the emphasis) | `headlines` / `bios` per platform (banded by `length`) |
| subset + **order** | a view's `selection` / `orderKeys` (§21.2/§21.3) — order is narrative, so it lives in the policy, never in the SSOT |
| composition | the chosen variant's body (`profiles/<platform>/variants/<id>.md`) |
| reader / angle | the platform's skill (`skills/<platform>/SKILL.md`) |

The only texts shared verbatim across surfaces are the root-block facts themselves
(`identity.definition`, `positioning.statement`); no **per-platform** row of
`headlines`/`bios` is shared, and that is the point.

**Visibility, not enforcement.** The engine cannot judge voice, so this rule ships
an **advisory** check and no gate: `pasco check` emits
`text/same-across-platforms` — a **warn** — when two *different* platforms carry a
byte-identical `headline`, or a `bio` in the same `length` band, naming both
platforms and the text kind. Identical text across surfaces is the mechanical
signature of a narrative copied instead of written; because it is a heuristic it
cites and never fails (D12), and it cannot block a build. Exempt by construction:
the same platform across langs, a different `length` band, and
`identity.definition`. There is **no narrative-specific schema field** (`reader`,
`angle` stay in the skill) and no new hard gate: the per-platform rows that carry
narrative text (`headlines`/`bios`) are the roots they already were.

**Skills are the narrative axis's home.** Every `skills/<platform>/` carries a
`SKILL.md` stating its own reader and angle; all of them cite **one** shared
statement of the two-axis rule (`skills/FACTS-VS-NARRATIVE.md`). A skill may keep
its platform's own gold rule, but it may not present a second definition of the
two axes and may not contradict the shared one — in particular, **order is
narrative**, so ordering facts differently is not a fact change (D22/§21.2). The
shared statement is the only place the rule is defined, which is what keeps the
norm from drifting between skills. `pasco refine`'s task
template names the platform skill as the source of the reader/angle and states
that a variant must not restate another platform's narrative. This is the norm;
the skills layer that satisfies it (the two missing `SKILL.md`, the shared
statement, the `refine` template line) lands in the chained PR #474, which closes
#462 — merging this section alone leaves the reference dangling until then.

**Why.** Consistency is about facts, not voice. A workspace unified one headline
across its GitHub README, LinkedIn and X "for consistency" and `pasco check` stayed
green; the two surfaces whose narrative was overwritten were exactly the two with
no skill to consult and no instrument to notice. The rule now has a name, a homes
table and a warn that cites the copy — the judgment stays human, which is why the
check never blocks.


## 22. Presence surfaces and the release event (D23 detail, issue #262)

D23 answers a question the profile unit could not: *"which surfaces does this
publication still owe, and in what order?"* It does so without a second state
model and without touching the 49-slug profile enum.

### 22.1 A surface carries a kind

`platforms/registry.yaml` gains an additive `kind` dimension (`profile` ·
`repo-meta` · `distribution` · `identity`; absent = `profile`). Every enum member is
`profile` — the enum IS the identity bodies. `repo-meta` is metadata of the code
artifact (repo description/topics/social preview, release notes, the npm package
page, the project site) and `distribution` is where a release is announced
(HN, Reddit post, X post, LinkedIn post, dev.to post, awesome lists). Those
surfaces are declared `status: backlog`, so they never enter the profile enum;
they are the first non-profile surfaces the model can name.

`pnpm gen:platforms` projects the dimension into `PLATFORM_KINDS` (all registry
entries, members and backlog) and refuses two disagreements in CI:

- a `status: member` whose `kind` is not `profile` (a profile renderer must not
  claim to emit repo metadata);
- a renderer manifest's `pasco.surface` that differs from the registry `kind` —
  the "renderer emits repo metadata with `kind: profile`" failure the issue asks
  CI to close.

`identity` (#511) is the fourth kind and the first that is **registry-only**: it
names a link target — an ORCID profile, the owner's own site, the GitHub profile a link
points at — so `identity.links[].platform` resolves against the registry's key space
instead of a second vocabulary. Such a row has **no renderable body**, which is exactly
why it may not be `profile`: `PLATFORM_KINDS` maps it to `identity`, `pasco release plan`
and `pasco presence` refuse it as a surface (`ReleaseSurfaceKind` excludes it), and a
renderer manifest may not declare it (`REGISTRY_KINDS` is wider than `SURFACE_KINDS` in
`scripts/renderer-map`). Without that split, a release row naming `github` where it meant
`github-readme` would have been accepted as a profile surface — the typo guard D23 exists
for.

### 22.2 A release is the event

Schema v1.15 adds `releases[]` (additive; a pre-v1.15 workspace validates
unchanged):

```yaml
- id: v0-3-0
  version: 0.3.0
  date: 2026-10-28
  summary: { en: "…", es: "…" }
  changedUnits: [identity, projects:pasco]   # §19.2 ledger keys
  surfaces: [github-repo-meta, github-readme, hacker-news]
```

A release stores **what changed and where it must go** — never the state of that
fan-out. The state is derived per surface from `deployments` (the §19 ledger):

| condition | state |
|---|---|
| ANY changed unit resolves to no SSOT unit — a deleted or mistyped key | `never` — and `unknownUnits` lists it (the RELEASE ROW is wrong, #408) |
| ANY changed unit has no record on the surface | `never` — and `missingUnits` lists it (a pending fan-out, not an error, #408) |
| every changed unit has a record, and some record's `contentHash` differs from the unit's current hash | `stale` |
| every changed unit has a record and every hash matches | `in-sync` |

Partial coverage is **never** `in-sync`: a release that changed two units and a
surface that confirmed only one still owes the other, and the plan says so.

**Private units are not publishable (D27).** A changed unit whose entry is
`private`/`unlisted` is omitted from the fan-out and reported separately as
`notPublishableUnits` — never as `never` (which means missing) and never as
`in-sync`. `pasco presence` and `pasco release plan` read the public projection; a
release that changed only private units has no public fan-out and says so.

A surface the ledger cannot address (a `repo-meta`/`distribution` slug outside
the platform enum) therefore reads `never` — the honest v1 answer: the plan names
what must be touched, and extending the ledger's surface key to non-profile
surfaces is a separate contract change, never a state invented here.

### 22.3 The commands

`pasco presence [--json]` — the daily board (option B): one row per surface at
the newest release that declares it, with kind, derived state, release id and
version, plus the state counts. `pasco release plan [<id>] [--json]` — the launch
view: the ordered fan-out (`repo-meta` → `profile` → `distribution`, then slug),
each surface's state, and the per-kind factual spine. Both are offline,
deterministic and read-only (contract: §7.8).

### 22.4 Where the copy lives

The engine emits the factual spine and the order; the **judgment** per channel —
angles, character budgets, membership/announcement norms — lives in `skills/`
(rule 7 + D9). The first non-profile presence skill is `skills/github-repo-meta/`
(`playbook.md` + `checks.yaml`), covering the repo's own metadata surface.

### 22.5 Scope boundary (v1)

- No publishing, no network, no scheduler: the plan is a read, `--mark` remains
  the only fan-out closer (and only for profile-platform surfaces).
- `releases[]` composes the ledger; it does not replace `deployments`.
- Milestone naming follows the decision: M4 is the **presence surfaces (profile
  bodies)** milestone and M5 the **presence consumption** milestone (§12) — no
  new loose milestone.

## 23. Achievements — the impact log (D24 detail, issue #446)

Schema v1.16 adds the root `achievements[]` block: **one log of results**, not a
per-row outcome list. The block answers a question the contract could not ask
before — *what changed?* — where `experience[].highlights` says what was done
(free text: no value, unit, baseline, target or link) and `projects[].evidence[]`
says what can be proven (project-scoped, and requiring a public `source`, so an
internal outcome has no home).

The block is the **typed log of the record** (D25): v1.16 shipped the shape, the
derived status and the read view; S2/S3 add the **capture path** (`pasco log`,
§23.6) and the **retrieval by period** (`pasco achievements --since/--until`,
§23.5) — never a second log and never a renderer.

**D27:** `visibility` stays required in this block; `pasco log` writes `private`
unless `--visibility public` is explicit. A private achievement is part of the
record and visible to the local `pasco achievements` view, but never to renderers,
JSON-LD or the default export.

### 23.1 The shape

| Field | Required | Meaning |
|---|---|---|
| `id` | yes | `$defs/entryId`; unique per block (core-checked, load fails on a duplicate). |
| `statement` | yes | `$defs/langMap`; one sentence, the human-readable result. Authored, never generated. |
| `kind` | yes | `metric` or `milestone`. A `metric` row REQUIRES `metric`; a `milestone` row REQUIRES its absence (enforced by core and the CLI, never by `if/then`). An award belongs in `credentials[]` — the achievement references it. |
| `metric` | when `kind: metric` | `{ value?, target?, baseline?, unit, direction? }`. `unit` required; the numbers are optional and their combination IS the status. `direction`: `increase` \| `decrease` \| `maintain`; **absent = `increase`** — a declared default, never inferred from the baseline. |
| `refs` | no | `block:id` strings — `experience` \| `projects` \| `publications` \| `education` \| `press` \| `credentials` \| `artifacts`. Resolved by core: a dangling ref fails `load`. |
| `source` | no | `$defs/url` — a public pointer. |
| `artifactId` / `credentialId` | no | `$defs/entryId`; resolved by core. |
| `basis` | yes | `measured` (instrumented/documented) · `estimated` (derived from partial data) · `reported` (the person's own account) · `attested` (a third party confirms). |
| `date` | no | `$defs/date`; when the result was achieved or measured. |
| `visibility` | yes | `public` \| `unlisted` \| `private`. Required **in this block**: internal metrics are common and must not become public by omission. |

One root log rather than per-row `outcomes[]`: `refs` attach a result to the
units it belongs to, so one result is written once and read from several rows.

The root property carries **no `minItems`**: `load()` normalizes an undeclared log
to `[]` and `pasco export profile` emits that array (the loaded-shape rule every
list root follows), so `achievements: []` must stay schema-valid: the exported
payload always materializes the array, and "declare the block only when you have
rows" is an authoring convention, not something the loader enforces. (`faq[]` keeps its 3–20 floor because it is a *surface* with a
declared minimum, not just a list.)

### 23.2 Status is derived, never stored

One core function (`achievementStatus()`) answers for every reader — the CLI, a
future renderer, a consumer of `export profile`:

| Shape | Status |
|---|---|
| `metric.target` present, `metric.value` absent | `planned` |
| `metric.value` present, `metric.target` absent | `measured` |
| both present, direction met (`increase`: `value >= target` · `decrease`: `value <= target` · `maintain`: `value === target`) | `achieved` |
| both present, direction not met | `partial` |
| `kind: milestone` | *no status* — a point event has no progress |
| `kind: metric` with neither number | *no status* — nothing to plan, nothing to measure |

Storing the status would let it disagree with the numbers it describes (§20.1's
derived-never-stored rule). A planned row is a **goal**: it appears in the log and
in `pasco achievements --targets`, never as a rendered achievement.

### 23.3 Evidence posture — capture first, prove later

`basis` is the honesty field, not a gate. `reported` is first class: the log is
useful before the proof exists, and a false claim of proof is worse than an
honest account of one. `pasco audit` treats a **public** `measured`/`attested`
row with no pointer (`source`/`artifactId`/`credentialId`) as `unsourced-claim`
(WARN, the existing class); a public `reported`/`estimated` row is not a finding;
a `private` row is outside the public audit surface. With D27, `pasco audit`
defaults to the SSOT (including private rows) for the local diagnostic, and
`--public` restricts it to the publishable view; a private row is never a public
finding.

### 23.4 Integrity (post-Zod, core — `load` fails)

- duplicate `achievements[].id`;
- a `refs[]`, `artifactId` or `credentialId` that does not resolve (the same class
  as a dangling `artifactRefs`);
- `kind: metric` without `metric`; `kind: milestone` with one;
- a **public** achievement pointing at a `private`/`unlisted` credential or
  artifact — the §18.5 leak rule, through the dedicated fields **and** through
  `refs[]` (the ref is what a renderer groups the row by);
- non-numeric `value`/`target`/`baseline` is a schema failure (Zod).

`basis: attested` with no pointer is deliberately **not** a load failure: it is a
posture, and blocking capture would recreate the gap the block exists to close.

### 23.5 The commands

**Retrieval.** `pasco achievements [--targets] [--since <YYYY-MM-DD>] [--until <YYYY-MM-DD>] [--json]`
— read-only, offline. The human view groups by the first `ref` (rows without refs
under `Unattached`, last) and prints the derived status, the statement, the
formatted metric, the `basis` and the pointer. `--targets` prints only `planned`
rows (the goal view).

`--since`/`--until` filter `achievements[].date` with **both boundaries
inclusive**; each bound may be declared alone (a one-sided open range). The two
filters are ANDed: `--targets` selects the planned rows and `scope.undated` is
counted on that status-filtered set (a date-less row is a goal only if it is
planned), then the range keeps the dated rows inside it — plus, in the goal view
only, the date-less goals. A range that matches nothing AMONG THE DECLARED ROWS
is NOT an empty log: the text prints the range and the count instead of the
add-file hint (an actually empty log keeps that hint). An invalid `$defs/date`, an
impossible calendar date or `since > until` is exit 2 — never a silently empty
range.

A row **without `date` is never lost** (D19: no wall clock, §23.6): `scope.undated`
counts the rows without a date in the status-filtered set. In the log view a
declared range does **not** return them (they cannot be placed in it) and the
text prints the count; under `--targets` they ARE returned (a goal is date-less by
nature) and counted in `undated`. Without a range, `undated` counts the rows the
view returned. A private row is part of the local retrieval (D27): visibility is
never a filter here — the public projection is `pasco export profile`.

`--json` emits `{ schemaVersion: "1", scope: { total, planned, measured, achieved,
partial, undated }, achievements: [{ …row, status }] }`, where each row carries
its derived `status` (`null` for a milestone) and `scope` counts the rows the view
returned — the `pasco audit` shape discipline: "nothing measured" must be
distinguishable from "clean". `undated` is an **additive** key of v1: no field was
removed or renamed, so a consumer of the frozen shape keeps working. Exit `0` on a
successful read · `1` the workspace fails to load · `2` an invalid range.

### 23.6 The capture path

`pasco log --statement <text> --kind metric|milestone --basis <basis> [options]`
writes ONE schema-valid row to `facts/achievements.yaml` and prints its derived
status. `--basis` is required (the honesty field is the price of entry, §23.3);
`--visibility` defaults to `private` (D27) and is printed in both views.

| Flag | Rule |
|---|---|
| `--statement` | required, one line; becomes `statement.en` (the schema allows more langs, the capture path writes one). |
| `--kind` | required (`metric` \| `milestone`). |
| `--unit` | required for `kind: metric` — the ONLY required metric field (the amendment of #496): `target` without `value` is a `planned` goal and `value` without `target` is a `measured` result. |
| `--value`/`--target`/`--baseline` | optional finite numbers; their combination IS the status (§23.2). |
| `--direction` | optional `increase` \| `decrease` \| `maintain`; absent = `increase`. |
| metric flags on a `milestone` | `--unit`, `--value`, `--target`, `--baseline` or `--direction` with `--kind milestone` is **exit 2**, nothing written (the `kind` ↔ `metric` invariant, §23.4). |
| `--date` | optional; **no clock is read** (D19). Absent = the row is `undated` (the key is not written); a malformed or impossible date is exit 2. |
| `--ref` | repeatable `block:id`; resolved by `load()` (a dangling ref is exit 1). |
| `--source` | optional `http(s)` URL (`$defs/url`). |
| `--artifactId`/`--credentialId` | optional `$defs/entryId`; resolved by `load()`. |
| `--visibility` | optional `public` \| `unlisted` \| `private`; default `private`. |
| `--id` | optional; without it the id is **deterministic** from the statement + date (`ach-<slug>[-<date>]`, `-undated` when date-less). A collision — declared or derived — is **exit 1 with nothing written**: capture never overwrites a row. |

The write is atomic: the new text goes into a temp copy of `facts/`, the same
`load()` (schema + ledger + registry integrity) validates it, and only then is the
real file replaced by an atomic rename under the `facts/.pasco-edit.lock` that
`pasco edit` uses. An invalid input never reaches disk. Appending to an existing
`achievements.yaml` **preserves every existing byte when the root is a block
sequence** — comments and layout survive by construction; a missing file is
created with a header (the `--create` pattern of #435, never invented facts). The
ONLY replacement is an EMPTY root — the flow
token `[]` or a null-valued document (`null`, `~`, `---`) — whose token must make
room for the block rows; a same-line comment there is kept on its own line. A
non-empty flow-style root (`[ { … } ]`) is refused with exit 1: the capture path
appends block rows and never re-serializes a document.

### 23.7 Non-goals (v1.16)

- No inference or backfill from `experience`/`projects`: the log is authored, not
  generated; a lost number is not reconstructed.
- No renderer/CV integration (v1.16 ships the contract, the checks and the log
  view); a CV pipeline that consumes it lives outside this repo — a **view
  consumed outside** (D26, D25), pinned to the export's `source.commit`.
- No reminders, notifications or goal-tracking workflow.
- No per-row `outcomes[]` duplicate (rejected in D24).
- No change to `projects[].evidence[]` semantics.
- No stored `period` window and no `statement` length cap in v1.16: `--since`/
  `--until` is a query over `date`, not a field, and a renderer truncates a
  statement — the schema does not cap it.

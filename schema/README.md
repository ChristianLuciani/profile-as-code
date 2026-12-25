# schema/ — the contract (D3)

`profile.schema.json` is the **single source of contract truth** for a profile-data
workspace (JSON Schema, draft 2020-12). Per D3, JSON Schema is the contract source and
**Zod schemas are generated from it** in `packages/core` — never hand-written in parallel.

## Published contract for consumers without the engine (#348)

A consumer that only validates a profile does not need the CLI. The released
identity of this schema is **URL + sha256**, recorded in
[`consumer-contract.json`](consumer-contract.json): the immutable copy at a
published tag (tag-pinned raw URL) and the committed `current` bytes (sha256 +
`$id` version). **The current v2.0 bytes are not published at a tag yet**
(`current.published: false`, `artifact: null`; its `note` names the checkout);
`released` names `v0.5.0` — the last published artifact, schema **v1.16**. The
earlier artifact — schema **v1.15 at `v0.3.7`** — has no `achievements[]` and
stays valid forever for a consumer that pins it.
`node
scripts/schema-contract/check.mjs --check` verifies both blocks offline; a schema
edit that forgets the manifest fails CI. The reading guide — how to fetch/verify,
and what structural validation does **not** cover — is
[`docs/SCHEMA-CONTRACT.md`](../docs/SCHEMA-CONTRACT.md) (SPEC §7.7).

> Status: **v2.0** · The schema implements §6 of `docs/SPEC.md` as an executable contract.
> v1.x is **additive** (semver minor): every earlier workspace still validates unchanged.
> v2.0 is a **major** because it changes a default: `visibility` on `credentials[]`,
> `artifacts[]`, `projects[]` and `experience[]` is optional with **absent = `private`**
> (D27, issue #498) — publication is an explicit act. A workspace written under the old
> rule (`absent = public`) keeps its output by running `pasco migrate` once, which writes
> `visibility: public` on every row that lacks the field (idempotent; comments and layout
> preserved). `pasco doctor --contract-delta` reports the rows still missing it.
> `achievements[]` keeps `visibility` **required**. `identity`, `bios` and `headlines`
> carry no field and stay public.
>
> New in v1.16 (D24, issue #446): `achievements[]` — the career impact log. One root
> block, never per-row `outcomes[]`: each row states a result (`statement`), classifies
> it (`kind`: `metric` | `milestone`), carries the numeric shape (`metric`:
> `value`/`target`/`baseline`/`unit`/`direction`) and points at the units it belongs to
> (`refs`, `block:id`). `basis` (`measured` | `estimated` | `reported` | `attested`)
> declares HOW the result is known — capture first, prove later — and `visibility` is
> **required**, so an internal outcome never becomes public by omission. The status
> (`planned` | `measured` | `achieved` | `partial`) is **derived** at read time by
> `achievementStatus()`, never stored; a `target` without a `value` is a plan. Optional
> and additive: a workspace without `achievements[]` validates and renders byte-identically.
> `pasco log` is the capture path (writes one row, `visibility: private` by default,
> no clock: an absent `--date` is `undated`), `pasco achievements [--targets]
> [--since <date>] [--until <date>]` the read-only view (inclusive range; date-less
> rows reported as `undated`, never dropped), and a public `measured`/`attested` row
> with no pointer is an `unsourced-claim` WARN in `pasco audit`.
>
> New in v1.15 (D23, issue #262): `releases[]` — the release event (`id`, `version`,
> `date`, `summary`, `changedUnits[]`, `surfaces[]`) that `pasco presence` and
> `pasco release plan` read. Optional: a workspace without it validates unchanged.
>
> New in v1.14 (issue #349): `publication.kind` — the closed output classification
> (`journal-article` | `preprint` | `conference-abstract`). `peerReviewed` is **derived**
> from `kind == journal-article` and never stored; a row without `kind` validates and renders
> exactly as before, and a consumer that needs counts requires the field rather than
> inferring it from the free-string `venue`.
>
> New in v1.13 (issue #334): `identity.nationality` — the ISO 3166-1 alpha-2 code (uppercase, e.g.
> `VE`), asserted by `^[A-Z]{2}$`; emitted on the Person entity JSON-LD as
> `nationality: { "@type": "Country", identifier }`. A `flavor: brand` workspace may declare
> it (identity is shared) but the Organization JSON-LD carries no `nationality` property —
> schema.org defines nationality on `Person`.
>
> New in v1.12 (issue #333): `projects[].artifactRefs` — the third reference site (publications
> and press were the first two) — so a project names the work behind it and
> published-vs-in-development is **derived** from `artifacts[]` (`visibility: public` +
> `locator.url`), never stored (§15.3/§20.1).
>
> Earlier minors: v1.10 (issue #288) added the
> answer-engine surface — `identity.definition` (the canonical per-language definition, ≤ 160
> chars per value, must contain the entity name — the name check is a geoCheck rule, #289) and
> root `faq[]` (3–20 citable Q&A pairs, `q` ≤ 90 and unique per workspace, `a` ≤ 320, optional
> `$defs/url` `source`); the same minor completed the version label of the §19.5 certification
> additions (issue #132 — they shipped under the v1.9 URI). For the earlier minors, see the `$id`'s
> description and the CHANGELOG.

## URL scheme rule (issue #53)

Every URL field validates through the single `$defs/url` node, which carries
`pattern: ^https?://` **on top of** `format: uri` and `minLength: 7`:

- **http(s) only.** `format: uri` alone admits non-http schemes (`javascript:`,
  `data:`, `vbscript:`). Renderers emit SSOT URLs verbatim (§15.4/§18.4: markdown
  links, JSON-LD `sameAs`/`hasCredential.url`, badges), so the scheme is validated
  once at the boundary — renderers need zero per-emit filtering.
- **Single-source discipline.** All URL fields (`identity.links[]`, `photo`, `logo`,
  `socialHandles[].url`, `newsletter.url`, `podcast.url/rss`, `press[].url`,
  `publication.url`, `evidence[].source`, `projects[].links[]`,
  `credential.verifyUrl`, `artifacts[].locator.url`) inherit the rule via `$ref` —
  no per-field copies, no per-renderer allowlist.
- **Case-sensitive.** JSON Schema `pattern` is ECMA-262 regex without flags; an
  uppercase scheme (`HTTPS://…`) fails validation loudly (D12 fail class).
- **Negative fixture:** `scripts/schema-check/fixtures/invalid-bad-url-scheme.json`
  (a `javascript:` link must be rejected); load-side behavior is asserted in
  `packages/core/tests/load.test.ts` (URL scheme boundary describe).
- **The contact email is NOT a URL field (v1.5, issue #71).** `mailto:` stays rejected in
  `identity.links[]` (D12) — the email lives in `identity.email` as a fact (pattern
  `^[^@\s]+@[^@\s]+\.[^@\s]+$`, negative fixture `invalid-bad-email.json`). Renderers emit
  it as a mailto: href in the Links section (output-only) and as the JSON-LD `email`
  property; `sameAs` stays page-URLs-only (SPEC §6/§15.4).

## How content files map to the profile

`pasco load(workspace)` reads `facts/*.yaml`, **merges** them into one Profile object and
validates the result against this schema. File → root property mapping:

| File (facts/) | Root property(s) | Notes |
|---|---|---|
| `identity.yaml` | `identity` | Required at profile level (the GEO anchor). v1.5 (issue #71): `email` — the contact email as a fact (NOT in `links[]`; renderers emit a mailto: href + JSON-LD `email`). v1.6 (#103): `links[].role` — `identity` \| `realization` \| `aggregator` (see §15.4). v1.13 (#334): `nationality` — ISO 3166-1 alpha-2 code, emitted as Person JSON-LD `Country.identifier` (no `nationality` property on the Organization JSON-LD for brand) |
| `flavor.yaml` | `flavor` | v1.1 (D15): `person` \| `brand`. **The file value IS the root value** — a bare scalar (`brand`), not a key:value map. `newsletter`/`podcast` are flavor-neutral (#481) |
| `socialHandles.yaml` | `socialHandles[]` | v1.1 (brand): handle matrix (platform → handle + `status: claimed\|pending`) |
| `newsletter.yaml` | `newsletter` | v1.1 (flavor-neutral #481): the identity's newsletter surface (Substack/Ghost) |
| `podcast.yaml` | `podcast` | v1.1 (flavor-neutral #481): the identity's podcast (Spotify/RSS) |
| `press.yaml` | `press[]` | v1.1 (brand): media mentions |
| `audiences.yaml` | `audiences` | v1.1 (brand): reader profiles |
| `positioning.yaml` | `positioning` | Statement, audience angles, GEO intent |
| `bios.yaml` | `bios[]` | Generated + curated; variant chosen lives here |
| `headlines.yaml` | `headlines[]` | Per platform+lang |
| `skills.yaml` | `skills[]` | With `geoKeywords` + `platformWeights` |
| `experience.yaml` | `experience[]` | start/end as facts (dates are language-independent); v1.1: role langMap, highlights string[] — org stays invariant string (proper noun); v2.0 (D27): optional `visibility` (absent = private) |
| `education.yaml` | `education[]` | v1.1: formal education (degree/institution/start/end/note) |
| `languages.yaml` | `languages[]` | v1.1: spoken languages (code + level) |
| `projects.yaml` | `projects[]` | With `evidence[]` (verifiable claims); v1.12 (issue #333): `artifactRefs[]` names the work behind the row — publication truth is derived from `artifacts[]` (§15.3), never stored; v2.0 (D27): optional `visibility` (absent = private) |
| `publications.yaml` | `publications[]` | DOI/ORCID resolvable → GEO citability; v1.14 (issue #349): optional `kind` (`journal-article` \| `preprint` \| `conference-abstract`) classifies the output — `peerReviewed` is derived from `kind == journal-article`, never stored |
| `keywords.yaml` | `keywords` | SEO per platform + GEO associations/claims |
| `checks.yaml` | `checks[]` | User-level rules; unioned with skill `checks.yaml` |
| `active.yaml` | `active` | Which variant is LIVE per platform (D11) |
| `deployments.yaml` | `deployments` | v1.3 (D18): per-entry deploy ledger — ledgerKey → surface → `{deployedAt, contentHash, source}`. Key space: root block names (`identity`/`positioning`/`keywords`) or `block:key` composites (`bios:…`, `headlines:…`, `skills:…`, `socialHandles:…`, `experience:<id>`…). Only `pasco` mutates it (`--mark` / deploy commands, D14) |
| `credentials.yaml` | `credentials[]` | v1.4 (D17): third-party attestations (certificate/title/award/patent) — issuer, verifyUrl, issued/expires, `visibility` (§18; v2.0: optional, absent = private); v2.0 (D32, #556): optional `verifyMode` (`direct` \| `lookup` \| `request`, absent = `direct`) declares the STRENGTH of the pointer — `lookup`/`request` are not emitted as proof (§18.4, §18.9). Naming discipline: never called evidence (§18.1) |
| `artifacts.yaml` | `artifacts[]` | v1.4 (D17): works/media (portfolio/gallery/showreel/dataset/document/code) — `locator: {url \| path}` (capability matrix §18.3), checksum, license, tags, `visibility` (v2.0: optional, absent = private) |
| `faq.yaml` | `faq[]` | v1.10 (issue #288): the citable answer surface — 3–20 fact pairs (`id` §19.2 shape; `q` ≤ 90 per value + unique per workspace, core-check in geoCheck v2 #289; `a` ≤ 320; optional http(s) `source` = an answer with no pointer is a claim). Projected as a `FAQPage` JSON-LD node (#316) **only** when `faq[]` is present — never an empty one |
| `releases.yaml` | `releases[]` | v1.15 (D23, #262): the release events — `{id, version, date, summary?, changedUnits[], surfaces[]}`. `changedUnits` are §19.2 ledger keys, `surfaces` are `platforms/registry.yaml` slugs of any RELEASE `kind` (profile · repo-meta · distribution) — an `identity` row is refused as a release surface. The fan-out state is DERIVED from the ledger at read time; a workspace without `releases[]` validates unchanged |
| `achievements.yaml` | `achievements[]` | v1.16 (D24, #446): the impact log — `{id, statement{lang}, kind: metric\|milestone, metric?, refs[], source?, artifactId?, credentialId?, basis, date?, visibility}`. `refs` are `block:id` (`experience`/`projects`/`publications`/`education`/`press`/`credentials`/`artifacts`) and a dangling one fails `load`; `basis` declares how the number is known; `visibility` is required. The status is DERIVED (`achievementStatus()`), never stored |

Files are optional (a fresh user may start with `identity.yaml` only); the schema only
requires `identity`. Unknown top-level properties **fail validation** (`additionalProperties:
false`) — that IS the "fail on schema" side of D12.

## Validation semantics (`pasco validate`)

1. **Schema** — merged profile must conform to `profile.schema.json`. Violations → **FAIL**
   (exit code 1) and a precise path + message per error. Each violation carries
   `{ path, message, hint?, expected?, actual? }`: enum refusals name one nearest
   value (a long enum never dumps inline), length refusals name both numbers, and
   a bounded remedy table names the better field when one exists — the refusal
   contract lives in SPEC §7.13.
2. **Drift (facts)** — cross-platform contradictions (same date/role/paper written differently
   on two surfaces), link duplication outside `identity.links`, `start > end`, unresolved
   DOI/ORCID. → **WARN** (exit 0) — D12: users may have different intents per platform.
   v1.1 (brand): the handle-matrix rules run here too (`drift/duplicate-handle`,
   `drift/handle-claimed-not-linked`, `drift/handle-host-mismatch`) — offline and
   deterministic; live reachability ships in `skills/github-org/checks.yaml` (`url-live`).
3. **GEO** — `geoCheck`: fact consistency score, semantic-association coverage, structured-data
   readiness. Brand workspaces emit `schema.org/Organization`; person workspaces keep `schema.org/Person`.
   v1.6/§15.4: `sameAs` = the `role: realization` links + claimed handle urls (before v1.6 it was
   every `identity.links` entry), `@id` from the `role: identity` link. → report, not a gate.
4. **Ledger integrity (v1.3, D17 §18.2 — post-Zod, same FAIL class as schema)** — checks the
   generated Zod cannot express: duplicate `id` per row block; ambiguous composite key
   (`bios:*`, `headlines:*`, `skills:*`, `socialHandles:*`) **when the ledger addresses it**;
   ledger keys outside the §18.2 key space; surfaces outside the D16 enum. The JSON Schema
   declares the key constraints via `propertyNames`, but gen-zod drops `propertyNames` —
   core re-checks, so `pasco validate` and `scripts/schema-check` enforce one behavior.

## Rules enforced by the schema

- **i18n (D8/§11):** every text block is a `langMap` with `en` **required**. `es`/`fr` optional.
- **URLs only from `identity.links`:** renderers/skills never invent URLs; a URL that appears
  elsewhere must exist in `identity.links` or it is a drift warning.
- **GEO anchors:** `positioning.geo.semanticAssociations` 3–5 items; `projects[].evidence[]`
  claims carry a resolvable `source` + `verified` date.
- **Checks catalog:** `rule` is an enum (`max-chars`, `min-chars`, `url-live`, `fact-present`,
  `geo-consistent`, `lang-present`, `link-in-identity`) — the same catalog used by
  `skills/<platform>/checks.yaml`, so `pasco check` runs the **union** of user + skill checks.
  v1.1 (brand): `handle-claimed` and `handle-consistent` join the catalog.

## Non-goals of the schema

- No cross-field relational rules (start ≤ end, DOI format vs ORCID match) — JSON Schema
  can't express them; they live in `core.driftCheck`/`geoCheck` (documented in SPEC §7).
- No per-platform text requirements (limits, min lengths) — those come from each platform's
  **skill** (limits change; the contract doesn't hardcode them).
- No variant bodies — variants live in the workspace variants store; `active` only records
  the chosen id (D11).

## Versioning

- The schema is versioned by directory: `schema/v1/…` when v2 arrives (breaking changes only).
- Additive changes (new optional fields) can land in v1; `additionalProperties: false`
  guarantees unknown fields never silently pass.
- **v1.1** (in this file, additive): brand flavor (D15/§17) — `flavor`, org identity
  variant, `socialHandles`/`press`/`audiences`, brand platforms,
  `handle-claimed`/`handle-consistent` rules. `newsletter`/`podcast` are flavor-neutral
  (#481): a person workspace may declare them. Every v1 workspace still validates.

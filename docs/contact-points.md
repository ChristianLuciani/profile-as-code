# Contact points — role mailboxes as typed facts (decision record, #591)

**Status: PROPOSAL — not ratified.** The contract, once ratified, lives in `docs/SPEC.md` §5 (one
row) and this document is the record of the *why*: the gap it closes, the invariant that rules the
design, the options discarded and **the price the user pays for it**. Once the row exists it becomes
the single source and this page stops restating the grammar, the checks or the CLI — that is the
`docs/fact-selection.md` genre. **While it is a proposal, §3–§4 are the only place the shape exists,
which is why this record is longer than a ratified one.** Ratification trace:
[#591](https://github.com/ChristianLuciani/profile-as-code/issues/591).

Covers: why one `identity.email` cannot model a brand's outward-facing mailboxes; the typed
purpose/address pair; what the engine does and does not validate; what the entity emits; the cost
imposed on the user; the deferred multi-entity extension.
Does not cover: implementation (no code lands with this record), renderer layout beyond the emission
rule, JSON-LD emission details beyond the decided shape, the messaging-surface epic (`#563`).
as_of: 2026-12-11.

## 1. The gap: one email field, N functions

A brand is not a person with a nicer logo. A person has *one* contact address; a company has
**mailboxes with a purpose** — `legal@`, `billing@`, `support@` — that face outward and are
**operationally indispensable to register**. The contract models the person case and calls it done:

| Declared | Implemented | Evidence |
|---|---|---|
| the contact email is one fact | `identity.email?: string` — a single optional string | `packages/core/src/types.ts:213` |
| it reaches structured data | one `email` property on both branches, never a `contactPoint` | `packages/core/src/structured-data.ts:206`, `:253`, `:282` |
| entity projection | `entity: { id, type, name, sameAs, email }` — one address | `docs/SPEC.md` §7.2 |
| the org README shows contacts | one `mailto:` row, unlabelled, first in `## Links` | `packages/renderers/github-org/src/index.ts:193-207` |
| the roadmap already declared the cause | contact channels had no agreed taxonomy, and `identity.email` was a patch over that crack (#71) | [`ROADMAP.md`](ROADMAP.md), "Lo que este roadmap NO incluye" |

So the brand dogfood that opened #591 did not find a missing field. It found the **second consequence
of a crack the roadmap had already declared**: one address cannot say *which* address, and the human
reading the inbox is doing routing that the source of truth never recorded.

## 2. What a role mailbox is — and what it is not

This is the invariant that rules the design, argued before it is assumed.

- **It is not a surface.** `#563`/D33 decided that a messaging channel enters as a publishable
  surface — a member of the shared platform enum, with a claim model (`pending`/`claimed`), an icon
  and a cap. A mailbox has none of those: nobody "claims" `legal@`, there is no profile body to
  deploy, and the address is not a page. Copying the surface shape would import machinery that does
  no work here.
- **It is not completeness.** Structured-data completeness asks *"is the entity describable?"*. This
  asks *"through which door does each class of external request arrive?"*. Folding it into the
  ratio would turn a governance fact into a score.
- **It is not an address book or a CRM.** It holds no people, no recipients, no routing rules and no
  history. It is one row per **function**, owned by the entity, published or not by its own decision.
- **It is a disclosure endpoint typed by purpose.** That is the positive definition, and it is why
  the type is the payload: `legal@` and `billing@` are not two addresses, they are two *obligations*
  with an address attached.

## 3. The model

`identity.contactPoints[]`, additive (the next schema minor — `PROFILE_SCHEMA_VERSION` reads `2.0`):

```yaml
identity:
  email: commercial@acme.example          # unchanged: the canonical contact (v1.5/#71)
  contactPoints:
    - { type: legal,    email: legal@acme.example,    visibility: public }
    - { type: billing,  email: billing@acme.example,  visibility: public }
    - { type: security, email: security@acme.example, visibility: private }
```

- **Typed pair, not an array.** `emails: string[]` loses the only thing that makes the record
  useful: a flat list cannot say which address is the legal one. The unit of the fact is
  (purpose, address).
- **Closed enum, 8 values:** `general · legal · privacy · billing · support · press · security ·
  careers`. The list is a *taxonomy of doors*, not of people: those eight exist in every company, so
  the enum stays small. Growth is cheap and additive: the `platform` enum took new members in v1.2
  (Postiz parity), v1.7 (`kofi`), v1.8 (four creator-monetization platforms) and v1.9 (`hotmart`) —
  one reviewed row each, no migration (D16).
- **One row per type.** Two `legal@` is a contradiction, not a feature; JSON Schema cannot express
  it, so the core check does (same precedent as row-id uniqueness).
- **The type is machine; the label is language.** The mailbox list that opened this issue mixes
  three languages at once (`legal`, `contato`, `suporte`, `pagos` — #591): proof that the stored
  value must be language-neutral and the rendered label a per-language map. Storing the label as the
  type (`type: "Pagos"`) passes nothing downstream.
- **`identity.email` survives as the canonical.** It keeps feeding `email` in JSON-LD and the `entity`
  projection, and keeps its place in the completeness ratio — so a workspace without `contactPoints`
  is byte-identical. It does not gate `ready`: `identity.name` alone does, so nothing here can start
  suppressing a block that already validates.
- **`contactPoints` moves no score.** It does not enter the structured-data completeness ratio and
  does not gate `ready` — it is a governance fact, not entity completeness. A brand is not a worse
  entity for being small, and a mailbox is not a schema.org field the engine is missing.
- **`visibility` is per row and required.** See §5, cost 3.

## 4. What is validated — and what is not

Each layer is a promise the company leans on, so the boundary is stated explicitly.

| Layer | Rule | Effect |
|---|---|---|
| Schema | `type` ∈ enum · `email` matches the v1.5 pattern · `visibility` ∈ enum · `identity` is `.strict()` | **fails `validate`** (D12: facts warn, the contract fails) |
| Core | one row per `type` | **fails `validate`** (JSON Schema cannot express it) |
| Drift | the address host must be a host the company declares as its own (`billing@gmail.com` on a brand that says `acme.example`) | **WARN** from the drift layer (D12: facts warn, the contract fails), computed offline with the *same host comparison* the handle matrix already does (`drift/handle-host-mismatch`, `drift.ts:208`) — not the same `audit` class: `audit` files that code under `contradiction`, a FAIL class. *Which* declaration defines "its own" (the `role: identity` link's host, `identity.email`'s domain, a declared list) is an implementation decision, not settled here |

**What is emitted (the JSON-LD half).** `email` keeps carrying the canonical address; each `public`
row also becomes a `ContactPoint` node whose `contactType` comes from a fixed map in code (`billing` →
`billing support`, `support` → `technical support`, the rest as free text, because schema.org's
suggested list contains no `legal`, `privacy`, `security` or `press`). No `@id` is invented, and a
`private` row never reaches the projection (D27). Mapping `legal` onto the nearest suggestion
(`customer service`) is refused: a `contactType` that says what it is not is a false claim.

**What is not validated, on purpose:** deliverability (no MX, no SMTP, no "verified"), whether the
mailbox exists, whether a human reads it, or whether the legal entity accepts notifications there.
The engine validates **form, coherence and exclusivity of purpose** — never truth. This is a
register of **declared intent**, not a verified legal-notice address, and calling it the latter would
be a promise the product cannot keep.

## 5. The price

The user asked for the reasoning to carry its cost in plain language. This is that section: five of
these are friction *by design*, and one is a real limitation.

| # | What the user pays | Why it is worth it |
|---|---|---|
| 1 | **A vocabulary that is not theirs.** A company whose mailbox is `comercial@` or `hola@` must fit it into `general`/`billing` — or wait for a release | The reader gets a machine-readable org chart; the declarer gives up their naming. Rigidity is paid by the author, not by the audience |
| 2 | **A hard failure on vocabulary.** A misspelled `type` blocks `build` instead of warning | Coherent with D12 — but it inherits `#569` (a schema error that does not say how to fix itself): the remediation message is part of this slice, not a follow-up |
| 3 | **One explicit decision per row.** `visibility` is required, so declaring `billing@` is not enough — you must say whether the world sees it | Publication by omission is the leak D27 closed. A role mailbox published by default is phishing surface |
| 4 | **One address per type.** A group with two legal entities cannot express `legal-ec@` + `legal-es@` in one workspace | See §6: the answer is a workspace per entity, not a field. Named here so nobody discovers it as a surprise |
| 5 | **No brand voice.** The rendered label is the engine's ("Email (billing)"), not the company's copy | Consistent render, zero per-workspace phrasing. Prose belongs to a surface skill, not to a fact |
| 6 | **A limitation, not friction:** the engine never verifies that the mailbox works | The honest trade for an offline, deterministic engine (SPEC §7 — commands are offline and deterministic; D19 is the assets bundle, not this rule). The alternative is a network dependency and a promise the engine cannot keep |

Why this rigidity is cheap *in this case*: **a role mailbox outlives the person behind it.** `legal@`
does not change when the team changes; the human does. A stable field fits a stable fact. The same
rigidity would be intolerable on `identity.email` (personal addresses change, and free-form is
correct there) and is almost free on a functional mailbox.

## 6. Deferred: multi-entity (`area`), and why not a new flavor

A mailbox can be per legal entity or jurisdiction (`legal-ec@`, `legal-es@`). That is real — and it
serves a **multi-market company**, not the simple one-market company this slice is for. So it does
not ship.

It also does **not** ship as a flavor. `--flavor corp` would reopen three ratified positions at once:
D15 (the flavor changes *which blocks/checks apply*, not what the contract can say), `#481` (a block
is not a flavor difference) and D33 (no flavor is a gate; the enum is shared). It would also cost a
scaffold, a renderer, checks and skills for a difference that is **data**, not shape. The cheap
deferral is an **optional `area` field on the row**, additive, with its reopening trigger written
down: *the first workspace that declares two legal entities in one market.*

## 7. Alternatives discarded

| Alternative | Rejected because |
|---|---|
| `emails: string[]` | loses the purpose, which is the whole record; cannot express "one legal mailbox" |
| free-text `type` | no uniqueness, no i18n label, no stable render order, and the drift rule loses its subject — a free type is a comment |
| one row per mailbox in `socialHandles` | the `wa.me` mistake of D33: no claim model, no icon, no cap, and it publishes by mere presence |
| a boolean/attribute flag on `identity` | D33 already rejected the flag shape: no purpose, no cap, no maintainable surface |
| one `## Section` per mailbox type in the org README | turns a fact into page layout: eight headings for a two-mailbox brand, and every renderer would re-derive the order. Labelled rows in the existing Links section carry the same information |
| making it `flavor: brand`-only | `#481`/D33: a block is not a flavor difference. The schema stays flavor-neutral; surfacing it in the brand on-ramp's scaffold is a separate doc gap (#567) |
| entering the completeness ratio | a governance fact is not entity completeness; it would score a brand worse for being small |
| `contactType` = the nearest schema.org suggestion | mapping `legal` → `customer service` is a claim that says what it is not. Free text is honest; the suggestion list does not cover `legal`, `privacy`, `security` or `press` |

## 8. Single source

This record explains; it does not legislate. Once ratified, the decision is one row in
`docs/SPEC.md` §5, the field set is in §4/§17, and this document is cited from that row — the same
discipline `docs/fact-selection.md` (D22) follows. A change to the decision edits SPEC first; this
page follows.

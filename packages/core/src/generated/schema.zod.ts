/**
 * AUTO-GENERATED from schema/profile.schema.json — DO NOT EDIT BY HAND.
 * Contract source (D3): JSON Schema 2020-12 -> Zod.
 * Regenerate with: pnpm gen:zod (packages/core/scripts/gen-zod.ts).
 */

import { z } from "zod"

export const profileSchema = z.object({ "identity": z.object({ "name": z.string().min(1), "email": z.string().regex(new RegExp("^[^@\\s\"']+@[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?(\\.[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?)+$")).describe("v1.5 (additive, issue #71): contact email of the person/brand (schema.org `email` on Person/Organization). A fact like name/location — NOT a link: renderers emit it as a mailto: href in the Links section and as the JSON-LD `email` property; `sameAs` stays page-URLs-only. Lives OUTSIDE identity.links[] by design — the ^https?:// rule of $defs/url (issue #53) stays strict on every URL field, so a mailto: row in links[] fails validation (D12). RFC-5322-adjacent (issue #71 review): local part lax (no whitespace/quotes), domain hostname-shaped (labels [A-Za-z0-9-], no empty/trailing/consecutive dots — unicode domains must use punycode).").optional(), "definition": langMapKeys(z.object({ "en": z.string().min(1).max(160) }).catchall(z.string().min(1).max(160))).describe("v1.10 (issue #288): the canonical definition per language — one sentence of the form 'X is a …' an answer engine can quote verbatim. ≤ 160 chars per value (what an answer engine quotes); MUST contain the entity name — JSON Schema cannot express it: the check is `geo/canonical-definition` in geoCheck v2 (#289). EN required (langMap rule, D8/§11); the propertyNames restriction shares the langMap precedent (issue #86, F3 — gen-zod reconstructs it).").optional(), "handle": z.string().describe("v1.1: primary handle (e.g. X @cluciani_ve).").optional(), "timezone": z.string().describe("v1.1: IANA timezone (e.g. America/Guayaquil).").optional(), "orgName": z.string().min(1).describe("v1.1 (additive, brand): legal/registered org name when it differs from the display name (name = display, e.g. 'Topia Press').").optional(), "logo": z.string().url().regex(new RegExp("^https?://")).min(7).describe("http(s) ONLY (issue #53): the SSOT validates the scheme at the boundary so renderers emit any SSOT URL verbatim with zero per-emit filtering. `format: uri` alone admits non-http schemes (javascript:, data:, vbscript:) — the pattern is the assertion; format stays as annotation for schema-aware consumers. Case-sensitive per ECMA-262 regex (JSON Schema patterns carry no flags); an uppercase scheme fails loudly (D12 fail class), it is not a security hole.").optional(), "brandVoice": z.object({ "tone": langMapKeys(z.object({ "en": z.string() }).catchall(z.string())).optional(), "values": z.array(z.string()).optional(), "avoid": z.array(z.string()).optional() }).strict().describe("v1.1 (additive, brand): tone matrix seed — overall tone (langMap), core values, words/tones to avoid. Per-platform voice refinement lives in the platform skill (§17).").optional(), "mission": langMapKeys(z.object({ "en": z.string() }).catchall(z.string())).optional(), "tagline": langMapKeys(z.object({ "en": z.string() }).catchall(z.string())).optional(), "established": z.string().date().describe("YYYY-MM-DD. Facts are language-independent (GEO anchor). Month/year precision allowed (YYYY-MM via YYYY-MM-01).").optional(), "location": z.string().optional(), "nationality": z.string().regex(new RegExp("^[A-Z]{2}$")).describe("v1.13 (issue #334): ISO 3166-1 alpha-2 nationality code (uppercase, e.g. `VE`), a fact distinct from `location` (residence). Maps to schema.org `Person.nationality` as a `Country` node with `identifier` on the JSON-LD. Person-only by the standard's model: a `flavor: brand` workspace may declare it (identity is shared) but the Organization branch emits no `nationality` node — the value is not silently rewritten into a brand fact. The pattern asserts ISO 3166-1 alpha-2 FORM only — `ve`, `Venezuela` and `VEN` fail loudly (ECMA-262 pattern, no flags; D12 fail class); membership in the published code list is not enforced. Optional: outside the structured-data `ready` gate and completeness ratio, so absence changes nothing.").optional(), "photo": z.string().url().regex(new RegExp("^https?://")).min(7).describe("http(s) ONLY (issue #53): the SSOT validates the scheme at the boundary so renderers emit any SSOT URL verbatim with zero per-emit filtering. `format: uri` alone admits non-http schemes (javascript:, data:, vbscript:) — the pattern is the assertion; format stays as annotation for schema-aware consumers. Case-sensitive per ECMA-262 regex (JSON Schema patterns carry no flags); an uppercase scheme fails loudly (D12 fail class), it is not a security hole.").optional(), "links": z.array(z.object({ "platform": z.string().optional(), "label": z.string().optional(), "role": z.enum(["identity","realization","aggregator"]).describe("v1.6 (#103): the ROLE this link plays with respect to the entity — a translation layer of this engine onto schema.org, never standard vocabulary. `identity` → schema.org:url (the page IS the entity; strong authority; the one eligible for JSON-LD @id). `realization` (DEFAULT when absent) → schema.org:sameAs (the page indirectly indicates the entity; weak authority; these — and only these — form the sameAs set). `aggregator` → schema.org:mainEntityOfPage (link-in-bio / redirector that aggregates references to the entity; medium authority; never eligible for @id). Absence keeps every pre-v1.6 workspace VALIDATING unchanged (additive) — it does NOT keep the output byte-identical: v1.6 also makes github-readme emit jobTitle/worksFor, narrows sameAs to realization links (+ claimed handles), and adds the geo/entity-id gap report.").optional(), "url": z.string().url().regex(new RegExp("^https?://")).min(7).describe("http(s) ONLY (issue #53): the SSOT validates the scheme at the boundary so renderers emit any SSOT URL verbatim with zero per-emit filtering. `format: uri` alone admits non-http schemes (javascript:, data:, vbscript:) — the pattern is the assertion; format stays as annotation for schema-aware consumers. Case-sensitive per ECMA-262 regex (JSON Schema patterns carry no flags); an uppercase scheme fails loudly (D12 fail class), it is not a security hole."), "visibility": z.enum(["public","private"]).describe("v2.1 (issue #586, D34): the link row's publication state. Absent = `public` — unlike the D27 entry blocks (absent = `private`), a link row is public by construction, so the default keeps every pre-v2.1 workspace validating and publishing byte-identically; the field exists so the owner declares a sensitive row private at the origin. A `private` link reaches no public surface: not the JSON-LD `sameAs`/`@id`, not a renderer, not the default export projection; it is a D28 egress unit, so flipping it to `public` is a privileged private→public transition. The enum is `public`|`private` only — `unlisted` (D27) is a share-on-request state for entry blocks and has no link consumer.").optional() }).strict()).describe("Canonical link set. Renderers and skills read URLs ONLY from here — no per-platform URL duplication (drift source). v1.6 (#103): items carry an optional `role` distinguishing the entity's own page (schema.org:url) from pages that merely indicate it (schema.org:sameAs) or aggregate references to it (schema.org:mainEntityOfPage). v2.1 (#586, D34): items carry an optional `visibility` (`public`|`private`, absent = `public`) — a `private` row reaches no public surface (sameAs/@id, renderers, the default export) and is a D28 egress unit.").optional() }).strict(), "flavor": z.enum(["person","brand"]).describe("v1.1 (additive): workspace flavor (D15). person (default, absent = person) or brand. Brand enables the org identity variant, the socialHandles/press/audiences blocks and Organization GEO (§17); newsletter/podcast are flavor-neutral (#481).").optional(), "socialHandles": z.array(z.object({ "platform": z.enum(["github-readme","linkedin","upwork","x","researchgate","substack","patreon","github-org","bluesky","instagram","tiktok","youtube","spotify","reddit","mastodon","soundcloud","facebook","linkedin-page","instagram-standalone","warpcast","lemmy","discord","slack","skool","whop","pinterest","dribbble","medium","devto","hashnode","wordpress","gmb","listmonk","twitch","threads","telegram","nostr","vk","kick","moltbook","ghost","mewe","tumblr","kofi","buymeacoffee","liberapay","gumroad","payhip","hotmart","whatsapp","whatsapp-personal"]).describe("Platform set (ONE source, dedup). v1: person surfaces. v1.1 (additive, brand §17): brand surfaces + the socialHandles matrix key space. v1.2 (additive, D16): Postiz parity + operator extras — 43 platforms; new slugs Postiz-aligned verbatim (linkedin-page, instagram-standalone, devto, gmb, warpcast, moltbook, mewe, tumblr); ghost is an operator extra Postiz lacks (docs.postiz.com llms.txt: 34 providers, fetched 2026-09-02). v1.7 (issue #130): kofi — Ko-fi creator page, operator extra #10, 44 total; creator-monetization family, paste flow (D9). v1.8 (issue #133): buymeacoffee, liberapay, gumroad, payhip — creator monetization platforms (D16 family), operator extras #11–#14, 48 total; paste flow (D9). v1.9 (issue #137): hotmart — Hotmart digital-products storefront + memberships (Members Area / recurring billing), operator extra #15, 49 total; creator-monetization family, paste flow (D9). v2.1 (issues #571/#563, D35): whatsapp (WhatsApp Business) + whatsapp-personal — messaging family, operator extras #16/#17, 51 total; the handle is E.164 without `+` and a claimed row carries `https://wa.me/<digits>` (no scheme exception); a claimed `whatsapp` handle emits a schema.org `contactPoint` instead of a `sameAs` member, and the personal number's publication is D34's `visibility` field on its `identity.links[]` row."), "handle": z.string().min(1), "status": z.enum(["claimed","pending"]), "url": z.string().url().regex(new RegExp("^https?://")).min(7).describe("http(s) ONLY (issue #53): the SSOT validates the scheme at the boundary so renderers emit any SSOT URL verbatim with zero per-emit filtering. `format: uri` alone admits non-http schemes (javascript:, data:, vbscript:) — the pattern is the assertion; format stays as annotation for schema-aware consumers. Case-sensitive per ECMA-262 regex (JSON Schema patterns carry no flags); an uppercase scheme fails loudly (D12 fail class), it is not a security hole.").optional(), "note": z.string().optional() }).strict().describe("v1.1 (additive, brand): one row of the brand handle matrix (platform → handle + claim status). Seed source: the operator's brand-handles availability sweep (§17).")).describe("v1.1 (additive, brand): the brand handle matrix — one row per platform with claim status. Seeded from the operator's brand-handles availability sweep (§17).").optional(), "newsletter": z.object({ "platform": z.enum(["substack","ghost"]).describe("v1.1 (additive, flavor-neutral #481): newsletter hosts the engine models (Substack now, Ghost later)."), "url": z.string().url().regex(new RegExp("^https?://")).min(7).describe("http(s) ONLY (issue #53): the SSOT validates the scheme at the boundary so renderers emit any SSOT URL verbatim with zero per-emit filtering. `format: uri` alone admits non-http schemes (javascript:, data:, vbscript:) — the pattern is the assertion; format stays as annotation for schema-aware consumers. Case-sensitive per ECMA-262 regex (JSON Schema patterns carry no flags); an uppercase scheme fails loudly (D12 fail class), it is not a security hole."), "name": langMapKeys(z.object({ "en": z.string() }).catchall(z.string())).optional(), "description": langMapKeys(z.object({ "en": z.string() }).catchall(z.string())).optional(), "cadence": z.string().optional() }).strict().describe("v1.1 (additive, flavor-neutral #481): the identity's newsletter surface. The name/description double as the GEO-visible text (RSS/LLM-readable).").optional(), "podcast": z.object({ "title": langMapKeys(z.object({ "en": z.string() }).catchall(z.string())), "platform": z.enum(["spotify","rss"]).describe("v1.1 (additive, flavor-neutral #481): podcast distribution modeled in v1.1 (Spotify for Creators / standalone RSS).").optional(), "url": z.string().url().regex(new RegExp("^https?://")).min(7).describe("http(s) ONLY (issue #53): the SSOT validates the scheme at the boundary so renderers emit any SSOT URL verbatim with zero per-emit filtering. `format: uri` alone admits non-http schemes (javascript:, data:, vbscript:) — the pattern is the assertion; format stays as annotation for schema-aware consumers. Case-sensitive per ECMA-262 regex (JSON Schema patterns carry no flags); an uppercase scheme fails loudly (D12 fail class), it is not a security hole.").optional(), "rss": z.string().url().regex(new RegExp("^https?://")).min(7).describe("http(s) ONLY (issue #53): the SSOT validates the scheme at the boundary so renderers emit any SSOT URL verbatim with zero per-emit filtering. `format: uri` alone admits non-http schemes (javascript:, data:, vbscript:) — the pattern is the assertion; format stays as annotation for schema-aware consumers. Case-sensitive per ECMA-262 regex (JSON Schema patterns carry no flags); an uppercase scheme fails loudly (D12 fail class), it is not a security hole.").optional(), "description": langMapKeys(z.object({ "en": z.string() }).catchall(z.string())).optional(), "status": z.enum(["planned","live"]).optional() }).strict().describe("v1.1 (additive, flavor-neutral #481): the identity's podcast — show metadata + RSS (GEO-citable via RSS).").optional(), "press": z.array(z.object({ "id": z.string().regex(new RegExp("^[a-z0-9][a-z0-9._:-]*$")).min(1).describe("v1.3 (D18, §19.2): stable entry id — the ledger address. Unique per block for the ledger row blocks (`experience`, `projects`, `publications`, `education`, `press`): core-checked, fails validation; JSON Schema cannot express uniqueness. `faq[]` is root and not ledger-tracked, so its ids are enforced where they are addressed — `pasco edit` refuses an ambiguous id — not by the schema. Optional: rows without id are listed by `pasco status` as untracked.").optional(), "origin": z.literal("template").describe("v1.3 (D18, §19.2): provenance — `template` marks the fictional examples shipped by profile-data-template. Absent = user-authored.").optional(), "outlet": z.union([z.string().min(1), langMapKeys(z.object({ "en": z.string() }).catchall(z.string()))]), "title": langMapKeys(z.object({ "en": z.string() }).catchall(z.string())), "url": z.string().url().regex(new RegExp("^https?://")).min(7).describe("http(s) ONLY (issue #53): the SSOT validates the scheme at the boundary so renderers emit any SSOT URL verbatim with zero per-emit filtering. `format: uri` alone admits non-http schemes (javascript:, data:, vbscript:) — the pattern is the assertion; format stays as annotation for schema-aware consumers. Case-sensitive per ECMA-262 regex (JSON Schema patterns carry no flags); an uppercase scheme fails loudly (D12 fail class), it is not a security hole."), "date": z.string().date().describe("YYYY-MM-DD. Facts are language-independent (GEO anchor). Month/year precision allowed (YYYY-MM via YYYY-MM-01)."), "artifactRefs": z.array(z.string().regex(new RegExp("^[a-z0-9][a-z0-9._:-]*$")).min(1).describe("v1.3 (D18, §19.2): stable entry id — the ledger address. Unique per block for the ledger row blocks (`experience`, `projects`, `publications`, `education`, `press`): core-checked, fails validation; JSON Schema cannot express uniqueness. `faq[]` is root and not ledger-tracked, so its ids are enforced where they are addressed — `pasco edit` refuses an ambiguous id — not by the schema. Optional: rows without id are listed by `pasco status` as untracked.")).describe("v1.4 (D17/§18.1): references `artifacts[].id` — the work behind this mention. press keeps its domain (no duplication); targets resolved by core (load fails on a dangling ref).").optional() }).strict().describe("v1.1 (additive, brand): a media mention — outlet, headline, resolvable URL, date (verifiable claims, §8).")).describe("v1.1 (additive, brand): media mentions of the brand (verifiable, dated).").optional(), "audiences": z.record(z.string(), langMapKeys(z.object({ "en": z.string() }).catchall(z.string()))).describe("v1.1 (additive, brand): brand audiences — reader profiles (not recruiters). Audience name → per-lang angle (same shape as positioning.audiences; brand-facing).").optional(), "positioning": z.object({ "statement": langMapKeys(z.object({ "en": z.string() }).catchall(z.string())).optional(), "audiences": z.record(z.string(), langMapKeys(z.object({ "en": z.string() }).catchall(z.string()))).describe("Audience name → per-lang angle (e.g. recruiter / client / academia).").optional(), "geo": z.object({ "semanticAssociations": z.array(z.string()).min(3).max(5).describe("3-5 anchors an LLM should associate with the person (e.g. 'física', 'innovación educativa', 'soberanía de IA'). Seeded without stuffing (§8).").optional(), "citationsGoal": langMapKeys(z.object({ "en": z.string() }).catchall(z.string())).optional() }).strict().optional() }).strict().optional(), "bios": z.array(z.object({ "platform": z.enum(["github-readme","linkedin","upwork","x","researchgate","substack","patreon","github-org","bluesky","instagram","tiktok","youtube","spotify","reddit","mastodon","soundcloud","facebook","linkedin-page","instagram-standalone","warpcast","lemmy","discord","slack","skool","whop","pinterest","dribbble","medium","devto","hashnode","wordpress","gmb","listmonk","twitch","threads","telegram","nostr","vk","kick","moltbook","ghost","mewe","tumblr","kofi","buymeacoffee","liberapay","gumroad","payhip","hotmart","whatsapp","whatsapp-personal"]).describe("Platform set (ONE source, dedup). v1: person surfaces. v1.1 (additive, brand §17): brand surfaces + the socialHandles matrix key space. v1.2 (additive, D16): Postiz parity + operator extras — 43 platforms; new slugs Postiz-aligned verbatim (linkedin-page, instagram-standalone, devto, gmb, warpcast, moltbook, mewe, tumblr); ghost is an operator extra Postiz lacks (docs.postiz.com llms.txt: 34 providers, fetched 2026-09-02). v1.7 (issue #130): kofi — Ko-fi creator page, operator extra #10, 44 total; creator-monetization family, paste flow (D9). v1.8 (issue #133): buymeacoffee, liberapay, gumroad, payhip — creator monetization platforms (D16 family), operator extras #11–#14, 48 total; paste flow (D9). v1.9 (issue #137): hotmart — Hotmart digital-products storefront + memberships (Members Area / recurring billing), operator extra #15, 49 total; creator-monetization family, paste flow (D9). v2.1 (issues #571/#563, D35): whatsapp (WhatsApp Business) + whatsapp-personal — messaging family, operator extras #16/#17, 51 total; the handle is E.164 without `+` and a claimed row carries `https://wa.me/<digits>` (no scheme exception); a claimed `whatsapp` handle emits a schema.org `contactPoint` instead of a `sameAs` member, and the personal number's publication is D34's `visibility` field on its `identity.links[]` row."), "lang": z.enum(["en","es","fr"]).describe("Supported languages. EN required (international recruiters), ES native, FR desirable (D8)."), "length": z.enum(["short","medium","long"]), "text": z.string().min(1) }).strict()).describe("Curated bio per platform+lang+length. Generated by `pasco refine`, chosen by the user, stored here.").optional(), "headlines": z.array(z.object({ "platform": z.enum(["github-readme","linkedin","upwork","x","researchgate","substack","patreon","github-org","bluesky","instagram","tiktok","youtube","spotify","reddit","mastodon","soundcloud","facebook","linkedin-page","instagram-standalone","warpcast","lemmy","discord","slack","skool","whop","pinterest","dribbble","medium","devto","hashnode","wordpress","gmb","listmonk","twitch","threads","telegram","nostr","vk","kick","moltbook","ghost","mewe","tumblr","kofi","buymeacoffee","liberapay","gumroad","payhip","hotmart","whatsapp","whatsapp-personal"]).describe("Platform set (ONE source, dedup). v1: person surfaces. v1.1 (additive, brand §17): brand surfaces + the socialHandles matrix key space. v1.2 (additive, D16): Postiz parity + operator extras — 43 platforms; new slugs Postiz-aligned verbatim (linkedin-page, instagram-standalone, devto, gmb, warpcast, moltbook, mewe, tumblr); ghost is an operator extra Postiz lacks (docs.postiz.com llms.txt: 34 providers, fetched 2026-09-02). v1.7 (issue #130): kofi — Ko-fi creator page, operator extra #10, 44 total; creator-monetization family, paste flow (D9). v1.8 (issue #133): buymeacoffee, liberapay, gumroad, payhip — creator monetization platforms (D16 family), operator extras #11–#14, 48 total; paste flow (D9). v1.9 (issue #137): hotmart — Hotmart digital-products storefront + memberships (Members Area / recurring billing), operator extra #15, 49 total; creator-monetization family, paste flow (D9). v2.1 (issues #571/#563, D35): whatsapp (WhatsApp Business) + whatsapp-personal — messaging family, operator extras #16/#17, 51 total; the handle is E.164 without `+` and a claimed row carries `https://wa.me/<digits>` (no scheme exception); a claimed `whatsapp` handle emits a schema.org `contactPoint` instead of a `sameAs` member, and the personal number's publication is D34's `visibility` field on its `identity.links[]` row."), "lang": z.enum(["en","es","fr"]).describe("Supported languages. EN required (international recruiters), ES native, FR desirable (D8)."), "text": z.string().min(1) }).strict()).describe("Headline per platform+lang (the 1-line under the name).").optional(), "skills": z.array(z.object({ "name": z.string().min(1), "level": z.enum(["novice","intermediate","advanced","expert"]).optional(), "keywords": z.array(z.string()).optional(), "geoKeywords": z.array(z.string()).describe("Terms a generative engine should match this skill with (GEO layer, D7).").optional(), "platformWeights": z.record(z.string(), z.number().gte(0).lte(1)).describe("How much this skill matters per platform (0..1). Feeds renderer keyword placement.").optional() }).strict()).optional(), "experience": z.array(z.object({ "id": z.string().regex(new RegExp("^[a-z0-9][a-z0-9._:-]*$")).min(1).describe("v1.3 (D18, §19.2): stable entry id — the ledger address. Unique per block for the ledger row blocks (`experience`, `projects`, `publications`, `education`, `press`): core-checked, fails validation; JSON Schema cannot express uniqueness. `faq[]` is root and not ledger-tracked, so its ids are enforced where they are addressed — `pasco edit` refuses an ambiguous id — not by the schema. Optional: rows without id are listed by `pasco status` as untracked.").optional(), "origin": z.literal("template").describe("v1.3 (D18, §19.2): provenance — `template` marks the fictional examples shipped by profile-data-template. Absent = user-authored.").optional(), "role": z.union([z.string().min(1), langMapKeys(z.object({ "en": z.string() }).catchall(z.string()))]).describe("v1: string. v1.1 (additive): langMap — bilingual role titles."), "org": z.string().min(1).describe("Proper noun — invariant across languages (e.g. 'USFQ', 'Nimbus Labs'). Not a langMap: institutions are never translated (SPEC §11)."), "start": z.string().date().describe("YYYY-MM-DD. Facts are language-independent (GEO anchor). Month/year precision allowed (YYYY-MM via YYYY-MM-01)."), "end": z.union([z.string().date().describe("YYYY-MM-DD. Facts are language-independent (GEO anchor). Month/year precision allowed (YYYY-MM via YYYY-MM-01)."), z.literal("present")]).optional(), "highlights": z.union([langMapKeys(z.object({ "en": z.string() }).catchall(z.string())), langMapKeys(z.object({ "en": z.array(z.string()) }).catchall(z.array(z.string())))]).describe("v1: langMap of strings (separator-delimited). v1.1 (additive): langMap of string arrays (bullets). The values stay strings — the pointer to what backs a bullet lives in `highlightRefs` (D31, #529), not in the text.").optional(), "highlightRefs": z.array(z.string().regex(new RegExp("^(experience|projects|publications|education|press|credentials|artifacts):[a-z0-9][a-z0-9._:-]*$"))).refine((arr) => arr.every((item, i) => arr.indexOf(item) == i), "All items must be unique!").describe("Additive (D31, #529): the `block:id` units that back this role's `highlights` bullets, one list per row (not per bullet or per lang). Exactly the `achievements[].refs` grammar — same pattern, same resolution: core resolves them and a dangling ref fails `load` (same class as `artifactRefs`). `pasco audit` grades them (`claim-against-unbuilt` / `claim-without-proof`, SPEC §7.1). A document without this field validates unchanged.").optional(), "visibility": z.enum(["public","unlisted","private"]).describe("D17/§18.5, D27: first-class visibility. Renderers and the JSON-LD they embed emit only `public`; `unlisted` is shared on request (client DMs) and no renderer emits it; `private` never leaves the workspace through a rendered surface. The field is optional on `credentials`, `artifacts`, `projects` and `experience`, and absent = `private` (D27, schema v2.0): publication is an explicit act. `achievements` requires the field and `pasco migrate` never writes it; on the four optional blocks, migrate wrote `visibility: public` on pre-v2.0 rows to preserve their output. `pasco export profile` emits the public projection by default and `--all` returns the full SSOT (D27, schema v2.0).").optional() }).strict().describe("start <= end is NOT expressible in JSON Schema — enforced by core.driftCheck (§12 note).")).optional(), "education": z.array(z.object({ "id": z.string().regex(new RegExp("^[a-z0-9][a-z0-9._:-]*$")).min(1).describe("v1.3 (D18, §19.2): stable entry id — the ledger address. Unique per block for the ledger row blocks (`experience`, `projects`, `publications`, `education`, `press`): core-checked, fails validation; JSON Schema cannot express uniqueness. `faq[]` is root and not ledger-tracked, so its ids are enforced where they are addressed — `pasco edit` refuses an ambiguous id — not by the schema. Optional: rows without id are listed by `pasco status` as untracked.").optional(), "origin": z.literal("template").describe("v1.3 (D18, §19.2): provenance — `template` marks the fictional examples shipped by profile-data-template. Absent = user-authored.").optional(), "degree": z.union([z.string().min(1), langMapKeys(z.object({ "en": z.string() }).catchall(z.string()))]).describe("v1.1: degree title (string or bilingual langMap)."), "institution": z.string().min(1).describe("Proper noun — invariant across languages (e.g. 'Universidad Central de Venezuela'). Not a langMap: institutions are never translated (SPEC §11)."), "field": z.union([z.string(), langMapKeys(z.object({ "en": z.string() }).catchall(z.string()))]).describe("v1.1: field of study (string or bilingual langMap).").optional(), "start": z.string().date().describe("YYYY-MM-DD. Facts are language-independent (GEO anchor). Month/year precision allowed (YYYY-MM via YYYY-MM-01)."), "end": z.union([z.string().date().describe("YYYY-MM-DD. Facts are language-independent (GEO anchor). Month/year precision allowed (YYYY-MM via YYYY-MM-01)."), z.literal("present")]).optional(), "note": langMapKeys(z.object({ "en": z.string() }).catchall(z.string())).optional() }).strict().describe("v1.1 (additive): formal education entry.")).describe("v1.1 (additive): formal education. v1 workspaces keep education inside experience[] with role = degree.").optional(), "languages": z.array(z.object({ "code": z.enum(["en","es","fr"]).describe("Supported languages. EN required (international recruiters), ES native, FR desirable (D8)."), "level": z.enum(["native","fluent","advanced","intermediate","basic"]) }).strict()).describe("v1.1 (additive): spoken languages. v1 workspaces document them as comments in skills.yaml.").optional(), "projects": z.array(z.object({ "id": z.string().regex(new RegExp("^[a-z0-9][a-z0-9._:-]*$")).min(1).describe("v1.3 (D18, §19.2): stable entry id — the ledger address. Unique per block for the ledger row blocks (`experience`, `projects`, `publications`, `education`, `press`): core-checked, fails validation; JSON Schema cannot express uniqueness. `faq[]` is root and not ledger-tracked, so its ids are enforced where they are addressed — `pasco edit` refuses an ambiguous id — not by the schema. Optional: rows without id are listed by `pasco status` as untracked.").optional(), "origin": z.literal("template").describe("v1.3 (D18, §19.2): provenance — `template` marks the fictional examples shipped by profile-data-template. Absent = user-authored.").optional(), "name": z.string().min(1), "status": z.enum(["active","maintained","archived","experimental","planning"]).optional(), "description": langMapKeys(z.object({ "en": z.string() }).catchall(z.string())).optional(), "links": z.array(z.string().url().regex(new RegExp("^https?://")).min(7).describe("http(s) ONLY (issue #53): the SSOT validates the scheme at the boundary so renderers emit any SSOT URL verbatim with zero per-emit filtering. `format: uri` alone admits non-http schemes (javascript:, data:, vbscript:) — the pattern is the assertion; format stays as annotation for schema-aware consumers. Case-sensitive per ECMA-262 regex (JSON Schema patterns carry no flags); an uppercase scheme fails loudly (D12 fail class), it is not a security hole.")).optional(), "keywords": z.array(z.string()).optional(), "evidence": z.array(z.object({ "claim": langMapKeys(z.object({ "en": z.string() }).catchall(z.string())), "source": z.string().url().regex(new RegExp("^https?://")).min(7).describe("http(s) ONLY (issue #53): the SSOT validates the scheme at the boundary so renderers emit any SSOT URL verbatim with zero per-emit filtering. `format: uri` alone admits non-http schemes (javascript:, data:, vbscript:) — the pattern is the assertion; format stays as annotation for schema-aware consumers. Case-sensitive per ECMA-262 regex (JSON Schema patterns carry no flags); an uppercase scheme fails loudly (D12 fail class), it is not a security hole."), "verified": z.string().date().describe("YYYY-MM-DD. Facts are language-independent (GEO anchor). Month/year precision allowed (YYYY-MM via YYYY-MM-01).").optional(), "credentialId": z.string().regex(new RegExp("^[a-z0-9][a-z0-9._:-]*$")).min(1).describe("v1.3 (D18, §19.2): stable entry id — the ledger address. Unique per block for the ledger row blocks (`experience`, `projects`, `publications`, `education`, `press`): core-checked, fails validation; JSON Schema cannot express uniqueness. `faq[]` is root and not ledger-tracked, so its ids are enforced where they are addressed — `pasco edit` refuses an ambiguous id — not by the schema. Optional: rows without id are listed by `pasco status` as untracked.").optional(), "artifactId": z.string().regex(new RegExp("^[a-z0-9][a-z0-9._:-]*$")).min(1).describe("v1.3 (D18, §19.2): stable entry id — the ledger address. Unique per block for the ledger row blocks (`experience`, `projects`, `publications`, `education`, `press`): core-checked, fails validation; JSON Schema cannot express uniqueness. `faq[]` is root and not ledger-tracked, so its ids are enforced where they are addressed — `pasco edit` refuses an ambiguous id — not by the schema. Optional: rows without id are listed by `pasco status` as untracked.").optional() }).strict().describe("Verifiable claim with source. Anti-pattern: unverifiable claims (dropped by cite-aware systems, §8).")).optional(), "artifactRefs": z.array(z.string().regex(new RegExp("^[a-z0-9][a-z0-9._:-]*$")).min(1).describe("v1.3 (D18, §19.2): stable entry id — the ledger address. Unique per block for the ledger row blocks (`experience`, `projects`, `publications`, `education`, `press`): core-checked, fails validation; JSON Schema cannot express uniqueness. `faq[]` is root and not ledger-tracked, so its ids are enforced where they are addressed — `pasco edit` refuses an ambiguous id — not by the schema. Optional: rows without id are listed by `pasco status` as untracked.")).describe("v1.12 (D17/§18.1, issue #333): references `artifacts[].id` — the work behind this row. projects keep their domain (no duplication); target resolved by core (load fails on a dangling ref). Published-vs-in-development is DERIVED from the targets (`visibility` + `locator.url`), never stored (§20.1).").optional(), "visibility": z.enum(["public","unlisted","private"]).describe("D17/§18.5, D27: first-class visibility. Renderers and the JSON-LD they embed emit only `public`; `unlisted` is shared on request (client DMs) and no renderer emits it; `private` never leaves the workspace through a rendered surface. The field is optional on `credentials`, `artifacts`, `projects` and `experience`, and absent = `private` (D27, schema v2.0): publication is an explicit act. `achievements` requires the field and `pasco migrate` never writes it; on the four optional blocks, migrate wrote `visibility: public` on pre-v2.0 rows to preserve their output. `pasco export profile` emits the public projection by default and `--all` returns the full SSOT (D27, schema v2.0).").optional() }).strict()).optional(), "publications": z.array(z.object({ "id": z.string().regex(new RegExp("^[a-z0-9][a-z0-9._:-]*$")).min(1).describe("v1.3 (D18, §19.2): stable entry id — the ledger address. Unique per block for the ledger row blocks (`experience`, `projects`, `publications`, `education`, `press`): core-checked, fails validation; JSON Schema cannot express uniqueness. `faq[]` is root and not ledger-tracked, so its ids are enforced where they are addressed — `pasco edit` refuses an ambiguous id — not by the schema. Optional: rows without id are listed by `pasco status` as untracked.").optional(), "origin": z.literal("template").describe("v1.3 (D18, §19.2): provenance — `template` marks the fictional examples shipped by profile-data-template. Absent = user-authored.").optional(), "title": z.string().min(1), "venue": z.string().min(1), "year": z.number().int().gte(1900).lte(2100), "kind": z.enum(["journal-article","preprint","conference-abstract"]).describe("v1.14 (issue #349): the output's structured classification — journal-article (peer-reviewed, arbitrated), preprint (not yet peer-reviewed), conference-abstract (extended abstract, typically not full peer review). Closed enum, additive and extensible in a future minor. `peerReviewed` is DERIVED from `kind == journal-article` and never stored — the same derive-never-store discipline as published-vs-in-development (§20.1): a boolean exception needs a documented decision first. Optional: a row without `kind` validates and renders byte-identically to a pre-v1.14 workspace, so existing workspaces stay valid. Consumers that need counts MUST require the field explicitly instead of inferring it from `venue` — venue stays a free string, and a new venue must never fail a check.").optional(), "authors": z.string().describe("v1.1: author string (e.g. 'Luciani, C.' or 'Zambrano et al.').").optional(), "doi": z.string().regex(new RegExp("^10\\.\\d{4,9}/\\S+$")).optional(), "orcidId": z.string().regex(new RegExp("^\\d{4}-\\d{4}-\\d{4}-\\d{3}[\\dX]$")).optional(), "url": z.string().url().regex(new RegExp("^https?://")).min(7).describe("http(s) ONLY (issue #53): the SSOT validates the scheme at the boundary so renderers emit any SSOT URL verbatim with zero per-emit filtering. `format: uri` alone admits non-http schemes (javascript:, data:, vbscript:) — the pattern is the assertion; format stays as annotation for schema-aware consumers. Case-sensitive per ECMA-262 regex (JSON Schema patterns carry no flags); an uppercase scheme fails loudly (D12 fail class), it is not a security hole.").optional(), "artifactRefs": z.array(z.string().regex(new RegExp("^[a-z0-9][a-z0-9._:-]*$")).min(1).describe("v1.3 (D18, §19.2): stable entry id — the ledger address. Unique per block for the ledger row blocks (`experience`, `projects`, `publications`, `education`, `press`): core-checked, fails validation; JSON Schema cannot express uniqueness. `faq[]` is root and not ledger-tracked, so its ids are enforced where they are addressed — `pasco edit` refuses an ambiguous id — not by the schema. Optional: rows without id are listed by `pasco status` as untracked.")).describe("v1.4 (D17/§18.1): references `artifacts[].id` — the dataset/code behind this paper. publications keep their domain (no duplication); targets resolved by core (load fails on a dangling ref).").optional() }).strict().describe("DOI/ORCID must be resolvable — GEO citability anchor (LLMs resolve them).")).describe("Citable research output — a peer-reviewed article, a preprint or a conference abstract, classified by the optional `kind` (v1.14); `peerReviewed` is derived from `kind == journal-article`, never stored. DOI/ORCID resolvable → GEO citability.").optional(), "keywords": z.object({ "seo": z.record(z.string(), z.array(z.string())).describe("Per-platform SEO keyword sets (fed by each platform skill's research).").optional(), "geo": z.object({ "associations": z.array(z.string()).optional(), "claims": z.array(z.string()).optional() }).strict().optional() }).strict().optional(), "checks": z.array(z.object({ "id": z.string().optional(), "platform": z.enum(["all","github-readme","linkedin","upwork","x","researchgate","substack","patreon","github-org","bluesky","instagram","tiktok","youtube","spotify","reddit","mastodon","soundcloud","facebook","linkedin-page","instagram-standalone","warpcast","lemmy","discord","slack","skool","whop","pinterest","dribbble","medium","devto","hashnode","wordpress","gmb","listmonk","twitch","threads","telegram","nostr","vk","kick","moltbook","ghost","mewe","tumblr","kofi","buymeacoffee","liberapay","gumroad","payhip","hotmart","whatsapp","whatsapp-personal"]).describe("Dedup contract: MUST equal ['all', ...$defs/platform.enum] — scripts/schema-check asserts it (D16)."), "rule": z.enum(["max-chars","min-chars","url-live","fact-present","geo-consistent","lang-present","link-in-identity","handle-claimed","handle-consistent"]).describe("Rule catalog (extensible). Skills' checks.yaml use the same catalog; the union decides which premises run (`fact-present`), while char caps come from the workspace catalog when it declares checks (whole catalog, never merged row by row) or the caps shipped with pasco — no skill `max-chars` row reaches the limit executor (SPEC §7). v1.1 (brand §17): handle-claimed (a claimed handle must resolve to a URL) and handle-consistent (handle matrix coherent across surfaces)."), "value": z.union([z.number(), z.string(), z.boolean(), z.array(z.string())]), "note": z.string().regex(new RegExp("^(?=[\\s\\S]*\\[(OFICIAL|WEB|MI|INF|\\?)\\])(?=[\\s\\S]*(?<!\\d)\\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\\d|3[01])(?!\\d))")).describe("v2.1 (issue #581): when present, the note MUST carry a tier token from the closed set #581 fixes for check.note — [OFICIAL] (the platform's own documented limit), [WEB] (a fetched web source), [MI] (the operator's own measurement), [INF] (inference), [?] (curated/third-party, not the platform's own documented limit) — and a calendar-shaped date (YYYY-MM-DD: month 01-12, day 01-31, not flanked by digits), anywhere in the text. A present note with neither fails validate (D12) with a message that quotes this rule; 'verified' is not a tier — an unverified number ships as [?]. The field itself stays optional (a row with no note is unaffected), but a present note cannot be provenance-free. [EXPERTO]/[BENCHMARK] remain valid for quantitative claims in docs and prose, not in check.note (operator decision 2026-12-23, PR #601 review). Breaking for workspaces in the wild, shipped as schema minor v2.1 with the documented one-line fix (add the tier and the date). The shipped DEFAULT_CHECKS_YAML rows already comply; a test pins it so the pattern cannot be loosened by example. The pattern uses lookaheads so tier and date may appear in any order.").optional(), "surface": z.enum(["headline","bio","both"]).describe("Additive (#240): which text rows a char-limit rule applies to. Absent = both. A title cap can target `headline` without flagging the bio.").optional() }).strict()).describe("User-level declarative checks. The union with the platform skill's checks.yaml decides which premises run (`fact-present`); when this catalog declares checks it is the whole cap catalog (never merged row by row with the package defaults), and no skill `max-chars` row reaches the limit executor (SPEC §7).").optional(), "active": z.record(z.string(), z.object({ "lang": z.enum(["en","es","fr"]).describe("Supported languages. EN required (international recruiters), ES native, FR desirable (D8)."), "variantId": z.string().min(1), "chosenAt": z.string().datetime({ offset: true }) }).strict().describe("The chosen variant id — user picked it (D11); variant body lives in the workspace variants store.")).describe("Which bio/headline variant is LIVE per platform (D11: user picks, engine records).").optional(), "deployments": z.record(z.string(), z.record(z.string(), z.object({ "deployedAt": z.string().datetime({ offset: true }), "contentHash": z.string().regex(new RegExp("^[a-f0-9]{64}$")), "source": z.enum(["manual","git","api"]), "certification": z.union([z.object({ "state": z.literal("verified"), "artifactHash": z.string().regex(new RegExp("^[a-f0-9]{64}$")), "method": z.literal("fetch"), "fetchedAt": z.string().datetime({ offset: true }), "liveHash": z.string().regex(new RegExp("^[a-f0-9]{64}$")), "evidenceUrl": z.string().url().regex(new RegExp("^https?://")).min(7).optional() }).strict().describe("§19.5 C1: a deterministic pass fetched the live artifact, applied the surface's extractor, and the live digest EQUALS the stored anchor. The fetch evidence is required — a `verified` with no fetch behind it is not evidence."), z.object({ "state": z.literal("attested"), "artifactHash": z.string().regex(new RegExp("^[a-f0-9]{64}$")).optional() }).strict().describe("§19.5 C2: the human `--mark`. Certified by ASSERTION, never rendered as a bare `in-sync`. `artifactHash` is the anchor written at confirmation when the surface has an extractor; a mark on a surface without one records no anchor (the declared forward-only v1 limit, §19.5)."), z.object({ "state": z.literal("unverifiable"), "reason": z.string().regex(new RegExp("^(walled|walled-con-api|host-not-allowed|network-error|no-artifact-url|no-extractor|unattributed|http-[0-9]{3})$")).describe("§19.5: the declared reasons, the attempt reasons, and `http-<code>` for the ACTUAL status the pass observed. `http-` accepts ANY 3-digit code — an enum of just http-403/http-429 made a routine 404/500 write a ledger the next `load()` rejects (review F1). One alternation rather than `enum ∪ pattern`: the Zod generator cannot express that union (it degrades to an untyped schema, which its safety net refuses), so the alternatives are pinned by the pattern and by fixtures instead."), "artifactHash": z.string().regex(new RegExp("^[a-f0-9]{64}$")).optional(), "method": z.literal("fetch").optional(), "fetchedAt": z.string().datetime({ offset: true }).optional(), "evidenceUrl": z.string().url().regex(new RegExp("^https?://")).min(7).optional() }).strict().describe("§19.5: no deterministic check is possible, or one was attempted and did not complete. DECLARED reasons (walled · walled-con-api · no-extractor · no-artifact-url) are the PASS's knowledge — it states them for its own output and writes nothing, so a workspace needs no ledger row per walled platform and the file keeps only durable evidence; ATTEMPTED ones (http-<code> · network-error · unattributed · host-not-allowed) are RECORDED with the fetch evidence. `liveHash` is impossible here — a comparison would make the state lie; `artifactHash` is allowed because it is the deploy ANCHOR, not a comparison, and a failed check must not destroy it (§19.5: the anchor is left unchanged)."), z.object({ "state": z.literal("out-of-band-drift"), "reason": z.literal("live-mismatch"), "artifactHash": z.string().regex(new RegExp("^[a-f0-9]{64}$")), "liveHash": z.string().regex(new RegExp("^[a-f0-9]{64}$")), "method": z.literal("fetch"), "fetchedAt": z.string().datetime({ offset: true }), "evidenceUrl": z.string().url().regex(new RegExp("^https?://")).min(7) }).strict().describe("§19.5: a C1 check COMPLETED and contradicts the ledger — the live digest differs from the anchor. Positive contrary evidence, never a strength of confirmation: the report must not fold it into a green state. Both digests and the fetch evidence are required so the contradiction is auditable.")]).optional() }).strict().describe("v1.3 (D18, §19.1): one confirmed deploy of a trackable unit on one surface. contentHash = SHA-256 of the canonical serialization (sorted keys, sans id/origin) of the unit AT deploy time — staleness is exact and release-tag-independent. v1.10 (issue #132, §19.5): the optional `certification` block adds the second, orthogonal dimension.")).describe("v1.3 (D18): surface → deploy record. Surface keys are the ONE platform enum (D16) — also core-checked post-Zod (gen-zod drops propertyNames).")).describe("v1.3 (D18, §19): per-entry deploy ledger — ledgerKey → surface → record. Keys are constrained above for JSON Schema consumers; the generated Zod drops propertyNames, so core re-checks key patterns, surface enums, duplicate ids and ambiguous composite keys post-Zod (D12 fail class). Only `pasco` mutates this block (same write rule as refine --choose, D14).").optional(), "credentials": z.array(z.object({ "id": z.string().regex(new RegExp("^[a-z0-9][a-z0-9._:-]*$")).min(1).describe("v1.3 (D18, §19.2): stable entry id — the ledger address. Unique per block for the ledger row blocks (`experience`, `projects`, `publications`, `education`, `press`): core-checked, fails validation; JSON Schema cannot express uniqueness. `faq[]` is root and not ledger-tracked, so its ids are enforced where they are addressed — `pasco edit` refuses an ambiguous id — not by the schema. Optional: rows without id are listed by `pasco status` as untracked."), "kind": z.enum(["certificate","title","award","patent"]).describe("D17/§18.2: third-party attestation kind."), "title": z.string().min(1).describe("Credential name (proper noun → invariant string, §11)."), "issuer": z.string().min(1).describe("Third-party attester (proper noun → invariant string, §11)."), "credentialId": z.string().min(1).describe("Issuer-side identifier (e.g. certificate serial). Certificates carry PII — visibility governs exposure (§18.5).").optional(), "verifyUrl": z.string().url().regex(new RegExp("^https?://")).min(7).describe("http(s) ONLY (issue #53): the SSOT validates the scheme at the boundary so renderers emit any SSOT URL verbatim with zero per-emit filtering. `format: uri` alone admits non-http schemes (javascript:, data:, vbscript:) — the pattern is the assertion; format stays as annotation for schema-aware consumers. Case-sensitive per ECMA-262 regex (JSON Schema patterns carry no flags); an uppercase scheme fails loudly (D12 fail class), it is not a security hole.").optional(), "verifyMode": z.enum(["direct","lookup","request"]).describe("D32 (#556): the STRENGTH of the `verifyUrl` pointer — `direct` (a page that IS the proof: DOI, Credly, the issuer's own record), `lookup` (a public register consulted by name, not the title's own record) or `request` (a verification request to the issuer). Absent = `direct`, so every pre-D32 workspace validates and emits byte-identically. `lookup`/`request` suppress the structured-data `url` (§18.9) and the renderer's `[verify]` link, because emitting either would assert the portal IS the proof. The pointer must still resolve — that is the `live-link` requirement (§18.8, M3/M4) — but no offline check reads a `verifyUrl` today in ANY mode, so withholding it adds no verification and removes none: it only stops the engine from asserting strength it does not have. `pasco check` warns instead when a document host is declared, or defaults to, `direct` (`check/verify-url-document-host`, §18.8). A row that declares `verifyMode` with no `verifyUrl` fails `load`: a strength with no pointer asserts nothing (§18.2, D12).").optional(), "issued": z.string().date().describe("YYYY-MM-DD. Facts are language-independent (GEO anchor). Month/year precision allowed (YYYY-MM via YYYY-MM-01).").optional(), "expires": z.string().date().describe("YYYY-MM-DD. Facts are language-independent (GEO anchor). Month/year precision allowed (YYYY-MM via YYYY-MM-01).").optional(), "visibility": z.enum(["public","unlisted","private"]).describe("D17/§18.5, D27: first-class visibility. Renderers and the JSON-LD they embed emit only `public`; `unlisted` is shared on request (client DMs) and no renderer emits it; `private` never leaves the workspace through a rendered surface. The field is optional on `credentials`, `artifacts`, `projects` and `experience`, and absent = `private` (D27, schema v2.0): publication is an explicit act. `achievements` requires the field and `pasco migrate` never writes it; on the four optional blocks, migrate wrote `visibility: public` on pre-v2.0 rows to preserve their output. `pasco export profile` emits the public projection by default and `--all` returns the full SSOT (D27, schema v2.0).").optional() }).strict().describe("v1.4 (D17, §18.2): a third-party attestation. JSON-LD payoff (§18.9): `Person.hasCredential` → `EducationalOccupationalCredential` (public only).")).describe("v1.4 (D17, §18): the proof layer — third-party attestations (certificates, titles, awards, patents). Pointer-first: the workspace declares pointers, the engine never owns binaries (D14). Naming discipline (§18.1): never called evidence.").optional(), "artifacts": z.array(z.object({ "id": z.string().regex(new RegExp("^[a-z0-9][a-z0-9._:-]*$")).min(1).describe("v1.3 (D18, §19.2): stable entry id — the ledger address. Unique per block for the ledger row blocks (`experience`, `projects`, `publications`, `education`, `press`): core-checked, fails validation; JSON Schema cannot express uniqueness. `faq[]` is root and not ledger-tracked, so its ids are enforced where they are addressed — `pasco edit` refuses an ambiguous id — not by the schema. Optional: rows without id are listed by `pasco status` as untracked."), "kind": z.enum(["portfolio","gallery","showreel","dataset","document","code"]).describe("D17/§18.2: work/media kind."), "title": z.string().min(1).describe("Work title (proper noun → invariant string, §11)."), "description": langMapKeys(z.object({ "en": z.string() }).catchall(z.string())).optional(), "locator": z.object({ "url": z.string().url().regex(new RegExp("^https?://")).min(7).describe("http(s) ONLY (issue #53): the SSOT validates the scheme at the boundary so renderers emit any SSOT URL verbatim with zero per-emit filtering. `format: uri` alone admits non-http schemes (javascript:, data:, vbscript:) — the pattern is the assertion; format stays as annotation for schema-aware consumers. Case-sensitive per ECMA-262 regex (JSON Schema patterns carry no flags); an uppercase scheme fails loudly (D12 fail class), it is not a security hole.").optional(), "path": z.string().min(1).describe("In-workspace `media/…` or external under PASCO_EVIDENCE_ROOT — capability matrix (§18.3): NEVER emitted as a public URL while the workspace is private (D14); reaches public surfaces only via renderer assets/ output (M8).").optional() }).strict().describe("Exactly one of `url` | `path` (§18.3 capability matrix). The oneOf expresses the XOR for JSON Schema consumers; the generated Zod cannot express required-without-property, so core re-checks the XOR post-Zod (D12 fail class, ledger precedent)."), "checksum": z.string().regex(new RegExp("^sha256:[a-f0-9]{64}$")).describe("Immutable artifacts only (§18.6): recorded at compile for byte-stable bundling (M8).").optional(), "license": z.string().min(1).describe("Usage rights for the work (e.g. CC-BY-4.0).").optional(), "tags": z.array(z.string()).describe("Multi-area selection (§18.9): renderers select by platform + lang + tags; one workspace, many areas.").optional(), "visibility": z.enum(["public","unlisted","private"]).describe("D17/§18.5, D27: first-class visibility. Renderers and the JSON-LD they embed emit only `public`; `unlisted` is shared on request (client DMs) and no renderer emits it; `private` never leaves the workspace through a rendered surface. The field is optional on `credentials`, `artifacts`, `projects` and `experience`, and absent = `private` (D27, schema v2.0): publication is an explicit act. `achievements` requires the field and `pasco migrate` never writes it; on the four optional blocks, migrate wrote `visibility: public` on pre-v2.0 rows to preserve their output. `pasco export profile` emits the public projection by default and `--all` returns the full SSOT (D27, schema v2.0).").optional() }).strict().describe("v1.4 (D17, §18.2): a work or media item. JSON-LD payoff (§18.9): surfaces as CreativeWork/ImageGallery/VideoObject/Dataset per platform (renderer-curated, D5).")).describe("v1.4 (D17, §18): works/media items (portfolio, gallery, showreel, dataset, document, code), pointer-first via `locator`. Naming discipline (§18.1): never called evidence — canonical blocks keep their domains (publications/press/projects are NOT registry kinds, they reference registry ids).").optional(), "faq": z.array(z.object({ "id": z.string().regex(new RegExp("^[a-z0-9][a-z0-9._:-]*$")).min(1).describe("v1.3 (D18, §19.2): stable entry id — the ledger address. Unique per block for the ledger row blocks (`experience`, `projects`, `publications`, `education`, `press`): core-checked, fails validation; JSON Schema cannot express uniqueness. `faq[]` is root and not ledger-tracked, so its ids are enforced where they are addressed — `pasco edit` refuses an ambiguous id — not by the schema. Optional: rows without id are listed by `pasco status` as untracked."), "q": langMapKeys(z.object({ "en": z.string().min(1).max(90) }).catchall(z.string().min(1).max(90))).describe("v1.10 (#288): the question, ≤ 90 chars per value. Unique per workspace — JSON Schema cannot express it: it is a geoCheck v2 rule (#289, `geo/faq-coverage`); duplicates collapse into one answer surface."), "a": langMapKeys(z.object({ "en": z.string().min(1).max(320) }).catchall(z.string().min(1).max(320))).describe("v1.10 (#288): the answer, ≤ 320 chars per value — beyond that it is prose, not an answer. The owner's assertion (D11/D14), never invented copy."), "source": z.string().url().regex(new RegExp("^https?://")).min(7).describe("http(s) ONLY (issue #53): the SSOT validates the scheme at the boundary so renderers emit any SSOT URL verbatim with zero per-emit filtering. `format: uri` alone admits non-http schemes (javascript:, data:, vbscript:) — the pattern is the assertion; format stays as annotation for schema-aware consumers. Case-sensitive per ECMA-262 regex (JSON Schema patterns carry no flags); an uppercase scheme fails loudly (D12 fail class), it is not a security hole.").optional() }).strict().describe("v1.10 (issue #288): ONE citable Q&A pair — the fact pair the `FAQPage` JSON-LD node projects (#316); the answer is the owner's assertion, rendered deterministically (same curation rule as `bios[]`).")).min(3).max(20).describe("v1.10 (issue #288): the citable answer surface — the questions THIS entity answers, as fact pairs (never generated copy, D11/D14). 3–20 entries: below 3 there is no surface; above 20 it is a page, not a profile. The `structuredData()` projection (a `FAQPage` node ONLY when present, never an empty FAQPage) ships in #316; the citability rules beyond JSON Schema are geoCheck v2 (#289).").optional(), "releases": z.array(z.object({ "id": z.string().regex(new RegExp("^[a-z0-9][a-z0-9-]*$")).describe("Stable release id (`v0-3-0`, `2026-10-launch`). The CLI addresses a release by it; it never changes."), "version": z.string().regex(new RegExp("^[0-9]+\\.[0-9]+\\.[0-9]+(?:[-+][0-9A-Za-z.-]+)?$")).describe("The published semver version this event describes (the tag's version, not the schema version)."), "date": z.string().date().describe("YYYY-MM-DD. Facts are language-independent (GEO anchor). Month/year precision allowed (YYYY-MM via YYYY-MM-01)."), "summary": langMapKeys(z.object({ "en": z.string() }).catchall(z.string())).optional(), "changedUnits": z.array(z.string()).describe("The §19.2 ledger keys this release changed (`identity`, `projects:foo`, …). The fan-out compares each declared surface against these units' ledger records.").optional(), "surfaces": z.array(z.string().min(1)).min(1).describe("The presence surfaces this release must reach, as platforms/registry.yaml slugs of any RELEASE `kind` (profile · repo-meta · distribution). An identity row (kind: identity) is a link target with no renderable body: it is a registry kind, never a release surface, and `pasco release plan` refuses it. Order here is declaration order; `pasco release plan` sorts by kind (repo-meta → profile → distribution), then slug.") }).strict().describe("v1.15 (D23, #262): one release event. `changedUnits[]` + `surfaces[]` are the fan-out; the state per surface is DERIVED from the §19 ledger, never stored here.")).describe("v1.15 (D23, #262): the release event and its fan-out. A release is the unit that has surfaces and a changed set; `pasco release plan` derives the ordered fan-out from it, reusing the §19 ledger semantics (in-sync/stale/never) instead of a second state model. Optional and additive: a workspace without releases[] validates and every earlier command reads exactly as before.").optional(), "achievements": z.array(z.object({ "id": z.string().regex(new RegExp("^[a-z0-9][a-z0-9._:-]*$")).min(1).describe("v1.3 (D18, §19.2): stable entry id — the ledger address. Unique per block for the ledger row blocks (`experience`, `projects`, `publications`, `education`, `press`): core-checked, fails validation; JSON Schema cannot express uniqueness. `faq[]` is root and not ledger-tracked, so its ids are enforced where they are addressed — `pasco edit` refuses an ambiguous id — not by the schema. Optional: rows without id are listed by `pasco status` as untracked."), "statement": langMapKeys(z.object({ "en": z.string() }).catchall(z.string())), "kind": z.enum(["metric","milestone"]).describe("`metric` requires `metric`; `milestone` requires it ABSENT. An award belongs in `credentials[]` — the achievement references it."), "metric": z.object({ "value": z.number().describe("The measured number. Absent with `target` present = a PLANNED goal (status derived, never stored).").optional(), "target": z.number().describe("The goal number. Absent with `value` present = a measurement with no goal (status `measured`).").optional(), "baseline": z.number().describe("Where the result started, when it is a delta (`72 → 4`). Context only: status compares `value` against `target`, never against the baseline.").optional(), "unit": z.string().min(1).describe("What the numbers count (`tutors`, `hours`, `%`). Required: a number with no unit is not a metric."), "direction": z.enum(["increase","decrease","maintain"]).describe("Which way is better. Absent = `increase` (the declared default in core `achievementStatus()`; never inferred from the baseline).").optional() }).strict().describe("v1.16 (D24, #446): the numeric shape of a `metric` achievement. Structured — never a free-text string — so the status can be derived and the CLI can render `72 h → 4 h` without parsing prose.").optional(), "refs": z.array(z.string().regex(new RegExp("^(experience|projects|publications|education|press|credentials|artifacts):[a-z0-9][a-z0-9._:-]*$"))).refine((arr) => arr.every((item, i) => arr.indexOf(item) == i), "All items must be unique!").describe("The units this result belongs to, as `block:id` strings. The refs are resolved by core (a dangling ref fails `load`, same class as `artifactRefs`), and they are what the CLI groups the log by.").optional(), "source": z.string().url().regex(new RegExp("^https?://")).min(7).describe("http(s) ONLY (issue #53): the SSOT validates the scheme at the boundary so renderers emit any SSOT URL verbatim with zero per-emit filtering. `format: uri` alone admits non-http schemes (javascript:, data:, vbscript:) — the pattern is the assertion; format stays as annotation for schema-aware consumers. Case-sensitive per ECMA-262 regex (JSON Schema patterns carry no flags); an uppercase scheme fails loudly (D12 fail class), it is not a security hole.").optional(), "artifactId": z.string().regex(new RegExp("^[a-z0-9][a-z0-9._:-]*$")).min(1).describe("v1.3 (D18, §19.2): stable entry id — the ledger address. Unique per block for the ledger row blocks (`experience`, `projects`, `publications`, `education`, `press`): core-checked, fails validation; JSON Schema cannot express uniqueness. `faq[]` is root and not ledger-tracked, so its ids are enforced where they are addressed — `pasco edit` refuses an ambiguous id — not by the schema. Optional: rows without id are listed by `pasco status` as untracked.").optional(), "credentialId": z.string().regex(new RegExp("^[a-z0-9][a-z0-9._:-]*$")).min(1).describe("v1.3 (D18, §19.2): stable entry id — the ledger address. Unique per block for the ledger row blocks (`experience`, `projects`, `publications`, `education`, `press`): core-checked, fails validation; JSON Schema cannot express uniqueness. `faq[]` is root and not ledger-tracked, so its ids are enforced where they are addressed — `pasco edit` refuses an ambiguous id — not by the schema. Optional: rows without id are listed by `pasco status` as untracked.").optional(), "basis": z.enum(["measured","estimated","reported","attested"]).describe("HOW the result is known — the honesty field, not a gate (capture first, prove later): `measured` instrumented/documented · `estimated` derived from partial data · `reported` the person's own account (a first-class value: honest, not blocked) · `attested` a third party confirms."), "date": z.string().date().describe("YYYY-MM-DD. Facts are language-independent (GEO anchor). Month/year precision allowed (YYYY-MM via YYYY-MM-01).").optional(), "visibility": z.enum(["public","unlisted","private"]).describe("D17/§18.5, D27: first-class visibility. Renderers and the JSON-LD they embed emit only `public`; `unlisted` is shared on request (client DMs) and no renderer emits it; `private` never leaves the workspace through a rendered surface. The field is optional on `credentials`, `artifacts`, `projects` and `experience`, and absent = `private` (D27, schema v2.0): publication is an explicit act. `achievements` requires the field and `pasco migrate` never writes it; on the four optional blocks, migrate wrote `visibility: public` on pre-v2.0 rows to preserve their output. `pasco export profile` emits the public projection by default and `--all` returns the full SSOT (D27, schema v2.0).") }).strict().describe("v1.16 (D24, #446): one row of the career impact log — a result, the units it belongs to, and how it is known. The status is DERIVED by core `achievementStatus()`, never stored here.")).describe("v1.16 (D24, #446): the career impact log — what CHANGED, as opposed to `experience[].highlights` (what was done) and `projects[].evidence[]` (what can be proven). One ROOT log, never per-row `outcomes[]`: `refs[]` points at the units a result belongs to, so one result is not duplicated across rows. `target` without `value` is a planned goal and the status is DERIVED (planned | measured | achieved | partial), never stored. Optional and additive: a workspace without achievements[] validates and renders byte-identically. No `minItems`: `load()` normalizes an undeclared log to `[]` and `pasco export profile` emits it (the loaded-shape rule every list root follows), so an empty array must stay schema-valid: the engine's own export payload materializes it, and `minItems: 1` would reject it.").optional() }).strict().describe("Contract source (D3) for a profile-data workspace. The core `load()` parses facts/*.yaml, merges them into a single Profile and validates against THIS schema. Facts (dates, DOIs, URLs, ORCID) are language-independent and are the GEO anchor. Every text field is a langMap ({lang: value}) with EN required (D8, §11). Additive since v1 (semver minor): every earlier workspace still validates. v1.1: role as langMap (org stays invariant string), highlights as string[] per lang, publication.authors/url, root languages + education, identity.handle/timezone, patreon in checks; brand flavor (D15/§17) — `flavor`, org identity variant (orgName/logo/brandVoice/mission/tagline/established), socialHandles/press/audiences blocks, brand platforms, handle checks; newsletter/podcast are flavor-neutral (#481). New in v1.2 (D16): platform set = Postiz parity + operator extras — 43 platforms, one shared enum for both flavors, single-source dedup guard (check.platform). New in v1.3 (D18): per-entry deploy ledger — `deployments` (ledgerKey → surface → deployedAt/contentHash/source), optional stable `id`s on row blocks (experience/projects/publications/education/press), `origin: template` provenance flag. New in v1.4 (D17): evidence registry — `credentials[]` (third-party attestations: certificate/title/award/patent) and `artifacts[]` (works/media: portfolio/gallery/showreel/dataset/document/code), pointer-first (§18); `evidenceItem` gains `credentialId`/`artifactId` cross-refs, `publications[]`/`press[]` gain `artifactRefs`. Naming discipline (§18.1): the registry is never called evidence — `projects[].evidence[]` stays claims-only. New in v1.5 (issue #71): `identity.email` — the contact email as a first-class fact (schema.org `email` on Person/Organization), NOT a link — `links[]` stays http(s)-only (mailto: rejected, D12); a mailto: row in links[] broke the template and every real workspace after v1.4's scheme boundary (issue #53). New in v1.6 (issue #103): `identity.links[].role` — the link ROLE (`identity` | `realization` | `aggregator`), a translation layer onto schema.org (`url` | `sameAs` | `mainEntityOfPage`); absent role = `realization`, so every pre-v1.6 workspace stays VALIDATING unchanged (the rendered output does change — see §15.4). The JSON-LD `@id` is derived from the `role: identity` link and is ABSENT when no link carries it (never invented). Entity assembly moves to a single home (core/src/structured-data.ts), consumed by geoCheck and every renderer — the §18.9 credentialLdEntries precedent. New in v1.7 (issue #130): `kofi` — Ko-fi creator page as operator extra #10 (44 platforms), creator-monetization family; paste platform, no API deploy (D9). New in v1.8 (issue #133): `buymeacoffee`, `liberapay`, `gumroad`, `payhip` — the creator monetization platforms family (D16), operator extras #11–#14 (48 platforms); the family is declared in SPEC and descriptions (docs-first), not as a hard schema field; all four are paste platforms, no API deploy (D9). New in v1.9 (issue #137): `hotmart` — the Hotmart digital-products storefront + memberships (Members Area / recurring billing) serving the Spanish/Portuguese-speaking markets, in the `creator-monetization` family as operator extra #15 (49 platforms); paste platform, no API deploy (D9) — no management API is documented for the profile body (developers.hotmart.com covers sales/products [?], fetched 2026-10-05). New in v1.10 (issue #288): the answer-engine surface — `identity.definition` (the canonical per-language definition: ≤160 chars per value, must contain the entity name — the length cap is schema-enforced, the name check is a geoCheck rule, #289) and root `faq[]` (3–20 citable Q&A pairs: `q` ≤90 per value and unique per workspace, `a` ≤320, optional `$defs/url` `source`; below 3 there is no surface, above 20 it is a page, not a profile). The `structuredData()` projection of these fields (Person `description` + a separate `FAQPage` JSON-LD node, only when the fields exist) ships in #316. The same minor completes the version label of the §19.5 certification additions (issue #132 — shipped in `d172dffc` under the v1.9 URI). New in v1.12 (issue #333): `projects[]` gains `artifactRefs` — the third reference site (publications and press were the first two) — so a project names the work behind it, and published-vs-in-development is DERIVED from those artifacts (`visibility: public` AND `locator.url`), never stored (§20.1's derived-never-stored rule). New in v1.13 (issue #334): `identity.nationality` — the ISO 3166-1 alpha-2 nationality code as a citable fact (uppercase, e.g. `VE`); schema.org `Person.nationality` → `Country` with `identifier` on the JSON-LD. Single-valued in v1.13 (dual nationality would need an array — a future additive change). Optional and additive: a workspace that omits it validates and scores as before (it is outside the structured-data `ready` gate and completeness ratio). New in v1.14 (issue #349): `publication.kind` — the closed output classification (`journal-article` | `preprint` | `conference-abstract`) that replaces per-consumer venue-string heuristics; `peerReviewed` is DERIVED from `kind == journal-article`, never stored. Optional and additive: a row without `kind` validates and renders exactly as before. New in v1.15 (D23, #262): `releases[]` — the release EVENT and its fan-out. Each row names the version, the date, an optional summary, the ledger units it changed (`changedUnits`, §19.2 keys) and the presence surfaces it must reach (`surfaces`, registry slugs of any RELEASE `kind` — an identity row (kind: identity) is refused). Additive: a workspace without `releases[]` validates unchanged and every pre-v1.15 command reads exactly the same profile. New in v1.16 (D24, #446): `achievements[]` — the career impact log. Each row states a RESULT (`statement`), classifies it (`kind`: `metric` | `milestone`), attaches the numeric shape (`metric`: value/target/baseline/unit/direction), points at the units it belongs to (`refs`, `block:id`) and declares HOW the result is known (`basis`: measured | estimated | reported | attested) plus a required `visibility`. `target` without `value` is a PLANNED goal and the status is DERIVED at read time (`planned` | `measured` | `achieved` | `partial`), never stored. Optional and additive: a workspace without `achievements[]` validates and renders byte-identically. New in v2.0 (D27, #498): privacy is the default. `visibility` is optional with absent = `private` on `credentials[]`, `artifacts[]`, `projects[]` and `experience[]` (`projects[]` and `experience[]` gain the field; `credentials[]`/`artifacts[]` already carried it and change its default); `achievements[]` keeps the field required. Existing workspaces migrate with `pasco migrate`, which writes `visibility: public` on every row that lacks the field (idempotent; comments and layout preserved); `pasco doctor --contract-delta` reports any row still missing it. A `private` row never reaches a renderer or the JSON-LD it embeds; `pasco export profile` emits the public projection by default (`--all` returns the full SSOT, D27); `identity`, `bios` and `headlines` carry no field and stay public. Also in v2.0 (D32, #556): `credentials[].verifyMode` declares the STRENGTH of the `verifyUrl` pointer (`direct` | `lookup` | `request`; absent = `direct`, so a workspace that never declares it emits byte-identical JSON-LD and `[verify]` links). `lookup` and `request` withhold the structured-data `url` and the renderer link — the engine stops asserting that a consultation channel is the title's own proof — and `pasco check` gains `check/verify-url-document-host` (WARN) for a document host declared, or defaulted to, `direct`. Resolution of the pointer stays the `live-link` requirement (§18.8, M3/M4, unshipped: no offline check reads a `verifyUrl` in any mode). New in v2.1 (issue #586, D34): `identity.links[]` rows gain an optional `visibility` (`public` | `private`; absent = `public`, so every pre-v2.1 workspace keeps validating and publishing byte-identically — unlike the D27 entry blocks, a link row is public by construction and the field lets the owner declare it private at the origin). A `private` link reaches no public surface — not the JSON-LD `sameAs`/`@id`, not a renderer, not the default export projection — and it is a D28 egress unit, so flipping it to `public` is a privileged private→public transition. The same minor adds the `whatsapp` and `whatsapp-personal` platform values (issues #571/#563, D35): a claimed `whatsapp` handle emits a schema.org `contactPoint` (`telephone` derived from the handle's digits, `contactType`) instead of a `sameAs` member — a claimed handle's `wa.me` URL is never a profile-page reference — and the personal number's publication is the `visibility` field above. The same minor hardens `checks[].note` (issue #581): a check row's `note` must carry a provenance tier (`[OFICIAL]`/`[WEB]`/`[MI]`/`[INF]`/`[?]`) and a calendar-shaped date (`YYYY-MM-DD`, month 01-12 / day 01-31) — a provenance without source no longer passes validate, and the one-line fix for an existing row is to add the tier and the date.")

/** Platform ids in schema order — generated from `$defs.platform.enum` (D3/D16). */
export const PLATFORM_VALUES = ["github-readme", "linkedin", "upwork", "x", "researchgate", "substack", "patreon", "github-org", "bluesky", "instagram", "tiktok", "youtube", "spotify", "reddit", "mastodon", "soundcloud", "facebook", "linkedin-page", "instagram-standalone", "warpcast", "lemmy", "discord", "slack", "skool", "whop", "pinterest", "dribbble", "medium", "devto", "hashnode", "wordpress", "gmb", "listmonk", "twitch", "threads", "telegram", "nostr", "vk", "kick", "moltbook", "ghost", "mewe", "tumblr", "kofi", "buymeacoffee", "liberapay", "gumroad", "payhip", "hotmart", "whatsapp", "whatsapp-personal"] as const;

/** The profile-contract version this build validates — generated from the schema
 *  `$id` (issue #348). `pasco doctor` reports it; the published package ships no
 *  `schema/` directory, so this constant is the runtime's copy of the contract
 *  label. Never hand-edit: regenerate with `pnpm gen:zod`. */
export const PROFILE_SCHEMA_VERSION = "2.1";

/* ---------------------------------------------------------------------------
 * Generated helper — contract fidelity (D3).
 * JSON Schema `propertyNames: { enum: [en, es, fr] }` has no Zod equivalent, so
 * every langMap occurrence is wrapped with a superRefine enforcing the key enum.
 * ------------------------------------------------------------------------- */
const LANG_KEYS = ['en', 'es', 'fr'] as const;

function langMapKeys<S extends z.ZodTypeAny>(schema: S) {
  return schema.superRefine((value, ctx) => {
    if (typeof value !== 'object' || value === null) return;
    for (const key of Object.keys(value)) {
      if (!(LANG_KEYS as readonly string[]).includes(key)) {
        ctx.addIssue({
          code: 'custom',
          path: [key],
          message: `unsupported language key '${key}' (allowed: en, es, fr)`,
        });
      }
    }
  });
}

/* ---------------------------------------------------------------------------
 * The raw contract (issue #568, D19) — generated from schema/profile.schema.json.
 * Deep-equal to the file (parsed and re-serialized: same data, key order
 * preserved; NOT byte-identical — whitespace and inline-array layout differ).
 * `pasco contract` reads the contract offline from this copy. Never hand-edit:
 * regenerate with `pnpm gen:zod`.
 * ------------------------------------------------------------------------- */
export const PROFILE_SCHEMA_RAW: unknown = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://profile-as-code.dev/schema/v2.1/profile.schema.json",
  "title": "profile-as-code — user profile contract (v2.1)",
  "description": "Contract source (D3) for a profile-data workspace. The core `load()` parses facts/*.yaml, merges them into a single Profile and validates against THIS schema. Facts (dates, DOIs, URLs, ORCID) are language-independent and are the GEO anchor. Every text field is a langMap ({lang: value}) with EN required (D8, §11). Additive since v1 (semver minor): every earlier workspace still validates. v1.1: role as langMap (org stays invariant string), highlights as string[] per lang, publication.authors/url, root languages + education, identity.handle/timezone, patreon in checks; brand flavor (D15/§17) — `flavor`, org identity variant (orgName/logo/brandVoice/mission/tagline/established), socialHandles/press/audiences blocks, brand platforms, handle checks; newsletter/podcast are flavor-neutral (#481). New in v1.2 (D16): platform set = Postiz parity + operator extras — 43 platforms, one shared enum for both flavors, single-source dedup guard (check.platform). New in v1.3 (D18): per-entry deploy ledger — `deployments` (ledgerKey → surface → deployedAt/contentHash/source), optional stable `id`s on row blocks (experience/projects/publications/education/press), `origin: template` provenance flag. New in v1.4 (D17): evidence registry — `credentials[]` (third-party attestations: certificate/title/award/patent) and `artifacts[]` (works/media: portfolio/gallery/showreel/dataset/document/code), pointer-first (§18); `evidenceItem` gains `credentialId`/`artifactId` cross-refs, `publications[]`/`press[]` gain `artifactRefs`. Naming discipline (§18.1): the registry is never called evidence — `projects[].evidence[]` stays claims-only. New in v1.5 (issue #71): `identity.email` — the contact email as a first-class fact (schema.org `email` on Person/Organization), NOT a link — `links[]` stays http(s)-only (mailto: rejected, D12); a mailto: row in links[] broke the template and every real workspace after v1.4's scheme boundary (issue #53). New in v1.6 (issue #103): `identity.links[].role` — the link ROLE (`identity` | `realization` | `aggregator`), a translation layer onto schema.org (`url` | `sameAs` | `mainEntityOfPage`); absent role = `realization`, so every pre-v1.6 workspace stays VALIDATING unchanged (the rendered output does change — see §15.4). The JSON-LD `@id` is derived from the `role: identity` link and is ABSENT when no link carries it (never invented). Entity assembly moves to a single home (core/src/structured-data.ts), consumed by geoCheck and every renderer — the §18.9 credentialLdEntries precedent. New in v1.7 (issue #130): `kofi` — Ko-fi creator page as operator extra #10 (44 platforms), creator-monetization family; paste platform, no API deploy (D9). New in v1.8 (issue #133): `buymeacoffee`, `liberapay`, `gumroad`, `payhip` — the creator monetization platforms family (D16), operator extras #11–#14 (48 platforms); the family is declared in SPEC and descriptions (docs-first), not as a hard schema field; all four are paste platforms, no API deploy (D9). New in v1.9 (issue #137): `hotmart` — the Hotmart digital-products storefront + memberships (Members Area / recurring billing) serving the Spanish/Portuguese-speaking markets, in the `creator-monetization` family as operator extra #15 (49 platforms); paste platform, no API deploy (D9) — no management API is documented for the profile body (developers.hotmart.com covers sales/products [?], fetched 2026-10-05). New in v1.10 (issue #288): the answer-engine surface — `identity.definition` (the canonical per-language definition: ≤160 chars per value, must contain the entity name — the length cap is schema-enforced, the name check is a geoCheck rule, #289) and root `faq[]` (3–20 citable Q&A pairs: `q` ≤90 per value and unique per workspace, `a` ≤320, optional `$defs/url` `source`; below 3 there is no surface, above 20 it is a page, not a profile). The `structuredData()` projection of these fields (Person `description` + a separate `FAQPage` JSON-LD node, only when the fields exist) ships in #316. The same minor completes the version label of the §19.5 certification additions (issue #132 — shipped in `d172dffc` under the v1.9 URI). New in v1.12 (issue #333): `projects[]` gains `artifactRefs` — the third reference site (publications and press were the first two) — so a project names the work behind it, and published-vs-in-development is DERIVED from those artifacts (`visibility: public` AND `locator.url`), never stored (§20.1's derived-never-stored rule). New in v1.13 (issue #334): `identity.nationality` — the ISO 3166-1 alpha-2 nationality code as a citable fact (uppercase, e.g. `VE`); schema.org `Person.nationality` → `Country` with `identifier` on the JSON-LD. Single-valued in v1.13 (dual nationality would need an array — a future additive change). Optional and additive: a workspace that omits it validates and scores as before (it is outside the structured-data `ready` gate and completeness ratio). New in v1.14 (issue #349): `publication.kind` — the closed output classification (`journal-article` | `preprint` | `conference-abstract`) that replaces per-consumer venue-string heuristics; `peerReviewed` is DERIVED from `kind == journal-article`, never stored. Optional and additive: a row without `kind` validates and renders exactly as before. New in v1.15 (D23, #262): `releases[]` — the release EVENT and its fan-out. Each row names the version, the date, an optional summary, the ledger units it changed (`changedUnits`, §19.2 keys) and the presence surfaces it must reach (`surfaces`, registry slugs of any RELEASE `kind` — an identity row (kind: identity) is refused). Additive: a workspace without `releases[]` validates unchanged and every pre-v1.15 command reads exactly the same profile. New in v1.16 (D24, #446): `achievements[]` — the career impact log. Each row states a RESULT (`statement`), classifies it (`kind`: `metric` | `milestone`), attaches the numeric shape (`metric`: value/target/baseline/unit/direction), points at the units it belongs to (`refs`, `block:id`) and declares HOW the result is known (`basis`: measured | estimated | reported | attested) plus a required `visibility`. `target` without `value` is a PLANNED goal and the status is DERIVED at read time (`planned` | `measured` | `achieved` | `partial`), never stored. Optional and additive: a workspace without `achievements[]` validates and renders byte-identically. New in v2.0 (D27, #498): privacy is the default. `visibility` is optional with absent = `private` on `credentials[]`, `artifacts[]`, `projects[]` and `experience[]` (`projects[]` and `experience[]` gain the field; `credentials[]`/`artifacts[]` already carried it and change its default); `achievements[]` keeps the field required. Existing workspaces migrate with `pasco migrate`, which writes `visibility: public` on every row that lacks the field (idempotent; comments and layout preserved); `pasco doctor --contract-delta` reports any row still missing it. A `private` row never reaches a renderer or the JSON-LD it embeds; `pasco export profile` emits the public projection by default (`--all` returns the full SSOT, D27); `identity`, `bios` and `headlines` carry no field and stay public. Also in v2.0 (D32, #556): `credentials[].verifyMode` declares the STRENGTH of the `verifyUrl` pointer (`direct` | `lookup` | `request`; absent = `direct`, so a workspace that never declares it emits byte-identical JSON-LD and `[verify]` links). `lookup` and `request` withhold the structured-data `url` and the renderer link — the engine stops asserting that a consultation channel is the title's own proof — and `pasco check` gains `check/verify-url-document-host` (WARN) for a document host declared, or defaulted to, `direct`. Resolution of the pointer stays the `live-link` requirement (§18.8, M3/M4, unshipped: no offline check reads a `verifyUrl` in any mode). New in v2.1 (issue #586, D34): `identity.links[]` rows gain an optional `visibility` (`public` | `private`; absent = `public`, so every pre-v2.1 workspace keeps validating and publishing byte-identically — unlike the D27 entry blocks, a link row is public by construction and the field lets the owner declare it private at the origin). A `private` link reaches no public surface — not the JSON-LD `sameAs`/`@id`, not a renderer, not the default export projection — and it is a D28 egress unit, so flipping it to `public` is a privileged private→public transition. The same minor adds the `whatsapp` and `whatsapp-personal` platform values (issues #571/#563, D35): a claimed `whatsapp` handle emits a schema.org `contactPoint` (`telephone` derived from the handle's digits, `contactType`) instead of a `sameAs` member — a claimed handle's `wa.me` URL is never a profile-page reference — and the personal number's publication is the `visibility` field above. The same minor hardens `checks[].note` (issue #581): a check row's `note` must carry a provenance tier (`[OFICIAL]`/`[WEB]`/`[MI]`/`[INF]`/`[?]`) and a calendar-shaped date (`YYYY-MM-DD`, month 01-12 / day 01-31) — a provenance without source no longer passes validate, and the one-line fix for an existing row is to add the tier and the date.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "identity"
  ],
  "properties": {
    "identity": {
      "$ref": "#/$defs/identity",
      "description": "Canonical identity. THE source of truth for URLs and names (GEO anchor)."
    },
    "flavor": {
      "type": "string",
      "enum": [
        "person",
        "brand"
      ],
      "description": "v1.1 (additive): workspace flavor (D15). person (default, absent = person) or brand. Brand enables the org identity variant, the socialHandles/press/audiences blocks and Organization GEO (§17); newsletter/podcast are flavor-neutral (#481)."
    },
    "socialHandles": {
      "type": "array",
      "items": {
        "$ref": "#/$defs/socialHandle"
      },
      "description": "v1.1 (additive, brand): the brand handle matrix — one row per platform with claim status. Seeded from the operator's brand-handles availability sweep (§17)."
    },
    "newsletter": {
      "$ref": "#/$defs/newsletter",
      "description": "v1.1 (additive, flavor-neutral #481): the identity's newsletter surface (Substack/Ghost) — a person or a brand may declare it."
    },
    "podcast": {
      "$ref": "#/$defs/podcast",
      "description": "v1.1 (additive, flavor-neutral #481): the identity's podcast (Spotify show/RSS) — a person or a brand may declare it."
    },
    "press": {
      "type": "array",
      "items": {
        "$ref": "#/$defs/pressItem"
      },
      "description": "v1.1 (additive, brand): media mentions of the brand (verifiable, dated)."
    },
    "audiences": {
      "type": "object",
      "additionalProperties": {
        "$ref": "#/$defs/langMap"
      },
      "description": "v1.1 (additive, brand): brand audiences — reader profiles (not recruiters). Audience name → per-lang angle (same shape as positioning.audiences; brand-facing)."
    },
    "positioning": {
      "$ref": "#/$defs/positioning",
      "description": "Value proposition: statement, per-audience angles, GEO intent."
    },
    "bios": {
      "type": "array",
      "items": {
        "$ref": "#/$defs/bio"
      },
      "description": "Curated bio per platform+lang+length. Generated by `pasco refine`, chosen by the user, stored here."
    },
    "headlines": {
      "type": "array",
      "items": {
        "$ref": "#/$defs/headline"
      },
      "description": "Headline per platform+lang (the 1-line under the name)."
    },
    "skills": {
      "type": "array",
      "items": {
        "$ref": "#/$defs/skill"
      }
    },
    "experience": {
      "type": "array",
      "items": {
        "$ref": "#/$defs/experienceItem"
      }
    },
    "education": {
      "type": "array",
      "items": {
        "$ref": "#/$defs/educationItem"
      },
      "description": "v1.1 (additive): formal education. v1 workspaces keep education inside experience[] with role = degree."
    },
    "languages": {
      "type": "array",
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "code",
          "level"
        ],
        "properties": {
          "code": {
            "$ref": "#/$defs/lang"
          },
          "level": {
            "type": "string",
            "enum": [
              "native",
              "fluent",
              "advanced",
              "intermediate",
              "basic"
            ]
          }
        }
      },
      "description": "v1.1 (additive): spoken languages. v1 workspaces document them as comments in skills.yaml."
    },
    "projects": {
      "type": "array",
      "items": {
        "$ref": "#/$defs/project"
      }
    },
    "publications": {
      "type": "array",
      "items": {
        "$ref": "#/$defs/publication"
      },
      "description": "Citable research output — a peer-reviewed article, a preprint or a conference abstract, classified by the optional `kind` (v1.14); `peerReviewed` is derived from `kind == journal-article`, never stored. DOI/ORCID resolvable → GEO citability."
    },
    "keywords": {
      "$ref": "#/$defs/keywords",
      "description": "SEO per platform + GEO associations/claims (cross-cutting layer, D7)."
    },
    "checks": {
      "type": "array",
      "items": {
        "$ref": "#/$defs/check"
      },
      "description": "User-level declarative checks. The union with the platform skill's checks.yaml decides which premises run (`fact-present`); when this catalog declares checks it is the whole cap catalog (never merged row by row with the package defaults), and no skill `max-chars` row reaches the limit executor (SPEC §7)."
    },
    "active": {
      "type": "object",
      "additionalProperties": {
        "$ref": "#/$defs/activeEntry"
      },
      "description": "Which bio/headline variant is LIVE per platform (D11: user picks, engine records)."
    },
    "deployments": {
      "type": "object",
      "propertyNames": {
        "pattern": "^(identity|positioning|keywords)$|^(bios|headlines|skills|socialHandles|experience|projects|publications|education|press):.+$"
      },
      "additionalProperties": {
        "$ref": "#/$defs/deploymentSurfaces"
      },
      "description": "v1.3 (D18, §19): per-entry deploy ledger — ledgerKey → surface → record. Keys are constrained above for JSON Schema consumers; the generated Zod drops propertyNames, so core re-checks key patterns, surface enums, duplicate ids and ambiguous composite keys post-Zod (D12 fail class). Only `pasco` mutates this block (same write rule as refine --choose, D14)."
    },
    "credentials": {
      "type": "array",
      "items": {
        "$ref": "#/$defs/credential"
      },
      "description": "v1.4 (D17, §18): the proof layer — third-party attestations (certificates, titles, awards, patents). Pointer-first: the workspace declares pointers, the engine never owns binaries (D14). Naming discipline (§18.1): never called evidence."
    },
    "artifacts": {
      "type": "array",
      "items": {
        "$ref": "#/$defs/artifact"
      },
      "description": "v1.4 (D17, §18): works/media items (portfolio, gallery, showreel, dataset, document, code), pointer-first via `locator`. Naming discipline (§18.1): never called evidence — canonical blocks keep their domains (publications/press/projects are NOT registry kinds, they reference registry ids)."
    },
    "faq": {
      "type": "array",
      "items": {
        "$ref": "#/$defs/faqEntry"
      },
      "minItems": 3,
      "maxItems": 20,
      "description": "v1.10 (issue #288): the citable answer surface — the questions THIS entity answers, as fact pairs (never generated copy, D11/D14). 3–20 entries: below 3 there is no surface; above 20 it is a page, not a profile. The `structuredData()` projection (a `FAQPage` node ONLY when present, never an empty FAQPage) ships in #316; the citability rules beyond JSON Schema are geoCheck v2 (#289)."
    },
    "releases": {
      "type": "array",
      "items": {
        "$ref": "#/$defs/release"
      },
      "description": "v1.15 (D23, #262): the release event and its fan-out. A release is the unit that has surfaces and a changed set; `pasco release plan` derives the ordered fan-out from it, reusing the §19 ledger semantics (in-sync/stale/never) instead of a second state model. Optional and additive: a workspace without releases[] validates and every earlier command reads exactly as before."
    },
    "achievements": {
      "type": "array",
      "items": {
        "$ref": "#/$defs/achievement"
      },
      "description": "v1.16 (D24, #446): the career impact log — what CHANGED, as opposed to `experience[].highlights` (what was done) and `projects[].evidence[]` (what can be proven). One ROOT log, never per-row `outcomes[]`: `refs[]` points at the units a result belongs to, so one result is not duplicated across rows. `target` without `value` is a planned goal and the status is DERIVED (planned | measured | achieved | partial), never stored. Optional and additive: a workspace without achievements[] validates and renders byte-identically. No `minItems`: `load()` normalizes an undeclared log to `[]` and `pasco export profile` emits it (the loaded-shape rule every list root follows), so an empty array must stay schema-valid: the engine's own export payload materializes it, and `minItems: 1` would reject it."
    }
  },
  "$defs": {
    "lang": {
      "type": "string",
      "enum": [
        "en",
        "es",
        "fr"
      ],
      "description": "Supported languages. EN required (international recruiters), ES native, FR desirable (D8)."
    },
    "langMap": {
      "type": "object",
      "required": [
        "en"
      ],
      "propertyNames": {
        "$ref": "#/$defs/lang"
      },
      "additionalProperties": {
        "type": "string"
      },
      "description": "Text in one or more languages. EN is ALWAYS required — a schema rule enforced by `pasco validate` (§11). Key restriction via propertyNames (enum en/es/fr). Value typing via additionalProperties (issue #86, F3): every consumer assumes Record<string, string>, so non-string values (0, [], {}) are invalid at the boundary — the generated Zod already enforced this (gen-zod materializes the langMap shape); the JSON Schema now matches it (no engine change). Empty strings stay schema-valid BY DESIGN — they count as ABSENT at the text accessor (issue #84, option (a) ratified).",
      "minProperties": 1
    },
    "langMapList": {
      "type": "object",
      "required": [
        "en"
      ],
      "propertyNames": {
        "$ref": "#/$defs/lang"
      },
      "additionalProperties": {
        "type": "array",
        "items": {
          "type": "string"
        }
      },
      "description": "v1.1 (additive): like langMap but values are string arrays (bullets). Used by experience.highlights to express list-shaped content per language."
    },
    "url": {
      "type": "string",
      "format": "uri",
      "pattern": "^https?://",
      "minLength": 7,
      "description": "http(s) ONLY (issue #53): the SSOT validates the scheme at the boundary so renderers emit any SSOT URL verbatim with zero per-emit filtering. `format: uri` alone admits non-http schemes (javascript:, data:, vbscript:) — the pattern is the assertion; format stays as annotation for schema-aware consumers. Case-sensitive per ECMA-262 regex (JSON Schema patterns carry no flags); an uppercase scheme fails loudly (D12 fail class), it is not a security hole."
    },
    "date": {
      "type": "string",
      "format": "date",
      "description": "YYYY-MM-DD. Facts are language-independent (GEO anchor). Month/year precision allowed (YYYY-MM via YYYY-MM-01)."
    },
    "platform": {
      "type": "string",
      "enum": [
        "github-readme",
        "linkedin",
        "upwork",
        "x",
        "researchgate",
        "substack",
        "patreon",
        "github-org",
        "bluesky",
        "instagram",
        "tiktok",
        "youtube",
        "spotify",
        "reddit",
        "mastodon",
        "soundcloud",
        "facebook",
        "linkedin-page",
        "instagram-standalone",
        "warpcast",
        "lemmy",
        "discord",
        "slack",
        "skool",
        "whop",
        "pinterest",
        "dribbble",
        "medium",
        "devto",
        "hashnode",
        "wordpress",
        "gmb",
        "listmonk",
        "twitch",
        "threads",
        "telegram",
        "nostr",
        "vk",
        "kick",
        "moltbook",
        "ghost",
        "mewe",
        "tumblr",
        "kofi",
        "buymeacoffee",
        "liberapay",
        "gumroad",
        "payhip",
        "hotmart",
        "whatsapp",
        "whatsapp-personal"
      ],
      "description": "Platform set (ONE source, dedup). v1: person surfaces. v1.1 (additive, brand §17): brand surfaces + the socialHandles matrix key space. v1.2 (additive, D16): Postiz parity + operator extras — 43 platforms; new slugs Postiz-aligned verbatim (linkedin-page, instagram-standalone, devto, gmb, warpcast, moltbook, mewe, tumblr); ghost is an operator extra Postiz lacks (docs.postiz.com llms.txt: 34 providers, fetched 2026-09-02). v1.7 (issue #130): kofi — Ko-fi creator page, operator extra #10, 44 total; creator-monetization family, paste flow (D9). v1.8 (issue #133): buymeacoffee, liberapay, gumroad, payhip — creator monetization platforms (D16 family), operator extras #11–#14, 48 total; paste flow (D9). v1.9 (issue #137): hotmart — Hotmart digital-products storefront + memberships (Members Area / recurring billing), operator extra #15, 49 total; creator-monetization family, paste flow (D9). v2.1 (issues #571/#563, D35): whatsapp (WhatsApp Business) + whatsapp-personal — messaging family, operator extras #16/#17, 51 total; the handle is E.164 without `+` and a claimed row carries `https://wa.me/<digits>` (no scheme exception); a claimed `whatsapp` handle emits a schema.org `contactPoint` instead of a `sameAs` member, and the personal number's publication is D34's `visibility` field on its `identity.links[]` row."
    },
    "identity": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "name"
      ],
      "properties": {
        "name": {
          "type": "string",
          "minLength": 1
        },
        "email": {
          "type": "string",
          "pattern": "^[^@\\s\"']+@[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?(\\.[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?)+$",
          "description": "v1.5 (additive, issue #71): contact email of the person/brand (schema.org `email` on Person/Organization). A fact like name/location — NOT a link: renderers emit it as a mailto: href in the Links section and as the JSON-LD `email` property; `sameAs` stays page-URLs-only. Lives OUTSIDE identity.links[] by design — the ^https?:// rule of $defs/url (issue #53) stays strict on every URL field, so a mailto: row in links[] fails validation (D12). RFC-5322-adjacent (issue #71 review): local part lax (no whitespace/quotes), domain hostname-shaped (labels [A-Za-z0-9-], no empty/trailing/consecutive dots — unicode domains must use punycode)."
        },
        "definition": {
          "$ref": "#/$defs/definition",
          "description": "v1.10 (issue #288): the canonical definition of this identity per language — one sentence of the form 'X is a …'; maps to schema.org `description` on Person (#316); on the brand branch it wins over `mission` in the same slot, with `mission` as the byte-identical fallback for a definition-less brand."
        },
        "handle": {
          "type": "string",
          "description": "v1.1: primary handle (e.g. X @cluciani_ve)."
        },
        "timezone": {
          "type": "string",
          "description": "v1.1: IANA timezone (e.g. America/Guayaquil)."
        },
        "orgName": {
          "type": "string",
          "minLength": 1,
          "description": "v1.1 (additive, brand): legal/registered org name when it differs from the display name (name = display, e.g. 'Topia Press')."
        },
        "logo": {
          "$ref": "#/$defs/url",
          "description": "v1.1 (additive, brand): logo URL (schema.org Organization logo)."
        },
        "brandVoice": {
          "$ref": "#/$defs/brandVoice",
          "description": "v1.1 (additive, brand): tone matrix seed — tone + values + avoid. Per-platform voice lives in the platform skill."
        },
        "mission": {
          "$ref": "#/$defs/langMap",
          "description": "v1.1 (additive, brand): the brand's mission (schema.org Organization description)."
        },
        "tagline": {
          "$ref": "#/$defs/langMap",
          "description": "v1.1 (additive, brand): the one-line tagline (schema.org Organization slogan)."
        },
        "established": {
          "$ref": "#/$defs/date",
          "description": "v1.1 (additive, brand): founding date (schema.org Organization foundingDate)."
        },
        "location": {
          "type": "string"
        },
        "nationality": {
          "type": "string",
          "pattern": "^[A-Z]{2}$",
          "description": "v1.13 (issue #334): ISO 3166-1 alpha-2 nationality code (uppercase, e.g. `VE`), a fact distinct from `location` (residence). Maps to schema.org `Person.nationality` as a `Country` node with `identifier` on the JSON-LD. Person-only by the standard's model: a `flavor: brand` workspace may declare it (identity is shared) but the Organization branch emits no `nationality` node — the value is not silently rewritten into a brand fact. The pattern asserts ISO 3166-1 alpha-2 FORM only — `ve`, `Venezuela` and `VEN` fail loudly (ECMA-262 pattern, no flags; D12 fail class); membership in the published code list is not enforced. Optional: outside the structured-data `ready` gate and completeness ratio, so absence changes nothing."
        },
        "photo": {
          "$ref": "#/$defs/url"
        },
        "links": {
          "type": "array",
          "items": {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "url"
            ],
            "properties": {
              "platform": {
                "type": "string"
              },
              "label": {
                "type": "string"
              },
              "role": {
                "type": "string",
                "enum": [
                  "identity",
                  "realization",
                  "aggregator"
                ],
                "description": "v1.6 (#103): the ROLE this link plays with respect to the entity — a translation layer of this engine onto schema.org, never standard vocabulary. `identity` → schema.org:url (the page IS the entity; strong authority; the one eligible for JSON-LD @id). `realization` (DEFAULT when absent) → schema.org:sameAs (the page indirectly indicates the entity; weak authority; these — and only these — form the sameAs set). `aggregator` → schema.org:mainEntityOfPage (link-in-bio / redirector that aggregates references to the entity; medium authority; never eligible for @id). Absence keeps every pre-v1.6 workspace VALIDATING unchanged (additive) — it does NOT keep the output byte-identical: v1.6 also makes github-readme emit jobTitle/worksFor, narrows sameAs to realization links (+ claimed handles), and adds the geo/entity-id gap report."
              },
              "url": {
                "$ref": "#/$defs/url"
              },
              "visibility": {
                "type": "string",
                "enum": [
                  "public",
                  "private"
                ],
                "description": "v2.1 (issue #586, D34): the link row's publication state. Absent = `public` — unlike the D27 entry blocks (absent = `private`), a link row is public by construction, so the default keeps every pre-v2.1 workspace validating and publishing byte-identically; the field exists so the owner declares a sensitive row private at the origin. A `private` link reaches no public surface: not the JSON-LD `sameAs`/`@id`, not a renderer, not the default export projection; it is a D28 egress unit, so flipping it to `public` is a privileged private→public transition. The enum is `public`|`private` only — `unlisted` (D27) is a share-on-request state for entry blocks and has no link consumer."
              }
            }
          },
          "description": "Canonical link set. Renderers and skills read URLs ONLY from here — no per-platform URL duplication (drift source). v1.6 (#103): items carry an optional `role` distinguishing the entity's own page (schema.org:url) from pages that merely indicate it (schema.org:sameAs) or aggregate references to it (schema.org:mainEntityOfPage). v2.1 (#586, D34): items carry an optional `visibility` (`public`|`private`, absent = `public`) — a `private` row reaches no public surface (sameAs/@id, renderers, the default export) and is a D28 egress unit."
        }
      }
    },
    "positioning": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "statement": {
          "$ref": "#/$defs/langMap"
        },
        "audiences": {
          "type": "object",
          "additionalProperties": {
            "$ref": "#/$defs/langMap"
          },
          "description": "Audience name → per-lang angle (e.g. recruiter / client / academia)."
        },
        "geo": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "semanticAssociations": {
              "type": "array",
              "items": {
                "type": "string"
              },
              "minItems": 3,
              "maxItems": 5,
              "description": "3-5 anchors an LLM should associate with the person (e.g. 'física', 'innovación educativa', 'soberanía de IA'). Seeded without stuffing (§8)."
            },
            "citationsGoal": {
              "$ref": "#/$defs/langMap"
            }
          }
        }
      }
    },
    "bio": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "platform",
        "lang",
        "length",
        "text"
      ],
      "properties": {
        "platform": {
          "$ref": "#/$defs/platform"
        },
        "lang": {
          "$ref": "#/$defs/lang"
        },
        "length": {
          "type": "string",
          "enum": [
            "short",
            "medium",
            "long"
          ]
        },
        "text": {
          "type": "string",
          "minLength": 1
        }
      }
    },
    "headline": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "platform",
        "lang",
        "text"
      ],
      "properties": {
        "platform": {
          "$ref": "#/$defs/platform"
        },
        "lang": {
          "$ref": "#/$defs/lang"
        },
        "text": {
          "type": "string",
          "minLength": 1
        }
      }
    },
    "skill": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "name"
      ],
      "properties": {
        "name": {
          "type": "string",
          "minLength": 1
        },
        "level": {
          "type": "string",
          "enum": [
            "novice",
            "intermediate",
            "advanced",
            "expert"
          ]
        },
        "keywords": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "geoKeywords": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "Terms a generative engine should match this skill with (GEO layer, D7)."
        },
        "platformWeights": {
          "type": "object",
          "additionalProperties": {
            "type": "number",
            "minimum": 0,
            "maximum": 1
          },
          "description": "How much this skill matters per platform (0..1). Feeds renderer keyword placement."
        }
      }
    },
    "experienceItem": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "role",
        "org",
        "start"
      ],
      "properties": {
        "id": {
          "$ref": "#/$defs/entryId"
        },
        "origin": {
          "$ref": "#/$defs/origin"
        },
        "role": {
          "anyOf": [
            {
              "type": "string",
              "minLength": 1
            },
            {
              "$ref": "#/$defs/langMap"
            }
          ],
          "description": "v1: string. v1.1 (additive): langMap — bilingual role titles."
        },
        "org": {
          "type": "string",
          "minLength": 1,
          "description": "Proper noun — invariant across languages (e.g. 'USFQ', 'Nimbus Labs'). Not a langMap: institutions are never translated (SPEC §11)."
        },
        "start": {
          "$ref": "#/$defs/date"
        },
        "end": {
          "anyOf": [
            {
              "$ref": "#/$defs/date"
            },
            {
              "const": "present"
            }
          ]
        },
        "highlights": {
          "anyOf": [
            {
              "$ref": "#/$defs/langMap"
            },
            {
              "$ref": "#/$defs/langMapList"
            }
          ],
          "description": "v1: langMap of strings (separator-delimited). v1.1 (additive): langMap of string arrays (bullets). The values stay strings — the pointer to what backs a bullet lives in `highlightRefs` (D31, #529), not in the text."
        },
        "highlightRefs": {
          "type": "array",
          "items": {
            "type": "string",
            "pattern": "^(experience|projects|publications|education|press|credentials|artifacts):[a-z0-9][a-z0-9._:-]*$"
          },
          "uniqueItems": true,
          "description": "Additive (D31, #529): the `block:id` units that back this role's `highlights` bullets, one list per row (not per bullet or per lang). Exactly the `achievements[].refs` grammar — same pattern, same resolution: core resolves them and a dangling ref fails `load` (same class as `artifactRefs`). `pasco audit` grades them (`claim-against-unbuilt` / `claim-without-proof`, SPEC §7.1). A document without this field validates unchanged."
        },
        "visibility": {
          "$ref": "#/$defs/visibility",
          "description": "v2.0 (D27, #498): the role's publication state. Absent = `private`, so an internal role never reaches a renderer by omission; `pasco migrate` wrote `public` on pre-v2.0 rows."
        }
      },
      "description": "start <= end is NOT expressible in JSON Schema — enforced by core.driftCheck (§12 note)."
    },
    "educationItem": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "degree",
        "institution",
        "start"
      ],
      "properties": {
        "id": {
          "$ref": "#/$defs/entryId"
        },
        "origin": {
          "$ref": "#/$defs/origin"
        },
        "degree": {
          "anyOf": [
            {
              "type": "string",
              "minLength": 1
            },
            {
              "$ref": "#/$defs/langMap"
            }
          ],
          "description": "v1.1: degree title (string or bilingual langMap)."
        },
        "institution": {
          "type": "string",
          "minLength": 1,
          "description": "Proper noun — invariant across languages (e.g. 'Universidad Central de Venezuela'). Not a langMap: institutions are never translated (SPEC §11)."
        },
        "field": {
          "anyOf": [
            {
              "type": "string"
            },
            {
              "$ref": "#/$defs/langMap"
            }
          ],
          "description": "v1.1: field of study (string or bilingual langMap)."
        },
        "start": {
          "$ref": "#/$defs/date"
        },
        "end": {
          "anyOf": [
            {
              "$ref": "#/$defs/date"
            },
            {
              "const": "present"
            }
          ]
        },
        "note": {
          "$ref": "#/$defs/langMap"
        }
      },
      "description": "v1.1 (additive): formal education entry."
    },
    "project": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "name"
      ],
      "properties": {
        "id": {
          "$ref": "#/$defs/entryId"
        },
        "origin": {
          "$ref": "#/$defs/origin"
        },
        "name": {
          "type": "string",
          "minLength": 1
        },
        "status": {
          "type": "string",
          "enum": [
            "active",
            "maintained",
            "archived",
            "experimental",
            "planning"
          ]
        },
        "description": {
          "$ref": "#/$defs/langMap"
        },
        "links": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/url"
          }
        },
        "keywords": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "evidence": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/evidenceItem"
          }
        },
        "artifactRefs": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/entryId"
          },
          "description": "v1.12 (D17/§18.1, issue #333): references `artifacts[].id` — the work behind this row. projects keep their domain (no duplication); target resolved by core (load fails on a dangling ref). Published-vs-in-development is DERIVED from the targets (`visibility` + `locator.url`), never stored (§20.1)."
        },
        "visibility": {
          "$ref": "#/$defs/visibility",
          "description": "v2.0 (D27, #498): the project's publication state. Absent = `private`, so internal work has a safe place to live; `pasco migrate` wrote `public` on pre-v2.0 rows."
        }
      }
    },
    "evidenceItem": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "claim",
        "source"
      ],
      "description": "Verifiable claim with source. Anti-pattern: unverifiable claims (dropped by cite-aware systems, §8).",
      "properties": {
        "claim": {
          "$ref": "#/$defs/langMap"
        },
        "source": {
          "$ref": "#/$defs/url"
        },
        "verified": {
          "$ref": "#/$defs/date"
        },
        "credentialId": {
          "$ref": "#/$defs/entryId",
          "description": "v1.4 (D17/§18.2): references `credentials[].id` — this claim is attested by that credential. Target resolved by core (load fails on a dangling ref)."
        },
        "artifactId": {
          "$ref": "#/$defs/entryId",
          "description": "v1.4 (D17/§18.2): references `artifacts[].id` — this claim is proven by that artifact. Target resolved by core (load fails on a dangling ref)."
        }
      }
    },
    "publication": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "title",
        "venue",
        "year"
      ],
      "properties": {
        "id": {
          "$ref": "#/$defs/entryId"
        },
        "origin": {
          "$ref": "#/$defs/origin"
        },
        "title": {
          "type": "string",
          "minLength": 1
        },
        "venue": {
          "type": "string",
          "minLength": 1
        },
        "year": {
          "type": "integer",
          "minimum": 1900,
          "maximum": 2100
        },
        "kind": {
          "type": "string",
          "enum": [
            "journal-article",
            "preprint",
            "conference-abstract"
          ],
          "description": "v1.14 (issue #349): the output's structured classification — journal-article (peer-reviewed, arbitrated), preprint (not yet peer-reviewed), conference-abstract (extended abstract, typically not full peer review). Closed enum, additive and extensible in a future minor. `peerReviewed` is DERIVED from `kind == journal-article` and never stored — the same derive-never-store discipline as published-vs-in-development (§20.1): a boolean exception needs a documented decision first. Optional: a row without `kind` validates and renders byte-identically to a pre-v1.14 workspace, so existing workspaces stay valid. Consumers that need counts MUST require the field explicitly instead of inferring it from `venue` — venue stays a free string, and a new venue must never fail a check."
        },
        "authors": {
          "type": "string",
          "description": "v1.1: author string (e.g. 'Luciani, C.' or 'Zambrano et al.')."
        },
        "doi": {
          "type": "string",
          "pattern": "^10\\.\\d{4,9}/\\S+$"
        },
        "orcidId": {
          "type": "string",
          "pattern": "^\\d{4}-\\d{4}-\\d{4}-\\d{3}[\\dX]$"
        },
        "url": {
          "$ref": "#/$defs/url",
          "description": "v1.1: resolvable URL for outputs without DOI (preprint, conference abstract)."
        },
        "artifactRefs": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/entryId"
          },
          "description": "v1.4 (D17/§18.1): references `artifacts[].id` — the dataset/code behind this paper. publications keep their domain (no duplication); targets resolved by core (load fails on a dangling ref)."
        }
      },
      "description": "DOI/ORCID must be resolvable — GEO citability anchor (LLMs resolve them)."
    },
    "keywords": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "seo": {
          "type": "object",
          "additionalProperties": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "description": "Per-platform SEO keyword sets (fed by each platform skill's research)."
        },
        "geo": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "associations": {
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            "claims": {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          }
        }
      }
    },
    "check": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "platform",
        "rule",
        "value"
      ],
      "properties": {
        "id": {
          "type": "string"
        },
        "platform": {
          "type": "string",
          "enum": [
            "all",
            "github-readme",
            "linkedin",
            "upwork",
            "x",
            "researchgate",
            "substack",
            "patreon",
            "github-org",
            "bluesky",
            "instagram",
            "tiktok",
            "youtube",
            "spotify",
            "reddit",
            "mastodon",
            "soundcloud",
            "facebook",
            "linkedin-page",
            "instagram-standalone",
            "warpcast",
            "lemmy",
            "discord",
            "slack",
            "skool",
            "whop",
            "pinterest",
            "dribbble",
            "medium",
            "devto",
            "hashnode",
            "wordpress",
            "gmb",
            "listmonk",
            "twitch",
            "threads",
            "telegram",
            "nostr",
            "vk",
            "kick",
            "moltbook",
            "ghost",
            "mewe",
            "tumblr",
            "kofi",
            "buymeacoffee",
            "liberapay",
            "gumroad",
            "payhip",
            "hotmart",
            "whatsapp",
            "whatsapp-personal"
          ],
          "description": "Dedup contract: MUST equal ['all', ...$defs/platform.enum] — scripts/schema-check asserts it (D16)."
        },
        "rule": {
          "type": "string",
          "enum": [
            "max-chars",
            "min-chars",
            "url-live",
            "fact-present",
            "geo-consistent",
            "lang-present",
            "link-in-identity",
            "handle-claimed",
            "handle-consistent"
          ],
          "description": "Rule catalog (extensible). Skills' checks.yaml use the same catalog; the union decides which premises run (`fact-present`), while char caps come from the workspace catalog when it declares checks (whole catalog, never merged row by row) or the caps shipped with pasco — no skill `max-chars` row reaches the limit executor (SPEC §7). v1.1 (brand §17): handle-claimed (a claimed handle must resolve to a URL) and handle-consistent (handle matrix coherent across surfaces)."
        },
        "value": {
          "oneOf": [
            {
              "type": "number"
            },
            {
              "type": "string"
            },
            {
              "type": "boolean"
            },
            {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          ]
        },
        "note": {
          "type": "string",
          "pattern": "^(?=[\\s\\S]*\\[(OFICIAL|WEB|MI|INF|\\?)\\])(?=[\\s\\S]*(?<!\\d)\\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\\d|3[01])(?!\\d))",
          "description": "v2.1 (issue #581): when present, the note MUST carry a tier token from the closed set #581 fixes for check.note — [OFICIAL] (the platform's own documented limit), [WEB] (a fetched web source), [MI] (the operator's own measurement), [INF] (inference), [?] (curated/third-party, not the platform's own documented limit) — and a calendar-shaped date (YYYY-MM-DD: month 01-12, day 01-31, not flanked by digits), anywhere in the text. A present note with neither fails validate (D12) with a message that quotes this rule; 'verified' is not a tier — an unverified number ships as [?]. The field itself stays optional (a row with no note is unaffected), but a present note cannot be provenance-free. [EXPERTO]/[BENCHMARK] remain valid for quantitative claims in docs and prose, not in check.note (operator decision 2026-12-23, PR #601 review). Breaking for workspaces in the wild, shipped as schema minor v2.1 with the documented one-line fix (add the tier and the date). The shipped DEFAULT_CHECKS_YAML rows already comply; a test pins it so the pattern cannot be loosened by example. The pattern uses lookaheads so tier and date may appear in any order."
        },
        "surface": {
          "type": "string",
          "enum": [
            "headline",
            "bio",
            "both"
          ],
          "description": "Additive (#240): which text rows a char-limit rule applies to. Absent = both. A title cap can target `headline` without flagging the bio."
        }
      }
    },
    "activeEntry": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "lang",
        "variantId",
        "chosenAt"
      ],
      "properties": {
        "lang": {
          "$ref": "#/$defs/lang"
        },
        "variantId": {
          "type": "string",
          "minLength": 1
        },
        "chosenAt": {
          "type": "string",
          "format": "date-time"
        }
      },
      "description": "The chosen variant id — user picked it (D11); variant body lives in the workspace variants store."
    },
    "entryId": {
      "type": "string",
      "minLength": 1,
      "pattern": "^[a-z0-9][a-z0-9._:-]*$",
      "description": "v1.3 (D18, §19.2): stable entry id — the ledger address. Unique per block for the ledger row blocks (`experience`, `projects`, `publications`, `education`, `press`): core-checked, fails validation; JSON Schema cannot express uniqueness. `faq[]` is root and not ledger-tracked, so its ids are enforced where they are addressed — `pasco edit` refuses an ambiguous id — not by the schema. Optional: rows without id are listed by `pasco status` as untracked."
    },
    "origin": {
      "type": "string",
      "enum": [
        "template"
      ],
      "description": "v1.3 (D18, §19.2): provenance — `template` marks the fictional examples shipped by profile-data-template. Absent = user-authored."
    },
    "deploymentRecord": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "deployedAt",
        "contentHash",
        "source"
      ],
      "properties": {
        "deployedAt": {
          "type": "string",
          "format": "date-time"
        },
        "contentHash": {
          "type": "string",
          "pattern": "^[a-f0-9]{64}$"
        },
        "source": {
          "type": "string",
          "enum": [
            "manual",
            "git",
            "api"
          ]
        },
        "certification": {
          "$ref": "#/$defs/certification",
          "description": "v1.10 (issue #132, §19.5): the certification dimension over the live artifact — how the deploy was confirmed, and whether the live surface still matches. ORTHOGONAL to staleness: `stale` + `verified` is legal and meaningful. Optional (additive, semver minor): absent reads as `attested`, which is exactly what every record written before v1.10 was. The shape is not uniform — `state` selects the required fields (§19.5 fixes the shape; the verdict table and the rollup fix the semantics)."
        }
      },
      "description": "v1.3 (D18, §19.1): one confirmed deploy of a trackable unit on one surface. contentHash = SHA-256 of the canonical serialization (sorted keys, sans id/origin) of the unit AT deploy time — staleness is exact and release-tag-independent. v1.10 (issue #132, §19.5): the optional `certification` block adds the second, orthogonal dimension."
    },
    "certification": {
      "oneOf": [
        {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "state",
            "artifactHash",
            "method",
            "fetchedAt",
            "liveHash"
          ],
          "properties": {
            "state": {
              "const": "verified"
            },
            "artifactHash": {
              "type": "string",
              "pattern": "^[a-f0-9]{64}$"
            },
            "method": {
              "const": "fetch"
            },
            "fetchedAt": {
              "type": "string",
              "format": "date-time"
            },
            "liveHash": {
              "type": "string",
              "pattern": "^[a-f0-9]{64}$"
            },
            "evidenceUrl": {
              "type": "string",
              "format": "uri",
              "pattern": "^https?://",
              "minLength": 7
            }
          },
          "description": "§19.5 C1: a deterministic pass fetched the live artifact, applied the surface's extractor, and the live digest EQUALS the stored anchor. The fetch evidence is required — a `verified` with no fetch behind it is not evidence."
        },
        {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "state"
          ],
          "properties": {
            "state": {
              "const": "attested"
            },
            "artifactHash": {
              "type": "string",
              "pattern": "^[a-f0-9]{64}$"
            }
          },
          "description": "§19.5 C2: the human `--mark`. Certified by ASSERTION, never rendered as a bare `in-sync`. `artifactHash` is the anchor written at confirmation when the surface has an extractor; a mark on a surface without one records no anchor (the declared forward-only v1 limit, §19.5)."
        },
        {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "state",
            "reason"
          ],
          "properties": {
            "state": {
              "const": "unverifiable"
            },
            "reason": {
              "type": "string",
              "pattern": "^(walled|walled-con-api|host-not-allowed|network-error|no-artifact-url|no-extractor|unattributed|http-[0-9]{3})$",
              "description": "§19.5: the declared reasons, the attempt reasons, and `http-<code>` for the ACTUAL status the pass observed. `http-` accepts ANY 3-digit code — an enum of just http-403/http-429 made a routine 404/500 write a ledger the next `load()` rejects (review F1). One alternation rather than `enum ∪ pattern`: the Zod generator cannot express that union (it degrades to an untyped schema, which its safety net refuses), so the alternatives are pinned by the pattern and by fixtures instead."
            },
            "artifactHash": {
              "type": "string",
              "pattern": "^[a-f0-9]{64}$"
            },
            "method": {
              "const": "fetch"
            },
            "fetchedAt": {
              "type": "string",
              "format": "date-time"
            },
            "evidenceUrl": {
              "type": "string",
              "format": "uri",
              "pattern": "^https?://",
              "minLength": 7
            }
          },
          "description": "§19.5: no deterministic check is possible, or one was attempted and did not complete. DECLARED reasons (walled · walled-con-api · no-extractor · no-artifact-url) are the PASS's knowledge — it states them for its own output and writes nothing, so a workspace needs no ledger row per walled platform and the file keeps only durable evidence; ATTEMPTED ones (http-<code> · network-error · unattributed · host-not-allowed) are RECORDED with the fetch evidence. `liveHash` is impossible here — a comparison would make the state lie; `artifactHash` is allowed because it is the deploy ANCHOR, not a comparison, and a failed check must not destroy it (§19.5: the anchor is left unchanged)."
        },
        {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "state",
            "reason",
            "artifactHash",
            "liveHash",
            "method",
            "fetchedAt",
            "evidenceUrl"
          ],
          "properties": {
            "state": {
              "const": "out-of-band-drift"
            },
            "reason": {
              "const": "live-mismatch"
            },
            "artifactHash": {
              "type": "string",
              "pattern": "^[a-f0-9]{64}$"
            },
            "liveHash": {
              "type": "string",
              "pattern": "^[a-f0-9]{64}$"
            },
            "method": {
              "const": "fetch"
            },
            "fetchedAt": {
              "type": "string",
              "format": "date-time"
            },
            "evidenceUrl": {
              "type": "string",
              "format": "uri",
              "pattern": "^https?://",
              "minLength": 7
            }
          },
          "description": "§19.5: a C1 check COMPLETED and contradicts the ledger — the live digest differs from the anchor. Positive contrary evidence, never a strength of confirmation: the report must not fold it into a green state. Both digests and the fetch evidence are required so the contradiction is auditable."
        }
      ]
    },
    "deploymentSurfaces": {
      "type": "object",
      "minProperties": 1,
      "propertyNames": {
        "$ref": "#/$defs/platform"
      },
      "additionalProperties": {
        "$ref": "#/$defs/deploymentRecord"
      },
      "description": "v1.3 (D18): surface → deploy record. Surface keys are the ONE platform enum (D16) — also core-checked post-Zod (gen-zod drops propertyNames)."
    },
    "brandVoice": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "tone": {
          "$ref": "#/$defs/langMap"
        },
        "values": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "avoid": {
          "type": "array",
          "items": {
            "type": "string"
          }
        }
      },
      "description": "v1.1 (additive, brand): tone matrix seed — overall tone (langMap), core values, words/tones to avoid. Per-platform voice refinement lives in the platform skill (§17)."
    },
    "socialHandle": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "platform",
        "handle",
        "status"
      ],
      "properties": {
        "platform": {
          "$ref": "#/$defs/platform"
        },
        "handle": {
          "type": "string",
          "minLength": 1
        },
        "status": {
          "type": "string",
          "enum": [
            "claimed",
            "pending"
          ]
        },
        "url": {
          "$ref": "#/$defs/url",
          "description": "v1.1 (additive, brand): direct profile URL. A claimed handle should carry one, or match an identity.links entry (drift rule handle-claimed-not-linked)."
        },
        "note": {
          "type": "string"
        }
      },
      "description": "v1.1 (additive, brand): one row of the brand handle matrix (platform → handle + claim status). Seed source: the operator's brand-handles availability sweep (§17)."
    },
    "newsletterPlatform": {
      "type": "string",
      "enum": [
        "substack",
        "ghost"
      ],
      "description": "v1.1 (additive, flavor-neutral #481): newsletter hosts the engine models (Substack now, Ghost later)."
    },
    "newsletter": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "platform",
        "url"
      ],
      "properties": {
        "platform": {
          "$ref": "#/$defs/newsletterPlatform"
        },
        "url": {
          "$ref": "#/$defs/url"
        },
        "name": {
          "$ref": "#/$defs/langMap"
        },
        "description": {
          "$ref": "#/$defs/langMap"
        },
        "cadence": {
          "type": "string"
        }
      },
      "description": "v1.1 (additive, flavor-neutral #481): the identity's newsletter surface. The name/description double as the GEO-visible text (RSS/LLM-readable)."
    },
    "podcastPlatform": {
      "type": "string",
      "enum": [
        "spotify",
        "rss"
      ],
      "description": "v1.1 (additive, flavor-neutral #481): podcast distribution modeled in v1.1 (Spotify for Creators / standalone RSS)."
    },
    "podcast": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "title"
      ],
      "properties": {
        "title": {
          "$ref": "#/$defs/langMap"
        },
        "platform": {
          "$ref": "#/$defs/podcastPlatform"
        },
        "url": {
          "$ref": "#/$defs/url"
        },
        "rss": {
          "$ref": "#/$defs/url"
        },
        "description": {
          "$ref": "#/$defs/langMap"
        },
        "status": {
          "type": "string",
          "enum": [
            "planned",
            "live"
          ]
        }
      },
      "description": "v1.1 (additive, flavor-neutral #481): the identity's podcast — show metadata + RSS (GEO-citable via RSS)."
    },
    "pressItem": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "outlet",
        "title",
        "url",
        "date"
      ],
      "properties": {
        "id": {
          "$ref": "#/$defs/entryId"
        },
        "origin": {
          "$ref": "#/$defs/origin"
        },
        "outlet": {
          "anyOf": [
            {
              "type": "string",
              "minLength": 1
            },
            {
              "$ref": "#/$defs/langMap"
            }
          ]
        },
        "title": {
          "$ref": "#/$defs/langMap"
        },
        "url": {
          "$ref": "#/$defs/url"
        },
        "date": {
          "$ref": "#/$defs/date"
        },
        "artifactRefs": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/entryId"
          },
          "description": "v1.4 (D17/§18.1): references `artifacts[].id` — the work behind this mention. press keeps its domain (no duplication); targets resolved by core (load fails on a dangling ref)."
        }
      },
      "description": "v1.1 (additive, brand): a media mention — outlet, headline, resolvable URL, date (verifiable claims, §8)."
    },
    "visibility": {
      "type": "string",
      "enum": [
        "public",
        "unlisted",
        "private"
      ],
      "description": "D17/§18.5, D27: first-class visibility. Renderers and the JSON-LD they embed emit only `public`; `unlisted` is shared on request (client DMs) and no renderer emits it; `private` never leaves the workspace through a rendered surface. The field is optional on `credentials`, `artifacts`, `projects` and `experience`, and absent = `private` (D27, schema v2.0): publication is an explicit act. `achievements` requires the field and `pasco migrate` never writes it; on the four optional blocks, migrate wrote `visibility: public` on pre-v2.0 rows to preserve their output. `pasco export profile` emits the public projection by default and `--all` returns the full SSOT (D27, schema v2.0)."
    },
    "credential": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "id",
        "kind",
        "title",
        "issuer"
      ],
      "properties": {
        "id": {
          "$ref": "#/$defs/entryId",
          "description": "Registry id — referenced by evidence items (`credentialId`) and renderers. Unique per block (core re-checks post-Zod: load fails on duplicates; JSON Schema cannot express uniqueness)."
        },
        "kind": {
          "type": "string",
          "enum": [
            "certificate",
            "title",
            "award",
            "patent"
          ],
          "description": "D17/§18.2: third-party attestation kind."
        },
        "title": {
          "type": "string",
          "minLength": 1,
          "description": "Credential name (proper noun → invariant string, §11)."
        },
        "issuer": {
          "type": "string",
          "minLength": 1,
          "description": "Third-party attester (proper noun → invariant string, §11)."
        },
        "credentialId": {
          "type": "string",
          "minLength": 1,
          "description": "Issuer-side identifier (e.g. certificate serial). Certificates carry PII — visibility governs exposure (§18.5)."
        },
        "verifyUrl": {
          "$ref": "#/$defs/url",
          "description": "THE verification pointer (§18.4: SSOT member). It feeds badges and structured data verbatim **while the row is `direct`** — the absent default; a `lookup`/`request` pointer stays an SSOT member but is not emitted (§18.9, D32). Its STRENGTH is declared separately in `verifyMode`: this field always names a URL, never how far that URL proves the credential."
        },
        "verifyMode": {
          "type": "string",
          "enum": [
            "direct",
            "lookup",
            "request"
          ],
          "description": "D32 (#556): the STRENGTH of the `verifyUrl` pointer — `direct` (a page that IS the proof: DOI, Credly, the issuer's own record), `lookup` (a public register consulted by name, not the title's own record) or `request` (a verification request to the issuer). Absent = `direct`, so every pre-D32 workspace validates and emits byte-identically. `lookup`/`request` suppress the structured-data `url` (§18.9) and the renderer's `[verify]` link, because emitting either would assert the portal IS the proof. The pointer must still resolve — that is the `live-link` requirement (§18.8, M3/M4) — but no offline check reads a `verifyUrl` today in ANY mode, so withholding it adds no verification and removes none: it only stops the engine from asserting strength it does not have. `pasco check` warns instead when a document host is declared, or defaults to, `direct` (`check/verify-url-document-host`, §18.8). A row that declares `verifyMode` with no `verifyUrl` fails `load`: a strength with no pointer asserts nothing (§18.2, D12)."
        },
        "issued": {
          "$ref": "#/$defs/date"
        },
        "expires": {
          "$ref": "#/$defs/date",
          "description": "Optional → `credential-expiry` check warns when in the past (§18.8)."
        },
        "visibility": {
          "$ref": "#/$defs/visibility"
        }
      },
      "description": "v1.4 (D17, §18.2): a third-party attestation. JSON-LD payoff (§18.9): `Person.hasCredential` → `EducationalOccupationalCredential` (public only)."
    },
    "artifact": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "id",
        "kind",
        "title",
        "locator"
      ],
      "properties": {
        "id": {
          "$ref": "#/$defs/entryId",
          "description": "Registry id — referenced by evidence items (`artifactId`) and by `publications[]`/`press[]`/`projects[]` (v1.12, #333) via `artifactRefs`. Unique per block (core re-checks post-Zod)."
        },
        "kind": {
          "type": "string",
          "enum": [
            "portfolio",
            "gallery",
            "showreel",
            "dataset",
            "document",
            "code"
          ],
          "description": "D17/§18.2: work/media kind."
        },
        "title": {
          "type": "string",
          "minLength": 1,
          "description": "Work title (proper noun → invariant string, §11)."
        },
        "description": {
          "$ref": "#/$defs/langMap"
        },
        "locator": {
          "type": "object",
          "additionalProperties": false,
          "oneOf": [
            {
              "required": [
                "url"
              ]
            },
            {
              "required": [
                "path"
              ]
            }
          ],
          "properties": {
            "url": {
              "$ref": "#/$defs/url",
              "description": "Remote pointer — emitted in renders (URL SSOT, §18.4) and live-link checked."
            },
            "path": {
              "type": "string",
              "minLength": 1,
              "description": "In-workspace `media/…` or external under PASCO_EVIDENCE_ROOT — capability matrix (§18.3): NEVER emitted as a public URL while the workspace is private (D14); reaches public surfaces only via renderer assets/ output (M8)."
            }
          },
          "description": "Exactly one of `url` | `path` (§18.3 capability matrix). The oneOf expresses the XOR for JSON Schema consumers; the generated Zod cannot express required-without-property, so core re-checks the XOR post-Zod (D12 fail class, ledger precedent)."
        },
        "checksum": {
          "type": "string",
          "pattern": "^sha256:[a-f0-9]{64}$",
          "description": "Immutable artifacts only (§18.6): recorded at compile for byte-stable bundling (M8)."
        },
        "license": {
          "type": "string",
          "minLength": 1,
          "description": "Usage rights for the work (e.g. CC-BY-4.0)."
        },
        "tags": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "Multi-area selection (§18.9): renderers select by platform + lang + tags; one workspace, many areas."
        },
        "visibility": {
          "$ref": "#/$defs/visibility"
        }
      },
      "description": "v1.4 (D17, §18.2): a work or media item. JSON-LD payoff (§18.9): surfaces as CreativeWork/ImageGallery/VideoObject/Dataset per platform (renderer-curated, D5)."
    },
    "definition": {
      "type": "object",
      "required": [
        "en"
      ],
      "propertyNames": {
        "$ref": "#/$defs/lang"
      },
      "additionalProperties": {
        "type": "string",
        "minLength": 1,
        "maxLength": 160
      },
      "description": "v1.10 (issue #288): the canonical definition per language — one sentence of the form 'X is a …' an answer engine can quote verbatim. ≤ 160 chars per value (what an answer engine quotes); MUST contain the entity name — JSON Schema cannot express it: the check is `geo/canonical-definition` in geoCheck v2 (#289). EN required (langMap rule, D8/§11); the propertyNames restriction shares the langMap precedent (issue #86, F3 — gen-zod reconstructs it)."
    },
    "release": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "id",
        "version",
        "date",
        "surfaces"
      ],
      "properties": {
        "id": {
          "type": "string",
          "pattern": "^[a-z0-9][a-z0-9-]*$",
          "description": "Stable release id (`v0-3-0`, `2026-10-launch`). The CLI addresses a release by it; it never changes."
        },
        "version": {
          "type": "string",
          "pattern": "^[0-9]+\\.[0-9]+\\.[0-9]+(?:[-+][0-9A-Za-z.-]+)?$",
          "description": "The published semver version this event describes (the tag's version, not the schema version)."
        },
        "date": {
          "$ref": "#/$defs/date"
        },
        "summary": {
          "$ref": "#/$defs/langMap",
          "description": "The factual spine of the release, per language — what shipped, not announcement copy (the per-channel copy lives in skills/, D23/rule 7)."
        },
        "changedUnits": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The §19.2 ledger keys this release changed (`identity`, `projects:foo`, …). The fan-out compares each declared surface against these units' ledger records."
        },
        "surfaces": {
          "type": "array",
          "items": {
            "type": "string",
            "minLength": 1
          },
          "minItems": 1,
          "description": "The presence surfaces this release must reach, as platforms/registry.yaml slugs of any RELEASE `kind` (profile · repo-meta · distribution). An identity row (kind: identity) is a link target with no renderable body: it is a registry kind, never a release surface, and `pasco release plan` refuses it. Order here is declaration order; `pasco release plan` sorts by kind (repo-meta → profile → distribution), then slug."
        }
      },
      "description": "v1.15 (D23, #262): one release event. `changedUnits[]` + `surfaces[]` are the fan-out; the state per surface is DERIVED from the §19 ledger, never stored here."
    },
    "faqEntry": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "id",
        "q",
        "a"
      ],
      "properties": {
        "id": {
          "$ref": "#/$defs/entryId",
          "description": "§19.2 id rules (issue #288) — the stable slug the block is reviewed by; not a ledger key (faq is root, not row-tracked)."
        },
        "q": {
          "type": "object",
          "required": [
            "en"
          ],
          "propertyNames": {
            "$ref": "#/$defs/lang"
          },
          "additionalProperties": {
            "type": "string",
            "minLength": 1,
            "maxLength": 90
          },
          "description": "v1.10 (#288): the question, ≤ 90 chars per value. Unique per workspace — JSON Schema cannot express it: it is a geoCheck v2 rule (#289, `geo/faq-coverage`); duplicates collapse into one answer surface."
        },
        "a": {
          "type": "object",
          "required": [
            "en"
          ],
          "propertyNames": {
            "$ref": "#/$defs/lang"
          },
          "additionalProperties": {
            "type": "string",
            "minLength": 1,
            "maxLength": 320
          },
          "description": "v1.10 (#288): the answer, ≤ 320 chars per value — beyond that it is prose, not an answer. The owner's assertion (D11/D14), never invented copy."
        },
        "source": {
          "$ref": "#/$defs/url",
          "description": "v1.10 (#288): optional http(s) pointer backing the answer (the §5 scheme boundary) — an answer with no pointer is a claim (§8)."
        }
      },
      "description": "v1.10 (issue #288): ONE citable Q&A pair — the fact pair the `FAQPage` JSON-LD node projects (#316); the answer is the owner's assertion, rendered deterministically (same curation rule as `bios[]`)."
    },
    "achievementMetric": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "unit"
      ],
      "properties": {
        "value": {
          "type": "number",
          "description": "The measured number. Absent with `target` present = a PLANNED goal (status derived, never stored)."
        },
        "target": {
          "type": "number",
          "description": "The goal number. Absent with `value` present = a measurement with no goal (status `measured`)."
        },
        "baseline": {
          "type": "number",
          "description": "Where the result started, when it is a delta (`72 → 4`). Context only: status compares `value` against `target`, never against the baseline."
        },
        "unit": {
          "type": "string",
          "minLength": 1,
          "description": "What the numbers count (`tutors`, `hours`, `%`). Required: a number with no unit is not a metric."
        },
        "direction": {
          "type": "string",
          "enum": [
            "increase",
            "decrease",
            "maintain"
          ],
          "description": "Which way is better. Absent = `increase` (the declared default in core `achievementStatus()`; never inferred from the baseline)."
        }
      },
      "description": "v1.16 (D24, #446): the numeric shape of a `metric` achievement. Structured — never a free-text string — so the status can be derived and the CLI can render `72 h → 4 h` without parsing prose."
    },
    "achievement": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "id",
        "statement",
        "kind",
        "basis",
        "visibility"
      ],
      "properties": {
        "id": {
          "$ref": "#/$defs/entryId",
          "description": "Stable impact-log id. Unique per block (core re-checks post-Zod: load fails on duplicates)."
        },
        "statement": {
          "$ref": "#/$defs/langMap",
          "description": "The human-readable result, one sentence. Authored, never generated: no inference or backfill from experience/projects (D24 non-goal)."
        },
        "kind": {
          "type": "string",
          "enum": [
            "metric",
            "milestone"
          ],
          "description": "`metric` requires `metric`; `milestone` requires it ABSENT. An award belongs in `credentials[]` — the achievement references it."
        },
        "metric": {
          "$ref": "#/$defs/achievementMetric"
        },
        "refs": {
          "type": "array",
          "items": {
            "type": "string",
            "pattern": "^(experience|projects|publications|education|press|credentials|artifacts):[a-z0-9][a-z0-9._:-]*$"
          },
          "uniqueItems": true,
          "description": "The units this result belongs to, as `block:id` strings. The refs are resolved by core (a dangling ref fails `load`, same class as `artifactRefs`), and they are what the CLI groups the log by."
        },
        "source": {
          "$ref": "#/$defs/url",
          "description": "Optional public pointer backing the number."
        },
        "artifactId": {
          "$ref": "#/$defs/entryId",
          "description": "Optional pointer to an `artifacts[].id` — the work that proves the result."
        },
        "credentialId": {
          "$ref": "#/$defs/entryId",
          "description": "Optional pointer to a `credentials[].id` — the third-party attestation."
        },
        "basis": {
          "type": "string",
          "enum": [
            "measured",
            "estimated",
            "reported",
            "attested"
          ],
          "description": "HOW the result is known — the honesty field, not a gate (capture first, prove later): `measured` instrumented/documented · `estimated` derived from partial data · `reported` the person's own account (a first-class value: honest, not blocked) · `attested` a third party confirms."
        },
        "date": {
          "$ref": "#/$defs/date",
          "description": "When the result was achieved or measured."
        },
        "visibility": {
          "$ref": "#/$defs/visibility",
          "description": "Required for this block (unlike the registry blocks): internal outcomes are common and must not become public by omission. Public surfaces render only `public`."
        }
      },
      "description": "v1.16 (D24, #446): one row of the career impact log — a result, the units it belongs to, and how it is known. The status is DERIVED by core `achievementStatus()`, never stored here."
    }
  }
};

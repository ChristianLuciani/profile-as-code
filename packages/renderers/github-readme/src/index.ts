/**
 * Renderer `github-readme` (M2) — SPEC §15.
 *
 * Pure function of a PlatformProfile (compile() slice): same input → same bytes
 * (byte-stable, §15.1). No network, no AI, no randomness. Facts pass through
 * untouched from the SSOT; texts are the platform+lang slice with en-fallback
 * for langMaps (compile already filtered bios/headlines by exact lang).
 *
 * Output sections (§15.3): header (name + headline + identity badges) ·
 * statement · featured projects (status-led; a view's `orderKeys` pins its head,
 * #458) · publications (DOI-resolvable) · skills (weight order, with the same
 * view-order precedence) · links (sameAs) · evidence registry (v1.4/D17/§18:
 * credentials + artifacts, `public` only — §18.5; `path` locators never emit a
 * URL, §18.3 capability matrix) · JSON-LD Person (with hasCredential, §18.9) ·
 * generated footer with fact-count.
 */

import type {
  Artifact,
  Credential,
  Lang,
  MediaAsset,
  PlatformProfile,
  Project,
  Skill,
} from "@profile-as-code/core";
import {
  byteOrder,
  completenessLine,
  emitsVerifyUrl,
  isPublicEntry,
  isPublicLink,
  orderedForSurface,
  PLATFORM_ICONS,
} from "@profile-as-code/core";
import { mdHref, mdText } from "@profile-as-code/markdown";

export const deploySpec = "git" as const;

/**
 * §19.5 live-verification capability (issue #212) — the ONE integration point
 * with the CLI: `pasco status --verify` consumes the renderer's declaration and
 * nothing else crosses the seam (`extractArtifact` · `fetchHosts` · `artifactUrl` ·
 * `githubOwner`). Declared with the artifact's producer (D5, AGENTS.md rule 7);
 * the projection is
 * the shared `@profile-as-code/artifact` bound here to this surface's footer
 * (#216), and the owner resolution the shared `@profile-as-code/github` bound to
 * this surface's platform set (#224) — `githubOwner` is exported so the shared
 * conformance body can prove that binding, the `extractArtifact` precedent.
 */
export { artifactUrl, extractArtifact, fetchHosts, githubOwner } from "./artifact.js";

/** True: this renderer consumes the media bundle. `renderer-map.test.ts` asserts
 *  it agrees with the manifest's `pasco.assets`, so a wrong flag fails CI instead
 *  of silently emitting a call without the assets (#165). */
export const consumesAssets = true;

export interface RenderResult {
  text: string;
  assets?: string[];
}

export interface RenderOptions {
  lang?: Lang;
  /** M8 (§18.6): the build's media bundle — the renderer links ONLY artifacts
   *  whose bytes the build actually bundled (checksummed at compile); absent →
   *  path locators stay link-free (byte-identical to the M7 output). */
  assets?: readonly MediaAsset[];
}

/** Deterministic credential row: **Title** (kind) — issuer, years · [verify](url).
 *  D32 (#556): the link is the credential's own proof, so `lookup`/`request`
 *  withhold it — the URL stays in the SSOT (§18.4) and the row stops asserting
 *  that a consultation channel is the title's record. */
function credentialLine(c: Credential): string {
  const years =
    c.issued !== undefined
      ? `, ${c.issued.slice(0, 4)}${c.expires !== undefined ? `–${c.expires.slice(0, 4)}` : ""}`
      : "";
  const verify =
    c.verifyUrl !== undefined && emitsVerifyUrl(c.verifyMode)
      ? ` · [verify](${mdHref(c.verifyUrl)})`
      : "";
  return `- **${c.title}** (${c.kind}) — ${c.issuer}${years}${verify}`;
}

/** Deterministic artifact row — capability matrix (§18.3): `url` locators link
 *  verbatim (URL SSOT); a BUNDLED `path` locator links its deploy-relative
 *  target `assets/<id>/<basename>` (M8/§18.6 — resolves on the public deploy
 *  surface, never a private raw URL, D14); an unbundled `path` locator emits no
 *  link (byte-identical to the M7 output — the build only passes assets whose
 *  bytes it actually copied, checksummed at compile). */
function artifactLine(
  a: Artifact,
  lang: Lang,
  assetsById: ReadonlyMap<string, MediaAsset>,
): string {
  const desc = pickText(a.description, lang);
  const license = a.license !== undefined ? ` · ${a.license}` : "";
  let link = "";
  if (a.locator.url !== undefined) {
    link = ` — [${mdText(hostname(a.locator.url))}](${mdHref(a.locator.url)})`;
  } else if (a.id !== undefined) {
    const asset = assetsById.get(a.id);
    if (asset !== undefined) link = ` — [${mdText(asset.target)}](${mdHref(asset.target)})`;
  }
  return `- **${a.title}** (${a.kind})${link}${license}${desc !== undefined ? ` — ${desc}` : ""}`;
}

/**
 * No badge map lives here (#511): the icon metadata — the badge service's `logo`
 * identifier (usually a Simple Icons name, not always), the brand color and the
 * label the badge prints — is the `icon:` block of the platform
 * registry entry, projected into `PLATFORM_ICONS` by `pnpm gen:platforms`. The
 * lookup below is the platform SLUG space, so a `platform` this surface does not
 * know is not a fallback table's business: it renders no badge, and
 * `pasco check` names it (`check/link-platform-icon`).
 */

function hostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/**
 * shields' static-badge grammar applies to the MESSAGE segment too, not just the
 * label: `-` separates segments (a literal one is `--`), `_` renders as a SPACE
 * (a literal one is `__`) and a space must be `_`. A host can carry a hyphen
 * (`my-site.example.com`) and, because `new URL` tolerates it, an underscore
 * (`my_site.example.com`); the `catch` fallback can carry anything at all.
 * Passing these raw cut or rewrote the badge's message (pass-1 review F3 of
 * #512; pass-4 nit 1 found the `_` branch had been dropped on a false "LDH"
 * premise). No fixture host carries either, so the golden bytes are unchanged.
 * Order matters: escape `-` and `_`, then turn spaces into `_`.
 */
function shieldSegment(text: string): string {
  return text.replace(/-/g, "--").replace(/_/g, "__").replace(/ /g, "_");
}

function hostnamePath(url: string): string {
  try {
    const u = new URL(url);
    return (u.hostname.replace(/^www\./, "") + u.pathname).replace(/\/$/, "");
  } catch {
    return url;
  }
}

function pickText(map: Record<string, string> | undefined, lang: Lang): string | undefined {
  if (map === undefined) return undefined;
  // Issue #84 (option (a) ratified): empty-string values count as ABSENT at
  // both lookup levels — a lang-specific "" falls back to en, an empty en is
  // no text. Byte-parity: populated workspaces unchanged.
  return map[lang] || map.en || undefined;
}

/**
 * Issue #84/#86 (empty = absent at the accessor): plain-string lists drop exact
 * empty items — the same rule langMaps get in `pickText`, applied to arrays.
 * One helper for both keyword sites: rendering (``"a, , b"`) and weight matching
 * (`{ "" } ∩ { "" }` used to match two keyword-less entries). No trim — the rule
 * is the exact empty string, whitespace-only stays data.
 */
function nonEmpty(list: readonly string[] | undefined): string[] {
  return (list ?? []).filter((value) => value !== "");
}

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

/** github-readme weight of a skill (missing → 0). */
function skillWeight(s: Skill): number {
  return s.platformWeights?.["github-readme"] ?? 0;
}

/**
 * Featured-project weight (SPEC §15.3): the best github-readme skill weight
 * among skills sharing at least one keyword OR geoKeyword with the project
 * (geoKeywords = the GEO match surface, D7). Pure, no network. The ORDER it
 * feeds is the featured sort below (status-led since #257: the weight is the
 * tiebreak, the rank leads).
 */
function projectWeight(p: Project, skills: readonly Skill[]): number {
  const pk = new Set(nonEmpty(p.keywords).map((k) => k.toLowerCase().trim()));
  if (pk.size === 0) return 0;
  let best = 0;
  for (const s of skills) {
    const sk = new Set(
      [...nonEmpty(s.keywords), ...nonEmpty(s.geoKeywords)].map((k) => k.toLowerCase().trim()),
    );
    if ([...pk].some((k) => sk.has(k))) best = Math.max(best, skillWeight(s));
  }
  return best;
}

/**
 * Status rank of the featured ordering (SPEC §15.3 — decision recorded on
 * profile-as-code #257, 2026-10-21, `main@647c510`): `active` > `maintained` >
 * `experimental` > `planning` > `archived` — the schema's `status` vocabulary,
 * the RANK order (not the enum's list order) is the contract. Absent status
 * ranks last: an un-graded project cannot outrank a graded one (measured
 * 2026-10-24 on `profile-data@d9d2278`: 10/10 carry status, none archived —
 * the absent branch is contract-declared, not corpus-tuned). Rank asc,
 * weight desc, name in UTF-16 code-unit order — D19.
 */
const STATUS_RANK: Record<string, number> = {
  active: 0,
  maintained: 1,
  experimental: 2,
  planning: 3,
  archived: 4,
};

function statusRank(status: Project["status"]): number {
  return status === undefined ? 5 : (STATUS_RANK[status] ?? 5);
}

// The featured tiebreak's comparator moved to the ONE home: core's `byteOrder`
// (#305) — SPEC §15.3 names the order (UTF-16 code units, ICU-free).

export function render(p: PlatformProfile, opts: RenderOptions = {}): RenderResult {
  const lang = opts.lang ?? p.lang;
  // The structured data was assembled by `compile()` at its OWN lang, so an override here
  // would desync it from the header (v1.6 review, F2). No in-repo caller overrides, but a
  // silent mismatch is worse than a loud one: say it once, where the override happens.
  if (opts.lang !== undefined && opts.lang !== p.lang && p.structuredData?.jsonLd !== undefined) {
    console.warn(
      `render: opts.lang="${opts.lang}" overrides the compiled lang "${p.lang}" — the JSON-LD was built at "${p.lang}" and will not follow. Re-compile with the target lang for structured data to match.`,
    );
  }
  let referencedAssets: string[] | undefined;
  const out: string[] = [];

  // 1. Header — name, headline (exact lang; compile already filtered), badges.
  out.push(`# ${p.identity.name}`);
  const headline = p.headlines.find((h) => h.lang === lang);
  if (headline !== undefined) out.push("", `### ${headline.text}`);

  // Badges: ONE per platform, in identity.links order — the canonical profile
  // links first (project/repo links share the github platform but are not
  // badges; they live in Projects/Links sections). D34 (v2.1, #586): the seam
  // re-guard — a hand-built slice must not smuggle a `private` link row past
  // the compile() choke point (the isPublicEntry precedent for the registry
  // blocks, §18.5).
  const seenBadge = new Set<string>();
  const badges: string[] = [];
  for (const l of (p.identity.links ?? []).filter(isPublicLink)) {
    if (l.platform === undefined) continue;
    if (seenBadge.has(l.platform)) continue;
    const b = PLATFORM_ICONS[l.platform];
    if (b === undefined) continue;
    seenBadge.add(l.platform);
    // The label comes from the registry now, so it is escaped where it LANDS and
    // not trusted for being ours: `mdText` in the alt text (the #76 rule every
    // other label in this file follows) and percent-encoded in the shields path,
    // where a stray space would split the badge (fresh review F3, #511).
    // `gen:platforms` already refuses anything but one badge token; this is the
    // second line, not the first.
    badges.push(
      `[![${mdText(b.label)}](https://img.shields.io/badge/${encodeURIComponent(b.label)}-${shieldSegment(hostname(l.url))}-${b.color}?style=flat&logo=${b.slug}&logoColor=white)](${mdHref(l.url)})`,
    );
  }
  if (badges.length > 0) out.push("", badges.join(" "));

  // 2. Statement.
  if (p.statement !== undefined) out.push("", `**${p.statement}**`);

  // 3. Featured projects — top 6 (§15.3), all if fewer: status-led since #257
  //    (the rank leads, the weight is the tiebreak, the name closes in UTF-16
  //    code-unit order — D19 byte-parity; localeCompare is ICU-dependent,
  //    never here — the compare delegates to core's `byteOrder` home, #305).
  //    #458: a view's `orderKeys` pins entries FIRST, in declared order; the
  //    rest keep this comparator. The precedence lives in core's
  //    `orderedForSurface` (one home), never re-implemented per adapter.
  //    §18.5/D27: the block is re-guarded HERE, not only in `compile()`.
  //    `PlatformProfile` is a documented seam that accepts hand-built slices
  //    (see its type doc), so a caller that did not compile cannot hand this
  //    renderer a private row — the same second line the evidence registry
  //    below has always carried.
  const projects = orderedForSurface(
    p.projects.filter(isPublicEntry),
    "projects",
    p.selection?.ordered?.projects,
    (a, b) =>
      statusRank(a.status) - statusRank(b.status) ||
      projectWeight(b, p.skills) - projectWeight(a, p.skills) ||
      byteOrder(a.name, b.name),
  );
  if (projects.length > 0) {
    out.push("", "## Projects");
    for (const project of projects.slice(0, 6)) {
      const desc = pickText(project.description, lang);
      // `status` is schema-optional (required is `name` only): absent → the
      // ` · \`status\`` segment is omitted, never interpolated as "undefined"
      // (issue #78 sweep — same class as the label fallback).
      const status = project.status !== undefined ? ` · \`${project.status}\`` : "";
      out.push("", `- **${project.name}**${status}${desc !== undefined ? ` — ${desc}` : ""}`);
      for (const link of project.links ?? [])
        out.push(`  - [${mdText(hostnamePath(link))}](${mdHref(link)})`);
      for (const ev of project.evidence ?? []) {
        const claim = pickText(ev.claim, lang);
        if (claim !== undefined)
          out.push(`  - Evidence: ${claim} ([source](${mdHref(ev.source)}))`);
      }
    }
  }

  // 4. Publications — DOI/ORCID-resolvable (the GEO anchor).
  if (p.publications.length > 0) {
    out.push("", "## Publications");
    for (const pub of p.publications) {
      const doi =
        pub.doi !== undefined
          ? ` [DOI: ${mdText(pub.doi)}](${mdHref(`https://doi.org/${pub.doi}`)})`
          : "";
      out.push("", `- **${pub.title}** — ${pub.venue}, ${pub.year}.${doi}`);
    }
  }

  // 5. Skills — weight order for this platform (a view's `orderKeys` pins the
  //    head first, #458 — same core precedence as the featured projects).
  const skills = orderedForSurface(
    p.skills,
    "skills",
    p.selection?.ordered?.skills,
    (a, b) => skillWeight(b) - skillWeight(a) || byteOrder(a.name, b.name),
  );
  if (skills.length > 0) {
    out.push("", "## Skills");
    for (const s of skills) {
      const keywords = nonEmpty(s.keywords).join(", ");
      // `level` is schema-optional (required is `name` only): absent → the
      // parenthetical is omitted, never interpolated as "undefined"
      // (issue #78 sweep — same class as the label fallback).
      out.push(
        "",
        `- **${s.name}**${s.level !== undefined ? ` (${s.level})` : ""}${keywords !== "" ? `: ${keywords}` : ""}`,
      );
    }
  }

  // 6. Evidence registry (v1.4/D17/§18) — public entries only (§18.5), compact.
  const credentials = (p.credentials ?? []).filter(isPublicEntry);
  const artifacts = (p.artifacts ?? []).filter(isPublicEntry);
  if (credentials.length > 0) {
    out.push("", "## Credentials");
    for (const c of credentials) out.push("", credentialLine(c));
  }
  if (artifacts.length > 0) {
    // M8 (§18.6): bundled path-locator artifacts link their deploy-relative
    // target; the referenced targets are the renderer's `assets` declaration —
    // the contract the build bundles and checksums into the platform output.
    const assetsById = new Map((opts.assets ?? []).map((a) => [a.artifactId, a]));
    const referenced: string[] = [];
    out.push("", "## Artifacts");
    for (const a of artifacts) {
      const target =
        a.locator.path !== undefined && a.id !== undefined
          ? assetsById.get(a.id)?.target
          : undefined;
      out.push("", artifactLine(a, lang, assetsById));
      if (target !== undefined) referenced.push(target);
    }
    if (referenced.length > 0) referencedAssets = referenced;
  }

  // 7. Links (sameAs) + JSON-LD Person (with hasCredential, §18.9).
  // Contact email (v1.5, issue #71): a FACT emitted first (contact leads,
  // channels follow) as a mailto: href — output-only: identity.links[] stays
  // page-URLs-only, so `sameAs` (below) never carries a mailto: URI.
  out.push("", "## Links");
  if (p.identity.email !== undefined)
    out.push("", `- [Email](${mdHref(`mailto:${p.identity.email}`)})`);
  // `label` is optional in the schema (`identity.links[]` — only `url` is
  // required, and the string may be EMPTY — no minLength): the pre-#78 emission
  // interpolated it raw, so a label-less link rendered "[undefined]" and an
  // empty-string label rendered "- [](...)", both in a public README. Fallback =
  // `hostnamePath(l.url)` (issue option (b)) — exactly the label project links
  // already use, so the two link families stay visually consistent; loose
  // labels stay bracket-safe like every other label. `||` (not `??`) so the
  // empty string also counts as label-less. D34 (v2.1, #586): same seam re-guard
  // as the badges loop — a `private` link row never renders.
  for (const l of (p.identity.links ?? []).filter(isPublicLink))
    out.push("", `- [${mdText(l.label || hostnamePath(l.url))}](${mdHref(l.url)})`);

  // The entity's structured data comes from core (v1.6/#103) — this renderer NEVER
  // re-derives `@id`/`sameAs` (SPEC §15.4; the §18.9 credentialLdEntries precedent).
  // `jsonLd` is already filtered by role: `sameAs` carries only `role: realization`
  // links, and `@id` is present only when a link declares `role: identity`.
  // (Pre-#103 this block rebuilt the object here, which is how the SPEC's `@id`
  // requirement fell through the seam between geo.ts and the two renderers.)
  // `structuredData` is REQUIRED on PlatformProfile, but a hand-built slice (the documented
  // seam) may omit it: guard the whole chain, not just `jsonLd`, so a partial slice renders
  // without structured data instead of throwing.
  if (p.structuredData?.jsonLd !== undefined) {
    out.push(
      "",
      "<!-- JSON-LD (schema.org Person) -->",
      "```json",
      JSON.stringify(p.structuredData.jsonLd, null, 2),
      "```",
    );
  }

  // 8. Completeness line (issue #102) — DERIVED, never stored, never re-derived
  // here: `compile()` attached the report to the slice and this renderer prints
  // it verbatim (the §18.9/`structuredData` precedent). D27/SPEC §20: a visitor
  // sees the PUBLIC number (`report.public`) — the artifact is a published
  // surface, so it may not claim completeness the publication view cannot show.
  // Emitted before the footer, in ASCII (`%`, `-`), so the output is
  // byte-identical on every run and breaks no existing byte-parity assertion. A
  // hand-built slice without `completeness` renders exactly as before — the seam
  // degrades, never throws.
  if (p.completeness !== undefined) {
    out.push("", `Profile completeness: ${completenessLine(p.completeness.public)}`);
  }

  // 9. Footer — deterministic marker + fact count (for diff/CI assertions, §15.3).
  out.push(
    "",
    `<!-- generated by profile-as-code pasco build github-readme · ${plural(projects.length, "project")} · ${plural(p.publications.length, "publication")} -->`,
  );

  return {
    text: `${out.join("\n")}\n`,
    ...(referencedAssets !== undefined ? { assets: referencedAssets } : {}),
  };
}

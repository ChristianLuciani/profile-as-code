/**
 * pasco build [platform] [--lang] — deterministic base texts per platform+lang
 * (SPEC §7 `pasco build`) + rendered deploy artifacts (SPEC §15). Pure compile()
 * slices; no AI. Platforms WITH a renderer also write the rendered artifact to
 * profiles/<platform>/README.md (deploy spec comes from the renderer's own
 * manifest — `pasco.deploySpec`, §7/#165: git for the GitHub surfaces, manual
 * for the paste platforms, whose artifact IS the paste source, D9). A platform
 * without a renderer writes `profiles/<platform>.md` when it has a bio row
 * (#239). Empty renders unbuild their platform output (v1.7: profiles/ is a pure
 * function, §15.1).
 */

import { copyFileSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { LoadedProfile, PlatformProfile } from "@profile-as-code/core";
import {
  collectMedia,
  LoadError,
  load,
  mediaManifest,
  needsVisibilityMigration,
  PLATFORMS,
  SchemaValidationError,
} from "@profile-as-code/core";
import {
  compileSlice,
  renderArtifact,
  selectionErrorMessage,
  selectionFindings,
} from "../artifact-render.js";
import { parseLang, parsePlatform } from "../contract.js";
import { type ContractFloor, contractFloorAgeOf, migrationNotice } from "../contract-history.js";
import { authorizeEgress, egressReceipt, egressRefusalData } from "../egress-gate.js";
import { EXIT } from "../exit.js";
import { RENDERERS } from "../generated/renderers.gen.js";
import { isJsonMode, line, report, section, warn } from "../output.js";
import { artifactPath, isPasteChannel, targetedSurfaces } from "../publication.js";
import type { Pascorc } from "../workspace.js";
import { ConfigError, defaultsLang, sanitizeSelectionPolicy } from "../workspace.js";

/** Which renderer serves which platform is NOT decided here any more (#165):
 *  the map is generated from each renderer's own `pasco.platform` manifest field
 *  (`pnpm gen:renderers`, freshness asserted in CI + the manifest↔module parity
 *  in `tests/renderer-map.test.ts`). A platform without a renderer simply has no
 *  entry and prints its slices (renderers land in M4). M8 (§18.6): renderers
 *  receive the media bundle and declare the deploy-relative targets they
 *  reference — the build copies exactly those bytes (checksummed). */

export interface BuildArgs {
  workspace: string;
  platformArg?: string;
  /** D22/§21: `--view <name>` — a declared view may target its own platform. */
  viewArg?: string;
  langArg?: string;
  pascorc: Pascorc;
  /** The effective contract floor (every consulted `.pascorc`; the STRICTEST wins for the migration policy). */
  contractFloor?: ContractFloor;
  /** `--confirm <digest>`: the operator's echo of the egress manifest (D28,
   *  SPEC §7.11). Read only when the build is privileged — a plain build needs
   *  no authorization and ignores a stale digest instead of refusing noise. */
  confirmArg?: string;
}

export function runBuild(args: BuildArgs): number {
  let profile: LoadedProfile;
  try {
    profile = load(args.workspace);
  } catch (err) {
    if (err instanceof SchemaValidationError) {
      return report("build", false, EXIT.FAIL, {
        error: {
          kind: "schema",
          message: `schema validation failed (D12 fail-on-schema) — ${err.issues.length} violation(s)`,
          violations: [...err.issues],
        },
      });
    }
    if (err instanceof LoadError) {
      return report("build", false, EXIT.FAIL, { error: { kind: "load", message: err.message } });
    }
    throw err;
  }

  // D27/schema v2.0: an absent `visibility` is PRIVATE. Only a DECLARED pre-v2.0
  // contract floor means the absence is legacy; in a v2.0 workspace it is the
  // intentional private default, and telling the user to migrate would publish
  // rows they deliberately hid.
  const notices: string[] = [];
  const floorAge = contractFloorAgeOf(args.contractFloor ?? { declared: null });
  if (needsVisibilityMigration(profile)) {
    const notice = migrationNotice(floorAge);
    if (notice !== undefined) notices.push(notice);
  }

  // D22/§21: resolve the VIEW before anything else — its rule may carry the
  // platform and the lang, so `--view film` alone is enough.
  const selectionPolicy = sanitizeSelectionPolicy(args.pascorc.selection);
  const viewName = args.viewArg;
  let viewRule: { platform?: string; lang?: string } | undefined;
  if (viewName !== undefined) {
    viewRule = selectionPolicy?.views?.[viewName] ?? selectionPolicy?.default;
    if (viewRule === undefined) {
      throw new ConfigError(
        `unknown view "${viewName}" — declare it in .pascorc "selection.views" (D22/§21), or build the platform positionally: pasco build <platform>`,
      );
    }
  }

  const positionalPlatform =
    args.platformArg !== undefined ? parsePlatform(args.platformArg) : undefined;
  let platform = positionalPlatform;
  if (viewRule?.platform !== undefined) {
    const declared = viewRule.platform;
    if (!(PLATFORMS as readonly string[]).includes(declared)) {
      throw new ConfigError(
        `view "${viewName}" declares unknown platform "${declared}" (allowed: ${PLATFORMS.join(", ")})`,
      );
    }
    const viewPlatform = declared as (typeof PLATFORMS)[number];
    if (positionalPlatform !== undefined && positionalPlatform !== viewPlatform) {
      throw new ConfigError(
        `view "${viewName}" targets "${viewPlatform}" but the command names "${positionalPlatform}" — drop one`,
      );
    }
    platform = viewPlatform;
  }
  if (viewName !== undefined && platform === undefined) {
    throw new ConfigError(
      `view "${viewName}" declares no platform — add "platform" to its rule or name one: pasco build <platform> --view ${viewName}`,
    );
  }

  const platforms = platform !== undefined ? [platform] : [...PLATFORMS];
  const lang = parseLang(defaultsLang(args.pascorc, args.langArg ?? viewRule?.lang));

  // Issue #102: compile WITH the workspace completeness policy, so the rendered
  // artifact carries the same number `pasco status --completeness` reports
  // (review of #205, finding 3 — the default policy silently won before), and
  // through the SAME sanitizer (F5), so a malformed weight cannot reach the
  // artifact as `NaN%` while the status path is clean.
  // One compile path with `edit` (`artifact-render.ts`): the same workspace
  // policy and the same selection gate, so a preview cannot promise an artifact
  // this command refuses to write.
  const slices: PlatformProfile[] = platforms.map((p) =>
    compileSlice(profile, p, lang, args.pascorc, viewName),
  );

  // D22/§21.4 + G1: an omission is a WARN the user must see, and an unsatisfied
  // instruction (unknown key, G6) is an ERROR — the build fails rather than
  // silently omitting the wrong facts.
  const selFindings = selectionFindings(slices);
  if (selFindings.some((finding) => finding.severity === "error")) {
    return report("build", false, EXIT.FAIL, {
      error: { kind: "selection", message: selectionErrorMessage(selFindings) },
      data: { selection: selFindings },
    });
  }

  // ── D28 egress authorization (SPEC §7.11, #503/S503a) ─────────────────────
  // `build` writes the deploy artifacts: it IS a publication surface. The gate
  // runs before any render, so a refused build leaves `profiles/` untouched and
  // adds no audit line — re-running re-detects the same transition (a refusal is
  // not a bypass). An authorized run records the manifest and moves the baseline
  // BEFORE writing: an egress the engine cannot record is not authorized.
  const egress = authorizeEgress({
    workspace: args.workspace,
    profile,
    operation: "build",
    scope: "public",
    at: new Date().toISOString(),
    ...(args.confirmArg !== undefined ? { confirm: args.confirmArg } : {}),
  });
  if (!egress.ok) {
    return report("build", false, EXIT.FAIL, {
      error: {
        kind: "egress",
        message: egress.message,
        violations: egress.violations,
        hint: egress.hint,
      },
      data: egressRefusalData(egress),
    });
  }
  notices.push(...egress.notices);

  // Renderer platforms: write the deploy artifact (SPEC §15.5 — profiles/ ARE the deploy artifacts).
  // github-org is a brand surface (D15/§17) — only rendered for brand workspaces.
  // M8 (§18.6 media transport): collect the bundle ONCE — public path-locator
  // artifacts, sha256 + bytes recorded at compile, deterministic (sorted). The
  // renderer decides WHICH targets its text references; the build copies exactly
  // those bytes into profiles/<platform>/assets/ (the deploy surface). Findings
  // are machine-state facts — build proceeds, `pasco check` is the gate.
  const bundle = collectMedia(profile, args.workspace);

  const written: { platform: string; path: string; assets?: number; variant?: string }[] = [];
  const skipped: { platform: string; reason: string }[] = [];
  const warnings: { platform: string; reason: string }[] = [];
  const renderedVariants = new Map<string, string>();
  // #583: the surfaces the workspace TARGETS get the consequence-naming
  // zero-text line (a paste channel consumes a text that does not exist);
  // untargeted platforms keep the generic #396 parenthetical.
  const targeted = new Set(targetedSurfaces(profile));
  for (const s of slices) {
    if (s.platform === "github-org" && profile.flavor !== "brand") continue;
    const rendered = renderArtifact(s, args.workspace, bundle.assets);
    if (rendered.warning !== undefined) {
      warnings.push({ platform: s.platform, reason: rendered.warning });
    }
    if (rendered.source === "variant" && rendered.variantId !== undefined) {
      // The chosen body is a COMPLETE artifact (skills/github-readme playbook:
      // `cp variants/<id>.md ../<user>/README.md`), not a prose fragment. Write
      // it verbatim instead of the deterministic render; no duplicated H1.
      const renderer = RENDERERS[s.platform];
      // ONE home for the artifact path (#242): `status` compares these bytes, so
      // this must be the same rule, not a second copy of it.
      const path = artifactPath(args.workspace, s.platform);
      if (renderer !== undefined) {
        rmSync(join(args.workspace, "profiles", `${s.platform}.md`), { force: true });
        rmSync(join(args.workspace, "profiles", s.platform, "assets"), {
          recursive: true,
          force: true,
        });
      }
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, rendered.text);
      renderedVariants.set(s.platform, rendered.variantId);
      written.push({ platform: s.platform, path, variant: rendered.variantId });
      continue;
    }
    if (rendered.source === "paste") {
      // #239: a manual-paste surface with a bio row gets a file on disk too —
      // one row verbatim, via the shared paste core. Empty = unbuild (§15.1).
      const path = artifactPath(args.workspace, s.platform);
      const text = rendered.text;
      if (text === "") {
        skipped.push({
          platform: s.platform,
          reason: "empty paste source — no bio row for this platform+lang; platform output removed",
        });
        rmSync(path, { force: true });
        continue;
      }
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, text);
      written.push({ platform: s.platform, path });
      continue;
    }
    // A renderer owns this platform now: remove any pre-renderer flat paste
    // file so profiles/ stays a pure function (#245 review F2).
    rmSync(join(args.workspace, "profiles", `${s.platform}.md`), { force: true });
    const result = { text: rendered.text, assets: rendered.assets };
    const path = artifactPath(args.workspace, s.platform);
    const dir = dirname(path);
    // v1.7 (#130): an empty artifact is not a deploy artifact — a paste
    // platform (kofi) yields "" when no bios row exists for platform+lang
    // (compile filters exactly). The lifecycle is COMPLETE: profiles/ is a
    // pure function of the workspace (§15.1), so the build (a) skips BEFORE
    // the mkdir (no litter on workspaces that never had the row) and (b)
    // UNBUILDS a previously written artifact the SSOT no longer backs
    // (otherwise the operator's next re-paste reads stale, un-backed bytes —
    // `pasco status` compares ledger↔SSOT hashes and would never flag it).
    if (result.text === "") {
      skipped.push({
        platform: s.platform,
        reason: "empty render — no bios row for this platform+lang; platform output removed",
      });
      // Preserve the variant store (#238): it is an INPUT beside the output,
      // not generated content. Remove only the generated artifact/assets.
      const variantsDir = join(dir, "variants");
      const keepVariants = existsSync(variantsDir);
      rmSync(join(dir, "README.md"), { force: true });
      rmSync(join(dir, "assets"), { recursive: true, force: true });
      if (!keepVariants) rmSync(dir, { recursive: true, force: true });
      continue;
    }
    mkdirSync(dir, { recursive: true });
    writeFileSync(path, result.text);

    // assets/ IS part of the platform output (Q9/D19 — one dir per platform,
    // no shared content-addressed store): rebuild it clean so the output dir
    // stays a pure function of the workspace (no stale drift, §15.1).
    let bundled = 0;
    const referenced = result.assets ?? [];
    if (referenced.length > 0) {
      const assetsDir = join(dir, "assets");
      rmSync(assetsDir, { recursive: true, force: true });
      const byTarget = new Map(bundle.assets.map((a) => [a.target, a] as const));
      const copied = referenced.map((target) => {
        const asset = byTarget.get(target);
        if (asset === undefined) {
          throw new Error(
            `renderer "${s.platform}" declared asset "${target}" without a bundle entry — renderers may only reference collectMedia() targets (M8 contract)`,
          );
        }
        const dest = join(assetsDir, ...asset.target.split("/").slice(1));
        mkdirSync(dirname(dest), { recursive: true });
        copyFileSync(asset.source, dest);
        return asset;
      });
      writeFileSync(
        join(assetsDir, "manifest.json"),
        `${JSON.stringify(mediaManifest(s.platform, s.lang, copied), null, 2)}\n`,
      );
      bundled = copied.length;
    }
    written.push({ platform: s.platform, path, ...(bundled > 0 ? { assets: bundled } : {}) });
  }

  if (isJsonMode()) {
    return report("build", true, EXIT.OK, {
      data: {
        workspace: args.workspace,
        lang,
        platforms: slices.map((s) => ({
          platform: s.platform,
          lang: s.lang,
          statement: s.statement,
          audiences: s.audiences,
          bios: s.bios,
          headlines: s.headlines,
          seoKeywords: s.keywords.seo,
          active: s.active,
          fallbacks: s.fallbacks,
        })),
        written,
        skipped,
        warnings,
        ...(notices.length > 0 ? { notices } : {}),
        media: bundle.findings,
        selection: selFindings,
        // D28: the receipt of the egress (SPEC §7.11) — the digest a consumer or
        // a wrapper can reuse, and the audit line it was recorded on.
        egress: {
          scope: egress.manifest.scope,
          units: egress.manifest.units.length,
          digest: egress.manifest.digest,
          reasons: egress.reasons,
          baseline: egress.baseline,
          audit: egress.auditRel,
        },
      },
    });
  }

  section(`base texts (lang: ${lang})`);
  for (const s of slices) {
    line(`\n[${s.platform}]`);
    if (s.statement !== undefined) line(`  statement: ${s.statement}`);
    if (s.active !== undefined)
      line(
        `  active: ${s.active.variantId} (chosen ${s.active.chosenAt})${renderedVariants.get(s.platform) !== undefined ? " — rendered" : " — deterministic fallback"}`,
      );
    for (const b of s.bios) line(`  bio (${b.length}): ${b.text}`);
    for (const h of s.headlines) line(`  headline: ${h.text}`);
    if (s.bios.length === 0 && s.headlines.length === 0) {
      const wroteArtifact = written.some((w) => w.platform === s.platform);
      if (targeted.has(s.platform) && isPasteChannel(s.platform)) {
        // #583: a paste channel the workspace TARGETS consumes a text that
        // does not exist — name the consequence and the field to declare, per
        // surface AND lang (the render consumes bios[] in this lang only; a
        // bio declared in another lang cannot fill it). Info, never a failure
        // (D12).
        line(
          wroteArtifact
            ? `  (0 base texts for this platform+lang — the artifact is still written from the declared facts; paste channels need a text: declare bios[] with platform: ${s.platform} and lang: ${lang})`
            : `  no bio to paste — declare bios[] with platform: ${s.platform} and lang: ${lang}; no artifact written for this platform+lang`,
        );
      } else if (targeted.has(s.platform)) {
        // A targeted surface that deploys itself (git/api) has nothing to
        // paste and its render may not read narrative rows at all — no
        // declare-advice here (it would silence the axis without substance);
        // only the #396 fact.
        line(
          wroteArtifact
            ? "  (0 base texts for this platform+lang — the artifact is still written from the declared facts; this surface deploys automatically, nothing to paste)"
            : "  (0 base texts for this platform+lang — and no artifact written; this surface deploys automatically from the declared facts)",
        );
      } else {
        // #396: "no texts" was read as "nothing was produced". A renderer builds
        // its artifact from the declared FACTS, so zero bios/headlines and a
        // written artifact are not in conflict — name the two things apart.
        line(
          wroteArtifact
            ? "  (0 base texts — bios/headlines — for this platform+lang; the artifact is still written from the declared facts)"
            : "  (0 base texts — bios/headlines — and no artifact for this platform+lang)",
        );
      }
    }
    if (s.fallbacks.length > 0) line(`  (${s.fallbacks.length} text(s) fell back to en)`);
  }
  if (written.length > 0) {
    section("deploy artifacts written");
    for (const w of written)
      line(
        `  ${w.path}${w.assets !== undefined ? ` (+${w.assets} asset(s) in assets/)` : ""}${w.variant !== undefined ? ` (variant ${w.variant})` : ""}`,
      );
  }
  if (skipped.length > 0) {
    section(`empty renders removed (${skipped.length}) — pure profiles/ (§15.1)`);
    for (const k of skipped) line(`  [${k.platform}] ${k.reason}`);
  }
  if (warnings.length > 0) {
    section(`variant warnings (${warnings.length})`);
    for (const w of warnings) line(`  [${w.platform}] ${w.reason}`);
  }
  for (const notice of notices) warn(notice);
  if (bundle.findings.length > 0) {
    section(`media pipeline (M8/§18.6): ${bundle.findings.length} finding(s)`);
    for (const f of bundle.findings) line(`  ${f.severity}: [${f.code}] ${f.message} (${f.path})`);
  }
  if (selFindings.length > 0) {
    // Never silent (§21.4): the whole point of the warn is that the user learns
    // what did NOT reach a surface before deploying it.
    section(`fact selection (D22/§21): ${selFindings.length} finding(s)`);
    for (const f of selFindings) line(`  ${f.severity}: [${f.code}] [${f.platform}] ${f.message}`);
  }

  // D28/§7.11: the receipt. Text mode prints it; `--json` carries the same facts
  // in the payload instead (one surface, never a second summary).
  line(egressReceipt(egress));

  return EXIT.OK;
}

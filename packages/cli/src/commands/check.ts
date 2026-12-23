/**
 * pasco check [platform]
 *
 * Runs the deterministic, offline rules NOW (brand handle matrix, v1.1/§17) and
 * reports the declarative checks the workspace declares in its `facts/`
 * catalog (conventionally `facts/checks.yaml`; the schema-validated catalog)
 * per platform — or, when it declares none, the conservative caps shipped with
 * the package (#240), saying so. The
 * offline limit slice (#240) now executes `max-chars` / `min-chars` over the
 * headline/bio rows that exist; the remaining catalog (live links, fact presence)
 * is declared by the skills checks.yaml union (M3) and executed with the full
 * `pasco check` (M4, SPEC §7).
 *
 * Brand flavor (D15/§17): `handle-claimed` and `handle-consistent` are executed
 * here — drift's handle codes (duplicate-handle, handle-claimed-not-linked,
 * handle-host-mismatch) run offline against the SSOT; live reachability is the
 * github-org skill's `url-live` check (network, not drift).
 *
 * `fact-present` (#283, the rule the ledger recorded as missing — PROP-017
 * §Risks F2): the fact tokens of the artifact `pasco build` last wrote must be
 * the ones the SSOT render carries. WARN in every case (D12: facts warn); the
 * class it carries is what `pasco audit` grades. A surface with no artifact is
 * reported as NOT RUN, never as OK — an unmeasured surface is not a green one.
 *
 * `text/same-across-platforms` (#462, SPEC §21.8): the ADVISORY half of the
 * facts/narrative split — two different platforms carrying byte-identical
 * `headlines`, or `bios` of the same `length`, get a warn that names both
 * platforms and the text kind. Identical text across surfaces is the signature
 * of a narrative copied "for consistency", not an adaptation; it is a heuristic,
 * so it never fails the command and never blocks a build.
 *
 * `check/link-platform-icon` (#511): icon COVERAGE of the declared identity
 * links. Badge/link icon metadata has one home — the `icon:` block of a
 * `platforms/registry.yaml` row, projected as `PLATFORM_ICONS` — so a surface no
 * longer keeps a table of its own and a platform without metadata draws no badge.
 * The finding names that platform and its link path; it is a warn because the
 * link itself still renders as text.
 */

import type { LoadedProfile, Platform } from "@profile-as-code/core";
import {
  collectMedia,
  driftCheck,
  LoadError,
  linkIconFindings,
  load,
  registryCheck,
  SchemaValidationError,
  sameTextAcrossPlatforms,
} from "@profile-as-code/core";
import { capCatalog, catalogLabel, catalogSource } from "../check-catalog.js";
import { parsePlatform } from "../contract.js";
import { DEFAULT_CHECKS } from "../default-checks.js";
import { EXIT } from "../exit.js";
import { factPresentFindings } from "../fact-present.js";
import { limitFindings } from "../limits.js";
import { narrativeCoverageFindings, narrativeFindingPath } from "../narrative.js";
import { isJsonMode, line, report, section } from "../output.js";
import { defaultsLang, type Pascorc } from "../workspace.js";

export const CHECK_OWNER =
  "M6: handle-matrix rules (brand, offline) executed; M7 (D17/§18.8): registry checks (credential-expiry, verify-url-document-host, no-private-in-public-output) executed; M8 (§18.6): media-transport rules executed; limits: max-chars/min-chars over existing rows executed (offline); fact-present (#283): the built surface's fact tokens vs the SSOT render executed (offline); text/same-across-platforms (#462, SPEC §21.8): the advisory narrative rule executed (warn-only); link icons (#511): icon coverage of identity.links against the platform registry executed (warn-only); narrative coverage (#583): claimed handles whose platform has no bio/headline executed (advisory, warn-only); remaining catalog ships with M3/M4 (SPEC §7)";

/** Handle drift codes the offline handle-matrix execution reports. */
const HANDLE_CODES = new Set([
  "drift/duplicate-handle",
  "drift/handle-claimed-not-linked",
  "drift/handle-host-mismatch",
]);

export interface CheckArgs {
  workspace: string;
  platformArg?: string;
  /** Workspace policy — `fact-present` renders the surface under it, so the check
   *  compares what `pasco build` would write, not an implicit default. */
  pascorc: Pascorc;
}

/**
 * The check COMPUTATION, separated from its presentation (issue #282): `pasco
 * preview` shows "the state of check when it exists", and a second copy of these
 * rules is exactly the drift this repo keeps paying for. One builder, two
 * commands — `check` prints it, `preview` embeds it.
 */
export interface CheckReport {
  workspace: string;
  platform: string;
  flavor: LoadedProfile["flavor"];
  implemented: {
    handleMatrix: boolean;
    registry: boolean;
    media: boolean;
    limits: boolean;
    factPresent: boolean;
    /** SPEC §21.8 (#462): the advisory narrative rule — always executed. */
    sameText: boolean;
    /** #511: the icon-coverage rule — always executed, WARN-only. */
    linkIcons: boolean;
    /** #583: narrative coverage — claimed handles whose platform has no text.
     *  Always executed, advisory WARN-only. */
    narrativeCoverage: boolean;
  };
  checks: LoadedProfile["checks"];
  handleMatrix: {
    platform: string;
    handle: string;
    status: string;
    url?: string;
    note?: string;
  }[];
  handleIssues: ReturnType<typeof driftCheck>;
  registry: ReturnType<typeof registryCheck>;
  media: ReturnType<typeof collectMedia>["findings"];
  limits: ReturnType<typeof limitFindings>;
  factPresent: ReturnType<typeof factPresentFindings>;
  /** SPEC §21.8 (#462) — ADVISORY, warn-only: the same text on two platforms. */
  sameText: ReturnType<typeof sameTextAcrossPlatforms>;
  /** #511 — WARN-only: a link platform with no icon metadata draws no badge. */
  linkIcons: ReturnType<typeof linkIconFindings>;
  /** #583 — advisory WARN-only: a claimed handle whose platform has no text. */
  narrativeCoverage: ReturnType<typeof narrativeCoverageFindings>;
  ownedBy: string;
  /** `false` when a §18.5 leak error must fail the command. */
  ok: boolean;
}

/** Build the report over an ALREADY-LOADED profile (one load per command). */
export function buildCheckReport(args: {
  workspace: string;
  profile: LoadedProfile;
  platform?: Platform;
  pascorc: Pascorc;
  /** Pinned date (YYYY-MM-DD) for the clock-keyed rules — `preview --now`. */
  today?: string;
}): CheckReport {
  const { workspace, profile, platform } = args;
  // A workspace that predates the catalog (or deliberately has no file) still
  // gets the conservative defaults; `check-catalog` owns which source applies.
  const baseChecks = capCatalog(profile, DEFAULT_CHECKS);
  const checks = baseChecks.filter(
    (c) => platform === undefined || c.platform === "all" || c.platform === platform,
  );

  // Brand handle matrix (D15/§17): deterministic, offline execution of
  // handle-claimed + handle-consistent (drift codes) + a per-row report.
  const handleIssues =
    profile.flavor === "brand" ? driftCheck(profile).filter((i) => HANDLE_CODES.has(i.code)) : [];
  const handleMatrix = profile.socialHandles.map((h) => ({
    platform: h.platform,
    handle: h.handle,
    status: h.status,
    ...(h.url !== undefined ? { url: h.url } : {}),
    ...(h.note !== undefined ? { note: h.note } : {}),
  }));

  // Evidence registry (v1.4/D17, §18.8): offline, deterministic. Warn findings
  // report; ERROR findings (the §18.5 leak gate `no-private-in-public-output`)
  // fail the check — renderers emit only public, so a leak must block, not warn.
  const registry = registryCheck(profile, args.today === undefined ? {} : { today: args.today });
  // M8 (§18.6 media transport): same severity contract — a broken in-workspace
  // SSOT (missing/unsafe file, declared-checksum mismatch) is an error; per-
  // machine external state (no evidence root, symlink escape, oversize) warns.
  const media = collectMedia(profile, workspace).findings;
  const limits = limitFindings(profile, checks, platform);
  // SPEC §21.8 (#462): ADVISORY — the same text on two different platforms is
  // the signature of a narrative copied "for consistency". Warn-only by
  // contract; scoped to the addressed platform when one is given, like every
  // other section here.
  const sameText = sameTextAcrossPlatforms(profile).filter(
    (finding) => platform === undefined || finding.surfaces.includes(platform),
  );
  const facts = factPresentFindings({
    workspace,
    profile,
    ...(platform === undefined ? {} : { platform }),
    pascorc: args.pascorc,
    checks: profile.checks,
  });
  // #511: icon coverage. The icon table is engine data (projected from the
  // platform registry), so this rule needs no workspace and no network — it
  // names the platforms a declared link references without one. WARN because
  // the link still renders; the badge is what is missing.
  const linkIcons = linkIconFindings(profile);
  // #583: narrative coverage — a claimed handle on a targeted paste channel
  // with no bio in the resolved lang is a handle you can log into but cannot
  // fill. Advisory, WARN-only; scoped to the addressed platform when one is
  // given, like every section here. The lang is the resolved default (the one
  // `pasco build` publishes without --lang); the path format has ONE home
  // (narrativeFindingPath) so this filter cannot drift from the writer.
  const narrativeCoverage = narrativeCoverageFindings(profile, defaultsLang(args.pascorc)).filter(
    (finding) => platform === undefined || finding.path === narrativeFindingPath(platform),
  );

  return {
    workspace,
    platform: platform ?? "all",
    flavor: profile.flavor,
    // Per-rule, machine-readable: handle rules exist for brand only (D15/§17),
    // registry rules run for every flavor (D17/§18.8). A single boolean would
    // overload two different facts.
    implemented: {
      handleMatrix: profile.flavor === "brand",
      registry: true,
      media: true,
      limits: true,
      factPresent: true,
      sameText: true,
      linkIcons: true,
      narrativeCoverage: true,
    },
    checks,
    handleMatrix,
    handleIssues,
    registry,
    media,
    limits,
    factPresent: facts,
    sameText,
    linkIcons,
    narrativeCoverage,
    ownedBy: CHECK_OWNER,
    ok: [...registry, ...media].every((f) => f.severity !== "error"),
  };
}

export function runCheck(args: CheckArgs): number {
  const platform = args.platformArg !== undefined ? parsePlatform(args.platformArg) : undefined;

  let profile: LoadedProfile;
  try {
    profile = load(args.workspace);
  } catch (err) {
    if (err instanceof SchemaValidationError) {
      return report("check", false, EXIT.FAIL, {
        error: {
          kind: "schema",
          message: `schema validation failed (D12 fail-on-schema) — ${err.issues.length} violation(s)`,
          violations: [...err.issues],
        },
      });
    }
    if (err instanceof LoadError) {
      return report("check", false, EXIT.FAIL, { error: { kind: "load", message: err.message } });
    }
    throw err;
  }

  const report_ = buildCheckReport({
    workspace: args.workspace,
    profile,
    ...(platform === undefined ? {} : { platform }),
    pascorc: args.pascorc,
  });
  const {
    checks,
    handleIssues,
    registry,
    media,
    limits,
    factPresent: facts,
    sameText,
    linkIcons,
    narrativeCoverage,
  } = report_;

  if (isJsonMode()) {
    return report("check", report_.ok, report_.ok ? EXIT.OK : EXIT.FAIL, {
      data: {
        workspace: report_.workspace,
        platform: report_.platform,
        flavor: report_.flavor,
        implemented: report_.implemented,
        checks: report_.checks,
        handleMatrix: report_.handleMatrix,
        handleIssues: report_.handleIssues,
        registry: report_.registry,
        media: report_.media,
        limits: report_.limits,
        factPresent: report_.factPresent,
        sameText: report_.sameText,
        linkIcons: report_.linkIcons,
        narrativeCoverage: report_.narrativeCoverage,
        ownedBy: report_.ownedBy,
      },
    });
  }

  section(
    `evidence registry${platform !== undefined ? ` for ${platform}` : ""}: ${registry.length} finding(s)`,
  );
  for (const finding of registry) {
    line(`  ${finding.severity}: [${finding.code}] ${finding.message} (${finding.path})`);
  }
  if (registry.length === 0) {
    line("  credential-expiry / verify-url-document-host / no-private-in-public-output: OK");
  } else if (registry.filter((f) => f.severity === "error").length > 0) {
    line(
      `  ${registry.filter((f) => f.severity === "error").length} leak error(s) — FAIL (public output renders only public entries)`,
    );
  }

  // #511: presentation coverage — a link platform with no icon metadata draws no
  // badge. WARN by contract (the link still renders), so it never fails the run.
  section(`link icons (identity.links, #511): ${linkIcons.length} platform(s) with no icon`);
  for (const finding of linkIcons) {
    line(`  warn: [${finding.code}] ${finding.message} (${finding.path})`);
  }
  if (linkIcons.length === 0) {
    line("  check/link-platform-icon: OK (every declared link platform has icon metadata)");
  }

  section(
    `media transport${platform !== undefined ? ` for ${platform}` : ""}: ${media.length} finding(s)`,
  );
  for (const finding of media) {
    line(`  ${finding.severity}: [${finding.code}] ${finding.message} (${finding.path})`);
  }
  if (media.length === 0) {
    line("  media transport: OK (no findings)");
  }

  section(
    `text limits (max-chars/min-chars, offline)${platform !== undefined ? ` for ${platform}` : ""}: ${limits.length} finding(s)`,
  );
  for (const finding of limits) {
    line(`  warn: [${finding.code}] ${finding.message} (${finding.path})`);
  }
  if (limits.length === 0) {
    line("  text limits: OK (no findings)");
  }

  // SPEC §21.8 (#462): advisory by contract — it names the copy, it never fails.
  section(
    `narrative across platforms (advisory)${platform !== undefined ? ` for ${platform}` : ""}: ${sameText.length} finding(s)`,
  );
  for (const finding of sameText) {
    line(`  warn: [${finding.code}] ${finding.message} (${finding.path})`);
  }
  if (sameText.length === 0) {
    line("  text/same-across-platforms: OK (no byte-identical text across platforms)");
  } else {
    line(
      "  advisory only: facts stay identical across surfaces, the narrative is per surface — rewrite the copy instead of propagating one platform's text (SPEC §21.8).",
    );
  }

  // #583: advisory by contract — it names the gap, it never fails the command.
  section(
    `narrative coverage (advisory)${platform !== undefined ? ` for ${platform}` : ""}: ${narrativeCoverage.length} finding(s)`,
  );
  for (const finding of narrativeCoverage) {
    line(`  ${finding.severity}: [${finding.code}] ${finding.message} (${finding.path})`);
  }
  if (narrativeCoverage.length === 0) {
    line("  check/narrative-coverage: OK (every claimed handle's platform has a bio or headline)");
  }

  section(
    `surface facts vs the rendered profile${platform !== undefined ? ` for ${platform}` : ""}: ${facts.findings.length} finding(s)`,
  );
  for (const finding of facts.findings) {
    line(`  warn: [${finding.code}] ${finding.message} (${finding.path})`);
  }
  if (facts.catalog === "not-shipped") {
    line(
      "  skills tree NOT SHIPPED with this package — the catalog cannot declare the premise; report it at https://github.com/ChristianLuciani/profile-as-code/issues",
    );
  } else if (facts.declared.length > 0) {
    line(`  declared by the catalog: ${facts.declared.join(", ")}`);
  } else {
    line(
      "  not declared by any catalog for this surface — no premise to run (the rule reads the workspace checks + the shipped skills checks.yaml)",
    );
  }
  if (facts.checked.length > 0) {
    line(`  compared: ${facts.checked.join(", ")}`);
  }
  if (facts.notRun.length > 0) {
    // #490: "not built yet" is actionable; "not buildable" is not. The old line
    // offered "run pasco build" for both, which was false for the second.
    const runnable = facts.notRun.filter((surface) => !facts.notBuildable.includes(surface));
    if (runnable.length > 0) {
      line(`  not run: ${runnable.join(", ")} — no artifact on disk (run pasco build)`);
    }
    if (facts.notBuildable.length > 0) {
      line(
        `  not buildable: ${facts.notBuildable.join(", ")} — no body or renderer produces an artifact (add a bio row or a renderer)`,
      );
    }
  }

  if (profile.flavor === "brand") {
    section("handle matrix (brand)");
    if (profile.socialHandles.length === 0) {
      line("  (no socialHandles rows)");
    } else {
      for (const h of profile.socialHandles) {
        const url = h.url !== undefined ? ` → ${h.url}` : "";
        const note = h.note !== undefined ? ` (${h.note})` : "";
        line(`  [${h.status}] ${h.platform} @${h.handle}${url}${note}`);
      }
    }
    if (handleIssues.length === 0) {
      line("  handle-claimed / handle-consistent: OK (no offline violations)");
    } else {
      for (const issue of handleIssues) {
        line(`  warn: [${issue.code}] ${issue.message} (${issue.path})`);
      }
      line(
        `  ${handleIssues.length} handle warning(s) — fix before deploy (live check: github-org skill url-live)`,
      );
    }
  }

  line(
    "pasco check: the offline rules above ran — evidence registry, media transport, text limits, the advisory narrative rules (text/same-across-platforms, check/narrative-coverage), link icons (check/link-platform-icon), surface facts, and (for brand) the handle matrix.",
  );
  // Name the SOURCE, never the file: `load()` merges facts/*.y(a)ml by root
  // property and reports no source, so `facts/checks.yaml` was a claim the
  // engine cannot make (false for an empty file, false for `checks.yml`).
  section(
    `${catalogLabel(catalogSource(profile))}${platform !== undefined ? ` for ${platform}` : ""}: ${checks.length}`,
  );
  for (const c of checks) {
    const note = c.note !== undefined ? ` note="${c.note}"` : "";
    const executed = c.rule === "max-chars" || c.rule === "min-chars";
    line(
      `  [${c.id ?? "?"}] platform=${c.platform} rule=${c.rule} value=${JSON.stringify(c.value)}${note} — ${executed ? "executed" : "not executed"}`,
    );
  }
  line(
    "  checks whose rule is max-chars or min-chars ran above; the other rule names are listed for the record and do not run in this release.",
  );

  return report_.ok ? EXIT.OK : EXIT.FAIL;
}

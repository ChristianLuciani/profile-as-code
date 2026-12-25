/**
 * @profile-as-code/core — validate · drift · geo · compile (M1).
 *
 * The contract source is `schema/profile.schema.json` (D3); Zod is generated
 * from it (packages/core/scripts/gen-zod.ts) and committed.
 */

export type {
  Achievement,
  AchievementBasis,
  AchievementDirection,
  AchievementMetric,
  AchievementScope,
  AchievementStatus,
} from "./achievements.js";
/** D24 (§23, #446): the career impact log — the DERIVED status is the one thing
 *  the block cannot store. One home for `planned | measured | achieved | partial`
 *  and for the post-Zod integrity checks `load()` fails on. */
export {
  ACHIEVEMENT_REF_BLOCKS,
  achievementScope,
  achievementStatus,
  checkAchievementIntegrity,
  checkExperienceHighlightRefs,
  DEFAULT_ACHIEVEMENT_DIRECTION,
} from "./achievements.js";
/** The ONE home of every text-order comparison (D19 byte-parity, #305) —
 *  UTF-16 code units, ICU-free; every engine sort that breaks ties by string
 *  delegates here. */
export { byteOrder } from "./byte-order.js";
export type {
  CiteAnswer,
  CiteCitation,
  CiteConfidence,
  CiteMatch,
  CiteSpan,
  CiteSpanKind,
  CiteVocabulary,
} from "./cite.js";
/**
 * The deterministic citation matcher over saved answer-engine answers
 * (SPEC §7.4, #291) — pure, offline, no model. `citeVocabulary` is the declared
 * vocabulary it resolves; `citeMatch` is the per-answer result.
 */
export { citationHost, citeMatch, citeVocabulary } from "./cite.js";
export type { CompilePolicy } from "./compile.js";
export { compile } from "./compile.js";
export type {
  CompletenessCatalogItem,
  CompletenessItemResult,
  CompletenessPolicy,
  CompletenessReport,
  CompletenessSignal,
  CompletenessSummary,
} from "./completeness.js";
export {
  COMPLETENESS_CATALOG,
  completeness,
  completenessLine,
  DEFAULT_COMPLETENESS_POLICY,
} from "./completeness.js";
export { driftCheck } from "./drift.js";
/**
 * D28 egress authorization (issue #503, slice S503a; SPEC §7.11): the manifest
 * of what leaves, its digest, the private → public comparison against the last
 * recorded egress and the append-only audit record. Pure — the CLI owns the
 * `.pasco/egress/` writes.
 */
export type {
  EgressAuditRecord,
  EgressBaseline,
  EgressBlock,
  EgressManifest,
  EgressOperation,
  EgressReason,
  EgressRecordCore,
  EgressScope,
  EgressStateRead,
  EgressUnit,
} from "./egress.js";
export {
  disclosureUnits,
  EGRESS_AUDIT_REL,
  EGRESS_BASELINE_REL,
  EGRESS_BLOCKS,
  EGRESS_MANIFEST_VERSION,
  egressAuditLine,
  egressAuditRecord,
  egressBaselineHash,
  egressBaselineOf,
  egressLineHash,
  egressManifest,
  egressSeal,
  newlyPublicUnits,
  parseEgressAudit,
  verifyEgressState,
} from "./egress.js";
/**
 * The AI crawler policy, projected from the `ai:` block of
 * `platforms/registry.yaml` (#290) — `pasco export ai-policy` renders it and
 * never keeps a UA list of its own.
 */
export type { AiCrawler, AiCrawlerFamily } from "./generated/ai-policy.gen.js";
export {
  AI_CRAWLERS,
  AI_POLICY_AS_OF,
  AI_POLICY_STANCE,
  AI_POLICY_VERSION,
} from "./generated/ai-policy.gen.js";
/** Badge/link icon metadata (#511), projected from `platforms/registry.yaml` —
 *  the ONE home a surface reads instead of keeping its own table. */
export type { PlatformIcon, SurfaceKind } from "./generated/platforms.gen.js";
/** The creator-monetization paste set, projected from `platforms/registry.yaml`
 *  (#154) — the derived test enumeration, never a hand-extended list. */
export {
  PASTE_PLATFORMS,
  PLATFORM_HOSTS,
  PLATFORM_ICONS,
  PLATFORM_KINDS,
} from "./generated/platforms.gen.js";
/** The profile-contract version this build validates (`PROFILE_SCHEMA_VERSION`,
 *  generated from the schema `$id` — D3, issue #348; `pasco doctor` reports it)
 *  and the raw contract bytes this build was generated from
 *  (`PROFILE_SCHEMA_RAW` — issue #568, D19; the schema reader projects them
 *  offline, and the published package ships no `schema/` directory). */
export { PROFILE_SCHEMA_RAW, PROFILE_SCHEMA_VERSION } from "./generated/schema.zod.js";
/** The GEO index's basis version + the report (SPEC §8, #433): a consumer that
 *  quotes `score` compares `basis`, and `measured: false` says it was not
 *  observed from citations. */
export { GEO_BASIS_VERSION, geoCheck } from "./geo.js";
export type {
  CertificationRollup,
  CertificationState,
  DeclaredUnverifiable,
  LedgerIssue,
  LedgerReport,
  Origin,
  SurfaceCapabilities,
  SurfaceCapability,
  SurfaceCertification,
  SyncState,
  TrackableUnit,
  UnitKind,
  UnitStatus,
} from "./ledger.js";
export {
  attemptRecord,
  attestedRecord,
  canonicalJson,
  certificationRollup,
  certificationVerdict,
  certifiedSurface,
  certifySurfaces,
  checkLedgerIntegrity,
  declaredReason,
  deployStatus,
  fetchFailureReason,
  hashUnit,
  LEDGER_KEY_PATTERN,
  trackableUnits,
  untrackedRows,
} from "./ledger.js";
export type { SchemaIssue } from "./load.js";
export {
  FACTS_DIR,
  factsDir,
  LEGACY_FACTS_DIR,
  LoadError,
  load,
  normalizeProfile,
  refusalLine,
  SchemaValidationError,
  schemaRefusalHeader,
  validateProfile,
} from "./load.js";
export type { CollectMediaOptions, ManifestEntry, MediaAsset, MediaBundle } from "./media.js";
export { artifactAssetTarget, collectMedia, DEFAULT_MAX_BYTES, mediaManifest } from "./media.js";
export type { FoldedText, TermOccurrence } from "./normalize.js";
/**
 * The ONE case- and accent-folding every engine comparison uses (SPEC §8,
 * #291) — shared by `geoCheck` and `cite-check`, never re-implemented.
 */
export { findTerm, foldForMatch, isWordBounded, normalizeText, termOccursIn } from "./normalize.js";
/** The icon-coverage rule (#511): a link platform with no icon is a WARN, never
 *  a failure — the link still renders. */
export type { LinkIconFinding } from "./platform-icons.js";
export { linkIconFindings } from "./platform-icons.js";
/** D23 (issue #262): the presence board and the release fan-out — both DERIVED
 *  from releases[] + the §19 ledger, with no second state model. */
export type {
  BaseText,
  PresenceBoard,
  PresenceRow,
  PresenceState,
  Release,
  ReleasePlan,
  ReleasePlanSurface,
  ReleaseSurface,
} from "./presence.js";
export { PresenceError, presenceBoard, releasePlan, selectRelease } from "./presence.js";
export type { RegistryFinding, RegistryIssue, VerifyMode } from "./registry.js";
export {
  checkRegistryIntegrity,
  credentialLdEntries,
  emitsVerifyUrl,
  isPublicEntry,
  registryCheck,
  VERIFY_MODES,
} from "./registry.js";
export type { ContractLimits, ContractRow, ContractView } from "./schema-reader.js";
/** The contract reader (issue #568, SPEC §7 `pasco contract`): the schema
 *  projected into printable rows — type · required · flavors · enum · limits ·
 *  one minimal valid example. Derived, never hand-written (rule 2). */
export { contractPaths, readContract, UnknownContractPathError } from "./schema-reader.js";
export type {
  OmissionReason,
  SelectionBlock,
  SelectionFinding,
  SelectionFindingCode,
  SelectionMode,
  SelectionOmission,
  SelectionPolicy,
  SelectionReport,
  SelectionResult,
  ViewRule,
} from "./selection.js";
export {
  orderedForSurface,
  resolveView,
  SELECTION_BLOCKS,
  selectFacts,
} from "./selection.js";
export {
  DEFAULT_LINK_ROLE,
  entityId,
  linkRole,
  linksWithRole,
  sameAsUrls,
  structuredData,
} from "./structured-data.js";
/** SPEC §21.8 (#462): facts are unique, narrative is per surface — the ADVISORY
 *  detector of a narrative propagated "for consistency" (byte-identical text on
 *  two different platforms). Heuristic, so WARN and never a gate. */
export type { TextFinding, TextKind } from "./text.js";
export { sameTextAcrossPlatforms } from "./text.js";
export type { SyncResult, TomlToYamlOptions, YamlToTomlOptions } from "./toml-sync.js";
export {
  syncTomlYaml,
  tomlToYamlDirectory,
  tomlToYamlFile,
  watchTomlYaml,
  yamlToTomlDirectory,
  yamlToTomlFile,
} from "./toml-sync.js";
export type {
  ActiveEntry,
  Artifact,
  Bio,
  BioLength,
  BrandVoice,
  Credential,
  DeploymentRecord,
  Deployments,
  EducationalOccupationalCredentialLd,
  ExperienceItem,
  Flavor,
  GeoCheck,
  GeoGap,
  GeoReport,
  GeoSection,
  Headline,
  Identity,
  Issue,
  Lang,
  LangMap,
  LinkRole,
  LoadedProfile,
  Newsletter,
  Platform,
  PlatformProfile,
  Podcast,
  PressItem,
  Profile,
  Project,
  Publication,
  SemanticAssociationCoverage,
  Skill,
  SocialHandle,
  StructuredDataReadiness,
} from "./types.js";
export { LANGS, PLATFORMS, textOf } from "./types.js";
export type { MissingVisibilityRow, VisibilityBlock } from "./visibility.js";
export {
  missingVisibility,
  needsVisibilityMigration,
  notPublishableKeys,
  publicProjection,
  VISIBILITY_BLOCKS,
} from "./visibility.js";

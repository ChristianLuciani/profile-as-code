import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { compile, factsDir, LoadError, load, SchemaValidationError } from "../src/index.js";

const fixture = (name: string) => fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url));

/** Create a throwaway workspace with the given content files. */
function makeWorkspace(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), "pasco-core-"));
  const content = join(dir, "content");
  mkdirSync(content, { recursive: true });
  for (const [name, body] of Object.entries(files)) {
    writeFileSync(join(content, name), body, "utf8");
  }
  return dir;
}

describe("load(workspace)", () => {
  it("loads the minimal fixture end-to-end into a normalized Profile", () => {
    const profile = load(fixture("minimal"));
    expect(profile.identity.name).toBe("Elena Vasquez");
    expect(profile.identity.links).toHaveLength(5);
    expect(profile.bios).toHaveLength(6);
    expect(profile.headlines).toHaveLength(6);
    expect(profile.experience[0]?.role).toBe("Senior AI Engineer");
    expect(profile.experience[0]?.end).toBe("present");
    expect(profile.positioning?.statement?.en).toContain("sovereign");
    expect(profile.positioning?.geo?.semanticAssociations).toHaveLength(3);
    expect(profile.publications).toHaveLength(2);
    expect(profile.checks).toHaveLength(3);
    expect(profile.active?.linkedin?.variantId).toBe("li-en-2025-01");
  });

  it("merges root properties from separate content files (identity + experience + …)", () => {
    const profile = load(fixture("minimal"));
    expect(profile.identity.name).toBe("Elena Vasquez");
    expect(profile.experience).toHaveLength(2);
    expect(profile.skills).toHaveLength(3);
    expect(profile.keywords?.seo?.linkedin).toContain("sovereign AI");
  });

  it("normalizes absent collections to empty arrays (identity-only workspace)", () => {
    const dir = makeWorkspace({ "identity.yaml": "name: Someone\n" });
    try {
      const profile = load(dir);
      expect(profile.bios).toEqual([]);
      expect(profile.headlines).toEqual([]);
      expect(profile.skills).toEqual([]);
      expect(profile.experience).toEqual([]);
      expect(profile.projects).toEqual([]);
      expect(profile.publications).toEqual([]);
      expect(profile.checks).toEqual([]);
      // #348: every list root, `faq[]` included — the compiled profile's shape
      // must not depend on whether a workspace declares answers.
      expect(profile.faq).toEqual([]);
      expect(profile.education).toEqual([]);
      expect(profile.languages).toEqual([]);
      expect(profile.credentials).toEqual([]);
      expect(profile.artifacts).toEqual([]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("throws LoadError when the workspace has no content/ directory", () => {
    const dir = mkdtempSync(join(tmpdir(), "pasco-core-"));
    try {
      expect(() => load(dir)).toThrow(LoadError);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("throws LoadError on invalid YAML", () => {
    const dir = makeWorkspace({ "identity.yaml": "name: [unclosed\n" });
    try {
      expect(() => load(dir)).toThrow(LoadError);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("throws LoadError when two files provide the same root property (.yaml/.yml collision)", () => {
    const dir = makeWorkspace({
      "experience.yaml": "- role: A\n  org: B\n  start: 2020-01-01\n",
      "experience.yml": "- role: C\n  org: D\n  start: 2021-01-01\n",
    });
    try {
      expect(() => load(dir)).toThrow(/duplicate root property "experience"/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("fails on schema when identity is missing (D12 fail-on-schema)", () => {
    const dir = makeWorkspace({
      "bios.yaml": "- platform: x\n  lang: en\n  length: short\n  text: hi\n",
    });
    try {
      expect(() => load(dir)).toThrow(SchemaValidationError);
      try {
        load(dir);
      } catch (error) {
        expect(error).toBeInstanceOf(SchemaValidationError);
        const e = error as SchemaValidationError;
        expect(e.issues.some((issue) => issue.path === "identity")).toBe(true);
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("fails on unknown top-level properties (additionalProperties: false)", () => {
    const dir = makeWorkspace({ "identity.yaml": "name: X\n", "typo.yaml": "- role: a\n" });
    try {
      expect(() => load(dir)).toThrow(SchemaValidationError);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("fails on invalid dates (format: date)", () => {
    const dir = makeWorkspace({
      "identity.yaml": "name: X\n",
      "experience.yaml": "experience:\n  - role: a\n    org: b\n    start: 2020-13-40\n",
    });
    try {
      expect(() => load(dir)).toThrow(SchemaValidationError);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("fails when a langMap lacks en (contract §11)", () => {
    const dir = makeWorkspace({
      "identity.yaml": "name: X\n",
      "positioning.yaml": "statement:\n  es: solo español\n",
    });
    try {
      expect(() => load(dir)).toThrow(SchemaValidationError);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("fails when a langMap uses a key outside en/es/fr (propertyNames guard)", () => {
    const dir = makeWorkspace({
      "identity.yaml": "name: X\n",
      "positioning.yaml": "statement:\n  en: ok\n  de: nein\n",
    });
    try {
      expect(() => load(dir)).toThrow(/unsupported language key 'de'/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("rejects a non-string langMap value at the Zod boundary ({en: 0} — gen-zod catchall; issue #86 F3 pins it)", () => {
    // The generated Zod materializes langMap as {en: string} + catchall(string),
    // so non-string values were already engine-invalid BEFORE the JSON Schema
    // gained additionalProperties (issue #86, F3) — this pins the engine side.
    const dir = makeWorkspace({
      "identity.yaml": "name: X\n",
      "positioning.yaml": "statement:\n  en: 0\n",
    });
    try {
      expect(() => load(dir)).toThrow(SchemaValidationError);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("fails when bios use an unknown platform", () => {
    const dir = makeWorkspace({
      "identity.yaml": "name: X\n",
      "bios.yaml": "- platform: myspace\n  lang: en\n  length: short\n  text: hi\n",
    });
    try {
      expect(() => load(dir)).toThrow(SchemaValidationError);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("fails when the active entry is malformed", () => {
    const dir = makeWorkspace({
      "identity.yaml": "name: X\n",
      "active.yaml": "linkedin:\n  lang: en\n  variantId: v1\n",
    });
    try {
      expect(() => load(dir)).toThrow(SchemaValidationError);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("URL scheme boundary (issue #53: http(s) only at $defs/url)", () => {
  it("rejects a javascript: URL in identity.links (href-injection boundary)", () => {
    const dir = makeWorkspace({
      "identity.yaml":
        'name: X\nlinks:\n  - platform: website\n    label: Site\n    url: "javascript:alert(1)"\n',
    });
    try {
      expect(() => load(dir)).toThrow(SchemaValidationError);
      try {
        load(dir);
      } catch (error) {
        const e = error as SchemaValidationError;
        expect(e.issues.some((issue) => issue.path === "identity.links.0.url")).toBe(true);
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("rejects data: and vbscript: schemes too", () => {
    for (const url of ["data:text/html,hi", "vbscript:msgbox(1)"]) {
      const dir = makeWorkspace({ "identity.yaml": `name: X\nlinks:\n  - url: "${url}"\n` });
      try {
        expect(() => load(dir)).toThrow(SchemaValidationError);
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    }
  });

  it("accepts http:// and https:// URLs (no false positives)", () => {
    const dir = makeWorkspace({
      "identity.yaml":
        "name: X\nlinks:\n  - url: https://example.com\n  - platform: website\n    url: http://insecure.example.net\n",
    });
    try {
      const profile = load(dir);
      expect(profile.identity.links).toHaveLength(2);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("identity.email (v1.5, issue #71 — the contact email is a fact, not a link)", () => {
  it("accepts identity.email at the identity root and preserves the value", () => {
    const dir = makeWorkspace({
      "identity.yaml": "name: X\nemail: cluciani@gmail.com\nlinks:\n  - url: https://example.com\n",
    });
    try {
      const profile = load(dir);
      expect(profile.identity.email).toBe("cluciani@gmail.com");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("rejects a malformed identity.email (RFC-5322-adjacent pattern)", () => {
    for (const bad of [
      "not-an-email",
      "missing-at.example",
      "a b@example.com",
      "a@b",
      "a@b.c.",
      "a@b..c",
      'a"b@example.com',
    ]) {
      const dir = makeWorkspace({ "identity.yaml": `name: X\nemail: '${bad}'\n` });
      try {
        expect(() => load(dir)).toThrow(SchemaValidationError);
        try {
          load(dir);
        } catch (error) {
          const e = error as SchemaValidationError;
          expect(e.issues.some((issue) => issue.path === "identity.email")).toBe(true);
        }
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    }
  });

  it("accepts identity.nationality as an ISO 3166-1 alpha-2 code (v1.13, #334)", () => {
    const dir = makeWorkspace({ "identity.yaml": "name: X\nnationality: VE\n" });
    try {
      const profile = load(dir);
      expect(profile.identity.nationality).toBe("VE");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("rejects a non-alpha-2 identity.nationality — the CODE, not the name (v1.13, #334)", () => {
    for (const bad of ["ve", "Venezuela", "VEN", "V3", " V", "VE "]) {
      const dir = makeWorkspace({ "identity.yaml": `name: X\nnationality: '${bad}'\n` });
      try {
        expect(() => load(dir)).toThrow(SchemaValidationError);
        try {
          load(dir);
        } catch (error) {
          const e = error as SchemaValidationError;
          expect(e.issues.some((issue) => issue.path === "identity.nationality")).toBe(true);
        }
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    }
  });

  it("STILL rejects mailto: in identity.links — the #53 http(s) boundary holds (option B)", () => {
    const dir = makeWorkspace({
      "identity.yaml":
        'name: X\nemail: x@example.com\nlinks:\n  - platform: email\n    label: Email\n    url: "mailto:x@example.com"\n',
    });
    try {
      expect(() => load(dir)).toThrow(SchemaValidationError);
      try {
        load(dir);
      } catch (error) {
        const e = error as SchemaValidationError;
        expect(e.issues.some((issue) => issue.path === "identity.links.0.url")).toBe(true);
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("publication.kind (v1.14 — a derived, never-stored classification)", () => {
  it("accepts every publication.kind value (v1.14, #349)", () => {
    for (const kind of ["journal-article", "preprint", "conference-abstract"]) {
      const dir = makeWorkspace({
        "identity.yaml": "name: X\n",
        "publications.yaml": `- title: A Paper\n  venue: Somewhere\n  year: 2024\n  kind: ${kind}\n`,
      });
      try {
        expect(load(dir).publications[0]?.kind).toBe(kind);
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    }
  });

  it("rejects a publication.kind outside the closed enum — no prose synonyms (v1.14, #349)", () => {
    for (const kind of ["paper", "peer-reviewed", "peerReviewed", "abstract", "preprint "]) {
      const dir = makeWorkspace({
        "identity.yaml": "name: X\n",
        "publications.yaml": `- title: A Paper\n  venue: Somewhere\n  year: 2024\n  kind: '${kind}'\n`,
      });
      try {
        expect(() => load(dir)).toThrow(SchemaValidationError);
        try {
          load(dir);
        } catch (error) {
          const e = error as SchemaValidationError;
          expect(e.issues.some((issue) => issue.path === "publications.0.kind")).toBe(true);
        }
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    }
  });

  it("keeps a workspace WITHOUT publication.kind validating and injects no default (v1.14, #349)", () => {
    const dir = makeWorkspace({
      "identity.yaml": "name: X\n",
      "publications.yaml": "- title: A Paper\n  venue: Somewhere\n  year: 2024\n",
    });
    try {
      const legacy = load(dir);
      // Additive means the loader does not materialize a default for an absent field.
      expect("kind" in (legacy.publications[0] ?? {})).toBe(false);
      // The compiled slice carries the row UNTOUCHED: the collection still has the one
      // row the fixture declared, and that row deep-equals the input (no derived kind,
      // no peerReviewed flag) — so a dropped row could not pass this assertion.
      const compiled = compile(legacy, "github-readme", "en");
      expect(compiled.publications).toHaveLength(1);
      expect(compiled.publications[0]).toEqual({
        title: "A Paper",
        venue: "Somewhere",
        year: 2024,
      });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("facts dir (D30) — the content/ → facts/ rename with a read alias", () => {
  it("loads a workspace whose facts live in facts/", () => {
    const dir = mkdtempSync(join(tmpdir(), "pasco-core-"));
    const dirName = join(dir, "facts");
    mkdirSync(dirName, { recursive: true });
    writeFileSync(join(dirName, "identity.yaml"), "name: Someone\n", "utf8");
    try {
      const profile = load(dir);
      expect(profile.identity.name).toBe("Someone");
      expect(factsDir(dir)).toBe("facts");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("still loads a legacy workspace whose facts live in content/ (the read alias)", () => {
    const dir = mkdtempSync(join(tmpdir(), "pasco-core-"));
    const dirName = join(dir, "content");
    mkdirSync(dirName, { recursive: true });
    writeFileSync(join(dirName, "identity.yaml"), "name: Someone\n", "utf8");
    try {
      const profile = load(dir);
      expect(profile.identity.name).toBe("Someone");
      expect(factsDir(dir)).toBe("content");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("refuses a workspace with BOTH facts/ and content/ as ambiguous", () => {
    const dir = mkdtempSync(join(tmpdir(), "pasco-core-"));
    for (const name of ["facts", "content"]) {
      mkdirSync(join(dir, name), { recursive: true });
      writeFileSync(join(dir, name, "identity.yaml"), `name: from-${name}\n`, "utf8");
    }
    try {
      expect(() => load(dir)).toThrow(/both facts\/ and content\//);
      expect(() => factsDir(dir)).toThrow(LoadError);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("refuses a FILE named facts/ with a LoadError, not a raw ENOTDIR", () => {
    const dir = mkdtempSync(join(tmpdir(), "pasco-core-"));
    writeFileSync(join(dir, "facts"), "not a directory\n", "utf8");
    try {
      expect(() => load(dir)).toThrow(/file named facts\//);
      expect(() => factsDir(dir)).toThrow(LoadError);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("refuses a FILE named content/ with a LoadError, not a raw ENOTDIR", () => {
    const dir = mkdtempSync(join(tmpdir(), "pasco-core-"));
    writeFileSync(join(dir, "content"), "not a directory\n", "utf8");
    try {
      expect(() => load(dir)).toThrow(/file named content\//);
      expect(() => factsDir(dir)).toThrow(LoadError);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("TOML fact files", () => {
  it("loads a .toml fact file as its root property", () => {
    const dir = makeWorkspace({ "identity.toml": 'name = "Tomas"\nlocation = "Lisbon"\n' });
    try {
      const profile = load(dir);
      expect(profile.identity.name).toBe("Tomas");
      expect(profile.identity.location).toBe("Lisbon");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("loads an uppercase .TOML file (extension matched case-insensitively)", () => {
    const dir = makeWorkspace({ "identity.TOML": 'name = "Upper"\n' });
    try {
      expect(load(dir).identity.name).toBe("Upper");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("loads MIXED-CASE extensions (.Yml, .ToMl) — one predicate shared with the sync utilities", () => {
    const dir = makeWorkspace({
      "identity.Yml": "name: Mixed\n",
      "keywords.ToMl": '[seo]\nlinkedin = ["sovereign AI"]\n',
    });
    try {
      const profile = load(dir);
      expect(profile.identity.name).toBe("Mixed");
      expect(profile.keywords?.seo?.linkedin).toContain("sovereign AI");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("treats an empty (comment-only) .toml file as no contribution, like an empty YAML file", () => {
    const dir = makeWorkspace({
      "identity.yaml": "name: Someone\n",
      "keywords.toml": "# nothing yet\n",
    });
    try {
      const profile = load(dir);
      expect(profile.identity.name).toBe("Someone");
      expect(profile.keywords).toBeUndefined();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("lets YAML win when .yaml and .toml claim the same root, and warns", () => {
    const dir = makeWorkspace({
      "identity.yaml": "name: FromYaml\n",
      "identity.toml": 'name = "FromToml"',
    });
    const warnings: string[] = [];
    const spy = vi.spyOn(console, "warn").mockImplementation((msg) => warnings.push(String(msg)));
    try {
      const profile = load(dir);
      expect(profile.identity.name).toBe("FromYaml");
      expect(
        warnings.some((w) => w.includes("identity.toml") && w.includes("YAML takes precedence")),
      ).toBe(true);
    } finally {
      spy.mockRestore();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("still refuses two YAML files claiming the same root", () => {
    const dir = makeWorkspace({
      "identity.yaml": "name: A\n",
      "identity.yml": "name: B\n",
    });
    try {
      expect(() => load(dir)).toThrow(/duplicate root property "identity"/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("an empty .yaml does not claim the root: the content-bearing .toml wins, with NO precedence warning", () => {
    const dir = makeWorkspace({
      "identity.yaml": "# empty\n",
      "identity.toml": 'name = "FromToml"',
    });
    const warnings: string[] = [];
    const spy = vi.spyOn(console, "warn").mockImplementation((m) => warnings.push(String(m)));
    try {
      expect(load(dir).identity.name).toBe("FromToml");
      expect(warnings.filter((w) => w.includes("takes precedence"))).toHaveLength(0);
    } finally {
      spy.mockRestore();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("an empty .toml does not claim the root either: the content-bearing .yaml wins, with NO warning", () => {
    const dir = makeWorkspace({
      "identity.toml": "# empty\n",
      "identity.yaml": "name: FromYaml\n",
    });
    const warnings: string[] = [];
    const spy = vi.spyOn(console, "warn").mockImplementation((m) => warnings.push(String(m)));
    try {
      expect(load(dir).identity.name).toBe("FromYaml");
      expect(warnings.filter((w) => w.includes("takes precedence"))).toHaveLength(0);
    } finally {
      spy.mockRestore();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("refuses two TOML files claiming the same root (same rule as two YAML files)", () => {
    const dir = makeWorkspace({
      "identity.toml": 'name = "A"',
      "identity.TOML": 'name = "B"',
    });
    try {
      // On case-insensitive filesystems (e.g. default macOS APFS), identity.toml
      // and identity.TOML resolve to the same inode so two TOML files cannot
      // coexist under one root.
      const files = readdirSync(join(dir, "content"));
      if (files.length < 2) return;
      expect(() => load(dir)).toThrow(/duplicate root property "identity"/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("refuses two TOML files claiming the same root even when a YAML file sorts between them", () => {
    const dir = makeWorkspace({
      "identity.TOML": 'name = "A"',
      "identity.YAML": "name: Mid\n",
      "identity.toml": 'name = "B"',
    });
    try {
      // On case-insensitive filesystems, identity.TOML and identity.toml share one inode.
      const files = readdirSync(join(dir, "content"));
      if (files.length < 3) return;
      expect(() => load(dir)).toThrow(/duplicate root property "identity"/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("wraps invalid TOML syntax errors in LoadError (same contract as invalid YAML)", () => {
    const dir = makeWorkspace({
      "identity.toml": 'name = "unclosed string\n',
    });
    try {
      expect(() => load(dir)).toThrow(LoadError);
      expect(() => load(dir)).toThrow(/invalid TOML/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("check.note provenance (v2.1, #581)", () => {
  const checksWith = (note: string): Record<string, string> => ({
    "identity.yaml": "name: Example\n",
    "checks.yaml": `- id: cap\n  platform: github-readme\n  rule: max-chars\n  value: 100\n  note: "${note}"\n`,
  });

  const loadError = (dir: string): SchemaValidationError => {
    let caught: unknown;
    try {
      load(dir);
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(SchemaValidationError);
    return caught as SchemaValidationError;
  };

  it("a provenance without source fails load, quoting the rule and the one-line fix", () => {
    // The #581 dogfood row: an invented cap with an explicit claim of
    // verification that never happened.
    const dir = makeWorkspace(
      checksWith(
        "Platform hard limit for WhatsApp Business About/Status line (verified 2026-12-08).",
      ),
    );
    try {
      const err = loadError(dir);
      expect(err.issues[0]?.path).toBe("checks.0.note");
      expect(err.issues[0]?.message).toContain("[OFICIAL]/[WEB]/[MI]/[INF]/[?]");
      expect(err.issues[0]?.message).toContain("YYYY-MM-DD");
      expect(err.issues[0]?.message).toContain('"verified" is not a tier');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("a tier without a date fails; a date without a tier fails", () => {
    for (const note of ["[OFICIAL] own row", "Upwork Help Center (2026-01-02) — documented."]) {
      const dir = makeWorkspace(checksWith(note));
      try {
        expect(loadError(dir).issues[0]?.path).toBe("checks.0.note");
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    }
  });

  it("a note with a tier token and a full date passes, in any order", () => {
    for (const note of [
      "[?] curated cap (2026-12-22)",
      "Upwork Help Center (2026-01-02) [OFICIAL] — documented title limit.",
      "[MI] measured by the operator 2026-12-22",
      "[WEB] fetched 2026-12-22 from the platform docs",
      "[INF] inferred 2026-12-22",
    ]) {
      const dir = makeWorkspace(checksWith(note));
      try {
        expect(load(dir).checks).toHaveLength(1);
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    }
  });

  it("a row with no note at all is unaffected (the field stays optional)", () => {
    const dir = makeWorkspace({
      "identity.yaml": "name: Example\n",
      "checks.yaml": "- id: cap\n  platform: github-readme\n  rule: max-chars\n  value: 100\n",
    });
    try {
      expect(load(dir).checks).toHaveLength(1);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

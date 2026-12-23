/**
 * The refusal contract (#569, SPEC §7.13): a schema violation names the remedy.
 * The messages below are pinned VERBATIM — they are the contract of a refusal,
 * so a wording change must be a deliberate SPEC edit, never a side effect.
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  BRAND_PLATFORM_REMEDY,
  load,
  nearestEnumValue,
  refusalLine,
  remedyHint,
  SchemaValidationError,
  validateProfile,
} from "../src/load.js";

function violationsOf(value: unknown) {
  try {
    validateProfile(value);
  } catch (error) {
    if (error instanceof SchemaValidationError) return error.issues;
    throw error;
  }
  throw new Error("expected validateProfile to throw a SchemaValidationError");
}

describe("enum refusals name ONE nearest value, never the list (#569)", () => {
  it("pins the github refusal verbatim in the default (person) flavor — the hint names the person's own home", () => {
    const issues = violationsOf({
      identity: { name: "X" },
      socialHandles: [{ platform: "github", handle: "h", status: "claimed" }],
    });
    expect(issues).toHaveLength(1);
    const issue = issues[0]!;
    expect(issue.path).toBe("socialHandles.0.platform");
    expect(issue.message).toBe('Invalid option: "github" is not one of the declared values');
    // #598 pass-2 F3: a person's refusal on this path never names a brand
    // surface — the remedy row (path + flavor) takes precedence over the
    // did-you-mean suggestion.
    expect(issue.hint).toBe(
      "use identity.links[] (socialHandles is the brand handle matrix — a person's own presence is a link row, not a handle)",
    );
    expect(issue.actual).toBe("github");
    // The full list travels structurally in `expected` — never inline.
    expect(issue.message).not.toContain("github-readme");
    expect(Array.isArray(issue.expected)).toBe(true);
    expect(issue.expected).toContain("github-org");
    expect(issue.expected).not.toContain("github");
  });

  it("is case-insensitive: GitHub carries the same person-flavor hint", () => {
    const issues = violationsOf({
      identity: { name: "X" },
      socialHandles: [{ platform: "GitHub", handle: "h", status: "claimed" }],
    });
    expect(issues[0]?.hint).toBe(
      "use identity.links[] (socialHandles is the brand handle matrix — a person's own presence is a link row, not a handle)",
    );
  });

  it("names the brand remedy verbatim in a brand workspace", () => {
    const issues = violationsOf({
      flavor: "brand",
      identity: { name: "X" },
      socialHandles: [{ platform: "github", handle: "h", status: "claimed" }],
    });
    expect(issues[0]?.message).toBe('Invalid option: "github" is not one of the declared values');
    expect(issues[0]?.hint).toBe(
      'use "github-org" (a brand workspace declares the org/page surface)',
    );
  });

  it("an unrelated value outside the table gets no hint at all (myspace — stable; whatsapp joins the enum in #574)", () => {
    const issues = violationsOf({
      identity: { name: "X" },
      socialHandles: [{ platform: "myspace", handle: "h", status: "claimed" }],
    });
    expect(issues[0]?.message).toBe('Invalid option: "myspace" is not one of the declared values');
    // person flavor, value outside the table: no remedy row (#598 pass 3 F3
    // keys the person row on the table's values), and myspace is neither a
    // prefix nor inside the typo zone — no hint; the list travels in --json
    expect(issues[0]?.hint).toBeUndefined();
    expect(Array.isArray(issues[0]?.expected)).toBe(true);
  });

  it("caps the inline list for a NON-string actual too (platform: 42 — zod's raw message would dump the whole enum)", () => {
    const issues = violationsOf({
      identity: { name: "X" },
      socialHandles: [{ platform: 42, handle: "h", status: "claimed" }],
    });
    expect(issues).toHaveLength(1);
    const issue = issues[0]!;
    expect(issue.path).toBe("socialHandles.0.platform");
    expect(issue.message).toBe("Invalid option: 42 is not one of the declared values");
    expect(issue.message).not.toContain("github-readme");
    // the typed value travels structurally too (#598 pass 5 F3)
    expect(issue.actual).toBe(42);
    const expected = issue.expected;
    expect(Array.isArray(expected)).toBe(true);
    // above the inline limit — the exact size moves with the enum, the rule does not
    if (Array.isArray(expected)) expect(expected.length).toBeGreaterThan(8);
  });

  it("still raises SchemaValidationError for a bigint actual — JSON.stringify would throw (#598 pass 4 F5)", () => {
    const issues = violationsOf({
      identity: { name: "X" },
      socialHandles: [{ platform: 10n, handle: "h", status: "claimed" }],
    });
    expect(issues).toHaveLength(1);
    expect(issues[0]?.message).toBe("Invalid option: 10 is not one of the declared values");
  });

  it("carries the expected type structurally on invalid_type (#598 pass 5 F3)", () => {
    const issues = violationsOf({ identity: {} });
    const name = issues.find((i) => i.path === "identity.name");
    expect(name).toBeDefined();
    expect(name?.expected).toBe("string");
    // the human line is untouched — only the structural field is added
    expect(name?.message).toContain("expected string");
  });

  it("keeps the inline list for small enums and still suggests a typo", () => {
    const typo = violationsOf({
      identity: { name: "X", links: [{ url: "https://example.com", role: "identty" }] },
    });
    expect(typo[0]?.path).toBe("identity.links.0.role");
    expect(typo[0]?.message).toBe(
      'Invalid option: expected one of "identity"|"realization"|"aggregator"',
    );
    expect(typo[0]?.hint).toBe('did you mean "identity"?');
    const far = violationsOf({
      identity: { name: "X", links: [{ url: "https://example.com", role: "owner" }] },
    });
    expect(far[0]?.hint).toBeUndefined();
    expect(far[0]?.message).toContain('"identity"|"realization"|"aggregator"');
  });
});

describe("length refusals name both numbers (#569)", () => {
  it("pins the 179 > 160 definition refusal verbatim", () => {
    const issues = violationsOf({
      identity: { name: "X", definition: { en: "a".repeat(179) } },
    });
    expect(issues).toHaveLength(1);
    const issue = issues[0]!;
    expect(issue.path).toBe("identity.definition.en");
    expect(issue.message).toBe("Too big: 179 > 160 characters");
    expect(issue.expected).toBe(160);
    expect(issue.actual).toBe(179);
    expect(issue.hint).toBeUndefined();
  });

  it("pins the too-small refusal verbatim", () => {
    const issues = violationsOf({ identity: { name: "" } });
    expect(issues[0]?.path).toBe("identity.name");
    expect(issues[0]?.message).toBe("Too small: 0 < 1 characters");
    expect(issues[0]?.expected).toBe(1);
    expect(issues[0]?.actual).toBe(0);
  });

  it("names both numbers per language value", () => {
    const issues = violationsOf({
      identity: { name: "X", definition: { en: "ok", es: "b".repeat(200) } },
    });
    const es = issues.find((i) => i.path === "identity.definition.es");
    expect(es?.message).toBe("Too big: 200 > 160 characters");
    expect(es?.expected).toBe(160);
    expect(es?.actual).toBe(200);
  });
});

describe("the bounded remedy table (#569)", () => {
  it("pins the mailto: → identity.email refusal verbatim", () => {
    const issues = violationsOf({
      identity: { name: "X", links: [{ url: "mailto:x@example.com" }] },
    });
    expect(issues).toHaveLength(1);
    const issue = issues[0]!;
    expect(issue.path).toBe("identity.links.0.url");
    expect(issue.message).toBe("Invalid string: must match pattern /^https?:\\/\\//");
    expect(issue.hint).toBe("use identity.email (a contact address is a field, not a link)");
    expect(issue.expected).toBe("/^https?:\\/\\//");
    expect(issue.actual).toBe("mailto:x@example.com");
  });

  it("pins the table rows directly — bounded, no guessing", () => {
    expect(remedyHint("identity.links.2.url", "mailto:a@b.c", undefined)).toBe(
      "use identity.email (a contact address is a field, not a link)",
    );
    expect(remedyHint("identity.links.2.url", "https://example.com", undefined)).toBeNull();
    expect(remedyHint("socialHandles.0.platform", "github", "brand")).toBe(
      'use "github-org" (a brand workspace declares the org/page surface)',
    );
    expect(remedyHint("socialHandles.0.platform", "linkedin", "brand")).toBe(
      'use "linkedin-page" (a brand workspace declares the org/page surface)',
    );
    expect(remedyHint("socialHandles.0.platform", "instagram", "brand")).toBe(
      'use "instagram-standalone" (a brand workspace declares the org/page surface)',
    );
    // non-brand flavor (or absent): the path + flavor row names the person's
    // own home — but ONLY for the table's values (#598 pass 3 F3)
    const personHome =
      "use identity.links[] (socialHandles is the brand handle matrix — a person's own presence is a link row, not a handle)";
    expect(remedyHint("socialHandles.0.platform", "github", "person")).toBe(personHome);
    expect(remedyHint("socialHandles.0.platform", "github", undefined)).toBe(personHome);
    // any other value keeps the nearest-value suggestion: a typo of a VALID
    // value (`linkedn`) still gets its did-you-mean in mapIssue
    expect(remedyHint("socialHandles.0.platform", "linkedn", "person")).toBeNull();
    expect(remedyHint("socialHandles.0.platform", "myspace", "person")).toBeNull();
    // brand flavor with a value outside the table: no row (the nearest-value
    // suggestion may still fire in mapIssue)
    expect(remedyHint("socialHandles.0.platform", "myspace", "brand")).toBeNull();
    // non-string actuals never fire
    expect(remedyHint("identity.links.0.url", 42, "brand")).toBeNull();
    expect(BRAND_PLATFORM_REMEDY).toEqual({
      github: "github-org",
      linkedin: "linkedin-page",
      instagram: "instagram-standalone",
    });
  });
});

describe("the nearest-value gate is deterministic (#569)", () => {
  it("pins the gate against a reduced enum", () => {
    const values = ["github-readme", "linkedin", "github-org", "whop", "twitch", "x", "gmb", "vk"];
    // prefix gate: github-org (d=4) beats github-readme (d=7); gmb (d=4) is
    // neither a prefix nor within the typo zone, so it never wins the tie.
    expect(nearestEnumValue("github", values)).toBe("github-org");
    expect(nearestEnumValue("GitHub", values)).toBe("github-org");
    // typo zone: distance ≤ 2 when the TYPED value has at least 4 characters
    expect(nearestEnumValue("linkedn", values)).toBe("linkedin");
    expect(nearestEnumValue("twitr", values)).toBe("twitch");
    // the ≥4 guard sits on the typed value, not the candidate: a 3-character
    // typing gets no distance-based suggestion even when a 4-character
    // candidate is within distance 2 (cot → cats, d=2) — but the prefix rule
    // carries no length guard (git → github)
    expect(nearestEnumValue("cot", ["cats"])).toBeNull();
    expect(nearestEnumValue("git", ["github"])).toBe("github");
    // the prefix rule carries no length guard (declared): a 1-character typing
    // that is a prefix still suggests — g → gmb (nearest by distance among the
    // prefix matches)
    expect(nearestEnumValue("g", ["gmb", "github-org"])).toBe("gmb");
    // ties break by enum order — the first candidate at the minimal distance
    // wins (#598 pass 4 F4)
    expect(nearestEnumValue("abcd", ["abce", "abcf"])).toBe("abce");
    // neither a prefix nor inside the typo zone (or empty): no suggestion
    expect(nearestEnumValue("myspace", values)).toBeNull();
    expect(nearestEnumValue("fb", values)).toBeNull();
    expect(nearestEnumValue("", values)).toBeNull();
  });
});

describe("pass-through and load() integration (#569)", () => {
  it("assembles SchemaValidationError.message from the one refusalLine owner", () => {
    let caught: SchemaValidationError | undefined;
    try {
      validateProfile({ identity: { name: "X", links: [{ url: "mailto:x@example.com" }] } });
    } catch (error) {
      if (error instanceof SchemaValidationError) caught = error;
    }
    expect(caught).toBeDefined();
    const issue = caught!.issues[0]!;
    expect(issue.hint).toBe("use identity.email (a contact address is a field, not a link)");
    // one owner, two consumers (#598 pass 3 F1): the message line IS
    // refusalLine(issue) — the same function the CLI's report() renders
    // violations with
    expect(caught!.message).toContain(refusalLine(issue));
  });

  it("leaves unrecognized_keys untouched (the #434 hint predicate keeps working)", () => {
    const issues = violationsOf({ identity: { name: "X" }, typoRoot: 1 });
    expect(issues[0]?.message.startsWith("Unrecognized key")).toBe(true);
    expect(issues[0]?.hint).toBeUndefined();
  });

  it("carries the brand flavor through load() into the refusal", () => {
    const dir = mkdtempSync(join(tmpdir(), "pasco-hints-"));
    const facts = join(dir, "facts");
    mkdirSync(facts, { recursive: true });
    writeFileSync(join(facts, "flavor.yaml"), "brand\n", "utf8");
    writeFileSync(join(facts, "identity.yaml"), "name: X\n", "utf8");
    writeFileSync(
      join(facts, "socialHandles.yaml"),
      "- platform: github\n  handle: h\n  status: claimed\n",
      "utf8",
    );
    try {
      expect(() => load(dir)).toThrow(SchemaValidationError);
      try {
        load(dir);
        throw new Error("expected load to throw");
      } catch (error) {
        const e = error as SchemaValidationError;
        const issue = e.issues.find((i) => i.path === "socialHandles.0.platform");
        expect(issue?.hint).toBe(
          'use "github-org" (a brand workspace declares the org/page surface)',
        );
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

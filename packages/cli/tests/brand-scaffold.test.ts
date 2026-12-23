/**
 * #567: the brand scaffold names the six fields the dogfood paid for —
 * definition · email · location · role · geo.semanticAssociations · faq[] —
 * each as a commented example with its limit/enum inline, plus the
 * email-is-a-field-not-a-link rule, github-org/linkedin-page handles instead
 * of x/bluesky, and clients-language audiences. Generated comments carry no
 * internal IDs (#580). And `pasco init --flavor brand && pasco validate`
 * still exits 0 (the examples stay commented).
 *
 * Offline: dist CLI + temp workspaces.
 */

import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";

const __dirname = dirname(fileURLToPath(import.meta.url));
const CLI = join(__dirname, "..", "dist", "index.js");

const roots: string[] = [];
function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "pasco-brand-scaffold-"));
  roots.push(dir);
  return dir;
}
afterAll(() => {
  for (const dir of roots) rmSync(dir, { recursive: true, force: true });
});

function run(args: string[]): { code: number; stdout: string; stderr: string } {
  const res = spawnSync(process.execPath, [CLI, ...args], { encoding: "utf8", timeout: 15_000 });
  if (res.error !== undefined) throw res.error;
  return { code: res.status ?? -1, stdout: res.stdout ?? "", stderr: res.stderr ?? "" };
}

function scaffoldBrand(): string {
  const dir = join(tempDir(), "ws");
  const res = run(["init", "--flavor", "brand", dir]);
  expect(res.code, res.stderr).toBe(0);
  return dir;
}

function fact(ws: string, name: string): string {
  return readFileSync(join(ws, "facts", name), "utf8");
}

describe("brand scaffold fields (#567)", () => {
  it("identity.yaml names definition (≤160, EN required + why), email, location and role", () => {
    const ws = scaffoldBrand();
    const identity = fact(ws, "identity.yaml");
    expect(identity).toContain("definition");
    expect(identity).toContain("<= 160");
    expect(identity).toContain("EN required");
    expect(identity).toContain("email:");
    expect(identity).toContain("never a mailto:");
    expect(identity).toContain("location:");
    expect(identity).toContain("role: identity");
    expect(identity).toContain("identity | realization | aggregator");
  });

  it("positioning.yaml names geo.semanticAssociations (3-5) and faq.yaml names faq[] (3-20)", () => {
    const ws = scaffoldBrand();
    const positioning = fact(ws, "positioning.yaml");
    expect(positioning).toContain("semanticAssociations");
    expect(positioning).toContain("3-5");
    const faq = fact(ws, "faq.yaml");
    expect(faq).toContain("3-20");
    expect(faq).toContain("faq-1");
  });

  it("socialHandles.yaml seeds github-org (claimed) and linkedin-page (pending), not x/bluesky", () => {
    const ws = scaffoldBrand();
    const handles = fact(ws, "socialHandles.yaml");
    expect(handles).toContain("github-org");
    expect(handles).toContain("claimed");
    expect(handles).toContain("linkedin-page");
    expect(handles).toContain("pending");
    expect(handles).not.toContain("bluesky");
    // The claim flow is stated where the matrix lives.
    expect(handles).toContain("identity.links");
  });

  it("audiences.yaml speaks the brand's language (clients), not the person's", () => {
    const ws = scaffoldBrand();
    const audiences = fact(ws, "audiences.yaml");
    expect(audiences).toContain("clients");
    expect(audiences).not.toContain("recruiter");
  });

  it("generated facts files carry no internal decision numbers or issue IDs (#580)", () => {
    const ws = scaffoldBrand();
    for (const name of [
      "identity.yaml",
      "socialHandles.yaml",
      "newsletter.yaml",
      "podcast.yaml",
      "press.yaml",
      "audiences.yaml",
      "positioning.yaml",
      "faq.yaml",
      "bios.yaml",
      "headlines.yaml",
      "flavor.yaml",
    ]) {
      const body = fact(ws, name);
      expect(body, `${name}: no decision numbers`).not.toMatch(/\bD\d+\b/);
      expect(body, `${name}: no section refs`).not.toMatch(/§\d/);
      expect(body, `${name}: no issue IDs`).not.toMatch(/#\d+/);
    }
  });

  it("a fresh brand scaffold still validates clean (exit 0)", () => {
    const ws = scaffoldBrand();
    const v = run(["validate", "--workspace", ws]);
    expect(v.code, v.stderr).toBe(0);
    expect(v.stdout).toContain("valid");
  });
});

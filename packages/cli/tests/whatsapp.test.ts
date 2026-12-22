/**
 * WhatsApp in the contract (v2.1, D35 — issues #571/#563, operator verdict
 * 2026-12-22): a brand whose ONLY claimed channel is WhatsApp Business passes
 * `validate` and `check` with zero findings, and `pasco entity --jsonld` emits
 * the schema.org `contactPoint` — never a `wa.me` URL in `sameAs` (#563
 * decision 2).
 *
 * The workspace is the #571 brief's repro: `pasco init --flavor brand` plus a
 * `facts/socialHandles.yaml` declaring the claimed Business row (the handle IS
 * the number — E.164 without `+`; a claimed row carries `https://wa.me/<digits>`).
 * A `role: identity` website link is added so the entity exit matrix reads 0
 * (the @id case, §7.2) — the scaffold comments every link out.
 *
 * Honest scope note: `validate` also prints the GEO heuristic index, whose
 * score-0 lines read `warn:` for ANY sparse workspace (no links, no definition,
 * no faq…) — pre-existing behavior on main, unrelated to the channel. The
 * assertions below pin what the issue owns: exit 0, schema valid, NO DRIFT
 * warnings, and no geo line naming the whatsapp channel; `check` zero findings.
 */
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";

const __dirname = dirname(fileURLToPath(import.meta.url));
const CLI = join(__dirname, "..", "dist", "index.js");

const tempDirs: string[] = [];
afterAll(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

interface RunResult {
  code: number;
  stdout: string;
  stderr: string;
}

function run(args: string[]): RunResult {
  const res = spawnSync(process.execPath, [CLI, ...args], {
    encoding: "utf8",
    timeout: 30_000,
  });
  if (res.error !== undefined) throw res.error;
  return { code: res.status ?? -1, stdout: res.stdout ?? "", stderr: res.stderr ?? "" };
}

/** The #571 repro workspace: fresh brand scaffold + the claimed Business row. */
function whatsappWorkspace(): string {
  const dir = mkdtempSync(join(tmpdir(), "pasco-whatsapp-"));
  tempDirs.push(dir);
  const init = run(["init", dir, "--flavor", "brand"]);
  expect(init.code, init.stderr).toBe(0);
  writeFileSync(
    join(dir, "facts", "socialHandles.yaml"),
    '- platform: whatsapp\n  handle: "593991234567"\n  status: claimed\n  url: https://wa.me/593991234567\n',
    "utf8",
  );
  // A role: identity link so the entity exit matrix reads 0 (the scaffold
  // comments every link out; §7.2: exit 0 when @id is present).
  writeFileSync(
    join(dir, "facts", "identity.yaml"),
    "name: Topia Press\nlinks:\n  - platform: website\n    label: Website\n    role: identity\n    url: https://topia.press\n",
    "utf8",
  );
  return dir;
}

describe("WhatsApp Business as the only claimed channel (D35, #571)", () => {
  it("pasco validate exits 0, schema valid, no drift warnings", () => {
    const ws = whatsappWorkspace();
    const res = run(["validate", "--workspace", ws]);
    expect(res.code, res.stderr).toBe(0);
    expect(res.stdout).toContain("valid — profile conforms to profile.schema.json");
    expect(res.stdout).toContain("no drift warnings");
    // No warning line names the whatsapp channel (the geo index lines that do
    // print are the pre-existing sparse-workspace reading, not channel findings).
    const warnLines = res.stdout.split("\n").filter((line) => line.includes("warn:"));
    expect(warnLines.filter((line) => /whatsapp|wa\.me|handle|icon/i.test(line))).toEqual([]);
  });

  it("pasco check exits 0 with zero findings, handle matrix OK", () => {
    const ws = whatsappWorkspace();
    const res = run(["check", "--workspace", ws]);
    expect(res.code, res.stderr).toBe(0);
    expect(res.stdout).toContain("handle-claimed / handle-consistent: OK (no offline violations)");
    expect(res.stdout).toContain("[claimed] whatsapp @593991234567 → https://wa.me/593991234567");
    // No section reports a non-zero finding count.
    const findings = res.stdout.match(/(\d+) finding\(s\)/g) ?? [];
    expect(findings.length).toBeGreaterThan(0);
    expect(findings.every((f) => f.startsWith("0 "))).toBe(true);
  });

  it("pasco entity --jsonld emits contactPoint (telephone + contactType), never sameAs", () => {
    const ws = whatsappWorkspace();
    const res = run(["entity", "--jsonld", "--workspace", ws]);
    expect(res.code, res.stderr).toBe(0);
    const match = /<script type="application\/ld\+json">\n([\s\S]*?)\n<\/script>/.exec(res.stdout);
    expect(match).not.toBeNull();
    const node = JSON.parse(match?.[1] ?? "{}") as {
      "@type"?: string;
      "@id"?: string;
      sameAs?: string[];
      contactPoint?: { "@type": string; telephone: string; contactType: string };
    };
    expect(node["@type"]).toBe("Organization");
    expect(node.contactPoint).toEqual({
      "@type": "ContactPoint",
      telephone: "+593991234567",
      contactType: "customer service",
    });
    // #563 decision 2: a wa.me URL is never a sameAs member.
    expect(node.sameAs ?? []).not.toContain("https://wa.me/593991234567");
    expect(JSON.stringify(node)).not.toContain("wa.me");
    expect(node["@id"]).toBe("https://topia.press");
  });

  it("person flavor without WhatsApp is untouched (additive): no contactPoint in the JSON-LD", () => {
    const dir = mkdtempSync(join(tmpdir(), "pasco-whatsapp-person-"));
    tempDirs.push(dir);
    const init = run(["init", dir]);
    expect(init.code, init.stderr).toBe(0);
    const res = run(["entity", "--jsonld", "--workspace", dir]);
    // The person scaffold declares no role: identity link → exit 1 by the §7.2
    // matrix, but the JSON-LD still emits (Option A) and carries no contactPoint.
    expect([0, 1]).toContain(res.code);
    expect(res.stdout).not.toContain("contactPoint");
    expect(res.stdout).not.toContain("wa.me");
  });
});

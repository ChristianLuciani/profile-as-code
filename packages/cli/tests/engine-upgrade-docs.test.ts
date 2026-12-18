/**
 * The upgrade command has ONE home, and the docs must quote it verbatim (#596).
 *
 * `engine-gate.ts` exports `ENGINE_UPGRADE_COMMAND` and states the contract in
 * its own comment: *"One home: the gate message, `pasco doctor` and the docs all
 * quote it verbatim"*. Two of the three copies were pinned — `engine-floor.ts`
 * and `doctor.test.ts` assert what the CLI PRINTS — and nothing asserted the
 * docs, so the third copy could drift in a docs-only edit with every test green.
 * Meanwhile `validate`, `build` and `export profile` refuse below the workspace's
 * floor with that exact string, so a guide that teaches a different one is
 * teaching a command the engine will never print.
 *
 * The rule is stronger than "the string appears somewhere": every NPM-GLOBAL form
 * of `@profile-as-code/cli@latest` must BE the constant, so a second spelling
 * (`npm install -g …`) cannot join it silently. Other tools are out of scope by
 * design — `npx -y …@latest`, `pnpm dlx`, `pnpm add -g` and `yarn global add`
 * are different instructions, not a different spelling of this one. The `\b`
 * matters: without it, `pnpm add -g` reads as `npm add -g`.
 *
 * `CHANGELOG.md` is out of scope by class (AGENTS rule 8): its occurrences are
 * dated records of releases that shipped the string as it was then.
 */

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { ENGINE_UPGRADE_COMMAND } from "../src/engine-gate.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const PKG_DIR = join(__dirname, "..");
const REPO_DIR = join(PKG_DIR, "..", "..");

/** Every live surface that teaches the upgrade path. */
const SURFACES = ["docs/USER-GUIDE.md", "docs/START-HERE.md", "docs/SPEC.md"];

/** An npm global install of the released CLI, however it is spelled. */
const NPM_GLOBAL_LATEST =
  /\bnpm\s+(?:i|install|add)\s+(?:-g|--global)\s+@profile-as-code\/cli@latest/g;

describe("the upgrade command is quoted verbatim where it is taught", () => {
  for (const file of SURFACES) {
    it(`${file} states the one upgrade command`, () => {
      const text = readFileSync(join(REPO_DIR, file), "utf8");
      expect(text).toContain(ENGINE_UPGRADE_COMMAND);
    });

    it(`${file} spells no second npm-global form of it`, () => {
      const text = readFileSync(join(REPO_DIR, file), "utf8");
      const forms = [...text.matchAll(NPM_GLOBAL_LATEST)].map((match) => match[0]);
      expect(forms.length).toBeGreaterThan(0);
      for (const form of forms) {
        expect(form).toBe(ENGINE_UPGRADE_COMMAND);
      }
    });
  }
});

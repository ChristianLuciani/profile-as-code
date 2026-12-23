/**
 * The upgrade command has ONE home, and the docs must quote it verbatim (#596).
 *
 * `engine-gate.ts` exports `ENGINE_UPGRADE_COMMAND` and states the contract in
 * its own comment: *"One home: the gate message, `pasco doctor` and the docs all
 * quote it verbatim"*. Two of the three copies were pinned — `engine-floor.test.ts`
 * and `doctor.test.ts` assert what the CLI PRINTS — and nothing asserted the docs,
 * so the third copy could drift in a docs-only edit with every test green.
 * Meanwhile `validate`, `build` and `export profile` refuse below the workspace's
 * floor with that exact string, so a guide that teaches a different one is
 * teaching a command the engine will never print.
 *
 * What is asserted, and what is deliberately not (#597 F5, where the first cut's
 * docstring claimed more than its regexes did):
 *   - every npm-global form carrying the `@latest` dist-tag must BE the
 *     constant, so a second spelling (`npm install -g …`) cannot join it
 *     silently (pass 4, F4: other dist-tags — `@next`, `@beta` — are NOT
 *     modeled by these regexes; declared residual, the corpus carries only
 *     `@latest` today, measured at `4dc9e1f`);
 *   - no npm-global form may pin a CONCRETE version (`@0.5.0`): that is the shape
 *     that goes stale between releases, and it has no business in a guide;
 *   - the same command WITHOUT a tag (`npm i -g @profile-as-code/cli`) is the
 *     INITIAL-install instruction, a different instruction from the upgrade
 *     remedy, and it is out of scope here — pinning it would conflate the two;
 *   - `npx -y …@latest`, `pnpm dlx`, `pnpm add -g` and `yarn global add` are
 *     different tools, not other spellings of this one. The `\b` matters: without
 *     it, `pnpm add -g` reads as `npm add -g`.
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

/** The same instruction with a concrete version: the shape that goes stale. */
const NPM_GLOBAL_PINNED =
  /\bnpm\s+(?:i|install|add)\s+(?:-g|--global)\s+@profile-as-code\/cli@\d+\.\d+\.\d+/g;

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

    it(`${file} pins no concrete version in it`, () => {
      const text = readFileSync(join(REPO_DIR, file), "utf8");
      const pinned = [...text.matchAll(NPM_GLOBAL_PINNED)].map((match) => match[0]);
      expect(pinned).toEqual([]);
    });
  }
});
